import { NextResponse } from "next/server";
import { actorGate, getSessionEmail, VERIFY_MSG } from "@/lib/auth";
import { isOrganizerId } from "@/lib/logic";
import { updateDB } from "@/lib/store";
import type { OrganizerPick } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Set or clear the organizer's pick — the one hotel/house/area the
 * organizer pins at the top of everyone's Stay tab (Stay22 incentives
 * lever 2). A recommendation only: it never touches `lodging`.
 *
 * Organizer-only, enforced server-side the same way the pass route
 * guards organizer money actions: actorGate stops actorId spoofing for
 * claimed (email-verified) attendees, and isOrganizerId honors both the
 * isOrganizer flag and the trip's organizers list (pass co-organizers).
 *
 * The pick carries no secrets, but this route still returns only
 * { ok: true } — never the trip. The client refetches through the GET,
 * which applies the B3 masking; returning a raw trip from a mutation
 * route is exactly the hole the Dec 8 pass-route fix closed.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = (await req.json().catch(() => null)) as {
    actorId?: string;
    clear?: boolean;
    name?: string;
    url?: string;
    note?: string;
  } | null;
  if (!body?.actorId)
    return NextResponse.json({ error: "Join the trip first" }, { status: 403 });
  if (!body.clear && !body.name?.trim())
    return NextResponse.json(
      { error: "Give the pick a name — a hotel, a house, or an area" },
      { status: 400 }
    );

  // https only, length-capped (same rule as schedule-item booking links):
  // the URL renders as an href on every crew member's Stay tab.
  const url = body.url?.trim();
  if (url && (url.length > 2000 || !url.startsWith("https://")))
    return NextResponse.json(
      { error: "That link doesn't look right — links must start with https://" },
      { status: 400 }
    );

  const session = await getSessionEmail().catch(() => null);

  const result = await updateDB((db) => {
    const trip = db.trips.find((t) => t.slug === slug);
    if (!trip) return null;
    const gate = actorGate(trip, body.actorId, session);
    if (gate === "verify") return "verify" as const;
    if (gate === "forbidden") return "forbidden" as const;
    if (!isOrganizerId(trip, body.actorId)) return "not-organizer" as const;
    if (body.clear) {
      delete trip.organizerPick;
    } else {
      const pick: OrganizerPick = {
        name: body.name!.trim().slice(0, 120),
        byId: body.actorId!,
        at: Date.now(),
      };
      if (url) pick.url = url;
      const note = body.note?.trim();
      if (note) pick.note = note.slice(0, 280);
      trip.organizerPick = pick;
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
      { error: "Only the organizer can set the pick" },
      { status: 403 }
    );
  return NextResponse.json({ ok: true });
}
