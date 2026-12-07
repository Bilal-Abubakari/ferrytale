import { useFrame, useThree } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { useSession } from '../state/session';
import { useSettings } from '../state/settings';
import { river } from './layout';
import { runtime } from './runtime';

const FOV = 38;
const ELEVATION = THREE.MathUtils.degToRad(33);
const ELEVATION_WIDE = THREE.MathUtils.degToRad(41);

/** Isometric-ish camera: fits portrait phones, follows the boat, sways gently, zooms on victory. */
export function CameraRig({ mode }: { mode: 'menu' | 'play' }) {
  const { camera, size } = useThree();
  const reduced = useSettings((s) => s.reducedMotion);
  const st = useMemo(() => ({ target: new THREE.Vector3(0, 0.3, 0), dist: 20, yaw: 0, zoom: 1 }), []);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    // wider rivers (island levels) pull the camera back and tilt it down a little
    const extra = river.half - 3;
    const halfW = 2.75 + extra * 0.75;
    const halfD = (aspect < 0.8 ? 3.4 : 4.5) + extra * 1.05;
    const elev = extra > 0 ? ELEVATION_WIDE : ELEVATION;
    let dist = Math.max(halfD / tanHalf, halfW / (tanHalf * aspect));
    dist = THREE.MathUtils.clamp(dist, 11, 36);

    const phase = useSession.getState().phase;
    const won = phase === 'won';
    const goalTarget = new THREE.Vector3(0, 0.4, -(river.half + 0.6));
    const want = new THREE.Vector3(0, 0.3, (aspect < 0.8 ? -0.2 : 0.9) + extra * 0.35 + runtime.boatPos.z * (extra > 0 ? 0.1 : 0.2));
    let wantZoom = 1;
    let wantYaw = 0;
    if (mode === 'menu') {
      want.set(0, 0.6, 1.5);
      wantZoom = 0.82;
      wantYaw = reduced ? 0.3 : Math.sin(t * 0.08) * 0.5;
    } else if (won) {
      want.copy(goalTarget);
      wantZoom = 0.72;
      wantYaw = reduced ? 0 : Math.sin(t * 0.3) * 0.12;
    } else if (!reduced) {
      wantYaw = Math.sin(t * 0.07) * 0.05;
    }
    const k = Math.min(1, dt * (won ? 1.2 : 2.2));
    st.target.lerp(want, k);
    st.zoom += (wantZoom - st.zoom) * Math.min(1, dt * (won ? 0.9 : 2));
    st.yaw += (wantYaw - st.yaw) * Math.min(1, dt * 1.5);
    st.dist += (dist * st.zoom - st.dist) * Math.min(1, dt * 3);

    const sway = reduced ? 0 : 1;
    const sx = (Math.sin(t * 0.7) * 0.05 + Math.sin(t * 1.9) * 0.02) * sway;
    const sy = (Math.sin(t * 0.9 + 1) * 0.04 + Math.sin(t * 2.3) * 0.015) * sway;
    const offset = new THREE.Vector3(
      Math.sin(st.yaw) * Math.cos(elev),
      Math.sin(elev),
      Math.cos(st.yaw) * Math.cos(elev),
    ).multiplyScalar(st.dist);
    cam.position.copy(st.target).add(offset).add(new THREE.Vector3(sx, sy, 0));
    cam.fov = FOV;
    cam.near = 0.5;
    cam.far = 200;
    cam.lookAt(st.target);
    cam.updateProjectionMatrix();
  });
  return null;
}
