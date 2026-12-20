import sys, os
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from common import *
import numpy as np

reset()
R = 1.0  # unit ball; the site scales it

bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
bmesh.ops.bevel(bm, geom=list(bm.verts), offset=100 / 3, offset_type="PERCENT", affect="VERTICES", segments=1)
bm.faces.ensure_lookup_table()
N = np.array([f.normal.normalized()[:] for f in bm.faces])
Hd = np.array([f.normal.normalized().dot(f.calc_center_median()) for f in bm.faces])
penta = np.array([len(f.verts) == 5 for f in bm.faces])
bmesh.ops.inset_individual(bm, faces=list(bm.faces), thickness=0.035, depth=0.0)
bmesh.ops.inset_individual(bm, faces=[f for f in bm.faces if len(f.verts) > 4], thickness=0.03, depth=0.0)
tmp = obj_from_bmesh(bm, "Tmp", None)
sub = tmp.modifiers.new("Sub", "SUBSURF")
sub.levels = sub.render_levels = int(os.environ.get("LEVEL", "2"))
apply_modifiers(tmp)
bm = bmesh.new()
bm.from_mesh(tmp.data)
bpy.data.objects.remove(tmp)

def nearest(d):
    dots = d @ N.T
    t = np.where(dots > 1e-9, Hd[None, :] / np.maximum(dots, 1e-9), np.inf)
    o = np.argsort(t, axis=1)
    ts = np.take_along_axis(t, o, axis=1)
    return o[:, 0], (ts[:, 1] - ts[:, 0]) / ts[:, 0]

co = np.array([v.co[:] for v in bm.verts])
d = co / np.linalg.norm(co, axis=1, keepdims=True)
_, gap = nearest(d)
x = np.clip(gap / 0.03, 0, 1)
r = R * (1 - 0.012 * (1 - x * x * (3 - 2 * x)) + 0.004 * np.clip(gap / 0.15, 0, 1))
for v, dv, rv in zip(bm.verts, d, r):
    v.co = (dv * rv).tolist()

# navy pentagons, white hexagons, by which panel each face sits in
white = material("Ball white", srgb("#f5f7fb"), 0.0, 0.42)
navy = material("Ball navy", srgb("#132257"), 0.0, 0.45)
fc = np.array([f.calc_center_median()[:] for f in bm.faces])
idx, _ = nearest(fc / np.linalg.norm(fc, axis=1, keepdims=True))
for f, i in zip(bm.faces, idx):
    f.material_index = 1 if penta[i] else 0
ball = obj_from_bmesh(bm, "Ball", None)
ball.data.materials.append(white)
ball.data.materials.append(navy)
print("triangles:", tri_count())
preview(os.path.join(OUT, "ball.png"), elev=15, azim=20)
if os.environ.get("EXPORT"):
    export_glb(os.environ["EXPORT"])
