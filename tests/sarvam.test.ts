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
const stage = { genre: "comedy", environment: "station", seconds: 10, cast: [{ id: "a", name: "Raghu", lines: [{ n: 0, at: 1, text: "बस। मैं नहीं करूँगा।" }] }] };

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
  const invented = chat({ summary: "x", actions: [{ type: "set_volume", target: "a", value: 0.2 }, { type: "run_code", code: "alert(1)" }] });
  replies = [invented, chat({ summary: "Quieter", actions: [{ type: "set_volume", target: "a", value: 0.2 }] })];
  assert.equal((await post(direct, { command: "x", revision: 1, scene: stage })).status, 200, "it may correct itself once");
  replies = [invented, invented];
  assert.equal((await post(direct, { command: "x", revision: 1, scene: stage })).status, 422);
  const loud = chat({ summary: "x", actions: [{ type: "set_volume", target: "a", value: 50 }] });
  replies = [loud, loud];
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
  replies = [chat({ title: "x" }), chat(TEMPLATES[0].plan)];
  assert.equal((await post(scene, { brief: "a pigeon applies for a job" })).status, 200, "it may correct itself once");
  const stray = structuredClone(TEMPLATES[0].plan);
  stray.timeline[1].performer = "Nobody";
  replies = [chat(stray), chat(stray)];
  assert.match((await (await post(scene, { brief: "a pigeon applies for a job" })).json()).error, /Nobody/, "a line is never dropped in silence");
  replies = [chat({ title: "x" }), chat({ title: "x" })];
  assert.equal((await post(scene, { brief: "a pigeon applies for a job" })).status, 502);
});

// Every reply below is one Sarvam 105B really gave.
test("director route: noise is dropped, and edits that point at nothing are sent back once", async () => {
  const ask = async (...answers: unknown[]) => {
    calls = [];
    replies = answers.map((actions) => chat({ summary: "x", actions }));
    const res = await post(direct, { command: "Raghu", revision: 1, scene: stage });
    return { status: res.status, body: await res.json(), asked: calls.filter((c) => c.url.endsWith("/chat/completions")) };
  };
  const quiet = [{ type: "set_volume", target: "a", value: 0.2 }];
  const extra = await ask([{ type: "generate_dialogue", target: "a", text: "बस", kind: "dialogue" }]);
  assert.deepEqual([extra.status, extra.asked.length, extra.body.actions], [200, 1, [{ type: "generate_dialogue", target: "a", text: "बस" }]]);
  const lost: [unknown, RegExp][] = [
    [{ type: "set_delivery", clip: { who: "a", kind: "dialogue", pick: "selected" }, emotion: "sad" }, /nothing is selected/],
    [{ type: "add_event", name: "e", when: "after_event", event: "Raghu speaks", then: [{ do: "stop", target: "a" }] }, /no event called/],
    [{ type: "set_emotion", target: "ghost", emotion: "sad" }, /nobody called/],
    [{ type: "generate_dialogue", target: "a", text: "(whispering)" }, /at least 1 character/],
  ];
  for (const [action, why] of lost) {
    const r = await ask([action], quiet);
    assert.deepEqual([r.status, r.asked.length], [200, 2]);
    assert.match(String(r.asked[1].init.body), why);
    assert.equal((await ask([action], [action])).status, 422);
  }
  assert.equal((await ask([{ type: "set_emotion", target: "a", emotion: "proud" }, { type: "set_emotion", target: "a", emotion: "scared" }], quiet)).asked.length, 2);
  assert.equal((await ask([{ type: "generate_dialogue", target: "a", text: "टिप टिप... (whispering)" }])).body.actions[0].text, "टिप टिप...");
  const rewrite = (text: string) => [{ type: "replace_dialogue", target: "a", text, index: 0 }];
  const same = await ask(rewrite("बस, मैं नहीं करूँगा..."), rewrite("अंधेरे में कोई इंजन नहीं चलता।"));
  assert.deepEqual([same.asked.length, same.body.actions[0].text], [2, "अंधेरे में कोई इंजन नहीं चलता।"], "old words with new dots are not a rewrite");
  assert.equal((await ask([...rewrite("बस मैं नहीं करूँगा"), ...quiet], [...rewrite("बस मैं नहीं करूँगा"), ...quiet])).body.actions.length, 1, "the rest still happens, and the summary says so");
  assert.equal((await ask([{ type: "set_environment", environment: "theatre" }])).body.actions[0].type, "change_environment");
  const late = await ask([{ type: "generate_dialogue", target: "a", text: "सुनो", at: 1.1 }]);
  assert.deepEqual([late.asked.length, "at" in late.body.actions[0]], [1, false], "nobody is talked over");
  const later = await ask([{ type: "add_character", name: "Dog", text: "भौं" }, { type: "set_emotion", target: "Dog", emotion: "sad" }]);
  assert.equal(later.asked.length, 1, "someone added a moment ago may be named");
});

test("director route: unnumbered rewrites go to one line each", async () => {
  const cast = [{ id: "a", name: "Raghu", lines: [{ n: 0, at: 0, sound: true, text: "छुक" }, { n: 1, at: 1, text: "एक" }, { n: 2, at: 2, text: "दो" }] }];
  const go = async (...texts: string[]) => {
    replies = [chat({ summary: "x", actions: texts.map((text) => ({ type: "replace_dialogue", target: "a", text })) })];
    const body = await (await post(direct, { command: "Raghu", revision: 1, scene: { ...stage, cast } })).json();
    return body.actions.map((a: { index?: number }) => a.index);
  };
  assert.deepEqual(await go("नया", "और नया"), [1, 2]);
  assert.deepEqual(await go("छुक छुक", "नया", "और नया"), [0, 1, 2]);
  assert.deepEqual(await go("नया"), [undefined]);
});
