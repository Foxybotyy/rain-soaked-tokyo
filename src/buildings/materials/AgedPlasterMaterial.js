import * as THREE from 'three/webgpu';
import {
  vec2,
  vec3,
  float,
  texture,
  normalMap,
  positionWorld,
  mix,
  smoothstep,
  clamp,
  abs,
  mx_fractal_noise_float,
  mx_noise_float
} from 'three/tsl';
import { applyBuildingDebugTSL } from './WeatheredConcreteMaterial.js';

/**
 * AgedPlasterMaterial — Multiscale TSL Aging Painted Japanese Plaster Wall (Section 8)
 * Features:
 *  - Faded cream / warm-beige paint with subtle renovation patch tonal differences
 *  - Hairline plaster stress cracks
 *  - Localized damp peeling / chipped plaster patches ONLY in realistic high-moisture zones
 *    (ground splashback, below window sills, near drainage pipes) revealing underlying darker concrete substrate!
 *  - Remains predominantly diffuse even when damp (roughness 0.80-0.96 dry -> 0.54-0.74 damp, never shiny plastic!)
 */
export function createAgedPlasterMaterial(plasterPBR, damagedPBR, bldgUniforms, options = {}) {
  const {
    paintTint = 0xd2cabd,
    substrateTint = 0x6f6c66,
    scale = 0.24,
    peelAmount = 0.45,
    weathering = 0.92,
    awningShelterBand = true
  } = options;

  const mat = new THREE.MeshStandardNodeMaterial({
    metalness: 0.0,
    roughness: 0.90,
    envMapIntensity: 0.26
  });

  const horiz = positionWorld.x.add(positionWorld.z);
  const worldUV = vec2(horiz, positionWorld.y);
  const uvMain = worldUV.mul(scale);
  const uvDetail = worldUV.mul(scale * 3.4);

  const pTint = new THREE.Color(paintTint);
  const sTint = new THREE.Color(substrateTint);

  const paintBase = texture(plasterPBR.map, uvMain).rgb.mul(vec3(pTint.r, pTint.g, pTint.b));
  const paintRAH = texture(plasterPBR.packedRAH || plasterPBR.roughnessMap, uvMain);

  const subBase = texture(damagedPBR.map, uvMain.mul(1.35)).rgb.mul(vec3(sTint.r, sTint.g, sTint.b));
  const subRAH = texture(damagedPBR.packedRAH || damagedPBR.roughnessMap, uvMain.mul(1.35));

  // Broad faded paint & minor renovation patch hue shifts
  const fadeN = mx_fractal_noise_float(worldUV.mul(0.16).add(vec2(8.4, -3.1)), 3, 2.0, 0.5, 0.16).add(0.92);

  // Environmentally driven deterioration zones (strongest near ground 0..1.1m and vertical rain-drip streaks!)
  const groundZone = float(1.0).sub(smoothstep(0.08, 1.25, positionWorld.y));
  const streakN = mx_fractal_noise_float(vec2(horiz.mul(2.0), positionWorld.y.mul(0.24)), 3, 2.0, 0.52, 0.5).add(0.5);
  const rainStreaks = smoothstep(0.46, 0.88, streakN).mul(bldgUniforms.uWeatheringIntensity).mul(weathering);

  // Localized chipped/peeling plaster patches revealing concrete substrate (kept tasteful — inhabited, NOT ruined!)
  const chipNoise = mx_fractal_noise_float(worldUV.mul(1.35).add(vec2(-12.7, 5.4)), 4, 2.1, 0.55, 0.5).add(0.5);
  const dampVuln = clamp(groundZone.mul(0.85).add(rainStreaks.mul(0.45)), 0.0, 1.0);
  const peelMask = smoothstep(float(0.76).sub(peelAmount * 0.18), float(0.86).sub(peelAmount * 0.14), chipNoise.mul(dampVuln.mul(0.65).add(0.38)))
    .mul(bldgUniforms.uWeatheringIntensity);

  // Hairline plaster cracking
  const crackN = abs(mx_noise_float(worldUV.mul(2.1).add(vec2(6.2, 11.4)), 1.0, 0.0));
  const hairline = float(1.0).sub(smoothstep(0.004, 0.015, crackN)).mul(smoothstep(0.45, 0.78, chipNoise)).mul(0.48).mul(bldgUniforms.uWeatheringIntensity);

  // Awning sheltering keeps storefront upper-transom plaster noticeably drier than exposed 2nd floor!
  const shelterFactor = awningShelterBand
    ? float(1.0).sub(smoothstep(1.2, 1.8, positionWorld.y).mul(float(1.0).sub(smoothstep(2.6, 3.05, positionWorld.y))).mul(0.72))
    : float(1.0);

  const absorbNoise = mx_noise_float(worldUV.mul(0.85), 0.35, 0.75);
  const wallWet = clamp(
    bldgUniforms.uBuildingWetness.mul(0.52).mul(shelterFactor).mul(absorbNoise)
      .add(groundZone.mul(0.58).mul(bldgUniforms.uConcreteMoisture))
      .add(rainStreaks.mul(0.32).mul(bldgUniforms.uBuildingWetness)),
    0.0,
    0.82
  );

  let col = mix(paintBase.mul(fadeN), subBase, peelMask.mul(0.88));
  col = col.mul(float(1.0).sub(hairline.mul(0.55)));
  col = col.mul(float(1.0).sub(rainStreaks.mul(0.30)));
  // Irregular moisture absorption darkening in wet plaster
  col = col.mul(mix(float(1.0), float(0.62), wallWet));

  // Plaster stays naturally matte/diffuse (never wet glossy plastic!)
  const dryR = clamp(mix(paintRAH.r, subRAH.r, peelMask).mul(0.28).add(0.72), 0.78, 0.96);
  const wetR = clamp(dryR.mul(0.74), 0.52, 0.80);
  const finalRough = mix(dryR, wetR, wallWet);

  // Subtle height step & detail grain normal map
  const nPaint = texture(plasterPBR.normalMap, uvMain).xyz.mul(2.0).sub(1.0);
  const nSub = texture(damagedPBR.normalMap, uvMain.mul(1.35)).xyz.mul(2.0).sub(1.0);
  const nMicro = texture(plasterPBR.normalMap, uvDetail).xyz.mul(2.0).sub(1.0);
  const nComb = mix(nPaint, nSub, peelMask).add(vec3(nMicro.x.mul(0.32), nMicro.y.mul(0.32), 0.0)).normalize();
  const packedNorm = nComb.mul(0.5).add(0.5);

  const aoVal = mix(paintRAH.g, subRAH.g, peelMask).mul(float(1.0).sub(hairline.mul(0.45)));

  mat.roughnessNode = finalRough;
  mat.normalNode = normalMap(packedNorm, vec2(0.72, 0.72).mul(bldgUniforms.uSurfaceDetail));
  mat.aoNode = aoVal;

  applyBuildingDebugTSL(mat, bldgUniforms, {
    albedo: col,
    packedNormal: packedNorm,
    roughness: finalRough,
    metalness: float(0.0),
    ao: aoVal,
    weatheringMask: clamp(peelMask.add(rainStreaks.mul(0.65)).add(hairline), 0.0, 1.0),
    wetnessMask: wallWet,
    worldUV
  });

  return mat;
}
