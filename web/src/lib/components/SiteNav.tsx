"use client";

import Link from "next/link";

export type SurfaceId = "experience" | "studio" | "playground" | "research";

const LINKS: { id: SurfaceId; href: string; label: string }[] = [
  { id: "experience", href: "/", label: "Experience" },
  { id: "studio", href: "/studio", label: "Studio" },
  { id: "playground", href: "/playground", label: "Playground" },
  { id: "research", href: "/research", label: "Research" },
];

export function SiteNav({ current }: { current: SurfaceId }) {
  return (
    <nav aria-label="VOCALVERSE surfaces" className="flex flex-wrap items-center gap-1">
      {LINKS.map((link) => {
        const active = link.id === current;
        return (
          <Link
            key={link.id}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full border px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-widest ${
              active
                ? "border-[#FFCA58] bg-[#FFCA58]/15 text-[#FFCA58]"
                : "border-[#FFF1D6]/20 bg-[#15172B]/80 text-[#FFF1D6] hover:border-[#9B78FF]"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
