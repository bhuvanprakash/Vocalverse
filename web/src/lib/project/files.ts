import { z } from "zod";
import { assetsInUse } from "./uses.ts";
import { migrateProject, newId, projectEnd, type Project } from "./schema.ts";
import { setName } from "./world.ts";

const stamp = (t: number) => {
  const ms = Math.round(t * 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
};

export function toSrt(p: Project, original = false): string {
  const name = new Map(p.performers.map((a) => [a.id, a.name]));
  return p.clips
    .filter((c) => c.kind === "dialogue" && c.text)
    .sort((a, b) => a.start - b.start)
    .map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.start + c.duration)}\n${name.get(c.performerId)}: ${(original && c.original?.text) || c.text}\n`)
    .join("\n");
}

/** The scenes of a project by time: each starts where the story moves. */
export function scenesOf(p: Project): { name: string; from: number; to: number }[] {
  const end = projectEnd(p);
  const starts = p.setChanges.flatMap((k) => { const c = p.clips.find((q) => q.id === k.clipId); return c ? [{ name: setName(k), at: c.start }] : []; }).sort((a, b) => a.at - b.at);
  return [{ name: setName(p), at: 0 }, ...starts].map((s, i, all) => ({ name: `Scene ${i + 1}, ${s.name}`, from: s.at, to: all[i + 1]?.at ?? end })).filter((s) => s.to - s.from > 0.05);
}

/** The text as it was approved, before anything was made from it. */
export const originalScript = (p: Project) => p.source?.paragraphs.map((q) => q.text).join("\n\n") ?? "";
/** The script as it is performed now, in a form "Paste a script" reads back. */
export function editedScript(p: Project): string {
  const name = new Map(p.performers.map((a) => [a.id, a.name]));
  const scenes = scenesOf(p), out = [`TITLE: ${p.name}`];
  for (const [i, s] of scenes.entries()) {
    out.push(`SCENE: ${s.name.replace(/^Scene \d+, /, "")}`);
    for (const c of [...p.clips].sort((a, b) => a.start - b.start).filter((k) => k.text && k.start >= s.from - 0.001 && (k.start < s.to - 0.001 || i === scenes.length - 1))) {
      const how = [c.emotion, c.loop ? "background" : c.kind === "foley" ? "sound" : ""].filter(Boolean).join(", ");
      out.push(`${name.get(c.performerId)}${how ? ` (${how})` : ""}: ${c.text}`);
    }
  }
  return out.join("\n\n");
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Uncompressed zip: WAV barely compresses, and this avoids a dependency. */
export function zip(files: { name: string; data: Uint8Array }[]): Blob {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  const head = (sig: number, size: number, f: { crc: number; len: number; name: Uint8Array }, isCentral: boolean) => {
    const v = new DataView(new ArrayBuffer(size));
    const o = isCentral ? 2 : 0;
    v.setUint32(0, sig, true);
    if (isCentral) v.setUint16(4, 20, true);
    v.setUint16(4 + o, 20, true);
    v.setUint16(6 + o, 0x0800, true);
    v.setUint16(12 + o, 0x21, true);
    v.setUint32(14 + o, f.crc, true);
    v.setUint32(18 + o, f.len, true);
    v.setUint32(22 + o, f.len, true);
    v.setUint16(26 + o, f.name.length, true);
    if (isCentral) v.setUint32(42, offset, true);
    return new Uint8Array(v.buffer);
  };
  for (const file of files) {
    const name = new Uint8Array(new TextEncoder().encode(file.name));
    const data = new Uint8Array(file.data);
    const meta = { crc: crc32(data), len: data.length, name };
    central.push(head(0x02014b50, 46, meta, true), name);
    parts.push(head(0x04034b50, 30, meta, false), name, data);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
}

/** Reads back what `zip` wrote. Files packed by anything that compresses are refused, not guessed at. */
export function unzip(data: Uint8Array): { name: string; data: Uint8Array<ArrayBuffer> }[] {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength), files: { name: string; data: Uint8Array<ArrayBuffer> }[] = [];
  for (let at = 0; at + 30 <= data.length && v.getUint32(at, true) === 0x04034b50;) {
    const size = v.getUint32(at + 18, true), from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    if (v.getUint16(at + 8, true) !== 0 || v.getUint16(at + 6, true) & 8 || from + size > data.length) throw new Error("That zip was not made by VOCALVERSE. Unzip it and open the project files inside.");
    files.push({ name: new TextDecoder().decode(data.subarray(at + 30, at + 30 + v.getUint16(at + 26, true))), data: data.slice(from, from + size) });
    at = from + size;
  }
  return files;
}

export async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 32_768) s += String.fromCharCode(...bytes.subarray(i, i + 32_768));
  return btoa(s);
}
export function fromBase64(text: string, type = "audio/wav"): Blob {
  return new Blob([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))], { type });
}

const Portable = z.object({ format: z.literal("vocalverse-project"), project: z.unknown(), audio: z.record(z.string()) });

/** One self-contained file: the project, every version and every take. */
export async function packProject(p: Project, load: (assetId: string) => Promise<Blob | undefined>): Promise<Blob> {
  const audio: Record<string, string> = {};
  for (const id of assetsInUse(p)) {
    const blob = await load(id);
    if (blob) audio[id] = await toBase64(blob);
  }
  return new Blob([JSON.stringify({ format: "vocalverse-project", project: p, audio })], { type: "application/json" });
}

export function unpackProject(text: string): { project: Project; audio: Map<string, Blob> } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("That file is not a VOCALVERSE project.");
  }
  const parsed = Portable.safeParse(raw);
  if (!parsed.success) throw new Error("That file is not a VOCALVERSE project.");
  // A new id, so importing never overwrites a project you already have.
  const project = { ...migrateProject(parsed.data.project), id: newId("project") };
  return { project, audio: new Map(Object.entries(parsed.data.audio).map(([id, b64]) => [id, fromBase64(b64)])) };
}

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export const fileName = (s: string) => s.trim().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "vocalverse";
