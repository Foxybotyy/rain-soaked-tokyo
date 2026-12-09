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
  mx_fractal_noise_float,
  mx_noise_float
} from 'three/tsl';

/**
 * Computes realistic awning rain-shelter dryness mask across Tokyo sidewalks.
 * Inner sidewalk zones directly beneath storefront awnings stay noticeably drier & lighter,
 * while the awning drip-line (|x| ~ 2.48..2.72) and unsheltered zones (like vending machines)
 * stay heavily saturated and reflective!
 */
function buildAwningDrynessMask() {
  const px = positionWorld.x;
  const pz = positionWorld.z;
  const absX = abs(px);

  // Left-side awnings (Hero Closed Shop, Hero Ramen Shop, Red Awning, Midground Yakitori Izakaya)
  const isLeft = smoothstep(-1.5, -2.2, px);
  const leftShop0 = smoothstep(-2.15, -1.75, pz).mul(float(1.0).sub(smoothstep(3.45, 3.85, pz)));
  const leftRamen = smoothstep(-6.70, -6.25, pz).mul(float(1.0).sub(smoothstep(-2.45, -2.05, pz)));
  const leftRedAw = smoothstep(-8.60, -8.25, pz).mul(float(1.0).sub(smoothstep(-6.80, -6.45, pz)));
  const leftIzak  = smoothstep(-17.50, -16.95, pz).mul(float(1.0).sub(smoothstep(-12.20, -11.70, pz)));
  const leftFar1  = smoothstep(-34.0, -33.2, pz).mul(float(1.0).sub(smoothstep(-21.0, -20.2, pz)));
  const leftCovered = clamp(leftShop0.add(leftRamen).add(leftRedAw).add(leftIzak).add(leftFar1), 0.0, 1.0).mul(isLeft);

  // Right-side awnings (foreground shops & bars)
  const isRight = smoothstep(1.5, 2.2, px);
  const rightShop1 = smoothstep(-14.2, -13.5, pz).mul(float(1.0).sub(smoothstep(-1.2, -0.5, pz)));
  const rightShop2 = smoothstep(-25.5, -24.8, pz).mul(float(1.0).sub(smoothstep(-16.0, -15.4, pz)));
  const rightCovered = clamp(rightShop1.add(rightShop2), 0.0, 1.0).mul(isRight);

  // Organic wind-blown rain mist drift along awning edge so line is never laser-straight
  const edgeNoise = mx_noise_float(vec2(px.mul(1.8), pz.mul(0.9)), 0.35, 0.5);
  const shelter = clamp(leftCovered.add(rightCovered), 0.0, 1.0)
    .mul(smoothstep(2.42, 2.94, absX.add(edgeNoise.mul(0.28).sub(0.14))));

  // Extra wetness right along awning drip-line band (|x| ≈ 2.48..2.68)!
  const dripBand = clamp(leftCovered.add(rightCovered), 0.0, 1.0)
    .mul(smoothstep(2.36, 2.52, absX))
    .mul(float(1.0).sub(smoothstep(2.60, 2.78, absX)));

  return { shelter, dripBand };
}

/**
 * SidewalkMaterial — Multiscale TSL Photogrammetry Wet Japanese Concrete Sidewalk,
 * Beveled Curbstone & Precast U-Trench Lid (側溝蓋) Shader.
 *
 * Texture budget: ONLY 4 sampled textures per fragment stage (well under WebGPU's 16 limit!):
 *   1. brushedPBR.map         (albedo)
 *   2. brushedPBR.normalMap   (normal)
 *   3. brushedPBR.packedRAH   (R=Roughness, G=AO, B=Height)
 *   4. wallPBR.packedRAH      (secondary weathered concrete micro-variation)
 */
export function createSidewalkConcreteMaterial(brushedPBR, wallPBR, wetnessUniforms, options = {}) {
  const {
    variant = 'slab', // 'slab' | 'curb' | 'trenchLid'
    tint = 0x8a8781,
    slabLength = 1.62,
    puddleStrength = 1.0
  } = options;

  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.0,
    roughness: 0.80,
    ior: 1.333,
    clearcoat: 0.0,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.58
  });

  // World-space top+side continuous coordinates so slabs, curbs & trench lids never show stretched UVs!
  const px = positionWorld.x;
  const py = positionWorld.y;
  const pz = positionWorld.z;
  const absX = abs(px);

  // Use XZ on horizontal faces and Y-mixed coordinates on vertical curb/bevel faces
  const isSideFace = float(1.0).sub(smoothstep(0.45, 0.85, abs(normalWorld.y)));
  const worldUV = vec2(px.add(py.mul(isSideFace)), pz);

  // Dual-scale anti-tiled sampling (macro brushed concrete + rotated 37° fine aggregate micro-grain!)
  const uvMacro = worldUV.mul(0.46);
  const c37 = float(0.7986);
  const s37 = float(0.6018);
  const uvRot = vec2(
    worldUV.x.mul(c37).sub(worldUV.y.mul(s37)),
    worldUV.x.mul(s37).add(worldUV.y.mul(c37))
  );
  const uvMicro = uvRot.mul(2.15).add(vec2(7.31, -4.19));
  const uvMed   = worldUV.mul(0.92).add(vec2(-2.4, 5.1));

  const tintC = new THREE.Color(tint);
  const baseColMacro = texture(brushedPBR.map, uvMacro).rgb;
  const baseColMicro = texture(brushedPBR.map, uvMicro).rgb;
  let albedo = mix(baseColMacro, baseColMicro, 0.34).mul(vec3(tintC.r, tintC.g, tintC.b));

  const rahMacro = texture(brushedPBR.packedRAH || brushedPBR.roughnessMap, uvMacro);
  const rahMicro = texture(brushedPBR.packedRAH || brushedPBR.roughnessMap, uvMicro);
  const rahWall  = texture(wallPBR.packedRAH || wallPBR.roughnessMap, uvMed);

  const concreteRough = mix(rahMacro.r, rahMicro.r, 0.42);
  const concreteAO    = mix(rahMacro.g, rahWall.g, 0.35);
  const microHeight   = mix(rahMacro.b, rahMicro.b, 0.55);

  // 1. Per-slab concrete batch pour variation (each individual precast block has subtle age & warmth shift!)
  const slabId = floor(pz.div(slabLength)).add(floor(px.mul(0.4)).mul(17.0));
  const slabHash = fract(sin(slabId.mul(127.1).add(311.7)).mul(43758.5453));
  const slabHash2 = fract(sin(slabId.mul(269.5).add(183.3)).mul(43758.5453));
  const slabWarmth = mix(vec3(0.93, 0.94, 0.97), vec3(1.06, 1.03, 0.96), slabHash);
  const slabTone = mix(float(0.86), float(1.12), slabHash2);
  albedo = albedo.mul(slabWarmth).mul(slabTone);

  // 2. Large-scale pedestrian grime, darkened center foot-traffic patina & mineral blotches
  const macroPatch = mx_fractal_noise_float(worldUV.mul(0.32), 3, 2.0, 0.5, 0.22).add(0.92);
  albedo = albedo.mul(macroPatch);

  // Subtle dark pedestrian shoe-wear path down sidewalk middle (|x| ~ 2.85..3.10)
  const walkBand = smoothstep(2.62, 2.90, absX).mul(float(1.0).sub(smoothstep(3.08, 3.36, absX)));
  const walkGrime = walkBand.mul(mx_noise_float(worldUV.mul(0.75).add(vec2(12.4, -3.2)), 0.35, 0.65)).mul(0.16);
  albedo = albedo.mul(float(1.0).sub(walkGrime));

  // 3. Building foundation edge capillary dirt + damp greenish-brown crevice moss (|x| > 3.16)
  const wallCrevice = smoothstep(3.12, 3.44, absX);
  const mossNoise = mx_fractal_noise_float(worldUV.mul(2.4).add(vec2(4.7, -18.2)), 3, 2.1, 0.55, 0.5).add(0.5);
  const mossMask = wallCrevice.mul(smoothstep(0.46, 0.80, mossNoise)).mul(0.58);
  albedo = albedo.mul(float(1.0).sub(wallCrevice.mul(0.28)));
  albedo = mix(albedo, albedo.mul(vec3(0.46, 0.64, 0.36)), mossMask);

  // 4. Roadside gutter silt, tire splashback & subtle rust stains near drainage edge (|x| < 2.62)
  const gutterEdge = float(1.0).sub(smoothstep(2.26, 2.66, absX));
  const siltN = mx_noise_float(worldUV.mul(1.85).add(vec2(-9.1, 14.3)), 0.4, 0.6);
  const gutterGrime = gutterEdge.mul(siltN).mul(variant === 'slab' ? 0.22 : 0.36);
  albedo = albedo.mul(float(1.0).sub(gutterGrime));

  // Subtle rust runoff tint right along trench lid seams & curb crevices
  const rustN = smoothstep(0.68, 0.88, mx_noise_float(worldUV.mul(1.4).add(vec2(31.2, -7.8)), 0.5, 0.5));
  const rustMask = gutterEdge.mul(rustN).mul(variant === 'trenchLid' ? 0.32 : 0.14);
  albedo = mix(albedo, albedo.mul(vec3(0.76, 0.46, 0.28)), rustMask);

  // 5. Fine organic hairline concrete cracks + occasional weathered dark gum/oil spots!
  const crackN = abs(mx_noise_float(worldUV.mul(1.95).add(vec2(2.7, 9.4)), 1.0, 0.0));
  const crackMask = float(1.0).sub(smoothstep(0.004, 0.017, crackN))
    .mul(smoothstep(0.42, 0.72, mx_noise_float(worldUV.mul(0.45), 0.5, 0.5)))
    .mul(0.62);
  albedo = albedo.mul(float(1.0).sub(crackMask.mul(0.62)));

  // Tiny aged dark sidewalk gum spots (sparse, realistic urban detail!)
  const gumSpot = smoothstep(0.84, 0.90, mx_noise_float(worldUV.mul(14.5).add(vec2(5.1, -11.3)), 0.5, 0.5))
    .mul(walkBand)
    .mul(0.32);
  albedo = albedo.mul(float(1.0).sub(gumSpot));

  // 6. Awning Rain-Sheltering & Dynamic Wetness / Shallow Sidewalk Puddles!
  const { shelter, dripBand } = buildAwningDrynessMask();
  const uWet = wetnessUniforms.uWetness;
  const uPuddle = wetnessUniforms.uPuddleLevel;

  // Exposed sidewalk is soaked; sheltered zone under hero awnings stays realistically drier!
  const rainExposure = float(1.0).sub(shelter.mul(0.68));
  const localWetN = mx_fractal_noise_float(worldUV.mul(0.68).add(vec2(-13.5, 6.2)), 3, 2.0, 0.52, 0.45).add(0.5);

  const surfaceWet = clamp(
    uWet.mul(rainExposure).mul(mix(float(0.68), float(1.14), localWetN))
      .add(dripBand.mul(uWet).mul(0.38))
      .add(gutterEdge.mul(uWet).mul(0.24))
      .add(crackMask.mul(uWet).mul(0.30)),
    0.0,
    1.0
  );

  // Shallow organic sidewalk rain puddles (in low concrete depressions, along drip line & trench lids!)
  const puddleField = mx_fractal_noise_float(worldUV.mul(0.58).add(vec2(8.4, -21.7)), 3, 2.05, 0.5, 0.5).add(0.5);
  const puddleBias = puddleField
    .add(dripBand.mul(0.24))
    .add(gutterEdge.mul(variant === 'trenchLid' ? 0.16 : 0.08))
    .sub(shelter.mul(0.45))
    .sub(microHeight.mul(0.24));

  const puddleMask = smoothstep(float(0.86).sub(uPuddle.mul(0.36)), float(0.98).sub(uPuddle.mul(0.34)), puddleBias)
    .mul(smoothstep(0.22, 0.72, uWet))
    .mul(smoothstep(0.75, 0.95, normalWorld.y)) // Only puddles on flat top faces, never vertical curb edges!
    .mul(puddleStrength);

  // Physical concrete darkening from water absorption (diffuse darkens when pores fill with water!)
  const wetDarken = mix(float(1.0), float(0.46), surfaceWet);
  const puddleDarken = mix(float(1.0), float(0.72), puddleMask);
  const finalAlbedo = albedo.mul(wetDarken).mul(puddleDarken).mul(mix(float(0.68), float(1.0), concreteAO));

  // Physically based roughness:
  // Dry concrete: 0.78-0.94 -> Damp: 0.42-0.65 -> Rain-saturated: 0.22-0.36 -> Shallow sidewalk puddle: 0.04-0.09!
  const dryRough = clamp(concreteRough.mul(0.38).add(0.62), 0.72, 0.95);
  const wetRough = clamp(concreteRough.mul(0.28).add(0.18), 0.16, 0.44);
  let finalRough = mix(dryRough, wetRough, smoothstep(0.12, 0.92, surfaceWet));
  finalRough = mix(finalRough, float(0.055), puddleMask);
  finalRough = clamp(finalRough.add(wetnessUniforms.uSurfaceRoughnessBias.mul(0.35)), 0.04, 0.96);

  // Dielectric thin water film clearcoat (zero metalness — authentic wet dielectric specular sheen!)
  const waterFilm = clamp(surfaceWet.sub(0.35).mul(1.15), 0.0, 0.65);
  mat.clearcoatNode = clamp(mix(waterFilm, float(0.95), puddleMask), 0.0, 0.96);
  mat.clearcoatRoughnessNode = mix(float(0.32), float(0.05), clamp(puddleMask.mul(0.85).add(surfaceWet.mul(0.25)), 0.0, 1.0));

  // Dual-scale UDN concrete normal blending flattened naturally inside shallow standing puddles!
  const nMacro = texture(brushedPBR.normalMap, uvMacro).xyz.mul(2.0).sub(1.0);
  const nMicro = texture(brushedPBR.normalMap, uvMicro).xyz.mul(2.0).sub(1.0);
  const nBlended = nMacro.add(vec3(nMicro.x.mul(0.52), nMicro.y.mul(0.52), 0.0)).normalize();
  const packedNorm = nBlended.mul(0.5).add(0.5);
  const normalAmp = mix(float(variant === 'curb' ? 1.35 : 1.15), float(0.08), puddleMask);

  mat.colorNode = finalAlbedo;
  mat.roughnessNode = finalRough;
  mat.aoNode = concreteAO.mul(float(1.0).sub(crackMask.mul(0.55))).mul(float(1.0).sub(wallCrevice.mul(0.22)));
  mat.normalNode = normalMap(packedNorm, vec2(normalAmp, normalAmp));

  return mat;
}

/**
 * TactileTileMaterial — Weathered Wet Japanese Safety-Yellow Tactile Paving Blocks (点字ブロック).
 * Recessed valleys hold dark street grime & rain moisture while raised 3D domes/bars
 * are slightly scuffed clean by foot traffic and glisten under nighttime streetlights!
 *
 * Texture budget: ONLY 2 sampled textures per fragment stage!
 */
export function createTactileTileMaterial(brushedPBR, wetnessUniforms) {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.0,
    roughness: 0.62,
    ior: 1.38,
    clearcoat: 0.32,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.52
  });

  const worldUV = vec2(positionWorld.x, positionWorld.z);
  const uvMicro = worldUV.mul(2.4);

  const rah = texture(brushedPBR.packedRAH || brushedPBR.roughnessMap, uvMicro);
  const nMicro = texture(brushedPBR.normalMap, uvMicro).rgb;

  // Authentic Tokyo muted safety yellow (aged by rain, UV & pedestrian wear — NOT neon!)
  const baseYellow = vec3(0.72, 0.54, 0.11);
  const scuffVar = mx_fractal_noise_float(worldUV.mul(3.2).add(vec2(6.2, -9.4)), 3, 2.0, 0.5, 0.24).add(0.92);

  // Sloped dome flanks & low crevices catch dark city grime (normalWorld.y < 0.96 -> recessed/sloped side!)
  const domeTop = smoothstep(0.92, 0.995, normalWorld.y);
  const dirtNoise = mx_noise_float(worldUV.mul(5.8).add(vec2(-4.1, 12.7)), 0.45, 0.55);
  const creviceGrime = float(1.0).sub(domeTop).mul(0.32).add(dirtNoise.mul(0.18));

  const uWet = wetnessUniforms.uWetness;
  const wetDark = mix(float(1.0), float(0.68), uWet);

  let col = baseYellow.mul(scuffVar).mul(mix(float(0.65), float(1.0), rah.g));
  col = mix(col, col.mul(vec3(0.45, 0.43, 0.40)), clamp(creviceGrime, 0.0, 0.55));
  col = col.mul(wetDark);

  // Foot-polished dome tops get slightly sleeker wet sheen than gritty matte base!
  const dryRough = mix(float(0.68), float(0.50), domeTop).add(rah.r.mul(0.16));
  const finalRough = clamp(mix(dryRough, dryRough.mul(0.42), uWet), 0.12, 0.88);

  mat.colorNode = col;
  mat.roughnessNode = finalRough;
  mat.clearcoatNode = clamp(uWet.mul(0.65).add(domeTop.mul(0.15)), 0.0, 0.85);
  mat.clearcoatRoughnessNode = mix(float(0.28), float(0.12), uWet);
  mat.normalNode = normalMap(nMicro, vec2(0.55, 0.55));

  return mat;
}

/**
 * VendingCabinetMaterial — Weathered Enameled Sheet-Metal Material for Japanese Vending Machines.
 * Features bottom sidewalk rain-splashback grime (y < 0.38m), subtle vertical roof-lip rain streaks,
 * micro-scuff & fingerprint roughness variation, and wet night clearcoat reflections!
 * Texture budget: ONLY 1 sampled texture!
 */
export function createVendingCabinetMaterial(brushedPBR, wetnessUniforms, bodyColorHex = 0xe6e8ea) {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.28,
    roughness: 0.38,
    clearcoat: 0.35,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.72
  });

  const baseC = new THREE.Color(bodyColorHex);
  const py = positionWorld.y;
  const horiz = positionWorld.x.add(positionWorld.z);
  const uvW = vec2(horiz.mul(1.4), py.mul(1.4));

  const rah = texture(brushedPBR.packedRAH || brushedPBR.roughnessMap, uvW);
  const uWet = wetnessUniforms.uWetness;

  // 1. Road/sidewalk rain splashback grime near cabinet feet (y = 0.0..0.42m!)
  const baseSplashH = float(1.0).sub(smoothstep(0.06, 0.44, py));
  const splashN = mx_fractal_noise_float(vec2(horiz.mul(4.5), py.mul(6.0)), 3, 2.0, 0.5, 0.45).add(0.5);
  const baseGrime = clamp(baseSplashH.mul(splashN).mul(0.58), 0.0, 0.62);

  // 2. Subtle vertical rainwater streaks running down from top rain crown (y = 1.85m)
  const streakN = mx_noise_float(vec2(horiz.mul(9.5), py.mul(0.7)), 0.5, 0.5);
  const rainStreak = smoothstep(0.60, 0.90, streakN).mul(smoothstep(0.55, 1.82, py)).mul(0.14);

  // 3. Subtle painted sheet-metal micro-variation (scuffs & hand wear near 0.7..1.4m)
  const handWear = smoothstep(0.55, 0.85, py).mul(float(1.0).sub(smoothstep(1.35, 1.65, py)));
  const scuffN = rah.r.mul(0.14).add(handWear.mul(0.06));

  let col = vec3(baseC.r, baseC.g, baseC.b);
  col = mix(col, col.mul(vec3(0.42, 0.40, 0.37)), baseGrime);
  col = col.mul(float(1.0).sub(rainStreak));
  // Slight moisture darkening on rain-exposed surfaces
  col = col.mul(mix(float(1.0), float(0.88), uWet.mul(0.55)));

  const finalRough = clamp(
    float(0.32).add(scuffN).add(baseGrime.mul(0.38)).sub(uWet.mul(0.10)),
    0.14,
    0.82
  );

  mat.colorNode = col;
  mat.roughnessNode = finalRough;
  mat.clearcoatNode = clamp(float(0.18).add(uWet.mul(0.56)).sub(baseGrime.mul(0.45)), 0.05, 0.82);
  mat.clearcoatRoughnessNode = clamp(mix(float(0.30), float(0.11), uWet).add(baseGrime.mul(0.28)), 0.08, 0.62);

  return mat;
}
