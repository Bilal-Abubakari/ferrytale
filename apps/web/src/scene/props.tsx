/**
 * Tiny toolkit for instanced scenery: a "species" is a few primitive parts
 * (trunk + crown, wall + roof…). Every part of every placement is drawn by one
 * InstancedMesh, so a whole biome costs a few dozen draw calls.
 */
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { landDistance, river, shoreZ, terrainHeight } from './layout';
import { toon } from './materials';

/** Seeded RNG so scenery is identical every visit. */
export function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const m4 = (x: number, y: number, z: number, s: number | [number, number, number], ry = 0, rx = 0, rz = 0) => {
  const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), sc);
};

/** Keeps scenery out of the play area (slots, docks, river) and the camera's sightline. */
export function isFree(x: number, z: number, margin = 0): boolean {
  const az = Math.abs(z);
  if (az < shoreZ(x) + 0.5 + margin) return false;
  if (Math.abs(x) < 3.4 + margin && az < river.half + 3.9 + margin) return false;
  if (z > 0 && Math.abs(x) < 4.5 + (z - river.half + 3) * 0.35) return false;
  return true;
}

export function Instances({
  geometry,
  material,
  transforms,
  castShadow = true,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  transforms: THREE.Matrix4[];
  castShadow?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!;
    transforms.forEach((t, i) => m.setMatrixAt(i, t));
    m.count = transforms.length;
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [transforms]);
  if (!transforms.length) return null;
  return <instancedMesh ref={ref} args={[geometry, material, transforms.length]} castShadow={castShadow} receiveShadow />;
}

export interface Part {
  geo: THREE.BufferGeometry;
  color: string;
  /** Local offset of this part inside the prop. */
  at?: [number, number, number];
  scale?: number | [number, number, number];
  rot?: [number, number, number];
  emissive?: string;
  castShadow?: boolean;
}

/** Draw every part of a species at every placement. */
export function Species({ parts, at }: { parts: Part[]; at: THREE.Matrix4[] }) {
  const sets = useMemo(
    () =>
      parts.map((p) => {
        const local = m4(...(p.at ?? [0, 0, 0]), p.scale ?? 1, p.rot?.[1] ?? 0, p.rot?.[0] ?? 0, p.rot?.[2] ?? 0);
        return at.map((base) => base.clone().multiply(local));
      }),
    [parts, at],
  );
  return (
    <>
      {parts.map((p, i) => (
        <Instances
          key={i}
          geometry={p.geo}
          material={toon(p.color, p.emissive ? { emissive: p.emissive, rim: 0 } : undefined)}
          transforms={sets[i]!}
          castShadow={p.castShadow ?? true}
        />
      ))}
    </>
  );
}

/** Shared geometries (created once). */
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  boxUp: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  cylUp: new THREE.CylinderGeometry(0.5, 0.5, 1, 10).translate(0, 0.5, 0),
  trunk: new THREE.CylinderGeometry(0.09, 0.14, 1.0, 7).translate(0, 0.5, 0),
  cone: new THREE.ConeGeometry(0.5, 1, 10).translate(0, 0.5, 0),
  cone4: new THREE.ConeGeometry(0.72, 1, 4).translate(0, 0.5, 0).rotateY(Math.PI / 4),
  ball: new THREE.IcosahedronGeometry(1, 1),
  ballSmooth: new THREE.SphereGeometry(1, 14, 10),
  rock: new THREE.DodecahedronGeometry(1, 0),
  disc: new THREE.CylinderGeometry(1, 1, 0.04, 14),
  flower: new THREE.CylinderGeometry(1, 0.6, 0.35, 7),
  reed: new THREE.CylinderGeometry(0.5, 1, 1, 4).translate(0, 0.5, 0),
  prism: (() => {
    const s = new THREE.Shape();
    s.moveTo(-0.5, 0);
    s.lineTo(0.5, 0);
    s.lineTo(0, 0.5);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
  })(),
};

export interface ScatterOpts {
  count: number;
  /** x range (±) and z distance range from the river centre. */
  xRange?: number;
  zMin?: number;
  zMax?: number;
  margin?: number;
  /** Which bank: both, near (+z) or far (−z). */
  side?: 'both' | 'near' | 'far';
  scale?: [number, number];
  seed: number;
  /** Extra placement test. */
  ok?: (x: number, z: number) => boolean;
  yOffset?: number;
}

/** Random placements on the banks, clear of the play area. */
export function scatter(o: ScatterOpts): THREE.Matrix4[] {
  const r = rng(o.seed);
  const out: THREE.Matrix4[] = [];
  const zMin = o.zMin ?? river.half + 2;
  const zMax = o.zMax ?? river.half + 16;
  let tries = 0;
  while (out.length < o.count && tries++ < o.count * 60) {
    const x = (r() - 0.5) * 2 * (o.xRange ?? 22);
    const sign = o.side === 'near' ? 1 : o.side === 'far' ? -1 : r() < 0.5 ? -1 : 1;
    const z = sign * (zMin + r() * (zMax - zMin));
    if (!isFree(x, z, o.margin ?? 0.4)) continue;
    if (o.ok && !o.ok(x, z)) continue;
    const [a, b] = o.scale ?? [0.8, 1.3];
    const s = a + r() * (b - a);
    out.push(m4(x, terrainHeight(x, z) + (o.yOffset ?? 0), z, s, r() * Math.PI * 2));
  }
  return out;
}

/** Placements along the waterline (reeds, lily pads, rocks). */
/** `offset` is relative to the shoreline: negative is out in the water, positive up the bank. */
export function shoreline(o: { count: number; seed: number; offset?: [number, number]; xRange?: number; clearX?: number; scale?: [number, number] }): THREE.Matrix4[] {
  const r = rng(o.seed);
  const out: THREE.Matrix4[] = [];
  const [w0, w1] = o.offset ?? [-0.1, 0.25];
  for (let i = 0; i < o.count * 3 && out.length < o.count; i++) {
    const x = (r() - 0.5) * 2 * (o.xRange ?? 20);
    if (Math.abs(x) < (o.clearX ?? 1.8)) continue;
    const side = r() < 0.5 ? -1 : 1;
    const z = side * (shoreZ(x) + w0 + r() * (w1 - w0));
    const [a, b] = o.scale ?? [0.8, 1.2];
    out.push(m4(x, 0, z, a + r() * (b - a), r() * 6));
  }
  return out;
}

/** Placements on islands' rims (keeps the middle free for characters). */
export function islandRims(o: { perIsland: number; seed: number; ring?: [number, number]; scale?: [number, number] }): THREE.Matrix4[] {
  const r = rng(o.seed);
  const out: THREE.Matrix4[] = [];
  for (const isl of river.islands) {
    for (let i = 0; i < o.perIsland; i++) {
      // stay away from the docks (north/south faces): use the east/west ends
      const side = i % 2 ? 1 : -1;
      const a = (side > 0 ? 0 : Math.PI) + (r() - 0.5) * 1.1;
      const [k0, k1] = o.ring ?? [0.78, 0.98];
      const k = k0 + r() * (k1 - k0);
      const x = isl.x + Math.cos(a) * isl.rx * k;
      const z = isl.z + Math.sin(a) * isl.rz * k;
      if (landDistance(x, z) < 0.05) continue;
      const [s0, s1] = o.scale ?? [0.6, 1];
      out.push(m4(x, terrainHeight(x, z), z, s0 + r() * (s1 - s0), r() * 6));
    }
  }
  return out;
}
