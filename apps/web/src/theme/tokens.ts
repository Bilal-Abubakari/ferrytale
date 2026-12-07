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

/** Per-world 3D look. World 1 is the vertical slice; others are placeholders until Phase 3. */
export interface WorldLook {
  skyTop: string;
  skyBottom: string;
  fog: string;
  waterDeep: string;
  waterShallow: string;
  foam: string;
  grass: string;
  grassDark: string;
  sand: string;
  sun: string;
  ambient: string;
  saturation: number;
}

export const worldLooks: Record<number, WorldLook> = {
  1: {
    skyTop: '#6ec6f0',
    skyBottom: '#fff1cf',
    fog: '#dff1f4',
    waterDeep: '#1f7f9e',
    waterShallow: '#5fd0d6',
    foam: '#ffffff',
    grass: '#8fd16a',
    grassDark: '#62b24f',
    sand: '#f0dca4',
    sun: '#fff0d0',
    ambient: '#bfe3ff',
    saturation: 0.12,
  },
};

export const lookFor = (world: number): WorldLook => worldLooks[world] ?? worldLooks[1]!;
