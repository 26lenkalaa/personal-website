"""Players' tunnel, v2: a modern stadium tunnel (EA FC pre-match look) for Tunnel.tsx.

Same frame of reference as tunnel.py: origin = floor level, centre of the opening, on the back-wall
plane ([TUNNEL.x, 0, ROOM.BACK] in the room). Blender +Y runs INTO the tunnel (three.js -Z); the
corridor ends at Blender Y = 4.998 (three z = -4.998), just short of the site's Stadium plane.
Opening 1.2 x 2.5; room portal frame 1.52 x 2.66, three z -0.01..+0.0905 (same bounds as v1).

Design: satin navy painted blockwork (chamfered blocks, recessed joints); ONE padded band at
shoulder height (navy leather panels, slight puff, tonal topstitching, steel capping, gold
pinstripe beneath); low rubber cove skirting; brushed-steel handrails on brackets; stud-proof ribbed
dark-grey rubber floor with white edge lines; dropped ceiling with shadow-gap edges and recessed warm
LED line lights (material "LED") at the old rib positions (three z = -0.5 - 0.8 i, where the site's
ceiling-glow decals sit); a modern navy portal frame with a gold edge bead at the room end and a
second framed portal with a gold edge at the pitch end.

Every mesh has "UVMap" (planar maps for Floor / Padding / Walls / Ceiling as in v1; elsewhere a copy
of UVLight) and "UVLight". UVLight: the baked (matte) surfaces are packed into one 0-1 square with no
overlaps; the live-lit materials (Steel, PortalGold, LED, Padding, Stitch: see LIVE in useModel.ts)
get a planar UVLight that is never sampled.

Env: OUTD (default scratchpad/tunnel); RENDER=1 (default) for one preview down the tunnel; EXPORT=1.
"""
import sys, os, math
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))      # blender/ (common.py)
sys.path.insert(0, HERE)                       # archlib.py
from archlib import *
import common

OUTD = os.environ.get("OUTD") or "/private/tmp/claude-501/s/511598467265/scratchpad/tunnel"
os.makedirs(OUTD, exist_ok=True)
RENDER = os.environ.get("RENDER", "1") == "1"
EXPORT = os.environ.get("EXPORT", "1") == "1"

reset()

HW, HT, LEN = 0.6, 2.5, 5.0
Y0, Y1 = 0.01, 4.998            # corridor: behind the room portal .. just short of the stadium plane
YP = 4.86                       # room-side face of the pitch-end portal frame
RIBS = [0.5 + 0.8 * i for i in range(6)]
WF = 0.594                      # face of the blocks (wall plane at 0.6, joints 6 mm deep)

M = {
    "PortalNavy": mat("PortalNavy", "#16245a", 0.0, 0.36),
    "Steel": mat("Steel", "#b8c0cc", 0.95, 0.3),
    "PortalGold": mat("PortalGold", "#c9a55a", 1.0, 0.25),
    "Padding": mat("Padding", "#1c2b62", 0.0, 0.42),
    "Stitch": mat("Stitch", "#aab3c9", 0.0, 0.6),
    "WallNavy": mat("WallNavy", "#1a2550", 0.0, 0.34),
    "RubberBase": mat("RubberBase", "#14171d", 0.0, 0.55),
    "Ceiling": mat("Ceiling", "#10162e", 0.0, 0.65),
    "LED": mat("LED", "#fff2de", 0.0, 0.4, emit="#ffe8c6", strength=8.0),
    "Rubber": mat("Rubber", "#2a2d33", 0.0, 0.82),
    "FloorLine": mat("FloorLine", "#eceef2", 0.0, 0.5),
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


def face_dir(bm, d):
    """Orient every face of bm so its normal points along vector d."""
    for f in bm.faces:
        f.normal_update()
        if f.normal.dot(Vector(d)) < 0:
            f.normal_flip()


WALL_UV = lambda co: (co.y / LEN, co.z / HT)

# ---------------------------------------------------------------- room-end portal: modern navy frame, gold edge bead
PATH = [(HW, 0.0), (HW, HT), (-HW, HT), (-HW, 0.0)]          # outward offset = away from the opening
to_portal = lambda a, b, w: (a, -w, b)
prof = [(0.000, -0.010), (0.000, 0.068), (0.016, 0.068), (0.016, 0.090), (0.150, 0.090)]
prof += arc(0.150, 0.084, 0.006, 90, 0, 3)[1:]
prof += [(0.156, 0.072), (0.160, 0.066), (0.160, -0.010)]
add(sweep(PATH, prof, to_portal, closed_path=False, outward_probe=lambda c, n: n.x < 0), "Portal", "PortalNavy", "Portal")
bead = [(0.0005, 0.0685), (0.0005, 0.0860)] + arc(0.0045, 0.0860, 0.0040, 180, 90, 3)[1:] + [(0.0155, 0.0900), (0.0155, 0.0685)]
add(sweep(PATH, bead, to_portal, closed_path=False, outward_probe=lambda c, n: n.x < 0), "PortalBead", "PortalGold", "Gold")

# ribbed steel threshold (as v1)
thr = [(-0.090, 0.0), (-0.078, 0.004)]
for c in [-0.070, -0.062, -0.054, -0.046, -0.038, -0.008, 0.000, 0.008, 0.016]:
    thr += [(c - 0.0012, 0.004), (c - 0.0008, 0.0028), (c + 0.0008, 0.0028), (c + 0.0012, 0.004)]
thr += [(0.026, 0.004), (0.040, 0.0)]
add(prism(thr, -HW + 0.06, HW - 0.06, lambda y, z, x: (x, y, z), caps=(True, True)), "Threshold", "Steel", "Trim")

# ---------------------------------------------------------------- pitch-end portal: navy frame narrowing the opening, gold edge
PX, PZ = 0.48, 2.32
outline = [(-HW, 0.0), (-PX, 0.0), (-PX, PZ), (PX, PZ), (PX, 0.0), (HW, 0.0), (HW, HT), (-HW, HT)]
bm = prism(outline, YP, Y1, lambda p, q, s: (p, s, q))
add(bm, "PitchPortal", "PortalNavy", "Portal")
PATH2 = [(PX, 0.0), (PX, PZ), (-PX, PZ), (-PX, 0.0)]
pbead = [(-0.0015, -0.018), (-0.0015, 0.0)] + arc(0.0020, 0.0, 0.0035, 180, 90, 3)[1:] + \
        [(0.016, 0.0035), (0.016, -0.002), (0.002, -0.002), (0.002, -0.018)]
add(sweep(PATH2, pbead, lambda a, b, w: (a, YP - w, b), closed_path=False, outward_probe=lambda c, n: n.x < 0),
    "PitchBead", "PortalGold", "Gold")

# ---------------------------------------------------------------- painted blockwork (440 x 215 courses, running bond)
BAND_Z0, BAND_Z1 = 1.10, 1.70          # backing board of the padded band
CH, BL, J, CHAM = 0.215, 0.44, 0.008, 0.004
for s in (-1, 1):
    bm = bmesh.new()
    f = quad(bm, (s * HW, Y0, 0.0), (s * HW, YP, 0.0), (s * HW, YP, HT + 0.03), (s * HW, Y0, HT + 0.03))
    face_dir(bm, (-s, 0, 0))
    k = 0
    while k * CH < HT + 0.03:
        z0, z1 = k * CH + J / 2, min((k + 1) * CH - J / 2, HT + 0.03)
        if not (z0 >= BAND_Z0 and z1 <= BAND_Z1 + 0.015):
            y = Y0 - (BL / 2 if k % 2 else 0.0)
            while y < YP:
                a, b = max(y + J / 2, Y0), min(y + BL - J / 2, YP)
                if b - a > 0.03:
                    xb, xf = s * (HW - 0.0004), s * WF
                    za, zb = z0, z1
                    ia = a + (CHAM if a > Y0 + 1e-6 else 0.0)
                    ib = b - (CHAM if b < YP - 1e-6 else 0.0)
                    iza, izb = za + CHAM, (zb - CHAM if zb < HT + 0.029 else zb)
                    back = [bm.verts.new((xb, yy, zz)) for yy, zz in ((a, za), (b, za), (b, zb), (a, zb))]
                    front = [bm.verts.new((xf, yy, zz)) for yy, zz in ((ia, iza), (ib, iza), (ib, izb), (ia, izb))]
                    for i in range(4):
                        bm.faces.new((back[i], back[(i + 1) % 4], front[(i + 1) % 4], front[i]))
                    bm.faces.new(front)
                y += BL
        k += 1
    face_dir_ok = [g for g in bm.faces]
    for g in face_dir_ok:
        g.normal_update()
        if g.normal.x * s > 0.05:
            g.normal_flip()
    uv_planar(bm, WALL_UV)
    add(bm, "Wall", "WallNavy", "Walls", smooth=False)

# ---------------------------------------------------------------- padded band: backing board, leather panels, stitching
BX = HW - 0.030                         # board face
for s in (-1, 1):
    X = lambda u, z, y: (s * (HW - u), y, z)
    board = [(0.0, BAND_Z0), (0.030 - 0.003, BAND_Z0), (0.030, BAND_Z0 + 0.003), (0.030, BAND_Z1), (0.0, BAND_Z1)]
    add(prism(board, Y0, YP, X, caps=(False, False)), "Board", "PortalNavy", "Portal")
    cap = [(0.0, BAND_Z1), (0.026, BAND_Z1)] + arc(0.026, BAND_Z1 + 0.007, 0.007, 270, 450, 8)[1:] + [(0.0, BAND_Z1 + 0.014)]
    add(prism(cap, Y0, YP, X, caps=(False, False)), "BandCap", "Steel", "Trim")
    pin = [(0.0295, 1.118), (0.0312, 1.1185), (0.0312, 1.1255), (0.0295, 1.126)]
    add(prism(pin, Y0, YP, X, caps=(False, False)), "Pinstripe", "PortalGold", "Gold")

PZ0, PZ1 = 1.15, 1.65
NP = 8
PL = (YP - Y0) / NP
SEAM, DE, DC, SI = 0.003, 0.002, 0.020, 0.013          # half seam gap, edge / crown depth, stitch inset
pillow = lambda t: max(0.0, 1.0 - abs(2 * t - 1) ** 6) ** 0.5


def depth(fy, fz):
    return DE + (DC - DE) * pillow(fy) * pillow(fz)


for s in (-1, 1):
    for i in range(NP):
        ya, yb = Y0 + i * PL + SEAM, Y0 + (i + 1) * PL - SEAM
        ly, lz = yb - ya, PZ1 - PZ0
        sy, sz = SI / ly, SI / lz
        FY = sorted({0.0, sy * 0.45, sy, 0.06, 0.14, 0.26, 0.38, 0.5, 0.62, 0.74, 0.86, 0.94, 1 - sy, 1 - sy * 0.45, 1.0})
        FZ = sorted({0.0, sz * 0.45, sz, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 1 - sz, 1 - sz * 0.45, 1.0})
        bm = bmesh.new()
        grid = [[bm.verts.new((s * (BX - depth(fy, fz)), ya + fy * ly, PZ0 + fz * lz)) for fy in FY] for fz in FZ]
        for j in range(len(FZ) - 1):
            for k in range(len(FY) - 1):
                bm.faces.new((grid[j][k], grid[j][k + 1], grid[j + 1][k + 1], grid[j + 1][k]))
        face_dir(bm, (-s, 0, 0))
        uv_planar(bm, WALL_UV)
        add(bm, "Pad", "Padding", "Padding")

        # topstitching: dashes just inside each edge, 0.7 mm proud of the leather
        st = bmesh.new()
        DASH, GAP, W = 0.010, 0.006, 0.0007

        def P(fy, fz, off=0.0007):
            return (s * (BX - depth(fy, fz) - off), ya + fy * ly, PZ0 + fz * lz)

        def run(p0, p1, horizontal):
            L = (p1 - p0)
            n = int(L / (DASH + GAP))
            start = p0 + (L - (n * (DASH + GAP) - GAP)) / 2
            for m in range(n):
                t0 = start + m * (DASH + GAP)
                t1 = t0 + DASH
                yield t0, t1

        for fz in (sz, 1 - sz):
            z = PZ0 + fz * lz
            for t0, t1 in run(ya + SI, yb - SI, True):
                f0, f1 = (t0 - ya) / ly, (t1 - ya) / ly
                dz = W / lz
                vs = [st.verts.new(P(f0, fz - dz)), st.verts.new(P(f1, fz - dz)), st.verts.new(P(f1, fz + dz)), st.verts.new(P(f0, fz + dz))]
                st.faces.new(vs)
        for fy in (sy, 1 - sy):
            for t0, t1 in run(PZ0 + SI + 0.006, PZ1 - SI - 0.006, False):
                f0, f1 = (t0 - PZ0) / lz, (t1 - PZ0) / lz
                dy = W / ly
                vs = [st.verts.new(P(fy - dy, f0)), st.verts.new(P(fy + dy, f0)), st.verts.new(P(fy + dy, f1)), st.verts.new(P(fy - dy, f1))]
                st.faces.new(vs)
        face_dir(st, (-s, 0, 0))
        add(st, "Stitch", "Stitch", "Stitch", smooth=False)

# ---------------------------------------------------------------- rubber cove skirting (120 mm)
skirt = [(0.0, 0.120), (0.009, 0.120), (0.013, 0.116), (0.013, 0.040)]
skirt += arc(0.043, 0.040, 0.030, 180, 270, 8)[1:]
skirt += [(0.050, 0.006), (0.054, 0.0), (0.0, 0.0)]
for s in (-1, 1):
    add(prism(skirt, Y0, YP, lambda u, z, y: (s * (WF - u), y, z), caps=(False, False)), "Skirting", "RubberBase", "Skirting")

# ---------------------------------------------------------------- brushed-steel handrails on brackets
RZ, RR, RO = 0.95, 0.019, 0.065                     # rail height, radius, offset from the block face
circle = [(RR * math.cos(t), RR * math.sin(t)) for t in (math.tau * i / 14 for i in range(14))]
for s in (-1, 1):
    xr = s * (WF - RO)
    ya_, yb_ = 0.24, 4.62
    path = [(s * x, y) for x, y in arc(WF, ya_ + RO, RO, -90, -180, 6) + arc(WF, yb_, RO, 180, 90, 6)]
    prof = [(u, RZ + w) for u, w in circle]
    bm = sweep(path, prof, lambda a, b, w: (a, b, w), closed_path=False)
    add(bm, "Rail", "Steel", "Rails")
    rose = lambda y, z: lathe2([(0.0, 0.034), (-s * 0.005, 0.034), (-s * 0.008, 0.029), (-s * 0.008, 0.0)], 16, "X",
                               (s * WF, y, z))
    for y in (ya_, yb_ + RO):
        add(rose(y, RZ), "Rose", "Steel", "Rails")
    for y in (0.9, 1.7, 2.5, 3.3, 4.1):
        zb = RZ - 0.075
        add(rose(y, zb), "Rose", "Steel", "Rails")
        add(lathe2([(0.0, 0.0), (0.0, 0.0075), (-s * (RO + 0.0075), 0.0075), (-s * (RO + 0.0075), 0.0)], 10, "X",
                   (s * WF, y, zb)), "Arm", "Steel", "Rails")
        add(lathe2([(0.0, 0.0075), (0.075 - RR + 0.004, 0.0075), (0.075 - RR + 0.004, 0.0)], 10, "Z", (xr, y, zb)),
            "Stem", "Steel", "Rails")

# ---------------------------------------------------------------- dropped ceiling, shadow-gap edges, recessed LED line lights
CX, CZ, PLEN = 0.585, HT, HT + 0.03
TW, TL = 0.04, 0.50                                  # trough half width / half length
bm = bmesh.new()
quad(bm, (-HW, Y0, PLEN), (HW, Y0, PLEN), (HW, YP, PLEN), (-HW, YP, PLEN))   # plenum above the panels
spans = []
edges = [Y0] + [e for r in RIBS for e in (r - TW, r + TW)] + [YP]
for a, b in zip(edges[::2], edges[1::2]):
    if Y0 < a and b < YP:
        m = (a + b) / 2
        spans += [(a, m - 0.003), (m + 0.003, b)]
    else:
        spans.append((a, b))
for a, b in spans:
    quad(bm, (-CX, a, CZ), (CX, a, CZ), (CX, b, CZ), (-CX, b, CZ))
for r in RIBS:
    for s in (-1, 1):
        quad(bm, (s * TL, r - TW, CZ), (s * CX, r - TW, CZ), (s * CX, r + TW, CZ), (s * TL, r + TW, CZ))
face_dir(bm, (0, 0, -1))
for s in (-1, 1):                                    # panel edges at the shadow gap
    e = bmesh.new()
    quad(e, (s * CX, Y0, CZ), (s * CX, YP, CZ), (s * CX, YP, CZ + 0.012), (s * CX, Y0, CZ + 0.012))
    face_dir(e, (s, 0, 0))
    tmp = bpy.data.meshes.new("tmp")
    e.to_mesh(tmp)
    e.free()
    bm.from_mesh(tmp)
    bpy.data.meshes.remove(tmp)
uv_planar(bm, lambda co: ((co.x + HW) / (2 * HW), co.y / LEN))
add(bm, "Ceiling", "Ceiling", "Ceiling", smooth=False)

for r in RIBS:
    bm = bmesh.new()
    out_, in_ = rrect(2 * TL, 2 * TW, 0.006, 2, 0, r), rrect(2 * TL - 0.016, 2 * TW - 0.016, 0.003, 2, 0, r)
    rings = [[bm.verts.new((x, y, z)) for x, y in pts] for pts, z in
             ((out_, CZ), (out_, CZ - 0.0012), (in_, CZ - 0.0012), (in_, CZ + 0.008))]
    n = len(out_)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(n):
            bm.faces.new((r0[k], r0[(k + 1) % n], r1[(k + 1) % n], r1[k]))
    for g in bm.faces:                               # everything here is seen from below / inside the slot
        g.normal_update()
        c = g.calc_center_median()
        inward = Vector((0, r, CZ)) - c
        want = Vector((0, 0, -1)) if abs(g.normal.z) > 0.7 else Vector((inward.x, inward.y - 0, 0))
        if abs(g.normal.z) > 0.7 and g.normal.z > 0:
            g.normal_flip()
        elif abs(g.normal.z) <= 0.7 and g.normal.dot(Vector((-c.x, r - c.y, 0))) < 0:
            g.normal_flip()
    add(bm, "Bezel", "Steel", "Trim")
    # opal lens, bowed 6 mm down so it still reads from a low angle down the corridor
    bm = bmesh.new()
    rows = []
    for i in range(7):
        t = -1 + 2 * i / 6
        rows.append([bm.verts.new((x, r + (TW - 0.009) * t, CZ + 0.006 - 0.0075 * (1 - t * t))) for x in (-TL + 0.009, TL - 0.009)])
    for r0, r1 in zip(rows, rows[1:]):
        bm.faces.new((r0[0], r1[0], r1[1], r0[1]))
    face_dir(bm, (0, 0, -1))
    add(bm, "LED", "LED", "LED")

# ---------------------------------------------------------------- floor: dark-grey stud-proof rubber, ribbed field, white edge lines
bm = bmesh.new()
quad(bm, (-HW, Y0, 0.0), (HW, Y0, 0.0), (HW, Y1, 0.0), (-HW, Y1, 0.0))
face_dir(bm, (0, 0, 1))
uv_planar(bm, lambda co: ((co.x + HW) / (2 * HW), co.y / LEN))
add(bm, "FloorBase", "Rubber", "Floor", smooth=False)

FX, RH, PITCH = 0.44, 0.0028, 0.022
run = [(-FX - 0.006, 0.0), (-FX, 0.0007)]
x0 = -FX
while x0 + PITCH <= FX + 1e-6:
    run += [(x0 + 0.004, 0.0007), (x0 + 0.0065, RH), (x0 + 0.0155, RH), (x0 + 0.018, 0.0007)]
    x0 += PITCH
run += [(FX, 0.0007), (FX + 0.006, 0.0)]
bm = bmesh.new()
RY0 = 0.05
rings = [[bm.verts.new((x, y, z * k)) for x, z in run] for y, k in ((RY0, 0.0), (RY0 + 0.012, 1.0), (Y1, 1.0))]
for ra, rb in zip(rings, rings[1:]):
    for i in range(len(run) - 1):
        bm.faces.new((ra[i], ra[i + 1], rb[i + 1], rb[i]))
for f in bm.faces:
    f.normal_update()
    if f.normal.z < 0:
        f.normal_flip()
uv_planar(bm, lambda co: ((co.x + HW) / (2 * HW), co.y / LEN))
add(bm, "Ribbed", "Rubber", "Floor")

bm = bmesh.new()
for s in (-1, 1):
    quad(bm, (s * 0.458, RY0, 0.0006), (s * 0.508, RY0, 0.0006), (s * 0.508, YP, 0.0006), (s * 0.458, YP, 0.0006))
face_dir(bm, (0, 0, 1))
add(bm, "FloorLines", "FloorLine", "FloorLines", smooth=False)

# ---------------------------------------------------------------- join, shade
final = join_groups(["Portal", "Gold", "Trim", "Rails", "Padding", "Stitch", "Skirting", "Walls", "Ceiling", "LED",
                     "Floor", "FloorLines"])
for g, ob in final.items():
    if g in ("Walls", "Ceiling", "FloorLines", "Stitch", "Floor"):
        finish(ob, flat=True)
    elif g in ("LED", "Padding"):
        finish(ob, 70, weighted=False)
    elif g == "Rails":
        finish(ob, 50, weighted=False)
    else:
        finish(ob, 40)

# ---------------------------------------------------------------- UV layers
LIVE_GROUPS = {"Gold", "Trim", "Rails", "Padding", "Stitch", "LED"}


def light_uvs(objs):
    baked = [o for o in objs if o.name not in LIVE_GROUPS]
    live = [o for o in objs if o.name in LIVE_GROUPS]
    copy = set()
    for ob in objs:
        me = ob.data
        if "UVMap" not in me.uv_layers:
            me.uv_layers.new(name="UVMap")
            copy.add(ob.name)
        me.uv_layers.active = me.uv_layers.get("UVLight") or me.uv_layers.new(name="UVLight")
    # baked surfaces: one shared, non-overlapping 0-1 atlas
    bpy.ops.object.select_all(action="DESELECT")
    for ob in baked:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = baked[0]
    bpy.context.scene.tool_settings.use_uv_select_sync = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.reveal()
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.01, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin=0.003)
    bpy.ops.object.mode_set(mode="OBJECT")
    # live-lit materials never sample the light map: a cheap planar UVLight keeps the layout uniform
    for ob in live:
        me = ob.data
        lay = me.uv_layers["UVLight"]
        for poly in me.polygons:
            for li in poly.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                lay.data[li].uv = (min(max((co.y + 0.1) / 5.2, 0), 1), min(max(co.z / 2.7, 0), 1))
    for ob in objs:
        me = ob.data
        if ob.name in copy:
            buf = [0.0] * (2 * len(me.loops))
            me.uv_layers["UVLight"].data.foreach_get("uv", buf)
            me.uv_layers["UVMap"].data.foreach_set("uv", buf)
        for lay in me.uv_layers:                     # snap to a 1/8192 grid: compresses ~2x better
            buf = [0.0] * (2 * len(me.loops))
            lay.data.foreach_get("uv", buf)
            lay.data.foreach_set("uv", [round(x * 8192.0) / 8192.0 for x in buf])
        me.uv_layers.active = me.uv_layers["UVMap"]
        me.uv_layers["UVMap"].active_render = True
        assert [l.name for l in me.uv_layers] == ["UVMap", "UVLight"], (ob.name, [l.name for l in me.uv_layers])


light_uvs(list(final.values()))
report(list(final.values()))
if EXPORT:
    common.export_glb(os.path.join(OUTD, "tunnel-v2.glb"), texcoords=True)

# ---------------------------------------------------------------- preview: one view down the tunnel
if RENDER:
    bm = bmesh.new()
    for (xa, xb, za, zb) in ((-3.0, -0.76, 0, 3.4), (0.76, 3.0, 0, 3.4), (-0.76, 0.76, 2.66, 3.4)):
        quad(bm, (xa, -0.0905, za), (xa, -0.0905, zb), (xb, -0.0905, zb), (xb, -0.0905, za))
    me = bpy.data.meshes.new("PreviewWall")
    bm.to_mesh(me)
    wob = bpy.data.objects.new("PreviewWall", me)
    bpy.context.collection.objects.link(wob)
    me.materials.append(mat("PreviewPlaster", "#b4bfd2", 0.0, 0.9, cull=False))
    bm = bmesh.new()
    quad(bm, (-HW, 5.0, 0), (HW, 5.0, 0), (HW, 5.0, HT), (-HW, 5.0, HT))
    me = bpy.data.meshes.new("PreviewStadium")
    bm.to_mesh(me)
    sob = bpy.data.objects.new("PreviewStadium", me)
    bpy.context.collection.objects.link(sob)
    me.materials.append(mat("PreviewStadiumM", "#6f8fd8", 0.0, 0.9, emit="#a8bdf0", strength=3.0, cull=False))
    for y0 in RIBS:
        area_light(f"LED{y0}", (0, y0, CZ - 0.01), (0, y0, 0), 14, 1.0, color=(1.0, 0.9, 0.78), size_y=0.06)
    area_light("StadiumGlow", (0, 4.8, 1.2), (0, 0, 1.0), 40, 0.9, color=(0.8, 0.86, 1.0), size_y=2.2)
    shot(os.path.join(OUTD, "tunnel-v2_inside.png"), cam_loc=(0.16, -1.4, 1.55), target=(-0.04, 4.0, 1.25), lens=26,
         size=(560, 640), world=(0.02, 0.025, 0.04), samples=32)
