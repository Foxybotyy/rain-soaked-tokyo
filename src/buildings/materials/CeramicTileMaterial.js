import * as THREE from 'three/webgpu';
import {
  vec2,
  vec3,
  float,
  texture,
  normalMap,
  positionWorld,
  normalWorld,
  mix,
  smoothstep,
  clamp,
  abs,
  floor,
  fract,
  sin,
  dot,
  mx_fractal_noise_float
} from 'three/tsl';
import { applyBuildingDebugTSL } from './WeatheredConcreteMaterial.js';

/**
 * CeramicTileMaterial — Authentic Japanese Exterior Rectangular Brick-Tile Facades
 * Adds seamless X/Z wall mapping, per-tile subtle kiln/glaze hue variation, deep damp grout contrast,
 * vertical rainwater runoff streaks, and crisp dielectric wet ceramic sheen (glaze gleams while grout stays matte!).
 */
export function createCeramicTileMaterial(tilePBR, bldgUniforms, options = {}) {
  const {
    tint = 0xa89d8f,
    scale = 0.72,
    weathering = 0.90
  } = options;

  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.02,
    roughness: 0.56,
    ior: 1.50,
    clearcoat: 0.0,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.56
  });

  const isZWall = smoothstep(0.45, 0.55, abs(normalWorld.z));
  const horiz = mix(positionWorld.z, positionWorld.x, isZWall);
  const worldUV = vec2(horiz, positionWorld.y);
  const uvMain = worldUV.mul(scale);

  const tintC = new THREE.Color(tint);
  const texCol = texture(tilePBR.map, uvMain).rgb.mul(vec3(tintC.r, tintC.g, tintC.b));
  const rah = texture(tilePBR.packedRAH || tilePBR.roughnessMap, uvMain);

  // Subtle per-tile kiln color variation (classic Japanese brick-tile facade character!)
  const tileCell = floor(worldUV.mul(vec2(5.2, 13.5)));
  const tileHash = fract(sin(dot(tileCell, vec2(127.1, 311.7))).mul(43758.5453));
  const tileTone = mix(float(0.84), float(1.14), tileHash);

  // Grout vs glazed tile face separation from packed height channel
  const isTileFace = smoothstep(0.26, 0.54, rah.b);

  // Ground splash + vertical rainwater runoff streaks
  const groundH = float(1.0).sub(smoothstep(0.05, 1.15, positionWorld.y));
  const streakN = mx_fractal_noise_float(vec2(horiz.mul(2.1), positionWorld.y.mul(0.24)), 3, 2.0, 0.5, 0.5).add(0.5);
  const streaks = smoothstep(0.44, 0.85, streakN).mul(weathering).mul(bldgUniforms.uWeatheringIntensity);

  const tileWet = clamp(
    bldgUniforms.uBuildingWetness.mul(0.72).add(groundH.mul(0.45)),
    0.0,
    0.92
  );

  let col = texCol.mul(tileTone);
  col = col.mul(mix(float(0.68), float(1.0), isTileFace));
  col = col.mul(float(1.0).sub(streaks.mul(0.38)));
  col = col.mul(float(1.0).sub(groundH.mul(0.36).mul(bldgUniforms.uConcreteMoisture)));
  col = col.mul(mix(float(1.0), float(0.64), tileWet));

  // Glazed tile faces catch sharp wet specular highlights (~0.16-0.30); recessed mortar stays rough matte (~0.85)!
  const faceRough = mix(clamp(rah.r.mul(0.52).add(0.24), 0.22, 0.68), float(0.16), tileWet.mul(0.80));
  const groutRough = mix(float(0.90), float(0.72), tileWet);
  const finalRough = mix(groutRough, faceRough, isTileFace);

  mat.clearcoatNode = isTileFace.mul(smoothstep(0.20, 0.85, tileWet)).mul(0.62);
  mat.clearcoatRoughnessNode = mix(float(0.30), float(0.11), tileWet);

  const nSample = texture(tilePBR.normalMap, uvMain).xyz;
  mat.roughnessNode = finalRough;
  mat.normalNode = normalMap(nSample, vec2(1.55, 1.55).mul(bldgUniforms.uSurfaceDetail));
  mat.aoNode = rah.g.mul(mix(float(0.62), float(1.0), isTileFace));

  applyBuildingDebugTSL(mat, bldgUniforms, {
    albedo: col,
    packedNormal: nSample,
    roughness: finalRough,
    metalness: float(0.02),
    ao: rah.g,
    weatheringMask: clamp(streaks.add(groundH.mul(0.6)), 0.0, 1.0),
    wetnessMask: tileWet,
    worldUV
  });

  return mat;
}
