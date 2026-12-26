/**
 * Gives every connected Sarvam product one small real job, through the running app, and checks the answer makes sense.
 * What passed is written to content/product-check.json with its time, and the Lab shows that. What failed is taken out of it.
 * About 8 billed requests. Nothing is recorded from anybody: the voice that Dictate and Saaras hear is the one Bulbul just made.
 *
 * bun tools/check-products.ts          (APP=http://… for another address)
 */
import { readFileSync, writeFileSync } from "node:fs";

const APP = process.env.APP ?? "http://127.0.0.1:3000";
const FILE = new URL("../content/product-check.json", import.meta.url);
const record = JSON.parse(readFileSync(FILE, "utf8")) as Record<string, { at: string; did: string }>;
const LINE = "बारिश को पाँच सेकंड बाद रोक दो।";
type Product = { product: string; lastOk: string | null; module: string | null };

async function ask<T>(path: string, body?: object | FormData): Promise<T> {
  const form = body instanceof FormData;
  const res = await fetch(APP + path, body ? { method: "POST", body: form ? body : JSON.stringify(body), headers: form ? {} : { "Content-Type": "application/json" } } : {});
  const got = await res.json();
  if (!res.ok) throw new Error(got.error ?? `HTTP ${res.status}`);
  return got as T;
}
const need = (ok: unknown, what: string) => { if (!ok) throw new Error(what); };
const products = async () => (await ask<{ products: Product[] }>("/api/integrations")).products;
let failures = 0;

/** A pass needs a sensible answer and the server's own word that Sarvam really replied, so a cached or offline answer never counts. */
async function check(names: string[], job: () => Promise<string[]>) {
  const before = await products(), start = Date.now();
  let did: string[] = [], problem = "";
  try { did = await job(); } catch (err) { problem = (err as Error).message; }
  const after = await products();
  names.forEach((name, i) => {
    const now = after.find((p) => p.product === name)?.lastOk, was = before.find((p) => p.product === name)?.lastOk;
    if (did[i] && now && now !== was) {
      record[name] = { at: now, did: did[i] };
      console.log(`ok    ${name}: ${did[i]} (${((Date.now() - start) / 1000).toFixed(1)} s)`);
    } else {
      delete record[name];
      failures += 1;
      console.log(`FAIL  ${name}: ${problem || "Sarvam was not reached, or did not answer"}`);
    }
  });
}

let sound: Blob | undefined;
await check(["Bulbul"], async () => {
  const got = await ask<{ audioBase64: string; cached: boolean }>("/api/speech", { text: LINE, language: "hi-IN", actor: "announcer", trial: 1 + Math.floor(Math.random() * 100) });
  const bytes = Buffer.from(got.audioBase64, "base64");
  need(bytes.subarray(0, 4).toString() === "RIFF" && bytes.length > 20_000, "that was not a sound");
  sound = new Blob([bytes], { type: "audio/wav" });
  need(!got.cached, "answered from the cache, run it again");
  return ["spoke a Hindi line"];
});
const heard = (field: Record<string, string>) => {
  need(sound, "there was no Bulbul voice to listen to");
  const form = new FormData();
  form.append("audio", sound!, "line.wav");
  for (const [k, v] of Object.entries(field)) form.append(k, v);
  return form;
};
await Promise.all([
  check(["Saaras"], async () => {
    const { transcript } = await ask<{ transcript: string }>("/api/audition", heard({}));
    need(transcript.includes("बारिश"), `heard “${transcript}”`);
    return ["heard a spoken direction"];
  }),
  check(["Dictate"], async () => {
    const got = await ask<{ text?: string }>("/api/import/dictate", heard({ seconds: "5", language: "hi-IN" }));
    need(got.text?.includes("बारिश"), `wrote “${got.text}”`);
    return ["wrote down a spoken line"];
  }),
  check(["Mayura"], async () => {
    const { texts } = await ask<{ texts: string[] }>("/api/translate", { texts: ["The train is late again tonight."], target: "ta-IN" });
    need(/[\u0B80-\u0BFF]/.test(texts[0]), `answered “${texts[0]}”`);
    return ["translated a line into Tamil"];
  }),
  check(["Sarvam 105B", "Sarvam Prism"], async () => {
    const cast = [{ id: "rain", name: "Rain", x: 0, z: -4, volume: 0.6 }, { id: "train", name: "Train", x: 2, z: -3, volume: 0.6 }];
    // Nobody is named, because Prism is only asked when it is unclear that this is a stage direction.
    const got = await ask<{ actions: { type: string }[] }>("/api/studio/direct", { command: "Make everybody sound nervous", revision: 0, scene: { genre: "default", environment: "station", seconds: 12, cast } });
    need(got.actions?.length, "gave no edits");
    return ["turned a direction into edits", "recognised a stage direction"];
  }),
  check(["Document AI"], async () => {
    const form = new FormData();
    form.append("file", new Blob([readFileSync(new URL("./check-page.png", import.meta.url))], { type: "image/png" }), "page.png");
    form.append("language", "indic");
    form.append("writing", "printed");
    const { job } = await ask<{ job: string }>("/api/import/document", form);
    for (let i = 0; i < 30; i += 1) {
      const now = await ask<{ state: string; pages?: { blocks: { text: string }[] }[] }>(`/api/import/document?job=${job}`);
      if (now.state === "done") {
        const text = now.pages!.flatMap((p) => p.blocks.map((b) => b.text)).join(" ");
        need(text.includes("कबूतर") && /pigeon/i.test(text), `read “${text.slice(0, 120)}”`);
        return ["read a printed page in Hindi and English"];
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    throw new Error("still reading after a minute");
  }),
]);
writeFileSync(FILE, `${JSON.stringify(record, null, 2)}\n`);
console.log(failures ? `${failures} did not pass.` : "All seven passed.");
process.exit(failures ? 1 : 0);
