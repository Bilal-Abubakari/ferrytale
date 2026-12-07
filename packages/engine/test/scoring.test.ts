import { describe, expect, it } from 'vitest';
import { mulberry32, scoreFor, seedFrom, starsFor, starThresholds } from '../src';

describe('stars', () => {
  it('defaults: 3★ = par, 2★ = par + 30% rounded up', () => {
    expect(starThresholds({}, 7)).toEqual({ three: 7, two: 10 });
    expect(starThresholds({}, 1)).toEqual({ three: 1, two: 2 });
    expect(starThresholds({ stars: { three: 9, two: 12 } }, 7)).toEqual({ three: 9, two: 12 });
  });
  it('awards stars by moves and hints', () => {
    const t = starThresholds({}, 7);
    expect(starsFor({ moves: 7, par: 7, hintsUsed: 0 }, t)).toBe(3);
    expect(starsFor({ moves: 7, par: 7, hintsUsed: 1 }, t)).toBe(2);
    expect(starsFor({ moves: 10, par: 7, hintsUsed: 0 }, t)).toBe(2);
    expect(starsFor({ moves: 11, par: 7, hintsUsed: 0 }, t)).toBe(1);
    expect(starsFor({ moves: 7, par: 7, hintsUsed: 0, penalisedUndos: 1 }, t)).toBe(2);
    expect(starsFor({ moves: 20, par: 7, hintsUsed: 0, penalisedUndos: 1 }, t)).toBe(1);
  });
});

describe('score', () => {
  const t = starThresholds({}, 7);
  it('adds efficiency and time bonuses and subtracts hints', () => {
    const s = scoreFor({ moves: 7, par: 7, hintsUsed: 1, timeSec: 30, parTimeSec: 60 }, t);
    expect(s).toEqual({ base: 1000, efficiency: 480, time: 500, hints: -250, total: 1730 });
  });
  it('never goes below zero and gives no time bonus when slow', () => {
    const s = scoreFor({ moves: 50, par: 7, hintsUsed: 9, timeSec: 999, parTimeSec: 60 }, t);
    expect(s.time).toBe(0);
    expect(s.total).toBe(0);
  });
});

describe('rng', () => {
  it('is deterministic per seed', () => {
    const a = mulberry32(seedFrom('2026-12-07'));
    const b = mulberry32(seedFrom('2026-12-07'));
    const xs = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xs);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(seedFrom('2026-12-08')).not.toBe(seedFrom('2026-12-07'));
  });
});
