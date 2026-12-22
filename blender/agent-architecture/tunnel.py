"""Players' tunnel for Tunnel.tsx.

Origin = the Tunnel hotspot origin: floor level, centre of the opening, on the back-wall plane
([TUNNEL.x, 0, ROOM.BACK] in the room). Blender +Y runs INTO the tunnel (three.js -Z); the
corridor ends at Blender Y = 5 (three z = -5), where the site keeps its own Stadium plane.
Opening 1.2 x 2.5; portal frame 1.52 x 2.66, three z -0.01..+0.09; ribs at three z -0.5 - 0.8 i.

Detail: a moulded portal architrave (cove, bead, quirk, quarter round, a groove holding the gold
inlay, stepped outer edge) on plinth blocks; a ribbed steel threshold with countersunk screws;
structural ribs with bolted steel gusset plates at the haunches and bolted kick shoes; deep
button-tufted cushions with crisp seams; coffered ceiling bays with steel air diffusers; a raised-
edge fluted rubber runner with a sloped nosing; screwed bezels round the floor lights.

Nodes: Ceiling, Fittings, Floor, FloorLights, Lights, Padding, Portal, Ribs (RibNavy + Steel), Skirting,
Trim (Steel + PortalGold), Walls. Every mesh has "UVMap" (the Floor/Padding/Walls/Ceiling planar maps
as before; elsewhere a copy of UVLight) and "UVLight" (all objects packed into one 0-1 square, no
overlaps, for baked light maps): TEXCOORD_0 and TEXCOORD_1.

Env: OUTD (default blender/out/agent-architecture); RENDER=inside,wall,ceiling,portal (default all) or
none; EXPORT=1 (default, also writes an uncompressed check copy in OUTD/check); FULL_WALLS=1 keeps the
full-height wall backing (by default only the band above the padding, the only part ever seen, so the
light map isn't spent on hidden wall).
"""
import sys, os, math
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))      # blender/ (common.py)
sys.path.insert(0, HERE)                       # archlib.py
from archlib import *

OUTD = os.environ.get("OUTD") or os.path.join(os.path.dirname(HERE), "out", "agent-architecture")
os.makedirs(OUTD, exist_ok=True)
RENDER = [r for r in os.environ.get("RENDER", "inside,wall,ceiling,portal").split(",") if r and r != "none"]
EXPORT = os.environ.get("EXPORT", "1") == "1"
FULL_WALLS = os.environ.get("FULL_WALLS", "0") == "1"

reset()

HW, HT, LEN = 0.6, 2.5, 5.0
Y0, Y1 = 0.01, 4.998                     # corridor surfaces: behind the portal .. just short of the stadium plane
RIBS = [0.5 + 0.8 * i for i in range(6)]
RIB_HALF, RIB_IN, SOFFIT, RIB_FILLET = 0.06, 0.54, 2.44, 0.07
PAD_Z0, PAD_Z1 = 0.15, 2.36

M = {
    "PortalNavy": mat("PortalNavy", "#132257", 0.0, 0.42),
    "Steel": mat("Steel", "#aeb6c4", 0.9, 0.32),
    "PortalGold": mat("PortalGold", "#d4b062", 1.0, 0.2),
    "Padding": mat("Padding", "#152660", 0.0, 0.52),
    "RibNavy": mat("RibNavy", "#0c1640", 0.0, 0.55),
    "Lights": mat("Lights", "#eef2ff", 0.0, 0.4, emit="#eef2ff", strength=4.0),
    "FloorLights": mat("FloorLights", "#c4d0ee", 0.0, 0.3, emit="#a9b8de", strength=3.0),
    "RubberBase": mat("RubberBase", "#10131c", 0.0, 0.75),
    "Rubber": mat("Rubber", "#1f2534", 0.0, 0.82),
    "WallNavy": mat("WallNavy", "#0b1430", 0.0, 0.8),
    "Ceiling": mat("Ceiling", "#0b1020", 0.0, 0.9),
}


def add(bm, name, m, group, smooth=True):
    ob = to_obj(bm, name, M[m], group, smooth)
    check_volume(ob)
    return ob


def uv_planar(bm, fn):
    """fn(co) -> (u, v_three); stores Blender v = 1 - v_three (glTF flips it back)."""
    uvl = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for l in f.loops:
            u, v = fn(l.vert.co)
            l[uvl].uv = (u, 1.0 - v)


def hex_bolt(center, axis, sign, bm=None):
    """Hex bolt head on a washer, standing on a surface at `center`, pointing along sign * axis."""
    bm = bm or bmesh.new()
    lathe2([(0.0, 0.0068), (sign * 0.0012, 0.0068), (sign * 0.0012, 0.0040)], 10, axis, center, bm=bm)
    lathe2([(sign * 0.0012, 0.0058), (sign * 0.0046, 0.0058), (sign * 0.0055, 0.0045), (sign * 0.0057, 0.0)], 6, axis,
           center, bm=bm, phase=math.pi / 6)
    return bm


def strap(path, u0, u1, t, to3d, c=0.0008):
    """Closed plate swept along an open planar path (mitred offsets u0..u1, thickness t), ends capped."""
    bm = bmesh.new()
    prof = [(u0, 0.0), (u1, 0.0), (u1, t - c), (u1 - c, t), (u0 + c, t), (u0, t - c)]
    rings = [[bm.verts.new(to3d(a + u * m.x, b + u * m.y, w)) for u, w in prof]
             for (a, b), m in zip(path, miters(path, closed=False))]
    n = len(prof)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(n):
            bm.faces.new((r0[k], r0[(k + 1) % n], r1[(k + 1) % n], r1[k]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


# ---------------------------------------------------------------- portal: moulded architrave (profile swept up, across, down)
PATH = [(HW, 0.0), (HW, HT), (-HW, HT), (-HW, 0.0)]          # outward offset = away from the opening
prof = [(0.000, -0.010), (0.000, 0.072), (0.032, 0.072)]
prof += arc(0.032, 0.084, 0.012, -90, 0, 5)[1:]               # cove up from the reveal
prof += arc(0.0485, 0.084, 0.0045, 180, 0, 6)[1:]             # bead
prof += [(0.053, 0.082), (0.056, 0.082)]                      # quirk
prof += arc(0.064, 0.082, 0.008, 180, 90, 5)[1:]              # quarter round up to the field (w = .090)
prof += [(0.1160, 0.090), (0.1166, 0.0876), (0.1254, 0.0876), (0.1260, 0.090)]   # groove for the gold inlay
prof += [(0.1400, 0.090)]
prof += arc(0.1400, 0.084, 0.006, 90, 0, 4)[1:]               # outer arris
prof += [(0.1460, 0.0760)]
prof += arc(0.1500, 0.0760, 0.004, 180, 270, 3)[1:]           # cove step out
prof += [(0.1570, 0.0720)]
prof += arc(0.1570, 0.0690, 0.003, 90, 0, 3)[1:]
prof += [(0.1600, -0.010)]
to_portal = lambda a, b, w: (a, -w, b)
bm = sweep(PATH, prof, to_portal, closed_path=False, outward_probe=lambda c, n: n.x < 0)
add(bm, "Portal", "PortalNavy", "Portal")
# plinth blocks the architrave stands on
for s in (-1, 1):
    bm = prism([(0.597, -0.0905), (0.763, -0.0905), (0.763, 0.008), (0.597, 0.008)], 0.0, 0.165,
               lambda x, y, z: (s * x, y, z))
    bevel(bm, 0.0025, 2, lambda e: not all(v.co.z < 1e-6 for v in e.verts) and not all(v.co.y > 0.0079 for v in e.verts))
    add(bm, "Plinth", "PortalNavy", "Portal")

# brushed steel L-trim: a 27 mm face on the reveal, returning 75 mm along the jamb
trim = [(-0.0025, 0.0)]
trim += arc(0.0005, 0.0725, 0.003, 180, 90, 4)
trim += arc(0.0255, 0.0740, 0.0015, 90, 0, 3)
trim += [(0.027, 0.072), (0.0, 0.072), (0.0, 0.0)]
bm = sweep(PATH, trim, to_portal, closed_path=False, outward_probe=lambda c, n: n.x < 0)
add(bm, "Trim", "Steel", "Trim")

# gold inlay in the architrave's groove, 0.1 mm under the face
pin = [(0.1168, 0.0876), (0.1168, 0.0893), (0.1173, 0.0899), (0.1247, 0.0899), (0.1252, 0.0893), (0.1252, 0.0876)]
bm = sweep(PATH, pin, to_portal, closed_path=False, closed_profile=False, outward_probe=lambda c, n: n.x < 0)
add(bm, "Pinstripe", "PortalGold", "Trim")

# ribbed steel threshold with a plain band for three countersunk screws
thr = [(-0.090, 0.0), (-0.078, 0.004)]
for c in [-0.070, -0.062, -0.054, -0.046, -0.038, -0.008, 0.000, 0.008, 0.016]:
    thr += [(c - 0.0012, 0.004), (c - 0.0008, 0.0028), (c + 0.0008, 0.0028), (c + 0.0012, 0.004)]
thr += [(0.026, 0.004), (0.040, 0.0)]
bm = prism(thr, -HW, HW, lambda y, z, x: (x, y, z), caps=(True, True))
add(bm, "Threshold", "Steel", "Trim")
for x in (-0.4, 0.0, 0.4):
    add(lathe2([(0.0035, 0.0042), (0.0042, 0.0037), (0.0044, 0.0020), (0.00445, 0.0)], 10, "Z", (x, -0.023, 0.0)),
        "ThresholdScrew", "Steel", "Trim")

# ---------------------------------------------------------------- rib frames: recessed light housings, bolted gussets
for y0 in RIBS:
    rf = RIB_FILLET
    outline = [(-0.61, 0.0), (-0.61, 2.51), (0.61, 2.51), (0.61, 0.0), (RIB_IN, 0.0)]
    outline += arc(RIB_IN - rf, SOFFIT - rf, rf, 0, 90, 8)
    outline += arc(-RIB_IN + rf, SOFFIT - rf, rf, 90, 180, 8)
    outline += [(-RIB_IN, 0.0)]
    bm = prism(outline, y0 - RIB_HALF, y0 + RIB_HALF, lambda p, q, s: (p, s, q))

    def inner(v):
        return abs(v.co.x) <= RIB_IN + 1e-6 and v.co.z <= SOFFIT + 1e-6 and v.co.z > 1e-6

    cap_edges = [e for e in bm.edges if all(abs(abs(v.co.y - y0) - RIB_HALF) < 1e-6 for v in e.verts)
                 and all(inner(v) or (abs(abs(v.co.x) - RIB_IN) < 1e-6) for v in e.verts)
                 and not all(v.co.z < 1e-6 for v in e.verts)]
    bevel_edges(bm, cap_edges, 0.012, 3)
    soffit = [f for f in bm.faces if f.normal.z < -0.99 and abs(f.calc_center_median().z - SOFFIT) < 1e-4
              and abs(f.calc_center_median().x) < 0.05]
    assert len(soffit) == 1, len(soffit)
    f = soffit[0]
    bmesh.ops.inset_region(bm, faces=[f], thickness=0.015, depth=0.0, use_even_offset=True)
    for v in f.verts:                                  # housing outline: 0.74 x 0.07
        v.co.x = math.copysign(0.37, v.co.x)
        v.co.y = y0 + math.copysign(0.035, v.co.y - y0)
    ring = bmesh.ops.inset_region(bm, faces=[f], thickness=0.007, depth=0.0, use_even_offset=True)["faces"]
    for v in f.verts:                                  # lens opening: 0.726 x 0.056
        v.co.x = math.copysign(0.363, v.co.x)
        v.co.y = y0 + math.copysign(0.028, v.co.y - y0)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    top = [g for g in ext["geom"] if isinstance(g, bmesh.types.BMFace)]
    for v in {v for g in top for v in g.verts}:
        v.co.z = SOFFIT + 0.008
    bmesh.ops.delete(bm, geom=[f], context="FACES_ONLY") if f.is_valid and f not in top else None
    steel = set(ring) | set(top)
    for g in top:
        for e in g.edges:
            for lf in e.link_faces:
                if abs(lf.normal.z) < 0.5:
                    steel.add(lf)
    for g in steel:
        if g.is_valid:
            g.material_index = 1
    ob = add(bm, "Rib", "RibNavy", "Ribs")
    ob.data.materials.append(M["Steel"])

    # steel gusset plates bolted over each haunch on the face towards the room
    yf = y0 - RIB_HALF
    for s in (-1, 1):
        if s > 0:
            path = [(RIB_IN, 2.10)] + arc(RIB_IN - rf, SOFFIT - rf, rf, 0, 90, 6) + [(0.24, SOFFIT)]
        else:
            path = [(-0.24, SOFFIT)] + arc(-RIB_IN + rf, SOFFIT - rf, rf, 90, 180, 6) + [(-RIB_IN, 2.10)]
        add(strap(path, 0.016, 0.054, 0.003, lambda a, b, w: (a, yf - w, b)), "Gusset", "Steel", "Ribs")
        cc = (s * (RIB_IN - rf), SOFFIT - rf)
        d = rf + 0.035
        for bx, bz in ((s * (RIB_IN + 0.035), 2.17), (s * 0.30, SOFFIT + 0.035)):
            add(hex_bolt((bx, yf - 0.003, bz), "Y", -1), "GussetBolt", "Steel", "Ribs")

    # opal lens, bowed 6.5 mm down so it still reads from a low angle down the corridor
    bm = bmesh.new()
    n = 8
    rows = []
    for i in range(n + 1):
        t = -1 + 2 * i / n
        y = y0 + 0.028 * t
        z = SOFFIT + 0.008 - 0.0065 * (1 - t * t)
        rows.append([bm.verts.new((x, y, z)) for x in (-0.363, 0.363)])
    for r0, r1 in zip(rows, rows[1:]):
        bm.faces.new((r0[0], r1[0], r1[1], r0[1]))
    for g in bm.faces:
        g.normal_update()
        if g.normal.z > 0:
            g.normal_flip()
    add(bm, "Lights", "Lights", "Lights")

    # steel kick shoes at the foot of each pilaster, bolted on the corridor face
    for s in (-1, 1):
        bm = prism(rrect(0.075, 0.13, 0.004, 2), 0.0, 0.10,
                   lambda p, q, z: (s * (0.5725 + p * -1), y0 + q, z), caps=(False, True))
        bevel(bm, 0.0025, 2, lambda e: all(v.co.z > 0.1 - 1e-6 for v in e.verts))
        add(bm, "Shoe", "Steel", "Trim")
        for dy in (-0.035, 0.035):
            add(hex_bolt((s * 0.535, y0 + dy, 0.055), "X", -s), "ShoeBolt", "Steel", "Trim")

# ---------------------------------------------------------------- deep button-tufted wall cushions (2 x 4 per bay)
BAYS = [(Y0, RIBS[0] - RIB_HALF)] + [(a + RIB_HALF, b - RIB_HALF) for a, b in zip(RIBS, RIBS[1:])] \
    + [(RIBS[-1] + RIB_HALF, Y1)]
D_EDGE, D_SEAM, D_CROWN = 0.003, 0.012, 0.050
YF = [0.0, 0.07, 0.22, 0.5, 0.78, 0.93]
ZF = [0.0, 0.06, 0.2, 0.5, 0.8, 0.94]
pillow = lambda x: (max(0.0, 1.0 - abs(2 * x - 1) ** 4)) ** 0.45


def samples(a, b, n, fr):
    L = (b - a) / n
    pts = [(a + k * L + f * L, f) for k in range(n) for f in fr]
    return pts + [(b, 0.0)]


button_pts = []
for s in (-1, 1):
    for ya, yb in BAYS:
        ys = samples(ya, yb, 2, YF)
        zs = samples(PAD_Z0, PAD_Z1, 4, ZF)
        bm = bmesh.new()
        grid = []
        for j, (z, fz) in enumerate(zs):
            row = []
            for i, (y, fy) in enumerate(ys):
                edge = i in (0, len(ys) - 1) or j in (0, len(zs) - 1)
                d = D_EDGE if edge else D_SEAM + (D_CROWN - D_SEAM) * pillow(fy) * pillow(fz)
                row.append(bm.verts.new((s * (HW - d), y, z)))
            grid.append(row)
        for j in range(len(zs) - 1):
            for i in range(len(ys) - 1):
                f = bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
                f.normal_update()
                if f.normal.x * s > 0:          # must face the corridor
                    f.normal_flip()
        uv_planar(bm, lambda co: (co.y / LEN, co.z / HT))
        add(bm, "Pad", "Padding", "Padding")
        ymid = (ya + yb) / 2
        for k in (1, 2, 3):
            button_pts.append((s, ymid, PAD_Z0 + k * (PAD_Z1 - PAD_Z0) / 4))

BTN = [(0.009, 0.0105), (0.0160, 0.0098), (0.0190, 0.0055), (0.0198, 0.0)]
for s, y, z in button_pts:
    bm = lathe2([(-s * h, r) for h, r in BTN], 10, "X", (s * HW, y, z))
    uv_planar(bm, lambda co: (co.y / LEN, co.z / HT))
    add(bm, "Button", "Padding", "Padding")

# ---------------------------------------------------------------- rubber cove skirting and steel capping rail
skirt = [(0.0, 0.150), (0.009, 0.150), (0.013, 0.146), (0.013, 0.040)]
skirt += arc(0.043, 0.040, 0.030, 180, 270, 8)[1:]
skirt += [(0.052, 0.006), (0.056, 0.0), (0.0, 0.0)]
cap = [(0.0, 2.350), (0.012, 2.350)] + arc(0.012, 2.361, 0.011, 270, 450, 10)[1:] + [(0.0, 2.372)]
for s in (-1, 1):
    bm = prism(skirt, Y0, Y1, lambda u, z, y: (s * (HW - u), y, z), caps=(False, False))
    add(bm, "Skirting", "RubberBase", "Skirting")
    bm = prism(cap, Y0, Y1, lambda u, z, y: (s * (HW - u), y, z), caps=(False, False))
    add(bm, "Capping", "Steel", "Fittings")

# ---------------------------------------------------------------- wall backing (only the band above the padding shows)
WALL_Z0 = 0.0 if FULL_WALLS else 2.30
for s in (-1, 1):
    bm = bmesh.new()
    f = quad(bm, (s * HW, Y0, WALL_Z0), (s * HW, Y1, WALL_Z0), (s * HW, Y1, HT), (s * HW, Y0, HT))
    f.normal_update()
    if f.normal.x * s > 0:
        f.normal_flip()
    uv_planar(bm, lambda co: (co.y / LEN, co.z / HT))
    add(bm, "Wall", "WallNavy", "Walls", smooth=False)

# ---------------------------------------------------------------- coffered ceiling bays with steel air diffusers
CZ = HT + 0.03
for ya, yb in BAYS:
    bm = bmesh.new()
    O = [(-HW, ya), (HW, ya), (HW, yb), (-HW, yb)]
    I = [(-0.53, ya + 0.045), (0.53, ya + 0.045), (0.53, yb - 0.045), (-0.53, yb - 0.045)]
    T = [(-0.51, ya + 0.065), (0.51, ya + 0.065), (0.51, yb - 0.065), (-0.51, yb - 0.065)]
    vo = [bm.verts.new((x, y, HT)) for x, y in O]
    vi = [bm.verts.new((x, y, HT)) for x, y in I]
    vt = [bm.verts.new((x, y, CZ)) for x, y in T]
    for k in range(4):
        k1 = (k + 1) % 4
        bm.faces.new((vo[k], vo[k1], vi[k1], vi[k]))
        bm.faces.new((vi[k], vi[k1], vt[k1], vt[k]))
    bm.faces.new(vt)
    for g in bm.faces:
        g.normal_update()
        if g.normal.z > 0:
            g.normal_flip()
    uv_planar(bm, lambda co: ((co.x + HW) / (2 * HW), co.y / LEN))
    add(bm, "Ceiling", "Ceiling", "Ceiling", smooth=False)
    yc = (ya + yb) / 2
    bm = bmesh.new()
    out_, in_ = rrect(0.50, 0.07, 0.008, 2, 0, yc), rrect(0.48, 0.05, 0.004, 2, 0, yc)
    rings = [[bm.verts.new((x, y, z)) for x, y in pts] for pts, z in ((out_, CZ), (out_, CZ - 0.006), (in_, CZ - 0.006), (in_, CZ))]
    n = len(out_)
    for r0, r1 in zip(rings, rings[1:] + rings[:1]):
        for k in range(n):
            bm.faces.new((r0[k], r0[(k + 1) % n], r1[(k + 1) % n], r1[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for dy in (-0.015, -0.005, 0.005, 0.015):
        prism([(-0.0012, CZ - 0.008), (0.0012, CZ - 0.008), (0.0012, CZ), (-0.0012, CZ)], -0.24, 0.24,
              lambda y, z, x: (x, yc + dy + (z - CZ) * 0.35, z), caps=(False, False), bm=bm)
    add(bm, "Diffuser", "Steel", "Fittings")

# ---------------------------------------------------------------- rubber floor: base and a raised-edge fluted runner
bm = bmesh.new()
f = quad(bm, (-HW, Y0, 0.0), (HW, Y0, 0.0), (HW, Y1, 0.0), (-HW, Y1, 0.0))
f.normal_update()
if f.normal.z < 0:
    f.normal_flip()
uv_planar(bm, lambda co: ((co.x + HW) / (2 * HW), co.y / LEN))
add(bm, "FloorBase", "Rubber", "Floor", smooth=False)

run = [(-0.415, 0.0), (-0.409, 0.0035), (-0.404, 0.0055), (-0.396, 0.0060), (-0.385, 0.0060), (-0.383, 0.0042)]
x0 = -0.380
while x0 < 0.375:
    run += [(x0, 0.0024), (x0 + 0.005, 0.0024), (x0 + 0.007, 0.0042), (x0 + 0.018, 0.0042)]
    x0 += 0.020
run += [(0.380, 0.0024), (0.383, 0.0042), (0.385, 0.0060), (0.396, 0.0060), (0.404, 0.0055), (0.409, 0.0035), (0.415, 0.0)]
bm = bmesh.new()
RY0 = 0.05
rings = [[bm.verts.new((x, y, z * k)) for x, z in run] for y, k in ((RY0, 0.0), (RY0 + 0.014, 1.0), (Y1, 1.0))]
faces = []
for ra, rb in zip(rings, rings[1:]):
    for i in range(len(run) - 1):
        faces.append(bm.faces.new((ra[i], ra[i + 1], rb[i + 1], rb[i])))
probe = faces[len(run) - 1 + 3]          # the raised edge's flat top, on the long band
probe.normal_update()
if probe.normal.z < 0:
    bmesh.ops.reverse_faces(bm, faces=faces)
uv_planar(bm, lambda co: ((co.x + HW) / (2 * HW), co.y / LEN))
add(bm, "Runner", "Rubber", "Floor")

# ---------------------------------------------------------------- floor guide lights (screwed steel bezel + lens) by each rib
bez = [(-0.0090, 0.0), (-0.0090, 0.0022), (-0.0080, 0.0030), (-0.0068, 0.0033), (0.0030, 0.0033), (0.0060, 0.0024),
       (0.0090, 0.0)]
for y0 in RIBS:
    for s in (-1, 1):
        cx = s * (HW - 0.12)
        bm = sweep(rrect(0.065, 0.065, 0.009, 2, cx, y0), bez, lambda a, b, w: (a, b, w))
        for dx, dy in ((0.0285, 0.0285), (-0.0285, -0.0285)):
            lathe2([(0.0030, 0.0022), (0.0036, 0.0020), (0.0040, 0.0012), (0.0041, 0.0)], 8, "Z", (cx + dx, y0 + dy, 0.0),
                   bm=bm)
        add(bm, "Bezel", "Steel", "Fittings")
        bm = bmesh.new()
        f = bm.faces.new([bm.verts.new((x, y, 0.0018)) for x, y in rrect(0.056, 0.056, 0.0045, 3, cx, y0)])
        f.normal_update()
        if f.normal.z < 0:
            f.normal_flip()
        add(bm, "FloorLight", "FloorLights", "FloorLights", smooth=False)

# ---------------------------------------------------------------- join, shade
final = join_groups(["Portal", "Trim", "Ribs", "Lights", "Padding", "Skirting", "Fittings", "Walls", "Ceiling",
                     "Floor", "FloorLights"])
for g, ob in final.items():
    if g in ("Walls", "Ceiling", "FloorLights"):
        finish(ob, flat=True)
    elif g == "Lights":
        finish(ob, 60, weighted=False)
    elif g == "Padding":
        finish(ob, 70, weighted=False)
    elif g == "Floor":
        finish(ob, 30)
    else:
        finish(ob, 40)


# ---------------------------------------------------------------- light-map UVs (second layer, all objects packed together)
def light_uvs(objs):
    """Adds "UVLight" to every mesh: smart-projected islands of all objects packed into one 0-1
    square at one texel density, no overlaps. Meshes without a "UVMap" get one (a copy of UVLight)
    so every mesh exports exactly TEXCOORD_0 = UVMap and TEXCOORD_1 = UVLight."""
    copy = set()
    for ob in objs:
        me = ob.data
        if "UVMap" not in me.uv_layers:
            me.uv_layers.new(name="UVMap")
            copy.add(ob.name)
        me.uv_layers.active = me.uv_layers.get("UVLight") or me.uv_layers.new(name="UVLight")
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.context.scene.tool_settings.use_uv_select_sync = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.reveal()
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin=0.004)
    bpy.ops.object.mode_set(mode="OBJECT")
    for ob in objs:
        me = ob.data
        if ob.name in copy:
            buf = [0.0] * (2 * len(me.loops))
            me.uv_layers["UVLight"].data.foreach_get("uv", buf)
            me.uv_layers["UVMap"].data.foreach_set("uv", buf)
        # snap UVs to a 1/8192 grid (1/8 texel at 1024; 0.6 mm on the 5 m planar maps): compresses ~2x better
        for lay in me.uv_layers:
            buf = [0.0] * (2 * len(me.loops))
            lay.data.foreach_get("uv", buf)
            lay.data.foreach_set("uv", [round(x * 8192.0) / 8192.0 for x in buf])
        me.uv_layers.active = me.uv_layers["UVMap"]
        me.uv_layers["UVMap"].active_render = True
        assert [l.name for l in me.uv_layers] == ["UVMap", "UVLight"], (ob.name, [l.name for l in me.uv_layers])


light_uvs(list(final.values()))
report(list(final.values()))
if EXPORT:
    export(os.path.join(OUTD, "tunnel.glb"))
    os.makedirs(os.path.join(OUTD, "check"), exist_ok=True)
    for o in bpy.context.scene.objects:
        o.select_set(o.type == "MESH")
    raw = os.path.join(OUTD, "check", "tunnel_raw.glb")
    bpy.ops.export_scene.gltf(filepath=raw, export_format="GLB", use_selection=True, export_apply=True,
                              export_yup=True, export_texcoords=True, export_normals=True, export_cameras=False,
                              export_lights=False, export_meshopt_compression_enable=False)
    print("raw copy", raw, os.path.getsize(raw))

# ---------------------------------------------------------------- previews
if RENDER:
    # context: back wall with the opening, the room carpet, and a bright stadium where the site's plane is
    bm = bmesh.new()
    for (xa, xb, za, zb) in ((-3.0, -HW, 0, 3.4), (HW, 3.0, 0, 3.4), (-HW, HW, HT, 3.4)):
        quad(bm, (xa, 0.0, za), (xa, 0.0, zb), (xb, 0.0, zb), (xb, 0.0, za))
    me = bpy.data.meshes.new("PreviewWall")
    bm.to_mesh(me)
    wob = bpy.data.objects.new("PreviewWall", me)
    bpy.context.collection.objects.link(wob)
    me.materials.append(mat("PreviewPlaster", "#b4bfd2", 0.0, 0.9, cull=False))
    bm = bmesh.new()
    quad(bm, (-3, -5, 0), (3, -5, 0), (3, 0, 0), (-3, 0, 0))
    me = bpy.data.meshes.new("PreviewCarpet")
    bm.to_mesh(me)
    cob = bpy.data.objects.new("PreviewCarpet", me)
    bpy.context.collection.objects.link(cob)
    me.materials.append(mat("PreviewCarpetM", "#2b3245", 0.0, 0.95, cull=False))
    bm = bmesh.new()
    quad(bm, (-HW, 5.0, 0), (HW, 5.0, 0), (HW, 5.0, HT), (-HW, 5.0, HT))
    me = bpy.data.meshes.new("PreviewStadium")
    bm.to_mesh(me)
    sob = bpy.data.objects.new("PreviewStadium", me)
    bpy.context.collection.objects.link(sob)
    me.materials.append(mat("PreviewStadiumM", "#6f8fd8", 0.0, 0.9, emit="#9fb6ee", strength=2.5, cull=False))
    for y0 in RIBS:
        area_light(f"RibL{y0}", (0, y0, SOFFIT - 0.01), (0, y0, 0), 22, 0.7, size_y=0.05)
    area_light("StadiumGlow", (0, 4.9, 1.25), (0, 0, 1.0), 60, 1.1, color=(0.8, 0.86, 1.0), size_y=2.3)
    views = {
        "inside": dict(cam_loc=(0.22, -3.2, 1.55), target=(-0.05, 3.0, 1.2), lens=35),
        "wall": dict(cam_loc=(0.35, 0.35, 1.45), target=(-0.6, 1.25, 1.05), lens=30),
        "ceiling": dict(cam_loc=(0.1, 0.4, 1.5), target=(-0.05, 1.6, 2.45), lens=28),
    }
    for name in RENDER:
        if name in views:
            shot(os.path.join(OUTD, f"tunnel_{name}.png"), world=(0.02, 0.025, 0.04), **views[name])
    if "portal" in RENDER:
        area_light("RoomKey", (2.0, -3.5, 3.2), (0, 0, 1.2), 900, 3.0)
        area_light("RoomFill", (-2.5, -3.0, 2.0), (0, 0, 1.2), 300, 3.0)
        shot(os.path.join(OUTD, "tunnel_portal.png"), cam_loc=(1.7, -3.4, 1.7), target=(0.0, 0.3, 1.3), lens=40,
             world=(0.05, 0.055, 0.07))
