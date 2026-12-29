import { Studio } from "@/lib/components/studio/Studio";

export const metadata = { title: "Studio" };

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  return <Studio projectId={(await params).projectId} />;
}
