/**
 * WeatherSystem manages smooth gradual transitions across the 4 requested weather presets
 * (After Rain, Light Rain, Heavy Rain, Thunderstorm) plus manual slider overrides
 * and physically delayed thunderstorm lightning & thunder triggers.
 */
export const WEATHER_PRESETS = {
  afterRain: {
    label: 'After Rain',
    rain: 0.14,
    wetness: 0.84,
    puddleLevel: 0.58,
    fog: 0.36,
    wind: 0.18,
    lightning: false
  },
  lightRain: {
    label: 'Light Rain',
    rain: 0.48,
    wetness: 0.88,
    puddleLevel: 0.68,
    fog: 0.48,
    wind: 0.32,
    lightning: false
  },
  heavyRain: {
    label: 'Heavy Rain',
    rain: 0.86,
    wetness: 0.96,
    puddleLevel: 0.84,
    fog: 0.68,
    wind: 0.56,
    lightning: false
  },
  thunderstorm: {
    label: 'Thunderstorm',
    rain: 1.0,
    wetness: 1.0,
    puddleLevel: 0.94,
    fog: 0.82,
    wind: 0.85,
    lightning: true
  }
};

export class WeatherSystem {
  constructor(wetnessUniforms, { onThunder = null } = {}) {
    this.uniforms = wetnessUniforms;
    this.onThunder = onThunder;

    this.presetKey = 'afterRain';
    const init = WEATHER_PRESETS.afterRain;

    this.current = {
      rain: init.rain,
      wetness: init.wetness,
      puddleLevel: init.puddleLevel,
      fog: init.fog,
      wind: init.wind
    };
    this.target = { ...this.current };
    this.lightningEnabled = false;

    // Lightning state machine
    this._nextBoltTimer = 5.0;
    this._flashEnvelope = 0.0;
    this._pendingThunders = [];
  }

  setPreset(key) {
    const p = WEATHER_PRESETS[key];
    if (!p) return;
    this.presetKey = key;
    this.target.rain = p.rain;
    this.target.wetness = p.wetness;
    this.target.puddleLevel = p.puddleLevel;
    this.target.fog = p.fog;
    this.target.wind = p.wind;
    this.lightningEnabled = p.lightning;
    if (p.lightning) {
      this._nextBoltTimer = 2.8;
    }
  }

  setManualParam(name, val) {
    const v = Math.max(0, Math.min(1, val));
    if (name === 'rain') {
      this.target.rain = v;
      this.current.rain = v;
    } else if (name === 'wetness') {
      this.target.wetness = v;
      this.current.wetness = v;
      this.target.puddleLevel = Math.min(0.96, v * 0.82);
      this.current.puddleLevel = this.target.puddleLevel;
    } else if (name === 'fog') {
      this.target.fog = v;
      this.current.fog = v;
    } else if (name === 'wind') {
      this.target.wind = v;
      this.current.wind = v;
    }
  }

  update(dt, lightingSystem) {
    // Smooth exponential interpolation (~2.2s natural transition across presets)
    const k = 1.0 - Math.exp(-dt * 1.45);
    this.current.rain += (this.target.rain - this.current.rain) * k;
    this.current.wetness += (this.target.wetness - this.current.wetness) * k;
    this.current.puddleLevel += (this.target.puddleLevel - this.current.puddleLevel) * k;
    this.current.fog += (this.target.fog - this.current.fog) * k;
    this.current.wind += (this.target.wind - this.current.wind) * k;

    // Push uniforms to all TSL shaders
    this.uniforms.uRainIntensity.value = this.current.rain;
    this.uniforms.uWetness.value = this.current.wetness;
    this.uniforms.uPuddleLevel.value = this.current.puddleLevel;
    this.uniforms.uWind.value = this.current.wind;

    // Distant thunderstorm lightning flash + speed-of-sound delayed thunder rumble
    if (this.lightningEnabled) {
      this._nextBoltTimer -= dt;
      if (this._nextBoltTimer <= 0) {
        this._flashEnvelope = 1.0;
        this._nextBoltTimer = 7.0 + Math.random() * 11.0;
        // Sound delay 1.4s - 3.6s (~500m to 1.2km away)
        const delay = 1.4 + Math.random() * 2.2;
        this._pendingThunders.push({ timer: delay, intensity: 0.65 + Math.random() * 0.35 });
      }
    }

    if (this._flashEnvelope > 0.001) {
      this._flashEnvelope = Math.max(0, this._flashEnvelope - dt * 3.8);
      // Realistic double-flicker atmospheric discharge curve
      const flicker = this._flashEnvelope > 0.45
        ? this._flashEnvelope
        : this._flashEnvelope * (0.55 + 0.45 * Math.sin(this._flashEnvelope * 42.0));
      this.uniforms.uLightningFlash.value = flicker;
      if (lightingSystem) lightingSystem.setLightningIntensity(flicker);
    } else {
      this.uniforms.uLightningFlash.value = 0;
      if (lightingSystem) lightingSystem.setLightningIntensity(0);
    }

    // Trigger delayed thunder rumbles
    for (let i = this._pendingThunders.length - 1; i >= 0; i--) {
      this._pendingThunders[i].timer -= dt;
      if (this._pendingThunders[i].timer <= 0) {
        const th = this._pendingThunders.splice(i, 1)[0];
        if (this.onThunder) this.onThunder(th.intensity);
      }
    }

    return this.current;
  }
}
