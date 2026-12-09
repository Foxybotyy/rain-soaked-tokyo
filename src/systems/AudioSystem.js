import { samplePuddlePresenceCPU } from '../road/RoadDamageSystem.js';

/**
 * Spatial Environmental Web Audio System — Multi-Layered Physical Rain & Urban Soundscape (Sections 27 & 28).
 *
 * Combines independent procedural Web Audio layers (NEVER a single flat rain loop!):
 *  1. General atmospheric open-air rainfall wash (muffles naturally beneath shelters)
 *  2. Granular rainfall hitting wet asphalt (mid-frequency surface texture)
 *  3. High-frequency liquid puddle tickle (scales with rain * puddle accumulation!)
 *  4. Overhead canopy/awning roof impact drum (prominent ONLY when standing sheltered beneath an awning!)
 *  5. Spatialized HRTF anchors: corrugated metal awnings, drainage grate water flow, vending hum,
 *     pole transformer buzz, muffled restaurant chatter, A/C condenser fans & distant wet-road traffic
 *  6. Speed-of-sound distance-filtered rolling thunder
 *  7. Surface-aware wet footsteps distinguishing dry sheltered pavement, damp asphalt & puddles!
 */
export class AudioSystem {
  constructor(worldScene) {
    this.world = worldScene;
    this.ctx = null;
    this.masterGain = null;
    this.enabled = true;
    this.volume = 0.70;
    this.rainVolumeScale = 1.0;
    this.initialized = false;

    this._airFilter = null;
    this._airGain = null;
    this._asphaltFilter = null;
    this._asphaltGain = null;
    this._puddleFilter = null;
    this._puddleGain = null;
    this._overheadCanopyGain = null;
    this._cityGain = null;
    this._spatialGains = [];
    this._trafficTimer = 6.5;
    this._shelterMix = 0.0;
    this._noiseBuffer = null;
    this._pinkBuffer = null;
    this._dripTimer = 1.2;
  }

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
    this._setupLayeredRain();
    this._setupSpatialAnchors();

    this.initialized = true;
    if (this.ctx.state === 'suspended' && this.enabled) {
      this.ctx.resume().catch(() => {});
    }
  }

  _createNoiseBuffers() {
    const sr = this.ctx.sampleRate;
    const len = sr * 5; // 5-second non-repetitive buffers

    this._noiseBuffer = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = this._noiseBuffer.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }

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

  _makeLoopSource(buffer, rate = 1.0) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.playbackRate.value = rate;
    src.start(0, Math.random() * 4.2);
    return src;
  }

  _setupLayeredRain() {
    // Layer 1: General open-air atmospheric rainfall wash (muffles gently when stepping under awnings!)
    const airSrc = this._makeLoopSource(this._pinkBuffer, 1.0);
    const airHP = this.ctx.createBiquadFilter();
    airHP.type = 'highpass';
    airHP.frequency.value = 220;
    this._airFilter = this.ctx.createBiquadFilter();
    this._airFilter.type = 'lowpass';
    this._airFilter.frequency.value = 3800;
    this._airGain = this.ctx.createGain();
    this._airGain.gain.value = 0.16;
    airSrc.connect(airHP).connect(this._airFilter).connect(this._airGain).connect(this.masterGain);

    // Layer 2: Rain striking granular wet asphalt road (mid-band crisp shushing texture)
    const aspSrc = this._makeLoopSource(this._noiseBuffer, 0.96);
    this._asphaltFilter = this.ctx.createBiquadFilter();
    this._asphaltFilter.type = 'bandpass';
    this._asphaltFilter.frequency.value = 1350;
    this._asphaltFilter.Q.value = 0.85;
    this._asphaltGain = this.ctx.createGain();
    this._asphaltGain.gain.value = 0.032;
    aspSrc.connect(this._asphaltFilter).connect(this._asphaltGain).connect(this.masterGain);

    // Layer 3: Rain hitting standing puddles (fine high-frequency liquid sparkle, scaled by puddle coverage!)
    const pudSrc = this._makeLoopSource(this._noiseBuffer, 1.08);
    this._puddleFilter = this.ctx.createBiquadFilter();
    this._puddleFilter.type = 'bandpass';
    this._puddleFilter.frequency.value = 4200;
    this._puddleFilter.Q.value = 1.35;
    this._puddleGain = this.ctx.createGain();
    this._puddleGain.gain.value = 0.018;
    pudSrc.connect(this._puddleFilter).connect(this._puddleGain).connect(this.masterGain);

    // Layer 4: Overhead shelter/awning roof rain drum (fades IN organically whenever user walks beneath a canopy!)
    const roofSrc = this._makeLoopSource(this._pinkBuffer, 1.14);
    const roofBP = this.ctx.createBiquadFilter();
    roofBP.type = 'bandpass';
    roofBP.frequency.value = 920;
    roofBP.Q.value = 1.5;
    this._overheadCanopyGain = this.ctx.createGain();
    this._overheadCanopyGain.gain.value = 0.0;
    roofSrc.connect(roofBP).connect(this._overheadCanopyGain).connect(this.masterGain);

    // Layer 5: Soft distant Tokyo nocturnal city rumble (low-passed 145Hz warm ambience)
    const citySrc = this._makeLoopSource(this._pinkBuffer, 0.88);
    const cityLP = this.ctx.createBiquadFilter();
    cityLP.type = 'lowpass';
    cityLP.frequency.value = 148;
    this._cityGain = this.ctx.createGain();
    this._cityGain.gain.value = 0.22;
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
        g.gain.value = 0.042;
        osc1.connect(lp);
        osc2.connect(lp);
        lp.connect(g).connect(panner);
        osc1.start();
        osc2.start();
      } else if (anchor.type === 'transformer') {
        const panner = this._makePanner(anchor.position, 2.5, 18);
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = 100;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 200;
        bp.Q.value = 4.0;
        const g = this.ctx.createGain();
        g.gain.value = 0.016;
        osc.connect(bp).connect(g).connect(panner);
        osc.start();
      } else if (anchor.type === 'drain') {
        const panner = this._makePanner(anchor.position, 0.9, 10);
        const src = this._makeLoopSource(this._noiseBuffer, 0.92 + Math.random() * 0.16);
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1280 + Math.random() * 240;
        bp.Q.value = 2.6;
        const g = this.ctx.createGain();
        g.gain.value = 0.032;
        src.connect(bp).connect(g).connect(panner);
        this._spatialGains.push({ kind: 'drain', gain: g, base: 0.046 });
      } else if (anchor.type === 'awning') {
        const panner = this._makePanner(anchor.position, 1.4, 14);
        const src = this._makeLoopSource(this._noiseBuffer, 0.94 + Math.random() * 0.14);
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2050 + Math.random() * 420;
        bp.Q.value = 1.65;
        const g = this.ctx.createGain();
        g.gain.value = 0.035;
        src.connect(bp).connect(g).connect(panner);
        this._spatialGains.push({ kind: 'awning', gain: g, base: 0.095 });
      } else if (anchor.type === 'restaurant') {
        const panner = this._makePanner(anchor.position, 1.5, 16);
        const src = this._makeLoopSource(this._pinkBuffer, 1.0);
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 390;
        bp.Q.value = 1.2;
        const lfo = this.ctx.createOscillator();
        lfo.frequency.value = 0.35 + Math.random() * 0.25;
        const lfoGain = this.ctx.createGain();
        lfoGain.gain.value = 110;
        lfo.connect(lfoGain).connect(bp.frequency);
        lfo.start();
        const g = this.ctx.createGain();
        g.gain.value = 0.090;
        src.connect(bp).connect(g).connect(panner);
      } else if (anchor.type === 'vent') {
        const panner = this._makePanner(anchor.position, 1.6, 18);
        const src = this._makeLoopSource(this._pinkBuffer, 1.0);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 240;
        const g = this.ctx.createGain();
        g.gain.value = 0.105;
        src.connect(lp).connect(g).connect(panner);
      }
    }
  }

  /**
   * Subtle individual roof/awning water-drop plink audible during calm After Rain / Drizzle!
   */
  _playEaveDripPlink(wetness) {
    if (!this.initialized || !this.enabled || !this.ctx || wetness < 0.25) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const f0 = 1100 + Math.random() * 950;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.48, now + 0.038);

    const g = this.ctx.createGain();
    const peak = 0.014 * wetness * this.rainVolumeScale;
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0004, now + 0.048);

    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /**
   * Triggers a surface-aware wet footstep & returns sampled puddle presence [0..1]
   * so visual footstep puddle droplets & GPU ripples sync cleanly!
   */
  playFootstep(x, z, wetness = 0.85, walkSpeed = 1.45) {
    const puddle = samplePuddlePresenceCPU(x, z, wetness);
    if (!this.initialized || !this.enabled || !this.ctx) return puddle;

    const now = this.ctx.currentTime;
    const sheltered = this.world.isPointSheltered(x, z);
    const speedFactor = Math.max(0.65, Math.min(1.45, walkSpeed / 1.45));

    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';

    let freq, qVal, peak, dur;
    if (!sheltered && puddle > 0.34 && wetness > 0.32) {
      // Standing water puddle: crisp liquid splash + subtle trailing slosh!
      freq = 1580 + Math.random() * 520;
      qVal = 0.95;
      peak = (0.095 + puddle * 0.045) * speedFactor;
      dur = 0.14 + puddle * 0.07;
    } else if (!sheltered && wetness > 0.25) {
      // Damp/wet asphalt: subtle wet grit step
      freq = 740 + Math.random() * 240;
      qVal = 1.85;
      peak = 0.062 * speedFactor;
      dur = 0.095;
    } else {
      // Sheltered dry concrete sidewalk: muted dry sole tap
      freq = 480 + Math.random() * 140;
      qVal = 2.4;
      peak = 0.048 * speedFactor;
      dur = 0.075;
    }

    filter.frequency.setValueAtTime(freq, now);
    filter.Q.value = qVal;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.exponentialRampToValueAtTime(peak, now + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    src.connect(filter).connect(env).connect(this.masterGain);
    src.start(now, Math.random() * 3.0, dur + 0.025);
    return puddle;
  }

  /**
   * Distance-calibrated deep rolling thunder triggered after speed-of-sound delay (Section 26)!
   */
  playThunder(intensity = 0.85, distanceMeters = 900) {
    if (!this.initialized || !this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const distNorm = Math.max(0.0, Math.min(1.0, (distanceMeters - 400) / 1500));
    const dur = 4.2 + distNorm * 2.8 + Math.random() * 1.4;

    const src = this.ctx.createBufferSource();
    src.buffer = this._pinkBuffer;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    // Closer strikes retain crisp mid crack (340Hz); distant bolts roll deep & muffled (140Hz)!
    const startCut = 340 - distNorm * 195;
    lp.frequency.setValueAtTime(startCut, now);
    lp.frequency.exponentialRampToValueAtTime(46, now + dur);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.56 * intensity * this.rainVolumeScale, now + 0.16 + distNorm * 0.35);
    env.gain.exponentialRampToValueAtTime(0.24 * intensity * this.rainVolumeScale, now + 1.35);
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
    bp.frequency.linearRampToValueAtTime(590, now + dur * 0.45);
    bp.frequency.linearRampToValueAtTime(260, now + dur);
    bp.Q.value = 1.4;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.042, now + dur * 0.45);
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

  setRainVolume(val) {
    this.rainVolumeScale = Math.max(0, Math.min(1.5, val));
  }

  update(dt, camera, weatherState) {
    if (!this.initialized || !this.ctx) return;

    const now = this.ctx.currentTime;
    const listener = this.ctx.listener;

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

    // Shelter-aware acoustic crossfading: stepping beneath an awning muffles direct sky rain
    // while bringing overhead metal canopy rain drum subtly into focus!
    const sheltered = this.world.isPointSheltered(camera.position.x, camera.position.z) ? 1.0 : 0.0;
    this._shelterMix += (sheltered - this._shelterMix) * Math.min(1, dt * 4.5);

    const r = weatherState.rain;
    const w = weatherState.wetness;
    const p = weatherState.puddleLevel || 0.6;
    const rv = this.rainVolumeScale;

    // 1. Open-air rainfall wash
    const openCut = 2100 + r * 3900;
    const shelterCut = 820 + r * 620;
    this._airFilter.frequency.setTargetAtTime(openCut + (shelterCut - openCut) * this._shelterMix, now, 0.14);
    const airGain = (0.015 + Math.pow(r, 0.85) * 0.40) * (1.0 - this._shelterMix * 0.36) * rv;
    this._airGain.gain.setTargetAtTime(airGain, now, 0.16);

    // 2. Asphalt road patter
    const aspGain = (r * 0.065 * (0.4 + w * 0.6)) * (1.0 - this._shelterMix * 0.45) * rv;
    this._asphaltGain.gain.setTargetAtTime(aspGain, now, 0.16);

    // 3. Standing puddle high-frequency water tickle
    const pudGain = (r * p * 0.048) * (1.0 - this._shelterMix * 0.48) * rv;
    this._puddleGain.gain.setTargetAtTime(pudGain, now, 0.16);

    // 4. Overhead canopy roof rain impact when standing underneath a storefront awning!
    const canopyGain = this._shelterMix * (0.018 + r * 0.24) * rv;
    this._overheadCanopyGain.gain.setTargetAtTime(canopyGain, now, 0.14);

    // 5. Spatial HRTF anchors (drains trickle even during After Rain; awnings peak during active rain!)
    for (const item of this._spatialGains) {
      const mult = item.kind === 'drain'
        ? (0.24 + w * 0.65 + r * 0.72) * rv
        : (0.06 + r * 1.15) * rv;
      item.gain.gain.setTargetAtTime(item.base * mult, now, 0.18);
    }

    // 6. Quiet occasional eave-drip plinks audible during calm After Rain / Drizzle
    if (r < 0.32 && w > 0.35) {
      this._dripTimer -= dt;
      if (this._dripTimer <= 0) {
        this._dripTimer = 0.65 + Math.random() * 1.9;
        this._playEaveDripPlink(w);
      }
    }

    // 7. Distant wet-road car passing on the far cross-street
    this._trafficTimer -= dt;
    if (this._trafficTimer <= 0) {
      this._trafficTimer = 11.0 + Math.random() * 14.0;
      this._playDistantTrafficPass();
    }
  }
}
