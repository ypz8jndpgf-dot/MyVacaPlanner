import { NextResponse } from "next/server";
import { cleanEmail } from "@/lib/email";
import { loadDB, newId, updateDB } from "@/lib/store";
import { isTripType, publicTestimonial, tripTypeLabel } from "@/lib/testimonials";
import type { Testimonial } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Testimonials (Dec 15, 2026).
 * GET  — approved entries only, public projection (no email/id/status).
 * POST — public submission, stored PENDING. Nothing renders until the
 *        owner approves it at /admin/testimonials. Honeypot + length
 *        caps + per-IP rate limit keep the queue clean; an email alert
 *        goes to the owner on each genuine submission (fail-soft).
 */

const OWNER_ALERT_EMAIL = "adam@moylineai.com";
const MAX_PENDING = 200;

// Per-instance rate limit: 3 submissions / IP / hour. Serverless
// instances each keep their own map, so this is a speed bump, not a
// wall — the honeypot, caps, pending cap, and human approval are the
// real guards.
const hits = new Map<string, number[]>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > 3;
}

function cleanLine(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v.replace(/\s+/g, " ").trim().slice(0, max);
}

async function notifyOwner(t: Testimonial): Promise<void> {
  const key = process.env.MVP_RESEND_API_KEY;
  if (!key) return;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 5000);
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "MyVacaPlanner <trips@myvacaplanner.com>",
        to: [OWNER_ALERT_EMAIL],
        subject: `💬 New testimonial pending approval — ${t.name}`,
        text: `${t.name} (${tripTypeLabel(t.tripType)}${t.destination ? `, ${t.destination}` : ""}${t.rating ? `, ${t.rating}★` : ""}) said:\n\n"${t.quote}"\n\nPermission to publish: ${t.permission ? "yes" : "NO — do not publish"}\nFollow-up email: ${t.email ?? "(none given)"}\n\nApprove or reject: https://myvacaplanner.com/admin/testimonials`,
      }),
      signal: ctl.signal,
    });
    clearTimeout(timer);
  } catch (e) {
    console.error("mvp testimonials: owner alert failed", e);
  }
}

export async function GET() {
  const db = await loadDB();
  const approved = (db.testimonials ?? [])
    .filter((t) => t.status === "approved" && t.permission)
    .sort((a, b) => (b.reviewedAt ?? b.createdAt) - (a.reviewedAt ?? a.createdAt))
    .slice(0, 12)
    .map(publicTestimonial);
  return NextResponse.json({ testimonials: approved });
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // Honeypot: real people never fill the hidden "website" field.
  // Pretend success so bots don't adapt.
  if (typeof body.website === "string" && body.website.trim() !== "") {
    return NextResponse.json({ ok: true });
  }

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(ip)) {
    return NextResponse.json(
      { error: "Thanks — we've got your story already. Give it a bit before sending another." },
      { status: 429 }
    );
  }

  const name = cleanLine(body.name, 40);
  const destination = cleanLine(body.destination, 60);
  const quote =
    typeof body.quote === "string" ? body.quote.trim().slice(0, 600) : "";
  const tripType = isTripType(body.tripType) ? body.tripType : "other";
  const ratingRaw = Number(body.rating);
  const rating =
    Number.isInteger(ratingRaw) && ratingRaw >= 1 && ratingRaw <= 5
      ? ratingRaw
      : undefined;
  const email = body.email ? (cleanEmail(body.email) ?? undefined) : undefined;
  const permission = body.permission === true;

  if (name.length < 2)
    return NextResponse.json({ error: "Please add your first name and last initial." }, { status: 400 });
  if (quote.length < 20)
    return NextResponse.json({ error: "Tell us a little more — a sentence or two about the trip." }, { status: 400 });
  if (!permission)
    return NextResponse.json(
      { error: "Please check the permission box so we can share your story." },
      { status: 400 }
    );

  const entry: Testimonial = {
    id: newId("tst"),
    name,
    tripType,
    destination,
    quote,
    rating,
    email,
    permission,
    status: "pending",
    createdAt: Date.now(),
  };

  const stored = await updateDB((db) => {
    if (!Array.isArray(db.testimonials)) db.testimonials = [];
    const pending = db.testimonials.filter((t) => t.status === "pending").length;
    if (pending >= MAX_PENDING) return false;
    db.testimonials.push(entry);
    return true;
  });
  if (!stored) {
    return NextResponse.json(
      { error: "We're catching up on stories right now — please try again in a few days." },
      { status: 503 }
    );
  }

  await notifyOwner(entry);
  return NextResponse.json({ ok: true });
}
