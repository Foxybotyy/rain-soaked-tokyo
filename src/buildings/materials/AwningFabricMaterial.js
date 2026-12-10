import * as THREE from 'three/webgpu';
import {
  vec2,
  vec3,
  float,
  positionWorld,
  normalWorld,
  uv,
  mix,
  smoothstep,
  clamp,
  sin,
  fract,
  abs,
  mx_fractal_noise_float,
  mx_noise_float
} from 'three/tsl';

/**
 * AwningFabricMaterial — Photorealistic Wet Japanese Commercial Vinyl-Canvas Canopy Shader (テント生地).
 *
 * Texture budget: 0 textures (100% procedural WebGPU TSL — stays strictly inside 16-texture budget
 * and batches cleanly across all 20+ street canopies via MeshBatcher!).
 *
 * Features:
 *  - Fine woven tarpaulin / coated canvas warp-weft micro-grain visible up close
 *  - Authentic heat-welded vertical fabric panel seams (~0.95m roll spacing) with subtle tension crease darkening
 *  - Realistic Tokyo rain weathering: grime streaks descending from wall flashing, UV sun-fading on top crest,
 *    damp darkening & soot staining near lower valance drip hem
 *  - Top-vs-Underside wetness physics: exposed top slope (`normalWorld.y > 0.15`) soaks dark and develops a
 *    glistening dielectric vinyl rainwater clearcoat (`0.55..0.88`), while the sheltered underside (`normalWorld.y < -0.1`)
 *    stays matte dry woven cloth with subtle warm bounce!
 */
export function createAwningFabricMaterial(bldgUniforms, {
  tint = 0x7c221b,
  fadeAmount = 0.22,
  grimeAmount = 0.85,
  glossBase = 0.34,
  isVinyl = true
} = {}) {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.0,
    roughness: isVinyl ? 0.48 : 0.72,
    ior: 1.48,
    clearcoat: isVinyl ? 0.35 : 0.10,
    clearcoatRoughness: 0.24,
    envMapIntensity: 0.82,
    side: THREE.DoubleSide
  });

  const baseC = new THREE.Color(tint);
  const baseVec = vec3(baseC.r, baseC.g, baseC.b);

  const wp = positionWorld;
  const u = uv();
  const nY = normalWorld.y;

  // 1. Fine woven tarpaulin / heavy canvas cross-hatch micro-texture
  const weaveScale = float(165.0);
  const weaveA = sin(wp.z.mul(weaveScale)).mul(0.5).add(0.5);
  const weaveB = sin(wp.x.add(wp.y).mul(weaveScale)).mul(0.5).add(0.5);
  const clothMicro = mix(float(0.93), float(1.06), weaveA.mul(0.5).add(weaveB.mul(0.5)));

  // 2. Heat-welded vertical tent-cloth roll seams every ~0.95m along the street (z-axis)
  const panelCoord = fract(wp.z.mul(1.06));
  const seamDist = panelCoord.min(float(1.0).sub(panelCoord));
  const weldSeam = float(1.0).sub(smoothstep(0.0, 0.028, seamDist));

  // 3. Macro UV sun-fading & age discoloration on sky-facing upper slope + soot streaks running downward
  const skyExposure = smoothstep(-0.05, 0.75, nY);
  const macroAge = mx_fractal_noise_float(vec2(wp.z.mul(0.85), wp.x.add(wp.y).mul(1.2)), 3, 2.0, 0.5).mul(0.5).add(0.5);
  const rainStreakN = mx_fractal_noise_float(vec2(wp.z.mul(5.8), wp.x.mul(1.1).add(wp.y.mul(0.75))), 3, 2.1, 0.5).mul(0.5).add(0.5);
  const streakMask = smoothstep(0.46, 0.84, rainStreakN).mul(grimeAmount).mul(bldgUniforms.uWeatheringIntensity);

  // Grime & damp accumulation along bottom valance hem (u.y near 0) and top wall-flashing joint (u.y near 1)
  const hemGrime = smoothstep(0.22, 0.0, u.y).mul(0.48).add(smoothstep(0.84, 1.0, u.y).mul(0.35));

  // Base pigment -> weathered sun-fade on exposed crest -> cloth micro-weave -> seam shadows -> Tokyo soot streaks
  const fadedPigment = mix(baseVec, baseVec.mul(0.68).add(vec3(0.16, 0.15, 0.14)), float(fadeAmount).mul(skyExposure).mul(macroAge));
  let col = fadedPigment.mul(clothMicro);
  col = col.mul(float(1.0).sub(weldSeam.mul(0.24)));
  col = mix(col, vec3(0.055, 0.052, 0.048), clamp(streakMask.mul(0.48).mul(skyExposure).add(hemGrime.mul(0.42)), 0.0, 0.68));

  // Underside stays slightly warmer & darker in cavity shadow (never flat glowing plastic!)
  const isUnder = smoothstep(0.05, -0.35, nY);
  col = col.mul(mix(float(1.0), float(0.66), isUnder));

  // 4. Physically accurate top-vs-underside rainwater wetting!
  // Exposed top canopy darkens & develops glossy rain sheen; sheltered underside stays dry matte cloth!
  const localWet = clamp(bldgUniforms.uBuildingWetness.mul(skyExposure).mul(0.95).add(hemGrime.mul(0.32).mul(bldgUniforms.uBuildingWetness)), 0.0, 1.0);
  const wetBeadN = mx_noise_float(vec2(wp.z.mul(22.0), wp.x.add(wp.y).mul(18.0)), 0.5, 0.5);
  col = col.mul(mix(float(1.0), float(0.74), localWet));

  // Subtle warm subsurface diffusion on thin translucent red/brown/blue tent vinyl when lit from beneath
  const underTrans = isUnder.mul(0.035);
  mat.emissiveNode = baseVec.mul(vec3(1.1, 0.85, 0.65)).mul(underTrans);

  // Roughness: wet top vinyl/canvas gleams (0.14..0.28); dry underside & grime stay matte (0.72..0.88)!
  const dryRough = mix(float(isVinyl ? 0.52 : 0.78), float(0.86), isUnder);
  const wetRough = float(isVinyl ? 0.16 : 0.34).add(wetBeadN.mul(0.10)).add(streakMask.mul(0.16));
  const finalRough = clamp(mix(dryRough, wetRough, localWet).add(weldSeam.mul(0.12)), 0.12, 0.94);

  // Wet rainwater clearcoat film ONLY on rain-exposed outer canopy surface!
  const finalClearcoat = clamp(
    mix(float(isVinyl ? glossBase : 0.04), float(0.86), localWet).mul(float(1.0).sub(isUnder)).mul(float(1.0).sub(streakMask.mul(0.38))),
    0.0,
    0.92
  );
  const finalCCRough = clamp(mix(float(0.34), float(0.09), localWet).add(wetBeadN.mul(0.07)), 0.07, 0.44);

  // Support BuildingDebug visualization modes (0..8)
  const dbg = bldgUniforms.uBldgDebugMode;
  const isDbg = dbg.greaterThan(0);
  const dbgCol = dbg.equal(1).select(
    col,
    dbg.equal(3).select(
      vec3(finalRough),
      dbg.equal(6).select(
        vec3(streakMask, hemGrime, weldSeam),
        dbg.equal(7).select(
          vec3(0.15, localWet, localWet),
          col
        )
      )
    )
  );

  mat.colorNode = isDbg.select(dbgCol, col);
  mat.roughnessNode = finalRough;
  mat.clearcoatNode = finalClearcoat;
  mat.clearcoatRoughnessNode = finalCCRough;

  return mat;
}
