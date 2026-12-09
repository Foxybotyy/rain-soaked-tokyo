import * as THREE from 'three/webgpu';
import {
  vec2,
  vec3,
  float,
  texture,
  normalMap,
  positionWorld,
  normalWorld,
  cameraPosition,
  screenUV,
  mix,
  smoothstep,
  clamp,
  dot,
  normalize,
  pow,
  abs,
  mx_fractal_noise_float,
  mx_noise_float
} from 'three/tsl';
import { computePuddleMaskTSL, computeRainRipplesTSL } from './PuddleMaterial.js';

/**
 * HERO ULTRA-REALISTIC WET TOKYO ASPHALT TSL MATERIAL (Photorealism Pass)
 * - Uses roadReflector DIRECTLY (no .clone()) so ReflectorBaseNode updates live planar reflections every frame!
 * - Blends mip level + UV distortion seamlessly per-pixel between:
 *     * Crisp rain-rippled puddles (mip 0.35, subtle concentric ripple waves)
 *     * Broken, grainy, vertically streaked wet charcoal asphalt (mip 2.0..3.6, aggregate micro-stone perturbation)
 * - Deep darkened wet Tokyo asphalt binder across the whole street matching real night street photography!
 */
export function createWetAsphaltMaterial(assetManager, roadReflector, wetnessUniforms) {
  const { uWetness, uPuddleLevel, uRippleStrength, uRippleRate, uWind } = wetnessUniforms;

  const aspA = assetManager.pbrSets.get('asphalt_02|1x1');
  const aspB = assetManager.pbrSets.get('asphalt_04|1x1');

  const material = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.0,
    ior: 1.333,
    roughness: 0.35,
    envMapIntensity: 0.48
  });

  const worldXZ = positionWorld.xz;

  // Anti-tiling world-space UVs (prime scale ratios + rotated secondary layer + close-up fine stone grain)
  const uvMain = worldXZ.mul(0.45);
  const rotUV = vec2(
    worldXZ.x.mul(0.866).sub(worldXZ.y.mul(0.5)),
    worldXZ.x.mul(0.5).add(worldXZ.y.mul(0.866))
  ).mul(0.33);
  const uvDetail = worldXZ.mul(1.95);

  const macroBlend = mx_fractal_noise_float(worldXZ.mul(0.15), 3, 2.0, 0.5, 0.5).add(0.5);
  const macroTone = mx_fractal_noise_float(worldXZ.mul(0.09).add(vec2(41.2, -13.7)), 3, 2.0, 0.5, 0.24).add(0.86);

  const colA = texture(aspA.map, uvMain).rgb;
  const colB = texture(aspB.map, rotUV).rgb;
  const colDetail = texture(aspA.map, uvDetail).rgb;
  const baseAlbedo = mix(colA, colB, clamp(macroBlend, 0.0, 1.0))
    .mul(mix(vec3(0.82), colDetail.mul(1.38), 0.38))
    .mul(macroTone);

  const roughA = texture(aspA.roughnessMap, uvMain).r;
  const roughB = texture(aspB.roughnessMap, rotUV).r;
  const roughDetail = texture(aspA.roughnessMap, uvDetail).r;
  const baseRough = mix(roughA, roughB, clamp(macroBlend, 0.0, 1.0)).mul(0.65).add(roughDetail.mul(0.35));

  const aoVal = aspA.aoMap ? texture(aspA.aoMap, uvMain).r : float(1.0);

  // Subtle repaired asphalt utility trench patches
  const patchNoise = mx_noise_float(worldXZ.mul(vec2(0.48, 0.20)).add(vec2(7.3, 2.1)), 0.5, 0.5);
  const repairPatch = smoothstep(0.66, 0.72, patchNoise);

  // Gutter sediment / damp grime near curb edges
  const gutterDirt = smoothstep(2.05, 2.48, abs(worldXZ.x));

  // Worn Japanese white painted road sideline stripes at x = ±2.05m (width ~0.13m)
  const distToLine = abs(abs(worldXZ.x).sub(2.04));
  const lineEdge = float(1.0).sub(smoothstep(0.056, 0.072, distToLine));
  const paintWear = mx_fractal_noise_float(worldXZ.mul(vec2(2.6, 0.90)), 4, 2.1, 0.52, 0.5).add(0.50);
  const paintChip = smoothstep(0.30, 0.60, paintWear.mul(aoVal.mul(0.75).add(0.35)));
  const alleyGap1 = smoothstep(1.3, 1.9, abs(worldXZ.y.add(18.75)));
  const alleyGap2 = smoothstep(1.3, 1.9, abs(worldXZ.y.add(39.25)));
  const alleyGap3 = smoothstep(1.3, 1.9, abs(worldXZ.y.add(57.25)));
  const onMainRoad = float(1.0).sub(smoothstep(2.35, 2.65, abs(worldXZ.x)));
  const whiteLineMask = lineEdge.mul(paintChip).mul(alleyGap1).mul(alleyGap2).mul(alleyGap3).mul(onMainRoad);

  // Standing water puddle mask & animated concentric raindrop ripples
  const puddleMask = computePuddleMaskTSL(worldXZ, uWetness, uPuddleLevel);
  const rippleSlope = computeRainRipplesTSL(worldXZ, uRippleStrength, uRippleRate, uWind);

  // Continuous dampness gradient across entire road (after rain, ALL asphalt is dark & wet!)
  const dampField = clamp(
    uWetness.mul(0.95).add(puddleMask.mul(0.28)).add(macroBlend.mul(0.20).sub(0.10)),
    0.0,
    1.0
  );
  const tireTrack = clamp(float(1.0).sub(abs(abs(worldXZ.x).sub(0.86)).div(0.52)), 0.0, 1.0);

  // Base color assembly
  let surfaceColor = baseAlbedo.mul(mix(float(1.0), float(0.64), repairPatch));
  surfaceColor = mix(surfaceColor, surfaceColor.mul(vec3(0.58, 0.55, 0.50)), gutterDirt.mul(0.45));
  const wornPaintColor = vec3(0.72, 0.71, 0.67).mul(aoVal.mul(0.45).add(0.58));
  surfaceColor = mix(surfaceColor, wornPaintColor, whiteLineMask.mul(0.84));

  // Deep realistic wet Tokyo asphalt darkening (keeps road cohesive dark charcoal instead of pale grey!)
  const wetDarken = mix(float(0.85), float(0.26), clamp(dampField, 0.0, 1.0));
  const finalAlbedo = mix(
    surfaceColor.mul(wetDarken),
    surfaceColor.mul(vec3(0.15, 0.16, 0.18)),
    puddleMask.mul(0.65)
  );

  // Physical roughness across dry -> damp -> saturated -> standing water
  const dryRough = clamp(baseRough.mul(0.42).add(0.54), 0.72, 0.94);
  const wetAspRough = clamp(baseRough.mul(0.32).add(0.17).sub(tireTrack.mul(0.05)), 0.16, 0.46);
  const paintRough = mix(mix(dryRough, wetAspRough, dampField), float(0.24), whiteLineMask.mul(dampField));
  const finalRoughness = mix(paintRough, float(0.038), puddleMask);

  // High-frequency granular stone aggregate normal map + flattened rippled puddle water normal
  const normA = texture(aspA.normalMap, uvMain).xyz.mul(2.0).sub(1.0);
  const normB = texture(aspB.normalMap, rotUV).xyz.mul(2.0).sub(1.0);
  const normDet = texture(aspA.normalMap, uvDetail).xyz.mul(2.0).sub(1.0);
  const aspNorm = normalize(
    mix(normA, normB, clamp(macroBlend, 0.0, 1.0))
      .add(vec3(normDet.x.mul(0.78), normDet.y.mul(0.78), 0.0))
  );

  const waterNorm = normalize(vec3(rippleSlope.x.mul(0.45), rippleSlope.y.mul(0.45), 1.0));
  const combinedTangentNorm = normalize(mix(aspNorm, waterNorm, puddleMask.mul(0.92)));
  const packedNorm = combinedTangentNorm.mul(0.5).add(0.5);

  material.colorNode = finalAlbedo;
  material.roughnessNode = finalRoughness;
  material.normalNode = normalMap(packedNorm, vec2(1.75, 1.75));
  material.aoNode = aoVal;

  // =========================================================================
  // LIVE NATIVE WEBGPU PLANAR REFLECTIONS (Using roadReflector DIRECTLY!)
  // =========================================================================
  if (roadReflector) {
    const viewDir = normalize(cameraPosition.sub(positionWorld));
    const nDotV = clamp(dot(normalWorld, viewDir), 0.02, 1.0);

    // Physical Fresnel for water (IOR 1.333 => F0 ~0.02, boosted gently at near grazing angles for night photography)
    const fresnelWater = float(0.16).add(float(0.84).mul(pow(float(1.0).sub(nDotV), 3.4)));
    // Grainy rough wet asphalt grazing reflection response
    const fresnelAsphalt = float(0.06).add(float(0.68).mul(pow(float(1.0).sub(nDotV), 2.5)));

    // 1) Crisp ripple-distorted UV offset inside standing water puddles (subtle water texture so never sterile mirror!)
    const puddleDistort = rippleSlope.mul(vec2(0.024, 0.036))
      .add(aspNorm.xy.mul(vec2(0.0045, 0.0075)));

    // 2) Broken, grainy, vertically elongated UV distortion on damp aggregate asphalt!
    const grainDistort = vec2(
      aspNorm.x.mul(0.026).add(normDet.x.mul(0.022)),
      aspNorm.y.mul(0.062).add(normDet.y.mul(0.048))
    );

    // Blend distortion & mipmap blur level continuously per pixel on the LIVE roadReflector!
    const finalDistort = mix(grainDistort, puddleDistort, puddleMask);
    const finalUV = clamp(screenUV.flipX().add(finalDistort), vec2(0.002), vec2(0.998));

    const asphaltMip = mix(float(3.4), float(1.60), clamp(dampField.mul(0.85).add(tireTrack.mul(0.25)), 0.0, 1.0));
    const puddleMip = float(0.55).add(uRippleStrength.mul(0.45));

    roadReflector.uvNode = finalUV;
    roadReflector.levelNode = mix(asphaltMip, puddleMip, puddleMask);

    // Micro-aggregate specular breakup so damp asphalt looks grainy & photographic (NEVER flat glass!)
    const microSparkle = clamp(float(0.66).add(normDet.x.mul(0.62)).add(normDet.y.mul(0.42)).sub(baseRough.mul(0.24)), 0.24, 1.32);

    const camDist = cameraPosition.sub(positionWorld).length();
    const distFade = float(1.0).sub(smoothstep(70.0, 145.0, camDist)).mul(0.85).add(0.15);

    const wetAsphaltWeight = smoothstep(0.15, 0.88, dampField)
      .mul(fresnelAsphalt)
      .mul(microSparkle)
      .mul(float(1.0).sub(whiteLineMask.mul(0.55)))
      .mul(0.62);

    const puddleWeight = fresnelWater.mul(0.76);
    const reflStrength = mix(wetAsphaltWeight, puddleWeight, puddleMask).mul(distFade);

    // Subtle warm/cool reflection clarity directly from the live reflected Tokyo street!
    material.emissiveNode = roadReflector.rgb.mul(reflStrength);
  }

  return material;
}
