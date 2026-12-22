"""The things players leave in their lockers, each exported as its own light GLB:

  suit-bag.glb       a zipped grey suit carrier on its own hook (origin = hanger bar, like shirt.glb)
  dress-shirt.glb    a long-sleeved white formal shirt, hung the same way
  track-jacket.glb   a navy club tracksuit jacket hung by its collar loop (origin = the hook)
  headphones-hung.glb  over-ear headphones hung by the band (origin = the hook)
  wash-bag.glb       a navy leather wash bag (origin = bottom centre)
  towel-roll.glb     a rolled towel, the spiral showing at the ends (origin = bottom centre, lies along x)
  folded-kit.glb     a folded garment; top face UV-mapped 0..1 so the site paints it (origin = bottom centre)

Written in three.js axes (x right, y up, z towards the room) and converted to
Blender's (x, -z, y), which export_yup turns back.

Usage: blender/run_blender.sh agent-props/locker_kit.py   [PREVIEW=dir]
"""
import sys, os, math
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import *
import bpy, bmesh
from mathutils import Vector

MODELS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models")
PREVIEW = os.environ.get("PREVIEW")


def V(x, y, z):
    return (x, -z, y)


def mat(name, hexc, metallic=0.0, rough=0.7):
    return material(name, srgb(hexc), metallic, rough)


def smooth_obj(ob, levels=1):
    if levels:
        m = ob.modifiers.new("sub", "SUBSURF")
        m.levels = levels
        m.render_levels = levels
    apply_modifiers(ob)
    return ob


def box(name, m, loc, size, bevel=0.0, segs=3):
    """A box at a three.js location with a three.js size (x, y, z), scale applied, optionally bevelled."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=V(*loc))
    ob = bpy.context.object
    ob.name = name
    ob.scale = (size[0], size[2], size[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    ob.data.materials.append(m)
    if bevel:
        b = ob.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = segs
        apply_modifiers(ob)
    return ob


def tube(name, m, path, radii, seg=14, flat=1.0, caps=True):
    """A tube through `path` (three.js points), radius per point; `flat` squashes it in z."""
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(path):
        p = Vector(p)
        a = Vector(path[max(i - 1, 0)])
        b = Vector(path[min(i + 1, len(path) - 1)])
        t = (b - a).normalized()
        side = Vector((0, 0, 1)).cross(t)
        if side.length < 1e-4:
            side = Vector((1, 0, 0))
        side.normalize()
        up = t.cross(side).normalized()  # roughly +z
        r = radii[i]
        ring = []
        for k in range(seg):
            th = math.tau * k / seg
            q = p + side * math.cos(th) * r + up * math.sin(th) * r * flat
            ring.append(bm.verts.new(V(*q)))
        rings.append(ring)
    for ra, rb in zip(rings, rings[1:]):
        for k in range(seg):
            bm.faces.new((ra[k], ra[(k + 1) % seg], rb[(k + 1) % seg], rb[k]))
    if caps:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bmesh(bm, name, m)


def pillow(name, m, half_width, top, bottom, thick, fold, nu=26, nv=34, front_only_fold=0.0):
    """A closed, puffy panel (a garment or a bag): front and back surfaces meet at the outline.

    half_width(v) -> (xl, xr) at row v in 0..1 (top to bottom); top(x)/bottom(x) give
    the outline's y; thick(s, v) is the half-thickness (s = 0..1 across); fold(x, y)
    pushes the whole panel in z (hanging folds).
    """
    bm = bmesh.new()
    grid_f, grid_b = [], []
    for j in range(nv + 1):
        v = j / nv
        xl, xr = half_width(v)
        rf, rb = [], []
        for i in range(nu + 1):
            s = i / nu
            x = xl + (xr - xl) * s
            y = top(x) + (bottom(x) - top(x)) * v
            border = i in (0, nu) or j in (0, nv)
            base = fold(x, y)
            if border:
                vt = bm.verts.new(V(x, y, base))
                rf.append(vt)
                rb.append(vt)
            else:
                t = thick(s, v)
                rf.append(bm.verts.new(V(x, y, base + t)))
                rb.append(bm.verts.new(V(x, y, base - t * 0.8)))
        grid_f.append(rf)
        grid_b.append(rb)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((grid_f[j][i], grid_f[j + 1][i], grid_f[j + 1][i + 1], grid_f[j][i + 1]))
            bm.faces.new((grid_b[j][i], grid_b[j][i + 1], grid_b[j + 1][i + 1], grid_b[j + 1][i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bmesh(bm, name, m)
    return ob


def bulge(s, v, k=0.5):
    """Pillow profile: 0 at the outline, 1 in the middle, flat-topped."""
    a = math.sin(math.pi * s) ** k
    b = math.sin(math.pi * min(max(v, 0), 1)) ** k
    return a * b


def front_z(thick, fold, s, v, x, y):
    return fold(x, y) + thick(s, v)


# ------------------------------------------------------------------ hook (chrome wire)
def wire_hook(m, x0=0.0, y0=0.3, reach=0.06, name="Hook"):
    """A hanger's chrome hook rising from (x0, y0), curling forward over the rail."""
    pts = []
    for k in range(10):
        pts.append((x0, y0 + 0.012 * k, 0))
    for k in range(13):
        a = math.pi * k / 12
        pts.append((x0, y0 + 0.11 + math.sin(a) * reach / 2, reach / 2 - math.cos(a) * reach / 2))
    pts.append((x0, y0 + 0.095, reach + 0.004))
    return tube(name, m, pts, [0.0026] * len(pts), seg=8)


# ------------------------------------------------------------------ suit bag
def suit_bag():
    grey = mat("SuitBag", "#7d8188", 0.0, 0.82)
    zipm = mat("Zip", "#2b2e34", 0.4, 0.45)
    chrome = mat("Chrome", "#d6dbe2", 1.0, 0.2)
    window = mat("Window", "#c9ccd2", 0.0, 0.35)
    TOP, BOT = 0.315, -0.47
    hw = lambda v: (-0.26 - 0.03 * min(v * 5, 1), 0.26 + 0.03 * min(v * 5, 1))
    top = lambda x: TOP - 0.26 * abs(x) ** 1.15
    bottom = lambda x: BOT - 0.012 * math.cos(x * 5)
    thick = lambda s, v: 0.034 * bulge(s, v, 0.45) * (0.75 + 0.25 * v)
    def fold(x, y):
        d = max(0.0, (0.2 - y)) / 0.65  # folds grow towards the hem
        return d * (0.010 * math.sin(x * 21 + 0.7) + 0.006 * math.sin(x * 47 + 2.1)) + 0.004 * math.sin(y * 9)
    body = pillow("SuitBag", grey, hw, top, bottom, thick, fold, nu=22, nv=28)
    smooth_obj(body, 1)
    # the zip down the centre front, following the surface, with its puller near the top
    zp = []
    for k in range(40):
        v = 0.03 + 0.94 * k / 39
        y = top(0) + (bottom(0) - top(0)) * v
        zp.append((0.0, y, front_z(thick, fold, 0.5, v, 0, y) + 0.0015))
    tube("Zip", zipm, zp, [0.0055] * len(zp), seg=6, flat=0.3)
    v = 0.08
    y = top(0) + (bottom(0) - top(0)) * v
    z = front_z(thick, fold, 0.5, v, 0, y)
    box("Puller", chrome, (0.0, y - 0.025, z + 0.006), (0.012, 0.04, 0.004), 0.0018, 2)
    # a clear name window on the left breast
    v = 0.2
    y = top(-0.15) + (bottom(-0.15) - top(-0.15)) * v
    s = (-0.15 + 0.29) / 0.58
    z = front_z(thick, fold, s, v, -0.15, y)
    box("Window", window, (-0.15, y, z + 0.001), (0.11, 0.065, 0.003), 0.0012, 2)
    wire_hook(chrome, 0.0, TOP - 0.01, 0.06)


# ------------------------------------------------------------------ dress shirt
def dress_shirt():
    white = mat("DressShirt", "#f2f1ec", 0.0, 0.72)
    button = mat("Button", "#dcd8cf", 0.0, 0.35)
    TOP, BOT = 0.3, -0.5
    hw = lambda v: (-(0.205 + 0.04 * min(v * 4, 1)), 0.205 + 0.04 * min(v * 4, 1))
    top = lambda x: TOP - 0.26 * abs(x) ** 1.1
    bottom = lambda x: BOT + 0.07 * (abs(x) / 0.245) ** 2  # shirt tails, shorter at the sides
    thick = lambda s, v: 0.03 * bulge(s, v, 0.5)
    def fold(x, y):
        d = max(0.0, (0.15 - y)) / 0.65
        return d * (0.008 * math.sin(x * 26 + 0.3) + 0.004 * math.sin(x * 55)) + 0.003 * math.sin(y * 12 + x * 4)
    body = pillow("DressShirt", white, hw, top, bottom, thick, fold, nu=22, nv=30)
    smooth_obj(body, 1)
    # long sleeves falling from the shoulders, slightly forward, with cuffs
    for sx in (-1, 1):
        path = []
        for k in range(12):
            t = k / 11
            path.append((sx * (0.212 + 0.035 * t), 0.235 - 0.6 * t, 0.012 + 0.012 * math.sin(t * 3)))
        radii = [0.05 - 0.017 * (k / 11) for k in range(12)]
        smooth_obj(tube("Sleeve", white, path, radii, seg=12, flat=0.5), 1)
        cuff = [(sx * 0.247, -0.355 - 0.012 * k, 0.012 + 0.012 * math.sin(3)) for k in range(5)]
        tube("Cuff", white, cuff, [0.036] * 5, seg=12, flat=0.55)
    # the collar: a standing band with spread points, and the placket with buttons
    col = []
    for k in range(21):
        a = math.pi * (0.12 + 0.76 * k / 20)
        col.append((math.cos(a) * 0.075, TOP + 0.012 + 0.008 * math.sin(a), -math.sin(a) * 0.015 + 0.02))
    smooth_obj(tube("Collar", white, col, [0.016] * len(col), seg=10, flat=0.5), 1)
    for sx in (-1, 1):
        pts = [(sx * 0.02, TOP + 0.01, 0.032), (sx * 0.05, TOP - 0.03, 0.036), (sx * 0.072, TOP - 0.058, 0.034)]
        tube("CollarPoint", white, pts, [0.012, 0.016, 0.006], seg=8, flat=0.35)
    zt = lambda y: fold(0, y) + 0.03 * bulge(0.5, (TOP - y) / (TOP - BOT), 0.5)
    plk = [(0.0, TOP - 0.06 - 0.06 * k, zt(TOP - 0.06 - 0.06 * k) + 0.001) for k in range(13)]
    tube("Placket", white, plk, [0.017] * len(plk), seg=8, flat=0.18)
    for k in range(7):
        y = TOP - 0.1 - 0.105 * k
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.0055, depth=0.003, location=V(0, y, zt(y) + 0.004), rotation=(math.pi / 2, 0, 0))
        b = bpy.context.object
        b.name = "Button"
        b.data.materials.append(button)


# ------------------------------------------------------------------ track jacket
def track_jacket():
    navy = mat("Jacket", "#16245a", 0.0, 0.55)
    trim = mat("JacketTrim", "#efe6cf", 0.0, 0.6)
    gold = mat("Gold", "#d3ad5c", 1.0, 0.3)
    # hung from the loop inside its collar, so it bunches to a point at the top
    TOP, BOT = -0.02, -0.66
    def hw(v):
        w = 0.05 + 0.24 * min(1, (v / 0.32)) ** 0.7
        return (-w, w)
    top = lambda x: TOP
    bottom = lambda x: BOT + 0.01 * math.cos(x * 8)
    thick = lambda s, v: 0.04 * bulge(s, v, 0.5) * (0.6 + 0.4 * min(1, v * 3))
    def fold(x, y):
        return 0.012 * math.sin(x * 19 + 1.3) * min(1, -y * 2) + 0.01 * math.cos(y * 6)
    body = pillow("Jacket", navy, hw, top, bottom, thick, fold, nu=20, nv=28)
    smooth_obj(body, 1)
    # sleeves: hanging down the front, a little in from the sides, with two trim stripes each
    for sx in (-1, 1):
        path = [(sx * (0.1 + 0.11 * t), -0.12 - 0.5 * t, 0.045 + 0.01 * math.sin(t * 4)) for t in (k / 11 for k in range(12))]
        radii = [0.045 - 0.012 * (k / 11) for k in range(12)]
        smooth_obj(tube("Sleeve", navy, path, radii, seg=12, flat=0.6), 1)
        for off in (0.016, 0.03):
            sp = [(p[0] + sx * off * 0.6, p[1], p[2] + 0.024) for p in path[1:-1]]
            tube("Stripe", trim, sp, [0.0045] * len(sp), seg=6, flat=0.4)
        cuff = [(sx * 0.21, -0.6 - 0.012 * k, 0.05) for k in range(4)]
        tube("Cuff", trim, cuff, [0.034] * 4, seg=12, flat=0.6)
    # the cream collar bunched at the loop, the zip, a gold puller and the loop itself
    col = [(math.cos(a) * 0.06, -0.035 + 0.02 * math.sin(a), 0.028) for a in (math.pi * k / 10 for k in range(11))]
    smooth_obj(tube("Collar", trim, col, [0.022] * 11, seg=10, flat=0.6), 1)
    zp = []
    for k in range(30):
        v = 0.12 + 0.86 * k / 29
        y = TOP + (BOT - TOP) * v
        zp.append((0.0, y, fold(0, y) + thick(0.5, v) + 0.002))
    tube("Zip", gold, zp, [0.004] * len(zp), seg=6, flat=0.4)
    v = 0.16
    y = TOP + (BOT - TOP) * v
    box("Puller", gold, (0, y - 0.02, fold(0, y) + thick(0.5, v) + 0.008), (0.012, 0.035, 0.004), 0.0015, 2)
    loop = [(0, 0.0 + 0.012 * math.sin(a), 0.006 * math.cos(a)) for a in (math.pi * k / 8 for k in range(9))]
    tube("Loop", trim, loop, [0.0035] * 9, seg=6)


# ------------------------------------------------------------------ headphones
def headphones():
    shell = mat("Plastic", "#141a2e", 0.2, 0.38)
    pad = mat("Leather", "#1c1f27", 0.0, 0.55)
    metal = mat("Metal", "#c9ced6", 1.0, 0.25)
    gold = mat("Gold", "#d3ad5c", 1.0, 0.28)
    # the band hangs over the hook: an arc in the y-z plane (the hook runs along x)
    R = 0.085
    band = []
    for k in range(25):
        a = -math.pi * 0.05 + math.pi * 1.1 * k / 24
        band.append((0, -R + R * math.sin(a), R * math.cos(a)))
    smooth_obj(tube("Band", shell, band, [0.011] * 25, seg=10, flat=0.45), 0)
    padp = band[7:18]
    tube("BandPad", pad, [(p[0], p[1] - 0.007, p[2] * 0.93) for p in padp], [0.009] * len(padp), seg=10, flat=0.5)
    for sz in (-1, 1):
        zc = sz * (R * math.cos(-math.pi * 0.05) + 0.004)
        yc = -R - 0.06
        # sliders down to the yokes
        tube("Slider", metal, [(0, -R + R * math.sin(-math.pi * 0.05), zc * 0.99), (0, yc + 0.03, zc)], [0.004, 0.004], seg=6)
        # the cup: a rounded disc facing in, with its cushion
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.045, depth=0.03, location=V(0, yc, zc + sz * 0.012), rotation=(0, 0, 0))
        c = bpy.context.object
        c.name = "Cup"
        c.rotation_euler = (0, 0, 0)  # Blender z = three y: we want the disc's axis along three z = Blender -y
        c.rotation_euler = (math.pi / 2, 0, 0)
        c.scale = (1, 1.15, 1)  # a little oval, taller than wide
        c.data.materials.append(shell)
        bev = c.modifiers.new("b", "BEVEL"); bev.width = 0.008; bev.segments = 4
        apply_modifiers(c)
        bpy.ops.mesh.primitive_torus_add(major_radius=0.034, minor_radius=0.012, major_segments=32, minor_segments=10, location=V(0, yc, zc - sz * 0.006))
        t = bpy.context.object
        t.name = "Cushion"
        t.rotation_euler = (math.pi / 2, 0, 0)
        t.scale = (1, 1.15, 1)
        t.data.materials.append(pad)
        apply_modifiers(t)
        bpy.ops.mesh.primitive_torus_add(major_radius=0.041, minor_radius=0.0022, major_segments=32, minor_segments=6, location=V(0, yc, zc + sz * 0.028))
        g = bpy.context.object
        g.name = "Ring"
        g.rotation_euler = (math.pi / 2, 0, 0)
        g.scale = (1, 1.15, 1)
        g.data.materials.append(gold)
        apply_modifiers(g)


# ------------------------------------------------------------------ wash bag
def wash_bag():
    leather = mat("WashBag", "#1a2552", 0.0, 0.5)
    gold = mat("Gold", "#d3ad5c", 1.0, 0.28)
    tab = mat("Tab", "#c8a06a", 0.0, 0.55)
    W, H, D = 0.25, 0.115, 0.12
    b = box("WashBag", leather, (0, H / 2, 0), (W, H, D), 0.028, 4)
    sub = b.modifiers.new("s", "SUBSURF"); sub.levels = 2
    apply_modifiers(b)
    # soften: sag the top a touch in the middle, so it reads as soft leather, not a box
    for vt in b.data.vertices:
        x, y = vt.co.x, vt.co.z + H / 2
        if y > H * 0.6:
            vt.co.z -= 0.012 * (1 - (2 * x / W) ** 2) * ((y - H * 0.6) / (H * 0.4))

    # zip along the top, end tab with a gold puller
    zp = [(x, H - 0.011 * (1 - (2 * x / W) ** 2) - 0.001, 0) for x in [(-W / 2 + 0.03) + (W - 0.06) * k / 20 for k in range(21)]]
    tube("Zip", gold, zp, [0.0035] * 21, seg=6, flat=0.5)
    box("Tab", tab, (W / 2 + 0.006, H * 0.62, 0), (0.026, 0.04, 0.022), 0.004, 2)
    box("Puller", gold, (W / 2 - 0.05, H - 0.003, 0.008), (0.03, 0.004, 0.01), 0.0015, 2)


# ------------------------------------------------------------------ rolled towel
def towel_roll():
    terry = mat("Towel", "#f1efe8", 0.0, 0.95)
    stripe = mat("TowelStripe", "#1c2b66", 0.0, 0.95)
    L, T = 0.3, 0.0085
    turns = 3.2
    r0 = 0.012
    n = 110
    thmax = math.tau * turns
    xs = [-L / 2, -L / 2 + 0.028, -L / 2 + 0.042, -L / 2 + 0.05, -L / 2 + 0.064, 0.0, L / 2 - 0.064, L / 2 - 0.05, L / 2 - 0.042, L / 2 - 0.028, L / 2]
    band = lambda xa, xb: any(abs((xa + xb) / 2 - c) < 0.0072 for c in (-L / 2 + 0.035, -L / 2 + 0.057, L / 2 - 0.035, L / 2 - 0.057))
    rmax = r0 + T * thmax / math.tau
    bm = bmesh.new()
    outer, inner = [], []
    for k in range(n + 1):
        th = thmax * k / n
        r = r0 + T * th / math.tau
        # the tail end tapers to a soft edge
        ri = r - T * (0.9 if k < n - 4 else 0.9 * (n - k) / 4 + 0.1)
        oc = (math.cos(th), math.sin(th))
        outer.append([bm.verts.new(V(x, rmax + oc[1] * r, oc[0] * r)) for x in xs])
        inner.append([bm.verts.new(V(x, rmax + oc[1] * ri, oc[0] * ri)) for x in xs])
    faces_mat = []
    for k in range(n):
        for i in range(len(xs) - 1):
            s = 1 if band(xs[i], xs[i + 1]) else 0
            faces_mat.append((bm.faces.new((outer[k][i], outer[k][i + 1], outer[k + 1][i + 1], outer[k + 1][i])), s))
            faces_mat.append((bm.faces.new((inner[k][i], inner[k + 1][i], inner[k + 1][i + 1], inner[k][i + 1])), s))
        for i, rev in ((0, False), (len(xs) - 1, True)):
            q = (outer[k][i], inner[k][i], inner[k + 1][i], outer[k + 1][i])
            faces_mat.append((bm.faces.new(tuple(reversed(q)) if rev else q), 0))
    for k in (0, n):
        for i in range(len(xs) - 1):
            faces_mat.append((bm.faces.new((outer[k][i], inner[k][i], inner[k][i + 1], outer[k][i + 1])), 0))
    for f, s in faces_mat:
        f.material_index = s
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bmesh(bm, "Towel", terry)
    ob.data.materials.append(stripe)
    # roll it a little so the tail sits underneath, and let it settle on the shelf
    ob.rotation_euler = (0, math.radians(0), 0)


# ------------------------------------------------------------------ folded kit
def folded_kit():
    fab = mat("Folded", "#ffffff", 0.0, 0.8)
    W, D, H = 0.27, 0.2, 0.034
    nu, nv = 18, 14
    bm = bmesh.new()
    uv_of = {}
    # a soft slab: rounded edges, slightly domed top, a fold dip a third of the way down
    def height(s, t):
        e = min(s, 1 - s, t, 1 - t)
        dome = min(1, e / 0.08) ** 0.5
        crease = 0.004 * math.exp(-((t - 0.36) / 0.03) ** 2)
        return H * (0.55 + 0.45 * dome) - crease
    top, bot = [], []
    for j in range(nv + 1):
        t = j / nv
        rt, rb = [], []
        for i in range(nu + 1):
            s = i / nu
            x, z = -W / 2 + W * s, -D / 2 + D * t
            vt = bm.verts.new(V(x, height(s, t), z))
            vb = bm.verts.new(V(x, 0.0, z))
            uv_of[vt] = (s, 1 - t)
            uv_of[vb] = (s, 1 - t)
            rt.append(vt)
            rb.append(vb)
        top.append(rt)
        bot.append(rb)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((top[j][i], top[j + 1][i], top[j + 1][i + 1], top[j][i + 1]))
            bm.faces.new((bot[j][i], bot[j][i + 1], bot[j + 1][i + 1], bot[j + 1][i]))
    ring_t = [top[0][i] for i in range(nu + 1)] + [top[j][nu] for j in range(1, nv + 1)] + [top[nv][i] for i in range(nu - 1, -1, -1)] + [top[j][0] for j in range(nv - 1, 0, -1)]
    ring_b = [bot[0][i] for i in range(nu + 1)] + [bot[j][nu] for j in range(1, nv + 1)] + [bot[nv][i] for i in range(nu - 1, -1, -1)] + [bot[j][0] for j in range(nv - 1, 0, -1)]
    m = len(ring_t)
    for k in range(m):
        bm.faces.new((ring_t[k], ring_b[k], ring_b[(k + 1) % m], ring_t[(k + 1) % m]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uvl = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for l in f.loops:
            l[uvl].uv = uv_of[l.vert]
    ob = obj_from_bmesh(bm, "Folded", fab)
    bev = ob.modifiers.new("b", "BEVEL"); bev.width = 0.006; bev.segments = 3; bev.limit_method = "ANGLE"
    apply_modifiers(ob)


ITEMS = [
    ("suit-bag", suit_bag, False),
    ("dress-shirt", dress_shirt, False),
    ("track-jacket", track_jacket, False),
    ("headphones-hung", headphones, False),
    ("wash-bag", wash_bag, False),
    ("towel-roll", towel_roll, False),
    ("folded-kit", folded_kit, True),
]

only = os.environ.get("ONLY")
for name, build, uvs in ITEMS:
    if only and name not in only.split(","):
        continue
    reset()
    build()
    for o in bpy.context.scene.objects:
        if o.type == "MESH":
            for poly in o.data.polygons:
                poly.use_smooth = True
    if PREVIEW:
        preview(os.path.join(PREVIEW, f"{name}.png"), size=520, elev=10, azim=20, dist_scale=1.2)
    export_glb(os.path.join(MODELS, f"{name}.glb"), texcoords=uvs)
    print(name, "tris", tri_count())
