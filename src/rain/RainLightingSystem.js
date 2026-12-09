import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';

export const MAX_RAIN_LIGHTS = 12;

/**
 * RainLightingSystem — Zero-GC GPU Streetlight / Storefront / Lantern / Vending Light Registry (Section 8).
 *
 * Ranks and uploads the 12 nearest active environmental light sources around the camera whenever
 * the viewer moves > 0.30m, allowing both falling rain streaks and ground micro-splashes to:
 *  - Catch crisp cool-white highlights beneath streetlights
 *  - Pick up subtle warm amber glints passing restaurant entrances & lanterns
 *  - Catch cool blue-white speculars near vending machines
 *  - Exhibit realistic Henyey–Greenstein backlit forward scattering!
 */
export class RainLightingSystem {
  constructor(worldScene) {
    this.world = worldScene;
    this.posUniforms = [];
    this.colUniforms = [];

    for (let i = 0; i < MAX_RAIN_LIGHTS; i++) {
      // xyz = world position, w = falloff radius
      this.posUniforms.push(uniform(new THREE.Vector4(0, 6.2, -6 - i * 8, 10.5)));
      // rgb = linear color * intensity
      this.colUniforms.push(uniform(new THREE.Vector3(0.85, 0.90, 1.0)));
    }

    this._lastSortPos = new THREE.Vector3(9999, 9999, 9999);
    this._scratch = [];
  }

  update(camera, force = false) {
    const lights = this.world.rainLights;
    if (!lights || lights.length === 0) return;
    if (!force && this._lastSortPos.distanceToSquared(camera.position) < 0.09) return;
    this._lastSortPos.copy(camera.position);

    if (this._scratch.length !== lights.length) {
      this._scratch = lights.map((l) => ({ l, score: 0 }));
    }

    const camPos = camera.position;
    // Slight forward bias along camera viewing direction so streetlights ahead of the user get priority!
    const fwd = this._tmpFwd || (this._tmpFwd = new THREE.Vector3());
    camera.getWorldDirection(fwd);
    const focusX = camPos.x + fwd.x * 5.5;
    const focusY = camPos.y + fwd.y * 2.0;
    const focusZ = camPos.z + fwd.z * 5.5;

    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      this._scratch[i].l = l;
      const dx = l.position.x - focusX;
      const dy = (l.position.y - focusY) * 0.65;
      const dz = l.position.z - focusZ;
      this._scratch[i].score = dx * dx + dy * dy + dz * dz;
    }
    this._scratch.sort((a, b) => a.score - b.score);

    const n = Math.min(MAX_RAIN_LIGHTS, this._scratch.length);
    for (let i = 0; i < MAX_RAIN_LIGHTS; i++) {
      const item = this._scratch[i % n].l;
      this.posUniforms[i].value.set(item.position.x, item.position.y, item.position.z, item.radius);
      this.colUniforms[i].value.set(
        item.color.r * item.intensity,
        item.color.g * item.intensity,
        item.color.b * item.intensity
      );
    }
  }
}
