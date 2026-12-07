import { motion } from 'framer-motion';

const LETTERS = 'Ferrytale'.split('');

export function TitleScreen({ onPlay }: { onPlay(): void }) {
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
          Every crossing tells a story.
        </motion.p>
      </div>
      <motion.div
        className="mb-[8vh] flex flex-col items-center gap-3"
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.9 }}
      >
        <button className="btn btn-sun animate-pulse-ring min-w-[220px] text-2xl" style={{ minHeight: 68 }} onClick={onPlay} autoFocus>
          ⛵ Play
        </button>
      </motion.div>
    </motion.div>
  );
}
