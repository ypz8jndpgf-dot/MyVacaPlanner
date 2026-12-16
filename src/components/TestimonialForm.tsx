"use client";

import { useState } from "react";
import { TRIP_TYPES } from "@/lib/testimonials";
import type { TestimonialTripType } from "@/lib/types";

/**
 * "Share your trip story" capture form. Submissions land PENDING and
 * only render on the homepage after owner approval. The hidden
 * "website" field is a honeypot — humans never see or fill it.
 */
export default function TestimonialForm({
  initialTripType = "other",
  initialDestination = "",
}: {
  initialTripType?: TestimonialTripType;
  initialDestination?: string;
}) {
  const [name, setName] = useState("");
  const [tripType, setTripType] = useState<TestimonialTripType>(initialTripType);
  const [destination, setDestination] = useState(initialDestination);
  const [quote, setQuote] = useState("");
  const [rating, setRating] = useState(0);
  const [email, setEmail] = useState("");
  const [permission, setPermission] = useState(false);
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/testimonials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          tripType,
          destination,
          quote,
          rating: rating || undefined,
          email: email || undefined,
          permission,
          website,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong — please try again.");
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong — please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-2xl bg-teal-mist px-5 py-6 text-center" role="status">
        <p className="font-display text-xl font-extrabold text-teal-dark">Thank you! 🎉</p>
        <p className="mt-1 text-sm font-semibold text-ink-soft">
          Your story is in. We read every one — if it appears on the homepage, it&apos;ll show
          just your first name, last initial, and trip details.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {/* Honeypot — visually hidden, off the tab order */}
      <div aria-hidden="true" className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden">
        <label>
          Website
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </label>
      </div>

      <div>
        <label className="label-warm" htmlFor="tst-quote">How did MyVacaPlanner help your trip?</label>
        <textarea
          id="tst-quote"
          required
          rows={4}
          maxLength={600}
          placeholder="e.g. Twelve of us, four arrival times, one house — the link replaced about 300 group texts."
          value={quote}
          onChange={(e) => setQuote(e.target.value)}
          className="input-warm"
        />
        <p className="mt-1 text-right text-xs font-semibold text-ink-soft">{quote.length}/600</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="label-warm" htmlFor="tst-name">Your name</label>
          <input
            id="tst-name"
            required
            maxLength={40}
            placeholder="First name + last initial, e.g. Sarah M."
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="input-warm"
          />
        </div>
        <div>
          <label className="label-warm" htmlFor="tst-type">Trip type</label>
          <select
            id="tst-type"
            value={tripType}
            onChange={(e) => setTripType(e.target.value as TestimonialTripType)}
            className="input-warm"
          >
            {TRIP_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label-warm" htmlFor="tst-dest">Destination</label>
          <input
            id="tst-dest"
            maxLength={60}
            placeholder="e.g. Myrtle Beach"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            className="input-warm"
          />
        </div>
        <div>
          <label className="label-warm" htmlFor="tst-email">Email <span className="font-semibold text-ink-soft">(optional, never published)</span></label>
          <input
            id="tst-email"
            type="email"
            placeholder="Only if we may follow up"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input-warm"
          />
        </div>
      </div>

      <div>
        <span className="label-warm">Rating <span className="font-semibold text-ink-soft">(optional)</span></span>
        <div className="mt-1 flex gap-1" role="radiogroup" aria-label="Star rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} star${n > 1 ? "s" : ""}`}
              onClick={() => setRating(rating === n ? 0 : n)}
              className={`text-3xl leading-none transition ${n <= rating ? "text-amber-dark" : "text-cream-edge hover:text-amber"}`}
            >
              ★
            </button>
          ))}
        </div>
      </div>

      <label className="flex cursor-pointer items-start gap-2.5 text-sm font-semibold text-ink-soft">
        <input
          type="checkbox"
          checked={permission}
          onChange={(e) => setPermission(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[#C4503F]"
        />
        <span>
          You may publish my story on myvacaplanner.com with my first name, last initial,
          trip type, and destination. My email stays private.
        </span>
      </label>

      {error && (
        <p className="rounded-2xl bg-coral-soft px-4 py-2.5 text-sm font-bold text-coral-dark">{error}</p>
      )}
      <button type="submit" disabled={busy} className="btn-coral w-full py-3.5 text-lg disabled:opacity-50">
        {busy ? "Sending…" : "Share my story"}
      </button>
    </form>
  );
}
