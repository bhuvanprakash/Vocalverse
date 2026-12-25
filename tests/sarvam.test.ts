import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sarvam, SarvamError, chatJson, prismChoose, usageReport } from "../web/src/lib/server/sarvam.ts";
import { synthesizeWithBulbul } from "../web/src/lib/server/bulbul.ts";
import { SpeechRequestSchema } from "../web/src/lib/server/schemas.ts";
import { POST as direct } from "../web/src/app/api/studio/direct/route.ts";
import { POST as scene } from "../web/src/app/api/studio/scene/route.ts";
import { TEMPLATES } from "../web/src/lib/project/scene.ts";

// No test here touches the network: fetch is replaced, and the key is fake.
const real = { fetch: globalThis.fetch, env: { ...process.env } };
let calls: { url: string; init: RequestInit }[] = [];
let replies: (() => Response | Promise<Response>)[] = [];
const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status });
const chat = (content: unknown) => json({ choices: [{ message: { content: JSON.stringify(content) } }] });

before(() => {
  Object.assign(process.env, { ENABLE_LIVE: "true", SARVAM_API_KEY: "test-key", SARVAM_MAX_CALLS_PER_DAY: "500", BULBUL_MODEL: "bulbul:v4-flash", BULBUL_CACHE_DIR: join(tmpdir(), `vv-test-${process.pid}`) });
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    // The director asks Prism and 105B at once, so answers are matched by address.
    if (String(url).endsWith("/v2/systemone")) return prism();
    return (replies.shift() ?? json({}, 500))();
  }) as typeof fetch;
});
let prism: () => Response = json({}, 500) as () => Response;
beforeEach(() => { calls = []; replies = []; prism = json({}, 500) as () => Response; });
after(() => { globalThis.fetch = real.fetch; process.env = real.env; });

const post = (route: (r: Request) => Promise<Response>, body: unknown) => route(new Request("http://localhost/", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": String(Math.random()) } }));
const stage = { genre: "comedy", environment: "station", seconds: 10, cast: [{ id: "a", name: "Raghu" }] };

test("retries a busy server once, never a refused key or empty wallet", async () => {
  let retried = 0;
  replies = [json({}, 429), json({ ok: 1 })];
  await sarvam("X", "/x", {}, { onRetry: () => { retried += 1; } });
  assert.deepEqual([calls.length, retried], [2, 1]);
  for (const status of [402, 403]) {
    calls = [];
    replies = [json({ error: { message: "no" } }, status), json({})];
    await assert.rejects(sarvam("X", "/x", {}), (e: SarvamError) => e.status === status);
    assert.equal(calls.length, 1);
  }
});

test("stops when live mode is off or the daily budget is spent", async () => {
  process.env.ENABLE_LIVE = "false";
  await assert.rejects(sarvam("X", "/x", {}), (e: SarvamError) => e.status === 503);
  process.env.ENABLE_LIVE = "true";
  process.env.SARVAM_MAX_CALLS_PER_DAY = String(usageReport().calls);
  await assert.rejects(sarvam("X", "/x", {}), /budget/);
  process.env.SARVAM_MAX_CALLS_PER_DAY = "500";
  assert.equal(calls.length, 0);
});

test("Bulbul gets the documented fields, identical requests share one call, unknown voices are refused", async () => {
  const text = `परीक्षण ${Math.random()}`;
  const voice = { speaker: "ashok_hi_character", pitch: 0, pace: 1, loudness: 1 };
  replies = [json({ request_id: "r1", audios: ["UklGRg=="] })];
  const [a, b] = await Promise.all([synthesizeWithBulbul({ text, language: "hi-IN", voice }), synthesizeWithBulbul({ text, language: "hi-IN", voice })]);
  assert.equal(calls.length, 1);
  assert.equal(a.audioBase64, b.audioBase64);
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { text, language_code: "hi-IN", model: "bulbul:v4-flash", ...voice });
  assert.equal((calls[0].init.headers as Record<string, string>)["api-subscription-key"], "test-key");
  assert.equal((await synthesizeWithBulbul({ text, language: "hi-IN", voice })).cached, true);
  await assert.rejects(synthesizeWithBulbul({ text, language: "hi-IN", voice: { ...voice, speaker: "nobody" } }), /not available/);
  await assert.rejects(synthesizeWithBulbul({ text, language: "hi-IN", voice, model: "bulbul:v99" }), /not enabled/);
  assert.equal(SpeechRequestSchema.safeParse({ text, language: "hi-IN", voice: { ...voice, pace: 9 } }).success, false);
  assert.equal(SpeechRequestSchema.safeParse({ text, language: "fr-FR", voice }).success, false);
});

test("malformed model JSON is an error, not a crash", async () => {
  replies = [json({ choices: [{ message: { content: "sure! here you go" } }] })];
  await assert.rejects(chatJson("s", "u"), /valid JSON/);
  prism = json({ answers: { q: { choice: "a", confidence: 0.9 } } }) as () => Response;
  assert.equal((await prismChoose("s", { q: { instructions: "?", criteria: { a: "", b: "" } } })).q.choice, "a");
});

test("director route: valid edits pass, invented operations are refused whole, off-topic is turned away", async () => {
  replies = [chat({ summary: "Quieter", actions: [{ type: "set_volume", target: "a", value: 0.2 }] })];
  const ok = await post(direct, { command: "quieter", revision: 7, scene: stage });
  assert.deepEqual([ok.status, (await ok.json()).baseRevision], [200, 7]);
  replies = [chat({ summary: "x", actions: [{ type: "set_volume", target: "a", value: 0.2 }, { type: "run_code", code: "alert(1)" }] })];
  assert.equal((await post(direct, { command: "x", revision: 1, scene: stage })).status, 422);
  replies = [chat({ summary: "x", actions: [{ type: "set_volume", target: "a", value: 50 }] })];
  assert.equal((await post(direct, { command: "x", revision: 1, scene: stage })).status, 422);
  prism = json({ answers: { kind: { choice: "other", confidence: 0.97 } } }) as () => Response;
  replies = [chat({ summary: "x", actions: [{ type: "set_genre", genre: "comedy" }] })];
  assert.match((await (await post(direct, { command: "sort a list", revision: 1, scene: stage })).json()).error, /stage direction/);
  assert.equal((await post(direct, { command: "", revision: 1, scene: stage })).status, 400);
});

test("scene route returns a checked plan, and Prism only recasts when sure", async () => {
  prism = json({ answers: { p0: { choice: "scared", confidence: 0.95 }, p1: { choice: "sad", confidence: 0.2 } } }) as () => Response;
  replies = [chat(TEMPLATES[0].plan)];
  const body = await (await post(scene, { brief: "a pigeon applies for a job" })).json();
  assert.equal(body.plan.performers[0].emotion, "scared");
  assert.equal(body.plan.performers[1].emotion, TEMPLATES[0].plan.performers[1].emotion);
  replies = [chat({ title: "x" })];
  assert.equal((await post(scene, { brief: "a pigeon applies for a job" })).status, 502);
});
