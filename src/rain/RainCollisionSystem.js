import * as THREE from 'three/webgpu';
import { sampleRoadElevation } from '../road/RoadDamageSystem.js';

/**
 * RainCollisionSystem — High-Resolution GPU World-Space Environmental Collision,
 * Shelter Exposure & Surface Classification Map (Sections 9 & 10).
 *
 * Encodes a 512x1024 RGBA DataTexture covering the full explorable neighborhood:
 *   X in [-36, +36] m  (~14 cm/texel)
 *   Z in [-170, +24] m (~19 cm/texel)
 *
 * Channels:
 *   R: Top-down shelter / roof height (roofY / 20.0; 0 = open sky, >0 = roof/awning/balcony height!)
 *   G: Soft rain exposure mask (0 = deep sheltered interior/canopy, 0.25..0.75 = awning edge splashback
 *      & wind-penetration band, 1.0 = fully open sky!)
 *   B: Surface material class (0.0 = asphalt road, 0.25 = concrete sidewalk/curb, 0.55 = metal awning,
 *      0.85 = building roof/wall)
 *   A: Physical ground/road elevation ((roadY + 0.10) / 0.40) so GPU compute particles terminate
 *      EXACTLY on uneven potholes, road camber & sidewalks!
 */
export const COLLISION_BOUNDS = {
  minX: -36.0,
  maxX: 36.0,
  minZ: -170.0,
  maxZ: 24.0,
  width: 512,
  height: 1024
};

export class RainCollisionSystem {
  constructor(worldScene) {
    this.world = worldScene;
    this.bounds = COLLISION_BOUNDS;
    this.width = COLLISION_BOUNDS.width;
    this.height = COLLISION_BOUNDS.height;

    this._rawData = new Uint8Array(this.width * this.height * 4);
    this.texture = this._buildCollisionMap();
  }

  _buildCollisionMap() {
    const W = this.width;
    const H = this.height;
    const { minX, maxX, minZ, maxZ } = this.bounds;
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;
    const shelters = this.world.shelters || [];
    const data = this._rawData;

    // Pre-pass: exact roof height, material class, and ground elevation per texel
    const roofField = new Float32Array(W * H);

    for (let j = 0; j < H; j++) {
      const wz = minZ + ((j + 0.5) / H) * spanZ;
      for (let i = 0; i < W; i++) {
        const wx = minX + ((i + 0.5) / W) * spanX;

        let maxRoof = 0.0;
        let isAwning = false;

        for (let k = 0; k < shelters.length; k++) {
          const s = shelters[k];
          if (wx >= s.minX && wx <= s.maxX && wz >= s.minZ && wz <= s.maxZ) {
            if (s.roofY > maxRoof) {
              maxRoof = s.roofY;
              isAwning = s.roofY < 4.2;
            }
          }
        }

        const cellIdx = j * W + i;
        roofField[cellIdx] = maxRoof;

        // Classify surface material for impact splashes & runoff
        const absX = Math.abs(wx);
        let matClass = 0.0; // road asphalt
        if (maxRoof > 4.2) {
          matClass = 0.85;  // building roof / upper structure
        } else if (isAwning) {
          matClass = 0.55;  // storefront metal/fabric awning
        } else if (absX > 2.32) {
          matClass = 0.25;  // concrete sidewalk / curb / alley floor
        }

        // Exact road/sidewalk physical ground elevation
        const roadY = absX > 2.42 ? 0.036 : sampleRoadElevation(wx, wz);
        const encGround = Math.max(0, Math.min(255, Math.round(((roadY + 0.10) / 0.40) * 255)));
        const encRoof = Math.max(0, Math.min(255, Math.round((maxRoof / 20.0) * 255)));

        const pIdx = cellIdx * 4;
        data[pIdx + 0] = encRoof;
        data[pIdx + 1] = maxRoof > 0.1 ? 0 : 255; // refined in exposure smoothing pass below!
        data[pIdx + 2] = Math.round(matClass * 255);
        data[pIdx + 3] = encGround;
      }
    }

    // Pass 2: Soft shelter-edge rain exposure feathering (~0.55m gradual wind-driven transition
    // along awning edges so wet/dry boundaries look organic instead of razor-sharp squares!)
    const expSrc = new Float32Array(W * H);
    for (let idx = 0; idx < W * H; idx++) {
      expSrc[idx] = roofField[idx] > 0.1 ? 0.0 : 1.0;
    }

    const rTap = 3;
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        let sum = 0.0;
        let wSum = 0.0;
        for (let dj = -rTap; dj <= rTap; dj++) {
          const nj = Math.max(0, Math.min(H - 1, j + dj));
          for (let di = -rTap; di <= rTap; di++) {
            const ni = Math.max(0, Math.min(W - 1, i + di));
            const dist2 = di * di + dj * dj;
            const wt = 1.0 / (1.0 + dist2 * 0.55);
            sum += expSrc[nj * W + ni] * wt;
            wSum += wt;
          }
        }
        const softExp = sum / wSum;
        data[(j * W + i) * 4 + 1] = Math.max(0, Math.min(255, Math.round(softExp * 255)));
      }
    }

    const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Fast O(1) CPU lookup returning shelter roof height, soft exposure [0..1],
   * surface material class, and physical ground elevation at any (x, z) point.
   */
  sampleAt(wx, wz) {
    const { minX, maxX, minZ, maxZ } = this.bounds;
    const u = Math.max(0, Math.min(0.999, (wx - minX) / (maxX - minX)));
    const v = Math.max(0, Math.min(0.999, (wz - minZ) / (maxZ - minZ)));
    const ix = Math.floor(u * this.width);
    const iy = Math.floor(v * this.height);
    const idx = (iy * this.width + ix) * 4;
    return {
      roofY: (this._rawData[idx + 0] / 255.0) * 20.0,
      exposure: this._rawData[idx + 1] / 255.0,
      materialClass: this._rawData[idx + 2] / 255.0,
      groundY: (this._rawData[idx + 3] / 255.0) * 0.40 - 0.10
    };
  }
}
