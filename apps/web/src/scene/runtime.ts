import * as THREE from 'three';

/** Per-boat values each Boat writes every frame for the water, characters and labels. */
export interface BoatRuntime {
  pos: THREE.Vector3;
  vel: THREE.Vector2;
  sink: number;
  matrix: THREE.Matrix4;
  yaw: number;
  stroke: number;
  rowing: boolean;
}

const newBoat = (): BoatRuntime => ({
  pos: new THREE.Vector3(0, 0, -100),
  vel: new THREE.Vector2(),
  sink: 0,
  matrix: new THREE.Matrix4(),
  yaw: 0,
  stroke: 0,
  rowing: false,
});

/**
 * Per-frame shared values (mutable, outside React) so boats, water and
 * particles stay in sync without re-rendering React.
 */
export const runtime = {
  boats: new Map<string, BoatRuntime>(),
  /** Wake slots read by the water shader (up to two boats). */
  wakes: [newBoat(), newBoat()],
  /** The boat the camera and gauge follow (active or crossing). */
  boatPos: new THREE.Vector3(),
  ripples: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0)),
  rippleCursor: 0,
  time: 0,
  /** 0..1 how dark the night is (lantern going out, storm flashes add light). */
  flash: 0,
  /** World positions above each character's head, for the DOM label layer. */
  heads: new Map<string, THREE.Vector3>(),
  camera: null as THREE.Camera | null,
  viewport: { width: 1, height: 1 },
};

export function boatRuntime(id: string): BoatRuntime {
  let b = runtime.boats.get(id);
  if (!b) runtime.boats.set(id, (b = newBoat()));
  return b;
}

export function addRipple(x: number, z: number, strength = 1): void {
  const r = runtime.ripples[runtime.rippleCursor % runtime.ripples.length]!;
  r.set(x, z, runtime.time, strength);
  runtime.rippleCursor++;
}
