import { levels } from '@ferrytale/levels';
import { starThresholds, type Constraint, type GameState } from '@ferrytale/engine';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { audio } from '../audio/audio';
import { gameConfig } from '../game.config';
import { useProgress } from '../state/progress';
import { boatDestinations as boatDestinationsFor, currentState, parOf, elapsedSec, placeName, remainingSec, useBoatInfo, useSession, type Level } from '../state/session';
import { useSettings } from '../state/settings';
import { useRemoteConfig } from '../meta/remoteConfig';
import { FailOverlay, MODE_ICON, MODE_LABEL, PauseMenu, RuleCard, WinOverlay } from './Overlays';
import { RunOverlay } from './TimeAttack';
import { failureMessage, invalidText } from './failures';
import { coachText as coachLine, failureText, levelText, t, useI18n, useT } from '../i18n/i18n';

const emojiOf = (level: Level, sel?: { ids?: string[]; kinds?: string[]; tags?: string[] }) =>
  level.entities
    .filter((e) => sel?.ids?.includes(e.id) || sel?.kinds?.includes(e.kind) || sel?.tags?.some((t) => e.tags.includes(t)))
    .map((e) => (e as { emoji?: string }).emoji ?? '🙂')
    .filter((v, i, a) => a.indexOf(v) === i)
    .slice(0, 3)
    .join('');

const mins = (sec: number) => `${Math.round(sec / 60)}`;

export const placeEmoji = (level: Level, loc: string) => level.places?.[loc]?.emoji ?? (loc === 'left' ? '🏡' : loc === 'right' ? '🏁' : '🏝️');

function ruleChips(level: Level, state: GameState, boatId: string): { icon: string; label: string; tone?: 'warn' }[] {
  const boat = level.boats.find((b) => b.id === boatId) ?? level.boats[0]!;
  const bs = state.boats[boat.id]!;
  const out: { icon: string; label: string; tone?: 'warn' }[] = [];
  out.push({ icon: `🪑${boat.seats}`, label: t('hud.seats', { n: boat.seats }) });
  if (boat.maxWeightKg) out.push({ icon: `⚖️${boat.maxWeightKg}kg`, label: t('hud.weight', { kg: boat.maxWeightKg }) });
  if (boat.fuel !== undefined) {
    const left = boat.fuel - bs.fuelUsed;
    out.push({ icon: `⛽${left}`, label: t('hud.fuel', { n: left }), tone: left <= 1 ? 'warn' : undefined });
  }
  if (boat.maxTrips !== undefined) {
    const left = boat.maxTrips - bs.trips;
    out.push({ icon: `🔁${left}`, label: t('hud.trips', { n: left }), tone: left <= 1 ? 'warn' : undefined });
  }
  const rowers = level.entities.filter((e) => e.canRow).map((e) => (e as { emoji?: string }).emoji).filter((v, i, a) => a.indexOf(v) === i).slice(0, 4).join('');
  out.push({ icon: `🚣${rowers}`, label: t('hud.rowers') });
  level.constraints.forEach((c: Constraint) => {
    switch (c.type) {
      case 'unattendedPair':
        out.push({ icon: `${emojiOf(level, c.a)}✕${emojiOf(level, c.b)}`, label: c.message ? failureText(level.id, level.constraints.indexOf(c), c.message) : t('hud.pair') });
        break;
      case 'outnumber':
        out.push({ icon: `${emojiOf(level, c.aggressors)}≯${emojiOf(level, c.victims)}`, label: t('hud.outnumber') });
        break;
      case 'jealousCouples':
        out.push({ icon: `💑 ${t('hud.stayClose')}`, label: t('hud.couples') });
        break;
      case 'guardianRequired':
        out.push({ icon: `${emojiOf(level, c.subject)}👀${emojiOf(level, c.guardian)}`, label: c.message ? failureText(level.id, level.constraints.indexOf(c), c.message) : t('hud.guardian') });
        break;
      case 'timeBudget': {
        const left = c.budgetSec - state.elapsedSec;
        out.push({ icon: `🏮${mins(left)}m`, label: t('hud.lantern', { n: mins(left) }), tone: left < c.budgetSec * 0.25 ? 'warn' : undefined });
        break;
      }
      case 'tripLimit': {
        const left = c.maxTrips - state.trips;
        out.push({ icon: `🔁${left}`, label: t('hud.crossings', { n: left }), tone: left <= 1 ? 'warn' : undefined });
        break;
      }
    }
  });
  return out;
}

const fmt = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Timer ring around the pause button: cool → warm as time runs down; pulses in the last seconds. */
function TimerRing({ children }: { children: ReactNode }) {
  const mode = useSession((s) => s.mode);
  const run = useSession((s) => s.run);
  const ring = useRef<SVGCircleElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const timed = mode !== 'chill' || !!run;
  useEffect(() => {
    if (!timed) return;
    let raf = 0;
    const C = 2 * Math.PI * 30;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const s = useSession.getState();
      if (!s.level) return;
      const left = remainingSec(s);
      let frac: number;
      let text: string;
      if (left !== null) {
        const total = s.run ? s.run.limitSec : s.limitSec!;
        frac = Math.max(0, left / total);
        text = fmt(left);
      } else {
        // Classic soft timer: counts the par time down, then sits at zero (only the time bonus is lost)
        const e = elapsedSec(s);
        frac = Math.max(0, 1 - e / s.parTimeSec);
        text = fmt(s.parTimeSec - e);
      }
      if (s.win || s.phase === 'won') return;
      const hue = 140 * frac; // green → amber → red
      if (ring.current) {
        ring.current.style.strokeDashoffset = String(C * (1 - frac));
        ring.current.style.stroke = `hsl(${hue}, 78%, ${48 + (1 - frac) * 6}%)`;
      }
      if (label.current) label.current.textContent = text;
      const urgent = left !== null && left <= gameConfig.heartbeatSec;
      wrap.current?.classList.toggle('timer-urgent', urgent && !s.paused);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [timed]);
  if (!timed) return <>{children}</>;
  return (
    <div ref={wrap} className="relative">
      <svg className="pointer-events-none absolute -inset-[6px] h-[calc(100%+12px)] w-[calc(100%+12px)] -rotate-90" viewBox="0 0 68 68" aria-hidden>
        <circle cx="34" cy="34" r="30" fill="none" stroke="rgba(36,50,59,.15)" strokeWidth="5" />
        <circle ref={ring} cx="34" cy="34" r="30" fill="none" strokeWidth="5" strokeLinecap="round" strokeDasharray={2 * Math.PI * 30} />
      </svg>
      {children}
      <span ref={label} className="absolute -top-6 left-1/2 -translate-x-1/2 rounded-full bg-ink/80 px-1.5 text-[11px] font-bold text-white tabular-nums" aria-live="off" />
    </div>
  );
}

export function HUD({ onExit, onPlay }: { onExit(): void; onPlay(id: string): void }) {
  useT();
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
  const mode = useSession((s) => s.mode);
  const run = useSession((s) => s.run);
  const activeBoat = useSession((s) => s.activeBoat);
  const leftHanded = useSettings((s) => s.leftHanded);
  const showRules = useSettings((s) => s.showRuleReminders);
  const seen = useProgress((s) => s.seenRuleCards);
  const session = useSession.getState();
  const info = useBoatInfo();
  const state = currentState({ history });
  const par = parOf(level);
  const thr = starThresholds(level, par);
  const tutorial = level.flags?.includes('tutorial') ?? false;
  const locale = useI18n((x) => x.locale);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- locale re-translates the labels
  const chips = useMemo(() => ruleChips(level, state, activeBoat), [level, state, activeBoat, locale]);
  const showRuleCard = !!level.ruleCard && !seen.includes(level.ruleCard) && !paused;
  const noUndo = mode === 'expert' || !!run;
  const multiBoat = level.boats.length > 1;

  // stars the player is still on track for (Classic: each undo costs a star)
  let starsNow = state.moves <= thr.three && hintsUsed === 0 ? 3 : state.moves <= thr.two ? 2 : 1;
  if (mode === 'classic' && !run) starsNow = Math.max(1, starsNow - undos);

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
      const boatLoc = st.boats[s.activeBoat]!.location;
      const bank = s.level.entities.filter((e) => st.positions[e.id] === boatLoc);
      if (/^[1-9]$/.test(ev.key)) {
        const e = bank[Number(ev.key) - 1];
        if (e) s.toggle(e.id);
      } else if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        s.row();
      } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight' || ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
        const b = s.level.boats.find((x) => x.id === s.activeBoat)!;
        const info = { dests: boatDestinationsFor(s.level, st, b.id) };
        if (info.dests.length < 2) return;
        ev.preventDefault();
        const cur = Math.max(0, info.dests.indexOf(s.dest ?? info.dests[0]!));
        const step = ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? -1 : 1;
        s.setDest(info.dests[(cur + step + info.dests.length) % info.dests.length]!);
        audio.play('tap');
      } else if (ev.key === 'b' && s.level.boats.length > 1) {
        const ids = s.level.boats.map((x) => x.id);
        s.selectBoat(ids[(ids.indexOf(s.activeBoat) + 1) % ids.length]!);
      } else if (ev.key === 'u') s.undo();
      else if (ev.key === 'r') s.restart();
      else if (ev.key === 'h') s.askHint();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const preview = info?.preview;
  const invalid = preview?.kind === 'invalid';
  // Chill warns before a bad crossing; Classic and Expert let you find out.
  const warn = preview?.kind === 'failed' && mode === 'chill' && !run;
  const canRow = phase === 'planning' && crew.length > 0 && !invalid;
  const rowMatchesHint = !!hint && hint.passengers.length === crew.length && hint.passengers.every((p) => crew.includes(p));
  const coachStep = !tutorial || !level.coach ? null : crew.length === 0 && state.moves === 0 ? 0 : state.moves === 0 ? 1 : 2;
  const coachIdx = coachStep !== null ? Math.min(coachStep, level.coach!.length - 1) : -1;
  const coachText = coachIdx >= 0 ? coachLine(level.id, coachIdx, level.coach![coachIdx]!) : null;
  const dests = info?.dests ?? [];
  const to = info?.to;
  const showDests = dests.length > 1 && phase === 'planning';

  const idx = levels.findIndex((l) => l.id === level.id);
  const next = idx >= 0 ? levels[idx + 1] : undefined;

  const controls = (
    <div className={`flex gap-2 ${leftHanded ? 'flex-row-reverse' : ''}`}>
      <TimerRing>
        <button className="btn-icon btn" onClick={() => session.setPaused(true)} aria-label={t('hud.pause')}>
          ⏸
        </button>
      </TimerRing>
      {!noUndo && (
        <button
          className="btn-icon btn relative"
          onClick={session.undo}
          disabled={history.length <= 1 || phase === 'crossing' || phase === 'arriving'}
          aria-label={mode === 'classic' ? t('hud.undoClassic') : t('fail.undo')}
        >
          ↶
          {mode === 'classic' && history.length > 1 && <span className="absolute -top-1 -right-1 rounded-full bg-sun px-1 text-[10px] leading-4 font-bold text-ink">−★</span>}
        </button>
      )}
      <button className="btn-icon btn" onClick={session.restart} aria-label={t('hud.restart')}>
        ⟲
      </button>
      <HintButton disabled={phase !== 'planning'} onClick={session.askHint} />
    </div>
  );

  return (
    <motion.div className="pointer-events-none absolute inset-0" data-phase={phase} data-mode={mode} data-testid="hud" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      {/* top: level + moves + stars */}
      <div className="safe-top pointer-events-auto absolute inset-x-0 top-0 flex flex-col items-center gap-2 px-3">
        <div className="chip gap-3 text-base">
          <span title={run ? t('map.timeAttack') : MODE_LABEL()[mode]} aria-label={run ? t('map.timeAttack') : t('hud.modeLabel', { mode: MODE_LABEL()[mode] })}>
            {run ? '⏱' : MODE_ICON[mode]}
          </span>
          <span className="max-w-[40vw] truncate">{levelText(level, 'title')}</span>
          <span className="text-ink-soft" aria-label={t('hud.movesPar', { n: state.moves, par })}>
            {state.moves}/{par}
          </span>
          {!run && (
            <span className="tracking-tight text-star" aria-label={`On track for ${starsNow} stars`}>
              {[1, 2, 3].map((n) => (n <= starsNow ? '★' : '☆')).join('')}
            </span>
          )}
          {run && (
            <span className="text-ink-soft" aria-label={`Level ${run.index + 1} of ${run.ids.length}`}>
              {run.index + 1}/{run.ids.length}
            </span>
          )}
        </div>
        {showRules && (
          <div className="flex flex-wrap justify-center gap-1.5" aria-label={t('pause.rules')}>
            {chips.map((c, i) => (
              <span key={i} className={`chip px-2 py-1 text-[13px] ${c.tone === 'warn' ? 'bg-sun!' : ''}`} title={c.label} aria-label={c.label}>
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
        <div className={`flex flex-col gap-1.5 ${leftHanded ? 'items-start' : 'items-end'}`}>
          {multiBoat && phase === 'planning' && (
            <div className="flex gap-1 rounded-2xl bg-white/85 p-1 shadow" role="radiogroup" aria-label={t('hud.chooseBoat')}>
              {level.boats.map((b) => {
                const on = b.id === activeBoat;
                const loc = state.boats[b.id]!.location;
                return (
                  <button
                    key={b.id}
                    role="radio"
                    aria-checked={on}
                    className={`rounded-xl px-2.5 py-1 text-[13px] font-bold ${on ? 'bg-water text-ink' : 'text-ink'}`}
                    onClick={() => {
                      audio.play('tap');
                      session.selectBoat(b.id);
                    }}
                    aria-label={t('hud.boatAt', { boat: b.id === 'boat' ? t('hud.mainBoat') : t('hud.raft'), place: placeName(level, loc) })}
                  >
                    {(b as { skin?: string }).skin === 'raft' ? '🪵' : (b as { skin?: string }).skin === 'motor' ? '🚤' : '⛵'} {placeEmoji(level, loc)}
                  </button>
                );
              })}
            </div>
          )}
          {showDests && (
            <div className="flex max-w-[64vw] flex-wrap justify-end gap-1 rounded-2xl bg-white/85 p-1 shadow" role="radiogroup" aria-label={t('hud.whereTo')}>
              {dests.map((d) => {
                const on = d === to;
                return (
                  <button
                    key={d}
                    role="radio"
                    aria-checked={on}
                    className={`rounded-xl px-2.5 py-1 text-[13px] font-bold ${on ? 'bg-leaf text-ink' : 'text-ink'}`}
                    onClick={() => {
                      audio.play('tap');
                      session.setDest(d);
                    }}
                  >
                    {placeEmoji(level, d)} {placeName(level, d)}
                  </button>
                );
              })}
            </div>
          )}
          <AnimatePresence>
            {warn && phase === 'planning' && (
              <motion.div
                className="max-w-[60vw] rounded-2xl bg-cream px-3 py-1.5 text-right text-[13px] font-semibold text-ink shadow"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                ⚠️ {warnLine(level, preview.failures[0]!)}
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
                return session.say(t('hud.tapSomeone'));
              }
              session.row();
            }}
            aria-label={`${warn ? t('hud.rowRisky') : t('hud.row')}${to ? ` ${t('hud.toPlace', { place: placeName(level, to) })}` : ''}`}
          >
            {warn ? `${t('hud.row')} ⚠️` : `${t('hud.row')} ⛵`}
          </motion.button>
        </div>
      </div>

      <AnimatePresence>
        {phase === 'failed' && failures && <FailOverlay key="fail" failures={failures} level={level} canUndo={history.length > 1} />}
        {win && !run && (
          <WinOverlay
            key="win"
            win={win}
            hasNext={!!next && next.world === level.world}
            onNext={() => next && onPlay(next.id)}
            onReplay={session.restart}
            onLevels={onExit}
            undos={undos}
          />
        )}
        {run?.over && <RunOverlay key="run" run={run} onExit={onExit} />}
        {paused && <PauseMenu key="pause" level={level} onExit={onExit} />}
        {showRuleCard && !run && <RuleCard key="rule" card={level.ruleCard!} level={level} />}
      </AnimatePresence>
    </motion.div>
  );
}


function warnLine(level: Level, f: { code: string; involved: string[]; location: string }): string {
  if (f.code === 'overweight') return t('hud.warnHeavy');
  if (f.code === 'timeBudget') return t('hud.warnLantern');
  const names = f.involved.map((id) => level.entities.find((e) => e.id === id)).filter(Boolean);
  const victim = names[names.length - 1];
  const who = victim ? `${(victim as { emoji?: string }).emoji ?? ''} ${victim.name ?? ''}`.trim() : t('hud.someone');
  return t('hud.nervous', { who });
}

/** The hint button shows how many free hints are left today. */
function HintButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  useT();
  const perDay = useRemoteConfig((c) => c.hints_per_day);
  const left = useProgress((p) => (p.hints.day === new Date().toISOString().slice(0, 10) ? p.hints.left : perDay));
  return (
    <button className="btn-icon btn relative" onClick={onClick} disabled={disabled} aria-label={t('hud.hint', { n: left })}>
      💡
      <span className={`absolute -top-1 -right-1 grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold ${left > 0 ? 'bg-sun text-ink' : 'bg-ink/40 text-white'}`}>{left}</span>
    </button>
  );
}
