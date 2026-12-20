import sys, os
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from common import *
import numpy as np, random

SUBDIV = int(os.environ.get("SUBDIV", "6"))
reset()
R = 0.115  # 23cm ball, like the real trophy

# --- the panel layout of a classic ball: a truncated icosahedron's face planes
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
bmesh.ops.bevel(bm, geom=list(bm.verts), offset=100 / 3, offset_type="PERCENT", affect="VERTICES", segments=1)
bm.faces.ensure_lookup_table()
N = np.array([f.normal.normalized()[:] for f in bm.faces])
Hd = np.array([f.normal.normalized().dot(f.calc_center_median()) for f in bm.faces])
print("panels:", len(bm.faces))
bm.free()

# --- the ball: panels inset so edge loops run along every seam, then smoothed
# and rounded onto a sphere, and the seams pressed in
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
bmesh.ops.bevel(bm, geom=list(bm.verts), offset=100 / 3, offset_type="PERCENT", affect="VERTICES", segments=1)
bmesh.ops.inset_individual(bm, faces=list(bm.faces), thickness=0.035, depth=0.0)
bmesh.ops.inset_individual(bm, faces=[f for f in bm.faces if len(f.verts) > 4], thickness=0.03, depth=0.0)
tmp = obj_from_bmesh(bm, "BallTmp", None)
sub = tmp.modifiers.new("Sub", "SUBSURF")
sub.levels = sub.render_levels = int(os.environ.get("LEVEL", "3"))
apply_modifiers(tmp)
bm = bmesh.new()
bm.from_mesh(tmp.data)
bpy.data.objects.remove(tmp)
co = np.array([v.co[:] for v in bm.verts])
d = co / np.linalg.norm(co, axis=1, keepdims=True)
dots = d @ N.T
t = np.where(dots > 1e-9, Hd[None, :] / np.maximum(dots, 1e-9), np.inf)
ts = np.sort(t, axis=1)
gap = (ts[:, 1] - ts[:, 0]) / ts[:, 0]
W = float(os.environ.get("GROOVE_W", "0.03"))
DEPTH = float(os.environ.get("GROOVE_D", "0.012"))
x = np.clip(gap / W, 0, 1)
groove = DEPTH * (1 - x * x * (3 - 2 * x))
dome = 0.004 * np.clip(gap / 0.15, 0, 1)
r = R * (1 - groove + dome)
for v, dv, rv in zip(bm.verts, d, r):
    v.co = (dv * rv).tolist()
ball = obj_from_bmesh(bm, "Ball", GOLD())

# --- pyrite: intergrown cubic crystals
random.seed(7)
pyr = material("Pyrite", srgb("#a8955e"), 1.0, 0.4)
cubes = []
specs = [  # (x, y, z, edge, rot): a chunky intergrown mass, widest at the bottom
    (0.0, 0.0, 0.03, 0.09, 0.0),
    (0.04, -0.028, 0.024, 0.06, 0.35),
    (-0.042, 0.016, 0.022, 0.058, -0.25),
    (0.016, 0.044, 0.026, 0.062, 0.6),
    (-0.024, -0.04, 0.02, 0.052, 0.9),
    (0.046, 0.03, 0.018, 0.044, 0.15),
    (-0.05, -0.016, 0.016, 0.04, 0.5),
    (0.01, -0.012, 0.062, 0.06, 0.78),
    (-0.018, 0.02, 0.058, 0.05, 0.3),
    (0.024, 0.016, 0.07, 0.04, 1.1),
]
for i, (x0, y0, z0, e, rot) in enumerate(specs):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=e)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__("mathutils").Matrix.Rotation(rot, 3, "Z"))
    tilt = __import__("mathutils").Matrix.Rotation(random.uniform(-0.12, 0.12), 3, "X")
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=tilt)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(x0, y0, z0 + 0.012))
    ob = obj_from_bmesh(bm, f"Pyrite{i}", pyr, smooth=False)
    bev = ob.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.0018
    bev.segments = 2
    cubes.append(ob)

# --- brass plate underneath
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1.0)
bmesh.ops.scale(bm, vec=(0.16, 0.16, 0.012), verts=bm.verts)
bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 0.006))
plate = obj_from_bmesh(bm, "Plate", GOLD(), smooth=False)
pb = plate.modifiers.new("Bevel", "BEVEL")
pb.width = 0.002
pb.segments = 3

# the ball rests in the crystals
top = 0.012 + 0.07 + 0.02
ball.location = (0, 0, top + R - 0.012)
ball.rotation_euler = (0.35, 0.2, 0.5)

for ob in cubes + [plate]:
    apply_modifiers(ob)
print("triangles:", tri_count())
tag = os.environ.get("TAG", "ballon")
if os.environ.get("RENDER", "1") == "1":
    preview(os.path.join(OUT, f"{tag}.png"), elev=10, azim=28)
if os.environ.get("EXPORT"):
    export_glb(os.environ["EXPORT"])
