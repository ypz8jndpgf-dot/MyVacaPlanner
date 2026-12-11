import { NextResponse } from "next/server";
import { getSessionEmail, organizerGate, VERIFY_MSG } from "@/lib/auth";
import { isOwnerTrip } from "@/lib/pass";
import { getTrip, updateDB } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Same mask the trip page's claim UI renders (a•••@domain). */
function maskEmail(e: string): string {
  if (!e.includes("@")) return "•••";
  return e.replace(/^(.).*(@.*)$/, "$1•••$2");
}

/** Whole days from today (America/New_York) until a YYYY-MM-DD date. */
function daysUntil(startDate: string): number | null {
  const todayET = new Date().toLocaleDateString("en-CA", {
    timeZone: "America/New_York",
  });
  const a = Date.parse(`${todayET}T12:00:00Z`);
  const b = Date.parse(`${startDate}T12:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

/**
 * The automatic two-weeks-out stay announcement (Stay22 incentives
 * lever 3): synthesized here, never stored — the same mechanism as the
 * owner-comp pass banner below. Fires only while the trip is 0–14 days
 * out, has no stay saved, has a crew to nudge, and the organizer hasn't
 * dismissed it (stayNudgeDismissed). One announcement per trip: once a
 * stay is saved or the window passes, the conditions stop holding.
 * Which announcement the GET actually shows is the caller's call (see
 * the selection comment in GET): an organizer-written announcement
 * always wins; between the two automatic ones, this nudge outranks the
 * pass-upgrade banner inside its window.
 */
function stayNudgeAnnouncement(trip: {
  stayNudgeDismissed?: boolean;
  lodging?: unknown;
  attendees: unknown[];
  startDate: string;
  location: string;
}): { text: string; byName: string; at: number; auto: "stay-nudge" } | null {
  if (trip.stayNudgeDismissed || trip.lodging) return null;
  if (trip.attendees.length <= 1) return null;
  const days = daysUntil(trip.startDate);
  if (days === null || days < 0 || days > 14) return null;
  const when =
    days === 0 ? "Starts today" : days === 1 ? "Starts tomorrow" : `${days} days out`;
  return {
    text: `🏨 ${when} and no stay is saved yet — browse stays near ${trip.location} on the Stay tab, and whoever books first can tap "I booked here" so the crew clusters nearby.`,
    byName: "MyVacaPlanner",
    at: Date.now(),
    auto: "stay-nudge",
  };
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const trip = await getTrip(slug);
  if (!trip) return NextResponse.json({ error: "Trip not found" }, { status: 404 });
  // Attendee emails are the identity anchor and, per the Attendee type,
  // are "never shared outside the trip" — a trip link is a viewing key,
  // not a license to harvest the crew's addresses. Only a verified viewer
  // whose session email is on this trip receives full emails; everyone
  // else gets the masked form the claim UI already displays. (Dec 4, 2026
  // authorization-probe fix.)
  const session = await getSessionEmail().catch(() => null);
  const viewerOnTrip =
    !!session &&
    trip.attendees.some(
      (a) => a.email && a.email.toLowerCase() === session.toLowerCase(),
    );
  const safeTrip = viewerOnTrip
    ? trip
    : {
        ...trip,
        attendees: trip.attendees.map((a) =>
          a.email ? { ...a, email: maskEmail(a.email) } : a,
        ),
        // Door code + Wi-Fi password are the Stay tab's physical-access
        // secrets (owner decision B3, Dec 8, 2026): a forwarded link must
        // not carry them. Only a verified viewer on this trip receives the
        // real values; everyone else loses just these two fields — the
        // address, network name, and the rest of the stay stay visible so
        // the link remains useful to the crew. Undefined keys drop out of
        // the JSON, and the Stay tab renders only rows with values.
        ...(trip.lodging
          ? {
              lodging: {
                ...trip.lodging,
                accessCode: undefined,
                wifiPassword: undefined,
              },
            }
          : {}),
      };
  // Announcement selection: an organizer-written announcement (stored,
  // no auto flag) always wins the slot. Between the two automatic ones,
  // the stay nudge outranks the pass-upgrade banner inside its window —
  // by then the banner is a weeks-old celebration, the nudge is the
  // timely prompt, and because the nudge is synthesized per-request the
  // stored/synthesized banner returns untouched once the window closes
  // or a stay is saved. Nothing here ever overwrites a stored record.
  const organizerWritten = !!trip.announcement && !trip.announcement.auto;
  const stayNudge = organizerWritten ? null : stayNudgeAnnouncement(trip);
  // The Stripe session id on a pass record is a payment internal — it
  // never leaves the server.
  if (safeTrip.pass) {
    const publicPass = { purchasedAt: safeTrip.pass.purchasedAt, byName: safeTrip.pass.byName };
    return NextResponse.json({
      trip: {
        ...safeTrip,
        pass: publicPass,
        ...(stayNudge ? { announcement: stayNudge } : {}),
      },
    });
  }
  // Owner-organized trips run with the pass on, free (see isOwnerTrip in
  // lib/pass.ts): show the client the same unlocked state a purchased
  // pass produces. Display-only — nothing is written to the trip record,
  // and checkout still refuses because tripHasPass() is already true.
  if (isOwnerTrip(trip)) {
    const organizer = trip.attendees.find((a) => a.isOrganizer);
    const compPass = { purchasedAt: trip.createdAt, byName: organizer?.name ?? "" };
    // Once people join, the upgrade announces itself — the same Premium
    // banner the Stripe webhook pins on a purchased pass (owner's
    // directive, Dec 5, 2026). Synthesized here, never stored; an
    // announcement the organizer pinned themselves always wins, exactly
    // as in the webhook's grant path.
    const compAnnouncement =
      !trip.announcement && !trip.announcementSuppressed && trip.attendees.length > 1
        ? {
            text: `⭐ ${compPass.byName} upgraded this trip with the Organizer Pass — this trip just went Premium! Now unlocked: paid-up tracking for every split, a group fund for the big shared costs, pinned announcements like this one, and a lockable itinerary. 🎉`,
            byName: compPass.byName,
            at: trip.createdAt,
            auto: "pass-upgrade" as const,
          }
        : null;
    return NextResponse.json({
      trip: {
        ...safeTrip,
        pass: compPass,
        // The stay nudge outranks the synthesized pass banner inside
        // its window (see the selection comment above).
        ...(stayNudge
          ? { announcement: stayNudge }
          : compAnnouncement
            ? { announcement: compAnnouncement }
            : {}),
      },
    });
  }
  return NextResponse.json({
    trip: { ...safeTrip, ...(stayNudge ? { announcement: stayNudge } : {}) },
  });
}

/** Organizer-only trip detail edits. */
export async function PATCH(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = (await req.json().catch(() => null)) as {
    actorId?: string;
    name?: string;
    location?: string;
    startDate?: string;
    endDate?: string;
    /** Organizer dismisses the automatic two-weeks-out stay announcement. */
    dismissStayNudge?: boolean;
  } | null;
  if (!body?.actorId) return NextResponse.json({ error: "actorId required" }, { status: 400 });
  const session = await getSessionEmail();

  // Destination and dates stay mandatory on edit too — they can't be blanked.
  if (body.location !== undefined && !body.location.trim())
    return NextResponse.json({ error: "Destination can't be blank" }, { status: 400 });
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  if (
    (body.startDate && !DATE_RE.test(body.startDate)) ||
    (body.endDate && !DATE_RE.test(body.endDate))
  )
    return NextResponse.json({ error: "Dates must be YYYY-MM-DD" }, { status: 400 });

  const updated = await updateDB((db) => {
    const trip = db.trips.find((t) => t.slug === slug);
    if (!trip) return null;
    const gate = organizerGate(trip, body.actorId, session);
    if (gate === "verify") return "verify" as const;
    if (gate) return "forbidden" as const;
    const nextStart = body.startDate ?? trip.startDate;
    const nextEnd = body.endDate ?? trip.endDate;
    if (nextEnd < nextStart) return "bad_dates" as const;
    if (body.name?.trim()) trip.name = body.name.trim();
    if (body.location !== undefined) trip.location = body.location.trim();
    if (body.startDate) trip.startDate = body.startDate;
    if (body.endDate) trip.endDate = body.endDate;
    if (body.dismissStayNudge) trip.stayNudgeDismissed = true;
    return trip;
  });

  if (!updated) return NextResponse.json({ error: "Trip not found" }, { status: 404 });
  if (updated === "forbidden")
    return NextResponse.json({ error: "Only the organizer can edit trip details" }, { status: 403 });
  if (updated === "verify")
    return NextResponse.json({ error: VERIFY_MSG, code: "VERIFY_REQUIRED" }, { status: 403 });
  if (updated === "bad_dates")
    return NextResponse.json({ error: "End date must be on or after start date" }, { status: 400 });
  return NextResponse.json({ trip: updated });
}
