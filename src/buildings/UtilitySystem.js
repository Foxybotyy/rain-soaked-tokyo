import * as THREE from 'three/webgpu';

/**
 * UtilitySystem — Building-Attached 3D Plumbing, Rainwater Downpipes with Elbows & Wall Clamps,
 * Animated A/C Condensers with Wall Sleeves, Commercial Kitchen Exhaust Ducts, Electric & Gas Meters,
 * Mailbox Banks, Security Cameras, Municipal Block Address Plates & Weathered Posters!
 */
export class UtilitySystem {
  constructor(worldScene, assetManager, archLib) {
    this.world = worldScene;
    this.assets = assetManager;
    this.lib = archLib;
  }

  /**
   * Adds a complete 3D rainwater downpipe running down a building edge with:
   *  - Top roof gutter collector hopper
   *  - Vertical pipe + mounting wall clamps every 1.65m
   *  - Curved bottom discharge elbow aimed cleanly toward the roadside drainage channel!
   */
  addRainwaterDownpipe(parent, { side, facadeX, z, height }) {
    const inward = -side;
    const pipeX = facadeX + inward * 0.055;
    const mat = this.lib.materials.pipePVC;
    const clampMat = this.lib.materials.darkMetal;

    // Top gutter collector hopper right under roof parapet
    const hopper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.20), mat);
    hopper.position.set(pipeX, height - 0.16, z);
    parent.add(hopper);

    // Main vertical PVC/galvanized downpipe
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, height - 0.32, 8), mat);
    pipe.position.set(pipeX, height * 0.5 + 0.06, z);
    parent.add(pipe);

    // Steel mounting ring clamps anchored into the exterior facade
    for (let py = 0.85; py < height - 0.4; py += 1.65) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.038, 8), clampMat);
      ring.position.set(pipeX, py, z);
      parent.add(ring);
      const standOff = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.03), clampMat);
      standOff.position.set(facadeX + inward * 0.02, py, z);
      parent.add(standOff);
    }

    // Bottom 45° discharge spout directing roof rainwater into the gutter!
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.044, 0.24, 8), mat);
    spout.position.set(pipeX + inward * 0.06, 0.14, z);
    spout.rotation.z = inward * -0.72;
    parent.add(spout);
  }

  /**
   * Mounts an animated outdoor Japanese A/C condenser unit securely on steel L-brackets
   * (NEVER floating — anchored to facade with bolted wall brackets & pipe entry sleeve!).
   */
  addWallMountedAC(parent, { side, facadeX, y, z, spinSpeed = 5.2 }) {
    const ac = this.lib.cloneAnimatedAC(this.world, spinSpeed);
    if (!ac) return;
    const inward = -side;
    const faceRot = side === -1 ? Math.PI / 2 : -Math.PI / 2;

    ac.position.set(facadeX + inward * 0.21, y, z);
    ac.rotation.y = faceRot;
    parent.add(ac);

    // Twin galvanized steel wall L-brackets (クーラーキャッチャー) + bolted wall anchor plates + gusset struts!
    const brkMat = this.lib.materials.galvanized || this.lib.materials.rustMetal;
    for (const dz of [-0.26, 0.26]) {
      const horizArm = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.036, 0.044), brkMat);
      horizArm.position.set(facadeX + inward * 0.20, y - 0.014, z + dz);
      parent.add(horizArm);
      const wallPlate = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.38, 0.056), this.lib.materials.rustMetal);
      wallPlate.position.set(facadeX + inward * 0.014, y - 0.18, z + dz);
      parent.add(wallPlate);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.026, 0.030), brkMat);
      brace.position.set(facadeX + inward * 0.18, y - 0.16, z + dz);
      brace.rotation.z = inward * 0.72;
      parent.add(brace);
    }

    // Authentic Japanese weathered grey PVC wall slim-duct trunking (スリムダクト) + curved wall-entry boot hood!
    const ductZ = z + (side === -1 ? -0.46 : 0.46);
    const ductMat = this.lib.materials.slimDuctPVC || this.lib.materials.pipePVC;
    const slimDuct = new THREE.Mesh(new THREE.BoxGeometry(0.068, 1.05, 0.078), ductMat);
    slimDuct.position.set(facadeX + inward * 0.034, y + 0.88, ductZ);
    parent.add(slimDuct);
    // Wall entry hood cap at top of slim-duct where refrigerant lines pierce the facade!
    const entryHood = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.13, 0.105), ductMat);
    entryHood.position.set(facadeX + inward * 0.045, y + 1.42, ductZ);
    parent.add(entryHood);
    // Mounting saddle clamps securing the slim-duct to the concrete/brick wall
    for (const dy of [0.55, 1.05]) {
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.028, 0.096), this.lib.materials.darkMetal);
      clamp.position.set(facadeX + inward * 0.038, y + dy, ductZ);
      parent.add(clamp);
    }
  }

  /**
   * Adds authentic Tokyo exterior utilities (Electric Meter, Gas Meter, Mailboxes, Address Plate,
   * Security Camera, Wall Exhaust Fan, Commercial Exhaust Duct, Weathered Posters) cleanly to a building!
   */
  addBuildingUtilities(parent, { side, facadeX, zMin, zMax, height, identity, isHeroZone = true, idx = 0 }) {
    const inward = -side;
    const faceRot = side === -1 ? Math.PI / 2 : -Math.PI / 2;

    // 1. Rainwater downpipe at building corner
    this.addRainwaterDownpipe(parent, { side, facadeX, z: zMin + 0.26, height });

    if (!isHeroZone) return;

    // 2. Electric meter & conduit near building edge
    const em = this.lib.cloneArchPart('ElectricMeter');
    if (em) {
      em.position.set(facadeX + inward * 0.02, 1.88, zMax - 0.34);
      em.rotation.y = faceRot;
      parent.add(em);
    }

    // 3. Green Tokyo Municipal Block Address Plate ("杉並区 高円寺南 3-24-8")
    const plateTex = this.assets.getBuildingTexture(`addr_plate_${(idx % 3) + 1}.jpg`);
    if (plateTex) {
      const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.34, metalness: 0.45 });
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.24, 0.16), plateMat);
      plate.position.set(facadeX + inward * 0.014, 2.38, zMax - 0.34);
      parent.add(plate);
    }

    // 4. Identity-specific authentic mechanical utilities!
    if (identity === 'ramen' || identity === 'izakaya') {
      // Galvanized commercial kitchen exhaust duct rising up side edge!
      const duct = this.lib.cloneArchPart('ExhaustDuctHood');
      if (duct) {
        duct.position.set(facadeX + inward * 0.02, 2.95, zMin + 0.56);
        duct.rotation.y = faceRot;
        parent.add(duct);
      }
      // Small wall-mounted security camera under upper eave
      const cam = this.lib.cloneArchPart('SecurityCamera');
      if (cam) {
        cam.position.set(facadeX + inward * 0.02, 3.35, zMax - 0.52);
        cam.rotation.y = faceRot + (side === -1 ? -0.35 : 0.35);
        parent.add(cam);
      }
    } else if (identity === 'apartment' || identity === 'mixedUse') {
      // Residential gas meter + 4-slot brushed steel apartment mailbox bank!
      const gm = this.lib.cloneArchPart('GasMeter');
      if (gm) {
        gm.position.set(facadeX + inward * 0.02, 1.42, zMin + 0.62);
        gm.rotation.y = faceRot;
        parent.add(gm);
      }
      const mb = this.lib.cloneArchPart('MailboxBank');
      if (mb) {
        mb.position.set(facadeX + inward * 0.02, 1.38, zMax - 0.85);
        mb.rotation.y = faceRot;
        parent.add(mb);
      }
    } else if (identity === 'closedShop') {
      // Weathered neighborhood notice poster & wall exhaust vent louver!
      const pTex = this.assets.getBuildingTexture(idx % 2 === 0 ? 'poster_notice.jpg' : 'poster_beer.jpg');
      if (pTex) {
        const poster = new THREE.Mesh(
          new THREE.PlaneGeometry(0.46, 0.68),
          new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.62 })
        );
        poster.rotation.y = faceRot;
        poster.position.set(facadeX + inward * 0.02, 1.62, zMax - 0.72);
        parent.add(poster);
      }
      const vent = this.lib.cloneArchPart('WallExhaustFan');
      if (vent) {
        vent.position.set(facadeX + inward * 0.02, 3.55, (zMin + zMax) * 0.5);
        vent.rotation.y = faceRot;
        parent.add(vent);
      }
    }
  }
}
