'use client';

import { EffectComposer, Bloom, N8AO, Vignette, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import type { RenderQuality } from './quality';

/**
 * Acabado de cine: brillo en pantallas y luces, viñeta y tono fílmico. Los bordes se alisan con muestreo múltiple
 * también en el teléfono (sin eso se ven los escalones de «videojuego viejo»); la oclusión fina solo en escritorio.
 */
export function SceneEffects({ quality }: { quality: RenderQuality }) {
  if (quality === 'high') {
    return (
      <EffectComposer multisampling={4}>
        <N8AO halfRes aoRadius={0.5} intensity={1.8} distanceFalloff={0.5} quality="medium" />
        <Bloom mipmapBlur intensity={0.55} luminanceThreshold={1} luminanceSmoothing={0.25} />
        <Vignette offset={0.28} darkness={0.38} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    );
  }
  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur intensity={0.5} luminanceThreshold={1} luminanceSmoothing={0.25} />
      <Vignette offset={0.28} darkness={0.38} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
