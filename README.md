# Ferrytale

*Every crossing tells a story.* A cozy 3D river-crossing puzzle PWA.

**Status: Phase 1 (Foundation).** This phase has the rules engine, the solver, the level pipeline, Worlds 1–2 and a 2D debug board.

## Quick start

```bash
corepack enable          # gives you pnpm 9 (see packageManager in package.json)
pnpm install
pnpm dev                 # debug board at http://localhost:5173  (?level=w1-04 to jump)
```

| Command | What it does |
|---|---|
| `pnpm test` | Unit and property tests (engine, levels) |
| `pnpm typecheck` | Strict TypeScript across the monorepo |
| `pnpm validate:levels` | Schema, solvability, par and difficulty checks; regenerates `packages/levels/generated/*` |
| `pnpm --filter @ferrytale/levels validate --check` | The CI version: fails if the generated files are stale |
| `pnpm --filter @ferrytale/web e2e` | Playwright on Pixel 7, iPhone 14 and desktop viewports |
| `pnpm build` | Validate the levels, then build the web app |

## Layout

```
apps/web            React app (Phase 1: the 2D debug board)
packages/engine     Pure TS rules engine and BFS solver. No React, no three.js, no Node APIs
packages/levels     Level JSON, Zod schema, validator, generated bundle and solutions
supabase            Phase 4
```

## The engine in one minute

- `createInitialState(level)` → `GameState` (plain JSON).
- `applyMove(level, state, { boatId, passengers, from, to })` returns one of:
  - `invalid`: the boat can't leave (no rower, too many seats, out of trips or fuel, one-way, no route). The UI prevents these.
  - `failed`: the boat left, but a rule broke (overweight, a pair left alone, outnumbered, out of time). Carries `failures[]` with `effect` (frog, chase, sink…), the `involved` ids and a friendly `message`.
  - `ok`: carries `won`, and `drifted`/`arrivedAt` when a current moved the boat.
- Group rules (`outnumber`, `unattendedPair`, `guardianRequired`, `jealousCouples`) are checked on **every location** after each move, and on the **boat crew** unless `includeBoat: false`.
- `solve(level, { from? })` is a BFS that returns the optimal move count and one solution. `hint(level, state)` gives the best next move from the current state. `analyze(level)` reports dead ends, branching, counter-intuitive moves and a difficulty score.
- `replay(level, moves)` re-simulates a move list (for the server-side score checks in Phase 4).
- `boatLoad()` drives the live seat, weight and rower gauge. `previewMove()` drives Chill mode's warnings.

## Adding a level

1. Copy a file, e.g. `packages/levels/worlds/01-meadow-ferry/04.json` → `…/02-heavy-hearts-harbor/11.json`. The `$schema` gives you editor autocompletion.
2. Set `id` (`w2-11`), `world`, `index`, `title`, `intro`, `entities`, `boats` and `constraints`. Rules are data. See `packages/engine/src/types.ts` for every constraint type.
3. Put any number in `par` and run `pnpm validate:levels`. It tells you the real optimum and the difficulty stats. Fix `par`, rerun, and commit the JSON together with `generated/`.
4. Flags: `tutorial`, `new-mechanic` (needs a `ruleCard`), `breather` (exempt from the ordering warning), `boss` (should be the hardest level in its world).
