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
  mx_fractal_noise_float,
  mx_noise_float
} from 'three/tsl';
import { applyBuildingDebugTSL } from './WeatheredConcreteMaterial.js';

/**
 * BrickWallMaterial — Photogrammetry-Grade Wet Japanese Showa-Era Masonry Brick TSL Shader
 *
 * Calibrated to real-world Japanese brick proportions (210mm x 60mm courses) using world-space
 * triplanar-aware wall coordinates so bricks align identically around corners and alleys.
 *
 * Features:
 *  - Accurate brick-face vs recessed-mortar separation via packed height & AO channels
 *  - Per-brick staggered running-bond kiln hue variation (burnt terracotta, dark clinker, aged umber)
 *  - Deep weathered grey-brown mortar joints with crevice occlusion & rainwater darkening
 *  - High-relief UDN normal blending (macro mortar relief + fine clay surface pores)
 *  - Crisp dielectric wet sheen on brick faces (clearcoat + lower roughness) vs rough matte mortar
 *  - Subtle chalky salt efflorescence streaks + ground-level capillary dampness & mortar moss
 *
 * Texture budget: ONLY 3 sampled textures (map, normalMap, packedRAH).
 */
export function createBrickWallMaterial(brickPBR, bldgUniforms, options = {}) {
  const {
    brickTint = 0x8e4c36,    // Authentic aged Tokyo burnt terracotta / reddish-brown clay brick
    mortarTint = 0x5c5750,   // Weathered cool urban grey-taupe mortar
    scale = 1.42,            // 8 courses/tile -> ~7cm/course = true Japanese brick masonry scale!
    weathering = 1.0,
    awningShelterBand = false
  } = options;

  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.0,
    roughness: 0.78,
    ior: 1.48,
    clearcoat: 0.0,
    clearcoatRoughness: 0.24,
    envMapIntensity: 0.56
  });

  // Seamless world-space masonry coordinates (wraps cleanly across X-facing street & Z-facing alley walls!)
  const isZWall = smoothstep(0.45, 0.55, abs(normalWorld.z));
  const horiz = mix(positionWorld.z, positionWorld.x, isZWall);
  const worldUV = vec2(horiz, positionWorld.y);

  const uvBrick = worldUV.mul(scale);
  const uvMicro = worldUV.mul(scale * 3.15).add(vec2(4.7, -2.9));

  const rawAlbedo = texture(brickPBR.map, uvBrick).rgb;
  const rah = texture(brickPBR.packedRAH || brickPBR.roughnessMap, uvBrick);
  const microRAH = texture(brickPBR.packedRAH || brickPBR.roughnessMap, uvMicro);

  const baseRough = mix(rah.r, microRAH.r, 0.35);
  const baseAO = rah.g;
  const heightVal = rah.b;

  // Separate raised clay brick faces from deeply recessed mortar joints via scanned heightmap!
  const isBrickFace = smoothstep(0.30, 0.54, heightVal);
  const mortarMask = float(1.0).sub(isBrickFace);

  // Per-brick staggered kiln-firing variation (breaks repetition across large facades!)
  const courseIdx = floor(uvBrick.y.mul(8.0));
  const stagger = fract(courseIdx.mul(0.5));
  const brickColIdx = floor(uvBrick.x.mul(3.4).add(stagger));
  const brickCell = vec2(brickColIdx, courseIdx);
  const hashA = fract(sin(dot(brickCell, vec2(127.1, 311.7))).mul(43758.5453));
  const hashB = fract(sin(dot(brickCell, vec2(269.5, 183.3))).mul(43758.5453));

  // Shift individual kiln-fired bricks between smoked clinker, rich terracotta & warm aged ochre
  const bTintC = new THREE.Color(brickTint);
  const mTintC = new THREE.Color(mortarTint);
  const kilnHue = mix(
    vec3(0.68, 0.62, 0.58), // dark soot-kissed clinker brick
    vec3(1.16, 0.94, 0.82), // richer kiln-fired terracotta brick
    hashA
  );
  const kilnTone = mix(float(0.76), float(1.18), hashB);

  const brickColor = rawAlbedo.mul(vec3(bTintC.r, bTintC.g, bTintC.b)).mul(kilnHue).mul(kilnTone);
  // Keep mortar joints subtly desatured cool urban grey-taupe & darkened in deep crevices
  const mortarLuma = dot(rawAlbedo, vec3(0.30, 0.59, 0.11));
  const mortarColor = vec3(mortarLuma).mul(vec3(mTintC.r, mTintC.g, mTintC.b)).mul(mix(float(0.62), float(1.0), baseAO));

  let col = mix(mortarColor, brickColor, isBrickFace);

  // 1. Macro urban soot & exposure blotches across facade
  const macroVar = mx_fractal_noise_float(worldUV.mul(0.24), 3, 2.0, 0.5, 0.24).add(0.90);
  col = col.mul(macroVar);

  // 2. Vertical rainwater runoff grime streaks running down brick walls from sills & rooflines
  const streakBase = mx_fractal_noise_float(vec2(horiz.mul(2.3), positionWorld.y.mul(0.26)), 3, 2.05, 0.52, 0.5).add(0.5);
  const streakFine = mx_noise_float(vec2(horiz.mul(6.2), positionWorld.y.mul(0.40)), 0.5, 0.5);
  const rainStreaks = smoothstep(0.44, 0.86, streakBase.mul(0.72).add(streakFine.mul(0.36)))
    .mul(bldgUniforms.uWeatheringIntensity)
    .mul(weathering);
  col = col.mul(float(1.0).sub(rainStreaks.mul(0.44)));

  // 3. Authentic white chalky mineral efflorescence subtly leaching out along damp mortar seams
  const effNoise = mx_fractal_noise_float(vec2(horiz.mul(1.8), positionWorld.y.mul(0.65)).add(vec2(18.4, -7.2)), 3, 2.0, 0.5, 0.5).add(0.5);
  const effMask = smoothstep(0.68, 0.88, effNoise)
    .mul(mortarMask.mul(0.65).add(0.35))
    .mul(smoothstep(0.6, 2.5, positionWorld.y))
    .mul(bldgUniforms.uWeatheringIntensity)
    .mul(0.24);
  col = mix(col, vec3(0.64, 0.63, 0.59), effMask);

  // 4. Ground capillary dampness, splashback dirt & mossy lower mortar seams (0..1.15m)
  const groundH = float(1.0).sub(smoothstep(0.05, 1.25, positionWorld.y));
  const splashN = mx_noise_float(vec2(horiz.mul(2.8), positionWorld.y.mul(3.2)), 0.35, 0.72);
  const groundMoisture = clamp(groundH.mul(splashN).mul(bldgUniforms.uConcreteMoisture).mul(weathering), 0.0, 0.88);

  const mossN = mx_noise_float(worldUV.mul(2.6).add(vec2(-11.2, 5.4)), 0.5, 0.5);
  const mossMask = groundH.mul(smoothstep(0.46, 0.78, mossN))
    .mul(mortarMask.mul(0.75).add(0.25)) // Moss hugs damp recessed mortar crevices!
    .mul(bldgUniforms.uWeatheringIntensity)
    .mul(0.48);
  col = mix(col, col.mul(vec3(0.42, 0.62, 0.34)), mossMask);

  // 5. Dynamic rain wetness with optional storefront awning shelter contrast
  const shelterFactor = awningShelterBand
    ? float(1.0).sub(smoothstep(0.8, 1.3, positionWorld.y).mul(float(1.0).sub(smoothstep(2.5, 2.9, positionWorld.y))).mul(0.68))
    : float(1.0);

  const wallWet = clamp(
    bldgUniforms.uBuildingWetness.mul(0.68).mul(shelterFactor)
      .add(groundMoisture.mul(0.64))
      .add(rainStreaks.mul(0.32).mul(bldgUniforms.uBuildingWetness)),
    0.0,
    0.92
  );

  // Wet kiln brick deepens into rich saturated dark terracotta; wet mortar turns deep charcoal-brown!
  col = col.mul(mix(float(1.0), float(0.48), wallWet));

  // Physically based roughness contrast:
  // Semi-vitrified clay bricks catch crisp damp specular glints (0.24..0.44); sandy mortar stays rough matte (0.78..0.95)!
  const brickDryR = clamp(baseRough.mul(0.34).add(0.58), 0.56, 0.88);
  const brickWetR = clamp(baseRough.mul(0.24).add(0.20), 0.20, 0.48);
  const brickRough = mix(brickDryR, brickWetR, wallWet);
  const mortarRough = mix(float(0.92), float(0.76), wallWet);
  const finalRough = mix(mortarRough, brickRough, isBrickFace);

  // Subtle dielectric water sheen ONLY on wet raised brick faces (never glossy mortar!)
  mat.clearcoatNode = isBrickFace.mul(smoothstep(0.25, 0.88, wallWet)).mul(0.52);
  mat.clearcoatRoughnessNode = mix(float(0.36), float(0.16), wallWet);

  // High-relief UDN normal blending (deep mortar grooves + crisp micro clay roughness!)
  const nMacro = texture(brickPBR.normalMap, uvBrick).xyz.mul(2.0).sub(1.0);
  const nMicro = texture(brickPBR.normalMap, uvMicro).xyz.mul(2.0).sub(1.0);
  const nBlended = nMacro.add(vec3(nMicro.x.mul(0.38), nMicro.y.mul(0.38), 0.0)).normalize();
  const packedNorm = nBlended.mul(0.5).add(0.5);

  mat.roughnessNode = finalRough;
  mat.normalNode = normalMap(packedNorm, vec2(1.85, 1.85).mul(bldgUniforms.uSurfaceDetail));
  mat.aoNode = baseAO.mul(mix(float(0.58), float(1.0), isBrickFace));

  const totalWeathering = clamp(rainStreaks.mul(0.6).add(groundMoisture.mul(0.65)).add(mossMask).add(effMask), 0.0, 1.0);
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
