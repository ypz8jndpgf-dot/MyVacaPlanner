"use client";

import { useState } from "react";

/**
 * Sign out / switch-email control. The verified session lasts 180 days,
 * so without this a wrong-inbox sign-in (or a shared device) had no way
 * out — the logout endpoint existed but no UI called it (Dec 10, 2026
 * UI gap audit). After sign-out the caller clears its session state,
 * which surfaces the email-code sign-in again for a different inbox.
 */
export default function SignOutButton({
  onSignedOut,
  label = "Sign out",
  className = "font-bold text-teal-dark underline decoration-amber decoration-2 underline-offset-2 disabled:opacity-50",
}: {
  onSignedOut: () => void;
  label?: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) throw new Error("logout failed");
      onSignedOut();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={signOut} disabled={busy} className={className}>
        {busy ? "Signing out…" : label}
      </button>
      {failed && (
        <span className="ml-2 text-xs font-bold text-coral-deep">
          Couldn&apos;t sign out just now — try again in a moment.
        </span>
      )}
    </>
  );
}
