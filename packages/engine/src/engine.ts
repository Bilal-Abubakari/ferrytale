import { compileLevel, type CompiledLevel } from './compile';
import {
  checkLaunch,
  failuresOf,
  initialCore,
  isGoalCore,
  launch,
  maskWeight,
  type CoreFailure,
  type CoreState,
} from './core';
import { bitsOf } from './bits';
import type { Failure, GameState, InvalidReason, LevelDef, LocationId, Move, MoveOutcome } from './types';

const cache = new WeakMap<LevelDef, CompiledLevel>();

/** Compiles (and memoises) a level. Throws LevelError for malformed levels. */
export function compiled(level: LevelDef | CompiledLevel): CompiledLevel {
  if ('entityIndex' in level) return level;
  let c = cache.get(level);
  if (!c) {
    c = compileLevel(level);
    cache.set(level, c);
  }
  return c;
}

export type LevelLike = LevelDef | CompiledLevel;

export function toPublic(c: CompiledLevel, s: CoreState, status: GameState['status']): GameState {
  const positions: Record<string, LocationId> = {};
  c.entities.forEach((e, i) => (positions[e.id] = c.locations[s.pos[i]!]!));
  const boats: GameState['boats'] = {};
  c.boats.forEach((b, i) => {
    boats[b.id] = { location: c.locations[s.boatLoc[i]!]!, trips: s.boatTrips[i]!, fuelUsed: s.boatFuel[i]! };
  });
  return { positions, boats, moves: s.moves, trips: s.trips, elapsedSec: s.elapsed, status };
}

export function fromPublic(c: CompiledLevel, state: GameState): CoreState {
  const loc = (l: LocationId | undefined, what: string) => {
    const i = l === undefined ? undefined : c.locIndex.get(l);
    if (i === undefined) throw new Error(`Invalid state: ${what} has unknown location "${l}"`);
    return i;
  };
  return {
    pos: c.entities.map((e) => loc(state.positions[e.id], e.id)),
    boatLoc: c.boats.map((b) => loc(state.boats[b.id]?.location, b.id)),
    boatTrips: c.boats.map((b) => state.boats[b.id]?.trips ?? 0),
    boatFuel: c.boats.map((b) => state.boats[b.id]?.fuelUsed ?? 0),
    trips: state.trips,
    elapsed: state.elapsedSec,
    moves: state.moves,
  };
}

export function createInitialState(level: LevelLike): GameState {
  const c = compiled(level);
  const s = initialCore(c);
  return toPublic(c, s, isGoalCore(c, s) ? 'won' : 'playing');
}

export function isWon(level: LevelLike, state: GameState): boolean {
  const c = compiled(level);
  return isGoalCore(c, fromPublic(c, state));
}

export function entitiesAt(level: LevelLike, state: GameState, location: LocationId): string[] {
  return compiled(level).entities.filter((e) => state.positions[e.id] === location).map((e) => e.id);
}

const INVALID_MESSAGES: Record<InvalidReason, string> = {
  gameOver: 'This crossing is already over.',
  unknownBoat: "That boat doesn't exist.",
  boatNotHere: "The boat isn't on that side.",
  sameLocation: 'The boat is already there.',
  noRoute: "The boat can't go there from here.",
  oneWay: 'The river only flows one way here.',
  unknownEntity: "Someone in the boat isn't part of this story.",
  duplicatePassenger: 'Someone is sitting in two seats at once!',
  passengerNotHere: "Everyone in the boat has to be on the boat's side.",
  tooManyPassengers: 'There are not enough seats for everyone.',
  noRower: 'Someone who can row has to be in the boat.',
  noTripsLeft: 'The boat has no crossings left.',
  noFuel: 'The boat is out of fuel.',
};

export function invalidMessage(reason: InvalidReason): string {
  return INVALID_MESSAGES[reason];
}

const DEFAULT_EFFECTS: Record<Failure['code'], string> = {
  overweight: 'sink',
  timeBudget: 'lanternOut',
  outnumber: 'frog',
  unattendedPair: 'chase',
  guardianRequired: 'scold',
  jealousCouples: 'sulk',
};

function describe(c: CompiledLevel, mask: number): string {
  const kinds = [...new Set(bitsOf(mask).map((i) => c.entities[i]!.name ?? c.entities[i]!.kind))];
  if (kinds.length <= 1) return kinds[0] ?? 'someone';
  return kinds.slice(0, -1).join(', ') + ' and ' + kinds[kinds.length - 1];
}

function defaultMessage(c: CompiledLevel, boat: number, f: CoreFailure): string {
  if (f.code === 'overweight') return `Too heavy! The boat can only carry ${c.boats[boat]!.maxWeightKg} kg.`;
  if (f.code === 'timeBudget') return 'The lantern burnt out before everyone got across.';
  const who = describe(c, f.mask);
  switch (f.rule!.constraint.type) {
    case 'outnumber':
      return `Outnumbered! ${who} can't be left like that.`;
    case 'unattendedPair':
      return `${who} can't be left together without a guardian.`;
    case 'guardianRequired':
      return `${who} need a guardian nearby.`;
    case 'jealousCouples':
      return `${who}: nobody may be with another's partner unless their own partner is there.`;
  }
}

export function toFailure(c: CompiledLevel, boat: number, f: CoreFailure): Failure {
  const code: Failure['code'] = f.code === 'group' ? f.rule!.constraint.type : f.code;
  const constraint =
    f.rule?.constraint ??
    c.def.constraints.find((k) => k.type === 'timeBudget' && f.code === 'timeBudget');
  const message = (f.code !== 'overweight' && constraint?.message) || defaultMessage(c, boat, f);
  const failure: Failure = {
    code,
    location: f.location < 0 ? 'boat' : c.locations[f.location]!,
    involved: bitsOf(f.mask).map((i) => c.entities[i]!.id),
    effect: constraint?.effect ?? DEFAULT_EFFECTS[code],
    message,
  };
  if (constraint?.id) failure.constraintId = constraint.id;
  if (constraint) failure.constraintIndex = c.def.constraints.indexOf(constraint);
  return failure;
}

/** Resolves ids to a passenger mask, or returns why that isn't possible. */
function passengerMask(c: CompiledLevel, ids: string[]): number | InvalidReason {
  let mask = 0;
  for (const id of ids) {
    const i = c.entityIndex.get(id);
    if (i === undefined) return 'unknownEntity';
    if (mask & (1 << i)) return 'duplicatePassenger';
    mask |= 1 << i;
  }
  return mask;
}

/**
 * Plays one move. `ok` and `failed` both carry the resulting state (a failed
 * move still happened, so the 3D layer can animate the consequence).
 */
export function applyMove(level: LevelLike, state: GameState, move: Move): MoveOutcome {
  const c = compiled(level);
  const invalid = (reason: InvalidReason): MoveOutcome => ({ kind: 'invalid', reason, message: INVALID_MESSAGES[reason] });
  if (state.status !== 'playing') return invalid('gameOver');
  const boat = c.boatIndex.get(move.boatId);
  if (boat === undefined) return invalid('unknownBoat');
  const s = fromPublic(c, state);
  const from = c.locIndex.get(move.from);
  const to = c.locIndex.get(move.to);
  if (from === undefined || to === undefined) return invalid('noRoute');
  if (s.boatLoc[boat] !== from) return invalid('boatNotHere');
  const mask = passengerMask(c, move.passengers);
  if (typeof mask === 'string') return invalid(mask);
  const reason = checkLaunch(c, s, boat, mask, to);
  if (reason) return invalid(reason);

  const r = launch(c, s, boat, mask, to);
  const failures = failuresOf(c, boat, mask, r);
  const arrivedAt = c.locations[r.arrived]!;
  if (failures.length > 0) {
    return {
      kind: 'failed',
      state: toPublic(c, r.next, 'failed'),
      failures: failures.map((f) => toFailure(c, boat, f)),
      drifted: r.drifted,
      arrivedAt,
    };
  }
  const won = isGoalCore(c, r.next);
  return { kind: 'ok', state: toPublic(c, r.next, won ? 'won' : 'playing'), won, drifted: r.drifted, arrivedAt };
}

/**
 * What would happen if this move were played (used by Chill mode's
 * "The goat looks nervous…" preview). Never mutates anything.
 */
export const previewMove = applyMove;

export interface BoatLoad {
  count: number;
  seats: number;
  weightKg: number;
  maxWeightKg: number | null;
  hasRower: boolean;
  overSeats: boolean;
  overweight: boolean;
}

/** Live gauge for the boat UI: seats, weight and rower status for a crew. */
export function boatLoad(level: LevelLike, boatId: string, passengers: string[]): BoatLoad {
  const c = compiled(level);
  const b = c.boats[c.boatIndex.get(boatId) ?? -1];
  if (!b) throw new Error(`Unknown boat ${boatId}`);
  const idx = passengers.map((p) => c.entityIndex.get(p)).filter((i): i is number => i !== undefined);
  const mask = idx.reduce((m, i) => m | (1 << i), 0);
  const weightKg = maskWeight(c, mask);
  return {
    count: idx.length,
    seats: b.seats,
    weightKg,
    maxWeightKg: b.maxWeightKg ?? null,
    hasRower: !b.requiresRower || (mask & c.rowerMask) !== 0,
    overSeats: idx.length > b.seats,
    overweight: b.maxWeightKg !== undefined && weightKg > b.maxWeightKg,
  };
}

/** Destinations the boat can currently row to (ignoring crew). */
export function destinations(level: LevelLike, state: GameState, boatId: string): LocationId[] {
  const c = compiled(level);
  const boat = c.boatIndex.get(boatId);
  if (boat === undefined) return [];
  const from = c.locIndex.get(state.boats[boatId]!.location)!;
  return c.locations.filter((_, to) => c.routes[from]![to] !== null);
}

export interface ReplayResult {
  state: GameState;
  /** Index of the first move that was invalid or failed, else -1. */
  stoppedAt: number;
  outcome: 'won' | 'playing' | 'failed' | 'invalid';
  invalidReason?: InvalidReason;
  failures?: Failure[];
}

/** Re-simulates a move list from the start (used for server-side score checks). */
export function replay(level: LevelLike, moves: Move[]): ReplayResult {
  let state = createInitialState(level);
  for (let i = 0; i < moves.length; i++) {
    const out = applyMove(level, state, moves[i]!);
    if (out.kind === 'invalid') return { state, stoppedAt: i, outcome: 'invalid', invalidReason: out.reason };
    state = out.state;
    if (out.kind === 'failed') return { state, stoppedAt: i, outcome: 'failed', failures: out.failures };
    if (out.won && i < moves.length - 1) {
      return { state, stoppedAt: i + 1, outcome: 'invalid', invalidReason: 'gameOver' };
    }
  }
  return { state, stoppedAt: -1, outcome: state.status === 'won' ? 'won' : 'playing' };
}
