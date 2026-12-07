/**
 * One play session of one level. The engine decides instantly; this store
 * turns each decision into a short choreography the 3D scene follows:
 *   planning → crossing → arriving → (reacting → failed) | won | planning
 */
import {
  applyMove,
  boatLoad,
  createInitialState,
  hint as solverHint,
  previewMove,
  scoreFor,
  starThresholds,
  starsFor,
  type Failure,
  type GameState,
  type Move,
  type ScoreBreakdown,
} from '@ferrytale/engine';
import { getLevel, solutions, type LevelJson } from '@ferrytale/levels';
import type { LevelDef } from '@ferrytale/engine';
import { create } from 'zustand';
import { audio } from '../audio/audio';
import { gameConfig } from '../game.config';
import { haptic } from '../lib/haptics';
import { useProgress } from './progress';
import { useSettings } from './settings';

export type Level = LevelJson & LevelDef;
export type Phase = 'planning' | 'crossing' | 'arriving' | 'reacting' | 'failed' | 'won';

export interface Crossing {
  from: string;
  to: string;
  crew: string[];
  sinks: boolean;
  startedAt: number;
  duration: number;
}

export interface WinInfo {
  stars: 1 | 2 | 3;
  score: ScoreBreakdown;
  moves: number;
  par: number;
  improved: boolean;
}

export interface Toast {
  id: number;
  text: string;
}

interface SessionState {
  level: Level | null;
  history: GameState[];
  crew: string[];
  phase: Phase;
  crossing: Crossing | null;
  failures: Failure[] | null;
  hint: Move | null;
  hintsUsed: number;
  undos: number;
  startedAt: number;
  win: WinInfo | null;
  toast: Toast | null;
  paused: boolean;
  /** Bumps on every restart/undo so the scene can snap instead of animate when needed. */
  epoch: number;

  start(levelId: string): void;
  exit(): void;
  toggle(entityId: string): void;
  board(entityId: string): void;
  unboard(entityId: string): void;
  row(to?: string): void;
  undo(): void;
  restart(): void;
  askHint(): void;
  /** Tutorial coaching: shows the next move without counting as a hint. */
  coachHint(): void;
  setPaused(p: boolean): void;
  say(text: string): void;
}

let timers: number[] = [];
const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
const clearTimers = () => {
  timers.forEach(clearTimeout);
  timers = [];
};
let toastId = 0;

export const currentState = (s: Pick<SessionState, 'history'>) => s.history[s.history.length - 1]!;

const blank = {
  history: [] as GameState[],
  crew: [] as string[],
  phase: 'planning' as Phase,
  crossing: null,
  failures: null,
  hint: null,
  hintsUsed: 0,
  undos: 0,
  win: null,
  toast: null,
  paused: false,
};

export const useSession = create<SessionState>((set, get) => ({
  level: null,
  ...blank,
  startedAt: 0,
  epoch: 0,

  start(levelId) {
    const level = getLevel(levelId);
    if (!level) return;
    clearTimers();
    set({ ...blank, level, history: [createInitialState(level)], startedAt: performance.now(), epoch: get().epoch + 1 });
  },

  exit() {
    clearTimers();
    set({ level: null, ...blank });
  },

  say(text) {
    const id = ++toastId;
    set({ toast: { id, text } });
    later(2400, () => get().toast?.id === id && set({ toast: null }));
  },

  toggle(entityId) {
    if (get().crew.includes(entityId)) get().unboard(entityId);
    else get().board(entityId);
  },

  board(entityId) {
    const s = get();
    if (!s.level || s.phase !== 'planning' || s.paused) return;
    const state = currentState(s);
    const boat = s.level.boats[0]!;
    if (s.crew.includes(entityId)) return;
    if (state.positions[entityId] !== state.boats[boat.id]!.location) {
      audio.play('deny');
      return s.say('The boat is on the other side.');
    }
    if (s.crew.length >= boat.seats) {
      audio.play('deny');
      return s.say(`The boat only has ${boat.seats} seats.`);
    }
    audio.play('board');
    haptic('board');
    set({ crew: [...s.crew, entityId] });
  },

  unboard(entityId) {
    const s = get();
    if (s.phase !== 'planning' || s.paused || !s.crew.includes(entityId)) return;
    audio.play('unboard');
    haptic('tap');
    set({ crew: s.crew.filter((c) => c !== entityId) });
  },

  row(toArg) {
    const s = get();
    const level = s.level;
    if (!level || s.phase !== 'planning' || s.paused) return;
    const state = currentState(s);
    const boat = level.boats[0]!;
    const from = state.boats[boat.id]!.location;
    const to = toArg ?? (level.locations ?? ['left', 'right']).find((l) => l !== from)!;
    const move: Move = { boatId: boat.id, passengers: s.crew, from, to };
    const out = applyMove(level, state, move);
    if (out.kind === 'invalid') {
      audio.play('deny');
      return s.say(out.message);
    }
    const reduced = useSettings.getState().reducedMotion;
    const duration = reduced ? gameConfig.timing.crossingReduced : gameConfig.timing.crossing;
    const sinks = out.kind === 'failed' && out.failures.some((f) => f.code === 'overweight');
    audio.play('oar');
    audio.setPercussion(true);
    haptic('launch');
    set({
      phase: 'crossing',
      crossing: { from, to: out.arrivedAt, crew: s.crew, sinks, startedAt: performance.now(), duration },
      history: [...s.history, out.state],
      crew: [],
      hint: null,
    });
    const strokes = Math.floor(duration / 520);
    for (let i = 1; i < strokes; i++) later(i * 520, () => audio.play('oar'));

    if (sinks) {
      later(duration * 0.55, () => {
        audio.play('sink');
        audio.setPercussion(false);
      });
      later(duration * 0.55 + 2100, () => {
        audio.play('fail');
        haptic('fail');
        set({ phase: 'failed', failures: out.kind === 'failed' ? out.failures : null });
      });
      return;
    }

    later(duration, () => {
      audio.play('lap');
      audio.setPercussion(false);
      set({ phase: 'arriving' });
    });
    later(duration + gameConfig.timing.disembark, () => {
      if (out.kind === 'failed') {
        const effect = out.failures[0]!.effect;
        const sfx = ({ chase: 'chase', munch: 'munch', peck: 'peck', bark: 'bark', swoop: 'swoop', frog: 'frog' } as const)[
          effect as 'chase'
        ];
        audio.play(sfx ?? 'chase');
        haptic('fail');
        set({ phase: 'reacting', failures: out.failures });
        later(reduced ? 600 : gameConfig.timing.failReaction, () => {
          audio.play('fail');
          set({ phase: 'failed' });
        });
        return;
      }
      if (out.won) {
        const par = solutions[level.id]!.par;
        const t = starThresholds(level, par);
        const run = {
          moves: out.state.moves,
          par,
          hintsUsed: s.hintsUsed,
          timeSec: (performance.now() - s.startedAt) / 1000,
          parTimeSec: level.timer?.parTimeSec ?? par * gameConfig.parSecondsPerMove,
        };
        const stars = starsFor(run, t);
        const score = scoreFor(run, t, gameConfig.score);
        const { improved } = useProgress.getState().record(level.id, { stars, bestMoves: run.moves, bestScore: score.total });
        audio.play('win');
        haptic('win');
        set({ phase: 'won' });
        later(gameConfig.timing.winCelebration, () =>
          set({ win: { stars, score, moves: run.moves, par, improved } }),
        );
        return;
      }
      set({ phase: 'planning' });
    });
  },

  undo() {
    const s = get();
    if (s.history.length <= 1 || s.phase === 'crossing' || s.phase === 'arriving') return;
    clearTimers();
    audio.setPercussion(false);
    audio.play('unboard');
    set({
      history: s.history.slice(0, -1),
      crew: [],
      phase: 'planning',
      crossing: null,
      failures: null,
      win: null,
      hint: null,
      undos: s.undos + 1,
      epoch: s.epoch + 1,
    });
  },

  restart() {
    const s = get();
    if (!s.level) return;
    audio.play('tap');
    get().start(s.level.id);
  },

  askHint() {
    const s = get();
    if (!s.level || s.phase !== 'planning') return;
    const h = solverHint(s.level, currentState(s));
    if (!h) return s.say('No way across from here. Try Undo.');
    audio.play('hint');
    set({ hint: h, hintsUsed: s.hintsUsed + 1, crew: s.crew.filter((c) => h.passengers.includes(c)) });
  },

  coachHint() {
    const s = get();
    if (!s.level || s.phase !== 'planning' || s.hint) return;
    const h = solverHint(s.level, currentState(s));
    if (h) set({ hint: h });
  },

  setPaused(paused) {
    set({ paused });
  },
}));

/** Derived data the HUD and scene both need. */
export function useBoatInfo() {
  const level = useSession((s) => s.level);
  const crew = useSession((s) => s.crew);
  const history = useSession((s) => s.history);
  if (!level || history.length === 0) return null;
  const state = currentState({ history });
  const boat = level.boats[0]!;
  const load = boatLoad(level, boat.id, crew);
  const from = state.boats[boat.id]!.location;
  const to = (level.locations ?? ['left', 'right']).find((l) => l !== from)!;
  const preview = crew.length ? previewMove(level, state, { boatId: boat.id, passengers: crew, from, to }) : null;
  return { state, boat, load, from, to, preview };
}
