/**
 * RippleSystem synchronizes the GPU raindrop impact ripple uniforms used by
 * WetAsphalt / PuddleMaterial so puddle reflection distortions and ripple rates
 * stay tightly coupled to WeatherSystem & RainSystem.
 */
export class RippleSystem {
  constructor(wetnessUniforms) {
    this.uniforms = wetnessUniforms;
  }

  update(rainIntensity, wetness, wind) {
    // Even in 'After Rain', occasional lingering roof drips create subtle calm puddle ripples
    const targetRate = Math.min(1.0, 0.16 + rainIntensity * 0.84);
    const targetStrength = Math.min(1.0, (0.14 + rainIntensity * 0.78) * Math.max(0.25, wetness));
    this.uniforms.uRippleRate.value = targetRate;
    this.uniforms.uRippleStrength.value = targetStrength;
    this.uniforms.uWind.value = wind;
  }
}
