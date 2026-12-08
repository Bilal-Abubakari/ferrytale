/**
 * One play session of one level. The engine decides instantly; this store
 * turns each decision into a short choreography the 3D scene follows:
 *   planning → crossing → arriving → (reacting → failed) | won | planning
 * It also owns the active boat and destination, the difficulty mode, the
 * level clock (which pauses with the pause menu) and Time Attack runs.
 */
import {
  applyMove,
  boatLoad,
  createInitialState,
  destinations,
  hint as solverHint,
  previewMove,
  parTimeFor as engineParTime,
  scoreRun,
  starThresholds,
  type Failure,
  type GameState,
  type LevelDef,
  type Move,
  type ScoreBreakdown,
} from '@ferrytale/engine';
import { getLevel, solutions, type LevelJson } from '@ferrytale/levels';
import { create } from 'zustand';
import { audio } from '../audio/audio';
import { gameConfig } from '../game.config';
import { haptic } from '../lib/haptics';
import { configureLayout, dockFor, isBank, pathLength, planPath } from '../scene/layout';
import { checkAchievements } from '../meta/achievements';
import { submitDaily, submitScore, track, type DailyResponse } from '../meta/cloud';
import { useRemoteConfig } from '../meta/remoteConfig';
import { useProgress, type Mode } from './progress';
import { failureText, placeText, t } from '../i18n/i18n';
import { invalidText } from '../ui/failures';
import { achievementTitle } from '../meta/achievements';
import { useSettings } from './settings';

export type { Mode } from './progress';
export type Level = LevelJson & LevelDef;
export type Phase = 'planning' | 'crossing' | 'arriving' | 'reacting' | 'failed' | 'won';

export interface Crossing {
  boatId: string;
  from: string;
  /** Where the player rowed to. */
  aim: string;
  /** Where the boat actually ends up (a current may sweep it elsewhere). */
  to: string;
  crew: string[];
  sinks: boolean;
  drifted: boolean;
  startedAt: number;
  duration: number;
  path: [number, number][];
}

export interface WinInfo {
  stars: 1 | 2 | 3;
  score: ScoreBreakdown;
  moves: number;
  par: number;
  improved: boolean;
  mode: Mode;
  timeSec: number;
  /** Set for the Daily Puzzle: the share grid and (once the server answers) the streak. */
  daily?: { day: string; number: number; grid: string; failures: number; server?: DailyResponse | null };
}

/** The Daily Puzzle in progress: failed attempts so far, for the share grid. */
export interface DailyRun {
  day: string;
  number: number;
  attempts: string[];
  failures: number;
  /** Total time across attempts, ms. */
  usedMs: number;
  hints: number;
}

export interface Toast {
  id: number;
  text: string;
}

export interface Run {
  ids: string[];
  index: number;
  limitSec: number;
  /** Seconds used by levels already finished. */
  usedSec: number;
  scores: number[];
  over: null | 'done' | 'timeout';
}

interface SessionState {
  level: Level | null;
  history: GameState[];
  /** Dock orientation per boat, parallel to history (islands have several sides). */
  docks: Record<string, string | null>[];
  crew: string[];
  activeBoat: string;
  /** Chosen destination for the active boat; null = the default. */
  dest: string | null;
  phase: Phase;
  crossing: Crossing | null;
  failures: Failure[] | null;
  hint: Move | null;
  hintsUsed: number;
  undos: number;
  win: WinInfo | null;
  toast: Toast | null;
  paused: boolean;
  mode: Mode;
  clock: { startedAt: number; pausedAt: number | null; pausedTotal: number };
  parTimeSec: number;
  /** Expert countdown in seconds (null = no hard limit). */
  limitSec: number | null;
  run: Run | null;
  daily: DailyRun | null;
  /** Moves made so far, parallel to history (for server-side score validation). */
  moveLog: Move[];
  /** Achievements unlocked during this level, shown on the win card. */
  unlocked: string[];
  /** Bumps on every restart/undo so the scene can snap instead of animate when needed. */
  epoch: number;

  start(level: string | Level, opts?: { mode?: Mode; run?: Run | null; daily?: DailyRun | null }): void;
  startRun(ids: string[]): void;
  exit(): void;
  toggle(entityId: string): void;
  board(entityId: string): void;
  unboard(entityId: string): void;
  selectBoat(boatId: string): void;
  setDest(loc: string): void;
  row(): void;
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
let ticker: number | null = null;
let toastId = 0;

export const currentState = (s: Pick<SessionState, 'history'>) => s.history[s.history.length - 1]!;
export const currentDocks = (s: Pick<SessionState, 'docks'>) => s.docks[s.docks.length - 1] ?? {};

/** Seconds on the level clock (stops while paused). */
export function elapsedSec(s: Pick<SessionState, 'clock'>, now = performance.now()): number {
  const c = s.clock;
  const paused = c.pausedAt !== null ? now - c.pausedAt : 0;
  return Math.max(0, (now - c.startedAt - c.pausedTotal - paused) / 1000);
}

/** Seconds left on the hard clock (Expert or Time Attack), else null. */
export function remainingSec(s: Pick<SessionState, 'clock' | 'limitSec' | 'run'>, now = performance.now()): number | null {
  const e = elapsedSec(s, now);
  if (s.run) return s.run.limitSec - s.run.usedSec - e;
  if (s.limitSec !== null) return s.limitSec - e;
  return null;
}

export const placeName = (level: Level, loc: string): string =>
  (level.places?.[loc]?.name ? placeText(level.id, loc, level.places[loc]!.name!) : undefined) ?? (loc === 'left' ? t('place.near') : loc === 'right' ? t('place.far') : loc);

/** Reachable destinations for a boat, best guess first (forward, then islands, then back). */
export function boatDestinations(level: Level, state: GameState, boatId: string): string[] {
  const from = state.boats[boatId]!.location;
  const rank = (l: string) => (l === 'right' ? 0 : !isBank(l) ? 1 : 2);
  return destinations(level, state, boatId)
    .filter((l) => l !== from)
    .sort((a, b) => rank(a) - rank(b));
}

export function parTimeFor(level: Level): number {
  return engineParTime(level, parOf(level));
}

/** Par for a bundled level or a generated one (daily puzzles carry their own). */
export const parOf = (level: Level): number => solutions[level.id]?.par ?? (level as { par?: number }).par ?? 1;

const blank = {
  history: [] as GameState[],
  docks: [] as Record<string, string | null>[],
  crew: [] as string[],
  dest: null as string | null,
  phase: 'planning' as Phase,
  crossing: null,
  failures: null,
  hint: null,
  hintsUsed: 0,
  undos: 0,
  win: null,
  toast: null,
  paused: false,
  moveLog: [] as Move[],
  unlocked: [] as string[],
};

const FAIL_EMOJI: Record<string, string> = { frog: '🐸', chase: '💨', munch: '😋', peck: '😋', bark: '🐶', swoop: '🦅', sulk: '😤', sink: '🌊', lanternOut: '🕯️', timeout: '⏰', scold: '😠', restart: '🔄' };

/** One spoiler-free line of the share grid: one square per crossing, then how it ended. */
export function gridLine(moves: number, par: number, end: string): string {
  if (end === 'win') return '🟩'.repeat(Math.min(moves, par)) + '🟨'.repeat(Math.max(0, moves - par)) + '🏁';
  return '⬜'.repeat(moves) + (FAIL_EMOJI[end] ?? '💥');
}

/** Toast newly unlocked achievements and remember them for the win card. */
function announceAchievements(set: (p: Partial<SessionState>) => void, get: () => SessionState) {
  const fresh = checkAchievements();
  if (!fresh.length) return;
  set({ unlocked: [...get().unlocked, ...fresh.map((a) => a.id)] });
  fresh.forEach((a, i) => later(400 + i * 2800, () => get().say(`${a.icon} ${t('ach.toast', { title: achievementTitle(a.id) })}`)));
}

function initialDocks(level: Level, state: GameState): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const b of level.boats) {
    const loc = state.boats[b.id]!.location;
    out[b.id] = isBank(loc) ? null : (destinations(level, state, b.id).find((l) => l === 'left') ?? destinations(level, state, b.id)[0] ?? 'left');
  }
  return out;
}

export const useSession = create<SessionState>((set, get) => {
  /** Book-keeping when a level is lost: stats, analytics, the daily grid. */
  const recordFail = (effect: string) => {
    const s = get();
    if (!s.level) return;
    const world = String(s.level.world);
    useProgress.getState().bump((st) => ({
      fails: st.fails + 1,
      failsBy: { ...st.failsBy, [effect]: (st.failsBy[effect] ?? 0) + 1 },
      worldFails: solutions[s.level!.id] ? { ...st.worldFails, [world]: (st.worldFails[world] ?? 0) + 1 } : st.worldFails,
    }));
    track('level_fail', s.level.id, { effect, moves: s.moveLog.length, mode: s.mode });
    if (s.daily) {
      set({
        daily: {
          ...s.daily,
          failures: s.daily.failures + 1,
          attempts: [...s.daily.attempts, gridLine(s.moveLog.length, parOf(s.level), effect)],
          usedMs: s.daily.usedMs + elapsedSec(s) * 1000,
          hints: s.daily.hints + s.hintsUsed,
        },
      });
    }
    announceAchievements(set, get);
  };

  const stopTicker = () => {
    if (ticker !== null) clearInterval(ticker);
    ticker = null;
  };
  let lastBeat = -1;
  const tick = () => {
    const s = get();
    if (!s.level || s.paused || s.win || s.phase === 'failed' || s.run?.over) return;
    const left = remainingSec(s);
    if (left === null) return;
    const whole = Math.ceil(left);
    if (left <= 10 && left > 0 && whole !== lastBeat) {
      lastBeat = whole;
      audio.play('heartbeat');
      audio.setPercussion(true);
    }
    if (left <= 0 && (s.phase === 'planning' || s.phase === 'arriving')) {
      clearTimers();
      audio.setPercussion(false);
      audio.play('timeout');
      haptic('fail');
      if (s.run) {
        set({ run: { ...s.run, over: 'timeout', usedSec: s.run.limitSec }, phase: 'failed', failures: null, crew: [] });
        track('run_end', s.level.id, { result: 'timeout', index: s.run.index });
        return;
      }
      recordFail('timeout');
      set({
        phase: 'failed',
        crew: [],
        failures: [{ code: 'timeBudget', location: 'boat', involved: [], effect: 'timeout', message: "Time's up! Expert mode is all about speed. Try again?" }],
      });
    }
  };

  return {
    level: null,
    ...blank,
    activeBoat: 'boat',
    mode: 'chill' as Mode,
    clock: { startedAt: 0, pausedAt: null, pausedTotal: 0 },
    parTimeSec: 60,
    limitSec: null,
    run: null,
    daily: null,
    epoch: 0,

    start(levelOrId, opts = {}) {
      const level = (typeof levelOrId === 'string' ? getLevel(levelOrId) : levelOrId) as Level | undefined;
      if (!level) return;
      const daily = opts.daily !== undefined ? opts.daily : null;
      clearTimers();
      stopTicker();
      lastBeat = -1;
      configureLayout(level);
      const state = createInitialState(level);
      const run = opts.run !== undefined ? opts.run : null;
      const mode: Mode = run ? 'classic' : (opts.mode ?? get().mode ?? 'chill');
      const parTimeSec = parTimeFor(level);
      const limitSec = mode === 'expert' ? Math.round(parTimeSec * (level.timer?.expertMultiplier ?? gameConfig.expertMultiplier)) : null;
      audio.setPercussion(false);
      audio.setWorld(level.world);
      set({
        ...blank,
        level,
        history: [state],
        docks: [initialDocks(level, state)],
        activeBoat: level.boats[0]!.id,
        mode,
        run,
        daily,
        parTimeSec,
        limitSec,
        clock: { startedAt: performance.now(), pausedAt: null, pausedTotal: 0 },
        epoch: get().epoch + 1,
      });
      if (limitSec !== null || run) ticker = window.setInterval(tick, 200);
      track('level_start', level.id, { mode, run: !!run, daily: !!daily });
    },

    startRun(ids) {
      const limitSec = Math.round(ids.reduce((n, id) => n + parTimeFor(getLevel(id) as Level), 0) * gameConfig.timeAttack.clockMultiplier);
      get().start(ids[0]!, { run: { ids, index: 0, limitSec, usedSec: 0, scores: [], over: null } });
    },

    exit() {
      const s = get();
      if (s.level && !s.win && s.phase !== 'won') track('quit_point', s.level.id, { moves: s.moveLog.length, phase: s.phase, sec: Math.round(elapsedSec(s)) });
      clearTimers();
      stopTicker();
      audio.setPercussion(false);
      set({ level: null, ...blank, run: null, daily: null });
    },

    say(text) {
      const id = ++toastId;
      set({ toast: { id, text } });
      later(2600, () => get().toast?.id === id && set({ toast: null }));
    },

    toggle(entityId) {
      if (get().crew.includes(entityId)) get().unboard(entityId);
      else get().board(entityId);
    },

    board(entityId) {
      const s = get();
      if (!s.level || s.phase !== 'planning' || s.paused) return;
      const state = currentState(s);
      let boatId = s.activeBoat;
      const at = state.positions[entityId];
      if (s.crew.includes(entityId)) return;
      if (state.boats[boatId]!.location !== at) {
        const other = s.level.boats.find((b) => state.boats[b.id]!.location === at);
        if (!other || s.crew.length > 0) {
          audio.play('deny');
          return s.say(other ? t('say.finishLoading') : t('say.noBoatAt', { place: placeName(s.level, at!) }));
        }
        boatId = other.id;
      }
      const boat = s.level.boats.find((b) => b.id === boatId)!;
      if (s.crew.length >= boat.seats) {
        audio.play('deny');
        return s.say(t('say.seats', { n: boat.seats }));
      }
      audio.play('board');
      haptic('board');
      set({ crew: [...s.crew, entityId], activeBoat: boatId, dest: boatId === s.activeBoat ? s.dest : null });
    },

    unboard(entityId) {
      const s = get();
      if (s.phase !== 'planning' || s.paused || !s.crew.includes(entityId)) return;
      audio.play('unboard');
      haptic('tap');
      set({ crew: s.crew.filter((c) => c !== entityId) });
    },

    selectBoat(boatId) {
      const s = get();
      if (!s.level || s.phase !== 'planning' || s.activeBoat === boatId) return;
      if (s.crew.length) audio.play('unboard');
      audio.play('tap');
      set({ activeBoat: boatId, crew: [], dest: null });
    },

    setDest(loc) {
      const s = get();
      if (!s.level || s.phase !== 'planning') return;
      audio.play('tap');
      set({ dest: loc });
    },

    row() {
      const s = get();
      const level = s.level;
      if (!level || s.phase !== 'planning' || s.paused) return;
      const state = currentState(s);
      const boatId = s.activeBoat;
      const from = state.boats[boatId]!.location;
      const dests = boatDestinations(level, state, boatId);
      const aim = s.dest && dests.includes(s.dest) ? s.dest : dests[0];
      if (!aim) {
        audio.play('deny');
        return s.say(t('say.nowhere'));
      }
      const move: Move = { boatId, passengers: s.crew, from, to: aim };
      const out = applyMove(level, state, move);
      if (out.kind === 'invalid') {
        audio.play('deny');
        return s.say(invalidText(out.reason));
      }
      const reduced = useSettings.getState().reducedMotion;
      const docksNow = currentDocks(s);
      const start = dockFor(from, docksNow[boatId] ?? null, boatId);
      const end = dockFor(out.arrivedAt, from, boatId);
      let via: [number, number] | undefined;
      if (out.drifted) {
        const aimDock = dockFor(aim, from, boatId);
        via = [(start.x + aimDock.x) / 2 + (end.x - aimDock.x) * 0.25, (start.z + aimDock.z) / 2 + (end.z - aimDock.z) * 0.25];
      }
      const path = planPath([start.x, start.z], [end.x, end.z], via);
      const lengthK = Math.min(2.2, Math.max(0.8, pathLength(path) / 4.1));
      const duration = (reduced ? gameConfig.timing.crossingReduced : gameConfig.timing.crossing) * lengthK;
      const sinks = out.kind === 'failed' && out.failures.some((f) => f.code === 'overweight');
      audio.play('oar');
      audio.setPercussion(true);
      haptic('launch');
      set({
        phase: 'crossing',
        crossing: { boatId, from, aim, to: out.arrivedAt, crew: s.crew, sinks, drifted: out.drifted, startedAt: performance.now(), duration, path },
        history: [...s.history, out.state],
        moveLog: [...s.moveLog, move],
        docks: [...s.docks, { ...docksNow, [boatId]: from }],
        crew: [],
        dest: null,
        hint: null,
      });
      const strokes = Math.floor(duration / 520);
      for (let i = 1; i < strokes; i++) later(i * 520, () => audio.play('oar'));
      if (out.drifted) {
        later(duration * 0.45, () => {
          audio.play('swoop');
          const msg = level.constraints.find((c) => c.type === 'current')?.message;
          get().say(msg ? failureText(level.id, level.constraints.findIndex((c) => c.type === 'current'), msg) : t('say.current', { place: placeName(level, out.arrivedAt) }));
        });
      }

      if (sinks) {
        later(duration * 0.55, () => {
          audio.play('sink');
          audio.setPercussion(false);
        });
        later(duration * 0.55 + 2100, () => {
          audio.play('fail');
          haptic('fail');
          recordFail('sink');
          set({ phase: 'failed', failures: out.kind === 'failed' ? out.failures : null });
        });
        return;
      }

      later(duration, () => {
        audio.play('lap');
        if (remainingSec(get()) === null || (remainingSec(get()) ?? 99) > 10) audio.setPercussion(false);
        set({ phase: 'arriving' });
      });
      later(duration + gameConfig.timing.disembark, () => {
        if (out.kind === 'failed') {
          const effect = out.failures[0]!.effect;
          const sfx = ({ chase: 'chase', munch: 'munch', peck: 'peck', bark: 'bark', swoop: 'swoop', frog: 'frog', scold: 'scold', sulk: 'sulk', lanternOut: 'lanternOut' } as const)[
            effect as 'chase'
          ];
          audio.play(sfx ?? 'chase');
          haptic('fail');
          set({ phase: 'reacting', failures: out.failures });
          later(reduced ? 600 : gameConfig.timing.failReaction, () => {
            audio.play('fail');
            recordFail(effect);
            set({ phase: 'failed' });
          });
          return;
        }
        if (out.won) return finishWin(out.state);
        set({ phase: 'planning' });
      });

      function finishWin(final: GameState) {
        const now = get();
        const par = parOf(level!);
        const timeSec = elapsedSec(now);
        const run = { moves: final.moves };
        const { stars, score } = scoreRun(level!, par, {
          moves: final.moves,
          hintsUsed: now.hintsUsed,
          undos: now.undos,
          timeSec,
          mode: now.mode,
          timeAttack: !!now.run,
        }, gameConfig.score);
        const progress = useProgress.getState();
        const timeMs = Math.round(timeSec * 1000);
        const bundled = !!solutions[level!.id];
        const { improved } = bundled ? progress.record(level!.id, { stars, bestMoves: run.moves, bestScore: score.total, bestTimeMs: timeMs }, now.mode) : { improved: false };
        const clean = now.hintsUsed === 0 && now.undos === 0;
        const world = String(level!.world);
        progress.bump((st) => ({
          wins: st.wins + 1,
          perfect: st.perfect + (run.moves === par ? 1 : 0),
          flawless: st.flawless + (clean && !now.daily?.failures ? 1 : 0),
          noHintWins: st.noHintWins + (now.hintsUsed === 0 ? 1 : 0),
          expertWins: st.expertWins + (now.mode === 'expert' ? 1 : 0),
          fastestWinMs: st.fastestWinMs ? Math.min(st.fastestWinMs, timeMs) : timeMs,
          dailyWins: st.dailyWins + (now.daily ? 1 : 0),
          cleanWorlds: bundled && !st.worldFails[world] ? { ...st.cleanWorlds, [world]: true } : st.cleanWorlds,
        }));
        track(now.daily ? 'daily_win' : 'level_win', level!.id, { moves: run.moves, par, sec: Math.round(timeSec), hints: now.hintsUsed, undos: now.undos, mode: now.mode, stars });
        if (bundled) submitScore({ levelId: level!.id, mode: now.mode, moves: now.moveLog, timeMs, hints: now.hintsUsed, undos: now.undos });
        let daily: WinInfo['daily'];
        if (now.daily) {
          const d = now.daily;
          const lines = [...d.attempts, gridLine(run.moves, par, 'win')];
          const grid = lines.join('\n');
          daily = { day: d.day, number: d.number, grid, failures: d.failures };
          const totalMs = Math.round(d.usedMs + timeMs);
          progress.recordDaily(d.day, { moves: run.moves, par, timeMs: totalMs, hints: d.hints + now.hintsUsed, failures: d.failures, grid });
          const local = progress.streak;
          if (local.lastDay !== d.day) {
            const gap = local.lastDay ? Math.round((Date.parse(d.day) - Date.parse(local.lastDay)) / 86_400_000) : 99;
            const current = gap === 1 ? local.current + 1 : 1;
            progress.setStreak({ current, best: Math.max(local.best, current), lastDay: d.day });
          }
          submitDaily({ day: d.day, moves: now.moveLog, timeMs: totalMs, hints: d.hints + now.hintsUsed, failures: d.failures, grid })
            .then((server) => {
              const w = get().win;
              if (w?.daily && server) set({ win: { ...w, daily: { ...w.daily, server } } });
              announceAchievements(set, get);
            })
            .catch((e) => get().say(String(e.message ?? e)));
        }
        announceAchievements(set, get);
        audio.play('win');
        haptic('win');
        set({ phase: 'won' });
        if (now.run) {
          const r = now.run;
          const scores = [...r.scores, score.total];
          const usedSec = r.usedSec + timeSec;
          const nextIndex = r.index + 1;
          if (nextIndex >= r.ids.length) {
            stopTicker();
            const bonus = Math.max(0, Math.round((r.limitSec - usedSec) * gameConfig.timeAttack.pointsPerSecondLeft));
            useProgress.getState().recordRun(scores.reduce((a, b) => a + b, 0) + bonus);
            useProgress.getState().bump((st) => ({ runsFinished: st.runsFinished + 1 }));
            track('run_end', level!.id, { result: 'done', score: scores.reduce((a, b) => a + b, 0) + bonus });
            announceAchievements(set, get);
            set({ run: { ...r, scores, usedSec, over: 'done' } });
            return;
          }
          get().say(t('say.runProgress', { n: nextIndex, total: r.ids.length }));
          later(gameConfig.timing.winCelebration, () => get().start(r.ids[nextIndex]!, { run: { ...r, index: nextIndex, scores, usedSec } }));
          return;
        }
        stopTicker();
        later(gameConfig.timing.winCelebration, () => set({ win: { stars, score, moves: run.moves, par, improved, mode: now.mode, timeSec, ...(daily ? { daily: { ...daily, server: get().win?.daily?.server } } : {}) } }));
      }
    },

    undo() {
      const s = get();
      if (s.history.length <= 1 || s.phase === 'crossing' || s.phase === 'arriving') return;
      if (s.mode === 'expert' || s.run) return; // Expert and Time Attack: no undo (retry only)
      clearTimers();
      if (s.limitSec !== null && !ticker) ticker = window.setInterval(tick, 200);
      audio.setPercussion(false);
      audio.play('unboard');
      set({
        history: s.history.slice(0, -1),
        moveLog: s.moveLog.slice(0, -1),
        docks: s.docks.slice(0, -1),
        crew: [],
        dest: null,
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
      if (s.run) {
        // a retry inside a run keeps the run clock going
        const used = s.run.usedSec + elapsedSec(s);
        return get().start(s.level.id, { run: { ...s.run, usedSec: used } });
      }
      if (s.daily) {
        // a fresh attempt at the daily: a quit mid-way counts like a failure on the grid
        const d = s.phase === 'failed' ? s.daily : { ...s.daily, attempts: [...s.daily.attempts, gridLine(s.moveLog.length, parOf(s.level), 'restart')], usedMs: s.daily.usedMs + elapsedSec(s) * 1000, hints: s.daily.hints + s.hintsUsed };
        return get().start(s.level, { mode: s.mode, daily: s.moveLog.length ? d : s.daily });
      }
      get().start(s.level, { mode: s.mode });
    },

    askHint() {
      const s = get();
      if (!s.level || s.phase !== 'planning') return;
      const h = solverHint(s.level, currentState(s));
      if (!h) return s.say(t('say.noWay'));
      if (!useProgress.getState().spendHint(useRemoteConfig.getState().hints_per_day)) {
        audio.play('deny');
        return s.say(t('say.noHints'));
      }
      useProgress.getState().bump((st) => ({ hintsUsed: st.hintsUsed + 1 }));
      track('hint_used', s.level.id, { moves: s.moveLog.length });
      audio.play('hint');
      set({
        hint: h,
        hintsUsed: s.hintsUsed + 1,
        activeBoat: h.boatId,
        dest: h.to,
        crew: h.boatId === s.activeBoat ? s.crew.filter((c) => h.passengers.includes(c)) : [],
      });
    },

    coachHint() {
      const s = get();
      if (!s.level || s.phase !== 'planning' || s.hint) return;
      const h = solverHint(s.level, currentState(s));
      if (h) set({ hint: h, ...(s.crew.length === 0 ? { activeBoat: h.boatId, dest: h.to } : {}) });
    },

    setPaused(paused) {
      const s = get();
      if (paused === s.paused) return;
      const now = performance.now();
      const c = s.clock;
      const clock = paused
        ? { ...c, pausedAt: now }
        : { ...c, pausedAt: null, pausedTotal: c.pausedTotal + (c.pausedAt !== null ? now - c.pausedAt : 0) };
      set({ paused, clock });
    },
  };
});

/** Derived data the HUD and scene both need, for the boat being loaded. */
export function useBoatInfo() {
  const level = useSession((s) => s.level);
  const crew = useSession((s) => s.crew);
  const history = useSession((s) => s.history);
  const activeBoat = useSession((s) => s.activeBoat);
  const dest = useSession((s) => s.dest);
  if (!level || history.length === 0) return null;
  const state = currentState({ history });
  const boat = level.boats.find((b) => b.id === activeBoat) ?? level.boats[0]!;
  const load = boatLoad(level, boat.id, crew);
  const from = state.boats[boat.id]!.location;
  const dests = boatDestinations(level, state, boat.id);
  const to = dest && dests.includes(dest) ? dest : dests[0] ?? from;
  const preview = crew.length && dests.length ? previewMove(level, state, { boatId: boat.id, passengers: crew, from, to }) : null;
  return { state, boat, load, from, to, dests, preview };
}
