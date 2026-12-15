import type { Metadata } from "next";
import AgendaClient from "@/components/AgendaClient";

// Printable agenda — same privacy as the trip page: link-shared, never indexed.
export const metadata: Metadata = {
  title: "Trip agenda — MyVacaPlanner",
  robots: { index: false, follow: false },
};

export default async function AgendaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <AgendaClient slug={slug} />;
}
