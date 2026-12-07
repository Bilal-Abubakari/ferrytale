import { levels, worlds } from '@ferrytale/levels';
import { motion } from 'framer-motion';
import { audio } from '../audio/audio';
import { isUnlocked, useProgress } from '../state/progress';

const dev = new URLSearchParams(location.search).has('dev');

export function LevelSelect({ onPick, onBack }: { onPick(id: string): void; onBack(): void }) {
  const records = useProgress((s) => s.levels);
  const shown = worlds.filter((w) => levels.some((l) => l.world === w.world));
  const total = levels.reduce((n, l) => n + (records[l.id]?.stars ?? 0), 0);
  return (
    <motion.div
      className="safe-top safe-bottom absolute inset-0 flex flex-col"
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 30 }}
    >
      <div className="flex items-center justify-between px-4">
        <button className="btn-icon btn" onClick={onBack} aria-label="Back">
          ←
        </button>
        <span className="chip text-base">⭐ {total}</span>
      </div>
      <div className="mt-2 flex-1 overflow-y-auto px-4 pb-8">
        {shown.map((w) => {
          const ws = levels.filter((l) => l.world === w.world);
          const preview = w.world !== 1;
          return (
            <section key={w.world} className="mx-auto mt-4 max-w-md rounded-[28px] bg-paper/92 p-4 shadow-xl backdrop-blur">
              <h2 className="text-2xl font-bold">
                {w.world}. {w.name}
              </h2>
              <p className="text-sm text-ink-soft">
                {w.biome} · {w.mechanic}
                {preview && ' · preview in meadow colours until Phase 3'}
              </p>
              <WorldPath
                world={ws.map((l) => ({ id: l.id, index: l.index, title: l.title, boss: l.flags?.includes('boss') ?? false }))}
                records={records}
                onPick={(id) => {
                  audio.play('tap');
                  onPick(id);
                }}
              />
            </section>
          );
        })}
      </div>
    </motion.div>
  );
}

function WorldPath({
  world,
  records,
  onPick,
}: {
  world: { id: string; index: number; title: string; boss: boolean }[];
  records: ReturnType<typeof useProgress.getState>['levels'];
  onPick(id: string): void;
}) {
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
        <path d={d} fill="none" stroke="#8fd3f4" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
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
            aria-label={`Level ${l.index}: ${l.title}. ${open ? (rec ? `${rec.stars} stars` : 'Not played') : 'Locked'}`}
          >
            <span
              className={`grid place-items-center rounded-full border-4 border-white font-bold shadow-lg ${
                l.boss ? 'h-16 w-16 text-2xl' : 'h-13 w-13 text-xl'
              } ${rec ? 'bg-leaf text-white' : open ? 'bg-sun text-ink' : 'bg-[#c3cbd0] text-white'}`}
              style={{ width: l.boss ? 64 : 52, height: l.boss ? 64 : 52 }}
            >
              {open ? (l.boss ? '👑' : l.index) : '🔒'}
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
