import { expect, test } from '@playwright/test';

// Crash reports: uncaught errors become anonymous `client_error` events with
// query strings stripped, deduplicated per session.

test('an uncaught error is queued as a client_error without its query string', async ({ page, request }) => {
  const up = await request.get('http://127.0.0.1:54321/auth/v1/health').then((r) => r.status() < 500).catch(() => false);
  test.skip(!up, 'local Supabase is not running');
  await page.goto('/?dev=1');
  await page.evaluate(() => {
    localStorage.removeItem('ferrytale.events');
    for (let i = 0; i < 3; i++) setTimeout(() => { throw new Error('kaboom ?token=secret'); });
  });
  await expect
    .poll(async () => page.evaluate(() => (JSON.parse(localStorage.getItem('ferrytale.events') ?? '[]') as { name: string; props: { message: string } }[]).filter((e) => e.name === 'client_error')), { timeout: 10_000 })
    .toEqual([expect.objectContaining({ props: expect.objectContaining({ message: 'kaboom ', where: 'window' }) })]);
});
