import { create } from 'zustand';
import { useSettings } from './settings';

export type Tier = 'lite' | 'low' | 'medium' | 'high';
export const TIERS: Tier[] = ['lite', 'low', 'medium', 'high'];

export interface TierSpec {
  dpr: number;
  shadows: boolean;
  shadowMapSize: number;
  post: 'none' | 'basic' | 'full';
  water: 'low' | 'high';
  density: number;
  antialias: boolean;
}

/** Each step down drops, in order: pixel ratio → shadows → post-processing → water detail. */
export function tierSpec(t: Tier): TierSpec {
  const device = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  switch (t) {
    case 'high':
      return { dpr: Math.min(device, 2), shadows: true, shadowMapSize: 2048, post: 'full', water: 'high', density: 1, antialias: true };
    case 'medium':
      return { dpr: Math.min(device, 1.5), shadows: true, shadowMapSize: 1024, post: 'basic', water: 'high', density: 1, antialias: true };
    case 'low':
      return { dpr: 1, shadows: false, shadowMapSize: 512, post: 'basic', water: 'high', density: 0.8, antialias: true };
    case 'lite':
      return { dpr: Math.min(device, 1), shadows: false, shadowMapSize: 512, post: 'none', water: 'low', density: 0.5, antialias: false };
  }
}

function initialAuto(): Tier {
  if (typeof window === 'undefined') return 'medium';
  const coarse = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (cores <= 4 && coarse) return 'low';
  return coarse ? 'medium' : 'high';
}

interface QualityState {
  auto: Tier;
  stepDown(): boolean;
  force(t: Tier | null): void;
  forced: Tier | null;
}

export const useQuality = create<QualityState>((set, get) => ({
  auto: initialAuto(),
  forced: null,
  stepDown() {
    const i = TIERS.indexOf(get().auto);
    if (i <= 0) return false;
    set({ auto: TIERS[i - 1]! });
    return true;
  },
  force: (forced) => set({ forced }),
}));

/** The tier in effect: dev override > Lite mode > explicit setting > auto. */
export function useTier(): Tier {
  const { auto, forced } = useQuality();
  const quality = useSettings((s) => s.quality);
  const lite = useSettings((s) => s.liteMode);
  if (forced) return forced;
  if (lite) return 'lite';
  if (quality !== 'auto') return quality;
  return auto;
}
