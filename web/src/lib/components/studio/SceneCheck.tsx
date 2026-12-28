"use client";

import React, { useMemo } from "react";
import { Button, Modal } from "@/lib/components/ui";
import { player } from "@/lib/audio/player";
import { review } from "@/lib/project/review";
import type { Project } from "@/lib/project/schema";
import { studio } from "@/lib/project/store";

export const useFindings = (project: Project | null) => useMemo(() => (project ? review(project) : []), [project]);

export function SceneCheck({ project, open, onClose }: { project: Project; open: boolean; onClose: () => void }) {
  const found = useFindings(project);
  return (
    <Modal title="Scene check" open={open} onClose={onClose}>
      {found.length === 0 ? (
        <p className="text-sm">{project.clips.length ? "Nothing to fix. Every line is voiced, nobody talks over anybody, and there are no long silences." : "There is nothing on the timeline yet. Add a line first."}</p>
      ) : (
        <ul className="divide-y divide-[#FFF1D6]/10">
          {found.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 text-sm first:pt-0">
              <span className="min-w-48 flex-1">{f.text}</span>
              {f.performerId && <Button onClick={() => { const c = project.clips.find((k) => k.id === f.clipId); studio.select(f.performerId!, f.clipId ?? null); if (c) player.seek(c.start); onClose(); }}>Show me</Button>}
              {f.fix && <Button tone="main" onClick={() => studio.edit(f.fix!.run)}>{f.fix.label}</Button>}
            </li>
          ))}
        </ul>
      )}
      {found.some((f) => f.fix) && <p className="mt-3 text-xs text-[#FFF1D6]/65">A fix is one step. Undo takes it back.</p>}
    </Modal>
  );
}
