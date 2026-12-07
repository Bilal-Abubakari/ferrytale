/**
 * Emits dist/sw.js: the service worker with this build's asset list baked in.
 * Hashed assets are immutable, so precaching them makes the whole game playable
 * offline after the first visit; each deploy gets a new cache name.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

export function serviceWorker(): Plugin {
  return {
    name: 'ferrytale-sw',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && f !== 'sw.js');
      const publicFiles = ['manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'];
      const all = ['./', ...files.filter((f) => f !== 'index.html'), ...publicFiles].map((f) => (f === './' ? f : `./${f}`));
      const version = createHash('sha256').update(all.join('|')).update(String(bundle['index.html'] && 'source' in bundle['index.html'] ? bundle['index.html'].source : '')).digest('hex').slice(0, 12);
      const template = readFileSync(fileURLToPath(new URL('./sw-template.js', import.meta.url)), 'utf8');
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template.replace('__VERSION__', version).replace('__PRECACHE__', JSON.stringify(all)),
      });
    },
  };
}
