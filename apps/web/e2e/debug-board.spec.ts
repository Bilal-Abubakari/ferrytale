import { expect, test, type Page } from '@playwright/test';

const shots = process.env.SHOTS_DIR;
const snap = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/${test.info().project.name}-${name}.png`, fullPage: true });
};
const tapChar = (page: Page, name: RegExp) => page.getByRole('button', { name }).first().click();
const row = (page: Page, to: string) => page.getByRole('button', { name: new RegExp(`^Row to ${to}`) }).click();

test('complete World 1-1 with 3 stars', async ({ page }) => {
  await page.goto('/?board&level=w1-01');
  await expect(page.getByRole('heading', { name: /First Crossing/ })).toBeVisible();
  await snap(page, 'w1-01-start');
  await tapChar(page, /^goat/);
  await tapChar(page, /^Farmer Fern/);
  await snap(page, 'w1-01-boarded');
  await row(page, 'right');
  await tapChar(page, /^Farmer Fern/);
  await row(page, 'left');
  await tapChar(page, /^Farmer Fern/);
  await tapChar(page, /^wolf/);
  await row(page, 'right');
  const win = page.getByRole('dialog', { name: 'Level complete' });
  await expect(win).toContainText('★★★');
  await expect(win).toContainText('3 moves (par 3)');
  await snap(page, 'w1-01-win');
});

test('fail a level, then undo and retry', async ({ page }) => {
  await page.goto('/?board&level=w1-04');
  await tapChar(page, /^Farmer Fern/);
  await tapChar(page, /^cabbage/);
  // Chill-mode preview warns before the unsafe launch.
  await expect(page.getByText(/Chill preview → right: The wolf chases the goat/)).toBeVisible();
  await row(page, 'right');
  const fail = page.getByRole('dialog', { name: 'Crossing failed' });
  await expect(fail).toContainText('The wolf chases the goat');
  await snap(page, 'w1-04-fail');
  await fail.getByRole('button', { name: 'Undo last move' }).click();
  await expect(fail).toBeHidden();
  await expect(page.getByText('Moves 0')).toBeVisible();
  await page.getByRole('button', { name: /Hint/ }).click();
  await expect(page.getByText(/Next: take Farmer Fern \+ goat from left to right/)).toBeVisible();
});

test('weight gauge turns red before an overweight launch', async ({ page }) => {
  await page.goto('/?board&level=w2-01');
  await tapChar(page, /^Captain Hugo/);
  await tapChar(page, /^Pip/);
  await expect(page.locator('.boat')).toHaveClass(/bad/);
  await expect(page.getByText('⚖️ 120/80 kg')).toBeVisible();
  await snap(page, 'w2-01-overweight');
  await row(page, 'right');
  await expect(page.getByRole('dialog', { name: 'Crossing failed' })).toContainText('Too heavy');
});

test('keyboard play', async ({ page }) => {
  await page.goto('/?board&level=w1-01');
  await expect(page.getByRole('button', { name: /^goat/ })).toBeVisible();
  await page.locator('body').click({ position: { x: 2, y: 2 } });
  await page.keyboard.press('1'); // farmer
  await page.keyboard.press('3'); // goat (2nd remaining = wolf, list shifts) — goat is entity #3 on the bank
  await page.keyboard.press('Enter');
  await expect(page.getByText('Moves 1')).toBeVisible();
});
