import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VOCALVERSE — Direct an entire world with words",
  description:
    "Spatial audio studio that turns imagination into editable, multilingual sound worlds. Platform Zero is the cinematic episode. Powered by Sarvam AI on Next.js.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased bg-[#15172B] text-[#FFF1D6]">{children}</body>
    </html>
  );
}
