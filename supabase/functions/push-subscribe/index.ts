// POST { action: 'subscribe', subscription: PushSubscriptionJSON, remindHour, tzOffsetMin }
//    | { action: 'unsubscribe', endpoint }
// Rate-limited: 10 calls an hour per player.
import { admin, handler, HttpError, int, json, playerOf, rateLimit } from '../_shared/http.ts';

Deno.serve(
  handler(async (req) => {
    const db = admin();
    const user = await playerOf(req, db);
    const body = await req.json().catch(() => {
      throw new HttpError(400, 'Bad JSON.');
    });
    await rateLimit(db, 'push_subscribe_log', user.id, 10, 3600);
    await db.from('push_subscribe_log').insert({ user_id: user.id });

    if (body.action === 'unsubscribe') {
      if (typeof body.endpoint !== 'string') throw new HttpError(400, 'Bad endpoint.');
      await db.from('push_subscriptions').delete().eq('user_id', user.id).eq('endpoint', body.endpoint);
      return json(req, { ok: true });
    }
    if (body.action !== 'subscribe') throw new HttpError(400, 'Bad action.');
    const sub = body.subscription ?? {};
    const endpoint = sub.endpoint;
    const p256dh = sub.keys?.p256dh;
    const auth = sub.keys?.auth;
    if (typeof endpoint !== 'string' || !/^https:\/\/[^\s]+$/.test(endpoint) || endpoint.length > 1000) throw new HttpError(400, 'Bad endpoint.');
    if (typeof p256dh !== 'string' || typeof auth !== 'string' || p256dh.length > 200 || auth.length > 100) throw new HttpError(400, 'Bad keys.');
    const remind_hour = int(body.remindHour ?? 18, 0, 23, 'hour');
    const tz_offset_min = int(body.tzOffsetMin ?? 0, -840, 840, 'time zone');
    const lang = ['en', 'fr', 'es'].includes(body.lang) ? body.lang : 'en';
    // one player may have a few devices, but cap it
    const { count } = await db.from('push_subscriptions').select('id', { count: 'exact', head: true }).eq('user_id', user.id);
    if ((count ?? 0) >= 5) {
      const { data: oldest } = await db.from('push_subscriptions').select('id').eq('user_id', user.id).order('created_at').limit(1);
      if (oldest?.[0]) await db.from('push_subscriptions').delete().eq('id', oldest[0].id);
    }
    const { error } = await db
      .from('push_subscriptions')
      .upsert({ user_id: user.id, endpoint, p256dh, auth, remind_hour, tz_offset_min, lang }, { onConflict: 'endpoint' });
    if (error) throw new HttpError(500, error.message);
    return json(req, { ok: true });
  }),
);
