import * as THREE from 'three/webgpu';

const DEBUG_MODES = [
  { id: 0, label: '0 · Final Photorealistic PBR' },
  { id: 1, label: '1 · Base Color (Albedo)' },
  { id: 2, label: '2 · Surface Normals' },
  { id: 3, label: '3 · Roughness' },
  { id: 4, label: '4 · Height (Macro + 4K Micro)' },
  { id: 5, label: '5 · Wetness Mask' },
  { id: 6, label: '6 · Puddle Mask' },
  { id: 7, label: '7 · Water Depth' },
  { id: 8, label: '8 · Reflection Contribution' },
  { id: 9, label: '9 · Cracks & Repair Patches' },
  { id: 10, label: '10 · Drainage Flow Direction' },
  { id: 11, label: '11 · GPU Compute Ripples' }
];

/**
 * RoadDebug — Developer-Only Hidden Road Reconstruction Inspection Interface (Section 23).
 * Completely hidden from the public UI by default.
 * Toggle via `Ctrl + Shift + D` or launch with `?roadDebug=1`.
 */
export class RoadDebug {
  constructor({ app, wetnessUniforms, roadMeshes, asphaltMaterial, lighting, atmosphere }) {
    this.app = app;
    this.u = wetnessUniforms;
    this.roadMeshes = roadMeshes;
    this.asphaltMaterial = asphaltMaterial;
    this.lighting = lighting;
    this.atmosphere = atmosphere;

    this.visible = false;
    this.daylightActive = false;
    this._savedNightState = null;

    this._buildPanel();
    this._bindShortcut();

    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('roadDebug') === '1') {
      this.setVisible(true);
    }
  }

  _buildPanel() {
    const el = document.createElement('div');
    el.id = 'road-debug-panel';
    el.style.cssText = `
      position: fixed; top: 16px; left: 16px; z-index: 90; width: 292px; max-height: calc(100vh - 32px);
      overflow-y: auto; background: rgba(10, 12, 16, 0.88); border: 1px solid rgba(232, 167, 92, 0.42);
      border-radius: 10px; backdrop-filter: blur(14px); color: #edf0f5; padding: 12px 14px;
      font-size: 11.5px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      display: none; box-shadow: 0 14px 40px rgba(0,0,0,0.65);
    `;

    const modeOpts = DEBUG_MODES.map((m) => `<option value="${m.id}">${m.label}</option>`).join('');

    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;border-bottom:1px solid rgba(255,255,255,0.12);padding-bottom:8px;">
        <span style="color:#e8a75c;font-weight:700;letter-spacing:0.08em;">ROAD DEV INSPECTOR</span>
        <button id="rd-close" style="background:none;border:none;color:#aaa;cursor:pointer;font-size:16px;">×</button>
      </div>

      <div style="margin-bottom:10px;">
        <div style="color:#9aa3b2;margin-bottom:4px;">VISUALIZATION MODE</div>
        <select id="rd-mode" style="width:100%;background:#181c24;color:#eef2f7;border:1px solid rgba(255,255,255,0.18);border-radius:5px;padding:5px 6px;font-family:inherit;font-size:11px;">
          ${modeOpts}
        </select>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;">
        <button id="rd-daylight" style="padding:6px;background:#1d2330;color:#d6e4f8;border:1px solid rgba(255,255,255,0.16);border-radius:5px;cursor:pointer;font-size:10.5px;">Daylight Inspect</button>
        <button id="rd-wireframe" style="padding:6px;background:#1d2330;color:#d6e4f8;border:1px solid rgba(255,255,255,0.16);border-radius:5px;cursor:pointer;font-size:10.5px;">Wireframe: OFF</button>
        <button id="rd-cam-30cm" style="padding:6px;background:#2a2218;color:#f4d4a6;border:1px solid rgba(232,167,92,0.4);border-radius:5px;cursor:pointer;font-size:10.5px;">30cm Macro Cam</button>
        <button id="rd-cam-ref" style="padding:6px;background:#1d2330;color:#d6e4f8;border:1px solid rgba(255,255,255,0.16);border-radius:5px;cursor:pointer;font-size:10.5px;">Reference Cam</button>
      </div>

      <div style="color:#9aa3b2;margin:8px 0 5px;">MATERIAL LAYER TOGGLES</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 8px;margin-bottom:10px;">
        <label><input type="checkbox" id="rd-l-macro" checked> Macro</label>
        <label><input type="checkbox" id="rd-l-micro" checked> 4K Micro</label>
        <label><input type="checkbox" id="rd-l-cracks" checked> Cracks</label>
        <label><input type="checkbox" id="rd-l-patches" checked> Repairs</label>
        <label><input type="checkbox" id="rd-l-marks" checked> Markings</label>
        <label><input type="checkbox" id="rd-l-puddles" checked> Puddles</label>
        <label><input type="checkbox" id="rd-l-refl" checked> Reflections</label>
        <label><input type="checkbox" id="rd-l-ripples" checked> GPU Ripples</label>
      </div>

      <div style="color:#9aa3b2;margin:8px 0 5px;">ROAD UNIFORMS</div>
      ${this._sliderRow('rd-u-pdepth', 'Puddle Depth', 0.2, 2.0, 0.05, 1.0)}
      ${this._sliderRow('rd-u-refl', 'Reflection Gain', 0.0, 2.0, 0.05, 1.0)}
      ${this._sliderRow('rd-u-rip', 'Ripple Strength', 0.0, 1.5, 0.05, 0.32)}
      ${this._sliderRow('rd-u-rough', 'Roughness Bias', -0.2, 0.25, 0.01, 0.0)}
      ${this._sliderRow('rd-u-colvar', 'Color Variation', 0.0, 2.0, 0.05, 1.0)}
      ${this._sliderRow('rd-u-runoff', 'Runoff Speed', 0.0, 2.0, 0.05, 0.55)}
    `;

    document.body.appendChild(el);
    this.panel = el;

    el.querySelector('#rd-close').addEventListener('click', () => this.setVisible(false));
    el.querySelector('#rd-mode').addEventListener('change', (e) => {
      this.u.uDebugMode.value = parseInt(e.target.value, 10);
    });
    el.querySelector('#rd-daylight').addEventListener('click', () => this.toggleDaylight());
    el.querySelector('#rd-wireframe').addEventListener('click', (e) => {
      const next = !this.asphaltMaterial.wireframe;
      this.asphaltMaterial.wireframe = next;
      e.target.textContent = `Wireframe: ${next ? 'ON' : 'OFF'}`;
    });
    el.querySelector('#rd-cam-30cm').addEventListener('click', () => {
      this.app.ui.setCameraMode('walk');
      this.app.camera.position.set(0.32, 0.32, -0.45);
      this.app.camera.lookAt(-0.18, 0.02, -4.2);
      this.app.fpControls.syncAnglesFromCamera(true);
    });
    el.querySelector('#rd-cam-ref').addEventListener('click', () => {
      this.app.ui.setCameraMode('walk');
      this.app.fpControls.resetToReference();
    });

    const binds = [
      ['#rd-l-macro', 'uEnableMacro'],
      ['#rd-l-micro', 'uEnableMicro'],
      ['#rd-l-cracks', 'uEnableCracks'],
      ['#rd-l-patches', 'uEnablePatches'],
      ['#rd-l-marks', 'uEnableMarkings'],
      ['#rd-l-puddles', 'uEnablePuddles'],
      ['#rd-l-refl', 'uEnableReflections'],
      ['#rd-l-ripples', 'uEnableRipples']
    ];
    for (const [sel, key] of binds) {
      el.querySelector(sel).addEventListener('change', (e) => {
        this.u[key].value = e.target.checked ? 1.0 : 0.0;
      });
    }

    const uSliders = [
      ['rd-u-pdepth', 'uPuddleDepthScale'],
      ['rd-u-refl', 'uReflectionIntensity'],
      ['rd-u-rip', 'uRippleStrength'],
      ['rd-u-rough', 'uSurfaceRoughnessBias'],
      ['rd-u-colvar', 'uColorVariation'],
      ['rd-u-runoff', 'uRunoffSpeed']
    ];
    for (const [id, key] of uSliders) {
      const inp = el.querySelector(`#${id}`);
      const valEl = el.querySelector(`#${id}-v`);
      inp.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        this.u[key].value = v;
        valEl.textContent = v.toFixed(2);
      });
    }
  }

  _sliderRow(id, label, min, max, step, val) {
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
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyD') {
        e.preventDefault();
        this.setVisible(!this.visible);
      }
    });
  }

  setVisible(show) {
    const next = Boolean(show);
    if (next) {
      if (this.app.buildingDebug?.visible) this.app.buildingDebug.setVisible(false);
      if (this.app.rainDebug?.visible) this.app.rainDebug.setVisible(false);
      this.app.fpControls?.releasePointerLock();
    } else {
      if (this.daylightActive) this.toggleDaylight();
      this.setDebugMode(0);
      if (this.asphaltMaterial.wireframe) {
        this.asphaltMaterial.wireframe = false;
        const wBtn = this.panel.querySelector('#rd-wireframe');
        if (wBtn) wBtn.textContent = 'Wireframe: OFF';
      }
    }
    this.visible = next;
    this.panel.style.display = next ? 'block' : 'none';
  }

  setDebugMode(modeId) {
    this.u.uDebugMode.value = modeId;
    const sel = this.panel.querySelector('#rd-mode');
    if (sel) sel.value = String(modeId);
  }

  toggleDaylight() {
    this.daylightActive = !this.daylightActive;
    const btn = this.panel.querySelector('#rd-daylight');
    if (this.daylightActive) {
      this._savedNightState = {
        hemiInt: this.lighting.hemiLight.intensity,
        hemiCol: this.lighting.hemiLight.color.getHex(),
        dirInt: this.lighting.skyDirLight.intensity,
        dirCol: this.lighting.skyDirLight.color.getHex(),
        envInt: this.app.worldScene.scene.environmentIntensity,
        bgCol: this.app.worldScene.scene.background.getHex()
      };
      this.lighting.hemiLight.color.setHex(0xd8e4f0);
      this.lighting.hemiLight.intensity = 2.6;
      this.lighting.skyDirLight.color.setHex(0xf4f6fa);
      this.lighting.skyDirLight.intensity = 2.2;
      this.app.worldScene.scene.environmentIntensity = 1.1;
      this.app.worldScene.scene.background.setHex(0x8c98a8);
      this.atmosphere.setDaylightMode(true);
      btn.style.background = '#3d4f6b';
      btn.textContent = 'Daylight: ON';
    } else if (this._savedNightState) {
      const s = this._savedNightState;
      this.lighting.hemiLight.color.setHex(s.hemiCol);
      this.lighting.hemiLight.intensity = s.hemiInt;
      this.lighting.skyDirLight.color.setHex(s.dirCol);
      this.lighting.skyDirLight.intensity = s.dirInt;
      this.app.worldScene.scene.environmentIntensity = s.envInt;
      this.app.worldScene.scene.background.setHex(s.bgCol);
      this.atmosphere.setDaylightMode(false);
      btn.style.background = '#1d2330';
      btn.textContent = 'Daylight Inspect';
    }
  }
}
