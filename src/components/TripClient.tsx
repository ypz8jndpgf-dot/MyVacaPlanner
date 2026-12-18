"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Attendee, Expense, Flight, LodgingInfo, PackingItem, Poll, Rsvp, ScheduleItem, SharePayment, SharePaymentMethod, ShoppingItem, Trip } from "@/lib/types";
import VerifyEmail from "@/components/VerifyEmail";
import SignOutButton from "@/components/SignOutButton";
import LocationInput from "@/components/LocationInput";
import SuggestInput, { type Suggestion } from "@/components/SuggestInput";
import ReceiptSplit from "@/components/ReceiptSplit";
import { LOCATION_PRESETS, TITLE_PRESETS, TOP_TITLE_PRESETS, presetCategoryForTitle } from "@/lib/schedule-presets";
import { computeBalances, dateRange, formatDate, formatMoney, formatTime, organizerIds, settleUp, shareCentsFor } from "@/lib/logic";
import { stay22PickLink, stay22SearchLink } from "@/lib/stay22";
import { welcomePickupsLink } from "@/lib/travelpayouts";
import {
  ArrowRightIcon,
  Avatar,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  CoinsIcon,
  contactsPickerAvailable,
  coverGradientForTrip,
  EmptyState,
  HomeIcon,
  PinIcon,
  mapsUrl,
  pickContactNames,
  PlaneIcon,
  PlaneLandIcon,
  PlaneTakeoffIcon,
  SunIcon,
  UsersIcon,
} from "@/components/ui";

type Tab = "crew" | "schedule" | "flights" | "money" | "stay";

const inputCls = "input-warm";
const labelCls = "label-warm";

async function api(path: string, method: string, body?: unknown) {
  const res = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

export default function TripClient({ slug }: { slug: string }) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [meId, setMeId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("schedule");
  const [toast, setToast] = useState("");
  // Organizer Pass feature switch (server env MVP_PASS_ENABLED, surfaced
  // via /api/config). While false, no pass UI renders anywhere — the
  // trip experience is exactly the pre-pass one.
  const [passOn, setPassOn] = useState(false);
  // Verified identity on this device (passwordless email session). Null
  // until /api/auth/me answers or a verify completes.
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  // Organizer Pass checkout return (?pass=success|cancelled from Stripe).
  // "confirming" polls until the webhook lands the pass and hides every
  // Unlock offer meanwhile — the double-pay window (Dec 10, 2026 audit).
  const [passReturn, setPassReturn] = useState<
    "confirming" | "slow" | "confirmed" | "cancelled" | null
  >(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setSessionEmail(d?.email ?? null))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    try {
      const data = await api(`/api/trips/${slug}`, "GET");
      setTrip(data.trip);
    } catch {
      setNotFound(true);
    }
  }, [slug]);

  useEffect(() => {
    load();
    setMeId(localStorage.getItem(`mvp:me:${slug}`));
  }, [load, slug]);

  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then((d) => setPassOn(Boolean(d?.passEnabled)))
      .catch(() => {});
  }, []);

  // Read the Stripe return flag once. The param stays in the URL while
  // confirming so a refresh re-enters the confirming state instead of
  // re-offering Unlock; it's stripped once resolved or dismissed.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get("pass");
    if (p === "success") setPassReturn("confirming");
    else if (p === "cancelled") setPassReturn("cancelled");
  }, []);

  function clearPassParam() {
    const url = new URL(window.location.href);
    url.searchParams.delete("pass");
    window.history.replaceState(null, "", url.toString());
  }

  // Poll for the webhook-granted pass (up to ~60s), then go "slow":
  // Unlock stays hidden with a don't-pay-again message until the buyer
  // either sees the pass or tells us they didn't complete payment.
  useEffect(() => {
    if (passReturn !== "confirming") return;
    let tries = 0;
    const id = setInterval(() => {
      tries += 1;
      if (tries > 20) {
        clearInterval(id);
        setPassReturn("slow");
        return;
      }
      void load();
    }, 3000);
    return () => clearInterval(id);
  }, [passReturn, load]);

  useEffect(() => {
    if ((passReturn === "confirming" || passReturn === "slow") && trip?.pass) {
      setPassReturn("confirmed");
      clearPassParam();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passReturn, trip?.pass]);

  const me: Attendee | undefined = trip?.attendees.find((a) => a.id === meId);
  const nameOf = useCallback(
    (id: string) => trip?.attendees.find((a) => a.id === id)?.name ?? "Someone",
    [trip]
  );

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2500);
  }

  async function mutate(path: string, method: string, body: unknown, okMsg: string) {
    try {
      const data = await api(path, method, body);
      if (data.trip) setTrip(data.trip);
      else await load();
      flash(okMsg);
      return data;
    } catch (e) {
      flash(e instanceof Error ? e.message : "Something went wrong");
      throw e;
    }
  }

  if (notFound) {
    return (
      <main className="mx-auto max-w-xl px-4 py-20">
        <div className="card">
          <EmptyState
            icon={<span className="text-4xl">🏝️</span>}
            tint="#FFE9E6"
            title="Trip not found"
            line="This link doesn't point to a trip. Check the link with whoever sent it."
          >
            <Link href="/" className="btn-teal mt-5 px-6 py-2.5">
              Go to MyVacaPlanner
            </Link>
          </EmptyState>
        </div>
      </main>
    );
  }

  if (!trip) {
    return (
      <main className="mx-auto max-w-xl px-4 py-20 text-center">
        <Image
          src="/logo.webp"
          alt=""
          width={80}
          height={80}
          className="mx-auto animate-pulse rounded-[1.6rem] shadow-card"
        />
        <p className="mt-5 font-display text-xl font-extrabold tracking-tight text-teal-dark">Unpacking your trip…</p>
      </main>
    );
  }

  const inCount = trip.attendees.filter((a) => a.rsvp === "in").length;
  const crewStack = [...trip.attendees].sort(
    (a, b) => ({ in: 0, maybe: 1, out: 2 })[a.rsvp] - ({ in: 0, maybe: 1, out: 2 })[b.rsvp]
  );
  const organizer = trip.attendees.find((a) => a.isOrganizer);
  const tabs = (
    [
      ["schedule", "Plan", CalendarIcon],
      ["flights", "Flights", PlaneIcon],
      ["stay", "Stay", HomeIcon],
      ["money", "Money", CoinsIcon],
      ["crew", "Crew", UsersIcon],
    ] as [Tab, string, React.ComponentType<{ className?: string }>][]
  ).map(([key, label, Icon]) => (
    <button
      key={key}
      onClick={() => setTab(key)}
      aria-current={tab === key ? "page" : undefined}
      className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-full py-2 text-[11px] font-extrabold transition duration-200 sm:flex-row sm:gap-1.5 sm:text-[13px] ${
        tab === key ? "bg-teal-deep text-white shadow-md" : "text-ink-soft hover:text-teal-dark"
      }`}
    >
      <Icon className="h-5 w-5 sm:h-4 sm:w-4" />
      {label}
    </button>
  ));

  return (
    <main className="mx-auto max-w-xl px-4 pb-28">
      {/* ------- Cover header ------- */}
      <header
        className={`relative -mx-4 overflow-hidden bg-gradient-to-br ${coverGradientForTrip(trip)} px-4 pb-6 pt-5 shadow-lift`}
      >
        <div className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-center gap-3">
          <Link href="/" aria-label="MyVacaPlanner home" className="shrink-0">
            <Image
              src="/logo.webp"
              alt="MyVacaPlanner"
              width={46}
              height={46}
              className="rounded-2xl shadow-md ring-2 ring-white/30"
            />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold text-white/75">
              <Link href="/" className="underline decoration-dotted underline-offset-2">
                MyVacaPlanner
              </Link>{" "}
              trip HQ
            </div>
            {organizer && (
              <div className="truncate text-xs font-bold text-white/75">
                Organized by {organizer.name}
              </div>
            )}
          </div>
          <Link
            href={`/t/${slug}/agenda`}
            className="btn-ghost shrink-0 px-4 py-3 text-sm"
            title="Printable agenda — print it or save as PDF"
          >
            Agenda 🖨️
          </Link>
          <ShareButton slug={slug} />
        </div>

        <h1 className="relative mt-5 font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-white">
          {trip.name}
        </h1>

        <div className="relative mt-4 flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold text-white">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1.5 ring-1 ring-white/20">
            <CalendarIcon className="h-3.5 w-3.5" />
            {formatDate(trip.startDate)} – {formatDate(trip.endDate)}
          </span>
          {trip.location && (
            <a
              href={mapsUrl(trip.location)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1.5 ring-1 ring-white/20 underline decoration-dotted underline-offset-2"
            >
              <PinIcon className="h-3.5 w-3.5 text-amber" />
              {trip.location}
            </a>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1.5 ring-1 ring-white/20">
            <UsersIcon className="h-3.5 w-3.5" />
            {inCount} of {trip.attendees.length} in
          </span>
          {passOn && trip.pass && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber via-amber to-amber-dark px-3 py-1.5 font-extrabold text-teal-deep shadow-md ring-1 ring-white/50">
              ⭐ Organizer Pass · Premium
            </span>
          )}
          {passOn &&
            !trip.pass &&
            me?.isOrganizer &&
            passReturn !== "confirming" &&
            passReturn !== "slow" && <PassHeaderButton slug={trip.slug} actorId={me.id} />}
        </div>

        {crewStack.length > 0 && (
          <div className="relative mt-4 flex items-center">
            <div className="flex -space-x-2">
              {crewStack.slice(0, 6).map((a) => (
                <Avatar key={a.id} name={a.name} size="sm" className="ring-2 ring-white/40" />
              ))}
              {crewStack.length > 6 && (
                <span className="z-10 flex h-8 w-8 items-center justify-center rounded-full bg-amber font-display text-xs font-bold text-teal-deep ring-2 ring-white/40">
                  +{crewStack.length - 6}
                </span>
              )}
            </div>
            <span className="ml-3 text-xs font-bold text-white/85">
              {crewStack.length === 1 ? "Just getting started" : "The crew so far"}
            </span>
          </div>
        )}
      </header>

      {/* ------- Sticky glass tab bar (desktop) ------- */}
      <nav className="sticky top-[4.25rem] z-20 mt-4 hidden sm:block">
        <div className="glass grid grid-cols-5 gap-1 rounded-full p-1.5 text-center">{tabs}</div>
      </nav>

      {/* ------- Bottom tab bar (mobile) ------- */}
      <nav className="fixed inset-x-0 bottom-0 z-20 sm:hidden">
        <div className="glass mx-3 mb-[max(0.75rem,env(safe-area-inset-bottom))] grid grid-cols-5 gap-1 rounded-full px-2 py-1.5">
          {tabs}
        </div>
      </nav>

      <WeatherStrip key={`${trip.startDate}:${trip.endDate}`} slug={slug} />

      {passReturn === "confirming" && !trip.pass && (
        <section className="card mt-5 p-5 ring-2 ring-amber" role="status">
          <p className="font-display text-lg font-extrabold leading-snug text-teal-deep">
            ⭐ Payment received — confirming your Organizer Pass…
          </p>
          <p className="mt-1 text-sm font-semibold text-ink-soft">
            This usually takes a few seconds. Hang tight on this page — please don&apos;t pay
            again; the pass will appear here as soon as it lands.
          </p>
        </section>
      )}
      {passReturn === "slow" && !trip.pass && (
        <section className="card mt-5 p-5 ring-2 ring-amber" role="status">
          <p className="font-display text-lg font-extrabold leading-snug text-teal-deep">
            ⭐ Still confirming your Organizer Pass
          </p>
          <p className="mt-1 text-sm font-semibold text-ink-soft">
            It&apos;s taking longer than usual. If your payment went through, please don&apos;t pay
            again — give it a minute and refresh. Still missing? Email{" "}
            <a href="mailto:support@moylineai.com" className="font-bold text-teal-dark underline decoration-amber decoration-2 underline-offset-2">
              support@moylineai.com
            </a>{" "}
            with this trip link and we&apos;ll sort it out.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => void load()} className="btn-teal px-5 py-2.5 text-sm">
              Refresh
            </button>
            <button
              onClick={() => {
                setPassReturn(null);
                clearPassParam();
              }}
              className="btn-ghost px-5 py-2.5 text-sm"
            >
              I didn&apos;t complete payment
            </button>
          </div>
        </section>
      )}
      {passReturn === "confirmed" && (
        <section className="card mt-5 p-5 ring-2 ring-amber" role="status">
          <p className="font-display text-lg font-extrabold leading-snug text-teal-deep">
            ⭐ Organizer Pass confirmed — thank you!
          </p>
          <p className="mt-1 text-sm font-semibold text-ink-soft">
            Paid-up tracking, the group fund, and co-organizers are unlocked for this trip. One payment, no subscription, nothing
            charged to your crew.
          </p>
          <button onClick={() => setPassReturn(null)} className="btn-teal mt-3 px-5 py-2.5 text-sm">
            Got it
          </button>
        </section>
      )}
      {passReturn === "cancelled" && (
        <section className="card mt-5 p-5" role="status">
          <p className="font-display text-lg font-extrabold leading-snug text-teal-deep">
            Checkout cancelled — nothing was charged
          </p>
          <p className="mt-1 text-sm font-semibold text-ink-soft">
            No problem at all: your trip works fully without the Organizer Pass. It&apos;ll be
            here if you change your mind.
          </p>
          <button
            onClick={() => {
              setPassReturn(null);
              clearPassParam();
            }}
            className="btn-teal mt-3 px-5 py-2.5 text-sm"
          >
            Got it
          </button>
        </section>
      )}

      {me && me.isOrganizer && <TripDetailsEditor trip={trip} me={me} mutate={mutate} />}
      {me && organizerIds(trip).includes(me.id) && <RunItBackCard trip={trip} me={me} />}
      <PostTripStoryPrompt trip={trip} />

      {passOn && trip.pass && trip.announcement?.auto === "pass-upgrade" && (
        <PremiumUpgradePopup trip={trip} />
      )}

      {me && me.email && sessionEmail !== me.email && (
        <section className="card mt-5 p-5 ring-2 ring-amber">
          <p className="font-display text-lg font-extrabold leading-snug text-teal-deep">
            🔐 Quick check — is this still you?
          </p>
          <p className="mt-1 text-sm font-semibold text-ink-soft">
            You&apos;re on this trip as {me.name} ({me.email}), but{" "}
            {sessionEmail
              ? `this device is signed in as ${sessionEmail} instead`
              : "this device isn't verified yet"}
            . Money and organizer tools stay locked until you enter one emailed code for{" "}
            {me.name}&apos;s inbox — then this device is trusted for months.
          </p>
          <div className="mt-3">
            <VerifyEmail initialEmail={unmaskedOrEmpty(me.email)} onVerified={(em) => setSessionEmail(em)} />
          </div>
          {sessionEmail && (
            <p className="mt-2 text-sm font-semibold text-ink-soft">
              Not you?{" "}
              <SignOutButton
                onSignedOut={() => setSessionEmail(null)}
                label="Sign out / switch email"
              />
            </p>
          )}
        </section>
      )}

      {!me && (
        <JoinCard
          slug={slug}
          tripName={trip.name}
          attendees={trip.attendees}
          sessionEmail={sessionEmail}
          onSession={setSessionEmail}
          onSignOut={() => setSessionEmail(null)}
          onAdded={load}
          onJoined={(attendee) => {
            localStorage.setItem(`mvp:me:${slug}`, attendee.id);
            const mine: string[] = JSON.parse(localStorage.getItem("mvp:trips") ?? "[]");
            localStorage.setItem("mvp:trips", JSON.stringify([...new Set([...mine, slug])]));
            setMeId(attendee.id);
            load();
          }}
        />
      )}

      <div key={tab} className="tab-fade">
        {tab === "crew" && (
          <CrewTab trip={trip} me={me} mutate={mutate} setMeId={setMeId} slug={slug} passOn={passOn} orgIds={organizerIds(trip)} />
        )}
        {tab === "schedule" && <ScheduleTab trip={trip} me={me} nameOf={nameOf} mutate={mutate} passOn={passOn} orgIds={organizerIds(trip)} />}
        {tab === "flights" && <FlightsTab trip={trip} me={me} nameOf={nameOf} mutate={mutate} />}
        {tab === "stay" && <LodgingTab trip={trip} me={me} nameOf={nameOf} mutate={mutate} />}
        {tab === "money" && (
          <MoneyTab
            trip={trip}
            me={me}
            nameOf={nameOf}
            mutate={mutate}
            passOn={passOn}
            orgIds={organizerIds(trip)}
            passConfirming={passReturn === "confirming" || passReturn === "slow"}
          />
        )}
      </div>

      <footer className="mt-10 px-4 pb-2 text-center">
        <p className="text-xs font-semibold text-ink-soft">
          <Link href="/" className="underline decoration-dotted underline-offset-2">
            MyVacaPlanner home
          </Link>
          {" · "}
          <Link href="/terms" className="underline decoration-dotted underline-offset-2">
            Terms
          </Link>
          {" · "}
          <Link href="/privacy" className="underline decoration-dotted underline-offset-2">
            Privacy
          </Link>
          {" · "}
          <Link href="/refunds" className="underline decoration-dotted underline-offset-2">
            Refunds
          </Link>
          {" · "}
          <a
            href="mailto:support@moylineai.com"
            className="underline decoration-dotted underline-offset-2"
          >
            Support
          </a>
        </p>
        {sessionEmail && (
          <p className="mt-1.5 text-xs font-semibold text-ink-soft">
            Signed in as {sessionEmail} ·{" "}
            <SignOutButton
              onSignedOut={() => setSessionEmail(null)}
              label="Sign out / switch email"
            />
          </p>
        )}
      </footer>

      {toast && (
        <div className="fixed bottom-24 left-1/2 z-30 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-center gap-2 rounded-full bg-teal-deep px-4 py-3 text-center text-sm font-bold text-white shadow-lift sm:bottom-[max(1.25rem,env(safe-area-inset-bottom))]">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber text-teal-deep">
            <CheckIcon className="h-3 w-3" />
          </span>
          {toast}
        </div>
      )}
    </main>
  );
}

function ShareButton({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = `${window.location.origin}/t/${slug}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "MyVacaPlanner trip", url });
        return;
      } catch {
        /* fall through to copy */
      }
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <button onClick={share} className="btn-amber shrink-0 px-4 py-3 text-sm">
      {copied ? "Link copied ✓" : "Invite 🔗"}
    </button>
  );
}

function maskEmail(e: string): string {
  return e.replace(/^(.).*(@.*)$/, "$1•••$2");
}

/** The trip payload masks attendee emails for unverified viewers (Dec 4,
 * 2026 leak fix). A masked address must never pre-fill the verify form —
 * a code mailed to a•••@domain goes nowhere. */
function unmaskedOrEmpty(e?: string): string {
  return e && !e.includes("•••") ? e : "";
}

function JoinCard({
  slug,
  tripName,
  attendees,
  sessionEmail,
  onSession,
  onSignOut,
  onJoined,
  onAdded,
}: {
  slug: string;
  tripName: string;
  attendees: Attendee[];
  sessionEmail: string | null;
  onSession: (email: string) => void;
  onSignOut: () => void;
  onJoined: (a: Attendee) => void;
  onAdded?: () => void;
}) {
  const [name, setName] = useState("");
  // The listed name being claimed, when a claim needs a verify step first:
  // either the name is linked to an email this device hasn't proven, or it
  // has no email yet and this device isn't verified at all.
  const [claimFor, setClaimFor] = useState<Attendee | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Claim verified as the WRONG inbox for the tapped name — must never be
  // a silent no-op (Dec 10, 2026 audit): the session has switched, so say
  // so plainly and offer the way out.
  const [claimError, setClaimError] = useState("");
  const [addedNote, setAddedNote] = useState("");
  // Contact Picker API exists only on some phones (Android Chrome, Safari
  // with a flag) — the button renders only where it can actually work.
  const [contactsOk, setContactsOk] = useState(false);
  useEffect(() => {
    setContactsOk(contactsPickerAvailable());
  }, []);

  async function join(rsvp: Rsvp, joinName: string) {
    if (!joinName.trim()) return;
    setBusy(true);
    setError("");
    try {
      const data = await api(`/api/trips/${slug}/attendees`, "POST", {
        name: joinName.trim(),
        rsvp,
      });
      onJoined(data.attendee);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not join");
    } finally {
      setBusy(false);
    }
  }

  /** Tap-a-name: instant when this device is verified as the name's email
   *  (or the name has no email and this device is verified — the claim binds
   *  it). Otherwise the claim panel runs the one-time email check first. */
  function tapName(a: Attendee) {
    if (sessionEmail && (!a.email || a.email === sessionEmail)) {
      void join(a.rsvp, a.name);
    } else {
      setClaimFor(a);
      setError("");
      setClaimError("");
    }
  }

  /** Add picked contacts as crew ("in"), through the same attendees POST
   *  the manual join uses. Names already on the list are skipped (the API
   *  dedupes by name too, but skipping here keeps the count honest). */
  async function addFromContacts() {
    setError("");
    setAddedNote("");
    let names: string[] = [];
    try {
      names = await pickContactNames(true);
    } catch {
      return; // picker dismissed — nothing to do
    }
    if (names.length === 0) return;
    const onList = new Set(attendees.map((a) => a.name.trim().toLowerCase()));
    const seen = new Set<string>();
    const fresh = names.filter((n) => {
      const key = n.toLowerCase();
      if (onList.has(key) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (fresh.length === 0) {
      setAddedNote("Those names are already on the list ✓");
      return;
    }
    setBusy(true);
    try {
      for (const n of fresh) {
        await api(`/api/trips/${slug}/attendees`, "POST", { name: n, rsvp: "in", addedByOther: true });
      }
      setAddedNote(`Added ${fresh.length} ${fresh.length === 1 ? "name" : "names"} from your contacts ✓`);
      onAdded?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add from contacts");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card mt-5 overflow-hidden p-0 shadow-lift">
      <div className="bg-gradient-to-br from-teal-deep via-teal to-teal-light px-6 py-5">
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-white">You&apos;re invited to {tripName} 🎉</h2>
        <p className="mt-1 text-sm font-bold text-teal-mist/90">
          No password to remember — one quick email code proves it&apos;s you, then claim your spot.
        </p>
      </div>
      <div className="p-5">
        {attendees.length > 0 && (
          <>
            <div className="claim-pulse rounded-2xl bg-amber/15 p-4 ring-2 ring-amber">
              <p className="font-display text-lg font-extrabold leading-snug text-teal-deep">
                👆 Already on the list? Tap your name — that&apos;s your key in
              </p>
              <p className="mt-1 text-sm font-semibold text-ink-soft">
                Tapping your name unlocks your spot, your splits, and the organizer tools — a
                one-time email code makes sure it&apos;s really you.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {attendees.map((a) => (
                  <button
                    key={a.id}
                    disabled={busy}
                    onClick={() => tapName(a)}
                    className={`inline-flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-4 font-display text-base font-bold text-teal-dark shadow ring-2 transition disabled:opacity-50 ${
                      claimFor?.id === a.id ? "bg-amber ring-teal-deep" : "bg-white ring-amber hover:bg-amber/20"
                    }`}
                  >
                    <Avatar name={a.name} size="sm" />
                    {a.name}
                    {a.isOrganizer && <span className="text-amber-dark">★</span>}
                  </button>
                ))}
              </div>
              {claimFor && (
                <div className="mt-3 rounded-xl bg-white/80 p-3 ring-1 ring-amber">
                  {claimFor.email ? (
                    <>
                      <p className="text-sm font-bold text-teal-dark">
                        {claimFor.name} is linked to {maskEmail(claimFor.email)} 🔐
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-ink-soft">
                        If that&apos;s you, one emailed code proves it — then this device stays
                        trusted. Someone else&apos;s name can&apos;t be claimed without their inbox.
                      </p>
                      <div className="mt-2">
                        <VerifyEmail
                          key={claimFor.id}
                          initialEmail={unmaskedOrEmpty(claimFor.email)}
                          onVerified={(em) => {
                            onSession(em);
                            // The payload email is masked for unverified
                            // viewers; compare masked-to-masked (the server
                            // re-checks the real address on the claim POST).
                            if (em === claimFor.email || maskEmail(em) === claimFor.email) {
                              setClaimError("");
                              void join(claimFor.rsvp, claimFor.name);
                            } else {
                              setClaimError(
                                `That code verified ${em}, but ${claimFor.name} is linked to a different email (${maskEmail(claimFor.email!)}), so we couldn't claim that spot. You're now signed in as ${em} on this device. If ${claimFor.name} is you, sign out below and try again with the linked inbox — or tap your own name above, or ask the organizer to fix the email on the list.`
                              );
                            }
                          }}
                        />
                      </div>
                      {claimError && (
                        <div className="mt-2.5 rounded-xl bg-coral-soft px-3.5 py-2.5" role="alert">
                          <p className="text-sm font-bold text-coral-dark">{claimError}</p>
                          <p className="mt-1.5 text-sm font-semibold text-coral-dark">
                            <SignOutButton
                              onSignedOut={() => {
                                onSignOut();
                                setClaimError("");
                              }}
                              label="Sign out and use a different email"
                            />
                          </p>
                        </div>
                      )}
                    </>
                  ) : sessionEmail ? (
                    <>
                      <p className="text-sm font-bold text-teal-dark">
                        Link {sessionEmail} to {claimFor.name}?
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-ink-soft">
                        You&apos;re verified as {sessionEmail}. Claiming makes it {claimFor.name}
                        &apos;s email for this trip — future claims will need that inbox.
                      </p>
                      <button
                        disabled={busy}
                        onClick={() => void join(claimFor.rsvp, claimFor.name)}
                        className="btn-coral mt-2.5 w-full py-3 disabled:opacity-50"
                      >
                        Claim my spot 🙌
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-bold text-teal-dark">
                        Claiming {claimFor.name} — one quick email check
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-ink-soft">
                        Your email becomes {claimFor.name}&apos;s key for this trip — announcements
                        reach you, and nobody else can claim your name without your inbox.
                      </p>
                      <div className="mt-2">
                        <VerifyEmail
                          key={claimFor.id}
                          onVerified={(em) => {
                            onSession(em);
                            void join(claimFor.rsvp, claimFor.name);
                          }}
                        />
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
            <div className="my-4 flex items-center gap-3 text-[11px] font-extrabold uppercase tracking-widest text-ink-soft/70">
              <span className="h-px flex-1 bg-cream-edge" /> New here? <span className="h-px flex-1 bg-cream-edge" />
            </div>
          </>
        )}
        <label className={labelCls} htmlFor="join-name">Your name</label>
        <input
          id="join-name"
          placeholder="e.g. Sam Rivera"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputCls}
        />
        {sessionEmail ? (
          <p className="mt-3 rounded-2xl bg-teal-mist px-4 py-2.5 text-sm font-bold text-teal-dark">
            ✓ Verified as {sessionEmail} — that&apos;s your key on every trip.{" "}
            <SignOutButton onSignedOut={onSignOut} label="Use a different email" />
          </p>
        ) : (
          <div className="mt-3">
            <span className={labelCls}>Your email — one quick check, no password</span>
            <VerifyEmail onVerified={onSession} />
          </div>
        )}
        {contactsOk && (
          <button
            type="button"
            disabled={busy}
            onClick={addFromContacts}
            className="btn-ghost mt-2.5 w-full py-2.5 text-sm"
          >
            📇 Add from contacts
          </button>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            disabled={busy || !name.trim() || !sessionEmail}
            onClick={() => join("in", name)}
            className="btn-coral py-3"
          >
            I&apos;m in 🙌
          </button>
          <button
            disabled={busy || !name.trim() || !sessionEmail}
            onClick={() => join("out", name)}
            className="btn-ghost py-3"
          >
            Can&apos;t make it
          </button>
        </div>
        {addedNote && (
          <p className="mt-3 rounded-2xl bg-teal-mist px-4 py-2.5 text-sm font-bold text-teal-dark">{addedNote}</p>
        )}
        {error && (
          <p className="mt-3 rounded-2xl bg-coral-soft px-4 py-2.5 text-sm font-bold text-coral-dark">{error}</p>
        )}
      </div>
    </section>
  );
}

/** One-time celebratory popup: the first time someone opens a Premium
 *  trip on this device, the upgrade announces itself out loud (owner's
 *  "make it super obvious" call, Dec 5, 2026). Seen state is per-device
 *  (localStorage); after dismissal the pinned banner on the Plan tab
 *  carries it on every visit. */
function PremiumUpgradePopup({ trip }: { trip: Trip }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      if (!localStorage.getItem(`mvp:premium-seen:${trip.slug}`)) setShow(true);
    } catch {
      /* storage unavailable (private mode) — the banner alone carries it */
    }
  }, [trip.slug]);
  if (!show || trip.announcement?.auto !== "pass-upgrade") return null;
  function dismiss() {
    try {
      localStorage.setItem(`mvp:premium-seen:${trip.slug}`, "1");
    } catch {
      /* non-fatal */
    }
    setShow(false);
  }
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="This trip just went Premium"
    >
      <div className="tab-fade w-full max-w-md overflow-hidden rounded-[28px] shadow-lift">
        <div className="bg-gradient-to-br from-amber via-amber to-amber-dark px-6 pb-5 pt-7 text-center">
          <div className="text-5xl" aria-hidden>
            ⭐
          </div>
          <p className="mt-2 font-display text-3xl font-extrabold leading-tight tracking-tight text-teal-deep">
            This trip just went Premium!
          </p>
        </div>
        <div className="bg-white px-6 py-5">
          <p className="text-[15px] font-semibold leading-snug text-ink">{trip.announcement.text}</p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {["Paid-up tracking", "Group fund", "Co-organizers", "Itinerary lock"].map((f) => (
              <span
                key={f}
                className="inline-flex items-center gap-1 rounded-full bg-teal-mist px-2.5 py-1 text-[11px] font-extrabold text-teal-dark"
              >
                ✓ {f}
              </span>
            ))}
          </div>
          <button onClick={dismiss} className="btn-coral mt-5 w-full py-3.5 text-base">
            Love it 🎉
          </button>
        </div>
      </div>
    </div>
  );
}

/** Post-trip testimonial prompt (Dec 15, 2026): once the end date has
 *  passed, invite a story for the homepage. Dismissible per device;
 *  submissions land pending and publish only after owner approval. */
function PostTripStoryPrompt({ trip }: { trip: Trip }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    if (trip.endDate >= today) return;
    try {
      if (!localStorage.getItem(`mvp:story-prompt:${trip.slug}`)) setShow(true);
    } catch {
      /* storage unavailable — skip rather than nag every visit */
    }
  }, [trip.slug, trip.endDate]);
  if (!show) return null;
  function dismiss() {
    try {
      localStorage.setItem(`mvp:story-prompt:${trip.slug}`, "1");
    } catch {
      /* non-fatal */
    }
    setShow(false);
  }
  return (
    <section className="card mt-5 flex items-start gap-3 p-5" role="status">
      <span className="text-2xl" aria-hidden>💬</span>
      <div className="min-w-0 flex-1">
        <p className="font-display text-lg font-extrabold leading-snug text-teal-deep">
          How was {trip.name}?
        </p>
        <p className="mt-0.5 text-sm font-semibold text-ink-soft">
          If the one link made planning easier, a two-sentence story helps the next
          organizer find us.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/share-your-story" onClick={dismiss} className="btn-coral px-5 py-2.5 text-sm">
            Share your trip story
          </Link>
          <button
            onClick={dismiss}
            className="rounded-full bg-cream-deep px-4 py-2.5 text-sm font-bold text-ink-soft"
          >
            No thanks
          </button>
        </div>
      </div>
    </section>
  );
}

/** Organizer-only trip details editor: name, destination, and dates.
 *  Uses the trip PATCH endpoint (organizer-gated server-side too). */
function TripDetailsEditor({ trip, me, mutate }: { trip: Trip; me: Attendee; mutate: Mutate }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: trip.name,
    location: trip.location ?? "",
    startDate: trip.startDate,
    endDate: trip.endDate,
  });

  function startEdit() {
    setForm({
      name: trip.name,
      location: trip.location ?? "",
      startDate: trip.startDate,
      endDate: trip.endDate,
    });
    setError("");
    setEditing(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.location.trim()) {
      setError("Name and destination can't be blank.");
      return;
    }
    if (form.endDate < form.startDate) {
      setError("End date must be on or after the start date.");
      return;
    }
    setError("");
    await mutate(
      `/api/trips/${trip.slug}`,
      "PATCH",
      {
        actorId: me.id,
        name: form.name.trim(),
        location: form.location.trim(),
        startDate: form.startDate,
        endDate: form.endDate,
      },
      "Trip details saved"
    );
    setEditing(false);
  }

  if (!editing) {
    return (
      <div className="card mt-5 flex items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <div className="font-display text-[15px] font-bold text-teal-dark">✏️ Trip details</div>
          <div className="truncate text-xs font-semibold text-ink-soft">
            {formatDate(trip.startDate)} – {formatDate(trip.endDate)}
            {trip.location ? ` · ${trip.location}` : ""}
          </div>
        </div>
        <button
          className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-extrabold text-teal-dark shadow-sm ring-1 ring-cream-edge transition hover:ring-amber"
          onClick={startEdit}
        >
          edit
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="card mt-5 space-y-3 p-5">
      <h3 className="font-display text-xl font-extrabold tracking-tight text-teal-dark">✏️ Trip details</h3>
      <div>
        <label className={labelCls}>What&rsquo;s the trip called?</label>
        <input
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className={inputCls}
        />
      </div>
      <div>
        <label className={labelCls}>Where to?</label>
        <LocationInput
          placeholder="Start typing — pick a place"
          value={form.location}
          onChange={(v) => setForm({ ...form, location: v })}
          className={inputCls}
        />
      </div>
      <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
        <div>
          <label className={labelCls}>Touchdown day</label>
          <input
            type="date"
            required
            value={form.startDate}
            onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Heading home</label>
          <input
            type="date"
            required
            value={form.endDate}
            onChange={(e) => setForm({ ...form, endDate: e.target.value })}
            className={inputCls}
          />
        </div>
      </div>
      {error && (
        <p className="rounded-2xl bg-coral-soft px-4 py-2.5 text-sm font-bold text-coral-dark">{error}</p>
      )}
      <div className="flex gap-2">
        <button type="submit" className="btn-teal flex-1 py-2.5">
          Save details
        </button>
        <button type="button" className="btn-ghost px-5" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/* ---------------- Crew ---------------- */

type Mutate = (path: string, method: string, body: unknown, okMsg: string) => Promise<unknown>;

const RSVP_STYLE: Record<Rsvp, { chip: string; activeBtn: string }> = {
  in: { chip: "bg-teal text-white", activeBtn: "bg-teal text-white shadow-teal" },
  maybe: { chip: "bg-amber text-teal-deep", activeBtn: "bg-amber text-teal-deep shadow-amber" },
  out: { chip: "bg-slate-300 text-slate-600", activeBtn: "bg-slate-400 text-white" },
};

/** Optional Venmo / Cash App handles on your own crew card, so settle-up
 *  rows in the Money tab can deep-link straight into a payment. */
function PayHandlesEditor({ trip, me, mutate }: { trip: Trip; me: Attendee; mutate: Mutate }) {
  const [venmo, setVenmo] = useState(me.venmo ?? "");
  const [cashapp, setCashapp] = useState(me.cashapp ?? "");
  const [open, setOpen] = useState(false);
  const dirty = venmo.trim() !== (me.venmo ?? "") || cashapp.trim() !== (me.cashapp ?? "");
  const summary = [me.venmo ? `Venmo @${me.venmo}` : null, me.cashapp ? `Cash App $${me.cashapp}` : null]
    .filter(Boolean)
    .join(" · ");

  if (!open) {
    return (
      <button
        className="mt-3 w-full rounded-full bg-white px-4 py-2 text-xs font-extrabold text-teal-dark shadow-sm ring-1 ring-cream-edge transition hover:ring-amber"
        onClick={() => {
          setVenmo(me.venmo ?? "");
          setCashapp(me.cashapp ?? "");
          setOpen(true);
        }}
      >
        {summary ? `💸 ${summary} — tap to edit` : "💸 Add Venmo / Cash App so the crew can pay you in one tap"}
      </button>
    );
  }
  return (
    <div className="mt-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-cream-edge/70">
      <div className="text-xs font-extrabold text-teal-dark">Get paid in one tap</div>
      <p className="mt-0.5 text-[11px] font-semibold text-ink-soft">
        Shown on settle-up rows so anyone who owes you can pay the exact amount in Venmo or Cash App.
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2 [&>*]:min-w-0">
        <input
          value={venmo}
          onChange={(e) => setVenmo(e.target.value)}
          placeholder="Venmo @username"
          className="input-warm !px-3 !py-2 text-sm"
          autoComplete="off"
        />
        <input
          value={cashapp}
          onChange={(e) => setCashapp(e.target.value)}
          placeholder="Cash App $cashtag"
          className="input-warm !px-3 !py-2 text-sm"
          autoComplete="off"
        />
      </div>
      <div className="mt-2 flex gap-2">
        <button
          className="btn-teal flex-1 py-2 text-sm"
          disabled={!dirty}
          onClick={async () => {
            await mutate(
              `/api/trips/${trip.slug}/attendees`,
              "PATCH",
              { id: me.id, actorId: me.id, venmo, cashapp },
              "Payment handles saved"
            );
            setOpen(false);
          }}
        >
          Save handles
        </button>
        <button className="btn-ghost px-4 py-2 text-sm" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function CrewTab({
  trip,
  me,
  mutate,
  setMeId,
  slug,
  passOn,
  orgIds,
}: {
  trip: Trip;
  me?: Attendee;
  mutate: Mutate;
  setMeId: (id: string | null) => void;
  slug: string;
  passOn: boolean;
  orgIds: string[];
}) {
  const groups: { key: Rsvp; title: string; emoji: string }[] = [
    { key: "in", title: "In", emoji: "🙌" },
    { key: "maybe", title: "Maybe", emoji: "🤔" },
    { key: "out", title: "Out", emoji: "😢" },
  ];
  const inCount = trip.attendees.filter((a) => a.rsvp === "in").length;
  return (
    <section className="mt-5 space-y-4">
      <div className="card p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-teal-dark">The crew</h2>
          <span className="rounded-full bg-amber-soft px-3 py-1 font-display text-sm font-bold text-amber-dark">
            {inCount} in
          </span>
        </div>

        {me && (
          <div className="mt-4 rounded-[20px] bg-cream p-4 ring-1 ring-cream-edge/60">
            <div className="flex items-center gap-3">
              <Avatar name={me.name} size="md" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-ink-soft">You&apos;re going as</div>
                <div className="truncate font-display text-base font-bold text-teal-dark">{me.name}</div>
              </div>
              <button
                className="shrink-0 text-xs font-bold text-ink-soft underline decoration-amber decoration-2 underline-offset-2"
                onClick={() => {
                  localStorage.removeItem(`mvp:me:${slug}`);
                  setMeId(null);
                }}
              >
                switch person
              </button>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-full bg-white p-1 shadow-inner ring-1 ring-cream-edge/70">
              {(["in", "maybe", "out"] as Rsvp[]).map((r) => (
                <button
                  key={r}
                  onClick={() =>
                    mutate(`/api/trips/${trip.slug}/attendees`, "PATCH", { id: me.id, actorId: me.id, rsvp: r }, "RSVP updated")
                  }
                  className={`rounded-full py-1.5 text-xs font-extrabold transition ${
                    me.rsvp === r ? RSVP_STYLE[r].activeBtn : "text-ink-soft hover:text-teal-dark"
                  }`}
                >
                  {r === "in" ? "🙌 In" : r === "maybe" ? "🤔 Maybe" : "😢 Out"}
                </button>
              ))}
            </div>
            <PayHandlesEditor trip={trip} me={me} mutate={mutate} />
          </div>
        )}

        {trip.attendees.length === 0 && (
          <EmptyState
            icon={<UsersIcon className="h-10 w-10" />}
            title="No one's here yet"
            line="Send that invite link around — first one in gets organizer bragging rights."
          />
        )}

        {groups.map(({ key, title, emoji }) => {
          const people = trip.attendees.filter((a) => a.rsvp === key);
          if (people.length === 0) return null;
          return (
            <div key={key} className="mt-5">
              <h3 className="flex items-center gap-2">
                <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${RSVP_STYLE[key].chip}`}>
                  {emoji} {title}
                </span>
                <span className="text-xs font-bold text-ink-soft">
                  {people.length} {people.length === 1 ? "person" : "people"}
                </span>
              </h3>
              <ul className="mt-2 space-y-1.5">
                {people.map((a) => (
                  <li
                    key={a.id}
                    className="flex items-center gap-3 rounded-[20px] bg-white px-3 py-2.5 ring-1 ring-cream-edge/50"
                  >
                    <Avatar name={a.name} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display text-[15px] font-bold text-ink">
                        {a.name}
                        {me?.id === a.id && <span className="ml-1.5 text-xs font-bold text-ink-soft">(you)</span>}
                      </span>
                      {(a.venmo || a.cashapp) && (
                        <span className="block truncate text-[11px] font-bold text-ink-soft">
                          {[a.venmo ? `Venmo @${a.venmo}` : null, a.cashapp ? `Cash App $${a.cashapp}` : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </span>
                    {a.isOrganizer && (
                      <span className="shrink-0 rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-extrabold text-amber-dark">
                        ★ organizer
                      </span>
                    )}
                    {!a.isOrganizer && passOn && trip.pass && orgIds.includes(a.id) && (
                      <span className="shrink-0 rounded-full bg-teal-mist px-2.5 py-1 text-[11px] font-extrabold text-teal-dark">
                        ★ co-organizer
                      </span>
                    )}
                    {me?.isOrganizer && !a.isOrganizer && (
                      <button
                        className="shrink-0 text-xs font-bold text-coral-dark underline decoration-coral/50 underline-offset-2"
                        onClick={() =>
                          mutate(`/api/trips/${trip.slug}/attendees`, "DELETE", { id: a.id, actorId: me.id }, "Removed")
                        }
                      >
                        remove
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="px-4 text-center text-xs font-semibold text-ink-soft">
        Anyone with the trip link can join — pass it around from the Invite button up top.
      </p>
    </section>
  );
}

/* ---------------- Schedule ---------------- */

function ScheduleTab({
  trip,
  me,
  nameOf,
  mutate,
  passOn,
  orgIds,
}: {
  trip: Trip;
  me?: Attendee;
  nameOf: (id: string) => string;
  mutate: Mutate;
  passOn: boolean;
  orgIds: string[];
}) {
  const passActive = passOn && Boolean(trip.pass);
  const locked = passActive && Boolean(trip.itineraryLocked);
  const iAmOrg = me ? orgIds.includes(me.id) : false;
  const [form, setForm] = useState({ title: "", category: "", date: trip.startDate, time: "", location: "", notes: "" });
  const [editing, setEditing] = useState<ScheduleItem | null>(null);
  const [editForm, setEditForm] = useState({ title: "", category: "", date: "", time: "", location: "", notes: "" });
  const days = useMemo(() => dateRange(trip.startDate, trip.endDate), [trip.startDate, trip.endDate]);
  const byDay = useMemo(() => {
    const map = new Map<string, ScheduleItem[]>();
    for (const item of trip.schedule) {
      const arr = map.get(item.date) ?? [];
      arr.push(item);
      map.set(item.date, arr);
    }
    for (const arr of map.values()) arr.sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99"));
    return map;
  }, [trip.schedule]);
  const extraDays = [...byDay.keys()].filter((d) => !days.includes(d)).sort();
  const allDays = [...days, ...extraDays];

  // Predictive chips: presets + titles/locations already used on this
  // trip (deduped). Free text always allowed.
  const titleSuggestions = useMemo<Suggestion[]>(() => {
    const seen = new Set(TITLE_PRESETS.map((p) => p.label.toLowerCase()));
    const used: Suggestion[] = [];
    for (const item of trip.schedule) {
      const key = item.title.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      used.push({ label: item.title.trim(), value: item.category });
    }
    return [
      ...TITLE_PRESETS.map((p) => ({ label: p.label, icon: p.icon, value: p.category })),
      ...used,
    ];
  }, [trip.schedule]);
  const locationSuggestions = useMemo<Suggestion[]>(() => {
    const seen = new Set<string>();
    const used: Suggestion[] = [];
    const add = (label?: string, icon?: string) => {
      const t = label?.trim();
      if (!t || seen.has(t.toLowerCase())) return;
      seen.add(t.toLowerCase());
      used.push({ label: t, icon });
    };
    for (const item of trip.schedule) add(item.location, "📍");
    add(trip.lodging?.name, "🏨");
    add(trip.lodging?.address, "🏨");
    add(trip.location, "📍");
    for (const p of LOCATION_PRESETS) add(p.label, p.icon);
    return used;
  }, [trip.schedule, trip.lodging, trip.location]);

  function startEdit(item: ScheduleItem) {
    setEditing(item);
    setEditForm({
      title: item.title,
      category: item.category ?? "",
      date: item.date,
      time: item.time ?? "",
      location: item.location ?? "",
      notes: item.notes ?? "",
    });
  }

  async function submitAdd(e: React.FormEvent) {
    e.preventDefault();
    await mutate(`/api/trips/${trip.slug}/schedule`, "POST", { actorId: me!.id, ...form }, "Added to the plan");
    setForm({ title: "", category: "", date: trip.startDate, time: "", location: "", notes: "" });
  }

  async function submitEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    await mutate(
      `/api/trips/${trip.slug}/schedule`,
      "PATCH",
      { id: editing.id, actorId: me!.id, ...editForm },
      "Updated"
    );
    setEditing(null);
  }

  function renderDay(day: string, isLast: boolean) {
    const items = byDay.get(day) ?? [];
    const dayIndex = days.indexOf(day);
    return (
      <div key={day} className="flex gap-3.5">
        {/* timeline rail */}
        <div className="flex w-10 shrink-0 flex-col items-center">
          <span className="z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white text-teal shadow-sm ring-1 ring-cream-edge">
            <SunIcon className="h-5 w-5" />
          </span>
          {!isLast && <span className="my-1 w-px flex-1 bg-cream-edge" />}
        </div>
        {/* day card */}
        <div className="card mb-5 min-w-0 flex-1 p-5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-xl font-extrabold tracking-tight text-teal-dark">{formatDate(day)}</h3>
            {dayIndex >= 0 && (
              <span className="shrink-0 rounded-full bg-teal-mist px-2.5 py-0.5 text-[11px] font-extrabold text-teal-dark">
                Day {dayIndex + 1}
              </span>
            )}
          </div>
          {items.length === 0 ? (
            <div className="mt-2.5 rounded-2xl border-2 border-dashed border-cream-edge bg-cream/60 px-4 py-3.5 text-sm font-semibold text-ink-soft">
              Nothing planned yet — this day is wide open. 🌤️
            </div>
          ) : (
            <ul className="mt-2.5 space-y-2">
              {items.map((item) => {
                // Run-sheet items (titled "📋 Run Sheet …") get a distinct
                // amber treatment so the day's master sheet stands out.
                const isRunSheet = item.title.includes("Run Sheet");
                return editing?.id === item.id ? (
                  <li key={item.id} className="rounded-2xl bg-white px-3.5 py-3 ring-2 ring-amber">
                    <form onSubmit={submitEdit} className="space-y-2.5">
                      <div>
                        <label className={labelCls}>What&apos;s happening?</label>
                        <SuggestInput
                          required
                          autoFocus
                          value={editForm.title}
                          suggestions={titleSuggestions}
                          emptySuggestions={TOP_TITLE_PRESETS.map((p) => ({ label: p.label, icon: p.icon, value: p.category }))}
                          onChange={(title, picked) =>
                            setEditForm({ ...editForm, title, category: picked ?? presetCategoryForTitle(title) ?? "" })
                          }
                          className={inputCls}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                        <div>
                          <label className={labelCls}>Which day</label>
                          <input
                            type="date"
                            required
                            value={editForm.date}
                            onChange={(e) => setEditForm({ ...editForm, date: e.target.value })}
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>What time? (optional)</label>
                          <input
                            type="time"
                            value={editForm.time}
                            onChange={(e) => setEditForm({ ...editForm, time: e.target.value })}
                            className={inputCls}
                          />
                        </div>
                      </div>
                      <div>
                        <label className={labelCls}>Where? (optional)</label>
                        <SuggestInput
                          value={editForm.location}
                          suggestions={locationSuggestions}
                          onChange={(location) => setEditForm({ ...editForm, location })}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Good-to-knows (optional)</label>
                        <input
                          value={editForm.notes}
                          onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                          className={inputCls}
                        />
                      </div>
                      <div className="flex gap-2">
                        <button type="submit" className="btn-teal flex-1 py-2.5">
                          Save changes
                        </button>
                        <button type="button" className="btn-ghost px-5" onClick={() => setEditing(null)}>
                          Cancel
                        </button>
                      </div>
                    </form>
                  </li>
                ) : (
                  <li
                    key={item.id}
                    className={`rounded-[20px] px-4 py-3.5 ring-1 ${
                      isRunSheet
                        ? "bg-amber-soft/60 ring-amber/50"
                        : "bg-cream-deep/50 ring-cream-edge/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {isRunSheet && (
                            <span className="rounded-full bg-amber px-2 py-0.5 text-[11px] font-extrabold text-teal-deep">
                              📋 Run sheet
                            </span>
                          )}
                          {item.time && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs font-extrabold text-teal-dark shadow-sm">
                              <ClockIcon className="h-3.5 w-3.5 text-coral" />
                              {formatTime(item.time)}
                            </span>
                          )}
                          <span className="font-display text-[15px] font-bold text-ink">{item.title}</span>
                        </div>
                        {item.location && (
                          <div className="mt-1 flex items-center gap-1 text-sm font-semibold text-ink-soft">
                            <PinIcon className="h-3.5 w-3.5 shrink-0 text-coral" />
                            <a
                              href={mapsUrl(
                                trip.location && !item.location.toLowerCase().includes(trip.location.toLowerCase())
                                  ? `${item.location}, ${trip.location}`
                                  : item.location
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline decoration-dotted underline-offset-2"
                            >
                              {item.location}
                            </a>
                          </div>
                        )}
                        {item.notes && <div className="mt-0.5 text-sm font-medium text-ink-soft">{item.notes}</div>}
                        {item.url && (
                          <div className="mt-1.5">
                            <a
                              href={item.url}
                              target="_blank"
                              rel={item.url.includes("viator.com") ? "sponsored noopener noreferrer" : "noopener noreferrer"}
                              className="rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-extrabold text-amber-dark ring-1 ring-amber/40 transition hover:ring-amber"
                            >
                              {item.url.includes("viator.com") ? "Book on Viator ↗" : "Book ↗"}
                            </a>
                          </div>
                        )}
                      </div>
                      {me && (locked ? iAmOrg : me.isOrganizer || item.createdBy === me.id) && (
                        <span className="flex shrink-0 gap-1.5 text-[11px] font-extrabold">
                          <button
                            className="rounded-full bg-white px-2.5 py-1 text-teal-dark shadow-sm ring-1 ring-cream-edge transition hover:ring-amber"
                            onClick={() => startEdit(item)}
                          >
                            edit
                          </button>
                          <button
                            className="rounded-full bg-white px-2.5 py-1 text-coral-dark shadow-sm ring-1 ring-cream-edge transition hover:ring-coral"
                            onClick={() =>
                              mutate(`/api/trips/${trip.slug}/schedule`, "DELETE", { id: item.id, actorId: me.id }, "Deleted")
                            }
                          >
                            delete
                          </button>
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    );
  }

  return (
    <section className="mt-5">
      {passActive && trip.announcement?.auto === "pass-upgrade" && (
        <div className="relative mb-4 overflow-hidden rounded-3xl bg-gradient-to-br from-teal-deep via-teal to-teal-light p-5 shadow-teal">
          <p className="font-display text-lg font-extrabold tracking-tight text-white">
            ⭐ This trip just went Premium
          </p>
          <p className="mt-1 text-sm font-semibold leading-snug text-teal-mist">
            {trip.announcement.text}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {["Paid-up tracking", "Group fund", "Co-organizers", "Itinerary lock"].map((f) => (
              <span
                key={f}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-extrabold text-white ring-1 ring-white/25"
              >
                ✓ {f}
              </span>
            ))}
          </div>
          <p className="mt-3 text-[11px] font-semibold text-teal-mist/80">
            {trip.announcement.byName} ·{" "}
            {new Date(trip.announcement.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
          </p>
        </div>
      )}
      {trip.announcement &&
        trip.announcement.auto !== "pass-upgrade" &&
        (passActive || trip.announcement.auto === "stay-nudge") && (
          <div className="card mb-4 border-l-4 border-l-amber p-4">
            <div className="flex items-start gap-2.5">
              <span className="text-lg leading-none">
                {trip.announcement.auto === "stay-nudge" ? "🏨" : "📣"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-[15px] font-bold leading-snug text-ink">{trip.announcement.text}</p>
                <p className="mt-0.5 text-xs font-semibold text-ink-soft">
                  {trip.announcement.byName} · {new Date(trip.announcement.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </p>
              </div>
              {trip.announcement.auto === "stay-nudge" && me && orgIds.includes(me.id) && (
                <button
                  type="button"
                  aria-label="Dismiss this announcement"
                  className="shrink-0 rounded-full px-2 py-0.5 text-sm font-extrabold text-ink-soft transition hover:text-ink"
                  onClick={() =>
                    mutate(
                      `/api/trips/${trip.slug}`,
                      "PATCH",
                      { actorId: me.id, dismissStayNudge: true },
                      "Announcement dismissed"
                    )
                  }
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        )}
      {locked && (
        <p className="mb-4 flex items-center gap-1.5 px-1 text-xs font-extrabold text-ink-soft">
          🔒 The organizers have locked this itinerary — only they can change the plan.
        </p>
      )}
      <EventsStrip trip={trip} me={me} mutate={mutate} />
      <ActivitiesStrip trip={trip} me={me} mutate={mutate} />
      <MapSection trip={trip} />
      <PollsSection trip={trip} me={me} nameOf={nameOf} mutate={mutate} />
      <div className="mb-4 flex justify-end">
        <a
          href={`/api/trips/${trip.slug}/ics`}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-extrabold text-teal-dark shadow-sm ring-1 ring-cream-edge transition hover:ring-amber"
        >
          <CalendarIcon className="h-3.5 w-3.5" /> Add the plan to my calendar
        </a>
      </div>
      <div>{allDays.map((day, i) => renderDay(day, i === allDays.length - 1))}</div>
      {me && locked && !iAmOrg ? (
        <div className="card mt-1 p-5 text-center text-sm font-semibold text-ink-soft">
          🔒 This itinerary is locked — ask one of the organizers to add or change plans.
        </div>
      ) : me ? (
        <form onSubmit={submitAdd} className="card mt-1 p-5">
          <h3 className="font-display text-xl font-extrabold tracking-tight text-teal-dark">Add to the plan</h3>
          <div className="mt-3 space-y-3.5">
            <div>
              <label className={labelCls}>What&apos;s happening?</label>
              <SuggestInput required placeholder="Tee time, dinner, poker night…" value={form.title}
                suggestions={titleSuggestions}
                emptySuggestions={TOP_TITLE_PRESETS.map((p) => ({ label: p.label, icon: p.icon, value: p.category }))}
                onChange={(title, picked) =>
                  setForm({ ...form, title, category: picked ?? presetCategoryForTitle(title) ?? "" })
                }
                className={inputCls} />
            </div>
            <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
              <div>
                <label className={labelCls}>Which day</label>
                <input type="date" required value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>What time? (optional)</label>
                <input type="time" value={form.time}
                  onChange={(e) => setForm({ ...form, time: e.target.value })} className={inputCls} />
              </div>
            </div>
            <div>
              <label className={labelCls}>Where? (optional)</label>
              <SuggestInput placeholder="Course, restaurant, the house…" value={form.location}
                suggestions={locationSuggestions}
                onChange={(location) => setForm({ ...form, location })}
                className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Good-to-knows (optional)</label>
              <input placeholder="Reservation #, dress code, who's driving…" value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })} className={inputCls} />
            </div>
            <button type="submit" className="btn-teal w-full py-3">
              Add it in
            </button>
          </div>
        </form>
      ) : (
        <div className="card mt-1">
          <EmptyState
            icon={<CalendarIcon className="h-10 w-10" />}
            title="Want in on the planning?"
            line="Join the trip and you can add tee times, dinners, and everything in between."
          />
        </div>
      )}
    </section>
  );
}


/* ---------------- Flights ---------------- */

/**
 * Stay22 affiliate card in the Stay tab's empty state (lever 1 of
 * stay22-booking-incentives-spec.md). Shows only while no stay is
 * saved — once a stay exists, the tab is for the stay, not the search.
 */
function Stay22Card({ trip }: { trip: Trip }) {
  if (!trip.location) return null;
  const disclosure = "Booking through these links may earn MyVacaPlanner a commission, at no extra cost to you.";
  return (
    <div className="mt-3">
      <article className="card flex items-center gap-3 p-4">
        <span className="flex h-14 w-20 shrink-0 items-center justify-center rounded-2xl bg-teal-mist text-3xl">🏨</span>
        <div className="min-w-0 flex-1">
          <div className="font-display text-[15px] font-bold leading-tight text-ink">
            Stays near {trip.location}
          </div>
          <p className="mt-0.5 text-xs font-semibold leading-snug text-ink-soft">
            Same price as booking direct — booking here keeps the whole trip in one place.
          </p>
          <div className="mt-1.5">
            <a
              href={stay22SearchLink(trip)}
              target="_blank"
              rel="sponsored noopener noreferrer"
              className="rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-extrabold text-amber-dark ring-1 ring-amber/40 transition hover:ring-amber"
            >
              Browse stays · {formatDate(trip.startDate)} – {formatDate(trip.endDate)} ↗
            </a>
          </div>
        </div>
      </article>
      <p className="mt-2.5 px-1 text-[11px] font-semibold text-ink-soft">{disclosure}</p>
    </div>
  );
}

/**
 * Welcome Pickups airport-transfer affiliate card (Travelpayouts
 * campaign 627) below the Flights tab arrivals board. Upcoming trips
 * with a location only — past trips don't need a ride.
 */
function WelcomePickupsCard({ trip }: { trip: Trip }) {
  const today = new Date().toISOString().slice(0, 10);
  if (!trip.location || trip.endDate < today) return null;
  const disclosure = "Booking through these links may earn MyVacaPlanner a commission, at no extra cost to you.";
  return (
    <div className="mt-3">
      <article className="card flex items-center gap-3 p-4">
        <span className="flex h-14 w-20 shrink-0 items-center justify-center rounded-2xl bg-teal-mist text-3xl">🚖</span>
        <div className="min-w-0 flex-1">
          <div className="font-display text-[15px] font-bold leading-tight text-ink">
            Need a ride from the airport?
          </div>
          <p className="mt-0.5 text-xs font-semibold leading-snug text-ink-soft">
            Pre-book a Welcome Pickups transfer in {trip.location} — driver waiting when you land, fixed price.
          </p>
          <div className="mt-1.5">
            <a
              href={welcomePickupsLink()}
              target="_blank"
              rel="sponsored noopener noreferrer"
              className="rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-extrabold text-amber-dark ring-1 ring-amber/40 transition hover:ring-amber"
            >
              Book an airport transfer ↗
            </a>
          </div>
        </div>
      </article>
      <p className="mt-2.5 px-1 text-[11px] font-semibold text-ink-soft">{disclosure}</p>
    </div>
  );
}

/**
 * Organizer's pick (Stay22 incentives lever 2): the organizer pins one
 * hotel/house/area at the top of everyone's Stay tab. A recommendation,
 * not a booking — it renders whether or not a stay is saved, and only
 * the organizer sees the set/change/clear controls (the API enforces
 * organizer-only server-side regardless).
 */
function OrganizerPickCard({
  trip,
  me,
  nameOf,
  mutate,
}: {
  trip: Trip;
  me?: Attendee;
  nameOf: (id: string) => string;
  mutate: Mutate;
}) {
  const pick = trip.organizerPick;
  const iAmOrganizer = !!me && organizerIds(trip).includes(me.id);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: "", url: "", note: "" });

  function startEdit() {
    setForm({ name: pick?.name ?? "", url: pick?.url ?? "", note: pick?.note ?? "" });
    setEditing(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    await mutate(
      `/api/trips/${trip.slug}/pick`,
      "PATCH",
      { actorId: me?.id, name: form.name, url: form.url, note: form.note },
      pick ? "Pick updated" : "Pick set — it's pinned for the crew"
    );
    setEditing(false);
  }

  if (editing) {
    return (
      <form onSubmit={save} className="card mb-3 space-y-3 p-5">
        <div className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-amber-dark">
          ⭐ Organizer&rsquo;s pick
        </div>
        <div>
          <label className={labelCls}>Hotel, house, or area you recommend</label>
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={inputCls}
            placeholder="Disney Springs area"
          />
        </div>
        <div>
          <label className={labelCls}>Listing link (optional)</label>
          <input
            value={form.url}
            onChange={(e) => setForm({ ...form, url: e.target.value })}
            className={inputCls}
            placeholder="https://www.airbnb.com/rooms/…"
          />
        </div>
        <div>
          <label className={labelCls}>Why this one? (optional)</label>
          <input
            value={form.note}
            onChange={(e) => setForm({ ...form, note: e.target.value })}
            className={inputCls}
            placeholder="Sleeps 8, walkable to the shuttle"
          />
        </div>
        <div className="flex gap-2">
          <button type="submit" className="btn-teal flex-1 py-2.5">
            {pick ? "Save pick" : "Pin the pick"}
          </button>
          <button type="button" className="btn-ghost px-5" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </div>
        {pick && (
          <button
            type="button"
            className="w-full text-center text-xs font-bold text-coral-dark underline decoration-dotted underline-offset-2"
            onClick={async () => {
              await mutate(
                `/api/trips/${trip.slug}/pick`,
                "PATCH",
                { actorId: me?.id, clear: true },
                "Pick cleared"
              );
              setEditing(false);
            }}
          >
            Clear the pick
          </button>
        )}
      </form>
    );
  }

  if (!pick) {
    if (!iAmOrganizer) return null;
    return (
      <button
        type="button"
        onClick={startEdit}
        className="card mb-3 flex w-full items-center gap-3 border-dashed p-4 text-left transition hover:ring-2 hover:ring-amber/50"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-soft text-xl">⭐</span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-[15px] font-bold leading-tight text-ink">
            Organizer&rsquo;s pick
          </span>
          <span className="mt-0.5 block text-xs font-semibold leading-snug text-ink-soft">
            Found a place you like? Pin it here — the crew books near the organizer.
          </span>
        </span>
        <span className="shrink-0 rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-extrabold text-amber-dark ring-1 ring-amber/40">
          Set the pick
        </span>
      </button>
    );
  }

  const viaStay22 = !pick.url;
  return (
    <div className="mb-3">
      <article className="card flex items-center gap-3 p-4 ring-2 ring-amber/50">
        <span className="flex h-14 w-20 shrink-0 items-center justify-center rounded-2xl bg-amber-soft text-3xl">⭐</span>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-amber-dark">
            Organizer&rsquo;s pick
          </div>
          <div className="mt-0.5 font-display text-[15px] font-bold leading-tight text-ink">
            {pick.name}
          </div>
          {pick.note && (
            <p className="mt-0.5 text-xs font-semibold leading-snug text-ink-soft">{pick.note}</p>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <a
              href={pick.url ?? stay22PickLink(trip, pick.name)}
              target="_blank"
              rel={viaStay22 ? "sponsored noopener noreferrer" : "noopener noreferrer"}
              className="rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-extrabold text-amber-dark ring-1 ring-amber/40 transition hover:ring-amber"
            >
              {viaStay22
                ? `See prices · ${formatDate(trip.startDate)} – ${formatDate(trip.endDate)} ↗`
                : "View the pick ↗"}
            </a>
            {iAmOrganizer && (
              <button
                type="button"
                onClick={startEdit}
                className="rounded-full bg-white px-2.5 py-1 text-[11px] font-extrabold text-ink-soft ring-1 ring-cream-edge transition hover:text-ink"
              >
                Change pick
              </button>
            )}
          </div>
          <p className="mt-1.5 text-[11px] font-semibold text-ink-soft/70">
            Picked by {nameOf(pick.byId)}
          </p>
        </div>
      </article>
      {viaStay22 && (
        <p className="mt-2.5 px-1 text-[11px] font-semibold text-ink-soft">
          Booking through these links may earn MyVacaPlanner a commission, at no extra cost to you.
        </p>
      )}
    </div>
  );
}

/**
 * Crew herd line + "I booked here" (Stay22 incentives lever 3): crew
 * members self-report the neighborhood they're staying in; the Stay tab
 * shows counts per area ("3 of your crew are staying near Disney
 * Springs") so everyone can cluster. Counts + area labels only — a
 * booking record never carries a hotel name or address (see BookedStay).
 */
function BookedStaysBlock({
  trip,
  me,
  mutate,
}: {
  trip: Trip;
  me?: Attendee;
  mutate: Mutate;
}) {
  const stays = trip.bookedStays ?? [];
  const mine = me ? stays.find((s) => s.attendeeId === me.id) : undefined;
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState("");

  const byKey = new Map<string, { label: string; count: number }>();
  for (const s of stays) {
    const key = s.areaLabel.trim().toLowerCase().replace(/\s+/g, " ");
    const g = byKey.get(key);
    if (g) g.count += 1;
    else byKey.set(key, { label: s.areaLabel, count: 1 });
  }
  const areas = [...byKey.values()].sort((a, b) => b.count - a.count);
  const shown = areas.slice(0, 3);
  const extraAreas = areas.length - shown.length;

  if (!me && stays.length === 0) return null;

  function startEdit() {
    setLabel(mine?.areaLabel ?? "");
    setEditing(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    await mutate(
      `/api/trips/${trip.slug}/booked`,
      "POST",
      { actorId: me?.id, areaLabel: label },
      mine ? "Booking updated" : "Booked — the crew can see your area"
    );
    setEditing(false);
  }

  return (
    <div className="card mb-3 p-4">
      <div className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-teal-dark">
        🏨 Where the crew is landing
      </div>
      {areas.length > 0 ? (
        <ul className="mt-1.5 space-y-0.5">
          {shown.map((a) => (
            <li key={a.label} className="text-sm font-semibold text-ink">
              {a.count} of your crew {a.count === 1 ? "is" : "are"} staying near{" "}
              <span className="font-extrabold">{a.label}</span>
            </li>
          ))}
          {extraAreas > 0 && (
            <li className="text-xs font-semibold text-ink-soft">
              + {extraAreas} more {extraAreas === 1 ? "area" : "areas"}
            </li>
          )}
        </ul>
      ) : (
        <p className="mt-1 text-sm font-semibold text-ink-soft">
          Nobody&rsquo;s booked yet — the first booking shows the crew where to cluster.
        </p>
      )}
      {me &&
        (editing ? (
          <form onSubmit={save} className="mt-3 space-y-2">
            <input
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className={inputCls}
              placeholder="Neighborhood or area — e.g. Disney Springs"
              maxLength={60}
            />
            <p className="text-[11px] font-semibold text-ink-soft">
              Area only — your hotel name and address are never shown to the crew.
            </p>
            <div className="flex gap-2">
              <button type="submit" className="btn-teal flex-1 py-2">
                Save
              </button>
              <button type="button" className="btn-ghost px-4" onClick={() => setEditing(false)}>
                Cancel
              </button>
            </div>
          </form>
        ) : mine ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-ink">
              You&rsquo;re booked near {mine.areaLabel}
            </span>
            <button
              type="button"
              onClick={startEdit}
              className="rounded-full bg-white px-2.5 py-1 text-[11px] font-extrabold text-ink-soft ring-1 ring-cream-edge transition hover:text-ink"
            >
              Change
            </button>
            <button
              type="button"
              onClick={() =>
                mutate(
                  `/api/trips/${trip.slug}/booked`,
                  "POST",
                  { actorId: me.id, clear: true },
                  "Booking removed"
                )
              }
              className="rounded-full bg-white px-2.5 py-1 text-[11px] font-extrabold text-coral-dark ring-1 ring-cream-edge transition hover:brightness-95"
            >
              Remove
            </button>
          </div>
        ) : (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-ink">Booked your own stay?</span>
            <button
              type="button"
              onClick={startEdit}
              className="rounded-full bg-teal-mist px-2.5 py-1 text-[11px] font-extrabold text-teal-dark ring-1 ring-teal/30 transition hover:ring-teal"
            >
              I booked here
            </button>
          </div>
        ))}
    </div>
  );
}

/**
 * "Add to trip" (Stay22 incentives lever 4): the booker enters their
 * booking basics once and the add-booking route fans them out to the
 * stay, the Plan tab (check-in/out), and the Money tab (cost, split
 * across the crew). If a stay is already saved, the first submit turns
 * into an explicit replace confirm — nothing is overwritten silently.
 */
function AddBookingCard({
  trip,
  me,
  mutate,
}: {
  trip: Trip;
  me?: Attendee;
  mutate: Mutate;
}) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const myLabel = me ? trip.bookedStays?.find((s) => s.attendeeId === me.id)?.areaLabel : undefined;
  const [form, setForm] = useState({
    name: "",
    address: "",
    url: "",
    checkInDate: trip.startDate,
    checkOutDate: trip.endDate,
    checkInTime: "",
    checkOutTime: "",
    cost: "",
    areaLabel: "",
  });

  if (!me) return null;

  function startOpen() {
    setForm((f) => ({ ...f, areaLabel: myLabel ?? f.areaLabel }));
    setConfirming(false);
    setOpen(true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (trip.lodging && !confirming) {
      setConfirming(true);
      return;
    }
    const dollars = parseFloat(form.cost.replace(/[^0-9.]/g, ""));
    await mutate(
      `/api/trips/${trip.slug}/add-booking`,
      "POST",
      {
        actorId: me!.id,
        name: form.name,
        address: form.address,
        url: form.url,
        checkInDate: form.checkInDate,
        checkOutDate: form.checkOutDate,
        checkInTime: form.checkInTime,
        checkOutTime: form.checkOutTime,
        costCents: Number.isFinite(dollars) && dollars > 0 ? Math.round(dollars * 100) : undefined,
        areaLabel: form.areaLabel,
        overwrite: trip.lodging ? true : undefined,
      },
      "Booking added — stay, plan, and splits updated"
    );
    setOpen(false);
    setConfirming(false);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={startOpen}
        className="card mt-3 flex w-full items-center gap-3 border-dashed p-4 text-left transition hover:ring-2 hover:ring-teal/40"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-mist text-xl">🧾</span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-[15px] font-bold leading-tight text-ink">
            Booked it? Add it to the trip
          </span>
          <span className="mt-0.5 block text-xs font-semibold leading-snug text-ink-soft">
            One form fills in the stay, the check-in on the plan, and the cost on the Money tab.
          </span>
        </span>
        <span className="shrink-0 rounded-full bg-teal-mist px-2.5 py-1 text-[11px] font-extrabold text-teal-dark ring-1 ring-teal/30">
          Add booking
        </span>
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="card mt-3 space-y-3 p-5">
      <div className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-teal-dark">
        🧾 Add your booking
      </div>
      <div>
        <label className={labelCls}>Hotel / listing name</label>
        <input
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className={inputCls}
          placeholder="Hilton Orlando Lake Buena Vista"
        />
      </div>
      <div>
        <label className={labelCls}>Address</label>
        <input
          value={form.address}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
          className={inputCls}
          placeholder="1751 Hotel Plaza Blvd, Orlando, FL"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Check-in date</label>
          <input
            type="date"
            required
            value={form.checkInDate}
            onChange={(e) => setForm({ ...form, checkInDate: e.target.value })}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Check-out date</label>
          <input
            type="date"
            required
            value={form.checkOutDate}
            onChange={(e) => setForm({ ...form, checkOutDate: e.target.value })}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Check-in time (optional)</label>
          <input
            value={form.checkInTime}
            onChange={(e) => setForm({ ...form, checkInTime: e.target.value })}
            className={inputCls}
            placeholder="3:00 PM"
          />
        </div>
        <div>
          <label className={labelCls}>Total cost $ (optional)</label>
          <input
            value={form.cost}
            onChange={(e) => setForm({ ...form, cost: e.target.value })}
            className={inputCls}
            placeholder="842.50"
            inputMode="decimal"
          />
        </div>
      </div>
      <div>
        <label className={labelCls}>Listing link (optional)</label>
        <input
          value={form.url}
          onChange={(e) => setForm({ ...form, url: e.target.value })}
          className={inputCls}
          placeholder="https://www.booking.com/…"
        />
      </div>
      <div>
        <label className={labelCls}>Neighborhood for the crew board (optional)</label>
        <input
          value={form.areaLabel}
          onChange={(e) => setForm({ ...form, areaLabel: e.target.value })}
          className={inputCls}
          placeholder="Disney Springs"
          maxLength={60}
        />
        <p className="mt-1 text-[11px] font-semibold text-ink-soft">
          Only the area is ever shown to the crew — never the address.
        </p>
      </div>
      {confirming && trip.lodging && (
        <p className="rounded-2xl bg-amber-soft px-3.5 py-2.5 text-xs font-bold leading-snug text-amber-dark">
          A stay is already saved ({trip.lodging.name}). Adding yours replaces it as the
          trip&rsquo;s home base — tap Replace to confirm.
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className="btn-teal flex-1 py-2.5">
          {confirming ? "Replace the stay" : "Add to trip"}
        </button>
        <button
          type="button"
          className="btn-ghost px-5"
          onClick={() => {
            setOpen(false);
            setConfirming(false);
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function LodgingTab({
  trip,
  me,
  nameOf,
  mutate,
}: {
  trip: Trip;
  me?: Attendee;
  nameOf: (id: string) => string;
  mutate: Mutate;
}) {
  const lodging = trip.lodging;
  const empty: LodgingInfo = {
    name: "",
    address: "",
    checkIn: "",
    checkOut: "",
    accessCode: "",
    wifi: "",
    wifiPassword: "",
    contact: "",
    url: "",
    notes: "",
  };
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<LodgingInfo>(empty);

  function startEdit() {
    setForm({ ...empty, ...(lodging ?? {}) });
    setEditing(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    await mutate(`/api/trips/${trip.slug}/lodging`, "PATCH", { actorId: me?.id, ...form }, "Stay saved");
    setEditing(false);
  }

  const rows: [string, string | undefined][] = lodging
    ? [
        ["Check-in", lodging.checkIn],
        ["Check-out", lodging.checkOut],
        ["Door code", lodging.accessCode],
        ["Wi-Fi", lodging.wifi],
        ["Wi-Fi password", lodging.wifiPassword],
        ["Host / contact", lodging.contact],
      ]
    : [];

  return (
    <section className="mt-5">
      <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-extrabold tracking-tight text-ink">
        <HomeIcon className="h-5 w-5 text-coral" /> Where we&rsquo;re staying
      </h2>

      <OrganizerPickCard trip={trip} me={me} nameOf={nameOf} mutate={mutate} />

      <BookedStaysBlock trip={trip} me={me} mutate={mutate} />

      {editing ? (
        <form onSubmit={save} className="card space-y-3 p-5">
          <div>
            <label className={labelCls}>Stay name — Airbnb, hotel, …</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} placeholder="Airbnb" />
          </div>
          <div>
            <label className={labelCls}>Address</label>
            <input value={form.address ?? ""} onChange={(e) => setForm({ ...form, address: e.target.value })} className={inputCls} placeholder="123 Main St, Philadelphia, PA" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Check-in</label>
              <input value={form.checkIn ?? ""} onChange={(e) => setForm({ ...form, checkIn: e.target.value })} className={inputCls} placeholder="Fri 3pm" />
            </div>
            <div>
              <label className={labelCls}>Check-out</label>
              <input value={form.checkOut ?? ""} onChange={(e) => setForm({ ...form, checkOut: e.target.value })} className={inputCls} placeholder="Mon 11am" />
            </div>
            <div>
              <label className={labelCls}>Door / gate code</label>
              <input value={form.accessCode ?? ""} onChange={(e) => setForm({ ...form, accessCode: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Wi-Fi network</label>
              <input value={form.wifi ?? ""} onChange={(e) => setForm({ ...form, wifi: e.target.value })} className={inputCls} placeholder="Network name" />
            </div>
            <div>
              <label className={labelCls}>Wi-Fi password</label>
              <input value={form.wifiPassword ?? ""} onChange={(e) => setForm({ ...form, wifiPassword: e.target.value })} className={inputCls} placeholder="Password" />
            </div>
          </div>
          <div>
            <label className={labelCls}>Host / contact</label>
            <input value={form.contact ?? ""} onChange={(e) => setForm({ ...form, contact: e.target.value })} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Listing / booking link</label>
            <input value={form.url ?? ""} onChange={(e) => setForm({ ...form, url: e.target.value })} className={inputCls} placeholder="https://www.airbnb.com/rooms/…" />
          </div>
          <div>
            <label className={labelCls}>Notes (parking, house rules, …)</label>
            <input value={form.notes ?? ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={inputCls} />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn-teal flex-1 py-2.5">
              Save stay
            </button>
            <button type="button" className="btn-ghost px-5" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
          {lodging && (
            <button
              type="button"
              className="w-full text-center text-xs font-bold text-coral-dark underline decoration-dotted underline-offset-2"
              onClick={async () => {
                await mutate(`/api/trips/${trip.slug}/lodging`, "PATCH", { actorId: me?.id, clear: true }, "Stay removed");
                setEditing(false);
              }}
            >
              Remove this stay
            </button>
          )}
        </form>
      ) : lodging ? (
        <div className="card overflow-hidden p-0">
          <div className="bg-gradient-to-br from-teal-deep via-teal to-teal-light px-5 pb-5 pt-5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-white/75">Home base</div>
                <div className="mt-1 font-display text-2xl font-extrabold leading-tight tracking-tight text-white">
                  {lodging.name}
                </div>
              </div>
              <button
                className="shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-extrabold text-white ring-1 ring-white/25 transition hover:bg-white/25"
                onClick={startEdit}
              >
                edit
              </button>
            </div>
            {lodging.address && (
              <div className="mt-2 flex items-center gap-1 text-sm font-bold text-white/90">
                <PinIcon className="h-3.5 w-3.5 shrink-0 text-amber" />
                <a
                  href={mapsUrl(
                    trip.location && !lodging.address.toLowerCase().includes(trip.location.toLowerCase())
                      ? `${lodging.address}, ${trip.location}`
                      : lodging.address
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-dotted underline-offset-2"
                >
                  {lodging.address}
                </a>
              </div>
            )}
          </div>
          <div className="px-5 py-4">
          <dl className="divide-y divide-cream-edge/70">
            {rows
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="flex gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
                  <dt className="w-28 shrink-0 font-extrabold text-ink">{k}</dt>
                  <dd className="font-medium text-ink-soft">{v}</dd>
                </div>
              ))}
          </dl>
          {lodging.url && (
            <a
              href={lodging.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-teal-mist px-3.5 py-1.5 text-xs font-extrabold text-teal-dark transition hover:bg-amber-soft hover:text-amber-dark"
            >
              View the listing <ArrowRightIcon className="h-3.5 w-3.5" />
            </a>
          )}
          {lodging.notes && <p className="mt-3 text-sm font-medium text-ink-soft">{lodging.notes}</p>}
          {lodging.updatedBy && (
            <p className="mt-3 text-xs font-semibold text-ink-soft/70">Saved by {nameOf(lodging.updatedBy)}</p>
          )}
          </div>
        </div>
      ) : (
        <div>
          <EmptyState
            icon={<HomeIcon className="h-8 w-8" />}
            title="No stay saved yet"
            line="Whoever booked the Airbnb or hotel can drop the address, door code, and check-in details here so the whole crew has them."
          />
          <button className="btn-teal mt-3 w-full py-2.5" onClick={startEdit}>
            + Add the stay
          </button>
          {me?.rsvp === "in" && (
            <p className="mt-3 px-1 text-sm font-bold text-ink">
              You&rsquo;re in 🎉 — grab a stay near {trip.location} so you&rsquo;re with the crew:
            </p>
          )}
          <Stay22Card trip={trip} />
        </div>
      )}

      <AddBookingCard trip={trip} me={me} mutate={mutate} />
    </section>
  );
}

function FlightsTab({
  trip,
  me,
  nameOf,
  mutate,
}: {
  trip: Trip;
  me?: Attendee;
  nameOf: (id: string) => string;
  mutate: Mutate;
}) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    attendeeId: "",
    direction: "inbound" as "inbound" | "outbound",
    airline: "",
    flightNumber: "",
    date: trip.startDate,
    departTime: "",
    arriveTime: "",
    fromAirport: "",
    toAirport: "",
  });

  const arrivals = useMemo(
    () =>
      trip.flights
        .filter((f) => f.direction === "inbound")
        .sort((a, b) => `${a.date}T${a.arriveTime}`.localeCompare(`${b.date}T${b.arriveTime}`)),
    [trip.flights]
  );
  const departures = useMemo(
    () =>
      trip.flights
        .filter((f) => f.direction === "outbound")
        .sort((a, b) => `${a.date}T${a.departTime}`.localeCompare(`${b.date}T${b.departTime}`)),
    [trip.flights]
  );

  function FlightPass({ f, kind }: { f: Flight; kind: "inbound" | "outbound" }) {
    const mine = me && (me.isOrganizer || f.attendeeId === me.id);
    const bigTime = kind === "inbound" ? f.arriveTime : f.departTime;
    const bigLabel = kind === "inbound" ? "Lands" : "Takes off";
    const smallNote =
      kind === "inbound" ? `departs ${formatTime(f.departTime)}` : `arrives ${formatTime(f.arriveTime)}`;
    return (
      <article className="card overflow-hidden p-0">
        <div className="px-5 pb-4 pt-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar name={nameOf(f.attendeeId)} size="md" />
              <div className="min-w-0">
                <div className="truncate font-display text-[15px] font-bold leading-tight text-ink">
                  {nameOf(f.attendeeId)}
                </div>
                <div className="truncate font-display text-base font-extrabold leading-tight text-teal-dark">
                  {f.airline}
                  {f.flightNumber ? ` ${f.flightNumber}` : ""}
                </div>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-ink-soft">{bigLabel}</div>
              <div className="font-display text-[28px] font-extrabold leading-none tracking-tight text-teal-dark">{formatTime(bigTime)}</div>
              <div className="mt-0.5 text-xs font-bold text-ink-soft">{formatDate(f.date)}</div>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2">
            <span className="font-display text-[22px] font-extrabold tracking-wide text-ink">{f.fromAirport}</span>
            <span className="relative flex-1 border-t-[3px] border-dotted border-teal/30">
              <PlaneIcon className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rotate-90 bg-white px-0.5 text-coral" />
            </span>
            <span className="font-display text-[22px] font-extrabold tracking-wide text-ink">{f.toAirport}</span>
          </div>
          <div className="mt-1 text-xs font-semibold text-ink-soft">{smallNote}</div>
        </div>
        <div className="ticket-divider mx-5" style={{ "--notch": "31px" } as React.CSSProperties} />
        <div className="flex items-center justify-between px-5 py-2.5 text-xs font-bold text-ink-soft">
          <span>
            {kind === "inbound" ? "🛬 Arrival" : "🛫 Departure"} · MyVacaPlanner boarding pass
          </span>
          {mine && (
            <button
              className="font-extrabold text-coral-dark underline decoration-coral/50 underline-offset-2"
              onClick={() => mutate(`/api/trips/${trip.slug}/flights`, "DELETE", { id: f.id, actorId: me!.id }, "Flight removed")}
            >
              delete
            </button>
          )}
        </div>
      </article>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await mutate(
      `/api/trips/${trip.slug}/flights`,
      "POST",
      { actorId: me!.id, ...form, attendeeId: form.attendeeId || me!.id },
      "Flight added"
    );
    setShowForm(false);
  }

  return (
    <section className="mt-5 space-y-6">
      <div>
        <div className="flex items-center gap-2.5 px-1">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-teal text-white shadow-teal">
            <PlaneLandIcon className="h-5 w-5" />
          </span>
          <div>
            <h3 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-teal-dark">Arrivals board</h3>
            <p className="text-xs font-semibold text-ink-soft">Who lands when — plan the airport runs.</p>
          </div>
        </div>
        {arrivals.length === 0 ? (
          <div className="card mt-3">
            <EmptyState
              icon={<PlaneLandIcon className="h-10 w-10" />}
              title="No flights on the board yet"
              line="Add yours and the crew can plan airport runs, rideshares, and heroic coffee deliveries."
            />
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {arrivals.map((f) => (
              <FlightPass key={f.id} f={f} kind="inbound" />
            ))}
          </div>
        )}
        <WelcomePickupsCard trip={trip} />
      </div>

      {departures.length > 0 && (
        <div>
          <div className="flex items-center gap-2.5 px-1">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-coral text-white shadow-coral">
              <PlaneTakeoffIcon className="h-5 w-5" />
            </span>
            <div>
              <h3 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-teal-dark">Heading home</h3>
              <p className="text-xs font-semibold text-ink-soft">The sad part of the board. Sorry.</p>
            </div>
          </div>
          <div className="mt-3 space-y-3">
            {departures.map((f) => (
              <FlightPass key={f.id} f={f} kind="outbound" />
            ))}
          </div>
        </div>
      )}

      {me ? (
        showForm ? (
          <form onSubmit={submit} className="card p-5">
            <h3 className="font-display text-xl font-extrabold tracking-tight text-teal-dark">Add a flight</h3>
            <div className="mt-3 space-y-3.5">
              <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                <div>
                  <label className={labelCls}>Who&apos;s flying</label>
                  <select
                    value={form.attendeeId || me.id}
                    onChange={(e) => setForm({ ...form, attendeeId: e.target.value })}
                    className={inputCls}
                  >
                    {trip.attendees
                      .filter((a) => me.isOrganizer || a.id === me.id)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                          {a.id === me.id ? " (you)" : ""}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Which way?</label>
                  <select
                    value={form.direction}
                    onChange={(e) => setForm({ ...form, direction: e.target.value as "inbound" | "outbound" })}
                    className={inputCls}
                  >
                    <option value="inbound">Arriving at the trip</option>
                    <option value="outbound">Heading home</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                <div>
                  <label className={labelCls}>Airline</label>
                  <input required placeholder="e.g. JetBlue" value={form.airline}
                    onChange={(e) => setForm({ ...form, airline: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Flight #</label>
                  <input placeholder="e.g. 1234" value={form.flightNumber}
                    onChange={(e) => setForm({ ...form, flightNumber: e.target.value })} className={inputCls} />
                </div>
              </div>
              <div>
                <label className={labelCls}>Flying on</label>
                <input type="date" required value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputCls} />
              </div>
              <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                <div>
                  <label className={labelCls}>From</label>
                  <input required placeholder="BOS" maxLength={4} value={form.fromAirport}
                    onChange={(e) => setForm({ ...form, fromAirport: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>To</label>
                  <input required placeholder="FLL" maxLength={4} value={form.toAirport}
                    onChange={(e) => setForm({ ...form, toAirport: e.target.value })} className={inputCls} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                <div>
                  <label className={labelCls}>Wheels up</label>
                  <input type="time" required value={form.departTime}
                    onChange={(e) => setForm({ ...form, departTime: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Touchdown</label>
                  <input type="time" required value={form.arriveTime}
                    onChange={(e) => setForm({ ...form, arriveTime: e.target.value })} className={inputCls} />
                </div>
              </div>
              <div className="flex gap-2">
                <button type="submit" className="btn-teal flex-1 py-3">Add flight</button>
                <button type="button" onClick={() => setShowForm(false)}
                  className="btn-ghost px-5">Cancel</button>
              </div>
            </div>
          </form>
        ) : (
          <button onClick={() => setShowForm(true)} className="btn-teal w-full py-3.5">
            + Add a flight
          </button>
        )
      ) : (
        <div className="card">
          <EmptyState
            icon={<PlaneIcon className="h-10 w-10" />}
            tint="#FFE9E6"
            title="Flying in?"
            line="Join the trip to put your flight on the board so the crew knows when to expect you."
          />
        </div>
      )}
    </section>
  );
}

/* ---------------- Money ---------------- */

function MoneyTab({
  trip,
  me,
  nameOf,
  mutate,
  passOn,
  orgIds,
  passConfirming = false,
}: {
  trip: Trip;
  me?: Attendee;
  nameOf: (id: string) => string;
  mutate: Mutate;
  passOn: boolean;
  orgIds: string[];
  /** A pass payment is confirming — never re-offer Unlock (double-pay). */
  passConfirming?: boolean;
}) {
  const passActive = passOn && Boolean(trip.pass);
  const iAmOrg = me ? orgIds.includes(me.id) : false;
  const balances = useMemo(() => computeBalances(trip), [trip]);
  const transfers = useMemo(() => settleUp(balances), [balances]);
  const [form, setForm] = useState({ description: "", amount: "", paidBy: "", splitAmong: [] as string[] });
  const inAttendees = trip.attendees.filter((a) => a.rsvp === "in");
  const splitPool = inAttendees.length > 0 ? inAttendees : trip.attendees;

  useEffect(() => {
    setForm((f) => ({
      ...f,
      paidBy: f.paidBy || me?.id || "",
      splitAmong: f.splitAmong.length > 0 ? f.splitAmong : splitPool.map((a) => a.id),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.attendees.length, me?.id]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const dollars = parseFloat(form.amount);
    if (Number.isNaN(dollars) || dollars <= 0) return;
    await mutate(
      `/api/trips/${trip.slug}/expenses`,
      "POST",
      {
        actorId: me!.id,
        description: form.description,
        amountCents: Math.round(dollars * 100),
        paidBy: form.paidBy || me!.id,
        splitAmong: form.splitAmong,
        date: trip.startDate,
      },
      "Expense added"
    );
    setForm({ description: "", amount: "", paidBy: me!.id, splitAmong: splitPool.map((a) => a.id) });
  }

  return (
    <section className="mt-5 space-y-5">
      {/* Organizer Pass unlock — organizers only; attendees never see pricing */}
      {passOn && !trip.pass && iAmOrg && me && !passConfirming && (
        <PainMomentPassPrompt trip={trip} actorId={me.id} transfers={transfers} nameOf={nameOf} />
      )}

      {/* Balances */}
      <div className="card p-5">
        <h3 className="font-display text-2xl font-extrabold tracking-tight text-teal-dark">Who&apos;s up, who&apos;s down</h3>
        <p className="text-sm font-medium text-ink-soft">The trip tab, kept honest.</p>
        <ul className="mt-3 space-y-1">
          {trip.attendees.map((a) => {
            const net = balances.get(a.id) ?? 0;
            return (
              <li key={a.id} className="flex items-center gap-3 rounded-[20px] bg-white px-3 py-2.5 ring-1 ring-cream-edge/50">
                <Avatar name={a.name} size="md" />
                <span className="min-w-0 flex-1 truncate font-display text-[15px] font-bold text-ink">
                  {a.name}
                  {me?.id === a.id && <span className="ml-1.5 text-xs font-bold text-ink-soft">(you)</span>}
                </span>
                {net > 0 ? (
                  <span className="shrink-0 rounded-full bg-teal-mist px-3 py-1.5 text-sm font-extrabold text-teal-dark">
                    is owed {formatMoney(net)}
                  </span>
                ) : net < 0 ? (
                  <span className="shrink-0 rounded-full bg-coral-soft px-3 py-1.5 text-sm font-extrabold text-coral-dark">
                    owes {formatMoney(-net)}
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-cream-deep px-3 py-1.5 text-sm font-extrabold text-ink-soft">
                    <CheckIcon className="h-3.5 w-3.5" /> settled
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Settle up */}
      <div>
        <div className="flex items-center gap-2.5 px-1">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber text-teal-deep shadow-amber">
            <CoinsIcon className="h-5 w-5" />
          </span>
          <div>
            <h3 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-teal-dark">Settle up</h3>
            <p className="text-xs font-semibold text-ink-soft">Fewest handshakes possible.</p>
          </div>
        </div>
        {transfers.length === 0 ? (
          <div className="mt-3 overflow-hidden rounded-3xl bg-gradient-to-br from-teal to-teal-light p-5 shadow-teal">
            <p className="font-display text-lg font-bold text-white">All square 🎉</p>
            <p className="mt-0.5 text-sm font-semibold text-teal-mist">
              Nobody owes anybody a cent. Beautiful thing.
            </p>
          </div>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {transfers.map((t, i) => (
              <li key={i} className="card p-4">
                <div className="flex items-center gap-2.5">
                <Avatar name={nameOf(t.fromId)} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-[15px] font-bold leading-tight text-ink">
                    {nameOf(t.fromId)}
                  </span>
                  <span className="block truncate text-xs font-bold text-ink-soft">pays {nameOf(t.toId)}</span>
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-soft text-amber-dark">
                  <ArrowRightIcon className="h-4 w-4" />
                </span>
                <Avatar name={nameOf(t.toId)} size="md" />
                <span className="ml-1 shrink-0 font-display text-2xl font-extrabold tracking-tight text-teal-dark">
                  {formatMoney(t.amountCents)}
                </span>
                </div>
                {(() => {
                  const recipient = trip.attendees.find((a) => a.id === t.toId);
                  const dollars = (t.amountCents / 100).toFixed(2);
                  const hasHandles = Boolean(recipient?.venmo || recipient?.cashapp);
                  if (!hasHandles && !me) return null;
                  const chip =
                    "rounded-full bg-teal-mist px-3.5 py-1.5 text-xs font-extrabold text-teal-dark transition hover:bg-amber-soft hover:text-amber-dark";
                  return (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-dashed border-cream-edge pt-3">
                      {recipient?.venmo && (
                        <a
                          className={chip}
                          href={`https://venmo.com/${recipient.venmo}?txn=pay&amount=${dollars}&note=${encodeURIComponent(`${trip.name} — settle up`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Pay with Venmo
                        </a>
                      )}
                      {recipient?.cashapp && (
                        <a
                          className={chip}
                          href={`https://cash.app/$${recipient.cashapp}/${dollars}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Pay with Cash App
                        </a>
                      )}
                      {!hasHandles && me?.id === t.toId && (
                        <span className="text-xs font-bold text-ink-soft">
                          Add your Venmo or Cash App in the Crew tab so {nameOf(t.fromId).split(" ")[0]} can pay
                          you in one tap.
                        </span>
                      )}
                      {me && (
                        <button
                          className="btn-amber ml-auto shrink-0 px-4 py-2 text-sm"
                          onClick={() =>
                            mutate(
                              `/api/trips/${trip.slug}/payments`,
                              "POST",
                              { actorId: me.id, fromId: t.fromId, toId: t.toId, amountCents: t.amountCents },
                              "Marked as paid ✓"
                            )
                          }
                        >
                          Mark paid
                        </button>
                      )}
                    </div>
                  );
                })()}
              </li>
            ))}
          </ul>
        )}
        {trip.payments.length > 0 && (
          <div className="card mt-3 p-5">
            <h4 className="text-xs font-extrabold uppercase tracking-[0.18em] text-ink-soft">Paid &amp; settled</h4>
            <ul className="mt-2.5 space-y-2">
              {trip.payments.map((p) => (
                <li key={p.id} className="flex items-center gap-2.5 text-sm font-semibold text-ink">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-mist text-teal-dark">
                    <CheckIcon className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    {nameOf(p.fromId)} paid {nameOf(p.toId)}{" "}
                    <b className="text-teal-dark">{formatMoney(p.amountCents)}</b>
                  </span>
                  {me?.isOrganizer && (
                    <button
                      className="shrink-0 text-xs font-bold text-ink-soft underline decoration-amber decoration-2 underline-offset-2"
                      onClick={() =>
                        mutate(`/api/trips/${trip.slug}/payments`, "DELETE", { id: p.id, actorId: me.id }, "Payment undone")
                      }
                    >
                      undo
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Organizer Pass: paid-up board, group fund, organizer controls */}
      {passActive && <SettledBoard trip={trip} />}
      {passActive && <FundCard trip={trip} me={me} orgIds={orgIds} nameOf={nameOf} mutate={mutate} />}
      {passActive && iAmOrg && me && <PassControlsCard trip={trip} me={me} orgIds={orgIds} mutate={mutate} />}

      {/* Receipt snap-split */}
      {me && <ReceiptSplit trip={trip} me={me} splitPool={splitPool} mutate={mutate} />}

      {/* Add expense */}
      {me ? (
        <form onSubmit={submit} className="card p-5">
          <h3 className="font-display text-xl font-extrabold tracking-tight text-teal-dark">Add an expense</h3>
          <div className="mt-3 space-y-3.5">
            <div>
              <label className={labelCls}>What was it for?</label>
              <input required placeholder="Greens fees, group dinner, the big grocery run…" value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
            </div>
            <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
              <div>
                <label className={labelCls}>How much?</label>
                <input required inputMode="decimal" placeholder="$0.00" value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Who covered it?</label>
                <select value={form.paidBy || me.id} onChange={(e) => setForm({ ...form, paidBy: e.target.value })} className={inputCls}>
                  {trip.attendees.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                      {a.id === me.id ? " (you)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className={labelCls}>Split it among</label>
              <div className="flex flex-wrap gap-2">
                {splitPool.map((a) => {
                  const on = form.splitAmong.includes(a.id);
                  return (
                    <button
                      type="button"
                      key={a.id}
                      onClick={() =>
                        setForm({
                          ...form,
                          splitAmong: on
                            ? form.splitAmong.filter((id) => id !== a.id)
                            : [...form.splitAmong, a.id],
                        })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 font-display text-sm font-bold transition ${
                        on
                          ? "bg-teal text-white shadow-teal"
                          : "bg-cream-deep text-ink-soft ring-1 ring-cream-edge hover:ring-amber"
                      }`}
                    >
                      {on && <CheckIcon className="h-3.5 w-3.5" />}
                      {a.name}
                    </button>
                  );
                })}
              </div>
            </div>
            <button type="submit" disabled={form.splitAmong.length === 0}
              className="btn-coral w-full py-3">
              Add expense
            </button>
          </div>
        </form>
      ) : (
        <div className="card">
          <EmptyState
            icon={<CoinsIcon className="h-10 w-10" />}
            title="Keeping score?"
            line="Join the trip to log expenses and settle up without a single spreadsheet."
          />
        </div>
      )}

      {/* Expense history */}
      {trip.expenses.length > 0 && (
        <div className="card p-5">
          <h3 className="font-display text-xl font-extrabold tracking-tight text-teal-dark">The receipts</h3>
          <ul className="mt-2 divide-y divide-cream-edge/70">
            {[...trip.expenses]
              .sort((a, b) => b.createdAt - a.createdAt)
              .map((exp: Expense) => (
                <li key={exp.id} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-display text-[15px] font-bold text-ink">{exp.description}</div>
                      <div className="text-xs font-semibold text-ink-soft">
                        {nameOf(exp.paidBy)} paid · split {exp.splitAmong.length} ways
                      </div>
                      {exp.receipt && (
                        <div className="mt-1 text-xs font-semibold text-ink-soft">
                          {exp.receipt.items.map((it) => it.name).join(" · ")}
                          {exp.receipt.taxCents > 0 && ` · tax ${formatMoney(exp.receipt.taxCents)}`}
                          {exp.receipt.tipCents > 0 && ` · tip ${formatMoney(exp.receipt.tipCents)}`}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-display text-base font-bold text-teal-dark">{formatMoney(exp.amountCents)}</span>
                      {me && (me.isOrganizer || exp.createdBy === me.id) && (
                        <button
                          className="text-xs font-extrabold text-coral-dark underline decoration-coral/50 underline-offset-2"
                          onClick={() =>
                            mutate(`/api/trips/${trip.slug}/expenses`, "DELETE", { id: exp.id, actorId: me.id }, "Expense deleted")
                          }
                        >
                          delete
                        </button>
                      )}
                    </div>
                  </div>
                  {passActive && me && (
                    <PaidChips
                      slug={trip.slug}
                      me={me}
                      orgIds={orgIds}
                      nameOf={nameOf}
                      mutate={mutate}
                      members={exp.splitAmong}
                      marks={exp.payments}
                      makeBody={(kind, attendeeId, method) =>
                        kind === "mark"
                          ? { actorId: me.id, action: "mark-share", expenseId: exp.id, attendeeId, method }
                          : { actorId: me.id, action: "unmark-share", expenseId: exp.id, attendeeId }
                      }
                    />
                  )}
                </li>
              ))}
          </ul>
        </div>
      )}

      {/* Shopping list */}
      <ShoppingSection trip={trip} me={me} nameOf={nameOf} mutate={mutate} />

      {/* To-bring / packing list */}
      <PackingSection trip={trip} me={me} nameOf={nameOf} mutate={mutate} />
    </section>
  );
}

/* ---------------- Organizer Pass ---------------- */

const METHOD_LABELS: Record<SharePaymentMethod, string> = {
  venmo: "Venmo",
  cashapp: "Cash App",
  card: "Card",
  cash: "Cash",
};
const METHOD_LIST = Object.keys(METHOD_LABELS) as SharePaymentMethod[];

/**
 * Chips for marking a set of people's shares paid/unpaid. Used for
 * expense shares and for the group fund. A mark can be made by an
 * organizer or by the person whose share it is — the API enforces
 * the same rule server-side.
 */
function PaidChips({
  slug,
  me,
  orgIds,
  nameOf,
  mutate,
  members,
  marks,
  makeBody,
}: {
  slug: string;
  me: Attendee;
  orgIds: string[];
  nameOf: (id: string) => string;
  mutate: Mutate;
  members: string[];
  marks?: Record<string, SharePayment>;
  makeBody: (
    kind: "mark" | "unmark",
    attendeeId: string,
    method?: SharePaymentMethod
  ) => Record<string, unknown>;
}) {
  const [openFor, setOpenFor] = useState<string | null>(null);
  const iAmOrg = orgIds.includes(me.id);

  async function doMark(kind: "mark" | "unmark", attendeeId: string, method?: SharePaymentMethod) {
    setOpenFor(null);
    await mutate(
      `/api/trips/${slug}/pass`,
      "POST",
      makeBody(kind, attendeeId, method),
      kind === "mark" ? "Marked paid ✓" : "Mark removed"
    );
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {members.map((id) => {
        const mark = marks?.[id];
        const can = iAmOrg || me.id === id;
        const first = nameOf(id).split(" ")[0];
        if (mark) {
          return (
            <span
              key={id}
              className="inline-flex items-center gap-1 rounded-full bg-teal-mist px-2.5 py-1 text-[11px] font-extrabold text-teal-dark"
            >
              <CheckIcon className="h-3 w-3" /> {first} · {METHOD_LABELS[mark.method]}
              {can && (
                <button
                  className="ml-0.5 font-bold underline decoration-teal/40 underline-offset-2"
                  onClick={() => doMark("unmark", id)}
                >
                  undo
                </button>
              )}
            </span>
          );
        }
        return (
          <span key={id} className="inline-flex flex-wrap items-center gap-1">
            <button
              disabled={!can}
              onClick={() => setOpenFor(openFor === id ? null : id)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition ${
                can
                  ? "bg-cream-deep text-ink-soft ring-1 ring-cream-edge hover:ring-amber"
                  : "bg-cream-deep/60 text-ink-soft/70"
              }`}
            >
              {first} — unpaid
            </button>
            {can &&
              openFor === id &&
              METHOD_LIST.map((m) => (
                <button
                  key={m}
                  onClick={() => doMark("mark", id, m)}
                  className="rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-extrabold text-amber-dark transition hover:bg-amber"
                >
                  {METHOD_LABELS[m]}
                </button>
              ))}
          </span>
        );
      })}
    </div>
  );
}

/** "Who's actually paid" — per-person share totals vs. paid marks. */
function SettledBoard({ trip }: { trip: Trip }) {
  const rows = trip.attendees
    .map((a) => {
      let owed = 0;
      let paid = 0;
      for (const exp of trip.expenses) {
        const share = shareCentsFor(exp, a.id);
        if (share > 0) {
          owed += share;
          if (exp.payments?.[a.id]) paid += share;
        }
      }
      return { a, owed, paid, left: owed - paid };
    })
    .filter((r) => r.owed > 0);
  const fundCount = trip.fund ? Object.keys(trip.fundPayments ?? {}).length : 0;
  const fundPool = trip.attendees.filter((x) => x.rsvp === "in");
  const fundTotal = (fundPool.length > 0 ? fundPool : trip.attendees).length;
  if (rows.length === 0 && !trip.fund) return null;
  return (
    <div className="card p-5">
      <h3 className="font-display text-2xl font-extrabold tracking-tight text-teal-dark">Who&apos;s actually paid</h3>
      <p className="text-sm font-medium text-ink-soft">
        Shares marked paid, expense by expense — no more guessing from the group chat.
      </p>
      {rows.length > 0 && (
        <ul className="mt-3 space-y-1">
          {rows.map(({ a, owed, paid, left }) => (
            <li key={a.id} className="flex items-center gap-3 rounded-2xl px-2 py-2">
              <Avatar name={a.name} size="md" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-[15px] font-bold text-ink">{a.name}</span>
                <span className="block text-xs font-semibold text-ink-soft">
                  paid {formatMoney(paid)} of {formatMoney(owed)} in shares
                </span>
              </span>
              {left > 0 ? (
                <span className="shrink-0 rounded-full bg-coral-soft px-3 py-1.5 text-sm font-extrabold text-coral-dark">
                  still owes {formatMoney(left)}
                </span>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-mist px-3 py-1.5 text-sm font-extrabold text-teal-dark">
                  <CheckIcon className="h-3.5 w-3.5" /> all paid
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {trip.fund && (
        <p className="mt-3 border-t border-dashed border-cream-edge pt-3 text-sm font-bold text-teal-dark">
          🏦 {trip.fund.label}: {fundCount} of {fundTotal} chipped in
        </p>
      )}
    </div>
  );
}

/** Group fund card: definition (organizer) + per-person paid marks. */
function FundCard({
  trip,
  me,
  orgIds,
  nameOf,
  mutate,
}: {
  trip: Trip;
  me?: Attendee;
  orgIds: string[];
  nameOf: (id: string) => string;
  mutate: Mutate;
}) {
  const iAmOrg = me ? orgIds.includes(me.id) : false;
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(trip.fund?.label ?? "");
  const [amount, setAmount] = useState(trip.fund ? (trip.fund.perPersonCents / 100).toFixed(2) : "");
  const inPool = trip.attendees.filter((a) => a.rsvp === "in");
  const members = (inPool.length > 0 ? inPool : trip.attendees).map((a) => a.id);

  if (!trip.fund && !iAmOrg) return null;

  async function saveFund(e: React.FormEvent) {
    e.preventDefault();
    const dollars = parseFloat(amount);
    if (!label.trim() || Number.isNaN(dollars) || dollars <= 0) return;
    await mutate(
      `/api/trips/${trip.slug}/pass`,
      "POST",
      { actorId: me!.id, action: "set-fund", label: label.trim(), perPersonCents: Math.round(dollars * 100) },
      "Group fund saved"
    );
    setEditing(false);
  }

  const fundForm = (
    <form onSubmit={saveFund} className="mt-3 space-y-3">
      <div>
        <label className={labelCls}>What&apos;s the fund for?</label>
        <input
          required
          placeholder="House deposit, tee times, boat day…"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className={inputCls}
        />
      </div>
      <div>
        <label className={labelCls}>Per person</label>
        <input
          required
          inputMode="decimal"
          placeholder="$0.00"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className={inputCls}
        />
      </div>
      <div className="flex gap-2">
        <button type="submit" className="btn-teal flex-1 py-2.5">
          {trip.fund ? "Save changes" : "Start the fund"}
        </button>
        {trip.fund && (
          <button type="button" className="btn-ghost px-5" onClick={() => setEditing(false)}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );

  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-2xl font-extrabold tracking-tight text-teal-dark">🏦 Group fund</h3>
          {trip.fund ? (
            <p className="text-sm font-medium text-ink-soft">
              {trip.fund.label} — <b className="text-teal-dark">{formatMoney(trip.fund.perPersonCents)}</b> per person
            </p>
          ) : (
            <p className="text-sm font-medium text-ink-soft">
              One pot for the big shared costs — collect it before the trip, not during.
            </p>
          )}
        </div>
        {trip.fund && iAmOrg && !editing && (
          <span className="flex shrink-0 gap-2 text-xs font-extrabold">
            <button
              className="rounded-full bg-white px-3 py-1.5 text-teal-dark shadow-sm ring-1 ring-cream-edge transition hover:ring-amber"
              onClick={() => {
                setLabel(trip.fund!.label);
                setAmount((trip.fund!.perPersonCents / 100).toFixed(2));
                setEditing(true);
              }}
            >
              edit
            </button>
            <button
              className="rounded-full bg-white px-3 py-1.5 text-coral-dark shadow-sm ring-1 ring-cream-edge transition hover:ring-coral"
              onClick={() =>
                mutate(`/api/trips/${trip.slug}/pass`, "POST", { actorId: me!.id, action: "clear-fund" }, "Fund closed")
              }
            >
              close
            </button>
          </span>
        )}
      </div>
      {trip.fund && me && (
        <PaidChips
          slug={trip.slug}
          me={me}
          orgIds={orgIds}
          nameOf={nameOf}
          mutate={mutate}
          members={members}
          marks={trip.fundPayments}
          makeBody={(kind, attendeeId, method) =>
            kind === "mark"
              ? { actorId: me.id, action: "mark-fund", attendeeId, method }
              : { actorId: me.id, action: "unmark-fund", attendeeId }
          }
        />
      )}
      {iAmOrg && (!trip.fund || editing) && fundForm}
    </div>
  );
}

/** Organizer controls for pass trips: announcement, lock, co-organizers. */
function PassControlsCard({
  trip,
  me,
  orgIds,
  mutate,
}: {
  trip: Trip;
  me: Attendee;
  orgIds: string[];
  mutate: Mutate;
}) {
  const [annText, setAnnText] = useState(trip.announcement?.text ?? "");
  const primaryId = trip.attendees.find((a) => a.isOrganizer)?.id;

  async function toggleCoOrganizer(id: string) {
    const next = orgIds.includes(id) ? orgIds.filter((x) => x !== id) : [...orgIds, id];
    await mutate(
      `/api/trips/${trip.slug}/pass`,
      "POST",
      { actorId: me.id, action: "set-organizers", organizerIds: next },
      "Organizers updated"
    );
  }

  return (
    <div className="card p-5">
      <h3 className="font-display text-2xl font-extrabold tracking-tight text-teal-dark">⭐ Organizer controls</h3>

      <div className="mt-4">
        <label className={labelCls}>Pinned announcement (top of the Plan tab)</label>
        <textarea
          value={annText}
          onChange={(e) => setAnnText(e.target.value)}
          placeholder="Meet at the house at 6 — cars leave at 6:15 sharp."
          rows={2}
          maxLength={280}
          className={inputCls}
        />
        <div className="mt-2 flex gap-2">
          <button
            className="btn-teal flex-1 py-2 text-sm"
            disabled={!annText.trim()}
            onClick={() =>
              mutate(
                `/api/trips/${trip.slug}/pass`,
                "POST",
                { actorId: me.id, action: "set-announcement", text: annText.trim() },
                "Announcement pinned 📣"
              )
            }
          >
            {trip.announcement ? "Update announcement" : "Pin announcement"}
          </button>
          {trip.announcement && (
            <button
              className="btn-ghost px-4 py-2 text-sm"
              onClick={() =>
                mutate(
                  `/api/trips/${trip.slug}/pass`,
                  "POST",
                  { actorId: me.id, action: "clear-announcement" },
                  "Announcement cleared"
                )
              }
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-dashed border-cream-edge pt-4">
        <div>
          <div className="font-display text-[15px] font-bold text-ink">Itinerary lock</div>
          <p className="text-xs font-semibold text-ink-soft">
            {trip.itineraryLocked
              ? "Locked — only organizers can change the plan."
              : "Off — anyone on the crew can add to the plan."}
          </p>
        </div>
        <button
          className={`shrink-0 rounded-full px-4 py-2 text-sm font-extrabold transition ${
            trip.itineraryLocked ? "bg-coral text-white" : "bg-cream-deep text-teal-dark ring-1 ring-cream-edge hover:ring-amber"
          }`}
          onClick={() =>
            mutate(
              `/api/trips/${trip.slug}/pass`,
              "POST",
              { actorId: me.id, action: "set-lock", locked: !trip.itineraryLocked },
              trip.itineraryLocked ? "Itinerary unlocked" : "Itinerary locked 🔒"
            )
          }
        >
          {trip.itineraryLocked ? "Unlock" : "Lock it"}
        </button>
      </div>

      <div className="mt-5 border-t border-dashed border-cream-edge pt-4">
        <div className="font-display text-[15px] font-bold text-ink">Co-organizers</div>
        <p className="text-xs font-semibold text-ink-soft">
          Co-organizers can pin announcements, run the fund and the lock, and mark payments.
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {trip.attendees.map((a) => {
            const isPrimary = a.id === primaryId;
            const on = orgIds.includes(a.id);
            return (
              <button
                key={a.id}
                type="button"
                disabled={isPrimary}
                onClick={() => toggleCoOrganizer(a.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 font-display text-sm font-bold transition ${
                  on
                    ? "bg-teal text-white shadow-teal"
                    : "bg-cream-deep text-ink-soft ring-1 ring-cream-edge hover:ring-amber"
                } ${isPrimary ? "cursor-default opacity-80" : ""}`}
              >
                {on && <CheckIcon className="h-3.5 w-3.5" />}
                {a.name}
                {isPrimary ? " (organizer)" : ""}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}


/* ---------------- Run it back (clone) ---------------- */

/** Default name for a cloned trip: "Moyapalooza — Round 2", then 3, 4… */
function roundName(name: string): string {
  const m = /^(.*) — Round (\d+)$/.exec(name.trim());
  return m ? `${m[1]} — Round ${Number(m[2]) + 1}` : `${name.trim()} — Round 2`;
}

/** Same dates next year — the annual-trip default. */
function plusOneYear(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y + 1, m - 1, d));
  return date.toISOString().slice(0, 10);
}

/**
 * "Run it back" (Dec 15, 2026): organizer-only clone for next time.
 * Crew, destination, schedule template (shifted to the new dates) and
 * lists carry over; flights, money, stays and the Organizer Pass do
 * not — the modal says so plainly before anything is created.
 */
function RunItBackCard({ trip, me }: { trip: Trip; me: Attendee }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", startDate: "", endDate: "" });

  function start() {
    setForm({
      name: roundName(trip.name),
      startDate: plusOneYear(trip.startDate),
      endDate: plusOneYear(trip.endDate),
    });
    setError("");
    setOpen(true);
  }

  async function clone(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return setError("Give the new trip a name.");
    if (form.endDate < form.startDate) return setError("End date must be on or after the start date.");
    setBusy(true);
    setError("");
    try {
      const data = await api(`/api/trips/${trip.slug}/clone`, "POST", {
        actorId: me.id,
        name: form.name.trim(),
        startDate: form.startDate,
        endDate: form.endDate,
      });
      // Land on the new trip already claimed as the organizer.
      localStorage.setItem(`mvp:me:${data.slug}`, data.organizerId);
      const mine: string[] = JSON.parse(localStorage.getItem("mvp:trips") ?? "[]");
      localStorage.setItem("mvp:trips", JSON.stringify([...new Set([...mine, data.slug])]));
      window.location.href = `/t/${data.slug}`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't clone the trip — try again.");
      setBusy(false);
    }
  }

  return (
    <>
      <div className="card mt-3 flex items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <div className="font-display text-[15px] font-bold text-teal-dark">🔁 Run it back</div>
          <div className="text-xs font-semibold text-ink-soft">
            Same crew, same plan — clone this trip for next time in one tap.
          </div>
        </div>
        <button
          className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-extrabold text-teal-dark shadow-sm ring-1 ring-cream-edge transition hover:ring-amber"
          onClick={start}
        >
          clone trip
        </button>
      </div>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Run it back — clone this trip"
          onClick={() => !busy && setOpen(false)}
        >
          <form
            onSubmit={clone}
            className="tab-fade max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-2xl font-extrabold tracking-tight text-teal-deep">
              🔁 Run it back
            </h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className={labelCls}>New trip name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                <div>
                  <label className={labelCls}>Touchdown day</label>
                  <input
                    type="date"
                    required
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Heading home</label>
                  <input
                    type="date"
                    required
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className={inputCls}
                  />
                </div>
              </div>
            </div>
            <div className="mt-4 space-y-2 text-sm font-semibold text-ink">
              <p>
                <span className="font-extrabold text-teal-dark">Carries over:</span> the crew (
                {trip.attendees.length} people, RSVPs reset to “maybe”), {trip.location || "the destination"},
                the schedule shifted to the new dates, and the shopping &amp; packing lists reset
                unchecked.
              </p>
              <p>
                <span className="font-extrabold text-teal-dark">Starts fresh:</span> flights,
                expenses &amp; splits, the stay, announcements — and the Organizer Pass (the new
                trip needs its own).
              </p>
            </div>
            {error && (
              <p className="mt-3 rounded-2xl bg-coral-soft px-4 py-2.5 text-sm font-bold text-coral-dark">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className="btn-teal mt-5 w-full py-3 disabled:opacity-60">
              {busy ? "Cloning your trip…" : "Clone it — new trip, same crew"}
            </button>
            <button
              type="button"
              disabled={busy}
              className="mt-2 w-full py-2 text-sm font-bold text-ink-soft disabled:opacity-60"
              onClick={() => setOpen(false)}
            >
              Not now
            </button>
          </form>
        </div>
      )}
    </>
  );
}

/* ---------------- Pain-moment Organizer Pass prompt ---------------- */

/**
 * Sell the pass at the moment of pain (Dec 15, 2026): once a free trip
 * has real money outstanding, name the largest debtor and the amount —
 * "Stop chasing Dave for $340" — instead of abstract "money tools".
 * Organizer-only (attendees never see pricing). Dismissible; the
 * dismissal is keyed to the exact debtor+amount state, so it stays
 * gone until the money picture actually changes. Before any expense
 * exists there is no pain yet, so the generic unlock card shows.
 */
function PainMomentPassPrompt({
  trip,
  actorId,
  transfers,
  nameOf,
}: {
  trip: Trip;
  actorId: string;
  transfers: { fromId: string; toId: string; amountCents: number }[];
  nameOf: (id: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(true); // until localStorage read
  const largest = transfers.length
    ? [...transfers].sort((a, b) => b.amountCents - a.amountCents)[0]
    : null;
  const stateKey = largest
    ? `${largest.fromId}:${largest.amountCents}`
    : trip.expenses.length > 0
      ? "first-expense"
      : "none";
  const storageKey = `mvp:pass-prompt-dismissed:${trip.slug}`;

  useEffect(() => {
    setDismissed(localStorage.getItem(storageKey) === stateKey);
  }, [storageKey, stateKey]);

  if (trip.expenses.length === 0) return <PassUnlockCard slug={trip.slug} actorId={actorId} />;
  if (dismissed) return null;

  const debtorFirst = largest ? nameOf(largest.fromId).split(" ")[0] : null;
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-deep via-teal to-teal-light p-5 shadow-teal">
      <button
        aria-label="Dismiss"
        className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-sm font-extrabold text-white transition hover:bg-white/25"
        onClick={() => {
          localStorage.setItem(storageKey, stateKey);
          setDismissed(true);
        }}
      >
        ✕
      </button>
      <h3 className="pr-10 font-display text-2xl font-extrabold leading-tight tracking-tight text-white">
        {largest
          ? `Stop chasing ${debtorFirst} for ${formatMoney(largest.amountCents)}`
          : "First split logged — who's actually paid?"}
      </h3>
      <p className="mt-1 text-sm font-semibold text-teal-mist">
        The Organizer Pass tracks who&apos;s paid each split, so settle-up stops being a group-chat
        investigation. $19.99 one-time for this trip — your crew never pays a cent.
      </p>
      <button onClick={() => setOpen(true)} className="btn-amber pass-pulse mt-4 w-full py-3">
        Unlock the Organizer Pass · $19.99
      </button>
      {open && <PassBenefitsModal slug={trip.slug} actorId={actorId} onClose={() => setOpen(false)} />}
    </div>
  );
}

/**
 * The one and only place pricing appears: organizers of a trip without
 * a pass, on the Money tab, while the pass is switched on. Attendees
 * never see this card.
 */
/* Header pill-button: the Organizer Pass unlock, visible on every tab for a
   claimed organizer whose trip has no pass yet. Pulses softly (pass-pulse)
   so it's findable. Tapping it opens the benefits pop-up (PassBenefitsModal);
   checkout happens only from the pop-up's Continue button. Attendees and
   unclaimed viewers never see it — pricing stays organizer-only. */
function PassHeaderButton({ slug, actorId }: { slug: string; actorId: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="pass-pulse inline-flex items-center gap-1.5 rounded-full bg-amber px-2.5 py-1.5 text-teal-deep ring-1 ring-white/30"
      >
        ⭐ Unlock Organizer Pass · $19.99
      </button>
      {open && <PassBenefitsModal slug={slug} actorId={actorId} onClose={() => setOpen(false)} />}
    </>
  );
}

/* Benefits pop-up for the Organizer Pass: what the pass adds, the one-time
   price, and an explicit Continue to checkout (Stripe) or Not now. Shown
   before any payment step so the value lands before the card form does. */
function PassBenefitsModal({
  slug,
  actorId,
  onClose,
}: {
  slug: string;
  actorId: string;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function checkout() {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/trips/${slug}/pass/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        window.location.href = data.url as string;
        return;
      }
      if (res.ok && data.alreadyPurchased) {
        window.location.reload();
        return;
      }
      setMsg((data.message as string) ?? (data.error as string) ?? "Checkout didn't open — try again in a moment.");
    } catch {
      setMsg("Checkout didn't open — try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  const benefits = [
    "See who's actually paid each split — no more chasing Venmo screenshots",
    "Run a group fund for the big shared costs (house, boat, tickets)",
    "Add co-organizers so you're not the only one herding cats",
    "Pin an announcement the whole crew sees first",
    "Lock the itinerary once it's final",
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Organizer Pass benefits"
      onClick={onClose}
    >
      <div
        className="tab-fade w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-display text-2xl font-extrabold tracking-tight text-teal-deep">
            ⭐ Organizer Pass
          </h3>
          <span className="shrink-0 font-display text-xl font-bold text-teal-deep">
            $19.99 <span className="text-xs font-extrabold text-ink-soft">one-time</span>
          </span>
        </div>
        <p className="mt-1 text-sm font-semibold text-ink-soft">
          Your trip works fully without it — the pass stops the chasing:
        </p>
        <ul className="mt-4 space-y-2.5">
          {benefits.map((b) => (
            <li key={b} className="flex gap-2.5 text-sm font-semibold text-ink">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal text-[11px] font-extrabold text-white">
                ✓
              </span>
              <span>{b}</span>
            </li>
          ))}
        </ul>
        <button onClick={checkout} disabled={busy} className="btn-amber mt-5 w-full py-3 disabled:opacity-60">
          {busy ? "Opening secure checkout…" : "Continue to checkout · $19.99"}
        </button>
        {msg && <p className="mt-2.5 text-center text-xs font-bold text-red-700">{msg}</p>}
        <button onClick={onClose} disabled={busy} className="mt-2 w-full py-2 text-sm font-bold text-ink-soft disabled:opacity-60">
          Not now
        </button>
        <p className="mt-1 text-center text-[11px] font-semibold text-ink-soft/80">
          One payment, this trip only. No subscription, no charges for your crew. Secure checkout by Stripe.
        </p>
      </div>
    </div>
  );
}

function PassUnlockCard({ slug, actorId }: { slug: string; actorId: string }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function unlock() {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/trips/${slug}/pass/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        window.location.href = data.url as string;
        return;
      }
      if (res.ok && data.alreadyPurchased) {
        window.location.reload();
        return;
      }
      setMsg((data.message as string) ?? (data.error as string) ?? "Checkout didn't open — try again in a moment.");
    } catch {
      setMsg("Checkout didn't open — try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-teal-deep via-teal to-teal-light p-5 shadow-teal">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-display text-2xl font-extrabold tracking-tight text-white">⭐ Organizer Pass</h3>
        <span className="shrink-0 font-display text-xl font-bold text-amber">
          $19.99 <span className="text-xs font-extrabold text-teal-mist">one-time</span>
        </span>
      </div>
      <p className="mt-1 text-sm font-semibold text-teal-mist">
        Optional — this trip works fully without it. The pass stops the chasing: see who&apos;s
        actually paid each split instead of hunting Venmo screenshots, run a group fund for the
        big shared costs, add co-organizers, pin an announcement, and lock the itinerary.
      </p>
      <button onClick={unlock} disabled={busy} className="btn-amber pass-pulse mt-4 w-full py-3 disabled:opacity-60">
        {busy ? "Opening secure checkout…" : "Unlock the pass for this trip"}
      </button>
      {msg && <p className="mt-2.5 text-center text-xs font-bold text-white/90">{msg}</p>}
      <p className="mt-2 text-center text-[11px] font-semibold text-teal-mist/80">
        One payment, this trip only. No subscription, no charges for your crew.
      </p>
    </div>
  );
}

/* ---------------- Shopping list ---------------- */

function ShoppingSection({
  trip,
  me,
  nameOf,
  mutate,
}: {
  trip: Trip;
  me?: Attendee;
  nameOf: (id: string) => string;
  mutate: Mutate;
}) {
  const [form, setForm] = useState({ name: "", quantity: "" });
  const items = useMemo(() => {
    const list = [...(trip.shopping ?? [])];
    // Still-to-get first, picked-up last; oldest first within each group.
    list.sort((a, b) => Number(a.checked) - Number(b.checked) || a.createdAt - b.createdAt);
    return list;
  }, [trip.shopping]);
  const pickedUp = items.filter((i) => i.checked).length;
  const firstName = (id: string) => nameOf(id).split(" ")[0];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await mutate(
      `/api/trips/${trip.slug}/shopping`,
      "POST",
      { actorId: me!.id, name: form.name, quantity: form.quantity || undefined },
      "Added to the list"
    );
    setForm({ name: "", quantity: "" });
  }

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-xl font-extrabold tracking-tight text-teal-dark">🛒 Shopping list</h3>
        {items.length > 0 && (
          <span className="shrink-0 rounded-full bg-amber-soft px-3 py-1 font-display text-sm font-bold text-amber-dark">
            {pickedUp} of {items.length} picked up
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <div className="mt-3 rounded-2xl border-2 border-dashed border-cream-edge bg-cream/60 px-4 py-3.5 text-sm font-semibold text-ink-soft">
          Nothing on the list yet — add what the house needs.
        </div>
      ) : (
        <ul className="mt-1 divide-y divide-cream-edge/70">
          {items.map((item: ShoppingItem) => {
            const meta: string[] = [];
            if (item.quantity) meta.push(item.quantity);
            if (item.note) meta.push(item.note);
            meta.push(`added by ${firstName(item.createdBy)}`);
            if (item.checked && item.checkedBy) meta.push(`picked up by ${firstName(item.checkedBy)}`);
            return (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <button
                  type="button"
                  disabled={!me}
                  aria-label={item.checked ? "Mark as not picked up" : "Mark as picked up"}
                  onClick={() =>
                    mutate(
                      `/api/trips/${trip.slug}/shopping`,
                      "PATCH",
                      { id: item.id, actorId: me!.id, checked: !item.checked },
                      item.checked ? "Back on the list" : "Picked up ✓"
                    )
                  }
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-2 transition ${
                    item.checked
                      ? "bg-teal text-white ring-teal"
                      : "bg-white ring-cream-edge hover:ring-amber disabled:hover:ring-cream-edge"
                  }`}
                >
                  {item.checked && <CheckIcon className="h-4 w-4" />}
                </button>
                <div className="min-w-0 flex-1">
                  <div
                    className={`truncate font-display text-[15px] font-bold ${
                      item.checked ? "text-ink-soft line-through" : "text-ink"
                    }`}
                  >
                    {item.name}
                  </div>
                  <div className="truncate text-xs font-semibold text-ink-soft">{meta.join(" · ")}</div>
                </div>
                {me && (me.isOrganizer || item.createdBy === me.id) && (
                  <button
                    className="shrink-0 text-xs font-extrabold text-coral-dark underline decoration-coral/50 underline-offset-2"
                    onClick={() =>
                      mutate(`/api/trips/${trip.slug}/shopping`, "DELETE", { id: item.id, actorId: me.id }, "Item deleted")
                    }
                  >
                    delete
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {me ? (
        <form onSubmit={submit} className="mt-4 flex gap-2">
          <label className="sr-only" htmlFor="shop-name">Item</label>
          <input
            id="shop-name"
            required
            placeholder="Coffee, sunscreen, burgers…"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={`${inputCls} min-w-0 flex-1`}
          />
          <label className="sr-only" htmlFor="shop-qty">Quantity (optional)</label>
          <input
            id="shop-qty"
            placeholder="2 cases"
            value={form.quantity}
            onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            className={`${inputCls} w-24 shrink-0`}
          />
          <button type="submit" className="btn-teal shrink-0 px-5">Add</button>
        </form>
      ) : (
        <p className="mt-3 text-sm font-semibold text-ink-soft">Join the trip to add to the list.</p>
      )}
    </div>
  );
}

/* ---------------- Weather strip ---------------- */

const WMO_EMOJI: Record<number, string> = {
  0: "☀️", 1: "🌤️", 2: "🌤️", 3: "☁️", 45: "🌫️", 48: "🌫️",
  51: "🌦️", 53: "🌦️", 55: "🌦️", 56: "🌧️", 57: "🌧️",
  61: "🌧️", 63: "🌧️", 65: "🌧️", 66: "🌧️", 67: "🌧️",
  71: "❄️", 73: "❄️", 75: "❄️", 77: "❄️", 85: "❄️", 86: "❄️",
  80: "🌦️", 81: "🌦️", 82: "🌦️", 95: "⛈️", 96: "⛈️", 99: "⛈️",
};

interface WeatherDay {
  date: string;
  code: number;
  hi: number;
  lo: number;
  precip: number | null;
}

function WeatherStrip({ slug }: { slug: string }) {
  const [data, setData] = useState<{
    status: string;
    place?: string;
    days?: WeatherDay[];
    daysUntil?: number;
  } | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/trips/${slug}/weather`)
      .then((r) => r.json())
      .then((d) => live && setData(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [slug]);

  if (!data) return null;
  if (data.status === "too_far") {
    return (
      <p className="mt-4 px-2 text-center text-xs font-bold text-ink-soft">
        🌤️ The forecast for this trip lands about two weeks out — check back as it gets closer.
      </p>
    );
  }
  if (data.status !== "ok" || !data.days?.length) return null;

  return (
    <div className="card mt-5 p-5">
      <div className="flex items-baseline justify-between gap-2 px-1">
        <h3 className="font-display text-lg font-extrabold tracking-tight text-teal-dark">Trip forecast</h3>
        {data.place && <span className="truncate text-xs font-bold text-ink-soft">{data.place}</span>}
      </div>
      <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1">
        {data.days.map((d) => (
          <div
            key={d.date}
            className="flex w-[72px] shrink-0 flex-col items-center rounded-3xl bg-white px-2 py-3 shadow-sm ring-1 ring-cream-edge/60"
          >
            <span className="text-[11px] font-extrabold uppercase tracking-wide text-ink-soft">
              {formatDate(d.date).split(",")[0]}
            </span>
            <span className="my-1 text-2xl leading-none">{WMO_EMOJI[d.code] ?? "🌡️"}</span>
            <span className="font-display text-sm font-bold text-ink">
              {d.hi}° <span className="font-bold text-ink-soft">{d.lo}°</span>
            </span>
            {d.precip !== null && d.precip >= 30 && (
              <span className="mt-0.5 text-[11px] font-extrabold text-teal-dark">💧 {d.precip}%</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Trip map ---------------- */

interface MapPoint {
  label: string;
  sub?: string;
  lat: number;
  lon: number;
  kind: "event" | "plan" | "stay";
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** One map of the whole trip: event venues (coral) + plan spots (teal).
 *  Renders nothing until there is at least one mappable point. */
function MapSection({ trip }: { trip: Trip }) {
  const [data, setData] = useState<{ center: { lat: number; lon: number } | null; points: MapPoint[] } | null>(null);
  const mapEl = useRef<HTMLDivElement>(null);
  const mapObj = useRef<{ remove: () => void } | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/trips/${trip.slug}/map`)
      .then((r) => r.json())
      .then((d) => {
        if (live && d && Array.isArray(d.points)) setData(d);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [trip.slug]);

  useEffect(() => {
    if (!data || data.points.length === 0 || !mapEl.current || mapObj.current) return;
    let cancelled = false;
    (async () => {
      // Leaflet's stylesheet loads on demand with the library (it used to
      // be a top-level import, which put ~10 kB of map-only CSS in the
      // trip page's initial bundle for every visitor).
      await import("leaflet/dist/leaflet.css");
      const L = (await import("leaflet")).default;
      if (cancelled || !mapEl.current) return;
      const map = L.map(mapEl.current, { scrollWheelZoom: false });
      mapObj.current = map;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);
      const bounds: [number, number][] = [];
      for (const p of data.points) {
        const color = p.kind === "event" ? "#E8503F" : p.kind === "stay" ? "#E8A33D" : "#0B5563";
        const marker = L.circleMarker([p.lat, p.lon], {
          radius: 9,
          color: "#ffffff",
          weight: 2.5,
          fillColor: color,
          fillOpacity: 0.95,
        }).addTo(map);
        const gmaps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.label)}`;
        marker.bindPopup(
          `<div style="font-family:inherit;min-width:150px"><strong>${escapeHtml(p.label)}</strong>` +
            (p.sub ? `<br/><span style="color:#666">${escapeHtml(p.sub)}</span>` : "") +
            `<br/><a href="${gmaps}" target="_blank" rel="noopener noreferrer" style="font-weight:700">Open in Google Maps →</a></div>`
        );
        bounds.push([p.lat, p.lon]);
      }
      if (bounds.length > 1) map.fitBounds(bounds, { padding: [28, 28] });
      else if (bounds.length === 1) map.setView(bounds[0], 13);
      else if (data.center) map.setView([data.center.lat, data.center.lon], 12);
    })();
    return () => {
      cancelled = true;
    };
  }, [data, trip.location]);

  useEffect(
    () => () => {
      mapObj.current?.remove();
      mapObj.current = null;
    },
    []
  );

  if (!data) return null;
  if (data.points.length === 0) return null;

  const planCount = data.points.filter((p) => p.kind === "plan").length;
  const venueCount = data.points.filter((p) => p.kind === "event").length;
  const stayCount = data.points.filter((p) => p.kind === "stay").length;

  return (
    <div className="mt-7">
      <div className="flex items-center gap-2.5 px-1">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-teal text-white shadow-teal">
          <PinIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-teal-dark">Trip map</h3>
          <p className="text-xs font-semibold text-ink-soft">
            {[
              venueCount > 0 ? `${venueCount} event venue${venueCount === 1 ? "" : "s"}` : null,
              planCount > 0 ? `${planCount} plan spot${planCount === 1 ? "" : "s"}` : null,
              stayCount > 0 ? "home base" : null,
            ]
              .filter(Boolean)
              .join(" · ")}
            {" — tap a pin for directions"}
          </p>
        </div>
      </div>
      <div className="card mt-3 overflow-hidden p-2">
        <div ref={mapEl} className="z-0 h-[320px] w-full rounded-[20px]" />
        <div className="flex items-center gap-4 px-3 py-2 text-[11px] font-bold text-ink-soft">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-coral-dark ring-2 ring-white" /> Event venues
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-deep ring-2 ring-white" /> Plan spots
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber ring-2 ring-white" /> Home base
          </span>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Events strip ---------------- */

interface TripEvent {
  id: string;
  name: string;
  date: string;
  time?: string;
  venue?: string;
  lat?: number;
  lon?: number;
  url: string;
  image?: string;
  category?: string;
}

function EventsStrip({ trip, me, mutate }: { trip: Trip; me?: Attendee; mutate: Mutate }) {
  const [events, setEvents] = useState<TripEvent[] | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());

  useEffect(() => {
    let live = true;
    fetch(`/api/trips/${trip.slug}/events`)
      .then((r) => r.json())
      .then((d) => {
        if (live && d.enabled && Array.isArray(d.events)) setEvents(d.events);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [trip.slug]);

  if (!events || events.length === 0) return null;

  return (
    <div className="mb-5">
      <div className="flex items-center gap-2.5 px-1">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-coral text-lg text-white shadow-coral">🎟️</span>
        <div>
          <h3 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-teal-dark">Happening while you&apos;re there</h3>
          <p className="text-xs font-semibold text-ink-soft">Events at the destination on your dates.</p>
        </div>
      </div>
      <div className="mt-3 space-y-2.5">
        {events.slice(0, 8).map((ev) => (
          <article key={ev.id} className="card flex items-center gap-3 p-4">
            {ev.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={ev.image} alt="" loading="lazy" className="h-14 w-20 shrink-0 rounded-2xl object-cover" />
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-[15px] font-bold leading-tight text-ink">{ev.name}</div>
              <div className="mt-0.5 truncate text-xs font-bold text-ink-soft">
                {formatDate(ev.date)}
                {ev.time ? ` · ${formatTime(ev.time)}` : ""}
                {ev.venue ? ` · ${ev.venue}` : ""}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <a
                  href={ev.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-extrabold text-amber-dark ring-1 ring-amber/40 transition hover:ring-amber"
                >
                  Tickets ↗
                </a>
                {me &&
                  (added.has(ev.id) ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-mist px-2.5 py-1 text-[11px] font-extrabold text-teal-dark">
                      <CheckIcon className="h-3 w-3" /> In the plan
                    </span>
                  ) : (
                    <button
                      className="rounded-full bg-white px-2.5 py-1 text-[11px] font-extrabold text-teal-dark shadow-sm ring-1 ring-cream-edge transition hover:ring-amber"
                      onClick={async () => {
                        await mutate(
                          `/api/trips/${trip.slug}/schedule`,
                          "POST",
                          {
                            actorId: me.id,
                            title: ev.name,
                            date: ev.date,
                            time: ev.time ?? "",
                            location: ev.venue ?? "",
                            notes: `Tickets: ${ev.url}`,
                          },
                          "Added to the plan"
                        );
                        setAdded((s) => new Set(s).add(ev.id));
                      }}
                    >
                      + Add to plan
                    </button>
                  ))}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Activities strip (Viator affiliate) ---------------- */

interface TripActivity {
  id: string;
  title: string;
  blurb: string;
  meta: string;
  priceNote?: string;
  emoji: string;
  url: string;
  seasonal?: boolean;
  seasonNote?: string;
}

interface ActivitiesData {
  city: string;
  browseUrl: string;
  fallback?: boolean;
  windowLabel?: string;
  activities: TripActivity[];
}

/** Fire-and-forget aggregate measurement (counts only, no personal data). */
function trackActivity(activityId: string, event: "click" | "add") {
  fetch("/api/activity-stats", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ activityId, event }),
    keepalive: true,
  }).catch(() => {});
}

function ActivitiesStrip({ trip, me, mutate }: { trip: Trip; me?: Attendee; mutate: Mutate }) {
  const [data, setData] = useState<ActivitiesData | null>(null);
  const [sessionAdded, setSessionAdded] = useState<Set<string>>(new Set());

  useEffect(() => {
    let live = true;
    fetch(`/api/trips/${trip.slug}/activities`)
      .then((r) => r.json())
      .then((d) => {
        if (!live || !d.enabled) return;
        // Curated catalog: show when it has activities. Fallback: show
        // the browse card even with an empty activity list.
        if (d.fallback || (Array.isArray(d.activities) && d.activities.length > 0)) setData(d);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [trip.slug]);

  // "Added" is derived from the real schedule — an activity is in the
  // plan when a schedule item carries its booking link (the url field,
  // or the legacy notes format) — so the state survives reloads, is
  // shared across the crew, and clears when the item is removed.
  const addedIds = useMemo(() => {
    const ids = new Set<string>(sessionAdded);
    if (data) {
      for (const a of data.activities) {
        if (trip.schedule.some((s) => s.url === a.url || (s.notes ? s.notes.includes(a.url) : false))) {
          ids.add(a.id);
        }
      }
    }
    return ids;
  }, [data, trip.schedule, sessionAdded]);

  if (!data) return null;

  const disclosure = "Booking through these links may earn MyVacaPlanner a commission, at no extra cost to you.";
  const browseStatId = `browse:${data.city.toLowerCase().replace(/\s+/g, "-")}`;

  return (
    <div className="mb-5">
      <div className="flex items-center gap-2.5 px-1">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-teal text-lg text-white shadow-teal">🧭</span>
        <div>
          <h3 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-teal-dark">Things to do in {data.city}</h3>
          <p className="text-xs font-semibold text-ink-soft">
            {data.windowLabel ? `For your dates: ${data.windowLabel} · ` : ""}
            {data.fallback
              ? "Bookable tours & activities at your destination."
              : "Bookable tours & activities, hand-picked for this trip."}
          </p>
        </div>
      </div>
      {data.fallback ? (
        <div className="mt-3">
          <article className="card flex items-center gap-3 p-4">
            <span className="flex h-14 w-20 shrink-0 items-center justify-center rounded-2xl bg-teal-mist text-3xl">🧭</span>
            <div className="min-w-0 flex-1">
              <div className="font-display text-[15px] font-bold leading-tight text-ink">
                Browse everything to do in {data.city}
              </div>
              <p className="mt-0.5 text-xs font-semibold leading-snug text-ink-soft">
                We haven&apos;t hand-picked picks for {data.city} yet — the full Viator catalog for your destination is one tap away.
              </p>
              <div className="mt-1.5">
                <a
                  href={data.browseUrl}
                  target="_blank"
                  rel="sponsored noopener noreferrer"
                  onClick={() => trackActivity(browseStatId, "click")}
                  className="rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-extrabold text-amber-dark ring-1 ring-amber/40 transition hover:ring-amber"
                >
                  Browse activities in {data.city} ↗
                </a>
              </div>
            </div>
          </article>
          <p className="mt-2.5 px-1 text-[11px] font-semibold text-ink-soft">{disclosure}</p>
        </div>
      ) : (
        <>
          <div className="mt-3 space-y-2.5">
            {data.activities.map((a) => (
              <article key={a.id} className="card flex items-center gap-3 p-4">
                <span className="flex h-14 w-20 shrink-0 items-center justify-center rounded-2xl bg-teal-mist text-3xl">{a.emoji}</span>
                <div className="min-w-0 flex-1">
                  {a.seasonal && (
                    <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-amber px-2 py-0.5 text-[11px] font-extrabold text-teal-deep">
                      ✨ {a.seasonNote ?? "Great for your dates"}
                    </span>
                  )}
                  <div className="font-display text-[15px] font-bold leading-tight text-ink">{a.title}</div>
                  <p className="mt-0.5 text-xs font-semibold leading-snug text-ink-soft">{a.blurb}</p>
                  <div className="mt-0.5 truncate text-xs font-bold text-ink-soft">
                    {a.meta}
                    {a.priceNote ? ` · ${a.priceNote}` : ""}
                    {a.seasonal ? " · Great for your dates" : ""}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <a
                      href={a.url}
                      target="_blank"
                      rel="sponsored noopener noreferrer"
                      onClick={() => trackActivity(a.id, "click")}
                      className="rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-extrabold text-amber-dark ring-1 ring-amber/40 transition hover:ring-amber"
                    >
                      Book on Viator ↗
                    </a>
                    {me &&
                      (addedIds.has(a.id) ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-mist px-2.5 py-1 text-[11px] font-extrabold text-teal-dark">
                          <CheckIcon className="h-3 w-3" /> In the plan
                        </span>
                      ) : (
                        <button
                          className="rounded-full bg-white px-2.5 py-1 text-[11px] font-extrabold text-teal-dark shadow-sm ring-1 ring-cream-edge transition hover:ring-amber"
                          onClick={async () => {
                            try {
                              await mutate(
                                `/api/trips/${trip.slug}/schedule`,
                                "POST",
                                {
                                  actorId: me.id,
                                  title: a.title,
                                  date: trip.startDate,
                                  time: "",
                                  location: data.city,
                                  notes: `${a.meta}${a.priceNote ? ` · ${a.priceNote}` : ""}`,
                                  url: a.url,
                                },
                                "Added to the plan"
                              );
                              setSessionAdded((s) => new Set(s).add(a.id));
                              trackActivity(a.id, "add");
                            } catch {
                              /* mutate already flashed the error */
                            }
                          }}
                        >
                          + Add to plan
                        </button>
                      ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
          <p className="mt-2.5 px-1 text-[11px] font-semibold text-ink-soft">
            <a
              href={data.browseUrl}
              target="_blank"
              rel="sponsored noopener noreferrer"
              onClick={() => trackActivity(browseStatId, "click")}
              className="font-extrabold text-teal-dark underline decoration-amber decoration-2 underline-offset-2"
            >
              Browse everything to do in {data.city} on Viator ↗
            </a>{" "}
            · {disclosure}
          </p>
        </>
      )}
    </div>
  );
}

/* ---------------- Polls ---------------- */

function PollsSection({
  trip,
  me,
  nameOf,
  mutate,
}: {
  trip: Trip;
  me?: Attendee;
  nameOf: (id: string) => string;
  mutate: Mutate;
}) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const polls = trip.polls ?? [];

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const opts = options.map((o) => o.trim()).filter(Boolean);
    if (!question.trim() || opts.length < 2) return;
    await mutate(
      `/api/trips/${trip.slug}/polls`,
      "POST",
      { actorId: me!.id, question: question.trim(), options: opts },
      "Poll posted"
    );
    setQuestion("");
    setOptions(["", ""]);
  }

  return (
    <div className="mb-5">
      <div className="flex items-center gap-2.5 px-1">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-teal text-lg text-white shadow-teal">🗳️</span>
        <div>
          <h3 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-teal-dark">Crew decisions</h3>
          <p className="text-xs font-semibold text-ink-soft">Put it to a vote instead of a 200-message thread.</p>
        </div>
      </div>

      <div className="mt-3 space-y-3">
        {polls.map((poll: Poll) => {
          const total = poll.options.reduce((n, o) => n + o.votes.length, 0);
          const myVote = me ? poll.options.find((o) => o.votes.includes(me.id))?.id : undefined;
          const canManage = me && (me.isOrganizer || poll.createdBy === me.id);
          return (
            <article key={poll.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <h4 className="min-w-0 font-display text-[16px] font-bold leading-snug text-ink">{poll.question}</h4>
                {poll.closed && (
                  <span className="shrink-0 rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-600">
                    closed
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs font-semibold text-ink-soft">
                Asked by {nameOf(poll.createdBy).split(" ")[0]} · {total} vote{total === 1 ? "" : "s"}
                {myVote && !poll.closed ? " · tap your pick again to take it back" : ""}
              </p>
              <div className="mt-3 space-y-2">
                {poll.options.map((opt) => {
                  const pct = total > 0 ? Math.round((opt.votes.length / total) * 100) : 0;
                  const mine = myVote === opt.id;
                  return (
                    <button
                      key={opt.id}
                      disabled={!me || poll.closed}
                      onClick={() =>
                        mutate(
                          `/api/trips/${trip.slug}/polls`,
                          "PATCH",
                          { id: poll.id, actorId: me!.id, optionId: opt.id },
                          mine ? "Vote removed" : "Vote counted 🗳️"
                        )
                      }
                      className={`relative block w-full overflow-hidden rounded-[20px] px-4 py-3 text-left ring-2 transition ${
                        mine
                          ? "bg-teal-mist/60 ring-teal"
                          : "bg-cream-deep/50 ring-cream-edge/60 hover:ring-amber disabled:hover:ring-cream-edge/60"
                      }`}
                    >
                      <span
                        className={`absolute inset-y-0 left-0 ${mine ? "bg-teal/25" : "bg-teal/10"}`}
                        style={{ width: `${pct}%` }}
                      />
                      <span className="relative flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5 font-display text-sm font-bold text-ink">
                          <span className="truncate">{opt.text}</span>
                          {mine && <CheckIcon className="h-4 w-4 shrink-0 text-teal-dark" />}
                        </span>
                        <span className="shrink-0 text-xs font-extrabold text-ink-soft">
                          {opt.votes.length} · {pct}%
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {canManage && (
                <div className="mt-3 flex gap-3 text-[11px] font-extrabold">
                  <button
                    className="text-teal-dark underline decoration-amber decoration-2 underline-offset-2"
                    onClick={() =>
                      mutate(
                        `/api/trips/${trip.slug}/polls`,
                        "PATCH",
                        { id: poll.id, actorId: me!.id, closed: !poll.closed },
                        poll.closed ? "Poll reopened" : "Poll closed"
                      )
                    }
                  >
                    {poll.closed ? "reopen" : "close poll"}
                  </button>
                  <button
                    className="text-coral-dark underline decoration-coral/50 underline-offset-2"
                    onClick={() =>
                      mutate(`/api/trips/${trip.slug}/polls`, "DELETE", { id: poll.id, actorId: me!.id }, "Poll deleted")
                    }
                  >
                    delete
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {me ? (
        <form onSubmit={create} className="card mt-3 p-4">
          <label className={labelCls} htmlFor="poll-q">Ask the crew something</label>
          <input
            id="poll-q"
            placeholder="Beach day or golf on Saturday?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className={inputCls}
          />
          <div className="mt-2.5 space-y-2">
            {options.map((opt, i) => (
              <input
                key={i}
                placeholder={`Option ${i + 1}`}
                value={opt}
                onChange={(e) => setOptions(options.map((o, j) => (j === i ? e.target.value : o)))}
                className={inputCls}
              />
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <button type="submit" className="btn-teal flex-1 py-2.5" disabled={!question.trim() || options.filter((o) => o.trim()).length < 2}>
              Post poll
            </button>
            {options.length < 6 && (
              <button type="button" className="btn-ghost px-4" onClick={() => setOptions([...options, ""])}>
                + option
              </button>
            )}
          </div>
        </form>
      ) : (
        polls.length === 0 && (
          <p className="mt-3 px-2 text-sm font-semibold text-ink-soft">Join the trip to post the first poll.</p>
        )
      )}
    </div>
  );
}

/* ---------------- Packing / to-bring list ---------------- */

function PackingSection({
  trip,
  me,
  nameOf,
  mutate,
}: {
  trip: Trip;
  me?: Attendee;
  nameOf: (id: string) => string;
  mutate: Mutate;
}) {
  const [form, setForm] = useState({ name: "", quantity: "", mine: true });
  const items = useMemo(() => {
    const list = [...(trip.packing ?? [])];
    list.sort((a, b) => Number(a.checked) - Number(b.checked) || a.createdAt - b.createdAt);
    return list;
  }, [trip.packing]);
  const packed = items.filter((i) => i.checked).length;
  const firstName = (id: string) => nameOf(id).split(" ")[0];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await mutate(
      `/api/trips/${trip.slug}/packing`,
      "POST",
      {
        actorId: me!.id,
        name: form.name,
        quantity: form.quantity || undefined,
        assignedTo: form.mine ? me!.id : undefined,
      },
      "Added to the to-bring list"
    );
    setForm({ name: "", quantity: "", mine: true });
  }

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-xl font-extrabold tracking-tight text-teal-dark">🎒 To bring</h3>
        {items.length > 0 && (
          <span className="shrink-0 rounded-full bg-amber-soft px-3 py-1 font-display text-sm font-bold text-amber-dark">
            {packed} of {items.length} packed
          </span>
        )}
      </div>
      <p className="mt-0.5 text-sm font-medium text-ink-soft">Who&apos;s bringing what, so three people don&apos;t pack the same cooler.</p>

      {items.length === 0 ? (
        <div className="mt-3 rounded-2xl border-2 border-dashed border-cream-edge bg-cream/60 px-4 py-3.5 text-sm font-semibold text-ink-soft">
          Nothing here yet — add the stuff the group needs someone to bring.
        </div>
      ) : (
        <ul className="mt-1 divide-y divide-cream-edge/70">
          {items.map((item: PackingItem) => {
            const meta: string[] = [];
            if (item.quantity) meta.push(item.quantity);
            if (item.note) meta.push(item.note);
            meta.push(`added by ${firstName(item.createdBy)}`);
            if (item.checked && item.checkedBy) meta.push(`packed by ${firstName(item.checkedBy)}`);
            const claimedByMe = me && item.assignedTo === me.id;
            return (
              <li key={item.id} className="py-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={!me}
                    aria-label={item.checked ? "Mark as not packed" : "Mark as packed"}
                    onClick={() =>
                      mutate(
                        `/api/trips/${trip.slug}/packing`,
                        "PATCH",
                        { id: item.id, actorId: me!.id, checked: !item.checked },
                        item.checked ? "Back on the list" : "Packed ✓"
                      )
                    }
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-2 transition ${
                      item.checked
                        ? "bg-teal text-white ring-teal"
                        : "bg-white ring-cream-edge hover:ring-amber disabled:hover:ring-cream-edge"
                    }`}
                  >
                    {item.checked && <CheckIcon className="h-4 w-4" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`truncate font-display text-[15px] font-bold ${
                        item.checked ? "text-ink-soft line-through" : "text-ink"
                      }`}
                    >
                      {item.name}
                    </div>
                    <div className="truncate text-xs font-semibold text-ink-soft">{meta.join(" · ")}</div>
                  </div>
                  {me && (me.isOrganizer || item.createdBy === me.id) && (
                    <button
                      className="shrink-0 text-xs font-extrabold text-coral-dark underline decoration-coral/50 underline-offset-2"
                      onClick={() =>
                        mutate(`/api/trips/${trip.slug}/packing`, "DELETE", { id: item.id, actorId: me.id }, "Item deleted")
                      }
                    >
                      delete
                    </button>
                  )}
                </div>
                <div className="ml-9 mt-1.5">
                  {item.assignedTo ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-dark">
                      <Avatar name={nameOf(item.assignedTo)} size="sm" />
                      {claimedByMe ? "You're bringing this" : `${firstName(item.assignedTo)} is bringing this`}
                      {claimedByMe && (
                        <button
                          className="font-extrabold text-ink-soft underline decoration-amber decoration-2 underline-offset-2"
                          onClick={() =>
                            mutate(
                              `/api/trips/${trip.slug}/packing`,
                              "PATCH",
                              { id: item.id, actorId: me.id, assignedTo: null },
                              "Released"
                            )
                          }
                        >
                          release
                        </button>
                      )}
                    </span>
                  ) : me ? (
                    <button
                      className="rounded-full bg-cream-deep px-3 py-1 text-xs font-extrabold text-teal-dark ring-1 ring-cream-edge transition hover:ring-amber"
                      onClick={() =>
                        mutate(
                          `/api/trips/${trip.slug}/packing`,
                          "PATCH",
                          { id: item.id, actorId: me.id, assignedTo: me.id },
                          "You've got it 🎒"
                        )
                      }
                    >
                      I&apos;ll bring it
                    </button>
                  ) : (
                    <span className="text-xs font-bold text-ink-soft">Unclaimed</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {me ? (
        <form onSubmit={submit} className="mt-4">
          <div className="flex gap-2">
            <label className="sr-only" htmlFor="pack-name">Item</label>
            <input
              id="pack-name"
              required
              placeholder="Cooler, speaker, cards…"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={`${inputCls} min-w-0 flex-1`}
            />
            <label className="sr-only" htmlFor="pack-qty">Quantity (optional)</label>
            <input
              id="pack-qty"
              placeholder="Qty"
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              className={`${inputCls} w-20 shrink-0`}
            />
            <button type="submit" className="btn-teal shrink-0 px-5">Add</button>
          </div>
          <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-sm font-bold text-ink-soft">
            <input
              type="checkbox"
              checked={form.mine}
              onChange={(e) => setForm({ ...form, mine: e.target.checked })}
              className="h-4 w-4 accent-[#0E7490]"
            />
            I&apos;ll bring it myself
          </label>
        </form>
      ) : (
        <p className="mt-3 text-sm font-semibold text-ink-soft">Join the trip to claim something to bring.</p>
      )}
    </div>
  );
}
