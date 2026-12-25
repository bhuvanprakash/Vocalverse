import { Suspense } from "react";
import { WorldStudio } from "@/lib/components/WorldStudio";

export default function StudioPage() {
  return (
    <Suspense fallback={<div className="h-screen bg-[#15172B]" />}>
      <WorldStudio surface="studio" />
    </Suspense>
  );
}
