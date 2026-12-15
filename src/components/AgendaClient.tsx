"use client";

/**
 * Printable trip agenda (owner-approved Dec 14, 2026): a sleek,
 * paper-first rendering of the trip — cover header, stay, flight
 * arrivals, crew, and a day-by-day itinerary timeline — that the
 * organizer can print or save as a PDF from the browser (no PDF
 * library; the print stylesheet does the work, so the export always
 * matches the live trip).
 *
 * Privacy: data comes from the same GET /api/trips/<slug> payload as
 * the trip page, which already strips the door code + Wi-Fi password
 * for anyone who isn't a verified viewer on the trip (B3, Dec 8).
 * On top of that, secrets are excluded from the agenda by default
 * even when present in the payload — a PDF gets forwarded — and only
 * an organizer sees the toggle to include them. They are never
 * rendered into the page unless that toggle is on.
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Trip } from "@/lib/types";
import { categoryIcon } from "@/lib/schedule-presets";
import {
  computeBalances,
  dateRange,
  formatDate,
  formatMoney,
  formatTime,
  organizerIds,
  settleUp,
} from "@/lib/logic";

const RSVP_LABEL: Record<string, string> = { in: "In", maybe: "Maybe", out: "Out" };

export default function AgendaClient({ slug }: { slug: string }) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [meId, setMeId] = useState<string | null>(null);
  const [includeSecrets, setIncludeSecrets] = useState(false);

  useEffect(() => {
    fetch(`/api/trips/${slug}`)
      .then(async (r) => {
        if (!r.ok) throw new Error("not found");
        return r.json();
      })
      .then((d) => setTrip(d.trip))
      .catch(() => setNotFound(true));
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setSessionEmail(d?.email ?? null))
      .catch(() => {});
    setMeId(localStorage.getItem(`mvp:me:${slug}`));
  }, [slug]);

  // The browser uses the document title as the saved-PDF filename.
  useEffect(() => {
    if (trip) document.title = `${trip.name} — agenda`;
  }, [trip]);

  const isOrganizer = useMemo(() => {
    if (!trip) return false;
    const ids = organizerIds(trip);
    if (meId && ids.includes(meId)) return true;
    if (!sessionEmail) return false;
    return trip.attendees.some(
      (a) =>
        ids.includes(a.id) &&
        a.email &&
        a.email.toLowerCase() === sessionEmail.toLowerCase(),
    );
  }, [trip, meId, sessionEmail]);

  if (notFound) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-extrabold text-ink">Trip not found</h1>
        <p className="mt-2 text-sm text-ink-soft">
          This agenda link doesn&rsquo;t match a trip. Check the link and try again.
        </p>
      </main>
    );
  }
  if (!trip) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center text-sm font-semibold text-ink-soft">
        Loading agenda…
      </main>
    );
  }

  const lodging = trip.lodging;
  // Secrets exist in the payload only for a verified viewer on the trip
  // (the API strips them otherwise). The toggle is organizer-only.
  const hasSecrets = Boolean(lodging?.accessCode || lodging?.wifiPassword);
  const showSecrets = includeSecrets && isOrganizer && hasSecrets;

  // Every trip day, plus any schedule dates outside the trip window.
  const days = Array.from(
    new Set([...dateRange(trip.startDate, trip.endDate), ...trip.schedule.map((s) => s.date)]),
  ).sort();
  const itemsByDay = new Map<string, typeof trip.schedule>();
  for (const item of trip.schedule) {
    const list = itemsByDay.get(item.date) ?? [];
    list.push(item);
    itemsByDay.set(item.date, list);
  }
  for (const list of itemsByDay.values()) {
    list.sort((a, b) => (a.time ?? "99:99").localeCompare(b.time ?? "99:99"));
  }

  const nameOf = (id: string) => trip.attendees.find((a) => a.id === id)?.name ?? "Someone";
  const flights = [...trip.flights].sort(
    (a, b) => a.date.localeCompare(b.date) || a.arriveTime.localeCompare(b.arriveTime),
  );
  const crew = [...trip.attendees].sort((a, b) => {
    const order = { in: 0, maybe: 1, out: 2 } as const;
    return order[a.rsvp] - order[b.rsvp] || a.name.localeCompare(b.name);
  });
  const inCount = trip.attendees.filter((a) => a.rsvp === "in").length;

  // All-details sections (Dec 15, 2026): every saved trip field renders
  // compactly, only when it has data — empty means no section at all.
  const announcement =
    trip.announcement && !trip.announcement.auto ? trip.announcement : null;
  const bookedStays = trip.bookedStays ?? [];
  const transfers = trip.expenses.length > 0 ? settleUp(computeBalances(trip)) : [];
  const expensesTotal = trip.expenses.reduce((s, e) => s + e.amountCents, 0);
  const fundPaidIds = trip.fund
    ? trip.attendees.filter((a) => trip.fundPayments?.[a.id])
    : [];
  const fundUnpaid = trip.fund
    ? trip.attendees.filter((a) => a.rsvp === "in" && !trip.fundPayments?.[a.id])
    : [];

  return (
    <main className="agenda mx-auto max-w-3xl px-4 pb-16 pt-6 sm:px-6">
      <style>{PRINT_CSS}</style>

      {/* ------- Controls (screen only) ------- */}
      <div className="no-print mb-6 flex flex-wrap items-center gap-3">
        <Link
          href={`/t/${slug}`}
          className="text-sm font-bold text-teal-dark underline decoration-dotted underline-offset-2"
        >
          ← Back to trip
        </Link>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          {isOrganizer && hasSecrets && (
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink-soft">
              <input
                type="checkbox"
                checked={includeSecrets}
                onChange={(e) => setIncludeSecrets(e.target.checked)}
                className="h-4 w-4 accent-[#D13C28]"
              />
              Include door code &amp; Wi-Fi
            </label>
          )}
          <button
            onClick={() => window.print()}
            className="btn-coral px-5 py-2.5 text-sm"
          >
            Download / Print PDF
          </button>
        </div>
        {isOrganizer && hasSecrets && !includeSecrets && (
          <p className="w-full text-xs text-ink-soft">
            Door code and Wi-Fi password are left out by default — PDFs get forwarded.
            Toggle them in only if this copy stays with the crew.
          </p>
        )}
      </div>

      {/* ------- Cover header ------- */}
      <header className="agenda-cover overflow-hidden rounded-3xl bg-teal-deep px-6 py-8 text-white sm:px-10">
        <div className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-white/60">
          Trip agenda
        </div>
        <h1 className="agenda-cover-title mt-2 font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">
          {trip.name}
        </h1>
        <div className="agenda-cover-meta mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm font-bold text-white/85">
          <span>
            {formatDate(trip.startDate)} – {formatDate(trip.endDate)}
          </span>
          {trip.location && <span>📍 {trip.location}</span>}
          <span>
            {inCount} of {trip.attendees.length} in
          </span>
        </div>
        <div className="agenda-cover-bar mt-6 h-1 w-16 rounded-full bg-coral" />
      </header>

      {/* ------- Organizer announcement (never the auto banners) ------- */}
      <section className="agenda-section mt-8">
        <SectionTitle>Announcement</SectionTitle>
        {announcement ? (
          <div className="agenda-stay-card rounded-2xl border border-coral/40 bg-coral-soft px-5 py-4">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-coral-dark">
              📣 From {announcement.byName}
            </div>
            <p className="mt-1 whitespace-pre-wrap text-sm font-semibold text-ink">
              {announcement.text}
            </p>
          </div>
        ) : (
          <EmptyLine />
        )}
      </section>

      {/* ------- Stay ------- */}
      {(
        <section className="agenda-section mt-8">
          <SectionTitle>Where we&rsquo;re staying</SectionTitle>
          {lodging && (
          <div className="agenda-stay-card rounded-2xl border border-cream-edge bg-white px-5 py-4">
            <div className="font-display text-lg font-extrabold text-ink">{lodging.name}</div>
            {lodging.address && <div className="mt-0.5 text-sm text-ink-soft">{lodging.address}</div>}
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              {lodging.checkIn && <Fact label="Check-in" value={lodging.checkIn} />}
              {lodging.checkOut && <Fact label="Check-out" value={lodging.checkOut} />}
              {lodging.contact && <Fact label="Host / front desk" value={lodging.contact} />}
              {lodging.wifi && <Fact label="Wi-Fi network" value={lodging.wifi} />}
              {showSecrets && lodging.accessCode && (
                <Fact label="Door code" value={lodging.accessCode} />
              )}
              {showSecrets && lodging.wifiPassword && (
                <Fact label="Wi-Fi password" value={lodging.wifiPassword} />
              )}
            </dl>
            {lodging.notes && <p className="mt-3 text-sm text-ink-soft">{lodging.notes}</p>}
            {lodging.url && (
              <div className="mt-1 text-sm text-ink-soft break-all">{lodging.url}</div>
            )}
          </div>
          )}
          {!lodging && <EmptyLine />}
          {trip.organizerPick && (
            <p className="agenda-compact-line mt-2 text-sm text-ink-soft">
              <span className="font-bold text-ink">⭐ Organizer&rsquo;s pick:</span>{" "}
              {trip.organizerPick.name}
              {trip.organizerPick.note && <> — {trip.organizerPick.note}</>}
              {trip.organizerPick.url && (
                <span className="break-all"> · {trip.organizerPick.url}</span>
              )}
            </p>
          )}
          {bookedStays.length > 0 && (
            <p className="agenda-compact-line mt-1 text-sm text-ink-soft">
              <span className="font-bold text-ink">Booked:</span>{" "}
              {bookedStays
                .map((b) => `${nameOf(b.attendeeId)} (${b.areaLabel})`)
                .join(" · ")}
            </p>
          )}
        </section>
      )}

      {/* ------- Flights ------- */}
      {(
        <section className="agenda-section mt-8">
          <SectionTitle>Flights</SectionTitle>
          {flights.length === 0 && <EmptyLine />}
          {flights.length > 0 && (
          <div className="overflow-hidden rounded-2xl border border-cream-edge bg-white">
            {flights.map((f, i) => (
              <div
                key={f.id}
                className={`agenda-flight-row flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-5 py-3 text-sm ${
                  i > 0 ? "border-t border-cream-edge" : ""
                }`}
              >
                <span className="font-display font-extrabold text-ink">{nameOf(f.attendeeId)}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                    f.direction === "inbound"
                      ? "bg-teal-mist text-teal-dark"
                      : "bg-coral-soft text-coral-dark"
                  }`}
                >
                  {f.direction === "inbound" ? "Arriving" : "Departing"}
                </span>
                <span className="text-ink-soft">
                  {formatDate(f.date)} · {f.airline} {f.flightNumber} · {f.fromAirport} →{" "}
                  {f.toAirport} · departs {formatTime(f.departTime)}, lands{" "}
                  {formatTime(f.arriveTime)}
                </span>
              </div>
            ))}
          </div>
          )}
        </section>
      )}

      {/* ------- Crew ------- */}
      {(
        <section className="agenda-section mt-8">
          <SectionTitle>The crew</SectionTitle>
          {crew.length === 0 && <EmptyLine />}
          <ul className="agenda-crew grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-3">
            {crew.map((a) => (
              <li key={a.id} className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-ink">
                  {a.name}
                  {a.isOrganizer && <span className="text-coral-dark"> ★</span>}
                </span>
                <span
                  className={`text-xs font-extrabold ${
                    a.rsvp === "in"
                      ? "text-teal"
                      : a.rsvp === "maybe"
                        ? "text-amber-dark"
                        : "text-ink-soft"
                  }`}
                >
                  {RSVP_LABEL[a.rsvp]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ------- Day by day ------- */}
      <section className="agenda-days mt-10">
        <SectionTitle>Day by day</SectionTitle>
        {trip.schedule.length === 0 && (
          <p className="rounded-2xl border border-dashed border-cream-edge bg-white px-5 py-6 text-center text-sm text-ink-soft">
            Nothing on the itinerary yet — add plans on the trip page and they&rsquo;ll
            show up here, ready to print.
          </p>
        )}
        {days.map((day, dayIdx) => {
          const items = itemsByDay.get(day) ?? [];
          return (
            <div key={day} className={dayIdx > 0 ? "agenda-day mt-8" : "agenda-day mt-2"}>
              <div className="agenda-day-header flex items-baseline gap-3">
                <h3 className="agenda-day-title font-display text-xl font-extrabold tracking-tight text-ink">
                  {formatDate(day)}
                </h3>
                <span className="text-xs font-extrabold uppercase tracking-widest text-coral-dark">
                  Day {dayIdx + 1}
                </span>
                <div className="h-px flex-1 bg-cream-edge" />
              </div>
              {items.length === 0 ? (
                <p className="agenda-free-day mt-3 pl-1 text-sm italic text-ink-soft">
                  Nothing planned — free day.
                </p>
              ) : (
                <ol className="agenda-items relative mt-4 space-y-4 border-l-2 border-cream-edge pl-6">
                  {items.map((item) => (
                    <li key={item.id} className="agenda-item relative">
                      <span className="agenda-dot absolute -left-[31px] top-1.5 h-2.5 w-2.5 rounded-full bg-coral ring-4 ring-cream" />
                      <div className="flex flex-wrap items-baseline gap-x-3">
                        {item.time && (
                          <span className="font-display text-sm font-extrabold text-teal-dark">
                            {formatTime(item.time)}
                          </span>
                        )}
                        <span className="agenda-item-title font-display text-base font-extrabold text-ink">
                          {categoryIcon(item.category) ? `${categoryIcon(item.category)} ` : ""}
                          {item.title}
                        </span>
                      </div>
                      {item.location && (
                        <div className="agenda-item-sub mt-0.5 text-sm text-ink-soft">📍 {item.location}</div>
                      )}
                      {item.notes && (
                        <p className="agenda-item-sub mt-0.5 whitespace-pre-wrap text-sm text-ink-soft">
                          {item.notes}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          );
        })}
      </section>

      {/* ------- Expenses & splits ------- */}
      <section className="agenda-section mt-8">
        <SectionTitle>Expenses &amp; splits</SectionTitle>
        {trip.expenses.length === 0 ? (
          <EmptyLine />
        ) : (
          <div className="text-sm">
            <ul className="agenda-compact-list space-y-1">
              {[...trip.expenses]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((e) => (
                  <li key={e.id} className="agenda-compact-line text-ink-soft">
                    <span className="font-bold text-ink">{e.description}</span>{" "}
                    {formatMoney(e.amountCents)} · paid by {nameOf(e.paidBy)} · split{" "}
                    {e.splitAmong.length} ways · {formatDate(e.date)}
                  </li>
                ))}
            </ul>
            <p className="agenda-compact-line mt-2 font-bold text-ink">
              Total {formatMoney(expensesTotal)}
              {transfers.length === 0
                ? " · all settled ✓"
                : " · to settle: " +
                  transfers
                    .map(
                      (t) =>
                        `${nameOf(t.fromId)} → ${nameOf(t.toId)} ${formatMoney(t.amountCents)}`,
                    )
                    .join(" · ")}
            </p>
            {trip.payments.length > 0 && (
              <p className="agenda-compact-line mt-1 text-ink-soft">
                Paid back:{" "}
                {trip.payments
                  .map(
                    (p) =>
                      `${nameOf(p.fromId)} → ${nameOf(p.toId)} ${formatMoney(p.amountCents)}`,
                  )
                  .join(" · ")}
              </p>
            )}
          </div>
        )}
      </section>

      {/* ------- Group fund ------- */}
      <section className="agenda-section mt-8">
        <SectionTitle>Group fund</SectionTitle>
        {!trip.fund ? (
          <EmptyLine />
        ) : (
          <p className="agenda-compact-line text-sm text-ink-soft">
            <span className="font-bold text-ink">{trip.fund.label}</span> ·{" "}
            {formatMoney(trip.fund.perPersonCents)} per person · paid:{" "}
            {fundPaidIds.length > 0
              ? fundPaidIds.map((a) => a.name).join(", ")
              : "nobody yet"}
            {fundUnpaid.length > 0 && (
              <> · still to chip in: {fundUnpaid.map((a) => a.name).join(", ")}</>
            )}
          </p>
        )}
      </section>

      {/* ------- Shopping ------- */}
      <section className="agenda-section mt-8">
        <SectionTitle>Shopping list</SectionTitle>
        {trip.shopping.length === 0 ? (
          <EmptyLine />
        ) : (
          <ul className="agenda-checklist grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
            {trip.shopping.map((i) => (
              <li key={i.id} className={i.checked ? "text-ink-soft line-through" : "text-ink"}>
                {i.checked ? "☑" : "☐"} {i.name}
                {i.quantity && <span className="text-ink-soft"> ×{i.quantity}</span>}
                {i.note && <span className="text-ink-soft"> ({i.note})</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ------- Packing ------- */}
      <section className="agenda-section mt-8">
        <SectionTitle>Packing / to-bring</SectionTitle>
        {trip.packing.length === 0 ? (
          <EmptyLine />
        ) : (
          <ul className="agenda-checklist grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
            {trip.packing.map((i) => (
              <li key={i.id} className={i.checked ? "text-ink-soft line-through" : "text-ink"}>
                {i.checked ? "☑" : "☐"} {i.name}
                {i.quantity && <span className="text-ink-soft"> ×{i.quantity}</span>}
                {i.assignedTo && (
                  <span className="text-ink-soft"> — {nameOf(i.assignedTo)}</span>
                )}
                {i.note && <span className="text-ink-soft"> ({i.note})</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ------- Polls ------- */}
      <section className="agenda-section mt-8">
        <SectionTitle>Polls</SectionTitle>
        {trip.polls.length === 0 ? (
          <EmptyLine />
        ) : (
          <ul className="agenda-compact-list space-y-1.5 text-sm">
            {trip.polls.map((poll) => {
              const max = Math.max(0, ...poll.options.map((o) => o.votes.length));
              return (
                <li key={poll.id} className="agenda-compact-line text-ink-soft">
                  <span className="font-bold text-ink">{poll.question}</span>
                  {poll.closed && <span className="font-bold text-coral-dark"> (closed)</span>}{" "}
                  —{" "}
                  {poll.options
                    .map(
                      (o) =>
                        `${o.text} ${o.votes.length}${poll.closed && o.votes.length === max && max > 0 ? " 🏆" : ""}`,
                    )
                    .join(" · ")}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <footer className="agenda-footer mt-12 border-t border-cream-edge pt-4 text-center text-xs font-bold text-ink-soft">
        Planned with MyVacaPlanner — myvacaplanner.com
      </footer>
    </main>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="agenda-section-title mb-3 text-[11px] font-extrabold uppercase tracking-[0.22em] text-coral-dark">
      {children}
    </h2>
  );
}

function EmptyLine() {
  return <p className="agenda-empty text-sm italic text-ink-soft">Nothing saved yet.</p>;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-extrabold uppercase tracking-widest text-ink-soft">
        {label}
      </dt>
      <dd className="font-semibold text-ink">{value}</dd>
    </div>
  );
}

/**
 * Print rules (compacted Dec 15, 2026 — owner: Nilseowicz trip printed
 * to 6 mostly-blank pages): paper-white page, no site chrome or
 * controls, cover colors preserved but compressed to a header band,
 * tight type/spacing, days flow continuously (NO forced page break
 * per day — that was the 6-page culprit), only individual items and
 * day headers avoid splitting. Screen view is untouched.
 */
const PRINT_CSS = `
@media print {
  @page { size: Letter; margin: 10mm; }
  body { background: #fff !important; }
  body > header { display: none !important; }
  .no-print { display: none !important; }
  .agenda { max-width: none !important; padding: 0 !important; font-size: 11px; line-height: 1.35; }
  .agenda-cover, .agenda-cover * {
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  /* Cover -> compact header band */
  .agenda-cover { padding: 12px 16px !important; border-radius: 12px !important; }
  .agenda-cover-title { font-size: 22px !important; margin-top: 2px !important; line-height: 1.1 !important; }
  .agenda-cover-meta { margin-top: 4px !important; font-size: 11px !important; }
  .agenda-cover-bar { display: none !important; }
  /* Sections: tight rhythm */
  .agenda-section { margin-top: 14px !important; }
  .agenda-days { margin-top: 16px !important; }
  .agenda-section-title { margin-bottom: 4px !important; font-size: 9px !important; }
  .agenda-stay-card { padding: 8px 12px !important; border-radius: 10px !important; }
  .agenda-flight-row { padding: 4px 12px !important; font-size: 11px !important; }
  /* Crew: dense 4-column rows */
  .agenda-crew {
    grid-template-columns: repeat(4, 1fr) !important;
    gap: 2px 18px !important;
    font-size: 11px !important;
  }
  /* Days flow; headers keep with first item, items never split */
  .agenda-day { margin-top: 12px !important; }
  .agenda-day-header { break-after: avoid; }
  .agenda-day-title { font-size: 15px !important; }
  .agenda-free-day { margin-top: 2px !important; font-size: 11px !important; }
  .agenda-items { margin-top: 4px !important; padding-left: 16px !important; }
  .agenda-items > li + li { margin-top: 6px !important; }
  .agenda-item { break-inside: avoid; }
  .agenda-dot {
    left: -21px !important; top: 4px !important;
    width: 7px !important; height: 7px !important;
    box-shadow: none !important;
  }
  .agenda-item-title { font-size: 12.5px !important; }
  .agenda-item-sub { font-size: 11px !important; line-height: 1.3 !important; }
  .agenda-empty { font-size: 11px !important; margin: 0 !important; }
  .agenda-compact-line { font-size: 11px !important; line-height: 1.3 !important; }
  .agenda-compact-list > li + li { margin-top: 2px !important; }
  .agenda-checklist {
    grid-template-columns: repeat(3, 1fr) !important;
    gap: 2px 18px !important;
    font-size: 11px !important;
  }
  .agenda-footer { margin-top: 14px !important; padding-top: 6px !important; }
}
`;
