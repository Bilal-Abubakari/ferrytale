import { analyze, compileLevel, starThresholds, type DifficultyStats, type LevelDef, type Move } from '@ferrytale/engine';
import { LevelSchema, WorldsFileSchema, type LevelJson, type WorldJson } from './schema';
import type { RawLevelFile } from './load';

export interface LevelSolution {
  par: number;
  solution: Move[];
  stars: { three: number; two: number };
  stats: Omit<DifficultyStats, 'solution' | 'solvable' | 'optimalMoves'>;
}

export interface ValidationReport {
  errors: string[];
  warnings: string[];
  levels: LevelJson[];
  solutions: Record<string, LevelSolution>;
}

export const LEVELS_PER_WORLD = 10;
/** A level may be this much easier than the one before it before we warn. */
export const ORDERING_TOLERANCE = 0.85;

export function validateAll(files: RawLevelFile[], worldsRaw: unknown): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const levels: LevelJson[] = [];
  const solutions: Record<string, LevelSolution> = {};

  const worldsParsed = WorldsFileSchema.safeParse(worldsRaw);
  const worlds: WorldJson[] = worldsParsed.success ? worldsParsed.data : [];
  if (!worldsParsed.success) errors.push(`worlds.json: ${worldsParsed.error.message}`);

  const ids = new Set<string>();
  for (const f of files) {
    const parsed = LevelSchema.safeParse(f.data);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) errors.push(`${f.file}: ${issue.path.join('.') || '(root)'}: ${issue.message}`);
      continue;
    }
    const lvl = parsed.data;
    const folderWorld = Number(f.folder.slice(0, 2));
    const fileIndex = Number(f.file.slice(-7, -5));
    const expectedId = `w${lvl.world}-${String(lvl.index).padStart(2, '0')}`;
    if (lvl.world !== folderWorld) errors.push(`${lvl.id}: world ${lvl.world} doesn't match folder ${f.folder}`);
    if (lvl.index !== fileIndex) errors.push(`${lvl.id}: index ${lvl.index} doesn't match file name`);
    if (lvl.id !== expectedId) errors.push(`${lvl.id}: id should be ${expectedId}`);
    if (ids.has(lvl.id)) errors.push(`${lvl.id}: duplicate level id`);
    ids.add(lvl.id);
    const world = worlds.find((w) => w.world === lvl.world);
    if (worldsParsed.success && !world) errors.push(`${lvl.id}: world ${lvl.world} is not in worlds.json`);
    else if (world && !f.folder.endsWith(world.slug)) errors.push(`${lvl.id}: folder ${f.folder} should end with ${world.slug}`);

    try {
      compileLevel(lvl as LevelDef);
    } catch (e) {
      errors.push(`${lvl.id}: ${(e as Error).message}`);
      continue;
    }

    const stats = analyze(lvl as LevelDef);
    if (stats.truncated) {
      errors.push(`${lvl.id}: state space too large to verify (search truncated)`);
      continue;
    }
    if (!stats.solvable) {
      errors.push(`${lvl.id}: UNSOLVABLE`);
      continue;
    }
    if (stats.optimalMoves !== lvl.par) {
      errors.push(`${lvl.id}: declared par ${lvl.par} but the solver's optimum is ${stats.optimalMoves}`);
    }
    const stars = starThresholds(lvl, stats.optimalMoves!);
    if (stars.three < stats.optimalMoves!) errors.push(`${lvl.id}: 3★ threshold ${stars.three} is below par ${stats.optimalMoves}`);
    if (stars.two < stars.three) errors.push(`${lvl.id}: 2★ threshold must be ≥ 3★ threshold`);
    if (lvl.flags?.includes('new-mechanic') && !lvl.ruleCard) warnings.push(`${lvl.id}: introduces a mechanic but has no ruleCard`);

    const { solution, solvable: _s, optimalMoves: _o, ...rest } = stats;
    solutions[lvl.id] = { par: stats.optimalMoves!, solution, stars, stats: rest };
    levels.push(lvl);
  }

  // Per-world checks: count, boss/breather placement, difficulty ordering.
  const byWorld = new Map<number, LevelJson[]>();
  for (const l of levels) byWorld.set(l.world, [...(byWorld.get(l.world) ?? []), l]);
  for (const [w, ls] of byWorld) {
    ls.sort((a, b) => a.index - b.index);
    if (ls.length !== LEVELS_PER_WORLD) warnings.push(`world ${w}: has ${ls.length} levels (expected ${LEVELS_PER_WORLD})`);
    ls.forEach((l, i) => l.index !== i + 1 && errors.push(`world ${w}: level indices must run 1..n without gaps (found ${l.index})`));
    const last = ls[ls.length - 1];
    if (ls.length === LEVELS_PER_WORLD && !last?.flags?.includes('boss')) warnings.push(`world ${w}: level 10 should be flagged "boss"`);
    let prev: { id: string; d: number } | null = null;
    for (const l of ls) {
      const d = solutions[l.id]!.stats.difficulty;
      if (l.flags?.includes('breather')) continue; // breathers neither warn nor reset the ramp
      if (prev && d < prev.d * ORDERING_TOLERANCE) {
        warnings.push(`world ${w}: ${l.id} (difficulty ${d}) is notably easier than ${prev.id} (${prev.d})`);
      }
      prev = { id: l.id, d };
    }
    if (last?.flags?.includes('boss')) {
      const bossD = solutions[last.id]!.stats.difficulty;
      const harder = ls.filter((l) => l !== last && solutions[l.id]!.stats.difficulty > bossD);
      if (harder.length) warnings.push(`world ${w}: boss ${last.id} is easier than ${harder.map((l) => l.id).join(', ')}`);
    }
  }

  levels.sort((a, b) => a.world - b.world || a.index - b.index);
  return { errors, warnings, levels, solutions };
}
