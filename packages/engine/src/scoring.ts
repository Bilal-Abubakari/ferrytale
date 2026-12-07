import type { LevelDef } from './types';

export interface StarThresholds {
  /** Max moves for 3★ (also requires no hints). */
  three: number;
  /** Max moves for 2★. */
  two: number;
}

/** 3★ = par, 2★ = within par + 30% (rounded up), 1★ = solved. Levels may override. */
export function starThresholds(level: Pick<LevelDef, 'stars'>, par: number): StarThresholds {
  const three = level.stars?.three ?? par;
  const two = level.stars?.two ?? Math.max(three, Math.ceil(par * 1.3));
  return { three, two };
}

export interface RunSummary {
  moves: number;
  par: number;
  hintsUsed: number;
  /** Undos that cost a star (Classic mode). */
  penalisedUndos?: number;
  timeSec?: number;
  parTimeSec?: number;
}

export function starsFor(run: RunSummary, t: StarThresholds): 1 | 2 | 3 {
  let stars: 1 | 2 | 3 = run.moves <= t.three && run.hintsUsed === 0 ? 3 : run.moves <= t.two ? 2 : 1;
  if ((run.penalisedUndos ?? 0) > 0 && stars > 1) stars = (stars - 1) as 1 | 2;
  return stars;
}

export interface ScoreWeights {
  base: number;
  /** Points per move under the 2★ threshold. */
  perMoveSaved: number;
  /** Max time bonus, scaled by how far under par time the player was. */
  maxTimeBonus: number;
  perHint: number;
}

export const DEFAULT_SCORE_WEIGHTS: ScoreWeights = { base: 1000, perMoveSaved: 120, maxTimeBonus: 500, perHint: 250 };

export interface ScoreBreakdown {
  base: number;
  efficiency: number;
  time: number;
  hints: number;
  total: number;
}

export function scoreFor(run: RunSummary, t: StarThresholds, w: ScoreWeights = DEFAULT_SCORE_WEIGHTS): ScoreBreakdown {
  const efficiency = Math.max(0, t.two + 1 - run.moves) * w.perMoveSaved;
  let time = 0;
  if (run.timeSec !== undefined && run.parTimeSec !== undefined && run.parTimeSec > 0) {
    const ratio = Math.min(1, Math.max(0, (2 * run.parTimeSec - run.timeSec) / run.parTimeSec));
    time = Math.round(w.maxTimeBonus * ratio);
  }
  const hints = -run.hintsUsed * w.perHint;
  return { base: w.base, efficiency, time, hints, total: Math.max(0, w.base + efficiency + time + hints) };
}
