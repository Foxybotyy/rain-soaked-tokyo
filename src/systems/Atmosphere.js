import * as THREE from 'three/webgpu';
import {
  vec2,
  vec3,
  float,
  uniform,
  positionLocal,
  normalView,
  positionViewDirection,
  uv,
  dot,
  pow,
  mix,
  smoothstep,
  clamp,
  mx_fractal_noise_float,
  time
} from 'three/tsl';

/**
 * Atmospheric Moisture, Overcast Night Sky Dome, Feathery Fresnel-Faded Streetlight Mist Halos
 * (ZERO sharp geometric triangle cone edges!), and Soft Rising Kitchen Steam!
 */
export class AtmosphereSystem {
  constructor(worldScene, wetnessUniforms, streetlightPositions = []) {
    this.world = worldScene;
    this.scene = worldScene.scene;
    this.wetnessUniforms = wetnessUniforms;
    this.volumetricsEnabled = true;

    this.uFogAmount = uniform(0.36);
    this.uMistStrength = uniform(0.055);
    this.uDaylightMix = uniform(0.0);
    this.daylightOverride = false;

    // Crisp foreground, gently dissolving misty 150m Tokyo backstreet horizon!
    this.fog = new THREE.FogExp2(0x10141c, 0.0105);
    this.scene.fog = this.fog;

    this._buildNightSkyDome();
    this._buildStreetlightHalos(streetlightPositions);
    this._buildKitchenSteam();
  }

  _buildNightSkyDome() {
    const skyGeo = new THREE.SphereGeometry(220, 32, 20);
    const skyMat = new THREE.MeshBasicNodeMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });

    const dir = positionLocal.normalize();
    const horizon = clamp(dir.y.mul(2.4), 0.0, 1.0);
    const cloudUV = vec2(dir.x, dir.z).div(dir.y.add(0.28)).mul(1.85).add(vec2(time.mul(0.012), time.mul(0.008)));
    const clouds = mx_fractal_noise_float(cloudUV, 2, 2.05, 0.52, 0.5).add(0.5);

    // Muted overcast Tokyo night sky matched seamlessly to horizon fog (eliminates horizontal sky/fog seam!)
    const nightHorizon = vec3(0.064, 0.076, 0.098);
    const nightZenith = vec3(0.018, 0.022, 0.032);
    const nightSky = mix(nightHorizon, nightZenith, smoothstep(0.0, 0.85, horizon));

    // Neutral overcast daylight inspection sky (matches daylight fog color smoothly — zero sharp cutoff!)
    const dayHorizon = vec3(0.56, 0.61, 0.68);
    const dayZenith = vec3(0.42, 0.49, 0.58);
    const daySky = mix(dayHorizon, dayZenith, smoothstep(0.0, 0.85, horizon));

    const cloudLit = mix(nightSky, daySky, this.uDaylightMix);
    const cloudMod = mix(float(0.78), float(1.18), clamp(clouds, 0.0, 1.0));

    const flashBoost = vec3(0.45, 0.55, 0.72).mul(this.wetnessUniforms.uLightningFlash).mul(clouds.mul(0.75).add(0.25));
    skyMat.colorNode = cloudLit.mul(cloudMod).add(flashBoost);

    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome.position.set(0, -10, -70);
    this.scene.add(this.skyDome);
  }

  _createSoftGlowTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 126);
    g.addColorStop(0.0, 'rgba(232, 244, 255, 0.72)');
    g.addColorStop(0.16, 'rgba(182, 208, 240, 0.28)');
    g.addColorStop(0.45, 'rgba(120, 148, 186, 0.07)');
    g.addColorStop(0.78, 'rgba(80, 100, 130, 0.015)');
    g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _buildStreetlightHalos(positions) {
    this.volumetricGroup = new THREE.Group();
    this.volumetricGroup.name = 'VolumetricStreetlightMist';

    const glowTex = this._createSoftGlowTexture();

    // TSL Fresnel-faded soft volumetric plume (ZERO hard silhouette edges from any camera angle!)
    const plumeMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide
    });
    const edgeSoft = pow(clamp(dot(normalView, positionViewDirection).abs(), 0.0, 1.0), 3.4);
    const vTopFade = smoothstep(1.0, 0.78, uv().y);
    const vBotFade = smoothstep(0.0, 0.72, uv().y).pow(1.4);
    plumeMat.colorNode = vec3(0.76, 0.85, 0.96);
    plumeMat.opacityNode = edgeSoft.mul(vTopFade).mul(vBotFade).mul(this.uMistStrength);

    this.haloSprites = [];
    for (const pos of positions) {
      // Soft humid light-scattering radial sprite right around each streetlight lamp lens!
      const spMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xd8e8ff,
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sp = new THREE.Sprite(spMat);
      sp.position.set(pos.x, pos.y - 0.04, pos.z);
      sp.scale.set(2.9, 2.9, 1);
      this.volumetricGroup.add(sp);
      this.haloSprites.push(sp);

      // Ultra-soft Fresnel-feathered downward humidity mist directly under nearby streetlights
      if (pos.z > -70 && pos.z < 5) {
        const coneGeo = new THREE.CylinderGeometry(0.28, 2.4, 4.4, 24, 1, true);
        const plume = new THREE.Mesh(coneGeo, plumeMat);
        plume.position.set(pos.x, pos.y - 2.25, pos.z);
        this.volumetricGroup.add(plume);
      }
    }

    this.scene.add(this.volumetricGroup);
  }

  _buildKitchenSteam() {
    const steamTex = (() => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
      g.addColorStop(0.0, 'rgba(255, 228, 198, 0.26)');
      g.addColorStop(0.45, 'rgba(225, 200, 174, 0.10)');
      g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();

    const emitters = [
      { pos: new THREE.Vector3(-3.05, 1.55, -4.45), count: 8, color: 0xffd8ad, spread: 0.55 },
      { pos: new THREE.Vector3(-3.02, 2.35, -14.8), count: 6, color: 0xffc694, spread: 0.45 }
    ];

    this.steamPuffs = [];
    for (const em of emitters) {
      for (let i = 0; i < em.count; i++) {
        const mat = new THREE.SpriteMaterial({
          map: steamTex,
          color: em.color,
          transparent: true,
          opacity: 0.14,
          depthWrite: false
        });
        const sp = new THREE.Sprite(mat);
        this.scene.add(sp);
        this.steamPuffs.push({
          sprite: sp,
          origin: em.pos.clone(),
          phase: i / em.count,
          speed: 0.16 + (i % 3) * 0.04,
          spread: em.spread,
          seed: i * 1.93
        });
      }
    }
  }

  setVolumetricsEnabled(enabled) {
    this.volumetricsEnabled = enabled;
    if (this.volumetricGroup) {
      this.volumetricGroup.visible = enabled;
    }
  }

  setDaylightMode(enabled) {
    this.daylightOverride = Boolean(enabled);
    this.uDaylightMix.value = this.daylightOverride ? 1.0 : 0.0;
    if (this.daylightOverride) {
      this.fog.color.setHex(0x8c98a8);
      this.fog.density = 0.0022;
    } else {
      this.fog.color.setHex(0x10141c);
    }
  }

  update(elapsedTime, fogSlider, windIntensity, rainIntensity = 0.25) {
    // Rain-density-dependent humid atmospheric extinction (Section 22):
    // Preserve clear low fog during developer Daylight Inspect mode!
    if (!this.daylightOverride) {
      const rainHaze = Math.pow(Math.max(0, rainIntensity), 1.25) * 0.0095;
      this.fog.density = 0.0042 + fogSlider * 0.0155 + rainHaze;
    }
    this.uFogAmount.value = fogSlider;

    // Streetlight moisture scattering rises organically with atmospheric moisture & rain density (Section 23)
    const flashBoost = this.wetnessUniforms ? this.wetnessUniforms.uLightningFlash.value * 0.035 : 0.0;
    this.uMistStrength.value = 0.022 + fogSlider * 0.048 + rainIntensity * 0.032 + flashBoost;

    const haloOp = Math.min(0.76, 0.24 + fogSlider * 0.32 + rainIntensity * 0.16);
    for (const sp of this.haloSprites) {
      sp.material.opacity = haloOp;
    }

    for (const p of this.steamPuffs) {
      const life = (elapsedTime * p.speed + p.phase) % 1.0;
      const swayX = Math.sin(elapsedTime * 0.9 + p.seed) * 0.18 + windIntensity * life * 0.65;
      const swayZ = Math.cos(elapsedTime * 0.7 + p.seed) * 0.16 - windIntensity * life * 0.42;
      p.sprite.position.set(
        p.origin.x + 0.25 * life + swayX,
        p.origin.y + life * 1.45,
        p.origin.z + swayZ
      );
      const scale = 0.45 + life * 1.15;
      p.sprite.scale.set(scale, scale, 1);
      const env = Math.sin(life * Math.PI);
      p.sprite.material.opacity = env * 0.16;
    }
  }
}
