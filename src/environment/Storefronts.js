import * as THREE from 'three/webgpu';
import { createWeatheredMaterial } from '../materials/WeatheredConcrete.js';
import {
  createWetGlassMaterial,
  createPaperLanternMaterial,
  createNorenMaterial
} from '../materials/WetGlass.js';

/**
 * Helper to create an illuminated Japanese lightbox / painted signboard with beveled dark metal/wood frame
 */
function createSignBox(tex, width, height, depth, {
  emissiveColor = 0xffffff,
  emissiveIntensity = 1.65,
  frameColor = 0x22201e,
  doubleSided = false
} = {}) {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: frameColor,
    roughness: 0.48,
    metalness: 0.55
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: new THREE.Color(emissiveColor),
    emissiveIntensity,
    roughness: 0.28,
    metalness: 0.05
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), frameMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const front = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.05, height - 0.05), faceMat);
  front.position.z = depth * 0.5 + 0.003;
  group.add(front);

  if (doubleSided) {
    const back = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.05, height - 0.05), faceMat);
    back.position.z = -depth * 0.5 - 0.003;
    back.rotation.y = Math.PI;
    group.add(back);
  }
  return group;
}

/**
 * Helper to create a curved or sloped weathered corrugated/canvas Japanese storefront awning
 */
function createAwning(width, projection, heightDrop, material, { curved = false } = {}) {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e1d1c, roughness: 0.55, metalness: 0.72 });

  if (curved) {
    // Classic rounded Japanese neighborhood vinyl shopfront awning (like foreground left in reference!)
    const segs = 10;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0, heightDrop);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * (Math.PI * 0.5);
      shape.lineTo(Math.sin(a) * projection, Math.cos(a) * heightDrop);
    }
    shape.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 });
    geo.translate(0, 0, -width * 0.5);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  } else {
    // Sloped corrugated awning canopy + front valance skirt + metal side support brackets
    const slopeLen = Math.hypot(projection, heightDrop);
    const slopeAng = Math.atan2(heightDrop, projection);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.045, width), material);
    roof.position.set(projection * 0.5, heightDrop * 0.5, 0);
    roof.rotation.z = -slopeAng;
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);

    // Front scalloped/straight valance lip
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, width), material);
    lip.position.set(projection, -0.07, 0);
    lip.castShadow = true;
    group.add(lip);

    // Steel side struts
    for (const sz of [-width * 0.45, width * 0.45]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(projection * 0.92, 0.032, 0.032), frameMat);
      strut.position.set(projection * 0.46, 0.04, sz);
      group.add(strut);
    }
  }
  return group;
}

/**
 * Configures a Blender ChochinLantern clone with authentic TSL translucent paper shader + gentle wind swing!
 */
function placeChochinLantern(worldScene, assetManager, texFile, pos, {
  glowColor = 0xffb866,
  intensity = 2.6,
  scale = 1.0,
  rotY = 0
} = {}) {
  const lantern = assetManager.getModelPart('ramen_interior_kit', 'ChochinLantern');
  if (!lantern) return null;
  const tex = assetManager.getSignage(texFile);
  const paperMat = createPaperLanternMaterial(tex, { glowColor, intensity });
  lantern.traverse((ch) => {
    if (ch.isMesh && (ch.name.includes('Chochin_Body') || (ch.material && ch.material.name.includes('Lantern_Paper')))) {
      ch.material = paperMat;
      ch.castShadow = false;
    }
  });
  lantern.position.copy(pos);
  lantern.scale.setScalar(scale);
  lantern.rotation.y = rotY;
  worldScene.scene.add(lantern);

  // Subtle physical wind pendulum sway
  const phase = pos.z * 0.9 + pos.x * 1.4;
  worldScene.updatables.push((t, wind) => {
    const amp = 0.02 + wind * 0.055;
    lantern.rotation.z = Math.sin(t * 1.65 + phase) * amp;
    lantern.rotation.x = Math.cos(t * 1.25 + phase * 1.3) * amp * 0.5;
  });

  return lantern;
}

/**
 * Places a detailed Blender Vending Machine with real 3D beverage cans, backlit display texture,
 * reflective wet front glass, cool-white local lighting, contact shadow, collider & spatial hum!
 */
function placeVendingMachine(worldScene, assetManager, lighting, wetnessUniforms, {
  x, z, rotY = Math.PI / 2, bodyColor = 0xe8eaec, displayTex = 'vm_display_white.jpg', isHero = false
}) {
  const vm = assetManager.getModelPart('vending_machine');
  if (!vm) return null;

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(bodyColor),
    roughness: 0.44,
    metalness: 0.28,
    clearcoat: 0.14,
    clearcoatRoughness: 0.34,
    envMapIntensity: 0.55
  });
  const dispTex = assetManager.getSignage(displayTex);
  const dispMat = new THREE.MeshStandardMaterial({
    map: dispTex,
    emissiveMap: dispTex,
    emissive: new THREE.Color(0xeaf5ff),
    emissiveIntensity: 0.62,
    roughness: 0.28
  });
  const glassMat = createWetGlassMaterial(wetnessUniforms, {
    tint: 0xdff0ff,
    opacity: 0.20,
    roughness: 0.06
  });

  vm.traverse((ch) => {
    if (!ch.isMesh || !ch.material) return;
    const mn = ch.material.name || '';
    if (mn.includes('VM_Body')) {
      ch.material = bodyMat;
    } else if (mn.includes('VM_DisplayBack') || ch.name.includes('DisplayBackplane')) {
      ch.material = dispMat;
    } else if (mn.includes('VM_Glass')) {
      ch.material = glassMat;
      ch.castShadow = false;
    } else if (mn.includes('VM_BtnCold')) {
      ch.material = new THREE.MeshStandardMaterial({ color: 0x2088ff, emissive: 0x33aaff, emissiveIntensity: 2.4, roughness: 0.2 });
    } else if (mn.includes('VM_BtnHot')) {
      ch.material = new THREE.MeshStandardMaterial({ color: 0xff3b24, emissive: 0xff4c24, emissiveIntensity: 2.4, roughness: 0.2 });
    } else if (mn.includes('VM_LED')) {
      ch.material = new THREE.MeshStandardMaterial({ color: 0xff2818, emissive: 0xff3018, emissiveIntensity: 3.4, roughness: 0.15 });
    } else if (mn.includes('VM_ICReader')) {
      ch.material = new THREE.MeshStandardMaterial({ color: 0x1a58bb, emissive: 0x2a84ff, emissiveIntensity: 1.5, roughness: 0.2 });
    }
  });

  vm.position.set(x, 0.032, z);
  vm.rotation.y = rotY;
  worldScene.scene.add(vm);

  // Collider & soft contact shadow
  worldScene.addCollider(x - 0.52, x + 0.52, z - 0.54, z + 0.54);
  lighting.addContactShadow(x, z, 1.35, 1.35, 0.72);

  // Cool white illumination spilling onto sidewalk, adjacent roller shutter, and puddles!
  const forwardX = Math.sin(rotY);
  const forwardZ = Math.cos(rotY);
  if (isHero) {
    lighting.addVendingLight(x + forwardX * 0.72, 1.38, z + forwardZ * 0.72, {
      color: 0xdcf0ff,
      intensity: 4.2,
      distance: 10.5
    });
    worldScene.addAudioAnchor('vending', new THREE.Vector3(x, 1.0, z));
  }
  return vm;
}

/**
 * Builds ALL storefronts along the street, starting with the hero Ramen Shop ("暁"),
 * hero Dual Vending Machines, midground Yakitori Izakaya ("とり八"), and varied neighborhood businesses.
 */
export function buildStorefronts(worldScene, assetManager, lighting, wetnessUniforms) {
  const scene = worldScene.scene;
  const group = new THREE.Group();
  group.name = 'Storefronts';

  const woodMat = createWeatheredMaterial(assetManager.pbrSets.get('dark_wooden_planks|1x1'), wetnessUniforms, {
    tint: 0x6b472e,
    uvScale: [1.2, 1.2],
    roughnessBase: 0.68,
    groundMoisture: 0.5,
    wetGloss: 0.45
  });
  const darkWoodMat = createWeatheredMaterial(assetManager.pbrSets.get('dark_wooden_planks|1x1'), wetnessUniforms, {
    tint: 0x352216,
    uvScale: [1.2, 1.2],
    roughnessBase: 0.64,
    groundMoisture: 0.55,
    wetGloss: 0.48
  });
  const shutterMatClean = createWeatheredMaterial(assetManager.pbrSets.get('painted_metal_shutter|1x1'), wetnessUniforms, {
    tint: 0x8a8984,
    uvScale: [1.0, 1.0],
    roughnessBase: 0.55,
    metalness: 0.55,
    groundMoisture: 0.62,
    rainStreaks: 0.35,
    wetGloss: 0.42
  });
  const shutterMatRust = createWeatheredMaterial(assetManager.pbrSets.get('rusted_shutter|1x1'), wetnessUniforms, {
    tint: 0x7b756d,
    uvScale: [1.0, 1.0],
    roughnessBase: 0.65,
    metalness: 0.50,
    groundMoisture: 0.7,
    rainStreaks: 0.42,
    wetGloss: 0.38
  });
  const corrAwningDark = createWeatheredMaterial(assetManager.pbrSets.get('corrugated_iron_02|2x1'), wetnessUniforms, {
    tint: 0x2d2420,
    uvScale: [1.5, 1.0],
    roughnessBase: 0.48,
    metalness: 0.55,
    wetGloss: 0.65
  });
  const awningBrownVinyl = new THREE.MeshStandardMaterial({ color: 0x261a15, roughness: 0.56, metalness: 0.06 });
  const awningRedCanvas = new THREE.MeshStandardMaterial({ color: 0x7e221b, roughness: 0.52, metalness: 0.04 });
  const awningBlueCanvas = new THREE.MeshStandardMaterial({ color: 0x1f3f6b, roughness: 0.52, metalness: 0.04 });
  const awningGreenCanvas = new THREE.MeshStandardMaterial({ color: 0x224634, roughness: 0.54, metalness: 0.04 });
  const warmGlass = createWetGlassMaterial(wetnessUniforms, {
    tint: 0xffe4bc,
    opacity: 0.26,
    roughness: 0.09
  });
  const interiorPlaster = new THREE.MeshStandardMaterial({ color: 0xc2ab88, roughness: 0.85 });
  const interiorTileFloor = new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.48 });

  // =========================================================================
  // 1. FOREGROUND LEFT CLOSED SHOP (z = +4.6 to -2.2) — Matches reference left edge!
  // =========================================================================
  {
    // Main closed roller shutter bay
    const sh1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.55, 4.4), shutterMatClean);
    sh1.position.set(-3.30, 1.30, 1.45);
    sh1.castShadow = true;
    sh1.receiveShadow = true;
    group.add(sh1);

    // Dark recessed wooden side service door (between shutter & ramen shop — visible in reference!)
    const sideDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.38, 1.15), darkWoodMat);
    sideDoorFrame.position.set(-3.36, 1.21, -1.50);
    group.add(sideDoorFrame);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), new THREE.MeshStandardMaterial({ color: 0x9b968a, metalness: 0.85, roughness: 0.25 }));
    knob.position.set(-3.22, 1.02, -1.85);
    group.add(knob);

    // Dark brown curved vinyl awning overhanging the foreground left shop!
    const aw0 = createAwning(5.6, 1.08, 0.72, awningBrownVinyl, { curved: true });
    aw0.position.set(-3.34, 2.52, 0.85);
    group.add(aw0);
    worldScene.addShelter(-3.5, -2.18, -2.05, 3.75, 2.95);
    worldScene.addAudioAnchor('awning', new THREE.Vector3(-2.65, 2.75, 0.4));
  }

  // =========================================================================
  // 2. HERO RAMEN SHOP ("自家製麺 中華そば 暁") — z = -2.2 to -6.6
  // Complete walk-up 3D interior, sliding glass doors, warm globes, noren curtains,
  // hanging "ラーメン" paper lantern, illuminated menu box, A-frame menu, and "暁" header sign!
  // =========================================================================
  {
    const ramenGroup = new THREE.Group();
    ramenGroup.name = 'HeroRamenShop';
    const zStart = -2.2;
    const zEnd = -6.6;
    const zMid = (zStart + zEnd) * 0.5; // -4.4
    const facadeX = -3.35;

    // 2A. REAL 3D INTERIOR ROOM (x = -3.35 back to -7.80, y = 0.04 to 3.05, z = -2.35 to -6.45)
    const intFloor = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.08, 4.3), interiorTileFloor);
    intFloor.position.set(-5.6, 0.02, zMid);
    intFloor.receiveShadow = true;
    ramenGroup.add(intFloor);

    const intCeil = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 4.3), darkWoodMat);
    intCeil.position.set(-5.6, 3.02, zMid);
    ramenGroup.add(intCeil);

    const intBackWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.0, 4.3), interiorPlaster);
    intBackWall.position.set(-7.75, 1.52, zMid);
    intBackWall.receiveShadow = true;
    ramenGroup.add(intBackWall);

    const intSideWallN = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.0, 0.16), interiorPlaster);
    intSideWallN.position.set(-5.6, 1.52, zStart - 0.10);
    ramenGroup.add(intSideWallN);

    const intSideWallS = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.0, 0.16), interiorPlaster);
    intSideWallS.position.set(-5.6, 1.52, zEnd + 0.10);
    ramenGroup.add(intSideWallS);

    // Warm wooden ramen bar counter + raised lip + kitchen backsplash
    const counterBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.88, 3.35), darkWoodMat);
    counterBase.position.set(-5.35, 0.46, zMid);
    counterBase.castShadow = true;
    counterBase.receiveShadow = true;
    ramenGroup.add(counterBase);

    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.065, 3.45), woodMat);
    counterTop.position.set(-5.32, 0.92, zMid);
    counterTop.receiveShadow = true;
    ramenGroup.add(counterTop);

    // Kitchen stove, stainless steel exhaust hood & steaming stockpot behind counter
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x8e9296, roughness: 0.34, metalness: 0.82 });
    const kitchenTable = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.86, 3.2), steelMat);
    kitchenTable.position.set(-7.15, 0.45, zMid);
    ramenGroup.add(kitchenTable);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.58, 2.2), steelMat);
    hood.position.set(-7.10, 2.48, zMid - 0.25);
    ramenGroup.add(hood);
    const stockPot = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.19, 0.38, 18), steelMat);
    stockPot.position.set(-7.05, 1.07, zMid - 0.3);
    ramenGroup.add(stockPot);

    // Wooden menu strips hanging on interior back wall
    const stripMat = new THREE.MeshStandardMaterial({ color: 0xdec89c, roughness: 0.72 });
    for (let i = 0; i < 8; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.48, 0.14), stripMat);
      st.position.set(-7.64, 2.08, -2.95 - i * 0.38);
      ramenGroup.add(st);
    }

    // Back wall sake shelf + Blender Sake Bottles
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 1.4), woodMat);
    shelf.position.set(-7.52, 1.52, -3.2);
    ramenGroup.add(shelf);
    for (let i = 0; i < 5; i++) {
      const sb = assetManager.getModelPart('ramen_interior_kit', 'SakeBottle');
      if (sb) {
        sb.position.set(-7.52, 1.54, -2.75 - i * 0.22);
        ramenGroup.add(sb);
      }
    }

    // 5 Blender Wooden Bar Stools along counter + 3 Ceramic Ramen Bowls with Chopsticks!
    for (let i = 0; i < 5; i++) {
      const stool = assetManager.getModelPart('ramen_interior_kit', 'BarStool');
      if (stool) {
        stool.position.set(-4.68, 0.06, -3.15 - i * 0.62);
        stool.rotation.y = i * 0.4;
        ramenGroup.add(stool);
      }
    }
    for (const bz of [-3.4, -4.45, -5.25]) {
      const bowl = assetManager.getModelPart('ramen_interior_kit', 'RamenBowl');
      if (bowl) {
        bowl.position.set(-5.25, 0.955, bz);
        bowl.rotation.y = bz * 1.2;
        ramenGroup.add(bowl);
      }
    }

    // 3 Warm Interior Enamel Pendant Lamps hanging over the wooden counter
    for (const lz of [-3.25, -4.40, -5.55]) {
      const pl = assetManager.getModelPart('ramen_interior_kit', 'PendantLamp');
      if (pl) {
        pl.position.set(-5.30, 2.28, lz);
        pl.traverse((ch) => {
          if (ch.isMesh && ch.material && ch.material.name.includes('Globe')) {
            ch.material = new THREE.MeshStandardMaterial({
              color: 0xffe4b4,
              emissive: 0xffae4a,
              emissiveIntensity: 4.0,
              roughness: 0.15
            });
          }
        });
        ramenGroup.add(pl);
      }
    }

    // Subtle animated warm chef silhouette moving slowly behind the counter inside!
    const chefSilhouette = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.18, 0.68, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e1814, roughness: 0.85 })
    );
    chefSilhouette.position.set(-6.35, 1.18, -4.5);
    ramenGroup.add(chefSilhouette);
    worldScene.updatables.push((t) => {
      chefSilhouette.position.z = -4.5 + Math.sin(t * 0.42) * 0.85;
      chefSilhouette.position.y = 1.18 + Math.abs(Math.sin(t * 1.1)) * 0.03;
    });

    // 2B. STOREFRONT FACADE (Sliding Wooden Doors, Recessed Menu Box, Noren, Globe Lamps, Awning, Lantern, Sign)
    // Vertical dark timber slatted fascia left & right pillars framing entrance
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.75, 0.95), darkWoodMat);
    pillarL.position.set(facadeX, 1.39, -2.65);
    pillarL.castShadow = true;
    pillarL.receiveShadow = true;
    ramenGroup.add(pillarL);

    const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.75, 0.52), darkWoodMat);
    pillarR.position.set(facadeX, 1.39, -6.34);
    pillarR.castShadow = true;
    ramenGroup.add(pillarR);

    // Transom header above doors
    const transom = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 4.4), darkWoodMat);
    transom.position.set(facadeX, 2.46, zMid);
    ramenGroup.add(transom);

    // Glowing recessed menu lightbox on left pillar (exact feature from reference photo!)
    const menuBox = createSignBox(assetManager.getSignage('aframe_ramen.jpg'), 0.66, 0.88, 0.14, {
      emissiveColor: 0xffd7a0,
      emissiveIntensity: 0.72,
      frameColor: 0x2b1a0e
    });
    menuBox.rotation.y = Math.PI / 2;
    menuBox.position.set(facadeX + 0.16, 1.48, -2.68);
    ramenGroup.add(menuBox);

    // 3 Blender Traditional Wooden Sliding Doors across doorway (z = -3.15 to -6.05)
    const doorZs = [-3.65, -4.60, -5.56];
    doorZs.forEach((dz, idx) => {
      const door = assetManager.getModelPart('ramen_interior_kit', 'SlidingDoorPanel');
      if (!door) return;
      door.traverse((ch) => {
        if (!ch.isMesh || !ch.material) return;
        if (ch.material.name.includes('Shop_Glass')) {
          ch.material = warmGlass;
          ch.castShadow = false;
        } else if (ch.material.name.includes('Shop_DarkWood')) {
          ch.material = darkWoodMat;
        } else if (ch.material.name.includes('Shop_WarmWood')) {
          ch.material = woodMat;
        }
      });
      // Center door slightly slid open & recessed on double track for depth!
      const trackOffset = idx === 1 ? -0.07 : 0.0;
      const slideOffset = idx === 1 ? 0.14 : 0.0;
      door.position.set(facadeX + trackOffset, 0.04, dz + slideOffset);
      door.rotation.y = Math.PI / 2;
      ramenGroup.add(door);
    });

    // Draped Traditional Fabric Noren Curtains (TSL wind-swaying!) hung right across the doorway top
    const norenMat = createNorenMaterial(assetManager.getSignage('noren_ramen.jpg'), wetnessUniforms);
    const norenGeo = new THREE.PlaneGeometry(2.65, 0.62, 16, 10);
    const norenMesh = new THREE.Mesh(norenGeo, norenMat);
    norenMesh.rotation.y = Math.PI / 2;
    norenMesh.position.set(facadeX + 0.24, 2.08, -4.58);
    ramenGroup.add(norenMesh);

    // Bamboo curtain rod holding noren
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 2.85, 10), woodMat);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(facadeX + 0.24, 2.39, -4.58);
    ramenGroup.add(rod);

    // Two iconic warm glowing milk-glass Globe Ceiling Lamps under the eave (exactly like the reference photo!)
    for (const gz of [-3.65, -4.85]) {
      const gl = assetManager.getModelPart('ramen_interior_kit', 'RoundGlobeLamp');
      if (gl) {
        gl.traverse((ch) => {
          if (ch.isMesh && ch.material && ch.material.name.includes('Globe_MilkGlass')) {
            ch.material = new THREE.MeshStandardMaterial({
              color: 0xfff0d2,
              emissive: 0xffbe68,
              emissiveIntensity: 5.5,
              roughness: 0.12
            });
          }
        });
        gl.position.set(facadeX + 0.42, 2.48, gz);
        ramenGroup.add(gl);
      }
    }

    // Weathered sloped corrugated storefront awning overhanging the ramen shop!
    const ramenAwning = createAwning(4.5, 1.05, 0.44, corrAwningDark, { curved: false });
    ramenAwning.position.set(facadeX, 2.66, zMid);
    ramenGroup.add(ramenAwning);
    worldScene.addShelter(-3.5, -2.20, zEnd, zStart, 2.95);
    worldScene.addAudioAnchor('awning', new THREE.Vector3(-2.65, 2.75, zMid));
    worldScene.addAudioAnchor('restaurant', new THREE.Vector3(-3.8, 1.4, zMid));

    // ICONIC Glowing White Oval Paper Lantern ("ラーメン") hanging on the right edge of the awning!
    placeChochinLantern(worldScene, assetManager, 'lantern_ramen.jpg', new THREE.Vector3(facadeX + 0.72, 2.04, -5.68), {
      glowColor: 0xffc676,
      intensity: 1.48,
      scale: 1.06,
      rotY: Math.PI * 0.42
    });

    // HERO CALLIGRAPHY HEADER SIGN ("暁") mounted above the awning, lit by two small gooseneck spotlights!
    const heroSign = createSignBox(assetManager.getSignage('sign_ramen_hero.jpg'), 1.28, 1.26, 0.16, {
      emissiveColor: 0xffd292,
      emissiveIntensity: 0.56,
      frameColor: 0x261a12
    });
    heroSign.rotation.y = Math.PI / 2;
    heroSign.position.set(facadeX + 0.14, 3.84, -4.15);
    ramenGroup.add(heroSign);

    // Two small gooseneck arm spotlights above the "暁" sign (exact detail from reference!)
    const lampArmMat = new THREE.MeshStandardMaterial({ color: 0x242426, metalness: 0.75, roughness: 0.35 });
    const tinyBulbMat = new THREE.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffc87a, emissiveIntensity: 6.0 });
    for (const sz of [-3.78, -4.52]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 8), lampArmMat);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(facadeX + 0.36, 4.56, sz);
      ramenGroup.add(arm);
      const hoodS = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.09, 12), lampArmMat);
      hoodS.position.set(facadeX + 0.62, 4.51, sz);
      hoodS.rotation.z = 0.45;
      ramenGroup.add(hoodS);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), tinyBulbMat);
      bulb.position.set(facadeX + 0.59, 4.46, sz);
      ramenGroup.add(bulb);
    }

    // Storefront sidewalk props right outside the Ramen Shop:
    // Left: Umbrella Stand with leaning folded white umbrella (reference bottom-left of doorway!)
    const uStand = assetManager.getModelPart('props_kit', 'UmbrellaStand');
    if (uStand) {
      uStand.position.set(facadeX + 0.42, 0.035, -2.72);
      uStand.rotation.y = Math.PI / 2;
      ramenGroup.add(uStand);
      lighting.addContactShadow(facadeX + 0.42, -2.72, 0.58, 0.42, 0.6);
    }
    // Right: Folding wooden A-frame Ramen menu board (reference right of doorway!)
    const aframe = assetManager.getModelPart('props_kit', 'AFrameSign');
    if (aframe) {
      const afTex = assetManager.getSignage('aframe_ramen.jpg');
      const afMat = new THREE.MeshStandardMaterial({ map: afTex, roughness: 0.36, metalness: 0.0 });
      aframe.traverse((ch) => {
        if (ch.isMesh && ch.material && ch.material.name.includes('Prop_SignPanel')) {
          ch.material = afMat;
        }
      });
      aframe.position.set(facadeX + 0.68, 0.03, -6.12);
      aframe.rotation.y = Math.PI * 0.32;
      ramenGroup.add(aframe);
      lighting.addContactShadow(facadeX + 0.68, -6.12, 0.72, 0.72, 0.65);
      worldScene.addCollider(facadeX + 0.38, facadeX + 0.98, -6.42, -5.82);
    }

    // WARM PHYSICALLY CALIBRATED RAMEN SHOP LIGHTING (2400–2700K!)
    // 1) Deep warm interior counter illumination spilling through glass doors
    lighting.addStorefrontLight(-4.65, 2.15, -4.45, { color: 0xffa448, intensity: 18.0, distance: 12.0, decay: 1.55 });
    // 2) Exterior under-awning warm amber spill casting onto sidewalk, puddles, & shutter!
    lighting.addStorefrontLight(-2.62, 2.18, -4.55, { color: 0xffa64e, intensity: 14.5, distance: 15.0, decay: 1.62, castShadow: true });
    // 3) Localized lantern warm accent glow
    lighting.addStorefrontLight(-2.52, 2.02, -5.68, { color: 0xff9a40, intensity: 6.2, distance: 8.5, decay: 1.75 });
    // 4) Soft sign spotlight bounce illuminating the "暁" board & 2nd floor plaster gently
    lighting.addStorefrontLight(-2.58, 4.18, -4.15, { color: 0xffbe74, intensity: 4.5, distance: 7.5, decay: 1.85 });

    // Colliders keeping user outside the ramen interior glass (can press right up to look in!)
    worldScene.addCollider(-8.0, -3.22, -6.6, -2.2);
    group.add(ramenGroup);
  }

  // =========================================================================
  // 3. NARROW SHUTTER + HERO DUAL VENDING MACHINES (z = -6.6 to -10.9)
  // Matches the exact white + blue glowing vending machines in the reference photo!
  // =========================================================================
  {
    // Narrow closed shutter between ramen shop and vending machines + faded red awning
    const narrowSh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.58, 1.85), shutterMatClean);
    narrowSh.position.set(-3.30, 1.32, -7.52);
    narrowSh.receiveShadow = true;
    group.add(narrowSh);

    const redAwning = createAwning(2.05, 0.85, 0.42, awningRedCanvas, { curved: false });
    redAwning.position.set(-3.34, 2.66, -7.52);
    group.add(redAwning);
    worldScene.addShelter(-3.5, -2.4, -8.55, -6.5, 2.95);

    // HERO WHITE VENDING MACHINE (#1) at z = -8.92
    placeVendingMachine(worldScene, assetManager, lighting, wetnessUniforms, {
      x: -2.98,
      z: -8.92,
      rotY: Math.PI / 2,
      bodyColor: 0xe6e8ea,
      displayTex: 'vm_display_white.jpg',
      isHero: true
    });

    // HERO BLUE VENDING MACHINE (#2) right next to it at z = -9.90 (shares Machine #1's cool-white spill light so no double-glare!)
    placeVendingMachine(worldScene, assetManager, lighting, wetnessUniforms, {
      x: -2.98,
      z: -9.90,
      rotY: Math.PI / 2,
      bodyColor: 0x1e4ea8,
      displayTex: 'vm_display_blue.jpg',
      isHero: false
    });

    // Classic blue bottle/can recycling bin right beside the blue vending machine!
    const vBin = assetManager.getModelPart('props_kit', 'TrashBin');
    if (vBin) {
      vBin.position.set(-2.98, 0.032, -10.62);
      vBin.rotation.y = Math.PI / 2;
      group.add(vBin);
      lighting.addContactShadow(-2.98, -10.62, 0.6, 0.55, 0.65);
    }
  }

  // =========================================================================
  // 4. MIDGROUND LEFT YAKITORI IZAKAYA ("炭火焼鳥 とり八") — z = -11.8 to -17.4
  // Exact warm red/orange lantern glow & vertical orange projecting sign from reference!
  // =========================================================================
  {
    const izGroup = new THREE.Group();
    const zMid = -14.6;
    const fx = -3.38;

    // Warm dark timber facade + interior backing
    const backGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.1, 2.45),
      new THREE.MeshStandardMaterial({
        map: assetManager.getSignage('window_warm.jpg'),
        emissiveMap: assetManager.getSignage('window_warm.jpg'),
        emissive: new THREE.Color(0xff7832),
        emissiveIntensity: 1.55,
        roughness: 0.4
      })
    );
    backGlow.rotation.y = Math.PI / 2;
    backGlow.position.set(fx - 0.85, 1.32, zMid);
    izGroup.add(backGlow);

    // 4 wooden sliding doors
    for (let i = 0; i < 4; i++) {
      const dr = assetManager.getModelPart('ramen_interior_kit', 'SlidingDoorPanel');
      if (dr) {
        dr.traverse((ch) => {
          if (ch.isMesh && ch.material && ch.material.name.includes('Shop_Glass')) ch.material = warmGlass;
        });
        dr.position.set(fx, 0.04, -12.6 - i * 1.12);
        dr.rotation.y = Math.PI / 2;
        izGroup.add(dr);
      }
    }

    // Dark brown-crimson sloped awning
    const izAw = createAwning(5.6, 1.02, 0.45, awningBrownVinyl, { curved: false });
    izAw.position.set(fx, 2.68, zMid);
    izGroup.add(izAw);
    worldScene.addShelter(-3.6, -2.3, -17.4, -11.8, 2.95);
    worldScene.addAudioAnchor('restaurant', new THREE.Vector3(-3.6, 1.4, zMid));

    // Row of 4 glowing crimson/amber Japanese paper lanterns under the eave!
    const lanZs = [-12.6, -13.85, -15.1, -16.35];
    lanZs.forEach((lz, i) => {
      placeChochinLantern(worldScene, assetManager, i % 2 === 0 ? 'lantern_yakitori.jpg' : 'lantern_izakaya.jpg',
        new THREE.Vector3(fx + 0.72, 2.12, lz), {
          glowColor: 0xff6228,
          intensity: 1.85,
          scale: 0.92,
          rotY: Math.PI * 0.45
        });
    });

    // Horizontal warm signboard above awning
    const hSign = createSignBox(assetManager.getSignage('hsign_yakitori.jpg'), 3.6, 0.86, 0.16, {
      emissiveColor: 0xffc27e,
      emissiveIntensity: 0.88
    });
    hSign.rotation.y = Math.PI / 2;
    hSign.position.set(fx + 0.14, 3.55, zMid);
    izGroup.add(hSign);

    // ICONIC Projecting Vertical Orange-Red Lightbox Sign sticking out into the street at 2nd-3rd floor!
    const vSign = createSignBox(assetManager.getSignage('vsign_yakitori.jpg'), 0.68, 2.05, 0.22, {
      emissiveColor: 0xff944a,
      emissiveIntensity: 1.35,
      doubleSided: true
    });
    vSign.position.set(fx + 0.64, 5.45, -16.75);
    izGroup.add(vSign);
    // Steel wall bracket holding projecting sign
    const brk = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.08), new THREE.MeshStandardMaterial({ color: 0x222224, metalness: 0.8 }));
    brk.position.set(fx + 0.15, 5.95, -16.75);
    izGroup.add(brk);

    // Bright Illuminated Sidewalk Box Stand Sign (exact glowing sidewalk rectangle in reference midground!)
    const stand = createSignBox(assetManager.getSignage('stand_izakaya.jpg'), 0.54, 0.94, 0.22, {
      emissiveColor: 0xffe4cc,
      emissiveIntensity: 0.68,
      doubleSided: true
    });
    stand.position.set(-2.55, 0.56, -16.65);
    stand.rotation.y = 0.22;
    izGroup.add(stand);
    lighting.addContactShadow(-2.55, -16.65, 0.72, 0.65, 0.68);
    worldScene.addCollider(-2.85, -2.25, -16.95, -16.35);

    // Warm orange-red lights spilling onto wet central puddles!
    lighting.addStorefrontLight(-2.25, 2.25, -14.2, { color: 0xff7b34, intensity: 19.0, distance: 16.0, decay: 1.55 });
    lighting.addStorefrontLight(-2.15, 1.45, -16.4, { color: 0xffc694, intensity: 5.5, distance: 8.5, decay: 1.80 });
    group.add(izGroup);
  }

  // =========================================================================
  // 5. FURTHER LEFT & RIGHT NEIGHBORHOOD SHOPS (z = -20 down to -146)
  // Varied authentic Japanese storefronts receding naturally into atmospheric mist
  // =========================================================================
  const additionalShops = [
    // Left side shops past Alley #1
    { side: -1, z: -23.2, len: 5.8, type: 'gyoza', hSign: 'hsign_gyoza.jpg', awning: awningRedCanvas, lantern: 'lantern_ramen.jpg', lightCol: 0xffa654, intensity: 16.0 },
    { side: -1, z: -30.2, len: 6.8, type: 'izakayaTall', vSign: 'vsign_izakaya.jpg', vCol: 0xdff0ff, awning: awningBlueCanvas, lantern: 'lantern_izakaya.jpg', lightCol: 0xd8ecff, intensity: 14.0 },
    { side: -1, z: -37.5, len: 6.4, type: 'shutter', awning: awningBrownVinyl },
    { side: -1, z: -44.8, len: 6.8, type: 'liquor', hSign: 'hsign_liquor.jpg', awning: awningBlueCanvas, lightCol: 0xe4f2ff, intensity: 18.0 },
    { side: -1, z: -52.0, len: 5.8, type: 'bar', hSign: 'hsign_bar.jpg', vSign: 'vsign_bar.jpg', vCol: 0xffd89e, awning: awningBrownVinyl, lightCol: 0xff9e44, intensity: 13.0 },
    // Past Alley #3 (z=-57.25)
    { side: -1, z: -64.0, len: 6.5, type: 'shutter', awning: awningGreenCanvas },
    { side: -1, z: -72.0, len: 6.8, type: 'yakitori', hSign: 'hsign_yakitori.jpg', vSign: 'vsign_yakitori.jpg', vCol: 0xff9a52, awning: awningRedCanvas, lantern: 'lantern_yakitori.jpg', lightCol: 0xff823a, intensity: 15.0 },
    { side: -1, z: -85.0, len: 7.0, type: 'shutter', awning: awningBrownVinyl },
    { side: -1, z: -104.0, len: 6.5, type: 'izakayaTall', vSign: 'vsign_izakaya.jpg', vCol: 0xdff0ff, awning: awningBlueCanvas, lightCol: 0xd0e6ff, intensity: 14.0 },
    { side: -1, z: -122.0, len: 6.8, type: 'gyoza', hSign: 'hsign_gyoza.jpg', awning: awningRedCanvas, lightCol: 0xff9e48, intensity: 13.0 },
    { side: -1, z: -139.0, len: 6.5, type: 'bar', vSign: 'vsign_bar.jpg', vCol: 0xffd28c, awning: awningBrownVinyl, lightCol: 0xffa452, intensity: 12.0 },

    // Right side shops (framing right edge of reference + receding down the right!)
    { side: +1, z: 0.5, len: 6.8, type: 'shutter', awning: awningBrownVinyl },
    { side: +1, z: -6.8, len: 5.4, type: 'shutterRed', awning: awningRedCanvas },
    { side: +1, z: -14.8, len: 6.4, type: 'bar', hSign: 'hsign_bar.jpg', vSign: 'vsign_bar.jpg', vCol: 0xffd496, awning: awningBrownVinyl, lantern: 'lantern_ramen.jpg', lightCol: 0xff9e4a, intensity: 16.5 },
    { side: +1, z: -22.5, len: 6.6, type: 'soba', vSign: 'vsign_soba.jpg', vCol: 0xffe2b2, awning: awningGreenCanvas, lantern: 'lantern_ramen.jpg', lightCol: 0xffad5a, intensity: 15.0 },
    { side: +1, z: -31.0, len: 6.8, type: 'clinic', vSign: 'vsign_clinic.jpg', vCol: 0xdcf4f8, awning: awningBlueCanvas, lightCol: 0xd4eef8, intensity: 13.5 },
    // Past Right Alley (z=-39.25)
    { side: +1, z: -47.0, len: 6.8, type: 'shutter', awning: awningBrownVinyl },
    { side: +1, z: -56.5, len: 6.4, type: 'yakitori', hSign: 'hsign_yakitori.jpg', awning: awningRedCanvas, lantern: 'lantern_yakitori.jpg', lightCol: 0xff7e34, intensity: 15.0 },
    { side: +1, z: -68.0, len: 7.0, type: 'shutter', awning: awningBlueCanvas },
    { side: +1, z: -76.5, len: 6.4, type: 'liquor', hSign: 'hsign_liquor.jpg', awning: awningGreenCanvas, lightCol: 0xe0f0ff, intensity: 14.0 },
    { side: +1, z: -92.0, len: 6.8, type: 'bar', vSign: 'vsign_soba.jpg', vCol: 0xffdc9e, awning: awningBrownVinyl, lightCol: 0xff9e44, intensity: 13.0 },
    { side: +1, z: -112.0, len: 6.8, type: 'izakayaTall', vSign: 'vsign_izakaya.jpg', vCol: 0xd8ecff, awning: awningBlueCanvas, lightCol: 0xcce4ff, intensity: 13.0 },
    { side: +1, z: -132.0, len: 6.8, type: 'gyoza', hSign: 'hsign_gyoza.jpg', awning: awningRedCanvas, lightCol: 0xff9842, intensity: 12.0 }
  ];

  additionalShops.forEach((shop, idx) => {
    const fx = shop.side * 3.36;
    const faceRot = shop.side === -1 ? Math.PI / 2 : -Math.PI / 2;
    const inward = -shop.side; // +1 for left side facing street, -1 for right side facing street

    // Awning
    const aw = createAwning(shop.len - 0.3, 0.92, 0.42, shop.awning, { curved: shop.type === 'shutterRed' });
    aw.position.set(fx, 2.66, shop.z);
    if (shop.side === 1) aw.rotation.y = Math.PI;
    group.add(aw);
    worldScene.addShelter(
      Math.min(fx, fx + inward * 1.05),
      Math.max(fx, fx + inward * 1.05),
      shop.z - shop.len * 0.48,
      shop.z + shop.len * 0.48,
      2.95
    );

    if (shop.type === 'shutter' || shop.type === 'shutterRed') {
      const sh = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 2.58, shop.len - 0.35),
        idx % 2 === 0 ? shutterMatClean : shutterMatRust
      );
      sh.position.set(fx - inward * 0.04, 1.32, shop.z);
      sh.receiveShadow = true;
      group.add(sh);
    } else {
      // Illuminated recessed storefront glass + warm/cool interior window glow
      const isCool = shop.type === 'liquor' || shop.type === 'clinic';
      const winTex = assetManager.getSignage(isCool ? 'window_lit.jpg' : 'window_warm.jpg');
      const winMat = new THREE.MeshStandardMaterial({
        map: winTex,
        emissiveMap: winTex,
        emissive: new THREE.Color(isCool ? 0xdcf0ff : 0xff9b46),
        emissiveIntensity: isCool ? 1.55 : 1.40,
        roughness: 0.25
      });
      const frontWin = new THREE.Mesh(new THREE.PlaneGeometry(shop.len - 1.1, 2.25), winMat);
      frontWin.rotation.y = faceRot;
      frontWin.position.set(fx - inward * 0.22, 1.24, shop.z);
      group.add(frontWin);

      // Mullion framing bars over storefront glass
      for (let m = -1; m <= 1; m++) {
        const mull = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.35, 0.08), darkWoodMat);
        mull.position.set(fx - inward * 0.04, 1.25, shop.z + m * ((shop.len - 1.2) * 0.34));
        group.add(mull);
      }

      if (shop.hSign) {
        const hs = createSignBox(assetManager.getSignage(shop.hSign), Math.min(shop.len - 0.8, 3.8), 0.78, 0.16, {
          emissiveColor: isCool ? 0xe6f4ff : 0xffd49e,
          emissiveIntensity: 1.45
        });
        hs.rotation.y = faceRot;
        hs.position.set(fx + inward * 0.12, 3.48, shop.z);
        group.add(hs);
      }

      if (shop.vSign) {
        const vs = createSignBox(assetManager.getSignage(shop.vSign), 0.66, 2.05, 0.22, {
          emissiveColor: shop.vCol || 0xffe4be,
          emissiveIntensity: 1.38,
          doubleSided: true
        });
        vs.position.set(fx + inward * 0.62, 5.75 + (idx % 3) * 0.45, shop.z + shop.len * 0.28);
        group.add(vs);
      }

      if (shop.lantern) {
        placeChochinLantern(worldScene, assetManager, shop.lantern,
          new THREE.Vector3(fx + inward * 0.65, 2.10, shop.z + 0.9), {
            glowColor: shop.lantern.includes('ramen') ? 0xffc674 : 0xff6e32,
            intensity: 2.6,
            scale: 0.9,
            rotY: faceRot
          });
      }

      // Add real dynamic light only for key foreground/midground storefronts (keep total lights fast & clean!)
      if (shop.z > -62 && shop.lightCol) {
        lighting.addStorefrontLight(fx + inward * 1.15, 2.2, shop.z, {
          color: shop.lightCol,
          intensity: shop.intensity || 14.0,
          distance: 14.5,
          decay: 1.65
        });
      } else if (shop.lightCol) {
        // Still illuminate distant falling rain near far storefronts!
        worldScene.addRainLight(fx + inward * 1.2, 2.3, shop.z, shop.lightCol, 0.7, 8.0);
      }
    }
  });

  // Additional vending machines further down the street (right side at z=-27.0 and left side at z=-61.5)
  placeVendingMachine(worldScene, assetManager, lighting, wetnessUniforms, {
    x: 2.98, z: -26.8, rotY: -Math.PI / 2, bodyColor: 0xe6e8ea, displayTex: 'vm_display_white.jpg', isHero: true
  });
  placeVendingMachine(worldScene, assetManager, lighting, wetnessUniforms, {
    x: -2.98, z: -61.2, rotY: Math.PI / 2, bodyColor: 0xc82b24, displayTex: 'vm_display_blue.jpg', isHero: false
  });

  // Glowing small sidewalk sign on the right side foreground (visible right of road in reference!)
  const rightStand = createSignBox(assetManager.getSignage('stand_izakaya.jpg'), 0.44, 0.76, 0.18, {
    emissiveColor: 0xfff0d8,
    emissiveIntensity: 1.85,
    doubleSided: true
  });
  rightStand.position.set(2.58, 0.46, -11.4);
  rightStand.rotation.y = -0.25;
  group.add(rightStand);
  lighting.addContactShadow(2.58, -11.4, 0.62, 0.56, 0.6);

  // Subtle glowing distant red lantern down Left Alley #1 so exploring the alley is rewarded!
  placeChochinLantern(worldScene, assetManager, 'lantern_izakaya.jpg', new THREE.Vector3(-12.5, 2.25, -17.7), {
    glowColor: 0xff6228,
    intensity: 2.8,
    scale: 1.0
  });
  lighting.addStorefrontLight(-12.2, 2.2, -18.5, { color: 0xff7030, intensity: 14.0, distance: 12.0 });

  scene.add(group);
  return group;
}
