"""Locker-room bench (matches `Bench` in src/components/clubhouse/Lockers.tsx).

Blender Z-up, metres. Origin = the Bench group origin (floor, centred under the bench).
three.js (x, y, z) = Blender (x, z, -y); Blender -Y is the front.

Five channel-quilted seat pads (one per locker) with piped edges and stitched
seams, on a solid oak board with eased edges; welded steel sled legs on mount
plates, a back stretcher, levelling feet with rubber pads; the LED strip under
the front of the board.

Every mesh has two UV layers: "UVMap" (the Shelf's oak mapping; a copy of
UVLight elsewhere) and "UVLight": non-overlapping, all objects packed together
into one 0-1 square, for baked light maps.

Env: PREVIEW=0 skips renders, VIEWS=full,close (default) or any of
full/close/legs/end/under. OUTD=dir for the GLB and renders.
"""
import sys, os, math
sys.path.append(os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")))
from common import *
from mathutils import Vector, Matrix

reset()
OUTD = os.environ.get("OUTD") or os.path.join(OUT, "agent-furniture")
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
    _m.use_backface_culling = True  # single-sided: closed solids, or open edges hidden (under piping, inside leather)

W = 4.7                                   # N * (LW + GAP)
JOINTS = [-1.41, -0.47, 0.47, 1.41]       # between lockers: the pads split here, and so do long light-map islands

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

def smoothstep(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)

def band(bm, outer, inner):
    """Faces between two closed loops listed in the same (CCW from outside) order. `inner` may
    repeat a vertex (corner fans): those spans become triangles."""
    n = len(outer)
    for k in range(n):
        a, b, c, d = outer[k], outer[(k + 1) % n], inner[(k + 1) % n], inner[k]
        bm.faces.new((a, b, d) if c is d else (a, b, c, d))

def bisect_x(bm, xs):
    for x in xs:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(x, 0, 0), plane_no=(1, 0, 0))

def custom_normals(me, vnorm, flat_ngons=True):
    """Analytic per-vertex normals (vnorm: vertex index -> Vector); other verts and n-gon caps get face normals."""
    smooth_all(me)
    ln = [None] * len(me.loops)
    for p in me.polygons:
        flat = flat_ngons and p.loop_total > 4
        for li in p.loop_indices:
            vi = me.loops[li].vertex_index
            ln[li] = tuple(p.normal) if (flat or vi not in vnorm) else tuple(vnorm[vi])
    me.normals_split_custom_set(ln)

def weighted_normals(ob):
    """Large flat faces keep flat shading, narrow bevels between them shade round."""
    smooth_all(ob.data)
    m = ob.modifiers.new("WN", "WEIGHTED_NORMAL")
    m.mode = "FACE_AREA"
    m.weight = 100
    m.keep_sharp = True
    apply_modifiers(ob)

def lathe_bm(bm, points, segments, at):
    """Spin an (r, z) outline round a vertical axis through `at` (x, y) into bm. Returns the new faces."""
    verts = [bm.verts.new((r, 0, z)) for r, z in points]
    edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
    bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=segments, use_duplicate=False)
    # everything the spin made is connected to the profile: collect it by walking
    stack, seen = list(verts), set(verts)
    while stack:
        v = stack.pop()
        for e in v.link_edges:
            o = e.other_vert(v)
            if o not in seen:
                seen.add(o)
                stack.append(o)
    bmesh.ops.remove_doubles(bm, verts=list(seen), dist=1e-7)
    seen = [v for v in seen if v.is_valid]
    bmesh.ops.translate(bm, vec=(at[0], at[1], 0), verts=seen)
    faces = list({f for v in seen for f in v.link_faces})
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    return faces

# ---------------------------------------------------------------- 1. cushion: five channel-quilted seat pads
ZB, ZS = 0.42, 0.5035          # pad bottom (on the oak), seam between top panel and boxing (piping centre)
HY = 0.216                     # outline half-depth; the piping stands 4 mm proud, so the bench is still 0.44 deep
RC, NA = 0.035, 4              # plan corner radius, interior verts per corner arc
PIPE_R, PIPE_O = 0.0035, -0.0005   # piping cord radius, its centre's inset from the outline (negative = outside)
PIPE_OUT = PIPE_R - PIPE_O     # 0.004
N_CH = 6                       # channels per pad, running front to back
R_H, PUFF, DR, DF = 0.0065, 0.0105, 0.03, 0.07   # edge roll height/width, channel puff height, puff fade-in width
SEAM_IN = 0.0025               # the top panel's edge, tucked under the piping
TOP_RINGS = [SEAM_IN, 0.006, 0.012, 0.021]        # insets of the rolled edge's rings (then the top grid at RC)
DROWS = [RC, 0.05, 0.07, 0.095, 0.13, 0.17]       # grid rows, by distance from the front / back edge
YS = [-(HY - d) for d in DROWS] + [0.0] + [HY - d for d in reversed(DROWS)]
A1, A2, A3 = 0.004, 0.013, 0.033                  # grid columns either side of each channel seam
# boxing (side panel) profile: (inset from outline, z), bottom (tucked under) to the seam (under the piping)
SIDE = [(0.010, ZB), (0.0048, 0.4206), (0.0018, 0.4226), (0.0004, 0.4258), (-0.0007, 0.4315), (-0.0017, 0.4440),
        (-0.0022, 0.4590), (-0.0022, 0.4740), (-0.0016, 0.4870), (-0.0004, 0.4965), (0.0020, 0.5025)]

class Pad:
    def __init__(self, xa, xb):
        self.xa, self.xb = xa, xb
        self.cx, self.hx = (xa + xb) / 2, (xb - xa) / 2
        self.cw = (xb - xa) / N_CH
        self.seams = [xa + k * self.cw for k in range(1, N_CH)]

    def chan(self, x):
        """0 at a channel seam (or the pad end), 1 mid-channel: a puffed, round-shouldered profile."""
        rel = (x - self.xa) / self.cw
        k = min(max(int(math.floor(rel)), 0), N_CH - 1)
        u = max(1.0 - abs(rel - k - 0.5) * 2, 0.0)
        return (1 - (1 - u) ** 2) ** 0.6

    def height(self, x, y, d):
        """Top surface at plan (x, y), d = distance in from the outline."""
        dp = max(d - SEAM_IN, 0.0)
        t = min(dp / DR, 1.0)
        roll = R_H * math.sqrt(1 - (1 - t) ** 2)
        return ZS + roll + smoothstep(0.0, DF, dp) * PUFF * self.chan(x)

    def dist(self, x, y):  # inside the corner centres' rectangle
        return min(self.hx - abs(x - self.cx), HY - abs(y))

    def columns(self):
        L = self.xb - self.xa
        cw = self.cw
        loc = [k * cw + t for k in range(N_CH) for t in (0, A1, A2, A3, cw / 2, cw - A3, cw - A2, cw - A1)]
        loc = sorted(p for p in loc if RC + 0.003 < p < L - RC - 0.003)
        return [self.xa + p for p in [RC] + loc + [L - RC]]

    def ring(self, o, xs, ys):
        """Plan points of the outline inset by o, CCW from above, starting at the front-left straight."""
        cx, hx = self.cx, self.hx
        r = RC - o
        arcs = [((cx + hx - RC, -(HY - RC)), -math.pi / 2), ((cx + hx - RC, HY - RC), 0.0),
                ((cx - hx + RC, HY - RC), math.pi / 2), ((cx - hx + RC, -(HY - RC)), math.pi)]
        def arc(i):
            (ax, ay), a0 = arcs[i]
            return [(ax + r * math.cos(a0 + k / (NA + 1) * math.pi / 2), ay + r * math.sin(a0 + k / (NA + 1) * math.pi / 2))
                    for k in range(1, NA + 1)]
        pts = [(x, -(HY - o)) for x in xs] + arc(0)
        pts += [(cx + hx - o, y) for y in ys] + arc(1)
        pts += [(x, HY - o) for x in reversed(xs)] + arc(2)
        pts += [(cx - hx + o, y) for y in reversed(ys)] + arc(3)
        return pts

def partners(grid, nx, ny):
    """The top grid's boundary, aligned with Pad.ring order (each corner arc fans into a grid corner)."""
    P = [grid[0][j] for j in range(nx)] + [grid[0][nx - 1]] * NA
    P += [grid[i][nx - 1] for i in range(ny)] + [grid[ny - 1][nx - 1]] * NA
    P += [grid[ny - 1][j] for j in reversed(range(nx))] + [grid[ny - 1][0]] * NA
    P += [grid[i][0] for i in reversed(range(ny))] + [grid[0][0]] * NA
    return P

edges_x = [-W / 2] + JOINTS + [W / 2]
PADS = []
for i in range(5):
    a, b = edges_x[i], edges_x[i + 1]
    PADS.append(Pad(a + PIPE_OUT + (0.0 if i == 0 else 0.001), b - PIPE_OUT - (0.0 if i == 4 else 0.001)))

bm = bmesh.new()
cap_faces = []
for pad in PADS:
    xs = pad.columns()
    # top panel: rolled edge rings, then the quilted grid
    rings = [[bm.verts.new((x, y, pad.height(x, y, o))) for x, y in pad.ring(o, xs, YS)] for o in TOP_RINGS]
    grid = [[bm.verts.new((x, y, pad.height(x, y, pad.dist(x, y)))) for x in xs] for y in YS]
    for k in range(len(rings) - 1):
        band(bm, rings[k], rings[k + 1])
    band(bm, rings[-1], partners(grid, len(xs), len(YS)))
    for i in range(len(YS) - 1):
        for j in range(len(xs) - 1):
            bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
    # boxing: separate panel, its top edge tucked under the piping
    br = [[bm.verts.new((x, y, z)) for x, y in pad.ring(o, [xs[0], xs[-1]], [YS[0], YS[-1]])] for o, z in SIDE]
    for k in range(len(br) - 1):
        band(bm, br[k], br[k + 1])
    cap_faces.append(bm.faces.new(list(reversed(br[0]))))
for f in cap_faces:
    for e in f.edges:
        e.smooth = False
cushion = obj_from_bmesh(bm, "Cushion", M_LEATHER)

# ---------------------------------------------------------------- 1b. piping (welt cord round each pad's top seam)
NP, NPR = 6, 8
bm = bmesh.new()
for pad in PADS:
    cx, hx = pad.cx, pad.hx
    r = RC - PIPE_O
    path = []
    for (ax, ay), a0 in [((cx + hx - RC, -(HY - RC)), -math.pi / 2), ((cx + hx - RC, HY - RC), 0.0),
                         ((cx - hx + RC, HY - RC), math.pi / 2), ((cx - hx + RC, -(HY - RC)), math.pi)]:
        for k in range(NP + 1):
            a = a0 + k / NP * math.pi / 2
            path.append(((ax + r * math.cos(a), ay + r * math.sin(a)), (math.cos(a), math.sin(a))))
    rings = []
    for (px, py), (nx, ny) in path:
        rings.append([bm.verts.new((px + PIPE_R * math.cos(t) * nx, py + PIPE_R * math.cos(t) * ny, ZS + PIPE_R * math.sin(t)))
                      for t in (k / NPR * math.tau for k in range(NPR))])
    P = len(rings)
    for i in range(P):
        for k in range(NPR):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % NPR], rings[(i + 1) % P][(k + 1) % NPR], rings[(i + 1) % P][k]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
piping = obj_from_bmesh(bm, "CushionPiping", M_LEATHER)

# ---------------------------------------------------------------- 2. stitching: lock-stitch thread in each channel seam
# One continuous thread per seam: each stitch lies on the leather, then the thread dives into the
# needle hole and comes up for the next, so every seam is one strip (one light-map island).
SL, PITCH, SW, LIFT, DIVE = 0.0062, 0.0095, 0.0013, 0.00075, 0.00045   # tent stitch: holes DIVE under, peak LIFT over
SEAM_END = 0.016               # stitching stops this far in from the piping
bm = bmesh.new()
stitch_uv = {}                 # vertex index -> (u, v) of its seam's strip
ribbons = 0
for pad in PADS:
    for sx in pad.seams:
        y0, y1 = -(HY - SEAM_END), HY - SEAM_END
        n = int((y1 - y0 - SL) / PITCH) + 1
        start = (y0 + y1) / 2 - ((n - 1) * PITCH + SL) / 2
        path = []              # (y, z offset from the surface)
        # needle hole (under the leather), stitch peak (over it), next hole...: ~6 mm shows per 9.5 mm pitch
        for k in range(n + 1):
            path.append((start + k * PITCH, -DIVE))
            if k < n:
                path.append((start + (k + 0.5) * PITCH, LIFT))
        surf = lambda x, y: pad.height(x, y, pad.dist(x, y))
        pairs, s = [], 0.0
        prev = None
        for y, dz in path:
            L = Vector((sx - SW / 2, y, surf(sx - SW / 2, y) + dz))
            R = Vector((sx + SW / 2, y, surf(sx + SW / 2, y) + dz))
            mid = (L + R) / 2
            if prev is not None:
                s += (mid - prev).length
            prev = mid
            vl, vr = bm.verts.new(L), bm.verts.new(R)
            pairs.append((vl, vr, s))
        for (a, b, _), (c, d, _) in zip(pairs, pairs[1:]):
            bm.faces.new((a, b, d, c))
        for vl, vr, s in pairs:
            stitch_uv[vl] = (s, ribbons * 0.01)
            stitch_uv[vr] = (s, ribbons * 0.01 + SW)
        ribbons += 1
bm.verts.index_update()
stitch_uv = {v.index: uv for v, uv in stitch_uv.items()}
stitching = obj_from_bmesh(bm, "Stitching", M_STITCH)

# ---------------------------------------------------------------- 3. oak board (solid, eased edges)
OX, OY, OZ0, OZ1 = 2.33, 0.2, 0.38, 0.42
bm = bmesh.new()
box_bm(bm, (-OX, -OY, OZ0), (OX, OY, OZ1))
vert_e = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-6]
bmesh.ops.bevel(bm, geom=vert_e, offset=0.010, segments=3, affect="EDGES", profile=0.5)          # rounded plan corners
bot_e = [e for e in bm.edges if all(abs(v.co.z - OZ0) < 1e-6 for v in e.verts)]
bmesh.ops.bevel(bm, geom=bot_e, offset=0.006, segments=3, affect="EDGES", profile=0.5)           # round-over underneath
top_e = [e for e in bm.edges if all(abs(v.co.z - OZ1) < 1e-6 for v in e.verts)]
bmesh.ops.bevel(bm, geom=top_e, offset=0.0025, segments=2, affect="EDGES", profile=0.5)          # eased top arris
bisect_x(bm, JOINTS)
oak = obj_from_bmesh(bm, "Shelf", M_OAK)
weighted_normals(oak)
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

# ---------------------------------------------------------------- 4. steel sled legs (+ 6. LED channel)
LEG_X = [-2.1, -0.7, 0.7, 2.1]
TA, TB, TRC, TSEG = 0.025, 0.01, 0.004, 4           # 50 x 20 rectangular tube: half-width (X), half-thickness, corner r
PLATE_T = 0.004
PY0, PY1, PZ0, PZ1, PR, PSEG = -0.09, 0.19, 0.022, 0.38 - PLATE_T - TB, 0.035, 8   # centreline loop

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
U = [(-0.178, 0.368), (-0.1765, 0.368), (-0.1765, 0.3785), (-0.1635, 0.3785), (-0.1635, 0.368),
     (-0.162, 0.368), (-0.162, 0.38), (-0.178, 0.38)]
CX = 2.3
ends = [[bm.verts.new((x, y, z)) for y, z in U] for x in (-CX, CX)]
for k in range(len(U)):
    a, b = ends[0][k], ends[0][(k + 1) % len(U)]
    c, d = ends[1][(k + 1) % len(U)], ends[1][k]
    bm.faces.new((a, b, c, d))
bm.faces.new(ends[0])
bm.faces.new(list(reversed(ends[1])))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.verts.index_update()
vn = {v.index: n for v, n in vnorm.items()}
bisect_x(bm, JOINTS)   # only cuts the channel (legs sit clear of the joints)
legs = obj_from_bmesh(bm, "Legs", M_STEEL)
custom_normals(legs.data, vn)

# ---------------------------------------------------------------- 4b. mount plates (welded to each leg, screwed to the oak)
PL_X, PL_Y0, PL_Y1, PL_R = 0.032, -0.135, 0.195, 0.008
bm = bmesh.new()
for lx in LEG_X:
    box_bm(bm, (lx - PL_X, PL_Y0, 0.38 - PLATE_T), (lx + PL_X, PL_Y1, 0.38))
vert_e = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-6]
bmesh.ops.bevel(bm, geom=vert_e, offset=PL_R, segments=3, affect="EDGES", profile=0.5)
bot_e = [e for e in bm.edges if all(abs(v.co.z - (0.38 - PLATE_T)) < 1e-6 for v in e.verts)]
bmesh.ops.bevel(bm, geom=bot_e, offset=0.0008, segments=1, affect="EDGES", profile=0.5)
# pan-head screws through the plate's front overhang
for lx in LEG_X:
    for sx in (lx - 0.016, lx + 0.016):
        lathe_bm(bm, [(0.0, 0.3735), (0.0026, 0.3737), (0.0039, 0.3746), (0.0042, 0.3758), (0.0042, 0.3762),
                      (0.0, 0.3762)], 10, (sx, -0.118))
plates = obj_from_bmesh(bm, "MountPlates", M_STEEL)
weighted_normals(plates)

# ---------------------------------------------------------------- 4c. back stretcher (40 x 15 tube, welded between the legs)
SA, SB, SRC, SSEG, SY, SZ = 0.0075, 0.015, 0.003, 3, PY1, 0.15
sprof = []
for ci, (sy_, sz_) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
    for k in range(SSEG + 1):
        a = (ci + k / SSEG) * math.pi / 2
        sprof.append((sy_ * (SA - SRC) + SRC * math.cos(a), sz_ * (SB - SRC) + SRC * math.sin(a), math.cos(a), math.sin(a)))
bm = bmesh.new()
vnorm = {}
for x0, x1 in zip(LEG_X, LEG_X[1:]):
    xa, xb = x0 + TA, x1 - TA
    # weld beads: the profile swells ~1 mm over the last 4 mm at each end
    stations = [(xa, 0.0011), (xa + 0.0018, 0.0009), (xa + 0.0045, 0.0), (xb - 0.0045, 0.0), (xb - 0.0018, 0.0009), (xb, 0.0011)]
    rings = []
    for x, grow in stations:
        ring = []
        for oy, oz, ny, nz in sprof:
            v = bm.verts.new((x, SY + oy + grow * ny, SZ + oz + grow * nz))
            vnorm[v] = Vector((0, ny, nz))
            ring.append(v)
        rings.append(ring)
    Q = len(sprof)
    for i in range(len(rings) - 1):
        for k in range(Q):
            a, b = rings[i][k], rings[i][(k + 1) % Q]
            c, d = rings[i + 1][(k + 1) % Q], rings[i + 1][k]
            bm.faces.new((a, d, c, b))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.verts.index_update()
vn = {v.index: n for v, n in vnorm.items()}
stretcher = obj_from_bmesh(bm, "Stretcher", M_STEEL)
custom_normals(stretcher.data, vn)

# ---------------------------------------------------------------- 5. levelling feet: rubber pads + steel stem and lock nut
PAD_Y = [-0.037, 0.137]
FOOT_R, FOOT_H = 0.016, 0.0076
bm = bmesh.new()
for lx in LEG_X:
    for py in PAD_Y:
        lathe_bm(bm, [(0.0, 0.0), (0.0135, 0.0), (0.0153, 0.0006), (0.016, 0.0018), (0.016, 0.0058),
                      (0.0152, 0.0071), (0.0135, 0.0076), (0.0, FOOT_H)], 16, (lx, py))
pads = obj_from_bmesh(bm, "FootPads", M_RUBBER)
pads.data.set_sharp_from_angle(angle=math.radians(60))

bm = bmesh.new()
for lx in LEG_X:
    for py in PAD_Y:
        # the glide's hex boss (lock nut on the threaded stem), seated in the rubber
        lathe_bm(bm, [(0.0, FOOT_H - 0.0004), (0.0066, FOOT_H - 0.0004), (0.0075, 0.0080), (0.0075, 0.0113), (0.0066, 0.0120),
                      (0.0, 0.0120)], 6, (lx, py))
stems = obj_from_bmesh(bm, "FootStems", M_STEEL)
stems.data.set_sharp_from_angle(angle=math.radians(35))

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
bisect_x(bm, JOINTS)
led = obj_from_bmesh(bm, "LED", M_LED)
led.data.set_sharp_from_angle(angle=math.radians(50))

# ---------------------------------------------------------------- 7. light-map UVs ("UVLight")
scene = bpy.context.scene
MESHES = [o for o in scene.objects if o.type == "MESH"]
for o in MESHES:
    me = o.data
    if "UVMap" not in me.uv_layers:
        me.uv_layers.new(name="UVMap")
    me.uv_layers.new(name="UVLight")
    assert [l.name for l in me.uv_layers] == ["UVMap", "UVLight"], (o.name, [l.name for l in me.uv_layers])
    me.uv_layers.active = me.uv_layers["UVLight"]

# the threads: one strip per seam, laid out by length along the thread
uvl = stitching.data.uv_layers["UVLight"].data
for li, lp in enumerate(stitching.data.loops):
    uvl[li].uv = stitch_uv[lp.vertex_index]

def edit(objs, fn):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    fn()
    bpy.ops.object.mode_set(mode="OBJECT")

scene.tool_settings.use_uv_select_sync = True
others = [o for o in MESHES if o is not stitching]
edit(others, lambda: bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02, scale_to_bounds=False))

def move_loops(me, polys, fn):
    data = me.uv_layers["UVLight"].data
    for p in polys:
        for li in p.loop_indices:
            data[li].uv = fn(Vector(data[li].uv))

# long islands are cut at the locker joints so the square isn't one 4.7 m strip
for o in others:
    me = o.data
    for c in range(len(JOINTS) + 1):
        polys = [p for p in me.polygons if sum(p.center.x > j for j in JOINTS) == c]
        move_loops(me, polys, lambda uv, c=c: uv + Vector((3.0 * c, 0.0)))

# ring-shaped islands (piping top/bottom, the pads' tucked-under bottoms, the leg loops' flat sides) would
# pack as hollow frames: cut them into one strip per side
def side_split(o, polys, key):
    for p in polys:
        k = key(p.center)
        move_loops(o.data, [p], lambda uv, k=k: uv + Vector((0.0, 3.0 * (k + 1))))
def pad_side(c):
    pad = min(PADS, key=lambda q: abs(q.cx - c.x))
    d = [HY + c.y, HY - c.y, c.x - pad.xa, pad.xb - c.x]
    return d.index(min(d))
def loop_side(c):
    d = [c.y - PY0, PY1 - c.y, c.z - PZ0, PZ1 - c.z]
    return d.index(min(d))
side_split(piping, list(piping.data.polygons), pad_side)
side_split(cushion, [p for p in cushion.data.polygons if p.normal.z < 0.4 and p.loop_total <= 4], pad_side)
side_split(legs, [p for p in legs.data.polygons if abs(p.normal.x) > 0.5 and p.center.y > -0.15], loop_side)

edit(MESHES, lambda: bpy.ops.uv.average_islands_scale())

# faces nobody sees (pad bottoms on the oak, the oak's top under the pads) get a fifth of the resolution
HIDDEN = []
for p in cushion.data.polygons:
    if p.normal.z < -0.99 and p.loop_total > 4:   # the bottom caps
        HIDDEN.append((cushion, p))
for p in oak.data.polygons:
    if p.normal.z > 0.99 and p.center.z > OZ1 - 1e-4:
        HIDDEN.append((oak, p))
for n, (o, p) in enumerate(HIDDEN):
    data = o.data.uv_layers["UVLight"].data
    cen = sum((Vector(data[li].uv) for li in p.loop_indices), Vector((0.0, 0.0))) / p.loop_total
    move_loops(o.data, [p], lambda uv, cen=cen, n=n: (uv - cen) * 0.2 + Vector((50.0 + n, 50.0)))

ops_props = [p.identifier for p in bpy.ops.uv.pack_islands.get_rna_type().properties if p.identifier != "rna_type"]
print("pack_islands props:", ops_props)
pk = dict(rotate=True, margin=0.004)
if "margin_method" in ops_props:
    pk["margin_method"] = "FRACTION"
edit(MESHES, lambda: bpy.ops.uv.pack_islands(**pk))

for o in MESHES:
    me = o.data
    if o is not oak:   # UVMap = a copy of UVLight
        src, dst = me.uv_layers["UVLight"].data, me.uv_layers["UVMap"].data
        for li in range(len(me.loops)):
            dst[li].uv = src[li].uv
    me.uv_layers.active = me.uv_layers["UVMap"]
    me.uv_layers["UVMap"].active_render = True

# ---------------------------------------------------------------- checks
bpy.context.view_layer.update()
print("=" * 60)
tot3, tot_uv = 0.0, 0.0
import numpy as np
for o in MESHES:
    assert o.name == o.data.name, (o.name, o.data.name)
    assert o.matrix_world == Matrix.Identity(4)
    me = o.data
    cs = [v.co for v in me.vertices]
    lo = [min(c[i] for c in cs) for i in range(3)]
    hi = [max(c[i] for c in cs) for i in range(3)]
    me.calc_loop_triangles()
    a3 = sum(p.area for p in me.polygons)
    uvd = me.uv_layers["UVLight"].data
    auv = 0.0
    for t in me.loop_triangles:
        (u0, v0), (u1, v1), (u2, v2) = (uvd[l].uv for l in t.loops)
        auv += abs((u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0)) / 2
    tot3 += a3
    tot_uv += auv
    print(f"{o.name:13s} {me.materials[0].name:8s} tris={len(me.loop_triangles):6d} "
          f"X {lo[0]:+.4f}..{hi[0]:+.4f}  Y {lo[1]:+.4f}..{hi[1]:+.4f}  Z {lo[2]:.4f}..{hi[2]:.4f}  "
          f"uv={[l.name for l in me.uv_layers]} active={me.uv_layers.active.name} "
          f"texel={math.sqrt(auv / a3) if a3 else 0:.4f} uv/m")
print("triangles:", tri_count())
print(f"UVLight: square used {tot_uv:.3f}, mean density {math.sqrt(tot_uv / tot3):.4f} uv/m "
      f"(1024 px -> {1 / (1024 * math.sqrt(tot_uv / tot3)) * 100:.2f} cm/texel)")

# overlap check: rasterise every UVLight triangle at 1024^2 (texel centres), count texels hit by two islands
RES = 1024
owner = np.full((RES, RES), -1, dtype=np.int64)
clash = 0
oob = 0
isl_base = 0
for o in MESHES:
    me = o.data
    uvd = me.uv_layers["UVLight"].data
    # islands per object via loop-uv connectivity (union-find over faces sharing an edge with equal uvs)
    parent = list(range(len(me.polygons)))
    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a
    edge_faces = {}
    for p in me.polygons:
        for li in p.loop_indices:
            e = me.loops[li].edge_index
            edge_faces.setdefault(e, []).append((p.index, li))
    for e, lst in edge_faces.items():
        if len(lst) == 2:
            (fa, la), (fb, lb) = lst
            ev = me.edges[e].vertices
            def uvs_of(f, v):
                for li in me.polygons[f].loop_indices:
                    if me.loops[li].vertex_index == v:
                        return tuple(round(c, 6) for c in uvd[li].uv)
            if all(uvs_of(fa, v) == uvs_of(fb, v) for v in ev):
                ra, rb = find(fa), find(fb)
                if ra != rb:
                    parent[ra] = rb
    roots = {}
    for t in me.loop_triangles:
        isl = isl_base + roots.setdefault(find(t.polygon_index), len(roots))
        pts = np.array([uvd[l].uv for l in t.loops]) * RES - 0.5
        if (pts < -0.5 - 1e-3).any() or (pts > RES - 0.5 + 1e-3).any():
            oob += 1
        x0, y0 = np.floor(pts.min(0)).astype(int)
        x1, y1 = np.ceil(pts.max(0)).astype(int)
        x0, y0 = max(x0, 0), max(y0, 0)
        x1, y1 = min(x1, RES - 1), min(y1, RES - 1)
        if x1 < x0 or y1 < y0:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        (ax_, ay_), (bx_, by_), (cx_, cy_) = pts
        den = (by_ - cy_) * (ax_ - cx_) + (cx_ - bx_) * (ay_ - cy_)
        if abs(den) < 1e-12:
            continue
        l1 = ((by_ - cy_) * (X - cx_) + (cx_ - bx_) * (Y - cy_)) / den
        l2 = ((cy_ - ay_) * (X - cx_) + (ax_ - cx_) * (Y - cy_)) / den
        inside = (l1 >= 0) & (l2 >= 0) & (l1 + l2 <= 1)
        sub = owner[y0:y1 + 1, x0:x1 + 1]
        clash += int(((sub >= 0) & (sub != isl) & inside).sum())
        sub[inside & (sub < 0)] = isl
    isl_base += len(roots) + 1
    print(f"  {o.name}: {len(roots)} UVLight islands")
print(f"UVLight overlap: {clash} texels claimed by two islands; {oob} triangles outside 0-1; "
      f"coverage {(owner >= 0).mean():.3f}")
if os.environ.get("UVPNG"):   # the layout, one colour per island, for checking by eye
    rng_ = np.random.default_rng(1)
    pal = rng_.uniform(0.25, 1.0, (isl_base + 1, 3))
    rgba = np.zeros((RES, RES, 4), dtype=np.float32)
    rgba[..., 3] = 1
    m = owner >= 0
    rgba[m, :3] = pal[owner[m]]
    img = bpy.data.images.new("uvlight", RES, RES)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = os.environ["UVPNG"]
    img.file_format = "PNG"
    img.save()

# open edges: the pads' top panels and boxings are open shells meeting under the piping; the threads are strips
for o in MESHES:
    bmc = bmesh.new()
    bmc.from_mesh(o.data)
    bad = sum(1 for e in bmc.edges if len(e.link_faces) != 2)
    print(f"{o.name}: non-manifold edges = {bad}")
    bmc.free()
for lx in LEG_X:
    cs = [v.co for v in legs.data.vertices if abs(v.co.x - lx) < 0.03 and v.co.y > -0.15]
    ps = [v.co for v in pads.data.vertices if abs(v.co.x - lx) < 0.03]
    f = lambda cs, i: f"{min(c[i] for c in cs):+.4f}..{max(c[i] for c in cs):+.4f}"
    print(f"leg x={lx:+.1f}: X {f(cs, 0)} Y {f(cs, 1)} Z {f(cs, 2)} | pads X {f(ps, 0)} Y {f(ps, 1)} Z {f(ps, 2)}")
top = max(v.co.z for v in cushion.data.vertices)
p2 = PADS[2]
print(f"cushion max z {top:.4f}; under the laptop (x -0.22, y -0.06): {p2.height(-0.22, -0.06, p2.dist(-0.22, -0.06)):.4f}; "
      f"seam valley {p2.height(p2.seams[1], 0.0, p2.dist(p2.seams[1], 0.0)):.4f}")
down = sum(1 for p in cushion.data.polygons if p.normal.z < -0.3 and p.center.z > 0.5)
print(f"cushion top faces pointing down: {down}")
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
        "close": dict(elev=26, azim=-28, dist_scale=0.15, target=Vector((-0.62, -0.1, 0.47))),
        "legs": dict(elev=12, azim=-35, dist_scale=0.34, target=Vector((-2.05, -0.03, 0.25))),
        "end": dict(elev=25, azim=-60, dist_scale=0.12, target=Vector((-2.25, -0.05, 0.45))),
        "under": dict(elev=-8, azim=-20, dist_scale=0.2, target=Vector((-2.1, 0, 0.25))),
    }
    for vname in views:
        name = "bench.png" if vname == "full" else f"bench_{vname}.png"
        (preview_wide if vname == "full" else preview)(os.path.join(OUTD, name), **cfg[vname])
