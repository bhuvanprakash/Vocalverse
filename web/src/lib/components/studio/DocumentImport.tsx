"use client";

import React, { useEffect, useRef, useState } from "react";
import { Button, Field, Select } from "@/lib/components/ui";
import { DOCUMENT_LANGUAGES, fromPages, type DocumentState, type Paragraph, type Source } from "@/lib/project/source";

const TYPES = ["application/pdf", "image/png", "image/jpeg"];
const MAX = { files: 10, bytes: 20_000_000 };
/** The uploaded page beside its text. It lives in this tab only. */
export interface Original { url: string; type: string; from: number; to: number; name: string }
interface Item { file: File; url: string; attempt: string; paragraphs: Paragraph[] | null; pages: number; failed: number; job?: string }

export const wait = (ms: number, signal: AbortSignal) => new Promise<void>((ok, no) => {
  const t = setTimeout(ok, ms);
  signal.addEventListener("abort", () => { clearTimeout(t); no(new DOMException("Stopped", "AbortError")); }, { once: true });
});
export async function ask<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error ?? "The server did not answer.");
  return json;
}

export function DocumentImport({ live, onSource, onBack }: { live: boolean; onSource: (s: Source, originals: Original[], warning: string) => void; onBack: () => void }) {
  const [items, setItems] = useState<Item[]>([]);
  const [language, setLanguage] = useState("indic");
  const [writing, setWriting] = useState<"printed" | "handwritten" | "mixed">("mixed");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const handed = useRef(false), urls = useRef<string[]>([]);
  useEffect(() => () => { stop.current?.abort(); if (!handed.current) urls.current.forEach((u) => URL.revokeObjectURL(u)); }, []);

  const add = (files: Iterable<File>) => {
    const good: Item[] = [], bad: string[] = [];
    for (const file of files) {
      if (!TYPES.includes(file.type)) bad.push(`${file.name} is not a PDF, PNG or JPEG.`);
      else if (file.size > MAX.bytes) bad.push(`${file.name} is over 20 MB.`);
      else if (items.length + good.length >= MAX.files) bad.push(`Only ${MAX.files} files fit in one story.`);
      else { const url = URL.createObjectURL(file); urls.current.push(url); good.push({ file, url, attempt: crypto.randomUUID(), paragraphs: null, pages: 0, failed: 0 }); }
    }
    setItems([...items, ...good]);
    setError(bad.join(" "));
  };
  // A different setting is a different reading, so the last one must not be handed back.
  const again = () => setItems((l) => l.map((i) => ({ ...i, attempt: crypto.randomUUID(), job: undefined, paragraphs: null })));

  const read = async () => {
    const ctl = (stop.current = new AbortController()), signal = ctl.signal;
    setError("");
    const list = [...items];
    try {
      for (const [n, item] of list.entries()) {
        if (item.paragraphs) continue;
        const which = list.length > 1 ? `File ${n + 1} of ${list.length}: ` : "";
        if (!item.job) {
          setStatus(`${which}uploading`);
          const form = new FormData();
          form.append("file", item.file); form.append("language", language); form.append("writing", writing); form.append("attempt", item.attempt);
          item.job = (await ask<{ job: string }>("/api/import/document", { method: "POST", body: form, signal })).job;
        }
        for (;;) {
          const now = await ask<DocumentState>(`/api/import/document?job=${item.job}`, { signal });
          if (now.state === "done") {
            const offset = list.slice(0, n).reduce((k, i) => k + i.pages, 0);
            item.pages = Math.max(1, ...now.pages.map((p) => p.page));
            item.failed = Math.max(now.failed, now.pages.filter((p) => p.failed).length);
            item.paragraphs = fromPages(now.pages, offset);
            break;
          }
          setStatus(`${which}${now.done ? `${now.done} of ${now.total} pages read` : "waiting for Sarvam to read the first page"}`);
          await wait(2500, signal);
        }
      }
      const paragraphs = list.flatMap((i) => i.paragraphs ?? []);
      if (!paragraphs.length) throw new Error("No writing was found on these pages. Try a sharper, straighter photo.");
      let from = 1;
      const originals = list.map((i) => { const o = { url: i.url, type: i.file.type, from, to: from + i.pages - 1, name: i.file.name }; from += i.pages; return o; });
      const lost = list.reduce((k, i) => k + i.failed, 0);
      handed.current = true;
      onSource({ from: "document", paragraphs }, originals, lost ? `${lost} ${lost === 1 ? "page" : "pages"} could not be read. The rest is below.` : "");
    } catch (err) {
      if (signal.aborted) setError("Stopped. Sarvam may still finish, and count, the page it was reading.");
      else {
        setError(err instanceof Error ? err.message : "The pages could not be read.");
        // A job that failed is over. Trying again has to start a new one.
        list.forEach((i) => { if (!i.paragraphs && i.job) { i.job = undefined; i.attempt = crypto.randomUUID(); } });
      }
      setItems(list);
    } finally {
      setStatus("");
    }
  };

  const busy = Boolean(status);
  return (
    <section aria-label="Upload a story" className="space-y-5">
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) add(e.dataTransfer.files); }}
        className={`rounded-md border-2 border-dashed p-6 ${over ? "border-[#FFCA58] bg-[#2A2F57]" : "border-[#FFF1D6]/25"}`}
      >
        <h2 className="font-display text-xl font-bold">Bring the pages</h2>
        <p className="mt-1 max-w-xl text-sm text-[#FFF1D6]/75">A PDF, or photos of printed or handwritten pages. Up to 20 pages and 20 MB in each file.</p>
        <label className="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-md bg-[#FFCA58] px-4 text-sm font-bold text-[#15172B] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#FFCA58]">
          Choose files or photos
          <input type="file" className="sr-only" multiple disabled={busy} accept={TYPES.join(",")} onChange={(e) => { add(e.target.files ?? []); e.target.value = ""; }} />
        </label>
      </div>
      {items.length > 0 && (
        <ul className="flex flex-wrap gap-4">
          {items.map((i) => (
            <li key={i.url} className="w-28 text-xs">
              {i.file.type === "application/pdf"
                ? <div className="grid h-32 place-items-center rounded bg-[#FFF1D6] font-display text-xl font-bold text-[#15172B]">PDF</div>
                // eslint-disable-next-line @next/next/no-img-element -- a local object URL, nothing to optimise
                : <img src={i.url} alt="" className="h-32 w-full rounded object-cover" />}
              <p className="mt-1 truncate" title={i.file.name}>{i.file.name}</p>
              {i.paragraphs ? <p className="text-[#54D6A5]">Read</p> : <button type="button" disabled={busy} className="min-h-8 font-bold text-[#FF8B92] disabled:opacity-40" onClick={() => { URL.revokeObjectURL(i.url); setItems(items.filter((k) => k !== i)); }}>Remove</button>}
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-3 sm:grid-cols-2 sm:max-w-xl">
        <Field label="Language on the page"><Select value={language} disabled={busy} options={DOCUMENT_LANGUAGES} onChange={(v) => { setLanguage(v); again(); }} /></Field>
        <Field label="How it is written"><Select value={writing} disabled={busy} options={[{ value: "mixed", label: "Not sure, or both" }, { value: "handwritten", label: "By hand" }, { value: "printed", label: "Printed or typed" }]} onChange={(v) => { setWriting(v); again(); }} /></Field>
      </div>
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        {busy ? <><p role="status" className="text-sm">{status}</p><Button onClick={() => stop.current?.abort()}>Stop</Button></> : (
          <><Button tone="main" disabled={!live || !items.length} onClick={() => void read()}>{error && items.length ? "Try again" : "Read these pages"}</Button><Button onClick={onBack}>Back</Button></>
        )}
      </div>
      {!live && <p className="text-sm text-[#FFCA58]">Reading pages needs live Sarvam access on the server. You can paste the text instead.</p>}
      <p className="max-w-2xl text-xs text-[#FFF1D6]/65">The pages go to Sarvam Document AI, at ₹0.50 a page. VOCALVERSE keeps no copy on its server; the text you approve is saved in this browser. Sarvam&apos;s documentation gives two answers on how long it keeps the file, 8 days and 45, so count on 45, and it has no delete button for this. Do not upload anything you would not leave there.</p>
    </section>
  );
}
