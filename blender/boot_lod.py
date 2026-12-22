"""Lighter copies of the three boot models for the room, where every boot is a
few centimetres on screen: the same parts and names, decimated (the upper keeps
its UVs for the colourway patterns).

Usage: run_blender.sh boot_lod.py  with env SRC=<dir with boot-*.glb> OUT=<dir>"""
import bpy, os, sys
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from common import reset

SRC = os.environ["SRC"]
OUT = os.environ["OUT"]
# how much of each part to keep
RATIO = {"Upper": 0.34, "Stitching": 0.3, "Laces": 0.35, "Collar": 0.4, "Soleplate": 0.45, "Studs": 0.5, "Heel": 0.45, "Accent": 0.45}

for kind in ("speed", "control", "classic"):
    reset()
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, f"boot-{kind}.glb"))
    before = after = 0
    for o in list(bpy.context.scene.objects):
        if o.type != "MESH":
            continue
        before += sum(len(p.vertices) - 2 for p in o.data.polygons)
        r = RATIO.get(o.name.split(".")[0])
        if r:
            m = o.modifiers.new("lod", "DECIMATE")
            m.ratio = r
            m.use_collapse_triangulate = True
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier="lod")
        for p in o.data.polygons:
            p.use_smooth = True
        after += sum(len(p.vertices) - 2 for p in o.data.polygons)
    path = os.path.join(OUT, f"boot-{kind}-lite.glb")
    for o in bpy.context.scene.objects:
        o.select_set(o.type == "MESH")
    has_uv = True
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=has_uv, export_normals=True, export_cameras=False, export_lights=False,
                              export_meshopt_compression_enable=True)
    print("LOD", kind, before, "->", after, "tris", os.path.getsize(path), "bytes")
