"use client";

import React, { useState } from "react";
import { Mic, Send } from "lucide-react";
import { Button, inputClass } from "@/lib/components/ui";
import { useMic } from "@/lib/components/useMic";
import { needVoice, studio, useStudio } from "@/lib/project/store";

const EXAMPLES = ["Make it horror but keep the train cheerful", "Make the rain twice as heavy", "Move the train from right to left", "Make everyone speak Hindi", "Restore the original scene"];

export function DirectorBar() {
  const { directing, notice, project, tasks, past, comparing } = useStudio();
  const [text, setText] = useState("");
  const mic = useMic(setText, (m) => studio.notify(m, true));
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
        <Button tone="main" type="submit" disabled={directing || !text.trim()}>
          <Send className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">{directing ? "Directing…" : "Direct"}</span>
        </Button>
      </form>
      <div className="mt-2 flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <p role="status" className={`min-w-0 flex-1 ${notice?.bad ? "text-[#FF8B92]" : "text-[#54D6A5]"}`}>{notice?.text}</p>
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
