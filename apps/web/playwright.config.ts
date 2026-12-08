import { defineConfig, devices } from '@playwright/test';

const game = /(game|meta|debug-board|a11y|i18n|health)\.spec\.ts/;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: process.env.CI ? 'github' : 'list',
  // WebGL on CI's software GPU is slow; one retry absorbs timing flakes.
  retries: process.env.CI ? 1 : 0,
  // Without a GPU, the first shader compile blocks the main thread for seconds
  // (no KHR_parallel_shader_compile), so screen transitions get more time.
  expect: { timeout: 15_000 },
  use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure' },
  projects: [
    { name: 'pixel-7', testMatch: game, use: { ...devices['Pixel 7'] } },
    { name: 'iphone-14', testMatch: game, use: { ...devices['iPhone 14'], browserName: 'chromium', defaultBrowserType: 'chromium' } },
    { name: 'desktop', testMatch: game, use: { ...devices['Desktop Chrome'] } },
    // Real WebKit (Safari's engine) on an iPhone profile: the smoke paths.
    { name: 'webkit', testMatch: /webkit\.spec\.ts/, use: { ...devices['iPhone 14'] } },
    // The production build: manifest, service worker, offline play, updates.
    { name: 'pwa', testMatch: /pwa\.spec\.ts/, use: { ...devices['Pixel 7'], baseURL: 'http://localhost:4173' } },
  ],
  webServer: [
    { command: 'pnpm dev --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: !process.env.CI },
    { command: 'pnpm build && pnpm preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI, timeout: 180_000 },
  ],
});
