import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createSidewalkConcreteMaterial,
  createTactileTileMaterial
} from './SidewalkMaterial.js';
import { SIDE_ALLEYS } from '../environment/Street.js';
import {
  ROAD_MANHOLES,
  ROAD_VALVE_COVERS,
  DRAIN_GRATES,
  sampleRoadElevation
} from './RoadDamageSystem.js';

/**
 * Helper: Merges a multi-mesh Blender GLB template part into 1-2 single geometries (one per material)
 * BEFORE GPU-instancing across placements — cuts 42 sidewalk/trench/tactile-dome InstancedMeshes down to 6!
 */
function addInstancedPart(parent, templateRoot, placements, primaryMat, slotMat = null) {
  if (!templateRoot || placements.length === 0) return;

  templateRoot.position.set(0, 0, 0);
  templateRoot.rotation.set(0, 0, 0);
  templateRoot.scale.set(1, 1, 1);
  templateRoot.updateMatrixWorld(true);

  const invRoot = templateRoot.matrixWorld.clone().invert();
  const byMat = new Map();

  templateRoot.traverse((ch) => {
    if (!ch.isMesh || !ch.geometry) return;
    const relMat = invRoot.clone().multiply(ch.matrixWorld);
    const mn = ch.material ? (ch.material.name || '') : '';
    const mat = (slotMat && mn.includes('SW_SlotDark')) ? slotMat : primaryMat;

    const g = ch.geometry.index ? ch.geometry.toNonIndexed() : ch.geometry.clone();
    g.applyMatrix4(relMat);
    if (!g.attributes.normal) g.computeVertexNormals();
    const vCount = g.attributes.position.count;
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
    }
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    }

    let list = byMat.get(mat);
    if (!list) {
      list = [];
      byMat.set(mat, list);
    }
    list.push(g);
  });

  const dummy = new THREE.Object3D();
  const placementMats = placements.map((p) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0);
    dummy.scale.set(p.sx || 1, p.sy || 1, p.sz || 1);
    dummy.updateMatrix();
    return dummy.matrix.clone();
  });

  for (const [mat, geos] of byMat.entries()) {
    const mergedGeo = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (geos.length > 1) geos.forEach((g) => g.dispose());
    if (!mergedGeo) continue;

    const inst = new THREE.InstancedMesh(mergedGeo, mat, placementMats.length);
    inst.receiveShadow = true;
    inst.castShadow = false;
    inst.frustumCulled = false;
    for (let i = 0; i < placementMats.length; i++) {
      inst.setMatrixAt(i, placementMats[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    parent.add(inst);
  }
}

/**
 * DrainageSystem — Ultra-Realistic Japanese Concrete Sidewalks, Beveled Curbstones,
 * Precast U-Trench Cover Lids (側溝蓋) with Recessed Hand-Slots, Open Cast-Iron Drainage Grates,
 * Weathered Yellow Tactile Paving Blocks (点字ブロック), Tokyo Municipal Manholes & Valve Covers.
 */
export function buildDrainageSystem(worldScene, assetManager, lighting, wetnessUniforms) {
  const scene = worldScene.scene;
  const group = new THREE.Group();
  group.name = 'DrainageAndSidewalks';

  // Multiscale TSL wet concrete materials (strictly <= 4 textures each!)
  const brushedPBR = assetManager.pbrSets.get('brushed_concrete_03|1x1');
  const wallPBR = assetManager.pbrSets.get('concrete_wall_006|1x1');

  const sidewalkMat = createSidewalkConcreteMaterial(brushedPBR, wallPBR, wetnessUniforms, {
    variant: 'slab',
    tint: 0x8d8a83,
    slabLength: 1.58,
    puddleStrength: 1.0
  });

  const curbMat = createSidewalkConcreteMaterial(brushedPBR, wallPBR, wetnessUniforms, {
    variant: 'curb',
    tint: 0x767571,
    slabLength: 0.60,
    puddleStrength: 0.45
  });

  const trenchLidMat = createSidewalkConcreteMaterial(brushedPBR, wallPBR, wetnessUniforms, {
    variant: 'trenchLid',
    tint: 0x6f706c,
    slabLength: 0.60,
    puddleStrength: 0.85
  });

  const tactileMat = createTactileTileMaterial(brushedPBR, wetnessUniforms);

  const jointDarkMat = new THREE.MeshStandardMaterial({
    color: 0x121315,
    roughness: 0.90,
    metalness: 0.0
  });

  // =========================================================================
  // 1. GPU-INSTANCED BEVELED SIDEWALK SLABS, CURBSTONES, U-TRENCH LIDS & TACTILE BLOCKS
  // =========================================================================
  const slabPlacements = [];
  const jointPlacements = [];
  const curbPlacements = [];
  const lidPlacements = [];
  const tactileDotPlacements = [];
  const tactileBarPlacements = [];

  for (const side of [-1, +1]) {
    const alleysOnSide = SIDE_ALLEYS.filter((a) => a.side === side);
    const gratesOnSide = DRAIN_GRATES.filter((g) => g.side === side);

    const isInsideAlley = (z, pad = 0.52) =>
      alleysOnSide.some((al) => Math.abs(z - al.zCenter) < al.width * pad);
    const nearGrate = (z, dist = 0.68) =>
      gratesOnSide.some((g) => Math.abs(z - g.z) < dist);

    // 1A. Hero & Midground Beveled Pedestrian Concrete Sidewalk Slabs (z = +14.0 down to -46.0)
    // Real 12mm beveled V-groove expansion joints, bituminous caulk strips, ±3.5mm age settling & 1.5% slope!
    let slabIdx = 0;
    for (let z = 14.0; z > -46.0; z -= 1.58) {
      slabIdx++;
      if (isInsideAlley(z, 0.50)) continue;

      const settle = Math.sin(slabIdx * 3.7 + side * 1.9) * 0.0036;
      const tiltZ = Math.cos(slabIdx * 5.1 + side) * 0.0032;
      const baseY = sampleRoadElevation(side * 2.52, z);

      slabPlacements.push({
        x: side * 3.09,
        y: baseY + 0.048 + settle,
        z,
        rx: tiltZ,
        rz: side * -0.015
      });

      jointPlacements.push({
        x: side * 3.09,
        y: baseY + 0.038 + settle,
        z: z - 0.79
      });
    }

    // 1B. Segmented 60cm Beveled Curbstones (縁石) & Precast U-Trench Cover Lids (側溝蓋) with Hand-Slots!
    let blockIdx = 0;
    for (let z = 14.0; z > -46.0; z -= 0.60) {
      blockIdx++;
      if (isInsideAlley(z, 0.48)) continue;

      const microSettle = Math.sin(blockIdx * 2.9 + side * 2.3) * 0.0022;
      const baseY = sampleRoadElevation(side * 2.52, z);

      curbPlacements.push({
        x: side * 2.58,
        y: baseY + 0.044 + microSettle,
        z,
        rz: side * -0.042
      });

      // Precast concrete U-trench cover lids cleanly interlock with OpenDrainGrates!
      if (!nearGrate(z, 0.72)) {
        const gutterY = sampleRoadElevation(side * 2.36, z);
        lidPlacements.push({
          x: side * 2.36,
          y: gutterY + 0.020 + microSettle * 0.7,
          z,
          rz: side * -0.012
        });
      }
    }

    // 1C. Authentic Weathered Yellow Japanese Tactile Paving Blocks (点字ブロック) at Side-Alley Mouths!
    for (const al of alleysOnSide) {
      if (al.zCenter < -48.0) continue;
      for (const edgeSign of [-1, +1]) {
        const edgeZ = al.zCenter + edgeSign * (al.width * 0.52 + 0.24);
        const baseY = sampleRoadElevation(side * 2.52, edgeZ);
        for (const txOff of [2.78, 3.08]) {
          tactileDotPlacements.push({
            x: side * txOff,
            y: baseY + 0.043,
            z: edgeZ,
            rz: side * -0.015
          });
        }
        tactileBarPlacements.push({
          x: side * 2.93,
          y: baseY + 0.043,
          z: edgeZ + edgeSign * 0.31,
          rz: side * -0.015
        });
      }
    }

    // 1D. Distant Sidewalk, Curb & Trench Segments (z = -46.0 down to -148.0) using identical TSL SidewalkMaterial!
    const farAlleys = alleysOnSide.filter((a) => a.zCenter < -46.0).sort((a, b) => b.zCenter - a.zCenter);
    let cursor = -46.0;
    const farSegs = [];
    for (const al of farAlleys) {
      const gA = al.zCenter + al.width * 0.50;
      const gB = al.zCenter - al.width * 0.50;
      if (cursor > gA) farSegs.push([cursor, gA]);
      cursor = Math.min(cursor, gB);
    }
    if (cursor > -148.0) farSegs.push([cursor, -148.0]);

    for (const [zA, zB] of farSegs) {
      const len = zA - zB;
      if (len < 0.5) continue;
      const zM = (zA + zB) * 0.5;

      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.078, len), sidewalkMat);
      slab.position.set(side * 3.09, -0.004, zM);
      slab.receiveShadow = true;
      group.add(slab);

      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.088, len), curbMat);
      curb.position.set(side * 2.58, -0.012, zM);
      curb.receiveShadow = true;
      group.add(curb);

      const trench = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.048, len), trenchLidMat);
      trench.position.set(side * 2.36, -0.032, zM);
      trench.receiveShadow = true;
      group.add(trench);
    }
  }

  // Stamp all instanced Blender beveled sidewalk, curb, trench-lid & tactile geometries in one clean GPU pass!
  addInstancedPart(group, assetManager.getModelPart('sidewalk_kit', 'SidewalkSlabBeveled'), slabPlacements, sidewalkMat);
  addInstancedPart(group, assetManager.getModelPart('sidewalk_kit', 'CurbstoneBeveled'), curbPlacements, curbMat);
  addInstancedPart(group, assetManager.getModelPart('sidewalk_kit', 'TrenchCoverLid'), lidPlacements, trenchLidMat, jointDarkMat);
  addInstancedPart(group, assetManager.getModelPart('sidewalk_kit', 'TactileTileDots'), tactileDotPlacements, tactileMat);
  addInstancedPart(group, assetManager.getModelPart('sidewalk_kit', 'TactileTileBars'), tactileBarPlacements, tactileMat);

  // Single instanced mesh for dark recessed expansion joint caulk strips
  if (jointPlacements.length > 0) {
    const jointInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.86, 0.016, 0.022), jointDarkMat, jointPlacements.length);
    jointInst.receiveShadow = true;
    jointInst.frustumCulled = false;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < jointPlacements.length; i++) {
      const p = jointPlacements[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.updateMatrix();
      jointInst.setMatrixAt(i, dummy.matrix);
    }
    jointInst.instanceMatrix.needsUpdate = true;
    group.add(jointInst);
  }

  // =========================================================================
  // 2. REAL OPEN-SLOTTED CAST-IRON DRAINAGE GRATES OVER 14cm DEEP U-TRENCHES
  // =========================================================================
  DRAIN_GRATES.forEach((dg, idx) => {
    const grate = assetManager.getModelPart('road_hardware', 'OpenDrainGrate');
    if (!grate) return;

    const gy = sampleRoadElevation(dg.x, dg.z);
    grate.position.set(dg.x, gy - 0.002, dg.z);
    grate.rotation.y = Math.PI / 2;
    group.add(grate);

    lighting.addContactShadow(dg.x, dg.z, 0.52, 1.18, 0.45);

    if (idx < 4 || idx === 8 || idx === 9) {
      worldScene.addAudioAnchor('drain', new THREE.Vector3(dg.x, gy, dg.z));
    }
  });

  // =========================================================================
  // 3. MUSEUM-GRADE EMBOSSED TOKYO MUNICIPAL CAST-IRON MANHOLE COVERS (東京都 下水)
  // =========================================================================
  const mhAlbedo = assetManager.getRoadTexture('manhole_tokyo_albedo.jpg', true);
  const mhNormal = assetManager.getRoadTexture('manhole_tokyo_normal.jpg', false);

  const mhCenterMat = new THREE.MeshPhysicalMaterial({
    map: mhAlbedo,
    normalMap: mhNormal,
    normalScale: new THREE.Vector2(1.6, 1.6),
    roughness: 0.42,
    metalness: 0.78,
    clearcoat: 0.35,
    clearcoatRoughness: 0.25
  });
  const mhRaisedMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b3d40,
    roughness: 0.24,
    metalness: 0.88,
    clearcoat: 0.40,
    clearcoatRoughness: 0.18
  });
  const mhOxideMat = new THREE.MeshStandardMaterial({
    color: 0x1e1815,
    roughness: 0.84,
    metalness: 0.38
  });

  ROAD_MANHOLES.forEach((spec, idx) => {
    const mh = assetManager.getModelPart('road_hardware', 'TokyoManhole');
    if (!mh) return;

    mh.traverse((ch) => {
      if (!ch.isMesh || !ch.material) return;
      const mn = ch.material.name || '';
      if (mn.includes('MH_CenterPlate')) ch.material = mhCenterMat;
      else if (mn.includes('MH_RaisedWornMetal')) ch.material = mhRaisedMat;
      else if (mn.includes('MH_RecessedOxide')) ch.material = mhOxideMat;
    });

    const gy = sampleRoadElevation(spec.x, spec.z);
    mh.position.set(spec.x, gy - 0.008, spec.z);
    mh.rotation.y = (idx * 1.15) % (Math.PI * 2);
    group.add(mh);

    lighting.addContactShadow(spec.x, spec.z, 0.86, 0.86, 0.52);
  });

  // =========================================================================
  // 4. RECTANGULAR JAPANESE UTILITY VALVE COVERS (止水栓)
  // =========================================================================
  const valveTex = assetManager.getRoadTexture('valve_cover.jpg', true);
  const valvePlateMat = new THREE.MeshPhysicalMaterial({
    map: valveTex,
    roughness: 0.44,
    metalness: 0.76,
    clearcoat: 0.28,
    clearcoatRoughness: 0.28
  });

  for (const vcSpec of ROAD_VALVE_COVERS) {
    const vc = assetManager.getModelPart('road_hardware', 'ValveCoverRect');
    if (!vc) continue;
    vc.traverse((ch) => {
      if (ch.isMesh && ch.material && ch.material.name.includes('Valve_Plate')) {
        ch.material = valvePlateMat;
      }
    });
    const gy = sampleRoadElevation(vcSpec.x, vcSpec.z);
    vc.position.set(vcSpec.x, gy - 0.006, vcSpec.z);
    vc.rotation.y = vcSpec.rotY;
    group.add(vc);
    lighting.addContactShadow(vcSpec.x, vcSpec.z, 0.56, 0.42, 0.42, vcSpec.rotY);
  }

  scene.add(group);
  return group;
}
