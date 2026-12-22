import type { Metadata } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { ScrollReveal } from "@/components/ScrollReveal";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "ABS Tour | Tours across Nepal",
  description: "Short guided tours to Pokhara, Chitwan, Lumbini, Mustang and Ilam with ABS Tour.",
};

// Served from our own site, so visitors never contact Google.
const displayFont = Fraunces({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const bodyFont = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-body", display: "swap" });

// The header and footer here appear on every page.
export default async function RootLayout({ children }: { children: ReactNode }) {
  // Build each page when it is visited, so it gets its own security code (see src/proxy.ts).
  await connection();

  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${displayFont.variable} ${bodyFont.variable}`}>
      <body>
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <Header />
        <main id="main-content">{children}</main>
        <Footer />
        <ScrollReveal />
      </body>
    </html>
  );
}
