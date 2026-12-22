import sys, os, math
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from common import *
from mathutils import Vector

reset()
silver = SILVER()
HEIGHT = float(os.environ.get("HEIGHT", "0.32"))  # final size in the room

# body, modelled 1 unit tall, as the real trophy: a round stepped foot, a short
# stem with a knop, then a tall slender vase whose sides open steadily to the rim
body = [
    (0.0, 0.0), (0.13, 0.0), (0.132, 0.012), (0.126, 0.024), (0.108, 0.03), (0.105, 0.045), (0.09, 0.055),
    (0.07, 0.07), (0.055, 0.1), (0.045, 0.14), (0.042, 0.17),
    (0.054, 0.18), (0.058, 0.19), (0.05, 0.2), (0.042, 0.212),
    (0.046, 0.24), (0.058, 0.29), (0.075, 0.38), (0.093, 0.48), (0.108, 0.58), (0.12, 0.68), (0.128, 0.77),
    (0.132, 0.84), (0.133, 0.9), (0.138, 0.94), (0.144, 0.975), (0.15, 0.995), (0.153, 1.0),
    (0.145, 1.0), (0.13, 0.98), (0.11, 0.96), (0.0, 0.95),
]
lathe(body, "Body", silver, segments=72)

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

# the "big ears": broad flat bands springing from the rim, rising in a shoulder
# just above it, swinging out to about twice the body's width and sweeping
# down in one long curve to the foot of the vase, just above the stem
outer = [(0.14, 0.99), (0.21, 1.04), (0.28, 1.035), (0.335, 0.985), (0.362, 0.9), (0.365, 0.79), (0.335, 0.65), (0.275, 0.51), (0.19, 0.39), (0.11, 0.305), (0.05, 0.265)]
inner = [(0.06, 0.305), (0.13, 0.365), (0.2, 0.46), (0.252, 0.57), (0.282, 0.69), (0.29, 0.8), (0.272, 0.9), (0.225, 0.952), (0.17, 0.958), (0.135, 0.945)]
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
