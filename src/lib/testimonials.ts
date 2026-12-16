import type { Testimonial, TestimonialTripType } from "./types";

export const TRIP_TYPES: { value: TestimonialTripType; label: string }[] = [
  { value: "golf", label: "Golf trip" },
  { value: "bachelorette", label: "Bachelorette / bachelor" },
  { value: "reunion", label: "Family reunion" },
  { value: "family", label: "Family trip" },
  { value: "other", label: "Other group trip" },
];

export function tripTypeLabel(t: TestimonialTripType): string {
  return TRIP_TYPES.find((x) => x.value === t)?.label ?? "Group trip";
}

export function isTripType(v: unknown): v is TestimonialTripType {
  return TRIP_TYPES.some((x) => x.value === v);
}

/** The only fields the public ever sees. Email/id/status never leave. */
export function publicTestimonial(t: Testimonial) {
  return {
    name: t.name,
    tripType: t.tripType,
    destination: t.destination,
    quote: t.quote,
    rating: t.rating ?? null,
  };
}

export type PublicTestimonial = ReturnType<typeof publicTestimonial>;
