import type { Failure } from '@ferrytale/engine';
import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { useEffect, useState, type ReactNode } from 'react';
import { audio } from '../audio/audio';
import { useProgress, type Mode } from '../state/progress';

export const MODE_LABEL = (): Record<Mode, string> => ({ chill: t('mode.chill'), classic: t('mode.classic'), expert: t('mode.expert') });
export const MODE_ICON: Record<Mode, string> = { chill: '🌿', classic: '⭐', expert: '🔥' };
import { useSession, type Level, type WinInfo } from '../state/session';
import { useSettings, type QualitySetting } from '../state/settings';
import { emojiLookup, ruleCardFor } from './RuleCards';
import { ACHIEVEMENTS, achievementTitle } from '../meta/achievements';
import { share, shareText } from './Daily';
import { ReminderControl } from './ReminderControl';
import { failureMessage } from './failures';
import { levelText, LOCALES, t, useI18n, useT, type Locale } from '../i18n/i18n';

function Backdrop({ children, label }: { children: ReactNode; label: string }) {
  return (
    <motion.div
      className="pointer-events-auto absolute inset-0 z-20 grid place-items-center bg-ink/35 p-5 backdrop-blur-[2px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <motion.div
        className="panel w-full max-w-sm"
        initial={{ scale: 0.7, y: 40 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.8, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 22 }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

const FAIL_ART: Record<string, string> = {
  chase: '💨',
  munch: '😋',
  peck: '🪶',
  bark: '🗯️',
  swoop: '🪽',
  sink: '🛟',
  frog: '🐸',
  lanternOut: '🕯️',
  scold: '👮',
  sulk: '😤',
  timeout: '⏰',
};

export function FailOverlay({ failures, level, canUndo }: { failures: Failure[]; level: Level; canUndo: boolean }) {
  useT();
  const s = useSession.getState();
  const noUndo = useSession((x) => x.mode === 'expert' || !!x.run);
  const timedOut = failures[0]!.effect === 'timeout';
  const effect = failures[0]!.effect;
  const art = { emoji: FAIL_ART[effect] ?? '💥', title: FAIL_ART[effect] ? t(`fail.title.${effect}` as 'fail.title.chase') : t('fail.title.oops') };
  const messages = [...new Set(failures.map((f) => failureMessage(level, f)))];
  return (
    <Backdrop label={t('fail.label')}>
      <motion.div className="text-7xl" initial={{ rotate: -20, scale: 0 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 10 }}>
        {art.emoji}
      </motion.div>
      <h2 className="mt-2 text-3xl font-bold">{art.title}</h2>
      {messages.map((m) => (
        <p key={m} className="mt-2 text-lg leading-snug text-ink/85">
          {m}
        </p>
      ))}
      <div className="mt-5 flex flex-col gap-2">
        <button className="btn btn-sun text-xl" style={{ minHeight: 60 }} onClick={s.restart} autoFocus>
          ⟲ {t('fail.retry')}
        </button>
        {canUndo && !timedOut && !noUndo && (
          <button className="btn btn-cream" onClick={s.undo}>
            ↶ {t('fail.undo')}
          </button>
        )}
      </div>
    </Backdrop>
  );
}

function CountUp({ to, delay = 0 }: { to: number; delay?: number }) {
  const v = useMotionValue(0);
  const text = useTransform(v, (x) => Math.round(x).toLocaleString());
  useEffect(() => {
    const c = animate(v, to, { duration: 1.1, delay, ease: 'easeOut' });
    return () => c.stop();
  }, [to, delay, v]);
  return <motion.span>{text}</motion.span>;
}

export function WinOverlay({
  win,
  hasNext,
  onNext,
  onReplay,
  onLevels,
}: {
  win: WinInfo;
  hasNext: boolean;
  onNext(): void;
  onReplay(): void;
  onLevels(): void;
  undos: number;
}) {
  useT();
  const [shown, setShown] = useState(0);
  const [shared, setShared] = useState('');
  const streak = useProgress((s) => s.streak.current);
  const unlocked = useSession((s) => s.unlocked);
  useEffect(() => {
    const timers: number[] = [];
    for (let i = 0; i < win.stars; i++) {
      timers.push(
        window.setTimeout(() => {
          audio.play('star', i);
          setShown(i + 1);
        }, 350 + i * 380),
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [win.stars]);
  const rows: [string, number][] = [
    [t('win.crossing'), win.score.base],
    [t('win.efficiency'), win.score.efficiency],
    [t('win.speed'), win.score.time],
    [t('win.hints'), win.score.hints],
  ];
  return (
    <Backdrop label={t('win.label')}>
      <div className="flex justify-center gap-1" aria-label={t('win.starsOf', { n: win.stars })}>
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="text-6xl"
            style={{ color: i < shown ? '#ffcf3f' : '#e6dccb', filter: i < shown ? 'drop-shadow(0 3px 0 #d99a00)' : undefined }}
            animate={i < shown ? { scale: [0.3, 1.35, 1], rotate: [-30, 10, 0] } : { scale: 0.85 }}
            transition={{ duration: 0.45 }}
          >
            ★
          </motion.span>
        ))}
      </div>
      <h2 className="mt-1 text-3xl font-bold">{t('win.title')}</h2>
      <p className="text-ink-soft">
        {t('win.moves', { n: win.moves, par: win.par })}
        {win.moves === win.par && ` · ${t('win.perfect')}`}
      </p>
      <table className="mx-auto mt-3 w-full max-w-[240px] text-left text-[15px]">
        <tbody>
          {rows.map(([k, v], i) => (
            <tr key={k}>
              <td className="py-0.5 text-ink-soft">{k}</td>
              <td className={`py-0.5 text-right font-semibold ${v < 0 ? 'text-coral-deep' : ''}`}>
                {v < 0 ? '−' : '+'}
                <CountUp to={Math.abs(v)} delay={0.3 + i * 0.25} />
              </td>
            </tr>
          ))}
          <tr className="border-t-2 border-ink/10">
            <td className="pt-1 font-bold">{t('win.score')}</td>
            <td className="pt-1 text-right text-xl font-bold">
              <CountUp to={win.score.total} delay={1.3} />
            </td>
          </tr>
        </tbody>
      </table>
      {unlocked.length > 0 && (
        <div className="mt-2 flex flex-wrap justify-center gap-1" aria-label={t('win.achievements')}>
          {unlocked.map((id) => {
            const a = ACHIEVEMENTS.find((x) => x.id === id)!;
            return (
              <span key={id} className="chip bg-sun/40">
                {a.icon} {achievementTitle(a.id)}
              </span>
            );
          })}
        </div>
      )}
      {win.daily && (
        <div className="mt-3 rounded-2xl bg-ink/5 p-3">
          <p className="font-bold">
            {t('daily.number', { n: win.daily.number })}
            {win.daily.server?.counted === false ? ` · ${t('win.practice')}` : ''}
          </p>
          <pre className="mt-1 font-sans text-lg leading-tight whitespace-pre-wrap" aria-label={t('daily.grid')}>
            {win.daily.grid}
          </pre>
          <p className="mt-1 text-sm">
            🔥 {t('win.streak', { n: win.daily.server?.streak ?? streak })}
            {win.daily.server?.usedFreeze ? ` · 🧊 ${t('win.freezeUsed')}` : ''}
          </p>
          <button
            className="btn btn-sun mt-2 w-full"
            onClick={async () => {
              const r = await share(shareText(win.daily!.day, { moves: win.moves, par: win.par, timeMs: win.timeSec * 1000, grid: win.daily!.grid }, win.daily!.server?.streak ?? streak));
              setShared(r === 'copied' ? t('share.copied') : r === 'shared' ? t('share.shared') : t('share.failed'));
            }}
          >
            📣 {t('share.button')}
          </button>
          {shared && <p className="text-sm text-ink-soft" role="status">{shared}</p>}
        </div>
      )}
      {win.improved && (
        <motion.div className="mt-2 inline-block rounded-full bg-leaf px-3 py-1 text-sm font-bold text-ink" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.8 }}>
          {t('win.newBest')}
        </motion.div>
      )}
      <div className="mt-4 flex flex-col gap-2">
        {hasNext && (
          <button className="btn btn-leaf text-xl" style={{ minHeight: 60 }} onClick={onNext} autoFocus>
            {t('win.next')} ▶
          </button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button className="btn btn-cream" onClick={onReplay}>
            ⟲ {t('win.replay')}
          </button>
          <button className="btn btn-cream" onClick={onLevels}>
            {win.daily ? `📅 ${t('title.daily')}` : `🗺 ${t('win.levels')}`}
          </button>
        </div>
      </div>
    </Backdrop>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange(v: boolean): void }) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-3 text-left">
      <span>{label}</span>
      <button
        role="switch"
        aria-checked={value}
        aria-label={label}
        onClick={() => {
          audio.play('tap');
          onChange(!value);
        }}
        className={`relative h-8 w-14 rounded-full transition-colors ${value ? 'bg-leaf' : 'bg-ink/20'}`}
      >
        <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${value ? 'left-7' : 'left-1'}`} />
      </button>
    </label>
  );
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange(v: number): void }) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-3 text-left">
      <span>{label}</span>
      <input type="range" min={0} max={1} step={0.05} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-36 accent-water" aria-label={label} />
    </label>
  );
}

/** Rule cards relevant to a level: its own card plus the mechanics it uses. */
export function rulesOf(level: Level): string[] {
  const out = new Set<string>();
  if (level.ruleCard) out.add(level.ruleCard);
  for (const c of level.constraints) {
    const t = (c as { type: string }).type;
    if (t === 'unattendedPair') out.add('pairs');
    if (t === 'outnumber') out.add('outnumber');
    if (t === 'jealousCouples') out.add('couples');
    if (t === 'guardianRequired') out.add('guardian');
    if (t === 'timeBudget') out.add('time');
    if (t === 'current') out.add('currents');
  }
  if (level.boats.some((b) => b.maxWeightKg)) out.add('weight');
  if (level.boats.some((b) => b.fuel !== undefined)) out.add('fuel');
  if (level.boats.length > 1) out.add('twoBoats');
  if ((level.locations?.length ?? 2) > 2) out.add('islands');
  return [...out];
}

export function PauseMenu({ level, onExit }: { level: Level; onExit(): void }) {
  const s = useSession.getState();
  const mode = useSession((x) => x.mode);
  const run = useSession((x) => x.run);
  const st = useSettings();
  const [tab, setTab] = useState<'menu' | 'settings'>('menu');
  const [card, setCard] = useState<string | null>(null);
  const resume = () => s.setPaused(false);
  useT();
  const locale = useI18n((x) => x.locale);
  const rules = rulesOf(level);
  if (card) return <RuleCard card={card} level={level} onClose={() => setCard(null)} />;
  return (
    <Backdrop label={t('pause.title')}>
      {tab === 'menu' ? (
        <>
          <h2 className="text-3xl font-bold">{t('pause.title')}</h2>
          <p className="text-ink-soft">
            {levelText(level, 'title')} · {run ? t('map.timeAttack') : MODE_LABEL()[mode]}
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <button className="btn btn-leaf text-xl" onClick={resume} autoFocus>
              ▶ {t('pause.resume')}
            </button>
            <button
              className="btn btn-cream"
              onClick={() => {
                resume();
                s.restart();
              }}
            >
              ⟲ {t('pause.restart')}
            </button>
            {rules.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label={t('pause.rules')}>
                {rules.map((r) => (
                  <button key={r} className="chip px-3 py-1.5 text-[14px]" onClick={() => setCard(r)}>
                    📜 {ruleCardFor(r).title()}
                  </button>
                ))}
              </div>
            )}
            <button className="btn btn-cream" onClick={() => setTab('settings')}>
              ⚙️ {t('pause.settings')}
            </button>
            <button
              className="btn btn-cream"
              onClick={() => {
                resume();
                onExit();
              }}
            >
              🗺 {t('win.levels')}
            </button>
          </div>
        </>
      ) : (
        <>
          <h2 className="text-2xl font-bold">{t('pause.settings')}</h2>
          <div className="mt-3 flex flex-col divide-y divide-ink/10 text-[15px] font-semibold">
            <Slider label={`🎵 ${t('settings.music')}`} value={st.musicVolume} onChange={(v) => st.set({ musicVolume: v })} />
            <Slider label={`🔊 ${t('settings.sounds')}`} value={st.sfxVolume} onChange={(v) => st.set({ sfxVolume: v })} />
            <Toggle label={`📳 ${t('settings.haptics')}`} value={st.haptics} onChange={(v) => st.set({ haptics: v })} />
            <Toggle label={`🌀 ${t('settings.reducedMotion')}`} value={st.reducedMotion} onChange={(v) => st.set({ reducedMotion: v })} />
            <Toggle label={`⚖️ ${t('settings.weights')}`} value={st.showWeights} onChange={(v) => st.set({ showWeights: v })} />
            <Toggle label={`📋 ${t('settings.ruleReminders')}`} value={st.showRuleReminders} onChange={(v) => st.set({ showRuleReminders: v })} />
            <Toggle label={`🤚 ${t('settings.leftHanded')}`} value={st.leftHanded} onChange={(v) => st.set({ leftHanded: v })} />
            <Toggle label={`🪶 ${t('settings.lite')}`} value={st.liteMode} onChange={(v) => st.set({ liteMode: v })} />
            <ReminderControl compact />
            <label className="flex min-h-11 items-center justify-between gap-3 text-left">
              <span>🌐 {t('settings.language')}</span>
              <select
                className="rounded-xl bg-white px-2 py-1"
                value={locale}
                onChange={(e) => st.set({ language: e.target.value as Locale })}
                aria-label={t('settings.language')}
              >
                {LOCALES.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-h-11 items-center justify-between gap-3 text-left">
              <span>🎚 {t('settings.defaultMode')}</span>
              <select className="rounded-xl bg-white px-2 py-1" value={st.defaultMode} onChange={(e) => st.set({ defaultMode: e.target.value as Mode })} aria-label={t('settings.defaultMode')}>
                <option value="chill">{t('mode.chill')}</option>
                <option value="classic">{t('mode.classic')}</option>
                <option value="expert">{t('mode.expert')}</option>
              </select>
            </label>
            <label className="flex min-h-11 items-center justify-between gap-3 text-left">
              <span>✨ {t('settings.graphics')}</span>
              <select
                className="rounded-xl bg-white px-2 py-1"
                value={st.quality}
                onChange={(e) => st.set({ quality: e.target.value as QualitySetting })}
                aria-label={t('settings.graphics')}
              >
                <option value="auto">{t('settings.auto')}</option>
                <option value="low">{t('settings.low')}</option>
                <option value="medium">{t('settings.medium')}</option>
                <option value="high">{t('settings.high')}</option>
              </select>
            </label>
          </div>
          <button className="btn btn-leaf mt-4 w-full" onClick={() => setTab('menu')}>
            {t('settings.done')}
          </button>
        </>
      )}
    </Backdrop>
  );
}

/** One-screen animated explanation the first time a mechanic appears. */
export function RuleCard({ card, level, onClose }: { card: string; level: Level; onClose?(): void }) {
  const def = ruleCardFor(card);
  useT();
  const done = () => {
    audio.play('tap');
    useProgress.getState().markRuleCard(card);
    onClose?.();
  };
  return (
    <Backdrop label={t('rule.new')}>
      <p className="text-sm font-bold tracking-wider text-coral-deep uppercase">{onClose ? t('rule.rule') : t('rule.new')}</p>
      <h2 className="text-2xl font-bold">{def.title()}</h2>
      {def.art(emojiLookup(level))}
      <p className="text-lg leading-snug text-ink/85">{def.body()}</p>
      <button className="btn btn-sun mt-5 w-full text-xl" onClick={done} autoFocus>
        {t('rule.gotIt')}
      </button>
    </Backdrop>
  );
}
