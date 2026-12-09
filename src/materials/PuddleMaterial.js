import {
  Fn,
  vec2,
  vec3,
  float,
  uniform,
  sin,
  cos,
  floor,
  fract,
  length,
  smoothstep,
  clamp,
  max,
  min,
  mx_fractal_noise_float,
  mx_noise_float,
  time
} from 'three/tsl';

// Shared weather-driven uniforms for all wet surfaces, puddles, and ripples
export function createWetnessUniforms() {
  return {
    uWetness: uniform(0.82),          // Overall surface wetness (0 = dry, 0.82 = after rain reference, 1.0 = flooded storm)
    uPuddleLevel: uniform(0.56),      // Standing water fill threshold
    uRippleStrength: uniform(0.32),   // Rain impact ripple amplitude
    uRippleRate: uniform(0.55),       // Raindrop ripple frequency
    uWind: uniform(0.22),             // Gentle wind strength
    uRainIntensity: uniform(0.18),    // Current active falling rain intensity
    uLightningFlash: uniform(0.0)     // Distant thunderstorm illumination pulse
  };
}

// Authored reference-matched puddle basins along the street (CPU + GPU aligned!)
// Returns approximate puddle depth [0..1] on CPU for road mesh depression & wet footstep audio
const PUDDLE_BASINS = [
  // Foreground-left warm puddle right in front of the ramen shop & closed shutter (reference bottom-left!)
  { x: -1.15, z: -1.6, rx: 1.15, rz: 2.4, depth: 0.95 },
  // Center-left elongated wet channel catching ramen & vending reflections
  { x: -0.35, z: -6.8, rx: 1.05, rz: 3.4, depth: 0.88 },
  // Central-right gleaming puddle reflecting streetlights & midground red izakaya lanterns!
  { x: 0.65, z: -5.2, rx: 1.15, rz: 3.8, depth: 0.96 },
  // Midground road-center wide standing pool under streetlight #1
  { x: 0.15, z: -13.5, rx: 1.65, rz: 4.5, depth: 0.92 },
  // Right gutter drainage puddle near grates
  { x: 1.75, z: -3.0, rx: 0.62, rz: 3.2, depth: 0.82 },
  // Midground izakaya reflection pool
  { x: -0.75, z: -21.0, rx: 1.35, rz: 4.8, depth: 0.90 },
  // Further street recurring pools
  { x: 0.55, z: -31.5, rx: 1.50, rz: 5.5, depth: 0.88 },
  { x: -0.45, z: -44.0, rx: 1.60, rz: 6.0, depth: 0.85 },
  { x: 0.35, z: -59.0, rx: 1.70, rz: 6.5, depth: 0.86 },
  { x: -0.60, z: -76.0, rx: 1.55, rz: 6.2, depth: 0.84 },
  { x: 0.40, z: -96.0, rx: 1.75, rz: 7.5, depth: 0.85 },
  { x: -0.30, z: -118.0, rx: 1.65, rz: 8.0, depth: 0.82 },
  { x: 0.15, z: -142.0, rx: 1.90, rz: 8.5, depth: 0.84 }
];

function hash21CPU(px, pz) {
  let x = Math.sin(px * 127.1 + pz * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function valueNoiseCPU(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash21CPU(ix, iz);
  const b = hash21CPU(ix + 1, iz);
  const c = hash21CPU(ix, iz + 1);
  const d = hash21CPU(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

/**
 * CPU elevation height of the asphalt road (in meters) — subtle road camber, shallow puddle depressions,
 * gutter drainage slope, and slight asphalt undulation.
 */
export function sampleRoadElevation(x, z) {
  // Subtle Japanese street crown (higher in center ~0.022m, sloping down to drainage gutters at |x|=2.35)
  const absX = Math.abs(x);
  const camber = Math.max(0, 1.0 - Math.pow(absX / 2.45, 1.8)) * 0.024;
  // Gutter trough near curb edge
  const gutter = Math.exp(-Math.pow((absX - 2.34) / 0.24, 2.0)) * -0.026;
  // Gentle long-wavelength asphalt settling / undulations
  const undul = (valueNoiseCPU(x * 0.35 + 11.2, z * 0.14 - 4.7) - 0.5) * 0.022;
  // Shallow physical depressions at authored puddle basins
  let basinDip = 0;
  for (let i = 0; i < PUDDLE_BASINS.length; i++) {
    const b = PUDDLE_BASINS[i];
    const dx = (x - b.x) / b.rx;
    const dz = (z - b.z) / b.rz;
    const d2 = dx * dx + dz * dz;
    if (d2 < 1.3) {
      basinDip -= Math.exp(-d2 * 2.1) * 0.018 * b.depth;
    }
  }
  return camber + gutter + undul + basinDip;
}

/**
 * CPU query for whether a point (x, z) is standing water (for surface-aware footstep audio).
 */
export function samplePuddlePresenceCPU(x, z, wetness = 0.82) {
  if (wetness < 0.25) return 0;
  let score = 0;
  for (let i = 0; i < PUDDLE_BASINS.length; i++) {
    const b = PUDDLE_BASINS[i];
    const dx = (x - b.x) / b.rx;
    const dz = (z - b.z) / b.rz;
    const d2 = dx * dx + dz * dz;
    if (d2 < 1.5) {
      score = Math.max(score, Math.exp(-d2 * 1.9) * b.depth);
    }
  }
  // Gutter channels collect runoff
  const absX = Math.abs(x);
  if (absX > 2.05 && absX < 2.55) {
    score = Math.max(score, 0.65);
  }
  const n = valueNoiseCPU(x * 0.65, z * 0.35);
  const val = (score * 0.72 + n * 0.42) * wetness;
  return Math.max(0, Math.min(1, (val - 0.46) / 0.25));
}

/**
 * TSL GPU function: evaluates organic standing water puddle mask [0..1] in world space (x, z).
 * Matches the reference street photograph's organic puddle placement + drainage gutters + macro variation.
 */
export const computePuddleMaskTSL = Fn(([worldXZ, uWetness, uPuddleLevel]) => {
  const x = worldXZ.x;
  const z = worldXZ.y;

  // Multi-scale organic fractal noise for natural irregular puddle coastlines
  const warp = vec2(
    mx_noise_float(worldXZ.mul(0.42).add(vec2(3.1, 7.4)), 0.75, 0.0),
    mx_noise_float(worldXZ.mul(0.42).add(vec2(19.2, -5.8)), 0.75, 0.0)
  );
  const pWarped = worldXZ.add(warp);

  const macroN = mx_fractal_noise_float(pWarped.mul(vec2(0.36, 0.16)), 4, 2.05, 0.52, 0.5).add(0.5);
  const microN = mx_fractal_noise_float(worldXZ.mul(1.85), 3, 2.1, 0.5, 0.5).add(0.5);

  // Key foreground & midground reference-matched puddle basins
  const b1 = float(1.0).sub(clamp(length(vec2(x.add(1.15).div(1.25), z.add(1.6).div(2.55))), 0.0, 1.0));
  const b2 = float(1.0).sub(clamp(length(vec2(x.sub(0.62).div(1.25), z.add(5.4).div(4.2))), 0.0, 1.0));
  const b3 = float(1.0).sub(clamp(length(vec2(x.add(0.32).div(1.15), z.add(7.2).div(3.6))), 0.0, 1.0));
  const b4 = float(1.0).sub(clamp(length(vec2(x.sub(0.12).div(1.75), z.add(14.0).div(5.2))), 0.0, 1.0));
  const b5 = float(1.0).sub(clamp(length(vec2(x.add(0.75).div(1.45), z.add(22.5).div(5.5))), 0.0, 1.0));

  // Repeating organic pools along the full 180m corridor
  const zMod = fract(z.mul(0.055)).sub(0.5).mul(2.0);
  const xShift = sin(floor(z.mul(0.055)).mul(4.13)).mul(0.95);
  const periodicPool = float(1.0).sub(clamp(length(vec2(x.sub(xShift).div(1.65), zMod.mul(1.15))), 0.0, 1.0));

  // Drainage channels along both gutters (|x| around 2.15..2.50)
  const gutterDist = clamp(float(1.0).sub(x.abs().sub(2.26).abs().div(0.36)), 0.0, 1.0);
  const gutterPool = gutterDist.mul(0.72);

  // Tire tracks (slightly smoother depressed channels around x = ±0.85)
  const tireTrack = clamp(float(1.0).sub(x.abs().sub(0.88).abs().div(0.55)), 0.0, 1.0).mul(0.28);

  const basinField = max(
    max(max(b1, b2), max(b3, b4)),
    max(b5, max(periodicPool.mul(0.78), max(gutterPool, tireTrack)))
  );

  // Combine depressions with organic noise & dynamic weather fill level
  const waterPotential = basinField.mul(0.58)
    .add(macroN.mul(0.56))
    .add(microN.mul(0.14))
    .mul(clamp(uWetness.mul(1.15), 0.0, 1.12));

  // Threshold shifts smoothly with weather preset; wider soft transition avoids sharp cutout borders!
  const threshold = float(0.96).sub(uPuddleLevel.mul(0.50));
  const puddleMask = smoothstep(threshold.sub(0.15), threshold.add(0.12), waterPotential);

  // Fade standing water slightly on raised sidewalk edges (|x| > 2.52) so sidewalks stay damp with smaller pools
  const sidewalkDamp = float(1.0).sub(smoothstep(2.45, 2.78, x.abs()).mul(0.52));
  return clamp(puddleMask.mul(sidewalkDamp), 0.0, 1.0);
});

/**
 * TSL GPU function: 3-layer overlapping expanding circular raindrop impact ripples + gentle wind capillary shimmer.
 * Returns a vec2 normal slope perturbation (dx, dz) for distorting puddle reflections & specular highlights!
 */
export const computeRainRipplesTSL = Fn(([worldXZ, uRippleStrength, uRippleRate, uWind]) => {
  const t = time;

  const evalRippleLayer = (scale, speed, phaseOff) => {
    const p = worldXZ.mul(scale).add(vec2(phaseOff, phaseOff.mul(1.37)));
    const cell = floor(p);
    const local = fract(p).sub(0.5);

    // Deterministic per-cell pseudo-random drop center and timing offset
    const h1 = fract(sin(cell.x.mul(127.1).add(cell.y.mul(311.7))).mul(43758.5453));
    const h2 = fract(sin(cell.x.mul(269.5).add(cell.y.mul(183.3))).mul(43758.5453));
    const h3 = fract(sin(cell.x.mul(419.2).add(cell.y.mul(371.9))).mul(43758.5453));

    const dropCenter = vec2(h1.sub(0.5).mul(0.55), h2.sub(0.5).mul(0.55));
    const delta = local.sub(dropCenter);
    const dist = length(delta).add(0.0001);

    // Expanding lifetime cycle [0..1]
    const life = fract(t.mul(speed).add(h3));

    // Only activate subset of cells proportional to uRippleRate so light rain has sparse delicate rings
    const active = smoothstep(float(1.0).sub(uRippleRate), float(1.0).sub(uRippleRate).add(0.08), h1);

    // Concentric expanding ring wave
    const ringRadius = life.mul(0.46);
    const ringEnv = float(1.0).sub(smoothstep(0.0, 0.14, dist.sub(ringRadius).abs()));
    const fadeOut = float(1.0).sub(life).pow(1.6).mul(smoothstep(0.0, 0.08, life));
    const wave = sin(dist.sub(ringRadius).mul(52.0)).mul(ringEnv).mul(fadeOut).mul(active);

    const dir = delta.div(dist);
    return dir.mul(wave);
  };

  const r1 = evalRippleLayer(float(1.65), float(0.85), float(0.0));
  const r2 = evalRippleLayer(float(2.45), float(1.12), float(17.3));
  const r3 = evalRippleLayer(float(3.35), float(1.40), float(41.9));

  // Subtle wind-driven micro-capillary surface wave across open puddles
  const windWave = vec2(
    sin(worldXZ.x.mul(9.5).add(t.mul(2.1))).mul(cos(worldXZ.y.mul(6.2).sub(t.mul(1.7)))),
    cos(worldXZ.x.mul(7.3).sub(t.mul(1.8))).mul(sin(worldXZ.y.mul(8.8).add(t.mul(2.4))))
  ).mul(uWind).mul(0.06);

  return r1.add(r2.mul(0.75)).add(r3.mul(0.55)).mul(uRippleStrength).add(windWave);
});
