import type { Metadata } from "next";
import React from "react";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { AppStateProvider } from "@/lib/appState";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "FitSphere AI — Wellness Motion Coaching & Community",
  description:
    "Calm, privacy-first AI biomechanical motion coaching with 6 core exercise modules, 33-landmark skeleton tracking, and Illinois BIPA protection.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" className={`${plusJakarta.variable} ${inter.variable}`}>
      <body>
        <AppStateProvider>{children}</AppStateProvider>
      </body>
    </html>
  );
}
