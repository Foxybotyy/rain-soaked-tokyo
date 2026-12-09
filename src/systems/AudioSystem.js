import { samplePuddlePresenceCPU } from '../road/RoadDamageSystem.js';

/**
 * Spatial Environmental Web Audio System (100% self-contained procedural + HRTF spatialized):
 * - Continuous rainfall that muffles smoothly when standing under a sheltered awning!
 * - Spatialized awning metal rain patter, drainage grate water trickle, vending machine hum,
 *   utility pole transformer buzz, muffled warm restaurant chatter, A/C fan drone,
 *   distant wet-road traffic swishes, surface-aware wet footsteps, and delayed thunder!
 */
export class AudioSystem {
  constructor(worldScene) {
    this.world = worldScene;
    this.ctx = null;
    this.masterGain = null;
    this.enabled = true;
    this.volume = 0.70;
    this.initialized = false;

    this._rainFilter = null;
    this._rainGain = null;
    this._awningRainGain = null;
    this._cityGain = null;
    this._spatialGains = [];
    this._trafficTimer = 6.5;
    this._shelterMix = 0.0;
    this._noiseBuffer = null;
    this._pinkBuffer = null;
  }

  /**
   * Must be triggered on first user interaction (click/keydown/pointer) due to browser autoplay rules.
   */
  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended' && this.enabled) {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.enabled ? this.volume : 0;
    this.masterGain.connect(this.ctx.destination);

    this._createNoiseBuffers();
    this._setupAmbientRain();
    this._setupSpatialAnchors();

    this.initialized = true;
    if (this.ctx.state === 'suspended' && this.enabled) {
      this.ctx.resume().catch(() => {});
    }
  }

  _createNoiseBuffers() {
    const sr = this.ctx.sampleRate;
    const len = sr * 4;

    // White noise buffer
    this._noiseBuffer = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = this._noiseBuffer.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }

    // Pink / warm brown-tinted noise buffer (natural rain & city bed)
    this._pinkBuffer = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = this._pinkBuffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.06;
        b6 = w * 0.115926;
      }
    }
  }

  _makeLoopSource(buffer) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.start(0, Math.random() * 3.5);
    return src;
  }

  _setupAmbientRain() {
    // 1. Main open-street rainfall bed (muffles dynamically under awnings!)
    const rainSrc = this._makeLoopSource(this._pinkBuffer);
    this._rainFilter = this.ctx.createBiquadFilter();
    this._rainFilter.type = 'lowpass';
    this._rainFilter.frequency.value = 4200;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 180;
    this._rainGain = this.ctx.createGain();
    this._rainGain.gain.value = 0.22;
    rainSrc.connect(hp).connect(this._rainFilter).connect(this._rainGain).connect(this.masterGain);

    // 2. Soft distant Tokyo nocturnal city rumble (low-passed 140Hz warm hum)
    const citySrc = this._makeLoopSource(this._pinkBuffer);
    const cityLP = this.ctx.createBiquadFilter();
    cityLP.type = 'lowpass';
    cityLP.frequency.value = 155;
    this._cityGain = this.ctx.createGain();
    this._cityGain.gain.value = 0.24;
    citySrc.connect(cityLP).connect(this._cityGain).connect(this.masterGain);
  }

  _makePanner(pos, refDist = 1.8, maxDist = 26) {
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = refDist;
    panner.maxDistance = maxDist;
    panner.rolloffFactor = 1.45;
    panner.positionX.value = pos.x;
    panner.positionY.value = pos.y;
    panner.positionZ.value = pos.z;
    panner.connect(this.masterGain);
    return panner;
  }

  _setupSpatialAnchors() {
    for (const anchor of this.world.audioAnchors) {
      if (anchor.type === 'vending') {
        // Subtle 50Hz / 100Hz Japanese East-Tokyo power-grid compressor hum!
        const panner = this._makePanner(anchor.position, 1.1, 12);
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        osc1.type = 'sine';
        osc2.type = 'triangle';
        osc1.frequency.value = 50;
        osc2.frequency.value = 100.3;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 210;
        const g = this.ctx.createGain();
        g.gain.value = 0.045;
        osc1.connect(lp);
        osc2.connect(lp);
        lp.connect(g).connect(panner);
        osc1.start();
        osc2.start();
      } else if (anchor.type === 'transformer') {
        // Soft high-pole electrical transformer buzz
        const panner = this._makePanner(anchor.position, 2.5, 18);
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = 100;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 200;
        bp.Q.value = 4.0;
        const g = this.ctx.createGain();
        g.gain.value = 0.018;
        osc.connect(bp).connect(g).connect(panner);
        osc.start();
      } else if (anchor.type === 'drain') {
        // Bubbling water trickling down into cast-iron gutter drainage grate
        const panner = this._makePanner(anchor.position, 0.9, 10);
        const src = this._makeLoopSource(this._noiseBuffer);
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1350;
        bp.Q.value = 2.8;
        const g = this.ctx.createGain();
        g.gain.value = 0.032;
        src.connect(bp).connect(g).connect(panner);
        this._spatialGains.push({ kind: 'drain', gain: g, base: 0.042 });
      } else if (anchor.type === 'awning') {
        // Metallic patter of raindrops hitting corrugated shopfront awnings
        const panner = this._makePanner(anchor.position, 1.4, 14);
        const src = this._makeLoopSource(this._noiseBuffer);
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2200;
        bp.Q.value = 1.6;
        const g = this.ctx.createGain();
        g.gain.value = 0.035;
        src.connect(bp).connect(g).connect(panner);
        this._spatialGains.push({ kind: 'awning', gain: g, base: 0.085 });
      } else if (anchor.type === 'restaurant') {
        // Muffled warm interior restaurant ambience (low-passed cozy murmur & kitchen warmth)
        const panner = this._makePanner(anchor.position, 1.5, 16);
        const src = this._makeLoopSource(this._pinkBuffer);
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 390;
        bp.Q.value = 1.2;
        // Subtle slow modulation mimicking quiet conversation cadence
        const lfo = this.ctx.createOscillator();
        lfo.frequency.value = 0.35 + Math.random() * 0.25;
        const lfoGain = this.ctx.createGain();
        lfoGain.gain.value = 110;
        lfo.connect(lfoGain).connect(bp.frequency);
        lfo.start();
        const g = this.ctx.createGain();
        g.gain.value = 0.095;
        src.connect(bp).connect(g).connect(panner);
      } else if (anchor.type === 'vent') {
        // Outdoor A/C condenser & kitchen exhaust fan hum in side alley
        const panner = this._makePanner(anchor.position, 1.6, 18);
        const src = this._makeLoopSource(this._pinkBuffer);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 240;
        const g = this.ctx.createGain();
        g.gain.value = 0.11;
        src.connect(lp).connect(g).connect(panner);
      }
    }
  }

  /**
   * Triggers a realistic wet footstep matching the actual road surface underneath the user!
   * Standing water puddle -> softer liquid splash; damp asphalt -> crisp damp grit step.
   */
  playFootstep(x, z, wetness = 0.82) {
    if (!this.initialized || !this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const puddle = samplePuddlePresenceCPU(x, z, wetness);

    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    // Puddles splash higher/crisper with broader tail; damp asphalt thuds deeper
    filter.frequency.setValueAtTime(puddle > 0.35 ? 1650 + Math.random() * 450 : 720 + Math.random() * 220, now);
    filter.Q.value = puddle > 0.35 ? 1.1 : 1.9;

    const env = this.ctx.createGain();
    const peak = puddle > 0.35 ? 0.11 : 0.065;
    const dur = puddle > 0.35 ? 0.16 : 0.095;
    env.gain.setValueAtTime(0.001, now);
    env.gain.exponentialRampToValueAtTime(peak, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    src.connect(filter).connect(env).connect(this.masterGain);
    src.start(now, Math.random() * 2.5, dur + 0.02);
  }

  /**
   * Triggers a deep rolling spatial thunderstorm rumble after a lightning bolt!
   */
  playThunder(intensity = 0.85) {
    if (!this.initialized || !this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = 4.2 + Math.random() * 2.0;

    const src = this.ctx.createBufferSource();
    src.buffer = this._pinkBuffer;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, now);
    lp.frequency.exponentialRampToValueAtTime(52, now + dur);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.55 * intensity, now + 0.28);
    env.gain.exponentialRampToValueAtTime(0.22 * intensity, now + 1.3);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(lp).connect(env).connect(this.masterGain);
    src.start(now, Math.random() * 1.5, dur);
  }

  _playDistantTrafficPass() {
    if (!this.initialized || !this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = 3.8;
    const src = this.ctx.createBufferSource();
    src.buffer = this._pinkBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(320, now);
    bp.frequency.linearRampToValueAtTime(580, now + dur * 0.45);
    bp.frequency.linearRampToValueAtTime(260, now + dur);
    bp.Q.value = 1.4;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.045, now + dur * 0.45);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    src.connect(bp).connect(env).connect(this.masterGain);
    src.start(now, Math.random() * 1.5, dur);
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? this.volume : 0, this.ctx.currentTime, 0.08);
    }
    if (enabled && this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx && this.enabled) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.06);
    }
  }

  update(dt, camera, weatherState) {
    if (!this.initialized || !this.ctx) return;

    const now = this.ctx.currentTime;
    const listener = this.ctx.listener;

    // Sync Web Audio HRTF Listener to camera world position & orientation
    if (listener.positionX) {
      listener.positionX.setValueAtTime(camera.position.x, now);
      listener.positionY.setValueAtTime(camera.position.y, now);
      listener.positionZ.setValueAtTime(camera.position.z, now);
      const fwd = camera.getWorldDirection(this._tmpFwd || (this._tmpFwd = new (camera.position.constructor)()));
      listener.forwardX.setValueAtTime(fwd.x, now);
      listener.forwardY.setValueAtTime(fwd.y, now);
      listener.forwardZ.setValueAtTime(fwd.z, now);
      listener.upX.setValueAtTime(camera.up.x, now);
      listener.upY.setValueAtTime(camera.up.y, now);
      listener.upZ.setValueAtTime(camera.up.z, now);
    }

    // Shelter-aware rainfall muffling (standing under an awning shifts rain cutoff smoothly!)
    const sheltered = this.world.isPointSheltered(camera.position.x, camera.position.z) ? 1.0 : 0.0;
    this._shelterMix += (sheltered - this._shelterMix) * Math.min(1, dt * 4.5);

    const openCutoff = 2600 + weatherState.rain * 3600;
    const shelterCutoff = 950 + weatherState.rain * 550;
    const targetCutoff = openCutoff + (shelterCutoff - openCutoff) * this._shelterMix;
    this._rainFilter.frequency.setTargetAtTime(targetCutoff, now, 0.12);

    // Overall rain loudness scales naturally from quiet post-rain dripping up to heavy downpour
    const rainVol = (0.07 + weatherState.rain * 0.42) * (1.0 - this._shelterMix * 0.28);
    this._rainGain.gain.setTargetAtTime(rainVol, now, 0.15);

    for (const item of this._spatialGains) {
      const mult = item.kind === 'drain'
        ? (0.28 + weatherState.wetness * 0.72 + weatherState.rain * 0.5)
        : (0.18 + weatherState.rain * 0.95);
      item.gain.gain.setTargetAtTime(item.base * mult, now, 0.18);
    }

    // Occasional distant wet-road car passing on the far cross-street
    this._trafficTimer -= dt;
    if (this._trafficTimer <= 0) {
      this._trafficTimer = 11.0 + Math.random() * 14.0;
      this._playDistantTrafficPass();
    }
  }
}
