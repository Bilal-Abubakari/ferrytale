// POST { levelId, mode, moves: Move[], timeMs, hints, undos }
// Re-simulates the move list with the game engine, rejects impossible runs,
// recomputes stars and score server-side and stores the result. Ranks come from
// the level_leaderboard() SQL function, so there is one ranking rule.
import { levelFor, replay, scoreRun } from '../_shared/game.js';
import { admin, handler, HttpError, int, json, MIN_MS_PER_MOVE, parseMoves, playerOf, rateLimit } from '../_shared/http.ts';

const MODES = ['chill', 'classic', 'expert'] as const;

Deno.serve(
  handler(async (req) => {
    const db = admin();
    const user = await playerOf(req, db);
    const body = await req.json().catch(() => {
      throw new HttpError(400, 'Bad JSON.');
    });
    const found = typeof body.levelId === 'string' ? levelFor(body.levelId) : undefined;
    if (!found) throw new HttpError(404, 'Unknown level.');
    const mode = MODES.find((m) => m === body.mode);
    if (!mode) throw new HttpError(400, 'Bad mode.');
    const moves = parseMoves(body.moves);
    const timeMs = int(body.timeMs, 1, 6 * 3600 * 1000, 'time');
    const hints = int(body.hints ?? 0, 0, 99, 'hint count');
    const undos = int(body.undos ?? 0, 0, 999, 'undo count');
    await rateLimit(db, 'scores', user.id, 20, 60);

    const result = replay(found.level, moves);
    if (result.outcome !== 'won') throw new HttpError(422, 'That run does not get everyone across.');
    if (timeMs < moves.length * MIN_MS_PER_MOVE) throw new HttpError(422, 'That was faster than a boat can row.');
    const { stars, score } = scoreRun(found.level, found.par, { moves: moves.length, hintsUsed: hints, undos, timeSec: timeMs / 1000, mode });

    const { error } = await db.from('scores').insert({
      user_id: user.id,
      level_id: body.levelId,
      mode,
      moves: moves.length,
      time_ms: timeMs,
      hints,
      stars,
      score: score.total,
    });
    if (error) throw new HttpError(500, error.message);

    return json(req, { ok: true, stars, score: score.total, moves: moves.length, par: found.par });
  }),
);
