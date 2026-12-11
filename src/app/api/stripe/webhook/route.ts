import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { PASS_PRICE_CENTS, passWebhookSecret, tripHasPass } from "@/lib/pass";
import { updateDB } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Stripe webhook for Organizer Pass purchases — the ONLY place a pass
 * is granted (the checkout success redirect is never trusted).
 *
 * Signature verification is manual with node:crypto (no Stripe SDK):
 * the Stripe-Signature header carries `t=<unix>` and one or more
 * `v1=<hex>` values; the signed payload is `${t}.${rawBody}` under
 * HMAC-SHA256 with MVP_STRIPE_WEBHOOK_SECRET. Signatures older than
 * 5 minutes are rejected.
 *
 * With MVP_STRIPE_WEBHOOK_SECRET unset the endpoint is inert (503) —
 * it must be set alongside MVP_PASS_ENABLED / MVP_STRIPE_SECRET_KEY
 * when the owner turns the pass on.
 */

const TOLERANCE_SECONDS = 300;

/** Email the pass-upgrade announcement to every attendee with an email on
 *  file, one message each (nobody sees anyone else's address). Sent via
 *  Resend from the verified myvacaplanner.com domain; MVP_RESEND_API_KEY is
 *  a sending key on the same Resend account as Noble Beast's. Fail-soft by
 *  design — callers must never let a mail failure fail the webhook. */
async function sendPassAnnouncement(g: {
  name: string;
  slug: string;
  byName: string;
  emails: string[];
}): Promise<void> {
  const key = process.env.MVP_RESEND_API_KEY;
  if (!key || g.emails.length === 0) return;
  const url = `https://myvacaplanner.com/t/${g.slug}`;
  const subject = `⭐ ${g.name} just went PREMIUM`;
  const text = `🎉 ${g.name} JUST WENT PREMIUM 🎉\n\n${g.byName} leveled up this trip with the Organizer Pass — and the whole crew rides in style now.\n\nHere's what Premium unlocked for everyone:\n\n💸 PAID-UP TRACKING — No more "wait, did you pay?" in the group chat. Every split shows who's in, who's paid, and who's up next.\n🏦 GROUP FUND — One pot for the big stuff: the house, the boat day, the private chef.\n📣 PINNED ANNOUNCEMENTS — The important stuff stays at the top — not buried under 400 messages.\n🔒 ITINERARY LOCK — Once the plan is set, it stays set. No 2am surprises.\n\nPremium trips run smoother. Yours just did. 🌴\n\nSee your Premium trip: ${url}\n\n— MyVacaPlanner (trip updates only, never marketing; reply STOP to opt out)`;
  const benefit = (emoji: string, title: string, copy: string) =>
    `<tr><td style="padding:7px 10px 7px 0;vertical-align:top;font-size:20px">${emoji}</td><td style="padding:7px 0;vertical-align:top"><div style="font-size:15px;font-weight:800;color:#0d2b33">${title}</div><div style="font-size:14px;line-height:1.45;color:#3d5a63">${copy}</div></td></tr>`;
  const html = `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;background:#fdf6e9;padding:18px 10px">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:22px;overflow:hidden;box-shadow:0 6px 28px rgba(13,43,51,.14)">
    <img src="https://myvacaplanner.com/email-hero.jpg" alt="Your crew on the trip of a lifetime" width="560" style="display:block;width:100%;max-width:560px;height:auto" />
    <div style="background:#07333c;padding:24px 26px 20px">
      <div style="font-size:25px;font-weight:900;line-height:1.2;color:#ffffff">⭐ ${g.name} just went PREMIUM</div>
      <div style="margin-top:6px;font-size:15px;font-weight:700;color:#ffcf5c">${g.byName} leveled up this trip — the whole crew rides in style now 🎉</div>
    </div>
    <div style="padding:20px 26px 6px">
      <p style="margin:0;font-size:16px;line-height:1.55;color:#17323a">The Organizer Pass is <b>on</b>. Here's what Premium unlocked for <b>everyone</b> on this trip:</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:10px">
        ${benefit("💸", "Paid-up tracking", "No more “wait, did you pay?” in the group chat. Every split shows who's in, who's paid, and who's up next.")}
        ${benefit("🏦", "Group fund", "One pot for the big stuff — the house, the boat day, the private chef.")}
        ${benefit("📣", "Pinned announcements", "The important stuff stays at the top — not buried under 400 messages.")}
        ${benefit("🔒", "Itinerary lock", "Once the plan is set, it stays set. No 2am surprises.")}
      </table>
      <div style="text-align:center;padding:16px 0 6px">
        <a href="${url}" style="display:inline-block;background:#f5b93f;color:#3a2a00;font-weight:900;font-size:16px;text-decoration:none;padding:14px 30px;border-radius:999px">See your Premium trip →</a>
      </div>
      <p style="text-align:center;font-size:14px;font-weight:700;color:#0d5563;margin:8px 0 2px">Premium trips run smoother. Yours just did. 🌴</p>
    </div>
    <div style="padding:12px 26px 20px">
      <p style="color:#93a1a8;font-size:12px;text-align:center;margin:0">MyVacaPlanner · trip updates only, never marketing · reply STOP to opt out</p>
    </div>
  </div>
</div>`;
  await Promise.all(
    g.emails.map(async (to) => {
      try {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 5000);
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: "MyVacaPlanner <trips@myvacaplanner.com>",
            to: [to],
            subject,
            html,
            text,
          }),
          signal: ctl.signal,
        });
        clearTimeout(timer);
        if (!res.ok) console.error("mvp webhook: announcement email failed", res.status, await res.text());
      } catch (e) {
        console.error("mvp webhook: announcement email error", e);
      }
    })
  );
}

const OWNER_ALERT_EMAIL = "adam@moylineai.com";

/** The owner's own addresses live in MVP_OWNER_EMAILS (Vercel env),
 *  never in this public repo — the leak gate enforces that. */
function isOwnerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const e = email.trim().toLowerCase();
  const owners = new Set(
    (process.env.MVP_OWNER_EMAILS ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  return (
    owners.has(e) ||
    e.endsWith("@myvacaplanner.com") ||
    e.endsWith("@moylineai.com")
  );
}

/** One plain email via Resend, same fail-soft contract as the announcement. */
async function sendMail(to: string, subject: string, text: string): Promise<void> {
  const key = process.env.MVP_RESEND_API_KEY;
  if (!key) return;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 5000);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "MyVacaPlanner <trips@myvacaplanner.com>",
        to: [to],
        subject,
        text,
      }),
      signal: ctl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) console.error("mvp webhook: mail failed", res.status, await res.text());
  } catch (e) {
    console.error("mvp webhook: mail error", e);
  }
}

/**
 * On a genuine (non-owner) pass purchase: a personal thank-you to the
 * buyer and an alert to the owner — the Noble Beast standard (Dec 2,
 * 2026), so a real sale can never land silently. Called only from the
 * grant-once path, so it fires exactly once per purchase. The thank-you
 * carries the house standard: a feedback ask, an Instagram follow with
 * the direct link, and a referral line.
 */
async function notifyPassSale(g: {
  name: string;
  slug: string;
  byName: string;
  buyerEmail: string | null;
  amountCents: number;
}): Promise<void> {
  const url = `https://myvacaplanner.com/t/${g.slug}`;
  const amount = `$${(g.amountCents / 100).toFixed(2)}`;
  if (g.buyerEmail && !isOwnerEmail(g.buyerEmail)) {
    await sendMail(
      g.buyerEmail,
      `Thank you — ${g.name} is Premium`,
      `Hi ${g.byName},\n\n` +
        `A personal note alongside your receipt: thank you. You just made ` +
        `${g.name} a Premium trip — paid-up tracking, the group fund, pinned ` +
        `announcements, and itinerary lock are now live for your whole crew:\n${url}\n\n` +
        `Three small favors, only if you have a moment. First: we'd genuinely ` +
        `love your feedback — what you think of MyVacaPlanner, and what we ` +
        `could do better. Just reply to this email; a person reads every ` +
        `word — and if you say something kind, may we quote you? Second: we ` +
        `share trip ideas and new features on Instagram, and a follow would ` +
        `mean a lot:\nhttps://www.instagram.com/myvacaplanner/\n` +
        `And third: if you're planning another trip with another crew, we'd ` +
        `be grateful if you passed us along.\n\n` +
        `Happy travels,\nMyVacaPlanner\nmyvacaplanner.com`
    );
  }
  if (!isOwnerEmail(g.buyerEmail)) {
    await sendMail(
      OWNER_ALERT_EMAIL,
      `🎉 Real sale — MyVacaPlanner Organizer Pass (${amount})`,
      `A genuine customer just bought the Organizer Pass.\n\n` +
        `Trip: ${g.name}\n` +
        `Buyer: ${g.byName}${g.buyerEmail ? ` (${g.buyerEmail})` : ""}\n` +
        `Total: ${amount}\n` +
        `Trip page: ${url}\n\n` +
        `A personal thank-you has been sent to the buyer automatically.`
    );
  }
}

function signatureValid(header: string | null, rawBody: string, secret: string): boolean {  if (!header) return false;
  let timestamp: string | null = null;
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key === "t") timestamp = value;
    else if (key === "v1") signatures.push(value);
  }
  if (!timestamp || signatures.length === 0) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - ts) > TOLERANCE_SECONDS) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest();
  return signatures.some((sig) => {
    let candidate: Buffer;
    try {
      candidate = Buffer.from(sig, "hex");
    } catch {
      return false;
    }
    return candidate.length === expected.length && timingSafeEqual(candidate, expected);
  });
}

interface StripeSession {
  id?: string;
  payment_status?: string;
  amount_total?: number | null;
  customer_email?: string | null;
  customer_details?: { email?: string | null } | null;
  metadata?: { tripSlug?: string; buyerName?: string } | null;
}

export async function POST(req: Request) {
  const secret = passWebhookSecret();
  if (!secret) {
    return NextResponse.json({ error: "webhook not configured" }, { status: 503 });
  }
  const rawBody = await req.text();
  if (!signatureValid(req.headers.get("stripe-signature"), rawBody, secret)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }

  let event: { type?: string; data?: { object?: StripeSession } };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "invalid payload" }, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data?.object ?? {};
    const tripSlug = session.metadata?.tripSlug;
    if (session.payment_status === "paid" && tripSlug) {
      // Idempotent: a trip that already has its pass is left as-is.
      let granted: {
        name: string;
        slug: string;
        byName: string;
        emails: string[];
        buyerEmail: string | null;
        amountCents: number;
      } | null = null;
      await updateDB((db) => {
        const trip = db.trips.find((t) => t.slug === tripSlug);
        if (!trip || tripHasPass(trip)) return;
        trip.pass = {
          purchasedAt: Date.now(),
          byName: session.metadata?.buyerName?.trim() || "Organizer",
          stripeSessionId: session.id ?? "stripe",
        };
        // The upgrade announces itself: pin the celebratory announcement
        // every crew member sees at the top of the Plan tab. Only when the
        // organizer hasn't already pinned one of their own.
        if (!trip.announcement) {
          trip.announcement = {
            text: `⭐ ${trip.pass.byName} upgraded this trip with the Organizer Pass — this trip just went Premium! Now unlocked: paid-up tracking for every split, a group fund for the big shared costs, pinned announcements like this one, and a lockable itinerary. 🎉`,
            byName: trip.pass.byName,
            at: Date.now(),
            auto: "pass-upgrade",
          };
          trip.announcementSuppressed = false;
        }
        granted = {
          name: trip.name,
          slug: trip.slug,
          byName: trip.pass.byName,
          emails: [...new Set(trip.attendees.map((a) => a.email).filter((e): e is string => !!e))],
          buyerEmail:
            session.customer_details?.email ??
            session.customer_email ??
            trip.attendees.find((a) => a.isOrganizer)?.email ??
            null,
          amountCents: session.amount_total ?? PASS_PRICE_CENTS,
        };
      }).catch((e: Error) => {
        console.error("mvp webhook: granting pass failed", e);
      });
      // …and the same announcement goes out by email to every crew member
      // who has one on file. Fail-soft: a mail problem never fails the
      // webhook (Stripe would retry and the grant is already recorded).
      if (granted) await sendPassAnnouncement(granted).catch(() => {});
      // …and the buyer gets a personal thank-you while the owner gets a
      // sale alert (non-owner purchases only; see notifyPassSale).
      if (granted) await notifyPassSale(granted).catch(() => {});
    }
  }

  return NextResponse.json({ received: true });
}
