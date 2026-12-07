import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface LevelRecord {
  stars: 1 | 2 | 3;
  bestMoves: number;
  bestScore: number;
}

interface Progress {
  levels: Record<string, LevelRecord>;
  seenRuleCards: string[];
  record(levelId: string, r: LevelRecord): { improved: boolean };
  markRuleCard(id: string): void;
  reset(): void;
}

export const useProgress = create<Progress>()(
  persist(
    (set, get) => ({
      levels: {},
      seenRuleCards: [],
      record(levelId, r) {
        const prev = get().levels[levelId];
        const next: LevelRecord = prev
          ? {
              stars: Math.max(prev.stars, r.stars) as 1 | 2 | 3,
              bestMoves: Math.min(prev.bestMoves, r.bestMoves),
              bestScore: Math.max(prev.bestScore, r.bestScore),
            }
          : r;
        set({ levels: { ...get().levels, [levelId]: next } });
        return { improved: !prev || r.stars > prev.stars || r.bestScore > prev.bestScore };
      },
      markRuleCard(id) {
        if (!get().seenRuleCards.includes(id)) set({ seenRuleCards: [...get().seenRuleCards, id] });
      },
      reset: () => set({ levels: {}, seenRuleCards: [] }),
    }),
    { name: 'ferrytale.progress', version: 1 },
  ),
);

/** A level is unlocked if it's the first, or the previous level in its world has been solved. */
export function isUnlocked(levels: Record<string, LevelRecord>, ordered: { id: string }[], id: string): boolean {
  const i = ordered.findIndex((l) => l.id === id);
  return i <= 0 || levels[ordered[i - 1]!.id] !== undefined;
}
