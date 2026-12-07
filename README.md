# Ferrytale

*Every crossing tells a story.* A cozy 3D river-crossing puzzle PWA.

**Status: Phase 5 (PWA).**

Phase 5 makes the game an installable app:
- **Install:** a web manifest with icons (including maskable and Apple touch icons) and Home Screen shortcuts. There's an install button on the title screen; on iPhone and iPad it shows the "Add to Home Screen" steps instead.
- **Offline:** a service worker precaches every build asset, so after the first visit the whole game plays offline, including the Daily Puzzle, which is generated on the device.
- **Updates:** a polite "A new version is ready" toast. It never interrupts a level.
- **Reminders:** opt-in Daily Puzzle reminders over Web Push, at the local hour the player picks. They work on Android and desktop, and on iOS 16.4+ once the game is installed. Reminders stop for the day once the puzzle is solved.
- **Tests:** end-to-end tests run on real WebKit (Safari's engine) and against the production build (manifest, offline play).

**Phase 4 (meta).** On top of the Phase 3 content (seven worlds, 70 levels, the world map, Chill / Classic / Expert modes, Time Attack), Phase 4 adds:

- **Accounts and cloud save.** Players start as anonymous guests and can link an email magic link (Google sign-in is built but switched off for now). Progress and settings sync and merge, so no progress is ever lost.
- **Leaderboards.** Global, friends (via a 6-letter share code) and per level (fewest moves, fastest time). Every submitted run is re-simulated on the server with the game's own engine.
- **Daily Puzzle.** A seeded, solver-verified puzzle that changes at 00:00 UTC. It has its own leaderboard, a streak with one free freeze a week, and a spoiler-free emoji share grid.
- **33 achievements**, plus **cosmetics** earned with stars: boat paint, flags and captain hats. No purchases, no ads.
- **Three free hints a day**, refilled at 00:00 UTC.
- **Analytics and config.** An analytics events table, and remote config (feature flags) with built-in defaults for offline play.
- **Privacy.** A privacy page and a *Delete my data* button.

Screenshots: `docs/phase-3/` (and `docs/phase-2/`).

## Quick start

```bash
corepack enable          # gives you pnpm 12 (needs corepack ≥ 0.37: npm i -g corepack@latest)
pnpm install
pnpm dev                 # the game at http://localhost:5173
                         #   ?dev            unlock every level and mode
                         #   ?dev&play=w7-10[&mode=expert]   jump straight into a level
                         #   ?board&level=w1-04   the 2D debug board
```

| Command | What it does |
|---|---|
| `pnpm test` | Unit and property tests (engine, levels) |
| `pnpm typecheck` | Strict TypeScript across the monorepo |
| `pnpm validate:levels` | Schema, solvability, par and difficulty checks; regenerates `packages/levels/generated/*` |
| `pnpm --filter @ferrytale/levels validate --check` | The CI version: fails if the generated files are stale |
| `pnpm --filter @ferrytale/web e2e` | Playwright on Pixel 7, iPhone 14 and desktop viewports, real WebKit, and the production build (PWA, offline) |
| `pnpm build` | Validate the levels, bundle the engine for the Edge Functions, then build the web app |
| `pnpm build:functions` | Re-bundle `packages/engine` and `packages/levels` into `supabase/functions/_shared/game.js` (CI checks it is fresh) |
| `pnpm test:backend` | RLS, score validation, rate limits, daily/streak and delete-my-data tests against local Supabase |

### Online features (optional)

The game is fully playable offline; with no Supabase settings it simply hides online features. To run the backend locally (Docker needed):

```bash
npx supabase start                 # Postgres, Auth, REST, Edge Runtime, Studio (http://127.0.0.1:54323)
npx supabase functions serve       # submit-score, submit-daily
cp apps/web/.env.example apps/web/.env.local   # then paste the anon key from `npx supabase status`
pnpm dev
```

For Daily Puzzle reminders, also put the VAPID keys and a cron secret in the git-ignored `supabase/functions/.env`, and the public key in `apps/web/.env.local` as `VITE_VAPID_PUBLIC_KEY`. See `supabase/README.md` for how to generate and rotate them.

Magic-link emails go to the local inbox at http://127.0.0.1:54324. Add `?offline` to the URL to try the game with online features switched off.

## Layout

```
apps/web            React app
  src/scene           R3F scene: layout (banks, islands, docks, paths), water shader, environment, biomes,
                      weather, boats, characters, director (choreography), camera, post
  src/state           Zustand stores: session (one play-through), progress, settings, quality tier
  src/ui              Title, world map + level card, HUD, overlays, rule cards, Time Attack, DOM labels, announcer
  src/audio           Procedural WebAudio SFX and per-world music (no audio files)
  src/game.config.ts  Timings and scoring weights, all in one place
  src/meta            Online layer (cloud.ts), remote config, achievements, cosmetics
  src/debug           Phase 1 debug board (?board)
packages/engine     Pure TS rules engine, BFS solver, scoring and the seeded puzzle generator (daily puzzles). No React, no three.js, no Node APIs
packages/levels     Level JSON, Zod schema, validator, generated bundle and solutions
supabase            Migrations (tables, RLS, leaderboard RPCs), seed (remote config), Edge Functions, backend tests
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

## Playing and accessibility

- Tap a character to board or unboard; drag works too. Tap **Row** to cross. On island levels, pick where to row with the destination buttons above Row. With two boats, tap a boat (or use the boat picker) to choose which one you load.
- Modes are chosen per play on the level card:
  - **Chill**: no timer and unlimited undo. A risky crossing turns the Row button amber and says who looks nervous. You can still row and see what happens.
  - **Classic**: a soft par-time timer (only the speed bonus depends on it). Each undo costs a star.
  - **Expert**: a hard countdown of par time × 1.5, no warnings and no undo. It unlocks per world once every level there is cleared in Classic.
- The timer ring around Pause shifts from green to red. In the last 10 seconds it throbs with a heartbeat and the percussion layer kicks in.
- **Time Attack** (after 5 solved levels): 5 random solved levels against one clock. Time left over becomes bonus points.
- Worlds open when the previous world's boss is beaten. Rule cards appear the first time a mechanic shows up and can be re-read from the pause menu.
- Keyboard: `1`–`9` board the Nth character at the active boat, `Enter`/`Space` rows, arrow keys pick the destination, `B` switches boats, `U` undoes, `R` restarts, `H` gives a hint, `Esc` pauses.
- A polite live region narrates every action, so screen readers follow along.
- Settings: default mode, reduced motion, left-handed layout, always show weights, rule reminders, music and SFX volume, haptics, and graphics quality (Auto steps down when FPS drops).
