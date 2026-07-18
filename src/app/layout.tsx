import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Space_Grotesk, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import TransitionShell from "@/components/TransitionShell";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "FETCH — The Market Mood, Quantified",
    template: "%s · FETCH",
  },
  description:
    "Real headlines. Real prices. One honest sentiment signal for Nifty 50 stocks. Every number on FETCH is fetched live from real sources — nothing is simulated, ever.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${spaceGrotesk.variable} ${plexMono.variable} overflow-x-hidden max-w-full`}>
      <body className="flex min-h-screen max-w-full flex-col overflow-x-hidden bg-paper font-sans text-ink">
        <Header />
        <main className="flex-1 min-w-0 max-w-full">
          <TransitionShell>{children}</TransitionShell>
        </main>
        <Footer />
      </body>
    </html>
  );
}
