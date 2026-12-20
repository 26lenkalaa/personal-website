"""notebook.glb: the "DRAFTS" premium hardback notebook (Leuchtturm / Moleskine style).

Modelled in the site's Notebook group LOCAL, UNROTATED frame: the code box 0.30 x 0.39 x 0.03 centred on
the origin. Blender: x = width (spine / binding on -x), Z = height (three +y), Y = thickness; the cover
(three +z, box material-4) is the Blender -Y face at y = -0.015 (three z = +0.015). No rotation is baked.

Objects / nodes:
  Cover         the flat outward face of the front board only, material "Cover", planar UVs over the full
                0.30 x 0.39 code-box face (u 0 at -x .. 1 at +x, Blender v 0 at the bottom .. 1 at the top).
  NotebookBody  case (board edges, groove, rounded spine, back board: "Board"), page block ("Pages"),
                elastic closure band ("Elastic"), ribbon bookmark ("Ribbon").
"""
import sys, os, math, struct, json
WD = "/private/tmp/claude-501/s/511598467265/scratchpad/blender"
sys.path.append(WD)
from common import *
from mathutils import Vector, Matrix

reset()
HERE = os.path.dirname(os.path.abspath(__file__))
OUTDIR = os.path.join(OUT, "agent-cabinet")
os.makedirs(OUTDIR, exist_ok=True)

# ---------------------------------------------------------------- dimensions (metres)
W, H, D = 0.30, 0.39, 0.03
HW, HH, HD = W / 2, H / 2, D / 2
T = 0.0025                  # cover board thickness
RC = 0.007                  # board corner radius (plan)
RO, RI = 0.0010, 0.0006     # outer / inner edge round of the boards
B = 0.0065                  # spine bulge beyond the board joint
XJ = -HW + B                # joint (where the boards meet the spine), x
TSP = 0.0018                # spine wall thickness at its apex
BI = B - TSP                # inner spine bulge
GD, GW, GOFF = 0.00045, 0.0025, 0.0005   # hinge groove depth, width, gap to the joint
CSEG = 8                    # segments per plan corner
NG, NS = 6, 20              # groove / spine subdivisions

# ---------------------------------------------------------------- materials
m_board = material("Board", srgb("#132257"), 0.0, 0.6)
m_cover = material("Cover", srgb("#132257"), 0.0, 0.6)
m_pages = material("Pages", srgb("#f2efe6"), 0.0, 0.85)
m_elastic = material("Elastic", srgb("#0c1636"), 0.0, 0.7)
m_ribbon = material("Ribbon", srgb("#c9a55a"), 0.0, 0.42)


def weighted(ob):
    """Flat faces stay flat, rounds shade smoothly (keeps edges marked sharp)."""
    wn = ob.modifiers.new("WN", "WEIGHTED_NORMAL")
    wn.mode = "FACE_AREA"
    wn.weight = 50
    wn.keep_sharp = True
    apply_modifiers(ob)


def sharpen(bm, deg=50):
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(deg):
            e.smooth = False


# ================================================================ CASE
# The case is one shell: a (s, z) domain, s running along the cross-section from the front fore edge
# (s = 0, x = +0.15) over the front board, round the spine, back along the back board (s = L).
# Its four domain corners are the four fore-edge corners, so a rounded rectangle in (s, z) lofted
# through the board edge profile gives the rounded corners and edge rounds everywhere at once.

def spine_t(u):
    """u 0..1 along the spine -> ellipse parameter t, spaced for equal tangent turning."""
    phi = math.pi * u
    return math.atan2(B * math.sin(phi), HD * math.cos(phi))


def spine_len(n=400):
    pts = [(XJ - B * math.sin(spine_t(i / n)), -HD * math.cos(spine_t(i / n))) for i in range(n + 1)]
    return sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))


LF = HW - XJ                # front board length along s
LS = spine_len()
L = 2 * LF + LS
S0 = LF - GOFF - GW         # end of the flat cover face (groove starts)

BP_front = [S0 + GW * i / NG for i in range(NG + 1)] + [LF - GOFF * 0.5, LF]
BP_spine = [LF + LS * i / NS for i in range(1, NS)]
BP = BP_front + BP_spine + [L - s for s in reversed(BP_front)]
NBP = len(BP)


def groove(sb):
    if S0 <= sb <= S0 + GW:
        return GD * 0.5 * (1 - math.cos(2 * math.pi * (sb - S0) / GW))
    return 0.0


def case_xf(s, z, h):
    """Domain (s, z) at depth h into the shell (0 = outside, T = inside) -> Blender (x, y, z)."""
    if s <= LF:
        return (HW - s, -HD + h + groove(s) * (1 - h / T), z)
    if s >= LF + LS:
        sb = L - s
        return (HW - sb, HD - h - groove(sb) * (1 - h / T), z)
    t = spine_t((s - LF) / LS)
    ox, oy = XJ - B * math.sin(t), -HD * math.cos(t)
    ix, iy = XJ - BI * math.sin(t), -(HD - T) * math.cos(t)
    f = h / T
    return (ox + f * (ix - ox), oy + f * (iy - oy), z)


NA = CSEG + 1


def case_ring(inset):
    r = RC - inset
    zt = HH - inset
    pts = []
    arc = lambda cx, cz, a0: [(cx + r * math.cos(a0 + math.pi / 2 * i / CSEG), cz + r * math.sin(a0 + math.pi / 2 * i / CSEG)) for i in range(NA)]
    pts += arc(L - RC, HH - RC, 0.0)                    # back fore edge, top corner
    pts += [(s, zt) for s in reversed(BP)]              # head edge, back -> front
    pts += arc(RC, HH - RC, math.pi / 2)                # front fore edge, top corner
    pts += arc(RC, -HH + RC, math.pi)                   # front fore edge, bottom corner
    pts += [(s, -zt) for s in BP]                       # tail edge, front -> back
    pts += arc(L - RC, -HH + RC, 1.5 * math.pi)         # back fore edge, bottom corner
    return pts


NR = 4 * NA + 2 * NBP
top_i = lambda k: NA + NBP - 1 - k
bot_i = lambda k: 3 * NA + NBP + k
COVER_IDX = list(range(top_i(0), bot_i(0) + 1))
BACK_IDX = list(range(bot_i(NBP - 1), NR)) + list(range(0, top_i(NBP - 1) + 1))

profile = [(RO - RO * math.sin(a), RO - RO * math.cos(a)) for a in (math.pi / 2 * i / 3 for i in range(4))]
profile += [(RI - RI * math.sin(a), T - RI + RI * math.cos(a)) for a in (math.pi / 2 * (2 - i) / 2 for i in range(3))]

bm = bmesh.new()
rings = []
for inset, h in profile:
    rings.append([bm.verts.new(case_xf(s, z, h)) for s, z in case_ring(inset)])
for a, b in zip(rings, rings[1:]):
    for i in range(NR):
        bm.faces.new((a[i], a[(i + 1) % NR], b[(i + 1) % NR], b[i]))
cover_face = None
for ring, is_outer in ((rings[0], True), (rings[-1], False)):
    f = bm.faces.new([ring[i] for i in COVER_IDX])
    if is_outer:
        cover_face = f
        f.material_index = 1
    bm.faces.new([ring[i] for i in BACK_IDX])
    for k in range(NBP - 1):
        bm.faces.new((ring[top_i(k)], ring[top_i(k + 1)], ring[bot_i(k + 1)], ring[bot_i(k)]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
cover_face.normal_update()
print("cover face normal:", tuple(round(c, 4) for c in cover_face.normal), " verts:", len(cover_face.verts))
case = obj_from_bmesh(bm, "Case", m_board)
case.data.materials.append(m_cover)
weighted(case)

# Keep the welded normals, lift the cover face out into its own object, restore the normals.
me = case.data
cn = [c for n in me.corner_normals for c in n.vector]
at = me.attributes.new("keep_n", "FLOAT_VECTOR", "CORNER")
at.data.foreach_set("vector", cn)
bm = bmesh.new()
bm.from_mesh(me)
cf = [f for f in bm.faces if f.material_index == 1]
assert len(cf) == 1
cover_pts = [v.co.copy() for v in cf[0].verts]
bmesh.ops.delete(bm, geom=cf, context="FACES_ONLY")
bm.to_mesh(me)
bm.free()
vals = [0.0] * (len(me.loops) * 3)
me.attributes["keep_n"].data.foreach_get("vector", vals)
me.normals_split_custom_set([vals[i * 3:i * 3 + 3] for i in range(len(me.loops))])
me.attributes.remove(me.attributes["keep_n"])
me.materials.pop(index=1)

# ---------------------------------------------------------------- Cover (flat face, planar UVs over the code box)
bm = bmesh.new()
vs = [bm.verts.new(p) for p in cover_pts]
f = bm.faces.new(vs)
f.normal_update()
if f.normal.y > 0:
    f.normal_flip()
uvl = bm.loops.layers.uv.new("UVMap")
for lp in f.loops:
    co = lp.vert.co
    lp[uvl].uv = ((co.x + HW) / W, (co.z + HH) / H)
cover = obj_from_bmesh(bm, "Cover", m_cover, smooth=False)

# ================================================================ PAGE BLOCK
PZ = HH - T                 # head / tail of the pages (2.5 mm squares)
PXF = HW - T                # fore edge
PY = HD - T - 0.0001        # half thickness (a hair inside the boards)
RCP = RC - T                # concentric corner radius
CONC = 0.0010               # concave fore edge of a rounded-and-backed block
NSIG = 16                   # sewn signatures, shown as faint ridges on the page edges
DR = 0.00015                # ridge depth
PSEG = 8


def pages_ring(y, ins):
    xs = XJ - BI * math.sqrt(max(0.0, 1 - (y / (HD - T)) ** 2)) + 0.0002
    xf = PXF - CONC * (1 - (y / PY) ** 2)
    cx, cz, r = xf - RCP, PZ - RCP, RCP - ins
    zt = PZ - ins
    pts = [(xs, -zt)]
    pts += [(cx + r * math.cos(1.5 * math.pi + math.pi / 2 * i / PSEG), -cz + r * math.sin(1.5 * math.pi + math.pi / 2 * i / PSEG)) for i in range(PSEG + 1)]
    pts += [(cx + r * math.cos(math.pi / 2 * i / PSEG), cz + r * math.sin(math.pi / 2 * i / PSEG)) for i in range(PSEG + 1)]
    pts += [(xs, zt)]
    return [(x, y, z) for x, z in pts]


bm = bmesh.new()
levels = []
SUB = 4                     # levels per signature: a rounded bulge, ins = DR (1 - sin(pi f))
for k in range(SUB * NSIG + 1):
    y = -PY + 2 * PY * k / (SUB * NSIG)
    f = (k % SUB) / SUB
    levels.append([bm.verts.new(p) for p in pages_ring(y, DR * (1 - math.sin(math.pi * f)))])
n = len(levels[0])
for a, b in zip(levels, levels[1:]):
    for i in range(n):
        bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
bm.faces.new(levels[0])
bm.faces.new(levels[-1])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
sharpen(bm)
# the valleys between signatures are creases, so each signature shades as its own soft bulge
for k in range(0, SUB * NSIG + 1, SUB):
    ring_ = levels[k]
    for i in range(n - 1):                       # not the hidden spine-side edge
        e = bm.edges.get((ring_[i], ring_[i + 1]))
        if e:
            e.smooth = False
pages = obj_from_bmesh(bm, "Pages", m_pages)
weighted(pages)

# ================================================================ ELASTIC (vertical band, wraps front, head, back, tail)
XE, EW, ET, ER, EG = 0.128, 0.006, 0.0007, 0.00025, 0.00005
ESEG = 6
path = []                   # (y, z, ny, nz): inner surface of the band and its outward normal
rr = RO + EG
for k, (sy, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
    cy, cz = sy * (HD - RO), sz * (HH - RO)
    a0 = math.pi / 2 * k
    for i in range(ESEG + 1):
        a = a0 + math.pi / 2 * i / ESEG
        path.append((cy + rr * math.cos(a), cz + rr * math.sin(a), math.cos(a), math.sin(a)))
sec = []                    # band cross-section (bx across the band, bn outward)
for (sx, sn), a0 in (((1, 1), 0.0), ((-1, 1), math.pi / 2), ((-1, -1), math.pi), ((1, -1), 1.5 * math.pi)):
    cxs, cns = sx * (EW / 2 - ER), ET / 2 + sn * (ET / 2 - ER)
    for i in range(3):
        a = a0 + math.pi / 2 * i / 2
        sec.append((cxs + ER * math.cos(a), cns + ER * math.sin(a)))
bm = bmesh.new()
loops_ = [[bm.verts.new((XE + bx, py + ny * bn, pz + nz * bn)) for bx, bn in sec] for py, pz, ny, nz in path]
m = len(sec)
for a, b in zip(loops_, loops_[1:] + loops_[:1]):
    for i in range(m):
        bm.faces.new((a[i], a[(i + 1) % m], b[(i + 1) % m], b[i]))
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
sharpen(bm, 60)
elastic = obj_from_bmesh(bm, "Elastic", m_elastic)
weighted(elastic)

# ================================================================ RIBBON (gold, out of the tail of the page block)
XR, WR, TR, YR = -0.03, 0.008, 0.0003, 0.0025
Z_IN = -PZ + 0.0015         # tucked between the pages
Z_TIP = -HH - 0.0022        # tips of the swallowtail
NOTCH = 0.0013
cols = [-1, -0.5, 0, 0.5, 1]
NROW = 7
bm = bmesh.new()
grid = {}
for side, dy in ((0, -TR / 2), (1, TR / 2)):
    for r in range(NROW + 1):
        l = r / NROW
        for j, c in enumerate(cols):
            zend = Z_TIP + NOTCH * (1 - abs(c))
            z = Z_IN + l * (zend - Z_IN)
            out = max(0.0, (-PZ - z) / (-PZ - Z_TIP))          # 0 inside the block, 1 at the tip
            y = YR + 0.0016 * out ** 2 + dy
            x = XR + c * WR / 2 + 0.0006 * out ** 2            # a slight sideways drift
            grid[side, r, j] = bm.verts.new((x, y, z))
nc = len(cols)
for side in (0, 1):
    for r in range(NROW):
        for j in range(nc - 1):
            q = [grid[side, r, j], grid[side, r, j + 1], grid[side, r + 1, j + 1], grid[side, r + 1, j]]
            bm.faces.new(q if side else q[::-1])
rim = [(0, j) for j in range(nc)] + [(r, nc - 1) for r in range(1, NROW + 1)] + \
      [(NROW, j) for j in range(nc - 2, -1, -1)] + [(r, 0) for r in range(NROW - 1, 0, -1)]
for (r1, j1), (r2, j2) in zip(rim, rim[1:] + rim[:1]):
    bm.faces.new((grid[0, r1, j1], grid[0, r2, j2], grid[1, r2, j2], grid[1, r1, j1]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
sharpen(bm, 60)
ribbon = obj_from_bmesh(bm, "Ribbon", m_ribbon)
weighted(ribbon)

# ================================================================ HEADBANDS (gold, head and tail of the page block's spine)
HB_R = 0.0008
bm = bmesh.new()
for sz in (1, -1):
    ring_list = []
    NY = 14
    for i in range(NY + 1):
        y = -PY + 0.0004 + (2 * PY - 0.0008) * i / NY
        xs = XJ - BI * math.sqrt(max(0.0, 1 - (y / (HD - T)) ** 2)) + 0.0002
        c = Vector((xs + HB_R + 0.0001, y, sz * (PZ + 0.00015)))
        ring_list.append([bm.verts.new(c + Vector((HB_R * math.cos(a), 0, HB_R * math.sin(a))))
                          for a in (2 * math.pi * k / 8 for k in range(8))])
    for a, b in zip(ring_list, ring_list[1:]):
        for k in range(8):
            bm.faces.new((a[k], a[(k + 1) % 8], b[(k + 1) % 8], b[k]))
    bm.faces.new(ring_list[0])
    bm.faces.new(ring_list[-1])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
sharpen(bm, 60)
headbands = obj_from_bmesh(bm, "Headbands", m_ribbon)
weighted(headbands)

# ================================================================ join the body
for o in bpy.context.selected_objects:
    o.select_set(False)
for o in (case, pages, elastic, ribbon, headbands):
    o.select_set(True)
bpy.context.view_layer.objects.active = case
bpy.ops.object.join()
body = case
body.name = body.data.name = "NotebookBody"
cover.data.name = "Cover"
for o in (body, cover):
    if o != cover:
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])

# ---------------------------------------------------------------- report
print("triangles:", tri_count())
for o in (cover, body):
    o.data.calc_loop_triangles()
    lo = [min((o.matrix_world @ v.co)[i] for v in o.data.vertices) for i in range(3)]
    hi = [max((o.matrix_world @ v.co)[i] for v in o.data.vertices) for i in range(3)]
    print(f"  {o.name:13s} {len(o.data.loop_triangles):5d} tris mats={[m.name for m in o.data.materials]} "
          f"blender min={tuple(round(c, 5) for c in lo)} max={tuple(round(c, 5) for c in hi)}")
uv = cover.data.uv_layers["UVMap"].data
cv = cover.data.vertices
pairs = [(cv[l.vertex_index].co.copy(), tuple(uv[l.index].uv)) for l in cover.data.loops]
xs_ = [p[0].x for p in pairs]
zs_ = [p[0].z for p in pairs]
print("Cover face bounds: x %.5f..%.5f  z %.5f..%.5f  (y = %.5f)" % (min(xs_), max(xs_), min(zs_), max(zs_), pairs[0][0].y))
for name, key in (("top-left", lambda p: -p[0].x + p[0].z), ("top-right", lambda p: p[0].x + p[0].z),
                  ("bottom-left", lambda p: -p[0].x - p[0].z), ("bottom-right", lambda p: p[0].x - p[0].z)):
    co, t = max(pairs, key=key)
    print(f"  Cover {name:12s} vert blender ({co.x:+.5f}, {co.y:+.5f}, {co.z:+.5f}) -> uv ({t[0]:.5f}, {t[1]:.5f})"
          f"  (bbox-rect formula u=(x+0.15)/0.30, v=(z+0.195)/0.39)")
err = max(max(abs(t[0] - (co.x + HW) / W), abs(t[1] - (co.z + HH) / H)) for co, t in pairs)
print("  max |uv - planar(code box)| =", err)
print("  code-box corners would map: (-0.15, +0.195) -> (0, 1); (+0.15, -0.195) -> (1, 0)")

# ================================================================ previews
def _near_clip(scene, *a):
    if scene.camera:
        scene.camera.data.clip_start = 0.002
bpy.app.handlers.render_pre.append(_near_clip)
views = [v for v in os.environ.get("VIEWS", "34,front").split(",") if v]
bpy.context.scene.view_settings.exposure = float(os.environ.get("EXPO", "-1.0"))
everything = [body, cover]


def cover_image(img):
    nt = m_cover.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])
    return tex


def strip_cover(tex):
    nt = m_cover.node_tree
    img = tex.image
    nt.nodes.remove(tex)
    bpy.data.images.remove(img)
    nt.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*srgb("#132257"), 1)


presets = {
    # lying flat, cover up, as on the shelf (group rotation-x -pi/2)
    "34": dict(rot=-math.pi / 2, elev=34, azim=28, dist_scale=1.5),
    # standing up facing you, as on the Blog page
    "front": dict(rot=0, elev=4, azim=0, dist_scale=1.6),
    "grid": dict(rot=0, elev=4, azim=0, dist_scale=1.6, grid=True),
    "back": dict(rot=0, elev=10, azim=200, dist_scale=1.6),
    # close-ups (upright frame)
    "edge": dict(rot=0, elev=28, azim=42, dist_scale=0.2, target=Vector((0.128, -0.002, 0.182))),
    "spine": dict(rot=0, elev=40, azim=-62, dist_scale=0.2, target=Vector((-0.138, 0.0, 0.18))),
    "tail": dict(rot=-math.pi / 2, elev=22, azim=18, dist_scale=0.22, target=Vector((-0.01, 0.0, -0.19))),
    "fore": dict(rot=-math.pi / 2, elev=16, azim=70, dist_scale=0.3, target=Vector((0.14, 0.0, -0.17))),
}
for v in views:
    p = dict(presets[v])
    rot = p.pop("rot")
    grid_on = p.pop("grid", False)
    if grid_on:
        img = bpy.data.images.new("Grid", 1024, 1024)
        img.generated_type = "COLOR_GRID"
    else:
        img = bpy.data.images.load(os.path.join(HERE, "cover_preview.png"))
    tex = cover_image(img)
    for o in everything:
        o.rotation_euler = (rot, 0, 0)
    if "target" in p and rot:
        p["target"] = Matrix.Rotation(rot, 4, "X") @ p["target"]
    bpy.context.view_layer.update()
    preview(os.path.join(OUTDIR, f"notebook_{v}.png"), **p)
    for o in everything:
        o.rotation_euler = (0, 0, 0)
    bpy.context.view_layer.update()
    strip_cover(tex)

# ================================================================ export + checks
EXPORT = os.environ.get("EXPORT")
if EXPORT:
    assert not m_cover.node_tree.nodes.get("Image Texture")
    export_glb(EXPORT, texcoords=True)
    size = os.path.getsize(EXPORT)
    # raw (uncompressed) Cover only, to read the TEXCOORD_0 three.js will get
    dbg = os.path.join(HERE, "cover_debug.glb")
    for o in bpy.context.scene.objects:
        o.select_set(o.name == "Cover")
    bpy.ops.export_scene.gltf(filepath=dbg, export_format="GLB", use_selection=True, export_yup=True,
                              export_texcoords=True, export_normals=True, export_meshopt_compression_enable=False)
    data = open(dbg, "rb").read()
    jl = struct.unpack_from("<I", data, 12)[0]
    gj = json.loads(data[20:20 + jl])
    bin_ = data[20 + jl + 8:]
    prim = gj["meshes"][0]["primitives"][0]

    def read(acc_i, nn):
        acc = gj["accessors"][acc_i]
        bv = gj["bufferViews"][acc["bufferView"]]
        off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        return [struct.unpack_from(f"<{nn}f", bin_, off + 4 * nn * i) for i in range(acc["count"])]
    P = read(prim["attributes"]["POSITION"], 3)
    TC = read(prim["attributes"]["TEXCOORD_0"], 2)
    NN = read(prim["attributes"]["NORMAL"], 3)
    print("glTF Cover (three.js coords) extreme verts -> TEXCOORD_0 (stored; site uses flipY=false):")
    for name, key in (("top-left", lambda q: -q[0][0] + q[0][1]), ("top-right", lambda q: q[0][0] + q[0][1]),
                      ("bottom-left", lambda q: -q[0][0] - q[0][1]), ("bottom-right", lambda q: q[0][0] - q[0][1])):
        p_, t_ = max(zip(P, TC), key=key)
        print(f"   {name:12s} ({p_[0]:+.5f}, {p_[1]:+.5f}, {p_[2]:+.5f}) -> ({t_[0]:.5f}, {t_[1]:.5f})")
    print("   normals:", sorted({tuple(round(c, 3) for c in nrm) for nrm in NN}))
    os.remove(dbg)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=EXPORT)
    tot = 0
    print("re-import of", EXPORT)
    for o in bpy.context.scene.objects:
        if o.type != "MESH":
            continue
        o.data.calc_loop_triangles()
        tot += len(o.data.loop_triangles)
        ws = [o.matrix_world @ v.co for v in o.data.vertices]
        lo = [min(w[i] for w in ws) for i in range(3)]
        hi = [max(w[i] for w in ws) for i in range(3)]
        # three.js (x, y, z) = Blender (x, z, -y)
        tlo = (lo[0], lo[2], -hi[1])
        thi = (hi[0], hi[2], -lo[1])
        loc = o.matrix_world.translation
        print(f"  node {o.name:13s} loc three {tuple(round(c, 5) for c in (loc.x, loc.z, -loc.y))} "
              f"bbox three min {tuple(round(c, 5) for c in tlo)} max {tuple(round(c, 5) for c in thi)} "
              f"tris {len(o.data.loop_triangles)} mats {[m.name for m in o.data.materials]} uv layers {len(o.data.uv_layers)}")
    print("total triangles", tot, " file size", size, "bytes")
