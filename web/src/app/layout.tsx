import type { Metadata } from "next";
import { Baloo_2 } from "next/font/google";
import "./globals.css";

// Drawn for Latin and Devanagari together, like a painted station sign.
const display = Baloo_2({ subsets: ["latin", "devanagari"], weight: ["700", "800"], variable: "--font-baloo", display: "swap" });

export const metadata: Metadata = {
  title: "VOCALVERSE — Direct an entire world with words",
  description:
    "Every sound has a character. Every character has a voice. A sound studio where trains, rain and pigeons are all performed by Sarvam voices.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={display.variable}>
      <body className="antialiased bg-[#15172B] text-[#FFF1D6]">{children}</body>
    </html>
  );
}
