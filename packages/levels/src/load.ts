import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface RawLevelFile {
  file: string;
  folder: string;
  data: unknown;
}

/** Reads every worlds/NN-slug/NN.json file in a stable order. */
export function readLevelFiles(worldsDir: string): RawLevelFile[] {
  const out: RawLevelFile[] = [];
  const folders = readdirSync(worldsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d{2}-/.test(d.name))
    .map((d) => d.name)
    .sort();
  for (const folder of folders) {
    for (const f of readdirSync(join(worldsDir, folder)).filter((n) => /^\d{2}\.json$/.test(n)).sort()) {
      const file = join(worldsDir, folder, f);
      out.push({ file, folder, data: JSON.parse(readFileSync(file, 'utf8')) });
    }
  }
  return out;
}
