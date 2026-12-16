"use client";

import { useEffect, useState } from "react";
import { tripTypeLabel, type PublicTestimonial } from "@/lib/testimonials";

/**
 * Homepage proof section. Renders ONLY owner-approved testimonials;
 * with zero approved it renders nothing at all — no placeholder, no
 * seeded quotes. Real stories or silence.
 */
export default function TestimonialsSection() {
  const [items, setItems] = useState<PublicTestimonial[]>([]);

  useEffect(() => {
    fetch("/api/testimonials")
      .then((r) => r.json())
      .then((d) => setItems(Array.isArray(d.testimonials) ? d.testimonials : []))
      .catch(() => {});
  }, []);

  if (items.length === 0) return null;

  return (
    <section aria-label="What trip organizers say">
      <h2 className="text-center font-display text-2xl font-extrabold tracking-tight text-teal-dark">
        Organizers, in their own words
      </h2>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((t, i) => (
          <figure key={i} className="card flex flex-col px-5 py-4">
            {t.rating ? (
              <div className="text-base leading-none text-amber-dark" aria-label={`${t.rating} out of 5 stars`}>
                {"★".repeat(t.rating)}
                <span className="text-cream-edge">{"★".repeat(5 - t.rating)}</span>
              </div>
            ) : null}
            <blockquote className="mt-2 flex-1 text-[15px] font-medium leading-relaxed text-ink">
              &ldquo;{t.quote}&rdquo;
            </blockquote>
            <figcaption className="mt-3 text-sm font-bold text-teal-dark">
              {t.name}
              <span className="block text-xs font-semibold text-ink-soft">
                {tripTypeLabel(t.tripType)}
                {t.destination ? ` · ${t.destination}` : ""}
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-3 text-center text-sm font-semibold text-ink-soft">
        Planned a trip with us?{" "}
        <a href="/share-your-story" className="font-bold text-teal-dark underline decoration-amber decoration-2 underline-offset-2">
          Share your story
        </a>
      </p>
    </section>
  );
}
