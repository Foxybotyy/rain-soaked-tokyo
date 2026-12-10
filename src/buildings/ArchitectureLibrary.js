import * as THREE from 'three/webgpu';
import { createWeatheredConcreteMaterial } from './materials/WeatheredConcreteMaterial.js';
import { createAgedPlasterMaterial } from './materials/AgedPlasterMaterial.js';
import { createWetWoodMaterial } from './materials/WetWoodMaterial.js';
import { createWetMetalMaterial } from './materials/WetMetalMaterial.js';
import { createCeramicTileMaterial } from './materials/CeramicTileMaterial.js';
import { createBrickWallMaterial } from './materials/BrickWallMaterial.js';
import { createArchitecturalGlassMaterial } from './materials/ArchitecturalGlassMaterial.js';
import { createAwningFabricMaterial } from './materials/AwningFabricMaterial.js';
import { createACUnitMaterial } from './materials/SignAndPropMaterials.js';
import { createNorenMaterial, createPaperLanternMaterial } from '../materials/WetGlass.js';

/**
 * ArchitectureLibrary — Shared TSL Architectural Material Bank + Blender Component Instantiator.
 * Automatically upgrades Blender semantic material slots (Arch_ShutterMetal, Arch_DarkWood,
 * Arch_GlassClear, Arch_NorenFabric, etc.) to live physically based WebGPU TSL shaders!
 */
export class ArchitectureLibrary {
  constructor(assetManager, bldgUniforms, sharedWetnessUniforms) {
    this.assets = assetManager;
    this.u = bldgUniforms;
    this.sharedU = sharedWetnessUniforms;
    this.materials = {};
    this._buildMaterials();
  }

  _buildMaterials() {
    const pbr = (id, rep = '1x1') => this.assets.pbrSets.get(`${id}|${rep}`);

    const plasterSet = pbr('plastered_wall_02');
    const damagedSet = pbr('damaged_plaster') || plasterSet;
    const conc6 = pbr('concrete_wall_006');
    const conc8 = pbr('concrete_wall_008') || conc6;
    const tile1 = pbr('rectangular_facade_tiles', '2x2');
    const tile2 = pbr('rectangular_facade_tiles_02', '2x2');
    const woodSet = pbr('dark_wooden_planks');
    const shutterClean = pbr('painted_metal_shutter');
    const shutterRust = pbr('rusted_shutter');
    const corrIron = pbr('corrugated_iron_02', '2x1');
    const brickSet = pbr('brown_brick_02', '2x2');

    // Aged painted Japanese plaster variants (cream hero plaster, warmer beige Showa plaster)
    this.materials.creamPlaster = createAgedPlasterMaterial(plasterSet, damagedSet, this.u, {
      paintTint: 0xd2cabd, substrateTint: 0x6e6a64, scale: 0.24, peelAmount: 0.36, weathering: 0.85, awningShelterBand: true
    });
    this.materials.warmPlaster = createAgedPlasterMaterial(plasterSet, damagedSet, this.u, {
      paintTint: 0xbeb19e, substrateTint: 0x666058, scale: 0.25, peelAmount: 0.48, weathering: 0.98, awningShelterBand: true
    });
    this.materials.mutedGreyPlaster = createAgedPlasterMaterial(plasterSet, damagedSet, this.u, {
      paintTint: 0xa4a6a8, substrateTint: 0x5c5d60, scale: 0.24, peelAmount: 0.42, weathering: 0.95, awningShelterBand: false
    });

    // Weathered reinforced concrete variants
    this.materials.rawConcrete = createWeatheredConcreteMaterial(conc6, this.u, {
      tint: 0x8d8b86, scale: 0.32, weathering: 1.0, awningShelterBand: false
    });
    this.materials.agedConcrete = createWeatheredConcreteMaterial(conc8, this.u, {
      tint: 0x7b7a76, scale: 0.30, weathering: 1.15, awningShelterBand: false
    });
    this.materials.darkConcrete = createWeatheredConcreteMaterial(conc6, this.u, {
      tint: 0x5d5e60, scale: 0.34, weathering: 1.05, awningShelterBand: false
    });

    // Japanese ceramic exterior wall tiles & photogrammetry-grade kiln-fired masonry brickwork!
    this.materials.beigeTile = createCeramicTileMaterial(tile1, this.u, {
      tint: 0xa89d8e, scale: 0.72, weathering: 0.92
    });
    this.materials.greyTile = createCeramicTileMaterial(tile2, this.u, {
      tint: 0x878b90, scale: 0.72, weathering: 0.90
    });
    this.materials.brick = createBrickWallMaterial(brickSet, this.u, {
      brickTint: 0x8d4c35, mortarTint: 0x5c5750, scale: 1.44, weathering: 1.05, awningShelterBand: true
    });
    this.materials.darkBrick = createBrickWallMaterial(brickSet, this.u, {
      brickTint: 0x614236, mortarTint: 0x4b4844, scale: 1.44, weathering: 1.12, awningShelterBand: false
    });

    // Directional wet Japanese timber variants
    this.materials.darkWood = createWetWoodMaterial(woodSet, this.u, {
      tint: 0x352216, uvScale: [1.2, 1.2], roughnessBase: 0.64, wetnessBias: 0.68
    });
    this.materials.warmWood = createWetWoodMaterial(woodSet, this.u, {
      tint: 0x6b472d, uvScale: [1.2, 1.2], roughnessBase: 0.68, wetnessBias: 0.60
    });
    this.materials.agedWood = createWetWoodMaterial(woodSet, this.u, {
      tint: 0x4b3828, uvScale: [1.4, 1.4], roughnessBase: 0.74, wetnessBias: 0.72
    });

    // Metal roller shutters, steel alley gates, corrugated metal awnings & weathered galvanized ducts
    this.materials.shutterClean = createWetMetalMaterial(shutterClean, this.u, {
      tint: 0x8b8a84, uvScale: [0.85, 0.85], metalness: 0.66, roughnessBase: 0.44, rustAmount: 0.34, useWorldUV: true
    });
    this.materials.shutterRusted = createWetMetalMaterial(shutterRust, this.u, {
      tint: 0x736b62, uvScale: [0.85, 0.85], metalness: 0.56, roughnessBase: 0.54, rustAmount: 0.72, useWorldUV: true
    });
    this.materials.gateSteelDark = createWetMetalMaterial(shutterRust, this.u, {
      tint: 0x3b3e42, uvScale: [1.1, 1.1], metalness: 0.72, roughnessBase: 0.46, rustAmount: 0.48, useWorldUV: true
    });
    this.materials.corrugatedAwning = createWetMetalMaterial(corrIron, this.u, {
      tint: 0x3b312c, uvScale: [1.5, 1.0], metalness: 0.66, roughnessBase: 0.44, rustAmount: 0.42, useWorldUV: false
    });
    // DoubleSide so underside of 3D corrugated steel roof waves renders crisply when standing beneath door awnings!
    this.materials.corrugatedAwning.side = THREE.DoubleSide;
    this.materials.galvanized = createWetMetalMaterial(corrIron, this.u, {
      tint: 0x7b8085, uvScale: [0.8, 0.8], metalness: 0.78, roughnessBase: 0.42, rustAmount: 0.22, useWorldUV: true
    });
    this.materials.galvanized.side = THREE.DoubleSide;

    // Architectural IOR 1.50 dielectric glass variants (Clear rain-beaded, Warm condensed restaurant, Frosted privacy)
    this.materials.glassClear = createArchitecturalGlassMaterial(this.u, {
      variant: 'clear', tint: 0xd8e4ee, opacity: 0.22, roughness: 0.06
    });
    this.materials.glassRestaurant = createArchitecturalGlassMaterial(this.u, {
      variant: 'restaurantCondensed', tint: 0xffe4bc, opacity: 0.22, roughness: 0.07
    });
    this.materials.glassFrosted = createArchitecturalGlassMaterial(this.u, {
      variant: 'frosted', tint: 0xdde5ea, opacity: 0.54, roughness: 0.34
    });

    // Ultra-realistic TSL wet Japanese vinyl-canvas awning fabrics (weave, welded roll seams, UV fade, rain sheen!)
    this.materials.awningBrown = createAwningFabricMaterial(this.u, {
      tint: 0x312018, fadeAmount: 0.24, grimeAmount: 0.92, glossBase: 0.32, isVinyl: true
    });
    this.materials.awningRed = createAwningFabricMaterial(this.u, {
      tint: 0x82241c, fadeAmount: 0.26, grimeAmount: 0.84, glossBase: 0.36, isVinyl: true
    });
    this.materials.awningBlue = createAwningFabricMaterial(this.u, {
      tint: 0x1e3f6b, fadeAmount: 0.22, grimeAmount: 0.80, glossBase: 0.34, isVinyl: true
    });
    this.materials.awningGreen = createAwningFabricMaterial(this.u, {
      tint: 0x1f4835, fadeAmount: 0.24, grimeAmount: 0.86, glossBase: 0.30, isVinyl: true
    });
    this.materials.awningPiping = new THREE.MeshPhysicalMaterial({
      color: 0xc8c2b4, roughness: 0.46, metalness: 0.04, clearcoat: 0.38, clearcoatRoughness: 0.22
    });
    this.materials.darkMetal = new THREE.MeshStandardMaterial({ color: 0x1a1b1e, roughness: 0.44, metalness: 0.78 });
    this.materials.rustMetal = new THREE.MeshStandardMaterial({ color: 0x2e231d, roughness: 0.66, metalness: 0.62 });
    this.materials.pipePVC = new THREE.MeshStandardMaterial({ color: 0x3f4144, roughness: 0.46, metalness: 0.18 });
    this.materials.slimDuctPVC = new THREE.MeshPhysicalMaterial({ color: 0x9b968a, roughness: 0.48, metalness: 0.04, clearcoat: 0.22, clearcoatRoughness: 0.26 });
    this.materials.roofMembrane = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.88, metalness: 0.08 });
    this.materials.norenRamen = createNorenMaterial(this.assets.getSignage('noren_ramen.jpg'), this.sharedU);

    // Ultra-realistic shared A/C condenser unit materials (100% batchable across all buildings!)
    const acPBR = pbr('brushed_concrete_03') || conc6;
    const acDecalTex = this.assets.getPropTexture('ac_brand_panel.jpg', false);
    this.materials.acCase = createACUnitMaterial(acPBR, this.sharedU);
    this.materials.acBrandDecal = new THREE.MeshPhysicalMaterial({
      map: acDecalTex, roughness: 0.38, metalness: 0.06, clearcoat: 0.28, clearcoatRoughness: 0.22
    });
    this.materials.acFins = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.42, metalness: 0.88 });
    this.materials.acGrille = new THREE.MeshStandardMaterial({ color: 0x1c1e21, roughness: 0.44, metalness: 0.56 });
    this.materials.acBlade = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.36, metalness: 0.12 });
    this.materials.acPipeWrap = new THREE.MeshStandardMaterial({ color: 0xc2bcb0, roughness: 0.72, metalness: 0.0 });
    this.materials.acDrain = new THREE.MeshStandardMaterial({ color: 0x868882, roughness: 0.58, metalness: 0.02 });
    this.materials.acBrass = new THREE.MeshStandardMaterial({ color: 0xb68d3a, roughness: 0.28, metalness: 0.92 });
    this.materials.acRubber = new THREE.MeshStandardMaterial({ color: 0x121315, roughness: 0.88, metalness: 0.0 });
    this.materials.acInterior = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.86, metalness: 0.15 });

    // Shared pleated Chochin lantern cap/rain-dome hardware materials
    this.materials.lanternLacquer = new THREE.MeshPhysicalMaterial({ color: 0x14100e, roughness: 0.22, metalness: 0.12, clearcoat: 0.65, clearcoatRoughness: 0.14 });
    this.materials.lanternBrass = new THREE.MeshStandardMaterial({ color: 0xc2953a, roughness: 0.26, metalness: 0.92 });
    this.materials.lanternRainDome = new THREE.MeshPhysicalMaterial({
      color: 0xdce4ec, roughness: 0.10, metalness: 0.0, transparent: true, opacity: 0.26, ior: 1.48, clearcoat: 0.85, clearcoatRoughness: 0.08, depthWrite: false
    });
  }

  /**
   * Clones a beveled Blender part from `architecture_kit.glb` and upgrades its materials cleanly!
   */
  cloneArchPart(partName, { shutterVariant = 'clean', glassVariant = 'clear' } = {}) {
    const part = this.assets.getModelPart('architecture_kit', partName);
    if (!part) return null;

    const shutterMat = shutterVariant === 'rusted' ? this.materials.shutterRusted : this.materials.shutterClean;
    const glassMat = glassVariant === 'restaurant'
      ? this.materials.glassRestaurant
      : (glassVariant === 'frosted' ? this.materials.glassFrosted : this.materials.glassClear);

    part.traverse((ch) => {
      if (!ch.isMesh || !ch.material) return;
      const mn = ch.material.name || '';
      if (mn.includes('Arch_ShutterMetal')) ch.material = shutterMat;
      else if (mn.includes('Arch_ShutterRail') || mn.includes('Arch_DarkMetal')) ch.material = this.materials.gateSteelDark;
      else if (mn.includes('Arch_RustedSteel')) ch.material = this.materials.shutterRusted;
      else if (mn.includes('Arch_Galvanized')) ch.material = this.materials.galvanized;
      else if (mn.includes('Arch_DarkWood')) ch.material = this.materials.darkWood;
      else if (mn.includes('Arch_WarmWood')) ch.material = this.materials.warmWood;
      else if (mn.includes('Arch_GlassClear')) { ch.material = glassMat; ch.castShadow = false; }
      else if (mn.includes('Arch_GlassFrosted')) { ch.material = this.materials.glassFrosted; ch.castShadow = false; }
      else if (mn.includes('Arch_ConcreteTrim')) ch.material = this.materials.rawConcrete;
      else if (mn.includes('Arch_NorenFabric')) ch.material = this.materials.norenRamen;
    });
    return part;
  }

  /**
   * Clones an ultra-realistic Blender outdoor A/C condenser unit, upgrades all semantic material slots
   * to shared TSL weathered enamel / crisp Japanese spec decal / metallic fins, and registers spinning fan blades!
   */
  cloneAnimatedAC(worldScene, speed = 5.5) {
    const ac = this.assets.getModelPart('ac_unit');
    if (!ac) return null;
    const blades = [];
    ac.traverse((ch) => {
      if (!ch.isMesh) return;
      if (ch.name.includes('AC_Blade')) {
        blades.push(ch);
      }
      if (!ch.material) return;
      const mn = ch.material.name || '';
      if (mn.includes('AC_Case')) ch.material = this.materials.acCase;
      else if (mn.includes('AC_BrandDecal') || ch.name.includes('AC_BrandPlate')) ch.material = this.materials.acBrandDecal;
      else if (mn.includes('AC_HeatFins')) ch.material = this.materials.acFins;
      else if (mn.includes('AC_Grille')) ch.material = this.materials.acGrille;
      else if (mn.includes('AC_BladeMat')) ch.material = this.materials.acBlade;
      else if (mn.includes('AC_PipeWrap')) ch.material = this.materials.acPipeWrap;
      else if (mn.includes('AC_DrainHose')) ch.material = this.materials.acDrain;
      else if (mn.includes('AC_BrassValve')) ch.material = this.materials.acBrass;
      else if (mn.includes('AC_RubberFoot')) ch.material = this.materials.acRubber;
      else if (mn.includes('AC_Interior')) ch.material = this.materials.acInterior;
      else if (mn.includes('AC_Fastener')) ch.material = this.materials.galvanized;
    });
    if (blades.length > 0 && speed > 0) {
      const fanPivot = new THREE.Group();
      fanPivot.name = 'AC_BladePivot';
      fanPivot.userData.noBatch = true;
      // Blades in ac_unit.glb are positioned around (-0.13, 0.34, +0.145) in glTF Y-up space
      const cx = -0.13, cy = 0.34, cz = 0.145;
      fanPivot.position.set(cx, cy, cz);
      ac.add(fanPivot);
      for (const b of blades) {
        b.position.x -= cx;
        b.position.y -= cy;
        b.position.z -= cz;
        fanPivot.add(b);
      }
      worldScene.updatables.push((t) => {
        fanPivot.rotation.z = -t * speed;
      });
    }
    return ac;
  }

  createLanternMat(texName, glowColor, intensity) {
    return createPaperLanternMaterial(this.assets.getSignage(texName), { glowColor, intensity });
  }
}
