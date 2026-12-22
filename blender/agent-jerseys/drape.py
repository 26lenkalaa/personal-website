"""Cloth-simulated hanging football shirt: public/models/shirt.glb, for Shirt.tsx.

Run with `[ENV=value ...] blender/run_blender.sh agent-jerseys/drape.py` (one Blender job at a time).

The garment is cut from the same pattern as the shirt's painted canvas (outline() in Shirt.tsx, a
512 x 600 canvas): a back and a front panel joined along the shoulders, the sleeve tops, the
underarms and the sides. Every vertex keeps its place on the pattern as its UV (the back
u = px / 512, the front mirrored), so the painted back (name, number, trims) and front (crest,
sponsor) stay printed on the cloth wherever it falls.

This replaces jersey.py's sculpted shirt; jersey.py still makes hanger.glb. The shirt starts as a
loose garment around that walnut hanger (rebuilt here from the same numbers, as the collider), and
Blender's cloth solver lets it fall: the shoulders settle onto the hanger, the sleeves swing down,
the front falls in at the chest below the collar and the body hangs into folds down to the hem.
The settled cloth is then frozen, and a ribbed collar and cuffs are laid along its openings, on the
cloth (placed through the pattern, so each band sits exactly on its own panel).

Blender Z-up, metres; the glTF export makes three.js (x, y, z) = Blender (x, z, -y). The origin is
the <Shirt> group's origin (the hanger's too); the back faces Blender -Y (three.js +Z, the room).

Output (OUT, default the scratchpad): shirt.glb with two meshes,
  Shirt  the cloth, materials ShirtBack and ShirtFront (both with the pattern UVs)
  Trim   collar and cuffs, material Trim, UVs: u runs along the band (1 = RIB_UV metres), v across it
and a morph target "B" on both: a second, independently settled drape (it takes A's shape where the
cloth lies on the hanger, so every blend stays clear of it), so each shirt in the row can hang a
little differently from one shared geometry (Shirt.tsx sets the blend per shirt).

About 12.5k triangles: 9.4k of cloth (drawn from both sides, no inner copy) and 3.1k of ribbing.
Run with OUT=... to choose the output folder, then copy shirt.glb to public/models/.

Env:
  VIEWS   comma list of preview renders: back, front, 34, side, close, cuff, shoulder, rake, raketop,
          rakefront (default "back,34,front"); "none". SHAPE=B previews the second drape.
  EXPORT  "1" (default) writes shirt.glb
  FRAMES  simulated frames (default 240)
  VARIANT "1" (default) also simulates the B drape for the morph target
"""
import sys, os, math, random
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import *
import bpy, bmesh
from mathutils import Vector, kdtree
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt

HERE = os.path.dirname(os.path.abspath(__file__))
OUTD = os.environ.get("OUT", "/private/tmp/claude-501/s/511598467265/scratchpad/muse/jerseys/blender")
os.makedirs(OUTD, exist_ok=True)
VIEWS = [v for v in os.environ.get("VIEWS", "back,34,front").split(",") if v and v != "none"]
EXPORT = os.environ.get("EXPORT", "1") == "1"
TAG = os.environ.get("TAG", "")
FRAMES = int(os.environ.get("FRAMES", "240"))
VARIANT = os.environ.get("VARIANT", "1") == "1"
def envf(k, d): return float(os.environ.get(k, d))

W = 0.66
S = W / 512                # metres per canvas px

def X_of(px): return (px - 256) * S
def Z_of(py): return (300 - py) * S
def clamp(x, a, b): return a if x < a else b if x > b else x
def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)

# ---------------------------------------------------------------- the pattern: outline() from Shirt.tsx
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

LAT = envf("LAT", "9")     # lattice spacing in canvas px (9 px = 11.6 mm)
DS = {"seam": LAT, "hem": LAT, "cuffR": 7.0, "cuffL": 7.0, "neck": 7.0}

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
        f = 0.0 if cum[j + 1] == cum[j] else clamp((t - cum[j]) / (cum[j + 1] - cum[j]), 0.0, 1.0)
        out.append((pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f))
    out[0], out[-1] = pts[0], pts[-1]
    return out

CORNER_SEGS = {3, 5, 11, 13}   # the rounded cuff corners
def boundary(neck_dip):
    """Ordered boundary points of one panel: dict(p, kind 'seam'|'open', key)."""
    segs = SEGS(neck_dip)
    pts = []
    for i, sg in enumerate(segs):
        rs = resample(seg_dense(sg), 5.0 if i in CORNER_SEGS else DS[sg[0]])
        prev = segs[i - 1][0]
        kind0 = "open" if (prev != "seam" and sg[0] != "seam") else "seam"
        pts.append(dict(p=rs[0], kind=kind0, key=("P", rs[0])))
        for j, q in enumerate(rs[1:-1]):
            kind = "seam" if sg[0] == "seam" else "open"
            key = ("S", i, j) if sg[0] != "neck" else ("N", neck_dip, j)
            pts.append(dict(p=q, kind=kind, key=key))
    dense = []
    for sg in segs:
        dense += seg_dense(sg, 60)[:-1]
    return pts, dense

def point_in_poly(x, y, poly):
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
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

SEAM_DENSE = []
for sg in SEGS(62):
    if sg[0] == "seam":
        SEAM_DENSE += seg_dense(sg, 300)
SEAM_KD = make_kd(SEAM_DENSE)
def seam_dist_px(px, py):
    return SEAM_KD.find((px, py, 0.0))[2]

def panel_points(pts, dense, lattice):
    """Interior points: a triangular lattice, plus two rows following the seams."""
    poly = resample(dense + [dense[0]], 5.0)[:-1]
    out_kd = make_kd(dense)
    def dist_out(x, y): return out_kd.find((x, y, 0.0))[2]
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
    for b in pts:
        add(b["p"])
    sx, sy = SEAM_DENSE[150]
    tx, ty = SEAM_DENSE[151][0] - sx, SEAM_DENSE[151][1] - sy
    tl = math.hypot(tx, ty)
    sign = 1 if point_in_poly(sx - ty / tl * 3, sy + tx / tl * 3, poly) else -1
    interior = []
    for d, r in ((0.5 * lattice, 0.9 * lattice), (1.35 * lattice, 0.95 * lattice)):
        for sg in SEGS(62):
            if sg[0] != "seam":
                continue
            dd = seg_dense(sg, 300)
            for i in range(len(dd) - 1):
                (ax, ay), (bx, by) = dd[i], dd[i + 1]
                tx, ty = bx - ax, by - ay
                tl = math.hypot(tx, ty) or 1
                p = (ax - ty / tl * d * sign, ay + tx / tl * d * sign)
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
    vco, faces, orig_v = res[0], res[2], res[3]
    vinfo = []
    for i, co in enumerate(vco):
        src = orig_v[i][0] if orig_v[i] else None
        vinfo.append((co.x, -co.y, src))
    return vinfo, faces

# ---------------------------------------------------------------- the loose starting shape (also the cloth's rest shape)
ARM_A = (X_of(428), Z_of(66))    # shoulder tip
ARM_B = (X_of(398), Z_of(198))   # underarm
_ax, _az = ARM_B[0] - ARM_A[0], ARM_B[1] - ARM_A[1]
_al = math.hypot(_ax, _az)
ARM_N = (-_az / _al, _ax / _al) if -_az > 0 else (_az / _al, -_ax / _al)

def sleeve_mask(X, Z):
    sd = (abs(X) - ARM_A[0]) * ARM_N[0] + (Z - ARM_A[1]) * ARM_N[1]
    return smoothstep(-0.012, 0.022, sd)

HL = 0.205                     # the hanger's half length, to its tips
DROP = envf("DROP", "0.010")   # the shirt is lowered this much until its shoulders meet the hanger
SLEEVE_H = envf("SLEEVE_H", "0.010")
BODY_H = envf("BODY_H", "0.008")
TOP_H = envf("TOP_H", "0.036")
def hmax(X, Z):
    """How far apart the back and front start: room for the hanger across the shoulders, otherwise
    close together, so the cloth's rest shape is a flat garment and only the hanger holds it open."""
    # only where the hanger is: from a little under its bottom edge (in pattern height, before the drop)
    ax = min(abs(X), HL)
    bottom = 0.3215 - 0.55 * ax * ax - (0.034 - 0.06 * ax + 0.006 * smoothstep(0.12, 0.19, ax)) + DROP
    top = smoothstep(bottom - envf("TOP_RAMP", "0.04"), bottom + 0.004, Z) * smoothstep(envf("TIP_X", "0.225"), 0.20, abs(X))
    # just clear of the hanger: its thickness, plus the collision gaps on both sides
    th = 0.0125 + 0.008 * smoothstep(0.09, 0.185, abs(X)) + envf("TOP_GAP", "0.012")
    hb = BODY_H + (th - BODY_H) * top
    ms = sleeve_mask(X, Z)
    return hb * (1 - ms) + max(SLEEVE_H, hb) * ms

ROUND_W = envf("ROUND_W", "0.016")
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

def hanger_y(X):
    return 0.020 * (X / 0.24) ** 2

FOLD_A = envf("FOLD_A", "0.012")
FOLD_PHASE = [0.0]   # shifts the remembered creases, for the second drape
def memory(X, Z):
    """Soft creases the fabric remembers (from being folded and worn): long, shallow waves that open
    out towards the hem. They're in the cloth's rest shape, so the simulation keeps or drops them as
    the hang allows; they also give the body a little spare width to fall into folds."""
    grow = smoothstep(0.24, -0.1, Z)
    ph = FOLD_PHASE[0]
    w = math.sin(2 * math.pi * X / (0.105 + 0.03 * (0.2 - Z)) + 0.7 + 2.2 * Z + ph)
    w += 0.45 * math.sin(2 * math.pi * (X * 1.7 + Z * 0.6) / 0.11 + 2.3 - 1.3 * ph)
    return FOLD_A * grow * w * (1 - sleeve_mask(X, Z))

def mid(X, Z):
    """The garment's mid-surface: following the hanger's curve, with the remembered creases."""
    Ac = 0.012 + 0.008 * smoothstep(-0.2, 0.25, Z)
    return Ac * (X / 0.24) ** 2 + memory(X, Z)

def surf(px, py, side, d_px=None):
    X, Z = X_of(px), Z_of(py)
    d = (seam_dist_px(px, py) if d_px is None else d_px) * S
    return Vector((X, mid(X, Z) + side * thickness(X, Z, d) / 2, Z))

# ---------------------------------------------------------------- the hanger (collider): jersey.py's walnut body
HCAP = 0.013
def h_top(X): return 0.3215 - 0.55 * X * X
def h_height(X): return 0.034 - 0.06 * abs(X) + 0.006 * smoothstep(0.12, 0.19, abs(X))
def h_thick(X): return 0.0125 + 0.008 * smoothstep(0.09, 0.185, abs(X))

def hanger_body(name, grow=0.0):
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
        t = h_thick(X) + 2 * grow
        hh = h_height(X) + 2 * grow
        zc = h_top(X) - h_height(X) / 2
        yc = hanger_y(X)
        r = 0.46 * t
        pts = []
        for qy, qz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            cy, cz = qy * (t / 2 - r), qz * (hh / 2 - r)
            for j in range(seg):
                a = math.radians(a0 + 90 * j / (seg - 1))
                pts.append((cy + r * math.cos(a), cz + r * math.sin(a)))
        X2 = X * (1 + grow / HL)
        if sc < 1e-6:
            rings.append([b.verts.new((X2, yc, zc))] * len(pts))
        else:
            rings.append([b.verts.new((X2, yc + py * sc, zc + pz * sc)) for py, pz in pts])
    m = len(rings[0])
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(m):
            q = [r0[j], r0[(j + 1) % m], r1[(j + 1) % m], r1[j]]
            q = [v for k, v in enumerate(q) if v not in q[:k]]
            if len(q) >= 3:
                b.faces.new(q)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-7)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    return obj_from_bmesh(b, name, material("Wood", srgb("#5b3a22"), 0.0, 0.34))

# ---------------------------------------------------------------- build the garment
def build_garment():
    bpts, bdense = boundary(62)
    fpts, fdense = boundary(96)
    bv, bfaces = triangulate(bpts, panel_points(bpts, bdense, LAT))
    fv, ffaces = triangulate(fpts, panel_points(fpts, fdense, LAT))
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    pat = bm.verts.layers.float_vector.new("pattern")   # (px, py, side)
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
                v[pat] = (px, py, 0)
                shared[b["key"]] = v
                out.append(v)
            else:
                v = bm.verts.new(surf(px, py, side))
                v[pat] = (px, py, side)
                out.append(v)
        return out
    BV = panel_verts(bv, bpts, -1)
    FV = panel_verts(fv, fpts, +1)
    def add_faces(V, vinfo, faces, side, mi):
        for f in faces:
            a, b, c = f[0], f[1], f[2]
            (x0, y0, _), (x1, y1, _), (x2, y2, _) = vinfo[a], vinfo[b], vinfo[c]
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
    add_faces(BV, bv, bfaces, -1, 0)
    add_faces(FV, fv, ffaces, +1, 1)
    print("garment verts", len(bm.verts), "faces", len(bm.faces), "open edges", sum(1 for e in bm.edges if e.is_boundary),
          "non-manifold", sum(1 for e in bm.edges if len(e.link_faces) > 2))
    # distance from each vertex to the nearest opening (collar, cuffs, hem), for the stiff edge group
    bm.verts.ensure_lookup_table()
    edge_pts = [v.co.copy() for v in bm.verts if v.is_boundary]
    kd = kdtree.KDTree(len(edge_pts))
    for i, c in enumerate(edge_pts):
        kd.insert(c, i)
    kd.balance()
    stiff = [smoothstep(envf("EDGE_W", "0.03"), 0.004, kd.find(v.co)[2]) for v in bm.verts]
    # a little stiffer over the hanger's ends, so the shoulder rounds over them instead of folding square
    sh = envf("SHOULDER_STIFF", "0.15")
    for i, v in enumerate(bm.verts):
        x, _, z = v.co
        d2 = (abs(x) - 0.205) ** 2 + (z - (0.30 - DROP)) ** 2
        stiff[i] = max(stiff[i], sh * math.exp(-d2 / envf("SHOULDER_R", "0.045") ** 2))
    ob = obj_from_bmesh(bm, "Shirt", M_BACK)
    ob.data.materials.append(M_FRONT)
    vg = ob.vertex_groups.new(name="stiff")
    for i, w in enumerate(stiff):
        if w > 0:
            vg.add([i], w, "REPLACE")
    return ob

def start_shape(garment, phase):
    """The loose starting (and rest) shape again, with the remembered creases shifted by `phase`."""
    FOLD_PHASE[0] = phase
    pat = garment.data.attributes["pattern"].data
    out = []
    for i in range(len(garment.data.vertices)):
        px, py, side = pat[i].vector
        out.append(surf(px, py, -1, 0.0) if side == 0 else surf(px, py, side))
    FOLD_PHASE[0] = 0.0
    return out

# ---------------------------------------------------------------- the drape
def drape(garment, seed, shift_x, tilt, frames, phase=0.0):
    """Let the cloth fall onto the hanger; returns the settled vertex positions."""
    rnd = random.Random(seed)
    me = garment.data
    base = [v.co.copy() for v in me.vertices]
    start = start_shape(garment, phase)
    # hang it a touch off centre and off square, and lower it until the shoulders meet the hanger
    drop = DROP
    for v, co in zip(me.vertices, start):
        x, y, z = co
        c, s = math.cos(tilt), math.sin(tilt)
        x2 = x * c - (z - 0.3) * s
        z2 = x * s + (z - 0.3) * c + 0.3
        v.co = Vector((x2 + shift_x, y + rnd.uniform(-1, 1) * 0.0004, z2 - drop))
    me.update()
    col = hanger_body("Collider", envf("GROW", "0.0015"))
    cm = col.modifiers.new("Collision", "COLLISION")
    cs = col.collision
    cs.thickness_outer = envf("COL_OUT", "0.002")
    cs.thickness_inner = 0.004
    cs.cloth_friction = envf("COL_FRIC", "40")
    cs.damping = 0.6
    cs.use_culling = False

    mod = garment.modifiers.new("Cloth", "CLOTH")
    st = mod.settings
    st.quality = int(envf("QUALITY", "12"))
    st.mass = envf("MASS", "0.2")
    st.air_damping = envf("AIR", "5.0")
    st.bending_model = "ANGULAR"
    st.tension_stiffness = st.compression_stiffness = envf("TENSION", "18")
    st.shear_stiffness = envf("SHEAR", "6")
    st.bending_stiffness = envf("BEND", "0.09")
    st.tension_damping = st.compression_damping = st.shear_damping = envf("DAMP", "6")
    st.bending_damping = envf("BEND_DAMP", "0.6")
    st.internal_friction = 0.0
    # the ribbed collar and cuffs and the turned hem are stiffer than the jersey: their edges stay clean
    st.vertex_group_bending = "stiff"
    st.bending_stiffness_max = envf("BEND", "0.09") * envf("EDGE_BEND", "40")
    st.vertex_group_structural_stiffness = "stiff"
    st.tension_stiffness_max = st.compression_stiffness_max = envf("TENSION", "18") * 3
    cc = mod.collision_settings
    cc.use_collision = True
    cc.collision_quality = int(envf("CQ", "4"))
    cc.distance_min = envf("CDIST", "0.002")
    cc.friction = 20
    cc.use_self_collision = True
    cc.self_distance_min = envf("SDIST", "0.0015")
    cc.self_friction = envf("SFRIC", "8")
    mod.point_cache.frame_start = 1
    mod.point_cache.frame_end = frames
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 1, frames
    prev = None
    for f in range(1, frames + 1):
        scene.frame_set(f)
        if f % 15 == 0 or f == frames:
            ev = garment.evaluated_get(bpy.context.evaluated_depsgraph_get())
            cur = [v.co.copy() for v in ev.data.vertices]
            if prev is not None:
                mv = max((a - b).length for a, b in zip(cur, prev))
                av = sum((a - b).length for a, b in zip(cur, prev)) / len(cur)
                print(f"  frame {f}: moved since last check max {mv * 1000:.1f} mm, mean {av * 1000:.2f} mm")
            prev = cur
    ev = garment.evaluated_get(bpy.context.evaluated_depsgraph_get())
    out = [v.co.copy() for v in ev.data.vertices]
    garment.modifiers.remove(mod)
    for v, co in zip(me.vertices, base):
        v.co = co
    me.update()
    bpy.data.objects.remove(col)
    scene.frame_set(1)
    return out

def relax(me, coords, iters=1, k=0.35):
    """A light Laplacian pass on the settled cloth (not its open edges): irons out solver jitter."""
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    P = [c.copy() for c in coords]
    nb = [[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]
    fixed = [v.is_boundary for v in bm.verts]
    for _ in range(iters):
        Q = []
        for i, p in enumerate(P):
            if fixed[i] or not nb[i]:
                Q.append(p)
                continue
            avg = sum((P[j] for j in nb[i]), Vector()) / len(nb[i])
            Q.append(p.lerp(avg, k))
        P = Q
    bm.free()
    return P

# ---------------------------------------------------------------- collar and cuffs: ribbed bands on the settled cloth
from mathutils.geometry import barycentric_transform

class PanelMap:
    """Finds the settled cloth's 3D point (and normal) at any pattern point of one panel, by
    interpolating inside the pattern triangle that holds it: so a band laid along an opening sits
    exactly on its own panel, even where a flattened sleeve puts the other panel a hair away."""
    def __init__(self, me, mi):
        pat = me.attributes["pattern"].data
        self.co = [v.co.copy() for v in me.vertices]
        self.no = [v.normal.copy() for v in me.vertices]
        self.p2 = [Vector((pat[k].vector[0], pat[k].vector[1], 0.0)) for k in range(len(me.vertices))]
        self.tris = [tuple(p.vertices) for p in me.polygons if p.material_index == mi]
        self.bvh = BVHTree.FromPolygons(self.p2, self.tris)
    def at(self, px, py):
        loc, _, fi, _ = self.bvh.find_nearest(Vector((px, py, 0.0)))
        a, b, c = self.tris[fi]
        A, B, C = self.p2[a], self.p2[b], self.p2[c]
        pos = barycentric_transform(loc, A, B, C, self.co[a], self.co[b], self.co[c])
        nrm = barycentric_transform(loc, A, B, C, self.no[a], self.no[b], self.no[c]).normalized()
        return pos, nrm

def opening_samples(seg, ds):
    """Points along one panel's opening (pattern px), with the in-panel normal at each."""
    pts = resample(seg_dense(seg, 400), ds)
    out = []
    for k, (x, y) in enumerate(pts):
        a = pts[max(k - 1, 0)]
        b = pts[min(k + 1, len(pts) - 1)]
        tx, ty = b[0] - a[0], b[1] - a[1]
        tl = math.hypot(tx, ty)
        out.append(((x, y), (-ty / tl, tx / tl)))
    return out

RIB_UV = 0.02   # metres of band per UV unit along it
# band profile: (metres in from the edge, negative beyond it; metres off the cloth, negative inside)
def band(maps, segs, width, over, t_out, t_in, w_in, name, ds=3.5):
    """A knitted band sewn along an opening: it lies on the cloth from `width` in from the edge,
    stands `over` beyond it, rolls over the edge and comes back `w_in` down the inside.
    `segs` = [(panel, pattern segment)] going once round the opening."""
    prof = [
        (width, 0.0004), (width - 0.0016, t_out * 0.85), (width * 0.55, t_out), (0.0, t_out * 0.95),
        (-over * 0.7, t_out * 0.7), (-over, 0.0), (-over * 0.7, -t_in * 0.8), (0.0, -t_in),
        (w_in, -t_in * 0.9), (w_in + 0.0012, -0.0004),
    ]
    rings, edge = [], []
    for si, (mi, seg) in enumerate(segs):
        samples = opening_samples(seg, ds)
        # which way is into the panel: test a step either side against the panel's outline
        (x0, y0), (nx, ny) = samples[len(samples) // 2]
        poly = boundary(62 if mi == 0 else 96)[1]
        sign = 1 if point_in_poly(x0 + nx * 4, y0 + ny * 4, poly) else -1
        if si > 0:
            samples = samples[1:]           # the corner was the previous panel's last ring
        if si == len(segs) - 1:
            samples = samples[:-1]          # and the first ring closes the loop
        for (x, y), (nx, ny) in samples:
            nx, ny = nx * sign, ny * sign
            m = maps[mi]
            e, en = m.at(x, y)
            e2, _ = m.at(x + nx * 2.5, y + ny * 2.5)
            D = e2 - e
            D = (D - en * en.dot(D)).normalized()
            ring = []
            for d, h in prof:
                if d > 0.0015:
                    q, qn = m.at(x + nx * d / S, y + ny * d / S)
                    ring.append(q + qn * h)
                else:
                    ring.append(e + D * d + en * h)
            rings.append(ring)
            edge.append(e)
    b = bmesh.new()
    uvl = b.loops.layers.uv.new("UVMap")
    V = [[b.verts.new(q) for q in ring] for ring in rings]
    m_ = len(V)
    arc = [0.0]
    for k in range(1, m_ + 1):
        arc.append(arc[-1] + (edge[k % m_] - edge[k - 1]).length)
    k_ = len(prof)
    vs = [j / (k_ - 1) for j in range(k_)]
    for i in range(m_):
        r0, r1 = V[i], V[(i + 1) % m_]
        u0, u1 = arc[i] / RIB_UV, arc[i + 1] / RIB_UV
        for j in range(k_ - 1):
            f = b.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j]))
            for loop_, (u, vv) in zip(f.loops, ((u0, vs[j]), (u0, vs[j + 1]), (u1, vs[j + 1]), (u1, vs[j]))):
                loop_[uvl].uv = (u, vv)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    return obj_from_bmesh(b, name, M_TRIM)

def trims(garment):
    me = garment.data
    me.update()
    maps = [PanelMap(me, 0), PanelMap(me, 1)]
    bseg = SEGS(62)
    fseg = SEGS(96)
    rev = lambda sg: (sg[0], sg[1], *sg[2:][::-1])
    # each opening once round: along the back, then back along the front
    neck = [(0, bseg[0]), (1, rev(fseg[0]))]
    cuff_r = [(0, bseg[4]), (1, rev(fseg[4]))]
    cuff_l = [(0, bseg[12]), (1, rev(fseg[12]))]
    parts = [band(maps, neck, envf("COLLAR_W", "0.016"), 0.004, 0.0019, 0.0015, 0.010, "Collar")]
    parts.append(band(maps, cuff_r, envf("CUFF_W", "0.019"), 0.0025, 0.0018, 0.0014, 0.010, "CuffR"))
    parts.append(band(maps, cuff_l, envf("CUFF_W", "0.019"), 0.0025, 0.0018, 0.0014, 0.010, "CuffL"))
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    parts[0].name = "Trim"
    parts[0].data.name = "Trim"
    return parts[0]

# ================================================================= build
reset()
M_BACK = material("ShirtBack", srgb("#e9edf3"), 0.0, 0.8)
M_FRONT = material("ShirtFront", srgb("#e9edf3"), 0.0, 0.8)
M_TRIM = material("Trim", srgb("#132257"), 0.0, 0.7)

garment = build_garment()
A = drape(garment, int(envf("SEED", "3")), envf("SHIFT_X", "0.003"), envf("TILT", "0.012"), FRAMES)
A = relax(garment.data, A, int(envf("RELAX", "1")))
B = None
if VARIANT:
    B = drape(garment, int(envf("SEED_B", "11")), envf("SHIFT_X_B", "0.003"), envf("TILT_B", "-0.004"), FRAMES, envf("PHASE_B", "2.2"))
    B = relax(garment.data, B, int(envf("RELAX", "1")))
    # Where the cloth lies on the hanger, B takes A's shape (fading out a few cm away), so that any
    # blend of the two (Shirt.tsx mixes them per shirt) stays clear of the hanger too: two clear
    # drapes can still cross it halfway between them.
    probe = hanger_body("Probe")
    tree = BVHTree.FromObject(probe, bpy.context.evaluated_depsgraph_get())
    bpy.data.objects.remove(probe)
    for i, (a, b) in enumerate(zip(A, B)):
        d = (tree.find_nearest(a)[0] - a).length
        B[i] = b.lerp(a, smoothstep(envf("PIN_FADE", "0.06"), 0.02, d))

def set_coords(ob, coords):
    for v, c in zip(ob.data.vertices, coords):
        v.co = c
    ob.data.update()

set_coords(garment, A)
trim = trims(garment)
if B is not None:
    # the B drape as a shape key on the cloth, and on a trim rebuilt along B's openings
    set_coords(garment, B)
    trim_b = trims(garment)
    set_coords(garment, A)
    garment.shape_key_add(name="Basis")
    kb = garment.shape_key_add(name="B")
    for i, c in enumerate(B):
        kb.data[i].co = c
    kb.value = 0.0
    assert len(trim_b.data.vertices) == len(trim.data.vertices)
    trim.shape_key_add(name="Basis")
    kt = trim.shape_key_add(name="B")
    for i, v in enumerate(trim_b.data.vertices):
        kt.data[i].co = v.co
    kt.value = 0.0
    bpy.data.objects.remove(trim_b)

def tris(ob):
    me = ob.data
    me.calc_loop_triangles()
    return len(me.loop_triangles)
print("TRIS shirt", tris(garment), "trim", tris(trim), "total", tris(garment) + tris(trim))
def bounds(ob):
    vs = [ob.matrix_world @ v.co for v in ob.data.vertices]
    return [round(min(v[i] for v in vs), 4) for i in range(3)], [round(max(v[i] for v in vs), 4) for i in range(3)]
print("shirt bounds", bounds(garment))

# the real hanger, for the previews and to check that it stays inside the cloth
hanger = hanger_body("Hanger")
def inside_check(coords, label):
    tree = BVHTree.FromObject(hanger, bpy.context.evaluated_depsgraph_get())
    bad = 0
    for c in coords:
        loc, nrm, _, dist = tree.find_nearest(c)
        if loc is not None and (c - loc).dot(nrm) < 0:
            bad += 1
    print(f"cloth verts inside the hanger ({label}):", bad)
inside_check(A, "A")
if B is not None:
    inside_check(B, "B")
    hb = BVHTree.FromObject(hanger, bpy.context.evaluated_depsgraph_get())
    polys = [tuple(p.vertices) for p in garment.data.polygons]
    for t in (0.0, 0.25, 0.5, 0.7, 1.0):
        co = [a.lerp(b, t) for a, b in zip(A, B)]
        inside = []
        for c in co:
            loc, nrm, _, _ = hb.find_nearest(c)
            if loc is not None and (c - loc).dot(nrm) < 0:
                inside.append((c - loc).length)
        print(f"blend {t}: cloth triangles crossing the hanger:", len(BVHTree.FromPolygons(co, polys).overlap(hb)),
              "verts inside:", len(inside), "deepest (mm):", round(max(inside, default=0) * 1000, 1))

if EXPORT:
    for o in bpy.context.scene.objects:
        o.select_set(o in (garment, trim))
    path = os.path.join(OUTD, "shirt.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=False, export_yup=True,
                              export_texcoords=True, export_normals=True, export_cameras=False, export_lights=False,
                              export_morph=True, export_morph_normal=True, export_morph_tangent=False,
                              export_meshopt_compression_enable=True)
    print("exported", path, os.path.getsize(path), "bytes")

# ---------------------------------------------------------------- previews
if VIEWS:
    TEX = os.path.join(OUTD, "test_back.png")
    if os.path.exists(TEX):
        img = bpy.data.images.load(TEX)
        nt = M_BACK.node_tree
        ti = nt.nodes.new("ShaderNodeTexImage")
        ti.image = img
        nt.links.new(ti.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])
    rb = bmesh.new()
    bmesh.ops.create_cone(rb, cap_ends=True, segments=24, radius1=0.008, radius2=0.008, depth=0.62)
    rail = obj_from_bmesh(rb, "Rail", material("Steel", srgb("#aeb6c4"), 1.0, 0.25))
    rail.rotation_euler = (0, math.pi / 2, 0)
    rail.location = (0, 0, 0.42)
    bpy.context.scene.view_settings.exposure = envf("EXPOSURE", "-1.4")
    which = os.environ.get("SHAPE", "A")
    if which == "B" and garment.data.shape_keys:
        garment.data.shape_keys.key_blocks["B"].value = 1.0
        trim.data.shape_keys.key_blocks["B"].value = 1.0
    if os.environ.get("NOTRIM") == "1":
        bpy.context.scene.collection.objects.unlink(trim)
    def shot(name, **kw):
        preview(os.path.join(OUTD, f"{name}{TAG}.png"), **kw)
    def rake(name, azim, elev, light_dir, target=Vector((0, 0, 0)), lens=55, dist=2.0):
        """Grazing sun only, to judge the folds."""
        sc = bpy.context.scene
        sc.render.engine = "CYCLES"
        sc.cycles.samples = 24
        sc.cycles.use_denoising = True
        w = bpy.data.worlds.new("RW")
        w.use_nodes = True
        w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.03, 0.033, 0.045, 1)
        w.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0
        sc.world = w
        L = bpy.data.lights.new("RakeSun", "SUN")
        L.energy = envf("RAKE", "3.5")
        L.angle = math.radians(3)
        lo = bpy.data.objects.new("RakeSun", L)
        sc.collection.objects.link(lo)
        lo.rotation_euler = Vector(light_dir).to_track_quat("Z", "Y").to_euler()
        cam = bpy.data.cameras.new("RC")
        cam.lens = lens
        co = bpy.data.objects.new("RC", cam)
        sc.collection.objects.link(co)
        e, a = math.radians(elev), math.radians(azim)
        co.location = target + Vector((dist * math.cos(e) * math.sin(a), -dist * math.cos(e) * math.cos(a), dist * math.sin(e)))
        co.rotation_euler = (target - co.location).to_track_quat("-Z", "Y").to_euler()
        sc.camera = co
        sc.render.resolution_x = sc.render.resolution_y = 640
        sc.render.filepath = os.path.join(OUTD, f"drape_{name}{TAG}.png")
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(lo)
        bpy.data.objects.remove(co)
    for v in VIEWS:
        if v == "back":
            shot("drape_back", elev=4, azim=0, dist_scale=1.7)
        elif v == "front":
            shot("drape_front", elev=8, azim=180, dist_scale=1.7)
        elif v == "34":
            shot("drape_34", elev=14, azim=38, dist_scale=1.7)
        elif v == "side":
            shot("drape_side", elev=6, azim=90, dist_scale=1.7)
        elif v == "close":
            shot("drape_close", elev=18, azim=200, dist_scale=0.45, target=Vector((0, 0, 0.27)))
        elif v == "rake":
            rake("rake", 0, 6, (0.75, -0.45, 0.5))
        elif v == "rakefront":
            rake("rakefront", 180, 10, (-0.6, 0.5, 0.65))
        elif v == "raketop":
            rake("raketop", 8, 10, (0.15, -0.55, 0.85))
        elif v == "shoulder":
            shot("drape_shoulder", elev=12, azim=-25, dist_scale=0.5, target=Vector((0.17, 0.0, 0.26)))
        elif v == "shoulderB":
            shot("drape_shoulderB", elev=30, azim=25, dist_scale=0.5, target=Vector((-0.17, 0.0, 0.26)))
        elif v == "cuff":
            shot("drape_cuff", elev=10, azim=40, dist_scale=0.45, target=Vector((0.24, 0.0, 0.12)))
