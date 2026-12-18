"use client";

import { useEffect, useState } from "react";

/**
 * Golf side-games waitlist capture (Dec 18, 2026 demand test).
 * Sends one view beacon per browser session so the 7-day verdict can
 * measure view->signup conversion. Hidden "website" field is a honeypot.
 */
export default function GolfWaitlistForm() {
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<"" | "added" | "already">("");

  useEffect(() => {
    try {
      if (sessionStorage.getItem("golf-games-viewed")) return;
      sessionStorage.setItem("golf-games-viewed", "1");
    } catch {
      /* private mode — still count the view */
    }
    fetch("/api/golf-games", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "view" }),
      keepalive: true,
    }).catch(() => {});
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams(window.location.search);
      const src = params.get("src") ?? "";
      const source = ["fb-golf-trips", "homepage", "golf-trips", "social"].includes(src)
        ? src
        : "direct";
      const res = await fetch("/api/golf-games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "signup", email, source, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok)
        throw new Error(data.error ?? "Something went wrong — please try again.");
      setDone("added");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong — please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-2xl bg-teal/10 px-5 py-4 text-center">
        <p className="font-display text-lg font-extrabold text-teal-dark">
          {done === "already" ? "You're already on the list ⛳" : "You're on the list ⛳"}
        </p>
        <p className="mt-1 text-sm font-medium text-ink-soft">
          If enough organizers want this, we build it and email you first. No charge today,
          no newsletter — one email if it launches.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-md">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="golf-waitlist-email">
          Email address
        </label>
        <input
          id="golf-waitlist-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="input-warm flex-1 px-4 py-3 text-base"
          autoComplete="email"
        />
        {/* Honeypot — humans never see or fill this. */}
        <input
          type="text"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          className="hidden"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
        />
        <button type="submit" disabled={busy} className="btn-coral shrink-0 px-6 py-3 text-base disabled:opacity-60">
          {busy ? "Joining…" : "Join the waitlist"}
        </button>
      </div>
      {error && (
        <p className="mt-2 text-center text-sm font-semibold text-coral" role="alert">
          {error}
        </p>
      )}
      <p className="mt-2 text-center text-xs font-medium text-ink-soft">
        One email if it launches. Nothing else, ever.
      </p>
    </form>
  );
}
