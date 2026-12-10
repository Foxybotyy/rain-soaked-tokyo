import * as THREE from 'three/webgpu';
import {
  Fn,
  instancedArray,
  instanceIndex,
  textureStore,
  uvec2,
  vec4,
  uint,
  float,
  uniform,
  clamp,
  exp
} from 'three/tsl';

const GRID = 256;
const MASK = GRID - 1; // 255
const SHIFT = 8;       // log2(256)
const COUNT = GRID * GRID;
const DROP_SLOTS = 8;  // 8 simultaneous raindrop & footstep wave impulse slots per step!

/**
 * RippleCompute — Genuine Native WebGPU Compute Shader 2D Wave-Equation Ripple Simulation (Sections 12 & 13).
 *
 * Simulates physical shallow-water capillary-gravity wave propagation on a seamlessly tileable 256x256 GPU height-field:
 *   h_next = ((h_L + h_R + h_U + h_D) * 0.5 - h_prev) * damping + gaussianRainImpacts
 *
 * Features:
 *  - 3-buffer zero-copy ring (buf0, buf1, buf2) cycled across 3 precompiled compute dispatches
 *  - 8 simultaneous Gaussian impulse slots supporting sparse after-rain drips up to torrential overlapping ripples
 *  - Direct world-space impulse queue (`injectWorldImpulse`) so wet footsteps in puddles and awning drips
 *    physically disturb the actual water surface right beneath the camera!
 *  - Derives smooth finite-difference wave slope normals (dH/dx, dH/dz) into a bilinearly-filtered
 *    StorageTexture (R=nx, G=nz, B=height, A=1) sampled directly by PuddleMaterial for reflection distortion!
 */
export class RippleCompute {
  constructor(renderer, isWebGPU = true) {
    this.renderer = renderer;
    this.isWebGPU = isWebGPU;
    this.gridSize = GRID;
    this.enabled = true;
    this.intensityScale = 1.0;

    this.rippleTexture = new THREE.StorageTexture(GRID, GRID);
    this.rippleTexture.wrapS = THREE.RepeatWrapping;
    this.rippleTexture.wrapT = THREE.RepeatWrapping;
    this.rippleTexture.magFilter = THREE.LinearFilter;
    this.rippleTexture.minFilter = THREE.LinearFilter;
    this.rippleTexture.colorSpace = THREE.NoColorSpace;

    const neutral = new Uint8Array([128, 128, 128, 255]);
    this.fallbackTexture = new THREE.DataTexture(neutral, 1, 1, THREE.RGBAFormat);
    this.fallbackTexture.needsUpdate = true;

    this.uDamping = uniform(0.964);
    this.uDrops = [];
    for (let i = 0; i < DROP_SLOTS; i++) {
      this.uDrops.push(uniform(new THREE.Vector4(-100, -100, 0.16, 0.0)));
    }

    this._stepIndex = 0;
    this._accum = 0;
    this._dropCooldown = 0;
    this._injectedImpulses = [];

    if (this.isWebGPU) {
      this._initComputePipeline();
    }
  }

  get texture() {
    return this.isWebGPU ? this.rippleTexture : this.fallbackTexture;
  }

  /**
   * Injects a real-world water surface disturbance (e.g. player footstep in a puddle or heavy eave drip)
   * mapped to match PuddleMaterial's `worldXZ * 0.27` primary ripple tile frequency!
   */
  injectWorldImpulse(wx, wz, radiusTexels = 4.2, amplitude = -0.62) {
    if (!this.isWebGPU || !this.enabled) return;
    // Matches PuddleMaterial.js `uvRipA = worldXZ.mul(0.27)` exactly!
    const u = ((wx * 0.27) % 1.0 + 1.0) % 1.0;
    const v = ((wz * 0.27) % 1.0 + 1.0) % 1.0;
    const cx = u * GRID;
    const cy = v * GRID;
    const invR2 = 1.0 / Math.max(1.2, radiusTexels * radiusTexels);
    if (this._injectedImpulses.length < 16) {
      this._injectedImpulses.push({ cx, cy, invR2, amp: amplitude });
    }
  }

  _initComputePipeline() {
    const buf0 = instancedArray(COUNT, 'float');
    const buf1 = instancedArray(COUNT, 'float');
    const buf2 = instancedArray(COUNT, 'float');

    const makeWaveKernel = (prevBuf, currBuf, nextBuf) => {
      return Fn(() => {
        const idx = uint(instanceIndex);
        const x = idx.bitAnd(uint(MASK));
        const y = idx.shiftRight(uint(SHIFT));

        const xm = x.add(uint(MASK)).bitAnd(uint(MASK));
        const xp = x.add(uint(1)).bitAnd(uint(MASK));
        const ym = y.add(uint(MASK)).bitAnd(uint(MASK));
        const yp = y.add(uint(1)).bitAnd(uint(MASK));

        const idxL = y.shiftLeft(uint(SHIFT)).add(xm);
        const idxR = y.shiftLeft(uint(SHIFT)).add(xp);
        const idxU = ym.shiftLeft(uint(SHIFT)).add(x);
        const idxD = yp.shiftLeft(uint(SHIFT)).add(x);

        const hL = currBuf.element(idxL);
        const hR = currBuf.element(idxR);
        const hU = currBuf.element(idxU);
        const hD = currBuf.element(idxD);
        const hPrev = prevBuf.element(idx);

        let hNext = hL.add(hR).add(hU).add(hD).mul(0.5).sub(hPrev).mul(this.uDamping);

        const fx = float(x);
        const fy = float(y);
        const fullG = float(GRID);

        for (let i = 0; i < DROP_SLOTS; i++) {
          const drop = this.uDrops[i];
          const rawDx = fx.sub(drop.x).abs();
          const rawDy = fy.sub(drop.y).abs();
          const dx = rawDx.min(fullG.sub(rawDx));
          const dy = rawDy.min(fullG.sub(rawDy));
          const d2 = dx.mul(dx).add(dy.mul(dy));
          const gauss = exp(d2.negate().mul(drop.z)).mul(drop.w);
          hNext = hNext.add(gauss);
        }

        hNext = clamp(hNext, float(-1.0), float(1.0));
        nextBuf.element(idx).assign(hNext);

        const nx = clamp(hL.sub(hR).mul(2.5), float(-1.0), float(1.0));
        const nz = clamp(hU.sub(hD).mul(2.5), float(-1.0), float(1.0));

        const outRgba = vec4(
          nx.mul(0.5).add(0.5),
          nz.mul(0.5).add(0.5),
          hNext.mul(0.5).add(0.5),
          float(1.0)
        );
        textureStore(this.rippleTexture, uvec2(x, y), outRgba);
      })().compute(COUNT);
    };

    this._kernels = [
      makeWaveKernel(buf0, buf1, buf2),
      makeWaveKernel(buf1, buf2, buf0),
      makeWaveKernel(buf2, buf0, buf1)
    ];

    try {
      this.renderer.compute(this._kernels[0]);
      this._stepIndex = 1;
    } catch (e) {
      console.warn('RippleCompute initial compute fallback:', e);
      this.isWebGPU = false;
    }
  }

  /**
   * Advances the WebGPU 2D wave PDE at fixed 36Hz physical propagation steps (max 1 dispatch/frame),
   * injecting Marshall–Palmer varied raindrops + queued footstep/drip disturbances!
   */
  update(simDt, rainIntensity, wetness) {
    if (!this.isWebGPU || !this._kernels || !this.enabled || simDt <= 0.00001) return;

    this._accum = Math.min(this._accum + simDt, 0.055);
    const fixedStep = 1.0 / 36.0;
    let steps = 0;

    while (this._accum >= fixedStep && steps < 1) {
      this._accum -= fixedStep;
      steps++;

      for (let i = 0; i < DROP_SLOTS; i++) {
        this.uDrops[i].value.set(-100, -100, 0.22, 0.0);
      }

      let slot = 0;
      // 1. Drain any world-space footstep or heavy awning-drip impulses first!
      while (this._injectedImpulses.length > 0 && slot < DROP_SLOTS) {
        const imp = this._injectedImpulses.shift();
        this.uDrops[slot].value.set(imp.cx, imp.cy, imp.invR2, imp.amp * this.intensityScale);
        slot++;
      }

      // 2. Spawn organic Marshall–Palmer varied rain impacts across standing water
      if (wetness > 0.14) {
        // After Rain (rain=0): sparse lingering drips (~0.04/step); Light Rain: crisp isolated rings;
        // Heavy / Torrential Rain: rich overlapping interference pattern!
        const dropRate = (0.035 + Math.pow(rainIntensity, 1.15) * 6.8) * this.intensityScale;
        this._dropCooldown += dropRate;
        while (this._dropCooldown >= 1.0 && slot < DROP_SLOTS) {
          this._dropCooldown -= 1.0;
          const cx = Math.random() * GRID;
          const cy = Math.random() * GRID;
          // Varied droplet nuclei: tiny 2mm drizzle rings -> occasional fat 5mm storm drops
          const dropSize = Math.pow(Math.random(), 1.6);
          const invR2 = 0.36 - dropSize * 0.24; // tight small nuclei [0.12 .. 0.36]
          const amp = -(0.16 + dropSize * 0.42) * (0.62 + rainIntensity * 0.48) * this.intensityScale;
          this.uDrops[slot].value.set(cx, cy, invR2, amp);
          slot++;
        }
      }

      // Slightly higher viscous damping during torrential rain preserves recognizable street reflections!
      this.uDamping.value = 0.968 - rainIntensity * 0.015;

      this.renderer.compute(this._kernels[this._stepIndex]);
      this._stepIndex = (this._stepIndex + 1) % 3;
    }
  }
}
