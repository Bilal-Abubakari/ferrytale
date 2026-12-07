import { describe, expect, it } from 'vitest';
import { analyze, hint, replay, solve, applyMove, createInitialState } from '../src';
import { bridge, e, family, jealous, level, missionaries, wolfGoatCabbage } from './fixtures';

describe('solver on classic puzzles', () => {
  it.each([
    ['wolf, goat, cabbage', wolfGoatCabbage(), 7],
    ['3 humans / 3 witches, boat of 2', missionaries(3, 2), 11],
    ['4 / 4, boat of 3', missionaries(4, 3), 9],
    ['5 / 5, boat of 3', missionaries(5, 3), 11],
    ['3 jealous couples, boat of 2', jealous(3, 2), 11],
    ['family puzzle', family(), 17],
    ['bridge 1,2,5,10 in 17', bridge([1, 2, 5, 10], 17), 5],
  ])('%s → %i moves', (_name, lvl, par) => {
    const r = solve(lvl);
    expect(r.solvable).toBe(true);
    expect(r.optimalMoves).toBe(par);
    const rep = replay(lvl, r.solution);
    expect(rep.outcome).toBe('won');
  });

  it.each([
    ['4 / 4, boat of 2', missionaries(4, 2)],
    ['4 jealous couples, boat of 2', jealous(4, 2)],
    ['bridge in 16', bridge([1, 2, 5, 10], 16)],
    ['3 / 3 with >= rule, boat of 2', missionaries(3, 2, '>=')],
  ])('%s is unsolvable', (_name, lvl) => {
    const r = solve(lvl);
    expect(r.solvable).toBe(false);
    expect(r.truncated).toBe(false);
    expect(r.optimalMoves).toBeNull();
  });

  it('4 jealous couples become solvable with a mid-river island', () => {
    const lvl = jealous(4, 2, { locations: ['left', 'island', 'right'] });
    const r = solve(lvl);
    expect(r.solvable).toBe(true);
    expect(replay(lvl, r.solution).outcome).toBe('won');
  });

  it('already solved level has par 0', () => {
    const lvl = level({ entities: [e('a', 'human', { canRow: true, start: 'right' })] });
    expect(solve(lvl).optimalMoves).toBe(0);
  });

  it('reports truncation when the state cap is hit', () => {
    const r = solve(missionaries(3, 2), { maxStates: 3 });
    expect(r.truncated).toBe(true);
    expect(r.solvable).toBe(false);
  });
});

describe('hint', () => {
  it('gives the optimal first move from the start', () => {
    const lvl = wolfGoatCabbage();
    const h = hint(lvl, createInitialState(lvl));
    expect(h).toEqual({ boatId: 'boat', passengers: ['farmer', 'goat'], from: 'left', to: 'right' });
  });

  it('gives a move from a mid-game state that keeps an optimal path', () => {
    const lvl = wolfGoatCabbage();
    let s = createInitialState(lvl);
    const first = applyMove(lvl, s, { boatId: 'boat', passengers: ['farmer', 'goat'], from: 'left', to: 'right' });
    if (first.kind !== 'ok') throw new Error('expected ok');
    s = first.state;
    const h = hint(lvl, s)!;
    expect(h.passengers).toEqual(['farmer']);
    expect(solve(lvl, { from: s }).optimalMoves).toBe(6);
  });

  it('returns null when the game is over or unwinnable', () => {
    const lvl = level({
      entities: [e('a', 'human', { canRow: true }), e('b', 'human')],
      boats: [{ id: 'boat', seats: 1, requiresRower: true, location: 'left' }],
    });
    expect(hint(lvl, createInitialState(lvl))).toBeNull();
  });
});

describe('analyze', () => {
  it('measures dead ends, branching and counter-intuitive moves', () => {
    const stats = analyze(wolfGoatCabbage());
    expect(stats.optimalMoves).toBe(7);
    expect(stats.reachableStates).toBeGreaterThan(5);
    expect(stats.branching).toBeGreaterThan(0);
    // Bringing the goat back is the famous counter-intuitive move.
    expect(stats.counterIntuitiveMoves).toBe(1);
    expect(stats.difficulty).toBeGreaterThan(7);
  });

  it('finds dead ends created by trip limits', () => {
    const lvl = level({
      entities: [e('a', 'human', { canRow: true }), e('b', 'human', { canRow: true }), e('c', 'human', { canRow: true })],
      constraints: [{ type: 'tripLimit', maxTrips: 3 }],
    });
    const stats = analyze(lvl);
    expect(stats.optimalMoves).toBe(3);
    expect(stats.deadEnds).toBeGreaterThan(0);
  });

  it('marks unsolvable levels as infinitely hard', () => {
    expect(analyze(missionaries(4, 2)).difficulty).toBe(Infinity);
  });

  it('M&C needs the famous "bring two back" move', () => {
    expect(analyze(missionaries(3, 2)).counterIntuitiveMoves).toBeGreaterThanOrEqual(1);
  });
});
