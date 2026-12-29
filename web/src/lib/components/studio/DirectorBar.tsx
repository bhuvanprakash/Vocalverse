"use client";

import React, { useMemo, useState } from "react";
import { Mic, Send } from "lucide-react";
import { Button, inputClass } from "@/lib/components/ui";
import { useMic } from "@/lib/components/useMic";
import { readCommand } from "@/lib/project/parser";
import { needVoice, studio, useStudio } from "@/lib/project/store";

const EXAMPLES = ["Make it horror but keep the train cheerful", "When the train arrives, stop the rain", "Make everyone terrified except the pigeon", "Move the selected clip one second earlier", "Make the scene exactly 30 seconds long", "Make everyone speak Hindi", "Restore the original scene"];

export function DirectorBar() {
  const { directing, notice, project, tasks, past, comparing, proposal, question, live } = useStudio();
  const [text, setText] = useState("");
  const mic = useMic(setText, (m) => studio.notify(m, true));
  const hint = useMemo(() => {
    const said = text.trim();
    if (!project || said.length < 4) return "";
    if (/^(undo|redo)\b/i.test(said)) return "Free and instant";
    const { direction, missed } = readCommand(said, project);
    if (direction && !missed.length) return live && direction.actions.some((a) => a.type === "set_language") ? "Only the translation uses Sarvam" : "Free and instant, no AI needed";
    if (live) return "Will ask Sarvam to work this out";
    return missed.length ? `Not understood without Sarvam: “${missed.join("”, “")}”` : "";
  }, [text, project, live]);
  if (!project) return null;
  const waiting = needVoice(project);
  const busy = Object.values(tasks).filter((t) => t.state !== "failed").length;
  const failed = Object.entries(tasks).filter(([, t]) => t.state === "failed");

  const send = async (command: string) => {
    if (await studio.direct(command)) setText("");
  };

  return (
    <section aria-label="Director" className="border-t border-[#FFF1D6]/10 bg-[#1C2040] px-3 py-2">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <input
          className={inputClass} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} list="director-recent" aria-label="Direction"
          placeholder={mic.state === "listening" ? "Listening…" : mic.state === "transcribing" ? "Writing down what you said…" : "Direct the scene in English, Hindi or Hinglish"}
        />
        <datalist id="director-recent">
          {[...new Set([...project.log.map((l) => l.command).reverse().slice(0, 6), ...EXAMPLES])].map((c) => <option key={c} value={c} />)}
        </datalist>
        <Button onClick={mic.toggle} on={mic.state === "listening"} disabled={mic.state === "transcribing"} aria-label={mic.state === "listening" ? "Stop recording" : "Speak a direction"}>
          <Mic className="h-4 w-4" aria-hidden />
        </Button>
        <Button tone="main" type="submit" aria-label={directing ? "Directing…" : "Direct"} disabled={directing || !text.trim()}>
          <Send className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">{directing ? "Directing…" : "Direct"}</span>
        </Button>
      </form>
      {question && (
        <div role="alert" className="mt-2 rounded-md border border-[#FFCA58]/50 bg-[#0E1020] p-2 text-sm">
          <p>{question.text}</p>
          <div className="mt-1.5 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
            {question.options.map((o) => <Button key={o.clipId} className="text-left font-normal" onClick={() => { studio.select(project.clips.find((c) => c.id === o.clipId)?.performerId ?? null, o.clipId); void studio.direct(question.command, { clipId: o.clipId }); }}>{o.label}</Button>)}
            <Button tone="quiet" onClick={() => studio.ask(null)}>Never mind</Button>
          </div>
        </div>
      )}
      {proposal && (
        <div role="alert" className="mt-2 rounded-md border border-[#FFCA58]/50 bg-[#0E1020] p-2 text-sm">
          {proposal.conflicts.length > 0 && <p className="text-[#FFCA58]">You locked {proposal.conflicts.map((c) => `${c.name}'s ${c.what}`).join(", ")}, so that part would be left alone.</p>}
          <ul className="max-h-24 overflow-y-auto text-xs text-[#FFF1D6]/85">{(proposal.lines.length ? proposal.lines : [proposal.summary]).map((l) => <li key={l}>{l}</li>)}</ul>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Button tone="main" onClick={() => studio.decide("apply")}>{proposal.conflicts.length ? "Do the rest" : "Do it"}</Button>
            {proposal.override && <Button tone="danger" onClick={() => studio.decide("override")}>Change the locked parts too</Button>}
            <Button tone="quiet" onClick={() => studio.decide("drop")}>Cancel</Button>
          </div>
        </div>
      )}
      <div className="mt-2 flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <p role="status" className={`min-w-0 flex-1 ${notice?.bad ? "text-[#FF8B92]" : "text-[#54D6A5]"}`}>{notice?.text}</p>
        {hint && !directing && <p className="text-[#FFF1D6]/70">{hint}</p>}
        {past.length > 0 && <Button tone="quiet" on={comparing} onClick={() => studio.compare(!comparing)}>{comparing ? "Hearing: before" : "Hear before"}</Button>}
        {busy > 0 && (
          <span className="flex items-center gap-2">
            Voicing {busy} {busy === 1 ? "line" : "lines"}
            <Button tone="quiet" onClick={studio.cancelVoicing}>Cancel</Button>
          </span>
        )}
        {failed.length > 0 && (
          <span className="flex items-center gap-2 text-[#FF8B92]">
            {failed.length} failed: {failed[0][1].error}
            <Button tone="danger" onClick={() => void studio.voice(failed.map(([id]) => id))}>Retry</Button>
          </span>
        )}
        {busy === 0 && waiting.length > 0 && failed.length === 0 && (
          <Button tone="main" onClick={() => void studio.voice(waiting)} title="Each line is one Bulbul request">
            Voice {waiting.length} {waiting.length === 1 ? "line" : "lines"}
          </Button>
        )}
      </div>
    </section>
  );
}
