import { solutions, levels } from '@ferrytale/levels';
import { starThresholds, type Constraint } from '@ferrytale/engine';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo } from 'react';
import { audio } from '../audio/audio';
import { useProgress } from '../state/progress';
import { currentState, useBoatInfo, useSession, type Level } from '../state/session';
import { useSettings } from '../state/settings';
import { FailOverlay, PauseMenu, RuleCard, WinOverlay } from './Overlays';

const emojiOf = (level: Level, ids?: string[], kinds?: string[], tags?: string[]) =>
  level.entities
    .filter((e) => ids?.includes(e.id) || kinds?.includes(e.kind) || tags?.some((t) => e.tags.includes(t)))
    .map((e) => (e as { emoji?: string }).emoji ?? '🙂')
    .filter((v, i, a) => a.indexOf(v) === i)
    .join('');

function ruleChips(level: Level): { icon: string; label: string }[] {
  const boat = level.boats[0]!;
  const out: { icon: string; label: string }[] = [];
  out.push({ icon: `🪑${boat.seats}`, label: `${boat.seats} seats` });
  if (boat.maxWeightKg) out.push({ icon: `⚖️${boat.maxWeightKg}kg`, label: `Boat holds ${boat.maxWeightKg} kilograms` });
  const rowers = level.entities.filter((e) => e.canRow).map((e) => (e as { emoji?: string }).emoji).join('');
  out.push({ icon: `🚣${rowers}`, label: 'Who can row' });
  level.constraints.forEach((c: Constraint) => {
    if (c.type === 'unattendedPair') {
      out.push({
        icon: `${emojiOf(level, c.a.ids, c.a.kinds, c.a.tags)}✕${emojiOf(level, c.b.ids, c.b.kinds, c.b.tags)}`,
        label: c.message ?? 'These two cannot be left alone',
      });
    }
  });
  return out;
}

export function HUD({ onExit, onPlay }: { onExit(): void; onPlay(id: string): void }) {
  const level = useSession((s) => s.level)!;
  const history = useSession((s) => s.history);
  const phase = useSession((s) => s.phase);
  const hintsUsed = useSession((s) => s.hintsUsed);
  const undos = useSession((s) => s.undos);
  const toast = useSession((s) => s.toast);
  const paused = useSession((s) => s.paused);
  const win = useSession((s) => s.win);
  const failures = useSession((s) => s.failures);
  const crew = useSession((s) => s.crew);
  const hint = useSession((s) => s.hint);
  const leftHanded = useSettings((s) => s.leftHanded);
  const showRules = useSettings((s) => s.showRuleReminders);
  const seen = useProgress((s) => s.seenRuleCards);
  const session = useSession.getState();
  const info = useBoatInfo();
  const state = currentState({ history });
  const par = solutions[level.id]!.par;
  const t = starThresholds(level, par);
  const tutorial = level.flags?.includes('tutorial') ?? false;
  const chips = useMemo(() => ruleChips(level), [level]);
  const showRuleCard = !!level.ruleCard && !seen.includes(level.ruleCard) && !paused;

  // stars the player is still on track for
  const starsNow = state.moves <= t.three && hintsUsed === 0 ? 3 : state.moves <= t.two ? 2 : 1;

  // tutorial: the next move is always shown
  useEffect(() => {
    if (tutorial && phase === 'planning' && !hint && !showRuleCard) session.coachHint();
  }, [tutorial, phase, hint, showRuleCard, session]);

  // keyboard play
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const s = useSession.getState();
      if (!s.level) return;
      if (ev.key === 'Escape') return s.setPaused(!s.paused);
      if (s.paused || s.win || s.phase === 'failed') {
        if (s.phase === 'failed' && (ev.key === 'r' || ev.key === 'Enter')) s.restart();
        if (s.phase === 'failed' && ev.key === 'u') s.undo();
        return;
      }
      const st = currentState(s);
      const bank = s.level.entities.filter((e) => st.positions[e.id] === st.boats[s.level!.boats[0]!.id]!.location);
      if (/^[1-9]$/.test(ev.key)) {
        const e = bank[Number(ev.key) - 1];
        if (e) s.toggle(e.id);
      } else if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        s.row();
      } else if (ev.key === 'u') s.undo();
      else if (ev.key === 'r') s.restart();
      else if (ev.key === 'h') s.askHint();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const preview = info?.preview;
  const invalid = preview?.kind === 'invalid';
  const warn = preview?.kind === 'failed';
  const canRow = phase === 'planning' && crew.length > 0 && !invalid;
  const rowMatchesHint = !!hint && hint.passengers.length === crew.length && hint.passengers.every((p) => crew.includes(p));
  const coachStep = !tutorial || !level.coach ? null : crew.length === 0 && state.moves === 0 ? 0 : state.moves === 0 ? 1 : 2;
  const coachText = coachStep !== null ? level.coach![Math.min(coachStep, level.coach!.length - 1)] : null;

  const idx = levels.findIndex((l) => l.id === level.id);
  const next = levels[idx + 1];

  const controls = (
    <div className={`flex gap-2 ${leftHanded ? 'flex-row-reverse' : ''}`}>
      <button className="btn-icon btn" onClick={() => session.setPaused(true)} aria-label="Pause">
        ⏸
      </button>
      <button className="btn-icon btn" onClick={session.undo} disabled={history.length <= 1 || phase === 'crossing' || phase === 'arriving'} aria-label="Undo last move">
        ↶
      </button>
      <button className="btn-icon btn" onClick={session.restart} aria-label="Restart level">
        ⟲
      </button>
      <button className="btn-icon btn relative" onClick={session.askHint} disabled={phase !== 'planning'} aria-label={`Hint. ${hintsUsed} used`}>
        💡
        {hintsUsed > 0 && <span className="absolute -top-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-coral text-[11px] text-white">{hintsUsed}</span>}
      </button>
    </div>
  );

  return (
    <motion.div className="pointer-events-none absolute inset-0" data-phase={phase} data-testid="hud" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      {/* top: level + moves + stars */}
      <div className="safe-top pointer-events-auto absolute inset-x-0 top-0 flex flex-col items-center gap-2 px-3">
        <div className="chip gap-3 text-base">
          <span className="max-w-[46vw] truncate">{level.title}</span>
          <span className="text-ink-soft" aria-label={`${state.moves} moves, par ${par}`}>
            {state.moves}/{par}
          </span>
          <span className="tracking-tight text-star" aria-label={`On track for ${starsNow} stars`}>
            {[1, 2, 3].map((n) => (n <= starsNow ? '★' : '☆')).join('')}
          </span>
        </div>
        {showRules && (
          <div className="flex flex-wrap justify-center gap-1.5" aria-label="Rules">
            {chips.map((c, i) => (
              <span key={i} className="chip px-2 py-1 text-[13px]" title={c.label} aria-label={c.label}>
                {c.icon}
              </span>
            ))}
          </div>
        )}
        <AnimatePresence>
          {coachText && (
            <motion.div
              key={coachText}
              className="mt-1 max-w-xs rounded-2xl bg-ink/85 px-4 py-2 text-center text-[15px] font-semibold text-white shadow-lg"
              initial={{ opacity: 0, y: -8, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              role="note"
            >
              👆 {coachText}
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              className="rounded-2xl bg-white px-4 py-2 text-[15px] font-semibold shadow-lg"
              initial={{ opacity: 0, y: -10, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              role="status"
            >
              {toast.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* bottom: thumb bar */}
      <div className={`safe-bottom pointer-events-auto absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 px-3 ${leftHanded ? 'flex-row-reverse' : ''}`}>
        {controls}
        <div className="flex flex-col items-end gap-1">
          <AnimatePresence>
            {warn && phase === 'planning' && (
              <motion.div
                className="max-w-[60vw] rounded-2xl bg-cream px-3 py-1.5 text-right text-[13px] font-semibold text-ink shadow"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                ⚠️ {preview.failures[0]!.code === 'overweight' ? 'The boat looks awfully low in the water…' : nervousLine(level, preview.failures[0]!.involved)}
              </motion.div>
            )}
          </AnimatePresence>
          <motion.button
            className={`btn text-xl ${warn ? 'btn-sun' : 'btn-water'} ${rowMatchesHint && canRow ? 'animate-pulse-ring' : ''}`}
            style={{ minHeight: 64, minWidth: 132 }}
            whileTap={{ scale: 0.94 }}
            aria-disabled={!canRow}
            onClick={() => {
              if (phase !== 'planning') return;
              if (crew.length === 0) {
                audio.play('deny');
                return session.say('Tap someone to put them in the boat.');
              }
              session.row();
            }}
            aria-label={warn ? 'Row anyway. Something looks risky' : 'Row across'}
          >
            {warn ? 'Row ⚠️' : 'Row ⛵'}
          </motion.button>
        </div>
      </div>

      <AnimatePresence>
        {phase === 'failed' && failures && <FailOverlay key="fail" failures={failures} level={level} canUndo={history.length > 1} />}
        {win && (
          <WinOverlay
            key="win"
            win={win}
            hasNext={!!next}
            onNext={() => next && onPlay(next.id)}
            onReplay={session.restart}
            onLevels={onExit}
            undos={undos}
          />
        )}
        {paused && <PauseMenu key="pause" level={level} onExit={onExit} />}
        {showRuleCard && <RuleCard key="rule" card={level.ruleCard!} level={level} />}
      </AnimatePresence>
    </motion.div>
  );
}

function nervousLine(level: Level, involved: string[]): string {
  const names = involved.map((id) => level.entities.find((e) => e.id === id)).filter(Boolean);
  const victim = names[names.length - 1];
  const who = victim?.name ?? (victim ? `The ${victim.kind}` : 'Someone');
  return `${who} looks nervous…`;
}
