"""Walnut glass-door trophy cabinet (replaces the code-drawn carcass, shelves, plaques, LED and doors
of `TrophyCabinet` in src/components/clubhouse/TrophyCabinet.tsx).

Trophies, match ball + stand, scarf, PROJECTS sign, point light and glow cones stay in the site.

Blender Z-up, metres. Origin = the cabinet group origin inside its Hotspot: floor level, centred in
width and depth. A three.js point (tx, ty, tz) is Blender (tx, -tz, ty); Blender -Y is the front (three +Z).
All dimensions below are written in three.js coordinates and converted when verts are created.

v3 (muse review: "cabinet lower shelves are dark/empty"): a glazed display case on a panelled cupboard. The
lower half is closed walnut (two raised-and-fielded cupboard doors over the drawers), a frieze rail carries the
brass plaques outside the glass, and the glass case above holds only the trophies, standing on a cream linen
deck (the old upper shelf height, SHELF_Y 1.2). The lower glass shelf, its scarf and the plaque rail are gone.

Nodes: Carcass, Backing, Deck, LEDChannel, LED, Hardware, Hinges, DoorLeft, DoorRight, Plaque0..4.
DoorLeft / DoorRight origins sit exactly on their hinge axes; Plaque origins sit at the plaque centres.
Each door is one mesh with three materials (DoorFrame, Glass, Brass), so three.js loads it as a group of
three meshes that swing together.

Cabinetmaking detail (v2): raised-and-fielded panels on the sides and base, shaker drawer fronts with a
moulded edge, a plinth moulding, a stepped cornice (bead, cyma, corona with a brass line, cyma recta, cap),
moulded steel door frames with a glazing groove (notched by boolean round the pivot barrels), door knuckles,
lathed brass bar pulls with rosettes, spoon shelf supports, bevelled brass plaques with domed screws.
Normals: bevels and profiles are modelled, then a Weighted Normal pass keeps the big faces flat.

UVs: "UVMap" (first) is per-face box projection in metres with the grain along u on the walnut and the navy
backing, and a 0..1 front projection on the plaques; "UVLight" (second) is a light-map atlas shared by the matte
objects (walnut, backing, deck: no overlaps, one 0..1 square); the metal, glass and LED parts, which the site lights
live, have it collapsed into a corner texel. Objects without a texture get UVMap = a copy of UVLight.
Re-bake the cabinet's light map after any change here: bake_cabinet.py (next to this script).

Export: meshopt, with the exponential position filter run at 16 bits instead of the exporter's 12 (12 bits put
the top of the cabinet on a ~2 mm grid and would melt the mouldings; 16 bits is ~0.12 mm and decodes the same).

Env: OUTD output folder (default blender/out/agent-cabinet); PREVIEW=0 skips renders;
     VIEWS=comma list (three34,front,plaques,open,hinge,base,staged,...); TAG suffix; EXPO exposure.
"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.append(os.path.dirname(os.path.dirname(HERE)))   # blender/ (common.py)
from common import *
from mathutils import Vector, Matrix

OUTD = os.environ.get("OUTD") or os.path.join(OUT, "agent-cabinet")
os.makedirs(OUTD, exist_ok=True)
GLB = os.path.join(OUTD, "cabinet.glb")

reset()


def T(x, y, z):
    """three.js point -> Blender point."""
    return (x, -z, y)


# ---------------------------------------------------------------- materials (names, colours, roughness, metalness fixed)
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
M["Deck"] = material("Deck", srgb("#e6dcc6"), 0.0, 0.9)    # cream linen the trophies stand on
M["Glass"] = material("Glass", srgb("#e8f0ff"), 0.0, 0.02)
for _n, _a in (("Glass", 0.12),):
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
HINGE_Z = 0.24
BACK_ZF = -0.226                    # front face of the navy back boards
# the glass case: its linen deck is the trophy shelf (SHELF_Y 1.2 in the site); the deck's front stays 8 mm
# behind the glass doors so they swing clear
DECK = dict(y0=1.1725, y1=1.1975, z0=BACK_ZF, z1=0.222)
# frieze rail under the case, flush with the front, carrying the plaques
FRIEZE = dict(y0=1.100, y1=1.178, z0=0.160, z1=ZF)
# the cupboard: two walnut doors, inset flush between the sides (2 mm reveals, 6 mm at the meeting stiles)
CUP = dict(y0=0.405, y1=1.096, u0=0.003, u1=0.712, z0=0.228, z1=ZF)
SLOTS = [-0.52, -0.26, 0.0, 0.26, 0.52]
PLAQ_W, PLAQ_H, PLAQ_D = 0.15, 0.034, 0.005
PLAQ_Y, PLAQ_Z = 1.139, ZF + 0.0025  # plaque centre, on the frieze (front face z = 0.255)
PLAQ_CH = 0.0012                    # 45-degree bevel round the plaque face
# doors: u = distance from the hinge axis toward the centre
D_U0, D_U1, D_Y0, D_Y1 = 0.002, 0.712, 1.183, 2.155
HINGE_Y = (D_Y0 + D_Y1) / 2
HB0 = D_Y0 - 0.005                  # foot of the lower pivot barrel: it stands on the frieze rail (FRIEZE y1)
D_Z0, D_Z1, D_FW = 0.23, 0.25, 0.017
NOTCH_U, NOTCH_H = 0.0065, 0.033    # hinge-edge notch clearing the pivot barrels
BARREL_R, BARREL_H = 0.005, 0.036
KNUCKLE_H = 0.028                   # door knuckle next to each barrel (turns on the axis)
GROOVE_W = 0.004                    # glazing groove depth into the frame (glass edge at w = D_FW - GROOVE_W)
DRAWER_Z1 = ZF + 0.012              # drawer front face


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


def bm_lathe(bm, prof, axis, c, seg):
    """Revolve (r, a) points about a three.js axis through three.js point c; a = offset along the axis.
    Points with r = 0 become poles; an end ring with r > 0 is capped."""
    def p3(r, a, phi):
        u, v = r * math.cos(phi), r * math.sin(phi)
        if axis == "x":
            return T(c[0] + a, c[1] + u, c[2] + v)
        if axis == "y":
            return T(c[0] + u, c[1] + a, c[2] + v)
        return T(c[0] + u, c[1] + v, c[2] + a)
    rings = []
    for r, a in prof:
        if r < 1e-9:
            rings.append([bm.verts.new(p3(0.0, a, 0.0))])
        else:
            rings.append([bm.verts.new(p3(r, a, math.tau * k / seg)) for k in range(seg)])
    for A, B in zip(rings, rings[1:]):
        if len(A) == 1 and len(B) == 1:
            continue
        if len(A) == 1:
            for k in range(seg):
                bm.faces.new((A[0], B[k], B[(k + 1) % seg]))
        elif len(B) == 1:
            for k in range(seg):
                bm.faces.new((A[k], A[(k + 1) % seg], B[0]))
        else:
            for k in range(seg):
                bm.faces.new((A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]))
    if len(rings[0]) > 1:
        bm.faces.new(rings[0])
    if len(rings[-1]) > 1:
        bm.faces.new(rings[-1][::-1])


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


def bm_frame(bm, ua, ub, ya, yb, prof, X):
    """Picture frame with mitred corners: a closed (w, z) section swept round the rectangle u ua..ub, y ya..yb
    (w = inward offset from the outer edge, z = three.js depth)."""
    rings = []
    for w, z in prof:
        corners = [(ua + w, ya + w), (ub - w, ya + w), (ub - w, yb - w), (ua + w, yb - w)]
        rings.append([bm.verts.new(T(X(u), y, z)) for u, y in corners])
    n = len(rings)
    for k in range(n):
        a, b = rings[k], rings[(k + 1) % n]
        for i in range(4):
            bm.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))


def arc(cx, cy, r, a0, a1, n):
    """Points on a circular arc (degrees), n segments."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * k / n)),
             cy + r * math.sin(math.radians(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]


def cove(y0, o0, y1, o1, n):
    """Concave quarter: vertical at (y0, o0), horizontal at (y1, o1), o1 > o0."""
    return [(y0 + (y1 - y0) * math.sin(t), o0 + (o1 - o0) * (1 - math.cos(t)))
            for t in (math.pi / 2 * i / n for i in range(n + 1))]


def roundover(y0, o0, y1, o1, n):
    """Convex quarter: vertical at (y0, o0), horizontal at (y1, o1), o1 < o0."""
    return [(y0 + (y1 - y0) * math.sin(t), o1 + (o0 - o1) * math.cos(t))
            for t in (math.pi / 2 * i / n for i in range(n + 1))]


def ogee(y0, o0, y1, o1, n):
    """S-curve (cyma) from (y0, o0) to (y1, o1), vertical at both ends."""
    return [(y0 + (y1 - y0) * i / n, o0 + (o1 - o0) * (1 - math.cos(math.pi * i / n)) / 2) for i in range(n + 1)]


def bead(y0, y1, o0, h, n=6):
    """Half-round bead standing out h from the face o0 between heights y0 and y1."""
    return [(y0 + (y1 - y0) * (1 - math.cos(math.pi * i / n)) / 2, o0 + h * math.sin(math.pi * i / n)) for i in range(n + 1)]


def dedup(prof, cyclic=False):
    out = []
    for p in prof:
        if not out or abs(p[0] - out[-1][0]) > 1e-7 or abs(p[1] - out[-1][1]) > 1e-7:
            out.append(p)
    if cyclic and len(out) > 1 and abs(out[0][0] - out[-1][0]) < 1e-7 and abs(out[0][1] - out[-1][1]) < 1e-7:
        out.pop()
    return out


def panel_steps(border, arris, r, nr, fillet, drop, field=None):
    """inset_region (thickness, depth) steps for a moulded panel: flat border, small arris, a convex
    round-over (sticking) of radius r, a fillet, a steep drop to the ground, then an optional raised field
    given as extra (thickness, depth) steps. Depth < 0 goes into the wood."""
    st = [(border, 0.0), (arris, -arris)]
    px = pd = 0.0
    for i in range(1, nr + 1):
        t = math.pi / 2 * i / nr
        x, d = r * math.sin(t), r * (1 - math.cos(t))
        st.append((x - px, -(d - pd)))
        px, pd = x, d
    st += [(fillet, 0.0), (0.0004, -drop)]
    return st + (field or [])


def inset_panel(bm, face, steps):
    for th, dp in steps:
        bmesh.ops.inset_region(bm, faces=[face], thickness=th, depth=dp, use_even_offset=True, use_interpolate=True)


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


def finish(ob, sharp=50, wn=True, grain=None):
    """Smooth shading, sharp edges past `sharp` degrees, area-weighted normals (big faces stay flat next to
    their bevels), and metre UVs with the grain along u."""
    for p in ob.data.polygons:
        p.use_smooth = True
    if sharp:
        ob.data.set_sharp_from_angle(angle=math.radians(sharp))
    if wn:
        m = ob.modifiers.new("WN", "WEIGHTED_NORMAL")
        m.mode = "FACE_AREA"
        m.weight = 50
        m.keep_sharp = True
        apply_modifiers(ob)
    if grain:
        uv_box(ob, grain)
    return ob


def make(bm, name, mat, bevel=0.0, segs=2, angle=30, post=None, **kw):
    """bmesh -> object; optional bevel (applied), then `post(bm)` edits on the bevelled mesh, then finish()."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bmesh(bm, name, M[mat])
    if bevel:
        b = ob.modifiers.new("Bevel", "BEVEL")
        b.width = bevel
        b.segments = segs
        b.limit_method = "ANGLE"
        b.angle_limit = math.radians(angle)
        b.harden_normals = False
        apply_modifiers(ob)
    if post:
        bm2 = bmesh.new()
        bm2.from_mesh(ob.data)
        bm2.normal_update()
        post(bm2)
        bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces)
        bm2.to_mesh(ob.data)
        bm2.free()
        ob.data.update()
    return finish(ob, **kw)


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


def face_where(bm, normal3, test):
    """Faces whose three.js normal matches `normal3` and whose centre passes `test(three.js centre)`."""
    out = []
    for f in bm.faces:
        n = f.normal
        n3 = Vector((n.x, n.z, -n.y))
        if n3.dot(Vector(normal3)) > 0.999:
            c = f.calc_center_median()
            if test((c.x, c.z, -c.y)):
                out.append(f)
    return out


def bar_prof(L, R, dome, n=5):
    """Lathe profile of a bar with domed ends, centred on 0 along its axis."""
    P = [(0.0, -L / 2)]
    P += [(R * math.sin(t), -L / 2 + dome * (1 - math.cos(t))) for t in (math.pi / 2 * i / n for i in range(1, n + 1))]
    P += [(R * math.sin(t), L / 2 - dome * (1 - math.cos(t))) for t in (math.pi / 2 * i / n for i in range(n, 0, -1))]
    return P + [(0.0, L / 2)]


def standoff_prof(a0, a1, rb=0.0050, rn=0.0030, rt=0.0036):
    """Lathe profile of a pull post: rosette on the face at a0, slim neck, flared top buried in the bar at a1."""
    return [(0.0, a0), (rb, a0), (rb, a0 + 0.0009), (rb - 0.0005, a0 + 0.0016), (rb - 0.0014, a0 + 0.0022),
            (rn + 0.0007, a0 + 0.0031), (rn, a0 + 0.0048), (rn, a1 - 0.0048), (rt, a1 - 0.0016), (rt, a1), (0.0, a1)]


# ================================================================ 1. carcass (Walnut)
carcass = []

# sides: L-section (rebate in the front inner edge), y 0.40 .. 2.16, grain vertical; outer face carries a
# raised-and-fielded panel: 5 cm border, arris, ovolo sticking, fillet, drop to the ground, bevelled raise
SIDE_PANEL = panel_steps(0.050, 0.0008, 0.0030, 5, 0.0012, 0.0024,
                         field=[(0.010, 0.0), (0.020, 0.0035), (0.0012, 0.0010)])
for s in (-1, 1):
    poly = [(SX_OUT, ZB), (SX_OUT, ZF), (SX_IN + REB_W, ZF), (SX_IN + REB_W, REB_Z), (SX_IN, REB_Z), (SX_IN, ZB)]
    bm = bmesh.new()
    bm_prism(bm, [(s * x, z) for x, z in poly], "y", Y_FLOOR, Y_CEIL)

    def side_panel(b, s=s):
        f = face_where(b, (s, 0, 0), lambda c: abs(c[0] - s * SX_OUT) < 1e-5)
        assert len(f) == 1, len(f)
        inset_panel(b, f[0], SIDE_PANEL)
    carcass.append(make(bm, f"Side{s}", "Walnut", bevel=0.0025, segs=2, post=side_panel, grain="y"))

# toe-kick: set back 0.03 at the front and both ends
bm = bmesh.new()
bm_box(bm, -(SX_OUT - 0.03), SX_OUT - 0.03, 0.0, 0.0605, ZB, ZF - 0.03)
carcass.append(make(bm, "ToeKick", "Walnut", bevel=0.002, grain="x"))

# base cupboard (its bottom sits just above the plinth moulding's underside), with a recessed panel each end
BASE_PANEL = panel_steps(0.040, 0.0008, 0.0025, 4, 0.0010, 0.0015)
bm = bmesh.new()
bm_box(bm, -SX_OUT, SX_OUT, 0.0605, 0.36, ZB, ZF)


def base_panels(b):
    for s in (-1, 1):
        f = face_where(b, (s, 0, 0), lambda c: abs(c[0] - s * SX_OUT) < 1e-5)
        assert len(f) == 1, len(f)
        inset_panel(b, f[0], BASE_PANEL)
carcass.append(make(bm, "BaseBox", "Walnut", bevel=0.0025, post=base_panels, grain="x"))

# plinth moulding round the foot of the base cupboard: flat bottom, eased edge, band, cyma back to the case
prof = [(0.0600, 0.0), (0.0600, 0.0080), (0.0603, 0.0087), (0.0610, 0.0090), (0.0665, 0.0090)]
prof += ogee(0.0665, 0.0090, 0.0780, 0.0012, 8)
prof += [(0.0790, 0.0006), (0.0800, 0.0)]
bm = bmesh.new()
bm_loft(bm, dedup(prof), fs=1.0, ff=1.0, fb=0.0)
carcass.append(make(bm, "PlinthMoulding", "Walnut", sharp=40, grain="x"))

# base moulding: chamfer, cove, bead, band, round-over; its top is the inner floor (y 0.40)
prof = [(0.360, 0.0010), (0.361, 0.0020), (0.363, 0.0020)]
prof += cove(0.363, 0.0020, 0.371, 0.0090, 8)
prof += [(0.3710, 0.0095)]
prof += bead(0.3710, 0.3750, 0.0095, 0.0020)
prof += [(0.3750, 0.0120)]
prof += roundover(0.394, 0.0120, Y_FLOOR, 0.0060, 6)
bm = bmesh.new()
bm_loft(bm, dedup(prof), fs=0.8, ff=1.0, fb=0.0)
carcass.append(make(bm, "BaseMoulding", "Walnut", sharp=40, grain="x"))

# cornice: astragal, fillet, cyma reversa bed moulding, corona (brass line in Hardware), cyma recta, fillet,
# cap with a rounded top edge. Front projection 31 mm, half that on the sides.
CORONA = (2.1860, 2.2050, 0.0185)
prof = [(Y_CEIL, 0.0020), (2.1605, 0.0030)]
prof += bead(2.1605, 2.1665, 0.0030, 0.0030)
prof += [(2.1665, 0.0040), (2.1690, 0.0040)]
prof += ogee(2.1690, 0.0040, 2.1840, 0.0150, 8)
prof += [(2.1840, 0.0160), (2.1855, 0.0160), (CORONA[0], CORONA[2]), (CORONA[1], CORONA[2])]
prof += [(2.2050, 0.0175), (2.2075, 0.0175)]
prof += ogee(2.2075, 0.0175, 2.2310, 0.0290, 10)
prof += [(2.2310, 0.0290), (2.2340, 0.0290), (2.2340, 0.0300)]
prof += roundover(2.2430, 0.0300, Y_TOP, 0.0235, 6)
bm = bmesh.new()
bm_loft(bm, dedup(prof), fs=0.5, ff=1.0, fb=0.0)
carcass.append(make(bm, "Cornice", "Walnut", sharp=40, grain="x"))

# drawer fronts: proud, rounded edges, shaker field with a moulded edge
DRAWER_PANEL = panel_steps(0.028, 0.0006, 0.0022, 4, 0.0010, 0.0012)
DRAWER_FIELD_Z = DRAWER_Z1 - (0.0006 + 0.0022 + 0.0012)
for s in (-1, 1):
    bm = bmesh.new()
    xs = sorted((s * 0.004, s * 0.765))
    bm_box(bm, xs[0], xs[1], 0.082, 0.338, ZF, DRAWER_Z1)

    def drawer_panel(b):
        f = face_where(b, (0, 0, 1), lambda c: abs(c[2] - DRAWER_Z1) < 1e-5)
        assert len(f) == 1, len(f)
        inset_panel(b, f[0], DRAWER_PANEL)
    carcass.append(make(bm, f"Drawer{s}", "Walnut", bevel=0.0035, segs=3, post=drawer_panel, grain="x"))

# cupboard doors: inset flush between the sides, each a raised-and-fielded panel (6 cm stiles and rails,
# ovolo sticking, a bevelled raise and a flat field), grain vertical as on a real frame-and-panel door
CUP_PANEL = panel_steps(0.060, 0.0008, 0.0030, 5, 0.0012, 0.0030,
                        field=[(0.012, 0.0), (0.030, 0.0045), (0.0012, 0.0010)])
for s in (-1, 1):
    bm = bmesh.new()
    xs = sorted((s * CUP["u0"], s * CUP["u1"]))
    bm_box(bm, xs[0], xs[1], CUP["y0"], CUP["y1"], CUP["z0"], CUP["z1"])

    def cup_panel(b):
        f = face_where(b, (0, 0, 1), lambda c: abs(c[2] - CUP["z1"]) < 1e-5)
        assert len(f) == 1, len(f)
        inset_panel(b, f[0], CUP_PANEL)
    carcass.append(make(bm, f"Cupboard{s}", "Walnut", bevel=0.0025, segs=2, post=cup_panel, grain="y"))

# frieze rail between the cupboard and the case: flush with the front, a quirk bead along its foot
bm = bmesh.new()
bm_box(bm, -SX_IN, SX_IN, FRIEZE["y0"], FRIEZE["y1"], FRIEZE["z0"], FRIEZE["z1"])
carcass.append(make(bm, "Frieze", "Walnut", bevel=0.0022, segs=3, grain="x"))
bm = bmesh.new()
_yc, _r = FRIEZE["y0"] + 0.009, 0.0035      # a D-section: half-round proud of the face, its flat back 0.4 mm in
bm_prism(bm, [(_yc - _r * math.cos(math.pi * i / 8), FRIEZE["z1"] - 0.0004 + _r * math.sin(math.pi * i / 8)) for i in range(9)],
         "x", -SX_IN, SX_IN)
carcass.append(make(bm, "FriezeBead", "Walnut", sharp=60, grain="x"))

CARCASS = join(carcass, "Carcass")

# ================================================================ 2. backing: vertical navy boards (V-grooves)
NB = 8
bw = 2 * SX_IN / NB
backs = []
for i in range(NB):   # the case: boards from the deck up
    bm = bmesh.new()
    bm_box(bm, -SX_IN + i * bw, -SX_IN + (i + 1) * bw, DECK["y0"], Y_CEIL, ZB, BACK_ZF)
    backs.append(make(bm, f"Board{i}", "Backing", bevel=0.002, segs=2, grain="y"))
# the cupboard's back: one plain panel (only ever seen through the door reveals)
bm = bmesh.new()
bm_box(bm, -SX_IN, SX_IN, Y_FLOOR, DECK["y0"], ZB, BACK_ZF)
backs.append(make(bm, "CupboardBack", "Backing", grain="y"))
BACKING = join(backs, "Backing")

# ================================================================ 3. the case deck: linen over a board, eased front edge
bm = bmesh.new()
bm_box(bm, -SX_IN, SX_IN, DECK["y0"], DECK["y1"], DECK["z0"], DECK["z1"])
DECK_OB = make(bm, "Deck", "Deck", bevel=0.002, segs=2, grain="x")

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
prof += [(2.141 - 0.007 * math.sin(t), 0.17 + 0.01 * math.cos(t)) for t in (math.pi * i / 12 for i in range(1, 12))]
prof += [(2.141, 0.16)]
bm = bmesh.new()
bm_prism(bm, prof, "x", -0.69, 0.69)
LED = make(bm, "LED", "LED", sharp=40, wn=False)

# ================================================================ 5. brass hardware: drawer and cupboard pulls, cornice line
hw = []
# cupboard pulls: upright domed bars on the meeting stiles, high on the doors (posts stand on the flat stile)
CUP_BAR_Z = CUP["z1"] + 0.022
for s in (-1, 1):
    cx = s * (CUP["u0"] + 0.032)
    bm = bmesh.new()
    bm_lathe(bm, bar_prof(0.16, 0.0055, 0.0040), "y", (cx, 0.93, CUP_BAR_Z), 24)
    for dy in (-0.06, 0.06):
        bm_lathe(bm, standoff_prof(CUP["z1"] - 0.001, CUP_BAR_Z, rb=0.0040), "z", (cx, 0.93 + dy, 0.0), 20)
    hw.append(make(bm, f"CupPull{s}", "Brass", sharp=50))
# drawer bar pulls: domed bar on two posts with rosettes (posts stand on the sunk drawer field)
BAR_Z = DRAWER_Z1 + 0.023
for s in (-1, 1):
    cx = s * 0.3845
    bm = bmesh.new()
    bm_lathe(bm, bar_prof(0.20, 0.0055, 0.0040), "x", (cx, 0.21, BAR_Z), 24)
    for dx in (-0.075, 0.075):
        bm_lathe(bm, standoff_prof(DRAWER_FIELD_Z - 0.0006, BAR_Z), "z", (cx + dx, 0.21, 0.0), 20)
    hw.append(make(bm, f"Pull{s}", "Brass", sharp=50))
# a 3 mm brass line round the cornice corona, 0.5 mm proud of the walnut
bm = bmesh.new()
yc = (CORONA[0] + CORONA[1]) / 2
bm_loft(bm, [(yc - 0.0015, CORONA[2] - 0.001), (yc - 0.0015, CORONA[2] + 0.0005),
             (yc + 0.0015, CORONA[2] + 0.0005), (yc + 0.0015, CORONA[2] - 0.001)], fs=0.5, ff=1.0, fb=0.0)
hw.append(make(bm, "CorniceLine", "Brass", sharp=50))
HARDWARE = join(hw, "Hardware")

# ================================================================ 6. pivot hinges (static): barrel on the axis, washer, leaf with screws
hg = []
BARREL = lambda y0, y1: [(0.0, y0), (BARREL_R - 0.0006, y0), (BARREL_R, y0 + 0.0006),
                         (BARREL_R, y1 - 0.0006), (BARREL_R - 0.0006, y1), (0.0, y1)]
WASHER = lambda y0, y1: [(0.0, y0), (0.0058, y0), (0.0058, y1), (0.0, y1)]
SCREW = [(0.0, -0.0003), (0.0014, -0.0003), (0.0014, 0.0001), (0.0012, 0.0005), (0.0007, 0.0008), (0.0, 0.0009)]
for s in (-1, 1):
    for y0, y1, wy in ((HB0, HB0 + BARREL_H, HB0 + BARREL_H),
                       (Y_CEIL - BARREL_H, Y_CEIL, Y_CEIL - BARREL_H - 0.0008)):
        bm = bmesh.new()
        bm_lathe(bm, BARREL(0.0, y1 - y0), "y", (s * SX_IN, y0, HINGE_Z), 20)
        bm_lathe(bm, WASHER(0.0, 0.0008), "y", (s * SX_IN, wy, HINGE_Z), 20)
        xs = sorted((s * (SX_IN + 0.0015), s * (SX_IN + REB_W - 0.0015)))
        bm_box(bm, xs[0], xs[1], y0 + 0.003, y1 - 0.003, REB_Z + 0.0002, REB_Z + 0.0032)
        for yy in (y0 + 0.010, y1 - 0.010):
            bm_lathe(bm, SCREW, "z", (s * (SX_IN + 0.0095), yy, REB_Z + 0.0032), 10)
        hg.append(make(bm, "Hinge", "DoorFrame", sharp=50))
HINGES = join(hg, "Hinges")


# ================================================================ 7. doors (origin on the hinge axis)
# frame section (w from the outer edge, z): eased outer edges, flat face, ovolo + fillet + sight bevel down to
# the glass, glazing groove, small back chamfer
_Z0, _Z1 = D_Z0, D_Z1
DOOR_PROF = [(0.0, _Z0 + 0.001), (0.0, _Z1 - 0.001)]
DOOR_PROF += arc(0.001, _Z1 - 0.001, 0.001, 180, 90, 2)
DOOR_PROF += [(0.0105, _Z1)]
DOOR_PROF += arc(0.0105, _Z1 - 0.0025, 0.0025, 90, 0, 5)
DOOR_PROF += [(0.0138, _Z1 - 0.0025), (D_FW, _Z1 - 0.0055), (D_FW, 0.2428),
              (D_FW - GROOVE_W, 0.2428), (D_FW - GROOVE_W, 0.2372), (D_FW, 0.2372),
              (D_FW, _Z0 + 0.0015), (D_FW - 0.0015, _Z0)]
DOOR_PROF += arc(0.001, _Z0 + 0.001, 0.001, 270, 180, 2)
DOOR_PROF = dedup(DOOR_PROF, cyclic=True)


def door(s, name):
    hx = s * SX_IN
    X = lambda u: hx - s * u          # u: distance from the hinge toward the centre
    parts = []
    # moulded frame, then the two notches round the pivot barrels cut by boolean (as the old notched stile)
    bm = bmesh.new()
    bm_frame(bm, D_U0, D_U1, D_Y0, D_Y1, DOOR_PROF, X)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    fr = obj_from_bmesh(bm, name + "Frame", M["DoorFrame"])
    for ya, yb in ((D_Y0 - 0.01, D_Y0 + NOTCH_H), (D_Y1 - NOTCH_H, D_Y1 + 0.01)):
        bc = bmesh.new()
        xs = sorted((X(-0.01), X(NOTCH_U)))
        bm_box(bc, xs[0], xs[1], ya, yb, D_Z0 - 0.01, D_Z1 + 0.01)
        cut = obj_from_bmesh(bc, "NotchCut", M["DoorFrame"], smooth=False)   # same material: no extra slot
        mod = fr.modifiers.new("Notch", "BOOLEAN")
        mod.operation = "DIFFERENCE"
        mod.solver = "EXACT"
        mod.object = cut
        apply_modifiers(fr)
        bpy.data.objects.remove(cut)
    assert [m.name for m in fr.data.materials] == ["DoorFrame"], [m and m.name for m in fr.data.materials]
    # knuckles turning on the axis next to each barrel
    for y0 in (D_Y0 + NOTCH_H, D_Y1 - NOTCH_H - KNUCKLE_H):
        bm = bmesh.new()
        bm.from_mesh(fr.data)
        bm_lathe(bm, BARREL(0.0, KNUCKLE_H), "y", (hx, y0, HINGE_Z), 20)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(fr.data)
        bm.free()
    parts.append(finish(fr, sharp=50))
    # glass pane, 5 mm, its edges 0.2 mm short of the groove bottom
    bm = bmesh.new()
    g = D_FW - GROOVE_W + 0.0002
    xs = sorted((X(D_U0 + g), X(D_U1 - g)))
    bm_box(bm, xs[0], xs[1], D_Y0 + g, D_Y1 - g, HINGE_Z - 0.0025, HINGE_Z + 0.0025)
    parts.append(make(bm, name + "Pane", "Glass", sharp=30, wn=False))
    # vertical bar pull on the free stile: domed bar on two posts with rosettes
    up = D_U1 - D_FW / 2
    bar_z = D_Z1 + 0.022
    bm = bmesh.new()
    bm_lathe(bm, bar_prof(0.32, 0.0055, 0.0045), "y", (X(up), 1.56, bar_z), 24)
    for yy in (1.44, 1.68):
        bm_lathe(bm, standoff_prof(D_Z1 - 0.001, bar_z, rb=0.0040), "z", (X(up), yy, 0.0), 20)
    parts.append(make(bm, name + "Pull", "Brass", sharp=50))
    ob = join(parts, name)
    set_origin(ob, (hx, HINGE_Y, HINGE_Z))
    return ob


DOOR_L = door(-1, "DoorLeft")
DOOR_R = door(1, "DoorRight")

# ================================================================ 8. plaques (origin at each plaque centre)
# brass plate with a 45-degree bevel round the face and two domed screws; UVMap: the flat face spans 0..1
PLAQUES = []
for i, x in enumerate(SLOTS):
    zb, zf = PLAQ_Z - PLAQ_D / 2, PLAQ_Z + PLAQ_D / 2
    bm = bmesh.new()
    rings = []
    for w, z in ((0.0, zb), (0.0, zf - PLAQ_CH), (PLAQ_CH, zf)):
        cs = [(x - PLAQ_W / 2 + w, PLAQ_Y - PLAQ_H / 2 + w), (x + PLAQ_W / 2 - w, PLAQ_Y - PLAQ_H / 2 + w),
              (x + PLAQ_W / 2 - w, PLAQ_Y + PLAQ_H / 2 - w), (x - PLAQ_W / 2 + w, PLAQ_Y + PLAQ_H / 2 - w)]
        rings.append([bm.verts.new(T(u, y, z)) for u, y in cs])
    for a, b in zip(rings, rings[1:]):
        for k in range(4):
            bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    for dx in (-0.0575, 0.0575):
        bm_lathe(bm, SCREW, "z", (x + dx, PLAQ_Y, zf), 12)
    ob = make(bm, f"Plaque{i}", "Brass", sharp=40)
    me = ob.data
    uvl = me.uv_layers.new(name="UVMap")
    u0, v0 = x - PLAQ_W / 2 + PLAQ_CH, PLAQ_Y - PLAQ_H / 2 + PLAQ_CH
    for li, l in enumerate(me.loops):  # front projection: the flat face runs (0,0) bottom-left .. (1,1) top-right
        c = me.vertices[l.vertex_index].co
        uvl.data[li].uv = ((c.x - u0) / (PLAQ_W - 2 * PLAQ_CH), (c.z - v0) / (PLAQ_H - 2 * PLAQ_CH))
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
                if SX_IN + 1e-5 < ax < SX_OUT and ZB < z3 < ZF - 1e-5 and HB0 < y3 < Y_CEIL:
                    if not (ax < SX_IN + REB_W and z3 > REB_Z):
                        bad += 1
                if y3 < HB0 + BARREL_H + 0.0008 or y3 > Y_CEIL - BARREL_H - 0.0008:
                    r = math.hypot(x - s * SX_IN, z3 - HINGE_Z)
                    closest = min(closest, r)
                    if r < 0.0058:
                        bad += 1
        print(f"{ob.name}: sweep 0..1.9 rad, vertices inside a side or barrel/washer = {bad}; "
              f"closest vertex to the pivot axis at barrel heights = {closest * 1000:.2f} mm (washer r 5.8)")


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
          f"uv={[u.name for u in me.uv_layers]} loc3=({L.x:+.4f},{L.z:+.4f},{-L.y:+.4f}) | three x {lo[0]:+.4f}..{hi[0]:+.4f} "
          f"y {lo[2]:.4f}..{hi[2]:.4f} z {-hi[1]:+.4f}..{-lo[1]:+.4f}")
print("triangles:", tri_count())
me = PLAQUES[0].data
best = None
for poly in me.polygons:   # top-left corner of the flat front face must be (0, 1)
    if poly.normal.y < -0.99:
        for li in poly.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            if best is None or (c.x - c.z) < best[0]:
                best = (c.x - c.z, tuple(round(t, 3) for t in me.uv_layers["UVMap"].data[li].uv))
print("Plaque0 front top-left uv:", best[1])
print("=" * 78)


# ================================================================ light-map UVs ("UVLight", second layer, one shared atlas)
# The site draws only the matte parts with the baked light; metal, glass and the LED keep live light
# (useModel.ts LIVE), so only these get room in the atlas (the rest get a UVLight collapsed into one corner
# texel). The hardware's hundreds of little islands each cost a margin; out of the atlas they leave the walnut
# several times the texels.
MATTE = ("Walnut", "Backing", "Deck")


def lightmap_uvs(objs):
    import numpy as np
    bpy.ops.object.select_all(action="DESELECT")
    copy = []
    matte = [o for o in objs if any(m and m.name in MATTE for m in o.data.materials)]
    for o in objs:
        me = o.data
        if "UVMap" not in me.uv_layers:
            me.uv_layers.new(name="UVMap")
            copy.append(o)
        me.uv_layers.active = me.uv_layers.new(name="UVLight")
        if o in matte:
            o.select_set(True)
        else:
            me.uv_layers["UVLight"].data.foreach_set("uv", [1.0 - 1.0 / 1024] * (2 * len(me.loops)))
    objs_all, objs = objs, matte
    bpy.context.view_layer.objects.active = objs[0]
    ts = bpy.context.scene.tool_settings
    ts.use_uv_select_sync = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    # 4 texels apart at 512: the bake dilates each island into its own half of the gap, and the blurs after it
    # (bake_room.py's 5 taps, convert_prop_lightmaps.py's 3) then reach only 1/64 into a neighbour. At 0.004 (2
    # texels), with the hardware's islands crowding the atlas, the frieze came out at 40% of the doors' light.
    bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=0.008)
    bpy.ops.object.mode_set(mode="OBJECT")
    for o in objs_all:
        me = o.data
        lm = me.uv_layers["UVLight"]
        a = np.empty(len(me.loops) * 2, dtype=np.float32)
        lm.data.foreach_get("uv", a)
        a = np.round(a * 4096) / 4096          # 1/4096 grid: exact for a light map, compresses far better
        lm.data.foreach_set("uv", a)
        if o in copy:
            me.uv_layers["UVMap"].data.foreach_set("uv", a)
        else:
            b = np.empty(len(me.loops) * 2, dtype=np.float32)
            me.uv_layers["UVMap"].data.foreach_get("uv", b)
            me.uv_layers["UVMap"].data.foreach_set("uv", np.round(b * 4096) / 4096)
        me.uv_layers.active = me.uv_layers["UVMap"]
        me.uv_layers["UVMap"].active_render = True
        assert [u.name for u in me.uv_layers] == ["UVMap", "UVLight"], (o.name, [u.name for u in me.uv_layers])
    # report: bounds, texel density per object, overlap (raster 1024^2)
    N = 1024
    cover = np.zeros((N, N), dtype=np.uint16)
    lo, hi = [9.0, 9.0], [-9.0, -9.0]
    dens = {}
    selfov = {}
    for o in objs:
        own = np.zeros((N, N), dtype=np.uint16)
        me = o.data
        me.calc_loop_triangles()
        lm = me.uv_layers["UVLight"].data
        a3 = auv = 0.0
        for t in me.loop_triangles:
            p = [lm[l].uv.copy() for l in t.loops]
            for q in p:
                lo[0], lo[1] = min(lo[0], q.x), min(lo[1], q.y)
                hi[0], hi[1] = max(hi[0], q.x), max(hi[1], q.y)
            ar = abs((p[1].x - p[0].x) * (p[2].y - p[0].y) - (p[2].x - p[0].x) * (p[1].y - p[0].y)) / 2
            auv += ar
            a3 += t.area
            if ar <= 0:
                continue
            xs = [q.x * N for q in p]
            ys = [q.y * N for q in p]
            x0, x1 = max(0, int(math.floor(min(xs)))), min(N - 1, int(math.ceil(max(xs))))
            y0, y1 = max(0, int(math.floor(min(ys)))), min(N - 1, int(math.ceil(max(ys))))
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            def edge(ax, ay, bx, by):
                return (bx - ax) * (gy - ay) - (by - ay) * (gx - ax)
            e0, e1, e2 = edge(xs[0], ys[0], xs[1], ys[1]), edge(xs[1], ys[1], xs[2], ys[2]), edge(xs[2], ys[2], xs[0], ys[0])
            inside = ((e0 > 1e-6) & (e1 > 1e-6) & (e2 > 1e-6)) | ((e0 < -1e-6) & (e1 < -1e-6) & (e2 < -1e-6))
            cover[y0:y1 + 1, x0:x1 + 1] += inside.astype(np.uint16)
            own[y0:y1 + 1, x0:x1 + 1] += inside.astype(np.uint16)
        selfov[o.name] = int((own > 1).sum())
        dens[o.name] = math.sqrt(auv / a3) if a3 > 0 else 0
    ref = sorted(dens.values())[len(dens) // 2]
    print(f"UVLight bounds u {lo[0]:.4f}..{hi[0]:.4f} v {lo[1]:.4f}..{hi[1]:.4f}; "
          f"texels covered {100 * (cover > 0).mean():.1f}%, overlapping texels (1024^2) {(cover > 1).sum()}")
    print("UVLight self-overlap texels per object:", {k: v for k, v in selfov.items() if v})
    print("UVLight texel density / median: " + ", ".join(f"{k} {v / ref:.2f}" for k, v in sorted(dens.items())))


MESHES = sorted([o for o in bpy.context.scene.objects if o.type == "MESH"], key=lambda o: o.name)
lightmap_uvs(MESHES)


# ================================================================ export
def glb_check(path):
    import json, struct
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    prims = [(me["name"], k, sorted(p["attributes"])) for me in j["meshes"] for k, p in enumerate(me["primitives"])]
    miss = [p for p in prims if "TEXCOORD_0" not in p[2] or "TEXCOORD_1" not in p[2]]
    print(f"GLB check: {len(prims)} primitives, missing TEXCOORD_0/1: {miss or 'none'}; "
          f"nodes {[nd['name'] for nd in j['nodes']]}; materials {[m['name'] for m in j['materials']]}")


if os.environ.get("EXPORT", "1") == "1":
    import io_scene_gltf2.io.exp.meshopt as _mo
    _enc = _mo.MeshoptEncoder.encode_attribute

    def _enc_bits(attribute_name, *a, **k):
        # positions at 16 bits (~0.12 mm at 2.25 m); normals at 10 bits (~0.1 degree) are plenty
        _mo.EXP_FILTER_BITS = 16 if "POSITION" in str(attribute_name) else 10
        return _enc(attribute_name, *a, **k)
    _mo.MeshoptEncoder.encode_attribute = staticmethod(_enc_bits)
    export_glb(GLB, texcoords=True)
    glb_check(GLB)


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
    """Preview-only stand-ins (never exported): four gold cups on the deck, where the site's trophies stand."""
    gold = material("ProxyGold", srgb("#d8b45a"), 1.0, 0.3)
    prof = [(0, 0), (0.075, 0), (0.075, 0.035), (0.05, 0.045), (0.05, 0.065), (0.016, 0.085), (0.014, 0.17),
            (0.03, 0.19), (0.085, 0.24), (0.1, 0.33), (0.094, 0.335), (0.02, 0.3), (0, 0.3)]
    k = 0.73
    for x in (-0.48, -0.16, 0.16, 0.48):
        ob = lathe([(r * k, z * k) for r, z in prof], "ProxyCup", gold, 32)
        ob.location = T(x, DECK["y1"], 0.0)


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
    bpy.context.scene.view_settings.exposure = float(os.environ.get("EXPO", "-1.0"))
    tag = os.environ.get("TAG", "")
    cfg = {
        "three34": dict(elev=12, azim=32, dist_scale=1.62),
        "front": dict(elev=3, azim=0, dist_scale=1.62),
        "plaques": dict(elev=8, azim=18, dist_scale=0.3, target=Vector(T(-0.26, PLAQ_Y, PLAQ_Z))),
        "open": dict(elev=28, azim=18, dist_scale=1.7),
        "hinge": dict(elev=-10, azim=40, dist_scale=0.12, target=Vector(T(-0.72, 2.15, 0.25))),
        "hingelo": dict(elev=25, azim=35, dist_scale=0.12, target=Vector(T(-0.72, HB0 + 0.01, 0.25))),
        "base": dict(elev=10, azim=30, dist_scale=0.35, target=Vector(T(-0.45, 0.25, 0.25))),
        "cornice": dict(elev=8, azim=40, dist_scale=0.14, target=Vector(T(-0.78, 2.2, 0.26))),
        "staged": dict(elev=8, azim=20, dist_scale=1.62),
        "side": dict(elev=10, azim=72, dist_scale=1.0),
        "hingeup": dict(elev=-30, azim=30, dist_scale=0.1, target=Vector(T(-0.72, 2.14, 0.25))),
        "led": dict(elev=-12, azim=10, dist_scale=0.2, target=Vector(T(-0.3, 2.14, 0.2))),
        "hingeopen": dict(elev=55, azim=25, dist_scale=0.12, target=Vector(T(-0.72, HB0 + 0.02, 0.25))),
        "cupboard": dict(elev=6, azim=22, dist_scale=0.5, target=Vector(T(0.0, 0.85, 0.25))),
        "waist": dict(elev=10, azim=28, dist_scale=0.32, target=Vector(T(-0.4, 1.16, 0.2))),
        "corner": dict(elev=14, azim=38, dist_scale=0.55, target=Vector(T(-0.55, 1.75, 0.2))),
    }
    views = [v for v in os.environ.get("VIEWS", "three34,open,plaques").split(",") if v]
    for v in views:
        if v in ("open", "hingeopen", "hingeup"):
            DOOR_L.rotation_euler.z, DOOR_R.rotation_euler.z = -1.9, 1.9
        if v == "staged":
            staging()
        if v in ("plaques",):
            DOOR_L.hide_render = DOOR_R.hide_render = True
        preview(os.path.join(OUTD, f"cabinet_{v}{tag}.png"), size=int(os.environ.get("SIZE", "640")), **cfg[v])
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
                  f"mats={[m.name for m in o.data.materials]} uv={[u.name for u in o.data.uv_layers]} | "
                  f"three x {lo[0]:+.4f}..{hi[0]:+.4f}  y {lo[2]:+.4f}..{hi[2]:+.4f}  z {-hi[1]:+.4f}..{-lo[1]:+.4f}")
            if o.name == "Deck":
                print("   deck top (three y, the trophies' SHELF_Y less 2.5 mm):", round(max(c.z for c in cs), 4))
        print("total triangles:", tot)
        print("=" * 78)
