import { ease, type Moment, type Playing, type Subject } from "./perform.ts";
import { rain } from "./rain.ts";
import { thunder } from "./thunder.ts";
import { train } from "./train.ts";

const CAST = [train, rain, thunder] as unknown as readonly Subject[];
const LEVEL: Record<string, number> = { train: 0.75, rain: 0.8, thunder: 0.95 };
const own = (m: Moment, s: Subject): Moment => {
  const become = m.each?.[s.id] ?? m.become;
  if (s.id === "train") return { ...m, become };
  // The weather stays where it is while the train leaves, and it falls harder the further it has gone.
  return { become, speed: s.id === "rain" ? 2.2 + 2.6 * become : 0.2, side: s.id === "rain" ? 0 : 0.35, away: 0 };
};

/** Three people talking on a platform, who turn into a train leaving in a storm. */
export const storm: Subject<unknown[]> = {
  id: "storm", actor: "train", cast: CAST.map((s) => s.id), name: "Storm", title: "This whole storm is three people talking.",
  about: "The train, the rain and the thunder at once, each with their own slider. No sound effects are used.",
  watch: "Watch them become a storm", take: "", call: "Whistle",
  pace: train.pace,
  forge: () => [],
  parts: (f) => CAST.flatMap((s, i) => s.parts(f[i])),
  on(ctx, out, f) {
    const voices: Playing["voices"] = {};
    const all = CAST.map((s, i) => {
      const g = ctx.createGain();
      g.gain.value = LEVEL[s.id];
      g.connect(out);
      voices[s.id] = g;
      return { s, playing: s.on(ctx, g, f[i]) };
    });
    let struck = -Infinity;
    return {
      voices,
      beat(when, m, n) {
        for (const { s, playing } of all) {
          if (s.id === "thunder") {
            if (when - struck < 6.4) continue;
            struck = when;
            // Never on the same beat as the others: three people do not start talking at once.
            playing.beat(when + 0.35, own(m, s), n);
          } else playing.beat(when + (s.id === "rain" ? 0.5 / m.speed : 0), own(m, s), n);
        }
      },
      call: (when, m) => all[0].playing.call?.(when, own(m, all[0].s)),
      set: (when, m) => all.forEach(({ s, playing }) => playing.set(when, own(m, s))),
      stop: () => all.forEach(({ playing }) => playing.stop()),
    };
  },
  scene: {
    seconds: 38, calls: [16.5, 26],
    moment: (t) => {
      const each = { rain: ease(5, 12, t), thunder: ease(8.5, 13, t), train: ease(12, 20, t) };
      return { each, become: (each.rain + each.thunder + each.train) / 3, speed: 1.9 + 0.7 * ease(12, 20, t) + 3.2 * ease(20, 32, t), side: -0.2 + 0.95 * ease(27, 36, t), away: ease(28, 38, t) };
    },
  },
};
