"use client";

import React, { useEffect, useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { GLASS, Heading, Steps } from "./Room";
import { Button, Field, Select } from "@/lib/components/ui";
import { api, UPLOAD_LIMIT } from "@/lib/api";
import { DOCUMENT_LANGUAGES, fromPages, type DocumentState, type Paragraph, type Source } from "@/lib/project/source";

const TYPES = ["application/pdf", "image/png", "image/jpeg"];
const MAX_FILES = 10;
/** A phone photo is often bigger than the host accepts. Made smaller it still has far more detail than reading needs. */
async function fit(file: File): Promise<File | null> {
  if (file.size <= UPLOAD_LIMIT) return file;
  if (!file.type.startsWith("image/")) return null;
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) return null;
  const canvas = document.createElement("canvas"), scale = Math.min(1, 3000 / Math.max(picture.width, picture.height));
  canvas.width = Math.round(picture.width * scale); canvas.height = Math.round(picture.height * scale);
  const g = canvas.getContext("2d")!;
  // Paper, where a PNG is see-through.
  g.fillStyle = "#fff"; g.fillRect(0, 0, canvas.width, canvas.height); g.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  for (const quality of [0.9, 0.75]) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (blob && blob.size <= UPLOAD_LIMIT) return new File([blob], file.name, { type: "image/jpeg" });
  }
  return null;
}
/** The uploaded page beside its text. It lives in this tab only. */
export interface Original { url: string; type: string; from: number; to: number; name: string }
interface Item { file: File; url: string; attempt: string; paragraphs: Paragraph[] | null; pages: number; failed: number; job?: string }

export const wait = (ms: number, signal: AbortSignal) => new Promise<void>((ok, no) => {
  const t = setTimeout(ok, ms);
  signal.addEventListener("abort", () => { clearTimeout(t); no(new DOMException("Stopped", "AbortError")); }, { once: true });
});
export async function ask<T>(url: string, init: RequestInit): Promise<T> {
  const res = await api(url, init);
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

  const add = async (files: Iterable<File>) => {
    const good: Item[] = [], bad: string[] = [];
    for (const chosen of [...files]) {
      const file = TYPES.includes(chosen.type) ? await fit(chosen) : null;
      if (!TYPES.includes(chosen.type)) bad.push(`${chosen.name} is not a PDF, PNG or JPEG.`);
      else if (!file) bad.push(`${chosen.name} is over 4.3 MB. Split it, or send photos of the pages.`);
      else if (items.length + good.length >= MAX_FILES) bad.push(`Only ${MAX_FILES} files fit in one story.`);
      else { const url = URL.createObjectURL(file); urls.current.push(url); good.push({ file, url, attempt: crypto.randomUUID(), paragraphs: null, pages: 0, failed: 0 }); }
    }
    setItems((l) => [...l, ...good]);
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
    <section aria-label="Upload a story">
      <Heading title="Show me the pages" onBack={busy ? undefined : onBack}>A typed PDF, a printed book or your own handwriting. A phone photo is enough.</Heading>
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) add(e.dataTransfer.files); }}
          className={`${GLASS} p-3`}
        >
          <div className={`grid min-h-[26rem] place-content-center justify-items-center gap-6 rounded-xl border-2 border-dashed p-5 text-center ${over ? "border-[#FFCA58] bg-[#FFCA58]/10" : "border-[#FFF1D6]/25"}`}>
            {items.length > 0 ? (
              <ul className="flex flex-wrap justify-center gap-5">
                {items.map((i, n) => (
                  <li key={i.url} className="w-32 text-xs">
                    <div className={`overflow-hidden rounded-sm bg-[#FFF1D6] p-1.5 shadow-xl ${n % 2 ? "rotate-2" : "-rotate-2"}`}>
                      {i.file.type === "application/pdf"
                        ? <div className="grid h-40 place-items-center font-display text-2xl font-bold text-[#15172B]">PDF</div>
                        // eslint-disable-next-line @next/next/no-img-element -- a local object URL, nothing to optimise
                        : <img src={i.url} alt="" className="h-40 w-full object-cover" />}
                    </div>
                    <p className="mt-3 truncate" title={i.file.name}>{i.file.name}</p>
                    {i.paragraphs ? <p className="font-bold text-[#54D6A5]">Read</p> : <button type="button" disabled={busy} className="min-h-8 font-bold text-[#FF8B92] disabled:opacity-40" onClick={() => { URL.revokeObjectURL(i.url); setItems(items.filter((k) => k !== i)); }}>Remove</button>}
                  </li>
                ))}
              </ul>
            ) : (
              <div aria-hidden className="relative h-36 w-44">
                <span className="absolute inset-y-0 left-3 w-28 -rotate-6 rounded-sm bg-[#d9c9a3] shadow-lg" />
                <span className="absolute inset-y-0 left-10 grid w-28 rotate-3 place-content-center gap-2.5 rounded-sm bg-[#FFF1D6] shadow-xl">{[72, 80, 64, 76, 40].map((w, n) => <i key={n} className="block h-1 rounded-full bg-[#15172B]/35" style={{ width: w }} />)}</span>
              </div>
            )}
            <div>
              <label className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-md bg-[#FFCA58] px-6 font-bold text-[#15172B] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#FFF1D6] hover:bg-[#ffd985]">
                <FileUp className="h-5 w-5" aria-hidden />{items.length ? "Add more pages" : "Choose files or photos"}
                <input type="file" className="sr-only" multiple disabled={busy} accept={TYPES.join(",")} onChange={(e) => { add(e.target.files ?? []); e.target.value = ""; }} />
              </label>
              <p className="mt-3 text-sm text-[#FFF1D6]/80">Or drop them here. PDF, PNG or JPEG, up to 20 pages and 4.3 MB in each file. Big photos are made smaller for you.</p>
            </div>
          </div>
        </div>
        <div className={`${GLASS} space-y-5 p-4 sm:p-5`}>
          <Steps of={["Sarvam Document AI reads the pages.", "You check the text beside the original.", "It becomes scenes, a cast and lines."]} />
          <div className="grid gap-3 border-t border-[#FFF1D6]/12 pt-5">
            <Field label="Language on the page"><Select value={language} disabled={busy} options={DOCUMENT_LANGUAGES} onChange={(v) => { setLanguage(v); again(); }} /></Field>
            <Field label="How it is written"><Select value={writing} disabled={busy} options={[{ value: "mixed", label: "Not sure, or both" }, { value: "handwritten", label: "By hand" }, { value: "printed", label: "Printed or typed" }]} onChange={(v) => { setWriting(v); again(); }} /></Field>
          </div>
          {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
          {busy ? <div className="flex flex-wrap items-center gap-3"><p role="status" className="text-sm">{status}</p><Button onClick={() => stop.current?.abort()}>Stop</Button></div>
            : <Button tone="main" className="!min-h-12 w-full !text-base" disabled={!live || !items.length} onClick={() => void read()}>{error && items.length ? "Try again" : "Read these pages"}</Button>}
          {!live && <p className="text-sm text-[#FFCA58]">Reading pages needs live Sarvam access on the server. You can paste the text instead.</p>}
          <p className="text-xs leading-relaxed text-[#FFF1D6]/75">The pages go to Sarvam Document AI, at ₹0.50 a page. VOCALVERSE keeps no copy on its server; the text you approve is saved in this browser. Sarvam&apos;s documentation gives two answers on how long it keeps the file, 8 days and 45, so count on 45, and it has no delete button for this. Do not upload anything you would not leave there.</p>
        </div>
      </div>
    </section>
  );
}
