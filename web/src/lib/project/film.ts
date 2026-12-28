import type { FilmLook, Project } from "./schema.ts";

type Rgb = readonly [number, number, number];
export interface Film { name: string; /** Colour, contrast, lifted blacks, grain and dark corners. */ sat: number; con: number; fade: number; grain: number; edge: number; gain: Rgb; lift: Rgb; /** Roughly the same thing for a small picture. */ css: string }
const film = (name: string, css: string, o: Partial<Film> = {}): Film => ({ name, css, sat: 1, con: 1, fade: 0, grain: 0.035, edge: 0.5, gain: [1, 1, 1], lift: [0, 0, 0], ...o });

export const FILMS: Record<FilmLook, Film> = {
  natural: film("Natural", "none"),
  golden: film("Golden hour", "sepia(.35) saturate(1.35) brightness(1.06)", { sat: 1.12, con: 1.04, gain: [1.14, 1.01, 0.8], lift: [0.012, 0.004, 0] }),
  monsoon: film("Monsoon", "saturate(.7) hue-rotate(12deg) contrast(1.05) brightness(.96)", { sat: 0.72, con: 1.08, gain: [0.87, 1.02, 1.08], lift: [0, 0.012, 0.024] }),
  moonlight: film("Moonlight", "saturate(.45) sepia(.3) hue-rotate(180deg) brightness(.9)", { sat: 0.5, con: 1.06, gain: [0.72, 0.9, 1.26], lift: [0, 0.004, 0.03], edge: 0.8 }),
  colour: film("Bollywood colour", "saturate(1.7) contrast(1.1)", { sat: 1.5, con: 1.12 }),
  noir: film("Black and white", "grayscale(1) contrast(1.3)", { sat: 0, con: 1.32, grain: 0.075, edge: 1 }),
  old: film("Old film", "sepia(.85) contrast(.9) brightness(1.02)", { sat: 0.22, con: 0.95, fade: 0.055, grain: 0.11, edge: 1.15, gain: [1.13, 0.99, 0.76] }),
  dream: film("Dream", "saturate(1.1) brightness(1.15) contrast(.85)", { sat: 1.08, con: 0.88, fade: 0.075, gain: [1.06, 0.98, 1.07], edge: 0.25 }),
};

export type Picture = Project["picture"];
/** The chosen look, blended towards the plain picture. */
export function filmOf({ look, strength }: Picture): Film {
  const a = FILMS.natural, b = FILMS[look], mix = (x: number, y: number) => x + (y - x) * strength;
  const three = (x: Rgb, y: Rgb): Rgb => [mix(x[0], y[0]), mix(x[1], y[1]), mix(x[2], y[2])];
  return { ...b, sat: mix(a.sat, b.sat), con: mix(a.con, b.con), fade: mix(a.fade, b.fade), grain: mix(a.grain, b.grain), edge: mix(a.edge, b.edge), gain: three(a.gain, b.gain), lift: three(a.lift, b.lift) };
}
