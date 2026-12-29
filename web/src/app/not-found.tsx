import Link from "next/link";
import { Page } from "@/lib/components/SiteNav";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <Page title="This train does not stop here." intro="The page you asked for does not exist, or it has moved.">
      <div className="flex flex-wrap gap-3">
        <Link href="/" className="inline-flex min-h-11 items-center rounded-md bg-[#FFCA58] px-5 font-bold text-[#15172B] hover:bg-[#ffd985]">Go to Platform Zero</Link>
        <Link href="/studio" className="inline-flex min-h-11 items-center rounded-md bg-[#2A2F57] px-5 font-bold hover:bg-[#363c6e]">Open the Studio</Link>
      </div>
    </Page>
  );
}
