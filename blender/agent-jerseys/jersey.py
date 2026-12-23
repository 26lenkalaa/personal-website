"""Hanging football shirt (shirt.glb) and its hanger (hanger.glb), for Lockers.tsx / Shirt.tsx.

Superseded: drape.py now makes shirt.glb (cloth-simulated) and hanger.py makes hanger.glb (the slim
club hanger the shirt is simulated on). Kept for reference; don't copy its output to public/models.

Blender Z-up, metres; the glTF export makes three.js (x, y, z) = Blender (x, z, -y).
Origin = the centre of the old 0.66 x 0.7734 shirt plane (the <Shirt> group origin).
The back faces Blender -Y (three.js +Z, the room).

The silhouette is exactly outline() from Shirt.tsx in its 512 x 600 canvas: canvas (px, py) ->
Blender X = (px - 256) * S, Z = (300 - py) * S with S = 0.66 / 512. Cloth shape only moves vertices
in Y (depth), so the back's planar UVs u = px / 512, v = 1 - py / 600 stay exact.

Env:
  VIEWS   comma list: back, 34, side, top, low, close, hanger, raw (default "back,34"); "none" skips renders
  EXPORT  "1" (default) writes out/agent-jerseys/shirt.glb + hanger.glb (+ *_raw.glb check copies)
  TAG     preview file-name suffix
"""
import sys, os, math
BASE = "/private/tmp/claude-501/s/511598467265/scratchpad/blender"
sys.path.append(BASE)
from common import *
import bpy, bmesh
from mathutils import Vector, kdtree
from mathutils.geometry import delaunay_2d_cdt

HERE = os.path.dirname(os.path.abspath(__file__))
OUTD = os.path.join(BASE, "out", "agent-jerseys")
os.makedirs(OUTD, exist_ok=True)
VIEWS = [v for v in os.environ.get("VIEWS", "back,34").split(",") if v and v != "none"]
EXPORT = os.environ.get("EXPORT", "1") == "1"
TAG = os.environ.get("TAG", "")

W = 0.66
H = W * 600 / 512          # 0.7734
S = W / 512                # metres per canvas px
RAIL_Z = 0.42              # rail axis: locker y 1.80 - shirt origin 1.38
RAIL_R = 0.008

def X_of(px): return (px - 256) * S
def Z_of(py): return (300 - py) * S
def clamp(x, a, b): return a if x < a else b if x > b else x
def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)

# ---------------------------------------------------------------- outline() from Shirt.tsx
def SEGS(neck_dip):
    return [
        ("neck", "Q", (184, 34), (256, neck_dip), (328, 34)),
        ("seam", "Q", (328, 34), (390, 44), (428, 66)),
        ("seam", "L", (428, 66), (500, 150)),
        ("seam", "Q", (500, 150), (504, 160), (496, 168)),
        ("cuffR", "L", (496, 168), (446, 222)),
        ("seam", "Q", (446, 222), (438, 230), (430, 224)),
        ("seam", "L", (430, 224), (398, 198)),
        ("seam", "Q", (398, 198), (394, 380), (400, 566)),
        ("hem", "Q", (400, 566), (256, 590), (112, 566)),
        ("seam", "Q", (112, 566), (118, 380), (114, 198)),
        ("seam", "L", (114, 198), (82, 224)),
        ("seam", "Q", (82, 224), (74, 230), (66, 222)),
        ("cuffL", "L", (66, 222), (16, 168)),
        ("seam", "Q", (16, 168), (8, 160), (12, 150)),
        ("seam", "L", (12, 150), (84, 66)),
        ("seam", "Q", (84, 66), (122, 44), (184, 34)),
    ]

DS = {"seam": 10.0, "hem": 9.0, "cuffR": 7.0, "cuffL": 7.0, "neck": 7.0}

def seg_dense(sg, n=240):
    if sg[1] == "L":
        (x0, y0), (x1, y1) = sg[2], sg[3]
        return [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n) for i in range(n + 1)]
    (x0, y0), (cx, cy), (x1, y1) = sg[2], sg[3], sg[4]
    out = []
    for i in range(n + 1):
        t = i / n
        a, b, c = (1 - t) ** 2, 2 * t * (1 - t), t * t
        out.append((a * x0 + b * cx + c * x1, a * y0 + b * cy + c * y1))
    return out

def resample(pts, ds):
    cum = [0.0]
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        cum.append(cum[-1] + math.hypot(bx - ax, by - ay))
    L = cum[-1]
    n = max(1, round(L / ds))
    out, j = [], 0
    for k in range(n + 1):
        t = L * k / n
        while j < len(cum) - 2 and cum[j + 1] < t:
            j += 1
        f = 0.0 if cum[j + 1] == cum[j] else (t - cum[j]) / (cum[j + 1] - cum[j])
        f = clamp(f, 0.0, 1.0)
        out.append((pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f))
    out[0], out[-1] = pts[0], pts[-1]
    return out

def resample_clustered(pts, ds, a=0.6):
    """Like resample, but denser at both ends (where an opening meets a seam)."""
    cum = [0.0]
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        cum.append(cum[-1] + math.hypot(bx - ax, by - ay))
    L = cum[-1]
    n = max(2, round(L / ds) + 2)
    out, j = [], 0
    for k in range(n + 1):
        u = k / n
        t = L * (u - a * math.sin(2 * math.pi * u) / (2 * math.pi))
        while j < len(cum) - 2 and cum[j + 1] < t:
            j += 1
        f = 0.0 if cum[j + 1] == cum[j] else clamp((t - cum[j]) / (cum[j + 1] - cum[j]), 0.0, 1.0)
        out.append((pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f))
    out[0], out[-1] = pts[0], pts[-1]
    return out

CORNER_SEGS = {3, 5, 11, 13}   # the rounded cuff corners
def boundary(neck_dip):
    """Ordered boundary points of one panel: dict(p, kind 'seam'|'open', key, typ)."""
    segs = SEGS(neck_dip)
    pts = []
    for i, sg in enumerate(segs):
        if sg[0] in ("neck", "hem"):
            rs = resample_clustered(seg_dense(sg), DS[sg[0]])
        elif i in CORNER_SEGS:
            rs = resample(seg_dense(sg), 5.0)
        else:
            rs = resample(seg_dense(sg), DS[sg[0]])
        prev = segs[i - 1][0]
        kind0 = "open" if (prev != "seam" and sg[0] != "seam") else "seam"
        pts.append(dict(p=rs[0], kind=kind0, key=("P", rs[0]), typ=sg[0] if kind0 == "open" else "seam"))
        for j, q in enumerate(rs[1:-1]):
            kind = "seam" if sg[0] == "seam" else "open"
            key = ("S", i, j) if sg[0] != "neck" else ("N", neck_dip, j)
            pts.append(dict(p=q, kind=kind, key=key, typ=sg[0]))
    dense = []
    for sg in segs:
        dense += seg_dense(sg, 60)[:-1]
    return pts, segs, dense

def point_in_poly(x, y, poly):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside

def make_kd(points):
    kd = kdtree.KDTree(len(points))
    for i, (x, y) in enumerate(points):
        kd.insert((x, y, 0.0), i)
    kd.balance()
    return kd

# seam polyline (identical for back and front): distance to it sets the cloth thickness
SEAM_DENSE = []
for sg in SEGS(62):
    if sg[0] == "seam":
        SEAM_DENSE += seg_dense(sg, 300)
SEAM_KD = make_kd(SEAM_DENSE)

def seam_dist_px(px, py):
    return SEAM_KD.find((px, py, 0.0))[2]

# ---------------------------------------------------------------- cloth shape (metres)
ARM_A = (X_of(428), Z_of(66))    # shoulder tip
ARM_B = (X_of(398), Z_of(198))   # underarm
_ax, _az = ARM_B[0] - ARM_A[0], ARM_B[1] - ARM_A[1]
_al = math.hypot(_ax, _az)
ARM_N = (-_az / _al, _ax / _al) if -_az > 0 else (_az / _al, -_ax / _al)   # points out to the sleeve (+X)
SLV_ROOT = (0.2024, 0.2166)
SLV_DIR = (0.677, -0.735)

def sleeve_mask(X, Z):
    ax = abs(X)
    sd = (ax - ARM_A[0]) * ARM_N[0] + (Z - ARM_A[1]) * ARM_N[1]
    return smoothstep(-0.012, 0.022, sd)

def hmax(X, Z):
    hb = 0.017 + 0.019 * smoothstep(-0.05, 0.27, Z)
    hb += 0.016 * math.exp(-(X / 0.085) ** 2) * smoothstep(0.22, 0.32, Z)          # collar held open
    hb += 0.006 * math.exp(-(((abs(X) - 0.195) / 0.03) ** 2 + ((Z - 0.285) / 0.03) ** 2))  # hanger tips
    hb += 0.004 * smoothstep(-0.30, -0.36, Z)                                       # hem opens a touch
    ms = sleeve_mask(X, Z)
    return hb * (1 - ms) + SLEEVE_H * ms

SLEEVE_H = float(os.environ.get("SLEEVE_H", "0.019"))
ROUND_W = 0.024
# where an opening meets a seam the cloth turns round a soft fold, not a point
JUNCTIONS = [(X_of(px), Z_of(py)) for px, py in ((184, 34), (328, 34), (496, 168), (446, 222), (66, 222), (16, 168), (400, 566), (112, 566))]
def thickness(X, Z, d):
    hm = hmax(X, Z)
    t = clamp(d / ROUND_W, 0.0, 1.0)
    g = 1 - (1 - t) ** 2.6
    dj = min((X - jx) ** 2 + (Z - jz) ** 2 for jx, jz in JUNCTIONS)
    wn = math.exp(-dj / 0.028 ** 2)
    if wn > 1e-4:
        tr = clamp(d / (0.5 * hm), 0.0, 1.0)
        g = g * (1 - wn) + math.sqrt(1 - (1 - tr) ** 2) * wn
    return hm * g

def crease(X, Z, A, B, w):
    """A soft fold from A to B: a valley (towards +Y) with a gentle ridge beside it."""
    ex, ez = B[0] - A[0], B[1] - A[1]
    L2 = ex * ex + ez * ez
    t = ((X - A[0]) * ex + (Z - A[1]) * ez) / L2
    if t < -0.15 or t > 1.1:
        return 0.0
    tc = clamp(t, 0.0, 1.0)
    L = math.sqrt(L2)
    sd = ((X - A[0]) * ez - (Z - A[1]) * ex) / L      # signed distance across the fold
    along = smoothstep(-0.15, 0.08, t) * (1 - tc) ** 1.3
    return along * (math.exp(-(sd / w) ** 2) - 0.55 * math.exp(-((sd + 1.9 * w) / (1.3 * w)) ** 2))

def hanger_y(X):
    return 0.020 * (X / 0.24) ** 2

TWIST = float(os.environ.get("TWIST", "0.008"))
FOLD_K = float(os.environ.get("FOLD_K", "1.6"))
# long gravity folds on the lower body: X at Z = 0.15, dX/dZ, amplitude (+ = towards the wall), width, Z where it starts
FOLDS = [
    (-0.128, -0.06, -0.011, 0.034, 0.10),
    (-0.062, 0.035, 0.010, 0.024, 0.03),
    (0.008, 0.00, -0.010, 0.036, -0.03),
    (0.078, 0.06, 0.011, 0.026, 0.07),
    (0.142, 0.035, -0.012, 0.032, 0.13),
]
def folds(X, Z):
    v = 0.0
    hem = 1 + 0.45 * smoothstep(-0.22, -0.36, Z)
    for x0, sl, A, sg, zs in FOLDS:
        grow = smoothstep(zs, zs - 0.30, Z)
        if grow <= 0:
            continue
        u = (X - (x0 + sl * (Z - 0.15))) / sg
        v += A * grow * hem * math.exp(-u * u)
    return v * FOLD_K

def mid(X, Z):
    """Mid-surface depth: the hanger's curve, gravity folds, sleeve ripples."""
    ax = abs(X)
    Ac = 0.012 + 0.008 * smoothstep(-0.2, 0.25, Z)
    c = Ac * (X / 0.24) ** 2
    ms = sleeve_mask(X, Z)
    c += 0.6 * folds(X, Z) * (1 - ms)
    c += TWIST * (X / 0.2) * smoothstep(0.12, -0.36, Z) * (1 - ms)       # the body hangs a touch skew
    for s in (-1, 1):
        sw = 1 if s > 0 else -1
        c += 0.0085 * crease(X * sw, Z, (0.172, 0.122), (0.06, -0.10), 0.022) * (1 - ms)
        c += 0.0045 * crease(X * sw, Z, (0.178, 0.135), (0.11, 0.245), 0.018) * (1 - ms)
    sa = (ax - SLV_ROOT[0]) * SLV_DIR[0] + (Z - SLV_ROOT[1]) * SLV_DIR[1]
    c += ms * 0.0032 * math.sin(2 * math.pi * sa / 0.06 + 0.8) * smoothstep(0.13, 0.0, sa)
    c += 0.0016 * math.sin(2 * math.pi * (X * 2.7 + Z * 1.3) + 0.4) * math.sin(2 * math.pi * (Z * 2.1 - X * 0.9) + 1.3)
    return c

def back_detail(X, Z):
    """Back-only shape (scaled to vanish at the seams): the rest of the folds, shoulder blades."""
    ms = sleeve_mask(X, Z)
    v = 0.4 * folds(X, Z) * (1 - ms)
    v -= 0.004 * math.exp(-((abs(X) - 0.095) / 0.07) ** 2 - ((Z - 0.19) / 0.08) ** 2)
    return v

def front_detail(X, Z):
    ms = sleeve_mask(X, Z)
    return 0.006 * math.sin(2 * math.pi * (X - 0.03 * Z) / 0.13 + 1.9) * smoothstep(0.1, -0.2, Z) * (1 - ms)

def surf(px, py, side, d_px=None):
    """3D point of the back (side=-1) or front (+1) panel at a canvas point."""
    X, Z = X_of(px), Z_of(py)
    d = (seam_dist_px(px, py) if d_px is None else d_px) * S
    hm = hmax(X, Z)
    h = thickness(X, Z, d)
    k = h / hm
    det = back_detail(X, Z) if side < 0 else front_detail(X, Z)
    # keep the panels apart: the back may not cross the front
    y = mid(X, Z) + side * h / 2 + det * k
    return Vector((X, y, Z))

def mid3(px, py):
    X, Z = X_of(px), Z_of(py)
    return Vector((X, mid(X, Z), Z))

# ---------------------------------------------------------------- panel triangulation
def panel_points(pts, dense, lattice):
    poly = resample(dense + [dense[0]], 5.0)[:-1]
    out_kd = make_kd(dense)
    def dist_out(x, y): return out_kd.find((x, y, 0.0))[2]
    acc = [b["p"] for b in pts]
    cell = 6.0
    grid = {}
    def add(p):
        grid.setdefault((int(p[0] // cell), int(p[1] // cell)), []).append(p)
    def ok(p, r):
        cx, cy = int(p[0] // cell), int(p[1] // cell)
        k = int(math.ceil(r / cell))
        for i in range(cx - k, cx + k + 1):
            for j in range(cy - k, cy + k + 1):
                for q in grid.get((i, j), ()):
                    if (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 < r * r:
                        return False
        return True
    for p in acc:
        add(p)
    # which side of the seam polyline is inside?
    sx, sy = SEAM_DENSE[150]
    tx, ty = SEAM_DENSE[151][0] - sx, SEAM_DENSE[151][1] - sy
    tl = math.hypot(tx, ty)
    sign = 1 if point_in_poly(sx - ty / tl * 3, sy + tx / tl * 3, poly) else -1
    interior = []
    for d, r in ((4.0, 9.0), (12.0, 11.0)):
        segpts = []
        for sg in SEGS(62):
            if sg[0] != "seam":
                continue
            dd = seg_dense(sg, 300)
            for i in range(len(dd) - 1):
                (ax, ay), (bx, by) = dd[i], dd[i + 1]
                tx, ty = bx - ax, by - ay
                tl = math.hypot(tx, ty) or 1
                segpts.append((ax - ty / tl * d * sign, ay + tx / tl * d * sign))
        for p in segpts:
            if dist_out(*p) < 0.8 * d or not point_in_poly(p[0], p[1], poly):
                continue
            if ok(p, r):
                add(p)
                interior.append(p)
    xs = [p[0] for p in dense]
    ys = [p[1] for p in dense]
    row = 0
    y = min(ys) + lattice * 0.5
    while y < max(ys):
        x = min(xs) + (lattice * 0.5 if row % 2 else 0.0)
        while x < max(xs):
            p = (x, y)
            if dist_out(*p) >= 0.62 * lattice and point_in_poly(x, y, poly) and ok(p, lattice * 0.7):
                add(p)
                interior.append(p)
            x += lattice
        y += lattice * 0.866
        row += 1
    return interior

def triangulate(pts, interior):
    nb = len(pts)
    coords = [Vector((b["p"][0], -b["p"][1])) for b in pts] + [Vector((p[0], -p[1])) for p in interior]
    res = delaunay_2d_cdt(coords, [], [list(range(nb))], 1, 1e-6, True)
    vco, _, faces, orig_v = res[0], res[1], res[2], res[3]
    vinfo = []
    for i, co in enumerate(vco):
        src = orig_v[i][0] if orig_v[i] else None
        vinfo.append((co.x, -co.y, src))
    return vinfo, faces, nb

# ---------------------------------------------------------------- materials
def fabric(name, hexc, rough=0.82):
    m = material(name, srgb(hexc), 0.0, rough)
    b = m.node_tree.nodes.get("Principled BSDF")
    return m

# ---------------------------------------------------------------- test texture (preview only): drawShirt("back") in Workbench
def draw_test_texture(path, name="KANE", number="10"):
    reset()
    s = bpy.context.scene
    s.render.engine = "BLENDER_WORKBENCH"
    s.display.shading.light = "FLAT"
    s.display.shading.color_type = "MATERIAL"
    s.view_settings.view_transform = "Standard"
    s.render.resolution_x, s.render.resolution_y = 1024, 1200
    s.render.film_transparent = False
    world = bpy.data.worlds.new("W")
    world.color = srgb("#e9edf3")
    s.world = world
    mats = {}
    def mat(hexc, a=1.0):
        key = (hexc, a)
        if key not in mats:
            base = srgb("#e9edf3")
            col = srgb(hexc)
            m = bpy.data.materials.new(hexc)
            m.diffuse_color = (*[base[i] * (1 - a) + col[i] * a for i in range(3)], 1)
            mats[key] = m
        return mats[key]
    def poly(points, m, z):
        bm = bmesh.new()
        vs = [bm.verts.new((x, -y, z)) for x, y in points]
        bm.faces.new(vs)
        obj_from_bmesh(bm, "p", m, smooth=False)
    def stroke(points, width, m, z, caps=True):
        bm = bmesh.new()
        L, R = [], []
        for i, (x, y) in enumerate(points):
            a = points[max(i - 1, 0)]
            b = points[min(i + 1, len(points) - 1)]
            tx, ty = b[0] - a[0], b[1] - a[1]
            tl = math.hypot(tx, ty) or 1
            nx, ny = -ty / tl * width / 2, tx / tl * width / 2
            L.append(bm.verts.new((x + nx, -(y + ny), z)))
            R.append(bm.verts.new((x - nx, -(y - ny), z)))
        for i in range(len(points) - 1):
            bm.faces.new((L[i], L[i + 1], R[i + 1], R[i]))
        if caps:
            for (x, y) in (points[0], points[-1]):
                vs = [bm.verts.new((x + width / 2 * math.cos(k * math.tau / 16), -(y + width / 2 * math.sin(k * math.tau / 16)), z)) for k in range(16)]
                bm.faces.new(vs)
        obj_from_bmesh(bm, "s", m, smooth=False)
    navy = "#132257"
    # side panels
    lp = [(114, 198), (126, 202)] + seg_dense(("", "Q", (126, 202), (128, 380), (124, 580)), 40)[1:] + [(100, 580)]
    rp = [(398, 198), (386, 202)] + seg_dense(("", "Q", (386, 202), (384, 380), (388, 580)), 40)[1:] + [(412, 580)]
    poly(lp, mat(navy, 0.9), 1)
    poly(rp, mat(navy, 0.9), 1)
    # cuffs
    for x1, y1, x2, y2 in ((12, 158, 70, 222), (500, 158, 442, 222)):
        stroke([(x1, y1), (x2, y2)], 22, mat(navy), 2)
        ox = 10 if x1 < 256 else -10
        stroke([(x1 + ox, y1 - 6), (x2 + ox, y2 - 6)], 3, mat("#f5f7fb", 0.9), 3, caps=False)
    # shoulder seams
    stroke(seg_dense(("", "Q", (196, 40), (140, 110), (116, 196)), 30), 2, mat(navy, 0.16), 2, caps=False)
    stroke(seg_dense(("", "Q", (316, 40), (372, 110), (396, 196)), 30), 2, mat(navy, 0.16), 2, caps=False)
    # collar
    stroke(seg_dense(("", "Q", (190, 46), (256, 76), (322, 46)), 30), 10, mat("#0a1232", 0.25), 4)
    stroke(seg_dense(("", "Q", (184, 36), (256, 62), (328, 36)), 30), 16, mat(navy), 5)
    # name and number
    fnt = bpy.data.fonts.load("/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf")
    def text(body, cx, cy, hgt, maxw, z, spacing=1.0):
        cu = bpy.data.curves.new("t", "FONT")
        cu.body = body
        cu.font = fnt
        cu.align_x, cu.align_y = "CENTER", "CENTER"
        cu.size = 1.0
        cu.space_character = spacing
        ob = bpy.data.objects.new("t", cu)
        bpy.context.collection.objects.link(ob)
        ob.data.materials.append(mat(navy))
        bpy.context.view_layer.update()
        dx, dy = ob.dimensions.x, ob.dimensions.y
        sy = hgt / dy
        sx = min(sy, maxw / dx)
        ob.scale = (sx, sy, 1)
        bpy.context.view_layer.update()
        # centre the actual glyph box on (cx, cy)
        bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
        mx = (min(v.x for v in bb) + max(v.x for v in bb)) / 2
        my = (min(v.y for v in bb) + max(v.y for v in bb)) / 2
        ob.location = (cx - mx, -cy - my, z)
    text(name.upper(), 256, 138, 48, 300, 6, 1.15)
    text(number, 256, 362, 192, 200, 6)
    cam = bpy.data.cameras.new("C")
    cam.type = "ORTHO"
    cam.ortho_scale = 600
    co = bpy.data.objects.new("C", cam)
    s.collection.objects.link(co)
    co.location = (256, -300, 50)
    s.camera = co
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)

TEXNAME = os.environ.get("TEXNAME", "KANE")
TEXNUM = os.environ.get("TEXNUM", "10")
TEX = os.path.join(OUTD, f"test_back_{TEXNAME}{TEXNUM}.png")
if VIEWS and not os.path.exists(TEX):
    draw_test_texture(TEX, TEXNAME, TEXNUM)

# ================================================================= build
reset()
M_BACK = fabric("ShirtBack", "#e9edf3")
M_FAB = fabric("ShirtFabric", "#e9edf3")
M_TRIM = fabric("Trim", "#132257", 0.7)
M_WOOD = material("Wood", srgb("#5b3a22"), 0.0, 0.34)
M_CHROME = material("Chrome", srgb("#e8ebf0"), 1.0, 0.12)

bpts, bsegs, bdense = boundary(62)
fpts, fsegs, fdense = boundary(96)
# Lattice spacing in canvas px (1 px = 1.29 mm). The gravity folds are only 24-36 mm
# wide, so a coarser lattice under-samples them and the shading goes blobby; 9 px
# (11.6 mm) keeps every fold round on the front, which turns to face the camera on About.
b_int = panel_points(bpts, bdense, float(os.environ.get("LAT_B", "10")))
f_int = panel_points(fpts, fdense, float(os.environ.get("LAT_F", "9")))
bv, bfaces, bnb = triangulate(bpts, b_int)
fv, ffaces, fnb = triangulate(fpts, f_int)
print("panel verts back", len(bv), "front", len(fv), "tris", len(bfaces), len(ffaces))

bm = bmesh.new()
uvl = bm.loops.layers.uv.new("UVMap")
shared = {}
def panel_verts(vinfo, pts, side):
    out = []
    for px, py, src in vinfo:
        b = pts[src] if (src is not None and src < len(pts)) else None
        if b is not None and b["kind"] == "seam":
            if b["key"] in shared:
                out.append(shared[b["key"]])
                continue
            v = bm.verts.new(surf(px, py, side, 0.0))
            shared[b["key"]] = v
            out.append(v)
        else:
            out.append(bm.verts.new(surf(px, py, side)))
    return out
BV = panel_verts(bv, bpts, -1)
FV = panel_verts(fv, fpts, +1)

def add_faces(V, vinfo, faces, side, mi):
    n = 0
    for f in faces:
        a, b, c = f[0], f[1], f[2]
        (x0, y0, _), (x1, y1, _), (x2, y2, _) = vinfo[a], vinfo[b], vinfo[c]
        # CCW in (X, Z) = canvas (px, -py) -> normal -Y (the back)
        area = (x1 - x0) * (-(y2 - y0)) - (-(y1 - y0)) * (x2 - x0)
        tri = [a, b, c] if (area > 0) == (side < 0) else [a, c, b]
        try:
            face = bm.faces.new([V[i] for i in tri])
        except ValueError:
            continue
        face.material_index = mi
        for loop, i in zip(face.loops, tri):
            px, py, _ = vinfo[i]
            loop[uvl].uv = (px / 512, 1 - py / 600) if side < 0 else (1 - px / 512, 1 - py / 600)
        n += 1
    return n
nbk = add_faces(BV, bv, bfaces, -1, 0)
nft = add_faces(FV, fv, ffaces, +1, 1)
bnd = [e for e in bm.edges if e.is_boundary]
print("garment faces", nbk, nft, "open edges", len(bnd), "non-manifold", sum(1 for e in bm.edges if len(e.link_faces) > 2))

garment = obj_from_bmesh(bm, "Garment", M_BACK)
for m in (M_FAB, M_FAB, M_FAB, M_FAB):
    garment.data.materials.append(m)
sol = garment.modifiers.new("cloth", "SOLIDIFY")
sol.thickness = 0.0022
sol.offset = -1.0
sol.use_even_offset = True
sol.use_quality_normals = True
sol.use_rim = True
sol.material_offset = 2
sol.material_offset_rim = 3
apply_modifiers(garment)

def extract(src, idxs, name, mat, keep_uv):
    b = bmesh.new()
    b.from_mesh(src.data)
    bmesh.ops.delete(b, geom=[f for f in b.faces if f.material_index not in idxs], context="FACES")
    for f in b.faces:
        f.material_index = 0
    if not keep_uv:
        for l in list(b.loops.layers.uv.values()):
            b.loops.layers.uv.remove(l)
    return obj_from_bmesh(b, name, mat)
shirt_back = extract(garment, {0}, "ShirtBack", M_BACK, True)
shirt_front = extract(garment, {1}, "ShirtFront", M_FAB, True)
shirt_inside = extract(garment, {2, 3, 4}, "ShirtInside", M_FAB, False)

def analytic_normals(ob, side):
    """Normals from the smooth cloth function, so shading doesn't show the triangulation."""
    me = ob.data
    out = []
    for v in me.vertices:
        X, _, Z = v.co
        px, py = X / S + 256, 300 - Z / S
        d = seam_dist_px(px, py)
        wgt = smoothstep(3.0, 9.0, d)
        n0 = Vector(v.normal)
        if wgt <= 0:
            out.append(n0)
            continue
        e = 1.5
        dx = surf(px + e, py, side) - surf(px - e, py, side)
        dz = surf(px, py - e, side) - surf(px, py + e, side)
        n = dx.cross(dz).normalized()
        if side > 0:
            n = -n
        out.append((n0 * (1 - wgt) + n * wgt).normalized())
    me.normals_split_custom_set_from_vertices(out)
if os.environ.get("ANORM", "1") == "1":
    analytic_normals(shirt_back, -1)
    analytic_normals(shirt_front, +1)
bpy.data.objects.remove(garment)

# ---------------------------------------------------------------- collar and cuffs: ribbed bands with real thickness
def chain(pts, verts_by_key, start, end):
    keys = [b["key"] for b in pts]
    i0 = keys.index(("P", start))
    i1 = keys.index(("P", end))
    return pts[i0:i1 + 1]

def edge_pos(b, side):
    px, py = b["p"]
    return surf(px, py, side, 0.0 if b["kind"] == "seam" else None)

REFINE_TURN = float(os.environ.get("REFINE_TURN", "24"))
def refine(P, max_turn=18.0, passes=3):
    max_turn = REFINE_TURN
    """Catmull-Rom midpoints on a closed loop wherever it turns more than max_turn degrees."""
    for _ in range(passes):
        n = len(P)
        out = []
        for i in range(n):
            a, b, c, d = P[i - 1], P[i], P[(i + 1) % n], P[(i + 2) % n]
            out.append(b)
            t1 = (b - a).normalized()
            t2 = (c - b).normalized()
            t3 = (d - c).normalized()
            ang = max(math.degrees(t1.angle(t2, 0)), math.degrees(t2.angle(t3, 0)))
            if ang > max_turn:
                out.append((-a + b * 9 + c * 9 - d) / 16)
        P = out
    return P

def sweep(loop, uref, profile, name, mat, smooth=2):
    P = refine([Vector(p) for p in loop])
    n = len(P)
    for _ in range(smooth):
        P = [P[i] * 0.5 + (P[i - 1] + P[(i + 1) % n]) * 0.25 for i in range(n)]
    cen = sum(P, Vector()) / n
    b = bmesh.new()
    rings = []
    for i in range(n):
        T = (P[(i + 1) % n] - P[i - 1]).normalized()
        U0 = uref(i)
        U = (U0 - T * T.dot(U0)).normalized()
        N = T.cross(U)
        rad = P[i] - cen
        rad -= U * rad.dot(U)
        if N.dot(rad) < 0:
            N = -N
        rings.append([b.verts.new(P[i] + U * u + N * v) for u, v in profile])
    m = len(profile)
    for i in range(n):
        r0, r1 = rings[i], rings[(i + 1) % n]
        for j in range(m):
            b.faces.new((r0[j], r0[(j + 1) % m], r1[(j + 1) % m], r1[j]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    return obj_from_bmesh(b, name, mat)

COLLAR_PROFILE = [(-0.0145, 0.0003), (-0.0120, 0.0018), (-0.0040, 0.0022), (0.0018, 0.0020), (0.0036, 0.0008),
                  (0.0038, -0.0014), (0.0026, -0.0031), (-0.0010, -0.0037), (-0.0110, -0.0034), (-0.0145, -0.0023)]
CUFF_PROFILE = [(-0.0195, 0.0003), (-0.0172, 0.0017), (-0.0020, 0.0020), (0.0028, 0.0008),
                (0.0030, -0.0016), (0.0010, -0.0034), (-0.0172, -0.0033), (-0.0195, -0.0022)]

bneck = chain(bpts, None, (184, 34), (328, 34))
fneck = chain(fpts, None, (184, 34), (328, 34))
neck_loop = [edge_pos(b, -1) for b in bneck] + [edge_pos(b, +1) for b in fneck[1:-1][::-1]]
collar = sweep(neck_loop, lambda i: Vector((0, 0, 1)), COLLAR_PROFILE, "Collar", M_TRIM, smooth=1)

def cuff(start, end, name):
    bc = chain(bpts, None, start, end)
    fc = chain(fpts, None, start, end)
    loop = [edge_pos(b, -1) for b in bc] + [edge_pos(b, +1) for b in fc[1:-1][::-1]]
    # outward normal of the cuff line, in canvas space, pointing out of the sleeve
    if start[0] > 256:
        (x0, y0), (x1, y1) = (496, 168), (446, 222)
    else:
        (x0, y0), (x1, y1) = (66, 222), (16, 168)
    tx, ty = x1 - x0, y1 - y0
    tl = math.hypot(tx, ty)
    nx, ny = ty / tl, -tx / tl
    cxm, cym = (x0 + x1) / 2, (y0 + y1) / 2
    if (cxm + nx * 10 - 256) ** 2 < (cxm - 256) ** 2:
        nx, ny = -nx, -ny
    U = (mid3(cxm + nx * 6, cym + ny * 6) - mid3(cxm - nx * 6, cym - ny * 6)).normalized()
    return sweep(loop, lambda i: U, CUFF_PROFILE, name, M_TRIM, smooth=1)
cuff_r = cuff((496, 168), (446, 222), "CuffR")
cuff_l = cuff((66, 222), (16, 168), "CuffL")

SHIRT = [shirt_back, shirt_front, shirt_inside, collar, cuff_r, cuff_l]

# ---------------------------------------------------------------- hanger (wood body + chrome hook)
HL = 0.205          # half length, to the tip
HCAP = 0.013
def h_top(X): return 0.3215 - 0.55 * X * X
def h_height(X): return 0.034 - 0.06 * abs(X) + 0.006 * smoothstep(0.12, 0.19, abs(X))
def h_thick(X): return 0.0125 + float(os.environ.get('TIP_T', '0.008')) * smoothstep(0.09, 0.185, abs(X))

def hanger_body():
    b = bmesh.new()
    xs = []
    for k in range(0, 8):
        th = k / 7 * math.pi / 2
        xs.append((-(HL - HCAP) - HCAP * math.cos(th), math.sin(th)))
    nm = 44
    for k in range(1, nm):
        xs.append((-(HL - HCAP) + 2 * (HL - HCAP) * k / nm, 1.0))
    for k in range(7, -1, -1):
        th = k / 7 * math.pi / 2
        xs.append(((HL - HCAP) + HCAP * math.cos(th), math.sin(th)))
    rings = []
    seg = 5
    for X, sc in xs:
        t = h_thick(X)
        hh = h_height(X)
        zc = h_top(X) - hh / 2
        yc = hanger_y(X)
        r = 0.46 * t
        pts = []
        for qy, qz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            cy, cz = qy * (t / 2 - r), qz * (hh / 2 - r)
            for j in range(seg):
                a = math.radians(a0 + 90 * j / (seg - 1))
                pts.append((cy + r * math.cos(a), cz + r * math.sin(a)))
        if sc < 1e-6:
            rings.append([b.verts.new((X, yc, zc))] * len(pts))
        else:
            rings.append([b.verts.new((X, yc + py * sc, zc + pz * sc)) for py, pz in pts])
    m = len(rings[0])
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(m):
            q = [r0[j], r0[(j + 1) % m], r1[(j + 1) % m], r1[j]]
            q = [v for k, v in enumerate(q) if v not in q[:k]]
            if len(q) >= 3:
                b.faces.new(q)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-7)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    return obj_from_bmesh(b, "HangerWood", M_WOOD)

def tube(path, r, sides, name, mat, cap_end=True):
    b = bmesh.new()
    P = [Vector(p) for p in path]
    rings = []
    Bx = Vector((1, 0, 0))
    for i, p in enumerate(P):
        T = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        N = T.cross(Bx).normalized()
        rings.append([b.verts.new(p + r * (math.cos(a) * Bx + math.sin(a) * N)) for a in (k * math.tau / sides for k in range(sides))])
    if cap_end:
        T = (P[-1] - P[-2]).normalized()
        N = T.cross(Bx).normalized()
        for k in (1, 2, 3):
            th = k / 4 * math.pi / 2
            rings.append([b.verts.new(P[-1] + T * r * math.sin(th) + r * math.cos(th) * (math.cos(a) * Bx + math.sin(a) * N))
                          for a in (kk * math.tau / sides for kk in range(sides))])
        rings.append([b.verts.new(P[-1] + T * r)] * sides)
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(sides):
            q = [r0[j], r0[(j + 1) % sides], r1[(j + 1) % sides], r1[j]]
            q = [v for k, v in enumerate(q) if v not in q[:k]]
            if len(q) >= 3:
                b.faces.new(q)
    b.faces.new(rings[0][::-1])
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-7)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    return obj_from_bmesh(b, name, mat)

HOOK_R = 0.0022
CURL_R = 0.0150
CURL_ZC = RAIL_Z + RAIL_R + HOOK_R - CURL_R     # inner top of the curl rests on the rail
def hook():
    z0 = h_top(0) - 0.012
    zA = CURL_ZC - 0.034
    path = [(0, 0, z0 + (zA - z0) * k / 6) for k in range(7)]
    p0, c0, c1, p1 = Vector((0, 0, zA)), Vector((0, 0, zA + 0.017)), Vector((0, -CURL_R, CURL_ZC - 0.017)), Vector((0, -CURL_R, CURL_ZC))
    for k in range(1, 9):
        t = k / 8
        p = (1 - t) ** 3 * p0 + 3 * t * (1 - t) ** 2 * c0 + 3 * t * t * (1 - t) * c1 + t ** 3 * p1
        path.append(tuple(p))
    for k in range(1, 21):
        th = math.radians(180 - 215 * k / 20)
        path.append((0, CURL_R * math.cos(th), CURL_ZC + CURL_R * math.sin(th)))
    return tube(path, HOOK_R, 10, "HangerHook", M_CHROME)

def ferrule():
    b = bmesh.new()
    zt = h_top(0)
    pts = [(0.0, zt - 0.002), (0.0047, zt - 0.002), (0.0047, zt + 0.0035), (0.0040, zt + 0.0052), (0.0026, zt + 0.0058), (0.0, zt + 0.0058)]
    ob = lathe(pts, "HangerFerrule", M_CHROME, 20)
    return ob

wood = hanger_body()
hk = hook()
fer = ferrule()
# join hook + ferrule into one chrome mesh
for o in bpy.context.scene.objects:
    o.select_set(False)
hk.select_set(True)
fer.select_set(True)
bpy.context.view_layer.objects.active = hk
bpy.ops.object.join()
HANGER = [wood, hk]

def tris(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    n = 0
    for o in objs:
        me = o.evaluated_get(dg).to_mesh()
        me.calc_loop_triangles()
        n += len(me.loop_triangles)
    return n
for o in SHIRT + HANGER:
    print(f"  {o.name:13s} tris {tris([o]):6d}  mat {o.data.materials[0].name}")
print("SHIRT tris", tris(SHIRT), "HANGER tris", tris(HANGER))

# bounds (Blender coords)
def bounds(objs):
    vs = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
    return [round(min(v[i] for v in vs), 4) for i in range(3)], [round(max(v[i] for v in vs), 4) for i in range(3)]
print("shirt bounds", bounds(SHIRT))
print("ShirtBack bounds", bounds([shirt_back]))
print("hanger bounds", bounds(HANGER))

# ---------------------------------------------------------------- clearance check: hanger inside the cloth
import random
def clearance():
    worst = 1.0
    for v in wood.data.vertices:
        X, Y, Z = v.co
        px, py = X / S + 256, 300 - Z / S
        d = seam_dist_px(px, py)
        h = thickness(X, Z, d * S)
        c = mid(X, Z)
        lo, hi = c - h / 2 + 0.0022, c + h / 2 - 0.0022
        if py < 34 or not point_in_poly(px, py, bdense):
            continue
        worst = min(worst, Y - lo, hi - Y)
    return worst
print("hanger clearance inside shirt (m, >0 is good):", round(clearance(), 4))
_out = sum(1 for v in wood.data.vertices if not point_in_poly(v.co.x / S + 256, 300 - v.co.z / S, bdense))
print("hanger wood verts outside the back silhouette:", _out, "of", len(wood.data.vertices))

# ---------------------------------------------------------------- export
def export(path, objs, texcoords, meshopt=True):
    for o in bpy.context.scene.objects:
        o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=texcoords, export_normals=True, export_cameras=False, export_lights=False,
                              export_meshopt_compression_enable=meshopt)
    print("exported", path, os.path.getsize(path), "bytes")

if EXPORT:
    export(os.path.join(OUTD, "shirt.glb"), SHIRT, True)
    export(os.path.join(OUTD, "hanger.glb"), HANGER, False)
    export(os.path.join(HERE, "shirt_raw.glb"), SHIRT, True, False)

# ---------------------------------------------------------------- previews
if VIEWS:
    img = bpy.data.images.load(TEX)
    pm = fabric("ShirtBackPreview", "#ffffff")
    nt = pm.node_tree
    ti = nt.nodes.new("ShaderNodeTexImage")
    ti.image = img
    ti.interpolation = "Cubic"
    nt.links.new(ti.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])
    if "raw" not in VIEWS:
        shirt_back.data.materials[0] = pm
    rb = bmesh.new()
    bmesh.ops.create_cone(rb, cap_ends=True, segments=24, radius1=RAIL_R, radius2=RAIL_R, depth=0.62)
    rail = obj_from_bmesh(rb, "Rail", material("Steel", srgb("#aeb6c4"), 1.0, 0.25))
    rail.rotation_euler = (0, math.pi / 2, 0)
    rail.location = (0, 0, RAIL_Z)

    bpy.context.scene.view_settings.exposure = float(os.environ.get("EXPOSURE", "-1.4"))
    def shot(name, **kw):
        preview(os.path.join(OUTD, f"{name}{TAG}.png"), **kw)
    for v in VIEWS:
        if v == "back":
            shot("shirt_back", elev=4, azim=0, dist_scale=1.6)
        elif v == "34":
            shot("shirt_34", elev=14, azim=38, dist_scale=1.6)
        elif v == "side":
            shot("shirt_side", elev=6, azim=90, dist_scale=1.6)
        elif v == "top":
            shot("shirt_top", elev=62, azim=15, dist_scale=1.6)
        elif v == "low":
            shot("shirt_low", elev=-22, azim=-30, dist_scale=1.6)
        elif v == "close":
            shot("shirt_close", elev=22, azim=28, dist_scale=0.42, target=Vector((0, 0, 0.33)))
        elif v == "hem":
            shot("shirt_hem", elev=-8, azim=20, dist_scale=0.55, target=Vector((0, 0, -0.32)))
        elif v == "cuff":
            shot("shirt_cuff", elev=10, azim=60, dist_scale=0.4, target=Vector((0.25, 0.02, 0.17)))
        elif v.startswith("rake"):
            # grazing sun only, to judge the folds
            sc = bpy.context.scene
            sc.render.engine = "CYCLES"
            sc.cycles.samples = 24
            sc.cycles.use_denoising = True
            w = bpy.data.worlds.new("RW")
            w.use_nodes = True
            w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.02, 0.022, 0.03, 1)
            w.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0
            sc.world = w
            L = bpy.data.lights.new("RakeSun", "SUN")
            L.energy = float(os.environ.get("RAKE", "3.5"))
            L.angle = math.radians(4)
            lo = bpy.data.objects.new("RakeSun", L)
            sc.collection.objects.link(lo)
            side = -1 if v == "rakeL" else 1
            for o in SHIRT:
                o.shadow_terminator_geometry_offset = float(os.environ.get("TERM", "0.1"))
            lo.rotation_euler = Vector((float(os.environ.get("RX", "0.93")) * side, -float(os.environ.get("RY", "0.32")), float(os.environ.get("RZ", "0.18")))).to_track_quat("Z", "Y").to_euler()
            cam = bpy.data.cameras.new("RC")
            cam.lens = 70
            co = bpy.data.objects.new("RC", cam)
            sc.collection.objects.link(co)
            co.location = (0.25, -2.1, 0.15)
            co.rotation_euler = (Vector((0, 0, 0.0)) - co.location).to_track_quat("-Z", "Y").to_euler()
            sc.camera = co
            sc.render.resolution_x = sc.render.resolution_y = 640
            sc.render.filepath = os.path.join(OUTD, f"shirt_{v}{TAG}.png")
            bpy.ops.render.render(write_still=True)
            bpy.data.objects.remove(lo)
            bpy.data.objects.remove(co)
        elif v == "raw":
            shot("shirt_raw", elev=14, azim=38, dist_scale=1.6)
        elif v == "hanger":
            coll = bpy.context.scene.collection
            for o in SHIRT:
                coll.objects.unlink(o)
            shot("hanger_34", elev=16, azim=32, dist_scale=1.5)
            shot("hanger_front", elev=4, azim=0, dist_scale=1.5)
            for o in SHIRT:
                coll.objects.link(o)
