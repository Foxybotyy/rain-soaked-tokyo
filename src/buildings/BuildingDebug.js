import * as THREE from 'three/webgpu';

const BLDG_DEBUG_MODES = [
  { id: 0, label: '0 · Final Photorealistic PBR' },
  { id: 1, label: '1 · Base Color (Albedo)' },
  { id: 2, label: '2 · Surface Normals' },
  { id: 3, label: '3 · Roughness' },
  { id: 4, label: '4 · Metalness' },
  { id: 5, label: '5 · Ambient Occlusion' },
  { id: 6, label: '6 · Weathering Mask' },
  { id: 7, label: '7 · Building Wetness Mask' },
  { id: 8, label: '8 · Texel Density Grid' }
];

/**
 * BuildingDebug — Developer-Only Hidden Building Inspection Mode (Section 39).
 * Completely hidden from normal users by default.
 * Toggle via `Ctrl + Shift + B` or launch with `?buildingDebug=1`.
 */
export class BuildingDebug {
  constructor({ app, buildingManager, lighting, atmosphere }) {
    this.app = app;
    this.manager = buildingManager;
    this.u = buildingManager.uniforms;
    this.lighting = lighting;
    this.atmosphere = atmosphere;

    this.visible = false;
    this.daylightActive = false;
    this.wireframeActive = false;
    this.collisionGroup = null;
    this._savedNight = null;

    this._buildPanel();
    this._bindShortcut();

    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('buildingDebug') === '1') {
      this.setVisible(true);
    }
  }

  _buildPanel() {
    const el = document.createElement('div');
    el.id = 'building-debug-panel';
    el.style.cssText = `
      position: fixed; top: 16px; left: 16px; z-index: 92; width: 296px; max-height: calc(100vh - 32px);
      overflow-y: auto; background: rgba(10, 12, 17, 0.90); border: 1px solid rgba(141, 185, 230, 0.45);
      border-radius: 10px; backdrop-filter: blur(14px); color: #edf0f5; padding: 12px 14px;
      font-size: 11.5px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      display: none; box-shadow: 0 14px 40px rgba(0,0,0,0.65);
    `;

    const modeOpts = BLDG_DEBUG_MODES.map((m) => `<option value="${m.id}">${m.label}</option>`).join('');

    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;border-bottom:1px solid rgba(255,255,255,0.12);padding-bottom:8px;">
        <span style="color:#8db9e6;font-weight:700;letter-spacing:0.08em;">BUILDING DEV INSPECTOR</span>
        <button id="bd-close" style="background:none;border:none;color:#aaa;cursor:pointer;font-size:16px;">×</button>
      </div>

      <div style="margin-bottom:10px;">
        <div style="color:#9aa3b2;margin-bottom:4px;">MATERIAL VISUALIZER</div>
        <select id="bd-mode" style="width:100%;background:#181c24;color:#eef2f7;border:1px solid rgba(255,255,255,0.18);border-radius:5px;padding:5px 6px;font-family:inherit;font-size:11px;">
          ${modeOpts}
        </select>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;">
        <button id="bd-daylight" style="padding:6px;background:#1d2330;color:#d6e4f8;border:1px solid rgba(255,255,255,0.16);border-radius:5px;cursor:pointer;font-size:10.5px;">Neutral Daylight</button>
        <button id="bd-wire" style="padding:6px;background:#1d2330;color:#d6e4f8;border:1px solid rgba(255,255,255,0.16);border-radius:5px;cursor:pointer;font-size:10.5px;">Wireframe: OFF</button>
        <button id="bd-colliders" style="padding:6px;background:#1d2330;color:#d6e4f8;border:1px solid rgba(255,255,255,0.16);border-radius:5px;cursor:pointer;font-size:10.5px;">Colliders: OFF</button>
        <button id="bd-up-cam" style="padding:6px;background:#242018;color:#f4d4a6;border:1px solid rgba(232,167,92,0.4);border-radius:5px;cursor:pointer;font-size:10.5px;">Upper Facade Cam</button>
      </div>

      <div style="color:#9aa3b2;margin:8px 0 5px;">BUILDING SHADER PARAMETERS</div>
      ${this._slider('bd-u-wet', 'Building Wetness', 0, 1, 0.02, 0.76)}
      ${this._slider('bd-u-weath', 'Weathering', 0, 2, 0.05, 1.0)}
      ${this._slider('bd-u-moist', 'Concrete Moisture', 0, 1.5, 0.05, 0.82)}
      ${this._slider('bd-u-cond', 'Window Condensation', 0, 1.2, 0.05, 0.68)}
      ${this._slider('bd-u-drop', 'Window Droplets', 0, 1.2, 0.05, 0.75)}
      ${this._slider('bd-u-det', 'Surface Detail', 0.2, 2.0, 0.05, 1.0)}
      ${this._slider('bd-u-mrough', 'Metal Rough Bias', -0.25, 0.25, 0.02, 0.0)}
    `;

    document.body.appendChild(el);
    this.panel = el;

    el.querySelector('#bd-close').addEventListener('click', () => this.setVisible(false));
    el.querySelector('#bd-mode').addEventListener('change', (e) => {
      this.u.uBldgDebugMode.value = parseInt(e.target.value, 10);
    });
    el.querySelector('#bd-daylight').addEventListener('click', () => this.toggleDaylight());
    el.querySelector('#bd-wire').addEventListener('click', (e) => {
      this.wireframeActive = !this.wireframeActive;
      this.manager.setWireframe(this.wireframeActive);
      e.target.textContent = `Wireframe: ${this.wireframeActive ? 'ON' : 'OFF'}`;
    });
    el.querySelector('#bd-colliders').addEventListener('click', (e) => {
      const shown = this.toggleColliders();
      e.target.textContent = `Colliders: ${shown ? 'ON' : 'OFF'}`;
    });
    el.querySelector('#bd-up-cam').addEventListener('click', () => {
      this.app.ui.setCameraMode('walk');
      this.app.camera.position.set(1.45, 2.25, -4.2);
      this.app.camera.lookAt(-3.35, 5.2, -9.8);
      this.app.fpControls.syncAnglesFromCamera(true);
    });

    const binds = [
      ['bd-u-wet', 'uBuildingWetness', true],
      ['bd-u-weath', 'uWeatheringIntensity', false],
      ['bd-u-moist', 'uConcreteMoisture', false],
      ['bd-u-cond', 'uWindowCondensation', false],
      ['bd-u-drop', 'uDropletDensity', false],
      ['bd-u-det', 'uSurfaceDetail', false],
      ['bd-u-mrough', 'uMetalRoughnessBias', false]
    ];
    for (const [id, key, manualWet] of binds) {
      const inp = el.querySelector(`#${id}`);
      const val = el.querySelector(`#${id}-v`);
      inp.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        if (manualWet) this.manager.wetnessSystem.manualOverride = true;
        this.u[key].value = v;
        val.textContent = v.toFixed(2);
      });
    }
  }

  _slider(id, label, min, max, step, val) {
    return `
      <div style="margin-bottom:7px;">
        <div style="display:flex;justify-content:space-between;margin-bottom:2px;">
          <span>${label}</span><span id="${id}-v" style="color:#9aa3b2;">${val.toFixed(2)}</span>
        </div>
        <input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${val}" style="width:100%;" />
      </div>
    `;
  }

  _bindShortcut() {
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyB') {
        e.preventDefault();
        this.setVisible(!this.visible);
      }
    });
  }

  toggleColliders() {
    if (!this.collisionGroup) {
      this.collisionGroup = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: 0x38d9ff, wireframe: true, transparent: true, opacity: 0.55 });
      for (const b of this.manager.collisionBoxes) {
        const w = b.maxX - b.minX;
        const d = b.maxZ - b.minZ;
        const h = b.height || 9.0;
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set((b.minX + b.maxX) * 0.5, h * 0.5, (b.minZ + b.maxZ) * 0.5);
        this.collisionGroup.add(m);
      }
      this.app.worldScene.scene.add(this.collisionGroup);
      return true;
    }
    this.collisionGroup.visible = !this.collisionGroup.visible;
    return this.collisionGroup.visible;
  }

  toggleDaylight() {
    this.daylightActive = !this.daylightActive;
    const btn = this.panel.querySelector('#bd-daylight');
    if (this.daylightActive) {
      this._savedNight = {
        hemiInt: this.lighting.hemiLight.intensity,
        hemiCol: this.lighting.hemiLight.color.getHex(),
        dirInt: this.lighting.skyDirLight.intensity,
        dirCol: this.lighting.skyDirLight.color.getHex(),
        envInt: this.app.worldScene.scene.environmentIntensity,
        bgCol: this.app.worldScene.scene.background.getHex()
      };
      this.lighting.hemiLight.color.setHex(0xdce6f2);
      this.lighting.hemiLight.intensity = 2.6;
      this.lighting.skyDirLight.color.setHex(0xf8f9fc);
      this.lighting.skyDirLight.intensity = 2.4;
      this.app.worldScene.scene.environmentIntensity = 1.05;
      this.app.worldScene.scene.background.setHex(0x8c98a8);
      this.atmosphere.setDaylightMode(true);
      btn.style.background = '#3d526e';
      btn.textContent = 'Daylight: ON';
    } else if (this._savedNight) {
      const s = this._savedNight;
      this.lighting.hemiLight.color.setHex(s.hemiCol);
      this.lighting.hemiLight.intensity = s.hemiInt;
      this.lighting.skyDirLight.color.setHex(s.dirCol);
      this.lighting.skyDirLight.intensity = s.dirInt;
      this.app.worldScene.scene.environmentIntensity = s.envInt;
      this.app.worldScene.scene.background.setHex(s.bgCol);
      this.atmosphere.setDaylightMode(false);
      btn.style.background = '#1d2330';
      btn.textContent = 'Neutral Daylight';
    }
  }

  setVisible(show) {
    const next = Boolean(show);
    if (next) {
      if (this.app.roadDebug?.visible) this.app.roadDebug.setVisible(false);
      if (this.app.rainDebug?.visible) this.app.rainDebug.setVisible(false);
      this.app.fpControls?.releasePointerLock();
    } else {
      if (this.daylightActive) this.toggleDaylight();
      this.u.uBldgDebugMode.value = 0;
      const sel = this.panel.querySelector('#bd-mode');
      if (sel) sel.value = '0';
      if (this.wireframeActive) {
        this.wireframeActive = false;
        this.manager.setWireframe(false);
        const wBtn = this.panel.querySelector('#bd-wire');
        if (wBtn) wBtn.textContent = 'Wireframe: OFF';
      }
      if (this.collisionGroup && this.collisionGroup.visible) {
        this.collisionGroup.visible = false;
        const cBtn = this.panel.querySelector('#bd-colliders');
        if (cBtn) cBtn.textContent = 'Colliders: OFF';
      }
      this.manager.wetnessSystem.manualOverride = false;
    }
    this.visible = next;
    this.panel.style.display = next ? 'block' : 'none';
  }
}
