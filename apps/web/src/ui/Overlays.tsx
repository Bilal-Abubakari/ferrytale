import type { Failure } from '@ferrytale/engine';
import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { useEffect, useState, type ReactNode } from 'react';
import { audio } from '../audio/audio';
import { useProgress } from '../state/progress';
import { useSession, type Level, type WinInfo } from '../state/session';
import { useSettings, type QualitySetting } from '../state/settings';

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

const FAIL_ART: Record<string, { emoji: string; title: string }> = {
  chase: { emoji: '💨', title: 'Uh-oh, a chase!' },
  munch: { emoji: '😋', title: 'Crunch!' },
  peck: { emoji: '🪶', title: 'Peck peck!' },
  bark: { emoji: '🗯️', title: 'Woof!' },
  swoop: { emoji: '🪽', title: 'Swoosh!' },
  sink: { emoji: '🛟', title: 'Glub glub!' },
  frog: { emoji: '🐸', title: 'Ribbit!' },
  lanternOut: { emoji: '🕯️', title: 'Lights out!' },
  scold: { emoji: '👮', title: 'Hold on!' },
  sulk: { emoji: '😤', title: 'Hmph!' },
};

export function FailOverlay({ failures, canUndo }: { failures: Failure[]; level: Level; canUndo: boolean }) {
  const s = useSession.getState();
  const art = FAIL_ART[failures[0]!.effect] ?? { emoji: '💥', title: 'Oops!' };
  const messages = [...new Set(failures.map((f) => f.message))];
  return (
    <Backdrop label="Crossing failed">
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
          ⟲ Retry
        </button>
        {canUndo && (
          <button className="btn btn-cream" onClick={s.undo}>
            ↶ Undo last move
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
  const [shown, setShown] = useState(0);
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
    ['Crossing', win.score.base],
    ['Efficiency', win.score.efficiency],
    ['Speed', win.score.time],
    ['Hints', win.score.hints],
  ];
  return (
    <Backdrop label="Level complete">
      <div className="flex justify-center gap-1" aria-label={`${win.stars} of 3 stars`}>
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
      <h2 className="mt-1 text-3xl font-bold">Everyone made it!</h2>
      <p className="text-ink-soft">
        {win.moves} moves · par {win.par}
        {win.moves === win.par && ' · perfect!'}
      </p>
      <table className="mx-auto mt-3 w-full max-w-[240px] text-left text-[15px]">
        <tbody>
          {rows.map(([k, v], i) => (
            <tr key={k}>
              <td className="py-0.5 text-ink-soft">{k}</td>
              <td className={`py-0.5 text-right font-semibold ${v < 0 ? 'text-coral' : ''}`}>
                {v < 0 ? '−' : '+'}
                <CountUp to={Math.abs(v)} delay={0.3 + i * 0.25} />
              </td>
            </tr>
          ))}
          <tr className="border-t-2 border-ink/10">
            <td className="pt-1 font-bold">Score</td>
            <td className="pt-1 text-right text-xl font-bold">
              <CountUp to={win.score.total} delay={1.3} />
            </td>
          </tr>
        </tbody>
      </table>
      {win.improved && (
        <motion.div className="mt-2 inline-block rounded-full bg-leaf px-3 py-1 text-sm font-bold text-white" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.8 }}>
          New best!
        </motion.div>
      )}
      <div className="mt-4 flex flex-col gap-2">
        {hasNext && (
          <button className="btn btn-leaf text-xl" style={{ minHeight: 60 }} onClick={onNext} autoFocus>
            Next level ▶
          </button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button className="btn btn-cream" onClick={onReplay}>
            ⟲ Replay
          </button>
          <button className="btn btn-cream" onClick={onLevels}>
            🗺 Levels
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

export function PauseMenu({ level, onExit }: { level: Level; onExit(): void }) {
  const s = useSession.getState();
  const st = useSettings();
  const [tab, setTab] = useState<'menu' | 'settings'>('menu');
  const resume = () => s.setPaused(false);
  return (
    <Backdrop label="Paused">
      {tab === 'menu' ? (
        <>
          <h2 className="text-3xl font-bold">Paused</h2>
          <p className="text-ink-soft">{level.title}</p>
          <div className="mt-4 flex flex-col gap-2">
            <button className="btn btn-leaf text-xl" onClick={resume} autoFocus>
              ▶ Resume
            </button>
            <button
              className="btn btn-cream"
              onClick={() => {
                resume();
                s.restart();
              }}
            >
              ⟲ Restart
            </button>
            {level.ruleCard && (
              <button
                className="btn btn-cream"
                onClick={() => {
                  useProgress.setState((p) => ({ seenRuleCards: p.seenRuleCards.filter((c) => c !== level.ruleCard) }));
                  resume();
                }}
              >
                📜 Show the rules
              </button>
            )}
            <button className="btn btn-cream" onClick={() => setTab('settings')}>
              ⚙️ Settings
            </button>
            <button
              className="btn btn-cream"
              onClick={() => {
                resume();
                onExit();
              }}
            >
              🗺 Levels
            </button>
          </div>
        </>
      ) : (
        <>
          <h2 className="text-2xl font-bold">Settings</h2>
          <div className="mt-3 flex flex-col divide-y divide-ink/10 text-[15px] font-semibold">
            <Slider label="🎵 Music" value={st.musicVolume} onChange={(v) => st.set({ musicVolume: v })} />
            <Slider label="🔊 Sounds" value={st.sfxVolume} onChange={(v) => st.set({ sfxVolume: v })} />
            <Toggle label="📳 Haptics" value={st.haptics} onChange={(v) => st.set({ haptics: v })} />
            <Toggle label="🌀 Reduced motion" value={st.reducedMotion} onChange={(v) => st.set({ reducedMotion: v })} />
            <Toggle label="⚖️ Always show weights" value={st.showWeights} onChange={(v) => st.set({ showWeights: v })} />
            <Toggle label="📋 Rule reminders" value={st.showRuleReminders} onChange={(v) => st.set({ showRuleReminders: v })} />
            <Toggle label="🤚 Left-handed layout" value={st.leftHanded} onChange={(v) => st.set({ leftHanded: v })} />
            <Toggle label="🪶 Lite mode" value={st.liteMode} onChange={(v) => st.set({ liteMode: v })} />
            <label className="flex min-h-11 items-center justify-between gap-3 text-left">
              <span>✨ Graphics</span>
              <select
                className="rounded-xl bg-white px-2 py-1"
                value={st.quality}
                onChange={(e) => st.set({ quality: e.target.value as QualitySetting })}
                aria-label="Graphics quality"
              >
                <option value="auto">Auto</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
          </div>
          <button className="btn btn-leaf mt-4 w-full" onClick={() => setTab('menu')}>
            Done
          </button>
        </>
      )}
    </Backdrop>
  );
}

/** One-screen animated explanation the first time a mechanic appears. */
export function RuleCard({ card, level }: { card: string; level: Level }) {
  const done = () => {
    audio.play('tap');
    useProgress.getState().markRuleCard(card);
  };
  const emoji = (id: string) => (level.entities.find((e) => e.id === id) as { emoji?: string } | undefined)?.emoji ?? '🙂';
  return (
    <Backdrop label="New rule">
      <p className="text-sm font-bold tracking-wider text-coral uppercase">New rule</p>
      {card === 'pairs' && (
        <>
          <h2 className="text-2xl font-bold">Some pairs can't be left alone</h2>
          <div className="relative mx-auto my-5 h-28 w-64" aria-hidden>
            <motion.span className="absolute top-8 left-8 text-5xl" animate={{ x: [0, 50, 0] }} transition={{ duration: 2.4, repeat: Infinity }}>
              {emoji('wolf')}
            </motion.span>
            <motion.span className="absolute top-8 right-8 text-5xl" animate={{ x: [0, 16, 0], rotate: [0, -10, 0] }} transition={{ duration: 2.4, repeat: Infinity }}>
              {emoji('goat')}
            </motion.span>
            <motion.span className="absolute top-0 left-1/2 -translate-x-1/2 text-5xl" animate={{ opacity: [1, 0, 1], y: [0, -10, 0] }} transition={{ duration: 2.4, repeat: Infinity, times: [0, 0.5, 1] }}>
              {emoji('farmer')}
            </motion.span>
          </div>
          <p className="text-lg leading-snug text-ink/85">When the farmer rows away, the wolf will chase the goat. Never leave a risky pair without a guardian.</p>
        </>
      )}
      {card === 'weight' && (
        <>
          <h2 className="text-2xl font-bold">Mind the weight</h2>
          <div className="mx-auto my-5 flex items-end justify-center gap-3 text-5xl" aria-hidden>
            <motion.span animate={{ y: [0, -8, 0] }} transition={{ duration: 1.2, repeat: Infinity }}>
              👧👧
            </motion.span>
            <span>⚖️</span>
            <motion.span animate={{ y: [0, 10, 0], rotate: [0, 8, 0] }} transition={{ duration: 1.6, repeat: Infinity }}>
              🛶
            </motion.span>
          </div>
          <p className="text-lg leading-snug text-ink/85">The boat only carries so many kilograms. Watch the ⚖️ gauge: it turns red before the boat sinks.</p>
        </>
      )}
      {card !== 'pairs' && card !== 'weight' && <h2 className="text-2xl font-bold">{card}</h2>}
      <button className="btn btn-sun mt-5 w-full text-xl" onClick={done} autoFocus>
        Got it!
      </button>
    </Backdrop>
  );
}
