import { uniform } from 'three/tsl';

/**
 * WetnessSystem — Centralized Road & Environment Material Uniform Registry.
 * Exposes all physically based road parameters + developer road-debug uniforms:
 *   - Asphalt wetness, puddle coverage, puddle depth, rain intensity
 *   - Reflection intensity, ripple strength, surface roughness bias
 *   - Asphalt color variation, water runoff flow speed
 *   - Debug visualization mode & individual layer toggle switches
 */
export function createWetnessSystem() {
  const uniforms = {
    // Core environmental wetness & weather uniforms (shared with facades, glass, rain & road!)
    uWetness: uniform(0.84),             // 0 = dry, 0.84 = post-rain Tokyo reference, 1.0 = storm saturated
    uPuddleLevel: uniform(0.58),         // Standing water puddle coverage threshold
    uPuddleDepthScale: uniform(1.0),     // Water depth absorption & shoreline height fill multiplier
    uRainIntensity: uniform(0.14),       // Falling rain rate
    uWind: uniform(0.18),                // Wind strength
    uLightningFlash: uniform(0.0),       // Distant thunderstorm flash pulse

    // Road-specific look-dev uniforms (Section 21)
    uReflectionIntensity: uniform(1.0),  // Planar + grazing reflection strength multiplier
    uRippleStrength: uniform(0.32),      // GPU compute wave-equation ripple normal scale
    uRippleRate: uniform(0.35),          // Rain impact drop frequency into ripple PDE
    uSurfaceRoughnessBias: uniform(0.0), // Fine roughness trim [-0.2 .. +0.2]
    uColorVariation: uniform(1.0),       // Macro charcoal/brown/grey asphalt color variation
    uRunoffSpeed: uniform(0.55),         // Slope-driven gutter & crack water runoff animation speed

    // Developer Road Debug controls (Section 23 — 0 = Final Photorealistic PBR!)
    // 0: Final PBR, 1: Base Color, 2: Normals, 3: Roughness, 4: Height, 5: Wetness,
    // 6: Puddle Mask, 7: Water Depth, 8: Reflection Contrib, 9: Cracks, 10: Drainage Flow, 11: Ripples
    uDebugMode: uniform(0),
    uEnableMacro: uniform(1.0),
    uEnableMicro: uniform(1.0),
    uEnableCracks: uniform(1.0),
    uEnablePatches: uniform(1.0),
    uEnableMarkings: uniform(1.0),
    uEnablePuddles: uniform(1.0),
    uEnableReflections: uniform(1.0),
    uEnableRipples: uniform(1.0)
  };

  return {
    uniforms,
    updateFromWeather(rain, wetness, wind, rippleScale = 1.0) {
      // Runoff accelerates naturally during active rainfall and lingers smoothly after rain
      uniforms.uRunoffSpeed.value = 0.25 + wetness * 0.45 + rain * 0.95;
      uniforms.uRippleRate.value = Math.min(1.0, (0.10 + rain * 0.90) * rippleScale);
      uniforms.uRippleStrength.value = Math.min(1.4, (0.16 + rain * 0.84) * Math.max(0.22, wetness) * rippleScale);
      uniforms.uWind.value = wind;
    }
  };
}
