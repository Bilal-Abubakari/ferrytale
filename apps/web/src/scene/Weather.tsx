/**
 * Per-world ambient weather: fireflies (bayou), drifting mist (bayou),
 * rising sky lanterns (lantern night), rain + lightning (storm delta),
 * pollen motes (meadow / jungle). All are single draw calls.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { audio } from '../audio/audio';
import { useSettings } from '../state/settings';
import { landDistance, river } from './layout';
import { rng } from './props';
import { runtime } from './runtime';

function Motes({ count, color, size, area, height, speed, glow, seed }: { count: number; color: string; size: number; area: [number, number]; height: [number, number]; speed: number; glow?: boolean; seed: number }) {
  const { geom, base } = useMemo(() => {
    const r = rng(seed);
    const base = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      base[i * 4] = (r() - 0.5) * area[0];
      base[i * 4 + 1] = height[0] + r() * (height[1] - height[0]);
      base[i * 4 + 2] = (r() - 0.5) * area[1];
      base[i * 4 + 3] = r() * 100;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    return { geom: g, base };
  }, [count, area, height, seed]);
  const mat = useRef<THREE.PointsMaterial>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * speed;
    const p = geom.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      const ph = base[i * 4 + 3]!;
      p.setXYZ(i, base[i * 4]! + Math.sin(t * 0.7 + ph) * 0.8, base[i * 4 + 1]! + Math.sin(t * 1.3 + ph * 2) * 0.3, base[i * 4 + 2]! + Math.cos(t * 0.5 + ph) * 0.8);
    }
    p.needsUpdate = true;
    if (mat.current && glow) mat.current.opacity = 0.65 + Math.sin(clock.elapsedTime * 2.3) * 0.25;
  });
  return (
    <points geometry={geom} frustumCulled={false}>
      <pointsMaterial ref={mat} color={color} size={size} transparent opacity={0.85} depthWrite={false} blending={glow ? THREE.AdditiveBlending : THREE.NormalBlending} toneMapped={!glow} />
    </points>
  );
}

/** Low drifting fog banks over the water and banks. */
function Mist({ color, count = 14, opacity = 0.28 }: { color: string; count?: number; opacity?: number }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }, []);
  const puffs = useMemo(() => {
    const r = rng(55);
    return Array.from({ length: count }, () => ({ x: (r() - 0.5) * 40, y: 0.35 + r() * 0.6, z: (r() - 0.5) * river.half * 2 - 1.5, s: 5 + r() * 5, v: 0.15 + r() * 0.2 }));
  }, [count]);
  const refs = useRef<THREE.Sprite[]>([]);
  useFrame((_, dt) => {
    puffs.forEach((p, i) => {
      const m = refs.current[i];
      if (!m) return;
      m.position.x += dt * p.v;
      if (m.position.x > 22) m.position.x = -22;
    });
  });
  return (
    <>
      {puffs.map((p, i) => (
        <sprite key={i} ref={(el) => void (el && (refs.current[i] = el))} position={[p.x, p.y, p.z]} scale={[p.s, p.s * 0.35, 1]}>
          <spriteMaterial map={tex} color={color} transparent opacity={opacity} depthWrite={false} />
        </sprite>
      ))}
    </>
  );
}

/** Paper lanterns that rise slowly into the night sky. */
function SkyLanterns({ count = 26 }: { count?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const seeds = useMemo(() => {
    const r = rng(66);
    return Array.from({ length: count }, () => ({ x: (r() - 0.5) * 50, z: -(river.half + 3 + r() * 24), p: r() * 40, v: 0.25 + r() * 0.25 }));
  }, [count]);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const t = clock.elapsedTime;
    seeds.forEach((s, i) => {
      const y = ((t * s.v + s.p) % 40) + 0.5;
      tmp.position.set(s.x + Math.sin(t * 0.3 + s.p) * 0.8, y, s.z);
      tmp.rotation.y = t * 0.2 + s.p;
      tmp.scale.setScalar(y > 36 ? Math.max(0, (40 - y) / 4) : Math.min(1, y));
      tmp.updateMatrix();
      m.setMatrixAt(i, tmp.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <cylinderGeometry args={[0.22, 0.16, 0.42, 8]} />
      <meshBasicMaterial color="#ffc46b" toneMapped={false} />
    </instancedMesh>
  );
}

// drops stay behind the near bank: anything closer to the lens reads as white planks
const RAIN_AREA = { x: 34, top: 14 };
const rainZ = () => -(river.half + 12) + Math.random() * (2 * river.half + 15);
const RING_GEO = new THREE.RingGeometry(0.8, 1, 16).rotateX(-Math.PI / 2);

/** Rain streaks (instanced slanted quads with real thickness) + splash rings + lightning. */
function Rain({ count = 900, reduced }: { count?: number; reduced: boolean }) {
  const drops = useMemo(() => {
    const r = rng(77);
    const d = new Float32Array(count * 4); // x, y, z, speed
    for (let i = 0; i < count; i++) d.set([(r() - 0.5) * RAIN_AREA.x, r() * RAIN_AREA.top, -(river.half + 12) + r() * (2 * river.half + 15), 13 + r() * 5], i * 4);
    return d;
  }, [count]);
  const streaks = useRef<THREE.InstancedMesh>(null);
  const rings = useRef<THREE.InstancedMesh>(null);
  const RINGS = 48;
  const ringState = useMemo(() => ({ data: new Float32Array(RINGS * 3).fill(-1), cursor: 0 }), []); // x, z, age (-1 = free)
  // one slanted, stretched transform shared by every drop; only the translation changes per frame
  const base = useMemo(() => new THREE.Matrix4().compose(new THREE.Vector3(), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.2)), new THREE.Vector3(0.022, 0.75, 0.022)), []);
  const tmp = useMemo(() => new THREE.Matrix4(), []);
  const light = useRef<THREE.DirectionalLight>(null);
  const { scene } = useThree();
  const baseFog = useMemo(() => (scene.fog instanceof THREE.Fog ? scene.fog.color.clone() : new THREE.Color()), [scene]);
  const flash = useRef({ next: 4 + Math.random() * 6, t: 0 });
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const m = streaks.current;
    if (!m) return;
    const arr = m.instanceMatrix.array as Float32Array;
    const rs = ringState;
    for (let i = 0; i < count; i++) {
      const o = i * 4;
      const v = drops[o + 3]!;
      drops[o + 1]! -= v * dt;
      drops[o]! -= v * dt * 0.2;
      if (drops[o + 1]! < 0) {
        // landed: maybe leave a ring on the water, then respawn at the top
        if (i % 6 === 0 && landDistance(drops[o]!, drops[o + 2]!) < -0.2) {
          const k = rs.cursor++ % RINGS;
          rs.data.set([drops[o]!, drops[o + 2]!, 0], k * 3);
        }
        drops[o] = (Math.random() - 0.5) * RAIN_AREA.x + 2;
        drops[o + 1] = RAIN_AREA.top - Math.random() * 2;
        drops[o + 2] = rainZ();
      }
      tmp.copy(base).setPosition(drops[o]!, drops[o + 1]! + 0.45, drops[o + 2]!);
      tmp.toArray(arr, i * 16);
    }
    m.instanceMatrix.needsUpdate = true;
    const rm = rings.current;
    if (rm) {
      const ra = rm.instanceMatrix.array as Float32Array;
      for (let k = 0; k < RINGS; k++) {
        const age = rs.data[k * 3 + 2]!;
        const alive = age >= 0 && age < 0.45;
        if (alive) rs.data[k * 3 + 2] = age + dt;
        const sc = alive ? 0.05 + age * 0.7 : 0;
        tmp.makeScale(sc, 1, sc).setPosition(rs.data[k * 3]!, 0.07, rs.data[k * 3 + 1]!);
        tmp.toArray(ra, k * 16);
      }
      rm.instanceMatrix.needsUpdate = true;
    }
    // lightning
    if (reduced) return;
    const f = flash.current;
    const t = clock.elapsedTime;
    if (t > f.next) {
      f.t = t;
      f.next = t + 6 + Math.random() * 9;
      setTimeout(() => audio.play('thunder'), 300 + Math.random() * 700);
    }
    const k = t - f.t;
    const v = k < 0.5 ? Math.max(0, Math.sin(k * 40) * (1 - k * 2)) : 0;
    runtime.flash = v;
    if (light.current) light.current.intensity = v * 4;
    if (scene.fog instanceof THREE.Fog) scene.fog.color.setRGB(baseFog.r + v * 0.3, baseFog.g + v * 0.3, baseFog.b + v * 0.3);
  });
  return (
    <>
      <instancedMesh ref={streaks} args={[undefined, undefined, count]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#eef6fa" transparent opacity={0.42} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={rings} args={[undefined, undefined, RINGS]} frustumCulled={false}>
        <primitive object={RING_GEO} attach="geometry" />
        <meshBasicMaterial color="#f4fbff" transparent opacity={0.5} depthWrite={false} side={THREE.DoubleSide} />
      </instancedMesh>
      <directionalLight ref={light} position={[-6, 18, -10]} intensity={0} color="#e8f0ff" />
    </>
  );
}

export function Weather({ world, density }: { world: number; density: number }) {
  const reduced = useSettings((s) => s.reducedMotion);
  const n = (c: number) => Math.max(4, Math.round(c * (reduced ? 0.4 : 1) * density));
  const key = `${world}|${river.key}`;
  switch (world) {
    case 1:
      return <Motes key={key} seed={1} count={n(40)} color="#fffbe0" size={0.06} area={[30, 18]} height={[0.4, 3]} speed={0.4} />;
    case 3:
      return (
        <group key={key}>
          <Motes seed={3} count={n(70)} color="#e6ff8a" size={0.12} area={[34, 20]} height={[0.3, 2.6]} speed={0.6} glow />
          <Mist color="#d9cdf0" count={n(12)} opacity={0.2} />
        </group>
      );
    case 4:
      return <Motes key={key} seed={4} count={n(30)} color="#ffd1e0" size={0.07} area={[30, 18]} height={[0.6, 3.5]} speed={0.35} />;
    case 5:
      return (
        <group key={key}>
          <Motes seed={5} count={n(40)} color="#fffbe0" size={0.06} area={[30, 18]} height={[0.4, 3]} speed={0.5} />
          <Mist color="#ffffff" count={n(6)} opacity={0.16} />
        </group>
      );
    case 6:
      return (
        <group key={key}>
          <SkyLanterns count={n(28)} />
          <Motes seed={6} count={n(50)} color="#ffd27a" size={0.1} area={[34, 20]} height={[0.3, 2.4]} speed={0.4} glow />
        </group>
      );
    case 7:
      return (
        <group key={key}>
          <Rain count={n(1100)} reduced={reduced} />
          <Mist color="#c6ced6" count={n(10)} opacity={0.22} />
        </group>
      );
    default:
      return null;
  }
}
