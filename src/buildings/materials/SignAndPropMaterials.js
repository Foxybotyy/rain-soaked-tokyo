import * as THREE from 'three/webgpu';
import {
  vec2,
  vec3,
  float,
  texture,
  normalMap,
  positionLocal,
  positionWorld,
  normalWorld,
  cameraPosition,
  uv,
  mix,
  smoothstep,
  clamp,
  abs,
  dot,
  normalize,
  sin,
  pow,
  mx_fractal_noise_float,
  mx_noise_float,
  time
} from 'three/tsl';

/**
 * BacklitSignMaterial — Photorealistic Backlit Japanese Acrylic Lightbox Wall Sign Shader
 *
 * Real Tokyo illuminated signs NEVER glow with flat uniform brightness!
 * Features:
 *  - Internal twin/triple fluorescent tube luminance hot-bands behind translucent acrylic
 *  - Authentic soft aluminum-frame perimeter shadow vignette around all 4 edges
 *  - Weathered vertical rain grime streaks & dust accumulation along bottom frame edge
 *  - Wet dielectric acrylic clearcoat reflections (catching streetlights & warm lanterns!)
 *
 * Texture budget: ONLY 1 sampled texture (signage map).
 */
export function createBacklitSignMaterial(signTex, wetnessUniforms, {
  emissiveColor = 0xffffff,
  emissiveIntensity = 1.2,
  verticalTubes = false
} = {}) {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.02,
    roughness: 0.24,
    ior: 1.49,
    clearcoat: 0.45,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.72
  });

  const u = uv();
  const sample = texture(signTex, u).rgb;
  const eCol = new THREE.Color(emissiveColor);
  const eVec = vec3(eCol.r, eCol.g, eCol.b);

  // 1. Soft perimeter frame-lip vignette (internal light falls off softly right near aluminum rails!)
  const edgeX = smoothstep(0.0, 0.09, u.x).mul(smoothstep(1.0, 0.91, u.x));
  const edgeY = smoothstep(0.0, 0.09, u.y).mul(smoothstep(1.0, 0.91, u.y));
  const frameVignette = mix(float(0.62), float(1.0), edgeX.mul(edgeY));

  // 2. Subtle internal fluorescent tube hot-spot bands (2-3 tubes mounted behind diffuser!)
  const tubeCoord = verticalTubes ? u.x : u.y;
  const tubeWave = sin(tubeCoord.mul(9.4247)).abs(); // 3 soft bright bands across acrylic face
  const tubeGlow = mix(float(0.84), float(1.14), pow(tubeWave, float(0.65)));

  // 3. Weathered vertical rain grime streaks + settled dirt along bottom bezel lip (u.y -> 0)
  const grimeN = mx_noise_float(vec2(u.x.mul(7.5).add(positionWorld.z.mul(0.8)), u.y.mul(1.4)), 0.5, 0.5);
  const rainStreak = smoothstep(0.55, 0.90, grimeN).mul(0.18);
  const botDust = float(1.0).sub(smoothstep(0.0, 0.14, u.y)).mul(0.24);
  const dirtMask = clamp(rainStreak.add(botDust), 0.0, 0.34);

  // 4. Aged acrylic slight roughness patina & wet rainwater clearcoat sheen
  const uWet = wetnessUniforms ? wetnessUniforms.uWetness : float(0.8);
  const col = sample.mul(float(1.0).sub(dirtMask));
  const emissive = col.mul(eVec).mul(emissiveIntensity).mul(frameVignette).mul(tubeGlow);

  mat.colorNode = col;
  mat.emissiveNode = emissive;
  mat.roughnessNode = clamp(float(0.26).add(dirtMask.mul(0.45)).sub(uWet.mul(0.10)), 0.08, 0.65);
  mat.clearcoatNode = clamp(float(0.25).add(uWet.mul(0.60)).sub(dirtMask.mul(0.5)), 0.05, 0.88);
  mat.clearcoatRoughnessNode = clamp(mix(float(0.26), float(0.08), uWet).add(dirtMask.mul(0.35)), 0.06, 0.48);

  return mat;
}

/**
 * ACUnitMaterial — Sun-Yellowed Weathered Japanese Outdoor A/C Condenser Enamel Shader
 *
 * Features aged ivory-beige sheet-metal patina, dark rainwater top-lid dirt streaks,
 * subtle rust speckles along bottom/corner seams, and wet rain clearcoat highlights!
 * Texture budget: ONLY 1 sampled texture (concretePBR.packedRAH for micro-grime/roughness).
 */
export function createACUnitMaterial(pbrSet, wetnessUniforms) {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.24,
    roughness: 0.50,
    clearcoat: 0.28,
    clearcoatRoughness: 0.24,
    envMapIntensity: 0.62
  });

  const horiz = positionWorld.x.add(positionWorld.z);
  const uvW = vec2(horiz.mul(1.8), positionWorld.y.mul(1.8));
  const rah = texture(pbrSet.packedRAH || pbrSet.roughnessMap, uvW);
  const uWet = wetnessUniforms.uWetness;

  // Sun-aged Japanese outdoor condenser ivory-beige enamel (never sterile bright white!)
  const baseIvory = vec3(0.74, 0.72, 0.66);
  const grimePatch = mx_fractal_noise_float(uvW.mul(1.6).add(vec2(5.2, -3.1)), 2, 2.0, 0.5, 0.35).add(0.88);
  const streakN = mx_noise_float(vec2(horiz.mul(9.0), positionWorld.y.mul(0.9)), 0.5, 0.5);
  const rainStreak = smoothstep(0.52, 0.88, streakN).mul(0.28);

  // Subtle corner/fastener rust speckling
  const rustN = mx_noise_float(uvW.mul(4.5).add(vec2(17.3, 8.9)), 0.5, 0.5);
  const rustSpot = smoothstep(0.76, 0.90, rustN).mul(0.45);

  let col = baseIvory.mul(grimePatch).mul(float(1.0).sub(rainStreak));
  col = mix(col, vec3(0.32, 0.16, 0.08), rustSpot);
  col = col.mul(mix(float(1.0), float(0.78), uWet.mul(0.65)));

  const finalRough = clamp(float(0.42).add(rah.r.mul(0.24)).add(rustSpot.mul(0.36)).sub(uWet.mul(0.14)), 0.16, 0.86);

  mat.colorNode = col;
  mat.roughnessNode = finalRough;
  mat.clearcoatNode = clamp(float(0.12).add(uWet.mul(0.55)).sub(rustSpot.mul(0.5)), 0.04, 0.72);
  mat.clearcoatRoughnessNode = clamp(mix(float(0.32), float(0.12), uWet).add(rustSpot.mul(0.3)), 0.08, 0.55);

  return mat;
}

/**
 * SpunPoleConcreteMaterial — Ultra-Realistic Japanese Spun-Cast Concrete Utility Pole Shader
 *
 * Features:
 *  - Authentic spun-cast vertical concrete mold sheen & fine aggregate pores
 *  - Dark vertical rainwater runoff streaks pouring beneath crossarms, transformers & steel clamp bands
 *  - Sticky tape / peeled-flyer adhesive residue ghosts at pedestrian eye height (y = 1.0..2.1m)
 *  - Heavy sidewalk rain-splashback grime & damp green-brown concrete base moss (y = 0..1.05m)
 *  - Subtle stainless-strap rust runoff bleed beneath mounting bands
 *
 * Texture budget: ONLY 3 sampled textures (map, normalMap, packedRAH).
 */
export function createSpunPoleConcreteMaterial(polePBR, wetnessUniforms) {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.0,
    roughness: 0.84,
    ior: 1.38,
    clearcoat: 0.0,
    clearcoatRoughness: 0.24,
    envMapIntensity: 0.44
  });

  const uWet = wetnessUniforms.uWetness;
  const u = uv();
  const uvPole = vec2(u.x.mul(1.6), u.y.mul(5.2));
  const uvMicro = uvPole.mul(2.8);

  const baseCol = texture(polePBR.map, uvPole).rgb.mul(vec3(0.58, 0.57, 0.54));
  const rah = texture(polePBR.packedRAH || polePBR.roughnessMap, uvPole);
  const rahMicro = texture(polePBR.packedRAH || polePBR.roughnessMap, uvMicro);

  // 1. Vertical rainwater runoff streaks from upper crossarms & transformers
  const py = positionWorld.y;
  const streakN = mx_fractal_noise_float(vec2(u.x.mul(14.0).add(positionWorld.z), py.mul(0.28)), 2, 2.0, 0.5, 0.5).add(0.5);
  const rainStreaks = smoothstep(0.42, 0.84, streakN).mul(0.46);

  // 2. Peeled neighborhood flyer / adhesive tape ghosts at eye level (y = 1.05..2.05m)
  const flyerBand = smoothstep(0.95, 1.15, py).mul(float(1.0).sub(smoothstep(1.95, 2.25, py)));
  const flyerPatch = smoothstep(0.64, 0.82, mx_noise_float(vec2(u.x.mul(6.5), py.mul(2.4)), 0.5, 0.5))
    .mul(flyerBand).mul(0.32);

  // 3. Rust runoff bands dripping directly beneath steel strap rings (around y = 1.66, 2.64, 5.15, 7.45)
  const rustN = smoothstep(0.60, 0.86, mx_noise_float(vec2(u.x.mul(9.0), py.mul(0.9)).add(vec2(13.1, -4.4)), 0.5, 0.5));
  const rustBleed = rustN.mul(rainStreaks).mul(0.36);

  // 4. Heavy street splashback capillary moisture & crevice base moss (y = 0..1.05m)
  const botZone = float(1.0).sub(smoothstep(0.04, 1.10, py));
  const splashN = mx_noise_float(vec2(u.x.mul(5.0), py.mul(3.5)), 0.35, 0.72);
  const groundMoisture = clamp(botZone.mul(splashN), 0.0, 0.88);
  const mossMask = botZone.mul(smoothstep(0.52, 0.82, mx_noise_float(uvPole.mul(1.8), 0.5, 0.5))).mul(0.45);

  const poleWet = clamp(uWet.mul(0.66).add(groundMoisture.mul(0.58)).add(rainStreaks.mul(0.32)), 0.0, 0.90);

  let col = baseCol;
  col = mix(col, col.mul(vec3(1.16, 1.12, 1.04)), flyerPatch); // Faded pale glue/paper ghosts
  col = col.mul(float(1.0).sub(rainStreaks.mul(0.46)));
  col = mix(col, col.mul(vec3(0.72, 0.42, 0.24)), rustBleed);
  col = mix(col, col.mul(vec3(0.44, 0.62, 0.34)), mossMask);
  col = col.mul(mix(float(1.0), float(0.48), poleWet));

  const dryR = clamp(mix(rah.r, rahMicro.r, 0.4).mul(0.30).add(0.68), 0.68, 0.96);
  const wetR = clamp(dryR.mul(0.48), 0.26, 0.62);
  const finalRough = mix(dryR, wetR, poleWet);

  // UDN concrete pore normal blending
  const n1 = texture(polePBR.normalMap, uvPole).xyz.mul(2.0).sub(1.0);
  const n2 = texture(polePBR.normalMap, uvMicro).xyz.mul(2.0).sub(1.0);
  const nComb = n1.add(vec3(n2.x.mul(0.42), n2.y.mul(0.42), 0.0)).normalize().mul(0.5).add(0.5);

  mat.colorNode = col;
  mat.roughnessNode = finalRough;
  mat.clearcoatNode = smoothstep(0.35, 0.90, poleWet).mul(0.34);
  mat.clearcoatRoughnessNode = mix(float(0.34), float(0.16), poleWet);
  mat.normalNode = normalMap(nComb, vec2(1.35, 1.35));
  mat.aoNode = rah.g;

  return mat;
}

/**
 * ConePlasticMaterial — Scuffed Wet Japanese Vermilion-Red HDPE Traffic Cone Plastic Shader.
 * Features UV-aged upper warmth, scuffed asphalt/tire grime near base, and wet raindrop clearcoat!
 * Texture budget: 0 textures (100% procedural TSL!).
 */
export function createConePlasticMaterial(wetnessUniforms) {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.0,
    roughness: 0.42,
    ior: 1.52,
    clearcoat: 0.45,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.72
  });

  const uWet = wetnessUniforms ? wetnessUniforms.uWetness : float(0.8);
  const py = positionWorld.y;
  const horiz = positionWorld.x.add(positionWorld.z);

  // Scuffed urban grime near bottom flange + subtle micro-scratches across cone body
  const botGrime = float(1.0).sub(smoothstep(0.02, 0.28, py));
  const dirtN = mx_fractal_noise_float(vec2(horiz.mul(9.0), py.mul(8.0)), 2, 2.0, 0.5, 0.5).add(0.5);
  const scuffMask = smoothstep(0.54, 0.86, dirtN).mul(botGrime.mul(0.75).add(0.28)).mul(0.52);

  // Authentic vermilion-orange Japanese HDPE (subtle sun-fade toward tip, deeper wet color near damp base)
  const baseRed = vec3(0.76, 0.145, 0.052);
  let col = mix(baseRed, baseRed.mul(vec3(1.08, 1.15, 0.95)), smoothstep(0.35, 0.72, py).mul(0.22));
  col = mix(col, vec3(0.14, 0.13, 0.12), scuffMask);
  col = col.mul(mix(float(1.0), float(0.82), uWet.mul(0.55)));

  mat.colorNode = col;
  mat.roughnessNode = clamp(float(0.36).add(scuffMask.mul(0.42)).sub(uWet.mul(0.12)), 0.14, 0.82);
  mat.clearcoatNode = clamp(float(0.22).add(uWet.mul(0.62)).sub(scuffMask.mul(0.55)), 0.06, 0.88);
  mat.clearcoatRoughnessNode = clamp(mix(float(0.26), float(0.09), uWet).add(scuffMask.mul(0.28)), 0.06, 0.46);

  return mat;
}

/**
 * ConeReflectiveMaterial — Micro-Prism Retro-Reflective White Traffic Cone Collar Shader!
 * Uses honeycomb micro-prism texture + view-aligned retro-reflection boost so streetlights
 * and viewing angles trigger authentic silvery-white Japanese cone reflection without neon blow-out!
 */
export function createConeReflectiveMaterial(reflTex, wetnessUniforms) {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.18,
    roughness: 0.24,
    ior: 1.54,
    clearcoat: 0.58,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.95
  });

  const uWet = wetnessUniforms ? wetnessUniforms.uWetness : float(0.8);
  const texCol = texture(reflTex, uv()).rgb;

  // View-aligned retro-reflection: strongest when looking straight onto micro-prism facets!
  const viewDir = normalize(cameraPosition.sub(positionWorld));
  const retro = pow(clamp(dot(normalWorld, viewDir).abs(), 0.0, 1.0), float(1.75));
  const microGlint = mx_noise_float(uv().mul(vec2(95.0, 32.0)), 0.22, 0.88);

  mat.colorNode = texCol;
  // Restrained physical retro-reflective silver-white bounce (not glowing neon!)
  mat.emissiveNode = texCol.mul(vec3(0.82, 0.88, 0.96)).mul(retro).mul(microGlint).mul(0.36);
  mat.roughnessNode = clamp(float(0.24).sub(uWet.mul(0.08)), 0.10, 0.40);
  mat.clearcoatNode = clamp(float(0.38).add(uWet.mul(0.52)), 0.20, 0.92);
  mat.clearcoatRoughnessNode = mix(float(0.22), float(0.08), uWet);

  return mat;
}

/**
 * BikeEnamelMaterial — Wet Metallic-Flake Japanese City-Bike Baked Paint Shader.
 * Features realistic rainwater clearcoat glints + subtle road-spray grime on lower fenders & chaincase!
 * Texture budget: 0 textures (100% procedural TSL!).
 */
export function createBikeEnamelMaterial(wetnessUniforms, paintHex = 0x1c3148) {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.58,
    roughness: 0.26,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.92
  });

  const uWet = wetnessUniforms ? wetnessUniforms.uWetness : float(0.8);
  const baseC = new THREE.Color(paintHex);
  const py = positionWorld.y;
  const horiz = positionWorld.x.add(positionWorld.z);

  // Subtle wet road splashback grime on lower fenders, chaincase & bottom bracket (y < 0.36m)
  const lowZone = float(1.0).sub(smoothstep(0.06, 0.38, py));
  const grimeN = mx_noise_float(vec2(horiz.mul(14.0), py.mul(12.0)), 0.5, 0.5);
  const splashGrime = smoothstep(0.48, 0.84, grimeN).mul(lowZone).mul(0.46);

  let col = vec3(baseC.r, baseC.g, baseC.b);
  col = mix(col, vec3(0.14, 0.13, 0.12), splashGrime);

  mat.colorNode = col;
  mat.metalnessNode = float(0.58).mul(float(1.0).sub(splashGrime.mul(0.85)));
  mat.roughnessNode = clamp(float(0.24).add(splashGrime.mul(0.48)).sub(uWet.mul(0.06)), 0.12, 0.80);
  mat.clearcoatNode = clamp(float(0.55).add(uWet.mul(0.38)).sub(splashGrime.mul(0.75)), 0.08, 0.95);
  mat.clearcoatRoughnessNode = clamp(mix(float(0.18), float(0.07), uWet).add(splashGrime.mul(0.35)), 0.06, 0.52);

  return mat;
}

/**
 * TerracottaPotMaterial — Photorealistic Weathered Japanese Unglazed Terracotta Clay Shader.
 * Features porous fired-clay micro-relief, wheel-throwing bands, chalky white mineral lime
 * efflorescence along the rim/soil line, capillary moisture darkening from the saucer, and subtle damp moss!
 * Texture budget: 1 sampled texture (concrete/clay micro-normal).
 */
export function createTerracottaPotMaterial(clayNormalTex, wetnessUniforms) {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.0,
    roughness: 0.78,
    ior: 1.52,
    clearcoat: 0.18,
    clearcoatRoughness: 0.42,
    envMapIntensity: 0.65
  });

  const uWet = wetnessUniforms ? wetnessUniforms.uWetness : float(0.8);
  const u = uv();
  const py = positionWorld.y;
  const pxz = positionWorld.x.add(positionWorld.z);

  // Porous kiln-clay macro & micro variation + subtle horizontal potter's wheel bands
  const macroN = mx_fractal_noise_float(positionWorld.mul(6.5), 3, 2.0, 0.5).mul(0.5).add(0.5);
  const wheelBand = sin(py.mul(165.0).add(macroN.mul(2.5))).mul(0.5).add(0.5);

  // Warm aged Japanese unglazed terracotta base (authentic baked red-ochre clay, never flat pink!)
  let col = mix(vec3(0.46, 0.20, 0.11), vec3(0.62, 0.29, 0.16), macroN);
  col = col.mul(mix(float(0.93), float(1.05), wheelBand));

  // Chalky white mineral lime efflorescence (hard-water salt bloom around rim & upper clay wall!)
  const rimZone = smoothstep(0.16, 0.25, py).mul(float(1.0).sub(smoothstep(0.31, 0.36, py)));
  const effN = mx_fractal_noise_float(positionWorld.mul(24.0), 3, 2.1, 0.5).mul(0.5).add(0.5);
  const limeBloom = smoothstep(0.54, 0.84, effN).mul(rimZone).mul(0.48);
  col = mix(col, vec3(0.76, 0.72, 0.65), limeBloom);

  // Capillary water soaking wicking upward from the saucer + rain darkening!
  const capillary = float(1.0).sub(smoothstep(0.04, 0.19, py));
  const wetPatch = mx_noise_float(vec2(pxz.mul(14.0), py.mul(9.0)), 0.5, 0.5);
  const localWet = clamp(capillary.mul(0.88).add(uWet.mul(0.42).mul(wetPatch)), 0.0, 1.0);
  // Porous terracotta darkens dramatically when saturated with water!
  col = col.mul(mix(float(1.0), float(0.46), localWet));

  // Faint damp urban moss tucked right near the saucer & base crevice
  const mossMask = smoothstep(0.58, 0.86, effN).mul(float(1.0).sub(smoothstep(0.03, 0.12, py))).mul(0.42);
  col = mix(col, vec3(0.11, 0.17, 0.08), mossMask);

  mat.colorNode = col;
  if (clayNormalTex) {
    mat.normalNode = normalMap(texture(clayNormalTex, u.mul(vec2(3.0, 2.0))), vec2(0.55, 0.55));
  }
  mat.roughnessNode = clamp(mix(float(0.86), float(0.36), localWet).add(limeBloom.mul(0.18)), 0.26, 0.94);
  mat.clearcoatNode = clamp(localWet.mul(0.42).sub(limeBloom.mul(0.35)), 0.0, 0.52);
  mat.clearcoatRoughnessNode = mix(float(0.48), float(0.16), localWet);

  return mat;
}

/**
 * CeramicGlazePotMaterial — Glazed Japanese Shigaraki / Tokoname Stoneware Planter Shader.
 * Deep espresso-chestnut kiln glaze with subtle iron speckles, dripping sheen, and unglazed wet base foot.
 * Texture budget: 0 textures (100% procedural TSL!).
 */
export function createCeramicGlazePotMaterial(wetnessUniforms) {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.06,
    roughness: 0.28,
    ior: 1.54,
    clearcoat: 0.74,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.88
  });

  const uWet = wetnessUniforms ? wetnessUniforms.uWetness : float(0.8);
  const py = positionWorld.y;

  const glazeVar = mx_fractal_noise_float(positionWorld.mul(10.0), 3, 2.0, 0.5).mul(0.5).add(0.5);
  const ironSpeck = mx_noise_float(positionWorld.mul(52.0), 0.5, 0.5);
  const footUnglazed = float(1.0).sub(smoothstep(0.045, 0.085, py));

  // Rich chestnut-charcoal Shigaraki kiln glaze transitioning subtly toward warm amber near upper shoulder
  let col = mix(vec3(0.11, 0.085, 0.072), vec3(0.24, 0.17, 0.13), glazeVar.mul(smoothstep(0.08, 0.34, py)));
  col = mix(col, vec3(0.34, 0.24, 0.17), smoothstep(0.76, 0.94, ironSpeck).mul(0.35));
  col = mix(col, vec3(0.20, 0.16, 0.13), footUnglazed);

  mat.colorNode = col;
  mat.roughnessNode = clamp(mix(float(0.26), float(0.76), footUnglazed).sub(uWet.mul(0.08)), 0.10, 0.84);
  mat.clearcoatNode = clamp(mix(float(0.68).add(uWet.mul(0.24)), float(0.18), footUnglazed), 0.12, 0.94);
  mat.clearcoatRoughnessNode = mix(float(0.18), float(0.07), uWet);

  return mat;
}

/**
 * WetLeafMaterial — Photorealistic Wet Japanese Botanical Leaf Shader (Aspidistra / Broadleaf Shrub).
 * Combines 1024px botanical midrib & pinnate vein albedo/normal maps, spatial per-leaf chlorophyll
 * variation, glossy rainwater cuticle clearcoat, and soft backlit emerald subsurface glow!
 * Texture budget: 2 sampled textures (leaf albedo + leaf normal).
 */
export function createWetLeafMaterial(leafAlbedoTex, leafNormalTex, wetnessUniforms) {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    side: THREE.DoubleSide,
    metalness: 0.0,
    roughness: 0.32,
    ior: 1.44,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.92
  });

  const uWet = wetnessUniforms ? wetnessUniforms.uWetness : float(0.8);
  const uWind = wetnessUniforms ? wetnessUniforms.uWind : float(0.2);
  const uRain = wetnessUniforms ? wetnessUniforms.uRainIntensity : float(0.25);
  const u = uv();
  const baseTex = texture(leafAlbedoTex, u).rgb;

  // Subtle wind-sway & tiny raindrop-impact tip quiver on outer leaf blades (Section 20 — works even after MeshBatcher!)
  // uv.y = 0 at rooted petiole base -> 1 at arching leaf tip!
  const tipFlex = pow(clamp(u.y, float(0.0), float(1.0)), float(1.75));
  const phaseSeed = positionWorld.x.mul(7.3).add(positionWorld.z.mul(5.9));
  const windSway = sin(time.mul(2.1).add(phaseSeed)).mul(0.0085).mul(uWind.mul(1.8).add(0.25));
  const rainTap = sin(time.mul(13.5).add(phaseSeed.mul(3.1))).pow(6.0).mul(-0.0045).mul(uRain);
  mat.positionNode = positionLocal.add(vec3(windSway, rainTap, windSway.mul(0.65)).mul(tipFlex));

  // Per-leaf & spatial organic chlorophyll tone variation (so neighboring leaves look naturally varied!)
  const leafTintN = mx_noise_float(positionWorld.mul(3.8), 0.5, 0.5);
  const deepEmerald = vec3(0.74, 0.86, 0.74);
  const freshJade = vec3(1.14, 1.18, 0.96);
  let col = baseTex.mul(mix(deepEmerald, freshJade, leafTintN));

  // Rainwater saturates & deepens leaf pigment slightly
  col = col.mul(mix(float(1.0), float(0.84), uWet));

  // Subtle rainwater bead / waxy cuticle roughness variation across the blade
  const beadN = mx_noise_float(u.mul(vec2(26.0, 48.0)).add(positionWorld.xz.mul(8.0)), 0.5, 0.5);
  const wetFilm = clamp(uWet.mul(0.78).add(beadN.mul(0.22)), 0.15, 1.0);

  // Subtle backlit botanical subsurface sheen (keeps foliage alive and leafy in dim warm street bounce!)
  const viewDir = normalize(cameraPosition.sub(positionWorld));
  const rim = pow(float(1.0).sub(clamp(abs(dot(normalWorld, viewDir)), 0.0, 1.0)), float(2.2));
  const sssGlow = col.mul(vec3(0.45, 0.85, 0.35)).mul(mix(float(0.025), float(0.075), rim));

  mat.colorNode = col;
  mat.emissiveNode = sssGlow;
  if (leafNormalTex) {
    mat.normalNode = normalMap(texture(leafNormalTex, u), vec2(0.88, 0.88));
  }
  mat.roughnessNode = clamp(mix(float(0.42), float(0.18), wetFilm), 0.14, 0.52);
  mat.clearcoatNode = clamp(float(0.32).add(wetFilm.mul(0.62)), 0.20, 0.94);
  mat.clearcoatRoughnessNode = clamp(mix(float(0.24), float(0.06), wetFilm), 0.05, 0.30);

  return mat;
}
