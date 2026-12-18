import { NextResponse } from "next/server";
import { actorGate, getSessionEmail, VERIFY_MSG } from "@/lib/auth";
import { getTrip, rawIncr } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Receipt snap-split scan (Dec 18, 2026). One photo in, itemized JSON
 * out; the image is processed in memory and NEVER stored.
 *
 * Token-burn gate (standing rule: no AI feature without burn
 * protection, backdoors included):
 *  - actor must be a trip attendee passing actorGate AND hold a
 *    verified email session (even for legacy no-email records) — a
 *    bare trip link can't scan, and anonymous scanning doesn't exist;
 *  - hard daily caps, counted BEFORE the provider call so failures
 *    still burn quota: 10 scans/trip/day, 5/actor/day, 100 global/day;
 *  - image size cap (client downscales to ≤1600px JPEG; server
 *    rejects data URIs over ~1.2MB) and magic-byte type check;
 *  - fixed cheap model, temperature 0, max_tokens capped, one image,
 *    no web search, prompt is server-side only (client can't steer
 *    the model into general-purpose vision work — output is parsed
 *    into bounded receipt fields and anything else is discarded).
 */

const MAX_DATA_URI_CHARS = 1_600_000; // ~1.2MB decoded
const CAPS = { trip: 10, actor: 5, global: 100 };
const MODEL = process.env.MVP_RECEIPT_MODEL || "qwen/qwen2.5-vl-72b-instruct";

const PROMPT = `You are reading a photo of a paper receipt for a bill-splitting app.
Extract ONLY what is printed. Reply with ONLY a JSON object, no markdown:
{"merchant":"string or null","items":[{"name":"string","amount":12.34}],"tax":1.23,"tip":2.00,"total":15.57}
Rules: amounts are dollars as numbers. One entry per purchased line item (combine quantity lines into their line total). Exclude subtotal/total/tax/tip lines from items. tax/tip are 0 if not printed. If this is not a receipt or nothing is readable, reply {"merchant":null,"items":[],"tax":0,"tip":0,"total":0}. Never invent items or prices.`;

/** Atomic increment-then-check. Throws on backend failure (fail closed). */
async function bumpCounter(key: string, cap: number): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10);
  const n = await rawIncr(`mvp:receiptscan:${key}:${day}`, 2 * 24 * 3600);
  return n <= cap;
}

function sniffImage(buf: Buffer): string | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "image/png";
  if (buf.length > 12 && buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP")
    return "image/webp";
  return null;
}

const toCents = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 100_000) return 0;
  return Math.round(n * 100);
};

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = (await req.json().catch(() => null)) as {
    actorId?: string;
    imageDataUri?: string;
  } | null;
  if (!body?.actorId || typeof body.imageDataUri !== "string")
    return NextResponse.json({ error: "actorId and imageDataUri are required" }, { status: 400 });
  if (body.imageDataUri.length > MAX_DATA_URI_CHARS)
    return NextResponse.json({ error: "Photo too large — try again closer to the receipt" }, { status: 413 });

  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(body.imageDataUri);
  if (!m) return NextResponse.json({ error: "Send a JPEG, PNG or WebP photo" }, { status: 400 });
  const buf = Buffer.from(m[2], "base64");
  if (sniffImage(buf) !== m[1])
    return NextResponse.json({ error: "That file isn't a photo we can read" }, { status: 400 });

  const trip = await getTrip(slug);
  if (!trip) return NextResponse.json({ error: "Trip not found" }, { status: 404 });
  const session = await getSessionEmail();
  // Paid AI endpoint: a verified session is required even for legacy
  // no-email attendee records (ids are visible to any link holder).
  if (!session)
    return NextResponse.json({ error: VERIFY_MSG, code: "VERIFY_REQUIRED" }, { status: 403 });
  const gate = actorGate(trip, body.actorId, session);
  if (gate === "forbidden")
    return NextResponse.json({ error: "Join the trip to scan receipts" }, { status: 403 });
  if (gate === "verify")
    return NextResponse.json({ error: VERIFY_MSG, code: "VERIFY_REQUIRED" }, { status: 403 });

  const key = process.env.MVP_RECEIPT_VISION_KEY;
  if (!key)
    return NextResponse.json(
      { error: "Receipt scanning isn't switched on yet — enter the items manually below" },
      { status: 503 }
    );

  // Burn caps first, most-specific tier first so rejected requests
  // can't drain broader quotas; a failed provider call still counts.
  // Counter backend failure fails closed — no scan, manual entry.
  try {
    if (!(await bumpCounter(`actor:${slug}:${body.actorId}`, CAPS.actor)))
      return NextResponse.json({ error: "You've hit today's scan limit — enter items manually" }, { status: 429 });
    if (!(await bumpCounter(`trip:${slug}`, CAPS.trip)))
      return NextResponse.json({ error: "This trip hit today's scan limit — enter items manually" }, { status: 429 });
    if (!(await bumpCounter("global", CAPS.global)))
      return NextResponse.json({ error: "Daily scan limit reached — enter items manually" }, { status: 429 });
  } catch {
    return NextResponse.json(
      { error: "Scanning is unavailable right now — enter the items manually" },
      { status: 503 }
    );
  }

  let output = "";
  try {
    const res = await fetch("https://fal.run/openrouter/router/vision", {
      method: "POST",
      headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        image_urls: [body.imageDataUri],
        prompt: PROMPT,
        model: MODEL,
        temperature: 0,
        max_tokens: 1200,
        reasoning: false,
        enable_web_search: false,
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) throw new Error(`vision ${res.status}`);
    const data = (await res.json()) as {
      output?: string;
      usage?: { cost?: number };
    };
    output = typeof data.output === "string" ? data.output : "";
    // usage.cost intentionally not exposed to clients; measured
    // ~$0.0009/scan at build time (qwen2.5-vl-72b).
  } catch {
    return NextResponse.json(
      { error: "Couldn't read that photo — try again, or enter the items manually" },
      { status: 502 }
    );
  }

  // Parse + bound everything; model prose outside the JSON is dropped.
  let parsed: { merchant?: unknown; items?: unknown; tax?: unknown; tip?: unknown; total?: unknown } = {};
  try {
    const start = output.indexOf("{");
    const end = output.lastIndexOf("}");
    if (start >= 0 && end > start) parsed = JSON.parse(output.slice(start, end + 1));
  } catch {
    parsed = {};
  }
  const rawItems = Array.isArray(parsed.items) ? parsed.items.slice(0, 60) : [];
  const items = rawItems
    .map((it) => {
      const o = (it ?? {}) as { name?: unknown; amount?: unknown };
      return {
        name: typeof o.name === "string" ? o.name.trim().slice(0, 80) : "",
        amountCents: toCents(o.amount),
      };
    })
    .filter((it) => it.name && it.amountCents > 0);

  return NextResponse.json({
    merchant: typeof parsed.merchant === "string" ? parsed.merchant.trim().slice(0, 80) : "",
    items,
    taxCents: toCents(parsed.tax),
    tipCents: toCents(parsed.tip),
    totalCents: toCents(parsed.total),
  });
}
