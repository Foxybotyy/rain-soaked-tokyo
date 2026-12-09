import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const ASSET_BASE = (import.meta.env.BASE_URL || './').replace(/\/?$/, '/');
const resolveAssetUrl = (path) => `${ASSET_BASE}${path.replace(/^\/+/, '')}`;

export class AssetManager {
  constructor(maxAnisotropy = 8) {
    this.maxAnisotropy = maxAnisotropy;
    this.textureLoader = new THREE.TextureLoader();
    this.gltfLoader = new GLTFLoader();
    this.hdrLoader = new HDRLoader();

    this.textures = new Map();
    this.pbrSets = new Map();
    this.models = new Map();
    this.envMap = null;
  }

  async loadTexture(url, { isColor = true, repeat = [1, 1], wrap = THREE.RepeatWrapping, flipY = true } = {}) {
    const key = `${url}|${isColor}|${repeat[0]}x${repeat[1]}|${wrap}|${flipY}`;
    if (this.textures.has(key)) return this.textures.get(key);

    const tex = await this.textureLoader.loadAsync(resolveAssetUrl(url));
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = wrap;
    tex.wrapT = wrap;
    tex.flipY = flipY;
    tex.repeat.set(repeat[0], repeat[1]);
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    this.textures.set(key, tex);
    return tex;
  }

  async loadPBRSet(id, { repeat = [1, 1], hasAO = false, hasMetal = false, hasHeight = false, hasPackedRAH = false } = {}) {
    const key = `${id}|${repeat[0]}x${repeat[1]}`;
    if (this.pbrSets.has(key)) return this.pbrSets.get(key);

    const base = `/assets/textures/pbr/${id}`;
    const promises = [
      this.loadTexture(`${base}/albedo.jpg`, { isColor: true, repeat }),
      this.loadTexture(`${base}/normal.jpg`, { isColor: false, repeat })
    ];
    if (hasPackedRAH) {
      promises.push(this.loadTexture(`${base}/packed_rah.jpg`, { isColor: false, repeat }));
    } else {
      promises.push(this.loadTexture(`${base}/roughness.jpg`, { isColor: false, repeat }));
      if (hasAO) promises.push(this.loadTexture(`${base}/ao.jpg`, { isColor: false, repeat }));
      if (hasMetal) promises.push(this.loadTexture(`${base}/metalness.jpg`, { isColor: false, repeat }));
      if (hasHeight) promises.push(this.loadTexture(`${base}/height.jpg`, { isColor: false, repeat }));
    }

    const results = await Promise.all(promises);
    let idx = 3;
    const set = hasPackedRAH
      ? {
          map: results[0],
          normalMap: results[1],
          packedRAH: results[2],
          roughnessMap: results[2],
          aoMap: null,
          metalnessMap: null,
          heightMap: null
        }
      : {
          map: results[0],
          normalMap: results[1],
          packedRAH: null,
          roughnessMap: results[2],
          aoMap: hasAO ? results[idx++] : null,
          metalnessMap: hasMetal ? results[idx++] : null,
          heightMap: hasHeight ? results[idx++] : null
        };
    this.pbrSets.set(key, set);
    return set;
  }

  async loadModel(key, url) {
    if (this.models.has(key)) return this.models.get(key);
    const gltf = await this.gltfLoader.loadAsync(resolveAssetUrl(url));
    gltf.scene.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    this.models.set(key, gltf.scene);
    return gltf.scene;
  }

  getModelPart(modelKey, partName) {
    const root = this.models.get(modelKey);
    if (!root) return null;
    if (!partName) return root.clone(true);
    const found = root.getObjectByName(partName);
    return found ? found.clone(true) : root.clone(true);
  }

  async loadEnvironment(url) {
    try {
      const hdr = await this.hdrLoader.loadAsync(resolveAssetUrl(url));
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      this.envMap = hdr;
      return hdr;
    } catch (e) {
      console.warn('HDR environment fallback:', e);
      return null;
    }
  }

  async preloadAll(onProgress) {
    const steps = [
      { label: 'Loading 4K asphalt & channel-packed architectural PBR maps…', fn: async () => {
        await Promise.all([
          this.loadPBRSet('asphalt_02_4k', { repeat: [1, 1], hasPackedRAH: true }),
          this.loadPBRSet('asphalt_04_4k', { repeat: [1, 1], hasPackedRAH: true }),
          this.loadPBRSet('plastered_wall_02', { repeat: [1, 1], hasPackedRAH: true }),
          this.loadPBRSet('damaged_plaster', { repeat: [1, 1], hasPackedRAH: true }),
          this.loadPBRSet('concrete_wall_006', { repeat: [1, 1], hasPackedRAH: true }),
          this.loadPBRSet('concrete_wall_008', { repeat: [1, 1], hasPackedRAH: true }),
          this.loadPBRSet('brushed_concrete_03', { repeat: [1, 1], hasPackedRAH: true }),
          this.loadPBRSet('painted_metal_shutter', { repeat: [1, 1], hasPackedRAH: true }),
          this.loadPBRSet('rusted_shutter', { repeat: [1, 1], hasPackedRAH: true }),
          this.loadPBRSet('rectangular_facade_tiles', { repeat: [2, 2], hasPackedRAH: true }),
          this.loadPBRSet('rectangular_facade_tiles_02', { repeat: [2, 2], hasPackedRAH: true }),
          this.loadPBRSet('dark_wooden_planks', { repeat: [1, 1], hasPackedRAH: true }),
          this.loadPBRSet('corrugated_iron_02', { repeat: [2, 1], hasPackedRAH: true }),
          this.loadPBRSet('brown_brick_02', { repeat: [2, 2], hasPackedRAH: true })
        ]);
      }},
      { label: 'Loading overcast night environment, signage, plaques & road decals…', fn: async () => {
        const signageList = [
          'sign_ramen_hero.jpg', 'lantern_ramen.jpg', 'lantern_yakitori.jpg',
          'lantern_izakaya.jpg', 'noren_ramen.jpg', 'aframe_ramen.jpg',
          'stand_izakaya.jpg', 'vsign_yakitori.jpg', 'vsign_izakaya.jpg',
          'vsign_bar.jpg', 'vsign_soba.jpg', 'vsign_clinic.jpg',
          'hsign_yakitori.jpg', 'hsign_gyoza.jpg', 'hsign_liquor.jpg',
          'hsign_bar.jpg', 'vm_display_white.jpg', 'vm_display_blue.jpg',
          'pole_wrap.jpg', 'window_lit.jpg', 'window_warm.jpg', 'window_dark.jpg'
        ];
        const roadTexList = [
          ['manhole_tokyo_albedo.jpg', true],
          ['manhole_tokyo_normal.jpg', false],
          ['valve_cover.jpg', true],
          ['decal_tomare.png', true],
          ['decal_joko.png', true],
          ['decal_receipt.png', true],
          ['decal_oil_stain.png', true]
        ];
        const bldgTexList = [
          'addr_plate_1.jpg', 'addr_plate_2.jpg', 'addr_plate_3.jpg',
          'plaque_open.jpg', 'plaque_closed.jpg', 'plaque_entrance.jpg',
          'poster_notice.jpg', 'poster_beer.jpg'
        ];
        const propTexList = [
          'pole_sign_ad.jpg', 'pole_tepco_tag.jpg', 'pole_hazard_band.jpg',
          'bin_recycle_front.jpg', 'bin_street_label.jpg'
        ];
        const vendingTexList = [
          'drink_labels.jpg', 'vm_showcase_white.jpg', 'vm_showcase_blue.jpg',
          'vm_console_panel.jpg', 'vm_promo_white.jpg', 'vm_promo_blue.jpg'
        ];
        await Promise.all([
          this.loadEnvironment('/assets/environments/modern_evening_street.hdr'),
          ...signageList.map((f) =>
            this.loadTexture(`/assets/textures/signage/${f}`, {
              isColor: true,
              wrap: THREE.ClampToEdgeWrapping
            })
          ),
          ...roadTexList.map(([f, isColor]) =>
            this.loadTexture(`/assets/textures/road/${f}`, {
              isColor,
              wrap: THREE.ClampToEdgeWrapping
            })
          ),
          ...bldgTexList.map((f) =>
            this.loadTexture(`/assets/textures/buildings/${f}`, {
              isColor: true,
              wrap: THREE.ClampToEdgeWrapping
            })
          ),
          ...propTexList.map((f) =>
            this.loadTexture(`/assets/textures/props/${f}`, {
              isColor: true,
              wrap: THREE.ClampToEdgeWrapping
            })
          ),
          this.loadTexture('/assets/textures/props/ac_brand_panel.jpg', {
            isColor: true,
            wrap: THREE.ClampToEdgeWrapping,
            flipY: false
          }),
          this.loadTexture('/assets/textures/props/cone_reflective.jpg', {
            isColor: true,
            wrap: THREE.RepeatWrapping,
            flipY: false
          }),
          this.loadTexture('/assets/textures/props/cone_bar_stripes.jpg', {
            isColor: true,
            wrap: THREE.RepeatWrapping,
            flipY: false
          }),
          this.loadTexture('/assets/textures/props/bike_reg_sticker.jpg', {
            isColor: true,
            wrap: THREE.ClampToEdgeWrapping,
            flipY: false
          }),
          this.loadTexture('/assets/textures/props/leaf_botanical_albedo.jpg', {
            isColor: true,
            wrap: THREE.ClampToEdgeWrapping,
            flipY: false
          }),
          this.loadTexture('/assets/textures/props/leaf_botanical_normal.jpg', {
            isColor: false,
            wrap: THREE.ClampToEdgeWrapping,
            flipY: false
          }),
          ...vendingTexList.map((f) =>
            this.loadTexture(`/assets/textures/vending/${f}`, {
              isColor: true,
              wrap: THREE.ClampToEdgeWrapping,
              flipY: false
            })
          )
        ]);
      }},
      { label: 'Loading Blender 3D architecture, poles, vending, sidewalks & props…', fn: async () => {
        await Promise.all([
          this.loadModel('architecture_kit', '/assets/buildings/architecture_kit.glb'),
          this.loadModel('road_hardware', '/assets/road/road_hardware.glb'),
          this.loadModel('sidewalk_kit', '/assets/road/sidewalk_kit.glb'),
          this.loadModel('poles_and_bins', '/assets/street-props/poles_and_bins.glb'),
          this.loadModel('vending_machine', '/assets/vending-machines/vending_machine.glb'),
          this.loadModel('bicycle', '/assets/street-props/bicycle.glb'),
          this.loadModel('traffic_cone_ultra', '/assets/street-props/traffic_cone_ultra.glb'),
          this.loadModel('potted_plant_ultra', '/assets/street-props/potted_plant_ultra.glb'),
          this.loadModel('ac_unit', '/assets/street-props/ac_unit.glb'),
          this.loadModel('utility_pole_kit', '/assets/street-props/utility_pole_kit.glb'),
          this.loadModel('props_kit', '/assets/street-props/props_kit.glb'),
          this.loadModel('ramen_interior_kit', '/assets/storefronts/ramen_interior_kit.glb'),
          this.loadModel('chochin_lantern', '/assets/storefronts/chochin_lantern.glb')
        ]);
      }}
    ];

    for (let i = 0; i < steps.length; i++) {
      if (onProgress) onProgress((i / steps.length) * 0.72 + 0.08, steps[i].label);
      await steps[i].fn();
    }
    if (onProgress) onProgress(0.84, 'Constructing Tokyo backstreet & WebGPU shaders…');
  }

  getSignage(filename) {
    return this.textures.get(`/assets/textures/signage/${filename}|true|1x1|${THREE.ClampToEdgeWrapping}|true`);
  }

  getRoadTexture(filename, isColor = true) {
    return this.textures.get(`/assets/textures/road/${filename}|${isColor}|1x1|${THREE.ClampToEdgeWrapping}|true`);
  }

  getBuildingTexture(filename) {
    return this.textures.get(`/assets/textures/buildings/${filename}|true|1x1|${THREE.ClampToEdgeWrapping}|true`);
  }

  getPropTexture(filename, flipY = true, wrap = THREE.ClampToEdgeWrapping, isColor = true) {
    return this.textures.get(`/assets/textures/props/${filename}|${isColor}|1x1|${wrap}|${flipY}`);
  }

  getVendingTexture(filename) {
    return this.textures.get(`/assets/textures/vending/${filename}|true|1x1|${THREE.ClampToEdgeWrapping}|false`);
  }
}
