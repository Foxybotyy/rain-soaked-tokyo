import * as THREE from 'three/webgpu';

const RAIN_DEBUG_MODES = [
  { id: 0, label: '0 · Final Optical Cinema Rain' },
  { id: 1, label: '1 · Velocity Vector RGB' },
  { id: 2, label: '2 · Droplet Diameter (0.3–5mm)' },
  { id: 3, label: '3 · Local Lighting Influence' },
  { id: 4, label: '4 · Roof / Shelter Occlusion' }
];

/**
 * RainDebug — Developer-Only Hidden Rainfall Simulation Inspector (Section 33).
 * Completely hidden from the public interface by default.
 * Toggle via `Ctrl + Shift + R` or launch with `?rainDebug=1`.
 * Closing cleanly restores optical mode, 1.0x speed, daylight off, and all toggles.
 */
export class RainDebug {
  constructor({ app, rainManager, weather, lighting, atmosphere, post }) {
    this.app = app;
    this.rain = rainManager;
    this.weather = weather;
    this.lighting = lighting;
    this.atmosphere = atmosphere;
    this.post = post;

    this.visible = false;
    this.daylightActive = false;
    this._savedNightState = null;
    this._telemetryTimer = 0;

    this._buildPanel();
    this._bindShortcut();

    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('rainDebug') === '1') {
      this.setVisible(true);
    }
  }

  _buildPanel() {
    const el = document.createElement('div');
    el.id = 'rain-debug-panel';
    el.style.cssText = `
      position: fixed; top: 16px; left: 16px; z-index: 92; width: 306px; max-height: calc(100vh - 32px);
      overflow-y: auto; background: rgba(10, 13, 18, 0.90); border: 1px solid rgba(141, 185, 230, 0.48);
      border-radius: 10px; backdrop-filter: blur(14px); color: #edf2f8; padding: 12px 14px;
      font-size: 11.5px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      display: none; box-shadow: 0 14px 40px rgba(0,0,0,0.68);
    `;

    const modeOpts = RAIN_DEBUG_MODES.map((m) => `<option value="${m.id}">${m.label}</option>`).join('');

    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;border-bottom:1px solid rgba(255,255,255,0.12);padding-bottom:8px;">
        <span style="color:#8db9e6;font-weight:700;letter-spacing:0.08em;">RAIN DEV INSPECTOR</span>
        <button id="rn-close" style="background:none;border:none;color:#aaa;cursor:pointer;font-size:16px;">×</button>
      </div>

      <div style="margin-bottom:10px;">
        <div style="color:#9aa3b2;margin-bottom:4px;">VISUALIZATION MODE</div>
        <select id="rn-mode" style="width:100%;background:#181c24;color:#eef2f7;border:1px solid rgba(255,255,255,0.18);border-radius:5px;padding:5px 6px;font-family:inherit;font-size:11px;">
          ${modeOpts}
        </select>
      </div>

      <div style="margin-bottom:10px;">
        <div style="color:#9aa3b2;margin-bottom:4px;">SLOW-MOTION SIMULATION</div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
          <button class="rn-spd" data-spd="1" style="padding:5px;background:#26374a;color:#e6f1ff;border:1px solid #8db9e6;border-radius:4px;cursor:pointer;font-size:10.5px;">1.0x</button>
          <button class="rn-spd" data-spd="0.25" style="padding:5px;background:#1a202c;color:#c8d4e5;border:1px solid rgba(255,255,255,0.16);border-radius:4px;cursor:pointer;font-size:10.5px;">0.25x</button>
          <button class="rn-spd" data-spd="0.1" style="padding:5px;background:#1a202c;color:#c8d4e5;border:1px solid rgba(255,255,255,0.16);border-radius:4px;cursor:pointer;font-size:10.5px;">0.10x</button>
          <button class="rn-spd" data-spd="0" style="padding:5px;background:#1a202c;color:#c8d4e5;border:1px solid rgba(255,255,255,0.16);border-radius:4px;cursor:pointer;font-size:10.5px;">Pause</button>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;">
        <button id="rn-daylight" style="padding:6px;background:#1d2330;color:#d6e4f8;border:1px solid rgba(255,255,255,0.16);border-radius:5px;cursor:pointer;font-size:10.5px;">Daylight Inspect</button>
        <button id="rn-bolt" style="padding:6px;background:#252338;color:#d6dcff;border:1px solid rgba(155,175,255,0.4);border-radius:5px;cursor:pointer;font-size:10.5px;">Trigger Lightning</button>
        <button id="rn-cam-lamp" style="padding:6px;background:#1d2330;color:#d6e4f8;border:1px solid rgba(255,255,255,0.16);border-radius:5px;cursor:pointer;font-size:10.5px;">Look Up: Lamp</button>
        <button id="rn-cam-awning" style="padding:6px;background:#2a2218;color:#f4d4a6;border:1px solid rgba(232,167,92,0.4);border-radius:5px;cursor:pointer;font-size:10.5px;">Under Awning</button>
      </div>

      <div style="color:#9aa3b2;margin:8px 0 5px;">SYSTEM TOGGLES</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 8px;margin-bottom:10px;">
        <label><input type="checkbox" id="rn-t-rain" checked> Falling Rain</label>
        <label><input type="checkbox" id="rn-t-col" checked> Roof Occlusion</label>
        <label><input type="checkbox" id="rn-t-splash" checked> Ground Splashes</label>
        <label><input type="checkbox" id="rn-t-drips" checked> Eave/Cable Drips</label>
        <label><input type="checkbox" id="rn-t-ripples" checked> Puddle Ripples</label>
        <label><input type="checkbox" id="rn-t-vol" checked> Lamp Scattering</label>
      </div>

      <div id="rn-telemetry" style="background:rgba(0,0,0,0.35);border:1px solid rgba(255,255,255,0.08);border-radius:6px;padding:8px;line-height:1.55;color:#b8c7dc;font-size:10.5px;">
        Initializing telemetry…
      </div>
      <div style="margin-top:6px;color:#7a8596;font-size:10px;">Shortcut: Ctrl + Shift + R</div>
    `;

    document.body.appendChild(el);
    this.el = el;

    el.querySelector('#rn-close').addEventListener('click', () => this.setVisible(false));
    el.querySelector('#rn-mode').addEventListener('change', (e) => {
      this.rain.setDebugMode(parseInt(e.target.value, 10));
    });

    el.querySelectorAll('.rn-spd').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._setSpeedUI(parseFloat(btn.dataset.spd));
      });
    });

    el.querySelector('#rn-daylight').addEventListener('click', () => this.toggleDaylight());
    el.querySelector('#rn-bolt').addEventListener('click', () => this.weather.triggerLightningNow());

    el.querySelector('#rn-cam-lamp').addEventListener('click', () => {
      this.app.ui.setCameraMode('walk');
      this.app.camera.position.set(0.35, 1.55, -7.2);
      this.app.camera.lookAt(-1.85, 5.9, -11.4);
      if (this.app.fpControls) this.app.fpControls.syncAnglesFromCamera(true);
    });
    el.querySelector('#rn-cam-awning').addEventListener('click', () => {
      this.app.ui.setCameraMode('walk');
      this.app.camera.position.set(-2.72, 1.66, -4.35);
      this.app.camera.lookAt(0.6, 1.75, -10.5);
      if (this.app.fpControls) this.app.fpControls.syncAnglesFromCamera(true);
    });

    el.querySelector('#rn-t-rain').addEventListener('change', (e) => this.rain.setRainEnabled(e.target.checked));
    el.querySelector('#rn-t-col').addEventListener('change', (e) => this.rain.setCollisionEnabled(e.target.checked));
    el.querySelector('#rn-t-splash').addEventListener('change', (e) => this.rain.splashes.setEnabled(e.target.checked));
    el.querySelector('#rn-t-drips').addEventListener('change', (e) => this.rain.drips.setEnabled(e.target.checked));
    el.querySelector('#rn-t-ripples').addEventListener('change', (e) => {
      if (this.rain.rippleCompute) this.rain.rippleCompute.enabled = e.target.checked;
      this.rain.wetnessUniforms.uEnableRipples.value = e.target.checked ? 1.0 : 0.0;
    });
    el.querySelector('#rn-t-vol').addEventListener('change', (e) => {
      if (this.atmosphere) this.atmosphere.setVolumetricsEnabled(e.target.checked);
    });
  }

  _setSpeedUI(spd) {
    this.rain.setTimeScale(spd);
    this.el.querySelectorAll('.rn-spd').forEach((b) => {
      const match = Math.abs(parseFloat(b.dataset.spd) - spd) < 0.01;
      b.style.background = match ? '#26374a' : '#1a202c';
      b.style.borderColor = match ? '#8db9e6' : 'rgba(255,255,255,0.16)';
    });
  }

  _bindShortcut() {
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyR') {
        e.preventDefault();
        this.setVisible(!this.visible);
      }
    });
  }

  setVisible(show) {
    const next = Boolean(show);
    if (next) {
      // Close sibling dev panels first so they never stack or corrupt saved night lighting!
      if (this.app.roadDebug?.visible) this.app.roadDebug.setVisible(false);
      if (this.app.buildingDebug?.visible) this.app.buildingDebug.setVisible(false);
      this.app.fpControls?.releasePointerLock();
    } else {
      // Cleanly restore all inspection overrides on close!
      if (this.daylightActive) this.toggleDaylight();
      this.rain.setDebugMode(0);
      const modeSel = this.el.querySelector('#rn-mode');
      if (modeSel) modeSel.value = '0';
      this._setSpeedUI(1.0);
    }
    this.visible = next;
    if (this.el) this.el.style.display = this.visible ? 'block' : 'none';
  }

  toggleDaylight() {
    const scene = this.app.worldScene.scene;
    const btn = this.el.querySelector('#rn-daylight');
    if (!this.daylightActive) {
      this._savedNightState = {
        envIntensity: scene.environmentIntensity,
        bg: scene.background.clone(),
        hemiInt: this.lighting.hemiLight ? this.lighting.hemiLight.intensity : 0.25,
        hemiCol: this.lighting.hemiLight ? this.lighting.hemiLight.color.getHex() : 0x223046,
        dirInt: this.lighting.skyDirLight ? this.lighting.skyDirLight.intensity : 0.20,
        dirCol: this.lighting.skyDirLight ? this.lighting.skyDirLight.color.getHex() : 0x4e6688
      };
      scene.environmentIntensity = 0.95;
      scene.background = new THREE.Color(0x8c98a8);
      if (this.lighting.hemiLight) {
        this.lighting.hemiLight.color.setHex(0xdce6f2);
        this.lighting.hemiLight.intensity = 2.4;
      }
      if (this.lighting.skyDirLight) {
        this.lighting.skyDirLight.color.setHex(0xf4f7fc);
        this.lighting.skyDirLight.intensity = 2.1;
      }
      this.atmosphere.setDaylightMode(true);
      this.daylightActive = true;
      btn.textContent = 'Daylight: ON';
      btn.style.background = '#385270';
    } else {
      if (this._savedNightState) {
        const s = this._savedNightState;
        scene.environmentIntensity = s.envIntensity;
        scene.background.copy(s.bg);
        if (this.lighting.hemiLight) {
          this.lighting.hemiLight.color.setHex(s.hemiCol);
          this.lighting.hemiLight.intensity = s.hemiInt;
        }
        if (this.lighting.skyDirLight) {
          this.lighting.skyDirLight.color.setHex(s.dirCol);
          this.lighting.skyDirLight.intensity = s.dirInt;
        }
      }
      this.atmosphere.setDaylightMode(false);
      this.daylightActive = false;
      btn.textContent = 'Daylight Inspect';
      btn.style.background = '#1d2330';
    }
  }

  update(dt) {
    if (!this.visible) return;
    this._telemetryTimer += dt;
    if (this._telemetryTimer < 0.25) return;
    this._telemetryTimer = 0;

    const tel = this.rain.getTelemetry(this.app.camera);
    const w = this.weather.current;
    const box = this.el.querySelector('#rn-telemetry');
    if (!box) return;
    box.innerHTML =
      `GPU Droplets: <b>${tel.activeParticles.toLocaleString()}</b> (${tel.computeMs.toFixed(2)} ms)<br>` +
      `Rate: <b>${w.mmPerHour.toFixed(1)} mm/h</b> · Wind: <b>${tel.windSpeedMps.toFixed(1)} m/s</b> (gust ${Math.round(tel.gustStrength * 100)}%)<br>` +
      `Shelter: <b>${tel.sheltered ? `SHELTERED (roof ${tel.roofHeight.toFixed(1)}m)` : 'OPEN SKY'}</b> · Exp: ${(tel.exposure * 100).toFixed(0)}%<br>` +
      `Wetness: Asp ${(tel.asphaltWetness * 100).toFixed(0)}% · Pud ${(tel.puddleLevel * 100).toFixed(0)}% · Wall ${(tel.concreteWetness * 100).toFixed(0)}%`;
  }
}
