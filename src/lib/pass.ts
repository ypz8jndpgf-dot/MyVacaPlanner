import type { Trip } from "./types";

/**
 * Organizer Pass — server-side configuration.
 *
 * The whole feature ships DARK: nothing about the pass is reachable
 * unless MVP_PASS_ENABLED=1 in the server environment. The flag is
 * read per-request (not cached at module load) so flipping it never
 * needs a code change, and the client learns about it only through
 * GET /api/config.
 *
 * Checkout additionally needs MVP_STRIPE_SECRET_KEY (a Stripe account
 * belonging to MyVacaPlanner under the LLC — created by the owner at
 * enable time, never before). The webhook needs
 * MVP_STRIPE_WEBHOOK_SECRET. All three stay unset in production until
 * the owner turns the pass on.
 */

export const PASS_PRICE_CENTS = 1999; // $19.99, one-time per trip

export function passEnabled(): boolean {
  return process.env.MVP_PASS_ENABLED === "1";
}

export function passStripeSecret(): string | undefined {
  return process.env.MVP_STRIPE_SECRET_KEY || undefined;
}

export function passWebhookSecret(): string | undefined {
  return process.env.MVP_STRIPE_WEBHOOK_SECRET || undefined;
}

/**
 * The owner's own addresses: the MVP_OWNER_EMAILS env list (never in this
 * public repo) plus the two product domains — the same rule the Stripe
 * webhook uses to keep owner purchases out of the sale alerts.
 */
export function isOwnerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const e = email.trim().toLowerCase();
  const owners = new Set(
    (process.env.MVP_OWNER_EMAILS ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  return (
    owners.has(e) ||
    e.endsWith("@myvacaplanner.com") ||
    e.endsWith("@moylineai.com")
  );
}

/**
 * Trips the owner organizes run with the pass on, free (owner's directive,
 * Dec 5, 2026) — he's the house. Keyed to the ORGANIZER attendee's email:
 * a trip he merely attends is a customer's trip and stays on the normal
 * rules. Fails closed: an organizer record without an email never comps.
 */
export function isOwnerTrip(trip: Trip): boolean {
  const organizer = trip.attendees.find((a) => a.isOrganizer);
  return isOwnerEmail(organizer?.email);
}

/** True when this trip has actually purchased the pass — or is the owner's own. */
export function tripHasPass(trip: Trip): boolean {
  return Boolean(trip.pass?.purchasedAt) || isOwnerTrip(trip);
}

/**
 * Gate for every pass-feature endpoint. Returns an error descriptor
 * ({ status, error }) or null when the caller may proceed:
 *  - flag off            -> 503 (feature dark, same as it not existing)
 *  - trip without a pass -> 403 (organizer hasn't unlocked it)
 */
export function passGate(trip: Trip): { status: number; error: string } | null {
  if (!passEnabled()) return { status: 503, error: "pass_not_enabled" };
  if (!tripHasPass(trip))
    return { status: 403, error: "This trip hasn't unlocked the Organizer Pass" };
  return null;
}
