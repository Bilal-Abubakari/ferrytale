/**
 * Cosmetics earned with stars (no purchases, no ads): boat paint, a flag on
 * the mast and a hat for the ferry's captain (the first human rower).
 */
import { tr } from '../i18n/i18n';

export interface Cosmetic {
  id: string;
  name: string;
  icon: string;
  /** Total stars needed to unlock. */
  stars: number;
}

export interface BoatPaint extends Cosmetic {
  hull: string;
  /** Inside of the hull (what the camera mostly sees). */
  inner: string;
  trim: string;
}
export interface Flag extends Cosmetic {
  colors: [string, string];
}
export interface HatItem extends Cosmetic {
  /** A hat style the character models know (see models.tsx). */
  hat: string;
  color?: string;
}

export const BOATS: BoatPaint[] = [
  { id: 'classic', inner: '', name: 'World colours', icon: '🛶', stars: 0, hull: '', trim: '' },
  { id: 'cherry', inner: '#a8323a', name: 'Cherry Red', icon: '🍒', stars: 10, hull: '#d94a4a', trim: '#fff3e6' },
  { id: 'mint', inner: '#3e9a7c', name: 'Mint Dream', icon: '🌿', stars: 30, hull: '#5fc9a4', trim: '#f4fff9' },
  { id: 'sunset', inner: '#c9662e', name: 'Sunset', icon: '🌅', stars: 60, hull: '#ff9a4a', trim: '#5a2d6b' },
  { id: 'midnight', inner: '#1b2647', name: 'Midnight', icon: '🌙', stars: 100, hull: '#2b3a67', trim: '#ffd166' },
  { id: 'gold', inner: '#b08518', name: 'Golden Barge', icon: '🏆', stars: 180, hull: '#e8b923', trim: '#fff8d6' },
];

export const FLAGS: Flag[] = [
  { id: 'none', name: 'No flag', icon: '➖', stars: 0, colors: ['#ffffff', '#ffffff'] },
  { id: 'pennant', name: 'Sunny pennant', icon: '🚩', stars: 5, colors: ['#ffcf3f', '#ff7a59'] },
  { id: 'sea', name: 'Sea stripes', icon: '🌊', stars: 25, colors: ['#3fa7c4', '#ffffff'] },
  { id: 'forest', name: 'Forest', icon: '🌲', stars: 50, colors: ['#3f8f3a', '#d9f2c4'] },
  { id: 'royal', name: 'Royal', icon: '👑', stars: 90, colors: ['#6b3fa0', '#ffd166'] },
  { id: 'rainbow', name: 'Rainbow', icon: '🌈', stars: 150, colors: ['#ff5a7a', '#5fc9f4'] },
];

export const HATS: HatItem[] = [
  { id: 'none', name: 'Their own hat', icon: '🙂', stars: 0, hat: '' },
  { id: 'captain', name: 'Captain’s cap', icon: '🧢', stars: 15, hat: 'captain' },
  { id: 'sou', name: 'Sou’wester', icon: '🌧️', stars: 40, hat: 'sou' },
  { id: 'top', name: 'Top hat', icon: '🎩', stars: 70, hat: 'top', color: '#24323b' },
  { id: 'crown', name: 'Crown', icon: '👑', stars: 120, hat: 'crown' },
  { id: 'witch', name: 'Witch hat', icon: '🧙', stars: 160, hat: 'witch', color: '#4a2d6b' },
];

export const SLOTS = { boat: BOATS, flag: FLAGS, hat: HATS } as const;

/** Localised cosmetic name. */
export const cosmeticName = (slot: string, c: Cosmetic): string => tr(`cos.${slot}.${c.id}`, c.name);
