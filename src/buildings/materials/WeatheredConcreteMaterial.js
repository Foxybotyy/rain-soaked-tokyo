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
  floor,
  fract,
  mx_fractal_noise_float,
  mx_noise_float
} from 'three/tsl';

/**
 * Shared Building Debug Overlay TSL Helper (Section 39)
 * Cleanly switches any building TSL material into Base Color, Normals, Roughness, Metalness,
 * AO, Weathering Mask, Wetness Mask, or Texel Density Checker when uBldgDebugMode > 0!
 */
export function applyBuildingDebugTSL(material, bldgUniforms, {
  albedo,
  packedNormal,
  roughness,
  metalness,
  ao,
  weatheringMask,
  wetnessMask,
  worldUV
}) {
  const dm = bldgUniforms.uBldgDebugMode;
  const isDebug = smoothstep(0.5, 0.9, dm);

  const m1 = smoothstep(0.5, 0.9, dm).mul(float(1.0).sub(smoothstep(1.1, 1.5, dm))); // Base Color
  const m2 = smoothstep(1.5, 1.9, dm).mul(float(1.0).sub(smoothstep(2.1, 2.5, dm))); // Normals
  const m3 = smoothstep(2.5, 2.9, dm).mul(float(1.0).sub(smoothstep(3.1, 3.5, dm))); // Roughness
  const m4 = smoothstep(3.5, 3.9, dm).mul(float(1.0).sub(smoothstep(4.1, 4.5, dm))); // Metalness
  const m5 = smoothstep(4.5, 4.9, dm).mul(float(1.0).sub(smoothstep(5.1, 5.5, dm))); // AO
  const m6 = smoothstep(5.5, 5.9, dm).mul(float(1.0).sub(smoothstep(6.1, 6.5, dm))); // Weathering
  const m7 = smoothstep(6.5, 6.9, dm).mul(float(1.0).sub(smoothstep(7.1, 7.5, dm))); // Wetness
  const m8 = smoothstep(7.5, 7.9, dm).mul(float(1.0).sub(smoothstep(8.1, 8.5, dm))); // Texel Density

  // 1m x 1m world-space architectural texel checker pattern
  const chk = fract(floor(worldUV.x.mul(4.0)).add(floor(worldUV.y.mul(4.0))).mul(0.5)).mul(2.0);
  const texelCol = mix(vec3(0.14, 0.24, 0.42), vec3(0.84, 0.72, 0.36), chk);

  const dbg = albedo.mul(m1)
    .add(packedNormal.mul(m2))
    .add(vec3(roughness).mul(m3))
    .add(vec3(metalness).mul(m4))
    .add(vec3(ao).mul(m5))
    .add(mix(vec3(0.10, 0.12, 0.14), vec3(0.92, 0.44, 0.12), weatheringMask).mul(m6))
    .add(mix(vec3(0.16, 0.14, 0.12), vec3(0.14, 0.72, 0.98), wetnessMask).mul(m7))
    .add(texelCol.mul(m8));

  material.colorNode = mix(albedo, vec3(0.0), isDebug);
  material.emissiveNode = dbg.mul(isDebug);
}

/**
 * WeatheredConcreteMaterial — Multiscale TSL Photogrammetry Reinforced Japanese Concrete
 * Features:
 *  - Large-scale color & exposure variation + subtle construction joint grid
 *  - Medium-scale rainwater runoff streaks beneath rooflines/sills + ground capillary splashback (0..0.9m)
 *  - Localized damp corner moss/algae + subtle rust streaks below fixtures
 *  - Micro-scale pores & granular roughness (0.76-0.95 dry -> 0.36-0.58 rain-saturated, metalness 0, NEVER plastic!)
 *  - Awning/overhang rain-sheltering awareness (protected lower zones stay drier than exposed upper/curb edges!)
 */
export function createWeatheredConcreteMaterial(pbrSet, bldgUniforms, options = {}) {
  const {
    tint = 0x908e88,
    scale = 0.34,
    detailScale = 1.45,
    weathering = 1.0,
    roughnessMin = 0.38,
    roughnessMax = 0.94,
    awningShelterBand = false
  } = options;

  const mat = new THREE.MeshStandardNodeMaterial({
    metalness: 0.0,
    roughness: 0.86,
    envMapIntensity: 0.34
  });

  // World-space architectural triplanar-like wall coordinates (handles both X-facing and Z-facing alley walls cleanly!)
  const horiz = positionWorld.x.add(positionWorld.z);
  const worldUV = vec2(horiz, positionWorld.y);
  const uvMain = worldUV.mul(scale);
  const uvMicro = worldUV.mul(detailScale);

  const tintC = new THREE.Color(tint);
  const baseCol = texture(pbrSet.map, uvMain).rgb.mul(vec3(tintC.r, tintC.g, tintC.b));
  const rah = texture(pbrSet.packedRAH || pbrSet.roughnessMap, uvMain);
  const microRAH = texture(pbrSet.packedRAH || pbrSet.roughnessMap, uvMicro);

  const baseRough = mix(rah.r, microRAH.r, 0.32);
  const baseAO = rah.g;
  const microH = microRAH.b;

  // 1. Large-scale construction pour variation & subtle horizontal floor-slab form seams (every 3.05m!)
  const macroVar = mx_fractal_noise_float(worldUV.mul(0.14), 3, 2.0, 0.5, 0.18).add(0.92);
  const formSeam = float(1.0).sub(smoothstep(0.0, 0.035, abs(fract(positionWorld.y.div(3.05)).sub(0.5)).sub(0.475).abs()));

  // 2. Vertical rainwater runoff streaks beneath sills, roof parapets & wall mounts
  const streakBase = mx_fractal_noise_float(vec2(horiz.mul(2.15), positionWorld.y.mul(0.22)), 3, 2.05, 0.52, 0.5).add(0.5);
  const streakSharp = mx_noise_float(vec2(horiz.mul(5.8), positionWorld.y.mul(0.35)), 0.5, 0.5);
  const rainStreaks = smoothstep(0.42, 0.86, streakBase.mul(0.75).add(streakSharp.mul(0.35)))
    .mul(bldgUniforms.uWeatheringIntensity)
    .mul(weathering);

  // 3. Subtle hairline concrete cracks
  const crackRidge = abs(mx_noise_float(worldUV.mul(1.85).add(vec2(3.1, -5.2)), 1.0, 0.0));
  const hairlineCrack = float(1.0).sub(smoothstep(0.005, 0.018, crackRidge))
    .mul(smoothstep(0.48, 0.78, streakBase))
    .mul(bldgUniforms.uWeatheringIntensity)
    .mul(0.55);

  // 4. Ground capillary moisture + street rain splashback (strongest 0..0.95m!)
  const groundH = float(1.0).sub(smoothstep(0.05, 1.15, positionWorld.y));
  const splashN = mx_noise_float(vec2(horiz.mul(2.4), positionWorld.y.mul(3.0)), 0.35, 0.75);
  const groundMoisture = clamp(groundH.mul(splashN).mul(bldgUniforms.uConcreteMoisture).mul(weathering), 0.0, 0.85);

  // 5. Localized damp corner moss/algae near wet concrete foundation (y < 0.75m)
  const mossH = float(1.0).sub(smoothstep(0.0, 0.80, positionWorld.y));
  const mossN = mx_noise_float(worldUV.mul(1.9).add(vec2(19.3, -4.1)), 0.5, 0.5);
  const mossMask = mossH.mul(smoothstep(0.54, 0.84, mossN)).mul(bldgUniforms.uWeatheringIntensity).mul(0.32);

  // 6. Subtle localized rust runoff streaks under metal brackets (only occasional spots!)
  const rustSpot = smoothstep(0.74, 0.88, mx_noise_float(vec2(horiz.mul(1.4), positionWorld.y.mul(0.28)).add(vec2(41.2, 7.6)), 0.5, 0.5))
    .mul(rainStreaks)
    .mul(0.42);

  // 7. Dynamic rain exposure & awning sheltering (under-awning y=1.0..2.7 stays drier!)
  const shelterFactor = awningShelterBand
    ? float(1.0).sub(smoothstep(0.8, 1.3, positionWorld.y).mul(float(1.0).sub(smoothstep(2.5, 2.9, positionWorld.y))).mul(0.65))
    : float(1.0);

  const wallWet = clamp(
    bldgUniforms.uBuildingWetness.mul(0.58).mul(shelterFactor)
      .add(groundMoisture.mul(0.62))
      .add(rainStreaks.mul(0.35).mul(bldgUniforms.uBuildingWetness)),
    0.0,
    0.85
  );

  // Compose physically plausible weathered concrete albedo
  let col = baseCol.mul(macroVar);
  col = col.mul(float(1.0).sub(formSeam.mul(0.18)));
  col = col.mul(float(1.0).sub(hairlineCrack.mul(0.65)));
  col = col.mul(float(1.0).sub(rainStreaks.mul(0.38)));
  col = mix(col, col.mul(vec3(0.68, 0.38, 0.24)), rustSpot);
  col = mix(col, col.mul(vec3(0.52, 0.66, 0.44)), mossMask);
  // Concrete darkens naturally when wet without turning glossy black!
  col = col.mul(mix(float(1.0), float(0.54), wallWet));

  // Physically calibrated matte-to-damp concrete roughness (0.76-0.95 dry -> 0.36-0.58 wet, never plastic!)
  const dryR = clamp(baseRough.mul(0.32).add(0.66), 0.72, roughnessMax);
  const wetR = clamp(baseRough.mul(0.30).add(roughnessMin).sub(microH.mul(0.06)), roughnessMin, 0.64);
  const finalRough = mix(dryR, wetR, wallWet);

  // Blended macro + close-up micro pore normal map
  const nMain = texture(pbrSet.normalMap, uvMain).xyz.mul(2.0).sub(1.0);
  const nMicro = texture(pbrSet.normalMap, uvMicro).xyz.mul(2.0).sub(1.0);
  const nCombined = nMain.add(vec3(nMicro.x.mul(0.45), nMicro.y.mul(0.45), 0.0)).normalize();
  const packedNorm = nCombined.mul(0.5).add(0.5);

  mat.roughnessNode = finalRough;
  mat.normalNode = normalMap(packedNorm, vec2(0.95, 0.95).mul(bldgUniforms.uSurfaceDetail));
  mat.aoNode = baseAO.mul(float(1.0).sub(hairlineCrack.mul(0.5)));

  const totalWeathering = clamp(rainStreaks.mul(0.6).add(groundMoisture.mul(0.65)).add(mossMask).add(hairlineCrack), 0.0, 1.0);
  applyBuildingDebugTSL(mat, bldgUniforms, {
    albedo: col,
    packedNormal: packedNorm,
    roughness: finalRough,
    metalness: float(0.0),
    ao: baseAO,
    weatheringMask: totalWeathering,
    wetnessMask: wallWet,
    worldUV
  });

  return mat;
}
