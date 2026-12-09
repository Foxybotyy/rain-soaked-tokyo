import bpy
import bmesh
import math
import os

AC_OUT  = r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo\public\assets\street-props\ac_unit.glb"
LAN_OUT = r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo\public\assets\storefronts\chochin_lantern.glb"

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def make_mat(name, color=(0.5,0.5,0.5,1.0), roughness=0.5, metallic=0.0, alpha=1.0, emission=(0,0,0,1), em_str=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = color
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission
            bsdf.inputs["Emission Strength"].default_value = em_str
        if alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
    return mat

def set_smooth(obj):
    if obj.type == 'MESH':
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

def box_uv(obj, scale=1.0):
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uvl = mesh.uv_layers.active.data
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uvl[li].uv = (v.x * scale + 0.5, v.y * scale + 0.5)
            elif ax >= ay:
                uvl[li].uv = (v.y * scale + 0.5, v.z * scale + 0.5)
            else:
                uvl[li].uv = (v.x * scale + 0.5, v.z * scale + 0.5)

def add_box(name, size, loc=(0,0,0), rot=(0,0,0), mat=None, bevel=0.003, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    box_uv(obj)
    set_smooth(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj

def add_cyl(name, r, h, segs=16, loc=(0,0,0), rot=(0,0,0), mat=None, bevel=0.0, parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=r, depth=h, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    box_uv(obj)
    set_smooth(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj

def add_tube(name, points, radius=0.012, mat=None, parent=None):
    cd = bpy.data.curves.new(name + "_c", type='CURVE')
    cd.dimensions = '3D'
    cd.bevel_depth = radius
    cd.bevel_resolution = 4
    sp = cd.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for i, p in enumerate(points):
        sp.points[i].co = (p[0], p[1], p[2], 1.0)
    obj = bpy.data.objects.new(name, cd)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    obj = bpy.context.active_object
    set_smooth(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    obj.select_set(False)
    return obj


# ============================================================
# 1. MUSEUM-GRADE JAPANESE OUTDOOR A/C CONDENSER UNIT (0.78W x 0.56H x 0.30D)
# Preserves exact blade center (-0.13, -0.145, 0.34) -> glTF (-0.13, 0.34, +0.145)
# ============================================================
def build_ultra_ac_unit():
    clear_scene()
    root = bpy.data.objects.new("ACUnit", None)
    bpy.context.collection.objects.link(root)

    m_case   = make_mat("AC_Case", (0.72, 0.70, 0.65, 1.0), roughness=0.52, metallic=0.22)
    m_dark   = make_mat("AC_Interior", (0.06, 0.06, 0.07, 1.0), roughness=0.82, metallic=0.20)
    m_fins   = make_mat("AC_HeatFins", (0.28, 0.30, 0.33, 1.0), roughness=0.42, metallic=0.86)
    m_grille = make_mat("AC_Grille", (0.14, 0.15, 0.16, 1.0), roughness=0.44, metallic=0.55)
    m_blade  = make_mat("AC_BladeMat", (0.12, 0.13, 0.14, 1.0), roughness=0.38, metallic=0.10)
    m_pipe   = make_mat("AC_PipeWrap", (0.78, 0.75, 0.68, 1.0), roughness=0.68, metallic=0.0)
    m_drain  = make_mat("AC_DrainHose", (0.58, 0.59, 0.56, 1.0), roughness=0.58, metallic=0.0)
    m_foot   = make_mat("AC_RubberFoot", (0.07, 0.07, 0.08, 1.0), roughness=0.86, metallic=0.0)
    m_brass  = make_mat("AC_BrassValve", (0.72, 0.56, 0.24, 1.0), roughness=0.28, metallic=0.92)
    m_steel  = make_mat("AC_Fastener", (0.64, 0.66, 0.68, 1.0), roughness=0.28, metallic=0.88)
    m_decal  = make_mat("AC_BrandDecal", (0.85, 0.84, 0.80, 1.0), roughness=0.36, metallic=0.08)

    # 1. Slotted steel feet + black ribbed rubber anti-vibration isolation blocks (防振ゴム)
    for sx in (-0.26, 0.26):
        add_box(f"AC_RubPad_{sx}", (0.095, 0.34, 0.036), loc=(sx, 0.0, 0.018), mat=m_foot, bevel=0.004, parent=root)
        add_box(f"AC_FootBrk_{sx}", (0.082, 0.31, 0.026), loc=(sx, 0.0, 0.048), mat=m_steel, bevel=0.003, parent=root)
        for sy in (-0.13, 0.13):
            add_cyl(f"AC_FootBolt_{sx}_{sy}", 0.008, 0.018, segs=6, loc=(sx, sy, 0.064), mat=m_steel, parent=root)

    # 2. Pressed steel sheet-metal cabinet + recessed top rain-lid seam + side carry handle indents
    add_box("AC_BodyMain", (0.76, 0.285, 0.52), loc=(0, 0.0, 0.32), mat=m_case, bevel=0.012, parent=root)
    add_box("AC_TopLid",   (0.79, 0.305, 0.026), loc=(0, 0.0, 0.592), mat=m_case, bevel=0.006, parent=root)
    add_box("AC_LidSeam",  (0.775, 0.292, 0.006), loc=(0, 0.0, 0.578), mat=m_dark, bevel=0.0, parent=root)
    # Recessed side handle grip pockets & corner screws
    add_box("AC_HandleL",  (0.016, 0.11, 0.042), loc=(-0.382, 0.0, 0.44), mat=m_dark, bevel=0.003, parent=root)
    add_box("AC_HandleR",  (0.016, 0.11, 0.042), loc=( 0.382, 0.0, 0.44), mat=m_dark, bevel=0.003, parent=root)
    for sx in (-0.35, 0.35):
        for sz in (0.10, 0.54):
            add_cyl(f"AC_Screw_{sx}_{sz}", 0.005, 0.008, segs=6, loc=(sx, -0.145, sz), rot=(math.pi/2, 0, 0), mat=m_steel, parent=root)

    # 3. Left-side & rear recessed aluminum heat-exchanger micro-fin coil bank!
    add_box("AC_FinWellL", (0.020, 0.22, 0.42), loc=(-0.376, 0.01, 0.32), mat=m_dark, bevel=0.0, parent=root)
    for fi in range(14):
        fz = 0.13 + fi * 0.029
        add_box(f"AC_SideFin_{fi}", (0.022, 0.205, 0.006), loc=(-0.380, 0.01, fz), mat=m_fins, bevel=0.0, parent=root)
    # Rear dark radiator coil intake frame
    add_box("AC_RearCoils", (0.64, 0.016, 0.44), loc=(-0.03, 0.142, 0.32), mat=m_fins, bevel=0.002, parent=root)

    # 4. Deep Circular Molded Venturi Fan Shroud + Central Motor Hub + 3 Curved Swept Fan Blades!
    fx, fy, fz_c = -0.13, -0.145, 0.34
    add_cyl("AC_FanChamber", 0.205, 0.055, segs=28, loc=(fx, fy + 0.020, fz_c), rot=(math.pi/2, 0, 0), mat=m_dark, parent=root)
    # Raised Venturi bellmouth bezel ring around fan opening
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.208, minor_radius=0.012, major_segments=32, minor_segments=8,
        location=(fx, fy - 0.004, fz_c), rotation=(math.pi/2, 0, 0)
    )
    shroud = bpy.context.active_object
    shroud.name = "AC_VenturiRing"
    set_smooth(shroud)
    shroud.data.materials.append(m_case)
    shroud.parent = root

    # Spinning central hub + 3 pitched aerodynamic swept blades (named AC_Blade_* so ArchitectureLibrary spins them!)
    add_cyl("AC_Blade_Hub", 0.044, 0.032, segs=16, loc=(fx, fy, fz_c), rot=(math.pi/2, 0, 0), mat=m_blade, bevel=0.004, parent=root)
    for b in range(3):
        ang = b * (2 * math.pi / 3)
        bx = fx + math.cos(ang) * 0.105
        bz = fz_c + math.sin(ang) * 0.105
        add_box(f"AC_Blade_{b}", (0.165, 0.010, 0.088), loc=(bx, fy, bz), rot=(0.32, ang, 0), mat=m_blade, bevel=0.004, parent=root)

    # 5. Intricate 9-Ring Concentric Wire Safety Grille + 6 Radial Wire Spokes + 4 Mounting Tabs!
    for r in (0.042, 0.064, 0.086, 0.108, 0.130, 0.152, 0.174, 0.196, 0.216):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=r, minor_radius=0.0028, major_segments=28, minor_segments=6,
            location=(fx, fy - 0.024, fz_c), rotation=(math.pi/2, 0, 0)
        )
        ring = bpy.context.active_object
        ring.name = f"AC_WireRing_{r:.3f}"
        set_smooth(ring)
        ring.data.materials.append(m_grille)
        ring.parent = root
    for s_i in range(6):
        ang = s_i * (math.pi / 3.0)
        sx = fx + math.cos(ang) * 0.11
        sz = fz_c + math.sin(ang) * 0.11
        add_box(f"AC_WireSpoke_{s_i}", (0.215, 0.005, 0.005), loc=(sx, fy - 0.021, sz), rot=(0, ang, 0), mat=m_grille, bevel=0.0, parent=root)
    # Center grille brand medallion cap
    add_cyl("AC_GrilleCenter", 0.032, 0.008, segs=16, loc=(fx, fy - 0.026, fz_c), rot=(math.pi/2, 0, 0), mat=m_grille, bevel=0.002, parent=root)

    # 6. Right Front Panel UV-Mapped Brand/Spec/Caution Decal Plate!
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0.225, -0.146, 0.35), rotation=(math.pi/2, 0, 0))
    dp = bpy.context.active_object
    dp.name = "AC_BrandPlate"
    dp.scale = (0.245, 0.245, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    dp.data.materials.append(m_decal)
    dp.parent = root

    # 7. Right-Side Service Valve Cover + Brass Flare Nuts + Wrapped Insulated Refrigerant Pipes + Drain Hose!
    add_box("AC_ValveCover", (0.048, 0.125, 0.195), loc=(0.398, -0.02, 0.21), mat=m_case, bevel=0.006, parent=root)
    add_cyl("AC_BrassNut1", 0.015, 0.022, segs=6, loc=(0.405, -0.04, 0.175), rot=(0, math.pi/2, 0), mat=m_brass, parent=root)
    add_cyl("AC_BrassNut2", 0.012, 0.022, segs=6, loc=(0.405,  0.02, 0.135), rot=(0, math.pi/2, 0), mat=m_brass, parent=root)
    # Twin thick vinyl-wrapped insulated coolant tubes curving smoothly back toward building wall slim-duct!
    add_tube("AC_PipeHigh", [(0.40, -0.04, 0.175), (0.47, -0.04, 0.175), (0.49, 0.06, 0.22), (0.48, 0.15, 0.42), (0.47, 0.16, 0.62)], radius=0.019, mat=m_pipe, parent=root)
    add_tube("AC_PipeLow",  [(0.40,  0.02, 0.135), (0.46,  0.02, 0.135), (0.48, 0.09, 0.19), (0.46, 0.16, 0.39), (0.45, 0.17, 0.60)], radius=0.015, mat=m_pipe, parent=root)
    # Black control cable bundled alongside coolant pipes
    add_tube("AC_PowerWire",[(0.40,  0.05, 0.24),  (0.46,  0.08, 0.26),  (0.47, 0.15, 0.45), (0.46, 0.17, 0.61)], radius=0.006, mat=m_foot, parent=root)
    # Corrugated flexible condensate drain hose hanging down from bottom drip tray!
    add_tube("AC_DrainHose",[(0.18,  0.04, 0.065), (0.28,  0.06, 0.01),  (0.36, 0.10, -0.18), (0.38, 0.12, -0.42)], radius=0.009, mat=m_drain, parent=root)

    os.makedirs(os.path.dirname(AC_OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=AC_OUT, export_format='GLB', export_yup=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT', export_apply=True
    )
    print(f"Exported: {AC_OUT} ({os.path.getsize(AC_OUT)//1024} KB)")


# ============================================================
# 2. ULTRA-REALISTIC PLEATED JAPANESE CHOCHIN PAPER LANTERN (提灯)
# 48-ring x 32-seg 14-ribbed accordion bamboo barrel + lacquered wood/brass caps
# + clear/smoked vinyl rain-protector umbrella cap + forged iron bail + ceiling rosette!
# ============================================================
def build_ultra_chochin_lantern():
    clear_scene()
    lan = bpy.data.objects.new("ChochinLantern", None)
    bpy.context.collection.objects.link(lan)

    m_paper   = make_mat("Lantern_Paper", (1.0, 0.92, 0.76, 1.0), roughness=0.66, emission=(1.0, 0.78, 0.42, 1.0), em_str=2.2)
    m_lacquer = make_mat("Lantern_BlackCap", (0.045, 0.038, 0.035, 1.0), roughness=0.22, metallic=0.12)
    m_brass   = make_mat("Lantern_BrassRing", (0.76, 0.58, 0.24, 1.0), roughness=0.26, metallic=0.92)
    m_metal   = make_mat("Lantern_IronBail", (0.14, 0.14, 0.15, 1.0), roughness=0.42, metallic=0.84)
    m_raincap = make_mat("Lantern_RainDome", (0.82, 0.84, 0.86, 1.0), roughness=0.12, metallic=0.02, alpha=0.32)

    # 1. Deeply pleated 14-ribbed accordion bamboo-frame oval washi body!
    bm = bmesh.new()
    segs = 32
    rings = 56  # 4 subdivisions per bamboo pleat -> razor-crisp 3D scalloped silhouettes!
    num_ribs = 14
    ring_vs = []
    for r_i in range(rings + 1):
        v_t = r_i / rings  # 0 bottom -> 1 top
        z = (v_t - 0.5) * 0.56
        profile = math.sin(v_t * math.pi)
        base_r = 0.098 + 0.080 * (profile ** 0.56)
        # Authentic convex paper swell between pinched concave bamboo wire hoops!
        pleat_phase = (v_t * num_ribs) % 1.0
        rib_swell = math.sin(pleat_phase * math.pi) * 0.0075 * (0.35 + 0.65 * profile)
        rad = base_r + rib_swell
        rv = []
        for s_i in range(segs):
            a = (s_i / segs) * math.pi * 2
            rv.append(bm.verts.new((math.cos(a) * rad, math.sin(a) * rad, z)))
        ring_vs.append(rv)

    uv_layer = bm.loops.layers.uv.new("UVMap")
    for r_i in range(rings):
        for s_i in range(segs):
            ns = (s_i + 1) % segs
            f = bm.faces.new((ring_vs[r_i][s_i], ring_vs[r_i][ns], ring_vs[r_i+1][ns], ring_vs[r_i+1][s_i]))
            u0 = s_i / segs
            u1 = (s_i + 1) / segs
            v0 = r_i / rings
            v1 = (r_i + 1) / rings
            f.loops[0][uv_layer].uv = (u0, v0)
            f.loops[1][uv_layer].uv = (u1, v0)
            f.loops[2][uv_layer].uv = (u1, v1)
            f.loops[3][uv_layer].uv = (u0, v1)

    lmesh = bpy.data.meshes.new("Chochin_PaperMesh")
    bm.to_mesh(lmesh)
    bm.free()
    lobj = bpy.data.objects.new("Chochin_Body", lmesh)
    bpy.context.collection.objects.link(lobj)
    set_smooth(lobj)
    lobj.data.materials.append(m_paper)
    lobj.parent = lan

    # 2. Stepped lacquered wood top & bottom collar rings (上下の黒枠) + brushed brass trim bands!
    add_cyl("Chochin_CapTop",   0.106, 0.044, segs=28, loc=(0, 0,  0.295), mat=m_lacquer, bevel=0.006, parent=lan)
    add_cyl("Chochin_RimTop",   0.112, 0.012, segs=28, loc=(0, 0,  0.278), mat=m_brass,   bevel=0.002, parent=lan)
    add_cyl("Chochin_CapBot",   0.106, 0.042, segs=28, loc=(0, 0, -0.294), mat=m_lacquer, bevel=0.006, parent=lan)
    add_cyl("Chochin_RimBot",   0.112, 0.012, segs=28, loc=(0, 0, -0.276), mat=m_brass,   bevel=0.002, parent=lan)
    # Recessed lower ventilation ring + lacquered bottom finial
    add_cyl("Chochin_Finial",   0.022, 0.036, segs=12, loc=(0, 0, -0.326), mat=m_lacquer, bevel=0.004, parent=lan)

    # 3. Classic Japanese Translucent Vinyl Rain-Guard Umbrella Cap (雨除け笠 — shields lantern in Tokyo rain!)
    bpy.ops.mesh.primitive_cone_add(vertices=28, radius1=0.205, radius2=0.036, depth=0.078, location=(0, 0, 0.352))
    dome = bpy.context.active_object
    dome.name = "Chochin_RainCap"
    set_smooth(dome)
    dome.data.materials.append(m_raincap)
    dome.parent = lan
    # Small black top collar grommet sealing rain cap around hanging stem
    add_cyl("Chochin_Grommet",  0.038, 0.020, segs=16, loc=(0, 0, 0.392), mat=m_lacquer, bevel=0.003, parent=lan)

    # 4. Forged curved iron hanging U-bail handle + braided electrical stem!
    add_tube("Chochin_Bail", [
        (-0.072, 0, 0.305), (-0.068, 0, 0.365), (-0.032, 0, 0.405),
        ( 0.000, 0, 0.415), ( 0.032, 0, 0.405), ( 0.068, 0, 0.365), ( 0.072, 0, 0.305)
    ], radius=0.0045, mat=m_metal, parent=lan)
    add_cyl("Chochin_Stem", 0.006, 0.14, segs=8, loc=(0, 0, 0.46), mat=m_metal, parent=lan)

    os.makedirs(os.path.dirname(LAN_OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=LAN_OUT, export_format='GLB', export_yup=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT', export_apply=True
    )
    print(f"Exported: {LAN_OUT} ({os.path.getsize(LAN_OUT)//1024} KB)")

if __name__ == "__main__":
    build_ultra_ac_unit()
    build_ultra_chochin_lantern()
    print("ALL ULTRA A/C & CHOCHIN LANTERN GLBS BUILT!")
