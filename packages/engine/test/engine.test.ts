import { describe, expect, it } from 'vitest';
import {
  applyMove,
  boatLoad,
  compileLevel,
  createInitialState,
  destinations,
  entitiesAt,
  isWon,
  LevelError,
  replay,
  type GameState,
  type LevelDef,
  type Move,
} from '../src';
import { e, family, jealous, level, missionaries, wolfGoatCabbage } from './fixtures';

const mv = (passengers: string[], from = 'left', to = 'right', boatId = 'boat'): Move => ({ boatId, passengers, from, to });

function play(lvl: LevelDef, moves: Move[]): GameState {
  let s = createInitialState(lvl);
  for (const m of moves) {
    const o = applyMove(lvl, s, m);
    if (o.kind !== 'ok') throw new Error(`move ${JSON.stringify(m)} → ${o.kind}`);
    s = o.state;
  }
  return s;
}

describe('state & moves', () => {
  it('starts everyone on the left and the boat on its start bank', () => {
    const lvl = wolfGoatCabbage();
    const s = createInitialState(lvl);
    expect(entitiesAt(lvl, s, 'left')).toEqual(['farmer', 'wolf', 'goat', 'cabbage']);
    expect(s.boats.boat!.location).toBe('left');
    expect(s.status).toBe('playing');
  });

  it('moves passengers and the boat, counting moves and trips', () => {
    const lvl = wolfGoatCabbage();
    const s = play(lvl, [mv(['farmer', 'goat'])]);
    expect(s.positions.goat).toBe('right');
    expect(s.boats.boat).toEqual({ location: 'right', trips: 1, fuelUsed: 1 });
    expect(s.moves).toBe(1);
  });

  it('does not mutate the input state', () => {
    const lvl = wolfGoatCabbage();
    const s = createInitialState(lvl);
    const copy = JSON.parse(JSON.stringify(s));
    applyMove(lvl, s, mv(['farmer', 'goat']));
    expect(s).toEqual(copy);
  });

  it('detects a win and ends the game', () => {
    const lvl = level({ entities: [e('a', 'human', { canRow: true })] });
    const o = applyMove(lvl, createInitialState(lvl), mv(['a']));
    expect(o.kind === 'ok' && o.won).toBe(true);
    if (o.kind !== 'ok') return;
    expect(o.state.status).toBe('won');
    expect(isWon(lvl, o.state)).toBe(true);
    expect(applyMove(lvl, o.state, mv(['a'], 'right', 'left'))).toMatchObject({ kind: 'invalid', reason: 'gameOver' });
  });

  it('supports a custom goal', () => {
    const lvl = level({
      locations: ['left', 'island', 'right'],
      entities: [e('a', 'human', { canRow: true })],
      goal: { allAt: 'island' },
    });
    const o = applyMove(lvl, createInitialState(lvl), mv(['a'], 'left', 'island'));
    expect(o.kind === 'ok' && o.won).toBe(true);
  });
});

describe('invalid moves (the boat cannot launch)', () => {
  const lvl = wolfGoatCabbage();
  const s0 = createInitialState(lvl);
  it.each<[string, Move, string]>([
    ['unknown boat', mv(['farmer'], 'left', 'right', 'nope'), 'unknownBoat'],
    ['boat elsewhere', mv(['farmer'], 'right', 'left'), 'boatNotHere'],
    ['same location', mv(['farmer'], 'left', 'left'), 'sameLocation'],
    ['unknown location', mv(['farmer'], 'left', 'moon'), 'noRoute'],
    ['unknown entity', mv(['farmer', 'dragon']), 'unknownEntity'],
    ['duplicate', mv(['farmer', 'farmer']), 'duplicatePassenger'],
    ['too many', mv(['farmer', 'goat', 'wolf']), 'tooManyPassengers'],
    ['no rower (capacity rule: rowerRequired)', mv(['goat']), 'noRower'],
    ['empty boat needs a rower', mv([]), 'noRower'],
  ])('%s', (_n, move, reason) => {
    expect(applyMove(lvl, s0, move)).toMatchObject({ kind: 'invalid', reason });
  });

  it('passenger not on the boat side', () => {
    const s = play(lvl, [mv(['farmer', 'goat'])]);
    expect(applyMove(lvl, s, mv(['farmer', 'wolf'], 'right', 'left'))).toMatchObject({ reason: 'passengerNotHere' });
  });

  it('allows an empty crossing when no rower is required', () => {
    const ferry = level({
      entities: [e('a', 'goat')],
      boats: [{ id: 'boat', seats: 1, requiresRower: false, location: 'left' }],
    });
    expect(applyMove(ferry, createInitialState(ferry), mv([])).kind).toBe('ok');
  });
});

describe('capacity: weight', () => {
  const lvl = level({
    entities: [
      e('dad', 'human', { canRow: true, weightKg: 80 }),
      e('kid1', 'child', { canRow: true, weightKg: 40 }),
      e('kid2', 'child', { canRow: true, weightKg: 40 }),
    ],
    boats: [{ id: 'boat', seats: 2, maxWeightKg: 80, requiresRower: true, location: 'left' }],
  });

  it('sinks an overweight boat (a failure, not an invalid move)', () => {
    const o = applyMove(lvl, createInitialState(lvl), mv(['dad', 'kid1']));
    expect(o.kind).toBe('failed');
    if (o.kind !== 'failed') return;
    expect(o.failures[0]).toMatchObject({ code: 'overweight', effect: 'sink', location: 'boat', involved: ['dad', 'kid1'] });
    expect(o.failures[0]!.message).toContain('80 kg');
    expect(o.state.status).toBe('failed');
  });

  it('allows exactly the max weight', () => {
    expect(applyMove(lvl, createInitialState(lvl), mv(['kid1', 'kid2'])).kind).toBe('ok');
  });

  it('boatLoad reports the live gauge', () => {
    expect(boatLoad(lvl, 'boat', ['dad', 'kid1'])).toEqual({
      count: 2,
      seats: 2,
      weightKg: 120,
      maxWeightKg: 80,
      hasRower: true,
      overSeats: false,
      overweight: true,
    });
    expect(boatLoad(wolfGoatCabbage(), 'boat', ['goat', 'wolf', 'cabbage'])).toMatchObject({ hasRower: false, overSeats: true, maxWeightKg: null });
    expect(() => boatLoad(lvl, 'nope', [])).toThrow();
  });
});

describe('unattendedPair', () => {
  const lvl = wolfGoatCabbage();
  it('fails when the farmer leaves the wolf with the goat', () => {
    const o = applyMove(lvl, createInitialState(lvl), mv(['farmer', 'cabbage']));
    expect(o.kind).toBe('failed');
    if (o.kind !== 'failed') return;
    expect(o.failures).toHaveLength(1);
    expect(o.failures[0]).toMatchObject({ code: 'unattendedPair', location: 'left', involved: ['wolf', 'goat'], effect: 'chase' });
  });

  it('uses the constraint effect override and reports several failures', () => {
    const o = applyMove(lvl, createInitialState(lvl), mv(['farmer']));
    expect(o.kind === 'failed' && o.failures.map((f) => f.effect)).toEqual(['chase', 'munch']);
    expect(o.kind === 'failed' && o.failures.map((f) => f.constraintIndex)).toEqual([0, 1]);
  });

  it('is fine when the guardian is present', () => {
    expect(applyMove(lvl, createInitialState(lvl), mv(['farmer', 'goat'])).kind).toBe('ok');
  });

  it('handles overlapping selectors (two of a kind cannot be together)', () => {
    const cats = level({
      entities: [e('f', 'human', { canRow: true }), e('c1', 'cat'), e('c2', 'cat')],
      constraints: [{ type: 'unattendedPair', a: { kinds: ['cat'] }, b: { kinds: ['cat'] }, guardian: { ids: ['f'] } }],
    });
    expect(applyMove(cats, createInitialState(cats), mv(['f'])).kind).toBe('failed');
    expect(applyMove(cats, createInitialState(cats), mv(['f', 'c1'])).kind).toBe('ok');
  });

  it('checks the boat crew unless includeBoat is false', () => {
    const mk = (includeBoat: boolean) =>
      level({
        entities: [e('wolf', 'wolf', { canRow: true }), e('goat', 'goat'), e('farmer', 'human', { canRow: true, start: 'right' })],
        constraints: [{ type: 'unattendedPair', a: { ids: ['wolf'] }, b: { ids: ['goat'] }, guardian: { ids: ['farmer'] }, includeBoat }],
      });
    expect(applyMove(mk(true), createInitialState(mk(true)), mv(['wolf', 'goat'])).kind).toBe('failed');
    expect(applyMove(mk(false), createInitialState(mk(false)), mv(['wolf', 'goat'])).kind).toBe('ok');
  });
});

describe('outnumber', () => {
  it('turns humans into frogs when witches outnumber them on a bank', () => {
    const lvl = missionaries(3, 2);
    const o = applyMove(lvl, createInitialState(lvl), mv(['h0', 'h1']));
    expect(o.kind).toBe('failed');
    if (o.kind !== 'failed') return;
    expect(o.failures[0]).toMatchObject({ code: 'outnumber', location: 'left', effect: 'frog' });
    expect(o.failures[0]!.involved.sort()).toEqual(['h2', 'w0', 'w1', 'w2']);
  });

  it('is fine when there are no humans to outnumber', () => {
    const lvl = missionaries(3, 2);
    expect(applyMove(lvl, createInitialState(lvl), mv(['w0', 'w1'])).kind).toBe('ok');
  });

  it('supports >= and counts the boat crew', () => {
    const lvl = missionaries(3, 3, '>=');
    const o = applyMove(lvl, createInitialState(lvl), mv(['h0', 'w0', 'w1']));
    expect(o.kind === 'failed' && o.failures.some((f) => f.location === 'boat')).toBe(true);
  });

  it('only some witches can row', () => {
    const lvl = missionaries(3, 2);
    lvl.entities.find((x) => x.id === 'w2')!.canRow = false;
    lvl.entities.find((x) => x.id === 'w1')!.canRow = false;
    lvl.id = 'rowers';
    // w1 + w2 alone cannot launch
    expect(applyMove(lvl, createInitialState(lvl), mv(['w1', 'w2']))).toMatchObject({ reason: 'noRower' });
  });
});

describe('guardianRequired', () => {
  it('the thief cannot be with the family without the police officer', () => {
    const lvl = family();
    const o = applyMove(lvl, createInitialState(lvl), mv(['police']));
    expect(o.kind === 'failed' && o.failures[0]).toMatchObject({ code: 'guardianRequired', location: 'left' });
  });

  it('father cannot be with a daughter without the mother — in the boat too', () => {
    const lvl = family();
    const o = applyMove(lvl, createInitialState(lvl), mv(['father', 'daughter1']));
    expect(o.kind).toBe('failed');
    if (o.kind !== 'failed') return;
    expect(o.failures.some((f) => f.location === 'boat' && f.involved.includes('father'))).toBe(true);
  });

  it('police can take the thief across', () => {
    const lvl = family();
    expect(applyMove(lvl, createInitialState(lvl), mv(['police', 'thief'])).kind).toBe('ok');
  });
});

describe('jealousCouples', () => {
  it('a queen cannot be with another king unless her king is present', () => {
    const lvl = jealous(3, 2);
    const o = applyMove(lvl, createInitialState(lvl), mv(['k0', 'q1']));
    expect(o.kind).toBe('failed');
    if (o.kind !== 'failed') return;
    expect(o.failures.map((f) => f.location)).toContain('boat');
  });

  it('a couple can cross together', () => {
    const lvl = jealous(3, 2);
    expect(applyMove(lvl, createInitialState(lvl), mv(['k0', 'q0'])).kind).toBe('ok');
  });

  it('two queens can cross together', () => {
    const lvl = jealous(3, 2);
    expect(applyMove(lvl, createInitialState(lvl), mv(['q0', 'q1'])).kind).toBe('ok');
  });

  it('symmetric mode also protects kings', () => {
    const asym = jealous(2, 2);
    const sym = jealous(2, 2);
    sym.constraints = [{ type: 'jealousCouples', couples: [{ a: 'k0', b: 'q0' }, { a: 'k1', b: 'q1' }], symmetric: true }];
    // k0 and k1 cross: on the left q0 + q1 alone — fine either way.
    expect(applyMove(asym, createInitialState(asym), mv(['k0', 'k1'])).kind).toBe('ok');
    // q0 crosses alone, then from the left the remaining group is k0 k1 q1: fine (q1 has k1).
    // In symmetric mode k0 is now with q1 without q0 → fails.
    expect(applyMove(asym, createInitialState(asym), mv(['q0'])).kind).toBe('ok');
    expect(applyMove(sym, createInitialState(sym), mv(['q0'])).kind).toBe('failed');
  });
});

describe('timeBudget', () => {
  const lvl = level({
    entities: [e('a', 'friend', { canRow: true, crossTimeSec: 1 }), e('b', 'friend', { canRow: true, crossTimeSec: 10 })],
    constraints: [{ type: 'timeBudget', budgetSec: 10, message: 'The lantern flickers out!' }],
  });
  it('crossing time is the slowest passenger', () => {
    const s = play(lvl, [mv(['a', 'b'])]);
    expect(s.elapsedSec).toBe(10);
  });
  it('fails when over budget, with the level message', () => {
    const s = play(lvl, [mv(['a'])]);
    const s2 = play(lvl, [mv(['a']), mv(['a'], 'right', 'left')]);
    expect(s.elapsedSec).toBe(1);
    const o = applyMove(lvl, s2, mv(['a', 'b']));
    expect(o.kind === 'failed' && o.failures[0]).toMatchObject({ code: 'timeBudget', effect: 'lanternOut', message: 'The lantern flickers out!' });
  });
  it('applies route time multipliers and the default crossing time', () => {
    const slow = level({
      entities: [e('a', 'friend', { canRow: true })],
      defaultCrossTimeSec: 3,
      routes: [{ from: 'left', to: 'right', timeMultiplier: 2 }],
    });
    expect(play(slow, [mv(['a'])]).elapsedSec).toBe(6);
  });
});

describe('tripLimit and fuel', () => {
  const people = [e('a', 'human', { canRow: true }), e('b', 'human', { canRow: true })];
  it('global trip limit', () => {
    const lvl = level({ entities: people, constraints: [{ type: 'tripLimit', maxTrips: 1 }] });
    const s = play(lvl, [mv(['a'])]);
    expect(applyMove(lvl, s, mv(['a'], 'right', 'left'))).toMatchObject({ reason: 'noTripsLeft' });
  });
  it('per-boat trip limit', () => {
    const lvl = level({ entities: people, boats: [{ id: 'boat', seats: 1, requiresRower: true, location: 'left', maxTrips: 1 }] });
    const s = play(lvl, [mv(['a'])]);
    expect(applyMove(lvl, s, mv(['a'], 'right', 'left'))).toMatchObject({ reason: 'noTripsLeft' });
  });
  it('fuel with route costs', () => {
    const lvl = level({
      entities: people,
      boats: [{ id: 'boat', seats: 2, requiresRower: true, location: 'left', fuel: 3 }],
      routes: [{ from: 'left', to: 'right', fuelCost: 2 }],
    });
    const s = play(lvl, [mv(['a'])]);
    expect(s.boats.boat!.fuelUsed).toBe(2);
    expect(applyMove(lvl, s, mv(['a'], 'right', 'left'))).toMatchObject({ reason: 'noFuel' });
  });
});

describe('routes, oneWay and current', () => {
  const three = ['left', 'island', 'right'];
  const rower = [e('a', 'human', { canRow: true, tags: ['strong'] }), e('b', 'human', { canRow: true })];

  it('explicit routes restrict where the boat can go', () => {
    const lvl = level({ locations: three, entities: rower, routes: [{ from: 'left', to: 'island' }, { from: 'island', to: 'right' }] });
    const s = createInitialState(lvl);
    expect(applyMove(lvl, s, mv(['a'], 'left', 'right'))).toMatchObject({ reason: 'noRoute' });
    expect(destinations(lvl, s, 'boat')).toEqual(['island']);
    expect(destinations(lvl, s, 'nope')).toEqual([]);
  });

  it('oneWay forbids the reverse direction', () => {
    const lvl = level({ entities: rower, constraints: [{ type: 'oneWay', from: 'left', to: 'right' }] });
    const s = play(lvl, [mv(['a'])]);
    expect(applyMove(lvl, s, mv(['a'], 'right', 'left'))).toMatchObject({ reason: 'oneWay' });
  });

  it('a current drifts the boat to the island unless someone strong rows', () => {
    const lvl = level({
      locations: three,
      entities: rower,
      constraints: [{ type: 'current', from: 'left', to: 'right', driftTo: 'island', unlessTag: 'strong' }],
    });
    const s0 = createInitialState(lvl);
    const drift = applyMove(lvl, s0, mv(['b']));
    expect(drift).toMatchObject({ kind: 'ok', drifted: true, arrivedAt: 'island' });
    expect(drift.kind === 'ok' && drift.state.positions.b).toBe('island');
    expect(applyMove(lvl, s0, mv(['a']))).toMatchObject({ kind: 'ok', drifted: false, arrivedAt: 'right' });
  });

  it('constraints are checked at islands too', () => {
    const lvl = level({
      locations: three,
      entities: [e('f', 'human', { canRow: true }), e('wolf', 'wolf'), e('goat', 'goat')],
      boats: [{ id: 'boat', seats: 3, requiresRower: true, location: 'left' }],
      constraints: [{ type: 'unattendedPair', a: { ids: ['wolf'] }, b: { ids: ['goat'] }, guardian: { ids: ['f'] }, includeBoat: false }],
    });
    const s = play(lvl, [mv(['f', 'wolf', 'goat'], 'left', 'island')]);
    const o = applyMove(lvl, s, mv(['f'], 'island', 'right'));
    expect(o.kind === 'failed' && o.failures[0]!.location).toBe('island');
  });
});

describe('multiple boats', () => {
  it('each boat moves independently', () => {
    const lvl = level({
      entities: [e('a', 'human', { canRow: true }), e('b', 'human', { canRow: true, start: 'right' })],
      boats: [
        { id: 'red', seats: 1, requiresRower: true, location: 'left' },
        { id: 'blue', seats: 1, requiresRower: true, location: 'right' },
      ],
      goal: { positions: { a: 'right', b: 'left' } },
    });
    const s = play(lvl, [mv(['a'], 'left', 'right', 'red')]);
    const o = applyMove(lvl, s, mv(['b'], 'right', 'left', 'blue'));
    expect(o.kind === 'ok' && o.won).toBe(true);
  });
});

describe('replay', () => {
  const lvl = wolfGoatCabbage();
  it('reports the first failing move', () => {
    const r = replay(lvl, [mv(['farmer', 'goat']), mv(['farmer'], 'right', 'left'), mv(['farmer', 'wolf']), mv(['farmer'], 'right', 'left')]);
    expect(r).toMatchObject({ outcome: 'failed', stoppedAt: 3 });
    expect(r.failures?.[0]).toMatchObject({ location: 'right', involved: ['wolf', 'goat'] });
  });
  it('reports invalid moves', () => {
    expect(replay(lvl, [mv(['goat'])])).toMatchObject({ outcome: 'invalid', stoppedAt: 0, invalidReason: 'noRower' });
  });
  it('rejects moves after the win', () => {
    const one = level({ entities: [e('a', 'human', { canRow: true })] });
    expect(replay(one, [mv(['a']), mv(['a'], 'right', 'left')])).toMatchObject({ outcome: 'invalid', invalidReason: 'gameOver' });
  });
  it('an unfinished game is still playing', () => {
    expect(replay(lvl, [mv(['farmer', 'goat'])]).outcome).toBe('playing');
  });
});

describe('level compilation errors', () => {
  const base = wolfGoatCabbage();
  const bad = (patch: Partial<LevelDef>) => () => compileLevel({ ...base, ...patch });
  it.each<[string, Partial<LevelDef>]>([
    ['unknown id in selector', { constraints: [{ type: 'unattendedPair', a: { ids: ['dragon'] }, b: { ids: ['goat'] }, guardian: { ids: ['farmer'] } }] }],
    ['empty selector', { constraints: [{ type: 'unattendedPair', a: {}, b: { ids: ['goat'] }, guardian: { ids: ['farmer'] } }] }],
    ['selector matching nobody', { constraints: [{ type: 'outnumber', victims: { kinds: ['elf'] }, aggressors: { ids: ['wolf'] } }] }],
    ['duplicate entity', { entities: [...base.entities, base.entities[0]!] }],
    ['no entities', { entities: [] }],
    ['no boats', { boats: [] }],
    ['duplicate boats', { boats: [base.boats[0]!, base.boats[0]!] }],
    ['zero seats', { boats: [{ ...base.boats[0]!, seats: 0 }] }],
    ['boat at unknown location', { boats: [{ ...base.boats[0]!, location: 'moon' }] }],
    ['nobody can row', { entities: base.entities.map((x) => ({ ...x, canRow: false })) }],
    ['one location', { locations: ['left'] }],
    ['duplicate locations', { locations: ['left', 'left', 'right'] }],
    ['self route', { routes: [{ from: 'left', to: 'left' }] }],
    ['unknown goal location', { goal: { allAt: 'moon' } }],
    ['unknown goal entity', { goal: { positions: { dragon: 'right' } } }],
    ['two time budgets', { constraints: [{ type: 'timeBudget', budgetSec: 1 }, { type: 'timeBudget', budgetSec: 2 }] }],
    ['two trip limits', { constraints: [{ type: 'tripLimit', maxTrips: 1 }, { type: 'tripLimit', maxTrips: 2 }] }],
    ['oneWay without route', { locations: ['left', 'island', 'right'], routes: [{ from: 'left', to: 'island' }], constraints: [{ type: 'oneWay', from: 'left', to: 'right' }] }],
    ['current drifting back to start', { constraints: [{ type: 'current', from: 'left', to: 'right', driftTo: 'left' }] }],
    ['one couple', { constraints: [{ type: 'jealousCouples', couples: [{ a: 'farmer', b: 'goat' }] }] }],
    ['unknown couple member', { constraints: [{ type: 'jealousCouples', couples: [{ a: 'farmer', b: 'goat' }, { a: 'x', b: 'y' }] }] }],
  ])('%s', (_n, patch) => {
    expect(bad(patch)).toThrow(LevelError);
  });
});

describe('selectors', () => {
  it('match by tag and honour exceptIds', () => {
    const lvl = level({
      entities: [e('f', 'human', { canRow: true }), e('x', 'dog', { tags: ['pet'] }), e('y', 'cat', { tags: ['pet'] })],
      constraints: [{ type: 'unattendedPair', a: { tags: ['pet'], exceptIds: ['y'] }, b: { kinds: ['cat'] }, guardian: { ids: ['f'] } }],
    });
    expect(applyMove(lvl, createInitialState(lvl), mv(['f'])).kind).toBe('failed');
    expect(applyMove(lvl, createInitialState(lvl), mv(['f', 'x'])).kind).toBe('ok');
  });
});
