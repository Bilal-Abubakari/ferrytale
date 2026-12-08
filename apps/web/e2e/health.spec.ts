import { expect, test } from '@playwright/test';

// Crash reports: uncaught errors become anonymous `client_error` events with
// query strings stripped, deduplicated per session.

type Ev = { name: string; props: Record<string, unknown> };

test('an uncaught error is reported once, as a client_error without its query string', async ({ page, request }) => {
  const up = await request.get('http://127.0.0.1:54321/auth/v1/health').then((r) => r.status() < 500).catch(() => false);
  test.skip(!up, 'local Supabase is not running');
  // events either wait in localStorage or have already been uploaded via log_events
  const uploaded: Ev[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/rpc/log_events')) uploaded.push(...((r.postDataJSON() as { batch: Ev[] }).batch ?? []));
  });
  await page.goto('/?dev=1');
  await page.evaluate(() => {
    for (let i = 0; i < 3; i++) setTimeout(() => { throw new Error('kaboom ?token=secret'); });
  });
  const reports = async () => {
    const queued = await page.evaluate(() => JSON.parse(localStorage.getItem('ferrytale.events') ?? '[]') as Ev[]);
    return [...queued, ...uploaded].filter((e) => e.name === 'client_error');
  };
  await expect.poll(reports, { timeout: 20_000 }).toEqual([expect.objectContaining({ props: expect.objectContaining({ message: 'kaboom ', where: 'window' }) })]);
});
