import { expect, test } from "bun:test";
import { blankProject, type Project } from "../web/src/lib/project/schema.ts";
import { focusClipAt } from "../web/src/lib/project/shots.ts";
import { parseScript, scriptToProject } from "../web/src/lib/project/script.ts";
import { revealed, revealing, revealSeconds, setCurtain, turnAt } from "../web/src/lib/stage/curtain.ts";

test("nobody is seen before the reveal, they come out in order, and hiding puts them all away", () => {
  const real = performance.now;
  let now = 50_000;
  performance.now = () => now;
  try {
    setCurtain(false, true);
    expect([0, 1, 2].map((i) => revealed(i, 3))).toEqual([0, 0, 0]);
    expect(revealing(3)).toBeNull();
    setCurtain(true);
    now += 700;
    const mid = [0, 1, 2].map((i) => revealed(i, 3));
    expect(mid[0]).toBeGreaterThan(mid[1]);
    expect(mid[1]).toBeGreaterThan(mid[2]);
    expect(revealing(3)).toBeCloseTo(0.7);
    expect(turnAt(0.7, 3)).toBe(1);
    now += revealSeconds(3) * 1000;
    expect([0, 1, 2].map((i) => revealed(i, 3))).toEqual([1, 1, 1]);
    setCurtain(false);
    now += 600;
    expect([0, 1, 2].map((i) => revealed(i, 3))).toEqual([0, 0, 0]);
    // Without motion it is a cut, both ways.
    setCurtain(true);
    expect(revealed(2, 3, true)).toBe(1);
  } finally { performance.now = real; setCurtain(false, true); }
});

test("the camera leaves for the next speaker before they start, and never while somebody is still talking", () => {
  const clip = (performerId: string, start: number, duration: number) => ({ id: `${performerId}${start}`, performerId, start, duration, loop: false, assetId: "x" });
  const p = { ...blankProject("t"), performers: [{ id: "a" }, { id: "b" }], clips: [clip("a", 1, 2), clip("b", 5, 2)] } as unknown as Project;
  expect(focusClipAt(p, 2)?.performerId).toBe("a");
  expect(focusClipAt(p, 2.9)?.performerId).toBe("a");
  expect(focusClipAt(p, 4.5)?.performerId).toBe("b");
  expect(focusClipAt(p, 6)?.performerId).toBe("b");
});

test("a night scene is lit warm, and only a frightening one gets the horror light", () => {
  const light = (text: string) => scriptToProject(parseScript(text)).lighting;
  expect(light("INT. KITCHEN - NIGHT\n\nCOOKER: Hello.\nKETTLE: Hi.")).toBe("amber-noir");
  expect(light("INT. KITCHEN - NIGHT\n\nGHOST: Hello.\nKETTLE: Hi.")).toBe("midnight-horror");
});
