"""Locker-room bench (matches `Bench` in src/components/clubhouse/Lockers.tsx).

Blender Z-up, metres. Origin = the Bench group origin (floor, centred under the bench).
three.js (x, y, z) = Blender (x, z, -y); Blender -Y is the front.

Env: PREVIEW=0 skips renders, VIEWS=full,close (default) or any of full/close/top/under.
"""
import sys, os, math
sys.path.append("/private/tmp/claude-501/s/511598467265/scratchpad/blender")
from common import *
from mathutils import Vector, Matrix

reset()
OUTD = os.path.join(OUT, "agent-furniture")
os.makedirs(OUTD, exist_ok=True)

# ---------------------------------------------------------------- materials
M_LEATHER = material("Leather", srgb("#132257"), 0.0, 0.42)
M_STITCH = material("Stitch", srgb("#4a5ca8"), 0.0, 0.7)
M_OAK = material("Oak", srgb("#8c6a4b"), 0.0, 0.5)
M_STEEL = material("Steel", srgb("#aeb6c4"), 1.0, 0.3)
M_RUBBER = material("Rubber", srgb("#15171c"), 0.0, 0.8)
M_LED = material("LED", (0.0, 0.0, 0.0), 0.0, 0.5)
_b = M_LED.node_tree.nodes["Principled BSDF"]
_b.inputs["Emission Color"].default_value = (0.6, 0.72, 1.0, 1.0)
_b.inputs["Emission Strength"].default_value = 3.0
for _m in (M_LEATHER, M_STITCH, M_OAK, M_STEEL, M_RUBBER, M_LED):
    _m.use_backface_culling = True  # every mesh is closed (stitches face up): export single-sided

W = 4.7  # N * (LW + GAP)

def box_bm(bm, lo, hi):
    """Axis-aligned box into bm (outward normals). Returns its verts."""
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    v = [bm.verts.new(p) for p in [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
                                   (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]]
    for f in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        bm.faces.new([v[i] for i in f])
    return v

def smooth_all(me):
    for p in me.polygons:
        p.use_smooth = True

# ---------------------------------------------------------------- 1. cushion
CZ0, CZ1 = 0.42, 0.515
CZC, CH = (CZ0 + CZ1) / 2, (CZ1 - CZ0) / 2   # 0.4675, 0.0475

def crown(y):
    u = y / 0.22
    return 0.005 * (1 - u * u) ** 1.5 if abs(u) < 1 else 0.0

def groove(y):
    return -0.0022 * math.exp(-(y / 0.0045) ** 2)

def groove_taper(x):
    """The centre seam stops where the top panel meets the end boxing (|x| ~ 2.29)."""
    t = min(max((2.30 - abs(x)) / 0.035, 0.0), 1.0)
    return t * t * (3 - 2 * t)

def ztop(y):  # top surface away from the ends (where the stitching sits)
    return CZ1 + crown(y) + groove(y)

bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1.0)
bmesh.ops.scale(bm, vec=(W, 0.44, CZ1 - CZ0), verts=bm.verts)
bmesh.ops.translate(bm, vec=(0, 0, CZC), verts=bm.verts)
YC = [0, .003, .006, .01, .015, .022, .032, .05, .075, .1, .125, .15, .168]
XC = [0, .8, 1.6, 2.1, 2.2, 2.26, 2.275, 2.29, 2.3]
for cuts, no in ((YC, (0, 1, 0)), (XC, (1, 0, 0))):
    for c in sorted({s * c for c in cuts for s in (1, -1)}):
        co = [0, 0, 0]
        co[no.index(1)] = c
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no)
cushion = obj_from_bmesh(bm, "Cushion", M_LEATHER)
bev = cushion.modifiers.new("Bevel", "BEVEL")
bev.width = 0.045
bev.segments = 6
bev.limit_method = "ANGLE"
apply_modifiers(cushion)
for v in cushion.data.vertices:
    t = min(max((v.co.z - CZC) / CH, 0.0), 1.0)
    v.co.z += t * t * (crown(v.co.y) + groove(v.co.y) * groove_taper(v.co.x))
smooth_all(cushion.data)
cushion.data.update()

# ---------------------------------------------------------------- 2. stitching
STITCH_L, STITCH_W, LIFT, PITCH = 0.006, 0.0013, 0.00045, 0.010
PERIMETER = os.environ.get("PERIMETER", "1") == "1"
bm = bmesh.new()

def stitch(cx, cy, tx, ty):
    nx, ny = -ty, tx  # left of the tangent: CCW from above -> +Z normal
    hl, hw = STITCH_L / 2, STITCH_W / 2
    pts = [(cx - tx * hl - nx * hw, cy - ty * hl - ny * hw), (cx + tx * hl - nx * hw, cy + ty * hl - ny * hw),
           (cx + tx * hl + nx * hw, cy + ty * hl + ny * hw), (cx - tx * hl + nx * hw, cy - ty * hl + ny * hw)]
    bm.faces.new([bm.verts.new((x, y, ztop(y) + LIFT)) for x, y in pts])

# double row either side of the centre seam
n = int((2 * 2.28 - STITCH_L) / PITCH) + 1
for row in (-0.011, 0.011):
    for i in range(n):
        stitch((i - (n - 1) / 2) * PITCH, row, 1.0, 0.0)

# one top-stitch row round the top panel (rounded rectangle, stitches tangent)
if PERIMETER:
    RX, RY, RC = 2.29, 0.165, 0.03
    sx, sy = 2 * (RX - RC), 2 * (RY - RC)
    segs = []  # (length, fn(s) -> x, y, tx, ty), CCW from the front-right
    corner = lambda cx, cy, a0: (math.pi / 2 * RC, lambda s: (cx + RC * math.cos(a0 + s / RC), cy + RC * math.sin(a0 + s / RC),
                                                             -math.sin(a0 + s / RC), math.cos(a0 + s / RC)))
    segs.append((sy, lambda s: (RX, -RY + RC + s, 0.0, 1.0)))
    segs.append(corner(RX - RC, RY - RC, 0.0))
    segs.append((sx, lambda s: (RX - RC - s, RY, -1.0, 0.0)))
    segs.append(corner(-RX + RC, RY - RC, math.pi / 2))
    segs.append((sy, lambda s: (-RX, RY - RC - s, 0.0, -1.0)))
    segs.append(corner(-RX + RC, -RY + RC, math.pi))
    segs.append((sx, lambda s: (-RX + RC + s, -RY, 1.0, 0.0)))
    segs.append(corner(RX - RC, -RY + RC, 1.5 * math.pi))
    total = sum(l for l, _ in segs)
    m = round(total / PITCH)
    for i in range(m):
        s = (i + 0.5) * total / m
        for l, fn in segs:
            if s <= l:
                stitch(*fn(s))
                break
            s -= l
stitching = obj_from_bmesh(bm, "Stitching", M_STITCH, smooth=False)

# ---------------------------------------------------------------- 3. oak board
OX, OY, OZ0, OZ1 = 2.33, 0.2, 0.38, 0.42
bm = bmesh.new()
box_bm(bm, (-OX, -OY, OZ0), (OX, OY, OZ1))
oak = obj_from_bmesh(bm, "Shelf", M_OAK)
bev = oak.modifiers.new("Bevel", "BEVEL")
bev.width = 0.003
bev.segments = 3
bev.harden_normals = True
apply_modifiers(oak)
smooth_all(oak.data)
me = oak.data
uv = me.uv_layers.new(name="UVMap")
for p in me.polygons:
    nrm = p.normal
    ax = max(range(3), key=lambda i: abs(nrm[i]))
    for li in p.loop_indices:
        x, y, z = me.vertices[me.loops[li].vertex_index].co
        if ax == 2:      # top (+Z) / bottom (-Z)   == three.js py / ny
            u = (x + OX) / (2 * OX)
            v = (y + OY) / (2 * OY) if nrm.z > 0 else (OY - y) / (2 * OY)
        elif ax == 1:    # front (-Y, three +Z) / back (+Y, three -Z)
            u = (x + OX) / (2 * OX) if nrm.y < 0 else (OX - x) / (2 * OX)
            v = (z - OZ0) / (OZ1 - OZ0)
        else:            # ends: +X (three px) / -X (three nx)
            u = (OY + y) / (2 * OY) if nrm.x > 0 else (OY - y) / (2 * OY)
            v = (z - OZ0) / (OZ1 - OZ0)
        uv.data[li].uv = (u, 1.0 - v)  # glTF stores v = 1 - Blender v

# ---------------------------------------------------------------- 4. steel legs (+ 6. LED channel)
LEG_X = [-2.1, -0.7, 0.7, 2.1]
TA, TB, TRC, TSEG = 0.025, 0.01, 0.005, 3          # tube half-width (X), half-thickness, corner r
PY0, PY1, PZ0, PZ1, PR, PSEG = -0.09, 0.19, 0.022, 0.37, 0.035, 6   # centreline loop

profile = []  # (offset_x, offset_n, normal_x, normal_n)
for ci, (sx_, sn_) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
    for k in range(TSEG + 1):
        a = (ci + k / TSEG) * math.pi / 2
        c, s = math.cos(a), math.sin(a)
        profile.append((sx_ * (TA - TRC) + TRC * c, sn_ * (TB - TRC) + TRC * s, c, s))

path = []  # ((y, z), (ny, nz)) outward normal of the loop
for (cy, cz), a0 in [((PY0 + PR, PZ0 + PR), math.pi), ((PY1 - PR, PZ0 + PR), 1.5 * math.pi),
                     ((PY1 - PR, PZ1 - PR), 0.0), ((PY0 + PR, PZ1 - PR), 0.5 * math.pi)]:
    for k in range(PSEG + 1):
        a = a0 + k / PSEG * math.pi / 2
        path.append(((cy + PR * math.cos(a), cz + PR * math.sin(a)), (math.cos(a), math.sin(a))))

bm = bmesh.new()
vnorm = {}  # bmesh vert -> analytic normal (tube); channel verts get face normals
for lx in LEG_X:
    rings = []
    for (py, pz), (ny, nz) in path:
        ring = []
        for ox, on, nx_, nn in profile:
            v = bm.verts.new((lx + ox, py + on * ny, pz + on * nz))
            vnorm[v] = Vector((nx_, nn * ny, nn * nz)).normalized()
            ring.append(v)
        rings.append(ring)
    P, Q = len(rings), len(profile)
    for i in range(P):
        for k in range(Q):
            a, b = rings[i][k], rings[i][(k + 1) % Q]
            c, d = rings[(i + 1) % P][(k + 1) % Q], rings[(i + 1) % P][k]
            bm.faces.new((a, b, c, d))

# LED channel: aluminium U opening downward, under the front of the oak
CH_PROF = [(-0.178, 0.368), (-0.162, 0.368), (-0.162, 0.38), (-0.178, 0.38)]
U = [(-0.178, 0.368), (-0.1765, 0.368), (-0.1765, 0.3785), (-0.1635, 0.3785), (-0.1635, 0.368),
     (-0.162, 0.368), (-0.162, 0.38), (-0.178, 0.38)]
CX = 2.3
ends = [[bm.verts.new((x, y, z)) for y, z in U] for x in (-CX, CX)]
chan_faces = []
for k in range(len(U)):
    a, b = ends[0][k], ends[0][(k + 1) % len(U)]
    c, d = ends[1][(k + 1) % len(U)], ends[1][k]
    chan_faces.append(bm.faces.new((a, b, c, d)))
chan_faces.append(bm.faces.new(ends[0]))
chan_faces.append(bm.faces.new(list(reversed(ends[1]))))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.verts.index_update()
loopn_by_vert = {v.index: n for v, n in vnorm.items()}
legs = obj_from_bmesh(bm, "Legs", M_STEEL)
me = legs.data
loop_normals = [None] * len(me.loops)
for p in me.polygons:
    for li in p.loop_indices:
        vi = me.loops[li].vertex_index
        loop_normals[li] = tuple(loopn_by_vert.get(vi, p.normal))
me.normals_split_custom_set(loop_normals)

# ---------------------------------------------------------------- 5. rubber foot pads
PAD_Y = [-0.037, 0.137]
PAD_HX, PAD_HY, PAD_H = 0.023, 0.0175, 0.012
bm = bmesh.new()
for lx in LEG_X:
    for py in PAD_Y:
        box_bm(bm, (lx - PAD_HX, py - PAD_HY, 0.0), (lx + PAD_HX, py + PAD_HY, PAD_H))
pads = obj_from_bmesh(bm, "FootPads", M_RUBBER)
bev = pads.modifiers.new("Bevel", "BEVEL")
bev.width = 0.0025
bev.segments = 2
bev.harden_normals = True
apply_modifiers(pads)
smooth_all(pads.data)

# ---------------------------------------------------------------- 6b. LED diffuser
DYC, DHW, DTOP, DSIDE, DBOT, DX = -0.17, 0.0063, 0.378, 0.3675, 0.3655, 2.297
prof = [(DYC - DHW, DTOP), (DYC - DHW, DSIDE)]
for k in range(1, 6):
    a = math.pi + k / 6 * math.pi
    prof.append((DYC + DHW * math.cos(a), DSIDE + (DSIDE - DBOT) * math.sin(a)))
prof += [(DYC + DHW, DSIDE), (DYC + DHW, DTOP)]
bm = bmesh.new()
ends = [[bm.verts.new((x, y, z)) for y, z in prof] for x in (-DX, DX)]
for k in range(len(prof)):
    a, b = ends[0][k], ends[0][(k + 1) % len(prof)]
    c, d = ends[1][(k + 1) % len(prof)], ends[1][k]
    bm.faces.new((a, b, c, d))
bm.faces.new(ends[0])
bm.faces.new(list(reversed(ends[1])))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
led = obj_from_bmesh(bm, "LED", M_LED)
led.data.set_sharp_from_angle(angle=math.radians(50))

# ---------------------------------------------------------------- checks
bpy.context.view_layer.update()
print("=" * 60)
for o in bpy.context.scene.objects:
    if o.type != "MESH":
        continue
    assert o.name == o.data.name, (o.name, o.data.name)
    assert o.matrix_world == Matrix.Identity(4)
    cs = [v.co for v in o.data.vertices]
    lo = [min(c[i] for c in cs) for i in range(3)]
    hi = [max(c[i] for c in cs) for i in range(3)]
    o.data.calc_loop_triangles()
    print(f"{o.name:10s} {o.data.materials[0].name:8s} tris={len(o.data.loop_triangles):5d} "
          f"X {lo[0]:+.4f}..{hi[0]:+.4f}  Y {lo[1]:+.4f}..{hi[1]:+.4f}  Z {lo[2]:.4f}..{hi[2]:.4f}  "
          f"uv={len(o.data.uv_layers)}")
print("triangles:", tri_count())
# closed meshes must be manifold (stitches are open quads by design)
for o in (cushion, oak, legs, pads, led):
    bmc = bmesh.new()
    bmc.from_mesh(o.data)
    bad = sum(1 for e in bmc.edges if len(e.link_faces) != 2)
    print(f"{o.name}: non-manifold edges = {bad}")
    bmc.free()
# per-leg and per-pad-pair bounds
for lx in LEG_X:
    cs = [v.co for v in legs.data.vertices if abs(v.co.x - lx) < 0.03 and v.co.y > -0.15]
    ps = [v.co for v in pads.data.vertices if abs(v.co.x - lx) < 0.03]
    f = lambda cs, i: f"{min(c[i] for c in cs):+.4f}..{max(c[i] for c in cs):+.4f}"
    print(f"leg x={lx:+.1f}: X {f(cs, 0)} Y {f(cs, 1)} Z {f(cs, 2)} | pads X {f(ps, 0)} Y {f(ps, 1)} Z {f(ps, 2)}")
# cushion top profile check
top = max(v.co.z for v in cushion.data.vertices)
cen = min(v.co.z for v in cushion.data.vertices if abs(v.co.y) < 1e-6 and abs(v.co.x) < 2.0 and v.co.z > 0.5)
print(f"cushion max z {top:.4f}, centre seam z {cen:.4f}")
print("=" * 60)

glb = os.path.join(OUTD, "bench.glb")
export_glb(glb, texcoords=True)

def preview_wide(path, res=(800, 360), **kw):
    """common.preview with a wide frame: same lights, lens, samples; only the resolution differs."""
    import common
    src = open(common.__file__).read()
    src = src[src.index("def preview("):src.index("def export_glb(")]
    src = src.replace("def preview(", "def _preview_wide(").replace(
        "s.render.resolution_x = s.render.resolution_y = size", "s.render.resolution_x, s.render.resolution_y = RES")
    ns = dict(common.__dict__, RES=res)
    exec(src, ns)
    ns["_preview_wide"](path, **kw)

if os.environ.get("PREVIEW", "1") == "1":
    views = os.environ.get("VIEWS", "full,close").split(",")
    cfg = {
        "full": dict(elev=18, azim=25, dist_scale=1.85),
        "close": dict(elev=20, azim=-30, dist_scale=0.34, target=Vector((-2.05, -0.03, 0.28))),
        "top": dict(elev=35, azim=-20, dist_scale=0.12, target=Vector((-2.15, -0.05, 0.5))),
        "end": dict(elev=25, azim=-60, dist_scale=0.12, target=Vector((-2.25, -0.05, 0.47))),
        "under": dict(elev=2, azim=-15, dist_scale=0.16, target=Vector((-2.1, 0, 0.2))),
    }
    for vname in views[:2]:
        name = "bench.png" if vname == "full" else f"bench_{vname}.png"
        (preview_wide if vname == "full" else preview)(os.path.join(OUTD, name), **cfg[vname])
