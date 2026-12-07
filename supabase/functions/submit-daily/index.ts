// POST { day, moves: Move[], timeMs, hints, failures, grid }
// The Daily Puzzle is regenerated here from the date, so everyone, client and
// server, plays the same seeded puzzle. One result per player per UTC day;
// a win extends the streak (one free streak freeze per week).
import { dailyPuzzle, dayDiff, replay, utcDay } from '../_shared/game.js';
import { admin, handler, HttpError, int, json, MIN_MS_PER_MOVE, parseMoves, playerOf } from '../_shared/http.ts';

/** Monday (UTC) of the week a day falls in. */
function weekStart(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - dow * 86_400_000).toISOString().slice(0, 10);
}

Deno.serve(
  handler(async (req) => {
    const db = admin();
    const user = await playerOf(req, db);
    const body = await req.json().catch(() => {
      throw new HttpError(400, 'Bad JSON.');
    });
    const today = utcDay();
    // a few minutes of grace for a puzzle finished right at midnight UTC
    const yesterdayGrace = utcDay(Date.now() - 10 * 60 * 1000);
    if (body.day !== today && body.day !== yesterdayGrace) throw new HttpError(422, 'That daily puzzle has closed.');
    const day: string = body.day;
    const moves = parseMoves(body.moves);
    const timeMs = int(body.timeMs, 1, 24 * 3600 * 1000, 'time');
    const hints = int(body.hints ?? 0, 0, 99, 'hint count');
    const failures = int(body.failures ?? 0, 0, 999, 'failure count');
    const grid = typeof body.grid === 'string' ? body.grid.slice(0, 600) : '';

    const puzzle = dailyPuzzle(day);
    const result = replay(puzzle, moves);
    if (result.outcome !== 'won') throw new HttpError(422, 'That run does not get everyone across.');
    if (timeMs < moves.length * MIN_MS_PER_MOVE) throw new HttpError(422, 'That was faster than a boat can row.');

    // first result of the day is the one that counts
    const { data: existing } = await db.from('daily_results').select('*').eq('user_id', user.id).eq('day', day).maybeSingle();
    if (!existing) {
      const { error } = await db.from('daily_results').insert({ user_id: user.id, day, moves: moves.length, par: puzzle.par, time_ms: timeMs, hints, failures, grid });
      if (error) throw new HttpError(500, error.message);
    }

    // streak
    const { data: p, error: pe } = await db.from('profiles').select('streak_current, streak_best, last_daily_day, freezes_available, freeze_refill_week').eq('id', user.id).single();
    if (pe || !p) throw new HttpError(500, pe?.message ?? 'No profile.');
    const week = weekStart(day);
    let freezes = p.freeze_refill_week && p.freeze_refill_week >= week ? p.freezes_available : 1;
    let streak = p.streak_current;
    let usedFreeze = false;
    if (!existing) {
      const last: string | null = p.last_daily_day;
      const gap = last ? dayDiff(last, day) : null;
      if (gap === null) streak = 1;
      else if (gap <= 0) {
        /* already counted */
      } else if (gap === 1) streak += 1;
      else if (gap - 1 <= freezes) {
        freezes -= gap - 1;
        usedFreeze = true;
        streak += 1;
      } else streak = 1;
      const best = Math.max(p.streak_best, streak);
      const { error } = await db
        .from('profiles')
        .update({ streak_current: streak, streak_best: best, last_daily_day: gap !== null && gap <= 0 ? last : day, freezes_available: freezes, freeze_refill_week: week })
        .eq('id', user.id);
      if (error) throw new HttpError(500, error.message);
      p.streak_best = best;
    }

    return json(req, {
      ok: true,
      counted: !existing,
      par: puzzle.par,
      moves: moves.length,
      streak,
      streakBest: p.streak_best,
      usedFreeze,
      freezes,
    });
  }),
);
