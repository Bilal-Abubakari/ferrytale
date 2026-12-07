/**
 * Scenery for each world, built from primitives with the toon material and
 * drawn instanced. Everything is placed relative to the current river layout
 * so island levels (wider river) stay framed.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import type { WorldLook } from '../theme/tokens';
import { boatLaneX, river, shoreZ, terrainHeight } from './layout';
import { toon } from './materials';
import { G, islandRims, m4, rng, scatter, shoreline, Species, type Part } from './props';

// ---------- shared species ----------

const tree = (crown: string, trunk = '#8a5a3b'): Part[] => [
  { geo: G.trunk, color: trunk },
  { geo: G.ball, color: crown, at: [0, 1.25, 0], scale: 0.72 },
];
const pine = (c: string): Part[] => [{ geo: G.cone, color: c, at: [0, 0.15, 0], scale: [1.1, 2.0, 1.1] }, { geo: G.trunk, color: '#6b4a2f', scale: [1, 0.4, 1] }];
const bush = (c: string): Part[] => [{ geo: G.ball, color: c, at: [0, 0.18, 0], scale: [0.5, 0.4, 0.5] }];
const rock = (c: string): Part[] => [{ geo: G.rock, color: c, at: [0, 0.05, 0], scale: [0.35, 0.25, 0.32] }];
const reed = (c: string): Part[] => [{ geo: G.reed, color: c, at: [0, -0.1, 0], scale: [0.04, 0.8, 0.04], castShadow: false }];
const flower = (c: string, glow?: string): Part[] => [{ geo: G.flower, color: c, at: [0, 0.06, 0], scale: 0.08, emissive: glow ?? '#222222', castShadow: false }];
const palm = (lean = 0.18, frond = '#3f9a3a'): Part[] => {
  const parts: Part[] = [];
  for (let i = 0; i < 5; i++) parts.push({ geo: G.cylUp, color: i % 2 ? '#a5794a' : '#b98a55', at: [lean * i * i * 0.12, i * 0.42, 0], scale: [0.16 - i * 0.012, 0.44, 0.16 - i * 0.012], rot: [0, 0, -lean * i * 0.25] });
  const top: [number, number, number] = [lean * 16 * 0.12 + 0.05, 2.1, 0];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    parts.push({ geo: G.ballSmooth, color: k % 2 ? frond : '#4fb24a', at: [top[0] + Math.cos(a) * 0.55, top[1] - 0.1, Math.sin(a) * 0.55], scale: [0.62, 0.06, 0.2], rot: [0, -a, -0.35] });
  }
  parts.push({ geo: G.ballSmooth, color: '#6b4a2f', at: [top[0], top[1] - 0.12, 0.1], scale: 0.09 });
  return parts;
};

function Piers({ color = '#c08a5c', alt = '#b47d52', post = '#8a5a3b' }: { color?: string; alt?: string; post?: string }) {
  const data = useMemo(() => {
    const planks: THREE.Matrix4[] = [];
    const planksAlt: THREE.Matrix4[] = [];
    const posts: THREE.Matrix4[] = [];
    for (const id of river.boatIds) {
      const x = boatLaneX(id);
      for (const sign of [1, -1]) {
        for (let i = 0; i < 4; i++) (i % 2 ? planksAlt : planks).push(m4(x, 0.22, sign * (river.half - 0.15 + i * 0.34), [1.5, 0.08, 0.3]));
        for (const px of [-0.7, 0.7]) posts.push(m4(x + px, 0.05, sign * (river.half - 0.25), [0.15, 0.7, 0.15]));
      }
    }
    return { planks, planksAlt, posts };
  }, []);
  return (
    <>
      <Species parts={[{ geo: G.box, color }]} at={data.planks} />
      <Species parts={[{ geo: G.box, color: alt }]} at={data.planksAlt} />
      <Species parts={[{ geo: G.cyl, color: post }]} at={data.posts} />
    </>
  );
}

function Spin({ children, speed, axis = 'z', ...rest }: { children: ReactNode; speed: number; axis?: 'y' | 'z'; position?: [number, number, number]; rotation?: [number, number, number] }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation[axis] += dt * speed;
  });
  return (
    <group ref={ref} {...rest}>
      {children}
    </group>
  );
}

const far = (dz: number) => -(river.half + dz);
const near = (dz: number) => river.half + dz;
const onGround = (x: number, z: number): [number, number, number] => [x, terrainHeight(x, z), z];

// ---------- 1 · Meadow Ferry ----------

function Meadow({ look, density }: { look: WorldLook; density: number }) {
  const d = useMemo(
    () => ({
      treesA: scatter({ seed: 7, count: 18 * density, margin: 0.6 }),
      treesB: scatter({ seed: 8, count: 14 * density, margin: 0.6 }),
      pines: scatter({ seed: 9, count: 12 * density, margin: 0.6, scale: [0.8, 1.2] }),
      bushes: scatter({ seed: 10, count: 28 * density, zMin: river.half + 1, zMax: river.half + 10, margin: 0.1 }),
      flowersA: scatter({ seed: 11, count: 110 * density, zMin: river.half + 0.6, zMax: river.half + 10, margin: -0.4, scale: [0.7, 1.2] }),
      flowersB: scatter({ seed: 12, count: 90 * density, zMin: river.half + 0.6, zMax: river.half + 10, margin: -0.4, scale: [0.7, 1.2] }),
      reeds: shoreline({ seed: 13, count: 80 * density, scale: [0.6, 1.2] }),
      rocks: scatter({ seed: 14, count: 16, zMin: river.half + 0.3, zMax: river.half + 9, margin: 0 }),
      fence: Array.from({ length: 18 }, (_, i) => {
        const sign = i < 9 ? 1 : -1;
        const x = 4.2 + (i % 9) * 0.9;
        const z = sign * (river.half + 2.2 + Math.sin(i) * 0.2);
        return m4(x, terrainHeight(x, z), z, 1);
      }),
    }),
    [density],
  );
  const windmillAt = onGround(-7.5, far(6));
  return (
    <>
      <Species parts={tree(look.grassDark)} at={d.treesA} />
      <Species parts={tree('#9ad46e')} at={d.treesB} />
      <Species parts={pine('#4d9a52')} at={d.pines} />
      <Species parts={bush('#74c25e')} at={d.bushes} />
      <Species parts={flower('#ffffff')} at={d.flowersA} />
      <Species parts={flower('#ffd34d', '#332200')} at={d.flowersB} />
      <Species parts={reed('#6aa84f')} at={d.reeds} />
      <Species parts={rock('#b8b2a7')} at={d.rocks} />
      <Species
        parts={[
          { geo: G.box, color: '#e9dcc4', at: [0, 0.3, 0], scale: [0.07, 0.6, 0.07] },
          { geo: G.box, color: '#e9dcc4', at: [0.45, 0.42, 0], scale: [0.9, 0.06, 0.04] },
        ]}
        at={d.fence}
      />
      <group position={windmillAt} rotation-y={0.5}>
        <mesh position={[0, 1.4, 0]} castShadow material={toon('#fff4e0')}>
          <cylinderGeometry args={[0.55, 0.85, 2.8, 10]} />
        </mesh>
        <mesh position={[0, 3.1, 0]} castShadow material={toon('#e0634d')}>
          <coneGeometry args={[0.8, 0.9, 10]} />
        </mesh>
        <Spin speed={0.6} position={[0, 2.6, 0.75]}>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={i} rotation-z={(i * Math.PI) / 2} material={toon('#c08a5c')} castShadow>
              <boxGeometry args={[0.28, 2.6, 0.04]} />
            </mesh>
          ))}
        </Spin>
      </group>
      <IslandDecor kind="meadow" />
      <Piers />
    </>
  );
}

// ---------- 2 · Heavy Hearts Harbor ----------

const house = (wall: string, roof: string): Part[] => [
  { geo: G.boxUp, color: wall, scale: [1.6, 1.3, 1.3] },
  { geo: G.prism, color: roof, at: [0, 1.3, 0], scale: [1.85, 1.3, 1.5] },
  { geo: G.boxUp, color: '#6b4a2f', at: [0.3, 0, 0.66], scale: [0.36, 0.62, 0.04] },
  { geo: G.box, color: '#bfe3ff', at: [-0.4, 0.85, 0.66], scale: [0.36, 0.3, 0.04], emissive: '#2a3a4a' },
  { geo: G.boxUp, color: '#d8d0c4', at: [0.5, 1.5, -0.2], scale: [0.2, 0.5, 0.2] },
];

function Harbor({ look, density }: { look: WorldLook; density: number }) {
  const d = useMemo(() => {
    const homes = (seed: number, n: number) => scatter({ seed, count: n, zMin: river.half + 4.5, zMax: river.half + 11, margin: 1.2, scale: [0.85, 1.1] });
    const r = rng(21);
    const crates: THREE.Matrix4[] = [];
    const barrels: THREE.Matrix4[] = [];
    for (const sign of [1, -1])
      for (const x of [-3.0, -2.6, 2.7, 3.1]) {
        const z = sign * (river.half + 0.5 + r() * 0.5);
        (r() < 0.5 ? crates : barrels).push(m4(x + r() * 0.3, terrainHeight(x, z), z, 0.85 + r() * 0.3, r() * 3));
      }
    const moored: THREE.Matrix4[] = [];
    for (const x of [-8.5, -6.4, 6.2, 8.8, -11, 11]) {
      const sign = x * 7 > 0 ? -1 : 1;
      moored.push(m4(x, 0.05, sign * (shoreZ(x) - 0.75), 1, r() * 0.4 - 0.2));
    }
    return {
      a: homes(31, 6 * density),
      b: homes(32, 5 * density),
      c: homes(33, 5 * density),
      e: homes(34, 4 * density),
      crates,
      barrels,
      moored,
      grass: scatter({ seed: 35, count: 50 * density, zMin: river.half + 0.8, zMax: river.half + 9, margin: -0.3 }),
      rocks: shoreline({ seed: 36, count: 22, offset: [-0.3, 0.3], scale: [0.6, 1.4] }),
      posts: Array.from({ length: 16 }, (_, i) => {
        const sign = i < 8 ? 1 : -1;
        const x = (i % 8 < 4 ? -1 : 1) * (4 + (i % 4) * 1.4);
        return m4(x, 0, sign * (shoreZ(x) + 0.25), 1);
      }),
    };
  }, [density]);
  const lh = onGround(7, far(6.5));
  return (
    <>
      <Species parts={house('#fff8ea', '#3f6fb5')} at={d.a} />
      <Species parts={house('#8fd3f4', '#e0634d')} at={d.b} />
      <Species parts={house('#ffd38a', '#5b6d78')} at={d.c} />
      <Species parts={house('#ff9f8a', '#2f5d8a')} at={d.e} />
      <Species parts={[{ geo: G.box, color: '#c08a5c', at: [0, 0.22, 0], scale: 0.44 }]} at={d.crates} />
      <Species parts={[{ geo: G.cyl, color: '#9c6340', at: [0, 0.25, 0], scale: [0.36, 0.5, 0.36] }, { geo: G.cyl, color: '#5b6d78', at: [0, 0.25, 0], scale: [0.38, 0.05, 0.38] }]} at={d.barrels} />
      <Species
        parts={[
          { geo: G.ballSmooth, color: '#e0634d', at: [0, 0.1, 0], scale: [1.0, 0.28, 0.42] },
          { geo: G.disc, color: '#fff8ea', at: [0, 0.22, 0], scale: [0.95, 1, 0.38] },
          { geo: G.cylUp, color: '#8a5a3b', at: [0.1, 0.2, 0], scale: [0.05, 1.5, 0.05] },
          { geo: G.prism, color: '#fff8ea', at: [0.35, 0.5, 0], scale: [0.5, 1.6, 0.03], rot: [0, 0, -Math.PI / 2] },
        ]}
        at={d.moored}
      />
      <Species parts={[{ geo: G.cylUp, color: '#5b6d78', scale: [0.14, 0.45, 0.14] }, { geo: G.ballSmooth, color: '#5b6d78', at: [0, 0.45, 0], scale: 0.09 }]} at={d.posts} />
      <Species parts={reed('#8fb36a')} at={d.grass} />
      <Species parts={rock('#a7a59c')} at={d.rocks} />
      <Lighthouse position={lh} />
      <IslandDecor kind="harbor" />
      <Piers color="#a8774c" alt="#99693f" post="#5b4a3a" />
      {look && null}
    </>
  );
}

function Lighthouse({ position, beam = false }: { position: [number, number, number]; beam?: boolean }) {
  return (
    <group position={position}>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[0, 0.5 + i * 0.85, 0]} castShadow material={toon(i % 2 ? '#e5484d' : '#fffaf0')}>
          <cylinderGeometry args={[0.55 - i * 0.06, 0.6 - i * 0.06, 0.85, 14]} />
        </mesh>
      ))}
      <mesh position={[0, 3.55, 0]} material={toon('#24323b')}>
        <cylinderGeometry args={[0.55, 0.55, 0.08, 14]} />
      </mesh>
      <mesh position={[0, 3.85, 0]} material={toon('#fff3a0', { emissive: '#ffcf3f', rim: 0 })}>
        <cylinderGeometry args={[0.3, 0.3, 0.5, 10]} />
      </mesh>
      <mesh position={[0, 4.3, 0]} castShadow material={toon('#e5484d')}>
        <coneGeometry args={[0.42, 0.5, 12]} />
      </mesh>
      {beam && (
        <Spin speed={0.9} axis="y" position={[0, 3.85, 0]}>
          <mesh position={[3.5, 0, 0]} rotation-z={Math.PI / 2}>
            <coneGeometry args={[0.9, 7, 16, 1, true]} />
            <meshBasicMaterial color="#fff6c8" transparent opacity={0.16} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </Spin>
      )}
    </group>
  );
}

// ---------- 3 · Witchwood Bayou ----------

const CYPRESS_TRUNK = new THREE.CylinderGeometry(0.1, 0.32, 1.6, 8).translate(0, 0.8, 0);
const MOSS_A = new THREE.ConeGeometry(0.06, 0.7, 4).rotateX(Math.PI);
const MOSS_B = new THREE.ConeGeometry(0.05, 0.55, 4).rotateX(Math.PI);
const CAP = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
const STRAND = new THREE.ConeGeometry(0.16, 1.3, 5).rotateX(Math.PI);
const cypress = (c: string): Part[] => [
  { geo: CYPRESS_TRUNK, color: '#5a4636' },
  { geo: G.ballSmooth, color: c, at: [0, 1.9, 0], scale: [1.05, 0.32, 0.95] },
  { geo: G.ballSmooth, color: '#3f5a30', at: [0.2, 2.35, 0.1], scale: [0.7, 0.24, 0.65] },
  { geo: MOSS_A, color: '#8fa38a', at: [-0.6, 1.5, 0.2], castShadow: false },
  { geo: MOSS_B, color: '#8fa38a', at: [0.55, 1.55, -0.25], castShadow: false },
  { geo: MOSS_A, color: '#8fa38a', at: [0.1, 1.5, 0.7], castShadow: false },
];
const mushroom = (cap: string, glow: string): Part[] => [
  { geo: G.cylUp, color: '#f0e6d2', scale: [0.06, 0.16, 0.06] },
  { geo: CAP, color: cap, at: [0, 0.15, 0], scale: [0.14, 0.1, 0.14], emissive: glow },
];

function Bayou({ look, density }: { look: WorldLook; density: number }) {
  const d = useMemo(() => {
    const r = rng(41);
    const pads: THREE.Matrix4[] = [];
    const lotus: THREE.Matrix4[] = [];
    for (let i = 0; i < 70 * density; i++) {
      const x = (r() - 0.5) * 34;
      if (Math.abs(x) < 2.4) continue;
      const sign = r() < 0.5 ? -1 : 1;
      const z = sign * (shoreZ(x) - 0.25 - r() * 1.2);
      const s = 0.16 + r() * 0.14;
      pads.push(m4(x, 0.03, z, [s, 1, s], r() * 6));
      if (r() < 0.2) lotus.push(m4(x + 0.05, 0.08, z, 0.07));
    }
    return {
      cypress: scatter({ seed: 42, count: 26 * density, margin: 0.4, scale: [0.9, 1.5] }),
      cypressNear: shoreline({ seed: 43, count: 10, offset: [0.4, 1.4], xRange: 16, clearX: 5, scale: [0.8, 1.2] }),
      pads,
      lotus,
      mushA: scatter({ seed: 44, count: 30 * density, zMin: river.half + 0.6, zMax: river.half + 8, margin: -0.3, scale: [0.7, 1.6] }),
      mushB: scatter({ seed: 45, count: 22 * density, zMin: river.half + 0.6, zMax: river.half + 8, margin: -0.3, scale: [0.7, 1.4] }),
      reeds: shoreline({ seed: 46, count: 120 * density, offset: [-0.35, 0.2], scale: [0.7, 1.4] }),
      cattails: shoreline({ seed: 47, count: 40 * density, offset: [-0.3, 0.1], scale: [0.8, 1.2] }),
      logs: scatter({ seed: 48, count: 8, zMin: river.half + 1, zMax: river.half + 7, margin: 0 }),
      bushes: scatter({ seed: 49, count: 24 * density, zMin: river.half + 1, zMax: river.half + 10, margin: 0.1 }),
    };
  }, [density]);
  const hut = onGround(-6.5, far(5.5));
  return (
    <>
      <Species parts={cypress(look.grassDark)} at={d.cypress} />
      <Species parts={cypress('#4f6b3a')} at={d.cypressNear} />
      <Species parts={[{ geo: G.disc, color: '#6aa84f', castShadow: false }]} at={d.pads} />
      <Species parts={[{ geo: G.ballSmooth, color: '#ff9ac1', emissive: '#5a1a3a', castShadow: false }]} at={d.lotus} />
      <Species parts={mushroom('#7ef0d8', '#1f8a7a')} at={d.mushA} />
      <Species parts={mushroom('#d59cff', '#6a2a9a')} at={d.mushB} />
      <Species parts={reed('#7a8f4a')} at={d.reeds} />
      <Species parts={[...reed('#7a8f4a'), { geo: G.cyl, color: '#6b4a2f', at: [0, 0.72, 0], scale: [0.07, 0.22, 0.07], castShadow: false }]} at={d.cattails} />
      <Species parts={[{ geo: G.cyl, color: '#6b5a46', at: [0, 0.12, 0], scale: [0.24, 1.6, 0.24], rot: [0, 0, Math.PI / 2] }]} at={d.logs} />
      <Species parts={bush('#4f6b3a')} at={d.bushes} />
      <group position={hut} rotation-y={0.35}>
        {[[-0.7, -0.6], [0.7, -0.6], [-0.7, 0.6], [0.7, 0.6]].map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x!, 0.5, z!]} material={toon('#5a4636')} castShadow>
            <cylinderGeometry args={[0.07, 0.08, 1.2, 6]} />
          </mesh>
        ))}
        <mesh position={[0, 1.6, 0]} rotation-z={0.05} material={toon('#6b5a7a')} castShadow>
          <boxGeometry args={[1.9, 1.2, 1.6]} />
        </mesh>
        <mesh position={[0.05, 2.75, 0]} rotation-z={-0.18} material={toon('#3d2a5c')} castShadow>
          <coneGeometry args={[1.45, 1.4, 4]} />
        </mesh>
        <mesh position={[0.4, 1.7, 0.81]} material={toon('#c6f56b', { emissive: '#9ad43a', rim: 0 })}>
          <boxGeometry args={[0.4, 0.4, 0.04]} />
        </mesh>
        <pointLight position={[0.4, 1.7, 1.4]} color="#c6f56b" intensity={3} distance={5} decay={1.5} />
        <mesh position={[1.6, 0.25, 0.9]} material={toon('#24323b')} castShadow>
          <sphereGeometry args={[0.35, 12, 8, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65]} />
        </mesh>
        <mesh position={[1.6, 0.42, 0.9]} rotation-x={-Math.PI / 2} material={toon('#9ae66b', { emissive: '#4ab02a', rim: 0 })}>
          <circleGeometry args={[0.28, 14]} />
        </mesh>
      </group>
      <IslandDecor kind="bayou" />
      <Piers color="#7a6a52" alt="#6b5a46" post="#4a3a2a" />
    </>
  );
}

// ---------- 4 · Castle Couples ----------

function Castle({ density }: { look: WorldLook; density: number }) {
  const d = useMemo(() => {
    const z0 = far(8.2);
    const walls: THREE.Matrix4[] = [];
    const merlons: THREE.Matrix4[] = [];
    for (let x = -11; x <= 11; x += 2.2) {
      const y = terrainHeight(x, z0);
      walls.push(m4(x, y, z0, [2.25, 1.8, 0.6]));
      for (const k of [-0.75, 0, 0.75]) merlons.push(m4(x + k, y + 1.8, z0, [0.4, 0.35, 0.62]));
    }
    const towers = [-11, -5.5, 5.5, 11].map((x) => m4(x, terrainHeight(x, z0), z0, 1));
    const hedges: THREE.Matrix4[] = [];
    for (const sign of [1, -1])
      for (const sx of [-1, 1])
        for (let i = 0; i < 6; i++) {
          const x = sx * (4.2 + i * 1.0);
          const z = sign * (river.half + 2.4);
          hedges.push(m4(x, terrainHeight(x, z), z, [1, 1, 1]));
        }
    return {
      walls,
      merlons,
      towers,
      hedges,
      topiary: scatter({ seed: 51, count: 14 * density, zMin: river.half + 1.2, zMax: river.half + 6, margin: 0.2, scale: [0.8, 1.1] }),
      cones: scatter({ seed: 52, count: 18 * density, zMin: river.half + 3, zMax: river.half + 14, margin: 0.6, ok: (_x, z) => z > 0 || Math.abs(z) < river.half + 7, scale: [0.9, 1.3] }),
      roses: scatter({ seed: 53, count: 80 * density, zMin: river.half + 0.6, zMax: river.half + 7, margin: -0.4, scale: [0.8, 1.2] }),
      white: scatter({ seed: 54, count: 60 * density, zMin: river.half + 0.6, zMax: river.half + 7, margin: -0.4, scale: [0.8, 1.2] }),
      reeds: shoreline({ seed: 55, count: 40 * density }),
      flags: [-9, 9].flatMap((x) => [1, -1].map((s) => m4(x, terrainHeight(x, s * (river.half + 1.2)), s * (river.half + 1.2), 1))),
    };
  }, [density]);
  const keep = onGround(0, far(9.6));
  return (
    <>
      <Species parts={[{ geo: G.boxUp, color: '#d8cfc0' }]} at={d.walls} />
      <Species parts={[{ geo: G.boxUp, color: '#cfc5b4' }]} at={d.merlons} />
      <Species
        parts={[
          { geo: G.cylUp, color: '#e2d9ca', scale: [1.7, 3.0, 1.7] },
          { geo: G.cone, color: '#3f6fb5', at: [0, 3.0, 0], scale: [2.0, 1.6, 2.0] },
          { geo: G.cylUp, color: '#8a5a3b', at: [0, 4.5, 0], scale: [0.04, 0.8, 0.04] },
          { geo: G.prism, color: '#e5484d', at: [0.22, 5.05, 0], scale: [0.4, 0.5, 0.02], rot: [0, 0, -Math.PI / 2] },
          { geo: G.box, color: '#3b3346', at: [0, 1.8, 0.86], scale: [0.25, 0.4, 0.04], emissive: '#1a1420' },
        ]}
        at={d.towers}
      />
      <group position={keep}>
        <mesh position={[0, 1.6, 0]} castShadow material={toon('#e2d9ca')}>
          <boxGeometry args={[4, 3.2, 2]} />
        </mesh>
        <mesh position={[0, 4.4, 0]} castShadow material={toon('#e2d9ca')}>
          <cylinderGeometry args={[0.9, 0.9, 2.4, 12]} />
        </mesh>
        <mesh position={[0, 6.2, 0]} castShadow material={toon('#b8344a')}>
          <coneGeometry args={[1.15, 1.6, 12]} />
        </mesh>
        <mesh position={[0, 0.8, 1.02]} material={toon('#5a4636')}>
          <boxGeometry args={[1.2, 1.6, 0.05]} />
        </mesh>
        {[-1.2, 1.2].map((x) => (
          <mesh key={x} position={[x, 2.2, 1.02]} material={toon('#ffd166', { emissive: '#8a6a00', rim: 0 })}>
            <boxGeometry args={[0.35, 0.55, 0.04]} />
          </mesh>
        ))}
        <Pennant position={[0, 7.0, 0]} color="#ffd166" />
      </group>
      <Species parts={[{ geo: G.ballSmooth, color: '#4f8f3a', at: [0, 0.32, 0], scale: [0.55, 0.36, 0.42] }]} at={d.hedges} />
      <Species parts={[{ geo: G.trunk, color: '#8a5a3b', scale: [1, 0.5, 1] }, { geo: G.ballSmooth, color: '#5fa84a', at: [0, 0.75, 0], scale: 0.38 }]} at={d.topiary} />
      <Species parts={[{ geo: G.cone, color: '#3f7a3a', scale: [0.8, 2.4, 0.8] }]} at={d.cones} />
      <Species parts={flower('#ff5a7a', '#3a0010')} at={d.roses} />
      <Species parts={flower('#fffaf0')} at={d.white} />
      <Species parts={reed('#6aa84f')} at={d.reeds} />
      <Species
        parts={[
          { geo: G.cylUp, color: '#8a5a3b', scale: [0.05, 1.8, 0.05] },
          { geo: G.box, color: '#3f6fb5', at: [0.3, 1.55, 0], scale: [0.55, 0.4, 0.02] },
          { geo: G.box, color: '#ffd166', at: [0.3, 1.55, 0.012], scale: [0.18, 0.18, 0.01] },
        ]}
        at={d.flags}
      />
      <Swans />
      <IslandDecor kind="castle" />
      <Piers color="#c9c1b2" alt="#b9b0a0" post="#8f877a" />
    </>
  );
}

function Pennant({ position, color }: { position: [number, number, number]; color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.y = Math.sin(clock.elapsedTime * 3) * 0.25;
  });
  return (
    <group position={position}>
      <mesh material={toon('#8a5a3b')}>
        <cylinderGeometry args={[0.03, 0.03, 1, 5]} />
      </mesh>
      <mesh ref={ref} position={[0.4, 0.3, 0]} rotation-z={-Math.PI / 2} material={toon(color)}>
        <coneGeometry args={[0.18, 0.8, 3]} />
      </mesh>
    </group>
  );
}

function Swans() {
  const refs = useRef<THREE.Group[]>([]);
  const seeds = useMemo(() => [{ x: -6, p: 0 }, { x: 7, p: 2 }], []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    seeds.forEach((s, i) => {
      const g = refs.current[i];
      if (!g) return;
      const x = s.x + Math.sin(t * 0.12 + s.p) * 3;
      g.position.set(x, 0.02 + Math.sin(t * 1.4 + s.p) * 0.02, -(river.half - 0.9));
      g.rotation.y = Math.cos(t * 0.12 + s.p) > 0 ? Math.PI / 2 : -Math.PI / 2;
    });
  });
  return (
    <>
      {seeds.map((_, i) => (
        <group key={i} ref={(el) => void (el && (refs.current[i] = el))} scale={0.9}>
          <mesh position={[0, 0.15, 0]} scale={[0.22, 0.16, 0.36]} material={toon('#ffffff')} castShadow>
            <sphereGeometry args={[1, 12, 8]} />
          </mesh>
          <mesh position={[0, 0.36, 0.22]} rotation-x={-0.3} material={toon('#ffffff')}>
            <capsuleGeometry args={[0.04, 0.28, 4, 8]} />
          </mesh>
          <mesh position={[0, 0.52, 0.3]} scale={0.07} material={toon('#ffffff')}>
            <sphereGeometry args={[1, 8, 6]} />
          </mesh>
          <mesh position={[0, 0.5, 0.38]} rotation-x={Math.PI / 2} material={toon('#ff8c42')}>
            <coneGeometry args={[0.025, 0.08, 5]} />
          </mesh>
        </group>
      ))}
    </>
  );
}

// ---------- 5 · Family Rapids ----------

function Jungle({ density }: { look: WorldLook; density: number }) {
  const d = useMemo(
    () => ({
      palms: scatter({ seed: 61, count: 20 * density, margin: 0.4, scale: [0.9, 1.3] }),
      palmsShore: shoreline({ seed: 62, count: 10, offset: [0.5, 1.5], xRange: 14, clearX: 4.6, scale: [0.8, 1.1] }),
      broad: scatter({ seed: 63, count: 14 * density, zMin: river.half + 5, zMax: river.half + 15, margin: 0.8, scale: [1.2, 1.8] }),
      ferns: scatter({ seed: 64, count: 40 * density, zMin: river.half + 0.8, zMax: river.half + 9, margin: -0.1, scale: [0.7, 1.3] }),
      hibiscus: scatter({ seed: 65, count: 60 * density, zMin: river.half + 0.6, zMax: river.half + 8, margin: -0.4 }),
      rocks: shoreline({ seed: 66, count: 26, offset: [-0.7, 0.2], scale: [0.8, 1.8], clearX: 3 }),
      reeds: shoreline({ seed: 67, count: 50 * density }),
    }),
    [density],
  );
  const fern: Part[] = [0, 1, 2, 3, 4].map((k) => ({
    geo: G.ballSmooth,
    color: k % 2 ? '#3f9a3a' : '#2f7a2f',
    at: [Math.cos(k * 1.26) * 0.25, 0.18, Math.sin(k * 1.26) * 0.25] as [number, number, number],
    scale: [0.34, 0.05, 0.12] as [number, number, number],
    rot: [0, -k * 1.26, 0.5] as [number, number, number],
    castShadow: false,
  }));
  return (
    <>
      <Species parts={palm(0.22)} at={d.palms} />
      <Species parts={palm(0.35, '#4fa43f')} at={d.palmsShore} />
      <Species parts={[{ geo: G.trunk, color: '#6b4a2f', scale: [1.4, 2.2, 1.4] }, { geo: G.ball, color: '#2f7a2f', at: [0, 2.6, 0], scale: [1.3, 0.9, 1.3] }, { geo: G.ball, color: '#3f9a3a', at: [0.4, 3.1, 0.2], scale: [0.8, 0.6, 0.8] }]} at={d.broad} />
      <Species parts={fern} at={d.ferns} />
      <Species parts={flower('#ff5a3a', '#3a0a00')} at={d.hibiscus} />
      <Species parts={rock('#7f8a6a')} at={d.rocks} />
      <Species parts={reed('#4fa43f')} at={d.reeds} />
      <Waterfall position={onGround(-7.5, far(8))} />
      <IslandDecor kind="jungle" />
      <Piers color="#c9b26a" alt="#b8a05a" post="#7a6a3a" />
    </>
  );
}

function Waterfall({ position }: { position: [number, number, number] }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        uniforms: { uTime: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform float uTime; varying vec2 vUv;
          float h(float x){ return fract(sin(x*91.3)*437.1); }
          void main(){
            float col = floor(vUv.x * 18.0);
            float s = fract(vUv.y * 3.0 + uTime * (1.2 + h(col) * 0.8) + h(col));
            vec3 c = mix(vec3(0.55,0.85,0.95), vec3(1.0), smoothstep(0.6, 0.95, s));
            float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
            gl_FragColor = vec4(c, 0.92 * edge);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  useFrame(({ clock }) => (mat.uniforms.uTime!.value = clock.elapsedTime));
  return (
    <group position={position}>
      {[[-1.6, 1.5, 1.4], [1.6, 1.3, 1.3], [-0.2, 3.4, 1.6], [1.4, 3.0, 1.1], [-1.5, 3.2, 1.0]].map(([x, y, s], i) => (
        <mesh key={i} position={[x!, y!, -0.4]} scale={s} material={toon(i % 2 ? '#6f7a5a' : '#5f6a4a')} castShadow>
          <dodecahedronGeometry args={[1.2, 0]} />
        </mesh>
      ))}
      <mesh position={[0, 2.0, 0.35]} material={mat}>
        <planeGeometry args={[1.3, 4.2]} />
      </mesh>
      <mesh position={[0, 0.1, 0.8]} rotation-x={-Math.PI / 2} material={toon('#ffffff', { emissive: '#7aa0a8', rim: 0 })}>
        <circleGeometry args={[0.9, 16]} />
      </mesh>
    </group>
  );
}

// ---------- 6 · Lantern Night ----------

const willow = (c: string): Part[] => {
  const parts: Part[] = [
    { geo: G.trunk, color: '#3b3346', scale: [1.2, 1.6, 1.2] },
    { geo: G.ball, color: c, at: [0, 1.9, 0], scale: [0.95, 0.6, 0.95] },
  ];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    parts.push({ geo: STRAND, color: k % 2 ? c : '#2f5a5a', at: [Math.cos(a) * 0.75, 1.25, Math.sin(a) * 0.75], castShadow: false });
  }
  return parts;
};
const lanternPost: Part[] = [
  { geo: G.cylUp, color: '#24323b', scale: [0.07, 1.5, 0.07] },
  { geo: G.box, color: '#24323b', at: [0, 1.62, 0], scale: [0.34, 0.06, 0.34] },
  { geo: G.ballSmooth, color: '#ffe7a3', at: [0, 1.45, 0], scale: 0.15, emissive: '#ffae2e', castShadow: false },
];

function Lantern({ look, density }: { look: WorldLook; density: number }) {
  const d = useMemo(() => {
    const posts: THREE.Matrix4[] = [];
    for (const sign of [1, -1])
      for (const x of [-7.5, -4.6, 4.6, 7.5]) {
        const z = sign * (river.half + 0.9);
        posts.push(m4(x, terrainHeight(x, z), z, 1));
      }
    const r = rng(71);
    const floaters: THREE.Matrix4[] = [];
    for (let i = 0; i < 14; i++) {
      const x = (r() < 0.5 ? -1 : 1) * (4 + r() * 12);
      const k = 0.14 + r() * 0.05;
      floaters.push(m4(x, 0.1, (r() - 0.5) * river.half * 1.6, [k, k * 1.4, k], r() * 6));
    }
    return {
      willows: scatter({ seed: 72, count: 20 * density, margin: 0.5, scale: [0.9, 1.3] }),
      posts,
      floaters,
      glow: scatter({ seed: 73, count: 70 * density, zMin: river.half + 0.6, zMax: river.half + 9, margin: -0.4, scale: [0.6, 1.1] }),
      bushes: scatter({ seed: 74, count: 26 * density, zMin: river.half + 1, zMax: river.half + 10, margin: 0.1 }),
      reeds: shoreline({ seed: 75, count: 50 * density }),
    };
  }, [density]);
  return (
    <>
      <Species parts={willow('#3f7a74')} at={d.willows} />
      <Species parts={lanternPost} at={d.posts} />
      <Species parts={[{ geo: G.box, color: '#ffe7a3', emissive: '#ff9f2e', castShadow: false }, { geo: G.box, color: '#e5484d', at: [0, -0.5, 0], scale: [1.2, 0.2, 1.2], castShadow: false }]} at={d.floaters} />
      <Species parts={flower('#9fd3ff', '#2a6ab8')} at={d.glow} />
      <Species parts={bush('#3a5f78')} at={d.bushes} />
      <Species parts={reed('#2f5a5a')} at={d.reeds} />
      {[1, -1].map((s) => (
        <pointLight key={s} position={[0, 1.6, s * (river.half + 1.4)]} color="#ffc46b" intensity={6} distance={8} decay={1.4} />
      ))}
      <IslandDecor kind="lantern" />
      <Piers color="#6b5a4a" alt="#5a4a3a" post="#3b2a20" />
    </>
  );
}

// ---------- 7 · Storm Delta ----------

function Storm({ density }: { look: WorldLook; density: number }) {
  const d = useMemo(
    () => ({
      palms: scatter({ seed: 81, count: 16 * density, margin: 0.4, scale: [0.9, 1.2] }),
      rocks: scatter({ seed: 82, count: 30, zMin: river.half + 0.5, zMax: river.half + 12, margin: 0, scale: [1.2, 2.6] }),
      shoreRocks: shoreline({ seed: 83, count: 30, offset: [-0.9, 0.2], scale: [1, 2.2], clearX: 3 }),
      logs: scatter({ seed: 84, count: 10, zMin: river.half + 0.5, zMax: river.half + 6, margin: -0.2 }),
      grass: scatter({ seed: 85, count: 60 * density, zMin: river.half + 0.8, zMax: river.half + 10, margin: -0.3 }),
    }),
    [density],
  );
  return (
    <>
      <Species parts={palm(0.5, '#3f7a3a')} at={d.palms} />
      <Species parts={rock('#5f6466')} at={d.rocks} />
      <Species parts={rock('#4f5456')} at={d.shoreRocks} />
      <Species parts={[{ geo: G.cyl, color: '#8a7a66', at: [0, 0.1, 0], scale: [0.2, 1.4, 0.2], rot: [0, 0, Math.PI / 2] }]} at={d.logs} />
      <Species parts={reed('#7f8a5a')} at={d.grass} />
      <Lighthouse position={onGround(7.5, far(5.5))} beam />
      <IslandDecor kind="storm" />
      <Piers color="#8a7a66" alt="#7a6a56" post="#4a4036" />
    </>
  );
}

// ---------- islands ----------

function IslandDecor({ kind }: { kind: 'meadow' | 'harbor' | 'bayou' | 'castle' | 'jungle' | 'lantern' | 'storm' }) {
  const d = useMemo(
    () => ({
      a: islandRims({ perIsland: 4, seed: 91, scale: [0.7, 1.1] }),
      b: islandRims({ perIsland: 6, seed: 92, ring: [0.7, 0.95], scale: [0.6, 1.0] }),
      tall: islandRims({ perIsland: 2, seed: 93, ring: [0.82, 0.9], scale: [0.6, 0.8] }),
    }),
    [],
  );
  if (!river.islands.length) return null;
  const parts: Record<typeof kind, [Part[], Part[], Part[]]> = {
    meadow: [rock('#b8b2a7'), flower('#ffd34d', '#332200'), tree('#62b24f')],
    harbor: [rock('#a7a59c'), reed('#8fb36a'), rock('#a7a59c')],
    bayou: [mushroom('#7ef0d8', '#1f8a7a'), reed('#7a8f4a'), cypress('#3f5a30')],
    castle: [[{ geo: G.ballSmooth, color: '#4f8f3a', at: [0, 0.3, 0], scale: [0.45, 0.32, 0.36] }], flower('#ff5a7a', '#3a0010'), [{ geo: G.cone, color: '#3f7a3a', scale: [0.6, 1.8, 0.6] }]],
    jungle: [rock('#7f8a6a'), flower('#ff5a3a', '#3a0a00'), palm(0.3)],
    lantern: [bush('#24405a'), flower('#9fd3ff', '#2a6ab8'), lanternPost],
    storm: [rock('#5f6466'), reed('#7f8a5a'), palm(0.5, '#3f7a3a')],
  };
  const [a, b, tall] = parts[kind];
  return (
    <>
      <Species parts={a} at={d.a} />
      <Species parts={b} at={d.b} />
      <Species parts={tall} at={d.tall} />
    </>
  );
}

/** The scenery for a world. */
export function Biome({ world, look, density }: { world: number; look: WorldLook; density: number }) {
  // remount on layout change so placements follow the river width
  const key = `${world}|${river.key}|${density}`;
  switch (world) {
    case 2:
      return <Harbor key={key} look={look} density={density} />;
    case 3:
      return <Bayou key={key} look={look} density={density} />;
    case 4:
      return <Castle key={key} look={look} density={density} />;
    case 5:
      return <Jungle key={key} look={look} density={density} />;
    case 6:
      return <Lantern key={key} look={look} density={density} />;
    case 7:
      return <Storm key={key} look={look} density={density} />;
    default:
      return <Meadow key={key} look={look} density={density} />;
  }
}
