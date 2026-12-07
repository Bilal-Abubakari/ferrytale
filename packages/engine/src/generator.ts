/**
 * Seeded procedural puzzles (Daily Puzzle, Endless). The same seed always gives
 * the same puzzle on every device and on the server, because both the RNG and
 * the solver are deterministic. Candidates are built from the game's existing
 * casts (so the 3D scene can render them), solved, and kept only when their
 * optimal length falls inside the requested difficulty band.
 */
import { mulberry32, seedFrom } from './rng';
import { analyze, solve } from './solver';
import type { BoatDef, Constraint, EntityDef, LevelDef } from './types';

export type Archetype = 'meadow' | 'harbor' | 'bayou' | 'castle' | 'lantern';
export const ARCHETYPES: Archetype[] = ['meadow', 'harbor', 'bayou', 'castle', 'lantern'];

export interface GeneratedEntity extends EntityDef {
  emoji: string;
}

export interface GeneratedLevel extends LevelDef {
  entities: GeneratedEntity[];
  boats: (BoatDef & { skin?: string })[];
  archetype: Archetype;
  seed: number;
  par: number;
  /** Composite difficulty from the solver (higher is harder). */
  difficulty: number;
}

export interface GenerateOptions {
  /** Optimal move count band (inclusive). */
  minMoves?: number;
  maxMoves?: number;
  /** Force one archetype; default: picked by the seed. */
  archetype?: Archetype;
  /** Attempts before giving up on the band (each attempt draws new parameters). */
  attempts?: number;
  id?: string;
  title?: string;
}

type Rng = () => number;
const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
function shuffle<T>(r: Rng, xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

const ent = (id: string, kind: string, emoji: string, weightKg: number, canRow: boolean, tags: string[], extra: Partial<EntityDef> = {}): GeneratedEntity => ({
  id,
  kind,
  emoji,
  weightKg,
  canRow,
  tags,
  ...extra,
});

interface Candidate {
  level: Omit<GeneratedLevel, 'par' | 'difficulty' | 'seed' | 'id' | 'index' | 'title'>;
  title: string;
}

// ---------- archetypes ----------

const ANIMALS: Record<string, GeneratedEntity> = {
  wolf: ent('wolf', 'wolf', '🐺', 40, false, []),
  goat: ent('goat', 'goat', '🐐', 30, false, []),
  cabbage: ent('cabbage', 'cabbage', '🥬', 2, false, []),
  dog: ent('dog', 'dog', '🐕', 20, false, [], { name: 'Biscuit' }),
  cat: ent('cat', 'cat', '🐈', 5, false, [], { name: 'Pepper' }),
  mouse: ent('mouse', 'mouse', '🐭', 1, false, []),
  cheese: ent('cheese', 'cheese', '🧀', 2, false, []),
  fox: ent('fox', 'fox', '🦊', 8, false, []),
  chicken: ent('chicken', 'chicken', '🐔', 3, false, []),
  corn: ent('corn', 'corn', '🌽', 3, false, []),
};

/** Who bothers whom when nobody is watching (a, b, effect, message). */
const FEUDS: [string, string, string, string][] = [
  ['wolf', 'goat', 'chase', 'The wolf chases the goat when nobody is watching!'],
  ['goat', 'cabbage', 'munch', 'Left alone, the goat munches the cabbage.'],
  ['dog', 'cat', 'chase', 'Biscuit chases Pepper up a tree!'],
  ['cat', 'mouse', 'chase', 'Pepper chases the mouse into its hole!'],
  ['mouse', 'cheese', 'munch', 'The mouse nibbles the cheese.'],
  ['fox', 'chicken', 'chase', 'The fox chases the chicken in circles!'],
  ['chicken', 'corn', 'peck', 'The chicken pecks up all the corn.'],
  ['dog', 'fox', 'chase', 'Biscuit chases the fox around the barn!'],
  ['wolf', 'dog', 'bark', 'Biscuit and the wolf start a barking match!'],
  ['goat', 'corn', 'munch', 'The goat gobbles up the corn.'],
];

function meadow(r: Rng): Candidate {
  // grow a connected feud graph from a random seed animal
  const size = int(r, 3, 5);
  const chosen = new Set<string>([pick(r, Object.keys(ANIMALS))]);
  for (let guard = 0; chosen.size < size && guard < 50; guard++) {
    const f = pick(r, FEUDS);
    if (chosen.has(f[0]) !== chosen.has(f[1])) {
      chosen.add(f[0]);
      chosen.add(f[1]);
    }
  }
  const feuds = FEUDS.filter(([a, b]) => chosen.has(a) && chosen.has(b));
  const helper = size >= 5 || r() < 0.3;
  const entities = [ent('farmer', 'farmer', '🧑‍🌾', 75, true, ['human'], { name: 'Farmer Fern' }), ...[...chosen].map((k) => ANIMALS[k]!)];
  if (helper) entities.splice(1, 0, ent('kid', 'kid', '🧒', 30, true, ['human'], { name: 'Little Tam' }));
  const constraints: Constraint[] = feuds.map(([a, b, effect, message]) => ({
    type: 'unattendedPair',
    a: { ids: [a] },
    b: { ids: [b] },
    guardian: { tags: ['human'] },
    message,
    effect,
  }));
  const seats = size >= 5 ? int(r, 2, 3) : 2;
  return {
    title: pick(r, ['Barnyard Shuffle', 'Field Day', 'The Long Way Round', 'Mischief Makers', 'Harvest Run']),
    level: { world: 1, archetype: 'meadow', entities, boats: [{ id: 'boat', seats, requiresRower: true, location: 'left' }], constraints },
  };
}

function harbor(r: Rng): Candidate {
  const crew: GeneratedEntity[] = [
    ent('father', 'father', '👨', pick(r, [70, 80, 90]), true, ['person'], { name: 'Captain Hugo' }),
    ent('mother', 'mother', '👩', pick(r, [50, 60, 70]), true, ['person'], { name: 'Mara' }),
  ];
  const kids = int(r, 1, 3);
  for (let i = 0; i < kids; i++) crew.push(ent(['pip', 'wren', 'tam'][i]!, 'daughter', '👧', pick(r, [30, 40]), r() < 0.7, ['person'], { name: ['Pip', 'Wren', 'Tam'][i] }));
  if (r() < 0.5) crew.push(ent('luggage', 'luggage', '🧳', pick(r, [20, 30, 40]), false, [], { name: 'Old Trunk' }));
  if (r() < 0.35) crew.push(ent('grandpa', 'grandpa', '👴', pick(r, [60, 70]), true, ['person'], { name: 'Grandpa Jo' }));
  const heaviest = Math.max(...crew.map((e) => e.weightKg));
  const maxWeightKg = heaviest + pick(r, [0, 10, 20, 30]);
  const seats = int(r, 2, 3);
  return {
    title: pick(r, ['Heavy Seas', 'Ballast Trouble', 'Low in the Water', 'Packing Light', 'Dock to Dock']),
    level: { world: 2, archetype: 'harbor', entities: crew, boats: [{ id: 'boat', seats, maxWeightKg, requiresRower: true, location: 'left', skin: 'market' }], constraints: [] },
  };
}

const VILLAGERS = [
  ['ada', 'Ada', '👩‍🦰'],
  ['bram', 'Bram', '🧔'],
  ['cleo', 'Cleo', '👩'],
  ['dov', 'Dov', '👨'],
  ['esme', 'Esme', '👵'],
] as const;
const WITCHES = [
  ['hazel', 'Hazel'],
  ['morwen', 'Morwen'],
  ['nettle', 'Nettle'],
  ['thistle', 'Thistle'],
  ['bramble', 'Bramble'],
] as const;

function bayou(r: Rng): Candidate {
  const n = int(r, 2, 4);
  const w = r() < 0.7 ? n : n - 1;
  const seats = n >= 4 ? 3 : int(r, 2, 3);
  const entities: GeneratedEntity[] = [];
  VILLAGERS.slice(0, n).forEach(([id, name, emoji]) => entities.push(ent(id, 'villager', emoji, 60, r() < 0.8, ['human'], { name })));
  WITCHES.slice(0, w).forEach(([id, name]) => entities.push(ent(id, 'witch', '🧙‍♀️', 55, r() < 0.7, ['witch'], { name })));
  if (!entities.some((e) => e.canRow)) entities[0]!.canRow = true;
  return {
    title: pick(r, ['Bog of Broomsticks', 'Will-o’-the-Wisp', 'Cauldron Crossing', 'Swamp Lights', 'Hex and the River']),
    level: {
      world: 3,
      archetype: 'bayou',
      entities,
      boats: [{ id: 'boat', seats, requiresRower: true, location: 'left', skin: 'witch' }],
      constraints: [{ type: 'outnumber', victims: { tags: ['human'] }, aggressors: { tags: ['witch'] }, message: 'When witches outnumber the villagers, poof: frogs!', effect: 'frog' }],
    },
  };
}

const COUPLES = [
  ['king', 'King Aldric', '🤴', 85, 'queen', 'Queen Bea', '👸', 60],
  ['prince', 'Prince Cai', '🤴', 70, 'princess', 'Princess Dara', '👸', 50],
  ['knight', 'Sir Edwin', '🛡️', 90, 'lady', 'Lady Fae', '💃', 55],
  ['duke', 'Duke Gil', '🎩', 75, 'duchess', 'Duchess Hana', '👒', 58],
] as const;

function castle(r: Rng): Candidate {
  const k = int(r, 2, 4);
  const entities: GeneratedEntity[] = [];
  const couples = shuffle(r, [...COUPLES]).slice(0, k);
  for (const [a, an, ae, aw, b, bn, be, bw] of couples) {
    entities.push(ent(a, a, ae, aw, r() < 0.85, ['royal'], { name: an }));
    entities.push(ent(b, b, be, bw, r() < 0.85, ['royal'], { name: bn }));
  }
  if (!entities.some((e) => e.canRow)) entities[0]!.canRow = true;
  const seats = k >= 4 ? 3 : int(r, 2, 3);
  return {
    title: pick(r, ['Courtly Manners', 'The Jealous Moat', 'A Royal Fuss', 'Ballroom Ferry', 'Crowns Ahoy']),
    level: {
      world: 4,
      archetype: 'castle',
      entities,
      boats: [{ id: 'boat', seats, requiresRower: true, location: 'left', skin: 'royal' }],
      constraints: [
        {
          type: 'jealousCouples',
          couples: couples.map((c) => ({ a: c[0], b: c[4] })),
          message: 'No one stays with another’s partner unless their own is there. Cue the royal sulk!',
          effect: 'sulk',
        },
      ],
    },
  };
}

const FRIENDS = [
  ['lumi', 'Lumi', '🧒'],
  ['ollie', 'Ollie', '👦'],
  ['rowan', 'Rowan', '🧑'],
  ['juniper', 'Juniper', '👧'],
  ['basil', 'Basil', '🧔'],
  ['moss', 'Moss', '👴'],
] as const;

function lantern(r: Rng): Candidate {
  const n = int(r, 3, 5);
  const mins = shuffle(r, [1, 2, 3, 4, 5, 6, 7, 8, 10, 12]).slice(0, n).sort((a, b) => a - b);
  const entities = FRIENDS.slice(0, n).map(([id, name, emoji], i) => ent(id, 'friend', emoji, 55, true, ['person'], { name, crossTimeSec: mins[i]! * 60 }));
  return {
    title: pick(r, ['Last Light', 'Paper Moons', 'Wick and Willow', 'Before Dawn', 'Glow Across']),
    level: {
      world: 6,
      archetype: 'lantern',
      entities,
      boats: [{ id: 'boat', seats: 2, requiresRower: true, location: 'left', skin: 'lantern' }],
      // budget filled in by tightenBudget()
      constraints: [{ type: 'timeBudget', budgetSec: 0, message: 'The lantern burned out mid-river!', effect: 'lanternOut' }],
    },
  };
}

const BUILDERS: Record<Archetype, (r: Rng) => Candidate> = { meadow, harbor, bayou, castle, lantern };

/** A copy of the level with a different lantern budget (compiled levels are cached per object, so never mutate). */
const withBudget = (level: LevelDef, budgetSec: number): LevelDef => ({
  ...level,
  constraints: level.constraints.map((c) => (c.type === 'timeBudget' ? { ...c, budgetSec } : c)),
});

/** Smallest lantern budget (in whole minutes) that still has a solution, plus optional slack. */
function tightenBudget(level: LevelDef, slackMin: number): LevelDef | null {
  if (!level.constraints.some((x) => x.type === 'timeBudget')) return level;
  const ok = (min: number) => solve(withBudget(level, min * 60), { maxStates: 50_000 }).solvable;
  const total = level.entities.reduce((s, e) => s + (e.crossTimeSec ?? 60), 0);
  let lo = 1;
  let hi = Math.ceil((total * 3) / 60);
  if (!ok(hi)) return null;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ok(mid)) hi = mid;
    else lo = mid + 1;
  }
  return withBudget(level, (hi + slackMin) * 60);
}

/** Deterministically generate a solver-verified puzzle for a seed. Returns null if no candidate fits the band. */
export function generatePuzzle(seed: number, opts: GenerateOptions = {}): GeneratedLevel | null {
  const r = mulberry32(seed);
  const minMoves = opts.minMoves ?? 5;
  const maxMoves = opts.maxMoves ?? 15;
  const archetype = opts.archetype ?? pick(r, ARCHETYPES);
  const attempts = opts.attempts ?? 60;
  for (let i = 0; i < attempts; i++) {
    const cand = BUILDERS[archetype](r);
    let level: LevelDef | null = { id: opts.id ?? `gen-${seed}`, index: 1, title: opts.title ?? cand.title, ...cand.level } as LevelDef;
    if (archetype === 'lantern') level = tightenBudget(level, r() < 0.5 ? 0 : 1);
    if (!level) continue;
    const res = solve(level, { maxStates: 200_000 });
    if (!res.solvable || res.truncated || res.optimalMoves === null) continue;
    if (res.optimalMoves < minMoves || res.optimalMoves > maxMoves) continue;
    const stats = analyze(level, 200_000);
    return { ...(level as GeneratedLevel), archetype, seed, par: res.optimalMoves, difficulty: stats.difficulty };
  }
  return null;
}

/** UTC calendar day ("2026-12-07") for a timestamp. The daily puzzle changes at 00:00 UTC. */
export function utcDay(at: Date | number = Date.now()): string {
  return new Date(at).toISOString().slice(0, 10);
}

/** Days between two UTC day strings (b − a). */
export function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Puzzle number shown in share text: day 1 is the launch day. */
export const DAILY_EPOCH = '2026-12-01';

/**
 * The Daily Puzzle for a UTC day: the same for everyone. Archetypes rotate by
 * weekday so the week has variety; the band ramps from Monday to Sunday.
 */
export function dailyPuzzle(day: string): GeneratedLevel {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  const ramp = [[9, 15], [5, 9], [6, 10], [7, 11], [7, 12], [8, 13], [8, 14]][dow]!;
  const archetype = (['castle', 'meadow', 'harbor', 'bayou', 'lantern', 'meadow', 'bayou'] as const)[dow]!;
  const n = dayDiff(DAILY_EPOCH, day) + 1;
  for (let salt = 0; salt < 20; salt++) {
    const p = generatePuzzle(seedFrom(`ferrytale-daily-${day}-${salt}`), {
      minMoves: ramp[0],
      maxMoves: ramp[1],
      archetype: salt < 10 ? archetype : undefined,
      id: `daily-${day}`,
      title: `Daily #${n}`,
    });
    if (p) return p;
  }
  // a guaranteed fallback: the classic riddle
  return generatePuzzle(seedFrom(`ferrytale-daily-${day}-fallback`), { minMoves: 1, maxMoves: 99, archetype: 'meadow', id: `daily-${day}`, title: `Daily #${n}` })!;
}
