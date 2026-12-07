import { useSettings } from '../state/settings';

const patterns = {
  tap: 8,
  board: 12,
  launch: [10, 40, 18],
  win: [20, 60, 20, 60, 40],
  fail: [40, 50, 40],
} as const;

export function haptic(kind: keyof typeof patterns): void {
  if (!useSettings.getState().haptics) return;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(patterns[kind] as number | number[]);
  } catch {
    /* some browsers throw when not triggered by a gesture */
  }
}
