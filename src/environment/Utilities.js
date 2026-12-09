import * as THREE from 'three/webgpu';
import { createSpunPoleConcreteMaterial } from '../buildings/materials/SignAndPropMaterials.js';
import { sampleRoadElevation } from '../road/RoadDamageSystem.js';

/**
 * Utilities — Ultra-Realistic Japanese TEPCO / NTT Concrete Utility Poles & Overhead Cable Web.
 *
 * Every pole features:
 *  - Spun precast weathered concrete shaft with subtle concrete mold-joint rings & sidewalk base collar
 *  - Narrow curved bolted enamel address/clinic sign plate strapped with stainless bands (never stretched!)
 *  - Yellow/black TEPCO pole-number & high-voltage tag ("高圧注意 / 高円寺支 24-3")
 *  - Vertical PVC grounding conduit pipe with stainless wall straps running straight into the sidewalk
 *  - Staggered galvanized steel climbing step bolts (足場ボルト) starting above head height
 *  - Detailed Blender TEPCO cylindrical transformer with cooling fins, brown HV bushings, white LV side bushings & looped jumper leads
 *  - Double-tier galvanized steel crossarms with V-braces, white ceramic insulators & porcelain fuse cutouts (高圧カットアウト)
 *  - Iconic NTT black ribbed fiber-optic splice closure (クロージャー) + 3-loop coiled reserve cable (余長コイル) + 3-spool wire rack
 *  - Finned cast-aluminum Japanese LED streetlamp with photocell breaker box, curved pipe bracket & under-strut
 *  - Angled braided-steel guy-wire with yellow/black striped pedestrian safety sleeve on select poles
 *  - Dense catenary-sagging overhead cable bundles with mid-span splice boxes & building service drops!
 */
export function buildUtilities(worldScene, assetManager, lighting, wetnessUniforms) {
  const scene = worldScene.scene;
  const group = new THREE.Group();
  group.name = 'UtilitiesAndCables';

  const polePBR = assetManager.pbrSets.get('concrete_wall_008|1x1') || assetManager.pbrSets.get('concrete_wall_006|1x1');
  const poleConcreteMat = createSpunPoleConcreteMaterial(polePBR, wetnessUniforms);

  const bandStainlessMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.28, metalness: 0.88 });
  const stepGalvMat = new THREE.MeshStandardMaterial({ color: 0x45494e, roughness: 0.48, metalness: 0.82 });
  const pvcGroundMat = new THREE.MeshStandardMaterial({ color: 0x3b4a42, roughness: 0.44, metalness: 0.12 });
  const cableMatThick = new THREE.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.48, metalness: 0.20 });
  const cableMatThin = new THREE.MeshStandardMaterial({ color: 0x13151a, roughness: 0.50, metalness: 0.22 });
  const guyYellowMat = new THREE.MeshStandardMaterial({ color: 0xc99c18, roughness: 0.36, metalness: 0.08 });
  const guyBlackMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.55, metalness: 0.20 });
  const lampLensEmissive = new THREE.MeshStandardMaterial({
    color: 0xf4f9ff,
    emissive: 0xdcecff,
    emissiveIntensity: 8.2,
    roughness: 0.10
  });

  // Authentic weathered enamel pole sign & TEPCO ID tag textures
  const poleSignTex = assetManager.getPropTexture('pole_sign_ad.jpg');
  const poleSignMat = new THREE.MeshPhysicalMaterial({
    map: poleSignTex,
    roughness: 0.36,
    metalness: 0.22,
    clearcoat: 0.32,
    clearcoatRoughness: 0.26,
    side: THREE.DoubleSide
  });
  const tepcoTagTex = assetManager.getPropTexture('pole_tepco_tag.jpg');
  const tepcoTagMat = new THREE.MeshPhysicalMaterial({
    map: tepcoTagTex,
    roughness: 0.38,
    metalness: 0.25,
    clearcoat: 0.25,
    side: THREE.DoubleSide
  });
  const hazardTex = assetManager.getPropTexture('pole_hazard_band.jpg');
  const hazardBandMat = new THREE.MeshPhysicalMaterial({
    map: hazardTex,
    roughness: 0.30,
    metalness: 0.14,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18
  });

  // Pole blueprint along the 165m street (Hero Pole #1 Left & Hero Pole #2 Right match reference photo!)
  const poleSpecs = [
    { x: -2.42, z: -11.35, side: -1, hasLamp: true,  castShadow: true,  hasTransformer: true,  hasNTT: true,  hasGuy: false, lampH: 6.15 },
    { x: +2.48, z: -10.35, side: +1, hasLamp: false, castShadow: false, hasTransformer: false, hasNTT: true,  hasGuy: true,  lampH: 6.15 },
    { x: +2.46, z: -31.50, side: +1, hasLamp: true,  castShadow: true,  hasTransformer: true,  hasNTT: true,  hasGuy: false, lampH: 6.25 },
    { x: -2.42, z: -34.50, side: -1, hasLamp: false, castShadow: false, hasTransformer: false, hasNTT: true,  hasGuy: true,  lampH: 6.20 },
    { x: -2.42, z: -55.00, side: -1, hasLamp: true,  castShadow: false, hasTransformer: true,  hasNTT: true,  hasGuy: false, lampH: 6.20 },
    { x: +2.46, z: -58.50, side: +1, hasLamp: false, castShadow: false, hasTransformer: false, hasNTT: false, hasGuy: false, lampH: 6.20 },
    { x: +2.46, z: -80.50, side: +1, hasLamp: true,  castShadow: false, hasTransformer: true,  hasNTT: false, hasGuy: false, lampH: 6.25 },
    { x: -2.42, z: -84.00, side: -1, hasLamp: false, castShadow: false, hasTransformer: false, hasNTT: false, hasGuy: false, lampH: 6.20 },
    { x: -2.42, z: -108.0, side: -1, hasLamp: true,  castShadow: false, hasTransformer: false, hasNTT: false, hasGuy: false, lampH: 6.25 },
    { x: +2.46, z: -111.5, side: +1, hasLamp: false, castShadow: false, hasTransformer: true,  hasNTT: false, hasGuy: false, lampH: 6.25 },
    { x: +2.46, z: -135.0, side: +1, hasLamp: true,  castShadow: false, hasTransformer: false, hasNTT: false, hasGuy: false, lampH: 6.30 },
    { x: -2.42, z: -139.0, side: -1, hasLamp: true,  castShadow: false, hasTransformer: false, hasNTT: false, hasGuy: false, lampH: 6.30 },
    // Behind starting camera so authentic sagging cables cross right overhead!
    { x: -2.44, z: +10.50, side: -1, hasLamp: false, castShadow: false, hasTransformer: false, hasNTT: false, hasGuy: false, lampH: 6.15 },
    { x: +2.46, z: +9.00,  side: +1, hasLamp: true,  castShadow: false, hasTransformer: false, hasNTT: false, hasGuy: false, lampH: 6.15 }
  ];

  const streetlightPositions = [];

  // Pre-build reusable curved narrow metal pole-sign arc, TEPCO tag & reflective waist hazard collar!
  const signArcGeo = new THREE.CylinderGeometry(0.184, 0.194, 1.12, 12, 1, true, -0.58, 1.16);
  const tagArcGeo = new THREE.CylinderGeometry(0.175, 0.180, 0.42, 10, 1, true, -0.42, 0.84);
  const hazardCollarGeo = new THREE.CylinderGeometry(0.192, 0.196, 0.36, 18, 1, true);
  const strapRingGeo = new THREE.TorusGeometry(0.186, 0.0055, 6, 22);
  strapRingGeo.rotateX(Math.PI / 2);

  for (const spec of poleSpecs) {
    const pGroup = new THREE.Group();
    const baseY = Math.min(0.01, sampleRoadElevation(spec.x, spec.z));
    pGroup.position.set(spec.x, baseY, spec.z);
    const isNear = spec.z > -64 && spec.z < 14;

    // 1. Spun Precast Tapered Concrete Utility Pole (10.8m tall, 20cm base radius -> 11cm top radius)
    const poleH = 10.8;
    const poleMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.198, poleH, 18), poleConcreteMat);
    poleMesh.position.y = poleH * 0.5;
    poleMesh.castShadow = Math.abs(spec.z) < 44;
    poleMesh.receiveShadow = true;
    pGroup.add(poleMesh);

    // Sidewalk concrete collar ring + damp ground joint at pole base
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.235, 0.11, 16), poleConcreteMat);
    collar.position.y = 0.055;
    pGroup.add(collar);
    lighting.addContactShadow(spec.x, spec.z, 0.72, 0.72, 0.58);

    // Subtle concrete horizontal mold-joint rings & galvanized top rain cap
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.118, 0.06, 16), stepGalvMat);
    topCap.position.y = poleH + 0.02;
    pGroup.add(topCap);

    if (isNear) {
      for (const my of [2.8, 5.6, 8.4]) {
        const rAtY = THREE.MathUtils.lerp(0.198, 0.112, my / poleH);
        const moldSeam = new THREE.Mesh(new THREE.TorusGeometry(rAtY + 0.002, 0.004, 5, 18), stepGalvMat);
        moldSeam.rotation.x = Math.PI / 2;
        moldSeam.position.y = my;
        pGroup.add(moldSeam);
      }

      // 2. Narrow Curved Bolted Japanese Enamel Pole Sign Plate + Twin Stainless Strapping Bands!
      // Oriented toward approaching pedestrian/camera (+Z slightly angled toward road center!)
      const signRotY = spec.side === -1 ? 0.34 : -0.34;
      const signPlate = new THREE.Mesh(signArcGeo, poleSignMat);
      signPlate.position.y = 2.15;
      signPlate.rotation.y = signRotY;
      pGroup.add(signPlate);

      for (const by of [1.66, 2.64]) {
        const rB = THREE.MathUtils.lerp(0.198, 0.112, by / poleH);
        const band = new THREE.Mesh(strapRingGeo, bandStainlessMat);
        band.scale.setScalar((rB + 0.006) / 0.186);
        band.position.y = by;
        pGroup.add(band);
      }

      // 3. Authentic Yellow/Black TEPCO Identification Tag + Reflective Waist-Height Safety Hazard Collar!
      const tagPlate = new THREE.Mesh(tagArcGeo, tepcoTagMat);
      tagPlate.position.y = 3.08;
      tagPlate.rotation.y = spec.side === -1 ? 1.15 : -1.15;
      pGroup.add(tagPlate);

      // Iconic Tokyo narrow-alley reflective yellow/black "電柱注意" pole hazard sleeve at waist height!
      if (spec.z > -42) {
        const hazBand = new THREE.Mesh(hazardCollarGeo, hazardBandMat);
        hazBand.position.y = 1.18;
        hazBand.rotation.y = spec.side === -1 ? -Math.PI * 0.45 : Math.PI * 0.45;
        pGroup.add(hazBand);
        for (const hy of [1.00, 1.36]) {
          const rH = THREE.MathUtils.lerp(0.198, 0.112, hy / poleH);
          const hStrap = new THREE.Mesh(strapRingGeo, bandStainlessMat);
          hStrap.scale.setScalar((rH + 0.007) / 0.186);
          hStrap.position.y = hy;
          pGroup.add(hStrap);
        }
      }

      // 3B. Heavy Galvanized Steel Conduit Service Riser & Gooseneck Weatherhead on hero transformer poles!
      if (spec.hasTransformer && spec.z > -42) {
        const rw = assetManager.getModelPart('poles_and_bins', 'TEPCO_RiserWeatherhead');
        if (rw) {
          rw.position.set(spec.side * 0.175, 1.15, -0.08);
          rw.rotation.y = spec.side === -1 ? -Math.PI / 2 : Math.PI / 2;
          pGroup.add(rw);
        }
      }

      // 4. Vertical Green-Grey PVC Grounding Conduit Pipe running down the pole into the pavement!
      const gndAngle = spec.side === -1 ? -Math.PI * 0.65 : Math.PI * 0.65;
      const gndPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 5.4, 8), pvcGroundMat);
      gndPipe.position.set(Math.cos(gndAngle) * 0.195, 2.7, Math.sin(gndAngle) * 0.195);
      pGroup.add(gndPipe);
      for (const cy of [0.85, 2.10, 3.45, 4.80]) {
        const rC = THREE.MathUtils.lerp(0.198, 0.112, cy / poleH);
        const strap = new THREE.Mesh(strapRingGeo, bandStainlessMat);
        strap.scale.setScalar((rC + 0.007) / 0.186);
        strap.position.y = cy;
        pGroup.add(strap);
      }

      // 5. Staggered Galvanized Steel Climbing Step Bolts (足場ボルト — starting at 2.35m above pedestrian heads!)
      for (let sy = 2.35; sy < 8.4; sy += 0.44) {
        const dir = Math.round(sy * 2.2) % 2 === 0 ? 1 : -1;
        const rY = THREE.MathUtils.lerp(0.198, 0.112, sy / poleH);
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.16, 6), stepGalvMat);
        bolt.rotation.x = Math.PI / 2;
        bolt.position.set(0, sy, dir * (rY + 0.06));
        pGroup.add(bolt);
        // Upward boot-stop lip on tip of each step bolt!
        const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.032, 6), stepGalvMat);
        lip.position.set(0, sy + 0.015, dir * (rY + 0.135));
        pGroup.add(lip);
      }

      // 6. Optional Angled Braided-Steel Guy-Wire with Classic Yellow/Black Striped Pedestrian Guard!
      if (spec.hasGuy) {
        const gx = spec.side * 0.52;
        const gz = 1.65;
        const topP = new THREE.Vector3(0, 6.8, 0);
        const botP = new THREE.Vector3(gx, 0.0, gz);
        const guyCurve = new THREE.LineCurve3(topP, botP);
        const wireMesh = new THREE.Mesh(new THREE.TubeGeometry(guyCurve, 4, 0.006, 5, false), stepGalvMat);
        pGroup.add(wireMesh);

        // Striped yellow/black tubular pedestrian warning cover along bottom 2.2m of guy-wire!
        for (let s = 0; s < 8; s++) {
          const t0 = 0.68 + (s / 8) * 0.31;
          const t1 = 0.68 + ((s + 1) / 8) * 0.31;
          const p0 = guyCurve.getPoint(t0);
          const p1 = guyCurve.getPoint(t1);
          const segMesh = new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.LineCurve3(p0, p1), 2, 0.022, 8, false),
            s % 2 === 0 ? guyYellowMat : guyBlackMat
          );
          pGroup.add(segMesh);
        }
      }
    }

    // 7. Double-Tier Detailed Blender TEPCO Galvanized Steel Crossarms + Porcelain Dead-End Strain Insulators!
    for (const cy of [8.75, 9.75]) {
      const ca = assetManager.getModelPart('poles_and_bins', 'TEPCO_Crossarm')
        || assetManager.getModelPart('utility_pole_kit', 'Crossarm');
      if (ca) {
        ca.position.set(0, cy, 0);
        pGroup.add(ca);
      }
      if (isNear && spec.z > -42) {
        for (const dx of [-0.72, 0.72]) {
          const de = assetManager.getModelPart('poles_and_bins', 'TEPCO_DeadEndInsulator');
          if (de) {
            de.position.set(dx, cy + 0.02, 0.15);
            pGroup.add(de);
          }
        }
      }
    }

    // 8. Detailed Blender TEPCO Pole Transformer (with clamp bands, cooling fins, HV/LV bushings & curved jumper leads!)
    if (spec.hasTransformer) {
      const tf = assetManager.getModelPart('poles_and_bins', 'TEPCO_Transformer')
        || assetManager.getModelPart('utility_pole_kit', 'Transformer');
      if (tf) {
        tf.position.set(0, 7.45, 0);
        tf.rotation.y = spec.side === -1 ? -Math.PI * 0.35 : Math.PI * 0.65;
        pGroup.add(tf);
        if (Math.abs(spec.z) < 48) {
          worldScene.addAudioAnchor('transformer', new THREE.Vector3(spec.x, 7.4, spec.z));
        }
      }
    }

    // 9. Iconic Japanese NTT Fiber-Optic Splice Closure + Coiled Black Reserve Cable Loop + 3-Spool Wire Rack!
    if (spec.hasNTT) {
      const ntt = assetManager.getModelPart('poles_and_bins', 'NTT_TelecomHardware');
      if (ntt) {
        ntt.position.set(0, 5.15, 0);
        ntt.rotation.y = spec.side === -1 ? 0.25 : Math.PI - 0.25;
        pGroup.add(ntt);
      }
    }

    // 10. Detailed Blender Japanese LED Backstreet Streetlamp + Photocell Control Box + Strut!
    if (spec.hasLamp) {
      const sl = assetManager.getModelPart('poles_and_bins', 'TEPCO_Streetlamp')
        || assetManager.getModelPart('utility_pole_kit', 'Streetlamp');
      if (sl) {
        sl.position.set(0, spec.lampH, 0);
        if (spec.side === +1) sl.rotation.y = Math.PI;
        sl.traverse((ch) => {
          if (ch.isMesh && ch.material && (ch.material.name.includes('LampLED') || ch.material.name.includes('Lamp_Emissive'))) {
            ch.material = lampLensEmissive;
            ch.castShadow = false;
          }
        });
        pGroup.add(sl);

        const lx = spec.x + (spec.side === -1 ? 1.82 : -1.82);
        const ly = spec.lampH + 0.48;
        const lz = spec.z;
        streetlightPositions.push(new THREE.Vector3(lx, ly, lz));

        lighting.addStreetlight(lx, ly, lz, {
          color: 0xdceaff,
          intensity: spec.z > -75 ? 25.0 : 20.0,
          distance: 24.0,
          angle: Math.PI * 0.44,
          penumbra: 0.78,
          castShadow: spec.castShadow
        });
      }
    }

    worldScene.addCollider(spec.x - 0.26, spec.x + 0.26, spec.z - 0.26, spec.z + 0.26);
    group.add(pGroup);
  }

  // =========================================================================
  // AUTHENTIC TOKYO MULTI-LAYER OVERHEAD CATENARY CABLE SPAGHETTI NETWORK
  // =========================================================================
  function addCatenaryWire(pA, pB, sag, radius = 0.012, mat = cableMatThick, animated = false, hasMidSplice = false) {
    const segs = Math.abs(pA.z - pB.z) > 15 ? 16 : 12;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = THREE.MathUtils.lerp(pA.x, pB.x, t);
      const z = THREE.MathUtils.lerp(pA.z, pB.z, t);
      const sagY = 4.0 * sag * t * (1.0 - t);
      const y = THREE.MathUtils.lerp(pA.y, pB.y, t) - sagY;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 5, false), mat);
    mesh.castShadow = false;
    group.add(mesh);

    // Optional iconic mid-span black cylindrical NTT telecom splice box suspended right off the main cable!
    if (hasMidSplice) {
      const midP = curve.getPoint(0.28);
      const splice = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.38, 10), cableMatThick);
      splice.rotation.x = Math.PI / 2;
      splice.position.set(midP.x, midP.y - 0.04, midP.z);
      group.add(splice);
    }

    if (animated) {
      mesh.userData.noBatch = true;
      const phase = pA.z * 0.7 + pB.x * 1.1;
      const baseX = mesh.position.x;
      worldScene.updatables.push((t, wind) => {
        mesh.position.x = baseX + Math.sin(t * 1.85 + phase) * (0.007 + wind * 0.020);
      });
    }
    return mesh;
  }

  const leftPoles = poleSpecs.filter((p) => p.side === -1).sort((a, b) => b.z - a.z);
  const rightPoles = poleSpecs.filter((p) => p.side === +1).sort((a, b) => b.z - a.z);

  for (const sidePoles of [leftPoles, rightPoles]) {
    for (let i = 0; i < sidePoles.length - 1; i++) {
      const a = sidePoles[i];
      const b = sidePoles[i + 1];
      const span = Math.abs(a.z - b.z);
      const baseSag = Math.min(1.02, span * 0.030);

      // 3 taut 6.6kV high-voltage lines connecting top crossarm ceramic insulators (y = 9.90)
      for (const ox of [-0.76, 0.0, 0.76]) {
        addCatenaryWire(
          new THREE.Vector3(a.x + ox, 9.90, a.z),
          new THREE.Vector3(b.x + ox, 9.90, b.z),
          baseSag * 0.78, 0.011, cableMatThin
        );
      }
      // 3 lower crossarm secondary distribution wires (y = 8.90)
      for (const ox of [-0.62, 0.0, 0.62]) {
        addCatenaryWire(
          new THREE.Vector3(a.x + ox, 8.90, a.z),
          new THREE.Vector3(b.x + ox, 8.90, b.z),
          baseSag * 0.90, 0.012, cableMatThick
        );
      }
      // Thick bundled black NTT telecom/CATV trunks hanging lower (y = 6.95, 6.45, 5.40) + mid-span splice box!
      addCatenaryWire(
        new THREE.Vector3(a.x - a.side * 0.14, 6.95, a.z),
        new THREE.Vector3(b.x - b.side * 0.14, 6.95, b.z),
        baseSag * 1.15, 0.025, cableMatThick, false, i < 2
      );
      addCatenaryWire(
        new THREE.Vector3(a.x - a.side * 0.16, 6.38, a.z),
        new THREE.Vector3(b.x - b.side * 0.16, 6.38, b.z),
        baseSag * 1.24, 0.019, cableMatThick, i < 3
      );
      addCatenaryWire(
        new THREE.Vector3(a.x - a.side * 0.12, 5.25, a.z),
        new THREE.Vector3(b.x - b.side * 0.12, 5.25, b.z),
        baseSag * 1.32, 0.015, cableMatThin, i < 2
      );
    }
  }

  // Diagonal cross-street cables & multi-wire building service drops (signature Tokyo skyline tangle!)
  const crossLinks = [
    // Prominent foreground overhead sagging web right across the top of the reference view!
    [new THREE.Vector3(-2.42, 7.68, -11.35), new THREE.Vector3(2.48, 7.35, -10.35), 0.72, 0.023],
    [new THREE.Vector3(-2.42, 8.88, -11.35), new THREE.Vector3(2.48, 8.70, -10.35), 0.56, 0.014],
    [new THREE.Vector3(-2.42, 6.85, -11.35), new THREE.Vector3(2.48, 6.38, -10.35), 0.86, 0.016],
    [new THREE.Vector3(-2.42, 5.30, -11.35), new THREE.Vector3(2.48, 5.20, -10.35), 0.62, 0.011],
    // Multi-wire service drops branching from Left Pole #1 back into Ramen Shop, Shutter & 2nd-floor eaves!
    [new THREE.Vector3(-2.42, 6.65, -11.35), new THREE.Vector3(-3.36, 4.95, -4.40), 0.42, 0.011],
    [new THREE.Vector3(-2.42, 7.12, -11.35), new THREE.Vector3(-3.36, 5.88, -1.80), 0.55, 0.011],
    [new THREE.Vector3(-2.42, 6.10, -11.35), new THREE.Vector3(-3.36, 4.35, -7.20), 0.28, 0.010],
    [new THREE.Vector3(-2.42, 5.20, -11.35), new THREE.Vector3(-3.36, 3.85, -13.60), 0.25, 0.010],
    [new THREE.Vector3(2.48, 7.15, -10.35), new THREE.Vector3(3.36, 5.20, -3.50), 0.48, 0.011],
    [new THREE.Vector3(2.48, 5.30, -10.35), new THREE.Vector3(3.36, 4.10, -14.20), 0.34, 0.010],
    // Behind-camera cross-street cables
    [new THREE.Vector3(-2.44, 7.20, 10.5), new THREE.Vector3(2.46, 6.90, 9.0), 0.68, 0.018],
    [new THREE.Vector3(-2.44, 6.55, 10.5), new THREE.Vector3(-3.36, 5.30, 1.40), 0.45, 0.011],
    // Midground & distant cross-street cables
    [new THREE.Vector3(-2.42, 7.40, -34.5), new THREE.Vector3(2.46, 7.20, -31.5), 0.65, 0.020],
    [new THREE.Vector3(-2.42, 8.75, -34.5), new THREE.Vector3(2.46, 8.65, -31.5), 0.52, 0.013],
    [new THREE.Vector3(-2.42, 6.60, -34.5), new THREE.Vector3(-3.36, 4.80, -25.0), 0.42, 0.010],
    [new THREE.Vector3(-2.42, 7.50, -55.0), new THREE.Vector3(2.46, 7.30, -58.5), 0.68, 0.020],
    [new THREE.Vector3(-2.42, 7.35, -84.0), new THREE.Vector3(2.46, 7.25, -80.5), 0.65, 0.019],
    [new THREE.Vector3(-2.42, 7.50, -108.0), new THREE.Vector3(2.46, 7.40, -111.5), 0.66, 0.018],
    [new THREE.Vector3(-2.42, 7.50, -139.0), new THREE.Vector3(2.46, 7.35, -135.0), 0.68, 0.018]
  ];

  crossLinks.forEach(([a, b, sag, r], idx) => {
    addCatenaryWire(a, b, sag, r, r > 0.015 ? cableMatThick : cableMatThin, idx < 6);
  });

  scene.add(group);
  return { group, streetlightPositions };
}
