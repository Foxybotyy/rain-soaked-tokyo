import * as THREE from 'three/webgpu';

const MAX_POOLED_STREETLAMP_SPOTS = 4; // 1 nearest shadow-casting + 3 non-shadow nearest streetlights
const MAX_POOLED_STOREFRONT_POINTS = 8; // 8 nearest active storefronts, lanterns & vending machines

/**
 * Physically Calibrated Nighttime Japanese Street Lighting System with Zero-Recompile Virtual Light Pooling.
 *
 * Instead of running 30+ forward PBR lights on every pixel across both Main & Planar Reflection passes,
 * registers all neighborhood lights into lightweight virtual arrays and dynamically assigns a fixed hardware
 * pool (4 Streetlight SpotLights + 1 Hero Storefront SpotLight + 8 Storefront/Vending PointLights) to the
 * nearest lights around the camera as the user explores!
 */
export class LightingSystem {
  constructor(worldScene, qualityPreset) {
    this.world = worldScene;
    this.scene = worldScene.scene;
    this.shadowLights = [];
    this.lightningLight = null;
    this.shadowSize = qualityPreset ? qualityPreset.shadowSize : 1024;

    this.virtualStreetlights = [];
    this.virtualPoints = [];
    this.pooledStreetSpots = [];
    this.pooledPoints = [];
    this._lastUpdatePos = new THREE.Vector3(9999, 9999, 9999);
    this._contactMatCache = new Map();
    this._contactGeo = new THREE.PlaneGeometry(1, 1);
    this.contactShadowGroup = new THREE.Group();
    this.contactShadowGroup.name = 'ContactShadows';
    this.scene.add(this.contactShadowGroup);

    this._setupBaseAtmosphereLights();
    this._initHardwareLightPool();
  }

  _setupBaseAtmosphereLights() {
    // Low muted overcast Tokyo night sky bounce — keeps shadowed alleys rich, dark, and photographic
    const hemi = new THREE.HemisphereLight(0x223046, 0x08090d, 0.25);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    // Subtle cool moon/city-cloud directional skylight from above-front-right to catch wet edges & puddle sheen
    const skyDir = new THREE.DirectionalLight(0x4e6688, 0.20);
    skyDir.position.set(14, 34, 10);
    this.scene.add(skyDir);
    this.skyDirLight = skyDir;

    // Distant thunderstorm lightning flash light (intensity 0 unless Thunderstorm preset triggers!)
    this.lightningLight = new THREE.DirectionalLight(0xbcd8ff, 0.0);
    this.lightningLight.position.set(-22, 48, -90);
    this.scene.add(this.lightningLight);
  }

  _initHardwareLightPool() {
    // Fixed 4 hardware Streetlight SpotLights (Slot 0 casts crisp shadows; Slots 1-3 fill neighboring lamps!)
    for (let i = 0; i < MAX_POOLED_STREETLAMP_SPOTS; i++) {
      const spot = new THREE.SpotLight(0xdbe9ff, 0, 26, Math.PI * 0.44, 0.72, 1.55);
      spot.position.set(0, 6.2, -12 - i * 24);
      spot.target.position.set(0, 0, -12 - i * 24);
      if (i === 0) {
        spot.castShadow = true;
        spot.shadow.mapSize.set(this.shadowSize, this.shadowSize);
        spot.shadow.camera.near = 0.8;
        spot.shadow.camera.far = 28;
        spot.shadow.bias = -0.0005;
        spot.shadow.normalBias = 0.03;
        this.shadowLights.push(spot);
      }
      this.scene.add(spot);
      this.scene.add(spot.target);
      this.pooledStreetSpots.push(spot);
    }

    // Fixed 8 hardware Storefront & Vending PointLights (zero shader recompiles as user walks 185m!)
    for (let i = 0; i < MAX_POOLED_STOREFRONT_POINTS; i++) {
      const pt = new THREE.PointLight(0xffa452, 0, 14, 1.65);
      pt.position.set(0, 2.2, -5 - i * 6);
      this.scene.add(pt);
      this.pooledPoints.push(pt);
    }
  }

  addStreetlight(x, y, z, {
    color = 0xdbe9ff,
    intensity = 28,
    distance = 24,
    angle = Math.PI * 0.44,
    penumbra = 0.72,
    castShadow = false
  } = {}) {
    const spec = {
      position: new THREE.Vector3(x, y, z),
      target: new THREE.Vector3(x * 0.15, 0, z - 0.5),
      color: new THREE.Color(color),
      intensity,
      distance,
      angle,
      penumbra,
      preferShadow: castShadow,
      d2: 0
    };
    this.virtualStreetlights.push(spec);

    // Register with GPU rain illumination list so rain streaks sparkle directly beneath the lamp!
    this.world.addRainLight(x, y - 0.3, z, color, 1.35, 11.0);
    return spec;
  }

  addStorefrontLight(x, y, z, {
    color = 0xffa452,
    intensity = 14,
    distance = 14,
    decay = 1.65
  } = {}) {
    const spec = {
      position: new THREE.Vector3(x, y, z),
      color: new THREE.Color(color),
      intensity,
      distance,
      decay,
      priority: intensity >= 14 ? 0.65 : 1.0, // Favor hero warm lamps slightly in distance tie-breaks
      d2: 0
    };
    this.virtualPoints.push(spec);
    this.world.addRainLight(x, y, z, color, 0.95, 7.5);
    return spec;
  }

  /**
   * Dedicated single-face directional-aimed warm storefront shadow spotlight (Hero Ramen doorway!)
   */
  addStorefrontSpotLight(x, y, z, targetX, targetY, targetZ, {
    color = 0xffa64e,
    intensity = 22,
    distance = 16,
    angle = Math.PI * 0.45,
    penumbra = 0.80,
    decay = 1.55,
    castShadow = true
  } = {}) {
    const spot = new THREE.SpotLight(color, intensity, distance, angle, penumbra, decay);
    spot.position.set(x, y, z);
    spot.target.position.set(targetX, targetY, targetZ);
    this.scene.add(spot);
    this.scene.add(spot.target);

    if (castShadow) {
      spot.castShadow = true;
      spot.shadow.mapSize.set(Math.min(1024, this.shadowSize), Math.min(1024, this.shadowSize));
      spot.shadow.camera.near = 0.35;
      spot.shadow.camera.far = distance;
      spot.shadow.bias = -0.0006;
      spot.shadow.normalBias = 0.025;
      this.shadowLights.push(spot);
    }

    this.world.addRainLight(x, y, z, color, 1.05, 8.5);
    return spot;
  }

  addVendingLight(x, y, z, { color = 0xdff0ff, intensity = 10.5, distance = 10.5 } = {}) {
    const spec = {
      position: new THREE.Vector3(x, y, z),
      color: new THREE.Color(color),
      intensity,
      distance,
      decay: 1.75,
      priority: 0.72,
      d2: 0
    };
    this.virtualPoints.push(spec);
    this.world.addRainLight(x, y, z, color, 0.85, 6.5);
    return spec;
  }

  /**
   * Reassigns hardware pooled SpotLights & PointLights to the closest neighborhood lights around camera.
   * Zero-GC and triggers shadow refresh automatically only if the active shadow streetlight changes!
   */
  update(camera, renderer = null, force = false) {
    const camPos = camera.position;
    if (!force && this._lastUpdatePos.distanceToSquared(camPos) < 0.36) return;
    this._lastUpdatePos.copy(camPos);

    // 1. Assign 4 nearest Streetlight SpotLights
    if (this.virtualStreetlights.length > 0) {
      for (let i = 0; i < this.virtualStreetlights.length; i++) {
        const s = this.virtualStreetlights[i];
        s.d2 = camPos.distanceToSquared(s.position);
      }
      this.virtualStreetlights.sort((a, b) => a.d2 - b.d2);

      const count = Math.min(MAX_POOLED_STREETLAMP_SPOTS, this.virtualStreetlights.length);
      for (let i = 0; i < MAX_POOLED_STREETLAMP_SPOTS; i++) {
        const hw = this.pooledStreetSpots[i];
        if (i < count) {
          const src = this.virtualStreetlights[i];
          const moved = hw.position.distanceToSquared(src.position) > 0.25;
          hw.position.copy(src.position);
          hw.target.position.copy(src.target);
          hw.target.updateMatrixWorld();
          hw.color.copy(src.color);
          hw.intensity = src.intensity;
          hw.distance = src.distance;
          hw.angle = src.angle;
          hw.penumbra = src.penumbra;
          if (i === 0 && moved && renderer) {
            renderer.shadowMap.needsUpdate = true;
          }
        } else {
          hw.intensity = 0;
        }
      }
    }

    // 2. Assign 8 nearest Storefront & Vending PointLights
    if (this.virtualPoints.length > 0) {
      for (let i = 0; i < this.virtualPoints.length; i++) {
        const p = this.virtualPoints[i];
        p.d2 = camPos.distanceToSquared(p.position) * p.priority;
      }
      this.virtualPoints.sort((a, b) => a.d2 - b.d2);

      const count = Math.min(MAX_POOLED_STOREFRONT_POINTS, this.virtualPoints.length);
      for (let i = 0; i < MAX_POOLED_STOREFRONT_POINTS; i++) {
        const hw = this.pooledPoints[i];
        if (i < count) {
          const src = this.virtualPoints[i];
          hw.position.copy(src.position);
          hw.color.copy(src.color);
          hw.intensity = src.intensity;
          hw.distance = src.distance;
          hw.decay = src.decay;
        } else {
          hw.intensity = 0;
        }
      }
    }
  }

  /**
   * Adds a soft dark ground contact-shadow AO decal beneath props, sharing cached materials
   * so MeshBatcher merges all 60+ contact shadows into ~4 draw calls!
   */
  addContactShadow(x, z, width, depth, opacity = 0.62, rotY = 0) {
    if (!this._contactTex) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
      g.addColorStop(0, 'rgba(0,0,0,0.92)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.45)');
      g.addColorStop(1, 'rgba(0,0,0,0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      this._contactTex = new THREE.CanvasTexture(c);
      this._contactTex.colorSpace = THREE.SRGBColorSpace;
    }

    const opKey = Math.round(opacity * 10) / 10;
    let mat = this._contactMatCache.get(opKey);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        map: this._contactTex,
        transparent: true,
        opacity: opKey,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2
      });
      this._contactMatCache.set(opKey, mat);
    }

    const mesh = new THREE.Mesh(this._contactGeo, mat);
    mesh.scale.set(width, depth, 1);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = rotY;
    mesh.position.set(x, 0.018, z);
    this.contactShadowGroup.add(mesh);
    return mesh;
  }

  setShadowQuality(shadowSize) {
    this.shadowSize = shadowSize;
    for (const light of this.shadowLights) {
      const sz = Math.min(shadowSize, light.isPointLight ? 1024 : shadowSize);
      light.shadow.mapSize.set(sz, sz);
      if (light.shadow.map) {
        light.shadow.map.dispose();
        light.shadow.map = null;
      }
    }
  }

  setLightningIntensity(val) {
    if (this.lightningLight) {
      this.lightningLight.intensity = val * 4.2;
    }
  }
}
