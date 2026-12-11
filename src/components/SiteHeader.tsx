"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import VerifyEmail from "@/components/VerifyEmail";
import SignOutButton from "@/components/SignOutButton";

/**
 * Persistent site header (owner directive Dec 11, 2026): sign-in lives
 * top-left, easy to see on every page — homepage and trip pages alike.
 * Reuses the existing passwordless email-code session; no auth logic
 * changes. Signing in/out reloads so page-level session state (Your
 * trips, trip identity) always matches the header.
 */
export default function SiteHeader() {
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setSessionEmail(d?.email ?? null))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  // Close the sign-in panel on outside tap / Escape.
  useEffect(() => {
    if (!open) return;
    function onPointer(e: PointerEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-30 border-b border-cream-edge bg-cream/90 backdrop-blur">
      <div className="relative mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 sm:px-5">
        {/* Sign-in, top-left */}
        <div ref={panelRef} className="relative min-w-0">
          {!loaded ? (
            <span className="inline-block h-9 w-24 animate-pulse rounded-full bg-cream-deep" aria-hidden />
          ) : sessionEmail ? (
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="max-w-[42vw] truncate rounded-full bg-teal-mist px-3 py-1.5 text-xs font-extrabold text-teal-dark sm:max-w-[220px]"
                title={sessionEmail}
              >
                {sessionEmail}
              </span>
              <SignOutButton
                onSignedOut={() => window.location.reload()}
                label="Sign out"
                className="shrink-0 text-sm font-bold text-ink underline decoration-coral decoration-2 underline-offset-2 disabled:opacity-50"
              />
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                className="btn-coral px-5 py-2 text-sm"
              >
                Sign in
              </button>
              {open && (
                <div className="card absolute left-0 top-[calc(100%+10px)] z-40 w-[min(88vw,340px)] p-4 shadow-pop">
                  <p className="font-display text-base font-extrabold tracking-tight text-ink">
                    Sign in to find your trips
                  </p>
                  <p className="mb-3 mt-1 text-xs font-semibold leading-snug text-ink-soft">
                    Use the email you were invited with — your trips follow your inbox, no link
                    needed.
                  </p>
                  <VerifyEmail
                    cta="Email me a code"
                    onVerified={() => window.location.reload()}
                  />
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex-1" />

        <Link href="/" aria-label="MyVacaPlanner home" className="flex shrink-0 items-center gap-2">
          <Image
            src="/logo.webp"
            alt=""
            width={32}
            height={32}
            className="rounded-lg shadow-card ring-1 ring-cream-edge"
          />
          <span className="hidden font-display text-base font-bold leading-none tracking-tight text-ink min-[400px]:block">
            My<span className="text-coral-dark">Vaca</span>Planner
          </span>
        </Link>
      </div>
    </header>
  );
}
