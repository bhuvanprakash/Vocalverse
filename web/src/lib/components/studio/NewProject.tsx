"use client";

import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, FileUp, Mic, ScrollText, Users, type LucideIcon } from "lucide-react";
import { Wave } from "@/lib/components/playground/Wave";
import { Button, inputClass } from "@/lib/components/ui";
import { type Project } from "@/lib/project/schema";
import { planToProject, ScenePlanSchema, TEMPLATES, type ScenePlan } from "@/lib/project/scene";
import { nightShift } from "@/lib/project/nightShift";
import { loadTake, SHIFT_TAKES, withRecordings } from "@/lib/project/recorded";
import { createProject, studio, useStudio } from "@/lib/project/store";

import { lastTrain } from "@/lib/project/lastTrain";
import { EmptyStage } from "./EmptyStage";
import { Backdrop, GLASS, Heading } from "./Room";
import { stepBack, useArrived, useSkipGone, useStep } from "./useStep";
import { readDraft, StoryFlow, type Draft } from "./StoryFlow";
import { matchStory, Noticed, placeOf, SetPicker, SetPicture } from "./SetPicker";
import { api } from "@/lib/api";

const IDEAS = [
  { name: "A haunted post office", text: "A haunted Indian post office at midnight where the stamps complain about slow delivery" },
  { name: "An autorickshaw in an argument", text: "A rainy street where an autorickshaw and a streetlight argue about the meter, in Hindi" },
  { name: "A cooker's farewell", text: "A pressure cooker's farewell speech in an old kitchen, with a jealous tawa" },
];

const WAYS = ["script", "document", "voice", "empty"] as const;
type Way = (typeof WAYS)[number];
const OTHERS: { id: Way; name: string; note: string; Icon: LucideIcon }[] = [
  { id: "document", name: "Upload a story", note: "A PDF, or a photo of a page. Handwriting too.", Icon: FileUp },
  { id: "script", name: "Paste a script", note: "Dialogue, a screenplay or plain prose.", Icon: ScrollText },
  { id: "voice", name: "Tell your story", note: "Say it out loud, in your own language.", Icon: Mic },
  { id: "empty", name: "Start empty", note: "An empty stage. Cast it yourself.", Icon: Users },
];

const listed = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);

/** Describe a world, see the whole plan, change it, and only then spend anything on voices. */
export function NewProject({ first }: { first?: string }) {
  const router = useRouter();
  const live = useStudio((s) => s.live);
  const [brief, setBrief] = useState("");
  const [plan, setPlan] = useState<ScenePlan | null>(TEMPLATES.find((t) => t.id === first)?.plan ?? null);
  const [by, setBy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [checked, setChecked] = useState(false);
  const words = useDeferredValue(brief.trim());
  const place = useMemo(() => (words.length < 8 ? null : matchStory(words)), [words]);
  const page = useMemo(() => lastTrain(), []);
  const [way, setWay] = useState<Way | null>(WAYS.find((w) => w === first) ?? null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [resume, setResume] = useState<Draft | undefined>();

  useEffect(() => { void studio.checkLive().finally(() => setChecked(true)); setDraft(readDraft()); }, []);
  // What opens takes the place of a long page, so it is read from its beginning.
  useArrived(plan !== null || way !== null);
  useStep(1, plan !== null || way !== null, () => { setPlan(null); setWay(null); setResume(undefined); setDraft(readDraft()); });
  useSkipGone();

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
      const res = await api("/api/studio/scene", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brief }) });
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
        <Backdrop of={placeOf({ environment: plan.environment, world: plan.world ?? null })} />
        <button type="button" onClick={stepBack} className="-ml-2 inline-flex min-h-10 items-center gap-2 rounded-md px-2 text-sm font-bold text-[#FFCA58] hover:bg-[#0E1020]/60 focus-visible:outline-2 focus-visible:outline-[#FFCA58]"><ArrowLeft className="h-4 w-4" aria-hidden />Back</button>
        <h1 className="sr-only">Check the script</h1>
        <div className={`${GLASS} p-4 sm:p-6`}>
          <input aria-label="Title" className="w-full bg-transparent font-display text-3xl font-extrabold focus:outline-none sm:text-5xl" value={plan.title} maxLength={80} onChange={(e) => setPlan({ ...plan, title: e.target.value })} />
          <p className="text-sm text-[#FFF1D6]/70">{by && `Written by ${by}. `}Nothing has been voiced yet, so change anything.</p>
          <div className="mt-3 w-56"><SetPicker value={{ environment: plan.environment, world: plan.world ?? null }} story={[brief, plan.title, ...plan.performers.map((p) => `${p.name} ${p.object}`), ...plan.timeline.map((t) => t.text)].join("\n")} onChange={(set) => setPlan({ ...plan, ...set })} /></div>
        <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {plan.performers.map((p, i) => <li key={i}><b>{p.name}</b> <span className="text-[#FFF1D6]/65">{[p.object, p.personality, p.emotion].filter(Boolean).join(", ")}</span></li>)}
        </ul>
        </div>
        <ol className={`${GLASS} space-y-2 p-4 sm:p-6`}>
          {plan.timeline.map((t, i) => (
            <li key={i} className="grid grid-cols-[7rem_1fr_auto] items-start gap-2 max-sm:grid-cols-[1fr_auto]">
              <span className="pt-2 text-xs font-bold text-[#FFCA58] max-sm:col-span-2 max-sm:pt-0">{t.performer}{t.loop ? " (background)" : t.kind === "foley" ? " (sound)" : ""}</span>
              <textarea aria-label={`Line ${i + 1}`} rows={Math.ceil(t.text.length / 70)} maxLength={300} className={inputClass} value={t.text} onChange={(e) => line(i, { text: e.target.value })} />
              <Button tone="quiet" aria-label={`Cut line ${i + 1}`} disabled={plan.timeline.length < 2} onClick={() => line(i, null)}>Cut</Button>
            </li>
          ))}
        </ol>
        {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
        <div className={`${GLASS} sticky bottom-3 z-10 flex flex-wrap items-center gap-3 !bg-[#0E1020]/90 p-3 sm:px-6`}>
          <Button tone="main" className="!min-h-11 !px-5 !text-sm" disabled={!plan.title.trim() || plan.timeline.some((t) => !t.text.trim())} onClick={() => void start(planToProject(plan, brief))}>Build this world</Button>
          <p className="self-center text-xs text-[#FFF1D6]/60">Next you can voice all {plan.timeline.length} lines, one Bulbul request each.</p>
        </div>
      </section>
    );
  }

  if (way === "empty") return <><EmptyStage onBuild={(p) => void start(p)} onBack={stepBack} />{error && <p role="alert" className="mt-3 text-sm text-[#FF8B92]">{error}</p>}</>;
  if (way === "script" || way === "document" || way === "voice") return <><StoryFlow way={way} live={live} start={resume} onBuild={(p) => void withRecordings(p).then(start)} onBack={stepBack} />{error && <p role="alert" className="mt-3 text-sm text-[#FF8B92]">{error}</p>}</>;

  const open = (d: Draft) => { setResume(d); setWay(d.source.from === "paste" ? "script" : d.source.from); };
  return (
    <section aria-label="Start a world" className="space-y-8">
      <Backdrop of={place ? placeOf(place) : null} />
      <Heading title="What would you like to bring to life?" />
      {draft && (
        <div className="flex flex-wrap items-center gap-3 rounded-md bg-[#2A2F57] px-4 py-3">
          <p className="min-w-0 flex-1 text-sm">You stopped halfway through <b>{draft.story?.title || `“${draft.source.paragraphs[0].text.slice(0, 40)}”`}</b>.</p>
          <Button tone="main" onClick={() => open(draft)}>Carry on</Button>
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); void write(); }} className={`${GLASS} p-4 sm:p-8`}>
        <label className="block">
          <span className="font-display text-2xl font-bold sm:text-3xl">Describe a world</span>
          <span className="mt-1 block max-w-xl text-[#FFF1D6]/85">A sentence or a whole page. You see the cast and every line before anything is voiced.</span>
          <textarea
            autoFocus={first === "describe"} className={`${inputClass} mt-5 !bg-[#0E1020]/85 p-4 !text-lg leading-relaxed`} rows={4} minLength={8} maxLength={4000} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder={IDEAS[0].text}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
          />
        </label>
        <div className="mt-3 min-h-10">
          {place ? <Noticed words={brief} /> : (
            <div role="group" aria-label="Ideas" className="flex flex-wrap gap-2">{IDEAS.map((k) => <Button key={k.name} className="!min-h-10" onClick={() => setBrief(k.text)}>{k.name}</Button>)}</div>
          )}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button tone="main" type="submit" className="!min-h-12 !px-6 !text-base" disabled={!live || busy || brief.trim().length < 8}>{busy ? "Casting performers…" : "Write the scene"}</Button>
          {brief && !busy && <Button tone="quiet" className="!min-h-11" onClick={() => setBrief("")}>Clear</Button>}
          {checked && !live && <p className="text-sm text-[#FFCA58]">Writing new scenes needs live Sarvam access on the server. Everything below works without it.</p>}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-[#FF8B92]">{error}</p>}
      </form>

      <ul aria-label="Other ways to start" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {OTHERS.map(({ id, name, note, Icon }) => (
          <li key={id}>
            <button type="button" onClick={() => setWay(id)} className="group flex h-full w-full items-start gap-3 rounded-xl bg-[#0E1020]/70 p-4 text-left ring-1 ring-[#FFF1D6]/12 backdrop-blur-md transition-colors hover:bg-[#2A2F57]/90 focus-visible:outline-2 focus-visible:outline-[#FFCA58]">
              <Icon className="mt-0.5 h-6 w-6 shrink-0 text-[#FFCA58]" aria-hidden />
              <span><span className="block font-display text-lg font-bold leading-tight">{name}</span><span className="mt-1 block text-sm text-[#FFF1D6]/75">{note}</span></span>
            </button>
          </li>
        ))}
      </ul>

      <div className="pt-6">
        <h2 className="font-display text-3xl font-extrabold leading-tight">Or open a finished scene</h2>
        <p className="mt-2 max-w-xl text-[#FFF1D6]/75">Take one apart, change any line, and make it yours.</p>
        <ul aria-label="Featured scenes" className="mt-6 grid gap-5 lg:grid-cols-2">
          <li className="relative isolate flex min-h-[24rem] flex-col items-start justify-end gap-3 overflow-hidden rounded-2xl p-5 sm:p-6">
            <span aria-hidden className="absolute inset-0 -z-10"><img src="/sets/station.jpg" alt="" className="h-full w-full object-cover" /><span className="absolute inset-0 bg-[linear-gradient(0deg,#0E1020f7_35%,#0E1020d9_58%,#0E102000_85%)]" /></span>
            <b className="font-display text-2xl leading-tight">Platform Zero: The Night Shift</b>
            <p className="text-sm text-[#FFF1D6]/85">A train goes on strike, and a pigeon takes the job. {SHIFT_TAKES.length ? `${SHIFT_TAKES.length} of its 10 lines are already recorded, so you can press play straight away.` : "No recordings are included; voicing it takes 10 requests."}</p>
            {SHIFT_TAKES.some((t) => t.id === "night-3") && <div className="w-full"><p className="mb-2 text-sm font-semibold">Raghu the train: “बस। आज से मैं छुक छुक नहीं करूँगा।”</p><Wave id="take-night-3" label="Raghu's line" load={() => loadTake("night-3")} onError={setError} /></div>}
            <Button tone="main" className="!min-h-11 !px-5" onClick={() => void withRecordings(nightShift()).then(start)}>Open demo</Button>
          </li>
          <li className="flex min-h-[24rem] flex-col items-start justify-end gap-3 overflow-hidden rounded-2xl bg-[#1C2040] p-5 sm:p-6">
            <div aria-hidden className="relative -mt-10 w-full flex-1 basis-40 overflow-hidden">
              <div className="absolute inset-x-4 top-4 min-h-full -rotate-2 space-y-2 rounded-sm bg-[#FFF1D6] px-6 pb-6 pt-10 font-serif text-[0.9rem] leading-snug text-[#15172B] sm:inset-x-10">{page.source.paragraphs.slice(0, 9).map((q) => <p key={q.id}>{q.text}</p>)}</div>
              <span className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#1C2040] to-transparent" />
            </div>
            <b className="font-display text-2xl leading-tight">The Last Train to Platform Zero</b>
            <p className="text-sm text-[#FFF1D6]/85">See how a page of story becomes a play. {page.story.characters.length} voices, and a rain that gets jealous.</p>
            <Button className="!min-h-11 !px-5" onClick={() => open({ ...page, by: "" })}>Open script</Button>
          </li>
        </ul>
        <ul aria-label="Templates" className="mt-10 grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
          {[...TEMPLATES.slice(1), TEMPLATES[0]].map((t, i) => (
            // The first is twice as wide, so that eleven fill four rows. The station comes last: two pictures of it are right above.
            <li key={t.id} className={`group relative flex flex-col items-start ${i ? "" : "lg:col-span-2"}`}>
              <span className="block w-full overflow-hidden rounded-xl"><SetPicture of={placeOf({ environment: t.plan.environment, world: t.plan.world ?? null })} className={`!rounded-none transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none ${i ? "" : "lg:aspect-[16.4/4.95]"}`} /></span>
              <b className="mt-3 font-display text-xl leading-tight group-hover:text-[#FFCA58]">{t.plan.title}</b>
              <p className="mt-1 text-sm text-[#FFF1D6]/85">{t.note}</p>
              <p className="mb-3 mt-1 text-sm text-[#FFF1D6]/65">{t.plan.timeline.length} lines for {listed(t.plan.performers.map((p) => p.object))}.</p>
              {/* The whole card opens it. */}
              <Button className="mt-auto after:absolute after:inset-0" aria-label={`Open script: ${t.plan.title}`} onClick={() => { setPlan(t.plan); setBy(""); }}>Open script</Button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
