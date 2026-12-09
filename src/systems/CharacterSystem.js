import * as THREE from 'three/webgpu';
import { sampleRoadElevation } from '../road/RoadDamageSystem.js';
import { createWetGlassMaterial } from '../materials/WetGlass.js';

/**
 * Quiet, sparse 11 PM Tokyo street life using articulated Blender human meshes
 * and modeled clear Japanese vinyl umbrellas. Fully toggleable via Street Activity.
 */
export class CharacterSystem {
  constructor(worldScene, assetManager, lighting, wetnessUniforms) {
    this.world = worldScene;
    this.scene = worldScene.scene;
    this.assetManager = assetManager;
    this.lighting = lighting;
    this.wetnessUniforms = wetnessUniforms;
    this.enabled = true;

    this.group = new THREE.Group();
    this.group.name = 'StreetCharacters';
    this.characters = [];

    this._spawnCharacters();
    this.scene.add(this.group);
  }

  _createCharacter({ coatColor, pantsColor, scale = 1.0, hasUmbrella = true, umbrellaTint = 0xdbe6f0 }) {
    const model = this.assetManager.getModelPart('pedestrian');
    if (!model) return null;

    const coatMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(coatColor),
      roughness: 0.42,
      metalness: 0.04,
      clearcoat: 0.32,
      clearcoatRoughness: 0.35
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(pantsColor),
      roughness: 0.58,
      metalness: 0.02
    });

    model.traverse((ch) => {
      if (!ch.isMesh || !ch.material) return;
      if (ch.material.name.includes('Ped_Coat')) ch.material = coatMat;
      else if (ch.material.name.includes('Ped_Trousers')) ch.material = pantsMat;
    });

    const parts = {
      root: model,
      pelvis: model.getObjectByName('Pelvis'),
      torso: model.getObjectByName('Torso'),
      head: model.getObjectByName('Head'),
      armL: model.getObjectByName('ArmL'),
      forearmL: model.getObjectByName('ForearmL'),
      armR: model.getObjectByName('ArmR'),
      forearmR: model.getObjectByName('ForearmR'),
      thighL: model.getObjectByName('ThighL'),
      shinL: model.getObjectByName('ShinL'),
      footL: model.getObjectByName('FootL'),
      thighR: model.getObjectByName('ThighR'),
      shinR: model.getObjectByName('ShinR'),
      footR: model.getObjectByName('FootR'),
      coatMat
    };

    // Attach clear Japanese vinyl convenience-store umbrella to right hand!
    if (hasUmbrella && parts.forearmR) {
      const umb = this.assetManager.getModelPart('props_kit', 'UmbrellaOpen');
      if (umb) {
        const vinylMat = createWetGlassMaterial(this.wetnessUniforms, {
          tint: umbrellaTint,
          opacity: 0.36,
          roughness: 0.09
        });
        umb.traverse((c) => {
          if (c.isMesh && c.material && c.material.name.includes('Prop_ClearVinyl')) {
            c.material = vinylMat;
            c.castShadow = false;
          }
        });
        // Position handle cleanly in right hand with canopy arched above head
        umb.position.set(0.02, -0.26, 0.05);
        umb.rotation.set(0.32, 0.0, -0.06);
        parts.forearmR.add(umb);
        parts.umbrella = umb;
      }
    }

    model.scale.setScalar(scale);
    this.group.add(model);
    return parts;
  }

  _spawnCharacters() {
    // 1. Midground solitary pedestrian walking slowly away down the street with clear vinyl umbrella
    // Positioned past z = -22 so foreground reference view remains peacefully quiet!
    const walker1 = this._createCharacter({
      coatColor: 0x262b32,
      pantsColor: 0x15171b,
      scale: 0.99,
      hasUmbrella: true
    });
    if (walker1) {
      this.characters.push({
        type: 'walker',
        parts: walker1,
        x: 1.52,
        zStart: -24.0,
        zEnd: -88.0,
        z: -30.5,
        dir: -1,
        speed: 1.12,
        stridePhase: 0.0,
        hasUmbrella: true
      });
    }

    // 2. Person standing sheltered beneath the midground Yakitori Izakaya awning checking phone / watching rain
    const waiter = this._createCharacter({
      coatColor: 0x3a2f28,
      pantsColor: 0x1a1c20,
      scale: 0.96,
      hasUmbrella: false
    });
    if (waiter) {
      waiter.root.position.set(-2.66, 0.035, -13.25);
      waiter.root.rotation.y = Math.PI * 0.42;
      this.characters.push({
        type: 'idle',
        parts: waiter,
        phase: 0.8
      });
    }

    // 3. Distant pedestrian walking slowly toward us far down the misty corridor with umbrella
    const walker2 = this._createCharacter({
      coatColor: 0x1c2530,
      pantsColor: 0x131418,
      scale: 1.02,
      hasUmbrella: true,
      umbrellaTint: 0x263242
    });
    if (walker2) {
      this.characters.push({
        type: 'walker',
        parts: walker2,
        x: -1.48,
        zStart: -52.0,
        zEnd: -124.0,
        z: -68.0,
        dir: +1,
        speed: 1.05,
        stridePhase: 2.1,
        hasUmbrella: true
      });
    }

    // 4. Distant pedestrian strolling slowly across the far T-intersection (z = -150m)
    const crosser = this._createCharacter({
      coatColor: 0x2c2c2e,
      pantsColor: 0x141517,
      scale: 1.0,
      hasUmbrella: true
    });
    if (crosser) {
      this.characters.push({
        type: 'crosser',
        parts: crosser,
        z: -151.0,
        xMin: -18.0,
        xMax: 18.0,
        x: -4.0,
        dir: +1,
        speed: 1.18,
        stridePhase: 1.2,
        hasUmbrella: true
      });
    }
  }

  _animateGait(parts, phase, hasUmbrella, t, wetness) {
    const s = Math.sin(phase);
    const c = Math.cos(phase);

    // Wet coat catches slightly sharper sheen in rain
    if (parts.coatMat) {
      parts.coatMat.roughness = 0.56 - wetness * 0.24;
    }

    // Pelvis natural double-frequency bounce & gentle lateral weight shift
    if (parts.pelvis) {
      parts.pelvis.position.y = 0.90 + Math.abs(c) * 0.028;
      parts.pelvis.rotation.z = s * 0.032;
      parts.pelvis.rotation.y = s * 0.06;
    }
    if (parts.torso) {
      parts.torso.rotation.y = -s * 0.08;
      parts.torso.rotation.x = 0.04 + Math.sin(t * 1.4) * 0.012;
    }
    if (parts.head) {
      parts.head.rotation.y = Math.sin(t * 0.45 + phase * 0.1) * 0.14;
      parts.head.rotation.x = -0.05;
    }

    // Leg swing with natural knee bend (shin flexes back during swing phase, preventing robotic stiff legs!)
    const legAmp = 0.44;
    if (parts.thighL && parts.shinL) {
      parts.thighL.rotation.x = s * legAmp;
      parts.shinL.rotation.x = Math.max(0, -c * 0.58 + 0.12);
    }
    if (parts.thighR && parts.shinR) {
      parts.thighR.rotation.x = -s * legAmp;
      parts.shinR.rotation.x = Math.max(0, c * 0.58 + 0.12);
    }

    // Left arm swings opposite to left leg
    if (parts.armL && parts.forearmL) {
      parts.armL.rotation.x = -s * 0.34;
      parts.forearmL.rotation.x = -0.22 - Math.max(0, s * 0.18);
    }
    // Right arm holds umbrella upright gently stabilizing against stride bob!
    if (parts.armR && parts.forearmR) {
      if (hasUmbrella) {
        parts.armR.rotation.x = -0.58 + s * 0.04;
        parts.armR.rotation.z = -0.08;
        parts.forearmR.rotation.x = -1.08;
      } else {
        parts.armR.rotation.x = s * 0.34;
        parts.forearmR.rotation.x = -0.22;
      }
    }
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    this.group.visible = enabled;
  }

  update(dt, elapsedTime, weatherState) {
    if (!this.enabled) return;

    for (const ch of this.characters) {
      if (ch.type === 'walker') {
        ch.z += ch.dir * ch.speed * dt;
        if (ch.z < ch.zEnd) {
          ch.z = ch.zEnd;
          ch.dir = +1;
        } else if (ch.z > ch.zStart) {
          ch.z = ch.zStart;
          ch.dir = -1;
        }
        const gy = Math.max(0.0, sampleRoadElevation(ch.x, ch.z)) + 0.01;
        ch.parts.root.position.set(ch.x, gy, ch.z);
        // Model faces +Z in glTF (Blender -Y); flip cleanly when walking toward -Z
        ch.parts.root.rotation.y = ch.dir > 0 ? 0 : Math.PI;

        // Stride frequency locked tightly to walking speed (0.72m per half-step => ZERO foot sliding!)
        ch.stridePhase += (ch.speed / 0.38) * dt;
        this._animateGait(ch.parts, ch.stridePhase, ch.hasUmbrella, elapsedTime, weatherState.wetness);

        if (ch.parts.umbrella) {
          ch.parts.umbrella.visible = weatherState.rain > 0.05 || weatherState.wetness > 0.7;
        }
      } else if (ch.type === 'crosser') {
        ch.x += ch.dir * ch.speed * dt;
        if (ch.x > ch.xMax) ch.dir = -1;
        else if (ch.x < ch.xMin) ch.dir = +1;
        ch.parts.root.position.set(ch.x, 0.01, ch.z);
        ch.parts.root.rotation.y = ch.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        ch.stridePhase += (ch.speed / 0.38) * dt;
        this._animateGait(ch.parts, ch.stridePhase, ch.hasUmbrella, elapsedTime, weatherState.wetness);
      } else if (ch.type === 'idle') {
        // Gentle breathing, relaxed stance, occasional curious glance down the rainy street
        const p = ch.parts;
        const b = Math.sin(elapsedTime * 1.45 + ch.phase);
        if (p.torso) p.torso.rotation.x = 0.02 + b * 0.018;
        if (p.head) {
          p.head.rotation.y = Math.sin(elapsedTime * 0.38 + ch.phase) * 0.32;
          p.head.rotation.x = Math.sin(elapsedTime * 0.25) * 0.08;
        }
        if (p.armL) p.armL.rotation.x = -0.10;
        if (p.armR) p.armR.rotation.x = -0.14;
        if (p.coatMat) p.coatMat.roughness = 0.52 - weatherState.wetness * 0.2;
      }
    }
  }
}
