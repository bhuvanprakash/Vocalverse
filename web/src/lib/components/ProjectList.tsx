"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pause, Play } from "lucide-react";
import { player } from "@/lib/audio/player";
import { assetBuffers, loadAssets } from "@/lib/project/assets";
import { nightShift } from "@/lib/project/nightShift";
import { withRecordings } from "@/lib/project/recorded";
import { TEMPLATES } from "@/lib/project/scene";
import { Button, clock, inputClass, Modal } from "@/lib/components/ui";
import { db, deleteProject, duplicateProject, readProjects, storageUse, type Broken } from "@/lib/project/db";
import { download, fileName, packProject, unpackProject } from "@/lib/project/files";
import { projectEnd, type Project } from "@/lib/project/schema";
import { createProject, useStudio } from "@/lib/project/store";
import { placeOf, SetPicture } from "@/lib/components/studio/SetPicker";

export function ProjectList() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [broken, setBroken] = useState<Broken[]>([]);
  const [doomed, setDoomed] = useState<{ id: string; name: string } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [use, setUse] = useState<Awaited<ReturnType<typeof storageUse>>>(null);
  const [error, setError] = useState("");

  const router = useRouter();
  const [find, setFind] = useState("");
  const [playing, setPlaying] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const bar = useRef<HTMLSpanElement>(null);

  // The Studio's own player, so a card sounds exactly like the project does.
  useEffect(() => {
    player.onStateChange = () => { if (!player.playing) setPlaying(null); };
    return () => {
      player.pause();
      player.seek(0);
      player.onStateChange = () => useStudio.setState({ playing: player.playing });
    };
  }, []);
  useEffect(() => {
    if (!playing) return;
    const end = projectEnd(projects?.find((p) => p.id === playing) ?? { clips: [] });
    let raf = 0;
    const draw = () => { if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, player.position / (end || 1))})`; raf = requestAnimationFrame(draw); };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [playing, projects]);
  const listen = async (p: Project) => {
    player.pause();
    player.seek(0);
    if (playing === p.id) return;
    setError("");
    await loadAssets(p.clips.flatMap((c) => c.assetId ?? []));
    if (await player.play({ ...p, loop: null }, assetBuffers)) setPlaying(p.id);
    else setError("Your browser blocked sound. Press play again.");
  };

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

  const demo = () => act(async () => { router.push(`/studio/${await createProject(await withRecordings(nightShift()))}`); });
  const words = find.trim().toLowerCase();
  const shown = projects?.filter((p) => !words || [p.name, p.brief, ...p.performers.flatMap((a) => [a.name, a.object])].join(" ").toLowerCase().includes(words));

  return (
    <div
      className={`space-y-8 rounded-lg ${over ? "outline-2 outline-offset-8 outline-dashed outline-[#FFCA58]" : ""}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) void bring(f); }}
    >
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/studio" className="rounded-md bg-[#FFCA58] px-4 py-2 text-sm font-bold text-[#15172B] hover:bg-[#ffd985]">New world</Link>
        <label className="cursor-pointer rounded-md bg-[#2A2F57] px-4 py-2 text-sm font-bold focus-within:outline-2 focus-within:outline-[#FFCA58] hover:bg-[#363c6e]">
          Open a project file
          <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void bring(f); e.target.value = ""; }} />
        </label>
        {(projects?.length ?? 0) > 3 && <input type="search" aria-label="Find a world" placeholder="Find by name or performer" className={`${inputClass} !w-60`} value={find} onChange={(e) => setFind(e.target.value)} />}
        {use && <span className="text-xs text-[#FFF1D6]/60">Using {mb(use.used)} of {mb(use.quota)}</span>}
      </div>
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
      {words && shown?.length === 0 && <p className="text-[#FFF1D6]/75">No world matches “{find.trim()}”.</p>}
      <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {shown?.map((p, i) => {
          const voiced = p.clips.filter((c) => c.assetId && !c.stale).length;
          // The one you were last in leads, when there is room for it.
          const lead = i === 0 && !words && shown.length !== 2;
          return (
            <li key={p.id} className={`min-w-0 ${lead ? "sm:col-span-2" : ""} ${lead && shown.length === 1 ? "lg:col-span-3 lg:grid lg:grid-cols-[1.6fr_1fr] lg:items-center lg:gap-8" : ""}`}>
              <div className="group relative overflow-hidden rounded-lg">
                <Link href={`/studio/${p.id}`} aria-label={`Open ${p.name}`} className="block focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#FFCA58]"><SetPicture of={placeOf(p)} className={`!rounded-none transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none ${lead ? "sm:!aspect-[16/7.4]" : ""}`} /></Link>
                {voiced > 0 && (
                  <button type="button" aria-label={playing === p.id ? `Pause ${p.name}` : `Play ${p.name}`} onClick={() => void listen(p)} className="absolute bottom-3 left-3 grid h-12 w-12 place-items-center rounded-full bg-[#FFCA58] text-[#15172B] shadow-lg hover:bg-[#ffd985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFF1D6]">
                    {playing === p.id ? <Pause className="h-5 w-5" aria-hidden /> : <Play className="h-5 w-5 translate-x-px" aria-hidden />}
                  </button>
                )}
                {playing === p.id && <span className="absolute inset-x-0 bottom-0 h-1 bg-[#0E1020]/70" aria-hidden><span ref={bar} className="block h-full origin-left bg-[#FFCA58]" style={{ transform: "scaleX(0)" }} /></span>}
              </div>
              <div className="pt-3">
                {renaming?.id === p.id ? (
                  <form onSubmit={(e) => { e.preventDefault(); const name = renaming.name.trim(); setRenaming(null); if (name) void act(() => db.put("projects", { ...p, name, updatedAt: new Date().toISOString() })); }}>
                    <input autoFocus aria-label="New name" className={inputClass} maxLength={80} value={renaming.name} onChange={(e) => setRenaming({ id: p.id, name: e.target.value })} onKeyDown={(e) => e.key === "Escape" && setRenaming(null)} />
                  </form>
                ) : (
                  <Link href={`/studio/${p.id}`} className={`font-display font-bold leading-tight hover:text-[#FFCA58] ${lead ? "text-2xl sm:text-3xl" : "text-xl"}`}>{p.name}</Link>
                )}
                <p className="mt-1 text-sm text-[#FFF1D6]/75">{clock(projectEnd(p))} long. {!p.clips.length ? "No lines yet." : voiced === p.clips.length ? "Every line is voiced." : `${voiced} of ${p.clips.length} lines voiced.`}</p>
                {p.performers.length > 0 && <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#FFF1D6]/80">{p.performers.slice(0, lead ? 8 : 4).map((a) => <span key={a.id} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: a.color }} aria-hidden />{a.name}</span>)}{p.performers.length > (lead ? 8 : 4) && <span>and {p.performers.length - (lead ? 8 : 4)} more</span>}</p>}
                <div className="-ml-2.5 mt-2 flex flex-wrap">
                  {voiced > 0 && <Link href={`/studio/${p.id}#watch`} className="inline-flex min-h-8 items-center rounded-md px-2.5 text-xs font-bold text-[#FFCA58] hover:bg-[#FFF1D6]/10 focus-visible:outline-2 focus-visible:outline-[#FFCA58]">Watch</Link>}
                  <Button tone="quiet" className="!px-2.5" onClick={() => setRenaming({ id: p.id, name: p.name })}>Rename</Button>
                  <Button tone="quiet" className="!px-2.5" onClick={() => void act(() => duplicateProject(p))}>Duplicate</Button>
                  <Button tone="quiet" className="!px-2.5" onClick={() => void act(async () => download(await packProject(p, (id) => db.get<Blob>("audio", id)), `${fileName(p.name)}.vocalverse.json`))}>Export</Button>
                  <Button tone="quiet" className="!px-2.5 !text-[#FF8B92]" onClick={() => { if (playing === p.id) player.pause(); setDoomed(p); }}>Delete</Button>
                </div>
                <p className="text-xs text-[#FFF1D6]/60">Edited {new Date(p.updatedAt).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {projects && projects.length < 3 && !words && (
        <section aria-label="Worlds to start from">
          <h2 className="font-display text-2xl font-bold">{projects.length ? "Start another" : "Nothing saved yet. Start from one of these."}</h2>
          <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <button type="button" onClick={() => void demo()} className="group text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFCA58]">
              <SetPicture of="station" />
              <span className="mt-2 block font-display text-lg font-bold leading-tight group-hover:text-[#FFCA58]">Platform Zero: The Night Shift</span>
              <span className="text-sm text-[#FFF1D6]/75">Comes with its voices, so it plays at once.</span>
            </button>
            {TEMPLATES.filter((t) => ["cooker", "haunted", "pirates"].includes(t.id)).map((t) => (
              <Link key={t.id} href={`/studio?start=${t.id}`} className="group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFCA58]">
                <SetPicture of={placeOf({ environment: t.plan.environment, world: t.plan.world ?? null })} />
                <span className="mt-2 block font-display text-lg font-bold leading-tight group-hover:text-[#FFCA58]">{t.plan.title}</span>
                <span className="text-sm text-[#FFF1D6]/75">{t.note}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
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
