"""Walnut glass-door trophy cabinet (replaces the code-drawn carcass, shelves, plaques, LED and doors
of `TrophyCabinet` in src/components/clubhouse/TrophyCabinet.tsx).

Trophies, match ball + stand, scarf, PROJECTS sign, point light and glow cones stay in the site.

Blender Z-up, metres. Origin = the cabinet group origin inside its Hotspot: floor level, centred in
width and depth. A three.js point (tx, ty, tz) is Blender (tx, -tz, ty); Blender -Y is the front (three +Z).
All dimensions below are written in three.js coordinates and converted when verts are created.

Nodes: Carcass, Backing, Shelves, LEDChannel, LED, Hardware, Hinges, DoorLeft, DoorRight, Plaque0..4.
DoorLeft / DoorRight origins sit exactly on their hinge axes; Plaque origins sit at the plaque centres.

Env: PREVIEW=0 skips renders; VIEWS=comma list (three34,front,plaques,open,hinge,base,staged); TAG suffix;
     EXPO exposure for the studio previews.
"""
import sys, os, math
WD = "/private/tmp/claude-501/s/511598467265/scratchpad/blender"
sys.path.append(WD)
from common import *
from mathutils import Vector, Matrix

OUTD = os.path.join(WD, "out", "agent-cabinet")
os.makedirs(OUTD, exist_ok=True)
GLB = os.path.join(OUTD, "cabinet.glb")
HERE = os.path.dirname(os.path.abspath(__file__))

reset()


def T(x, y, z):
    """three.js point -> Blender point."""
    return (x, -z, y)


# ---------------------------------------------------------------- materials
M = {}
M["Walnut"] = material("Walnut", srgb("#5a3b24"), 0.0, 0.4)
M["Backing"] = material("Backing", srgb("#0e1838"), 0.0, 0.9)
M["Aluminium"] = material("Aluminium", srgb("#c5cbd5"), 0.9, 0.3)
M["DoorFrame"] = material("DoorFrame", srgb("#aeb6c4"), 1.0, 0.35)
M["Brass"] = material("Brass", srgb("#c9a55a"), 1.0, 0.35)
M["LED"] = material("LED", srgb("#ffe7bd"), 0.0, 0.5)
_b = M["LED"].node_tree.nodes["Principled BSDF"]
_b.inputs["Emission Color"].default_value = (*srgb("#ffe7bd"), 1.0)
_b.inputs["Emission Strength"].default_value = 4.0
M["ShelfGlass"] = material("ShelfGlass", srgb("#dfe8f5"), 0.0, 0.05)
M["Glass"] = material("Glass", srgb("#e8f0ff"), 0.0, 0.02)
for _n, _a in (("ShelfGlass", 0.4), ("Glass", 0.12)):
    _m = M[_n]
    _m.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = _a
    try:
        _m.surface_render_method = "BLENDED"
    except Exception:
        _m.blend_method = "BLEND"

for _m in M.values():
    _m.use_backface_culling = True   # every mesh is closed: export single-sided

# ---------------------------------------------------------------- dimensions (three.js)
SX_IN, SX_OUT = 0.715, 0.785        # side inner / outer face
ZB, ZF = -0.25, 0.25                # back / front of the case
Y_FLOOR, Y_CEIL, Y_TOP = 0.40, 2.16, 2.25
REB_W, REB_Z = 0.016, 0.234         # rebate in each side's front inner edge (door swing clearance)
HINGE_Y, HINGE_Z = 1.3, 0.24
BACK_ZF = -0.226                    # front face of the navy back boards
SHELVES = [(1.1725, 1.1975), (0.7525, 0.7775)]   # upper (SHELF_Y 1.2), lower (LOWER_SHELF_Y 0.78)
SHELF_X, SHELF_ZB, SHELF_ZF = 0.71, -0.22, 0.22
SLOTS = [-0.52, -0.26, 0.0, 0.26, 0.52]
PLAQ_W, PLAQ_H, PLAQ_D = 0.13, 0.03, 0.005
PLAQ_Y, PLAQ_Z = 1.154, 0.21        # plaque centre (front face z = 0.2125)
RAIL = dict(y0=1.1365, y1=1.1715, z0=0.186, z1=PLAQ_Z - PLAQ_D / 2)
# doors: u = distance from the hinge axis toward the centre
D_U0, D_U1, D_Y0, D_Y1 = 0.002, 0.712, 0.405, 2.155
D_Z0, D_Z1, D_FW = 0.23, 0.25, 0.017
NOTCH_U, NOTCH_H = 0.0065, 0.033    # hinge-edge notch clearing the pivot barrels
BARREL_R, BARREL_H = 0.005, 0.036


# ---------------------------------------------------------------- bmesh helpers (three.js extents)
def bm_box(bm, x0, x1, y0, y1, z0, z1):
    lo, hi = (x0, -z1, y0), (x1, -z0, y1)
    (a, b, c), (d, e, f) = lo, hi
    v = [bm.verts.new(p) for p in [(a, b, c), (d, b, c), (d, e, c), (a, e, c),
                                   (a, b, f), (d, b, f), (d, e, f), (a, e, f)]]
    for q in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        bm.faces.new([v[i] for i in q])


def bm_prism(bm, poly, axis, a0, a1):
    """Extrude a polygon along a three.js axis. poly is in the other two axes, in order
    (y, z) for axis x, (x, z) for axis y, (x, y) for axis z."""
    def p3(p, a):
        if axis == "x":
            return T(a, p[0], p[1])
        if axis == "y":
            return T(p[0], a, p[1])
        return T(p[0], p[1], a)
    A = [bm.verts.new(p3(p, a0)) for p in poly]
    B = [bm.verts.new(p3(p, a1)) for p in poly]
    n = len(poly)
    bm.faces.new(A)
    bm.faces.new(B[::-1])
    for i in range(n):
        bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))


def bm_cyl(bm, axis, c, r, L, seg):
    """Capped cylinder along a three.js axis, centred at three.js point c."""
    R = {"x": Matrix.Rotation(math.pi / 2, 4, "Y"), "y": Matrix.Identity(4),
         "z": Matrix.Rotation(math.pi / 2, 4, "X")}[axis]
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=L,
                          matrix=Matrix.Translation(T(*c)) @ R)


def rrect(cx, cz, hx, hz, r, seg):
    pts = []
    for k, (sx, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        ox, oz = cx + sx * (hx - r), cz + sz * (hz - r)
        for i in range(seg + 1):
            a = math.pi / 2 * (k + i / seg)
            pts.append((ox + r * math.cos(a), oz + r * math.sin(a)))
    return pts


def bm_loft(bm, prof, fs, ff, fb, hx0=SX_OUT, zf0=ZF, zb0=ZB, rc=0.0015, cseg=3):
    """Moulding: rounded-rectangle rings through (y, o); o = front projection, sides o*fs, back o*fb."""
    rings = []
    for y, o in prof:
        hx, zf, zb = hx0 + o * fs, zf0 + o * ff, zb0 - o * fb
        pts = rrect(0.0, (zf + zb) / 2, hx, (zf - zb) / 2, rc, cseg)
        rings.append([bm.verts.new(T(x, y, z)) for x, z in pts])
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1][::-1])


def cove(y0, o0, y1, o1, n):
    """Concave quarter: vertical at (y0, o0), horizontal at (y1, o1), o1 > o0."""
    return [(y0 + (y1 - y0) * math.sin(t), o0 + (o1 - o0) * (1 - math.cos(t)))
            for t in (math.pi / 2 * i / n for i in range(n + 1))]


def roundover(y0, o0, y1, o1, n):
    """Convex quarter: vertical at (y0, o0), horizontal at (y1, o1), o1 < o0."""
    return [(y0 + (y1 - y0) * math.sin(t), o1 + (o0 - o1) * math.cos(t))
            for t in (math.pi / 2 * i / n for i in range(n + 1))]


def ovolo(y0, o0, y1, o1, n):
    """Convex quarter: horizontal at (y0, o0), vertical at (y1, o1), o1 > o0."""
    return [(y0 + (y1 - y0) * (1 - math.cos(t)), o0 + (o1 - o0) * math.sin(t))
            for t in (math.pi / 2 * i / n for i in range(n + 1))]


def dedup(prof):
    out = []
    for p in prof:
        if not out or abs(p[0] - out[-1][0]) > 1e-7 or abs(p[1] - out[-1][1]) > 1e-7:
            out.append(p)
    return out


# ---------------------------------------------------------------- object helpers
def uv_box(ob, grain, alt=None):
    """Per-face box projection in metres (three.js axes). u runs along `grain`; faces whose normal is
    the grain axis (end grain) use `alt` as their u axis."""
    alt = alt or {"x": "z", "y": "z", "z": "x"}[grain]
    me = ob.data
    uvl = me.uv_layers[0] if me.uv_layers else me.uv_layers.new(name="UVMap")
    gi, ai = "xyz".index(grain), "xyz".index(alt)
    for p in me.polygons:
        n = p.normal
        n3 = (n.x, n.z, -n.y)
        ax = max(range(3), key=lambda i: abs(n3[i]))
        ui = gi if ax != gi else ai
        vi = [i for i in range(3) if i not in (ax, ui)][0]
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            c3 = (c.x, c.z, -c.y)
            uvl.data[li].uv = (c3[ui], c3[vi])


def make(bm, name, mat, bevel=0.0, segs=2, harden=True, sharp=None, grain=None, angle=30):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bmesh(bm, name, M[mat])
    if bevel:
        b = ob.modifiers.new("Bevel", "BEVEL")
        b.width = bevel
        b.segments = segs
        b.limit_method = "ANGLE"
        b.angle_limit = math.radians(angle)
        b.harden_normals = harden
        apply_modifiers(ob)
    for p in ob.data.polygons:
        p.use_smooth = True
    if sharp:
        ob.data.set_sharp_from_angle(angle=math.radians(sharp))
    if grain:
        uv_box(ob, grain)
    return ob


def join(objs, name):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    return ob


def set_origin(ob, p3):
    """Move the object origin to three.js point p3 without moving the geometry."""
    loc = Vector(T(*p3))
    ob.data.transform(Matrix.Translation(-loc))
    ob.location = loc


# ================================================================ 1. carcass (Walnut)
carcass = []

# sides: L-section (rebate in the front inner edge), y 0.40 .. 2.16, grain vertical
for s in (-1, 1):
    poly = [(SX_OUT, ZB), (SX_OUT, ZF), (SX_IN + REB_W, ZF), (SX_IN + REB_W, REB_Z), (SX_IN, REB_Z), (SX_IN, ZB)]
    bm = bmesh.new()
    bm_prism(bm, [(s * x, z) for x, z in poly], "y", Y_FLOOR, Y_CEIL)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    outer = [f for f in bm.faces if f.normal.x * s > 0.99 and abs(f.calc_center_median().x - s * SX_OUT) < 1e-6]
    assert len(outer) == 1
    # recessed panel on the outer face: 5.5 cm border, 6 mm deep, steep 3 mm wall
    bmesh.ops.inset_region(bm, faces=outer, thickness=0.052, depth=0.0, use_even_offset=True)       # flat border
    bmesh.ops.inset_region(bm, faces=outer, thickness=0.003, depth=-0.006, use_even_offset=True)    # steep wall
    carcass.append(make(bm, f"Side{s}", "Walnut", bevel=0.0025, grain="y"))

# toe-kick: set back 0.03 at the front and both ends
bm = bmesh.new()
bm_box(bm, -(SX_OUT - 0.03), SX_OUT - 0.03, 0.0, 0.06, ZB, ZF - 0.03)
carcass.append(make(bm, "ToeKick", "Walnut", bevel=0.002, grain="x"))

# base cupboard
bm = bmesh.new()
bm_box(bm, -SX_OUT, SX_OUT, 0.06, 0.36, ZB, ZF)
carcass.append(make(bm, "BaseBox", "Walnut", bevel=0.0025, grain="x"))

# base moulding: chamfer, cove, fillet, band, round-over; its top is the inner floor (y 0.40)
prof = [(0.360, 0.001), (0.361, 0.002), (0.363, 0.002)]
prof += cove(0.363, 0.002, 0.371, 0.009, 5)
prof += [(0.372, 0.012)]
prof += roundover(0.394, 0.012, Y_FLOOR, 0.006, 4)
bm = bmesh.new()
bm_loft(bm, dedup(prof), fs=0.8, ff=1.0, fb=0.0)
carcass.append(make(bm, "BaseMoulding", "Walnut", harden=False, sharp=35, grain="x"))

# cornice: bottom fillet, ovolo bead, cove, fillet step, corona band with a rounded top edge
prof = [(Y_CEIL, 0.0025), (Y_CEIL + 0.0015, 0.004), (2.170, 0.004)]
prof += ovolo(2.170, 0.004, 2.177, 0.0105, 4)
prof += [(2.181, 0.0105)]
prof += cove(2.181, 0.0105, 2.212, 0.027, 7)
prof += [(2.2135, 0.030)]
prof += roundover(2.242, 0.030, Y_TOP, 0.022, 5)
bm = bmesh.new()
bm_loft(bm, dedup(prof), fs=0.5, ff=1.0, fb=0.0)
carcass.append(make(bm, "Cornice", "Walnut", harden=False, sharp=35, grain="x"))

# drawer fronts (slightly proud, rounded edges)
for s in (-1, 1):
    bm = bmesh.new()
    xs = sorted((s * 0.004, s * 0.765))
    bm_box(bm, xs[0], xs[1], 0.082, 0.338, ZF, ZF + 0.012)
    carcass.append(make(bm, f"Drawer{s}", "Walnut", bevel=0.004, segs=3, grain="x"))

# plaque rail under the front edge of the upper shelf
bm = bmesh.new()
bm_box(bm, -SX_IN, SX_IN, RAIL["y0"], RAIL["y1"], RAIL["z0"], RAIL["z1"])
carcass.append(make(bm, "Rail", "Walnut", bevel=0.0015, grain="x"))

CARCASS = join(carcass, "Carcass")

# ================================================================ 2. backing: vertical navy boards (V-grooves)
NB = 8
bw = 2 * SX_IN / NB
backs = []
for i in range(NB):
    bm = bmesh.new()
    bm_box(bm, -SX_IN + i * bw, -SX_IN + (i + 1) * bw, Y_FLOOR, Y_CEIL, ZB, BACK_ZF)
    backs.append(make(bm, f"Board{i}", "Backing", bevel=0.002, segs=1, grain="y"))
BACKING = join(backs, "Backing")

# ================================================================ 3. glass shelves
sh = []
for y0, y1 in SHELVES:
    bm = bmesh.new()
    bm_box(bm, -SHELF_X, SHELF_X, y0, y1, SHELF_ZB, SHELF_ZF)
    sh.append(make(bm, f"Shelf{y0}", "ShelfGlass", bevel=0.0015, segs=2))
SHELVES_OB = join(sh, "Shelves")

# ================================================================ 4. LED channel + LED
CH = dict(x=0.70, y0=2.140, y1=Y_CEIL, z0=0.157, z1=0.183, t=0.0015, cav=2.1465)
bm = bmesh.new()
poly = [(CH["y1"], CH["z0"]), (CH["y0"], CH["z0"]), (CH["y0"], CH["z0"] + CH["t"]),
        (CH["cav"], CH["z0"] + CH["t"]), (CH["cav"], CH["z1"] - CH["t"]), (CH["y0"], CH["z1"] - CH["t"]),
        (CH["y0"], CH["z1"]), (CH["y1"], CH["z1"])]
bm_prism(bm, poly, "x", -CH["x"], CH["x"])
for s in (-1, 1):  # end caps
    xs = sorted((s * CH["x"], s * (CH["x"] + 0.003)))
    bm_box(bm, xs[0], xs[1], CH["y0"], CH["y1"], CH["z0"], CH["z1"])
CHANNEL = make(bm, "LEDChannel", "Aluminium", bevel=0.0004, segs=1)

# opal dome diffuser: strip top at 2.146, dome protrudes 6 mm below the channel lips to y 2.134
prof = [(2.146, 0.16), (2.146, 0.18), (2.141, 0.18)]
prof += [(2.141 - 0.007 * math.sin(t), 0.17 + 0.01 * math.cos(t)) for t in (math.pi * i / 10 for i in range(1, 10))]
prof += [(2.141, 0.16)]
bm = bmesh.new()
bm_prism(bm, prof, "x", -0.69, 0.69)
LED = make(bm, "LED", "LED", harden=False, sharp=40)

# ================================================================ 5. brass hardware: shelf pins + drawer pulls
hw = []
bm = bmesh.new()
for y0, _ in SHELVES:
    for s in (-1, 1):
        for z in (-0.16, 0.15):
            bm_cyl(bm, "x", (s * (SX_IN - 0.0075), y0 - 0.0032, z), 0.003, 0.015, 10)      # pin
            bm_cyl(bm, "x", (s * (SX_IN - 0.001), y0 - 0.0032, z), 0.0048, 0.002, 12)      # sleeve
hw.append(make(bm, "Pins", "Brass", harden=False, sharp=40))
for s in (-1, 1):
    cx = s * 0.3845
    bm = bmesh.new()
    bm_cyl(bm, "x", (cx, 0.21, ZF + 0.012 + 0.023), 0.0055, 0.20, 16)                     # bar
    for dx in (-0.075, 0.075):
        bm_cyl(bm, "z", (cx + dx, 0.21, ZF + 0.012 + 0.0115), 0.0038, 0.023, 12)          # standoffs
    hw.append(make(bm, f"Pull{s}", "Brass", bevel=0.0012, segs=2, harden=False, sharp=35))
HARDWARE = join(hw, "Hardware")

# ================================================================ 6. pivot hinges (static): barrel on the axis + leaf in the rebate
hg = []
for s in (-1, 1):
    for y0, y1 in ((Y_FLOOR, Y_FLOOR + BARREL_H), (Y_CEIL - BARREL_H, Y_CEIL)):
        bm = bmesh.new()
        bm_cyl(bm, "y", (s * SX_IN, (y0 + y1) / 2, HINGE_Z), BARREL_R, y1 - y0, 16)
        hg.append(make(bm, "Barrel", "DoorFrame", bevel=0.0008, segs=2, harden=False, sharp=35))
        bm = bmesh.new()
        xs = sorted((s * (SX_IN + 0.0015), s * (SX_IN + REB_W - 0.0015)))
        bm_box(bm, xs[0], xs[1], y0 + 0.003, y1 - 0.003, REB_Z + 0.0002, REB_Z + 0.0032)
        hg.append(make(bm, "Leaf", "DoorFrame", bevel=0.0006, segs=1))
HINGES = join(hg, "Hinges")


# ================================================================ 7. doors (origin on the hinge axis)
def door(s, name):
    hx = s * SX_IN
    X = lambda u: hx - s * u          # u: distance from the hinge toward the centre
    U0, U1, Y0, Y1, FW = D_U0, D_U1, D_Y0, D_Y1, D_FW
    ND, NH = NOTCH_U - U0, NOTCH_H
    pieces = [
        [(U0 + ND, Y0), (U1, Y0), (U1 - FW, Y0 + FW), (U0 + FW, Y0 + FW), (U0 + ND, Y0 + ND)],          # bottom rail
        [(U0 + ND, Y1), (U0 + ND, Y1 - ND), (U0 + FW, Y1 - FW), (U1 - FW, Y1 - FW), (U1, Y1)],          # top rail
        [(U0 + ND, Y0 + ND), (U0 + FW, Y0 + FW), (U0 + FW, Y1 - FW), (U0 + ND, Y1 - ND),
         (U0 + ND, Y1 - NH), (U0, Y1 - NH), (U0, Y0 + NH), (U0 + ND, Y0 + NH)],                        # hinge stile (notched)
        [(U1, Y0), (U1, Y1), (U1 - FW, Y1 - FW), (U1 - FW, Y0 + FW)],                                  # free stile
    ]
    parts = []
    bm = bmesh.new()
    for pc in pieces:
        bm_prism(bm, [(X(u), y) for u, y in pc], "z", D_Z0, D_Z1)
    parts.append(make(bm, name + "Frame", "DoorFrame", bevel=0.0012, segs=2))
    # glass pane, 5 mm, its edges run 4 mm into the frame
    bm = bmesh.new()
    xs = sorted((X(U0 + FW - 0.004), X(U1 - FW + 0.004)))
    bm_box(bm, xs[0], xs[1], Y0 + FW - 0.004, Y1 - FW + 0.004, HINGE_Z - 0.0025, HINGE_Z + 0.0025)
    parts.append(make(bm, name + "Pane", "Glass", harden=False, sharp=30))
    # vertical bar pull on the free stile
    up = U1 - FW / 2
    bm = bmesh.new()
    bm_cyl(bm, "y", (X(up), 1.25, D_Z1 + 0.022), 0.005, 0.32, 16)
    for yy in (1.13, 1.37):
        bm_cyl(bm, "z", (X(up), yy, D_Z1 + 0.011), 0.0038, 0.022, 12)
    parts.append(make(bm, name + "Pull", "Brass", bevel=0.0012, segs=2, harden=False, sharp=35))
    ob = join(parts, name)
    set_origin(ob, (hx, HINGE_Y, HINGE_Z))
    return ob


DOOR_L = door(-1, "DoorLeft")
DOOR_R = door(1, "DoorRight")

# ================================================================ 8. plaques (origin at each plaque centre)
PLAQUES = []
for i, x in enumerate(SLOTS):
    bm = bmesh.new()
    bm_box(bm, x - PLAQ_W / 2, x + PLAQ_W / 2, PLAQ_Y - PLAQ_H / 2, PLAQ_Y + PLAQ_H / 2,
           PLAQ_Z - PLAQ_D / 2, PLAQ_Z + PLAQ_D / 2)
    ob = make(bm, f"Plaque{i}", "Brass", bevel=0.0008, segs=2)
    me = ob.data
    uvl = me.uv_layers.new(name="UVMap")
    for li, l in enumerate(me.loops):  # front-face projection: (0,0) bottom-left .. (1,1) top-right
        c = me.vertices[l.vertex_index].co
        uvl.data[li].uv = ((c.x - (x - PLAQ_W / 2)) / PLAQ_W, (c.z - (PLAQ_Y - PLAQ_H / 2)) / PLAQ_H)
    ob = join([ob], f"Plaque{i}")
    set_origin(ob, (x, PLAQ_Y, PLAQ_Z))
    PLAQUES.append(ob)

# ================================================================ door sweep check: no vertex inside a side (outside its rebate) or a barrel
def sweep_check():
    for ob, s in ((DOOR_L, -1), (DOOR_R, 1)):
        vs = [v.co.copy() for v in ob.data.vertices]
        bad, closest = 0, 9.0
        for k in range(39):
            R = Matrix.Rotation(s * 1.9 * k / 38, 4, "Z")
            for v in vs:
                w = ob.location + R @ v
                x, y3, z3 = w.x, w.z, -w.y
                ax = s * x
                if SX_IN + 1e-5 < ax < SX_OUT and ZB < z3 < ZF - 1e-5 and Y_FLOOR < y3 < Y_CEIL:
                    if not (ax < SX_IN + REB_W and z3 > REB_Z):
                        bad += 1
                if y3 < Y_FLOOR + BARREL_H or y3 > Y_CEIL - BARREL_H:
                    r = math.hypot(x - s * SX_IN, z3 - HINGE_Z)
                    closest = min(closest, r)
                    if r < BARREL_R:
                        bad += 1
        print(f"{ob.name}: sweep 0..1.9 rad, vertices inside a side or barrel = {bad}; "
              f"closest vertex to the pivot axis at barrel heights = {closest * 1000:.2f} mm (barrel r {BARREL_R * 1000:.1f})")


sweep_check()

# ================================================================ checks
bpy.context.view_layer.update()
print("=" * 78)
for o in sorted([o for o in bpy.context.scene.objects if o.type == "MESH"], key=lambda o: o.name):
    me = o.data
    cs = [o.matrix_world @ v.co for v in me.vertices]
    lo = [min(c[i] for c in cs) for i in range(3)]
    hi = [max(c[i] for c in cs) for i in range(3)]
    me.calc_loop_triangles()
    bmc = bmesh.new()
    bmc.from_mesh(me)
    bad = sum(1 for e in bmc.edges if len(e.link_faces) != 2)
    bmc.free()
    L = o.location
    print(f"{o.name:10s} tris={len(me.loop_triangles):5d} open={bad:3d} mats={[m.name for m in me.materials]} "
          f"uv={len(me.uv_layers)} loc3=({L.x:+.4f},{L.z:+.4f},{-L.y:+.4f}) | three x {lo[0]:+.4f}..{hi[0]:+.4f} "
          f"y {lo[2]:.4f}..{hi[2]:.4f} z {-hi[1]:+.4f}..{-lo[1]:+.4f}")
print("triangles:", tri_count())
for i, p in enumerate(PLAQUES):
    me = p.data
    uvl = me.uv_layers[0]
    # top-left corner of the front face must be (0, 1)
    best = None
    for poly in me.polygons:
        if poly.normal.y < -0.99:
            for li in poly.loop_indices:
                c = me.vertices[me.loops[li].vertex_index].co
                if best is None or (c.x - c.z) < best[0]:
                    best = (c.x - c.z, tuple(round(t, 3) for t in uvl.data[li].uv))
    if i == 0:
        print("Plaque0 front top-left uv:", best[1])
print("=" * 78)

# ================================================================ export
if os.environ.get("EXPORT", "1") == "1":
    export_glb(GLB, texcoords=True)
if os.environ.get("RAW"):  # uncompressed copy, only to compare sizes / exact positions
    raw = os.path.join(HERE, "cabinet_raw.glb")
    for o in bpy.context.scene.objects:
        o.select_set(o.type == "MESH")
    bpy.ops.export_scene.gltf(filepath=raw, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=True, export_normals=True, export_cameras=False, export_lights=False,
                              export_meshopt_compression_enable=False)
    print("uncompressed copy", raw, os.path.getsize(raw), "bytes")


# ================================================================ previews
def grain(mat, hexc, dark=0.72, light=1.2):
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.5, 120.0, 1.0)   # stretched along u: grain lines run along u
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 1.0
    nz.inputs["Detail"].default_value = 6.0
    nz.inputs["Distortion"].default_value = 0.6
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    c = srgb(hexc)
    ramp.color_ramp.elements[0].color = (*[x * dark for x in c], 1)
    ramp.color_ramp.elements[1].color = (*[x * light for x in c], 1)
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[1].position = 0.65
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], nz.inputs["Vector"])
    nt.links.new(nz.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])


def staging():
    """Preview-only stand-ins (never exported): gold cups on the upper shelf, a ball on the lower one."""
    gold = material("ProxyGold", srgb("#d8b45a"), 1.0, 0.3)
    prof = [(0, 0), (0.075, 0), (0.075, 0.035), (0.05, 0.045), (0.05, 0.065), (0.016, 0.085), (0.014, 0.17),
            (0.03, 0.19), (0.085, 0.24), (0.1, 0.33), (0.094, 0.335), (0.02, 0.3), (0, 0.3)]
    k = 0.73
    for x in SLOTS:
        ob = lathe([(r * k, z * k) for r, z in prof], "ProxyCup", gold, 32)
        ob.location = T(x, SHELVES[0][1], 0.0)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=0.11,
                              matrix=Matrix.Translation(T(-0.34, SHELVES[1][1] + 0.15, 0.02)))
    obj_from_bmesh(bm, "ProxyBall", material("ProxyBall", srgb("#eef0f4"), 0.0, 0.5))


def glass_preview(mat, hexc, rough):
    """Preview-only glass: refracts for the camera, transparent to shadow rays (exported material stays alpha)."""
    nt = mat.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    g = nt.nodes.new("ShaderNodeBsdfGlass")
    g.inputs["Color"].default_value = (*srgb(hexc), 1)
    g.inputs["Roughness"].default_value = rough
    g.inputs["IOR"].default_value = 1.5
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    lp = nt.nodes.new("ShaderNodeLightPath")
    mx = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lp.outputs["Is Shadow Ray"], mx.inputs["Fac"])
    nt.links.new(g.outputs["BSDF"], mx.inputs[1])
    nt.links.new(tr.outputs["BSDF"], mx.inputs[2])
    nt.links.new(mx.outputs["Shader"], out.inputs["Surface"])


if os.environ.get("PREVIEW", "1") == "1":
    grain(M["Walnut"], "#5a3b24")
    glass_preview(M["Glass"], "#f4f8ff", 0.0)
    glass_preview(M["ShelfGlass"], "#dfe8f5", 0.02)
    bpy.context.scene.view_settings.exposure = float(os.environ.get("EXPO", "-1.0"))
    tag = os.environ.get("TAG", "")
    cfg = {
        "three34": dict(elev=12, azim=32, dist_scale=1.62),
        "front": dict(elev=3, azim=0, dist_scale=1.62),
        "plaques": dict(elev=8, azim=18, dist_scale=0.3, target=Vector(T(-0.26, 1.16, 0.21))),
        "open": dict(elev=28, azim=18, dist_scale=1.7),
        "hinge": dict(elev=-10, azim=40, dist_scale=0.12, target=Vector(T(-0.72, 2.15, 0.25))),
        "hingelo": dict(elev=25, azim=35, dist_scale=0.12, target=Vector(T(-0.72, 0.41, 0.25))),
        "base": dict(elev=10, azim=30, dist_scale=0.35, target=Vector(T(-0.45, 0.25, 0.25))),
        "cornice": dict(elev=8, azim=40, dist_scale=0.14, target=Vector(T(-0.78, 2.2, 0.26))),
        "staged": dict(elev=8, azim=20, dist_scale=1.62),
        "side": dict(elev=10, azim=72, dist_scale=1.0),
        "hingeup": dict(elev=-30, azim=30, dist_scale=0.1, target=Vector(T(-0.72, 2.14, 0.25))),
        "led": dict(elev=-12, azim=10, dist_scale=0.2, target=Vector(T(-0.3, 2.14, 0.2))),
        "hingeopen": dict(elev=55, azim=25, dist_scale=0.12, target=Vector(T(-0.72, 0.42, 0.25))),
    }
    views = [v for v in os.environ.get("VIEWS", "three34,front,plaques,open").split(",") if v]
    for v in views:
        if v in ("open", "hingeopen", "hingeup"):
            DOOR_L.rotation_euler.z, DOOR_R.rotation_euler.z = -1.9, 1.9
        if v == "staged":
            staging()
        if v in ("plaques",):
            DOOR_L.hide_render = DOOR_R.hide_render = True
        preview(os.path.join(OUTD, f"cabinet_{v}{tag}.png"), **cfg[v])
        DOOR_L.rotation_euler.z = DOOR_R.rotation_euler.z = 0.0
        DOOR_L.hide_render = DOOR_R.hide_render = False
        for o in [o for o in bpy.context.scene.objects if o.name.startswith("Proxy")]:
            bpy.data.objects.remove(o)

# ================================================================ re-import check (three.js coords)
if os.environ.get("EXPORT", "1") == "1":
    for path in (GLB,):
        reset()
        try:
            bpy.ops.import_scene.gltf(filepath=path)
        except Exception as ex:
            print("re-import failed:", ex)
            continue
        bpy.context.view_layer.update()
        print("=" * 78)
        print("RE-IMPORT", path, os.path.getsize(path), "bytes")
        tot = 0
        dg = bpy.context.evaluated_depsgraph_get()
        for o in sorted([o for o in bpy.context.scene.objects if o.type == "MESH"], key=lambda o: o.name):
            me = o.evaluated_get(dg).to_mesh()
            me.calc_loop_triangles()
            tot += len(me.loop_triangles)
            cs = [o.matrix_world @ v.co for v in me.vertices]
            lo = [min(c[i] for c in cs) for i in range(3)]
            hi = [max(c[i] for c in cs) for i in range(3)]
            L = o.matrix_world.translation
            print(f"node {o.name:10s} loc three ({L.x:+.4f}, {L.z:+.4f}, {-L.y:+.4f}) tris={len(me.loop_triangles):5d} "
                  f"mats={[m.name for m in o.data.materials]} uv={len(o.data.uv_layers)} | "
                  f"three x {lo[0]:+.4f}..{hi[0]:+.4f}  y {lo[2]:+.4f}..{hi[2]:+.4f}  z {-hi[1]:+.4f}..{-lo[1]:+.4f}")
            if o.name == "Shelves":
                ys = sorted({round(c.z, 5) for c in cs})
                print("   shelf vertex heights (three y):", [y for y in ys if y > 1.19 or 0.77 < y < 0.79 or 1.17 < y < 1.18 or 0.75 < y < 0.76])
        print("total triangles:", tot)
        print("=" * 78)
