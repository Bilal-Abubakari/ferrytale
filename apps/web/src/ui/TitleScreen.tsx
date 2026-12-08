import { utcDay } from '@ferrytale/engine';
import { motion } from 'framer-motion';
import { useCloud } from '../meta/cloud';
import { useRemoteConfig } from '../meta/remoteConfig';
import { useProgress } from '../state/progress';
import { InstallButton } from './PwaBanners';
import { useT } from '../i18n/i18n';

const LETTERS = 'Ferrytale'.split('');

export function TitleScreen({ onPlay, onDaily, onBoards, onProfile, onPrivacy }: { onPlay(): void; onDaily(): void; onBoards(): void; onProfile(): void; onPrivacy(): void }) {
  const dailyOn = useRemoteConfig((c) => c.daily_enabled);
  const boardsOn = useRemoteConfig((c) => c.leaderboards_enabled);
  const banner = useRemoteConfig((c) => c.event_banner);
  const doneToday = useProgress((s) => !!s.daily[utcDay()]);
  const streak = useProgress((s) => s.streak.current);
  const sync = useCloud((s) => s.status);
  const t = useT();
  return (
    <motion.div
      className="safe-top safe-bottom absolute inset-0 flex flex-col items-center justify-between px-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: -20 }}
    >
      <div className="mt-[10vh] text-center">
        <h1 className="flex justify-center text-[clamp(56px,16vw,112px)] leading-none font-bold text-paper drop-shadow-[0_5px_0_rgba(36,50,59,0.35)]" aria-label="Ferrytale">
          {LETTERS.map((ch, i) => (
            <motion.span
              key={i}
              aria-hidden
              initial={{ y: -60, opacity: 0, rotate: -10 }}
              animate={{ y: [0, -6, 0], opacity: 1, rotate: 0 }}
              transition={{
                y: { duration: 2.6, repeat: Infinity, ease: 'easeInOut', delay: 0.6 + i * 0.12 },
                opacity: { delay: i * 0.05 },
                rotate: { type: 'spring', stiffness: 300, damping: 12, delay: i * 0.05 },
              }}
              className="inline-block"
              style={{ WebkitTextStroke: '3px #24323b', paintOrder: 'stroke fill' }}
            >
              {ch}
            </motion.span>
          ))}
        </h1>
        <motion.p
          className="mt-3 text-xl font-semibold text-ink/80"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7 }}
        >
          {t('title.tagline')}
        </motion.p>
      </div>
      <motion.div
        className="mb-[8vh] flex flex-col items-center gap-3"
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.9 }}
      >
        <button className="btn btn-sun animate-pulse-ring min-w-[220px] text-2xl" style={{ minHeight: 68 }} onClick={onPlay} autoFocus>
          ⛵ {t('title.play')}
        </button>
        <div className="flex gap-2">
          {dailyOn && (
            <button className="btn btn-cream relative" onClick={onDaily} aria-label={t('title.dailyLabel', { solved: doneToday ? t('title.solvedToday') : '', n: streak })}>
              📅 {t('title.daily')}
              {!doneToday && <span className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full bg-coral ring-2 ring-paper" />}
              {streak > 0 && <span className="ml-1 text-sm">🔥{streak}</span>}
            </button>
          )}
          {boardsOn && (
            <button className="btn btn-icon" onClick={onBoards} aria-label={t('title.leaderboards')}>
              🏆
            </button>
          )}
          <button className="btn btn-icon" onClick={onProfile} aria-label={t('title.profile')}>
            🧭
          </button>
        </div>
        {banner && <p className="chip">{banner}</p>}
        <InstallButton />
        <button className="text-sm font-semibold text-ink/70 underline" onClick={onPrivacy}>
          {t('title.privacy')}
          {sync === 'online' ? ` · ☁️ ${t('title.synced')}` : ''}
        </button>
      </motion.div>
    </motion.div>
  );
}
