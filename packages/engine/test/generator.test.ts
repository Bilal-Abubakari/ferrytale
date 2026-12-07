import { describe, expect, it } from 'vitest';
import { ARCHETYPES, dailyPuzzle, dayDiff, generatePuzzle, replay, solve, utcDay } from '../src';

describe('procedural generator', () => {
  it('is deterministic: same seed, same puzzle', () => {
    expect(JSON.stringify(generatePuzzle(42))).toBe(JSON.stringify(generatePuzzle(42)));
    expect(JSON.stringify(dailyPuzzle('2027-03-14'))).toBe(JSON.stringify(dailyPuzzle('2027-03-14')));
  });

  it.each(ARCHETYPES)('%s puzzles are solvable, in band, and their solution replays to a win', (archetype) => {
    for (let seed = 1; seed <= 12; seed++) {
      const p = generatePuzzle(seed * 7919, { archetype, minMoves: 5, maxMoves: 13 });
      expect(p, `seed ${seed}`).not.toBeNull();
      const res = solve(p!);
      expect(res.optimalMoves).toBe(p!.par);
      expect(p!.par).toBeGreaterThanOrEqual(5);
      expect(p!.par).toBeLessThanOrEqual(13);
      expect(replay(p!, res.solution).outcome).toBe('won');
      expect(new Set(p!.entities.map((e) => e.id)).size).toBe(p!.entities.length);
    }
  });

  it('gives a fresh daily puzzle every day for a year', () => {
    const seen = new Set<string>();
    for (let d = 0; d < 365; d += 5) {
      const day = utcDay(Date.parse('2027-01-01T00:00:00Z') + d * 86_400_000);
      const p = dailyPuzzle(day);
      expect(p.id).toBe(`daily-${day}`);
      expect(p.par).toBeGreaterThan(0);
      seen.add(JSON.stringify(p.entities) + JSON.stringify(p.boats) + JSON.stringify(p.constraints));
    }
    expect(seen.size).toBeGreaterThan(50);
  });

  it('counts UTC days', () => {
    expect(dayDiff('2026-12-31', '2027-01-01')).toBe(1);
    expect(utcDay(Date.parse('2026-12-07T23:59:59Z'))).toBe('2026-12-07');
  });
});
