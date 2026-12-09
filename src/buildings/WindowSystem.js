import * as THREE from 'three/webgpu';

/**
 * WindowSystem — Genuine 3D Wall Openings (20cm Wall Thickness) + Recessed Blender Windows + 3D Interiors!
 *
 * For hero & midground buildings (|z| < 58m), NEVER pastes windows on top of flat boxes:
 * Constructs each upper floor's street-facing wall from structural spandrels (below sill & above lintel)
 * and vertical concrete/plaster piers framing REAL rectangular openings, then seats beveled Blender
 * WindowSlidingAlum / WindowWoodenShowa / WindowSmallVent assemblies + real 1.45m deep 3D interior room boxes
 * directly inside the physical openings!
 */
export class WindowSystem {
  constructor(archLib, interiorSystem) {
    this.lib = archLib;
    this.interiors = interiorSystem;
  }

  /**
   * Builds a perforated 3D street-facing exterior wall band with REAL recessed window cutouts!
   * Wall extends along Z from [zMin .. zMax] and along Y from [yBot .. yTop], thickness = 0.22m.
   * Each window spec: { z, w, h, kind: 'alum'|'wood'|'vent', occupancy: 'dark'|'warm'|'cool'|'tv'|'curtainWarm', hasGrille, hasBalcony }
   */
  buildPerforatedWallBand(parent, {
    side,
    facadeX,
    zMin,
    zMax,
    yBot,
    yTop,
    wallMat,
    windows = [],
    detailedRooms = true
  }) {
    const g = new THREE.Group();
    const inward = -side; // points toward road (+1 on left buildings, -1 on right buildings)
    const wallThick = 0.22;
    const wallCenterX = facadeX - inward * (wallThick * 0.5);
    const bandH = yTop - yBot;
    const len = zMax - zMin;

    // Sort windows ascending by Z so we construct vertical piers cleanly between openings!
    const sorted = [...windows]
      .filter((w) => w.z - w.w * 0.5 > zMin + 0.14 && w.z + w.w * 0.5 < zMax - 0.14)
      .sort((a, b) => a.z - b.z);

    if (sorted.length === 0) {
      const solid = new THREE.Mesh(new THREE.BoxGeometry(wallThick, bandH, len), wallMat);
      solid.position.set(wallCenterX, (yBot + yTop) * 0.5, (zMin + zMax) * 0.5);
      solid.castShadow = true;
      solid.receiveShadow = true;
      g.add(solid);
      parent.add(g);
      return g;
    }

    let zCursor = zMin;

    sorted.forEach((win, idx) => {
      const wZ0 = win.z - win.w * 0.5;
      const wZ1 = win.z + win.w * 0.5;
      const winY = win.y !== undefined ? win.y : (yBot + bandH * 0.52);
      const wY0 = Math.max(yBot + 0.15, winY - win.h * 0.5);
      const wY1 = Math.min(yTop - 0.15, winY + win.h * 0.5);
      const actualH = wY1 - wY0;
      const actualY = (wY0 + wY1) * 0.5;

      // 1. Solid vertical pier to the left (smaller Z) of this window opening
      const pierLen = wZ0 - zCursor;
      if (pierLen > 0.02) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(wallThick, bandH, pierLen), wallMat);
        pier.position.set(wallCenterX, (yBot + yTop) * 0.5, zCursor + pierLen * 0.5);
        pier.castShadow = true;
        pier.receiveShadow = true;
        g.add(pier);
      }

      // 2. Lower wall spandrel panel directly beneath window opening
      const botH = wY0 - yBot;
      if (botH > 0.02) {
        const spBot = new THREE.Mesh(new THREE.BoxGeometry(wallThick, botH, win.w), wallMat);
        spBot.position.set(wallCenterX, yBot + botH * 0.5, win.z);
        spBot.castShadow = true;
        spBot.receiveShadow = true;
        g.add(spBot);
      }

      // 3. Upper wall lintel header panel directly above window opening
      const topH = yTop - wY1;
      if (topH > 0.02) {
        const spTop = new THREE.Mesh(new THREE.BoxGeometry(wallThick, topH, win.w), wallMat);
        spTop.position.set(wallCenterX, wY1 + topH * 0.5, win.z);
        spTop.castShadow = true;
        spTop.receiveShadow = true;
        g.add(spTop);
      }

      // 4. Seat beveled Blender 3D Window Assembly DIRECTLY inside the physical 20cm wall opening!
      const partName = win.kind === 'wood'
        ? 'WindowWoodenShowa'
        : (win.kind === 'vent' ? 'WindowSmallVent' : 'WindowSlidingAlum');
      const baseDims = win.kind === 'wood'
        ? { w: 1.42, h: 1.24 }
        : (win.kind === 'vent' ? { w: 0.60, h: 0.68 } : { w: 1.68, h: 1.38 });

      const winObj = this.lib.cloneArchPart(partName, {
        glassVariant: win.kind === 'vent' ? 'frosted' : 'clear'
      });
      if (winObj) {
        winObj.scale.set(win.w / baseDims.w, actualH / baseDims.h, 1.0);
        // Architecture kit faces +Z in glTF; rotate +PI/2 for Left buildings (facing +X) or -PI/2 for Right (facing -X)!
        winObj.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        winObj.position.set(facadeX, actualY, win.z);
        g.add(winObj);
      }

      // 5. Real 1.45m deep 3D interior room box seated behind the window opening!
      if (detailedRooms) {
        const room = this.interiors.createWindowRoomBox(win.w, actualH, win.occupancy || 'dark', idx + Math.round(Math.abs(win.z)));
        room.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        room.position.set(facadeX - inward * 0.16, actualY, win.z);
        g.add(room);
      }

      // 6. Optional tucked black iron window safety grille (classic 2nd-floor Tokyo railing!)
      if (win.hasGrille && !win.hasBalcony) {
        const railH = actualH * 0.42;
        const railY = wY0 + railH * 0.5 + 0.04;
        const rx = facadeX + inward * 0.045;
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, win.w + 0.04), this.lib.materials.darkMetal);
        topBar.position.set(rx, railY + railH * 0.5, win.z);
        g.add(topBar);
        const botBar = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, win.w + 0.04), this.lib.materials.darkMetal);
        botBar.position.set(rx, railY - railH * 0.5, win.z);
        g.add(botBar);
        const count = Math.max(6, Math.round(win.w / 0.13));
        for (let b = 0; b <= count; b++) {
          const bz = win.z - win.w * 0.48 + (b / count) * (win.w * 0.96);
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, railH, 6), this.lib.materials.darkMetal);
          bar.position.set(rx, railY, bz);
          g.add(bar);
        }
      }

      // 7. Optional cantilevered Japanese Concrete Balcony + Metal Railings + Laundry Pole!
      if (win.hasBalcony) {
        const bal = this.lib.cloneArchPart('BalconyJapanese');
        if (bal) {
          bal.scale.set(Math.max(0.85, (win.w + 0.45) / 2.35), 1.0, 1.0);
          bal.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
          bal.position.set(facadeX, yBot + 0.06, win.z);
          g.add(bal);
        }
      }

      zCursor = wZ1;
    });

    // Final solid vertical pier to the right (larger Z) of the last window
    const remLen = zMax - zCursor;
    if (remLen > 0.02) {
      const endPier = new THREE.Mesh(new THREE.BoxGeometry(wallThick, bandH, remLen), wallMat);
      endPier.position.set(wallCenterX, (yBot + yTop) * 0.5, zCursor + remLen * 0.5);
      endPier.castShadow = true;
      endPier.receiveShadow = true;
      g.add(endPier);
    }

    parent.add(g);
    return g;
  }
}
