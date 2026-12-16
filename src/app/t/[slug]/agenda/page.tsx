import type { Metadata } from "next";
import AgendaClient from "@/components/AgendaClient";

// Printable agenda — same privacy as the trip page: link-shared, never indexed.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: "Trip agenda — MyVacaPlanner",
    robots: { index: false, follow: false },
    alternates: { canonical: `/t/${slug}/agenda` },
  };
}

export default async function AgendaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <AgendaClient slug={slug} />;
}
