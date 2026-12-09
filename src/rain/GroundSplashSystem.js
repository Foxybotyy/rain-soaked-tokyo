import * as THREE from 'three/webgpu';
import {
  vec2,
  vec3,
  vec4,
  float,
  uniform,
  varying,
  attribute,
  texture,
  positionLocal,
  cameraPosition,
  uv,
  clamp,
  smoothstep,
  fract,
  mod,
  sin,
  length,
  normalize,
  cross,
  mix,
  pow
} from 'three/tsl';
import { ROAD_FIELD_BOUNDS } from '../road/RoadDamageSystem.js';
import { COLLISION_BOUNDS } from './RainCollisionSystem.js';

const MAX_SPLASH_LIGHTS = 8;

/**
 * GroundSplashSystem — Surface-Aware 3D Micro-Splashes, Rebound Droplets & Footstep Puddle Bursts (Sections 11 & 28).
 *
 * Features:
 *  - Up to 2,600 GPU-instanced micro-splash crowns & upward-rebounding mist droplets (0.6..3.2 cm high, 0.06..0.22s life!)
 *  - Reads BOTH the 512x1024 RainCollisionSystem map (zero splashes under roofs/awnings, gradual edge transition!)
 *    AND the physical roadFieldTexture (exact uneven road elevation + standing puddle pool bias!)
 *  - Surface-material aware: standing puddles spawn crisp radial micro-crowns; saturated asphalt spawns tiny vertical rebound droplets;
 *    dry asphalt stays calm!
 *  - Illuminated dynamically by the nearest real streetlights, warm ramen lamps & vending machines + lightning!
 *  - Includes an interactive CPU-triggered Footstep Puddle Splash Burst pool when walking through puddles!
 */
export class GroundSplashSystem {
  constructor(worldScene, roadFieldTexture, collisionSystem, lightingSystem, wetnessUniforms, initialCount = 1800) {
    this.world = worldScene;
    this.scene = worldScene.scene;
    this.roadFieldTexture = roadFieldTexture;
    this.collision = collisionSystem;
    this.lighting = lightingSystem;
    this.uniforms = wetnessUniforms;

    this.maxCount = 2600;
    this.activeCount = Math.min(this.maxCount, initialCount);
    this.enabled = true;

    this.uCamCenter = uniform(new THREE.Vector3(0, 1.6, 0));
    this.uSimTime = uniform(0.0);
    this.uSplashIntensity = uniform(1.0);

    this._buildMicroCrowns();
    this._buildFootstepSplashPool();
  }

  _buildMicroCrowns() {
    const count = this.maxCount;
    const baseGeo = new THREE.PlaneGeometry(0.036, 0.030);
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      seeds[i * 4 + 0] = Math.random(); // x in wrap box
      seeds[i * 4 + 1] = Math.random(); // phase offset
      seeds[i * 4 + 2] = Math.random(); // z in wrap box
      seeds[i * 4 + 3] = (i * 0.61803398875) % 1.0; // smooth quasi-random intensity slot
    }

    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = baseGeo.index;
    instGeo.attributes.position = baseGeo.attributes.position;
    instGeo.attributes.uv = baseGeo.attributes.uv;
    instGeo.setAttribute('aImpact', new THREE.InstancedBufferAttribute(seeds, 4));
    instGeo.instanceCount = this.activeCount;

    const aImpact = attribute('aImpact', 'vec4');
    const cMinX = float(COLLISION_BOUNDS.minX);
    const cInvX = float(1.0 / (COLLISION_BOUNDS.maxX - COLLISION_BOUNDS.minX));
    const cMinZ = float(COLLISION_BOUNDS.minZ);
    const cInvZ = float(1.0 / (COLLISION_BOUNDS.maxZ - COLLISION_BOUNDS.minZ));

    const rMinX = float(ROAD_FIELD_BOUNDS.minX);
    const rInvX = float(1.0 / (ROAD_FIELD_BOUNDS.maxX - ROAD_FIELD_BOUNDS.minX));
    const rMinZ = float(ROAD_FIELD_BOUNDS.minZ);
    const rInvZ = float(1.0 / (ROAD_FIELD_BOUNDS.maxZ - ROAD_FIELD_BOUNDS.minZ));

    const mat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide
    });

    // Camera-wrapped world-space road splash area (16m wide x 26m deep around viewer)
    const wx = mod(aImpact.x.mul(16.0).sub(this.uCamCenter.x), float(16.0)).add(this.uCamCenter.x).sub(8.0);
    const wz = mod(aImpact.z.mul(26.0).sub(this.uCamCenter.z), float(26.0)).add(this.uCamCenter.z).sub(13.0);

    // 1. Sample 512x1024 Collision & Soft Shelter Exposure Map -> zero splashes beneath awnings/roofs!
    const shUV = clamp(vec2(wx.sub(cMinX).mul(cInvX), wz.sub(cMinZ).mul(cInvZ)), vec2(0.002), vec2(0.998));
    const colSample = texture(this.collision.texture, shUV);
    const roofH = colSample.r.mul(20.0);
    const softExposure = colSample.g;
    const exposed = float(1.0).sub(smoothstep(0.18, 0.45, roofH)).mul(smoothstep(0.12, 0.72, softExposure));

    // 2. Sample Road Elevation & Standing Puddle Pool Bias
    const rfUV = clamp(vec2(wx.sub(rMinX).mul(rInvX), wz.sub(rMinZ).mul(rInvZ)), vec2(0.002), vec2(0.998));
    const rfSample = texture(this.roadFieldTexture, rfUV);
    const roadY = rfSample.r.mul(0.12).sub(0.06);
    const puddleBias = rfSample.a; // higher in depressions, wheel tracks & gutters!
    const isPuddle = smoothstep(float(0.68).sub(this.uniforms.uPuddleLevel.mul(0.42)), float(0.84).sub(this.uniforms.uPuddleLevel.mul(0.32)), puddleBias);

    // 3. Surface-aware activation: dry asphalt has almost none; wet asphalt has fine rebounds; puddles have crisp crowns!
    const rainFactor = smoothstep(0.03, 0.92, this.uniforms.uRainIntensity);
    const surfaceBoost = mix(float(0.35), float(1.0), this.uniforms.uWetness).mul(mix(float(0.68), float(1.25), isPuddle));
    const active = smoothstep(aImpact.w.sub(0.025), aImpact.w.add(0.025), rainFactor.mul(surfaceBoost)).mul(exposed);

    // 4. Short-lived physical parabolic splash crown (0.07..0.22s life, 0.8..3.2 cm max height!)
    const freq = float(4.2).add(aImpact.w.mul(4.5)); // 4.2..8.7 Hz -> 0.11..0.23s lifetime!
    const cycle = fract(this.uSimTime.mul(freq).add(aImpact.y));
    const maxBounce = mix(float(0.065), float(0.125), isPuddle).mul(float(0.65).add(this.uniforms.uRainIntensity.mul(0.50)));
    const bounceH = cycle.mul(float(1.0).sub(cycle)).mul(maxBounce); // peaks at 1.6..3.2 cm!
    const expandW = mix(float(0.38), float(0.60), isPuddle).add(cycle.mul(mix(float(0.55), float(1.18), isPuddle)));
    const worldPos = vec3(wx, roadY.add(bounceH).add(0.005), wz);

    const toCam = normalize(cameraPosition.sub(worldPos));
    const right = normalize(cross(vec3(0, 1, 0), toCam));

    mat.positionNode = worldPos
      .add(right.mul(positionLocal.x.mul(expandW).mul(active)))
      .add(vec3(0, positionLocal.y.mul(float(0.55).add(sin(cycle.mul(3.14159)).mul(0.65))).mul(active), 0));

    // 5. Real-time per-vertex illumination from nearest streetlights, warm storefronts, vending machines & lightning!
    const skyFlash = this.uniforms.uLightningFlash;
    let litCol = vec3(0.14, 0.17, 0.22).add(vec3(0.6, 0.72, 0.9).mul(skyFlash));
    let lightSum = skyFlash.mul(1.2);
    for (let i = 0; i < MAX_SPLASH_LIGHTS; i++) {
      const lp = this.lighting.posUniforms[i];
      const lc = this.lighting.colUniforms[i];
      const d = length(worldPos.sub(lp.xyz));
      const att = clamp(float(1.0).sub(d.div(lp.w)), float(0.0), float(1.0));
      const f = att.mul(att);
      litCol = litCol.add(lc.mul(f).mul(1.55));
      lightSum = lightSum.add(f);
    }

    const camFade = float(1.0).sub(smoothstep(8.5, 16.5, length(cameraPosition.sub(worldPos))));
    const lifeAlpha = pow(sin(cycle.mul(3.14159)), float(1.4));
    const lightVis = clamp(float(0.14).add(lightSum.mul(0.45)), float(0.12), float(0.65));

    // Pass lighting & puddle blend once per vertex via varying() -> zero fragment light loop!
    const vSplashCol = varying(vec4(litCol, isPuddle), 'vSplashCol');
    const vSplashAlpha = varying(
      lifeAlpha.mul(camFade).mul(active).mul(lightVis).mul(this.uSplashIntensity),
      'vSplashAlpha'
    );

    // 6. Delicate hollow splash crown (in puddles) morphing into tiny vertical rebound bead (on wet asphalt!)
    const uEdge = uv().x.sub(0.5).abs().mul(2.0);
    const vFade = pow(sin(uv().y.mul(3.14159)), float(1.3));
    const crownMask = smoothstep(0.24, 0.68, uEdge).mul(float(1.0).sub(smoothstep(0.76, 1.0, uEdge)));
    const beadMask = float(1.0).sub(smoothstep(0.05, 0.36, uEdge)).mul(smoothstep(0.2, 0.85, uv().y));
    const silhouette = mix(beadMask.mul(0.85), crownMask.add(beadMask.mul(0.35)), vSplashCol.w);

    mat.colorNode = vSplashCol.xyz;
    mat.opacityNode = clamp(silhouette.mul(vFade).mul(vSplashAlpha), float(0.0), float(0.58));

    this.mesh = new THREE.Mesh(instGeo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
    this.scene.add(this.mesh);
  }

  /**
   * Lightweight reusable 3D droplet pool for physical wet puddle footstep splash bursts (Section 28)!
   */
  _buildFootstepSplashPool() {
    const N = 48;
    const geo = new THREE.SphereGeometry(0.008, 5, 4);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xc8daf0,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    this._footMesh = new THREE.InstancedMesh(geo, mat, N);
    this._footMesh.frustumCulled = false;
    this._footMesh.renderOrder = 12;
    this._footParticles = [];
    this._footDummy = new THREE.Object3D();

    for (let i = 0; i < N; i++) {
      this._footParticles.push({
        active: false,
        x: 0, y: -10, z: 0,
        vx: 0, vy: 0, vz: 0,
        age: 0, maxAge: 0.25, scale: 1
      });
      this._footDummy.position.set(0, -10, 0);
      this._footDummy.scale.setScalar(0.0001);
      this._footDummy.updateMatrix();
      this._footMesh.setMatrixAt(i, this._footDummy.matrix);
    }
    this._footMesh.instanceMatrix.needsUpdate = true;
    this._footCursor = 0;
    this.scene.add(this._footMesh);
  }

  /**
   * Emits a restrained physical ring of tiny water droplets around a footstep in standing water!
   */
  spawnFootstepSplash(x, z, puddleDepth01, walkSpeed = 1.45) {
    if (!this.enabled || puddleDepth01 < 0.28) return;
    const baseY = this.collision.sampleAt(x, z).groundY + 0.015;
    const dropCount = Math.min(14, Math.round(5 + puddleDepth01 * 7));
    const speedMult = Math.max(0.55, Math.min(1.45, walkSpeed / 1.45));

    for (let i = 0; i < dropCount; i++) {
      const p = this._footParticles[this._footCursor];
      this._footCursor = (this._footCursor + 1) % this._footParticles.length;
      const ang = (i / dropCount) * Math.PI * 2.0 + (Math.random() - 0.5) * 0.4;
      const rSpd = (0.35 + Math.random() * 0.55) * speedMult;
      p.active = true;
      p.x = x + Math.cos(ang) * 0.06;
      p.y = baseY;
      p.z = z + Math.sin(ang) * 0.06;
      p.vx = Math.cos(ang) * rSpd;
      p.vy = (0.65 + Math.random() * 0.72) * speedMult * (0.6 + puddleDepth01 * 0.45);
      p.vz = Math.sin(ang) * rSpd;
      p.age = 0;
      p.maxAge = 0.14 + Math.random() * 0.14;
      p.scale = 0.65 + Math.random() * 0.75;
    }
  }

  setParticleCount(count) {
    this.activeCount = Math.min(this.maxCount, Math.max(300, Math.floor(count)));
    if (this.mesh) {
      this.mesh.geometry.instanceCount = this.activeCount;
    }
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (this.mesh) this.mesh.visible = enabled;
    if (this._footMesh) this._footMesh.visible = enabled;
  }

  update(simDt, camera) {
    this.uCamCenter.value.copy(camera.position);
    this.uSimTime.value += simDt;

    // Step lightweight footstep splash droplets
    let dirty = false;
    for (let i = 0; i < this._footParticles.length; i++) {
      const p = this._footParticles[i];
      if (!p.active) continue;
      dirty = true;
      p.age += simDt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this._footDummy.position.set(0, -10, 0);
        this._footDummy.scale.setScalar(0.0001);
        this._footDummy.updateMatrix();
        this._footMesh.setMatrixAt(i, this._footDummy.matrix);
        continue;
      }
      p.vy -= 9.81 * simDt;
      p.x += p.vx * simDt;
      p.y += p.vy * simDt;
      p.z += p.vz * simDt;
      const fade = 1.0 - p.age / p.maxAge;
      this._footDummy.position.set(p.x, p.y, p.z);
      this._footDummy.scale.setScalar(p.scale * (0.4 + fade * 0.8));
      this._footDummy.updateMatrix();
      this._footMesh.setMatrixAt(i, this._footDummy.matrix);
    }
    if (dirty) {
      this._footMesh.instanceMatrix.needsUpdate = true;
    }
  }
}
