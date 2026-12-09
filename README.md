# Rain-Soaked Tokyo — Ultra-Realistic Three.js & WebGPU Night Street Experience

An interactive, explorable photorealistic Japanese backstreet at night built with **Three.js (`0.187.0`)**, native **WebGPURenderer**, **Three.js Shading Language (TSL)**, **WGSL GPU compute wave ripples**, CC0 photogrammetry PBR textures, custom Blender `.glb` architectural/street kits, and HRTF spatial Web Audio.

## Highlights
- **Native WebGPU + TSL Rendering Pipeline** with ACES Filmic tone mapping, restrained photographic bloom, FXAA, lazy Photography-Mode Depth of Field, and smart shadow caching.
- **Ultra-Realistic Wet Asphalt & Puddles** with 4K multiscale channel-packed asphalt maps, live planar reflections, anisotropic reflection stretching, a 256×256 WebGPU compute wave-equation ripple simulation, and Tokyo embossed cast-iron manholes.
- **Authentic Japanese Neighborhood Architecture**: Real recessed windows with 3D interiors, kiln-fired photogrammetry brick walls with staggered masonry quoins, weathered 3D steel roller shutters & welded alley security gates, walk-up ramen & izakaya storefronts, and beveled precast sidewalks with U-trench lids (`側溝蓋`) & yellow tactile paving (`点字ブロック`).
- **3D Vending Machines, Utility Poles & Rain Simulation**: 30 UV-mapped 3D Japanese PET bottles & cans, TEPCO concrete utility poles with transformers & catenary cables, and teardrop-headed GPU 3D rain streaks dynamically lit by nearby storefronts & streetlights.

## Controls
- `WASD` + `Mouse` — Walk & Look (`Shift` to walk briskly)
- `1`–`7` — Quick scenic & close-up camera presets
- `C` — Cinematic Tour Mode
- `P` — Photography Mode (FOV, Exposure, DOF, Film Grain, Screenshot)
- `Tab` — Weather, Wetness, Quality & Audio Settings
- `H` — Hide UI

## Local Development
```bash
npm install
npm run dev
```
