import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { audio } from '../audio/audio';

/** A full-height menu screen over the living backdrop: title, back button, scrolling body. */
export function Sheet({ title, onBack, children, label }: { title: ReactNode; onBack(): void; children: ReactNode; label: string }) {
  return (
    <motion.div
      className="safe-top safe-bottom pointer-events-auto absolute inset-0 z-10 flex flex-col items-center bg-ink/25 px-3 backdrop-blur-[2px]"
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 30 }}
      role="dialog"
      aria-label={label}
    >
      <div className="mt-3 flex w-full max-w-lg items-center gap-2">
        <button
          className="btn btn-icon"
          aria-label="Back"
          onClick={() => {
            audio.play('tap');
            onBack();
          }}
        >
          ←
        </button>
        <h2 className="flex-1 text-center text-2xl font-bold text-paper drop-shadow-[0_2px_0_rgba(36,50,59,0.4)]">{title}</h2>
        <div className="w-14" />
      </div>
      <div className="mt-3 mb-3 w-full max-w-lg flex-1 overflow-y-auto rounded-[28px] bg-paper p-4 shadow-2xl">{children}</div>
    </motion.div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: [NoInfer<T>, string][]; value: T; onChange: (v: NoInfer<T>) => void }) {
  return (
    <div className="mb-3 flex gap-1 rounded-full bg-ink/8 p-1" role="tablist">
      {tabs.map(([id, label]) => (
        <button
          key={id}
          role="tab"
          aria-selected={value === id}
          className={`min-h-11 flex-1 rounded-full px-2 text-[15px] font-semibold transition-colors ${value === id ? 'bg-sun text-ink shadow' : 'text-ink-soft'}`}
          onClick={() => {
            audio.play('tap');
            onChange(id);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export const fmtTime = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function OfflineNote() {
  return <p className="rounded-2xl bg-ink/5 p-3 text-sm text-ink-soft">Online features are off on this device right now. Your progress is saved here and will sync when you're back online.</p>;
}
