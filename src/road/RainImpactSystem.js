import * as THREE from 'three/webgpu';
import {
  vec2,
  vec3,
  float,
  uniform,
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
  time
} from 'three/tsl';
import { ROAD_FIELD_BOUNDS } from './RoadDamageSystem.js';

const MAX_IMPACT_LIGHTS = 6;

/**
 * RainImpactSystem — Road-Surface Specific GPU Rain Impact Micro-Splashes & Bouncing Droplet Glints
 *
 * Uses BOTH:
 *  - World-space Shelter Heightmap (prevents impacts under roofs/awnings!)
 *  - Road Field Elevation Texture (seats every impact cleanly at exact physical road elevation!)
 *  - Nearest streetlight/storefront illumination (so tiny sub-3.5cm splash crowns sparkle vividly
 *    beneath streetlights and in illuminated puddles while staying subtle in dark zones!)
 */
export class RainImpactSystem {
  constructor(worldScene, roadFieldTexture, shelterData, wetnessUniforms) {
    this.world = worldScene;
    this.scene = worldScene.scene;
    this.roadFieldTexture = roadFieldTexture;
    this.shelterTex = shelterData.texture;
    this.shelterBounds = shelterData.bounds;
    this.uniforms = wetnessUniforms;

    this.uCamCenter = uniform(new THREE.Vector3(0, 1.6, 0));
    this.lightPosUniforms = [];
    this.lightColUniforms = [];
    for (let i = 0; i < MAX_IMPACT_LIGHTS; i++) {
      this.lightPosUniforms.push(uniform(new THREE.Vector4(0, 6, -10 - i * 10, 11)));
      this.lightColUniforms.push(uniform(new THREE.Vector3(0.85, 0.9, 1.0)));
    }

    this._lastSortPos = new THREE.Vector3(9999, 9999, 9999);
    this._lightScratch = [];
    this._buildMicroCrowns();
  }

  _buildMicroCrowns() {
    const count = 1400;
    const baseGeo = new THREE.PlaneGeometry(0.034, 0.030);
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      seeds[i * 4 + 0] = Math.random();
      seeds[i * 4 + 1] = Math.random();
      seeds[i * 4 + 2] = Math.random();
      seeds[i * 4 + 3] = Math.random();
    }

    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = baseGeo.index;
    instGeo.attributes.position = baseGeo.attributes.position;
    instGeo.attributes.uv = baseGeo.attributes.uv;
    instGeo.setAttribute('aImpact', new THREE.InstancedBufferAttribute(seeds, 4));
    instGeo.instanceCount = count;

    const aImpact = attribute('aImpact', 'vec4');
    const sMinX = float(this.shelterBounds.minX);
    const sSpanX = float(this.shelterBounds.maxX - this.shelterBounds.minX);
    const sMinZ = float(this.shelterBounds.minZ);
    const sSpanZ = float(this.shelterBounds.maxZ - this.shelterBounds.minZ);

    const rMinX = float(ROAD_FIELD_BOUNDS.minX);
    const rSpanX = float(ROAD_FIELD_BOUNDS.maxX - ROAD_FIELD_BOUNDS.minX);
    const rMinZ = float(ROAD_FIELD_BOUNDS.minZ);
    const rSpanZ = float(ROAD_FIELD_BOUNDS.maxZ - ROAD_FIELD_BOUNDS.minZ);

    const mat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });

    // Camera-wrapped world-space road splash area (14m wide x 24m deep around viewer)
    const wx = mod(aImpact.x.mul(14.0).sub(this.uCamCenter.x), float(14.0)).add(this.uCamCenter.x).sub(7.0);
    const wz = mod(aImpact.z.mul(24.0).sub(this.uCamCenter.z), float(24.0)).add(this.uCamCenter.z).sub(12.0);

    // Sample Shelter Heightmap -> zero splashes under roofs or awnings!
    const shUV = clamp(vec2(wx.sub(sMinX).div(sSpanX), wz.sub(sMinZ).div(sSpanZ)), vec2(0.002), vec2(0.998));
    const roofH = texture(this.shelterTex, shUV).r.mul(20.0);
    const exposed = float(1.0).sub(smoothstep(0.15, 0.45, roofH));

    // Sample exact Road Elevation so splashes emerge flush from the depressed potholes & crowned road!
    const rfUV = clamp(vec2(wx.sub(rMinX).div(rSpanX), wz.sub(rMinZ).div(rSpanZ)), vec2(0.002), vec2(0.998));
    const rfSample = texture(this.roadFieldTexture, rfUV);
    const roadY = rfSample.r.mul(0.12).sub(0.06);

    // Activate proportionally to rainfall (barely sparse drips during After Rain, vivid micro-crowns in Heavy Rain!)
    const rainFactor = smoothstep(0.16, 0.90, this.uniforms.uRainIntensity);
    const active = smoothstep(aImpact.w.sub(0.03), aImpact.w.add(0.03), rainFactor).mul(exposed);

    // Quick physical parabolic bounce crown (only 2.2–3.4 cm tall!)
    const cycle = fract(time.mul(float(3.6).add(aImpact.w.mul(2.8))).add(aImpact.y));
    const bounceH = cycle.mul(float(1.0).sub(cycle)).mul(0.12); // max 3cm high!
    const expandW = float(0.45).add(cycle.mul(1.05));
    const worldPos = vec3(wx, roadY.add(bounceH).add(0.008), wz);

    const toCam = normalize(cameraPosition.sub(worldPos));
    const right = normalize(cross(vec3(0, 1, 0), toCam));

    mat.positionNode = worldPos
      .add(right.mul(positionLocal.x.mul(expandW).mul(active)))
      .add(vec3(0, positionLocal.y.mul(float(0.6).add(sin(cycle.mul(3.14159)).mul(0.6))).mul(active), 0));

    // Illuminate splash crowns from nearest real street lights & warm storefronts!
    let litCol = vec3(0.18, 0.22, 0.28);
    for (let i = 0; i < MAX_IMPACT_LIGHTS; i++) {
      const lp = this.lightPosUniforms[i];
      const lc = this.lightColUniforms[i];
      const d = length(worldPos.sub(lp.xyz));
      const att = clamp(float(1.0).sub(d.div(lp.w)), 0.0, 1.0);
      litCol = litCol.add(lc.mul(att.mul(att)).mul(1.25));
    }

    // Crisp hollow water-crown / twin-droplet splash silhouette (NEVER a bright round dot!)
    const uEdge = uv().x.sub(0.5).abs().mul(2.0);
    const vFade = sin(uv().y.mul(3.14159)).pow(1.2);
    const crownMask = smoothstep(0.28, 0.72, uEdge).mul(float(1.0).sub(smoothstep(0.80, 1.0, uEdge)));
    const camFade = float(1.0).sub(smoothstep(9.0, 16.0, length(cameraPosition.sub(worldPos))));
    const lifeAlpha = sin(cycle.mul(3.14159)).pow(1.5);

    mat.colorNode = litCol;
    mat.opacityNode = crownMask.mul(vFade).mul(lifeAlpha).mul(camFade).mul(active).mul(0.26);

    this.mesh = new THREE.Mesh(instGeo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
    this.scene.add(this.mesh);
  }

  update(camera) {
    this.uCamCenter.value.copy(camera.position);
    const lights = this.world.rainLights;
    if (!lights || lights.length === 0) return;
    if (this._lastSortPos.distanceToSquared(camera.position) < 0.14) return;
    this._lastSortPos.copy(camera.position);

    if (this._lightScratch.length !== lights.length) {
      this._lightScratch = lights.map((l) => ({ l, d2: 0 }));
    }
    const camPos = camera.position;
    for (let i = 0; i < lights.length; i++) {
      this._lightScratch[i].l = lights[i];
      this._lightScratch[i].d2 = camPos.distanceToSquared(lights[i].position);
    }
    this._lightScratch.sort((a, b) => a.d2 - b.d2);

    for (let i = 0; i < MAX_IMPACT_LIGHTS; i++) {
      const item = this._lightScratch[i % this._lightScratch.length].l;
      this.lightPosUniforms[i].value.set(item.position.x, item.position.y, item.position.z, item.radius);
      this.lightColUniforms[i].value.set(
        item.color.r * item.intensity,
        item.color.g * item.intensity,
        item.color.b * item.intensity
      );
    }
  }
}
