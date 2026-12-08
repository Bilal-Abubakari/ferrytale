import { expect, test, type Page } from '@playwright/test';

// The 3D game. Characters live in WebGL, so tests drive it the way keyboard and
// screen-reader players do: digits board the Nth character on the boat's bank,
// Enter rows, and the narrator / dialogs report what happened.

const shots = process.env.SHOTS_DIR;
const snap = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/${test.info().project.name}-${name}.png` });
};

// Crossings animate in WebGL; CI renders on a software GPU, so give each test room.
test.describe.configure({ timeout: 90_000 });

test.beforeEach(async ({ page }) => {
  // Rule cards already seen, reduced motion for quicker crossings.
  await page.addInitScript(() => {
    localStorage.setItem('ferrytale.progress', JSON.stringify({ state: { levels: {}, seenRuleCards: ['pairs', 'weight'] }, version: 1 }));
    localStorage.setItem('ferrytale.settings', JSON.stringify({ state: { reducedMotion: true, musicVolume: 0, sfxVolume: 0 }, version: 1 }));
  });
});

async function open(page: Page, label: RegExp, mode: 'Chill' | 'Classic' | 'Expert' = 'Chill') {
  await page.goto('/?dev=1');
  await page.getByRole('button', { name: /Play/ }).click();
  await page.getByRole('button', { name: label }).first().click();
  // the level card: pick a mode, then play
  const card = page.getByRole('dialog');
  await card.getByRole('radio', { name: new RegExp(`^${mode}`) }).click();
  await card.getByRole('button', { name: /^Play/ }).click();
  await ready(page);
}

/** Wait until the scene has settled and the game takes input again. */
const ready = (page: Page) => expect(page.getByTestId('hud')).toHaveAttribute('data-phase', 'planning', { timeout: 10_000 });

async function cross(page: Page, keys: string[], movesAfter: number, par: number) {
  for (const k of keys) await page.keyboard.press(k);
  await page.keyboard.press('Enter');
  await expect(page.getByLabel(`${movesAfter} moves, par ${par}`)).toBeVisible();
  await ready(page);
}

test('complete World 1-1 with 3 stars', async ({ page }) => {
  await open(page, /^Level 1: First Crossing/);
  await snap(page, 'game-w1-01-start');
  // bank order: farmer, wolf, goat
  await cross(page, ['1', '3'], 1, 3);
  await cross(page, ['1'], 2, 3);
  for (const k of ['1', '2']) await page.keyboard.press(k);
  await page.keyboard.press('Enter');
  const win = page.getByRole('dialog', { name: 'Level complete' });
  await expect(win).toBeVisible({ timeout: 10_000 });
  await expect(win.getByLabel('3 of 3 stars')).toBeVisible();
  await snap(page, 'game-w1-01-win');
  await win.getByRole('button', { name: /Levels/ }).click();
  await expect(page.getByRole('button', { name: /^Level 1: First Crossing\. 3 stars/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Level 2: Scarecrow Duty. Not played' })).toBeVisible();
});

test('fail the old riddle, then undo', async ({ page }) => {
  await open(page, /^Level 4: The Old Riddle/);
  // farmer + cabbage leaves wolf with goat
  await page.keyboard.press('1');
  await page.keyboard.press('4');
  await expect(page.getByText(/looks nervous/)).toBeVisible();
  await page.keyboard.press('Enter');
  const fail = page.getByRole('dialog', { name: 'Crossing failed' });
  await expect(fail).toContainText('chase', { timeout: 10_000 });
  await snap(page, 'game-w1-04-fail');
  await fail.getByRole('button', { name: /Undo last move/ }).click();
  await expect(fail).toBeHidden();
  await expect(page.getByLabel('0 moves, par 7')).toBeVisible();
});

test('overweight boat sinks', async ({ page }) => {
  await open(page, /^Level 1: Two Daughters/);
  await page.keyboard.press('1');
  await page.keyboard.press('2');
  await expect(page.getByText(/low in the water/)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Crossing failed' })).toContainText('Too heavy', { timeout: 10_000 });
});

test('pause menu opens settings', async ({ page }) => {
  await open(page, /^Level 1: First Crossing/);
  await page.getByRole('button', { name: 'Pause' }).click();
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pause).toBeHidden();
});

test('Expert mode has a countdown and no undo; Classic undo costs a star', async ({ page }) => {
  await open(page, /^Level 1: Two Daughters/, 'Expert');
  await expect(page.getByTestId('hud')).toHaveAttribute('data-mode', 'expert');
  await expect(page.getByRole('button', { name: /Undo/ })).toHaveCount(0);
  await expect(page.getByLabel('Expert mode')).toBeVisible();

  await open(page, /^Level 1: Two Daughters/, 'Classic');
  await expect(page.getByRole('button', { name: 'Undo last move. Costs a star in Classic' })).toBeVisible();
});

test('world map: later worlds are fogged, Time Attack waits for 5 solved levels', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Play/ }).click();
  await expect(page.getByLabel('World 3: Witchwood Bayou. Locked')).toBeVisible();
  await expect(page.getByRole('button', { name: /Time Attack.*unlocks after solving 5 levels/ })).toBeVisible();
  await page.getByRole('button', { name: /^Level 1: / }).first().click();
  // Expert stays locked until the world is cleared in Classic
  await expect(page.getByRole('radio', { name: /^Expert\. Locked/ })).toBeVisible();
});

test('island level: choose a destination and land on the island', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('ferrytale.progress', JSON.stringify({ state: { levels: {}, seenRuleCards: ['pairs', 'weight', 'islands'], bestRun: 0 }, version: 2 }));
  });
  await page.goto('/?dev=1&play=w7-06');
  await ready(page);
  await snap(page, 'island');
  // board the farmer and the goat (digits count everyone at the boat's location)
  await page.keyboard.press('1');
  await page.keyboard.press('3');
  const where = page.getByRole('radiogroup', { name: 'Where to row' });
  await expect(where.getByRole('radio')).toHaveCount(2);
  await where.getByRole('radio', { name: /Gull Rock/ }).click();
  await expect(where.getByRole('radio', { name: /Gull Rock/ })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel(/^1 moves, par/)).toBeVisible();
  await ready(page);
  await snap(page, 'island-landed');
});
