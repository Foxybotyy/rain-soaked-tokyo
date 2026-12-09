import * as THREE from 'three/webgpu';

/**
 * Choreographed Slow Cinematic Camera Tour:
 * Glides gently along carefully composed photographic viewpoints showcasing:
 * 1) Reference street arrival
 * 2) Low-angle glistening puddle reflection pass past the Hero Ramen Shop ("暁")
 * 3) Crisp cool-white vending machines & concrete utility pole framing
 * 4) Midground Yakitori Izakaya lanterns & peek into Left Side Alley #1
 * 5) Slow atmospheric cruise down the lantern-lit backstreet
 */
export class CinematicCamera {
  constructor(camera) {
    this.camera = camera;
    this.enabled = false;
    this.progress = 0;
    this.duration = 52.0; // Slow, meditative 52-second loop

    this.posCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.56, 1.66, 4.35),    // Reference arrival composition
      new THREE.Vector3(0.35, 0.72, -0.8),    // Dramatic low-angle wet puddle reflection glide!
      new THREE.Vector3(-0.25, 1.48, -4.6),   // Close intimate pass past Hero Ramen Shop ("暁")
      new THREE.Vector3(0.55, 1.56, -8.8),    // Dual cool-white vending machines & pole framing
      new THREE.Vector3(0.42, 1.62, -15.5),   // Midground crimson yakitori lanterns
      new THREE.Vector3(-0.95, 1.55, -19.2),  // Subtle peek into moody Left Yokocho Side Alley
      new THREE.Vector3(0.30, 1.68, -28.0),   // Tall blue/white izakaya vertical lightbox sign
      new THREE.Vector3(-0.20, 1.72, -44.0),  // Deep Tokyo night corridor glide
      new THREE.Vector3(0.65, 1.70, -18.0),   // Return sweep looking back up street
      new THREE.Vector3(0.56, 1.66, 4.35)     // Seamless loop back to reference frame
    ], true, 'centripetal', 0.5);

    this.lookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.78, 2.02, -22.0),  // Reference vanishing point
      new THREE.Vector3(-1.35, 1.25, -11.5),  // Low look across puddles toward ramen shop & lanterns
      new THREE.Vector3(-3.35, 1.75, -5.2),   // Look warmly into ramen interior & hanging lantern
      new THREE.Vector3(-2.65, 1.62, -10.5),  // Vending machines & utility pole
      new THREE.Vector3(-2.40, 2.15, -16.8),  // Izakaya glowing lanterns & vertical sign
      new THREE.Vector3(-9.50, 1.85, -18.6),  // Glance down side alley toward distant red lantern
      new THREE.Vector3(-0.45, 2.10, -56.0),  // Deep vanishing perspective
      new THREE.Vector3(0.10, 1.95, -92.0),   // Distant intersection mist
      new THREE.Vector3(-1.20, 2.05, -28.0),  // Return framing
      new THREE.Vector3(-0.78, 2.02, -22.0)   // Match arrival look target
    ], true, 'centripetal', 0.5);

    this._tmpPos = new THREE.Vector3();
    this._tmpLook = new THREE.Vector3();
  }

  start() {
    this.enabled = true;
    this.progress = 0;
  }

  stop() {
    this.enabled = false;
  }

  update(dt) {
    if (!this.enabled) return;
    this.progress = (this.progress + dt / this.duration) % 1.0;
    this.posCurve.getPointAt(this.progress, this._tmpPos);
    this.lookCurve.getPointAt(this.progress, this._tmpLook);
    this.camera.position.lerp(this._tmpPos, Math.min(1, dt * 3.5));
    this.camera.lookAt(this._tmpLook);
  }
}
