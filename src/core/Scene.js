import * as THREE from 'three/webgpu';

export class WorldScene {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07090d);

    // Axis-aligned collision boxes for walking navigation (minX, maxX, minZ, maxZ)
    this.colliders = [];

    // Sheltered zones (awnings, recessed doorways, roofs) used for GPU rain occlusion & shelter audio
    // Each entry: { minX, maxX, minZ, maxZ, roofY }
    this.shelters = [];

    // Key street light points exported to the GPU Rain shader so raindrops sparkle under lamps/storefronts
    // Each entry: { position: Vector3, color: Color, intensity: number, radius: number }
    this.rainLights = [];

    // Spatial audio anchor list populated by street builders
    this.audioAnchors = [];

    // Animated meshes / callbacks registered by builders (swaying noren, lanterns, fans, etc.)
    this.updatables = [];
  }

  addCollider(minX, maxX, minZ, maxZ) {
    this.colliders.push({
      minX: Math.min(minX, maxX),
      maxX: Math.max(minX, maxX),
      minZ: Math.min(minZ, maxZ),
      maxZ: Math.max(minZ, maxZ)
    });
  }

  addShelter(minX, maxX, minZ, maxZ, roofY = 3.2) {
    this.shelters.push({
      minX: Math.min(minX, maxX),
      maxX: Math.max(minX, maxX),
      minZ: Math.min(minZ, maxZ),
      maxZ: Math.max(minZ, maxZ),
      roofY
    });
  }

  addRainLight(x, y, z, hexColor, intensity = 1.0, radius = 9.0) {
    this.rainLights.push({
      position: new THREE.Vector3(x, y, z),
      color: new THREE.Color(hexColor),
      intensity,
      radius
    });
  }

  addAudioAnchor(type, position, meta = {}) {
    this.audioAnchors.push({ type, position: position.clone(), ...meta });
  }

  isPointSheltered(x, z) {
    for (let i = 0; i < this.shelters.length; i++) {
      const s = this.shelters[i];
      if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Generates a 256x512 world-space shelter heightmap DataTexture for the GPU rain shader.
   * World bounds mapped: X in [-36, +36], Z in [-170, +24].
   * Normalized R channel encodes shelter roof height (0 = open sky, >0 = roof height / 20.0).
   */
  buildShelterHeightTexture() {
    const W = 256;
    const H = 512;
    const minX = -36;
    const maxX = 36;
    const minZ = -170;
    const maxZ = 24;
    const data = new Uint8Array(W * H * 4);

    for (let j = 0; j < H; j++) {
      const wz = minZ + (j + 0.5) / H * (maxZ - minZ);
      for (let i = 0; i < W; i++) {
        const wx = minX + (i + 0.5) / W * (maxX - minX);
        let maxRoof = 0;
        for (let k = 0; k < this.shelters.length; k++) {
          const s = this.shelters[k];
          if (wx >= s.minX && wx <= s.maxX && wz >= s.minZ && wz <= s.maxZ) {
            if (s.roofY > maxRoof) maxRoof = s.roofY;
          }
        }
        const idx = (j * W + i) * 4;
        const val = Math.min(255, Math.round((maxRoof / 20.0) * 255));
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }

    const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;

    return {
      texture: tex,
      bounds: { minX, maxX, minZ, maxZ }
    };
  }
}
