import * as THREE from 'three/webgpu';
import { createRenderer, QUALITY_PRESETS } from './core/Renderer.js';
import { createCamera } from './core/Camera.js';
import { WorldScene } from './core/Scene.js';
import { AssetManager } from './core/AssetManager.js';
import { batchStaticGroups } from './core/MeshBatcher.js';

// Dedicated Ultra-Realistic Road Reconstruction Modules
import { createWetnessSystem } from './road/WetnessSystem.js';
import { createRoadFieldTexture } from './road/RoadDamageSystem.js';
import { RippleCompute } from './road/RippleCompute.js';
import { RoadReflectionSystem } from './road/RoadReflectionSystem.js';
import { createUltraAsphaltMaterial } from './road/AsphaltMaterial.js';
import { buildRoadGeometry } from './road/RoadGeometry.js';
import { buildDrainageSystem } from './road/DrainageSystem.js';
import { buildRoadDecals } from './road/RoadDecals.js';
import { buildRoadDetailSystem } from './road/RoadDetailSystem.js';
import { RoadDebug } from './road/RoadDebug.js';

// Dedicated Ultra-Realistic WebGPU Compute Rain Simulation Modules
import { RainManager } from './rain/RainManager.js';
import { RainDebug } from './rain/RainDebug.js';

// Dedicated Ultra-Realistic Japanese Building Reconstruction Modules
import { BuildingManager } from './buildings/BuildingManager.js';
import { BuildingDebug } from './buildings/BuildingDebug.js';

// Core Street & Environmental Systems
import { LightingSystem } from './systems/Lighting.js';
import { AtmosphereSystem } from './systems/Atmosphere.js';
import { WeatherSystem } from './systems/WeatherSystem.js';
import { AudioSystem } from './systems/AudioSystem.js';
import { PostProcessingSystem } from './systems/PostProcessing.js';
import { buildUtilities } from './environment/Utilities.js';
import { buildStreetProps } from './environment/StreetProps.js';
import { FirstPersonControls } from './controls/FirstPerson.js';
import { CinematicCamera } from './controls/CinematicCamera.js';
import { PhotographyMode } from './controls/PhotographyMode.js';
import { UIManager } from './ui/UIManager.js';

async function bootstrap() {
  const container = document.getElementById('canvas-container');
  const initialQuality = 'high';
  const qualityPreset = QUALITY_PRESETS[initialQuality];

  const app = {};
  const ui = new UIManager(app);
  app.ui = ui;

  ui.setLoadingProgress(0.05, 'Initializing native WebGPU renderer…');

  const { renderer, isWebGPU, backendLabel, applyQuality } = await createRenderer(container, initialQuality);
  app.renderer = renderer;

  const camera = createCamera();
  camera.layers.enable(1); // Layer 1 hosts high-density GPU rain, splashes & drips (skipped by Planar Reflector!)
  app.camera = camera;

  const worldScene = new WorldScene();
  const scene = worldScene.scene;
  app.worldScene = worldScene;

  // Load 4K road maps, channel-packed building PBR maps, HDRI, signage, plaques & Blender GLBs
  const assetManager = new AssetManager(qualityPreset.maxAnisotropy);
  await assetManager.preloadAll((pct, label) => ui.setLoadingProgress(pct, label));
  app.assetManager = assetManager;

  if (assetManager.envMap) {
    scene.environment = assetManager.envMap;
    scene.environmentIntensity = 0.24;
  }

  ui.setLoadingProgress(0.84, 'Synthesizing 4K road field, GPU wave ripples & Japanese architecture…');

  // 1. Unified Wetness Uniforms + Physical Road Topography/Damage DataTexture
  const wetnessSystem = createWetnessSystem();
  const wetnessUniforms = wetnessSystem.uniforms;
  app.wetnessSystem = wetnessSystem;
  app.wetnessUniforms = wetnessUniforms;

  const roadFieldTexture = createRoadFieldTexture();
  app.roadFieldTexture = roadFieldTexture;

  // 2. Native WebGPU Compute 2D Wave-Equation Ripple Simulation (256x256 ping-pong StorageTexture!)
  const rippleCompute = new RippleCompute(renderer, isWebGPU);
  app.rippleCompute = rippleCompute;

  // 3. Shared Real-Time TSL Planar Reflector with Multi-Tap Grazing Anisotropic Sync
  const roadReflections = new RoadReflectionSystem(scene, qualityPreset.reflectionScale);
  app.reflections = roadReflections;

  // 4. Physically Calibrated Kelvin Lighting Rig
  const lighting = new LightingSystem(worldScene, qualityPreset);
  app.lighting = lighting;

  // 5. Master 4K Multiscale Wet Asphalt Shader + Subdivided Chunked Road Geometry
  const asphaltMaterial = createUltraAsphaltMaterial({
    assetManager,
    roadFieldTexture,
    roadReflectionSystem: roadReflections,
    rippleCompute,
    wetnessUniforms
  });
  const { roadMeshes } = buildRoadGeometry(worldScene, asphaltMaterial);

  // 6. Segmented Sidewalks, Beveled Curbs, Open-Slotted Drainage Trenches & Tokyo Manholes
  buildDrainageSystem(worldScene, assetManager, lighting, wetnessUniforms);

  // 7. Worn Japanese Road Markings ("止まれ", "徐行", crosswalk) & Subtle Surface Decals
  buildRoadDecals(worldScene, assetManager);

  // 8. Sparse Curated 3D Micro-Debris (curled wet leaves, loose gravel pebbles, damp receipts, cigarette butts)
  buildRoadDetailSystem(worldScene, assetManager);

  // 9. Ultra-Realistic Modular Japanese Building System (real recessed openings, 3D interiors, 3D shutters, balconies, utilities & roofs!)
  const buildingManager = new BuildingManager(worldScene, assetManager, lighting, wetnessUniforms);
  app.buildingManager = buildingManager;

  // 10. Overhead Utility Poles, Catenary Cable Network & Street Props
  const { streetlightPositions } = buildUtilities(worldScene, assetManager, lighting, wetnessUniforms);
  buildStreetProps(worldScene, assetManager, lighting, wetnessUniforms);

  // Batch thousands of static building/shutter/gate/vending/pole/prop sub-meshes by material into ~70 draw calls!
  const batchTargetNames = new Set([
    'UltraJapaneseBuildings',
    'UtilitiesAndCables',
    'StreetProps',
    'RoadDecals',
    'DrainageAndSidewalks',
    'ContactShadows'
  ]);
  const batchTargets = scene.children.filter((c) => batchTargetNames.has(c.name));
  const batchStats = batchStaticGroups(scene, batchTargets);
  console.log(
    `[MeshBatcher] Merged ${batchStats.sourceMeshCount} static meshes into ${batchStats.mergedDrawCalls} batched draw calls`
  );
  app.batchStats = batchStats;

  // Freeze world matrices on guaranteed 100% static scene groups to eliminate per-frame CPU traversal!
  const staticGroupNames = new Set([
    'SubdividedRoadChunks',
    'DrainageAndSidewalks',
    'RoadDecals',
    'RoadMicroDetails',
    'StreetProps',
    'ContactShadows',
    'BatchedStaticWorld'
  ]);
  scene.updateMatrixWorld(true);
  for (const child of scene.children) {
    if (staticGroupNames.has(child.name)) {
      child.traverse((obj) => {
        if (!obj.userData || !obj.userData.noBatch) {
          obj.matrixAutoUpdate = false;
        }
      });
    }
  }

  ui.setLoadingProgress(0.94, 'Compiling GPU rain, road impacts, spatial audio & post-processing…');

  // 11. Dynamic Environmental Systems
  const audio = new AudioSystem(worldScene);
  app.audio = audio;

  const weather = new WeatherSystem(wetnessUniforms, {
    onThunder: (intensity, distMeters) => audio.playThunder(intensity, distMeters)
  });
  app.weather = weather;

  // Dedicated Ultra-Realistic WebGPU Compute Rain Simulation Orchestrator
  const rainManager = new RainManager({
    renderer,
    isWebGPU,
    worldScene,
    roadFieldTexture,
    rippleCompute,
    wetnessUniforms,
    qualityPreset
  });
  const atmosphere = new AtmosphereSystem(worldScene, wetnessUniforms, streetlightPositions);

  app.rainManager = rainManager;
  app.rain = rainManager;
  app.rainImpacts = rainManager.splashes;
  app.atmosphere = atmosphere;
  app.characters = null;

  // 12. Native WebGPU RenderPipeline Post-Processing (with lazy DOF & optional Camera Lens Droplets)
  const post = new PostProcessingSystem(renderer, scene, camera, qualityPreset, wetnessUniforms);
  app.post = post;

  // 13. Exploration Controls (Walk / Cinematic / Photography) + Wet Puddle Footstep Splash/Ripple Sync
  const fpControls = new FirstPersonControls(camera, renderer.domElement, worldScene, audio);
  fpControls.onFootstep = (x, z, speed, wet, puddleDepth) => {
    rainManager.triggerFootstep(x, z, speed, wet, puddleDepth);
  };
  const cinematic = new CinematicCamera(camera);
  const photoMode = new PhotographyMode(camera, renderer, post, renderer.domElement);
  app.fpControls = fpControls;
  app.cinematic = cinematic;
  app.photoMode = photoMode;

  // 14. Hidden Developer-Only Inspection Panels (Road: Ctrl+Shift+D | Buildings: Ctrl+Shift+B | Rain: Ctrl+Shift+R)
  const roadDebug = new RoadDebug({
    app,
    wetnessUniforms,
    roadMeshes,
    asphaltMaterial,
    lighting,
    atmosphere
  });
  const buildingDebug = new BuildingDebug({
    app,
    buildingManager,
    lighting,
    atmosphere
  });
  const rainDebug = new RainDebug({
    app,
    rainManager,
    weather,
    lighting,
    atmosphere,
    post
  });
  app.roadDebug = roadDebug;
  app.buildingDebug = buildingDebug;
  app.rainDebug = rainDebug;

  // Dynamic Graphics Quality switching
  app.setQuality = (key) => {
    const p = applyQuality(key);
    roadReflections.setResolutionScale(p.reflectionScale);
    rainManager.setQualityPreset(p);
    lighting.setShadowQuality(p.shadowSize);
    atmosphere.setVolumetricsEnabled(p.volumetrics);
    post.setBloomStrength(p.bloomStrength);
    renderer.shadowMap.needsUpdate = true;
  };

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  window.__TOKYO_APP__ = app;

  // Initialize pooled nearest lights & warm-up render pass so planar reflector + static shadows initialize cleanly
  lighting.update(camera, renderer, true);
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  post.render();
  roadReflections.syncTaps();
  ui.finishLoading(backendLabel, isWebGPU);

  // Count total remaining live renderable meshes in the entire scene after batching
  let liveMeshCount = 0;
  scene.traverse((o) => { if (o.isMesh || o.isSprite) liveMeshCount++; });

  const metaEl = document.getElementById('renderer-meta');
  let lastTime = performance.now();
  let elapsed = 0;
  let frameIndex = 0;
  let fpsFrames = 0;
  let fpsTimer = 0;
  let updMsAccum = 0;
  let rndMsAccum = 0;
  let currentFps = 60;
  app.getFPS = () => currentFps;

  renderer.setAnimationLoop(() => {
    const frameStart = performance.now();
    const dt = Math.min(0.05, (frameStart - lastTime) * 0.001);
    lastTime = frameStart;
    elapsed += dt;
    frameIndex++;

    // Smart Shadow Caching: 2Hz refresh for gently swaying lanterns + instant refresh when LightingSystem switches nearest shadow lamp!
    if (frameIndex % 30 === 0) {
      renderer.shadowMap.needsUpdate = true;
    }

    // 1. Weather & Road Runoff Synchronization
    const wState = weather.update(dt, lighting);
    wetnessSystem.updateFromWeather(
      wState.rain,
      rainManager.surfaceWetness.materials.asphalt,
      wState.wind,
      rippleCompute.intensityScale
    );

    // 2. Camera Navigation & Zero-Recompile Virtual Light Pooling
    fpControls.update(dt, rainManager.surfaceWetness.materials.asphalt);
    cinematic.update(dt);
    lighting.update(camera, renderer);

    // 3. Native WebGPU Compute Rain, Wind Field, Dynamic Wetness, 2D Wave Ripples, Splashes & Drips
    rainManager.update(dt, camera, wState, buildingManager.wetnessSystem);
    rainDebug.update(dt);

    // 4. Atmosphere, Rain Haze, Streetlight Scattering & Layered Spatial Rain Audio
    atmosphere.update(elapsed, wState.fog, wState.wind, wState.rain);
    audio.update(dt, camera, {
      ...wState,
      wetness: rainManager.surfaceWetness.materials.asphalt,
      puddleLevel: rainManager.surfaceWetness.puddleAccum
    });

    for (let i = 0; i < worldScene.updatables.length; i++) {
      worldScene.updatables[i](elapsed, wState.wind, dt);
    }

    // 5. Sync Multi-Tap Anisotropic Reflection Nodes to live Reflector RenderTarget
    roadReflections.syncTaps();

    const beforeRender = performance.now();

    // 6. Render via Native WebGPU RenderPipeline
    post.render();

    const frameEnd = performance.now();

    // Steady-state FPS & update/render ms telemetry (skips initial warmup frames so shader compiles don't skew FPS!)
    if (frameIndex > 15) {
      updMsAccum += beforeRender - frameStart;
      rndMsAccum += frameEnd - beforeRender;
      fpsFrames++;
      fpsTimer += dt;
      if (fpsTimer >= 1.0) {
        currentFps = Math.round(fpsFrames / fpsTimer);
        const avgUpd = (updMsAccum / fpsFrames).toFixed(1);
        const avgRnd = (rndMsAccum / fpsFrames).toFixed(1);
        fpsFrames = 0;
        fpsTimer = 0;
        updMsAccum = 0;
        rndMsAccum = 0;
        if (metaEl) {
          metaEl.textContent = `${backendLabel} · ${currentFps} FPS (upd ${avgUpd}ms + rnd ${avgRnd}ms) · ${liveMeshCount} meshes (merged ${batchStats.sourceMeshCount}→${batchStats.mergedDrawCalls})`;
        }
      }
    }
  });
}

bootstrap().catch((err) => {
  console.error('Rain-Soaked Tokyo initialization failed:', err);
  const status = document.getElementById('loading-status');
  if (status) {
    status.textContent = `Renderer error: ${err.message || err}`;
    status.classList.remove('hidden');
  }
});
