import type { Metadata } from "next";
import Link from "next/link";
import GolfWaitlistForm from "@/components/GolfWaitlistForm";
import { CheckIcon, CoinsIcon, StarIcon, UsersIcon } from "@/components/ui";

export const metadata: Metadata = {
  title: "Golf Side-Games Scorer — skins, Nassau & Wolf | MyVacaPlanner",
  description:
    "Coming if golfers want it: skins, Nassau, and Wolf scored live inside your MyVacaPlanner trip, with settle-up handled in the Money tab. $9.99 per trip add-on. Join the waitlist — no charge today.",
  alternates: { canonical: "/golf-games" },
  openGraph: {
    type: "website",
    siteName: "MyVacaPlanner",
    title: "Golf side-games, scored live in your trip",
    description:
      "Skins, Nassau, and Wolf with a live leaderboard and automatic settle-up — a $9.99/trip add-on we're building if enough organizers join the waitlist.",
    url: "https://myvacaplanner.com/golf-games",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "MyVacaPlanner — every trip, one link" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Golf side-games, scored live in your trip",
    description:
      "Skins, Nassau & Wolf inside MyVacaPlanner — $9.99/trip add-on, waitlist open, no charge today.",
    images: ["/og.png"],
  },
};

const GAMES = [
  {
    name: "Skins",
    text: "Every hole worth a skin, carryovers handled, running total the whole crew can see from their own carts.",
  },
  {
    name: "Nassau",
    text: "Front, back, and overall — presses tracked as they happen, not reconstructed from memory at dinner.",
  },
  {
    name: "Wolf",
    text: "Rotating Wolf, partner picks, lone-wolf doubles — points tallied hole by hole, no scorecard math.",
  },
];

const STEPS = [
  "Add the side-games add-on to your golf trip ($9.99, one-time per trip — planned price).",
  "Pick the game, set the stakes, and enter scores hole by hole from any phone in the group.",
  "Live leaderboard for the whole crew; when the round ends, the result drops straight into the Money tab settle-up.",
];

export default function GolfGamesPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-10">
      <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-coral">
        Golf trips · coming if you want it
      </p>
      <h1 className="mt-2 font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-teal-dark sm:text-5xl">
        Skins, Nassau &amp; Wolf — scored live, settled automatically
      </h1>
      <p className="mt-4 text-base font-medium leading-relaxed text-ink-soft sm:text-lg">
        Your MyVacaPlanner trip already runs the crew, the tee times, the house, and the
        splits. The side games still live on a soggy scorecard and a group-chat argument.
        We&apos;re planning a side-games scorer inside the trip — live leaderboard, hole-by-hole
        entry, and the final tally flowing straight into settle-up.
      </p>

      <section className="card mt-8 px-6 py-6 text-center">
        <p className="flex flex-wrap items-baseline justify-center gap-2">
          <span className="font-display text-3xl font-extrabold text-coral">$9.99</span>
          <span className="text-sm font-extrabold text-ink-soft">
            one-time per trip add-on · planned price
          </span>
        </p>
        <p className="mx-auto mt-2 max-w-lg text-sm font-medium leading-relaxed text-ink-soft">
          Honest status: this isn&apos;t built yet. We&apos;ll build it if enough trip organizers
          join the waitlist — join free, pay nothing today, and we&apos;ll email you only if it
          launches.
        </p>
        <div className="mt-5">
          <GolfWaitlistForm />
        </div>
      </section>

      <section className="mt-8 grid gap-4 sm:grid-cols-3">
        {GAMES.map((g) => (
          <article key={g.name} className="card px-5 py-5">
            <h2 className="flex items-center gap-2 font-display text-xl font-extrabold text-teal-dark">
              <StarIcon className="h-5 w-5 shrink-0 text-amber-dark" /> {g.name}
            </h2>
            <p className="mt-1.5 text-sm font-medium leading-relaxed text-ink-soft">{g.text}</p>
          </article>
        ))}
      </section>

      <section className="card mt-4 px-6 py-6">
        <h2 className="flex items-center gap-2 font-display text-xl font-extrabold text-teal-dark">
          <UsersIcon className="h-5 w-5 shrink-0 text-teal" /> How it would work
        </h2>
        <ol className="mt-3 space-y-2.5">
          {STEPS.map((s, i) => (
            <li key={s} className="flex gap-3 text-sm font-medium leading-relaxed text-ink-soft">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal/10 font-display text-xs font-extrabold text-teal-dark">
                {i + 1}
              </span>
              {s}
            </li>
          ))}
        </ol>
        <p className="mt-4 flex items-start gap-2 text-sm font-medium leading-relaxed text-ink-soft">
          <CoinsIcon className="mt-0.5 h-4 w-4 shrink-0 text-teal" />
          No separate app, no second settle-up: the side-game result lands in the same Money
          tab as the house and grocery splits, so one payment squares the whole weekend.
        </p>
      </section>

      <section className="mt-8 space-y-4">
        {[
          {
            q: "Is this available now?",
            a: "Not yet — this page is the test. If enough organizers join the waitlist, we build it and email the list first. If not, we won't charge anyone for a feature nobody asked for.",
          },
          {
            q: "What would it cost?",
            a: "Planned at $9.99 one-time per trip as an add-on, paid by the organizer — your crew never pays. Joining the waitlist is free and commits you to nothing.",
          },
          {
            q: "Do I need a MyVacaPlanner trip first?",
            a: "No. Join the waitlist with just an email. When it launches it will live inside a trip page, alongside the schedule, flights, and splits — planning a trip is free.",
          },
        ].map((f) => (
          <article key={f.q} className="card px-6 py-5">
            <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-teal-dark">
              <CheckIcon className="h-4 w-4 shrink-0 text-teal" /> {f.q}
            </h2>
            <p className="mt-1.5 text-sm font-medium leading-relaxed text-ink-soft">{f.a}</p>
          </article>
        ))}
      </section>

      <p className="mt-8 text-center text-sm font-semibold text-ink-soft">
        Planning the trip itself?{" "}
        <Link href="/golf-trips" className="font-bold text-teal-dark underline decoration-amber decoration-2 underline-offset-2">
          See the golf trip planner
        </Link>{" "}
        or{" "}
        <Link href="/" className="font-bold text-teal-dark underline decoration-amber decoration-2 underline-offset-2">
          start a free trip
        </Link>
        .
      </p>
    </main>
  );
}
