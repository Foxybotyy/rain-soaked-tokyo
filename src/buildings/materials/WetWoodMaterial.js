import * as THREE from 'three/webgpu';
import {
  vec2,
  vec3,
  float,
  texture,
  normalMap,
  positionWorld,
  uv,
  mix,
  smoothstep,
  clamp,
  mx_noise_float
} from 'three/tsl';
import { applyBuildingDebugTSL } from './WeatheredConcreteMaterial.js';

/**
 * WetWoodMaterial — Directional High-Res Japanese Timber Storefront Material (Section 14)
 * Preserves authentic wood grain direction via component UVs, introduces darkened rain splash
 * moisture near lower 0.55m door kicks & thresholds, and retains crisp wood grain under wet sheen!
 */
export function createWetWoodMaterial(woodPBR, bldgUniforms, options = {}) {
  const {
    tint = 0x5c3c24,
    uvScale = [1.0, 1.0],
    roughnessBase = 0.68,
    wetnessBias = 0.65
  } = options;

  const mat = new THREE.MeshStandardNodeMaterial({
    metalness: 0.0,
    roughness: roughnessBase,
    envMapIntensity: 0.40
  });

  const uvCoord = uv().mul(vec2(uvScale[0], uvScale[1]));
  const tintC = new THREE.Color(tint);
  const texCol = texture(woodPBR.map, uvCoord).rgb.mul(vec3(tintC.r, tintC.g, tintC.b));
  const rah = texture(woodPBR.packedRAH || woodPBR.roughnessMap, uvCoord);

  // Subtle plank-to-plank age variation + moisture wicking near lower 0.65m door base!
  const lowerSplash = float(1.0).sub(smoothstep(0.04, 0.72, positionWorld.y));
  const grainVar = mx_noise_float(positionWorld.xz.mul(2.6), 0.16, 0.96);

  const woodWet = clamp(
    bldgUniforms.uBuildingWetness.mul(0.55).mul(wetnessBias)
      .add(lowerSplash.mul(0.65).mul(bldgUniforms.uConcreteMoisture)),
    0.0,
    0.88
  );

  // Darken lower wet wood naturally (water darkens timber grain without turning it into glossy plastic!)
  const col = texCol.mul(grainVar).mul(mix(float(1.0), float(0.46), woodWet));

  // Wet wood develops soft irregular grain-aligned sheen (0.28..0.52), dry wood ~0.62..0.84
  const dryR = clamp(rah.r.mul(0.45).add(roughnessBase * 0.55), 0.45, 0.90);
  const wetR = clamp(dryR.mul(0.52), 0.24, 0.58);
  const finalRough = mix(dryR, wetR, woodWet);

  const nSample = texture(woodPBR.normalMap, uvCoord).xyz;
  mat.roughnessNode = finalRough;
  mat.normalNode = normalMap(nSample, vec2(1.05, 1.05).mul(bldgUniforms.uSurfaceDetail));
  mat.aoNode = rah.g;

  applyBuildingDebugTSL(mat, bldgUniforms, {
    albedo: col,
    packedNormal: nSample,
    roughness: finalRough,
    metalness: float(0.0),
    ao: rah.g,
    weatheringMask: lowerSplash,
    wetnessMask: woodWet,
    worldUV: uvCoord
  });

  return mat;
}
