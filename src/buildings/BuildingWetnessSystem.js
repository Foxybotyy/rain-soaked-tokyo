import { uniform } from 'three/tsl';

/**
 * BuildingWetnessSystem — Centralized Building Weathering, Wetness & Look-Dev Uniforms (Section 36).
 * Includes realistic progressive drying inertia: when rainfall stops, exposed concrete, plaster,
 * wood, and metal walls remain visibly damp and dry gradually rather than switching instantaneously!
 */
export function createBuildingWetnessSystem(sharedWetnessUniforms) {
  const u = {
    uBuildingWetness: uniform(0.76),       // Progressive rain-soaked facade wetness [0..1]
    uWeatheringIntensity: uniform(1.0),    // Rain streaks, ground splashback, moss, rust runoff
    uConcreteMoisture: uniform(0.82),      // Capillary ground-level moisture climb
    uMetalRoughnessBias: uniform(0.0),     // Fine metal roughness calibration
    uWindowCondensation: uniform(0.68),    // Warm restaurant interior glass fogging
    uDropletDensity: uniform(0.75),        // Exterior window raindrop bead & rivulet density
    uInteriorLightScale: uniform(1.0),     // Interior room & storefront illumination multiplier
    uSignageBrightness: uniform(1.0),      // Signage emissive scaling
    uFabricMotion: uniform(1.0),           // Noren cloth sway multiplier
    uSurfaceDetail: uniform(1.0),          // Micro-normal & pore strength

    // Developer-only Building Debug Inspector mode (0 = Final Photorealistic PBR):
    // 0: Final PBR, 1: Base Color, 2: Normals, 3: Roughness, 4: Metalness,
    // 5: AO, 6: Weathering Mask, 7: Wetness Mask, 8: Texel Density Grid
    uBldgDebugMode: uniform(0),
    uSharedRain: sharedWetnessUniforms.uRainIntensity,
    uSharedWind: sharedWetnessUniforms.uWind
  };

  let smoothWallWet = 0.76;

  return {
    uniforms: u,
    manualOverride: false,

    update(dt, weatherState) {
      if (!this.manualOverride) {
        // Exposed walls soak faster during rain and dry progressively slower after rain stops!
        const targetWet = Math.min(1.0, weatherState.wetness * 0.72 + weatherState.rain * 0.42);
        const rate = targetWet > smoothWallWet ? 0.65 : 0.18; // Slow realistic post-rain evaporation!
        smoothWallWet += (targetWet - smoothWallWet) * (1.0 - Math.exp(-dt * rate));
        u.uBuildingWetness.value = smoothWallWet;
      }
      u.uDropletDensity.value = Math.min(1.0, 0.28 + weatherState.wetness * 0.32 + weatherState.rain * 0.75);
    }
  };
}
