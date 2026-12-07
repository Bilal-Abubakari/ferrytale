/**
 * World layout for one river level. Portrait-first: the river runs left↔right
 * across the screen; the start bank ("left" in level data) is the near bank
 * (+z, bottom of the screen) and the goal bank ("right") is the far bank (−z).
 */
export const SHORE = 3.0;
export const DOCK_Z = 2.05;
export const BOAT_Y = 0.02;

/** Wobbly shoreline distance from the river centre at x. Mirrored in the water shader. */
export function shoreZ(x: number): number {
  return SHORE + 0.22 * Math.sin(x * 0.7) + 0.12 * Math.sin(x * 1.9 + 1.3);
}
export const SHORE_GLSL = /* glsl */ `
float shoreZ(float x) { return ${SHORE.toFixed(2)} + 0.22 * sin(x * 0.7) + 0.12 * sin(x * 1.9 + 1.3); }
`;

/** +1 for the near (start) bank, −1 for the far (goal) bank. Islands sit mid-river (Phase 3). */
export function bankSign(loc: string): number {
  return loc === 'left' ? 1 : -1;
}

export function dockPosition(loc: string): [number, number, number] {
  return [0, BOAT_Y, DOCK_Z * bankSign(loc)];
}

const COLS = 4;
const SPACING_X = 1.15;

/** Each entity owns a fixed spot on each bank, so nobody shuffles around when others move. */
export function slotPosition(loc: string, index: number, total: number): [number, number, number] {
  const sign = bankSign(loc);
  const rows = Math.ceil(total / COLS);
  const row = Math.floor(index / COLS);
  const inRow = row === rows - 1 ? total - row * COLS : COLS;
  const col = index % COLS;
  const x = (col - (inRow - 1) / 2) * SPACING_X + (row % 2 ? 0.3 : 0) + Math.sin(index * 12.9898) * 0.08;
  const z = sign * (4.05 + row * 1.15 + Math.cos(index * 78.233) * 0.08);
  return [x, terrainHeight(x, z), z];
}

/** Seat offsets along the boat (boat-local x). */
export function seatOffset(seat: number, seats: number): number {
  const spread = seats <= 2 ? 0.72 : 0.62;
  return (seat - (seats - 1) / 2) * spread;
}

// ---------- terrain ----------

function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Ground height. Flat play area on each bank, gentle hills behind, a sloped riverbed. */
export function terrainHeight(x: number, z: number): number {
  const s = Math.abs(z) - shoreZ(x);
  if (s < 0) return 0.05 - 1.1 * smooth(0, 1.9, -s);
  const bank = 0.05 + 0.27 * smooth(0, 0.6, s);
  const away = smooth(6.5, 12, Math.abs(z)) + smooth(5, 11, Math.abs(x)) * 0.7;
  const hills = away * (0.9 * valueNoise(x * 0.18 + 3, z * 0.18) + 0.5 * valueNoise(x * 0.5, z * 0.5));
  return bank + hills * 1.6 + 0.04 * valueNoise(x * 2, z * 2);
}
