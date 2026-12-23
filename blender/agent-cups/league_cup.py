"""The League Cup (Mappin & Webb): an open three-handled silver cup with a thick rolled rim,
a slightly tapering upper drum, a rope-moulded waist, a bulbous gadrooned lower bowl and a
short moulded foot, on a round black plinth. Long white satin streamers can hang from the
handles and pool round the plinth (RIBBONS=1), but they read as drips and white streaks at
the bench's distance, so the room's cup has none (round 9). HANDLE_K thickens the handles
(1.7 by default: at 3-4 mm they read as wire).
Origin at the bottom centre of the plinth; front faces Blender -Y."""
import sys, os, math
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from cuplib import *
from mathutils import Vector, Matrix

reset()
silver = material("Silver", srgb("#eceff4"), 1.0, 0.17)
plinth_m = material("Plinth", srgb("#111318"), 0.0, 0.42)
white_m = material("RibbonWhite", srgb("#f5f7fb"), 0.0, 0.45)
silver.use_backface_culling = True    # closed / outward-facing meshes: export single-sided
plinth_m.use_backface_culling = True
white_m.use_backface_culling = False  # the streamers are single sheets: export double-sided

Z0 = 0.04   # the cup stands on the plinth
RIBBONS = os.environ.get("RIBBONS", "0") == "1"
HANDLE_K = float(os.environ.get("HANDLE_K", "1.7"))


def revolve(profile, segs, name, mat, disp=None, z0=0.0, sharp=None):
    """Spin an (r, z) profile round Z. The profile runs bottom -> outside -> top -> inside,
    which makes the faces point out of the solid. disp(r, z, theta) -> extra radius."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        ring = []
        for j in range(segs):
            th = math.tau * j / segs
            rr = r + (disp(r, z, th) if (disp and r > 0) else 0.0)
            ring.append(bm.verts.new((rr * math.cos(th), rr * math.sin(th), z + z0)))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(segs):
            k = (j + 1) % segs
            bm.faces.new((r0[j], r0[k], r1[k], r1[j]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
    ob = obj_from_bmesh(bm, name, mat)
    sharp_by_angle(ob, sharp or 38)
    return ob


def smoothstep(a, b, x):
    x = min(max((x - a) / (b - a), 0.0), 1.0)
    return x * x * (3 - 2 * x)


# --- plinth: a slightly tapered black drum with a small foot band and a rounded top edge
plinth = revolve([
    (0.0, 0.0), (0.0738, 0.0), (0.0750, 0.0012), (0.0750, 0.0050), (0.0732, 0.0062),
    (0.0712, 0.0072), (0.0702, 0.0360), (0.0697, 0.0386), (0.0680, 0.0398), (0.0655, 0.0400),
    (0.0, 0.0400),
], 48, "Plinth", plinth_m, sharp=40)

# --- foot: moulded rim, domed foot, short stem and a collar
foot = revolve([
    (0.0, 0.0), (0.0432, 0.0), (0.0446, 0.0013), (0.0446, 0.0046), (0.0426, 0.0062),
    (0.0372, 0.0090), (0.0300, 0.0140), (0.0228, 0.0205), (0.0180, 0.0270), (0.0154, 0.0335),
    (0.0160, 0.0372), (0.0198, 0.0396), (0.0206, 0.0420), (0.0186, 0.0442), (0.0166, 0.0455),
    (0.0, 0.0455),
], 48, "Foot", silver, z0=Z0)

# --- lower bowl: bulbous, with 16 gadroons (lobes) that fade out top and bottom
LOBES = 16


def gadroon(r, z, th):
    """Alternate tall and short lobes, like chased acanthus leaves; a tall crest faces the front."""
    p = th + math.pi / 2
    tall = 0.0031 * math.sin(math.pi * smoothstep(0.050, 0.121, z)) ** 2
    short = 0.0026 * math.sin(math.pi * smoothstep(0.050, 0.104, z)) ** 2
    mix = 0.5 + 0.5 * math.cos(LOBES / 2 * p)
    return math.cos(LOBES * p) * (tall * mix + short * (1 - mix))


lower = revolve([
    (0.0, 0.0440), (0.0172, 0.0440), (0.0188, 0.0470), (0.0268, 0.0508), (0.0382, 0.0570),
    (0.0495, 0.0655), (0.0590, 0.0765), (0.0652, 0.0880), (0.0676, 0.0995), (0.0664, 0.1095),
    (0.0626, 0.1185), (0.0585, 0.1262), (0.0, 0.1262),
], 96, "LowerBowl", silver, disp=gadroon, z0=Z0, sharp=50)

# --- upper body: a drum tapering slightly wider to the mouth, a thick rolled rim, and the
# hollow inside down to a floor (open at the bottom ring, which the rope band hides)
upper = revolve([
    (0.0578, 0.1262), (0.0582, 0.1320), (0.0595, 0.1650), (0.0610, 0.1950), (0.0620, 0.2150),
    # rolled rim
    (0.0630, 0.2184), (0.0652, 0.2193), (0.0673, 0.2205), (0.0686, 0.2227), (0.0687, 0.2253),
    (0.0675, 0.2274), (0.0652, 0.2285), (0.0627, 0.2284), (0.0607, 0.2271), (0.0598, 0.2248),
    # inside wall and floor
    (0.0593, 0.2190), (0.0576, 0.1700), (0.0560, 0.1480), (0.0520, 0.1385), (0.0410, 0.1338),
    (0.0210, 0.1318), (0.0, 0.1314),
], 48, "UpperBody", silver, z0=Z0, sharp=50)


def body_r(t):
    """Outer radius of the upper drum at height t above the foot."""
    pts = [(0.1262, 0.0578), (0.1320, 0.0582), (0.1650, 0.0595), (0.1950, 0.0610), (0.2150, 0.0620)]
    for (t0, r0), (t1, r1) in zip(pts, pts[1:]):
        if t0 <= t <= t1:
            return r0 + (r1 - r0) * (t - t0) / (t1 - t0)
    return pts[-1][1]


# --- rope moulding at the waist, over the joint of bowl and drum
TW, RT = 0.1262, 0.0031
ROPE_PSI = (-112, -55, 0, 55, 112)
rope_prof = [(0.0579 + RT * math.cos(math.radians(p)), TW + RT * math.sin(math.radians(p))) for p in ROPE_PSI]


def rope(r, z, th):
    """Diagonal strands: the bumps shift round the band from bottom to top."""
    j = min(range(5), key=lambda i: abs(rope_prof[i][1] - z))
    if j in (0, 4):
        return 0.0
    return 0.00045 * math.cos(24 * th + 2 * math.radians(ROPE_PSI[j]))


rope_band = revolve(rope_prof, 96, "Rope", silver, disp=rope, z0=Z0, sharp=80)

# --- chased band of embossed bosses under the rim
band_z = [0.1985, 0.2010, 0.2058, 0.2106, 0.2131]
band_out = [-0.0006, 0.0008, 0.0012, 0.0008, -0.0006]
band_amp = [0.0, 0.00055, 0.0008, 0.00055, 0.0]
band_prof = [(body_r(z) + o, z) for z, o in zip(band_z, band_out)]


def chase(r, z, th):
    j = min(range(5), key=lambda i: abs(band_z[i] - z))
    return band_amp[j] * math.cos(24 * (th + math.pi / 2))


chased = revolve(band_prof, 96, "ChasedBand", silver, disp=chase, z0=Z0, sharp=70)

# --- three loop handles, from the rolled rim out and down into the drum
EAR = [  # (radial, height above the foot, half-thickness in plane, half-width across)
    (0.0640, 0.2235, 0.0032, 0.0038),  # buried in the rolled rim
    (0.0730, 0.2268, 0.0032, 0.0038),
    (0.0825, 0.2270, 0.0034, 0.0040),
    (0.0905, 0.2222, 0.0036, 0.0042),
    (0.0958, 0.2130, 0.0037, 0.0044),
    (0.0975, 0.2010, 0.0037, 0.0044),
    (0.0950, 0.1895, 0.0036, 0.0042),
    (0.0885, 0.1800, 0.0034, 0.0040),
    (0.0795, 0.1742, 0.0033, 0.0039),
    (0.0700, 0.1716, 0.0032, 0.0038),
    (0.0640, 0.1716, 0.0032, 0.0038),
    (0.0587, 0.1720, 0.0032, 0.0038),  # ends inside the drum wall
]
EAR = [(r, z, a * HANDLE_K, b * (1 + (HANDLE_K - 1) * 0.7)) for r, z, a, b in EAR]
ANGLES = (-90, 30, 150)
handles = []
for i, deg in enumerate(ANGLES):
    th = math.radians(deg)
    handles.append(sweep(EAR, (0, 0, Z0), (math.cos(th), math.sin(th), 0), (0, 0, 1),
                         sides=10, samples=3, name=f"Handle{i}", mat=silver))

# ------------------------------------------------------------------ streamers
tie = max(catmull(EAR, 3), key=lambda p: p[0])
HS, HZ, HA, HB = tie[0], tie[1] + Z0, tie[2], tie[3]   # tie point on each handle
print("TIE radial", round(HS, 4), "z", round(HZ, 4))
HW = 0.009          # streamer half-width (18 mm satin)
R0 = HS + HA + 0.0018   # first streamer layer, just outside the handle
LAYER = 0.0015


def frame(deg):
    th = math.radians(deg)
    return Vector((math.cos(th), math.sin(th), 0)), Vector((math.sin(th), -math.cos(th), 0))


def ribbon(ctrl, name, seed=0, notch=0.012, step=0.005, gather=0.03, cup=0.0009,
           sway=0.0038, ripple=0.0022):
    """A streamer along a Catmull-Rom path. ctrl: (x, y, z, wx, wy, wz) with a width-direction
    hint at each point. Gathered narrow at the knot, V-cut (swallowtail) at the far end."""
    dense = catmull(ctrl, 14)
    P = [Vector(d[:3]) for d in dense]
    Wh = [Vector(d[3:]) for d in dense]
    cum = [0.0]
    for a, b in zip(P, P[1:]):
        cum.append(cum[-1] + (b - a).length)
    L = cum[-1]

    def at(sl):
        sl = min(max(sl, 0.0), L)
        lo, hi = 0, len(cum) - 1
        while hi - lo > 1:
            mid = (lo + hi) // 2
            if cum[mid] <= sl:
                lo = mid
            else:
                hi = mid
        f = (sl - cum[lo]) / max(cum[hi] - cum[lo], 1e-9)
        p = P[lo].lerp(P[hi], f)
        T = (P[min(hi + 1, len(P) - 1)] - P[max(lo - 1, 0)]).normalized()
        w = Wh[lo].lerp(Wh[hi], f)
        w = (w - T * w.dot(T)).normalized()
        return p, T, w

    rows = max(10, int(L / step))
    bm = bmesh.new()
    grid = []
    ph = [1.7 * seed + 0.4, 2.3 * seed + 1.1, 1.3 * seed + 2.0]
    for i in range(rows + 1):
        row = []
        for wj in (-1.0, 0.0, 1.0):
            sl = (i / rows) * (L - notch * (1 - abs(wj)))
            p, T, w = at(sl)
            N = T.cross(w).normalized()
            # a soft S-sway across the width and a ripple through the face, only on the
            # free hanging stretch (not where the streamers overlap under the knot, nor
            # where they land)
            env = smoothstep(0.172, 0.140, p.z) * smoothstep(0.012, 0.035, p.z)
            p = p + w * (sway * env * math.sin(math.tau * sl / 0.13 + ph[0])) \
                  + N * (ripple * env * math.sin(math.tau * sl / 0.075 + ph[1]))
            hw = 0.0033 + (HW - 0.0033) * smoothstep(0.0, gather, sl)
            v = p + w * (wj * hw)
            if wj == 0.0 and cup:  # the satin bows one way, then the other, down its length
                v = v + N * (cup * smoothstep(0.03, 0.06, p.z) * math.sin(math.tau * sl / 0.048 + ph[2]))
            row.append(bm.verts.new(v))
        grid.append(row)
    for r0, r1 in zip(grid, grid[1:]):
        for j in range(2):
            bm.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j]))
    ob = obj_from_bmesh(bm, name, white_m)
    print("RIBBON", name, "length", round(L, 3), "rows", rows)
    return ob


def wrap(deg, name):
    """The ribbon knot: a band round the handle with the streamer tops tucked under it."""
    u, w = frame(deg)
    c = u * (HS + 0.0028)
    ra, rb = HA + 0.0044, HB + 0.0046

    def P(t):
        return Vector((0, 0, HZ)) + c + u * (ra * math.cos(math.tau * t)) + w * (rb * math.sin(math.tau * t))
    n = 18
    bm = bmesh.new()
    rings = []
    for i in range(n):
        p = P(i / n)
        rings.append((bm.verts.new(p - Vector((0, 0, 0.0052))), bm.verts.new(p + Vector((0, 0, 0.0052)))))
    for i in range(n):
        a, b = rings[i], rings[(i + 1) % n]
        bm.faces.new((a[0], b[0], b[1], a[1]))
    return obj_from_bmesh(bm, name, white_m)


def top3(deg, k, q1, q2, q3):
    """The first stretch below a knot: flat, on its own layer, fanning along the handle's
    tangent (q, metres) so neighbouring streamers never touch while they overlap."""
    u, w = frame(deg)
    s = R0 + LAYER * k
    out = []
    for q, z in ((0.0, HZ + 0.003), (q1, HZ - 0.010), (q2, 0.205), (q3, 0.170)):
        p = u * s + w * q + Vector((0, 0, z))
        out.append((p.x, p.y, p.z, w.x, w.y, w.z))
    return out


def ang(deg):
    a = math.radians(deg)
    return (math.cos(a), math.sin(a), 0.0)


streamers = []
wraps = [wrap(d, f"Knot{i}") for i, d in enumerate(ANGLES)]

# front handle (frame w = -X): A2 behind, A1 and A3 on outer layers
# A2: down the middle with a half twist (edge-on over the bowl), lands in front and curls
streamers.append(ribbon(top3(-90, 0, 0.0, -0.002, -0.004) + [
    (0.006, -0.1065, 0.135, *ang(-150)), (0.007, -0.108, 0.100, *ang(-110)),
    (0.006, -0.105, 0.065, *ang(-60)), (0.005, -0.102, 0.035, *ang(-10)),
    (0.005, -0.1005, 0.012, *ang(0)), (0.005, -0.1045, 0.0025, *ang(0)),
    (0.005, -0.1105, 0.0025, *ang(0)), (0.005, -0.1160, 0.0058, *ang(0)),
    (0.005, -0.1168, 0.0115, *ang(0)), (0.005, -0.1128, 0.0145, *ang(0)),
    (0.005, -0.1092, 0.0122, *ang(0)),
], "StreamerA2", seed=1))
# A1: fans left, twists, lands and runs round the left front of the plinth, then curls
streamers.append(ribbon(top3(-90, 1, 0.001, 0.010, 0.028) + [
    (-0.040, -0.1085, 0.135, *ang(-155)), (-0.046, -0.1095, 0.100, *ang(-110)),
    (-0.051, -0.106, 0.065, *ang(-70)), (-0.049, -0.102, 0.035, *ang(-85)),
    (-0.047, -0.100, 0.012, *ang(-95)), (-0.056, -0.099, 0.0025, *ang(-95)),
    (-0.072, -0.095, 0.0025, *ang(-105)), (-0.088, -0.086, 0.0025, *ang(-120)),
    (-0.100, -0.073, 0.0030, *ang(-135)), (-0.1045, -0.0685, 0.0058, *ang(-135)),
    (-0.1070, -0.066, 0.0110, *ang(-135)), (-0.1035, -0.0695, 0.0145, *ang(-135)),
    (-0.0995, -0.0735, 0.0126, *ang(-135)),
], "StreamerA1", seed=2))
# A3: fans right, twists the other way, lands and lies flat round the right front
streamers.append(ribbon(top3(-90, 2, -0.001, -0.011, -0.029) + [
    (0.041, -0.1095, 0.135, *ang(155)), (0.046, -0.108, 0.100, *ang(115)),
    (0.050, -0.105, 0.065, *ang(75)), (0.049, -0.1015, 0.035, *ang(90)),
    (0.048, -0.100, 0.012, *ang(96)), (0.057, -0.099, 0.0025, *ang(96)),
    (0.073, -0.0945, 0.0025, *ang(105)), (0.088, -0.085, 0.0025, *ang(118)),
    (0.099, -0.072, 0.0025, *ang(130)), (0.1055, -0.0605, 0.0030, *ang(140)),
    (0.1085, -0.0553, 0.0058, *ang(140)), (0.1100, -0.0527, 0.0110, *ang(140)),
    (0.1082, -0.0558, 0.0145, *ang(140)), (0.1058, -0.0597, 0.0126, *ang(140)),
], "StreamerA3", seed=3))

# right back handle (30 deg): B1 fans forward and runs toward the front on the floor,
# B2 fans back and curls behind
streamers.append(ribbon(top3(30, 1, 0.0, 0.008, 0.020) + [
    (0.1060, 0.0300, 0.135, *ang(-25)), (0.1100, 0.0230, 0.100, *ang(40)),
    (0.1110, 0.0200, 0.065, *ang(100)), (0.1125, 0.0170, 0.035, *ang(55)),
    (0.1130, 0.0150, 0.012, *ang(10)), (0.1145, 0.006, 0.0025, *ang(10)),
    (0.117, -0.010, 0.0025, *ang(3)), (0.1170, -0.0295, 0.0030, *ang(-6)),
    (0.1164, -0.0355, 0.0058, *ang(-6)), (0.1161, -0.0388, 0.0110, *ang(-6)),
    (0.1165, -0.0350, 0.0145, *ang(-6)), (0.1170, -0.0306, 0.0126, *ang(-6)),
], "StreamerB1", seed=4))
streamers.append(ribbon(top3(30, 2, 0.0, -0.009, -0.022) + [
    (0.0760, 0.0775, 0.135, *ang(-20)), (0.0725, 0.0800, 0.100, *ang(20)),
    (0.0710, 0.0815, 0.065, *ang(60)), (0.0700, 0.0825, 0.035, *ang(70)),
    (0.0690, 0.0830, 0.012, *ang(50)), (0.063, 0.088, 0.0025, *ang(50)),
    (0.050, 0.098, 0.0025, *ang(58)), (0.034, 0.106, 0.0025, *ang(70)),
    (0.022, 0.110, 0.0030, *ang(78)), (0.015, 0.1115, 0.0060, *ang(78)),
    (0.0115, 0.112, 0.0115, *ang(78)), (0.0155, 0.111, 0.0148, *ang(78)),
    (0.0205, 0.110, 0.0128, *ang(78)),
], "StreamerB2", seed=5))


# left back handle (150 deg): a mirror of the right, varied (C1 curls, C2 lies flat)
def mirror(ctrl):
    return [(-x, y, z, -wx, wy, wz) for x, y, z, wx, wy, wz in ctrl]


streamers.append(ribbon(mirror(top3(30, 1, 0.0, 0.008, 0.019)) + [
    (-0.1055, 0.0305, 0.135, *ang(-150)), (-0.1085, 0.0245, 0.100, *ang(150)),
    (-0.1110, 0.0205, 0.065, *ang(95)), (-0.1120, 0.0175, 0.035, *ang(135)),
    (-0.1125, 0.0160, 0.012, *ang(170)), (-0.1140, 0.007, 0.0025, *ang(170)),
    (-0.1165, -0.009, 0.0025, *ang(177)), (-0.1165, -0.024, 0.0025, *ang(-175)),
    (-0.1145, -0.037, 0.0030, *ang(-168)), (-0.1135, -0.043, 0.0060, *ang(-168)),
    (-0.1130, -0.046, 0.0112, *ang(-168)), (-0.1140, -0.042, 0.0146, *ang(-168)),
    (-0.1150, -0.037, 0.0126, *ang(-168)),
], "StreamerC1", seed=6))
streamers.append(ribbon(mirror(top3(30, 2, 0.0, -0.009, -0.021)) + [
    (-0.0760, 0.0775, 0.135, *ang(-160)), (-0.0730, 0.0795, 0.100, *ang(170)),
    (-0.0710, 0.0812, 0.065, *ang(135)), (-0.0700, 0.0822, 0.035, *ang(125)),
    (-0.0695, 0.0827, 0.012, *ang(130)), (-0.0635, 0.0875, 0.0025, *ang(130)),
    (-0.0505, 0.0975, 0.0025, *ang(122)), (-0.0360, 0.1050, 0.0030, *ang(117)),
    (-0.0307, 0.1078, 0.0058, *ang(117)), (-0.0280, 0.1092, 0.0110, *ang(117)),
    (-0.0316, 0.1073, 0.0145, *ang(117)), (-0.0356, 0.1052, 0.0126, *ang(117)),
], "StreamerC2", seed=7))

# ------------------------------------------------------------------ checks
from mathutils.bvhtree import BVHTree
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
parts = streamers + wraps
solids = [plinth, foot, lower, upper, rope_band, chased] + handles
trees = {o.name: BVHTree.FromObject(o, dg) for o in parts + solids}
for i, a in enumerate(parts):
    for b in parts[i + 1:] + solids:
        n = len(trees[a.name].overlap(trees[b.name]))
        if n:
            print("OVERLAP", a.name, b.name, n)
print("OVERLAP check done")
for o in parts:
    bad = []
    for v in o.data.vertices:
        p = o.matrix_world @ v.co
        rho = math.hypot(p.x, p.y)
        if p.z < 0.0008 or rho > 0.16 or (p.z < 0.08 and p.y < -0.12):
            bad.append((round(p.x, 4), round(p.y, 4), round(p.z, 4)))
    if bad:
        print("LIMITS", o.name, len(bad), bad[:4])
print("LIMITS check done")
for o in [plinth, foot, lower] + handles:  # closed solids: outward normals give +volume
    me = o.data
    me.calc_loop_triangles()
    vol = sum(me.vertices[t.vertices[0]].co.dot(me.vertices[t.vertices[1]].co.cross(me.vertices[t.vertices[2]].co)) for t in me.loop_triangles) / 6
    print("VOLUME", o.name, "%.3e" % vol)

join([foot, lower, upper, rope_band, chased] + handles, "LeagueCup")
if RIBBONS:
    join(streamers + wraps, "Ribbons")
else:
    for o in streamers + wraps:
        bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.update()
report()
tag = os.environ.get("TAG", "league")
renders(tag, [("_front", 8, 0), ("_34", 18, 35), ("_side", 6, 90)])
if os.environ.get("CLOSE") == "1" and os.environ.get("RENDER", "1") == "1":
    preview(os.path.join(OUT_DIR, f"{tag}_close.png"), elev=14, azim=20, dist_scale=0.6, target=Vector((0, 0, 0.17)))
    preview(os.path.join(OUT_DIR, f"{tag}_top.png"), elev=60, azim=0, dist_scale=1.35)
if os.environ.get("EXPORT"):
    export_glb(os.environ["EXPORT"])
