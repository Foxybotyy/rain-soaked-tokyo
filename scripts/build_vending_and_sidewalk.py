import bpy
import bmesh
import math
import os

VM_OUT = r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo\public\assets\vending-machines\vending_machine.glb"
SW_OUT = r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo\public\assets\road\sidewalk_kit.glb"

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

def add_bevel(obj, width=0.005, segments=2):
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

def add_box(name, size, loc=(0,0,0), rot=(0,0,0), mat=None, bevel=0.004, parent=None):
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

def add_tube(name, points, radius=0.008, mat=None, parent=None):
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

def add_labeled_drink(name, kind, drink_idx, loc, mat_label, mat_metal, mat_cap, parent):
    """
    Creates a realistic contoured 3D Japanese PET bottle or tapered aluminum beverage can
    UV-mapped cleanly to band `drink_idx` (0..7) of our 8-drink Japanese label atlas!
    """
    bm = bmesh.new()
    segs = 16
    half = segs // 2
    if kind == "pet":
        # Contoured 500ml Japanese PET bottle profile: (z, radius)
        profile = [
            (0.000, 0.024), (0.012, 0.027), (0.048, 0.0265), (0.068, 0.0245),
            (0.095, 0.0268), (0.118, 0.0260), (0.145, 0.0155), (0.162, 0.0110)
        ]
    elif kind == "can350":
        # Tapered 350ml aluminum soda/tea can
        profile = [
            (0.000, 0.024), (0.008, 0.027), (0.112, 0.027), (0.122, 0.024), (0.125, 0.024)
        ]
    else:
        # Compact 190ml Japanese hot/cold canned coffee
        profile = [
            (0.000, 0.022), (0.006, 0.024), (0.096, 0.024), (0.104, 0.022), (0.106, 0.022)
        ]

    rings = []
    for z, r in profile:
        row = []
        for s in range(segs):
            a = (s / segs) * math.pi * 2
            row.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
        rings.append(row)

    uv_l = bm.loops.layers.uv.new("UVMap")
    u_min = (drink_idx / 8.0) + 0.004
    u_span = (1.0 / 8.0) - 0.008
    z_max = profile[-1][0]

    for r_i in range(len(rings) - 1):
        v0 = profile[r_i][0] / z_max
        v1 = profile[r_i + 1][0] / z_max
        for s in range(segs):
            ns = (s + 1) % segs
            f = bm.faces.new((rings[r_i][s], rings[r_i][ns], rings[r_i+1][ns], rings[r_i+1][s]))
            # Wrap beverage label cleanly across front 180 deg (s = 8..16 facing -Y) & back 180 deg!
            sm = s % half
            u0 = u_min + (sm / half) * u_span
            u1 = u_min + ((sm + 1) / half) * u_span
            f.loops[0][uv_l].uv = (u0, v0)
            f.loops[1][uv_l].uv = (u1, v0)
            f.loops[2][uv_l].uv = (u1, v1)
            f.loops[3][uv_l].uv = (u0, v1)

    # Top lid face
    bm.faces.new(rings[-1])
    mesh = bpy.data.meshes.new(name + "_m")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    set_smooth(obj)
    obj.data.materials.append(mat_label)
    obj.parent = parent

    if kind == "pet":
        # Distinct colored plastic screw cap on top of PET bottle!
        add_cyl(name + "_cap", 0.0125, 0.018, segs=12, loc=(loc[0], loc[1], loc[2] + 0.168), mat=mat_cap, bevel=0.002, parent=parent)
    else:
        # Shiny metallic aluminum pull-top lid rim on beverage cans!
        top_z = 0.125 if kind == "can350" else 0.106
        top_r = 0.0235 if kind == "can350" else 0.0215
        add_cyl(name + "_lid", top_r, 0.006, segs=14, loc=(loc[0], loc[1], loc[2] + top_z), mat=mat_metal, parent=parent)


# ============================================================
# 1. ULTRA-REALISTIC JAPANESE VENDING MACHINE (0.96W x 1.84H x 0.72D)
# ============================================================
def build_ultra_vending():
    clear_scene()
    root = bpy.data.objects.new("VendingMachine", None)
    bpy.context.collection.objects.link(root)

    m_body      = make_mat("VM_Body", (0.86, 0.87, 0.88, 1.0), roughness=0.40, metallic=0.30)
    m_trim      = make_mat("VM_Trim", (0.14, 0.15, 0.17, 1.0), roughness=0.42, metallic=0.68)
    m_rubber    = make_mat("VM_Rubber", (0.04, 0.04, 0.05, 1.0), roughness=0.82, metallic=0.0)
    m_dark      = make_mat("VM_DarkInterior", (0.03, 0.03, 0.04, 1.0), roughness=0.85, metallic=0.1)
    m_back      = make_mat("VM_DisplayBack", (0.94, 0.97, 1.0, 1.0), roughness=0.25, emission=(0.90, 0.96, 1.0, 1.0), em_str=0.8)
    m_led_bar   = make_mat("VM_ShelfLightBar", (1.0, 0.99, 0.96, 1.0), roughness=0.1, emission=(0.96, 0.98, 1.0, 1.0), em_str=4.5)
    m_glass     = make_mat("VM_Glass", (0.84, 0.91, 0.96, 1.0), roughness=0.06, metallic=0.04, alpha=0.20)
    m_btn_cold  = make_mat("VM_BtnCold", (0.10, 0.52, 0.96, 1.0), roughness=0.22, emission=(0.14, 0.62, 1.0, 1.0), em_str=2.0)
    m_btn_hot   = make_mat("VM_BtnHot", (0.94, 0.22, 0.12, 1.0), roughness=0.22, emission=(1.0, 0.28, 0.12, 1.0), em_str=2.0)
    m_btn_sold  = make_mat("VM_BtnSoldOut", (0.96, 0.16, 0.08, 1.0), roughness=0.20, emission=(1.0, 0.20, 0.08, 1.0), em_str=3.2)
    m_ic_glow   = make_mat("VM_ICReader", (0.12, 0.44, 0.92, 1.0), roughness=0.18, emission=(0.16, 0.56, 1.0, 1.0), em_str=1.6)
    m_led_green = make_mat("VM_GreenArrow", (0.16, 0.92, 0.36, 1.0), roughness=0.18, emission=(0.18, 0.96, 0.40, 1.0), em_str=2.8)
    m_chrome    = make_mat("VM_Chrome", (0.78, 0.80, 0.83, 1.0), roughness=0.18, metallic=0.94)
    m_drink_lbl = make_mat("VM_DrinkAtlas", (0.92, 0.92, 0.92, 1.0), roughness=0.22, metallic=0.18)
    m_console   = make_mat("VM_ConsolePanel", (0.88, 0.88, 0.88, 1.0), roughness=0.30, metallic=0.15)
    m_promo     = make_mat("VM_PromoPanel", (0.90, 0.90, 0.90, 1.0), roughness=0.34, metallic=0.10)

    cap_mats = [
        make_mat("Cap_Green", (0.12, 0.52, 0.22, 1.0), roughness=0.35),
        make_mat("Cap_White", (0.92, 0.93, 0.94, 1.0), roughness=0.32),
        make_mat("Cap_Blue",  (0.10, 0.42, 0.84, 1.0), roughness=0.32),
        make_mat("Cap_Red",   (0.84, 0.12, 0.12, 1.0), roughness=0.32),
        make_mat("Cap_Yel",   (0.92, 0.76, 0.12, 1.0), roughness=0.34),
    ]

    # 4 heavy rubber leveling feet + bottom recessed steel base plinth
    for sx in (-0.39, 0.39):
        for sy in (-0.28, 0.28):
            add_cyl(f"VM_Foot_{sx}_{sy}", 0.034, 0.042, segs=12, loc=(sx, sy, 0.021), mat=m_rubber, parent=root)
    add_box("VM_BaseKickplate", (0.92, 0.66, 0.055), loc=(0, 0.0, 0.055), mat=m_trim, bevel=0.004, parent=root)

    # Rear main cabinet core + double-skin hinged front door cheeks + top rain crown
    add_box("VM_CabinetRear", (0.96, 0.50, 1.78), loc=(0, 0.11, 0.955), mat=m_body, bevel=0.014, parent=root)
    add_box("VM_TopRainCrown", (0.97, 0.72, 0.032), loc=(0, 0.0, 1.845), mat=m_body, bevel=0.008, parent=root)
    add_box("VM_CheekL", (0.068, 0.23, 1.77), loc=(-0.446, -0.245, 0.955), mat=m_body, bevel=0.010, parent=root)
    add_box("VM_CheekR", (0.068, 0.23, 1.77), loc=(0.446, -0.245, 0.955), mat=m_body, bevel=0.010, parent=root)
    # Vertical door hinge seam & right-edge security T-handle lock recess!
    add_box("VM_DoorSeam", (0.010, 0.014, 1.76), loc=(0.415, -0.358, 0.955), mat=m_rubber, bevel=0.0, parent=root)
    add_box("VM_LockRecess", (0.042, 0.022, 0.14), loc=(0.445, -0.352, 0.90), mat=m_trim, bevel=0.004, parent=root)
    add_box("VM_THandle", (0.022, 0.024, 0.085), loc=(0.445, -0.362, 0.90), mat=m_chrome, bevel=0.003, parent=root)

    # Header fascia, mid deck, bottom skirt, pickup cheeks
    add_box("VM_Header", (0.83, 0.23, 0.115), loc=(0, -0.245, 1.785), mat=m_body, bevel=0.008, parent=root)
    add_box("VM_MidDeck", (0.83, 0.23, 0.41), loc=(0, -0.245, 0.725), mat=m_body, bevel=0.008, parent=root)
    add_box("VM_BotSkirt", (0.83, 0.23, 0.19), loc=(0, -0.245, 0.165), mat=m_body, bevel=0.008, parent=root)
    add_box("VM_PickL", (0.085, 0.23, 0.29), loc=(-0.37, -0.245, 0.385), mat=m_body, bevel=0.006, parent=root)
    add_box("VM_PickR", (0.085, 0.23, 0.29), loc=(0.37, -0.245, 0.385), mat=m_body, bevel=0.006, parent=root)

    # Illuminated showcase backdrop plane (mapped cleanly to vm_showcase_white/blue.jpg!)
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, -0.155, 1.33), rotation=(math.pi/2, 0, 0))
    bp = bpy.context.active_object
    bp.name = "VM_DisplayBackplane"
    bp.scale = (0.82, 0.80, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    bp.data.materials.append(m_back)
    bp.parent = root

    # Heavy black rubber gasket + aluminum window bezel surrounding product showcase
    for fz in (1.725, 0.935):
        add_box(f"VM_BezelH_{fz:.2f}", (0.84, 0.036, 0.028), loc=(0, -0.358, fz), mat=m_trim, bevel=0.004, parent=root)
        add_box(f"VM_GasketH_{fz:.2f}", (0.81, 0.020, 0.012), loc=(0, -0.354, fz + (-0.015 if fz > 1.3 else 0.015)), mat=m_rubber, bevel=0.002, parent=root)
    for fx in (-0.412, 0.412):
        add_box(f"VM_BezelV_{fx:.2f}", (0.028, 0.036, 0.805), loc=(fx, -0.358, 1.33), mat=m_trim, bevel=0.004, parent=root)

    # 3 Tiered Display Shelves + Visible Fluorescent Light Bars + 30 UV-Mapped Contoured PET Bottles & Cans + Backlit Buttons!
    # Exact Z heights aligned to millimeter with vm_showcase_*.jpg price rail tops!
    shelf_zs = [1.524, 1.268, 1.011]
    row_kinds = ["pet", "can350", "can190"]
    # Realistic Japanese product shelf lineup (indices into 8-drink atlas!)
    row_drinks = [
        [0, 0, 1, 1, 2, 2, 3, 4, 5, 5], # Top: Green tea, Mineral water, Sports, Cola, LemonC, Oolong PET bottles!
        [3, 4, 2, 0, 5, 7, 7, 1, 3, 4], # Mid: 350ml Sodas, Milk Tea, Iced Tea cans!
        [6, 6, 7, 7, 5, 6, 6, 7, 7, 0], # Bot: 190ml Black Coffee, Cafe au Lait & Hot Tea/Coffee cans!
    ]

    for r_i, sz in enumerate(shelf_zs):
        # Sloped brushed-aluminum shelf tray
        add_box(f"VM_Shelf_{r_i}", (0.80, 0.16, 0.012), loc=(0, -0.24, sz - 0.006), mat=m_chrome, bevel=0.002, parent=root)
        # Overhead cylindrical LED shelf light bar tucked under ceiling of each tier!
        add_cyl(f"VM_LEDTube_{r_i}", 0.007, 0.78, segs=8, loc=(0, -0.295, sz + 0.192), rot=(0, math.pi/2, 0), mat=m_led_bar, parent=root)

        kind = row_kinds[r_i]
        for c_i in range(10):
            cx = -0.350 + c_i * 0.0778
            d_idx = row_drinks[r_i][c_i]
            add_labeled_drink(
                f"Drink_{r_i}_{c_i}",
                kind,
                d_idx,
                (cx, -0.242, sz),
                m_drink_lbl,
                m_chrome,
                cap_mats[d_idx % len(cap_mats)],
                root
            )
            # Molded backlit selection button tucked directly below price rail of each product!
            is_hot = (r_i == 2 and c_i >= 5)
            is_sold = (r_i == 1 and c_i == 6)
            b_mat = m_btn_sold if is_sold else (m_btn_hot if is_hot else m_btn_cold)
            add_box(f"VM_BtnBezel_{r_i}_{c_i}", (0.056, 0.020, 0.020), loc=(cx, -0.326, sz - 0.044), mat=m_trim, bevel=0.002, parent=root)
            add_box(f"VM_Btn_{r_i}_{c_i}", (0.044, 0.012, 0.012), loc=(cx, -0.336, sz - 0.044), mat=b_mat, bevel=0.002, parent=root)

    # Front clear protective polycarbonate glass panel
    add_box("VM_FrontGlass", (0.805, 0.008, 0.775), loc=(0, -0.354, 1.33), mat=m_glass, bevel=0.0, parent=root)

    # ============================================================
    # MID CONTROL DECK: Left Brand Promo Plate + Right Realistic Payment Console!
    # ============================================================
    # Left promotional graphic panel (UV-mapped plane inside crisp aluminum trim frame!)
    add_box("VM_PromoFrame", (0.37, 0.020, 0.24), loc=(-0.20, -0.360, 0.73), mat=m_trim, bevel=0.004, parent=root)
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(-0.20, -0.372, 0.73), rotation=(math.pi/2, 0, 0))
    promo_p = bpy.context.active_object
    promo_p.name = "VM_PromoFace"
    promo_p.scale = (0.345, 0.215, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    promo_p.data.materials.append(m_promo)
    promo_p.parent = root

    # Right payment console housing + UV graphic decal + 3D bill hood, coin slot, IC card pad & return cup!
    add_box("VM_ConsoleHousing", (0.39, 0.032, 0.26), loc=(0.20, -0.364, 0.73), mat=m_trim, bevel=0.006, parent=root)
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0.20, -0.382, 0.73), rotation=(math.pi/2, 0, 0))
    con_p = bpy.context.active_object
    con_p.name = "VM_ConsoleFace"
    con_p.scale = (0.365, 0.235, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    con_p.data.materials.append(m_console)
    con_p.parent = root

    # Real 3D physical controls aligned cleanly with vm_console_panel.jpg!
    # 4-sided raised glowing blue perimeter bezel around the IC Card Touch Pad (keeps "IC / 電子マネー対応" crisp!)
    add_box("VM_ICBezelTop", (0.145, 0.016, 0.009), loc=(0.101, -0.388, 0.826), mat=m_ic_glow, bevel=0.002, parent=root)
    add_box("VM_ICBezelBot", (0.145, 0.016, 0.009), loc=(0.101, -0.388, 0.634), mat=m_ic_glow, bevel=0.002, parent=root)
    add_box("VM_ICBezelL",   (0.009, 0.016, 0.198), loc=(0.032, -0.388, 0.730), mat=m_ic_glow, bevel=0.002, parent=root)
    add_box("VM_ICBezelR",   (0.009, 0.016, 0.198), loc=(0.170, -0.388, 0.730), mat=m_ic_glow, bevel=0.002, parent=root)
    # Recessed 1000-Yen bill acceptor hood + glowing green alignment LED strip right at slot!
    add_box("VM_BillHood", (0.082, 0.024, 0.022), loc=(0.232, -0.391, 0.708), mat=m_dark, bevel=0.003, parent=root)
    add_box("VM_BillLED",  (0.068, 0.007, 0.005), loc=(0.232, -0.404, 0.717), mat=m_led_green, bevel=0.001, parent=root)
    # Raised chrome coin slot disc + dark vertical slit + chrome coin-return lever + lower recessed change cup!
    add_cyl("VM_CoinSlot3D", 0.017, 0.016, segs=16, loc=(0.328, -0.389, 0.757), rot=(math.pi/2, 0, 0), mat=m_chrome, bevel=0.002, parent=root)
    add_box("VM_CoinSlit",   (0.004, 0.004, 0.022), loc=(0.328, -0.398, 0.757), mat=m_dark, bevel=0.0, parent=root)
    add_box("VM_ReturnLever",(0.022, 0.024, 0.030), loc=(0.328, -0.391, 0.684), mat=m_chrome, bevel=0.004, parent=root)
    add_box("VM_ChangeCup",  (0.072, 0.034, 0.056), loc=(0.325, -0.368, 0.568), mat=m_dark, bevel=0.004, parent=root)

    # Pickup compartment interior + ribbed swing polycarbonate flap + stainless lip guard
    add_box("VM_PickInterior", (0.68, 0.05, 0.28), loc=(0, -0.145, 0.385), mat=m_dark, bevel=0.0, parent=root)
    add_box("VM_PickupFlap", (0.65, 0.012, 0.24), loc=(0, -0.332, 0.395), rot=(0.10, 0, 0), mat=m_glass, bevel=0.003, parent=root)
    for rz in (0.33, 0.37, 0.41, 0.45):
        add_box(f"VM_FlapRib_{rz:.2f}", (0.63, 0.018, 0.008), loc=(0, -0.338, rz), mat=m_chrome, bevel=0.001, parent=root)
    add_box("VM_PickTrimTop", (0.70, 0.034, 0.022), loc=(0, -0.358, 0.525), mat=m_trim, bevel=0.004, parent=root)
    add_box("VM_PickTrimBot", (0.70, 0.036, 0.026), loc=(0, -0.358, 0.245), mat=m_chrome, bevel=0.004, parent=root)

    # Side ventilation louvers + rear black power cord looping to wall electrical plug!
    for i in range(7):
        add_box(f"VM_Vent_{i}", (0.014, 0.26, 0.014), loc=(0.482, 0.14, 0.20 + i * 0.032), mat=m_dark, bevel=0.002, parent=root)
    add_tube("VM_PowerCord", [
        (-0.36, 0.36, 0.26), (-0.42, 0.40, 0.14), (-0.48, 0.42, 0.06), (-0.52, 0.44, 0.32)
    ], radius=0.009, mat=m_rubber, parent=root)

    os.makedirs(os.path.dirname(VM_OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=VM_OUT, export_format='GLB', export_yup=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT', export_apply=True
    )
    print(f"Exported: {VM_OUT} ({os.path.getsize(VM_OUT)//1024} KB)")


# ============================================================
# 2. ULTRA-REALISTIC BEVELED JAPANESE SIDEWALK & TRENCH COVER KIT
# ============================================================
def build_sidewalk_kit():
    clear_scene()

    m_slab    = make_mat("SW_ConcreteSlab", (0.50, 0.49, 0.47, 1.0), roughness=0.78, metallic=0.0)
    m_curb    = make_mat("SW_CurbGranite", (0.44, 0.44, 0.43, 1.0), roughness=0.74, metallic=0.0)
    m_lid     = make_mat("SW_TrenchLid", (0.42, 0.42, 0.40, 1.0), roughness=0.80, metallic=0.0)
    m_slot    = make_mat("SW_SlotDark", (0.05, 0.05, 0.06, 1.0), roughness=0.90, metallic=0.0)
    m_tactile = make_mat("SW_TactileYellow", (0.76, 0.62, 0.14, 1.0), roughness=0.58, metallic=0.0)

    # A. Beveled Concrete Pedestrian Sidewalk Slab (0.86m W x 1.56m L x 0.08m H)
    # Wide 12mm top bevel creates genuine V-grooved expansion joints catching night street light!
    slab_root = bpy.data.objects.new("SidewalkSlabBeveled", None)
    bpy.context.collection.objects.link(slab_root)
    add_box("SW_Slab", (0.86, 1.56, 0.082), loc=(0, 0, -0.041), mat=m_slab, bevel=0.012, parent=slab_root)

    # B. Precast Japanese Concrete Roadside U-Trench Cover Lid (側溝蓋, 0.28m W x 0.58m L x 0.055m H)
    # Authentic beveled concrete slab with TWO real recessed rectangular lifting hand-slots at ends!
    lid_root = bpy.data.objects.new("TrenchCoverLid", None)
    bpy.context.collection.objects.link(lid_root)
    # Build lid out of beveled body with real end-slot recesses
    add_box("TL_Center", (0.275, 0.42, 0.054), loc=(0, 0, -0.027), mat=m_lid, bevel=0.008, parent=lid_root)
    for sy in (-0.245, 0.245):
        # Left & right concrete cheeks flanking the recessed lifting hand-slot!
        add_box(f"TL_CheekL_{sy}", (0.095, 0.09, 0.054), loc=(-0.090, sy, -0.027), mat=m_lid, bevel=0.006, parent=lid_root)
        add_box(f"TL_CheekR_{sy}", (0.095, 0.09, 0.054), loc=( 0.090, sy, -0.027), mat=m_lid, bevel=0.006, parent=lid_root)
        add_box(f"TL_EndCap_{sy}", (0.275, 0.032, 0.054), loc=(0, sy + (0.035 if sy > 0 else -0.035), -0.027), mat=m_lid, bevel=0.005, parent=lid_root)
        # Dark recessed lifting hole cavity visible inside!
        add_box(f"TL_SlotVoid_{sy}", (0.088, 0.058, 0.028), loc=(0, sy - (0.005 if sy > 0 else -0.005), -0.038), mat=m_slot, bevel=0.0, parent=lid_root)

    # C. Beveled Japanese Precast Street Curbstone Block (縁石, 0.16m W x 0.59m L x 0.095m H)
    curb_root = bpy.data.objects.new("CurbstoneBeveled", None)
    bpy.context.collection.objects.link(curb_root)
    add_box("CB_Block", (0.16, 0.585, 0.095), loc=(0, 0, -0.047), mat=m_curb, bevel=0.018, parent=curb_root)

    # D. Iconic Japanese Yellow Tactile Warning Paving Tile (点字ブロック・点状 — 25 real 3D raised domes!)
    td = bpy.data.objects.new("TactileTileDots", None)
    bpy.context.collection.objects.link(td)
    add_box("TD_Base", (0.296, 0.296, 0.016), loc=(0, 0, 0.008), mat=m_tactile, bevel=0.004, parent=td)
    for ix in range(5):
        for iy in range(5):
            dx = -0.108 + ix * 0.054
            dy = -0.108 + iy * 0.054
            bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=0.013, radius2=0.009, depth=0.007, location=(dx, dy, 0.018))
            dome = bpy.context.active_object
            dome.name = f"TD_Dome_{ix}_{iy}"
            set_smooth(dome)
            dome.data.materials.append(m_tactile)
            dome.parent = td

    # E. Iconic Japanese Yellow Tactile Directional Guide Tile (点字ブロック・線状 — 4 real 3D raised guide bars!)
    tb = bpy.data.objects.new("TactileTileBars", None)
    bpy.context.collection.objects.link(tb)
    add_box("TB_Base", (0.296, 0.296, 0.016), loc=(0, 0, 0.008), mat=m_tactile, bevel=0.004, parent=tb)
    for i in range(4):
        bx = -0.102 + i * 0.068
        add_box(f"TB_Bar_{i}", (0.022, 0.268, 0.008), loc=(bx, 0, 0.018), mat=m_tactile, bevel=0.003, parent=tb)

    os.makedirs(os.path.dirname(SW_OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=SW_OUT, export_format='GLB', export_yup=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT', export_apply=True
    )
    print(f"Exported: {SW_OUT} ({os.path.getsize(SW_OUT)//1024} KB)")

if __name__ == "__main__":
    build_ultra_vending()
    build_sidewalk_kit()
    print("ALL VENDING & SIDEWALK MODELS BUILT!")
