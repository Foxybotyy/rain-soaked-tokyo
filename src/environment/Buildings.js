import * as THREE from 'three/webgpu';
import { createWeatheredMaterial } from '../materials/WeatheredConcrete.js';
import { SIDE_ALLEYS } from './Street.js';

// Deterministic seeded PRNG for natural architectural asymmetry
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

export function buildBuildings(worldScene, assetManager, wetnessUniforms) {
  const scene = worldScene.scene;
  const group = new THREE.Group();
  group.name = 'JapaneseBuildings';
  const rand = mulberry32(20261209);

  // Curated weathered architectural materials built from CC0 photogrammetry PBR maps
  const wallMaterials = {
    creamPlaster: createWeatheredMaterial(assetManager.pbrSets.get('plastered_wall_02|1x1'), wetnessUniforms, {
      tint: 0xd0c9bc, uvScale: [0.22, 0.22], roughnessBase: 0.90, groundMoisture: 0.52, rainStreaks: 0.36, normalScale: 0.65, useWorldTriplanar: true
    }),
    warmPlaster: createWeatheredMaterial(assetManager.pbrSets.get('plastered_wall_02|1x1'), wetnessUniforms, {
      tint: 0xbcb1a0, uvScale: [0.22, 0.22], roughnessBase: 0.90, groundMoisture: 0.56, rainStreaks: 0.40, normalScale: 0.70, useWorldTriplanar: true
    }),
    rawConcrete: createWeatheredMaterial(assetManager.pbrSets.get('concrete_wall_006|1x1'), wetnessUniforms, {
      tint: 0x8e8c87, uvScale: [0.30, 0.30], roughnessBase: 0.88, groundMoisture: 0.62, rainStreaks: 0.48, useWorldTriplanar: true
    }),
    darkConcrete: createWeatheredMaterial(assetManager.pbrSets.get('concrete_wall_006|1x1'), wetnessUniforms, {
      tint: 0x626365, uvScale: [0.32, 0.32], roughnessBase: 0.84, groundMoisture: 0.65, rainStreaks: 0.40, useWorldTriplanar: true
    }),
    beigeTile: createWeatheredMaterial(assetManager.pbrSets.get('rectangular_facade_tiles|2x2'), wetnessUniforms, {
      tint: 0xa99e90, uvScale: [0.55, 0.55], roughnessBase: 0.62, groundMoisture: 0.45, rainStreaks: 0.35, wetGloss: 0.55, useWorldTriplanar: true
    }),
    greyTile: createWeatheredMaterial(assetManager.pbrSets.get('rectangular_facade_tiles_02|2x2'), wetnessUniforms, {
      tint: 0x888b8f, uvScale: [0.55, 0.55], roughnessBase: 0.60, groundMoisture: 0.48, rainStreaks: 0.35, wetGloss: 0.55, useWorldTriplanar: true
    }),
    brick: createWeatheredMaterial(assetManager.pbrSets.get('brown_brick_02|2x2'), wetnessUniforms, {
      tint: 0x8a6d5c, uvScale: [0.48, 0.48], roughnessBase: 0.84, groundMoisture: 0.55, rainStreaks: 0.38, useWorldTriplanar: true
    })
  };

  const matKeys = ['creamPlaster', 'beigeTile', 'rawConcrete', 'warmPlaster', 'greyTile', 'darkConcrete', 'brick'];
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.46, metalness: 0.72 });
  const rustMetalMat = new THREE.MeshStandardMaterial({ color: 0x2c2420, roughness: 0.62, metalness: 0.62 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x3b3d3e, roughness: 0.48, metalness: 0.42 });
  const alumFrameMat = new THREE.MeshStandardMaterial({ color: 0x45484c, roughness: 0.34, metalness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x222326, roughness: 0.85, metalness: 0.15 });

  // Window pane materials (dark unlit, soft warm interior, cool lit interior)
  const winDarkMat = new THREE.MeshPhysicalMaterial({
    map: assetManager.getSignage('window_dark.jpg'),
    color: 0x4a5566,
    roughness: 0.12,
    metalness: 0.15,
    reflectivity: 0.9,
    envMapIntensity: 0.9
  });
  const winWarmMat = new THREE.MeshStandardMaterial({
    map: assetManager.getSignage('window_warm.jpg'),
    emissiveMap: assetManager.getSignage('window_warm.jpg'),
    emissive: new THREE.Color(0xffb462),
    emissiveIntensity: 0.75,
    roughness: 0.18
  });
  const winLitMat = new THREE.MeshStandardMaterial({
    map: assetManager.getSignage('window_lit.jpg'),
    emissiveMap: assetManager.getSignage('window_lit.jpg'),
    emissive: new THREE.Color(0xdbe8f8),
    emissiveIntensity: 0.62,
    roughness: 0.18
  });

  /**
   * Builds a recessed 3D Japanese aluminum sliding window with sill, frame depth, glass, and optional railing grille!
   */
  function addRecessedWindow(parent, localX, localY, localZ, w, h, side, { litMode = 'dark', hasGrille = false, hasBalcony = false } = {}) {
    const inward = -side; // points toward street
    const wg = new THREE.Group();
    wg.position.set(localX, localY, localZ);
    if (side === 1) wg.rotation.y = Math.PI; // default builds facing +X

    // Recessed window backing box (outer frame surrounding recessed glass)
    const frameDepth = 0.18;
    const border = 0.065;
    // Top, bottom sill (slightly projecting!), left, right jambs
    const sill = new THREE.Mesh(new THREE.BoxGeometry(frameDepth + 0.08, 0.07, w + 0.14), wallMaterials.darkConcrete);
    sill.position.set(0.03, -h * 0.5 - 0.03, 0);
    sill.castShadow = true;
    wg.add(sill);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(frameDepth + 0.03, 0.08, w + 0.10), alumFrameMat);
    lintel.position.set(0.01, h * 0.5 + 0.03, 0);
    wg.add(lintel);

    for (const sz of [-w * 0.5, w * 0.5]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(frameDepth, h, border), alumFrameMat);
      jamb.position.set(0, 0, sz);
      wg.add(jamb);
    }
    // Center aluminum sliding track mullion
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.045), alumFrameMat);
    midBar.position.set(-0.02, 0, 0);
    wg.add(midBar);

    // Recessed glass pane
    const paneMat = litMode === 'warm' ? winWarmMat : (litMode === 'lit' ? winLitMat : winDarkMat);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, h - 0.06), paneMat);
    pane.rotation.y = Math.PI / 2;
    pane.position.set(-0.045, 0, 0);
    wg.add(pane);

    // Classic Tokyo low black iron window safety grille (tucked realistically close to window sill!)
    if (hasGrille) {
      const railH = h * 0.40;
      const railY = -h * 0.5 + railH * 0.5 + 0.03;
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, w + 0.02), darkMetalMat);
      topRail.position.set(0.055, railY + railH * 0.5, 0);
      wg.add(topRail);
      const botRail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, w + 0.02), darkMetalMat);
      botRail.position.set(0.055, railY - railH * 0.5, 0);
      wg.add(botRail);
      const numBars = Math.max(6, Math.round(w / 0.13));
      for (let b = 0; b <= numBars; b++) {
        const bz = -w * 0.48 + (b / numBars) * (w * 0.96);
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, railH, 6), darkMetalMat);
        bar.position.set(0.055, railY, bz);
        wg.add(bar);
      }
      for (const sz of [-w * 0.48, w * 0.48]) {
        const br = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.02), darkMetalMat);
        br.position.set(0.025, railY + railH * 0.42, sz);
        wg.add(br);
      }
    }

    // Small Japanese residential cantilevered metal balcony with laundry pole!
    if (hasBalcony) {
      const bDepth = 0.58;
      const bW = w + 0.45;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(bDepth, 0.09, bW), wallMaterials.rawConcrete);
      slab.position.set(bDepth * 0.5, -h * 0.5 - 0.14, 0);
      slab.castShadow = true;
      wg.add(slab);
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, bW), rustMetalMat);
      railTop.position.set(bDepth - 0.02, -h * 0.5 + 0.82, 0);
      wg.add(railTop);
      for (let b = 0; b <= 8; b++) {
        const bz = -bW * 0.48 + (b / 8) * bW * 0.96;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.96, 6), rustMetalMat);
        post.position.set(bDepth - 0.02, -h * 0.5 + 0.34, bz);
        wg.add(post);
      }
      // Laundry pole (monohoshizao) resting across balcony brackets!
      const lPole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, bW + 0.35, 8), alumFrameMat);
      lPole.rotation.x = Math.PI / 2;
      lPole.position.set(bDepth - 0.14, -h * 0.5 + 0.96, 0);
      wg.add(lPole);
    }

    parent.add(wg);
  }

  /**
   * Builds one complete 3D multi-story Japanese building volume with:
   * - Real 3D side/back walls & roof parapet (never flat cards!)
   * - Recessed upper windows, security grilles, balconies, rain gutters/pipes, A/C units
   * - Exact ground-floor collider & rain-shelter registration
   */
  function createBuilding({ side, zStart, zEnd, height, depth = 9.5, setback = 0, matKey = 'creamPlaster', skipGroundFloor = false, isHeroLeft = false, floors = null }) {
    const len = Math.abs(zStart - zEnd);
    const zMid = (zStart + zEnd) * 0.5;
    const facadeX = side * (3.38 + setback);
    const bodyCenterX = facadeX + side * (depth * 0.5);
    const wallMat = wallMaterials[matKey] || wallMaterials.creamPlaster;

    const bGroup = new THREE.Group();

    // Main 3D structural volume
    if (skipGroundFloor) {
      // Leave open cavity on ground floor (y = 0..3.05) for real 3D Hero Ramen Shop interior!
      const upperH = height - 3.05;
      const upperBody = new THREE.Mesh(new THREE.BoxGeometry(depth, upperH, len), wallMat);
      upperBody.position.set(bodyCenterX, 3.05 + upperH * 0.5, zMid);
      upperBody.castShadow = true;
      upperBody.receiveShadow = true;
      bGroup.add(upperBody);

      // Structural rear wall behind the ramen interior (so building is completely closed in 3D!)
      const rearFill = new THREE.Mesh(new THREE.BoxGeometry(depth - 4.4, 3.08, len), wallMat);
      rearFill.position.set(facadeX + side * (4.4 + (depth - 4.4) * 0.5), 1.54, zMid);
      bGroup.add(rearFill);
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(depth, height, len), wallMat);
      body.position.set(bodyCenterX, height * 0.5, zMid);
      body.castShadow = true;
      body.receiveShadow = true;
      bGroup.add(body);
    }

    // Concrete foundation plinth along sidewalk edge
    if (!skipGroundFloor) {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, len), wallMaterials.darkConcrete);
      plinth.position.set(facadeX - side * 0.04, 0.17, zMid);
      bGroup.add(plinth);
    }

    // Roof coping parapet trim + rooftop utility box / antenna
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(depth + 0.16, 0.28, len + 0.12), roofMat);
    parapet.position.set(bodyCenterX, height + 0.14, zMid);
    parapet.castShadow = true;
    bGroup.add(parapet);

    // Subtle horizontal floor-slab concrete molding ledges between stories (classic Japanese zakkyo-biru detail!)
    const floorCount = floors || Math.max(2, Math.round(height / 3.1));
    for (let fl = 1; fl < floorCount; fl++) {
      const fy = fl * 3.05;
      if (fy > height - 0.6) break;
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, len + 0.04), wallMaterials.darkConcrete);
      ledge.position.set(facadeX - side * 0.05, fy, zMid);
      bGroup.add(ledge);
    }

    // Upper-floor recessed 3D windows!
    if (isHeroLeft) {
      // Exact hero 2nd-floor layout above the closed shutter, ramen shop, and vending machines (matches reference photo!)
      // 1) Window above foreground closed shutter (z = 1.4)
      addRecessedWindow(bGroup, facadeX, 5.15, 1.35, 1.85, 1.48, side, { litMode: 'dark', hasGrille: true });
      // 2) Large sliding window with grille directly above the "暁" ramen shop sign (z = -3.85)
      addRecessedWindow(bGroup, facadeX, 5.25, -3.75, 1.85, 1.45, side, { litMode: 'dark', hasGrille: true });
      // 3) Small bathroom/corridor frosted square window next to it (exact detail from reference!)
      addRecessedWindow(bGroup, facadeX, 5.45, -5.65, 0.56, 0.68, side, { litMode: 'dark', hasGrille: false });
      // 4) Second large sliding window with grille directly above the vending machines (z = -8.45)
      addRecessedWindow(bGroup, facadeX, 5.18, -8.35, 1.95, 1.48, side, { litMode: 'dark', hasGrille: true });
      // Subtle 3rd floor recessed attic windows on upper setback
      addRecessedWindow(bGroup, facadeX, 8.15, -4.4, 1.55, 1.15, side, { litMode: 'warm', hasGrille: false });
    } else {
      for (let fl = 1; fl < floorCount; fl++) {
        const wy = fl * 3.05 + 1.55;
        if (wy + 0.85 > height) break;
        const winCount = Math.max(1, Math.floor((len - 1.1) / 2.35));
        const spacing = (len - 1.0) / winCount;
        for (let wIdx = 0; wIdx < winCount; wIdx++) {
          const wz = Math.max(zStart, zEnd) - 0.5 - spacing * (wIdx + 0.5);
          const r = rand();
          const litMode = r < 0.16 ? 'warm' : (r < 0.28 ? 'lit' : 'dark');
          const hasBalcony = fl >= 2 && r > 0.68 && Math.abs(zMid) < 95;
          const hasGrille = !hasBalcony && r > 0.35 && Math.abs(zMid) < 85;
          addRecessedWindow(bGroup, facadeX, wy, wz, Math.min(1.65, spacing * 0.66), 1.32, side, {
            litMode, hasGrille, hasBalcony
          });
        }
      }
    }

    // Vertical exterior rainwater downspouts (PVC drainage pipes running down building corners!)
    const pipeX = facadeX - side * 0.08;
    const pipeZ = Math.min(zStart, zEnd) + 0.28;
    const downspout = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, height, 8), pipeMat);
    downspout.position.set(pipeX, height * 0.5, pipeZ);
    bGroup.add(downspout);
    // Pipe mounting bracket rings every 2.2m
    for (let py = 1.2; py < height; py += 2.2) {
      const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.04, 8), darkMetalMat);
      clamp.position.set(pipeX, py, pipeZ);
      bGroup.add(clamp);
    }

    // Wall-mounted electrical meter box near base + horizontal wall conduit wire runs
    const meter = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.26), pipeMat);
    meter.position.set(facadeX - side * 0.07, 1.85, Math.max(zStart, zEnd) - 0.35);
    bGroup.add(meter);

    // Wall-mounted Japanese Blender outdoor A/C condenser units on facades & side-alley return walls!
    if (Math.abs(zMid) < 88 && rand() > 0.32) {
      const ac = assetManager.getModelPart('ac_unit');
      if (ac) {
        const acFloorY = 3.25 + Math.floor(rand() * Math.max(1, floorCount - 1)) * 3.05;
        if (acFloorY < height - 0.8) {
          ac.position.set(facadeX - side * 0.22, acFloorY, zMid + (rand() - 0.5) * (len * 0.4));
          ac.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
          bGroup.add(ac);
        }
      }
    }

    // Rooftop silhouette details (ventilation stacks, steel tank, TV antenna mast)
    if (rand() > 0.38) {
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.95, 1.8), wallMaterials.darkConcrete);
      hvac.position.set(facadeX + side * 2.2, height + 0.55, zMid + (rand() - 0.5) * 1.5);
      bGroup.add(hvac);
    }
    if (rand() > 0.55) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 2.2, 6), darkMetalMat);
      mast.position.set(facadeX + side * 1.4, height + 1.1, zMid - len * 0.2);
      bGroup.add(mast);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1.1), darkMetalMat);
      cross.position.set(facadeX + side * 1.4, height + 1.9, zMid - len * 0.2);
      bGroup.add(cross);
    }

    // Register exact 3D footprint collider & rain shelter
    const minX = Math.min(facadeX, facadeX + side * depth);
    const maxX = Math.max(facadeX, facadeX + side * depth);
    const minZ = Math.min(zStart, zEnd);
    const maxZ = Math.max(zStart, zEnd);
    if (!skipGroundFloor) {
      worldScene.addCollider(minX, maxX, minZ, maxZ);
    }
    worldScene.addShelter(minX, maxX, minZ, maxZ, height);

    group.add(bGroup);
    return bGroup;
  }

  // =========================================================================
  // 1. HERO FOREGROUND LEFT BLOCKS (Exact match to reference photograph!)
  // =========================================================================
  // Closed Foreground Shutter Building (z = +16 to -2.2)
  createBuilding({ side: -1, zStart: 16.0, zEnd: -2.2, height: 8.6, setback: 0.0, matKey: 'creamPlaster', floors: 3 });
  // Hero Ramen Shop ("暁") Building with OPEN 3D interior cavity on ground floor (z = -2.2 to -6.6)
  createBuilding({ side: -1, zStart: -2.2, zEnd: -6.6, height: 8.6, setback: 0.0, matKey: 'creamPlaster', skipGroundFloor: true, isHeroLeft: true, floors: 3 });
  // Narrow Shutter + Dual Vending Machine Building continuing plaster aesthetic (z = -6.6 to -11.3)
  createBuilding({ side: -1, zStart: -6.6, zEnd: -11.3, height: 9.2, setback: 0.02, matKey: 'warmPlaster', floors: 3 });
  // Midground Yakitori Izakaya ("とり八") Building (z = -11.3 to -17.45 — right up to Alley #1!)
  createBuilding({ side: -1, zStart: -11.3, zEnd: -17.45, height: 11.4, setback: 0.05, matKey: 'beigeTile', floors: 4 });

  // =========================================================================
  // 2. PROCEDURALLY CURATED REMAINING LEFT & RIGHT STREET BLOCKS (skipping walkable side alleys!)
  // =========================================================================
  function populateCorridorSide(side, startZ, endZ, heroStopZ) {
    const alleys = SIDE_ALLEYS.filter((a) => a.side === side).sort((a, b) => b.zCenter - a.zCenter);
    let z = startZ;
    let bIdx = 0;

    while (z > endZ + 1.5) {
      // Check if an alley lies right ahead
      const nextAlley = alleys.find((al) => z >= al.zCenter + al.width * 0.5 && (z - 8.2) < al.zCenter + al.width * 0.5);
      let lotLen = 5.6 + rand() * 3.4;
      let nextZ = z - lotLen;

      if (nextAlley) {
        const alleyNorth = nextAlley.zCenter + nextAlley.width * 0.5;
        if (z - alleyNorth > 2.8) {
          nextZ = alleyNorth;
        } else {
          // Jump cleanly across the walkable side alley!
          z = nextAlley.zCenter - nextAlley.width * 0.5;
          continue;
        }
      }
      if (nextZ < endZ) nextZ = endZ;

      const h = 7.4 + rand() * 7.6; // Authentic 2-to-5 story variation (7.4m to 15.0m!)
      const setback = (rand() - 0.45) * 0.28;
      const matKey = matKeys[(bIdx + (side === 1 ? 2 : 0)) % matKeys.length];

      createBuilding({
        side,
        zStart: z,
        zEnd: nextZ,
        height: h,
        depth: 9.0 + rand() * 4.0,
        setback,
        matKey
      });

      bIdx++;
      z = nextZ - 0.12; // Tiny 12cm earthquake seismic gap between Japanese buildings! (Ultra authentic Tokyo detail!)
      if (nextAlley && Math.abs(nextZ - (nextAlley.zCenter + nextAlley.width * 0.5)) < 0.2) {
        z = nextAlley.zCenter - nextAlley.width * 0.5;
      }
    }
  }

  // Populate remaining Left side from Alley #1 south edge (-20.0) down to cross-street (-148.0)
  populateCorridorSide(-1, -20.0, -148.0);
  // Populate entire Right side from behind camera (+16.0) down to cross-street (-148.0)
  populateCorridorSide(+1, 16.0, -148.0);

  // =========================================================================
  // 3. DEEP SIDE-ALLEY BACKGROUND BUILDINGS & RETURN WALLS (so alleys feel genuinely deep!)
  // =========================================================================
  for (const al of SIDE_ALLEYS) {
    // Deep building terminating the alley at x = ±24m
    const endX = al.side * 24.5;
    const endBldg = new THREE.Mesh(
      new THREE.BoxGeometry(6.0, 11.5, 9.0),
      wallMaterials.rawConcrete
    );
    endBldg.position.set(endX, 5.75, al.zCenter);
    group.add(endBldg);
    worldScene.addCollider(endX - 3.0, endX + 3.0, al.zCenter - 4.5, al.zCenter + 4.5);

    // Side buildings flanking deep inside the alley (x = ±12.5 to ±22)
    for (const zDir of [-1, 1]) {
      const wallZ = al.zCenter + zDir * (al.width * 0.5 + 3.0);
      const sideBlock = new THREE.Mesh(
        new THREE.BoxGeometry(11.0, 9.2 + rand() * 3.5, 6.0),
        wallMaterials[matKeys[Math.floor(rand() * matKeys.length)]]
      );
      sideBlock.position.set(al.side * 16.8, 4.8, wallZ);
      group.add(sideBlock);
      worldScene.addCollider(
        Math.min(al.side * 11.3, al.side * 22.3),
        Math.max(al.side * 11.3, al.side * 22.3),
        wallZ - 3.0,
        wallZ + 3.0
      );
    }
  }

  // =========================================================================
  // 4. DISTANT CROSS-STREET BACKGROUND SKYLINE (z = -164m — atmospheric horizon anchor!)
  // Matches the misty distant apartment block silhouette with faint warm/cool windows in reference!
  // =========================================================================
  const horizonSpecs = [
    { x: -18, z: -168, w: 15, h: 18, d: 10, mat: 'darkConcrete' },
    { x: -2.0, z: -166, w: 14, h: 21, d: 10, mat: 'rawConcrete' },
    { x: 13.5, z: -169, w: 15, h: 16, d: 10, mat: 'greyTile' },
    { x: 0.0, z: -188, w: 32, h: 30, d: 12, mat: 'darkConcrete' }
  ];

  for (const hs of horizonSpecs) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(hs.w, hs.h, hs.d), wallMaterials[hs.mat]);
    b.position.set(hs.x, hs.h * 0.5, hs.z);
    group.add(b);

    // Sparse faint illuminated windows facing down the street (visible through humid night haze!)
    for (let fl = 1; fl < Math.floor(hs.h / 3.2); fl++) {
      for (let col = -2; col <= 2; col++) {
        if (rand() > 0.34) continue;
        const wm = rand() > 0.45 ? winLitMat : winWarmMat;
        const wp = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.15), wm);
        wp.position.set(hs.x + col * 2.4, fl * 3.1 + 1.2, hs.z + hs.d * 0.5 + 0.06);
        group.add(wp);
      }
    }
  }

  // Distant iconic tiny white Japanese Kei-van silhouette parked at the far intersection + red postbox!
  const vanGroup = new THREE.Group();
  const vanBodyMat = new THREE.MeshStandardMaterial({ color: 0xccd0d4, roughness: 0.35, metalness: 0.25 });
  const vanCab = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.65, 1.48), vanBodyMat);
  vanCab.position.y = 1.05;
  vanGroup.add(vanCab);
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff2618, emissive: 0xff1e10, emissiveIntensity: 2.2 });
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 1.25), tailMat);
  tail.position.set(-1.66, 0.72, 0);
  vanGroup.add(tail);
  vanGroup.position.set(2.4, 0.02, -153.5);
  vanGroup.rotation.y = 0.08;
  group.add(vanGroup);

  // Classic red Japanese cylindrical/box postbox on the far corner
  const postMat = new THREE.MeshStandardMaterial({ color: 0xb8221a, roughness: 0.38, metalness: 0.35 });
  const postBox = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.38, 0.48), postMat);
  postBox.position.set(3.2, 0.70, -147.2);
  group.add(postBox);

  scene.add(group);
  return group;
}
