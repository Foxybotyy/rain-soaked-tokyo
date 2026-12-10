import { WEATHER_PRESETS } from '../systems/WeatherSystem.js';

export class UIManager {
  constructor(app) {
    this.app = app;
    this.uiHidden = false;
    this.settingsOpen = false;
    this.mode = 'walk'; // 'walk' | 'cinematic' | 'photo'

    this._cacheDOM();
    this._bindControls();
    this._bindKeyboard();
    this._setupTouchJoystick();
  }

  _cacheDOM() {
    this.el = {
      loading: document.getElementById('loading-overlay'),
      loadingBar: document.getElementById('loading-bar-fill'),
      loadingPct: document.getElementById('loading-pct'),
      loadingStatus: document.getElementById('loading-status'),
      compatBanner: document.getElementById('compat-banner'),
      hint: document.getElementById('controls-hint'),
      hudCorner: document.getElementById('hud-corner'),
      settingsPanel: document.getElementById('settings-panel'),
      photoPanel: document.getElementById('photo-panel'),
      btnAudio: document.getElementById('btn-audio'),
      btnModePill: document.getElementById('btn-mode-pill'),
      btnSettingsToggle: document.getElementById('btn-settings-toggle'),
      btnSettingsClose: document.getElementById('btn-settings-close'),
      weatherButtons: document.querySelectorAll('#weather-presets button'),
      shutterButtons: document.querySelectorAll('#shutter-presets button'),
      modeButtons: document.querySelectorAll('#camera-modes button'),
      qualityButtons: document.querySelectorAll('#quality-presets button'),
      rendererMeta: document.getElementById('renderer-meta'),
      // Sliders
      sRain: document.getElementById('slider-rain'),
      vRain: document.getElementById('val-rain'),
      sRainDensity: document.getElementById('slider-rain-density'),
      vRainDensity: document.getElementById('val-rain-density'),
      sRainVis: document.getElementById('slider-rain-vis'),
      vRainVis: document.getElementById('val-rain-vis'),
      sSplash: document.getElementById('slider-splash'),
      vSplash: document.getElementById('val-splash'),
      sRipples: document.getElementById('slider-ripples'),
      vRipples: document.getElementById('val-ripples'),
      sWet: document.getElementById('slider-wetness'),
      vWet: document.getElementById('val-wetness'),
      sPuddle: document.getElementById('slider-puddle'),
      vPuddle: document.getElementById('val-puddle'),
      sFog: document.getElementById('slider-fog'),
      vFog: document.getElementById('val-fog'),
      sWind: document.getElementById('slider-wind'),
      vWind: document.getElementById('val-wind'),
      sWindDir: document.getElementById('slider-wind-dir'),
      vWindDir: document.getElementById('val-wind-dir'),
      sWindTurb: document.getElementById('slider-wind-turb'),
      vWindTurb: document.getElementById('val-wind-turb'),
      sExp: document.getElementById('slider-exposure'),
      vExp: document.getElementById('val-exposure'),
      sSpeed: document.getElementById('slider-speed'),
      vSpeed: document.getElementById('val-speed'),
      sVol: document.getElementById('slider-volume'),
      vVol: document.getElementById('val-volume'),
      sRainVol: document.getElementById('slider-rain-vol'),
      vRainVol: document.getElementById('val-rain-vol'),
      tLensDrops: document.getElementById('toggle-lens-drops'),
      tLightning: document.getElementById('toggle-lightning'),
      sLightFreq: document.getElementById('slider-lightning-freq'),
      vLightFreq: document.getElementById('val-lightning-freq'),
      tAudio: document.getElementById('toggle-audio'),
      // Actions
      btnFullscreen: document.getElementById('btn-fullscreen'),
      btnScreenshot: document.getElementById('btn-screenshot'),
      btnHideUI: document.getElementById('btn-hide-ui'),
      btnReset: document.getElementById('btn-reset'),
      // Photography mode controls
      pFov: document.getElementById('photo-fov'),
      vpFov: document.getElementById('val-photo-fov'),
      pExp: document.getElementById('photo-exp'),
      vpExp: document.getElementById('val-photo-exp'),
      pHeight: document.getElementById('photo-height'),
      vpHeight: document.getElementById('val-photo-height'),
      pDof: document.getElementById('photo-dof'),
      vpDof: document.getElementById('val-photo-dof'),
      pFocus: document.getElementById('photo-focus'),
      vpFocus: document.getElementById('val-photo-focus'),
      pGrain: document.getElementById('photo-grain'),
      vpGrain: document.getElementById('val-photo-grain'),
      pLens: document.getElementById('photo-lens'),
      vpLens: document.getElementById('val-photo-lens'),
      btnPhotoExit: document.getElementById('btn-photo-exit'),
      btnPhotoCapture: document.getElementById('btn-photo-capture'),
      btnPhotoHide: document.getElementById('btn-photo-hide'),
      // Touch
      touchControls: document.getElementById('touch-controls'),
      joyBase: document.getElementById('touch-joystick-base'),
      joyKnob: document.getElementById('touch-joystick-knob')
    };
  }

  setLoadingProgress(pct) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct * 100)));
    if (this.el.loadingBar) this.el.loadingBar.style.width = `${clamped}%`;
    if (this.el.loadingPct) this.el.loadingPct.textContent = `${clamped}%`;
  }

  finishLoading(backendLabel, isWebGPU) {
    this.setLoadingProgress(1);
    if (this.el.rendererMeta) {
      this.el.rendererMeta.textContent = `${backendLabel} · Three.js r187`;
    }
    if (!isWebGPU && this.el.compatBanner) {
      this.el.compatBanner.textContent = 'WebGPU not detected — running in reduced-quality WebGL2 compatibility mode.';
      this.el.compatBanner.classList.remove('hidden');
    }

    setTimeout(() => {
      this.el.loading.classList.add('fade-out');
      this.el.hudCorner.classList.remove('hidden');
      this.el.hint.classList.remove('hidden');
      if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
        this.el.touchControls.classList.remove('hidden');
      }
      setTimeout(() => this.el.loading.classList.add('hidden'), 950);
      // Gradually fade out first-entry movement instructions
      setTimeout(() => this.el.hint.classList.add('faded'), 8500);
    }, 450);
  }

  _bindControls() {
    this.el.btnSettingsToggle.addEventListener('click', () => this.toggleSettings());
    this.el.btnSettingsClose.addEventListener('click', () => this.toggleSettings(false));

    this.el.btnAudio.addEventListener('click', () => {
      this.app.audio.unlock();
      const next = !this.app.audio.enabled;
      this.app.audio.setEnabled(next);
      this.el.tAudio.checked = next;
      this.el.btnAudio.classList.toggle('muted', !next);
    });

    this.el.btnModePill.addEventListener('click', () => {
      const order = ['walk', 'cinematic', 'photo'];
      const next = order[(order.indexOf(this.mode) + 1) % order.length];
      this.setCameraMode(next);
    });

    // Weather presets (7 smooth meteorological states!)
    this.el.weatherButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.weather;
        if (this.app.rainManager) this.app.rainManager.surfaceWetness.releaseManualOverrides();
        this.app.weather.setPreset(key);
        this.el.weatherButtons.forEach((b) => b.classList.toggle('active', b === btn));
        const p = WEATHER_PRESETS[key];
        if (p) this._syncWeatherSliders(p.rain, p.wetness, p.puddleLevel, p.fog, p.wind);
      });
    });

    // Cinema shutter exposure speed presets (1/250s .. 1/30s)
    this.el.shutterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const denom = parseInt(btn.dataset.shutter, 10);
        this.el.shutterButtons.forEach((b) => b.classList.toggle('active', b === btn));
        if (this.app.rainManager) this.app.rainManager.setShutterSpeed(denom);
      });
    });

    // Camera modes
    this.el.modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => this.setCameraMode(btn.dataset.mode));
    });

    // Graphics quality
    this.el.qualityButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.quality;
        this.el.qualityButtons.forEach((b) => b.classList.toggle('active', b === btn));
        this.app.setQuality(q);
      });
    });

    // Rain optics, wind, atmosphere & surface sliders
    this.el.sRain.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el.vRain.textContent = `${Math.round(v * 100)}%`;
      this.app.weather.setManualParam('rain', v);
    });
    if (this.el.sRainDensity) {
      this.el.sRainDensity.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        this.el.vRainDensity.textContent = `${Math.round(v * 100)}%`;
        if (this.app.rainManager) this.app.rainManager.setDensityScale(v);
      });
    }
    if (this.el.sRainVis) {
      this.el.sRainVis.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        this.el.vRainVis.textContent = `${Math.round(v * 100)}%`;
        if (this.app.rainManager) this.app.rainManager.setVisibility(v);
      });
    }
    if (this.el.sSplash) {
      this.el.sSplash.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        this.el.vSplash.textContent = `${Math.round(v * 100)}%`;
        if (this.app.rainManager) this.app.rainManager.setSplashIntensity(v);
      });
    }
    if (this.el.sRipples) {
      this.el.sRipples.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        this.el.vRipples.textContent = `${Math.round(v * 100)}%`;
        if (this.app.rainManager) this.app.rainManager.setRippleIntensity(v);
      });
    }
    this.el.sWet.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el.vWet.textContent = `${Math.round(v * 100)}%`;
      this.app.weather.setManualParam('wetness', v);
      if (this.app.rainManager) this.app.rainManager.surfaceWetness.setManualWetness(v);
    });
    if (this.el.sPuddle) {
      this.el.sPuddle.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        this.el.vPuddle.textContent = `${Math.round(v * 100)}%`;
        this.app.weather.setManualParam('puddleLevel', v);
        if (this.app.rainManager) this.app.rainManager.surfaceWetness.setManualPuddleLevel(v);
      });
    }
    this.el.sFog.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el.vFog.textContent = `${Math.round(v * 100)}%`;
      this.app.weather.setManualParam('fog', v);
    });
    this.el.sWind.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el.vWind.textContent = `${Math.round(v * 100)}%`;
      this.app.weather.setManualParam('wind', v);
    });
    if (this.el.sWindDir) {
      this.el.sWindDir.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        this.el.vWindDir.textContent = `${Math.round(v)}°`;
        if (this.app.rainManager) this.app.rainManager.windField.setDirectionDeg(v);
      });
    }
    if (this.el.sWindTurb) {
      this.el.sWindTurb.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        this.el.vWindTurb.textContent = `${Math.round(v * 100)}%`;
        if (this.app.rainManager) this.app.rainManager.windField.setTurbulence(v);
      });
    }
    if (this.el.tLensDrops) {
      this.el.tLensDrops.addEventListener('change', (e) => {
        const amt = e.target.checked ? 0.65 : 0.0;
        if (this.app.post) this.app.post.setLensDroplets(amt);
        if (this.el.pLens) {
          this.el.pLens.value = amt;
          this.el.vpLens.textContent = `${Math.round(amt * 100)}%`;
        }
      });
    }
    if (this.el.tLightning) {
      this.el.tLightning.addEventListener('change', (e) => {
        this.app.weather.setLightningFlashesAllowed(e.target.checked);
      });
    }
    if (this.el.sLightFreq) {
      this.el.sLightFreq.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        this.el.vLightFreq.textContent = `${v.toFixed(1)}x`;
        this.app.weather.setLightningFrequency(v);
      });
    }
    this.el.sExp.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el.vExp.textContent = v.toFixed(2);
      this.app.renderer.toneMappingExposure = v;
      this.el.pExp.value = v;
      this.el.vpExp.textContent = v.toFixed(2);
    });
    this.el.sSpeed.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el.vSpeed.textContent = `${v.toFixed(2)} m/s`;
      this.app.fpControls.walkSpeed = v;
    });
    this.el.tAudio.addEventListener('change', (e) => {
      this.app.audio.unlock();
      this.app.audio.setEnabled(e.target.checked);
      this.el.btnAudio.classList.toggle('muted', !e.target.checked);
    });
    this.el.sVol.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el.vVol.textContent = `${Math.round(v * 100)}%`;
      this.app.audio.unlock();
      this.app.audio.setVolume(v);
    });
    if (this.el.sRainVol) {
      this.el.sRainVol.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        this.el.vRainVol.textContent = `${Math.round(v * 100)}%`;
        this.app.audio.unlock();
        this.app.audio.setRainVolume(v);
      });
    }

    // Utility buttons
    this.el.btnFullscreen.addEventListener('click', () => this.toggleFullscreen());
    this.el.btnScreenshot.addEventListener('click', () => this.app.photoMode.captureScreenshot());
    this.el.btnHideUI.addEventListener('click', () => this.toggleHideUI());
    this.el.btnReset.addEventListener('click', () => this.resetDefaults());

    // Photography panel controls
    this.el.pFov.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el.vpFov.textContent = `${Math.round(v)}°`;
      this.app.photoMode.setFOV(v);
    });
    this.el.pExp.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el.vpExp.textContent = v.toFixed(2);
      this.app.photoMode.setExposure(v);
      this.el.sExp.value = v;
      this.el.vExp.textContent = v.toFixed(2);
    });
    this.el.pHeight.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el.vpHeight.textContent = `${v.toFixed(2)} m`;
      this.app.photoMode.setHeight(v);
    });
    this.el.pDof.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el.vpDof.textContent = v.toFixed(2);
      this.app.photoMode.setDOF(v, parseFloat(this.el.pFocus.value));
    });
    this.el.pFocus.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el.vpFocus.textContent = `${v.toFixed(1)} m`;
      this.app.photoMode.setDOF(parseFloat(this.el.pDof.value), v);
    });
    this.el.pGrain.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      this.el.vpGrain.textContent = v.toFixed(3);
      this.app.photoMode.setFilmGrain(v);
    });
    if (this.el.pLens) {
      this.el.pLens.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        this.el.vpLens.textContent = `${Math.round(v * 100)}%`;
        if (this.app.post) this.app.post.setLensDroplets(v);
      });
    }
    this.el.btnPhotoExit.addEventListener('click', () => this.setCameraMode('walk'));
    this.el.btnPhotoCapture.addEventListener('click', () => this.app.photoMode.captureScreenshot());
    this.el.btnPhotoHide.addEventListener('click', () => this.toggleHideUI());
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
      // Ignore browser/dev modifier combos (Ctrl+P, Ctrl+F, Ctrl+Shift+D/B/R, etc.)!
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyH') {
        this.toggleHideUI();
      } else if (e.code === 'KeyP') {
        this.setCameraMode(this.mode === 'photo' ? 'walk' : 'photo');
      } else if (e.code === 'KeyC') {
        this.setCameraMode(this.mode === 'cinematic' ? 'walk' : 'cinematic');
      } else if (e.code === 'KeyF') {
        this.toggleFullscreen();
      } else if (e.code === 'Tab') {
        e.preventDefault();
        this.toggleSettings();
      } else if (e.code === 'Digit1') {
        this.setCameraMode('walk');
        this.app.fpControls.resetToReference();
      } else if (e.code === 'Digit2') {
        // Close-up of Hero Ramen Shop ("暁"), dual vending machines & foreground puddles
        this.setCameraMode('walk');
        this.app.camera.position.set(0.35, 1.48, -1.2);
        this.app.camera.lookAt(-2.9, 1.55, -7.2);
        this.app.fpControls.syncAnglesFromCamera(true);
      } else if (e.code === 'Digit3') {
        // Low-angle wet asphalt & puddle reflection study
        this.setCameraMode('walk');
        this.app.camera.position.set(0.52, 0.52, 1.2);
        this.app.camera.lookAt(-0.85, 1.35, -18.0);
        this.app.fpControls.syncAnglesFromCamera(true);
      } else if (e.code === 'Digit4') {
        // Midground Yakitori Izakaya lanterns & walkable Left Side Alley
        this.setCameraMode('walk');
        this.app.camera.position.set(0.55, 1.66, -12.5);
        this.app.camera.lookAt(-3.6, 1.85, -18.8);
        this.app.fpControls.syncAnglesFromCamera(true);
      } else if (e.code === 'Digit5') {
        // 30cm extreme ground-level macro inspection (pothole, sunken Tokyo manhole, 4K aggregate, puddle edge & open grate!)
        this.setCameraMode('walk');
        this.app.camera.position.set(0.32, 0.32, -0.45);
        this.app.camera.lookAt(-0.18, 0.02, -4.2);
        this.app.fpControls.syncAnglesFromCamera(true);
      } else if (e.code === 'Digit6') {
        // Close-up of open-slotted cast-iron drainage grate, beveled curb, concrete joints & wet leaves!
        this.setCameraMode('walk');
        this.app.camera.position.set(1.55, 0.58, -0.65);
        this.app.camera.lookAt(2.38, -0.02, -2.15);
        this.app.fpControls.syncAnglesFromCamera(true);
      } else if (e.code === 'Digit7') {
        // Upper architectural inspection: recessed 3D windows, balconies, A/C brackets, exhaust ducts & rooftops!
        this.setCameraMode('walk');
        this.app.camera.position.set(1.65, 2.35, -3.5);
        this.app.camera.lookAt(-3.35, 5.4, -12.5);
        this.app.fpControls.syncAnglesFromCamera(true);
      }
    });
  }

  _syncWeatherSliders(rain, wet, puddle, fog, wind) {
    this.el.sRain.value = rain;
    this.el.vRain.textContent = `${Math.round(rain * 100)}%`;
    this.el.sWet.value = wet;
    this.el.vWet.textContent = `${Math.round(wet * 100)}%`;
    if (this.el.sPuddle) {
      this.el.sPuddle.value = puddle;
      this.el.vPuddle.textContent = `${Math.round(puddle * 100)}%`;
    }
    this.el.sFog.value = fog;
    this.el.vFog.textContent = `${Math.round(fog * 100)}%`;
    this.el.sWind.value = wind;
    this.el.vWind.textContent = `${Math.round(wind * 100)}%`;
  }

  toggleSettings(force) {
    this.settingsOpen = force !== undefined ? force : !this.settingsOpen;
    if (this.settingsOpen) {
      this.app.fpControls?.releasePointerLock();
    }
    if (this.settingsOpen && this.mode === 'photo') {
      this.el.photoPanel.classList.add('hidden');
    } else if (!this.settingsOpen && this.mode === 'photo' && !this.uiHidden) {
      this.el.photoPanel.classList.remove('hidden');
    }
    this.el.settingsPanel.classList.toggle('hidden', !this.settingsOpen || this.uiHidden);
    if (!this.settingsOpen && document.activeElement && document.activeElement !== document.body) {
      document.activeElement.blur?.();
    }
  }

  toggleHideUI() {
    this.uiHidden = !this.uiHidden;
    this.el.hudCorner.classList.toggle('hidden', this.uiHidden);
    this.el.settingsPanel.classList.toggle('hidden', this.uiHidden || !this.settingsOpen);
    this.el.photoPanel.classList.toggle('hidden', this.uiHidden || this.mode !== 'photo' || this.settingsOpen);
  }

  toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  setCameraMode(nextMode) {
    if (this.mode === 'photo') {
      this.app.photoMode.exit();
      // Sync restored Settings lens droplet toggle & Photo DOF slider cleanly after leaving Photo mode
      this.el.pDof.value = 0;
      this.el.vpDof.textContent = '0.00';
      const curLens = this.app.post?.uLensDroplets ? this.app.post.uLensDroplets.value : 0;
      if (this.el.tLensDrops) this.el.tLensDrops.checked = curLens > 0.01;
      if (this.el.pLens) {
        this.el.pLens.value = curLens;
        this.el.vpLens.textContent = `${Math.round(curLens * 100)}%`;
      }
    }
    if (this.mode === 'cinematic') this.app.cinematic.stop();

    this.mode = nextMode;
    this.el.modeButtons.forEach((b) => b.classList.toggle('active', b.dataset.mode === nextMode));
    const labels = { walk: 'Walk', cinematic: 'Cinematic', photo: 'Photo' };
    this.el.btnModePill.textContent = labels[nextMode] || 'Walk';

    if (nextMode === 'walk') {
      this.app.fpControls.enabled = true;
      this.app.fpControls.syncAnglesFromCamera(false);
      this.el.photoPanel.classList.add('hidden');
      if (document.activeElement && document.activeElement !== document.body) {
        document.activeElement.blur?.();
      }
    } else if (nextMode === 'cinematic') {
      this.app.fpControls.releasePointerLock();
      this.app.fpControls.enabled = false;
      this.app.cinematic.start();
      this.el.photoPanel.classList.add('hidden');
    } else if (nextMode === 'photo') {
      this.app.fpControls.releasePointerLock();
      this.app.fpControls.enabled = false;
      this.app.photoMode.enter();
      this.settingsOpen = false;
      this.el.settingsPanel.classList.add('hidden');
      this.el.pHeight.value = this.app.camera.position.y.toFixed(2);
      this.el.vpHeight.textContent = `${this.app.camera.position.y.toFixed(2)} m`;
      this.el.pFov.value = Math.round(this.app.camera.fov);
      this.el.vpFov.textContent = `${Math.round(this.app.camera.fov)}°`;
      const curExp = this.app.renderer.toneMappingExposure;
      this.el.pExp.value = curExp;
      this.el.vpExp.textContent = curExp.toFixed(2);
      const curGrain = this.app.post?.uGrain ? this.app.post.uGrain.value : 0.008;
      this.el.pGrain.value = curGrain;
      this.el.vpGrain.textContent = curGrain.toFixed(3);
      const curLens = this.app.post?.uLensDroplets ? this.app.post.uLensDroplets.value : 0;
      if (this.el.pLens) {
        this.el.pLens.value = curLens;
        this.el.vpLens.textContent = `${Math.round(curLens * 100)}%`;
      }
      if (!this.uiHidden) this.el.photoPanel.classList.remove('hidden');
    }
  }

  resetDefaults() {
    // Close any open developer inspection panels cleanly first
    if (this.app.roadDebug?.visible) this.app.roadDebug.setVisible(false);
    if (this.app.buildingDebug?.visible) this.app.buildingDebug.setVisible(false);
    if (this.app.rainDebug?.visible) this.app.rainDebug.setVisible(false);

    const def = WEATHER_PRESETS.lightRain;
    if (this.app.rainManager) {
      this.app.rainManager.surfaceWetness.releaseManualOverrides();
      this.app.rainManager.setShutterSpeed(60);
      this.app.rainManager.setDensityScale(1.0);
      this.app.rainManager.setVisibility(1.0);
      this.app.rainManager.setSplashIntensity(1.0);
      this.app.rainManager.setRippleIntensity(1.0);
      this.app.rainManager.windField.setDirectionDeg(32);
      this.app.rainManager.windField.setTurbulence(0.36);
    }
    this.app.weather.setPreset('lightRain');
    this.app.weather.setLightningFlashesAllowed(true);
    this.app.weather.setLightningFrequency(1.0);
    this.el.weatherButtons.forEach((b) => b.classList.toggle('active', b.dataset.weather === 'lightRain'));
    this.el.shutterButtons.forEach((b) => b.classList.toggle('active', b.dataset.shutter === '60'));
    this._syncWeatherSliders(def.rain, def.wetness, def.puddleLevel, def.fog, def.wind);

    if (this.el.sRainDensity) { this.el.sRainDensity.value = 1.0; this.el.vRainDensity.textContent = '100%'; }
    if (this.el.sRainVis) { this.el.sRainVis.value = 1.0; this.el.vRainVis.textContent = '100%'; }
    if (this.el.sSplash) { this.el.sSplash.value = 1.0; this.el.vSplash.textContent = '100%'; }
    if (this.el.sRipples) { this.el.sRipples.value = 1.0; this.el.vRipples.textContent = '100%'; }
    if (this.el.sWindDir) { this.el.sWindDir.value = 32; this.el.vWindDir.textContent = '32°'; }
    if (this.el.sWindTurb) { this.el.sWindTurb.value = 0.36; this.el.vWindTurb.textContent = '36%'; }
    if (this.el.tLensDrops) this.el.tLensDrops.checked = false;
    if (this.el.pLens) { this.el.pLens.value = 0; this.el.vpLens.textContent = '0%'; }
    if (this.el.tLightning) this.el.tLightning.checked = true;
    if (this.el.sLightFreq) { this.el.sLightFreq.value = 1.0; this.el.vLightFreq.textContent = '1.0x'; }
    if (this.app.post) this.app.post.setLensDroplets(0.0);

    // Reset Graphics Quality back to default High!
    if (this.app.setQuality) {
      this.app.setQuality('high');
      this.el.qualityButtons.forEach((b) => b.classList.toggle('active', b.dataset.quality === 'high'));
    }

    // Reset Audio volumes cleanly
    if (this.app.audio) {
      this.app.audio.setVolume(0.70);
      this.app.audio.setRainVolume(1.0);
    }
    this.el.sVol.value = 0.70;
    this.el.vVol.textContent = '70%';
    if (this.el.sRainVol) { this.el.sRainVol.value = 1.0; this.el.vRainVol.textContent = '100%'; }

    this.app.renderer.toneMappingExposure = 0.98;
    this.el.sExp.value = 0.98;
    this.el.vExp.textContent = '0.98';
    this.el.pExp.value = 0.98;
    this.el.vpExp.textContent = '0.98';

    this.app.fpControls.walkSpeed = 1.45;
    this.el.sSpeed.value = 1.45;
    this.el.vSpeed.textContent = '1.45 m/s';

    this.app.post.setFilmGrain(0.008);
    this.el.pGrain.value = 0.008;
    this.el.vpGrain.textContent = '0.008';
    this.app.post.setDepthOfField(0.0, 10.0);
    this.el.pDof.value = 0;
    this.el.vpDof.textContent = '0.00';

    this.setCameraMode('walk');
    this.app.fpControls.resetToReference();
  }

  _setupTouchJoystick() {
    const base = this.el.joyBase;
    const knob = this.el.joyKnob;
    if (!base || !knob) return;
    let activeId = null;
    const maxR = 32;

    const updateStick = (touch) => {
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = touch.clientX - cx;
      let dy = touch.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) {
        dx = (dx / d) * maxR;
        dy = (dy / d) * maxR;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.app.fpControls.touchMove.x = dx / maxR;
      this.app.fpControls.touchMove.y = -dy / maxR;
    };

    base.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      activeId = t.identifier;
      this.app.audio.unlock();
      updateStick(t);
    }, { passive: true });
    base.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === activeId) updateStick(t);
      }
    }, { passive: true });
    const endStick = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === activeId) {
          activeId = null;
          knob.style.transform = 'translate(0px, 0px)';
          this.app.fpControls.touchMove.x = 0;
          this.app.fpControls.touchMove.y = 0;
        }
      }
    };
    base.addEventListener('touchend', endStick, { passive: true });
    base.addEventListener('touchcancel', endStick, { passive: true });
  }
}
