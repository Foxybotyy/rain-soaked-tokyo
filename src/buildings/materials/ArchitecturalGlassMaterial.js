import * as THREE from 'three/webgpu';
import {
  vec2,
  vec3,
  float,
  positionWorld,
  normalWorld,
  cameraPosition,
  uv,
  dot,
  normalize,
  pow,
  sin,
  fract,
  floor,
  length,
  smoothstep,
  clamp,
  mix,
  mx_fractal_noise_float,
  time
} from 'three/tsl';

/**
 * ArchitecturalGlassMaterial — Physically Based IOR 1.50 Building Window Glass (Sections 10 & 27)
 * Variants:
 *  - 'clear': Clear residential/commercial glass with Fresnel reflections, fine edge dust, stationary beads & sliding raindrop rivulets
 *  - 'restaurantCondensed': Warm restaurant interior glass with soft misty condensation around cool perimeter edges
 *    AND clear rivulet paths carved cleanly through the fog by sliding exterior raindrops!
 *  - 'frosted': Textured bathroom/bar privacy glass (higher diffuse scatter, soft interior glow transmission)
 */
export function createArchitecturalGlassMaterial(bldgUniforms, options = {}) {
  const {
    variant = 'clear',
    tint = 0xdbe6ef,
    opacity = 0.24,
    roughness = 0.06
  } = options;

  const isCondensed = variant === 'restaurantCondensed';
  const isFrosted = variant === 'frosted';

  const mat = new THREE.MeshPhysicalNodeMaterial({
    color: new THREE.Color(tint),
    roughness: isFrosted ? 0.36 : roughness,
    metalness: 0.02,
    ior: 1.50,
    reflectivity: 0.92,
    transparent: true,
    opacity: isFrosted ? 0.56 : opacity,
    depthWrite: false,
    envMapIntensity: 1.05
  });

  // World-space vertical pane coordinates
  const p = vec2(positionWorld.x.add(positionWorld.z), positionWorld.y);

  // 1. Two-layer physical exterior glass rainwater system (Section 18):
  //    Layer A: Tiny stationary surface-tension micro-droplets clinging unevenly across the pane
  //    Layer B: Larger gravity-sliding droplets running downward at varied rates along wiggly tracks,
  //             merging beads along their path & wiping clear rivulets through restaurant condensation!
  const grid = vec2(p.x.mul(15.0), p.y.mul(5.0));
  const colId = floor(grid.x);
  const phase = fract(sin(colId.mul(91.73)).mul(43758.54));
  const slideSpeed = float(0.12).add(phase.mul(0.26)).mul(bldgUniforms.uSharedRain.mul(2.1).add(0.18));
  const slideT = time.mul(slideSpeed).add(phase);
  // Subtle organic stick-slip hesitation as real glass droplets accumulate weight & release
  const dropY = fract(grid.y.add(slideT.add(sin(slideT.mul(6.283)).mul(0.06))));
  const cell = vec2(fract(grid.x).sub(0.5), dropY.sub(0.5));
  const wiggleX = cell.x.add(sin(p.y.mul(16.0).add(colId.mul(2.1))).mul(0.095));
  const headBead = float(1.0).sub(smoothstep(0.04, 0.19, length(vec2(wiggleX, cell.y.mul(2.0)))));
  const clearTrail = float(1.0).sub(smoothstep(0.018, 0.10, wiggleX.abs())).mul(smoothstep(0.5, -0.40, cell.y)).mul(0.82);

  // Layer A: Stationary surface-tension micro-beads (higher frequency cell scatter)
  const sGrid = vec2(p.x.mul(38.0), p.y.mul(38.0));
  const sId = floor(sGrid);
  const sHash = fract(sin(sId.x.mul(127.1).add(sId.y.mul(311.7))).mul(43758.5453));
  const sCell = vec2(fract(sGrid.x).sub(0.5), fract(sGrid.y).sub(0.5));
  const staticBeads = float(1.0).sub(smoothstep(0.08, 0.28, length(sCell)))
    .mul(smoothstep(0.45, 0.72, sHash))
    .mul(float(1.0).sub(clearTrail.mul(0.85)));

  const dropMask = clamp(headBead.add(clearTrail).add(staticBeads.mul(0.42)), 0.0, 1.0).mul(bldgUniforms.uDropletDensity);

  // 2. Fine dust & rainwater pooling near bottom & perimeter window frame edges
  const edgeDist = uv().sub(0.5).abs().mul(2.0);
  const frameEdge = smoothstep(0.70, 0.98, edgeDist.x.max(edgeDist.y));
  const bottomPool = smoothstep(0.18, 0.0, uv().y).mul(bldgUniforms.uDropletDensity).mul(0.45);

  // 3. Physical Fresnel reflection opacity boost at grazing angles (IOR 1.50 -> F0 = 0.04)
  const viewDir = normalize(cameraPosition.sub(positionWorld));
  const nDotV = clamp(dot(normalWorld, viewDir).abs(), 0.04, 1.0);
  const fresnel = float(0.04).add(float(0.96).mul(pow(float(1.0).sub(nDotV), 4.6)));

  if (isCondensed) {
    // Warm restaurant window condensation: soft organic steam fog thickest near cooler glass edges,
    // wiped crystal-clear along sliding vertical droplet rivulet trails!
    const fogNoise = mx_fractal_noise_float(p.mul(2.4).add(vec2(4.2, -1.9)), 3, 2.0, 0.5, 0.5).add(0.5);
    const condPatch = clamp(frameEdge.mul(0.65).add(fogNoise.mul(0.58)), 0.0, 1.0)
      .mul(bldgUniforms.uWindowCondensation)
      .mul(float(1.0).sub(dropMask.mul(0.85)));

    mat.roughnessNode = clamp(float(0.06).add(condPatch.mul(0.42)).add(frameEdge.mul(0.10)).sub(headBead.mul(0.04)), 0.03, 0.54);
    mat.opacityNode = clamp(float(opacity).add(condPatch.mul(0.28)).add(fresnel.mul(0.38)).add(bottomPool.mul(0.14)), 0.14, 0.80);
  } else if (isFrosted) {
    const frostTex = mx_fractal_noise_float(p.mul(14.0), 2, 2.0, 0.5, 0.12).add(0.36);
    mat.roughnessNode = clamp(frostTex.sub(dropMask.mul(0.20)), 0.12, 0.58);
    mat.opacityNode = clamp(float(0.52).add(fresnel.mul(0.32)), 0.42, 0.85);
  } else {
    mat.roughnessNode = clamp(float(roughness).add(frameEdge.mul(0.16)).add(staticBeads.mul(0.08)).sub(headBead.mul(0.03)), 0.02, 0.34);
    mat.opacityNode = clamp(float(opacity).add(fresnel.mul(0.48)).add(frameEdge.mul(0.14)).add(headBead.mul(0.09)).add(bottomPool.mul(0.10)), 0.16, 0.86);
  }

  return mat;
}
