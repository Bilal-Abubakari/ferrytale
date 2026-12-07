import { DEFAULT_SCORE_WEIGHTS, PAR_SECONDS_PER_MOVE } from '@ferrytale/engine';

/** Designer-facing tuning. Change numbers here, not in components. */
export const gameConfig = {
  score: DEFAULT_SCORE_WEIGHTS,
  /** Seconds of par time per optimal move (levels can override with timer.parTimeSec). Includes the crossing animation. */
  parSecondsPerMove: PAR_SECONDS_PER_MOVE,
  /** Expert countdown = par time × this (levels can override with timer.expertMultiplier). */
  expertMultiplier: 1.5,
  /** Classic: each undo costs a star (never below 1). Chill: no time bonus. */
  timeAttack: { levels: 5, clockMultiplier: 1.25, pointsPerSecondLeft: 20, minSolved: 5 },
  /** The final seconds of a hard clock get a heartbeat and the percussion layer. */
  heartbeatSec: 10,
  hints: { freePerDay: 3 },
  timing: {
    /** ms for one crossing. */
    crossing: 1900,
    crossingReduced: 700,
    hop: 420,
    disembark: 650,
    failReaction: 1900,
    winCelebration: 1500,
  },
  quality: {
    /** Measure FPS for this long before stepping down. */
    sampleMs: 3000,
    /** Step down when average FPS is below this. */
    minFps: 45,
  },
  notifications: { maxPerDay: 1, quietHours: { start: 21, end: 8 } },
} as const;
