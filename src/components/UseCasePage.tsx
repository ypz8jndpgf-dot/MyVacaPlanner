import Link from "next/link";
import type { ComponentType } from "react";
import { ArrowRightIcon, CheckIcon, PaperPlaneIcon } from "@/components/ui";

/**
 * Shared shell for the use-case landing pages (/golf-trips,
 * /bachelorette-trips, /family-reunions) — same visual language as the
 * homepage and legal pages: teal hero, white card, Manrope, coral CTA.
 * Server-rendered so the pages are indexable; every feature claim made
 * here is checked against the live trip UI.
 */

export interface UseCaseFeature {
  icon: ComponentType<{ className?: string }>;
  title: string;
  text: string;
}

export interface UseCaseDay {
  day: string;
  items: string[];
}

export interface UseCaseFaq {
  q: string;
  a: string;
}

const SAMPLE_TRIP_URL = "/t/sample-golf-orlando";

export default function UseCasePage({
  path,
  eyebrow,
  title,
  intro,
  painsTitle,
  pains,
  features,
  itineraryTitle,
  itinerary,
  sampleHeading,
  sampleText,
  faqs,
}: {
  path: string;
  eyebrow: string;
  title: string;
  intro: string;
  painsTitle: string;
  pains: string[];
  features: UseCaseFeature[];
  itineraryTitle: string;
  itinerary: UseCaseDay[];
  sampleHeading: string;
  sampleText: string;
  faqs: UseCaseFaq[];
}) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        name: title,
        url: `https://myvacaplanner.com${path}`,
        description: intro,
        isPartOf: { "@type": "WebSite", name: "MyVacaPlanner", url: "https://myvacaplanner.com" },
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };

  return (
    <main className="pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* ------- Hero (homepage language) ------- */}
      <section className="relative overflow-hidden bg-gradient-to-b from-teal-deep via-teal to-teal-light">
        <div className="pointer-events-none absolute -right-24 -top-32 h-96 w-96 rounded-full bg-amber/20 blur-3xl" />
        <div className="pointer-events-none absolute -left-28 bottom-0 h-72 w-72 rounded-full bg-coral/15 blur-3xl" />
        <div className="relative mx-auto max-w-3xl px-5 pb-14 pt-10 sm:pt-14">
          <Link
            href="/"
            className="text-sm font-bold text-teal-mist underline decoration-dotted underline-offset-2"
          >
            ← Back to MyVacaPlanner
          </Link>
          <p className="mt-8 text-[11px] font-extrabold uppercase tracking-[0.28em] text-teal-mist/90">
            {eyebrow}
          </p>
          <h1 className="mt-2 max-w-2xl font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl">
            {title}
          </h1>
          <p className="mt-4 max-w-xl text-[17px] font-medium leading-relaxed text-teal-mist">{intro}</p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link href="/" className="btn-coral inline-flex items-center gap-2 px-7 py-3.5 text-base">
              <PaperPlaneIcon className="h-5 w-5" /> Plan a trip — free
            </Link>
            <Link
              href={SAMPLE_TRIP_URL}
              className="inline-flex items-center gap-2 rounded-full bg-white/10 px-6 py-3.5 font-display text-base font-bold text-white ring-1 ring-white/40 transition hover:bg-white/20"
            >
              See a live sample trip <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
          <p className="mt-4 text-[13px] font-semibold text-teal-mist/90">
            No password, no app install — the link plus a quick email code is the whole setup.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-3xl space-y-6 px-4 sm:px-5">
        {/* ------- The pain ------- */}
        <section className="card -mt-6 px-6 py-7 sm:px-8">
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-teal-dark">{painsTitle}</h2>
          <ul className="mt-4 space-y-2.5">
            {pains.map((p) => (
              <li key={p} className="flex gap-2.5 text-[15px] font-medium leading-relaxed text-ink">
                <span aria-hidden className="mt-0.5 font-extrabold text-coral">
                  ×
                </span>
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* ------- How the app handles it ------- */}
        <section className="card px-6 py-7 sm:px-8">
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-teal-dark">
            How MyVacaPlanner handles it
          </h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            {features.map((f) => (
              <div key={f.title} className="flex gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-teal-mist text-teal-dark">
                  <f.icon className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-display text-[15px] font-bold text-ink">{f.title}</h3>
                  <p className="mt-0.5 text-sm font-medium leading-relaxed text-ink-soft">{f.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ------- Itinerary sketch ------- */}
        <section className="card px-6 py-7 sm:px-8">
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-teal-dark">{itineraryTitle}</h2>
          <div className="mt-4 space-y-4">
            {itinerary.map((d) => (
              <div key={d.day} className="flex gap-3">
                <span className="w-24 shrink-0 pt-0.5 font-display text-sm font-extrabold text-teal-dark">
                  {d.day}
                </span>
                <ul className="space-y-1">
                  {d.items.map((it) => (
                    <li key={it} className="flex gap-2 text-[15px] font-medium leading-relaxed text-ink">
                      <CheckIcon className="mt-1 h-4 w-4 shrink-0 text-teal" />
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Sample trip callout */}
          <div className="mt-6 rounded-3xl bg-teal-deep px-5 py-5 sm:px-6">
            <h3 className="font-display text-lg font-extrabold tracking-tight text-white">{sampleHeading}</h3>
            <p className="mt-1 text-sm font-medium leading-relaxed text-teal-mist">{sampleText}</p>
            <Link
              href={SAMPLE_TRIP_URL}
              className="mt-3 inline-flex items-center gap-1.5 font-display text-sm font-bold text-amber underline decoration-amber/60 decoration-2 underline-offset-4"
            >
              Open the sample trip <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
        </section>

        {/* ------- FAQ ------- */}
        <section className="card px-6 py-7 sm:px-8">
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-teal-dark">
            Questions, answered
          </h2>
          <div className="mt-4 space-y-5">
            {faqs.map((f) => (
              <div key={f.q}>
                <h3 className="font-display text-[15px] font-bold text-ink">{f.q}</h3>
                <p className="mt-1 text-sm font-medium leading-relaxed text-ink-soft">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ------- Footer: sibling use cases + legal ------- */}
        <footer className="px-4 pb-2 pt-2 text-center">
          <p className="text-xs font-semibold text-ink-soft">
            Planning something else?{" "}
            <Link href="/golf-trips" className="underline decoration-dotted underline-offset-2">
              Golf trips
            </Link>
            {" · "}
            <Link href="/bachelorette-trips" className="underline decoration-dotted underline-offset-2">
              Bachelorette trips
            </Link>
            {" · "}
            <Link href="/family-reunions" className="underline decoration-dotted underline-offset-2">
              Family reunions
            </Link>
          </p>
          <p className="mt-1.5 text-xs font-semibold text-ink-soft">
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
          </p>
        </footer>
      </div>
    </main>
  );
}
