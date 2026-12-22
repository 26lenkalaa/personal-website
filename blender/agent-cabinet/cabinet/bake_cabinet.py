"""Re-bake the trophy cabinet's light map alone, after a change to its model (cabinet.py).

It runs blender/bake_room.py itself (same lights, LOOK and stored scale, so the new map matches the other
props' maps on the site), on a room export (room.glb, see blender/README.md) with three changes:
- the cabinet in the export is swapped for the new model (CABINET_GLB), at the same place in the room;
- whatever stands in the cabinet (the project trophies, which lift out and whose number changes with the
  projects list) is left out, so no trophy's shadow is baked where it may not stand; so are the model's brass
  plaques, which the site moves under the trophies (a plaque left where the model has it shaded a dark patch
  into the frieze behind it);
- only "bake:cabinet" is baked; every other prop keeps the map it has.
The site's materials are mirrored: the walnut, linen and backing colours the site draws with (TrophyCabinet.tsx),
the glass left out (see-through), and the LED strip glowing as the site's unlit strip does.

Env: ROOM_GLB (the room export), CABINET_GLB (default public/models/cabinet.glb), BAKE_OUT (output folder),
     plus bake_room.py's own: LOOK=matchday, FIXED_SCALE=0.27843 (lightmaps.ts SCALE), SAMPLES.
Then: python3 blender/convert_prop_lightmaps.py $BAKE_OUT/props <dir> and copy <dir>/cabinet.webp to
public/lightmaps/matchday/props/.
"""
import os
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
BLENDER = os.path.dirname(os.path.dirname(HERE))
ROOM = os.environ["ROOM_GLB"]
CABINET = os.environ.get("CABINET_GLB") or os.path.join(os.path.dirname(BLENDER), "public", "models", "cabinet.glb")
BAKE_OUT = os.environ["BAKE_OUT"]

def lin(h):
    c = [int(h.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


# The colours the site draws the cabinet's matte parts with, as its export for the bake carries them: baked
# props are drawn unlit, so they export as unlit colours and bake_room.py makes them diffuse surfaces of that
# colour (and the bright LED strip an emitter).
SITE = {
    "Walnut": (0.3245, 0.1388, 0.0560),   # surfaceMaterial(walnut, "#5a3b24"), as the site exported it
    "Backing": lin("#18275a"),            # TrophyCabinet.tsx BACKING
    "Deck": lin("#e3d9c3"),               # TrophyCabinet.tsx DECK
    "LED": (1.1, 1.05, 0.9),              # the unlit strip
}


def unlit(mat, col):
    """An unlit material, as the glTF importer makes one; bake_room.py then makes it a diffuse surface of that
    colour, or an emitter if it's bright (a light fixture)."""
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*col, 1)
    nt.links.new(em.outputs[0], out.inputs[0])


def descendants(o):
    out, stack = [], list(o.children)
    while stack:
        c = stack.pop()
        out.append(c)
        stack.extend(c.children)
    return out


def world_box(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs if o.type == "MESH" for c in o.bound_box]
    return Vector([min(p[i] for p in pts) for i in range(3)]), Vector([max(p[i] for p in pts) for i in range(3)])


def prep():
    bpy.ops.import_scene.gltf(filepath=ROOM)
    s = bpy.context.scene
    roots = [o for o in s.objects if o.name.startswith("bake:cabinet")]
    assert len(roots) == 1, [o.name for o in roots]
    old = roots[0]
    place = old.matrix_world.copy()
    old_parts = [old] + descendants(old)
    lo, hi = world_box(old_parts)
    print("old cabinet box (Blender):", tuple(round(v, 3) for v in lo), tuple(round(v, 3) for v in hi))
    for o in old_parts:
        bpy.data.objects.remove(o)
    # whatever stands inside the cabinet's volume: trophies, their click boxes, the old lower shelf's scarf
    inside = []
    for o in s.objects:
        if o.type != "MESH":
            continue
        a, b = world_box([o])
        c = (a + b) / 2
        if all(lo[i] - 0.01 < c[i] < hi[i] + 0.01 for i in range(3)) and all(b[i] - a[i] < 1.0 for i in range(3)):
            inside.append(o)
    print("left out (standing in the cabinet):", len(inside), sorted({o.name.split(".")[0] for o in inside}))
    for o in inside:
        bpy.data.objects.remove(o)
    # only the cabinet bakes
    for o in s.objects:
        if o.name.startswith("bake:"):
            o.name = "nobake:" + o.name[5:]
    # the new model, under a fresh "bake:cabinet" at the old one's place
    before = set(s.objects)
    bpy.ops.import_scene.gltf(filepath=CABINET)
    new = [o for o in s.objects if o not in before]
    root = bpy.data.objects.new("bake:cabinet", None)
    s.collection.objects.link(root)
    root.matrix_world = place
    for o in [o for o in new if o.name.startswith("Plaque")]:
        new.remove(o)
        bpy.data.objects.remove(o)
    for o in new:
        if o.parent is None:
            o.parent = root
            o.matrix_parent_inverse.identity()
    bpy.context.view_layer.update()
    # mirror the site's materials
    import bmesh
    for o in [o for o in new if o.type == "MESH"]:
        names = [m.name.split(".")[0] if m else "" for m in o.data.materials]
        if "Glass" in names:   # see-through: out of the bake, as the site's transparent glass is
            gi = names.index("Glass")
            bm = bmesh.new()
            bm.from_mesh(o.data)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == gi], context="FACES")
            bm.to_mesh(o.data)
            bm.free()
    seen = set()
    for o in [o for o in new if o.type == "MESH"]:
        for m in o.data.materials:
            if not m or m in seen:
                continue
            seen.add(m)
            base = m.name.split(".")[0]
            if base in SITE:
                unlit(m, SITE[base])
    a, b = world_box([o for o in new if o.type == "MESH"])
    print("new cabinet box (Blender):", tuple(round(v, 3) for v in a), tuple(round(v, 3) for v in b))


src = open(os.path.join(BLENDER, "bake_room.py")).read()
swaps = [
    ('bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, "room.glb"))', "prep()"),
    ('OUTD = os.path.join(HERE, "out", "lightmaps" + (f"-{LOOK}" if LOOK else ""))', "OUTD = BAKE_OUT"),
]
for a, b in swaps:
    assert src.count(a) == 1, a
    src = src.replace(a, b)
assert os.environ.get("ONLY_PROPS") == "1", "set ONLY_PROPS=1: the room shell's maps stay as they are"
exec(compile(src, os.path.join(BLENDER, "bake_room.py"), "exec"),
     {"__name__": "__main__", "__file__": os.path.join(BLENDER, "bake_room.py"), "prep": prep, "BAKE_OUT": BAKE_OUT})
