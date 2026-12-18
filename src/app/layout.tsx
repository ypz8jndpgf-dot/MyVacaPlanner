import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import SiteHeader from "@/components/SiteHeader";

/* Sleek pass (2026-11-11): one geometric family throughout — Manrope —
 * replacing the rounded Baloo 2 / Nunito pairing. Display and body share
 * the family; headings separate by weight and tight tracking alone. */
const display = Manrope({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

const sans = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://myvacaplanner.com"),
  title: "MyVacaPlanner — your trip, in one link",
  description:
    "One shared space for your trip: invites & RSVP, flight arrivals, the group schedule, and expenses split and settled — snap a receipt to split it item-by-item. No password, no app install — just the link and a quick email code.",
  keywords: [
    "group trip planner",
    "trip planner",
    "vacation planner",
    "group travel itinerary",
    "split trip expenses",
    "golf trip planner",
    "bachelor party trip planner",
    "family reunion planner",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "MyVacaPlanner",
    title: "MyVacaPlanner — your trip, in one link",
    description:
      "Invites & RSVP, flight arrivals, the group schedule, polls, and expenses split and settled — one link for the whole crew. No password, no app install — a quick email code is the only sign-in.",
    url: "https://myvacaplanner.com",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "MyVacaPlanner — every trip, one link",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "MyVacaPlanner — your trip, in one link",
    description:
      "One link for the whole trip: RSVP, schedule, flights, polls, and split expenses. No password — just the link and a quick email code.",
    images: ["/og.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B5563",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${sans.variable} font-sans`}>
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
