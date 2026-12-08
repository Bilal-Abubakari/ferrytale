import { expect, test } from '@playwright/test';

// Runs against `vite preview` (the production build), where the service worker is active.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('ferrytale.settings')) return;
    localStorage.setItem('ferrytale.settings', JSON.stringify({ state: { reducedMotion: true, musicVolume: 0, sfxVolume: 0 }, version: 1 }));
  });
});

test('installable: manifest, icons and theme', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await request.get(href!)).json();
  expect(manifest).toMatchObject({ name: 'Ferrytale', display: 'standalone', start_url: expect.stringContaining('/') });
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(manifest.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true);
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);
});

test('plays offline after the first visit', async ({ page, context }) => {
  await page.goto('/');
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated', null, { timeout: 30_000 });
  // precache finished: every hashed asset is in the cache
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const paths: string[] = [];
          for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) paths.push(new URL(r.url).pathname);
          return paths.filter((p) => p.includes('/assets/three-')).length;
        }),
      { timeout: 30_000 },
    )
    .toBe(1);

  await context.setOffline(true);
  await page.goto('/?dev=1&play=w1-01');
  await expect(page.getByTestId('hud')).toHaveAttribute('data-phase', 'planning', { timeout: 20_000 });
  await page.keyboard.press('1');
  await page.keyboard.press('3');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('1 moves, par 3')).toBeVisible({ timeout: 15_000 });
  // the daily puzzle is generated on the device, so it works offline too
  await page.goto('/');
  await page.getByRole('button', { name: /^Daily puzzle/ }).click();
  await expect(page.getByRole('dialog', { name: 'Daily puzzle' }).getByText(/^Par \d+ moves/)).toBeVisible();
  await context.setOffline(false);
});

test('shortcut links open the right screen', async ({ page }) => {
  await page.goto('/?open=daily');
  await expect(page.getByRole('dialog', { name: 'Daily puzzle' })).toBeVisible({ timeout: 15_000 });
});

test('production headers: CSP allows the whole game, with no violations', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text());
  });
  const res = await page.goto('/?lang=fr');
  expect(res!.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(res!.headers()['x-content-type-options']).toBe('nosniff');
  await page.getByRole('button', { name: /Jouer/ }).click();
  await page.getByRole('button', { name: /^Niveau 1 :/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: /^Jouer/ }).click();
  await expect(page.getByTestId('hud')).toHaveAttribute('data-phase', 'planning', { timeout: 30_000 });
  // let the online layer, monitoring and the service worker settle
  await page.waitForTimeout(2500);
  expect(violations).toEqual([]);
});
