"use client";

import { useCallback, useEffect, useState } from "react";
import VerifyEmail from "@/components/VerifyEmail";
import { tripTypeLabel } from "@/lib/testimonials";
import type { Testimonial } from "@/lib/types";

/**
 * Owner moderation queue for testimonials. Access = verified email
 * session on an owner address (same rule as the owner comp); the API
 * enforces it server-side, this page just renders the result.
 */
export default function AdminTestimonialsPage() {
  const [items, setItems] = useState<Testimonial[] | null>(null);
  const [denied, setDenied] = useState(false);
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/testimonials");
    if (res.status === 403) {
      setDenied(true);
      setItems(null);
      return;
    }
    const data = await res.json().catch(() => ({}));
    setDenied(false);
    setItems(Array.isArray(data.testimonials) ? data.testimonials : []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(id: string, status: Testimonial["status"] | "delete") {
    setBusyId(id);
    try {
      await fetch("/api/admin/testimonials", {
        method: status === "delete" ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(status === "delete" ? { id } : { id, status }),
      });
      await load();
    } finally {
      setBusyId("");
    }
  }

  const pending = (items ?? []).filter((t) => t.status === "pending");
  const rest = (items ?? []).filter((t) => t.status !== "pending");

  function row(t: Testimonial) {
    return (
      <article key={t.id} className="card px-5 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-display text-lg font-extrabold text-teal-dark">
            {t.name}
            {t.rating ? <span className="ml-2 text-amber-dark">{"★".repeat(t.rating)}</span> : null}
          </p>
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide ${
              t.status === "approved"
                ? "bg-teal-mist text-teal-dark"
                : t.status === "rejected"
                  ? "bg-coral-soft text-coral-dark"
                  : "bg-cream-deep text-ink-soft"
            }`}
          >
            {t.status}
          </span>
        </div>
        <p className="mt-0.5 text-xs font-bold text-ink-soft">
          {tripTypeLabel(t.tripType)}
          {t.destination ? ` · ${t.destination}` : ""} ·{" "}
          {new Date(t.createdAt).toLocaleDateString()} · permission:{" "}
          {t.permission ? "yes" : "NO"}
          {t.email ? ` · ${t.email}` : ""}
        </p>
        <blockquote className="mt-2 text-[15px] font-medium leading-relaxed text-ink">
          &ldquo;{t.quote}&rdquo;
        </blockquote>
        <div className="mt-3 flex flex-wrap gap-2">
          {t.status !== "approved" && (
            <button
              disabled={busyId === t.id || !t.permission}
              onClick={() => void act(t.id, "approved")}
              className="btn-coral px-4 py-2 text-sm disabled:opacity-50"
            >
              Approve &amp; publish
            </button>
          )}
          {t.status === "approved" && (
            <button
              disabled={busyId === t.id}
              onClick={() => void act(t.id, "pending")}
              className="rounded-full bg-cream-deep px-4 py-2 text-sm font-bold text-ink-soft disabled:opacity-50"
            >
              Unpublish
            </button>
          )}
          {t.status !== "rejected" && (
            <button
              disabled={busyId === t.id}
              onClick={() => void act(t.id, "rejected")}
              className="rounded-full bg-cream-deep px-4 py-2 text-sm font-bold text-ink-soft disabled:opacity-50"
            >
              Reject
            </button>
          )}
          <button
            disabled={busyId === t.id}
            onClick={() => void act(t.id, "delete")}
            className="rounded-full px-4 py-2 text-sm font-bold text-coral-dark underline decoration-dotted underline-offset-2 disabled:opacity-50"
          >
            Delete
          </button>
        </div>
      </article>
    );
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-16 pt-10">
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-teal-dark">
        Testimonials
      </h1>
      <p className="mt-1 text-sm font-semibold text-ink-soft">
        Pending stories never show publicly. Approving publishes first name + last
        initial, trip type, and destination on the homepage — never the email.
      </p>

      {denied && (
        <section className="card mt-6 px-6 py-6">
          <p className="font-display text-lg font-extrabold text-teal-dark">Owner sign-in</p>
          <p className="mb-4 mt-1 text-sm font-semibold text-ink-soft">
            Verify an owner email to moderate the queue.
          </p>
          <VerifyEmail onVerified={() => void load()} cta="Email me a code" />
        </section>
      )}

      {items !== null && !denied && (
        <>
          <h2 className="mt-8 font-display text-xl font-extrabold text-teal-dark">
            Pending ({pending.length})
          </h2>
          <div className="mt-3 space-y-3">
            {pending.length === 0 ? (
              <p className="text-sm font-semibold text-ink-soft">Nothing waiting. 🎉</p>
            ) : (
              pending.map(row)
            )}
          </div>
          {rest.length > 0 && (
            <>
              <h2 className="mt-8 font-display text-xl font-extrabold text-teal-dark">
                Reviewed ({rest.length})
              </h2>
              <div className="mt-3 space-y-3">{rest.map(row)}</div>
            </>
          )}
        </>
      )}
    </main>
  );
}
