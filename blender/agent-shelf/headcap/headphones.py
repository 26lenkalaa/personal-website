"""Over-ear headphones, modelled 'as worn' (cups on +-X, band over +Z, face -Y), then laid down
on the shelf: rotated about X by 90deg + delta so the band points forward (-Y) and its top and
both cup rims touch z = 0. Origin = footprint bbox centre, z = 0 at the lowest point.
Env: TAG (png prefix), EXPORT=1 to write the GLB, VIEWS = 'a' | 'b' | 'c' view set."""
import sys, os, math
WD = "/private/tmp/claude-501/s/511598467265/scratchpad/blender"
sys.path.append(WD)
sys.path.append(os.path.join(WD, "agent-shelf", "headcap"))
from common import reset, tri_count, export_glb
from hc_util import *
import bmesh
from mathutils import Vector, Matrix

reset()
M_PLASTIC, M_LEATHER, M_METAL, M_GOLD, M_FABRIC = range(5)
mats = [
    mat("Plastic", "#1b1e25", 0.0, 0.5),
    mat("Leather", "#25272d", 0.0, 0.4),
    mat("Metal", "#cfd3da", 1.0, 0.22),
    mat("Gold", "#c9a55a", 1.0, 0.28),
    mat("Fabric", "#0e0f12", 0.0, 0.95),
]

# ---- dimensions (metres, worn frame) ----
SQ = 2.25                 # squircle exponent of the oval cups
CUP_IN = 0.072            # pad / shell joint (x)
AY, AZ = 0.034, 0.040     # shell semi-axes at the pad side (cup ~0.068 x 0.080)
N_AROUND = 40
XB, ZB0 = 0.0905, 0.064   # band ends (centreline) - sliders run straight down from here
HC = 0.1305               # band centreline at the top

def oval(sy, sz, th, n=SQ):
    c, s = math.cos(th), math.sin(th)
    e = 2.0 / n
    return sy * math.copysign(abs(c) ** e, c), sz * math.copysign(abs(s) ** e, s)

def oval_n(sy, sz, th):
    h = 1e-4
    y0, z0 = oval(sy, sz, th - h)
    y1, z1 = oval(sy, sz, th + h)
    ty, tz = y1 - y0, z1 - z0
    L = math.hypot(ty, tz)
    return tz / L, -ty / L   # outward for a CCW curve

THS = [i / N_AROUND * math.tau for i in range(N_AROUND)]
bm = bmesh.new()
cup_verts, band_verts = [], []

def track(lst, vs):
    lst.extend(vs)
    return vs

def build_cup(side):
    sx = side
    # --- ear pad: a pillowy leather ring swept round the oval ---
    MY, MZ = AY - 0.0068, AZ - 0.0068     # path through the middle of the cushion
    NP = 14
    prof = []
    for k in range(NP):
        p = k / NP * math.tau
        c, s = math.cos(p), math.sin(p)
        dr = 0.0080 * math.copysign(abs(c) ** 0.6, c)
        if s >= 0:   # towards the head: round, plump
            dh = 0.009 + 0.0094 * s ** 0.8
        else:        # flat where it sits on the cup
            dh = 0.009 - 0.009 * abs(s) ** 0.3
        prof.append((dr, dh))
    rings = []
    for th in THS:
        y, z = oval(MY, MZ, th)
        ny, nz = oval_n(MY, MZ, th)
        rings.append(track(cup_verts, verts(bm, [(sx * (CUP_IN - dh), y + dr * ny, z + dr * nz) for dr, dh in prof])))
    pad = grid(bm, rings, closed_u=True, closed_v=True, mat=M_LEATHER)
    # --- dark fabric across the opening ---
    ring = track(cup_verts, verts(bm, [(sx * (CUP_IN - 0.0012),) + oval(MY - 0.0055, MZ - 0.0055, th) for th in THS]))
    fab, cv = fan(bm, ring, (sx * (CUP_IN - 0.0016), 0, 0), mat=M_FABRIC)
    cup_verts.append(cv)
    # --- cup shell: ovals lofted out to a softly domed outer face ---
    shell = [(0.985, 0.0712), (1.0, 0.0732), (1.008, 0.0762), (1.0, 0.0802), (0.972, 0.0842), (0.93, 0.0874),
             (0.875, 0.0899), (0.818, 0.0916), (0.775, 0.0926), (0.70, 0.0932), (0.48, 0.0938), (0.24, 0.0941)]
    rings = [track(cup_verts, verts(bm, [(sx * x,) + oval(AY * s, AZ * s, th) for th in THS])) for s, x in shell]
    sh = grid(bm, rings, mat=M_PLASTIC)
    f2, cv = fan(bm, rings[-1], (sx * 0.0942, 0, 0), mat=M_PLASTIC)
    cup_verts.append(cv)
    # --- gold trim ring where the side wall turns into the face ---
    RS, RX, RR = 0.797, 0.0922, 0.0011
    rings = []
    for th in THS:
        y, z = oval(AY * RS, AZ * RS, th)
        ny, nz = oval_n(AY * RS, AZ * RS, th)
        pts = []
        for k in range(6):
            p = k / 6 * math.tau
            dr, dx = RR * math.cos(p), RR * 0.8 * math.sin(p)
            pts.append((sx * (RX + dx + 0.0003), y + dr * ny, z + dr * nz))
        rings.append(track(cup_verts, verts(bm, pts)))
    grid(bm, rings, closed_v=True, mat=M_GOLD)
    # --- yoke: a slim arc round the top half of the cup, pivots front and back ---
    YX = 0.0914                  # yoke centre x
    s_in = 0.89                  # shell scale under the yoke's inner edge
    YSY, YSZ = AY * s_in + 0.0024, AZ * s_in + 0.0024
    HR, HXW, RC = 0.0016, 0.00225, 0.0009
    yprof = []
    for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(3):
            a = math.radians(a0 + k * 45)
            yprof.append((cx * (HR - RC) + RC * math.cos(a), cy * (HXW - RC) + RC * math.sin(a)))
    rings = []
    NY = 26
    for i in range(NY + 1):
        th = i / NY * math.pi
        y, z = oval(YSY, YSZ, th)
        ny, nz = oval_n(YSY, YSZ, th)
        rings.append(track(cup_verts, verts(bm, [(sx * (YX + dx), y + dr * ny, z + dr * nz) for dr, dx in yprof])))
    grid(bm, rings, mat=M_PLASTIC)
    for r, th in ((rings[0], 0.0), (rings[-1], math.pi)):
        y, z = oval(YSY, YSZ, th)
        fl, cv = fan(bm, r, (sx * YX, y, z), mat=M_PLASTIC, smooth=False, flip=(th == 0.0))
        cup_verts.append(cv)
    # pivot bosses (axis along Y) where the arms meet the cup
    for sy in (-1, 1):
        y_out = sy * (YSY + HR + 0.0002)
        y_in = sy * (AY * 0.74)
        br, BX = 0.0024, 0.0905
        ring_o = track(cup_verts, verts(bm, [(sx * BX + br * math.cos(a), y_out, br * math.sin(a)) for a in [k / 12 * math.tau for k in range(12)]]))
        ring_i = track(cup_verts, verts(bm, [(sx * BX + br * math.cos(a), y_in, br * math.sin(a)) for a in [k / 12 * math.tau for k in range(12)]]))
        grid(bm, [ring_i, ring_o], mat=M_PLASTIC)
        fl, cv = fan(bm, ring_o, (sx * BX, y_out + sy * 0.0004, 0), mat=M_METAL, smooth=False)
        cup_verts.append(cv)
    # --- hinge block on top of the yoke, the slider rises from it ---
    hb = bmesh.new()
    bmesh.ops.create_cube(hb, size=1.0)
    bmesh.ops.scale(hb, vec=(0.0062, 0.0105, 0.0092), verts=hb.verts)
    bmesh.ops.bevel(hb, geom=list(hb.edges), offset=0.0022, segments=2, affect="EDGES")
    bmesh.ops.translate(hb, verts=hb.verts, vec=(sx * XB, 0, YSZ + 0.0042))
    me = bpy.data.meshes.new("tmp")
    hb.to_mesh(me)
    hb.free()
    vmap = {}
    for v in me.vertices:
        nv = bm.verts.new(v.co)
        vmap[v.index] = nv
        cup_verts.append(nv)
    for p in me.polygons:
        f = bm.faces.new([vmap[i] for i in p.vertices])
        f.material_index = M_PLASTIC
        f.smooth = True
    bpy.data.meshes.remove(me)
    # --- metal slider: a flat bar from the hinge up into the band end ---
    SW, ST, z0, z1 = 0.0047, 0.0011, YSZ + 0.006, ZB0 + 0.008
    sp = []
    for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(2):
            a = math.radians(a0 + k * 90)
            sp.append((cx * (ST - 0.0008) + 0.0008 * math.cos(a), cy * (SW - 0.0008) + 0.0008 * math.sin(a)))
    rings = [verts(bm, [(sx * XB + dx, dy, z) for dx, dy in sp]) for z in (z0, z1)]
    grid(bm, rings, mat=M_METAL)
    # notches along the slider (size marks)
    return

for side in (1, -1):
    build_cup(side)

# ---- headband: semi-elliptical plastic band, narrower towards the ends ----
NB = 44
A_, B_ = XB, HC - ZB0

def band_frame(t):
    p = Vector((A_ * math.cos(t), 0, ZB0 + B_ * math.sin(t)))
    n = Vector((B_ * math.cos(t), 0, A_ * math.sin(t))).normalized()
    return p, n

def rrect(hw, ht, rc, per=4):
    pts = []
    for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(per):
            a = math.radians(a0 + k * 90 / (per - 1))
            pts.append((cx * (hw - rc) + rc * math.cos(a), cy * (ht - rc) + rc * math.sin(a)))
    return pts

rings = []
for i in range(NB + 1):
    t = i / NB * math.pi
    st = math.sin(t)
    w = 0.0205 + 0.0115 * st ** 1.4
    th = 0.0064 + 0.0016 * (1 - st) ** 5
    p, n = band_frame(t)
    rings.append(track(band_verts, verts(bm, [p + n * pn + Vector((0, pb, 0)) for pb, pn in rrect(w / 2, th / 2, th / 2 * 0.85)])))
grid(bm, rings, mat=M_PLASTIC)
for r, t in ((rings[0], 0.0), (rings[-1], math.pi)):
    p, n = band_frame(t)
    fl, cv = fan(bm, r, p - Vector((0, 0, 0.0004)), mat=M_PLASTIC, smooth=False, flip=(t > 1))
    band_verts.append(cv)

# ---- leather cushion under the top of the band ----
T0 = 0.47
NC, NPC = 30, 14
cring = []
for i in range(1, NC):
    t = T0 + (math.pi - 2 * T0) * i / NC
    e = math.sin(math.pi * i / NC) ** 0.38
    st = math.sin(t)
    th_band = 0.0064 + 0.0016 * (1 - st) ** 5
    hc = 0.0088 * e
    wc = (0.0205 + 0.0115 * st ** 1.4) * (0.62 + 0.2 * e)
    p, n = band_frame(t)
    nc = -th_band / 2 - hc / 2 + 0.0006
    pts = []
    for k in range(NPC):
        a = k / NPC * math.tau
        c, s = math.cos(a), math.sin(a)
        pb = wc / 2 * math.copysign(abs(c) ** 0.42, c)
        pn = nc + hc / 2 * math.copysign(abs(s) ** (0.3 if s > 0 else 0.75), s)
        pts.append(p + n * pn + Vector((0, pb, 0)))
    cring.append(track(band_verts, verts(bm, pts)))
grid(bm, cring, mat=M_LEATHER)
for r, t in ((cring[0], T0), (cring[-1], math.pi - T0)):
    p, n = band_frame(t)
    fl, cv = fan(bm, r, p + n * (-0.0064 / 2), mat=M_LEATHER, flip=(t > 1))
    band_verts.append(cv)

bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

# ---- gold 'AL' logo on top of the band (reads upright from the front once laid down) ----
def band_map(sx, sy, off):
    t = math.pi / 2 - sx / A_
    p, n = band_frame(t)
    return p + n * (0.0064 / 2 + off) + Vector((0, sy, 0))
lp, lf = text_mesh("AL", 0.0088, bold=0.00012)
emboss(bm, lp, lf, band_map, M_GOLD, top=0.00035, bottom=-0.0002)

# ---- lay it down: solve delta so the band top and the cup rims both touch the shelf ----
def lowest(vs, d):
    cd, sd = math.cos(d), math.sin(d)
    return min(v.co.y * cd - v.co.z * sd for v in vs)

lo_d, hi_d = 0.0, math.radians(40)
for _ in range(60):
    mid = (lo_d + hi_d) / 2
    if lowest(band_verts, mid) - lowest(cup_verts, mid) > 0:
        lo_d = mid
    else:
        hi_d = mid
delta = (lo_d + hi_d) / 2
print("delta (deg):", math.degrees(delta))
bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2 + delta, 3, "X"))
xs = [v.co for v in bm.verts]
lo = Vector((min(c.x for c in xs), min(c.y for c in xs), min(c.z for c in xs)))
hi = Vector((max(c.x for c in xs), max(c.y for c in xs), max(c.z for c in xs)))
off = Vector((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))
bmesh.ops.translate(bm, verts=bm.verts, vec=off)
zb = min(v.co.z for v in band_verts)
zc = min(v.co.z for v in cup_verts)
print("lowest band z %.5f  lowest cup z %.5f" % (zb, zc))
ob = finish(bm, "Headphones", mats)
lo, hi = bbox(ob)
print("size (x, y, z): %.4f %.4f %.4f" % tuple(hi - lo))
print("triangles:", tris(ob))

tag = os.environ.get("TAG", "headphones_r1")
vset = os.environ.get("VIEWS", "a")
V = {
    "a": [(os.path.join(OUTDIR, f"{tag}_room.png"), 4, -23, 1.45), (os.path.join(OUTDIR, f"{tag}_34.png"), 28, 35, 1.4)],
    "b": [(os.path.join(OUTDIR, f"{tag}_front.png"), 3, 0, 1.45), (os.path.join(OUTDIR, f"{tag}_side.png"), 10, 75, 1.4)],
    "c": [(os.path.join(OUTDIR, f"{tag}_low34.png"), 6, 38, 1.45), (os.path.join(OUTDIR, f"{tag}_top.png"), 70, 15, 1.3)],
}[vset]
render_views(V)
if os.environ.get("EXPORT"):
    export_glb(os.path.join(OUTDIR, "headphones.glb"))
