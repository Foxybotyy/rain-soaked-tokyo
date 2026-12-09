import * as THREE from 'three/webgpu';
import {
  pass,
  uniform,
  vec2,
  vec3,
  vec4,
  float,
  screenUV,
  screenCoordinate,
  length,
  smoothstep,
  clamp,
  fract,
  dot,
  mix,
  time
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';

/**
 * Native WebGPU Post-Processing Pipeline (High-FPS Photorealism Pass):
 * - Lean zero-DOF pipeline during Walk & Cinematic modes (eliminates expensive full-screen bokeh pass!)
 * - Lazily activates Photography-Mode Depth of Field pipeline ONLY when DOF strength > 0
 * - Restrained photographic bloom (threshold 1.24 preserves crisp signage & vending cans!)
 * - Zero-aliasing pixel-coordinate IGN film grain + subtle 35mm optical vignette + FXAA!
 */
export class PostProcessingSystem {
  constructor(renderer, scene, camera, qualityPreset) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    this.uGrain = uniform(0.008);
    this.uVignette = uniform(0.22);
    this.uDofAmount = uniform(0.0);
    this.uFocusDistance = uniform(10.0);
    this.useDof = false;

    const scenePass = pass(scene, camera);
    this._scenePass = scenePass;
    this._sceneColor = scenePass.getTextureNode('output');

    const bloomStrength = qualityPreset ? qualityPreset.bloomStrength : 0.15;
    this.bloomNode = bloom(this._sceneColor, bloomStrength, 0.34, 1.24);

    // Primary ultra-fast pipeline (ZERO full-screen DOF overhead during exploration!)
    this.fastPipeline = new THREE.RenderPipeline(
      renderer,
      this._composeOutput(this._sceneColor.rgb)
    );
    this.dofPipeline = null;
  }

  _composeOutput(baseRgb) {
    let graded = baseRgb.add(this.bloomNode.rgb);

    // Subtle filmic night-photography color balance
    const luma = dot(graded, vec3(0.2126, 0.7152, 0.0722));
    const shadowTint = vec3(0.96, 0.98, 1.03);
    const highTint = vec3(1.02, 1.00, 0.98);
    graded = graded.mul(mix(shadowTint, highTint, smoothstep(0.06, 0.62, luma)));

    // Minimal optical 35mm lens vignette
    const distFromCenter = length(screenUV.sub(vec2(0.5, 0.5)).mul(vec2(1.12, 1.0)));
    const vig = float(1.0).sub(smoothstep(0.45, 1.0, distFromCenter).mul(this.uVignette));
    graded = graded.mul(vig);

    // Non-aliasing pixel-coordinate IGN (Interleaved Gradient Noise) film grain — ZERO Moiré!
    const p = screenCoordinate.xy.add(vec2(fract(time.mul(13.7)).mul(97.0), fract(time.mul(19.3)).mul(131.0)));
    const ign = fract(float(52.9829189).mul(fract(dot(p, vec2(0.06711056, 0.00583715))))).sub(0.5);
    graded = graded.add(vec3(ign).mul(this.uGrain));

    return fxaa(vec4(graded, float(1.0)));
  }

  _ensureDofPipeline() {
    if (this.dofPipeline) return;
    const viewZ = this._scenePass.getViewZNode();
    const dofPass = dof(this._sceneColor, viewZ, this.uFocusDistance, float(4.2), float(3.2));
    const mixedRgb = mix(this._sceneColor.rgb, dofPass.rgb, clamp(this.uDofAmount, 0.0, 1.0));
    this.dofPipeline = new THREE.RenderPipeline(this.renderer, this._composeOutput(mixedRgb));
  }

  setBloomStrength(val) {
    if (this.bloomNode && this.bloomNode.strength) {
      this.bloomNode.strength.value = val;
    }
  }

  setFilmGrain(val) {
    this.uGrain.value = val;
  }

  setDepthOfField(amount, focusDistance) {
    this.uDofAmount.value = amount;
    if (focusDistance !== undefined) {
      this.uFocusDistance.value = focusDistance;
    }
    this.useDof = amount > 0.002;
    if (this.useDof) {
      this._ensureDofPipeline();
    }
  }

  render() {
    if (this.useDof && this.dofPipeline) {
      this.dofPipeline.render();
    } else {
      this.fastPipeline.render();
    }
  }
}
