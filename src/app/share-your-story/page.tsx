import type { Metadata } from "next";
import TestimonialForm from "@/components/TestimonialForm";

export const metadata: Metadata = {
  title: "Share your trip story — MyVacaPlanner",
  description:
    "Planned a group trip with MyVacaPlanner? Tell us how it went — real stories from real organizers help the next crew plan theirs.",
  alternates: { canonical: "/share-your-story" },
};

export default function ShareYourStoryPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-16 pt-10">
      <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-teal-dark">
        Share your trip story
      </h1>
      <p className="mt-3 text-base font-medium leading-relaxed text-ink-soft">
        The group chat finally left the group chat? Tell us how your trip went.
        With your permission we may feature your story on the homepage — first
        name and last initial only, never your email.
      </p>
      <section className="card relative mt-6 px-6 py-6">
        <TestimonialForm />
      </section>
    </main>
  );
}
