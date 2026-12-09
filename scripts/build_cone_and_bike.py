import bpy
import bmesh
import math
import os

CONE_OUT = r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo\public\assets\street-props\traffic_cone_ultra.glb"
BIKE_OUT = r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo\public\assets\street-props\bicycle.glb"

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

def add_tube(name, points, radius=0.010, res=5, mat=None, parent=None, closed=False):
    cd = bpy.data.curves.new(name + "_c", type='CURVE')
    cd.dimensions = '3D'
    cd.bevel_depth = radius
    cd.bevel_resolution = res
    sp = cd.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for i, p in enumerate(points):
        sp.points[i].co = (p[0], p[1], p[2], 1.0)
    if closed:
        sp.use_cyclic_u = True
    obj = bpy.data.objects.new(name, cd)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    obj = bpy.context.active_object
    box_uv(obj)
    set_smooth(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    obj.select_set(False)
    return obj

def add_lathe_shell(name, profile, segs=28, mat=None, parent=None, flip_v=False):
    """Creates a smooth UV-mapped surface of revolution from [(z, r), ...] with clean cylindrical UVs."""
    bm = bmesh.new()
    rings = []
    for z, r in profile:
        row = []
        for s in range(segs):
            a = (s / segs) * math.pi * 2
            row.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
        rings.append(row)

    uv_l = bm.loops.layers.uv.new("UVMap")
    z0, z1 = profile[0][0], profile[-1][0]
    span = max(1e-5, abs(z1 - z0))
    for r_i in range(len(rings) - 1):
        v0 = (profile[r_i][0] - z0) / span
        v1 = (profile[r_i + 1][0] - z0) / span
        if flip_v:
            v0, v1 = 1.0 - v0, 1.0 - v1
        for s in range(segs):
            ns = (s + 1) % segs
            f = bm.faces.new((rings[r_i][s], rings[r_i][ns], rings[r_i+1][ns], rings[r_i+1][s]))
            u0 = s / segs
            u1 = (s + 1) / segs
            f.loops[0][uv_l].uv = (u0, v0)
            f.loops[1][uv_l].uv = (u1, v0)
            f.loops[2][uv_l].uv = (u1, v1)
            f.loops[3][uv_l].uv = (u0, v1)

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


# ============================================================
# 1. ULTRA-REALISTIC JAPANESE TRAFFIC CONE (カラーコーン + コーンベッド重り + コーンバー)
# ============================================================
def build_ultra_traffic_cone():
    clear_scene()

    m_red    = make_mat("Cone_RedHDPE", (0.76, 0.14, 0.06, 1.0), roughness=0.40, metallic=0.0)
    m_rubber = make_mat("Cone_RubberWeight", (0.055, 0.058, 0.062, 1.0), roughness=0.82, metallic=0.0)
    m_refl   = make_mat("Cone_ReflectiveBand", (0.90, 0.92, 0.94, 1.0), roughness=0.22, metallic=0.12)
    m_dark   = make_mat("Cone_HollowInner", (0.08, 0.03, 0.02, 1.0), roughness=0.88, metallic=0.0)
    m_bar    = make_mat("Cone_BarStripe", (0.85, 0.68, 0.10, 1.0), roughness=0.38, metallic=0.0)

    # A. Standalone Ultra-Realistic Japanese 70cm Traffic Cone with Black Rubber Weight Collar!
    cone = bpy.data.objects.new("TrafficConeUltra", None)
    bpy.context.collection.objects.link(cone)

    # 1. Molded square red PVC flange base + 4 rubber anti-slip underside feet
    add_box("TC_FlangeBase", (0.365, 0.365, 0.028), loc=(0, 0, 0.016), mat=m_red, bevel=0.008, parent=cone)
    for sx in (-0.155, 0.155):
        for sy in (-0.155, 0.155):
            add_box(f"TC_Foot_{sx}_{sy}", (0.048, 0.048, 0.010), loc=(sx, sy, 0.005), mat=m_rubber, bevel=0.002, parent=cone)

    # 2. Iconic Heavy Black Vulcanized Rubber Weight Collar ("コーンベッド" dropped around base!)
    # Beveled square outer weight frame with circular center hole gripping the cone base!
    w_segs = 4
    add_box("TC_WeightL", (0.088, 0.355, 0.044), loc=(-0.138, 0.0, 0.046), mat=m_rubber, bevel=0.010, parent=cone)
    add_box("TC_WeightR", (0.088, 0.355, 0.044), loc=( 0.138, 0.0, 0.046), mat=m_rubber, bevel=0.010, parent=cone)
    add_box("TC_WeightF", (0.205, 0.088, 0.044), loc=(0.0, -0.138, 0.046), mat=m_rubber, bevel=0.010, parent=cone)
    add_box("TC_WeightB", (0.205, 0.088, 0.044), loc=(0.0,  0.138, 0.046), mat=m_rubber, bevel=0.010, parent=cone)
    # Beveled rubber inner collar torus gripping cone flare
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.146, minor_radius=0.022, major_segments=28, minor_segments=10,
        location=(0, 0, 0.056)
    )
    w_ring = bpy.context.active_object
    w_ring.name = "TC_WeightCollarRing"
    set_smooth(w_ring)
    w_ring.data.materials.append(m_rubber)
    w_ring.parent = cone

    # 3. Sculpted hollow-top tapered red-orange polyethylene cone body (smooth flare -> tapered body -> rolled open top lip!)
    # Outer profile from z=0.028 to z=0.700, curling cleanly INSIDE to z=0.620 so the open top bore is real 3D!
    outer_profile = [
        (0.026, 0.162),
        (0.048, 0.146),
        (0.082, 0.134),
        (0.240, 0.107),
        (0.450, 0.072),
        (0.655, 0.038),
        (0.692, 0.034),
        (0.702, 0.030),
        (0.698, 0.024),
        (0.625, 0.028),
    ]
    add_lathe_shell("TC_BodyShell", outer_profile, segs=32, mat=m_red, parent=cone)
    # Dark interior bore plug deep inside top opening so looking straight down shows realistic shadow!
    add_cyl("TC_InnerShadow", 0.026, 0.02, segs=16, loc=(0, 0, 0.635), mat=m_dark, parent=cone)

    # 4. Twin High-Intensity Prismatic Retro-Reflective White Collars (wrapping tapered cone with real 1.5mm thickness!)
    # Upper wide reflective collar (z = 0.455..0.565) & lower medium collar (z = 0.295..0.385)
    add_lathe_shell("TC_ReflectiveUpper", [
        (0.452, 0.0740), (0.562, 0.0558)
    ], segs=32, mat=m_refl, parent=cone)
    add_lathe_shell("TC_ReflectiveLower", [
        (0.292, 0.1006), (0.382, 0.0858)
    ], segs=32, mat=m_refl, parent=cone)

    # 5. Molded vertical anti-stack ribs around lower base transition
    for r_i in range(8):
        ang = (r_i / 8.0) * math.pi * 2
        rx = math.cos(ang) * 0.140
        ry = math.sin(ang) * 0.140
        add_box(f"TC_BaseRib_{r_i}", (0.012, 0.012, 0.058), loc=(rx, ry, 0.078), rot=(0, 0, ang), mat=m_red, bevel=0.002, parent=cone)

    # B. Classic Japanese Connecting Cone Bar (コーンバー, 1.25m span with twin molded black PVC end loops!)
    cbar = bpy.data.objects.new("TrafficConeBar", None)
    bpy.context.collection.objects.link(cbar)
    # Striped tubular pole (length 1.20m along X, radius 17mm)
    add_cyl("CB_Pole", 0.017, 1.18, segs=16, loc=(0, 0, 0), rot=(0, math.pi/2, 0), mat=m_bar, parent=cbar)
    # Twin molded black plastic ring loops at ends (slip cleanly right over two traffic cone tips!)
    for sx in (-0.61, 0.61):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.050, minor_radius=0.011, major_segments=20, minor_segments=8,
            location=(sx, 0, 0)
        )
        lp = bpy.context.active_object
        lp.name = f"CB_Loop_{sx}"
        set_smooth(lp)
        lp.data.materials.append(m_rubber)
        lp.parent = cbar

    os.makedirs(os.path.dirname(CONE_OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=CONE_OUT, export_format='GLB', export_yup=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT', export_apply=True
    )
    print(f"Exported: {CONE_OUT} ({os.path.getsize(CONE_OUT)//1024} KB)")


# ============================================================
# 2. MUSEUM-GRADE JAPANESE MAMACHARI BICYCLE (ママチャリ, 1.74L x 1.04H x 0.56W)
# ============================================================
def build_ultra_bicycle():
    clear_scene()
    root = bpy.data.objects.new("Bicycle", None)
    bpy.context.collection.objects.link(root)

    m_frame   = make_mat("Bike_Frame", (0.14, 0.22, 0.30, 1.0), roughness=0.26, metallic=0.62)
    m_chrome  = make_mat("Bike_Chrome", (0.82, 0.84, 0.86, 1.0), roughness=0.14, metallic=0.95)
    m_steel   = make_mat("Bike_DarkSteel", (0.16, 0.17, 0.19, 1.0), roughness=0.44, metallic=0.80)
    m_rubber  = make_mat("Bike_Rubber", (0.05, 0.052, 0.056, 1.0), roughness=0.72, metallic=0.0)
    m_saddle  = make_mat("Bike_Saddle", (0.16, 0.09, 0.055, 1.0), roughness=0.48, metallic=0.0)
    m_basket  = make_mat("Bike_Basket", (0.18, 0.19, 0.21, 1.0), roughness=0.38, metallic=0.72)
    m_refl_r  = make_mat("Bike_ReflectorRed", (0.86, 0.06, 0.04, 1.0), roughness=0.14, metallic=0.10, emission=(0.55, 0.04, 0.02, 1.0), em_str=0.35)
    m_refl_a  = make_mat("Bike_ReflectorAmber", (0.90, 0.52, 0.06, 1.0), roughness=0.16, metallic=0.08)
    m_lens    = make_mat("Bike_LampLens", (0.88, 0.93, 0.98, 1.0), roughness=0.08, metallic=0.10, alpha=0.55)
    m_brass   = make_mat("Bike_Brass", (0.76, 0.58, 0.24, 1.0), roughness=0.26, metallic=0.92)
    m_reg     = make_mat("Bike_RegSticker", (0.92, 0.78, 0.12, 1.0), roughness=0.34, metallic=0.0)

    wheel_r = 0.330
    # 1. Realistic 26" Wheels: Contoured Tires, Double-Wall Stainless Rims, Valve Stems, Hub Dynamo, 20 Crossed Spokes & Crescent Fenders!
    for label, wx in (("Front", 0.545), ("Rear", -0.545)):
        # Main rubber tire torus + subtle inner tread band
        bpy.ops.mesh.primitive_torus_add(
            major_radius=wheel_r - 0.021, minor_radius=0.0225,
            major_segments=36, minor_segments=14,
            location=(wx, 0, wheel_r), rotation=(math.pi/2, 0, 0)
        )
        tire = bpy.context.active_object
        tire.name = f"Bike_Tire_{label}"
        set_smooth(tire)
        tire.data.materials.append(m_rubber)
        tire.parent = root

        # Stainless box-section wheel rim
        bpy.ops.mesh.primitive_torus_add(
            major_radius=wheel_r - 0.043, minor_radius=0.0115,
            major_segments=36, minor_segments=8,
            location=(wx, 0, wheel_r), rotation=(math.pi/2, 0, 0)
        )
        rim = bpy.context.active_object
        rim.name = f"Bike_Rim_{label}"
        set_smooth(rim)
        rim.data.materials.append(m_chrome)
        rim.parent = root

        # Brass tire inflation valve stem sticking inward from bottom of rim!
        add_cyl(f"Bike_Valve_{label}", 0.0032, 0.024, segs=6, loc=(wx, 0, wheel_r - (wheel_r - 0.060)), mat=m_brass, parent=root)

        # Realistic wheel hub (larger brushed aluminum Hub Dynamo on front wheel; roller brake drum on rear!)
        hub_r = 0.032 if label == "Front" else 0.036
        add_cyl(f"Bike_Hub_{label}", hub_r, 0.088, segs=16, loc=(wx, 0, wheel_r), rot=(math.pi/2, 0, 0), mat=m_chrome, bevel=0.004, parent=root)
        # Axle lock nuts on both sides
        for sy in (-0.056, 0.056):
            add_cyl(f"Bike_AxleNut_{label}_{sy}", 0.009, 0.014, segs=6, loc=(wx, sy, wheel_r), rot=(math.pi/2, 0, 0), mat=m_chrome, parent=root)

        # 20 thin tangent-crossed stainless spokes (alternating left & right hub dish flanges!)
        num_spokes = 20
        for s in range(num_spokes):
            ang = (s / num_spokes) * math.pi * 2
            side_y = 0.026 if (s % 2 == 0) else -0.026
            tang_off = 0.24 if (s % 2 == 0) else -0.24
            sx = wx + math.cos(ang + tang_off) * hub_r * 0.85
            sz = wheel_r + math.sin(ang + tang_off) * hub_r * 0.85
            ex = wx + math.cos(ang) * (wheel_r - 0.044)
            ez = wheel_r + math.sin(ang) * (wheel_r - 0.044)
            add_tube(f"Spoke_{label}_{s}", [(sx, side_y, sz), (ex, 0.0, ez)], radius=0.0014, res=2, mat=m_chrome, parent=root)

        # Curved crescent rolled-steel mudguard / fender + twin chrome V-stays bolted to axle!
        fpts = []
        a_start = math.radians(-22 if label == "Front" else 16)
        a_end   = math.radians(146 if label == "Front" else 206)
        for i in range(16):
            a = a_start + (a_end - a_start) * (i / 15.0)
            fpts.append((wx + math.cos(a) * (wheel_r + 0.017), 0, wheel_r + math.sin(a) * (wheel_r + 0.017)))
        add_tube(f"Bike_Fender_{label}", fpts, radius=0.018, res=5, mat=m_frame, parent=root)
        # Fender support stay rods from axle to fender arc
        stay_ang = math.radians(136 if label == "Front" else 196)
        stx = wx + math.cos(stay_ang) * (wheel_r + 0.017)
        stz = wheel_r + math.sin(stay_ang) * (wheel_r + 0.017)
        for sy in (-0.046, 0.046):
            add_tube(f"FenderStay_{label}_{sy}", [(wx, sy, wheel_r), (stx, sy * 0.35, stz)], radius=0.0028, res=3, mat=m_chrome, parent=root)

        # Rear fender iconic red prismatic safety reflector + black rubber lower mudflap!
        if label == "Rear":
            ra = math.radians(176)
            add_box("Bike_RearReflectorBase", (0.022, 0.036, 0.048), loc=(wx + math.cos(ra)*(wheel_r+0.034), 0, wheel_r + math.sin(ra)*(wheel_r+0.034)), mat=m_steel, bevel=0.003, parent=root)
            add_box("Bike_RearReflectorLens", (0.012, 0.030, 0.040), loc=(wx + math.cos(ra)*(wheel_r+0.044), 0, wheel_r + math.sin(ra)*(wheel_r+0.044)), mat=m_refl_r, bevel=0.003, parent=root)
            ma = math.radians(208)
            add_box("Bike_MudFlap", (0.012, 0.056, 0.075), loc=(wx + math.cos(ma)*(wheel_r+0.022), 0, wheel_r + math.sin(ma)*(wheel_r+0.022) - 0.02), rot=(0, -0.25, 0), mat=m_rubber, bevel=0.002, parent=root)

    # 2. Classic Japanese Swan-Neck Step-Through Lugged Steel Frame + Yellow Police Registration Sticker!
    add_tube("Bike_HeadTube", [(0.425, 0, 0.635), (0.365, 0, 0.855)], radius=0.018, res=6, mat=m_frame, parent=root)
    # Chrome upper & lower headset bearing cups
    add_cyl("Bike_HeadCupTop", 0.021, 0.018, segs=16, loc=(0.365, 0, 0.858), rot=(0, -0.27, 0), mat=m_chrome, parent=root)
    add_cyl("Bike_HeadCupBot", 0.021, 0.018, segs=16, loc=(0.425, 0, 0.632), rot=(0, -0.27, 0), mat=m_chrome, parent=root)

    # Smooth curved twin step-through swan-neck frame tubes!
    add_tube("Bike_DownTube", [(0.415, 0, 0.665), (0.28, 0, 0.50), (0.12, 0, 0.36), (-0.075, 0, 0.305)], radius=0.017, res=6, mat=m_frame, parent=root)
    add_tube("Bike_StepTube", [(0.382, 0, 0.795), (0.24, 0, 0.62), (0.06, 0, 0.50), (-0.135, 0, 0.495)], radius=0.013, res=6, mat=m_frame, parent=root)
    add_tube("Bike_SeatTube", [(-0.075, 0, 0.305), (-0.215, 0, 0.765)], radius=0.0165, res=6, mat=m_frame, parent=root)
    add_tube("Bike_SeatPost", [(-0.215, 0, 0.765), (-0.238, 0, 0.855)], radius=0.0125, res=5, mat=m_chrome, parent=root)
    add_cyl("Bike_SeatClamp", 0.020, 0.022, segs=14, loc=(-0.215, 0, 0.762), rot=(0, -0.29, 0), mat=m_chrome, parent=root)

    # Authentic yellow Tokyo Bicycle Registration Sticker (防犯登録) wrapped cleanly on seat tube!
    add_cyl("Bike_RegSticker", 0.0175, 0.058, segs=14, loc=(-0.165, 0, 0.595), rot=(0, -0.29, 0), mat=m_reg, parent=root)

    # Front curved fork blades, rear chain stays & seat stays
    for sy in (-0.048, 0.048):
        add_tube(f"Bike_Fork_{sy}", [(0.425, sy*0.32, 0.635), (0.468, sy*0.85, 0.49), (0.515, sy, 0.39), (0.545, sy, wheel_r)], radius=0.0115, res=5, mat=m_frame, parent=root)
        add_tube(f"Bike_ChainStay_{sy}", [(-0.075, sy*0.42, 0.305), (-0.32, sy*0.95, 0.315), (-0.545, sy, wheel_r)], radius=0.0095, res=5, mat=m_frame, parent=root)
        add_tube(f"Bike_SeatStay_{sy}", [(-0.205, sy*0.38, 0.705), (-0.545, sy, wheel_r)], radius=0.0085, res=5, mat=m_frame, parent=root)

    # Iconic Japanese Rear Horseshoe Wheel Ring Lock (馬蹄錠 / サークル錠) mounted on seat stays!
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.056, minor_radius=0.011, major_segments=20, minor_segments=8,
        location=(-0.33, 0, 0.57), rotation=(0, 0.72, 0)
    )
    rlock = bpy.context.active_object
    rlock.name = "Bike_RingLock"
    set_smooth(rlock)
    rlock.data.materials.append(m_steel)
    rlock.parent = root
    add_cyl("Bike_RingLockKnob", 0.012, 0.024, segs=10, loc=(-0.32, 0.062, 0.58), rot=(math.pi/2, 0, 0), mat=m_brass, parent=root)

    # 3. Complete Cockpit: Quill Stem, Swept-Back City Handlebars, Ribbed Grips, Brake Levers, Cables, Bell & Dynamo Lamp!
    add_tube("Bike_Stem", [(0.365, 0, 0.855), (0.338, 0, 0.968), (0.372, 0, 0.985)], radius=0.0115, res=5, mat=m_chrome, parent=root)
    add_tube("Bike_Handlebar", [
        (0.225, -0.275, 0.965), (0.325, -0.21, 0.982), (0.372, -0.09, 0.985),
        (0.372, 0.0, 0.985),
        (0.372, 0.09, 0.985), (0.325, 0.21, 0.982), (0.225, 0.275, 0.965)
    ], radius=0.011, res=5, mat=m_chrome, parent=root)
    for sy in (-1, 1):
        add_tube(f"Bike_Grip_{sy}", [(0.255, sy*0.258, 0.972), (0.165, sy*0.282, 0.958)], radius=0.0155, res=6, mat=m_rubber, parent=root)
        # Brake lever perch & curved chrome lever!
        add_box(f"Bike_BrakePerch_{sy}", (0.032, 0.028, 0.028), loc=(0.275, sy*0.242, 0.968), mat=m_steel, bevel=0.004, parent=root)
        add_tube(f"Bike_BrakeLever_{sy}", [(0.285, sy*0.242, 0.965), (0.275, sy*0.272, 0.955), (0.220, sy*0.295, 0.945)], radius=0.0055, res=4, mat=m_chrome, parent=root)

    # Classic thumb-ring bicycle bell (ベル) on left handlebar!
    add_cyl("Bike_BellDome", 0.024, 0.020, segs=16, loc=(0.315, 0.195, 1.006), mat=m_chrome, bevel=0.006, parent=root)

    # Graceful looping black Bowden brake cable housings from handlebars down to front caliper & rear drum brake!
    add_tube("Bike_CableFront", [(0.29, 0.23, 0.96), (0.36, 0.14, 0.88), (0.43, 0.04, 0.72), (0.46, 0.02, 0.65)], radius=0.0032, res=3, mat=m_rubber, parent=root)
    add_tube("Bike_CableRear",  [(0.29,-0.23, 0.96), (0.35,-0.12, 0.85), (0.24,-0.04, 0.56), (-0.12,-0.03, 0.34), (-0.50,-0.05, 0.33)], radius=0.0032, res=3, mat=m_rubber, parent=root)
    # Front caliper brake arms gripping front rim
    add_box("Bike_FrontCaliper", (0.026, 0.072, 0.056), loc=(0.465, 0.0, 0.648), mat=m_chrome, bevel=0.004, parent=root)

    # Classic Japanese Bullet Dynamo LED Headlight mounted cleanly beneath front basket bracket!
    add_cyl("Bike_LampBody", 0.028, 0.076, segs=16, loc=(0.505, 0.048, 0.645), rot=(0, math.pi/2, 0), mat=m_steel, bevel=0.008, parent=root)
    add_cyl("Bike_LampBezel", 0.030, 0.012, segs=16, loc=(0.542, 0.048, 0.645), rot=(0, math.pi/2, 0), mat=m_chrome, bevel=0.002, parent=root)
    add_cyl("Bike_LampLens", 0.026, 0.008, segs=16, loc=(0.546, 0.048, 0.645), rot=(0, math.pi/2, 0), mat=m_lens, parent=root)

    # 4. Detailed Tapered Steel Wire-Mesh Front Shopping Basket (前カゴ) + Twin Fork Support Struts!
    bx, bz = 0.575, 0.785
    add_box("Bike_BasketFloor", (0.25, 0.33, 0.010), loc=(bx, 0, bz - 0.115), mat=m_basket, bevel=0.002, parent=root)
    for z_ring in (bz - 0.11, bz - 0.05, bz + 0.01, bz + 0.07, bz + 0.125):
        w_sc = 1.0 + (z_ring - (bz - 0.11)) * 0.52
        hx, hy = 0.125 * w_sc, 0.165 * w_sc
        rad = 0.0062 if z_ring > bz + 0.10 else 0.0032
        add_tube(f"BasketRing_{z_ring:.2f}", [
            (bx - hx, -hy, z_ring), (bx + hx, -hy, z_ring),
            (bx + hx,  hy, z_ring), (bx - hx,  hy, z_ring)
        ], radius=rad, res=4, mat=m_basket, parent=root, closed=True)
    # Dense vertical side & front/back steel wire ribs
    for i in range(7):
        t = -1.0 + 2.0 * (i / 6.0)
        add_tube(f"BasketRibL_{i}", [(bx + t*0.125, -0.165, bz-0.11), (bx + t*0.140, -0.185, bz+0.125)], radius=0.0024, res=3, mat=m_basket, parent=root)
        add_tube(f"BasketRibR_{i}", [(bx + t*0.125,  0.165, bz-0.11), (bx + t*0.140,  0.185, bz+0.125)], radius=0.0024, res=3, mat=m_basket, parent=root)
    for j in range(5):
        t = -1.0 + 2.0 * (j / 4.0)
        add_tube(f"BasketRibF_{j}", [(bx + 0.125, t*0.165, bz-0.11), (bx + 0.140, t*0.185, bz+0.125)], radius=0.0024, res=3, mat=m_basket, parent=root)
        add_tube(f"BasketRibB_{j}", [(bx - 0.125, t*0.165, bz-0.11), (bx - 0.140, t*0.185, bz+0.125)], radius=0.0024, res=3, mat=m_basket, parent=root)
    # Basket head-tube mounting strap + twin chrome struts down to front wheel axle!
    add_box("Bike_BasketClamp", (0.095, 0.075, 0.016), loc=(0.42, 0, 0.80), mat=m_chrome, bevel=0.002, parent=root)
    for sy in (-0.055, 0.055):
        add_tube(f"BasketStrut_{sy}", [(bx, sy*1.4, bz - 0.118), (0.545, sy, wheel_r)], radius=0.0042, res=4, mat=m_chrome, parent=root)

    # 5. Contoured Ergonomic City Saddle (Wide Rear, Tapered Nose, Twin Chrome Coil Springs!)
    # Build sculpted 3-part padded contour instead of a ball
    add_box("Bike_SaddleRear", (0.145, 0.195, 0.048), loc=(-0.295, 0, 0.878), mat=m_saddle, bevel=0.022, parent=root)
    add_box("Bike_SaddleNose", (0.145, 0.078, 0.040), loc=(-0.175, 0, 0.876), mat=m_saddle, bevel=0.016, parent=root)
    # Twin coiled chrome shock absorber springs tucked under rear of saddle!
    for sy in (-0.058, 0.058):
        add_cyl(f"Bike_SaddleSpring_{sy}", 0.016, 0.052, segs=12, loc=(-0.31, sy, 0.835), mat=m_chrome, bevel=0.004, parent=root)
        add_tube(f"Bike_SaddleRail_{sy}", [(-0.31, sy, 0.812), (-0.23, sy*0.45, 0.838), (-0.14, 0, 0.858)], radius=0.0045, res=3, mat=m_chrome, parent=root)

    # 6. Welded Rear Tubular Cargo Rack (リアキャリア) + Spring Luggage Bail!
    add_tube("Bike_RackDeck", [(-0.27, -0.092, 0.712), (-0.73, -0.092, 0.712), (-0.73, 0.092, 0.712), (-0.27, 0.092, 0.712)], radius=0.0072, res=5, mat=m_chrome, parent=root, closed=True)
    for rx in (-0.38, -0.50, -0.62):
        add_tube(f"RackCross_{rx}", [(rx, -0.092, 0.712), (rx, 0.092, 0.712)], radius=0.0045, res=4, mat=m_chrome, parent=root)
    for sy in (-0.088, 0.088):
        add_tube(f"RackLeg_{sy}", [(-0.68, sy, 0.712), (-0.545, sy*0.62, wheel_r)], radius=0.0062, res=4, mat=m_chrome, parent=root)
        add_tube(f"RackStay_{sy}", [(-0.27, sy, 0.712), (-0.21, sy*0.32, 0.708)], radius=0.0055, res=4, mat=m_chrome, parent=root)

    # 7. Full-Enclosed Japanese Curved Chaincase + Opposed Forged Crank Arms + Reflector Pedals + Heavy Dual Drop-Stand!
    add_cyl("Bike_ChainCaseFront", 0.092, 0.036, segs=20, loc=(-0.075, -0.056, 0.305), rot=(math.pi/2, 0, 0), mat=m_frame, bevel=0.008, parent=root)
    add_cyl("Bike_ChainCaseRear",  0.058, 0.034, segs=18, loc=(-0.545, -0.056, 0.330), rot=(math.pi/2, 0, 0), mat=m_frame, bevel=0.006, parent=root)
    add_box("Bike_ChainCaseMid",   (0.47, 0.034, 0.132), loc=(-0.31, -0.056, 0.318), rot=(0, -0.05, 0), mat=m_frame, bevel=0.012, parent=root)

    # Forged chrome crank arms + ribbed rubber pedals with amber safety reflectors!
    add_cyl("Bike_BBSpindle", 0.014, 0.155, segs=10, loc=(-0.075, 0, 0.305), rot=(math.pi/2, 0, 0), mat=m_chrome, parent=root)
    add_box("Bike_CrankL", (0.022, 0.014, 0.165), loc=(-0.075,  0.084, 0.232), mat=m_chrome, bevel=0.003, parent=root)
    add_box("Bike_CrankR", (0.022, 0.014, 0.165), loc=(-0.075, -0.084, 0.378), mat=m_chrome, bevel=0.003, parent=root)
    for lbl, py, pz in (("L", 0.138, 0.158), ("R", -0.138, 0.452)):
        add_box(f"Bike_Pedal_{lbl}", (0.095, 0.068, 0.024), loc=(-0.075, py, pz), mat=m_rubber, bevel=0.004, parent=root)
        add_box(f"Bike_PedalRefl_{lbl}", (0.010, 0.052, 0.012), loc=(-0.122, py, pz), mat=m_refl_a, bevel=0.001, parent=root)

    # Heavy Japanese Dual-Leg Rear Drop-Stand (両立スタンド — iconic mamachari silhouette resting squarely on ground!)
    add_tube("Bike_Kickstand", [
        (-0.545,  0.058, wheel_r), (-0.645,  0.175, 0.012),
        (-0.645, -0.175, 0.012), (-0.545, -0.058, wheel_r)
    ], radius=0.008, res=5, mat=m_chrome, parent=root)
    # Foot-lever tab extending behind right drop-stand leg
    add_tube("Bike_StandTab", [(-0.645, -0.175, 0.012), (-0.715, -0.195, 0.045)], radius=0.0065, res=4, mat=m_chrome, parent=root)

    os.makedirs(os.path.dirname(BIKE_OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=BIKE_OUT, export_format='GLB', export_yup=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT', export_apply=True
    )
    print(f"Exported: {BIKE_OUT} ({os.path.getsize(BIKE_OUT)//1024} KB)")

if __name__ == "__main__":
    build_ultra_traffic_cone()
    build_ultra_bicycle()
    print("ALL ULTRA TRAFFIC CONE & MAMACHARI BICYCLE GLBS BUILT!")
