"""Three detailed football boots for the boot-room cubbies: speed, control and classic.

Original designs inspired by today's boot families (no brand marks of any kind).
Each boot is a right boot, built on one parametric last:

  Blender Z-up, metres. Toe points +Y (three.js -Z after the Y-up export), heel at -Y.
  Medial side (big toe) is -X, lateral +X. Upper spans y = -0.138 .. +0.139 (plate 1 mm more).
  Origin: centred on the boot's length and width; the stud tips sit at z = -0.0085 (just
  below the origin), the same as the old cleat.glb, so Boot.tsx's position-y 0.0085 puts
  them on the floor.

Every part is joined into one mesh per material: Upper (UV-mapped, "UVMap": u = heel->toe,
v = sole->top, a mirrored side projection), Collar, Tongue, Laces, Soleplate, Studs, Heel,
Grip and Accent. All materials are a neutral light grey; the site recolours them.

Run:  ./run_blender.sh agent-props/boots/boots.py            (all three + preview)
Env:  OUT_DIR (default the session scratchpad), ONLY=speed|control|classic, NOPREVIEW=1, DEBUG=1
"""
import sys, os, math, bisect
sys.path.append(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from common import *
import bpy, bmesh
from mathutils import Vector, Matrix

OUT_DIR = os.environ.get("OUT_DIR", "/private/tmp/claude-501/s/511598467265/scratchpad/boots")
os.makedirs(OUT_DIR, exist_ok=True)
FLOOR = -0.0085  # stud tips


# ------------------------------------------------------------------ small maths
def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x

def ramp(x, a, b):
    return clamp((x - a) / (b - a)) if b != a else float(x >= a)

def sstep(x, a, b):
    k = ramp(x, a, b)
    return k * k * (3 - 2 * k)

def bump(x, a, b):
    if x <= a or x >= b:
        return 0.0
    return math.sin(math.pi * (x - a) / (b - a)) ** 2

def spline(ks):
    """Monotone cubic through (t, v) keys."""
    ts = [k[0] for k in ks]; vs = [k[1] for k in ks]; n = len(ks)
    d = [(vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]) for i in range(n - 1)]
    m = [d[0]] + [0.0 if d[i - 1] * d[i] <= 0 else 2 / (1 / d[i - 1] + 1 / d[i]) for i in range(1, n - 1)] + [d[-1]]
    def f(t):
        if t <= ts[0]: return vs[0]
        if t >= ts[-1]: return vs[-1]
        i = bisect.bisect_right(ts, t) - 1
        h = ts[i + 1] - ts[i]; u = (t - ts[i]) / h
        return ((2 * u ** 3 - 3 * u ** 2 + 1) * vs[i] + (u ** 3 - 2 * u ** 2 + u) * h * m[i]
                + (-2 * u ** 3 + 3 * u ** 2) * vs[i + 1] + (u ** 3 - u ** 2) * h * m[i + 1])
    return f

def aq(q):
    """Lacing coordinate q (0 = top centre, + lateral, - medial, +-1 = bottom centre) -> ring a."""
    return 1 - q if q >= 0 else -1 - q


# ------------------------------------------------------------------ the last
class Boot:
    Y0, Y1 = -0.138, 0.139

    def __init__(s, P):
        s.P = P
        P["zflat"] = FLOOR + P["stud_len"]  # plate underside: the studs reach the floor plane
        s.cache = {}
        s.fH = spline(P["H"])
        ws = P.get("wscale", 1.0)
        s.fxm = spline([(t, v * ws) for t, v in XM])
        s.fxl = spline([(t, v * ws) for t, v in XL])
        s.fze = spline(P["zedge"])
        s.fqc = spline(P.get("qc", [(0, 0), (1, 0)]))
        s.fhc = spline(P["hc"])
        s.frim = spline(P["rim"])

    # sole heights
    def zpb(s, t):
        """plate underside at the edge (no arch): toe spring and a touch of heel lift"""
        P = s.P
        return P["zflat"] + P["spring"] * max(t - 0.7, 0) ** 2 / 0.3 ** 2 + 0.0025 * max(0.05 - t, 0) / 0.05

    def zpt(s, t):
        return s.zpb(t) + s.P["thick"]

    def arch(s, t):
        return s.P["arch"] * bump(t, 0.27, 0.6)

    @staticmethod
    def E(t, te):
        if t <= te: return 1.0
        k = min((t - te) / (1 - te), 1)
        return math.sqrt(max(1 - k * k, 0))

    @staticmethod
    def Eh(t, th=0.15):
        if t >= th: return 1.0
        k = (th - t) / th
        return math.sqrt(max(1 - k * k, 0))

    def params(s, t):
        xm, xl = s.fxm(t), s.fxl(t)
        xc = (xm + xl) / 2
        e = s.E(t, 0.74) ** 0.9 * s.Eh(t)
        Wm, Wl = (xc - xm) * e, (xl - xc) * e
        base = s.zpt(t) - 0.0012
        zn = base + s.P.get("nose", 0.010)
        zlo = base + (zn - base) * (1 - s.E(t, 0.9))
        top = base + s.fH(t)
        zhi = zn + (top - zn) * s.E(t, 0.84)
        nar = s.P.get("narrow", 0.3) + 0.1 * max(0, 0.35 - t) / 0.35
        return xc, Wm, Wl, zlo, zhi, nar

    def ring(s, t):
        key = round(t, 9)
        r = s.cache.get(key)
        if r: return r
        xc, Wm, Wl, zlo, zhi, nar = s.params(t)
        zm, hh = (zlo + zhi) / 2, (zhi - zlo) / 2
        n = 120
        def pt(phi):
            sn, c = math.sin(phi), -math.cos(phi)
            p = 0.42 if c < 0 else 0.9
            W = Wl if sn >= 0 else Wm
            x = W * math.copysign(abs(sn) ** p, sn)
            if c > 0:
                x *= 1 - nar * c ** 1.5
            z = zm + hh * math.copysign(abs(c) ** (0.42 if c < 0 else 0.85), c)
            return (xc + x, z)
        lat = [pt(math.pi * i / n) for i in range(n + 1)]
        med = [pt(-math.pi * i / n) for i in range(n + 1)]
        def cum(pts):
            L = [0.0]
            for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
                L.append(L[-1] + math.hypot(x1 - x0, z1 - z0))
            return L
        r = (lat, cum(lat), med, cum(med))
        s.cache[key] = r
        return r

    def halfper(s, t):
        r = s.ring(t)
        return max((r[1][-1] + r[3][-1]) / 2, 1e-6)

    def xz(s, t, a):
        if a > 1: a -= 2
        if a < -1: a += 2
        lat, Ll, med, Lm = s.ring(t)
        pts, L = (lat, Ll) if a >= 0 else (med, Lm)
        tot = L[-1]
        if tot < 1e-9: return pts[0]
        d = abs(a) * tot
        i = min(max(bisect.bisect_right(L, d) - 1, 0), len(L) - 2)
        k = (d - L[i]) / max(L[i + 1] - L[i], 1e-12)
        return (pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k)

    def y_of(s, t, z):
        return s.Y0 + t * (s.Y1 - s.Y0) + (1 - t) ** 5 * 0.006 * ((z - 0.03) / 0.05) ** 2

    def surf(s, t, a):
        t = clamp(t)
        x, z = s.xz(t, a)
        return Vector((x, s.y_of(t, z), z))

    def snormal(s, t, a):
        e, ea = 0.002, 0.004
        t1 = clamp(t, e, 1 - e)
        dt = s.surf(t1 + e, a) - s.surf(t1 - e, a)
        da = s.surf(t1, a + ea) - s.surf(t1, a - ea)
        n = da.cross(dt)
        if n.length < 1e-12: return Vector((0, 0, 1))
        n.normalize()
        p = s.surf(t1, a)
        xc, _, _, zlo, zhi, _ = s.params(t1)
        if n.dot(p - Vector((xc, p.y, (zlo + zhi) / 2))) < 0:
            n = -n
        return n

    def a_for_z(s, t, z, side):
        lat, Ll, med, Lm = s.ring(t)
        pts, L = (lat, Ll) if side > 0 else (med, Lm)
        if z >= pts[-1][1] or L[-1] < 1e-9: return side * 1.0
        if z <= pts[0][1]: return 0.0
        for i in range(len(pts) - 1):
            if pts[i + 1][1] >= z:
                k = (z - pts[i][1]) / max(pts[i + 1][1] - pts[i][1], 1e-12)
                return side * (L[i] + (L[i + 1] - L[i]) * k) / L[-1]
        return side * 1.0

    # the opening: ankle collar plus (optionally) the lace slot
    def slot_g(s, t):
        sl = s.P.get("slot")
        if not sl: return 0.0
        t0, t1, gm = sl
        if not (t0 <= t <= t1): return 0.0
        r = 0.035
        k = 1.0
        if t > t1 - r:
            k = math.sqrt(max(1 - ((t - (t1 - r)) / r) ** 2, 0))
        return gm * k / s.halfper(t)

    def collar_a(s, t):
        if t >= s.P["tcf"]: return None
        ze = s.zpt(t) + s.fze(t)
        return s.a_for_z(t, ze, -1), s.a_for_z(t, ze, 1)

    def edges(s, t):
        qc, g = s.fqc(t), s.slot_g(t)
        aL, aM = 1 - (qc + g), -1 - qc + g
        c = s.collar_a(t)
        if c:
            aM, aL = max(aM, c[0]), min(aL, c[1])
        closed = (aL - aM) > 2 - 2e-3
        if closed:
            aL, aM = 1 - qc, -1 - qc
        return aM, aL, closed

    def collar_end(s):
        """first t where the ankle collar stops shaping the opening (the eyestay top corners)"""
        t = 0.0
        while t < 1:
            c = s.collar_a(t)
            qc, g = s.fqc(t), s.slot_g(t)
            if c is None or c[1] >= 1 - (qc + g) - 1e-4:
                return t
            t += 0.0025
        return t

    def warp(s, sv, f):
        w = s.P.get("warp")
        if not w: return sv
        A, lo, hi = w
        return sv - A * bump(sv, lo, hi) * (1 - abs(f))

    def fmap(s, f, aM, aL):
        f0 = s.P.get("f0", 0.48)
        if abs(f) <= f0: return f
        if f > 0: return f0 + (f - f0) / (1 - f0) * (aL - f0)
        return -f0 + (-f - f0) / (1 - f0) * (aM + f0)


# widest plan-view outline of the last (half widths before the heel/toe rounding)
XM = [(0, -0.031), (0.15, -0.032), (0.3, -0.0295), (0.42, -0.029), (0.55, -0.036), (0.68, -0.0455),
      (0.78, -0.0465), (0.88, -0.044), (1.0, -0.037)]
XL = [(0, 0.031), (0.15, 0.033), (0.3, 0.035), (0.42, 0.0365), (0.55, 0.041), (0.66, 0.0455),
      (0.76, 0.044), (0.88, 0.038), (1.0, 0.027)]


# ------------------------------------------------------------------ mesh helpers
def new_face(bm, vs):
    try:
        return bm.faces.new(vs)
    except ValueError:
        return None

def loft(bm, secs, closed, cap0=False, cap1=False):
    vs = [[bm.verts.new(p) for p in sec] for sec in secs]
    n = len(secs[0])
    for i in range(len(vs) - 1):
        for j in range(n if closed else n - 1):
            j2 = (j + 1) % n
            new_face(bm, (vs[i][j], vs[i][j2], vs[i + 1][j2], vs[i + 1][j]))
    for cap, row in ((cap0, vs[0]), (cap1, vs[-1])):
        if cap:
            c = bm.verts.new(sum((v.co for v in row), Vector()) / n)
            for j in range(n if closed else n - 1):
                new_face(bm, (row[j], row[(j + 1) % n], c))
    return vs

def sweep(path, prof, ups, scales=None, closed=True, caps=True):
    """Sweep a 2D profile [(across, up)] along a path; 'ups' gives the up hint per point."""
    secs = []
    n = len(path)
    for i, p in enumerate(path):
        T = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
        N = ups[i] - T * ups[i].dot(T)
        N.normalize()
        Bv = T.cross(N)
        sc = scales[i] if scales else 1.0
        if isinstance(sc, tuple):
            sx, sy = sc
        else:
            sx = sy = sc
        secs.append([p + Bv * (x * sx) + N * (y * sy) for x, y in prof])
    bm = bmesh.new()
    loft(bm, secs, closed, caps, caps)
    return bm

def resample(pts, n, closed=True):
    P = list(pts) + ([pts[0]] if closed else [])
    L = [0.0]
    for a, b in zip(P, P[1:]):
        L.append(L[-1] + (b - a).length)
    tot = L[-1]
    out = []
    cnt = n if closed else n - 1
    for k in range(n):
        d = tot * k / cnt
        i = min(max(bisect.bisect_right(L, d) - 1, 0), len(P) - 2)
        u = (d - L[i]) / max(L[i + 1] - L[i], 1e-12)
        out.append(P[i].lerp(P[i + 1], u))
    return out

def edge_strip(bm, th, roll=0.18):
    """Give an open sheet's boundary a rolled, thick edge (folded inward along -normal)."""
    bm.normal_update()
    bedges = [e for e in bm.edges if e.is_boundary]
    E = {}
    for e in bedges:
        f = e.link_faces[0]
        a, b = e.verts
        out = (b.co - a.co).normalized().cross(f.normal).normalized()
        if out.dot((a.co + b.co) / 2 - f.calc_center_median()) < 0:
            out = -out
        for v in (a, b):
            E[v] = E.get(v, Vector()) + out
    n1, n2 = {}, {}
    for v, o in E.items():
        o.normalize()
        n = v.normal
        n1[v] = bm.verts.new(v.co - n * th * 0.45 + o * th * roll)
        n2[v] = bm.verts.new(v.co - n * th)
    for e in bedges:
        a, b = e.verts
        new_face(bm, (a, b, n1[b], n1[a]))
        new_face(bm, (n1[a], n1[b], n2[b], n2[a]))

def orient_out(bm, probe_fn):
    """Make face normals point outward: probe_fn(face) -> expected rough outward vector or None."""
    bm.normal_update()
    score = 0.0
    for f in bm.faces:
        o = probe_fn(f)
        if o is not None:
            score += f.normal.dot(o) * f.calc_area()
    if score < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.normal_update()

def thick_poly(pts, hw, ncap=3):
    """Outline of a thick polyline with round end caps (2D)."""
    if len(pts) == 1:
        n = 12
        c = pts[0]
        return [(c[0] + hw * math.cos(math.tau * i / n), c[1] + hw * math.sin(math.tau * i / n)) for i in range(n)]
    k = len(pts)
    def nrm(d):
        l = math.hypot(*d)
        return (-d[1] / l, d[0] / l)
    dirs = [(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(k - 1)]
    left, right = [], []
    for i in range(k):
        if i == 0:
            n = nrm(dirs[0]); m = 1.0
        elif i == k - 1:
            n = nrm(dirs[-1]); m = 1.0
        else:
            n1, n2 = nrm(dirs[i - 1]), nrm(dirs[i])
            n = (n1[0] + n2[0], n1[1] + n2[1]); l = math.hypot(*n); n = (n[0] / l, n[1] / l)
            m = 1 / max(n[0] * n1[0] + n[1] * n1[1], 0.35)
        left.append((pts[i][0] + n[0] * hw * m, pts[i][1] + n[1] * hw * m))
        right.append((pts[i][0] - n[0] * hw * m, pts[i][1] - n[1] * hw * m))
    def cap(c, n, d):
        l = math.hypot(*d); d = (d[0] / l, d[1] / l)
        out = []
        for i in range(1, ncap + 1):
            th = math.pi * i / (ncap + 1)
            out.append((c[0] + hw * (n[0] * math.cos(th) + d[0] * math.sin(th)),
                        c[1] + hw * (n[1] * math.cos(th) + d[1] * math.sin(th))))
        return out
    ne, ns = nrm(dirs[-1]), nrm(dirs[0])
    out = left + cap(pts[-1], ne, dirs[-1]) + right[::-1] + cap(pts[0], (-ns[0], -ns[1]), (-dirs[0][0], -dirs[0][1]))
    return out


# ------------------------------------------------------------------ parts
def build_upper(B, mat):
    P = B.P
    G = P.get("grooves", [])
    ds, df = 0.0034, 0.0085
    base_s = []
    N = P.get("ns", 40)
    for k in range(N + 1):
        u = k / N
        base_s.append(0.45 * u + 0.55 * (0.5 - 0.5 * math.cos(math.pi * u)))
    base_s += P.get("extra_s", []) + [0.004, 0.992, 0.997]
    if P.get("slot"):  # a well-rounded throat at the front of the lace slot
        base_s += [P["slot"][1] - d for d in (0.028, 0.018, 0.011, 0.006, 0.0025)]
    base_f = [-1 + 2 * k / P.get("nf", 44) for k in range(P.get("nf", 44) + 1)]
    rg, cg = [], []
    for gi, g in enumerate(G):
        if g["kind"] == "ring":
            rg.append((g["s"], gi))
        else:
            for sgn in ((1, -1) if g.get("both", True) else (1,)):
                cg.append((sgn * g["f"], gi))
    def axis(base, grooves, delta):
        items = [(p, None, 0.0) for p in base]
        gi = []
        for pos, g in grooves:
            gi += [(pos - delta, g, 0.15), (pos, g, 1.0), (pos + delta, g, 0.15)]
        items = [it for it in items if all(abs(it[0] - q[0]) > delta * 1.2 for q in gi)] + gi
        items.sort(key=lambda it: it[0])
        out = []
        for it in items:
            if out and abs(it[0] - out[-1][0]) < 1e-6: continue
            out.append(it)
        return out
    S = axis(sorted(set(round(x, 6) for x in base_s)), rg, ds)
    F = axis(base_f, cg, df)
    F = [it for it in F if -1 <= it[0] <= 1]

    def fade_ring(g, f):
        lo, hi = g.get("fr", (0, 1))
        af = abs(f)
        k = ramp(af, lo, lo + 0.05)
        if hi < 1: k *= ramp(hi - af, 0, 0.05)
        return k
    def fade_col(g, t):
        t0, t1 = g["tr"]
        return ramp(t, t0, t0 + 0.03) * ramp(t1 - t, 0, 0.03)

    bm = bmesh.new()
    dl = bm.verts.layers.float.new("d")
    grid = []
    minA = 9
    for si in S:
        row = []
        for fj in F:
            t = B.warp(si[0], fj[0])
            aM, aL, closed = B.edges(t)
            if not closed: minA = min(minA, aL, -aM)
            v = bm.verts.new(B.surf(t, B.fmap(fj[0], aM, aL)))
            d = 0.0
            if si[1] is not None:
                g = G[si[1]]; d = max(d, g["depth"] * si[2] * fade_ring(g, fj[0]))
            if fj[1] is not None:
                g = G[fj[1]]; d = max(d, g["depth"] * fj[2] * fade_col(g, t))
            v[dl] = d
            row.append(v)
        grid.append(row)
    print("upper grid", len(S), "x", len(F), "min open edge a", round(minA, 3))
    for i in range(len(S) - 1):
        for j in range(len(F) - 1):
            new_face(bm, (grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-7, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    def probe(f):
        c = f.calc_center_median()
        if not (-0.08 < c.y < 0.08): return None
        return Vector((c.x - 0.0, 0, c.z - 0.045))
    orient_out(bm, probe)
    dl = bm.verts.layers.float["d"]
    print("grooved verts", sum(1 for v in bm.verts if v[dl] > 0), "max", max(v[dl] for v in bm.verts))
    for v in bm.verts:
        if v[dl] > 0:
            v.co -= v.normal * v[dl]
    edge_strip(bm, P.get("edge_th", 0.0016))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    orient_out(bm, probe)
    # UV: mirrored side-on projection
    ys = [v.co.y for v in bm.verts]; zs = [v.co.z for v in bm.verts]
    y0, y1, z0, z1 = min(ys), max(ys), min(zs), max(zs)
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for l in f.loops:
            l[uv].uv = ((l.vert.co.y - y0) / (y1 - y0), (l.vert.co.z - z0) / (z1 - z0))
    print(f"UV: u=(y-{y0:.4f})/{y1 - y0:.4f}  v=(z-{z0:.4f})/{z1 - z0:.4f}")
    B.uvinfo = (y0, y1, z0, z1)
    return obj_from_bmesh(bm, "Upper", mat)


def plate_outline(B):
    T = [0.0] + [0.5 - 0.5 * math.cos(math.pi * k / 34) for k in range(1, 34)] + [1.0]
    def base(t, side):
        xc, Wm, Wl, zlo, zhi, _ = B.params(t)
        x = xc + Wl if side > 0 else xc - Wm
        return Vector((x, B.y_of(t, B.zpt(t) + 0.004), 0))
    per = [(t, 1) for t in T[1:-1]] + [(1.0, 0)] + [(t, -1) for t in reversed(T[1:-1])] + [(0.0, 0)]
    pts = [base(t, sd) for t, sd in per]
    n = len(pts)
    outs = []
    for i in range(n):
        d = pts[(i + 1) % n] - pts[i - 1]
        o = Vector((d.y, -d.x, 0)).normalized()
        outs.append(o)
    return T, per, pts, outs

def build_plate(B, mat):
    P = B.P
    T, per, pts, outs = plate_outline(B)
    clr = 0.0009
    groove = P.get("sole_groove")
    bm = bmesh.new()
    rows = []
    for (t, sd), p, o in zip(per, pts, outs):
        zb, zt, rim = B.zpb(t), B.zpt(t), B.frim(t)
        prof = [(-0.0035, zb), (-0.0010, zb), (-0.0001, zb + 0.0005), (0, zb + 0.0012)]
        if groove:
            zg = zb + groove
            prof += [(0, zg - 0.0005), (-0.0005, zg), (0, zg + 0.0005)]
        prof += [(0, zt + rim - 0.0010), (-0.00025, zt + rim - 0.0002), (-0.0009, zt + rim), (-0.0024, zt + rim - 0.0006)]
        b = p + o * clr
        rows.append([bm.verts.new((b.x + o.x * d, b.y + o.y * d, z)) for d, z in prof])
    n = len(rows)
    for i in range(n):
        r0, r1 = rows[i], rows[(i + 1) % n]
        for j in range(len(r0) - 1):
            new_face(bm, (r0[j], r1[j], r1[j + 1], r0[j + 1]))
    # underside grid between the medial and lateral inner edges
    K = 7
    m = len(T) - 2
    lat = rows[:m]; toe = rows[m]; med = rows[m + 1:2 * m + 1][::-1]; heel = rows[-1]
    grid = []
    for k in range(m):
        t = T[k + 1]
        a, b = med[k][0].co, lat[k][0].co
        row = [med[k][0]]
        for c in range(1, K + 1):
            e = -1 + 2 * c / (K + 1)
            p = a.lerp(b, c / (K + 1))
            row.append(bm.verts.new((p.x, p.y, B.zpb(t) + B.arch(t) * (1 - e ** 4))))
        row.append(lat[k][0])
        grid.append(row)
    for k in range(m - 1):
        for c in range(K + 1):
            new_face(bm, (grid[k][c], grid[k][c + 1], grid[k + 1][c + 1], grid[k + 1][c]))
    for c in range(K + 1):
        new_face(bm, (heel[0], grid[0][c + 1], grid[0][c]))
        new_face(bm, (toe[0], grid[-1][c], grid[-1][c + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    orient_out(bm, lambda f: Vector((0, 0, -1)) if f.calc_center_median().z < P["zflat"] + 0.0015 and abs(f.normal.z) > 0.8 else None)
    return obj_from_bmesh(bm, "Soleplate", mat)


def plate_point(B, t, e):
    """Point on the plate underside: t along, e = -1 medial inner edge .. +1 lateral inner edge"""
    def base(side):
        xc, Wm, Wl, *_ = B.params(t)
        x = xc + (Wl - 0.0026) * side if side > 0 else xc - (Wm - 0.0026)
        return Vector((x, B.y_of(t, B.zpt(t) + 0.004), 0))
    p = base(-1).lerp(base(1), (e + 1) / 2)
    p.z = B.zpb(t) + B.arch(t) * (1 - e ** 4)
    return p

def build_studs(B, mat):
    P = B.P
    bm_all = []
    for st in P["studs"]:
        t, e, kind, ang = st[:4]
        L = P["stud_len"]
        c = plate_point(B, t, e)
        zb = c.z
        R = Matrix.Rotation(math.radians(ang), 2)
        if kind == "cone":
            r = P.get("cone_r", 0.0062)
            rings = [((0, 0), 1.32 * r, 1.0, 0.0008), ((0, 0), 1.14 * r, 1.0, 0.0),
                     ((0, 0), 1.0 * r, 1.0, -0.0014), ((0, 0), 0.74 * r, 1.0, -(L - 0.0011)), ((0, 0), 0.56 * r, 1.0, -L)]
            poly = [(0.0, 0.0)]
        else:
            if kind == "blade":
                l = st[4] if len(st) > 4 else 0.011
                poly = [(-l / 2, 0.0), (l / 2, 0.0)]
                hw = 0.0025
            else:  # chevron, apex pointing +y local
                w = st[4] if len(st) > 4 else 0.0056
                poly = [(-w, -0.0038), (0.0, 0.0), (w, -0.0038)]
                hw = 0.0024
            rings = [(None, 1.38 * hw, 1.0, 0.0008), (None, 1.16 * hw, 1.0, 0.0), (None, hw, 1.0, -0.0013),
                     (None, 0.62 * hw, 0.92, -(L - 0.0008)), (None, 0.46 * hw, 0.88, -L)]
        cen = (sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly))
        secs = []
        for _, hw_i, ls, dz in rings:
            pl = [(cen[0] + (p[0] - cen[0]) * ls, cen[1] + (p[1] - cen[1]) * ls) for p in poly]
            outl = thick_poly(pl, hw_i)
            sec = []
            for (x, y) in outl:
                v = R @ Vector((x - cen[0], y - cen[1]))
                sec.append(Vector((c.x + v.x, c.y + v.y, zb + dz)))
            secs.append(sec)
        bm = bmesh.new()
        loft(bm, secs, True, False, True)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm_all.append(obj_from_bmesh(bm, "Studs", mat))
    return bm_all


def build_counter(B, mat):
    P = B.P
    t_end = P["hc_end"]
    off = P.get("hc_off", 0.0012)
    rows = [t_end * (k / 16) ** 1.15 for k in range(17)]
    cols = [-1 + 2 * k / 30 for k in range(31)]
    g = P.get("hc_groove")
    roles = {}
    if g:
        for sg in (1, -1):
            for f, w in ((g - 0.035, 0.15), (g, 1.0), (g + 0.035, 0.15)):
                roles[round(sg * f, 5)] = w
        cols = sorted([c for c in cols if all(abs(c - q) > 0.03 for q in roles)] + list(roles))
    bm = bmesh.new()
    grid = []
    for t in rows:
        row = []
        zt = B.zpt(t) + B.fhc(t)
        aT = {1: B.a_for_z(t, zt, 1), -1: B.a_for_z(t, zt, -1)}
        for j, g in enumerate(cols):
            sd = 1 if g >= 0 else -1
            a = sd * abs(aT[sd]) * abs(g) ** 0.7
            p = B.surf(t, a) + B.snormal(max(t, 0.004), a) * off
            if 0.3 < abs(g) < 0.8 and not roles.get(round(g, 5)):  # moulded ribs across the counter
                p += B.snormal(max(t, 0.004), a) * (0.00045 if j % 2 else 0.0)
            w = roles.get(round(g, 5), 0)
            if w:
                p -= B.snormal(max(t, 0.004), a) * 0.0005 * w
            row.append(bm.verts.new(p))
        grid.append(row)
    for i in range(len(rows) - 1):
        for j in range(len(cols) - 1):
            new_face(bm, (grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-7, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    probe = lambda f: Vector((f.calc_center_median().x, -1, 0)) if f.calc_center_median().y < B.Y0 + 0.03 else None
    orient_out(bm, probe)
    edge_strip(bm, off + 0.0006, roll=0.25)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    orient_out(bm, probe)
    return obj_from_bmesh(bm, "Heel", mat)


def opening_loop(B, front_bridge):
    """The ankle opening's edge as a closed loop starting at the back of the heel."""
    tce = B.collar_end()
    ts = [tce * (k / 40) ** 0.8 for k in range(41)]
    lat = [B.surf(t, B.edges(t)[1]) for t in ts]
    med = [B.surf(t, B.edges(t)[0]) for t in ts]
    loop = lat[:]
    if front_bridge:
        aM, aL, _ = B.edges(tce - 1e-4)
        qL, qM = 1 - aL, -1 - aM
        for k in range(1, 12):
            q = qL + (qM - qL) * k / 12
            loop.append(B.surf(tce, aq(q)) + B.snormal(tce, aq(q)) * 0.0004)
    loop += med[::-1][:-1]
    return loop, tce

def build_sock(B, mat, front_bridge):
    P = B.P
    sk = P["sock"]
    loop, tce = opening_loop(B, front_bridge)
    M = 64
    pts = resample(loop, M)
    C0 = sum(pts, Vector()) / M
    zt0 = B.zpt(0.15) + sk["ztop"]
    Ct = Vector((C0.x, C0.y + sk.get("dy", 0.0), zt0))
    up = Vector((0, 0, 1))
    secs = []
    rad = []
    tops = []
    for p in pts:
        r = Vector((p.x - C0.x, p.y - C0.y, 0)).normalized()
        th = math.atan2(r.y, r.x)
        top = Ct + Vector((sk["ax"] * math.cos(th), sk["ay"] * math.sin(th), sk.get("tilt", 0.004) * -math.sin(th)))
        rad.append(r); tops.append(top)
    K = sk.get("rows", 10)
    levels = []
    levels.append([p - r * 0.0034 - up * 0.008 for p, r in zip(pts, rad)])
    edge = [p - r * 0.0026 for p, r in zip(pts, rad)]
    levels.append(edge)
    for k in range(1, K + 1):
        u = k / K
        lv = []
        for e, tp in zip(edge, tops):
            dz = tp.z - e.z
            hz = Vector((tp.x - e.x, tp.y - e.y, 0))
            p0, p1, p2, p3 = e, e + up * (0.3 * dz) + hz * 0.55, tp - up * (0.35 * dz), tp
            b = (1 - u) ** 3 * p0 + 3 * (1 - u) ** 2 * u * p1 + 3 * (1 - u) * u * u * p2 + u ** 3 * p3
            lv.append(b)
        levels.append(lv)
    levels.append([tp + r * 0.0006 + up * 0.0012 for tp, r in zip(tops, rad)])
    levels.append([tp - r * 0.0010 + up * 0.0016 for tp, r in zip(tops, rad)])
    levels.append([tp - r * 0.0024 + up * 0.0002 for tp, r in zip(tops, rad)])
    levels.append([tp - r * 0.0028 - up * 0.020 for tp, r in zip(tops, rad)])
    rib = sk.get("rib", 0.00035)
    for li, lv in enumerate(levels):
        if 2 <= li <= K + 3:
            k = 1.0 if li > 2 else 0.4
            cuff = li >= K - 1  # a ribbed cuff band at the top, a touch fuller
            if cuff:
                k = 1.4 if li <= K + 1 else 0.9
            for i in range(M):
                lv[i] = lv[i] + rad[i] * (rib * k * (1 if i % 2 else -1) + (0.0007 if cuff else 0.0))
    bm = bmesh.new()
    loft(bm, levels, True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    orient_out(bm, lambda f: Vector((f.calc_center_median().x - C0.x, f.calc_center_median().y - C0.y, 0))
               if f.calc_center_median().z < zt0 - 0.01 and f.calc_center_median().z > pts[0].z + 0.002 else None)
    B.sock_top_back = tops[0]
    return obj_from_bmesh(bm, "Collar", mat)


def build_padded_rim(B, mat):
    loop, tce = opening_loop(B, False)
    # open path: lateral corner -> back -> medial corner
    lat = loop[:41]
    med = loop[41:] + [loop[0]]
    seq = lat[::-1] + med[::-1][1:]
    path = resample(seq, 46, closed=False)
    C0 = sum(path, Vector()) / len(path)
    up = Vector((0, 0, 1))
    pts, ups, sc = [], [], []
    m = len(path)
    for i, p in enumerate(path):
        r = Vector((p.x - C0.x, p.y - C0.y, 0)).normalized()
        pts.append(p + up * 0.0010 - r * 0.0028)
        ups.append(up + r * 0.35)
        e = min(i, m - 1 - i)
        sc.append(0.35 + 0.65 * sstep(e, 0, 5))
    prof = [(0.0045 * math.cos(math.tau * k / 10), 0.0036 * math.sin(math.tau * k / 10)) for k in range(10)]
    bm = sweep(pts, prof, ups, sc)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    B.rim_back = pts[m // 2] + up * 0.0036
    return obj_from_bmesh(bm, "Collar", mat)


def build_lining(B, mat):
    """Inside of the heel / ankle opening (classic only): a lining one wall in."""
    tce = B.collar_end()
    rows = [tce * 1.15 * k / 14 for k in range(15)]
    bm = bmesh.new()
    grid = []
    for t in rows:
        aM, aL, _ = B.edges(t)
        row = []
        for k in range(25):
            f = -1 + 2 * k / 24
            a = B.fmap(f, aM, aL)
            row.append(bm.verts.new(B.surf(t, a) - B.snormal(max(t, 0.004), a) * 0.0024))
        grid.append(row)
    for i in range(len(rows) - 1):
        for j in range(24):
            new_face(bm, (grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-7, edges=bm.edges)
    return obj_from_bmesh(bm, "Collar", mat)


def lace_rows(B, n, t0, t1, ins=0.0046):
    rows = []
    for k in range(n):
        t = t0 + (t1 - t0) * k / (n - 1)
        hp = B.halfper(t)
        qc, g = B.fqc(t), B.slot_g(t)
        rows.append((t, qc - g - ins / hp, qc + g + ins / hp))
    return rows

def build_eyelets(B, mat, rows):
    objs = []
    for t, qM, qL in rows:
        for q in (qM, qL):
            a = aq(q)
            p = B.surf(t, a)
            n = B.snormal(t, a)
            X = (B.surf(t + 0.004, a) - B.surf(t - 0.004, a)).normalized()
            X = (X - n * X.dot(n)).normalized()
            Y = n.cross(X)
            R, r = 0.0026, 0.0007
            secs = []
            for i in range(8):
                u = math.tau * i / 8
                d = X * math.cos(u) + Y * math.sin(u)
                secs.append([p + d * (R + r * math.cos(math.tau * j / 4)) + n * (0.0002 + r * math.sin(math.tau * j / 4)) for j in range(4)])
            secs.append(secs[0])
            bm = bmesh.new()
            vs = loft(bm, secs, True)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            objs.append(obj_from_bmesh(bm, "Eyelet", mat))
    return objs

def lace_path(B, t0, q0, t1, q1, h, lift, ns=7):
    path, ups = [], []
    for k in range(ns + 1):
        w = k / ns
        t = t0 + (t1 - t0) * w
        q = q0 + (q1 - q0) * w
        a = aq(q)
        n = B.snormal(t, a)
        hh = h * (0.35 + 0.65 * math.sin(math.pi * w) ** 0.5) + lift * math.sin(math.pi * w)
        path.append(B.surf(t, a) + n * hh)
        ups.append(n)
    return path, ups

def build_laces(B, mat, rows, prof, h):
    objs = []
    segs = [(rows[-1][0], rows[-1][1], rows[-1][0], rows[-1][2], 0.0)]
    for k in range(len(rows) - 1):
        tA, mA, lA = rows[k]
        tB, mB, lB = rows[k + 1]
        segs.append((tA, lA, tB, mB, 0.0015))
        segs.append((tA, mA, tB, lB, 0.0))
    for t0, q0, t1, q1, lift in segs:
        path, ups = lace_path(B, t0, q0, t1, q1, h, lift)
        bm = sweep(path, prof, ups)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        objs.append(obj_from_bmesh(bm, "Laces", mat))
    return objs

def build_flat_bars(B, mat, ts, qspan):
    objs = []
    prof = [(-0.0023, 0.0), (-0.0019, 0.00045), (0.0019, 0.00045), (0.0023, 0.0), (0.0019, -0.00035), (-0.0019, -0.00035)]
    for t in ts:
        path, ups = [], []
        for k in range(11):
            q = -qspan + 2 * qspan * k / 10
            a = aq(q)
            n = B.snormal(t, a)
            e = abs(q) / qspan
            path.append(B.surf(t, a) + n * (0.0007 - 0.0006 * sstep(e, 0.8, 1.0)))
            ups.append(n)
        bm = sweep(path, prof, ups)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        objs.append(obj_from_bmesh(bm, "Laces", mat))
    return objs

def build_fin(B, t0, q0, t1, q1, mat, w=0.0010, h=0.0014, ns=4):
    path, ups, sc = [], [], []
    for k in range(ns + 1):
        u = k / ns
        t = t0 + (t1 - t0) * u
        q = q0 + (q1 - q0) * u
        a = aq(q)
        n = B.snormal(t, a)
        path.append(B.surf(t, a) - n * 0.0001)
        ups.append(n)
        e = min(k, ns - k)
        hs = 0.3 if e == 0 else 1.0
        sc.append((0.5 + 0.5 * hs, hs))
    prof = [(w, -0.0003), (w * 0.75, h * 0.8), (0, h), (-w * 0.75, h * 0.8), (-w, -0.0003)]
    bm = sweep(path, prof, ups, sc, closed=True, caps=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bmesh(bm, "Grip", mat)

def build_grip(B, mat):
    objs = []
    # instep: rows of short fins angled across the vamp in front of the laces
    t = 0.64
    while t < 0.875:
        span = 0.21 - 0.5 * max(0, t - 0.8)
        qc = 0.03
        objs.append(build_fin(B, t, qc - span, t + 0.014, qc - 0.012, mat))
        objs.append(build_fin(B, t + 0.014, qc + 0.012, t, qc + span, mat))
        t += 0.0155
    # medial strike zone: slanted fins running down the inside of the forefoot
    t = 0.43
    while t < 0.79:
        ln = 0.26 + 0.06 * math.sin((t - 0.43) / 0.36 * math.pi)
        objs.append(build_fin(B, t, -0.31, t + 0.05, -0.31 - ln, mat))
        t += 0.0155
    return objs


def tongue_section(B, t, qc, hw_q, off, nq=9):
    pts = []
    for k in range(nq):
        q = qc - hw_q + 2 * hw_q * k / (nq - 1)
        a = aq(q)
        pts.append(B.surf(t, a) + B.snormal(t, a) * off)
    return pts

def build_tongue(B, mat, fold):
    P = B.P
    t0s, t_th, gm = P["slot"]
    tce = B.collar_end()
    secs = []
    ts = [t_th + 0.012 + (tce - 0.006 - (t_th + 0.012)) * k / 9 for k in range(10)]
    for t in ts:
        hw = (gm + 0.011) / B.halfper(t)
        secs.append(tongue_section(B, t, B.fqc(t), hw, -0.0013))
    if fold:
        last = secs[-1]
        C0 = sum(last, Vector()) / len(last)
        X0 = (last[-1] - last[0]).normalized()
        D = Vector((0, -0.55, 1)).normalized()
        Nr = D.cross(X0).normalized()
        if Nr.y < 0: Nr = -Nr
        local = [((p - C0).dot(X0), (p - C0).dot(Nr)) for p in last]
        Lr, r = fold["rise"], 0.0030
        def sec_at(c, X, N, scale=1.0, flip=False):
            return [c + X * (x * scale) + N * (y * (-1 if flip else 1)) for x, y in local]
        for k in range(1, 5):
            secs.append(sec_at(C0 + D * (Lr * k / 4), X0, Nr))
        top = C0 + D * Lr
        axis_c = top + Nr * r
        for k in range(1, 6):
            ang = math.pi * k / 6
            R = Matrix.Rotation(-ang, 3, X0)
            # rotate each point of the top section about the fold axis
            base = sec_at(top, X0, Nr, 1.0 + 0.05 * k / 6)
            s2 = [axis_c + R @ (p - axis_c) for p in base]
            # check direction: the first rotated step should move toward +Nr
            secs.append(s2)
        if (secs[-3][4] - axis_c).dot(D) < 0:  # rotated the wrong way: redo with the other sign
            secs = secs[:-5]
            for k in range(1, 6):
                ang = math.pi * k / 6
                R = Matrix.Rotation(ang, 3, X0)
                base = sec_at(top, X0, Nr, 1.0 + 0.05 * k / 6)
                secs.append([axis_c + R @ (p - axis_c) for p in base])
        ftop = top + Nr * 2 * r
        for k in range(1, 4):
            secs.append(sec_at(ftop - D * (Lr * k / 4), X0, Nr, 1.05 + 0.08 * k / 4, flip=True))
        for k in range(0, 7):
            t = tce + fold["len"] * k / 6
            hw = (gm + 0.011) * (1.12 + 0.25 * min(k / 2, 1)) / B.halfper(t)
            s = tongue_section(B, t, B.fqc(t), hw, 0.0058 + 0.001 * (1 - k / 6))
            if k == 6:
                c = sum(s, Vector()) / len(s)
                s = [c + (p - c) * 0.9 for p in s]
            secs.append(s)
    bm = bmesh.new()
    loft(bm, secs, False)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bmesh(bm, "Tongue", mat)
    sol = ob.modifiers.new("T", "SOLIDIFY")
    sol.thickness = fold["th"] if fold else 0.0016
    sol.offset = 0
    apply_modifiers(ob)
    return ob


def build_tab(B, mat, anchor, width=0.009, height=0.014):
    """A pull loop at the back of the collar: anchor = top back point of the collar."""
    p0 = anchor
    path = [p0 + Vector((0, 0.0016, -0.010)), p0 + Vector((0, 0.0004, 0.0)), p0 + Vector((0, -0.0012, height * 0.75)),
            p0 + Vector((0, -0.0040, height)), p0 + Vector((0, -0.0072, height * 0.75)), p0 + Vector((0, -0.0068, 0.0)),
            p0 + Vector((0, -0.0050, -0.008))]
    path = resample(path, 18, closed=False)
    ups = []
    for i in range(len(path)):
        T = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        ups.append(T.cross(Vector((1, 0, 0))))
    prof = [(-width / 2, -0.0005), (-width / 2 + 0.0007, 0.0006), (width / 2 - 0.0007, 0.0006), (width / 2, -0.0005),
            (width / 2 - 0.0007, -0.0007), (-width / 2 + 0.0007, -0.0007)]
    bm = sweep(path, prof, ups)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bmesh(bm, "Accent", mat)



# ------------------------------------------------------------------ detail parts (v2)
def build_bow(B, mat, row, prof, hb):
    """A tied bow at the top eyelets: a knot, two loops and two loose ends draping over the sides."""
    t0, qM, qL = row
    tk = t0 + 0.005
    qc = B.fqc(tk)
    objs = []
    def P(t, q, h):
        a = aq(q)
        n = B.snormal(t, a)
        return B.surf(t, a) + n * h, n
    # lace ends from the top eyelets up into the knot
    for q0 in (qM, qL):
        path, ups = [], []
        for k in range(6):
            w = k / 5
            p, n = P(t0 + (tk - t0) * w, q0 + (qc - q0) * w, 0.0012 + (hb - 0.0012) * sstep(w, 0, 1))
            path.append(p); ups.append(n)
        bm = sweep(path, prof, ups)
        objs.append(obj_from_bmesh(bm, "Laces", mat))
    # the knot: a short, fat wrap across the laces
    path, ups = [], []
    for k in range(5):
        p, n = P(tk, qc - 0.022 + 0.044 * k / 4, hb + 0.0004)
        path.append(p); ups.append(n)
    kprof = [(0.0032 * math.cos(math.tau * k / 8), 0.0022 * math.sin(math.tau * k / 8)) for k in range(8)]
    bm = sweep(path, kprof, ups, [0.7, 1.0, 1.05, 1.0, 0.7])
    objs.append(obj_from_bmesh(bm, "Laces", mat))
    # two loops, fanned out and flopping over the instep
    for sd, dt, rq, rt in ((1, 0.034, 0.095, 0.017), (-1, 0.024, 0.085, 0.016)):
        path, ups = [], []
        N = 16
        for k in range(N + 1):
            th = math.tau * k / N
            u = (1 - math.cos(th)) / 2
            q = qc + sd * (0.012 + rq * u)
            t = tk + rt * math.sin(th) * (0.4 + 0.6 * u) + dt * u
            p, n = P(t, q, hb + 0.0004 * math.sin(math.pi * u) + 0.0007 * math.sin(th))
            path.append(p); ups.append(n)
        bm = sweep(path, prof, ups)
        objs.append(obj_from_bmesh(bm, "Laces", mat))
    # loose ends hanging down the sides, with aglets
    for sd, dt, q1 in ((1, 0.075, 0.25), (-1, 0.060, 0.22)):
        path, ups, sc = [], [], []
        N = 12
        for k in range(N + 1):
            w = k / N
            q = qc + sd * (0.008 + (q1 - 0.008) * w)
            t = tk + dt * w ** 0.8
            h = 0.0011 + (hb - 0.0011) * (1 - sstep(w, 0.25, 0.75))
            p, n = P(t, q, h)
            path.append(p); ups.append(n)
            sc.append(1.2 if w > 0.88 else 1.0)
        bm = sweep(path, prof, ups, sc)
        objs.append(obj_from_bmesh(bm, "Laces", mat))
    for o in objs:
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(o.data); bm.free()
    return objs


def uv_project(B, bm):
    y0, y1, z0, z1 = B.uvinfo
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for l in f.loops:
            l[uv].uv = ((l.vert.co.y - y0) / (y1 - y0), (l.vert.co.z - z0) / (z1 - z0))

def build_ribs(B, mat, t0, t1, step, qa, qb, dt):
    """A ribbed zone on the lateral forefoot, in the Upper material (projected UVs, so it takes the colourway)."""
    bm = bmesh.new()
    prof = [(0.0011, -0.0002), (0.0005, 0.00045), (-0.0005, 0.00045), (-0.0011, -0.0002)]
    t = t0
    while t < t1:
        path, ups = [], []
        for k in range(5):
            u = k / 4
            a = aq(qa + (qb - qa) * u)
            tt = t + dt * u
            n = B.snormal(tt, a)
            path.append(B.surf(tt, a)); ups.append(n)
        b2 = sweep(path, prof, ups, [(0.75, 0.25), 1.0, 1.0, 1.0, (0.75, 0.25)])
        me = bpy.data.meshes.new("tmp"); b2.to_mesh(me); b2.free()
        bm.from_mesh(me); bpy.data.meshes.remove(me)
        t += step
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv_project(B, bm)
    return obj_from_bmesh(bm, "UpperRibs", mat)


def build_band(B, mat, pts_ta, width, h=0.00042):
    """An original side graphic: one constant-width band that runs forward and kinks up to the laces (lateral side)."""
    dense = []
    for (ta, aa), (tb, ab) in zip(pts_ta, pts_ta[1:]):
        for k in range(10):
            u = k / 10
            dense.append((ta + (tb - ta) * u, aa + (ab - aa) * u))
    dense.append(pts_ta[-1])
    path, ups = [], []
    for t, a in dense:
        path.append(B.surf(t, a)); ups.append(B.snormal(t, a))
    w = width / 2
    prof = [(w, -0.0002), (w - 0.0004, h), (-w + 0.0004, h), (-w, -0.0002)]
    sc = [1.0] * len(path)
    sc[0] = sc[-1] = (0.92, 0.6)
    bm = sweep(path, prof, ups, sc)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bmesh(bm, "Band", mat)


def build_insole(B, mat):
    """The sockliner seen inside the opening, with its edge curling up the walls."""
    bm = bmesh.new()
    grid = []
    for i in range(14):
        t = 0.015 + 0.6 * i / 13
        row = []
        cols = [-0.42, -0.36] + [-0.3 + 0.6 * k / 8 for k in range(9)] + [0.36, 0.42]
        for a in cols:
            n = B.snormal(t, a)
            if abs(a) <= 0.3:
                p = B.surf(t, a) + Vector((0, 0, 0.0045))
            else:
                p = B.surf(t, a) - n * 0.0024 + Vector((0, 0, 0.0015 if abs(a) < 0.4 else 0.0))
            row.append(bm.verts.new(p))
        grid.append(row)
    for i in range(len(grid) - 1):
        for j in range(len(grid[0]) - 1):
            new_face(bm, (grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    orient_out(bm, lambda f: Vector((0, 0, 1)) if abs(f.normal.z) > 0.7 else None)
    return obj_from_bmesh(bm, "Insole", mat)


def build_shank(B, mat):
    """A sculpted midfoot shank on the plate underside, with a raised spine."""
    t0, t1 = 0.34, 0.55
    def ty(y):
        return (y - B.Y0) / (B.Y1 - B.Y0)
    def zat(x, y):
        t = clamp(ty(y))
        xc = B.params(t)[0]
        e = clamp((x - xc) / 0.036, -1, 1)
        return B.zpb(t) + B.arch(t) * (1 - e ** 4)
    objs = []
    for hw, ring in ((0.0125, [(1.12, 0.0006), (1.0, -0.0002), (0.95, -0.0011), (0.88, -0.0014)]),
                     (0.0028, [(1.4, -0.0010), (1.0, -0.0022), (0.55, -0.0027)])):
        ya, yb = B.y_of(t0, 0.01), B.y_of(t1, 0.01)
        xa, xb = B.params(t0)[0], B.params(t1)[0]
        poly = [(xa, ya + (0.004 if hw < 0.01 else 0)), (xb, yb - (0.004 if hw < 0.01 else 0))]
        outl = thick_poly(poly, hw, ncap=6)
        cx = sum(p[0] for p in outl) / len(outl); cy = sum(p[1] for p in outl) / len(outl)
        secs = []
        for sc, dz in ring:
            sec = []
            for x, y in outl:
                px, py = cx + (x - cx) * sc, cy + (y - cy) * (1 - (1 - sc) * 0.3)
                sec.append(Vector((px, py, zat(px, py) + dz)))
            secs.append(sec)
        bm = bmesh.new()
        loft(bm, secs, True, False, True)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        objs.append(obj_from_bmesh(bm, "Shank", mat))
    return objs


def stitch_row(bm, pts, nrms, dash=0.0023, gap=0.0013, w=0.00042, h=0.00034):
    L = [0.0]
    for a, b in zip(pts, pts[1:]):
        L.append(L[-1] + (b - a).length)
    tot = L[-1]
    def at(d):
        i = min(max(bisect.bisect_right(L, d) - 1, 0), len(pts) - 2)
        u = (d - L[i]) / max(L[i + 1] - L[i], 1e-12)
        return pts[i].lerp(pts[i + 1], u), nrms[i].lerp(nrms[i + 1], u).normalized()
    d = gap / 2
    while d + dash < tot:
        p0, n = at(d)
        p1, _ = at(d + dash)
        T = (p1 - p0).normalized()
        S = T.cross(n).normalized()
        ring = lambda p: [bm.verts.new(p + S * w - n * 0.0001), bm.verts.new(p + n * h), bm.verts.new(p - S * w - n * 0.0001)]
        A, Bv = ring(p0), ring(p1)
        for j in range(3):
            new_face(bm, (A[j], A[(j + 1) % 3], Bv[(j + 1) % 3], Bv[j]))
        new_face(bm, A[::-1]); new_face(bm, Bv)
        d += dash + gap

def build_stitching(B, mat, kind):
    """Rows of raised stitches along the eyestays, the collar, the heel counter and the panel seams."""
    P = B.P
    bm = bmesh.new()
    tce = B.collar_end()
    def row(ta_list, off=0.00008):
        pts, ns = [], []
        for t, a in ta_list:
            n = B.snormal(t, a)
            pts.append(B.surf(t, a) + n * off); ns.append(n)
        stitch_row(bm, pts, ns)
    # eyestays: one row between the edge and the eyelets, one outside the eyelets
    t1 = P["slot"][1] - 0.04
    for d in (0.0016, 0.0073):
        for sd in (1, -1):
            ta = []
            for k in range(40):
                t = tce + 0.004 + (t1 - tce - 0.004) * k / 39
                hp = B.halfper(t)
                q = B.fqc(t) + sd * (B.slot_g(t) + d / hp)
                ta.append((t, aq(q)))
            row(ta)
    # heel counter: a row just under its top edge
    off = P.get("hc_off", 0.0012)
    for sd in (1, -1):
        ta = []
        for k in range(30):
            t = 0.003 + (P["hc_end"] - 0.03) * k / 29
            ta.append((t, B.a_for_z(t, B.zpt(t) + B.fhc(t) - 0.0026, sd)))
        row(ta, off + 0.0001)
    # collar: a row a few millimetres under the opening
    for sd in (1, -1):
        ta = []
        for k in range(36):
            t = 0.004 + (tce - 0.016) * k / 35
            aM, aL, _ = B.edges(t)
            a = aL if sd > 0 else aM
            z = B.surf(t, a).z - (0.0065 if kind == "classic" else 0.0045)
            ta.append((t, B.a_for_z(t, z, sd)))
        row(ta)
    # panel seams
    if kind == "classic":
        for sd in (1, -1):
            row([(0.28 + 0.66 * k / 59, sd * 0.49) for k in range(60)])
        ta = []
        for f in [-0.45 - 0.55 * k / 19 for k in range(20)] + [1 - 0.55 * k / 19 for k in range(20)]:
            ta.append((B.warp(0.672, f), f))
        row(ta)
    elif kind == "speed":
        for sd in (1, -1):
            row([(0.27 + 0.6 * k / 49, sd * 0.47) for k in range(50)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bmesh(bm, "Stitching", mat)


# ------------------------------------------------------------------ the three designs
COMMON_H = [(0, 0.094), (0.1, 0.099), (0.22, 0.095), (0.32, 0.083), (0.42, 0.069), (0.52, 0.058), (0.62, 0.05),
            (0.72, 0.044), (0.82, 0.038), (0.9, 0.033), (1.0, 0.028)]

SPEED = dict(
    name="speed", stud_len=0.013, thick=0.0026, spring=0.012, arch=0.0016, narrow=0.33, wscale=0.97,
    H=[(t, h * (0.95 if t > 0.5 else 1.0)) for t, h in COMMON_H],
    zedge=[(0, 0.062), (0.05, 0.060), (0.13, 0.049), (0.22, 0.047), (0.29, 0.055), (0.34, 0.068), (0.37, 0.10)], tcf=0.37,
    extra_s=[0.31, 0.33, 0.35, 0.36, 0.375, 0.58, 0.595, 0.61],
    rim=[(0, 0.0085), (0.12, 0.007), (0.25, 0.0036), (0.42, 0.0052), (0.55, 0.0032), (0.8, 0.0036), (0.93, 0.0065), (1, 0.0095)], nose=0.0085,
    hc=[(0, 0.042), (0.07, 0.038), (0.15, 0.022), (0.22, 0.008)], hc_end=0.225, hc_off=0.0014,
    sock=dict(ztop=0.110, ax=0.0265, ay=0.030, dy=0.006, tilt=0.011, rib=0.0005),
    slot=(0.32, 0.61, 0.0068),
    grooves=[dict(kind="col", f=0.94, tr=(0.33, 0.575), depth=0.0005),
             dict(kind="col", f=0.44, tr=(0.24, 0.88), depth=0.0005)],
    edge_th=0.0012, nf=44, ns=40,
    studs=[(0.60, -0.80, "chevron", 18), (0.73, -0.86, "chevron", 10), (0.855, -0.62, "chevron", -8),
           (0.60, 0.80, "chevron", -18), (0.72, 0.86, "chevron", -12), (0.845, 0.62, "chevron", 8),
           (0.935, -0.02, "blade", 0, 0.012),
           (0.12, -0.62, "chevron", 180), (0.12, 0.62, "chevron", 180), (0.045, 0.0, "blade", 0, 0.010)],
)

CONTROL = dict(
    name="control", stud_len=0.0125, thick=0.0045, spring=0.011, arch=0.0028, narrow=0.3, wscale=1.0,
    H=COMMON_H,
    zedge=[(0, 0.068), (0.06, 0.066), (0.15, 0.055), (0.23, 0.055), (0.28, 0.064), (0.31, 0.10)], tcf=0.31,
    slot=(0.26, 0.60, 0.0085), qc=[(0, 0.0), (0.28, 0.02), (0.6, 0.11), (0.8, 0.06), (0.95, 0.0)],
    extra_s=[0.27, 0.29, 0.3, 0.31, 0.57, 0.585, 0.6],
    rim=[(0, 0.0095), (0.12, 0.008), (0.25, 0.0048), (0.5, 0.0045), (0.8, 0.0048), (0.95, 0.0065), (1, 0.0075)],
    hc=[(0, 0.054), (0.1, 0.047), (0.2, 0.027), (0.27, 0.009)], hc_end=0.275, hc_off=0.0013,
    sock=dict(ztop=0.096, ax=0.0275, ay=0.031, dy=0.005, tilt=0.008, rows=8, rib=0.00045),
    grooves=[dict(kind="col", f=0.94, tr=(0.28, 0.565), depth=0.0006)],
    edge_th=0.0016, nf=40, ns=34,
    cone_r=0.0058,
    studs=[(0.70, -0.42, "cone", 0), (0.885, -0.22, "cone", 0),
           (0.58, -0.86, "blade", 12), (0.58, 0.84, "blade", -12), (0.74, 0.86, "blade", -4),
           (0.78, -0.86, "blade", 4), (0.865, 0.58, "blade", 18), (0.95, 0.02, "blade", 0, 0.010),
           (0.075, -0.45, "cone", 0), (0.075, 0.45, "cone", 0), (0.215, -0.66, "blade", 8), (0.215, 0.66, "blade", -8)],
)

CLASSIC = dict(
    name="classic", stud_len=0.012, thick=0.0055, spring=0.010, arch=0.0035, narrow=0.28, wscale=1.02,
    H=[(t, h + 0.003 * sstep(t, 0.5, 0.7)) for t, h in COMMON_H],
    zedge=[(0, 0.070), (0.06, 0.068), (0.15, 0.057), (0.24, 0.057), (0.30, 0.066), (0.325, 0.10)], tcf=0.325,
    slot=(0.27, 0.62, 0.008),
    extra_s=[0.28, 0.30, 0.315, 0.325, 0.59, 0.605, 0.62],
    warp=(0.03, 0.62, 0.97),
    rim=[(0, 0.006), (0.12, 0.005), (0.25, 0.0038), (0.5, 0.0035), (0.8, 0.0038), (0.95, 0.0055), (1, 0.0065)],
    sole_groove=0.0032,
    hc=[(0, 0.060), (0.1, 0.054), (0.2, 0.034), (0.29, 0.010)], hc_end=0.30, hc_off=0.0013, hc_groove=0.86,
    grooves=[dict(kind="ring", s=s, fr=(0.42, 1.0), depth=0.00055) for s in (0.715, 0.755, 0.795, 0.835, 0.875, 0.915)]
            + [dict(kind="ring", s=0.665, fr=(0.42, 1.0), depth=0.0008),
               dict(kind="col", f=0.93, tr=(0.28, 0.585), depth=0.0006),
               dict(kind="col", f=0.46, tr=(0.06, 0.96), depth=0.0006)],
    edge_th=0.0019, nf=36, ns=30,
    cone_r=0.0062,
    studs=[(0.58, -0.78, "cone", 0), (0.58, 0.78, "cone", 0), (0.72, -0.80, "cone", 0), (0.72, 0.80, "cone", 0),
           (0.86, -0.55, "cone", 0), (0.86, 0.55, "cone", 0), (0.70, -0.02, "cone", 0), (0.945, 0.0, "cone", 0),
           (0.075, -0.45, "cone", 0), (0.075, 0.45, "cone", 0), (0.215, -0.55, "cone", 0), (0.215, 0.55, "cone", 0)],
)


def make_mats(names):
    rough = dict(Upper=0.5, Collar=0.9, Tongue=0.55, Laces=0.8, Soleplate=0.35, Studs=0.4, Heel=0.45,
                 Grip=0.6, Accent=0.5, Lining=0.85, Stitching=0.7)
    return {n: material(n, srgb("#c4c6c9"), 0.0, rough[n]) for n in names}


def join_by_material():
    groups = {}
    for o in list(bpy.context.scene.objects):
        if o.type == "MESH":
            groups.setdefault(o.data.materials[0].name, []).append(o)
    for name, objs in groups.items():
        for o in bpy.context.scene.objects:
            o.select_set(False)
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        objs[0].name = name
        objs[0].data.name = name


def build(P):
    reset()
    B = Boot(P)
    kind = P["name"]
    names = ["Upper", "Collar", "Laces", "Soleplate", "Studs", "Heel", "Accent", "Tongue", "Lining", "Stitching"]
    if kind == "control": names.append("Grip")
    M = make_mats(names)
    if kind == "speed":
        M["Upper"].node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.45
    else:
        M["Upper"].node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.55
    if kind == "classic":
        M["Collar"].node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.6
        M["Heel"].node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.55
    if kind != "classic":
        M["Tongue"].node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9

    build_upper(B, M["Upper"])
    build_plate(B, M["Soleplate"])
    build_studs(B, M["Studs"])
    build_counter(B, M["Heel"])
    tce = B.collar_end()
    print("collar end t", round(tce, 4))
    flat = [(-0.0021, 0.0), (-0.0017, 0.00068), (0.0017, 0.00068), (0.0021, 0.0), (0.0017, -0.00068), (-0.0017, -0.00068)]
    rnd = [(0.0017 * math.cos(math.tau * k / 6), 0.0017 * math.sin(math.tau * k / 6)) for k in range(6)]
    if kind == "speed":
        build_sock(B, M["Collar"], True)
        build_tongue(B, M["Tongue"], None)
        rows = lace_rows(B, 6, tce + 0.016, P["slot"][1] - 0.045, ins=0.0040)
        build_eyelets(B, M["Accent"], rows)
        build_laces(B, M["Laces"], rows, flat, 0.0024)
        build_bow(B, M["Laces"], rows[0], flat, 0.0034)
        build_tab(B, M["Accent"], B.sock_top_back + Vector((0, 0.0022, 0.0)), width=0.013, height=0.009)
        build_ribs(B, M["Upper"], 0.60, 0.845, 0.0078, 0.23, 0.50, 0.03)
        build_band(B, M["Accent"], [(0.21, 0.68), (0.40, 0.655), (0.60, 0.595), (0.80, 0.545)], 0.0050)
    elif kind == "control":
        build_sock(B, M["Collar"], True)
        build_tongue(B, M["Tongue"], None)
        rows = lace_rows(B, 6, tce + 0.018, P["slot"][1] - 0.045)
        build_eyelets(B, M["Accent"], rows)
        build_laces(B, M["Laces"], rows, flat, 0.0024)
        build_bow(B, M["Laces"], rows[0], flat, 0.0034)
        build_grip(B, M["Grip"])
        build_tab(B, M["Accent"], B.sock_top_back + Vector((0, 0.0022, 0.0)), width=0.012, height=0.009)
        build_ribs(B, M["Upper"], 0.57, 0.80, 0.008, 0.30, 0.52, 0.035)
        build_band(B, M["Accent"], [(0.25, 0.66), (0.38, 0.65), (0.50, 0.60), (0.56, 0.55)], 0.0068)
    else:
        build_padded_rim(B, M["Collar"])
        build_lining(B, M["Lining"])
        flap = 0.085
        build_tongue(B, M["Tongue"], dict(rise=0.010, len=flap, th=0.0019))
        rows = lace_rows(B, 7, tce + 0.016, P["slot"][1] - 0.045)
        build_eyelets(B, M["Accent"], rows)
        build_laces(B, M["Laces"], rows, rnd, 0.0028)
        kb = next(i for i, r in enumerate(rows) if r[0] > tce + flap + 0.012)
        build_bow(B, M["Laces"], rows[kb], rnd, 0.0040)
        build_tab(B, M["Accent"], B.rim_back + Vector((0, 0.002, -0.002)), width=0.011, height=0.009)
        build_band(B, M["Accent"], [(0.30, 0.64), (0.45, 0.62), (0.62, 0.575)], 0.0036)
    build_insole(B, M["Lining"])
    build_shank(B, M["Accent"])
    build_stitching(B, M["Stitching"], kind)

    for o in bpy.context.scene.objects:
        if o.type == "MESH" and o.modifiers:
            apply_modifiers(o)
    join_by_material()
    bpy.context.view_layer.update()
    # report
    dg = bpy.context.evaluated_depsgraph_get()
    total = 0
    per = {}
    lo = Vector((9, 9, 9)); hi = Vector((-9, -9, -9))
    for o in bpy.context.scene.objects:
        if o.type != "MESH": continue
        me = o.data
        me.calc_loop_triangles()
        per[o.name] = len(me.loop_triangles)
        total += len(me.loop_triangles)
        for v in me.vertices:
            for i in range(3):
                lo[i] = min(lo[i], v.co[i]); hi[i] = max(hi[i], v.co[i])
    print(f"== {kind}: triangles {total}", per)
    print(f"   bounds min {tuple(round(x, 4) for x in lo)} max {tuple(round(x, 4) for x in hi)}")
    path = os.path.join(OUT_DIR, f"boot-{kind}.glb")
    export_glb(path, texcoords=True)
    return path


# ------------------------------------------------------------------ preview
def hexc(h):
    return (*srgb(h), 1.0)

def colourway(kind, mats):
    def setp(m, col, rough=None, metal=0.0, coat=0.0, trans=0.0):
        b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        for l in list(b.inputs["Base Color"].links):
            m.node_tree.links.remove(l)
        b.inputs["Base Color"].default_value = hexc(col)
        if rough is not None: b.inputs["Roughness"].default_value = rough
        b.inputs["Metallic"].default_value = metal
        b.inputs["Coat Weight"].default_value = coat
        b.inputs["Transmission Weight"].default_value = trans
        return b
    for m in mats:
        nm = m.name.split(".")[0].rsplit("_", 1)[0]
        if kind == "speed":
            c = dict(Upper="#d8ff1e", Collar="#ff2f8e", Laces="#d8ff1e", Soleplate="#ff3d96", Studs="#ff5aa6",
                     Heel="#e8237c", Accent="#d8ff1e", Tongue="#ff2f8e",
                     Lining="#3a1028", Stitching="#d8ff1e").get(nm, "#888888")
            b = setp(m, c, coat=0.3 if nm in ("Upper", "Heel") else 0.0, trans=0.25 if nm == "Soleplate" else 0.0)
            if nm == "Upper":  # volt toe fading to pink heel, with a fine dark speckle
                nt = m.node_tree
                tc = nt.nodes.new("ShaderNodeTexCoord")
                sep = nt.nodes.new("ShaderNodeSeparateXYZ")
                nt.links.new(tc.outputs["UV"], sep.inputs[0])
                mr = nt.nodes.new("ShaderNodeMapRange")
                mr.inputs["From Min"].default_value = 0.25
                mr.inputs["From Max"].default_value = 0.8
                nt.links.new(sep.outputs["X"], mr.inputs["Value"])
                cr = nt.nodes.new("ShaderNodeValToRGB")
                cr.color_ramp.elements[0].color = hexc("#ff2f8e")
                cr.color_ramp.elements[1].color = hexc("#d8ff1e")
                nt.links.new(mr.outputs["Result"], cr.inputs["Fac"])
                nz = nt.nodes.new("ShaderNodeTexNoise")
                nz.inputs["Scale"].default_value = 1400
                nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
                cr2 = nt.nodes.new("ShaderNodeValToRGB")
                cr2.color_ramp.elements[0].position = 0.70
                cr2.color_ramp.elements[0].color = (1, 1, 1, 1)
                cr2.color_ramp.elements[1].position = 0.715
                cr2.color_ramp.elements[1].color = (0.15, 0.1, 0.12, 1)
                nt.links.new(nz.outputs["Fac"], cr2.inputs["Fac"])
                mix = nt.nodes.new("ShaderNodeMix")
                mix.data_type = "RGBA"
                mix.blend_type = "MULTIPLY"
                mix.inputs["Factor"].default_value = 1.0
                nt.links.new(cr.outputs["Color"], mix.inputs[6])
                nt.links.new(cr2.outputs["Color"], mix.inputs[7])
                nt.links.new(mix.outputs[2], b.inputs["Base Color"])
        elif kind == "control":
            c = dict(Upper="#121214", Collar="#1a1a1c", Tongue="#1a1a1c", Laces="#16161a", Soleplate="#141416",
                     Studs="#c9a248", Heel="#0e0e10", Grip="#b8923f", Accent="#d4ad55",
                     Lining="#3a3222", Stitching="#d4ad55").get(nm, "#888888")
            setp(m, c, metal=0.6 if nm in ("Accent", "Studs") else 0.0, coat=0.2 if nm == "Heel" else 0.0)
        else:
            c = dict(Upper="#141414", Collar="#1c1c1c", Tongue="#161616", Laces="#f2f2f2", Soleplate="#151515",
                     Studs="#1a1a1a", Heel="#f4f4f2", Accent="#f4f4f2",
                     Lining="#b89a72", Stitching="#e8e8e4").get(nm, "#888888")
            setp(m, c, rough=0.45 if nm == "Upper" else None)

def render_preview():
    reset()
    s = bpy.context.scene
    kinds = [k for k in ["speed", "control", "classic"] if os.path.exists(os.path.join(OUT_DIR, f"boot-{k}.glb"))]
    if os.environ.get("ONLY"): kinds = [os.environ["ONLY"]]
    for i, kind in enumerate(kinds):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(OUT_DIR, f"boot-{kind}.glb"))
        new = [o for o in bpy.data.objects if o not in before]
        mats = set()
        root = bpy.data.objects.new(f"root_{kind}", None)
        s.collection.objects.link(root)
        for o in new:
            if o.parent is None:
                o.parent = root
            if o.type == "MESH":
                for m in o.data.materials:
                    mats.add(m)
        for m in mats:
            m.name = f"{m.name}_{kind}"
        colourway(kind, mats)
        root.rotation_euler = (0, 0, -math.pi / 2)
        root.location = ((i - (len(kinds) - 1) / 2) * 0.33, 0, 0)
    # floor
    bpy.ops.mesh.primitive_plane_add(size=4, location=(0, 0, FLOOR))
    fl = bpy.context.active_object
    fl.data.materials.append(material("Floor", srgb("#8a8d92"), 0.0, 0.6))
    s.render.engine = "CYCLES"
    s.cycles.samples = int(os.environ.get("SAMPLES", "48"))
    s.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices: d.use = True
        s.cycles.device = "GPU"
    except Exception:
        pass
    world = bpy.data.worlds.new("W"); world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.6, 0.62, 0.66, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.12
    s.world = world
    def light(name, loc, energy, size, target=(0, 0, 0.04)):
        L = bpy.data.lights.new(name, "AREA"); L.energy = energy; L.size = size
        ob = bpy.data.objects.new(name, L); s.collection.objects.link(ob); ob.location = loc
        ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    light("Key", (0.5, -1.0, 1.1), 60, 0.9)
    light("Fill", (-0.9, -0.6, 0.4), 15, 1.2)
    light("Rim", (0.0, 1.2, 0.7), 40, 1.0)
    s.view_settings.view_transform = "AgX"
    cam = bpy.data.cameras.new("Cam"); cam.lens = 60
    cob = bpy.data.objects.new("Cam", cam); s.collection.objects.link(cob); s.camera = cob
    s.render.film_transparent = False
    views = [("preview", (0.22, -1.75, 0.62), (0, 0, 0.045), 1800, 600)]
    if os.environ.get("DEBUG"):
        views += [("dbg_top", (0.0, -0.05, 1.9), (0, 0, 0.03), 1500, 600),
                  ("dbg_medial", (-0.25, 1.8, 0.55), (0, 0, 0.035), 1500, 520),
                  ("dbg_sole", (0.1, -1.2, -1.2), (0, 0, 0.0), 1500, 600),
                  ("dbg_back", (-1.5, -0.35, 0.55), (0, 0, 0.04), 1000, 700)]
    if os.environ.get("CLOSE"):
        views = [("close", (0.33 + 0.06, -0.48, 0.20), (0.33, 0, 0.045), 1100, 700),
                 ("close2", (-0.33 + 0.10, -0.46, 0.24), (-0.33, 0, 0.045), 1100, 700),
                 ("close3", (0.12, -0.42, 0.26), (0.0, 0, 0.045), 1100, 700)]
        for nm_, cx in (("laces_speed", -0.33), ("laces_control", 0.0), ("laces_classic", 0.33)):
            views.append((nm_, (cx + 0.07, -0.19, 0.23), (cx - 0.004, -0.005, 0.068), 1100, 760))
    for name, loc, tgt, w, h in views:
        if name == "dbg_sole":
            fl.hide_render = True
        else:
            fl.hide_render = False
        cob.location = loc
        cob.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        s.render.resolution_x, s.render.resolution_y = w, h
        s.render.filepath = os.path.join(OUT_DIR, f"{name}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    only = os.environ.get("ONLY")
    for P in (SPEED, CONTROL, CLASSIC):
        if (only and P["name"] != only) or os.environ.get("NOBUILD"): continue
        build(P)
    if not os.environ.get("NOPREVIEW"):
        render_preview()
