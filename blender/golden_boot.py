import sys, os, math
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from common import *
from mathutils import Matrix

reset()
L = 0.28           # boot length (heel -> toe along +Y)
SEG = 20           # points per cross-section
CLEAT = os.environ.get("CLEAT") == "1"
gold = GOLD()
if CLEAT:  # a plain boot for the lockers: the site recolours these three materials per player
    upper_m = material("Upper", srgb("#132257"), 0.0, 0.35)
    sole_m = material("Sole", srgb("#f5f7fb"), 0.0, 0.5)
    accent_m = material("Accent", srgb("#f5f7fb"), 0.0, 0.55)
else:
    upper_m = sole_m = accent_m = gold

def width(t):
    # wide through the forefoot and a full, round toe box
    w = 0.07 + 0.03 * math.sin(min(t / 0.62, 1) * math.pi / 2)
    if t > 0.84:
        k = (t - 0.84) / 0.16
        w *= math.sqrt(max(1 - k ** 2.2, 0))
    if t < 0.08:  # round the heel into a cup
        w *= 0.6 + 0.4 * math.sin(t / 0.08 * math.pi / 2)
    return max(w, 0.004)

def height(t):
    # an even upper: heel counter, a gentle instep, a rounded toe box
    keys = [(0.0, 0.066), (0.05, 0.08), (0.16, 0.082), (0.3, 0.074), (0.45, 0.066),
            (0.62, 0.058), (0.78, 0.052), (0.9, 0.046), (0.96, 0.036), (1.0, 0.014)]
    for (t0, h0), (t1, h1) in zip(keys, keys[1:]):
        if t <= t1:
            k = (t - t0) / (t1 - t0)
            k = k * k * (3 - 2 * k)
            return h0 + (h1 - h0) * k
    return keys[-1][1]

def spring(t):
    """The sole curves up at the toe (and a touch at the heel)."""
    return 0.016 * max(t - 0.68, 0) ** 2 / 0.1 + 0.004 * max(0.1 - t, 0) / 0.1

def ring(t):
    w, h = width(t), height(t)
    pts = []
    for i in range(SEG):
        a = -math.pi / 2 + i / SEG * math.tau  # start at the bottom centre
        c, s = math.cos(a), math.sin(a)
        p = 0.55 if s < 0 else 0.9               # squarer at the sole, rounder on top
        x = (w / 2) * math.copysign(abs(c) ** p, c)
        if s > 0:  # the upper wraps in over the foot: narrower at the top
            x *= 1 - 0.38 * s
        z = (h / 2) + (h / 2) * math.copysign(abs(s) ** p, s) + spring(t)
        pts.append((x, t * L, z))
    return pts

ts = [0.0, 0.008, 0.02, 0.038, 0.06] + [0.08 + i * (0.86 - 0.08) / 16 for i in range(17)] + [0.9, 0.94, 0.97, 0.99]
bm = bmesh.new()
rings = [[bm.verts.new(p) for p in ring(t)] for t in ts]
collar = set()
for ri in range(len(rings) - 1):
    for i in range(SEG):
        a, b = rings[ri][i], rings[ri][(i + 1) % SEG]
        c, d = rings[ri + 1][(i + 1) % SEG], rings[ri + 1][i]
        f = bm.faces.new((a, b, c, d))
        # the ankle opening: the top of the heel section
        ang = -90 + (i + 0.5) / SEG * 360
        if 0.04 <= ts[ri] < 0.26 and 50 < ang < 130:
            collar.add(f)
# heel cap and toe point
bm.faces.new(list(reversed(rings[0])))
tip = bm.verts.new((0, L * 1.0, height(1.0) * 0.6 + spring(1.0)))
for i in range(SEG):
    bm.faces.new((rings[-1][i], rings[-1][(i + 1) % SEG], tip))
bmesh.ops.delete(bm, geom=list(collar), context="FACES")
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
boot = obj_from_bmesh(bm, "Boot", upper_m)
sol = boot.modifiers.new("Wall", "SOLIDIFY")
sol.thickness = 0.004
sol.offset = -1
sub = boot.modifiers.new("Smooth", "SUBSURF")
sub.levels = sub.render_levels = int(os.environ.get("LEVEL", "2"))

# laces across the instep
for k in range(5):
    t = 0.33 + k * 0.055
    w, h = width(t), height(t)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.0022, radius2=0.0022, depth=w * 0.34)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, t * L, h + 0.0005 + spring(t)))
    obj_from_bmesh(bm, f"Lace{k}", accent_m)

# sole plate following the footprint
bm = bmesh.new()
ss = [i / 30 for i in range(31)]
top = [bm.verts.new((width(t) / 2 * 1.04, t * L, spring(t))) for t in ss] + [bm.verts.new((-width(t) / 2 * 1.04, t * L, spring(t))) for t in reversed(ss)]
bot = [bm.verts.new((v.co.x, v.co.y, v.co.z - 0.009)) for v in top]
n = len(top)
bm.faces.new(top)
bm.faces.new(list(reversed(bot)))
for i in range(n):
    bm.faces.new((top[i], bot[i], bot[(i + 1) % n], top[(i + 1) % n]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
sole = obj_from_bmesh(bm, "Sole", sole_m, smooth=False)
sb = sole.modifiers.new("Bevel", "BEVEL")
sb.width = 0.002
sb.segments = 2

# studs
for t, x in [(0.62, -0.026), (0.62, 0.026), (0.75, -0.028), (0.75, 0.028), (0.87, -0.018), (0.87, 0.018), (0.1, -0.02), (0.1, 0.02), (0.22, -0.022), (0.22, 0.022)]:
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.0085, radius2=0.0055, depth=0.017)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(x, t * L, spring(t) - 0.009 - 0.0085))
    obj_from_bmesh(bm, "Stud", sole_m)

trophy = [o for o in bpy.context.scene.objects if o.type == "MESH"]
for o in trophy:
    apply_modifiers(o)

if not CLEAT:
    # a small, low black plinth; two slim gold posts hold the boot up so the studs show
    PLINTH_TOP = -0.07
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(0.1, 0.22, 0.026), verts=bm.verts)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, L * 0.45, PLINTH_TOP - 0.013))
    plinth = obj_from_bmesh(bm, "Plinth", BLACK(), smooth=False)
    pb = plinth.modifiers.new("Bevel", "BEVEL")
    pb.width = 0.005
    pb.segments = 3
    apply_modifiers(plinth)
    for t in (0.2, 0.62):
        bm = bmesh.new()
        top_z = spring(t) - 0.009
        bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.004, radius2=0.004, depth=top_z - PLINTH_TOP)
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0, t * L, (top_z + PLINTH_TOP) / 2))
        obj_from_bmesh(bm, "Post", gold)


# stand the boot on the plinth, toe lifted a touch, everything centred on the origin
for o in trophy:
    o.rotation_euler = (0, 0, 0)
for o in bpy.context.scene.objects:
    if o.type == "MESH":
        o.location.y -= L / 2
        o.location.z += 0.083 if not CLEAT else 0.0175  # cleat: studs on the floor
bpy.context.view_layer.update()
print("triangles:", tri_count())
tag = os.environ.get("TAG", "boot")
preview(os.path.join(OUT, f"{tag}.png"), elev=10, azim=100)
if os.environ.get("EXPORT"):
    export_glb(os.environ["EXPORT"])
