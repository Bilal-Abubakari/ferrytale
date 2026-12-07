import type { EntityDef } from '@ferrytale/engine';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { HATS } from '../../meta/cosmetics';
import { useProgress } from '../../state/progress';
import { useSession } from '../../state/session';
import { useSettings } from '../../state/settings';
import { getOrder } from '../director';
import { toon } from '../materials';
import { emit } from '../Particles';
import { addRipple, boatRuntime, runtime } from '../runtime';
import { FROG, HOPPERS, modelFor, WINGED, type Rig } from './models';

interface Props {
  entity: EntityDef & { emoji?: string };
  index: number;
  hinted: boolean;
}

const tmp = new THREE.Vector3();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.45);

export function Character({ entity, index, hinted }: Props) {
  const captain = useSession((st) => captainOf(st.level?.entities ?? []) === entity.id);
  const hatId = useProgress((p) => p.equipped.hat);
  const model = useMemo(() => {
    const hat = captain ? HATS.find((h) => h.id === hatId) : undefined;
    return modelFor(entity.kind, entity.id, hat?.hat ? { hat: hat.hat, color: hat.color } : undefined);
  }, [entity.kind, entity.id, captain, hatId]);
  const rig: Rig = {
    head: useRef(null),
    eyes: useRef(null),
    pupils: useRef(null),
    armL: useRef(null),
    armR: useRef(null),
    legs: useRef(null),
    tail: useRef(null),
  };
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const frogBody = useRef<THREE.Group>(null);
  const frogRig: Rig = {
    head: useRef(null),
    eyes: useRef(null),
    pupils: useRef(null),
    armL: useRef(null),
    armR: useRef(null),
    legs: useRef(null),
    tail: useRef(null),
  };
  const ring = useRef<THREE.Mesh>(null);
  const hintRing = useRef<THREE.Mesh>(null);
  const [hover, setHover] = useState(false);
  const reduced = useSettings((s) => s.reducedMotion);

  const sim = useMemo(
    () => ({
      pos: new THREE.Vector3(0, -50, 0),
      from: new THREE.Vector3(),
      hop: 1,
      hopDur: 0.4,
      hopH: 0.5,
      anchor: '',
      squash: 0,
      squashV: 0,
      yaw: 0,
      blinkAt: 1 + Math.random() * 3,
      phase: index * 1.37,
      scale: 1,
      dustT: 0,
      drag: null as null | { start: THREE.Vector2; pos: THREE.Vector3; active: boolean; pointer: number },
      lastMood: 'idle',
    }),
    [index],
  );

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    const o = getOrder(entity.id);
    const g = root.current;
    const b = body.current;
    if (!o || !g || !b) return;

    // ----- movement -----
    if (sim.pos.y < -40) {
      sim.pos.copy(o.target);
      sim.anchor = o.anchor;
    }
    if (sim.drag?.active) {
      sim.pos.lerp(sim.drag.pos, Math.min(1, dt * 18));
    } else if (o.anchor !== sim.anchor) {
      // anchor change → hop with an arc
      sim.from.copy(sim.pos);
      sim.anchor = o.anchor;
      sim.hop = 0;
      const dist = sim.from.distanceTo(o.target);
      sim.hopDur = reduced ? 0.15 : THREE.MathUtils.clamp(0.22 + dist * 0.06, 0.3, 0.55);
      sim.hopH = reduced ? 0 : 0.35 + dist * 0.06;
      sim.squashV = -5; // anticipation
      if (o.anchor === 'water') {
        emit('splash', o.target.clone().setY(0.1), 10, 0.8);
        addRipple(o.target.x, o.target.z, 1);
      }
    }
    if (!sim.drag?.active) {
      if (sim.hop < 1) {
        sim.hop = Math.min(1, sim.hop + dt / sim.hopDur);
        const k = sim.hop;
        const e = k * k * (3 - 2 * k);
        sim.pos.lerpVectors(sim.from, o.target, e);
        sim.pos.y += Math.sin(Math.PI * k) * sim.hopH;
        if (sim.hop >= 1) {
          sim.squashV = 6; // landing squash
          if (o.anchor.startsWith('bank')) emit('dust', sim.pos.clone().setY(sim.pos.y + 0.05), 4, 0.5);
        }
      } else {
        const k = o.follow ? Math.min(1, dt * (o.mood === 'chase' || o.mood === 'flee' ? 9 : 14)) : Math.min(1, dt * 6);
        tmp.copy(o.target);
        const moving = sim.pos.distanceTo(tmp) > 0.02;
        sim.pos.lerp(tmp, k);
        if (moving && (o.mood === 'chase' || o.mood === 'flee')) {
          sim.dustT += dt;
          if (sim.dustT > 0.07) {
            sim.dustT = 0;
            emit('dust', sim.pos.clone().setY(sim.pos.y + 0.1), 2, 0.6);
          }
        }
      }
    }
    g.position.copy(sim.pos);
    let head = runtime.heads.get(entity.id);
    if (!head) runtime.heads.set(entity.id, (head = new THREE.Vector3()));
    head.set(sim.pos.x, sim.pos.y + (model.height * model.scale * sim.scale + 0.15) * (1 - sim.squash * 0.02), sim.pos.z);

    // ----- facing -----
    const vel = tmp.copy(o.target).sub(sim.pos).setY(0);
    let wantYaw = 0;
    if (o.mood === 'chase' || o.mood === 'flee' || o.mood === 'swoop') wantYaw = Math.atan2(vel.x, vel.z) || sim.yaw;
    else if (o.lookAt && (o.mood === 'munch' || o.mood === 'bark' || o.mood === 'smug')) {
      const d = o.lookAt.clone().sub(sim.pos);
      wantYaw = Math.atan2(d.x, d.z);
    } else if (o.lookAt && (o.mood === 'sulk' || o.mood === 'cackle')) {
      const d = o.lookAt.clone().sub(sim.pos);
      wantYaw = Math.atan2(d.x, d.z);
    } else if (o.faceYaw !== null) wantYaw = o.faceYaw;
    let dy = wantYaw - sim.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    sim.yaw += dy * Math.min(1, dt * 8);
    g.rotation.y = sim.yaw;

    // ----- squash & stretch spring -----
    sim.squashV += (-sim.squash * 90 - sim.squashV * 9) * dt;
    sim.squash += sim.squashV * dt;
    const sq = THREE.MathUtils.clamp(sim.squash * 0.06, -0.25, 0.25);

    // ----- moods -----
    const m = o.mood;
    const p = sim.phase;
    let bodyY = 0;
    let tilt = 0;
    let wobble = 0;
    let armL = 0.15;
    let armR = -0.15;
    let targetScale = hover && m !== 'eaten' ? 1.07 : 1;
    let eyeOpen = 1;
    let legSwing = 0;
    let tailWag = Math.sin(t * 3 + p) * 0.3;
    const breathe = reduced ? 0 : Math.sin(t * 2.1 + p) * 0.025;

    switch (m) {
      case 'idle':
        armL = 0.15 + Math.sin(t * 1.3 + p) * 0.05;
        armR = -armL;
        break;
      case 'boarded':
        bodyY = Math.abs(Math.sin(t * 5 + p)) * 0.03;
        break;
      case 'riding':
        wobble = Math.sin(t * 2 + p) * 0.05;
        break;
      case 'rowing': {
        const st = boatRuntime(useSession.getState().crossing?.boatId ?? 'boat').stroke;
        armL = 1.1 + Math.sin(st) * 0.6;
        armR = -armL;
        tilt = Math.sin(st) * 0.12;
        break;
      }
      case 'cackle':
        bodyY = reduced ? 0 : Math.abs(Math.sin(t * 9 + p)) * 0.16;
        armL = 2.2 + Math.sin(t * 14 + p) * 0.4;
        armR = -1.6 - Math.sin(t * 11) * 0.5;
        tilt = -0.15;
        eyeOpen = 0.55;
        break;
      case 'sulk':
        armL = 0.9;
        armR = -0.9;
        tilt = 0.12;
        bodyY = Math.abs(Math.sin(t * 5 + p)) * 0.05;
        eyeOpen = 0.5;
        tailWag = 0;
        break;
      case 'shiver':
        wobble = Math.sin(t * 46 + p) * 0.03;
        armL = 0.7;
        armR = -0.7;
        eyeOpen = 1.2;
        break;
      case 'worried':
        wobble = Math.sin(t * 40) * 0.04;
        armL = 1.2;
        armR = -1.2;
        eyeOpen = 1.25;
        tailWag = 0;
        break;
      case 'cheer':
        bodyY = reduced ? 0 : Math.abs(Math.sin(t * 6 + p)) * 0.38;
        armL = 2.4 + Math.sin(t * 12 + p) * 0.3;
        armR = -armL;
        tailWag = Math.sin(t * 14) * 0.6;
        break;
      case 'chase':
      case 'flee':
        bodyY = Math.abs(Math.sin(t * 16 + p)) * 0.1;
        legSwing = Math.sin(t * 22 + p) * 0.7;
        armL = Math.sin(t * 22) * 0.9;
        armR = -armL;
        tilt = 0.2;
        eyeOpen = m === 'flee' ? 1.3 : 0.8;
        break;
      case 'munch':
        tilt = 0.25 + Math.abs(Math.sin(t * 14)) * 0.25;
        break;
      case 'smug':
        eyeOpen = 0.45;
        tilt = -0.08;
        wobble = Math.sin(t * 2) * 0.06;
        break;
      case 'eaten': {
        targetScale = 0.18;
        wobble = Math.sin(t * 30) * 0.08;
        break;
      }
      case 'bark':
        bodyY = Math.abs(Math.sin(t * 9 + p)) * 0.12;
        tilt = Math.sin(t * 9) * 0.1;
        break;
      case 'swoop':
        armL = Math.sin(t * 20) * 1.2;
        armR = -armL;
        break;
      case 'bob':
        bodyY = Math.sin(t * 2.4 + p) * 0.06;
        wobble = Math.sin(t * 1.7 + p) * 0.12;
        armL = 1.6;
        armR = -1.6;
        break;
      case 'scold':
        armR = -2.2 + Math.sin(t * 10) * 0.3;
        break;
      case 'frog':
        bodyY = reduced ? 0 : Math.max(0, Math.sin(t * 3.2 + p)) * 0.22;
        break;
    }
    if (m !== sim.lastMood) {
      if (m === 'eaten') emit('sparkle', sim.pos.clone().setY(sim.pos.y + 0.4), 8, 0.5);
      if (m === 'frog') emit('sparkle', sim.pos.clone().setY(sim.pos.y + 0.5), 24, 1);
      if (m === 'cheer') sim.squashV = -8;
      sim.lastMood = m;
    }
    sim.scale += (targetScale - sim.scale) * Math.min(1, dt * (m === 'eaten' ? 2.2 : 10));

    const s = model.scale * sim.scale;
    const isFrog = m === 'frog';
    b.visible = !isFrog;
    if (frogBody.current) {
      frogBody.current.visible = isFrog;
      frogBody.current.position.y = bodyY;
      frogBody.current.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6);
    }
    b.position.y = bodyY;
    b.rotation.x = tilt;
    b.rotation.z = wobble;
    b.scale.set(s * (1 + sq * 0.6 - breathe * 0.5), s * (1 - sq + breathe), s * (1 + sq * 0.6 - breathe * 0.5));

    // arms / wings / legs / tail
    const winged = WINGED.has(entity.kind);
    // positive arm values raise the arm outward on both sides
    if (rig.armL.current) rig.armL.current.rotation.z = winged ? -Math.abs(armL) * 0.6 : -Math.min(armL, 2.6);
    if (rig.armR.current) rig.armR.current.rotation.z = winged ? Math.abs(armR) * 0.6 : -Math.max(armR, -2.6);
    if (rig.legs.current) {
      const legs = rig.legs.current.children;
      legs.forEach((leg, k) => (leg.rotation.x = (k % 2 ? 1 : -1) * legSwing));
    }
    if (rig.tail.current) rig.tail.current.rotation.y = tailWag;
    if (HOPPERS.has(entity.kind) && m === 'idle') b.rotation.z = Math.sin(t * 1.5 + p) * 0.04;

    // head look + pupils
    if (rig.head.current) {
      let headYaw = 0;
      let pupil = 0;
      if (o.lookAt) {
        const d = o.lookAt.clone().sub(sim.pos);
        let rel = Math.atan2(d.x, d.z) - sim.yaw;
        rel = Math.atan2(Math.sin(rel), Math.cos(rel));
        headYaw = THREE.MathUtils.clamp(rel, -0.9, 0.9);
        pupil = THREE.MathUtils.clamp(rel * 0.5, -0.5, 0.5);
      }
      const h = rig.head.current;
      h.rotation.y += (headYaw * 0.8 - h.rotation.y) * Math.min(1, dt * 6);
      if (rig.pupils.current) rig.pupils.current.position.x += (pupil * 0.05 - rig.pupils.current.position.x) * Math.min(1, dt * 8);
    }
    // blink
    if (rig.eyes.current) {
      let lid = eyeOpen;
      if (t > sim.blinkAt) {
        lid = 0.1;
        if (t > sim.blinkAt + 0.12) sim.blinkAt = t + 2 + Math.random() * 4;
      }
      const e = rig.eyes.current;
      e.scale.y += (lid - e.scale.y) * Math.min(1, dt * 25);
      e.scale.x = e.scale.z = 1 + (eyeOpen - 1) * 0.5;
    }

    if (ring.current) ring.current.visible = m === 'bob';
    if (hintRing.current) {
      hintRing.current.visible = hinted;
      const k = 1 + Math.sin(t * 6) * 0.12;
      hintRing.current.scale.set(k, k, k);
    }
  });

  // ----- tap & drag -----
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    (e.target as Element | null)?.setPointerCapture?.(e.pointerId);
    sim.drag = { start: new THREE.Vector2(e.clientX, e.clientY), pos: sim.pos.clone(), active: false, pointer: e.pointerId };
  };
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const d = sim.drag;
    if (!d || d.pointer !== e.pointerId) return;
    if (!d.active && d.start.distanceTo(new THREE.Vector2(e.clientX, e.clientY)) > 12) {
      const s = useSession.getState();
      if (s.phase !== 'planning') return;
      d.active = true;
    }
    if (d.active) e.ray.intersectPlane(plane, d.pos);
  };
  const onUp = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const d = sim.drag;
    sim.drag = null;
    if (!d) return;
    const s = useSession.getState();
    if (!d.active) return s.toggle(entity.id);
    const st = s.history[s.history.length - 1]!;
    const here = s.level?.boats.filter((b) => st.boats[b.id]!.location === st.positions[entity.id]) ?? [];
    const near = here.find((b) => d.pos.distanceTo(boatRuntime(b.id).pos) < 1.5);
    const inCrew = s.crew.includes(entity.id);
    if (near && !inCrew) {
      if (near.id !== s.activeBoat && s.crew.length === 0) s.selectBoat(near.id);
      useSession.getState().board(entity.id);
    } else if (!near && inCrew) s.unboard(entity.id);
  };

  return (
    <group ref={root}>
      <group ref={body}>{model.render(rig)}</group>
      <group ref={frogBody} visible={false}>
        {FROG.render(frogRig)}
      </group>
      {/* generous invisible hit target for thumbs */}
      <mesh
        position={[0, 0.5, 0]}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHover(false);
          document.body.style.cursor = '';
        }}
        visible={false}
      >
        <cylinderGeometry args={[0.48, 0.48, 1.2, 8]} />
      </mesh>
      <mesh ref={ring} visible={false} position={[0, 0.3, 0]} rotation-x={Math.PI / 2} material={toon('#ff5a4f')}>
        <torusGeometry args={[0.34, 0.09, 8, 20]} />
      </mesh>
      <mesh ref={hintRing} visible={false} position={[0, 0.04, 0]} rotation-x={-Math.PI / 2} material={toon('#ffcf3f', { emissive: '#7a5a00', rim: 0 })}>
        <ringGeometry args={[0.42, 0.52, 28]} />
      </mesh>
    </group>
  );
}

/** The ferry's captain wears the equipped cosmetic hat: the first human who can row. */
export function captainOf(entities: EntityDef[]): string | undefined {
  return entities.find((e) => e.canRow && (e.tags.includes('human') || e.tags.includes('person') || e.tags.includes('royal')))?.id;
}
