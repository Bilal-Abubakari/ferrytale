/**
 * Procedural, rigged-by-hand toon characters. Every model exposes the same
 * rig (head, eyes, pupils, arms, legs, tail) so one animation system drives
 * them all. Swap any entry in MODELS for a GLTF later without touching callers.
 */
import type { ReactNode, RefObject } from 'react';
import * as THREE from 'three';
import { eyeDark, eyeWhite, toon } from '../materials';

export interface Rig {
  head: RefObject<THREE.Group | null>;
  eyes: RefObject<THREE.Group | null>;
  pupils: RefObject<THREE.Group | null>;
  armL: RefObject<THREE.Group | null>;
  armR: RefObject<THREE.Group | null>;
  legs: RefObject<THREE.Group | null>;
  tail: RefObject<THREE.Group | null>;
}

export interface ModelInfo {
  /** Height of the head top, for emote bubbles. */
  height: number;
  /** Footprint radius, for picking and shadows. */
  radius: number;
  /** Visual scale multiplier. */
  scale: number;
  render(rig: Rig): ReactNode;
}

function Eyes({ rig, y, z, gap, size = 0.06, lid }: { rig: Rig; y: number; z: number; gap: number; size?: number; lid?: string }) {
  return (
    <group position={[0, y, z]}>
      <group ref={rig.eyes}>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * gap, 0, 0]} scale={[size, size * 1.15, size * 0.6]} material={eyeWhite()}>
            <sphereGeometry args={[1, 14, 10]} />
          </mesh>
        ))}
        <group ref={rig.pupils}>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * gap, 0, size * 0.5]}>
              <mesh scale={[size * 0.55, size * 0.65, size * 0.3]} material={eyeDark()}>
                <sphereGeometry args={[1, 10, 8]} />
              </mesh>
              <mesh position={[size * 0.18, size * 0.22, size * 0.25]} scale={size * 0.16} material={eyeWhite()}>
                <sphereGeometry args={[1, 6, 4]} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
      {lid && (
        <mesh position={[0, size * 0.9, 0]} scale={[gap * 2 + size * 2.2, size * 0.5, size]} material={toon(lid)}>
          <sphereGeometry args={[1, 10, 6]} />
        </mesh>
      )}
    </group>
  );
}

const Sphere = ({ p = [0, 0, 0], s = [1, 1, 1], c, seg = 16, castShadow = true }: { p?: [number, number, number]; s?: [number, number, number] | number; c: string; seg?: number; castShadow?: boolean }) => (
  <mesh position={p} scale={s} material={toon(c)} castShadow={castShadow}>
    <sphereGeometry args={[1, seg, Math.max(6, Math.round(seg * 0.7))]} />
  </mesh>
);
const Cyl = ({ p = [0, 0, 0], r = [0, 0, 0], a, c }: { p?: [number, number, number]; r?: [number, number, number]; a: [number, number, number, number?]; c: string }) => (
  <mesh position={p} rotation={r} material={toon(c)} castShadow>
    <cylinderGeometry args={[a[0], a[1], a[2], a[3] ?? 10]} />
  </mesh>
);
const Cone = ({ p = [0, 0, 0], r = [0, 0, 0], a, c }: { p?: [number, number, number]; r?: [number, number, number]; a: [number, number, number?]; c: string }) => (
  <mesh position={p} rotation={r} material={toon(c)} castShadow>
    <coneGeometry args={[a[0], a[1], a[2] ?? 10]} />
  </mesh>
);
const Capsule = ({ p = [0, 0, 0], r = [0, 0, 0], a, c }: { p?: [number, number, number]; r?: [number, number, number]; a: [number, number]; c: string }) => (
  <mesh position={p} rotation={r} material={toon(c)} castShadow>
    <capsuleGeometry args={[a[0], a[1], 4, 10]} />
  </mesh>
);

// ---------- people ----------

interface PersonLook {
  skin: string;
  shirt: string;
  pants: string;
  hair: string;
  hat?: 'straw' | 'cap' | 'none' | 'captain' | 'bun';
  hatColor?: string;
  beard?: boolean;
  burlap?: boolean;
}

function person(look: PersonLook, scale = 1): ModelInfo {
  return {
    height: 1.35,
    radius: 0.32,
    scale,
    render: (rig) => (
      <>
        <group ref={rig.legs}>
          <Capsule p={[-0.11, 0.17, 0]} a={[0.075, 0.18]} c={look.pants} />
          <Capsule p={[0.11, 0.17, 0]} a={[0.075, 0.18]} c={look.pants} />
        </group>
        <Capsule p={[0, 0.5, 0]} a={[0.21, 0.22]} c={look.shirt} />
        <Capsule p={[0, 0.42, 0.02]} a={[0.215, 0.1]} c={look.pants} />
        <group ref={rig.armL} position={[-0.27, 0.66, 0]}>
          <Capsule p={[0, -0.14, 0]} r={[0, 0, 0.15]} a={[0.06, 0.18]} c={look.shirt} />
          <Sphere p={[-0.03, -0.3, 0]} s={0.06} c={look.skin} />
        </group>
        <group ref={rig.armR} position={[0.27, 0.66, 0]}>
          <Capsule p={[0, -0.14, 0]} r={[0, 0, -0.15]} a={[0.06, 0.18]} c={look.shirt} />
          <Sphere p={[0.03, -0.3, 0]} s={0.06} c={look.skin} />
        </group>
        <group ref={rig.head} position={[0, 0.95, 0]}>
          <Sphere s={[0.27, 0.26, 0.25]} c={look.burlap ? '#d9b47a' : look.skin} />
          <Sphere p={[0, -0.03, 0.24]} s={0.045} c={look.burlap ? '#c49a5e' : '#f2a58a'} />
          {!look.burlap && (
            <>
              <Sphere p={[-0.17, -0.06, 0.17]} s={[0.05, 0.03, 0.02]} c="#ff9aa2" castShadow={false} />
              <Sphere p={[0.17, -0.06, 0.17]} s={[0.05, 0.03, 0.02]} c="#ff9aa2" castShadow={false} />
            </>
          )}
          <Eyes rig={rig} y={0.04} z={0.205} gap={0.085} size={0.055} />
          {look.beard && <Sphere p={[0, -0.14, 0.13]} s={[0.17, 0.11, 0.12]} c={look.hair} />}
          {look.hat !== 'straw' && look.hat !== 'captain' && <Sphere p={[0, 0.08, -0.03]} s={[0.28, 0.22, 0.25]} c={look.hair} />}
          {look.hat === 'bun' && <Sphere p={[0, 0.25, -0.12]} s={0.1} c={look.hair} />}
          {look.hat === 'straw' && (
            <group position={[0, 0.17, 0]} rotation={[-0.12, 0, 0.06]}>
              <Cyl a={[0.44, 0.44, 0.025, 18]} c={look.hatColor ?? '#f0c75e'} />
              <Cyl p={[0, 0.09, 0]} a={[0.2, 0.24, 0.17, 14]} c={look.hatColor ?? '#f0c75e'} />
              <Cyl p={[0, 0.03, 0]} a={[0.245, 0.245, 0.05, 14]} c="#d9534f" />
            </group>
          )}
          {look.hat === 'cap' && (
            <group position={[0, 0.15, 0]} rotation={[-0.15, 0, 0]}>
              <Sphere s={[0.27, 0.14, 0.26]} c={look.hatColor ?? '#3b82c4'} />
              <Cyl p={[0, -0.02, 0.22]} r={[0.2, 0, 0]} a={[0.16, 0.16, 0.025, 12]} c={look.hatColor ?? '#3b82c4'} />
            </group>
          )}
          {look.hat === 'captain' && (
            <group position={[0, 0.17, 0]}>
              <Cyl a={[0.27, 0.25, 0.16, 16]} c="#ffffff" />
              <Cyl p={[0, -0.07, 0.12]} r={[0.35, 0, 0]} a={[0.2, 0.2, 0.02, 12]} c="#1f2a44" />
              <Sphere p={[0, 0.0, 0.25]} s={0.035} c="#ffc94a" />
            </group>
          )}
        </group>
      </>
    ),
  };
}

// ---------- animals ----------

interface BeastLook {
  body: string;
  belly?: string;
  ears: 'pointy' | 'floppy' | 'round' | 'goat';
  snout: number;
  tail: 'bushy' | 'thin' | 'stub';
  horns?: boolean;
  beard?: boolean;
  tailTip?: string;
  nose?: string;
}

function beast(look: BeastLook, scale: number): ModelInfo {
  return {
    height: 0.95,
    radius: 0.35,
    scale,
    render: (rig) => (
      <>
        <group ref={rig.legs}>
          {[
            [-0.15, 0.2],
            [0.15, 0.2],
            [-0.15, -0.2],
            [0.15, -0.2],
          ].map(([x, z], i) => (
            <Capsule key={i} p={[x!, 0.13, z!]} a={[0.065, 0.13]} c={look.body} />
          ))}
        </group>
        <Sphere p={[0, 0.38, 0]} s={[0.3, 0.27, 0.4]} c={look.body} />
        {look.belly && <Sphere p={[0, 0.3, 0.12]} s={[0.22, 0.18, 0.28]} c={look.belly} />}
        <group ref={rig.tail} position={[0, 0.45, -0.36]}>
          {look.tail === 'bushy' && (
            <group rotation={[-0.9, 0, 0]}>
              <Sphere p={[0, 0.18, 0]} s={[0.12, 0.24, 0.12]} c={look.body} />
              <Sphere p={[0, 0.38, 0]} s={0.09} c={look.tailTip ?? look.body} />
            </group>
          )}
          {look.tail === 'thin' && <Capsule p={[0, 0.15, -0.05]} r={[-0.5, 0, 0]} a={[0.03, 0.3]} c={look.body} />}
          {look.tail === 'stub' && <Sphere s={0.08} c={look.tailTip ?? look.body} />}
        </group>
        <group ref={rig.head} position={[0, 0.66, 0.3]}>
          <Sphere s={[0.24, 0.22, 0.22]} c={look.body} />
          <Sphere p={[0, -0.06, 0.15 + look.snout * 0.5]} s={[0.12, 0.1, 0.1 + look.snout]} c={look.belly ?? look.body} />
          <Sphere p={[0, -0.02, 0.24 + look.snout * 1.4]} s={0.045} c={look.nose ?? '#2a2a2e'} />
          <Eyes rig={rig} y={0.05} z={0.17} gap={0.09} size={0.055} />
          {look.ears === 'pointy' &&
            [-1, 1].map((s) => <Cone key={s} p={[s * 0.13, 0.2, -0.02]} r={[0, 0, -s * 0.25]} a={[0.07, 0.17, 6]} c={look.body} />)}
          {look.ears === 'floppy' &&
            [-1, 1].map((s) => <Sphere key={s} p={[s * 0.22, 0.02, -0.02]} s={[0.06, 0.15, 0.09]} c={look.tailTip ?? look.body} />)}
          {look.ears === 'round' && [-1, 1].map((s) => <Sphere key={s} p={[s * 0.16, 0.18, -0.03]} s={[0.1, 0.1, 0.03]} c={look.belly ?? look.body} />)}
          {look.ears === 'goat' && [-1, 1].map((s) => <Sphere key={s} p={[s * 0.24, 0.06, -0.03]} s={[0.11, 0.045, 0.06]} c={look.body} />)}
          {look.horns &&
            [-1, 1].map((s) => <Cone key={s} p={[s * 0.08, 0.24, -0.06]} r={[-0.5, 0, -s * 0.2]} a={[0.04, 0.2, 6]} c="#c9b28f" />)}
          {look.beard && <Cone p={[0, -0.2, 0.2]} r={[Math.PI, 0, 0]} a={[0.05, 0.14, 6]} c="#f4efe6" />}
        </group>
      </>
    ),
  };
}

// ---------- birds ----------

function bird(body: string, opts: { comb?: boolean; beak?: string; wing?: string; scale: number }): ModelInfo {
  return {
    height: 0.75,
    radius: 0.25,
    scale: opts.scale,
    render: (rig) => (
      <>
        <group ref={rig.legs}>
          <Cyl p={[-0.07, 0.08, 0]} a={[0.015, 0.015, 0.16, 5]} c="#f0a330" />
          <Cyl p={[0.07, 0.08, 0]} a={[0.015, 0.015, 0.16, 5]} c="#f0a330" />
        </group>
        <Sphere p={[0, 0.32, 0]} s={[0.22, 0.22, 0.26]} c={body} />
        <group ref={rig.armL} position={[-0.2, 0.34, 0]}>
          <Sphere p={[0, 0, -0.03]} s={[0.04, 0.12, 0.17]} c={opts.wing ?? body} />
        </group>
        <group ref={rig.armR} position={[0.2, 0.34, 0]}>
          <Sphere p={[0, 0, -0.03]} s={[0.04, 0.12, 0.17]} c={opts.wing ?? body} />
        </group>
        <group ref={rig.tail} position={[0, 0.38, -0.24]}>
          <Cone r={[-1.9, 0, 0]} a={[0.09, 0.2, 5]} c={opts.wing ?? body} />
        </group>
        <group ref={rig.head} position={[0, 0.58, 0.06]}>
          <Sphere s={0.16} c={body} />
          <Cone p={[0, -0.02, 0.17]} r={[Math.PI / 2, 0, 0]} a={[0.05, 0.13, 6]} c={opts.beak ?? '#f0a330'} />
          <Eyes rig={rig} y={0.04} z={0.12} gap={0.07} size={0.045} />
          {opts.comb && (
            <>
              <Sphere p={[0, 0.16, 0]} s={[0.03, 0.07, 0.08]} c="#e5484d" />
              <Sphere p={[0, -0.1, 0.14]} s={[0.025, 0.05, 0.03]} c="#e5484d" />
            </>
          )}
        </group>
      </>
    ),
  };
}

// ---------- food & props (yes, they have eyes) ----------

const cabbage: ModelInfo = {
  height: 0.65,
  radius: 0.28,
  scale: 1,
  render: (rig) => (
    <group ref={rig.head}>
      <Sphere p={[0, 0.26, 0]} s={0.26} c="#9fd86b" seg={12} />
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[Math.cos(i * 1.256) * 0.17, 0.24, Math.sin(i * 1.256) * 0.17]} rotation={[0.4 * Math.sin(i), i * 1.256, 0.5]} scale={[0.2, 0.24, 0.08]} material={toon(i % 2 ? '#7cc25a' : '#6ab04c')} castShadow>
          <sphereGeometry args={[1, 10, 8]} />
        </mesh>
      ))}
      <Eyes rig={rig} y={0.3} z={0.24} gap={0.075} size={0.05} />
    </group>
  ),
};

const corn: ModelInfo = {
  height: 0.75,
  radius: 0.2,
  scale: 1,
  render: (rig) => (
    <group ref={rig.head}>
      <Capsule p={[0, 0.34, 0]} a={[0.14, 0.32]} c="#ffd447" />
      {[-1, 1, 0].map((s, i) => (
        <mesh key={i} position={[s * 0.1, 0.24, i === 2 ? -0.1 : 0.02]} rotation={[0, 0, s * 0.35]} scale={[0.08, 0.28, 0.05]} material={toon('#79b84a')} castShadow>
          <sphereGeometry args={[1, 8, 8]} />
        </mesh>
      ))}
      <Eyes rig={rig} y={0.46} z={0.13} gap={0.055} size={0.04} />
    </group>
  ),
};

const cheese: ModelInfo = {
  height: 0.55,
  radius: 0.25,
  scale: 1,
  render: (rig) => (
    <group ref={rig.head}>
      <mesh position={[0, 0.16, 0]} rotation={[0, Math.PI * 0.9, 0]} material={toon('#ffcd3c')} castShadow>
        <cylinderGeometry args={[0.32, 0.32, 0.3, 3, 1, false, 0, Math.PI * 0.55]} />
      </mesh>
      <Sphere p={[0.05, 0.22, 0.12]} s={0.035} c="#e6ae1f" />
      <Sphere p={[-0.08, 0.1, 0.1]} s={0.03} c="#e6ae1f" />
      <Eyes rig={rig} y={0.22} z={0.16} gap={0.05} size={0.035} />
    </group>
  ),
};

const scarecrow: ModelInfo = {
  ...person({ skin: '#d9b47a', shirt: '#b5523b', pants: '#5d7fa3', hair: '#e7c55a', hat: 'straw', hatColor: '#c99a3e', burlap: true }),
  render: (rig) => (
    <>
      <Cyl p={[0, 0.3, 0]} a={[0.04, 0.04, 0.6, 6]} c="#8a5a3b" />
      {person({ skin: '#d9b47a', shirt: '#b5523b', pants: '#5d7fa3', hair: '#e7c55a', hat: 'straw', hatColor: '#c99a3e', burlap: true }).render(rig)}
      <Cone p={[-0.42, 0.48, 0]} r={[0, 0, 1.3]} a={[0.05, 0.16, 5]} c="#e7c55a" />
      <Cone p={[0.42, 0.48, 0]} r={[0, 0, -1.3]} a={[0.05, 0.16, 5]} c="#e7c55a" />
    </>
  ),
};

const MODELS: Record<string, ModelInfo> = {
  farmer: person({ skin: '#f5c9a6', shirt: '#e0634d', pants: '#3f6fb5', hair: '#7a4a2a', hat: 'straw' }),
  kid: person({ skin: '#e8b48f', shirt: '#ffcf3f', pants: '#4aa36b', hair: '#3b2a20', hat: 'cap', hatColor: '#e0634d' }, 0.74),
  father: person({ skin: '#e8b48f', shirt: '#2f5d8a', pants: '#2b3a4f', hair: '#4a3020', hat: 'captain', beard: true }),
  mother: person({ skin: '#f5c9a6', shirt: '#d96fa3', pants: '#5b4a8a', hair: '#a0522d', hat: 'bun' }),
  daughter: person({ skin: '#f5c9a6', shirt: '#ffb347', pants: '#7d5ba6', hair: '#c46a2e', hat: 'bun' }, 0.72),
  grandpa: person({ skin: '#f0c5a0', shirt: '#8fa37a', pants: '#6b5a4a', hair: '#e8e8e8', hat: 'cap', hatColor: '#6b5a4a', beard: true }, 0.95),
  scarecrow,
  wolf: beast({ body: '#8e9aa6', belly: '#d8dde2', ears: 'pointy', snout: 0.1, tail: 'bushy', tailTip: '#d8dde2' }, 1.15),
  goat: beast({ body: '#f4efe6', belly: '#fffaf2', ears: 'goat', snout: 0.04, tail: 'stub', horns: true, beard: true, nose: '#d48a8a' }, 1.0),
  dog: beast({ body: '#d9a066', belly: '#f4dcc0', ears: 'floppy', snout: 0.08, tail: 'thin', tailTip: '#a8743f' }, 0.95),
  fox: beast({ body: '#ef8a3a', belly: '#fff3e6', ears: 'pointy', snout: 0.12, tail: 'bushy', tailTip: '#fff3e6' }, 0.85),
  cat: beast({ body: '#5a5f6b', belly: '#e8e2d9', ears: 'pointy', snout: 0.0, tail: 'thin', nose: '#ff9aa2' }, 0.72),
  mouse: beast({ body: '#b8b2ac', belly: '#efe6e0', ears: 'round', snout: 0.06, tail: 'thin', nose: '#ff9aa2' }, 0.5),
  crow: bird('#2c2f3a', { beak: '#4a4a52', wing: '#3d4152', scale: 0.85 }),
  chicken: bird('#fffaf0', { comb: true, wing: '#f1e6d6', scale: 0.9 }),
  gull: bird('#f6f8fa', { beak: '#f0c330', wing: '#a9b6c2', scale: 0.85 }),
  cabbage,
  corn,
  cheese,
};

const FALLBACK = person({ skin: '#f5c9a6', shirt: '#8fd3f4', pants: '#5b6d78', hair: '#555555', hat: 'none' });

export function modelFor(kind: string): ModelInfo {
  return MODELS[kind] ?? FALLBACK;
}

/** Kinds whose arms are wings (flap instead of swing). */
export const WINGED = new Set(['crow', 'chicken', 'gull']);
/** Kinds without legs (hop as a whole). */
export const HOPPERS = new Set(['cabbage', 'corn', 'cheese']);

