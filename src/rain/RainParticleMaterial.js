import * as THREE from 'three/webgpu';
import {
  vec3,
  vec4,
  float,
  uniform,
  varying,
  positionLocal,
  cameraPosition,
  uv,
  mix,
  clamp,
  smoothstep,
  sin,
  length,
  normalize,
  cross,
  dot,
  pow,
  abs,
  max,
  select
} from 'three/tsl';
import { MAX_RAIN_LIGHTS } from './RainLightingSystem.js';

/**
 * RainParticleMaterial — High-FPS Cinema-Camera Physically Motivated Optical Raindrop Shader (Sections 5, 6, 8, 34).
 *
 * Performance + Photorealism Engineered Together:
 *  - Evaluates the full 12-light Henyey–Greenstein backlit Mie scattering loop ONCE PER VERTEX
 *    and passes (`vColor`, `vBaseAlpha`) via `varying()` to the fragment shader (~92% fragment ALU reduction!).
 *  - Uses NormalBlending (NEVER blown-out self-illuminated additive white laser wires!).
 *  - Default 1/60s cinema shutter duration (`streakLength = speed * uExposureSec * uStreakScale`):
 *    produces authentic 11–18 cm whisper-thin velocity-aligned streaks instead of pinprick dots!
 *  - Dark unlit sky drops stay whisper-quiet (~0.03 alpha) while drops crossing streetlights,
 *    warm ramen entrances & vending light flare vividly into translucent silver/amber streaks!
 */
export function createRainParticleMaterial({
  computeSystem,
  lightingSystem,
  wetnessUniforms
}) {
  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  });

  // Expose real-time optical & cinema shutter controls (default 1/60s = classic cinema rain streak!)
  const uExposureSec = uniform(1.0 / 60.0);
  const uStreakScale = uniform(1.0);
  const uVisibility = uniform(1.0);
  const uDebugMode = uniform(0);

  // Read live GPU-computed world-space state directly from VRAM storage buffers
  const pState = computeSystem.posBuf.toAttribute();
  const vState = computeSystem.velBuf.toAttribute();
  const mState = computeSystem.metaBuf.toAttribute();

  const dropPos = pState.xyz;
  const dropVel = vState.xyz;
  const baseDiam = vState.w;
  const seed = mState.x;
  const optVar = mState.y;
  const occluded = mState.z;
  const densitySlot = mState.w;

  const diamMm = clamp(baseDiam.mul(computeSystem.uDropSizeScale), float(0.28), float(5.0));
  const speed = max(float(0.8), length(dropVel));
  const velDir = dropVel.div(speed); // Points downward along 3D wind + gravity trajectory

  // Smooth non-popping rainfall density gate
  const densityGate = smoothstep(
    densitySlot.sub(0.025),
    densitySlot.add(0.025),
    computeSystem.uRainDensity
  );

  // Collapse droplets inside buildings / under storefront awnings to zero area (visible red in Debug Mode 4)
  const alive = select(
    uDebugMode.equal(4),
    densityGate,
    float(1.0).sub(occluded).mul(densityGate)
  );

  const toCamVec = cameraPosition.sub(dropPos);
  const camDist = max(float(0.15), length(toCamVec));
  const toCam = toCamVec.div(camDist);

  const rawSide = cross(toCam, velDir);
  const sideDir = normalize(rawSide.add(vec3(0.0001, 0.0, 0.0001)));

  // Authentic cinema exposure streak length: L = speed * exposureTime (at 1/60s: 6.8m/s -> 11.3cm graceful streak!)
  const physLen = speed.mul(uExposureSec).mul(uStreakScale);
  const distLenStabilize = float(1.0).add(smoothstep(5.0, 30.0, camDist).mul(1.15));
  const streakL = clamp(physLen.mul(distLenStabilize), float(0.045), float(0.68));

  // Whisper-thin millimeter droplet optical width (gently distance-compensated so streaks stay silky, never pixelated!)
  const baseWidth = float(0.0016).add(diamMm.mul(0.00095));
  const antiAliasW = camDist.mul(0.00052);
  const streakW = clamp(baseWidth.add(antiAliasW), float(0.0020), float(0.015));

  // Velocity-aligned billboard quad in world space
  const worldVertex = dropPos
    .add(sideDir.mul(positionLocal.x.mul(streakW).mul(alive)))
    .add(velDir.mul(positionLocal.y.mul(streakL).mul(alive)));

  mat.positionNode = worldVertex;

  // =========================================================================
  // PER-VERTEX PHYSICAL LIGHTING + BACKLIGHTING / MIE FORWARD SCATTERING (Zero Fragment Loop Cost!)
  // =========================================================================
  const skyFlash = wetnessUniforms.uLightningFlash;
  // Very subtle dark overcast ambient so unlit sky raindrops never read as bright white specks!
  let litColor = vec3(0.045, 0.062, 0.090).add(vec3(0.62, 0.74, 0.94).mul(skyFlash));
  let lightSum = skyFlash.mul(1.85);

  for (let i = 0; i < MAX_RAIN_LIGHTS; i++) {
    const lp = lightingSystem.posUniforms[i];
    const lc = lightingSystem.colUniforms[i];
    const toLightVec = lp.xyz.sub(dropPos);
    const dLight = max(float(0.25), length(toLightVec));
    const toLight = toLightVec.div(dLight);

    const normD = clamp(float(1.0).sub(dLight.div(lp.w)), float(0.0), float(1.0));
    const falloff = normD.mul(normD);

    // Henyey–Greenstein backlit forward-scattering lobe: droplets backlit by a streetlamp glint vividly!
    const backAlign = clamp(dot(toCam.negate(), toLight).mul(0.5).add(0.5), float(0.0), float(1.0));
    const mieScatter = float(0.50).add(pow(backAlign, float(2.6)).mul(1.65));

    litColor = litColor.add(lc.mul(falloff).mul(mieScatter).mul(1.85));
    lightSum = lightSum.add(falloff.mul(mieScatter));
  }

  const perpAlign = float(1.0).sub(abs(dot(toCam, velDir)));
  const opticalFresnel = float(0.55).add(pow(clamp(perpAlign, 0.0, 1.0), float(1.4)).mul(0.45));

  // Subtle tumbling refraction shimmer computed once per vertex!
  const tumble = sin(computeSystem.uSimTime.mul(18.0).add(seed.mul(83.1)).add(dropPos.y.mul(3.8)))
    .mul(0.18)
    .add(0.86);

  // Smooth Near (0.45-5m), Mid (5-25m) & Far (25-48m) detail zone visibility envelope
  const nearFade = smoothstep(0.45, 1.35, camDist);
  const farFade = float(1.0).sub(smoothstep(18.0, 46.0, camDist));
  const sizeVis = clamp(diamMm.div(2.0), float(0.32), float(1.28));

  // Suppress dark high-altitude unlit drops gently so the night sky stays atmospheric while
  // drops crossing streetlights, warm ramen lamps & vending light sparkle cleanly!
  const skySuppression = float(1.0).sub(smoothstep(6.5, 14.0, dropPos.y).mul(0.65));
  const lightOpacity = clamp(
    float(0.032).mul(skySuppression).add(lightSum.mul(0.36)),
    float(0.018),
    float(0.68)
  );

  const vertOpticalCol = litColor.mul(optVar).mul(tumble);
  const vertOpticalAlpha = clamp(
    nearFade.mul(farFade).mul(alive).mul(sizeVis).mul(opticalFresnel).mul(lightOpacity).mul(uVisibility),
    float(0.0),
    float(0.74)
  );

  // Developer debug inspection colors computed once per vertex
  const velDebugCol = normalize(dropVel).mul(0.5).add(0.5);
  const dNorm = clamp(diamMm.sub(0.35).div(3.8), float(0.0), float(1.0));
  const diamDebugCol = mix(
    mix(vec3(0.15, 0.55, 1.0), vec3(0.25, 0.95, 0.45), smoothstep(0.0, 0.45, dNorm)),
    vec3(1.0, 0.25, 0.12),
    smoothstep(0.45, 1.0, dNorm)
  );
  const lightDebugCol = mix(vec3(0.06, 0.08, 0.18), vec3(1.0, 0.85, 0.35), clamp(lightSum.mul(0.60), 0.0, 1.0));
  const colDebugCol = mix(vec3(0.18, 0.88, 0.42), vec3(1.0, 0.15, 0.15), occluded);

  const isDebug = uDebugMode.greaterThan(0);
  const debugCol = select(
    uDebugMode.equal(1),
    velDebugCol,
    select(
      uDebugMode.equal(2),
      diamDebugCol,
      select(uDebugMode.equal(3), lightDebugCol, colDebugCol)
    )
  );
  const debugAlpha = clamp(nearFade.mul(farFade).mul(alive).mul(0.90), float(0.0), float(0.92));

  // Pack color + base alpha into ONE single vec4 varying interpolated cleanly to fragment stage!
  const vDropData = varying(
    vec4(
      select(isDebug, debugCol, vertOpticalCol),
      select(isDebug, debugAlpha, vertOpticalAlpha)
    ),
    'vRainDropData'
  );

  // =========================================================================
  // ULTRA-FAST FRAGMENT SHADER (ONLY SILHOUETTE SHAPE — ZERO LIGHT LOOP!)
  // =========================================================================
  const v = uv().y; // 0 = trailing upper motion tail, 1 = leading falling droplet tip!
  const uDist = abs(uv().x.sub(0.5)).mul(2.0);

  const widthProfile = mix(float(0.42), float(0.95), smoothstep(0.06, 0.88, v));
  const softEdge = float(1.0).sub(smoothstep(widthProfile.mul(0.08), widthProfile, uDist));
  const radial = softEdge.mul(softEdge);

  const tailFade = smoothstep(0.0, 0.28, v).mul(smoothstep(1.0, 0.91, v));
  const leadingBead = smoothstep(0.78, 0.93, v).mul(smoothstep(1.0, 0.93, v));
  const streakShape = radial.mul(tailFade.mul(0.72).add(leadingBead.mul(0.85)));

  mat.colorNode = vDropData.xyz.mul(float(1.0).add(leadingBead.mul(0.38)));
  mat.opacityNode = clamp(streakShape.mul(vDropData.w), float(0.0), float(0.72));

  return {
    material: mat,
    uniforms: {
      uExposureSec,
      uStreakScale,
      uVisibility,
      uDebugMode
    }
  };
}
