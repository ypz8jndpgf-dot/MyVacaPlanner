export type Rsvp = "in" | "out" | "maybe";

export interface Attendee {
  id: string;
  name: string;
  rsvp: Rsvp;
  isOrganizer: boolean;
  createdAt: number;
  /** Contact email — the identity anchor. Required by the API for every new
   *  join, claim, and trip creation since Nov 26, 2026; optional in the type
   *  only because pre-email records don't have one (those attendees are
   *  prompted for it when they next claim their name). Used for trip mail
   *  only — never marketing, never shared outside the trip. */
  email?: string;
  /** Optional payment handles (no @ / $ prefix) for one-tap settle-up links. */
  venmo?: string;
  cashapp?: string;
}

export interface ScheduleItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM (24h) or free text
  location?: string;
  notes?: string;
  /** Booking link carried by items added from the activities strip
   *  (the affiliate-tracked Viator product URL). Rendered as a
   *  "Book on Viator" chip; also how the strip knows it's added. */
  url?: string;
  /** Preset category key (golf/dining/stay/…) when the title came
   *  from a suggestion chip; cleared when edited away. See
   *  lib/schedule-presets.ts. Absent on free-text/legacy items. */
  category?: string;
  createdBy: string; // attendee id
  createdAt: number;
}

export type FlightDirection = "inbound" | "outbound";

export interface Flight {
  id: string;
  attendeeId: string;
  direction: FlightDirection;
  airline: string;
  flightNumber: string;
  date: string; // YYYY-MM-DD
  departTime: string; // HH:MM
  arriveTime: string; // HH:MM
  fromAirport: string;
  toAirport: string;
  createdBy: string; // attendee id
  createdAt: number;
}

/** How an attendee's share was actually paid (Organizer Pass tracking). */
export type SharePaymentMethod = "venmo" | "cashapp" | "card" | "cash";

/** One attendee's recorded payment toward one expense share, or toward
 *  the group fund. A share is either marked paid (whole share) or not. */
export interface SharePayment {
  paidAt: number;
  method: SharePaymentMethod;
  txnRef?: string;
}

export interface ReceiptItem {
  name: string;
  amountCents: number;
  assignedTo: string[]; // attendee ids sharing this item
}

export interface ReceiptDetail {
  merchant?: string;
  items: ReceiptItem[];
  taxCents: number;
  tipCents: number;
}

export interface Expense {
  id: string;
  description: string;
  amountCents: number;
  paidBy: string; // attendee id
  splitAmong: string[]; // attendee ids; equal split unless shares set
  /** Unequal per-attendee shares in cents (receipt snap-split). When
   *  present, sums exactly to amountCents and drives balances. */
  shares?: Record<string, number>;
  /** Itemized receipt breakdown when created via snap-split. The
   *  receipt photo itself is never stored. */
  receipt?: ReceiptDetail;
  date: string; // YYYY-MM-DD
  createdBy: string; // attendee id
  createdAt: number;
  /** Organizer Pass paid-up tracking: attendee id -> share payment mark.
   *  Absent on free trips and on expenses logged before the pass. */
  payments?: Record<string, SharePayment>;
}

/** Organizer Pass purchase record (one-time per trip, set by the Stripe
 *  webhook only — never trusted from a client or a redirect). */
export interface TripPass {
  purchasedAt: number;
  byName: string; // organizer attendee name at purchase time
  stripeSessionId: string;
}

/** Group fund: a flat per-person amount the crew chips in (house deposit,
 *  tee times…). Tracked against `fundPayments` on the trip. */
export interface TripFund {
  label: string;
  perPersonCents: number;
}

/** Pinned organizer announcement, shown at the top of the Plan tab. */
export interface TripAnnouncement {
  text: string;
  byName: string;
  at: number;
  /** Set only on automatic announcements: "pass-upgrade" (pinned by the
   *  Stripe webhook / synthesized for owner-comped trips; renders as the
   *  Premium banner) and "stay-nudge" (synthesized by the trip GET when a
   *  trip is ~14 days out with no stay saved; renders as the plain card
   *  even on free trips). Organizer-written announcements never carry it. */
  auto?: "pass-upgrade" | "stay-nudge";
}

export interface ShoppingItem {
  id: string;
  name: string;
  quantity?: string;
  note?: string;
  checked: boolean;
  checkedBy?: string; // attendee id
  createdBy: string; // attendee id
  createdAt: number;
}

export interface PollOption {
  id: string;
  text: string;
  votes: string[]; // attendee ids; one vote per attendee per poll
}

export interface Poll {
  id: string;
  question: string;
  options: PollOption[];
  closed: boolean;
  createdBy: string; // attendee id
  createdAt: number;
}

/** A shared to-bring / packing item: like a shopping item, plus who brings it. */
export interface PackingItem {
  id: string;
  name: string;
  quantity?: string;
  note?: string;
  assignedTo?: string; // attendee id who'll bring it
  checked: boolean; // packed / handled
  checkedBy?: string; // attendee id
  createdBy: string; // attendee id
  createdAt: number;
}

/** A recorded settle-up transfer (someone actually paid someone back). */
export interface Payment {
  id: string;
  fromId: string;
  toId: string;
  amountCents: number;
  createdAt: number;
}

/** Where the crew is staying — one stay per trip, editable by any attendee. */
export interface LodgingInfo {
  /** "Airbnb", a hotel name, "Mom's house"… */
  name: string;
  address?: string;
  /** Free text, e.g. "Fri 3pm" / "Mon 11am". */
  checkIn?: string;
  checkOut?: string;
  /** Door / gate / lockbox code. */
  accessCode?: string;
  /** Wi-Fi network name. */
  wifi?: string;
  wifiPassword?: string;
  /** Host or front-desk contact. */
  contact?: string;
  /** Listing / booking link (Airbnb, hotel, …). */
  url?: string;
  notes?: string;
  updatedBy?: string;
  updatedAt?: number;
}

/**
 * The organizer's recommended stay (Stay22 incentives lever 2, Dec 2026):
 * one hotel/house/area the organizer pins at the top of everyone's Stay
 * tab. A recommendation, NOT a booking — it never fills `lodging`.
 * Carries no secrets (no address, no codes), so it is safe to show to
 * any trip-link holder exactly as stored.
 */
export interface OrganizerPick {
  /** Hotel/house name or area label, e.g. "Disney Springs area". */
  name: string;
  /** Optional listing/booking link (https only, enforced by the route). */
  url?: string;
  /** Optional one-liner: why this one. */
  note?: string;
  /** Organizer attendee id who set the current pick. */
  byId: string;
  at: number;
}

/**
 * One crew member's self-reported booking (Stay22 incentives lever 3,
 * Dec 2026): they tapped "I booked here" and gave a neighborhood/area
 * label. Powers the herd line ("3 of your crew are staying near …").
 * Deliberately NOT part of LodgingInfo — the trip keeps one home-base
 * stay; this is a per-person signal. Privacy by construction: the only
 * fields are who and an area label — never a hotel name, address, or
 * confirmation detail, and per-person records carry no door code /
 * Wi-Fi password.
 */
export interface BookedStay {
  attendeeId: string;
  /** Neighborhood/area label, free text (route-capped at 60 chars). */
  areaLabel: string;
  at: number;
}

export interface Trip {
  slug: string;
  name: string;
  location: string;
  lodging?: LodgingInfo;
  /** Organizer's pinned stay recommendation (see OrganizerPick). */
  organizerPick?: OrganizerPick;
  /** Crew members' self-reported bookings (see BookedStay). */
  bookedStays?: BookedStay[];
  /** Set when the organizer dismisses the automatic two-weeks-out stay
   *  announcement: the GET synthesizes it only while this is unset, no
   *  stay is saved, and the trip is inside the 14-day window. Separate
   *  from announcementSuppressed, which belongs to the pass banner. */
  stayNudgeDismissed?: boolean;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  createdAt: number;
  attendees: Attendee[];
  schedule: ScheduleItem[];
  flights: Flight[];
  expenses: Expense[];
  payments: Payment[];
  shopping: ShoppingItem[];
  polls: Poll[];
  packing: PackingItem[];
  /* ---- Organizer Pass (all optional; absent on free trips) ---- */
  /** Set by the Stripe webhook when the one-time pass is purchased. */
  pass?: TripPass;
  /** Attendee ids with organizer powers, creator first. When absent,
   *  derived from attendees' isOrganizer flags (see organizerIds()). */
  organizers?: string[];
  /** Group fund definition; payments tracked in fundPayments. */
  fund?: TripFund;
  /** Fund paid marks: attendee id -> payment mark. */
  fundPayments?: Record<string, SharePayment>;
  /** Pinned announcement at the top of the Plan tab. */
  announcement?: TripAnnouncement;
  /** Set when the organizer clears an announcement: stops the automatic
   *  pass-upgrade banner from being re-synthesized for owner-comped trips
   *  (the GET payload builds it on the fly when none is stored). Cleared
   *  again whenever a new announcement is pinned. */
  announcementSuppressed?: boolean;
  /** When true, only organizers may add/edit/delete schedule items. */
  itineraryLocked?: boolean;
}

export type TestimonialTripType =
  | "golf"
  | "bachelorette"
  | "reunion"
  | "family"
  | "other";

/**
 * A customer testimonial submission (Dec 15, 2026). Pending by default;
 * only owner-approved entries ever render publicly, and only as first
 * name + last initial + trip type/destination — email is for follow-up
 * and is never published. Never seeded: an empty list means the
 * homepage section simply doesn't render.
 */
export interface Testimonial {
  id: string;
  /** Display name as submitted, e.g. "Sarah M." (capped, single line). */
  name: string;
  tripType: TestimonialTripType;
  destination: string;
  quote: string;
  /** Optional 1-5 stars. */
  rating?: number;
  /** Follow-up only — never published. */
  email?: string;
  /** Submitter checked "you may publish this". Required to approve. */
  permission: boolean;
  status: "pending" | "approved" | "rejected";
  createdAt: number;
  reviewedAt?: number;
}

/** Golf side-games waitlist entry (Dec 18, 2026 demand test).
 *  Email only — never published; aggregate counts only leave the API. */
export interface GolfWaitlistEntry {
  id: string;
  email: string;
  /** Where they came from, e.g. "fb-golf-trips", "homepage", "direct". */
  source: string;
  createdAt: number;
}

export interface DB {
  trips: Trip[];
  testimonials?: Testimonial[];
  golfWaitlist?: GolfWaitlistEntry[];
  /** Geocode cache: query string -> coordinates (Nominatim results). */
  geo?: Record<string, { lat: number; lon: number }>;
  /** Activity-strip measurement: catalog activity id (or "browse:<city>"
   *  for fallback-card clicks) -> aggregate counts. Counts only — no
   *  personal data, no per-trip or per-user breakdown. */
  activityStats?: Record<string, { clicks: number; adds: number }>;
}

export interface Transfer {
  fromId: string;
  toId: string;
  amountCents: number;
}
