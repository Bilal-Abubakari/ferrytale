/**
 * One-screen animated explanations of each mechanic, shown the first time it
 * appears (and re-openable from the pause menu). Pure emoji + motion so they
 * load instantly and read at a glance.
 */
import { motion, type TargetAndTransition, type Transition } from 'framer-motion';
import type { ReactNode } from 'react';
import type { Level } from '../state/session';

const loop = (duration: number, extra: Transition = {}): Transition => ({ duration, repeat: Infinity, ease: 'easeInOut' as const, ...extra });

function Stage({ children, h = 'h-28' }: { children: ReactNode; h?: string }) {
  return (
    <div className={`relative mx-auto my-5 w-64 ${h}`} aria-hidden>
      {children}
    </div>
  );
}

const E = ({ children, className = '', animate, transition }: { children: ReactNode; className?: string; animate?: TargetAndTransition; transition?: Transition }) => (
  <motion.span className={`absolute text-5xl ${className}`} animate={animate} transition={transition}>
    {children}
  </motion.span>
);

export interface RuleCardDef {
  title: string;
  body: string;
  art(emoji: (id: string, fallback: string) => string): ReactNode;
}

export const RULE_CARDS: Record<string, RuleCardDef> = {
  pairs: {
    title: "Some pairs can't be left alone",
    body: 'When the farmer rows away, the wolf will chase the goat. Never leave a risky pair without a guardian.',
    art: (e) => (
      <Stage>
        <E className="top-8 left-8" animate={{ x: [0, 50, 0] }} transition={loop(2.4)}>
          {e('wolf', '🐺')}
        </E>
        <E className="top-8 right-8" animate={{ x: [0, 16, 0], rotate: [0, -10, 0] }} transition={loop(2.4)}>
          {e('goat', '🐐')}
        </E>
        <E className="top-0 left-1/2 -translate-x-1/2" animate={{ opacity: [1, 0, 1], y: [0, -10, 0] }} transition={loop(2.4, { times: [0, 0.5, 1] })}>
          {e('farmer', '🧑‍🌾')}
        </E>
      </Stage>
    ),
  },
  weight: {
    title: 'Mind the weight',
    body: 'The boat only carries so many kilograms. Watch the ⚖️ gauge: it turns red before the boat sinks.',
    art: () => (
      <div className="mx-auto my-5 flex items-end justify-center gap-3 text-5xl" aria-hidden>
        <motion.span animate={{ y: [0, -8, 0] }} transition={loop(1.2)}>
          👧👧
        </motion.span>
        <span>⚖️</span>
        <motion.span animate={{ y: [0, 10, 0], rotate: [0, 8, 0] }} transition={loop(1.6)}>
          🛶
        </motion.span>
      </div>
    ),
  },
  outnumber: {
    title: "Don't let the witches outnumber",
    body: 'Wherever villagers are, witches must never outnumber them, on either bank or in the boat. If they do… ribbit. A bank with no villagers at all is safe.',
    art: () => (
      <Stage>
        <E className="top-6 left-6">🧙‍♀️</E>
        <E className="top-6 left-20">🧙‍♀️</E>
        <E className="top-6 right-6" animate={{ scale: [1, 1, 0, 0, 1], opacity: [1, 1, 0, 0, 1] }} transition={loop(3, { times: [0, 0.4, 0.5, 0.9, 1] })}>
          🧑
        </E>
        <E className="top-6 right-6" animate={{ scale: [0, 0, 1.2, 1, 0], opacity: [0, 0, 1, 1, 0] }} transition={loop(3, { times: [0, 0.45, 0.55, 0.9, 1] })}>
          🐸
        </E>
      </Stage>
    ),
  },
  couples: {
    title: 'Jealous couples',
    body: 'Nobody may be with another person’s partner unless their own partner is there too. Keep each pair together, or keep them apart from the others.',
    art: () => (
      <Stage>
        <E className="top-6 left-4">🤴</E>
        <E className="top-6 left-20" animate={{ x: [0, 40, 40, 0] }} transition={loop(3, { times: [0, 0.3, 0.7, 1] })}>
          👸
        </E>
        <E className="top-6 right-4" animate={{ rotate: [0, 0, 20, -20, 0] }} transition={loop(3)}>
          🫅
        </E>
        <E className="-top-2 right-16 text-3xl" animate={{ opacity: [0, 0, 1, 1, 0] }} transition={loop(3, { times: [0, 0.3, 0.4, 0.7, 1] })}>
          😤
        </E>
      </Stage>
    ),
  },
  guardian: {
    title: 'Someone has to watch them',
    body: 'Some characters need a grown-up nearby. Leave the kids with a stranger, or the thief without the officer, and there’ll be trouble.',
    art: () => (
      <Stage>
        <E className="top-6 left-6">👮</E>
        <E className="top-6 right-6" animate={{ x: [0, -20, 0] }} transition={loop(2)}>
          🦹
        </E>
        <E className="top-6 left-1/2 -translate-x-1/2" animate={{ y: [0, -6, 0] }} transition={loop(1)}>
          👦
        </E>
        <E className="-top-3 left-14 text-3xl" animate={{ opacity: [0, 1, 0] }} transition={loop(2)}>
          ☝️
        </E>
      </Stage>
    ),
  },
  time: {
    title: 'The lantern is burning down',
    body: 'Each crossing takes as long as the slowest person aboard. Get everyone across before the lantern runs out. Pair the slow walkers together!',
    art: () => (
      <div className="mx-auto my-5 flex items-center justify-center gap-4" aria-hidden>
        <motion.span className="text-5xl" animate={{ scale: [1, 1.1, 1], opacity: [1, 0.8, 1] }} transition={loop(1.2)}>
          🏮
        </motion.span>
        <div className="h-4 w-32 overflow-hidden rounded-full bg-ink/15">
          <motion.div className="h-full rounded-full bg-sun" animate={{ width: ['100%', '10%'] }} transition={{ duration: 4, repeat: Infinity, ease: 'linear' }} />
        </div>
      </div>
    ),
  },
  islands: {
    title: 'Islands in the river',
    body: 'Some rivers have islands. Row to an island to drop someone off. Pick where to row with the destination buttons above the Row button.',
    art: () => (
      <Stage>
        <span className="absolute top-12 left-2 text-4xl">🏝️</span>
        <span className="absolute top-12 right-2 text-4xl">🏝️</span>
        <E className="top-3 left-6 text-4xl" animate={{ x: [0, 90, 180, 90, 0], y: [0, 14, 0, 14, 0] }} transition={loop(4)}>
          🚣
        </E>
      </Stage>
    ),
  },
  currents: {
    title: 'Watch the current',
    body: 'A strong current can sweep the boat somewhere you didn’t aim for. Read where it flows (the foam streaks show it) and plan around the drift.',
    art: () => (
      <Stage>
        <motion.span className="absolute top-12 left-0 text-3xl tracking-widest text-water" animate={{ x: [0, 30] }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}>
          〰️〰️〰️
        </motion.span>
        <E className="top-2 left-8 text-4xl" animate={{ x: [0, 120], y: [0, 20] }} transition={loop(2.6)}>
          🛶
        </E>
      </Stage>
    ),
  },
  twoBoats: {
    title: 'Two boats',
    body: 'Now there are two boats. Tap a boat (or press B) to choose which one you’re loading. Each one stays where you left it.',
    art: () => (
      <Stage>
        <E className="top-4 left-6 text-4xl" animate={{ y: [0, 30, 0] }} transition={loop(3)}>
          🚣
        </E>
        <E className="top-4 right-6 text-4xl" animate={{ y: [30, 0, 30] }} transition={loop(3)}>
          🛶
        </E>
      </Stage>
    ),
  },
  fuel: {
    title: 'Limited fuel',
    body: 'The motorboat burns fuel on every crossing. Watch the ⛽ counter: when it’s empty the boat can’t move.',
    art: () => (
      <div className="mx-auto my-5 flex items-center justify-center gap-3 text-5xl" aria-hidden>
        <span>⛽</span>
        <motion.span className="text-3xl font-bold" animate={{ opacity: [1, 0.3, 1] }} transition={loop(1.2)}>
          3 → 2 → 1
        </motion.span>
      </div>
    ),
  },
};

export function ruleCardFor(card: string): RuleCardDef {
  return RULE_CARDS[card] ?? { title: card, body: '', art: () => null };
}

export const emojiLookup = (level: Level) => (id: string, fallback: string) =>
  (level.entities.find((e) => e.id === id) as { emoji?: string } | undefined)?.emoji ?? fallback;
