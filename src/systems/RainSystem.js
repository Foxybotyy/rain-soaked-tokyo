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
  mix,
  clamp,
  smoothstep,
  fract,
  mod,
  sin,
  length,
  normalize,
  cross,
  max,
  pow,
  time
} from 'three/tsl';

const MAX_RAIN_LIGHTS = 8;

/**
 * Native WebGPU TSL 3D Photographic Rain System:
 * - Instanced GPU rain streaks simulated in a world-space wrapped volume around camera
 * - Authentic tapered teardrop-head + gossamer motion-blur tail optical profile (NEVER flat needles!)
 * - Physically lit by the 8 nearest streetlights, warm storefronts & vending machines with Mie head glints
 * - Samples world-space Shelter Heightmap Texture on the GPU so rain NEVER passes through buildings or awnings!
 * - Zero per-frame GC allocations + dynamic wind gust turbulence + glistening awning & cable drips!
 */
export class RainSystem {
  constructor(worldScene, wetnessUniforms, initialCount = 22000) {
    this.world = worldScene;
    this.scene = worldScene.scene;
    this.wetnessUniforms = wetnessUniforms;
    this.maxCount = 52000;
    this.activeCount = Math.min(this.maxCount, initialCount);

    // Build world-space shelter roof occlusion heightmap texture once from all building & awning bounds
    this.shelterData = worldScene.buildShelterHeightTexture();
    this.shelterTex = this.shelterData.texture;
    this.shelterBounds = this.shelterData.bounds;

    this.uCamCenter = uniform(new THREE.Vector3(0, 2, 0));
    this.uRainDensity = uniform(0.18);
    this.uWindVec = uniform(new THREE.Vector2(0.32, -0.22));

    // Uniform arrays for the 8 nearest dynamic street lights so rain catches light authentically!
    this.lightPosUniforms = [];
    this.lightColUniforms = [];
    for (let i = 0; i < MAX_RAIN_LIGHTS; i++) {
      this.lightPosUniforms.push(uniform(new THREE.Vector4(0, 6, -10 - i * 10, 10)));
      this.lightColUniforms.push(uniform(new THREE.Vector3(0.8, 0.85, 0.95)));
    }

    // Pre-allocated scratch buffers so RainSystem.update allocates ZERO objects per frame!
    this._lastSortPos = new THREE.Vector3(9999, 9999, 9999);
    this._lightScratch = [];

    this._buildRainStreaks();
    this._buildAwningDrips();
  }

  _buildRainStreaks() {
    const count = this.maxCount;
    const baseGeo = new THREE.PlaneGeometry(1, 1);

    // Per-instance seed attributes (normalized random x, y, z + fall speed/size/visibility seed)
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      seeds[i * 4 + 0] = Math.random(); // x phase
      seeds[i * 4 + 1] = Math.random(); // y phase
      seeds[i * 4 + 2] = Math.random(); // z phase
      seeds[i * 4 + 3] = Math.random(); // drop size / terminal velocity / density threshold
    }

    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = baseGeo.index;
    instGeo.attributes.position = baseGeo.attributes.position;
    instGeo.attributes.uv = baseGeo.attributes.uv;
    instGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    instGeo.instanceCount = this.activeCount;

    const volW = float(24.0);
    const volH = float(15.0);
    const volD = float(30.0);

    const aSeed = attribute('aSeed', 'vec4');
    const bMinX = float(this.shelterBounds.minX);
    const bSpanX = float(this.shelterBounds.maxX - this.shelterBounds.minX);
    const bMinZ = float(this.shelterBounds.minZ);
    const bSpanZ = float(this.shelterBounds.maxZ - this.shelterBounds.minZ);

    const mat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });

    // Realistic drop size variation: larger drops fall faster & stretch longer; fine drizzle falls slower!
    const dropSize = aSeed.w;
    const speed = float(8.8).add(dropSize.mul(7.2));
    const t = time;
    const fallOffset = t.mul(speed);

    // Organic cross-street wind gust breathing (never rigid robotic parallel lines!)
    const gustWave = sin(t.mul(0.55).add(aSeed.z.mul(6.283))).mul(0.28).add(1.0);
    const windX = this.uWindVec.x.mul(gustWave);
    const windZ = this.uWindVec.y.mul(gustWave);

    const rawX = aSeed.x.mul(volW).add(windX.mul(fallOffset.mul(0.13)));
    const rawY = aSeed.y.mul(volH).sub(fallOffset);
    const rawZ = aSeed.z.mul(volD).add(windZ.mul(fallOffset.mul(0.13)));

    // Wrap seamlessly in world space around the camera volume (never glued to camera rotation!)
    const wx = mod(rawX.sub(this.uCamCenter.x), volW).add(this.uCamCenter.x).sub(volW.mul(0.5));
    const wy = mod(rawY, volH).add(0.10);
    const wz = mod(rawZ.sub(this.uCamCenter.z), volD).add(this.uCamCenter.z).sub(volD.mul(0.5));
    const dropWorldPos = vec3(wx, wy, wz);

    // Sample GPU Shelter Heightmap (roof height in meters = tex.r * 20.0)
    const shUV = clamp(
      vec2(wx.sub(bMinX).div(bSpanX), wz.sub(bMinZ).div(bSpanZ)),
      vec2(0.002),
      vec2(0.998)
    );
    const roofHeight = texture(this.shelterTex, shUV).r.mul(20.0);
    // Raindrop is cleanly occluded if a building roof or awning sits ABOVE it!
    const isSheltered = smoothstep(0.14, 0.42, roofHeight).mul(smoothstep(roofHeight.add(0.28), roofHeight.sub(0.22), wy));

    // Smooth non-linear density threshold so subtle drizzle glistens in 'After Rain' & thickens smoothly in storms
    const effectiveDensity = clamp(pow(this.uRainDensity, float(0.82)).mul(1.08), 0.0, 1.05);
    const densityVisible = smoothstep(dropSize.sub(0.03), dropSize.add(0.03), effectiveDensity);
    const alive = float(1.0).sub(isSheltered).mul(densityVisible);

    // Velocity-stretched billboard oriented along rain fall vector & camera-facing horizontally
    const velDir = normalize(vec3(windX.mul(0.13), float(-1.0), windZ.mul(0.13)));
    const toCam = normalize(cameraPosition.sub(dropWorldPos));
    const sideDir = normalize(cross(toCam, velDir));

    // Physical photographic raindrop aspect ratio: delicate droplet width + realistic 1/60s shutter streak length!
    const streakW = float(0.0055).add(dropSize.mul(0.0055));
    const streakL = float(0.16).add(speed.mul(0.015));

    // Collapse sheltered/inactive drops to zero area
    const finalWorldPos = dropWorldPos
      .add(sideDir.mul(positionLocal.x.mul(streakW).mul(alive)))
      .add(velDir.mul(positionLocal.y.mul(streakL).mul(alive)));

    mat.positionNode = finalWorldPos;

    // Physically plausible night-rain illumination:
    // Subtle dark-sky ambient fill + rich forward-scattered color glows beneath lamps, ramen lanterns & vending machines!
    let litColor = vec3(0.10, 0.13, 0.18);
    let lightIntensitySum = float(0.0);
    for (let i = 0; i < MAX_RAIN_LIGHTS; i++) {
      const lp = this.lightPosUniforms[i];
      const lc = this.lightColUniforms[i];
      const d = length(dropWorldPos.sub(lp.xyz));
      const atten = clamp(float(1.0).sub(d.div(lp.w)), 0.0, 1.0);
      const falloff = atten.mul(atten);
      litColor = litColor.add(lc.mul(falloff).mul(1.65));
      lightIntensitySum = lightIntensitySum.add(falloff);
    }

    // Authentic Teardrop-Head + Feathered Motion-Blur Tail Optical Shape:
    // Since velDir points DOWNWARD, uv.y = 1.0 is the LEADING WATER DROPLET HEAD and uv.y = 0.0 is the trailing tail!
    const v = uv().y;
    const uDist = uv().x.sub(0.5).abs().mul(2.0);
    // Width tapers from razor-thin tail (0.28) to full refracting water bead at the head (0.95)!
    const halfWidth = mix(float(0.30), float(0.95), smoothstep(0.10, 0.90, v));
    const radialCore = float(1.0).sub(smoothstep(halfWidth.mul(0.15), halfWidth, uDist));

    // Feathered upward motion tail + crisp bright refracting teardrop bead at the leading bottom tip!
    const tailProfile = pow(clamp(v, 0.0, 1.0), float(1.65)).mul(smoothstep(1.0, 0.91, v));
    const headBead = smoothstep(0.76, 0.92, v).mul(smoothstep(1.0, 0.92, v));
    const dropProfile = radialCore.mul(tailProfile.mul(0.68).add(headBead.mul(1.25)));

    // Subtle specular twinkle on the liquid bead head as drops tumble through streetlights!
    const shimmer = sin(t.mul(24.0).add(aSeed.x.mul(91.3)).add(aSeed.y.mul(47.1))).mul(0.18).add(0.88);
    const finalCol = litColor.mul(float(1.0).add(headBead.mul(0.95))).mul(shimmer);

    // Smooth camera near/far optical fade (avoids harsh huge drops right on the lens)
    const camDist = length(cameraPosition.sub(dropWorldPos));
    const nearFade = smoothstep(0.65, 1.75, camDist);
    const farFade = float(1.0).sub(smoothstep(13.5, 22.0, camDist));

    // Drops passing through illuminated zones become much crisper & more readable than drops in pitch-black shadow!
    const lightBoost = clamp(float(0.32).add(lightIntensitySum.mul(0.88)), 0.32, 1.35);
    const streakAlpha = clamp(
      dropProfile.mul(nearFade).mul(farFade).mul(alive).mul(lightBoost).mul(0.52),
      0.0,
      0.85
    );

    mat.colorNode = finalCol;
    mat.opacityNode = streakAlpha;

    this.rainMesh = new THREE.Mesh(instGeo, mat);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.renderOrder = 10;
    this.scene.add(this.rainMesh);
  }

  /**
   * Localized heavy glistening water teardrops forming & detaching cleanly off hero awning edges
   * and overhead electrical cables — glowing warm amber outside restaurants & crisp silver from cables!
   */
  _buildAwningDrips() {
    const dripLines = [
      // Hero Ramen shop awning front drip lip (warm amber glow!)
      { x: -2.28, y: 2.54, z0: -2.25, z1: -6.55, count: 30, warm: 1.0 },
      // Foreground left closed shop curved awning lip
      { x: -2.26, y: 2.50, z0: 3.45, z1: -1.95, count: 22, warm: 0.4 },
      // Red vending-adjacent awning lip (cool vending bounce!)
      { x: -2.42, y: 2.64, z0: -6.60, z1: -8.45, count: 14, warm: 0.1 },
      // Midground Izakaya tiled kawara eave gutter lip (rich crimson-amber!)
      { x: -2.36, y: 2.62, z0: -11.95, z1: -17.30, count: 24, warm: 1.0 },
      // Right foreground awning drip edge
      { x: 2.44, y: 2.60, z0: -4.15, z1: -10.50, count: 20, warm: 0.5 },
      // Overhead cross-street utility cables dripping silver droplets into streetlight cone!
      { x: -1.10, y: 6.15, z0: -1.0, z1: -14.0, count: 14, warm: 0.0 },
      { x: 0.85, y: 5.95, z0: -4.0, z1: -18.0, count: 14, warm: 0.0 }
    ];

    const total = dripLines.reduce((acc, d) => acc + d.count, 0);
    const origins = new Float32Array(total * 4);
    const warms = new Float32Array(total);
    let idx = 0;
    for (const dl of dripLines) {
      for (let i = 0; i < dl.count; i++) {
        const f = (i + Math.random() * 0.72) / dl.count;
        origins[idx * 4 + 0] = dl.x + (Math.random() - 0.5) * 0.04;
        origins[idx * 4 + 1] = dl.y;
        origins[idx * 4 + 2] = dl.z0 + (dl.z1 - dl.z0) * f;
        origins[idx * 4 + 3] = Math.random(); // cycle phase
        warms[idx] = dl.warm;
        idx++;
      }
    }

    const baseGeo = new THREE.PlaneGeometry(0.014, 0.095);
    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = baseGeo.index;
    instGeo.attributes.position = baseGeo.attributes.position;
    instGeo.attributes.uv = baseGeo.attributes.uv;
    instGeo.setAttribute('aDrip', new THREE.InstancedBufferAttribute(origins, 4));
    instGeo.setAttribute('aWarm', new THREE.InstancedBufferAttribute(warms, 1));
    instGeo.instanceCount = total;

    const aDrip = attribute('aDrip', 'vec4');
    const aWarm = attribute('aWarm', 'float');
    const mat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });

    // Authentic drip physics: brief surface-tension hang on eave (0..0.18), then rapid gravity drop to sidewalk!
    const rate = float(0.42).add(this.wetnessUniforms.uWetness.mul(0.50)).add(this.uRainDensity.mul(0.55));
    const rawPhase = fract(time.mul(rate).add(aDrip.w));
    const fallT = smoothstep(0.16, 1.0, rawPhase);
    const fallDist = fallT.mul(fallT).mul(aDrip.y.sub(0.04));
    const curY = max(float(0.04), aDrip.y.sub(fallDist));
    const dropPos = vec3(aDrip.x, curY, aDrip.z);

    const toCam = normalize(cameraPosition.sub(dropPos));
    const right = normalize(cross(vec3(0, 1, 0), toCam));
    // Rounded bead while hanging on awning lip -> elongated glossy teardrop while accelerating downward!
    const stretchY = float(0.28).add(fallT.mul(1.85));
    const widthX = mix(float(1.15), float(0.68), fallT);

    mat.positionNode = dropPos
      .add(right.mul(positionLocal.x.mul(widthX)))
      .add(vec3(0, positionLocal.y.mul(stretchY), 0));

    // Teardrop bead silhouette (bottom = uv.y=0 since local +Y is UP here!)
    const v = uv().y;
    const uDist = uv().x.sub(0.5).abs().mul(2.0);
    const dropBead = smoothstep(0.0, 0.22, v).mul(float(1.0).sub(smoothstep(0.22, 0.95, v)));
    const tailGlow = smoothstep(0.0, 0.15, v).mul(pow(float(1.0).sub(v), float(1.4))).mul(fallT);
    const uMask = float(1.0).sub(smoothstep(0.15, 0.92, uDist));
    const wetVis = smoothstep(0.18, 0.65, this.wetnessUniforms.uWetness);

    const dripCol = mix(vec3(0.76, 0.86, 0.98), vec3(1.0, 0.82, 0.56), aWarm);
    mat.colorNode = dripCol.mul(float(0.85).add(dropBead.mul(0.95)));
    mat.opacityNode = uMask.mul(dropBead.mul(0.85).add(tailGlow.mul(0.55))).mul(wetVis).mul(0.62);

    this.dripMesh = new THREE.Mesh(instGeo, mat);
    this.dripMesh.frustumCulled = false;
    this.dripMesh.renderOrder = 12;
    this.scene.add(this.dripMesh);
  }

  setParticleCount(count) {
    this.activeCount = Math.min(this.maxCount, Math.max(1000, count));
    if (this.rainMesh) {
      this.rainMesh.geometry.instanceCount = this.activeCount;
    }
  }

  update(camera, rainIntensity, windIntensity) {
    this.uCamCenter.value.copy(camera.position);
    this.uRainDensity.value = rainIntensity;
    this.uWindVec.value.set(0.24 + windIntensity * 1.85, -0.16 - windIntensity * 1.05);

    // Zero-GC light selection: only re-rank the 8 nearest rain lights when camera moves > 0.35m!
    const lights = this.world.rainLights;
    if (lights.length > 0 && this._lastSortPos.distanceToSquared(camera.position) > 0.12) {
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

      for (let i = 0; i < MAX_RAIN_LIGHTS; i++) {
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
}
