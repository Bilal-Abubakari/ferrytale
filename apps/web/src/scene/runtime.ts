import * as THREE from 'three';

/**
 * Per-frame shared values (mutable, outside React) so the boat, water and
 * particles stay in sync without re-rendering React.
 */
export const runtime = {
  boatPos: new THREE.Vector3(),
  boatVel: new THREE.Vector2(),
  boatSink: 0,
  boatMatrix: new THREE.Matrix4(),
  stroke: 0,
  rowing: false,
  ripples: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0)),
  rippleCursor: 0,
  time: 0,
  /** World positions above each character's head, for the DOM label layer. */
  heads: new Map<string, THREE.Vector3>(),
  camera: null as THREE.Camera | null,
  viewport: { width: 1, height: 1 },
};

export function addRipple(x: number, z: number, strength = 1): void {
  const r = runtime.ripples[runtime.rippleCursor % runtime.ripples.length]!;
  r.set(x, z, runtime.time, strength);
  runtime.rippleCursor++;
}
