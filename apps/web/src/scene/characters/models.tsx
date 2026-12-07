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
  /** People keep their look so a cosmetic hat can be swapped in. */
  look?: PersonLook;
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

export type Hat =
  | 'straw' | 'cap' | 'none' | 'captain' | 'bun' | 'witch' | 'crown' | 'tiara' | 'helmet' | 'jester' | 'police'
  | 'beanie' | 'safari' | 'top' | 'sunhat' | 'hennin' | 'feather' | 'bonnet' | 'flower' | 'sou';

interface PersonLook {
  skin: string;
  shirt: string;
  pants: string;
  hair: string;
  hat?: Hat;
  hatColor?: string;
  beard?: boolean;
  burlap?: boolean;
  /** Long skirt / robe colour. */
  dress?: string;
  robe?: boolean;
  cape?: string;
  stripes?: string;
  mask?: boolean;
  badge?: boolean;
  hold?: 'lantern' | 'broom' | 'scepter';
  nose?: string;
}

function person(look: PersonLook, scale = 1): ModelInfo {
  return {
    look,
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
          {look.hold === 'lantern' && (
            <group position={[0.05, -0.34, 0.06]}>
              <Cyl p={[0, -0.04, 0]} a={[0.008, 0.008, 0.1, 4]} c="#3b2a20" />
              <mesh position={[0, -0.14, 0]} material={toon('#ffe7a3', { emissive: '#ffae2e', rim: 0 })}>
                <sphereGeometry args={[0.075, 10, 8]} />
              </mesh>
              <Cyl p={[0, -0.07, 0]} a={[0.05, 0.06, 0.03, 8]} c="#3b2a20" />
            </group>
          )}
          {look.hold === 'broom' && (
            <group position={[0.04, -0.3, 0.04]} rotation={[0.25, 0, 0.1]}>
              <Cyl p={[0, 0.05, 0]} a={[0.018, 0.018, 0.95, 5]} c="#8a5a3b" />
              <Cone p={[0, -0.48, 0]} a={[0.09, 0.22, 8]} c="#d9b45e" />
            </group>
          )}
          {look.hold === 'scepter' && (
            <group position={[0.04, -0.3, 0.04]}>
              <Cyl p={[0, 0.12, 0]} a={[0.015, 0.015, 0.45, 5]} c="#ffd166" />
              <mesh position={[0, 0.37, 0]} material={toon('#ff5a7a', { emissive: '#5a0010' })}>
                <icosahedronGeometry args={[0.05, 0]} />
              </mesh>
            </group>
          )}
        </group>
        {look.dress && <Cone p={[0, look.robe ? 0.3 : 0.27, 0]} a={[look.robe ? 0.34 : 0.3, look.robe ? 0.6 : 0.44, 14]} c={look.dress} />}
        {look.cape && <Sphere p={[0, 0.5, -0.17]} s={[0.27, 0.38, 0.07]} c={look.cape} />}
        {look.stripes &&
          [0.4, 0.52, 0.64].map((y) => <Cyl key={y} p={[0, y, 0]} a={[0.218, 0.218, 0.035, 14]} c={look.stripes!} />)}
        {look.badge && <Sphere p={[-0.1, 0.62, 0.2]} s={0.035} c="#ffd166" />}
        <group ref={rig.head} position={[0, 0.95, 0]}>
          <Sphere s={[0.27, 0.26, 0.25]} c={look.burlap ? '#d9b47a' : look.skin} />
          <Sphere p={[0, -0.03, 0.24]} s={look.nose ? [0.045, 0.045, 0.08] : 0.045} c={look.nose ?? (look.burlap ? '#c49a5e' : '#f2a58a')} />
          {!look.burlap && (
            <>
              <Sphere p={[-0.17, -0.06, 0.17]} s={[0.05, 0.03, 0.02]} c="#ff9aa2" castShadow={false} />
              <Sphere p={[0.17, -0.06, 0.17]} s={[0.05, 0.03, 0.02]} c="#ff9aa2" castShadow={false} />
            </>
          )}
          {look.mask && (
            <mesh position={[0, 0.04, 0]} rotation-x={Math.PI / 2} material={toon('#24323b')}>
              <torusGeometry args={[0.245, 0.045, 6, 20]} />
            </mesh>
          )}
          <Eyes rig={rig} y={0.04} z={look.mask ? 0.24 : 0.205} gap={0.085} size={0.055} />
          {look.beard && <Sphere p={[0, -0.14, 0.13]} s={[0.17, 0.11, 0.12]} c={look.hair} />}
          {!['straw', 'captain', 'helmet', 'beanie', 'safari', 'sou'].includes(look.hat ?? '') && <Sphere p={[0, 0.08, -0.03]} s={[0.28, 0.22, 0.25]} c={look.hair} />}
          {look.hat === 'witch' && (
            <group position={[0, 0.2, -0.02]} rotation={[-0.15, 0, 0.12]}>
              <Cyl a={[0.42, 0.42, 0.025, 18]} c={look.hatColor ?? '#4a2d6b'} />
              <Cone p={[0, 0.3, -0.03]} r={[-0.25, 0, 0]} a={[0.22, 0.62, 12]} c={look.hatColor ?? '#4a2d6b'} />
              <Cyl p={[0, 0.04, 0]} a={[0.225, 0.23, 0.05, 14]} c="#c6f56b" />
            </group>
          )}
          {(look.hat === 'crown' || look.hat === 'tiara') && (
            <group position={[0, 0.22, -0.01]}>
              {look.hat === 'crown' && <Cyl a={[0.17, 0.16, 0.1, 10]} c="#ffd166" />}
              {[0, 1, 2, 3, 4].map((i) => {
                const a = (i / 5) * Math.PI * 2;
                return look.hat === 'crown' ? (
                  <Cone key={i} p={[Math.sin(a) * 0.15, 0.09, Math.cos(a) * 0.15]} a={[0.035, 0.09, 4]} c="#ffd166" />
                ) : null;
              })}
              {look.hat === 'tiara' && <Cone p={[0, 0.02, 0.15]} a={[0.05, 0.1, 4]} c="#ffd166" />}
              {look.hat === 'tiara' && (
                <mesh position={[0, -0.02, 0.06]} rotation-x={Math.PI / 2 - 0.4} material={toon('#ffd166')}>
                  <torusGeometry args={[0.16, 0.015, 6, 16, Math.PI]} />
                </mesh>
              )}
              <Sphere p={[0, look.hat === 'crown' ? 0.02 : 0.03, 0.17]} s={0.03} c="#ff5a7a" />
            </group>
          )}
          {look.hat === 'helmet' && (
            <group position={[0, 0.04, 0]}>
              <Sphere s={[0.3, 0.29, 0.29]} c="#c9d1d9" />
              <Cyl p={[0, 0.04, 0.2]} r={[Math.PI / 2, 0, 0]} a={[0.2, 0.2, 0.06, 12]} c="#aeb8c2" />
              <Cone p={[0, 0.36, -0.04]} r={[-0.5, 0, 0]} a={[0.06, 0.24, 6]} c={look.hatColor ?? '#e5484d'} />
            </group>
          )}
          {look.hat === 'jester' && (
            <group position={[0, 0.17, 0]}>
              <Sphere s={[0.29, 0.14, 0.27]} c="#e5484d" />
              <Cone p={[-0.2, 0.14, 0]} r={[0, 0, 1.0]} a={[0.09, 0.32, 8]} c="#e5484d" />
              <Cone p={[0.2, 0.14, 0]} r={[0, 0, -1.0]} a={[0.09, 0.32, 8]} c="#ffcf3f" />
              <Sphere p={[-0.36, 0.27, 0]} s={0.05} c="#ffcf3f" />
              <Sphere p={[0.36, 0.27, 0]} s={0.05} c="#e5484d" />
            </group>
          )}
          {look.hat === 'police' && (
            <group position={[0, 0.16, 0]} rotation={[-0.08, 0, 0]}>
              <Cyl a={[0.24, 0.26, 0.14, 14]} c="#1f2a44" />
              <Cyl p={[0, 0.08, 0.02]} a={[0.29, 0.28, 0.05, 14]} c="#1f2a44" />
              <Cyl p={[0, -0.05, 0.2]} r={[0.4, 0, 0]} a={[0.15, 0.15, 0.02, 12]} c="#24323b" />
              <Sphere p={[0, 0.03, 0.25]} s={0.035} c="#ffd166" />
            </group>
          )}
          {look.hat === 'beanie' && <Sphere p={[0, 0.1, -0.02]} s={[0.29, 0.22, 0.28]} c={look.hatColor ?? '#24323b'} />}
          {look.hat === 'safari' && (
            <group position={[0, 0.14, 0]}>
              <Sphere s={[0.29, 0.2, 0.28]} c={look.hatColor ?? '#d9c08a'} />
              <Cyl p={[0, -0.03, 0]} a={[0.4, 0.4, 0.025, 18]} c={look.hatColor ?? '#d9c08a'} />
            </group>
          )}
          {look.hat === 'sou' && (
            <group position={[0, 0.14, -0.02]} rotation={[-0.2, 0, 0]}>
              <Sphere s={[0.29, 0.2, 0.28]} c="#ffcf3f" />
              <Cyl p={[0, -0.06, -0.05]} r={[-0.3, 0, 0]} a={[0.36, 0.36, 0.025, 18]} c="#ffcf3f" />
            </group>
          )}
          {look.hat === 'top' && (
            <group position={[0, 0.2, 0]}>
              <Cyl a={[0.3, 0.3, 0.02, 16]} c={look.hatColor ?? '#24323b'} />
              <Cyl p={[0, 0.15, 0]} a={[0.17, 0.17, 0.3, 14]} c={look.hatColor ?? '#24323b'} />
              <Cyl p={[0, 0.04, 0]} a={[0.175, 0.175, 0.05, 14]} c="#b8344a" />
            </group>
          )}
          {look.hat === 'sunhat' && (
            <group position={[0, 0.19, 0]} rotation={[-0.1, 0, -0.08]}>
              <Cyl a={[0.46, 0.46, 0.02, 18]} c={look.hatColor ?? '#fff3d6'} />
              <Sphere p={[0, 0.05, 0]} s={[0.21, 0.12, 0.21]} c={look.hatColor ?? '#fff3d6'} />
              <Sphere p={[0.18, 0.06, 0.12]} s={0.06} c="#ff7a59" />
            </group>
          )}
          {look.hat === 'hennin' && <Cone p={[0, 0.38, -0.08]} r={[-0.45, 0, 0]} a={[0.15, 0.6, 12]} c={look.hatColor ?? '#5fb85a'} />}
          {look.hat === 'feather' && (
            <group position={[0, 0.2, 0]}>
              <Sphere s={[0.27, 0.1, 0.26]} c={look.hatColor ?? '#2f5d8a'} />
              <mesh position={[0.12, 0.14, -0.06]} rotation-z={-0.5} scale={[0.04, 0.16, 0.02]} material={toon('#ffd166')}>
                <sphereGeometry args={[1, 8, 6]} />
              </mesh>
            </group>
          )}
          {look.hat === 'bonnet' && (
            <group position={[0, 0.12, -0.04]}>
              <Sphere s={[0.31, 0.25, 0.27]} c={look.hatColor ?? '#ffd1e0'} />
              <Sphere p={[0, -0.22, 0.12]} s={[0.04, 0.04, 0.02]} c="#ff7a9a" />
            </group>
          )}
          {look.hat === 'flower' && <Sphere p={[0.18, 0.17, 0.08]} s={0.06} c={look.hatColor ?? '#ff7a9a'} />}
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

/** The old steamer trunk (Heavy Hearts Harbor): a heavy box with straps and a sleepy face. */
const luggage: ModelInfo = {
  height: 0.75,
  radius: 0.34,
  scale: 1,
  render: (rig) => (
    <group ref={rig.head}>
      <mesh position={[0, 0.25, 0]} material={toon('#9c5b34')} castShadow>
        <boxGeometry args={[0.62, 0.46, 0.4]} />
      </mesh>
      <mesh position={[0, 0.5, 0]} material={toon('#b8744a')} castShadow>
        <boxGeometry args={[0.64, 0.08, 0.42]} />
      </mesh>
      {[-0.19, 0.19].map((x) => (
        <mesh key={x} position={[x, 0.27, 0]} material={toon('#5a3a22')}>
          <boxGeometry args={[0.06, 0.54, 0.42]} />
        </mesh>
      ))}
      <mesh position={[0, 0.42, 0.21]} material={toon('#ffd166')}>
        <boxGeometry args={[0.09, 0.08, 0.02]} />
      </mesh>
      <mesh position={[0, 0.58, 0]} rotation={[Math.PI / 2, 0, 0]} material={toon('#5a3a22')}>
        <torusGeometry args={[0.07, 0.018, 6, 12, Math.PI]} />
      </mesh>
      <Eyes rig={rig} y={0.28} z={0.205} gap={0.08} size={0.045} />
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

const banana: ModelInfo = {
  height: 0.6,
  radius: 0.25,
  scale: 1,
  render: (rig) => (
    <group ref={rig.head}>
      {[-0.12, 0, 0.12].map((x, i) => (
        <Capsule key={i} p={[x, 0.24 + (i === 1 ? 0.04 : 0), 0]} r={[0, 0, (i - 1) * 0.35]} a={[0.065, 0.26]} c={i === 1 ? '#ffd447' : '#ffdf6b'} />
      ))}
      <Cyl p={[0, 0.48, 0]} a={[0.03, 0.04, 0.08, 6]} c="#7a5a2a" />
      <Eyes rig={rig} y={0.28} z={0.07} gap={0.045} size={0.035} />
    </group>
  ),
};

/** What villagers turn into when the witches win. Ribbit. */
export const FROG: ModelInfo = {
  height: 0.6,
  radius: 0.3,
  scale: 1,
  render: (rig) => (
    <group scale={1.1}>
      <Sphere p={[0, 0.2, 0]} s={[0.3, 0.2, 0.3]} c="#6cc24a" />
      <Sphere p={[0, 0.16, 0.12]} s={[0.22, 0.12, 0.2]} c="#c8ef9f" />
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <Sphere p={[sx * 0.24, 0.07, 0.15]} s={[0.1, 0.06, 0.12]} c="#58a83a" />
          <Sphere p={[sx * 0.28, 0.08, -0.12]} s={[0.12, 0.09, 0.16]} c="#58a83a" />
          <Sphere p={[sx * 0.12, 0.38, 0.12]} s={0.09} c="#6cc24a" />
        </group>
      ))}
      <group ref={rig.head}>
        <Eyes rig={rig} y={0.39} z={0.18} gap={0.12} size={0.06} />
      </group>
      <mesh position={[0, 0.17, 0.29]} rotation-x={Math.PI / 2} material={toon('#3f7a2a')}>
        <torusGeometry args={[0.1, 0.012, 4, 12, Math.PI]} />
      </mesh>
    </group>
  ),
};

const witch = (robe: string, hat: string, hold: PersonLook['hold'] = 'broom') =>
  person({ skin: '#cdebb0', shirt: robe, pants: robe, hair: '#4a2d6b', hat: 'witch', hatColor: hat, dress: robe, robe: true, hold, nose: '#a8d68a' });
const villager = (shirt: string, hair: string, opts: Partial<PersonLook> = {}) =>
  person({ skin: '#f5c9a6', shirt, pants: '#5b4a3a', hair, hat: 'none', ...opts });
const friend = (shirt: string, hair: string, opts: Partial<PersonLook> = {}, scale = 1) =>
  person({ skin: '#f0c5a0', shirt, pants: '#2f3b55', hair, hat: 'none', hold: 'lantern', ...opts }, scale);

/** Per-character looks within a kind (keyed by entity id). */
const VARIANTS: Record<string, ModelInfo> = {
  // Witchwood villagers
  ada: villager('#7fb7a6', '#c46a2e', { hat: 'bun', hold: 'lantern' }),
  bram: villager('#8a6a4a', '#4a3020', { beard: true, hat: 'cap', hatColor: '#5b6d42' }),
  cleo: villager('#d98a5a', '#2b2b2b', { dress: '#a65a3a', hat: 'flower' }),
  dov: villager('#5b7fa3', '#3b2a20', { hat: 'beanie', hatColor: '#9b6a3a' }),
  esme: person({ skin: '#f0c5a0', shirt: '#8a7ab8', pants: '#5b4a3a', hair: '#e8e8e8', hat: 'bun', dress: '#6b5a9a' }, 0.92),
  // witches
  hazel: witch('#5b3f7a', '#3d2a5c'),
  morwen: witch('#2f6b6b', '#1f4a4a'),
  nettle: witch('#7a3f5b', '#4a2338', 'lantern'),
  thistle: witch('#4a5c2f', '#2f3b1f'),
  bramble: witch('#6b4a2f', '#3b2a1a', 'lantern'),
  // Lantern Night friends
  lumi: friend('#ffb347', '#c46a2e', { hat: 'bun' }, 0.72),
  ollie: friend('#5fb85a', '#3b2a20', { hat: 'cap', hatColor: '#2f5d8a' }, 0.78),
  rowan: friend('#d96fa3', '#4a3020'),
  juniper: friend('#8fd3f4', '#a0522d', { hat: 'bun', dress: '#5b7fa3' }, 0.8),
  basil: friend('#6b8f4a', '#4a3020', { beard: true }),
  clover: friend('#c9a0dc', '#2b2b2b', { hat: 'flower', dress: '#8a6ab8' }),
  wynn: friend('#e0634d', '#3b2a20', { hat: 'sunhat', hatColor: '#ffe7a3' }),
  sage: friend('#7fb7a6', '#5b4a3a', { hat: 'beanie', hatColor: '#5b7fa3' }),
  ivy: friend('#5fb85a', '#c46a2e', { dress: '#3f8f3a' }),
  moss: friend('#6b5a4a', '#e8e8e8', { beard: true, hat: 'cap', hatColor: '#5b4a3a' }, 0.95),
  elm: friend('#8fa37a', '#e8e8e8', { beard: true, hat: 'top', hatColor: '#3d4f6b' }, 0.95),
  bo: friend('#a37a5b', '#d8d8d8', { beard: true, hat: 'beanie', hatColor: '#8a2a2a' }, 0.93),
  wisp: friend('#b8a0d8', '#f0f0f0', { hat: 'bun', dress: '#7a6a9a' }, 0.9),
};

const MODELS: Record<string, ModelInfo> = {
  luggage,
  villager: villager('#7fb7a6', '#4a3020'),
  witch: witch('#5b3f7a', '#3d2a5c'),
  friend: friend('#ffb347', '#4a3020'),
  // Castle Couples
  king: person({ skin: '#f0c5a0', shirt: '#b8344a', pants: '#3d2a5c', hair: '#8a5a2a', hat: 'crown', beard: true, cape: '#7a1f33', hold: 'scepter' }),
  queen: person({ skin: '#f5c9a6', shirt: '#7a4ab8', pants: '#5b3f7a', hair: '#c46a2e', hat: 'crown', dress: '#6b3fa0', cape: '#b8344a' }),
  prince: person({ skin: '#e8b48f', shirt: '#2f5d8a', pants: '#f4efe6', hair: '#3b2a20', hat: 'crown', cape: '#1f3a5c' }, 0.92),
  princess: person({ skin: '#f5c9a6', shirt: '#ff9ac1', pants: '#d96fa3', hair: '#ffd166', hat: 'tiara', dress: '#ff8ab8' }, 0.9),
  knight: person({ skin: '#e8b48f', shirt: '#aeb8c2', pants: '#7d8a96', hair: '#4a3020', hat: 'helmet', hatColor: '#e5484d', cape: '#2f5d8a' }),
  lady: person({ skin: '#f5c9a6', shirt: '#5fb85a', pants: '#3f8f3a', hair: '#7a4a2a', hat: 'hennin', hatColor: '#9ad46e', dress: '#4aa36b' }),
  duke: person({ skin: '#f0c5a0', shirt: '#24323b', pants: '#5b6d78', hair: '#4a3020', hat: 'top', hatColor: '#24323b' }),
  duchess: person({ skin: '#f5c9a6', shirt: '#ffb347', pants: '#e08a2a', hair: '#3b2a20', hat: 'sunhat', hatColor: '#fff3d6', dress: '#ff9f4a' }),
  baron: person({ skin: '#e8b48f', shirt: '#2f5d8a', pants: '#24323b', hair: '#8a5a2a', hat: 'feather', hatColor: '#2f5d8a', beard: true }),
  baroness: person({ skin: '#f5c9a6', shirt: '#d96fa3', pants: '#a65a8a', hair: '#e7c55a', hat: 'bonnet', hatColor: '#ffd1e0', dress: '#e88ab8' }),
  jester: person({ skin: '#f5c9a6', shirt: '#ffcf3f', pants: '#e5484d', hair: '#7a4a2a', hat: 'jester', stripes: '#e5484d' }, 0.9),
  // Family Rapids
  dad: person({ skin: '#c98d5e', shirt: '#c9b27a', pants: '#6b5a3a', hair: '#24201c', hat: 'safari', beard: true }),
  mum: person({ skin: '#c98d5e', shirt: '#ff7a59', pants: '#5b4a8a', hair: '#24201c', hat: 'sunhat', hatColor: '#ffe7a3', dress: '#e85a3a' }),
  son: person({ skin: '#b87a4f', shirt: '#3fa7c4', pants: '#5b6d42', hair: '#24201c', hat: 'cap', hatColor: '#ffb627' }, 0.72),
  girl: person({ skin: '#b87a4f', shirt: '#ffcf3f', pants: '#d96fa3', hair: '#24201c', hat: 'bun', dress: '#ff9ac1' }, 0.7),
  police: person({ skin: '#e8b48f', shirt: '#2f4f8f', pants: '#1f2a44', hair: '#3b2a20', hat: 'police', badge: true }),
  thief: person({ skin: '#f0c5a0', shirt: '#f4f1ea', pants: '#24323b', hair: '#24323b', hat: 'beanie', hatColor: '#24323b', stripes: '#24323b', mask: true }),
  grandma: person({ skin: '#c98d5e', shirt: '#9a6ab8', pants: '#5b4a3a', hair: '#e8e8e8', hat: 'bun', dress: '#7a4a9a' }, 0.92),
  monkey: beast({ body: '#8a5a3b', belly: '#e8c59a', ears: 'round', snout: 0.02, tail: 'thin', nose: '#4a2d1f' }, 0.75),
  banana,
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

export function modelFor(kind: string, id?: string, hat?: { hat: string; color?: string }): ModelInfo {
  const base = (id && VARIANTS[id]) || MODELS[kind] || FALLBACK;
  if (!hat?.hat || !base.look) return base;
  return person({ ...base.look, hat: hat.hat as Hat, hatColor: hat.color ?? base.look.hatColor }, base.scale);
}

/** Kinds whose arms are wings (flap instead of swing). */
export const WINGED = new Set(['crow', 'chicken', 'gull']);
/** Kinds without legs (hop as a whole). */
export const HOPPERS = new Set(['cabbage', 'corn', 'cheese', 'banana']);

