"""The classic gold trophy cup for the project cabinet: foot, stem, knop, bowl with a
girdle bead and a rolled lip, two strap ear handles, on a small two-tier navy-black base.
Origin at the bottom centre of the base; front faces Blender -Y."""
import sys, os, math
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from cuplib import *

reset()
gold = material("Gold", srgb("#d6b05a"), 1.0, 0.2)
base_m = material("Base", srgb("#060a1c"), 0.0, 0.3)

Z0 = 0.04  # the cup stands on the base


def add_bead(pts, z_c, w, h):
    """Replace the stretch of an (r, z) outline around height z_c with a half-round bead
    of half-width w (along the outline) and height h (along the outward normal)."""
    # arc length along the outline
    L = [0.0]
    for a, b in zip(pts, pts[1:]):
        L.append(L[-1] + math.dist(a, b))
    # arc position of z_c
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
                return p, (t[1] / n, -t[0] / n)  # outward normal for an outline going up
        raise ValueError(s)

    bead = []
    for x in (-1, -0.8, -0.45, 0, 0.45, 0.8, 1):
        p, n = at(s_c + x * w)
        off = h * math.sqrt(max(0.0, 1 - x * x))
        bead.append((p[0] + n[0] * off, p[1] + n[1] * off))
    keep_lo = [p for p, s in zip(pts, L) if s < s_c - w * 1.6]
    keep_hi = [p for p, s in zip(pts, L) if s > s_c + w * 1.6]
    return keep_lo + bead + keep_hi


# --- body: one lathe from the foot to the rolled lip and back down the inside
foot_stem = [
    (0.0, 0.0), (0.064, 0.0), (0.066, 0.002), (0.066, 0.007), (0.064, 0.009), (0.060, 0.010),
    # domed foot rising in an ogee to the stem
    (0.058, 0.013), (0.052, 0.017), (0.044, 0.022), (0.036, 0.028), (0.029, 0.035), (0.023, 0.044),
    (0.019, 0.054), (0.016, 0.064), (0.0135, 0.075), (0.0125, 0.086),
    # the knop
    (0.014, 0.092), (0.019, 0.097), (0.023, 0.103), (0.024, 0.108), (0.023, 0.113), (0.019, 0.119),
    (0.014, 0.124), (0.0125, 0.130), (0.0125, 0.140),
    # a little collar under the bowl
    (0.015, 0.146), (0.020, 0.150), (0.022, 0.153), (0.020, 0.156),
]
bowl_out = [  # round bottom, then an upper bowl flaring gently out to the rim
    (0.024, 0.159), (0.034, 0.163), (0.047, 0.1695), (0.059, 0.1775), (0.068, 0.186),
    (0.0745, 0.194), (0.0800, 0.203), (0.0840, 0.214), (0.0866, 0.227), (0.0884, 0.242),
    (0.0898, 0.258), (0.0914, 0.274), (0.0934, 0.289), (0.0958, 0.303), (0.0982, 0.315),
    (0.0998, 0.3235),
]
bowl_out = add_bead(bowl_out, 0.1965, 0.0028, 0.0022)  # the girdle
# rolled lip: a round bead on the rim
LC, LR = (0.1030, 0.3305), 0.0045
lip = [(LC[0] + LR * math.cos(math.radians(a)), LC[1] + LR * math.sin(math.radians(a))) for a in range(-120, 181, 25)]
inside = [  # thicker wall where the handles are buried, a raised floor inside
    (0.0975, 0.326), (0.0950, 0.318), (0.0902, 0.308), (0.0878, 0.296), (0.0862, 0.280),
    (0.0843, 0.262), (0.0813, 0.247), (0.0765, 0.235), (0.068, 0.226), (0.054, 0.2195),
    (0.035, 0.2160), (0.0, 0.2150),
]
profile = foot_stem + bowl_out + lip + inside
body = lathe([(r, z + Z0) for r, z in profile], "Body", gold, segments=48)
sharp_by_angle(body, 42)

def sweep_mitred(ctrl, origin, u, v, start_dir, blend=5, sides=12, samples=5, name="Handle", mat=None):
    """Like cuplib.sweep, but the first ring lies along start_dir (an (s, t) direction in the
    plane, here the bowl wall) and eases into the usual perpendicular rings over `blend`
    rings. So a handle can leave the wall rising at an angle while its end stays a flat,
    upright ring buried inside the wall thickness."""
    origin, u, v = Vector(origin), Vector(u).normalized(), Vector(v).normalized()
    w = u.cross(v).normalized()
    sd = (u * start_dir[0] + v * start_dir[1]).normalized()
    pts = catmull(ctrl, samples)
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(pts):
        pos = origin + u * p[0] + v * p[1]
        q0, q1 = pts[max(i - 1, 0)], pts[min(i + 1, len(pts) - 1)]
        T = (u * (q1[0] - q0[0]) + v * (q1[1] - q0[1])).normalized()
        nn = T.cross(w).normalized()
        if i < blend:
            d = sd if sd.dot(nn) > 0 else -sd
            f = i / blend
            f = f * f * (3 - 2 * f)
            nn = (d * (1 - f) + nn * f).normalized()
        ring = []
        for k in range(sides):
            th = k / sides * math.tau
            ring.append(bm.verts.new(pos + nn * math.cos(th) * p[2] + w * math.sin(th) * p[3]))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((r0[k], r0[(k + 1) % sides], r1[(k + 1) % sides], r1[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bmesh(bm, name, mat, smooth=True)


# --- handles: a strap ear each side, flat-ended and buried in the bowl wall
ear = [  # (radial, height, half-thickness in plane, half-width across)
    (0.0911, 0.2950, 0.0075, 0.0084),   # upright end ring buried in the wall under the lip
    (0.0985, 0.3012, 0.0060, 0.0077),   # leaves the wall rising at ~40 deg, no stub or dip
    (0.1070, 0.3085, 0.0056, 0.0074),
    (0.1165, 0.3155, 0.0056, 0.0074),
    (0.1265, 0.3180, 0.0058, 0.0075),   # crest of the ear, level with the lip bead
    (0.1355, 0.3120, 0.0061, 0.0077),
    (0.1410, 0.2990, 0.0063, 0.0079),
    (0.1428, 0.2830, 0.0064, 0.0080),
    (0.1408, 0.2620, 0.0062, 0.0078),
    (0.1345, 0.2430, 0.0059, 0.0076),
    (0.1235, 0.2280, 0.0057, 0.0074),
    (0.1080, 0.2175, 0.0056, 0.0074),
    (0.0940, 0.2132, 0.0059, 0.0078),
    (0.0770, 0.2125, 0.0064, 0.0084),   # buried in the lower bowl
]
handles = []
for side in (1, -1):
    handles.append(sweep_mitred(ear, (0, 0, Z0), (side, 0, 0), (0, 0, 1), start_dir=(0.17, 0.985),
                                sides=12, samples=5, name=f"Handle{side}", mat=gold))


# --- check the buried handle ends: nothing may poke into the cup or show a cap outside
def interp(poly, z):
    for (r0, z0), (r1, z1) in zip(poly, poly[1:]):
        if min(z0, z1) <= z <= max(z0, z1) and z0 != z1:
            return r0 + (z - z0) / (z1 - z0) * (r1 - r0)
    return None


outer_poly = bowl_out + lip[:3]
inner_poly = sorted([lip[-1]] + inside, key=lambda p: p[1])
poke, capout = 0, 0
for h in handles:
    vs = h.data.vertices
    for i, v in enumerate(vs):
        rho, z = math.hypot(v.co.x, v.co.y), v.co.z - Z0
        ri = interp(inner_poly, z)
        if ri is not None and rho < ri - 1e-4:
            poke += 1
        if i < 12 or i >= len(vs) - 12:  # the end rings
            ro = interp(outer_poly, z)
            if ro is not None and rho > ro - 1e-4:
                capout += 1
print("HANDLE CHECK: verts inside the cup", poke, "| end-ring verts outside the wall", capout)

# --- base: two tiers, with a small gold plate on the front
lower = rounded_box((0.17, 0.17, 0.03), (0, 0, 0.015), "BaseLower", base_m, bevel=0.0025)
upper = rounded_box((0.146, 0.146, 0.01), (0, 0, 0.035), "BaseUpper", base_m, bevel=0.0018)
plate = rounded_box((0.072, 0.0016, 0.017), (0, -0.085 - 0.0005, 0.015), "Plate", gold, bevel=0.0005, segments=1)

join([body] + handles + [plate], "Cup")
join([lower, upper], "Base")
bpy.context.view_layer.update()
report()
tag = os.environ.get("TAG", "cabinet")
renders(tag, [("_front", 8, 0), ("_34", 18, 35)] + ([("_side", 10, 90)] if os.environ.get("CLOSE") else []))
if os.environ.get("CLOSE") and os.environ.get("RENDER", "1") == "1":  # diagnostic close-up of a handle
    preview(os.path.join(OUT_DIR, f"{tag}_close.png"), elev=14, azim=40, dist_scale=0.42, target=Vector((0.115, 0, 0.32)))
if os.environ.get("EXPORT"):
    export_glb(os.environ["EXPORT"])
