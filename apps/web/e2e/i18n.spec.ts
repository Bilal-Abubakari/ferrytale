import { expect, test } from '@playwright/test';

// Languages: device detection, ?lang=, the settings picker, and translated level text.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('ferrytale.progress', JSON.stringify({ state: { levels: {}, seenRuleCards: ['pairs'] }, version: 1 }));
    localStorage.setItem('ferrytale.settings', JSON.stringify({ state: { reducedMotion: true, musicVolume: 0, sfxVolume: 0 }, version: 1 }));
  });
});

test.describe('French device', () => {
  test.use({ locale: 'fr-FR' });

  test('follows the device language, translating UI and levels', async ({ page }) => {
    await page.goto('/?dev=1');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.getByText('Chaque traversée raconte une histoire.')).toBeVisible();
    await page.getByRole('button', { name: /Jouer/ }).click();
    await page.getByRole('button', { name: /^Niveau 1 : Première traversée/ }).click();
    await expect(page.getByText('Faites traverser tout le monde.', { exact: false })).toBeVisible();
  });
});

test('?lang=es, then switch to English in settings', async ({ page }) => {
  await page.goto('/?dev=1&play=w1-01&lang=es');
  await expect(page.getByTestId('hud')).toHaveAttribute('data-phase', 'planning', { timeout: 10_000 });
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByText('Primer cruce', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Pausa' }).click();
  await page.getByRole('button', { name: /Ajustes/ }).click();
  await page.getByLabel('Idioma').selectOption('en');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('First Crossing', { exact: true })).toBeVisible();
  // the choice persists (without ?lang)
  await page.goto('/?dev=1');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});
