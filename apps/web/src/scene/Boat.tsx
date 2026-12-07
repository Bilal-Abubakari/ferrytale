import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { BOATS, FLAGS } from '../meta/cosmetics';
import { useProgress } from '../state/progress';
import { audio } from '../audio/audio';
import { currentDocks, currentState, useSession } from '../state/session';
import { BOAT_Y, dockFor, pathCurve, river, seatOffset } from './layout';
import { toon } from './materials';
import { emit } from './Particles';
import { addRipple, boatRuntime, runtime } from './runtime';

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

interface Skin {
  hull: string;
  inner: string;
  floor: string;
  rim: string;
  stripe: string;
  seat: string;
  blade: string;
  flag: string;
  /** Second flag colour (cosmetic flags). */
  flag2?: string;
  kind: 'row' | 'raft' | 'motor';
  lantern?: boolean;
  crown?: boolean;
  ring?: boolean;
}

const BASE: Skin = { hull: '#b8744a', inner: '#7d4a2b', floor: '#9c6340', rim: '#e9dcc4', stripe: '#e0634d', seat: '#d9a577', blade: '#e0634d', flag: '#ffcf3f', kind: 'row' };
const SKINS: Record<string, Partial<Skin>> = {
  wide: {},
  market: { stripe: '#5fb85a', flag: '#ff7a59' },
  regatta: { hull: '#f4f1ea', inner: '#2f5d8a', floor: '#c98d5e', stripe: '#2f5d8a', blade: '#2f5d8a', flag: '#e5484d' },
  witch: { hull: '#5b3f7a', inner: '#33224a', floor: '#4a3266', rim: '#c6f56b', stripe: '#c6f56b', seat: '#7a5a9e', blade: '#c6f56b', flag: '#c6f56b', lantern: true },
  royal: { hull: '#2f4f8f', inner: '#1d2f57', floor: '#8a5a3b', rim: '#ffd166', stripe: '#ffd166', seat: '#b8344a', blade: '#ffd166', flag: '#b8344a', crown: true },
  raft: { kind: 'raft', hull: '#a87445', seat: '#c99a6a', flag: '#ffb627' },
  lantern: { hull: '#3d4f6b', inner: '#263247', floor: '#5a4632', rim: '#ffe7a3', stripe: '#ffd166', blade: '#ffd166', flag: '#ffd166', lantern: true },
  storm: { hull: '#f2a33a', inner: '#7d4a2b', stripe: '#24323b', rim: '#ffffff', blade: '#24323b', flag: '#5ec8f2', ring: true },
  motor: { kind: 'motor', hull: '#e8505b', inner: '#7d2a30', stripe: '#ffffff', rim: '#ffffff', flag: '#5ec8f2', ring: true },
};

/** A boat: hull (or raft), seats with indicators, oars or a motor, skin accessories. */
export function Boat({ boatId }: { boatId: string }) {
  const level = useSession((s) => s.level)!;
  const crewCount = useSession((s) => (s.activeBoat === boatId ? s.crew.length : 0));
  const active = useSession((s) => s.activeBoat === boatId);
  const boatDef = level.boats.find((b) => b.id === boatId)!;
  const paintId = useProgress((p) => p.equipped.boat);
  const flagId = useProgress((p) => p.equipped.flag);
  const paint = BOATS.find((b) => b.id === paintId);
  const flag = FLAGS.find((f) => f.id === flagId);
  const skin: Skin = {
    ...BASE,
    ...(SKINS[boatDef.skin ?? ''] ?? {}),
    ...(paint?.hull ? { hull: paint.hull, inner: paint.inner, rim: paint.trim, stripe: paint.trim } : {}),
    ...(flag && flag.id !== 'none' ? { flag: flag.colors[0], flag2: flag.colors[1] } : {}),
  };
  const seats = boatDef.seats;
  const multi = level.boats.length > 1;
  const wide = seats >= 3 || ['wide', 'market', 'royal', 'witch'].includes(boatDef.skin ?? '');
  const length = wide ? 1.75 : skin.kind === 'raft' ? 1.35 : 1.45;
  const slot = Math.max(0, river.boatIds.indexOf(boatId));
  const rt = boatRuntime(boatId);
  const root = useRef<THREE.Group>(null);
  const oarL = useRef<THREE.Group>(null);
  const oarR = useRef<THREE.Group>(null);
  const select = useRef<THREE.Mesh>(null);
  const lanternLight = useRef<THREE.PointLight>(null);
  const seatMarks = useRef<THREE.Mesh[]>([]);
  const prev = useMemo(() => ({ pos: new THREE.Vector3(), placed: false, phase: 'planning', dip: 0, crew: 0, bubbleT: 0, puffT: 0, curveKey: '', curve: null as THREE.CatmullRomCurve3 | null }), []);

  const hull = useMemo(() => new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), []);
  const markMat = useMemo(() => ({ empty: toon('#fff8ea', { rim: 0 }), full: toon('#5fb85a', { emissive: '#1b4d1a', rim: 0 }) }), []);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const g = root.current;
    if (!g) return;
    const s = useSession.getState();
    if (!s.level || s.history.length === 0) return;
    const now = performance.now();
    const t = clock.elapsedTime;
    const state = currentState(s);
    const loc = state.boats[boatId]!.location;
    const dock = dockFor(loc, currentDocks(s)[boatId] ?? null, boatId);
    let sink = 0;
    let rowing = false;
    const c = s.crossing?.boatId === boatId ? s.crossing : null;
    let yaw = dock.yaw;

    if (!prev.placed) {
      g.position.set(dock.x, BOAT_Y, dock.z);
      rt.yaw = dock.yaw;
      prev.pos.copy(g.position);
      prev.placed = true;
    }

    if (c && (s.phase === 'crossing' || (c.sinks && s.phase === 'failed'))) {
      const key = `${c.startedAt}`;
      if (prev.curveKey !== key) {
        prev.curve = pathCurve(c.path);
        prev.curveKey = key;
      }
      const p = Math.min(1, (now - c.startedAt) / c.duration);
      let u = ease(p);
      if (c.sinks) {
        u = ease(Math.min(1, p / 0.55)) * 0.5;
        sink = Math.min(1, Math.max(0, (now - c.startedAt - c.duration * 0.55) / 1100));
        rowing = sink === 0;
      } else rowing = p < 1;
      const at = prev.curve!.getPointAt(Math.min(1, u));
      g.position.x = at.x;
      g.position.z = at.z;
      const tan = prev.curve!.getTangentAt(Math.min(0.999, Math.max(0.001, u)));
      let ty = Math.atan2(tan.x, tan.z);
      if (ty > Math.PI / 2) ty -= Math.PI;
      if (ty < -Math.PI / 2) ty += Math.PI;
      yaw = p >= 1 ? dock.yaw : ty;
    } else {
      // gentle return after undo / restart / arrival
      g.position.x += (dock.x - g.position.x) * Math.min(1, dt * 5);
      g.position.z += (dock.z - g.position.z) * Math.min(1, dt * 5);
    }
    let dy = yaw - rt.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    rt.yaw += dy * Math.min(1, dt * 6);
    g.rotation.y = rt.yaw;

    // departure / arrival splashes, victory confetti
    if (s.phase !== prev.phase) {
      if (s.phase === 'crossing' && c) {
        emit('splash', [g.position.x, 0.1, g.position.z], 14, 1.2);
        addRipple(g.position.x, g.position.z, 1);
      }
      if (s.phase === 'won' && slot === 0) {
        const z = -(river.half + 1.4);
        emit('confetti', [0, 1.2, z], 70, 1.6);
        window.setTimeout(() => emit('confetti', [-1.5, 1.2, z - 0.4], 40, 1.4), 350);
        window.setTimeout(() => emit('confetti', [1.5, 1.2, z - 0.4], 40, 1.4), 650);
      }
      if (s.phase === 'arriving' && s.crossing?.boatId === boatId) {
        emit('splash', [g.position.x, 0.1, g.position.z], 10, 1);
        addRipple(g.position.x, g.position.z, 0.8);
      }
      prev.phase = s.phase;
    }
    if (crewCount !== prev.crew) {
      if (crewCount > prev.crew) prev.dip = 1;
      prev.crew = crewCount;
    }
    prev.dip = Math.max(0, prev.dip - dt * 2.5);

    const stroke = rowing && c ? ((now - c.startedAt) / 520) * Math.PI * 2 : 0;
    rt.stroke = stroke;
    rt.rowing = rowing;

    const bob = Math.sin(t * 1.6 + slot) * 0.03 - Math.sin(prev.dip * Math.PI) * 0.08;
    g.position.y = BOAT_Y + bob - sink * 1.0;
    g.rotation.z = Math.sin(t * 1.2 + slot) * 0.03 + sink * 0.45;
    g.rotation.x = Math.sin(t * 0.9 + slot) * 0.02 + (rowing ? Math.sin(stroke) * 0.02 : 0);

    if (sink > 0 && sink < 1) {
      prev.bubbleT += dt;
      if (prev.bubbleT > 0.08) {
        prev.bubbleT = 0;
        emit('bubble', [g.position.x + (Math.random() - 0.5), 0.05, g.position.z + (Math.random() - 0.5) * 0.5], 2, 0.5);
        if (Math.random() < 0.2) addRipple(g.position.x, g.position.z, 0.6);
      }
    }

    // oars, or motor puffs
    const swing = rowing ? Math.sin(stroke) : 0;
    const lift = rowing ? Math.cos(stroke) : -0.4;
    if (oarL.current && oarR.current) {
      const dip = 0.35 + lift * 0.18;
      oarL.current.rotation.set(dip, swing * 0.6, 0);
      oarR.current.rotation.set(-dip, Math.PI - swing * 0.6, 0);
      if (rowing && Math.abs(Math.sin(stroke)) > 0.98 && Math.cos(stroke) > 0) {
        const side = new THREE.Vector3(0, 0, 0.9).applyAxisAngle(new THREE.Vector3(0, 1, 0), rt.yaw);
        addRipple(g.position.x + side.x, g.position.z + side.z, 0.4);
        addRipple(g.position.x - side.x, g.position.z - side.z, 0.4);
      }
    }
    if (skin.kind === 'motor' && rowing) {
      prev.puffT += dt;
      if (prev.puffT > 0.12) {
        prev.puffT = 0;
        const back = new THREE.Vector3(-length * 0.95, 0.5, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), rt.yaw).add(g.position);
        emit('dust', back, 1, 0.3);
        emit('bubble', back.clone().setY(0.05), 1, 0.3);
      }
    }

    // shared transform + velocity for water and characters
    const vel = new THREE.Vector2(g.position.x - prev.pos.x, g.position.z - prev.pos.z).divideScalar(Math.max(dt, 1e-3));
    rt.vel.lerp(vel, 0.25);
    rt.pos.copy(g.position);
    rt.sink = sink;
    g.updateMatrixWorld();
    rt.matrix.copy(g.matrixWorld);
    const wake = runtime.wakes[slot];
    if (wake) {
      wake.pos.copy(rt.pos);
      wake.vel.copy(rt.vel);
    }
    const focus = s.crossing && s.phase === 'crossing' ? s.crossing.boatId === boatId : s.activeBoat === boatId;
    if (focus) runtime.boatPos.copy(g.position);
    prev.pos.copy(g.position);
    if (slot === 0 && Math.random() < dt * 0.4) audio.play('lap');

    const filled = s.activeBoat === boatId ? s.crew.length : c && s.phase === 'crossing' ? c.crew.length : 0;
    seatMarks.current.forEach((m, i) => {
      if (m) m.material = i < filled ? markMat.full : markMat.empty;
    });
    if (select.current) {
      select.current.visible = multi && s.activeBoat === boatId && s.phase === 'planning';
      const k = 1 + Math.sin(t * 4) * 0.04;
      select.current.scale.set(length * 1.2 * k, 0.95 * k, 1);
    }
    if (lanternLight.current) lanternLight.current.intensity = 2.2 + Math.sin(t * 7) * 0.25 + Math.sin(t * 13) * 0.15;
  });

  const onTap = (e: ThreeEvent<PointerEvent>) => {
    if (!multi) return;
    e.stopPropagation();
    useSession.getState().selectBoat(boatId);
  };

  const m = (c: string, o?: Parameters<typeof toon>[1]) => toon(c, o);
  return (
    <group>
      <group ref={root} onPointerUp={onTap}>
        {skin.kind === 'raft' ? (
          <group position={[0, 0.12, 0]}>
            {[-0.42, -0.14, 0.14, 0.42].map((z, i) => (
              <mesh key={z} position={[0, 0, z]} rotation-z={Math.PI / 2} castShadow receiveShadow material={m(i % 2 ? '#a87445' : '#b98352')}>
                <cylinderGeometry args={[0.14, 0.14, length * 1.9, 10]} />
              </mesh>
            ))}
            {[-length * 0.7, length * 0.7].map((x) => (
              <mesh key={x} position={[x, 0.11, 0]} material={m('#7a5230')}>
                <boxGeometry args={[0.08, 0.05, 1.05]} />
              </mesh>
            ))}
          </group>
        ) : (
          <>
            <mesh geometry={hull} scale={[length, 0.4, 0.62]} position={[0, 0.36, 0]} castShadow receiveShadow material={m(skin.hull)} />
            <mesh geometry={hull} scale={[length * 0.93, 0.27, 0.55]} position={[0, 0.37, 0]}>
              <meshStandardMaterial side={THREE.BackSide} color={skin.inner} roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.13, 0]} rotation-x={-Math.PI / 2} scale={[length * 0.78, 0.4, 1]} material={m(skin.floor, { rim: 0 })}>
              <circleGeometry args={[1, 24]} />
            </mesh>
            <mesh position={[0, 0.36, 0]} rotation-x={Math.PI / 2} scale={[length, 0.62, 1]} castShadow material={m(skin.rim)}>
              <torusGeometry args={[1, 0.055, 8, 40]} />
            </mesh>
            <mesh position={[0, 0.25, 0]} rotation-x={Math.PI / 2} scale={[length * 0.985, 0.6, 1]} material={m(skin.stripe)}>
              <torusGeometry args={[1, 0.035, 6, 40]} />
            </mesh>
          </>
        )}
        {Array.from({ length: seats }, (_, i) => (
          <group key={i} position={[seatOffset(i, seats), skin.kind === 'raft' ? 0.3 : 0.27, 0]}>
            <mesh castShadow receiveShadow material={m(skin.seat)}>
              <boxGeometry args={[0.26, 0.05, skin.kind === 'raft' ? 0.7 : 1.02]} />
            </mesh>
            <mesh ref={(el) => void (el && (seatMarks.current[i] = el))} position={[0, 0.035, 0.28]} rotation-x={-Math.PI / 2} material={markMat.empty}>
              <circleGeometry args={[0.065, 16]} />
            </mesh>
          </group>
        ))}
        {skin.kind !== 'motor' && (
          <>
            <group ref={oarL} position={[0.05, 0.4, skin.kind === 'raft' ? 0.55 : 0.58]}>
              <mesh position={[0, 0, 0.42]} rotation-x={Math.PI / 2} material={m('#c99a6a')} castShadow>
                <cylinderGeometry args={[0.025, 0.025, 0.9, 6]} />
              </mesh>
              <mesh position={[0, 0, 0.86]} scale={[0.11, 0.02, 0.22]} material={m(skin.blade)} castShadow>
                <sphereGeometry args={[1, 10, 6]} />
              </mesh>
            </group>
            <group ref={oarR} position={[0.05, 0.4, skin.kind === 'raft' ? -0.55 : -0.58]} rotation-y={Math.PI}>
              <mesh position={[0, 0, 0.42]} rotation-x={Math.PI / 2} material={m('#c99a6a')} castShadow>
                <cylinderGeometry args={[0.025, 0.025, 0.9, 6]} />
              </mesh>
              <mesh position={[0, 0, 0.86]} scale={[0.11, 0.02, 0.22]} material={m(skin.blade)} castShadow>
                <sphereGeometry args={[1, 10, 6]} />
              </mesh>
            </group>
          </>
        )}
        {skin.kind === 'motor' && (
          <group position={[-length * 0.98, 0.42, 0]}>
            <mesh castShadow material={m('#24323b')}>
              <boxGeometry args={[0.22, 0.26, 0.26]} />
            </mesh>
            <mesh position={[-0.04, -0.3, 0]} material={m('#5b6d78')}>
              <cylinderGeometry args={[0.035, 0.035, 0.45, 6]} />
            </mesh>
            <mesh position={[0, 0.16, 0]} material={m('#e8505b')}>
              <boxGeometry args={[0.16, 0.05, 0.18]} />
            </mesh>
          </group>
        )}
        {/* pennant */}
        <group position={[-length * 0.92, 0.36, 0.18]}>
          <mesh position={[0, 0.35, 0]} material={m('#8a5a3b')}>
            <cylinderGeometry args={[0.015, 0.015, 0.7, 5]} />
          </mesh>
          <mesh position={[-0.13, 0.6, 0]} rotation-y={Math.PI / 2} material={m(skin.flag)}>
            <coneGeometry args={[0.08, 0.26, 3]} />
          </mesh>
          {skin.flag2 && (
            <mesh position={[-0.17, 0.6, 0.002]} rotation-y={Math.PI / 2} scale={[1, 0.45, 1.05]} material={m(skin.flag2)}>
              <coneGeometry args={[0.08, 0.26, 3]} />
            </mesh>
          )}
          {skin.crown && (
            <mesh position={[0, 0.74, 0]} material={m('#ffd166', { emissive: '#5a4300' })}>
              <cylinderGeometry args={[0.06, 0.05, 0.06, 5]} />
            </mesh>
          )}
        </group>
        {skin.lantern && (
          <group position={[length * 0.9, 0.36, 0]}>
            <mesh position={[0, 0.4, 0]} material={m('#3b2a20')}>
              <cylinderGeometry args={[0.015, 0.015, 0.8, 5]} />
            </mesh>
            <mesh position={[0.08, 0.72, 0]} material={m('#ffe7a3', { emissive: '#ffb627', rim: 0 })}>
              <sphereGeometry args={[0.08, 10, 8]} />
            </mesh>
            <pointLight ref={lanternLight} position={[0.08, 0.72, 0]} color="#ffc46b" distance={3.5} intensity={2.2} decay={1.6} />
          </group>
        )}
        {skin.ring && (
          <mesh position={[0, 0.42, 0.6]} rotation-x={0.2} material={m('#ff5a4f')}>
            <torusGeometry args={[0.13, 0.04, 6, 14]} />
          </mesh>
        )}
        {/* generous hit area for picking a boat */}
        {multi && (
          <mesh position={[0, 0.3, 0]} visible={false}>
            <boxGeometry args={[length * 2, 0.6, 1.4]} />
          </mesh>
        )}
      </group>
      {multi && (
        <SelectRing refObj={select} boatId={boatId} />
      )}
    </group>
  );
}

/** A soft pulsing ring on the water under the boat being loaded. */
function SelectRing({ refObj, boatId }: { refObj: React.RefObject<THREE.Mesh | null>; boatId: string }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const rt = boatRuntime(boatId);
    if (group.current) {
      group.current.position.set(rt.pos.x, 0.06, rt.pos.z);
      group.current.rotation.y = rt.yaw;
    }
  });
  return (
    <group ref={group}>
      <mesh ref={refObj} rotation-x={-Math.PI / 2} visible={false} material={toon('#ffcf3f', { emissive: '#7a5a00', rim: 0 })}>
        <ringGeometry args={[0.92, 1.0, 40]} />
      </mesh>
    </group>
  );
}
