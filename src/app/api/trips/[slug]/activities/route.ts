import { NextResponse } from "next/server";
import { getTrip } from "@/lib/store";
import { viatorCity, viatorLink, viatorSearchLink, type ViatorCity } from "@/lib/viator";

export const dynamic = "force-dynamic";

export interface TripActivity {
  id: string;
  title: string;
  blurb: string;
  meta: string;
  priceNote?: string;
  emoji: string;
  url: string;
  /** True when the trip's dates overlap the activity's genuine season. */
  seasonal?: boolean;
  /** Badge note for seasonal picks, e.g. "Peak manatee season". */
  seasonNote?: string;
}

// Same nickname handling as the events route — "Philly" is not a city
// Viator knows.
const CITY_ALIASES: Record<string, string> = {
  philly: "Philadelphia",
  nyc: "New York",
  "new york city": "New York",
  la: "Los Angeles",
  sf: "San Francisco",
  vegas: "Las Vegas",
  nola: "New Orleans",
  atl: "Atlanta",
  dc: "Washington",
  "washington dc": "Washington",
  chi: "Chicago",
  beantown: "Boston",
  // Kissimmee is the Orlando vacation-home corridor — same catalog.
  kissimmee: "Orlando",
};

/**
 * Resolve a trip location to a city + (when we carry one) its curated
 * catalog. Locations can be street addresses ("123 Palm Way,
 * Kissimmee, FL"), so EVERY comma part is tried against the aliases and
 * the catalog before falling back to a display city for the generic
 * browse card.
 */
function resolveCity(location: string): { city: string; catalog: ViatorCity | null } {
  const parts = location.split(",").map((p) => p.trim()).filter(Boolean);
  const stripZip = (s: string) => s.replace(/\s+\d{5}(-\d{4})?\s*$/, "").trim();
  for (const part of parts) {
    const key = stripZip(part).toLowerCase();
    const canonical = CITY_ALIASES[key] ?? (viatorCity(key) ? stripZip(part) : null);
    if (canonical) {
      const entry = viatorCity(canonical);
      if (entry) return { city: entry.city, catalog: entry };
      // A known city we don't carry a catalog for (e.g. New York).
      return { city: canonical, catalog: null };
    }
  }
  // No known city: display the most city-like part — the one before a
  // trailing "ST" / "ST ZIP" part, else the first part.
  let display = parts[0] ?? "";
  const last = parts[parts.length - 1] ?? "";
  if (parts.length >= 2 && /^[A-Za-z]{2}(\s+\d{5}(-\d{4})?)?$/.test(last)) {
    display = parts[parts.length - 2];
  }
  return { city: stripZip(display), catalog: null };
}

/** Months (1–12) a trip window touches, from its YYYY-MM-DD dates. */
function tripMonths(startDate: string, endDate: string): Set<number> {
  const months = new Set<number>();
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    if (!Number.isNaN(start.getTime())) months.add(start.getUTCMonth() + 1);
    return months;
  }
  const cur = new Date(start);
  for (let i = 0; i < 370 && cur <= end; i++) {
    months.add(cur.getUTCMonth() + 1);
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return months;
}

/** "2026-12-28" -> "Dec 28" (UTC, no weekday/year — the strip header). */
function fmtShort(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Bookable activities at the destination, via the Viator affiliate
 * program (link-based — no API key). Date-aware since Dec 2026: the
 * response frames the trip's window, and catalog activities whose
 * genuine season overlaps the trip's dates rank first with a badge.
 * Cities without a curated catalog get a fallback browse card
 * (affiliate-tracked Viator search for the city) instead of no strip.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const trip = await getTrip(slug);
  if (!trip) return NextResponse.json({ error: "Trip not found" }, { status: 404 });
  if (!trip.location?.trim()) return NextResponse.json({ enabled: false, activities: [] });

  const { city, catalog } = resolveCity(trip.location);
  if (!city) return NextResponse.json({ enabled: false, activities: [] });

  const windowLabel =
    trip.startDate && trip.endDate
      ? `${fmtShort(trip.startDate)} – ${fmtShort(trip.endDate)}`
      : undefined;

  if (!catalog) {
    return NextResponse.json({
      enabled: true,
      fallback: true,
      city,
      browseUrl: viatorSearchLink(city),
      windowLabel,
      startDate: trip.startDate,
      endDate: trip.endDate,
      activities: [],
    });
  }

  const months = tripMonths(trip.startDate, trip.endDate);
  const activities: TripActivity[] = catalog.activities.map((a) => {
    const seasonal = a.season ? a.season.months.some((m) => months.has(m)) : false;
    return {
      id: a.id,
      title: a.title,
      blurb: a.blurb,
      meta: a.meta,
      priceNote: a.priceNote,
      emoji: a.emoji,
      url: viatorLink(a.path),
      ...(seasonal ? { seasonal: true, seasonNote: a.season?.note } : {}),
    };
  });
  // Stable sort: in-season picks first, catalog order otherwise.
  activities.sort((x, y) => Number(y.seasonal ?? false) - Number(x.seasonal ?? false));

  return NextResponse.json({
    enabled: true,
    city: catalog.city,
    browseUrl: viatorLink(catalog.browsePath),
    windowLabel,
    startDate: trip.startDate,
    endDate: trip.endDate,
    activities,
  });
}
