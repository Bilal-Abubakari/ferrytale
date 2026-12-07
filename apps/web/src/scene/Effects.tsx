import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, N8AO, ToneMapping, Vignette, DepthOfField } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import type { JSX } from 'react';
import type { TierSpec } from '../state/quality';
import type { WorldLook } from '../theme/tokens';

/** Post stack scaled by tier. Per-world grading via hue/saturation/contrast (LUT files later). */
export function Effects({ spec, look, menu }: { spec: TierSpec; look: WorldLook; menu: boolean }) {
  if (spec.post === 'none') return null;
  const full = spec.post === 'full';
  const effects = [
    full ? <N8AO key="ao" aoRadius={1.2} intensity={1.6} distanceFalloff={0.6} halfRes /> : null,
    full && menu ? <DepthOfField key="dof" focusDistance={0.02} focalLength={0.05} bokehScale={3} /> : null,
    <Bloom key="bloom" intensity={look.bloom} luminanceThreshold={look.night ? 0.55 : 0.82} luminanceSmoothing={0.2} mipmapBlur />,
    <HueSaturation key="hs" saturation={look.saturation} />,
    <BrightnessContrast key="bc" contrast={0.06} brightness={0.01} />,
    <ToneMapping key="tm" mode={ToneMappingMode.ACES_FILMIC} />,
    <Vignette key="v" offset={0.32} darkness={0.42} />,
  ].filter((e): e is JSX.Element => e !== null);
  return (
    <EffectComposer multisampling={full ? 4 : 0} enableNormalPass={false}>
      {effects}
    </EffectComposer>
  );
}
