import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VOCALVERSE — Platform Zero",
  description:
    "What if every object in the universe was secretly a voice actor? A handcrafted miniature railway theatre built with Next.js, React Three Fiber, and Web Audio.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased bg-[#15172B] text-[#FFF1D6]">{children}</body>
    </html>
  );
}
