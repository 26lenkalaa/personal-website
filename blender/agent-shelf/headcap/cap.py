"""Six-panel baseball cap: navy crown with soft panel puff and creased seams, embroidered eyelets,
a white fabric button, a curved peak with tonal stitch rows and a small gold crest on the front.
Origin = crown base centre, z = 0 at the crown rim (lowest point), peak towards -Y.
Env: TAG (png prefix), EXPORT=1 to write the GLB, VIEWS = 'a' | 'b' | 'c'."""
import sys, os, math
WD = "/private/tmp/claude-501/s/511598467265/scratchpad/blender"
sys.path.append(WD)
sys.path.append(os.path.join(WD, "agent-shelf", "headcap"))
from common import reset, export_glb
from hc_util import *
import bmesh
from mathutils import Vector

reset()
M_NAVY, M_STITCH, M_WHITE, M_GOLD, M_LINING = range(5)
mats = [
    mat("Navy", "#132257", 0.0, 0.86),
    mat("Stitch", "#22336f", 0.0, 0.8),
    mat("White", "#f5f7fb", 0.0, 0.8),
    mat("Gold", "#c9a55a", 0.55, 0.42),
    mat("Lining", "#0c1430", 0.0, 0.9),
]

A, B = 0.0745, 0.0815      # crown base half width (x) / half length (y)
H, YA = 0.0855, 0.0        # crown apex height, apex over the base centre
P, T = 0.064, 0.0034       # peak projection beyond the crown front, peak thickness
R_BEND = 0.15              # radius of the peak's side-to-side curve
TP = math.tan(math.radians(2.0))   # peak tilted up a touch
WALL = 0.0028              # crown thickness at the base edge
PUFF = 0.003
SEAMS = [-math.pi / 2 + k * math.pi / 3 for k in range(6)]

def bend(x):
    return R_BEND - math.sqrt(max(R_BEND ** 2 - x * x, 0.0))

AM = math.radians(82)      # the peak's tips, either side of the front

def base_xy(a):            # a = 0 at the front centre, +-AM at the tips
    return Vector((A * math.sin(a), -B * math.cos(a), 0))

def base_n(a):
    return Vector((math.sin(a) / A, -math.cos(a) / B, 0)).normalized()

def brim_w(a):
    return P * math.cos(min(abs(a) / AM, 1.0) * math.pi / 2) ** 1.3

def peak_inner(a):
    return base_xy(a) * 0.96

def peak_outer(a):
    return base_xy(a) + base_n(a) * brim_w(a)

def outer_n(a):
    h = 1e-4
    d = peak_outer(a + h) - peak_outer(a - h)
    n = Vector((d.y, -d.x, 0)).normalized()
    return n if n.dot(peak_outer(a)) > 0 else -n

# the peak's mid-surface: a cylinder bend side to side, tilted up a touch; ZC (front centre)
# is the lowest height that keeps every part of the peak's underside at or above z = 0
ZC = 0.0
for i in range(201):
    a = (i / 100 - 1) * AM
    for j in range(11):
        q = peak_inner(a).lerp(peak_outer(a) + outer_n(a) * T / 2, j / 10)
        ZC = max(ZC, T / 2 + 0.00015 + bend(q.x) - TP * (-q.y - B))

def peak_mid(x, y):
    return ZC - bend(x) + TP * (-y - B)

def base_z(phi):
    x, y = A * math.cos(phi), B * math.sin(phi)
    if y >= 0:
        return 0.0
    return max(0.0, peak_mid(x, y) - T / 2 - 0.0003)

def prof(phi, t):
    u = t * math.pi / 2
    front = (1 - math.sin(phi)) / 2
    ec = 1.1 - 0.35 * front
    return math.cos(u) ** ec, math.sin(u) ** 0.97 if u > 0 else 0.0

def crown0(phi, t):
    """Un-puffed crown surface."""
    k, s = prof(phi, t)
    zb = base_z(phi)
    bx, by = A * math.cos(phi), B * math.sin(phi)
    return Vector((bx * k, YA + (by - YA) * k, zb + (H - zb) * s))

def panel_frac(phi):
    a = (phi - SEAMS[0]) % (math.pi / 3)
    return a / (math.pi / 3)

def puff_d(phi, t):
    f = panel_frac(phi)
    k = int(((phi - SEAMS[0]) % math.tau) // (math.pi / 3)) % 6
    amp = PUFF * (0.35 if k in (0, 5) else 1.0)    # structured front panels stay smoother
    h = math.sin(math.pi * min(t, 1.0) ** 0.9) ** 0.7
    g = math.sin(math.pi * f) ** 0.6
    kk, _ = prof(phi, t)
    dist = min(f, 1 - f) * (math.pi / 3) * 0.075 * kk
    groove = 0.0006 * math.exp(-(dist / 0.0013) ** 2) * min(t / 0.05, 1.0)
    return amp * g * h - groove

def normal0(phi, t, fn=crown0):
    h = 1e-4
    t0, t1 = max(t - h, 0.0), min(t + h, 0.999)
    dt = fn(phi, t1) - fn(phi, t0)
    dp = fn(phi + h, t) - fn(phi - h, t)
    n = dp.cross(dt).normalized()
    p = fn(phi, t)
    if n.dot(p - Vector((0, YA, 0.03))) < 0:
        n = -n
    return n

def crown(phi, t):
    return crown0(phi, t) + normal0(phi, t) * puff_d(phi, t)

def ncrown(phi, t):
    return normal0(phi, t, crown)

bm = bmesh.new()

# ---------------- crown: outer shell, base edge, lining ----------------
NPAN = 12
PHIS = []
for k in range(6):
    for i in range(NPAN):
        f = (1 - math.cos(math.pi * i / NPAN)) / 2
        PHIS.append(SEAMS[0] + k * math.pi / 3 + f * math.pi / 3)
NT = 22
TS = [j / NT for j in range(NT)]
outer = [verts(bm, [crown(phi, t) for phi in PHIS]) for t in TS]
of = grid(bm, outer, mat=M_NAVY)
fan(bm, outer[-1], Vector((0, YA, H)), mat=M_NAVY)
# crisp creases along the seams
seam_cols = [k * NPAN for k in range(6)]
for j in range(NT - 1):
    for c in seam_cols:
        e = bm.edges.get((outer[j][c], outer[j + 1][c]))
        if e:
            e.smooth = False
TI = [0.0, 0.06, 0.16, 0.28, 0.42, 0.56, 0.7, 0.84]
inner = [verts(bm, [crown0(phi, t) - normal0(phi, t) * WALL for phi in PHIS]) for t in TI]
grid(bm, inner, mat=M_LINING)
fan(bm, inner[-1], Vector((0, YA, H - WALL)), mat=M_LINING)
rim = grid(bm, [outer[0], inner[0]], mat=M_NAVY)
for f in rim:
    f.smooth = False
crown_faces = list(bm.faces)
bmesh.ops.recalc_face_normals(bm, faces=crown_faces)

# ---------------- peak ----------------
NU, NV = 48, 10

loops = []
for i in range(NU + 1):
    a = (i / NU * 2 - 1) * AM
    pi_, po = peak_inner(a), peak_outer(a)
    top, bot = [], []
    for j in range(NV + 1):
        v = j / NV
        q = pi_.lerp(po, v)
        zm = peak_mid(q.x, q.y)
        top.append(Vector((q.x, q.y, zm + T / 2)))
        bot.append(Vector((q.x, q.y, zm - T / 2)))
    n = outer_n(a)
    width = (po - pi_).length
    rr = T / 2 * min(1.0, width / 0.012)
    zm = peak_mid(po.x, po.y)
    edge = [po + n * (rr * math.sin(math.radians(ang))) + Vector((0, 0, zm + T / 2 * math.cos(math.radians(ang)))) for ang in (45, 90, 135)]
    loops.append(verts(bm, top + edge + list(reversed(bot))))
pk = grid(bm, loops, closed_u=True, mat=M_NAVY)
for r in (loops[0], loops[-1]):
    f = bm.faces.new(r)
    f.material_index = M_NAVY
    f.smooth = False
peak_faces = [f for f in bm.faces if f not in set(crown_faces)]
bmesh.ops.recalc_face_normals(bm, faces=peak_faces)
# crisp front edge where top/bottom meet the rounded edge? keep soft; mark the inner (hidden) edge sharp
# ---------------- stitch rows on the peak ----------------
SW = 0.0003   # half width of a stitch line

def ribbon(pts, sides, lift_n, matidx=M_STITCH):
    """pts: centre points; sides: unit lateral vectors; lift_n: list of normals for lifting."""
    L = [bm.verts.new(p + s * SW + n * 0.0) for p, s, n in zip(pts, sides, lift_n)]
    Rr = [bm.verts.new(p - s * SW + n * 0.0) for p, s, n in zip(pts, sides, lift_n)]
    fs = []
    for i in range(len(pts) - 1):
        f = bm.faces.new((L[i], Rr[i], Rr[i + 1], L[i + 1]))
        f.material_index = matidx
        f.smooth = True
        f.normal_update()
        if f.normal.dot(lift_n[i]) < 0:
            f.normal_flip()
        fs.append(f)
    return fs

def orient(faces, sample, ref):
    sample.normal_update()
    if sample.normal.dot(ref) < 0:
        for f in faces:
            f.normal_flip()

stitch_faces = []
for k in range(8):
    d = 0.0042 + k * 0.0056
    pts, sides, ns = [], [], []
    for i in range(61):
        a = (i / 60 * 2 - 1) * AM
        n = outer_n(a)
        q = peak_outer(a) - n * d
        if (q.x / A) ** 2 + (q.y / B) ** 2 < 1.03:
            if pts:
                pass
            continue
        z = peak_mid(q.x, q.y) + T / 2 + 0.00012
        pts.append(Vector((q.x, q.y, z)))
        sides.append(n)
        ns.append(Vector((0, 0, 1)))
    if len(pts) > 2:
        stitch_faces += ribbon(pts, sides, ns)

# ---------------- stitch rows beside each crown seam ----------------
for phis in SEAMS:
    for sd in (-1, 1):
        pts, sides, ns = [], [], []
        for j in range(21):
            t = 0.03 + j / 20 * 0.83
            kk, _ = prof(phis, t)
            dphi = 0.0019 / (0.078 * kk)
            phi = phis + sd * dphi
            p = crown(phi, t)
            n = ncrown(phi, t)
            tang = (crown(phi + 1e-3, t) - crown(phi - 1e-3, t)).normalized()
            pts.append(p + n * 0.00016)
            sides.append(tang)
            ns.append(n)
        stitch_faces += ribbon(pts, sides, ns)

# ---------------- embroidered eyelets ----------------
for k in range(6):
    phi = SEAMS[k] + math.pi / 6
    t = 0.665
    S, N = crown(phi, t), ncrown(phi, t)
    e1 = (crown(phi + 1e-3, t) - crown(phi - 1e-3, t)).normalized()
    e2 = N.cross(e1).normalized()
    seg = 14
    def ring(r, lift):
        return [bm.verts.new(S + (e1 * math.cos(a) + e2 * math.sin(a)) * r + N * lift) for a in [q / seg * math.tau for q in range(seg)]]
    r0 = ring(0.0026, -0.0003)
    r1 = ring(0.0025, 0.00045)
    r2 = ring(0.0012, 0.00045)
    r3 = ring(0.0011, 0.0001)
    fs = grid(bm, [r0, r1, r2, r3], mat=M_STITCH)
    orient(fs, fs[seg], N)          # a face of the flat top annulus
    hf, _ = fan(bm, r3, S + N * 0.0001, mat=M_LINING)
    orient(hf, hf[0], N)
    stitch_faces += fs + hf

# ---------------- fabric button ----------------
S, N = crown(math.pi / 2, 0.999), Vector((0, 0, 1))
S = Vector((0, YA, H))
bprof = [(0.0096, -0.0012), (0.0097, 0.0006), (0.0088, 0.0024), (0.0068, 0.0039), (0.0038, 0.0048), (0.0, 0.0051)]
bseg = 20
brings = [verts(bm, [S + Vector((r * math.cos(a), r * math.sin(a), z)) for a in [q / bseg * math.tau for q in range(bseg)]]) for r, z in bprof[:-1]]
bf = grid(bm, brings, mat=M_WHITE)
orient(bf, bf[-1], Vector((0, 0, 1)))
bf2, _ = fan(bm, brings[-1], S + Vector((0, 0, bprof[-1][1])), mat=M_WHITE)
orient(bf2, bf2[0], Vector((0, 0, 1)))
stitch_faces += bf + bf2

# ---------------- gold crest on the front panels ----------------
def front_table():
    tt = [i / 600 * 0.97 for i in range(601)]
    pts = [crown(-math.pi / 2, t) for t in tt]
    L = [0.0]
    for a, b in zip(pts, pts[1:]):
        L.append(L[-1] + (b - a).length)
    return tt, L

TT, LL = front_table()

def t_at(L):
    for i in range(len(LL) - 1):
        if LL[i + 1] >= L:
            f = (L - LL[i]) / (LL[i + 1] - LL[i])
            return TT[i] + f * (TT[i + 1] - TT[i])
    return TT[-1]

LC = 0.036                 # crest centre: arc length up the front from the base

def emap(s, h, off):
    t = t_at(LC + h)
    kk, _ = prof(-math.pi / 2, t)
    phi = -math.pi / 2 + s / (A * kk)
    return crown(phi, t) + ncrown(phi, t) * off

def stroke(path, hw, closed=True):
    """Offset a 2D polyline both ways into a quad strip."""
    n = len(path)
    pts, faces = [], []
    for i in range(n):
        p0 = Vector(path[i - 1] if (closed or i > 0) else path[i])
        p1 = Vector(path[i])
        p2 = Vector(path[(i + 1) % n] if (closed or i < n - 1) else path[i])
        d0 = (p1 - p0).normalized() if (p1 - p0).length > 1e-9 else (p2 - p1).normalized()
        d1 = (p2 - p1).normalized() if (p2 - p1).length > 1e-9 else d0
        tn = (d0 + d1).normalized()
        nrm = Vector((-tn.y, tn.x))
        m = hw / max(nrm.dot(Vector((-d1.y, d1.x))), 0.5)
        pts.append(tuple(p1 + nrm * m))
        pts.append(tuple(p1 - nrm * m))
    for i in range(n if closed else n - 1):
        a, b = 2 * i, 2 * ((i + 1) % n)
        faces.append([a, b, b + 1, a + 1])
    return pts, faces

def quad_bez(p0, c, p1, n):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]) for t in [i / n for i in range(n)]]

CW = 0.0235
CH = CW * 1.18
def shield_path():
    w, h = CW, CH
    top = h / 2           # centre the shield on (0, 0)
    pts = []
    pts += [(-w / 2 + w * i / 8, top) for i in range(8)]
    pts += [(w / 2, top - h * 0.5 * i / 5) for i in range(5)]
    pts += quad_bez((w / 2, top - h * 0.5), (w / 2, top - h * 0.86), (0, top - h), 9)
    pts += quad_bez((0, top - h), (-w / 2, top - h * 0.86), (-w / 2, top - h * 0.5), 9)
    pts += [(-w / 2, top - h * 0.5 + h * 0.5 * i / 5) for i in range(5)]
    return pts

crest_faces = []
sp, sf = stroke(shield_path(), CW * 0.036)
crest_faces += emboss(bm, sp, sf, emap, M_GOLD)
# gold band across the top
bx0, bx1 = -CW / 2 + CW * 0.15, CW / 2 - CW * 0.15
by1 = CH / 2 - CH * 0.14
by0 = by1 - CW * 0.06
bpts, bfaces = [], []
NBD = 6
for i in range(NBD + 1):
    x = bx0 + (bx1 - bx0) * i / NBD
    bpts += [(x, by0), (x, by1)]
for i in range(NBD):
    bfaces.append([2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1])
crest_faces += emboss(bm, bpts, bfaces, emap, M_GOLD)
# initials, white as on the club crest
tp2, tf2 = text_mesh("AL", CW * 0.5, bold=CW * 0.012)
tp2 = [(x, y - CH * 0.04) for x, y in tp2]
crest_faces += emboss(bm, tp2, tf2, emap, M_WHITE, top=0.00085)

ob = finish(bm, "Cap", mats)
lo, hi = bbox(ob)
print("bbox lo", tuple(round(c, 4) for c in lo), "hi", tuple(round(c, 4) for c in hi))
print("size (x, y, z): %.4f %.4f %.4f" % tuple(hi - lo))
print("triangles:", tris(ob))
print("front crown base z %.4f, peak front mid z %.4f" % (base_z(-math.pi / 2), peak_mid(0, -(B + P))))

tag = os.environ.get("TAG", "cap_r1")
vset = os.environ.get("VIEWS", "a")
V = {
    "a": [(os.path.join(OUTDIR, f"{tag}_room.png"), 4, 29, 1.45), (os.path.join(OUTDIR, f"{tag}_34.png"), 30, -40, 1.4)],
    "b": [(os.path.join(OUTDIR, f"{tag}_front.png"), 3, 0, 1.45), (os.path.join(OUTDIR, f"{tag}_side.png"), 8, 90, 1.4)],
    "c": [(os.path.join(OUTDIR, f"{tag}_low34.png"), 6, -35, 1.45), (os.path.join(OUTDIR, f"{tag}_top.png"), 75, 10, 1.3)],
    "d": [(os.path.join(OUTDIR, f"{tag}_room.png"), 4, 29, 1.45), (os.path.join(OUTDIR, f"{tag}_side.png"), 8, 90, 1.4)],
}[vset]
render_views(V)
if os.environ.get("EXPORT"):
    export_glb(os.path.join(OUTDIR, "cap.glb"))
