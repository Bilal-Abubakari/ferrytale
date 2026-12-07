import { expect, test } from '@playwright/test';

// Phase 4 meta: daily puzzle, profile (achievements, wardrobe, privacy), leaderboards.
// The online checks run only when the local Supabase stack is up.

test.describe.configure({ timeout: 90_000 });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('ferrytale.progress', JSON.stringify({ state: { levels: {}, seenRuleCards: ['pairs', 'weight'] }, version: 1 }));
    localStorage.setItem('ferrytale.settings', JSON.stringify({ state: { reducedMotion: true, musicVolume: 0, sfxVolume: 0 }, version: 1 }));
  });
});

const ready = (page: import('@playwright/test').Page) => expect(page.getByTestId('hud')).toHaveAttribute('data-phase', 'planning', { timeout: 10_000 });

test('daily puzzle: today’s cast, then play it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Daily puzzle/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Daily puzzle' });
  await expect(sheet.getByRole('heading', { name: /^Daily #\d+$/ })).toBeVisible();
  await expect(sheet.getByLabel("Today's cast")).not.toBeEmpty();
  await expect(sheet.getByText(/^Par \d+ moves/)).toBeVisible();
  await sheet.getByRole('button', { name: /Play today/ }).click();
  await ready(page);
  await expect(page.getByLabel(/0 moves, par \d+/)).toBeVisible();
});

test('free hints: three a day, then they run out', async ({ page }) => {
  await page.goto('/?dev=1&play=w1-02');
  await ready(page);
  for (const left of [3, 2, 1]) {
    await expect(page.getByRole('button', { name: `Hint. ${left} left today` })).toBeVisible();
    await page.keyboard.press('h');
  }
  await expect(page.getByRole('button', { name: 'Hint. 0 left today' })).toBeVisible();
  await page.keyboard.press('h');
  await expect(page.getByRole('status').filter({ hasText: 'No hints left today' }).first()).toBeAttached();
});

test('profile: achievements, wardrobe and privacy', async ({ page }) => {
  await page.addInitScript(() => {
    const p = JSON.parse(localStorage.getItem('ferrytale.progress')!);
    p.state.levels = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`w1-0${i + 1}`, { stars: 3, bestMoves: 7, bestScore: 1500 }]));
    localStorage.setItem('ferrytale.progress', JSON.stringify(p));
  });
  await page.goto('/');
  await page.getByRole('button', { name: /^Profile/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Profile' });
  await expect(sheet.getByText(/of 33 unlocked/)).toBeVisible();
  await expect(sheet.getByLabel(/^No Frogs Today, locked/)).toBeVisible();

  await sheet.getByRole('tab', { name: /Wardrobe/ }).click();
  await expect(sheet.getByText(/18 stars earned/)).toBeVisible();
  await sheet.getByRole('button', { name: /Cherry Red/ }).click();
  await expect(sheet.getByRole('button', { name: /Cherry Red/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.getByRole('button', { name: /Mint Dream/ })).toBeDisabled();

  await sheet.getByRole('tab', { name: /Privacy/ }).click();
  await expect(sheet.getByText('No ads, no trackers, no selling data. Ever.')).toBeVisible();
  await sheet.getByRole('button', { name: /Delete my data/ }).click();
  await sheet.getByRole('button', { name: 'Delete forever' }).click();
  // the page reloads with a clean slate
  await expect(page.getByRole('button', { name: '⛵ Play' })).toBeVisible({ timeout: 15_000 });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ferrytale.progress') ?? '{"state":{"levels":{}}}').state.levels);
  expect(Object.keys(saved)).toHaveLength(0);
});

test('online: a win reaches the per-level leaderboard', async ({ page, request }) => {
  const up = await request.get('http://127.0.0.1:54321/auth/v1/health').then((r) => r.status() < 500).catch(() => false);
  test.skip(!up, 'local Supabase is not running');
  await page.goto('/?dev=1&play=w1-01');
  await ready(page);
  // wait for anonymous sign-in
  await expect.poll(() => page.evaluate(() => !!localStorage.getItem('ferrytale.synced')), { timeout: 20_000 }).toBe(true);
  for (const keys of [['1', '3'], ['1'], ['1', '2']]) {
    for (const k of keys) await page.keyboard.press(k);
    await page.keyboard.press('Enter');
    if (keys.length === 1 || keys[1] === '3') await ready(page);
  }
  await expect(page.getByRole('dialog', { name: 'Level complete' })).toBeVisible({ timeout: 10_000 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Leaderboards' }).click();
  const sheet = page.getByRole('dialog', { name: 'Leaderboards' });
  await sheet.getByRole('tab', { name: 'Per level' }).click();
  await sheet.getByLabel('Level').selectOption('w1-01');
  await expect(sheet.getByRole('row').filter({ hasText: '(you)' })).toBeVisible({ timeout: 15_000 });
});
