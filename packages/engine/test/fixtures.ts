import type { Constraint, EntityDef, LevelDef } from '../src';

export const e = (id: string, kind: string, opts: Partial<EntityDef> = {}): EntityDef => ({
  id,
  kind,
  weightKg: 50,
  canRow: false,
  tags: [],
  ...opts,
});

export const level = (over: Partial<LevelDef> & Pick<LevelDef, 'entities'>): LevelDef => ({
  id: 'test',
  world: 0,
  index: 0,
  title: 'Test',
  boats: [{ id: 'boat', seats: 2, requiresRower: true, location: 'left' }],
  constraints: [],
  ...over,
});

export const wolfGoatCabbage = (): LevelDef =>
  level({
    entities: [e('farmer', 'human', { canRow: true }), e('wolf', 'wolf'), e('goat', 'goat'), e('cabbage', 'cabbage')],
    constraints: [
      { type: 'unattendedPair', a: { ids: ['wolf'] }, b: { ids: ['goat'] }, guardian: { ids: ['farmer'] } },
      { type: 'unattendedPair', a: { ids: ['goat'] }, b: { ids: ['cabbage'] }, guardian: { ids: ['farmer'] }, effect: 'munch' },
    ],
  });

export const missionaries = (n: number, seats: number, comparison: '>' | '>=' = '>'): LevelDef =>
  level({
    entities: [
      ...Array.from({ length: n }, (_, i) => e(`h${i}`, 'human', { canRow: true })),
      ...Array.from({ length: n }, (_, i) => e(`w${i}`, 'witch', { canRow: true })),
    ],
    boats: [{ id: 'boat', seats, requiresRower: true, location: 'left' }],
    constraints: [{ type: 'outnumber', victims: { kinds: ['human'] }, aggressors: { kinds: ['witch'] }, comparison }],
  });

export const jealous = (n: number, seats: number, extra: Partial<LevelDef> = {}): LevelDef =>
  level({
    entities: Array.from({ length: n }, (_, i) => [
      e(`k${i}`, 'king', { canRow: true }),
      e(`q${i}`, 'queen', { canRow: true }),
    ]).flat(),
    boats: [{ id: 'boat', seats, requiresRower: true, location: 'left' }],
    constraints: [{ type: 'jealousCouples', couples: Array.from({ length: n }, (_, i) => ({ a: `k${i}`, b: `q${i}` })) }],
    ...extra,
  });

export const bridge = (times: number[], budget: number): LevelDef =>
  level({
    entities: times.map((t, i) => e(`p${i}`, 'friend', { canRow: true, crossTimeSec: t })),
    constraints: [{ type: 'timeBudget', budgetSec: budget }],
  });

/** The classic family river-crossing puzzle (17 crossings). */
export const family = (): LevelDef => {
  const rules: Constraint[] = [
    { type: 'guardianRequired', subject: { ids: ['father'] }, others: { kinds: ['daughter'] }, guardian: { ids: ['mother'] } },
    { type: 'guardianRequired', subject: { ids: ['mother'] }, others: { kinds: ['son'] }, guardian: { ids: ['father'] } },
    { type: 'guardianRequired', subject: { ids: ['thief'] }, others: { tags: ['family'] }, guardian: { ids: ['police'] } },
  ];
  return level({
    entities: [
      e('father', 'father', { canRow: true, tags: ['family'] }),
      e('mother', 'mother', { canRow: true, tags: ['family'] }),
      e('son1', 'son', { tags: ['family'] }),
      e('son2', 'son', { tags: ['family'] }),
      e('daughter1', 'daughter', { tags: ['family'] }),
      e('daughter2', 'daughter', { tags: ['family'] }),
      e('police', 'police', { canRow: true }),
      e('thief', 'thief'),
    ],
    constraints: rules,
  });
};
