/**
 * Decides, every frame, where each character should be, what mood they are in
 * and what they are looking at. Characters just follow these orders.
 */
import type { Failure } from '@ferrytale/engine';
import * as THREE from 'three';
import { currentState, useSession, type Level } from '../state/session';
import { seatOffset, slotPosition } from './layout';
import { boatRuntime, runtime } from './runtime';

export type Mood =
  | 'idle'
  | 'boarded'
  | 'rowing'
  | 'riding'
  | 'worried'
  | 'cheer'
  | 'chase'
  | 'flee'
  | 'munch'
  | 'eaten'
  | 'bark'
  | 'swoop'
  | 'scold'
  | 'bob'
  | 'smug'
  | 'frog'
  | 'cackle'
  | 'sulk'
  | 'shiver';

export interface Order {
  /** Changes when the character must hop (bank ↔ boat). */
  anchor: string;
  target: THREE.Vector3;
  mood: Mood;
  lookAt: THREE.Vector3 | null;
  /** Follow the target tightly (riding, chasing) instead of hopping. */
  follow: boolean;
  /** Facing override (riders face along their boat). */
  faceYaw: number | null;
}

const orders = new Map<string, Order>();
export const getOrder = (id: string) => orders.get(id);

function roles(level: Level, f: Failure): { aggressors: Set<string>; victims: Set<string> } {
  const c = f.constraintIndex !== undefined ? level.constraints[f.constraintIndex] : undefined;
  const pick = (ids: string[] | undefined, kinds?: string[], tags?: string[]) =>
    new Set(
      f.involved.filter((id) => {
        const e = level.entities.find((x) => x.id === id)!;
        return (ids?.includes(id) ?? false) || (kinds?.includes(e.kind) ?? false) || (tags?.some((t) => e.tags.includes(t)) ?? false);
      }),
    );
  if (c?.type === 'unattendedPair') return { aggressors: pick(c.a.ids, c.a.kinds, c.a.tags), victims: pick(c.b.ids, c.b.kinds, c.b.tags) };
  if (c?.type === 'guardianRequired') return { aggressors: pick(c.subject.ids, c.subject.kinds, c.subject.tags), victims: pick(c.others.ids, c.others.kinds, c.others.tags) };
  if (c?.type === 'outnumber') return { aggressors: pick(c.aggressors.ids, c.aggressors.kinds, c.aggressors.tags), victims: pick(c.victims.ids, c.victims.kinds, c.victims.tags) };
  return { aggressors: new Set(), victims: new Set(f.involved) };
}

/** The pairs a victim should nervously glance at ("the goat eyes the wolf"). */
function threatsOf(level: Level): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const c of level.constraints) {
    if (c.type !== 'unattendedPair') continue;
    for (const b of c.b.ids ?? []) m.set(b, [...(m.get(b) ?? []), ...(c.a.ids ?? [])]);
  }
  return m;
}
let threatCache: { level: Level | null; map: Map<string, string[]> } = { level: null, map: new Map() };

export function direct(time: number, worried: Set<string>): void {
  const s = useSession.getState();
  const level = s.level;
  if (!level || s.history.length === 0) return;
  if (threatCache.level !== level) threatCache = { level, map: threatsOf(level) };
  const state = currentState(s);
  const n = level.entities.length;
  const c = s.crossing;
  const ridingBoat = s.phase === 'crossing' && c ? c.boatId : s.activeBoat;
  const seats = (level.boats.find((b) => b.id === ridingBoat) ?? level.boats[0]!).seats;
  const ridingCrew = s.phase === 'crossing' && c ? c.crew : s.phase === 'planning' ? s.crew : [];
  const brt = boatRuntime(ridingBoat);
  const sunkBoat = c ? boatRuntime(c.boatId) : null;
  const sunk = c?.sinks && (s.phase === 'failed' || (s.phase === 'crossing' && (sunkBoat?.sink ?? 0) > 0.25));
  const rowerId = ridingCrew.find((id) => level.entities.find((e) => e.id === id)?.canRow);

  const slots = new Map<string, THREE.Vector3>();
  level.entities.forEach((e, i) => slots.set(e.id, new THREE.Vector3(...slotPosition(state.positions[e.id]!, i, n))));

  // failure choreography
  const fx = new Map<string, { mood: Mood; target?: THREE.Vector3; lookAt?: THREE.Vector3 }>();
  if ((s.phase === 'reacting' || s.phase === 'failed') && s.failures) {
    for (const f of s.failures) {
      if (f.code === 'overweight') continue;
      const { aggressors, victims } = roles(level, f);
      const vIds = [...victims];
      const aIds = [...aggressors];
      const center = new THREE.Vector3();
      f.involved.forEach((id) => center.add(slots.get(id)!));
      center.divideScalar(Math.max(1, f.involved.length));
      const v0 = vIds[0] ? slots.get(vIds[0])! : center;
      if (f.effect === 'chase' || f.effect === 'scold') {
        f.involved.forEach((id, k) => {
          const isVictim = victims.has(id);
          const ang = time * 3.4 + (isVictim ? 0 : -1.1) + k * 0.4;
          const target = center.clone().add(new THREE.Vector3(Math.cos(ang) * 0.85, 0, Math.sin(ang) * 0.55));
          fx.set(id, { mood: isVictim ? 'flee' : 'chase', target });
        });
      } else if (f.effect === 'munch' || f.effect === 'peck') {
        aIds.forEach((id) => {
          const dir = slots.get(id)!.clone().sub(v0).setY(0).normalize().multiplyScalar(0.42);
          fx.set(id, { mood: s.phase === 'failed' ? 'smug' : 'munch', target: v0.clone().add(dir), lookAt: v0 });
        });
        vIds.forEach((id) => fx.set(id, { mood: 'eaten' }));
      } else if (f.effect === 'bark') {
        aIds.forEach((id) => fx.set(id, { mood: 'bark', lookAt: v0 }));
        vIds.forEach((id) => fx.set(id, { mood: 'bark', lookAt: slots.get(aIds[0] ?? id) }));
      } else if (f.effect === 'swoop') {
        aIds.forEach((id) => {
          const ang = time * 2.4;
          fx.set(id, { mood: 'swoop', target: v0.clone().add(new THREE.Vector3(Math.cos(ang) * 0.7, 1.1, Math.sin(ang) * 0.5)) });
        });
        vIds.forEach((id) => fx.set(id, { mood: 'worried' }));
      } else if (f.effect === 'frog') {
        vIds.forEach((id) => fx.set(id, { mood: 'frog' }));
        aIds.forEach((id) => fx.set(id, { mood: 'cackle', lookAt: v0 }));
      } else if (f.effect === 'sulk') {
        // everyone involved turns their back on the others and stomps
        f.involved.forEach((id) => {
          const me = slots.get(id)!;
          const away = me.clone().sub(center).setY(0);
          if (away.lengthSq() < 1e-4) away.set(1, 0, 0);
          fx.set(id, { mood: 'sulk', lookAt: me.clone().add(away.normalize().multiplyScalar(3)) });
        });
      } else if (f.effect === 'lanternOut' || f.effect === 'timeout') {
        level.entities.forEach((e) => fx.set(e.id, { mood: 'shiver' }));
      } else {
        f.involved.forEach((id) => fx.set(id, { mood: 'worried' }));
      }
    }
  }

  level.entities.forEach((e, i) => {
    const id = e.id;
    let order = orders.get(id);
    if (!order) {
      order = { anchor: '', target: new THREE.Vector3(), mood: 'idle', lookAt: null, follow: false, faceYaw: null };
      orders.set(id, order);
    }
    const loc = state.positions[id]!;
    const seat = ridingCrew.indexOf(id);
    order.lookAt = null;
    order.follow = false;
    order.faceYaw = null;

    if (sunk && c!.crew.includes(id)) {
      const k = c!.crew.indexOf(id);
      order.anchor = 'water';
      order.target.copy(sunkBoat!.pos).add(new THREE.Vector3(seatOffset(k, c!.crew.length) * 1.6, 0, (k % 2 ? 0.55 : -0.55)));
      order.target.y = -0.32;
      order.mood = 'bob';
      order.follow = true;
      return;
    }
    if (seat >= 0) {
      order.anchor = `boat:${ridingBoat}`;
      order.target.set(seatOffset(seat, seats), 0.3, -0.05).applyMatrix4(brt.matrix);
      order.follow = true;
      order.faceYaw = brt.yaw;
      order.mood = s.phase === 'crossing' ? (id === rowerId ? 'rowing' : 'riding') : 'boarded';
      order.lookAt = null;
      return;
    }
    order.anchor = `bank:${loc}`;
    order.target.copy(slots.get(id)!);
    order.mood = s.phase === 'won' ? 'cheer' : worried.has(id) ? 'worried' : 'idle';
    const f = fx.get(id);
    if (f) {
      order.mood = f.mood;
      if (f.target) {
        order.target.copy(f.target);
        order.follow = true;
      }
      if (f.lookAt) order.lookAt = f.lookAt;
    }
    if (!order.lookAt && order.mood === 'idle') {
      // glance at a threat sharing the bank, otherwise watch the boat now and then
      const threats = (threatCache.map.get(id) ?? []).filter((t) => state.positions[t] === loc);
      const glance = Math.sin(time * 0.45 + i * 1.7);
      if (threats.length && glance > 0.35) order.lookAt = slots.get(threats[0]!)!;
      else if (glance < -0.6) order.lookAt = runtime.boatPos;
    }
    if (order.mood === 'worried' && !order.lookAt) {
      const threats = (threatCache.map.get(id) ?? []).filter((t) => state.positions[t] === loc);
      if (threats[0]) order.lookAt = slots.get(threats[0])!;
    }
  });
}
