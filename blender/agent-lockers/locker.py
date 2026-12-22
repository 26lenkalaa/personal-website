"""Dressing-room cubicle (locker.glb) and the run's end panels (locker-ends.glb).

Matches `Locker` / `Lockers` in src/components/clubhouse/Lockers.tsx:
N = 5, LW = 0.92, LH = 2.2, LD = 0.5, GAP = 0.02, lockerX(i) = (i - 2) * 0.94.

Blender Z-up, metres; three.js (x, y, z) = Blender (x, z, -y); Blender -Y is the front.
locker.glb origin   = the cubicle centre at floor level (the code's <group position={[lockerX(i), 0, 0]}>).
locker-ends.glb     = in the Lockers group frame (run centred on x = 0), place it once at the origin.

Every mesh has two UV layers: "UVMap" (TEXCOORD_0: the Back canvas, the oak's box mapping; a copy of
the light map UVs elsewhere) and "UVLight" (TEXCOORD_1: all of a model's meshes packed into one 0-1
square without overlaps, for baked light maps).

Env: OUTD (output folder, default out/agent-lockers); PREVIEW=0 skips renders; VIEWS=run,cubicle (any of
run, cubicle, three, header, front, graze, end, seat, top); TAG names the PNGs; SAMPLES (default 24).
"""
import sys, os, math, random
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # blender/ (common.py)
from common import *
from mathutils import Vector, Matrix
import numpy as np

reset()
OUTD = os.environ.get("OUTD") or os.path.join(OUT, "agent-lockers")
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

def spline(ctrl, per=3):
    """Catmull-Rom through the control points, `per` samples per span."""
    P = [Vector(c) for c in ctrl]
    out = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for k in range(per):
            t = k / per
            out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    out.append(P[-1])
    return out

def tube(bm, pts, r, segs=8):
    """A capped round rod along a 3D polyline (parallel-transported frames)."""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    T = [(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized() for i in range(n)]
    up = Vector((0, 0, 1)) if abs(T[0].z) < 0.9 else Vector((1, 0, 0))
    Nm = (up - up.dot(T[0]) * T[0]).normalized()
    path = []
    for i in range(n):
        Nm = (Nm - Nm.dot(T[i]) * T[i]).normalized()
        path.append((pts[i], Nm.copy(), T[i].cross(Nm)))
    sweep(bm, path, [(r * math.cos(math.tau * k / segs), r * math.sin(math.tau * k / segs)) for k in range(segs)], closed_path=False)

def ball(bm, c, r, u=8, v=6):
    bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r, matrix=Matrix.Translation(c))

def screw(bm, c, nrm, r=0.0022, h=0.0007, segs=8):
    """A low domed screw head standing on a surface (centre c, outward normal nrm)."""
    nrm = Vector(nrm).normalized()
    a = nrm.orthogonal().normalized()
    b = nrm.cross(a)
    revolve(bm, [(0, h), (r * 0.7, h * 0.75), (r, 0.0), (0, -0.0006)], segs, lambda v: c + a * v.x + b * v.y + nrm * v.z)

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

sstep = lambda t: t * t * (3 - 2 * t)
clamp = lambda t: min(max(t, 0.0), 1.0)
c45 = math.cos(math.pi / 4)

# ================================================================= the cubicle
parts = []

# ---------------------------------------------------------------- side frames
# The code's frames are 0.04 wide at x = +-0.46, so neighbours overlap by 0.02. Here each side runs
# from the inner face (0.44) to the unit edge (0.47): the five units tile, and two neighbouring sides
# read as one 0.06 pilaster (as before) with a rounded V joint down the middle.
bm = bmesh.new()
for s in (-1, 1):
    xi, xo = s * IN, s * HALF
    bm_box(bm, (min(xi, xo), -LD / 2, 0.0), (max(xi, xo), LD / 2, LH - 0.1))
    bevel(bm, [e for e in bm.edges if on(e, 0, xi) and on(e, 1, FRONT)], 0.012, 6)   # into the cubicle
    bevel(bm, [e for e in bm.edges if on(e, 0, xo) and on(e, 1, FRONT)], 0.0025, 2)  # the joint
parts.append(to_obj(bm, "Frame", M_NAVY))

# polished kick plates wrapping the foot of each pilaster (as the run's end panels have), two screws each
KH, KT, KR = 0.10, 0.0015, 0.012
KPROF = [(0, 0), (KT, 0), (KT, KH - 0.0012), (KT * 0.6, KH - 0.0002), (0, KH)]
bm = bmesh.new()
for s in (-1, 1):
    pts = [((HALF - 0.0035, FRONT), (0, -1))]
    for i in range(7):                                      # round the frame's 12 mm front edge
        a = 1.5 * math.pi - (i / 6) * math.pi / 2
        pts.append(((IN + KR + KR * math.cos(a), FRONT + KR + KR * math.sin(a)), (math.cos(a), math.sin(a))))
    pts.append(((IN, FRONT + 0.045), (-1, 0)))
    sweep(bm, [(Vector((s * x, y, 0)), Vector((s * nx, ny, 0)), Vector((0, 0, 1))) for (x, y), (nx, ny) in pts],
          KPROF, closed_path=False)
    for z in (0.024, 0.076):
        screw(bm, Vector((s * (HALF - 0.0105), FRONT - KT, z)), (0, -1, 0))
parts.append(to_obj(bm, "FrameKickPlates", M_CHROME, sharp=40, weighted=False))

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
bevel(bm, [e for e in bm.edges if big(e)], 0.012, 6)
bm.normal_update()
bevel(bm, [e for e in bm.edges if e.calc_face_angle(0) > 1.2], 0.002, 2)       # side faces: hairline joints
# Rounded V reveals in line with the frames' inner faces, over the front, top and soffit: the header
# reads as a centre panel over the opening and two caps over the pilasters (the plate covers the middle).
GW, GDP = 0.002, 0.0025
for s in (-1, 1):
    for dx in (-GW, -GW / 2, 0.0, GW / 2, GW):
        cut(bm, lambda f: f.normal.y < 0.3 and f.calc_center_median().y < HYB - 0.03, (s * IN + dx, 0, 0), (1, 0, 0))
bm.normal_update()
groove_n = {v: v.normal.copy() for v in bm.verts if abs(abs(v.co.x) - IN) < GW + 1e-6 and v.co.y < HYB - 0.011}
for v, n in groove_n.items():
    k = (abs(abs(v.co.x) - IN)) / GW                 # 0 at the centre, 1 at the lips
    v.co -= n * GDP * (1 - k * k)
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
finish(header, sharp=60)
parts.append(header)

# ---------------------------------------------------------------- recessed downlight: chrome trim + lens
DLZ = HZ0
xf_dl = lambda v: Vector((v.x, v.y + DL_Y, v.z))
TRIM = [(0.0300, DLZ + 0.0125), (0.0334, DLZ + 0.0042), (0.0361, DLZ - 0.0008), (0.0368, DLZ - 0.0016),
        (0.0450, DLZ - 0.0016), (0.0462, DLZ - 0.0012), (0.0469, DLZ - 0.0005), (0.0470, DLZ),
        (0.0378, DLZ), (0.0344, DLZ + 0.0082), (0.0312, DLZ + 0.0136), (0.0300, DLZ + 0.0136)]
bm = bmesh.new()
revolve(bm, TRIM, 40, xf_dl, closed=True)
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
# The site 9-slices this mesh about its origin to fit each plate: leave its geometry and pivot as they are.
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
# Six slats with real rounded edges either side of each groove (the canvas paints its grooves on the same lines).
X0, YF, YB = -LW / 2, LD / 2 - 0.02, LD / 2           # code: box [LW, LH, 0.02] at three z = -LD/2 + 0.01
SGW, SGD, SRS = 0.0012, 0.0045, 0.0018                # groove half-width at the bottom, depth, slat edge radius
plan = [(X0, YF)]
for i in range(1, 6):                                 # the texture's 6 slats: grooves at i * w / 6
    xg = X0 + i * LW / 6
    for k in range(4):                                # the left slat's rounded edge
        a = 1.5 * math.pi + k / 3 * math.pi / 2
        plan.append((xg - SGW - SRS + SRS * math.cos(a), YF + SRS + SRS * math.sin(a)))
    plan += [(xg - SGW, YF + SGD), (xg + SGW, YF + SGD)]
    for k in range(4):                                # the right slat's rounded edge
        a = math.pi + k / 3 * math.pi / 2
        plan.append((xg + SGW + SRS + SRS * math.cos(a), YF + SRS + SRS * math.sin(a)))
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
finish(back, sharp=40)
parts.append(back)

# ---------------------------------------------------------------- oak boards: rounded front edges
def board(name, lo, hi, r_top, r_bot):
    """An oak board housed in the side frames: its front edges rounded (the rest is hidden)."""
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    bm = bmesh.new()
    bm_box(bm, lo, hi)
    bevel(bm, [e for e in bm.edges if on(e, 1, y0) and on(e, 2, z1)], r_top, 4)
    bevel(bm, [e for e in bm.edges if on(e, 1, y0) and on(e, 2, z0)], r_bot, 4)
    ob = to_obj(bm, name, M_OAK)
    box_uv(ob, lo, hi)
    return ob

# oak top shelf (top at three y = 1.8725)
SX, SY, SZ0, SZ1 = (LW - 0.03) / 2, (LD - 0.04) / 2, 1.8475, 1.8725
shelf = board("Shelf", (-SX, -SY, SZ0), (SX, SY, SZ1), 0.005, 0.003)
parts.append(shelf)

# ---------------------------------------------------------------- chrome hanging rail + wall sockets
RAIL_Y, RAIL_Z, RAIL_R = 0.06, 1.8, 0.008             # code: cylinder r 0.008 at three (0, 1.8, -0.06)
BORE = 0.007
SOCKET = [(0, 0), (0.0185, 0), (0.0185, 0.0018), (0.0178, 0.0028), (0.0160, 0.0034), (0.0122, 0.0040),
          (0.0118, 0.0060), (0.0118, 0.0150), (0.0112, 0.0158), (0.0100, 0.0161), (0.0088, 0.0161),
          (0.0088, BORE), (0, BORE)]
bm = bmesh.new()
revolve(bm, SOCKET, 24, lambda v: Vector((-IN + v.z, RAIL_Y + v.x, RAIL_Z + v.y)))
revolve(bm, SOCKET, 24, lambda v: Vector((IN - v.z, RAIL_Y + v.x, RAIL_Z + v.y)))
for s in (-1, 1):                                     # two fixing screws in each flange (the site moves these with the rail)
    for dz in (-0.0141, 0.0141):
        screw(bm, Vector((s * (IN - 0.0036), RAIL_Y, RAIL_Z + dz)), (-s, 0, 0), r=0.0016, h=0.0005)
parts.append(to_obj(bm, "RailBrackets", M_CHROME, sharp=40, weighted=False))
bm = bmesh.new()
L = 2 * (IN - BORE)
revolve(bm, [(0, 0), (RAIL_R, 0), (RAIL_R, L), (0, L)], 24, lambda v: Vector((-IN + BORE + v.z, RAIL_Y + v.x, RAIL_Z + v.y)))
parts.append(to_obj(bm, "Rail", M_CHROME, sharp=50, weighted=False))

# ---------------------------------------------------------------- chrome double robe hooks on the side walls
# Clear of the shirts (they hang at x within +-0.36 at three z -0.11) and of the shelf and rail above.
HOOK_Y, HOOK_Z, HOOK_R = -0.125, 1.60, 0.0032
ROSE = [(0, -0.001), (0.0150, -0.001), (0.0150, 0.0022), (0.0138, 0.0046), (0.0095, 0.0063), (0, 0.0068)]
bm = bmesh.new()
for s in (-1, 1):
    at = lambda w, z, s=s: Vector((s * (IN - w), HOOK_Y, HOOK_Z + z))      # w: out of the wall, into the cubicle
    revolve(bm, ROSE, 18, lambda v, s=s: Vector((s * (IN - v.z), HOOK_Y + v.x, HOOK_Z + v.y)))
    low = spline([at(w, z) for w, z in ((0.002, 0.0), (0.014, -0.001), (0.027, -0.004), (0.038, -0.011),
                                         (0.047, -0.008), (0.0505, 0.002), (0.0505, 0.012))], 2)
    tube(bm, low, HOOK_R, 8)
    ball(bm, low[-1], 0.0052)
    up = spline([at(w, z) for w, z in ((0.008, 0.0), (0.0145, 0.011), (0.0205, 0.026))], 2)
    tube(bm, up, HOOK_R * 0.92, 8)
    ball(bm, up[-1], 0.0047)
parts.append(to_obj(bm, "CoatHooks", M_CHROME, sharp=50, weighted=False))

# ---------------------------------------------------------------- oak seat board under the cushion
# Housed in the side frames like the shelf, open underneath (the back texture's shading under the seat
# shows, as now); same oak-under-leather build as the bench in front.
SEAT_Z = 0.47
BDX, BDY0, BDY1, BDZ0 = IN + 0.005, -0.214, YF, SEAT_Z - 0.03
board_ = board("SeatBoard", (-BDX, BDY0, BDZ0), (BDX, BDY1, SEAT_Z), 0.003, 0.005)
parts.append(board_)

# ---------------------------------------------------------------- the seat: a boxed, channel-quilted cushion
# code: RoundedBox [LW-0.06, 0.06, LD-0.06] r 0.025 at y 0.5 -> x +-0.43, y +-0.22, z 0.47..0.53.
# Five channels running front to back, each one filled and crowned, sewn down into deep seams with a
# topstitch either side; rounded plan corners, a soft top edge and a tighter bottom edge, piped top and bottom.
CX, CY, CZ0 = (LW - 0.06) / 2, (LD - 0.06) / 2, 0.47
RT, RV, RB = 0.020, 0.030, 0.012                      # top edge, plan corner and bottom edge radii
NCH = 5
SEAMS = [-CX + 2 * CX * k / NCH for k in range(1, NCH)]
CHAN = [-CX] + SEAMS + [CX]
PUFF, GRV, CROWN, GWID = 0.006, 0.006, 0.0025, 0.0045
fy = lambda y: sstep(clamp((CY - abs(y)) / 0.05))
fx = lambda x: sstep(clamp((CX - abs(x)) / 0.04))

def puff(x, y):
    for a, b in zip(CHAN, CHAN[1:]):
        if a <= x <= b:
            return PUFF * max(0.0, math.sin(math.pi * (x - a) / (b - a))) ** 0.6 * fy(y) * fx(x)
    return 0.0

def crown(x, y):
    return CROWN * max(0.0, 1 - (x / CX) ** 2) * max(0.0, 1 - (y / CY) ** 2)

def groove(x, y):
    return -GRV * sum(math.exp(-((x - g) / GWID) ** 2) for g in SEAMS) * sstep(clamp((CY - abs(y) - 0.004) / 0.02))

def lift(x, y):
    return crown(x, y) + puff(x, y) + groove(x, y)

CZ1 = 0.530 - lift(0.0, 0.08)        # the honours stand at three (0, 0.53, -0.08): keep the middle crown there
CZC, CH = (CZ0 + CZ1) / 2, (CZ1 - CZ0) / 2
ctop = lambda x, y: CZ1 + lift(x, y)

bm = bmesh.new()
bm_box(bm, (-CX, -CY, CZ0), (CX, CY, CZ1))
bevel(bm, [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-6], RV, 6)     # plan corners
xc = {0.0}
for g in SEAMS:
    for d in (0, .002, .004, .0065, .0095, .0135, .019, .027, .038, .052, .068):
        xc |= {g + d, g - d}
for a, b in zip(CHAN, CHAN[1:]):
    xc.add((a + b) / 2)
xc |= {.372, -.372, .388, -.388, .398, -.398}
top_face = lambda f: f.normal.z > 0.9
for c in sorted(c for c in xc if abs(c) <= CX - RV - 0.0015):     # cuts stay clear of the corners and edge rounds
    cut(bm, top_face, (c, 0, 0), (1, 0, 0))
for c in (0, .04, .08, .12, .15, .17, .186):
    for s in ({1, -1} if c else {1}):
        cut(bm, top_face, (0, s * c, 0), (0, 1, 0))
bm.normal_update()
bevel(bm, [e for e in bm.edges if all(abs(v.co.z - CZ1) < 1e-6 for v in e.verts) and e.calc_face_angle(0) > 1.2], RT, 4)
bm.normal_update()
bevel(bm, [e for e in bm.edges if all(abs(v.co.z - CZ0) < 1e-6 for v in e.verts) and e.calc_face_angle(0) > 1.2], RB, 3)
for v in bm.verts:
    t = clamp((v.co.z - CZC) / CH)
    v.co.z += t * t * lift(v.co.x, v.co.y)
cushion = to_obj(bm, "Cushion", M_CUSHION, weighted=False)
parts.append(cushion)

# topstitching either side of each channel seam
bm = bmesh.new()
SL, SW, PITCH_S = 0.0055, 0.0012, 0.0095
for g in SEAMS:
    for x in (g - 0.0085, g + 0.0085):
        m = int((2 * (CY - RT - 0.004)) / PITCH_S) + 1
        for i in range(m):
            y = (i - (m - 1) / 2) * PITCH_S
            pts = [(x - SW / 2, y - SL / 2), (x + SW / 2, y - SL / 2), (x + SW / 2, y + SL / 2), (x - SW / 2, y + SL / 2)]
            bm.faces.new([bm.verts.new((px, py, ctop(px, py) + 0.0005)) for px, py in pts])
stitching = obj_from_bmesh(bm, "Stitching", M_STITCH, smooth=False)
parts.append(stitching)

# ---------------------------------------------------------------- the backrest: deep-buttoned diamond tufting
# On the back panel, 3 cm proud (three z -0.23..-0.20), y 0.58..0.88: below the hanging shirt, behind the
# honours on the seat. Diamonds 0.16 wide x 0.15 tall, 13 covered buttons, half diamonds round the border.
BX, BZ0, BZ1, BYB, BYF, BR = 0.40, 0.58, 0.88, YF, YF - 0.03, 0.012
BZC = (BZ0 + BZ1) / 2
DA, DB = 0.08, 0.075                                  # half the button pitch across and up
BUTTONS = [(i * DA, BZC + j * DB) for j in (-1, 0, 1) for i in range(-5, 6) if (i + j) % 2 == 0 and abs(i * DA) < BX - 0.03]
TH, TD, TRB = 0.008, 0.006, 0.011                     # pillow height, button depth, dimple radius

def tuft(x, z):
    """How far the front stands out of its base plane at (x, z)."""
    p, q = x / DA, (z - BZC) / DB
    fs, ft = abs(math.sin(math.pi * (p - q) / 2)), abs(math.sin(math.pi * (p + q) / 2))
    edge = min(BX - abs(x), z - BZ0, BZ1 - z) - BR
    h = TH * (fs * ft) ** 0.5 * sstep(clamp(edge / 0.025))
    r2 = min((x - bx) ** 2 + (z - bz) ** 2 for bx, bz in BUTTONS)
    return h - TD * math.exp(-r2 / TRB ** 2)

bm = bmesh.new()
bm_box(bm, (-BX, BYF, BZ0), (BX, BYB, BZ1))
bevel(bm, list(bm.edges), BR, 4)
front_face = lambda f: f.normal.y < -0.99
nrm_s = Vector((1 / DA, 0, -1 / DB)).normalized()     # lines p - q = const (the creases one way)
nrm_t = Vector((1 / DA, 0, 1 / DB)).normalized()      # lines p + q = const (the other way)
offs = []
for k in range(-8, 8):
    offs += [2 * k + d for d in (0.0, 0.06, 0.18, 0.5, 1.0, 1.5, 1.82, 1.94)]
for o in offs:
    if abs(o) < 7:
        cut(bm, front_face, (o * DA, 0, BZC), nrm_s)
        cut(bm, front_face, (o * DA, 0, BZC), nrm_t)
for d in (0.008, 0.018):                              # where the tufting rises out of the flat border
    for x in (-(BX - BR - d), BX - BR - d):
        cut(bm, front_face, (x, 0, 0), (1, 0, 0))
    for z in (BZ0 + BR + d, BZ1 - BR - d):
        cut(bm, front_face, (0, 0, z), (0, 0, 1))
for v in bm.verts:
    if abs(v.co.y - BYF) < 1e-6:
        v.co.y -= tuft(v.co.x, v.co.z)
parts.append(to_obj(bm, "Backrest", M_CUSHION, weighted=False))

# covered buttons, sitting in their dimples
bm = bmesh.new()
BTN = [(0, 0.0042), (0.0042, 0.0032), (0.0066, 0.0010), (0.0062, -0.0015), (0, -0.0015)]
for bx, bz in BUTTONS:
    yb = BYF - tuft(bx, bz) + 0.0008
    revolve(bm, BTN, 10, lambda v, bx=bx, bz=bz, yb=yb: Vector((bx + v.x, yb - v.z, bz + v.y)))
parts.append(to_obj(bm, "TuftButtons", M_PIPING, weighted=False))

# ---------------------------------------------------------------- piping: seat top and bottom seams, backrest border
PR = 0.0034
cord = [(PR * math.cos(math.tau * k / 8), PR * math.sin(math.tau * k / 8)) for k in range(8)]
bm = bmesh.new()
d = RT + 0.4 * PR                                     # half sunk into the rounded edge, as before
sweep(bm, [(Vector((p[0], p[1], CZ1 - RT + d * c45)), Vector((nn[0], nn[1], 0)), Vector((0, 0, 1)))
           for p, nn in rrect(CX - RT + d * c45, CY - RT + d * c45, RV - RT + d * c45, 8)], cord)
d = RB + 0.4 * PR
sweep(bm, [(Vector((p[0], p[1], CZ0 + RB - d * c45)), Vector((nn[0], nn[1], 0)), Vector((0, 0, -1)))
           for p, nn in rrect(CX - RB + d * c45, CY - RB + d * c45, RV - RB + d * c45, 8)], cord)
d = BR + 0.4 * PR
sweep(bm, [(Vector((p[0], BYF + BR - d * c45, BZC + p[1])), Vector((nn[0], 0, nn[1])), Vector((0, -1, 0)))
           for p, nn in rrect(BX - BR + d * c45, (BZ1 - BZ0) / 2 - BR + d * c45, d * c45, 8)], cord)
parts.append(to_obj(bm, "Piping", M_PIPING, weighted=False))

LOCKER = parts[:]

# ---------------------------------------------------------------- light map UVs, checks, export
def light_uvs(objs):
    """A second UV layer, "UVLight", on every mesh: all of them packed together into one 0-1 square, at an even
    texel density, for baked light maps. "UVMap" stays first and active (a copy of UVLight where there was none)."""
    bpy.context.scene.tool_settings.use_uv_select_sync = True
    for o in bpy.context.selected_objects:
        o.select_set(False)
    fresh = set()
    for o in objs:
        me = o.data
        if "UVMap" not in me.uv_layers:
            me.uv_layers.new(name="UVMap")
            fresh.add(o.name)
        me.uv_layers.new(name="UVLight")
        me.uv_layers.active = me.uv_layers["UVLight"]
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_mode(type="FACE")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin=0.004)
    bpy.ops.object.mode_set(mode="OBJECT")
    for o in objs:
        me = o.data
        if o.name in fresh:
            a = np.empty(len(me.loops) * 2, np.float32)
            me.uv_layers["UVLight"].data.foreach_get("uv", a)
            me.uv_layers["UVMap"].data.foreach_set("uv", a)
        me.uv_layers.active = me.uv_layers["UVMap"]
        me.uv_layers["UVMap"].active_render = True
        assert [l.name for l in me.uv_layers] == ["UVMap", "UVLight"], (o.name, [l.name for l in me.uv_layers])
        o.select_set(False)

def check_light_uvs(objs, res=1024):
    """Rasterise every UVLight triangle: overlaps, out-of-square UVs, and texel density per object."""
    grid = np.zeros((res, res), np.int16)
    worst = 0.0
    dens = {}
    for o in objs:
        me = o.data
        me.calc_loop_triangles()
        uvd = me.uv_layers["UVLight"].data
        a3 = auv = 0.0
        for lt in me.loop_triangles:
            P = np.array([uvd[li].uv[:] for li in lt.loops])
            worst = max(worst, float(np.abs(P - 0.5).max()) - 0.5)
            V = [o.matrix_world @ me.vertices[vi].co for vi in lt.vertices]
            a3 += ((V[1] - V[0]).cross(V[2] - V[0])).length / 2
            e1, e2 = P[1] - P[0], P[2] - P[0]
            det = e1[0] * e2[1] - e1[1] * e2[0]
            auv += abs(det) / 2
            if abs(det) < 1e-14:
                continue
            lo_ = np.clip(np.floor(P.min(0) * res).astype(int), 0, res - 1)
            hi_ = np.clip(np.ceil(P.max(0) * res).astype(int), 0, res - 1)
            xs = (np.arange(lo_[0], hi_[0] + 1) + 0.5) / res
            ys = (np.arange(lo_[1], hi_[1] + 1) + 0.5) / res
            X, Y = np.meshgrid(xs, ys)
            dx, dy = X - P[0][0], Y - P[0][1]
            u = (dx * e2[1] - dy * e2[0]) / det
            v = (dy * e1[0] - dx * e1[1]) / det
            inside = (u > 1e-9) & (v > 1e-9) & (u + v < 1 - 1e-9)
            grid[lo_[1]:hi_[1] + 1, lo_[0]:hi_[0] + 1] += inside.astype(np.int16)
        dens[o.name] = math.sqrt(auv / a3) if a3 > 0 else 0
    over = int((grid > 1).sum())
    used = (grid > 0).mean()
    ds = [v for v in dens.values() if v > 0]
    print(f"UVLight: {used * 100:.1f}% of the square used, {over} texels covered twice, UVs out of 0-1 by {max(worst, 0):.5f}")
    print("UVLight density (UV units per metre):", ", ".join(f"{k} {v:.2f}" for k, v in sorted(dens.items())),
          f"| max/min {max(ds) / min(ds):.2f}")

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
              f"  y {lo[2]:.4f}..{hi[2]:.4f}  z {-hi[1]:+.4f}..{-lo[1]:+.4f}  uv={','.join(l.name for l in o.data.uv_layers)}")
    print("TOTAL tris", total)

def export(path, objs, texcoords):
    for o in bpy.context.scene.objects:
        o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=texcoords, export_normals=True, export_cameras=False, export_lights=False,
                              export_meshopt_compression_enable=True)
    print("exported", path, os.path.getsize(path), "bytes")

print("=" * 70)
light_uvs(LOCKER)
report(LOCKER)
check_light_uvs(LOCKER)
export(os.path.join(OUTD, "locker.glb"), LOCKER, True)

# ================================================================= run ends: end panels + kick plates
RUN = N * PITCH / 2                     # 2.35: outer face of the end units' sides
EP_T, EP_YF, EP_YB, EP_H = 0.04, -(LD / 2 + 0.03), 0.305, LH + 0.02   # proud 1 cm of the header, back to the wall
ENDS = []
bm = bmesh.new()
for s in (-1, 1):
    xi, xo = s * RUN, s * (RUN + EP_T)
    vs = bm_box(bm, (min(xi, xo), EP_YF, 0.0), (max(xi, xo), EP_YB, EP_H))
    bevel(bm, [e for e in box_edges(vs) if not on(e, 2, 0.0) and not on(e, 1, EP_YB)], 0.012, 6)
# a shadow-gap panel on each outer face (4 mm reveal, 3 mm deep): frame 7 cm, a taller rail above the kick plate
bm.normal_update()
PGW, PGD = 0.004, 0.003
for s in (-1, 1):
    face = max((f for f in bm.faces if f.normal.x * s > 0.99), key=lambda f: f.calc_area())
    bmesh.ops.inset_region(bm, faces=[face], thickness=0.07, depth=0.0, use_even_offset=True)
    for v in face.verts:
        if v.co.z < 0.1:
            v.co.z = 0.17
    bmesh.ops.inset_region(bm, faces=[face], thickness=0.0, depth=-PGD, use_even_offset=True)
    bmesh.ops.inset_region(bm, faces=[face], thickness=PGW, depth=0.0, use_even_offset=True)
    bmesh.ops.inset_region(bm, faces=[face], thickness=0.0, depth=PGD, use_even_offset=True)
ENDS.append(to_obj(bm, "EndPanels", M_NAVY, sharp=60))

bm = bmesh.new()                       # closes the 6 cm gap above the run, header back to wall
bm_box(bm, (-RUN, LD / 2, LH - 0.015), (RUN, EP_YB, LH))
ENDS.append(to_obj(bm, "TopFiller", M_NAVY, weighted=False, smooth=False))

# brushed-steel kick plates wrapping the foot of each end panel (front, both front corners, outer face), screwed on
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
    screw(bm, Vector((s * (RUN + EP_T / 2), EP_YF - KT, KH / 2)), (0, -1, 0))
    for y in (-0.17, 0.02, 0.21):
        screw(bm, Vector((s * (RUN + EP_T + KT), y, KH / 2)), (s, 0, 0))
ENDS.append(to_obj(bm, "KickPlates", M_STEEL, sharp=45))

light_uvs(ENDS)
report(ENDS)
check_light_uvs(ENDS)
export(os.path.join(OUTD, "locker-ends.glb"), ENDS, True)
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
    s.cycles.samples = int(os.environ.get("SAMPLES", "24"))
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
    "three": dict(cam=(2.05, -1.55, 1.45), target=(0.86, -0.02, 1.08), lens=26, res=(600, 800)),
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
