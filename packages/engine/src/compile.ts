import type {
  BoatDef,
  Constraint,
  EntityDef,
  GroupConstraint,
  LevelDef,
  LocationId,
  Selector,
} from './types';
import { LEFT, RIGHT } from './types';
import { popcount } from './bits';

export class LevelError extends Error {
  constructor(levelId: string, message: string) {
    super(`[${levelId}] ${message}`);
    this.name = 'LevelError';
  }
}

export interface RouteInfo {
  fuelCost: number;
  timeMultiplier: number;
}

export interface CompiledGroupRule {
  constraint: GroupConstraint;
  includeBoat: boolean;
  /** Returns the mask of involved entities if `group` violates the rule, else 0. */
  violation(group: number): number;
}

export interface CompiledLevel {
  def: LevelDef;
  entities: EntityDef[];
  entityIndex: Map<string, number>;
  locations: LocationId[];
  locIndex: Map<LocationId, number>;
  boats: BoatDef[];
  boatIndex: Map<string, number>;
  /** routes[from][to] — null when there is no route. */
  routes: Array<Array<RouteInfo | null>>;
  /** drift[from][to] — the drift destination and the mask that cancels it. */
  drift: Array<Array<{ to: number; unlessMask: number } | null>>;
  rowerMask: number;
  weights: number[];
  times: number[];
  groupRules: CompiledGroupRule[];
  timeBudget: number | null;
  tripLimit: number | null;
  goal: number[];
  start: number[];
  fullMask: number;
  /** Which counters must be part of a state's identity for the solver. */
  tracks: { trips: boolean; fuel: boolean; time: boolean };
}

const MAX_ENTITIES = 30;

export function selectorMask(level: LevelDef, sel: Selector, what: string): number {
  const hasAny = (sel.ids?.length ?? 0) + (sel.kinds?.length ?? 0) + (sel.tags?.length ?? 0) > 0;
  if (!hasAny) throw new LevelError(level.id, `${what}: selector must name ids, kinds or tags`);
  for (const id of [...(sel.ids ?? []), ...(sel.exceptIds ?? [])]) {
    if (!level.entities.some((e) => e.id === id)) {
      throw new LevelError(level.id, `${what}: unknown entity id "${id}"`);
    }
  }
  let mask = 0;
  level.entities.forEach((e, i) => {
    const match =
      (sel.ids?.includes(e.id) ?? false) ||
      (sel.kinds?.includes(e.kind) ?? false) ||
      (sel.tags?.some((t) => e.tags.includes(t)) ?? false);
    if (match && !(sel.exceptIds?.includes(e.id) ?? false)) mask |= 1 << i;
  });
  if (mask === 0) throw new LevelError(level.id, `${what}: selector matches no entities`);
  return mask;
}

/** True when there is some x in ma and y in mb with x ≠ y. */
function distinctPair(ma: number, mb: number): boolean {
  return ma !== 0 && mb !== 0 && !(ma === mb && popcount(ma) === 1);
}

function compileGroupRule(level: LevelDef, c: GroupConstraint, where: string): CompiledGroupRule {
  const includeBoat = c.includeBoat ?? true;
  switch (c.type) {
    case 'outnumber': {
      const victims = selectorMask(level, c.victims, `${where}.victims`);
      const aggressors = selectorMask(level, c.aggressors, `${where}.aggressors`);
      const gte = c.comparison === '>=';
      return {
        constraint: c,
        includeBoat,
        violation(group) {
          const v = popcount(group & victims);
          if (v === 0) return 0;
          const a = popcount(group & aggressors);
          return (gte ? a >= v : a > v) ? group & (victims | aggressors) : 0;
        },
      };
    }
    case 'unattendedPair': {
      const a = selectorMask(level, c.a, `${where}.a`);
      const b = selectorMask(level, c.b, `${where}.b`);
      const g = selectorMask(level, c.guardian, `${where}.guardian`);
      return {
        constraint: c,
        includeBoat,
        violation(group) {
          const ga = group & a;
          const gb = group & b;
          if (!distinctPair(ga, gb) || group & g) return 0;
          return ga | gb;
        },
      };
    }
    case 'guardianRequired': {
      const s = selectorMask(level, c.subject, `${where}.subject`);
      const o = selectorMask(level, c.others, `${where}.others`);
      const g = selectorMask(level, c.guardian, `${where}.guardian`);
      return {
        constraint: c,
        includeBoat,
        violation(group) {
          const gs = group & s;
          const go = group & o;
          if (!distinctPair(gs, go) || group & g) return 0;
          return gs | go;
        },
      };
    }
    case 'jealousCouples': {
      if (c.couples.length < 2) throw new LevelError(level.id, `${where}: needs at least two couples`);
      const idx = (id: string) => {
        const i = level.entities.findIndex((e) => e.id === id);
        if (i < 0) throw new LevelError(level.id, `${where}: unknown entity id "${id}"`);
        return i;
      };
      const pairs = c.couples.map((p) => ({ a: 1 << idx(p.a), b: 1 << idx(p.b) }));
      const allA = pairs.reduce((m, p) => m | p.a, 0);
      const allB = pairs.reduce((m, p) => m | p.b, 0);
      const symmetric = c.symmetric ?? false;
      return {
        constraint: c,
        includeBoat,
        violation(group) {
          let involved = 0;
          for (const p of pairs) {
            if (group & p.b && !(group & p.a)) {
              const rivals = group & allA & ~p.a;
              if (rivals) involved |= p.b | rivals;
            }
            if (symmetric && group & p.a && !(group & p.b)) {
              const rivals = group & allB & ~p.b;
              if (rivals) involved |= p.a | rivals;
            }
          }
          return involved;
        },
      };
    }
  }
}

export function compileLevel(level: LevelDef): CompiledLevel {
  const fail = (msg: string): never => {
    throw new LevelError(level.id, msg);
  };
  const locations = level.locations ?? [LEFT, RIGHT];
  if (new Set(locations).size !== locations.length) fail('duplicate location ids');
  if (locations.length < 2) fail('needs at least two locations');
  if (locations.length > 10) fail('at most 10 locations');
  const locIndex = new Map(locations.map((l, i) => [l, i] as const));
  const loc = (l: LocationId, what: string): number => {
    const i = locIndex.get(l);
    if (i === undefined) return fail(`${what}: unknown location "${l}"`);
    return i;
  };

  const entities = level.entities;
  if (entities.length === 0) fail('needs at least one entity');
  if (entities.length > MAX_ENTITIES) fail(`at most ${MAX_ENTITIES} entities`);
  const entityIndex = new Map(entities.map((e, i) => [e.id, i] as const));
  if (entityIndex.size !== entities.length) fail('duplicate entity ids');

  const boats = level.boats;
  if (boats.length === 0) fail('needs at least one boat');
  const boatIndex = new Map(boats.map((b, i) => [b.id, i] as const));
  if (boatIndex.size !== boats.length) fail('duplicate boat ids');
  for (const b of boats) {
    loc(b.location, `boat ${b.id}`);
    if (b.seats < 1) fail(`boat ${b.id}: seats must be ≥ 1`);
  }

  const n = locations.length;
  const routes: Array<Array<RouteInfo | null>> = Array.from({ length: n }, () => Array<RouteInfo | null>(n).fill(null));
  if (level.routes) {
    for (const r of level.routes) {
      const f = loc(r.from, 'route');
      const t = loc(r.to, 'route');
      if (f === t) fail('route from and to must differ');
      const info = { fuelCost: r.fuelCost ?? 1, timeMultiplier: r.timeMultiplier ?? 1 };
      routes[f]![t] = info;
      if (r.bidirectional ?? true) routes[t]![f] = info;
    }
  } else {
    for (let f = 0; f < n; f++) for (let t = 0; t < n; t++) if (f !== t) routes[f]![t] = { fuelCost: 1, timeMultiplier: 1 };
  }

  const drift: CompiledLevel['drift'] = Array.from({ length: n }, () => Array(n).fill(null));
  const groupRules: CompiledGroupRule[] = [];
  let timeBudget: number | null = null;
  let tripLimit: number | null = null;

  level.constraints.forEach((c: Constraint, ci) => {
    const where = `constraints[${ci}] (${c.type})`;
    switch (c.type) {
      case 'outnumber':
      case 'unattendedPair':
      case 'guardianRequired':
      case 'jealousCouples':
        groupRules.push(compileGroupRule(level, c, where));
        break;
      case 'timeBudget':
        if (timeBudget !== null) fail(`${where}: only one timeBudget allowed`);
        timeBudget = c.budgetSec;
        break;
      case 'tripLimit':
        if (tripLimit !== null) fail(`${where}: only one tripLimit allowed`);
        tripLimit = c.maxTrips;
        break;
      case 'oneWay': {
        const f = loc(c.from, where);
        const t = loc(c.to, where);
        if (!routes[f]![t]) fail(`${where}: there is no route ${c.from} → ${c.to}`);
        routes[t]![f] = null;
        break;
      }
      case 'current': {
        const f = loc(c.from, where);
        const t = loc(c.to, where);
        const d = loc(c.driftTo, where);
        if (d === f) fail(`${where}: driftTo can't be the departure location`);
        let unlessMask = 0;
        if (c.unlessTag) entities.forEach((e, i) => e.tags.includes(c.unlessTag!) && (unlessMask |= 1 << i));
        drift[f]![t] = { to: d, unlessMask };
        break;
      }
    }
  });

  const goal = entities.map((e) => {
    const target = level.goal?.positions?.[e.id] ?? level.goal?.allAt ?? RIGHT;
    return loc(target, `goal for ${e.id}`);
  });
  for (const id of Object.keys(level.goal?.positions ?? {})) {
    if (!entityIndex.has(id)) fail(`goal: unknown entity id "${id}"`);
  }
  const start = entities.map((e) => loc(e.start ?? LEFT, `start for ${e.id}`));

  let rowerMask = 0;
  entities.forEach((e, i) => e.canRow && (rowerMask |= 1 << i));
  if (boats.some((b) => b.requiresRower) && rowerMask === 0) fail('a boat requires a rower but nobody can row');

  const defaultTime = level.defaultCrossTimeSec ?? 0;

  return {
    def: level,
    entities,
    entityIndex,
    locations,
    locIndex,
    boats,
    boatIndex,
    routes,
    drift,
    rowerMask,
    weights: entities.map((e) => e.weightKg),
    times: entities.map((e) => e.crossTimeSec ?? defaultTime),
    groupRules,
    timeBudget,
    tripLimit,
    goal,
    start,
    fullMask: entities.length === 30 ? 0x3fffffff : (1 << entities.length) - 1,
    tracks: {
      trips: tripLimit !== null || boats.some((b) => b.maxTrips !== undefined),
      fuel: boats.some((b) => b.fuel !== undefined),
      time: timeBudget !== null,
    },
  };
}
