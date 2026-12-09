import * as THREE from 'three/webgpu';
import {
  Fn,
  instancedArray,
  instanceIndex,
  textureLoad,
  uniform,
  float,
  int,
  ivec2,
  vec2,
  vec3,
  vec4,
  clamp,
  smoothstep,
  sin,
  cos,
  exp,
  fract,
  floor,
  abs,
  max,
  min,
  select
} from 'three/tsl';
import { COLLISION_BOUNDS } from './RainCollisionSystem.js';

/**
 * RainComputeSystem — Native WebGPU GPU Compute Physical Rainfall Simulation (Sections 2, 3, 4, 7, 9).
 *
 * Simulates up to 140,000 individual water droplets entirely on the GPU via StorageBuffers:
 *  - posBuf  (vec4): world-space (x, y, z) + lifetimeAge
 *  - velBuf  (vec4): physical 3D velocity (vx, vy, vz) + droplet diameter (mm)
 *  - metaBuf (vec4): stable random seed, optical sparkle variation, collision state [0=air, 1=occluded], density slot [0..1]
 *
 * Physics implemented in the WebGPU compute kernel:
 *  - Simplified Marshall–Palmer raindrop diameter distribution (0.35mm .. 4.8mm; bulk 0.6..2.2mm, rare fat 4mm+ drops)
 *  - Physically calibrated aerodynamic terminal velocities (0.5mm ~ 2.1m/s, 1mm ~ 4.3m/s, 2mm ~ 6.7m/s, 3mm ~ 8.1m/s, 5mm ~ 9.1m/s)
 *  - Gravity + size-dependent drag relaxing toward local 3D wind velocity (fine droplets drift strongly in wind; heavy drops punch straight down!)
 *  - Coherent 3D spatial wind turbulence + urban height boundary-layer profile + alley cross-draft channeling!
 *  - Genuine persistent world-space particle movement inside an adaptive camera-centered volume (W=38m, D=56m, H=20m) —
 *    walking leaves raindrops at their real world coordinates and smoothly recycles drops leaving the box!
 *  - Direct GPU texel lookup (`textureLoad`) into the 512x1024 environmental collision heightmap so raindrops NEVER pass through
 *    building roofs, awnings, balconies, or the uneven road surface!
 */
export const MAX_RAIN_COMPUTE_PARTICLES = 140000;

export class RainComputeSystem {
  constructor(renderer, isWebGPU, collisionSystem, windFieldSystem, initialCount = 64000) {
    this.renderer = renderer;
    this.isWebGPU = isWebGPU;
    this.collision = collisionSystem;
    this.wind = windFieldSystem;
    this.maxCount = MAX_RAIN_COMPUTE_PARTICLES;
    this.activeCount = Math.min(this.maxCount, Math.max(4000, initialCount));

    // Adaptive camera-centered world-space volume covering Near (0.4-5m), Mid (5-25m), and Far (25-56m) zones
    this.volW = 36.0;
    this.volH = 20.0;
    this.volD = 54.0;

    // Shared compute simulation uniforms
    this.uDt = uniform(0.016);
    this.uSimTime = uniform(0.0);
    this.uCamCenter = uniform(new THREE.Vector3(0, 1.7, -8.0));
    this.uRainDensity = uniform(0.38);       // active droplet fraction [0..1]
    this.uDropSizeScale = uniform(1.0);      // preset diameter shift (drizzle smaller, torrential larger!)
    this.uCollisionEnabled = uniform(1.0);   // developer toggle to compare with/without roof occlusion

    this._createStorageBuffers();

    this.computeUpdate = null;
    if (this.isWebGPU) {
      this._buildComputeKernel();
    }
  }

  _createStorageBuffers() {
    const N = this.maxCount;
    this.posBuf = instancedArray(N, 'vec4');
    this.velBuf = instancedArray(N, 'vec4');
    this.metaBuf = instancedArray(N, 'vec4');

    const posArr = this.posBuf.value.array;
    const velArr = this.velBuf.value.array;
    const metaArr = this.metaBuf.value.array;

    const halfW = this.volW * 0.5;
    const halfD = this.volD * 0.5;

    // Deterministic seeded PRNG for stable organic initial Marshall–Palmer particle field
    let s = 20260411;
    const rand = () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296.0;
    };

    for (let i = 0; i < N; i++) {
      const seed = rand();
      // Stratified depth distribution via uniform seed: ALWAYS 45% near/mid high-detail zone, 55% full 36x54m volume
      // regardless of Low (16k), High (64k), or Ultra (140k) particle budget!
      const isNearPool = seed < 0.45;
      const rx = isNearPool ? (rand() - 0.5) * 18.0 : (rand() - 0.5) * this.volW;
      const rz = isNearPool ? (rand() - 0.5) * 26.0 - 4.0 : (rand() - 0.5) * this.volD - 10.0;
      const ry = rand() * this.volH;

      // Simplified Marshall–Palmer exponential droplet diameter distribution:
      // P(d) ~ exp(-lambda * d) -> d = 0.35 + (-ln(1 - u*0.97)) * 0.88 clamped to [0.35, 4.8] mm!
      const uMP = rand();
      const diamMm = Math.min(4.8, Math.max(0.35, 0.35 + (-Math.log(1.0 - uMP * 0.965)) * 0.85));

      // Physical Atlas–Ulbrich empirical terminal velocity in m/s:
      //   0.5mm -> 2.1 m/s | 1.0mm -> 4.2 m/s | 2.0mm -> 6.6 m/s | 3.0mm -> 8.1 m/s | 5.0mm -> 9.2 m/s
      const vTerm = 9.45 * (1.0 - Math.exp(-0.58 * Math.pow(diamMm, 1.15)));

      const i4 = i * 4;
      posArr[i4 + 0] = rx;
      posArr[i4 + 1] = ry;
      posArr[i4 + 2] = rz;
      posArr[i4 + 3] = rand(); // initial life phase

      velArr[i4 + 0] = 0.65;
      velArr[i4 + 1] = -vTerm;
      velArr[i4 + 2] = -0.35;
      velArr[i4 + 3] = diamMm;

      metaArr[i4 + 0] = seed;                      // stable seed (also stratifies near vs far zone cleanly!)
      metaArr[i4 + 1] = 0.55 + rand() * 0.90;      // optical intensity / refractive glint variation
      metaArr[i4 + 2] = 0.0;                       // collision/occluded flag (0 = active in air)
      metaArr[i4 + 3] = (i * 0.61803398875) % 1.0; // golden-ratio quasi-random density slot [0..1]
    }

    this.posBuf.value.needsUpdate = true;
    this.velBuf.value.needsUpdate = true;
    this.metaBuf.value.needsUpdate = true;
  }

  _buildComputeKernel() {
    const colTex = this.collision.texture;
    const texW = float(COLLISION_BOUNDS.width);
    const texH = float(COLLISION_BOUNDS.height);
    const maxIX = int(COLLISION_BOUNDS.width - 1);
    const maxIY = int(COLLISION_BOUNDS.height - 1);
    const minX = float(COLLISION_BOUNDS.minX);
    const invSpanX = float(1.0 / (COLLISION_BOUNDS.maxX - COLLISION_BOUNDS.minX));
    const minZ = float(COLLISION_BOUNDS.minZ);
    const invSpanZ = float(1.0 / (COLLISION_BOUNDS.maxZ - COLLISION_BOUNDS.minZ));

    const vW = float(this.volW);
    const vH = float(this.volH);
    const vD = float(this.volD);
    const halfW = float(this.volW * 0.5);
    const halfD = float(this.volD * 0.5);

    const windVel = this.wind.uniforms.uWindVelocity;
    const windTurb = this.wind.uniforms.uWindTurbulence;
    const windTime = this.wind.uniforms.uWindTime;

    const kernelFn = Fn(() => {
      const idx = instanceIndex;
      const pNode = this.posBuf.element(idx);
      const vNode = this.velBuf.element(idx);
      const mNode = this.metaBuf.element(idx);

      const pos = pNode.xyz.toVar();
      const life = pNode.w.toVar();
      const vel = vNode.xyz.toVar();
      const baseDiam = vNode.w;
      const seed = mNode.x;
      const optVar = mNode.y;
      const densitySlot = mNode.w;

      // Effective droplet diameter shifted softly by weather preset (drizzle smaller -> torrential heavier)
      const diam = clamp(baseDiam.mul(this.uDropSizeScale), float(0.28), float(5.0));

      // Physical Atlas-Ulbrich terminal velocity (m/s): 0.5mm ~ 2.1, 1mm ~ 4.2, 2mm ~ 6.7, 3mm ~ 8.1, 5mm ~ 9.2
      const vTerm = float(9.45).mul(
        float(1.0).sub(exp(diam.pow(1.15).mul(-0.58)))
      );

      // Inverse mass wind susceptibility: 0.4mm drizzle responds strongly; 4mm drops punch straight through gusts!
      const windSuscept = clamp(float(1.45).div(diam.add(0.42)), float(0.24), float(1.35));

      // Urban height boundary-layer wind gradient (calmer at street level y=0..2m, stronger near rooftops y=8..18m!)
      const heightFactor = clamp(pos.y.div(11.0), float(0.0), float(1.0)).pow(0.45).mul(0.68).add(0.38);

      // Alleyway cross-draft channeling around side alleys (z ~ -18.7 and z ~ -38.5)
      const alleyA = float(1.0).sub(smoothstep(0.0, 2.8, abs(pos.z.add(18.7))));
      const alleyB = float(1.0).sub(smoothstep(0.0, 2.8, abs(pos.z.add(38.5))));
      const alleyBoost = float(1.0).add(alleyA.add(alleyB).mul(0.55));

      // Street canyon attenuation close to walls (|x| > 2.6m at low altitude slows cross-wind)
      const canyonDamp = float(1.0).sub(
        smoothstep(2.4, 3.6, abs(pos.x)).mul(float(1.0).sub(smoothstep(4.5, 9.5, pos.y))).mul(0.45)
      );

      // Coherent 3D trigonometric atmospheric eddy turbulence (neighboring drops share air currents!)
      const sp = pos.mul(0.22);
      const wt = windTime;
      const turbX = sin(sp.y.mul(1.7).add(wt.mul(1.3)).add(sp.z.mul(0.85)))
        .mul(cos(sp.x.mul(1.1).sub(wt.mul(0.7))))
        .mul(windTurb)
        .mul(1.9);
      const turbZ = cos(sp.y.mul(1.5).sub(wt.mul(1.1)).add(sp.x.mul(0.95)))
        .mul(sin(sp.z.mul(1.2).add(wt.mul(0.6))))
        .mul(windTurb)
        .mul(1.9);
      const turbY = sin(sp.x.mul(1.4).add(sp.z.mul(1.3)).add(wt.mul(1.5)))
        .mul(windTurb)
        .mul(0.45);

      const targetVx = windVel.x.mul(heightFactor).mul(alleyBoost).mul(canyonDamp).add(turbX).mul(windSuscept);
      const targetVz = windVel.z.mul(heightFactor).mul(canyonDamp).add(turbZ).mul(windSuscept);
      const targetVy = vTerm.negate().add(turbY.mul(windSuscept));

      // Aerodynamic drag relaxation toward physical terminal velocity & local air current
      const dragRate = float(2.8).add(windSuscept.mul(2.4));
      const relax = clamp(this.uDt.mul(dragRate), float(0.0), float(0.85));
      vel.x.assign(vel.x.add(targetVx.sub(vel.x).mul(relax)));
      vel.y.assign(vel.y.add(targetVy.sub(vel.y).mul(relax)));
      vel.z.assign(vel.z.add(targetVz.sub(vel.z).mul(relax)));

      // Integrate persistent world-space position
      pos.assign(pos.add(vel.mul(this.uDt)));
      life.assign(life.add(this.uDt));

      // Check world-space collision heightmap via exact GPU texel lookup (`textureLoad`, zero sampler issues!)
      const uCol = clamp(pos.x.sub(minX).mul(invSpanX), float(0.0), float(0.999));
      const vCol = clamp(pos.z.sub(minZ).mul(invSpanZ), float(0.0), float(0.999));
      const ix = clamp(int(floor(uCol.mul(texW))), int(0), maxIX);
      const iy = clamp(int(floor(vCol.mul(texH))), int(0), maxIY);
      const colSample = textureLoad(colTex, ivec2(ix, iy));

      const roofY = colSample.r.mul(20.0);
      const groundY = colSample.a.mul(0.40).sub(0.10);

      // Has the droplet struck the road/sidewalk or entered below an overhanging building roof/awning?
      const hitGround = pos.y.lessThan(groundY.add(0.03));
      const underRoof = roofY.greaterThan(0.25).and(pos.y.lessThan(roofY.add(0.08))).and(this.uCollisionEnabled.greaterThan(0.5));

      // Smoothly wrap particles horizontally into adaptive camera-centered world volume (NO camera-attached rain!)
      const dxCam = pos.x.sub(this.uCamCenter.x);
      const dzCam = pos.z.sub(this.uCamCenter.z);
      const outX = abs(dxCam).greaterThan(halfW);
      const outZ = abs(dzCam).greaterThan(halfD);

      // Wrap X/Z seamlessly while keeping world-space continuity when user walks
      pos.x.assign(select(outX, pos.x.sub(floor(dxCam.add(halfW).div(vW)).mul(vW)), pos.x));
      pos.z.assign(select(outZ, pos.z.sub(floor(dzCam.add(halfD).div(vD)).mul(vD)), pos.z));

      // Respawn above sky cleanly whenever droplet hits ground or leaves vertical bounds
      const needsRespawn = hitGround.or(pos.y.greaterThan(vH.add(1.5)));
      // Stable pseudo-random horizontal re-seeding on respawn prevents visible repeating sheets!
      const h1 = fract(sin(seed.mul(91.73).add(this.uSimTime.mul(1.73)).add(float(idx).mul(0.013))).mul(43758.5453));
      const h2 = fract(sin(seed.mul(173.19).add(this.uSimTime.mul(2.19)).add(float(idx).mul(0.029))).mul(29183.4123));

      // Keep 45% of droplets concentrated in the near/mid street corridor around camera for rich foreground density!
      const isNearBand = seed.lessThan(0.45);
      const respSpanX = select(isNearBand, float(18.0), vW);
      const respSpanZ = select(isNearBand, float(26.0), vD);

      const newX = this.uCamCenter.x.add(h1.sub(0.5).mul(respSpanX));
      const newZ = this.uCamCenter.z.add(h2.sub(0.5).mul(respSpanZ));
      const newY = vH.sub(fract(seed.mul(31.7).add(this.uSimTime)).mul(2.5));

      pos.x.assign(select(needsRespawn, newX, pos.x));
      pos.y.assign(select(needsRespawn, newY, pos.y));
      pos.z.assign(select(needsRespawn, newZ, pos.z));
      life.assign(select(needsRespawn, float(0.0), life));

      // Re-sample collision at final wrapped/respawned position to flag shelter occlusion accurately for the render shader!
      const uCol2 = clamp(pos.x.sub(minX).mul(invSpanX), float(0.0), float(0.999));
      const vCol2 = clamp(pos.z.sub(minZ).mul(invSpanZ), float(0.0), float(0.999));
      const ix2 = clamp(int(floor(uCol2.mul(texW))), int(0), maxIX);
      const iy2 = clamp(int(floor(vCol2.mul(texH))), int(0), maxIY);
      const colSample2 = textureLoad(colTex, ivec2(ix2, iy2));
      const roofY2 = colSample2.r.mul(20.0);
      const isOccluded = roofY2.greaterThan(0.25)
        .and(pos.y.lessThan(roofY2.add(0.05)))
        .and(this.uCollisionEnabled.greaterThan(0.5));

      // Write back updated world-space state to GPU StorageBuffers
      pNode.assign(vec4(pos.x, pos.y, pos.z, life));
      vNode.assign(vec4(vel.x, vel.y, vel.z, baseDiam));
      mNode.assign(vec4(seed, optVar, select(isOccluded.or(underRoof), float(1.0), float(0.0)), densitySlot));
    });

    this.computeUpdate = kernelFn().compute(this.activeCount);

    // Warm up 1 initial compute dispatch to verify WGSL shader compiles cleanly on WebGPU
    try {
      this.renderer.compute(this.computeUpdate);
    } catch (err) {
      console.warn('RainComputeSystem WebGPU compute fallback triggered:', err);
      this.isWebGPU = false;
      this.computeUpdate = null;
    }
  }

  setActiveCount(count) {
    const clamped = Math.min(this.maxCount, Math.max(4000, Math.floor(count)));
    if (clamped === this.activeCount) return;
    this.activeCount = clamped;
    if (this.isWebGPU && this.computeUpdate) {
      this.computeUpdate.count = this.activeCount;
    }
  }

  /**
   * Advances GPU rainfall physics at delta-time (clamped & slow-motion compatible).
   */
  update(simDt, camera, rainDensity, dropSizeScale = 1.0) {
    // Center simulation volume slightly ahead of the camera along the street viewing direction!
    const fwd = this._tmpFwd || (this._tmpFwd = new THREE.Vector3());
    camera.getWorldDirection(fwd);
    this.uCamCenter.value.set(
      camera.position.x + fwd.x * 8.5,
      camera.position.y,
      camera.position.z + fwd.z * 8.5
    );
    this.uDt.value = Math.min(0.045, Math.max(0.0, simDt));
    this.uSimTime.value += this.uDt.value;
    this.uRainDensity.value = rainDensity;
    this.uDropSizeScale.value = dropSizeScale;

    if (this.isWebGPU && this.computeUpdate && rainDensity > 0.001 && simDt > 0.00001) {
      this.renderer.compute(this.computeUpdate);
    }
  }
}
