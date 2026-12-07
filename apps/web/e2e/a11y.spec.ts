import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// WCAG 2.2 AA checks (axe-core) on every screen and dialog. The WebGL canvas is
// decorative for assistive tech (the HUD, labels and announcer carry the game).

test.describe.configure({ timeout: 120_000 });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('ferrytale.progress', JSON.stringify({ state: { levels: { 'w1-01': { stars: 3, bestMoves: 7, bestScore: 1500 } }, seenRuleCards: ['pairs', 'weight'] }, version: 1 }));
    localStorage.setItem('ferrytale.settings', JSON.stringify({ state: { reducedMotion: true, musicVolume: 0, sfxVolume: 0 }, version: 1 }));
  });
});

async function audit(page: Page, name: string) {
  await page.waitForTimeout(600); // let entrance animations settle
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const issues = r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}× ${v.nodes[0]?.target.join(' ')} · ${v.nodes[0]?.failureSummary?.split('\n')[1] ?? ''}`);
  expect(issues, `${name}\n${issues.join('\n')}`).toEqual([]);
}

test('title, map, level card', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: '⛵ Play' })).toBeVisible();
  await audit(page, 'title');
  await page.getByRole('button', { name: '⛵ Play' }).click();
  await audit(page, 'map');
  await page.getByRole('button', { name: /^Level 2: / }).first().click();
  await audit(page, 'level card');
});

test('HUD, pause and settings, fail and win', async ({ page }) => {
  await page.goto('/?dev=1&play=w1-01');
  const ready = () => expect(page.getByTestId('hud')).toHaveAttribute('data-phase', 'planning', { timeout: 15_000 });
  await ready();
  await audit(page, 'hud');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  await audit(page, 'pause');
  await page.getByRole('button', { name: /Settings/ }).click();
  await audit(page, 'settings');
  await page.keyboard.press('Escape');
  await page.goto('/?dev=1&play=w1-01');
  await ready();
  // farmer alone: the wolf and goat are left together
  await page.keyboard.press('1');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('hud')).toHaveAttribute('data-phase', 'failed', { timeout: 15_000 });
  await audit(page, 'fail');
  await page.goto('/?dev=1&play=w1-01');
  await ready();
  for (const keys of [['1', '3'], ['1']]) {
    for (const k of keys) await page.keyboard.press(k);
    await page.keyboard.press('Enter');
    await ready();
  }
  for (const k of ['1', '2', 'Enter']) await page.keyboard.press(k);
  await expect(page.getByRole('dialog', { name: 'Level complete' })).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2500); // count-up finished
  await audit(page, 'win');
});

test('daily, leaderboards, profile tabs', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Daily puzzle/ }).click();
  await audit(page, 'daily');
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Leaderboards' }).click();
  await audit(page, 'leaderboards');
  await page.getByRole('tab', { name: 'Per level' }).click();
  await audit(page, 'leaderboards per level');
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: /^Profile/ }).click();
  for (const tab of ['Awards', 'Wardrobe', 'Account', 'Privacy']) {
    await page.getByRole('tab', { name: new RegExp(tab) }).click();
    await audit(page, `profile ${tab}`);
  }
});
