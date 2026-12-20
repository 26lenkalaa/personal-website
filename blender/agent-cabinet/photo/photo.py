"""photo-frame.glb: the tabletop picture frame on the bookshelf (`Photo` in src/components/clubhouse/Bookshelf.tsx).

Origin = the Photo group origin (bookshelf-local (-0.4, 1.74, -0.08)); modelled in the group's LOCAL,
UNROTATED frame: the site keeps rotation-x = -0.12 (the frame leans back ~7 deg) on the group.
Blender Z-up metres; three.js (x, y, z) == Blender (x, -z, y); Blender -Y is the front (three +z, the room).

Parts (glTF nodes):
  Frame     - dark-walnut moulding: stepped profile (outer roll, crown, ogee, flat, inner lip with a sight
              bevel), mitred corners, rebate behind the lip. Material FrameWood, metre UVs along each rail.
  Backboard - card back in the rebate, cloth hinge flap, limiter ribbon, six turn buttons with rivets.
  Stand     - easel kickstand hinged on the back, opened so its foot sits on the shelf once the site tilts.
  Glass     - one front-facing quad just behind the lip (nearly invisible, alpha-blended).
  Picture   - one 0.30 x 0.22 quad at three z = +0.007 facing +z; UV (0,0) bottom-left .. (1,1) top-right.

Env: VIEWS=grid,front,34,side,back,corner (any subset; default all), PREVIEW=0 skips renders, TAG=prefix.
"""
import sys, os, math, json, struct
WD = "/private/tmp/claude-501/s/511598467265/scratchpad/blender"
sys.path.append(WD)
from common import *
from mathutils import Vector, Matrix
import numpy as np

reset()
OUTD = os.path.join(WD, "out", "agent-cabinet")
os.makedirs(OUTD, exist_ok=True)
GLB = os.path.join(OUTD, "photo-frame.glb")
TAG = os.environ.get("TAG", "photo")

TH = -0.12                      # the site's rotation-x on the group
CT, ST = math.cos(TH), math.sin(TH)
SHELF_YW = -0.14                # shelf top below the origin, world (tilted) frame
BACK_ZW = -0.09                 # bookcase back panel front face


def tilt(y, z):
    """three local (y, z) -> world (y_w, z_w) after rotation-x TH."""
    return y * CT - z * ST, y * ST + z * CT


def B(x, y, z):
    """three local -> Blender."""
    return (x, -z, y)


def T(co):
    """Blender -> three local."""
    return (co[0], co[2], -co[1])


# ---------------------------------------------------------------- materials
M_WOOD = material("FrameWood", srgb("#4a3524"), 0.0, 0.5)
M_BACK = material("FrameBack", srgb("#3f362d"), 0.0, 0.9)
M_HW = material("Hardware", srgb("#8f9196"), 0.85, 0.38)
M_RIB = material("Ribbon", srgb("#1a1817"), 0.0, 0.55)
M_PIC = material("Picture", srgb("#9a9a9a"), 0.0, 0.4)
M_GLASS = material("Glass", (1.0, 1.0, 1.0), 0.0, 0.04)
_g = M_GLASS.node_tree.nodes["Principled BSDF"]
_g.inputs["Alpha"].default_value = 0.08
_g.inputs["IOR"].default_value = 1.5
try:
    M_GLASS.surface_render_method = "BLENDED"
except Exception:
    M_GLASS.blend_method = "BLEND"
for _m in (M_WOOD, M_BACK, M_HW, M_RIB, M_PIC, M_GLASS):
    _m.use_backface_culling = True   # closed meshes + front-facing quads: export single-sided


def box_bm(bm, lo, hi):
    """Axis-aligned box in THREE-local coords (lo/hi = (x, y, z))."""
    x0, y0, z0 = lo
    x1, y1, z1 = hi
    pts = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
           (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    v = [bm.verts.new(B(*p)) for p in pts]
    fs = []
    for f in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        fs.append(bm.faces.new([v[i] for i in f]))
    return v, fs


def chamfer(ob, width, angle=30):
    bev = ob.modifiers.new("Bevel", "BEVEL")
    bev.width = width
    bev.segments = 1
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(angle)
    bev.use_clamp_overlap = True
    apply_modifiers(ob)


def box_uv(me):
    """Per-face box projection in metres (three-local axes)."""
    uv = me.uv_layers.new(name="UVMap") if not me.uv_layers else me.uv_layers[0]
    for p in me.polygons:
        n = T(p.normal)
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            x, y, z = T(me.vertices[me.loops[li].vertex_index].co)
            uv.data[li].uv = {2: (x, y), 1: (x, z), 0: (z, y)}[ax]


def flat(ob):
    for p in ob.data.polygons:
        p.use_smooth = False


# ================================================================ 1. moulding
FW, FH = 0.36, 0.28
HX, HY = FW / 2, FH / 2
ZF, ZB = 0.0125, -0.0125        # front / back of the moulding (three z)
SIGHT_W = 0.034                 # sight edge, inward from the outer edge -> opening 0.292 x 0.212 (4 mm lip)
REB_W = 0.029                   # rebate wall -> 0.302 x 0.222 (1 mm clearance round the 0.30 x 0.22 print)
LIP_Z = 0.0088                  # underside of the lip (glass sits against it)

P = []   # profile: [w (inward from outer edge), h (three z), smooth normal or None = hard corner]


def pt(w, h, n=None):
    if P and abs(P[-1][0] - w) < 1e-9 and abs(P[-1][1] - h) < 1e-9:
        if n is not None:
            P[-1][2] = n
        return
    P.append([w, h, n])


def arc(cw, ch, R, a0, a1, n, concave=False):
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        c, s = math.cos(a), math.sin(a)
        pt(cw + R * c, ch + R * s, (-c, -s) if concave else (c, s))


pt(0.0006, ZB)                                   # back face, outer chamfer
pt(0.0, ZB + 0.0006)
arc(0.004, ZF - 0.004, 0.004, math.pi, math.pi / 2, 6)          # outer roll (r 4 mm) onto the crown
arc(0.0080, ZF - 0.0015, 0.0015, math.pi / 2, 0.0, 3)            # crown -> ogee: convex fillet
arc(0.0120, ZF - 0.0015, 0.0025, math.pi, 1.5 * math.pi, 4, True)  # ... into a cove, down to the flat
FLAT_Z = ZF - 0.0040                                             # 0.0085: the flat panel, 4 mm below the crown
arc(0.0236, FLAT_Z + 0.0008, 0.0008, 1.5 * math.pi, 2 * math.pi, 2, True)  # small cove at the foot of the lip
arc(0.0259, 0.0103, 0.0015, math.pi, math.pi / 2, 3)             # inner lip: rounded shoulder
pt(0.0280, 0.0118)                                               # lip top -> sight bevel (hard)
pt(SIGHT_W - 0.0004, 0.0104)                                     # bevel down toward the picture
pt(SIGHT_W, 0.0100)                                              # small chamfer
pt(SIGHT_W, LIP_Z)                                               # sight edge face, down to the lip underside
pt(REB_W, LIP_Z)                                                 # lip underside (overlaps the print 4 mm)
pt(REB_W, ZB + 0.0004)                                           # rebate wall
pt(REB_W - 0.0004, ZB)                                           # back, inner chamfer
NP = len(P)

area = sum(P[i][0] * P[(i + 1) % NP][1] - P[(i + 1) % NP][0] * P[i][1] for i in range(NP)) / 2
SEG_N, S = [], [0.0]
for i in range(NP):
    (w0, h0), (w1, h1) = P[i][:2], P[(i + 1) % NP][:2]
    dx, dy = w1 - w0, h1 - h0
    L = math.hypot(dx, dy)
    SEG_N.append((dy / L, -dx / L) if area > 0 else (-dy / L, dx / L))
    S.append(S[-1] + L)
print(f"profile: {NP} points, perimeter {S[-1] * 1000:.1f} mm, winding {'CCW' if area > 0 else 'CW'}")

CORNERS = [(1, 1), (-1, 1), (-1, -1), (1, -1)]       # top-right, top-left, bottom-left, bottom-right
INWARD = [(0, -1), (1, 0), (0, 1), (-1, 0)]          # side k = corner k -> k+1: top, left, bottom, right

bm = bmesh.new()
for k, (sx, sy) in enumerate(CORNERS):
    for i, (w, h, _) in enumerate(P):
        bm.verts.new(B(sx * (HX - w), sy * (HY - w), h))
bm.verts.ensure_lookup_table()
FACE_INFO = []
for k in range(4):
    k2 = (k + 1) % 4
    for i in range(NP):
        i2 = (i + 1) % NP
        bm.faces.new((bm.verts[k * NP + i], bm.verts[k2 * NP + i], bm.verts[k2 * NP + i2], bm.verts[k * NP + i2]))
        FACE_INFO.append((k, i))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
frame = obj_from_bmesh(bm, "Frame", M_WOOD, smooth=True)
me = frame.data
uv = me.uv_layers.new(name="UVMap")
loop_normals = [None] * len(me.loops)
flipped = 0
for p in me.polygons:
    k, i = FACE_INFO[p.index]
    inx, iny = INWARD[k]
    for li in p.loop_indices:
        vi = me.loops[li].vertex_index
        j = vi % NP
        n2 = P[j][2] if P[j][2] is not None else SEG_N[i]
        nt = (n2[0] * inx, n2[0] * iny, n2[1])
        loop_normals[li] = B(*nt)
        x, y, z = T(me.vertices[vi].co)
        u = x if k in (0, 2) else y                  # grain along the rail
        v = S[i] if j == i else S[i + 1]             # arc length round the profile
        uv.data[li].uv = (u, v)
    if Vector(loop_normals[p.loop_indices[0]]).dot(p.normal) < 0.3:
        flipped += 1
me.normals_split_custom_set(loop_normals)
print("moulding faces whose winding disagrees with the profile normals:", flipped)

# ================================================================ 2. backboard + hardware
ZBB = -0.0123                    # back face of the backboard, 0.2 mm recessed from the moulding back
BB_FRONT = 0.0064                # front face, 0.6 mm behind the Picture
parts = []

bm = bmesh.new()
box_bm(bm, (-(HX - REB_W) + 0.0002, -(HY - REB_W) + 0.0002, ZBB), ((HX - REB_W) - 0.0002, (HY - REB_W) - 0.0002, BB_FRONT))
ob = obj_from_bmesh(bm, "BB_board", M_BACK, smooth=False)
chamfer(ob, 0.0004)
parts.append(ob)

# ---- easel stand geometry (needed for the hinge flap and the ribbon)
YH = 0.045                       # hinge line on the backboard (three local y)
BETA = 0.24                      # opening angle between the strut and the backboard (rad)
T_S = 0.003                      # strut thickness
W0, WF, CH = 0.048, 0.034, 0.003  # strut width at the top / at the foot, foot corner chamfer
cb, sb = math.cos(BETA), math.sin(BETA)
DV = (-cb, -sb)                  # down the strut, in three (y, z)
NV = (sb, -cb)                   # through the strut, away from the backboard


def spt(a, b):
    """strut space (a = down from the hinge along the strut face, b = depth from the face) -> three (y, z)."""
    return (YH + a * DV[0] + b * NV[0], ZBB + a * DV[1] + b * NV[1])


YWH = tilt(YH, ZBB)[0]


def a_at(b):
    """distance down the strut where the line at depth b meets the shelf (y_w = SHELF_YW)."""
    return (YWH - SHELF_YW + b * math.sin(BETA + TH)) / math.cos(BETA + TH)


AF, AB = a_at(0.0), a_at(T_S)
print(f"strut: length front {AF * 1000:.2f} mm, back {AB * 1000:.2f} mm; folded it would end at y = {YH - max(AF, AB):+.4f} "
      f"(frame bottom -0.1400)")

# hinge flap (cloth tape glued to the backboard above the hinge line)
bm = bmesh.new()
box_bm(bm, (-W0 / 2, YH + 0.0004, ZBB - 0.0007), (W0 / 2, YH + 0.0164, ZBB))
ob = obj_from_bmesh(bm, "BB_flap", M_BACK, smooth=False)
chamfer(ob, 0.0002)
parts.append(ob)


def sweep_strip(bm, pts, width, thick):
    """A flat strip (width along x, thickness in the y-z plane) along a polyline of three (y, z) points."""
    segs = []
    for a, b in zip(pts, pts[1:]):
        d = (b[0] - a[0], b[1] - a[1])
        L = math.hypot(*d)
        segs.append((-d[1] / L, d[0] / L))
    offs = []
    for j in range(len(pts)):
        if j == 0:
            m = segs[0]
        elif j == len(pts) - 1:
            m = segs[-1]
        else:
            na, nb = segs[j - 1], segs[j]
            dd = 1 + na[0] * nb[0] + na[1] * nb[1]
            m = ((na[0] + nb[0]) / dd, (na[1] + nb[1]) / dd)
        offs.append(m)
    rings = []
    for (y, z), (my, mz) in zip(pts, offs):
        ring = []
        for sx, sn in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            ring.append(bm.verts.new(B(sx * width / 2, y + sn * thick / 2 * my, z + sn * thick / 2 * mz)))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for q in range(4):
            bm.faces.new((r0[q], r0[(q + 1) % 4], r1[(q + 1) % 4], r1[q]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


# limiter ribbon: glued tab on the backboard, taut span, glued tab on the strut's inner face
RIB_W, RIB_T = 0.010, 0.0004
rib_pts = [(-0.101, ZBB - RIB_T / 2), (-0.094, ZBB - RIB_T / 2), spt(0.105, -RIB_T / 2), spt(0.098, -RIB_T / 2)]
bm = bmesh.new()
sweep_strip(bm, rib_pts, RIB_W, RIB_T)
ob = obj_from_bmesh(bm, "BB_ribbon", M_RIB, smooth=False)
parts.append(ob)
RIB_LEN = sum(math.dist(a, b) for a, b in zip(rib_pts[1:], rib_pts[2:3]))
print(f"ribbon span {RIB_LEN * 1000:.1f} mm")

# turn buttons: small steel tabs pivoting on rivets in the moulding back, lying over the backboard edge
bm = bmesh.new()
BTN_T, BTN_HW = 0.0008, 0.0025
BTN = []   # (centre x, centre y, inward unit (x, y))
for x in (-0.085, 0.085):
    BTN += [(x, HY, (0, -1)), (x, -HY, (0, 1))]
BTN += [(HX, 0.0, (-1, 0)), (-HX, 0.0, (1, 0))]
for ex, ey, (ix, iy) in BTN:
    # tab from w = 0.022 (on the moulding) to w = 0.036 (over the backboard)
    p0 = (ex + ix * 0.022, ey + iy * 0.022)
    p1 = (ex + ix * 0.036, ey + iy * 0.036)
    tx, ty = -iy, ix
    lo = (min(p0[0], p1[0]) - abs(tx) * BTN_HW, min(p0[1], p1[1]) - abs(ty) * BTN_HW, ZB - BTN_T)
    hi = (max(p0[0], p1[0]) + abs(tx) * BTN_HW, max(p0[1], p1[1]) + abs(ty) * BTN_HW, ZB)
    box_bm(bm, lo, hi)
btn = obj_from_bmesh(bm, "BB_buttons", M_HW, smooth=False)
chamfer(btn, 0.0003)
parts.append(btn)
bm = bmesh.new()
for ex, ey, (ix, iy) in BTN:
    cx, cy = ex + ix * 0.0255, ey + iy * 0.0255
    ring0, ring1 = [], []
    for q in range(8):
        a = q / 8 * math.tau
        ring0.append(bm.verts.new(B(cx + 0.0017 * math.cos(a), cy + 0.0017 * math.sin(a), ZB - BTN_T)))
        ring1.append(bm.verts.new(B(cx + 0.0013 * math.cos(a), cy + 0.0013 * math.sin(a), ZB - BTN_T - 0.0006)))
    for q in range(8):
        bm.faces.new((ring0[q], ring0[(q + 1) % 8], ring1[(q + 1) % 8], ring1[q]))
    bm.faces.new(ring1)
    bm.faces.new(list(reversed(ring0)))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
riv = obj_from_bmesh(bm, "BB_rivets", M_HW, smooth=False)
parts.append(riv)

for o in bpy.context.selected_objects:
    o.select_set(False)
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
backboard = bpy.context.view_layer.objects.active
backboard.name = backboard.data.name = "Backboard"
flat(backboard)
box_uv(backboard.data)

# ================================================================ 3. easel stand
def half_w(a):
    return W0 / 2 + (WF / 2 - W0 / 2) * a / AF


def outline(af):
    return [(0.0, W0 / 2), (0.0, -W0 / 2), (af - CH, -half_w(af - CH)), (af, -half_w(af) + CH),
            (af, half_w(af) - CH), (af - CH, half_w(af - CH))]


bm = bmesh.new()
rings = []
for b, af in ((0.0, AF), (T_S, AB)):
    ring = []
    for a, x in outline(af):
        y, z = spt(a, b)
        ring.append(bm.verts.new(B(x, y, z)))
    rings.append(ring)
n6 = len(rings[0])
bm.faces.new(rings[0])
bm.faces.new(list(reversed(rings[1])))
for q in range(n6):
    bm.faces.new((rings[0][q], rings[0][(q + 1) % n6], rings[1][(q + 1) % n6], rings[1][q]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
stand = obj_from_bmesh(bm, "Stand", M_BACK, smooth=False)
chamfer(stand, 0.0004, angle=25)
flat(stand)
box_uv(stand.data)

# ================================================================ 4. glass + picture
def quad(name, mat, hw, hh, z):
    bm = bmesh.new()
    vs = [bm.verts.new(B(x, y, z)) for x, y in ((-hw, -hh), (hw, -hh), (hw, hh), (-hw, hh))]
    f = bm.faces.new(vs)          # CCW seen from +z (three) -> faces the room
    uvl = bm.loops.layers.uv.new("UVMap")
    for lp in f.loops:
        x, y, _ = T(lp.vert.co)
        lp[uvl].uv = ((x + hw) / (2 * hw), (y + hh) / (2 * hh))
    return obj_from_bmesh(bm, name, mat, smooth=False)


glass = quad("Glass", M_GLASS, HX - REB_W - 0.0005, HY - REB_W - 0.0005, LIP_Z - 0.0002)
PIC_Z = 0.0070
picture = quad("Picture", M_PIC, 0.15, 0.11, PIC_Z)

FRAME_OBJS = [frame, backboard, stand, glass, picture]

# ================================================================ checks
bpy.context.view_layer.update()
print("=" * 70)
alllo, allhi = [9] * 3, [-9] * 3
for o in FRAME_OBJS:
    assert o.matrix_world == Matrix.Identity(4)
    cs = [T(v.co) for v in o.data.vertices]
    lo = [min(c[i] for c in cs) for i in range(3)]
    hi = [max(c[i] for c in cs) for i in range(3)]
    alllo = [min(a, b) for a, b in zip(alllo, lo)]
    allhi = [max(a, b) for a, b in zip(allhi, hi)]
    o.data.calc_loop_triangles()
    print(f"{o.name:10s} tris={len(o.data.loop_triangles):5d} mats={[m.name for m in o.data.materials]} "
          f"three-local x {lo[0]:+.4f}..{hi[0]:+.4f} y {lo[1]:+.4f}..{hi[1]:+.4f} z {lo[2]:+.4f}..{hi[2]:+.4f}")
print(f"ALL        three-local x {alllo[0]:+.4f}..{allhi[0]:+.4f} y {alllo[1]:+.4f}..{allhi[1]:+.4f} z {alllo[2]:+.4f}..{allhi[2]:+.4f}")
print("triangles:", tri_count())
for o in (frame, backboard, stand):
    bmc = bmesh.new()
    bmc.from_mesh(o.data)
    print(f"{o.name}: non-manifold edges = {sum(1 for e in bmc.edges if len(e.link_faces) != 2)}")
    bmc.free()

# resting contact after the site's tilt
def tilted(o):
    return [(T(v.co), tilt(T(v.co)[1], T(v.co)[2])) for v in o.data.vertices]


tf = tilted(frame)
low = min(tf, key=lambda t: t[1][0])
print(f"Frame lowest point after tilt: y_w {low[1][0]:+.5f} z_w {low[1][1]:+.5f} (local y {low[0][1]:+.4f} z {low[0][2]:+.4f})")
fz = [t[1][1] for t in tf if t[1][0] < SHELF_YW + 0.0006]
print(f"Frame points within 0.6 mm of the shelf: z_w {min(fz):+.5f}..{max(fz):+.5f}")
ts = tilted(stand)
lows = min(t[1][0] for t in ts)
foot = [t for t in ts if t[1][0] < lows + 1e-4]
print(f"Stand foot after tilt: y_w {lows:+.5f}; foot z_w {min(t[1][1] for t in foot):+.5f}..{max(t[1][1] for t in foot):+.5f}, "
      f"x {min(t[0][0] for t in foot):+.4f}..{max(t[0][0] for t in foot):+.4f}")
print(f"Stand rearmost z_w {min(t[1][1] for t in ts):+.5f} (back panel at {BACK_ZW}, limit -0.085)")
for o in (backboard, glass, picture):
    tt = tilted(o)
    print(f"{o.name:10s} after tilt: y_w min {min(t[1][0] for t in tt):+.5f}, z_w min {min(t[1][1] for t in tt):+.5f}")
print("Picture loops (three-local x, y, z) -> Blender uv:")
uvl = picture.data.uv_layers[0]
for li, lp in enumerate(picture.data.loops):
    x, y, z = T(picture.data.vertices[lp.vertex_index].co)
    print(f"   ({x:+.3f}, {y:+.3f}, {z:+.4f}) -> uv ({uvl.data[li].uv[0]:.3f}, {uvl.data[li].uv[1]:.3f})")
print("Picture normal (Blender):", tuple(round(c, 3) for c in picture.data.polygons[0].normal))
print("=" * 70)


# ================================================================ previews (temporary scene items, removed before export)
def preview_nf(path, **kw):
    """common.preview, but framing ignores objects tagged 'noframe' (the preview shelf)."""
    import common
    src = open(common.__file__).read()
    src = src[src.index("def preview("):src.index("def export_glb(")]
    src = src.replace("def preview(", "def _pv(").replace(
        'objs = [o for o in s.objects if o.type == "MESH"]',
        'objs = [o for o in s.objects if o.type == "MESH" and not o.get("noframe")]')
    ns = dict(common.__dict__)
    exec(src, ns)
    vs = bpy.context.scene.view_settings
    vs.view_transform = "Standard"     # closer to the site's sRGB output than AgX
    vs.exposure = float(os.environ.get("EXPOSURE", "-1.4"))
    ns["_pv"](path, **kw)


def canvas_image():
    """The site's Photo canvas (300 x 220), 4x supersampled, as a Blender image."""
    W, H, SS = 300, 220, 4
    xs = (np.arange(W * SS) + 0.5) / SS
    ys = (np.arange(H * SS) + 0.5) / SS
    X, Y = np.meshgrid(xs, ys)
    hexf = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    stops = [(0, hexf("#1b2a63")), (0.55, hexf("#33478f")), (0.56, hexf("#3cae63")), (1, hexf("#2a8a4f"))]
    t = Y / H
    img = np.zeros((H * SS, W * SS, 3))
    for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
        m = (t >= t0) & (t <= t1)
        f = ((t - t0) / (t1 - t0))[..., None]
        img[m] = (c0 + (c1 - c0) * f)[m]
    def over(mask, a):
        img[mask] = img[mask] * (1 - a) + a
    for px in (40, 260):
        over((X >= px - 3) & (X <= px + 3) & (Y >= 20) & (Y <= 80), 0.9)
        over((X - px) ** 2 + (Y - 20) ** 2 <= 144, 0.9)
    outer = (X >= 98.5) & (X <= 201.5) & (Y >= 148.5) & (Y <= 221.5)
    inner = (X > 101.5) & (X < 198.5) & (Y > 151.5) & (Y < 218.5)
    over(outer & ~inner, 0.7)
    img = img.reshape(H, SS, W, SS, 3).mean(axis=(1, 3))
    rgba = np.ones((H, W, 4), np.float32)
    rgba[..., :3] = img[::-1]          # Blender rows start at the bottom
    im = bpy.data.images.new("CanvasPreview", W, H, alpha=True)
    im.pixels.foreach_set(rgba.ravel())
    return im


def set_picture_image(im):
    nt = M_PIC.node_tree
    for n in [n for n in nt.nodes if n.type == "TEX_IMAGE"]:
        nt.nodes.remove(n)
    if im is None:
        return
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = im
    nt.links.new(tex.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])


def add_grain():
    """Preview-only walnut grain along UV u (the site adds its own grain texture the same way)."""
    nt = M_WOOD.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "Y"
    wave.inputs["Scale"].default_value = 70
    wave.inputs["Distortion"].default_value = 2.2
    wave.inputs["Detail"].default_value = 4
    wave.inputs["Detail Scale"].default_value = 1.6
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (*srgb("#3d2a1b"), 1)
    ramp.color_ramp.elements[1].color = (*srgb("#563d29"), 1)
    nt.links.new(tc.outputs["UV"], wave.inputs["Vector"])
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])
    return [tc, wave, ramp]


def staging(shelf, back_panel, shelf_x=(-0.36, 0.36), back_x=(-0.36, 0.36)):
    objs = []
    e = bpy.data.objects.new("TiltPreview", None)
    bpy.context.collection.objects.link(e)
    e.rotation_euler = (TH, 0, 0)
    for o in FRAME_OBJS:
        o.parent = e
    objs.append(e)
    if shelf:
        m = material("PreviewOak", srgb("#6e4c31"), 0.0, 0.45)
        bm = bmesh.new()
        box_bm(bm, (shelf_x[0], SHELF_YW - 0.035, BACK_ZW), (shelf_x[1], SHELF_YW, 0.27))
        ob = obj_from_bmesh(bm, "PreviewShelf", m, smooth=False)
        ob["noframe"] = True
        objs.append(ob)
    if back_panel:
        m = material("PreviewBacking", srgb("#3b2819"), 0.0, 0.7)
        bm = bmesh.new()
        box_bm(bm, (back_x[0], SHELF_YW - 0.035, BACK_ZW - 0.02), (back_x[1], 0.25, BACK_ZW))
        ob = obj_from_bmesh(bm, "PreviewBack", m, smooth=False)
        ob["noframe"] = True
        objs.append(ob)
    bpy.context.view_layer.update()
    return objs


def unstage(objs):
    for o in FRAME_OBJS:
        o.parent = None
    for o in objs:
        if o.type == "MESH":
            mats = list(o.data.materials)
            me_ = o.data
            bpy.data.objects.remove(o)
            bpy.data.meshes.remove(me_)
            for m in mats:
                bpy.data.materials.remove(m)
        else:
            bpy.data.objects.remove(o)
    bpy.context.view_layer.update()
    for o in FRAME_OBJS:
        assert o.matrix_world == Matrix.Identity(4), o.name


VIEWS = os.environ.get("VIEWS", "grid,front,34,side,back,corner").split(",")
if os.environ.get("PREVIEW", "1") == "1":
    cfg = {  # name: (tilt+shelf, back panel, preview kwargs)
        "front": (False, False, dict(elev=0, azim=0, dist_scale=1.4)),
        "grid": (False, False, dict(elev=0, azim=0, dist_scale=1.4)),
        "34": (True, False, dict(elev=16, azim=34, dist_scale=1.35)),
        "side": (True, True, dict(elev=-5, azim=90, dist_scale=0.75, target=Vector(B(0.0, -0.10, -0.02)))),
        "back": (True, False, dict(elev=20, azim=150, dist_scale=1.35)),
        "corner": (False, False, dict(elev=22, azim=32, dist_scale=0.3, target=Vector(B(0.155, 0.115, 0.004)))),
    }
    canvas = canvas_image()
    grid = bpy.data.images.new("UVGrid", 1024, 1024)
    grid.generated_type = "COLOR_GRID"
    grain = add_grain()
    for vname in VIEWS:
        st, bp, kw = cfg[vname]
        set_picture_image(grid if vname == "grid" else canvas)
        ext = dict(shelf_x=(-0.36, 0.19), back_x=(-0.36, 0.0)) if vname == "side" else {}
        objs = staging(st, bp, **ext) if (st or bp) else []
        preview_nf(os.path.join(OUTD, f"{TAG}_{vname}.png"), **kw)
        if objs:
            unstage(objs)
    # restore the plain materials: nothing preview-only is exported
    set_picture_image(None)
    for n in grain:
        M_WOOD.node_tree.nodes.remove(n)
    bpy.data.images.remove(canvas)
    bpy.data.images.remove(grid)

# ================================================================ export + re-import check
for o in list(bpy.context.scene.objects):
    if o.type != "MESH":
        bpy.data.objects.remove(o)
assert sorted(o.name for o in bpy.context.scene.objects) == sorted(o.name for o in FRAME_OBJS)
assert not [i for i in bpy.data.images if i.type == "IMAGE"], [i.name for i in bpy.data.images]
export_glb(GLB, texcoords=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)
print("=" * 70)
print("re-import of", GLB, os.path.getsize(GLB), "bytes")
tot = 0
for o in sorted(bpy.context.scene.objects, key=lambda o: o.name):
    if o.type != "MESH":
        continue
    o.data.calc_loop_triangles()
    tot += len(o.data.loop_triangles)
    ws = [o.matrix_world @ v.co for v in o.data.vertices]
    lo = [min(w[i] for w in ws) for i in range(3)]
    hi = [max(w[i] for w in ws) for i in range(3)]
    loc = o.matrix_world.translation
    print(f"  node {o.name:10s} loc three ({loc.x:+.4f}, {loc.z:+.4f}, {-loc.y:+.4f})  "
          f"bbox three x {lo[0]:+.4f}..{hi[0]:+.4f}  y {lo[2]:+.4f}..{hi[2]:+.4f}  z {-hi[1]:+.4f}..{-lo[1]:+.4f}  "
          f"tris {len(o.data.loop_triangles)}  mats {[m.name for m in o.data.materials]}  uv layers {len(o.data.uv_layers)}")
print("  total triangles:", tot)
fr = bpy.data.objects.get("Frame")
if fr:   # custom normals survived? arcs smooth (corner != face normal), mitres split
    me_ = fr.data
    cn = [Vector(c.vector) for c in me_.corner_normals]
    dots = [cn[li].dot(p.normal) for p in me_.polygons for li in p.loop_indices]
    by_v = {}
    for li, lp in enumerate(me_.loops):
        by_v.setdefault(lp.vertex_index, set()).add(tuple(round(c, 3) for c in cn[li]))
    w45 = 0.004 - 0.004 * math.cos(math.pi / 4)   # outer-roll point at 45 deg
    crown = [vi for vi, v in enumerate(me_.vertices) if abs(v.co.x - (HX - w45)) < 1e-4 and abs(v.co.z - (HY - w45)) < 1e-4]
    print(f"  Frame corner normals vs face normals: min dot {min(dots):.4f}, mean {sum(dots) / len(dots):.4f}, "
          f"smooth corners {sum(1 for d in dots if d < 0.99999)}/{len(dots)}")
    for vi in crown:
        print(f"  mitre vertex {tuple(round(c, 4) for c in me_.vertices[vi].co)}: distinct normals {sorted(by_v[vi])}")
pic = bpy.data.objects.get("Picture")
if pic:
    uvl = pic.data.uv_layers.active
    for lp in pic.data.loops:
        co = pic.matrix_world @ pic.data.vertices[lp.vertex_index].co
        u, v = uvl.data[lp.index].uv
        print(f"  Picture three ({co.x:+.3f}, {co.z:+.3f}, {-co.y:+.4f}) -> Blender uv ({u:.3f}, {v:.3f}) = glTF uv ({u:.3f}, {1 - v:.3f})")
# glTF material flags straight from the JSON chunk
with open(GLB, "rb") as fh:
    data = fh.read()
jlen = struct.unpack_from("<I", data, 12)[0]
gj = json.loads(data[20:20 + jlen])
for m in gj.get("materials", []):
    pbr = m.get("pbrMetallicRoughness", {})
    print(f"  material {m['name']:10s} alphaMode {m.get('alphaMode', 'OPAQUE'):6s} doubleSided {m.get('doubleSided', False)} "
          f"baseColor {[round(c, 3) for c in pbr.get('baseColorFactor', [1, 1, 1, 1])]} "
          f"metal {pbr.get('metallicFactor', 1)} rough {pbr.get('roughnessFactor', 1)}")
print("  extensions:", gj.get("extensionsUsed"), " images:", len(gj.get("images", [])))
print("=" * 70)
