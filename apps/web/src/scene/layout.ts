/**
 * World layout for one river level. Portrait-first: the river runs left↔right
 * across the screen; the start bank ("left" in level data) is the near bank
 * (+z, bottom of the screen) and the goal bank ("right") is the far bank (−z).
 * Islands sit mid-river. Everything here is plain math so the session store,
 * the scene and the shaders all agree on where things are.
 */
import * as THREE from 'three';

export const BOAT_Y = 0.02;

export interface Island {
  id: string;
  x: number;
  z: number;
  rx: number;
  rz: number;
}

/** Mutable layout for the level being played. Call configureLayout() when a level starts. */
export const river = {
  half: 3.0,
  islands: [] as Island[],
  /** Changes whenever the layout changes, for memo keys. */
  key: 'plain',
  boatIds: ['boat'] as string[],
};

export function configureLayout(level: { id: string; locations?: string[]; boats: { id: string }[] }): void {
  const isles = (level.locations ?? []).filter((l) => l !== 'left' && l !== 'right');
  if (isles.length === 0) {
    river.half = 3.0;
    river.islands = [];
  } else if (isles.length === 1) {
    river.half = 5.0;
    river.islands = [{ id: isles[0]!, x: 0, z: 0, rx: 2.15, rz: 1.2 }];
  } else {
    river.half = 5.6;
    river.islands = isles.slice(0, 2).map((id, i) => ({ id, x: i ? 1.65 : -1.65, z: i ? -1.05 : 1.05, rx: 1.45, rz: 1.08 }));
  }
  river.boatIds = level.boats.map((b) => b.id);
  river.key = `${river.half}|${isles.join(',')}`;
}

/** Wobbly shoreline distance from the river centre at x. Mirrored in the water shader. */
export function shoreZ(x: number): number {
  return river.half + 0.22 * Math.sin(x * 0.7) + 0.12 * Math.sin(x * 1.9 + 1.3);
}

function islandWobble(isl: Island, x: number, z: number): number {
  const a = Math.atan2(z - isl.z, x - isl.x);
  return 0.07 * Math.sin(a * 3 + isl.x) + 0.05 * Math.sin(a * 5 + 1.7);
}

/** Signed distance-ish to an island edge: positive on the island. */
export function islandDistance(isl: Island, x: number, z: number): number {
  const e = Math.hypot((x - isl.x) / isl.rx, (z - isl.z) / isl.rz);
  return (1 - e) * Math.min(isl.rx, isl.rz) + islandWobble(isl, x, z);
}

/** Positive on land (banks or islands), negative in the river (≈ distance to the nearest shore). */
export function landDistance(x: number, z: number): number {
  let s = Math.abs(z) - shoreZ(x);
  for (const isl of river.islands) s = Math.max(s, islandDistance(isl, x, z));
  return s;
}

export function islandAt(x: number, z: number): Island | undefined {
  return river.islands.find((i) => islandDistance(i, x, z) > -0.2);
}

/** GLSL twin of landDistance(); uniforms: uShore, uIslands[2], uIslandCount. */
export const LAND_GLSL = /* glsl */ `
uniform float uShore;
uniform vec4 uIslands[2];
uniform int uIslandCount;
float shoreZ(float x) { return uShore + 0.22 * sin(x * 0.7) + 0.12 * sin(x * 1.9 + 1.3); }
float islandDist(vec4 isl, vec2 p) {
  vec2 d = p - isl.xy;
  float e = length(d / isl.zw);
  float a = atan(d.y, d.x);
  return (1.0 - e) * min(isl.z, isl.w) + 0.07 * sin(a * 3.0 + isl.x) + 0.05 * sin(a * 5.0 + 1.7);
}
float landDistance(vec2 p) {
  float s = abs(p.y) - shoreZ(p.x);
  for (int i = 0; i < 2; i++) { if (i < uIslandCount) s = max(s, islandDist(uIslands[i], p)); }
  return s;
}
`;

export function landUniforms() {
  return {
    uShore: { value: river.half },
    uIslands: { value: [0, 1].map((i) => { const s = river.islands[i]; return s ? new THREE.Vector4(s.x, s.z, s.rx, s.rz) : new THREE.Vector4(0, 0, 1, 1); }) },
    uIslandCount: { value: river.islands.length },
  };
}

// ---------- places ----------

export const isBank = (loc: string) => loc === 'left' || loc === 'right';

/** +1 for the near (start) bank, −1 for the far (goal) bank, 0 for islands. */
export function bankSign(loc: string): number {
  return loc === 'left' ? 1 : loc === 'right' ? -1 : 0;
}

export function islandOf(loc: string): Island | undefined {
  return river.islands.find((i) => i.id === loc);
}

/** A representative point for a location, used for directions. */
export function locationCenter(loc: string): { x: number; z: number } {
  const isl = islandOf(loc);
  if (isl) return { x: isl.x, z: isl.z };
  return { x: 0, z: bankSign(loc) * (river.half + 1.5) };
}

/** Fixed x offset per boat on the banks, so two boats never share a pier. */
export function boatLaneX(boatId: string): number {
  const n = river.boatIds.length;
  const i = Math.max(0, river.boatIds.indexOf(boatId));
  return n <= 1 ? 0 : (i - (n - 1) / 2) * 2.9;
}

export interface Dock {
  x: number;
  z: number;
  /** Boat yaw at rest: its travel axis points at the land. */
  yaw: number;
}

const foldYaw = (yaw: number) => {
  let y = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  if (y > Math.PI / 2) y -= Math.PI;
  if (y < -Math.PI / 2) y += Math.PI;
  return y;
};

/**
 * Where a boat moors at `loc`. On islands the dock faces `toward` (the place
 * it came from or is heading to), so boats arrive on the near side.
 */
export function dockFor(loc: string, toward: string | null, boatId: string): Dock {
  const isl = islandOf(loc);
  if (!isl) return { x: boatLaneX(boatId), z: bankSign(loc) * (river.half - 0.95), yaw: 0 };
  const t = locationCenter(toward ?? 'left');
  let a = Math.atan2((t.z - isl.z) / isl.rz, (t.x - isl.x) / isl.rx);
  const n = river.boatIds.length;
  if (n > 1) a += (river.boatIds.indexOf(boatId) - (n - 1) / 2) * 0.95;
  const x = isl.x + Math.cos(a) * (isl.rx + 0.78);
  const z = isl.z + Math.sin(a) * (isl.rz + 0.62);
  const nx = Math.cos(a) / isl.rx;
  const nz = Math.sin(a) / isl.rz;
  return { x, z, yaw: foldYaw(Math.atan2(nx, nz)) };
}

/** Back-compat helper for the single-boat, two-bank case. */
export function dockPosition(loc: string, toward: string | null = null, boatId = river.boatIds[0] ?? 'boat'): [number, number, number] {
  const d = dockFor(loc, toward, boatId);
  return [d.x, BOAT_Y, d.z];
}

const COLS = 4;
const SPACING_X = 1.15;

/** Each entity owns a fixed spot in each place, so nobody shuffles around when others move. */
export function slotPosition(loc: string, index: number, total: number): [number, number, number] {
  const isl = islandOf(loc);
  if (isl) {
    const cols = Math.min(total, river.islands.length > 1 ? 3 : 4);
    const rows = Math.ceil(total / cols);
    const row = Math.floor(index / cols);
    const inRow = row === rows - 1 ? total - row * cols : cols;
    const col = index % cols;
    const sx = river.islands.length > 1 ? 0.8 : 0.95;
    const x = isl.x + (col - (inRow - 1) / 2) * sx + (row % 2 ? 0.18 : 0);
    const z = isl.z + (row - (rows - 1) / 2) * 0.72;
    return [x, terrainHeight(x, z), z];
  }
  const sign = bankSign(loc);
  const rows = Math.ceil(total / COLS);
  const row = Math.floor(index / COLS);
  const inRow = row === rows - 1 ? total - row * COLS : COLS;
  const col = index % COLS;
  const x = (col - (inRow - 1) / 2) * SPACING_X + (row % 2 ? 0.3 : 0) + Math.sin(index * 12.9898) * 0.08;
  const z = sign * (river.half + 1.05 + row * 1.15 + Math.cos(index * 78.233) * 0.08);
  return [x, terrainHeight(x, z), z];
}

/** Seat offsets along the boat (boat-local x). */
export function seatOffset(seat: number, seats: number): number {
  const spread = seats <= 2 ? 0.72 : 0.62;
  return (seat - (seats - 1) / 2) * spread;
}

// ---------- boat paths ----------

type P2 = [number, number];

/** Inserts waypoints so a straight run never cuts through an island. */
function avoid(a: P2, b: P2, depth = 0): P2[] {
  if (depth > 3) return [a, b];
  for (const isl of river.islands) {
    const Rx = isl.rx + 0.78;
    const Rz = isl.rz + 0.62;
    const ax = (a[0] - isl.x) / Rx, az = (a[1] - isl.z) / Rz;
    const bx = (b[0] - isl.x) / Rx, bz = (b[1] - isl.z) / Rz;
    const dx = bx - ax, dz = bz - az;
    const len2 = dx * dx + dz * dz || 1e-6;
    const t = THREE.MathUtils.clamp(-(ax * dx + az * dz) / len2, 0, 1);
    const cx = ax + dx * t, cz = az + dz * t;
    const d = Math.hypot(cx, cz);
    if (d < 0.93 && t > 0.02 && t < 0.98) {
      const nx = d > 1e-3 ? cx / d : 1;
      const nz = d > 1e-3 ? cz / d : 0;
      const w: P2 = [isl.x + nx * 1.12 * Rx, isl.z + nz * 1.12 * Rz];
      return [...avoid(a, w, depth + 1).slice(0, -1), ...avoid(w, b, depth + 1)];
    }
  }
  return [a, b];
}

/** A smooth path between two docks (through `via` first when a current sweeps the boat). */
export function planPath(from: P2, to: P2, via?: P2): P2[] {
  if (via) return [...avoid(from, via).slice(0, -1), ...avoid(via, to)];
  return avoid(from, to);
}

export function pathCurve(points: P2[]): THREE.CatmullRomCurve3 {
  const pts = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  if (pts.length === 2) pts.splice(1, 0, pts[0]!.clone().lerp(pts[1]!, 0.5));
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

export function pathLength(points: P2[]): number {
  return pathCurve(points).getLength();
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

/** Ground height. Flat play areas on banks and islands, gentle hills behind, a sloped riverbed. */
export function terrainHeight(x: number, z: number): number {
  const s = landDistance(x, z);
  if (s < 0) return 0.05 - 1.1 * smooth(0, 1.9, -s);
  const bank = 0.05 + 0.27 * smooth(0, 0.6, s);
  if (Math.abs(z) < shoreZ(x)) return bank + 0.1 * smooth(0.4, 1.4, s) + 0.03 * valueNoise(x * 2, z * 2); // island
  const h = river.half;
  const away = smooth(h + 3.5, h + 9, Math.abs(z)) + smooth(5, 11, Math.abs(x)) * 0.7;
  const hills = away * (0.9 * valueNoise(x * 0.18 + 3, z * 0.18) + 0.5 * valueNoise(x * 0.5, z * 0.5));
  return bank + hills * 1.6 + 0.04 * valueNoise(x * 2, z * 2);
}
