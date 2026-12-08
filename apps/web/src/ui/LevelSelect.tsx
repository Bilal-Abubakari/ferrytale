import { levels, solutions, worlds } from '@ferrytale/levels';
import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { audio } from '../audio/audio';
import { gameConfig } from '../game.config';
import { isExpertUnlocked, isUnlocked, isWorldUnlocked, MODES, useProgress, type Mode } from '../state/progress';
import { parTimeFor, type Level } from '../state/session';
import { useSettings } from '../state/settings';
import { MODE_ICON, MODE_LABEL } from './Overlays';
import { solvedIds } from './TimeAttack';
import { levelText, useT, worldText } from '../i18n/i18n';

const dev = new URLSearchParams(location.search).has('dev');

type LevelEntry = (typeof levels)[number];

export function LevelSelect({ onPick, onBack, onRun }: { onPick(id: string, mode: Mode): void; onBack(): void; onRun(): void }) {
  const records = useProgress((s) => s.levels);
  const bestRun = useProgress((s) => s.bestRun);
  const [picked, setPicked] = useState<LevelEntry | null>(null);
  const shown = worlds.filter((w) => levels.some((l) => l.world === w.world));
  const total = levels.reduce((n, l) => n + (records[l.id]?.stars ?? 0), 0);
  const solved = solvedIds(records).length;
  const canRun = solved >= gameConfig.timeAttack.minSolved;
  const t = useT();
  return (
    <motion.div
      className="safe-top safe-bottom absolute inset-0 flex flex-col"
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 30 }}
    >
      <div className="flex items-center justify-between gap-2 px-4">
        <button className="btn-icon btn" onClick={onBack} aria-label={t('common.back')}>
          ←
        </button>
        <button
          className={`btn ${canRun ? 'btn-sun' : 'btn-cream opacity-70'} px-4 text-base`}
          style={{ minHeight: 48 }}
          onClick={() => {
            if (!canRun) {
              audio.play('deny');
              return;
            }
            audio.play('tap');
            onRun();
          }}
        >
          ⏱ {t('map.timeAttack')}
          <span className="ml-1 text-xs font-semibold opacity-75">{canRun ? (bestRun ? t('map.best', { score: bestRun.toLocaleString() }) : t('map.levelsCount', { n: gameConfig.timeAttack.levels })) : `${solved}/${gameConfig.timeAttack.minSolved}`}</span>
          {!canRun && <span className="sr-only">{t('map.timeAttackLocked', { n: gameConfig.timeAttack.minSolved })}</span>}
        </button>
        <span className="chip text-base" aria-label={t('map.starsCollected', { n: total })}>
          ⭐ {total}
        </span>
      </div>
      <div className="mt-2 flex-1 overflow-y-auto px-4 pb-10">
        {shown.map((w, wi) => {
          const ws = levels.filter((l) => l.world === w.world);
          const open = dev || isWorldUnlocked(records, levels, w.world);
          const stars = ws.reduce((n, l) => n + (records[l.id]?.stars ?? 0), 0);
          const pal = w.palette as { water: string; sky: string; land: string; accent: string };
          return (
            <div key={w.world}>
              {wi > 0 && <RiverLink from={(shown[wi - 1]!.palette as { water: string }).water} to={pal.water} fog={!open} />}
              <section
                className="relative mx-auto max-w-md overflow-hidden rounded-[28px] p-4 shadow-xl"
                style={{ background: open ? `linear-gradient(160deg, ${pal.sky}f0, #fffaf0f2 55%)` : '#cfd5da' }}
                aria-label={`${t('map.world', { n: w.world, name: worldText(w, 'name') })}${open ? '' : `. ${t('common.locked')}`}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-2xl font-bold" style={{ color: open ? undefined : '#7d8a96' }}>
                    <span className="mr-1 inline-block rounded-full px-2 text-white" style={{ background: open ? pal.accent : '#9aa5ae' }}>
                      {w.world}
                    </span>
                    {open ? worldText(w, 'name') : '???'}
                  </h2>
                  {open && (
                    <span className="text-sm font-bold whitespace-nowrap text-ink-soft">
                      ★ {stars}/{ws.length * 3}
                    </span>
                  )}
                </div>
                <p className="text-sm text-ink-soft">{open ? `${worldText(w, 'biome')} · ${worldText(w, 'mechanic')}` : t('map.fog', { n: w.world - 1 })}</p>
                {open ? (
                  <WorldPath
                    world={ws.map((l) => ({ id: l.id, index: l.index, title: levelText(l, 'title'), boss: l.flags?.includes('boss') ?? false, breather: l.flags?.includes('breather') ?? false }))}
                    records={records}
                    accent={pal.accent}
                    water={pal.water}
                    onPick={(id) => {
                      audio.play('tap');
                      setPicked(levels.find((l) => l.id === id) ?? null);
                    }}
                  />
                ) : (
                  <FogSilhouette />
                )}
              </section>
            </div>
          );
        })}
      </div>
      <AnimatePresence>
        {picked && (
          <LevelCard
            key={picked.id}
            level={picked}
            onClose={() => setPicked(null)}
            onPlay={(mode) => {
              setPicked(null);
              onPick(picked.id, mode);
            }}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/** A stretch of river joining two world cards (fogged when the next world is locked). */
function RiverLink({ from, to, fog }: { from: string; to: string; fog: boolean }) {
  const id = `rl-${from.slice(1)}-${to.slice(1)}`;
  return (
    <svg viewBox="0 0 100 40" className="mx-auto block h-10 w-full max-w-md" aria-hidden preserveAspectRatio="none">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={fog ? '#b8c1c8' : to} />
        </linearGradient>
      </defs>
      <path d="M50 0 C 30 12, 70 26, 50 40" stroke={`url(#${id})`} strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d="M50 0 C 30 12, 70 26, 50 40" stroke="#fff" strokeOpacity=".7" strokeWidth="1" strokeDasharray="2 3" fill="none" />
    </svg>
  );
}

/** Locked world: grey hills and trees drifting in fog. */
function FogSilhouette() {
  return (
    <div className="relative mt-3 h-36 overflow-hidden rounded-2xl" aria-hidden>
      <svg viewBox="0 0 200 72" className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
        <path d="M0 52 Q30 30 60 46 T120 40 T200 44 V72 H0Z" fill="#aeb8c0" />
        <path d="M0 60 Q40 48 90 58 T200 56 V72 H0Z" fill="#9aa5ae" />
        {[22, 48, 140, 168].map((x, i) => (
          <g key={x} fill="#8f9aa3">
            <rect x={x - 1.5} y={38 + (i % 2) * 6} width="3" height="12" />
            <circle cx={x} cy={36 + (i % 2) * 6} r={8 - (i % 2) * 2} />
          </g>
        ))}
        <path d="M100 72 C 90 62, 112 56, 100 46" stroke="#b8c1c8" strokeWidth="7" fill="none" />
      </svg>
      <motion.div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(60% 50% at 30% 50%, #fffffff0, transparent 70%), radial-gradient(50% 60% at 75% 40%, #ffffffd0, transparent 70%)' }}
        animate={{ x: ['-8%', '8%', '-8%'] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
      />
      <span className="absolute inset-0 grid place-items-center text-4xl">🔒</span>
    </div>
  );
}


function LevelCard({ level, onClose, onPlay }: { level: LevelEntry; onClose(): void; onPlay(mode: Mode): void }) {
  const records = useProgress((s) => s.levels);
  const defaultMode = useSettings((s) => s.defaultMode);
  const expertOpen = dev || isExpertUnlocked(records, levels, level.world);
  const [mode, setMode] = useState<Mode>(defaultMode === 'expert' && !expertOpen ? 'classic' : defaultMode);
  const rec = records[level.id];
  const par = solutions[level.id]!.par;
  const parTime = parTimeFor(level as Level);
  const limit = Math.round(parTime * (level.timer?.expertMultiplier ?? gameConfig.expertMultiplier));
  const t = useT();
  const tag = level.flags?.includes('boss') ? `👑 ${t('card.boss')}` : level.flags?.includes('breather') ? `🍃 ${t('card.breather')}` : level.flags?.includes('tutorial') ? `🎓 ${t('card.tutorial')}` : null;
  const title = levelText(level, 'title');
  const intro = levelText(level, 'intro');
  return (
    <motion.div
      className="pointer-events-auto absolute inset-0 z-20 flex items-end justify-center bg-ink/35 backdrop-blur-[2px] sm:items-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('card.label', { n: level.index, title })}
    >
      <motion.div
        className="panel safe-bottom w-full max-w-sm rounded-b-none sm:rounded-b-[28px]"
        initial={{ y: 80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 80, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-sm font-bold tracking-wider text-ink-soft uppercase">
          {t('card.level', { id: `${level.world}-${level.index}` })}
          {tag && <span className="ml-2 rounded-full bg-sun px-2 py-0.5 text-ink normal-case">{tag}</span>}
        </p>
        <h2 className="text-3xl font-bold">{title}</h2>
        {intro && <p className="mt-1 text-[15px] leading-snug text-ink/80">{intro}</p>}
        <p className="mt-2 text-sm text-ink-soft">
          {t('card.par', { n: par })}
          {rec ? ` · ${t('card.best', { moves: rec.bestMoves, score: rec.bestScore.toLocaleString() })}` : ''}
        </p>
        <div className="mt-3 grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={t('card.difficulty')}>
          {MODES.map((m) => {
            const locked = m === 'expert' && !expertOpen;
            const on = m === mode;
            const st = rec?.modes?.[m] ?? 0;
            return (
              <button
                key={m}
                role="radio"
                aria-checked={on}
                aria-disabled={locked}
                className={`flex flex-col items-center rounded-2xl border-2 px-1 py-2 font-bold transition-colors ${
                  on ? 'border-water bg-water/10' : 'border-ink/10 bg-white'
                } ${locked ? 'opacity-55' : ''}`}
                onClick={() => {
                  if (locked) {
                    audio.play('deny');
                    return;
                  }
                  audio.play('tap');
                  setMode(m);
                }}
                aria-label={`${MODE_LABEL()[m]}. ${locked ? t('card.expertLockedShort') : t('common.stars', { n: st })}`}
              >
                <span className="text-2xl">{locked ? '🔒' : MODE_ICON[m]}</span>
                <span className="text-[15px]">{MODE_LABEL()[m]}</span>
                <span className="text-xs tracking-tight text-star" aria-hidden>
                  {[1, 2, 3].map((n) => (n <= st ? '★' : '☆')).join('')}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 min-h-10 text-[13px] leading-snug text-ink-soft">
          {mode === 'expert' && !expertOpen ? t('card.expertLocked') : t(`mode.${mode}.info`)}
          {mode === 'classic' && ` · ${t('card.parTime', { time: fmtTime(parTime) })}`}
          {mode === 'expert' && expertOpen && ` · ${t('card.clock', { time: fmtTime(limit) })}`}
        </p>
        <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
          <button className="btn btn-leaf text-xl" style={{ minHeight: 60 }} onClick={() => onPlay(mode)} autoFocus>
            {t('common.play')} {MODE_ICON[mode]}
          </button>
          <button className="btn btn-cream" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

const fmtTime = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

function WorldPath({
  world,
  records,
  onPick,
  accent,
  water,
}: {
  world: { id: string; index: number; title: string; boss: boolean; breather: boolean }[];
  records: ReturnType<typeof useProgress.getState>['levels'];
  onPick(id: string): void;
  accent: string;
  water: string;
}) {
  const t = useT();
  // A winding river path: nodes zig-zag across 5 columns.
  const rows = Math.ceil(world.length / 5);
  const H = rows * 38 + 6;
  const pos = (i: number) => {
    const row = Math.floor(i / 5);
    const col = row % 2 ? 4 - (i % 5) : i % 5; // serpentine, like a winding river
    return { x: 12 + col * 19, y: 20 + row * 38 + Math.sin(i * 1.7) * 5 };
  };
  const pts = world.map((_, i) => pos(i));
  // smooth curve through the nodes
  const d = pts
    .map((p, i) => {
      if (i === 0) return `M${p.x} ${p.y}`;
      const q = pts[i - 1]!;
      const turn = Math.floor(i / 5) !== Math.floor((i - 1) / 5);
      if (turn) return `C${q.x + 14 * (q.x > 50 ? 1 : -1)} ${q.y} ${p.x + 14 * (p.x > 50 ? 1 : -1)} ${p.y} ${p.x} ${p.y}`;
      return `Q${(q.x + p.x) / 2} ${(q.y + p.y) / 2 + (i % 2 ? 6 : -6)} ${p.x} ${p.y}`;
    })
    .join(' ');
  return (
    <div className="relative mt-3" style={{ aspectRatio: `100 / ${H}` }}>
      <svg viewBox={`0 0 100 ${H}`} className="absolute inset-0 h-full w-full" aria-hidden>
        <path d={d} fill="none" stroke={water} strokeOpacity="0.55" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <path d={d} fill="none" stroke="#ffffff" strokeWidth="1" strokeDasharray="2 3" strokeLinecap="round" opacity="0.8" />
      </svg>
      {world.map((l, i) => {
        const p = pts[i]!;
        const rec = records[l.id];
        const open = dev || isUnlocked(records, world, l.id);
        return (
          <motion.button
            key={l.id}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
            style={{ left: `${p.x}%`, top: `${(p.y / H) * 100}%` }}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 400, damping: 18, delay: i * 0.04 }}
            whileTap={open ? { scale: 0.9 } : { x: [0, -4, 4, 0] }}
            onClick={() => (open ? onPick(l.id) : audio.play('deny'))}
            aria-label={`${t('card.label', { n: l.index, title: l.title })}. ${open ? (rec ? t('common.stars', { n: rec.stars }) : t('map.notPlayed')) : t('common.locked')}`}
          >
            <span
              className={`grid place-items-center rounded-full border-4 border-white font-bold shadow-lg ${
                l.boss ? 'h-16 w-16 text-2xl' : 'h-13 w-13 text-xl'
              } ${rec ? 'text-white' : open ? 'bg-sun text-ink' : 'bg-[#c3cbd0] text-white'}`}
              style={{ width: l.boss ? 64 : 52, height: l.boss ? 64 : 52, background: rec ? accent : undefined }}
            >
              {open ? (l.boss ? '👑' : l.breather ? '🍃' : l.index) : '🔒'}
            </span>
            <span className="mt-0.5 text-sm leading-none tracking-tight text-star drop-shadow" aria-hidden>
              {[1, 2, 3].map((n) => (n <= (rec?.stars ?? 0) ? '★' : '☆')).join('')}
            </span>
          </motion.button>
        );
      })}
    </div>
  );
}
