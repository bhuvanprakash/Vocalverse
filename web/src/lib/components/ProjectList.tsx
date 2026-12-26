"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button, clock, inputClass, Modal } from "@/lib/components/ui";
import { db, deleteProject, duplicateProject, readProjects, storageUse, type Broken } from "@/lib/project/db";
import { download, fileName, packProject, unpackProject } from "@/lib/project/files";
import { projectEnd, type Project } from "@/lib/project/schema";
import { createProject } from "@/lib/project/store";
import { placeOf, SetPicture } from "@/lib/components/studio/SetPicker";

export function ProjectList() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [broken, setBroken] = useState<Broken[]>([]);
  const [doomed, setDoomed] = useState<{ id: string; name: string } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [use, setUse] = useState<Awaited<ReturnType<typeof storageUse>>>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const found = await readProjects();
      setProjects(found.projects);
      setBroken(found.broken);
      setUse(await storageUse());
    } catch (err) {
      setProjects([]);
      setError(err instanceof Error ? err.message : "Could not read your projects.");
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const act = async (work: () => Promise<unknown>) => {
    setError("");
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not work.");
    }
    await refresh();
  };
  const bring = (file: File) => act(async () => {
    const { project, audio } = unpackProject(await file.text());
    for (const [id, blob] of audio) if (!(await db.get<Blob>("audio", id))) await db.put("audio", blob, id);
    await createProject(project);
  });
  const mb = (n: number) => (n < 1e9 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e9).toFixed(1)} GB`);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/studio" className="rounded-md bg-[#FFCA58] px-4 py-2 text-sm font-bold text-[#15172B]">New world</Link>
        <label className="cursor-pointer rounded-md bg-[#2A2F57] px-4 py-2 text-sm font-bold focus-within:outline-2 focus-within:outline-[#FFCA58] hover:bg-[#363c6e]">
          Open a project file
          <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void bring(f); e.target.value = ""; }} />
        </label>
        {use && <span className="text-xs text-[#FFF1D6]/60">Using {mb(use.used)} of {mb(use.quota)}</span>}
      </div>
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
      {projects?.length === 0 && !broken.length && !error && <p className="text-[#FFF1D6]/75">Nothing here yet. Start a new world, or save Platform Zero after you reveal the cast.</p>}
      <ul className="divide-y divide-[#FFF1D6]/12">
        {projects?.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
            <SetPicture of={placeOf(p)} className="!w-28 max-sm:!w-20" />
            <div className="min-w-44 flex-1">
              {renaming?.id === p.id ? (
                <form onSubmit={(e) => { e.preventDefault(); const name = renaming.name.trim(); setRenaming(null); if (name) void act(() => db.put("projects", { ...p, name, updatedAt: new Date().toISOString() })); }}>
                  <input autoFocus aria-label="New name" className={inputClass} maxLength={80} value={renaming.name} onChange={(e) => setRenaming({ id: p.id, name: e.target.value })} onKeyDown={(e) => e.key === "Escape" && setRenaming(null)} />
                </form>
              ) : (
                <Link href={`/studio/${p.id}`} className="font-display text-xl font-bold hover:text-[#FFCA58]">{p.name}</Link>
              )}
              <p className="text-xs text-[#FFF1D6]/60">{p.performers.length} {p.performers.length === 1 ? "performer" : "performers"}, {clock(projectEnd(p))}, edited {new Date(p.updatedAt).toLocaleString()}</p>
            </div>
            <div className="flex flex-wrap gap-1">
              <Button tone="quiet" onClick={() => setRenaming({ id: p.id, name: p.name })}>Rename</Button>
              <Button tone="quiet" onClick={() => void act(() => duplicateProject(p))}>Duplicate</Button>
              <Button tone="quiet" onClick={() => void act(async () => download(await packProject(p, (id) => db.get<Blob>("audio", id)), `${fileName(p.name)}.vocalverse.json`))}>Export</Button>
              <Button tone="danger" onClick={() => setDoomed(p)}>Delete</Button>
            </div>
          </li>
        ))}
      </ul>
      {broken.length > 0 && (
        <section aria-label="Projects that cannot be opened" className="border-l-4 border-[#FF8B92] pl-4">
          <h2 className="font-display text-xl font-bold">These did not open</h2>
          <p className="text-sm text-[#FFF1D6]/75">Their data is still here. Download it before you delete anything.</p>
          <ul>
            {broken.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="min-w-56 flex-1 text-sm"><b>{b.name}</b><br /><span className="text-xs text-[#FFF1D6]/65">{b.why}</span></span>
                <Button onClick={() => download(new Blob([JSON.stringify(b.raw, null, 2)], { type: "application/json" }), `${fileName(b.name)}-damaged.json`)}>Download data</Button>
                <Button tone="danger" onClick={() => setDoomed(b)}>Delete</Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Modal title="Delete this world?" open={doomed !== null} onClose={() => setDoomed(null)}>
        <p className="mb-4 text-sm">“{doomed?.name}”, its versions and its audio will be removed from this browser. This cannot be undone.</p>
        <Button tone="danger" onClick={() => { const d = doomed!; setDoomed(null); void act(() => deleteProject(d.id)); }}>Delete it</Button>
      </Modal>
    </div>
  );
}
