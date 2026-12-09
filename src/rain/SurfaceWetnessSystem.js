/**
 * SurfaceWetnessSystem — Continuous Material-Specific Accumulation & Evaporation Engine (Sections 14 & 15).
 *
 * Tracks physically distinct wetness, absorption, saturation, and post-rain drying rates for:
 *   - Asphalt (fast rainwater darkening, gradual evaporation)
 *   - Puddle Accumulation (grows organically from road depressions during active rain, drains slowly after!)
 *   - Concrete & Plaster (porous absorption, slow capillary drying)
 *   - Wood (retains dark damp sheen after rainfall stops)
 *   - Metal & Glass (non-porous rapid water film buildup, faster evaporation)
 *   - Fabric & Vegetation (absorbs weight, drips & dries gradually)
 *
 * Synchronizes seamlessly with `wetnessUniforms` (road/street) and `buildingManager.wetnessSystem` (facades/glass),
 * while respecting direct user manual slider overrides immediately when dragged!
 */
export class SurfaceWetnessSystem {
  constructor(wetnessUniforms) {
    this.uniforms = wetnessUniforms;
    this.manualWetnessOverride = false;
    this.manualPuddleOverride = false;

    // Independent material wetness channels [0..1] initialized for authentic Tokyo rain-soaked night
    this.materials = {
      asphalt: 0.86,
      concrete: 0.78,
      plaster: 0.74,
      wood: 0.80,
      metal: 0.84,
      glass: 0.82,
      fabric: 0.72,
      vegetation: 0.85
    };
    this.puddleAccum = 0.64;
  }

  setManualWetness(val) {
    const v = Math.max(0, Math.min(1, val));
    this.manualWetnessOverride = true;
    this.materials.asphalt = v;
    this.materials.concrete = v * 0.92;
    this.materials.plaster = v * 0.88;
    this.materials.wood = v * 0.94;
    this.materials.metal = v * 0.96;
    this.materials.glass = v * 0.95;
    this.materials.fabric = v * 0.86;
    this.materials.vegetation = v * 0.96;
    this.uniforms.uWetness.value = v;
  }

  setManualPuddleLevel(val) {
    const v = Math.max(0, Math.min(1, val));
    this.manualPuddleOverride = true;
    this.puddleAccum = v;
    this.uniforms.uPuddleLevel.value = v;
    this.uniforms.uPuddleDepthScale.value = 0.65 + v * 0.75;
  }

  releaseManualOverrides() {
    this.manualWetnessOverride = false;
    this.manualPuddleOverride = false;
  }

  /**
   * Advances physical accumulation and evaporation each frame.
   */
  update(dt, weatherState, buildingWetnessSystem = null) {
    const rain = weatherState.rain;
    const targetWet = weatherState.wetness;
    const targetPuddle = weatherState.puddleLevel;
    const wind = weatherState.wind;

    // Evaporation increases slightly with wind speed when rain has stopped
    const evapBoost = 1.0 + wind * 0.45;

    if (!this.manualWetnessOverride) {
      const stepMat = (cur, target, soakRate, dryRate) => {
        const rate = target > cur ? soakRate * (0.65 + rain * 1.1) : dryRate * evapBoost;
        return cur + (target - cur) * (1.0 - Math.exp(-dt * rate));
      };

      this.materials.asphalt = stepMat(this.materials.asphalt, targetWet, 0.55, 0.08);
      this.materials.concrete = stepMat(this.materials.concrete, Math.min(1, targetWet * 0.86 + rain * 0.24), 0.34, 0.055);
      this.materials.plaster = stepMat(this.materials.plaster, Math.min(1, targetWet * 0.82 + rain * 0.22), 0.38, 0.06);
      this.materials.wood = stepMat(this.materials.wood, Math.min(1, targetWet * 0.88 + rain * 0.20), 0.30, 0.05);
      this.materials.metal = stepMat(this.materials.metal, Math.min(1, targetWet * 0.84 + rain * 0.32), 0.82, 0.14);
      this.materials.glass = stepMat(this.materials.glass, Math.min(1, targetWet * 0.78 + rain * 0.38), 0.90, 0.16);
      this.materials.fabric = stepMat(this.materials.fabric, Math.min(1, targetWet * 0.76 + rain * 0.28), 0.26, 0.045);
      this.materials.vegetation = stepMat(this.materials.vegetation, Math.min(1, targetWet * 0.86 + rain * 0.28), 0.72, 0.10);

      this.uniforms.uWetness.value = this.materials.asphalt;
    }

    if (!this.manualPuddleOverride) {
      // Puddles accumulate steadily in depressions under rainfall and drain/evaporate slowly afterward!
      const puddleRate = targetPuddle > this.puddleAccum
        ? 0.24 + rain * 0.55
        : 0.065 * evapBoost;
      this.puddleAccum += (targetPuddle - this.puddleAccum) * (1.0 - Math.exp(-dt * puddleRate));
      this.uniforms.uPuddleLevel.value = this.puddleAccum;
      this.uniforms.uPuddleDepthScale.value = 0.68 + this.puddleAccum * 0.64;
    }

    // Push synchronized concrete/glass wetness into BuildingWetnessSystem if not manually overridden in BuildingDebug
    if (buildingWetnessSystem && !buildingWetnessSystem.manualOverride) {
      buildingWetnessSystem.uniforms.uBuildingWetness.value = this.materials.concrete;
      buildingWetnessSystem.uniforms.uDropletDensity.value = Math.min(
        1.0,
        0.18 + this.materials.glass * 0.36 + rain * 0.68
      );
    }
  }
}
