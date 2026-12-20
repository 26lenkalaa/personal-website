"""scarf.glb: a navy-and-white Tottenham bar scarf lying on a bookshelf shelf and draped over its front edge.

Replaces the two planes in `Scarf` (src/components/clubhouse/Bookshelf.tsx).
Origin = the Scarf group origin (bookshelf-local (0.55, 2.10, 0.10)).
Blender Z-up, metres. three.js point (tx, ty, tz) == Blender (tx, -tz, ty).
In Blender: shelf top at z = 0, shelf front edge at y = -0.09 (nosing r 6 mm), board z -0.0375..0,
next shelf down has its top at z = -0.50. Blender -Y is the front (faces the room).

Env: PREVIEW=0 skips renders; VIEWS=34,side,fold,fringe (default all).
"""
import sys, os, math, random, bisect
WD = "/private/tmp/claude-501/s/511598467265/scratchpad/blender"
sys.path.append(WD)
from common import *
from mathutils import Vector, Matrix

reset()
OUTD = os.path.join(OUT, "agent-cabinet")
os.makedirs(OUTD, exist_ok=True)
GLB = os.path.join(OUTD, "scarf.glb")
rng = random.Random(11)

# ---------------------------------------------------------------- materials
M_NAVY = material("ScarfNavy", srgb("#132257"), 0.0, 0.95)
M_WHITE = material("ScarfWhite", srgb("#f5f7fb"), 0.0, 0.95)
M_FRINGE = material("ScarfFringe", srgb("#f5f7fb"), 0.0, 0.95)
for _m in (M_NAVY, M_WHITE, M_FRINGE):
    _m.use_backface_culling = True  # closed meshes: export single-sided

# ---------------------------------------------------------------- shelf facts (Blender y, z)
FRONT_Y = -0.09
NOSE_R = 0.006
BOARD_T = 0.0375
LOWER_TOP = -0.50
LIFT = 0.0002                         # underside hovers 0.2 mm over the shelf top (no coplanar faces)

# ---------------------------------------------------------------- scarf design
HE, HC = 0.0024, 0.0030               # half thickness at the rounded edges / at the centre (pillowy knit tube)
W2 = 0.08                             # half width
RC = 0.0135                           # centreline bend radius over the nosing (inner 11.1 mm, outer 15.9 mm)
CN = (FRONT_Y + NOSE_R, -NOSE_R)      # nosing centre
CB = (CN[0], HE + LIFT - RC)          # bend centre straight below it: inner surface just clears the nosing top
Z_TOP = CB[1]                         # top of the hanging part (bend starts here)
Z_BOT = -0.430                        # bottom seam of the hanging end
NBARS, BAR = 11, 0.0613               # 11 bars of 6.13 cm, navy at both ends
L = NBARS * BAR                       # seam-to-seam length along the centreline

SWAY_Y, SWAY_X = 0.0095, 0.006        # bottom sways forward / sideways
WAVE_A, WAVE_L = 0.0042, 0.19         # gentle forward-only wave down the hanging part
TWIST = math.radians(8.0)             # twist at the bottom
CURL = 0.0035                         # one bottom corner curls forward this much
FLUTE = 0.0016                        # amplitude of the soft lengthwise flutes
CUP = 0.0026                          # hanging edges roll forward this much at mid height
NARROW = 0.025                        # knit narrows a little under its own weight
END_R = 0.0028                        # length over which the ends pinch to a sewn seam


def smooth(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- dense centreline (seam at the bottom -> back seam)
dense = []
SH = Z_TOP - Z_BOT
n_h = int(SH / 0.0005)
for i in range(n_h):
    z = Z_BOT + SH * i / n_h
    a = (Z_TOP - z) / SH
    q = Z_TOP - z
    dy = -SWAY_Y * a * a - WAVE_A * 0.5 * (1 - math.cos(2 * math.pi * q / WAVE_L))
    dense.append(Vector((SWAY_X * a * a, CB[0] - RC + dy, z)))
n_b = 120
for k in range(n_b):
    th = math.pi / 2 * k / n_b
    dense.append(Vector((0.0, CB[0] - RC * math.cos(th), CB[1] + RC * math.sin(th))))
for i in range(700):
    u = i * 0.0005
    xo = 0.009 * smooth(u / 0.24) ** 2          # lying part drifts gently sideways toward the back
    dense.append(Vector((xo, CB[0] + u, HE + LIFT)))
cum = [0.0]
for i in range(1, len(dense)):
    cum.append(cum[-1] + (dense[i] - dense[i - 1]).length)
S_HT = cum[n_h]               # arc length at the top of the hanging part
S_BE = cum[n_h + n_b]         # arc length where the lying part starts
assert cum[-1] > L + 0.01
tang = []
for i in range(len(dense)):
    a, b = dense[max(i - 1, 0)], dense[min(i + 1, len(dense) - 1)]
    tang.append((b - a).normalized())


def sample(s):
    i = min(max(bisect.bisect_right(cum, s) - 1, 0), len(cum) - 2)
    f = (s - cum[i]) / (cum[i + 1] - cum[i])
    P = dense[i].lerp(dense[i + 1], f)
    T = tang[i].lerp(tang[i + 1], f).normalized()
    return P, T


def hang_a(s):  # 0 at the top of the hanging part, 1 at the bottom seam
    return min(max(1 - s / S_HT, 0.0), 1.0)


def twist(s):
    return TWIST * hang_a(s) ** 1.6


def cup(s):
    return CUP * math.sin(math.pi * hang_a(s)) if s < S_HT else 0.0


def crown_bot(s):  # the underside is flat where it rests on the shelf and in the bend, pillowy where it hangs
    return smooth((S_HT - s) / 0.03) if s < S_HT else 0.0


def wscale(s):
    return 1 - NARROW * math.sin(math.pi * hang_a(s)) ** 1.5 if s < S_HT else 1.0


def corner(s, w):  # the free bottom corner on the +x side curls forward a little
    return CURL * smooth((w - 0.02) / 0.06) ** 2 * smooth((0.075 - s) / 0.075)


def thick(s):
    d = min(s, L - s)
    return 1.0 if d >= END_R else math.sqrt(max(d, 0.0) / END_R)


def ruck(s, w):  # a soft diagonal ruck in the lying part, lifting the whole fabric ~1.8 mm
    u = s - S_BE
    if u <= 0:
        return 0.0
    return 0.0018 * math.exp(-((u - 0.135 + 0.12 * w) / 0.024) ** 2) * smooth(u / 0.03)


def flute(s, w):  # soft lengthwise flutes across the hanging width, stronger toward the weighted bottom
    if s >= S_HT:
        return 0.0
    env = smooth((S_HT - s) / 0.08) * (0.35 + 0.65 * hang_a(s))
    return FLUTE * env * math.sin(2 * math.pi * (w + 0.013) / 0.072 + 4.0 * s)


def offset_n(s, w):  # mid-surface offset along the section normal
    return cup(s) * (w / W2) ** 2 + ruck(s, w) + corner(s, w) + flute(s, w)


def frame(s):
    P, T = sample(s)
    N0 = Vector((0.0, -T.z, T.y))
    N = (N0 - N0.dot(T) * T).normalized()
    W = T.cross(N).normalized()
    tau = twist(s)
    N, W = N * math.cos(tau) + W * math.sin(tau), W * math.cos(tau) - N * math.sin(tau)
    return P, T, N, W


def body_mid(s, w):
    P, T, N, W = frame(s)
    return P + W * w + N * offset_n(s, w)


# ---------------------------------------------------------------- ring stations
S = [0.0, 0.0007, 0.0016, END_R]
s = END_R
while True:
    if s < S_HT - 0.015:
        step = 0.0098
    elif s < S_BE + 0.012:
        step = 0.0026
    elif abs(s - S_BE - 0.135) < 0.05:
        step = 0.0075
    else:
        step = 0.012
    s += step
    if s > L - END_R - 0.002:
        break
    S.append(s)
S += [L - END_R, L - 0.0016, L - 0.0007, L]
bounds = [k * BAR for k in range(1, NBARS)]
S = [x for x in S if all(abs(x - b) > 0.0018 for b in bounds)] + bounds
S = sorted(S)

# ---------------------------------------------------------------- body mesh
NCOL = 16
bm = bmesh.new()
uvs = {}
rings = []
frames = []
for s in S:
    P, T, N, W = frame(s)
    frames.append((P, T, N, W))
    w2 = W2 * wscale(s)
    we = w2 - HE
    cb, th, cp = crown_bot(s), thick(s), cup(s)
    pts = []
    for j in range(NCOL + 1):
        w = -we + 2 * we * j / NCOL
        b = (1 - (w / we) ** 2) ** 2
        pts.append((w, HE + (HC - HE) * b))
    for ad in (60, 30, 0, -30, -60):
        al = math.radians(ad)
        pts.append((we + HE * math.cos(al), HE * math.sin(al)))
    for j in range(NCOL, -1, -1):
        w = -we + 2 * we * j / NCOL
        b = (1 - (w / we) ** 2) ** 2
        pts.append((w, -(HE + (HC - HE) * b * cb)))
    for ad in (240, 210, 180, 150, 120):
        al = math.radians(ad)
        pts.append((-we + HE * math.cos(al), HE * math.sin(al)))
    ring = []
    for w, nn in pts:
        nn = nn * th + offset_n(s, w)
        v = bm.verts.new(P + W * w + N * nn)
        uvs[v] = ((w + w2) / (2 * w2), min(max(s / L, 0.0), 1.0))
        ring.append(v)
    rings.append(ring)
NL = len(rings[0])
for r in range(len(rings) - 1):
    smid = 0.5 * (S[r] + S[r + 1])
    mi = min(int(smid / BAR), NBARS - 1) % 2      # 0 navy, 1 white
    a, b = rings[r], rings[r + 1]
    for i in range(NL):
        f = bm.faces.new((a[i], a[(i + 1) % NL], b[(i + 1) % NL], b[i]))
        f.material_index = mi
# the end rings have zero thickness: weld top and bottom into a sewn seam
bmesh.ops.remove_doubles(bm, verts=rings[0] + rings[-1], dist=1e-6)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
uvl = bm.loops.layers.uv.new("UVMap")
for f in bm.faces:
    for lp in f.loops:
        lp[uvl].uv = uvs[lp.vert]
body = obj_from_bmesh(bm, "Scarf", None)
body.data.materials.append(M_NAVY)
body.data.materials.append(M_WHITE)

# ---------------------------------------------------------------- fringe
def bundle(bm, centres, radii, amps, U0, fx, fy, turns, phase, sides, rest=False):
    """Twisted 3-ply tassel along `centres`. The ring vertices rotate with the twist, so the three plies
    run along vertex lines and read as clean helices even with few rings. U0: reference up for the section."""
    n = len(centres)
    clen = [0.0]
    for i in range(1, n):
        clen.append(clen[-1] + (centres[i] - centres[i - 1]).length)
    rs = []
    Ds = []
    for i, c in enumerate(centres):
        D = (centres[min(i + 1, n - 1)] - centres[max(i - 1, 0)]).normalized()
        U = (U0 - U0.dot(D) * D).normalized()
        V = D.cross(U).normalized()
        al = phase + 2 * math.pi * turns * clen[i] / clen[-1]
        cos_ = []
        for k in range(sides):
            lobe = math.cos(3 * 2 * math.pi * k / sides)
            ph = 2 * math.pi * k / sides + al
            rr = radii[i] * (1 + amps[i] * lobe)
            cos_.append(c + U * (rr * math.cos(ph) * fx) + V * (rr * math.sin(ph) * fy))
        if rest:  # lies on the shelf: lift/drop each ring so its lowest point sits on the shelf (+LIFT)
            dz = LIFT - min(p.z for p in cos_)
            cos_ = [p + Vector((0, 0, dz)) for p in cos_]
            centres[i] = c + Vector((0, 0, dz))
        rs.append([bm.verts.new(p) for p in cos_])
        Ds.append(D)
    for i in range(n - 1):
        for k in range(sides):
            bm.faces.new((rs[i][k], rs[i][(k + 1) % sides], rs[i + 1][(k + 1) % sides], rs[i + 1][k]))
    top = bm.verts.new(centres[0] - Ds[0] * radii[0] * 0.5)
    tip = bm.verts.new(centres[-1] + Ds[-1] * radii[-1] * 0.35)
    for k in range(sides):
        bm.faces.new((rs[0][(k + 1) % sides], rs[0][k], top))
        bm.faces.new((rs[-1][k], rs[-1][(k + 1) % sides], tip))


def profile(length, step=0.0033):
    """Stations along a tassel (d from the seam, <0 inside the body), radii, ply (lobe) amplitudes."""
    ds = [-0.005, -0.0015, 0.0012, 0.0040, 0.0070, 0.0100]
    m = max(2, round((length - 0.005 - 0.0135) / step))
    ds += [0.0135 + (length - 0.005 - 0.0135) * i / m for i in range(m + 1)]
    ds += [length - 0.002, length]
    rad, amp = [], []
    for d in ds:
        r = 0.0021 + (0.0042 - 0.0021) * smooth((d + 0.0015) / 0.0062)       # gathered where it leaves the seam
        r += 0.0005 * math.exp(-((d - 0.0068) / 0.0022) ** 2)              # small knot bulge
        r += 0.0001 * math.sin(d * 170 + length * 900)
        r += 0.0008 * smooth((d - (length - 0.007)) / 0.007)                # cut yarn ends splay a little
        rad.append(r)
        amp.append(0.08 + 0.18 * smooth((d + 0.001) / 0.008) + 0.08 * smooth((d - (length - 0.007)) / 0.007))
    return ds, rad, amp


fbm = bmesh.new()
NB = 8
PITCH = 0.0186
X = Vector((1, 0, 0))
# hanging end: tassels hang straight down from the bottom seam
P0, T0, N0_, W0 = frames[0]
hang_tips = []
for i in range(NB):
    wi = (i - (NB - 1) / 2) * PITCH + rng.uniform(-0.0012, 0.0012)
    attach = body_mid(0.0, wi)
    length = 0.046 + rng.uniform(-0.003, 0.003)
    D = Vector((rng.uniform(-0.015, 0.015), rng.uniform(-0.014, 0.0), -1)).normalized()
    ds, rad, amp = profile(length)
    centres = [body_mid(-d, wi) if d < 0 else attach + D * d for d in ds]
    bundle(fbm, centres, rad, amp, X, 1.0, 1.0, 1.2 + rng.uniform(-0.2, 0.2), rng.uniform(0, 6.3), 12)
    hang_tips.append(centres[-1].z)
# back end: tassels lie on the shelf, fanned a little
PL, TL, NL_, WL = frames[-1]
Z = Vector((0, 0, 1))
TLh = Vector((TL.x, TL.y, 0)).normalized()
for i in range(NB):
    wi = (i - (NB - 1) / 2) * PITCH + rng.uniform(-0.001, 0.001)
    attach = body_mid(L, wi)
    length = 0.043 + rng.uniform(-0.004, 0.003)
    fan = math.radians((i - (NB - 1) / 2) * 2.0 + rng.uniform(-2.5, 2.5))
    curl = math.radians(rng.uniform(-6, 6))
    ds, rad, amp = profile(length, 0.0045)
    centres = []
    for d in ds:
        ang = fan + curl * max(d, 0) / length
        Dd = Matrix.Rotation(ang, 3, "Z") @ TLh
        if d <= 0:
            centres.append(body_mid(L + d, wi))
        else:
            # integrate the gently curling direction
            k = len(centres)
            c = centres[-1] + Dd * (d - ds[k - 1])
            c.z = LIFT + rad[k] * (1 + amp[k]) * 0.8 + 0.0001   # rests on the shelf: a ply crest just clears it
            centres.append(c)
    bundle(fbm, centres, rad, amp, Z, 0.8, 1.06, 1.1 + rng.uniform(-0.2, 0.2), rng.uniform(0, 6.3), 12)
bmesh.ops.recalc_face_normals(fbm, faces=fbm.faces)
fringe = obj_from_bmesh(fbm, "Fringe", M_FRINGE)

# ---------------------------------------------------------------- checks
bpy.context.view_layer.update()


def sdf_board(y, z, ztop, r_top=NOSE_R):
    """Signed distance (2D) to a shelf board: y in [FRONT_Y, 0.30], z in [ztop - BOARD_T, ztop], top-front corner rounded."""
    cy, cz = (FRONT_Y + 0.30) / 2, ztop - BOARD_T / 2
    hy, hz = (0.30 - FRONT_Y) / 2, BOARD_T / 2
    r = r_top if (y < cy and z > cz) else 0.0
    qy, qz = abs(y - cy) - (hy - r), abs(z - cz) - (hz - r)
    out = math.hypot(max(qy, 0), max(qz, 0))
    return out + min(max(qy, qz), 0) - r


print("=" * 70)
allv = [(o.name, v.co.copy()) for o in (body, fringe) for v in o.data.vertices]
for o in (body, fringe):
    me = o.data
    me.calc_loop_triangles()
    cs = [v.co for v in me.vertices]
    lo = [min(c[i] for c in cs) for i in range(3)]
    hi = [max(c[i] for c in cs) for i in range(3)]
    bmc = bmesh.new()
    bmc.from_mesh(me)
    bad = sum(1 for e in bmc.edges if len(e.link_faces) != 2)
    bmc.free()
    print(f"{o.name:7s} verts={len(me.vertices):5d} tris={len(me.loop_triangles):5d} non-manifold={bad} mats={[m.name for m in me.materials]} "
          f"uv={len(me.uv_layers)}  Blender X {lo[0]:+.4f}..{hi[0]:+.4f} Y {lo[1]:+.4f}..{hi[1]:+.4f} Z {lo[2]:+.4f}..{hi[2]:+.4f}")
print("triangles:", tri_count(), " rings:", len(S), " L:", round(L, 4), " S_HT", round(S_HT, 4), " S_BE", round(S_BE, 4))
d_top = min((sdf_board(c.y, c.z, 0.0), n, tuple(round(x, 4) for x in c)) for n, c in allv)
d_low = min((sdf_board(c.y, c.z, LOWER_TOP), n, tuple(round(x, 4) for x in c)) for n, c in allv)
print("min distance to the shelf board:", d_top)
print("min distance to the lower shelf:", d_low)
d_nose = min((sdf_board(c.y, c.z, 0.0), n, tuple(round(x, 4) for x in c)) for n, c in allv if c.y < CN[0] and c.z < 0.02)
print("min distance to the nosing/front face (y < -0.084):", d_nose)
hang = [c for n, c in allv if c.z < -0.0005 and c.y < FRONT_Y + 0.001]
print("hanging part: max Blender y (closest to the shelf front plane y=-0.09):", round(max(c.y for c in hang), 5),
      "-> clearance", round(FRONT_Y - max(c.y for c in hang), 5))
face = [c for c in hang if -BOARD_T < c.z < -NOSE_R]
print("beside the flat board face (z -0.0375..-0.006): max y", round(max(c.y for c in face), 5), "-> clearance", round(FRONT_Y - max(c.y for c in face), 5))
for nm in ("Scarf", "Fringe"):
    below = [c for n, c in allv if n == nm and c.z < -BOARD_T]
    print(f"{nm} in front of the open compartment: max y", round(max(c.y for c in below), 5), "-> clearance", round(FRONT_Y - max(c.y for c in below), 5))
zmin = min(c.z for n, c in allv)
print("lowest point z", round(zmin, 5), "-> above lower shelf top by", round(zmin - LOWER_TOP, 5))
print("hanging tassel tips z:", [round(z, 4) for z in hang_tips])
ly = [c for n, c in allv if c.z < 0.02 and c.y > FRONT_Y + NOSE_R]
print("lying part: min z", round(min(c.z for c in ly), 5), " back end y", round(max(c.y for n, c in allv if n == 'Scarf'), 4),
      " fringe back y", round(max(c.y for n, c in allv), 4))
print("seams: bottom P", tuple(round(x, 4) for x in frames[0][0]), " back P", tuple(round(x, 4) for x in frames[-1][0]))
uvl_ = body.data.uv_layers.active.data
us = [d.uv[0] for d in uvl_]
vs = [d.uv[1] for d in uvl_]
print(f"body UV u {min(us):.3f}..{max(us):.3f}  v {min(vs):.3f}..{max(vs):.3f}")
print("bar boundaries (s):", [round(b, 4) for b in bounds])
print("=" * 70)

export_glb(GLB, texcoords=True)
GLB_SIZE = os.path.getsize(GLB)

# ---------------------------------------------------------------- previews (temporary shelf, never exported)
if os.environ.get("PREVIEW", "1") == "1":
    M_WOOD = material("PreviewWood", srgb("#8a6a4a"), 0.0, 0.6)

    def shelf(name, ztop, x0=-0.34, x1=0.34):
        prof = [(FRONT_Y, ztop - BOARD_T), (0.30, ztop - BOARD_T), (0.30, ztop)]
        for k in range(9):
            t = math.pi / 2 * k / 8
            prof.append((CN[0] - NOSE_R * math.sin(t), ztop + CN[1] + NOSE_R * math.cos(t)))
        b = bmesh.new()
        e0 = [b.verts.new((x0, y, z)) for y, z in prof]
        e1 = [b.verts.new((x1, y, z)) for y, z in prof]
        n = len(prof)
        for k in range(n):
            b.faces.new((e0[k], e0[(k + 1) % n], e1[(k + 1) % n], e1[k]))
        b.faces.new(e0)
        b.faces.new(list(reversed(e1)))
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        o = obj_from_bmesh(b, name, M_WOOD)
        o.data.set_sharp_from_angle(angle=math.radians(30))
        return o

    shelf("PreviewShelf", 0.0)
    shelf("PreviewLowerShelf", LOWER_TOP)
    import common

    def preview_ortho(path, ortho_scale, **kw):
        src = open(common.__file__).read()
        src = src[src.index("def preview("):src.index("def export_glb(")]
        src = src.replace("def preview(", "def _preview_ortho(").replace(
            "cam.lens = 70", "cam.type = 'ORTHO'; cam.ortho_scale = OS")
        ns = dict(common.__dict__, OS=ortho_scale)
        exec(src, ns)
        ns["_preview_ortho"](path, **kw)

    views = os.environ.get("VIEWS", "34,side,sidefold,fold,fringe,below,back").split(",")
    if "34" in views:
        preview(os.path.join(OUTD, "scarf_34.png"), elev=16, azim=35, dist_scale=1.1, target=Vector((0.0, -0.05, -0.23)))
    if "side" in views:
        preview_ortho(os.path.join(OUTD, "scarf_side.png"), 0.62, elev=0, azim=90, dist_scale=1.5, target=Vector((0.0, 0.04, -0.25)))
    if "sidefold" in views:  # orthographic close-up of the wrap over the nosing
        preview_ortho(os.path.join(OUTD, "scarf_side_fold.png"), 0.075, elev=0, azim=90, dist_scale=1.5, target=Vector((0.0, -0.075, -0.012)))
    if "back" in views:  # the far end lying on the shelf with its fringe
        preview(os.path.join(OUTD, "scarf_back.png"), elev=40, azim=25, dist_scale=0.36, target=Vector((0.01, 0.14, 0.0)))
    if "fold" in views:
        preview(os.path.join(OUTD, "scarf_fold.png"), elev=24, azim=58, dist_scale=0.2, target=Vector((0.05, -0.085, -0.008)))
    if "fringe" in views:
        preview(os.path.join(OUTD, "scarf_fringe.png"), elev=6, azim=28, dist_scale=0.33, target=Vector((0.0, -0.105, -0.45)))
    if "below" in views:  # roughly how the room camera sees it (the shelf sits above eye height)
        preview(os.path.join(OUTD, "scarf_below.png"), elev=-14, azim=20, dist_scale=1.1, target=Vector((0.0, -0.06, -0.22)))

# ---------------------------------------------------------------- re-import the GLB and report in three.js coordinates
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)
print("=" * 70)
print("RE-IMPORT", GLB, GLB_SIZE, "bytes")
tot = 0
for o in bpy.context.scene.objects:
    if o.type != "MESH":
        continue
    me = o.data
    me.calc_loop_triangles()
    tot += len(me.loop_triangles)
    ws = [o.matrix_world @ v.co for v in me.vertices]
    th = [(c.x, c.z, -c.y) for c in ws]
    lo = [min(c[i] for c in th) for i in range(3)]
    hi = [max(c[i] for c in th) for i in range(3)]
    l = o.matrix_world.translation
    print(f"node {o.name:7s} loc(three) ({l.x:+.4f}, {l.z:+.4f}, {-l.y:+.4f})  tris {len(me.loop_triangles):5d}  "
          f"mats {[m.name for m in me.materials]}  uv layers {len(me.uv_layers)}")
    print(f"     bbox(three) x {lo[0]:+.4f}..{hi[0]:+.4f}  y {lo[1]:+.4f}..{hi[1]:+.4f}  z {lo[2]:+.4f}..{hi[2]:+.4f}")
print("total triangles", tot, " file size", GLB_SIZE, "bytes")
print("=" * 70)
