import * as THREE from 'three/webgpu';
import {
  vec2,
  vec3,
  float,
  texture,
  normalMap,
  positionWorld,
  normalWorld,
  uv,
  mix,
  smoothstep,
  clamp,
  abs,
  sin,
  mx_fractal_noise_float,
  mx_noise_float
} from 'three/tsl';
import { applyBuildingDebugTSL } from './WeatheredConcreteMaterial.js';

/**
 * WetMetalMaterial — Photogrammetry-Grade Weathered Japanese Roller Shutters,
 * Steel Alley Security Gates, Galvanized Ducts & Corrugated Iron Awnings.
 *
 * Features:
 *  - Horizontal roller-drum friction scuffs & directional brushed-steel wear
 *  - Chipped faded factory enamel paint exposing shiny bare galvanized steel underneath
 *  - Two-tone oxidized rust pitting (deep iron-oxide core + warm rust bleed runoff) around lower splash zone
 *  - Vertical rainwater streaks & physical dielectric wet clearcoat reflections
 *  - Triplanar X/Z wall alignment when useWorldUV is enabled
 *
 * Texture budget: ONLY 3 sampled textures (map, normalMap, packedRAH).
 */
export function createWetMetalMaterial(metalPBR, bldgUniforms, options = {}) {
  const {
    tint = 0x84837e,
    uvScale = [1.0, 1.0],
    metalness = 0.64,
    roughnessBase = 0.48,
    rustAmount = 0.36,
    useWorldUV = false
  } = options;

  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness,
    roughness: roughnessBase,
    ior: 1.45,
    clearcoat: 0.0,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.78
  });

  const isZFace = smoothstep(0.45, 0.55, abs(normalWorld.z));
  const horiz = mix(positionWorld.z, positionWorld.x, isZFace);
  const worldUV = vec2(horiz, positionWorld.y);
  const uvCoord = useWorldUV
    ? worldUV.mul(vec2(uvScale[0], uvScale[1]))
    : uv().mul(vec2(uvScale[0], uvScale[1]));

  const tintC = new THREE.Color(tint);
  const baseCol = texture(metalPBR.map, uvCoord).rgb.mul(vec3(tintC.r, tintC.g, tintC.b));
  const rah = texture(metalPBR.packedRAH || metalPBR.roughnessMap, uvCoord);

  // 1. Horizontal shutter roller-wear micro-scratches + subtle slat friction bands
  const hScratchN = mx_noise_float(vec2(horiz.mul(1.8), positionWorld.y.mul(28.0)), 0.5, 0.5);
  const hWearBand = smoothstep(0.60, 0.90, hScratchN).mul(0.28);

  // 2. Chipped factory enamel paint exposing bare galvanized zinc-steel underneath!
  const chipField = mx_fractal_noise_float(worldUV.mul(3.8).add(vec2(-7.4, 11.2)), 3, 2.2, 0.55, 0.5).add(0.5);
  const botZone = float(1.0).sub(smoothstep(0.03, 0.82, positionWorld.y));
  const chipMask = smoothstep(0.68, 0.84, chipField.add(botZone.mul(0.18)).add(hWearBand.mul(0.25)))
    .mul(bldgUniforms.uWeatheringIntensity)
    .mul(0.65);

  // 3. Two-tone oxidized rust pitting & gravity-driven rust runoff (strongest near sidewalk splashback!)
  const rustBase = mx_fractal_noise_float(worldUV.mul(2.5).add(vec2(14.1, -6.3)), 3, 2.1, 0.54, 0.5).add(0.5);
  const rustDetail = mx_noise_float(vec2(horiz.mul(8.5), positionWorld.y.mul(1.9)), 0.5, 0.5);
  const rustField = rustBase.mul(0.75).add(rustDetail.mul(0.32)).mul(botZone.mul(0.95).add(0.34));
  const rustMask = smoothstep(0.48, 0.84, rustField)
    .mul(rustAmount)
    .mul(bldgUniforms.uWeatheringIntensity);
  const deepRustCore = smoothstep(0.68, 0.92, rustField)
    .mul(rustAmount)
    .mul(bldgUniforms.uWeatheringIntensity);

  // 4. Vertical rainwater grime streaks & splashback dust along bottom shutter lip
  const streakN = mx_fractal_noise_float(vec2(horiz.mul(3.6), positionWorld.y.mul(0.45)), 3, 2.0, 0.5, 0.5).add(0.5);
  const grimeStreaks = smoothstep(0.44, 0.84, streakN).mul(0.36).mul(bldgUniforms.uWeatheringIntensity);
  const splashGrime = botZone.mul(mx_noise_float(worldUV.mul(5.2), 0.4, 0.6)).mul(0.32);

  // 5. Dynamic rain wetness (water films across vertical painted steel & pools near bottom)
  const metalWet = clamp(
    bldgUniforms.uBuildingWetness.mul(0.70).add(botZone.mul(0.34)).add(grimeStreaks.mul(0.22)),
    0.0,
    0.92
  );

  // Compose layered painted steel -> exposed galvanized zinc -> oxidized rust -> rain grime albedo
  const bareSteelCol = vec3(0.56, 0.58, 0.61).mul(rah.r.mul(0.25).add(0.82));
  const rustWarmCol = vec3(0.34, 0.16, 0.08);
  const rustDeepCol = vec3(0.16, 0.07, 0.04);
  const rustCol = mix(rustWarmCol, rustDeepCol, deepRustCore);

  let col = mix(baseCol, bareSteelCol, chipMask.mul(0.72));
  col = mix(col, col.mul(1.12), hWearBand.mul(0.35));
  col = mix(col, rustCol, clamp(rustMask, 0.0, 0.95));
  col = col.mul(float(1.0).sub(grimeStreaks.mul(0.40))).mul(float(1.0).sub(splashGrime));
  col = col.mul(mix(float(1.0), float(0.66), metalWet));

  // Physically accurate metalness: painted enamel (~0.55) -> chipped bare steel (0.90) -> oxidized rust (0.06)!
  const paintOrSteelMetal = mix(float(metalness), float(0.90), chipMask);
  const finalMetal = clamp(paintOrSteelMetal.mul(float(1.0).sub(rustMask.mul(0.92))), 0.04, 0.94);

  // Physically accurate roughness: bare steel scuffs (0.24) vs painted metal vs gritty porous rust (0.86)!
  const dryR = clamp(
    mix(rah.r.mul(0.42).add(roughnessBase * 0.58), float(0.26), chipMask)
      .add(rustMask.mul(0.40))
      .add(splashGrime.mul(0.25)),
    0.18,
    0.94
  );
  const wetR = clamp(dryR.mul(0.48), 0.12, 0.66);
  const finalRough = clamp(mix(dryR, wetR, metalWet).add(bldgUniforms.uMetalRoughnessBias), 0.10, 0.96);

  // Dielectric wet rainwater clearcoat sheen (strong on painted steel, dampened over rough rust!)
  mat.clearcoatNode = clamp(metalWet.mul(0.72).mul(float(1.0).sub(rustMask.mul(0.65))), 0.0, 0.78);
  mat.clearcoatRoughnessNode = clamp(mix(float(0.28), float(0.09), metalWet).add(rustMask.mul(0.30)), 0.08, 0.55);

  const nSample = texture(metalPBR.normalMap, uvCoord).xyz;
  mat.metalnessNode = finalMetal;
  mat.roughnessNode = finalRough;
  mat.normalNode = normalMap(nSample, vec2(1.25, 1.25).mul(bldgUniforms.uSurfaceDetail));
  mat.aoNode = rah.g.mul(float(1.0).sub(splashGrime.mul(0.4)));

  applyBuildingDebugTSL(mat, bldgUniforms, {
    albedo: col,
    packedNormal: nSample,
    roughness: finalRough,
    metalness: finalMetal,
    ao: rah.g,
    weatheringMask: clamp(rustMask.add(grimeStreaks).add(chipMask.mul(0.5)), 0.0, 1.0),
    wetnessMask: metalWet,
    worldUV: uvCoord
  });

  return mat;
}
