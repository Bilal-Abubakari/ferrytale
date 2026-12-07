/**
 * Entry for supabase/functions/_shared/game.js: the exact engine, scoring and
 * level data the game ships, bundled for the Deno Edge Runtime so the server
 * re-simulates moves with the same rules as the client.
 * Rebuild with `pnpm build:functions` (CI fails if the bundle is stale).
 */
import { levels, solutions } from '@ferrytale/levels';
import type { LevelDef } from '@ferrytale/engine';

export { dailyPuzzle, dayDiff, replay, scoreRun, utcDay, type Move, type PlayMode } from '@ferrytale/engine';

/** A bundled level and its solver par, or undefined. */
export function levelFor(id: string): { level: LevelDef; par: number } | undefined {
  const level = levels.find((l) => l.id === id);
  const par = solutions[id]?.par;
  return level && par ? { level, par } : undefined;
}
