"""A pair of contoured shin guards, posed leaning on a locker's top shelf.

Each pad is built from structured meshes: concentric copies of a shield outline
mapped onto a curved (cylindrical, lengthwise-bowed) surface, with rounded rims.
Parts: white hard shell, deep-navy foam backing peeking past its edge, a raised
navy-soft panel, and a thin gold diagonal stripe. The right pad is mirrored for
the left one. The lean and splay from Lockers.tsx are baked in; origin = bottom
centre of the pair's footprint, both pads resting on z = 0.

Env: TAG (png prefix), EXPORT (glb path), RENDER=0 to skip renders,
HT (max posed height, m), LEAN (rad), W (shell arc width, m).
"""
import sys, os, math
sys.path.append("/private/tmp/claude-501/s/511598467265/scratchpad/blender")
from common import *
import numpy as np
from mathutils import Matrix, Vector

OUTD = os.path.join(OUT, "agent-shelf")
os.makedirs(OUTD, exist_ok=True)
TAG = os.environ.get("TAG", "shinpads_v1")

W = float(os.environ.get("W", "0.072"))          # shell arc width at its widest
H_TARGET = float(os.environ.get("HT", "0.122"))  # posed height (header underside is 0.1275 above the shelf)
LEAN = float(os.environ.get("LEAN", "0.25"))
SPLAY = {"L": -0.06, "R": 0.08}                  # three.js rotation-z per pad
XPOS = {"L": -0.05, "R": 0.05}

N_OUT = 76      # outline points for shell / foam
N_PANEL = 48
R0, R1 = 0.037, 0.045   # wrap radius at the bottom (ankle) and top
BOW = 0.003             # lengthwise contour: ends sit 3 mm behind the middle
ASYM = 0.06             # the top is cut on a slight slant (mirrored per pad)

T_SHELL, RR = 0.003, 0.0015                     # shell thickness, front rim radius
PEEK, RF, DF0, DF1 = 0.0016, 0.0018, 0.0024, 0.0068  # foam: peek past shell, rim radius, front/back depth

# ---------------------------------------------------------------- outline (2D, normalised)
HALF = [(0, 0), (0.22, 0.008), (0.38, 0.034), (0.49, 0.078), (0.56, 0.14), (0.63, 0.25),
        (0.76, 0.42), (0.88, 0.60), (0.96, 0.74), (0.975, 0.83), (0.91, 0.92), (0.73, 0.978), (0.40, 0.998)]
CTRL = HALF + [(0, 1.0)] + [(-u, v) for u, v in reversed(HALF[1:])]


def cr_centripetal(P, per=40, alpha=0.5):
    P = np.asarray(P, float)
    n = len(P)
    out = []
    for i in range(n):
        p0, p1, p2, p3 = P[(i - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]
        t0 = 0.0
        t1 = t0 + np.linalg.norm(p1 - p0) ** alpha
        t2 = t1 + np.linalg.norm(p2 - p1) ** alpha
        t3 = t2 + np.linalg.norm(p3 - p2) ** alpha
        for t in np.linspace(t1, t2, per, endpoint=False):
            A1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1
            A2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
            A3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
            B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2
            B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3
            out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    return np.array(out)


def resample(D, n, beta=0.004):
    """n points along a closed polyline, denser where it turns; starts at D[0]."""
    nxt = np.roll(D, -1, 0)
    seg = np.linalg.norm(nxt - D, axis=1)
    tang = (nxt - D) / seg[:, None]
    ang = np.arctan2(tang[:, 1], tang[:, 0])
    turn = np.abs((np.roll(ang, -1) - ang + np.pi) % (2 * np.pi) - np.pi)
    w = seg + beta * turn
    cum = np.concatenate([[0], np.cumsum(w)])
    Dc = np.vstack([D, D[:1]])
    tg = np.linspace(0, cum[-1], n, endpoint=False)
    return np.stack([np.interp(tg, cum, Dc[:, 0]), np.interp(tg, cum, Dc[:, 1])], 1)


def normals2d(O):
    """Outward normals of a counter-clockwise closed outline."""
    t = np.roll(O, -1, 0) - np.roll(O, 1, 0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    return np.stack([t[:, 1], -t[:, 0]], 1)


def smoothstep(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def shield(n, L, sx, sy, oy):
    """The shield outline scaled into a box (half-width sx, height sy, bottom at oy), in (s, h) metres."""
    P = np.array([(u * sx, oy + v * sy) for u, v in CTRL])
    D = cr_centripetal(P)
    O = resample(D, n)
    return O


def slant(O, L):
    s, h = O[:, 0], O[:, 1]
    return np.stack([s, h + ASYM * s * smoothstep((h / L - 0.5) / 0.5)], 1)


# ---------------------------------------------------------------- curved surface
def surf(sh, d, L):
    """(s, h) on the shell's front surface, pushed d metres back along its normal."""
    s, h = sh[..., 0], sh[..., 1]

    def F(s, h):
        R = R0 + (R1 - R0) * np.clip(h / L, 0, 1)
        th = s / R
        return np.stack([R * np.sin(th), R * (1 - np.cos(th)) + BOW * (2 * h / L - 1) ** 2, h], -1)

    e = 1e-5
    P = F(s, h)
    Fs = (F(s + e, h) - F(s - e, h)) / (2 * e)
    Fh = (F(s, h + e) - F(s, h - e)) / (2 * e)
    n = np.cross(Fh, Fs)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return P + np.asarray(d)[..., None] * n


# ---------------------------------------------------------------- mesh assembly
def strip(rings, cap_start=None, cap_end=None):
    """Quads between consecutive closed rings (same point count), with optional fans."""
    V = []
    F = []
    n = len(rings[0])
    idx = []
    for r in rings:
        idx.append(list(range(len(V), len(V) + n)))
        V.extend(r.tolist())
    for a, b in zip(idx, idx[1:]):
        for j in range(n):
            k = (j + 1) % n
            F.append((a[j], a[k], b[k], b[j]))
    if cap_start is not None:
        c = len(V)
        V.append(list(cap_start))
        r = idx[0]
        for j in range(n):
            F.append((c, r[(j + 1) % n], r[j]))
    if cap_end is not None:
        c = len(V)
        V.append(list(cap_end))
        r = idx[-1]
        for j in range(n):
            F.append((r[j], r[(j + 1) % n], c))
    return np.array(V), F


def face_normal(V, f):
    a, b, c = V[f[0]], V[f[1]], V[f[2]]
    return np.cross(b - a, c - a)


def orient(V, F, fi, want):
    """Flip all faces if face fi does not point along `want`."""
    if np.dot(face_normal(V, F[fi]), want) < 0:
        F = [tuple(reversed(f)) for f in F]
    return F


def merge(pieces):
    V, F = [], []
    for v, f in pieces:
        off = len(V)
        V.extend(v.tolist())
        F.extend([tuple(i + off for i in face) for face in f])
    return np.array(V), F


def clip_halfplane(O, a, b, c):
    """Keep the part of a closed polygon where a*s + b*h >= c."""
    out = []
    n = len(O)
    for i in range(n):
        P, Q = O[i], O[(i + 1) % n]
        fp, fq = a * P[0] + b * P[1] - c, a * Q[0] + b * Q[1] - c
        if fp >= 0:
            out.append(P)
        if (fp >= 0) != (fq >= 0):
            out.append(P + fp / (fp - fq) * (Q - P))
    return np.array(out)


def line_hits(O, p, d):
    """Where the line p + t*d crosses a closed polygon: sorted t values."""
    ts = []
    n = len(O)
    nd = np.array([-d[1], d[0]])
    for i in range(n):
        P, Q = O[i], O[(i + 1) % n]
        fp, fq = np.dot(P - p, nd), np.dot(Q - p, nd)
        if (fp >= 0) != (fq >= 0):
            X = P + fp / (fp - fq) * (Q - P)
            ts.append(np.dot(X - p, d))
    return sorted(ts)


def chaikin(P, it=3):
    for _ in range(it):
        Q = np.roll(P, -1, 0)
        P = np.stack([0.75 * P + 0.25 * Q, 0.25 * P + 0.75 * Q], 1).reshape(-1, 2)
    return P


def rounded(P, n, coarse=0.005):
    """Round a polygon's corners (resample coarsely, Chaikin), then resample to n points."""
    per = np.sum(np.linalg.norm(np.roll(P, -1, 0) - P, axis=1))
    P = resample(P, max(int(per / coarse), 12), beta=0.0)
    return resample(chaikin(P), n)


def capsule(p0, p1, hw, n_cap=8, n_side=10):
    """Closed CCW outline of a stadium shape from p0 to p1, half-width hw."""
    ax = (p1 - p0) / np.linalg.norm(p1 - p0)
    nm = np.array([-ax[1], ax[0]])
    pts = []
    for i in range(n_cap + 1):
        a = -math.pi / 2 + i / n_cap * math.pi
        pts.append(p1 + hw * (math.cos(a) * ax + math.sin(a) * nm))
    for i in range(1, n_side):
        pts.append(p1 + hw * nm + (p0 - p1) * i / n_side)
    for i in range(n_cap + 1):
        a = math.pi / 2 + i / n_cap * math.pi
        pts.append(p0 + hw * (math.cos(a) * ax + math.sin(a) * nm))
    for i in range(1, n_side):
        pts.append(p0 - hw * nm + (p1 - p0) * i / n_side)
    return np.array(pts)


def decal(S, L, top, bottom, hw, n_cap, bevel=0.0003):
    """A thin raised plate (a capsule() outline) on the shell: flat top `top` m proud,
    sides sinking `bottom` m in. The top is closed with a ladder across its width, so
    faces run square to the stripe and follow the shell's curve without twisting."""
    sn = normals2d(S)
    M = len(S)
    rings = [surf(S - 0.55 * hw * sn, np.full(M, -top), L), surf(S - bevel * sn, np.full(M, -top), L)]
    rings.append(surf(S, np.full(M, -top * 0.45), L))
    rings.append(surf(S + 0.0001 * sn, np.full(M, bottom), L))
    V, F = strip(rings)
    t1 = n_cap // 2
    for j in range(M // 2):
        q = [(t1 - j) % M, (t1 - j - 1) % M, (t1 + j + 1) % M, (t1 + j) % M]
        q = [a for i, a in enumerate(q) if a != q[i - 1]]  # degenerate quads at the tips -> triangles
        F.append(tuple(q))
    return V, orient(V, F, len(F) // 2, np.array([0, -1, 0]))


SLOPE = 0.22     # the panel's lower edge and the gold stripe rise toward the outer side
MARGIN = 0.0055  # white shell left around the panel


def build_pad(L):
    """One (right) pad in its local frame: x across, -y front, z up, bottom near z = 0."""
    parts = {}
    O = slant(shield(N_OUT, L, W / 2, L, 0.0), L)
    n2 = normals2d(O)
    C = np.array([0.0, 0.56 * L])

    # --- hard shell: front face, then the rounded rim rolling back to its thickness
    O_in = O - RR * n2
    rings = []
    for k in (0.14, 0.32, 0.5, 0.66, 0.8, 0.9, 0.97, 1.0):
        rings.append(surf(C + k * (O_in - C), np.zeros(len(O)), L))
    for a in (30, 60, 90):
        a = math.radians(a)
        rings.append(surf(O_in + RR * math.sin(a) * n2, np.full(len(O), RR * (1 - math.cos(a))), L))
    rings.append(surf(O, np.full(len(O), T_SHELL), L))
    V, F = strip(rings, cap_start=surf(C, np.array(0.0), L))
    parts["shell"] = (V, orient(V, F, len(F) - 1, np.array([0, -1, 0])))

    # --- foam backing: hidden front annulus, rounded rim, back face
    Of = O + PEEK * n2
    Of_in = Of - RF * n2
    rings = [surf(O - 0.004 * n2, np.full(len(O), DF0), L), surf(Of_in, np.full(len(O), DF0), L)]
    for a in (30, 60, 90):
        a = math.radians(a)
        rings.append(surf(Of_in + RF * math.sin(a) * n2, np.full(len(O), DF0 + RF * (1 - math.cos(a))), L))
    for a in (0, 30, 60, 90):
        a = math.radians(a)
        rings.append(surf(Of_in + RF * math.cos(a) * n2, np.full(len(O), DF1 - RF + RF * math.sin(a)), L))
    for k in (0.8, 0.55, 0.28):
        rings.append(surf(C + k * (Of_in - C), np.full(len(O), DF1), L))
    V, F = strip(rings, cap_end=surf(C, np.array(DF1), L))
    foam = [(V, orient(V, F, len(F) - 1, np.array([0, 1, 0])))]

    # --- raised navy panel: the outline inset, cut off below by a rising diagonal
    inset = O - MARGIN * n2
    h0 = 0.40 * L
    P = rounded(clip_halfplane(inset, -SLOPE, 1.0, h0), N_PANEL)
    np2 = normals2d(P)
    Cp = P.mean(0)
    P_in = P - 0.0007 * np2
    DP = 0.0011
    CROWN = 0.0008
    rings = [surf(Cp + k * (P_in - Cp), np.full(len(P), -DP - CROWN * (1 - k * k)), L) for k in (0.3, 0.62, 0.86, 1.0)]
    rings.append(surf(P - 0.0002 * np2, np.full(len(P), -DP + 0.00025), L))
    rings.append(surf(P, np.full(len(P), -DP + 0.0007), L))
    rings.append(surf(P + 0.0001 * np2, np.full(len(P), 0.0006), L))
    V, F = strip(rings, cap_start=surf(Cp, np.array(-DP - CROWN), L))
    parts["panel"] = (V, orient(V, F, len(F) - 1, np.array([0, -1, 0])))

    # --- thin gold stripe just under the panel, parallel to its lower edge
    d = np.array([1.0, SLOPE]) / math.hypot(1.0, SLOPE)
    p = np.array([0.0, h0 - 0.0042])
    t0, t1 = line_hits(inset, p, d)[0], line_hits(inset, p, d)[-1]
    parts["gold"] = decal(capsule(p + t0 * d, p + t1 * d, 0.0012, n_side=16), L, 0.0007, 0.0006, 0.0012, 8)

    # --- vent slots below, the dark foam showing through
    for hc, half in ((0.27, 0.0075), (0.205, 0.0064), (0.14, 0.0052)):
        c = np.array([0.0, hc * L])
        foam.append(decal(capsule(c - half * d, c + half * d, 0.0013, n_cap=6, n_side=5), L, 0.0002, 0.0004, 0.0013, 6, bevel=0.0001))
    parts["foam"] = merge(foam)
    return parts


def three_to_blender(rx, ry, rz):
    R3 = Matrix.Rotation(rx, 3, "X") @ Matrix.Rotation(ry, 3, "Y") @ Matrix.Rotation(rz, 3, "Z")
    M = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
    return np.array(M @ R3 @ M.inverted())


def pose_pair(parts):
    """Mirror for the left pad, rotate both about their centres, rest them on z = 0."""
    allv = np.vstack([v for v, _ in parts.values()])
    pivot = (allv.min(0) + allv.max(0)) / 2
    out = {}
    heights = {}
    for side in ("L", "R"):
        Rb = three_to_blender(-LEAN, 0.0, SPLAY[side])
        posed = {}
        for name, (V, F) in parts.items():
            V = V - pivot
            if side == "L":
                V = V * np.array([-1, 1, 1])
                F = [tuple(reversed(f)) for f in F]
            V = V @ Rb.T + np.array([XPOS[side], 0, 0])
            posed[name] = (V, F)
        zmin = min(v[:, 2].min() for v, _ in posed.values())
        zmax = max(v[:, 2].max() for v, _ in posed.values())
        heights[side] = zmax - zmin
        for name in posed:
            V, F = posed[name]
            posed[name] = (V - np.array([0, 0, zmin]), F)
        out[side] = posed
    ys = np.concatenate([v[:, 1] for p in out.values() for v, _ in p.values()])
    yc = (ys.min() + ys.max()) / 2
    for side in out:
        for name in out[side]:
            V, F = out[side][name]
            out[side][name] = (V - np.array([0, yc, 0]), F)
    return out, heights


# ---------------------------------------------------------------- size so the posed pair clears the header
lo, hi = 0.08, 0.17
for _ in range(30):
    L = (lo + hi) / 2
    _, hts = pose_pair(build_pad(L))
    if max(hts.values()) > H_TARGET:
        hi = L
    else:
        lo = L
L = lo
pad = build_pad(L)
pair, hts = pose_pair(pad)
print(f"pad length L = {L:.4f} m, posed heights L/R = {hts['L']:.4f} / {hts['R']:.4f}")
V = np.vstack([v for v, _ in pad.values()])
print("unposed pad bbox (m):", np.round(V.max(0) - V.min(0), 4))

# ---------------------------------------------------------------- Blender objects (one per material)
reset()
MATS = {
    "shell": material("ShinShell_White", srgb("#f5f7fb"), 0.0, 0.36),
    "foam": material("ShinFoam_DeepNavy", srgb("#0c1636"), 0.0, 0.88),
    "panel": material("ShinPanel_NavySoft", srgb("#24357a"), 0.0, 0.6),
    "gold": material("ShinAccent_Gold", srgb("#c9a55a"), 0.85, 0.32),
}
NAMES = {"shell": "ShinShell", "foam": "ShinFoam", "panel": "ShinPanel", "gold": "ShinGold"}
SHARP = {"shell": 70, "foam": 70, "panel": 50, "gold": 50}
objs = []
for part in ("shell", "foam", "panel", "gold"):
    verts, faces = [], []
    for side in ("L", "R"):
        Vp, Fp = pair[side][part]
        off = len(verts)
        verts.extend(Vp.tolist())
        faces.extend([tuple(i + off for i in f) for f in Fp])
    me = bpy.data.meshes.new(NAMES[part])
    me.from_pydata(verts, [], faces)
    me.validate()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(SHARP[part]))
    me.materials.append(MATS[part])
    ob = bpy.data.objects.new(NAMES[part], me)
    bpy.context.collection.objects.link(ob)
    objs.append(ob)
bpy.context.view_layer.update()

allv = np.array([v.co[:] for o in objs for v in o.data.vertices])
lo3, hi3 = allv.min(0), allv.max(0)
print("pair bbox min", np.round(lo3, 4), "max", np.round(hi3, 4), "size", np.round(hi3 - lo3, 4))
for side in ("L", "R"):
    vv = np.vstack([v for v, _ in pair[side].values()])
    print(side, "pad bbox min", np.round(vv.min(0), 4), "max", np.round(vv.max(0), 4))
print("triangles:", tri_count())


# ---------------------------------------------------------------- renders
def render_views(views, size=640):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples = 24
    s.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        s.cycles.device = "GPU"
    except Exception:
        pass
    s.render.resolution_x = s.render.resolution_y = size
    s.view_settings.view_transform = os.environ.get("VT", "Standard")
    s.view_settings.exposure = float(os.environ.get("EXPOSURE", "-2.7"))
    world = bpy.data.worlds.new("World")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.12, 0.125, 0.135, 1)
    bg.inputs["Strength"].default_value = 1.0
    s.world = world
    # a shelf-like floor, left out of the framing
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.35)
    floor = obj_from_bmesh(bm, "Floor", material("FloorMat", srgb("#6b5440"), 0.0, 0.6), smooth=False)
    center = Vector(((lo3 + hi3) / 2).tolist())
    radius = Vector((hi3 - lo3).tolist()).length / 2

    def light(name, loc, energy, sz):
        Lg = bpy.data.lights.new(name, "AREA")
        Lg.energy = energy
        Lg.size = sz
        ob = bpy.data.objects.new(name, Lg)
        s.collection.objects.link(ob)
        ob.location = loc
        ob.rotation_euler = (center - Vector(loc)).to_track_quat("-Z", "Y").to_euler()

    r = radius * 6
    light("Key", center + Vector((r * 0.8, -r, r * 0.9)), 900 * radius ** 2 * 6, radius * 3)
    light("Fill", center + Vector((-r, -r * 0.6, r * 0.3)), 250 * radius ** 2 * 6, radius * 4)
    light("Rim", center + Vector((0, r, r * 0.6)), 600 * radius ** 2 * 6, radius * 3)
    cam = bpy.data.cameras.new("Cam")
    cam.lens = 70
    cob = bpy.data.objects.new("Cam", cam)
    s.collection.objects.link(cob)
    s.camera = cob
    for path, elev, azim, dist_scale, tgt in views:
        c = center if tgt is None else Vector(tgt)
        e, a = math.radians(elev), math.radians(azim)
        d = radius * dist_scale * 2.2
        cob.location = c + Vector((d * math.cos(e) * math.sin(a), -d * math.cos(e) * math.cos(a), d * math.sin(e)))
        cob.rotation_euler = (c - cob.location).to_track_quat("-Z", "Y").to_euler()
        s.render.filepath = path
        bpy.ops.render.render(write_still=True)
    for o in [o for o in s.objects if o.type in ("LIGHT", "CAMERA")]:
        bpy.data.objects.remove(o)
    bpy.data.objects.remove(floor)


if os.environ.get("RENDER", "1") == "1":
    views = os.environ.get("VIEWS", "front,34").split(",")
    spec = {
        "front": (4, 0, 1.6, None),
        "34": (18, 38, 1.6, None),
        "close": (12, 25, 0.85, (0.05, 0.0, 0.06)),
        "side": (8, 90, 1.6, None),
        "low": (-6, 0, 1.6, None),
        "top": (75, 0, 1.5, None),
        "scene": (-4, -25, 1.6, None),  # the /about camera: ~4 deg below the shelf, 25 deg to the left
        "base": (14, -30, 0.75, (-0.05, 0.0, 0.03)),
    }
    render_views([(os.path.join(OUTD, f"{TAG}_{v}.png"), *spec[v]) for v in views])

if os.environ.get("EXPORT"):
    export_glb(os.environ["EXPORT"])
    # read the file back to check what the site will get
    reset()
    bpy.ops.import_scene.gltf(filepath=os.environ["EXPORT"])
    got = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    vv = np.array([(o.matrix_world @ v.co)[:] for o in got for v in o.data.vertices])
    print("GLB meshes:", [(o.name, o.data.name, [m.name for m in o.data.materials]) for o in got])
    print("GLB triangles:", tri_count(), "uv layers:", sum(len(o.data.uv_layers) for o in got))
    print("GLB bbox (Blender Z-up) min", np.round(vv.min(0), 4), "max", np.round(vv.max(0), 4))
