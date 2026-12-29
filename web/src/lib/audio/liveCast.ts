import auditions from "@content/auditions.json";
import { ACTOR_IDS, type ActorId } from "@/lib/types";
import { vocalEngine } from "@/lib/audio/engine";
import { isRegular, PLATFORM_ZERO, SHOW_TAKES, transport, useShowStore } from "@/lib/store/show";
import { api } from "@/lib/api";

interface AuditionRow {
  id: string;
  actor: ActorId;
  text: string;
  kind: "foley" | "speech";
}

const SCRIPTS = auditions as AuditionRow[];

function languageFor(text: string): string {
  return /[\u0900-\u097F]/.test(text) ? "hi-IN" : "en-IN";
}

interface Line {
  key: string;
  actor: ActorId;
  text: string;
  pace?: number;
  /** Regular performance for this actor (not a scripted line). */
  take: boolean;
}

// The "-2" scripts are native Devanagari, which Bulbul reads best.
const TAKES: Line[] = SCRIPTS.filter((r) => r.id.endsWith("-2")).map((r) => ({
  key: r.id,
  actor: r.actor,
  text: r.text,
  take: true,
}));
/** What an actor is actually asked to say for their regular sound (captions describe it instead). */
export const takeText = (actor: ActorId) => TAKES.find((t) => t.actor === actor)!.text;
const STRIKE: Line[] = PLATFORM_ZERO.strike.map((l, i) => ({
  key: `strike-${i}-${l.actor}`,
  actor: l.actor,
  pace: l.pace,
  text: l.speak ?? l.text,
  take: false,
}));
/** The words behind a loaded recording. */
export const textOf = (key: string) => [...TAKES, ...STRIKE, ...MISCAST].find((l) => l.key === key)?.text;
const MISCAST: Line[] = PLATFORM_ZERO.miscast.map((l, i) => ({
  key: `miscast-${i}-${l.actor}`,
  actor: l.actor,
  text: l.speak ?? l.text,
  take: false,
}));

class HttpError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function speak(line: Line): Promise<void> {
  const res = await api("/api/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: line.text, actor: line.actor, language: languageFor(line.text), pace: line.pace }),
  });
  const json = (await res.json().catch(() => ({}))) as { audioBase64?: string; error?: string };
  if (!res.ok) throw new HttpError(json.error ?? `HTTP ${res.status}`, res.status);
  if (!json.audioBase64 || !(await vocalEngine.loadBufferFromBase64(line.key, json.audioBase64))) {
    throw new Error("empty or undecodable audio");
  }
}

/** Generate only what is missing, a few at a time; stop at once if the key or live mode is refused. */
async function loadMissing(lines: Line[]): Promise<string[]> {
  const queue = lines.filter((l) => !vocalEngine.hasBuffer(l.key) && !(l.take && vocalEngine.takeFor(l.actor)));
  const errors: string[] = [];
  const worker = async () => {
    for (let line = queue.shift(); line; line = queue.shift()) {
      try {
        await speak(line);
        if (line.take) vocalEngine.setTake(line.actor, line.key);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : "A voice could not be made.");
        if (err instanceof HttpError && [401, 402, 403, 503].includes(err.status)) queue.length = 0;
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return errors;
}

let waking: Promise<void> | null = null;

/** Must start from a user gesture. Approved local takes first, then live Bulbul for the rest. */
export function wakeVoices(): Promise<void> {
  waking ??= wake().finally(() => {
    waking = null;
  });
  return waking;
}

async function wake(): Promise<void> {
  const store = useShowStore;
  const unlocked = await vocalEngine.unlock();
  store.setState({ audioUnlocked: unlocked });
  if (!unlocked || store.getState().voices === "ready") return;
  const said = store.getState().statusMessage;
  store.setState({ voices: "loading" });

  await Promise.all(
    SHOW_TAKES.map(async (take) => {
      const buf = await vocalEngine.loadBuffer(take.id, take.url);
      if (buf && isRegular(take) && !vocalEngine.takeFor(take.actor)) vocalEngine.setTake(take.actor, take.id);
    })
  );
  // A performer whose own noise did not convince anybody speaks a line that did, instead of asking for that noise again.
  for (const take of SHOW_TAKES) if (vocalEngine.hasBuffer(take.id) && !vocalEngine.takeFor(take.actor)) vocalEngine.setTake(take.actor, take.id);
  const approved = new Set(SHOW_TAKES.map((t) => t.actor));
  const errors = await loadMissing([...TAKES, ...STRIKE]);

  transport.fitDialogue(
    Object.fromEntries([
      ...PLATFORM_ZERO.intro.map((l, i) => [`intro-${i}-${l.actor}`, vocalEngine.durationOf(vocalEngine.takeFor(l.actor))]),
      ...STRIKE.map((l) => [l.key, vocalEngine.durationOf(l.key)]),
    ])
  );
  const heard = ACTOR_IDS.filter((id) => vocalEngine.takeFor(id));
  const live = heard.some((id) => !approved.has(id));
  store.setState((s) => ({
    voices: heard.length ? "ready" : "silent",
    mode: !heard.length ? "rehearsal" : live ? "live" : "approved",
    actors: s.actors.map((a) =>
      heard.includes(a.id) && a.source !== "local-import"
        ? { ...a, source: approved.has(a.id) ? ("approved" as const) : ("live" as const) }
        : a
    ),
    // A direction given while the voices were loading has already been answered, and that answer stays.
    statusMessage: s.statusMessage !== said ? s.statusMessage : errors.length
      ? `${heard.length} of 10 performers have a voice.${errors.some((e) => /disabled|503/.test(e)) ? " The others need live voices, which are off here." : ` ${errors[0]}`}`
      : `${heard.length} voices on stage.`,
  }));
  if (heard.length) void loadMissing(MISCAST);
}
