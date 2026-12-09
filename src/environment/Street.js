import * as THREE from 'three/webgpu';
import { sampleRoadElevation } from '../materials/PuddleMaterial.js';
import { createWeatheredMaterial } from '../materials/WeatheredConcrete.js';

export const SIDE_ALLEYS = [
  { side: -1, zCenter: -18.75, width: 2.5, depth: 24 },
  { side: +1, zCenter: -39.25, width: 2.4, depth: 22 },
  { side: -1, zCenter: -57.25, width: 2.6, depth: 24 },
  { side: +1, zCenter: -83.25, width: 2.5, depth: 22 },
  { side: -1, zCenter: -96.25, width: 2.4, depth: 22 }
];

export function buildStreet(worldScene, assetManager, wetAsphaltMaterial, wetnessUniforms) {
  const scene = worldScene.scene;
  const streetGroup = new THREE.Group();
  streetGroup.name = 'StreetGeometry';

  // 1. Main 188m wet asphalt carriageway (x: -3.7 to +3.7, z: +22 to -166)
  // High-resolution grid with physical camber, gutter troughs, and shallow puddle depressions
  const roadW = 7.4;
  const roadL = 188;
  const segX = 48;
  const segZ = 280;
  const roadGeo = new THREE.PlaneGeometry(roadW, roadL, segX, segZ);
  roadGeo.rotateX(-Math.PI / 2);

  const pos = roadGeo.attributes.position;
  const zOffset = -72.0; // spans z from +22 to -166
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i);
    const wz = pos.getZ(i) + zOffset;
    const wy = sampleRoadElevation(wx, wz);
    pos.setY(i, wy);
  }
  roadGeo.computeVertexNormals();

  const roadMesh = new THREE.Mesh(roadGeo, wetAsphaltMaterial);
  roadMesh.position.set(0, 0, zOffset);
  roadMesh.receiveShadow = true;
  roadMesh.name = 'MainWetAsphaltRoad';
  streetGroup.add(roadMesh);

  // 2. Sidewalk / concrete drainage slab strips along building edges (flush/slightly raised Japanese backstreet curb)
  const concretePBR = assetManager.pbrSets.get('brushed_concrete_03|1x1');
  const sidewalkMat = createWeatheredMaterial(concretePBR, wetnessUniforms, {
    tint: 0x868480,
    uvScale: [0.65, 0.65],
    roughnessBase: 0.78,
    groundMoisture: 0.55,
    rainStreaks: 0.15,
    wetGloss: 0.52,
    useWorldTriplanar: true
  });

  const curbMat = createWeatheredMaterial(assetManager.pbrSets.get('concrete_wall_006|1x1'), wetnessUniforms, {
    tint: 0x6c6b68,
    uvScale: [0.8, 0.8],
    roughnessBase: 0.84,
    groundMoisture: 0.65,
    wetGloss: 0.45,
    useWorldTriplanar: true
  });

  // Build segmented pedestrian curb strips skipping side-alley openings
  for (const side of [-1, 1]) {
    const alleysOnSide = SIDE_ALLEYS.filter((a) => a.side === side).sort((a, b) => b.zCenter - a.zCenter);
    let cursorZ = 20.0;
    const endZ = -148.0;
    const segments = [];

    for (const al of alleysOnSide) {
      const gapStart = al.zCenter + al.width * 0.52;
      const gapEnd = al.zCenter - al.width * 0.52;
      if (cursorZ > gapStart) segments.push([cursorZ, gapStart]);
      cursorZ = Math.min(cursorZ, gapEnd);
    }
    if (cursorZ > endZ) segments.push([cursorZ, endZ]);

    for (const [zA, zB] of segments) {
      const len = zA - zB;
      if (len < 0.4) continue;
      const zMid = (zA + zB) * 0.5;

      // Subtle concrete walkway pad tucked against building foundations (|x| = 2.60 .. 3.55)
      const slabGeo = new THREE.BoxGeometry(0.95, 0.055, len);
      const slab = new THREE.Mesh(slabGeo, sidewalkMat);
      slab.position.set(side * 3.07, 0.008, zMid);
      slab.receiveShadow = true;
      streetGroup.add(slab);

      // Concrete drainage gutter border block along |x| = 2.52
      const curbGeo = new THREE.BoxGeometry(0.16, 0.042, len);
      const curb = new THREE.Mesh(curbGeo, curbMat);
      curb.position.set(side * 2.52, -0.002, zMid);
      curb.receiveShadow = true;
      streetGroup.add(curb);
    }
  }

  // 3. Walkable Side Alley Asphalt Extensions (sharing the same wet asphalt shader & planar reflector!)
  for (const al of SIDE_ALLEYS) {
    const alleyGeo = new THREE.PlaneGeometry(al.depth, al.width + 1.4, 24, 10);
    alleyGeo.rotateX(-Math.PI / 2);
    const apos = alleyGeo.attributes.position;
    for (let i = 0; i < apos.count; i++) {
      const lx = apos.getX(i);
      const lz = apos.getZ(i);
      // Slight central drainage trough running down the middle of each yokocho alley
      const trough = -Math.exp(-Math.pow(lz / 0.45, 2)) * 0.015;
      apos.setY(i, trough + Math.sin(lx * 0.6) * 0.006);
    }
    alleyGeo.computeVertexNormals();
    const alleyMesh = new THREE.Mesh(alleyGeo, wetAsphaltMaterial);
    alleyMesh.position.set(al.side * (3.3 + al.depth * 0.5), 0.002, al.zCenter);
    alleyMesh.receiveShadow = true;
    streetGroup.add(alleyMesh);
  }

  // 4. Distant Cross-Street T-Intersection (z = -148 to -164, x = -36 to +36)
  const crossGeo = new THREE.PlaneGeometry(72, 16, 36, 16);
  crossGeo.rotateX(-Math.PI / 2);
  const crossMesh = new THREE.Mesh(crossGeo, wetAsphaltMaterial);
  crossMesh.position.set(0, -0.004, -156);
  crossMesh.receiveShadow = true;
  streetGroup.add(crossMesh);

  // White crosswalk zebra bars across the distant intersection for photographic horizon authenticity
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xb8b6b0,
    roughness: 0.42,
    metalness: 0.0
  });
  for (let i = -2; i <= 2; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.008, 2.2), stripeMat);
    bar.position.set(i * 0.92, 0.004, -148.6);
    bar.receiveShadow = true;
    streetGroup.add(bar);
  }

  // World walking boundary colliders at back & far cross-street
  worldScene.addCollider(-10, 10, 14.5, 18.0);     // Behind starting camera
  worldScene.addCollider(-40, 40, -163.0, -160.0); // Far side of T-intersection

  scene.add(streetGroup);
  return streetGroup;
}
