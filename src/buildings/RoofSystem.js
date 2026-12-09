import * as THREE from 'three/webgpu';

/**
 * RoofSystem — Believable 3D Japanese Rooftop Construction (Section 24)
 * Builds beveled concrete roof parapets with galvanized metal cap flashing, recessed waterproof
 * roofing membranes, rooftop stair-access penthouses, FRP water tanks, Yagi TV antennas,
 * and registers exact roof shelters so GPU rain NEVER penetrates buildings!
 */
export class RoofSystem {
  constructor(worldScene, archLib) {
    this.world = worldScene;
    this.lib = archLib;
  }

  buildRoof(parent, { side, facadeX, depth, zMin, zMax, height, wallMat, hasWaterTank = false, hasAntenna = false, hasPenthouse = false }) {
    const len = zMax - zMin;
    const zMid = (zMin + zMax) * 0.5;
    const centerX = facadeX + side * (depth * 0.5);

    // Recessed waterproof asphalt-membrane flat roof deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(depth - 0.36, 0.16, len - 0.36), this.lib.materials.roofMembrane);
    deck.position.set(centerX, height - 0.04, zMid);
    parent.add(deck);

    // 4-sided raised concrete parapet walls (0.58m tall) with dark metal coping cap flashing!
    const parH = 0.58;
    const parT = 0.24;
    const parY = height + parH * 0.5;

    // Street-facing & back parapets
    for (const px of [facadeX + side * (parT * 0.5), facadeX + side * (depth - parT * 0.5)]) {
      const pWall = new THREE.Mesh(new THREE.BoxGeometry(parT, parH, len), wallMat);
      pWall.position.set(px, parY, zMid);
      pWall.castShadow = true;
      parent.add(pWall);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(parT + 0.06, 0.06, len + 0.04), this.lib.materials.darkMetal);
      cap.position.set(px, height + parH + 0.03, zMid);
      parent.add(cap);
    }
    // Side parapets
    for (const pz of [zMin + parT * 0.5, zMax - parT * 0.5]) {
      const sWall = new THREE.Mesh(new THREE.BoxGeometry(depth, parH, parT), wallMat);
      sWall.position.set(centerX, parY, pz);
      parent.add(sWall);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(depth + 0.04, 0.06, parT + 0.06), this.lib.materials.darkMetal);
      cap.position.set(centerX, height + parH + 0.03, pz);
      parent.add(cap);
    }

    // Rooftop stair penthouse structure (adds rich authentic Tokyo skyline silhouette!)
    if (hasPenthouse && len > 4.8) {
      const ph = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.25, 2.4), this.lib.materials.darkConcrete);
      ph.position.set(facadeX + side * 3.4, height + 1.12, zMid + 0.4);
      parent.add(ph);
      const phCap = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 2.6), this.lib.materials.darkMetal);
      phCap.position.set(facadeX + side * 3.4, height + 2.28, zMid + 0.4);
      parent.add(phCap);
    }

    // Iconic Japanese square-panel FRP rooftop water tank (受水槽)!
    if (hasWaterTank) {
      const wt = this.lib.cloneArchPart('RoofWaterTank');
      if (wt) {
        wt.position.set(facadeX + side * 2.3, height + 0.04, zMid - len * 0.18);
        parent.add(wt);
      }
    }

    // Classic Japanese rooftop aluminum Yagi VHF/UHF TV antenna mast!
    if (hasAntenna) {
      const ya = this.lib.cloneArchPart('YagiAntenna');
      if (ya) {
        ya.position.set(facadeX + side * 1.15, height + 0.04, zMid + len * 0.22);
        ya.rotation.y = side * 0.4;
        parent.add(ya);
      }
    }

    // Register full 3D roof volume in GPU rain shelter heightmap so rain NEVER falls through roofs!
    const minX = Math.min(facadeX, facadeX + side * depth);
    const maxX = Math.max(facadeX, facadeX + side * depth);
    this.world.addShelter(minX, maxX, zMin, zMax, height + parH);
  }
}
