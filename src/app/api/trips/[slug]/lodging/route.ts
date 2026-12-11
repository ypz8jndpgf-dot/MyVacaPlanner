import { NextResponse } from "next/server";
import { getSessionEmail } from "@/lib/auth";
import { updateDB } from "@/lib/store";
import type { LodgingInfo } from "@/lib/types";

export const dynamic = "force-dynamic";

const FIELDS = [
  "name",
  "address",
  "checkIn",
  "checkOut",
  "accessCode",
  "wifi",
  "wifiPassword",
  "contact",
  "url",
  "notes",
] as const;

/**
 * Save the trip's lodging ("where we're staying"). Shared crew info, like the
 * shopping list — the trip link is the access key (no login), so a save does
 * not require claiming an attendee identity first; if actorId is sent it must
 * belong to an attendee. Send `clear: true` to remove.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = (await req.json().catch(() => null)) as
    | ({ actorId?: string; clear?: boolean } & Partial<Record<(typeof FIELDS)[number], string>>)
    | null;
  if (!body) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  if (!body.clear && !body.name?.trim())
    return NextResponse.json({ error: "Give the stay a name (e.g. Airbnb, hotel name)" }, { status: 400 });

  // The trip GET masks the door code + Wi-Fi password for anyone who is
  // not a verified viewer on the trip (owner decision B3, Dec 8, 2026).
  // A masked viewer's edit form therefore loads those two fields blank —
  // and this save rebuilds the lodging object from the submitted fields,
  // so without a guard their save would silently wipe the real secrets.
  // Guard: a requester who cannot see the secrets cannot clear or
  // overwrite them by omission — blank fields preserve the stored values,
  // and the response echoes the same masked view they are entitled to.
  // Verified on-trip viewers keep full edit power, including clearing.
  const session = await getSessionEmail().catch(() => null);
  let viewerOnTrip = false;

  const updated = await updateDB((db) => {
    const trip = db.trips.find((t) => t.slug === slug);
    if (!trip) return null;
    viewerOnTrip =
      !!session &&
      trip.attendees.some(
        (a) => a.email && a.email.toLowerCase() === session.toLowerCase(),
      );
    if (body.actorId && !trip.attendees.some((a) => a.id === body.actorId))
      return "forbidden" as const;
    if (body.clear) {
      delete trip.lodging;
    } else {
      const lodging: LodgingInfo = {
        name: body.name!.trim(),
        updatedBy: body.actorId,
        updatedAt: Date.now(),
      };
      for (const f of FIELDS) {
        if (f === "name") continue;
        const v = body[f]?.trim();
        if (v) lodging[f] = v;
      }
      if (!viewerOnTrip && trip.lodging) {
        if (!lodging.accessCode && trip.lodging.accessCode)
          lodging.accessCode = trip.lodging.accessCode;
        if (!lodging.wifiPassword && trip.lodging.wifiPassword)
          lodging.wifiPassword = trip.lodging.wifiPassword;
      }
      trip.lodging = lodging;
    }
    return trip;
  });

  if (!updated) return NextResponse.json({ error: "Trip not found" }, { status: 404 });
  if (updated === "forbidden")
    return NextResponse.json({ error: "Join the trip first" }, { status: 403 });
  const outTrip =
    !viewerOnTrip && updated.lodging
      ? {
          ...updated,
          lodging: {
            ...updated.lodging,
            accessCode: undefined,
            wifiPassword: undefined,
          },
        }
      : updated;
  return NextResponse.json({ trip: outTrip });
}
