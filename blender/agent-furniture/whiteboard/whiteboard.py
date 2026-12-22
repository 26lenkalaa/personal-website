"""Mobile whiteboard: frame, stand and the flat Board face, for Whiteboard.tsx.

Blender is Z-up; the glTF export converts to Y-up, so three.js (x, y, z) = Blender (x, z, -y).
The board faces Blender -Y (three.js +Z). The origin is the floor under the middle of the board,
exactly like the code's whiteboard group.

Detail: an extruded aluminium edge profile (rounded lip with a shadow groove, a T-slot down the
outside) with screwed corner caps; grooved extrusion posts welded into cast collars, with a lock
knob on each collar; star knobs on the tilt pivots; T-feet with moulded end caps; split clamp
brackets on the crossbar; braked swivel casters (pressed-steel forks, ball race, hex axle bolts,
ridged brake pedals); a rolled-hem marker tray with moulded end caps.

Nodes (the site looks these up): Backing, Board, Frame, MarkerTray, Plastic, Rubber, Steel,
TrayCaps. Every mesh has two UV layers: "UVMap" (the Board's is three's PlaneGeometry mapping, the
site paints the tactics board on it) and "UVLight" (all objects packed into one 0-1 square, no
overlaps, for baked light maps), exported as TEXCOORD_0 and TEXCOORD_1.

Env:
  OUTD    output folder (default blender/out/agent-furniture)
  RENDER  comma list of previews: full, close, corner, pivot, trayend, back (default "full,close,corner,pivot");
          "none" to skip
  EXPORT  "1" (default) writes whiteboard.glb, plus an uncompressed check copy in OUTD/check
  CAPS    "1" (default) plastic corner caps on the trim
  TAG     suffix for preview file names (default "", the final names)
"""
import sys, os, math
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))     # blender/ (common.py)
from common import *
from mathutils import Vector, Matrix

OUTD = os.environ.get("OUTD") or os.path.join(OUT, "agent-furniture")
os.makedirs(OUTD, exist_ok=True)
RENDER = [r for r in os.environ.get("RENDER", "full,close,corner,pivot").split(",") if r and r != "none"]
EXPORT = os.environ.get("EXPORT", "1") == "1"
CAPS = os.environ.get("CAPS", "1") == "1"
TAG = os.environ.get("TAG", "")

reset()

# ---------------------------------------------------------------- constants (Whiteboard.tsx)
BW, BH, CY = 1.6, 1.03, 1.36
HX, Z0, Z1 = BW / 2, CY - BH / 2, CY + BH / 2      # 0.8, 0.845, 1.875
FACE_W = 0.022                                      # board face, three.js z = 0.022 -> Blender Y = -0.022
POST_X = BW / 2 + 0.07                              # 0.87
POST_H = CY + BH / 2 + 0.12                         # 1.995
CASTER_Y = 0.27
WHEEL_R, WHEEL_Z = 0.03, 0.03

M = {
    "Board": material("Board", srgb("#f4f6f8"), 0.0, 0.32),
    "Aluminium": material("Aluminium", srgb("#c5cbd5"), 0.9, 0.32),
    "Plastic": material("Plastic", srgb("#1f2430"), 0.0, 0.5),
    "Backing": material("Backing", srgb("#9aa0a8"), 0.0, 0.6),
    "Rubber": material("Rubber", srgb("#15171c"), 0.0, 0.8),
    "Steel": material("Steel", srgb("#aeb6c4"), 1.0, 0.3),
}


def add(bm, name, mat, group=None):
    ob = obj_from_bmesh(bm, name, M[mat], smooth=True)
    ob["group"] = group or mat
    return ob


# ---------------------------------------------------------------- geometry helpers
def arc(cx, cy, r, a0, a1, n):
    """Points on an arc, degrees, both ends included."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)),
             cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def rrect(wx, wy, r, n=4, cx=0.0, cy=0.0):
    pts = []
    for qx, qy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        pts += arc(cx + qx * (wx / 2 - r), cy + qy * (wy / 2 - r), r, a0, a0 + 90, n)
    return pts


def resample(path, step):
    """Closed polyline -> points about `step` apart (corners kept)."""
    out = []
    for i in range(len(path)):
        a, b = Vector(path[i]), Vector(path[(i + 1) % len(path)])
        k = max(1, round((b - a).length / step))
        out += [tuple(a.lerp(b, j / k)) for j in range(k)]
    return out


def signed_area(pts):
    return 0.5 * sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))


def prism(outline, s0, s1, to3d, caps=(True, True), bm=None):
    """Extrude a 2D outline (p, q) along s from s0 to s1; to3d(p, q, s) -> xyz.
    Faces are oriented outward explicitly (works for open prisms and concave outlines)."""
    bm = bm or bmesh.new()
    pts = outline if signed_area(outline) > 0 else outline[::-1]   # CCW in (p, q)
    n = len(pts)
    lo = [bm.verts.new(to3d(p, q, s0)) for p, q in pts]
    hi = [bm.verts.new(to3d(p, q, s1)) for p, q in pts]
    sides = [bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i])) for i in range(n)]
    # expected outward direction of side 0: the 2D right-hand normal of a CCW edge
    (p0, q0), (p1, q1) = pts[0], pts[1]
    nx, ny = (q1 - q0), -(p1 - p0)
    pm, qm = (p0 + p1) / 2, (q0 + q1) / 2
    exp = Vector(to3d(pm + nx, qm + ny, s0)) - Vector(to3d(pm, qm, s0))
    sides[0].normal_update()
    if sides[0].normal.dot(exp) < 0:
        bmesh.ops.reverse_faces(bm, faces=sides)
    axis = Vector(to3d(pts[0][0], pts[0][1], s1)) - Vector(to3d(pts[0][0], pts[0][1], s0))
    if caps[0]:
        f = bm.faces.new(lo)
        f.normal_update()
        if f.normal.dot(axis) > 0:
            f.normal_flip()
    if caps[1]:
        f = bm.faces.new(hi)
        f.normal_update()
        if f.normal.dot(axis) < 0:
            f.normal_flip()
    return bm


def loft(outlines, to3d, caps=(True, True)):
    """Loft equal-length outlines [(s, [(p, q)...]), ...] (e.g. a tapered collar)."""
    bm = bmesh.new()
    rings = []
    for s, pts in outlines:
        pts = pts if signed_area(pts) > 0 else pts[::-1]
        rings.append([bm.verts.new(to3d(p, q, s)) for p, q in pts])
    n = len(rings[0])
    faces = []
    for r0, r1 in zip(rings, rings[1:]):
        faces += [bm.faces.new((r0[i], r0[(i + 1) % n], r1[(i + 1) % n], r1[i])) for i in range(n)]
    if caps[0]:
        faces.append(bm.faces.new(rings[0]))
    if caps[1]:
        faces.append(bm.faces.new(rings[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def bevel(bm, width, segs, pred=None, min_angle=40.0):
    edges = [e for e in bm.edges if e.is_manifold and e.calc_face_angle(0) > math.radians(min_angle)
             and (pred is None or pred(e))]
    if edges:
        verts = list({v for e in edges for v in e.verts})
        bmesh.ops.bevel(bm, geom=edges + verts, offset=width, offset_type="OFFSET", segments=segs,
                        profile=0.5, affect="EDGES", clamp_overlap=True)
    return bm


def lathe2(hr, segments, axis, center, bm=None, phase=0.0):
    """Revolve (h, r) points around an axis ('X', 'Y' or 'Z') through `center`; h is measured
    along the axis from the centre. Points with r = 0 become poles. Faces end up facing outward."""
    bm = bm or bmesh.new()
    c = Vector(center)

    def P(h, r, a):
        u, v = r * math.cos(a), r * math.sin(a)
        if axis == "X":
            return c + Vector((h, u, v))
        if axis == "Y":
            return c + Vector((u, h, v))
        return c + Vector((u, v, h))

    rings = []
    for h, r in hr:
        if r < 1e-9:
            rings.append([bm.verts.new(P(h, 0, 0))] * segments)
        else:
            rings.append([bm.verts.new(P(h, r, phase + math.tau * i / segments)) for i in range(segments)])
    faces = []
    for r0, r1 in zip(rings, rings[1:]):
        for i in range(segments):
            j = (i + 1) % segments
            q = [r0[i], r0[j], r1[j], r1[i]]
            q = [v for k, v in enumerate(q) if v not in q[:k]]   # collapse poles to triangles
            if len(q) >= 3:
                faces.append(bm.faces.new(q))
    # outward by majority: the area-weighted radial component of the normals must be positive
    ax = {"X": Vector((1, 0, 0)), "Y": Vector((0, 1, 0)), "Z": Vector((0, 0, 1))}[axis]
    score = 0.0
    for f in faces:
        f.normal_update()
        m = f.calc_center_median() - c
        radial = m - ax * m.dot(ax)
        score += f.normal.dot(radial) * f.calc_area()
    if score < 0:
        bmesh.ops.reverse_faces(bm, faces=faces)
    return bm


def star_outline(n, lobes, core, lobe_d, lobe_r, beta=900.0, rot=math.pi / 2):
    """Lobed knob outline: a core circle smooth-maxed with `lobes` circles (smooth max = fillets)."""
    pts = []
    for i in range(n):
        th = math.tau * i / n
        terms = [core]
        for k in range(lobes):
            dl = (th - rot - k * math.tau / lobes + math.pi) % math.tau - math.pi
            ds = lobe_d * math.sin(dl)
            if abs(ds) < lobe_r:
                terms.append(lobe_d * math.cos(dl) + math.sqrt(lobe_r ** 2 - ds ** 2))
        r = math.log(sum(math.exp(beta * x) for x in terms)) / beta
        pts.append((r * math.cos(th), r * math.sin(th)))
    return pts


def weld_bead(path, z, r0, n_prof=5):
    """Convex fillet weld swept round a closed CCW (x, y) path at the foot of a wall rising from
    height z: from the flat outside, over the corner, onto the wall; alternate rings shrink a little
    for the stacked-dime ripple of a TIG weld."""
    bm = bmesh.new()
    n = len(path)
    rings = []
    for i in range(n):
        t = (Vector(path[(i + 1) % n]) - Vector(path[i - 1])).normalized()
        out = Vector((t.y, -t.x))
        r = r0 * (1.0 if i % 2 == 0 else 0.8)
        cx, cy = path[i][0] + out.x * 0.25 * r, path[i][1] + out.y * 0.25 * r
        ring = []
        for k in range(n_prof + 1):
            a = math.radians(-15 + 120 * k / n_prof)
            ring.append(bm.verts.new((cx + out.x * r * math.cos(a), cy + out.y * r * math.cos(a), z + 0.25 * r + r * math.sin(a))))
        rings.append(ring)
    for i in range(n):
        a, b = rings[i], rings[(i + 1) % n]
        for k in range(n_prof):
            bm.faces.new((a[k], b[k], b[k + 1], a[k + 1]))     # CCW path -> faces point outward
    return bm


def hex_head(axis, center, h0, h1, r, sign=1, washer=None, segs_w=16, bm=None):
    """Hex bolt head (6-sided lathe with a chamfered top) from h0 to h1 along sign * axis,
    optionally on a round washer (r_in, r_out, thickness) that starts at h0."""
    bm = bm or bmesh.new()
    if washer:
        ri, ro, t = washer
        lathe2([(sign * h0, ri), (sign * h0, ro), (sign * (h0 + t), ro), (sign * (h0 + t), ri)], segs_w, axis, center, bm=bm)
        h0 += t
    hh = h1 - h0
    lathe2([(sign * h0, 0.0), (sign * h0, r), (sign * (h1 - 0.22 * hh), r), (sign * h1, 0.78 * r), (sign * h1, 0.0)],
           6, axis, center, bm=bm, phase=math.pi / 6)
    return bm


# ---------------------------------------------------------------- the Board face (UVs = three.js PlaneGeometry)
bm = bmesh.new()
uvl = bm.loops.layers.uv.new("UVMap")
vs = [bm.verts.new((x, -FACE_W, z)) for x, z in ((-HX, Z0), (HX, Z0), (HX, Z1), (-HX, Z1))]
f = bm.faces.new(vs)
f.normal_update()
assert f.normal.y < -0.99, f.normal
for loop in f.loops:
    x, _, z = loop.vert.co
    # glTF stores v = 1 - v_blender, so v_blender = 0 at the TOP -> stored v = 1 at the top
    loop[uvl].uv = (1.0 if x > 0 else 0.0, 0.0 if z > CY else 1.0)
board = obj_from_bmesh(bm, "Board", M["Board"], smooth=False)
board["group"] = "Board"

# ---------------------------------------------------------------- back panel
bm = bmesh.new()
vs = [bm.verts.new((x, 0.0155, z)) for x, z in ((-HX, Z0), (-HX, Z1), (HX, Z1), (HX, Z0))]
f = bm.faces.new(vs)
f.normal_update()
assert f.normal.y > 0.99
ob = obj_from_bmesh(bm, "p_backing", M["Backing"], smooth=False)
ob["group"] = "Backing"


# ---------------------------------------------------------------- aluminium edge trim (extrusion profile)
def trim_profile():
    """(u outward from the face edge, w = frontness = -Y). Closed; segment 0 is the inner wall.
    Rounded lip 5 mm proud of the face with a fine shadow groove, a broad rounded shoulder, an
    accessory T-slot down the outside, a radiused back corner and the back flange."""
    P = [(0.0, -0.0175)]
    P += arc(0.0015, 0.0255, 0.0015, 180, 90, 3)          # inner wall -> lip   (0, .0255) .. (.0015, .027)
    P += [(0.0052, 0.0270), (0.0058, 0.0264), (0.0082, 0.0264), (0.0088, 0.0270)]   # shadow groove
    P += arc(0.0165, 0.0185, 0.0085, 90, 0, 8)             # shoulder -> outer side (.025, .0185)
    P += [(0.0250, 0.0040), (0.0236, 0.0040), (0.0236, 0.0052), (0.0208, 0.0052),   # T-slot
          (0.0208, -0.0012), (0.0236, -0.0012), (0.0236, 0.0000), (0.0250, 0.0000)]
    P += arc(0.0210, -0.0135, 0.0040, 0, -90, 4)           # outer side -> back (.021, -.0175)
    return P


PROF = trim_profile()
NP = len(PROF)
WTOP = max(w for _, w in PROF)
PROBE = next(k for k in range(NP) if PROF[k][1] == WTOP and PROF[(k + 1) % NP][1] == WTOP)   # lip top
CAP_L, CAP_IN = 0.04, 0.003           # corner caps cover 40 mm of each bar; bars run 3 mm into them
bm = bmesh.new()
for A, B, n in (((-HX, Z0), (HX, Z0), (0, -1)), ((HX, Z0), (HX, Z1), (1, 0)),
                ((HX, Z1), (-HX, Z1), (0, 1)), ((-HX, Z1), (-HX, Z0), (-1, 0))):
    A, B, n = Vector(A), Vector(B), Vector(n)
    t = (B - A).normalized()

    def ring(base, d):
        return [bm.verts.new((base.x + u * d.x, -w, base.y + u * d.y)) for u, w in PROF]

    if CAPS:
        e = CAP_L - CAP_IN
        rings = [ring(A + e * t, n), ring(A + CAP_L * t, n), ring(B - CAP_L * t, n), ring(B - e * t, n)]
        skip_wall, mid = {0, 2}, 1     # under the caps the cap's own inner wall replaces the bar's
    else:
        rings = [ring(A, n - t), ring(B, n + t)]   # mitre rings: corner + u * diagonal
        skip_wall, mid = set(), 0
    faces, probe = [], None
    for s, (r0, r1) in enumerate(zip(rings, rings[1:])):
        for k in range(NP):
            if k == 0 and s in skip_wall:
                continue
            k1 = (k + 1) % NP
            f = bm.faces.new((r0[k], r0[k1], r1[k1], r1[k]))
            faces.append(f)
            if k == PROBE and s == mid:
                probe = f
    probe.normal_update()
    if probe.normal.y > 0:           # the lip top must face the front (-Y)
        bmesh.ops.reverse_faces(bm, faces=faces)
add(bm, "p_trim", "Aluminium", "Frame")

# ---------------------------------------------------------------- moulded corner caps, each with a pan-head screw
if CAPS:
    L, A_, R_ = CAP_L, 0.028, 0.017
    cap2d = [(0, -L), (A_, -L)] + arc(A_ - R_, A_ - R_, R_, 0, 90, 8) + [(-L, A_), (-L, 0), (0, 0)]
    CAP_FRONT = 0.029
    for sx in (-1, 1):
        for sz in (-1, 1):
            zc = Z0 if sz < 0 else Z1
            bm = prism(cap2d, -0.02, CAP_FRONT, lambda a, b, w: (sx * (HX + a), -w, zc + sz * b))

            def local(v):
                return sx * v.co.x - HX, sz * (v.co.z - zc)

            def keep_sharp(e):
                (a0, b0), (a1, b1) = local(e.verts[0]), local(e.verts[1])
                on_a = abs(a0) < 1e-7 and abs(a1) < 1e-7 and b0 < 1e-7 and b1 < 1e-7
                on_b = abs(b0) < 1e-7 and abs(b1) < 1e-7 and a0 < 1e-7 and a1 < 1e-7
                return not (on_a or on_b)     # never bevel the inner walls or the face corner
            bevel(bm, 0.0024, 3, keep_sharp)
            add(bm, "p_cap", "Plastic")
            head = [(0.0003, 0.0031), (-0.0002, 0.0031), (-0.0006, 0.0026), (-0.0009, 0.0015), (-0.00095, 0.0)]
            add(lathe2(head, 14, "Y", (sx * (HX + 0.0125), -CAP_FRONT, zc + sz * 0.0125)), "p_capscrew", "Steel")

# ---------------------------------------------------------------- extrusion posts with plastic top caps
POST_TOP = POST_H - 0.014     # 1.981


def post_outline():
    """0.045 square extrusion, 8 mm corner radii; a stepped channel down the front and back faces,
    a fine line groove down each side face."""
    r, h = 0.008, 0.0225
    c = [arc(sx * (h - r), sy * (h - r), r, a0, a0 + 90, 6) for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270))]
    g = [(0.0058, h), (0.0050, h - 0.0012), (0.0032, h - 0.0012), (0.0032, h - 0.0024),
         (-0.0032, h - 0.0024), (-0.0032, h - 0.0012), (-0.0050, h - 0.0012), (-0.0058, h)]
    side = [(h, -0.0012), (h - 0.0006, -0.0006), (h - 0.0006, 0.0006), (h, 0.0012)]
    return c[0] + g + c[1] + [(-x, -y) for x, y in side] + c[2] + [(-x, -y) for x, y in g] + c[3] + side


for s in (-1, 1):
    x0 = s * POST_X
    bm = prism(post_outline(), 0.09, POST_TOP, lambda p, q, z: (x0 + p, q, z), caps=(False, False))
    add(bm, "p_post", "Aluminium", "Frame")
    bm = prism(rrect(0.0466, 0.0466, 0.0094, 5), POST_TOP, POST_H, lambda p, q, z: (x0 + p, q, z))
    bevel(bm, 0.0045, 4, lambda e: all(v.co.z > POST_H - 1e-6 for v in e.verts))
    bevel(bm, 0.0006, 1, lambda e: all(v.co.z < POST_TOP + 1e-6 for v in e.verts))
    add(bm, "p_postcap", "Plastic")

# ---------------------------------------------------------------- pivots: hub + washer inside, star knob outside
POST_IN, POST_OUT = POST_X - 0.0225, POST_X + 0.0225     # 0.8475, 0.8925
for s in (-1, 1):
    c = (0, 0, CY)
    bm = lathe2([(s * 0.8205, 0.0172), (s * 0.8205, 0.0175), (s * 0.8240, 0.0175), (s * 0.8490, 0.0175)], 36, "X", c)
    add(bm, "p_hub", "Plastic")
    bm = lathe2([(s * 0.8455, 0.0176), (s * 0.8455, 0.0215), (s * 0.8462, 0.0220), (s * 0.8485, 0.0220)], 36, "X", c)
    add(bm, "p_washer", "Steel")
    star = star_outline(60, 5, 0.0158, 0.0172, 0.0088)
    x_a, x_b = POST_OUT, POST_OUT + 0.016
    bm = prism(star, x_a, x_b, lambda p, q, x: (s * x, p, CY + q))
    bevel(bm, 0.0019, 3, lambda e: all(abs(v.co.x) > x_b - 1e-6 for v in e.verts))
    bevel(bm, 0.0008, 1, lambda e: all(abs(v.co.x) < x_a + 1e-6 for v in e.verts))
    add(bm, "p_star", "Plastic")
    bm = lathe2([(s * (x_b - 0.001), 0.0105), (s * (x_b + 0.0058), 0.0105), (s * (x_b + 0.0072), 0.0100),
                 (s * (x_b + 0.0084), 0.0084), (s * (x_b + 0.0092), 0.0060), (s * (x_b + 0.0095), 0.0030),
                 (s * (x_b + 0.0096), 0.0)], 28, "X", c)
    add(bm, "p_starboss", "Plastic")


# ---------------------------------------------------------------- T-feet with cast collars and moulded end caps
def ztop(y):
    t = min(max((abs(y) - 0.035) / (0.29 - 0.035), 0.0), 1.0)
    return 0.11 - 0.018 * t * t * (3 - 2 * t)


# the aluminium body stops at y = +-0.30 inside the end caps
ys = [0.282, 0.258, 0.234, 0.21, 0.186, 0.162, 0.138, 0.114, 0.09, 0.068, 0.05, 0.035]
foot2d = arc(-0.296, 0.074, 0.004, 180, 270, 3) + arc(0.296, 0.074, 0.004, 270, 360, 3) \
    + arc(0.294, 0.086, 0.006, 0, 90, 3)
foot2d += [(y, ztop(y)) for y in ys] + [(-y, ztop(y)) for y in reversed(ys)]
foot2d += arc(-0.294, 0.086, 0.006, 90, 180, 3)
endcap2d = [(0.293, 0.0675), (0.305, 0.0675)] + arc(0.305, 0.0735, 0.006, 270, 360, 3) \
    + arc(0.305, 0.0885, 0.006, 0, 90, 3) + [(0.293, 0.0945)]
COLLAR_TOP = 0.155
for s in (-1, 1):
    x0 = s * POST_X
    bm = prism(foot2d, x0 - 0.025, x0 + 0.025, lambda y, z, x: (x, y, z))
    bevel(bm, 0.004, 3)
    add(bm, "p_foot", "Aluminium", "Frame")
    for sy in (-1, 1):
        bm = prism(endcap2d, x0 - 0.027, x0 + 0.027, lambda y, z, x: (x, sy * y, z))
        bevel(bm, 0.0022, 3)
        add(bm, "p_footcap", "Plastic")
    bm = loft([(0.098, rrect(0.054, 0.072, 0.009, 5)), (COLLAR_TOP, rrect(0.05, 0.054, 0.008, 5))],
              lambda p, q, z: (x0 + p, q, z))
    bevel(bm, 0.0022, 3, lambda e: all(v.co.z > COLLAR_TOP - 1e-6 for v in e.verts))
    add(bm, "p_collar", "Aluminium", "Frame")
    # TIG weld round the post where it enters the collar
    add(weld_bead(resample(rrect(0.0458, 0.0458, 0.0084, 3, cx=x0), 0.003), COLLAR_TOP, 0.0019), "p_weld", "Aluminium", "Frame")
    # height lock knob on the collar's outer face: threaded stem + five-lobe knob + boss
    zk = 0.128
    xs = POST_X + 0.0255
    bm = lathe2([(s * (xs - 0.0005), 0.0029)] + [(s * (xs + 0.0012 * k + 0.0006 * (k % 2)), 0.0029 if k % 2 == 0 else 0.0024)
                                                  for k in range(1, 6)] + [(s * (xs + 0.0068), 0.0029)], 14, "X", (0, 0, zk))
    add(bm, "p_lockstem", "Steel")
    xa, xb = xs + 0.0065, xs + 0.0155
    bm = prism(star_outline(40, 5, 0.0072, 0.0078, 0.0040, beta=1500.0), xa, xb, lambda p, q, x: (s * x, p, zk + q))
    bevel(bm, 0.0013, 2, lambda e: all(abs(v.co.x) > xb - 1e-6 for v in e.verts))
    bevel(bm, 0.0006, 1, lambda e: all(abs(v.co.x) < xa + 1e-6 for v in e.verts))
    add(bm, "p_lockknob", "Plastic")
    add(lathe2([(s * (xb - 0.0005), 0.0048), (s * (xb + 0.0022), 0.0048), (s * (xb + 0.0034), 0.0040),
                (s * (xb + 0.0042), 0.0024), (s * (xb + 0.0045), 0.0)], 18, "X", (0, 0, zk)), "p_lockboss", "Plastic")

# ---------------------------------------------------------------- braked swivel casters
tread = [(-0.0104, 0.0210)] + arc(-0.007, 0.026, 0.004, 180, 90, 4) + arc(0.007, 0.026, 0.004, 90, 0, 4) + [(0.0104, 0.0210)]
hub = [(-0.0085, 0.0040), (-0.0089, 0.0064), (-0.0068, 0.0084), (-0.0066, 0.0142), (-0.0097, 0.0178),
       (-0.0099, 0.0216)]
hub_r = [(-h, r) for h, r in reversed(hub)]     # two dished faces; the rim under the tread is left out
leg2d = [(0.016, 0.0555), (-0.016, 0.0555)] + arc(0.0, WHEEL_Z, 0.0085, 180, 360, 10)
FO, FI, FR, FT = 0.0153, 0.0128, 0.0035, 0.0025          # fork: outer / inner x, bend radius, sheet
FZB, FZT = 0.0555, 0.059
bridge2d = arc(FO - FR, FZB, FR, 0, 90, 4) + arc(-(FO - FR), FZB, FR, 90, 180, 4) \
    + arc(-(FO - FR), FZB, FR - FT, 180, 90, 2) + arc(FO - FR, FZB, FR - FT, 90, 0, 2)
race = [(0.0590, 0.0105), (0.0590, 0.0170), (0.0596, 0.0180), (0.0610, 0.0180), (0.0614, 0.0191), (0.0627, 0.0197),
        (0.0640, 0.0191), (0.0644, 0.0180), (0.0658, 0.0180), (0.0665, 0.0172), (0.0665, 0.0105)]
pedal2d = [(0.0150, 0.0528), (0.0300, 0.0518), (0.0352, 0.0526), (0.0374, 0.0546), (0.0372, 0.0566)]
for k in range(4):     # anti-slip ridges, outer -> inner
    d0 = 0.0362 - k * 0.0042
    pedal2d += [(d0, 0.0574), (d0 - 0.0005, 0.0581), (d0 - 0.0021, 0.0581), (d0 - 0.0026, 0.0574)]
pedal2d += [(0.0175, 0.0572), (0.0150, 0.0562)]
for sx in (-1, 1):
    for sy in (-1, 1):
        cx, cy = sx * POST_X, sy * CASTER_Y
        wc = (cx, cy, WHEEL_Z)
        add(lathe2(tread, 32, "X", wc), "p_tread", "Rubber")
        for prof in (hub, hub_r):
            add(lathe2(prof, 24, "X", wc), "p_hubw", "Plastic")
        # axle: shank, hex head on a washer (outer side), hex nut and bolt end (inner side)
        add(lathe2([(-FO, 0.0040), (FO, 0.0040)], 12, "X", wc), "p_axle", "Steel")
        add(hex_head("X", wc, FO, FO + 0.0036, 0.0050, sx, washer=(0.0040, 0.0062, 0.0005)), "p_axlehead", "Steel")
        bm = hex_head("X", wc, FO, FO + 0.0030, 0.0050, -sx)
        lathe2([(-sx * (FO + 0.0028), 0.0028), (-sx * (FO + 0.0036), 0.0028), (-sx * (FO + 0.0039), 0.0020),
                (-sx * (FO + 0.0040), 0.0)], 12, "X", wc, bm=bm)
        add(bm, "p_axlenut", "Steel")
        # pressed-steel fork: two legs and a U bridge with bent corners
        for side in (-1, 1):
            x_a, x_b = cx + side * FI, cx + side * FO
            bm = prism(leg2d, min(x_a, x_b), max(x_a, x_b), lambda d, z, x: (x, cy + d, z))
            bevel(bm, 0.0005, 1)
            add(bm, "p_fork", "Steel")
        add(prism(bridge2d, cy - 0.016, cy + 0.016, lambda p, q, y: (cx + p, y, q)), "p_forkbridge", "Steel")
        add(lathe2(race, 24, "Z", (cx, cy, 0)), "p_swivel", "Steel")
        bm = prism(rrect(0.036, 0.042, 0.005, 3), 0.0665, 0.0700, lambda p, q, z: (cx + p, cy + q, z))
        bevel(bm, 0.0008, 2, lambda e: all(v.co.z < 0.0665 + 1e-6 for v in e.verts))
        add(bm, "p_topplate", "Steel")
        if sy < 0:     # total-lock brake pedal on the two front casters
            bm = prism(pedal2d, cx - 0.010, cx + 0.010, lambda d, z, x: (x, cy + sy * d, z))
            bevel(bm, 0.0006, 1)
            add(bm, "p_pedal", "Plastic")
            add(lathe2([(-0.0118, 0.0), (-0.0118, 0.0012), (-0.0112, 0.0018), (0.0112, 0.0018), (0.0118, 0.0012),
                        (0.0118, 0.0)], 10, "X", (cx, cy + sy * 0.0185, 0.0545)), "p_pedalpin", "Steel")

# ---------------------------------------------------------------- crossbar with split clamp brackets
add(lathe2([(-POST_IN, 0.014), (POST_IN, 0.014)], 32, "X", (0, 0, 0.3)), "p_crossbar", "Aluminium", "Frame")
for s in (-1, 1):
    x0 = s * POST_X
    for za, zb in ((0.2825, 0.2996), (0.3004, 0.3175)):     # two halves, a fine parting line between
        bm = prism(rrect(0.055, 0.055, 0.007, 4), za, zb, lambda p, q, z: (x0 + p, q, z))
        bevel(bm, 0.0022, 3)
        add(bm, "p_bracket", "Plastic")
    add(lathe2([(s * 0.8330, 0.0142), (s * 0.8330, 0.0170), (s * 0.8340, 0.0182), (s * 0.8435, 0.0182)], 32, "X",
               (0, 0, 0.3)), "p_bcollar", "Plastic")
    add(hex_head("X", (0, 0, 0.3), POST_X + 0.0275, POST_X + 0.0312, 0.0058, s, washer=(0.0, 0.0074, 0.0006)),
        "p_bolt", "Steel")
    for zs in (0.2910, 0.3090):     # socket cap screws clamping the halves, on the front face
        cap = [(0.0002, 0.0033), (-0.0026, 0.0033), (-0.0030, 0.0029), (-0.0030, 0.0017), (-0.0019, 0.0015), (-0.0019, 0.0)]
        add(lathe2(cap, 12, "Y", (x0, -0.0275, zs)), "p_clampscrew", "Steel")


# ---------------------------------------------------------------- marker tray (J profile, rolled hem) and its end caps
def path_with_tangents():
    """Centre line of the tray profile in (Y, Z): back wall top -> floor -> front lip top."""
    P = []
    rc = 0.003
    yb, yf, zf = -0.00375, -0.0735, 0.81625
    P.append(((yb, 0.8335), (0, -1)))
    for a in [0, -15, -30, -45, -60, -75, -90]:
        r = math.radians(a)
        P.append(((yb - rc + rc * math.cos(r), zf + rc + rc * math.sin(r)), (math.sin(r), -math.cos(r))))
    for a in [-90, -105, -120, -135, -150, -165, -180]:
        r = math.radians(a)
        P.append(((yf + rc + rc * math.cos(r), zf + rc + rc * math.sin(r)), (math.sin(r), -math.cos(r))))
    P.append(((yf, 0.8285), (0, 1)))
    return P


def stroke(path, hw, nend=4):
    left = [Vector(p) + hw * Vector((-t[1], t[0])) for p, t in path]
    right = [Vector(p) - hw * Vector((-t[1], t[0])) for p, t in path]

    def cap(p, t, nv):
        return [Vector(p) + hw * (nv * math.cos(math.pi * k / nend) + t * math.sin(math.pi * k / nend))
                for k in range(1, nend)]
    (pe, te), (ps, ts) = path[-1], path[0]
    te, ts = Vector(te), Vector(ts)
    out = left + cap(pe, te, Vector((-te.y, te.x))) + right[::-1] + cap(ps, -ts, -Vector((-ts.y, ts.x)))
    return [(v.x, v.y) for v in out]


TRAY_X = 0.45
HEM = (-0.0738, 0.8287, 0.0021)     # rolled hem bead along the front lip (y, z, r)
hem2d = [(HEM[0] + HEM[2] * math.cos(math.tau * i / 12), HEM[1] + HEM[2] * math.sin(math.tau * i / 12)) for i in range(12)]
tray2d = stroke(path_with_tangents(), 0.00125)
bm = prism(tray2d, -TRAY_X, TRAY_X, lambda y, z, x: (x, y, z), caps=(False, False))
add(bm, "p_tray", "Aluminium", "MarkerTray")
add(prism(hem2d, -TRAY_X, TRAY_X, lambda y, z, x: (x, y, z), caps=(False, False)), "p_trayhem", "Aluminium", "MarkerTray")
capr2d = stroke(path_with_tangents(), 0.00185)
caph2d = [(HEM[0] + 0.0028 * math.cos(math.tau * i / 14), HEM[1] + 0.0028 * math.sin(math.tau * i / 14)) for i in range(14)]
for s in (-1, 1):
    a, b = TRAY_X - 0.0003, TRAY_X + 0.0038
    for outline in (capr2d, caph2d):
        bm = prism(outline, a, b, lambda y, z, x: (s * x, y, z))
        bevel(bm, 0.0007, 2, lambda e: all(abs(v.co.x) > b - 1e-6 for v in e.verts))
        add(bm, "p_traycap", "Plastic", "TrayCaps")


# ---------------------------------------------------------------- per-part bounding boxes (before the join)
parts = {}
for o in bpy.context.scene.objects:
    if o.type == "MESH":
        key = o.name.split(".")[0]
        lo, hi = parts.get(key, ([9] * 3, [-9] * 3))
        for v in o.data.vertices:
            for i in range(3):
                lo[i] = min(lo[i], v.co[i])
                hi[i] = max(hi[i], v.co[i])
        parts[key] = (lo, hi)
for key, (lo, hi) in sorted(parts.items()):
    print(f"part {key:13s} X {lo[0]:+.4f}..{hi[0]:+.4f}  Y {lo[1]:+.4f}..{hi[1]:+.4f}  Z {lo[2]:+.4f}..{hi[2]:+.4f}")


# ---------------------------------------------------------------- join by group, shade, apply
def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    return ob


groups = {}
for o in list(bpy.context.scene.objects):
    if o.type == "MESH":
        groups.setdefault(o["group"], []).append(o)
final = {}
for g in ["Board", "Frame", "MarkerTray", "TrayCaps", "Plastic", "Rubber", "Steel", "Backing"]:
    final[g] = join(groups[g], g)

for g, ob in final.items():
    me = ob.data
    if g in ("Board", "Backing"):
        for p in me.polygons:
            p.use_smooth = False
        continue
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(46))
    m = ob.modifiers.new("WN", "WEIGHTED_NORMAL")
    m.keep_sharp = True
    m.mode = "FACE_AREA"
    apply_modifiers(ob)

bpy.ops.object.select_all(action="SELECT")
bpy.context.view_layer.objects.active = final["Frame"]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


# ---------------------------------------------------------------- light-map UVs (second layer, all objects packed together)
def light_uvs(objs):
    """Adds "UVLight" to every mesh: smart-projected islands of all objects packed into one 0-1
    square at one texel density, no overlaps. Meshes without a "UVMap" get one (a copy of UVLight)
    so every mesh exports exactly TEXCOORD_0 = UVMap and TEXCOORD_1 = UVLight."""
    copy = set()
    for ob in objs:
        me = ob.data
        if "UVMap" not in me.uv_layers:
            me.uv_layers.new(name="UVMap")
            copy.add(ob.name)
        me.uv_layers.active = me.uv_layers.get("UVLight") or me.uv_layers.new(name="UVLight")
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.context.scene.tool_settings.use_uv_select_sync = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.reveal()
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin=0.004)
    bpy.ops.object.mode_set(mode="OBJECT")
    for ob in objs:
        me = ob.data
        if ob.name in copy:
            buf = [0.0] * (2 * len(me.loops))
            me.uv_layers["UVLight"].data.foreach_get("uv", buf)
            me.uv_layers["UVMap"].data.foreach_set("uv", buf)
        # snap UVs to a 1/8192 grid (1/8 texel at 1024): float UVs then compress about 2x better
        for lay in me.uv_layers:
            buf = [0.0] * (2 * len(me.loops))
            lay.data.foreach_get("uv", buf)
            lay.data.foreach_set("uv", [round(x * 8192.0) / 8192.0 for x in buf])
        me.uv_layers.active = me.uv_layers["UVMap"]
        me.uv_layers["UVMap"].active_render = True
        assert [l.name for l in me.uv_layers] == ["UVMap", "UVLight"], (ob.name, [l.name for l in me.uv_layers])


light_uvs(list(final.values()))

# ---------------------------------------------------------------- report
print("=" * 70)
print("triangles:", tri_count())
for g, ob in final.items():
    me = ob.data
    me.calc_loop_triangles()
    lo = [min(v.co[i] for v in me.vertices) for i in range(3)]
    hi = [max(v.co[i] for v in me.vertices) for i in range(3)]
    print(f"{g:11s} tris {len(me.loop_triangles):5d}  mats {[m.name for m in me.materials]}  "
          f"uv {[l.name for l in me.uv_layers]}  identity {ob.matrix_world == Matrix.Identity(4)}")
    print(f"   blender X {lo[0]:+.4f}..{hi[0]:+.4f}  Y {lo[1]:+.4f}..{hi[1]:+.4f}  Z {lo[2]:+.4f}..{hi[2]:+.4f}")
    print(f"   three.js x {lo[0]:+.4f}..{hi[0]:+.4f}  y {lo[2]:+.4f}..{hi[2]:+.4f}  z {-hi[1]:+.4f}..{-lo[1]:+.4f}")
print("=" * 70)

if EXPORT:
    glb = os.path.join(OUTD, "whiteboard.glb")
    export_glb(glb, texcoords=True)
    os.makedirs(os.path.join(OUTD, "check"), exist_ok=True)
    for o in bpy.context.scene.objects:
        o.select_set(o.type == "MESH")
    raw = os.path.join(OUTD, "check", "whiteboard_raw.glb")
    bpy.ops.export_scene.gltf(filepath=raw, export_format="GLB", use_selection=True, export_apply=True,
                              export_yup=True, export_texcoords=True, export_normals=True, export_cameras=False,
                              export_lights=False, export_meshopt_compression_enable=False)
    print("raw copy", raw, os.path.getsize(raw))


# ---------------------------------------------------------------- previews
def pitch_material():
    """Preview only: a green pitch with a white margin and a navy title band at the top-left,
    mapped exactly like the site's canvas (canvas y = Blender v, 0 at the top)."""
    m = bpy.data.materials.new("PitchPreview")
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.32
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    uvn = nt.nodes.new("ShaderNodeUVMap")
    uvn.uv_map = "UVMap"
    nt.links.new(uvn.outputs["UV"], sep.inputs[0])
    u, v = sep.outputs[0], sep.outputs[1]

    def op(kind, a, b=None):
        n = nt.nodes.new("ShaderNodeMath")
        n.operation = kind
        for i, x in enumerate((a, b)):
            if x is None:
                continue
            if isinstance(x, (int, float)):
                n.inputs[i].default_value = x
            else:
                nt.links.new(x, n.inputs[i])
        return n.outputs[0]

    def box(u0, u1, v0, v1):
        return op("MULTIPLY", op("MULTIPLY", op("GREATER_THAN", u, u0), op("LESS_THAN", u, u1)),
                  op("MULTIPLY", op("GREATER_THAN", v, v0), op("LESS_THAN", v, v1)))

    def mix(fac, a, b):
        n = nt.nodes.new("ShaderNodeMix")
        n.data_type = "RGBA"
        fin = [x for x in n.inputs if x.type == "VALUE"][0]
        cin = [x for x in n.inputs if x.type == "RGBA"]
        nt.links.new(fac, fin)
        for sock, val in zip(cin, (a, b)):
            if isinstance(val, tuple):
                sock.default_value = (*val, 1)
            else:
                nt.links.new(val, sock)
        return [x for x in n.outputs if x.type == "RGBA"][0]

    stripe = op("MODULO", op("FLOOR", op("MULTIPLY", op("SUBTRACT", u, 0.04), 13.0)), 2.0)
    grass = mix(stripe, srgb("#3a9c5d"), srgb("#2f8f52"))
    col = mix(box(0.04, 0.96, 0.10, 0.94), srgb("#f4f6f8"), grass)
    col = mix(box(0.04, 0.22, 0.025, 0.075), col, srgb("#132257"))
    nt.links.new(col, bsdf.inputs["Base Color"])
    return m


shots = {
    "full": dict(elev=12, azim=30, dist_scale=1.55),
    "close": dict(elev=17, azim=38, dist_scale=0.33, target=Vector((0.86, -0.03, 0.12))),
    "corner": dict(elev=26, azim=32, dist_scale=0.26, target=Vector((0.6, -0.05, 0.85))),
    "pivot": dict(elev=10, azim=60, dist_scale=0.12, target=Vector((0.86, 0.0, 1.36))),
    "trayend": dict(elev=30, azim=62, dist_scale=0.05, target=Vector((0.452, -0.04, 0.825))),
    "back": dict(elev=15, azim=205, dist_scale=1.55),
}
for name in RENDER:
    if name == "full" or name == "back":
        board.data.materials[0] = pitch_material()
    path = os.path.join(OUTD, f"whiteboard{'' if name == 'full' else '_' + name}{TAG}.png")
    preview(path, **shots[name])
    board.data.materials[0] = M["Board"]
    print("preview", path)
