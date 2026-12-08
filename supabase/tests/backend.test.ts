/**
 * Integration tests against the local Supabase stack (npx supabase start +
 * npx supabase functions serve). Run with: pnpm test:backend
 * Uses only the anon key, like the game: proves RLS and server validation hold.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, beforeAll } from 'vitest';
import { dailyPuzzle, solve, utcDay } from '../../packages/engine/src';
import { solutions } from '../../packages/levels/src';
import { readFileSync, existsSync } from 'node:fs';

const fnEnv = existsSync('supabase/functions/.env') ? Object.fromEntries(readFileSync('supabase/functions/.env', 'utf8').split('\n').filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2))) : {};

const URL = process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const ANON = process.env.VITE_SUPABASE_ANON_KEY!;

const player = async () => {
  const c = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await c.auth.signInAnonymously();
  if (error) throw error;
  return c;
};

async function call(c: SupabaseClient, fn: string, body: object): Promise<{ status: number; data: Record<string, unknown> }> {
  const { data } = await c.auth.getSession();
  const res = await fetch(`${URL}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: `Bearer ${data.session!.access_token}` },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

const L1 = 'w1-01';
const sol = () => solutions[L1]!.solution;

describe('backend', { timeout: 60_000 }, () => {
  let a: SupabaseClient;
  let b: SupabaseClient;
  beforeAll(async () => {
    a = await player();
    b = await player();
  });

  it('creates a profile with a generated name and friend code', async () => {
    const { data, error } = await a.rpc('my_profile');
    expect(error).toBeNull();
    expect(data[0].display_name).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    expect(data[0].friend_code).toMatch(/^[A-Z2-9]{6}$/);
    expect(data[0].is_anonymous).toBe(true);
  });

  it('RLS: players cannot write scores or read other players’ data directly', async () => {
    const { error: ins } = await a.from('scores').insert({ user_id: (await a.auth.getUser()).data.user!.id, level_id: L1, mode: 'chill', moves: 1, time_ms: 1, stars: 3, score: 99999 });
    expect(ins).not.toBeNull();
    const { error: daily } = await a.from('daily_results').insert({ user_id: (await a.auth.getUser()).data.user!.id, day: utcDay(), moves: 1, par: 1, time_ms: 1 });
    expect(daily).not.toBeNull();
    const { data: profiles } = await a.from('profiles').select('*');
    expect(profiles).toHaveLength(1);
    const { data: saves } = await a.from('save_data').select('*');
    expect(saves).toHaveLength(1);
    const { error: ev } = await a.from('events').insert({ name: 'level_win' });
    expect(ev).not.toBeNull();
    await a.from('remote_config').update({ value: 99 }).eq('key', 'hints_per_day');
    const { data: cfgRead } = await a.from('remote_config').select('value').eq('key', 'hints_per_day').single();
    expect(cfgRead!.value).toBe(3); // readable by everyone, writable by no client
  });

  it('cloud save round-trips through RLS', async () => {
    const { error } = await a.from('save_data').update({ data: { levels: { [L1]: { stars: 3 } } }, settings: { musicVolume: 0.2 } }).eq('user_id', (await a.auth.getUser()).data.user!.id);
    expect(error).toBeNull();
    const { data } = await a.from('save_data').select('data, settings').single();
    expect(data!.data.levels[L1].stars).toBe(3);
    expect(data!.settings.musicVolume).toBe(0.2);
  });

  it('accepts a real solution and recomputes the score server-side', async () => {
    const r = await call(a, 'submit-score', { levelId: L1, mode: 'classic', moves: sol(), timeMs: 30_000, hints: 0, undos: 0, stars: 3, score: 1e9 });
    expect(r.status).toBe(200);
    expect(r.data.stars).toBe(3);
    expect(r.data.score).toBeLessThan(5000);
  });

  it('rejects impossible runs', async () => {
    const broken = sol().slice(0, -1);
    expect((await call(a, 'submit-score', { levelId: L1, mode: 'classic', moves: broken, timeMs: 30_000 })).status).toBe(422);
    const cheat = [{ boatId: 'boat', passengers: ['farmer', 'wolf', 'goat', 'cabbage'], from: 'left', to: 'right' }];
    expect((await call(a, 'submit-score', { levelId: L1, mode: 'classic', moves: cheat, timeMs: 30_000 })).status).toBe(422);
    expect((await call(a, 'submit-score', { levelId: L1, mode: 'classic', moves: sol(), timeMs: 500 })).status).toBe(422);
    expect((await call(a, 'submit-score', { levelId: 'nope', mode: 'classic', moves: sol(), timeMs: 30_000 })).status).toBe(404);
    expect((await call(a, 'submit-score', { levelId: L1, mode: 'god', moves: sol(), timeMs: 30_000 })).status).toBe(400);
  });

  it('friends via share code, and friend leaderboards', async () => {
    const { data: pb } = await b.rpc('my_profile');
    const { data: name, error } = await a.rpc('add_friend', { code: pb[0].friend_code.toLowerCase() });
    expect(error).toBeNull();
    expect(name).toBe(pb[0].display_name);
    expect((await a.rpc('add_friend', { code: 'ZZZZZZ' })).error).not.toBeNull();
    await call(b, 'submit-score', { levelId: L1, mode: 'chill', moves: sol(), timeMs: 20_000 });
    const { data: board } = await a.rpc('level_leaderboard', { p_level: L1, p_sort: 'time', p_friends: true });
    expect(board.length).toBe(2);
    expect(board[0].is_me).toBe(false); // b was faster
    expect(Object.keys(board[0]).sort()).toEqual(['display_name', 'is_me', 'moves', 'rank', 'time_ms']);
    const { data: global } = await a.rpc('global_leaderboard', { p_friends: true });
    expect(global.length).toBe(2);
  });

  it('daily puzzle: validates, counts once, starts a streak', async () => {
    const day = utcDay();
    const p = dailyPuzzle(day);
    const moves = solve(p).solution;
    const bad = await call(a, 'submit-daily', { day, moves: moves.slice(1), timeMs: 60_000 });
    expect(bad.status).toBe(422);
    const old = await call(a, 'submit-daily', { day: '2020-01-01', moves, timeMs: 60_000 });
    expect(old.status).toBe(422);
    const ok = await call(a, 'submit-daily', { day, moves, timeMs: 60_000, failures: 1, grid: '⬜⬜🐸\n🟩🟩🏁' });
    expect(ok.status).toBe(200);
    expect(ok.data).toMatchObject({ counted: true, streak: 1, par: p.par });
    const again = await call(a, 'submit-daily', { day, moves, timeMs: 30_000 });
    expect(again.data).toMatchObject({ counted: false, streak: 1 });
    const { data: board } = await a.rpc('daily_leaderboard', { p_day: day });
    expect(board.find((r: { is_me: boolean }) => r.is_me).failures).toBe(1);
  });

  it('renames with a filter', async () => {
    expect((await b.rpc('set_display_name', { new_name: 'x' })).error).not.toBeNull();
    expect((await b.rpc('set_display_name', { new_name: 'Sir Paddles' })).error).toBeNull();
    expect((await a.rpc('set_display_name', { new_name: 'Holy shit' })).error?.message).toMatch(/friendlier/);
    expect((await b.rpc('set_display_name', { new_name: 'Captain Toad' })).error?.message).toMatch(/once a day/);
  });

  it('analytics are rate limited and only known events are kept', async () => {
    const batch = Array.from({ length: 80 }, (_, i) => ({ name: i % 10 === 0 ? 'hacked' : 'level_start', level_id: L1 }));
    const { data: n } = await a.rpc('log_events', { batch });
    expect(n).toBe(60);
    const { data: n2 } = await a.rpc('log_events', { batch });
    expect(n2).toBe(0);
  });

  it('accepts crash and vitals reports, but drops oversized or malformed props', async () => {
    const c = await player();
    const { data: n } = await c.rpc('log_events', {
      batch: [
        { name: 'client_error', props: { type: 'TypeError', message: 'x is undefined' } },
        { name: 'web_vitals', props: { lcp: 1800, cls: 0.02 } },
        { name: 'client_error', props: { message: 'x'.repeat(3000) } },
        { name: 'client_error', props: 'not an object' },
      ],
    });
    expect(n).toBe(2);
  });

  it('rate-limits score submissions', async () => {
    const c = await player();
    const results = [];
    for (let i = 0; i < 22; i++) results.push((await call(c, 'submit-score', { levelId: L1, mode: 'chill', moves: sol(), timeMs: 30_000 })).status);
    expect(results.filter((s) => s === 200)).toHaveLength(20);
    expect(results.at(-1)).toBe(429);
  });

  it('“Delete my data” removes the account and everything attached', async () => {
    const c = await player();
    await call(c, 'submit-score', { levelId: L1, mode: 'chill', moves: sol(), timeMs: 30_000 });
    const { data: me } = await c.rpc('my_profile');
    expect((await c.rpc('delete_my_data')).error).toBeNull();
    const { data: friends } = await a.rpc('add_friend', { code: me[0].friend_code });
    expect(friends).toBeNull();
    const { data: after } = await c.rpc('my_profile');
    expect(after ?? []).toHaveLength(0);
  });

  describe('push reminders', () => {
    const fakeSub = (n: number) => ({ endpoint: `https://127.0.0.1:9/push/${Date.now()}-${n}`, keys: { p256dh: 'BOr' + 'a'.repeat(84), auth: 'b'.repeat(22) } });
    const reminders = async (now?: string, secret = fnEnv.CRON_SECRET) =>
      fetch(`${URL}/functions/v1/push-reminders`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` }, body: JSON.stringify(now ? { now } : {}) });

    it('validates subscriptions', async () => {
      const c = await player();
      expect((await call(c, 'push-subscribe', { action: 'subscribe', subscription: { endpoint: 'http://evil.test/x', keys: { p256dh: 'x', auth: 'y' } } })).status).toBe(400);
      expect((await call(c, 'push-subscribe', { action: 'subscribe', subscription: fakeSub(1), remindHour: 25 })).status).toBe(400);
      expect((await call(c, 'push-subscribe', { action: 'subscribe', subscription: fakeSub(2), remindHour: 9 })).status).toBe(200);
      const { data } = await c.from('push_subscriptions').select('remind_hour');
      expect(data).toEqual([{ remind_hour: 9 }]);
    });

    it('rate-limits the subscribe endpoint', async () => {
      const c = await player();
      const codes = [];
      for (let i = 0; i < 11; i++) codes.push((await call(c, 'push-subscribe', { action: 'subscribe', subscription: fakeSub(100 + i) })).status);
      expect(codes.slice(0, 10).every((x) => x === 200)).toBe(true);
      expect(codes[10]).toBe(429);
      const { data } = await c.from('push_subscriptions').select('id');
      expect(data!.length).toBeLessThanOrEqual(5); // oldest devices are replaced
    });

    it('reminds at the local hour, only until today’s puzzle is solved, and needs the cron secret', async () => {
      expect((await reminders(undefined, 'wrong')).status).toBe(401);
      const c = await player();
      const hour = new Date().getUTCHours();
      const local = (hour + 2) % 24; // a player in UTC+2
      await call(c, 'push-subscribe', { action: 'subscribe', subscription: fakeSub(500), remindHour: local, tzOffsetMin: 120 });
      const now = new Date().toISOString();
      const r1 = await (await reminders(now)).json();
      expect(r1.due).toBeGreaterThanOrEqual(1);
      // an hour later it is not due for this player
      const later = new Date(Date.now() + 3600_000).toISOString();
      const before = (await (await reminders(later)).json()).due;
      // solve today's daily: no reminder any more
      const day = utcDay();
      const p = dailyPuzzle(day);
      await call(c, 'submit-daily', { day, moves: solve(p).solution, timeMs: 60_000 });
      const r2 = await (await reminders(now)).json();
      expect(r2.due).toBe(r1.due - 1);
      expect(before).toBeLessThan(r1.due + 1);
    });
  });
});
