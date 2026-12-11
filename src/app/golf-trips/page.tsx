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
  title: "Golf Trip Planner — MyVacaPlanner",
  description:
    "Plan the whole golf trip in one link: who's in, flight arrivals, every round on a shared schedule, the house, and every split settled. No password, no app install — a quick email code is the only sign-in.",
  alternates: { canonical: "/golf-trips" },
  openGraph: {
    type: "website",
    siteName: "MyVacaPlanner",
    title: "Golf Trip Planner — MyVacaPlanner",
    description:
      "One link for the whole golf trip: crew & RSVPs, arrivals board, tee-time schedule, the house, and easy splits. No password, no app install — a quick email code is the only sign-in.",
    url: "https://myvacaplanner.com/golf-trips",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "MyVacaPlanner — every trip, one link" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Golf Trip Planner — MyVacaPlanner",
    description:
      "One link for the whole golf trip: RSVPs, arrivals, schedule, and split expenses. No password — just the link and a quick email code.",
    images: ["/og.png"],
  },
};

export default function GolfTripsPage() {
  return (
    <UseCasePage
      path="/golf-trips"
      eyebrow="Golf trips"
      title="The golf trip, minus the 300-message group chat"
      intro="Eight to twelve golfers, three or four rounds, one big house — and one person stuck organizing all of it. MyVacaPlanner puts the crew, the flights, the tee times, the house, and the money in a single link everyone can open."
      painsTitle="The group-chat way breaks down fast"
      pains={[
        "Tee times live in the organizer's inbox; nobody else knows Saturday's first tee until Friday night.",
        "“Who's actually in?” changes weekly — and the house deposit was split by the old count.",
        "Flights land across six airlines and five hours, and airport runs get planned in the arrivals hall.",
        "The house, the groceries, and the rounds sit in three different apps, and one guy fronts all of it.",
        "“What time is dinner?” gets asked forty times, because the plan lives in a chat thread from March.",
      ]}
      features={[
        {
          icon: UsersIcon,
          title: "Crew & RSVPs",
          text: "Share one link and watch who's in, who's a maybe, and who's out — the headcount the house and the tee sheet are actually booked on.",
        },
        {
          icon: PlaneIcon,
          title: "Arrivals board",
          text: "Everyone adds their own flight; the trip page lines up every landing at the destination so airport runs plan themselves.",
        },
        {
          icon: CalendarIcon,
          title: "One shared plan",
          text: "Every round, dinner, and rest block on a day-by-day schedule the whole crew sees — add a tee time once and nobody has to ask again.",
        },
        {
          icon: HomeIcon,
          title: "Stay tab",
          text: "The house address, check-in and checkout, door and Wi-Fi details — the stuff that otherwise gets texted one person at a time.",
        },
        {
          icon: CoinsIcon,
          title: "Easy splits",
          text: "House, groceries, and tee-time deposits split evenly in the Money tab. Settle-up payments get recorded, so “did I pay you back?” has an answer.",
        },
        {
          icon: SunIcon,
          title: "Off-course activities",
          text: "Bookable activities near your destination, matched to your trip dates — an airboat afternoon for the rest block — addable straight into the plan.",
        },
      ]}
      itineraryTitle="A golf weekend, sketched"
      itinerary={[
        { day: "Friday", items: ["Flights land through the day — arrivals board runs the airport pickups", "Check in at the house, grocery & cooler run", "Welcome dinner, first round's pairings announced"] },
        { day: "Saturday", items: ["Round 1, morning tee times", "Clubhouse lunch and scores", "Rest block — pool, naps, no plans on purpose", "Dinner out, cards and settle-up back at the house"] },
        { day: "Sunday", items: ["Round 2", "Free afternoon — an airboat tour for whoever's still standing", "Last group dinner"] },
        { day: "Monday", items: ["Optional final 9", "Checkout, airport runs, wheels up"] },
      ]}
      sampleHeading="This sketch is a live trip page"
      sampleText="The weekend above isn't a mockup — it's our sample trip, a real MyVacaPlanner page with a fictional crew of eight, their flights, both rounds, the house, and the splits (three house shares already settled). Open it and click through every tab."
      faqs={[
        {
          q: "Does it cost anything?",
          a: "Planning is free — the whole trip, forever. An optional Organizer Pass ($19.99, one-time per trip) adds money tools for the organizer: who's actually paid each split, a group fund, co-organizers, and an itinerary lock. Your crew never pays anything.",
        },
        {
          q: "Do all the golfers need accounts or an app?",
          a: "No. There's nothing to install and no password to create — anyone with the trip link can open the page. To add or edit things, each person claims their name on the crew list with their email; that's their key, and it's the only sign-in there is.",
        },
        {
          q: "Does MyVacaPlanner book the tee times?",
          a: "No — you book rounds with the courses as usual, then put the tee times on the shared plan where everyone can see them. Bookable activities near your destination (tours, attractions) can be added to the plan with their booking links attached.",
        },
        {
          q: "How many golfers can it handle?",
          a: "Crews of 8–12 are the sweet spot, and there's no hard cap — RSVPs, flights, schedule, and splits all scale to the whole group.",
        },
      ]}
    />
  );
}
