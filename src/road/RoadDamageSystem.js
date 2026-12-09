import * as THREE from 'three/webgpu';

/**
 * RoadDamageSystem — Unified Physical Road Elevation, Camber, Wheel Ruts, Potholes,
 * Multi-Generation Asphalt Repair Patches, Manhole Depressions & Drainage Flow Field.
 *
 * Generates BOTH:
 * 1. Exact deterministic CPU elevation & surface queries (`sampleElevation`, `samplePatch`, `samplePuddleDepth`)
 *    used by RoadGeometry, DrainageSystem, RoadDetailSystem, FirstPerson footsteps, and CharacterSystem.
 * 2. High-resolution GPU DataTexture (512 x 2048 RGBA8) covering the entire street (X: -4.2..+4.2, Z: -168..+24)
 *    so the TSL Asphalt & Puddle shader shares the EXACT SAME physical topography!
 *    Channels:
 *      R = Normalized macro+medium depression height (0 = deepest pothole/gutter, 0.5 = nominal crown, 1 = high crest)
 *      G = Repair patch ID & age (0 = original old asphalt, 0.35 = old faded patch, 0.72 = dark fresh utility trench, 1.0 = bitumen border seam!)
 *      B = Structural damage / pothole rim / manhole crack intensity (drives cracking, crumbling aggregate & edge puddles!)
 *      A = Drainage water-table pooling bias (higher in gutters, wheel ruts, pothole interiors, around sunken manholes, under awning drip lines!)
 */

export const ROAD_FIELD_BOUNDS = {
  minX: -4.2,
  maxX: 4.2,
  minZ: -168.0,
  maxZ: 24.0
};

// Curated authentic road features along the 185m Tokyo backstreet (matched to reference photo foreground!)
export const ROAD_MANHOLES = [
  // Prominent hero Tokyo circular manhole in foreground-center (slightly sunken -1.1cm with ring crack!)
  { x: 0.16, z: -3.55, radius: 0.36, sink: -0.011, crackRadius: 0.72, type: 'round' },
  // Slightly sunken manhole near Alley #1 mouth
  { x: -0.44, z: -19.20, radius: 0.36, sink: -0.014, crackRadius: 0.78, type: 'round' },
  // Slightly raised (+4mm) manhole in midground
  { x: 0.36, z: -36.50, radius: 0.36, sink: 0.004, crackRadius: 0.65, type: 'round' },
  { x: -0.26, z: -58.00, radius: 0.36, sink: -0.010, crackRadius: 0.70, type: 'round' },
  { x: 0.28, z: -82.00, radius: 0.36, sink: -0.008, crackRadius: 0.68, type: 'round' },
  { x: -0.32, z: -112.0, radius: 0.36, sink: -0.012, crackRadius: 0.70, type: 'round' },
  { x: 0.12, z: -140.0, radius: 0.36, sink: -0.006, crackRadius: 0.65, type: 'round' }
];

export const ROAD_VALVE_COVERS = [
  { x: -1.78, z: -1.45, rotY: 0.03, sink: -0.006 },
  { x: 1.82, z: -6.20, rotY: -0.02, sink: -0.008 },
  { x: -1.74, z: -13.90, rotY: 0.02, sink: -0.005 },
  { x: 1.76, z: -23.10, rotY: 0.04, sink: -0.007 },
  { x: -1.80, z: -34.80, rotY: -0.03, sink: -0.006 }
];

// Multi-generation Japanese utility excavation trenches & irregular pothole patches
// age: 1 = newer dark fine asphalt, 0 = older weathered faded patch
export const ROAD_REPAIR_PATCHES = [
  // Foreground narrow diagonal-ish utility cut near ramen shop entrance (visible close-up!)
  { x: -0.82, z: -2.15, hx: 0.62, hz: 1.15, rot: 0.06, age: 1, heightStep: -0.005, seamW: 0.055 },
  // Transverse water-pipe excavation trench across road near vending machines & pole!
  { x: 0.15, z: -9.60, hx: 2.05, hz: 0.44, rot: -0.04, age: 1, heightStep: -0.006, seamW: 0.06 },
  // Older faded rectangular patch on right foreground lane
  { x: 0.92, z: -4.80, hx: 0.72, hz: 1.55, rot: 0.02, age: 0, heightStep: 0.004, seamW: 0.05 },
  // Midground utility trench near Alley #1
  { x: -0.45, z: -16.80, hx: 1.25, hz: 1.85, rot: -0.03, age: 1, heightStep: -0.005, seamW: 0.055 },
  // Older resurfaced right wheel strip
  { x: 0.85, z: -26.50, hx: 0.68, hz: 3.40, rot: 0.01, age: 0, heightStep: 0.003, seamW: 0.05 },
  // Further recurring authentic road repairs along the 160m corridor
  { x: -0.35, z: -39.50, hx: 1.95, hz: 0.52, rot: 0.03, age: 1, heightStep: -0.006, seamW: 0.06 },
  { x: 0.45, z: -53.00, hx: 0.95, hz: 2.20, rot: -0.02, age: 0, heightStep: 0.004, seamW: 0.05 },
  { x: -0.75, z: -70.00, hx: 1.10, hz: 2.60, rot: 0.02, age: 1, heightStep: -0.005, seamW: 0.055 },
  { x: 0.10, z: -92.00, hx: 2.10, hz: 0.55, rot: -0.03, age: 1, heightStep: -0.006, seamW: 0.06 }
];

// Shallow physical potholes & worn depressions (1–2.8 cm deep — NEVER rocky exaggerated craters!)
export const ROAD_POTHOLES = [
  // Foreground-left shallow basin in front of closed shutter & ramen entrance (matches reference bottom-left puddle!)
  { x: -1.18, z: -0.85, rx: 0.88, rz: 1.65, depth: 0.024, rim: 0.004, irregular: 1.7 },
  // Foreground-right-center worn traffic depression catching streetlight & izakaya glow!
  { x: 0.68, z: -5.35, rx: 0.96, rz: 2.45, depth: 0.025, rim: 0.003, irregular: 2.3 },
  // Small crisp pothole right near foreground left wheel track (awesome at 30cm ground close-up!)
  { x: -0.76, z: -2.95, rx: 0.24, rz: 0.34, depth: 0.021, rim: 0.005, irregular: 3.9 },
  // Small crumbled depression near right curb grate
  { x: 1.72, z: -2.40, rx: 0.38, rz: 0.82, depth: 0.019, rim: 0.004, irregular: 2.8 },
  // Center-left elongated worn puddle basin opposite vending machines
  { x: -0.45, z: -7.85, rx: 0.82, rz: 2.10, depth: 0.022, rim: 0.003, irregular: 1.9 },
  // Midground wide puddle basin under streetlight #1
  { x: 0.18, z: -13.60, rx: 1.25, rz: 3.20, depth: 0.026, rim: 0.003, irregular: 1.5 },
  // Midground izakaya reflection depression
  { x: -0.68, z: -21.80, rx: 1.05, rz: 3.10, depth: 0.024, rim: 0.003, irregular: 2.1 },
  // Small sharp pothole in right lane near z = -11
  { x: 0.98, z: -10.80, rx: 0.28, rz: 0.38, depth: 0.020, rim: 0.005, irregular: 4.1 },
  // Recurring natural basins further down the street
  { x: 0.55, z: -32.0, rx: 1.15, rz: 3.80, depth: 0.024, rim: 0.003, irregular: 1.8 },
  { x: -0.52, z: -45.5, rx: 1.20, rz: 4.20, depth: 0.025, rim: 0.003, irregular: 2.0 },
  { x: 0.42, z: -61.0, rx: 1.30, rz: 4.50, depth: 0.024, rim: 0.003, irregular: 1.6 },
  { x: -0.58, z: -78.0, rx: 1.18, rz: 4.20, depth: 0.024, rim: 0.003, irregular: 2.2 },
  { x: 0.35, z: -98.0, rx: 1.35, rz: 5.00, depth: 0.024, rim: 0.003, irregular: 1.9 },
  { x: -0.32, z: -121.0, rx: 1.25, rz: 5.20, depth: 0.023, rim: 0.003, irregular: 2.0 },
  { x: 0.18, z: -143.0, rx: 1.45, rz: 5.50, depth: 0.024, rim: 0.003, irregular: 1.7 }
];

// Cast-iron open drainage grate positions along both recessed roadside gutters
export const DRAIN_GRATES = [
  { x: 2.36, z: -2.05, side: +1 },
  { x: 2.36, z: -7.85, side: +1 },
  { x: 2.36, z: -16.20, side: +1 },
  { x: 2.36, z: -29.00, side: +1 },
  { x: 2.36, z: -46.50, side: +1 },
  { x: 2.36, z: -68.00, side: +1 },
  { x: 2.36, z: -96.00, side: +1 },
  { x: 2.36, z: -128.00, side: +1 },
  { x: -2.36, z: -1.15, side: -1 },
  { x: -2.36, z: -12.60, side: -1 },
  { x: -2.36, z: -24.50, side: -1 },
  { x: -2.36, z: -42.00, side: -1 },
  { x: -2.36, z: -64.00, side: -1 },
  { x: -2.36, z: -90.00, side: -1 },
  { x: -2.36, z: -120.00, side: -1 }
];

function hash21(px, pz) {
  const s = Math.sin(px * 127.1 + pz * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function vnoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash21(ix, iz);
  const b = hash21(ix + 1, iz);
  const c = hash21(ix, iz + 1);
  const d = hash21(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2(x, z) {
  return (
    vnoise(x, z) * 0.54 +
    vnoise(x * 2.03 + 17.1, z * 2.01 - 9.4) * 0.30 +
    vnoise(x * 4.11 - 5.3, z * 4.07 + 23.7) * 0.16
  );
}

/**
 * Evaluates full physical road surface metrics at world (x, z):
 *  - elevation (meters): camber (1.8% crossfall) + wheel ruts + gradual longitudinal sag + potholes + repair steps + manhole sinks + drain deformation
 *  - patchChannel [0..1]: 0 original, ~0.35 older repair, ~0.72 dark fresh repair, ~1.0 bitumen border seam
 *  - damageChannel [0..1]: crack/crumble density around potholes, manholes, gutters & patch seams
 *  - poolBias [0..1]: physical standing-water collection potential (aligned strictly with depressions & drainage!)
 */
export function evaluateRoadField(x, z) {
  const absX = Math.abs(x);

  // 1. Large-scale 1.8% Japanese street crown camber (~4.2cm higher at center than gutter edge!)
  // Crossfall: 0.042m over 2.35m = 1.79% realistic engineering drainage slope!
  const crownT = Math.min(1.0, absX / 2.38);
  const camber = (1.0 - Math.pow(crownT, 1.65)) * 0.042;

  // 2. Gradual long-wavelength geological settling along the 185m street
  const longWave = (fbm2(x * 0.12 + 3.4, z * 0.045 - 8.1) - 0.5) * 0.026;

  // 3. Sunken dual vehicle wheel ruts (years of delivery kei-trucks & taxis at x = ±0.88m)
  const rutDist = Math.abs(absX - 0.88);
  const rutMod = 0.65 + 0.55 * vnoise(x * 0.35, z * 0.12 + 5.2);
  const wheelRut = -Math.exp(-Math.pow(rutDist / 0.34, 2.0)) * 0.014 * rutMod;

  // 4. Recessed concrete roadside gutter trough (|x| around 2.28..2.46)
  const gutterDip = -Math.exp(-Math.pow((absX - 2.36) / 0.22, 2.0)) * 0.028;

  // 5. Medium-scale uneven asphalt settling
  const medNoise = (fbm2(x * 0.55 - 11.7, z * 0.26 + 4.3) - 0.5) * 0.014;

  let elevation = camber + longWave + wheelRut + gutterDip + medNoise;
  let patchChannel = 0.0;
  let damageChannel = 0.0;
  let poolBias = 0.0;

  // Subtle worn curb edge deterioration
  if (absX > 2.02 && absX < 2.55) {
    const edgeFactor = Math.exp(-Math.pow((absX - 2.28) / 0.24, 2.0));
    damageChannel = Math.max(damageChannel, edgeFactor * 0.42);
    poolBias = Math.max(poolBias, edgeFactor * 0.78);
  }

  // Wheel rut water pooling tendency
  if (rutDist < 0.55) {
    poolBias = Math.max(poolBias, Math.exp(-Math.pow(rutDist / 0.38, 2.0)) * 0.46 * rutMod);
  }

  // 6. Shallow irregular potholes & traffic basins (with realistic slightly raised compressed rims!)
  for (let i = 0; i < ROAD_POTHOLES.length; i++) {
    const p = ROAD_POTHOLES[i];
    const dx = (x - p.x) / p.rx;
    const dz = (z - p.z) / p.rz;
    const d2 = dx * dx + dz * dz;
    if (d2 < 2.2) {
      // Organic irregular boundary wobble so NO puddle or pothole is ever a perfect ellipse!
      const wobble = (fbm2(x * p.irregular + i * 3.7, z * p.irregular - i * 2.1) - 0.5) * 0.52;
      const dist = Math.sqrt(d2) + wobble;
      if (dist < 1.35) {
        const bowl = Math.max(0, 1.0 - dist * dist);
        const rimRing = Math.exp(-Math.pow((dist - 0.98) / 0.16, 2.0));
        elevation += -bowl * p.depth + rimRing * p.rim;
        damageChannel = Math.max(damageChannel, rimRing * 0.72 + bowl * 0.38);
        poolBias = Math.max(poolBias, Math.pow(bowl, 0.75) * 0.98);
      }
    }
  }

  // 7. Multi-generation rectangular & strip asphalt repair patches + dark bitumen perimeter seals!
  for (let i = 0; i < ROAD_REPAIR_PATCHES.length; i++) {
    const rp = ROAD_REPAIR_PATCHES[i];
    const lx0 = x - rp.x;
    const lz0 = z - rp.z;
    if (Math.abs(lx0) > rp.hx + 0.5 || Math.abs(lz0) > rp.hz + 0.5) continue;
    const cs = Math.cos(rp.rot);
    const sn = Math.sin(rp.rot);
    const lx = lx0 * cs - lz0 * sn;
    const lz = lx0 * sn + lz0 * cs;

    // Slight organic irregular cut boundary
    const cutWobble = (vnoise(x * 3.2 + i * 7.1, z * 3.2 - i * 4.3) - 0.5) * 0.08;
    const sx = Math.abs(lx) - rp.hx + cutWobble;
    const sz = Math.abs(lz) - rp.hz + cutWobble;
    const sdf = Math.max(sx, sz);

    if (sdf < 0.16) {
      const inside = Math.max(0, Math.min(1, -sdf / 0.05));
      elevation += inside * rp.heightStep;
      // Bitumen sealing stripe directly along cut perimeter (sdf near 0)
      const seam = Math.exp(-Math.pow(sdf / rp.seamW, 2.0));
      const basePatchVal = rp.age === 1 ? 0.72 : 0.36;
      if (seam > 0.42) {
        patchChannel = Math.max(patchChannel, 0.94);
        damageChannel = Math.max(damageChannel, seam * 0.58);
        // Water frequently collects right along sunken repair patch edges!
        poolBias = Math.max(poolBias, seam * 0.62);
      } else if (inside > 0.1) {
        patchChannel = Math.max(patchChannel, basePatchVal * inside);
      }
    }
  }

  // 8. Sunken/raised cast-iron manhole covers & surrounding radial asphalt cracking + ring pooling!
  for (let i = 0; i < ROAD_MANHOLES.length; i++) {
    const mh = ROAD_MANHOLES[i];
    const d = Math.hypot(x - mh.x, z - mh.z);
    if (d < mh.crackRadius + 0.45) {
      const core = Math.exp(-Math.pow(d / (mh.radius * 1.15), 2.8));
      elevation += core * mh.sink;
      const ring = Math.exp(-Math.pow((d - mh.radius * 1.12) / 0.18, 2.0));
      damageChannel = Math.max(damageChannel, ring * 0.85);
      if (mh.sink < 0) {
        poolBias = Math.max(poolBias, ring * 0.76 + core * 0.55);
      }
    }
  }

  // 9. Slight funnel deformation right around each open drainage grate
  for (let i = 0; i < DRAIN_GRATES.length; i++) {
    const dg = DRAIN_GRATES[i];
    const dx = (x - dg.x) / 0.42;
    const dz = (z - dg.z) / 0.72;
    const d2 = dx * dx + dz * dz;
    if (d2 < 1.8) {
      const dip = Math.exp(-d2 * 2.2);
      elevation -= dip * 0.012;
      damageChannel = Math.max(damageChannel, dip * 0.48);
      poolBias = Math.max(poolBias, dip * 0.88);
    }
  }

  // 10. Awning front drip-line dampness accumulation (x around -2.28 along foreground left storefronts!)
  if (z < 3.5 && z > -17.5) {
    const dripBand = Math.exp(-Math.pow((x + 2.26) / 0.26, 2.0));
    poolBias = Math.max(poolBias, dripBand * 0.68);
  }

  return {
    elevation,
    patchChannel: Math.min(1, Math.max(0, patchChannel)),
    damageChannel: Math.min(1, Math.max(0, damageChannel)),
    poolBias: Math.min(1, Math.max(0, poolBias))
  };
}

/**
 * Fast elevation-only wrapper for geometry vertices, props, characters & footsteps
 */
export function sampleRoadElevation(x, z) {
  return evaluateRoadField(x, z).elevation;
}

/**
 * CPU puddle depth presence [0..1] synchronized with the unified height/damage field
 * (drives wet footstep splash vs damp asphalt crunch in AudioSystem!)
 */
export function samplePuddlePresenceCPU(x, z, wetness = 0.84) {
  if (wetness < 0.20) return 0;
  const f = evaluateRoadField(x, z);
  const lowFactor = Math.max(0, Math.min(1, (0.026 - f.elevation) / 0.055));
  const raw = (f.poolBias * 0.68 + lowFactor * 0.46) * wetness;
  return Math.max(0, Math.min(1, (raw - 0.36) / 0.28));
}

/**
 * Generates the packed 512 x 2048 RGBA8 GPU Road Field Texture once at startup.
 * World X in [-4.2, +4.2], World Z in [-168, +24].
 */
export function createRoadFieldTexture() {
  const W = 256;
  const H = 1024;
  const data = new Uint8Array(W * H * 4);
  const { minX, maxX, minZ, maxZ } = ROAD_FIELD_BOUNDS;
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;

  for (let j = 0; j < H; j++) {
    const wz = minZ + ((j + 0.5) / H) * spanZ;
    for (let i = 0; i < W; i++) {
      const wx = minX + ((i + 0.5) / W) * spanX;
      const f = evaluateRoadField(wx, wz);

      // Map physical elevation [-0.06m .. +0.06m] -> [0 .. 1]
      const hNorm = Math.max(0, Math.min(1, (f.elevation + 0.06) / 0.12));

      const idx = (j * W + i) * 4;
      data[idx + 0] = Math.round(hNorm * 255);
      data[idx + 1] = Math.round(f.patchChannel * 255);
      data[idx + 2] = Math.round(f.damageChannel * 255);
      data[idx + 3] = Math.round(f.poolBias * 255);
    }
  }

  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;

  return tex;
}
