/**
 * Array/bitmask based rules core. The public API in engine.ts and the solver
 * both sit on top of this, so the game and the solver can never disagree.
 */
import type { CompiledGroupRule, CompiledLevel } from './compile';
import type { InvalidReason } from './types';

export interface CoreState {
  /** Location index per entity. */
  pos: number[];
  boatLoc: number[];
  boatTrips: number[];
  boatFuel: number[];
  trips: number;
  elapsed: number;
  moves: number;
}

export interface CoreFailure {
  code: 'overweight' | 'timeBudget' | 'group';
  rule?: CompiledGroupRule;
  /** Location index, or -1 for the boat crew. */
  location: number;
  mask: number;
}

export interface LaunchResult {
  next: CoreState;
  arrived: number;
  drifted: boolean;
  weight: number;
  crossTime: number;
}

export function initialCore(c: CompiledLevel): CoreState {
  return {
    pos: c.start.slice(),
    boatLoc: c.boats.map((b) => c.locIndex.get(b.location)!),
    boatTrips: c.boats.map(() => 0),
    boatFuel: c.boats.map(() => 0),
    trips: 0,
    elapsed: 0,
    moves: 0,
  };
}

export function groupAt(s: CoreState, loc: number): number {
  let m = 0;
  for (let i = 0; i < s.pos.length; i++) if (s.pos[i] === loc) m |= 1 << i;
  return m;
}

export function maskWeight(c: CompiledLevel, mask: number): number {
  let w = 0;
  for (let i = 0; mask !== 0; i++, mask >>>= 1) if (mask & 1) w += c.weights[i]!;
  return w;
}

export function maskTime(c: CompiledLevel, mask: number): number {
  let t = 0;
  for (let i = 0; mask !== 0; i++, mask >>>= 1) if (mask & 1) t = Math.max(t, c.times[i]!);
  return t;
}

/** Physical checks only (can the boat leave?). Rule-breaking is checked after. */
export function checkLaunch(
  c: CompiledLevel,
  s: CoreState,
  boat: number,
  passengers: number,
  to: number,
): InvalidReason | null {
  const def = c.boats[boat]!;
  const from = s.boatLoc[boat]!;
  if (from === to) return 'sameLocation';
  const route = c.routes[from]![to];
  if (!route) return c.routes[to]![from] ? 'oneWay' : 'noRoute';
  let count = 0;
  for (let i = 0, m = passengers; m !== 0; i++, m >>>= 1) {
    if (m & 1) {
      if (s.pos[i] !== from) return 'passengerNotHere';
      count++;
    }
  }
  if (count > def.seats) return 'tooManyPassengers';
  if (def.requiresRower && (passengers & c.rowerMask) === 0) return 'noRower';
  if (def.maxTrips !== undefined && s.boatTrips[boat]! + 1 > def.maxTrips) return 'noTripsLeft';
  if (c.tripLimit !== null && s.trips + 1 > c.tripLimit) return 'noTripsLeft';
  if (def.fuel !== undefined && s.boatFuel[boat]! + route.fuelCost > def.fuel) return 'noFuel';
  return null;
}

/** Applies a launch that already passed checkLaunch. */
export function launch(c: CompiledLevel, s: CoreState, boat: number, passengers: number, to: number): LaunchResult {
  const from = s.boatLoc[boat]!;
  const route = c.routes[from]![to]!;
  const d = c.drift[from]![to];
  const drifted = !!d && (passengers & d.unlessMask) === 0;
  const arrived = drifted ? d!.to : to;
  const pos = s.pos.slice();
  for (let i = 0, m = passengers; m !== 0; i++, m >>>= 1) if (m & 1) pos[i] = arrived;
  const boatLoc = s.boatLoc.slice();
  boatLoc[boat] = arrived;
  const boatTrips = s.boatTrips.slice();
  boatTrips[boat]!++;
  const boatFuel = s.boatFuel.slice();
  boatFuel[boat]! += route.fuelCost;
  const crossTime = maskTime(c, passengers) * route.timeMultiplier;
  return {
    next: { pos, boatLoc, boatTrips, boatFuel, trips: s.trips + 1, elapsed: s.elapsed + crossTime, moves: s.moves + 1 },
    arrived,
    drifted,
    weight: maskWeight(c, passengers),
    crossTime,
  };
}

/** Every rule broken by the launch that produced `r`. Empty means the move is safe. */
export function failuresOf(c: CompiledLevel, boat: number, passengers: number, r: LaunchResult): CoreFailure[] {
  const out: CoreFailure[] = [];
  const max = c.boats[boat]!.maxWeightKg;
  if (max !== undefined && r.weight > max) out.push({ code: 'overweight', location: -1, mask: passengers });
  if (c.timeBudget !== null && r.next.elapsed > c.timeBudget) {
    out.push({ code: 'timeBudget', location: -1, mask: passengers });
  }
  for (const rule of c.groupRules) {
    if (rule.includeBoat) {
      const m = rule.violation(passengers);
      if (m) out.push({ code: 'group', rule, location: -1, mask: m });
    }
    for (let l = 0; l < c.locations.length; l++) {
      const m = rule.violation(groupAt(r.next, l));
      if (m) out.push({ code: 'group', rule, location: l, mask: m });
    }
  }
  return out;
}

/** Fast boolean version of failuresOf for the solver. */
export function isSafe(c: CompiledLevel, boat: number, passengers: number, r: LaunchResult): boolean {
  const max = c.boats[boat]!.maxWeightKg;
  if (max !== undefined && r.weight > max) return false;
  if (c.timeBudget !== null && r.next.elapsed > c.timeBudget) return false;
  if (c.groupRules.length === 0) return true;
  const groups = new Array<number>(c.locations.length).fill(0);
  const pos = r.next.pos;
  for (let i = 0; i < pos.length; i++) groups[pos[i]!]! |= 1 << i;
  for (const rule of c.groupRules) {
    if (rule.includeBoat && rule.violation(passengers)) return false;
    for (const g of groups) if (g && rule.violation(g)) return false;
  }
  return true;
}

export function isGoalCore(c: CompiledLevel, s: CoreState): boolean {
  for (let i = 0; i < s.pos.length; i++) if (s.pos[i] !== c.goal[i]) return false;
  return true;
}

/** Identity of a state for search (counters only when a rule depends on them). */
export function coreKey(c: CompiledLevel, s: CoreState): string {
  let k = s.pos.join('') + '|' + s.boatLoc.join(',');
  if (c.tracks.trips) k += '|t' + s.trips + ':' + s.boatTrips.join(',');
  if (c.tracks.fuel) k += '|f' + s.boatFuel.join(',');
  if (c.tracks.time) k += '|e' + s.elapsed;
  return k;
}

/** Every passenger subset (as masks) of size lo..hi drawn from `members`. */
export function subsets(members: number[], lo: number, hi: number): number[] {
  const out: number[] = [];
  const rec = (start: number, size: number, mask: number) => {
    if (size >= lo) out.push(mask);
    if (size === hi) return;
    for (let i = start; i < members.length; i++) rec(i + 1, size + 1, mask | (1 << members[i]!));
  };
  rec(0, 0, 0);
  return out;
}
