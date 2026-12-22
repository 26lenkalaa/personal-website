"""clutter.glb: dressing-room clutter -- a folded towel, a towel draped over the bench edge,
a squeezable sports bottle and a kit bag.

Blender Z-up, metres. Each object has its origin at the centre of its footprint (bounding box
centre in x/y) with its lowest point on z = 0. All four are exported at the world origin.
TowelDraped: the flat part lies along +Y, the hanging part falls on the -Y side; see the
printed "bench edge" line for where the bench's top front edge sits in its local space.

Env: OUTD (output folder), PREVIEW=1/0, EXPORT=1/0.
"""
import sys, os, math
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import *
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree

reset()
OUTD = os.environ.get("OUTD", os.path.join(OUT, "agent-props"))
os.makedirs(OUTD, exist_ok=True)

MAT = {
    "TowelWhite": material("TowelWhite", srgb("#ece8df"), 0.0, 0.95),
    "TowelNavy": material("TowelNavy", srgb("#1a2a5e"), 0.0, 0.95),
    "BottleBody": material("BottleBody", srgb("#f2f2ef"), 0.0, 0.45),
    "BottleCap": material("BottleCap", srgb("#132257"), 0.0, 0.5),
    "BagNavy": material("BagNavy", srgb("#14214f"), 0.0, 0.75),
    "BagTrim": material("BagTrim", srgb("#e9edf3"), 0.0, 0.7),
    "BagHardware": material("BagHardware", srgb("#9aa1ab"), 1.0, 0.4),
}


# ---------------------------------------------------------------- helpers
def N(v, s=1.0):
    return noise.noise(Vector(v) * s)


def smooth(x, a, b):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


def finish(bm, name, mats):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # footprint centre at the origin, lowest point on z = 0
    lo = Vector((min(v.co[i] for v in bm.verts) for i in range(3)))
    hi = Vector((max(v.co[i] for v in bm.verts) for i in range(3)))
    shift = Vector((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))
    for v in bm.verts:
        v.co += shift
    ob = obj_from_bmesh(bm, name, None, smooth=True)
    for m in mats:
        ob.data.materials.append(MAT[m])
    return ob, shift


def merge(dst, src, mi=None, xf=None):
    vm = {v: dst.verts.new(xf @ v.co if xf else v.co) for v in src.verts}
    for f in src.faces:
        nf = dst.faces.new([vm[v] for v in f.verts])
        nf.material_index = f.material_index if mi is None else mi
    src.free()


def axis_samples(lo, hi, r, step, nr=4, extra=()):
    """Coordinates for a lattice: uniform in the middle, angle-uniform inside the rounded ends."""
    pts = [lo + r - r * math.tan(math.pi / 4 * i / nr) for i in range(nr + 1)]
    pts += [hi - r + r * math.tan(math.pi / 4 * i / nr) for i in range(nr + 1)]
    m = max(1, round((hi - lo - 2 * r) / step))
    pts += [lo + r + (hi - lo - 2 * r) * i / m for i in range(m + 1)]
    pts = sorted(set(pts) | set(extra))
    out = [pts[0]]
    for p in pts[1:]:
        if p - out[-1] > 4e-4:
            out.append(p)
    out[-1] = hi
    return out


def lattice_box(xs, ys, zs, matfn=None):
    bm = bmesh.new()
    def grid(us, vs, fn):
        vv = [[bm.verts.new(fn(u, v)) for v in vs] for u in us]
        for i in range(len(us) - 1):
            for j in range(len(vs) - 1):
                f = bm.faces.new((vv[i][j], vv[i + 1][j], vv[i + 1][j + 1], vv[i][j + 1]))
                if matfn:
                    f.material_index = matfn(f.calc_center_median())
    grid(xs, ys, lambda u, v: (u, v, zs[0])); grid(xs, ys, lambda u, v: (u, v, zs[-1]))
    grid(xs, zs, lambda u, v: (u, ys[0], v)); grid(xs, zs, lambda u, v: (u, ys[-1], v))
    grid(ys, zs, lambda u, v: (xs[0], u, v)); grid(ys, zs, lambda u, v: (xs[-1], u, v))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    return bm


def round_box(bm, lo, hi, r):
    """Project a lattice box onto a rounded box; returns {vert: (rest, normal)}."""
    a, b = Vector(lo) + Vector((r, r, r)), Vector(hi) - Vector((r, r, r))
    info = {}
    for v in bm.verts:
        p = v.co.copy()
        c = Vector([min(max(p[i], a[i]), b[i]) for i in range(3)])
        n = (p - c).normalized()
        v.co = c + n * r
        info[v] = (p, n)
    return info


def rbox(size, r, step, M, mi, nr=1):
    """A small rounded box (tabs, sliders, clips), centred, transformed by M."""
    hx, hy, hz = (s / 2 for s in size)
    bm = lattice_box(axis_samples(-hx, hx, r, step, nr), axis_samples(-hy, hy, r, step, nr), axis_samples(-hz, hz, r, step, nr))
    round_box(bm, (-hx, -hy, -hz), (hx, hy, hz), r)
    for f in bm.faces:
        f.material_index = mi
    for v in bm.verts:
        v.co = M @ v.co
    return bm


def frame(origin, z, x_hint):
    z = Vector(z).normalized()
    x = Vector(x_hint) - z * Vector(x_hint).dot(z)
    x.normalize()
    y = z.cross(x)
    return Matrix(((x.x, y.x, z.x, origin.x), (x.y, y.y, z.y, origin.y), (x.z, y.z, z.z, origin.z), (0, 0, 0, 1)))


def sweep(pts, ups, sect, mi, scale=None, closed=False):
    bm = bmesh.new()
    n = len(pts)
    rings = []
    for i, p in enumerate(pts):
        if closed:
            T = pts[(i + 1) % n] - pts[i - 1]
        else:
            T = pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]
        T.normalize()
        U = ups[i] - T * ups[i].dot(T)
        U.normalize()
        W = T.cross(U)
        sw, sh = scale(i) if scale else (1.0, 1.0)
        rings.append([bm.verts.new(p + W * w * sw + U * h * sh) for w, h in sect])
    m = len(sect)
    pairs = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else [])
    for A, B in pairs:
        for k in range(m):
            bm.faces.new((A[k], A[(k + 1) % m], B[(k + 1) % m], B[k])).material_index = mi
    if not closed:
        bm.faces.new(list(reversed(rings[0]))).material_index = mi
        bm.faces.new(rings[-1]).material_index = mi
    return bm


def strap_section(w, t):
    # flat faces with rounded edges: the extra inner points keep the wide faces shading flat
    c = t * 0.5
    top = [(w / 2, 0.0), (w / 2 - c, t / 2), (w / 2 - 3 * c, t / 2), (-w / 2 + 3 * c, t / 2), (-w / 2 + c, t / 2)]
    bot = [(-w / 2, 0.0), (-w / 2 + c, -t / 2), (-w / 2 + 3 * c, -t / 2), (w / 2 - 3 * c, -t / 2), (w / 2 - c, -t / 2)]
    return top + bot


def circle_section(r, n=6, sy=1.0):
    return [(r * math.cos(math.tau * k / n), sy * r * math.sin(math.tau * k / n)) for k in range(n)]


def torus(R, r, M, mi, seg=16, sides=6):
    bm = bmesh.new()
    rings = []
    for i in range(seg):
        a = math.tau * i / seg
        c, d = Vector((math.cos(a), math.sin(a), 0)), Vector((0, 0, 1))
        rings.append([bm.verts.new(M @ (c * (R + r * math.cos(math.tau * k / sides)) + d * r * math.sin(math.tau * k / sides))) for k in range(sides)])
    for i in range(seg):
        A, B = rings[i], rings[(i + 1) % seg]
        for k in range(sides):
            bm.faces.new((A[k], A[(k + 1) % sides], B[(k + 1) % sides], B[k])).material_index = mi
    return bm


def catmull(ctrl, n_out):
    pts = [ctrl[0]] + ctrl + [ctrl[-1]]
    dense = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]
        for k in range(16):
            t = k / 16
            dense.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    dense.append(ctrl[-1].copy())
    cum = [0.0]
    for a, b in zip(dense, dense[1:]):
        cum.append(cum[-1] + (b - a).length)
    out, j = [], 0
    for k in range(n_out):
        s = cum[-1] * k / (n_out - 1)
        while j < len(cum) - 2 and cum[j + 1] < s:
            j += 1
        t = (s - cum[j]) / max(cum[j + 1] - cum[j], 1e-9)
        out.append(dense[j].lerp(dense[j + 1], t))
    return out


# ---------------------------------------------------------------- TowelFolded
def towel_folded():
    L, W, H, r = 0.32, 0.22, 0.06, 0.017
    hx, hy, layer = L / 2, W / 2, H / 3
    b0, b1 = hx - 0.068, hx - 0.040                 # woven navy band near the +X end
    xs = axis_samples(-hx, hx, r, 0.012, extra=(b0, b1, b0 + 0.005, b1 - 0.005))
    ys = axis_samples(-hy, hy, r, 0.012)
    zs = axis_samples(0, H, r, 0.003)
    bm = lattice_box(xs, ys, zs, matfn=lambda c: 1 if b0 < c.x < b1 else 0)
    info = round_box(bm, (-hx, -hy, 0), (hx, hy, H), r)
    for v in bm.verts:
        rest, n = info[v]
        p = v.co
        z = p.z
        hf = math.hypot(n.x, n.y)
        ph = min(max(z / layer, 0.0), 2.9999) % 1.0
        pillow = math.sin(math.pi * ph)
        groove = sum(math.exp(-((z - k * layer) / 0.0033) ** 2) for k in (1, 2))
        d = hf * (0.0024 * pillow - 0.0038 * groove)
        d += hf * (0.0042 * N((p.x * 9, p.y * 9, 0.3)) + 0.0015 * N((p.x * 25, p.y * 25, z * 40)))          # lumpy, hand-folded silhouette
        d += 0.0005 * N(p * 60)
        if b0 - 0.003 < rest.x < b1 + 0.003:                 # raised dobby band with corded edges
            e = min(abs(rest.x - b0), abs(rest.x - b1))
            d += 0.0007 * smooth(-abs(rest.x - (b0 + b1) / 2), -(b1 - b0) / 2 - 0.001, -(b1 - b0) / 2 + 0.001) + 0.001 * math.exp(-(e / 0.0022) ** 2)
        q = p + n * d
        s1, s2 = smooth(z, layer - 0.005, layer + 0.005), smooth(z, 2 * layer - 0.005, 2 * layer + 0.005)
        q.x += 0.003 * s1 - 0.0045 * s2
        q.y += -0.002 * s1 + 0.0035 * s2
        tf = (z / H) ** 3
        q.z += tf * (0.0028 * max(0, 1 - (p.x / hx) ** 2) * max(0, 1 - (p.y / hy) ** 2) + 0.0018 * N((p.x * 6, p.y * 6, 1.7)))
        q.z = max(q.z, 0.0)
        v.co = q
    return finish(bm, "TowelFolded", ["TowelWhite", "TowelNavy"])


# ---------------------------------------------------------------- TowelDraped
def towel_draped():
    WD, T, FLAT, DROP, RW = 0.30, 0.006, 0.20, 0.25, 0.014
    H = DROP + T / 2                                   # mid-surface height of the flat part
    Lh = H - RW - T / 2                                # hanging length (mid-surface)
    prof = []                                          # (y, z, hang depth)
    nf, na, nh = 13, 6, 30
    for i in range(nf + 1):
        prof.append((FLAT * (1 - i / nf), H, -1.0))
    for i in range(1, na + 1):
        a = math.pi / 2 * i / na
        prof.append((-RW * math.sin(a), H - RW + RW * math.cos(a), 0.0))
    for i in range(1, nh + 1):
        t = i / nh
        prof.append((-RW - 0.008 * t * t, H - RW - Lh * t, Lh * t))
    us = [WD * (i / 35 - 0.5) for i in range(36)]
    bm = bmesh.new()
    grid = []
    for u in us:
        col = []
        for y, z, depth in prof:
            x = u
            if depth < 0:                                  # flat on the bench: gentle rumples, lifted only
                z += 0.0016 * max(0.0, N((u * 11, y * 11, 0.0))) + 0.004 * smooth(y, FLAT - 0.03, FLAT) * (0.5 + 0.5 * N((u * 8, 2, 2)))
                y += 0.004 * N((u * 9, 4, 4)) * smooth(y, FLAT - 0.02, FLAT)
            elif depth > 0:
                A = smooth(depth, 0.0, 0.2)
                fold = 0.0095 * math.sin(math.tau * u / 0.125 + 0.6) + 0.0045 * math.sin(math.tau * u / 0.056 + 2.0 + 4 * depth) + 0.003 * N((u * 20, depth * 6, 3))
                y -= A * (0.013 + fold)
                x = u * (1 - 0.05 * A) + A * 0.004 * N((u * 7, depth * 5, 9))
                z += 0.012 * (0.5 + 0.5 * N((u * 10, 5, 5))) * smooth(depth, Lh - 0.05, Lh)
                y -= 0.0015 * smooth(depth, Lh - 0.024, Lh - 0.016)   # stitched hem
            col.append(bm.verts.new((x, y, z)))
        grid.append(col)
    for i in range(len(us) - 1):
        for j in range(len(prof) - 1):
            bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
    ob, shift = finish(bm, "TowelDraped", ["TowelWhite"])
    sol = ob.modifiers.new("Solid", "SOLIDIFY")
    sol.thickness = T
    sol.offset = 0.0
    sol.use_even_offset = True
    apply_modifiers(ob)
    # re-seat after solidify
    lo_z = min(v.co.z for v in ob.data.vertices)
    for v in ob.data.vertices:
        v.co.z -= lo_z
    shift.z -= lo_z
    edge = (Vector((0, 0, H - T / 2)) + shift)
    global DRAPE_EDGE
    DRAPE_EDGE = edge
    print(f"TowelDraped bench edge (local): top-front edge line at y={edge.y:.4f}, bench top z={edge.z:.4f}; flat part toward +Y")
    return ob, shift


# ---------------------------------------------------------------- Bottle
def lathe_into(bm, prof, seg, mi_fn, rfn=None):
    rings = []
    for r, z in prof:
        if r < 1e-7:
            rings.append([bm.verts.new((0, 0, z))])
            continue
        rings.append([bm.verts.new(((rfn(r, z, a) if rfn else r) * math.cos(a), (rfn(r, z, a) if rfn else r) * math.sin(a), z))
                      for a in (math.tau * k / seg for k in range(seg))])
    for (A, B), (pa, pb) in zip(zip(rings, rings[1:]), zip(prof, prof[1:])):
        mi = mi_fn((pa[1] + pb[1]) / 2)
        for k in range(seg):
            k1 = (k + 1) % seg
            if len(A) == 1:
                f = bm.faces.new((A[0], B[k1], B[k]))
            elif len(B) == 1:
                f = bm.faces.new((A[k], A[k1], B[0]))
            else:
                f = bm.faces.new((A[k], A[k1], B[k1], B[k]))
            f.material_index = mi


def bottle():
    R = 0.0375
    BAND = (0.168, 0.176)
    prof = [(0, 0.0045), (0.012, 0.0039), (0.024, 0.0020), (0.031, 0.0006), (0.0335, 0.0), (0.0358, 0.0007),
            (0.0369, 0.0022), (0.0374, 0.0045)]
    grooves = (0.094, 0.112, 0.130)
    zs = {round(0.008 + 0.008 * i, 5) for i in range(23)} | set(BAND)
    for g in grooves:
        zs |= {g - 0.004, g - 0.0018, g, g + 0.0018, g + 0.004}
    zs = sorted(z for z in zs if 0.006 < z <= 0.188)
    for z in zs:
        r = R - 0.0050 * math.exp(-((z - 0.112) / 0.038) ** 2)
        r -= 0.0007 * sum(math.exp(-((z - g) / 0.0019) ** 2) for g in grooves)
        r += 0.00025 if BAND[0] <= z <= BAND[1] else 0.0
        prof.append((r, z))
    for i in range(1, 11):
        a = math.pi / 2 * i / 10
        prof.append((0.0215 + 0.016 * math.cos(a), 0.188 + 0.0195 * math.sin(a)))
    prof += [(0.0212, 0.2095), (0.0212, 0.2140), (0.0192, 0.2140), (0.0192, 0.2050)]
    bm = bmesh.new()
    lathe_into(bm, prof, 48, lambda z: 1 if BAND[0] < z < BAND[1] else 0)
    cap = [(0.0205, 0.2068), (0.0238, 0.2068), (0.0244, 0.2076), (0.0246, 0.2088), (0.0246, 0.2150), (0.0246, 0.2212),
           (0.0243, 0.2227), (0.0234, 0.2236), (0.0172, 0.2246), (0.0126, 0.2256), (0.0106, 0.2262), (0.0099, 0.2276),
           (0.0099, 0.2320), (0.0099, 0.2360), (0.0095, 0.2379), (0.0081, 0.2390), (0.0052, 0.2396), (0.0037, 0.2393),
           (0.0031, 0.2372), (0.0, 0.2369)]
    def ribs(r, z, a):
        if 0.2087 < z < 0.2213:
            return r + 0.0006 * (0.5 + 0.5 * math.cos(14 * a)) ** 3
        return r
    lathe_into(bm, cap, 56, lambda z: 1, rfn=ribs)
    return finish(bm, "Bottle", ["BottleBody", "BottleCap"])


# ---------------------------------------------------------------- KitBag
def rr_uniform(hw, hh, r, n, cz):
    """n points evenly spaced along a rounded rectangle in the YZ plane, starting at bottom centre."""
    r = max(min(r, hw - 1e-4, hh - 1e-4), 1e-4)
    dense = [Vector((0, cz - hh))]
    corners = [((hw - r, cz - hh + r), -math.pi / 2), ((hw - r, cz + hh - r), 0.0), ((-hw + r, cz + hh - r), math.pi / 2), ((-hw + r, cz - hh + r), math.pi)]
    for (cx, cc), a0 in corners:
        for k in range(33):
            a = a0 + math.pi / 2 * k / 32
            dense.append(Vector((cx + r * math.cos(a), cc + r * math.sin(a))))
    dense.append(Vector((0, cz - hh)))
    cum = [0.0]
    for a, b in zip(dense, dense[1:]):
        cum.append(cum[-1] + (b - a).length)
    out, j = [], 0
    for k in range(n):
        s = cum[-1] * k / n
        while cum[j + 1] < s:
            j += 1
        t = (s - cum[j]) / max(cum[j + 1] - cum[j], 1e-9)
        out.append(dense[j].lerp(dense[j + 1], t))
    return out


def kit_bag():
    HX, HW, HH, R, RE, NP = 0.275, 0.14, 0.14, 0.085, 0.024, 44
    CZ = HH
    seam = HX - RE
    rings = []                                   # (x, inset, kind)
    for k in range(3, 0, -1):
        rings.append((-HX - 0.006 * (k / 3) ** 0.5, RE + 0.11 * k / 3, "cap"))
    for i in range(3, 0, -1):
        f = math.pi / 2 * i / 3
        rings.append((-seam - RE * math.sin(f), RE * (1 - math.cos(f)), "end"))
    nb = 17
    for i in range(nb):
        rings.append((-seam + 2 * seam * i / (nb - 1), 0.0, "seam" if i in (0, nb - 1) else "body"))
    for i in range(1, 4):
        f = math.pi / 2 * i / 3
        rings.append((seam + RE * math.sin(f), RE * (1 - math.cos(f)), "end"))
    for k in range(1, 4):
        rings.append((HX + 0.006 * (k / 3) ** 0.5, RE + 0.11 * k / 3, "cap"))
    bm = bmesh.new()
    vr, rest = [], {}
    for x, inset, kind in rings:
        pts = rr_uniform(HW - inset, HH - inset, R - inset, NP, CZ)
        row = []
        for p in pts:
            v = bm.verts.new((x, p.x, p.y))
            rest[v] = Vector((x, p.x, p.y))
            row.append(v)
        vr.append(row)
    poles = []
    for xs_, row in ((-HX - 0.007, vr[0]), (HX + 0.007, vr[-1])):
        c = bm.verts.new((xs_, 0, CZ))
        rest[c] = c.co.copy()
        poles.append(c)
    # stripe rows: the profile segment nearest z = 0.20 on each flat side
    prof0 = rr_uniform(HW, HH, R, NP, CZ)
    def seg_mid(j):
        return (prof0[j] + prof0[(j + 1) % NP]) / 2
    stripe = set()
    for sgn in (1, -1):
        cand = [j for j in range(NP) if seg_mid(j).x * sgn > HW - 0.004]
        stripe.add(min(cand, key=lambda j: abs(seg_mid(j).y - 0.205)))
    seams = [i for i, r_ in enumerate(rings) if r_[2] == "seam"]
    for i in range(len(vr) - 1):
        A, B = vr[i], vr[i + 1]
        for j in range(NP):
            f = bm.faces.new((A[j], A[(j + 1) % NP], B[(j + 1) % NP], B[j]))
            if seams[0] <= i < seams[1] and j in stripe:
                f.material_index = 1
    for j in range(NP):
        bm.faces.new((poles[0], vr[0][(j + 1) % NP], vr[0][j]))
        bm.faces.new((poles[1], vr[-1][j], vr[-1][(j + 1) % NP]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # slump: wider low down, lower and softer in the middle, flat on the floor
    for v in bm.verts:
        p = rest[v]
        t = p.z / (2 * HH)
        mid = 0.5 + 0.5 * math.cos(math.pi * min(abs(p.x) / HX, 1.0))
        y = p.y * (1 + 0.10 * (1 - t) ** 2) * (1 - 0.03 * mid * t)
        z = p.z * (1 - 0.11 * mid * t ** 2)
        z -= 0.014 * mid * math.exp(-(p.y / 0.06) ** 2) * t ** 4
        zf = 0.032
        if z < zf:
            z = zf - (zf - z) * 0.3
        v.co = Vector((p.x * (1 + 0.015 * (1 - t)), y, z))
    bm.normal_update()
    for v in bm.verts:
        p = rest[v]
        w = 0.0055 * N((p.x * 4, p.y * 13, p.z * 13)) + 0.0016 * N(p * 26)
        w += 0.0022 * math.sin(p.x * 70 + 6 * N((p.y * 9, p.z * 9, 1))) * smooth(p.z, 0.16, 0.26) * (0.5 + 0.5 * N((p.x * 6, 7, p.y * 6)))
        w += 0.0018 * math.exp(-((abs(p.x) - (HX - 0.045)) / 0.02) ** 2) * math.sin(p.z * 80 + p.y * 55)
        v.co += v.normal * w
    bm.normal_update()
    seam_loops = [[v.co + v.normal * 0.0012 for v in vr[i]] for i in seams]
    bvh = BVHTree.FromBMesh(bm)
    parts = []

    def surf(x, th, zc=0.13):
        hit = bvh.ray_cast(Vector((x, 0, zc)), Vector((0, -math.sin(th), math.cos(th))))
        return hit[0], hit[1]

    def lift(pts, offs):
        ups = []
        for i, q in enumerate(pts):
            loc, nor, _, _ = bvh.find_nearest(q)
            if (q - loc).dot(nor) < offs[i]:
                pts[i] = loc + nor * offs[i]
            ups.append(nor.copy())
        for _ in range(3):
            ups = [(ups[max(i - 1, 0)] + 2 * ups[i] + ups[min(i + 1, len(ups) - 1)]).normalized() for i in range(len(ups))]
        return pts, ups

    # piping round both end panels
    for loop in seam_loops:
        ups = [Vector((0, (q.y), (q.z - CZ))).normalized() for q in loop]
        parts.append(sweep(loop, ups, circle_section(0.0042, 5), 1, closed=True))
    # zip along the top, with pull
    zp = [surf(-0.21 + 0.42 * i / 39, 0.0)[0] for i in range(40)]
    zp, zu = lift(zp, [0.0011] * 40)
    parts.append(sweep(zp, zu, circle_section(0.0036, 6, sy=0.45), 1))
    loc, nor = surf(0.17, 0.0)
    parts.append(rbox((0.021, 0.013, 0.0065), 0.0025, 0.012, frame(loc + nor * 0.0042, nor, (1, 0, 0)), 2, nr=2))
    loc2, nor2 = surf(0.196, 0.06)
    M = frame(loc2 + nor2 * 0.0035, nor2, (1, 0.12, 0)) @ Matrix.Rotation(-0.08, 4, "Y")
    parts.append(rbox((0.03, 0.011, 0.0024), 0.001, 0.03, M, 2))
    # two grab handles (front and back), flopped over toward the top
    for s in (1, -1):
        hp, offs = [], []
        for i in range(22):
            t = i / 21
            th = s * (math.radians(52) - math.radians(24) * math.sin(math.pi * t))
            lc, nr = surf(-0.085 + 0.17 * t, th)
            hp.append(lc + nr * (0.03 * math.sin(math.pi * t) ** 1.3))
            offs.append(0.0015 + 0.03 * math.sin(math.pi * t) ** 1.3)
        hp, hu = lift(hp, offs)
        parts.append(sweep(hp, hu, strap_section(0.030, 0.0035), 0))
        for t in (0.0, 1.0):
            th = s * math.radians(52)
            lc, nr = surf(-0.085 + 0.17 * t, th)
            parts.append(rbox((0.042, 0.036, 0.004), 0.0015, 0.04, frame(lc + nr * 0.0012, nr, (1, 0, 0)), 0))
    # D-rings, clips and the shoulder strap draped across the top and down the front
    clips = []
    for sg in (-1, 1):
        hit = bvh.ray_cast(Vector((0, 0, 0.205)), Vector((sg, 0, 0)))
        lc, nr = hit[0], hit[1]
        parts.append(rbox((0.004, 0.03, 0.026), 0.0015, 0.04, frame(lc + nr * 0.0012, nr, (0, 0, 1)), 0))
        ring_c = lc + nr * 0.0075
        parts.append(torus(0.0105, 0.0022, frame(ring_c, (0, 1, 0), (sg, 0, 0)), 2, seg=12))
        clip_c = lc + nr * 0.022 + Vector((0, 0, 0.012))
        clips.append((sg, clip_c, nr))
    ctrl = []
    sgL, cL, nL = clips[0]
    sgR, cR, nR = clips[1]
    ctrl.append(cL + Vector((0, 0, 0.018)))
    ctrl.append(bvh.ray_cast(Vector((-0.15, 0, 0.14)), Vector((-1, 0, 0.9)).normalized())[0] + Vector((-0.006, 0, 0.006)))
    for i in range(24):
        t = i / 23
        lc, nr = surf(-HX + 0.05 + (2 * HX - 0.10) * t, math.radians(112) * math.sin(math.pi * t) ** 0.8)
        ctrl.append(lc + nr * 0.006)
    ctrl.append(bvh.ray_cast(Vector((0.15, 0, 0.14)), Vector((1, 0, 0.9)).normalized())[0] + Vector((0.006, 0, 0.006)))
    ctrl.append(cR + Vector((0, 0, 0.018)))
    NS = 70
    sp = catmull(ctrl, NS)
    pad = lambda i: math.exp(-((i / (NS - 1) - 0.5) / 0.075) ** 2)
    sp, su = lift(sp, [0.0022 + 0.0013 * (1 + 1.2 * pad(i)) for i in range(NS)])
    sp[0], sp[-1] = ctrl[0], ctrl[-1]
    parts.append(sweep(sp, su, strap_section(0.036, 0.0026), 0, scale=lambda i: (1 + 0.6 * pad(i), 1 + 1.2 * pad(i))))
    for (sg, cc, nr), end in ((clips[0], sp[0]), (clips[1], sp[-1])):
        axis = (end - cc).normalized()
        M = frame(cc + axis * 0.004, nr, axis)
        M = frame(cc + axis * 0.004, axis.cross(nr).cross(axis), axis)
        parts.append(rbox((0.034, 0.014, 0.008), 0.003, 0.03, M, 2))
        parts.append(torus(0.0075, 0.0019, frame(cc - axis * 0.009, nr, axis), 2, seg=12))
    for p in parts:
        merge(bm, p)
    return finish(bm, "KitBag", ["BagNavy", "BagTrim", "BagHardware"])


# ---------------------------------------------------------------- build
objs = {}
for fn in (towel_folded, towel_draped, bottle, kit_bag):
    ob, _ = fn()
    objs[ob.name] = ob


def uv_project(ob):
    me = ob.data
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name="UVMap")
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.scene.objects:
        o.select_set(o == ob)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004)
    bpy.ops.object.mode_set(mode="OBJECT")


for ob in objs.values():
    uv_project(ob)

for name, ob in sorted(objs.items()):
    me = ob.data
    me.calc_loop_triangles()
    co = [v.co for v in me.vertices]
    lo = Vector((min(c[i] for c in co) for i in range(3)))
    hi = Vector((max(c[i] for c in co) for i in range(3)))
    d = hi - lo
    print(f"OBJ {name:12s} tris={len(me.loop_triangles):5d}  size=({d.x:.3f}, {d.y:.3f}, {d.z:.3f})  "
          f"min=({lo.x:.3f},{lo.y:.3f},{lo.z:.3f})  mats={[m.name for m in me.materials]}  uv={[u.name for u in me.uv_layers]}")

if os.environ.get("PREVIEW", "1") == "1":
    layout = {"TowelDraped": (-0.95, 0.0), "TowelFolded": (-0.5, 0.05), "KitBag": (0.05, 0.0), "Bottle": (0.48, -0.05)}
    for n, (x, y) in layout.items():
        objs[n].location = (x, y, 0)
    extra = []
    sh = objs["TowelDraped"]
    # a stand-in bench under the draped towel and a floor (preview only)
    bpy.ops.mesh.primitive_cube_add(size=1)
    bench = bpy.context.active_object
    bench.dimensions = (0.42, 0.3, DRAPE_EDGE.z)
    bench.data.materials.append(material("BenchPreview", srgb("#6b5a45"), 0.0, 0.6))
    bench.location = (-0.95, DRAPE_EDGE.y + 0.15 - 0.002, DRAPE_EDGE.z / 2)
    bpy.ops.mesh.primitive_plane_add(size=1)
    floor = bpy.context.active_object
    floor.dimensions = (1.75, 0.6, 1)
    floor.location = (-0.25, 0.05, 0)
    floor.data.materials.append(material("FloorPreview", srgb("#5d636d"), 0.0, 0.8))
    extra = [bench, floor]
    bpy.context.view_layer.update()
    preview(os.path.join(OUTD, "clutter_preview.png"), size=900, elev=24, azim=10, dist_scale=1.55)
    for o in extra:
        bpy.data.objects.remove(o)
    for ob in objs.values():
        ob.location = (0, 0, 0)

if os.environ.get("EXPORT", "1") == "1":
    export_glb(os.path.join(OUTD, "clutter.glb"), texcoords=True)
