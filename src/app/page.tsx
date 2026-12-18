"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { formatDate } from "@/lib/logic";
import VerifyEmail from "@/components/VerifyEmail";
import SignOutButton from "@/components/SignOutButton";
import LocationInput from "@/components/LocationInput";
import TestimonialsSection from "@/components/TestimonialsSection";
import {
  ArrowRightIcon,
  CalendarIcon,
  CoinsIcon,
  ContactsIcon,
  contactsPickerAvailable,
  pickContactNames,
  LockIcon,
  PaperPlaneIcon,
  PinIcon,
  coverGradientForTrip,
  mapsUrl,
  PlaneIcon,
  StarIcon,
  UsersIcon,
} from "@/components/ui";

interface TripSummary {
  slug: string;
  name: string;
  location: string;
  startDate: string;
  endDate: string;
  attendeeCount: number;
}

interface MyTripSummary extends TripSummary {
  isOrganizer: boolean;
  rsvp: string;
}

/* Decorative avatar-stack colors for the homepage (no names available
 * from the trip summaries — just the crew count). */
const STACK_COLORS = ["#C4503F", "#2F6F79", "#B9852F", "#3E7A72", "#0B5563", "#A96A44"];

function CrewStack({ count }: { count: number }) {
  if (count === 0) return null;
  const shown = Math.min(count, 5);
  return (
    <span className="flex items-center">
      <span className="flex -space-x-2">
        {Array.from({ length: shown }).map((_, i) => (
          <span
            key={i}
            className="h-7 w-7 rounded-full ring-2 ring-white"
            style={{ backgroundColor: STACK_COLORS[i % STACK_COLORS.length] }}
          />
        ))}
        {count > shown && (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-[10px] font-extrabold text-white ring-2 ring-white">
            +{count - shown}
          </span>
        )}
      </span>
      <span className="ml-2 text-xs font-bold text-ink-soft">
        {count} {count === 1 ? "traveler" : "travelers"}
      </span>
    </span>
  );
}

export default function HomePage() {
  const router = useRouter();
  const [trips, setTrips] = useState<TripSummary[]>([]);
  const [form, setForm] = useState({ name: "", location: "", startDate: "", endDate: "", organizerName: "", organizerEmail: "" });
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  // Contact Picker API exists only on some phones — the pick button
  // renders only where it can actually work.
  const [contactsOk, setContactsOk] = useState(false);
  useEffect(() => {
    setContactsOk(contactsPickerAvailable());
  }, []);

  // Verified identity on this device (passwordless email session). Creating
  // a trip requires the session to match the organizer email, so a trip can
  // only ever be born under its real organizer's verified identity.
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        const em = d?.email ?? null;
        setSessionEmail(em);
        if (em) setForm((f) => (f.organizerEmail ? f : { ...f, organizerEmail: em }));
      })
      .catch(() => {})
      .finally(() => setSessionLoaded(true));
  }, []);
  // The login session is the only email proof: organizer identity always
  // follows the signed-in email, never a separately typed/confirmed one.
  const organizerVerified = Boolean(sessionEmail);

  async function fillOrganizerFromContacts() {
    try {
      const names = await pickContactNames(false);
      if (names[0]) setForm((f) => ({ ...f, organizerName: names[0] }));
    } catch {
      /* picker dismissed — nothing to do */
    }
  }

  useEffect(() => {
    fetch("/api/trips")
      .then((r) => r.json())
      .then((d) => setTrips(d.trips ?? []))
      .catch(() => {});
  }, []);

  // The visitor's own trips (only trips their verified email is on).
  // Real trips are never on the public board — this private list is how
  // a member finds their way back from the homepage.
  const [myTrips, setMyTrips] = useState<MyTripSummary[]>([]);
  const [myTripsLoaded, setMyTripsLoaded] = useState(false);
  // Refetch whenever the verified identity changes: verifying on this page
  // (create-trip form) must surface Your trips immediately, not only after
  // a reload — Dec 10, 2026 owner report.
  useEffect(() => {
    fetch("/api/my-trips")
      .then((r) => r.json())
      .then((d) => setMyTrips(d.trips ?? []))
      .catch(() => {})
      .finally(() => setMyTripsLoaded(true));
  }, [sessionEmail]);

  // The hero form is the single entry point for starting a trip (step 1:
  // trip name only). The lower "Start a new adventure" card funnels here
  // instead of opening a second, competing create form.
  function scrollToHeroForm() {
    const el = document.getElementById("hero-trip-name");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.focus({ preventScroll: true });
  }

  // Sign out / switch inbox: clearing the session surfaces the email-code
  // sign-in again (Your trips + create sheet), so a different email can
  // take over on this device.
  function handleSignedOut() {
    setSessionEmail(null);
    setMyTrips([]);
    setForm((f) => ({ ...f, organizerEmail: "" }));
  }

  async function createTrip(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    // Friendly client-side validation (the server re-checks everything;
    // its field-name errors should never reach a human verbatim).
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
      today.getDate()
    ).padStart(2, "0")}`;
    if (!form.name.trim()) return setError("Give your trip a name first — “Lake House” will do.");
    if (!form.organizerName.trim()) return setError("Add your name so the crew knows who's organizing.");
    if (!sessionEmail)
      return setError("Sign in with your email above first — that's how the trip stays linked to you.");
    if (!form.location.trim()) return setError("Where to? Add a destination so weather, events and the map can join in.");
    if (!form.startDate || !form.endDate) return setError("Pick both days — touchdown and heading home.");
    if (form.startDate < todayStr)
      return setError("That start date is in the past — pick a day that's still to come (today counts!).");
    if (form.endDate < form.startDate)
      return setError("Heading-home day can't be before touchdown day — swap those dates?");
    setCreating(true);
    try {
      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, organizerEmail: sessionEmail ?? form.organizerEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const raw = typeof data.error === "string" ? data.error : "";
        setError(
          data.code === "VERIFY_REQUIRED"
            ? "Your sign-in expired — enter a fresh email code above, then create the trip again."
            : data.code === "EMAIL_REQUIRED"
              ? "We need a valid email for the organizer — sign in above and try again."
              : /required|YYYY-MM-DD|endDate|startDate/.test(raw)
                ? "Something in the trip details didn't look right — check the name, destination and dates, then try again."
                : raw || "We couldn't create the trip just now — please try again in a moment."
        );
        return;
      }
      try {
        localStorage.setItem(`mvp:me:${data.slug}`, data.organizerId);
        const mine: string[] = JSON.parse(localStorage.getItem("mvp:trips") ?? "[]");
        localStorage.setItem("mvp:trips", JSON.stringify([...new Set([...mine, data.slug])]));
      } catch {
        /* storage unavailable — the trip exists; the link still works */
      }
      router.push(`/t/${data.slug}`);
    } catch {
      setError("We couldn't reach MyVacaPlanner just now — check your connection and try again. Nothing was created.");
    } finally {
      setCreating(false);
    }
  }

  const todayStr = (() => {
    const t = new Date();
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  })();
  const featured = trips.find((t) => t.slug === "moyapalooza-2027");
  const others = trips
    .filter((t) => t.slug !== featured?.slug)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  return (
    <main className="pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: "MyVacaPlanner",
            url: "https://myvacaplanner.com",
            applicationCategory: "TravelApplication",
            operatingSystem: "Web",
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            description:
              "Group trip planner in one shareable link: invites and RSVP, a shared schedule, flight arrivals, crew polls, local events, and expenses split and settled — snap a receipt to split it item-by-item. No password or app install — just the link and a quick email code.",
          }),
        }}
      />
      {/* ------- Hero: clean cover, one big promise ------- */}
      <section className="relative overflow-hidden bg-gradient-to-b from-teal-deep via-teal to-teal-light">
        <div className="pointer-events-none absolute -right-24 -top-32 h-96 w-96 rounded-full bg-amber/20 blur-3xl" />
        <div className="pointer-events-none absolute -left-28 bottom-0 h-72 w-72 rounded-full bg-coral/15 blur-3xl" />

        <div className="relative mx-auto max-w-3xl px-5 pb-16 pt-10 sm:pt-14 lg:max-w-6xl">
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_290px] lg:items-center lg:gap-14">
            <div>
          <div className="flex items-center gap-3">
            <Image
              src="/logo.webp"
              alt="MyVacaPlanner"
              width={52}
              height={52}
              className="rounded-2xl shadow-lift ring-2 ring-white/25"
            />
            <div>
              <div className="font-display text-xl font-bold leading-none tracking-tight text-white">
                My<span className="text-amber">Vaca</span>Planner
              </div>
              <div className="mt-1 text-[11px] font-extrabold uppercase tracking-[0.28em] text-teal-mist/90">
                myvacaplanner.com
              </div>
            </div>
          </div>

          <h1 className="mt-10 max-w-2xl font-display text-5xl font-extrabold leading-[1.05] tracking-tight text-white sm:text-6xl">
            Every trip.
            <br />
            <span className="text-amber">One link.</span>
          </h1>
          <p className="mt-4 max-w-md text-[17px] font-medium leading-relaxed text-teal-mist">
            Who&apos;s in, who lands when, what&apos;s on, and who owes who — the whole trip in one
            place. No password, no app install — just the link and a quick email code.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!form.name.trim()) return;
              setShowCreate(true);
            }}
            className="mt-7 flex max-w-lg flex-col gap-3 sm:flex-row"
          >
            <label htmlFor="hero-trip-name" className="sr-only">
              What&apos;s the trip called?
            </label>
            <input
              id="hero-trip-name"
              required
              placeholder="Name your trip, e.g. Lake House"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="min-w-0 flex-1 rounded-full bg-white/95 px-5 py-3.5 text-base font-semibold text-ink outline-none placeholder:text-ink-soft/70 focus:ring-2 focus:ring-amber"
            />
            <button type="submit" className="btn-coral inline-flex shrink-0 items-center justify-center gap-2 px-7 py-3.5 text-base">
              <PaperPlaneIcon className="h-5 w-5" /> Plan a trip
            </button>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Link
              href="/t/sample-golf-orlando"
              className="inline-flex items-center gap-2 rounded-full bg-white/10 px-6 py-3.5 font-display text-base font-bold text-white ring-1 ring-white/40 transition hover:bg-white/20"
            >
              See a live sample trip <ArrowRightIcon className="h-4 w-4" />
            </Link>
            <span className="text-sm font-bold text-teal-mist">Free to start · share the link with your crew</span>
          </div>

          <p className="mt-4 flex items-center gap-1.5 text-[13px] font-semibold leading-snug text-teal-mist/90">
            <LockIcon className="h-4 w-4 shrink-0" />
            Anyone with the link can view the trip — only trip members can make changes.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-2 text-xs font-extrabold text-white">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/25">
              <UsersIcon className="h-4 w-4" /> Crew &amp; RSVPs
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/25">
              <PlaneIcon className="h-4 w-4" /> Arrivals board
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/25">
              <CalendarIcon className="h-4 w-4" /> Shared plan
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/25">
              <CoinsIcon className="h-4 w-4" /> Receipt snap-split
            </span>
          </div>
            </div>

            {/* Product tour in a phone frame — the reel asset, compressed
                for the web (public/hero-tour.mp4, poster-first so the hero
                text never waits on it). */}
            <div className="mx-auto mt-12 w-52 max-w-full sm:w-60 lg:mt-0 lg:w-full">
              <div className="rounded-[2.1rem] bg-ink p-2 shadow-lift ring-1 ring-white/25">
                <video
                  className="block aspect-[9/16] w-full rounded-[1.7rem] bg-teal-deep object-cover"
                  src="/hero-tour.mp4"
                  poster="/hero-tour-poster.jpg"
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  ref={(el) => {
                    if (el) el.muted = true;
                  }}
                  aria-label="A quick tour of a MyVacaPlanner trip page: crew and RSVPs, the arrivals board, the shared plan, and receipt snap-split"
                />
              </div>
              <p className="mt-3 text-center text-xs font-bold text-teal-mist/80">
                A real trip page — one link runs it all
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-3xl space-y-6 px-4 sm:px-5">
        {/* ------- Featured trip: cover card ------- */}
        {featured && (
          <button
            onClick={() => router.push(`/t/${featured.slug}`)}
            className="card group -mt-8 block w-full overflow-hidden p-0 text-left shadow-lift transition duration-200 hover:-translate-y-0.5"
          >
            <div className={`relative bg-gradient-to-br ${coverGradientForTrip(featured)} px-6 pb-5 pt-6`}>
              <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
              <div className="relative flex items-start justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.22em] text-white/80">
                  <PlaneIcon className="h-4 w-4 text-amber" /> Featured trip
                </span>
                <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-extrabold text-white ring-1 ring-white/25">
                  You&apos;re invited
                </span>
              </div>
              <div className="relative mt-3 font-display text-4xl font-extrabold leading-none tracking-tight text-white">
                {featured.name}
              </div>
              {featured.location && (
                <a
                  href={mapsUrl(featured.location)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="relative mt-2 inline-flex items-center gap-1 text-sm font-bold text-white/90 underline decoration-dotted underline-offset-2"
                >
                  <PinIcon className="h-4 w-4 text-amber" /> {featured.location}
                </a>
              )}
            </div>
            <div className="px-6 pb-5 pt-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-ink-soft">Touchdown</div>
                  <div className="mt-0.5 font-display text-[15px] font-bold leading-snug text-ink">
                    {formatDate(featured.startDate)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-ink-soft">Wheels up</div>
                  <div className="mt-0.5 font-display text-[15px] font-bold leading-snug text-ink">
                    {formatDate(featured.endDate)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-ink-soft">Crew so far</div>
                  <div className="mt-0.5 font-display text-[15px] font-bold leading-snug text-ink">
                    {featured.attendeeCount} {featured.attendeeCount === 1 ? "traveler" : "travelers"}
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-cream-edge/70 pt-4">
                <CrewStack count={featured.attendeeCount} />
                <span className="btn-coral inline-flex shrink-0 items-center gap-1.5 px-5 py-3 text-sm group-hover:bg-coral-btndark">
                  Open trip HQ <ArrowRightIcon className="h-4 w-4" />
                </span>
              </div>
            </div>
          </button>
        )}

        {/* ------- Your trips: private list (verified email only) ------- */}
        {/* Link-loss recovery (owner, Dec 10, 2026): this section always
            renders. Signed-out visitors get the sign-in that surfaces every
            trip their email organizes or attends; signed-in visitors with
            no linked trips get recovery guidance, never a blank void. */}
        {!sessionEmail && sessionLoaded && myTripsLoaded && (
          <section className="card px-5 py-4">
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-ink">Your trips</h2>
            <p className="mt-1.5 text-sm font-semibold text-ink-soft">
              Lost your trip link? Sign in with the email you were invited with and every trip
              you&apos;re on — organizing or attending — shows up here.
            </p>
            <div className="mt-3 max-w-md">
              <VerifyEmail
                onVerified={(em) => setSessionEmail(em)}
                cta="Sign in to see my trips"
              />
            </div>
          </section>
        )}
        {sessionEmail && myTripsLoaded && myTrips.length === 0 && (
          <section className="card px-5 py-4">
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-ink">Your trips</h2>
            <p className="mt-1.5 text-sm font-semibold text-ink-soft">
              You&apos;re signed in as <span className="font-bold text-ink">{sessionEmail}</span>, but no
              trips are linked to that email yet. Trips connect to the email you were invited with —
              if that&apos;s a different inbox, sign in with that one instead. Still stuck? Ask your
              trip organizer to resend your trip link, then claim your name there; it&apos;ll show up
              here next time.
            </p>
            <p className="mt-3 text-sm font-semibold text-ink-soft">
              <SignOutButton
                onSignedOut={handleSignedOut}
                label="Sign out / use a different email"
              />
            </p>
          </section>
        )}
        {myTrips.length > 0 && (
          <section>
            <div className="flex items-baseline justify-between px-1">
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-ink">Your trips</h2>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-ink-soft">
                <LockIcon className="h-3.5 w-3.5" /> Only you see these
              </span>
            </div>
            {sessionEmail && (
              <p className="mt-1 px-1 text-xs font-semibold text-ink-soft">
                Signed in as {sessionEmail} ·{" "}
                <SignOutButton onSignedOut={handleSignedOut} label="Sign out / switch email" />
              </p>
            )}
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {myTrips.map((t) => (
                <button
                  key={t.slug}
                  onClick={() => router.push(`/t/${t.slug}`)}
                  className="card group overflow-hidden p-0 text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-lift"
                >
                  <div className={`relative bg-gradient-to-br ${coverGradientForTrip(t)} px-5 pb-4 pt-5`}>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-display text-2xl font-extrabold leading-tight tracking-tight text-white">
                        {t.name}
                      </span>
                      <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-extrabold text-white ring-1 ring-white/25">
                        {t.isOrganizer ? "You organize" : t.rsvp === "in" ? "You're in" : "Invited"}
                      </span>
                    </div>
                    {t.location && (
                      <span className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-bold text-white/90">
                        <PinIcon className="h-3.5 w-3.5 text-amber" /> {t.location}
                      </span>
                    )}
                  </div>
                  <div className="px-5 py-4">
                    <div className="flex items-center gap-1.5 text-sm font-bold text-ink">
                      <CalendarIcon className="h-4 w-4 shrink-0 text-coral" />
                      {formatDate(t.startDate)} – {formatDate(t.endDate)}
                    </div>
                    <div className="mt-3">
                      <CrewStack count={t.attendeeCount} />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ------- All trips: cover cards ------- */}
        {others.length > 0 && (
          <section>
            <div className="flex items-baseline justify-between px-1">
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-ink">Trips on the board</h2>
              <span className="text-xs font-bold text-ink-soft">{others.length} planning now</span>
            </div>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {others.map((t) => (
                <button
                  key={t.slug}
                  onClick={() => router.push(`/t/${t.slug}`)}
                  className="card group overflow-hidden p-0 text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-lift"
                >
                  <div className={`relative bg-gradient-to-br ${coverGradientForTrip(t)} px-5 pb-4 pt-5`}>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-display text-2xl font-extrabold leading-tight tracking-tight text-white">
                        {t.name}
                      </span>
                      <ArrowRightIcon className="mt-1 h-5 w-5 shrink-0 text-white/70 transition group-hover:translate-x-0.5 group-hover:text-white" />
                    </div>
                    {t.location && (
                      <a
                        href={mapsUrl(t.location)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-bold text-white/90 underline decoration-dotted underline-offset-2"
                      >
                        <PinIcon className="h-3.5 w-3.5 text-amber" /> {t.location}
                      </a>
                    )}
                  </div>
                  <div className="px-5 py-4">
                    <div className="flex items-center gap-1.5 text-sm font-bold text-ink">
                      <CalendarIcon className="h-4 w-4 shrink-0 text-coral" />
                      {formatDate(t.startDate)} – {formatDate(t.endDate)}
                    </div>
                    <div className="mt-3">
                      <CrewStack count={t.attendeeCount} />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ------- Start a trip (opens the sheet) ------- */}
        <section className="card overflow-hidden p-0">
          <div className="flex items-center gap-4 p-6">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-3xl bg-gradient-to-br from-teal-deep to-teal text-white shadow-teal">
              <PaperPlaneIcon className="h-7 w-7" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-teal-dark">Start a new adventure</h2>
              <p className="mt-0.5 text-sm font-medium text-ink-soft">
                Name it, place it, date it, share the link — that&apos;s the whole setup.
              </p>
            </div>
            <button onClick={scrollToHeroForm} className="btn-coral hidden shrink-0 px-6 py-3 sm:block">
              Start a trip
            </button>
          </div>
          <button onClick={scrollToHeroForm} className="btn-coral mx-6 mb-6 w-[calc(100%-3rem)] py-3.5 text-base sm:hidden">
            Start a trip
          </button>
        </section>

        {/* ------- Organizer Pass pricing note (the one public place pricing appears)
             HELD BACK from the Nov 17 legal-pages deploy (dpl_8JHVV59rQLdWY6SXAcRYNtNeq8bC):
             deploy this ONLY together with MVP_PASS_ENABLED=1, once the Stripe
             restricted key + webhook exist. ------- */}
        <section className="card px-6 py-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight text-teal-dark">
              <StarIcon className="h-5 w-5 shrink-0 text-amber-dark" />
              Organizer Pass
            </h2>
            <span className="font-display text-lg font-bold text-coral">
              $19.99 <span className="text-xs font-extrabold text-ink-soft">one-time per trip</span>
            </span>
          </div>
          <p className="mt-1.5 text-sm font-medium leading-relaxed text-ink-soft">
            Planning is free — the whole trip, forever. The optional pass is for the organizer who
            wants the money tools: see who&rsquo;s actually paid each split, run a group fund for
            the big shared costs, add co-organizers, pin an announcement, and lock the itinerary
            when it&rsquo;s final. One payment, one trip, no subscription — and your crew never
            pays anything. Refundable in full if the trip is cancelled before its start date.{" "}
            <a href="/terms" className="font-bold text-teal-dark underline decoration-amber decoration-2 underline-offset-2">
              Terms
            </a>
          </p>
        </section>

        {/* Golf side-games waitlist (Dec 18, 2026 demand test) — honest
            "not built yet" framing; $9.99/trip planned add-on. */}
        <section className="card px-6 py-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight text-teal-dark">
              <StarIcon className="h-5 w-5 shrink-0 text-amber-dark" />
              Golf side-games scorer
            </h2>
            <span className="font-display text-lg font-bold text-coral">
              $9.99 <span className="text-xs font-extrabold text-ink-soft">planned · per trip</span>
            </span>
          </div>
          <p className="mt-1.5 text-sm font-medium leading-relaxed text-ink-soft">
            Skins, Nassau, and Wolf scored live inside your trip, settled in the Money tab.
            Not built yet — we&apos;ll build it if enough organizers want it.{" "}
            <a href="/golf-games?src=homepage" className="font-bold text-teal-dark underline decoration-amber decoration-2 underline-offset-2">
              Join the free waitlist
            </a>
          </p>
        </section>

        {/* Approved testimonials only; renders nothing until the first
            real story is approved — never seeded. */}
        <TestimonialsSection />

        <footer className="px-4 pb-2 pt-2 text-center">
          <p className="text-xs font-semibold text-ink-soft">
            MyVacaPlanner · the link is the key — share it only with your crew
          </p>
          <p className="mt-1.5 text-xs font-semibold text-ink-soft">
            <a href="/golf-trips" className="underline decoration-dotted underline-offset-2">Golf trips</a>
            {" · "}
            <a href="/golf-games" className="underline decoration-dotted underline-offset-2">Golf side-games</a>
            {" · "}
            <a href="/bachelorette-trips" className="underline decoration-dotted underline-offset-2">Bachelorette trips</a>
            {" · "}
            <a href="/family-reunions" className="underline decoration-dotted underline-offset-2">Family reunions</a>
          </p>
          <p className="mt-1.5 text-xs font-semibold text-ink-soft">
            <a href="/terms" className="underline decoration-dotted underline-offset-2">Terms</a>
            {" · "}
            <a href="/privacy" className="underline decoration-dotted underline-offset-2">Privacy</a>
            {" · "}
            <a href="/refunds" className="underline decoration-dotted underline-offset-2">Refunds</a>
            {" · "}
            <a href="/share-your-story" className="underline decoration-dotted underline-offset-2">Share your trip story</a>
          </p>
        </footer>
      </div>

      {/* ------- Create-trip sheet (modal on desktop, bottom sheet on mobile) ------- */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create a trip"
        >
          <button
            aria-label="Close"
            onClick={() => setShowCreate(false)}
            className="absolute inset-0 bg-ink/50 backdrop-blur-sm"
          />
          <div className="tab-fade relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-white p-6 shadow-lift sm:rounded-[28px]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-extrabold tracking-tight text-teal-dark">Start a new adventure</h2>
                <p className="mt-1 text-sm font-medium text-ink-soft">
                  Name it, place it, date it, share the link — your crew does the rest.
                </p>
              </div>
              <button
                onClick={() => setShowCreate(false)}
                aria-label="Close"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream-deep text-lg font-bold text-ink-soft transition hover:bg-cream-edge"
              >
                ×
              </button>
            </div>
            <form onSubmit={createTrip} noValidate className="mt-5 space-y-4">
              <div>
                <label className="label-warm" htmlFor="trip-name">What&apos;s the trip called?</label>
                <input
                  id="trip-name"
                  required
                  autoFocus
                  placeholder="e.g. Lake House Weekend"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="input-warm"
                />
              </div>
              <div>
                <label className="label-warm" htmlFor="organizer-name">And you are… (head honcho)</label>
                <input
                  id="organizer-name"
                  placeholder="Your name"
                  required
                  value={form.organizerName}
                  onChange={(e) => setForm({ ...form, organizerName: e.target.value })}
                  className="input-warm"
                />
                {contactsOk && (
                  <button
                    type="button"
                    onClick={fillOrganizerFromContacts}
                    className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-teal-dark underline decoration-amber decoration-2 underline-offset-2"
                  >
                    <ContactsIcon className="h-4 w-4 shrink-0" /> Pick from contacts
                  </button>
                )}
              </div>
              {/* One email proof (owner, Dec 10, 2026): the login session
                  IS the organizer identity. No separate email field or
                  confirmation step — signed in means ready to create. */}
              <div>
                <span className="label-warm">Your login</span>
                {sessionEmail ? (
                  <p className="rounded-2xl bg-teal-mist px-4 py-2.5 text-sm font-bold text-teal-dark">
                    ✓ Signed in as {sessionEmail} — this trip will be linked to that email.{" "}
                    <SignOutButton onSignedOut={handleSignedOut} label="Use a different email" />
                  </p>
                ) : (
                  <div className="mt-1">
                    <VerifyEmail
                      onVerified={(em) => {
                        setSessionEmail(em);
                        setForm((f) => ({ ...f, organizerEmail: em }));
                      }}
                      cta="Sign in to create"
                    />
                  </div>
                )}
              </div>
              <div>
                <label className="label-warm" htmlFor="trip-location">Where to?</label>
                <LocationInput
                  id="trip-location"
                  placeholder="Start typing — pick a place, e.g. Scottsdale"
                  value={form.location}
                  onChange={(v) => setForm({ ...form, location: v })}
                  className="input-warm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                <div>
                  <label className="label-warm" htmlFor="trip-start">Touchdown day</label>
                  <input
                    id="trip-start"
                    type="date"
                    required
                    min={todayStr}
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="input-warm"
                  />
                </div>
                <div>
                  <label className="label-warm" htmlFor="trip-end">Heading home</label>
                  <input
                    id="trip-end"
                    type="date"
                    required
                    min={form.startDate || todayStr}
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="input-warm"
                  />
                </div>
              </div>
              {error && (
                <p className="rounded-2xl bg-coral-soft px-4 py-2.5 text-sm font-bold text-coral-dark">{error}</p>
              )}
              <button type="submit" disabled={creating || !organizerVerified} className="btn-coral w-full py-3.5 text-lg disabled:opacity-50">
                {creating ? "Packing the bags…" : organizerVerified ? "Create trip & get my link" : "Sign in to create the trip"}
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
