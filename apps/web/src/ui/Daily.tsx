/**
 * The Daily Puzzle: one seeded, solver-verified puzzle a day (00:00 UTC), the
 * same for everyone, with its own leaderboard, a streak (with one free freeze
 * a week) and a spoiler-free emoji grid to share.
 */
import { DAILY_EPOCH, dailyPuzzle, dayDiff, utcDay, type GeneratedLevel } from '@ferrytale/engine';
import { useEffect, useMemo, useState } from 'react';
import { audio } from '../audio/audio';
import { cloudEnabled, dailyBoard, useCloud, type DailyRow } from '../meta/cloud';
import { useProgress, type DailyRecord } from '../state/progress';
import { useSession, type Level } from '../state/session';
import { ReminderControl } from './ReminderControl';
import { fmtTime, OfflineNote, Sheet, Tabs } from './Sheet';
import { t, useI18n, useT } from '../i18n/i18n';

const useI18nLocale = () => useI18n.getState().locale;

const ARCHETYPE_ICON: Record<GeneratedLevel['archetype'], string> = { meadow: '🌾', harbor: '⚓', bayou: '🧙‍♀️', castle: '👑', lantern: '🏮' };
const archetypeLabel = (a: GeneratedLevel['archetype']) => `${ARCHETYPE_ICON[a]} ${t(`daily.arch.${a}`)}`;

const puzzleCache = new Map<string, GeneratedLevel>();
export function todaysPuzzle(day = utcDay()): GeneratedLevel {
  if (!puzzleCache.has(day)) puzzleCache.set(day, dailyPuzzle(day));
  return puzzleCache.get(day)!;
}
export const dailyNumber = (day: string) => dayDiff(DAILY_EPOCH, day) + 1;

export function startDaily(): void {
  const day = utcDay();
  useSession.getState().start(todaysPuzzle(day) as unknown as Level, {
    mode: 'classic',
    daily: { day, number: dailyNumber(day), attempts: [], failures: 0, usedMs: 0, hints: 0 },
  });
}

export function shareText(day: string, r: Pick<DailyRecord, 'moves' | 'par' | 'timeMs' | 'grid'>, streak: number): string {
  return [`Ferrytale Daily #${dailyNumber(day)} ⛵`, `${r.moves}/${r.par} moves · ${fmtTime(r.timeMs)}${streak > 1 ? ` · 🔥${streak}` : ''}`, r.grid, location.origin + location.pathname].join('\n');
}

export async function share(text: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ text });
      useProgress.getState().bump((s) => ({ sharedResults: s.sharedResults + 1 }));
      return 'shared';
    }
    await navigator.clipboard.writeText(text);
    useProgress.getState().bump((s) => ({ sharedResults: s.sharedResults + 1 }));
    return 'copied';
  } catch {
    return 'failed';
  }
}

function useCountdown() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const next = Date.parse(`${utcDay(now)}T00:00:00Z`) + 86_400_000;
  const s = Math.max(0, Math.floor((next - now) / 1000));
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m ${String(s % 60).padStart(2, '0')}s`;
}

export function DailyScreen({ onPlay, onBack }: { onPlay(): void; onBack(): void }) {
  const day = utcDay();
  const p = useMemo(() => todaysPuzzle(day), [day]);
  const done = useProgress((s) => s.daily[day]);
  const streak = useProgress((s) => s.streak);
  const countdown = useCountdown();
  const [shared, setShared] = useState('');
  const cast = [...new Set(p.entities.map((e) => e.emoji))].join(' ');
  useT();
  return (
    <Sheet title={t('daily.number', { n: dailyNumber(day) })} label={t('daily.label')} onBack={onBack}>
      <div className="text-center">
        <p className="text-sm font-semibold text-ink-soft">{new Date(`${day}T12:00:00Z`).toLocaleDateString(useI18nLocale(), { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })}</p>
        <p className="mt-2 text-4xl tracking-wide" aria-label={t('daily.cast')}>
          {cast}
        </p>
        <p className="mt-2 font-semibold">{archetypeLabel(p.archetype)}</p>
        <p className="text-sm text-ink-soft">
          {t('daily.par', { n: p.par, seats: p.boats[0]!.seats })}
        </p>
        <div className="mt-3 flex justify-center gap-2">
          <span className="chip" aria-label={t('daily.streak', { n: streak.current })}>
            🔥 {t('daily.streakChip', { n: streak.current })}
          </span>
          <span className="chip" title={t('daily.freezeHelp')}>
            🧊 {t('daily.freezeChip', { n: streak.freezes })}
          </span>
          <span className="chip">🏅 {t('daily.best', { n: streak.best })}</span>
        </div>
        {done ? (
          <div className="mt-4 rounded-2xl bg-leaf/10 p-3">
            <p className="font-bold">{t('daily.solved', { n: done.moves, time: fmtTime(done.timeMs) })}</p>
            <pre className="mt-2 font-sans text-xl leading-tight whitespace-pre-wrap" aria-label={t('daily.grid')}>
              {done.grid}
            </pre>
            <button
              className="btn btn-sun mt-3 w-full"
              onClick={async () => {
                audio.play('tap');
                const r = await share(shareText(day, done, streak.current));
                setShared(r === 'copied' ? t('share.copied') : r === 'shared' ? t('share.shared') : t('share.failed'));
              }}
            >
              📣 {t('share.result')}
            </button>
            {shared && <p className="mt-1 text-sm text-ink-soft" role="status">{shared}</p>}
            <p className="mt-2 text-sm text-ink-soft">{t('daily.next', { time: countdown })}</p>
          </div>
        ) : (
          <p className="mt-3 text-sm text-ink-soft">{t('daily.about')}</p>
        )}
        <button className={`btn mt-3 w-full text-xl ${done ? 'btn-cream' : 'btn-leaf'}`} style={{ minHeight: 60 }} onClick={onPlay} autoFocus>
          {done ? `⟲ ${t('daily.playAgain')}` : `⛵ ${t('daily.play')}`}
        </button>
        <div className="mt-3">
          <ReminderControl compact />
        </div>
      </div>
      <DailyBoard day={day} />
    </Sheet>
  );
}

export function DailyBoard({ day }: { day: string }) {
  const [friends, setFriends] = useState<'all' | 'friends'>('all');
  const [rows, setRows] = useState<DailyRow[] | null>(null);
  const [err, setErr] = useState('');
  const status = useCloud((s) => s.status);
  const mine = useProgress((s) => s.daily[day]);
  useT();
  useEffect(() => {
    if (!cloudEnabled) return;
    setRows(null);
    dailyBoard(day, friends === 'friends')
      .then(setRows)
      .catch((e) => setErr(String(e.message ?? e)));
  }, [day, friends, status, mine]);
  return (
    <section className="mt-5" aria-label={t('daily.captains')}>
      <h3 className="mb-2 text-lg font-bold">{t('daily.captains')}</h3>
      {!cloudEnabled ? (
        <OfflineNote />
      ) : (
        <>
          <Tabs tabs={[['all', t('board.everyone')], ['friends', t('board.friends')]]} value={friends} onChange={setFriends} />
          <BoardTable
            empty={err || (rows === null ? t('common.loading') : friends === 'friends' ? t('daily.noFriends') : t('daily.beFirst'))}
            rows={(rows ?? []).map((r) => ({ rank: r.rank, name: r.display_name, me: r.is_me, cells: [`${r.moves}/${r.par}`, r.failures ? `💥${r.failures}` : '✨', fmtTime(r.time_ms)] }))}
            headers={[t('board.moves'), t('board.tries'), t('board.time')]}
          />
        </>
      )}
    </section>
  );
}

export function BoardTable({ rows, headers, empty }: { rows: { rank: number; name: string; me: boolean; cells: string[] }[]; headers: string[]; empty: string }) {
  if (!rows.length) return <p className="py-4 text-center text-ink-soft">{empty}</p>;
  return (
    <table className="w-full text-left text-[15px]">
      <thead>
        <tr className="text-xs text-ink-soft uppercase">
          <th className="w-10 py-1">#</th>
          <th className="py-1">{t('board.captain')}</th>
          {headers.map((h) => (
            <th key={h} className="py-1 text-right">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={`${r.rank}-${r.name}`} className={r.me ? 'bg-sun/30 font-bold' : ''}>
            <td className="rounded-l-lg py-1.5 pl-1">{r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}</td>
            <td className="py-1.5">
              {r.name}
              {r.me && ` ${t('common.you')}`}
            </td>
            {r.cells.map((c, i) => (
              <td key={i} className={`py-1.5 text-right ${i === r.cells.length - 1 ? 'rounded-r-lg pr-1' : ''}`}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
