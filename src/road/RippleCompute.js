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

/**
 * RippleCompute — Genuine Native WebGPU Compute Shader 2D Wave-Equation Ripple Simulation.
 *
 * Simulates physical shallow-water wave propagation on a seamlessly tileable 256x256 GPU height-field:
 *   h_next = ((h_L + h_R + h_U + h_D) * 0.5 - h_prev) * damping + gaussianRainImpacts
 *
 * Uses a 3-buffer zero-copy ring (buf0, buf1, buf2) cycled across 3 precompiled compute dispatches,
 * deriving finite-difference wave slope normals (dH/dx, dH/dz) and writing them directly into a
 * bilinearly-filtered, tileable StorageTexture (R=nx, G=nz, B=height, A=1) sampled by PuddleMaterial!
 */
export class RippleCompute {
  constructor(renderer, isWebGPU = true) {
    this.renderer = renderer;
    this.isWebGPU = isWebGPU;
    this.gridSize = GRID;

    // Tileable bilinearly-filtered StorageTexture written by compute shader & sampled in fragment shader
    this.rippleTexture = new THREE.StorageTexture(GRID, GRID);
    this.rippleTexture.wrapS = THREE.RepeatWrapping;
    this.rippleTexture.wrapT = THREE.RepeatWrapping;
    this.rippleTexture.magFilter = THREE.LinearFilter;
    this.rippleTexture.minFilter = THREE.LinearFilter;
    this.rippleTexture.colorSpace = THREE.NoColorSpace;

    // Neutral fallback DataTexture (flat normal 0.5, 0.5, 0.5) if WebGL2 fallback is ever active
    const neutral = new Uint8Array([128, 128, 128, 255]);
    this.fallbackTexture = new THREE.DataTexture(neutral, 1, 1, THREE.RGBAFormat);
    this.fallbackTexture.needsUpdate = true;

    this.uDamping = uniform(0.962);
    // 4 raindrop impulse slots per compute step: (cx [0..255], cy [0..255], invRadiusSq, amplitude)
    this.uDrops = [
      uniform(new THREE.Vector4(-100, -100, 0.14, 0.0)),
      uniform(new THREE.Vector4(-100, -100, 0.14, 0.0)),
      uniform(new THREE.Vector4(-100, -100, 0.14, 0.0)),
      uniform(new THREE.Vector4(-100, -100, 0.14, 0.0))
    ];

    this._stepIndex = 0;
    this._accum = 0;
    this._dropCooldown = 0;

    if (this.isWebGPU) {
      this._initComputePipeline();
    }
  }

  get texture() {
    return this.isWebGPU ? this.rippleTexture : this.fallbackTexture;
  }

  _initComputePipeline() {
    // 3 zero-initialized GPU storage buffers for zero-copy 3-ring wave PDE stepping
    const buf0 = instancedArray(COUNT, 'float');
    const buf1 = instancedArray(COUNT, 'float');
    const buf2 = instancedArray(COUNT, 'float');

    const makeWaveKernel = (prevBuf, currBuf, nextBuf) => {
      return Fn(() => {
        const idx = uint(instanceIndex);
        const x = idx.bitAnd(uint(MASK));
        const y = idx.shiftRight(uint(SHIFT));

        // Seamless toroidal neighbor indices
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

        // Classic stable 2D wave PDE step with viscous water damping
        let hNext = hL.add(hR).add(hU).add(hD).mul(0.5).sub(hPrev).mul(this.uDamping);

        // Inject up to 4 localized Gaussian raindrop impact impulses (toroidal distance!)
        const fx = float(x);
        const fy = float(y);
        const halfG = float(GRID * 0.5);
        const fullG = float(GRID);

        for (let i = 0; i < 4; i++) {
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

        // Derive finite-difference water surface slope (dH/dx, dH/dz) for physically accurate reflection distortion!
        const nx = clamp(hL.sub(hR).mul(2.4), float(-1.0), float(1.0));
        const nz = clamp(hU.sub(hD).mul(2.4), float(-1.0), float(1.0));

        const outRgba = vec4(
          nx.mul(0.5).add(0.5),
          nz.mul(0.5).add(0.5),
          hNext.mul(0.5).add(0.5),
          float(1.0)
        );
        textureStore(this.rippleTexture, uvec2(x, y), outRgba);
      })().compute(COUNT);
    };

    // Pre-compile all 3 cyclic permutations (zero per-frame allocations!)
    this._kernels = [
      makeWaveKernel(buf0, buf1, buf2),
      makeWaveKernel(buf1, buf2, buf0),
      makeWaveKernel(buf2, buf0, buf1)
    ];

    // Warm up 1 initial frame to fill StorageTexture with valid neutral normals before first scene render
    try {
      this.renderer.compute(this._kernels[0]);
      this._stepIndex = 1;
    } catch (e) {
      console.warn('RippleCompute initial compute fallback:', e);
      this.isWebGPU = false;
    }
  }

  /**
   * Advances the WebGPU 2D wave PDE at fixed 36Hz physical propagation steps (max 1 dispatch/frame for smooth FPS!),
   * injecting raindrop impacts proportional to rainIntensity + lingering awning drips!
   */
  update(dt, rainIntensity, wetness) {
    if (!this.isWebGPU || !this._kernels) return;

    this._accum = Math.min(this._accum + dt, 0.055);
    const fixedStep = 1.0 / 36.0;
    let steps = 0;

    while (this._accum >= fixedStep && steps < 1) {
      this._accum -= fixedStep;
      steps++;

      // Clear impulse slots
      for (let i = 0; i < 4; i++) {
        this.uDrops[i].value.set(-100, -100, 0.22, 0.0);
      }

      if (wetness > 0.15) {
        // Number of new drops per step scales smoothly from calm after-rain drips to storm downpour
        const dropRate = 0.06 + rainIntensity * 2.6;
        let slot = 0;

        // Deterministic fractional drop spawner
        this._dropCooldown += dropRate;
        while (this._dropCooldown >= 1.0 && slot < 4) {
          this._dropCooldown -= 1.0;
          const cx = Math.random() * GRID;
          const cy = Math.random() * GRID;
          // Smaller tighter droplets with realistic varied diameters (2.0..3.6 texels)
          const invR2 = 0.12 + Math.random() * 0.24;
          const amp = -(0.22 + Math.random() * 0.34) * (0.65 + rainIntensity * 0.45);
          this.uDrops[slot].value.set(cx, cy, invR2, amp);
          slot++;
        }
      }

      // Slightly higher wave damping during heavy rain keeps surface choppy without turning chaotic
      this.uDamping.value = 0.966 - rainIntensity * 0.012;

      this.renderer.compute(this._kernels[this._stepIndex]);
      this._stepIndex = (this._stepIndex + 1) % 3;
    }
  }
}
