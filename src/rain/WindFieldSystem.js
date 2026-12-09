import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';

/**
 * WindFieldSystem — Dynamic 3D Urban Airflow, Turbulence & Gust Engine (Section 7).
 *
 * Models physically coherent wind across the Japanese backstreet:
 *  - Adjustable global wind speed (0..14 m/s), wind direction angle (0..360°),
 *    turbulence strength, and gust frequency.
 *  - Organic multi-harmonic gust envelopes that swell and subside smoothly (never abrupt jumps!).
 *  - Shared GPU uniform bundle consumed by WebGPU compute rain, awning drips, noren cloth,
 *    potted botanical foliage, and rising kitchen steam.
 */
export class WindFieldSystem {
  constructor() {
    this.baseSpeed = 1.6;        // m/s default calm Tokyo evening breeze
    this.directionDeg = 32.0;    // angled subtly across the street & down the alley
    this.turbulence = 0.36;      // coherent 3D swirl turbulence [0..1.5]
    this.gustFrequency = 0.35;   // gust cycle rate [0..1.5]
    this.manualOverride = false;

    this.currentSpeed = this.baseSpeed;
    this.currentGust = 0.0;
    this.windVec2 = new THREE.Vector2(1.0, -0.6);
    this._gustPhaseA = 0.0;
    this._gustPhaseB = 1.7;

    this.uniforms = {
      uWindVelocity: uniform(new THREE.Vector3(0.85, 0.0, -0.52)), // m/s horizontal + vertical draft
      uWindTurbulence: uniform(this.turbulence),                   // turbulence amplitude
      uGustStrength: uniform(0.0),                                 // live smooth gust scalar [0..1]
      uWindTime: uniform(0.0)                                      // time-scaled airflow phase
    };
  }

  setDirectionDeg(deg) {
    this.directionDeg = ((deg % 360) + 360) % 360;
  }

  setBaseSpeed(mps) {
    this.baseSpeed = Math.max(0, Math.min(16, mps));
  }

  setTurbulence(val) {
    this.turbulence = Math.max(0, Math.min(1.5, val));
    this.uniforms.uWindTurbulence.value = this.turbulence;
  }

  setGustFrequency(val) {
    this.gustFrequency = Math.max(0, Math.min(2.0, val));
  }

  /**
   * Advances coherent wind gusts smoothly.
   * @param {number} dt - simulation delta time (seconds, supports slow-motion!)
   * @param {number} weatherWind01 - normalized weather preset wind [0..1]
   */
  update(dt, weatherWind01) {
    if (!this.manualOverride) {
      // Smoothly map normalized preset wind [0..1] to realistic urban wind speed [0.4 .. 11.5 m/s]
      const targetSpeed = 0.45 + weatherWind01 * weatherWind01 * 7.5 + weatherWind01 * 3.5;
      this.baseSpeed += (targetSpeed - this.baseSpeed) * (1.0 - Math.exp(-dt * 1.4));
    }

    const gustRate = 0.18 + this.gustFrequency * 0.55;
    this._gustPhaseA += dt * gustRate;
    this._gustPhaseB += dt * gustRate * 1.61803;

    // Smooth organic gust swelling envelope (peaks naturally, never oscillates robotically)
    const rawGust =
      Math.sin(this._gustPhaseA) * 0.52 +
      Math.sin(this._gustPhaseB + 0.9) * 0.34 +
      Math.sin(this._gustPhaseA * 0.37 - 1.2) * 0.14;
    const targetGust = Math.max(0.0, (rawGust + 0.28) / 1.28);
    this.currentGust += (targetGust - this.currentGust) * (1.0 - Math.exp(-dt * 1.8));

    // Gust adds +45%..+85% speed during active wind gusts
    const gustBonus = this.currentGust * (0.35 + this.turbulence * 0.55);
    this.currentSpeed = this.baseSpeed * (0.78 + gustBonus);

    const rad = (this.directionDeg * Math.PI) / 180.0;
    const dirX = Math.cos(rad);
    const dirZ = -Math.sin(rad);

    // Subtle shifting cross-angle during gusts (+-10 deg)
    const angleShift = Math.sin(this._gustPhaseB * 0.7) * 0.16 * this.turbulence;
    const cosS = Math.cos(angleShift);
    const sinS = Math.sin(angleShift);
    const wx = (dirX * cosS - dirZ * sinS) * this.currentSpeed;
    const wz = (dirX * sinS + dirZ * cosS) * this.currentSpeed;

    this.windVec2.set(wx, wz);
    this.uniforms.uWindVelocity.value.set(wx, 0.0, wz);
    this.uniforms.uWindTurbulence.value = this.turbulence * (0.65 + weatherWind01 * 0.75);
    this.uniforms.uGustStrength.value = this.currentGust;
    this.uniforms.uWindTime.value += dt * (0.75 + this.currentSpeed * 0.12);
  }
}
