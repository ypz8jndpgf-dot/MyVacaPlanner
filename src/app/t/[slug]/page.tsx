import type { Metadata } from "next";
import TripClient from "@/components/TripClient";

// Trip pages are private group spaces shared by link — never indexed.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: "Trip — MyVacaPlanner",
    robots: { index: false, follow: false },
    alternates: { canonical: `/t/${slug}` },
  };
}

export default async function TripPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <TripClient slug={slug} />;
}
