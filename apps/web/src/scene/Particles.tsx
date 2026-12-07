import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { toon } from './materials';

type Kind = 'dust' | 'sparkle' | 'splash' | 'confetti' | 'bubble';

interface P {
  alive: boolean;
  kind: Kind;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  max: number;
  size: number;
  spin: number;
  color: THREE.Color;
}

const POOL = 260;
const particles: P[] = Array.from({ length: POOL }, () => ({
  alive: false,
  kind: 'dust',
  pos: new THREE.Vector3(),
  vel: new THREE.Vector3(),
  life: 0,
  max: 1,
  size: 1,
  spin: 0,
  color: new THREE.Color(),
}));
let cursor = 0;
const CONFETTI = ['#ff7a59', '#ffcf3f', '#5fb85a', '#3fa7c4', '#d96fa3', '#ffffff'];

/** Fire-and-forget particle bursts from anywhere (store, boat, characters). */
export function emit(kind: Kind, at: THREE.Vector3 | [number, number, number], count: number, spread = 1): void {
  const origin = Array.isArray(at) ? new THREE.Vector3(...at) : at;
  for (let n = 0; n < count; n++) {
    const p = particles[cursor++ % POOL]!;
    p.alive = true;
    p.kind = kind;
    p.pos.copy(origin).add(new THREE.Vector3((Math.random() - 0.5) * 0.3 * spread, Math.random() * 0.2, (Math.random() - 0.5) * 0.3 * spread));
    const a = Math.random() * Math.PI * 2;
    const sp = (0.5 + Math.random()) * spread;
    switch (kind) {
      case 'dust':
        p.vel.set(Math.cos(a) * sp * 0.8, 0.4 + Math.random() * 0.6, Math.sin(a) * sp * 0.8);
        p.max = 0.7 + Math.random() * 0.5;
        p.size = 0.12 + Math.random() * 0.14;
        p.color.set(Math.random() < 0.5 ? '#fffaf0' : '#f6ecd8');
        break;
      case 'sparkle':
        p.vel.set(Math.cos(a) * sp, 1 + Math.random() * 1.5, Math.sin(a) * sp);
        p.max = 0.8 + Math.random() * 0.5;
        p.size = 0.05 + Math.random() * 0.05;
        p.color.set(Math.random() < 0.6 ? '#fff3a0' : '#ffffff');
        break;
      case 'splash':
        p.vel.set(Math.cos(a) * sp * 0.9, 1.6 + Math.random() * 1.6, Math.sin(a) * sp * 0.9);
        p.max = 0.9;
        p.size = 0.05 + Math.random() * 0.05;
        p.color.set(Math.random() < 0.5 ? '#e8fbff' : '#a8e6f0');
        break;
      case 'confetti':
        p.vel.set(Math.cos(a) * sp * 1.6, 3 + Math.random() * 3, Math.sin(a) * sp * 1.6);
        p.max = 2.4 + Math.random();
        p.size = 0.07;
        p.color.set(CONFETTI[Math.floor(Math.random() * CONFETTI.length)]!);
        break;
      case 'bubble':
        p.vel.set((Math.random() - 0.5) * 0.3, 0.8 + Math.random() * 0.6, (Math.random() - 0.5) * 0.3);
        p.max = 0.8 + Math.random() * 0.6;
        p.size = 0.04 + Math.random() * 0.06;
        p.color.set('#e8fbff');
        break;
    }
    p.life = 0;
    p.spin = Math.random() * 10;
  }
}

export function Particles() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
  const material = useMemo(() => {
    const m = toon('#ffffff', { roughness: 0.9, emissive: '#555555' }).clone();
    return m;
  }, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useLayoutEffect(() => {
    const m = ref.current!;
    for (let i = 0; i < POOL; i++) m.setColorAt(i, new THREE.Color('#ffffff'));
  }, []);
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const m = ref.current!;
    for (let i = 0; i < POOL; i++) {
      const p = particles[i]!;
      if (!p.alive) {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
        continue;
      }
      p.life += dt;
      if (p.life > p.max) p.alive = false;
      const t = p.life / p.max;
      const g = p.kind === 'dust' ? -0.6 : p.kind === 'bubble' ? 0.4 : p.kind === 'confetti' ? -5 : -7;
      p.vel.y += g * dt;
      if (p.kind === 'dust' || p.kind === 'confetti') p.vel.multiplyScalar(1 - dt * (p.kind === 'confetti' ? 1.2 : 2.5));
      p.pos.addScaledVector(p.vel, dt);
      if (p.kind === 'confetti' && p.pos.y < 0.3) {
        p.pos.y = 0.3;
        p.vel.set(0, 0, 0);
      }
      dummy.position.copy(p.pos);
      const s =
        p.kind === 'dust'
          ? p.size * (0.6 + t * 1.4) * (1 - t * t)
          : p.kind === 'sparkle'
            ? p.size * Math.sin(Math.PI * t) * (1 + 0.5 * Math.sin(p.spin + p.life * 30))
            : p.size * (1 - t * 0.5);
      dummy.scale.set(s, p.kind === 'confetti' ? s * 0.25 : s, s);
      dummy.rotation.set(p.spin + p.life * 4, p.spin * 2 + p.life * 3, 0);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, p.color);
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, material, POOL]} frustumCulled={false} />;
}
