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
  title: "Bachelorette Trip Planner — MyVacaPlanner",
  description:
    "One link for the whole bachelorette weekend: who's in, flight arrivals, the shared plan, the house, and splits nobody has to chase. Free to plan — no password, no app install, just a quick email code.",
  alternates: { canonical: "/bachelorette-trips" },
  openGraph: {
    type: "website",
    siteName: "MyVacaPlanner",
    title: "Bachelorette Trip Planner — MyVacaPlanner",
    description:
      "One link for the whole bachelorette weekend: crew & RSVPs, arrivals board, the shared plan, the house, and easy splits. No password, no app install — a quick email code is the only sign-in.",
    url: "https://myvacaplanner.com/bachelorette-trips",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "MyVacaPlanner — every trip, one link" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Bachelorette Trip Planner — MyVacaPlanner",
    description:
      "One link for the whole bachelorette weekend: RSVPs, arrivals, schedule, and split expenses. No password — just the link and a quick email code.",
    images: ["/og.png"],
  },
};

export default function BacheloretteTripsPage() {
  return (
    <UseCasePage
      path="/bachelorette-trips"
      eyebrow="Bachelorette trips"
      title="The bachelorette weekend, planned without the spreadsheet"
      intro="One maid of honor, ten guests, three group chats, and a bride who should see none of the logistics. MyVacaPlanner gives the weekend a single home: who's in, when everyone lands, what's on, where you're staying, and who owes who — in one link."
      painsTitle="The MOH group-chat tax"
      pains={[
        "Who's in and who's out stays fuzzy until deposits are due — then it's a scramble.",
        "One person fronts the house and spends the month after the trip chasing Venmo requests.",
        "The itinerary lives in a Notes app screenshot that half the group never opens.",
        "Flights land all Friday afternoon and nobody knows who's sharing a ride from the airport.",
        "Big calls — boat day or spa day, fancy dinner or casual — get relitigated in chat for weeks.",
      ]}
      features={[
        {
          icon: UsersIcon,
          title: "Crew & RSVPs",
          text: "One link, one list: in, maybe, out. The bride's whole crew sees the same headcount the house and the dinner reservation are booked on.",
        },
        {
          icon: CalendarIcon,
          title: "One shared plan",
          text: "Dinners, the boat day, glam night — a day-by-day schedule everyone can open the morning of, instead of scrolling a chat for the address.",
        },
        {
          icon: CoinsIcon,
          title: "Splits nobody chases",
          text: "House, decorations, the big dinner — split evenly in the Money tab, with settle-up payments recorded. Nobody fronts-and-forgets, and nobody gets an awkward text in June.",
        },
        {
          icon: SunIcon,
          title: "Polls for the big calls",
          text: "Boat day vs. spa day settled with an actual vote on the trip page, not 200 messages — the group decides once and it's written down.",
        },
        {
          icon: HomeIcon,
          title: "Stay tab",
          text: "The rental's address, check-in time, door code, and Wi-Fi in one place — no more “can you resend the Airbnb info?” at midnight.",
        },
        {
          icon: PlaneIcon,
          title: "Arrivals board",
          text: "Everyone adds their flight; landings line up on the trip page so ride-shares from the airport group themselves.",
        },
      ]}
      itineraryTitle="A bachelorette weekend, sketched"
      itinerary={[
        { day: "Friday", items: ["Flights land through the afternoon — arrivals board groups the airport rides", "Check in, decorate, stock the fridge from the shared shopping list", "Rooftop welcome dinner"] },
        { day: "Saturday", items: ["Slow morning — pool and brunch at the house", "The big activity (the poll picked it: boat day)", "Glam night — dinner, then out"] },
        { day: "Sunday", items: ["Farewell brunch", "Settle-up check in the Money tab before anyone leaves", "Departures through the afternoon"] },
      ]}
      sampleHeading="See a real trip page"
      sampleText="Our live sample is a golf trip — different crew, same page your weekend gets: crew and RSVPs, the arrivals board, the day-by-day plan, the stay, and the money, all in one link. Open it and tap through the tabs."
      faqs={[
        {
          q: "Does it cost anything?",
          a: "Planning is free — the whole trip, forever. An optional Organizer Pass ($19.99, one-time per trip) adds money tools for the organizer: who's actually paid each split, a group fund for big shared costs, co-organizers, and a pinned announcement. The guests never pay anything.",
        },
        {
          q: "Do the guests need to download an app or make an account?",
          a: "Neither. Anyone with the trip link can open the page in a browser. To add or edit things, each guest claims their name on the crew list with their email — that's their key, and it's the only sign-in there is.",
        },
        {
          q: "How do the splits actually work?",
          a: "Whoever pays logs the expense and picks who it's split among — the Money tab splits it evenly and tracks the running balances. When someone pays their share back, the transfer is recorded, so there's never a “wait, did I already pay you?” thread.",
        },
        {
          q: "Can I plan the trip before everyone commits?",
          a: "Yes — that's the point of the RSVP list. Start the trip, share the link, and let in / maybe / out sort itself out in the open, where the house size and dinner count can follow the real numbers.",
        },
      ]}
    />
  );
}
