import { NextResponse } from "next/server";
import { loadDB, updateDB } from "@/lib/store";
import { viatorActivityIds } from "@/lib/viator";

export const dynamic = "force-dynamic";

/**
 * Activity-strip measurement: aggregate click-out / add-to-schedule
 * counts per catalog activity (plus "browse:<city>" for fallback-card
 * clicks). Counts only — no personal data, no per-user/per-trip detail.
 * Stored in the main DB blob so increments ride the store's serialized
 * read-modify-write instead of racing on a side key.
 */

const BROWSE_ID = /^browse:[a-z0-9-]{1,40}$/;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    activityId?: string;
    event?: string;
  } | null;
  if (!body?.activityId || (body.event !== "click" && body.event !== "add")) {
    return NextResponse.json({ error: "activityId and event (click|add) are required" }, { status: 400 });
  }
  if (!viatorActivityIds().has(body.activityId) && !BROWSE_ID.test(body.activityId)) {
    return NextResponse.json({ error: "Unknown activity" }, { status: 400 });
  }
  const id = body.activityId;
  const counts = await updateDB((db) => {
    if (!db.activityStats) db.activityStats = {};
    const cur = db.activityStats[id] ?? { clicks: 0, adds: 0 };
    if (body.event === "click") cur.clicks += 1;
    else cur.adds += 1;
    db.activityStats[id] = cur;
    return cur;
  });
  return NextResponse.json({ ok: true, activityId: id, ...counts });
}

/** Read the counters back (reporting). */
export async function GET() {
  const db = await loadDB();
  return NextResponse.json({ stats: db.activityStats ?? {} });
}
