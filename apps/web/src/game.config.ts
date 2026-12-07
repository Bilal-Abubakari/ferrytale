import { DEFAULT_SCORE_WEIGHTS } from '@ferrytale/engine';

/** Designer-facing tuning. Change numbers here, not in components. */
export const gameConfig = {
  score: DEFAULT_SCORE_WEIGHTS,
  /** Seconds of par time per optimal move (for the time bonus until levels declare parTimeSec). */
  parSecondsPerMove: 6,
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
