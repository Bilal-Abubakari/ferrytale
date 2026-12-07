import { Canvas, useFrame } from '@react-three/fiber';
import { lazy, Suspense, useEffect, useRef } from 'react';
import { gameConfig } from '../game.config';
import { useQuality, tierSpec, useTier } from '../state/quality';
import { useSession } from '../state/session';
import { useSettings } from '../state/settings';
import { lookFor } from '../theme/tokens';
import { Boat } from './Boat';
import { CameraRig } from './CameraRig';
import { Characters } from './Characters';
import { Biome } from './biomes';
import { Butterflies, Clouds, Sky, Terrain } from './Environment';
import { river } from './layout';
import { Weather } from './Weather';
import { Particles } from './Particles';
import { runtime } from './runtime';
import { Water } from './Water';

// Post-processing is only downloaded on tiers that use it.
const Effects = lazy(() => import('./Effects').then((m) => ({ default: m.Effects })));

/** Measures FPS for a few seconds and steps quality down (Auto only). */
function FpsSampler() {
  const quality = useSettings((s) => s.quality);
  const acc = useRef({ frames: 0, time: 0, warm: 0 });
  useFrame((_, dt) => {
    runtime.time += dt;
    if (quality !== 'auto') return;
    const a = acc.current;
    a.warm += dt;
    if (a.warm < 1.5) return; // ignore shader compile hitches
    a.frames++;
    a.time += dt;
    if (a.time * 1000 >= gameConfig.quality.sampleMs) {
      const fps = a.frames / a.time;
      if (fps < gameConfig.quality.minFps && useQuality.getState().stepDown()) a.warm = 0;
      a.frames = 0;
      a.time = 0;
    }
  });
  return null;
}

function SyncClock() {
  useFrame(({ clock, camera, size }) => {
    runtime.time = clock.elapsedTime;
    runtime.camera = camera;
    runtime.viewport.width = size.width;
    runtime.viewport.height = size.height;
  });
  return null;
}

function World({ mode }: { mode: 'menu' | 'play' }) {
  const level = useSession((s) => s.level);
  const tier = useTier();
  const spec = tierSpec(tier);
  const world = level?.world ?? 1;
  const look = lookFor(world);
  // layout is configured in session.start(); key layout-dependent meshes on it
  const lk = `${world}|${river.key}`;
  return (
    <>
      <color attach="background" args={[look.skyBottom]} />
      <fog attach="fog" args={[look.fog, look.fogNear, look.fogFar]} />
      <hemisphereLight args={[look.ambient, look.ambientGround, look.ambientIntensity]} />
      <directionalLight
        position={look.night ? [-8, 14, -6] : [7, 13, 8]}
        intensity={look.sunIntensity}
        color={look.sun}
        castShadow={spec.shadows}
        shadow-mapSize={[spec.shadowMapSize, spec.shadowMapSize]}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />
      <Sky look={look} />
      <Terrain key={`t:${lk}`} look={look} />
      <Water key={`w:${lk}`} look={look} detail={spec.water} />
      <Biome world={world} look={look} density={spec.density} />
      <Clouds key={`c:${world}`} look={look} />
      <Weather world={world} density={spec.density} />
      {spec.density >= 0.8 && (world === 1 || world === 4 || world === 5) && <Butterflies key={`b:${lk}`} />}
      {level && (
        <>
          {level.boats.map((b) => (
            <Boat key={`boat:${level.id}:${b.id}`} boatId={b.id} />
          ))}
          <Characters />
        </>
      )}
      <Particles />
      <CameraRig mode={mode} />
      <SyncClock />
      <FpsSampler />
      {spec.post !== 'none' && (
        <Suspense fallback={null}>
          <Effects spec={spec} look={look} menu={mode === 'menu'} />
        </Suspense>
      )}
    </>
  );
}

export default function GameScene({ mode, onReady }: { mode: 'menu' | 'play'; onReady?: () => void }) {
  const tier = useTier();
  const spec = tierSpec(tier);
  useEffect(() => onReady?.(), [onReady]);
  return (
    <Canvas
      key={spec.antialias ? 'aa' : 'noaa'}
      shadows={spec.shadows ? "percentage" : false}
      dpr={spec.dpr}
      gl={{ antialias: spec.antialias && spec.post === 'none', powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 38, position: [0, 14, 12] }}
      onPointerMissed={() => (document.body.style.cursor = '')}
      aria-label="River scene"
    >
      <Suspense fallback={null}>
        <World mode={mode} />
      </Suspense>
    </Canvas>
  );
}
