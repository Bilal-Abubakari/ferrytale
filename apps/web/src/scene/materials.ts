import * as THREE from 'three';

/**
 * "Premium toon" material: soft PBR plus a warm Fresnel rim light injected into
 * MeshStandardMaterial. Cached by colour so characters share GPU programs.
 */
const cache = new Map<string, THREE.MeshStandardMaterial>();
export const rimUniforms = {
  uRimColor: { value: new THREE.Color('#fff1d6') },
  uRimStrength: { value: 0.45 },
};

export function toon(color: string, opts: { roughness?: number; metalness?: number; emissive?: string; rim?: number } = {}) {
  const key = `${color}|${opts.roughness ?? ''}|${opts.metalness ?? ''}|${opts.emissive ?? ''}|${opts.rim ?? ''}`;
  let m = cache.get(key);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.62,
    metalness: opts.metalness ?? 0,
    emissive: opts.emissive ?? '#000000',
  });
  const rim = opts.rim ?? 1;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = rimUniforms.uRimColor;
    shader.uniforms.uRimStrength = rimUniforms.uRimStrength;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor;\nuniform float uRimStrength;')
      .replace(
        '#include <opaque_fragment>',
        `float rimF = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.6);
         outgoingLight += uRimColor * rimF * uRimStrength * ${rim.toFixed(2)};
         #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `toon-rim-${rim}`;
  cache.set(key, m);
  return m;
}

export const eyeWhite = () => toon('#ffffff', { roughness: 0.3, rim: 0 });
export const eyeDark = () => toon('#1c1f24', { roughness: 0.2, rim: 0 });
