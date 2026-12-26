import { redirect } from "next/navigation";
import { Page } from "@/lib/components/SiteNav";
import { NewProject } from "@/lib/components/studio/NewProject";

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ w?: string; start?: string }> }) {
  // Mix links made before projects existed.
  const { w, start } = await searchParams;
  if (typeof w === "string") redirect(`/?w=${encodeURIComponent(w)}`);
  return (
    <Page current="studio" title="What would you like to bring to life?">
      <NewProject first={start} />
    </Page>
  );
}
