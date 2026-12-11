import { NextResponse } from "next/server";
import { getSessionEmail } from "@/lib/auth";
import { loadDB } from "@/lib/store";
import type { Trip } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Merged-duplicate stubs are merge debris — never listed anywhere. */
function isMergedStub(t: Trip): boolean {
  return /merged/i.test(t.name);
}

/**
 * The signed-in visitor's own trips: every trip whose attendee list carries
 * the verified session email. This is the private replacement for discovery
 * via the old public board — the Dec 4, 2026 probe pass closed public
 * enumeration (a trip's slug is its access key), so a trip is listed only
 * for people who are actually on it. Summary fields only: no attendee
 * emails, no schedule, no money data. Signed-out visitors get an empty
 * list, not an error — the homepage simply doesn't render the section.
 */
export async function GET() {
  const email = await getSessionEmail().catch(() => null);
  if (!email) return NextResponse.json({ trips: [] });
  const db = await loadDB().catch(() => null);
  if (!db) return NextResponse.json({ trips: [] });
  const trips = db.trips
    .filter((t) => !isMergedStub(t))
    .flatMap((t) => {
      // Session emails are cleanEmail()-normalized and every write path
      // stores cleaned emails; the lowercase compare additionally covers
      // any pre-normalization legacy record (same defensive compare as
      // the trip-detail route) — it can only ever match the same address.
      const me = t.attendees.find((a) => a.email?.toLowerCase() === email);
      if (!me) return [];
      return [
        {
          slug: t.slug,
          name: t.name,
          location: t.location,
          startDate: t.startDate,
          endDate: t.endDate,
          attendeeCount: t.attendees.filter((a) => a.rsvp === "in").length,
          isOrganizer: Boolean(me.isOrganizer),
          rsvp: me.rsvp,
        },
      ];
    })
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  return NextResponse.json({ trips });
}
