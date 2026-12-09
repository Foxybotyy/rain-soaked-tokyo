import {
  vec2,
  vec3,
  float,
  screenUV,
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
 * LensDropletEffect — Optional Screen-Space Cinema Camera Lens Water Droplet Refraction (Section 24).
 *
 * Disabled by default during first-person walking; lazily compiled ONLY when the user toggles
 * Camera Lens Droplets ON in Settings or Photography Mode!
 *
 * Features:
 *  - Layer 1: Small irregular stationary rainwater droplets clinging to the front lens glass
 *  - Layer 2: Larger gravity-sliding droplets moving downward at varied organic speeds & leaving
 *    thin glistening water tracks
 *  - Physical lens refraction UV offset + subtle specular highlight rim strictly inside each clear
 *    water dome (never opaque white circles and never obscuring large portions of the viewport!)
 */
export function applyLensDropletsTSL(sceneColorNode, uIntensity, uRainIntensity) {
  const aspect = float(16.0 / 9.0);
  const uv0 = screenUV;
  const p = vec2(uv0.x.mul(aspect), uv0.y);

  // Layer 1: Larger sliding droplets along uneven vertical columns
  const grid1 = vec2(p.x.mul(6.5), p.y.mul(3.2));
  const id1 = floor(grid1);
  const h1a = fract(sin(id1.x.mul(127.1).add(id1.y.mul(311.7))).mul(43758.5453));
  const h1b = fract(sin(id1.x.mul(269.5).add(id1.y.mul(183.3))).mul(43758.5453));

  // Varied slide rate driven by rain intensity; some cells stay empty so lens stays clean & cinematic!
  const slideRate1 = float(0.06).add(h1a.mul(0.14)).mul(uRainIntensity.mul(1.4).add(0.25));
  const t1 = fract(time.mul(slideRate1).add(h1b));
  // Subtle non-uniform stop-and-go stick-slip gravity motion!
  const dropY1 = fract(grid1.y.add(t1.add(sin(t1.mul(6.283)).mul(0.07))));
  const wiggle1 = sin(dropY1.mul(12.566).add(h1a.mul(6.283))).mul(0.08);
  const cell1 = vec2(fract(grid1.x).sub(0.5).add(wiggle1), dropY1.sub(0.5));

  const showCell1 = smoothstep(0.46, 0.56, h1a); // ~50% sparse sparse columns
  const rad1 = float(0.095).add(h1b.mul(0.055));
  const d1 = length(vec2(cell1.x, cell1.y.mul(1.45)));
  const drop1 = float(1.0).sub(smoothstep(rad1.mul(0.55), rad1, d1)).mul(showCell1);
  // Thin wet streak trailing above the sliding droplet
  const trail1 = float(1.0).sub(smoothstep(0.012, 0.042, cell1.x.abs()))
    .mul(smoothstep(0.0, 0.42, cell1.y))
    .mul(smoothstep(0.50, 0.08, cell1.y))
    .mul(showCell1)
    .mul(0.35);

  // Layer 2: Fine stationary micro-droplets scattered lightly toward lens edges
  const grid2 = vec2(p.x.mul(15.0), p.y.mul(11.0));
  const id2 = floor(grid2);
  const h2a = fract(sin(id2.x.mul(73.1).add(id2.y.mul(197.3))).mul(23421.631));
  const h2b = fract(sin(id2.x.mul(151.7).add(id2.y.mul(41.9))).mul(19384.217));
  const cell2 = vec2(
    fract(grid2.x).sub(0.5).add(h2a.sub(0.5).mul(0.45)),
    fract(grid2.y).sub(0.5).add(h2b.sub(0.5).mul(0.45))
  );
  // Keep center slightly clearer than edges so central composition stays crisp!
  const edgeBias = smoothstep(0.18, 0.68, length(uv0.sub(vec2(0.5, 0.5))));
  const showCell2 = smoothstep(0.68, 0.78, h2a.add(edgeBias.mul(0.18)));
  const rad2 = float(0.065).add(h2b.mul(0.055));
  const d2 = length(cell2);
  const drop2 = float(1.0).sub(smoothstep(rad2.mul(0.5), rad2, d2)).mul(showCell2);

  // Combine smooth water dome normal offsets for genuine transparent glass lens refraction
  const strength = clamp(uIntensity, float(0.0), float(1.0));
  const refractOffset = cell1.mul(drop1.mul(0.022)).add(cell2.mul(drop2.mul(0.012)))
    .add(vec2(cell1.x, float(0.0)).mul(trail1.mul(0.008)))
    .mul(strength);

  const refractedUV = clamp(uv0.sub(refractOffset), vec2(0.002), vec2(0.998));
  const baseRgb = sceneColorNode.sample(uv0).rgb;
  const refrRgb = sceneColorNode.sample(refractedUV).rgb;
  // Soft 2-tap subtle bokeh defocus strictly inside the water dome
  const blurRgb = refrRgb.mul(0.60)
    .add(sceneColorNode.sample(clamp(refractedUV.add(vec2(0.003, 0.002)), vec2(0.002), vec2(0.998))).rgb.mul(0.20))
    .add(sceneColorNode.sample(clamp(refractedUV.sub(vec2(0.003, 0.002)), vec2(0.002), vec2(0.998))).rgb.mul(0.20));

  const totalMask = clamp(drop1.add(drop2).add(trail1), float(0.0), float(1.0)).mul(strength);
  // Subtle physical grazing rim specular on droplet dome
  const rimHighlight = clamp(drop1.mul(smoothstep(rad1.mul(0.45), rad1.mul(0.92), d1)), float(0.0), float(1.0))
    .add(drop2.mul(smoothstep(rad2.mul(0.45), rad2.mul(0.92), d2)))
    .mul(strength)
    .mul(0.14);

  return mix(baseRgb, blurRgb, totalMask).add(vec3(0.75, 0.84, 0.96).mul(rimHighlight));
}
