import { Suspense } from "react";
import { WorldStudio } from "@/lib/components/WorldStudio";

export default function PlaygroundPage() {
  return (
    <Suspense fallback={<div className="h-screen bg-[#15172B]" />}>
      <WorldStudio surface="playground" />
    </Suspense>
  );
}
