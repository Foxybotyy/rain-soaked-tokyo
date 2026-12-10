import * as THREE from 'three/webgpu';
import { sampleRoadElevation } from './RoadDamageSystem.js';
import { SIDE_ALLEYS } from '../environment/Street.js';

/**
 * RoadGeometry — Chunked Multi-Density Subdivided Wet Asphalt Road Meshes
 * - Hero Foreground Chunk (z = +20 to -32, 52m): ULTRA-DENSE 96 x 260 subdivisions (~6cm x 20cm grid!)
 *   so 1.8% camber, sunken wheel ruts, shallow potholes, repair patch steps, manhole rings & gutter troughs
 *   are REAL 3D PHYSICAL GEOMETRY even at 30cm ground-level macro inspection!
 * - Midground Chunk (z = -32 to -96, 64m): 56 x 140 subdivisions
 * - Far Chunk (z = -96 to -166, 70m): 32 x 80 subdivisions
 * - Plus 5 walkable side-alley asphalt branches & distant cross-street T-intersection!
 */
export function buildRoadGeometry(worldScene, asphaltMaterial) {
  const group = new THREE.Group();
  group.name = 'SubdividedRoadChunks';
  const roadMeshes = [];

  function buildChunk(name, zStart, zEnd, segX, segZ, width = 5.45) {
    const len = zStart - zEnd;
    const zMid = (zStart + zEnd) * 0.5;
    const geo = new THREE.PlaneGeometry(width, len, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i) + zMid;
      pos.setY(i, sampleRoadElevation(wx, wz));
    }
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, asphaltMaterial);
    mesh.position.set(0, 0, zMid);
    mesh.receiveShadow = true;
    mesh.name = name;
    group.add(mesh);
    roadMeshes.push(mesh);
    return mesh;
  }

  // Spatial road chunks (seamless edges where chunk Z boundaries meet exactly — optimized vertex budget!)
  buildChunk('RoadChunk_Hero', +22.0, -32.0, 64, 176, 5.20);
  buildChunk('RoadChunk_Mid', -32.0, -96.0, 40, 100, 5.20);
  buildChunk('RoadChunk_Far', -96.0, -166.0, 24, 64, 5.20);

  // Walkable Side-Alley Asphalt Branches (with central recessed runoff trough!)
  for (const al of SIDE_ALLEYS) {
    const alleyGeo = new THREE.PlaneGeometry(al.depth + 1.4, al.width + 1.0, 32, 16);
    alleyGeo.rotateX(-Math.PI / 2);
    const apos = alleyGeo.attributes.position;
    const baseX = al.side * (2.5 + (al.depth + 1.4) * 0.5);
    for (let i = 0; i < apos.count; i++) {
      const lx = apos.getX(i);
      const lz = apos.getZ(i);
      const wx = lx + baseX;
      const wz = lz + al.zCenter;
      const trough = -Math.exp(-Math.pow(lz / 0.42, 2.0)) * 0.018;
      // Blend edge cleanly into main street gutter elevation at mouth
      const mouthBlend = Math.min(1.0, Math.max(0.0, (Math.abs(wx) - 2.35) / 1.4));
      const mainY = sampleRoadElevation(Math.sign(wx) * 2.35, wz);
      const alleyY = trough + Math.sin(lx * 0.7) * 0.006 - 0.008;
      apos.setY(i, mainY * (1.0 - mouthBlend) + alleyY * mouthBlend);
    }
    alleyGeo.computeVertexNormals();
    const alleyMesh = new THREE.Mesh(alleyGeo, asphaltMaterial);
    alleyMesh.position.set(baseX, 0, al.zCenter);
    alleyMesh.receiveShadow = true;
    group.add(alleyMesh);
    roadMeshes.push(alleyMesh);
  }

  // Distant Cross-Street T-Intersection (z = -148 to -165, x = -36 to +36)
  const crossGeo = new THREE.PlaneGeometry(72, 17, 48, 18);
  crossGeo.rotateX(-Math.PI / 2);
  const cpos = crossGeo.attributes.position;
  for (let i = 0; i < cpos.count; i++) {
    const lx = cpos.getX(i);
    const lz = cpos.getZ(i);
    // Slight crown along the cross-street's center (z = -156)
    const crossCamber = Math.max(0, 1.0 - Math.pow(Math.abs(lz) / 7.5, 1.7)) * 0.025;
    cpos.setY(i, crossCamber - 0.015 + Math.sin(lx * 0.25) * 0.005);
  }
  crossGeo.computeVertexNormals();
  const crossMesh = new THREE.Mesh(crossGeo, asphaltMaterial);
  crossMesh.position.set(0, 0, -156.5);
  crossMesh.receiveShadow = true;
  group.add(crossMesh);
  roadMeshes.push(crossMesh);

  // World navigation boundary colliders at back, far cross-street & T-intersection ends (zero void exits!)
  worldScene.addCollider(-10, 10, 14.5, 18.0);
  worldScene.addCollider(-40, 40, -163.0, -160.0);
  worldScene.addCollider(-38, -32, -166.0, -145.0);
  worldScene.addCollider(32, 38, -166.0, -145.0);

  worldScene.scene.add(group);
  return { group, roadMeshes };
}
