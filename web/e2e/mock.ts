import type { Page } from "@playwright/test";

/** A real, decodable WAV: a wobbling tone with silence around it, like a spoken clip. */
export function wav(seconds: number): string {
  const rate = 8000;
  const n = Math.round(seconds * rate);
  const b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = rate * 0.1; i < n - rate * 0.1; i += 1) {
    b.writeInt16LE(Math.round(9000 * Math.sin((i / rate) * 440 * Math.PI) * (0.6 + 0.4 * Math.sin((i / rate) * 14))), 44 + Math.floor(i) * 2);
  }
  return b.toString("base64");
}

/** Stands in for Bulbul, so tests never spend Sarvam credits. Returns every request body it saw. */
export async function mockSpeech(page: Page, secondsFor = (text: string) => Math.max(0.6, Math.min(3, text.length / 22))) {
  const asked: { text: string }[] = [];
  await page.route("**/api/speech", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { live: true, model: "bulbul:v4-flash", models: ["bulbul:v4-flash", "bulbul:v3"] } });
    const body = route.request().postDataJSON() as { text: string };
    asked.push(body);
    return route.fulfill({ json: { audioBase64: wav(secondsFor(body.text)), requestId: `mock-${asked.length}`, model: "bulbul:v4-flash", speaker: "mock", latencyMs: 321, retries: 0, cached: false } });
  });
  return asked;
}

/** Fails the test on any uncaught page error. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

export const countStarts = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { starts: number };
    w.starts = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.context instanceof AudioContext) w.starts += 1;
      return start.apply(this, args as []);
    };
  });
export const starts = (page: Page) => page.evaluate(() => (window as unknown as { starts: number }).starts);
