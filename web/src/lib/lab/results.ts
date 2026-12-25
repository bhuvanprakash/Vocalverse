import { ACTOR_IDS, type ActorId, type LabTrial, type TakeEntry } from "../types.ts";

export function seededShuffle<T>(items: readonly T[], seed = 42): T[] {
  const arr = [...items];
  let s = seed >>> 0;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildBlindTrials(takes: readonly TakeEntry[], seed = Date.now()): LabTrial[] {
  const foley = takes.filter((t) => t.kind === "foley");
  if (!foley.length) return [];
  const shuffled = seededShuffle(foley, seed);
  return shuffled.map((take, idx) => {
    const distractors = seededShuffle(
      ACTOR_IDS.filter((id) => id !== take.actor),
      seed + idx * 31 + 7
    ).slice(0, 3);
    const choices = seededShuffle([take.actor, ...distractors], seed + idx * 13);
    return {
      id: `trial-${idx}-${take.id}`,
      takeId: take.id,
      target: take.actor,
      choices,
      processing: take.processing,
      timestamp: Date.now(),
    };
  });
}

export function recordTrialVote(trial: LabTrial, guess: ActorId): LabTrial {
  if (trial.guess !== undefined) return trial;
  return {
    ...trial,
    guess,
    correct: guess === trial.target,
    timestamp: Date.now(),
  };
}

export interface LabSummary {
  totalAnswered: number;
  correctCount: number;
  accuracy: number;
  byProcessing: Record<"raw" | "processed", { answered: number; correct: number }>;
  perClass: { actor: ActorId; total: number; correct: number; accuracy: number | null }[];
  matrix: Record<ActorId, Record<ActorId, number>>;
}

export function computeLabSummary(trials: readonly LabTrial[]): LabSummary {
  const answered = trials.filter((t) => t.guess !== undefined);
  const matrix = Object.fromEntries(
    ACTOR_IDS.map((row) => [row, Object.fromEntries(ACTOR_IDS.map((col) => [col, 0]))])
  ) as Record<ActorId, Record<ActorId, number>>;

  const byProcessing: Record<"raw" | "processed", { answered: number; correct: number }> = {
    raw: { answered: 0, correct: 0 },
    processed: { answered: 0, correct: 0 },
  };

  let correctCount = 0;
  for (const t of answered) {
    if (!t.guess) continue;
    matrix[t.target][t.guess] = (matrix[t.target][t.guess] ?? 0) + 1;
    byProcessing[t.processing].answered += 1;
    if (t.guess === t.target) {
      correctCount += 1;
      byProcessing[t.processing].correct += 1;
    }
  }

  const perClass = ACTOR_IDS.map((actor) => {
    const subset = answered.filter((t) => t.target === actor);
    const hits = subset.filter((t) => t.guess === actor).length;
    return {
      actor,
      total: subset.length,
      correct: hits,
      accuracy: subset.length ? hits / subset.length : null,
    };
  });

  return {
    totalAnswered: answered.length,
    correctCount,
    accuracy: answered.length ? correctCount / answered.length : 0,
    byProcessing,
    perClass,
    matrix,
  };
}

export function buildResearchReport(trials: readonly LabTrial[]): {
  generatedAt: string;
  product: string;
  track: string;
  suites: {
    blindListening: LabSummary;
    personalityPreservation: string;
    vocalFoley: string;
    multilingualExpression: string;
    pronunciationFailures: string;
  };
  fabricatedVotes: number;
} {
  const blind = computeLabSummary(trials);
  const empty = blind.totalAnswered === 0;
  const pending = "No verified clips in this environment. Suite stays empty instead of inventing scores.";
  return {
    generatedAt: new Date().toISOString(),
    product: "VOCALVERSE",
    track: "Beta Testers",
    suites: {
      blindListening: blind,
      personalityPreservation: empty
        ? pending
        : "Redirects reuse the same actor ids; compare roles before/after patches in exported recipes.",
      vocalFoley: empty ? pending : "Foley trials only; speech controls excluded from this matrix.",
      multilingualExpression: empty ? pending : "Record language tags from approved takes when live auditions exist.",
      pronunciationFailures: empty ? pending : "Copy failure notes from tools/audition.py logs. Do not hide retries.",
    },
    fabricatedVotes: 0,
  };
}

export function trialsToCsv(trials: readonly LabTrial[]): string {
  const header = "id,takeId,processing,target,guess,correct,timestamp";
  const rows = trials
    .filter((t) => t.guess !== undefined)
    .map((t) => [t.id, t.takeId, t.processing, t.target, t.guess, String(Boolean(t.correct)), String(t.timestamp)].join(","));
  return [header, ...rows].join("\n");
}
