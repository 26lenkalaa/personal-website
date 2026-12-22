"""Boot room wall unit: replaces the walnut bookshelf at the same spot (same 1.80 x 2.30 x 0.42 footprint).

Lower: solid walnut cubby unit (plinth, 4 x 2 open boot cubbies, thin back panel, 30 mm worktop with a 2 cm
front overhang), a brushed-steel rail under the worktop with 8 double hooks, blank enamel number plates above
each cubby. Upper: framed cork noticeboard flush on the wall between two walnut side posts and a crown board,
with a slim steel picture light angled down at the board.

Blender Z-up, metres. three.js (x, y, z) = Blender (x, z, -y); origin at the floor, centred; front = three +Z.
Materials (names fixed for the site): Walnut, Cork, Steel, Enamel, LED, BackPanel.
UVs: "UVMap", box-projected per face, 1 UV unit = 1 m (CorkFace: u 0..1.54 along x, v 0..0.97 up).

Env: OUTD output folder (default blender/out/agent-furniture); PREVIEW=0 skips the render.
"""
import sys, os, math
sys.path.append(os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")))
from common import *
from mathutils import Vector, Matrix

reset()
OUTD = os.environ.get("OUTD") or os.path.join(OUT, "agent-furniture")
os.makedirs(OUTD, exist_ok=True)
GLB = os.path.join(OUTD, "bootroom.glb")

# ---------------------------------------------------------------- materials
M = {
    "Walnut": material("Walnut", srgb("#6b4a33"), 0.0, 0.5),
    "Cork": material("Cork", srgb("#a5784f"), 0.0, 0.95),
    "Steel": material("Steel", srgb("#b8bec8"), 1.0, 0.35),
    "Enamel": material("Enamel", srgb("#e9e6df"), 0.0, 0.4),
    "LED": material("LED", srgb("#fff4e0"), 0.0, 0.5),
    "BackPanel": material("BackPanel", srgb("#3b2a1e"), 0.0, 0.8),
}
_b = M["LED"].node_tree.nodes["Principled BSDF"]
_b.inputs["Emission Color"].default_value = (*srgb("#fff4e0"), 1.0)
_b.inputs["Emission Strength"].default_value = 4.0

# ---------------------------------------------------------------- dimensions (three.js coords: x, y up, z front)
XC = 0.88                 # carcass outer half-width (worktop overhangs 2 cm to 0.90)
SIDE_T = 0.03             # outer side thickness
XI = XC - SIDE_T          # 0.85 inner face
DIV_T = 0.025             # dividers and shelves
CUB_W = (2 * XI - 3 * DIV_T) / 4       # 0.40625
ZB, ZF = -0.21, 0.19      # carcass back / front
PLINTH = 0.08
SH_BOT = (0.08, 0.105)    # bottom shelf = row 1 floor
SH_MID = (0.52, 0.545)    # middle shelf = row 2 floor
TOPB = (0.955, 1.00)      # top board / apron under the worktop
WT = (1.00, 1.03)         # worktop
WT_Z1 = ZF + 0.02         # worktop front 0.21
BP_Z = (-0.206, -0.200)   # thin back panel (between sides, in front of the carcass back)
RAIL_Y, RAIL_Z, RAIL_R = 0.966, ZF + 0.022, 0.007
# noticeboard
BX, BY0, BY1 = 0.81, 1.13, 2.18
FR = 0.04
FZ0, FZ1 = -0.21, -0.175  # frame back on the wall, frame front
CORK_Z = -0.19            # cork face (15 mm recessed in the frame)
POST_X = (0.835, 0.88)
POST_Z = (-0.21, -0.15)
CROWN = (2.27, 2.30)
CROWN_Z = (-0.21, -0.07)

cub_x0 = [-XI + i * (CUB_W + DIV_T) for i in range(4)]
CUB_CX = [x + CUB_W / 2 for x in cub_x0]
PEG_X = [(i - 3.5) * 0.215 for i in range(8)]

parts = {k: [] for k in M}      # material -> list of objects (joined later)


def to_b(x, y, z):
    """three.js -> Blender."""
    return Vector((x, -z, y))


def new_obj(bm, name, mat_key, bev=0.0, seg=3, limit=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if bev > 0:
        m = ob.modifiers.new("Bevel", "BEVEL")
        m.width = bev
        m.segments = seg
        m.limit_method = "ANGLE" if limit else "NONE"
        if limit:
            m.angle_limit = math.radians(limit)
        m.profile = 0.5
    parts[mat_key].append(ob)
    return ob


def box(x0, x1, y0, y1, z0, z1, mat="Walnut", bev=0.003, seg=3, name="part"):
    """Axis-aligned box given in three.js coords."""
    bm = bmesh.new()
    c = [to_b(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    v = [bm.verts.new(p) for p in c]
    for f in [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]:
        bm.faces.new([v[i] for i in f])
    return new_obj(bm, name, mat, bev, seg)


def prism(pts_xy, z0, z1, mat="Walnut", bev=0.003, seg=3, name="prism"):
    """Planar polygon in three (x, y), extruded along three z."""
    bm = bmesh.new()
    a = [bm.verts.new(to_b(x, y, z0)) for x, y in pts_xy]
    b = [bm.verts.new(to_b(x, y, z1)) for x, y in pts_xy]
    n = len(pts_xy)
    bm.faces.new(a)
    bm.faces.new(list(reversed(b)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([a[i], a[j], b[j], b[i]])
    return new_obj(bm, name, mat, bev, seg)


def rbox_matrix(size, mtx, mat, bev=0.002, seg=3, name="rbox"):
    """Box of size (sx, sy, sz) in Blender local axes, placed by matrix mtx (Blender coords)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=mtx @ Matrix.Diagonal((*size, 1.0)))
    return new_obj(bm, name, mat, bev, seg)


def cyl(bm, p0, p1, r, seg=16, caps=True):
    """Cylinder between two Blender points into bm."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    q = d.normalized().to_track_quat("Z", "Y")
    mtx = Matrix.Translation((p0 + p1) / 2) @ q.to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=caps, segments=seg, radius1=r, radius2=r, depth=d.length, matrix=mtx)


def ball(bm, p, r, u=12, v=8):
    bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r, matrix=Matrix.Translation(Vector(p)))


# ================================================================ LOWER: cubby unit
# plinth, set back 2 cm at the front and sides, flush at the back
box(-XC + 0.02, XC - 0.02, 0.0, PLINTH, ZB, ZF - 0.02, bev=0.002, name="Plinth")
# outer sides: floor-standing on the plinth line to under the worktop
for s in (-1, 1):
    x0, x1 = sorted((s * XC, s * XI))
    box(x0, x1, PLINTH, TOPB[1], ZB, ZF, bev=0.004, name="Side")
# bottom shelf, top board
box(-XI, XI, *SH_BOT, ZB, ZF, bev=0.003, name="ShelfBottom")
box(-XI, XI, *TOPB, ZB, ZF, bev=0.004, name="TopBoard")
# dividers run continuously from the bottom shelf to the top board; the middle shelf is four pieces between them
for i in range(1, 4):
    x0 = cub_x0[i] - DIV_T
    box(x0, x0 + DIV_T, SH_BOT[1], TOPB[0], BP_Z[1], ZF, bev=0.004, name="Divider")
for i in range(4):
    box(cub_x0[i], cub_x0[i] + CUB_W, *SH_MID, BP_Z[1], ZF, bev=0.004, name="ShelfMid")
# worktop: 30 mm, 2 cm overhang at the front and both sides, rounded front edge
box(-0.90, 0.90, *WT, ZB, WT_Z1, bev=0.006, seg=4, name="Worktop")
# thin back panel behind the cubbies
box(-XI, XI, SH_BOT[1], TOPB[0], BP_Z[0], BP_Z[1], mat="BackPanel", bev=0.0, name="BackPanel")
# carcass back strip behind the back panel (closes the box against the wall)
box(-XI, XI, SH_BOT[1], TOPB[0], ZB, BP_Z[0], bev=0.0, name="BackRail")

# enamel number plates: 70 x 16 x 2.5 mm, rounded corners; lower row on the middle shelf front, upper row on
# the top board front above the rail
PLATE_W, PLATE_H, PLATE_T = 0.07, 0.016, 0.0025
PLATE_Y = [(SH_MID[0] + SH_MID[1]) / 2, 0.988]


def plate_outline(cx, cy, w, h, r=0.003, n=4):
    pts = []
    for (ox, oy, a0) in [(cx + w / 2 - r, cy - h / 2 + r, -90), (cx + w / 2 - r, cy + h / 2 - r, 0),
                         (cx - w / 2 + r, cy + h / 2 - r, 90), (cx - w / 2 + r, cy - h / 2 + r, 180)]:
        pts += [(ox + r * math.cos(math.radians(a0 + 90 * k / n)), oy + r * math.sin(math.radians(a0 + 90 * k / n)))
                for k in range(n + 1)]
    return pts


for py in PLATE_Y:
    for cx in CUB_CX:
        prism(plate_outline(cx, py, PLATE_W, PLATE_H), ZF, ZF + PLATE_T, mat="Enamel", bev=0.0006, seg=2, name="Plate")

# steel rail with three stand-off brackets, end caps, and 8 double hooks
bm = bmesh.new()
cyl(bm, to_b(-0.84, RAIL_Y, RAIL_Z), to_b(0.84, RAIL_Y, RAIL_Z), RAIL_R, seg=20)
for x in (-0.84, 0.84):
    ball(bm, to_b(x, RAIL_Y, RAIL_Z), RAIL_R * 1.05, 14, 8)
for x in (-0.80, 0.0, 0.80):
    cyl(bm, to_b(x, RAIL_Y, ZF), to_b(x, RAIL_Y, RAIL_Z), 0.005, seg=12)
    cyl(bm, to_b(x, RAIL_Y, ZF), to_b(x, RAIL_Y, ZF + 0.003), 0.011, seg=16)   # wall rose on the apron
new_obj(bm, "Rail", "Steel")

PEG_TIPS = []
bm = bmesh.new()
L_LONG, A_LONG, L_SHORT, A_SHORT = 0.08, 8.0, 0.045, 40.0
for x in PEG_X:
    base = Vector((x, RAIL_Y, RAIL_Z))
    cyl(bm, to_b(x, RAIL_Y, RAIL_Z - 0.0095), to_b(x, RAIL_Y, RAIL_Z + 0.0095), 0.0095, seg=16)  # collar clamp
    for L, A, keep in ((L_LONG, A_LONG, True), (L_SHORT, A_SHORT, False)):
        d = Vector((0, math.sin(math.radians(A)), math.cos(math.radians(A))))
        tip = base + d * L
        cyl(bm, to_b(*base), to_b(*tip), 0.0035, seg=12, caps=False)
        ball(bm, to_b(*tip), 0.0055 if keep else 0.0045)
        if keep:
            PEG_TIPS.append(tip + d * 0.0055)
new_obj(bm, "Pegs", "Steel")

# ================================================================ UPPER: noticeboard
# mitred frame (four trapezoid bars)
o = [(-BX, BY0), (BX, BY0), (BX, BY1), (-BX, BY1)]
i_ = [(-BX + FR, BY0 + FR), (BX - FR, BY0 + FR), (BX - FR, BY1 - FR), (-BX + FR, BY1 - FR)]
for k in range(4):
    j = (k + 1) % 4
    prism([o[k], o[j], i_[j], i_[k]], FZ0, FZ1, bev=0.003, seg=3, name="FrameBar")

# cork face: fills the frame opening, front face at CORK_Z
CX0, CX1, CY0, CY1 = -BX + FR, BX - FR, BY0 + FR, BY1 - FR
bm = bmesh.new()
uv = bm.loops.layers.uv.new("UVMap")
c = [to_b(x, y, z) for z in (FZ0, CORK_Z) for y in (CY0, CY1) for x in (CX0, CX1)]
v = [bm.verts.new(p) for p in c]
for f in [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]:
    bm.faces.new([v[i] for i in f])
new_obj(bm, "CorkFace", "Cork")

# side posts, crown board
for s in (-1, 1):
    x0, x1 = sorted((s * POST_X[0], s * POST_X[1]))
    box(x0, x1, WT[1], CROWN[0], *POST_Z, bev=0.004, name="Post")
box(-0.90, 0.90, *CROWN, *CROWN_Z, bev=0.005, seg=4, name="Crown")
# small corner blocks at the foot of each post (tie the posts into the worktop)
for s in (-1, 1):
    x0, x1 = sorted((s * (POST_X[0] - 0.012), s * (POST_X[1])))
    box(x0, x1, WT[1], WT[1] + 0.05, POST_Z[0], POST_Z[1] + 0.012, bev=0.004, name="PostFoot")

# picture light: steel housing under the crown front, tilted 35 deg so the LED face looks down at the board
LB_LEN, LB_D, LB_H, TILT = 1.46, 0.045, 0.018, 35.0
LB_C = to_b(0.0, 2.228, -0.105)
R = Matrix.Rotation(math.radians(TILT), 4, "X")
rbox_matrix((LB_LEN, LB_D, LB_H), Matrix.Translation(LB_C) @ R, "Steel", bev=0.004, seg=3, name="LightBar")
off = (R @ Vector((0, 0, -LB_H / 2 - 0.0008))).to_3d()
rbox_matrix((LB_LEN - 0.03, LB_D - 0.014, 0.003), Matrix.Translation(LB_C + off) @ R, "LED", bev=0.0008, seg=2, name="LEDDiffuser")
# end caps + two arms up to the crown
bm = bmesh.new()
for x in (-0.55, 0.55):
    p0 = LB_C + Vector((x, 0, 0))
    cyl(bm, p0, Vector((x, p0.y, CROWN[0] + 0.002)), 0.005, seg=12)
    cyl(bm, Vector((x, p0.y, CROWN[0] - 0.003)), Vector((x, p0.y, CROWN[0] + 0.001)), 0.012, seg=16)
for x in (-LB_LEN / 2 - 0.004, LB_LEN / 2):
    m = Matrix.Translation(LB_C + Vector((x + 0.002, 0, 0))) @ R
    bmesh.ops.create_cube(bm, size=1.0, matrix=m @ Matrix.Diagonal((0.004, LB_D + 0.004, LB_H + 0.004, 1.0)))
new_obj(bm, "LightArms", "Steel")

# ================================================================ join per material, normals, UVs
GROUP_NAMES = {"Walnut": None, "BackPanel": "BackPanel", "Steel": None, "Enamel": "NumberPlates",
               "LED": "LEDDiffuser", "Cork": "CorkFace"}


def box_uvs(me, cork=False):
    import bmesh as _bm
    bm = _bm.new()
    bm.from_mesh(me)
    lay = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda k: abs(n[k]))
        for l in f.loops:
            p = l.vert.co          # Blender coords: x, y(-three z), z(three y)
            tx, ty, tz = p.x, p.z, -p.y
            if cork:
                l[lay].uv = (tx - CX0, ty - CY0)
            elif ax == 0:           # facing +-x: u along depth, v up
                l[lay].uv = (tz, ty)
            elif ax == 2:           # facing +-three y (top/bottom): u along x, v along depth
                l[lay].uv = (tx, tz)
            else:                   # facing front/back: u along x, v up
                l[lay].uv = (tx, ty)
    bm.to_mesh(me)
    bm.free()


final = []
for key, objs in parts.items():
    if not objs:
        continue
    # split so the cork face and the walnut groups stay separate meshes with useful names
    if key == "Walnut":
        groups = {"Carcass": [o for o in objs if o.name.split(".")[0] in
                              ("Plinth", "Side", "ShelfBottom", "TopBoard", "Divider", "ShelfMid", "BackRail")],
                  "Worktop": [o for o in objs if o.name.startswith("Worktop")],
                  "Frame": [o for o in objs if o.name.startswith("FrameBar")],
                  "Posts": [o for o in objs if o.name.split(".")[0] in ("Post", "Crown", "PostFoot")]}
    elif key == "Steel":
        groups = {"Rail": [o for o in objs if o.name.startswith("Rail")],
                  "Pegs": [o for o in objs if o.name.startswith("Pegs")],
                  "LightBar": [o for o in objs if o.name.split(".")[0] in ("LightBar", "LightArms")]}
    else:
        groups = {GROUP_NAMES[key]: objs}
    for gname, gobjs in groups.items():
        for ob in gobjs:
            apply_modifiers(ob)
        bpy.ops.object.select_all(action="DESELECT")
        for ob in gobjs:
            ob.select_set(True)
        bpy.context.view_layer.objects.active = gobjs[0]
        if len(gobjs) > 1:
            bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        ob.name = gname
        ob.data.name = gname
        ob.data.materials.clear()
        ob.data.materials.append(M[key])
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(ob.data)
        bm.free()
        for p in ob.data.polygons:
            p.use_smooth = True
        box_uvs(ob.data, cork=(gname == "CorkFace"))
        ob.data.set_sharp_from_angle(angle=math.radians(35 if key != "Steel" else 50))
        if key in ("Walnut", "BackPanel", "Enamel", "LED"):
            wn = ob.modifiers.new("WN", "WEIGHTED_NORMAL")
            wn.mode = "FACE_AREA"
            wn.weight = 50
            wn.keep_sharp = True
            apply_modifiers(ob)
        assert [u.name for u in ob.data.uv_layers] == ["UVMap"], (gname, [u.name for u in ob.data.uv_layers])
        final.append(ob)

# ================================================================ report
bpy.context.view_layer.update()
print("=" * 70)
for ob in final:
    cs = [v.co for v in ob.data.vertices]
    lo = [min(c[i] for c in cs) for i in range(3)]
    hi = [max(c[i] for c in cs) for i in range(3)]
    ob.data.calc_loop_triangles()
    print(f"{ob.name:12s} tris={len(ob.data.loop_triangles):6d} mat={ob.data.materials[0].name:9s} | three x {lo[0]:+.4f}..{hi[0]:+.4f} "
          f"y {lo[2]:.4f}..{hi[2]:.4f} z {-hi[1]:+.4f}..{-lo[1]:+.4f}")
print("TRIANGLES", tri_count())
cork = bpy.data.objects["CorkFace"]
print(f"CorkFace front face: centre three ({(CX0 + CX1) / 2:+.4f}, {(CY0 + CY1) / 2:.4f}, {CORK_Z:+.4f}) "
      f"size {CX1 - CX0:.4f} x {CY1 - CY0:.4f}")
for r, fy in enumerate((SH_BOT[1], SH_MID[1])):
    for i, cx in enumerate(CUB_CX):
        print(f"cubby row{r + 1} col{i + 1}: floor centre x {cx:+.5f} y {fy:.4f} front z {ZF:+.4f}  "
              f"(width {CUB_W:.5f}, inner back z {BP_Z[1]:+.4f}, opening height "
              f"{(SH_MID[0] if r == 0 else TOPB[0]) - fy:.4f})")
for k, t in enumerate(PEG_TIPS):
    print(f"peg {k + 1}: tip three ({t.x:+.4f}, {t.y:.4f}, {t.z:+.4f})")
print("=" * 70)

export_glb(GLB, texcoords=True)

if os.environ.get("PREVIEW", "1") == "1":
    # preview-only procedural look (exported materials stay plain)
    def noise_color(mat, hexc, scale, dark, light, stretch=(1, 1, 1)):
        nt = mat.node_tree
        bsdf = nt.nodes["Principled BSDF"]
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = stretch
        nz = nt.nodes.new("ShaderNodeTexNoise")
        nz.inputs["Scale"].default_value = scale
        nz.inputs["Detail"].default_value = 8.0
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        cc = srgb(hexc)
        ramp.color_ramp.elements[0].color = (*[x * dark for x in cc], 1)
        ramp.color_ramp.elements[1].color = (*[x * light for x in cc], 1)
        ramp.color_ramp.elements[0].position = 0.35
        ramp.color_ramp.elements[1].position = 0.65
        nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
        nt.links.new(mp.outputs["Vector"], nz.inputs["Vector"])
        nt.links.new(nz.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    noise_color(M["Walnut"], "#6b4a33", 1.0, 0.7, 1.2, (1.2, 140.0, 1.0))
    noise_color(M["Cork"], "#a5784f", 300.0, 0.75, 1.15)
    # a wall and floor for context
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0.21, 1.4), rotation=(math.pi / 2, 0, 0))
    wall = bpy.context.active_object
    wall.scale = (3.2, 2.8, 1)
    wall.data.materials.append(material("Wall", srgb("#cfc6b4"), 0.0, 0.9))
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -0.6, 0))
    fl = bpy.context.active_object
    fl.scale = (3.2, 1.8, 1)
    fl.data.materials.append(material("Floor", srgb("#5c5650"), 0.0, 0.6))
    bpy.context.scene.view_settings.exposure = float(os.environ.get("EXPO", "-1.4"))
    preview(os.path.join(OUTD, os.environ.get("PNG", "bootroom_preview.png")), size=int(os.environ.get("SIZE", "720")),
            elev=int(os.environ.get("ELEV", "10")), azim=int(os.environ.get("AZIM", "28")),
            dist_scale=float(os.environ.get("DIST", "0.95")),
            target=Vector(map(float, os.environ["TGT"].split(","))) if os.environ.get("TGT") else Vector((0, 0, 1.15)))
