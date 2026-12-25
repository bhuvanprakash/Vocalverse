import type { LightingTheme } from "../types";

export interface ThemePalette {
  bg: string;
  fog: string;
  ambient: string;
  ambientIntensity: number;
  key: string;
  keyIntensity: number;
  rim: string;
  spot: string;
  spotIntensity: number;
  floor: string;
  accent: string;
}

export const THEME_PALETTES: Record<LightingTheme, ThemePalette> = {
  "warm-platform": {
    bg: "#15172B",
    fog: "#15172B",
    ambient: "#FFF1D6",
    ambientIntensity: 0.55,
    key: "#FFCA58",
    keyIntensity: 2.1,
    rim: "#9B78FF",
    spot: "#FFF1D6",
    spotIntensity: 18,
    floor: "#242742",
    accent: "#E4414C",
  },
  "warm-vaudeville": {
    bg: "#211622",
    fog: "#211622",
    ambient: "#FFF1D6",
    ambientIntensity: 0.72,
    key: "#FFCA58",
    keyIntensity: 2.6,
    rim: "#E4414C",
    spot: "#FFCA58",
    spotIntensity: 24,
    floor: "#2E2030",
    accent: "#FFCA58",
  },
  "midnight-horror": {
    bg: "#090B14",
    fog: "#0A0E1B",
    ambient: "#56638A",
    ambientIntensity: 0.25,
    key: "#54D6A5",
    keyIntensity: 1.4,
    rim: "#9B78FF",
    spot: "#54D6A5",
    spotIntensity: 20,
    floor: "#111624",
    accent: "#54D6A5",
  },
  "velvet-drama": {
    bg: "#1D101B",
    fog: "#1D101B",
    ambient: "#FFD8C2",
    ambientIntensity: 0.42,
    key: "#E4414C",
    keyIntensity: 2.4,
    rim: "#FFCA58",
    spot: "#FFF1D6",
    spotIntensity: 22,
    floor: "#2A1624",
    accent: "#E4414C",
  },
  "neon-orbit": {
    bg: "#0B1026",
    fog: "#0B1026",
    ambient: "#85B7FF",
    ambientIntensity: 0.45,
    key: "#54D6A5",
    keyIntensity: 2.2,
    rim: "#9B78FF",
    spot: "#9B78FF",
    spotIntensity: 26,
    floor: "#121B3A",
    accent: "#9B78FF",
  },
  "amber-noir": {
    bg: "#121014",
    fog: "#121014",
    ambient: "#A88D68",
    ambientIntensity: 0.3,
    key: "#FFCA58",
    keyIntensity: 2.5,
    rim: "#54D6A5",
    spot: "#FFCA58",
    spotIntensity: 28,
    floor: "#1D191E",
    accent: "#FFCA58",
  },
  "circus-chaos": {
    bg: "#1C112B",
    fog: "#1C112B",
    ambient: "#FFF1D6",
    ambientIntensity: 0.65,
    key: "#E4414C",
    keyIntensity: 2.8,
    rim: "#54D6A5",
    spot: "#FFCA58",
    spotIntensity: 30,
    floor: "#2A1940",
    accent: "#E4414C",
  },
};
