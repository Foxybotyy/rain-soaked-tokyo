import bpy
import bmesh
import math
import os

OUT_PATH = r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo\public\assets\street-props\poles_and_bins.glb"

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def make_mat(name, color=(0.5,0.5,0.5,1.0), roughness=0.5, metallic=0.0, emission=(0,0,0,1), em_str=0.0):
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

def add_cyl(name, r, h, segs=18, loc=(0,0,0), rot=(0,0,0), mat=None, bevel=0.0, parent=None):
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

def add_tube(name, points, radius=0.012, mat=None, parent=None, closed=False):
    cd = bpy.data.curves.new(name + "_c", type='CURVE')
    cd.dimensions = '3D'
    cd.bevel_depth = radius
    cd.bevel_resolution = 4
    sp = cd.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for i, p in enumerate(points):
        sp.points[i].co = (p[0], p[1], p[2], 1.0)
    sp.use_cyclic_u = closed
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

def build_all():
    clear_scene()

    # Semantic materials (upgraded with TSL wet/weathered shaders in Three.js!)
    m_galv       = make_mat("Pole_GalvSteel", (0.44, 0.46, 0.48, 1.0), roughness=0.42, metallic=0.80)
    m_tf_grey    = make_mat("Pole_TransformerPaint", (0.36, 0.39, 0.41, 1.0), roughness=0.46, metallic=0.52)
    m_rust       = make_mat("Pole_RustedIron", (0.24, 0.19, 0.16, 1.0), roughness=0.66, metallic=0.62)
    m_porc_white = make_mat("Pole_PorcelainWhite", (0.86, 0.85, 0.82, 1.0), roughness=0.14, metallic=0.0)
    m_porc_brown = make_mat("Pole_PorcelainBrown", (0.26, 0.13, 0.08, 1.0), roughness=0.16, metallic=0.0)
    m_cable      = make_mat("Pole_BlackCable", (0.06, 0.06, 0.07, 1.0), roughness=0.52, metallic=0.15)
    m_closure    = make_mat("Pole_SpliceClosure", (0.10, 0.11, 0.12, 1.0), roughness=0.46, metallic=0.12)
    m_lamp_body  = make_mat("Pole_LampAlum", (0.46, 0.48, 0.50, 1.0), roughness=0.38, metallic=0.72)
    m_lamp_lens  = make_mat("Pole_LampLED", (0.94, 0.98, 1.0, 1.0), roughness=0.10, emission=(0.92, 0.97, 1.0, 1.0), em_str=8.0)
    m_chrome     = make_mat("Pole_Stainless", (0.76, 0.78, 0.80, 1.0), roughness=0.22, metallic=0.92)
    m_guard_yel  = make_mat("Pole_YellowGuard", (0.82, 0.64, 0.08, 1.0), roughness=0.38, metallic=0.05)

    # Trash / Recycling Bin Materials
    m_bin_poly_grey = make_mat("Bin_GreyPoly", (0.48, 0.49, 0.47, 1.0), roughness=0.46, metallic=0.04)
    m_bin_poly_lid  = make_mat("Bin_DarkGreyLid", (0.34, 0.36, 0.37, 1.0), roughness=0.40, metallic=0.06)
    m_bin_v_blue    = make_mat("Bin_VendingBlue", (0.12, 0.28, 0.58, 1.0), roughness=0.34, metallic=0.42)
    m_bin_v_white   = make_mat("Bin_VendingWhite", (0.78, 0.80, 0.82, 1.0), roughness=0.36, metallic=0.35)
    m_bin_dark_in   = make_mat("Bin_DarkInterior", (0.03, 0.03, 0.04, 1.0), roughness=0.88, metallic=0.0)
    m_bin_liner     = make_mat("Bin_PlasticLiner", (0.28, 0.31, 0.34, 1.0), roughness=0.28, metallic=0.0)
    m_bin_label_s   = make_mat("Bin_StreetLabel", (0.86, 0.85, 0.82, 1.0), roughness=0.42, metallic=0.0)
    m_bin_label_v   = make_mat("Bin_VendingLabel", (0.86, 0.88, 0.90, 1.0), roughness=0.38, metallic=0.0)
    m_bin_wire      = make_mat("Bin_WireMesh", (0.24, 0.25, 0.27, 1.0), roughness=0.42, metallic=0.78)

    # ============================================================
    # 1. ULTRA-DETAILED JAPANESE TEPCO POLE TRANSFORMER ASSEMBLY
    # Includes steel pole clamp bands, cooling fins, lid bolts, porcelain high-voltage
    # bushings, secondary low-voltage side lugs, & looped jumper lead cables!
    # ============================================================
    tf = bpy.data.objects.new("TEPCO_Transformer", None)
    bpy.context.collection.objects.link(tf)

    # Dual steel strap bands clamping tightly around concrete pole at origin (x=0, y=0)
    for bz in (-0.28, 0.28):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.145, minor_radius=0.015, major_segments=22, minor_segments=8, location=(0, 0, bz))
        band = bpy.context.active_object
        band.name = f"TF_PoleBand_{bz:.2f}"
        band.scale = (1.0, 1.0, 2.2)
        bpy.ops.object.transform_apply(scale=True)
        set_smooth(band)
        band.data.materials.append(m_galv)
        band.parent = tf
        # Bolted standoff hanger lug connecting pole band to transformer tank (+Y offset)
        add_box(f"TF_MountArm_{bz:.2f}", (0.14, 0.24, 0.08), loc=(0, 0.22, bz), mat=m_rust, bevel=0.004, parent=tf)

    # Main cylindrical transformer drum (offset to y = +0.44m from pole centerline)
    ty = 0.44
    add_cyl("TF_DrumBody", 0.23, 0.84, segs=24, loc=(0, ty, 0), mat=m_tf_grey, bevel=0.014, parent=tf)
    add_cyl("TF_TopFlange", 0.255, 0.042, segs=24, loc=(0, ty, 0.415), mat=m_galv, bevel=0.006, parent=tf)
    add_cyl("TF_BotBase", 0.242, 0.036, segs=24, loc=(0, ty, -0.415), mat=m_rust, bevel=0.005, parent=tf)
    # 12 vertical radiator cooling ribs around tank perimeter
    for i in range(12):
        a = (i / 12.0) * math.pi * 2
        add_box(f"TF_Fin_{i}", (0.068, 0.014, 0.64), loc=(math.cos(a)*0.245, ty + math.sin(a)*0.245, -0.02), rot=(0, 0, a), mat=m_tf_grey, bevel=0.002, parent=tf)
    # 8 lid perimeter bolts + lifting eyes
    for i in range(8):
        a = (i / 8.0) * math.pi * 2
        add_cyl(f"TF_LidBolt_{i}", 0.009, 0.028, segs=6, loc=(math.cos(a)*0.238, ty + math.sin(a)*0.238, 0.445), mat=m_chrome, parent=tf)
    # Two ribbed brown porcelain high-voltage primary bushings rising cleanly from top lid
    for sx in (-0.11, 0.11):
        add_cyl(f"TF_HVBush_{sx}", 0.026, 0.24, segs=14, loc=(sx, ty + 0.04, 0.54), rot=(-0.14, sx * 0.45, 0), mat=m_porc_brown, parent=tf)
        for rz in (0.49, 0.53, 0.57, 0.61):
            add_cyl(f"TF_HVBell_{sx}_{rz}", 0.046, 0.016, segs=14, loc=(sx * 1.15, ty + 0.05, rz), mat=m_porc_brown, parent=tf)
        # Curving insulated high-voltage jumper wire rising up toward upper 6.6kV cutout fuses!
        add_tube(f"TF_HVLead_{sx}", [
            (sx * 1.25, ty + 0.06, 0.65),
            (sx * 1.65, ty + 0.02, 0.88),
            (sx * 1.45, ty - 0.18, 1.12),
            (sx * 0.90, ty - 0.36, 1.32)
        ], radius=0.010, mat=m_cable, parent=tf)
    # Three white low-voltage secondary side bushings projecting out the side of the drum + drip loops!
    for idx, bz in enumerate((-0.14, 0.0, 0.14)):
        add_cyl(f"TF_LVBush_{idx}", 0.022, 0.12, segs=12, loc=(0.24, ty + bz * 0.8, 0.24), rot=(0, math.pi/2, 0), mat=m_porc_white, parent=tf)
        add_tube(f"TF_LVLead_{idx}", [
            (0.29, ty + bz * 0.8, 0.24),
            (0.36, ty + bz * 0.8, 0.14),
            (0.26, ty + bz * 0.8 - 0.22, 0.04),
            (0.12, 0.06, -0.08 - idx * 0.06)
        ], radius=0.0085, mat=m_cable, parent=tf)
    # Oil drain valve tap at lower front
    add_cyl("TF_DrainValve", 0.018, 0.08, segs=8, loc=(0, ty + 0.24, -0.32), rot=(math.pi/2, 0, 0), mat=m_rust, parent=tf)

    # ============================================================
    # 2. ULTRA-DETAILED JAPANESE GALVANIZED CROSSARM + V-BRACES + CERAMIC INSULATORS + FUSE CUTOUTS
    # ============================================================
    ca = bpy.data.objects.new("TEPCO_Crossarm", None)
    bpy.context.collection.objects.link(ca)
    # Pole saddle clamp ring at origin
    bpy.ops.mesh.primitive_torus_add(major_radius=0.132, minor_radius=0.014, major_segments=20, minor_segments=8, location=(0, 0, 0))
    cl = bpy.context.active_object
    cl.name = "CA_PoleClamp"
    cl.scale = (1.0, 1.0, 2.5)
    bpy.ops.object.transform_apply(scale=True)
    set_smooth(cl)
    cl.data.materials.append(m_galv)
    cl.parent = ca
    # Galvanized steel L-angle crossarm bar (1.80m wide) offset cleanly against pole face
    add_box("CA_MainBar", (1.82, 0.085, 0.085), loc=(0, -0.14, 0), mat=m_galv, bevel=0.005, parent=ca)
    # Heavy diagonal flat-bar steel V-braces bolted down to a lower pole clamp!
    add_box("CA_BraceL", (0.82, 0.016, 0.042), loc=(-0.31, -0.11, -0.28), rot=(0, math.radians(44), 0), mat=m_galv, bevel=0.002, parent=ca)
    add_box("CA_BraceR", (0.82, 0.016, 0.042), loc=(0.31, -0.11, -0.28), rot=(0, math.radians(-44), 0), mat=m_galv, bevel=0.002, parent=ca)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.138, minor_radius=0.012, major_segments=20, minor_segments=6, location=(0, 0, -0.56))
    cl2 = bpy.context.active_object
    cl2.name = "CA_LowerClamp"
    set_smooth(cl2)
    cl2.data.materials.append(m_galv)
    cl2.parent = ca
    # 4 ribbed porcelain pin insulators on top + 2 hanging porcelain drop-out fuse cutouts underneath!
    for ix in (-0.78, -0.36, 0.36, 0.78):
        add_cyl(f"CA_Pin_{ix}", 0.011, 0.12, segs=8, loc=(ix, -0.14, 0.08), mat=m_galv, parent=ca)
        add_cyl(f"CA_InsBody_{ix}", 0.036, 0.085, segs=14, loc=(ix, -0.14, 0.14), mat=m_porc_white, bevel=0.006, parent=ca)
        add_cyl(f"CA_InsSkirt_{ix}", 0.052, 0.022, segs=14, loc=(ix, -0.14, 0.125), mat=m_porc_white, parent=ca)
        add_cyl(f"CA_InsCap_{ix}", 0.044, 0.022, segs=14, loc=(ix, -0.14, 0.165), mat=m_porc_white, parent=ca)
    # Iconic Japanese angled white porcelain fuse cutouts (高圧カットアウト) mounted below crossarm
    for fx in (-0.54, 0.54):
        add_box(f"CA_CutoutBrk_{fx}", (0.04, 0.14, 0.04), loc=(fx, -0.20, -0.05), mat=m_galv, bevel=0.002, parent=ca)
        add_cyl(f"CA_CutoutBody_{fx}", 0.042, 0.18, segs=12, loc=(fx, -0.26, -0.14), rot=(0.35, 0, 0), mat=m_porc_white, bevel=0.006, parent=ca)

    # ============================================================
    # 3. JAPANESE BACKSTREET LED STREETLAMP + PHOTOCELL BREAKER + CURVED CONDUIT (Extends +X)
    # ============================================================
    sl = bpy.data.objects.new("TEPCO_Streetlamp", None)
    bpy.context.collection.objects.link(sl)
    # Twin galvanized steel pole clamp bands + grey control breaker box on pole trunk!
    for bz in (-0.12, 0.12):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.152, minor_radius=0.012, major_segments=20, minor_segments=6, location=(0, 0, bz))
        b = bpy.context.active_object
        b.name = f"SL_Band_{bz:.2f}"
        set_smooth(b)
        b.data.materials.append(m_galv)
        b.parent = sl
    add_box("SL_MountPlate", (0.08, 0.12, 0.34), loc=(0.16, 0, 0), mat=m_galv, bevel=0.004, parent=sl)
    # Small grey automatic dusk-to-dawn photocell breaker box mounted just below bracket!
    add_box("SL_ControlBox", (0.12, 0.16, 0.22), loc=(-0.16, 0.08, -0.22), mat=m_tf_grey, bevel=0.006, parent=sl)
    add_cyl("SL_Photocell", 0.022, 0.035, segs=12, loc=(-0.16, 0.08, -0.095), mat=m_porc_white, parent=sl)
    # Sweeping curved galvanized steel pipe bracket arm + twin diagonal triangular under-braces!
    add_tube("SL_MainArm", [
        (0.16, 0, 0.08), (0.48, 0, 0.32), (0.98, 0, 0.52), (1.42, 0, 0.58), (1.68, 0, 0.56)
    ], radius=0.022, mat=m_galv, parent=sl)
    add_tube("SL_UnderStrut", [(0.16, 0, -0.10), (0.82, 0, 0.44)], radius=0.012, mat=m_galv, parent=sl)
    add_tube("SL_CollarBrace", [(0.48, 0, 0.12), (0.48, 0, 0.31)], radius=0.009, mat=m_galv, parent=sl)
    # Cast-aluminum Japanese streetlamp cobra housing with deep heat-sink fins, top photocell sensor & multi-LED optic array!
    add_box("SL_HeadBody", (0.52, 0.22, 0.072), loc=(1.84, 0, 0.568), mat=m_lamp_body, bevel=0.016, parent=sl)
    add_cyl("SL_TopSensor", 0.022, 0.036, segs=12, loc=(1.74, 0, 0.620), mat=m_porc_white, bevel=0.004, parent=sl)
    for rx in (1.66, 1.72, 1.78, 1.84, 1.90, 1.96, 2.02):
        add_box(f"SL_Fin_{rx:.2f}", (0.012, 0.18, 0.024), loc=(rx, 0, 0.608), mat=m_lamp_body, bevel=0.002, parent=sl)
    add_box("SL_LensRim", (0.42, 0.175, 0.024), loc=(1.86, 0, 0.526), mat=m_rust, bevel=0.004, parent=sl)
    # 6 distinct glowing high-output COB LED emitter modules recessed inside aluminum bezel!
    for ix in (-0.11, 0.0, 0.11):
        for iy in (-0.032, 0.032):
            add_box(f"SL_LEDChip_{ix}_{iy}", (0.088, 0.050, 0.012), loc=(1.86 + ix, iy, 0.517), mat=m_lamp_lens, bevel=0.002, parent=sl)
    # Thin outer protective glass diffuser skirt
    add_box("SL_LensEmissive", (0.38, 0.145, 0.008), loc=(1.86, 0, 0.514), mat=m_lamp_lens, bevel=0.002, parent=sl)

    # ============================================================
    # 3B. TEPCO RIBBED BROWN PORCELAIN DEAD-END STRAIN INSULATOR + RISER WEATHERHEAD!
    # ============================================================
    de = bpy.data.objects.new("TEPCO_DeadEndInsulator", None)
    bpy.context.collection.objects.link(de)
    add_box("DE_Clevis", (0.042, 0.06, 0.038), loc=(0, 0, 0), mat=m_galv, bevel=0.003, parent=de)
    for dy in (0.06, 0.12, 0.18):
        add_cyl(f"DE_Disc_{dy}", 0.048, 0.028, segs=14, loc=(0, dy, 0), rot=(math.pi/2, 0, 0), mat=m_porc_brown, bevel=0.005, parent=de)
    add_cyl("DE_Rod", 0.012, 0.24, segs=8, loc=(0, 0.12, 0), rot=(math.pi/2, 0, 0), mat=m_galv, parent=de)
    add_box("DE_Clamp", (0.032, 0.075, 0.032), loc=(0, 0.24, 0), mat=m_rust, bevel=0.003, parent=de)

    rw = bpy.data.objects.new("TEPCO_RiserWeatherhead", None)
    bpy.context.collection.objects.link(rw)
    add_tube("RW_Conduit", [(0, 0, 0), (0, 0, 3.85), (0, -0.06, 4.02), (0, -0.14, 3.94)], radius=0.024, mat=m_galv, parent=rw)
    add_cyl("RW_Cap", 0.042, 0.055, segs=12, loc=(0, -0.14, 3.92), rot=(0.4, 0, 0), mat=m_rust, bevel=0.004, parent=rw)
    for cz in (0.55, 1.55, 2.55, 3.55):
        add_box(f"RW_Strap_{cz}", (0.068, 0.055, 0.026), loc=(0, 0.022, cz), mat=m_galv, bevel=0.002, parent=rw)

    # ============================================================
    # 4. ICONIC JAPANESE COILED FIBER-OPTIC RESERVE LOOP + NTT SPLICE CLOSURE + WIRE RACK
    # ============================================================
    ntt = bpy.data.objects.new("NTT_TelecomHardware", None)
    bpy.context.collection.objects.link(ntt)
    # Pole mounting band + steel bracket
    bpy.ops.mesh.primitive_torus_add(major_radius=0.158, minor_radius=0.012, major_segments=20, minor_segments=6, location=(0, 0, 0))
    nb = bpy.context.active_object
    nb.name = "NTT_Band"
    set_smooth(nb)
    nb.data.materials.append(m_galv)
    nb.parent = ntt
    # Cylindrical black ribbed NTT fiber splice closure (クロージャー) hung horizontally beside pole!
    add_cyl("NTT_Closure", 0.095, 0.54, segs=16, loc=(0.0, 0.24, 0.12), rot=(0, math.pi/2, 0), mat=m_closure, bevel=0.010, parent=ntt)
    for sx in (-0.18, 0.0, 0.18):
        add_cyl(f"NTT_Rib_{sx}", 0.104, 0.024, segs=16, loc=(sx, 0.24, 0.12), rot=(0, math.pi/2, 0), mat=m_cable, parent=ntt)
    # Signature coiled black fiber-optic reserve cable loop (余長コイル — 3 slightly offset overlapping coils!)
    for idx, (ox, oy, oz) in enumerate(((0.0, 0.21, -0.18), (0.012, 0.225, -0.17), (-0.010, 0.20, -0.19))):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.22, minor_radius=0.011, major_segments=28, minor_segments=8, location=(ox, oy, oz), rotation=(math.pi/2, 0, 0.12 * idx))
        coil = bpy.context.active_object
        coil.name = f"NTT_FiberCoil_{idx}"
        set_smooth(coil)
        coil.data.materials.append(m_cable)
        coil.parent = ntt
    # Secondary vertical 3-spool low-voltage porcelain wire rack on opposite side of pole
    add_box("NTT_RackBar", (0.035, 0.06, 0.52), loc=(0, -0.20, 0.0), mat=m_galv, bevel=0.003, parent=ntt)
    for rz in (-0.18, 0.0, 0.18):
        add_cyl(f"NTT_Spool_{rz}", 0.032, 0.055, segs=12, loc=(0, -0.25, rz), mat=m_porc_white, bevel=0.005, parent=ntt)

    # ============================================================
    # 5. ULTRA-REALISTIC JAPANESE 70L GREY OUTDOOR STREET TRASH BIN (Right Foreground Hero!)
    # Ribbed tapered polypropylene body, rolled rim, side carry handles, stainless locking
    # lid clamps, angled weatherproof hinged hood lid, molded sorting decal, rubber feet!
    # ============================================================
    sbin = bpy.data.objects.new("StreetTrashBin", None)
    bpy.context.collection.objects.link(sbin)

    # 4 recessed rubber base pads + reinforced base plinth
    for sx in (-0.14, 0.14):
        for sy in (-0.16, 0.16):
            add_cyl(f"SB_Foot_{sx}_{sy}", 0.022, 0.018, segs=10, loc=(sx, sy, 0.009), mat=m_bin_dark_in, parent=sbin)

    # Tapered beveled rectangular bin tub (wider at top 0.42x0.44, narrower at bottom 0.35x0.37, height 0.64m!)
    bm = bmesh.new()
    bx0, by0 = 0.175, 0.185
    bx1, by1 = 0.212, 0.222
    z0, z1 = 0.016, 0.645
    v = [
        bm.verts.new((-bx0, -by0, z0)), bm.verts.new(( bx0, -by0, z0)),
        bm.verts.new(( bx0,  by0, z0)), bm.verts.new((-bx0,  by0, z0)),
        bm.verts.new((-bx1, -by1, z1)), bm.verts.new(( bx1, -by1, z1)),
        bm.verts.new(( bx1,  by1, z1)), bm.verts.new((-bx1,  by1, z1)),
    ]
    bm.faces.new((v[0], v[3], v[2], v[1]))
    bm.faces.new((v[4], v[5], v[6], v[7]))
    bm.faces.new((v[0], v[1], v[5], v[4]))
    bm.faces.new((v[1], v[2], v[6], v[5]))
    bm.faces.new((v[2], v[3], v[7], v[6]))
    bm.faces.new((v[3], v[0], v[4], v[7]))
    tmesh = bpy.data.meshes.new("SB_TubMesh")
    bm.to_mesh(tmesh)
    bm.free()
    tub = bpy.data.objects.new("SB_Tub", tmesh)
    bpy.context.collection.objects.link(tub)
    add_bevel(tub, width=0.018, segments=3)
    box_uv(tub)
    set_smooth(tub)
    tub.data.materials.append(m_bin_poly_grey)
    tub.parent = sbin

    # Vertical structural strengthening ribs molded into front & sides!
    for rx in (-0.11, 0.0, 0.11):
        add_box(f"SB_FrontRib_{rx}", (0.016, 0.018, 0.50), loc=(rx, -0.205, 0.33), rot=(-0.055, 0, 0), mat=m_bin_poly_grey, bevel=0.004, parent=sbin)
        add_box(f"SB_BackRib_{rx}", (0.016, 0.018, 0.50), loc=(rx, 0.205, 0.33), rot=(0.055, 0, 0), mat=m_bin_poly_grey, bevel=0.004, parent=sbin)
    # Thick rolled upper rim collar + molded side carry handles + stainless metal locking side latches!
    add_box("SB_RimCollar", (0.452, 0.472, 0.046), loc=(0, 0, 0.635), mat=m_bin_poly_grey, bevel=0.010, parent=sbin)
    for sx in (-0.232, 0.232):
        add_box(f"SB_Handle_{sx}", (0.036, 0.14, 0.034), loc=(sx, 0, 0.625), mat=m_bin_poly_lid, bevel=0.006, parent=sbin)
        # Stainless steel clamp latch locking lid onto tub rim!
        add_box(f"SB_Latch_{sx}", (0.018, 0.058, 0.11), loc=(sx * 1.02, 0, 0.675), mat=m_chrome, bevel=0.003, parent=sbin)
    # Angled weatherproof domed/hooded top lid with push-swing flap & top grab handle!
    add_box("SB_LidBase", (0.464, 0.484, 0.055), loc=(0, 0, 0.680), mat=m_bin_poly_lid, bevel=0.012, parent=sbin)
    add_box("SB_LidHood", (0.442, 0.435, 0.145), loc=(0, 0.015, 0.768), rot=(-0.06, 0, 0), mat=m_bin_poly_lid, bevel=0.022, parent=sbin)
    # Recessed dark swing-flap opening on front of lid!
    add_box("SB_FlapRecess", (0.31, 0.045, 0.105), loc=(0, -0.195, 0.765), mat=m_bin_dark_in, bevel=0.004, parent=sbin)
    add_box("SB_SwingFlap", (0.285, 0.016, 0.088), loc=(0, -0.190, 0.772), rot=(0.14, 0, 0), mat=m_bin_poly_grey, bevel=0.004, parent=sbin)
    add_box("SB_TopGrip", (0.14, 0.032, 0.026), loc=(0, 0.04, 0.848), mat=m_bin_dark_in, bevel=0.005, parent=sbin)
    # Subtle dark trash-bag liner edge peeking out slightly beneath lid seam (hyper-authentic street detail!)
    add_box("SB_BagPeek", (0.16, 0.018, 0.042), loc=(0.06, -0.228, 0.630), rot=(0.24, 0, 0.18), mat=m_bin_liner, bevel=0.004, parent=sbin)
    # Front UV-mapped Japanese municipal sorting label plate
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, -0.214, 0.44), rotation=(math.pi/2 - 0.055, 0, 0))
    lbl = bpy.context.active_object
    lbl.name = "SB_LabelPlate"
    lbl.scale = (0.22, 0.22, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    lbl.data.materials.append(m_bin_label_s)
    lbl.parent = sbin

    # ============================================================
    # 6. ULTRA-REALISTIC JAPANESE VENDING MACHINE RECYCLING BOX (自販機横リサイクルボックス)
    # Sheet-metal cabinet with recessed front service door, key lock, beveled white/grey hood
    # with REAL 3D RECESSED OPEN DROP CHUTES (circular can slot + PET bottle slot) & dark liner inside!
    # ============================================================
    vbin = bpy.data.objects.new("VendingRecycleBin", None)
    bpy.context.collection.objects.link(vbin)

    for sx in (-0.15, 0.15):
        for sy in (-0.14, 0.14):
            add_cyl(f"VB_Foot_{sx}_{sy}", 0.018, 0.024, segs=10, loc=(sx, sy, 0.012), mat=m_bin_dark_in, parent=vbin)

    # Sheet-metal blue lower cabinet + recessed service door seam + chrome lock knob
    add_box("VB_Cabinet", (0.39, 0.36, 0.62), loc=(0, 0, 0.33), mat=m_bin_v_blue, bevel=0.012, parent=vbin)
    add_box("VB_FrontDoor", (0.35, 0.016, 0.56), loc=(0, -0.180, 0.33), mat=m_bin_v_blue, bevel=0.005, parent=vbin)
    add_cyl("VB_DoorLock", 0.014, 0.018, segs=12, loc=(0.13, -0.192, 0.52), rot=(math.pi/2, 0, 0), mat=m_chrome, parent=vbin)

    # Front UV-mapped Japanese recycling instruction sticker ("あきかん・ペットボトル専用")
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(-0.01, -0.190, 0.34), rotation=(math.pi/2, 0, 0))
    vlbl = bpy.context.active_object
    vlbl.name = "VB_FrontSticker"
    vlbl.scale = (0.30, 0.44, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    vlbl.data.materials.append(m_bin_label_v)
    vlbl.parent = vbin

    # Sloped white/grey molded fiberglass hood top with REAL 3D OPEN RECESSED CHUTE COLLARS!
    # Rear hood wall, side walls, top sloped roof, front lower apron leaving recessed dark cavity!
    add_box("VB_HoodBack", (0.41, 0.06, 0.24), loc=(0, 0.15, 0.75), mat=m_bin_v_white, bevel=0.010, parent=vbin)
    add_box("VB_HoodTop", (0.41, 0.38, 0.045), loc=(0, 0.0, 0.865), rot=(-0.16, 0, 0), mat=m_bin_v_white, bevel=0.010, parent=vbin)
    for sx in (-0.185, 0.185):
        add_box(f"VB_HoodSide_{sx}", (0.042, 0.36, 0.23), loc=(sx, 0, 0.75), mat=m_bin_v_white, bevel=0.008, parent=vbin)
    add_box("VB_HoodFrontFace", (0.37, 0.032, 0.18), loc=(0, -0.165, 0.73), rot=(0.16, 0, 0), mat=m_bin_v_white, bevel=0.006, parent=vbin)
    # Dark deep shadowed interior trash-bag chamber visible through both open holes!
    add_box("VB_InnerVoid", (0.31, 0.22, 0.17), loc=(0, -0.02, 0.73), mat=m_bin_dark_in, bevel=0.0, parent=vbin)
    # Two raised rolled stainless-steel drop-hole collars with deep black openings (Left = Can, Right = PET Bottle!)
    for sx in (-0.088, 0.088):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.056, minor_radius=0.011, major_segments=20, minor_segments=8, location=(sx, -0.180, 0.745), rotation=(math.pi/2 + 0.16, 0, 0))
        collar = bpy.context.active_object
        collar.name = f"VB_HoleCollar_{sx}"
        set_smooth(collar)
        collar.data.materials.append(m_chrome)
        collar.parent = vbin
        add_cyl(f"VB_HoleDark_{sx}", 0.051, 0.045, segs=18, loc=(sx, -0.168, 0.742), rot=(math.pi/2 + 0.16, 0, 0), mat=m_bin_dark_in, parent=vbin)

    # ============================================================
    # 7. COMPACT JAPANESE WIRE-MESH / PERFORATED ALLEY CAN BIN (Variety!)
    # ============================================================
    wbin = bpy.data.objects.new("WireAlleyBin", None)
    bpy.context.collection.objects.link(wbin)
    add_cyl("WB_BasePan", 0.175, 0.04, segs=18, loc=(0, 0, 0.02), mat=m_bin_wire, bevel=0.004, parent=wbin)
    # Translucent inner liner bag visible right through the steel mesh ribs!
    add_cyl("WB_InnerBag", 0.152, 0.56, segs=16, loc=(0, 0, 0.31), mat=m_bin_liner, parent=wbin)
    for rz in (0.04, 0.22, 0.40, 0.58):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.175 + rz * 0.04, minor_radius=0.006, major_segments=20, minor_segments=6, location=(0, 0, rz))
        rg = bpy.context.active_object
        rg.name = f"WB_Ring_{rz:.2f}"
        set_smooth(rg)
        rg.data.materials.append(m_bin_wire)
        rg.parent = wbin
    for i in range(14):
        a = (i / 14.0) * math.pi * 2
        add_tube(f"WB_Rod_{i}", [
            (math.cos(a)*0.175, math.sin(a)*0.175, 0.03),
            (math.cos(a)*0.200, math.sin(a)*0.200, 0.59)
        ], radius=0.0045, mat=m_bin_wire, parent=wbin)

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
