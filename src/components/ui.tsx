/* Shared presentational bits for the travel-journal look:
   inline SVG icons, per-person avatars, and warm empty states. */

type IconProps = { className?: string };

export function CalendarIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M3 10h18M8 3v4M16 3v4" />
      <path d="M8.5 15.5l2.2 2.2 4.3-4.4" strokeWidth="2.2" />
    </svg>
  );
}

export function PlaneIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M21.5 15.5v-2l-8.5-5V3.2a1.2 1.2 0 0 0-2.4 0v5.3l-8.5 5v2l8.5-2.6v5.2l-2.3 1.7v1.4l3.5-1 3.5 1v-1.4l-2.3-1.7v-5.2l8.5 2.6z" />
    </svg>
  );
}

export function PlaneLandIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <g transform="rotate(24 12 9)">
        <path d="M21.5 13.9v-1.7l-7.3-4.3V3.4a1 1 0 0 0-2 0v4.5L4.9 12.2v1.7l7.3-2.2v4.4l-2 1.5v1.2l3-0.9 3 0.9v-1.2l-2-1.5v-4.4l7.3 2.2z" />
      </g>
      <rect x="2.5" y="20" width="19" height="1.8" rx="0.9" />
    </svg>
  );
}

export function PlaneTakeoffIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <g transform="rotate(-24 12 9)">
        <path d="M21.5 13.9v-1.7l-7.3-4.3V3.4a1 1 0 0 0-2 0v4.5L4.9 12.2v1.7l7.3-2.2v4.4l-2 1.5v1.2l3-0.9 3 0.9v-1.2l-2-1.5v-4.4l7.3 2.2z" />
      </g>
      <rect x="2.5" y="20" width="19" height="1.8" rx="0.9" />
    </svg>
  );
}

export function CoinsIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <circle cx="9" cy="9" r="6" />
      <path d="M14.5 5.1a6 6 0 1 1-4.4 9.4M9 6.5v5M7.2 7.8c.5-.5 1.1-.7 1.8-.7 1 0 1.8.6 1.8 1.4 0 2-3.6 1.2-3.6 3.1 0 .8.8 1.4 1.8 1.4.7 0 1.3-.2 1.8-.7" />
    </svg>
  );
}

export function UsersIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3.5 19.5c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5" />
      <path d="M16 5.2a3.5 3.5 0 0 1 0 5.9M17.8 15.3c1.5.7 2.4 2 2.7 4.2" />
    </svg>
  );
}

export function HomeIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M3 10.8 12 3l9 7.8" />
      <path d="M5.5 9.5V21h13V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </svg>
  );
}

export function PinIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" />
    </svg>
  );
}

/** Google Maps search URL for a free-text place/address. */
export function mapsUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/* ---- Destination covers (facelift 2026-11-16) ---- */

/* Deep, imagery-forward gradients for trip covers — one per trip,
 * picked deterministically from the slug so a trip always keeps its
 * cover. All stay inside the brand family (ink-teal base, coral /
 * amber / lagoon accents). */
const COVER_GRADIENTS = [
  "from-[#052E36] via-[#0B5563] to-[#0E6B7A]",
  "from-[#2A1B3D] via-[#0B5563] to-[#0E6B7A]",
  "from-[#052E36] via-[#14524B] to-[#2F7A5E]",
  "from-[#3D1E1B] via-[#7A2E22] to-[#C4503F]",
  "from-[#052E36] via-[#0E4A5E] to-[#2F6F79]",
  "from-[#1B2A3D] via-[#0B5563] to-[#3E7A72]",
];

export function coverGradient(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return COVER_GRADIENTS[hash % COVER_GRADIENTS.length];
}

/* Nature covers (owner rule, Dec 6, 2026): a trip's cover ties to the
 * nature of the trip — golf wears links green, beach wears lagoon,
 * ski wears ice slate, desert wears dune amber, a city trip wears
 * midnight. Matched on the trip's name + destination; anything that
 * matches nothing keeps its deterministic slug cover above. */
const NATURE_GRADIENTS: { keywords: string[]; gradient: string }[] = [
  {
    keywords: ["golf", "ireland", "irish", "scotland", "pebble beach", "augusta"],
    gradient: "from-[#07231A] via-[#0E4D2E] to-[#2E7D4F]",
  },
  {
    keywords: ["beach", "ocean", "island", "coast", "bahamas", "caribbean", "hawaii", "maui", "cancun", "miami", "lake"],
    gradient: "from-[#04222E] via-[#0B5563] to-[#12808F]",
  },
  {
    keywords: ["ski", "snow", "mountain", "alps", "aspen", "vail", "park city", "whistler", "vermont"],
    gradient: "from-[#0E2233] via-[#274B63] to-[#5B84A3]",
  },
  {
    keywords: ["desert", "scottsdale", "phoenix", "arizona", "palm springs", "sedona", "moab"],
    gradient: "from-[#2E1A08] via-[#7A4416] to-[#C07F3E]",
  },
  {
    keywords: ["new york", "nyc", "chicago", "boston", "paris", "london", "tokyo", "philadelphia", "vegas", "las vegas", "nashville", "austin", "denver", "seattle", "san francisco", "los angeles"],
    gradient: "from-[#141A2E] via-[#2A3350] to-[#4A5578]",
  },
];

export function coverGradientForTrip(trip: { name?: string; location?: string; slug: string }): string {
  const haystack = `${trip.name ?? ""} ${trip.location ?? ""}`.toLowerCase();
  for (const nature of NATURE_GRADIENTS) {
    if (nature.keywords.some((k) => haystack.includes(k))) return nature.gradient;
  }
  return coverGradient(trip.slug);
}

export function SunIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className={className} aria-hidden>
      <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
      <path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5 5l1.7 1.7M17.3 17.3 19 19M19 5l-1.7 1.7M6.7 17.3 5 19" />
    </svg>
  );
}

export function CheckIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M4.5 12.5l5 5 10-11" />
    </svg>
  );
}

export function ArrowRightIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

export function PaperPlaneIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M21.5 2.5 11 13" />
      <path d="M21.5 2.5 14.8 21.5l-3.8-8.5-8.5-3.8 19-6.7z" />
    </svg>
  );
}

export function StarIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9L12 2.6z" />
    </svg>
  );
}

export function LockIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
      <circle cx="12" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ContactsIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="5" y="3" width="14" height="18" rx="2.5" />
      <circle cx="12" cy="10" r="2.6" />
      <path d="M8.2 17.2c.8-1.7 2.2-2.5 3.8-2.5s3 .8 3.8 2.5" />
    </svg>
  );
}

export function ClockIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  );
}

/* ---- Avatars ---- */

/* Sleek pass (2026-11-11): the candy-bright palette is muted to deep,
 * desaturated tones — same eight-way spread, grown-up register. */
const PERSON_COLORS: { bg: string; fg: string }[] = [
  { bg: "#C4503F", fg: "#FFFFFF" }, // muted coral
  { bg: "#B9852F", fg: "#FFFFFF" }, // ochre
  { bg: "#2F6F79", fg: "#FFFFFF" }, // teal
  { bg: "#3E7A72", fg: "#FFFFFF" }, // lagoon
  { bg: "#A96A44", fg: "#FFFFFF" }, // clay
  { bg: "#8F8148", fg: "#FFFFFF" }, // olive gold
  { bg: "#0B5563", fg: "#FFFFFF" }, // deep teal
  { bg: "#54677A", fg: "#FFFFFF" }, // slate
];

export function personColor(name: string): { bg: string; fg: string } {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return PERSON_COLORS[hash % PERSON_COLORS.length];
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Avatar({
  name,
  size = "md",
  className = "",
}: {
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const c = personColor(name);
  const dims =
    size === "sm"
      ? "h-8 w-8 text-xs"
      : size === "lg"
        ? "h-12 w-12 text-base"
        : "h-10 w-10 text-sm";
  return (
    <span
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-display font-bold shadow-sm ${dims} ${className}`}
      style={{ backgroundColor: c.bg, color: c.fg }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

/* ---- Empty states ---- */

export function EmptyState({
  icon,
  tint = "#FDF0DA",
  title,
  line,
  children,
}: {
  icon: React.ReactNode;
  tint?: string;
  title: string;
  line: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-4 py-8 text-center">
      <span
        className="flex h-20 w-20 items-center justify-center rounded-full text-teal shadow-inner"
        style={{ backgroundColor: tint }}
      >
        {icon}
      </span>
      <h4 className="mt-4 font-display text-lg font-bold text-teal-dark">{title}</h4>
      <p className="mt-1 max-w-xs text-sm font-medium text-ink-soft">{line}</p>
      {children}
    </div>
  );
}

/* ---------------- Contact Picker (phone contacts) ----------------
   The Contact Picker API is user-driven by design: the OS picker only
   opens from a tap, and the page only ever receives the names the user
   picked — no silent contacts access. Available in Android Chrome (and
   Safari behind a flag); everywhere else these helpers simply report
   "unavailable" and callers hide the button entirely. */

type ContactPickerContact = { name?: string[] };
type ContactsManagerLike = {
  select: (properties: string[], options?: { multiple?: boolean }) => Promise<ContactPickerContact[]>;
};

/** True only where navigator.contacts.select actually exists. */
export function contactsPickerAvailable(): boolean {
  return (
    typeof navigator !== "undefined" &&
    "contacts" in navigator &&
    typeof window !== "undefined" &&
    "ContactsManager" in window
  );
}

/** Open the OS contact picker and return the picked display names
 *  (trimmed, non-empty). Must be called from a user-gesture handler.
 *  Rejects if the user dismisses the picker — callers treat that as a
 *  silent no-op. */
export async function pickContactNames(multiple: boolean): Promise<string[]> {
  const contacts = (navigator as Navigator & { contacts?: ContactsManagerLike }).contacts;
  if (!contacts) return [];
  const picked = await contacts.select(["name"], { multiple });
  const names: string[] = [];
  for (const c of picked ?? []) {
    const n = c.name?.find((x) => x && x.trim());
    if (n && n.trim()) names.push(n.trim());
  }
  return names;
}
