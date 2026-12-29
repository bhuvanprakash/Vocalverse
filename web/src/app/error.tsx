"use client";

import Link from "next/link";
import { Page } from "@/lib/components/SiteNav";

export default function Failed({ reset }: { error: Error; reset: () => void }) {
  return (
    <Page title="Something broke on this page." intro="Projects you saved are still in this browser.">
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={reset} className="min-h-11 rounded-md bg-[#FFCA58] px-5 font-bold text-[#15172B] hover:bg-[#ffd985]">Try again</button>
        <Link href="/projects" className="inline-flex min-h-11 items-center rounded-md bg-[#2A2F57] px-5 font-bold hover:bg-[#363c6e]">See your projects</Link>
      </div>
    </Page>
  );
}
