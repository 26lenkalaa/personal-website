"""Modern match ball: 20 thermally bonded panels with S-curved (propeller) edges.

Unit radius, origin at the centre, Z-up in Blender (exported Y-up), like ball.py.
Each panel is an icosahedron face whose three edges are replaced by point-symmetric
S-curves, so the panels pinwheel around every corner. The panel mesh is built as
rings that follow the panel outline, so the recessed seam, the navy swoosh and the
gold pinstripe all have clean edges in geometry (no colour texture). A small tiled
normal map adds the dimpled micro-texture.

Env: EXPORT=path.glb to export, PREVIEW=path.png for the preview, M=samples per edge.
"""
import sys, os
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from common import *
import numpy as np

reset()
M = int(os.environ.get("M", "16"))  # boundary samples per panel edge
AMP = 0.085                         # sideways swing of the S-curve edges
DEPTH = 0.013                       # seam groove depth (ball radius 1)
DIMPLE = 0.03                       # dimple spacing

# ---- icosahedron, faces wound counter-clockwise seen from outside ----
t = (1 + 5 ** 0.5) / 2
V = np.array([(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t),
              (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)], float)
V /= np.linalg.norm(V, axis=1, keepdims=True)
F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2),
     (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5),
     (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
for i, (a, b, c) in enumerate(F):
    if np.dot(np.cross(V[b] - V[a], V[c] - V[a]), V[a] + V[b] + V[c]) < 0:
        F[i] = (a, c, b)

def unit(x):
    return x / np.linalg.norm(x, axis=-1, keepdims=True)

def slerp(a, b, s):
    om = np.arccos(np.clip(np.dot(a, b), -1, 1))
    s = np.asarray(s)[..., None]
    return (np.sin((1 - s) * om) * a + np.sin(s * om) * b) / np.sin(om)

def s_edge(a, b, s):
    """S-curve from a to b. Symmetric under the half-turn about the edge midpoint,
    so both panels sharing an edge trace exactly the same curve."""
    n = unit(np.cross(a, b))
    return unit(slerp(a, b, s) + AMP * np.sin(2 * np.pi * np.asarray(s))[..., None] * n)

def arc_toward(p, c, d):
    """Walk an arc length d from p toward c (rows)."""
    om = np.arccos(np.clip(np.sum(p * c, axis=1), -1, 1))
    f = np.clip(d / om, 0, 1)[:, None]
    o = om[:, None]
    return (np.sin((1 - f) * o) * p + np.sin(f * o) * c) / np.sin(o)

def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)

# groove profile by distance from the seam line; panels dome very slightly
def radius(d):
    h = np.interp(d, [0.0, 0.007, 0.016, 0.03], [1.0, 0.88, 0.45, 0.0])
    return 1.0 - DEPTH * h - 0.0035 * (1 - smooth(d / 0.2))

s = np.arange(M) / M
def swoosh(s):
    """Comet-shaped thickness along one edge: fast rise, long taper (0..1)."""
    f = s ** 0.7 * (1 - s) ** 2.2
    return f / f.max()

white = material("Ball white", srgb("#f6f7f9"), 0.0, 0.28)
navy = material("Ball navy", srgb("#132257"), 0.0, 0.32)
gold = material("Ball gold", srgb("#c9a55a"), 0.35, 0.34)
seam = material("Ball seam", srgb("#d9dce2"), 0.0, 0.78)

# ---- dimple normal map: hex lattice of shallow cups, tileable ----
TEX = 128
COLS, ROWS = 8, 8  # dimples per tile (rows even so the offset rows tile)
W, H = COLS * DIMPLE, ROWS * DIMPLE * 3 ** 0.5 / 2
yy, xx = np.mgrid[0:TEX, 0:TEX]
px = (xx + 0.5) / TEX * W
py = (yy + 0.5) / TEX * H
hgt = np.zeros((TEX, TEX))
rr = DIMPLE * 0.42
for r in range(-1, ROWS + 1):
    for c in range(-1, COLS + 2):
        cx = (c + 0.5 * (r % 2)) * DIMPLE
        cy = (r + 0.5) * DIMPLE * 3 ** 0.5 / 2
        q = ((px - cx) ** 2 + (py - cy) ** 2) / rr ** 2
        hgt -= np.where(q < 1, (1 - q) ** 2, 0)
gy, gx = np.gradient(hgt, H / TEX, W / TEX)
k = 0.0012  # cup depth in ball units: subtle
nrm = unit(np.stack([-gx * k, -gy * k, np.ones_like(hgt)], -1))
img = bpy.data.images.new("Ball dimples", TEX, TEX, alpha=False)
img.colorspace_settings.name = "Non-Color"
pix = np.concatenate([nrm * 0.5 + 0.5, np.ones((TEX, TEX, 1))], -1)
img.pixels.foreach_set(pix.astype(np.float32).ravel())
img.file_format = "PNG"
img.pack()

def add_dimples(m, strength=0.35):
    nt = m.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.extension = "REPEAT"
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = strength
    nt.links.new(tex.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], nt.nodes["Principled BSDF"].inputs["Normal"])

for m in (white, navy, gold):
    add_dimples(m)

# ---- build the panels ----
bm = bmesh.new()
uv = bm.loops.layers.uv.new("UVMap")
MAT = {"white": 0, "navy": 1, "gold": 2, "seam": 3}
boundary = []
for a, b, c in F:
    A, B, Cv = V[a], V[b], V[c]
    P = np.concatenate([s_edge(A, B, s), s_edge(B, Cv, s), s_edge(Cv, A, s)])
    C = unit(A + B + Cv)
    L = np.arccos(np.clip(P @ C, -1, 1))      # arc from outline to centre, per sample
    w = 0.15 * np.tile(swoosh(s), 3)          # navy swoosh, one per edge
    g = 0.036 * np.tile(swoosh(s) ** 0.5, 3)  # gold pinstripe on its inner edge
    g = np.where(w > 1e-6, g, 0.0)
    m0 = 0.05                                 # white margin between seam and swoosh
    din = m0 + w + g
    ring_d = [np.zeros_like(L), np.full_like(L, 0.007), np.full_like(L, 0.016), np.full_like(L, 0.03),
              np.full_like(L, m0), m0 + w, din, din + (L - din) * 0.4, din + (L - din) * 0.72]
    ring_mat = ["seam", "seam", "white", "white", "navy", "gold", "white", "white", "white"]
    e1 = unit(np.cross(C, [0.0, 0.0, 1.0]) if abs(C[2]) < 0.9 else np.cross(C, [1.0, 0.0, 0.0]))
    e2 = np.cross(C, e1)
    def mk(pts, d):
        out = []
        for p, dd in zip(pts, d):
            out.append(bm.verts.new((p * radius(dd)).tolist()))
        return out
    rings = [mk(arc_toward(P, np.tile(C, (len(P), 1)), d), d) for d in ring_d]
    boundary += rings[0]
    centre = bm.verts.new((C * radius(np.array(1.0))).tolist())
    def uvof(v):
        p = np.array(v.co[:])
        return (np.dot(p, e1) / W, np.dot(p, e2) / H)
    def face(vs, mat):
        f = bm.faces.new(vs)
        f.material_index = MAT[mat]
        for lp in f.loops:
            lp[uv].uv = uvof(lp.vert)
    n = len(P)
    for k in range(len(rings) - 1):
        for j in range(n):
            j2 = (j + 1) % n
            face([rings[k][j], rings[k][j2], rings[k + 1][j2], rings[k + 1][j]], ring_mat[k])
    for j in range(n):
        face([rings[-1][j], rings[-1][(j + 1) % n], centre], "white")

bmesh.ops.remove_doubles(bm, verts=boundary, dist=1e-5)
bmesh.ops.triangulate(bm, faces=bm.faces[:])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
ball = obj_from_bmesh(bm, "Ball", None)
for m in (white, navy, gold, seam):
    ball.data.materials.append(m)
print("triangles:", tri_count())
if os.environ.get("PREVIEW"):
    preview(os.environ["PREVIEW"], size=int(os.environ.get("SIZE", "480")), elev=18, azim=25)
if os.environ.get("EXPORT"):
    export_glb(os.environ["EXPORT"], texcoords=True)
