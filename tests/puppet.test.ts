import { expect, test } from "bun:test";
import { coatOf, headOf, legOf } from "../web/src/lib/stage/puppet";

test("a puppet seen from afar uses the same points and about a quarter of the triangles", () => {
  for (const g of [headOf("#9C6340", true, false), coatOf(), legOf()]) {
    const half = g.userData.half as number[], ratio = half.length / g.index!.count;
    expect(half.length % 3).toBe(0);
    expect(Math.max(...half)).toBeLessThan(g.attributes.position.count);
    expect(ratio).toBeGreaterThan(0.2);
    expect(ratio).toBeLessThan(0.45);
  }
});
