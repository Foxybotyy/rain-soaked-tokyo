import * as THREE from 'three/webgpu';
import {
  DRAIN_GRATES,
  ROAD_POTHOLES,
  ROAD_MANHOLES,
  sampleRoadElevation
} from './RoadDamageSystem.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * RoadDetailSystem — Curated, Sparse Instanced 3D Micro-Environmental Road Details
 * Grounded to exact millimeter `sampleRoadElevation(x, z)`:
 *  - 115 Curled 3D Wet Fallen Leaves (glossy clearcoat, clustered organically by drain grates & gutters!)
 *  - 180 Loose Angular Asphalt Aggregate Pebbles (8–20mm stones along pothole rims, manhole cracks & curbs!)
 *  - 14 Damp Japanese Convenience-Store Receipts / Paper Fragments clinging to wet pavement
 *  - 18 Tiny Discarded Cigarette Butts near vending machine, poles & izakaya gutters
 */
export function buildRoadDetailSystem(worldScene, assetManager) {
  const scene = worldScene.scene;
  const group = new THREE.Group();
  group.name = 'RoadMicroDetails';
  const rand = mulberry32(90210);

  function extractMeshGeometry(packKey, partName) {
    const part = assetManager.getModelPart(packKey, partName);
    if (!part) return null;
    let geom = null;
    part.traverse((ch) => {
      if (ch.isMesh && !geom) {
        geom = ch.geometry.clone();
      }
    });
    return geom;
  }

  const dummy = new THREE.Object3D();

  // =========================================================================
  // 1. CURLED 3D WET FALLEN LEAVES (Clustered realistically near drainage grates & curbs!)
  // =========================================================================
  const leafGeo = extractMeshGeometry('road_hardware', 'CurledLeaf');
  if (leafGeo) {
    const leafMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.16,
      metalness: 0.0,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
      side: THREE.DoubleSide
    });
    const leafCount = 115;
    const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
    const col = new THREE.Color();

    for (let i = 0; i < leafCount; i++) {
      let lx, lz;
      if (i < 55) {
        // 55 leaves caught organically along & right next to cast-iron drainage grates!
        const g = DRAIN_GRATES[i % DRAIN_GRATES.length];
        lx = g.x - g.side * (0.04 + rand() * 0.34);
        lz = g.z + (rand() - 0.5) * 1.45;
      } else {
        // Remaining 60 leaves scattered sparsely along damp gutters & building foundation seams
        const side = i % 2 === 0 ? -1 : 1;
        lx = side * (1.82 + rand() * 0.78);
        lz = 4.5 - rand() * 78.0;
      }
      const ly = sampleRoadElevation(lx, lz) + 0.002;
      dummy.position.set(lx, ly, lz);
      dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
      const sc = 0.72 + rand() * 0.78;
      dummy.scale.set(sc, sc * (0.8 + rand() * 0.4), sc);
      dummy.updateMatrix();
      leafInst.setMatrixAt(i, dummy.matrix);

      // Rich muted wet autumn Tokyo leaf hues (deep chestnut, dark olive, damp russet)
      col.setHSL(0.055 + rand() * 0.065, 0.34 + rand() * 0.18, 0.08 + rand() * 0.08);
      leafInst.setColorAt(i, col);
    }
    leafInst.instanceMatrix.needsUpdate = true;
    if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
    leafInst.receiveShadow = true;
    group.add(leafInst);
  }

  // =========================================================================
  // 2. LOOSE ANGULAR GRAVEL / CRUMBLED ASPHALT PEBBLES (Around potholes, manholes & curbs!)
  // =========================================================================
  const pebbleGeo = extractMeshGeometry('road_hardware', 'AsphaltPebble');
  if (pebbleGeo) {
    const pebbleMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.0,
      clearcoat: 0.45,
      clearcoatRoughness: 0.30
    });
    const pebbleCount = 180;
    const pebInst = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
    const pcol = new THREE.Color();

    for (let i = 0; i < pebbleCount; i++) {
      let px, pz;
      if (i < 80) {
        // Clustered naturally around foreground/midground pothole rims!
        const pot = ROAD_POTHOLES[i % Math.min(8, ROAD_POTHOLES.length)];
        const ang = rand() * Math.PI * 2;
        const dist = 0.75 + rand() * 0.55;
        px = pot.x + Math.cos(ang) * pot.rx * dist;
        pz = pot.z + Math.sin(ang) * pot.rz * dist;
      } else if (i < 120) {
        // Crumbled aggregate around sunken manhole rims!
        const mh = ROAD_MANHOLES[i % 3];
        const ang = rand() * Math.PI * 2;
        const dist = mh.radius + 0.04 + rand() * 0.28;
        px = mh.x + Math.cos(ang) * dist;
        pz = mh.z + Math.sin(ang) * dist;
      } else {
        // Sparse fine grit near gutters & foreground road edge (great at 30cm macro inspection!)
        const side = i % 2 === 0 ? -1 : 1;
        px = side * (1.75 + rand() * 0.72);
        pz = 3.5 - rand() * 36.0;
      }
      const py = sampleRoadElevation(px, pz) + 0.001;
      dummy.position.set(px, py, pz);
      dummy.rotation.set(rand() * 3, rand() * 6, rand() * 3);
      const sx = 0.55 + rand() * 1.15;
      const sy = 0.45 + rand() * 0.85;
      const sz = 0.55 + rand() * 1.10;
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      pebInst.setMatrixAt(i, dummy.matrix);

      // Realistic crushed mineral stone tones (dark basalt, slate grey, warm granite speck)
      const lum = 0.09 + rand() * 0.14;
      pcol.setRGB(lum * (0.95 + rand() * 0.1), lum, lum * (0.94 + rand() * 0.08));
      pebInst.setColorAt(i, pcol);
    }
    pebInst.instanceMatrix.needsUpdate = true;
    if (pebInst.instanceColor) pebInst.instanceColor.needsUpdate = true;
    group.add(pebInst);
  }

  // =========================================================================
  // 3. DAMP DISCARDED JAPANESE CONVENIENCE-STORE RECEIPTS / PAPER FRAGMENTS
  // =========================================================================
  const paperGeo = extractMeshGeometry('road_hardware', 'PaperScrap');
  const receiptTex = assetManager.getRoadTexture('decal_receipt.png', true);
  if (paperGeo) {
    const paperMat = new THREE.MeshPhysicalMaterial({
      map: receiptTex,
      color: 0xc2beb2,
      roughness: 0.28,
      metalness: 0.0,
      clearcoat: 0.55,
      clearcoatRoughness: 0.22,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide
    });
    const spots = [
      [-2.18, -3.2], [-2.28, -9.8], [2.15, -5.9], [2.22, -11.8],
      [-2.12, -16.1], [2.18, -19.5], [-1.95, -27.4], [2.10, -33.2],
      [-2.20, -6.5], [1.98, -2.4], [-2.24, -13.4], [2.26, -8.9]
    ];
    for (let i = 0; i < spots.length; i++) {
      const [rx, rz] = spots[i];
      const mesh = new THREE.Mesh(paperGeo, paperMat);
      mesh.position.set(rx, sampleRoadElevation(rx, rz) + 0.002, rz);
      mesh.rotation.y = rand() * Math.PI * 2;
      mesh.scale.setScalar(0.78 + rand() * 0.45);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }

  // =========================================================================
  // 4. SPARSE TINY CIGARETTE BUTTS NEAR VENDING MACHINES, POLES & IZAKAYA GUTTERS
  // =========================================================================
  const cigSpots = [
    [-2.30, -9.2], [-2.24, -9.6], [-2.35, -11.1], [-2.22, -14.5],
    [-2.28, -15.8], [2.28, -10.1], [2.22, -5.7], [2.32, -8.5],
    [-2.26, -2.6], [-2.18, -6.2], [2.25, -14.2], [-2.20, -21.4]
  ];
  for (const [cx, cz] of cigSpots) {
    const cig = assetManager.getModelPart('road_hardware', 'CigaretteButt');
    if (!cig) continue;
    cig.position.set(cx, sampleRoadElevation(cx, cz) + 0.001, cz);
    cig.rotation.y = rand() * Math.PI * 2;
    group.add(cig);
  }

  scene.add(group);
  return group;
}
