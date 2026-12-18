/**
 * Travelpayouts affiliate links (partner 822678, project 617649,
 * joined 2026-12-14). IDs are public by design — they appear in every
 * link we publish — env-overridable like src/lib/stay22.ts.
 */

const MARKER = process.env.TRAVELPAYOUTS_MARKER || "822678";
const TRS = process.env.TRAVELPAYOUTS_TRS || "617649";

/**
 * Welcome Pickups airport transfers (campaign 627). Homepage only —
 * destination slug structure not verified, do not guess slugs.
 */
export function welcomePickupsLink(): string {
  const qs = new URLSearchParams({
    campaign_id: "627",
    marker: MARKER,
    p: "8919",
    trs: TRS,
    u: "https://welcomepickups.com",
  });
  return `https://tp.media/r?${qs.toString()}`;
}
