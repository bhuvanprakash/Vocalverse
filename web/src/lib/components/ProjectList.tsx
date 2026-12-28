"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clapperboard, Copy, Download, FolderOpen, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { player } from "@/lib/audio/player";
import { assetBuffers, loadAssets } from "@/lib/project/assets";
import { nightShift } from "@/lib/project/nightShift";
import { withRecordings } from "@/lib/project/recorded";
import { TEMPLATES } from "@/lib/project/scene";
import { Button, inputClass, Modal, Select } from "@/lib/components/ui";
import { db, deleteProject, duplicateProject, glimpseKey, readProjects, storageUse, type Broken } from "@/lib/project/db";
import { download, fileName, packProject, unpackProject, unzip, zip } from "@/lib/project/files";
import { projectEnd, type Project } from "@/lib/project/schema";
import { createProject, useStudio } from "@/lib/project/store";
import { placeOf, SetPicture } from "@/lib/components/studio/SetPicker";
import { subtitleAt } from "@/lib/project/reel";
import { SceneMap } from "./SceneMap";

const ORDER = { edited: "Last edited", name: "Name", unvoiced: "Most left to voice" };
const unvoiced = (p: Project) => p.clips.filter((c) => !c.assetId || c.stale).length;
const lasts = (s: number) => (s < 60 ? `${Math.round(s)} seconds` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
function ago(iso: string): string {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} minutes ago`;
  if (s < 86_400) return `${many(Math.round(s / 3600), "hour")} ago`;
  return `on ${new Date(iso).toLocaleDateString([], { day: "numeric", month: "long" })}`;
}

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
  const head = useRef<HTMLSpanElement>(null);
  const [order, setOrder] = useState<keyof typeof ORDER>("edited");
  const [saying, setSaying] = useState<{ who: string; text: string } | null>(null);
  /** The stage as each world was left, where it has been opened since that was kept. */
  const [seen, setSeen] = useState<Record<string, string>>({});
  useEffect(() => () => Object.values(seen).forEach((u) => URL.revokeObjectURL(u)), [seen]);
  const [packing, setPacking] = useState(false);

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
    const p = projects?.find((q) => q.id === playing);
    if (!p) return;
    const end = projectEnd(p) || 1;
    let raf = 0, now: string | undefined;
    const draw = () => {
      if (head.current) head.current.style.left = `${Math.min(100, (player.position / end) * 100)}%`;
      const c = subtitleAt(p, player.position);
      if (c?.id !== now) { now = c?.id; setSaying(c ? { who: p.performers.find((a) => a.id === c.performerId)?.name ?? "", text: c.text } : null); }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(raf); setSaying(null); };
  }, [playing, projects]);
  const listen = async (p: Project, from?: number) => {
    if (playing === p.id && from !== undefined) return player.seek(from);
    player.pause();
    player.seek(from ?? 0);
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
      const pictures = await Promise.all(found.projects.map(async (p) => [p.id, await db.get<Blob>("audio", glimpseKey(p.id)).catch(() => undefined)] as const));
      setSeen(Object.fromEntries(pictures.flatMap(([id, b]) => (b ? [[id, URL.createObjectURL(b)]] : []))));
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
  const bring = (files: Iterable<File>) => act(async () => {
    for (const file of [...files]) {
      const packed = /\.zip$/i.test(file.name) ? unzip(new Uint8Array(await file.arrayBuffer())).filter((f) => f.name.endsWith(".vocalverse.json")).map((f) => new TextDecoder().decode(f.data)) : [await file.text()];
      if (!packed.length) throw new Error("There is no VOCALVERSE project in that file.");
      for (const text of packed) {
        const { project, audio } = unpackProject(text);
        for (const [id, blob] of audio) if (!(await db.get<Blob>("audio", id))) await db.put("audio", blob, id);
        await createProject(project);
      }
    }
  });
  const pack = (p: Project) => packProject(p, (id) => db.get<Blob>("audio", id));
  const backUp = async () => {
    setPacking(true);
    await act(async () => {
      const files: { name: string; data: Uint8Array }[] = [];
      for (const [n, p] of projects!.entries()) files.push({ name: `${String(n + 1).padStart(2, "0")}-${fileName(p.name)}.vocalverse.json`, data: new Uint8Array(await (await pack(p)).arrayBuffer()) });
      download(zip(files), `vocalverse-worlds-${new Date().toISOString().slice(0, 10)}.zip`);
    });
    setPacking(false);
  };
  const mb = (n: number) => (n < 1e9 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e9).toFixed(1)} GB`);

  const demo = () => act(async () => { router.push(`/studio/${await createProject(await withRecordings(nightShift()))}`); });
  const words = find.trim().toLowerCase();
  const shown = projects?.filter((p) => !words || [p.name, p.brief, ...p.performers.flatMap((a) => [a.name, a.object])].join(" ").toLowerCase().includes(words)).sort((a, b) => (order === "name" ? a.name.localeCompare(b.name) : order === "unvoiced" ? unvoiced(b) - unvoiced(a) : 0));

  return (
    <div
      className={`space-y-8 rounded-lg ${over ? "outline-2 outline-offset-8 outline-dashed outline-[#FFCA58]" : ""}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) void bring(e.dataTransfer.files); }}
    >
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/studio" className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[#FFCA58] px-5 font-bold text-[#15172B] hover:bg-[#ffd985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFF1D6]"><Plus className="h-5 w-5" aria-hidden />New world</Link>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md bg-[#2A2F57] px-4 text-sm font-bold focus-within:outline-2 focus-within:outline-[#FFCA58] hover:bg-[#363c6e]">
          <FolderOpen className="h-4 w-4" aria-hidden />Open a project file
          <input type="file" multiple accept="application/json,.json,application/zip,.zip" className="sr-only" onChange={(e) => { const f = [...(e.target.files ?? [])]; if (f.length) void bring(f); e.target.value = ""; }} />
        </label>
        {(projects?.length ?? 0) > 3 && (
          <div className="flex flex-wrap gap-3 sm:ml-auto">
            <input type="search" aria-label="Find a world" placeholder="Find by name or performer" className={`${inputClass} !w-60`} value={find} onChange={(e) => setFind(e.target.value)} />
            <Select aria-label="Sort by" className={`${inputClass} !w-44`} value={order} options={(Object.keys(ORDER) as (keyof typeof ORDER)[]).map((k) => ({ value: k, label: ORDER[k] }))} onChange={setOrder} />
          </div>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
      {words && shown?.length === 0 && <p className="text-[#FFF1D6]/75">No world matches “{find.trim()}”.</p>}
      <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {shown?.map((p, i) => {
          const left = unvoiced(p), voiced = p.clips.length - left, on = playing === p.id;
          // The one you were last in leads.
          const lead = i === 0 && !words && order === "edited";
          const first = p.clips.filter((c) => c.kind === "dialogue" && c.text).sort((a, b) => a.start - b.start)[0];
          const line = on ? saying : lead && first ? { who: p.performers.find((a) => a.id === first.performerId)?.name ?? "", text: first.text } : null;
          const most = lead ? 8 : 4;
          return (
            <li key={p.id} className={`min-w-0 ${lead ? "rounded-2xl bg-[#1C2040] sm:col-span-2 lg:col-span-3 lg:grid lg:grid-cols-[1.5fr_1fr]" : "flex flex-col"}`}>
              <div className={`group relative isolate overflow-hidden rounded-xl ${lead ? "lg:rounded-r-none" : ""}`}>
                <Link href={`/studio/${p.id}`} aria-label={`Open ${p.name}`} className="block h-full focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#FFCA58]">
                  {seen[p.id] ? <img src={seen[p.id]} alt="" data-glimpse className="aspect-[8/5] h-full w-full object-cover" /> : <SetPicture of={placeOf(p)} className="h-full !rounded-none" />}
                </Link>
                {(voiced > 0 || line) && <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#0E1020e6] to-transparent" />}
                <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center gap-3">
                  {voiced > 0 && (
                    <button type="button" aria-label={on ? `Pause ${p.name}` : `Play ${p.name}`} onClick={() => void listen(p)} className="pointer-events-auto grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#FFCA58] text-[#15172B] shadow-lg hover:bg-[#ffd985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFF1D6]">
                      {on ? <Pause className="h-5 w-5" aria-hidden /> : <Play className="h-5 w-5 translate-x-px" aria-hidden />}
                    </button>
                  )}
                  {line && <p className="min-w-0 text-sm leading-snug"><span className="block text-xs font-bold text-[#FFCA58]">{line.who}</span><span className="line-clamp-2">{line.text}</span></p>}
                </div>
              </div>
              <div className={lead ? "flex min-w-0 flex-col p-4 sm:p-6" : "flex flex-1 flex-col pt-3"}>
                {renaming?.id === p.id ? (
                  <form onSubmit={(e) => { e.preventDefault(); const name = renaming.name.trim(); setRenaming(null); if (name) void act(() => db.put("projects", { ...p, name, updatedAt: new Date().toISOString() })); }}>
                    <input autoFocus aria-label="New name" className={inputClass} maxLength={80} value={renaming.name} onChange={(e) => setRenaming({ id: p.id, name: e.target.value })} onKeyDown={(e) => e.key === "Escape" && setRenaming(null)} />
                  </form>
                ) : (
                  <Link href={`/studio/${p.id}`} className={`break-words font-display font-bold leading-tight hover:text-[#FFCA58] focus-visible:outline-2 focus-visible:outline-[#FFCA58] ${lead ? "text-2xl sm:text-3xl" : "text-xl"}`}>{p.name}</Link>
                )}
                <p className="mt-1 text-sm text-[#FFF1D6]/75">{p.clips.length > 0 && `${lasts(projectEnd(p))}, ${many(p.clips.length, "line")}${p.variations.length > 1 ? `, ${p.variations.length} versions` : ""}. `}Edited {ago(p.updatedAt)}.</p>
                {p.performers.length > 0 && <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#FFF1D6]/85">{p.performers.slice(0, most).map((a) => <span key={a.id} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: a.color }} aria-hidden />{a.name}</span>)}{p.performers.length > most && <span>and {p.performers.length - most} more</span>}</p>}
                <div className="mt-3"><SceneMap project={p} head={on ? head : undefined} onSeek={voiced > 0 ? (t) => void listen(p, t) : undefined} /></div>
                <p className={`mt-2 text-sm font-semibold ${left || !p.clips.length ? "text-[#FFCA58]" : "text-[#54D6A5]"}`}>{!p.clips.length ? "The stage is still empty." : !left ? "Every line is voiced." : voiced ? `${many(left, "line")} left to voice.` : "Nobody has a voice yet."}</p>
                <div className={`flex flex-wrap items-center gap-2 pt-3 ${lead ? "lg:mt-auto" : "mt-auto"}`}>
                  <Link href={`/studio/${p.id}`} className={`inline-flex min-h-10 items-center rounded-md px-4 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFF1D6] ${lead ? "bg-[#FFCA58] text-[#15172B] hover:bg-[#ffd985]" : "bg-[#2A2F57] hover:bg-[#363c6e]"}`}>{!p.clips.length ? "Cast it" : left ? "Open to voice it" : "Open"}</Link>
                  {voiced > 0 && <Link href={`/studio/${p.id}#watch`} className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-2.5 text-sm font-bold text-[#FFCA58] hover:bg-[#FFF1D6]/10 focus-visible:outline-2 focus-visible:outline-[#FFCA58]"><Clapperboard className="h-4 w-4" aria-hidden />Watch</Link>}
                  <span className="ml-auto flex">
                    {([["Rename", Pencil, () => setRenaming({ id: p.id, name: p.name })], ["Duplicate", Copy, () => void act(() => duplicateProject(p))], ["Export", Download, () => void act(async () => download(await pack(p), `${fileName(p.name)}.vocalverse.json`))], ["Delete", Trash2, () => { if (on) player.pause(); setDoomed(p); }]] as const).map(([name, Icon, does]) => (
                      <Button key={name} tone="quiet" className={`!min-h-10 !px-2.5 ${name === "Delete" ? "hover:!text-[#FF8B92]" : ""}`} aria-label={name} title={name === "Export" ? "Export as a file, with its audio" : name} onClick={does}><Icon className="h-4 w-4" aria-hidden /></Button>
                    ))}
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {projects && projects.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#FFF1D6]/12 pt-5 text-sm text-[#FFF1D6]/75">
          <p className="max-w-lg">Your worlds live only in this browser. Clearing its data deletes them, so keep a copy of what matters.{use && ` They use ${mb(use.used)} of ${mb(use.quota)}.`}</p>
          <Button className="!min-h-10" disabled={packing} onClick={() => void backUp()}><Download className="h-4 w-4" aria-hidden />{packing ? "Packing…" : "Back up everything"}</Button>
        </div>
      )}
      {projects && projects.length < 3 && !words && (
        <section aria-label="Worlds to start from">
          <h2 className="font-display text-2xl font-bold">{projects.length ? "Start another" : "Nothing saved yet. Start from one of these."}</h2>
          <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <button type="button" onClick={() => void demo()} className="group text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFCA58]">
              <SetPicture of="station" className="!rounded-xl" />
              <span className="mt-2 block font-display text-lg font-bold leading-tight group-hover:text-[#FFCA58]">Platform Zero: The Night Shift</span>
              <span className="text-sm text-[#FFF1D6]/75">Comes with its voices, so it plays at once.</span>
            </button>
            {TEMPLATES.filter((t) => ["cooker", "haunted", "pirates"].includes(t.id)).map((t) => (
              <Link key={t.id} href={`/studio?start=${t.id}`} className="group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFCA58]">
                <SetPicture of={placeOf({ environment: t.plan.environment, world: t.plan.world ?? null })} className="!rounded-xl" />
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
