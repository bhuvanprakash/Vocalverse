"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Button, inputClass, Modal } from "@/lib/components/ui";
import { readingOf, type Reading } from "@/lib/lab/analyse";
import type { Experiment } from "@/lib/lab/experiments";
import { feedbackMarkdown, type Redaction } from "@/lib/lab/feedback";
import { loadAsset } from "@/lib/project/assets";
import { db } from "@/lib/project/db";
import { download, fileName } from "@/lib/project/files";

const HIDE: [keyof Redaction, string][] = [["text", "Leave out the script"], ["notes", "Leave out my notes"], ["requestId", "Leave out the request ID"]];

export function FeedbackDialog({ run: e, list, onClose }: { run: Experiment; list: Experiment[]; onClose: () => void }) {
  const [hide, setHide] = useState<Redaction>({ text: false, notes: false, requestId: false });
  const [reading, setReading] = useState<Reading | null>(null);
  const [edited, setEdited] = useState<string | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => {
    let on = true;
    if (e.ok) void loadAsset(e.id).then((b) => b && readingOf(b)).then((r) => on && setReading(r ?? null), () => {});
    return () => { on = false; };
  }, [e.id, e.ok]);
  const written = useMemo(() => feedbackMarkdown(e, list, hide, reading), [e, list, hide, reading]);
  const text = edited ?? written;
  const name = `feedback-${fileName(e.failure ?? "observation")}-${e.speaker}`;
  return (
    <Modal title="Feedback report" open wide onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-[#FFF1D6]/75">Read it through and change anything. It stays on this computer until you share the file yourself.</p>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {HIDE.map(([k, label]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hide[k]} onChange={(ev) => { setHide({ ...hide, [k]: ev.target.checked }); setEdited(null); }} />{label}</label>)}
        </div>
        {edited !== null && <p className="text-xs text-[#FFCA58]">You have edited this. Changing a checkbox writes it again from the start.</p>}
        <textarea aria-label="Report" className={`${inputClass} text-xs leading-relaxed`} rows={18} value={text} onChange={(ev) => setEdited(ev.target.value)} />
        <div className="flex flex-wrap items-center gap-2">
          <Button tone="main" onClick={() => download(new Blob([text], { type: "text/markdown" }), `${name}.md`)}>Download report</Button>
          <Button onClick={() => void navigator.clipboard.writeText(text).then(() => setNote("Copied."), () => setNote("Your browser blocked copying. Select the text instead."))}>Copy</Button>
          {e.ok && <Button onClick={() => void db.get<Blob>("audio", e.id).then((b) => (b ? download(b, `${name}.wav`) : setNote("That recording is no longer in this browser.")))}>Download the recording</Button>}
          <span role="status" className="text-xs text-[#54D6A5]">{note}</span>
        </div>
      </div>
    </Modal>
  );
}
