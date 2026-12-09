import bpy
import bmesh
import math
import os
from mathutils import Vector

OUT_PATH = r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo\public\assets\road\road_hardware.glb"

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def make_mat(name, color=(0.2, 0.2, 0.2, 1.0), roughness=0.5, metallic=0.5):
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
    if obj.type != 'MESH':
        return
    for p in obj.data.polygons:
        p.use_smooth = True

def add_bevel(obj, width=0.004, segments=2):
    mod = obj.modifiers.new("Bevel", 'BEVEL')
    mod.width = width
    mod.segments = segments
    mod.limit_method = 'ANGLE'
    mod.angle_limit = math.radians(32)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)

def planar_top_uv(obj, radius=0.34):
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uvl = mesh.uv_layers.active.data
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            uvl[li].uv = (v.x / (radius * 2.0) + 0.5, v.y / (radius * 2.0) + 0.5)

def add_box(name, size, loc=(0,0,0), rot=(0,0,0), mat=None, bevel=0.003, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    set_smooth(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj

def add_cyl(name, r, h, segs=32, loc=(0,0,0), rot=(0,0,0), mat=None, bevel=0.002, parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=r, depth=h, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    set_smooth(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj

def build_all():
    clear_scene()

    m_frame_iron = make_mat("MH_FrameIron", (0.14, 0.14, 0.15, 1.0), roughness=0.58, metallic=0.72)
    m_worn_metal = make_mat("MH_RaisedWornMetal", (0.28, 0.29, 0.30, 1.0), roughness=0.30, metallic=0.88)
    m_oxide = make_mat("MH_RecessedOxide", (0.13, 0.10, 0.08, 1.0), roughness=0.82, metallic=0.35)
    m_center_plate = make_mat("MH_CenterPlate", (0.20, 0.20, 0.21, 1.0), roughness=0.45, metallic=0.78)
    m_valve_plate = make_mat("Valve_Plate", (0.22, 0.21, 0.20, 1.0), roughness=0.50, metallic=0.75)
    m_trench_conc = make_mat("Trench_WetConcrete", (0.12, 0.12, 0.13, 1.0), roughness=0.68, metallic=0.0)
    m_trench_water = make_mat("Trench_Water", (0.04, 0.05, 0.06, 1.0), roughness=0.04, metallic=0.05)
    m_grate_iron = make_mat("Grate_CastIron", (0.18, 0.18, 0.19, 1.0), roughness=0.42, metallic=0.82)
    m_leaf_brown = make_mat("Debris_WetLeaf", (0.20, 0.12, 0.06, 1.0), roughness=0.18, metallic=0.0)
    m_pebble = make_mat("Debris_Gravel", (0.22, 0.22, 0.21, 1.0), roughness=0.72, metallic=0.0)
    m_paper = make_mat("Debris_Receipt", (0.78, 0.77, 0.73, 1.0), roughness=0.40, metallic=0.0)
    m_cig_filter = make_mat("Debris_CigFilter", (0.72, 0.48, 0.22, 1.0), roughness=0.78, metallic=0.0)
    m_cig_tip = make_mat("Debris_CigPaper", (0.82, 0.80, 0.76, 1.0), roughness=0.82, metallic=0.0)

    # ============================================================
    # 1. TOKYO MUNICIPAL CAST-IRON MANHOLE COVER (0.68m Ø)
    # ============================================================
    mh = bpy.data.objects.new("TokyoManhole", None)
    bpy.context.collection.objects.link(mh)

    # Heavy beveled cast-iron outer frame ring (torus + base collar)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.335, minor_radius=0.022, major_segments=36, minor_segments=10, location=(0, 0, 0.008))
    outer_ring = bpy.context.active_object
    outer_ring.name = "MH_OuterRing"
    outer_ring.scale = (1.0, 1.0, 0.55)
    bpy.ops.object.transform_apply(scale=True)
    set_smooth(outer_ring)
    outer_ring.data.materials.append(m_frame_iron)
    outer_ring.parent = mh

    # Dark oxidized recessed base pan inside the frame
    pan = add_cyl("MH_RecessedPan", 0.318, 0.018, segs=36, loc=(0, 0, 0.005), mat=m_oxide, bevel=0.0, parent=mh)
    planar_top_uv(pan, 0.32)

    # Central UV-mapped cast-iron emblem disc (receives embossed Tokyo kanji map!)
    center_disc = add_cyl("MH_EmblemDisc", 0.125, 0.008, segs=28, loc=(0, 0, 0.017), mat=m_center_plate, bevel=0.002, parent=mh)
    planar_top_uv(center_disc, 0.13)

    # Concentric worn raised cast-iron relief rings
    for r in (0.132, 0.205, 0.278, 0.308):
        bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=0.0065, major_segments=36, minor_segments=8, location=(0, 0, 0.018))
        tr = bpy.context.active_object
        tr.name = f"MH_ReliefRing_{r:.2f}"
        tr.scale = (1.0, 1.0, 0.52)
        bpy.ops.object.transform_apply(scale=True)
        set_smooth(tr)
        tr.data.materials.append(m_worn_metal)
        tr.parent = mh

    # Authentic Tokyo radial T-bar geometric spokes & anti-slip lugs!
    for i in range(16):
        ang = (i / 16.0) * math.pi * 2
        # Outer ring radial T-lugs
        add_box(f"MH_SpokeOut_{i}", (0.068, 0.016, 0.007), loc=(math.cos(ang)*0.242, math.sin(ang)*0.242, 0.0175), rot=(0, 0, ang), mat=m_worn_metal, bevel=0.002, parent=mh)
        if i % 2 == 0:
            add_box(f"MH_SpokeIn_{i}", (0.066, 0.018, 0.007), loc=(math.cos(ang)*0.168, math.sin(ang)*0.168, 0.0175), rot=(0, 0, ang), mat=m_worn_metal, bevel=0.002, parent=mh)
        # Small raised square grip bosses in outer band
        ang2 = ang + math.pi / 16.0
        add_box(f"MH_Grip_{i}", (0.018, 0.018, 0.006), loc=(math.cos(ang2)*0.292, math.sin(ang2)*0.292, 0.0175), rot=(0, 0, ang2), mat=m_worn_metal, bevel=0.002, parent=mh)

    # Recessed dark lifting keyholes + perimeter bolts
    for sx in (-0.285, 0.285):
        add_box(f"MH_Keyhole_{sx}", (0.036, 0.018, 0.008), loc=(sx, 0, 0.015), mat=m_trench_water, bevel=0.001, parent=mh)
    for i in range(4):
        ang = i * (math.pi / 2) + math.pi / 4
        add_cyl(f"MH_Bolt_{i}", 0.012, 0.010, segs=6, loc=(math.cos(ang)*0.335, math.sin(ang)*0.335, 0.015), mat=m_worn_metal, bevel=0.001, parent=mh)

    # ============================================================
    # 2. RECTANGULAR JAPANESE WATER/GAS UTILITY VALVE COVER (0.42 x 0.28m)
    # ============================================================
    vc = bpy.data.objects.new("ValveCoverRect", None)
    bpy.context.collection.objects.link(vc)
    add_box("VC_Frame", (0.44, 0.30, 0.022), loc=(0, 0, 0.006), mat=m_frame_iron, bevel=0.004, parent=vc)
    lid = add_box("VC_Lid", (0.39, 0.25, 0.018), loc=(0, 0, 0.011), mat=m_valve_plate, bevel=0.003, parent=vc)
    planar_top_uv(lid, 0.20)
    # Raised diamond grip ribs along top & bottom edges
    for rx in (-0.14, -0.07, 0.0, 0.07, 0.14):
        for ry in (-0.09, 0.09):
            add_box(f"VC_Rib_{rx}_{ry}", (0.036, 0.014, 0.005), loc=(rx, ry, 0.020), mat=m_worn_metal, bevel=0.001, parent=vc)
    add_box("VC_Notch", (0.024, 0.042, 0.008), loc=(0.175, 0, 0.018), mat=m_trench_water, bevel=0.0, parent=vc)

    # ============================================================
    # 3. OPEN-SLOTTED CAST-IRON DRAINAGE GRATE + 14cm RECESSED U-TRENCH CAVITY
    # (True open gaps between iron bars revealing dark wet trench interior below!)
    # ============================================================
    dg = bpy.data.objects.new("OpenDrainGrate", None)
    bpy.context.collection.objects.link(dg)

    # Recessed 14cm deep U-shaped concrete trench box beneath road level (z = 0 down to -0.145)
    add_box("DG_TrenchFloor", (0.98, 0.31, 0.024), loc=(0, 0, -0.140), mat=m_trench_conc, bevel=0.0, parent=dg)
    add_box("DG_TrenchWallL", (0.98, 0.032, 0.145), loc=(0, -0.155, -0.072), mat=m_trench_conc, bevel=0.004, parent=dg)
    add_box("DG_TrenchWallR", (0.98, 0.032, 0.145), loc=(0, 0.155, -0.072), mat=m_trench_conc, bevel=0.004, parent=dg)
    add_box("DG_TrenchEndA", (0.03, 0.31, 0.145), loc=(-0.485, 0, -0.072), mat=m_trench_conc, bevel=0.002, parent=dg)
    add_box("DG_TrenchEndB", (0.03, 0.31, 0.145), loc=(0.485, 0, -0.072), mat=m_trench_conc, bevel=0.002, parent=dg)

    # Dark glistening standing/flowing water surface inside the bottom of the drainage trench!
    add_box("DG_TrenchWater", (0.93, 0.27, 0.008), loc=(0, 0, -0.105), mat=m_trench_water, bevel=0.0, parent=dg)

    # Heavy beveled cast-iron grate outer seating frame at road surface (z = 0.002)
    add_box("DG_IronEdgeL", (0.96, 0.026, 0.026), loc=(0, -0.132, -0.004), mat=m_grate_iron, bevel=0.003, parent=dg)
    add_box("DG_IronEdgeR", (0.96, 0.026, 0.026), loc=(0, 0.132, -0.004), mat=m_grate_iron, bevel=0.003, parent=dg)
    add_box("DG_IronCapA", (0.026, 0.28, 0.026), loc=(-0.468, 0, -0.004), mat=m_grate_iron, bevel=0.003, parent=dg)
    add_box("DG_IronCapB", (0.026, 0.28, 0.026), loc=(0.468, 0, -0.004), mat=m_grate_iron, bevel=0.003, parent=dg)

    # 2 longitudinal iron support rods under the cross bars
    for sy in (-0.065, 0.065):
        add_box(f"DG_Support_{sy}", (0.92, 0.012, 0.014), loc=(0, sy, -0.014), mat=m_oxide, bevel=0.001, parent=dg)

    # 17 individually beveled iron grate bars with TRUE 2.6cm OPEN SLOTS between bars!
    for i in range(17):
        bx = -0.432 + i * 0.054
        add_box(f"DG_Bar_{i}", (0.016, 0.252, 0.024), loc=(bx, 0, -0.002), mat=m_worn_metal if i % 3 == 0 else m_grate_iron, bevel=0.0025, parent=dg)

    # ============================================================
    # 4. CURLED 3D WET FALLEN LEAF (Realistic cupped oval leaf with stem!)
    # ============================================================
    leaf_root = bpy.data.objects.new("CurledLeaf", None)
    bpy.context.collection.objects.link(leaf_root)
    bm = bmesh.new()
    # Diamond-oval curved leaf blade (7.5cm x 4.2cm) with subtle upward edge curl so wet edges catch light!
    v_stem = bm.verts.new((-0.048, 0.0, 0.003))
    v_base = bm.verts.new((-0.032, 0.0, 0.001))
    v_l1   = bm.verts.new((-0.012, -0.020, 0.007))
    v_r1   = bm.verts.new((-0.012,  0.020, 0.008))
    v_mid  = bm.verts.new(( 0.004,  0.0,   0.002))
    v_l2   = bm.verts.new(( 0.018, -0.017, 0.009))
    v_r2   = bm.verts.new(( 0.018,  0.016, 0.007))
    v_tip  = bm.verts.new(( 0.042,  0.002, 0.012))
    bm.faces.new((v_base, v_l1, v_mid))
    bm.faces.new((v_base, v_mid, v_r1))
    bm.faces.new((v_l1, v_l2, v_mid))
    bm.faces.new((v_mid, v_r2, v_r1))
    bm.faces.new((v_l2, v_tip, v_mid))
    bm.faces.new((v_mid, v_tip, v_r2))
    lmesh = bpy.data.meshes.new("CurledLeaf_Mesh")
    bm.to_mesh(lmesh)
    bm.free()
    lobj = bpy.data.objects.new("CurledLeaf_Blade", lmesh)
    bpy.context.collection.objects.link(lobj)
    set_smooth(lobj)
    lobj.data.materials.append(m_leaf_brown)
    lobj.parent = leaf_root

    # ============================================================
    # 5. LOOSE ANGULAR ASPHALT AGGREGATE PEBBLE (1.4cm stone)
    # ============================================================
    peb_root = bpy.data.objects.new("AsphaltPebble", None)
    bpy.context.collection.objects.link(peb_root)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.010, location=(0, 0, 0.005))
    peb = bpy.context.active_object
    peb.name = "Pebble_Stone"
    peb.scale = (1.35, 0.92, 0.62)
    bpy.ops.object.transform_apply(scale=True)
    peb.data.materials.append(m_pebble)
    peb.parent = peb_root

    # ============================================================
    # 6. DAMP CURLED RECEIPT / PAPER SCRAP (6.5cm x 11cm)
    # ============================================================
    pap_root = bpy.data.objects.new("PaperScrap", None)
    bpy.context.collection.objects.link(pap_root)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=4, y_subdivisions=5, size=1.0, location=(0, 0, 0.004))
    pap = bpy.context.active_object
    pap.name = "Receipt_Mesh"
    pap.scale = (0.068, 0.115, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    for v in pap.data.vertices:
        # Subtle damp edge curl clinging to wet road
        v.co.z += 0.004 * (abs(v.co.x) * 18.0) ** 2 + 0.002 * math.sin(v.co.y * 42.0)
    set_smooth(pap)
    pap.data.materials.append(m_paper)
    pap.parent = pap_root

    # ============================================================
    # 7. CIGARETTE BUTT (3.2cm discarded filter + damp paper)
    # ============================================================
    cig_root = bpy.data.objects.new("CigaretteButt", None)
    bpy.context.collection.objects.link(cig_root)
    add_cyl("Cig_Filter", 0.0042, 0.020, segs=8, loc=(-0.008, 0, 0.0042), rot=(0, math.pi/2, 0), mat=m_cig_filter, bevel=0.0, parent=cig_root)
    add_cyl("Cig_Paper", 0.0040, 0.014, segs=8, loc=(0.009, 0, 0.0040), rot=(0, math.pi/2, 0.08), mat=m_cig_tip, bevel=0.0, parent=cig_root)

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_PATH,
        export_format='GLB',
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_apply=True
    )
    print(f"Exported: {OUT_PATH} ({os.path.getsize(OUT_PATH)//1024} KB)")

if __name__ == "__main__":
    build_all()
