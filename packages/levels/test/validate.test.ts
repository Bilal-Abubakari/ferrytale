import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { replay } from '@ferrytale/engine';
import { levels, solutions } from '../src';
import { readLevelFiles } from '../src/load';
import { validateAll } from '../src/validate';

const dir = join(__dirname, '..', 'worlds');
const worlds = JSON.parse(readFileSync(join(dir, 'worlds.json'), 'utf8'));
const files = readLevelFiles(dir);
const w1 = files.find((f) => f.file.endsWith('01-meadow-ferry/04.json'))!;
const clone = (patch: (d: any) => void) => {
  const data = structuredClone(w1.data) as any;
  patch(data);
  return [{ ...w1, data }];
};

describe('shipped levels', () => {
  it('are all valid with no errors', () => {
    const r = validateAll(files, worlds);
    expect(r.errors).toEqual([]);
    expect(r.levels).toHaveLength(70);
    // launch content: 7 worlds × 10, every world ramps without ordering warnings
    expect(r.warnings).toEqual([]);
    for (let w = 1; w <= 7; w++) expect(r.levels.filter((l) => l.world === w)).toHaveLength(10);
  });

  it('every stored solution replays as a win and matches par', () => {
    for (const l of levels) {
      const s = solutions[l.id]!;
      expect(s.par).toBe(l.par);
      expect(s.solution).toHaveLength(l.par);
      expect(replay(l, s.solution).outcome).toBe('won');
    }
  });
});

describe('validator catches broken levels', () => {
  it('wrong par', () => {
    expect(validateAll(clone((d) => (d.par = 5)), worlds).errors.join()).toMatch(/declared par 5 but the solver's optimum is 7/);
  });
  it('unsolvable', () => {
    expect(validateAll(clone((d) => (d.boats[0].seats = 1)), worlds).errors.join()).toMatch(/UNSOLVABLE/);
  });
  it('schema errors', () => {
    const errs = validateAll(clone((d) => (d.entities[0].weightKg = 'heavy')), worlds).errors.join();
    expect(errs).toMatch(/entities\.0\.weightKg/);
  });
  it('unknown constraint type', () => {
    expect(validateAll(clone((d) => d.constraints.push({ type: 'teleport' })), worlds).errors.length).toBeGreaterThan(0);
  });
  it('dangling entity reference', () => {
    expect(validateAll(clone((d) => (d.constraints[0].a.ids = ['dragon'])), worlds).errors.join()).toMatch(/unknown entity id "dragon"/);
  });
  it('mismatched id / folder', () => {
    expect(validateAll(clone((d) => (d.id = 'w1-05')), worlds).errors.join()).toMatch(/id should be w1-04/);
    expect(validateAll(clone((d) => (d.world = 2)), worlds).errors.join()).toMatch(/doesn't match folder/);
  });
  it('bad star thresholds', () => {
    expect(validateAll(clone((d) => (d.stars = { three: 6 })), worlds).errors.join()).toMatch(/below par/);
  });
  it('difficulty ordering and level count warnings', () => {
    const easy = structuredClone(files.find((f) => f.file.endsWith('01-meadow-ferry/01.json'))!.data) as any;
    easy.id = 'w1-05';
    easy.index = 5;
    easy.flags = [];
    const set = files
      .filter((f) => f.folder === '01-meadow-ferry')
      .map((f) => (f.file.endsWith('/05.json') ? { ...f, file: f.file, data: easy } : f));
    const r = validateAll(set, worlds);
    expect(r.errors).toEqual([]);
    expect(r.warnings.join()).toMatch(/w1-05 .* notably easier/);
    expect(validateAll(set.slice(0, 3), worlds).warnings.join()).toMatch(/has 3 levels/);
  });
});
