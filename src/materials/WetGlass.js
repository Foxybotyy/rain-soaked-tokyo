import * as THREE from 'three/webgpu';
import {
  vec2,
  vec3,
  float,
  texture,
  uv,
  positionLocal,
  positionWorld,
  normalWorld,
  cameraPosition,
  dot,
  normalize,
  pow,
  sin,
  cos,
  fract,
  floor,
  length,
  smoothstep,
  clamp,
  mix,
  time
} from 'three/tsl';

/**
 * TSL Rain-Streaked Glass Material for storefronts, vending machines & illuminated windows
 * Features Fresnel reflections + sliding vertical raindrop trails!
 */
export function createWetGlassMaterial(wetnessUniforms, {
  tint = 0xdbe6ef,
  opacity = 0.28,
  roughness = 0.08,
  emissiveTint = null,
  emissiveStrength = 0.0
} = {}) {
  const { uRainIntensity, uWetness } = wetnessUniforms;

  const mat = new THREE.MeshPhysicalNodeMaterial({
    color: new THREE.Color(tint),
    roughness,
    metalness: 0.05,
    ior: 1.5,
    transparent: true,
    opacity,
    depthWrite: false,
    envMapIntensity: 0.95
  });

  // Procedural animated sliding raindrop beads on vertical glass panes
  const p = vec2(positionWorld.x.add(positionWorld.z), positionWorld.y);
  const grid = vec2(p.x.mul(14.0), p.y.mul(5.0));
  const colId = floor(grid.x);
  const dropPhase = fract(sin(colId.mul(91.7)).mul(43758.5));
  const dropY = fract(grid.y.add(time.mul(0.32).mul(dropPhase.mul(0.6).add(0.45))).add(dropPhase));
  const cellLocal = vec2(fract(grid.x).sub(0.5), dropY.sub(0.5));
  const bead = float(1.0).sub(smoothstep(0.06, 0.22, length(vec2(cellLocal.x, cellLocal.y.mul(2.2)))));
  const trail = float(1.0).sub(smoothstep(0.02, 0.09, cellLocal.x.abs())).mul(smoothstep(0.5, 0.0, dropY)).mul(0.45);
  const dropMask = clamp(bead.add(trail), 0.0, 1.0).mul(clamp(uRainIntensity.mul(1.2).add(uWetness.mul(0.35)), 0.0, 1.0));

  // Raindrops create tiny bright roughness discontinuities & condensation haze
  mat.roughnessNode = clamp(float(roughness).add(float(0.14).mul(float(1.0).sub(dropMask))).mul(uWetness.mul(0.4).add(0.6)), 0.04, 0.34);

  if (emissiveTint && emissiveStrength > 0) {
    const eCol = new THREE.Color(emissiveTint);
    mat.emissiveNode = vec3(eCol.r, eCol.g, eCol.b).mul(emissiveStrength);
  }

  return mat;
}

/**
 * TSL Glowing Translucent Japanese Paper Chochin Lantern Material
 * Simulates internal bulb core scattering, paper fibers, bamboo rib dimming, and warm view-dependent glow.
 */
export function createPaperLanternMaterial(lanternTex, {
  glowColor = 0xffb866,
  intensity = 2.6,
  roughness = 0.65
} = {}) {
  const mat = new THREE.MeshStandardNodeMaterial({
    roughness,
    metalness: 0.0,
    envMapIntensity: 0.2
  });

  // Flip U and V so vertical Japanese calligraphy reads upright & left-to-right around the Blender glTF cylinder!
  const lanUV = vec2(float(1.0).sub(uv().x), float(1.0).sub(uv().y));
  const texNode = texture(lanternTex, lanUV);
  const gCol = new THREE.Color(glowColor);
  const gVec = vec3(gCol.r, gCol.g, gCol.b);

  // Keep black brush calligraphy strokes jet-black (only glowing translucent paper transmits internal bulb light!)
  const paperTrans = clamp(dot(texNode.rgb, vec3(0.30, 0.59, 0.11)), 0.0, 1.0).pow(1.65);

  // Brighter subsurface core near middle of lantern, slightly softer toward top/bottom wooden caps
  const vCoord = uv().y;
  const bulbFalloff = sin(vCoord.mul(3.14159)).pow(0.62).mul(0.52).add(0.52);

  // Subtle breathing warm tungsten micro-flicker (barely perceptible, organic)
  const microPulse = sin(time.mul(3.1).add(positionWorld.z.mul(1.7))).mul(0.02).add(1.0);

  // Soft Fresnel edge thickening (paper looks slightly denser at grazing edges)
  const viewDir = normalize(cameraPosition.sub(positionWorld));
  const facing = clamp(dot(normalWorld, viewDir).abs(), 0.15, 1.0);
  const translucency = pow(facing, 0.42).mul(0.45).add(0.58);

  mat.colorNode = texNode.rgb;
  mat.emissiveNode = texNode.rgb.mul(gVec).mul(intensity).mul(paperTrans).mul(bulbFalloff).mul(translucency).mul(microPulse);

  return mat;
}

/**
 * TSL Wind-Animated Traditional Fabric Noren Curtain Material
 * Bottom edge sways gently in the night breeze; top rod edge stays pinned!
 */
export function createNorenMaterial(norenTex, wetnessUniforms) {
  const { uWind } = wetnessUniforms;

  const mat = new THREE.MeshStandardNodeMaterial({
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide
  });

  const texSample = texture(norenTex, uv());
  mat.colorNode = texSample.rgb.mul(0.76);
  // Subtle warm backlit translucency from the ramen shop interior (fabric, never neon!)
  mat.emissiveNode = texSample.rgb.mul(vec3(0.42, 0.22, 0.10)).mul(0.065);

  // Vertex wind displacement anchored at top (uv.y == 1) and swaying smoothly at bottom (uv.y == 0)
  const swayWeight = pow(float(1.0).sub(uv().y), 1.65);
  const flutter = sin(time.mul(2.4).add(positionWorld.z.mul(4.5))).mul(0.042)
    .add(cos(time.mul(4.1).add(positionWorld.z.mul(9.0))).mul(0.014));
  const windScale = clamp(uWind.mul(1.6).add(0.35), 0.25, 2.2);

  mat.positionNode = positionLocal.add(vec3(flutter.mul(swayWeight).mul(windScale), float(0.0), float(0.0)));

  return mat;
}
