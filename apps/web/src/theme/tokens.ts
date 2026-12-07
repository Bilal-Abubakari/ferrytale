/** Design tokens: the single source for colours, radii, motion and type. */
export const tokens = {
  font: { display: "'Fredoka Variable', 'Fredoka', ui-rounded, system-ui, sans-serif" },
  color: {
    ink: '#24323b',
    inkSoft: '#5b6d78',
    paper: '#fffaf0',
    cream: '#fff3d6',
    sun: '#ffc94a',
    coral: '#ff7a59',
    leaf: '#5fb85a',
    sky: '#8fd3f4',
    water: '#3fa7c4',
    danger: '#e5484d',
    warn: '#f5a524',
    star: '#ffcf3f',
  },
  radius: { sm: 12, md: 18, lg: 26, pill: 999 },
  motion: {
    spring: { type: 'spring', stiffness: 420, damping: 24 } as const,
    springSoft: { type: 'spring', stiffness: 220, damping: 22 } as const,
  },
} as const;

/** Per-world 3D look: palette, light, fog, water character and post grade. */
export interface WorldLook {
  skyTop: string;
  skyBottom: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  waterDeep: string;
  waterShallow: string;
  foam: string;
  grass: string;
  grassDark: string;
  sand: string;
  sun: string;
  sunIntensity: number;
  ambient: string;
  ambientGround: string;
  ambientIntensity: number;
  cloud: string;
  saturation: number;
  bloom: number;
  night?: boolean;
  /** Water: wave strength, current speed along the river, foam amount, caustics, sun glint. */
  water: { chop: number; flow: number; foam: number; caustic: number; glint: number };
}

const calm = { chop: 1, flow: 0, foam: 1, caustic: 1, glint: 1 };

export const worldLooks: Record<number, WorldLook> = {
  1: {
    skyTop: '#6ec6f0', skyBottom: '#fff1cf', fog: '#dff1f4', fogNear: 28, fogFar: 80,
    waterDeep: '#1f7f9e', waterShallow: '#5fd0d6', foam: '#ffffff',
    grass: '#8fd16a', grassDark: '#62b24f', sand: '#f0dca4',
    sun: '#fff0d0', sunIntensity: 2.4, ambient: '#bfe3ff', ambientGround: '#7aa35a', ambientIntensity: 1.0,
    cloud: '#ffffff', saturation: 0.12, bloom: 0.35, water: calm,
  },
  2: {
    skyTop: '#5fb4e6', skyBottom: '#eaf6ff', fog: '#dcefff', fogNear: 26, fogFar: 78,
    waterDeep: '#17648f', waterShallow: '#48bfd0', foam: '#ffffff',
    grass: '#a9c97c', grassDark: '#7fa85a', sand: '#ecd9a8',
    sun: '#fff6e6', sunIntensity: 2.5, ambient: '#cfe8ff', ambientGround: '#9a9370', ambientIntensity: 1.0,
    cloud: '#ffffff', saturation: 0.1, bloom: 0.3, water: { chop: 1.3, flow: 0.15, foam: 1.1, caustic: 0.9, glint: 1.2 },
  },
  3: {
    skyTop: '#5d4f92', skyBottom: '#d3c1df', fog: '#a99cc4', fogNear: 12, fogFar: 46,
    waterDeep: '#24463f', waterShallow: '#4f7f5a', foam: '#d4e6c8',
    grass: '#5f7d46', grassDark: '#3f5a30', sand: '#7a6a4a',
    sun: '#e6d6ff', sunIntensity: 1.5, ambient: '#a093cc', ambientGround: '#3f5a30', ambientIntensity: 1.1,
    cloud: '#c9b8e0', saturation: 0.05, bloom: 0.8, water: { chop: 0.45, flow: 0.05, foam: 0.6, caustic: 0.4, glint: 0.6 },
  },
  4: {
    skyTop: '#86bfee', skyBottom: '#fde4ef', fog: '#f3e6f0', fogNear: 26, fogFar: 80,
    waterDeep: '#265f8c', waterShallow: '#58aec6', foam: '#ffffff',
    grass: '#9cc46a', grassDark: '#6f9a4a', sand: '#d8cba6',
    sun: '#fff0e0', sunIntensity: 2.3, ambient: '#f0d8ff', ambientGround: '#80955a', ambientIntensity: 1.0,
    cloud: '#ffffff', saturation: 0.12, bloom: 0.35, water: { chop: 0.7, flow: 0, foam: 0.9, caustic: 0.8, glint: 1 },
  },
  5: {
    skyTop: '#4fbfe0', skyBottom: '#eefad6', fog: '#d6f2c4', fogNear: 22, fogFar: 70,
    waterDeep: '#0f7064', waterShallow: '#3fc7a8', foam: '#ffffff',
    grass: '#62a84c', grassDark: '#3f8a3a', sand: '#d9c07a',
    sun: '#fff8d0', sunIntensity: 2.5, ambient: '#c8f0d0', ambientGround: '#2f6a2a', ambientIntensity: 1.0,
    cloud: '#ffffff', saturation: 0.06, bloom: 0.35, water: { chop: 1.5, flow: 0.9, foam: 1.5, caustic: 1.2, glint: 1.1 },
  },
  6: {
    skyTop: '#0d1433', skyBottom: '#3d3a78', fog: '#2b2d5c', fogNear: 18, fogFar: 70,
    waterDeep: '#0c1d38', waterShallow: '#23456e', foam: '#a8c4ff',
    grass: '#4a6f86', grassDark: '#36566b', sand: '#7a7b98',
    sun: '#b4c4ff', sunIntensity: 1.5, ambient: '#8a9ad8', ambientGround: '#34406a', ambientIntensity: 1.5,
    cloud: '#3a3f70', saturation: 0.08, bloom: 1.2, night: true, water: { chop: 0.5, flow: 0.08, foam: 0.5, caustic: 0.3, glint: 1.6 },
  },
  7: {
    skyTop: '#4f5b66', skyBottom: '#a5b0b9', fog: '#8d99a6', fogNear: 16, fogFar: 58,
    waterDeep: '#22404b', waterShallow: '#4c7a82', foam: '#eef4f6',
    grass: '#6f8a5a', grassDark: '#4f6a42', sand: '#a89f88',
    sun: '#dfe6ea', sunIntensity: 1.4, ambient: '#aab8c4', ambientGround: '#4f5a4a', ambientIntensity: 1.1,
    cloud: '#7c8790', saturation: -0.05, bloom: 0.3, water: { chop: 2.1, flow: 0.6, foam: 1.8, caustic: 0.4, glint: 0.7 },
  },
};

export const lookFor = (world: number): WorldLook => worldLooks[world] ?? worldLooks[1]!;
