import * as THREE from 'three/webgpu';
import { reflector, texture } from 'three/tsl';

/**
 * RoadReflectionSystem — Live Shared Planar Reflection + Multi-Tap Anisotropic Sampler Sync
 *
 * Uses ONE single native WebGPU TSL `reflector()` pass for the entire street (with mipmaps enabled,
 * bounces: false, and oblique projection clipping built into ReflectorBaseNode).
 *
 * Also supports registering extra `TextureNode` taps that synchronize directly to the live
 * reflected RenderTarget texture once rendered — allowing our wet asphalt shader to perform
 * physically accurate multi-tap vertical grazing-angle reflection stretching with ZERO extra render passes!
 */
export class RoadReflectionSystem {
  constructor(scene, initialScale = 0.65) {
    this.scene = scene;
    this.extraTaps = [];

    this.roadReflector = reflector({
      resolutionScale: initialScale,
      generateMipmaps: true,
      bounces: false
    });

    // Plane facing +Y at nominal wet asphalt surface level
    this.roadReflector.target.position.set(0, 0.012, 0);
    this.roadReflector.target.rotation.x = -Math.PI / 2;
    this.scene.add(this.roadReflector.target);
  }

  /**
   * Creates an additional TextureNode synced to the live planar reflection buffer
   * (used for grazing vertical anisotropic reflection breakup on rough wet asphalt!).
   */
  createSyncedTap(uvNode, levelNode = null) {
    const tap = texture(this.roadReflector.value, uvNode);
    if (levelNode !== null) {
      tap.levelNode = levelNode;
    }
    this.extraTaps.push(tap);
    return tap;
  }

  /**
   * Ensures all extra anisotropic filter taps reference the live rendered reflection texture.
   */
  syncTaps() {
    const liveTex = this.roadReflector.value;
    if (!liveTex) return;
    for (let i = 0; i < this.extraTaps.length; i++) {
      if (this.extraTaps[i].value !== liveTex) {
        this.extraTaps[i].value = liveTex;
      }
    }
  }

  setResolutionScale(scale) {
    if (this.roadReflector && this.roadReflector.reflector) {
      this.roadReflector.reflector.resolutionScale = scale;
    }
  }
}
