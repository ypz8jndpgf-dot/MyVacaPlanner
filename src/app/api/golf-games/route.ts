import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { cleanEmail } from "@/lib/email";
import { loadDB, newId, rawGet, rawIncr, updateDB } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Golf side-games waitlist (Dec 18, 2026 demand test).
 * GET  — aggregate counts only ({signups, views}); emails never leave.
 * POST {action:"view"}   — landing view beacon (client sends once/session).
 * POST {action:"signup", email, source, website(honeypot)} — join waitlist.
 *
 * Rate limits are atomic Redis counters (rawIncr), counted before any
 * write, fail-closed: 5 signups/IP/day, 200 signups/day global,
 * 60 views/IP/day. IPs are hashed before they touch a key.
 * Test bars (owner, Dec 17-18): graduate >=20 signups in 7 days;
 * kill <20 signups or <5% view->signup conversion.
 */

const OWNER_ALERT_EMAIL = "adam@moylineai.com";
const MAX_WAITLIST = 5000;
const SOURCES = new Set(["fb-golf-trips", "homepage", "golf-trips", "social", "direct"]);

function ipHash(req: Request): string {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return createHash("sha256").update(ip).digest("hex").slice(0, 16);
}

function dayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

async function notifyOwner(count: number): Promise<void> {
  // Milestones only — no inbox flood if the post takes off.
  if (![1, 5, 10, 15, 20, 25, 30, 40, 50].includes(count) && count % 25 !== 0)
    return;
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
        subject: `⛳ Golf side-games waitlist: ${count} signups`,
        text: `The golf side-games waitlist just hit ${count} signups (graduate bar: 20 in 7 days, verdict Dec 25).\n\nLanding: https://myvacaplanner.com/golf-games\nCounts: https://myvacaplanner.com/api/golf-games`,
      }),
      signal: ctl.signal,
    });
    clearTimeout(timer);
  } catch (e) {
    console.error("mvp golf-games: owner alert failed", e);
  }
}

export async function GET() {
  // Counter keys only — never download the whole DB blob for two integers.
  const [signups, views] = await Promise.all([
    rawGet("mvp:golfwait:total").catch(() => null),
    rawGet("mvp:golfviews:total").catch(() => null),
  ]);
  return NextResponse.json(
    { signups: Number(signups ?? 0) || 0, views: Number(views ?? 0) || 0 },
    { headers: { "Cache-Control": "public, s-maxage=60" } }
  );
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // Same-origin only when Origin is present (blocks cross-site form POSTs
  // inflating the test from visitors' IPs).
  const origin = req.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== req.headers.get("host")) {
        return NextResponse.json({ error: "Invalid request" }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "Invalid request" }, { status: 403 });
    }
  }

  const hash = ipHash(req);
  const day = dayKey();

  if (body.action === "view") {
    // Counter keys only — a view must never rewrite the whole DB blob.
    try {
      const n = await rawIncr(`mvp:golfview:${day}:${hash}`, 2 * 24 * 3600);
      if (n > 60) return NextResponse.json({ ok: true });
      const global = await rawIncr(`mvp:golfview:${day}:global`, 2 * 24 * 3600);
      if (global > 5000) return NextResponse.json({ ok: true });
      await rawIncr("mvp:golfviews:total", 365 * 24 * 3600);
    } catch {
      /* views are best-effort */
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action !== "signup") {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // Honeypot: pretend success so bots don't adapt.
  if (typeof body.website === "string" && body.website.trim() !== "") {
    return NextResponse.json({ ok: true });
  }

  const email = cleanEmail(body.email);
  if (!email) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }
  const source =
    typeof body.source === "string" && SOURCES.has(body.source)
      ? body.source
      : "direct";

  // Atomic caps, counted before the write, fail closed.
  try {
    const perIp = await rawIncr(`mvp:golfwait:${day}:${hash}`, 2 * 24 * 3600);
    if (perIp > 5) {
      return NextResponse.json(
        { error: "That's plenty of signups from here today — try again tomorrow." },
        { status: 429 }
      );
    }
    // Dedupe pre-check so duplicate attempts don't burn the global cap
    // (residual cross-instance race is benign; updateDB re-checks).
    const existing = await loadDB();
    if ((existing.golfWaitlist ?? []).some((e) => e.email === email)) {
      return NextResponse.json({ ok: true });
    }
    const global = await rawIncr(`mvp:golfwait:${day}:global`, 2 * 24 * 3600);
    if (global > 200) {
      return NextResponse.json(
        { error: "The waitlist is having a big day — please try again tomorrow." },
        { status: 429 }
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Something went wrong — please try again in a minute." },
      { status: 503 }
    );
  }

  const result = await updateDB((db) => {
    if (!Array.isArray(db.golfWaitlist)) db.golfWaitlist = [];
    if (db.golfWaitlist.some((e) => e.email === email)) {
      return { added: false, count: db.golfWaitlist.length };
    }
    if (db.golfWaitlist.length >= MAX_WAITLIST) {
      return { added: false, count: db.golfWaitlist.length, full: true };
    }
    db.golfWaitlist.push({
      id: newId("gw"),
      email,
      source,
      createdAt: Date.now(),
    });
    return { added: true, count: db.golfWaitlist.length };
  });

  if (result.full) {
    return NextResponse.json(
      { error: "The waitlist is full for now — thanks for the interest!" },
      { status: 503 }
    );
  }
  if (result.added) {
    await rawIncr("mvp:golfwait:total", 365 * 24 * 3600).catch(() => {});
    await notifyOwner(result.count);
  }
  // Plain ok either way — no membership oracle for a given email.
  return NextResponse.json({ ok: true });
}
