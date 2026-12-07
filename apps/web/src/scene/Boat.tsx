import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { currentState, useSession } from '../state/session';
import { audio } from '../audio/audio';
import { dockPosition, seatOffset } from './layout';
import { toon } from './materials';
import { emit } from './Particles';
import { addRipple, runtime } from './runtime';

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** Rowboat: hull, rim, seats with indicators, oars that follow the stroke. */
export function Boat() {
  const level = useSession((s) => s.level)!;
  const crewCount = useSession((s) => s.crew.length);
  const boatDef = level.boats[0]!;
  const seats = boatDef.seats;
  const wide = seats >= 3 || boatDef.skin === 'wide' || boatDef.skin === 'market';
  const length = wide ? 1.75 : 1.45;
  const root = useRef<THREE.Group>(null);
  const oarL = useRef<THREE.Group>(null);
  const oarR = useRef<THREE.Group>(null);
  const seatMarks = useRef<THREE.Mesh[]>([]);
  const prev = useMemo(() => ({ pos: new THREE.Vector3(...dockPosition('left')), phase: 'planning', dip: 0, crew: 0, bubbleT: 0 }), []);

  const hull = useMemo(() => new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), []);
  const markMat = useMemo(
    () => ({ empty: toon('#fff8ea', { rim: 0 }), full: toon('#5fb85a', { emissive: '#1b4d1a', rim: 0 }) }),
    [],
  );

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const g = root.current;
    if (!g) return;
    const s = useSession.getState();
    if (!s.level || s.history.length === 0) return;
    const now = performance.now();
    const t = clock.elapsedTime;
    const state = currentState(s);
    const boatLoc = state.boats[boatDef.id]!.location;
    const target = new THREE.Vector3(...dockPosition(boatLoc));
    let sink = 0;
    let rowing = false;
    const c = s.crossing;

    if (c && (s.phase === 'crossing' || (c.sinks && s.phase === 'failed'))) {
      const p = Math.min(1, (now - c.startedAt) / c.duration);
      const a = new THREE.Vector3(...dockPosition(c.from));
      const b = new THREE.Vector3(...dockPosition(c.to));
      if (c.sinks) {
        const k = ease(Math.min(1, p / 0.55)) * 0.5;
        target.copy(a).lerp(b, k);
        const sinkT = Math.min(1, Math.max(0, (now - c.startedAt - c.duration * 0.55) / 1100));
        sink = sinkT;
        rowing = sinkT === 0;
      } else {
        target.copy(a).lerp(b, ease(p));
        rowing = p < 1;
      }
      g.position.x = target.x;
      g.position.z = target.z;
    } else {
      // gentle return after undo / restart
      g.position.x += (target.x - g.position.x) * Math.min(1, dt * 5);
      g.position.z += (target.z - g.position.z) * Math.min(1, dt * 5);
    }

    // departure / arrival splashes
    if (s.phase !== prev.phase) {
      if (s.phase === 'crossing') {
        emit('splash', [g.position.x, 0.1, g.position.z], 14, 1.2);
        addRipple(g.position.x, g.position.z, 1);
      }
      if (s.phase === 'won') {
        emit('confetti', [0, 1.2, -4.4], 70, 1.6);
        window.setTimeout(() => emit('confetti', [-1.5, 1.2, -4.8], 40, 1.4), 350);
        window.setTimeout(() => emit('confetti', [1.5, 1.2, -4.8], 40, 1.4), 650);
      }
      if (s.phase === 'arriving') {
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

    // stroke phase shared with rowers
    const stroke = rowing && c ? ((now - c.startedAt) / 520) * Math.PI * 2 : 0;
    runtime.stroke = stroke;
    runtime.rowing = rowing;

    const bob = Math.sin(t * 1.6) * 0.03 - Math.sin(prev.dip * Math.PI) * 0.08;
    g.position.y = 0.02 + bob - sink * 1.0;
    g.rotation.z = Math.sin(t * 1.2) * 0.03 + sink * 0.45;
    g.rotation.x = Math.sin(t * 0.9) * 0.02 + (rowing ? Math.sin(stroke) * 0.02 : 0);

    if (sink > 0 && sink < 1) {
      prev.bubbleT += dt;
      if (prev.bubbleT > 0.08) {
        prev.bubbleT = 0;
        emit('bubble', [g.position.x + (Math.random() - 0.5), 0.05, g.position.z + (Math.random() - 0.5) * 0.5], 2, 0.5);
        if (Math.random() < 0.2) addRipple(g.position.x, g.position.z, 0.6);
      }
    }

    // oars
    const swing = rowing ? Math.sin(stroke) : 0;
    const lift = rowing ? Math.cos(stroke) : -0.4;
    if (oarL.current && oarR.current) {
      const dip = 0.35 + lift * 0.18;
      oarL.current.rotation.set(dip, swing * 0.6, 0);
      oarR.current.rotation.set(-dip, Math.PI - swing * 0.6, 0);
      if (rowing && Math.abs(Math.sin(stroke)) > 0.98 && Math.cos(stroke) > 0) {
        addRipple(g.position.x - length * 0.1, g.position.z + 0.9, 0.4);
        addRipple(g.position.x - length * 0.1, g.position.z - 0.9, 0.4);
      }
    }

    // shared transform + velocity for water, characters
    const vel = new THREE.Vector2(g.position.x - prev.pos.x, g.position.z - prev.pos.z).divideScalar(Math.max(dt, 1e-3));
    runtime.boatVel.lerp(vel, 0.25);
    runtime.boatPos.copy(g.position);
    runtime.boatSink = sink;
    g.updateMatrixWorld();
    runtime.boatMatrix.copy(g.matrixWorld);
    prev.pos.copy(g.position);
    if (Math.random() < dt * 0.4) audio.play('lap');

    seatMarks.current.forEach((m, i) => {
      if (m) m.material = i < useSession.getState().crew.length || (s.phase === 'crossing' && c && i < c.crew.length) ? markMat.full : markMat.empty;
    });
  });

  return (
    <group ref={root} position={dockPosition('left')}>
      <mesh geometry={hull} scale={[length, 0.4, 0.62]} position={[0, 0.36, 0]} castShadow receiveShadow material={toon('#b8744a')} />
      <mesh geometry={hull} scale={[length * 0.93, 0.27, 0.55]} position={[0, 0.37, 0]}>
        <meshStandardMaterial side={THREE.BackSide} color="#7d4a2b" roughness={0.8} />
      </mesh>
      {/* floorboards keep the river out of view inside the hull */}
      <mesh position={[0, 0.13, 0]} rotation-x={-Math.PI / 2} scale={[length * 0.78, 0.4, 1]} material={toon('#9c6340', { rim: 0 })}>
        <circleGeometry args={[1, 24]} />
      </mesh>
      <mesh position={[0, 0.36, 0]} rotation-x={Math.PI / 2} scale={[length, 0.62, 1]} castShadow material={toon('#e9dcc4')}>
        <torusGeometry args={[1, 0.055, 8, 40]} />
      </mesh>
      {/* stripe */}
      <mesh position={[0, 0.25, 0]} rotation-x={Math.PI / 2} scale={[length * 0.985, 0.6, 1]} material={toon('#e0634d')}>
        <torusGeometry args={[1, 0.035, 6, 40]} />
      </mesh>
      {Array.from({ length: seats }, (_, i) => (
        <group key={i} position={[seatOffset(i, seats), 0.27, 0]}>
          <mesh castShadow receiveShadow material={toon('#d9a577')}>
            <boxGeometry args={[0.26, 0.05, 1.02]} />
          </mesh>
          <mesh
            ref={(el) => void (el && (seatMarks.current[i] = el))}
            position={[0, 0.035, 0.36]}
            rotation-x={-Math.PI / 2}
            material={markMat.empty}
          >
            <circleGeometry args={[0.065, 16]} />
          </mesh>
        </group>
      ))}
      <group ref={oarL} position={[0.05, 0.4, 0.58]}>
        <mesh position={[0, 0, 0.42]} rotation-x={Math.PI / 2} material={toon('#c99a6a')} castShadow>
          <cylinderGeometry args={[0.025, 0.025, 0.9, 6]} />
        </mesh>
        <mesh position={[0, 0, 0.86]} scale={[0.11, 0.02, 0.22]} material={toon('#e0634d')} castShadow>
          <sphereGeometry args={[1, 10, 6]} />
        </mesh>
      </group>
      <group ref={oarR} position={[0.05, 0.4, -0.58]} rotation-y={Math.PI}>
        <mesh position={[0, 0, 0.42]} rotation-x={Math.PI / 2} material={toon('#c99a6a')} castShadow>
          <cylinderGeometry args={[0.025, 0.025, 0.9, 6]} />
        </mesh>
        <mesh position={[0, 0, 0.86]} scale={[0.11, 0.02, 0.22]} material={toon('#e0634d')} castShadow>
          <sphereGeometry args={[1, 10, 6]} />
        </mesh>
      </group>
      {/* pennant */}
      <group position={[-length * 0.92, 0.36, 0]}>
        <mesh position={[0, 0.35, 0]} material={toon('#8a5a3b')}>
          <cylinderGeometry args={[0.015, 0.015, 0.7, 5]} />
        </mesh>
        <mesh position={[-0.13, 0.6, 0]} rotation-y={Math.PI / 2} material={toon('#ffcf3f')}>
          <coneGeometry args={[0.08, 0.26, 3]} />
        </mesh>
      </group>
    </group>
  );
}
