import type { AIFamilyKind } from '../ui/AIFamilyUI';
import type { FamilyStatsSnapshot } from './StatsTypes';

export type StatsOverview = {
  bestFamily: string;
  bestScore: number;
  mostLaps: string;
  mostLapsCount: number;
  mostReliable: string;
  reliabilityScore: number | null;
  fastestLearner: string;
  totalActive: number;
  totalAgents: number;
};

type RunOutcome = {
  familyKind: AIFamilyKind;
  familyName: string;
  laps: number;
  failures: number;
};

type FamilyOutcome = RunOutcome & { reliability: number };

export function aggregateOverview(latest: FamilyStatsSnapshot[], all: FamilyStatsSnapshot[]): StatsOverview {
  const best = [...latest].sort((a, b) => b.allTimeBestScore - a.allTimeBestScore)[0];
  const outcomes = aggregateFamilyOutcomes(latest, all);
  const lapsWinner = [...outcomes].filter((item) => item.laps > 0).sort((a, b) => b.laps - a.laps)[0];
  const reliable = [...outcomes]
    .filter((item) => item.laps > 0)
    .sort((a, b) => b.reliability - a.reliability || (b.laps + b.failures) - (a.laps + a.failures))[0];

  let learner = best;
  let delta = Number.NEGATIVE_INFINITY;
  for (const item of latest) {
    const first = all.find((snapshot) => snapshot.familyKind === item.familyKind);
    const gain = item.allTimeBestScore - (first?.allTimeBestScore ?? item.allTimeBestScore);
    if (gain > delta) {
      delta = gain;
      learner = item;
    }
  }

  return {
    bestFamily: best?.familyName ?? '—',
    bestScore: best?.allTimeBestScore ?? 0,
    mostLaps: lapsWinner?.familyName ?? '—',
    mostLapsCount: lapsWinner?.laps ?? 0,
    mostReliable: reliable?.familyName ?? '—',
    reliabilityScore: reliable?.reliability ?? null,
    fastestLearner: learner?.familyName ?? '—',
    totalActive: latest.reduce((sum, item) => sum + item.activeAgents, 0),
    totalAgents: latest.reduce((sum, item) => sum + item.totalAgents, 0),
  };
}

function aggregateFamilyOutcomes(latest: FamilyStatsSnapshot[], all: FamilyStatsSnapshot[]): FamilyOutcome[] {
  const displayedKinds = new Set(latest.map((item) => item.familyKind));
  const runs = new Map<string, RunOutcome>();

  for (const snapshot of all) {
    if (!displayedKinds.has(snapshot.familyKind)) continue;
    const key = `${snapshot.trackSeed}:${snapshot.familyKind}:${snapshot.generationOrEpisode}`;
    const outcome = runs.get(key) ?? {
      familyKind: snapshot.familyKind,
      familyName: snapshot.familyName,
      laps: 0,
      failures: 0,
    };
    outcome.laps = Math.max(outcome.laps, snapshot.completedLaps);
    outcome.failures = Math.max(outcome.failures, snapshot.crashCount + snapshot.stuckCount);
    runs.set(key, outcome);
  }

  const families = new Map<AIFamilyKind, RunOutcome>();
  for (const run of runs.values()) {
    const outcome = families.get(run.familyKind) ?? { ...run, laps: 0, failures: 0 };
    outcome.laps += run.laps;
    outcome.failures += run.failures;
    families.set(run.familyKind, outcome);
  }

  return [...families.values()].map((outcome) => ({
    ...outcome,
    // Laplace smoothing prevents a single early success from dominating a larger sample.
    reliability: (outcome.laps + 1) / (outcome.laps + outcome.failures + 2),
  }));
}
