import * as THREE from 'three/webgpu';

/**
 * Physically Calibrated Nighttime Japanese Street Lighting System
 * Accurate Kelvin color temperatures:
 * - Restaurant interiors: 2400–2800K warm amber (#ffaa58 / #ff9d47)
 * - Paper lanterns: 2200–2600K deep warm amber/crimson (#ff8c3a / #ff5a2e)
 * - Streetlights: 4500–5200K cool overcast white-cyan (#d8e8ff)
 * - Vending machines: 5800–6400K crisp cool white (#e4f1ff)
 * - Overcast night sky ambient: muted low-level blue-grey (#1d2636)
 */
export class LightingSystem {
  constructor(worldScene, qualityPreset) {
    this.world = worldScene;
    this.scene = worldScene.scene;
    this.shadowLights = [];
    this.lightningLight = null;
    this.shadowSize = qualityPreset ? qualityPreset.shadowSize : 2048;

    this._setupBaseAtmosphereLights();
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

  addStreetlight(x, y, z, {
    color = 0xdbe9ff,
    intensity = 28,
    distance = 24,
    angle = Math.PI * 0.44,
    penumbra = 0.72,
    castShadow = false
  } = {}) {
    const spot = new THREE.SpotLight(color, intensity, distance, angle, penumbra, 1.55);
    spot.position.set(x, y, z);
    spot.target.position.set(x * 0.15, 0, z - 0.5);
    this.scene.add(spot);
    this.scene.add(spot.target);

    if (castShadow) {
      spot.castShadow = true;
      spot.shadow.mapSize.set(this.shadowSize, this.shadowSize);
      spot.shadow.camera.near = 0.8;
      spot.shadow.camera.far = distance;
      spot.shadow.bias = -0.0005;
      spot.shadow.normalBias = 0.03;
      this.shadowLights.push(spot);
    }

    // Register with GPU rain illumination list so rain streaks sparkle directly beneath the lamp!
    this.world.addRainLight(x, y - 0.3, z, color, 1.35, 11.0);
    return spot;
  }

  addStorefrontLight(x, y, z, {
    color = 0xffa452,
    intensity = 14,
    distance = 14,
    decay = 1.65,
    castShadow = false
  } = {}) {
    const pt = new THREE.PointLight(color, intensity, distance, decay);
    pt.position.set(x, y, z);
    this.scene.add(pt);

    if (castShadow) {
      pt.castShadow = true;
      pt.shadow.mapSize.set(Math.min(1024, this.shadowSize), Math.min(1024, this.shadowSize));
      pt.shadow.camera.near = 0.35;
      pt.shadow.camera.far = distance;
      pt.shadow.bias = -0.0008;
      pt.shadow.normalBias = 0.025;
      this.shadowLights.push(pt);
    }

    this.world.addRainLight(x, y, z, color, 0.95, 7.5);
    return pt;
  }

  /**
   * Single-face directional-aimed warm storefront spotlight shadow (6x faster than a cubemap PointLight shadow!)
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
    const pt = new THREE.PointLight(color, intensity, distance, 1.75);
    pt.position.set(x, y, z);
    this.scene.add(pt);
    this.world.addRainLight(x, y, z, color, 0.85, 6.5);
    return pt;
  }

  /**
   * Adds a soft dark ground contact-shadow AO decal beneath props (vending machines, bins, crates, bikes, signs)
   * for crisp photographic grounding without extra shadow-map passes.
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

    const mat = new THREE.MeshBasicMaterial({
      map: this._contactTex,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = rotY;
    mesh.position.set(x, 0.018, z);
    this.scene.add(mesh);
    return mesh;
  }

  setShadowQuality(shadowSize) {
    this.shadowSize = shadowSize;
    for (const light of this.shadowLights) {
      const sz = light.isPointLight ? Math.min(1024, shadowSize) : shadowSize;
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
