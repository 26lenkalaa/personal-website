"""Dressing-room cubicle (locker.glb) and the run's end panels (locker-ends.glb).

Matches `Locker` / `Lockers` in src/components/clubhouse/Lockers.tsx:
N = 5, LW = 0.92, LH = 2.2, LD = 0.5, GAP = 0.02, lockerX(i) = (i - 2) * 0.94.

Blender Z-up, metres; three.js (x, y, z) = Blender (x, z, -y); Blender -Y is the front.
locker.glb origin   = the cubicle centre at floor level (the code's <group position={[lockerX(i), 0, 0]}>).
locker-ends.glb     = in the Lockers group frame (run centred on x = 0), place it once at the origin.

Env: PREVIEW=0 skips renders; VIEWS=run,cubicle (any of run, cubicle, header, front, graze, end, seat, top); TAG names the PNGs.
"""
import sys, os, math, random
sys.path.append("/private/tmp/claude-501/s/511598467265/scratchpad/blender")
from common import *
from mathutils import Vector, Matrix
import numpy as np

reset()
OUTD = os.path.join(OUT, "agent-lockers")
os.makedirs(OUTD, exist_ok=True)

N, LW, LH, LD, GAP = 5, 0.92, 2.2, 0.5, 0.02
PITCH = LW + GAP          # 0.94
HALF = PITCH / 2          # 0.47: each unit spans x = +-0.47 so the five tile with no overlap
lockerX = lambda i: (i - (N - 1) / 2) * PITCH
IN = LW / 2 - 0.02        # 0.44: inner face of a side frame (as the code's 0.04 frame at +-0.46)
FRONT = -LD / 2           # Blender y of the frame fronts (three z = +0.25)

# ---------------------------------------------------------------- materials
def mat(name, hexc, metal, rough):
    m = material(name, srgb(hexc), metal, rough)
    m.use_backface_culling = True   # every mesh is closed or faces out: export single-sided
    return m

M_NAVY = mat("Navy", "#132257", 0.0, 0.38)
M_BACK = mat("Back", "#8c6a4b", 0.0, 0.6)       # the site paints useCubicleBack on it
M_OAK = mat("Oak", "#8c6a4b", 0.0, 0.5)         # the site paints the shared oak texture on it
M_CHROME = mat("Chrome", "#c4cad4", 1.0, 0.18)
M_CUSHION = mat("Cushion", "#24357a", 0.0, 0.6)
M_PIPING = mat("Piping", "#132257", 0.0, 0.5)
M_STITCH = mat("Stitch", "#4a5ca8", 0.0, 0.7)
M_GOLD = mat("Gold", "#c9a55a", 1.0, 0.3)
M_STEEL = mat("Steel", "#a9b0ba", 1.0, 0.34)
M_LIGHT = mat("Downlight", "#000000", 0.0, 0.5)
_b = M_LIGHT.node_tree.nodes["Principled BSDF"]
_b.inputs["Base Color"].default_value = (1, 1, 1, 1)
_b.inputs["Emission Color"].default_value = (1.0, 1.0, 1.05, 1.0)
_b.inputs["Emission Strength"].default_value = 6.0

# ---------------------------------------------------------------- helpers
def bm_box(bm, lo, hi):
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    v = [bm.verts.new(p) for p in [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
                                   (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]]
    for f in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        bm.faces.new([v[i] for i in f])
    return v

def box_edges(vs):
    return list({e for v in vs for e in v.link_edges})

def bevel(bm, edges, offset, segs):
    edges = [e for e in edges if e.is_valid]
    if edges:
        bmesh.ops.bevel(bm, geom=edges, offset=offset, offset_type="OFFSET", segments=segs, profile=0.5,
                        affect="EDGES", clamp_overlap=True)

def rbox(bm, lo, hi, r, segs, keep=lambda e: True):
    vs = bm_box(bm, lo, hi)
    bevel(bm, [e for e in box_edges(vs) if keep(e)], r, segs)

def on(e, axis, val, eps=1e-6):
    return all(abs(v.co[axis] - val) < eps for v in e.verts)

def finish(ob, sharp=None, weighted=True, smooth=True):
    """Smooth shading, optional sharp edges, then face-area weighted normals (flat faces stay flat)."""
    me = ob.data
    for p in me.polygons:
        p.use_smooth = smooth
    if sharp is not None:
        me.set_sharp_from_angle(angle=math.radians(sharp))
    if weighted and smooth:
        m = ob.modifiers.new("WN", "WEIGHTED_NORMAL")
        m.mode = "FACE_AREA"
        m.weight = 50
        m.keep_sharp = True
        apply_modifiers(ob)
    return ob

def to_obj(bm, name, m, **kw):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bmesh(bm, name, m, smooth=False)
    return finish(ob, **kw)

def revolve(bm, prof, segs, xf, closed=False):
    """Spin an (r, s) profile about the local s axis; xf maps local (x, y, s) to world."""
    rings = []
    for r, s in prof:
        if r < 1e-9:
            v = bm.verts.new(xf(Vector((0, 0, s))))
            rings.append([v] * segs)
        else:
            rings.append([bm.verts.new(xf(Vector((r * math.cos(math.tau * i / segs), r * math.sin(math.tau * i / segs), s))))
                          for i in range(segs)])
    K = len(prof)
    for k in range(K if closed else K - 1):
        A, B = rings[k], rings[(k + 1) % K]
        for i in range(segs):
            j = (i + 1) % segs
            q = []
            for v in (A[i], A[j], B[j], B[i]):
                if v not in q:
                    q.append(v)
            if len(q) >= 3:
                bm.faces.new(q)

def sweep(bm, path, prof, closed_path=True):
    """path: [(p, n1, n2)], closed profile [(a, b)] placed at p + a*n1 + b*n2."""
    rings = [[bm.verts.new(p + a * n1 + b * n2) for a, b in prof] for p, n1, n2 in path]
    P, Q = len(rings), len(prof)
    for i in range(P if closed_path else P - 1):
        for k in range(Q):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % Q], rings[(i + 1) % P][(k + 1) % Q], rings[(i + 1) % P][k]))
    if not closed_path:
        bm.faces.new(rings[0])
        bm.faces.new(list(reversed(rings[-1])))

def rrect(hx, hy, r, seg):
    """Rounded rectangle centred on 0, CCW: [(point, outward normal)] in 2D."""
    out = []
    for k, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        cx, cy = sx * (hx - r), sy * (hy - r)
        for i in range(seg + 1):
            a = math.pi / 2 * (k + i / seg)
            out.append(((cx + r * math.cos(a), cy + r * math.sin(a)), (math.cos(a), math.sin(a))))
    return out

def join(objs, name):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = objs[0]
    ob.name = name
    ob.data.name = name
    return ob

def cut(bm, sel, co, no):
    """Bisect only the faces sel() picks (so hidden faces stay coarse)."""
    bm.normal_update()
    faces = [f for f in bm.faces if sel(f)]
    geom = faces + list({e for f in faces for e in f.edges}) + list({v for f in faces for v in f.verts})
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no)

def box_uv(ob, lo, hi):
    """The UVs three's BoxGeometry gives a box (as glTF stores them): the shared oak map works as-is."""
    (X0_, Y0_, Z0_), (X1_, Y1_, Z1_) = lo, hi
    me = ob.data
    uv = me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        nrm = p.normal
        ax = max(range(3), key=lambda i: abs(nrm[i]))
        for li in p.loop_indices:
            x, y, z = me.vertices[me.loops[li].vertex_index].co
            fx, fy, fz = (x - X0_) / (X1_ - X0_), (y - Y0_) / (Y1_ - Y0_), (z - Z0_) / (Z1_ - Z0_)
            if ax == 2:      # py / ny
                u, v = fx, (fy if nrm.z > 0 else 1 - fy)
            elif ax == 1:    # pz (front, Blender -Y) / nz
                u, v = (fx if nrm.y < 0 else 1 - fx), fz
            else:            # px / nx
                u, v = (fy if nrm.x > 0 else 1 - fy), fz
            uv.data[li].uv = (u, 1.0 - v)  # glTF v = 1 - Blender v

# ================================================================= the cubicle
parts = []

# ---------------------------------------------------------------- side frames
# The code's frames are 0.04 wide at x = +-0.46, so neighbours overlap by 0.02. Here each side runs
# from the inner face (0.44) to the unit edge (0.47): the five units tile, and two neighbouring sides
# read as one 0.06 pilaster (as before) with a hairline joint down the middle.
bm = bmesh.new()
for s in (-1, 1):
    xi, xo = s * IN, s * HALF
    bm_box(bm, (min(xi, xo), -LD / 2, 0.0), (max(xi, xo), LD / 2, LH - 0.1))
    bevel(bm, [e for e in bm.edges if on(e, 0, xi) and on(e, 1, FRONT)], 0.012, 4)   # into the cubicle
    bevel(bm, [e for e in bm.edges if on(e, 0, xo) and on(e, 1, FRONT)], 0.002, 1)   # the joint
parts.append(to_obj(bm, "Frame", M_NAVY))

# ---------------------------------------------------------------- header box with nameplate recess
HZ0, HZ1, HYF, HYB = LH - 0.2, LH, -(LD / 2 + 0.02), LD / 2      # code: [LW+0.04, 0.2, LD+0.02] at z +0.01
RX, RZ0, RZ1, RD = 0.38, 2.02, 2.18, 0.010                        # recess panel 0.76 x 0.16, 10 mm deep
bm = bmesh.new()
bm_box(bm, (-HALF, HYF, HZ0), (HALF, HYB, HZ1))
for co, no in (((RX, 0, 0), (1, 0, 0)), ((-RX, 0, 0), (1, 0, 0)), ((0, 0, RZ0), (0, 0, 1)), ((0, 0, RZ1), (0, 0, 1))):
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no)
bm.normal_update()
front = [f for f in bm.faces if f.normal.y < -0.9 and abs(f.calc_center_median().x) < RX
         and RZ0 < f.calc_center_median().z < RZ1]
ret = bmesh.ops.extrude_face_region(bm, geom=front)
bmesh.ops.translate(bm, vec=(0, RD, 0), verts=[g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)])
bmesh.ops.delete(bm, geom=[f for f in front if f.is_valid], context="FACES_ONLY")   # extrude keeps the original here
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.normal_update()
inrec = lambda v: abs(v.co.x) <= RX + 1e-6 and RZ0 - 1e-6 <= v.co.z <= RZ1 + 1e-6 and v.co.y <= HYF + RD + 1e-6
bevel(bm, [e for e in bm.edges if all(inrec(v) for v in e.verts) and e.calc_face_angle(0) > 0.5], 0.0015, 2)
bm.normal_update()
big = lambda e: e.calc_face_angle(0) > 1.2 and abs(e.verts[0].co.x - e.verts[1].co.x) > 1e-6 and all(abs(v.co.z - HZ0) < 1e-6 or abs(v.co.z - HZ1) < 1e-6 for v in e.verts) \
    and all(abs(v.co.y - HYF) < 1e-6 or abs(v.co.y - HYB) < 1e-6 for v in e.verts)
bevel(bm, [e for e in bm.edges if big(e)], 0.012, 4)
bm.normal_update()
bevel(bm, [e for e in bm.edges if e.calc_face_angle(0) > 1.2], 0.002, 1)       # side faces: hairline joints
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
header = obj_from_bmesh(bm, "Header", M_NAVY, smooth=False)

# hole for the recessed downlight (code: circle r 0.04 at three (0, LH - 0.205, 0.05))
DL_Y = -0.05
cut_bm = bmesh.new()
bmesh.ops.create_cone(cut_bm, cap_ends=True, cap_tris=False, segments=32, radius1=0.0375, radius2=0.0375, depth=0.04,
                      matrix=Matrix.Translation((0, DL_Y, HZ0 + 0.0)))
cutter = obj_from_bmesh(cut_bm, "cutter", None, smooth=False)
mod = header.modifiers.new("hole", "BOOLEAN")
mod.operation = "DIFFERENCE"
mod.object = cutter
mod.solver = "EXACT"
apply_modifiers(header)
bpy.data.objects.remove(cutter)
finish(header)
parts.append(header)

# ---------------------------------------------------------------- recessed downlight: chrome trim + lens
DLZ = HZ0
xf_dl = lambda v: Vector((v.x, v.y + DL_Y, v.z))
TRIM = [(0.0300, DLZ + 0.0125), (0.0334, DLZ + 0.0042), (0.0361, DLZ - 0.0008), (0.0368, DLZ - 0.0016),
        (0.0450, DLZ - 0.0016), (0.0462, DLZ - 0.0012), (0.0469, DLZ - 0.0005), (0.0470, DLZ),
        (0.0378, DLZ), (0.0344, DLZ + 0.0082), (0.0312, DLZ + 0.0136), (0.0300, DLZ + 0.0136)]
bm = bmesh.new()
revolve(bm, TRIM, 32, xf_dl, closed=True)
parts.append(to_obj(bm, "DownlightTrim", M_CHROME, sharp=40, weighted=False))
bm = bmesh.new()
ring = [bm.verts.new(xf_dl(Vector((0.0301 * math.cos(-math.tau * i / 40), 0.0301 * math.sin(-math.tau * i / 40), DLZ + 0.0125))))
        for i in range(40)]
f = bm.faces.new(ring)
bm.normal_update()
if f.normal.z > 0:
    f.normal_flip()
lens = obj_from_bmesh(bm, "Downlight", M_LIGHT, smooth=False)
parts.append(lens)

# ---------------------------------------------------------------- nameplate holder (origin = plate centre)
# The site's plate: plane 0.44 x 0.11 at three (0, LH - 0.1, LD/2 + 0.022); mine is 0.52 x 0.13 = x1.1818.
NP = Vector((0, -(LD / 2 + 0.022), LH - 0.1))
PROF = [(-0.004, 0.0034), (-0.004, 0.0016), (0.003, 0.0016), (0.003, -0.012), (0.008, -0.012),
        (0.008, 0.0022), (0.0076, 0.0030), (0.0067, 0.0034)]                 # (outward, forward) from the plate edge
bm = bmesh.new()
path = [(Vector((p[0], 0, p[1])), Vector((n[0], 0, n[1])), Vector((0, -1, 0))) for p, n in rrect(0.22, 0.055, 0.006, 4)]
sweep(bm, path, PROF)
npf = to_obj(bm, "NameplateFrame", M_GOLD, sharp=35, weighted=False)
npf.location = NP
parts.append(npf)

# ---------------------------------------------------------------- vertical-oak-slat back panel ("Back", UV 0..1)
X0, YF, YB = -LW / 2, LD / 2 - 0.02, LD / 2           # code: box [LW, LH, 0.02] at three z = -LD/2 + 0.01
plan = [(X0, YF)]
for i in range(1, 6):                                 # the texture's 6 slats: grooves at i * w / 6
    xg = X0 + i * LW / 6
    plan += [(xg - 0.0022, YF), (xg - 0.0008, YF + 0.0026), (xg + 0.0008, YF + 0.0026), (xg + 0.0022, YF)]
plan += [(-X0, YF), (-X0, YB), (X0, YB)]
bm = bmesh.new()
lo = [bm.verts.new((x, y, 0.0)) for x, y in plan]
hi = [bm.verts.new((x, y, LH)) for x, y in plan]
n = len(plan)
for i in range(n):
    j = (i + 1) % n
    bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
bm.faces.new(lo)
bm.faces.new(list(reversed(hi)))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
back = obj_from_bmesh(bm, "Back", M_BACK, smooth=False)
me = back.data
uv = me.uv_layers.new(name="UVMap")
for p in me.polygons:
    for li in p.loop_indices:
        x, y, z = me.vertices[me.loops[li].vertex_index].co
        uv.data[li].uv = ((x - X0) / LW, z / LH)      # canvas top-left = panel top-left (glTF v = 1 - this)
parts.append(back)

# ---------------------------------------------------------------- oak top shelf (top at three y = 1.8725)
SX, SY, SZ0, SZ1 = (LW - 0.03) / 2, (LD - 0.04) / 2, 1.8475, 1.8725
bm = bmesh.new()
rbox(bm, (-SX, -SY, SZ0), (SX, SY, SZ1), 0.0022, 2)
shelf = to_obj(bm, "Shelf", M_OAK)
box_uv(shelf, (-SX, -SY, SZ0), (SX, SY, SZ1))
parts.append(shelf)

# ---------------------------------------------------------------- chrome hanging rail + wall sockets
RAIL_Y, RAIL_Z, RAIL_R = 0.06, 1.8, 0.008             # code: cylinder r 0.008 at three (0, 1.8, -0.06)
BORE = 0.007
SOCKET = [(0, 0), (0.0185, 0), (0.0185, 0.0018), (0.0178, 0.0028), (0.0160, 0.0034), (0.0122, 0.0040),
          (0.0118, 0.0060), (0.0118, 0.0150), (0.0112, 0.0158), (0.0100, 0.0161), (0.0088, 0.0161),
          (0.0088, BORE), (0, BORE)]
bm = bmesh.new()
revolve(bm, SOCKET, 20, lambda v: Vector((-IN + v.z, RAIL_Y + v.x, RAIL_Z + v.y)))
revolve(bm, SOCKET, 20, lambda v: Vector((IN - v.z, RAIL_Y + v.x, RAIL_Z + v.y)))
parts.append(to_obj(bm, "RailBrackets", M_CHROME, sharp=40, weighted=False))
bm = bmesh.new()
L = 2 * (IN - BORE)
revolve(bm, [(0, 0), (RAIL_R, 0), (RAIL_R, L), (0, L)], 20, lambda v: Vector((-IN + BORE + v.z, RAIL_Y + v.x, RAIL_Z + v.y)))
parts.append(to_obj(bm, "Rail", M_CHROME, sharp=50, weighted=False))

# ---------------------------------------------------------------- oak seat board under the cushion
# Housed in the side frames like the shelf, open underneath (the back texture's shading under the seat
# shows, as now); same oak-under-leather build as the bench in front.
SEAT_Z = 0.47
BDX, BDY0, BDY1, BDZ0 = IN + 0.005, -0.214, YF, SEAT_Z - 0.03
bm = bmesh.new()
rbox(bm, (-BDX, BDY0, BDZ0), (BDX, BDY1, SEAT_Z), 0.0025, 2)
board = to_obj(bm, "SeatBoard", M_OAK)
box_uv(board, (-BDX, BDY0, BDZ0), (BDX, BDY1, SEAT_Z))
parts.append(board)

# ---------------------------------------------------------------- padded seat cushion (navy-soft)
# code: RoundedBox [LW-0.06, 0.06, LD-0.06] r 0.025 at y 0.5 -> x +-0.43, y +-0.22, z 0.47..0.53
CX, CY, CZ0, CZ1, CR = (LW - 0.06) / 2, (LD - 0.06) / 2, 0.47, 0.5255, 0.018
CZC, CH = (CZ0 + CZ1) / 2, (CZ1 - CZ0) / 2
GROOVES = (-2 * CX / 6, 2 * CX / 6)                  # three channels, the middle one under the honours
CHAN = (-CX, GROOVES[0], GROOVES[1], CX)
sstep = lambda t: t * t * (3 - 2 * t)
clamp = lambda t: min(max(t, 0.0), 1.0)

def puff(x, y):
    for a, b in zip(CHAN, CHAN[1:]):
        if a <= x <= b:
            return 0.0045 * math.sin(math.pi * (x - a) / (b - a)) ** 0.5 * sstep(clamp((CY - abs(y)) / 0.05))
    return 0.0

def groove(x, y):
    return -0.005 * sum(math.exp(-((x - g) / 0.005) ** 2) for g in GROOVES) * sstep(clamp((CY - abs(y) - 0.004) / 0.02))

def ctop(x, y):
    return CZ1 + puff(x, y) + groove(x, y)

bm = bmesh.new()
bm_box(bm, (-CX, -CY, CZ0), (CX, CY, CZ1))
xc = {0.0}
for g in GROOVES:
    for d in (0, .0015, .003, .005, .0075, .011, .016, .024, .035, .05, .07, .095, .12):
        xc |= {g + d, g - d}
for d in (.2, .25, .3, .35, .38, .40, .412):
    xc |= {d, -d}
top_face = lambda f: f.normal.z > 0.9
for c in sorted(xc):
    cut(bm, top_face, (c, 0, 0), (1, 0, 0))
for c in (0, .08, .14, .17, .185, .198):
    for s in ({1, -1} if c else {1}):
        cut(bm, top_face, (0, s * c, 0), (0, 1, 0))
bm.normal_update()
bevel(bm, [e for e in bm.edges if e.calc_face_angle(0) > 1.2], CR, 4)
for v in bm.verts:
    t = clamp((v.co.z - CZC) / CH)
    v.co.z += t * t * (puff(v.co.x, v.co.y) + groove(v.co.x, v.co.y))
cushion = to_obj(bm, "Cushion", M_CUSHION, weighted=False)
parts.append(cushion)

# piping round the top edge, half sunk into the rounded edge
PR = 0.0034
d = CR + 0.4 * PR
c45 = math.cos(math.pi / 4)
bm = bmesh.new()
path = []
for (p, nn) in rrect(CX - CR + d * c45, CY - CR + d * c45, d * c45, 8):
    path.append((Vector((p[0], p[1], CZ1 - CR + d * c45)), Vector((nn[0], nn[1], 0)), Vector((0, 0, 1))))
sweep(bm, path, [(PR * math.cos(math.tau * k / 8), PR * math.sin(math.tau * k / 8)) for k in range(8)])
parts.append(to_obj(bm, "Piping", M_PIPING, weighted=False))

# stitching either side of each channel groove
bm = bmesh.new()
SL, SW, PITCH_S = 0.006, 0.0013, 0.010
for g in GROOVES:
    for x in (g - 0.0075, g + 0.0075):
        m = int((2 * (CY - 0.03)) / PITCH_S) + 1
        for i in range(m):
            y = (i - (m - 1) / 2) * PITCH_S
            pts = [(x - SW / 2, y - SL / 2), (x + SW / 2, y - SL / 2), (x + SW / 2, y + SL / 2), (x - SW / 2, y + SL / 2)]
            bm.faces.new([bm.verts.new((px, py, ctop(px, py) + 0.0005)) for px, py in pts])

# ---------------------------------------------------------------- padded backrest (optional: its own mesh)
# Quilted like the seat, its grooves in line with the seat's. Sits on the back panel, 3 cm proud
# (three z -0.23..-0.20), y 0.58..0.88: below the hanging shirt, behind the honours on the seat.
BX, BZ0, BZ1, BYB, BYF, BR = 0.40, 0.58, 0.88, YF, YF - 0.03, 0.012
BYC, BHD = (BYB + BYF) / 2, (BYB - BYF) / 2
BCH = (-BX, GROOVES[0], GROOVES[1], BX)

def bpuff(x, z):
    for a, b in zip(BCH, BCH[1:]):
        if a <= x <= b:
            return 0.005 * math.sin(math.pi * (x - a) / (b - a)) ** 0.5 * sstep(clamp((min(z - BZ0, BZ1 - z)) / 0.05))
    return 0.0

def bgroove(x, z):
    return -0.005 * sum(math.exp(-((x - g) / 0.005) ** 2) for g in GROOVES) * sstep(clamp((min(z - BZ0, BZ1 - z) - 0.004) / 0.02))

def bfront(x, z):
    return BYF - bpuff(x, z) - bgroove(x, z)

for g in GROOVES:
    for x in (g - 0.0075, g + 0.0075):
        m = int((BZ1 - BZ0 - 0.06) / PITCH_S) + 1
        for i in range(m):
            z = (BZ0 + BZ1) / 2 + (i - (m - 1) / 2) * PITCH_S
            pts = [(x - SW / 2, z - SL / 2), (x - SW / 2, z + SL / 2), (x + SW / 2, z + SL / 2), (x + SW / 2, z - SL / 2)]
            bm.faces.new([bm.verts.new((px, bfront(px, pz) - 0.0005, pz)) for px, pz in pts])
stitching = obj_from_bmesh(bm, "Stitching", M_STITCH, smooth=False)
parts.append(stitching)

bm = bmesh.new()
bm_box(bm, (-BX, BYF, BZ0), (BX, BYB, BZ1))
front_face = lambda f: f.normal.y < -0.9
bx = {0.0}
for g in GROOVES:
    for d in (0, .002, .004, .0075, .012, .02, .032, .05, .075, .105):
        bx |= {g + d, g - d}
for d in (.22, .27, .32, .36, .385):
    bx |= {d, -d}
for c in sorted(bx):
    cut(bm, front_face, (c, 0, 0), (1, 0, 0))
for dz in (.012, .025, .045, .075, .15):
    for z in (BZ0 + dz, BZ1 - dz):
        cut(bm, front_face, (0, 0, z), (0, 0, 1))
bm.normal_update()
bevel(bm, [e for e in bm.edges if e.calc_face_angle(0) > 1.2], BR, 4)
for v in bm.verts:
    t = clamp((BYC - v.co.y) / BHD)
    v.co.y -= t * t * (bpuff(v.co.x, v.co.z) + bgroove(v.co.x, v.co.z))
parts.append(to_obj(bm, "Backrest", M_CUSHION, weighted=False))

LOCKER = parts[:]

# ---------------------------------------------------------------- checks + export locker.glb
def report(objs):
    bpy.context.view_layer.update()
    total = 0
    for o in objs:
        cs = [o.matrix_world @ v.co for v in o.data.vertices]
        lo = [min(c[i] for c in cs) for i in range(3)]
        hi = [max(c[i] for c in cs) for i in range(3)]
        o.data.calc_loop_triangles()
        nt = len(o.data.loop_triangles)
        total += nt
        print(f"{o.name:15s} {o.data.materials[0].name:9s} tris={nt:5d}  three x {lo[0]:+.4f}..{hi[0]:+.4f}"
              f"  y {lo[2]:.4f}..{hi[2]:.4f}  z {-hi[1]:+.4f}..{-lo[1]:+.4f}  uv={len(o.data.uv_layers)}")
    print("TOTAL tris", total)

def export(path, objs, texcoords):
    for o in bpy.context.scene.objects:
        o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=texcoords, export_normals=True, export_cameras=False, export_lights=False,
                              export_meshopt_compression_enable=True)
    print("exported", path, os.path.getsize(path), "bytes")

print("=" * 70)
report(LOCKER)
export(os.path.join(OUTD, "locker.glb"), LOCKER, True)

# ================================================================= run ends: end panels + kick plates
RUN = N * PITCH / 2                     # 2.35: outer face of the end units' sides
EP_T, EP_YF, EP_YB, EP_H = 0.04, -(LD / 2 + 0.03), 0.305, LH + 0.02   # proud 1 cm of the header, back to the wall
ENDS = []
bm = bmesh.new()
for s in (-1, 1):
    xi, xo = s * RUN, s * (RUN + EP_T)
    vs = bm_box(bm, (min(xi, xo), EP_YF, 0.0), (max(xi, xo), EP_YB, EP_H))
    bevel(bm, [e for e in box_edges(vs) if not on(e, 2, 0.0) and not on(e, 1, EP_YB)], 0.012, 4)
ENDS.append(to_obj(bm, "EndPanels", M_NAVY))

bm = bmesh.new()                       # closes the 6 cm gap above the run, header back to wall
bm_box(bm, (-RUN, LD / 2, LH - 0.015), (RUN, EP_YB, LH))
ENDS.append(to_obj(bm, "TopFiller", M_NAVY, weighted=False, smooth=False))

# brushed-steel kick plates wrapping the foot of each end panel (front, both front corners, outer face)
KH, KT, R = 0.10, 0.0015, 0.012
KPROF = [(0, 0), (KT, 0), (KT, KH - 0.0012), (KT * 0.6, KH - 0.0002), (0, KH)]
bm = bmesh.new()
for s in (-1, 1):
    pts = [((RUN, -LD / 2), (-1, 0))]
    for i in range(7):                                           # inner front corner
        a = math.pi + (i / 6) * math.pi / 2
        pts.append(((RUN + R + R * math.cos(a), EP_YF + R + R * math.sin(a)), (math.cos(a), math.sin(a))))
    for i in range(7):                                           # outer front corner
        a = 1.5 * math.pi + (i / 6) * math.pi / 2
        pts.append(((RUN + EP_T - R + R * math.cos(a), EP_YF + R + R * math.sin(a)), (math.cos(a), math.sin(a))))
    pts.append(((RUN + EP_T, EP_YB - 0.002), (1, 0)))
    path = [(Vector((s * x, y, 0)), Vector((s * nx, ny, 0)), Vector((0, 0, 1))) for (x, y), (nx, ny) in pts]
    sweep(bm, path, KPROF, closed_path=False)
ENDS.append(to_obj(bm, "KickPlates", M_STEEL, sharp=45))

report(ENDS)
export(os.path.join(OUTD, "locker-ends.glb"), ENDS, False)
print("=" * 70)

# ================================================================= preview scene (never exported)
if os.environ.get("PREVIEW", "1") != "1":
    sys.exit(0)

def cubicle_back_image():
    """useCubicleBack, redrawn in numpy (320 x 760 canvas)."""
    w, h = 320, 760
    r = random.Random(23).random
    hx = lambda s: np.array([int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    img = np.ones((h, w, 3)) * hx("#8c6a4b")
    def col(x0, ww, c, a):
        x1 = x0 + ww
        for px in range(int(math.floor(x0)), int(math.ceil(x1))):
            if 0 <= px < w:
                cov = min(x1, px + 1) - max(x0, px)
                img[:, px] = img[:, px] * (1 - a * cov) + c * a * cov
    for _ in range(260):
        x = r() * w
        if r() < 0.6:
            c, a = np.array([40, 22, 10]) / 255, 0.03 + r() * 0.05
        else:
            c, a = np.array([255, 232, 205]) / 255, 0.02 + r() * 0.03
        col(x, 0.6 + r() * 1.4, c, a)
    for i in range(1, 6):
        x = i * w / 6
        col(x - 1.5, 3, np.array([25, 14, 6]) / 255, 0.55)
        col(x + 1.5, 1.2, np.array([255, 235, 210]) / 255, 0.12)
    X, Y = np.meshgrid(np.arange(w) + 0.5, np.arange(h) + 0.5)
    def shade(x0, y0, x1, y1, a):
        dx, dy = x1 - x0, y1 - y0
        t = np.clip(((X - x0) * dx + (Y - y0) * dy) / (dx * dx + dy * dy), 0, 1)
        al = (a * (1 - t))[..., None]
        img[:] = img * (1 - al) + np.array([6, 8, 20]) / 255 * al
    shade(0, 0, 0, h * 0.2, 0.6)
    shade(0, 0, w * 0.16, 0, 0.42)
    shade(w, 0, w * 0.84, 0, 0.42)
    shade(0, h, 0, h * 0.72, 0.35)
    im = bpy.data.images.new("cubicle_back", w, h, alpha=True)
    rgba = np.concatenate([img[::-1], np.ones((h, w, 1))], axis=2)   # canvas row 0 is the top
    im.pixels = rgba.astype(np.float32).ravel()
    return im

def textured(m, image=None, oak=False):
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    if image:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = image
        nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    if oak:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        wv = nt.nodes.new("ShaderNodeTexWave")
        wv.inputs["Scale"].default_value = 18
        wv.inputs["Distortion"].default_value = 6
        wv.inputs["Detail"].default_value = 3
        nt.links.new(tc.outputs["Object"], wv.inputs["Vector"])
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (*srgb("#6f5038"), 1)
        ramp.color_ramp.elements[1].color = (*srgb("#9a7653"), 1)
        nt.links.new(wv.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])

textured(M_BACK, cubicle_back_image())
textured(M_OAK, oak=True)
M_BACK.use_backface_culling = M_OAK.use_backface_culling = False

scene = bpy.context.scene
col_ = scene.collection
MINE = 2
for i in range(N):
    if i != MINE:
        for o in LOCKER:
            d = o.copy()
            col_.objects.link(d)
            d.location.x += lockerX(i)
npf.scale = (1.1818, 1.1818, 1.1818)       # mine: 0.52 x 0.13

def plane(name, w, h, loc, m, rot=(math.pi / 2, 0, 0)):
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((sx * w / 2, sy * h / 2, 0)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    ob = obj_from_bmesh(bm, name, m, smooth=False)
    ob.rotation_euler = rot
    ob.location = loc
    return ob

M_PLATE = mat("prev_plate", "#dfe4ec", 0.0, 0.5)
M_PLATE.use_backface_culling = False
M_SHIRT = mat("prev_shirt", "#f2f4f8", 0.0, 0.8)
M_SHIRT.use_backface_culling = False
M_FLOOR = mat("prev_floor", "#2b2e36", 0.0, 0.55)
M_WALL = mat("prev_wall", "#3a4152", 0.0, 0.85)
SHIRT = [(0.08, 0.37), (0.2, 0.35), (0.33, 0.2), (0.29, 0.1), (0.2, 0.17), (0.21, -0.386)]
for i in range(N):
    x = lockerX(i)
    k = 1.1818 if i == MINE else 1.0
    plane(f"plate{i}", 0.44 * k, 0.11 * k, (x, NP.y + 0.0001, NP.z), M_PLATE)
    bm = bmesh.new()
    pts = [(px, py) for px, py in SHIRT] + [(-px, py) for px, py in reversed(SHIRT)]
    bm.faces.new([bm.verts.new((x + px, 0.11, 1.38 + py)) for px, py in pts])
    obj_from_bmesh(bm, f"shirt{i}", M_SHIRT, smooth=False)
plane("floor", 8, 6, (0, -2.0, 0), M_FLOOR, rot=(0, 0, 0))
plane("wall", 8, 3.4, (0, 0.31, 1.7), M_WALL)

world = bpy.data.worlds.new("World")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.03, 0.034, 0.045, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6
scene.world = world

def light(kind, name, loc, target, energy, size=1.0, spot=None):
    L = bpy.data.lights.new(name, kind)
    L.energy = energy
    if kind == "AREA":
        L.size = size
    if kind == "SPOT":
        L.spot_size = spot
        L.spot_blend = 0.7
        L.shadow_soft_size = 0.02
    ob = bpy.data.objects.new(name, L)
    col_.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()

light("AREA", "Ceiling", (0.6, -3.2, 3.4), (0, 0, 1.0), 220, 3.5)
light("AREA", "Fill", (-3.0, -2.5, 1.4), (0, 0, 1.0), 40, 3.0)
light("AREA", "Fill2", (4.2, -2.6, 1.2), (2.3, 0, 0.6), 50, 2.0)
for i in range(N):
    light("SPOT", f"down{i}", (lockerX(i), DL_Y, DLZ - 0.004), (lockerX(i), DL_Y - 0.02, 0), 30 if i != MINE else 42, spot=math.radians(80))

def render(name, cam, target, lens=35, res=(800, 450)):
    s = scene
    s.render.engine = "CYCLES"
    s.cycles.samples = 24
    s.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for dv in prefs.devices:
            dv.use = True
        s.cycles.device = "GPU"
    except Exception:
        pass
    s.render.resolution_x, s.render.resolution_y = res
    c = bpy.data.cameras.new("Cam")
    c.lens = lens
    co = bpy.data.objects.new("Cam", c)
    col_.objects.link(co)
    co.location = cam
    co.rotation_euler = (Vector(target) - Vector(cam)).to_track_quat("-Z", "Y").to_euler()
    s.camera = co
    s.render.filepath = os.path.join(OUTD, name)
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(co)

VIEWS = {
    "run": dict(cam=(1.9, -5.6, 1.75), target=(0, 0, 1.08), lens=32),
    "cubicle": dict(cam=(1.35, -2.05, 1.35), target=(0.94, 0, 1.15), lens=30, res=(560, 800)),
    "header": dict(cam=(0.42, -0.95, 1.62), target=(0.02, -0.08, 2.0), lens=45),
    "end": dict(cam=(3.2, -1.55, 0.62), target=(2.36, -0.2, 0.32), lens=38),
    "front": dict(cam=(0.12, -1.35, 1.78), target=(0, -0.2, 2.03), lens=40),
    "seat": dict(cam=(0.75, -1.25, 0.95), target=(0.94, 0.0, 0.42), lens=40),
    "graze": dict(cam=(-0.55, -0.62, 2.12), target=(0.1, -0.27, 2.1), lens=40),
    "top": dict(cam=(2.9, -1.7, 2.75), target=(2.1, 0.0, 2.05), lens=40),
}
tag = os.environ.get("TAG", "r1")
for v in os.environ.get("VIEWS", "run,cubicle").split(","):
    render(f"locker_{tag}_{v}.png", **VIEWS[v])
