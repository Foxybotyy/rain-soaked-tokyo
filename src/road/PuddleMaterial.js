import {
  vec2,
  vec3,
  float,
  texture,
  mix,
  smoothstep,
  clamp,
  pow,
  sin,
  cos,
  abs,
  sign,
  max,
  exp,
  mx_fractal_noise_float,
  mx_noise_float,
  time
} from 'three/tsl';

/**
 * PuddleMaterial — Physically Height-Driven 5-State Wetness, Micro-Shoreline Flooding,
 * WebGPU Compute Wave Ripples, and Slope-Driven Directional Drainage Runoff (TSL).
 *
 * Computes:
 *  - dampness [0..1]        : dry -> damp -> saturated asphalt moisture state
 *  - thinFilm [0..1]        : 1–2mm thin water glaze coating aggregate cavities
 *  - puddleMask [0..1]      : standing water coverage (level fill hugging real 4K pebbles & cracks!)
 *  - waterDepth [0..1]      : physical shallow water depth [0..3cm] for transmission & sediment absorption
 *  - waterSlope (vec2)      : combined WebGPU compute wave ripples + wind capillary + directional runoff slope
 *  - flowDir (vec2)         : physical gravity-driven drainage vector (1.8% camber toward gutters + drain pull)
 */
export function evaluatePuddleAndWetnessTSL({
  worldXZ,
  roadField,
  microHeight,
  crackMask,
  rippleTex,
  uniforms
}) {
  const {
    uWetness,
    uPuddleLevel,
    uPuddleDepthScale,
    uRippleStrength,
    uWind,
    uRunoffSpeed,
    uEnablePuddles,
    uEnableRipples
  } = uniforms;

  const macroHeight = roadField.r; // [0..1], 0 = deepest depression/gutter, 1 = raised crown
  const damageMask = roadField.b;
  const poolBias = roadField.a;

  // Multi-scale organic shoreline micro-variation (prevents uniform geometric contours!)
  const warp = vec2(
    mx_noise_float(worldXZ.mul(0.55).add(vec2(5.2, -3.8)), 0.45, 0.0),
    mx_noise_float(worldXZ.mul(0.55).add(vec2(-11.4, 9.7)), 0.45, 0.0)
  );
  const macroOrganic = mx_fractal_noise_float(worldXZ.add(warp).mul(vec2(0.42, 0.22)), 4, 2.05, 0.52, 0.5).add(0.5);
  const medPore = mx_fractal_noise_float(worldXZ.mul(2.15), 3, 2.1, 0.5, 0.5).add(0.5);

  // =========================================================================
  // 1. CONTINUOUS SURFACE MOISTURE (Dry -> Damp -> Saturated Asphalt)
  // =========================================================================
  // Low depressions, gutters, cracks & damaged pores stay wetter longer after rainfall!
  const depressionLow = float(1.0).sub(macroHeight);
  const localWetBias = poolBias.mul(0.32)
    .add(depressionLow.mul(0.24))
    .add(crackMask.mul(0.22))
    .add(macroOrganic.mul(0.22).sub(0.11));

  // Global wetness drives smooth progression from dry (0.0) -> damp (0.45) -> saturated (0.84) -> storm (1.0)
  const surfaceMoisture = clamp(uWetness.mul(1.08).add(localWetBias.mul(smoothstep(0.05, 0.35, uWetness))), 0.0, 1.0);

  // =========================================================================
  // 2. HEIGHT-DRIVEN PHYSICAL PUDDLE FLOODING (Hugs 4K Photogrammetry Stones!)
  // =========================================================================
  // True local surface elevation = macro geometry depression + medium asphalt relief + 4K stone peaks!
  // Water fills lowest elevation cavities FIRST: deep cracks, stone pores, potholes, gutters, wheel ruts, manhole rings.
  const effectiveSurfaceH = macroHeight.mul(0.62)
    .add(float(1.0).sub(poolBias).mul(0.52))
    .add(microHeight.mul(0.19))          // <-- 4K scanned pebbles poke naturally through shallow puddle edges!
    .sub(crackMask.mul(0.20))            // <-- standing water fills depressed road cracks first!
    .sub(medPore.mul(0.06))
    .add(macroOrganic.mul(0.24).sub(0.12));

  // Dynamic water table rises smoothly with uPuddleLevel & uWetness
  const waterTable = float(0.18)
    .add(uPuddleLevel.mul(0.58))
    .mul(smoothstep(0.15, 0.72, uWetness));

  // Raw physical water depth above stone tops (in normalized units ~ 0..3cm)
  const rawDepth = waterTable.sub(effectiveSurfaceH).mul(uPuddleDepthScale).mul(uEnablePuddles);

  // Thin 1–2mm water film glaze forms right around puddle edges and over saturated cavities
  const thinFilm = smoothstep(-0.085, 0.018, rawDepth).mul(uEnablePuddles);

  // Standing water puddle mask (smooth organic transition — NEVER hard cutout outlines!)
  const puddleMask = smoothstep(-0.015, 0.068, rawDepth).mul(uEnablePuddles);

  // Normalized physical puddle depth [0..1] (0 = 1mm shallow film showing stones beneath, 1 = ~3cm deep pool!)
  const waterDepth = clamp(rawDepth.mul(4.8), 0.0, 1.0).mul(puddleMask);

  // =========================================================================
  // 3. SLOPE-DRIVEN DIRECTIONAL DRAINAGE RUNOFF (1.8% Crossfall -> Gutters -> Grates)
  // =========================================================================
  const absX = abs(worldXZ.x);
  const crossDir = sign(worldXZ.x); // Water flows downhill from road crown (x=0) toward left (-1) and right (+1) gutters!
  // Inside gutter trough (|x| > 2.08), water redirects longitudinally along curb toward drainage grates!
  const inGutter = smoothstep(1.92, 2.28, absX);
  const flowDir = vec2(
    crossDir.mul(float(1.0).sub(inGutter.mul(0.78))),
    float(-0.22).sub(inGutter.mul(0.75))
  );

  // Subtle animated directional water runoff ripples along gutters, curb channels & damp slopes
  const flowPhase = time.mul(uRunoffSpeed).mul(2.1);
  const flowUV = worldXZ.mul(vec2(5.2, 2.4)).sub(flowDir.mul(flowPhase));
  const runoffN1 = mx_noise_float(flowUV, 1.0, 0.0);
  const runoffN2 = mx_noise_float(flowUV.mul(2.1).add(vec2(7.3, -4.1)).sub(flowDir.mul(flowPhase.mul(0.65))), 0.6, 0.0);
  const runoffWeight = clamp(inGutter.mul(0.85).add(thinFilm.mul(0.25)).add(crackMask.mul(0.35)), 0.0, 1.0)
    .mul(smoothstep(0.25, 0.85, uWetness));
  const runoffSlope = vec2(
    runoffN1.mul(0.22).add(runoffN2.mul(0.14)),
    runoffN1.mul(0.16).sub(runoffN2.mul(0.18))
  ).mul(runoffWeight).mul(0.28);

  // =========================================================================
  // 4. WEBGPU COMPUTE 2D WAVE-EQUATION RIPPLE NORMALS (Dual-Scale Non-Repeating!)
  // =========================================================================
  // Sample live 256x256 StorageTexture updated every frame by RippleCompute.js!
  const uvRipA = worldXZ.mul(0.27);
  const uvRipB = vec2(
    worldXZ.x.mul(0.809).sub(worldXZ.y.mul(0.588)),
    worldXZ.x.mul(0.588).add(worldXZ.y.mul(0.809))
  ).mul(0.39).add(vec2(0.37, 0.61));

  const ripA = texture(rippleTex, uvRipA);
  const ripB = texture(rippleTex, uvRipB);

  const slopeA = ripA.rg.mul(2.0).sub(1.0);
  const slopeB = ripB.rg.mul(2.0).sub(1.0);
  const computeRippleSlope = slopeA.add(slopeB.mul(0.68)).mul(uRippleStrength).mul(uEnableRipples);
  const rippleHeightVis = clamp(ripA.b.sub(0.5).abs().add(ripB.b.sub(0.5).abs()).mul(2.6), 0.0, 1.0);

  // Subtle ambient wind capillary micro-shimmer on open standing puddles
  const tWind = time.mul(1.85);
  const windSlope = vec2(
    sin(worldXZ.x.mul(11.5).add(tWind)).mul(cos(worldXZ.y.mul(7.4).sub(tWind.mul(0.82)))),
    cos(worldXZ.x.mul(8.6).sub(tWind.mul(0.9))).mul(sin(worldXZ.y.mul(10.2).add(tWind.mul(1.1))))
  ).mul(uWind).mul(0.055);

  // Dampen ripples slightly in ultra-shallow 1mm shoreline edges so physical surface tension reads right!
  const depthRippleEnv = smoothstep(0.02, 0.25, waterDepth).mul(0.75).add(0.25);
  const waterSlope = computeRippleSlope.mul(depthRippleEnv).add(windSlope).add(runoffSlope);

  // Subtle sediment & murky depth tint inside deeper puddles (nearly colorless water + light urban grime!)
  const sedimentMask = smoothstep(0.04, 0.22, waterDepth).mul(float(1.0).sub(smoothstep(0.35, 0.85, waterDepth)))
    .mul(damageMask.mul(0.6).add(0.4));

  return {
    surfaceMoisture,
    thinFilm,
    puddleMask,
    waterDepth,
    waterSlope,
    flowDir,
    inGutter,
    sedimentMask,
    rippleHeightVis
  };
}
