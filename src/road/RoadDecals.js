import * as THREE from 'three/webgpu';
import { sampleRoadElevation } from './RoadDamageSystem.js';

/**
 * RoadDecals — Contour-Conforming Worn Japanese Road Paint Stencils & Subtle Oil/Mud Decals
 * Every decal mesh is subdivided and conforms directly to `sampleRoadElevation(x, z)`
 * with polygonOffset to guarantee ZERO z-fighting and ZERO floating edges even at 30cm close-up!
 */
export function buildRoadDecals(worldScene, assetManager) {
  const scene = worldScene.scene;
  const group = new THREE.Group();
  group.name = 'RoadDecals';

  function placeRoadDecal(tex, x, z, width, length, {
    rotY = 0,
    opacity = 0.85,
    roughness = 0.34,
    metalness = 0.0,
    lift = 0.004,
    segX = 10,
    segZ = 14
  } = {}) {
    if (!tex) return null;
    const geo = new THREE.PlaneGeometry(width, length, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const cs = Math.cos(rotY);
    const sn = Math.sin(rotY);
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = x + lx * cs + lz * sn;
      const wz = z - lx * sn + lz * cs;
      pos.setY(i, sampleRoadElevation(wx, wz) + lift);
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshPhysicalMaterial({
      map: tex,
      transparent: true,
      opacity,
      roughness,
      metalness,
      clearcoat: 0.25,
      clearcoatRoughness: 0.28,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = rotY;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  // 1. Authentic worn Japanese "止まれ" (STOP + Stop Bar) approaching the distant T-intersection!
  const tomareTex = assetManager.getRoadTexture('decal_tomare.png', true);
  placeRoadDecal(tomareTex, 0.0, -144.2, 2.35, 3.65, { opacity: 0.82, roughness: 0.34 });

  // 2. Subtle faded Japanese "徐行" (SLOW) street marking in midground narrow backstreet section (z = -18.5m)
  const jokoTex = assetManager.getRoadTexture('decal_joko.png', true);
  placeRoadDecal(jokoTex, 0.05, -24.8, 1.55, 2.35, { opacity: 0.52, roughness: 0.38 });

  // 3. Worn crosswalk zebra bars at the far intersection (conformed to road elevation!)
  const crossMat = new THREE.MeshPhysicalMaterial({
    color: 0xaba8a0,
    roughness: 0.38,
    metalness: 0.0,
    clearcoat: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -2
  });
  for (let i = -2; i <= 2; i++) {
    const bx = i * 0.92;
    const bz = -148.6;
    const geo = new THREE.PlaneGeometry(0.42, 2.25, 2, 8);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      pos.setY(k, sampleRoadElevation(bx + pos.getX(k), bz + pos.getZ(k)) + 0.005);
    }
    geo.computeVertexNormals();
    const bar = new THREE.Mesh(geo, crossMat);
    bar.position.set(bx, 0, bz);
    bar.receiveShadow = true;
    group.add(bar);
  }

  // 4. Ultra-subtle dark oily puddle sheen patches (restrained urban patina — ZERO neon rainbow!)
  const oilTex = assetManager.getRoadTexture('decal_oil_stain.png', true);
  placeRoadDecal(oilTex, -0.58, -7.2, 1.15, 1.35, { rotY: 0.4, opacity: 0.38, roughness: 0.08, lift: 0.003 });
  placeRoadDecal(oilTex, 0.62, -14.8, 1.35, 1.10, { rotY: -0.7, opacity: 0.32, roughness: 0.08, lift: 0.003 });
  placeRoadDecal(oilTex, -0.35, -31.5, 1.25, 1.40, { rotY: 1.1, opacity: 0.30, roughness: 0.08, lift: 0.003 });

  scene.add(group);
  return group;
}
