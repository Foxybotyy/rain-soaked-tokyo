import * as THREE from 'three/webgpu';
import { sampleRoadElevation } from '../road/RoadDamageSystem.js';
import {
  createConePlasticMaterial,
  createConeReflectiveMaterial,
  createBikeEnamelMaterial,
  createTerracottaPotMaterial,
  createCeramicGlazePotMaterial,
  createWetLeafMaterial
} from '../buildings/materials/SignAndPropMaterials.js';

/**
 * Controlled, believable placement of street-level Tokyo storytelling props:
 * Ultra-realistic parked Japanese Mamachari bicycles (20-spoke crossed wheels, dynamo hub/lamp,
 * curved fenders, brake cables, bell, ring lock, Tokyo防犯登録 sticker & dual drop-stand),
 * weighted rubber-base Japanese traffic cones (カラーコーン + コーンベッド + コーンバー),
 * ribbed municipal trash bins, beer crates, propane tanks, potted wet plants & garbage bags.
 */
export function buildStreetProps(worldScene, assetManager, lighting, wetnessUniforms = null) {
  const scene = worldScene.scene;
  const group = new THREE.Group();
  group.name = 'StreetProps';

  // =========================================================================
  // SHARED ULTRA-REALISTIC TRAFFIC CONE & MAMACHARI BICYCLE MATERIALS
  // (Shared cleanly across all instances so MeshBatcher fuses them into minimal draw calls!)
  // =========================================================================
  const coneRedMat = createConePlasticMaterial(wetnessUniforms);
  const coneReflTex = assetManager.getPropTexture('cone_reflective.jpg', false, THREE.RepeatWrapping);
  const coneReflMat = createConeReflectiveMaterial(coneReflTex, wetnessUniforms);
  const coneRubberMat = new THREE.MeshPhysicalMaterial({
    color: 0x16171a, roughness: 0.78, metalness: 0.0, clearcoat: 0.28, clearcoatRoughness: 0.34
  });
  const coneInnerMat = new THREE.MeshStandardMaterial({ color: 0x1a0906, roughness: 0.90, metalness: 0.0 });
  const coneBarTex = assetManager.getPropTexture('cone_bar_stripes.jpg', false, THREE.RepeatWrapping);
  const coneBarMat = new THREE.MeshPhysicalMaterial({
    map: coneBarTex, roughness: 0.34, metalness: 0.04, clearcoat: 0.45, clearcoatRoughness: 0.18
  });

  // Shared Bicycle hardware materials (wet stainless chrome, wet tire rubber, brass, prismatic reflectors!)
  const bikeChromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xcfd4da, roughness: 0.16, metalness: 0.94, clearcoat: 0.45, clearcoatRoughness: 0.10
  });
  const bikeDarkSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0x26282c, roughness: 0.42, metalness: 0.80, clearcoat: 0.30, clearcoatRoughness: 0.22
  });
  const bikeRubberMat = new THREE.MeshPhysicalMaterial({
    color: 0x131416, roughness: 0.64, metalness: 0.0, clearcoat: 0.32, clearcoatRoughness: 0.28
  });
  const bikeBasketMat = new THREE.MeshPhysicalMaterial({
    color: 0x2b2e33, roughness: 0.38, metalness: 0.74, clearcoat: 0.36, clearcoatRoughness: 0.20
  });
  const bikeSaddleBrown = new THREE.MeshPhysicalMaterial({
    color: 0x3b2214, roughness: 0.44, metalness: 0.0, clearcoat: 0.42, clearcoatRoughness: 0.20
  });
  const bikeSaddleBlack = new THREE.MeshPhysicalMaterial({
    color: 0x191a1d, roughness: 0.42, metalness: 0.0, clearcoat: 0.44, clearcoatRoughness: 0.18
  });
  const bikeReflRedMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc1610, emissive: 0x9c0c08, emissiveIntensity: 0.42, roughness: 0.14, metalness: 0.10, clearcoat: 0.85, clearcoatRoughness: 0.08
  });
  const bikeReflAmberMat = new THREE.MeshPhysicalMaterial({
    color: 0xe28612, emissive: 0x7c4206, emissiveIntensity: 0.22, roughness: 0.16, metalness: 0.08, clearcoat: 0.80
  });
  const bikeLensMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f2ff, roughness: 0.08, metalness: 0.06, transparent: true, opacity: 0.58, ior: 1.50, clearcoat: 0.90
  });
  const bikeBrassMat = new THREE.MeshStandardMaterial({ color: 0xc2983c, roughness: 0.26, metalness: 0.92 });
  const bikeRegTex = assetManager.getPropTexture('bike_reg_sticker.jpg', false, THREE.ClampToEdgeWrapping);
  const bikeRegMat = new THREE.MeshStandardMaterial({ map: bikeRegTex, roughness: 0.34, metalness: 0.0 });

  // Curated authentic Japanese neighborhood Mamachari paint finishes (cached for batching!)
  const bikePaintCache = new Map();
  const getBikePaintMat = (hex) => {
    if (!bikePaintCache.has(hex)) {
      bikePaintCache.set(hex, createBikeEnamelMaterial(wetnessUniforms, hex));
    }
    return bikePaintCache.get(hex);
  };

  // Shared Ultra-Realistic Potted Japanese Storefront Plant Materials (batched into minimal draw calls!)
  const clayNormalTex = assetManager.pbrSets.get('concrete_wall_006|1x1')?.normalMap || null;
  const plantTerraMat = createTerracottaPotMaterial(clayNormalTex, wetnessUniforms);
  const plantCeramicMat = createCeramicGlazePotMaterial(wetnessUniforms);
  const leafAlbedoTex = assetManager.getPropTexture('leaf_botanical_albedo.jpg', false, THREE.ClampToEdgeWrapping, true);
  const leafNormalTex = assetManager.getPropTexture('leaf_botanical_normal.jpg', false, THREE.ClampToEdgeWrapping, false);
  const plantLeafMat = createWetLeafMaterial(leafAlbedoTex, leafNormalTex, wetnessUniforms);
  const plantSoilMat = new THREE.MeshPhysicalMaterial({
    color: 0x15100b, roughness: 0.88, metalness: 0.0, clearcoat: 0.26, clearcoatRoughness: 0.34
  });
  const plantPebbleMat = new THREE.MeshPhysicalMaterial({
    color: 0x4b3c2d, roughness: 0.68, metalness: 0.0, clearcoat: 0.36, clearcoatRoughness: 0.28
  });
  const plantStemMat = new THREE.MeshPhysicalMaterial({
    color: 0x203217, roughness: 0.50, metalness: 0.0, clearcoat: 0.42, clearcoatRoughness: 0.22
  });
  const plantBarkMat = new THREE.MeshPhysicalMaterial({
    color: 0x2f2319, roughness: 0.80, metalness: 0.0, clearcoat: 0.22, clearcoatRoughness: 0.36
  });

  function placePart(packKey, partName, x, z, {
    y = null, rotY = 0, rotX = 0, rotZ = 0, scale = 1.0,
    colliderRadius = 0, shadowSize = 0, shadowOpacity = 0.6
  } = {}) {
    const obj = assetManager.getModelPart(packKey, partName);
    if (!obj) return null;
    const groundY = y !== null ? y : Math.max(0.0, sampleRoadElevation(x, z)) + 0.012;
    obj.position.set(x, groundY, z);
    obj.rotation.set(rotX, rotY, rotZ);
    obj.scale.setScalar(scale);
    group.add(obj);

    if (colliderRadius > 0) {
      worldScene.addCollider(x - colliderRadius, x + colliderRadius, z - colliderRadius, z + colliderRadius);
    }
    if (shadowSize > 0) {
      lighting.addContactShadow(x, z, shadowSize, shadowSize, shadowOpacity, rotY);
    }
    return obj;
  }

  function placeUltraCone(x, z, { rotY = 0, y = null } = {}) {
    const cone = assetManager.getModelPart('traffic_cone_ultra', 'TrafficConeUltra');
    if (!cone) return null;
    cone.traverse((ch) => {
      if (!ch.isMesh || !ch.material) return;
      const mn = ch.material.name || '';
      if (mn.includes('Cone_RedHDPE')) ch.material = coneRedMat;
      else if (mn.includes('Cone_ReflectiveBand')) ch.material = coneReflMat;
      else if (mn.includes('Cone_RubberWeight')) ch.material = coneRubberMat;
      else if (mn.includes('Cone_HollowInner')) ch.material = coneInnerMat;
    });
    const groundY = y !== null ? y : Math.max(-0.008, sampleRoadElevation(x, z)) + 0.004;
    cone.position.set(x, groundY, z);
    cone.rotation.y = rotY;
    group.add(cone);
    worldScene.addCollider(x - 0.22, x + 0.22, z - 0.22, z + 0.22);
    lighting.addContactShadow(x, z, 0.56, 0.56, 0.62, rotY);
    return cone;
  }

  function placeConeBarBetween(x1, z1, x2, z2, y = 0.56) {
    const bar = assetManager.getModelPart('traffic_cone_ultra', 'TrafficConeBar');
    if (!bar) return null;
    bar.traverse((ch) => {
      if (!ch.isMesh || !ch.material) return;
      const mn = ch.material.name || '';
      if (mn.includes('Cone_BarStripe')) ch.material = coneBarMat;
      else if (mn.includes('Cone_RubberWeight')) ch.material = coneRubberMat;
    });
    const dx = x2 - x1;
    const dz = z2 - z1;
    const dist = Math.hypot(dx, dz);
    bar.position.set((x1 + x2) * 0.5, y, (z1 + z2) * 0.5);
    // Default TrafficConeBar pole runs along X (length 1.22m between ring centers)
    bar.rotation.y = -Math.atan2(dz, dx);
    bar.scale.set(dist / 1.22, 1.0, 1.0);
    group.add(bar);
    return bar;
  }

  function placeUltraBicycle(x, z, {
    y = 0.032, rotY = 0, rotZ = -0.03, paintHex = 0x1c324a, brownSaddle = true
  } = {}) {
    const bike = assetManager.getModelPart('bicycle');
    if (!bike) return null;
    const frameMat = getBikePaintMat(paintHex);
    const saddleMat = brownSaddle ? bikeSaddleBrown : bikeSaddleBlack;
    bike.traverse((ch) => {
      if (!ch.isMesh || !ch.material) return;
      const mn = ch.material.name || '';
      if (mn.includes('Bike_Frame')) ch.material = frameMat;
      else if (mn.includes('Bike_Chrome')) ch.material = bikeChromeMat;
      else if (mn.includes('Bike_DarkSteel')) ch.material = bikeDarkSteelMat;
      else if (mn.includes('Bike_Rubber')) ch.material = bikeRubberMat;
      else if (mn.includes('Bike_Saddle')) ch.material = saddleMat;
      else if (mn.includes('Bike_Basket')) ch.material = bikeBasketMat;
      else if (mn.includes('Bike_ReflectorRed')) ch.material = bikeReflRedMat;
      else if (mn.includes('Bike_ReflectorAmber')) ch.material = bikeReflAmberMat;
      else if (mn.includes('Bike_LampLens')) { ch.material = bikeLensMat; ch.castShadow = false; }
      else if (mn.includes('Bike_Brass')) ch.material = bikeBrassMat;
      else if (mn.includes('Bike_RegSticker')) ch.material = bikeRegMat;
    });
    bike.position.set(x, y, z);
    bike.rotation.set(0, rotY, rotZ);
    group.add(bike);
    worldScene.addCollider(x - 0.42, x + 0.42, z - 0.42, z + 0.42);
    lighting.addContactShadow(x, z, 1.48, 0.72, 0.56, rotY);
    return bike;
  }

  function placeUltraPlant(x, z, variantIndex, { y = 0.034, rotY = 0, scale = 1.0 } = {}) {
    const partName = variantIndex % 2 === 0 ? 'PottedPlant_Aspidistra' : 'PottedPlant_Shrub';
    const plant = assetManager.getModelPart('potted_plant_ultra', partName);
    if (!plant) return null;
    plant.traverse((ch) => {
      if (!ch.isMesh || !ch.material) return;
      const mn = ch.material.name || '';
      if (mn.includes('Plant_Terracotta')) ch.material = plantTerraMat;
      else if (mn.includes('Plant_DarkCeramic')) ch.material = plantCeramicMat;
      else if (mn.includes('Plant_WetSoil')) ch.material = plantSoilMat;
      else if (mn.includes('Plant_AkadamaPebble')) { ch.material = plantPebbleMat; ch.castShadow = false; }
      else if (mn.includes('Plant_StemWood')) ch.material = plantStemMat;
      else if (mn.includes('Plant_BarkWood')) ch.material = plantBarkMat;
      else if (mn.includes('Plant_LeafBotanical')) ch.material = plantLeafMat;
    });
    plant.position.set(x, y, z);
    plant.rotation.y = rotY;
    plant.scale.setScalar(scale);
    group.add(plant);
    worldScene.addCollider(x - 0.19 * scale, x + 0.19 * scale, z - 0.19 * scale, z + 0.19 * scale);
    lighting.addContactShadow(x, z, 0.48 * scale, 0.48 * scale, 0.62, rotY);
    return plant;
  }

  // =========================================================================
  // 1. FOREGROUND RIGHT HERO PROPS (70L Japanese Trash Bin + Ultra Mamachari Bike!)
  // =========================================================================
  const labelTex = assetManager.getPropTexture('bin_street_label.jpg');
  const polyGreyMat = new THREE.MeshPhysicalMaterial({
    color: 0x767874, roughness: 0.44, metalness: 0.04, clearcoat: 0.36, clearcoatRoughness: 0.28
  });
  const lidDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0x525658, roughness: 0.38, metalness: 0.06, clearcoat: 0.42, clearcoatRoughness: 0.24
  });
  const binLabelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.42, metalness: 0.0 });

  const rightBin = assetManager.getModelPart('poles_and_bins', 'StreetTrashBin');
  if (rightBin) {
    rightBin.traverse((c) => {
      if (!c.isMesh || !c.material) return;
      const mn = c.material.name || '';
      if (mn.includes('Bin_GreyPoly')) c.material = polyGreyMat;
      else if (mn.includes('Bin_DarkGreyLid')) c.material = lidDarkMat;
      else if (mn.includes('Bin_StreetLabel')) c.material = binLabelMat;
    });
    rightBin.position.set(2.74, 0.036, -5.35);
    rightBin.rotation.y = -Math.PI * 0.48;
    rightBin.scale.setScalar(1.04);
    group.add(rightBin);
    worldScene.addCollider(2.44, 3.04, -5.65, -5.05);
    lighting.addContactShadow(2.74, -5.35, 0.78, 0.78, 0.65);
  }

  // Secondary realistic street bins for authentic neighborhood variety
  const alleyWireBin = assetManager.getModelPart('poles_and_bins', 'WireAlleyBin');
  if (alleyWireBin) {
    alleyWireBin.position.set(-4.35, 0.015, -19.55);
    group.add(alleyWireBin);
    worldScene.addCollider(-4.60, -4.10, -19.80, -19.30);
    lighting.addContactShadow(-4.35, -19.55, 0.56, 0.56, 0.58);
  }
  const midRightBin = assetManager.getModelPart('poles_and_bins', 'StreetTrashBin');
  if (midRightBin) {
    midRightBin.traverse((c) => {
      if (!c.isMesh || !c.material) return;
      const mn = c.material.name || '';
      if (mn.includes('Bin_GreyPoly')) c.material = polyGreyMat;
      else if (mn.includes('Bin_DarkGreyLid')) c.material = lidDarkMat;
      else if (mn.includes('Bin_StreetLabel')) c.material = binLabelMat;
    });
    midRightBin.position.set(2.82, 0.036, -20.4);
    midRightBin.rotation.y = -Math.PI * 0.52;
    group.add(midRightBin);
    worldScene.addCollider(2.54, 3.10, -20.68, -20.12);
    lighting.addContactShadow(2.82, -20.4, 0.76, 0.76, 0.60);
  }

  // Hero Parked Japanese Mamachari Bicycle on right roadside curb (deep navy-slate metallic enamel + brown saddle!)
  placeUltraBicycle(2.58, -8.35, {
    y: 0.032, rotY: Math.PI * 0.47, rotZ: -0.04, paintHex: 0x1b334d, brownSaddle: true
  });

  // =========================================================================
  // 2. STORYTELLING CLUSTERS ALONG STOREFRONTS & WALKABLE SIDE ALLEYS
  // =========================================================================
  // Left Alley #1 Service Backstage (x = -4.2 to -14, z = -17.7 to -19.8)
  placePart('props_kit', 'BeerCrate', -4.25, -17.80, { y: 0.01, rotY: 0.08, colliderRadius: 0.25, shadowSize: 0.65 });
  placePart('props_kit', 'BeerCrate', -4.25, -17.80, { y: 0.31, rotY: 0.04 });
  placePart('props_kit', 'BeerCrate', -4.78, -17.78, { y: 0.01, rotY: -0.12, colliderRadius: 0.25, shadowSize: 0.65 });
  placePart('props_kit', 'GasCylinder', -5.65, -17.72, { y: 0.01, rotY: 0.4, colliderRadius: 0.24, shadowSize: 0.55 });
  placePart('props_kit', 'GasCylinder', -6.05, -17.72, { y: 0.01, rotY: 1.2, colliderRadius: 0.24, shadowSize: 0.55 });
  placePart('ac_unit', null, -7.25, -17.72, { y: 0.01, rotY: 0.0, shadowSize: 0.95 });
  placePart('ac_unit', null, -8.20, -17.72, { y: 0.01, rotY: 0.0, shadowSize: 0.95 });
  worldScene.addAudioAnchor('vent', new THREE.Vector3(-7.6, 0.5, -17.7));

  // Ultra-realistic potted wet Japanese evergreen plants (Aspidistra in hollow terracotta + Shigaraki shrub!)
  const plantSpots = [
    [-2.85, -2.05], [-2.88, -11.95], [2.85, -13.1], [2.85, -16.8],
    [-2.85, -20.5], [2.85, -21.2], [-2.85, -41.5], [2.85, -54.8]
  ];
  plantSpots.forEach(([px, pz], idx) => {
    placeUltraPlant(px, pz, idx, {
      y: 0.034,
      rotY: px * 2.1 + pz,
      scale: 0.94 + ((idx * 37) % 10) * 0.015
    });
  });

  // Additional parked neighborhood Mamachari bicycles in varied authentic Japanese city-bike finishes!
  placeUltraBicycle(-2.58, -26.2, { y: 0.032, rotY: -Math.PI * 0.45, rotZ: 0.04, paintHex: 0xc2bcb0, brownSaddle: true });  // Cream ivory
  placeUltraBicycle( 2.58, -35.8, { y: 0.032, rotY:  Math.PI * 0.52, rotZ: -0.03, paintHex: 0x622228, brownSaddle: false }); // Muted burgundy
  placeUltraBicycle(-2.62, -49.5, { y: 0.032, rotY: -Math.PI * 0.48, rotZ: 0.04, paintHex: 0x264434, brownSaddle: true });  // Classic forest green
  placeUltraBicycle( 2.58, -71.2, { y: 0.032, rotY:  Math.PI * 0.46, rotZ: -0.04, paintHex: 0x6e747a, brownSaddle: false }); // Metallic silver-pewter

  // Ultra-Realistic Weighted Japanese Traffic Cones (カラーコーン + コーンベッド) + Striped Cone Bar (コーンバー)!
  // Twin cones linked by a yellow/black striped Japanese cone bar guarding the right-curb utility patch!
  placeUltraCone(2.44, -24.15, { rotY: 0.35 });
  placeUltraCone(2.44, -25.45, { rotY: -0.25 });
  placeConeBarBetween(2.44, -24.15, 2.44, -25.45, 0.56);
  // Single weathered cone tucked beside a damp curb repair spot further downstreet
  placeUltraCone(-2.48, -67.5, { rotY: 0.52 });

  // Tied translucent municipal garbage bags tucked neatly beside utility poles for morning pickup
  placePart('props_kit', 'GarbageBag', -2.76, -34.0, { y: 0.028, scale: 0.95, shadowSize: 0.55 });
  placePart('props_kit', 'GarbageBag', -2.92, -34.4, { y: 0.028, scale: 0.84, rotY: 1.4, shadowSize: 0.50 });
  placePart('props_kit', 'GarbageBag', 2.75, -58.0, { y: 0.028, scale: 0.92, shadowSize: 0.55 });

  // Extra beer crates & gas cylinders by midground/far izakayas
  placePart('props_kit', 'BeerCrate', 2.86, -54.2, { y: 0.03, rotY: 0.05, colliderRadius: 0.25, shadowSize: 0.65 });
  placePart('props_kit', 'BeerCrate', 2.86, -54.2, { y: 0.33, rotY: -0.06 });
  placePart('props_kit', 'GasCylinder', 4.35, -38.4, { y: 0.01, rotY: 0.2, colliderRadius: 0.24, shadowSize: 0.55 });

  scene.add(group);
  return group;
}
