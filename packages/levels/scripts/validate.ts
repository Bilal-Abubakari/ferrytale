/**
 * pnpm validate:levels
 *   Schema check, compile check, solvability, par check, difficulty-ordering
 *   warnings, then writes generated/levels.json + generated/levels.solutions.json
 *   and schema/level.schema.json.
 * pnpm validate:levels --check
 *   Same, but fails instead of writing if the generated files are out of date (CI).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { readLevelFiles } from '../src/load';
import { LevelSchema } from '../src/schema';
import { validateAll } from '../src/validate';

const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const t0 = performance.now();

const files = readLevelFiles(join(pkg, 'worlds'));
const worlds = JSON.parse(readFileSync(join(pkg, 'worlds', 'worlds.json'), 'utf8'));
const report = validateAll(files, worlds);

for (const w of report.warnings) console.warn(`⚠️  ${w}`);
for (const e of report.errors) console.error(`❌ ${e}`);

console.log('\n  level   par  states  dead  branch  ci  difficulty  title');
for (const l of report.levels) {
  const s = report.solutions[l.id]!;
  console.log(
    `  ${l.id.padEnd(7)} ${String(s.par).padStart(3)} ${String(s.stats.reachableStates).padStart(7)} ${String(s.stats.deadEnds).padStart(5)} ${s.stats.branching.toFixed(2).padStart(7)} ${String(s.stats.counterIntuitiveMoves).padStart(3)} ${String(s.stats.difficulty).padStart(11)}  ${l.title}${l.flags?.length ? `  [${l.flags.join(', ')}]` : ''}`,
  );
}

if (report.errors.length) {
  console.error(`\n${report.errors.length} error(s). Levels are NOT valid.`);
  process.exit(1);
}

const outputs: Record<string, string> = {
  'generated/levels.json': JSON.stringify({ worlds, levels: report.levels }, null, 2) + '\n',
  'generated/levels.solutions.json': JSON.stringify(report.solutions, null, 2) + '\n',
  'schema/level.schema.json': JSON.stringify(z.toJSONSchema(LevelSchema, { io: 'input' }), null, 2) + '\n',
};
let stale = 0;
for (const [rel, content] of Object.entries(outputs)) {
  const file = join(pkg, rel);
  const same = existsSync(file) && readFileSync(file, 'utf8') === content;
  if (check) {
    if (!same) {
      console.error(`❌ ${rel} is out of date. Run \`pnpm validate:levels\` and commit the result.`);
      stale++;
    }
  } else if (!same) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    console.log(`  wrote ${rel}`);
  }
}
if (stale) process.exit(1);
console.log(`\n✅ ${report.levels.length} levels valid, all solver-verified (${report.warnings.length} warning(s), ${Math.round(performance.now() - t0)} ms).`);
