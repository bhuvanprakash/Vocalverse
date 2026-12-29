"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

export type SurfaceId = "experience" | "studio" | "playground" | "projects" | "lab";

const LINKS: { id: SurfaceId; href: string; label: string }[] = [
  { id: "experience", href: "/", label: "Platform Zero" },
  { id: "studio", href: "/studio", label: "Studio" },
  { id: "playground", href: "/playground", label: "Playground" },
  { id: "projects", href: "/projects", label: "Projects" },
  { id: "lab", href: "/lab", label: "Lab" },
];

export function SiteNav({ current }: { current?: SurfaceId }) {
  const nav = useRef<HTMLElement>(null);
  // On a phone the row is wider than the screen, and the page you are on must not be the part that is hidden.
  useEffect(() => {
    const here = nav.current?.querySelector<HTMLElement>("[aria-current]");
    if (here) nav.current!.scrollLeft = here.offsetLeft - (nav.current!.clientWidth - here.offsetWidth) / 2;
  }, [current]);
  return (
    <nav ref={nav} aria-label="VOCALVERSE" className="relative flex max-w-[62vw] items-center gap-1 overflow-x-auto rounded-md [scrollbar-width:none] bg-[#15172B]/85 sm:max-w-none">
      {LINKS.map((l) => (
        <Link
          key={l.id}
          href={l.href}
          aria-current={l.id === current ? "page" : undefined}
          className={`whitespace-nowrap rounded-md px-2.5 py-2 text-xs font-bold focus-visible:outline-2 focus-visible:outline-[#FFCA58] ${l.id === current ? "bg-[#FFCA58] text-[#15172B]" : "text-[#FFF1D6]/80 hover:text-[#FFF1D6]"}`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

/** Frame for every page that is not a full-screen stage. */
export function Page({ current, title, intro, children }: { current?: SurfaceId; /** Left out where the page has a heading of its own for each step. */ title?: string; intro?: string; children: React.ReactNode }) {
  return (
    <div className="isolate mx-auto min-h-dvh max-w-6xl px-4 pb-20 sm:px-8">
      <header className="flex items-center justify-between gap-3 py-4">
        <Link href="/" className="font-display text-xl font-extrabold text-[#FFCA58]">VOCALVERSE</Link>
        <SiteNav current={current} />
      </header>
      <main className="pt-6">
        {title && <h1 className="max-w-3xl text-balance font-display text-4xl font-extrabold leading-[1.05] sm:text-5xl">{title}</h1>}
        {intro && <p className="mt-3 max-w-2xl text-[#FFF1D6]/75">{intro}</p>}
        <div className={title ? "mt-8" : ""}>{children}</div>
      </main>
    </div>
  );
}
