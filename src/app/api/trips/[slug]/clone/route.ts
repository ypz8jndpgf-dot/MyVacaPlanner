import { NextResponse } from "next/server";
import { getSessionEmail, VERIFY_MSG } from "@/lib/auth";
import { isOrganizerId } from "@/lib/logic";
import { makeSlug, newId, updateDB } from "@/lib/store";
import type { Trip } from "@/lib/types";

export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Shift a YYYY-MM-DD date by whole days (UTC math, no TZ drift). */
function shiftDate(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function dayDelta(from: string, to: string): number {
  const a = Date.parse(`${from}T12:00:00Z`);
  const b = Date.parse(`${to}T12:00:00Z`);
  return Math.round((b - a) / 86400000);
}

/**
 * "Run it back" clone (Dec 15, 2026): an organizer clones their trip for
 * next time — crew (names/emails/payment handles/organizer flags, RSVPs
 * reset), destination, the schedule as a template shifted to the new
 * dates, and shopping/packing lists reset unchecked.
 *
 * Deliberately NOT cloned: flights, expenses, payments, group fund,
 * booked stays, lodging (door codes / Wi-Fi never carry to a new link),
 * organizer pick, polls, announcement, itinerary lock, and the Organizer
 * Pass — the new trip is a fresh trip and needs its own pass. That is
 * the retention loop: serial organizers re-buy per trip.
 *
 * Organizer-verified only: the actor must be an organizer (flag or
 * co-organizer list) and, when their record carries an email, the
 * session must be verified as that email — a forwarded link alone
 * cannot clone the crew's emails into a new trip.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = (await req.json().catch(() => null)) as {
    actorId?: string;
    name?: string;
    startDate?: string;
    endDate?: string;
  } | null;
  if (!body?.actorId) return NextResponse.json({ error: "actorId required" }, { status: 400 });
  if (!body.startDate || !body.endDate || !DATE_RE.test(body.startDate) || !DATE_RE.test(body.endDate)) {
    return NextResponse.json({ error: "startDate and endDate must be YYYY-MM-DD" }, { status: 400 });
  }
  if (body.endDate < body.startDate) {
    return NextResponse.json({ error: "endDate must be on or after startDate" }, { status: 400 });
  }
  const session = await getSessionEmail();

  const result = await updateDB((db) => {
    const src = db.trips.find((t) => t.slug === slug);
    if (!src) return null;
    const actor = src.attendees.find((a) => a.id === body.actorId);
    if (!actor || !isOrganizerId(src, body.actorId)) return "forbidden" as const;
    // Stricter than the legacy organizer gate: cloning copies the whole
    // crew's emails into a new trip, so the organizer must be verified
    // as their own email — a legacy no-email organizer record is not
    // enough (any link holder could act as it).
    if (!actor.email || session !== actor.email) return "verify" as const;

    const now = Date.now();
    const idMap = new Map<string, string>();
    const attendees = src.attendees.map((a) => {
      const id = newId("att");
      idMap.set(a.id, id);
      return {
        id,
        name: a.name,
        // RSVPs reset — last year's "in" is not this year's. The
        // organizer running it back is in by definition.
        rsvp: a.id === body.actorId ? ("in" as const) : ("maybe" as const),
        isOrganizer: a.isOrganizer,
        createdAt: now,
        ...(a.email ? { email: a.email } : {}),
        ...(a.venmo ? { venmo: a.venmo } : {}),
        ...(a.cashapp ? { cashapp: a.cashapp } : {}),
      };
    });
    const mapId = (id: string) => idMap.get(id) ?? id;
    const delta = dayDelta(src.startDate, body.startDate!);

    let newSlug = makeSlug();
    while (db.trips.some((t) => t.slug === newSlug)) newSlug = makeSlug();

    const trip: Trip = {
      slug: newSlug,
      name: body.name?.trim() || `${src.name} — Round 2`,
      location: src.location,
      startDate: body.startDate!,
      endDate: body.endDate!,
      createdAt: now,
      attendees,
      ...(src.organizers?.length
        ? { organizers: src.organizers.filter((id) => idMap.has(id)).map(mapId) }
        : {}),
      schedule: src.schedule.map((s) => ({
        ...s,
        id: newId("sch"),
        date: DATE_RE.test(s.date) ? shiftDate(s.date, delta) : s.date,
        createdBy: mapId(s.createdBy),
        createdAt: now,
      })),
      flights: [],
      expenses: [],
      payments: [],
      shopping: (src.shopping ?? []).map((i) => ({
        id: newId("shop"),
        name: i.name,
        ...(i.quantity ? { quantity: i.quantity } : {}),
        ...(i.note ? { note: i.note } : {}),
        checked: false,
        createdBy: mapId(i.createdBy),
        createdAt: now,
      })),
      polls: [],
      packing: (src.packing ?? []).map((i) => ({
        id: newId("pack"),
        name: i.name,
        ...(i.quantity ? { quantity: i.quantity } : {}),
        ...(i.note ? { note: i.note } : {}),
        ...(i.assignedTo && idMap.has(i.assignedTo)
          ? { assignedTo: mapId(i.assignedTo) }
          : {}),
        checked: false,
        createdBy: mapId(i.createdBy),
        createdAt: now,
      })),
    };
    db.trips.push(trip);
    return { slug: newSlug, organizerId: mapId(body.actorId!) };
  });

  if (!result) return NextResponse.json({ error: "Trip not found" }, { status: 404 });
  if (result === "forbidden")
    return NextResponse.json({ error: "Only an organizer can run this trip back" }, { status: 403 });
  if (result === "verify")
    return NextResponse.json({ error: VERIFY_MSG, code: "VERIFY_REQUIRED" }, { status: 403 });
  return NextResponse.json(result, { status: 201 });
}
