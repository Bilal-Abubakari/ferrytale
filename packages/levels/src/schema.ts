import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'lowercase letters, digits and dashes');
const location = id;

export const SelectorSchema = z
  .object({
    ids: z.array(id).optional(),
    kinds: z.array(z.string().min(1)).optional(),
    tags: z.array(z.string().min(1)).optional(),
    exceptIds: z.array(id).optional(),
  })
  .strict()
  .refine((s) => (s.ids?.length ?? 0) + (s.kinds?.length ?? 0) + (s.tags?.length ?? 0) > 0, {
    message: 'selector must name ids, kinds or tags',
  });

const base = {
  id: z.string().optional(),
  message: z.string().min(1).optional(),
  effect: z.string().min(1).optional(),
  includeBoat: z.boolean().optional(),
};

export const ConstraintSchema = z.discriminatedUnion('type', [
  z.object({ ...base, type: z.literal('outnumber'), victims: SelectorSchema, aggressors: SelectorSchema, comparison: z.enum(['>', '>=']).optional() }).strict(),
  z.object({ ...base, type: z.literal('unattendedPair'), a: SelectorSchema, b: SelectorSchema, guardian: SelectorSchema }).strict(),
  z.object({ ...base, type: z.literal('guardianRequired'), subject: SelectorSchema, others: SelectorSchema, guardian: SelectorSchema }).strict(),
  z
    .object({
      ...base,
      type: z.literal('jealousCouples'),
      couples: z.array(z.object({ a: id, b: id }).strict()).min(2),
      symmetric: z.boolean().optional(),
    })
    .strict(),
  z.object({ ...base, type: z.literal('timeBudget'), budgetSec: z.number().positive() }).strict(),
  z.object({ ...base, type: z.literal('tripLimit'), maxTrips: z.number().int().positive() }).strict(),
  z.object({ ...base, type: z.literal('oneWay'), from: location, to: location }).strict(),
  z.object({ ...base, type: z.literal('current'), from: location, to: location, driftTo: location, unlessTag: z.string().optional() }).strict(),
]);

export const EntitySchema = z
  .object({
    id,
    kind: z.string().min(1),
    name: z.string().min(1).optional(),
    weightKg: z.number().nonnegative(),
    canRow: z.boolean(),
    crossTimeSec: z.number().nonnegative().optional(),
    tags: z.array(z.string()).default([]),
    start: location.optional(),
    /** Display-only: placeholder glyph for the debug board and fallbacks. */
    emoji: z.string().optional(),
  })
  .strict();

export const BoatSchema = z
  .object({
    id,
    seats: z.number().int().positive(),
    maxWeightKg: z.number().positive().optional(),
    requiresRower: z.boolean().default(true),
    location,
    maxTrips: z.number().int().positive().optional(),
    fuel: z.number().positive().optional(),
    /** Display-only: skin id for the 3D boat. */
    skin: z.string().optional(),
  })
  .strict();

export const RouteSchema = z
  .object({
    from: location,
    to: location,
    bidirectional: z.boolean().optional(),
    fuelCost: z.number().nonnegative().optional(),
    timeMultiplier: z.number().positive().optional(),
  })
  .strict();

export const LEVEL_FLAGS = ['tutorial', 'breather', 'boss', 'new-mechanic'] as const;

export const LevelSchema = z
  .object({
    $schema: z.string().optional(),
    id: z.string().regex(/^w\d+-\d{2}$/, 'level ids look like w1-01'),
    world: z.number().int().positive(),
    index: z.number().int().positive(),
    title: z.string().min(1),
    intro: z.string().min(1),
    locations: z.array(location).min(2).optional(),
    routes: z.array(RouteSchema).optional(),
    entities: z.array(EntitySchema).min(1).max(30),
    boats: z.array(BoatSchema).min(1),
    constraints: z.array(ConstraintSchema),
    goal: z
      .object({ allAt: location.optional(), positions: z.record(z.string(), location).optional() })
      .strict()
      .optional(),
    defaultCrossTimeSec: z.number().nonnegative().optional(),
    par: z.number().int().nonnegative(),
    stars: z.object({ three: z.number().int().positive().optional(), two: z.number().int().positive().optional() }).strict().optional(),
    timer: z
      .object({ parTimeSec: z.number().positive().optional(), expertMultiplier: z.number().positive().optional() })
      .strict()
      .optional(),
    flags: z.array(z.enum(LEVEL_FLAGS)).optional(),
    /** Rule card to show the first time this level is played. */
    ruleCard: z.string().optional(),
    /** Coach text for the onboarding hand in tutorial levels. */
    coach: z.array(z.string()).optional(),
    /** Display-only names for locations ("Gull Rock"). */
    places: z.record(location, z.object({ name: z.string().min(1), emoji: z.string().optional() }).strict()).optional(),
  })
  .strict();

export type LevelJson = z.infer<typeof LevelSchema>;

export const WorldSchema = z
  .object({
    world: z.number().int().positive(),
    slug: id,
    name: z.string().min(1),
    biome: z.string().min(1),
    mechanic: z.string().min(1),
    ruleCard: z.string().min(1),
    palette: z.object({ water: z.string(), sky: z.string(), land: z.string(), accent: z.string() }).strict(),
  })
  .strict();

export const WorldsFileSchema = z.array(WorldSchema).min(1);
export type WorldJson = z.infer<typeof WorldSchema>;
