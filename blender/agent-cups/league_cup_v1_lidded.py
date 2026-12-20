"""Ledley King's League Cup: the three-handled silver loving cup with a domed lid and
finial, on a round black plinth, with navy and white winners' ribbons tied to the front
handle. Origin at the bottom centre of the plinth; front faces Blender -Y."""
import sys, os, math
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from cuplib import *
from mathutils import Vector, Matrix

reset()
silver = material("Silver", srgb("#eceff4"), 1.0, 0.13)
plinth_m = material("Plinth", srgb("#111318"), 0.0, 0.42)
navy_m = material("RibbonNavy", srgb("#132257"), 0.0, 0.42)
white_m = material("RibbonWhite", srgb("#f5f7fb"), 0.0, 0.42)
for m in (silver, plinth_m, navy_m, white_m):
    m.use_backface_culling = True  # every mesh is closed, so export single-sided

Z0 = 0.04  # the cup stands on the plinth
SEG = 48

# --- plinth: a slightly tapered black drum with a small foot band and a rounded top edge
plinth = lathe([
    (0.0, 0.0), (0.0738, 0.0), (0.0750, 0.0012), (0.0750, 0.0050), (0.0732, 0.0062),
    (0.0712, 0.0072), (0.0702, 0.0360), (0.0697, 0.0386), (0.0680, 0.0398), (0.0655, 0.0400),
    (0.0, 0.0400),
], "Plinth", plinth_m, segments=SEG)
sharp_by_angle(plinth, 40)

# --- body: turned foot, stem with a knop, collar, full rounded bowl, moulded rim band
body_profile = [
    # foot rim
    (0.0, 0.0), (0.0505, 0.0), (0.0525, 0.0015), (0.0525, 0.0055), (0.0505, 0.0072), (0.0468, 0.0080),
    # domed foot rising to the stem
    (0.0430, 0.0105), (0.0355, 0.0150), (0.0275, 0.0205), (0.0205, 0.0270), (0.0158, 0.0345),
    (0.0128, 0.0420), (0.0118, 0.0470),
    # knop
    (0.0128, 0.0500), (0.0165, 0.0528), (0.0180, 0.0555), (0.0165, 0.0582), (0.0128, 0.0608), (0.0120, 0.0635),
    # collar under the bowl
    (0.0138, 0.0660), (0.0178, 0.0682), (0.0178, 0.0705), (0.0158, 0.0720),
    # bowl
    (0.0215, 0.0740), (0.0320, 0.0778), (0.0420, 0.0840), (0.0505, 0.0925), (0.0570, 0.1030),
    (0.0614, 0.1150), (0.0639, 0.1280), (0.0645, 0.1410), (0.0634, 0.1520), (0.0614, 0.1610),
    # moulded rim band
    (0.0618, 0.1645), (0.0655, 0.1665), (0.0669, 0.1693), (0.0669, 0.1725), (0.0656, 0.1749),
    (0.0630, 0.1760), (0.0600, 0.1760), (0.0, 0.1752),
]
body = lathe([(r, z + Z0) for r, z in body_profile], "Body", silver, segments=SEG)
sharp_by_angle(body, 38)

# --- lid: a bead flange sitting in the rim (a fine seam), the dome, a neck and an urn finial
lid_profile = [
    (0.0, 0.1762), (0.0605, 0.1762), (0.0628, 0.1772), (0.0640, 0.1790), (0.0632, 0.1808),
    (0.0606, 0.1815), (0.0596, 0.1830), (0.0590, 0.1856), (0.0568, 0.1880),
    # the dome
    (0.0535, 0.1910), (0.0475, 0.1955), (0.0395, 0.1997), (0.0305, 0.2030), (0.0215, 0.2054),
    (0.0145, 0.2072),
    # neck and collar
    (0.0098, 0.2094), (0.0088, 0.2122), (0.0113, 0.2138), (0.0118, 0.2154), (0.0090, 0.2168),
    # bud finial with a little point
    (0.0101, 0.2184), (0.0127, 0.2216), (0.0128, 0.2248), (0.0106, 0.2280), (0.0068, 0.2304),
    (0.0032, 0.2320), (0.0016, 0.2346), (0.0, 0.2366),
]
lid = lathe([(r, z + Z0) for r, z in lid_profile], "Lid", silver, segments=SEG)
sharp_by_angle(lid, 38)

# --- three ear handles: from just under the rim, out, and down into the lower bowl
EAR = [  # (radial, height above the foot, half-thickness in plane, half-width across)
    (0.0520, 0.1575, 0.0040, 0.0047),  # buried in the bowl under the rim band
    (0.0640, 0.1640, 0.0038, 0.0045),
    (0.0735, 0.1730, 0.0042, 0.0049),  # rising above the rim like a swan neck
    (0.0830, 0.1790, 0.0046, 0.0053),
    (0.0930, 0.1800, 0.0049, 0.0056),
    (0.1015, 0.1750, 0.0051, 0.0059),
    (0.1070, 0.1640, 0.0052, 0.0060),
    (0.1090, 0.1495, 0.0052, 0.0060),
    (0.1072, 0.1340, 0.0050, 0.0057),
    (0.1022, 0.1185, 0.0047, 0.0054),
    (0.0945, 0.1045, 0.0044, 0.0050),
    (0.0848, 0.0930, 0.0041, 0.0046),
    (0.0735, 0.0845, 0.0038, 0.0043),
    (0.0615, 0.0795, 0.0037, 0.0042),
    (0.0495, 0.0780, 0.0038, 0.0043),
    (0.0300, 0.0815, 0.0040, 0.0045),  # buried in the underside of the bowl
]
handles = []
for i, deg in enumerate((-90, 30, 150)):
    th = math.radians(deg)
    handles.append(sweep(EAR, (0, 0, Z0), (math.cos(th), math.sin(th), 0), (0, 0, 1),
                         sides=10, samples=3, name=f"Handle{i}", mat=silver))

# --- ribbons, tied round the vertical outer part of the front handle
tie = max(catmull(EAR, 3), key=lambda p: p[0])
HS, HZ, HA, HB = tie[0], tie[1] + Z0, tie[2], tie[3]   # handle centre at (0, -HS, HZ)
print("TIE radial", round(HS, 4), "z", round(HZ, 4))


def strip(P, W, hw, rows, cols, name, mat, thick=0.0004, notch=0.0, closed=False, cup=None):
    """A ribbon: centreline P(t), unit width direction W(t), half-width hw(t), t in [0, 1].
    notch > 0 cuts a V (swallowtail) into the t = 1 end, as a fraction of the length.
    cup(t) bows the middle of the ribbon out along its face normal (soft fabric curl)."""
    bm = bmesh.new()
    ws = [-1 + 2 * j / cols for j in range(cols + 1)]
    nrow = rows if closed else rows + 1
    grid = []
    for i in range(nrow):
        row = []
        for w in ws:
            t = i / rows
            if notch:
                t *= 1 - notch * (1 - abs(w))
            p = P(t) + W(t) * (w * hw(t))
            if cup:
                T = P(min(t + 1e-3, 1.0)) - P(max(t - 1e-3, 0.0))
                p = p + T.cross(W(t)).normalized() * (cup(t) * (1 - w * w))
            row.append(bm.verts.new(p))
        grid.append(row)
    for i in range(rows):
        r0, r1 = grid[i], grid[(i + 1) % nrow]
        for j in range(cols):
            bm.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bmesh(bm, name, mat)
    if thick:
        m = ob.modifiers.new("Solidify", "SOLIDIFY")
        m.thickness = thick
        m.offset = 0.0
        m.use_even_offset = True
        apply_modifiers(ob)
    sharp_by_angle(ob, 55)
    return ob


def smoothstep(a, b, x):
    x = min(max((x - a) / (b - a), 0.0), 1.0)
    return x * x * (3 - 2 * x)


def rot_y(a):
    return Matrix.Rotation(a, 3, "Y")


ribbon = {"navy": [], "white": []}

# the wrap round the handle (navy)
WA, WB = HA + 0.0009, HB + 0.0009
ribbon["navy"].append(strip(
    lambda t: Vector((WB * math.cos(math.tau * t), -HS + WA * math.sin(math.tau * t), HZ)),
    lambda t: Vector((0, 0, 1)), lambda t: 0.0042, 16, 1, "Wrap", navy_m, closed=True))

# the knot and two bow loops sit in front of the wrap
YK = -HS - HA - 0.0067        # knot centre
KZ = HZ + 0.0015
# the knot wraps front-to-back round the pinch of the bow, so the loops leave by its open sides
ribbon["white"].append(strip(
    lambda t: Vector((0, YK + 0.0036 * math.cos(math.tau * t), KZ + 0.0050 * math.sin(math.tau * t))),
    lambda t: Vector((1, 0, 0)), lambda t: 0.0030, 16, 1, "Knot", white_m, closed=True))

AX, AY, GAP = 0.0085, 0.0018, 0.0022
for side, key in ((-1, "navy"), (1, "white")):
    R = rot_y(-side * 0.32)  # outer end of each loop raised a little
    K = Vector((0, YK, KZ))
    def P(t, side=side, R=R, K=K):
        c = math.cos(math.tau * t)
        return K + R @ Vector((side * (GAP + AX * (1 + c)), AY * math.sin(math.tau * t), 0))
    def hw(t):
        f = (1 + math.cos(math.tau * t)) / 2
        return 0.0021 + 0.0032 * f ** 0.7
    Wv = R @ Vector((0, 0, 1))
    ribbon[key].append(strip(P, lambda t, Wv=Wv: Wv, hw, 20, 1, f"Loop_{key}", navy_m if key == "navy" else white_m, closed=True))

# the tails: side by side, gathered under the knot, fanning slightly, with V-cut ends
Y0 = -HS - HA - 0.0019        # between the wrap and the bow loops
for side, key, L in ((-1, "navy", 0.116), (1, "white", 0.109)):
    def P(t, side=side, L=L):
        g = smoothstep(0.0, 0.16, t)
        x = side * (0.0038 + 0.0062 * g + 0.0100 * t + 0.0014 * math.sin(math.pi * 1.6 * t) * g)
        y = Y0 - 0.0022 * math.sin(math.pi * min(t * 1.1, 1.0)) - 0.0008 * t
        z = HZ + 0.0010 - L * t
        return Vector((x, y, z))
    def W(t, side=side):
        a = side * (0.40 * t ** 1.3 + 0.07 * math.sin(math.pi * 2.2 * t))  # a gentle twist
        return Vector((math.cos(a), math.sin(a), 0))
    def hw(t):
        return 0.0034 + 0.0046 * smoothstep(0.0, 0.16, t)
    def cup(t):
        return 0.0011 * smoothstep(0.05, 0.25, t)
    ribbon[key].append(strip(P, W, hw, 18, 4, f"Tail_{key}", navy_m if key == "navy" else white_m,
                             notch=0.06, cup=cup))

# intersection check, part by part (ribbons against each other and the silver and plinth)
from mathutils.bvhtree import BVHTree
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
parts = ribbon["navy"] + ribbon["white"]
solids = [body, lid, plinth] + handles
trees = {o.name: BVHTree.FromObject(o, dg) for o in parts + solids}
for i, a in enumerate(parts):
    for b in parts[i + 1:] + solids:
        n = len(trees[a.name].overlap(trees[b.name]))
        if n:
            print("OVERLAP", a.name, b.name, n)
print("OVERLAP check done")
for o in parts + solids:  # outward normals give a positive signed volume
    me = o.data
    me.calc_loop_triangles()
    vol = sum(me.vertices[t.vertices[0]].co.dot(me.vertices[t.vertices[1]].co.cross(me.vertices[t.vertices[2]].co)) for t in me.loop_triangles) / 6
    print("VOLUME", o.name, "%.3e" % vol)

cup = join([body, lid] + handles, "LeagueCup")
join(ribbon["navy"], "RibbonNavy")
join(ribbon["white"], "RibbonWhite")
bpy.context.view_layer.update()
report()

tag = os.environ.get("TAG", "league")
renders(tag, [("_front", 8, 0), ("_34", 18, 35), ("_side", 6, 90)])
if os.environ.get("CLOSE") == "1" and os.environ.get("RENDER", "1") == "1":
    preview(os.path.join(OUT_DIR, f"{tag}_close.png"), elev=12, azim=25, dist_scale=0.55, target=Vector((0, -0.105, 0.15)))
    preview(os.path.join(OUT_DIR, f"{tag}_top.png"), elev=70, azim=0, dist_scale=1.4)
    preview(os.path.join(OUT_DIR, f"{tag}_low.png"), elev=-6, azim=150, dist_scale=0.9, target=Vector((0, 0, 0.12)))
if os.environ.get("EXPORT"):
    export_glb(os.environ["EXPORT"])
