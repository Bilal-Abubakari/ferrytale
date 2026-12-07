import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { applyMove, createInitialState, hint, replay, solve, type Constraint, type EntityDef, type LevelDef } from '../src';

const KINDS = ['human', 'witch', 'wolf', 'goat', 'cabbage'];

/** Arbitrary small level using every rule family. */
const levelArb: fc.Arbitrary<LevelDef> = fc
  .record({
    n: fc.integer({ min: 2, max: 6 }),
    seats: fc.integer({ min: 1, max: 3 }),
    island: fc.boolean(),
    kinds: fc.array(fc.constantFrom(...KINDS), { minLength: 6, maxLength: 6 }),
    rowers: fc.array(fc.boolean(), { minLength: 6, maxLength: 6 }),
    weights: fc.array(fc.integer({ min: 10, max: 90 }), { minLength: 6, maxLength: 6 }),
    times: fc.array(fc.integer({ min: 1, max: 9 }), { minLength: 6, maxLength: 6 }),
    maxWeight: fc.option(fc.integer({ min: 90, max: 200 }), { nil: undefined }),
    rules: fc.array(fc.constantFrom('outnumber', 'pair', 'guardian', 'couples', 'time', 'trips', 'current'), { maxLength: 3 }),
    budget: fc.integer({ min: 10, max: 60 }),
    trips: fc.integer({ min: 3, max: 15 }),
  })
  .map((r) => {
    const entities: EntityDef[] = Array.from({ length: r.n }, (_, i) => ({
      id: `e${i}`,
      kind: r.kinds[i]!,
      weightKg: r.weights[i]!,
      canRow: i === 0 || r.rowers[i]!,
      crossTimeSec: r.times[i]!,
      tags: i % 2 ? ['odd'] : ['even'],
    }));
    const constraints: Constraint[] = [];
    const ids = entities.map((x) => x.id);
    for (const rule of new Set(r.rules)) {
      if (rule === 'outnumber') constraints.push({ type: 'outnumber', victims: { tags: ['even'] }, aggressors: { tags: ['odd'] } });
      if (rule === 'pair' && r.n >= 3) constraints.push({ type: 'unattendedPair', a: { ids: ['e1'] }, b: { ids: ['e2'] }, guardian: { ids: ['e0'] } });
      if (rule === 'guardian' && r.n >= 3) constraints.push({ type: 'guardianRequired', subject: { ids: [ids[r.n - 1]!] }, others: { tags: ['even'], exceptIds: ['e0'] }, guardian: { ids: ['e0'] } });
      if (rule === 'couples' && r.n >= 4) constraints.push({ type: 'jealousCouples', couples: [{ a: 'e0', b: 'e1' }, { a: 'e2', b: 'e3' }] });
      if (rule === 'time') constraints.push({ type: 'timeBudget', budgetSec: r.budget });
      if (rule === 'trips') constraints.push({ type: 'tripLimit', maxTrips: r.trips });
      if (rule === 'current' && r.island) constraints.push({ type: 'current', from: 'left', to: 'right', driftTo: 'island', unlessTag: 'even' });
    }
    const lvl: LevelDef = {
      id: 'prop',
      world: 0,
      index: 0,
      title: 'prop',
      entities,
      boats: [{ id: 'boat', seats: r.seats, requiresRower: true, location: 'left', ...(r.maxWeight ? { maxWeightKg: r.maxWeight } : {}) }],
      constraints,
      ...(r.island ? { locations: ['left', 'island', 'right'] } : {}),
    };
    return lvl;
  })
  // guardianRequired with an "others" selector that matches nobody is a level error; drop those
  .filter((lvl) => {
    try {
      createInitialState(lvl);
      return true;
    } catch {
      return false;
    }
  });

describe('properties', () => {
  it('every solver solution replays as a win in the engine', () => {
    fc.assert(
      fc.property(levelArb, (lvl) => {
        const r = solve(lvl);
        if (!r.solvable) return;
        expect(r.solution).toHaveLength(r.optimalMoves!);
        expect(replay(lvl, r.solution).outcome).toBe('won');
      }),
      { numRuns: 300 },
    );
  });

  it('following hints from any reachable state wins in exactly the remaining optimal moves', () => {
    fc.assert(
      fc.property(levelArb, fc.array(fc.nat(), { maxLength: 6 }), (lvl, picks) => {
        // random safe prefix
        let s = createInitialState(lvl);
        for (const p of picks) {
          const sol = solve(lvl, { from: s });
          if (!sol.solvable || s.status !== 'playing') break;
          // take either the hint or the first move of the solution (same thing) at random depth
          const h = p % 2 === 0 ? hint(lvl, s) : sol.solution[0]!;
          if (!h) break;
          const o = applyMove(lvl, s, h);
          expect(o.kind).toBe('ok');
          if (o.kind !== 'ok') return;
          const after = solve(lvl, { from: o.state });
          expect(after.optimalMoves).toBe(sol.optimalMoves! - 1);
          s = o.state;
        }
      }),
      { numRuns: 150 },
    );
  });

  it('the solver is deterministic', () => {
    fc.assert(
      fc.property(levelArb, (lvl) => {
        expect(solve(lvl)).toEqual(solve(JSON.parse(JSON.stringify(lvl))));
      }),
      { numRuns: 100 },
    );
  });

  it('random play never loses or duplicates anyone', () => {
    fc.assert(
      fc.property(levelArb, fc.array(fc.tuple(fc.nat(), fc.nat(), fc.nat()), { maxLength: 20 }), (lvl, steps) => {
        let s = createInitialState(lvl);
        const locs = lvl.locations ?? ['left', 'right'];
        for (const [a, b, c] of steps) {
          const from = s.boats.boat!.location;
          const here = lvl.entities.filter((x) => s.positions[x.id] === from).map((x) => x.id);
          const crew = here.filter((_, i) => ((a >> i) & 1) === 1).slice(0, 1 + (b % 3));
          const to = locs[c % locs.length]!;
          const o = applyMove(lvl, s, { boatId: 'boat', passengers: crew, from, to });
          if (o.kind === 'invalid') continue;
          expect(Object.keys(o.state.positions).sort()).toEqual(lvl.entities.map((x) => x.id).sort());
          for (const p of crew) expect(o.state.positions[p]).toBe(o.arrivedAt);
          expect(o.state.boats.boat!.location).toBe(o.arrivedAt);
          expect(o.state.moves).toBe(s.moves + 1);
          if (o.kind === 'failed' || o.won) break;
          s = o.state;
        }
      }),
      { numRuns: 300 },
    );
  });
});
