/**
 * Ferrytale puzzle model. Everything here is plain JSON-serialisable data so
 * levels can live in JSON files and states can be stored, replayed and sent
 * to the server for re-validation.
 */

export type LocationId = string;

export const LEFT: LocationId = 'left';
export const RIGHT: LocationId = 'right';

export interface EntityDef {
  id: string;
  /** Visual/behavioural family: human, witch, wolf, goat, cabbage, child, thief, police… */
  kind: string;
  /** Optional display name ("Farmer Fern"). */
  name?: string;
  weightKg: number;
  canRow: boolean;
  /** Seconds this entity needs to cross (bridge-and-torch levels). */
  crossTimeSec?: number;
  tags: string[];
  /** Starting location; defaults to `left`. */
  start?: LocationId;
}

export interface BoatDef {
  id: string;
  seats: number;
  maxWeightKg?: number;
  /** When true (the default) at least one passenger must be able to row. */
  requiresRower: boolean;
  /** Starting location of the boat. */
  location: LocationId;
  /** Maximum crossings for this boat. */
  maxTrips?: number;
  /** Fuel units; each crossing consumes the route's fuelCost (default 1). */
  fuel?: number;
}

export interface RouteDef {
  from: LocationId;
  to: LocationId;
  /** Defaults to true. */
  bidirectional?: boolean;
  /** Fuel consumed by crossing this route. Default 1. */
  fuelCost?: number;
  /** Multiplier on crossing time for this route. Default 1. */
  timeMultiplier?: number;
}

/**
 * Picks a set of entities. An entity matches if it matches ANY of the given
 * lists (ids OR kinds OR tags). `exceptIds` removes entities afterwards.
 */
export interface Selector {
  ids?: string[];
  kinds?: string[];
  tags?: string[];
  exceptIds?: string[];
}

interface ConstraintBase {
  /** Stable id used for analytics and i18n overrides. */
  id?: string;
  /** Friendly one-sentence explanation shown on failure. */
  message?: string;
  /** Presentation hint for the 3D layer: frog, chase, munch, sink, lanternOut… */
  effect?: string;
  /**
   * Group rules are checked on every location after each move. When
   * includeBoat is true (default) they are also checked on the boat crew.
   */
  includeBoat?: boolean;
}

/** If victims > 0 and aggressors (> | >=) victims at a location → fail. */
export interface OutnumberConstraint extends ConstraintBase {
  type: 'outnumber';
  victims: Selector;
  aggressors: Selector;
  comparison?: '>' | '>=';
}

/** A and B can't be together unless a guardian is present. */
export interface UnattendedPairConstraint extends ConstraintBase {
  type: 'unattendedPair';
  a: Selector;
  b: Selector;
  guardian: Selector;
}

/** Subject can't be with any of `others` unless a guardian is present. */
export interface GuardianRequiredConstraint extends ConstraintBase {
  type: 'guardianRequired';
  subject: Selector;
  others: Selector;
  guardian: Selector;
}

/**
 * Couples [a, b]: `b` can't be with another couple's `a` unless their own `a`
 * is present. With symmetric = true the rule also applies the other way.
 */
export interface JealousCouplesConstraint extends ConstraintBase {
  type: 'jealousCouples';
  couples: Array<{ a: string; b: string }>;
  symmetric?: boolean;
}

/** Total elapsed crossing time must stay within the budget. */
export interface TimeBudgetConstraint extends ConstraintBase {
  type: 'timeBudget';
  budgetSec: number;
}

/** Total crossings across all boats. */
export interface TripLimitConstraint extends ConstraintBase {
  type: 'tripLimit';
  maxTrips: number;
}

/** Only `from → to` is allowed between these two locations. */
export interface OneWayConstraint extends ConstraintBase {
  type: 'oneWay';
  from: LocationId;
  to: LocationId;
}

/** Rowing from → to drifts the boat to `driftTo`, unless a passenger has `unlessTag`. */
export interface CurrentConstraint extends ConstraintBase {
  type: 'current';
  from: LocationId;
  to: LocationId;
  driftTo: LocationId;
  unlessTag?: string;
}

export type GroupConstraint =
  | OutnumberConstraint
  | UnattendedPairConstraint
  | GuardianRequiredConstraint
  | JealousCouplesConstraint;

export type Constraint =
  | GroupConstraint
  | TimeBudgetConstraint
  | TripLimitConstraint
  | OneWayConstraint
  | CurrentConstraint;

export type ConstraintType = Constraint['type'];

export interface LevelDef {
  id: string;
  world: number;
  index: number;
  title: string;
  /** Defaults to ['left', 'right']. */
  locations?: LocationId[];
  /** Defaults to every location connected to every other. */
  routes?: RouteDef[];
  entities: EntityDef[];
  boats: BoatDef[];
  constraints: Constraint[];
  /** Where everyone has to end up. Default: everyone at `right`. */
  goal?: { allAt?: LocationId; positions?: Record<string, LocationId> };
  /** Optional crossing time for entities that don't declare one. */
  defaultCrossTimeSec?: number;
  /** Declared par. CI fails if it disagrees with the solver. */
  par?: number;
  /** Star thresholds (max moves). Default: 3★ = par, 2★ = ceil(par × 1.3). */
  stars?: { three?: number; two?: number };
  timer?: { parTimeSec?: number; expertMultiplier?: number };
  /** Designer metadata: boss, breather, tutorial, rule card to show… */
  flags?: string[];
  ruleCard?: string;
  intro?: string;
}

export interface BoatState {
  location: LocationId;
  trips: number;
  fuelUsed: number;
}

export type GameStatus = 'playing' | 'won' | 'failed';

export interface GameState {
  positions: Record<string, LocationId>;
  boats: Record<string, BoatState>;
  moves: number;
  trips: number;
  elapsedSec: number;
  status: GameStatus;
}

export interface Move {
  boatId: string;
  passengers: string[];
  from: LocationId;
  to: LocationId;
}

/** Reasons the boat physically can't launch. The UI prevents these. */
export type InvalidReason =
  | 'gameOver'
  | 'unknownBoat'
  | 'boatNotHere'
  | 'sameLocation'
  | 'noRoute'
  | 'oneWay'
  | 'unknownEntity'
  | 'duplicatePassenger'
  | 'passengerNotHere'
  | 'tooManyPassengers'
  | 'noRower'
  | 'noTripsLeft'
  | 'noFuel';

export interface Failure {
  /** 'overweight' | 'timeBudget' | a group constraint type. */
  code: 'overweight' | 'timeBudget' | GroupConstraint['type'];
  constraintId?: string;
  /** Index into level.constraints of the rule that broke (absent for overweight). */
  constraintIndex?: number;
  /** Location where it happened, or 'boat'. */
  location: LocationId | 'boat';
  /** Entity ids involved, for the 3D reaction. */
  involved: string[];
  effect: string;
  message: string;
}

export type MoveOutcome =
  | { kind: 'invalid'; reason: InvalidReason; message: string }
  | { kind: 'failed'; state: GameState; failures: Failure[]; drifted: boolean; arrivedAt: LocationId }
  | { kind: 'ok'; state: GameState; won: boolean; drifted: boolean; arrivedAt: LocationId };
