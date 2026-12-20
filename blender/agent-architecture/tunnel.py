"""Players' tunnel for Tunnel.tsx.

Origin = the Tunnel hotspot origin: floor level, centre of the opening, on the back-wall plane
([TUNNEL.x, 0, ROOM.BACK] in the room). Blender +Y runs INTO the tunnel (three.js -Z); the
corridor ends at Blender Y = 5 (three z = -5), where the site keeps its own Stadium plane.
Opening 1.2 x 2.5; portal frame 1.52 x 2.66, three z -0.01..+0.09; ribs at three z -0.5 - 0.8 i.

Env: RENDER=inside,wall,ceiling,portal (default all) or none; EXPORT=1 (default).
"""
import sys, os, math
sys.path.append("/private/tmp/claude-501/s/511598467265/scratchpad/blender/agent-architecture")
from archlib import *

RENDER = [r for r in os.environ.get("RENDER", "inside,wall,ceiling,portal").split(",") if r and r != "none"]
EXPORT = os.environ.get("EXPORT", "1") == "1"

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


# ---------------------------------------------------------------- portal frame (profile swept up, across, down)
PATH = [(HW, 0.0), (HW, HT), (-HW, HT), (-HW, 0.0)]          # outward offset = away from the opening
prof = [(0.000, -0.010), (0.000, 0.072), (0.030, 0.072)]
prof += arc(0.040, 0.080, 0.010, 180, 90, 4)                  # rounded step up from the reveal
prof += arc(0.146, 0.076, 0.014, 90, 0, 5)                    # outer front edge
prof += [(0.160, -0.010)]
to_portal = lambda a, b, w: (a, -w, b)


def outward_from_opening(c, n):
    # the first side face is the jamb (u = 0 .. along w): it must face the opening centre (-X here)
    return n.x < 0


bm = sweep(PATH, prof, to_portal, closed_path=False, outward_probe=outward_from_opening)
add(bm, "Portal", "PortalNavy", "Portal")

# brushed steel L-trim: a 27 mm face on the reveal, returning 75 mm along the jamb
trim = [(-0.0025, 0.0)]
trim += arc(0.0005, 0.0725, 0.003, 180, 90, 3)
trim += arc(0.0255, 0.0740, 0.0015, 90, 0, 2)
trim += [(0.027, 0.072), (0.0, 0.072), (0.0, 0.0)]
bm = sweep(PATH, trim, to_portal, closed_path=False, outward_probe=lambda c, n: n.x < 0)
add(bm, "Trim", "Steel", "Trim")

# fine gold pinstripe inlaid round the portal face, 6 mm wide, 30 mm in from the outer edge
pin = [(0.118, 0.0895), (0.118, 0.0907), (0.1185, 0.0912), (0.1235, 0.0912), (0.124, 0.0907), (0.124, 0.0895)]
bm = sweep(PATH, pin, to_portal, closed_path=False, closed_profile=False, outward_probe=lambda c, n: n.x < 0)
add(bm, "Pinstripe", "PortalGold", "Trim")

# steel threshold plate across the opening
thr = [(-0.090, 0.0), (-0.076, 0.004), (0.026, 0.004), (0.040, 0.0)]
bm = prism(thr, -HW, HW, lambda y, z, x: (x, y, z), caps=(True, True))
add(bm, "Threshold", "Steel", "Trim")

# ---------------------------------------------------------------- rib frames with recessed light housings
for y0 in RIBS:
    rf = RIB_FILLET
    outline = [(-0.61, 0.0), (-0.61, 2.51), (0.61, 2.51), (0.61, 0.0), (RIB_IN, 0.0)]
    outline += arc(RIB_IN - rf, SOFFIT - rf, rf, 0, 90, 4)
    outline += arc(-RIB_IN + rf, SOFFIT - rf, rf, 90, 180, 4)
    outline += [(-RIB_IN, 0.0)]
    bm = prism(outline, y0 - RIB_HALF, y0 + RIB_HALF, lambda p, q, s: (p, s, q))

    def inner(v):
        return abs(v.co.x) <= RIB_IN + 1e-6 and v.co.z <= SOFFIT + 1e-6 and v.co.z > 1e-6

    cap_edges = [e for e in bm.edges if all(abs(abs(v.co.y - y0) - RIB_HALF) < 1e-6 for v in e.verts)
                 and all(inner(v) or (abs(abs(v.co.x) - RIB_IN) < 1e-6) for v in e.verts)
                 and not all(v.co.z < 1e-6 for v in e.verts)]
    bevel_edges(bm, cap_edges, 0.010, 2)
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

    # opal lens, bowed 6.5 mm down so it still reads from a low angle down the corridor
    bm = bmesh.new()
    n = 6
    rows = []
    for i in range(n + 1):
        t = -1 + 2 * i / n
        y = y0 + 0.028 * t
        z = SOFFIT + 0.008 - 0.0065 * (1 - t * t)
        rows.append([bm.verts.new((x, y, z)) for x in (-0.363, 0.363)])
    for r0, r1 in zip(rows, rows[1:]):
        bm.faces.new((r0[0], r1[0], r1[1], r0[1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for g in bm.faces:
        g.normal_update()
        if g.normal.z > 0:
            g.normal_flip()
    add(bm, "Lights", "Lights", "Lights")

    # steel kick shoes at the foot of each pilaster
    for s in (-1, 1):
        bm = prism(rrect(0.075, 0.13, 0.004, 1), 0.0, 0.10,
                   lambda p, q, z: (s * (0.5725 + p * -1), y0 + q, z), caps=(False, True))
        bevel(bm, 0.0025, 1, lambda e: all(v.co.z > 0.1 - 1e-6 for v in e.verts))
        add(bm, "Shoe", "Steel", "Trim")

# ---------------------------------------------------------------- padded wall panels (2 columns x 4 rows per bay)
BAYS = [(Y0, RIBS[0] - RIB_HALF)] + [(a + RIB_HALF, b - RIB_HALF) for a, b in zip(RIBS, RIBS[1:])] \
    + [(RIBS[-1] + RIB_HALF, Y1)]
D_EDGE, D_SEAM, D_CROWN = 0.003, 0.010, 0.042


def axis_samples(a, b, n_panels):
    """Grid coordinates and their cushion weights along one axis of a bay."""
    L = (b - a) / n_panels
    cs, gs, seam = [], [], []
    for k in range(n_panels):
        base = a + k * L
        for off, g in ((0.0, 0.0), (0.022, 0.6), (0.07, 0.95), (L - 0.07, 0.95), (L - 0.022, 0.6)):
            cs.append(base + off)
            gs.append(g)
            seam.append(off == 0.0)
    cs.append(b)
    gs.append(0.0)
    seam.append(True)
    return cs, gs, seam


button_pts = []
for s in (-1, 1):
    for ya, yb in BAYS:
        ys, gy, _ = axis_samples(ya, yb, 2)
        zs, gz, _ = axis_samples(PAD_Z0, PAD_Z1, 4)
        bm = bmesh.new()
        grid = []
        for j, z in enumerate(zs):
            row = []
            for i, y in enumerate(ys):
                edge = i in (0, len(ys) - 1) or j in (0, len(zs) - 1)
                d = D_EDGE if edge else D_SEAM + (D_CROWN - D_SEAM) * gy[i] * gz[j]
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

BTN = [(0.006, 0.0105), (0.0125, 0.0100), (0.0158, 0.0060), (0.0166, 0.0)]
for s, y, z in button_pts:
    bm = lathe2([(-s * h, r) for h, r in BTN], 6, "X", (s * HW, y, z))
    uv_planar(bm, lambda co: (co.y / LEN, co.z / HT))
    add(bm, "Button", "Padding", "Padding")

# ---------------------------------------------------------------- rubber cove skirting and steel capping rail
skirt = [(0.0, 0.150), (0.009, 0.150), (0.013, 0.146), (0.013, 0.040)]
skirt += arc(0.043, 0.040, 0.030, 180, 270, 5)[1:]
skirt += [(0.052, 0.006), (0.056, 0.0), (0.0, 0.0)]
cap = [(0.0, 2.350), (0.012, 2.350)] + arc(0.012, 2.361, 0.011, 270, 450, 6)[1:] + [(0.0, 2.372)]
for s in (-1, 1):
    bm = prism(skirt, Y0, Y1, lambda u, z, y: (s * (HW - u), y, z), caps=(False, False))
    add(bm, "Skirting", "RubberBase", "Skirting")
    bm = prism(cap, Y0, Y1, lambda u, z, y: (s * (HW - u), y, z), caps=(False, False))
    add(bm, "Capping", "Steel", "Fittings")

# ---------------------------------------------------------------- shell: wall backing, ceiling
for s in (-1, 1):
    bm = bmesh.new()
    f = quad(bm, (s * HW, Y0, 0.0), (s * HW, Y1, 0.0), (s * HW, Y1, HT), (s * HW, Y0, HT))
    f.normal_update()
    if f.normal.x * s > 0:
        f.normal_flip()
    uv_planar(bm, lambda co: (co.y / LEN, co.z / HT))
    add(bm, "Wall", "WallNavy", "Walls", smooth=False)
bm = bmesh.new()
f = quad(bm, (-HW, Y0, HT), (HW, Y0, HT), (HW, Y1, HT), (-HW, Y1, HT))
f.normal_update()
if f.normal.z > 0:
    f.normal_flip()
uv_planar(bm, lambda co: ((co.x + HW) / (2 * HW), co.y / LEN))
add(bm, "Ceiling", "Ceiling", "Ceiling", smooth=False)

# ---------------------------------------------------------------- rubber floor with a ribbed centre runner
bm = bmesh.new()
f = quad(bm, (-HW, Y0, 0.0), (HW, Y0, 0.0), (HW, Y1, 0.0), (-HW, Y1, 0.0))
f.normal_update()
if f.normal.z < 0:
    f.normal_flip()
uv_planar(bm, lambda co: ((co.x + HW) / (2 * HW), co.y / LEN))
add(bm, "FloorBase", "Rubber", "Floor", smooth=False)

run = [(-0.400, 0.0), (-0.392, 0.003), (-0.380, 0.003)]
x0 = -0.378
while x0 < 0.376:
    run += [(x0, 0.0018), (x0 + 0.006, 0.0018), (x0 + 0.008, 0.0040), (x0 + 0.018, 0.0040)]
    x0 += 0.020
run += [(0.378, 0.0018), (0.380, 0.003), (0.392, 0.003), (0.400, 0.0)]
bm = bmesh.new()
RY0 = 0.05
ra = [bm.verts.new((x, RY0, z)) for x, z in run]
rb = [bm.verts.new((x, Y1, z)) for x, z in run]
for i in range(len(run) - 1):
    g = bm.faces.new((ra[i], ra[i + 1], rb[i + 1], rb[i]))
    g.normal_update()
    if g.normal.z < 0 and abs(g.normal.x) < 0.9:
        g.normal_flip()
endcap = bm.faces.new(ra)
endcap.normal_update()
if endcap.normal.y > 0:
    endcap.normal_flip()
uv_planar(bm, lambda co: ((co.x + HW) / (2 * HW), co.y / LEN))
add(bm, "Runner", "Rubber", "Floor")

# ---------------------------------------------------------------- floor guide lights (steel bezel + lens) by each rib
bez = [(-0.0090, 0.0), (-0.0090, 0.0024), (-0.0072, 0.0032), (0.0035, 0.0032), (0.0090, 0.0)]
for y0 in RIBS:
    for s in (-1, 1):
        cx = s * (HW - 0.12)
        bm = sweep(rrect(0.065, 0.065, 0.009, 1, cx, y0), bez, lambda a, b, w: (a, b, w))
        add(bm, "Bezel", "Steel", "Fittings")
        bm = bmesh.new()
        f = bm.faces.new([bm.verts.new((x, y, 0.0018)) for x, y in rrect(0.056, 0.056, 0.0045, 1, cx, y0)])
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
report(list(final.values()))
if EXPORT:
    export(os.path.join(OUTD, "tunnel.glb"))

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
