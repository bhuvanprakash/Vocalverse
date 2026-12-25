import presetsData from "../../../../content/presets.json" with { type: "json" };
import type { PresetDefinition } from "../types.ts";

export const PRESETS = presetsData as PresetDefinition[];

export function findPreset(id: string): PresetDefinition | undefined {
  return PRESETS.find((p) => p.id === id);
}
