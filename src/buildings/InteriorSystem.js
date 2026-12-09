import * as THREE from 'three/webgpu';

/**
 * InteriorSystem — Genuine 3D Recessed Residential & Commercial Interiors (Sections 11 & 15)
 *
 * Instead of flat glowing rectangles painted onto walls:
 *  - Upper residential windows look into real 1.5m-deep 3D room cavities with ceiling light falloff,
 *    pleated curtains / venetian blinds, subtle bookshelf/table silhouettes, and 5 distinct occupancy states
 *    (dark, warm tungsten lamp, cool fluorescent, TV glow with organic subtle modulation, closed curtains)!
 *  - Visible ground-floor Hero Ramen Shop, Traditional Yakitori Izakaya, Bar & Corner Convenience Store
 *    contain actual 3D interior architecture, counters, stools, shelves, bottles, bowls, hanging pendants & lighting!
 */
export class InteriorSystem {
  constructor(worldScene, assetManager, archLib) {
    this.world = worldScene;
    this.assets = assetManager;
    this.lib = archLib;

    this._mats = {
      darkRoomWall: new THREE.MeshStandardMaterial({ color: 0x101318, roughness: 0.92 }),
      warmRoomWall: new THREE.MeshStandardMaterial({ color: 0x7c6852, roughness: 0.88, emissive: 0x5c3614, emissiveIntensity: 0.55 }),
      coolRoomWall: new THREE.MeshStandardMaterial({ color: 0x747e88, roughness: 0.86, emissive: 0x304254, emissiveIntensity: 0.45 }),
      curtainBeige: new THREE.MeshStandardMaterial({ color: 0x867a68, roughness: 0.92, side: THREE.DoubleSide }),
      curtainWarmLit: new THREE.MeshStandardMaterial({ color: 0xaa9272, roughness: 0.90, emissive: 0x8a5828, emissiveIntensity: 0.48, side: THREE.DoubleSide }),
      blindSlats: new THREE.MeshStandardMaterial({ color: 0x929496, roughness: 0.65 }),
      furnitureDark: new THREE.MeshStandardMaterial({ color: 0x221b16, roughness: 0.78 }),
      lampWarm: new THREE.MeshStandardMaterial({ color: 0xfff0d2, emissive: 0xffb85e, emissiveIntensity: 3.2 }),
      lampCool: new THREE.MeshStandardMaterial({ color: 0xeaf4ff, emissive: 0xcce4ff, emissiveIntensity: 2.6 }),
      interiorPlaster: new THREE.MeshStandardMaterial({ color: 0xc4ad8c, roughness: 0.86 }),
      interiorTileFloor: new THREE.MeshStandardMaterial({ color: 0x35302b, roughness: 0.52 })
    };
  }

  /**
   * Builds a genuine 3D recessed apartment/office interior room cavity directly behind a window opening!
   * Built in local window space where opening faces +Z (front) and room extends into -Z (depth = 1.45m).
   */
  createWindowRoomBox(width, height, occupancy = 'dark', seed = 0) {
    const room = new THREE.Group();
    const depth = 1.45;

    const wallMat = occupancy === 'warm'
      ? this._mats.warmRoomWall
      : (occupancy === 'cool' ? this._mats.coolRoomWall : this._mats.darkRoomWall);

    // Back wall, ceiling, floor, left & right return walls creating genuine parallax depth!
    const back = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.25, height + 0.25), wallMat);
    back.position.set(0, 0, -depth);
    room.add(back);

    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.25, depth), wallMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, height * 0.5 + 0.08, -depth * 0.5);
    room.add(ceil);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.25, depth), this._mats.darkRoomWall);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -height * 0.5 - 0.08, -depth * 0.5);
    room.add(floor);

    for (const sx of [-1, 1]) {
      const sideW = new THREE.Mesh(new THREE.PlaneGeometry(depth, height + 0.25), wallMat);
      sideW.rotation.y = -sx * Math.PI / 2;
      sideW.position.set(sx * (width * 0.5 + 0.12), 0, -depth * 0.5);
      room.add(sideW);
    }

    // Interior curtains or venetian blinds seated just behind the sliding window glass (-0.28m)
    if (occupancy === 'curtainWarm' || occupancy === 'warm' || occupancy === 'dark') {
      const curtMat = occupancy === 'curtainWarm' ? this._mats.curtainWarmLit : this._mats.curtainBeige;
      const openFrac = occupancy === 'curtainWarm' ? 0.46 : (0.24 + (seed % 3) * 0.08);
      const cw = width * openFrac;
      for (const sx of [-1, 1]) {
        const cMesh = new THREE.Mesh(new THREE.BoxGeometry(cw, height - 0.06, 0.04), curtMat);
        cMesh.position.set(sx * (width * 0.5 - cw * 0.5), 0, -0.26);
        room.add(cMesh);
      }
    } else if (occupancy === 'cool') {
      // Half-lowered horizontal venetian blinds
      for (let i = 0; i < 6; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(width - 0.08, 0.035, 0.02), this._mats.blindSlats);
        slat.position.set(0, height * 0.42 - i * 0.085, -0.25);
        slat.rotation.x = 0.25;
        room.add(slat);
      }
    }

    // Realistic interior silhouettes & ceiling light fixtures (visible when looking up into lit rooms!)
    if (occupancy === 'warm' || occupancy === 'cool') {
      const fixture = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.24, 0.08, 12),
        occupancy === 'warm' ? this._mats.lampWarm : this._mats.lampCool
      );
      fixture.position.set(0, height * 0.42, -depth * 0.55);
      room.add(fixture);

      // Bookshelf / cabinet silhouette against interior back wall
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(width * 0.42, height * 0.65, 0.28), this._mats.furnitureDark);
      shelf.position.set(((seed % 2) === 0 ? -1 : 1) * width * 0.22, -height * 0.16, -depth + 0.18);
      room.add(shelf);
    } else if (occupancy === 'tv') {
      // Subtle animated flickering muted blue-white television light inside an otherwise dark apartment!
      const tvMat = new THREE.MeshStandardMaterial({
        color: 0x3a526e,
        emissive: 0x5c84b2,
        emissiveIntensity: 0.75,
        roughness: 0.4
      });
      const tvGlowWall = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.85, height * 0.75), tvMat);
      tvGlowWall.position.set(0, 0, -depth + 0.04);
      room.add(tvGlowWall);
      this.world.updatables.push((t) => {
        tvMat.emissiveIntensity = 0.55 + Math.sin(t * 1.7 + seed) * 0.18 + Math.sin(t * 4.3 + seed * 2.1) * 0.10;
      });
    }

    return room;
  }

  /**
   * Builds the complete walk-up 3D interior of the Hero Ramen Restaurant ("中華そば 暁")
   * with wooden L-counter, 5 Blender bar stools, ceramic ramen bowls + chopsticks, sake shelves,
   * stainless steel kitchen table & exhaust hood, steaming stockpot, hanging enamel pendant lamps,
   * wooden menu plaques, and subtle chef silhouette activity!
   */
  buildHeroRamenInterior(parent, { facadeX = -3.35, zStart = -2.2, zEnd = -6.6 }) {
    const g = new THREE.Group();
    g.name = 'HeroRamenInterior3D';
    const zMid = (zStart + zEnd) * 0.5;
    const len = Math.abs(zStart - zEnd);

    const darkW = this.lib.materials.darkWood;
    const warmW = this.lib.materials.warmWood;
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x8e9398, roughness: 0.34, metalness: 0.82 });

    // Floor, timber ceiling, plaster back & side walls
    const floor = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.08, len), this._mats.interiorTileFloor);
    floor.position.set(facadeX - 2.3, 0.02, zMid);
    floor.receiveShadow = true;
    g.add(floor);

    const ceil = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, len), darkW);
    ceil.position.set(facadeX - 2.3, 3.02, zMid);
    g.add(ceil);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.0, len), this._mats.interiorPlaster);
    backWall.position.set(facadeX - 4.42, 1.52, zMid);
    backWall.receiveShadow = true;
    g.add(backWall);

    for (const wz of [zStart - 0.08, zEnd + 0.08]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.0, 0.16), this._mats.interiorPlaster);
      sw.position.set(facadeX - 2.25, 1.52, wz);
      g.add(sw);
    }

    // Wooden ramen bar counter + raised serving lip + condiment caddies
    const counterBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.88, 3.4), darkW);
    counterBase.position.set(facadeX - 2.02, 0.46, zMid);
    counterBase.castShadow = true;
    counterBase.receiveShadow = true;
    g.add(counterBase);

    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.068, 3.5), warmW);
    counterTop.position.set(facadeX - 1.98, 0.92, zMid);
    counterTop.receiveShadow = true;
    g.add(counterTop);

    const serveLip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 3.45), warmW);
    serveLip.position.set(facadeX - 2.30, 1.03, zMid);
    g.add(serveLip);

    // Kitchen prep table, commercial steel exhaust hood, steaming soup stockpot & refrigerator
    const prep = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.86, 3.2), steelMat);
    prep.position.set(facadeX - 3.82, 0.45, zMid);
    g.add(prep);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.58, 2.3), steelMat);
    hood.position.set(facadeX - 3.78, 2.48, zMid - 0.25);
    g.add(hood);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.20, 0.40, 18), steelMat);
    pot.position.set(facadeX - 3.72, 1.08, zMid - 0.30);
    g.add(pot);
    const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.85, 0.72), steelMat);
    fridge.position.set(facadeX - 3.86, 0.96, zStart - 0.52);
    g.add(fridge);

    // Traditional wooden vertical menu plaques along the back kitchen wall
    const stripMat = new THREE.MeshStandardMaterial({ color: 0xdec89c, roughness: 0.72 });
    for (let i = 0; i < 8; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.50, 0.15), stripMat);
      st.position.set(facadeX - 4.30, 2.08, zStart - 0.75 - i * 0.38);
      g.add(st);
    }

    // Back wall sake bottle shelf + Blender 3D Sake Bottles
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 1.5), warmW);
    shelf.position.set(facadeX - 4.18, 1.52, zMid + 0.8);
    g.add(shelf);
    for (let i = 0; i < 5; i++) {
      const sb = this.assets.getModelPart('ramen_interior_kit', 'SakeBottle');
      if (sb) {
        sb.position.set(facadeX - 4.18, 1.54, zMid + 1.25 - i * 0.22);
        g.add(sb);
      }
    }

    // 5 Blender Wooden Bar Stools + 3 Ceramic Ramen Bowls with Chopsticks + Hanging Enamel Pendants!
    for (let i = 0; i < 5; i++) {
      const stool = this.assets.getModelPart('ramen_interior_kit', 'BarStool');
      if (stool) {
        stool.position.set(facadeX - 1.32, 0.06, zStart - 0.95 - i * 0.62);
        stool.rotation.y = i * 0.45;
        g.add(stool);
      }
    }
    for (const bz of [zMid + 0.95, zMid - 0.05, zMid - 0.85]) {
      const bowl = this.assets.getModelPart('ramen_interior_kit', 'RamenBowl');
      if (bowl) {
        bowl.position.set(facadeX - 1.92, 0.955, bz);
        bowl.rotation.y = bz * 1.2;
        g.add(bowl);
      }
    }
    for (const lz of [zMid + 1.15, zMid, zMid - 1.15]) {
      const pl = this.assets.getModelPart('ramen_interior_kit', 'PendantLamp');
      if (pl) {
        pl.position.set(facadeX - 1.95, 2.28, lz);
        pl.traverse((ch) => {
          if (ch.isMesh && ch.material && ch.material.name.includes('Globe')) {
            ch.material = this._mats.lampWarm;
          }
        });
        g.add(pl);
      }
    }

    // Restrained warm chef silhouette preparing noodles behind the counter
    const chef = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.18, 0.68, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e1814, roughness: 0.85 })
    );
    chef.position.set(facadeX - 3.0, 1.18, zMid);
    chef.userData.noBatch = true;
    g.add(chef);
    this.world.updatables.push((t) => {
      chef.position.z = zMid + Math.sin(t * 0.40) * 0.82;
      chef.position.y = 1.18 + Math.abs(Math.sin(t * 1.05)) * 0.025;
    });

    parent.add(g);
    return g;
  }

  /**
   * Builds a visible 3D interior behind the Midground Yakitori Izakaya ("とり八") & Neighborhood Shops!
   */
  buildShopInterior3D(parent, { side = -1, facadeX, zCenter, width, style = 'izakaya' }) {
    const g = new THREE.Group();
    const inward = -side; // points toward road
    const depth = 3.2;
    const cx = facadeX - inward * (depth * 0.5);

    const isCool = style === 'liquor';
    const wallMat = isCool ? this._mats.coolRoomWall : this._mats.warmRoomWall;

    const back = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.3, 2.75), wallMat);
    back.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    back.position.set(facadeX - inward * depth, 1.42, zCenter);
    g.add(back);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(depth, 0.08, width - 0.2), this._mats.interiorTileFloor);
    floor.position.set(cx, 0.02, zCenter);
    g.add(floor);

    if (style === 'izakaya' || style === 'bar') {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.92, width - 1.2), this.lib.materials.darkWood);
      counter.position.set(facadeX - inward * 1.85, 0.48, zCenter);
      g.add(counter);

      // Row of Sake / Whisky bottles glowing warmly along interior bar shelf
      for (let i = 0; i < 6; i++) {
        const sb = this.assets.getModelPart('ramen_interior_kit', 'SakeBottle');
        if (sb) {
          sb.position.set(facadeX - inward * 2.85, 1.32, zCenter - 0.95 + i * 0.36);
          g.add(sb);
        }
      }
      // 3 wooden bar stools inside
      for (let i = -1; i <= 1; i++) {
        const stool = this.assets.getModelPart('ramen_interior_kit', 'BarStool');
        if (stool) {
          stool.position.set(facadeX - inward * 1.15, 0.06, zCenter + i * 0.78);
          g.add(stool);
        }
      }
      // 2 warm hanging pendants
      for (const dz of [-0.9, 0.9]) {
        const pl = this.assets.getModelPart('ramen_interior_kit', 'PendantLamp');
        if (pl) {
          pl.position.set(facadeX - inward * 1.75, 2.25, zCenter + dz);
          pl.traverse((c) => {
            if (c.isMesh && c.material && c.material.name.includes('Globe')) c.material = this._mats.lampWarm;
          });
          g.add(pl);
        }
      }
    } else if (style === 'liquor') {
      // Convenience / liquor store stocked shelves & glowing cool-white ceiling fluorescent strip!
      const shelfMat = new THREE.MeshStandardMaterial({ color: 0xd0d4d8, roughness: 0.55 });
      for (let s = 0; s < 3; s++) {
        const aisle = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.45, width - 1.4), shelfMat);
        aisle.position.set(facadeX - inward * (1.2 + s * 0.8), 0.76, zCenter);
        g.add(aisle);
      }
      const tube = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, width - 1.2), this._mats.lampCool);
      tube.position.set(facadeX - inward * 1.25, 2.58, zCenter);
      g.add(tube);
    }

    parent.add(g);
    return g;
  }
}
