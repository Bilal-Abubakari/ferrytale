import { expect, test } from '@playwright/test';

// Safari's engine: the title, a crossing, and the meta screens render and respond.
test.describe.configure({ timeout: 90_000 });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ferrytale.progress', JSON.stringify({ state: { levels: {}, seenRuleCards: ['pairs', 'weight'] }, version: 1 }));
    localStorage.setItem('ferrytale.settings', JSON.stringify({ state: { reducedMotion: true, musicVolume: 0, sfxVolume: 0 }, version: 1 }));
  });
});

test('WebKit: win World 1-1', async ({ page }) => {
  await page.goto('/?dev=1&play=w1-01');
  const ready = () => expect(page.getByTestId('hud')).toHaveAttribute('data-phase', 'planning', { timeout: 20_000 });
  await ready();
  for (const keys of [['1', '3'], ['1']]) {
    for (const k of keys) await page.keyboard.press(k);
    await page.keyboard.press('Enter');
    await ready();
  }
  await page.keyboard.press('1');
  await page.keyboard.press('2');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Level complete' })).toBeVisible({ timeout: 20_000 });
});

test('WebKit: daily, profile and leaderboards open', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Daily puzzle/ }).click();
  await expect(page.getByRole('dialog', { name: 'Daily puzzle' })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: /^Profile/ }).click();
  await expect(page.getByText(/of 33 unlocked/)).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  // iOS Safari: the install hint explains Add to Home Screen
  await page.getByRole('button', { name: /Install the game/ }).click();
  await expect(page.getByRole('dialog', { name: 'Install on iPhone or iPad' })).toBeVisible();
});
