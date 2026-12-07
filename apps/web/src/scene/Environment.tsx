import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { WorldLook } from '../theme/tokens';
import { landDistance, river, terrainHeight } from './layout';
import { valueNoise } from './layout';
import { rng } from './props';
import { toon } from './materials';

export function Terrain({ look }: { look: WorldLook }) {
  const geom = useMemo(() => {
    const g = new THREE.PlaneGeometry(80, 48, 160, 96);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position!;
    const colors = new Float32Array(pos.count * 3);
    const grass = new THREE.Color(look.grass);
    const grassDark = new THREE.Color(look.grassDark);
    const sand = new THREE.Color(look.sand);
    const wet = new THREE.Color(look.sand).multiplyScalar(0.72);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = terrainHeight(x, z);
      pos.setY(i, y);
      const s = landDistance(x, z);
      const patch = valueNoise(x * 0.35 + 10, z * 0.35);
      c.copy(grass).lerp(grassDark, THREE.MathUtils.smoothstep(patch, 0.45, 0.8) * 0.8);
      c.offsetHSL(0, 0, (valueNoise(x * 3, z * 3) - 0.5) * 0.04);
      const sandT = 1 - THREE.MathUtils.smoothstep(s, 0.25, 0.75);
      c.lerp(sand, sandT);
      if (s < 0) c.copy(wet);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look, river.key]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), []);
  return <mesh geometry={geom} material={mat} receiveShadow />;
}

export function Sky({ look }: { look: WorldLook }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uTop: { value: new THREE.Color(look.skyTop) }, uBottom: { value: new THREE.Color(look.skyBottom) } },
        vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 uTop; uniform vec3 uBottom; varying vec3 vP;
          void main(){ float t = smoothstep(-0.05, 0.55, vP.y); gl_FragColor = vec4(mix(uBottom, uTop, t), 1.0);
          #include <colorspace_fragment>
          }`,
      }),
    [look],
  );
  return (
    <>
      <mesh material={mat} renderOrder={-1}>
        <sphereGeometry args={[120, 24, 12]} />
      </mesh>
      {look.night && <NightSky />}
    </>
  );
}

/** Where the moon's reflection sits: left of the boat lane, inside both portrait and desktop framing. */
const MOON_X = -2.5;

/**
 * The camera looks down at the river and never sees the sky, so the moon shows
 * up the way it does on real water at night: a soft reflected disc on the far
 * side and a path of glitter across the ripples.
 */
function MoonPath() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform float uTime; varying vec2 vUv;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
          void main(){
            float across = exp(-pow((vUv.x - 0.5) / 0.2, 2.0));
            float fade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
            // soft glints stretched across the ripples, drifting slowly
            float g = smoothstep(0.55, 0.85, n(vec2(vUv.x * 7.0, vUv.y * 26.0 - uTime * 0.7)));
            float path = (0.1 + g * 0.6) * across * fade;
            // the reflected moon itself, near the far bank, wobbling on the water
            vec2 d = (vUv - vec2(0.5 + sin(uTime * 1.3 + vUv.y * 30.0) * 0.012, 0.82)) / vec2(0.3, 0.07);
            float disc = smoothstep(1.0, 0.7, length(d)) * (0.75 + 0.25 * n(vec2(vUv.y * 60.0, uTime * 2.0)));
            float halo = exp(-dot(d, d) * 0.35) * 0.2;
            float a = clamp(path + disc * 0.8 + halo, 0.0, 1.0);
            gl_FragColor = vec4(vec3(1.0, 0.95, 0.8) * a, a);
          }`,
      }),
    [],
  );
  useFrame(({ clock }) => (mat.uniforms.uTime!.value = clock.elapsedTime));
  return (
    <mesh position={[MOON_X, 0.09, 0]} rotation-x={-Math.PI / 2} material={mat} renderOrder={2}>
      <planeGeometry args={[2.4, river.half * 2 - 0.4]} />
    </mesh>
  );
}

function NightSky() {
  const stars = useMemo(() => {
    const r = rng(101);
    const pts: number[] = [];
    for (let i = 0; i < 500; i++) {
      const a = r() * Math.PI * 2;
      const y = 0.08 + r() * 0.9;
      const k = Math.sqrt(1 - y * y);
      pts.push(Math.cos(a) * k * 100, y * 100, Math.sin(a) * k * 100);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  return (
    <>
      <points geometry={stars}>
        <pointsMaterial color="#fff6dc" size={0.7} sizeAttenuation={false} fog={false} depthWrite={false} />
      </points>
      <MoonPath />
    </>
  );
}

export function Clouds({ look }: { look: WorldLook }) {
  const group = useRef<THREE.Group>(null);
  const clouds = useMemo(() => {
    const r = rng(3);
    return Array.from({ length: look.night ? 3 : 7 }, () => ({
      x: (r() - 0.5) * 60,
      y: 7 + r() * 4,
      z: -14 - r() * 16,
      s: 1 + r() * 1.4,
      puffs: Array.from({ length: 4 }, (_, i) => [(i - 1.5) * 0.9, r() * 0.4, r() * 0.3, 0.7 + r() * 0.5] as const),
    }));
  }, [look.night]);
  const wind = look.water.flow > 0.4 && look.water.chop > 1.8 ? 1.6 : 0.25;
  useFrame((_, dt) => {
    group.current?.children.forEach((c) => {
      c.position.x += dt * wind;
      if (c.position.x > 32) c.position.x = -32;
    });
  });
  const mat = toon(look.cloud, { roughness: 1, emissive: look.night ? '#0a0e20' : '#5a6670' });
  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <group key={i} position={[c.x, c.y, c.z]} scale={c.s}>
          {c.puffs.map(([x, y, z, s], j) => (
            <mesh key={j} position={[x, y, z]} scale={s} material={mat}>
              <icosahedronGeometry args={[1, 1]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

export function Butterflies({ count = 5 }: { count?: number }) {
  const refs = useRef<THREE.Group[]>([]);
  const seeds = useMemo(() => {
    const r = rng(11);
    return Array.from({ length: count }, () => ({ x: (r() - 0.5) * 12, z: (r() < 0.5 ? -1 : 1) * (river.half + 1 + r() * 4), p: r() * 10, c: r() < 0.5 ? '#ffb3d1' : '#fff27a' }));
  }, [count]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    refs.current.forEach((g, i) => {
      const s = seeds[i]!;
      if (!g) return;
      g.position.set(s.x + Math.sin(t * 0.4 + s.p) * 2, 0.9 + Math.sin(t * 1.7 + s.p) * 0.3, s.z + Math.cos(t * 0.3 + s.p) * 1.2);
      g.rotation.y = t * 0.4 + s.p;
      const flap = Math.sin(t * 16 + s.p) * 0.9;
      (g.children[0] as THREE.Object3D).rotation.z = flap;
      (g.children[1] as THREE.Object3D).rotation.z = -flap;
    });
  });
  return (
    <>
      {seeds.map((s, i) => (
        <group key={i} ref={(el) => void (el && (refs.current[i] = el))}>
          {[1, -1].map((side) => (
            <group key={side}>
              <mesh position={[side * 0.07, 0, 0]} rotation-x={-Math.PI / 2} material={toon(s.c, { emissive: '#331a22' })}>
                <circleGeometry args={[0.07, 6]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </>
  );
}
