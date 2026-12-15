/**
 * Predictive suggestions for schedule-item title + location fields
 * (owner-approved Dec 15, 2026): tappable chips + free text, never a
 * constraining dropdown. Presets carry a category key stored on the
 * schedule item so agenda icons (and later affiliate hooks — dining,
 * golf) can key off it without changing how users type.
 */

export interface TitlePreset {
  label: string;
  category: string;
  icon: string;
}

export const TITLE_PRESETS: TitlePreset[] = [
  { label: "Tee time", category: "golf", icon: "⛳" },
  { label: "Dinner reservation", category: "dining", icon: "🍽️" },
  { label: "Lunch", category: "dining", icon: "🥪" },
  { label: "Breakfast", category: "dining", icon: "☕" },
  { label: "Check-in", category: "stay", icon: "🔑" },
  { label: "Checkout", category: "stay", icon: "🧳" },
  { label: "Flight lands", category: "travel", icon: "🛬" },
  { label: "Flight departs", category: "travel", icon: "🛫" },
  { label: "Uber / car service", category: "transport", icon: "🚗" },
  { label: "Rental car pickup", category: "transport", icon: "🚙" },
  { label: "Groceries", category: "shopping", icon: "🛒" },
  { label: "Pool / beach day", category: "leisure", icon: "🏖️" },
  { label: "Tickets / show", category: "activity", icon: "🎟️" },
  { label: "Tour / excursion", category: "activity", icon: "🗺️" },
  { label: "Spa", category: "leisure", icon: "💆" },
  { label: "Poker night", category: "social", icon: "🃏" },
  { label: "Birthday celebration", category: "social", icon: "🎂" },
  { label: "Group photo", category: "social", icon: "📸" },
  { label: "Free time", category: "leisure", icon: "🌤️" },
];

/** Shown on an empty title field before the user types. */
export const TOP_TITLE_PRESETS = TITLE_PRESETS.slice(0, 6);

export const SCHEDULE_CATEGORIES = new Set(TITLE_PRESETS.map((p) => p.category));

const ICON_BY_CATEGORY: Record<string, string> = Object.fromEntries(
  TITLE_PRESETS.map((p) => [p.category, p.icon])
);

export function categoryIcon(category?: string): string | undefined {
  return category ? ICON_BY_CATEGORY[category] : undefined;
}

/** Category for an exact (case-insensitive) preset label, else undefined. */
export function presetCategoryForTitle(title: string): string | undefined {
  const t = title.trim().toLowerCase();
  return TITLE_PRESETS.find((p) => p.label.toLowerCase() === t)?.category;
}

/** Server-side guard: only known category keys persist. */
export function cleanCategory(category?: string): string | undefined {
  const c = category?.trim().toLowerCase();
  return c && SCHEDULE_CATEGORIES.has(c) ? c : undefined;
}

/** Generic "Where?" suggestions, after trip-used locations. */
export const LOCATION_PRESETS: { label: string; icon: string }[] = [
  { label: "Airport", icon: "✈️" },
  { label: "Hotel / house", icon: "🏨" },
  { label: "Restaurant", icon: "🍽️" },
  { label: "Golf course", icon: "⛳" },
  { label: "Beach", icon: "🏖️" },
  { label: "Pool", icon: "🏊" },
];
