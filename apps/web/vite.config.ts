import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import { serviceWorker } from './build/sw-plugin.ts';

/** Release id for crash reports: the deploy's commit, else the local one, else 'dev'. */
const release = (() => {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA;
  if (sha) return sha.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'dev';
  }
})();

/**
 * `vite preview` serves the production headers from vercel.json (CSP included),
 * so the PWA e2e tests run under the real policy. The local Supabase origin is
 * added to connect-src, since production only allows *.supabase.co.
 */
function productionHeaders(mode: string): Record<string, string> {
  const vercel = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
  const all = Object.fromEntries(vercel.headers.find((h) => h.source === '/(.*)')!.headers.map((h) => [h.key, h.value]));
  const sb = loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL;
  if (sb) {
    const u = new URL(sb);
    all['Content-Security-Policy'] = all['Content-Security-Policy']!.replace('connect-src', `connect-src ${u.origin} ${u.origin.replace(/^http/, 'ws')}`);
  }
  // local preview is plain http
  all['Content-Security-Policy'] = all['Content-Security-Policy']!.replace('; upgrade-insecure-requests', '');
  delete all['Strict-Transport-Security'];
  return all;
}

/** Absolute site URL for social cards: SITE_URL, else Vercel's production domain, else relative. */
const siteUrl = (process.env.SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/\/$/, '');
const siteUrlPlugin = { name: 'site-url', transformIndexHtml: (html: string) => html.replaceAll('%SITE_URL%', siteUrl) };

/**
 * Vercel's Supabase integration sets its own variable names. Map only the two
 * public ones (URL and anon/publishable key) into the client; the service role
 * key and database URLs it also sets are never read here.
 */
function supabasePublicEnv(mode: string): Record<string, string> {
  const env = loadEnv(mode, process.cwd(), '');
  const pick = (...names: string[]) => names.map((n) => env[n]).find((v) => v);
  const url = pick('VITE_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL');
  const key = pick('VITE_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_PUBLISHABLE_KEY');
  const out: Record<string, string> = {};
  if (url) out['import.meta.env.VITE_SUPABASE_URL'] = JSON.stringify(url);
  if (key) out['import.meta.env.VITE_SUPABASE_ANON_KEY'] = JSON.stringify(key);
  return out;
}

export default defineConfig(({ mode }) => ({
  preview: { headers: productionHeaders(mode) },
  define: { 'import.meta.env.VITE_RELEASE': JSON.stringify(release), ...supabasePublicEnv(mode) },
  plugins: [react(), tailwindcss(), serviceWorker(), siteUrlPlugin],
  server: { host: true },
  build: {
    target: 'es2022',
    // three.js alone is ~740 kB minified; everything else stays well under this
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks: game updates don't re-download three.js or React,
        // and post-processing stays lazy (only tiers that use it fetch it).
        codeSplitting: {
          // a group must not swallow its dependencies (post-processing would pull in three.js)
          includeDependenciesRecursively: false,
          groups: [
            { name: 'post', test: /node_modules[\\/].*(postprocessing|n8ao)/, priority: 50 },
            { name: 'three', test: /node_modules[\\/]\.pnpm[\\/]three@/, priority: 40 },
            { name: 'r3f', test: /node_modules[\\/].*@react-three[\\/](fiber|drei)/, priority: 30 },
            { name: 'supabase', test: /node_modules[\\/].*@supabase[\\/]/, priority: 25 },
            { name: 'motion', test: /node_modules[\\/].*(framer-motion|motion-dom|motion-utils)/, priority: 20 },
            { name: 'react', test: /node_modules[\\/].*[\\/](react|react-dom|scheduler)[\\/]/, priority: 10 },
            { name: 'levels-data', test: /generated[\\/]levels/, priority: 10 },
          ],
        },
      },
    },
  },
}));
