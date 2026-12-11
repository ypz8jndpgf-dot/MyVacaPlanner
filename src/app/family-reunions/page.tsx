import type { Metadata } from "next";
import UseCasePage from "@/components/UseCasePage";
import {
  CalendarIcon,
  CoinsIcon,
  HomeIcon,
  PlaneIcon,
  SunIcon,
  UsersIcon,
} from "@/components/ui";

export const metadata: Metadata = {
  title: "Family Reunion Planner — MyVacaPlanner",
  description:
    "Plan the family reunion in one link the whole family can open: who's coming, when flights land, the day-by-day plan, the house, and shared costs split fairly. No password — just the link and a quick email code.",
  alternates: { canonical: "/family-reunions" },
  openGraph: {
    type: "website",
    siteName: "MyVacaPlanner",
    title: "Family Reunion Planner — MyVacaPlanner",
    description:
      "One link for the whole reunion: who's coming, arrivals board, the shared plan, the house, and shared costs split fairly. No password, no app install — a quick email code is the only sign-in.",
    url: "https://myvacaplanner.com/family-reunions",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "MyVacaPlanner — every trip, one link" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Family Reunion Planner — MyVacaPlanner",
    description:
      "One link for the whole reunion: RSVPs, arrivals, schedule, the house, and split costs. No password — just the link and a quick email code.",
    images: ["/og.png"],
  },
};

export default function FamilyReunionsPage() {
  return (
    <UseCasePage
      path="/family-reunions"
      eyebrow="Family reunions"
      title="The family reunion, in one link the whole family can open"
      intro="Three generations, five households, six departure cities — and one cousin who somehow became the organizer. MyVacaPlanner puts who's coming, when everyone lands, the plan, the house, and the shared costs in a single link that works for the whole family, grandparents included."
      painsTitle="Why reunion planning sprawls"
      pains={[
        "Every household runs its own group chat, so no two branches of the family have the same plan.",
        "Half the family won't install a new app or create another account — and they're the half you most need to reach.",
        "“Who's bringing what” gets sorted three times, and you still end up with four potato salads and no ice.",
        "The rental house and the big grocery runs land on one household's card, and splitting it afterward is delicate.",
        "Flights from six cities land across two days, and pickup duty is arranged by phone tag.",
      ]}
      features={[
        {
          icon: UsersIcon,
          title: "Just a link — no password",
          text: "There's nothing to install and no password to invent. Anyone with the link opens the trip page in any browser, which is exactly what extended family needs.",
        },
        {
          icon: CalendarIcon,
          title: "One plan for every branch",
          text: "Cookouts, the family photo, the big outing — one day-by-day schedule every household sees, so the plan stops depending on who forwarded what.",
        },
        {
          icon: HomeIcon,
          title: "Stay tab",
          text: "The house address, check-in, door and Wi-Fi details in one place — the information that otherwise gets phoned around on arrival day.",
        },
        {
          icon: CoinsIcon,
          title: "Shared costs, split fairly",
          text: "The house and the big shared runs go in the Money tab, split evenly among the households you pick. Settle-up payments are recorded — no end-of-trip kitchen-table math.",
        },
        {
          icon: SunIcon,
          title: "Lists & polls",
          text: "A shared shopping list and a to-bring list (who's got the cooler, the cornhole set, the baby gate), plus polls for the questions the whole family votes on.",
        },
        {
          icon: PlaneIcon,
          title: "Arrivals board",
          text: "Each household adds its flights; every landing lines up on one board, so airport pickups stop being phone tag.",
        },
      ]}
      itineraryTitle="A reunion weekend, sketched"
      itinerary={[
        { day: "Friday", items: ["Households land and drive in through the day — arrivals board runs pickups", "Check in, claim rooms, first grocery run from the shared list", "Welcome cookout at the house"] },
        { day: "Saturday", items: ["Slow breakfast, to-bring list covers the beach/lake gear", "The big group outing — bookable activities near the house, matched to your dates", "Family photo before dinner, then the big group meal"] },
        { day: "Sunday", items: ["Free morning — leftovers, pool, packing", "Farewell brunch and the settle-up check in the Money tab", "Departures through the afternoon and evening"] },
      ]}
      sampleHeading="See a real trip page"
      sampleText="Our live sample is a golf trip — different crew, same page your reunion gets: who's coming, the arrivals board, the day-by-day plan, the stay, and the money, all behind one link. Open it and tap through the tabs."
      faqs={[
        {
          q: "Does it cost anything?",
          a: "Planning is free — the whole trip, forever. An optional Organizer Pass ($19.99, one-time per trip) adds money tools for the organizer: who's actually paid each split, a group fund for the big shared costs, co-organizers, and a pinned announcement. Everyone else never pays anything.",
        },
        {
          q: "My parents are not app people. Will this work for them?",
          a: "That's who it's built for. There's no app to install and no password to create — they tap the link and the whole trip is there. If they want to add a flight or check the plan, they claim their name on the list with their email; viewing never needs even that.",
        },
        {
          q: "Who can see our reunion page?",
          a: "Anyone holding the link — the link is the key. Share it the way you'd share a password: family only. Only people on the crew list can make changes.",
        },
        {
          q: "How do splits work across households?",
          a: "Whoever pays logs the expense and picks who it's split among — all households, or just some. The Money tab splits it evenly and tracks balances; when a household pays its share back, the transfer is recorded for everyone to see.",
        },
      ]}
    />
  );
}
