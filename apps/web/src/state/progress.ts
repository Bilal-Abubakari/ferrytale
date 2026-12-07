import { utcDay } from '@ferrytale/engine';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Mode = 'chill' | 'classic' | 'expert';
export const MODES: Mode[] = ['chill', 'classic', 'expert'];

export interface LevelRecord {
  stars: 1 | 2 | 3;
  bestMoves: number;
  bestScore: number;
  /** Best stars per difficulty mode. */
  modes?: Partial<Record<Mode, 1 | 2 | 3>>;
  /** Fastest win in ms (any mode). */
  bestTimeMs?: number;
}

export interface DailyRecord {
  moves: number;
  par: number;
  timeMs: number;
  hints: number;
  failures: number;
  /** Spoiler-free emoji grid, one line per attempt. */
  grid: string;
}

/** Lifetime counters that drive achievements. */
export interface Stats {
  wins: number;
  fails: number;
  /** Failures by effect: frog, chase, sink, sulk… */
  failsBy: Record<string, number>;
  hintsUsed: number;
  undos: number;
  /** Wins at exactly par. */
  perfect: number;
  /** Wins without a hint. */
  noHintWins: number;
  /** Wins with no hint, no undo and no failure since the level started. */
  flawless: number;
  expertWins: number;
  fastestWinMs: number;
  /** Worlds finished without a single failure (world number → true). */
  cleanWorlds: Record<string, boolean>;
  /** Failures per world, to judge cleanWorlds. */
  worldFails: Record<string, number>;
  dailyWins: number;
  runsFinished: number;
  sharedResults: number;
  friendsAdded: number;
}

const blankStats = (): Stats => ({
  wins: 0,
  fails: 0,
  failsBy: {},
  hintsUsed: 0,
  undos: 0,
  perfect: 0,
  noHintWins: 0,
  flawless: 0,
  expertWins: 0,
  fastestWinMs: 0,
  cleanWorlds: {},
  worldFails: {},
  dailyWins: 0,
  runsFinished: 0,
  sharedResults: 0,
  friendsAdded: 0,
});

export interface Equipped {
  boat: string;
  flag: string;
  hat: string;
}

interface ProgressData {
  levels: Record<string, LevelRecord>;
  seenRuleCards: string[];
  bestRun: number;
  stats: Stats;
  /** Achievement id → unlock time (ms). */
  achievements: Record<string, number>;
  daily: Record<string, DailyRecord>;
  /** Local mirror of the server streak, for offline display. */
  streak: { current: number; best: number; lastDay: string | null; freezes: number };
  /** Free hints left today (refilled at 00:00 UTC). */
  hints: { left: number; day: string };
  equipped: Equipped;
  /** Bumps on every local change, so cloud sync knows what to push. */
  rev: number;
}

interface Progress extends ProgressData {
  record(levelId: string, r: Omit<LevelRecord, 'modes'>, mode?: Mode): { improved: boolean };
  recordRun(score: number): { improved: boolean };
  recordDaily(day: string, r: DailyRecord): void;
  markRuleCard(id: string): void;
  bump(patch: (s: Stats) => Partial<Stats>): void;
  unlock(id: string): boolean;
  /** Spends a free hint; false when none are left today. */
  spendHint(perDay: number): boolean;
  hintsLeft(perDay: number): number;
  equip(slot: keyof Equipped, id: string): void;
  setStreak(s: Partial<ProgressData['streak']>): void;
  /** Replace with a merged cloud copy. */
  hydrate(data: Partial<ProgressData>): void;
  reset(): void;
}

const initial = (): ProgressData => ({
  levels: {},
  seenRuleCards: [],
  bestRun: 0,
  stats: blankStats(),
  achievements: {},
  daily: {},
  streak: { current: 0, best: 0, lastDay: null, freezes: 1 },
  hints: { left: 3, day: '' },
  equipped: { boat: 'classic', flag: 'none', hat: 'none' },
  rev: 0,
});

export const useProgress = create<Progress>()(
  persist(
    (set, get) => ({
      ...initial(),
      record(levelId, r, mode = 'chill') {
        const prev = get().levels[levelId];
        const modes = { ...(prev?.modes ?? {}) };
        modes[mode] = Math.max(modes[mode] ?? 0, r.stars) as 1 | 2 | 3;
        const bestTimeMs = r.bestTimeMs !== undefined ? Math.min(prev?.bestTimeMs ?? Infinity, r.bestTimeMs) : prev?.bestTimeMs;
        const next: LevelRecord = prev
          ? {
              stars: Math.max(prev.stars, r.stars) as 1 | 2 | 3,
              bestMoves: Math.min(prev.bestMoves, r.bestMoves),
              bestScore: Math.max(prev.bestScore, r.bestScore),
              modes,
              ...(bestTimeMs !== undefined ? { bestTimeMs } : {}),
            }
          : { ...r, modes };
        set({ levels: { ...get().levels, [levelId]: next }, rev: get().rev + 1 });
        return { improved: !prev || r.stars > prev.stars || r.bestScore > prev.bestScore };
      },
      recordRun(score) {
        const improved = score > get().bestRun;
        set({ bestRun: Math.max(get().bestRun, score), rev: get().rev + 1 });
        return { improved };
      },
      recordDaily(day, r) {
        if (get().daily[day]) return; // the first result of the day is the one that counts
        set({ daily: { ...get().daily, [day]: r }, rev: get().rev + 1 });
      },
      markRuleCard(id) {
        if (!get().seenRuleCards.includes(id)) set({ seenRuleCards: [...get().seenRuleCards, id], rev: get().rev + 1 });
      },
      bump(patch) {
        const s = get().stats;
        set({ stats: { ...s, ...patch(s) }, rev: get().rev + 1 });
      },
      unlock(id) {
        if (get().achievements[id]) return false;
        set({ achievements: { ...get().achievements, [id]: Date.now() }, rev: get().rev + 1 });
        return true;
      },
      hintsLeft(perDay) {
        const h = get().hints;
        return h.day === utcDay() ? h.left : perDay;
      },
      spendHint(perDay) {
        const left = get().hintsLeft(perDay);
        if (left <= 0) return false;
        set({ hints: { left: left - 1, day: utcDay() }, rev: get().rev + 1 });
        return true;
      },
      equip(slot, id) {
        set({ equipped: { ...get().equipped, [slot]: id }, rev: get().rev + 1 });
      },
      setStreak(s) {
        set({ streak: { ...get().streak, ...s } });
      },
      hydrate(data) {
        set({ ...data, stats: { ...blankStats(), ...(data.stats ?? get().stats) } });
      },
      reset: () => set(initial()),
    }),
    {
      name: 'ferrytale.progress',
      version: 3,
      // v1 records have no per-mode stars: count them as Chill clears. v3 adds meta fields.
      migrate: (old, version) => {
        const s = old as Partial<ProgressData>;
        if (version < 2 && s.levels) for (const r of Object.values(s.levels)) r.modes ??= { chill: r.stars };
        return { ...initial(), ...s, stats: { ...blankStats(), ...(s.stats ?? {}) } } as Progress;
      },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<ProgressData>;
        return { ...current, ...p, stats: { ...blankStats(), ...(p.stats ?? {}) } } as Progress;
      },
    },
  ),
);

/** The persisted, syncable part of progress. */
export function progressData(): ProgressData {
  const s = useProgress.getState();
  return {
    levels: s.levels,
    seenRuleCards: s.seenRuleCards,
    bestRun: s.bestRun,
    stats: s.stats,
    achievements: s.achievements,
    daily: s.daily,
    streak: s.streak,
    hints: s.hints,
    equipped: s.equipped,
    rev: s.rev,
  };
}

const maxBy = <T>(a: T | undefined, b: T | undefined, score: (x: T) => number): T | undefined => (a === undefined ? b : b === undefined ? a : score(b) > score(a) ? b : a);

/**
 * Merge two saves (this device and the cloud) without ever losing progress:
 * best of each level and mode, union of rule cards, achievements and dailies,
 * the larger lifetime counters. `local` wins ties for preferences.
 */
export function mergeProgress(local: Partial<ProgressData>, cloud: Partial<ProgressData>): ProgressData {
  const base = initial();
  const levels: Record<string, LevelRecord> = { ...(cloud.levels ?? {}) };
  for (const [id, l] of Object.entries(local.levels ?? {})) {
    const c = levels[id];
    if (!c) {
      levels[id] = l;
      continue;
    }
    const modes: LevelRecord['modes'] = { ...(c.modes ?? {}) };
    for (const [m, st] of Object.entries(l.modes ?? {}) as [Mode, 1 | 2 | 3][]) modes[m] = Math.max(modes[m] ?? 0, st) as 1 | 2 | 3;
    const times = [l.bestTimeMs, c.bestTimeMs].filter((x): x is number => x !== undefined);
    levels[id] = {
      stars: Math.max(l.stars, c.stars) as 1 | 2 | 3,
      bestMoves: Math.min(l.bestMoves, c.bestMoves),
      bestScore: Math.max(l.bestScore, c.bestScore),
      modes,
      ...(times.length ? { bestTimeMs: Math.min(...times) } : {}),
    };
  }
  const ls = { ...blankStats(), ...(local.stats ?? {}) };
  const cs = { ...blankStats(), ...(cloud.stats ?? {}) };
  const stats: Stats = { ...ls };
  for (const k of Object.keys(ls) as (keyof Stats)[]) {
    const a = ls[k];
    const b = cs[k];
    if (typeof a === 'number' && typeof b === 'number') (stats as unknown as Record<string, number>)[k] = k === 'fastestWinMs' ? Math.min(a || b, b || a) : Math.max(a, b);
    else if (typeof a === 'object' && typeof b === 'object') {
      const out: Record<string, number | boolean> = { ...(b as Record<string, number | boolean>) };
      for (const [kk, v] of Object.entries(a as Record<string, number | boolean>)) {
        const w = out[kk];
        out[kk] = typeof v === 'number' && typeof w === 'number' ? Math.max(v, w) : (v as boolean) || (w as boolean) || v;
      }
      (stats as unknown as Record<string, unknown>)[k] = out;
    }
  }
  const achievements = { ...(cloud.achievements ?? {}) };
  for (const [id, at] of Object.entries(local.achievements ?? {})) achievements[id] = Math.min(achievements[id] ?? at, at);
  const daily = { ...(local.daily ?? {}), ...(cloud.daily ?? {}) };
  const hints = maxBy(local.hints, cloud.hints, (h) => (h.day === utcDay() ? 1000 - h.left : -1)) ?? base.hints;
  const streak = maxBy(local.streak, cloud.streak, (s) => (s.lastDay ? Date.parse(s.lastDay) : 0) + s.current) ?? base.streak;
  return {
    levels,
    seenRuleCards: [...new Set([...(cloud.seenRuleCards ?? []), ...(local.seenRuleCards ?? [])])],
    bestRun: Math.max(local.bestRun ?? 0, cloud.bestRun ?? 0),
    stats,
    achievements,
    daily,
    streak,
    hints,
    equipped: local.equipped ?? cloud.equipped ?? base.equipped,
    rev: Math.max(local.rev ?? 0, cloud.rev ?? 0) + 1,
  };
}

/** A level is unlocked if it's the first, or the previous level in its world has been solved. */
export function isUnlocked(levels: Record<string, LevelRecord>, ordered: { id: string }[], id: string): boolean {
  const i = ordered.findIndex((l) => l.id === id);
  return i <= 0 || levels[ordered[i - 1]!.id] !== undefined;
}

/** World 1 is open; each later world opens once the previous world's boss is beaten. */
export function isWorldUnlocked(levels: Record<string, LevelRecord>, all: { id: string; world: number }[], world: number): boolean {
  if (world <= 1) return true;
  const prev = all.filter((l) => l.world === world - 1);
  const boss = prev[prev.length - 1];
  return !!boss && levels[boss.id] !== undefined;
}

/** Expert unlocks per world after every level there is cleared in Classic (or Expert). */
export function isExpertUnlocked(levels: Record<string, LevelRecord>, all: { id: string; world: number }[], world: number): boolean {
  const ws = all.filter((l) => l.world === world);
  return ws.length > 0 && ws.every((l) => levels[l.id]?.modes?.classic || levels[l.id]?.modes?.expert);
}

/** Total stars across all levels (the currency for cosmetics). */
export const totalStars = (levels: Record<string, LevelRecord>) => Object.values(levels).reduce((n, l) => n + l.stars, 0);
