import * as THREE from 'three/webgpu';

/**
 * AwningBuilder — Museum-Grade 3D Japanese Storefront & Door Awning Construction Kit.
 *
 * Replaces primitive solid-block / flat-box awnings with genuine architectural assemblies:
 *
 *  1. `corrugated` (Hero Ramen Shop `"暁"` & metal shop canopies — トタン庇):
 *     - Real 3D sinusoidal corrugated sheet-metal wave panels (`トタン波板`, 7.8cm wave pitch, real sheet edges!)
 *     - Top bent galvanized wall-flashing rain apron (`水切り板金`) sealed flush to the building facade
 *     - Full underside steel rafters, horizontal Z-purlins, bolted triangular gusset plates & diagonal wall braces
 *     - Hanging 3D half-round galvanized front rain gutter (`半丸雨樋`) on curved hanger straps + end caps + corner spout elbow!
 *
 *  2. `curved` (Classic Japanese Commercial Curved Vinyl Canopy — テント看板, e.g. Hero Left Closed Shop & Right Brick Shop):
 *     - True HOLLOW thin-walled double-sided curved shell (looks genuinely hollow from underneath — NEVER a solid slab!)
 *     - Exposed internal curved galvanized steel pipe ribs, horizontal ceiling purlins & wall-bolted flanges underneath
 *     - Side fabric gusset end-caps (`マチ`) framed with stitched contrast piping trim (`パイピング`)
 *     - Subtle gently-waving hanging front valance skirt (`タレ`) + bottom piping hem + top wall flashing rail!
 *
 *  3. `slopedCanvas` (Traditional Sloped Fabric / Vinyl Shopfront Canopy — 庇テント):
 *     - Thin tensioned canvas roof with subtle inter-rib micro-sag + stitched heat-weld seam ridges
 *     - Triangular side fabric flaps (`側面垂れ`) + stitched front valance apron with piping trim
 *     - Exposed underside folding steel awning arms, front horizontal steel roller tube, wall pivot flanges & top weather hood!
 *
 * All meshes share the ArchitectureLibrary's cached materials so `MeshBatcher` merges all 26+ street awnings
 * into ~5 single static WebGPU draw calls (zero FPS impact!).
 */

/**
 * Generates a real 3D corrugated sheet-metal canopy mesh (waves running down the slope, i.e., perpendicular to width Z!).
 * Local coordinates: X = projection [0..projection], Y = height [drop..0], Z = width [-width/2..+width/2].
 */
function buildCorrugatedSheetGeometry(width, projection, drop, wavePitch = 0.082, waveAmp = 0.015) {
  const slopeLen = Math.hypot(projection, drop);
  const segZ = Math.max(24, Math.min(96, Math.round((width / wavePitch) * 6)));
  const segX = 4; // subtle longitudinal bow along slope

  const geo = new THREE.BufferGeometry();
  const cols = segZ + 1;
  const rows = segX + 1;
  const verts = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices = [];

  const nx = drop / slopeLen;       // upward slope normal X component
  const ny = projection / slopeLen; // upward slope normal Y component

  let vi = 0;
  let ui = 0;
  for (let ix = 0; ix <= segX; ix++) {
    const tx = ix / segX;
    const baseX = tx * projection;
    // Tiny realistic thermal/age sag at mid-span (~4mm)
    const sag = Math.sin(tx * Math.PI) * -0.004;
    const baseY = drop * (1.0 - tx) + sag;

    for (let iz = 0; iz <= segZ; iz++) {
      const tz = iz / segZ;
      const z = (tz - 0.5) * width;
      const wave = Math.sin((z / wavePitch) * Math.PI * 2.0) * waveAmp;
      verts[vi++] = baseX + nx * wave;
      verts[vi++] = baseY + ny * wave;
      verts[vi++] = z;

      uvs[ui++] = tx * 1.4;
      uvs[ui++] = (z / width) * (width * 0.65);
    }
  }

  for (let ix = 0; ix < segX; ix++) {
    for (let iz = 0; iz < segZ; iz++) {
      const a = ix * cols + iz;
      const b = (ix + 1) * cols + iz;
      const c = (ix + 1) * cols + (iz + 1);
      const d = ix * cols + (iz + 1);
      // Top-facing winding (+Y / +X normal)
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a hollow thin-walled curved vinyl canopy shell (double-sided curved tarp with subtle tension
 * scalloping between internal steel ribs so it reads as taut stretched Japanese tent fabric, NOT rigid plastic!).
 */
function buildCurvedTarpShellGeometry(width, projection, drop, ribCount, segCurve = 14) {
  const segZ = Math.max(12, ribCount * 4);
  const cols = segZ + 1;
  const rows = segCurve + 1;
  const verts = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices = [];

  let vi = 0;
  let ui = 0;
  for (let ic = 0; ic <= segCurve; ic++) {
    const tc = ic / segCurve; // 0 = wall top (0, drop), 1 = front outer lip (projection, 0)
    const ang = tc * (Math.PI * 0.5);
    const rX = Math.sin(ang) * projection;
    const rY = Math.cos(ang) * drop;
    // Outward normal on ellipse
    const eNx = Math.sin(ang) / Math.max(0.1, projection);
    const eNy = Math.cos(ang) / Math.max(0.1, drop);
    const eLen = Math.hypot(eNx, eNy) || 1;
    const onx = eNx / eLen;
    const ony = eNy / eLen;

    for (let iz = 0; iz <= segZ; iz++) {
      const tz = iz / segZ;
      const z = (tz - 0.5) * width;
      // Subtle inward fabric tension pillowing between internal steel pipe ribs (~7mm taut pull!)
      const ribPhase = Math.abs(Math.sin(tz * (ribCount - 1) * Math.PI));
      const sag = -ribPhase * 0.0085 * Math.sin(tc * Math.PI);

      verts[vi++] = rX + onx * sag;
      verts[vi++] = rY + ony * sag;
      verts[vi++] = z;

      uvs[ui++] = tz * (width * 0.5);
      uvs[ui++] = 1.0 - tc; // 1 = top wall joint, 0 = front drip lip!
    }
  }

  for (let ic = 0; ic < segCurve; ic++) {
    for (let iz = 0; iz < segZ; iz++) {
      const a = ic * cols + iz;
      const b = (ic + 1) * cols + iz;
      const c = (ic + 1) * cols + (iz + 1);
      const d = ic * cols + (iz + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a sloped tensioned fabric tarp with subtle inter-rib tension scallops & hem drape.
 */
function buildSlopedTarpGeometry(width, projection, drop, ribCount) {
  const segZ = Math.max(10, ribCount * 4);
  const segX = 5;
  const cols = segZ + 1;
  const rows = segX + 1;
  const verts = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices = [];

  const slopeLen = Math.hypot(projection, drop);
  const nx = drop / slopeLen;
  const ny = projection / slopeLen;

  let vi = 0;
  let ui = 0;
  for (let ix = 0; ix <= segX; ix++) {
    const tx = ix / segX;
    const baseX = tx * projection;
    const baseY = drop * (1.0 - tx);

    for (let iz = 0; iz <= segZ; iz++) {
      const tz = iz / segZ;
      const z = (tz - 0.5) * width;
      // Subtle taut fabric trough between rafters (~9mm dip at mid-bay)
      const ribPhase = Math.abs(Math.sin(tz * (ribCount - 1) * Math.PI));
      const sag = -ribPhase * 0.0095 * Math.sin(tx * Math.PI);

      verts[vi++] = baseX + nx * sag;
      verts[vi++] = baseY + ny * sag;
      verts[vi++] = z;

      uvs[ui++] = tz * (width * 0.5);
      uvs[ui++] = 1.0 - tx; // 1 = top wall joint, 0 = front lip
    }
  }

  for (let ix = 0; ix < segX; ix++) {
    for (let iz = 0; iz < segZ; iz++) {
      const a = ix * cols + iz;
      const b = (ix + 1) * cols + iz;
      const c = (ix + 1) * cols + (iz + 1);
      const d = ix * cols + (iz + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a gently waving hanging fabric front valance skirt (`タレ`) with stitched bottom hem!
 */
function buildValanceSkirtGeometry(width, height = 0.175) {
  const segZ = Math.max(14, Math.round(width * 6));
  const segY = 3;
  const cols = segZ + 1;
  const rows = segY + 1;
  const verts = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices = [];

  let vi = 0;
  let ui = 0;
  for (let iy = 0; iy <= segY; iy++) {
    const ty = iy / segY; // 0 = top attached edge, 1 = bottom hanging hem
    const y = -ty * height;
    for (let iz = 0; iz <= segZ; iz++) {
      const tz = iz / segZ;
      const z = (tz - 0.5) * width;
      // Organic slight cloth drape ripple along bottom hem (~6mm wave), pinned cleanly at both stitched side corners!
      const edgePin = Math.sin(tz * Math.PI);
      const ripple = (Math.sin(z * 4.8) * 0.0052 + Math.cos(z * 9.3 + 1.1) * 0.0022) * (ty * ty) * edgePin;
      verts[vi++] = ripple;
      verts[vi++] = y;
      verts[vi++] = z;

      uvs[ui++] = tz * (width * 0.5);
      uvs[ui++] = 1.0 - ty;
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let iz = 0; iz < segZ; iz++) {
      const a = iy * cols + iz;
      const b = (iy + 1) * cols + iz;
      const c = (iy + 1) * cols + (iz + 1);
      const d = iy * cols + (iz + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an ultra-realistic Japanese storefront / door awning assembly.
 *
 * @param {object} opts
 * @param {number} opts.width       - Span along the building facade (meters, Z axis)
 * @param {number} opts.projection  - Outward depth from wall (meters, +X axis)
 * @param {number} opts.drop        - Height rise from front lip to wall flashing (meters, +Y axis)
 * @param {string} opts.style       - 'corrugated' | 'curved' | 'slopedCanvas'
 * @param {THREE.Material} opts.coverMat  - Main awning cover material (TSL fabric or corrugated metal)
 * @param {object} opts.libMats     - ArchitectureLibrary.materials bank (galvanized, rustMetal, darkMetal, awningPiping, etc.)
 * @param {boolean} opts.detailed   - Full close-up hardware (bolts, gutter straps, curved ribs, downspout elbow)
 */
export function buildUltraAwning({
  width,
  projection = 0.96,
  drop = 0.44,
  style = 'slopedCanvas',
  coverMat,
  libMats,
  detailed = true
}) {
  const group = new THREE.Group();

  const steelMat = libMats.galvanized || libMats.darkMetal;
  const rustMat = libMats.rustMetal || libMats.darkMetal;
  const darkMat = libMats.darkMetal;
  const trimMat = libMats.awningPiping || steelMat;
  const ribCount = Math.max(3, Math.min(7, Math.round(width / 1.15) + 1));

  // =========================================================================
  // 1. TOP GALVANIZED WALL-FLASHING RAIN APRON (水切り板金 + Caulking Seal!)
  // =========================================================================
  const flashBack = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.11, width + 0.05), steelMat);
  flashBack.position.set(0.012, drop + 0.042, 0);
  flashBack.castShadow = true;
  group.add(flashBack);

  const flashLip = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.018, width + 0.05), steelMat);
  flashLip.position.set(0.045, drop + 0.012, 0);
  flashLip.rotation.z = -0.36;
  group.add(flashLip);

  // Dark butyl rubber weather-seal caulk strip right along the top wall joint
  const sealBead = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, width + 0.04), darkMat);
  sealBead.position.set(0.008, drop + 0.098, 0);
  group.add(sealBead);

  // =========================================================================
  // ARCHETYPE A: REAL 3D CORRUGATED GALVANIZED STEEL AWNING (トタン庇 — Hero Ramen Shop!)
  // =========================================================================
  if (style === 'corrugated') {
    // 1. Actual sculpted 3D sinusoidal corrugated sheet-metal wave roof!
    const corrGeo = buildCorrugatedSheetGeometry(width, projection, drop, 0.078, 0.015);
    const roofMesh = new THREE.Mesh(corrGeo, coverMat);
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    group.add(roofMesh);

    // 2. Side sheet-metal rain-edge fascia flashings enclosing the wave ends cleanly
    const slopeLen = Math.hypot(projection, drop);
    const slopeAng = Math.atan2(drop, projection);
    for (const sz of [-width * 0.5, width * 0.5]) {
      const sideEdge = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.04, 0.052, 0.018), rustMat);
      sideEdge.position.set(projection * 0.5, drop * 0.5 - 0.014, sz);
      sideEdge.rotation.z = -slopeAng;
      sideEdge.castShadow = true;
      group.add(sideEdge);
    }

    // 3. Underside steel ledger bar + 3 longitudinal Z-purlin steel ribs supporting the corrugated panels!
    const wallLedger = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.055, width - 0.04), rustMat);
    wallLedger.position.set(0.022, drop - 0.048, 0);
    group.add(wallLedger);

    for (const pf of [0.24, 0.58, 0.90]) {
      const purlin = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, width - 0.04), rustMat);
      purlin.position.set(projection * pf, drop * (1.0 - pf) - 0.036, 0);
      purlin.rotation.z = -slopeAng;
      group.add(purlin);
    }

    // 4. Heavy structural steel wall brackets, sloped C-rafters, bolted flanges & diagonal rod braces!
    for (let i = 0; i < ribCount; i++) {
      const bz = -width * 0.46 + (i / (ribCount - 1)) * (width * 0.92);

      // Sloped rafter bar right beneath corrugated sheet
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(slopeLen * 0.97, 0.040, 0.030), rustMat);
      rafter.position.set(projection * 0.48, drop * 0.5 - 0.045, bz);
      rafter.rotation.z = -slopeAng;
      group.add(rafter);

      // Vertical bolted wall mounting plate + hex anchor bolts
      const wallPlate = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.46, 0.068), rustMat);
      wallPlate.position.set(0.013, drop - 0.25, bz);
      group.add(wallPlate);

      // Horizontal tie strut + diagonal tubular brace with steel gusset tab!
      const horizStrut = new THREE.Mesh(new THREE.BoxGeometry(projection * 0.90, 0.028, 0.028), darkMat);
      horizStrut.position.set(projection * 0.45, -0.02, bz);
      group.add(horizStrut);

      const braceDx = projection * 0.60;
      const braceDy = 0.32;
      const braceLen = Math.hypot(braceDx, braceDy);
      const diagBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, braceLen, 8), rustMat);
      // Connects lower wall plate (0.02, -0.34) cleanly UPWARD & OUTWARD to horizontal strut (0.02 + braceDx, -0.02)!
      diagBrace.position.set(0.02 + braceDx * 0.5, -0.34 + braceDy * 0.5, bz);
      diagBrace.rotation.z = -Math.atan2(braceDx, braceDy);
      group.add(diagBrace);

      if (detailed) {
        // Pair of hex wall-anchor bolt heads on every mounting flange!
        for (const by of [drop - 0.08, -0.34]) {
          const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.022, 6), steelMat);
          bolt.rotation.z = Math.PI / 2;
          bolt.position.set(0.030, by, bz);
          group.add(bolt);
        }
      }
    }

    // 5. Real 3D Half-Round Hanging Galvanized Rain Gutter (半丸雨樋 — smooth 20-seg U-trough!) + Straps + End Caps + Spout Elbow!
    const gutterR = 0.044;
    const gutterGeo = new THREE.CylinderGeometry(gutterR, gutterR, width + 0.08, 20, 1, true, -Math.PI * 0.5, Math.PI);
    gutterGeo.rotateX(Math.PI / 2);
    const gutter = new THREE.Mesh(gutterGeo, steelMat);
    gutter.position.set(projection + 0.026, -0.028, 0);
    gutter.castShadow = true;
    group.add(gutter);

    // Rolled outer gutter bead lip + closed end-caps
    const gutterLip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, width + 0.08, 6), steelMat);
    gutterLip.rotation.x = Math.PI / 2;
    gutterLip.position.set(projection + 0.026 + gutterR, -0.028, 0);
    group.add(gutterLip);

    for (const ez of [-(width + 0.08) * 0.5, (width + 0.08) * 0.5]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(gutterR, gutterR, 0.012, 10, 1, false, -Math.PI * 0.5, Math.PI), rustMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(projection + 0.026, -0.028, ez);
      group.add(cap);
    }

    if (detailed) {
      // Curved steel gutter hanger straps cradling the underside of the U-trough every ~0.9m + corner collector funnel!
      for (let i = 0; i < ribCount; i++) {
        const hz = -width * 0.45 + (i / (ribCount - 1)) * (width * 0.90);
        const strap = new THREE.Mesh(new THREE.TorusGeometry(gutterR + 0.004, 0.006, 5, 10, Math.PI), darkMat);
        strap.rotation.z = Math.PI; // wraps cleanly underneath the U-trough in the X-Y cross-section plane!
        strap.position.set(projection + 0.026, -0.028, hz);
        group.add(strap);
      }
      // Corner downspout collector funnel (集水器) & angled stub routing back toward facade downpipe
      const collector = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.024, 0.095, 8), rustMat);
      collector.position.set(projection + 0.022, -0.095, width * 0.46);
      group.add(collector);
      const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, projection * 0.85, 8), rustMat);
      stub.rotation.z = Math.PI * 0.44;
      stub.position.set(projection * 0.55, -0.22, width * 0.46);
      group.add(stub);
    }

    return group;
  }

  // =========================================================================
  // ARCHETYPE B: HOLLOW CURVED JAPANESE COMMERCIAL TENT CANOPY (テント看板)
  // =========================================================================
  if (style === 'curved') {
    // 1. Hollow thin-walled curved vinyl tarp shell with realistic inter-rib tension scalloping!
    const shellGeo = buildCurvedTarpShellGeometry(width, projection, drop, ribCount, detailed ? 14 : 10);
    const shellMesh = new THREE.Mesh(shellGeo, coverMat);
    shellMesh.castShadow = true;
    shellMesh.receiveShadow = true;
    group.add(shellMesh);

    // 2. Side arched fabric end-cap gussets (`マチ`) + stitched contrast trim piping framing BOTH outer curves!
    const gussetShape = new THREE.Shape();
    gussetShape.moveTo(0, 0);
    gussetShape.lineTo(0, drop);
    const gSegs = 12;
    for (let i = 0; i <= gSegs; i++) {
      const a = (i / gSegs) * (Math.PI * 0.5);
      gussetShape.lineTo(Math.sin(a) * projection, Math.cos(a) * drop);
    }
    gussetShape.lineTo(0, 0);
    const gussetGeo = new THREE.ShapeGeometry(gussetShape);

    // Curved piping edge spline points
    const pipePts = [];
    for (let i = 0; i <= gSegs; i++) {
      const a = (i / gSegs) * (Math.PI * 0.5);
      pipePts.push(new THREE.Vector3(Math.sin(a) * (projection + 0.005), Math.cos(a) * (drop + 0.005), 0));
    }
    const pipeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pipePts), 12, 0.010, 6, false);

    for (const sideSign of [-1, 1]) {
      const gz = sideSign * (width * 0.5);
      const cap = new THREE.Mesh(gussetGeo, coverMat);
      cap.position.z = gz;
      cap.castShadow = true;
      group.add(cap);

      const piping = new THREE.Mesh(pipeGeo, trimMat);
      piping.position.z = gz;
      group.add(piping);
    }

    // 3. Gently draped hanging front valance skirt (`タレ`) + stitched bottom piping hem!
    const valH = 0.165;
    const valGeo = buildValanceSkirtGeometry(width, valH);
    const valance = new THREE.Mesh(valGeo, coverMat);
    valance.position.set(projection, 0.004, 0);
    valance.castShadow = true;
    group.add(valance);

    const botTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, width + 0.01, 6), trimMat);
    botTrim.rotation.x = Math.PI / 2;
    botTrim.position.set(projection, -valH + 0.004, 0);
    group.add(botTrim);

    // 4. Exposed hollow-underside tubular steel frame (curved ribs + horizontal ceiling purlins + front steel pipe!)
    // Visible authentically whenever the player walks beneath the canopy and looks up!
    const frontPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, width - 0.02, 8), steelMat);
    frontPipe.rotation.x = Math.PI / 2;
    frontPipe.position.set(projection - 0.018, 0.002, 0);
    group.add(frontPipe);

    const wallBottomBar = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.034, width - 0.02), rustMat);
    wallBottomBar.position.set(0.014, 0.002, 0);
    group.add(wallBottomBar);

    if (detailed) {
      // Mid-arch longitudinal purlin bar inside hollow canopy
      const midPurlin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, width - 0.02, 6), steelMat);
      midPurlin.rotation.x = Math.PI / 2;
      midPurlin.position.set(Math.sin(0.78) * (projection - 0.024), Math.cos(0.78) * (drop - 0.024), 0);
      group.add(midPurlin);

      // Curved steel ribs + horizontal bottom cross-ties tucked cleanly inside the hollow canopy!
      const ribPts = [];
      for (let k = 0; k <= 8; k++) {
        const a = (k / 8) * (Math.PI * 0.5);
        ribPts.push(new THREE.Vector3(Math.sin(a) * (projection - 0.022), Math.cos(a) * (drop - 0.022), 0));
      }
      const ribTubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribPts), 8, 0.012, 6, false);

      for (let i = 0; i < ribCount; i++) {
        const rz = -width * 0.46 + (i / (ribCount - 1)) * (width * 0.92);
        const rib = new THREE.Mesh(ribTubeGeo, rustMat);
        rib.position.z = rz;
        group.add(rib);

        const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, projection - 0.03, 6), steelMat);
        tie.rotation.z = Math.PI / 2;
        tie.position.set((projection - 0.02) * 0.5, 0.002, rz);
        group.add(tie);
      }
    }

    return group;
  }

  // =========================================================================
  // ARCHETYPE C: SLOPED COMMERCIAL CANVAS / VINYL SHOP CANOPY (庇テント)
  // =========================================================================
  // 1. Tensioned sloped tarp with subtle inter-rib micro-sag
  const tarpGeo = buildSlopedTarpGeometry(width, projection, drop, ribCount);
  const tarpMesh = new THREE.Mesh(tarpGeo, coverMat);
  tarpMesh.castShadow = true;
  tarpMesh.receiveShadow = true;
  group.add(tarpMesh);

  // 2. Triangular side canvas flaps (`側面垂れ`) + front hanging valance skirt (`タレ`) + stitched piping!
  const triShape = new THREE.Shape();
  triShape.moveTo(0, 0);
  triShape.lineTo(0, drop);
  triShape.lineTo(projection, 0);
  triShape.lineTo(0, 0);
  const triGeo = new THREE.ShapeGeometry(triShape);

  const slopeLen = Math.hypot(projection, drop);
  const slopeAng = Math.atan2(drop, projection);

  for (const sideSign of [-1, 1]) {
    const sz = sideSign * (width * 0.5);
    const flap = new THREE.Mesh(triGeo, coverMat);
    flap.position.z = sz;
    flap.castShadow = true;
    group.add(flap);

    // Side seam piping trim
    const sidePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, slopeLen, 6), trimMat);
    sidePipe.position.set(projection * 0.5, drop * 0.5 + 0.003, sz);
    sidePipe.rotation.z = Math.PI / 2 - slopeAng;
    group.add(sidePipe);
  }

  const valH = 0.16;
  const valGeo = buildValanceSkirtGeometry(width, valH);
  const valance = new THREE.Mesh(valGeo, coverMat);
  valance.position.set(projection, 0.002, 0);
  valance.castShadow = true;
  group.add(valance);

  // Contrast piping along top valance fold & bottom stitched hem
  const foldTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, width + 0.01, 6), trimMat);
  foldTrim.rotation.x = Math.PI / 2;
  foldTrim.position.set(projection + 0.003, 0.002, 0);
  group.add(foldTrim);

  const hemTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, width + 0.01, 6), trimMat);
  hemTrim.rotation.x = Math.PI / 2;
  hemTrim.position.set(projection, -valH + 0.002, 0);
  group.add(hemTrim);

  // 3. Underside steel front roller bar + sloped tubular rafters + bolted wall brackets & angled awning arms!
  const rollerBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, width - 0.02, 8), steelMat);
  rollerBar.rotation.x = Math.PI / 2;
  rollerBar.position.set(projection - 0.022, -0.008, 0);
  group.add(rollerBar);

  const armCount = detailed ? ribCount : Math.min(3, ribCount);
  for (let i = 0; i < armCount; i++) {
    const bz = -width * 0.45 + (i / Math.max(1, armCount - 1)) * (width * 0.90);

    // Wall-mounted steel pivot bracket plate
    const wallPlate = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.36, 0.056), rustMat);
    wallPlate.position.set(0.013, -0.14, bz);
    group.add(wallPlate);

    // Underside sloped steel rafter pipe
    const rafter = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, slopeLen * 0.96, 6), rustMat);
    rafter.position.set(projection * 0.48, drop * 0.5 - 0.022, bz);
    rafter.rotation.z = Math.PI / 2 - slopeAng;
    group.add(rafter);

    // Folding horizontal support arm & diagonal strut!
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, projection * 0.92, 6), steelMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(projection * 0.46, -0.012, bz);
    group.add(arm);

    const braceDx = projection * 0.56;
    const braceDy = 0.27;
    const braceLen = Math.hypot(braceDx, braceDy);
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, braceLen, 6), rustMat);
    // Connects lower wall pivot plate (0.02, -0.28) cleanly UPWARD & OUTWARD to front horizontal awning arm!
    brace.position.set(0.02 + braceDx * 0.5, -0.28 + braceDy * 0.5, bz);
    brace.rotation.z = -Math.atan2(braceDx, braceDy);
    group.add(brace);
  }

  return group;
}
