import { expect, test } from "bun:test";
import { z } from "../web/node_modules/zod";
import { api } from "../web/src/lib/api";
import { jsonRoute, uploadRoute } from "../web/src/lib/server/http";

const echo = jsonRoute("guard-test", 3, z.object({ a: z.number() }), async (b) => b);
const post = (body: string, headers: Record<string, string> = {}) => echo(new Request("http://x/api", { method: "POST", body, headers }));

test("another website cannot spend this one's credits", async () => {
  expect((await post('{"a":1}', { "sec-fetch-site": "cross-site" })).status).toBe(403);
  expect((await post('{"a":1}', { "sec-fetch-site": "same-origin", "x-forwarded-for": "1.1.1.1" })).status).toBe(200);
});
test("broken and oversized bodies are refused, and one visitor cannot hurry", async () => {
  const me = { "x-forwarded-for": "2.2.2.2, 9.9.9.9" };
  expect((await post("{", me)).status).toBe(400);
  expect((await post(`"${"x".repeat(300_001)}"`, me)).status).toBe(413);
  expect((await post('{"a":1}', me)).status).toBe(200);
  expect((await post('{"a":1}', me)).status).toBe(429);
});
test("an upload over the limit is refused by its declared size", async () => {
  const up = uploadRoute("guard-up", 5, 1000, async () => ({}));
  expect((await up(new Request("http://x", { method: "POST", headers: { "content-length": "20000" }, body: "x" }))).status).toBe(413);
});
test("what the host or the network says is put in plain words", async () => {
  const real = globalThis.fetch;
  try {
    globalThis.fetch = (async () => new Response("FUNCTION_PAYLOAD_TOO_LARGE", { status: 413 })) as unknown as typeof fetch;
    await expect(api("/api/x")).rejects.toThrow("too big to send");
    globalThis.fetch = (async () => { throw new TypeError("Failed to fetch"); }) as unknown as typeof fetch;
    await expect(api("/api/x")).rejects.toThrow("Check your connection");
  } finally { globalThis.fetch = real; }
});
