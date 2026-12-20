"""Walnut bookcase carcass (matches `Bookshelf` in src/components/clubhouse/Bookshelf.tsx).

Only the furniture: sides, plinth, stepped cornice, frieze rail, five shelves and the planked back.
Books, textbooks, notebook, photo, scarf, flask and the BLOG sign stay in the site.

Blender Z-up, metres. Origin = the bookshelf group origin (floor, centred in width and depth).
three.js (x, y, z) = Blender (x, z, -y); Blender -Y is the front (three +Z). No rotation baked:
the site applies SHELF_POS / SHELF_ROT to the group.

Env: PREVIEW=0 skips renders; VIEWS=comma list of three34,front,joint,cornice,plinth (default three34,front,joint).
"""
import sys, os, math
sys.path.append("/private/tmp/claude-501/s/511598467265/scratchpad/blender")
from common import *
from mathutils import Vector, Matrix

reset()
OUTD = os.path.join(OUT, "agent-cabinet")
os.makedirs(OUTD, exist_ok=True)
GLB = os.path.join(OUTD, "bookshelf.glb")

# ---------------------------------------------------------------- materials
M_WAL = material("Walnut", srgb("#6e4c31"), 0.0, 0.45)
M_BACK = material("WalnutBack", srgb("#3b2819"), 0.0, 0.7)
M_BRASS = material("Brass", srgb("#c9a55a"), 1.0, 0.32)
for _m in (M_WAL, M_BACK, M_BRASS):
    _m.use_backface_culling = True  # every mesh is closed

# ---------------------------------------------------------------- dimensions (Blender coords)
XO, XI = 0.925, 0.875          # side outer / inner face (three x)
YF, YB = -0.19, 0.19           # front / back of the case (three z = +0.19 / -0.19)
YBF = 0.17                      # front face of the back panel (three z = -0.17)
SHELF_Y = [0.08, 0.58, 1.08, 1.58, 2.08]
S_BOT, S_TOP = 0.0175, 0.02    # shelf runs y-0.0175 .. y+0.02 (top = item rest height)
R_NOSE = 0.0055                 # shelf nosing radius
PLINTH_TOP = SHELF_Y[0] - S_BOT  # 0.0625: bottom shelf sits on the plinth
PLINTH_SET = 0.03              # toe-kick set back
SIDE_TOP = 2.255               # sides stop under the cornice cap
FRIEZE_BOT = 2.215             # front top rail between the sides
TOP = 2.30                     # top of the cornice (BLOG sign starts at 2.31)
R_SIDE = 0.004                 # side front-edge rounding


def arc(cx, cy, r, a0, a1, n):
    """Points on a circular arc, angles in degrees, n segments (n + 1 points)."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * k / n)),
             cy + r * math.sin(math.radians(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]


def dedup(pts, eps=1e-7):
    out = []
    for p in pts:
        if not out or (abs(p[0] - out[-1][0]) > eps or abs(p[1] - out[-1][1]) > eps):
            out.append(p)
    if len(out) > 1 and abs(out[0][0] - out[-1][0]) < eps and abs(out[0][1] - out[-1][1]) < eps:
        out.pop()
    return out


class Builder:
    """bmesh with a UV layer; faces are added with explicit per-loop UVs (metres)."""

    def __init__(self):
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")

    def face(self, verts, uvs, mat=0):
        f = self.bm.faces.new(verts)
        f.material_index = mat
        for loop, t in zip(f.loops, uvs):
            loop[self.uv].uv = t
        return f

    def extrude(self, prof, to3d, a0, a1, mat=0, cap_uv=None, seam=None, v_off=0.0):
        """Closed 2D profile (CCW) extruded along an axis from a0 to a1.
        to3d(s, t, a) -> (x, y, z). Side UVs in metres: u = a - a0 (grain along the extrusion, 0 at the board's
        start so one texture tile can span the whole board), v = arc length round the profile + v_off.
        The v wrap-around seam sits at the profile point nearest `seam` (put it on a hidden edge).
        Caps: planar (s, t) UVs (end grain) unless cap_uv given."""
        prof = dedup(prof)
        n = len(prof)
        if seam is not None:
            k = min(range(n), key=lambda i: math.dist(prof[i], seam))
            prof = prof[k:] + prof[:k]
        L = a1 - a0
        r0 = [self.bm.verts.new(to3d(s, t, a0)) for s, t in prof]
        r1 = [self.bm.verts.new(to3d(s, t, a1)) for s, t in prof]
        acc = 0.0
        for i in range(n):
            j = (i + 1) % n
            seg = math.dist(prof[i], prof[j])
            v0, v1 = v_off + acc, v_off + acc + seg
            self.face([r0[i], r0[j], r1[j], r1[i]], [(0.0, v0), (0.0, v1), (L, v1), (L, v0)], mat)
            acc += seg
        cu = cap_uv or (lambda s, t: (s, t))
        self.face(list(reversed(r0)), [cu(*prof[i]) for i in reversed(range(n))], mat)
        self.face(r1, [cu(*p) for p in prof], mat)

    def finish(self, name, mats, sharp_deg=35):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        ob = obj_from_bmesh(self.bm, name, None, smooth=True)
        for m in mats:
            ob.data.materials.append(m)
        ob.data.set_sharp_from_angle(angle=math.radians(sharp_deg))
        return ob


def rounded_rect(x0, y0, x1, y1, r, n=6):
    """CCW rounded rectangle; r = (r_x0y0, r_x1y0, r_x1y1, r_x0y1), 0 = square corner."""
    pts = []
    for (cx, cy, a0), rr in zip([(x0, y0, 180), (x1, y0, 270), (x1, y1, 0), (x0, y1, 90)], r):
        if rr <= 0:
            pts.append((cx, cy))
        else:
            ox = cx + (rr if cx == x0 else -rr)
            oy = cy + (rr if cy == y0 else -rr)
            pts += arc(ox, oy, rr, a0, a0 + 90, n)
    return pts


# ================================================================ FRAME
fr = Builder()

# --- sides: profile in (x, y), extruded up z from the floor to under the cap.
# Front edges rounded 4 mm (both), back outer edge eased 1.5 mm, back inner corner square (back panel butts it).
for sgn in (-1, 1):
    if sgn > 0:
        prof = rounded_rect(XI, YF, XO, YB, (R_SIDE, R_SIDE, 0.0015, 0.0))
    else:
        prof = rounded_rect(-XO, YF, -XI, YB, (R_SIDE, R_SIDE, 0.0, 0.0015))
    fr.extrude(prof, lambda s, t, a: (s, t, a), 0.0, SIDE_TOP, seam=(sgn * XI, YB), v_off=0.31 if sgn > 0 else 0.0)

# --- plinth / toe-kick: between the sides, set back 3 cm, floor to under the bottom shelf.
prof = [(YB, 0.0), (YB, PLINTH_TOP), (YF + PLINTH_SET, PLINTH_TOP), (YF + PLINTH_SET, 0.0)]
prof = list(reversed(prof))  # CCW in (y, z)
fr.extrude(prof, lambda s, t, a: (a, s, t), -XI, XI, seam=(YB, 0.0), v_off=0.57)

# --- frieze rail: front top rail between the sides, flush with the side fronts.
# A 3 mm x 1.2 mm groove runs along its face for the flush brass inlay line.
INL_Z, INL_H, INL_D = (FRIEZE_BOT + SIDE_TOP) / 2, 0.0015, 0.0012
prof = rounded_rect(YF, FRIEZE_BOT, YF + 0.02, SIDE_TOP, (0.003, 0.0015, 0.0, 0.0))
prof += [(YF, INL_Z + INL_H), (YF + INL_D, INL_Z + INL_H), (YF + INL_D, INL_Z - INL_H), (YF, INL_Z - INL_H)]
fr.extrude(prof, lambda s, t, a: (a, s, t), -XI, XI, seam=(YF + 0.02, SIDE_TOP), v_off=0.83)

# --- stepped cornice cap: profile (p = projection past the carcass, h) swept round the front and both sides
# (mitred corners), flush at the back. From the bottom: a 7 mm fillet step 6 mm proud, a 14 mm cove out to
# 20 mm, then a 24 mm cap 20 mm proud with a crisp 1 mm-eased lip and a rounded 4 mm top edge.
CP = [(0.0, SIDE_TOP)]
CP += arc(0.0045, SIDE_TOP + 0.0015, 0.0015, -90, 0, 3)        # eased bottom of the fillet
CP += [(0.006, 2.262)]
CP += arc(0.020, 2.262, 0.014, 180, 90, 10)                     # cove up under the cap
CP += [(0.019, 2.276)]                                           # quirk: tiny shadow step under the lip
CP += arc(0.019, 2.277, 0.001, -90, 0, 2)                       # eased lip
CP += arc(0.016, TOP - 0.004, 0.004, 0, 90, 5)                 # rounded top front edge
CP += [(0.0, TOP)]
CP = dedup(CP)
# arc length for v
CS = [0.0]
for i in range(1, len(CP)):
    CS.append(CS[-1] + math.dist(CP[i - 1], CP[i]))

rings = []
for p, h in CP:
    rings.append([fr.bm.verts.new(c) for c in [(-(XO + p), YB, h), (-(XO + p), YF - p, h),
                                               (XO + p, YF - p, h), (XO + p, YB, h)]])
for i in range(len(CP) - 1):
    a, b = rings[i], rings[i + 1]
    s0, s1 = CS[i], CS[i + 1]
    # left strip (grain along depth = Blender y), front strip (grain along x), right strip
    # u from 0 at the board's start: sides run back -> front (u = YB - y), the front runs left -> right (u = x + 0.945)
    US = lambda v: YB - v.co.y
    UF = lambda v: v.co.x + XO + 0.02
    fr.face([a[0], a[1], b[1], b[0]], [(US(a[0]), s0), (US(a[1]), s0), (US(b[1]), s1), (US(b[0]), s1)])
    fr.face([a[1], a[2], b[2], b[1]], [(UF(a[1]), s0), (UF(a[2]), s0), (UF(b[2]), s1), (UF(b[1]), s1)])
    fr.face([a[2], a[3], b[3], b[2]], [(US(a[2]), s0), (US(a[3]), s0), (US(b[3]), s1), (US(b[2]), s1)])
top, bot = rings[-1], rings[0]
fr.face(top, [(UF(v), YB - v.co.y + 0.2) for v in top])
fr.face(list(reversed(bot)), [(UF(v), YB - v.co.y) for v in reversed(bot)])
back = [r[0] for r in rings] + [r[3] for r in reversed(rings)]
fr.face(back, [(UF(v), v.co.z - SIDE_TOP) for v in back])

frame = fr.finish("Frame", [M_WAL])

# ================================================================ BRASS INLAY (fills the frieze groove, face flush at the front)
bi = Builder()
prof = [(YF, INL_Z - INL_H), (YF + INL_D, INL_Z - INL_H), (YF + INL_D, INL_Z + INL_H), (YF, INL_Z + INL_H)]
bi.extrude(prof, lambda s, t, a: (a, s, t), -XI, XI)
inlay = bi.finish("BrassInlay", [M_BRASS])

# ================================================================ SHELVES
sh = Builder()
for k, y0 in enumerate(SHELF_Y):
    zb, zt = y0 - S_BOT, y0 + S_TOP
    # profile in (y, z): back square against the back panel, front with a soft rounded nosing at exactly YF
    prof = rounded_rect(YF, zb, YBF, zt, (R_NOSE, 0.0, 0.0, R_NOSE))
    sh.extrude(prof, lambda s, t, a: (a, s, t), -XI, XI, seam=(YBF, zb), v_off=0.137 * k)  # vary grain per shelf
shelves = sh.finish("Shelves", [M_WAL])

# ================================================================ BACK (tongue-and-groove planks)
bk = Builder()
N_PLANK = 12
pitch = 2 * XI / N_PLANK
GW, GF, GD = 0.0025, 0.0009, 0.0018   # groove half-width at the face, half-width at the bottom, depth
front = [(-XI, YBF)]
for k in range(1, N_PLANK):
    xg = -XI + k * pitch
    front += [(xg - GW, YBF), (xg - GF, YBF + GD), (xg + GF, YBF + GD), (xg + GW, YBF)]
front += [(XI, YBF)]
# CCW in (x, y) seen from +z: front edge runs -x -> +x at low y, back edge returns at high y
prof = front + [(XI, YB), (-XI, YB)]
bk.extrude(prof, lambda s, t, a: (s, t, a), PLINTH_TOP, SIDE_TOP, seam=(-XI, YB))
backp = bk.finish("Back", [M_BACK], sharp_deg=30)

# ================================================================ checks
bpy.context.view_layer.update()
print("=" * 70)
for o in (frame, shelves, backp, inlay):
    assert o.name == o.data.name, (o.name, o.data.name)
    cs = [v.co for v in o.data.vertices]
    lo = [min(c[i] for c in cs) for i in range(3)]
    hi = [max(c[i] for c in cs) for i in range(3)]
    o.data.calc_loop_triangles()
    bmc = bmesh.new()
    bmc.from_mesh(o.data)
    bad = sum(1 for e in bmc.edges if len(e.link_faces) != 2)
    bmc.free()
    print(f"{o.name:8s} tris={len(o.data.loop_triangles):5d} nonmanifold={bad} | three x {lo[0]:+.4f}..{hi[0]:+.4f} "
          f"y {lo[2]:.4f}..{hi[2]:.4f} z {-hi[1]:+.4f}..{-lo[1]:+.4f}")
for y0 in SHELF_Y:
    cs = [v.co for v in shelves.data.vertices if abs(v.co.z - y0) < 0.05]
    print(f"shelf {y0:.2f}: top y={max(c.z for c in cs):.4f} bottom y={min(c.z for c in cs):.4f} "
          f"front z={-min(c.y for c in cs):+.4f} back z={-max(c.y for c in cs):+.4f} x {min(c.x for c in cs):+.4f}..{max(c.x for c in cs):+.4f}")
# grain check: per object, the 3D axis along which UV u runs (area-weighted), and the UV range
for o in (frame, shelves, backp):
    me = o.data
    uvl = me.uv_layers[0].data
    share = {"x": 0.0, "y(three -z)": 0.0, "z(three y)": 0.0}
    names = list(share)
    for p in me.polygons:
        li = list(p.loop_indices)
        best = None
        for i in range(len(li)):
            l0, l1 = li[i], li[(i + 1) % len(li)]
            du = uvl[l1].uv.x - uvl[l0].uv.x
            d3 = me.vertices[me.loops[l1].vertex_index].co - me.vertices[me.loops[l0].vertex_index].co
            if best is None or abs(du) > best[0]:
                best = (abs(du), d3)
        if best and best[0] > 1e-6:
            share[names[max(range(3), key=lambda k: abs(best[1][k]))]] += p.area
    tot_a = sum(share.values())
    us = [d.uv.x for d in uvl]
    vs = [d.uv.y for d in uvl]
    print(f"{o.name:8s} u runs along: " + ", ".join(f"{k} {100 * v / tot_a:.0f}%" for k, v in share.items())
          + f" | u {min(us):.3f}..{max(us):.3f} v {min(vs):.3f}..{max(vs):.3f}")
print("triangles:", tri_count())
print("=" * 70)

# Same settings as common.export_glb but WITHOUT meshopt: its exponential position filter (12-bit mantissa) moves
# vertices by up to ~1 mm (2.30 -> 2.3008, shelf top 2.10 -> 2.0996). Uncompressed float32 keeps every height exact
# and the file is still small.
for o in bpy.context.scene.objects:
    o.select_set(o.type == "MESH")
bpy.ops.export_scene.gltf(filepath=GLB, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                          export_texcoords=True, export_normals=True, export_cameras=False, export_lights=False,
                          export_meshopt_compression_enable=False)
print("exported", GLB, os.path.getsize(GLB), "bytes")

# ================================================================ previews (grain shown from the UVs; exported materials stay plain)
def grain(mat, hexc, dark=0.72, light=1.18):
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.2, 140.0, 1.0)   # stretched along u: grain lines run along u
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 1.0
    nz.inputs["Detail"].default_value = 6.0
    nz.inputs["Distortion"].default_value = 0.6
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    c = srgb(hexc)
    ramp.color_ramp.elements[0].color = (*[x * dark for x in c], 1)
    ramp.color_ramp.elements[1].color = (*[x * light for x in c], 1)
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[1].position = 0.65
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], nz.inputs["Vector"])
    nt.links.new(nz.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])


if os.environ.get("PREVIEW", "1") == "1":
    grain(M_WAL, "#6e4c31")
    grain(M_BACK, "#3b2819", 0.8, 1.15)
    tag = os.environ.get("TAG", "")
    bpy.context.scene.view_settings.exposure = float(os.environ.get("EXPO", "-1.2"))  # studio lights are hot: read as walnut
    cfg = {
        "three34": dict(elev=12, azim=32, dist_scale=1.65),
        "topslot": dict(elev=-6, azim=28, dist_scale=0.2, target=Vector((0.55, YF, 2.17))),
        "front": dict(elev=4, azim=0, dist_scale=1.6),
        "joint": dict(elev=14, azim=-38, dist_scale=0.11, target=Vector((XI - 0.01, YF, 1.09))),
        "cornice": dict(elev=8, azim=40, dist_scale=0.13, target=Vector((XO, YF, 2.25))),
        "plinth": dict(elev=12, azim=35, dist_scale=0.13, target=Vector((XO - 0.03, YF, 0.07))),
    }
    for v in os.environ.get("VIEWS", "three34,front,joint").split(","):
        preview(os.path.join(OUTD, f"bookshelf_{v}{tag}.png"), **cfg[v])

# ================================================================ re-import check (three.js coords)
reset()
bpy.ops.import_scene.gltf(filepath=GLB)
bpy.context.view_layer.update()
print("=" * 70)
print("RE-IMPORT", GLB, os.path.getsize(GLB), "bytes")
tot = 0
dg = bpy.context.evaluated_depsgraph_get()
for o in bpy.context.scene.objects:
    if o.type != "MESH":
        continue
    me = o.evaluated_get(dg).to_mesh()
    me.calc_loop_triangles()
    tot += len(me.loop_triangles)
    cs = [o.matrix_world @ v.co for v in me.vertices]
    lo = [min(c[i] for c in cs) for i in range(3)]
    hi = [max(c[i] for c in cs) for i in range(3)]
    L = o.matrix_world.translation
    print(f"node {o.name:8s} loc three ({L.x:+.3f}, {L.z:+.3f}, {-L.y:+.3f}) tris={len(me.loop_triangles):5d} "
          f"mats={[m.name for m in o.data.materials]} uv={[u.name for u in o.data.uv_layers]} | "
          f"three x {lo[0]:+.4f}..{hi[0]:+.4f}  y {lo[2]:+.4f}..{hi[2]:+.4f}  z {-hi[1]:+.4f}..{-lo[1]:+.4f}")
print("total triangles:", tot)
print("=" * 70)
