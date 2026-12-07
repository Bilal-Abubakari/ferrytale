import { bitsOf } from './bits';
import type { CompiledLevel } from './compile';
import { checkLaunch, coreKey, initialCore, isGoalCore, isSafe, launch, subsets, type CoreState } from './core';
import { compiled, fromPublic, type LevelLike } from './engine';
import type { GameState, Move } from './types';

interface Edge {
  move: Move;
  next: CoreState;
}

/** Every safe (non-failing, valid) move from `s`. */
function safeMoves(c: CompiledLevel, s: CoreState): Edge[] {
  const out: Edge[] = [];
  for (let b = 0; b < c.boats.length; b++) {
    const def = c.boats[b]!;
    const from = s.boatLoc[b]!;
    const here: number[] = [];
    for (let i = 0; i < s.pos.length; i++) if (s.pos[i] === from) here.push(i);
    const crews = subsets(here, def.requiresRower ? 1 : 0, Math.min(def.seats, here.length));
    for (let to = 0; to < c.locations.length; to++) {
      if (to === from || !c.routes[from]![to]) continue;
      for (const crew of crews) {
        if (checkLaunch(c, s, b, crew, to)) continue;
        const r = launch(c, s, b, crew, to);
        if (!isSafe(c, b, crew, r)) continue;
        out.push({
          move: {
            boatId: def.id,
            passengers: bitsOf(crew).map((i) => c.entities[i]!.id),
            from: c.locations[from]!,
            to: c.locations[to]!,
          },
          next: r.next,
        });
      }
    }
  }
  return out;
}

export interface SolveOptions {
  /** Start searching from this state instead of the level start. */
  from?: GameState;
  /** Give up after this many distinct states (default 2,000,000). */
  maxStates?: number;
}

export interface SolveResult {
  solvable: boolean;
  /** Optimal number of moves (null when unsolvable). */
  optimalMoves: number | null;
  /** One optimal solution. */
  solution: Move[];
  statesExplored: number;
  /** True if the search hit maxStates before finishing. */
  truncated: boolean;
}

/** Breadth-first search: returns a shortest solution in move count. */
export function solve(level: LevelLike, opts: SolveOptions = {}): SolveResult {
  const c = compiled(level);
  const maxStates = opts.maxStates ?? 2_000_000;
  const start = opts.from ? fromPublic(c, opts.from) : initialCore(c);
  if (isGoalCore(c, start)) return { solvable: true, optimalMoves: 0, solution: [], statesExplored: 1, truncated: false };

  const parent = new Map<string, { prev: string; move: Move } | null>();
  const startKey = coreKey(c, start);
  parent.set(startKey, null);
  let frontier: Array<[string, CoreState]> = [[startKey, start]];
  while (frontier.length > 0) {
    const nextFrontier: Array<[string, CoreState]> = [];
    for (const [key, s] of frontier) {
      for (const e of safeMoves(c, s)) {
        const k = coreKey(c, e.next);
        if (parent.has(k)) continue;
        parent.set(k, { prev: key, move: e.move });
        if (isGoalCore(c, e.next)) {
          const solution: Move[] = [];
          for (let cur = parent.get(k); cur; cur = parent.get(cur.prev)) solution.push(cur.move);
          solution.reverse();
          return { solvable: true, optimalMoves: solution.length, solution, statesExplored: parent.size, truncated: false };
        }
        if (parent.size >= maxStates) {
          return { solvable: false, optimalMoves: null, solution: [], statesExplored: parent.size, truncated: true };
        }
        nextFrontier.push([k, e.next]);
      }
    }
    frontier = nextFrontier;
  }
  return { solvable: false, optimalMoves: null, solution: [], statesExplored: parent.size, truncated: false };
}

/** Best next move from the player's current state, or null if they can't win from here. */
export function hint(level: LevelLike, state: GameState): Move | null {
  if (state.status !== 'playing') return null;
  const r = solve(level, { from: state });
  return r.solution[0] ?? null;
}

export interface DifficultyStats {
  solvable: boolean;
  optimalMoves: number | null;
  solution: Move[];
  /** Distinct safe states reachable from the start. */
  reachableStates: number;
  /** Reachable states from which the goal can no longer be reached. */
  deadEnds: number;
  /** Average number of safe moves per reachable state. */
  branching: number;
  /** Moves in the optimal solution that carry someone back towards the start. */
  counterIntuitiveMoves: number;
  /** Composite difficulty score, used for ordering warnings. */
  difficulty: number;
  truncated: boolean;
}

/**
 * Explores the whole safe state graph to measure difficulty. Levels are
 * small (thousands of states), so this is cheap at build time.
 */
export function analyze(level: LevelLike, maxStates = 500_000): DifficultyStats {
  const c = compiled(level);
  const best = solve(c);
  const start = initialCore(c);
  const ids = new Map<string, number>();
  const states: CoreState[] = [];
  const edges: number[][] = [];
  const goal: boolean[] = [];
  const add = (s: CoreState): number => {
    const k = coreKey(c, s);
    let id = ids.get(k);
    if (id === undefined) {
      id = states.length;
      ids.set(k, id);
      states.push(s);
      edges.push([]);
      goal.push(isGoalCore(c, s));
    }
    return id;
  };
  add(start);
  let truncated = false;
  let totalEdges = 0;
  for (let i = 0; i < states.length; i++) {
    if (goal[i]) continue; // the game ends at the goal
    if (states.length >= maxStates) {
      truncated = true;
      break;
    }
    const moves = safeMoves(c, states[i]!);
    totalEdges += moves.length;
    for (const e of moves) edges[i]!.push(add(e.next));
  }

  // Backward reachability from goal states.
  const reverse: number[][] = states.map(() => []);
  edges.forEach((outs, from) => outs.forEach((to) => reverse[to]!.push(from)));
  const canWin = goal.slice();
  const stack = goal.flatMap((g, i) => (g ? [i] : []));
  while (stack.length) {
    const i = stack.pop()!;
    for (const p of reverse[i]!) if (!canWin[p]) (canWin[p] = true), stack.push(p);
  }
  const deadEnds = canWin.filter((w) => !w).length;
  const expanded = states.length - goal.filter(Boolean).length;
  const branching = expanded > 0 ? totalEdges / expanded : 0;

  // A move is counter-intuitive if it brings back someone who can't row, or
  // brings back two or more people at once.
  const goalLoc = c.goal;
  let counterIntuitive = 0;
  for (const m of best.solution) {
    const toIdx = c.locIndex.get(m.to)!;
    const back = m.passengers.filter((p) => {
      const i = c.entityIndex.get(p)!;
      return goalLoc[i] !== toIdx && goalLoc[i] === c.locIndex.get(m.from);
    });
    const nonRowerBack = back.some((p) => !c.entities[c.entityIndex.get(p)!]!.canRow);
    if (nonRowerBack || back.length >= 2) counterIntuitive++;
  }

  const opt = best.optimalMoves ?? 0;
  const difficulty = best.solvable
    ? Math.round((opt * 1.0 + counterIntuitive * 2.5 + Math.log2(1 + deadEnds) * 1.5 + branching * 0.5) * 10) / 10
    : Infinity;

  return {
    solvable: best.solvable,
    optimalMoves: best.optimalMoves,
    solution: best.solution,
    reachableStates: states.length,
    deadEnds,
    branching: Math.round(branching * 100) / 100,
    counterIntuitiveMoves: counterIntuitive,
    difficulty,
    truncated: truncated || best.truncated,
  };
}
