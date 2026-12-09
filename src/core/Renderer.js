import * as THREE from 'three/webgpu';

export const QUALITY_PRESETS = {
  low: {
    renderScale: 0.72,
    maxDPR: 1.0,
    rainCount: 14000,
    splashCount: 800,
    reflectionScale: 0.25,
    shadowSize: 512,
    volumetrics: false,
    bloomEnabled: true,
    bloomStrength: 0.13,
    maxAnisotropy: 4
  },
  high: {
    renderScale: 1.0,
    maxDPR: 1.0,
    rainCount: 36000,
    splashCount: 1600,
    reflectionScale: 0.36,
    shadowSize: 1024,
    volumetrics: true,
    bloomEnabled: true,
    bloomStrength: 0.15,
    maxAnisotropy: 8
  },
  ultra: {
    renderScale: 1.0,
    maxDPR: 1.5,
    rainCount: 90000,
    splashCount: 2400,
    reflectionScale: 0.56,
    shadowSize: 2048,
    volumetrics: true,
    bloomEnabled: true,
    bloomStrength: 0.17,
    maxAnisotropy: 16
  }
};

export async function createRenderer(container, qualityKey = 'high') {
  const hasWebGPU = typeof navigator !== 'undefined' && 'gpu' in navigator;

  // Disable redundant 4x HDR MSAA since PostProcessing runs full-screen FXAA — huge WebGPU framerate boost!
  const renderer = new THREE.WebGPURenderer({
    antialias: false,
    powerPreference: 'high-performance',
    forceWebGL: false
  });

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const preset = QUALITY_PRESETS[qualityKey] || QUALITY_PRESETS.high;
  const baseDPR = Math.min(window.devicePixelRatio || 1, preset.maxDPR || 1.5);
  renderer.setPixelRatio(Math.min(preset.maxDPR || 1.5, baseDPR * preset.renderScale));
  renderer.setSize(window.innerWidth, window.innerHeight);

  await renderer.init();

  container.appendChild(renderer.domElement);

  const isWebGPU = Boolean(renderer.backend && renderer.backend.isWebGPUBackend);

  const applyQuality = (key) => {
    const p = QUALITY_PRESETS[key] || QUALITY_PRESETS.high;
    const cap = p.maxDPR || 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    renderer.setPixelRatio(Math.min(cap, dpr * p.renderScale));
    renderer.setSize(window.innerWidth, window.innerHeight);
    return p;
  };

  return {
    renderer,
    isWebGPU,
    hasWebGPU,
    backendLabel: isWebGPU ? 'Native WebGPU' : 'WebGL2 Fallback (Reduced Quality)',
    applyQuality
  };
}
