"""textbooks.glb: four university hardcover textbooks lying flat in a stack on the bookshelf.

Matches `Textbook` / `TEXTBOOKS` in src/components/clubhouse/Bookshelf.tsx.
Blender Z-up, metres. Origin = base centre of the stack = bookshelf-local three.js (-0.45, 0.60, 0.02).
Book i (0..3): 0.30 (x) x 0.22 (y, depth) x 0.04 (z), centre (0, 0, 0.02 + 0.04 i), rotated about Z by
0.06 i - 0.08 (== three rotation-y). The spine faces the room (Blender -Y == three +Z).

Each book = "BookN" (case: boards + joint + spine back, material CoverN; page block, material Pages)
plus "SpineN": the visible rounded spine surface only (material SpineN) with UVs for the title canvas:
u 0..1 along x (left -> right), Blender v 1 at the top edge of the spine, 0 at the bottom, around the curve.

Normals are set explicitly (analytic, from the cross-section profile) so the case and the separate spine
strip shade as one continuous surface.

Env: VIEWS=34,front,head,grid (any subset; "" for none), TAG=prefix, EXPORT=path.glb
"""
import sys, os, math, random, json, struct
sys.path.append(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from common import *
from mathutils import Matrix, Vector
import numpy as np

reset()
OUTD = os.path.join(OUT, "agent-cabinet")
os.makedirs(OUTD, exist_ok=True)

# ---------------------------------------------------------------- the code's data
TITLES = ["Linear Algebra", "Probability", "Discrete Structures", "Program Design"]
COLORS = ["#132257", "#f5f7fb", "#5b6b8c", "#c9a55a"]
PAGES_HEX = "#f2efe6"
NAVY, LILY = "#132257", "#f5f7fb"

# ---------------------------------------------------------------- dimensions (book-local, Blender)
L, D, T = 0.30, 0.22, 0.04          # length (x, along the spine), depth (y, spine -> fore-edge), thickness (z)
C_TH = 0.0028                       # cover board thickness
SQ = 0.003                          # squares: board overhang past the page block (head, tail, fore-edge)
R_E = 0.0005                        # edge round on the board ends and fore-edge
TG = 0.0013                         # cloth (+ spine lining) thickness over the joint and spine
YG0 = -0.0935                       # hinge groove starts here (board side)
WG = 0.0075                         # hinge groove width
DG = 0.0014                         # hinge groove depth
Y_RIDGE = YG0 - WG                  # spine shoulder ridge, -0.101
APEX_Y = -D / 2                     # front of the rounded spine, -0.11
ARC_ZE = T - 0.0012                 # rounded spine: top end height (bottom end mirrored)
ARC_YE = APEX_Y + 0.0045            # rounded spine: 4.5 mm of curvature (sagitta)
_half = ARC_ZE - T / 2
_h = ARC_YE - APEX_Y
R_ARC = (_h * _h + _half * _half) / (2 * _h)
ALPHA = math.asin(_half / R_ARC)
YC = APEX_Y + R_ARC                 # arc centre (y), at z = T / 2
PB_GAP = 0.0001                     # page block to board clearance
SP_GAP = 0.00025                    # page block to spine lining clearance


def nrm2(v):
    l = math.hypot(v[0], v[1])
    return (v[0] / l, v[1] / l)


def outward(t):
    """Outward normal for a contour walked fore-edge -> spine along the top (material on the left)."""
    return nrm2((t[1], -t[0]))


# ---------------------------------------------------------------- the case cross-section (y, z)
def build_profile():
    """Paired outer (O) / inner (I) points of the case cross-section, top board -> spine -> bottom board.
    Each pair spans the material thickness; normals nO (outward) and nI (into the book cavity)."""
    top = []
    for ph in (90, 60, 30, 0):                          # rounded fore-edge of the top board
        p = math.radians(ph)
        y = D / 2 - R_E + R_E * math.sin(p)
        top.append(dict(O=(y, T - R_E * (1 - math.cos(p))), I=(y, T - C_TH + R_E * (1 - math.cos(p))),
                        nO=(math.sin(p), math.cos(p)), nI=(math.sin(p), -math.cos(p)), kind="fore"))
    top.append(dict(O=(YG0, T), I=(YG0, T - C_TH), nO=(0.0, 1.0), nI=(0.0, -1.0), kind="board"))
    NG = 8                                              # hinge groove (french joint), board -> shoulder
    for k in range(1, NG + 1):
        t = k / NG
        y = YG0 - t * WG
        z = T - DG * (0.5 - 0.5 * math.cos(2 * math.pi * t))
        th = TG + (C_TH - TG) * (0.5 + 0.5 * math.cos(2 * math.pi * t)) if t <= 0.5 else TG
        top.append(dict(O=(y, z), I=(y, z - th), kind="groove"))
    # shoulder: ridge (tangent -y) rolls over into the rounded spine (tangent = arc tangent)
    P0, P3 = (Y_RIDGE, T), (ARC_YE, ARC_ZE)
    P1 = (Y_RIDGE - 0.0018, T)
    P2 = (ARC_YE + math.sin(ALPHA) * 0.0009, ARC_ZE + math.cos(ALPHA) * 0.0009)
    NS = 6
    for k in range(1, NS):
        t = k / NS
        b = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3]
        pt = tuple(sum(w * P[a] for w, P in zip(b, (P0, P1, P2, P3))) for a in range(2))
        top.append(dict(O=pt, kind="shoulder"))
    NA = 10                                             # rounded spine, top end -> apex
    for k in range(NA + 1):
        th = ALPHA * (1 - k / NA)
        top.append(dict(O=(YC - R_ARC * math.cos(th), T / 2 + R_ARC * math.sin(th)),
                        nO=(-math.cos(th), math.sin(th)), theta=th, kind="arc"))
    # numeric outer normals (groove, shoulder)
    for k, e in enumerate(top):
        if "nO" not in e:
            a, b = top[k - 1]["O"], top[k + 1]["O"]
            e["nO"] = outward((b[0] - a[0], b[1] - a[1]))
    # inner points by normal offset (shoulder, arc)
    for e in top:
        if "I" not in e:
            e["I"] = (e["O"][0] - e["nO"][0] * TG, e["O"][1] - e["nO"][1] * TG)
    # numeric inner normals (groove, shoulder); arc analytic
    for k, e in enumerate(top):
        if "nI" not in e:
            if e["kind"] == "arc":
                e["nI"] = (-e["nO"][0], -e["nO"][1])
            else:
                a, b = top[k - 1]["I"], top[k + 1]["I"]
                n = outward((b[0] - a[0], b[1] - a[1]))
                e["nI"] = (-n[0], -n[1])
    # mirror for the bottom half
    def mir(e):
        m = dict(kind=e["kind"])
        for key in ("O", "I", "nO", "nI"):
            y, z = e[key]
            m[key] = (y, T - z) if key in ("O", "I") else (y, -z)
        if "theta" in e:
            m["theta"] = -e["theta"]
        return m
    return top + [mir(e) for e in reversed(top[:-1])]


PROF = build_profile()
K = len(PROF)
ARC_IDX = [k for k, e in enumerate(PROF) if e["kind"] == "arc"]
KA, KB = ARC_IDX[0], ARC_IDX[-1]                       # spine strip = profile pairs KA..KB
assert abs(PROF[KA]["theta"] - ALPHA) < 1e-9 and abs(PROF[KB]["theta"] + ALPHA) < 1e-9

# rings along x: rounded head and tail edges (phi 90 = end face .. 0 = full profile)
PHIS = (90, 60, 30, 0)
RINGS = [(-(L / 2 - R_E + R_E * math.sin(math.radians(p))), p, -1) for p in PHIS] + \
        [((L / 2 - R_E + R_E * math.sin(math.radians(p))), p, 1) for p in reversed(PHIS)]
JS0, JS1 = 3, 4                                        # the full-profile rings bounding the spine strip
X_S0, X_S1 = RINGS[JS0][0], RINGS[JS1][0]


def ring_pt(e, j, which):
    x, ph, sgn = RINGS[j]
    p = math.radians(ph)
    O, I = Vector((0.0, *e["O"])), Vector((0.0, *e["I"]))
    u = (I - O).normalized()
    d = R_E * (1 - math.cos(p))
    P = O + u * d if which == "O" else I - u * d
    P.x = x
    n2 = e["nO"] if which == "O" else e["nI"]
    n = Vector((sgn * math.sin(p), n2[0] * math.cos(p), n2[1] * math.cos(p))).normalized()
    return P, n


# ---------------------------------------------------------------- mesh builder with explicit normals
class MB:
    def __init__(s, M):
        s.bm = bmesh.new()
        s.vn, s.uv, s.flat = [], {}, []
        s.M, s.R = M, M.to_3x3()

    def v(s, co, n=None, uv=None):
        vert = s.bm.verts.new(s.M @ Vector(co))
        s.vn.append((s.R @ Vector(n)).normalized() if n is not None else None)
        if uv is not None:
            s.uv[len(s.vn) - 1] = uv
        return vert

    def f(s, vs, mat=0, flat=False, out=None):
        """Face, wound so its normal agrees with the analytic vertex normals (or with `out` if flat)."""
        face = s.bm.faces.new(vs)
        face.material_index = mat
        face.normal_update()
        if out is None:
            want = Vector()
            for v in vs:
                want += s.vn[v.index]
        else:
            want = s.R @ Vector(out)
        if face.normal.dot(want) < 0:
            face.normal_flip()
        s.flat.append(flat)
        return face

    def obj(s, name, mats):
        me = bpy.data.meshes.new(name)
        s.bm.to_mesh(me)
        s.bm.free()
        for m in mats:
            me.materials.append(m)
        loops = []
        for p in me.polygons:
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index
                loops.append(tuple(p.normal) if s.flat[p.index] else tuple(s.vn[vi]))
        for p in me.polygons:
            p.use_smooth = True
        me.normals_split_custom_set(loops)
        if s.uv:
            uvl = me.uv_layers.new(name="UVMap")
            for l in me.loops:
                uvl.data[l.index].uv = s.uv[l.vertex_index]
        ob = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(ob)
        return ob


def new_vert(mb, co, n=None, uv=None):
    v = mb.v(co, n, uv)
    mb.bm.verts.index_update()
    return v


def build_case(mb):
    Ov = [[None] * K for _ in RINGS]
    Iv = [[None] * K for _ in RINGS]
    for j in range(len(RINGS)):
        for k, e in enumerate(PROF):
            P, n = ring_pt(e, j, "O")
            Ov[j][k] = mb.v(P, n)
            P, n = ring_pt(e, j, "I")
            Iv[j][k] = mb.v(P, n)
    mb.bm.verts.index_update()
    nr = len(RINGS)
    for j in range(nr - 1):
        for k in range(K - 1):
            if not (j == JS0 and KA <= k < KB):          # the spine strip is its own mesh
                mb.f([Ov[j][k], Ov[j][k + 1], Ov[j + 1][k + 1], Ov[j + 1][k]])
            mb.f([Iv[j][k], Iv[j + 1][k], Iv[j + 1][k + 1], Iv[j][k + 1]])
    for j in (0, nr - 1):                                # head and tail end faces of the case
        for k in range(K - 1):
            mb.f([Ov[j][k], Iv[j][k], Iv[j][k + 1], Ov[j][k + 1]])
    for k in (0, K - 1):                                 # fore-edges of the two boards
        for j in range(nr - 1):
            mb.f([Ov[j][k], Ov[j + 1][k], Iv[j + 1][k], Iv[j][k]])


def build_spine(mb):
    rows = []
    for j, u in ((JS0, 0.0), (JS1, 1.0)):
        row = []
        for k in range(KA, KB + 1):
            e = PROF[k]
            P, n = ring_pt(e, j, "O")
            row.append(mb.v(P, n, (u, 0.5 + e["theta"] / (2 * ALPHA))))
        rows.append(row)
    mb.bm.verts.index_update()
    for k in range(len(rows[0]) - 1):
        mb.f([rows[0][k], rows[0][k + 1], rows[1][k + 1], rows[1][k]])
    return rows


def build_pages(mb, seed):
    """Page block: rings stacked in z, with fine V-grooves on head, tail and fore-edge (page edges).
    Spine side follows the rounded spine lining; the fore-edge is slightly concave (rounded-back book)."""
    zb, zt = C_TH + PB_GAP, T - C_TH - PB_GAP
    hz = (zt - zb) / 2
    Ri = R_ARC - TG
    XP = L / 2 - SQ
    KC = 0.0018                                          # fore-edge concavity at mid-height

    def yf(z):
        return YC - math.sqrt(Ri * Ri - (z - T / 2) ** 2) + SP_GAP

    def yb(z):
        return D / 2 - SQ - KC * (1 - ((z - T / 2) / hz) ** 2)

    rng = random.Random(seed)
    ch = 0.00035
    levels = [(zb, ch), (zb + ch, 0.0)]
    NGR = 18
    for g in range(1, NGR):
        zc = zb + (zt - zb) * (g + rng.uniform(-0.3, 0.3)) / NGR
        dep = rng.uniform(0.00010, 0.00026)
        w = 0.00015
        levels += [(zc - w, 0.0), (zc, dep), (zc + w, 0.0)]
    levels += [(zt - ch, 0.0), (zt, ch)]
    ringsv = []
    for z, ins in levels:
        x = XP - ins
        pts = [(-x, yf(z), z), (x, yf(z), z), (x, yb(z) - ins, z), (-x, yb(z) - ins, z)]
        ringsv.append([mb.v(p) for p in pts])
    mb.bm.verts.index_update()
    cen = (0.0, (yf(T / 2) + yb(T / 2)) / 2, T / 2)
    def outdir(vs):
        c = sum((mb.M.inverted() @ v.co for v in vs), Vector()) / len(vs)
        return tuple(c - Vector(cen))
    for a, b in zip(ringsv, ringsv[1:]):
        for i in range(4):
            vs = [a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]]
            # outward direction for flat faces: from the block centre, horizontal
            d = Vector(outdir(vs))
            d.z = 0
            mb.f(vs, mat=1, flat=True, out=tuple(d))
    mb.f(list(ringsv[0]), mat=1, flat=True, out=(0, 0, -1))
    mb.f(list(ringsv[-1]), mat=1, flat=True, out=(0, 0, 1))


# ---------------------------------------------------------------- build the four books
cover_m, spine_m = [], []
pages_m = material("Pages", srgb(PAGES_HEX), 0.0, 0.85)
for i, col in enumerate(COLORS):
    cover_m.append(material(f"Cover{i}", srgb(col), 0.0, 0.55))
    spine_m.append(material(f"Spine{i}", srgb(col), 0.0, 0.55))
for m in cover_m + spine_m + [pages_m]:
    m.use_backface_culling = True

books, spines = [], []
for i in range(4):
    M = Matrix.Translation((0, 0, T * i)) @ Matrix.Rotation(0.06 * i - 0.08, 4, "Z")
    mb = MB(M)
    build_case(mb)
    build_pages(mb, 11 + i)
    books.append(mb.obj(f"Book{i}", [cover_m[i], pages_m]))
    mb = MB(M)
    build_spine(mb)
    spines.append(mb.obj(f"Spine{i}", [spine_m[i]]))

print(f"profile pairs K={K}, spine strip pairs {KA}..{KB}, R_ARC={R_ARC:.5f} m, alpha={math.degrees(ALPHA):.2f} deg")
print(f"spine strip x range {X_S0:+.4f}..{X_S1:+.4f}; arc length {2 * ALPHA * R_ARC * 1000:.2f} mm")
print("triangles:", tri_count())
for o in books + spines:
    o.data.calc_loop_triangles()
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    lo = [min(v[a] for v in bb) for a in range(3)]
    hi = [max(v[a] for v in bb) for a in range(3)]
    print(f"  {o.name:7s} {len(o.data.loop_triangles):5d} tris mats={[m.name for m in o.data.materials]} "
          f"blender bbox ({lo[0]:+.4f},{lo[1]:+.4f},{lo[2]:+.4f})..({hi[0]:+.4f},{hi[1]:+.4f},{hi[2]:+.4f})")


def three(v):
    return (v[0], v[2], -v[1])


# spine UV corners (Blender and three.js coordinates)
for o in spines:
    me = o.data
    uvl = me.uv_layers["UVMap"]
    corners = {}
    for l in me.loops:
        uv = tuple(round(c, 4) for c in uvl.data[l.index].uv)
        corners[uv] = me.vertices[l.vertex_index].co.copy()
    print(f"{o.name} UV corners:")
    for uv in ((0.0, 1.0), (1.0, 1.0), (0.0, 0.0), (1.0, 0.0), (0.0, 0.5)):
        c = corners[uv]
        t = three(c)
        print(f"   uv {uv}  blender ({c.x:+.4f},{c.y:+.4f},{c.z:+.4f})  three ({t[0]:+.4f},{t[1]:+.4f},{t[2]:+.4f})")

# per-book local envelope check (undo the book transform)
for i, o in enumerate(books):
    Mi = (Matrix.Translation((0, 0, T * i)) @ Matrix.Rotation(0.06 * i - 0.08, 4, "Z")).inverted()
    vs = [Mi @ v.co for v in o.data.vertices] + [Mi @ v.co for v in spines[i].data.vertices]
    lo = [min(v[a] for v in vs) for a in range(3)]
    hi = [max(v[a] for v in vs) for a in range(3)]
    print(f"Book{i}+Spine{i} local envelope x {lo[0]:+.4f}..{hi[0]:+.4f}  y {lo[1]:+.4f}..{hi[1]:+.4f}  z {lo[2]:+.4f}..{hi[2]:+.4f}")


# ---------------------------------------------------------------- preview images (removed before export)
FONT = {
    "A": "01110 10001 10001 11111 10001 10001 10001", "B": "11110 10001 10001 11110 10001 10001 11110",
    "C": "01110 10001 10000 10000 10000 10001 01110", "D": "11110 10001 10001 10001 10001 10001 11110",
    "E": "11111 10000 10000 11110 10000 10000 11111", "G": "01110 10001 10000 10111 10001 10001 01111",
    "I": "11111 00100 00100 00100 00100 00100 11111", "L": "10000 10000 10000 10000 10000 10000 11111",
    "M": "10001 11011 10101 10101 10001 10001 10001", "N": "10001 11001 10101 10011 10001 10001 10001",
    "O": "01110 10001 10001 10001 10001 10001 01110", "P": "11110 10001 10001 11110 10000 10000 10000",
    "R": "11110 10001 10001 11110 10100 10010 10001", "S": "01111 10000 10000 01110 00001 00001 11110",
    "T": "11111 00100 00100 00100 00100 00100 00100", "U": "10001 10001 10001 10001 10001 10001 01110",
    "Y": "10001 10001 01010 00100 00100 00100 00100",
}


def hexf(h):
    return [int(h[k:k + 2], 16) / 255 for k in (1, 3, 5)]


def title_image(i):
    """Mimics the site's 512x64 spine canvas (bold caps from x=24, vertically centred)."""
    W, H = 512, 64
    bg = COLORS[i]
    fg = NAVY if bg in (LILY, "#c9a55a") else LILY
    a = np.zeros((H, W, 4), np.float32)
    a[..., 3] = 1
    a[..., :3] = hexf(bg)
    x0, s = 24, 3
    top = H // 2 + 1 - 10
    for ch in TITLES[i].upper():
        if ch in FONT:
            rows = FONT[ch].split()
            for r, row in enumerate(rows):
                for c, bit in enumerate(row):
                    if bit == "1":
                        a[top + r * s: top + r * s + s, x0 + c * s: x0 + c * s + s + 1, :3] = hexf(fg)
        x0 += 6 * s + 1
    img = bpy.data.images.new(f"Title{i}", W, H, alpha=True)
    img.pixels.foreach_set(a[::-1].ravel())           # canvas row 0 (top) -> Blender's top row
    return img


def hook(img_for):
    added = []
    for i, m in enumerate(spine_m):
        nt = m.node_tree
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img_for(i)
        tex.interpolation = "Linear"
        nt.links.new(tex.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])
        added.append((m, tex))
    return added


def unhook(added):
    for m, tex in added:
        img = tex.image
        m.node_tree.nodes.remove(tex)
        if img and img.users == 0:
            bpy.data.images.remove(img)
        m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = \
            (*srgb(COLORS[spine_m.index(m)]), 1.0)


grid = None
def grid_img(i):
    global grid
    if grid is None:
        grid = bpy.data.images.new("Grid", 1024, 1024)
        grid.generated_type = "COLOR_GRID"
    return grid


tag = os.environ.get("TAG", "textbooks")
views = [v for v in os.environ.get("VIEWS", "34,front,head,grid").split(",") if v]
top_c = Vector((0, 0, 0.12))
presets = {
    "34": dict(elev=24, azim=32),
    "front": dict(elev=2, azim=0),
    "head": dict(elev=22, azim=62, dist_scale=0.42, target=Vector((0.13, -0.06, 0.135))),
    "spine": dict(elev=14, azim=18, dist_scale=0.32, target=Vector((-0.09, -0.11, 0.145))),
    "fore": dict(elev=18, azim=200, dist_scale=0.42, target=Vector((-0.12, 0.11, 0.12))),
    "back": dict(elev=20, azim=150),
    "grid": dict(elev=2, azim=0),
}
paths = []
if views:
    added = hook(title_image)
    for v in views:
        if v == "grid":
            continue
        p = os.path.join(OUTD, f"{tag}_{v}.png")
        preview(p, **presets[v])
        paths.append(p)
    unhook(added)
    if "grid" in views:
        added = hook(grid_img)
        p = os.path.join(OUTD, f"{tag}_grid.png")
        preview(p, **presets["grid"])
        paths.append(p)
        unhook(added)
    for img in list(bpy.data.images):
        if img.users == 0:
            bpy.data.images.remove(img)
for p in paths:
    print("preview", p)

# ---------------------------------------------------------------- export + verify
EXPORT = os.environ.get("EXPORT")
if EXPORT:
    for m in spine_m + cover_m + [pages_m]:
        assert not any(n.type == "TEX_IMAGE" for n in m.node_tree.nodes), m.name
    print("images left in file:", [im.name for im in bpy.data.images])
    export_glb(EXPORT, texcoords=True)
    size = os.path.getsize(EXPORT)
    # read the GLB JSON chunk
    with open(EXPORT, "rb") as fh:
        data = fh.read()
    jl = struct.unpack_from("<I", data, 12)[0]
    gj = json.loads(data[20:20 + jl])
    print("glTF extensionsUsed:", gj.get("extensionsUsed"), "required:", gj.get("extensionsRequired"))
    for n in gj["nodes"]:
        print("  node", n.get("name"), {k: v for k, v in n.items() if k in ("translation", "rotation", "scale", "matrix")})
    for mt in gj["materials"]:
        pbr = mt.get("pbrMetallicRoughness", {})
        print("  material", mt["name"], [round(c, 4) for c in pbr.get("baseColorFactor", [])],
              "metal", pbr.get("metallicFactor"), "rough", pbr.get("roughnessFactor"), "doubleSided", mt.get("doubleSided", False))
    for me_ in gj["meshes"]:
        for pr in me_["primitives"]:
            att = {k: (gj["accessors"][a]["componentType"], gj["accessors"][a].get("normalized", False)) for k, a in pr["attributes"].items()}
            print("  mesh", me_["name"], "attrs", att)
    # re-import into an empty scene
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try:
        bpy.ops.import_scene.gltf(filepath=EXPORT)
        total = 0
        print("re-import (three.js coordinates, GLB-local):")
        for o in sorted(bpy.context.scene.objects, key=lambda o: o.name):
            if o.type != "MESH":
                continue
            me = o.data
            me.calc_loop_triangles()
            total += len(me.loop_triangles)
            ws = [three(o.matrix_world @ v.co) for v in me.vertices]
            lo = [min(v[a] for v in ws) for a in range(3)]
            hi = [max(v[a] for v in ws) for a in range(3)]
            loc = three(o.matrix_world.translation)
            print(f"  {o.name:7s} loc ({loc[0]:+.3f},{loc[1]:+.3f},{loc[2]:+.3f})  bbox x {lo[0]:+.4f}..{hi[0]:+.4f}  "
                  f"y {lo[1]:+.4f}..{hi[1]:+.4f}  z {lo[2]:+.4f}..{hi[2]:+.4f}  {len(me.loop_triangles)} tris  "
                  f"mats {[m.name for m in me.materials]}  uv {len(me.uv_layers)}")
            if o.name.startswith("Spine"):
                uvl = me.uv_layers.active
                for l in me.loops:
                    uv = tuple(round(c, 3) for c in uvl.data[l.index].uv)
                    if uv in ((0.0, 1.0), (1.0, 0.0)):
                        c = three(o.matrix_world @ me.vertices[l.vertex_index].co)
                        print(f"      reimported uv {uv} at three ({c[0]:+.4f},{c[1]:+.4f},{c[2]:+.4f})")
        print(f"re-import total triangles {total}, file size {size} bytes")
    except Exception as ex:
        print("re-import failed:", ex)
