"""Boot room wall unit: replaces the walnut bookshelf at the same spot (same 1.80 x 2.30 x 0.42 footprint).

Lower: solid walnut cubby carcass on a base band with a recessed toe-kick and turned brass feet; a face frame
(stiles and slightly proud rails, 1.5 mm shadow gaps where they meet) around 4 x 2 open boot cubbies; a vertical
tongue-and-groove back; a 30 mm solid worktop with an eased front edge and end-grain ends; a brushed-steel rail
with 8 double hooks; blank enamel number plates on brass backplates with domed screws.
Upper: framed cork noticeboard flush on the wall between two walnut posts and a crown board, with a slim steel
picture light angled down at the board.

Blender Z-up, metres. three.js (x, y, z) = Blender (x, z, -y); origin at the floor, centred; front = three +Z.
Materials (names fixed for the site): Walnut, WalnutEndGrain, Cork, Steel, Brass, Enamel, LED, BackPanel.

UVs: "UVMap", 1 UV unit = 1 m, unwrapped per board: on every face of a board u runs along the board's length
(its grain axis: vertical for sides, stiles, dividers, posts and back boards; horizontal for shelves, rails,
worktop, base and crown), v across it. End-grain faces get the two cross axes. Each board gets its own random
offset (whole metres plus a random fraction, so the offset also shows with a 1 m texture repeat).
CorkFace: u 0..1.54 along x, v 0..0.97 up.

Env: OUTD output folder (default blender/out/agent-furniture); PREVIEW=0 skips renders;
     VIEWS=comma list of full,corner,cubby,feet (default full).
"""
import sys, os, math, random
sys.path.append(os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")))
from common import *
from mathutils import Vector, Matrix

reset()
random.seed(11)
OUTD = os.environ.get("OUTD") or os.path.join(OUT, "agent-furniture")
os.makedirs(OUTD, exist_ok=True)
GLB = os.path.join(OUTD, "bootroom.glb")

# ---------------------------------------------------------------- materials
M = {
    "Walnut": material("Walnut", srgb("#6b4a33"), 0.0, 0.5),
    "WalnutEndGrain": material("WalnutEndGrain", srgb("#4a3222"), 0.0, 0.6),
    "Cork": material("Cork", srgb("#a5784f"), 0.0, 0.95),
    "Steel": material("Steel", srgb("#b8bec8"), 1.0, 0.35),
    "Brass": material("Brass", srgb("#c9a55a"), 1.0, 0.3),
    "Enamel": material("Enamel", srgb("#e9e6df"), 0.0, 0.4),
    "LED": material("LED", srgb("#fff4e0"), 0.0, 0.5),
    "BackPanel": material("BackPanel", srgb("#3b2a1e"), 0.0, 0.8),
}
_b = M["LED"].node_tree.nodes["Principled BSDF"]
_b.inputs["Emission Color"].default_value = (*srgb("#fff4e0"), 1.0)
_b.inputs["Emission Strength"].default_value = 4.0

# ---------------------------------------------------------------- dimensions (three.js coords: x, y up, z front)
XC = 0.88                 # carcass outer half-width (worktop and crown overhang to 0.90)
SIDE_T = 0.03
XI = XC - SIDE_T          # 0.85 inner face
DIV_T = 0.025
CUB_W = (2 * XI - 3 * DIV_T) / 4       # 0.40625
ZB, ZF = -0.21, 0.19      # back / cubby front (face-frame rails)
ZC = 0.17                 # carcass board fronts (behind the face frame)
ZS = 0.188                # stile fronts (rails stand 2 mm proud of them)
BASE = (0.065, 0.08)      # base band under the carcass
SH_BOT = (0.08, 0.105)    # bottom shelf = row 1 floor
SH_MID = (0.52, 0.545)    # middle shelf = row 2 floor
TOPB = (0.955, 1.00)      # top board under the worktop
WT = (1.00, 1.03)         # worktop
WT_Z1 = 0.21              # worktop front
BP_Z = (-0.21, -0.200)    # tongue-and-groove back (10 mm), front face = inside back of the cubbies
RAIL_Y, RAIL_Z, RAIL_R = 0.966, ZF + 0.022, 0.007
STILE_O = (0.845, 0.877)  # outer stile x range (abs)
STILE_W = 0.035           # divider stiles
GAP = 0.0015              # shadow gap between rails and stiles
RAILS = [(0.08, 0.105), (0.512, 0.545), (0.947, 1.00)]
# noticeboard
BX, BY0, BY1 = 0.81, 1.13, 2.18
FR = 0.04
FZ0, FZ1 = -0.21, -0.175
CORK_Z = -0.19
POST_X = (0.835, 0.88)
POST_Z = (-0.21, -0.15)
CROWN = (2.27, 2.30)
CROWN_Z = (-0.21, -0.07)

cub_x0 = [-XI + i * (CUB_W + DIV_T) for i in range(4)]
CUB_CX = [x + CUB_W / 2 for x in cub_x0]
DIV_CX = [cub_x0[i] - DIV_T / 2 for i in range(1, 4)]
PEG_X = [(i - 3.5) * 0.215 for i in range(8)]

parts = []      # (object, material key, group name, grain axis or None, end-grain flag)


def to_b(x, y, z):
    return Vector((x, -z, y))


def new_obj(bm, name, mat, group, grain=None, end=False, bev=0.0, seg=2, limit=None):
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
    parts.append((ob, mat, group, grain, end))
    return ob


def box(x0, x1, y0, y1, z0, z1, group, grain, mat="Walnut", bev=0.002, seg=2, end=False, name="board"):
    """Axis-aligned board in three.js coords; grain = 'x' | 'y' | 'z' (three axes)."""
    bm = bmesh.new()
    v = [bm.verts.new(to_b(x, y, z)) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    for f in [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]:
        bm.faces.new([v[i] for i in f])
    return new_obj(bm, name, mat, group, grain, end, bev, seg)


def prism(pts_xy, z0, z1, mat, group, grain=None, bev=0.0, seg=2, limit=None, name="prism"):
    """Polygon in three (x, y) extruded along three z."""
    bm = bmesh.new()
    a = [bm.verts.new(to_b(x, y, z0)) for x, y in pts_xy]
    b = [bm.verts.new(to_b(x, y, z1)) for x, y in pts_xy]
    n = len(pts_xy)
    bm.faces.new(a)
    bm.faces.new(list(reversed(b)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([a[i], a[j], b[j], b[i]])
    return new_obj(bm, name, mat, group, grain, False, bev, seg, limit)


def arc(cx, cy, r, a0, a1, n):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * k / n)),
             cy + r * math.sin(math.radians(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]


def cyl(bm, p0, p1, r, seg=16, caps=True):
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    q = d.normalized().to_track_quat("Z", "Y")
    mtx = Matrix.Translation((p0 + p1) / 2) @ q.to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=caps, segments=seg, radius1=r, radius2=r, depth=d.length, matrix=mtx)


# ================================================================ LOWER: carcass (board fronts at ZC, behind the face frame)
# toe-kick: recessed 6 cm at the front, 3 cm at the sides
box(-XC + 0.03, XC - 0.03, 0.0, BASE[0], ZB, ZF - 0.06, "Carcass", "x", name="ToeKick")
# base band the carcass stands on (flush with the rails)
box(-XC, XC, *BASE, ZB, ZF, "Carcass", "x", name="BaseBand")
for s in (-1, 1):
    x0, x1 = sorted((s * XC, s * XI))
    box(x0, x1, BASE[1], TOPB[1], ZB, ZC, "Carcass", "y", name="Side")
box(-XI, XI, *SH_BOT, BP_Z[1], ZC, "Carcass", "x", name="ShelfBottom")
box(-XI, XI, *TOPB, BP_Z[1], ZC, "Carcass", "x", name="TopBoard")
for cx in DIV_CX:
    box(cx - DIV_T / 2, cx + DIV_T / 2, SH_BOT[1], TOPB[0], BP_Z[1], ZC, "Carcass", "y", name="Divider")
for i in range(4):
    box(cub_x0[i], cub_x0[i] + CUB_W, *SH_MID, BP_Z[1], ZC, "Carcass", "x", name="ShelfMid")

# ---- face frame: stiles full height, rails between them (2 mm proud, 1.5 mm shadow gap at each end)
stiles = []
for s in (-1, 1):
    a, b = sorted((s * STILE_O[0], s * STILE_O[1]))
    stiles.append((a, b))
for cx in DIV_CX:
    stiles.append((cx - STILE_W / 2, cx + STILE_W / 2))
stiles.sort()
for a, b in stiles:
    box(a, b, BASE[1], TOPB[1], ZC, ZS, "FaceFrame", "y", name="Stile")
for k in range(4):
    x0, x1 = stiles[k][1] + GAP, stiles[k + 1][0] - GAP
    for y0, y1 in RAILS:
        box(x0, x1, y0, y1, ZC, ZF, "FaceFrame", "x", name="Rail")

# ---- tongue-and-groove back: 12 vertical boards, chamfered edges make the V joints
NB = 12
pitch = 2 * XI / NB
for k in range(NB):
    box(-XI + k * pitch, -XI + (k + 1) * pitch, SH_BOT[1], TOPB[0], *BP_Z, "BackBoards", "y", mat="BackPanel",
        bev=0.0025, seg=1, name="BackBoard")

# ---- worktop: 30 mm solid, extruded profile (eased 9 mm front top edge, 3 mm under the nose, 1.5 mm at the back)
prof = [(ZB, WT[0])]
prof += arc(WT_Z1 - 0.003, WT[0] + 0.003, 0.003, 270, 360, 3)
prof += arc(WT_Z1 - 0.009, WT[1] - 0.009, 0.009, 0, 90, 6)
prof += arc(ZB + 0.0015, WT[1] - 0.0015, 0.0015, 90, 180, 2)
bm = bmesh.new()
a = [bm.verts.new(to_b(-0.90, y, z)) for z, y in prof]
b = [bm.verts.new(to_b(0.90, y, z)) for z, y in prof]
bm.faces.new(a)
bm.faces.new(list(reversed(b)))
for i in range(len(prof)):
    j = (i + 1) % len(prof)
    bm.faces.new([a[i], a[j], b[j], b[i]])
new_obj(bm, "Worktop", "Walnut", "Worktop", "x", True, bev=0.0015, seg=2, limit=40)

# ---- enamel number plates on brass backplates with two domed screws each
PLATE_W, PLATE_H = 0.07, 0.016
PLATE_Y = [(RAILS[1][0] + RAILS[1][1]) / 2, 0.986]


def rrect(cx, cy, w, h, r, n=3):
    pts = []
    for (ox, oy, a0) in [(cx + w / 2 - r, cy - h / 2 + r, -90), (cx + w / 2 - r, cy + h / 2 - r, 0),
                         (cx - w / 2 + r, cy + h / 2 - r, 90), (cx - w / 2 + r, cy - h / 2 + r, 180)]:
        pts += arc(ox, oy, r, a0, a0 + 90, n)
    return pts


screws = bmesh.new()
for py in PLATE_Y:
    for cx in CUB_CX:
        prism(rrect(cx, py, 0.084, 0.024, 0.004), ZF, ZF + 0.0015, "Brass", "Hardware", bev=0.0005, seg=1, limit=50,
              name="Backplate")
        prism(rrect(cx, py, PLATE_W, PLATE_H, 0.0025), ZF + 0.0015, ZF + 0.0038, "Enamel", "NumberPlates",
              bev=0.0006, seg=1, limit=50, name="Plate")
        for sx in (-0.0385, 0.0385):
            bmesh.ops.create_uvsphere(screws, u_segments=8, v_segments=4, radius=0.0021,
                                      matrix=Matrix.Translation(to_b(cx + sx, py, ZF + 0.0015)) @ Matrix.Diagonal((1, 0.45, 1, 1)))
new_obj(screws, "Screws", "Brass", "Hardware")

# ---- turned brass feet under the base band (front, below each stile), in front of the recessed toe-kick
FOOT_X = [-0.861, DIV_CX[0], DIV_CX[1], DIV_CX[2], 0.861]
FOOT_Z = 0.150
FOOT = [(0.0, 0.0), (0.013, 0.0), (0.0145, 0.0015), (0.0145, 0.006), (0.011, 0.008), (0.0095, 0.012),
        (0.0095, 0.030), (0.012, 0.034), (0.0125, 0.036), (0.011, 0.038), (0.0105, 0.050), (0.0135, 0.055),
        (0.016, 0.059), (0.016, 0.063), (0.014, BASE[0]), (0.0, BASE[0])]
feet = bmesh.new()
for fx in FOOT_X:
    prof3 = [Vector((r, 0, h)) for r, h in FOOT]
    vs = [feet.verts.new(to_b(fx, 0, FOOT_Z) + p) for p in prof3]
    es = [feet.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(feet, geom=vs + es, cent=to_b(fx, 0, FOOT_Z), axis=(0, 0, 1), angle=math.tau, steps=16,
                   use_duplicate=False)
bmesh.ops.remove_doubles(feet, verts=feet.verts, dist=1e-6)
new_obj(feet, "Feet", "Brass", "Feet")

# ---- steel rail with three stand-offs, end caps, and 8 double hooks
bm = bmesh.new()
cyl(bm, to_b(-0.84, RAIL_Y, RAIL_Z), to_b(0.84, RAIL_Y, RAIL_Z), RAIL_R, seg=20)
for x in (-0.84, 0.84):
    bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=8, radius=RAIL_R * 1.05,
                              matrix=Matrix.Translation(to_b(x, RAIL_Y, RAIL_Z)))
for x in (-0.80, 0.0, 0.80):
    cyl(bm, to_b(x, RAIL_Y, ZF), to_b(x, RAIL_Y, RAIL_Z), 0.005, seg=12)
    cyl(bm, to_b(x, RAIL_Y, ZF), to_b(x, RAIL_Y, ZF + 0.003), 0.011, seg=16)
new_obj(bm, "Rail", "Steel", "Rail")

PEG_TIPS = []
bm = bmesh.new()
for x in PEG_X:
    base = Vector((x, RAIL_Y, RAIL_Z))
    cyl(bm, to_b(x, RAIL_Y, RAIL_Z - 0.0095), to_b(x, RAIL_Y, RAIL_Z + 0.0095), 0.0095, seg=16)
    for L, A, keep in ((0.08, 8.0, True), (0.045, 40.0, False)):
        d = Vector((0, math.sin(math.radians(A)), math.cos(math.radians(A))))
        tip = base + d * L
        cyl(bm, to_b(*base), to_b(*tip), 0.0035, seg=12, caps=False)
        r = 0.0055 if keep else 0.0045
        bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=r, matrix=Matrix.Translation(to_b(*tip)))
        if keep:
            PEG_TIPS.append(tip + d * r)
new_obj(bm, "Pegs", "Steel", "Pegs")

# ================================================================ UPPER: noticeboard
o = [(-BX, BY0), (BX, BY0), (BX, BY1), (-BX, BY1)]
i_ = [(-BX + FR, BY0 + FR), (BX - FR, BY0 + FR), (BX - FR, BY1 - FR), (-BX + FR, BY1 - FR)]
for k in range(4):
    j = (k + 1) % 4
    prism([o[k], o[j], i_[j], i_[k]], FZ0, FZ1, "Walnut", "Frame", grain="x" if k % 2 == 0 else "y",
          bev=0.002, seg=2, name="FrameBar")

CX0, CX1, CY0, CY1 = -BX + FR, BX - FR, BY0 + FR, BY1 - FR
box(CX0, CX1, CY0, CY1, FZ0, CORK_Z, "CorkFace", None, mat="Cork", bev=0.0, name="CorkFace")

for s in (-1, 1):
    x0, x1 = sorted((s * POST_X[0], s * POST_X[1]))
    box(x0, x1, WT[1], CROWN[0], *POST_Z, "Posts", "y", name="Post")
    x0, x1 = sorted((s * (POST_X[0] - 0.012), s * POST_X[1]))
    box(x0, x1, WT[1], WT[1] + 0.05, POST_Z[0], POST_Z[1] + 0.012, "Posts", "y", name="PostFoot")
box(-0.90, 0.90, *CROWN, *CROWN_Z, "Posts", "x", bev=0.004, seg=3, end=True, name="Crown")

# picture light
LB_LEN, LB_D, LB_H, TILT = 1.46, 0.045, 0.018, 35.0
LB_C = to_b(0.0, 2.228, -0.105)
R = Matrix.Rotation(math.radians(TILT), 4, "X")


def rbox(size, mtx, mat, group, bev, seg, name):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=mtx @ Matrix.Diagonal((*size, 1.0)))
    return new_obj(bm, name, mat, group, None, False, bev, seg)


rbox((LB_LEN, LB_D, LB_H), Matrix.Translation(LB_C) @ R, "Steel", "LightBar", 0.004, 3, "LightBar")
off = (R @ Vector((0, 0, -LB_H / 2 - 0.0008))).to_3d()
rbox((LB_LEN - 0.03, LB_D - 0.014, 0.003), Matrix.Translation(LB_C + off) @ R, "LED", "LEDDiffuser", 0.0008, 2, "LEDDiffuser")
bm = bmesh.new()
for x in (-0.55, 0.55):
    p0 = LB_C + Vector((x, 0, 0))
    cyl(bm, p0, Vector((x, p0.y, CROWN[0] + 0.002)), 0.005, seg=12)
    cyl(bm, Vector((x, p0.y, CROWN[0] - 0.003)), Vector((x, p0.y, CROWN[0] + 0.001)), 0.012, seg=16)
for x in (-LB_LEN / 2 - 0.004, LB_LEN / 2):
    m = Matrix.Translation(LB_C + Vector((x + 0.002, 0, 0))) @ R
    bmesh.ops.create_cube(bm, size=1.0, matrix=m @ Matrix.Diagonal((0.004, LB_D + 0.004, LB_H + 0.004, 1.0)))
new_obj(bm, "LightArms", "Steel", "LightBar")

# ================================================================ per-board UVs, materials, join
AX = {"x": 0, "y": 1, "z": 2}


def board_uvs(ob, grain, end, cork):
    """UVs in metres on the evaluated board: u along grain on every face, v across; end faces get the cross axes."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    lay = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    ou = random.randint(0, 6) + round(random.random(), 3)
    ov = random.randint(0, 6) + round(random.random(), 3)
    g = AX.get(grain)
    for f in bm.faces:
        n = f.normal
        nt = (abs(n.x), abs(n.z), abs(n.y))          # three axes x, y, z
        na = max(range(3), key=lambda k: nt[k])
        endface = g is not None and na == g
        if end and endface:
            f.material_index = 1
        for l in f.loops:
            p = l.vert.co
            t = (p.x, p.z, -p.y)
            if cork:
                l[lay].uv = (t[0] - CX0, t[1] - CY0)
                continue
            if g is None:
                ax = [k for k in range(3) if k != na]
                l[lay].uv = (t[ax[0]], t[ax[1]])
            elif endface:
                ax = [k for k in range(3) if k != g]
                l[lay].uv = (t[ax[0]] + ov, t[ax[1]] + ou)
            else:
                cross = 3 - g - na
                l[lay].uv = (t[g] + ou, t[cross] + ov)
    bm.to_mesh(me)
    bm.free()


groups = {}
for ob, mat, group, grain, end in parts:
    apply_modifiers(ob)
    ob.data.materials.append(M[mat])
    if end:
        ob.data.materials.append(M["WalnutEndGrain"])
    board_uvs(ob, grain, end, group == "CorkFace")
    groups.setdefault(group, []).append(ob)

final = []
for gname, gobjs in groups.items():
    bpy.ops.object.select_all(action="DESELECT")
    for ob in gobjs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = gobjs[0]
    if len(gobjs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = gname
    ob.data.name = gname
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
    bm.to_mesh(ob.data)
    bm.free()
    for p in ob.data.polygons:
        p.use_smooth = True
    metal = all(m.name in ("Steel", "Brass") for m in ob.data.materials)
    ob.data.set_sharp_from_angle(angle=math.radians(50 if metal else 35))
    if not metal:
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
glo, ghi = [9.0] * 3, [-9.0] * 3
for ob in final:
    cs = [v.co for v in ob.data.vertices]
    lo = [min(c[i] for c in cs) for i in range(3)]
    hi = [max(c[i] for c in cs) for i in range(3)]
    glo = [min(glo[i], lo[i]) for i in range(3)]
    ghi = [max(ghi[i], hi[i]) for i in range(3)]
    ob.data.calc_loop_triangles()
    print(f"{ob.name:12s} tris={len(ob.data.loop_triangles):6d} mats={[m.name for m in ob.data.materials]} | "
          f"three x {lo[0]:+.4f}..{hi[0]:+.4f} y {lo[2]:.4f}..{hi[2]:.4f} z {-hi[1]:+.4f}..{-lo[1]:+.4f}")
print(f"OVERALL (excl. pegs/rail beyond worktop) three x {glo[0]:+.4f}..{ghi[0]:+.4f} y {glo[2]:.4f}..{ghi[2]:.4f} "
      f"z {-ghi[1]:+.4f}..{-glo[1]:+.4f}")
print("TRIANGLES", tri_count())
print(f"CorkFace front face: centre three ({(CX0 + CX1) / 2:+.4f}, {(CY0 + CY1) / 2:.4f}, {CORK_Z:+.4f}) "
      f"size {CX1 - CX0:.4f} x {CY1 - CY0:.4f}")
for r, fy in enumerate((SH_BOT[1], SH_MID[1])):
    for i, cx in enumerate(CUB_CX):
        top = RAILS[1][0] if r == 0 else RAILS[2][0]
        print(f"cubby row{r + 1} col{i + 1}: floor centre x {cx:+.5f} y {fy:.4f} front z {ZF:+.4f}  "
              f"(inside width {CUB_W:.5f}, front opening {stiles[i + 1][0] - stiles[i][1]:.5f}, inner back z {BP_Z[1]:+.4f}, "
              f"front opening height {top - fy:.4f})")
for k, t in enumerate(PEG_TIPS):
    print(f"peg {k + 1}: tip three ({t.x:+.4f}, {t.y:.4f}, {t.z:+.4f})")
print("=" * 70)

export_glb(GLB, texcoords=True)

if os.environ.get("PREVIEW", "1") == "1":
    def noise_color(mat, hexc, scale, dark, light, stretch=(1, 1, 1)):
        nt = mat.node_tree
        bsdf = nt.nodes["Principled BSDF"]
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = stretch
        nz = nt.nodes.new("ShaderNodeTexNoise")
        nz.inputs["Scale"].default_value = scale
        nz.inputs["Detail"].default_value = 8.0
        nz.inputs["Distortion"].default_value = 0.6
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
    noise_color(M["Walnut"], "#6b4a33", 1.0, 0.65, 1.25, (1.2, 140.0, 1.0))   # grain lines run along u
    noise_color(M["BackPanel"], "#3b2a1e", 1.0, 0.75, 1.2, (1.2, 140.0, 1.0))
    noise_color(M["WalnutEndGrain"], "#4a3222", 60.0, 0.7, 1.2)
    noise_color(M["Cork"], "#a5784f", 300.0, 0.75, 1.15)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0.21, 1.4), rotation=(math.pi / 2, 0, 0))
    wall = bpy.context.active_object
    wall.scale = (3.2, 2.8, 1)
    wall.data.materials.append(material("Wall", srgb("#cfc6b4"), 0.0, 0.9))
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -0.6, 0))
    fl = bpy.context.active_object
    fl.scale = (3.2, 1.8, 1)
    fl.data.materials.append(material("Floor", srgb("#5c5650"), 0.0, 0.6))
    bpy.context.scene.view_settings.exposure = float(os.environ.get("EXPO", "-1.4"))
    cfg = {
        "full": dict(elev=10, azim=28, dist_scale=0.95, target=Vector((0, 0, 1.15))),
        "corner": dict(elev=18, azim=40, dist_scale=0.12, target=Vector((0.86, -0.19, 0.99))),
        "cubby": dict(elev=8, azim=22, dist_scale=0.2, target=Vector((CUB_CX[2], -0.12, 0.74))),
        "feet": dict(elev=6, azim=30, dist_scale=0.14, target=Vector((0.6, -0.15, 0.06))),
    }
    for v in os.environ.get("VIEWS", "full").split(","):
        name = "bootroom_preview.png" if v == "full" else f"_{v}.png"
        preview(os.path.join(OUTD, name), size=int(os.environ.get("SIZE", "720")), **cfg[v])
