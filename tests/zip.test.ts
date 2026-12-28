import { expect, test } from "bun:test";
import { unzip, zip } from "../web/src/lib/project/files.ts";

test("what was zipped comes back the same, and other zips are refused", async () => {
  const files = [{ name: "01-कहानी.vocalverse.json", data: new TextEncoder().encode("{}") }, { name: "b.wav", data: new Uint8Array([1, 2, 3, 0x50, 0x4b, 3, 4]) }];
  const packed = new Uint8Array(await zip(files).arrayBuffer());
  expect(unzip(packed).map((f) => [f.name, [...f.data]])).toEqual(files.map((f) => [f.name, [...f.data]]));
  expect(unzip(new TextEncoder().encode("this is not a zip file, only words"))).toEqual([]);
  const squeezed = packed.slice();
  squeezed[8] = 8;
  expect(() => unzip(squeezed)).toThrow(/not made by VOCALVERSE/);
  expect(() => unzip(packed.slice(0, 50))).toThrow(/not made by VOCALVERSE/);
});
