"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, inputClass } from "@/lib/components/ui";
import { blankProject, type Project } from "@/lib/project/schema";
import { planToProject, ScenePlanSchema, TEMPLATES, type ScenePlan } from "@/lib/project/scene";
import { createProject, studio, useStudio } from "@/lib/project/store";

const IDEAS = [
  "A haunted Indian post office at midnight where the stamps complain about slow delivery",
  "A rainy street where an autorickshaw and a streetlight argue about the meter, in Hindi",
  "A pressure cooker's farewell speech on a tiny stage, with a jealous tawa",
];

/** Describe a world, see the whole plan, change it, and only then spend anything on voices. */
export function NewProject() {
  const router = useRouter();
  const live = useStudio((s) => s.live);
  const [brief, setBrief] = useState("");
  const [plan, setPlan] = useState<ScenePlan | null>(null);
  const [by, setBy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { void studio.checkLive(); }, []);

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
          <p className="text-sm text-[#FFF1D6]/70">{by && `Written by ${by}. `}Set: {plan.environment}. Nothing has been voiced yet, so change anything.</p>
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

  return (
    <section aria-label="Start a world" className="space-y-8">
      <form onSubmit={(e) => { e.preventDefault(); void write(); }} className="space-y-3">
        <label className="block">
          <span className="font-display text-xl font-bold">Describe a world</span>
          <textarea className={`${inputClass} mt-2 p-3 text-base`} rows={3} minLength={8} maxLength={1000} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder={IDEAS[0]} />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Button tone="main" type="submit" disabled={!live || busy || brief.trim().length < 8}>{busy ? "Casting performers…" : "Write the scene"}</Button>
          {IDEAS.slice(1).map((idea) => <Button key={idea} tone="quiet" className="text-left font-normal" onClick={() => setBrief(idea)}>{idea}</Button>)}
        </div>
        {!live && <p className="text-sm text-[#FFCA58]">Writing new scenes needs live Sarvam access on the server. The ready-made scenes below work without it.</p>}
        {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
      </form>
      <div>
        <h2 className="mb-3 font-display text-xl font-bold">Or start from a script</h2>
        <ul className="divide-y divide-[#FFF1D6]/12 border-y border-[#FFF1D6]/12">
          {TEMPLATES.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-4 py-3">
              <span><b>{t.plan.title}</b><br /><span className="text-sm text-[#FFF1D6]/70">{t.note}</span></span>
              <Button onClick={() => { setPlan(t.plan); setBy(""); }}>Open script</Button>
            </li>
          ))}
          <li className="flex items-center justify-between gap-4 py-3">
            <span><b>Empty stage</b><br /><span className="text-sm text-[#FFF1D6]/70">Cast it yourself.</span></span>
            <Button onClick={() => void start(blankProject())}>Start empty</Button>
          </li>
        </ul>
      </div>
    </section>
  );
}
