// Called hourly by pg_cron with `Authorization: Bearer <CRON_SECRET>`.
// Sends "today's Daily Puzzle is waiting" to players whose local reminder hour
// is now and who haven't solved it yet. Expired subscriptions are removed.
import * as webpush from 'npm:web-push@4.0.0';
import { dailyPuzzle, dayDiff, utcDay } from '../_shared/game.js';
import { admin, handler, HttpError, json } from '../_shared/http.ts';

const EPOCH = '2026-12-01';

type Lang = 'en' | 'fr' | 'es';
const TEXT: Record<Lang, { title(n: number, cast: string): string; streak(d: number): string; fresh: string }> = {
  en: { title: (n, c) => `Daily #${n} is at the dock ${c}`, streak: (d) => `Keep your 🔥 ${d}-day streak going!`, fresh: 'A fresh puzzle, the same for everyone. Can you make par?' },
  fr: { title: (n, c) => `Le défi n° ${n} attend au quai ${c}`, streak: (d) => `Gardez votre série 🔥 de ${d} jour${d > 1 ? 's' : ''} !`, fresh: 'Une nouvelle énigme, la même pour tout le monde. Ferez-vous le par ?' },
  es: { title: (n, c) => `El reto n.º ${n} espera en el muelle ${c}`, streak: (d) => `¡Mantén tu racha 🔥 de ${d} día${d === 1 ? '' : 's'}!`, fresh: 'Un puzle nuevo, el mismo para todos. ¿Conseguirás el par?' },
};

Deno.serve(
  handler(async (req) => {
    const secret = Deno.env.get('CRON_SECRET');
    if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) throw new HttpError(401, 'Nope.');
    webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:hello@example.invalid', Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);
    const body = await req.json().catch(() => ({}));
    const now = typeof body.now === 'string' ? body.now : new Date().toISOString();
    const db = admin();
    const { data: due, error } = await db.rpc('due_push_reminders', { p_now: now });
    if (error) throw new HttpError(500, error.message);
    const day = utcDay(Date.parse(now));
    const n = dayDiff(EPOCH, day) + 1;
    const cast = [...new Set(dailyPuzzle(day).entities.map((e: { emoji: string }) => e.emoji))].slice(0, 4).join('');
    let sent = 0;
    let removed = 0;
    for (const s of (due ?? []) as { id: number; endpoint: string; p256dh: string; auth: string; streak: number; lang: Lang }[]) {
      const tx = TEXT[s.lang] ?? TEXT.en;
      const payload = JSON.stringify({
        title: tx.title(n, cast),
        body: s.streak > 0 ? tx.streak(s.streak) : tx.fresh,
        url: '/?open=daily&source=push',
        tag: `daily-${day}`,
      });
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 6 * 3600, urgency: 'normal' });
        sent++;
        await db.from('push_subscriptions').update({ last_sent_day: day }).eq('id', s.id);
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) {
          await db.from('push_subscriptions').delete().eq('id', s.id);
          removed++;
        } else console.error('push failed', code);
      }
    }
    return json(req, { ok: true, due: due?.length ?? 0, sent, removed });
  }),
);
