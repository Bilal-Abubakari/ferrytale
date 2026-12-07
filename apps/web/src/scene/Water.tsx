import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import type { WorldLook } from '../theme/tokens';
import { SHORE_GLSL } from './layout';
import { runtime } from './runtime';

const vertex = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  float w = sin(world.x * 0.8 + uTime * 1.1) * 0.025 + sin(world.z * 1.3 - uTime * 0.9 + world.x * 0.3) * 0.02;
  world.y += w;
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const fragment = /* glsl */ `
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uFoam;
uniform vec3 uSky;
uniform vec3 uSunDir;
uniform vec3 uBoat;
uniform vec2 uBoatVel;
uniform vec4 uRipples[8];
uniform float uDetail;
varying vec3 vWorld;
${SHORE_GLSL}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float heightField(vec2 p) {
  float h = noise(p * 1.6 + vec2(uTime * 0.25, uTime * 0.1)) * 0.5;
  h += noise(p * 3.1 - vec2(uTime * 0.18, -uTime * 0.22)) * 0.3;
  if (uDetail > 0.5) h += noise(p * 7.0 + vec2(uTime * 0.6, 0.0)) * 0.12;
  return h;
}
float caustic(vec2 p) {
  float t = uTime * 0.6;
  vec2 q = p * 2.2;
  float c = sin(q.x + sin(q.y * 1.3 + t)) * sin(q.y + sin(q.x * 1.1 - t * 1.2));
  return pow(abs(c), 3.0);
}

void main() {
  vec2 p = vWorld.xz;
  // animated normal from the height field
  float e = 0.06;
  float h0 = heightField(p);
  vec3 n = normalize(vec3(h0 - heightField(p + vec2(e, 0.0)), 0.55, h0 - heightField(p + vec2(0.0, e))));
  vec3 v = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);

  // depth from the shoreline (positive inside the river)
  float s = shoreZ(p.x) - abs(p.y);
  float depth = smoothstep(0.0, 2.3, s);
  vec3 col = mix(uShallow, uDeep, depth);
  // riverbed caustics show through the shallows
  col += vec3(0.9, 1.0, 0.95) * caustic(p + n.xz * 0.6) * (1.0 - depth) * 0.22;
  // sky reflection + sun glint
  col = mix(col, uSky, fres * 0.55);
  vec3 r = reflect(-uSunDir, n);
  col += vec3(1.0, 0.95, 0.85) * pow(max(dot(r, v), 0.0), 120.0) * 0.9;

  // shoreline foam: a soft edge plus lapping bands
  float wob = noise(p * 2.5 + uTime * 0.3);
  float edge = 1.0 - smoothstep(0.02, 0.22 + wob * 0.12, s);
  float bands = smoothstep(0.75, 0.95, sin(s * 10.0 - uTime * 1.6 + wob * 2.0)) * (1.0 - smoothstep(0.0, 0.75, s)) * smoothstep(0.4, 0.7, wob + 0.25);
  float foam = max(edge, bands * 0.7);

  // boat wake: a V of foam trailing the boat, plus a hull ring
  float speed = length(uBoatVel);
  vec2 d = p - uBoat.xz;
  if (speed > 0.02) {
    vec2 dir = uBoatVel / speed;
    float along = dot(d, -dir);
    float lat = dot(d, vec2(-dir.y, dir.x));
    float vline = exp(-pow((abs(lat) - along * 0.42 - 0.5) / (0.07 + along * 0.05), 2.0)) * exp(-along * 0.7) * step(0.0, along);
    float churn = exp(-pow(lat / 0.35, 2.0)) * exp(-along * 1.6) * step(-0.1, along) * (0.5 + 0.5 * noise(p * 9.0 + uTime * 4.0));
    foam = max(foam, (vline * 0.9 + churn * 0.6) * clamp(speed * 0.8, 0.0, 1.0));
  }
  vec2 hull = d / vec2(1.6, 0.62);
  float ring = exp(-pow((length(hull) - 1.0) / 0.12, 2.0)) * (0.35 + 0.65 * noise(p * 7.0 + uTime * 2.0));
  foam = max(foam, ring * 0.55);

  // ripples (splashes, boarding, arrivals)
  for (int i = 0; i < 8; i++) {
    vec4 rp = uRipples[i];
    float age = uTime - rp.z;
    if (age < 0.0 || age > 2.5) continue;
    float dist = length(p - rp.xy);
    float wave = exp(-pow((dist - age * 1.4) / 0.09, 2.0)) * exp(-age * 1.4) * rp.w;
    foam = max(foam, wave * 0.8);
  }

  col = mix(col, uFoam, clamp(foam, 0.0, 1.0) * 0.9);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function Water({ look, detail }: { look: WorldLook; detail: 'low' | 'high' }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: {
          uTime: { value: 0 },
          uDeep: { value: new THREE.Color(look.waterDeep) },
          uShallow: { value: new THREE.Color(look.waterShallow) },
          uFoam: { value: new THREE.Color(look.foam) },
          uSky: { value: new THREE.Color(look.skyTop) },
          uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.45).normalize() },
          uBoat: { value: runtime.boatPos },
          uBoatVel: { value: runtime.boatVel },
          uRipples: { value: runtime.ripples },
          uDetail: { value: detail === 'high' ? 1 : 0 },
        },
      }),
    [look, detail],
  );
  useFrame((state) => {
    material.uniforms.uTime!.value = state.clock.elapsedTime;
  });
  const segs = detail === 'high' ? 160 : 60;
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]} material={material} receiveShadow>
      <planeGeometry args={[70, 8.6, segs, 20]} />
    </mesh>
  );
}
