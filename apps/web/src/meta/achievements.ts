/**
 * Thirty achievements, checked against progress after every win, failure,
 * daily result and share. Pure data + predicates, so they work offline and
 * sync with the rest of the save.
 */
import { levels } from '@ferrytale/levels';
import { totalStars, useProgress, type LevelRecord, type Stats } from '../state/progress';
import { tr } from '../i18n/i18n';

export interface Achievement {
  id: string;
  icon: string;
  title: string;
  desc: string;
  test(ctx: Ctx): boolean;
}

interface Ctx {
  levels: Record<string, LevelRecord>;
  stats: Stats;
  stars: number;
  daily: number;
  streakBest: number;
  bestRun: number;
}

const worldDone = (ctx: Ctx, w: number) => levels.filter((l) => l.world === w).every((l) => ctx.levels[l.id]);
const worldStars = (ctx: Ctx, w: number) => levels.filter((l) => l.world === w).every((l) => ctx.levels[l.id]?.stars === 3);
const bossDone = (ctx: Ctx, w: number) => {
  const ws = levels.filter((l) => l.world === w);
  return !!ctx.levels[ws[ws.length - 1]!.id];
};
const WORLD_NAMES = ['', 'Meadow', 'Harbor', 'Witchwood', 'Castle', 'Rapids', 'Lantern', 'Storm'];

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-crossing', icon: '🛶', title: 'First Crossing', desc: 'Win your first level.', test: (c) => c.stats.wins >= 1 },
  { id: 'oops', icon: '💥', title: 'Learning the Hard Way', desc: 'Fail a crossing. It happens to every ferry captain.', test: (c) => c.stats.fails >= 1 },
  { id: 'perfectionist', icon: '🎯', title: 'Perfectionist', desc: 'Finish 10 levels in exactly par moves.', test: (c) => c.stats.perfect >= 10 },
  { id: 'flawless', icon: '💎', title: 'Flawless', desc: 'Win 5 levels with no hints, undos or failures.', test: (c) => c.stats.flawless >= 5 },
  { id: 'stars-30', icon: '⭐', title: 'Starstruck', desc: 'Collect 30 stars.', test: (c) => c.stars >= 30 },
  { id: 'stars-100', icon: '🌟', title: 'Constellation', desc: 'Collect 100 stars.', test: (c) => c.stars >= 100 },
  { id: 'stars-210', icon: '✨', title: 'Every Star in the Sky', desc: 'Collect all 210 stars.', test: (c) => c.stars >= 210 },
  ...[1, 2, 3, 4, 5, 6, 7].map(
    (w): Achievement => ({
      id: `boss-${w}`,
      icon: ['', '🌾', '⚓', '🧙‍♀️', '👑', '🌴', '🏮', '⛈️'][w]!,
      title: `${WORLD_NAMES[w]} Champion`,
      desc: `Beat the boss of World ${w}.`,
      test: (c) => bossDone(c, w),
    }),
  ),
  { id: 'no-frogs', icon: '🐸', title: 'No Frogs Today', desc: 'Finish every Witchwood level without a single failure there.', test: (c) => worldDone(c, 3) && !c.stats.worldFails['3'] },
  { id: 'ribbit', icon: '🪷', title: 'Ribbit', desc: 'Get turned into frogs 5 times.', test: (c) => (c.stats.failsBy.frog ?? 0) >= 5 },
  { id: 'glub', icon: '🛟', title: 'Glub Glub', desc: 'Sink the boat.', test: (c) => (c.stats.failsBy.sink ?? 0) >= 1 },
  { id: 'drama', icon: '😤', title: 'Royal Drama', desc: 'Cause 3 royal sulks.', test: (c) => (c.stats.failsBy.sulk ?? 0) >= 3 },
  { id: 'lights-out', icon: '🕯️', title: 'Lights Out', desc: 'Let the lantern burn out.', test: (c) => (c.stats.failsBy.lanternOut ?? 0) >= 1 },
  { id: 'meadow-stars', icon: '🌻', title: 'Golden Meadow', desc: '3 stars on every Meadow level.', test: (c) => worldStars(c, 1) },
  { id: 'storm-stars', icon: '🌩️', title: 'Eye of the Storm', desc: '3 stars on every Storm Delta level.', test: (c) => worldStars(c, 7) },
  { id: 'expert-10', icon: '🔥', title: 'Expert Ferryman', desc: 'Win 10 levels on Expert.', test: (c) => c.stats.expertWins >= 10 },
  { id: 'speed', icon: '⚡', title: 'Speed Ferry', desc: 'Win a level in under 20 seconds.', test: (c) => c.stats.fastestWinMs > 0 && c.stats.fastestWinMs < 20_000 },
  { id: 'no-hints', icon: '🧠', title: 'Own Wits', desc: 'Win 25 levels without using a hint.', test: (c) => c.stats.noHintWins >= 25 },
  { id: 'all-70', icon: '🏆', title: 'Every Crossing', desc: 'Finish all 70 levels.', test: (c) => levels.every((l) => c.levels[l.id]) },
  { id: 'daily-1', icon: '📅', title: 'Daily Ferry', desc: 'Solve your first Daily Puzzle.', test: (c) => c.daily >= 1 },
  { id: 'daily-30', icon: '🗓️', title: 'Regular Passenger', desc: 'Solve 30 Daily Puzzles.', test: (c) => c.daily >= 30 },
  { id: 'streak-7', icon: '🔗', title: 'Week on the Water', desc: 'Reach a 7-day streak.', test: (c) => c.streakBest >= 7 },
  { id: 'streak-30', icon: '⛓️', title: 'Unbroken', desc: 'Reach a 30-day streak.', test: (c) => c.streakBest >= 30 },
  { id: 'time-attack', icon: '⏱️', title: 'Against the Clock', desc: 'Finish a Time Attack run.', test: (c) => c.stats.runsFinished >= 1 },
  { id: 'run-10k', icon: '🏁', title: 'Ten Thousand', desc: 'Score 10,000 in one Time Attack run.', test: (c) => c.bestRun >= 10_000 },
  { id: 'share', icon: '📣', title: 'Show and Tell', desc: 'Share a Daily result.', test: (c) => c.stats.sharedResults >= 1 },
  { id: 'friend', icon: '🤝', title: 'Crew Mate', desc: 'Add a friend with their code.', test: (c) => c.stats.friendsAdded >= 1 },
];

/** Check every achievement; returns the ones unlocked just now. */
export function checkAchievements(): Achievement[] {
  const p = useProgress.getState();
  const ctx: Ctx = {
    levels: p.levels,
    stats: p.stats,
    stars: totalStars(p.levels),
    daily: Object.keys(p.daily).length,
    streakBest: p.streak.best,
    bestRun: p.bestRun,
  };
  return ACHIEVEMENTS.filter((a) => !p.achievements[a.id] && a.test(ctx) && p.unlock(a.id));
}

export const achievementTitle = (id: string): string => {
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  return a ? tr(`ach.${id}.title`, a.title) : id;
};
export const achievementDesc = (id: string): string => {
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  return a ? tr(`ach.${id}.desc`, a.desc) : '';
};
