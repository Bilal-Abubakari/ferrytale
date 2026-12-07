# Asset sources and licences

Every third-party asset has to be listed here before it ships.

| Asset | Source | Author | Licence | Notes |
|---|---|---|---|---|
| Fredoka (variable) | `@fontsource-variable/fredoka` (npm) | Milena Brandão, Hafontia | SIL Open Font License 1.1 | Bundled by Vite; licence ships in the package |
| 3D characters, boats, scenery for all 7 biomes, weather | Built in code from three.js primitives (`src/scene`, `biomes.tsx`, `Weather.tsx`) | Ferrytale | Project's own | No model files or textures |
| Water, sky, terrain shaders | Written for this project (`src/scene/Water.tsx`, `Environment.tsx`, `biomes.tsx`) | Ferrytale | Project's own | |
| Sound effects and per-world music | Synthesised at runtime with WebAudio (`src/audio/audio.ts`) | Ferrytale | Project's own | No audio files |
| UI icons | System emoji | OS vendor | Rendered by the user's OS | Nothing bundled |
