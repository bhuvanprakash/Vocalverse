"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, inputClass } from "@/lib/components/ui";
import { blankProject, type Project } from "@/lib/project/schema";
import { planToProject, ScenePlanSchema, TEMPLATES, type ScenePlan } from "@/lib/project/scene";
import { nightShift } from "@/lib/project/nightShift";
import { SHIFT_TAKES, withRecordings } from "@/lib/project/recorded";
import { createProject, studio, useStudio } from "@/lib/project/store";

import { lastTrain } from "@/lib/project/lastTrain";
import { readDraft, StoryFlow, type Draft } from "./StoryFlow";
import { Noticed, placeOf, SetPicker, SetPicture } from "./SetPicker";

const IDEAS = [
  "A haunted Indian post office at midnight where the stamps complain about slow delivery",
  "A rainy street where an autorickshaw and a streetlight argue about the meter, in Hindi",
  "A pressure cooker's farewell speech on a tiny stage, with a jealous tawa",
];

const WAYS = ["script", "document", "voice", "describe", "example"] as const;
type Way = (typeof WAYS)[number];

/** Describe a world, see the whole plan, change it, and only then spend anything on voices. */
export function NewProject({ first }: { first?: string }) {
  const router = useRouter();
  const live = useStudio((s) => s.live);
  const [brief, setBrief] = useState("");
  const [plan, setPlan] = useState<ScenePlan | null>(TEMPLATES.find((t) => t.id === first)?.plan ?? null);
  const [by, setBy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [way, setWay] = useState<Way | null>(WAYS.find((w) => w === first) ?? null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [resume, setResume] = useState<Draft | undefined>();

  useEffect(() => { void studio.checkLive(); setDraft(readDraft()); }, []);

  const start = async (p: Project) => {
    try {
      router.push(`/studio/${await createProject(p)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the project.");
    }
  };
  const write = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/studio/scene", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brief }) });
      const json = (await res.json().catch(() => ({}))) as { plan?: unknown; castBy?: string; error?: string };
      if (!res.ok) throw new Error(json.error ?? "The planner failed.");
      setPlan(ScenePlanSchema.parse(json.plan));
      setBy(json.castBy ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The planner failed.");
    } finally {
      setBusy(false);
    }
  };

  if (plan) {
    const line = (i: number, change: Partial<ScenePlan["timeline"][number]> | null) =>
      setPlan({ ...plan, timeline: plan.timeline.flatMap((t, k) => (k !== i ? [t] : change ? [{ ...t, ...change }] : [])) });
    return (
      <section aria-label="Scene plan" className="space-y-5">
        <div>
          <input aria-label="Title" className="w-full bg-transparent font-display text-3xl font-bold focus:outline-none" value={plan.title} maxLength={80} onChange={(e) => setPlan({ ...plan, title: e.target.value })} />
          <p className="text-sm text-[#FFF1D6]/70">{by && `Written by ${by}. `}Nothing has been voiced yet, so change anything.</p>
          <div className="mt-3 w-56"><SetPicker value={{ environment: plan.environment, world: plan.world ?? null }} story={[brief, plan.title, ...plan.performers.map((p) => `${p.name} ${p.object}`), ...plan.timeline.map((t) => t.text)].join("\n")} onChange={(set) => setPlan({ ...plan, ...set })} /></div>
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {plan.performers.map((p, i) => <li key={i}><b>{p.name}</b> <span className="text-[#FFF1D6]/65">{[p.object, p.personality, p.emotion].filter(Boolean).join(", ")}</span></li>)}
        </ul>
        <ol className="space-y-2">
          {plan.timeline.map((t, i) => (
            <li key={i} className="grid grid-cols-[7rem_1fr_auto] items-start gap-2 max-sm:grid-cols-[1fr_auto]">
              <span className="pt-2 text-xs font-bold text-[#FFCA58] max-sm:col-span-2 max-sm:pt-0">{t.performer}{t.loop ? " (background)" : t.kind === "foley" ? " (sound)" : ""}</span>
              <textarea aria-label={`Line ${i + 1}`} rows={Math.ceil(t.text.length / 70)} maxLength={300} className={inputClass} value={t.text} onChange={(e) => line(i, { text: e.target.value })} />
              <Button tone="quiet" aria-label={`Cut line ${i + 1}`} disabled={plan.timeline.length < 2} onClick={() => line(i, null)}>Cut</Button>
            </li>
          ))}
        </ol>
        {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <Button tone="main" disabled={!plan.title.trim() || plan.timeline.some((t) => !t.text.trim())} onClick={() => void start(planToProject(plan, brief))}>Build this world</Button>
          <Button onClick={() => setPlan(null)}>Back</Button>
          <p className="self-center text-xs text-[#FFF1D6]/60">Next you can voice all {plan.timeline.length} lines, one Bulbul request each.</p>
        </div>
      </section>
    );
  }

  if (way === "script" || way === "document" || way === "voice") return <><StoryFlow way={way} live={live} start={resume} onBuild={(p) => void withRecordings(p).then(start)} onBack={() => { setWay(null); setResume(undefined); setDraft(readDraft()); }} />{error && <p role="alert" className="mt-3 text-sm text-[#FF8B92]">{error}</p>}</>;

  const ways = [
    { id: "describe", name: "Describe a world", note: live ? "A sentence or a whole page. The more you write, the more is on stage." : "Needs live Sarvam access on the server." },
    { id: "document", name: "Upload a story", note: "A PDF, or a photo of a page. Handwriting too." },
    { id: "script", name: "Paste a script", note: "Dialogue, a screenplay or plain prose." },
    { id: "voice", name: "Tell your story", note: "Say it out loud, in your own language." },
    { id: "example", name: "Start with a template", note: "Written scenes you can take apart." },
    { id: "empty", name: "Start empty", note: "Cast it yourself." },
  ] as const;
  const open = (d: Draft) => { setResume(d); setWay(d.source.from === "paste" ? "script" : d.source.from); };
  return (
    <section aria-label="Start a world" className="space-y-8">
      {draft && (
        <div className="flex flex-wrap items-center gap-3 rounded-md bg-[#2A2F57] px-4 py-3">
          <p className="min-w-0 flex-1 text-sm">You stopped halfway through <b>{draft.story?.title || `“${draft.source.paragraphs[0].text.slice(0, 40)}”`}</b>.</p>
          <Button tone="main" onClick={() => open(draft)}>Carry on</Button>
        </div>
      )}
      <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {ways.map((w) => (
          <li key={w.id} className="border-t border-[#FFF1D6]/12">
            <button type="button" aria-expanded={w.id === "describe" ? way === w.id : undefined} onClick={() => (w.id === "empty" ? void start(blankProject()) : setWay(way === w.id && w.id !== "example" ? null : w.id))} className="group w-full py-4 text-left focus-visible:outline-2 focus-visible:outline-[#FFCA58]">
              <span className={`block font-display text-2xl font-bold leading-tight group-hover:text-[#FFCA58] ${way === w.id ? "text-[#FFCA58]" : ""}`}>{w.name}</span>
              <span className="text-sm text-[#FFF1D6]/70">{w.note}</span>
            </button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
      {way === "describe" && (
        <form onSubmit={(e) => { e.preventDefault(); void write(); }} className="space-y-3">
          <label className="block">
            <span className="font-display text-xl font-bold">Describe a world</span>
            <textarea autoFocus className={`${inputClass} mt-2 p-3 text-base`} rows={5} minLength={8} maxLength={4000} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder={IDEAS[0]} />
          </label>
          <Noticed words={brief} />
          <div className="flex flex-wrap items-center gap-2">
            <Button tone="main" type="submit" disabled={!live || busy || brief.trim().length < 8}>{busy ? "Casting performers…" : "Write the scene"}</Button>
            {IDEAS.slice(1).map((idea) => <Button key={idea} tone="quiet" className="text-left font-normal" onClick={() => setBrief(idea)}>{idea}</Button>)}
          </div>
          {!live && <p className="text-sm text-[#FFCA58]">Writing new scenes needs live Sarvam access on the server. Scripts and examples work without it.</p>}
        </form>
      )}
      {(way === "example" || way === null) && (
        <ul aria-label="Templates" className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          <li className="flex flex-col items-start gap-2">
            <SetPicture of="station" />
            <span><b className="font-display text-xl">The Last Train to Platform Zero</b><br /><span className="text-sm text-[#FFF1D6]/70">A page of script, taken the whole way from paper to performance. Five characters and a jealous rain.</span></span>
            <Button onClick={() => { const t = lastTrain(); open({ ...t, by: "" }); }}>Open script</Button>
          </li>
          <li className="flex flex-col items-start gap-2">
            <SetPicture of="station" />
            <span><b className="font-display text-xl">Platform Zero: The Night Shift</b><br /><span className="text-sm text-[#FFF1D6]/70">The guided demo: five characters with histories, an event, and a second version to compare. {SHIFT_TAKES.length ? `${SHIFT_TAKES.length} of its 10 lines come recorded.` : "No recordings are included; voicing it takes 10 requests."}</span></span>
            <Button onClick={() => void withRecordings(nightShift()).then(start)}>Open demo</Button>
          </li>
          {TEMPLATES.map((t) => (
            <li key={t.id} className="flex flex-col items-start gap-2">
              <SetPicture of={placeOf({ environment: t.plan.environment, world: t.plan.world ?? null })} />
              <span><b className="font-display text-xl">{t.plan.title}</b><br /><span className="text-sm text-[#FFF1D6]/70">{t.note}</span></span>
              <Button onClick={() => { setPlan(t.plan); setBy(""); }}>Open script</Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
