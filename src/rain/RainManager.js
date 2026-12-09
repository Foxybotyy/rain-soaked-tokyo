import * as THREE from 'three/webgpu';
import { WindFieldSystem } from './WindFieldSystem.js';
import { RainCollisionSystem } from './RainCollisionSystem.js';
import { RainLightingSystem } from './RainLightingSystem.js';
import { RainComputeSystem, MAX_RAIN_COMPUTE_PARTICLES } from './RainComputeSystem.js';
import { createRainParticleMaterial } from './RainParticleMaterial.js';
import { GroundSplashSystem } from './GroundSplashSystem.js';
import { DrippingWaterSystem } from './DrippingWaterSystem.js';
import { SurfaceWetnessSystem } from './SurfaceWetnessSystem.js';
import { samplePuddlePresenceCPU } from '../road/RoadDamageSystem.js';

/**
 * RainManager — Unified Ultra-Realistic WebGPU Rainfall Orchestrator (Section 30).
 *
 * Coordinates every physical rainfall & environmental interaction subsystem:
 *  - WindFieldSystem       (3D coherent urban airflow, turbulence, alley channeling & gusts)
 *  - RainCollisionSystem   (512x1024 RGBA world-space roof/awning heightmap + soft shelter exposure + ground height)
 *  - RainLightingSystem    (Zero-GC 12 nearest streetlights, storefronts, lanterns & vending machines)
 *  - RainComputeSystem     (Native WebGPU compute Marshall–Palmer physics on up to 140k world-space droplets!)
 *  - RainParticleMaterial  (Cinema-exposure velocity-aligned optical streak shader with backlit Mie scattering!)
 *  - GroundSplashSystem    (Surface-aware 3D micro-splash crowns + puddle footstep splash bursts!)
 *  - DrippingWaterSystem   (Awning eaves, canopy corners, rooftop edges, sagging utility cables, signs, leaf tips & downspouts!)
 *  - SurfaceWetnessSystem  (Material-specific rainwater accumulation, puddle expansion & post-rain evaporation!)
 */
export class RainManager {
  constructor({
    renderer,
    isWebGPU,
    worldScene,
    roadFieldTexture,
    rippleCompute,
    wetnessUniforms,
    qualityPreset
  }) {
    this.renderer = renderer;
    this.isWebGPU = isWebGPU;
    this.world = worldScene;
    this.scene = worldScene.scene;
    this.rippleCompute = rippleCompute;
    this.wetnessUniforms = wetnessUniforms;

    this.rainEnabled = true;
    this.timeScale = 1.0;        // Slow-motion inspection multiplier [0.0 .. 1.0] (Section 33)
    this.densityScale = 1.0;     // User raindrop density control [0.2 .. 1.8]
    this.lastComputeMs = 0.0;

    // 1. Core physical field & collision subsystems
    this.windField = new WindFieldSystem();
    this.collision = new RainCollisionSystem(worldScene);
    this.lighting = new RainLightingSystem(worldScene);
    this.surfaceWetness = new SurfaceWetnessSystem(wetnessUniforms);

    // 2. Native WebGPU Compute rainfall particle engine
    const initialRainCount = qualityPreset?.rainCount || 64000;
    const initialSplashCount = qualityPreset?.splashCount || 1800;
    this.compute = new RainComputeSystem(renderer, isWebGPU, this.collision, this.windField, initialRainCount);

    // 3. Cinema-exposure optical rain particle mesh driven directly by GPU storage buffers!
    const { material, uniforms: matUniforms } = createRainParticleMaterial({
      computeSystem: this.compute,
      lightingSystem: this.lighting,
      wetnessUniforms
    });
    this.rainMaterial = material;
    this.rainUniforms = matUniforms;

    const baseGeo = new THREE.PlaneGeometry(1, 1);
    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = baseGeo.index;
    instGeo.attributes.position = baseGeo.attributes.position;
    instGeo.attributes.uv = baseGeo.attributes.uv;
    instGeo.instanceCount = this.compute.activeCount;

    this.rainMesh = new THREE.Mesh(instGeo, this.rainMaterial);
    this.rainMesh.name = 'WebGPUComputeRain';
    this.rainMesh.frustumCulled = false;
    this.rainMesh.renderOrder = 10;
    // Layer 1 renders on main camera ONLY — excludes tens of thousands of raindrops from Planar Reflector pass!
    this.rainMesh.layers.set(1);
    this.scene.add(this.rainMesh);

    // 4. Surface-aware ground micro-splashes + interactive footstep puddle splashes
    this.splashes = new GroundSplashSystem(
      worldScene,
      roadFieldTexture,
      this.collision,
      this.lighting,
      wetnessUniforms,
      initialSplashCount
    );
    if (this.splashes.mesh) this.splashes.mesh.layers.set(1);

    // 5. Rooftop, awning, cable, signage, leaf-tip & downspout dripping runoff
    this.drips = new DrippingWaterSystem(worldScene, this.windField, wetnessUniforms);
    if (this.drips.dripMesh) this.drips.dripMesh.layers.set(1);
    if (this.drips.runoffMesh) this.drips.runoffMesh.layers.set(1);
  }

  /**
   * Apply graphics quality preset particle budgets (Low / High / Ultra).
   */
  setQualityPreset(preset) {
    if (!preset) return;
    this.setParticleCount(preset.rainCount || 64000);
    if (preset.splashCount) {
      this.splashes.setParticleCount(preset.splashCount);
    }
  }

  setParticleCount(count) {
    const c = Math.min(MAX_RAIN_COMPUTE_PARTICLES, Math.max(4000, Math.floor(count)));
    this.compute.setActiveCount(c);
    if (this.rainMesh) {
      this.rainMesh.geometry.instanceCount = c;
    }
  }

  /**
   * Simulated cinema camera shutter speed preset: 250 (1/250s), 120 (1/120s), 60 (1/60s), 30 (1/30s).
   */
  setShutterSpeed(denominator) {
    const d = Math.max(15, Math.min(500, denominator));
    this.rainUniforms.uExposureSec.value = 1.0 / d;
  }

  setStreakScale(val) {
    this.rainUniforms.uStreakScale.value = Math.max(0.25, Math.min(2.5, val));
  }

  setVisibility(val) {
    this.rainUniforms.uVisibility.value = Math.max(0.15, Math.min(2.2, val));
  }

  setDensityScale(val) {
    this.densityScale = Math.max(0.15, Math.min(2.0, val));
  }

  setSplashIntensity(val) {
    this.splashes.uSplashIntensity.value = Math.max(0.0, Math.min(2.0, val));
  }

  setRippleIntensity(val) {
    const v = Math.max(0.0, Math.min(2.0, val));
    if (this.rippleCompute) this.rippleCompute.intensityScale = v;
    this.wetnessUniforms.uRippleStrength.value = Math.min(1.4, (0.20 + this.wetnessUniforms.uRainIntensity.value * 0.72) * v);
  }

  setRainEnabled(enabled) {
    this.rainEnabled = Boolean(enabled);
    if (this.rainMesh) this.rainMesh.visible = this.rainEnabled;
  }

  setCollisionEnabled(enabled) {
    this.compute.uCollisionEnabled.value = enabled ? 1.0 : 0.0;
  }

  setDebugMode(modeInt) {
    this.rainUniforms.uDebugMode.value = modeInt;
  }

  setTimeScale(scale) {
    this.timeScale = Math.max(0.0, Math.min(1.5, scale));
  }

  /**
   * Called by FirstPersonControls whenever the user takes a wet step (Section 28).
   * Spawns subtle 3D footstep puddle droplets + real expanding GPU compute water ripples!
   */
  triggerFootstep(x, z, speed, wetness, precomputedPuddle = null) {
    if (this.world.isPointSheltered(x, z)) return;
    const puddle = precomputedPuddle !== null ? precomputedPuddle : samplePuddlePresenceCPU(x, z, wetness);
    if (puddle > 0.28 && wetness > 0.30) {
      this.splashes.spawnFootstepSplash(x, z, puddle, speed);
      if (this.rippleCompute) {
        const amp = -(0.38 + puddle * 0.42) * Math.min(1.3, speed / 1.45);
        this.rippleCompute.injectWorldImpulse(x, z, 4.5, amp);
      }
    }
  }

  /**
   * Main per-frame update synchronized with weather, camera, buildings, and WebGPU ripples.
   */
  update(dt, camera, weatherState, buildingWetnessSystem = null) {
    const simDt = dt * this.timeScale;

    // 1. Update 3D urban wind field & gusts
    this.windField.update(simDt, weatherState.wind);

    // 2. Update dynamic per-material rainwater absorption, puddle expansion & evaporation
    this.surfaceWetness.update(simDt, weatherState, buildingWetnessSystem);

    // 3. Re-rank 12 nearest streetlights / warm restaurants / vending lights (zero-GC)
    this.lighting.update(camera);

    // 4. Advance GPU Compute rainfall particles (timed for developer telemetry!)
    const effectiveDensity = this.rainEnabled
      ? Math.min(1.0, weatherState.density * this.densityScale)
      : 0.0;

    const t0 = performance.now();
    this.compute.update(simDt, camera, effectiveDensity, weatherState.dropSizeScale);
    this.lastComputeMs = this.lastComputeMs * 0.9 + (performance.now() - t0) * 0.1;

    // 5. Advance GPU 2D Wave-Equation Puddle Ripples (supports slow-motion!)
    if (this.rippleCompute) {
      this.rippleCompute.update(simDt, weatherState.rain, this.surfaceWetness.materials.asphalt);
    }

    // 6. Advance road impact micro-splashes, footstep splashes & architectural dripping runoff
    this.splashes.update(simDt, camera);
    this.drips.update(simDt);
  }

  getTelemetry(camera) {
    const sample = camera ? this.collision.sampleAt(camera.position.x, camera.position.z) : null;
    return {
      activeParticles: this.compute.activeCount,
      windSpeedMps: this.windField.currentSpeed,
      gustStrength: this.windField.currentGust,
      computeMs: this.lastComputeMs,
      sheltered: sample ? sample.roofY > 0.25 : false,
      roofHeight: sample ? sample.roofY : 0,
      exposure: sample ? sample.exposure : 1,
      asphaltWetness: this.surfaceWetness.materials.asphalt,
      puddleLevel: this.surfaceWetness.puddleAccum,
      concreteWetness: this.surfaceWetness.materials.concrete
    };
  }
}
