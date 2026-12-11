/**
 * Stay22 affiliate lodging search (partner program, joined 2026-12-07).
 *
 * The affiliate model is link-based: any stay22.com URL carrying our
 * affiliate ID (aid) earns commission on bookings across Booking.com,
 * Expedia, Hotels.com, Vrbo and more. The ID is public by design — it
 * appears in every link we publish — so it lives here with an env
 * override, not in secrets storage. Mirrors src/lib/viator.ts.
 */

const AID = process.env.STAY22_AID || "myvacaplanner";

/**
 * Affiliate-tracked Stay22 search ("Let Me Allez" roam link) prefilled
 * with a trip's destination and dates — the Stay tab's empty-state card.
 * URLSearchParams handles the address encoding.
 */
export function stay22SearchLink(trip: {
  location: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}): string {
  const qs = new URLSearchParams({
    aid: AID,
    address: trip.location,
    checkin: trip.startDate,
    checkout: trip.endDate,
  });
  return `https://www.stay22.com/allez/roam?${qs.toString()}`;
}

/**
 * Same roam link, but searching for the organizer's pick (a hotel name
 * or area) instead of the bare destination — used by the Organizer's
 * pick card when the pick has no listing link of its own, so the crew
 * lands on prices for the picked place on the trip's dates.
 */
export function stay22PickLink(
  trip: { location: string; startDate: string; endDate: string },
  pickName: string
): string {
  const name = pickName.trim();
  const address =
    trip.location && !name.toLowerCase().includes(trip.location.toLowerCase())
      ? `${name}, ${trip.location}`
      : name;
  const qs = new URLSearchParams({
    aid: AID,
    address,
    checkin: trip.startDate,
    checkout: trip.endDate,
  });
  return `https://www.stay22.com/allez/roam?${qs.toString()}`;
}
