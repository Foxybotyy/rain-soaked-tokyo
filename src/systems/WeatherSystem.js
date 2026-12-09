/**
 * WeatherSystem — Physically Grounded 7-Preset Weather State Machine & Storm Lightning Engine (Sections 25 & 26).
 *
 * Presets:
 *  - afterRain      (0.0 mm/hr — wet street, calm reflections, lingering eave drips, gradual drying)
 *  - drizzle        (0.5 mm/hr — sparse tiny 0.4–1.0mm droplets, light ripples)
 *  - lightRain      (2.0 mm/hr — default cinematic Tokyo evening rain, crisp streetlight glints)
 *  - moderateRain   (5.5 mm/hr — steady rainfall, continuous ripples & awning runoff)
 *  - heavyRain      (18.0 mm/hr — dense rain, overlapping puddle ripples, vivid micro-splashes, humid haze)
 *  - torrentialRain (42.0 mm/hr — intense sheets, strong wind gusts, continuous gutter streams)
 *  - thunderstorm   (32.0 mm/hr — heavy rain + dynamic gusts + multi-pulse distant lightning & 343 m/s thunder!)
 */
export const WEATHER_PRESETS = {
  afterRain: {
    label: 'After Rain',
    mmPerHour: 0.0,
    rain: 0.0,
    density: 0.0,
    dropSizeScale: 0.72,
    wetness: 0.84,
    puddleLevel: 0.56,
    fog: 0.32,
    wind: 0.14,
    lightning: false
  },
  drizzle: {
    label: 'Drizzle',
    mmPerHour: 0.5,
    rain: 0.18,
    density: 0.22,
    dropSizeScale: 0.64,
    wetness: 0.86,
    puddleLevel: 0.60,
    fog: 0.38,
    wind: 0.18,
    lightning: false
  },
  lightRain: {
    label: 'Light Rain',
    mmPerHour: 2.0,
    rain: 0.38,
    density: 0.44,
    dropSizeScale: 0.88,
    wetness: 0.89,
    puddleLevel: 0.66,
    fog: 0.44,
    wind: 0.26,
    lightning: false
  },
  moderateRain: {
    label: 'Moderate',
    mmPerHour: 5.5,
    rain: 0.60,
    density: 0.68,
    dropSizeScale: 1.02,
    wetness: 0.93,
    puddleLevel: 0.75,
    fog: 0.55,
    wind: 0.40,
    lightning: false
  },
  heavyRain: {
    label: 'Heavy Rain',
    mmPerHour: 18.0,
    rain: 0.84,
    density: 0.88,
    dropSizeScale: 1.18,
    wetness: 0.97,
    puddleLevel: 0.85,
    fog: 0.68,
    wind: 0.60,
    lightning: false
  },
  torrentialRain: {
    label: 'Torrential',
    mmPerHour: 42.0,
    rain: 0.98,
    density: 1.0,
    dropSizeScale: 1.32,
    wetness: 1.0,
    puddleLevel: 0.94,
    fog: 0.80,
    wind: 0.78,
    lightning: false
  },
  thunderstorm: {
    label: 'Thunderstorm',
    mmPerHour: 32.0,
    rain: 0.94,
    density: 0.96,
    dropSizeScale: 1.26,
    wetness: 1.0,
    puddleLevel: 0.94,
    fog: 0.82,
    wind: 0.88,
    lightning: true
  }
};

const SPEED_OF_SOUND_MPS = 343.0;

export class WeatherSystem {
  constructor(wetnessUniforms, { onThunder = null } = {}) {
    this.uniforms = wetnessUniforms;
    this.onThunder = onThunder;

    // Boot directly into crisp, realistic Tokyo Light Rain (~2.0 mm/hr)
    this.presetKey = 'lightRain';
    const init = WEATHER_PRESETS[this.presetKey];

    this.current = {
      rain: init.rain,
      density: init.density,
      dropSizeScale: init.dropSizeScale,
      wetness: init.wetness,
      puddleLevel: init.puddleLevel,
      fog: init.fog,
      wind: init.wind,
      mmPerHour: init.mmPerHour
    };
    this.target = { ...this.current };

    this.lightningEnabled = init.lightning;
    this.lightningFlashesAllowed = true; // Accessibility comfort toggle (Section 26)
    this.lightningFrequency = 1.0;       // [0.2 .. 2.5]

    // Multi-pulse natural lightning state machine
    this._nextBoltTimer = 4.2;
    this._boltTime = -1.0;
    this._boltPulses = [];
    this._pendingThunders = [];
  }

  setPreset(key) {
    const p = WEATHER_PRESETS[key];
    if (!p) return;
    this.presetKey = key;
    this.target.rain = p.rain;
    this.target.density = p.density;
    this.target.dropSizeScale = p.dropSizeScale;
    this.target.wetness = p.wetness;
    this.target.puddleLevel = p.puddleLevel;
    this.target.fog = p.fog;
    this.target.wind = p.wind;
    this.target.mmPerHour = p.mmPerHour;
    this.lightningEnabled = p.lightning;
    if (p.lightning) {
      this._nextBoltTimer = 2.2;
    }
  }

  setManualParam(name, val) {
    const v = Math.max(0, Math.min(1, val));
    if (name === 'rain') {
      this.target.rain = v;
      this.current.rain = v;
      this.target.density = v;
      this.current.density = v;
      this.target.dropSizeScale = 0.62 + v * 0.68;
      this.current.dropSizeScale = this.target.dropSizeScale;
      this.target.mmPerHour = Math.pow(v, 2.2) * 42.0;
      this.current.mmPerHour = this.target.mmPerHour;
    } else if (name === 'wetness') {
      this.target.wetness = v;
      this.current.wetness = v;
    } else if (name === 'puddleLevel') {
      this.target.puddleLevel = v;
      this.current.puddleLevel = v;
    } else if (name === 'fog') {
      this.target.fog = v;
      this.current.fog = v;
    } else if (name === 'wind') {
      this.target.wind = v;
      this.current.wind = v;
    }
  }

  setLightningFlashesAllowed(allowed) {
    this.lightningFlashesAllowed = Boolean(allowed);
    if (!this.lightningFlashesAllowed) {
      this._boltTime = -1.0;
      this.uniforms.uLightningFlash.value = 0;
    }
  }

  setLightningFrequency(freq) {
    this.lightningFrequency = Math.max(0.1, Math.min(3.0, freq));
  }

  triggerLightningNow() {
    this._triggerBolt();
  }

  _triggerBolt() {
    // Physical strike distance: 420m to 1,950m away!
    const distanceMeters = 420.0 + Math.random() * 1530.0;
    const delaySec = distanceMeters / SPEED_OF_SOUND_MPS; // 1.22s .. 5.68s exact physical sound delay!
    const closeness = Math.max(0.28, 1.0 - (distanceMeters - 420.0) / 2100.0);

    // Irregular 2-to-3 brief discharge pulses (40..90ms each — realistic atmospheric flicker, NEVER a solid white screen!)
    const pulseCount = Math.random() < 0.55 ? 2 : 3;
    this._boltPulses = [];
    let tCursor = 0.0;
    for (let i = 0; i < pulseCount; i++) {
      const peak = (i === 0 ? 0.85 : 0.45 + Math.random() * 0.55) * (0.55 + closeness * 0.45);
      const dur = 0.045 + Math.random() * 0.055;
      this._boltPulses.push({ start: tCursor, dur, peak });
      tCursor += dur + 0.05 + Math.random() * 0.085;
    }
    this._boltTime = 0.0;

    // Schedule physically delayed spatial thunder rumble!
    this._pendingThunders.push({
      timer: delaySec,
      intensity: Math.min(1.0, 0.42 + closeness * 0.58),
      distanceMeters
    });
  }

  update(dt, lightingSystem) {
    // Smooth gradual meteorological transitions (~2.6s natural ramp — never snaps abruptly!)
    const k = 1.0 - Math.exp(-dt * 1.15);
    this.current.rain += (this.target.rain - this.current.rain) * k;
    this.current.density += (this.target.density - this.current.density) * k;
    this.current.dropSizeScale += (this.target.dropSizeScale - this.current.dropSizeScale) * k;
    this.current.wetness += (this.target.wetness - this.current.wetness) * k;
    this.current.puddleLevel += (this.target.puddleLevel - this.current.puddleLevel) * k;
    this.current.fog += (this.target.fog - this.current.fog) * k;
    this.current.wind += (this.target.wind - this.current.wind) * k;
    this.current.mmPerHour += (this.target.mmPerHour - this.current.mmPerHour) * k;

    this.uniforms.uRainIntensity.value = this.current.rain;
    this.uniforms.uWind.value = this.current.wind;

    // Distant thunderstorm bolt scheduler
    if (this.lightningEnabled) {
      this._nextBoltTimer -= dt * this.lightningFrequency;
      if (this._nextBoltTimer <= 0) {
        this._triggerBolt();
        this._nextBoltTimer = 7.5 + Math.random() * 12.5;
      }
    }

    // Evaluate multi-pulse lightning discharge illumination
    let flashVal = 0.0;
    if (this._boltTime >= 0.0) {
      this._boltTime += dt;
      let anyLeft = false;
      for (let i = 0; i < this._boltPulses.length; i++) {
        const p = this._boltPulses[i];
        const end = p.start + p.dur;
        if (this._boltTime <= end) anyLeft = true;
        if (this._boltTime >= p.start && this._boltTime <= end) {
          const u = (this._boltTime - p.start) / p.dur;
          // Fast crisp rise + rapid exponential decay
          const env = u < 0.22 ? u / 0.22 : Math.pow(1.0 - (u - 0.22) / 0.78, 2.2);
          flashVal = Math.max(flashVal, env * p.peak);
        }
      }
      if (!anyLeft) {
        this._boltTime = -1.0;
      }
    }

    const appliedFlash = this.lightningFlashesAllowed ? flashVal : 0.0;
    this.uniforms.uLightningFlash.value = appliedFlash;
    if (lightingSystem) {
      lightingSystem.setLightningIntensity(appliedFlash);
    }

    // Trigger speed-of-sound delayed thunder rumbles
    for (let i = this._pendingThunders.length - 1; i >= 0; i--) {
      this._pendingThunders[i].timer -= dt;
      if (this._pendingThunders[i].timer <= 0) {
        const th = this._pendingThunders.splice(i, 1)[0];
        if (this.onThunder) this.onThunder(th.intensity, th.distanceMeters);
      }
    }

    return this.current;
  }
}
