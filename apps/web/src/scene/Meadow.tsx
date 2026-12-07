import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { WorldLook } from '../theme/tokens';
import { shoreZ, terrainHeight, valueNoise } from './layout';
import { toon } from './materials';

/** Seeded RNG so the scenery is identical every visit. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Keeps scenery out of the play area (bank slots, docks, river). */
function isFree(x: number, z: number, margin = 0): boolean {
  const az = Math.abs(z);
  if (az < shoreZ(x) + 0.5 + margin) return false;
  if (Math.abs(x) < 3.4 + margin && az < 6.9 + margin) return false;
  // the camera's sightline over the near bank stays open (tall props would block the view)
  if (z > 0 && Math.abs(x) < 4.5 + z * 0.35) return false;
  return true;
}

export function Terrain({ look }: { look: WorldLook }) {
  const geom = useMemo(() => {
    const g = new THREE.PlaneGeometry(80, 48, 160, 96);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position!;
    const colors = new Float32Array(pos.count * 3);
    const grass = new THREE.Color(look.grass);
    const grassDark = new THREE.Color(look.grassDark);
    const sand = new THREE.Color(look.sand);
    const wet = new THREE.Color(look.sand).multiplyScalar(0.72);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = terrainHeight(x, z);
      pos.setY(i, y);
      const s = Math.abs(z) - shoreZ(x);
      const patch = valueNoise(x * 0.35 + 10, z * 0.35);
      c.copy(grass).lerp(grassDark, THREE.MathUtils.smoothstep(patch, 0.45, 0.8) * 0.8);
      c.offsetHSL(0, 0, (valueNoise(x * 3, z * 3) - 0.5) * 0.04);
      const sandT = 1 - THREE.MathUtils.smoothstep(s, 0.25, 0.75);
      c.lerp(sand, sandT);
      if (s < 0) c.copy(wet);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [look]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), []);
  return <mesh geometry={geom} material={mat} receiveShadow />;
}

export function Sky({ look }: { look: WorldLook }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uTop: { value: new THREE.Color(look.skyTop) }, uBottom: { value: new THREE.Color(look.skyBottom) } },
        vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 uTop; uniform vec3 uBottom; varying vec3 vP;
          void main(){ float t = smoothstep(-0.05, 0.55, vP.y); gl_FragColor = vec4(mix(uBottom, uTop, t), 1.0);
          #include <colorspace_fragment>
          }`,
      }),
    [look],
  );
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[120, 24, 12]} />
    </mesh>
  );
}

/** Instanced helper: one draw call per prop type. */
function Instances({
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
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [transforms]);
  return <instancedMesh ref={ref} args={[geometry, material, transforms.length]} castShadow={castShadow} receiveShadow />;
}

const m4 = (x: number, y: number, z: number, s: number | [number, number, number], ry = 0) => {
  const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), sc);
};

export function Scenery({ look, density }: { look: WorldLook; density: number }) {
  const data = useMemo(() => {
    const r = rng(7);
    const trunks: THREE.Matrix4[] = [];
    const crowns: THREE.Matrix4[] = [];
    const crownsLight: THREE.Matrix4[] = [];
    const pines: THREE.Matrix4[] = [];
    const flowersA: THREE.Matrix4[] = [];
    const flowersB: THREE.Matrix4[] = [];
    const reeds: THREE.Matrix4[] = [];
    const rocks: THREE.Matrix4[] = [];
    const bushes: THREE.Matrix4[] = [];
    let tries = 0;
    while (trunks.length + pines.length < 46 * density && tries++ < 3000) {
      const x = (r() - 0.5) * 44;
      const z = (r() < 0.5 ? -1 : 1) * (5 + r() * 14);
      if (!isFree(x, z, 0.6)) continue;
      const y = terrainHeight(x, z);
      const s = 0.8 + r() * 0.7;
      if (r() < 0.3) {
        pines.push(m4(x, y, z, [s * 0.9, s * 1.4, s * 0.9], r() * 6));
      } else {
        trunks.push(m4(x, y, z, s, r() * 6));
        (r() < 0.5 ? crowns : crownsLight).push(m4(x, y + 1.25 * s, z, s * (0.9 + r() * 0.3), r() * 6));
      }
    }
    tries = 0;
    while (flowersA.length + flowersB.length < 220 * density && tries++ < 5000) {
      const x = (r() - 0.5) * 30;
      const z = (r() < 0.5 ? -1 : 1) * (3.6 + r() * 10);
      if (Math.abs(z) < shoreZ(x) + 0.5) continue;
      if (Math.abs(x) < 2.6 && Math.abs(z) < 6.4 && r() < 0.8) continue;
      const y = terrainHeight(x, z);
      (r() < 0.55 ? flowersA : flowersB).push(m4(x, y + 0.05, z, 0.06 + r() * 0.04, r() * 6));
    }
    for (let i = 0; i < 90 * density; i++) {
      const x = (r() - 0.5) * 40;
      if (Math.abs(x) < 1.8) continue;
      const side = r() < 0.5 ? -1 : 1;
      const z = side * (shoreZ(x) - 0.1 + r() * 0.35);
      reeds.push(m4(x, -0.1, z, [0.04, 0.5 + r() * 0.5, 0.04], r()));
    }
    for (let i = 0; i < 26; i++) {
      const x = (r() - 0.5) * 36;
      const side = r() < 0.5 ? -1 : 1;
      const z = side * (shoreZ(x) + 0.1 + r() * (r() < 0.5 ? 0.4 : 9));
      if (Math.abs(x) < 3 && Math.abs(z) < 7) continue;
      rocks.push(m4(x, terrainHeight(x, z), z, [0.25 + r() * 0.35, 0.18 + r() * 0.2, 0.25 + r() * 0.3], r() * 6));
    }
    tries = 0;
    while (bushes.length < 30 * density && tries++ < 2000) {
      const x = (r() - 0.5) * 30;
      const z = (r() < 0.5 ? -1 : 1) * (4 + r() * 9);
      if (!isFree(x, z, 0.1)) continue;
      bushes.push(m4(x, terrainHeight(x, z) + 0.15, z, [0.45 + r() * 0.3, 0.35 + r() * 0.2, 0.45 + r() * 0.3]));
    }
    return { trunks, crowns, crownsLight, pines, flowersA, flowersB, reeds, rocks, bushes };
  }, [density]);

  const g = useMemo(
    () => ({
      trunk: new THREE.CylinderGeometry(0.09, 0.14, 1.0, 7).translate(0, 0.5, 0),
      crown: new THREE.IcosahedronGeometry(0.72, 1),
      pine: new THREE.ConeGeometry(0.6, 1.8, 8).translate(0, 1.0, 0),
      flower: new THREE.CylinderGeometry(1, 0.6, 0.35, 7),
      reed: new THREE.CylinderGeometry(0.5, 1, 1, 4).translate(0, 0.5, 0),
      rock: new THREE.DodecahedronGeometry(1, 0),
      bush: new THREE.IcosahedronGeometry(1, 1),
    }),
    [],
  );

  return (
    <group>
      <Instances geometry={g.trunk} material={toon('#8a5a3b')} transforms={data.trunks} />
      <Instances geometry={g.crown} material={toon(look.grassDark)} transforms={data.crowns} />
      <Instances geometry={g.crown} material={toon('#9ad46e')} transforms={data.crownsLight} />
      <Instances geometry={g.pine} material={toon('#4d9a52')} transforms={data.pines} />
      <Instances geometry={g.flower} material={toon('#ffffff', { emissive: '#222222' })} transforms={data.flowersA} castShadow={false} />
      <Instances geometry={g.flower} material={toon('#ffd34d', { emissive: '#332200' })} transforms={data.flowersB} castShadow={false} />
      <Instances geometry={g.reed} material={toon('#6aa84f')} transforms={data.reeds} castShadow={false} />
      <Instances geometry={g.rock} material={toon('#b8b2a7', { roughness: 0.9 })} transforms={data.rocks} />
      <Instances geometry={g.bush} material={toon('#74c25e')} transforms={data.bushes} />
      <Windmill position={[-7.5, terrainHeight(-7.5, -9), -9]} />
      <Fence />
      <Pier sign={1} />
      <Pier sign={-1} />
    </group>
  );
}

function Pier({ sign }: { sign: number }) {
  const planks = [];
  for (let i = 0; i < 4; i++) {
    planks.push(
      <mesh key={i} position={[0, 0.22, sign * (2.85 + i * 0.34)]} castShadow receiveShadow material={toon(i % 2 ? '#c08a5c' : '#b47d52')}>
        <boxGeometry args={[1.5, 0.08, 0.3]} />
      </mesh>,
    );
  }
  return (
    <group>
      {planks}
      {[-0.7, 0.7].map((x) => (
        <mesh key={x} position={[x, 0.05, sign * 2.75]} material={toon('#8a5a3b')} castShadow>
          <cylinderGeometry args={[0.07, 0.08, 0.7, 6]} />
        </mesh>
      ))}
    </group>
  );
}

function Fence() {
  const posts: THREE.Matrix4[] = [];
  const rails: THREE.Matrix4[] = [];
  for (const sign of [1, -1]) {
    for (let i = 0; i < 9; i++) {
      const x = 4.2 + i * 0.9;
      const z = sign * (5.2 + Math.sin(i) * 0.2);
      const y = terrainHeight(x, z);
      posts.push(m4(x, y + 0.3, z, [0.07, 0.6, 0.07]));
      if (i < 8) rails.push(m4(x + 0.45, y + 0.42, z, [0.9, 0.06, 0.04]));
    }
  }
  const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  return (
    <group>
      <Instances geometry={box} material={toon('#e9dcc4')} transforms={posts} />
      <Instances geometry={box} material={toon('#e9dcc4')} transforms={rails} />
    </group>
  );
}

function Windmill({ position }: { position: [number, number, number] }) {
  const blades = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (blades.current) blades.current.rotation.z += dt * 0.6;
  });
  return (
    <group position={position} rotation-y={0.5}>
      <mesh position={[0, 1.4, 0]} castShadow material={toon('#fff4e0')}>
        <cylinderGeometry args={[0.55, 0.85, 2.8, 10]} />
      </mesh>
      <mesh position={[0, 3.1, 0]} castShadow material={toon('#e0634d')}>
        <coneGeometry args={[0.8, 0.9, 10]} />
      </mesh>
      <group ref={blades} position={[0, 2.6, 0.75]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} rotation-z={(i * Math.PI) / 2} position={[0, 0, 0]} material={toon('#c08a5c')} castShadow>
            <boxGeometry args={[0.28, 2.6, 0.04]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function Clouds() {
  const group = useRef<THREE.Group>(null);
  const clouds = useMemo(() => {
    const r = rng(3);
    return Array.from({ length: 7 }, () => ({
      x: (r() - 0.5) * 60,
      y: 7 + r() * 4,
      z: -14 - r() * 16,
      s: 1 + r() * 1.4,
      puffs: Array.from({ length: 4 }, (_, i) => [(i - 1.5) * 0.9, r() * 0.4, r() * 0.3, 0.7 + r() * 0.5] as const),
    }));
  }, []);
  useFrame((_, dt) => {
    group.current?.children.forEach((c) => {
      c.position.x += dt * 0.25;
      if (c.position.x > 32) c.position.x = -32;
    });
  });
  const mat = toon('#ffffff', { roughness: 1, emissive: '#5a6670' });
  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <group key={i} position={[c.x, c.y, c.z]} scale={c.s}>
          {c.puffs.map(([x, y, z, s], j) => (
            <mesh key={j} position={[x, y, z]} scale={s} material={mat}>
              <icosahedronGeometry args={[1, 1]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

export function Butterflies({ count = 5 }: { count?: number }) {
  const refs = useRef<THREE.Group[]>([]);
  const seeds = useMemo(() => {
    const r = rng(11);
    return Array.from({ length: count }, () => ({ x: (r() - 0.5) * 12, z: (r() < 0.5 ? -1 : 1) * (4 + r() * 4), p: r() * 10, c: r() < 0.5 ? '#ffb3d1' : '#fff27a' }));
  }, [count]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    refs.current.forEach((g, i) => {
      const s = seeds[i]!;
      if (!g) return;
      g.position.set(s.x + Math.sin(t * 0.4 + s.p) * 2, 0.9 + Math.sin(t * 1.7 + s.p) * 0.3, s.z + Math.cos(t * 0.3 + s.p) * 1.2);
      g.rotation.y = t * 0.4 + s.p;
      const flap = Math.sin(t * 16 + s.p) * 0.9;
      (g.children[0] as THREE.Object3D).rotation.z = flap;
      (g.children[1] as THREE.Object3D).rotation.z = -flap;
    });
  });
  return (
    <>
      {seeds.map((s, i) => (
        <group key={i} ref={(el) => void (el && (refs.current[i] = el))}>
          {[1, -1].map((side) => (
            <group key={side}>
              <mesh position={[side * 0.07, 0, 0]} rotation-x={-Math.PI / 2} material={toon(s.c, { emissive: '#331a22' })}>
                <circleGeometry args={[0.07, 6]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </>
  );
}
