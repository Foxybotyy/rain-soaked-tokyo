import bpy
import bmesh
import math
import os
from mathutils import Vector, Euler, Matrix

OUT_ROOT = r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo\public\assets"

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def ensure_dir(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)

def make_mat(name, color=(0.5, 0.5, 0.5, 1.0), roughness=0.5, metallic=0.0, emission=(0,0,0,1), emission_strength=0.0, alpha=1.0):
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
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        if alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
            mat.blend_method = 'BLEND' if hasattr(mat, 'blend_method') else 'HASHED'
    return mat

def set_smooth(obj, auto_angle=38.0):
    if obj.type != 'MESH':
        return
    mesh = obj.data
    for poly in mesh.polygons:
        poly.use_smooth = True

def add_bevel(obj, width=0.008, segments=2):
    mod = obj.modifiers.new(name="Bevel", type='BEVEL')
    mod.width = width
    mod.segments = segments
    mod.limit_method = 'ANGLE'
    mod.angle_limit = math.radians(32)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)

def box_project_uv(obj, scale=1.0):
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv_layer = mesh.uv_layers.active.data
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uv_layer[li].uv = (v.x * scale + 0.5, v.y * scale + 0.5)
            elif ax >= ay:
                uv_layer[li].uv = (v.y * scale + 0.5, v.z * scale + 0.5)
            else:
                uv_layer[li].uv = (v.x * scale + 0.5, v.z * scale + 0.5)

def add_box(name, size, loc=(0,0,0), rot=(0,0,0), mat=None, bevel=0.006, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    box_project_uv(obj)
    set_smooth(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj

def add_cyl(name, radius, depth, segs=20, loc=(0,0,0), rot=(0,0,0), mat=None, bevel=0.0, parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    box_project_uv(obj)
    set_smooth(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj

def add_uv_sphere(name, radius, segs=20, rings=12, loc=(0,0,0), scale=(1,1,1), mat=None, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    set_smooth(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj

def add_tube_curve(name, points, radius=0.014, res=8, mat=None, parent=None, closed=False):
    curve_data = bpy.data.curves.new(name + "_curve", type='CURVE')
    curve_data.dimensions = '3D'
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = 4
    spline = curve_data.splines.new('POLY')
    spline.points.add(len(points) - 1)
    for i, p in enumerate(points):
        spline.points[i].co = (p[0], p[1], p[2], 1.0)
    spline.use_cyclic_u = closed
    obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    obj = bpy.context.active_object
    box_project_uv(obj)
    set_smooth(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    obj.select_set(False)
    return obj

def export_glb(filepath):
    ensure_dir(filepath)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format='GLB',
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_apply=True,
    )
    print(f"Exported: {filepath} ({os.path.getsize(filepath)//1024} KB)")


# ============================================================
# 1. JAPANESE VENDING MACHINE (0.95W x 1.83H x 0.72D)
# Front faces -Y in Blender -> +Z in glTF (wait: Blender -Y -> glTF +Z!)
# ============================================================
def build_vending_machine():
    clear_scene()
    root = bpy.data.objects.new("VendingMachine", None)
    bpy.context.collection.objects.link(root)

    m_body = make_mat("VM_Body", (0.86, 0.87, 0.88, 1.0), roughness=0.28, metallic=0.35)
    m_trim = make_mat("VM_Trim", (0.14, 0.15, 0.17, 1.0), roughness=0.40, metallic=0.65)
    m_dark = make_mat("VM_DarkInterior", (0.04, 0.04, 0.05, 1.0), roughness=0.75, metallic=0.1)
    m_back = make_mat("VM_DisplayBack", (0.95, 0.98, 1.0, 1.0), roughness=0.2, emission=(0.92, 0.97, 1.0, 1.0), emission_strength=2.2)
    m_glass = make_mat("VM_Glass", (0.85, 0.92, 0.98, 1.0), roughness=0.06, metallic=0.05, alpha=0.22)
    m_btn_cold = make_mat("VM_BtnCold", (0.12, 0.55, 0.98, 1.0), roughness=0.2, emission=(0.15, 0.65, 1.0, 1.0), emission_strength=2.5)
    m_btn_hot = make_mat("VM_BtnHot", (0.95, 0.22, 0.12, 1.0), roughness=0.2, emission=(1.0, 0.28, 0.12, 1.0), emission_strength=2.5)
    m_led = make_mat("VM_LED", (1.0, 0.18, 0.10, 1.0), roughness=0.15, emission=(1.0, 0.22, 0.10, 1.0), emission_strength=3.5)
    m_ic = make_mat("VM_ICReader", (0.10, 0.28, 0.62, 1.0), roughness=0.22, emission=(0.12, 0.45, 0.95, 1.0), emission_strength=1.2)
    m_chrome = make_mat("VM_Chrome", (0.78, 0.80, 0.83, 1.0), roughness=0.18, metallic=0.92)

    drink_mats = [
        make_mat("Drink_Red", (0.78, 0.10, 0.10, 1.0), roughness=0.22, metallic=0.45),
        make_mat("Drink_Green", (0.12, 0.48, 0.20, 1.0), roughness=0.25, metallic=0.25),
        make_mat("Drink_Blue", (0.10, 0.34, 0.78, 1.0), roughness=0.20, metallic=0.45),
        make_mat("Drink_Gold", (0.76, 0.55, 0.16, 1.0), roughness=0.24, metallic=0.55),
        make_mat("Drink_White", (0.88, 0.88, 0.84, 1.0), roughness=0.26, metallic=0.20),
        make_mat("Drink_Brown", (0.32, 0.16, 0.08, 1.0), roughness=0.22, metallic=0.45),
        make_mat("Drink_Orange", (0.88, 0.42, 0.08, 1.0), roughness=0.24, metallic=0.20),
    ]

    # 4 rubber leveling feet
    for sx in (-0.39, 0.39):
        for sy in (-0.28, 0.28):
            add_cyl("VM_Foot", 0.032, 0.04, segs=12, loc=(sx, sy, 0.02), mat=m_dark, parent=root)

    # Main cabinet back + sides + top + bottom (leaving recessed front display bay & pickup bay)
    # Rear cabinet core (0.95W x 0.52D x 1.79H)
    add_box("VM_CabinetRear", (0.95, 0.52, 1.79), loc=(0, 0.10, 0.935), mat=m_body, bevel=0.012, parent=root)
    # Side cheeks around display (front 0.20m)
    add_box("VM_CheekL", (0.065, 0.22, 1.79), loc=(-0.4425, -0.25, 0.935), mat=m_body, bevel=0.008, parent=root)
    add_box("VM_CheekR", (0.065, 0.22, 1.79), loc=(0.4425, -0.25, 0.935), mat=m_body, bevel=0.008, parent=root)
    # Top header fascia
    add_box("VM_Header", (0.83, 0.22, 0.12), loc=(0, -0.25, 1.77), mat=m_body, bevel=0.008, parent=root)
    # Mid control deck fascia (between display bay and pickup chute)
    add_box("VM_MidDeck", (0.83, 0.22, 0.42), loc=(0, -0.25, 0.72), mat=m_body, bevel=0.008, parent=root)
    # Bottom skirt beneath pickup chute
    add_box("VM_BottomSkirt", (0.83, 0.22, 0.21), loc=(0, -0.25, 0.145), mat=m_body, bevel=0.008, parent=root)
    # Sides of pickup bay
    add_box("VM_PickupSideL", (0.08, 0.22, 0.30), loc=(-0.37, -0.25, 0.38), mat=m_body, bevel=0.005, parent=root)
    add_box("VM_PickupSideR", (0.08, 0.22, 0.30), loc=(0.37, -0.25, 0.38), mat=m_body, bevel=0.005, parent=root)

    # Illuminated display bay backplane (customizable UV mapped plane!)
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, -0.17, 1.32), rotation=(math.pi/2, 0, 0))
    back_plane = bpy.context.active_object
    back_plane.name = "VM_DisplayBackplane"
    back_plane.scale = (0.81, 0.77, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    back_plane.data.materials.append(m_back)
    back_plane.parent = root

    # Metallic display bezel frame
    add_box("VM_FrameTop", (0.84, 0.03, 0.025), loc=(0, -0.355, 1.705), mat=m_trim, bevel=0.003, parent=root)
    add_box("VM_FrameBot", (0.84, 0.03, 0.025), loc=(0, -0.355, 0.935), mat=m_trim, bevel=0.003, parent=root)
    add_box("VM_FrameL", (0.025, 0.03, 0.79), loc=(-0.408, -0.355, 1.32), mat=m_trim, bevel=0.003, parent=root)
    add_box("VM_FrameR", (0.025, 0.03, 0.79), loc=(0.408, -0.355, 1.32), mat=m_trim, bevel=0.003, parent=root)

    # 3 tiered shelves + 3D beverage cans & bottles + backlit buttons
    shelf_zs = [1.50, 1.25, 1.00]
    for r_idx, sz in enumerate(shelf_zs):
        add_box(f"VM_Shelf_{r_idx}", (0.80, 0.14, 0.014), loc=(0, -0.245, sz - 0.01), mat=m_trim, bevel=0.002, parent=root)
        # Price/label strip along front of shelf
        is_hot_row = (r_idx == 2)
        for c_idx in range(10):
            cx = -0.345 + c_idx * 0.0765
            dmat = drink_mats[(r_idx * 7 + c_idx * 3) % len(drink_mats)]
            if r_idx == 0:
                # 500ml PET bottle (taller + neck + cap)
                add_cyl(f"Drink_{r_idx}_{c_idx}", 0.026, 0.145, segs=12, loc=(cx, -0.24, sz + 0.072), mat=dmat, parent=root)
                add_cyl(f"DrinkNeck_{r_idx}_{c_idx}", 0.011, 0.035, segs=10, loc=(cx, -0.24, sz + 0.155), mat=m_chrome, parent=root)
            elif r_idx == 1:
                # 350ml soda can
                add_cyl(f"Drink_{r_idx}_{c_idx}", 0.027, 0.125, segs=12, loc=(cx, -0.24, sz + 0.063), mat=dmat, bevel=0.003, parent=root)
            else:
                # 190ml hot coffee / tea can
                add_cyl(f"Drink_{r_idx}_{c_idx}", 0.024, 0.102, segs=12, loc=(cx, -0.24, sz + 0.052), mat=dmat, bevel=0.003, parent=root)
            # Backlit selection button directly below shelf
            btn_mat = m_btn_hot if (is_hot_row and c_idx >= 5) else m_btn_cold
            add_box(f"VM_Btn_{r_idx}_{c_idx}", (0.048, 0.022, 0.018), loc=(cx, -0.315, sz - 0.032), mat=btn_mat, bevel=0.003, parent=root)

    # Front glass panel covering showcase
    add_box("VM_FrontGlass", (0.80, 0.008, 0.755), loc=(0, -0.352, 1.32), mat=m_glass, bevel=0.0, parent=root)

    # Middle control panel elements (coin slot, bill slot, IC card reader, LED display)
    add_box("VM_ControlCluster", (0.36, 0.025, 0.22), loc=(0.20, -0.365, 0.74), mat=m_trim, bevel=0.005, parent=root)
    add_box("VM_LEDDisplay", (0.095, 0.015, 0.036), loc=(0.11, -0.378, 0.80), mat=m_led, bevel=0.002, parent=root)
    add_box("VM_BillSlot", (0.11, 0.018, 0.038), loc=(0.11, -0.378, 0.73), mat=m_dark, bevel=0.002, parent=root)
    add_cyl("VM_CoinSlot", 0.024, 0.018, segs=16, loc=(0.27, -0.378, 0.79), rot=(math.pi/2, 0, 0), mat=m_chrome, parent=root)
    add_box("VM_ICPad", (0.095, 0.018, 0.095), loc=(0.28, -0.378, 0.69), mat=m_ic, bevel=0.006, parent=root)
    # Left promotional panel recess on mid deck
    add_box("VM_BrandPlate", (0.34, 0.014, 0.18), loc=(-0.19, -0.362, 0.74), mat=m_chrome, bevel=0.004, parent=root)

    # Pickup compartment interior + transparent swing flap
    add_box("VM_PickupBack", (0.68, 0.04, 0.28), loc=(0, -0.15, 0.38), mat=m_dark, bevel=0.0, parent=root)
    add_box("VM_PickupFlap", (0.65, 0.012, 0.24), loc=(0, -0.33, 0.39), rot=(0.12, 0, 0), mat=m_glass, bevel=0.003, parent=root)
    add_box("VM_PickupTrim", (0.69, 0.03, 0.022), loc=(0, -0.355, 0.52), mat=m_trim, bevel=0.003, parent=root)
    add_box("VM_PickupLip", (0.69, 0.03, 0.022), loc=(0, -0.355, 0.25), mat=m_trim, bevel=0.003, parent=root)

    # Side ventilation louvers (bottom right)
    for i in range(6):
        add_box(f"VM_Vent_{i}", (0.012, 0.24, 0.014), loc=(0.476, 0.14, 0.22 + i * 0.032), mat=m_dark, bevel=0.002, parent=root)

    export_glb(os.path.join(OUT_ROOT, "vending-machines", "vending_machine.glb"))


# ============================================================
# 2. JAPANESE MAMACHARI BICYCLE (1.72L x 1.02H x 0.56W)
# ============================================================
def build_bicycle():
    clear_scene()
    root = bpy.data.objects.new("Bicycle", None)
    bpy.context.collection.objects.link(root)

    m_frame = make_mat("Bike_Frame", (0.16, 0.22, 0.28, 1.0), roughness=0.26, metallic=0.65)
    m_chrome = make_mat("Bike_Chrome", (0.82, 0.84, 0.86, 1.0), roughness=0.14, metallic=0.95)
    m_rubber = make_mat("Bike_Rubber", (0.05, 0.05, 0.06, 1.0), roughness=0.72, metallic=0.0)
    m_saddle = make_mat("Bike_Saddle", (0.18, 0.10, 0.06, 1.0), roughness=0.52, metallic=0.0)
    m_basket = make_mat("Bike_Basket", (0.28, 0.29, 0.31, 1.0), roughness=0.38, metallic=0.72)

    wheel_r = 0.33
    # Front wheel at x = +0.54, rear wheel at x = -0.54, z = wheel_r
    for label, wx in (("Front", 0.54), ("Rear", -0.54)):
        # Rubber tire torus
        bpy.ops.mesh.primitive_torus_add(
            major_radius=wheel_r - 0.022, minor_radius=0.024,
            major_segments=32, minor_segments=12,
            location=(wx, 0, wheel_r), rotation=(math.pi/2, 0, 0)
        )
        tire = bpy.context.active_object
        tire.name = f"Bike_Tire_{label}"
        set_smooth(tire)
        tire.data.materials.append(m_rubber)
        tire.parent = root

        # Chrome rim torus
        bpy.ops.mesh.primitive_torus_add(
            major_radius=wheel_r - 0.044, minor_radius=0.011,
            major_segments=32, minor_segments=8,
            location=(wx, 0, wheel_r), rotation=(math.pi/2, 0, 0)
        )
        rim = bpy.context.active_object
        rim.name = f"Bike_Rim_{label}"
        set_smooth(rim)
        rim.data.materials.append(m_chrome)
        rim.parent = root

        # Hub
        add_cyl(f"Bike_Hub_{label}", 0.022, 0.09, segs=12, loc=(wx, 0, wheel_r), rot=(math.pi/2, 0, 0), mat=m_chrome, parent=root)

        # Spokes (12 spokes per wheel)
        for s in range(12):
            ang = (s / 12.0) * math.pi * 2
            ex = wx + math.cos(ang) * (wheel_r - 0.045)
            ez = wheel_r + math.sin(ang) * (wheel_r - 0.045)
            add_tube_curve(f"Spoke_{label}_{s}", [(wx, 0, wheel_r), (ex, 0, ez)], radius=0.0022, mat=m_chrome, parent=root)

        # Mudguard / Fender arc
        fpts = []
        a_start = math.radians(-15 if label == "Front" else 20)
        a_end = math.radians(145 if label == "Front" else 195)
        for i in range(12):
            a = a_start + (a_end - a_start) * (i / 11.0)
            fpts.append((wx + math.cos(a) * (wheel_r + 0.018), 0, wheel_r + math.sin(a) * (wheel_r + 0.018)))
        add_tube_curve(f"Bike_Fender_{label}", fpts, radius=0.018, mat=m_frame, parent=root)

    # Step-through Mamachari frame tubes
    add_tube_curve("Bike_HeadTube", [(0.42, 0, 0.64), (0.36, 0, 0.85)], radius=0.017, mat=m_frame, parent=root)
    add_tube_curve("Bike_DownTube", [(0.40, 0, 0.68), (0.14, 0, 0.44), (-0.08, 0, 0.30)], radius=0.016, mat=m_frame, parent=root)
    add_tube_curve("Bike_StepTube", [(0.38, 0, 0.78), (0.12, 0, 0.56), (-0.15, 0, 0.54)], radius=0.013, mat=m_frame, parent=root)
    add_tube_curve("Bike_SeatTube", [(-0.08, 0, 0.30), (-0.21, 0, 0.76)], radius=0.016, mat=m_frame, parent=root)
    add_tube_curve("Bike_SeatPost", [(-0.21, 0, 0.76), (-0.23, 0, 0.85)], radius=0.012, mat=m_chrome, parent=root)

    # Front fork legs + rear stays
    for sy in (-0.048, 0.048):
        add_tube_curve(f"Bike_Fork_{sy}", [(0.42, sy*0.35, 0.64), (0.48, sy, 0.50), (0.54, sy, wheel_r)], radius=0.011, mat=m_frame, parent=root)
        add_tube_curve(f"Bike_ChainStay_{sy}", [(-0.08, sy*0.4, 0.30), (-0.54, sy, wheel_r)], radius=0.010, mat=m_frame, parent=root)
        add_tube_curve(f"Bike_SeatStay_{sy}", [(-0.20, sy*0.4, 0.70), (-0.54, sy, wheel_r)], radius=0.009, mat=m_frame, parent=root)

    # Swept-back handlebars + grips
    add_tube_curve("Bike_Stem", [(0.36, 0, 0.85), (0.34, 0, 0.96), (0.37, 0, 0.98)], radius=0.012, mat=m_chrome, parent=root)
    add_tube_curve("Bike_Handlebar", [
        (0.24, -0.27, 0.97), (0.35, -0.18, 0.98), (0.37, 0, 0.98),
        (0.35, 0.18, 0.98), (0.24, 0.27, 0.97)
    ], radius=0.011, mat=m_chrome, parent=root)
    for sy in (-1, 1):
        add_tube_curve(f"Bike_Grip_{sy}", [(0.26, sy*0.255, 0.972), (0.18, sy*0.28, 0.965)], radius=0.015, mat=m_rubber, parent=root)

    # Front wire basket (classic mamachari!)
    bx, bz = 0.57, 0.78
    add_box("Bike_BasketBase", (0.26, 0.34, 0.012), loc=(bx, 0, bz - 0.11), mat=m_basket, bevel=0.002, parent=root)
    for z_ring in (bz - 0.10, bz - 0.02, bz + 0.06, bz + 0.12):
        w_scale = 1.0 + (z_ring - (bz - 0.10)) * 0.45
        hx, hy = 0.13 * w_scale, 0.17 * w_scale
        add_tube_curve(f"BasketRing_{z_ring:.2f}", [
            (bx - hx, -hy, z_ring), (bx + hx, -hy, z_ring),
            (bx + hx, hy, z_ring), (bx - hx, hy, z_ring)
        ], radius=0.0045, mat=m_basket, parent=root, closed=True)
    for i in range(6):
        t = -1 + 2 * (i / 5.0)
        add_tube_curve(f"BasketRibX_{i}", [(bx + t*0.13, -0.17, bz-0.10), (bx + t*0.15, -0.19, bz+0.12)], radius=0.003, mat=m_basket, parent=root)
        add_tube_curve(f"BasketRibX2_{i}", [(bx + t*0.13, 0.17, bz-0.10), (bx + t*0.15, 0.19, bz+0.12)], radius=0.003, mat=m_basket, parent=root)

    # Saddle
    add_uv_sphere("Bike_Saddle", 0.11, segs=16, rings=10, loc=(-0.24, 0, 0.87), scale=(1.15, 0.82, 0.34), mat=m_saddle, parent=root)

    # Rear luggage rack
    add_tube_curve("Bike_Rack", [(-0.28, -0.09, 0.71), (-0.72, -0.09, 0.71), (-0.72, 0.09, 0.71), (-0.28, 0.09, 0.71)], radius=0.007, mat=m_chrome, parent=root, closed=True)
    for sy in (-0.08, 0.08):
        add_tube_curve(f"RackLeg_{sy}", [(-0.68, sy, 0.71), (-0.54, sy*0.65, wheel_r)], radius=0.006, mat=m_chrome, parent=root)

    # Chain guard + crankset + pedals + kickstand
    add_box("Bike_ChainGuard", (0.48, 0.028, 0.11), loc=(-0.31, -0.055, 0.31), mat=m_frame, bevel=0.012, parent=root)
    add_box("Bike_PedalL", (0.09, 0.06, 0.022), loc=(-0.08, 0.14, 0.18), mat=m_rubber, bevel=0.003, parent=root)
    add_box("Bike_PedalR", (0.09, 0.06, 0.022), loc=(-0.08, -0.14, 0.42), mat=m_rubber, bevel=0.003, parent=root)
    add_tube_curve("Bike_Kickstand", [(-0.54, 0.06, wheel_r), (-0.64, 0.18, 0.01), (-0.64, -0.14, 0.01), (-0.54, -0.06, wheel_r)], radius=0.007, mat=m_chrome, parent=root)

    export_glb(os.path.join(OUT_ROOT, "street-props", "bicycle.glb"))


# ============================================================
# 3. JAPANESE OUTDOOR A/C CONDENSER UNIT (0.78W x 0.55H x 0.30D)
# ============================================================
def build_ac_unit():
    clear_scene()
    root = bpy.data.objects.new("ACUnit", None)
    bpy.context.collection.objects.link(root)

    m_case = make_mat("AC_Case", (0.44, 0.43, 0.40, 1.0), roughness=0.68, metallic=0.18)
    m_dark = make_mat("AC_Interior", (0.08, 0.08, 0.09, 1.0), roughness=0.75, metallic=0.2)
    m_grille = make_mat("AC_Grille", (0.20, 0.21, 0.22, 1.0), roughness=0.45, metallic=0.4)
    m_pipe = make_mat("AC_PipeWrap", (0.76, 0.74, 0.69, 1.0), roughness=0.68, metallic=0.0)
    m_foot = make_mat("AC_Foot", (0.14, 0.14, 0.15, 1.0), roughness=0.80, metallic=0.0)

    # Mounting foot blocks
    for sx in (-0.26, 0.26):
        add_box(f"AC_Foot_{sx}", (0.09, 0.34, 0.06), loc=(sx, 0, 0.03), mat=m_foot, bevel=0.004, parent=root)
    # Main housing
    add_box("AC_Body", (0.78, 0.29, 0.54), loc=(0, 0, 0.33), mat=m_case, bevel=0.012, parent=root)
    # Top rain lid lip
    add_box("AC_Lid", (0.80, 0.31, 0.025), loc=(0, 0, 0.605), mat=m_case, bevel=0.005, parent=root)
    # Recessed dark fan chamber on front (-Y)
    add_cyl("AC_FanWell", 0.20, 0.04, segs=24, loc=(-0.13, -0.142, 0.34), rot=(math.pi/2, 0, 0), mat=m_dark, parent=root)
    # 3 fan blades
    for b in range(3):
        ang = b * (2 * math.pi / 3)
        bx = -0.13 + math.cos(ang) * 0.09
        bz = 0.34 + math.sin(ang) * 0.09
        add_box(f"AC_Blade_{b}", (0.15, 0.015, 0.075), loc=(bx, -0.145, bz), rot=(0.25, ang, 0), mat=m_grille, bevel=0.004, parent=root)
    # Protective concentric grille rings + horizontal slats
    for r in (0.06, 0.11, 0.16, 0.205):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=r, minor_radius=0.004, major_segments=24, minor_segments=6,
            location=(-0.13, -0.16, 0.34), rotation=(math.pi/2, 0, 0)
        )
        ring = bpy.context.active_object
        ring.name = f"AC_Ring_{r:.2f}"
        set_smooth(ring)
        ring.data.materials.append(m_grille)
        ring.parent = root
    for i in range(9):
        lz = 0.16 + i * 0.044
        add_box(f"AC_Slat_{i}", (0.41, 0.008, 0.007), loc=(-0.13, -0.162, lz), mat=m_grille, bevel=0.0, parent=root)
    # Right side brand badge & valve cover
    add_box("AC_ValveCover", (0.05, 0.12, 0.18), loc=(0.405, -0.02, 0.20), mat=m_case, bevel=0.006, parent=root)
    # Twin insulated coolant pipes curving out
    add_tube_curve("AC_Pipe1", [(0.40, -0.04, 0.18), (0.47, -0.04, 0.18), (0.49, 0.08, 0.24), (0.49, 0.14, 0.56)], radius=0.018, mat=m_pipe, parent=root)
    add_tube_curve("AC_Pipe2", [(0.40, 0.02, 0.14), (0.46, 0.02, 0.14), (0.48, 0.10, 0.20), (0.48, 0.16, 0.52)], radius=0.014, mat=m_pipe, parent=root)

    export_glb(os.path.join(OUT_ROOT, "street-props", "ac_unit.glb"))


# ============================================================
# 4. UTILITY POLE INFRASTRUCTURE KIT
# ============================================================
def build_utility_pole_kit():
    clear_scene()
    m_steel = make_mat("Pole_Steel", (0.34, 0.36, 0.38, 1.0), roughness=0.48, metallic=0.72)
    m_rust = make_mat("Pole_DarkSteel", (0.20, 0.19, 0.18, 1.0), roughness=0.62, metallic=0.65)
    m_porcelain = make_mat("Pole_Insulator", (0.86, 0.85, 0.82, 1.0), roughness=0.14, metallic=0.0)
    m_lamp_body = make_mat("Lamp_Body", (0.48, 0.50, 0.52, 1.0), roughness=0.40, metallic=0.60)
    m_lamp_lens = make_mat("Lamp_Emissive", (0.94, 0.97, 1.0, 1.0), roughness=0.10, emission=(0.92, 0.96, 1.0, 1.0), emission_strength=6.0)

    # A. Cylindrical Pole Transformer
    tf = bpy.data.objects.new("Transformer", None)
    bpy.context.collection.objects.link(tf)
    add_cyl("TF_Drum", 0.23, 0.82, segs=20, loc=(0, 0, 0), mat=m_steel, bevel=0.012, parent=tf)
    add_cyl("TF_RimTop", 0.248, 0.045, segs=20, loc=(0, 0, 0.40), mat=m_rust, bevel=0.005, parent=tf)
    for i in range(8):
        ang = (i / 8.0) * math.pi * 2
        add_box(f"TF_Fin_{i}", (0.07, 0.014, 0.62), loc=(math.cos(ang)*0.24, math.sin(ang)*0.24, -0.02), rot=(0, 0, ang), mat=m_steel, bevel=0.002, parent=tf)
    for sx in (-0.10, 0.10):
        add_cyl(f"TF_Bushing_{sx}", 0.028, 0.18, segs=12, loc=(sx, 0.05, 0.49), mat=m_porcelain, parent=tf)
        for rz in (0.46, 0.50, 0.54):
            add_cyl(f"TF_Bell_{sx}_{rz}", 0.044, 0.016, segs=12, loc=(sx, 0.05, rz), mat=m_porcelain, parent=tf)
    add_box("TF_Bracket", (0.14, 0.24, 0.55), loc=(0, -0.24, 0), mat=m_rust, bevel=0.004, parent=tf)

    # B. Steel Crossarm with Porcelain Insulators
    ca = bpy.data.objects.new("Crossarm", None)
    bpy.context.collection.objects.link(ca)
    add_box("CA_Bar", (1.65, 0.08, 0.08), loc=(0, 0, 0), mat=m_steel, bevel=0.004, parent=ca)
    add_box("CA_BraceL", (0.68, 0.03, 0.03), loc=(-0.26, 0.03, -0.24), rot=(0, math.radians(42), 0), mat=m_rust, bevel=0.002, parent=ca)
    add_box("CA_BraceR", (0.68, 0.03, 0.03), loc=(0.26, 0.03, -0.24), rot=(0, math.radians(-42), 0), mat=m_rust, bevel=0.002, parent=ca)
    for ix in (-0.72, -0.34, 0.34, 0.72):
        add_cyl(f"CA_Pin_{ix}", 0.012, 0.11, segs=8, loc=(ix, 0, 0.07), mat=m_rust, parent=ca)
        add_cyl(f"CA_Ins_{ix}", 0.038, 0.075, segs=12, loc=(ix, 0, 0.12), mat=m_porcelain, bevel=0.006, parent=ca)
        add_cyl(f"CA_Cap_{ix}", 0.046, 0.022, segs=12, loc=(ix, 0, 0.14), mat=m_porcelain, parent=ca)

    # C. Gooseneck Streetlamp Arm + LED Cobra Head (extends along +X)
    sl = bpy.data.objects.new("Streetlamp", None)
    bpy.context.collection.objects.link(sl)
    add_tube_curve("SL_Arm", [(0, 0, 0), (0.35, 0, 0.28), (0.85, 0, 0.50), (1.35, 0, 0.56), (1.60, 0, 0.55)], radius=0.024, mat=m_steel, parent=sl)
    add_box("SL_Clamp", (0.10, 0.14, 0.24), loc=(-0.03, 0, 0.0), mat=m_rust, bevel=0.005, parent=sl)
    add_box("SL_Head", (0.48, 0.20, 0.085), loc=(1.76, 0, 0.55), mat=m_lamp_body, bevel=0.015, parent=sl)
    add_box("SL_Lens", (0.36, 0.14, 0.020), loc=(1.78, 0, 0.505), mat=m_lamp_lens, bevel=0.004, parent=sl)

    # D. Pole Junction Box
    jb = bpy.data.objects.new("JunctionBox", None)
    bpy.context.collection.objects.link(jb)
    add_box("JB_Case", (0.28, 0.18, 0.42), loc=(0, 0, 0), mat=m_steel, bevel=0.008, parent=jb)
    add_box("JB_Door", (0.25, 0.018, 0.39), loc=(0, -0.095, 0), mat=m_lamp_body, bevel=0.004, parent=jb)
    add_box("JB_Latch", (0.025, 0.025, 0.07), loc=(0.095, -0.108, 0), mat=m_rust, bevel=0.003, parent=jb)

    export_glb(os.path.join(OUT_ROOT, "street-props", "utility_pole_kit.glb"))


# ============================================================
# 5. STREET PROPS KIT (Beer Crates, Trash Bins, Cones, Umbrellas, Grates, etc.)
# ============================================================
def build_props_kit():
    clear_scene()
    m_crate = make_mat("Prop_CrateYellow", (0.76, 0.56, 0.10, 1.0), roughness=0.42, metallic=0.0)
    m_bottle_brown = make_mat("Prop_BottleBrown", (0.22, 0.11, 0.04, 1.0), roughness=0.12, metallic=0.05)
    m_bin_blue = make_mat("Prop_BinBlue", (0.14, 0.28, 0.54, 1.0), roughness=0.38, metallic=0.1)
    m_bin_grey = make_mat("Prop_BinGrey", (0.58, 0.59, 0.58, 1.0), roughness=0.52, metallic=0.05)
    m_dark = make_mat("Prop_Dark", (0.06, 0.06, 0.07, 1.0), roughness=0.70, metallic=0.1)
    m_cone_red = make_mat("Prop_ConeRed", (0.86, 0.16, 0.08, 1.0), roughness=0.34, metallic=0.0)
    m_cone_white = make_mat("Prop_ConeReflect", (0.94, 0.94, 0.92, 1.0), roughness=0.22, metallic=0.2)
    m_wood = make_mat("Prop_Wood", (0.22, 0.14, 0.08, 1.0), roughness=0.58, metallic=0.0)
    m_sign_panel = make_mat("Prop_SignPanel", (0.92, 0.90, 0.85, 1.0), roughness=0.35, metallic=0.0)
    m_vinyl = make_mat("Prop_ClearVinyl", (0.86, 0.90, 0.94, 1.0), roughness=0.08, metallic=0.0, alpha=0.36)
    m_chrome = make_mat("Prop_Chrome", (0.75, 0.77, 0.80, 1.0), roughness=0.22, metallic=0.9)
    m_iron = make_mat("Prop_CastIron", (0.16, 0.17, 0.18, 1.0), roughness=0.52, metallic=0.78)
    m_gas = make_mat("Prop_GasGrey", (0.62, 0.64, 0.66, 1.0), roughness=0.40, metallic=0.55)
    m_pot = make_mat("Prop_Terracotta", (0.46, 0.24, 0.16, 1.0), roughness=0.78, metallic=0.0)
    m_leaf = make_mat("Prop_LeafWet", (0.09, 0.22, 0.08, 1.0), roughness=0.24, metallic=0.0)
    m_bag = make_mat("Prop_TrashBag", (0.76, 0.80, 0.82, 1.0), roughness=0.22, metallic=0.0, alpha=0.72)

    # 1. Beer Crate with Bottles
    crate = bpy.data.objects.new("BeerCrate", None)
    bpy.context.collection.objects.link(crate)
    add_box("Crate_Bottom", (0.44, 0.36, 0.025), loc=(0, 0, 0.0125), mat=m_crate, bevel=0.004, parent=crate)
    for sx in (-0.21, 0.21):
        add_box(f"Crate_EndBot_{sx}", (0.022, 0.36, 0.18), loc=(sx, 0, 0.10), mat=m_crate, bevel=0.003, parent=crate)
        add_box(f"Crate_EndTop_{sx}", (0.022, 0.36, 0.055), loc=(sx, 0, 0.285), mat=m_crate, bevel=0.003, parent=crate)
        add_box(f"Crate_Post1_{sx}", (0.022, 0.09, 0.10), loc=(sx, -0.135, 0.22), mat=m_crate, bevel=0.002, parent=crate)
        add_box(f"Crate_Post2_{sx}", (0.022, 0.09, 0.10), loc=(sx, 0.135, 0.22), mat=m_crate, bevel=0.002, parent=crate)
    for sy in (-0.17, 0.17):
        add_box(f"Crate_Side_{sy}", (0.44, 0.022, 0.30), loc=(0, sy, 0.16), mat=m_crate, bevel=0.003, parent=crate)
    # 16 bottles inside
    for bx in range(4):
        for by in range(4):
            px = -0.135 + bx * 0.09
            py = -0.11 + by * 0.073
            add_cyl(f"Bottle_{bx}_{by}", 0.032, 0.21, segs=10, loc=(px, py, 0.12), mat=m_bottle_brown, parent=crate)
            add_cyl(f"BottleNeck_{bx}_{by}", 0.013, 0.09, segs=8, loc=(px, py, 0.26), mat=m_bottle_brown, parent=crate)

    # 2. Vending Machine Side Recycling Bin
    tbin = bpy.data.objects.new("TrashBin", None)
    bpy.context.collection.objects.link(tbin)
    add_box("TB_Base", (0.38, 0.34, 0.62), loc=(0, 0, 0.31), mat=m_bin_blue, bevel=0.014, parent=tbin)
    add_box("TB_Hood", (0.40, 0.36, 0.20), loc=(0, 0, 0.70), mat=m_bin_grey, bevel=0.016, parent=tbin)
    for sx in (-0.09, 0.09):
        add_cyl(f"TB_Hole_{sx}", 0.052, 0.03, segs=14, loc=(sx, -0.175, 0.70), rot=(math.pi/2, 0, 0), mat=m_dark, parent=tbin)

    # 3. Japanese Traffic Cone
    cone = bpy.data.objects.new("TrafficCone", None)
    bpy.context.collection.objects.link(cone)
    add_box("Cone_Base", (0.36, 0.36, 0.042), loc=(0, 0, 0.021), mat=m_cone_red, bevel=0.008, parent=cone)
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=0.14, radius2=0.028, depth=0.66, location=(0, 0, 0.37))
    cbody = bpy.context.active_object
    cbody.name = "Cone_Body"
    set_smooth(cbody)
    cbody.data.materials.append(m_cone_red)
    cbody.parent = cone
    for z_band, r1, r2 in ((0.48, 0.088, 0.068), (0.32, 0.114, 0.096)):
        bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=r1, radius2=r2, depth=0.10, location=(0, 0, z_band))
        band = bpy.context.active_object
        band.name = f"Cone_Band_{z_band:.2f}"
        set_smooth(band)
        band.data.materials.append(m_cone_white)
        band.parent = cone

    # 4. Folding Wooden A-Frame Menu Signboard
    af = bpy.data.objects.new("AFrameSign", None)
    bpy.context.collection.objects.link(af)
    for side, ang in ((-1, 0.18), (1, -0.18)):
        py = side * 0.16
        add_box(f"AF_LegL_{side}", (0.04, 0.03, 0.92), loc=(-0.24, py, 0.45), rot=(ang, 0, 0), mat=m_wood, bevel=0.004, parent=af)
        add_box(f"AF_LegR_{side}", (0.04, 0.03, 0.92), loc=(0.24, py, 0.45), rot=(ang, 0, 0), mat=m_wood, bevel=0.004, parent=af)
        add_box(f"AF_TopBar_{side}", (0.52, 0.032, 0.045), loc=(0, py*0.2, 0.87), rot=(ang, 0, 0), mat=m_wood, bevel=0.004, parent=af)
        add_box(f"AF_BotBar_{side}", (0.52, 0.032, 0.045), loc=(0, py*1.35, 0.16), rot=(ang, 0, 0), mat=m_wood, bevel=0.004, parent=af)
        # UV-mapped poster plane
        bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, py * 0.90 + side * 0.018, 0.52), rotation=(math.pi/2 + ang, 0, 0 if side < 0 else math.pi))
        pnl = bpy.context.active_object
        pnl.name = f"AF_Poster_{side}"
        pnl.scale = (0.44, 0.67, 1.0)
        bpy.ops.object.transform_apply(scale=True)
        pnl.data.materials.append(m_sign_panel)
        pnl.parent = af

    # 5. Open Japanese Clear Vinyl Umbrella (handle at origin z=0, canopy around z=0.68)
    umb = bpy.data.objects.new("UmbrellaOpen", None)
    bpy.context.collection.objects.link(umb)
    add_cyl("Umb_Shaft", 0.0055, 0.78, segs=10, loc=(0, 0, 0.44), mat=m_chrome, parent=umb)
    add_tube_curve("Umb_Handle", [(0, 0, 0.08), (0, 0, 0.01), (0.02, 0, -0.04), (0.06, 0, -0.05), (0.09, 0, -0.01)], radius=0.009, mat=m_sign_panel, parent=umb)
    # 8-ribbed dome canopy
    bm = bmesh.new()
    segs = 16
    rings = 5
    center_v = bm.verts.new((0, 0, 0.81))
    ring_verts = []
    for r_i in range(1, rings + 1):
        t = r_i / rings
        rad = math.sin(t * math.pi * 0.48) * 0.52
        z = 0.81 - (1.0 - math.cos(t * math.pi * 0.48)) * 0.25
        rv = []
        for s_i in range(segs):
            a = (s_i / segs) * math.pi * 2
            # Subtle scallop between ribs
            scallop = 0.008 * abs(math.sin(a * 4)) * t
            rv.append(bm.verts.new((math.cos(a) * rad, math.sin(a) * rad, z + scallop)))
        ring_verts.append(rv)
    for s_i in range(segs):
        ns = (s_i + 1) % segs
        bm.faces.new((center_v, ring_verts[0][s_i], ring_verts[0][ns]))
    for r_i in range(len(ring_verts) - 1):
        for s_i in range(segs):
            ns = (s_i + 1) % segs
            bm.faces.new((ring_verts[r_i][s_i], ring_verts[r_i+1][s_i], ring_verts[r_i+1][ns], ring_verts[r_i][ns]))
    cmesh = bpy.data.meshes.new("Umb_CanopyMesh")
    bm.to_mesh(cmesh)
    bm.free()
    cobj = bpy.data.objects.new("Umb_Canopy", cmesh)
    bpy.context.collection.objects.link(cobj)
    set_smooth(cobj)
    cobj.data.materials.append(m_vinyl)
    cobj.parent = umb
    # 8 metal ribs
    for r_i in range(8):
        a = (r_i / 8.0) * math.pi * 2
        pts = [(0, 0, 0.805)]
        for k in range(1, 5):
            t = k / 4.0
            rad = math.sin(t * math.pi * 0.48) * 0.525
            z = 0.805 - (1.0 - math.cos(t * math.pi * 0.48)) * 0.25
            pts.append((math.cos(a)*rad, math.sin(a)*rad, z))
        add_tube_curve(f"Umb_Rib_{r_i}", pts, radius=0.0025, mat=m_dark, parent=umb)

    # 6. Folded Umbrella + Storefront Umbrella Rack
    urack = bpy.data.objects.new("UmbrellaStand", None)
    bpy.context.collection.objects.link(urack)
    add_box("UR_Tray", (0.42, 0.24, 0.03), loc=(0, 0, 0.015), mat=m_dark, bevel=0.004, parent=urack)
    for sx in (-0.20, 0.20):
        for sy in (-0.11, 0.11):
            add_cyl(f"UR_Post_{sx}_{sy}", 0.008, 0.50, segs=8, loc=(sx, sy, 0.26), mat=m_dark, parent=urack)
    add_tube_curve("UR_TopFrame", [(-0.20,-0.11,0.50),(0.20,-0.11,0.50),(0.20,0.11,0.50),(-0.20,0.11,0.50)], radius=0.008, mat=m_dark, parent=urack, closed=True)
    # 2 folded vinyl umbrellas leaning inside
    for idx, (ox, oy, rx) in enumerate(((-0.08, 0.0, 0.08), (0.06, -0.02, -0.06))):
        bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.012, radius2=0.032, depth=0.68, location=(ox, oy, 0.36), rotation=(rx, 0.05*idx, 0))
        fu = bpy.context.active_object
        fu.name = f"UR_FoldedUmb_{idx}"
        set_smooth(fu)
        fu.data.materials.append(m_vinyl)
        fu.parent = urack
        add_tube_curve(f"UR_Handle_{idx}", [(ox, oy, 0.69), (ox, oy, 0.78), (ox+0.03, oy, 0.82), (ox+0.07, oy, 0.79)], radius=0.008, mat=m_sign_panel, parent=urack)

    # 7. Propane Gas Cylinder
    gas = bpy.data.objects.new("GasCylinder", None)
    bpy.context.collection.objects.link(gas)
    add_cyl("Gas_FootRing", 0.145, 0.06, segs=18, loc=(0, 0, 0.03), mat=m_gas, parent=gas)
    add_cyl("Gas_Tank", 0.155, 0.84, segs=20, loc=(0, 0, 0.47), mat=m_gas, bevel=0.02, parent=gas)
    add_uv_sphere("Gas_Shoulder", 0.155, segs=20, rings=10, loc=(0, 0, 0.89), scale=(1, 1, 0.65), mat=m_gas, parent=gas)
    add_cyl("Gas_Collar", 0.085, 0.14, segs=16, loc=(0, 0, 1.03), mat=m_gas, bevel=0.005, parent=gas)
    add_cyl("Gas_Valve", 0.035, 0.04, segs=10, loc=(0, 0, 1.05), mat=m_chrome, parent=gas)

    # 8. Tokyo Cast-Iron Manhole Cover
    mh = bpy.data.objects.new("ManholeCover", None)
    bpy.context.collection.objects.link(mh)
    add_cyl("MH_Outer", 0.34, 0.018, segs=28, loc=(0, 0, 0.009), mat=m_iron, bevel=0.004, parent=mh)
    add_cyl("MH_Inner", 0.30, 0.022, segs=28, loc=(0, 0, 0.011), mat=m_iron, bevel=0.003, parent=mh)
    for r in (0.10, 0.19, 0.26):
        bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=0.007, major_segments=24, minor_segments=6, location=(0, 0, 0.022))
        tr = bpy.context.active_object
        tr.name = f"MH_Ring_{r:.2f}"
        set_smooth(tr)
        tr.data.materials.append(m_iron)
        tr.parent = mh

    # 9. Slotted Street Drainage Grate (0.95 x 0.30m)
    dg = bpy.data.objects.new("DrainGrate", None)
    bpy.context.collection.objects.link(dg)
    add_box("DG_FrameL", (0.96, 0.025, 0.024), loc=(0, -0.14, 0.012), mat=m_iron, bevel=0.003, parent=dg)
    add_box("DG_FrameR", (0.96, 0.025, 0.024), loc=(0, 0.14, 0.012), mat=m_iron, bevel=0.003, parent=dg)
    add_box("DG_Well", (0.92, 0.25, 0.010), loc=(0, 0, 0.004), mat=m_dark, bevel=0.0, parent=dg)
    for i in range(18):
        gx = -0.44 + i * 0.052
        add_box(f"DG_Bar_{i}", (0.016, 0.26, 0.022), loc=(gx, 0, 0.013), mat=m_iron, bevel=0.002, parent=dg)

    # 10. Shopfront Potted Evergreen Plant (crisp radiating arching Japanese shrub leaves!)
    pp = bpy.data.objects.new("PottedPlant", None)
    bpy.context.collection.objects.link(pp)
    bpy.ops.mesh.primitive_cone_add(vertices=18, radius1=0.105, radius2=0.145, depth=0.26, location=(0, 0, 0.13))
    pot = bpy.context.active_object
    pot.name = "PP_Pot"
    set_smooth(pot)
    pot.data.materials.append(m_pot)
    pot.parent = pp
    add_cyl("PP_Rim", 0.155, 0.028, segs=18, loc=(0, 0, 0.26), mat=m_pot, bevel=0.005, parent=pp)
    add_cyl("PP_Soil", 0.135, 0.018, segs=14, loc=(0, 0, 0.248), mat=m_dark, parent=pp)
    # Natural slender arching evergreen blades (Japanese Aspidistra / storefront shrub)
    for i in range(22):
        ang = i * 2.39996
        tier = (i % 3)
        lean = 0.28 + tier * 0.22
        length = 0.24 + (i % 4) * 0.06
        rad = 0.03 + tier * 0.032
        bx = math.cos(ang) * rad
        by = math.sin(ang) * rad
        bz = 0.25 + length * 0.42
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.034, radius2=0.003, depth=length, location=(bx, by, bz), rotation=(math.sin(ang)*lean, -math.cos(ang)*lean, ang))
        lf = bpy.context.active_object
        lf.name = f"PP_Leaf_{i}"
        lf.scale = (1.0, 0.24, 1.0)
        bpy.ops.object.transform_apply(scale=True)
        set_smooth(lf)
        lf.data.materials.append(m_leaf)
        lf.parent = pp

    # 11. Tied Garbage Bag
    gb = bpy.data.objects.new("GarbageBag", None)
    bpy.context.collection.objects.link(gb)
    add_uv_sphere("GB_Body", 0.22, segs=14, rings=10, loc=(0, 0, 0.19), scale=(1.05, 0.95, 0.88), mat=m_bag, parent=gb)
    add_cyl("GB_Knot", 0.045, 0.08, segs=8, loc=(0, 0, 0.39), mat=m_bag, parent=gb)

    export_glb(os.path.join(OUT_ROOT, "street-props", "props_kit.glb"))


# ============================================================
# 6. HERO RAMEN SHOP & IZAKAYA INTERIOR/EXTERIOR KIT
# ============================================================
def build_ramen_interior_kit():
    clear_scene()
    m_paper = make_mat("Lantern_Paper", (1.0, 0.92, 0.76, 1.0), roughness=0.62, emission=(1.0, 0.78, 0.42, 1.0), emission_strength=2.4)
    m_lacquer = make_mat("Lantern_BlackCap", (0.04, 0.04, 0.04, 1.0), roughness=0.28, metallic=0.1)
    m_globe = make_mat("Globe_MilkGlass", (1.0, 0.93, 0.80, 1.0), roughness=0.18, emission=(1.0, 0.82, 0.50, 1.0), emission_strength=3.6)
    m_wood_dark = make_mat("Shop_DarkWood", (0.16, 0.09, 0.05, 1.0), roughness=0.45, metallic=0.0)
    m_wood_warm = make_mat("Shop_WarmWood", (0.38, 0.24, 0.12, 1.0), roughness=0.42, metallic=0.0)
    m_glass = make_mat("Shop_Glass", (0.90, 0.94, 0.96, 1.0), roughness=0.08, metallic=0.0, alpha=0.22)
    m_metal = make_mat("Shop_Metal", (0.28, 0.28, 0.30, 1.0), roughness=0.35, metallic=0.82)
    m_bowl = make_mat("Ramen_Bowl", (0.08, 0.07, 0.07, 1.0), roughness=0.16, metallic=0.05)
    m_broth = make_mat("Ramen_Broth", (0.62, 0.36, 0.14, 1.0), roughness=0.12, metallic=0.0)
    m_sake = make_mat("Sake_Glass", (0.12, 0.24, 0.10, 1.0), roughness=0.10, metallic=0.05)
    m_enamel = make_mat("Pendant_Enamel", (0.10, 0.12, 0.11, 1.0), roughness=0.24, metallic=0.60)

    # 1. Ribbed Oval Japanese Chochin Paper Lantern (with cylindrical UVs for vertical kanji!)
    lan = bpy.data.objects.new("ChochinLantern", None)
    bpy.context.collection.objects.link(lan)
    bm = bmesh.new()
    segs = 28
    rings = 24
    ring_vs = []
    for r_i in range(rings + 1):
        v_t = r_i / rings  # 0 bottom to 1 top
        z = (v_t - 0.5) * 0.54
        # Elongated oval barrel profile + bamboo wire rib corrugations
        profile = math.sin(v_t * math.pi)
        base_r = 0.095 + 0.072 * (profile ** 0.58)
        rib = 0.0045 * math.sin(v_t * math.pi * 16)
        rad = base_r + rib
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
    add_cyl("Chochin_CapTop", 0.105, 0.048, segs=24, loc=(0, 0, 0.285), mat=m_lacquer, bevel=0.005, parent=lan)
    add_cyl("Chochin_CapBot", 0.105, 0.044, segs=24, loc=(0, 0, -0.285), mat=m_lacquer, bevel=0.005, parent=lan)
    add_cyl("Chochin_Hook", 0.006, 0.12, segs=8, loc=(0, 0, 0.35), mat=m_metal, parent=lan)

    # 2. Warm Storefront Milk-Glass Globe Ceiling Lamp
    gl = bpy.data.objects.new("RoundGlobeLamp", None)
    bpy.context.collection.objects.link(gl)
    add_cyl("Globe_Mount", 0.048, 0.055, segs=16, loc=(0, 0, 0.10), mat=m_lacquer, parent=gl)
    add_uv_sphere("Globe_Bulb", 0.088, segs=20, rings=14, loc=(0, 0, 0), mat=m_globe, parent=gl)

    # 3. Ramen Counter Wooden Bar Stool
    stool = bpy.data.objects.new("BarStool", None)
    bpy.context.collection.objects.link(stool)
    add_cyl("Stool_Seat", 0.165, 0.042, segs=20, loc=(0, 0, 0.56), mat=m_wood_warm, bevel=0.010, parent=stool)
    for i in range(4):
        a = i * (math.pi / 2) + math.pi / 4
        add_tube_curve(f"Stool_Leg_{i}", [(math.cos(a)*0.11, math.sin(a)*0.11, 0.55), (math.cos(a)*0.16, math.sin(a)*0.16, 0.0)], radius=0.016, mat=m_wood_dark, parent=stool)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.145, minor_radius=0.008, major_segments=24, minor_segments=8, location=(0, 0, 0.20))
    ftring = bpy.context.active_object
    ftring.name = "Stool_FootRing"
    set_smooth(ftring)
    ftring.data.materials.append(m_metal)
    ftring.parent = stool

    # 4. Ceramic Ramen Bowl + Chopsticks
    bowl = bpy.data.objects.new("RamenBowl", None)
    bpy.context.collection.objects.link(bowl)
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=0.055, radius2=0.105, depth=0.088, location=(0, 0, 0.044))
    bobj = bpy.context.active_object
    bobj.name = "Bowl_Body"
    set_smooth(bobj)
    bobj.data.materials.append(m_bowl)
    bobj.parent = bowl
    add_cyl("Bowl_Broth", 0.095, 0.01, segs=18, loc=(0, 0, 0.072), mat=m_broth, parent=bowl)
    add_cyl("Chopstick_1", 0.003, 0.22, segs=6, loc=(0.01, 0.02, 0.092), rot=(0, math.pi/2, 0.08), mat=m_wood_warm, parent=bowl)
    add_cyl("Chopstick_2", 0.003, 0.22, segs=6, loc=(0.01, -0.005, 0.092), rot=(0, math.pi/2, -0.04), mat=m_wood_warm, parent=bowl)

    # 5. Sake Bottle (Isshobin 1.8L)
    sake = bpy.data.objects.new("SakeBottle", None)
    bpy.context.collection.objects.link(sake)
    add_cyl("Sake_Body", 0.052, 0.24, segs=14, loc=(0, 0, 0.12), mat=m_sake, bevel=0.008, parent=sake)
    add_cyl("Sake_Neck", 0.018, 0.13, segs=12, loc=(0, 0, 0.30), mat=m_sake, parent=sake)
    add_cyl("Sake_Cap", 0.020, 0.026, segs=12, loc=(0, 0, 0.37), mat=m_lacquer, parent=sake)

    # 6. Traditional Enamel Pendant Lamp
    pl = bpy.data.objects.new("PendantLamp", None)
    bpy.context.collection.objects.link(pl)
    add_cyl("PL_Cord", 0.004, 0.55, segs=8, loc=(0, 0, 0.35), mat=m_lacquer, parent=pl)
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=0.16, radius2=0.04, depth=0.095, location=(0, 0, 0.05))
    sh = bpy.context.active_object
    sh.name = "PL_Shade"
    set_smooth(sh)
    sh.data.materials.append(m_enamel)
    sh.parent = pl
    add_uv_sphere("PL_Bulb", 0.042, segs=14, rings=10, loc=(0, 0, 0.015), mat=m_globe, parent=pl)

    # 7. Traditional Japanese Sliding Wooden Door Panel (0.94W x 2.12H x 0.055D)
    door = bpy.data.objects.new("SlidingDoorPanel", None)
    bpy.context.collection.objects.link(door)
    # Left/right stiles
    add_box("Door_StileL", (0.075, 0.055, 2.12), loc=(-0.4325, 0, 1.06), mat=m_wood_dark, bevel=0.004, parent=door)
    add_box("Door_StileR", (0.075, 0.055, 2.12), loc=(0.4325, 0, 1.06), mat=m_wood_dark, bevel=0.004, parent=door)
    # Top/mid/bottom rails
    add_box("Door_RailTop", (0.80, 0.055, 0.09), loc=(0, 0, 2.075), mat=m_wood_dark, bevel=0.004, parent=door)
    add_box("Door_RailMid", (0.80, 0.055, 0.08), loc=(0, 0, 0.88), mat=m_wood_dark, bevel=0.004, parent=door)
    add_box("Door_RailBot", (0.80, 0.055, 0.12), loc=(0, 0, 0.06), mat=m_wood_dark, bevel=0.004, parent=door)
    # Lower recessed wooden kick panel
    add_box("Door_LowerPanel", (0.80, 0.024, 0.74), loc=(0, 0, 0.48), mat=m_wood_warm, bevel=0.003, parent=door)
    # Upper lattice muntins (horizontal & vertical grid bars)
    for mz in (1.18, 1.48, 1.78):
        add_box(f"Door_MuntinH_{mz}", (0.80, 0.028, 0.024), loc=(0, 0, mz), mat=m_wood_dark, bevel=0.002, parent=door)
    add_box("Door_MuntinV", (0.026, 0.028, 1.12), loc=(0, 0, 1.48), mat=m_wood_dark, bevel=0.002, parent=door)
    # Glass pane
    add_box("Door_Glass", (0.79, 0.008, 1.12), loc=(0, 0, 1.48), mat=m_glass, bevel=0.0, parent=door)
    # Metal handle
    add_box("Door_Handle", (0.025, 0.032, 0.18), loc=(-0.38, -0.036, 1.02), mat=m_metal, bevel=0.004, parent=door)

    export_glb(os.path.join(OUT_ROOT, "storefronts", "ramen_interior_kit.glb"))


# ============================================================
# 7. REALISTIC ARTICULATED PEDESTRIAN (1.72m tall, rainy coat)
# Clean hierarchy: Root -> Pelvis -> Torso -> Head, ArmL/R, ThighL/R -> ShinL/R -> FootL/R
# ============================================================
def build_pedestrian():
    clear_scene()
    m_coat = make_mat("Ped_Coat", (0.14, 0.16, 0.19, 1.0), roughness=0.42, metallic=0.05)
    m_pants = make_mat("Ped_Trousers", (0.08, 0.09, 0.11, 1.0), roughness=0.58, metallic=0.0)
    m_skin = make_mat("Ped_Skin", (0.72, 0.56, 0.46, 1.0), roughness=0.55, metallic=0.0)
    m_hair = make_mat("Ped_Hair", (0.05, 0.04, 0.04, 1.0), roughness=0.45, metallic=0.0)
    m_shoe = make_mat("Ped_Shoe", (0.05, 0.05, 0.05, 1.0), roughness=0.25, metallic=0.1)

    root = bpy.data.objects.new("PedestrianRoot", None)
    bpy.context.collection.objects.link(root)

    def make_joint(name, loc, parent):
        j = bpy.data.objects.new(name, None)
        j.location = loc
        bpy.context.collection.objects.link(j)
        j.parent = parent
        return j

    # Pelvis at z = 0.90m (local to root)
    pelvis = make_joint("Pelvis", (0, 0, 0.90), root)
    # Coat lower skirt/hips flaring smoothly
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=0.22, radius2=0.16, depth=0.34, location=(0, 0, -0.10))
    skirt = bpy.context.active_object
    skirt.name = "Coat_Skirt"
    skirt.scale = (1.05, 0.72, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    set_smooth(skirt)
    skirt.data.materials.append(m_coat)
    skirt.parent = pelvis

    # Torso at local z = +0.06
    torso = make_joint("Torso", (0, 0, 0.06), pelvis)
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=0.155, radius2=0.195, depth=0.48, location=(0, 0, 0.24))
    chest = bpy.context.active_object
    chest.name = "Coat_Torso"
    chest.scale = (1.08, 0.68, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    set_smooth(chest)
    chest.data.materials.append(m_coat)
    chest.parent = torso
    # Shoulders rounded cap + upturned coat collar
    add_uv_sphere("Coat_Shoulders", 0.20, segs=18, rings=10, loc=(0, 0, 0.45), scale=(1.12, 0.66, 0.42), mat=m_coat, parent=torso)
    add_cyl("Coat_Collar", 0.088, 0.075, segs=16, loc=(0, 0.01, 0.51), mat=m_coat, bevel=0.006, parent=torso)

    # Head at local z = +0.54 (world z ~ 1.50 -> top of head ~ 1.72)
    head = make_joint("Head", (0, 0, 0.54), torso)
    add_cyl("Neck", 0.048, 0.08, segs=12, loc=(0, 0, 0.02), mat=m_skin, parent=head)
    add_uv_sphere("Cranium", 0.095, segs=18, rings=12, loc=(0, -0.01, 0.13), scale=(0.88, 1.02, 1.12), mat=m_skin, parent=head)
    add_uv_sphere("HairCap", 0.102, segs=18, rings=12, loc=(0, 0.01, 0.155), scale=(0.92, 1.04, 1.02), mat=m_hair, parent=head)

    # Arms (Left = -X, Right = +X)
    for side, sx in (("L", -0.215), ("R", 0.215)):
        arm = make_joint(f"Arm{side}", (sx, 0, 0.44), torso)
        add_cyl(f"UpperArm_{side}", 0.054, 0.29, segs=14, loc=(0, 0, -0.145), mat=m_coat, bevel=0.012, parent=arm)
        forearm = make_joint(f"Forearm{side}", (0, 0, -0.29), arm)
        add_cyl(f"LowerArm_{side}", 0.044, 0.26, segs=14, loc=(0, 0, -0.13), mat=m_coat, bevel=0.010, parent=forearm)
        add_uv_sphere(f"Hand_{side}", 0.038, segs=10, rings=8, loc=(0, 0, -0.28), scale=(0.8, 0.9, 1.25), mat=m_skin, parent=forearm)

    # Legs (Left = -X, Right = +X)
    for side, sx in (("L", -0.095), ("R", 0.095)):
        thigh = make_joint(f"Thigh{side}", (sx, 0, -0.02), pelvis)
        add_cyl(f"UpperLeg_{side}", 0.070, 0.42, segs=14, loc=(0, 0, -0.21), mat=m_pants, bevel=0.014, parent=thigh)
        shin = make_joint(f"Shin{side}", (0, 0, -0.43), thigh)
        add_cyl(f"LowerLeg_{side}", 0.052, 0.41, segs=14, loc=(0, 0, -0.205), mat=m_pants, bevel=0.010, parent=shin)
        foot = make_joint(f"Foot{side}", (0, 0, -0.42), shin)
        add_box(f"Shoe_{side}", (0.095, 0.24, 0.065), loc=(0, -0.055, -0.005), mat=m_shoe, bevel=0.018, parent=foot)

    export_glb(os.path.join(OUT_ROOT, "characters", "pedestrian.glb"))


if __name__ == "__main__":
    build_vending_machine()
    build_bicycle()
    build_ac_unit()
    build_utility_pole_kit()
    build_props_kit()
    build_ramen_interior_kit()
    build_pedestrian()
    print("ALL BLENDER ASSETS BUILT SUCCESSFULLY!")
