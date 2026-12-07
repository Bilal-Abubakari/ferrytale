import { boatLoad, destinations, previewMove, type Constraint, type GameState } from '@ferrytale/engine';
import { levels, solutions, worlds } from '@ferrytale/levels';
import { useEffect, useMemo, useState } from 'react';
import { current, useDebug } from './store';

const EFFECT_EMOJI: Record<string, string> = {
  frog: '🐸',
  chase: '💨',
  munch: '😋',
  peck: '🪶',
  bark: '🗯️',
  swoop: '🪽',
  sink: '🛟',
  lanternOut: '🕯️',
  scold: '👮',
  sulk: '😤',
};

function ruleText(c: Constraint, names: (ids?: string[]) => string): string {
  if (c.message) return c.message;
  switch (c.type) {
    case 'unattendedPair':
      return `${names(c.a.ids)} + ${names(c.b.ids)} need ${names(c.guardian.ids)}`;
    case 'outnumber':
      return 'Victims may not be outnumbered';
    case 'guardianRequired':
      return `${names(c.subject.ids)} needs a guardian`;
    case 'jealousCouples':
      return 'Jealous couples';
    case 'timeBudget':
      return `Everyone across within ${c.budgetSec}s`;
    case 'tripLimit':
      return `At most ${c.maxTrips} crossings`;
    case 'oneWay':
      return `${c.from} → ${c.to} is one-way`;
    case 'current':
      return `Current drifts ${c.from} → ${c.to} boats to ${c.driftTo}`;
  }
}

export function DebugBoard() {
  const s = useDebug();
  const state = current(s);
  const { level } = s;
  const boat = level.boats[0]!;
  const boatAt = state.boats[boat.id]!.location;
  const locations = level.locations ?? ['left', 'right'];
  const sol = solutions[level.id]!;
  const [showSolution, setShowSolution] = useState(false);
  const byId = useMemo(() => new Map(level.entities.map((e) => [e.id, e])), [level]);
  const names = (ids?: string[]) => (ids ?? []).map((i) => byId.get(i)?.name ?? byId.get(i)?.kind ?? i).join('/') || 'someone';

  const load = boatLoad(level, boat.id, s.crew);
  const dests = destinations(level, state, boat.id);
  const preview = (to: string) =>
    previewMove(level, state, { boatId: boat.id, passengers: s.crew, from: boatAt, to });

  // Keyboard play: digits toggle the Nth character on the boat's bank, Enter rows, U/R/H.
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.target instanceof HTMLSelectElement) return;
      const st = useDebug.getState();
      const gs = current(st);
      const bank = st.level.entities.filter((e) => gs.positions[e.id] === gs.boats[st.level.boats[0]!.id]!.location);
      if (/^[1-9]$/.test(ev.key)) {
        const e = bank[Number(ev.key) - 1];
        if (e) st.toggle(e.id);
      } else if (ev.key === 'Enter') {
        const d = destinations(st.level, gs, st.level.boats[0]!.id);
        if (d.length === 1) st.row(d[0]!);
      } else if (ev.key === 'u') st.undo();
      else if (ev.key === 'r') st.restart();
      else if (ev.key === 'h') st.askHint();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const idx = levels.findIndex((l) => l.id === level.id);
  const budget = level.constraints.find((c) => c.type === 'timeBudget');
  const announce = s.failures
    ? s.failures[0]!.message
    : s.win
      ? `Solved in ${state.moves} moves. ${s.win.stars} stars.`
      : `${s.crew.length ? s.crew.map((c) => byId.get(c)?.name ?? c).join(', ') + ' in the boat. ' : ''}Boat: ${load.count} of ${load.seats} seats.`;

  return (
    <div className="board">
      <header>
        <h1>
          Ferrytale <small>debug board</small>
        </h1>
        <div className="picker">
          <button onClick={() => idx > 0 && s.load(levels[idx - 1]!.id)} disabled={idx <= 0} aria-label="Previous level">
            ◀
          </button>
          <select value={level.id} onChange={(e) => s.load(e.target.value)} aria-label="Level">
            {worlds
              .filter((w) => levels.some((l) => l.world === w.world))
              .map((w) => (
                <optgroup key={w.world} label={`${w.world}. ${w.name} (${w.mechanic})`}>
                  {levels
                    .filter((l) => l.world === w.world)
                    .map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.id} · {l.title} · par {l.par}
                        {l.flags?.length ? ` [${l.flags.join(', ')}]` : ''}
                      </option>
                    ))}
                </optgroup>
              ))}
          </select>
          <button
            onClick={() => idx < levels.length - 1 && s.load(levels[idx + 1]!.id)}
            disabled={idx >= levels.length - 1}
            aria-label="Next level"
          >
            ▶
          </button>
        </div>
      </header>

      <section className="card">
        <h2>
          {level.title} <span className="muted">{level.id}</span>
        </h2>
        <p>{level.intro}</p>
        <ul className="rules">
          <li>
            ⛵ {boat.seats} seats{boat.maxWeightKg ? ` · max ${boat.maxWeightKg} kg` : ''}
            {boat.requiresRower ? ' · needs a rower (🚣)' : ''}
          </li>
          {level.constraints.map((c, i) => (
            <li key={i}>
              {c.effect ? EFFECT_EMOJI[c.effect] ?? '⚠️' : '⚠️'} {ruleText(c, names)}
            </li>
          ))}
        </ul>
        <p className="muted">
          Solver: par {sol.par} · {sol.stats.reachableStates} safe states · branching {sol.stats.branching} · difficulty{' '}
          {sol.stats.difficulty} · 3★ ≤ {sol.stars.three} · 2★ ≤ {sol.stars.two}
        </p>
      </section>

      <div className="river" style={{ gridTemplateColumns: `repeat(${locations.length}, 1fr)` }}>
        {locations.map((loc) => (
          <Bank
            key={loc}
            loc={loc}
            state={state}
            boatHere={boatAt === loc}
            crew={s.crew}
            hint={s.hint}
            onToggle={s.toggle}
          >
            {boatAt === loc && (
              <div className={`boat ${load.overSeats || load.overweight || (!load.hasRower && load.count > 0) ? 'bad' : ''}`}>
                <div className="boat-title">⛵ Boat</div>
                <div className="seats" aria-label={`${load.count} of ${load.seats} seats`}>
                  {Array.from({ length: Math.max(load.seats, s.crew.length) }, (_, i) => {
                    const id = s.crew[i];
                    const e = id ? byId.get(id) : undefined;
                    return (
                      <button
                        key={i}
                        className={`seat ${e ? 'full' : ''} ${i >= load.seats ? 'over' : ''}`}
                        onClick={() => id && s.toggle(id)}
                        disabled={!id}
                        aria-label={e ? `Unboard ${e.name ?? e.kind}` : 'Empty seat'}
                      >
                        {e ? e.emoji : '·'}
                      </button>
                    );
                  })}
                </div>
                <div className="gauges">
                  <span className={load.overSeats ? 'red' : ''}>
                    🪑 {load.count}/{load.seats}
                  </span>
                  {load.maxWeightKg !== null && (
                    <span className={load.overweight ? 'red' : ''}>
                      ⚖️ {load.weightKg}/{load.maxWeightKg} kg
                    </span>
                  )}
                  <span className={load.hasRower ? '' : 'red'}>🚣 {load.hasRower ? 'rower ✓' : 'no rower'}</span>
                </div>
                <div className="row-buttons">
                  {dests.map((to) => {
                    const p = preview(to);
                    const warn = p.kind === 'failed' ? p.failures[0]!.message : null;
                    const isHint = s.hint?.to === to && s.hint.passengers.join() === [...s.crew].sort(sortBy(level)).join();
                    return (
                      <button
                        key={to}
                        className={`row ${p.kind === 'invalid' ? 'disabled' : ''} ${warn ? 'warn' : ''} ${isHint ? 'hinted' : ''}`}
                        disabled={state.status !== 'playing' || p.kind === 'invalid'}
                        onClick={() => s.row(to)}
                        title={p.kind === 'invalid' ? p.message : (warn ?? 'Safe crossing')}
                      >
                        Row to {to} {warn ? '⚠️' : ''}
                      </button>
                    );
                  })}
                </div>
                {s.crew.length > 0 &&
                  dests.map((to) => {
                    const p = preview(to);
                    return p.kind === 'failed' ? (
                      <p key={to} className="preview">
                        Chill preview → {to}: {p.failures[0]!.message}
                      </p>
                    ) : null;
                  })}
              </div>
            )}
          </Bank>
        ))}
      </div>

      <section className="status">
        <span>
          Moves <b>{state.moves}</b> / par {sol.par}
        </span>
        {budget && budget.type === 'timeBudget' && (
          <span>
            ⏱ {state.elapsedSec} / {budget.budgetSec}s
          </span>
        )}
        <span>Hints used {s.hintsUsed}</span>
        {s.lastMessage && <span className="note">{s.lastMessage}</span>}
      </section>

      <section className="controls">
        <button onClick={s.undo} disabled={s.history.length <= 1}>
          ↶ Undo <kbd>U</kbd>
        </button>
        <button onClick={s.restart}>⟲ Restart <kbd>R</kbd></button>
        <button onClick={s.askHint} disabled={state.status !== 'playing'}>
          💡 Hint <kbd>H</kbd>
        </button>
        <button onClick={() => setShowSolution((v) => !v)}>{showSolution ? 'Hide' : 'Show'} solution</button>
      </section>
      {s.hint && (
        <p className="hint" role="status">
          💡 Next: take <b>{s.hint.passengers.map((p) => byId.get(p)?.name ?? p).join(' + ')}</b> from {s.hint.from} to{' '}
          {s.hint.to}.
        </p>
      )}
      {showSolution && (
        <ol className="solution">
          {sol.solution.map((m, i) => (
            <li key={i} className={i < state.moves ? 'done' : ''}>
              {m.passengers.map((p) => byId.get(p)?.emoji ?? p).join(' ')} {m.from} → {m.to}
            </li>
          ))}
        </ol>
      )}
      <p className="muted keys">Keys: 1–9 board the Nth character on the boat's side · Enter rows · U undo · R restart · H hint</p>

      <div className="sr-only" aria-live="polite">
        {announce}
      </div>

      {s.failures && (
        <div className="overlay" role="dialog" aria-label="Crossing failed">
          <div className="panel fail">
            <div className="big">{EFFECT_EMOJI[s.failures[0]!.effect] ?? '💥'}</div>
            <h3>Oops!</h3>
            {s.failures.map((f, i) => (
              <p key={i}>
                {f.message} <span className="muted">({f.location === 'boat' ? 'in the boat' : `on the ${f.location} side`})</span>
              </p>
            ))}
            <div className="row-buttons">
              <button className="primary" onClick={s.restart} autoFocus>
                Retry
              </button>
              <button onClick={s.undo}>Undo last move</button>
            </div>
          </div>
        </div>
      )}

      {s.win && (
        <div className="overlay" role="dialog" aria-label="Level complete">
          <div className="panel win">
            <div className="big">{'★'.repeat(s.win.stars) + '☆'.repeat(3 - s.win.stars)}</div>
            <h3>Everyone made it across!</h3>
            <p>
              {state.moves} moves (par {sol.par}) · {s.hintsUsed} hints
            </p>
            <table>
              <tbody>
                <tr><td>Base</td><td>{s.win.score.base}</td></tr>
                <tr><td>Efficiency</td><td>+{s.win.score.efficiency}</td></tr>
                <tr><td>Time</td><td>+{s.win.score.time}</td></tr>
                <tr><td>Hints</td><td>{s.win.score.hints}</td></tr>
                <tr className="total"><td>Total</td><td>{s.win.score.total}</td></tr>
              </tbody>
            </table>
            <div className="row-buttons">
              {idx < levels.length - 1 && (
                <button className="primary" onClick={() => s.load(levels[idx + 1]!.id)} autoFocus>
                  Next level ▶
                </button>
              )}
              <button onClick={s.restart}>Play again</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const sortBy = (level: { entities: { id: string }[] }) => {
  const order = new Map(level.entities.map((e, i) => [e.id, i]));
  return (a: string, b: string) => order.get(a)! - order.get(b)!;
};

function Bank(props: {
  loc: string;
  state: GameState;
  boatHere: boolean;
  crew: string[];
  hint: { passengers: string[]; from: string } | null;
  onToggle(id: string): void;
  children?: React.ReactNode;
}) {
  const level = useDebug((s) => s.level);
  const here = level.entities.filter((e) => props.state.positions[e.id] === props.loc && !props.crew.includes(e.id));
  return (
    <div className={`bank ${props.boatHere ? 'has-boat' : ''}`} aria-label={`${props.loc} side`}>
      <h3>{props.loc}</h3>
      <div className="chars">
        {here.map((e) => {
          const hinted = props.hint?.from === props.loc && props.hint.passengers.includes(e.id);
          return (
            <button
              key={e.id}
              className={`char ${hinted ? 'hinted' : ''}`}
              onClick={() => props.onToggle(e.id)}
              disabled={!props.boatHere || props.state.status !== 'playing'}
              aria-label={`${e.name ?? e.kind}${e.canRow ? ', can row' : ''}, ${e.weightKg} kilograms. Tap to board.`}
            >
              <span className="emoji">{e.emoji ?? '🙂'}</span>
              <span className="name">{e.name ?? e.kind}</span>
              <span className="meta">
                {e.weightKg} kg{e.canRow ? ' · 🚣' : ''}
                {e.crossTimeSec !== undefined ? ` · ${e.crossTimeSec}s` : ''}
              </span>
            </button>
          );
        })}
        {here.length === 0 && <span className="muted">nobody here</span>}
      </div>
      {props.children}
    </div>
  );
}
