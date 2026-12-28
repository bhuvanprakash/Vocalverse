"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Download, Printer } from "lucide-react";
import evaluations from "@content/evaluations.json";
import { Button } from "@/lib/components/ui";
import { GLASS } from "@/lib/components/studio/Room";
import { Front } from "./Front";
import { experimentsCsv, type Experiment } from "@/lib/lab/experiments";
import { reportMarkdown } from "@/lib/lab/report";
import { buildResearchReport } from "@/lib/lab/results";
import { loadLabVotes } from "@/lib/lab/storage";
import { download } from "@/lib/project/files";
import type { LabTrial, VoiceEvaluation } from "@/lib/types";

const auditions = evaluations as VoiceEvaluation[];
/** What the report writes when a section has nothing to say. */
const NOTHING = /^(None\.|None yet\.|None recorded\.|None logged\.|No experiments have been run\.|No Foley attempts have been rated\.|No runs[^\n]*)$/;
const slug = (s: string) => `report-${s.toLowerCase().replace(/[^a-z]+/g, "-")}`;

export function Report({ list }: { list: Experiment[] }) {
  const [votes, setVotes] = useState<LabTrial[]>([]);
  useEffect(() => { void loadLabVotes().then(setVotes); }, []);
  const md = useMemo(() => reportMarkdown(list, votes, auditions), [list, votes]);
  const save = (text: string, type: string, name: string) => download(new Blob([text], { type }), name);
  // Sections with something in them are read; the empty ones are only named, once. The exported file keeps them all.
  const [head, ...rest] = md.split(/\n(?=## )/);
  const parts = rest.map((s) => { const at = s.indexOf("\n"); return { title: s.slice(3, at < 0 ? undefined : at), body: at < 0 ? "" : s.slice(at + 1).trim() }; });
  const bare = (p: (typeof parts)[number]) => !p.body || NOTHING.test(p.body) || (p.title === "Blind listening" && !votes.length);
  const full = parts.filter((p) => !bare(p)), empty = parts.filter(bare);
  const figures = [[auditions.length, "recordings listened to"], [auditions.filter((a) => a.reviewStatus === "approved").length, "good enough to keep"], [list.length, "runs in this browser"], [votes.filter((v) => v.guess).length, "blind answers"]] as const;
  return (
    <section aria-label="Beta report">
      <div className="print:hidden"><Front place="office" title="Everything we heard, written down." cast={["announcer", "person-wind"]}>It fills in as you test. Take it with you, or print it.</Front></div>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[14rem_minmax(0,1fr)] print:block">
      <div className={`${GLASS} space-y-6 p-4 lg:sticky lg:top-6 print:hidden`}>
        <div className="flex flex-wrap gap-2 lg:flex-col lg:items-stretch">
          <Button tone="main" onClick={() => save(md, "text/markdown", "vocalverse-beta-report.md")}><Download className="h-4 w-4" aria-hidden />Export Markdown</Button>
          <Button onClick={() => save(JSON.stringify({ ...buildResearchReport(votes, auditions), experiments: list }, null, 2), "application/json", "vocalverse-beta-report.json")}>Export JSON</Button>
          <Button disabled={!list.length} onClick={() => save(experimentsCsv(list), "text/csv", "vocalverse-experiments.csv")}>Export CSV</Button>
          <Button onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden />Print</Button>
        </div>
        {full.length > 1 && <nav aria-label="In this report" className="max-lg:hidden"><ul className="space-y-1 border-l border-[#FFF1D6]/20 text-sm">{full.map((p) => <li key={p.title}><button type="button" onClick={() => document.getElementById(slug(p.title))?.scrollIntoView({ block: "start" })} className="py-1 pl-3 text-left text-[#FFF1D6]/80 hover:text-[#FFCA58] focus-visible:outline-2 focus-visible:outline-[#FFCA58]">{p.title}</button></li>)}</ul></nav>}
      </div>
      <article className="rounded-md bg-[#FFF6E4] px-5 py-8 text-sm leading-relaxed text-[#22243D] shadow-2xl sm:px-12 sm:py-12 print:p-0 print:shadow-none">
        <div className="space-y-2"><Markdown text={head} /></div>
        <dl className="my-8 grid grid-cols-2 gap-x-6 gap-y-5 border-y-2 border-[#22243D] py-5 sm:grid-cols-4">
          {figures.map(([n, what]) => <div key={what} className="flex flex-col-reverse justify-end"><dt className="text-xs leading-snug">{what}</dt><dd className="font-display text-4xl font-extrabold leading-tight tabular-nums">{n}</dd></div>)}
        </dl>
        {full.map((p) => <section key={p.title} id={slug(p.title)} className="mb-8 scroll-mt-6 space-y-2"><h3 className="font-display text-2xl font-bold">{p.title}</h3><Markdown text={p.body} /></section>)}
        {empty.length > 0 && <section className="border-t border-[#22243D]/25 pt-5"><h3 className="font-display text-lg font-bold">Nothing recorded yet</h3><p className="mt-1 max-w-[65ch]">{empty.map((p, i) => (i ? p.title.toLowerCase() : p.title)).join(", ")}. Run an experiment or play the blind challenge and these fill in by themselves.</p></section>}
      </article>
      </div>
    </section>
  );
}

/** Just enough Markdown for our own report: headings, lists, tables, bold. */
function Markdown({ text }: { text: string }) {
  const bold = (s: string) => s.split("**").map((t, i) => (i % 2 ? <b key={i}>{t}</b> : t.replaceAll("\\|", "|")));
  /** A rating reads faster as marks than as "3 of 5". The words stay for a screen reader. */
  const cell = (s: string) => { const n = s.match(/^([1-5]) of 5$/); return n ? <span className="inline-flex items-center gap-0.5 whitespace-nowrap" title={s}><span className="sr-only">{s}</span>{[1, 2, 3, 4, 5].map((k) => <span key={k} aria-hidden className={`h-2.5 w-2.5 rounded-full border border-[#5B3FC4] ${k <= Number(n[1]) ? "bg-[#5B3FC4]" : ""}`} />)}</span> : bold(s); };
  const blocks: React.ReactNode[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const l = lines[i];
    if (l.startsWith("|")) {
      const rows: string[][] = [];
      for (; lines[i]?.startsWith("|"); i += 1) rows.push(lines[i].slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim()));
      i -= 1;
      blocks.push(
        <div key={i} className="overflow-x-auto"><table className="w-full text-left text-xs">
          <thead><tr>{rows[0].map((c) => <th key={c} scope="col" className="border-b-2 border-current py-1.5 pr-4">{c}</th>)}</tr></thead>
          <tbody>{rows.slice(2).map((r, k) => <tr key={k}>{r.map((c, m) => <td key={m} className="border-b border-current/15 py-1.5 pr-4 align-top">{m === 0 && c === rows[k + 1]?.[0] ? <span className="sr-only">{c}</span> : cell(c)}</td>)}</tr>)}</tbody>
        </table></div>
      );
    } else if (l.startsWith("# ")) blocks.push(<h2 key={i} className="font-display text-4xl font-extrabold">{l.slice(2)}</h2>);
    else if (l.startsWith("- ")) blocks.push(<p key={i} className="pl-4 -indent-3">• {bold(l.slice(2))}</p>);
    else if (l.trim()) blocks.push(<p key={i} className="max-w-[70ch]">{bold(l)}</p>);
  }
  return <>{blocks}</>;
}
