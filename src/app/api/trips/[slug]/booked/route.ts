import { NextResponse } from "next/server";
import { actorGate, getSessionEmail, VERIFY_MSG } from "@/lib/auth";
import { isOrganizerId } from "@/lib/logic";
import { updateDB } from "@/lib/store";
import type { BookedStay } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Crew members' self-reported bookings (Stay22 incentives lever 3):
 * an attendee taps "I booked here" and gives a neighborhood/area label,
 * which powers the herd line on the Stay tab ("3 of your crew are
 * staying near Disney Springs"). There is no automatic booking
 * detection — this tap is the only source, by design.
 *
 * Privacy by construction: a record is { attendeeId, areaLabel, at } —
 * never a hotel name, address, or confirmation detail, and no door
 * code / Wi-Fi password. The herd line renders counts + labels only.
 *
 * Any attendee manages ONLY their own record (actorGate guards claimed
 * identities against actorId spoofing); an organizer may additionally
 * remove someone else's record (label moderation). Like the other
 * Stay-tab mutation routes, the response is { ok: true } only — the
 * client refetches through the masked trip GET.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = (await req.json().catch(() => null)) as {
    actorId?: string;
    areaLabel?: string;
    clear?: boolean;
    removeAttendeeId?: string;
  } | null;
  if (!body?.actorId)
    return NextResponse.json({ error: "Join the trip first" }, { status: 403 });

  const label = body.areaLabel?.trim().slice(0, 60);
  if (!body.clear && !body.removeAttendeeId && !label)
    return NextResponse.json(
      { error: "Add the neighborhood or area you're staying in" },
      { status: 400 }
    );

  const session = await getSessionEmail().catch(() => null);

  const result = await updateDB((db) => {
    const trip = db.trips.find((t) => t.slug === slug);
    if (!trip) return null;
    const gate = actorGate(trip, body.actorId, session);
    if (gate === "verify") return "verify" as const;
    if (gate === "forbidden") return "forbidden" as const;

    const stays = trip.bookedStays ?? [];
    if (body.removeAttendeeId) {
      if (!isOrganizerId(trip, body.actorId)) return "not-organizer" as const;
      trip.bookedStays = stays.filter((s) => s.attendeeId !== body.removeAttendeeId);
    } else if (body.clear) {
      trip.bookedStays = stays.filter((s) => s.attendeeId !== body.actorId);
    } else {
      const record: BookedStay = {
        attendeeId: body.actorId!,
        areaLabel: label!,
        at: Date.now(),
      };
      const existing = stays.findIndex((s) => s.attendeeId === body.actorId);
      if (existing >= 0) stays[existing] = record;
      else stays.push(record);
      trip.bookedStays = stays;
    }
    return "ok" as const;
  });

  if (!result) return NextResponse.json({ error: "Trip not found" }, { status: 404 });
  if (result === "verify")
    return NextResponse.json({ error: VERIFY_MSG }, { status: 403 });
  if (result === "forbidden")
    return NextResponse.json({ error: "Join the trip first" }, { status: 403 });
  if (result === "not-organizer")
    return NextResponse.json(
      { error: "Only the organizer can remove someone else's booking" },
      { status: 403 }
    );
  return NextResponse.json({ ok: true });
}
