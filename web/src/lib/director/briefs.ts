export interface WorldTemplate {
  id: string;
  title: string;
  use: string;
  brief: string;
}

export const WORLD_TEMPLATES: WorldTemplate[] = [
  {
    id: "platform-1998",
    title: "Platform, 1998",
    use: "Short film previz",
    brief:
      "A railway station in India, 1998. Heavy rainfall. A little girl is waiting for her father. A train approaches from the distance. Make it emotionally intense.",
  },
  {
    id: "monsoon-horror",
    title: "Monsoon horror",
    use: "YouTube night scene",
    brief:
      "Monsoon night on the platform. Make it horror. Heavy rainfall. Remove the crowd. Distant thunder. Frightened announcer.",
  },
  {
    id: "history-class",
    title: "History class",
    use: "Teachers",
    brief:
      "A history class in Delhi. Make it drama. The announcer is theatrical. Quiet crowd. Soft rain outside the window.",
  },
  {
    id: "podcast-night",
    title: "Audio drama night",
    use: "Podcast",
    brief:
      "Cinematic audio drama. Emotionally intense rain. Train approaches from the distance. Mute the wind. Louder chai stall.",
  },
];

export interface StoryBeat {
  kicker: string;
  lines: string[];
  mapped: string[];
}

export function deriveStoryBeats(brief: string): StoryBeat {
  const text = brief.trim();
  const lower = text.toLowerCase();
  const mapped: string[] = [];
  const lines: string[] = [];

  if (/1998|india|station|platform|railway/.test(lower)) {
    lines.push("Miniature station holds. Same ten voices. No extra body on the call sheet.");
  }
  if (/rain|monsoon/.test(lower)) {
    lines.push("बारिश बोल रही है — rain is a voice, not a sample library.");
    mapped.push("rain");
  }
  if (/girl|child|father|waiting/.test(lower)) {
    lines.push("A child waiting is told by the mix (distant train, heavy rain, quiet crowd) — not a fake eleventh actor.");
    mapped.push("train", "rain", "chai", "steps");
  }
  if (/announcer|fright|teacher|theatrical/.test(lower)) {
    lines.push("कृपया ध्यान दें — announcer keeps the human centre.");
    mapped.push("announcer");
  }
  if (/horror|night/.test(lower)) {
    lines.push("Night grade on the same clay station. Redirects do not rebuild the world.");
  }
  if (!lines.length) {
    lines.push("Every object stays a voice actor. Edit one lane. Export the recipe.");
  }

  const kicker = /horror/.test(lower)
    ? "Horror night"
    : /drama|emotional|intense|1998/.test(lower)
      ? "Dramatic previz"
      : /chaos|pigeon|opera/.test(lower)
        ? "Playground miscast"
        : "Studio world";

  return { kicker, lines: lines.slice(0, 4), mapped: [...new Set(mapped)] };
}
