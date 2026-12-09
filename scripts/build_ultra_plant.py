import bpy
import bmesh
import math
import random
import os

PLANT_OUT = r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo\public\assets\street-props\potted_plant_ultra.glb"

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def make_mat(name, color=(0.5,0.5,0.5,1.0), roughness=0.5, metallic=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = color
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat

def set_smooth(obj):
    if obj.type == 'MESH':
        for p in obj.data.polygons:
            p.use_smooth = True

def add_lathe_pot(name, profile, segs=32, mat=None, parent=None):
    """Builds a true hollow thick-walled ceramic/terracotta pot from [(z, r), ...] with clean UVs."""
    bm = bmesh.new()
    rings = []
    for z, r in profile:
        row = []
        for s in range(segs):
            a = (s / segs) * math.pi * 2
            row.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
        rings.append(row)

    uv_l = bm.loops.layers.uv.new("UVMap")
    # Compute cumulative arc length for distortion-free ceramic UVs
    arc = [0.0]
    for i in range(1, len(profile)):
        dz = profile[i][0] - profile[i-1][0]
        dr = profile[i][1] - profile[i-1][1]
        arc.append(arc[-1] + math.hypot(dz, dr))
    total_arc = max(1e-5, arc[-1])

    for r_i in range(len(rings) - 1):
        v0 = arc[r_i] / total_arc
        v1 = arc[r_i + 1] / total_arc
        for s in range(segs):
            ns = (s + 1) % segs
            f = bm.faces.new((rings[r_i][s], rings[r_i][ns], rings[r_i+1][ns], rings[r_i+1][s]))
            u0 = s / segs
            u1 = (s + 1) / segs
            f.loops[0][uv_l].uv = (u0, v0)
            f.loops[1][uv_l].uv = (u1, v0)
            f.loops[2][uv_l].uv = (u1, v1)
            f.loops[3][uv_l].uv = (u0, v1)

    # Bottom cap
    bm.faces.new(list(reversed(rings[0])))

    mesh = bpy.data.meshes.new(name + "_m")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    set_smooth(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj

def add_soil_mound(name, radius, base_z, mat_soil, mat_pebble, parent, seed=101):
    """Creates an uneven organic dark wet potting soil bed + scattered 3D pebbles & Akadama clay granules!"""
    rng = random.Random(seed)
    bm = bmesh.new()
    segs = 24
    rad_rings = 5
    center = bm.verts.new((0, 0, base_z + 0.018))
    ring_vs = []
    for ri in range(1, rad_rings + 1):
        t = ri / rad_rings
        r = radius * t
        row = []
        for s in range(segs):
            a = (s / segs) * math.pi * 2
            bump = (math.sin(a * 3.0 + ri * 1.7) * 0.004 + rng.uniform(-0.0035, 0.0035)) * (1.0 - t * 0.65)
            z = base_z + (1.0 - t * t) * 0.018 + bump
            row.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
        ring_vs.append(row)

    uv_l = bm.loops.layers.uv.new("UVMap")
    for s in range(segs):
        ns = (s + 1) % segs
        f = bm.faces.new((center, ring_vs[0][s], ring_vs[0][ns]))
        for lp in f.loops:
            v = lp.vert.co
            lp[uv_l].uv = (v.x * 3.0 + 0.5, v.y * 3.0 + 0.5)
    for ri in range(rad_rings - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            f = bm.faces.new((ring_vs[ri][s], ring_vs[ri+1][s], ring_vs[ri+1][ns], ring_vs[ri][ns]))
            for lp in f.loops:
                v = lp.vert.co
                lp[uv_l].uv = (v.x * 3.0 + 0.5, v.y * 3.0 + 0.5)

    mesh = bpy.data.meshes.new(name + "_m")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    set_smooth(obj)
    obj.data.materials.append(mat_soil)
    obj.parent = parent

    # Add 16 tiny irregular 3D Akadama clay stones / gravel granules resting naturally on the wet soil surface!
    for i in range(16):
        ang = rng.uniform(0, math.pi * 2)
        dist = rng.uniform(0.015, radius * 0.84)
        px = math.cos(ang) * dist
        py = math.sin(ang) * dist
        t = dist / radius
        pz = base_z + (1.0 - t * t) * 0.018 + 0.003
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rng.uniform(0.006, 0.014), location=(px, py, pz))
        st = bpy.context.active_object
        st.name = f"{name}_Pebble_{i}"
        st.scale = (rng.uniform(0.8, 1.3), rng.uniform(0.7, 1.2), rng.uniform(0.42, 0.72))
        st.rotation_euler = (rng.uniform(0, 3), rng.uniform(0, 3), rng.uniform(0, 3))
        bpy.ops.object.transform_apply(scale=True)
        set_smooth(st)
        st.data.materials.append(mat_pebble)
        st.parent = parent

def add_botanical_arching_leaf(name, root_loc, yaw, length, max_width, arch_droop, tilt_start, twist, mat_leaf, mat_stem, parent):
    """
    Sculpts one genuine 3D botanical Japanese Aspidistra (葉蘭 / Cast-Iron Plant) broad arching leaf:
      - Slender tapered cylindrical leaf petiole stalk emerging cleanly from inside soil
      - Gracefully arching, V-folded lance-shaped leaf blade (10 length segments x 4 cross-width strips!)
      - Natural subtle helical twist & gentle wavy botanical blade margin
      - Clean botanical UV mapping (u=0..1 across width, v=0..1 base-to-tip) aligned to leaf_botanical_albedo/normal!
    """
    bm = bmesh.new()
    segs_l = 12
    # Cross-section across leaf width: left edge, left mid, center V-midrib crease, right mid, right edge
    u_cols = [0.0, 0.25, 0.5, 0.75, 1.0]
    w_offs = [-1.0, -0.5, 0.0, 0.5, 1.0]

    # Short slender cylindrical stalk rising cleanly out of wet soil up into leaf base!
    stalk_len = length * 0.22
    stalk_end_r = math.sin(tilt_start) * stalk_len
    stalk_end_z = math.cos(tilt_start) * stalk_len

    # Add simple curved stalk tube via bmesh (5-sided slender petiole)
    stalk_rings = []
    for k in range(4):
        tk = k / 3.0
        ang_k = tilt_start * (0.55 + 0.45 * tk)
        sr = math.sin(ang_k) * (stalk_len * tk)
        sz = math.cos(ang_k) * (stalk_len * tk)
        rad_k = 0.0052 * (1.0 - 0.35 * tk)
        row = []
        for si in range(5):
            sa = (si / 5.0) * math.pi * 2
            lx = sr + math.cos(sa) * rad_k
            ly = math.sin(sa) * rad_k
            lz = sz
            # Rotate by yaw around Z
            wx = root_loc[0] + lx * math.cos(yaw) - ly * math.sin(yaw)
            wy = root_loc[1] + lx * math.sin(yaw) + ly * math.cos(yaw)
            wz = root_loc[2] + lz
            row.append(bm.verts.new((wx, wy, wz)))
        stalk_rings.append(row)
    for k in range(3):
        for si in range(5):
            ns = (si + 1) % 5
            bm.faces.new((stalk_rings[k][si], stalk_rings[k][ns], stalk_rings[k+1][ns], stalk_rings[k+1][si]))

    smesh = bpy.data.meshes.new(name + "_stem_m")
    bm.to_mesh(smesh)
    bm.free()
    sobj = bpy.data.objects.new(name + "_stem", smesh)
    bpy.context.collection.objects.link(sobj)
    set_smooth(sobj)
    sobj.data.materials.append(mat_stem)
    sobj.parent = parent

    # Now build the sculpted 3D broad arching leaf blade!
    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")
    blade_len = length * 0.84
    rows = []

    # Integrate spine smoothly along natural gravity arch!
    cur_r = stalk_end_r
    cur_z = stalk_end_z
    ds = blade_len / segs_l
    spine_pts = [(cur_r, cur_z, tilt_start)]
    for i in range(1, segs_l + 1):
        t = i / segs_l
        # Angle bends smoothly outward & downward under leaf weight!
        pitch = tilt_start + arch_droop * (t ** 1.38)
        cur_r += math.sin(pitch) * ds
        cur_z += math.cos(pitch) * ds
        spine_pts.append((cur_r, cur_z, pitch))

    for i in range(segs_l + 1):
        t = i / segs_l  # 0 base -> 1 pointed tip
        sr, sz, pitch = spine_pts[i]
        # Lanceolate botanical silhouette: narrow petiole collar -> lush broad belly at t~0.38 -> graceful tapered point!
        width_env = math.sin(math.pow(t, 0.72) * math.pi)
        half_w = max(0.0018, max_width * 0.5 * width_env)

        # Spine tangent & normal in local (r, z) plane
        tx, tz = math.sin(pitch), math.cos(pitch)
        nx, nz = -tz, tx  # upward normal perpendicular to leaf blade

        # Subtle natural helical twist & gentle ruffled blade edge
        tw = twist * t
        cos_tw, sin_tw = math.cos(tw), math.sin(tw)
        ruffle = math.sin(t * math.pi * 3.5 + yaw * 2.0) * 0.0045 * width_env

        row = []
        for ci, wo in enumerate(w_offs):
            # V-shaped midrib valley at center (wo=0), slight convex curl downward at outer leaf edges!
            v_fold = (abs(wo) * 0.16 - (wo * wo) * 0.11) * half_w + (ruffle if abs(wo) > 0.7 else 0.0)
            lat = wo * half_w

            # Apply twist around spine axis
            rot_lat = lat * cos_tw - v_fold * sin_tw
            rot_nrm = lat * sin_tw + v_fold * cos_tw

            lr = sr + nx * rot_nrm
            ly = rot_lat
            lz = sz + nz * rot_nrm

            wx = root_loc[0] + lr * math.cos(yaw) - ly * math.sin(yaw)
            wy = root_loc[1] + lr * math.sin(yaw) + ly * math.cos(yaw)
            wz = root_loc[2] + lz
            row.append(bm.verts.new((wx, wy, wz)))
        rows.append(row)

    for i in range(segs_l):
        v0 = i / segs_l
        v1 = (i + 1) / segs_l
        for ci in range(len(u_cols) - 1):
            f = bm.faces.new((rows[i][ci], rows[i][ci+1], rows[i+1][ci+1], rows[i+1][ci]))
            f.loops[0][uv_l].uv = (u_cols[ci], v0)
            f.loops[1][uv_l].uv = (u_cols[ci+1], v0)
            f.loops[2][uv_l].uv = (u_cols[ci+1], v1)
            f.loops[3][uv_l].uv = (u_cols[ci], v1)

    lmesh = bpy.data.meshes.new(name + "_m")
    bm.to_mesh(lmesh)
    bm.free()
    lobj = bpy.data.objects.new(name, lmesh)
    bpy.context.collection.objects.link(lobj)
    set_smooth(lobj)
    lobj.data.materials.append(mat_leaf)
    lobj.parent = parent

def add_branch_tube(name, points, r0, r1, mat, parent):
    bm = bmesh.new()
    segs = 7
    rings = []
    for i, p in enumerate(points):
        t = i / max(1, len(points) - 1)
        r = r0 * (1.0 - t) + r1 * t
        # Estimate tangent
        if i == 0:
            d = (points[1][0] - p[0], points[1][1] - p[1], points[1][2] - p[2])
        else:
            d = (p[0] - points[i-1][0], p[1] - points[i-1][1], p[2] - points[i-1][2])
        dl = math.sqrt(d[0]**2 + d[1]**2 + d[2]**2) + 1e-6
        tx, ty, tz = d[0]/dl, d[1]/dl, d[2]/dl
        # Basis orthogonal to tangent
        ux, uy, uz = (1, 0, 0) if abs(tx) < 0.8 else (0, 1, 0)
        bx = ty*uz - tz*uy; by = tz*ux - tx*uz; bz = tx*uy - ty*ux
        bl = math.sqrt(bx*bx + by*by + bz*bz) + 1e-6
        bx /= bl; by /= bl; bz /= bl
        cx = ty*bz - tz*by; cy = tz*bx - tx*bz; cz = tx*by - ty*bx
        row = []
        for s in range(segs):
            a = (s / segs) * math.pi * 2
            ca, sa = math.cos(a) * r, math.sin(a) * r
            row.append(bm.verts.new((p[0] + bx*ca + cx*sa, p[1] + by*ca + cy*sa, p[2] + bz*ca + cz*sa)))
        rings.append(row)
    for i in range(len(rings) - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((rings[i][s], rings[i][ns], rings[i+1][ns], rings[i+1][s]))
    mesh = bpy.data.meshes.new(name + "_m")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    set_smooth(obj)
    obj.data.materials.append(mat)
    obj.parent = parent


# ============================================================
# BUILD BOTH AUTHENTIC JAPANESE STOREFRONT POTTED PLANTS!
# ============================================================
def build_ultra_plants():
    clear_scene()

    m_terra   = make_mat("Plant_Terracotta", (0.58, 0.28, 0.17, 1.0), roughness=0.78, metallic=0.0)
    m_ceramic = make_mat("Plant_DarkCeramic", (0.16, 0.13, 0.11, 1.0), roughness=0.34, metallic=0.08)
    m_soil    = make_mat("Plant_WetSoil", (0.09, 0.068, 0.052, 1.0), roughness=0.92, metallic=0.0)
    m_pebble  = make_mat("Plant_AkadamaPebble", (0.28, 0.22, 0.17, 1.0), roughness=0.76, metallic=0.0)
    m_stem    = make_mat("Plant_StemWood", (0.14, 0.19, 0.09, 1.0), roughness=0.68, metallic=0.0)
    m_bark    = make_mat("Plant_BarkWood", (0.22, 0.16, 0.11, 1.0), roughness=0.84, metallic=0.0)
    m_leaf    = make_mat("Plant_LeafBotanical", (0.12, 0.28, 0.09, 1.0), roughness=0.30, metallic=0.0)

    # ------------------------------------------------------------
    # VARIANT A: ICONIC JAPANESE STOREFRONT ASPIDISTRA (葉蘭 / ハラン) IN HOLLOW TERRACOTTA POT + SAUCER!
    # ------------------------------------------------------------
    pa = bpy.data.objects.new("PottedPlant_Aspidistra", None)
    bpy.context.collection.objects.link(pa)

    # Shallow terracotta drainage saucer tray (受け皿) resting squarely on wet sidewalk (z=0)
    saucer_prof = [
        (0.000, 0.125), (0.008, 0.145), (0.032, 0.162),
        (0.036, 0.158), (0.034, 0.148), (0.012, 0.130)
    ]
    add_lathe_pot("PA_Saucer", saucer_prof, segs=32, mat=m_terra, parent=pa)

    # True hollow thick-walled tapered terracotta pot with rolled rim collar & slight throwing rings!
    pot_prof = [
        (0.012, 0.112), (0.045, 0.124), (0.120, 0.144),
        (0.210, 0.165), (0.252, 0.172),
        # Classic rolled terracotta rim band
        (0.255, 0.184), (0.278, 0.186), (0.296, 0.183),
        # Rounded top lip curving cleanly INSIDE the hollow pot down to soil level!
        (0.302, 0.174), (0.296, 0.164), (0.240, 0.156), (0.215, 0.150)
    ]
    add_lathe_pot("PA_Pot", pot_prof, segs=32, mat=m_terra, parent=pa)

    # Recessed uneven wet dark soil bed + 16 tiny 3D Akadama clay granules inside the hollow rim!
    add_soil_mound("PA_Soil", radius=0.156, base_z=0.254, mat_soil=m_soil, mat_pebble=m_pebble, parent=pa, seed=101)

    # 21 Individually Sculpted Graceful Arching Broad Leaves (3 natural rosette tiers: tall core -> mid -> outer arching!)
    rng = random.Random(2026)
    leaf_specs = []
    # Inner young upright shoots (5 leaves)
    for i in range(5):
        ang = (i / 5.0) * math.pi * 2 + rng.uniform(-0.22, 0.22)
        leaf_specs.append((0.025, ang, rng.uniform(0.36, 0.44), rng.uniform(0.068, 0.082), rng.uniform(0.55, 0.85), rng.uniform(0.14, 0.28)))
    # Middle lush broad leaves (8 leaves)
    for i in range(8):
        ang = (i / 8.0) * math.pi * 2 + 0.32 + rng.uniform(-0.18, 0.18)
        leaf_specs.append((0.058, ang, rng.uniform(0.42, 0.52), rng.uniform(0.078, 0.096), rng.uniform(0.95, 1.38), rng.uniform(0.32, 0.52)))
    # Outer mature leaves arching gracefully out past the rolled terracotta rim (8 leaves)
    for i in range(8):
        ang = (i / 8.0) * math.pi * 2 + 0.12 + rng.uniform(-0.18, 0.18)
        leaf_specs.append((0.085, ang, rng.uniform(0.40, 0.50), rng.uniform(0.075, 0.094), rng.uniform(1.35, 1.82), rng.uniform(0.52, 0.74)))

    for idx, (dist, yaw, length, width, droop, tilt0) in enumerate(leaf_specs):
        rx = math.cos(yaw) * dist
        ry = math.sin(yaw) * dist
        rz = 0.246  # Rooted deep inside wet potting soil!
        add_botanical_arching_leaf(
            f"PA_Leaf_{idx}", (rx, ry, rz), yaw, length, width, droop, tilt0,
            rng.uniform(-0.28, 0.28), m_leaf, m_stem, pa
        )

    # ------------------------------------------------------------
    # VARIANT B: GLAZED JAPANESE SHIGARAKI CERAMIC POT WITH WOODY BRANCHING EVERGREEN SHRUB!
    # ------------------------------------------------------------
    pb = bpy.data.objects.new("PottedPlant_Shrub", None)
    bpy.context.collection.objects.link(pb)

    # Heavy dark-brown glazed Shigaraki barrel ceramic pot (authentic Japanese izakaya entrance planter!)
    ceramic_prof = [
        (0.000, 0.125), (0.018, 0.135), (0.110, 0.168),
        (0.220, 0.182), (0.310, 0.178), (0.335, 0.182),
        (0.342, 0.172), (0.336, 0.160), (0.265, 0.154)
    ]
    add_lathe_pot("PB_CeramicPot", ceramic_prof, segs=32, mat=m_ceramic, parent=pb)
    add_soil_mound("PB_Soil", radius=0.156, base_z=0.292, mat_soil=m_soil, mat_pebble=m_pebble, parent=pb, seed=202)

    # Gnarled branching woody trunk + 5 crooked twigs!
    add_branch_tube("PB_Trunk", [(0, 0, 0.27), (0.01, -0.01, 0.42), (-0.015, 0.01, 0.58)], 0.022, 0.012, m_bark, pb)
    twigs = [
        [(0.005, -0.005, 0.40), (0.08, -0.06, 0.50), (0.15, -0.10, 0.58)],
        [(0.002,  0.005, 0.44), (-0.09, 0.05, 0.54), (-0.16, 0.09, 0.62)],
        [(-0.005,-0.005, 0.48), (-0.04,-0.10, 0.58), (-0.07,-0.16, 0.66)],
        [(-0.010, 0.008, 0.52), (0.06,  0.09, 0.63), (0.11,  0.14, 0.72)],
        [(-0.015, 0.010, 0.56), (-0.02, 0.02, 0.70), (0.01,  0.01, 0.80)],
    ]
    rng2 = random.Random(303)
    leaf_idx = 0
    for ti, pts in enumerate(twigs):
        add_branch_tube(f"PB_Twig_{ti}", pts, 0.010, 0.0045, m_bark, pb)
        # Cluster 6-7 glossy curved broadleaf sprigs around mid & tip of each woody twig!
        for anchor in (pts[1], pts[2]):
            for k in range(3):
                yaw = (k / 3.0) * math.pi * 2 + ti * 1.1 + rng2.uniform(-0.35, 0.35)
                add_botanical_arching_leaf(
                    f"PB_Leaf_{leaf_idx}", anchor, yaw,
                    rng2.uniform(0.15, 0.21), rng2.uniform(0.058, 0.076),
                    rng2.uniform(0.55, 1.10), rng2.uniform(0.45, 0.95),
                    rng2.uniform(-0.32, 0.32), m_leaf, m_stem, pb
                )
                leaf_idx += 1

    os.makedirs(os.path.dirname(PLANT_OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=PLANT_OUT, export_format='GLB', export_yup=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT', export_apply=True
    )
    print(f"Exported: {PLANT_OUT} ({os.path.getsize(PLANT_OUT)//1024} KB)")

if __name__ == "__main__":
    build_ultra_plants()
    print("ALL ULTRA POTTED PLANTS BUILT!")
