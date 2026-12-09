import * as THREE from 'three/webgpu';
import { sampleRoadElevation } from '../road/RoadDamageSystem.js';

/**
 * Controlled, believable placement of street-level Tokyo storytelling props:
 * Parked mamachari bicycles, cast-iron drainage grates, Tokyo manhole covers,
 * beer crates with bottles, propane gas tanks, potted wet plants, municipal trash bins,
 * traffic cones, tied garbage bags, and wet fallen leaves along damp gutters.
 */
export function buildStreetProps(worldScene, assetManager, lighting) {
  const scene = worldScene.scene;
  const group = new THREE.Group();
  group.name = 'StreetProps';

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

  // =========================================================================
  // 1. FOREGROUND RIGHT HERO PROPS (Ultra-detailed 70L ribbed Japanese outdoor bin + Mamachari bike!)
  // =========================================================================
  const rightBin = assetManager.getModelPart('poles_and_bins', 'StreetTrashBin');
  if (rightBin) {
    const labelTex = assetManager.getPropTexture('bin_street_label.jpg');
    const polyGreyMat = new THREE.MeshPhysicalMaterial({
      color: 0x767874, roughness: 0.44, metalness: 0.04, clearcoat: 0.36, clearcoatRoughness: 0.28
    });
    const lidDarkMat = new THREE.MeshPhysicalMaterial({
      color: 0x525658, roughness: 0.38, metalness: 0.06, clearcoat: 0.42, clearcoatRoughness: 0.24
    });
    const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.42, metalness: 0.0 });
    rightBin.traverse((c) => {
      if (!c.isMesh || !c.material) return;
      const mn = c.material.name || '';
      if (mn.includes('Bin_GreyPoly')) c.material = polyGreyMat;
      else if (mn.includes('Bin_DarkGreyLid')) c.material = lidDarkMat;
      else if (mn.includes('Bin_StreetLabel')) c.material = labelMat;
    });
    rightBin.position.set(2.74, 0.036, -5.35);
    rightBin.rotation.y = -Math.PI * 0.48;
    rightBin.scale.setScalar(1.04);
    group.add(rightBin);
    worldScene.addCollider(2.44, 3.04, -5.65, -5.05);
    lighting.addContactShadow(2.74, -5.35, 0.78, 0.78, 0.65);
  }

  // Secondary realistic street bins for authentic neighborhood variety (Alley #1 wire bin + midground commercial bin)
  const alleyWireBin = assetManager.getModelPart('poles_and_bins', 'WireAlleyBin');
  if (alleyWireBin) {
    alleyWireBin.position.set(-4.35, 0.015, -19.55);
    group.add(alleyWireBin);
    lighting.addContactShadow(-4.35, -19.55, 0.56, 0.56, 0.58);
  }
  const midRightBin = assetManager.getModelPart('poles_and_bins', 'StreetTrashBin');
  if (midRightBin) {
    const labelTex = assetManager.getPropTexture('bin_street_label.jpg');
    midRightBin.traverse((c) => {
      if (c.isMesh && c.material && c.material.name.includes('Bin_StreetLabel')) {
        c.material = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.45 });
      }
    });
    midRightBin.position.set(2.82, 0.036, -20.4);
    midRightBin.rotation.y = -Math.PI * 0.52;
    group.add(midRightBin);
    lighting.addContactShadow(2.82, -20.4, 0.76, 0.76, 0.60);
  }

  // Parked Japanese Mamachari Bicycle leaned gently on right sidewalk (exact reference right foreground!)
  placePart('bicycle', null, 2.52, -8.35, {
    y: 0.025, rotY: Math.PI * 0.48, rotZ: -0.07, scale: 1.0, colliderRadius: 0.42, shadowSize: 1.35, shadowOpacity: 0.52
  });

  // Note: Open-slotted drainage grates, embossed Tokyo manholes, valve covers, curled leaves & micro-debris
  // are now built by the dedicated modular road systems (DrainageSystem.js & RoadDetailSystem.js).

  // =========================================================================
  // 3. STORYTELLING CLUSTERS ALONG STOREFRONTS & WALKABLE SIDE ALLEYS
  // =========================================================================
  // Left Alley #1 Service Backstage (x = -4.2 to -14, z = -17.7 to -19.8)
  // Stacked plastic beer crates outside the Yakitori Izakaya kitchen side wall!
  placePart('props_kit', 'BeerCrate', -4.25, -17.80, { y: 0.01, rotY: 0.08, shadowSize: 0.65 });
  placePart('props_kit', 'BeerCrate', -4.25, -17.80, { y: 0.31, rotY: 0.04 });
  placePart('props_kit', 'BeerCrate', -4.78, -17.78, { y: 0.01, rotY: -0.12, shadowSize: 0.65 });
  // Tall grey LP propane gas cylinders chained beside izakaya service alley wall
  placePart('props_kit', 'GasCylinder', -5.65, -17.72, { y: 0.01, rotY: 0.4, colliderRadius: 0.24, shadowSize: 0.55 });
  placePart('props_kit', 'GasCylinder', -6.05, -17.72, { y: 0.01, rotY: 1.2, colliderRadius: 0.24, shadowSize: 0.55 });
  // Ground-mounted A/C condenser units in Alley #1 + spatial ventilation fan hum!
  placePart('ac_unit', null, -7.25, -17.72, { y: 0.01, rotY: 0.0, shadowSize: 0.95 });
  placePart('ac_unit', null, -8.20, -17.72, { y: 0.01, rotY: 0.0, shadowSize: 0.95 });
  worldScene.addAudioAnchor('vent', new THREE.Vector3(-7.6, 0.5, -17.7));

  // Potted wet evergreen plants framing shop entrances
  const plantSpots = [
    [-2.85, -2.05], [-2.88, -11.95], [2.85, -13.1], [2.85, -16.8],
    [-2.85, -20.5], [2.85, -21.2], [-2.85, -41.5], [2.85, -54.8]
  ];
  for (const [px, pz] of plantSpots) {
    placePart('props_kit', 'PottedPlant', px, pz, {
      y: 0.032, rotY: px * 2.1 + pz, scale: 0.92 + (Math.abs(pz % 3) * 0.08), shadowSize: 0.46
    });
  }

  // Additional parked bicycles along the neighborhood (quiet 11 PM commuters & staff bikes)
  placePart('bicycle', null, -2.55, -26.2, { y: 0.025, rotY: -Math.PI * 0.44, rotZ: 0.06, colliderRadius: 0.42, shadowSize: 1.3 });
  placePart('bicycle', null, 2.55, -35.8, { y: 0.025, rotY: Math.PI * 0.52, rotZ: -0.05, colliderRadius: 0.42, shadowSize: 1.3 });
  placePart('bicycle', null, -2.62, -49.5, { y: 0.025, rotY: -Math.PI * 0.48, rotZ: 0.07, colliderRadius: 0.42, shadowSize: 1.3 });
  placePart('bicycle', null, 2.58, -71.2, { y: 0.025, rotY: Math.PI * 0.46, rotZ: -0.06, colliderRadius: 0.42, shadowSize: 1.3 });

  // Orange reflective Japanese traffic cones guarding a small damp utility repair patch on right curb
  placePart('props_kit', 'TrafficCone', 2.48, -24.2, { y: 0.025, rotY: 0.3, colliderRadius: 0.22, shadowSize: 0.52 });
  placePart('props_kit', 'TrafficCone', 2.48, -25.4, { y: 0.025, rotY: -0.2, colliderRadius: 0.22, shadowSize: 0.52 });
  placePart('props_kit', 'TrafficCone', -2.52, -67.5, { y: 0.025, rotY: 0.5, colliderRadius: 0.22, shadowSize: 0.52 });

  // Tied translucent municipal garbage bags tucked neatly beside utility poles for morning pickup
  placePart('props_kit', 'GarbageBag', -2.76, -34.0, { y: 0.028, scale: 0.95, shadowSize: 0.55 });
  placePart('props_kit', 'GarbageBag', -2.92, -34.4, { y: 0.028, scale: 0.84, rotY: 1.4, shadowSize: 0.50 });
  placePart('props_kit', 'GarbageBag', 2.75, -58.0, { y: 0.028, scale: 0.92, shadowSize: 0.55 });

  // Extra beer crates & gas cylinders by midground/far izakayas
  placePart('props_kit', 'BeerCrate', 2.86, -54.2, { y: 0.03, rotY: 0.05, shadowSize: 0.65 });
  placePart('props_kit', 'BeerCrate', 2.86, -54.2, { y: 0.33, rotY: -0.06 });
  placePart('props_kit', 'GasCylinder', 4.35, -38.4, { y: 0.01, rotY: 0.2, shadowSize: 0.55 });

  scene.add(group);
  return group;
}
