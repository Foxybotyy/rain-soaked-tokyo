import * as THREE from 'three/webgpu';
import { reflector } from 'three/tsl';

export class ReflectionSystem {
  constructor(scene, initialScale = 0.58) {
    this.scene = scene;

    // Native WebGPU TSL planar reflector with mipmaps for roughness-blurred wet asphalt reflections
    this.roadReflector = reflector({
      resolutionScale: initialScale,
      generateMipmaps: true,
      bounces: false
    });

    // Plane facing +Y at road surface level
    this.roadReflector.target.position.set(0, 0.014, 0);
    this.roadReflector.target.rotation.x = -Math.PI / 2;
    this.scene.add(this.roadReflector.target);
  }

  setResolutionScale(scale) {
    if (this.roadReflector && this.roadReflector.reflector) {
      this.roadReflector.reflector.resolutionScale = scale;
    }
  }
}
