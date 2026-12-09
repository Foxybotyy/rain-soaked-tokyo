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
  max,
  mx_fractal_noise_float,
  mx_noise_float
} from 'three/tsl';
import { ROAD_FIELD_BOUNDS } from './RoadDamageSystem.js';
import { evaluatePuddleAndWetnessTSL } from './PuddleMaterial.js';

/**
 * AsphaltMaterial — Ultra-Realistic Multiscale 4K Photogrammetry WebGPU TSL Wet Asphalt Shader
 *
 * Engineered strictly within WebGPU's universal 16-texture-per-fragment-stage limit via channel-packed
 * 4K Roughness+AO+Height maps (packed_rah.jpg) — total 9 material texture bindings!
 *
 * Combines:
 *  - Macro scale (5–20m): broad asphalt tone shifts, resurfaced patches, vehicle wheel-track wear, wetness pools
 *  - Medium scale (0.2–2m): 4K asphalt_02 + 37° rotated 4K asphalt_04 anti-tiled blend, multi-gen repair patches,
 *    glossy dark bitumen perimeter seals, 2-scale branching cracks, worn chipped Japanese white sidelines
 *  - Micro scale (1–20mm): distance-faded high-frequency 4K aggregate stone/pore detail (0.55m tile -> sub-mm at 30cm!)
 *  - 5 physical dielectric moisture states (Dry -> Damp -> Saturated -> Thin Film -> Standing Puddle, IOR 1.333, metalness 0)
 *  - Multi-tap live vertical grazing-angle anisotropic planar reflection kernel (sharp rippled puddles + grainy stretched streaks!)
 *  - Built-in developer-only visualization modes (`uDebugMode = 0..11`)!
 */
export function createUltraAsphaltMaterial({
  assetManager,
  roadFieldTexture,
  roadReflectionSystem,
  rippleCompute,
  wetnessUniforms
}) {
  const u = wetnessUniforms;

  // Two 4K channel-packed photogrammetry sets = ONLY 6 texture bindings total (albedo, normal, packed_rah x2)!
  const aspMain = assetManager.pbrSets.get('asphalt_02_4k|1x1');
  const aspAlt = assetManager.pbrSets.get('asphalt_04_4k|1x1');

  const material = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.0,
    ior: 1.333,
    roughness: 0.45,
    envMapIntensity: 0.42
  });

  const worldXZ = positionWorld.xz;
  const camDist = cameraPosition.sub(positionWorld).length();

  // =========================================================================
  // 1. SAMPLE UNIFIED PHYSICAL ROAD FIELD TEXTURE (Elevation / Patches / Damage / PoolBias)
  // =========================================================================
  const fieldUV = clamp(
    vec2(
      worldXZ.x.sub(ROAD_FIELD_BOUNDS.minX).div(ROAD_FIELD_BOUNDS.maxX - ROAD_FIELD_BOUNDS.minX),
      worldXZ.y.sub(ROAD_FIELD_BOUNDS.minZ).div(ROAD_FIELD_BOUNDS.maxZ - ROAD_FIELD_BOUNDS.minZ)
    ),
    vec2(0.002),
    vec2(0.998)
  );
  const roadField = texture(roadFieldTexture, fieldUV);
  const macroHeight = roadField.r;
  const patchChannel = roadField.g.mul(u.uEnablePatches);
  const damageChannel = roadField.b;

  // =========================================================================
  // 2. ANTI-TILING STOCHASTIC MULTI-SCALE UVs (Eliminates ALL repeating patterns!)
  // =========================================================================
  const uvJitter = vec2(
    mx_noise_float(worldXZ.mul(0.09).add(vec2(14.3, 2.7)), 0.16, 0.0),
    mx_noise_float(worldXZ.mul(0.09).add(vec2(-6.1, 21.4)), 0.16, 0.0)
  );
  // Primary 4K asphalt (~2.4m tile -> ~0.58mm/texel)
  const uvA = worldXZ.mul(0.41).add(uvJitter);
  // Secondary 4K asphalt rotated 37° at prime ratio (~3.1m tile)
  const uvB = vec2(
    worldXZ.x.mul(0.7986).sub(worldXZ.y.mul(0.6018)),
    worldXZ.x.mul(0.6018).add(worldXZ.y.mul(0.7986))
  ).mul(0.32).sub(uvJitter.mul(0.7));
  // Repair patch asphalt rotated 62° (reuses 4K asphalt_02/04 textures -> ZERO extra texture binding!)
  const uvPatch = vec2(
    worldXZ.x.mul(0.4695).sub(worldXZ.y.mul(0.8829)),
    worldXZ.x.mul(0.8829).add(worldXZ.y.mul(0.4695))
  ).mul(0.56);
  // Ultra-close-up millimeter micro-aggregate stone & pore scale (~0.52m tile -> 0.13mm/texel at 30cm!)
  const uvMicro = worldXZ.mul(1.92);

  // Macro-scale blend & subtle charcoal/brown/faded-grey mineral color variation (5–20m scale)
  const blendNoise = mx_fractal_noise_float(worldXZ.mul(0.13), 3, 2.05, 0.5, 0.5).add(0.5);
  const macroToneN = mx_fractal_noise_float(worldXZ.mul(0.065).add(vec2(31.7, -18.4)), 3, 2.0, 0.5, 0.5).add(0.5);
  const mineralTint = mix(
    vec3(0.86, 0.84, 0.81), // Faded dusty mineral grey
    vec3(1.06, 0.99, 0.93), // Subtle warm aged brownish bitumen
    clamp(macroToneN, 0.0, 1.0)
  );
  const macroColorMod = mix(vec3(1.0), mineralTint.mul(mix(float(0.82), float(1.16), blendNoise)), u.uColorVariation.mul(u.uEnableMacro));

  // Sample 4K photogrammetry sets (reusing texture objects keeps total fragment bindings <= 14!)
  const colA = texture(aspMain.map, uvA).rgb;
  const colB = texture(aspAlt.map, uvB).rgb;
  const colP = texture(aspMain.map, uvPatch).rgb;
  const colM = texture(aspAlt.map, uvMicro).rgb;

  // Unpack channel-packed 4K RAH (R = Roughness, G = AO, B = Height)!
  const rahA = texture(aspMain.packedRAH, uvA);
  const rahB = texture(aspAlt.packedRAH, uvB);
  const rahP = texture(aspMain.packedRAH, uvPatch);
  const rahM = texture(aspAlt.packedRAH, uvMicro);

  const roughA = rahA.r;
  const roughB = rahB.r;
  const roughP = rahP.r;
  const roughM = rahM.r;

  const baseAO = mix(rahA.g, rahB.g, clamp(blendNoise, 0.0, 1.0));
  const microWeight = smoothstep(26.0, 3.0, camDist).mul(u.uEnableMicro);
  const microHeight = mix(mix(rahA.b, rahB.b, clamp(blendNoise, 0.0, 1.0)), rahM.b, microWeight.mul(0.45));

  // =========================================================================
  // 3. MULTI-GENERATION ASPHALT REPAIR PATCHES & BITUMEN TAR BORDER SEAMS
  // =========================================================================
  const oldPatchMask = smoothstep(0.18, 0.32, patchChannel).mul(float(1.0).sub(smoothstep(0.48, 0.58, patchChannel)));
  const newPatchMask = smoothstep(0.55, 0.68, patchChannel).mul(float(1.0).sub(smoothstep(0.82, 0.88, patchChannel)));
  const bitumenSeamMask = smoothstep(0.84, 0.93, patchChannel);

  let baseAlbedo = mix(colA, colB, clamp(blendNoise, 0.0, 1.0)).mul(macroColorMod);
  // Subtle micro-stone mineral luminance contrast up close
  baseAlbedo = baseAlbedo.mul(mix(vec3(1.0), colM.mul(1.30).add(0.20), microWeight.mul(0.30)));
  // Older faded repair patch
  baseAlbedo = mix(baseAlbedo, colB.mul(vec3(1.10, 1.07, 1.03)), oldPatchMask.mul(0.76));
  // Darker fresher utility excavation asphalt (newer charcoal bitumen!)
  baseAlbedo = mix(baseAlbedo, colP.mul(vec3(0.56, 0.56, 0.59)), newPatchMask.mul(0.88));
  // Glossy dark tar sealant ribbon tracing repair patch saw-cut perimeter
  baseAlbedo = mix(baseAlbedo, vec3(0.052, 0.052, 0.058), bitumenSeamMask.mul(0.92));

  let baseRough = mix(roughA, roughB, clamp(blendNoise, 0.0, 1.0));
  baseRough = mix(baseRough, roughM, microWeight.mul(0.34));
  baseRough = mix(baseRough, roughP.mul(0.80), newPatchMask.mul(0.82));
  baseRough = mix(baseRough, float(0.20), bitumenSeamMask);

  // Subtle vehicle wheel-track tire abrasion at x = ±0.88m
  const tireTrack = clamp(float(1.0).sub(abs(abs(worldXZ.x).sub(0.88)).div(0.42)), 0.0, 1.0);
  baseAlbedo = baseAlbedo.mul(float(1.0).sub(tireTrack.mul(0.10)));

  // =========================================================================
  // 4. PROCEDURAL 2-SCALE BRANCHING CRACKS & STRUCTURAL DAMAGE (With Physical Depth & AO!)
  // =========================================================================
  const cWarp = vec2(
    mx_fractal_noise_float(worldXZ.mul(1.45), 3, 2.1, 0.5, 0.42),
    mx_fractal_noise_float(worldXZ.mul(1.45).add(vec2(19.4, -7.2)), 3, 2.1, 0.5, 0.42)
  );
  const ridgeLong = abs(mx_noise_float(worldXZ.mul(vec2(1.45, 0.42)).add(cWarp), 1.0, 0.0));
  const ridgeAllig = abs(mx_noise_float(worldXZ.mul(vec2(2.6, 2.4)).sub(cWarp.mul(0.85)).add(vec2(8.1, 13.5)), 1.0, 0.0));
  const ridgeFine = abs(mx_noise_float(worldXZ.mul(vec2(5.4, 4.8)).add(cWarp.mul(0.5)), 1.0, 0.0));

  const crackPresence = clamp(
    damageChannel.mul(1.15).add(smoothstep(0.56, 0.82, blendNoise).mul(0.55)),
    0.0,
    1.0
  );
  const longCrack = float(1.0).sub(smoothstep(0.008, 0.032, ridgeLong)).mul(smoothstep(0.22, 0.65, crackPresence));
  const alligCrack = float(1.0).sub(smoothstep(0.010, 0.042, ridgeAllig)).mul(smoothstep(0.32, 0.78, damageChannel));
  const fineCrack = float(1.0).sub(smoothstep(0.006, 0.022, ridgeFine)).mul(microWeight).mul(smoothstep(0.28, 0.75, crackPresence));

  const tarCrackSelector = smoothstep(0.52, 0.64, mx_noise_float(worldXZ.mul(0.22).add(vec2(3.7, -9.2)), 0.5, 0.5));
  const tarCrack = longCrack.mul(tarCrackSelector);
  const openCrack = clamp(max(longCrack.mul(float(1.0).sub(tarCrackSelector)), max(alligCrack, fineCrack.mul(0.75))), 0.0, 1.0)
    .mul(u.uEnableCracks);

  const crackAO = float(1.0).sub(openCrack.mul(0.78));
  baseAlbedo = baseAlbedo.mul(crackAO);
  baseAlbedo = mix(baseAlbedo, vec3(0.05, 0.05, 0.055), tarCrack.mul(0.88).mul(u.uEnableCracks));

  const gutterDirt = smoothstep(2.02, 2.48, abs(worldXZ.x));
  baseAlbedo = mix(baseAlbedo, baseAlbedo.mul(vec3(0.60, 0.56, 0.49)), gutterDirt.mul(0.48));

  // =========================================================================
  // 5. AUTHENTIC WORN JAPANESE ROADSIDE WHITE MARKINGS (x = ±2.05m, Chipped Over 4K Stones!)
  // =========================================================================
  const distToLine = abs(abs(worldXZ.x).sub(2.04));
  const lineBody = float(1.0).sub(smoothstep(0.058, 0.072, distToLine));
  const lineEdgeSlope = smoothstep(0.050, 0.064, distToLine).mul(float(1.0).sub(smoothstep(0.064, 0.078, distToLine)))
    .mul(worldXZ.x.sub(worldXZ.x.sign().mul(2.04)).sign());

  const paintWearMacro = mx_fractal_noise_float(worldXZ.mul(vec2(2.2, 0.72)), 4, 2.1, 0.52, 0.5).add(0.48);
  const stoneBreakthrough = smoothstep(0.28, 0.64, paintWearMacro.sub(microHeight.mul(0.28)).add(baseAO.mul(0.22)));
  const alleyGap1 = smoothstep(1.3, 1.9, abs(worldXZ.y.add(18.75)));
  const alleyGap2 = smoothstep(1.3, 1.9, abs(worldXZ.y.add(39.25)));
  const alleyGap3 = smoothstep(1.3, 1.9, abs(worldXZ.y.add(57.25)));
  const alleyGap4 = smoothstep(1.3, 1.9, abs(worldXZ.y.add(83.25)));
  const alleyGap5 = smoothstep(1.3, 1.9, abs(worldXZ.y.add(96.25)));
  const beforeCross = smoothstep(-148.5, -146.0, worldXZ.y);
  const onMainRoad = float(1.0).sub(smoothstep(2.32, 2.58, abs(worldXZ.x)));

  const whiteLineMask = lineBody.mul(stoneBreakthrough)
    .mul(alleyGap1).mul(alleyGap2).mul(alleyGap3).mul(alleyGap4).mul(alleyGap5)
    .mul(beforeCross).mul(onMainRoad)
    .mul(float(1.0).sub(openCrack.mul(0.85)))
    .mul(float(1.0).sub(newPatchMask.mul(0.65)))
    .mul(u.uEnableMarkings);

  const wornPaintCol = vec3(0.68, 0.66, 0.61)
    .mul(baseAO.mul(0.42).add(0.58))
    .mul(float(1.0).sub(gutterDirt.mul(0.22)));
  baseAlbedo = mix(baseAlbedo, wornPaintCol, whiteLineMask.mul(0.86));

  // =========================================================================
  // 6. 5-STATE PHYSICALLY BASED WETNESS, HEIGHT-DRIVEN PUDDLES & GPU COMPUTE RIPPLES
  // =========================================================================
  const wet = evaluatePuddleAndWetnessTSL({
    worldXZ,
    roadField,
    microHeight,
    crackMask: openCrack,
    rippleTex: rippleCompute.texture,
    uniforms: u
  });

  // Physical dielectric wet darkening
  const wetDarken = mix(float(0.92), float(0.26), smoothstep(0.05, 0.95, wet.surfaceMoisture));
  const thinFilmDarken = mix(wetDarken, float(0.20), wet.thinFilm.mul(0.65));

  // Shallow water transmission & subtle urban sediment absorption (shows wet gravel stones beneath shallow water!)
  const submergedAsphalt = baseAlbedo.mul(thinFilmDarken);
  const sedimentCol = vec3(0.11, 0.115, 0.125);
  const depthAbsorb = clamp(float(1.0).sub(wet.waterDepth.mul(0.55)), 0.35, 1.0);
  const finalAlbedo = mix(
    submergedAsphalt,
    mix(submergedAsphalt.mul(depthAbsorb), sedimentCol, wet.sedimentMask.mul(0.32)),
    wet.puddleMask.mul(0.78)
  );

  // 5-State Physical Dielectric Roughness (Dry 0.76-0.96 -> Damp 0.34-0.60 -> Saturated 0.15-0.35 -> Thin Film 0.11 -> Puddle 0.026-0.065)
  const rDry = clamp(baseRough.mul(0.35).add(0.62), 0.76, 0.96);
  const rDamp = clamp(baseRough.mul(0.36).add(0.28).sub(tireTrack.mul(0.05)), 0.34, 0.62);
  const rSaturated = clamp(baseRough.mul(0.26).add(0.14).sub(tireTrack.mul(0.05)), 0.15, 0.35);

  const dampT = smoothstep(0.05, 0.55, wet.surfaceMoisture);
  const satT = smoothstep(0.52, 0.96, wet.surfaceMoisture);
  let aspRough = mix(mix(rDry, rDamp, dampT), rSaturated, satT);
  aspRough = mix(aspRough, float(0.16), max(bitumenSeamMask, tarCrack).mul(dampT));
  aspRough = mix(aspRough, clamp(aspRough.mul(0.76), 0.14, 0.42), whiteLineMask.mul(dampT));
  let finalRoughness = mix(aspRough, float(0.11), wet.thinFilm.mul(0.65));
  finalRoughness = mix(finalRoughness, float(0.028).add(wet.waterSlope.length().mul(0.04)), wet.puddleMask);
  finalRoughness = clamp(finalRoughness.add(u.uSurfaceRoughnessBias), 0.02, 0.98);

  // =========================================================================
  // 7. MULTISCALE HIGH-FREQUENCY 4K NORMAL MAP + CRACK DEPTH + GPU COMPUTE WATER NORMALS
  // =========================================================================
  const nA = texture(aspMain.normalMap, uvA).xyz.mul(2.0).sub(1.0);
  const nB = texture(aspAlt.normalMap, uvB).xyz.mul(2.0).sub(1.0);
  const nP = texture(aspMain.normalMap, uvPatch).xyz.mul(2.0).sub(1.0);
  const nM = texture(aspAlt.normalMap, uvMicro).xyz.mul(2.0).sub(1.0);

  let aspNorm = mix(nA, nB, clamp(blendNoise, 0.0, 1.0));
  aspNorm = mix(aspNorm, nP, newPatchMask.mul(0.8));
  aspNorm = normalize(aspNorm.add(vec3(nM.x.mul(0.88).mul(microWeight), nM.y.mul(0.88).mul(microWeight), 0.0)));
  const crackBump = vec2(
    mx_noise_float(worldXZ.mul(9.5), 0.7, 0.0),
    mx_noise_float(worldXZ.mul(9.5).add(vec2(5.1, 8.7)), 0.7, 0.0)
  ).mul(openCrack).mul(0.95);
  aspNorm = normalize(aspNorm.add(vec3(crackBump.x.add(lineEdgeSlope.mul(0.22)), crackBump.y, 0.0)));

  // Inside standing water puddles, water levels out horizontally — ONLY GPU compute ripples & micro-runoff tilt the surface!
  const levelWaterNorm = normalize(vec3(wet.waterSlope.x.mul(0.62), wet.waterSlope.y.mul(0.62), 1.0));
  const waterLevelBlend = clamp(wet.puddleMask.mul(0.96).add(wet.thinFilm.mul(0.32)), 0.0, 0.97);
  const combinedTangentNorm = normalize(mix(aspNorm, levelWaterNorm, waterLevelBlend));
  const packedNorm = combinedTangentNorm.mul(0.5).add(0.5);

  // =========================================================================
  // 8. LIVE 3-TAP VERTICALLY ANISOTROPIC PLANAR REFLECTIONS (Strict <=16 Fragment Texture Budget!)
  // =========================================================================
  let reflContribution = vec3(0.0);

  if (roadReflectionSystem && roadReflectionSystem.roadReflector) {
    const roadRefl = roadReflectionSystem.roadReflector;
    const viewDir = normalize(cameraPosition.sub(positionWorld));
    const nDotV = clamp(dot(normalWorld, viewDir), 0.02, 1.0);
    const grazing = float(1.0).sub(nDotV);

    // Physical Schlick Fresnel for dielectric water (IOR 1.333 => F0 = 0.0204)!
    const fresnelWater = float(0.0204).add(float(0.9796).mul(pow(grazing, 4.4)));
    const fresnelAsphalt = float(0.028).add(float(0.74).mul(pow(grazing, 3.0)));

    // 1) Standing puddle UV distortion driven strictly by our WebGPU Compute 2D wave ripples + subtle shallow stone bump
    const puddleDistort = wet.waterSlope.mul(vec2(0.024, 0.036))
      .add(aspNorm.xy.mul(vec2(0.0022, 0.0036)).mul(float(1.0).sub(wet.waterDepth.mul(0.75))));

    // 2) Broken granular UV perturbation across damp/saturated asphalt stones
    const grainDistort = vec2(
      aspNorm.x.mul(0.024).add(nM.x.mul(0.016).mul(microWeight)),
      aspNorm.y.mul(0.056).add(nM.y.mul(0.038).mul(microWeight))
    );

    const baseUV = screenUV.flipX();
    const centerUV = clamp(baseUV.add(mix(grainDistort, puddleDistort, wet.puddleMask)), vec2(0.002), vec2(0.998));

    const asphaltMip = clamp(finalRoughness.mul(7.5), 0.65, 4.2);
    const puddleMip = float(0.28).add(wet.waterSlope.length().mul(0.45));
    const centerMip = mix(asphaltMip, puddleMip, wet.puddleMask);

    // Primary live sample directly on roadReflector
    roadRefl.uvNode = centerUV;
    roadRefl.levelNode = centerMip;
    const sample0 = roadRefl.rgb;

    // 2 synced vertical grazing anisotropic stretch taps (keeps total fragment textures safely <= 14!)
    const anisoSpread = clamp(finalRoughness.mul(grazing).mul(0.068), 0.0, 0.044)
      .mul(float(1.0).sub(wet.puddleMask.mul(0.92)));
    const anisoMip = clamp(centerMip.add(0.65), 0.4, 4.6);

    const uvTapUp = clamp(centerUV.add(vec2(aspNorm.x.mul(0.008), anisoSpread.negate())), vec2(0.002), vec2(0.998));
    const uvTapDn = clamp(centerUV.add(vec2(aspNorm.x.mul(-0.010), anisoSpread.mul(1.55))), vec2(0.002), vec2(0.998));

    const sample1 = roadReflectionSystem.createSyncedTap(uvTapUp, anisoMip).rgb;
    const sample2 = roadReflectionSystem.createSyncedTap(uvTapDn, clamp(anisoMip.add(0.45), 0.5, 4.8)).rgb;

    const anisoRefl = sample0.mul(0.52).add(sample1.mul(0.23)).add(sample2.mul(0.25));
    const resolvedRefl = mix(anisoRefl, sample0, wet.puddleMask);

    // Granular aggregate reflection breakup — individual gravel stones catch & break bright streetlight/lantern glints!
    const microGlint = clamp(
      float(0.68).add(nM.x.mul(0.58).mul(microWeight)).add(nM.y.mul(0.42).mul(microWeight)).sub(baseRough.mul(0.28)),
      0.22,
      1.35
    );
    const crackBreakup = float(1.0).sub(openCrack.mul(0.65));
    const distFade = float(1.0).sub(smoothstep(75.0, 150.0, camDist)).mul(0.84).add(0.16);

    const wetAspWeight = smoothstep(0.16, 0.90, wet.surfaceMoisture)
      .mul(fresnelAsphalt)
      .mul(microGlint)
      .mul(crackBreakup)
      .mul(float(1.0).sub(whiteLineMask.mul(0.48)))
      .mul(0.68);

    const filmWeight = fresnelWater.mul(0.76).mul(microGlint.mul(0.4).add(0.6));
    const puddleWeight = fresnelWater.mul(0.90);

    let combinedWeight = mix(wetAspWeight, filmWeight, wet.thinFilm.mul(0.6));
    combinedWeight = mix(combinedWeight, puddleWeight, wet.puddleMask);

    const steepSafety = float(0.09).mul(wet.puddleMask).mul(float(1.0).sub(fresnelWater));
    reflContribution = resolvedRefl
      .mul(combinedWeight.add(steepSafety))
      .mul(distFade)
      .mul(u.uReflectionIntensity)
      .mul(u.uEnableReflections);
  }

  // =========================================================================
  // 9. WIRE MATERIAL OUTPUTS + DEVELOPER ROAD DEBUG VISUALIZATION MODES
  // =========================================================================
  material.roughnessNode = finalRoughness;
  material.normalNode = normalMap(packedNorm, vec2(1.70, 1.70));
  material.aoNode = baseAO.mul(crackAO);

  const dm = u.uDebugMode;
  const isDebug = smoothstep(0.5, 0.9, dm);

  const m1 = smoothstep(0.5, 0.9, dm).mul(float(1.0).sub(smoothstep(1.1, 1.5, dm)));
  const m2 = smoothstep(1.5, 1.9, dm).mul(float(1.0).sub(smoothstep(2.1, 2.5, dm)));
  const m3 = smoothstep(2.5, 2.9, dm).mul(float(1.0).sub(smoothstep(3.1, 3.5, dm)));
  const m4 = smoothstep(3.5, 3.9, dm).mul(float(1.0).sub(smoothstep(4.1, 4.5, dm)));
  const m5 = smoothstep(4.5, 4.9, dm).mul(float(1.0).sub(smoothstep(5.1, 5.5, dm)));
  const m6 = smoothstep(5.5, 5.9, dm).mul(float(1.0).sub(smoothstep(6.1, 6.5, dm)));
  const m7 = smoothstep(6.5, 6.9, dm).mul(float(1.0).sub(smoothstep(7.1, 7.5, dm)));
  const m8 = smoothstep(7.5, 7.9, dm).mul(float(1.0).sub(smoothstep(8.1, 8.5, dm)));
  const m9 = smoothstep(8.5, 8.9, dm).mul(float(1.0).sub(smoothstep(9.1, 9.5, dm)));
  const m10 = smoothstep(9.5, 9.9, dm).mul(float(1.0).sub(smoothstep(10.1, 10.5, dm)));
  const m11 = smoothstep(10.5, 10.9, dm).mul(float(1.0).sub(smoothstep(11.1, 11.5, dm)));

  const debugCol = finalAlbedo.mul(m1)
    .add(packedNorm.mul(m2))
    .add(vec3(finalRoughness).mul(m3))
    .add(vec3(macroHeight.mul(0.75).add(microHeight.mul(0.25))).mul(m4))
    .add(mix(vec3(0.18, 0.14, 0.10), vec3(0.15, 0.65, 1.0), wet.surfaceMoisture).mul(m5))
    .add(mix(vec3(0.06, 0.06, 0.08), vec3(0.10, 0.85, 0.95), wet.puddleMask).mul(m6))
    .add(mix(vec3(0.04, 0.06, 0.10), vec3(0.0, 0.95, 0.55), wet.waterDepth).mul(m7))
    .add(reflContribution.mul(1.8).mul(m8))
    .add(vec3(openCrack, bitumenSeamMask, max(newPatchMask, oldPatchMask.mul(0.5))).mul(m9))
    .add(vec3(wet.flowDir.x.mul(0.5).add(0.5), wet.flowDir.y.mul(0.5).add(0.5), wet.inGutter).mul(m10))
    .add(vec3(wet.waterSlope.x.mul(1.4).add(0.5), wet.waterSlope.y.mul(1.4).add(0.5), wet.rippleHeightVis).mul(m11));

  material.colorNode = mix(finalAlbedo, vec3(0.0), isDebug);
  material.emissiveNode = mix(reflContribution, debugCol, isDebug);

  return material;
}
