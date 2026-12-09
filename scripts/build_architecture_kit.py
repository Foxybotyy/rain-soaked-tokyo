import bpy
import bmesh
import math
import os

OUT_PATH = r"C:\Users\badfo\.gemini\antigravity\scratch\rain-soaked-tokyo\public\assets\buildings\architecture_kit.glb"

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

def add_box(name, size, loc=(0,0,0), rot=(0,0,0), mat=None, bevel=0.003, parent=None, uv_scale=1.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    box_uv(obj, uv_scale)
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

def build_all():
    clear_scene()

    # Shared semantic material slots (upgraded cleanly to TSL shaders on load in Three.js!)
    m_shutter   = make_mat("Arch_ShutterMetal", (0.48, 0.48, 0.46, 1.0), roughness=0.48, metallic=0.68)
    m_shutter_d = make_mat("Arch_ShutterRail", (0.20, 0.21, 0.22, 1.0), roughness=0.52, metallic=0.76)
    m_alum      = make_mat("Arch_Aluminum", (0.42, 0.44, 0.46, 1.0), roughness=0.34, metallic=0.82)
    m_dark_alum = make_mat("Arch_DarkMetal", (0.14, 0.15, 0.17, 1.0), roughness=0.44, metallic=0.76)
    m_rust      = make_mat("Arch_RustedSteel", (0.24, 0.18, 0.15, 1.0), roughness=0.68, metallic=0.58)
    m_rubber    = make_mat("Arch_RubberSeal", (0.06, 0.06, 0.07, 1.0), roughness=0.82, metallic=0.0)
    m_conc      = make_mat("Arch_ConcreteTrim", (0.46, 0.45, 0.43, 1.0), roughness=0.86, metallic=0.0)
    m_wood_d    = make_mat("Arch_DarkWood", (0.15, 0.09, 0.05, 1.0), roughness=0.58, metallic=0.0)
    m_wood_w    = make_mat("Arch_WarmWood", (0.34, 0.22, 0.12, 1.0), roughness=0.52, metallic=0.0)
    m_galv      = make_mat("Arch_Galvanized", (0.52, 0.54, 0.56, 1.0), roughness=0.40, metallic=0.82)
    m_glass     = make_mat("Arch_GlassClear", (0.78, 0.86, 0.92, 1.0), roughness=0.06, metallic=0.05, alpha=0.26)
    m_frost     = make_mat("Arch_GlassFrosted", (0.82, 0.85, 0.88, 1.0), roughness=0.36, metallic=0.02, alpha=0.68)
    m_brass     = make_mat("Arch_Brass", (0.68, 0.56, 0.30, 1.0), roughness=0.28, metallic=0.90)
    m_tile_roof = make_mat("Arch_KawaraTile", (0.14, 0.15, 0.17, 1.0), roughness=0.42, metallic=0.12)
    m_tank_frp  = make_mat("Arch_TankFRP", (0.68, 0.69, 0.67, 1.0), roughness=0.54, metallic=0.05)
    m_curtain   = make_mat("Arch_Curtain", (0.76, 0.72, 0.64, 1.0), roughness=0.88, metallic=0.0)
    m_chrome    = make_mat("Arch_Chrome", (0.78, 0.80, 0.82, 1.0), roughness=0.18, metallic=0.95)
    m_intercom  = make_mat("Arch_IntercomLED", (0.95, 0.65, 0.25, 1.0), roughness=0.2, emission=(1.0, 0.65, 0.22, 1.0), em_str=2.5)
    m_noren     = make_mat("Arch_NorenFabric", (0.48, 0.14, 0.12, 1.0), roughness=0.88, metallic=0.0)

    # All components modeled facing -Y in Blender (= +Z in glTF!) for uniform orientation!

    # ============================================================
    # 1. REAL 3D INTERLOCKING CORRUGATED METAL ROLLER SHUTTER (3.0W x 2.55H)
    # ============================================================
    sh = bpy.data.objects.new("RollerShutter3D", None)
    bpy.context.collection.objects.link(sh)
    # Overhead steel housing box (shutter drum box) + top drip flashing + bolted front inspection panel!
    add_box("SH_Housing", (3.12, 0.28, 0.30), loc=(0, -0.10, 2.42), mat=m_shutter_d, bevel=0.006, parent=sh)
    add_box("SH_HousingDrip", (3.16, 0.04, 0.024), loc=(0, -0.248, 2.562), mat=m_dark_alum, bevel=0.003, parent=sh)
    add_box("SH_InspectPlate", (2.92, 0.012, 0.22), loc=(0, -0.242, 2.41), mat=m_shutter, bevel=0.002, parent=sh)
    for bx in (-1.38, -0.70, 0.0, 0.70, 1.38):
        add_cyl(f"SH_BoxBoltT_{bx}", 0.006, 0.010, segs=6, loc=(bx, -0.250, 2.50), rot=(math.pi/2, 0, 0), mat=m_chrome, parent=sh)
        add_cyl(f"SH_BoxBoltB_{bx}", 0.006, 0.010, segs=6, loc=(bx, -0.250, 2.32), rot=(math.pi/2, 0, 0), mat=m_chrome, parent=sh)
    # Left & Right U-channel vertical guide rails + angled bottom water-shed shoes + bolt flanges
    for sx in (-1.51, 1.51):
        add_box(f"SH_Rail_{sx}", (0.068, 0.082, 2.34), loc=(sx, -0.02, 1.17), mat=m_shutter_d, bevel=0.003, parent=sh)
        add_box(f"SH_RailLip_{sx}", (0.018, 0.046, 2.32), loc=(sx + (-0.028 if sx > 0 else 0.028), -0.042, 1.17), mat=m_dark_alum, bevel=0.002, parent=sh)
        for bz in (0.28, 0.88, 1.48, 2.08):
            add_cyl(f"SH_Bolt_{sx}_{bz}", 0.008, 0.014, segs=6, loc=(sx + (0.04 if sx > 0 else -0.04), -0.04, bz), rot=(math.pi/2, 0, 0), mat=m_chrome, parent=sh)
    # 25 individually beveled interlocking horizontal slats catching realistic street highlights!
    slat_h = 0.088
    for i in range(25):
        sz = 0.105 + i * slat_h
        # Alternating subtle stepped corrugated rib depth + chamfered interlock crease!
        add_box(f"SH_SlatMain_{i}", (2.96, 0.022, slat_h - 0.012), loc=(0, -0.012, sz), rot=(0.06, 0, 0), mat=m_shutter, bevel=0.003, parent=sh)
        add_box(f"SH_SlatBead_{i}", (2.96, 0.028, 0.016), loc=(0, -0.018, sz - slat_h * 0.42), mat=m_shutter, bevel=0.002, parent=sh)
    # Heavy bottom T-locking bar + rubber floor gasket + recessed lift hand-grips + center keyhole lock + floor padlock!
    add_box("SH_BottomBar", (2.98, 0.046, 0.068), loc=(0, -0.022, 0.045), mat=m_shutter_d, bevel=0.004, parent=sh)
    add_box("SH_RubberSeal", (2.98, 0.036, 0.018), loc=(0, -0.022, 0.009), mat=m_rubber, bevel=0.002, parent=sh)
    for gx in (-0.85, 0.85):
        # Recessed lift cup surround + dark inner finger recess + top grip bar
        add_box(f"SH_GripFrame_{gx}", (0.145, 0.022, 0.052), loc=(gx, -0.034, 0.19), mat=m_dark_alum, bevel=0.003, parent=sh)
        add_box(f"SH_GripHole_{gx}", (0.115, 0.014, 0.030), loc=(gx, -0.040, 0.186), mat=m_rubber, bevel=0.0, parent=sh)
        add_box(f"SH_GripBar_{gx}", (0.125, 0.016, 0.010), loc=(gx, -0.046, 0.208), mat=m_chrome, bevel=0.002, parent=sh)
    add_box("SH_LockPlate", (0.105, 0.024, 0.072), loc=(0, -0.034, 0.34), mat=m_chrome, bevel=0.003, parent=sh)
    add_cyl("SH_KeyCyl", 0.014, 0.018, segs=12, loc=(0, -0.046, 0.34), rot=(math.pi/2, 0, 0), mat=m_brass, parent=sh)
    # Heavy steel padlock hasp + hanging brass security padlock on bottom right lock lug!
    add_box("SH_HaspBracket", (0.045, 0.032, 0.075), loc=(0.42, -0.046, 0.08), mat=m_rust, bevel=0.003, parent=sh)
    add_box("SH_PadlockBody", (0.036, 0.020, 0.046), loc=(0.42, -0.062, 0.055), mat=m_brass, bevel=0.004, parent=sh)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.013, minor_radius=0.0038, major_segments=14, minor_segments=6, location=(0.42, -0.062, 0.082), rotation=(math.pi/2, 0, 0))
    shackle = bpy.context.active_object
    shackle.name = "SH_PadlockShackle"
    set_smooth(shackle)
    shackle.data.materials.append(m_chrome)
    shackle.parent = sh

    # ============================================================
    # 2. RECESSED 3D ALUMINUM SLIDING WINDOW ASSEMBLY (1.68W x 1.38H x 0.22D)
    # Origin at center of opening on exterior wall face (y = 0); recess extends into +Y!
    # ============================================================
    wa = bpy.data.objects.new("WindowSlidingAlum", None)
    bpy.context.collection.objects.link(wa)
    W, H, D = 1.68, 1.38, 0.22
    # Deep recessed exterior wall reveal surround + sloped concrete drip sill (projects out -Y!)
    add_box("WA_Sill", (W + 0.16, D + 0.09, 0.068), loc=(0, D * 0.42 - 0.03, -H * 0.5 - 0.032), rot=(-0.06, 0, 0), mat=m_conc, bevel=0.006, parent=wa)
    add_box("WA_TopDrip", (W + 0.12, 0.08, 0.036), loc=(0, -0.025, H * 0.5 + 0.02), mat=m_alum, bevel=0.003, parent=wa)
    # Outer aluminum perimeter jambs & dual track header/sill inside recess
    add_box("WA_FrameTop", (W, 0.10, 0.055), loc=(0, 0.12, H * 0.5 - 0.025), mat=m_alum, bevel=0.002, parent=wa)
    add_box("WA_FrameBot", (W, 0.10, 0.055), loc=(0, 0.12, -H * 0.5 + 0.025), mat=m_alum, bevel=0.002, parent=wa)
    for sx in (-W * 0.5 + 0.026, W * 0.5 - 0.026):
        add_box(f"WA_FrameSide_{sx}", (0.052, 0.10, H), loc=(sx, 0.12, 0), mat=m_alum, bevel=0.002, parent=wa)
    # Dual sliding track rails on bottom sill
    add_box("WA_TrackFront", (W - 0.06, 0.012, 0.014), loc=(0, 0.095, -H * 0.5 + 0.055), mat=m_dark_alum, bevel=0.001, parent=wa)
    add_box("WA_TrackBack", (W - 0.06, 0.012, 0.014), loc=(0, 0.145, -H * 0.5 + 0.055), mat=m_dark_alum, bevel=0.001, parent=wa)

    # TWO STAGGERED OVERLAPPING SLIDING SASHES (Left in back track y=0.145, Right in front track y=0.100!)
    sash_w = W * 0.50
    sash_h = H - 0.09
    for side, sx, sy in (("L", -W * 0.24, 0.145), ("R", W * 0.24, 0.100)):
        # 4 beveled sash frame rails + black rubber weather gaskets
        add_box(f"WA_SashTop_{side}", (sash_w, 0.032, 0.044), loc=(sx, sy, sash_h * 0.5 - 0.02), mat=m_alum, bevel=0.002, parent=wa)
        add_box(f"WA_SashBot_{side}", (sash_w, 0.032, 0.052), loc=(sx, sy, -sash_h * 0.5 + 0.02), mat=m_alum, bevel=0.002, parent=wa)
        add_box(f"WA_SashL_{side}", (0.044, 0.032, sash_h), loc=(sx - sash_w * 0.5 + 0.02, sy, 0), mat=m_alum, bevel=0.002, parent=wa)
        add_box(f"WA_SashR_{side}", (0.044, 0.032, sash_h), loc=(sx + sash_w * 0.5 - 0.02, sy, 0), mat=m_alum, bevel=0.002, parent=wa)
        # Black rubber glass seal beading
        add_box(f"WA_Seal_{side}", (sash_w - 0.075, 0.020, sash_h - 0.085), loc=(sx, sy, 0), mat=m_rubber, bevel=0.0, parent=wa)
        # Glass pane (clean single plane inside sash!)
        add_box(f"WA_Glass_{side}", (sash_w - 0.092, 0.008, sash_h - 0.102), loc=(sx, sy, 0), mat=m_glass, bevel=0.0, parent=wa)
    # Center silver crescent lock latch & recessed pull handle
    add_box("WA_CrescentLock", (0.024, 0.022, 0.072), loc=(0.015, 0.118, 0.02), mat=m_chrome, bevel=0.003, parent=wa)
    add_box("WA_PullHandle", (0.018, 0.016, 0.14), loc=(W * 0.44, 0.082, -0.05), mat=m_dark_alum, bevel=0.002, parent=wa)

    # ============================================================
    # 3. SHOWA-ERA DARK WOODEN LATTICE WINDOW (1.42W x 1.24H x 0.20D)
    # ============================================================
    ww = bpy.data.objects.new("WindowWoodenShowa", None)
    bpy.context.collection.objects.link(ww)
    WW, WH = 1.42, 1.24
    add_box("WW_Sill", (WW + 0.12, 0.24, 0.065), loc=(0, 0.07, -WH * 0.5 - 0.03), mat=m_wood_d, bevel=0.005, parent=ww)
    add_box("WW_Top", (WW + 0.08, 0.20, 0.065), loc=(0, 0.09, WH * 0.5 + 0.02), mat=m_wood_d, bevel=0.004, parent=ww)
    for sx in (-WW * 0.5 + 0.03, WW * 0.5 - 0.03):
        add_box(f"WW_Jamb_{sx}", (0.06, 0.18, WH), loc=(sx, 0.09, 0), mat=m_wood_d, bevel=0.003, parent=ww)
    # Wooden lattice muntin bars (classic Showa Japanese shoji-style outer grid!)
    for mz in (-0.30, 0.0, 0.30):
        add_box(f"WW_HBar_{mz}", (WW - 0.08, 0.028, 0.024), loc=(0, 0.12, mz), mat=m_wood_w, bevel=0.002, parent=ww)
    for mx in (-0.34, 0.0, 0.34):
        add_box(f"WW_VBar_{mx}", (0.028, 0.032, WH - 0.06), loc=(mx, 0.12, 0), mat=m_wood_d, bevel=0.002, parent=ww)
    add_box("WW_Glass", (WW - 0.09, 0.008, WH - 0.08), loc=(0, 0.135, 0), mat=m_frost, bevel=0.0, parent=ww)

    # ============================================================
    # 4. SMALL FROSTED BATHROOM / CORRIDOR VENT WINDOW (0.60W x 0.68H)
    # ============================================================
    wv = bpy.data.objects.new("WindowSmallVent", None)
    bpy.context.collection.objects.link(wv)
    add_box("WV_Sill", (0.68, 0.20, 0.05), loc=(0, 0.06, -0.36), mat=m_conc, bevel=0.004, parent=wv)
    add_box("WV_FrameT", (0.60, 0.09, 0.045), loc=(0, 0.10, 0.32), mat=m_alum, bevel=0.002, parent=wv)
    add_box("WV_FrameB", (0.60, 0.09, 0.045), loc=(0, 0.10, -0.32), mat=m_alum, bevel=0.002, parent=wv)
    add_box("WV_FrameL", (0.045, 0.09, 0.68), loc=(-0.28, 0.10, 0), mat=m_alum, bevel=0.002, parent=wv)
    add_box("WV_FrameR", (0.045, 0.09, 0.68), loc=(0.28, 0.10, 0), mat=m_alum, bevel=0.002, parent=wv)
    add_box("WV_Glass", (0.52, 0.008, 0.60), loc=(0, 0.11, 0), mat=m_frost, bevel=0.0, parent=wv)
    # Exterior vertical safety bars
    for vx in (-0.16, 0.0, 0.16):
        add_cyl(f"WV_Bar_{vx}", 0.006, 0.62, segs=6, loc=(vx, 0.03, 0), mat=m_dark_alum, parent=wv)

    # ============================================================
    # 5. JAPANESE CANTILEVERED CONCRETE BALCONY + RAILING + LAUNDRY POLE (2.35W x 0.82D)
    # Projects toward -Y from wall at y = 0; floor surface at z = 0
    # ============================================================
    bal = bpy.data.objects.new("BalconyJapanese", None)
    bpy.context.collection.objects.link(bal)
    BW, BD = 2.35, 0.82
    # Beveled concrete deck slab + underside drip lip + corner scupper drain pipe!
    add_box("BAL_Slab", (BW, BD, 0.13), loc=(0, -BD * 0.5, -0.065), mat=m_conc, bevel=0.008, parent=bal)
    add_box("BAL_CurbFront", (BW, 0.08, 0.07), loc=(0, -BD + 0.04, 0.035), mat=m_conc, bevel=0.005, parent=bal)
    add_cyl("BAL_Scupper", 0.024, 0.16, segs=10, loc=(BW * 0.42, -BD - 0.03, -0.04), rot=(math.pi/2, 0, 0), mat=m_dark_alum, parent=bal)
    # Metal railing frame: top rail, mid rail, base plates + 15 slender iron pickets!
    rail_h = 1.04
    add_box("BAL_TopRail", (BW - 0.04, 0.042, 0.038), loc=(0, -BD + 0.045, rail_h), mat=m_rust, bevel=0.004, parent=bal)
    add_box("BAL_BotRail", (BW - 0.04, 0.032, 0.028), loc=(0, -BD + 0.045, 0.16), mat=m_rust, bevel=0.003, parent=bal)
    for sy in (-BW * 0.5 + 0.03, BW * 0.5 - 0.03):
        add_box(f"BAL_SideTop_{sy}", (0.04, BD - 0.04, 0.038), loc=(sy, -BD * 0.5, rail_h), mat=m_rust, bevel=0.004, parent=bal)
        add_box(f"BAL_SideBot_{sy}", (0.03, BD - 0.04, 0.028), loc=(sy, -BD * 0.5, 0.16), mat=m_rust, bevel=0.003, parent=bal)
        add_box(f"BAL_BasePlate_{sy}", (0.08, 0.08, 0.012), loc=(sy, -BD + 0.045, 0.072), mat=m_dark_alum, bevel=0.002, parent=bal)
        # Side return pickets
        for k in range(4):
            py = -0.14 - k * 0.18
            add_cyl(f"BAL_SideBar_{sy}_{k}", 0.0085, rail_h - 0.08, segs=6, loc=(sy, py, rail_h * 0.5 + 0.04), mat=m_rust, parent=bal)
    for i in range(15):
        px = -BW * 0.47 + (i / 14.0) * (BW * 0.94)
        rad = 0.013 if (i == 0 or i == 14 or i == 7) else 0.008
        add_cyl(f"BAL_Picket_{i}", rad, rail_h - 0.08, segs=6, loc=(px, -BD + 0.045, rail_h * 0.5 + 0.04), mat=m_rust, parent=bal)
    # Classic Japanese horizontal stainless steel laundry pole (monohoshizao) + folding wall arms!
    for sx in (-BW * 0.36, BW * 0.36):
        add_box(f"BAL_PoleArm_{sx}", (0.022, 0.34, 0.024), loc=(sx, -BD + 0.22, rail_h + 0.18), rot=(-0.22, 0, 0), mat=m_alum, bevel=0.002, parent=bal)
    add_cyl("BAL_LaundryPole", 0.013, BW + 0.24, segs=10, loc=(0, -BD + 0.34, rail_h + 0.24), rot=(0, math.pi/2, 0), mat=m_chrome, parent=bal)

    # ============================================================
    # 6. JAPANESE STEEL SERVICE / APARTMENT ENTRANCE DOOR (0.96W x 2.08H x 0.18D)
    # ============================================================
    sd = bpy.data.objects.new("ServiceDoorMetal", None)
    bpy.context.collection.objects.link(sd)
    add_box("SD_Threshold", (1.02, 0.22, 0.045), loc=(0, 0.06, 0.022), mat=m_conc, bevel=0.004, parent=sd)
    add_box("SD_FrameTop", (0.98, 0.14, 0.055), loc=(0, 0.08, 2.08), mat=m_dark_alum, bevel=0.003, parent=sd)
    add_box("SD_FrameL", (0.055, 0.14, 2.10), loc=(-0.47, 0.08, 1.05), mat=m_dark_alum, bevel=0.003, parent=sd)
    add_box("SD_FrameR", (0.055, 0.14, 2.10), loc=(0.47, 0.08, 1.05), mat=m_dark_alum, bevel=0.003, parent=sd)
    # Main recessed steel door leaf with upper frosted vision window + lever handle + deadbolt + intercom!
    add_box("SD_LeafBot", (0.88, 0.048, 1.24), loc=(0, 0.10, 0.66), mat=m_shutter_d, bevel=0.004, parent=sd)
    add_box("SD_LeafTop", (0.88, 0.048, 0.20), loc=(0, 0.10, 1.96), mat=m_shutter_d, bevel=0.004, parent=sd)
    add_box("SD_LeafSideL", (0.16, 0.048, 0.62), loc=(-0.36, 0.10, 1.58), mat=m_shutter_d, bevel=0.003, parent=sd)
    add_box("SD_LeafSideR", (0.16, 0.048, 0.62), loc=(0.36, 0.10, 1.58), mat=m_shutter_d, bevel=0.003, parent=sd)
    add_box("SD_VisionGlass", (0.56, 0.010, 0.58), loc=(0, 0.10, 1.58), mat=m_frost, bevel=0.0, parent=sd)
    # Brushed steel door lever + escutcheon + deadbolt
    add_box("SD_Escutcheon", (0.048, 0.014, 0.18), loc=(-0.35, 0.072, 1.02), mat=m_chrome, bevel=0.002, parent=sd)
    add_box("SD_Lever", (0.11, 0.024, 0.022), loc=(-0.31, 0.045, 0.99), mat=m_chrome, bevel=0.004, parent=sd)
    add_cyl("SD_Deadbolt", 0.016, 0.016, segs=12, loc=(-0.35, 0.068, 1.08), rot=(math.pi/2, 0, 0), mat=m_brass, parent=sd)
    # Glowing residential intercom/doorbell panel on right jamb
    add_box("SD_Intercom", (0.095, 0.032, 0.145), loc=(0.56, -0.01, 1.32), mat=m_dark_alum, bevel=0.004, parent=sd)
    add_box("SD_IntercomGlow", (0.042, 0.008, 0.024), loc=(0.56, -0.028, 1.35), mat=m_intercom, bevel=0.001, parent=sd)

    # ============================================================
    # 7. COMMERCIAL KITCHEN EXHAUST DUCT WITH FLANGES & LOUVERED HOOD (3.8m tall)
    # ============================================================
    ex = bpy.data.objects.new("ExhaustDuctHood", None)
    bpy.context.collection.objects.link(ex)
    add_box("EX_WallCollar", (0.44, 0.34, 0.44), loc=(0, -0.14, 0.22), mat=m_galv, bevel=0.005, parent=ex)
    # Flanged vertical sheet-metal duct segments
    for seg in range(4):
        z0 = 0.72 + seg * 0.82
        add_box(f"EX_Seg_{seg}", (0.36, 0.30, 0.80), loc=(0, -0.22, z0), mat=m_galv, bevel=0.004, parent=ex)
        add_box(f"EX_Flange_{seg}", (0.41, 0.35, 0.032), loc=(0, -0.22, z0 + 0.40), mat=m_dark_alum, bevel=0.002, parent=ex)
        # Wall stand-off brackets
        add_box(f"EX_Bracket_{seg}", (0.46, 0.14, 0.04), loc=(0, -0.05, z0), mat=m_rust, bevel=0.002, parent=ex)
    # Top sloped exhaust rain-hood cap
    add_box("EX_TopHood", (0.42, 0.42, 0.28), loc=(0, -0.26, 3.74), rot=(0.24, 0, 0), mat=m_galv, bevel=0.006, parent=ex)

    # ============================================================
    # 8. BUILDING UTILITY DETAILS (Electric Meter, Gas Meter, Mailboxes, Wall Vent, CCTV)
    # ============================================================
    # 8A. Tokyo Electric Meter Box with Glass Dome
    em = bpy.data.objects.new("ElectricMeter", None)
    bpy.context.collection.objects.link(em)
    add_box("EM_Backplate", (0.22, 0.03, 0.32), loc=(0, -0.015, 0), mat=m_conc, bevel=0.004, parent=em)
    add_box("EM_Case", (0.16, 0.09, 0.21), loc=(0, -0.06, 0.01), mat=m_alum, bevel=0.006, parent=em)
    add_cyl("EM_GlassDome", 0.064, 0.075, segs=18, loc=(0, -0.105, 0.03), rot=(math.pi/2, 0, 0), mat=m_glass, bevel=0.005, parent=em)
    add_cyl("EM_ConduitTop", 0.012, 0.45, segs=8, loc=(0, -0.04, 0.32), mat=m_dark_alum, parent=em)
    add_cyl("EM_ConduitBot", 0.012, 0.40, segs=8, loc=(0, -0.04, -0.28), mat=m_dark_alum, parent=em)

    # 8B. Japanese Residential Gas Meter
    gm = bpy.data.objects.new("GasMeter", None)
    bpy.context.collection.objects.link(gm)
    add_box("GM_Body", (0.21, 0.15, 0.26), loc=(0, -0.08, 0), mat=m_galv, bevel=0.010, parent=gm)
    add_box("GM_Dial", (0.10, 0.02, 0.055), loc=(0, -0.16, 0.04), mat=m_dark_alum, bevel=0.002, parent=gm)
    for sx in (-0.06, 0.06):
        add_cyl(f"GM_Pipe_{sx}", 0.014, 0.36, segs=8, loc=(sx, -0.08, 0.26), mat=m_rust, parent=gm)

    # 8C. Apartment Brushed-Steel Mailbox Bank (4 slots)
    mb = bpy.data.objects.new("MailboxBank", None)
    bpy.context.collection.objects.link(mb)
    add_box("MB_Cabinet", (0.72, 0.16, 0.44), loc=(0, -0.08, 0), mat=m_galv, bevel=0.006, parent=mb)
    for r in range(2):
        for c in range(2):
            mx = -0.17 + c * 0.34
            mz = 0.10 - r * 0.20
            add_box(f"MB_Door_{r}_{c}", (0.30, 0.016, 0.17), loc=(mx, -0.165, mz), mat=m_chrome, bevel=0.002, parent=mb)
            add_box(f"MB_Slot_{r}_{c}", (0.22, 0.018, 0.028), loc=(mx, -0.172, mz + 0.045), mat=m_dark_alum, bevel=0.001, parent=mb)

    # 8D. Wall Kitchen Exhaust Louver Hood
    wf = bpy.data.objects.new("WallExhaustFan", None)
    bpy.context.collection.objects.link(wf)
    add_box("WF_Housing", (0.36, 0.18, 0.36), loc=(0, -0.09, 0), mat=m_galv, bevel=0.008, parent=wf)
    for i in range(4):
        add_box(f"WF_Louver_{i}", (0.30, 0.06, 0.014), loc=(0, -0.18, -0.11 + i * 0.072), rot=(0.45, 0, 0), mat=m_alum, bevel=0.001, parent=wf)

    # 8E. Neighborhood CCTV Security Camera
    cam = bpy.data.objects.new("SecurityCamera", None)
    bpy.context.collection.objects.link(cam)
    add_box("CAM_Mount", (0.07, 0.02, 0.09), loc=(0, -0.01, 0), mat=m_dark_alum, bevel=0.003, parent=cam)
    add_cyl("CAM_Arm", 0.010, 0.16, segs=8, loc=(0, -0.09, 0), rot=(math.pi/2, 0, 0), mat=m_dark_alum, parent=cam)
    add_box("CAM_Body", (0.075, 0.17, 0.068), loc=(0, -0.18, -0.02), rot=(-0.22, 0, 0), mat=m_tank_frp, bevel=0.008, parent=cam)
    add_cyl("CAM_Lens", 0.022, 0.02, segs=12, loc=(0, -0.265, -0.04), rot=(math.pi/2 - 0.22, 0, 0), mat=m_rubber, parent=cam)

    # ============================================================
    # 9. EXTERIOR GALVANIZED STEEL APARTMENT STAIRCASE FLIGHT (0.92W x 3.05H x 3.1m run)
    # Runs along +X, rises along +Z
    # ============================================================
    st = bpy.data.objects.new("ExteriorStairFlight", None)
    bpy.context.collection.objects.link(st)
    steps = 13
    run = 3.05
    rise = 3.05
    ang = math.atan2(rise, run)
    diag = math.hypot(run, rise)
    for sy in (-0.44, 0.44):
        add_box(f"ST_Stringer_{sy}", (diag, 0.055, 0.20), loc=(run * 0.5, sy, rise * 0.5), rot=(0, -ang, 0), mat=m_rust, bevel=0.004, parent=st)
        # Handrail bar parallel to stringer
        add_box(f"ST_Handrail_{sy}", (diag, 0.036, 0.036), loc=(run * 0.5, sy, rise * 0.5 + 0.96), rot=(0, -ang, 0), mat=m_dark_alum, bevel=0.004, parent=st)
        add_box(f"ST_Midrail_{sy}", (diag, 0.022, 0.022), loc=(run * 0.5, sy, rise * 0.5 + 0.48), rot=(0, -ang, 0), mat=m_rust, bevel=0.002, parent=st)
        for p in range(5):
            f = p / 4.0
            add_cyl(f"ST_Post_{sy}_{p}", 0.014, 0.98, segs=6, loc=(f * run, sy, f * rise + 0.49), mat=m_rust, parent=st)
    for i in range(steps):
        f = (i + 0.5) / steps
        add_box(f"ST_Tread_{i}", (0.24, 0.86, 0.036), loc=(f * run, 0, f * rise), mat=m_galv, bevel=0.003, parent=st)
    # Upper steel landing deck (1.05m x 1.0m)
    add_box("ST_Landing", (1.05, 0.96, 0.08), loc=(run + 0.52, 0, rise), mat=m_galv, bevel=0.004, parent=st)
    add_box("ST_LandRail", (1.05, 0.036, 0.036), loc=(run + 0.52, -0.45, rise + 0.96), mat=m_dark_alum, bevel=0.003, parent=st)

    # ============================================================
    # 10. ROOFTOP EQUIPMENT (Japanese FRP Water Tank + Yagi TV Antenna)
    # ============================================================
    wt = bpy.data.objects.new("RoofWaterTank", None)
    bpy.context.collection.objects.link(wt)
    for sx in (-0.65, 0.65):
        for sy in (-0.65, 0.65):
            add_box(f"WT_Leg_{sx}_{sy}", (0.10, 0.10, 0.52), loc=(sx, sy, 0.26), mat=m_rust, bevel=0.003, parent=wt)
    add_box("WT_Tank", (1.65, 1.65, 1.55), loc=(0, 0, 1.28), mat=m_tank_frp, bevel=0.025, parent=wt)
    # Panel seam ribs (iconic Japanese square-panel FRP tank!)
    for off in (-0.42, 0.42):
        add_box(f"WT_RibX_{off}", (1.68, 0.03, 1.56), loc=(0, off, 1.28), mat=m_alum, bevel=0.002, parent=wt)
        add_box(f"WT_RibY_{off}", (0.03, 1.68, 1.56), loc=(off, 0, 1.28), mat=m_alum, bevel=0.002, parent=wt)
    add_cyl("WT_Hatch", 0.24, 0.08, segs=16, loc=(0.3, 0.2, 2.08), mat=m_dark_alum, bevel=0.005, parent=wt)

    ya = bpy.data.objects.new("YagiAntenna", None)
    bpy.context.collection.objects.link(ya)
    add_cyl("YA_Mast", 0.022, 2.6, segs=8, loc=(0, 0, 1.3), mat=m_galv, parent=ya)
    add_cyl("YA_Boom", 0.012, 1.45, segs=6, loc=(0, 0, 2.38), rot=(0, math.pi/2, 0), mat=m_alum, parent=ya)
    for i, (ex, elen) in enumerate(((-0.62, 1.15), (-0.34, 0.98), (-0.06, 0.82), (0.22, 0.72), (0.48, 0.62), (0.68, 0.54))):
        add_cyl(f"YA_Dipole_{i}", 0.006, elen, segs=6, loc=(ex, 0, 2.38), rot=(math.pi/2, 0, 0), mat=m_chrome, parent=ya)

    # ============================================================
    # 11. 3D FOLDED FABRIC NOREN CURTAINS WITH BAMBOO ROD & HANGING LOOPS (2.68W x 0.64H)
    # ============================================================
    nor = bpy.data.objects.new("NorenCloth3D", None)
    bpy.context.collection.objects.link(nor)
    # Bamboo support rod + wooden wall end-brackets
    add_cyl("NOR_Rod", 0.015, 2.86, segs=12, loc=(0, 0, 0.32), rot=(0, math.pi/2, 0), mat=m_wood_w, parent=nor)
    for sx in (-1.40, 1.40):
        add_box(f"NOR_Bracket_{sx}", (0.04, 0.14, 0.06), loc=(sx, 0.06, 0.32), mat=m_wood_d, bevel=0.003, parent=nor)
    # 4 separate 3D folded fabric split panels with real thickness & top rod loops!
    panel_w = 0.635
    gap = 0.032
    for p_idx in range(4):
        cx = -1.00 + p_idx * (panel_w + gap)
        # Top stitched rod-sleeve loop
        add_cyl(f"NOR_Loop_{p_idx}", 0.022, panel_w * 0.88, segs=12, loc=(cx, 0, 0.32), rot=(0, math.pi/2, 0), mat=m_noren, parent=nor)
        # Subdivided curved 3D fabric sheet with gentle natural drapery ripple & UV mapped to its 1/4 slice!
        bm = bmesh.new()
        nx_s, nz_s = 8, 10
        verts = []
        for iz in range(nz_s + 1):
            vt = iz / nz_s  # 0 bottom, 1 top
            z = -0.32 + vt * 0.63
            row = []
            for ix in range(nx_s + 1):
                ut = ix / nx_s
                x = cx - panel_w * 0.5 + ut * panel_w
                # Gentle natural vertical fabric drape folds (stronger toward bottom free hem!)
                fold = math.sin(ut * math.pi * 2.0 + p_idx * 1.1) * 0.014 * (1.0 - vt)
                sag = -0.018 * (1.0 - vt) * (1.0 - vt)
                row.append(bm.verts.new((x, fold + sag, z)))
            verts.append(row)
        uv_l = bm.loops.layers.uv.new("UVMap")
        u_base = p_idx * 0.25
        for iz in range(nz_s):
            for ix in range(nx_s):
                f = bm.faces.new((verts[iz][ix], verts[iz][ix+1], verts[iz+1][ix+1], verts[iz+1][ix]))
                u0 = u_base + (ix / nx_s) * 0.245
                u1 = u_base + ((ix + 1) / nx_s) * 0.245
                v0 = iz / nz_s
                v1 = (iz + 1) / nz_s
                f.loops[0][uv_l].uv = (u0, v0)
                f.loops[1][uv_l].uv = (u1, v0)
                f.loops[2][uv_l].uv = (u1, v1)
                f.loops[3][uv_l].uv = (u0, v1)
        pmesh = bpy.data.meshes.new(f"NorenPanelMesh_{p_idx}")
        bm.to_mesh(pmesh)
        bm.free()
        pobj = bpy.data.objects.new(f"NOR_Panel_{p_idx}", pmesh)
        bpy.context.collection.objects.link(pobj)
        set_smooth(pobj)
        pobj.data.materials.append(m_noren)
        pobj.parent = nor

    # ============================================================
    # 12. TRADITIONAL SLOPED JAPANESE KAWARA TILED HISASHI EAVE ROOF (3.6W x 0.82D)
    # ============================================================
    hi = bpy.data.objects.new("TiledHisashiEave", None)
    bpy.context.collection.objects.link(hi)
    # Wooden soffit underside + exposed traditional rafter tails
    add_box("HI_Deck", (3.64, 0.86, 0.05), loc=(0, -0.40, 0.16), rot=(0.32, 0, 0), mat=m_wood_d, bevel=0.004, parent=hi)
    for i in range(9):
        rx = -1.64 + i * 0.41
        add_box(f"HI_Rafter_{i}", (0.048, 0.88, 0.065), loc=(rx, -0.40, 0.10), rot=(0.32, 0, 0), mat=m_wood_d, bevel=0.003, parent=hi)
    # 18 curved dark kawara ceramic roof tile ribs + front circular tile end caps (nokimarugawara!)
    for i in range(18):
        tx = -1.70 + i * 0.20
        add_cyl(f"HI_TileRib_{i}", 0.044, 0.88, segs=10, loc=(tx, -0.41, 0.205), rot=(math.pi/2 + 0.32, 0, 0), mat=m_tile_roof, parent=hi)
    # Front rain gutter trough under eave edge
    add_box("HI_Gutter", (3.68, 0.075, 0.065), loc=(0, -0.84, 0.02), mat=m_dark_alum, bevel=0.004, parent=hi)

    # ============================================================
    # 13. ULTRA-REALISTIC JAPANESE WELDED STEEL ALLEY SECURITY GATE (1.84W x 1.78H)
    # Double-leaf iron/steel gate with square gate posts, barrel hinges, vertical pickets,
    # lower embossed galvanized kick-plate, sliding latch bolt, padlock & draped security chain!
    # ============================================================
    gate = bpy.data.objects.new("MetalAlleyGate3D", None)
    bpy.context.collection.objects.link(gate)

    # Heavy left & right bolted square steel gate posts + rain pyramid caps + concrete anchor flanges
    for px in (-0.90, 0.90):
        add_box(f"MG_Post_{px}", (0.068, 0.068, 1.84), loc=(px, 0, 0.92), mat=m_shutter_d, bevel=0.004, parent=gate)
        add_box(f"MG_PostCap_{px}", (0.084, 0.084, 0.024), loc=(px, 0, 1.85), mat=m_dark_alum, bevel=0.004, parent=gate)
        add_box(f"MG_BasePlate_{px}", (0.14, 0.14, 0.016), loc=(px, 0, 0.008), mat=m_rust, bevel=0.002, parent=gate)
        # 2 heavy forged steel barrel hinge knuckles welded to each post!
        for hz in (0.34, 1.44):
            add_cyl(f"MG_Hinge_{px}_{hz}", 0.015, 0.088, segs=10, loc=(px + (-0.044 if px > 0 else 0.044), -0.018, hz), mat=m_rust, parent=gate)

    # Double-leaf welded iron gate leaves (Left closed flush, Right leaf subtly angled 3.5 deg for lived-in authenticity!)
    for side_idx, (leaf_name, pivot_x, yaw) in enumerate([("Left", -0.85, 0.0), ("Right", 0.85, -0.06)]):
        leaf = bpy.data.objects.new(f"MG_Leaf_{leaf_name}", None)
        bpy.context.collection.objects.link(leaf)
        leaf.location = (pivot_x, 0.0, 0.0)
        leaf.rotation_euler = (0.0, 0.0, yaw)
        leaf.parent = gate

        dir_s = 1.0 if side_idx == 0 else -1.0
        lw = 0.83
        cx = dir_s * (lw * 0.5)

        # Perimeter welded rectangular steel tube frame (top, bottom, mid rails & outer/inner stiles)
        add_box(f"MG_TopRail_{leaf_name}", (lw, 0.040, 0.044), loc=(cx, 0, 1.70), mat=m_shutter, bevel=0.003, parent=leaf)
        add_box(f"MG_MidRail_{leaf_name}", (lw, 0.036, 0.038), loc=(cx, 0, 0.62), mat=m_shutter, bevel=0.003, parent=leaf)
        add_box(f"MG_BotRail_{leaf_name}", (lw, 0.040, 0.044), loc=(cx, 0, 0.10), mat=m_rust, bevel=0.003, parent=leaf)
        add_box(f"MG_OuterStile_{leaf_name}", (0.042, 0.040, 1.64), loc=(dir_s * 0.021, 0, 0.90), mat=m_shutter, bevel=0.003, parent=leaf)
        add_box(f"MG_InnerStile_{leaf_name}", (0.042, 0.040, 1.64), loc=(dir_s * (lw - 0.021), 0, 0.90), mat=m_shutter, bevel=0.003, parent=leaf)

        # Lower ribbed galvanized steel kick-plate panel (h = 0.12..0.60m, prevents stray cats/debris!)
        add_box(f"MG_KickPlate_{leaf_name}", (lw - 0.06, 0.012, 0.48), loc=(cx, 0, 0.36), mat=m_shutter, bevel=0.002, parent=leaf)
        for rz in (0.24, 0.36, 0.48):
            add_box(f"MG_KickRib_{leaf_name}_{rz}", (lw - 0.08, 0.020, 0.016), loc=(cx, -0.006, rz), mat=m_shutter_d, bevel=0.002, parent=leaf)

        # 6 welded vertical iron pickets + decorative spear-cap top finials per leaf
        for p_i in range(6):
            px_l = dir_s * (0.125 + p_i * 0.116)
            add_box(f"MG_Picket_{leaf_name}_{p_i}", (0.016, 0.016, 1.06), loc=(px_l, 0, 1.16), mat=m_dark_alum, bevel=0.002, parent=leaf)
            add_box(f"MG_Finial_{leaf_name}_{p_i}", (0.024, 0.024, 0.036), loc=(px_l, 0, 1.735), mat=m_rust, bevel=0.004, parent=leaf)

        # Horizontal secondary upper tie-bar
        add_box(f"MG_UpperTie_{leaf_name}", (lw - 0.05, 0.018, 0.022), loc=(cx, 0, 1.48), mat=m_dark_alum, bevel=0.002, parent=leaf)

    # Center welded steel slide-bolt latch + brass padlock + draped heavy iron chain links!
    add_box("MG_LatchPlate", (0.16, 0.016, 0.068), loc=(0.0, -0.028, 0.94), mat=m_rust, bevel=0.002, parent=gate)
    add_cyl("MG_SlideBolt", 0.009, 0.17, segs=10, loc=(-0.01, -0.042, 0.94), rot=(0, math.pi/2, 0), mat=m_chrome, parent=gate)
    add_box("MG_Padlock", (0.038, 0.022, 0.050), loc=(0.02, -0.056, 0.88), mat=m_brass, bevel=0.004, parent=gate)
    # 7 interlocking draped security chain torus links looped around center stiles!
    for l_i in range(7):
        t_c = l_i / 6.0
        lx = -0.10 + t_c * 0.20
        lz = 0.85 - math.sin(t_c * math.pi) * 0.11
        ly = -0.048 - math.sin(t_c * math.pi) * 0.014
        rot_l = (math.pi/2, 0, 0) if (l_i % 2 == 0) else (0, 0, 0)
        bpy.ops.mesh.primitive_torus_add(major_radius=0.018, minor_radius=0.0045, major_segments=12, minor_segments=6, location=(lx, ly, lz), rotation=rot_l)
        lnk = bpy.context.active_object
        lnk.name = f"MG_ChainLink_{l_i}"
        set_smooth(lnk)
        lnk.data.materials.append(m_rust)
        lnk.parent = gate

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
