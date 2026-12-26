/**
 * Records every line Platform Zero and the Night Shift play, through the running app, so anything it already has is free.
 * Clips land in .cache/auditions as "pending". A person listens, then tools/approve.py ships them.
 *
 * bun tools/voice-demo.ts           the 32 demo lines
 * bun tools/voice-demo.ts --only night-3,night-5   record just these again, after changing how they are said
 * bun tools/voice-demo.ts --story   what people say in The Last Train; its sounds are left out, because the same ones were rejected before
 * bun tools/voice-demo.ts --sounds  eight Foley sounds in three spellings each, one voice, to rate and compare
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import foley from "../content/foley.json";
import auditions from "../content/auditions.json";
import scene from "../content/platform-zero.json";
import { detectLanguage, lineVoice } from "../web/src/lib/project/cast.ts";
import { lastTrain } from "../web/src/lib/project/lastTrain.ts";
import { storyToProject } from "../web/src/lib/project/story.ts";
import { nightShift } from "../web/src/lib/project/nightShift.ts";

const ROOT = new URL("..", import.meta.url).pathname;
const APP = process.env.APP ?? "http://127.0.0.1:3000";
const LOG = `${ROOT}private/auditions-log.json`;
const show = [
  ...auditions.filter((r) => r.id.endsWith("-2")),
  ...scene.strike.map((r, i) => ({ id: `strike-${i}-${r.actor}`, actor: r.actor, text: ("speak" in r && r.speak) || r.text, kind: "dialogue", pace: "pace" in r ? r.pace : undefined })),
  ...scene.miscast.map((r, i) => ({ id: `miscast-${i}-${r.actor}`, actor: r.actor, text: ("speak" in r && r.speak) || r.text, kind: "miscast" })),
].map(({ pace, ...r }: { id: string; actor: string; text: string; kind: string; pace?: number }) => ({ ...r, body: { text: r.text, actor: r.actor, language: detectLanguage(r.text), pace } }));
const night = nightShift();
const shift = night.clips.map((c, i) => {
  const who = night.performers.find((a) => a.id === c.performerId)!;
  return { id: `night-${i}`, actor: who.id, text: c.text, kind: "night", body: { text: c.text, language: detectLanguage(c.text, who.language), voice: lineVoice(who, c) } };
});

const { story, source } = lastTrain(), play = storyToProject(story, source);
const last = play.clips.filter((c) => c.kind === "dialogue").map((c, i) => {
  const who = play.performers.find((a) => a.id === c.performerId)!;
  return { id: `last-${i}`, actor: who.body ?? who.name, text: c.text, kind: "story", body: { text: c.text, language: detectLanguage(c.text, who.language), voice: lineVoice(who, c) } };
});

const SOUNDS = ["train", "auto", "thunder", "pressure-cooker", "door-creak", "dog", "mosquito", "temple-bell"];
const voice = { speaker: "ashok_hi_character", pitch: 0, pace: 1, loudness: 1, temperature: 0.6 };
const sounds = foley.filter((i) => SOUNDS.includes(i.id)).flatMap((i) => i.scripts.map((s, n) => ({ id: `sound-${i.id}-${n + 1}`, actor: i.name, text: s.text, kind: "sound", body: { text: s.text, language: s.language, voice } })));

type Entry = { id: string; trial: number; file?: string; reviewStatus: string; text: string };
const log: Entry[] = existsSync(LOG) ? JSON.parse(readFileSync(LOG, "utf8")) : [];
mkdirSync(`${ROOT}private`, { recursive: true });
mkdirSync(`${ROOT}.cache/auditions`, { recursive: true });
const at = process.argv.indexOf("--only");
const only = at > 0 ? (process.argv[at + 1] ?? "").split(",") : null;
if (process.argv.includes("--dry")) { for (const l of last) console.log(l.id, l.actor, l.body.language, l.body.voice.speaker, l.text); process.exit(); }
let sent = 0, failed = 0;
for (const { body, ...line } of process.argv.includes("--sounds") ? sounds : process.argv.includes("--story") ? last : [...show, ...shift]) {
  if (only ? !only.includes(line.id) : log.some((e) => e.id === line.id && e.text === line.text && e.file && existsSync(ROOT + e.file))) continue;
  const res = await fetch(`${APP}/api/speech`, { method: "POST", headers: { "Content-Type": "application/json", Origin: APP }, body: JSON.stringify(body) });
  const said = (await res.json()) as { audioBase64?: string; model: string; speaker: string; language: string; latencyMs: number; cached: boolean; retries: number; error?: string };
  if (!res.ok || !said.audioBase64) {
    console.error(`FAIL ${line.id}: ${said.error ?? res.status}`);
    if (++failed === 3) break;
    continue;
  }
  if (!said.cached) sent += 1;
  const wav = Buffer.from(said.audioBase64, "base64");
  const clipHash = createHash("sha256").update(wav).digest("hex").slice(0, 16);
  const file = `.cache/auditions/${line.id}__${clipHash}.wav`;
  writeFileSync(ROOT + file, wav);
  const seconds = wav.toString("ascii", 0, 4) === "RIFF" ? (wav.length - 44) / wav.readUInt32LE(28) : null;
  log.push({ ...line, model: said.model, speaker: said.speaker, language: said.language, trial: 1 + log.filter((e) => e.id === line.id).length, clipHash, reviewStatus: "pending", retries: said.retries, latencyMs: said.latencyMs, durationSec: seconds && Math.round(seconds * 100) / 100, notes: "", error: null, timestamp: new Date().toISOString(), file } as Entry);
  writeFileSync(LOG, JSON.stringify(log, null, 2) + "\n");
  console.log(`${said.cached ? "had " : "new "} ${line.id} ${seconds?.toFixed(2)}s`);
}
console.log(`${sent} new requests, ${failed} failed`);
