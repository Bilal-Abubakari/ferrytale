import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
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

export default defineConfig({
  define: { 'import.meta.env.VITE_RELEASE': JSON.stringify(release) },
  plugins: [react(), tailwindcss(), serviceWorker()],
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
});
