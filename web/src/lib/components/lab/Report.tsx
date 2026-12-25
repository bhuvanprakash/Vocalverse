"use client";

import React, { useEffect, useMemo, useState } from "react";
import evaluations from "@content/evaluations.json";
import { Button } from "@/lib/components/ui";
import { experimentsCsv, type Experiment } from "@/lib/lab/experiments";
import { reportMarkdown } from "@/lib/lab/report";
import { buildResearchReport } from "@/lib/lab/results";
import { loadLabVotes } from "@/lib/lab/storage";
import { download } from "@/lib/project/files";
import type { LabTrial, VoiceEvaluation } from "@/lib/types";

const auditions = evaluations as VoiceEvaluation[];

export function Report({ list }: { list: Experiment[] }) {
  const [votes, setVotes] = useState<LabTrial[]>([]);
  useEffect(() => { void loadLabVotes().then(setVotes); }, []);
  const md = useMemo(() => reportMarkdown(list, votes, auditions), [list, votes]);
  const save = (text: string, type: string, name: string) => download(new Blob([text], { type }), name);
  return (
    <section aria-label="Beta report">
      <div className="mb-6 flex flex-wrap gap-2 print:hidden">
        <Button tone="main" onClick={() => save(md, "text/markdown", "vocalverse-beta-report.md")}>Export Markdown</Button>
        <Button onClick={() => save(JSON.stringify({ ...buildResearchReport(votes, auditions), experiments: list }, null, 2), "application/json", "vocalverse-beta-report.json")}>Export JSON</Button>
        <Button disabled={!list.length} onClick={() => save(experimentsCsv(list), "text/csv", "vocalverse-experiments.csv")}>Export CSV</Button>
        <Button onClick={() => window.print()}>Print</Button>
      </div>
      <article className="max-w-none space-y-2 text-sm leading-relaxed print:text-black"><Markdown text={md} /></article>
    </section>
  );
}

/** Just enough Markdown for our own report: headings, lists, tables, bold. */
function Markdown({ text }: { text: string }) {
  const bold = (s: string) => s.split("**").map((t, i) => (i % 2 ? <b key={i}>{t}</b> : t.replaceAll("\\|", "|")));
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
          <thead><tr>{rows[0].map((c) => <th key={c} scope="col" className="border-b border-[#FFF1D6]/30 py-1 pr-4">{c}</th>)}</tr></thead>
          <tbody>{rows.slice(2).map((r, k) => <tr key={k}>{r.map((c, m) => <td key={m} className="border-b border-[#FFF1D6]/10 py-1 pr-4 align-top">{bold(c)}</td>)}</tr>)}</tbody>
        </table></div>
      );
    } else if (l.startsWith("## ")) blocks.push(<h3 key={i} className="pt-4 font-display text-xl font-bold">{l.slice(3)}</h3>);
    else if (l.startsWith("# ")) blocks.push(<h2 key={i} className="font-display text-3xl font-extrabold">{l.slice(2)}</h2>);
    else if (l.startsWith("- ")) blocks.push(<p key={i} className="pl-4 -indent-3">• {bold(l.slice(2))}</p>);
    else if (l.trim()) blocks.push(<p key={i}>{bold(l)}</p>);
  }
  return <>{blocks}</>;
}
