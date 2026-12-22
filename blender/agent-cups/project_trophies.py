"""Four project trophies for the cabinet, one per project, each with its own silhouette:
  trophy-tabet        tall slender two-handled cup on a stepped black plinth
  trophy-watertracker silver droplet with gold tip, band and calyx on a fluted column
  trophy-cvc          silver shield with an engraved spectrum, leaning on a gold stand
  trophy-clubhouse    faceted gold star on a knopped stem
Each has a separate `Plaque` mesh (material `Plaque`, UV 0-1 across its face) on the front
of the base for the site to print the project name on. Origin at the bottom centre of the
base; front faces Blender -Y (three.js +Z). Same height class as cabinet-cup.glb (~0.375).

Usage: run_blender.sh agent-cups/project_trophies.py  with env
  OUTDIR=dir (GLBs + preview), ONLY=tabet,cvc (subset), RENDER=0 (skip preview)."""
import sys, os, math
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from cuplib import *
from mathutils import Vector, Matrix

OUTDIR = os.environ.get("OUTDIR", OUT_DIR)
os.makedirs(OUTDIR, exist_ok=True)


# ---------------------------------------------------------------- materials
def mats():
    def get(name, hexc, metal, rough):
        m = bpy.data.materials.get(name)
        if m is None:
            m = material(name, srgb(hexc), metal, rough)
            m.use_backface_culling = True
        return m
    return dict(
        gold=get("Gold", "#d8b25a", 1.0, 0.3),
        silver=get("Silver", "#d9dde3", 1.0, 0.25),
        plinth=get("Plinth", "#14161c", 0.0, 0.4),
        plaque=get("Plaque", "#c9ad6e", 1.0, 0.38),
    )


# ---------------------------------------------------------------- geometry helpers
def revolve(profile, segs, name, mat, z0=0.0, sharp=40, disp=None):
    """Spin an (r, z) profile (bottom -> outside -> top -> inside) round Z.
    disp(r, z, theta) -> radius multiplier (for flutes)."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        ring = []
        for j in range(segs):
            th = math.tau * j / segs
            rr = r * (disp(r, z, th) if disp else 1.0)
            ring.append(bm.verts.new((rr * math.cos(th), rr * math.sin(th), z + z0)))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(segs):
            k = (j + 1) % segs
            bm.faces.new((r0[j], r0[k], r1[k], r1[j]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-7)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bmesh(bm, name, mat)
    sharp_by_angle(ob, sharp)
    return ob


def arc(cx, cz, r, a0, a1, n):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)),
             cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def add_bead(pts, z_c, w, h):
    """Half-round bead of half-width w, height h on an upward (r, z) outline at z_c."""
    L = [0.0]
    for a, b in zip(pts, pts[1:]):
        L.append(L[-1] + math.dist(a, b))
    for i in range(len(pts) - 1):
        if pts[i][1] <= z_c <= pts[i + 1][1]:
            f = (z_c - pts[i][1]) / (pts[i + 1][1] - pts[i][1])
            s_c = L[i] + f * (L[i + 1] - L[i])
            break

    def at(s):
        for i in range(len(pts) - 1):
            if L[i] <= s <= L[i + 1]:
                f = (s - L[i]) / (L[i + 1] - L[i])
                p = [pts[i][k] + f * (pts[i + 1][k] - pts[i][k]) for k in (0, 1)]
                t = [pts[i + 1][k] - pts[i][k] for k in (0, 1)]
                n = math.hypot(*t)
                return p, (t[1] / n, -t[0] / n)
        raise ValueError(s)

    bead = []
    for x in (-1, -0.8, -0.45, 0, 0.45, 0.8, 1):
        p, n = at(s_c + x * w)
        off = h * math.sqrt(max(0.0, 1 - x * x))
        bead.append((p[0] + n[0] * off, p[1] + n[1] * off))
    return [p for p, s in zip(pts, L) if s < s_c - w * 1.6] + bead + [p for p, s in zip(pts, L) if s > s_c + w * 1.6]


def plaque(w, h, cx, front_y, cz, M, t=0.0016):
    """Thin bevelled plate whose front face looks down -Y; UV 0-1 across the face."""
    ob = rounded_box((w, t, h), (cx, front_y - t / 2, cz), "Plaque", M["plaque"], bevel=0.0004, segments=1)
    me = ob.data
    uv = me.uv_layers.new(name="UVMap")
    x0, z0 = cx - w / 2, cz - h / 2
    for loop in me.loops:
        co = me.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = (min(max((co.x - x0) / w, 0), 1), min(max((co.z - z0) / h, 0), 1))
    ob.name = me.name = "Plaque"
    return ob


def plinth_tiers(tiers, M, name="Plinth"):
    """tiers: (width, depth, height) from the bottom up; returns the joined plinth and tier z's."""
    objs, z = [], 0.0
    zs = []
    for i, (w, d, h) in enumerate(tiers):
        objs.append(rounded_box((w, d, h), (0, 0, z + h / 2), f"{name}{i}", M["plinth"], bevel=0.0018, segments=3))
        zs.append((z, z + h))
        z += h
    return join(objs, name), zs


def new_meshes(start):
    return [o for o in bpy.context.scene.objects if o.type == "MESH" and o not in start]


def transform(ob, mat):
    ob.data.transform(mat)
    ob.data.update()


# ---------------------------------------------------------------- 1. tabet: slender two-handled cup
def build_tabet():
    M = mats()
    base, zs = plinth_tiers([(0.13, 0.13, 0.032), (0.108, 0.108, 0.024), (0.088, 0.088, 0.02)], M)
    Z0 = zs[-1][1]
    pl = plaque(0.074, 0.017, 0, -0.065, 0.016, M)
    foot = [
        (0.0, 0.0), (0.037, 0.0), (0.0385, 0.0015), (0.0385, 0.0055), (0.0368, 0.0075), (0.0335, 0.0092),
        (0.028, 0.0130), (0.0215, 0.0190), (0.0160, 0.0275), (0.0122, 0.0380), (0.0102, 0.0500),
        (0.0094, 0.0620),
        # knop
        (0.0110, 0.0665), (0.0145, 0.0705), (0.0158, 0.0745), (0.0145, 0.0785), (0.0110, 0.0825),
        (0.0090, 0.0880), (0.0088, 0.1010),
        # collar
        (0.0112, 0.1050), (0.0140, 0.1080), (0.0142, 0.1105), (0.0118, 0.1125),
    ]
    bowl = [
        (0.0150, 0.1150), (0.0215, 0.1205), (0.0285, 0.1290), (0.0342, 0.1400), (0.0382, 0.1540),
        (0.0405, 0.1700), (0.0416, 0.1880), (0.0424, 0.2060), (0.0438, 0.2240), (0.0460, 0.2400),
        (0.0490, 0.2540), (0.0522, 0.2660), (0.0552, 0.2760), (0.0576, 0.2840),
    ]
    bowl = add_bead(bowl, 0.1600, 0.0026, 0.0019)
    bowl = add_bead(bowl, 0.2150, 0.0020, 0.0013)
    lip = arc(0.0592, 0.2870, 0.0028, -110, 180, 9)
    inside = [(0.0540, 0.2850), (0.0508, 0.2760), (0.0470, 0.2620), (0.0436, 0.2460), (0.0400, 0.2330),
              (0.0330, 0.2250), (0.0200, 0.2215), (0.0, 0.2205)]
    body = revolve(foot + bowl + lip + inside, 64, "Cup", M["gold"], z0=Z0, sharp=50)
    # handles: tall ears, ends buried in the bowl wall
    ear = [
        (0.0465, 0.2580, 0.0040, 0.0048), (0.0560, 0.2650, 0.0036, 0.0046), (0.0690, 0.2700, 0.0034, 0.0044),
        (0.0815, 0.2665, 0.0034, 0.0044), (0.0905, 0.2540, 0.0035, 0.0045), (0.0935, 0.2340, 0.0036, 0.0046),
        (0.0900, 0.2110, 0.0036, 0.0046), (0.0800, 0.1910, 0.0035, 0.0045), (0.0660, 0.1770, 0.0035, 0.0045),
        (0.0520, 0.1700, 0.0037, 0.0047), (0.0360, 0.1680, 0.0042, 0.0052),
    ]
    hs = [sweep(ear, (0, 0, Z0), (s, 0, 0), (0, 0, 1), sides=12, samples=6, name=f"H{s}", mat=M["gold"]) for s in (1, -1)]
    join([body] + hs, "Cup")
    return pl


# ---------------------------------------------------------------- 2. watertracker: droplet on a fluted column
def build_watertracker():
    start = set(bpy.context.scene.objects)
    M = mats()
    base, zs = plinth_tiers([(0.12, 0.12, 0.032), (0.098, 0.098, 0.011)], M)
    pl = plaque(0.072, 0.017, 0, -0.06, 0.016, M)
    z = zs[-1][1]
    foot = revolve([
        (0.0, 0.0), (0.040, 0.0), (0.0415, 0.0015), (0.0415, 0.0065), (0.0395, 0.0085), (0.0345, 0.0105),
        (0.0310, 0.0135), (0.0300, 0.0170), (0.0285, 0.0195), (0.0250, 0.0210), (0.0235, 0.0240),
        (0.0225, 0.0270), (0.0, 0.0270)], 48, "Foot", M["gold"], z0=z, sharp=45)
    z += 0.026
    colh = 0.128
    flutes = 14

    def flute(r, zz, th):
        return 1.0 - 0.085 * (0.5 + 0.5 * math.cos(flutes * th)) ** 2
    col = revolve([(0.0, 0.0), (0.0205, 0.0), (0.0204, colh * 0.33), (0.0196, colh * 0.66), (0.0185, colh),
                   (0.0, colh)], flutes * 6, "Column", M["silver"], z0=z, sharp=80, disp=flute)
    z += colh
    cap = revolve([
        (0.0, -0.002), (0.0190, -0.002), (0.0215, 0.0010), (0.0215, 0.0045), (0.0192, 0.0065), (0.0190, 0.0090),
        (0.0230, 0.0120), (0.0290, 0.0160), (0.0330, 0.0195), (0.0345, 0.0215), (0.0345, 0.0245),
        (0.0325, 0.0262), (0.0150, 0.0268), (0.0125, 0.0290), (0.0115, 0.0330), (0.0, 0.0330)],
        64, "Capital", M["gold"], z0=z, sharp=45)
    z += 0.030
    # teardrop: x = sin t * sin(t/2)^m, y = cos t; tip up
    H, m = 0.150, 1.35
    raw = [(math.sin(t) * math.sin(t / 2) ** m, math.cos(t)) for t in [math.pi * (1 - i / 40) for i in range(41)]]
    rmax = max(p[0] for p in raw)
    R = 0.052
    drop = [(x / rmax * R, (y + 1) / 2 * H) for x, y in raw]   # bottom (0,0) -> tip (0,H)
    zd = z - 0.001
    revolve(drop, 48, "Drop", M["silver"], z0=zd, sharp=80)
    # outward normals along the drop outline for offset shells
    def offset(pts, d):
        out = []
        for i, p in enumerate(pts):
            a, b = pts[max(i - 1, 0)], pts[min(i + 1, len(pts) - 1)]
            t = (b[0] - a[0], b[1] - a[1])
            n = math.hypot(*t)
            out.append((max(p[0] + t[1] / n * d, 0.0), p[1] - t[0] / n * d))
        return out
    lo = [p for p in drop if p[1] < 0.028]
    calyx_out = offset(lo, 0.0022)
    calyx_out[0] = (0.0, calyx_out[0][1])
    rim = calyx_out[-1]
    calyx = calyx_out + arc(rim[0] - 0.0011, rim[1], 0.0011, 0, 180, 6)[1:] + [(p[0] - 0.0003, p[1] + 0.0004) for p in reversed(lo)][1:]
    revolve(calyx, 48, "Calyx", M["gold"], z0=zd, sharp=60)
    # gold tip cap
    hi = [p for p in drop if p[1] > H - 0.016]
    tip_out = offset(hi, 0.0015)
    tip_out[-1] = (0.0, tip_out[-1][1])
    b0 = tip_out[0]
    tip = [(hi[0][0] - 0.0004, hi[0][1] + 0.0004)] + arc(b0[0] - 0.00075, b0[1] + 0.0, 0.00075, -180, 0, 6)[1:] + tip_out[1:]
    if os.environ.get("TIP") == "1":
        revolve(tip, 48, "Tip", M["gold"], z0=zd, sharp=60)
    # gold band at the widest point
    iw = max(range(len(drop)), key=lambda i: drop[i][0])
    bz = drop[iw][1]
    band = [(R - 0.0010, bz - 0.0040)] + arc(R + 0.0005, bz - 0.0026, 0.0014, -90, 0, 4)[1:] + \
        arc(R + 0.0005, bz + 0.0026, 0.0014, 0, 90, 4) + [(R - 0.0010, bz + 0.0040), (R - 0.0010, bz - 0.0040)]
    revolve(band, 48, "Band", M["gold"], z0=zd, sharp=60)
    objs = [o for o in new_meshes(start) if o.name not in ("Plinth", "Plaque") and not o.name.startswith(("Plinth", "Plaque"))]
    gold = [o for o in objs if o.data.materials[0] == M["gold"]]
    silv = [o for o in objs if o.data.materials[0] == M["silver"]]
    join(gold, "Gold")
    join(silv, "Silver")
    return pl


# ---------------------------------------------------------------- 3. cvc: engraved spectrum shield
def shield_outline(W, H, n=24):
    """Heater-style shield, bottom point at (0, 0), x across, s up. Counter-clockwise."""
    hw = W / 2
    s_side = H * 0.58            # where the straight side turns into the curve
    pts = []
    # right lower curve: a circular arc from the bottom point up to the side (heater shape)
    c = (s_side ** 2 - hw ** 2) / (2 * hw)
    Rr = hw + c
    a0 = math.atan2(-s_side, c)
    low = [(-c + Rr * math.cos(a0 * (1 - i / n)), s_side + Rr * math.sin(a0 * (1 - i / n))) for i in range(n + 1)]
    low[0] = (0.0, 0.0)
    pts += low
    # right side up to the shoulder, rounded corner, gently arched top
    top = H * 0.94
    rc = 0.010
    pts.append((hw, top - rc))
    for i in range(1, 6):
        a = math.radians(90 * i / 5)
        pts.append((hw - rc + rc * math.cos(a), top - rc + rc * math.sin(a)))
    for i in range(1, n):
        x = hw - rc - (2 * (hw - rc)) * i / n
        pts.append((x, top + (H - top) * (1 - (x / (hw - rc)) ** 2)))
    for i in range(0, 6):
        a = math.radians(90 + 90 * i / 5)
        pts.append((-hw + rc + rc * math.cos(a), top - rc + rc * math.sin(a)))
    pts.append((-hw, top - rc))
    pts += [(-x, z) for x, z in reversed(low[1:])]
    return pts


def flatten_planar(ob, axis=1):
    """Flat-shade the big planar faces so the triangulated n-gons do not streak."""
    for p in ob.data.polygons:
        if abs(p.normal[axis]) > 0.9995:
            p.use_smooth = False


def slab(outline, y0, y1, name, mat, bevel):
    """Extrude an (x, s) outline between y0 (front) and y1 (back); bevelled edges."""
    bm = bmesh.new()
    f = [bm.verts.new((x, y0, s)) for x, s in outline]
    b = [bm.verts.new((x, y1, s)) for x, s in outline]
    n = len(outline)
    bm.faces.new(f)
    bm.faces.new(list(reversed(b)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((f[i], b[i], b[j], f[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bmesh(bm, name, mat)
    md = ob.modifiers.new("Bevel", "BEVEL")
    md.width = bevel
    md.segments = 2
    md.limit_method = "ANGLE"
    md.angle_limit = math.radians(50)
    md.harden_normals = True
    apply_modifiers(ob)
    tri = ob.modifiers.new("Tri", "TRIANGULATE")
    apply_modifiers(ob)
    sharp_by_angle(ob, 40)
    flatten_planar(ob)
    return ob


def build_cvc():
    M = mats()
    base, zs = plinth_tiers([(0.16, 0.10, 0.030), (0.138, 0.080, 0.013)], M)
    pl = plaque(0.080, 0.017, 0, -0.05, 0.015, M)
    ztop = zs[-1][1]
    W, H = 0.176, 0.296
    tb, tf, rim = 0.007, 0.004, 0.0065
    back = slab([(x, s - rim) for x, s in shield_outline(W + 2 * rim, H + 2 * rim)], -tb, 0.0, "Back", M["gold"], 0.0018)
    face = slab(shield_outline(W, H), -tb - tf, -tb + 0.001, "Face", M["silver"], 0.0009)
    # engraving: a ruled spectrum of fine lines, a baseline with ticks and a frame line
    cut = []
    yf = -tb - tf
    gw, gd = 0.0011, 0.0007

    def groove(x0, x1, s0, s1):
        cut.append(rounded_box((max(x1 - x0, gw), 0.004, max(s1 - s0, gw)), ((x0 + x1) / 2, yf - 0.002 + gd, (s0 + s1) / 2),
                               "g", M["plinth"], bevel=0.0002, segments=1))
    peaks = [(-0.050, 0.010, 0.055), (-0.030, 0.006, 0.095), (-0.012, 0.004, 0.040), (0.004, 0.007, 0.120),
             (0.024, 0.004, 0.065), (0.046, 0.009, 0.080)]
    sb = 0.112
    nlines = 47
    for i in range(nlines):
        x = -0.069 + 0.138 * i / (nlines - 1)
        h = 0.006 + sum(a * math.exp(-((x - c) / w) ** 2) for c, w, a in peaks)
        groove(x - gw / 2, x + gw / 2, sb, sb + h)
    groove(-0.074, 0.074, sb - 0.0045, sb - 0.0045 + gw)          # baseline
    for i in range(9):                                               # ticks
        x = -0.069 + 0.138 * i / 8
        groove(x - gw / 2, x + gw / 2, sb - 0.0105, sb - 0.0045)
    groove(-0.074, 0.074, 0.262, 0.262 + gw)                         # upper rule
    groove(-0.074, 0.074, 0.268, 0.268 + gw)
    cutter = join(cut, "Cutter")
    md = face.modifiers.new("Engrave", "BOOLEAN")
    md.operation = "DIFFERENCE"
    md.solver = "EXACT"
    md.object = cutter
    md.use_self = True
    md.use_hole_tolerant = True
    try:
        md.material_mode = "TRANSFER"
    except Exception as e:
        print("material_mode", e)
    apply_modifiers(face)
    bpy.data.objects.remove(cutter)
    sharp_by_angle(face, 35)
    flatten_planar(face)
    shield = join([back, face], "Shield")
    tilt = math.radians(13)
    y_mount, z_mount = -0.012, ztop + 0.006
    transform(shield, Matrix.Translation((0, y_mount, z_mount)) @ Matrix.Rotation(-tilt, 4, "X"))
    # stand: a gold shoe holding the point, a kick-strut behind
    shoe = revolve([(0.0, 0.0), (0.030, 0.0), (0.0315, 0.0015), (0.0315, 0.0050), (0.0285, 0.0070),
                    (0.0200, 0.0100), (0.0175, 0.0140), (0.0175, 0.0175), (0.0160, 0.0190), (0.0, 0.0190)],
                   48, "Shoe", M["gold"], z0=ztop, sharp=45)
    transform(shoe, Matrix.Translation((0, y_mount - 0.004, 0)) @ Matrix.Diagonal((1.0, 0.75, 1.0, 1.0)))
    s_c = 0.150
    p1 = Vector((0, y_mount + s_c * math.sin(tilt) + 0.002, z_mount + s_c * math.cos(tilt)))
    p0 = Vector((0, 0.034, ztop - 0.002))
    d = p1 - p0
    L = d.length
    strut = rounded_box((0.016, 0.006, L), (0, 0, 0), "Strut", M["gold"], bevel=0.0018, segments=3)
    phi = math.atan2(-d.y, d.z)
    transform(strut, Matrix.Translation((p0 + p1) / 2) @ Matrix.Rotation(phi, 4, "X"))
    foot = rounded_box((0.030, 0.016, 0.004), (0, 0.034, ztop + 0.002), "StrutFoot", M["gold"], bevel=0.0012, segments=2)
    join([shield, shoe, strut, foot], "Trophy")
    return pl


# ---------------------------------------------------------------- 4. clubhouse: faceted star
def star_mesh(R, r, depth, rim_t, M):
    bm = bmesh.new()
    rim_f, rim_b = [], []
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5
        rr = R if i % 2 == 0 else r
        rim_f.append(bm.verts.new((rr * math.cos(a), -rim_t, rr * math.sin(a))))
        rim_b.append(bm.verts.new((rr * math.cos(a), rim_t, rr * math.sin(a))))
    af = bm.verts.new((0, -depth, 0))
    ab = bm.verts.new((0, depth, 0))
    for i in range(10):
        j = (i + 1) % 10
        bm.faces.new((af, rim_f[i], rim_f[j]))
        bm.faces.new((ab, rim_b[j], rim_b[i]))
        bm.faces.new((rim_f[i], rim_b[i], rim_b[j], rim_f[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bmesh(bm, "Star", M["gold"], smooth=False)
    md = ob.modifiers.new("Bevel", "BEVEL")
    md.width = 0.0012
    md.segments = 3
    md.limit_method = "ANGLE"
    md.angle_limit = math.radians(20)
    md.harden_normals = True
    apply_modifiers(ob)
    sharp_by_angle(ob, 30)
    return ob


def build_clubhouse():
    start = set(bpy.context.scene.objects)
    M = mats()
    base, zs = plinth_tiers([(0.112, 0.112, 0.032), (0.088, 0.088, 0.012)], M)
    pl = plaque(0.074, 0.017, 0, -0.056, 0.016, M)
    z = zs[-1][1]
    stem = [
        (0.0, 0.0), (0.0340, 0.0), (0.0355, 0.0015), (0.0355, 0.0060), (0.0335, 0.0080), (0.0290, 0.0100),
        (0.0230, 0.0140), (0.0175, 0.0200), (0.0130, 0.0290), (0.0102, 0.0400), (0.0088, 0.0550),
        (0.0082, 0.0800), (0.0084, 0.1000),
        # knop
        (0.0100, 0.1060), (0.0135, 0.1110), (0.0148, 0.1150), (0.0135, 0.1190), (0.0100, 0.1240),
        (0.0082, 0.1300), (0.0080, 0.1500),
        # cup collar that takes the star
        (0.0100, 0.1550), (0.0150, 0.1610), (0.0175, 0.1660), (0.0180, 0.1700), (0.0165, 0.1720),
        (0.0120, 0.1730), (0.0, 0.1730),
    ]
    revolve(stem, 64, "Stem", M["gold"], z0=z, sharp=50)
    R, r = 0.090, 0.037
    star = star_mesh(R, r, 0.020, 0.0045, M)
    zc = z + 0.173 + r * math.sin(math.radians(54)) * 0 + r - 0.006
    transform(star, Matrix.Translation((0, 0, zc)))
    objs = [o for o in new_meshes(start) if not o.name.startswith(("Plinth", "Plaque"))]
    join(objs, "Trophy")
    return pl


BUILDS = [("tabet", build_tabet), ("watertracker", build_watertracker), ("cvc", build_cvc), ("clubhouse", build_clubhouse)]
only = [s for s in os.environ.get("ONLY", "").split(",") if s]

stats = []
for key, fn in BUILDS:
    if only and key not in only:
        continue
    reset()
    pl = fn()
    bpy.context.view_layer.update()
    lo, hi = bounds()
    plo = [min((pl.matrix_world @ Vector(c))[i] for c in pl.bound_box) for i in range(3)]
    phi_ = [max((pl.matrix_world @ Vector(c))[i] for c in pl.bound_box) for i in range(3)]
    path = os.path.join(OUTDIR, f"trophy-{key}.glb")
    for o in bpy.context.scene.objects:
        if o.type == "MESH" and o.data.validate(verbose=False):
            print("VALIDATE fixed", key, o.name)
    tris = tri_count()
    export_glb(path, texcoords=True)
    three = lambda v: (v[0], v[2], -v[1])
    stats.append((key, tris, os.path.getsize(path),
                  [round(x, 4) for x in three(lo)], [round(x, 4) for x in three(hi)],
                  [round((a + b) / 2, 4) for a, b in zip(three(plo), three(phi_))],
                  [round(abs(b - a), 4) for a, b in zip(three(plo), three(phi_))]))
    for o in bpy.context.scene.objects:
        if o.type == "MESH":
            print("  MESH", key, o.name, [m.name for m in o.data.materials], "uv" if o.data.uv_layers else "",
                  [sum(1 for p in o.data.polygons if p.material_index == k) for k in range(len(o.data.materials))])

for s in stats:
    print("STAT", s[0], "tris", s[1], "bytes", s[2], "three-min", s[3], "three-max(z flipped)", s[4], "plaque centre", s[5], "plaque size", s[6])

if os.environ.get("RENDER", "1") == "1":
    reset()
    keys = [k for k, _ in BUILDS if not only or k in only]
    for i, (key, fn) in enumerate([b for b in BUILDS if b[0] in keys]):
        before = set(bpy.context.scene.objects)
        fn()
        new = [o for o in bpy.context.scene.objects if o not in before and o.type == "MESH"]
        for o in new:
            o.name = f"{key}_{o.name}"
            o.location.x += (i - (len(keys) - 1) / 2) * 0.27
    bpy.context.view_layer.update()
    bpy.context.scene.cycles.samples = 16
    preview(os.path.join(OUTDIR, "preview.png"), size=int(os.environ.get("SIZE", 1000)), elev=float(os.environ.get("ELEV", 8)), azim=float(os.environ.get("AZIM", 0)), dist_scale=float(os.environ.get("DIST", 1.75)))
