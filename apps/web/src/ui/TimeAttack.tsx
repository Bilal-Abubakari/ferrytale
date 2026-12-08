import { levels } from '@ferrytale/levels';
import { motion } from 'framer-motion';
import { audio } from '../audio/audio';
import { gameConfig } from '../game.config';
import { useProgress, type LevelRecord } from '../state/progress';
import { useSession, type Run } from '../state/session';
import { levelText, t, useT } from '../i18n/i18n';

/** Levels the player has solved (any mode), in play order. */
export const solvedIds = (records: Record<string, LevelRecord>) => levels.filter((l) => records[l.id]).map((l) => l.id);

/** Five random solved levels, easiest first so the run builds up. */
export function pickRunIds(records: Record<string, LevelRecord>): string[] {
  const pool = solvedIds(records);
  const picked: string[] = [];
  while (picked.length < Math.min(gameConfig.timeAttack.levels, pool.length)) {
    const id = pool[Math.floor(Math.random() * pool.length)]!;
    if (!picked.includes(id)) picked.push(id);
  }
  const order = (id: string) => levels.findIndex((l) => l.id === id);
  return picked.sort((a, b) => order(a) - order(b));
}

export function startTimeAttack(): boolean {
  const ids = pickRunIds(useProgress.getState().levels);
  if (ids.length < gameConfig.timeAttack.minSolved) return false;
  useSession.getState().startRun(ids);
  return true;
}

export function RunOverlay({ run, onExit }: { run: Run; onExit(): void }) {
  const best = useProgress((s) => s.bestRun);
  useT();
  const done = run.over === 'done';
  const bonus = done ? Math.max(0, Math.round((run.limitSec - run.usedSec) * gameConfig.timeAttack.pointsPerSecondLeft)) : 0;
  const total = run.scores.reduce((a, b) => a + b, 0) + bonus;
  const isBest = done && total >= best && total > 0;
  return (
    <motion.div
      className="pointer-events-auto absolute inset-0 z-20 grid place-items-center bg-ink/35 p-5 backdrop-blur-[2px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label={t('run.label')}
    >
      <motion.div className="panel w-full max-w-sm" initial={{ scale: 0.7, y: 40 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 22 }}>
        <div className="text-6xl">{done ? '🏁' : '⏰'}</div>
        <h2 className="mt-1 text-3xl font-bold">{done ? t('run.done') : t('fail.title.timeout')}</h2>
        <p className="text-ink-soft">
          {t('run.crossed', { n: run.scores.length, total: run.ids.length })}
        </p>
        <table className="mx-auto mt-3 w-full max-w-[240px] text-left text-[15px]">
          <tbody>
            {run.scores.map((s, i) => (
              <tr key={i}>
                <td className="py-0.5 text-ink-soft">{levelText(levels.find((l) => l.id === run.ids[i])!, 'title')}</td>
                <td className="py-0.5 text-right font-semibold">+{s.toLocaleString()}</td>
              </tr>
            ))}
            {done && (
              <tr>
                <td className="py-0.5 text-ink-soft">{t('run.bonus')}</td>
                <td className="py-0.5 text-right font-semibold">+{bonus.toLocaleString()}</td>
              </tr>
            )}
            <tr className="border-t-2 border-ink/10">
              <td className="pt-1 font-bold">{t('run.total')}</td>
              <td className="pt-1 text-right text-xl font-bold">{total.toLocaleString()}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-2 text-sm text-ink-soft">{isBest ? `🏆 ${t('run.newBest')}` : t('run.best', { n: best.toLocaleString() })}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            className="btn btn-sun"
            autoFocus
            onClick={() => {
              audio.play('tap');
              startTimeAttack();
            }}
          >
            ⏱ {t('run.again')}
          </button>
          <button className="btn btn-cream" onClick={onExit}>
            🗺 {t('run.map')}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
