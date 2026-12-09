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
  mx_fractal_noise_float,
  mx_noise_float
} from 'three/tsl';

/**
 * TSL World-Space Weathered Architectural Material
 * Takes any photogrammetry PBR texture set (plaster, concrete, ceramic tile, shutter, dark wood, brick)
 * and layers physically motivated environmental aging:
 * - Ground capillary moisture & splashback darkening (y = 0..1.5m)
 * - Vertical rainwater streak staining down facades
 * - Subtle damp corner moss/grime near the bottom
 * - Weather-responsive wet gloss sheen during rain
 */
export function createWeatheredMaterial(pbrSet, wetnessUniforms, options = {}) {
  const {
    tint = 0xffffff,
    uvScale = [1, 1],
    roughnessBase = 0.84,
    metalness = 0.0,
    groundMoisture = 0.42,
    rainStreaks = 0.32,
    wetGloss = 0.35,
    normalScale = 1.0,
    useWorldTriplanar = false
  } = options;

  const { uWetness } = wetnessUniforms;

  const mat = new THREE.MeshStandardNodeMaterial({
    metalness,
    roughness: roughnessBase,
    envMapIntensity: 0.42
  });

  const uvCoord = useWorldTriplanar
    ? vec2(positionWorld.x.add(positionWorld.z), positionWorld.y).mul(vec2(uvScale[0], uvScale[1]))
    : uv().mul(vec2(uvScale[0], uvScale[1]));

  const tintColor = new THREE.Color(tint);
  const tintVec = vec3(tintColor.r, tintColor.g, tintColor.b);

  const texColor = texture(pbrSet.map, uvCoord).rgb.mul(tintVec);
  const texRough = texture(pbrSet.roughnessMap, uvCoord).r;

  // 1. Ground capillary dampness + street rain splashback (strongest near y = 0..1.35m)
  const heightFade = float(1.0).sub(smoothstep(0.05, 1.55, positionWorld.y));
  const splashNoise = mx_noise_float(vec2(positionWorld.x.add(positionWorld.z).mul(1.8), positionWorld.y.mul(2.4)), 0.35, 0.72);
  const dampBase = clamp(heightFade.mul(splashNoise).mul(groundMoisture).mul(uWetness.mul(0.7).add(0.45)), 0.0, 0.72);

  // 2. Vertical rainwater runoff streaks along X/Z wall columns
  const streakCol = mx_fractal_noise_float(
    vec2(positionWorld.x.add(positionWorld.z).mul(2.2), positionWorld.y.mul(0.28)),
    3, 2.0, 0.5, 0.5
  ).add(0.5);
  const streakMask = smoothstep(0.46, 0.85, streakCol).mul(rainStreaks);

  // 3. Subtle moss/algae tint in persistent lower crevices
  const mossNoise = mx_noise_float(positionWorld.xz.mul(1.4).add(vec2(13.2, -9.1)), 0.5, 0.5);
  const mossMask = heightFade.mul(smoothstep(0.58, 0.85, mossNoise)).mul(0.22);

  // 4. Weather-driven rain wetting across exposed facades
  const wallWet = clamp(uWetness.mul(wetGloss).add(dampBase.mul(0.65)).add(streakMask.mul(0.4)), 0.0, 0.82);

  let finalCol = texColor;
  finalCol = finalCol.mul(float(1.0).sub(streakMask.mul(0.45)));
  finalCol = finalCol.mul(float(1.0).sub(dampBase.mul(0.55)));
  finalCol = mix(finalCol, finalCol.mul(vec3(0.58, 0.68, 0.52)), mossMask);

  const baseR = clamp(texRough.mul(0.55).add(roughnessBase * 0.45), 0.12, 0.98);
  const finalRough = mix(baseR, clamp(baseR.mul(0.42), 0.14, 0.55), wallWet);

  mat.colorNode = finalCol;
  mat.roughnessNode = finalRough;

  if (pbrSet.normalMap) {
    mat.normalNode = normalMap(texture(pbrSet.normalMap, uvCoord), vec2(normalScale, normalScale));
  }
  if (pbrSet.aoMap) {
    mat.aoNode = texture(pbrSet.aoMap, uvCoord).r;
  }
  if (pbrSet.metalnessMap) {
    mat.metalnessNode = texture(pbrSet.metalnessMap, uvCoord).r.mul(Math.max(metalness, 0.7));
  }

  return mat;
}
