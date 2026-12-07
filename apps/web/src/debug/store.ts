import {
  applyMove,
  createInitialState,
  hint as solverHint,
  scoreFor,
  starThresholds,
  starsFor,
  type Failure,
  type GameState,
  type Move,
  type ScoreBreakdown,
} from '@ferrytale/engine';
import { getLevel, levels, solutions } from '@ferrytale/levels';
import { create } from 'zustand';

type Level = (typeof levels)[number];

export interface WinInfo {
  stars: 1 | 2 | 3;
  score: ScoreBreakdown;
}

interface DebugState {
  level: Level;
  history: GameState[];
  crew: string[];
  failures: Failure[] | null;
  lastMessage: string | null;
  hintsUsed: number;
  hint: Move | null;
  win: WinInfo | null;
  startedAt: number;
  load(id: string): void;
  toggle(entityId: string): void;
  row(to: string): void;
  undo(): void;
  restart(): void;
  askHint(): void;
}

const fresh = (level: Level) => ({
  level,
  history: [createInitialState(level)],
  crew: [] as string[],
  failures: null,
  lastMessage: null,
  hintsUsed: 0,
  hint: null,
  win: null,
  startedAt: performance.now(),
});

const initialId = new URLSearchParams(location.search).get('level') ?? levels[0]!.id;

export const current = (s: DebugState) => s.history[s.history.length - 1]!;

export const useDebug = create<DebugState>((set, get) => ({
  ...fresh(getLevel(initialId) ?? levels[0]!),

  load(id) {
    const level = getLevel(id);
    if (!level) return;
    history.replaceState(null, '', `?level=${id}`);
    set(fresh(level));
  },

  toggle(entityId) {
    const s = get();
    const state = current(s);
    if (state.status !== 'playing') return;
    const boat = state.boats[s.level.boats[0]!.id]!;
    if (s.crew.includes(entityId)) return set({ crew: s.crew.filter((c) => c !== entityId), lastMessage: null });
    if (state.positions[entityId] !== boat.location) return set({ lastMessage: 'They are not on the boat’s side.' });
    set({ crew: [...s.crew, entityId], lastMessage: null });
  },

  row(to) {
    const s = get();
    const state = current(s);
    const boatId = s.level.boats[0]!.id;
    const move: Move = { boatId, passengers: s.crew, from: state.boats[boatId]!.location, to };
    const out = applyMove(s.level, state, move);
    if (out.kind === 'invalid') return set({ lastMessage: out.message });
    const history = [...s.history, out.state];
    if (out.kind === 'failed') return set({ history, crew: [], failures: out.failures, hint: null, lastMessage: null });
    let win: WinInfo | null = null;
    if (out.won) {
      const par = solutions[s.level.id]!.par;
      const t = starThresholds(s.level, par);
      const run = {
        moves: out.state.moves,
        par,
        hintsUsed: s.hintsUsed,
        timeSec: (performance.now() - s.startedAt) / 1000,
        parTimeSec: s.level.timer?.parTimeSec ?? par * 6,
      };
      win = { stars: starsFor(run, t), score: scoreFor(run, t) };
    }
    set({
      history,
      crew: [],
      failures: null,
      hint: null,
      win,
      lastMessage: out.drifted ? `The current pulled the boat to ${out.arrivedAt}!` : null,
    });
  },

  undo() {
    const s = get();
    if (s.history.length <= 1) return;
    set({ history: s.history.slice(0, -1), crew: [], failures: null, win: null, hint: null, lastMessage: null });
  },

  restart() {
    set(fresh(get().level));
  },

  askHint() {
    const s = get();
    const state = current(s);
    if (state.status !== 'playing') return;
    const h = solverHint(s.level, state);
    if (!h) return set({ lastMessage: 'No way to win from here. Try undoing a move.' });
    set({ hint: h, hintsUsed: s.hintsUsed + 1, crew: [], lastMessage: null });
  },
}));
