import * as THREE from 'three/webgpu';
import { REFERENCE_CAMERA } from '../core/Camera.js';

/**
 * Photography Mode:
 * Freezes normal walking speed, allows delicate framing via mouse drag + height adjustment (down to 0.22m puddle level!),
 * FOV control, exposure, depth-of-field + focus distance, film grain, UI hiding, and PNG capture.
 */
export class PhotographyMode {
  constructor(camera, renderer, postProcessing, domElement) {
    this.camera = camera;
    this.renderer = renderer;
    this.post = postProcessing;
    this.domElement = domElement;

    this.enabled = false;
    this.fov = REFERENCE_CAMERA.fov;
    this.exposure = 0.98;
    this.height = REFERENCE_CAMERA.position.y;
    this.dofAmount = 0.0;
    this.focusDistance = 10.0;
    this.filmGrain = 0.008;
    this._savedLensDroplets = 0.0;
    this._savedFilmGrain = 0.008;

    this._dragging = false;
    this._last = { x: 0, y: 0 };
    this._yaw = 0;
    this._pitch = 0;

    this._bindEvents();
  }

  _bindEvents() {
    this.domElement.addEventListener('mousedown', (e) => {
      if (!this.enabled || e.button !== 0) return;
      this._dragging = true;
      this._last.x = e.clientX;
      this._last.y = e.clientY;
    });
    window.addEventListener('mouseup', () => { this._dragging = false; });
    window.addEventListener('mousemove', (e) => {
      if (!this.enabled || !this._dragging) return;
      const dx = e.clientX - this._last.x;
      const dy = e.clientY - this._last.y;
      this._last.x = e.clientX;
      this._last.y = e.clientY;
      this._yaw -= dx * 0.0022;
      this._pitch = THREE.MathUtils.clamp(this._pitch - dy * 0.0022, -Math.PI * 0.44, Math.PI * 0.44);
      const euler = new THREE.Euler(this._pitch, this._yaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(euler);
    });
  }

  enter() {
    this.enabled = true;
    const euler = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
    this._yaw = euler.y;
    this._pitch = euler.x;
    this.height = this.camera.position.y;
    this.fov = this.camera.fov;
    this.exposure = this.renderer.toneMappingExposure;
    this.filmGrain = this.post.uGrain ? this.post.uGrain.value : 0.008;
    this._savedFilmGrain = this.filmGrain;
    this._savedLensDroplets = this.post.uLensDroplets ? this.post.uLensDroplets.value : 0.0;
  }

  exit() {
    this.enabled = false;
    this._dragging = false;
    this.camera.fov = REFERENCE_CAMERA.fov;
    this.camera.updateProjectionMatrix();
    this.dofAmount = 0.0;
    this.post.setDepthOfField(0.0, this.focusDistance);
    this.post.setFilmGrain(this._savedFilmGrain);
    // Restore pre-Photography-Mode lens droplet setting so Photo lens FX don't leak into Walk mode!
    this.post.setLensDroplets(this._savedLensDroplets);
  }

  setFOV(val) {
    this.fov = val;
    this.camera.fov = val;
    this.camera.updateProjectionMatrix();
  }

  setExposure(val) {
    this.exposure = val;
    this.renderer.toneMappingExposure = val;
  }

  setHeight(val) {
    this.height = val;
    this.camera.position.y = val;
  }

  setDOF(amount, focusDist) {
    this.dofAmount = amount;
    if (focusDist !== undefined) this.focusDistance = focusDist;
    this.post.setDepthOfField(this.dofAmount, this.focusDistance);
  }

  setFilmGrain(val) {
    this.filmGrain = val;
    this.post.setFilmGrain(val);
  }

  captureScreenshot() {
    // Render one fresh frame and save clean PNG
    this.post.render();
    try {
      const dataUrl = this.renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      a.download = `rain-soaked-tokyo-${stamp}.png`;
      a.href = dataUrl;
      a.click();
    } catch (e) {
      console.warn('Screenshot capture error:', e);
    }
  }
}
