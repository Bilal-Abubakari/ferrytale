import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Locale } from '../i18n/i18n';
import type { Mode } from './progress';

export type QualitySetting = 'auto' | 'low' | 'medium' | 'high';

export interface Settings {
  musicVolume: number;
  sfxVolume: number;
  haptics: boolean;
  quality: QualitySetting;
  liteMode: boolean;
  reducedMotion: boolean;
  showWeights: boolean;
  showRuleReminders: boolean;
  leftHanded: boolean;
  defaultMode: Mode;
  /** UI language; null = follow the device. */
  language: Locale | null;
  set(patch: Partial<Omit<Settings, 'set'>>): void;
}

const prefersReduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const saveData = typeof navigator !== 'undefined' && (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      musicVolume: 0.6,
      sfxVolume: 0.8,
      haptics: true,
      quality: 'auto',
      liteMode: saveData,
      reducedMotion: prefersReduced,
      showWeights: false,
      showRuleReminders: true,
      leftHanded: false,
      defaultMode: 'chill',
      language: null,
      set: (patch) => set(patch),
    }),
    { name: 'ferrytale.settings', version: 1 },
  ),
);
