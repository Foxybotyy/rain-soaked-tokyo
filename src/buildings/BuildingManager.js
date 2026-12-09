import * as THREE from 'three/webgpu';
import { createBuildingWetnessSystem } from './BuildingWetnessSystem.js';
import { ArchitectureLibrary } from './ArchitectureLibrary.js';
import { InteriorSystem } from './InteriorSystem.js';
import { WindowSystem } from './WindowSystem.js';
import { UtilitySystem } from './UtilitySystem.js';
import { RoofSystem } from './RoofSystem.js';
import { StorefrontSystem } from './StorefrontSystem.js';
import { BuildingFactory } from './BuildingFactory.js';

/**
 * BuildingManager — Top-level orchestrator for the modular Japanese architectural system.
 * Coordinates shared TSL building materials, real-opening 3D facades, walk-up interiors,
 * 3D shutters, storefronts, utilities, rooftops, collision proxies & dynamic building wetness!
 */
export class BuildingManager {
  constructor(worldScene, assetManager, lighting, sharedWetnessUniforms) {
    this.world = worldScene;
    this.assets = assetManager;
    this.lighting = lighting;

    this.group = new THREE.Group();
    this.group.name = 'UltraJapaneseBuildings';

    this.wetnessSystem = createBuildingWetnessSystem(sharedWetnessUniforms);
    this.uniforms = this.wetnessSystem.uniforms;

    this.library = new ArchitectureLibrary(assetManager, this.uniforms, sharedWetnessUniforms);
    this.interiors = new InteriorSystem(worldScene, assetManager, this.library);
    this.windows = new WindowSystem(this.library, this.interiors);
    this.utilities = new UtilitySystem(worldScene, assetManager, this.library);
    this.roofs = new RoofSystem(worldScene, this.library);
    this.storefronts = new StorefrontSystem(worldScene, assetManager, this.library, this.interiors, lighting, sharedWetnessUniforms);
    this.factory = new BuildingFactory(worldScene, this.library, this.windows, this.utilities, this.roofs);

    // Build all hero & 185m neighborhood buildings + storefronts
    this.factory.buildNeighborhood(this.group);
    this.storefronts.buildAllStorefronts(this.group);

    worldScene.scene.add(this.group);
  }

  get collisionBoxes() {
    return this.factory.collisionBoxes;
  }

  setWireframe(enabled) {
    Object.values(this.library.materials).forEach((m) => {
      if (m && 'wireframe' in m) m.wireframe = enabled;
    });
  }

  update(dt, weatherState) {
    this.wetnessSystem.update(dt, weatherState);
  }
}
