import * as THREE from 'three/webgpu';
import {
  vec3,
  float,
  uniform,
  attribute,
  positionLocal,
  cameraPosition,
  uv,
  mix,
  clamp,
  smoothstep,
  fract,
  max,
  pow,
  length,
  normalize,
  cross
} from 'three/tsl';

/**
 * DrippingWaterSystem — Rooftop Eaves, Storefront Awnings, Overhead Cables, Signage,
 * Potted Foliage Leaf-Tips & Downspout Runoff Streams (Sections 16, 17, 20).
 *
 * Uses realistic surface-tension hang -> gravity-accelerated teardrop detachment physics,
 * gentle horizontal wind drift from WindFieldSystem, warm/cool local tinting, and slow-motion support!
 */
export class DrippingWaterSystem {
  constructor(worldScene, windFieldSystem, wetnessUniforms) {
    this.world = worldScene;
    this.scene = worldScene.scene;
    this.wind = windFieldSystem;
    this.wetnessUniforms = wetnessUniforms;
    this.enabled = true;

    this.uSimTime = uniform(0.0);
    this._buildArchitecturalDrips();
    this._buildDownspoutRunoff();
  }

  _buildArchitecturalDrips() {
    // Curated real architectural attachment lines & low-points matching exact geometry in the Tokyo street!
    const dripSources = [
      // 1. Storefront metal & fabric awning front drip lips (warm restaurant spill vs cool vending side)
      { x0: -2.28, x1: -2.28, y0: 2.54, y1: 2.54, z0: -2.25, z1: -6.55, count: 34, warm: 1.0, rateMul: 1.15, sizeMul: 1.05 }, // Hero Ramen awning
      { x0: -2.26, x1: -2.26, y0: 2.50, y1: 2.50, z0:  3.45, z1: -1.95, count: 24, warm: 0.4, rateMul: 0.95, sizeMul: 1.00 }, // Closed shutter curved awning
      { x0: -2.42, x1: -2.42, y0: 2.64, y1: 2.64, z0: -6.60, z1: -8.45, count: 16, warm: 0.1, rateMul: 0.95, sizeMul: 0.98 }, // Vending overhang
      { x0: -2.36, x1: -2.36, y0: 2.62, y1: 2.62, z0: -11.95, z1: -17.30, count: 26, warm: 1.0, rateMul: 1.10, sizeMul: 1.05 }, // Midground Izakaya kawara eave
      { x0:  2.44, x1:  2.44, y0: 2.60, y1: 2.60, z0: -4.15, z1: -10.50, count: 22, warm: 0.5, rateMul: 0.95, sizeMul: 1.00 }, // Right foreground awning
      { x0: -2.38, x1: -2.38, y0: 2.58, y1: 2.58, z0: -20.6, z1: -28.0,  count: 18, warm: 0.8, rateMul: 0.90, sizeMul: 1.00 }, // Midground left awnings
      { x0:  2.42, x1:  2.42, y0: 2.58, y1: 2.58, z0: -14.2, z1: -24.5,  count: 18, warm: 0.6, rateMul: 0.90, sizeMul: 1.00 }, // Midground right awnings

      // 2. Concentrated canopy corner drainage drips (slightly larger, steady post-rain runoff!)
      { x0: -2.28, x1: -2.28, y0: 2.52, y1: 2.52, z0: -2.26, z1: -2.30, count: 5, warm: 0.95, rateMul: 1.55, sizeMul: 1.25 },
      { x0: -2.28, x1: -2.28, y0: 2.52, y1: 2.52, z0: -6.52, z1: -6.56, count: 5, warm: 0.85, rateMul: 1.55, sizeMul: 1.25 },
      { x0: -2.36, x1: -2.36, y0: 2.60, y1: 2.60, z0: -12.0, z1: -12.04, count: 4, warm: 1.00, rateMul: 1.45, sizeMul: 1.20 },

      // 3. Upper rooftop parapets & balcony railing edges (high silver drops catching streetlight glow)
      { x0: -2.65, x1: -2.65, y0: 5.85, y1: 5.85, z0: -2.0, z1: -16.5, count: 14, warm: 0.15, rateMul: 0.65, sizeMul: 1.12 },
      { x0:  2.72, x1:  2.72, y0: 5.90, y1: 5.90, z0: -4.0, z1: -19.0, count: 12, warm: 0.15, rateMul: 0.65, sizeMul: 1.12 },

      // 4. Sagging overhead utility cable low points & vertical metal wall sign bottom edges (Section 17 — subtle & larger!)
      { x0: -1.15, x1:  0.85, y0: 6.08, y1: 5.92, z0: -1.8, z1: -13.5, count: 12, warm: 0.0, rateMul: 0.42, sizeMul: 1.32 },
      { x0:  0.75, x1: -1.05, y0: 5.88, y1: 6.02, z0: -8.0, z1: -22.0, count: 12, warm: 0.0, rateMul: 0.42, sizeMul: 1.32 },
      // Bottom frames of hero Ramen wooden sign & vertical backlit Yakitori/Izakaya signs
      { x0: -2.62, x1: -2.62, y0: 3.10, y1: 3.10, z0: -3.6, z1: -5.1,  count: 6, warm: 1.0, rateMul: 0.55, sizeMul: 1.18 },
      { x0: -2.56, x1: -2.56, y0: 3.80, y1: 3.80, z0: -12.8, z1: -13.5, count: 5, warm: 0.85, rateMul: 0.55, sizeMul: 1.18 },

      // 5. Potted Japanese Aspidistra & evergreen shrub leaf-tip drips (Section 20 — subtle localized drops!)
      { x0: -2.92, x1: -2.72, y0: 0.52, y1: 0.66, z0: -2.20, z1: -1.90, count: 7, warm: 0.9, rateMul: 0.45, sizeMul: 0.85 },
      { x0: -2.96, x1: -2.76, y0: 0.55, y1: 0.72, z0: -12.1, z1: -11.8, count: 6, warm: 0.8, rateMul: 0.42, sizeMul: 0.85 },
      { x0:  2.76, x1:  2.95, y0: 0.52, y1: 0.68, z0: -13.25, z1: -12.95, count: 6, warm: 0.4, rateMul: 0.42, sizeMul: 0.85 }
    ];

    const total = dripSources.reduce((acc, d) => acc + d.count, 0);
    const origins = new Float32Array(total * 4);
    const params = new Float32Array(total * 4); // x: warmTint, y: rateMul, z: sizeMul, w: jitterSeed

    let idx = 0;
    for (const dl of dripSources) {
      for (let i = 0; i < dl.count; i++) {
        const f = dl.count > 1 ? (i + Math.random() * 0.72) / dl.count : 0.5;
        origins[idx * 4 + 0] = dl.x0 + (dl.x1 - dl.x0) * f + (Math.random() - 0.5) * 0.035;
        origins[idx * 4 + 1] = dl.y0 + (dl.y1 - dl.y0) * f;
        origins[idx * 4 + 2] = dl.z0 + (dl.z1 - dl.z0) * f + (Math.random() - 0.5) * 0.035;
        origins[idx * 4 + 3] = Math.random(); // non-synchronized cycle phase!

        params[idx * 4 + 0] = dl.warm;
        params[idx * 4 + 1] = dl.rateMul * (0.72 + Math.random() * 0.56); // organic non-repetitive drip cadence!
        params[idx * 4 + 2] = dl.sizeMul * (0.82 + Math.random() * 0.38);
        params[idx * 4 + 3] = Math.random();
        idx++;
      }
    }

    const baseGeo = new THREE.PlaneGeometry(0.011, 0.075);
    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = baseGeo.index;
    instGeo.attributes.position = baseGeo.attributes.position;
    instGeo.attributes.uv = baseGeo.attributes.uv;
    instGeo.setAttribute('aDrip', new THREE.InstancedBufferAttribute(origins, 4));
    instGeo.setAttribute('aParam', new THREE.InstancedBufferAttribute(params, 4));
    instGeo.instanceCount = total;

    const aDrip = attribute('aDrip', 'vec4');
    const aParam = attribute('aParam', 'vec4');

    const mat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide
    });

    // Authentic hang-and-fall cadence: lingers as round bead on lip (0..0.22), then detaches with g=9.8m/s²!
    const baseRate = float(0.28)
      .add(this.wetnessUniforms.uWetness.mul(0.32))
      .add(this.wetnessUniforms.uRainIntensity.mul(0.95));
    const rawPhase = fract(this.uSimTime.mul(baseRate).mul(aParam.y).add(aDrip.w));
    const fallT = smoothstep(0.20, 1.0, rawPhase);
    const fallDist = fallT.mul(fallT).mul(aDrip.y.sub(0.04));
    const curY = max(float(0.04), aDrip.y.sub(fallDist));

    // Gentle wind deflection as accumulated heavy droplets fall down from eaves/cables!
    const windDrift = fallT.mul(fallT).mul(0.10);
    const windVel = this.wind.uniforms.uWindVelocity;
    const dropPos = vec3(
      aDrip.x.add(windVel.x.mul(windDrift)),
      curY,
      aDrip.z.add(windVel.z.mul(windDrift))
    );

    const toCam = normalize(cameraPosition.sub(dropPos));
    const right = normalize(cross(vec3(0, 1, 0), toCam));
    const stretchY = float(0.24).add(fallT.mul(1.75)).mul(aParam.z);
    const widthX = mix(float(1.05), float(0.58), fallT).mul(aParam.z);

    mat.positionNode = dropPos
      .add(right.mul(positionLocal.x.mul(widthX)))
      .add(vec3(0, positionLocal.y.mul(stretchY), 0));

    // Optical teardrop bead + soft trailing motion shimmer
    const v = uv().y;
    const uDist = uv().x.sub(0.5).abs().mul(2.0);
    const dropBead = smoothstep(0.0, 0.24, v).mul(float(1.0).sub(smoothstep(0.24, 0.92, v)));
    const tailGlow = smoothstep(0.0, 0.16, v).mul(pow(float(1.0).sub(v), float(1.45))).mul(fallT);
    const uMask = float(1.0).sub(smoothstep(0.12, 0.90, uDist));
    const wetVis = smoothstep(0.14, 0.62, this.wetnessUniforms.uWetness);
    const camFade = float(1.0).sub(smoothstep(18.0, 34.0, length(cameraPosition.sub(dropPos))));

    const skyFlash = this.wetnessUniforms.uLightningFlash;
    const dripCol = mix(vec3(0.66, 0.78, 0.92), vec3(0.98, 0.78, 0.50), aParam.x)
      .add(vec3(0.45, 0.55, 0.75).mul(skyFlash));

    mat.colorNode = dripCol.mul(float(0.82).add(dropBead.mul(0.85)));
    mat.opacityNode = clamp(
      uMask.mul(dropBead.mul(0.75).add(tailGlow.mul(0.42))).mul(wetVis).mul(camFade).mul(0.56),
      float(0.0),
      float(0.68)
    );

    this.dripMesh = new THREE.Mesh(instGeo, mat);
    this.dripMesh.frustumCulled = false;
    this.dripMesh.renderOrder = 12;
    this.scene.add(this.dripMesh);
  }

  /**
   * Subtle glistening thin water runoff trickles emerging from drainage downpipe outlets into gutters
   * during moderate/heavy/torrential rainfall (Section 16)!
   */
  _buildDownspoutRunoff() {
    const spoutSpots = [
      { x: -3.02, z: -2.02, dirX:  1, warm: 0.75 },
      { x: -3.02, z: -11.82, dirX: 1, warm: 0.80 },
      { x:  3.04, z: -4.12, dirX: -1, warm: 0.35 },
      { x:  3.04, z: -14.20, dirX: -1, warm: 0.45 },
      { x: -3.02, z: -24.10, dirX: 1, warm: 0.55 }
    ];

    const perSpout = 10;
    const total = spoutSpots.length * perSpout;
    const seeds = new Float32Array(total * 4);
    const dirs = new Float32Array(total * 4);
    let idx = 0;
    for (const sp of spoutSpots) {
      for (let i = 0; i < perSpout; i++) {
        seeds[idx * 4 + 0] = sp.x;
        seeds[idx * 4 + 1] = 0.24; // spout exit elbow height above sidewalk
        seeds[idx * 4 + 2] = sp.z;
        seeds[idx * 4 + 3] = i / perSpout + Math.random() * 0.08;
        dirs[idx * 4 + 0] = sp.dirX;
        dirs[idx * 4 + 1] = sp.warm;
        dirs[idx * 4 + 2] = 0.8 + Math.random() * 0.4;
        dirs[idx * 4 + 3] = Math.random();
        idx++;
      }
    }

    const baseGeo = new THREE.PlaneGeometry(0.014, 0.055);
    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = baseGeo.index;
    instGeo.attributes.position = baseGeo.attributes.position;
    instGeo.attributes.uv = baseGeo.attributes.uv;
    instGeo.setAttribute('aSpout', new THREE.InstancedBufferAttribute(seeds, 4));
    instGeo.setAttribute('aSpoutDir', new THREE.InstancedBufferAttribute(dirs, 4));
    instGeo.instanceCount = total;

    const aSpout = attribute('aSpout', 'vec4');
    const aDir = attribute('aSpoutDir', 'vec4');

    const mat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide
    });

    const t = fract(this.uSimTime.mul(float(1.65).add(this.wetnessUniforms.uRainIntensity.mul(2.1))).add(aSpout.w));
    // Parabolic outflow stream arching 18cm outward toward the roadside U-trench!
    const px = aSpout.x.add(aDir.x.mul(t.mul(0.20)));
    const py = max(float(0.03), aSpout.y.sub(t.mul(t).mul(0.22)));
    const pz = aSpout.z.add(aDir.w.sub(0.5).mul(0.025));
    const pos = vec3(px, py, pz);

    const toCam = normalize(cameraPosition.sub(pos));
    const right = normalize(cross(vec3(0, 1, 0), toCam));
    mat.positionNode = pos.add(right.mul(positionLocal.x)).add(vec3(0, positionLocal.y, 0));

    const runoffVis = smoothstep(0.22, 0.78, this.wetnessUniforms.uRainIntensity);
    const uDist = uv().x.sub(0.5).abs().mul(2.0);
    const alpha = float(1.0).sub(smoothstep(0.1, 0.9, uDist)).mul(smoothstep(0.0, 0.15, t)).mul(smoothstep(1.0, 0.78, t)).mul(runoffVis).mul(0.42);
    mat.colorNode = mix(vec3(0.72, 0.82, 0.94), vec3(0.96, 0.82, 0.62), aDir.y);
    mat.opacityNode = alpha;

    this.runoffMesh = new THREE.Mesh(instGeo, mat);
    this.runoffMesh.frustumCulled = false;
    this.runoffMesh.renderOrder = 12;
    this.scene.add(this.runoffMesh);
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (this.dripMesh) this.dripMesh.visible = enabled;
    if (this.runoffMesh) this.runoffMesh.visible = enabled;
  }

  update(simDt) {
    this.uSimTime.value += simDt;
  }
}
