import { NextResponse } from "next/server";
import { actorGate, getSessionEmail, VERIFY_MSG } from "@/lib/auth";
import { isOrganizerId } from "@/lib/logic";
import { tripHasPass } from "@/lib/pass";
import { newId, updateDB } from "@/lib/store";
import type { BookedStay, Expense, LodgingInfo, ScheduleItem } from "@/lib/types";

export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-12-28" + "3:00 PM" -> "Mon, Dec 28 · 3:00 PM" (LodgingInfo's free-text style). */
function stayWhen(date: string, time?: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const base = Number.isNaN(d.getTime())
    ? date
    : d.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
  return time ? `${base} · ${time}` : base;
}

/**
 * "Add to trip" (Stay22 incentives lever 4): after booking through the
 * trip's links, the booker enters the booking basics ONCE and this
 * route fans them out in a single write —
 *   · the trip's stay (LodgingInfo),
 *   · check-in / check-out items on the Plan tab,
 *   · the cost as a Money-tab expense, split across the whole crew,
 *   · optionally the booker's herd-line record (lever 3), if they gave
 *     an area label.
 * No silent detection: this tap is the only trigger, by design.
 *
 * Rules mirrored from the routes that own each piece:
 * - actorGate guards the actor's identity (attendees route pattern).
 * - An existing stay is never silently overwritten: without
 *   `overwrite: true` the route answers 409 STAY_EXISTS and writes
 *   nothing (spec conflict rule).
 * - B3 carry-over: overwriting replaces the stay wholesale, so — exactly
 *   as in the lodging PATCH — a requester who is not a verified viewer
 *   on the trip cannot wipe the stored door code / Wi-Fi password by
 *   omission; they are carried into the new record. Verified viewers
 *   keep full replace power, same as their stay-form save.
 * - Itinerary lock: on a locked pass trip, non-organizers still save
 *   the stay + expense (both are crew-shared, not itinerary), but the
 *   check-in/out items are skipped and reported, mirroring the
 *   schedule route's lock.
 * - The listing URL is https-only and length-capped (it renders as an
 *   href for the whole crew), same rule as the pick route.
 * Response carries counts only, never the trip — the client refetches
 * through the masked GET.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = (await req.json().catch(() => null)) as {
    actorId?: string;
    name?: string;
    address?: string;
    url?: string;
    checkInDate?: string;
    checkOutDate?: string;
    checkInTime?: string;
    checkOutTime?: string;
    costCents?: number;
    areaLabel?: string;
    overwrite?: boolean;
  } | null;

  if (!body?.actorId)
    return NextResponse.json({ error: "Join the trip first" }, { status: 403 });
  if (!body.name?.trim())
    return NextResponse.json({ error: "Give the booking a name — the hotel or listing title" }, { status: 400 });
  if (!body.checkInDate || !DATE_RE.test(body.checkInDate) || !body.checkOutDate || !DATE_RE.test(body.checkOutDate))
    return NextResponse.json({ error: "Check-in and check-out dates are required" }, { status: 400 });
  if (body.checkOutDate < body.checkInDate)
    return NextResponse.json({ error: "Check-out must be on or after check-in" }, { status: 400 });
  if (
    body.costCents !== undefined &&
    (typeof body.costCents !== "number" || !Number.isInteger(body.costCents) || body.costCents <= 0)
  )
    return NextResponse.json({ error: "Cost must be a positive amount" }, { status: 400 });
  const url = body.url?.trim();
  if (url && (url.length > 2000 || !url.startsWith("https://")))
    return NextResponse.json(
      { error: "That link doesn't look right — links must start with https://" },
      { status: 400 }
    );

  const session = await getSessionEmail().catch(() => null);
  const name = body.name.trim().slice(0, 120);
  const address = body.address?.trim().slice(0, 200) || undefined;
  const areaLabel = body.areaLabel?.trim().slice(0, 60) || undefined;

  const result = await updateDB((db) => {
    const trip = db.trips.find((t) => t.slug === slug);
    if (!trip) return null;
    const gate = actorGate(trip, body.actorId, session);
    if (gate === "verify") return "verify" as const;
    if (gate === "forbidden") return "forbidden" as const;
    if (trip.lodging && !body.overwrite) return "stay-exists" as const;

    const now = Date.now();
    const viewerOnTrip =
      !!session &&
      trip.attendees.some(
        (a) => a.email && a.email.toLowerCase() === session.toLowerCase(),
      );

    // 1) The stay.
    const lodging: LodgingInfo = {
      name,
      updatedBy: body.actorId,
      updatedAt: now,
    };
    if (address) lodging.address = address;
    lodging.checkIn = stayWhen(body.checkInDate!, body.checkInTime?.trim().slice(0, 20) || undefined);
    lodging.checkOut = stayWhen(body.checkOutDate!, body.checkOutTime?.trim().slice(0, 20) || undefined);
    if (url) lodging.url = url;
    // The form collects booking fields only — an overwrite must not
    // silently drop the crew-visible host contact / notes the old stay
    // carried (they belong to the trip, not to either booking).
    if (trip.lodging?.contact) lodging.contact = trip.lodging.contact;
    if (trip.lodging?.notes) lodging.notes = trip.lodging.notes;
    if (!viewerOnTrip && trip.lodging) {
      if (trip.lodging.accessCode) lodging.accessCode = trip.lodging.accessCode;
      if (trip.lodging.wifiPassword) lodging.wifiPassword = trip.lodging.wifiPassword;
    }
    trip.lodging = lodging;

    // 2) Plan-tab check-in / check-out items (skipped under the lock
    //    for non-organizers; deduped against a repeat submission).
    const lockedForActor = Boolean(
      tripHasPass(trip) && trip.itineraryLocked && !isOrganizerId(trip, body.actorId),
    );
    let scheduleItems = 0;
    if (!lockedForActor) {
      const mk = (title: string, date: string, time?: string): ScheduleItem => ({
        id: newId("sch"),
        title,
        date,
        time: time || undefined,
        location: address || trip.location,
        createdBy: body.actorId!,
        createdAt: now,
      });
      const wanted = [
        mk(`🏨 Check in — ${name}`, body.checkInDate!, body.checkInTime?.trim().slice(0, 20) || undefined),
        mk(`🏨 Check out — ${name}`, body.checkOutDate!, body.checkOutTime?.trim().slice(0, 20) || undefined),
      ];
      for (const item of wanted) {
        const dupe = trip.schedule.some(
          (s) => s.title === item.title && s.date === item.date && s.createdBy === body.actorId,
        );
        if (!dupe) {
          trip.schedule.push(item);
          scheduleItems += 1;
        }
      }
    }

    // 3) The cost as an expense, split across the whole crew (the
    //    Money tab's own default), paid by the booker.
    let expenseCreated = false;
    if (body.costCents !== undefined) {
      const expense: Expense = {
        id: newId("exp"),
        description: `Stay — ${name}`.slice(0, 120),
        amountCents: body.costCents,
        paidBy: body.actorId!,
        splitAmong: trip.attendees.map((a) => a.id),
        date: body.checkInDate!,
        createdBy: body.actorId!,
        createdAt: now,
      };
      trip.expenses.push(expense);
      expenseCreated = true;
    }

    // 4) The booker's herd-line record, if they gave an area label.
    let bookedStay = false;
    if (areaLabel) {
      const record: BookedStay = { attendeeId: body.actorId!, areaLabel, at: now };
      const stays = trip.bookedStays ?? [];
      const existing = stays.findIndex((s) => s.attendeeId === body.actorId);
      if (existing >= 0) stays[existing] = record;
      else stays.push(record);
      trip.bookedStays = stays;
      bookedStay = true;
    }

    return {
      kind: "ok" as const,
      created: {
        lodging: true,
        scheduleItems,
        scheduleSkippedLocked: lockedForActor,
        expense: expenseCreated,
        bookedStay,
      },
    };
  });

  if (!result) return NextResponse.json({ error: "Trip not found" }, { status: 404 });
  if (result === "verify")
    return NextResponse.json({ error: VERIFY_MSG }, { status: 403 });
  if (result === "forbidden")
    return NextResponse.json({ error: "Join the trip first" }, { status: 403 });
  if (result === "stay-exists")
    return NextResponse.json(
      { error: "A stay is already saved on this trip", code: "STAY_EXISTS" },
      { status: 409 },
    );
  return NextResponse.json({ ok: true, created: result.created });
}
