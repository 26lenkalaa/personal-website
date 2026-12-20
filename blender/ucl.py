import sys, os, math
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from common import *
from mathutils import Vector

reset()
silver = SILVER()
HEIGHT = float(os.environ.get("HEIGHT", "0.32"))  # final size in the room

# body, modelled 1 unit tall: foot, stem with a knop, then the urn flaring to the rim
body = [
    (0.0, 0.0), (0.15, 0.0), (0.153, 0.012), (0.146, 0.03), (0.128, 0.046), (0.118, 0.06), (0.104, 0.074),
    (0.08, 0.1), (0.06, 0.14), (0.048, 0.18), (0.046, 0.205),
    (0.06, 0.218), (0.067, 0.232), (0.06, 0.246), (0.046, 0.262),
    (0.046, 0.29), (0.056, 0.33), (0.078, 0.4), (0.104, 0.49), (0.13, 0.58), (0.152, 0.67), (0.17, 0.76),
    (0.182, 0.84), (0.186, 0.9), (0.192, 0.95), (0.206, 0.985), (0.214, 1.0),
    (0.204, 1.0), (0.18, 0.975), (0.15, 0.95), (0.0, 0.93),
]
lathe(body, "Body", silver, segments=72)

# the "big ears": one broad band each side, from the rim out wide and back to the foot of the body
def catmull(pts, n=12):
    out = []
    P = [pts[0]] + pts + [pts[-1]]
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = (Vector(P[j]) for j in (i - 1, i, i + 1, i + 2))
        for k in range(n):
            t = k / n
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(Vector(pts[-1]))
    return out

outer = [(0.2, 0.975), (0.27, 0.995), (0.345, 0.965), (0.395, 0.87), (0.408, 0.74), (0.385, 0.6), (0.33, 0.47), (0.24, 0.37), (0.14, 0.31), (0.07, 0.29)]
inner = [(0.075, 0.33), (0.15, 0.37), (0.235, 0.45), (0.295, 0.56), (0.322, 0.68), (0.318, 0.8), (0.285, 0.885), (0.235, 0.925), (0.19, 0.93)]
loop = catmull(outer) + catmull(inner)
for side in (1, -1):
    cu = bpy.data.curves.new(f"Ear{side}", "CURVE")
    cu.dimensions = "2D"
    cu.fill_mode = "BOTH"
    cu.extrude = 0.011
    cu.bevel_depth = 0.006
    cu.bevel_resolution = 3
    sp = cu.splines.new("POLY")
    sp.points.add(len(loop) - 1)
    for p, v in zip(sp.points, loop):
        p.co = (side * v.x, v.y, 0, 1)
    sp.use_cyclic_u = True
    ob = bpy.data.objects.new(f"Ear{side}", cu)
    bpy.context.collection.objects.link(ob)
    ob.rotation_euler = (math.pi / 2, 0, 0)
    ob.data.materials.append(silver)
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.convert(target="MESH")
    for poly in ob.data.polygons:
        poly.use_smooth = True

# scale the whole trophy to its size in the room
for o in bpy.context.scene.objects:
    if o.type == "MESH":
        o.scale = (HEIGHT, HEIGHT, HEIGHT)
        o.location = (o.location.x * HEIGHT, o.location.y * HEIGHT, o.location.z * HEIGHT)
bpy.context.view_layer.update()
print("triangles:", tri_count())
tag = os.environ.get("TAG", "ucl")
preview(os.path.join(OUT, f"{tag}.png"), elev=8, azim=12)
if os.environ.get("EXPORT"):
    export_glb(os.environ["EXPORT"])
