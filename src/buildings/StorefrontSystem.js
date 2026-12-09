import * as THREE from 'three/webgpu';
import { createVendingCabinetMaterial } from '../road/SidewalkMaterial.js';
import { createBacklitSignMaterial } from './materials/SignAndPropMaterials.js';

const _sharedSignFrameMats = new Map();
const _sharedSignTrimMat = new THREE.MeshPhysicalMaterial({
  color: 0x383b40, roughness: 0.38, metalness: 0.82, clearcoat: 0.25, clearcoatRoughness: 0.22
});
const _sharedSignConduitMat = new THREE.MeshStandardMaterial({ color: 0x4c5156, roughness: 0.46, metalness: 0.78 });

/**
 * Helper: Ultra-Realistic 3D Extruded Aluminum Illuminated Japanese Wall Lightbox / Blade Sign
 * Features:
 *  - Recessed backlit acrylic face using TSL fluorescent tube banding + perimeter vignette + wet clearcoat
 *  - 4 separate 3D beveled anodized aluminum perimeter bezel rails overhanging the acrylic face
 *  - Top overhanging steel rain-drip cap flashing + rear galvanized electrical conduit & junction box!
 */
export function createSignBox(tex, width, height, depth, {
  emissiveColor = 0xffffff,
  emissiveIntensity = 1.2,
  frameColor = 0x22201e,
  doubleSided = false,
  wetnessUniforms = null
} = {}) {
  const group = new THREE.Group();
  let frameMat = _sharedSignFrameMats.get(frameColor);
  if (!frameMat) {
    frameMat = new THREE.MeshPhysicalMaterial({
      color: frameColor, roughness: 0.44, metalness: 0.64, clearcoat: 0.24, clearcoatRoughness: 0.26
    });
    _sharedSignFrameMats.set(frameColor, frameMat);
  }

  const faceMat = createBacklitSignMaterial(tex, wetnessUniforms, {
    emissiveColor,
    emissiveIntensity,
    verticalTubes: height > width * 1.35
  });

  // 1. Main sheet-metal sign cabinet enclosure
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), frameMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 2. Top overhanging rain-drip cap flashing (sheds Tokyo rain cleanly past the acrylic face!)
  const dripCap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.022, depth + 0.055), _sharedSignTrimMat);
  dripCap.position.set(0, height * 0.5 + 0.011, doubleSided ? 0 : 0.02);
  group.add(dripCap);

  // Helper to stamp a recessed acrylic face framed by 4 protruding 3D aluminum bezel rails!
  const rimT = Math.min(0.036, Math.min(width, height) * 0.065);
  const rimD = 0.024;
  const addFramedFace = (zSign) => {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(width - rimT * 1.6, height - rimT * 1.6), faceMat);
    face.position.z = zSign * (depth * 0.5 + 0.004);
    if (zSign < 0) face.rotation.y = Math.PI;
    group.add(face);

    const railZ = zSign * (depth * 0.5 + rimD * 0.42);
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(width + 0.008, rimT, rimD), _sharedSignTrimMat);
    railTop.position.set(0, height * 0.5 - rimT * 0.45, railZ);
    group.add(railTop);
    const railBot = new THREE.Mesh(new THREE.BoxGeometry(width + 0.008, rimT, rimD), _sharedSignTrimMat);
    railBot.position.set(0, -height * 0.5 + rimT * 0.45, railZ);
    group.add(railBot);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(rimT, height - rimT * 1.6, rimD), _sharedSignTrimMat);
    railL.position.set(-width * 0.5 + rimT * 0.45, 0, railZ);
    group.add(railL);
    const railR = new THREE.Mesh(new THREE.BoxGeometry(rimT, height - rimT * 1.6, rimD), _sharedSignTrimMat);
    railR.position.set(width * 0.5 - rimT * 0.45, 0, railZ);
    group.add(railR);
  };

  addFramedFace(+1);
  if (doubleSided) {
    addFramedFace(-1);
  } else {
    // Wall-mounted electrical junction box & galvanized power conduit stub tucked cleanly on top edge!
    const jBox = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.055, 0.055), _sharedSignConduitMat);
    jBox.position.set(-width * 0.34, height * 0.5 + 0.036, -depth * 0.25);
    group.add(jBox);
    const cond = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.22, 6), _sharedSignConduitMat);
    cond.rotation.x = Math.PI / 2;
    cond.position.set(-width * 0.34, height * 0.5 + 0.038, -depth * 0.5 - 0.08);
    group.add(cond);
  }
  return group;
}

/**
 * Helper: Detailed Japanese Storefront Awning with structural steel support struts, wall mounting plates & front gutter lip
 */
function createDetailedAwning(width, projection, drop, material, frameMat, { curved = false } = {}) {
  const group = new THREE.Group();

  if (curved) {
    const segs = 10;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0, drop);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * (Math.PI * 0.5);
      shape.lineTo(Math.sin(a) * projection, Math.cos(a) * drop);
    }
    shape.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 });
    geo.translate(0, 0, -width * 0.5);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  } else {
    const slopeLen = Math.hypot(projection, drop);
    const slopeAng = Math.atan2(drop, projection);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.046, width), material);
    roof.position.set(projection * 0.5, drop * 0.5, 0);
    roof.rotation.z = -slopeAng;
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);

    // Front valance / rain drip channel
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.16, width), material);
    lip.position.set(projection, -0.06, 0);
    lip.castShadow = true;
    group.add(lip);

    // Structural diagonal steel support brackets & wall mounting plates!
    const numBrackets = Math.max(2, Math.round(width / 2.2) + 1);
    for (let i = 0; i < numBrackets; i++) {
      const bz = -width * 0.46 + (i / (numBrackets - 1)) * (width * 0.92);
      const wallPlate = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.34, 0.055), frameMat);
      wallPlate.position.set(0.014, -0.14, bz);
      group.add(wallPlate);
      const horizStrut = new THREE.Mesh(new THREE.BoxGeometry(projection * 0.94, 0.032, 0.032), frameMat);
      horizStrut.position.set(projection * 0.47, 0.02, bz);
      group.add(horizStrut);
      const diagBrace = new THREE.Mesh(new THREE.BoxGeometry(projection * 0.72, 0.026, 0.026), frameMat);
      diagBrace.position.set(projection * 0.32, -0.14, bz);
      diagBrace.rotation.z = 0.46;
      group.add(diagBrace);
    }
  }
  return group;
}

/**
 * StorefrontSystem — Authors all high-detail ground-floor Japanese businesses:
 *  - Hero Ramen Shop ("暁") with individual vertical timber slats, 3D folded noren, upright lantern, full 3D interior
 *  - Real 3D interlocking corrugated steel Roller Shutters (25 beveled slats + guide rails + lock/handles!)
 *  - Dual Hero Vending Machines with crisp 3D beverage cans & bottles
 *  - Midground Yakitori Izakaya ("とり八") with curved kawara tiled hisashi eave + 4 crimson lanterns + 3D bar interior
 *  - Narrow Neighborhood Bar ("Bar 宵待草"), Corner Liquor/Convenience Shop ("鈴木商店"), Gyoza, Soba & Closed Family Shops
 */
export class StorefrontSystem {
  constructor(worldScene, assetManager, archLib, interiorSystem, lighting, sharedWetnessUniforms) {
    this.world = worldScene;
    this.assets = assetManager;
    this.lib = archLib;
    this.interiors = interiorSystem;
    this.lighting = lighting;
    this.sharedU = sharedWetnessUniforms;
  }

  placeChochinLantern(parent, texFile, pos, { glowColor = 0xffc676, intensity = 1.55, scale = 1.0, rotY = 0 } = {}) {
    const lantern = this.assets.getModelPart('chochin_lantern', 'ChochinLantern')
      || this.assets.getModelPart('ramen_interior_kit', 'ChochinLantern');
    if (!lantern) return null;
    const paperMat = this.lib.createLanternMat(texFile, glowColor, intensity);
    lantern.traverse((ch) => {
      if (!ch.isMesh) return;
      const mn = ch.material ? (ch.material.name || '') : '';
      if (ch.name.includes('Chochin_Body') || mn.includes('Lantern_Paper')) {
        ch.material = paperMat;
        ch.castShadow = false;
      } else if (mn.includes('Lantern_BlackCap')) {
        ch.material = this.lib.materials.lanternLacquer;
      } else if (mn.includes('Lantern_BrassRing')) {
        ch.material = this.lib.materials.lanternBrass;
      } else if (mn.includes('Lantern_RainDome')) {
        ch.material = this.lib.materials.lanternRainDome;
        ch.castShadow = false;
      } else if (mn.includes('Lantern_IronBail')) {
        ch.material = this.lib.materials.darkMetal;
      }
    });
    lantern.position.copy(pos);
    lantern.scale.setScalar(scale);
    lantern.rotation.y = rotY;
    lantern.userData.noBatch = true;
    parent.add(lantern);

    // Braided electrical cord + ceramic eave ceiling rosette connecting lantern cleanly up into the soffit!
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.36, 6), this.lib.materials.darkMetal);
    cord.position.set(pos.x, pos.y + 0.54, pos.z);
    parent.add(cord);
    const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.036, 0.022, 12), this.lib.materials.lanternLacquer);
    rosette.position.set(pos.x, pos.y + 0.71, pos.z);
    parent.add(rosette);

    const phase = pos.z * 0.9 + pos.x * 1.4;
    this.world.updatables.push((t, wind) => {
      const amp = 0.016 + wind * 0.042;
      lantern.rotation.z = Math.sin(t * 1.55 + phase) * amp;
      lantern.rotation.x = Math.cos(t * 1.15 + phase * 1.3) * amp * 0.45;
    });
    return lantern;
  }

  placeVendingMachine(parent, { x, z, rotY = Math.PI / 2, bodyColor = 0xe6e8ea, displayTex = 'vm_display_white.jpg', isHero = false }) {
    const vm = this.assets.getModelPart('vending_machine');
    if (!vm) return null;

    const isBlueVariant = displayTex.includes('blue') || bodyColor === 0x1e4ea8 || bodyColor === 0xc82b24;
    const concretePBR = this.assets.pbrSets.get('brushed_concrete_03|1x1');

    // Weathered satin-enameled metal cabinet with bottom sidewalk splash grime & wet clearcoat!
    const bodyMat = concretePBR
      ? createVendingCabinetMaterial(concretePBR, this.sharedU, bodyColor)
      : new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(bodyColor),
          roughness: 0.38,
          metalness: 0.28,
          clearcoat: 0.35,
          clearcoatRoughness: 0.22,
          envMapIntensity: 0.68
        });

    // Crisp illuminated showcase backplane — balanced HDR luminance so 3D bottles & ¥130-¥160 price tags never blow out!
    const showcaseTex = this.assets.getVendingTexture(isBlueVariant ? 'vm_showcase_blue.jpg' : 'vm_showcase_white.jpg');
    const dispMat = new THREE.MeshStandardMaterial({
      map: showcaseTex,
      emissiveMap: showcaseTex,
      emissive: new THREE.Color(isBlueVariant ? 0xb8d8f6 : 0xd8e8f8),
      emissiveIntensity: 0.34,
      roughness: 0.32,
      metalness: 0.04
    });

    // Lower promotional graphic plate (white: 災害救援自販機 / Koenji address; blue: REFRESH & COFFEE!)
    const promoTex = this.assets.getVendingTexture(isBlueVariant ? 'vm_promo_blue.jpg' : 'vm_promo_white.jpg');
    const promoMat = new THREE.MeshPhysicalMaterial({
      map: promoTex,
      roughness: 0.36,
      metalness: 0.06,
      clearcoat: 0.24,
      clearcoatRoughness: 0.24
    });

    // Shared high-realism metallic, rubber, glass, LED & button materials (reused across all vending machines for 1-draw batching!)
    if (!this._vmShared) {
      this._vmShared = {
        vmGlassMat: new THREE.MeshPhysicalMaterial({
          color: 0xdcebf8, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.14, ior: 1.50, reflectivity: 0.55, depthWrite: false
        }),
        trimMat:    new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.42, metalness: 0.72 }),
        chromeMat:  new THREE.MeshPhysicalMaterial({ color: 0xbac0c8, roughness: 0.20, metalness: 0.92, clearcoat: 0.25 }),
        rubberMat:  new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.86, metalness: 0.02 }),
        darkIntMat: new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.88, metalness: 0.08 }),
        ledBarMat:  new THREE.MeshStandardMaterial({ color: 0xf4f9ff, emissive: 0xe6f2ff, emissiveIntensity: 1.75, roughness: 0.12 }),
        btnColdMat: new THREE.MeshStandardMaterial({ color: 0x1874e8, emissive: 0x2498ff, emissiveIntensity: 1.65, roughness: 0.18 }),
        btnHotMat:  new THREE.MeshStandardMaterial({ color: 0xe8321c, emissive: 0xff4622, emissiveIntensity: 1.65, roughness: 0.18 }),
        btnSoldMat: new THREE.MeshStandardMaterial({ color: 0xff220c, emissive: 0xff2a10, emissiveIntensity: 2.2, roughness: 0.16 }),
        icGlowMat:  new THREE.MeshStandardMaterial({ color: 0x2682f2, emissive: 0x3ba6ff, emissiveIntensity: 1.5, roughness: 0.18 }),
        grnLedMat:  new THREE.MeshStandardMaterial({ color: 0x1ee656, emissive: 0x26ff66, emissiveIntensity: 2.0, roughness: 0.16 }),
        drinkMat:   new THREE.MeshPhysicalMaterial({
          map: this.assets.getVendingTexture('drink_labels.jpg'),
          emissiveMap: this.assets.getVendingTexture('drink_labels.jpg'),
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.36,
          roughness: 0.24, metalness: 0.12, clearcoat: 0.52, clearcoatRoughness: 0.16, envMapIntensity: 0.65
        }),
        consoleMat: new THREE.MeshStandardMaterial({
          map: this.assets.getVendingTexture('vm_console_panel.jpg'),
          emissiveMap: this.assets.getVendingTexture('vm_console_panel.jpg'),
          emissive: new THREE.Color(0xcce0ff),
          emissiveIntensity: 0.34,
          roughness: 0.28, metalness: 0.12
        })
      };
    }
    const {
      vmGlassMat, trimMat, chromeMat, rubberMat, darkIntMat,
      ledBarMat, btnColdMat, btnHotMat, btnSoldMat, icGlowMat, grnLedMat, drinkMat, consoleMat
    } = this._vmShared;

    vm.traverse((ch) => {
      if (!ch.isMesh || !ch.material) return;
      const mn = ch.material.name || '';
      if (mn.includes('VM_Body')) ch.material = bodyMat;
      else if (mn.includes('VM_DisplayBack') || ch.name.includes('DisplayBackplane')) ch.material = dispMat;
      else if (mn.includes('VM_DrinkAtlas')) ch.material = drinkMat;
      else if (mn.includes('VM_ConsolePanel') || ch.name.includes('ConsoleFace')) ch.material = consoleMat;
      else if (mn.includes('VM_PromoPanel') || ch.name.includes('PromoFace')) ch.material = promoMat;
      else if (mn.includes('VM_ShelfLightBar')) { ch.material = ledBarMat; ch.castShadow = false; }
      else if (mn.includes('VM_Glass')) { ch.material = vmGlassMat; ch.castShadow = false; }
      else if (mn.includes('VM_Trim')) ch.material = trimMat;
      else if (mn.includes('VM_Chrome')) ch.material = chromeMat;
      else if (mn.includes('VM_Rubber')) ch.material = rubberMat;
      else if (mn.includes('VM_DarkInterior')) ch.material = darkIntMat;
      else if (mn.includes('VM_BtnSoldOut')) ch.material = btnSoldMat;
      else if (mn.includes('VM_BtnCold')) ch.material = btnColdMat;
      else if (mn.includes('VM_BtnHot')) ch.material = btnHotMat;
      else if (mn.includes('VM_GreenArrow')) ch.material = grnLedMat;
      else if (mn.includes('VM_ICReader')) ch.material = icGlowMat;
    });

    // Seat vending machine rubber feet solidly onto our beveled concrete sidewalk top (~0.034m)!
    vm.position.set(x, 0.034, z);
    vm.rotation.y = rotY;
    parent.add(vm);

    this.world.addCollider(x - 0.52, x + 0.52, z - 0.54, z + 0.54);
    this.lighting.addContactShadow(x, z, 1.38, 1.38, 0.74);

    if (isHero) {
      const fx = Math.sin(rotY);
      const fz = Math.cos(rotY);
      // Place vending spill light 0.95m in front so it illuminates sidewalk & wet road without blowing out the glass!
      this.lighting.addVendingLight(x + fx * 0.95, 1.42, z + fz * 0.95, {
        color: isBlueVariant ? 0xcce8ff : 0xe2f2ff,
        intensity: 3.4,
        distance: 10.5
      });
      this.world.addAudioAnchor('vending', new THREE.Vector3(x, 1.0, z));
    }
    return vm;
  }

  /**
   * Builds a genuine 3D interlocking corrugated steel roller shutter scaled cleanly to bay width
   * (uses real 25-slat Blender `RollerShutter3D` for nearby hero/mid buildings, optimized normal-mapped shutter far away!).
   */
  placeRollerShutter(parent, { side, facadeX, zCenter, width, rusted = false, detailed = true }) {
    const faceRot = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    const inward = -side;

    if (detailed) {
      const sh = this.lib.cloneArchPart('RollerShutter3D', { shutterVariant: rusted ? 'rusted' : 'clean' });
      if (sh) {
        sh.scale.set(width / 3.12, 1.02, 1.0);
        sh.rotation.y = faceRot;
        sh.position.set(facadeX - inward * 0.02, 0.035, zCenter);
        parent.add(sh);
        return sh;
      }
    }

    const fallback = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 2.58, width),
      rusted ? this.lib.materials.shutterRusted : this.lib.materials.shutterClean
    );
    fallback.position.set(facadeX - inward * 0.04, 1.32, zCenter);
    fallback.receiveShadow = true;
    parent.add(fallback);
    return fallback;
  }

  /**
   * HERO BUILDING D: Traditional Ramen Restaurant ("自家製麺 中華そば 暁") — z = -2.2 to -6.6
   */
  buildHeroRamenStorefront(parent) {
    const g = new THREE.Group();
    g.name = 'HeroRamenStorefront3D';
    const facadeX = -3.35;
    const zStart = -2.2;
    const zEnd = -6.6;
    const zMid = (zStart + zEnd) * 0.5;

    const darkW = this.lib.materials.darkWood;
    const warmW = this.lib.materials.warmWood;

    // 1. Complete walk-up 3D interior room (counter, stools, bowls, sake, kitchen hood, chef silhouette!)
    this.interiors.buildHeroRamenInterior(g, { facadeX, zStart, zEnd });

    // 2. Individually modeled vertical Japanese timber fascia slats on left & right storefront piers!
    for (let i = 0; i < 9; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.055, 2.74, 0.088), darkW);
      slat.position.set(facadeX + 0.06, 1.40, -2.28 - i * 0.102);
      slat.castShadow = true;
      slat.receiveShadow = true;
      g.add(slat);
    }
    const pierBackL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.75, 0.96), darkW);
    pierBackL.position.set(facadeX - 0.08, 1.40, -2.68);
    g.add(pierBackL);

    for (let i = 0; i < 5; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.055, 2.74, 0.092), darkW);
      slat.position.set(facadeX + 0.06, 1.40, -6.14 - i * 0.105);
      slat.castShadow = true;
      g.add(slat);
    }
    const pierBackR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.75, 0.54), darkW);
    pierBackR.position.set(facadeX - 0.08, 1.40, -6.34);
    g.add(pierBackR);

    // Heavy beveled horizontal structural lintel beam & raised timber entrance threshold + wet mat
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.58, 4.44), darkW);
    lintel.position.set(facadeX, 2.48, zMid);
    g.add(lintel);

    const threshold = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 3.0), this.lib.materials.darkConcrete);
    threshold.position.set(facadeX + 0.05, 0.035, -4.58);
    g.add(threshold);

    const matRubber = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.014, 1.15), new THREE.MeshStandardMaterial({ color: 0x161618, roughness: 0.85 }));
    matRubber.position.set(facadeX + 0.36, 0.042, -4.58);
    g.add(matRubber);

    // Glowing recessed menu display cabinet on left pier + wooden "営業中" (Open) hanging door plaque!
    const menuBox = createSignBox(this.assets.getSignage('aframe_ramen.jpg'), 0.66, 0.88, 0.14, {
      emissiveColor: 0xffd7a0,
      emissiveIntensity: 0.70,
      frameColor: 0x2b1a0e,
      wetnessUniforms: this.sharedU
    });
    menuBox.rotation.y = Math.PI / 2;
    menuBox.position.set(facadeX + 0.15, 1.48, -2.68);
    g.add(menuBox);

    const openTex = this.assets.getBuildingTexture('plaque_open.jpg');
    if (openTex) {
      const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.36, 0.16), new THREE.MeshStandardMaterial({ map: openTex, roughness: 0.58 }));
      plaque.position.set(facadeX + 0.11, 1.56, -6.28);
      g.add(plaque);
    }

    // 3. Three beveled Blender Wooden Sliding Doors with warm condensation-beaded TSL restaurant glass!
    [-3.65, -4.60, -5.56].forEach((dz, idx) => {
      const door = this.assets.getModelPart('ramen_interior_kit', 'SlidingDoorPanel');
      if (!door) return;
      door.traverse((ch) => {
        if (!ch.isMesh || !ch.material) return;
        if (ch.material.name.includes('Shop_Glass')) { ch.material = this.lib.materials.glassRestaurant; ch.castShadow = false; }
        else if (ch.material.name.includes('Shop_DarkWood')) ch.material = darkW;
        else if (ch.material.name.includes('Shop_WarmWood')) ch.material = warmW;
      });
      door.position.set(facadeX + (idx === 1 ? -0.07 : 0.0), 0.05, dz + (idx === 1 ? 0.14 : 0.0));
      door.rotation.y = Math.PI / 2;
      g.add(door);
    });

    // 4. Genuine 3D Folded Fabric Noren Curtain ("中華そば") with 4 separate split cloth panels & bamboo rod loops!
    const noren3D = this.lib.cloneArchPart('NorenCloth3D');
    if (noren3D) {
      noren3D.position.set(facadeX + 0.24, 2.08, -4.58);
      noren3D.rotation.y = Math.PI / 2;
      g.add(noren3D);
    }

    // 5. Twin warm milk-glass storefront globe ceiling lights
    for (const gz of [-3.65, -4.85]) {
      const gl = this.assets.getModelPart('ramen_interior_kit', 'RoundGlobeLamp');
      if (gl) {
        gl.traverse((ch) => {
          if (ch.isMesh && ch.material && ch.material.name.includes('Globe_MilkGlass')) {
            ch.material = new THREE.MeshStandardMaterial({ color: 0xfff0d2, emissive: 0xffbe68, emissiveIntensity: 5.2, roughness: 0.12 });
          }
        });
        gl.position.set(facadeX + 0.42, 2.48, gz);
        g.add(gl);
      }
    }

    // 6. Weathered corrugated steel awning canopy with bolted diagonal steel struts + rain shelter
    const ramenAwning = createDetailedAwning(4.5, 1.06, 0.44, this.lib.materials.corrugatedAwning, this.lib.materials.rustMetal, { curved: false });
    ramenAwning.position.set(facadeX, 2.66, zMid);
    g.add(ramenAwning);
    this.world.addShelter(-3.5, -2.20, zEnd, zStart, 2.95);
    this.world.addAudioAnchor('awning', new THREE.Vector3(-2.65, 2.75, zMid));
    this.world.addAudioAnchor('restaurant', new THREE.Vector3(-3.8, 1.4, zMid));

    // 7. Upright Ribbed Paper Lantern ("ラーメン") + Hero Wood-Framed Calligraphy Sign ("暁") + Twin Gooseneck Spotlights!
    this.placeChochinLantern(g, 'lantern_ramen.jpg', new THREE.Vector3(facadeX + 0.72, 2.04, -5.68), {
      glowColor: 0xffc676, intensity: 1.48, scale: 1.06, rotY: Math.PI * 0.42
    });

    const heroSign = createSignBox(this.assets.getSignage('sign_ramen_hero.jpg'), 1.28, 1.26, 0.16, {
      emissiveColor: 0xffd292, emissiveIntensity: 0.62, frameColor: 0x261a12, wetnessUniforms: this.sharedU
    });
    heroSign.rotation.y = Math.PI / 2;
    heroSign.position.set(facadeX + 0.14, 3.84, -4.15);
    g.add(heroSign);

    const tinyBulbMat = new THREE.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffc87a, emissiveIntensity: 5.8 });
    for (const sz of [-3.78, -4.52]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 8), this.lib.materials.darkMetal);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(facadeX + 0.36, 4.56, sz);
      g.add(arm);
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.09, 12), this.lib.materials.darkMetal);
      hood.position.set(facadeX + 0.62, 4.51, sz);
      hood.rotation.z = 0.45;
      g.add(hood);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), tinyBulbMat);
      bulb.position.set(facadeX + 0.59, 4.46, sz);
      g.add(bulb);
    }

    // 8. Sidewalk umbrella stand & folding wooden A-frame menu board
    const uStand = this.assets.getModelPart('props_kit', 'UmbrellaStand');
    if (uStand) {
      uStand.position.set(facadeX + 0.42, 0.045, -2.72);
      uStand.rotation.y = Math.PI / 2;
      g.add(uStand);
      this.lighting.addContactShadow(facadeX + 0.42, -2.72, 0.58, 0.42, 0.6);
    }
    const aframe = this.assets.getModelPart('props_kit', 'AFrameSign');
    if (aframe) {
      const afMat = new THREE.MeshStandardMaterial({ map: this.assets.getSignage('aframe_ramen.jpg'), roughness: 0.38 });
      aframe.traverse((ch) => {
        if (ch.isMesh && ch.material && ch.material.name.includes('Prop_SignPanel')) ch.material = afMat;
      });
      aframe.position.set(facadeX + 0.68, 0.04, -6.12);
      aframe.rotation.y = Math.PI * 0.32;
      g.add(aframe);
      this.lighting.addContactShadow(facadeX + 0.68, -6.12, 0.72, 0.72, 0.65);
      this.world.addCollider(facadeX + 0.38, facadeX + 0.98, -6.42, -5.82);
    }

    // Physically calibrated 2400–2700K warm amber restaurant illumination
    // Single-face SpotLight shadow aimed out doorway onto sidewalk & road (6x faster than cubemap PointLight shadow!)
    this.lighting.addStorefrontLight(-4.65, 2.15, -4.45, { color: 0xffa448, intensity: 18.0, distance: 12.0, decay: 1.55 });
    this.lighting.addStorefrontSpotLight(-2.68, 2.34, -4.55, 0.95, 0.0, -4.55, {
      color: 0xffa64e, intensity: 22.0, distance: 15.5, angle: Math.PI * 0.46, penumbra: 0.82, decay: 1.55, castShadow: true
    });
    this.lighting.addStorefrontLight(-2.52, 2.02, -5.68, { color: 0xff9a40, intensity: 6.2, distance: 8.5, decay: 1.75 });
    this.lighting.addStorefrontLight(-2.58, 4.18, -4.15, { color: 0xffbe74, intensity: 4.5, distance: 7.5, decay: 1.85 });
    this.world.addCollider(-8.0, -3.22, -6.6, -2.2);

    parent.add(g);
    return g;
  }

  /**
   * Builds ALL hero foreground, midground & far neighborhood storefronts along both sides of the street!
   */
  buildAllStorefronts(parent) {
    const g = new THREE.Group();
    g.name = 'AllStorefronts';

    // 1. FOREGROUND LEFT CLOSED RETAIL SHOP (Building B — z = +4.6 to -2.2)
    // Real 3D 25-slat interlocking metal RollerShutter3D + recessed Steel ServiceDoorMetal + curved vinyl awning!
    this.placeRollerShutter(g, { side: -1, facadeX: -3.34, zCenter: 1.45, width: 4.35, rusted: false, detailed: true });
    const sideDoor = this.lib.cloneArchPart('ServiceDoorMetal');
    if (sideDoor) {
      sideDoor.rotation.y = Math.PI / 2;
      sideDoor.position.set(-3.36, 0.04, -1.48);
      g.add(sideDoor);
    }
    const closedPlaqueTex = this.assets.getBuildingTexture('plaque_closed.jpg');
    if (closedPlaqueTex) {
      const cp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.34, 0.15), new THREE.MeshStandardMaterial({ map: closedPlaqueTex, roughness: 0.62 }));
      cp.position.set(-3.30, 1.54, -1.12);
      g.add(cp);
    }
    const aw0 = createDetailedAwning(5.6, 1.08, 0.72, this.lib.materials.awningBrown, this.lib.materials.rustMetal, { curved: true });
    aw0.position.set(-3.34, 2.52, 0.85);
    g.add(aw0);
    this.world.addShelter(-3.5, -2.18, -2.05, 3.75, 2.95);
    this.world.addAudioAnchor('awning', new THREE.Vector3(-2.65, 2.75, 0.4));

    // 2. HERO RAMEN SHOP (Building D — z = -2.2 to -6.6)
    this.buildHeroRamenStorefront(g);

    // 3. NARROW 3D SHUTTER + DUAL HERO VENDING MACHINES (z = -6.6 to -10.9)
    this.placeRollerShutter(g, { side: -1, facadeX: -3.34, zCenter: -7.52, width: 1.85, rusted: false, detailed: true });
    const redAw = createDetailedAwning(2.05, 0.85, 0.42, this.lib.materials.awningRed, this.lib.materials.rustMetal);
    redAw.position.set(-3.34, 2.66, -7.52);
    g.add(redAw);
    this.world.addShelter(-3.5, -2.4, -8.55, -6.5, 2.95);

    this.placeVendingMachine(g, { x: -2.98, z: -8.92, rotY: Math.PI / 2, bodyColor: 0xe6e8ea, displayTex: 'vm_display_white.jpg', isHero: true });
    this.placeVendingMachine(g, { x: -2.98, z: -9.90, rotY: Math.PI / 2, bodyColor: 0x1e4ea8, displayTex: 'vm_display_blue.jpg', isHero: false });
    // Ultra-realistic Japanese vending-machine recycling box (real 3D recessed can & PET bottle chutes + sorting decal!)
    const vBin = this.assets.getModelPart('poles_and_bins', 'VendingRecycleBin');
    if (vBin) {
      const rTex = this.assets.getPropTexture('bin_recycle_front.jpg');
      const vBlueMat = new THREE.MeshPhysicalMaterial({ color: 0x1c4796, roughness: 0.34, metalness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.26 });
      const vWhiteMat = new THREE.MeshPhysicalMaterial({ color: 0xcfd4d8, roughness: 0.36, metalness: 0.22, clearcoat: 0.35, clearcoatRoughness: 0.26 });
      const rLabelMat = new THREE.MeshStandardMaterial({ map: rTex, roughness: 0.38, metalness: 0.0 });
      vBin.traverse((c) => {
        if (!c.isMesh || !c.material) return;
        const mn = c.material.name || '';
        if (mn.includes('Bin_VendingBlue')) c.material = vBlueMat;
        else if (mn.includes('Bin_VendingWhite')) c.material = vWhiteMat;
        else if (mn.includes('Bin_VendingLabel')) c.material = rLabelMat;
      });
      vBin.position.set(-2.98, 0.036, -10.62);
      vBin.rotation.y = Math.PI / 2;
      g.add(vBin);
      this.lighting.addContactShadow(-2.98, -10.62, 0.65, 0.60, 0.66);
      this.world.addCollider(-3.26, -2.70, -10.90, -10.34);
    }

    // 4. BUILDING A: MIDGROUND LEFT TRADITIONAL YAKITORI IZAKAYA ("炭火焼鳥 とり八" — z = -11.8 to -17.4)
    {
      const fx = -3.38;
      const zMid = -14.6;
      // Full 3D interior bar counter, sake bottles, stools & pendants visible behind wooden doors!
      this.interiors.buildShopInterior3D(g, { side: -1, facadeX: fx, zCenter: zMid, width: 5.2, style: 'izakaya' });
      for (let i = 0; i < 4; i++) {
        const dr = this.assets.getModelPart('ramen_interior_kit', 'SlidingDoorPanel');
        if (dr) {
          dr.traverse((c) => {
            if (c.isMesh && c.material && c.material.name.includes('Shop_Glass')) { c.material = this.lib.materials.glassRestaurant; c.castShadow = false; }
            else if (c.isMesh && c.material && c.material.name.includes('Shop_DarkWood')) c.material = this.lib.materials.darkWood;
          });
          dr.position.set(fx, 0.045, -12.6 - i * 1.12);
          dr.rotation.y = Math.PI / 2;
          g.add(dr);
        }
      }
      // Traditional Japanese sloped Kawara clay-tiled Hisashi eave roof!
      const hisashi = this.lib.cloneArchPart('TiledHisashiEave');
      if (hisashi) {
        hisashi.scale.set(5.55 / 3.64, 1.0, 1.12);
        hisashi.rotation.y = Math.PI / 2;
        hisashi.position.set(fx, 2.74, zMid);
        g.add(hisashi);
      }
      this.world.addShelter(-3.6, -2.3, -17.4, -11.8, 2.95);
      this.world.addAudioAnchor('restaurant', new THREE.Vector3(-3.6, 1.4, zMid));

      [-12.6, -13.85, -15.1, -16.35].forEach((lz, i) => {
        this.placeChochinLantern(g, i % 2 === 0 ? 'lantern_yakitori.jpg' : 'lantern_izakaya.jpg',
          new THREE.Vector3(fx + 0.72, 2.12, lz), { glowColor: 0xff6228, intensity: 1.85, scale: 0.92, rotY: Math.PI * 0.45 });
      });

      const hSign = createSignBox(this.assets.getSignage('hsign_yakitori.jpg'), 3.6, 0.86, 0.16, {
        emissiveColor: 0xffc27e, emissiveIntensity: 0.88, wetnessUniforms: this.sharedU
      });
      hSign.rotation.y = Math.PI / 2;
      hSign.position.set(fx + 0.14, 3.60, zMid);
      g.add(hSign);

      const vSign = createSignBox(this.assets.getSignage('vsign_yakitori.jpg'), 0.68, 2.05, 0.22, {
        emissiveColor: 0xff944a, emissiveIntensity: 1.35, doubleSided: true, wetnessUniforms: this.sharedU
      });
      vSign.position.set(fx + 0.64, 5.45, -16.75);
      g.add(vSign);
      for (const by of [4.72, 6.18]) {
        const wallFlange = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.24, 0.16), this.lib.materials.rustMetal);
        wallFlange.position.set(fx + 0.02, by, -16.75);
        g.add(wallFlange);
        const brk = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, 0.055), this.lib.materials.galvanized);
        brk.position.set(fx + 0.22, by, -16.75);
        g.add(brk);
        const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.032, 0.032), this.lib.materials.rustMetal);
        gusset.position.set(fx + 0.14, by - 0.10, -16.75);
        gusset.rotation.z = 0.62;
        g.add(gusset);
      }

      const stand = createSignBox(this.assets.getSignage('stand_izakaya.jpg'), 0.54, 0.94, 0.22, {
        emissiveColor: 0xffe4cc, emissiveIntensity: 0.68, doubleSided: true, wetnessUniforms: this.sharedU
      });
      stand.position.set(-2.55, 0.56, -16.65);
      stand.rotation.y = 0.22;
      g.add(stand);
      this.lighting.addContactShadow(-2.55, -16.65, 0.72, 0.65, 0.68);
      this.world.addCollider(-2.85, -2.25, -16.95, -16.35);

      this.lighting.addStorefrontLight(-2.25, 2.25, -14.2, { color: 0xff7b34, intensity: 19.0, distance: 16.0, decay: 1.55 });
      this.lighting.addStorefrontLight(-2.15, 1.45, -16.4, { color: 0xffc694, intensity: 5.5, distance: 8.5, decay: 1.80 });
    }

    // 5. REMAINING DISTINCT NEIGHBORHOOD STOREFRONTS ALONG BOTH SIDES (z = +5 to -146)
    const shops = [
      // Foreground Right Closed Retail Shops (Real 3D 25-slat steel shutters matching right edge of reference!)
      { side: +1, z: 0.8, len: 6.4, type: 'shutter', rusted: true, detailed: true, awning: this.lib.materials.awningBrown, curved: false },
      { side: +1, z: -6.8, len: 5.4, type: 'shutter', rusted: false, detailed: true, awning: this.lib.materials.awningRed, curved: true },
      // Building E: Right Side Narrow Neighborhood Bar ("Bar 宵待草") with recessed doorway, frosted glass & warm interior!
      { side: +1, z: -14.8, len: 6.2, type: 'bar', hSign: 'hsign_bar.jpg', vSign: 'vsign_bar.jpg', vCol: 0xffd496, awning: this.lib.materials.awningBrown, lantern: 'lantern_ramen.jpg', lightCol: 0xff9e4a, intensity: 15.5, detailedInterior: true },
      // Right Side Traditional Soba Shop ("そば満月") with Kawara tiled eave!
      { side: +1, z: -22.5, len: 6.4, type: 'soba', vSign: 'vsign_soba.jpg', vCol: 0xffe2b2, tiledEave: true, lantern: 'lantern_ramen.jpg', lightCol: 0xffad5a, intensity: 14.5, detailedInterior: true },
      // Right Side Barber & Apartment Entrance
      { side: +1, z: -31.0, len: 6.6, type: 'clinic', vSign: 'vsign_clinic.jpg', vCol: 0xdcf4f8, awning: this.lib.materials.awningBlue, lightCol: 0xd4eef8, intensity: 13.0 },

      // Left Side past Alley #1
      { side: -1, z: -23.2, len: 5.8, type: 'gyoza', hSign: 'hsign_gyoza.jpg', awning: this.lib.materials.awningRed, lantern: 'lantern_ramen.jpg', lightCol: 0xffa654, intensity: 15.5, detailedInterior: true },
      { side: -1, z: -30.2, len: 6.6, type: 'izakayaTall', vSign: 'vsign_izakaya.jpg', vCol: 0xdff0ff, awning: this.lib.materials.awningBlue, lantern: 'lantern_izakaya.jpg', lightCol: 0xd8ecff, intensity: 13.5 },
      { side: -1, z: -37.5, len: 6.2, type: 'shutter', rusted: true, detailed: true, awning: this.lib.materials.awningBrown },
      // Building F: Mixed-Use Corner Liquor & Convenience Shop ("鈴木商店") with real 3D stocked shelves!
      { side: -1, z: -44.8, len: 6.6, type: 'liquor', hSign: 'hsign_liquor.jpg', awning: this.lib.materials.awningBlue, lightCol: 0xe4f2ff, intensity: 17.5, detailedInterior: true },
      { side: -1, z: -52.0, len: 5.6, type: 'bar', hSign: 'hsign_bar.jpg', vSign: 'vsign_bar.jpg', vCol: 0xffd89e, awning: this.lib.materials.awningBrown, lightCol: 0xff9e44, intensity: 12.5 },

      // Further receding neighborhood storefronts down to cross-street
      { side: +1, z: -47.0, len: 6.6, type: 'shutter', rusted: false, detailed: false, awning: this.lib.materials.awningBrown },
      { side: +1, z: -56.5, len: 6.4, type: 'yakitori', hSign: 'hsign_yakitori.jpg', awning: this.lib.materials.awningRed, lantern: 'lantern_yakitori.jpg', lightCol: 0xff7e34, intensity: 14.0 },
      { side: -1, z: -64.0, len: 6.4, type: 'shutter', rusted: true, detailed: false, awning: this.lib.materials.awningGreen },
      { side: +1, z: -68.0, len: 6.8, type: 'shutter', rusted: false, detailed: false, awning: this.lib.materials.awningBlue },
      { side: -1, z: -72.0, len: 6.8, type: 'yakitori', hSign: 'hsign_yakitori.jpg', vSign: 'vsign_yakitori.jpg', vCol: 0xff9a52, awning: this.lib.materials.awningRed, lantern: 'lantern_yakitori.jpg', lightCol: 0xff823a, intensity: 14.5 },
      { side: +1, z: -76.5, len: 6.4, type: 'liquor', hSign: 'hsign_liquor.jpg', awning: this.lib.materials.awningGreen, lightCol: 0xe0f0ff, intensity: 14.0 },
      { side: -1, z: -85.0, len: 6.8, type: 'shutter', rusted: false, detailed: false, awning: this.lib.materials.awningBrown },
      { side: +1, z: -92.0, len: 6.6, type: 'bar', vSign: 'vsign_soba.jpg', vCol: 0xffdc9e, awning: this.lib.materials.awningBrown, lightCol: 0xff9e44, intensity: 12.5 },
      { side: -1, z: -104.0, len: 6.5, type: 'izakayaTall', vSign: 'vsign_izakaya.jpg', vCol: 0xdff0ff, awning: this.lib.materials.awningBlue, lightCol: 0xd0e6ff, intensity: 13.0 },
      { side: +1, z: -112.0, len: 6.6, type: 'izakayaTall', vSign: 'vsign_izakaya.jpg', vCol: 0xd8ecff, awning: this.lib.materials.awningBlue, lightCol: 0xcce4ff, intensity: 13.0 },
      { side: -1, z: -122.0, len: 6.6, type: 'gyoza', hSign: 'hsign_gyoza.jpg', awning: this.lib.materials.awningRed, lightCol: 0xff9e48, intensity: 12.5 },
      { side: +1, z: -132.0, len: 6.6, type: 'gyoza', hSign: 'hsign_gyoza.jpg', awning: this.lib.materials.awningRed, lightCol: 0xff9842, intensity: 12.0 },
      { side: -1, z: -139.0, len: 6.4, type: 'bar', vSign: 'vsign_bar.jpg', vCol: 0xffd28c, awning: this.lib.materials.awningBrown, lightCol: 0xffa452, intensity: 12.0 }
    ];

    shops.forEach((shop, idx) => {
      const fx = shop.side * 3.36;
      const faceRot = shop.side === -1 ? Math.PI / 2 : -Math.PI / 2;
      const inward = -shop.side;

      // Shelter eave: either traditional kawara tiled hisashi roof OR detailed structural awning
      if (shop.tiledEave) {
        const hi = this.lib.cloneArchPart('TiledHisashiEave');
        if (hi) {
          hi.scale.set((shop.len - 0.3) / 3.64, 1.0, 1.08);
          hi.rotation.y = faceRot;
          hi.position.set(fx, 2.72, shop.z);
          g.add(hi);
        }
      } else {
        const aw = createDetailedAwning(shop.len - 0.3, 0.94, 0.44, shop.awning, this.lib.materials.rustMetal, { curved: !!shop.curved });
        aw.position.set(fx, 2.66, shop.z);
        if (shop.side === 1) aw.rotation.y = Math.PI;
        g.add(aw);
      }

      this.world.addShelter(
        Math.min(fx, fx + inward * 1.05),
        Math.max(fx, fx + inward * 1.05),
        shop.z - shop.len * 0.48,
        shop.z + shop.len * 0.48,
        2.95
      );

      if (shop.type === 'shutter') {
        this.placeRollerShutter(g, {
          side: shop.side,
          facadeX: fx,
          zCenter: shop.z,
          width: shop.len - 0.4,
          rusted: !!shop.rusted,
          detailed: !!shop.detailed
        });
        return;
      }

      const isCool = shop.type === 'liquor' || shop.type === 'clinic';

      if (shop.detailedInterior) {
        // Real 3D furnished shop interior visible behind glass doors + recessed wooden/aluminum framing!
        this.interiors.buildShopInterior3D(g, {
          side: shop.side,
          facadeX: fx,
          zCenter: shop.z,
          width: shop.len - 0.9,
          style: shop.type === 'liquor' ? 'liquor' : (shop.type === 'bar' ? 'bar' : 'izakaya')
        });

        const doorCount = Math.max(2, Math.floor((shop.len - 1.2) / 1.15));
        for (let d = 0; d < doorCount; d++) {
          const dz = shop.z - ((doorCount - 1) * 0.5) * 1.04 + d * 1.04;
          const dr = this.assets.getModelPart('ramen_interior_kit', 'SlidingDoorPanel');
          if (dr) {
            dr.traverse((c) => {
              if (c.isMesh && c.material && c.material.name.includes('Shop_Glass')) {
                c.material = shop.type === 'bar' ? this.lib.materials.glassFrosted : (isCool ? this.lib.materials.glassClear : this.lib.materials.glassRestaurant);
                c.castShadow = false;
              } else if (c.isMesh && c.material && c.material.name.includes('Shop_DarkWood')) {
                c.material = this.lib.materials.darkWood;
              }
            });
            dr.position.set(fx, 0.045, dz);
            dr.rotation.y = faceRot;
            g.add(dr);
          }
        }
      } else {
        // Distant/secondary storefronts with shared emissive glazing materials (batches all 12 into 2 draw calls!)
        if (!this._distShopWinMats) {
          const texCool = this.assets.getSignage('window_lit.jpg');
          const texWarm = this.assets.getSignage('window_warm.jpg');
          this._distShopWinMats = {
            cool: new THREE.MeshStandardMaterial({
              map: texCool, emissiveMap: texCool, emissive: new THREE.Color(0xdcf0ff), emissiveIntensity: 1.45, roughness: 0.25
            }),
            warm: new THREE.MeshStandardMaterial({
              map: texWarm, emissiveMap: texWarm, emissive: new THREE.Color(0xff9b46), emissiveIntensity: 1.32, roughness: 0.25
            })
          };
        }
        const frontWin = new THREE.Mesh(new THREE.PlaneGeometry(shop.len - 1.1, 2.25), isCool ? this._distShopWinMats.cool : this._distShopWinMats.warm);
        frontWin.rotation.y = faceRot;
        frontWin.position.set(fx - inward * 0.22, 1.24, shop.z);
        g.add(frontWin);
        for (let m = -1; m <= 1; m++) {
          const mull = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.35, 0.08), this.lib.materials.darkWood);
          mull.position.set(fx - inward * 0.04, 1.25, shop.z + m * ((shop.len - 1.2) * 0.34));
          g.add(mull);
        }
      }

      if (shop.hSign) {
        const hs = createSignBox(this.assets.getSignage(shop.hSign), Math.min(shop.len - 0.8, 3.8), 0.78, 0.16, {
          emissiveColor: isCool ? 0xe6f4ff : 0xffd49e,
          emissiveIntensity: 1.25,
          wetnessUniforms: this.sharedU
        });
        hs.rotation.y = faceRot;
        hs.position.set(fx + inward * 0.12, 3.52, shop.z);
        g.add(hs);
      }

      if (shop.vSign) {
        const vs = createSignBox(this.assets.getSignage(shop.vSign), 0.66, 2.05, 0.22, {
          emissiveColor: shop.vCol || 0xffe4be,
          emissiveIntensity: 1.38,
          doubleSided: true,
          wetnessUniforms: this.sharedU
        });
        const vsY = 5.75 + (idx % 3) * 0.45;
        const vsZ = shop.z + shop.len * 0.28;
        vs.position.set(fx + inward * 0.62, vsY, vsZ);
        g.add(vs);
        for (const dy of [-0.66, 0.66]) {
          const flange = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.20, 0.14), this.lib.materials.rustMetal);
          flange.position.set(fx + inward * 0.02, vsY + dy, vsZ);
          g.add(flange);
          const brk = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.05), this.lib.materials.galvanized);
          brk.position.set(fx + inward * 0.22, vsY + dy, vsZ);
          g.add(brk);
        }
      }

      if (shop.lantern) {
        this.placeChochinLantern(g, shop.lantern, new THREE.Vector3(fx + inward * 0.65, 2.10, shop.z + 0.9), {
          glowColor: shop.lantern.includes('ramen') ? 0xffc674 : 0xff6e32,
          intensity: 1.75,
          scale: 0.9,
          rotY: faceRot
        });
      }

      if (shop.z > -62 && shop.lightCol) {
        this.lighting.addStorefrontLight(fx + inward * 1.15, 2.2, shop.z, {
          color: shop.lightCol,
          intensity: shop.intensity || 13.5,
          distance: 14.5,
          decay: 1.65
        });
      } else if (shop.lightCol) {
        this.world.addRainLight(fx + inward * 1.2, 2.3, shop.z, shop.lightCol, 0.7, 8.0);
      }
    });

    // Additional vending machines + companion recycling bin + foreground right illuminated menu stand + deep Alley #1 lantern
    this.placeVendingMachine(g, { x: 2.98, z: -26.8, rotY: -Math.PI / 2, bodyColor: 0xe6e8ea, displayTex: 'vm_display_white.jpg', isHero: true });
    const vBin2 = this.assets.getModelPart('poles_and_bins', 'VendingRecycleBin');
    if (vBin2) {
      const rTex = this.assets.getPropTexture('bin_recycle_front.jpg');
      vBin2.traverse((c) => {
        if (c.isMesh && c.material && c.material.name.includes('Bin_VendingLabel')) {
          c.material = new THREE.MeshStandardMaterial({ map: rTex, roughness: 0.40 });
        }
      });
      vBin2.position.set(2.98, 0.036, -27.58);
      vBin2.rotation.y = -Math.PI / 2;
      g.add(vBin2);
      this.lighting.addContactShadow(2.98, -27.58, 0.64, 0.60, 0.62);
    }
    this.placeVendingMachine(g, { x: -2.98, z: -61.2, rotY: Math.PI / 2, bodyColor: 0xc82b24, displayTex: 'vm_display_blue.jpg', isHero: false });

    const rightStand = createSignBox(this.assets.getSignage('stand_izakaya.jpg'), 0.44, 0.76, 0.18, {
      emissiveColor: 0xffebd2, emissiveIntensity: 0.95, doubleSided: true, wetnessUniforms: this.sharedU
    });
    rightStand.position.set(2.58, 0.46, -11.4);
    rightStand.rotation.y = -0.25;
    g.add(rightStand);
    this.lighting.addContactShadow(2.58, -11.4, 0.62, 0.56, 0.6);

    this.placeChochinLantern(g, 'lantern_izakaya.jpg', new THREE.Vector3(-12.5, 2.25, -17.7), {
      glowColor: 0xff6228, intensity: 1.9, scale: 1.0
    });
    this.lighting.addStorefrontLight(-12.2, 2.2, -18.5, { color: 0xff7030, intensity: 14.0, distance: 12.0 });

    // Authentic 3D Japanese Welded Steel Security Gates (MetalAlleyGate3D) guarding service courtyards & side alcoves!
    const gatePlacements = [
      // Foreground right: recessed service courtyard steel gate beside the brick shutter shop (visible from street!)
      { x: 3.42, z: -10.88, rotY: -Math.PI / 2, scaleX: 0.72, rusted: true },
      // Foreground left: recessed utility service gate tucked between Hero Closed Shop & far corner
      { x: -3.44, z: 4.55, rotY: Math.PI / 2, scaleX: 0.92, rusted: true },
      // Midground left: side-alley entrance private service gate tucked inside Alley #1 flank
      { x: -5.45, z: -17.42, rotY: 0.0, scaleX: 0.98, rusted: false },
      // Midground right: narrow courtyard security gate past Soba shop & apartment building
      { x: 3.45, z: -26.28, rotY: -Math.PI / 2, scaleX: 0.78, rusted: true },
      // Right alley utility enclosure gate downstreet
      { x: 5.55, z: -38.10, rotY: Math.PI, scaleX: 0.96, rusted: true }
    ];
    for (const gp of gatePlacements) {
      const mGate = this.lib.cloneArchPart('MetalAlleyGate3D', { shutterVariant: gp.rusted ? 'rusted' : 'clean' });
      if (!mGate) continue;
      mGate.scale.set(gp.scaleX, 1.0, 1.0);
      mGate.rotation.y = gp.rotY;
      mGate.position.set(gp.x, 0.036, gp.z);
      g.add(mGate);
      this.lighting.addContactShadow(gp.x, gp.z, 1.6 * gp.scaleX, 0.55, 0.52, gp.rotY);
    }

    parent.add(g);
    return g;
  }
}
