import { ACTOR_IDS, type ActorId, type LabTrial, type TakeEntry, type VoiceEvaluation } from "../types.ts";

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

/** Every figure comes from logged Bulbul calls or local votes; nothing is filled in when data is missing. */
export function buildResearchReport(trials: readonly LabTrial[], evaluations: readonly VoiceEvaluation[] = []) {
  const ok = evaluations.filter((e) => !e.error);
  const latencies = ok.flatMap((e) => (e.latencyMs === null ? [] : [e.latencyMs])).sort((a, b) => a - b);
  const count = (status: VoiceEvaluation["reviewStatus"]) => evaluations.filter((e) => e.reviewStatus === status).length;
  return {
    generatedAt: new Date().toISOString(),
    product: "VOCALVERSE",
    track: "Beta Testers",
    blindListening: computeLabSummary(trials),
    calls: evaluations.length,
    models: [...new Set(evaluations.map((e) => e.model))],
    languages: [...new Set(evaluations.map((e) => e.language))],
    medianLatencyMs: latencies.length ? latencies[Math.floor(latencies.length / 2)] : null,
    review: { approved: count("approved"), rejected: count("rejected"), failed: count("failed"), pending: count("pending") },
    evaluations,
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
