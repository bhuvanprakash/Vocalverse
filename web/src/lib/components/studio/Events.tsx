"use client";

import React, { useEffect, useState } from "react";
import { Plus, Zap } from "lucide-react";
import { Button, Field, inputClass, Modal, Select, Slider } from "@/lib/components/ui";
import { player } from "@/lib/audio/player";
import { hasCycle, resolveEvents } from "@/lib/project/events";
import { newId, X, type EventAction, type Project, type SceneEvent, type Trigger } from "@/lib/project/schema";
import { studio, useStudio } from "@/lib/project/store";

const WHEN: { value: Trigger["on"]; label: string }[] = [
  { value: "time", label: "At a time" }, { value: "clip_start", label: "When a line starts" }, { value: "clip_end", label: "After a line ends" },
  { value: "region", label: "When someone reaches a spot" }, { value: "moves", label: "When someone starts moving" }, { value: "event", label: "After another event" }, { value: "user", label: "When I press a button" },
];
const DO: { value: EventAction["do"]; label: string }[] = [
  { value: "play", label: "Play a line" }, { value: "stop", label: "Stop someone" }, { value: "volume", label: "Change someone's volume" }, { value: "density", label: "Thicken or thin a background" }, { value: "move", label: "Move someone" },
];

/** Cause and effect, in the order it will really happen. */
export function Events({ project }: { project: Project }) {
  const playing = useStudio((s) => s.playing);
  const [editing, setEditing] = useState<SceneEvent | null>(null);
  const [, tick] = useState(0);
  const order = resolveEvents(project, player.firedEvents);
  const add = () => {
    const clip = project.clips[0];
    if (!clip) return studio.notify("Add a line first, so there is something to react to.", true);
    setEditing({ id: newId("event"), name: "New event", enabled: true, delay: 0, trigger: { on: "clip_end", clipId: clip.id }, actions: [{ do: "stop", performerId: project.performers[0].id, fade: 0.4 }] });
  };
  return (
    <div>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold">When this, then that</h3>
        <Button tone="quiet" onClick={add}><Plus className="h-3.5 w-3.5" aria-hidden />Event</Button>
      </div>
      {!order.length && <p className="text-xs text-[#FFF1D6]/65">Tell the director “When the train arrives, stop the rain”, or add one here.</p>}
      <ol className="divide-y divide-[#FFF1D6]/10">
        {order.map(({ event: e, at, why }) => (
          <li key={e.id} className="flex items-center gap-2 py-1.5">
            <button type="button" className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-[#FFCA58]" onClick={() => setEditing(e)}>
              <span className={`block truncate text-sm ${e.enabled ? "" : "opacity-50"}`}>{e.name}</span>
              <span className={`block text-xs ${at === null && e.trigger.on !== "user" && e.enabled ? "text-[#FFCA58]" : "text-[#FFF1D6]/60"}`}>{at === null ? why : `${at.toFixed(1)} s, ${why}`}</span>
            </button>
            {e.trigger.on === "user" && <Button disabled={!playing} aria-label={`Set off ${e.name}`} title={playing ? "Set it off now" : "Press play first"} onClick={() => { player.fire(e.id); tick((n) => n + 1); }}><Zap className="h-3.5 w-3.5" aria-hidden />Now</Button>}
          </li>
        ))}
      </ol>
      <Modal title="Event" open={editing !== null} onClose={() => setEditing(null)}>{editing && <Editor key={editing.id} seed={editing} project={project} onDone={() => setEditing(null)} />}</Modal>
    </div>
  );
}

function Editor({ seed, project, onDone }: { seed: SceneEvent; project: Project; onDone: () => void }) {
  const [e, setE] = useState(seed);
  const cast = project.performers.map((a) => ({ value: a.id, label: a.name }));
  const lines = project.clips.map((c) => ({ value: c.id, label: `${project.performers.find((a) => a.id === c.performerId)?.name}: ${c.text.slice(0, 40) || "sound"}` }));
  const others = project.events.filter((k) => k.id !== e.id).map((k) => ({ value: k.id, label: k.name }));
  const next: Project = { ...project, events: [...project.events.filter((k) => k.id !== e.id), e] };
  const loops = hasCycle(next);
  const exists = project.events.some((k) => k.id === e.id);
  const t = e.trigger;

  const setWhen = (on: Trigger["on"]) => {
    const made: Trigger | null =
      on === "time" ? { on, at: Math.round(player.position * 10) / 10 } : on === "clip_start" || on === "clip_end" ? { on, clipId: lines[0].value }
      : on === "region" ? { on, performerId: cast[0].value, from: -1, to: 1 } : on === "moves" ? { on, performerId: cast[0].value } : on === "event" ? (others[0] ? { on, eventId: others[0].value } : null) : { on: "user" };
    if (made) setE({ ...e, trigger: made });
  };
  const setDo = (i: number, a: EventAction | null) => setE({ ...e, actions: e.actions.flatMap((k, n) => (n !== i ? [k] : a ? [a] : [])) });
  const fresh = (kind: EventAction["do"]): EventAction =>
    kind === "play" ? { do: kind, clipId: lines[0].value } : kind === "stop" ? { do: kind, performerId: cast[0].value, fade: 0.4 } : kind === "volume" ? { do: kind, performerId: cast[0].value, value: 0.4, over: 1 } : kind === "density" ? { do: kind, performerId: cast[0].value, value: 2, over: 1 } : { do: kind, performerId: cast[0].value, x: 0, over: 2 };

  return (
    <form className="space-y-4" onSubmit={(ev) => { ev.preventDefault(); if (!loops && studio.edit(() => next)) onDone(); }}>
      <Field label="Name"><input required className={inputClass} maxLength={80} value={e.name} onChange={(ev) => setE({ ...e, name: ev.target.value })} /></Field>
      <fieldset className="space-y-2">
        <Field label="When"><Select value={t.on} options={WHEN.filter((w) => w.value !== "event" || others.length)} onChange={setWhen} /></Field>
        {t.on === "time" && <Slider label="Time" value={t.at} min={0} max={Math.max(30, t.at + 10)} step={0.1} show={(v) => `${v.toFixed(1)} s`} onChange={(at) => setE({ ...e, trigger: { ...t, at } })} />}
        {(t.on === "clip_start" || t.on === "clip_end") && <Field label="Line"><Select value={t.clipId} options={lines} onChange={(clipId) => setE({ ...e, trigger: { ...t, clipId } })} /></Field>}
        {(t.on === "region" || t.on === "moves") && <Field label="Who"><Select value={t.performerId} options={cast} onChange={(performerId) => setE({ ...e, trigger: { ...t, performerId } })} /></Field>}
        {t.on === "region" && <Slider label="Spot, from left to right" value={(t.from + t.to) / 2} min={X.min + 0.6} max={X.max - 0.6} step={0.2} show={(v) => `${Math.abs(v).toFixed(1)} m ${v < 0 ? "left" : "right"}`} onChange={(v) => setE({ ...e, trigger: { ...t, from: v - 0.6, to: v + 0.6 } })} />}
        {t.on === "event" && <Field label="Event"><Select value={t.eventId} options={others} onChange={(eventId) => setE({ ...e, trigger: { ...t, eventId } })} /></Field>}
        <Slider label="Then wait" value={e.delay} min={0} max={10} step={0.1} show={(v) => `${v.toFixed(1)} s`} onChange={(delay) => setE({ ...e, delay })} />
      </fieldset>
      <ul className="space-y-3">
        {e.actions.map((a, i) => (
          <li key={i} className="space-y-2 border-l-4 border-[#9B78FF] pl-3">
            <div className="flex items-end gap-2">
              <div className="flex-1"><Field label={i ? "And" : "Do this"}><Select value={a.do} options={DO} onChange={(kind) => setDo(i, fresh(kind))} /></Field></div>
              <Button tone="quiet" disabled={e.actions.length === 1} onClick={() => setDo(i, null)}>Remove</Button>
            </div>
            {a.do === "play" ? <Field label="Line"><Select value={a.clipId} options={lines} onChange={(clipId) => setDo(i, { ...a, clipId })} /></Field> : <Field label="Who"><Select value={a.performerId} options={cast} onChange={(performerId) => setDo(i, { ...a, performerId })} /></Field>}
            {a.do === "stop" && <Slider label="Fade" value={a.fade} min={0} max={5} step={0.1} show={(v) => `${v.toFixed(1)} s`} onChange={(fade) => setDo(i, { ...a, fade })} />}
            {a.do === "volume" && <Slider label="To" value={a.value} min={0} max={1.5} step={0.05} show={(v) => `${Math.round(v * 100)}%`} onChange={(value) => setDo(i, { ...a, value })} />}
            {a.do === "density" && <Slider label="To" value={a.value} min={0.25} max={4} step={0.25} show={(v) => `${v}×`} onChange={(value) => setDo(i, { ...a, value })} />}
            {a.do === "move" && <Slider label="To" value={a.x} min={X.min} max={X.max} step={0.2} show={(v) => `${Math.abs(v).toFixed(1)} m ${v < 0 ? "left" : "right"}`} onChange={(x) => setDo(i, { ...a, x })} />}
          </li>
        ))}
      </ul>
      {e.actions.length < 12 && <Button tone="quiet" onClick={() => setE({ ...e, actions: [...e.actions, fresh("stop")] })}><Plus className="h-3.5 w-3.5" aria-hidden />Another action</Button>}
      {loops && <p role="alert" className="text-sm text-[#FF8B92]">This event would end up waiting for itself. Choose another trigger.</p>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={e.enabled} onChange={(ev) => setE({ ...e, enabled: ev.target.checked })} />Switched on</label>
      <div className="flex gap-2">
        <Button tone="main" type="submit" disabled={loops || !e.name.trim()}>Save event</Button>
        {exists && <Button tone="danger" onClick={() => { studio.edit((p) => ({ ...p, events: p.events.filter((k) => k.id !== e.id) })); onDone(); }}>Delete</Button>}
      </div>
      {t.on === "user" && <p className="text-xs text-[#FFF1D6]/65">Exports leave this out, because nobody is there to press it.</p>}
    </form>
  );
}
