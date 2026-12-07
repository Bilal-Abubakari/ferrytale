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
}

interface Progress {
  levels: Record<string, LevelRecord>;
  seenRuleCards: string[];
  bestRun: number;
  record(levelId: string, r: Omit<LevelRecord, 'modes'>, mode?: Mode): { improved: boolean };
  recordRun(score: number): { improved: boolean };
  markRuleCard(id: string): void;
  reset(): void;
}

export const useProgress = create<Progress>()(
  persist(
    (set, get) => ({
      levels: {},
      seenRuleCards: [],
      bestRun: 0,
      record(levelId, r, mode = 'chill') {
        const prev = get().levels[levelId];
        const modes = { ...(prev?.modes ?? {}) };
        modes[mode] = Math.max(modes[mode] ?? 0, r.stars) as 1 | 2 | 3;
        const next: LevelRecord = prev
          ? {
              stars: Math.max(prev.stars, r.stars) as 1 | 2 | 3,
              bestMoves: Math.min(prev.bestMoves, r.bestMoves),
              bestScore: Math.max(prev.bestScore, r.bestScore),
              modes,
            }
          : { ...r, modes };
        set({ levels: { ...get().levels, [levelId]: next } });
        return { improved: !prev || r.stars > prev.stars || r.bestScore > prev.bestScore };
      },
      recordRun(score) {
        const improved = score > get().bestRun;
        if (improved) set({ bestRun: score });
        return { improved };
      },
      markRuleCard(id) {
        if (!get().seenRuleCards.includes(id)) set({ seenRuleCards: [...get().seenRuleCards, id] });
      },
      reset: () => set({ levels: {}, seenRuleCards: [], bestRun: 0 }),
    }),
    {
      name: 'ferrytale.progress',
      version: 2,
      // v1 records have no per-mode stars: count them as Chill clears.
      migrate: (old, version) => {
        const s = old as { levels?: Record<string, LevelRecord>; seenRuleCards?: string[]; bestRun?: number };
        if (version < 2 && s.levels) for (const r of Object.values(s.levels)) r.modes ??= { chill: r.stars };
        return { levels: s.levels ?? {}, seenRuleCards: s.seenRuleCards ?? [], bestRun: s.bestRun ?? 0 } as Progress;
      },
    },
  ),
);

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
