"""Shared helpers for the trophy scripts: clean scene, materials, preview render, glTF export."""
import bpy, bmesh, math, os
from mathutils import Vector

OUT = os.path.join(os.path.dirname(__file__), "out")

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system = "METRIC"
    return s

def material(name, color, metallic=1.0, roughness=0.25):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*color, 1.0)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = roughness
    return m

def srgb(h):
    """'#c9a55a' -> linear RGB tuple."""
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)

GOLD = lambda: material("Gold", srgb("#d8b45a"), 1.0, 0.22)
SILVER = lambda: material("Silver", srgb("#e8ebf0"), 1.0, 0.16)
BLACK = lambda: material("Black base", srgb("#16181d"), 0.2, 0.3)

def obj_from_bmesh(bm, name, mat=None, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    if mat:
        me.materials.append(mat)
    return ob

def apply_modifiers(ob):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)

def lathe(points, name, mat, segments=64):
    """Spin an (r, z) outline around the z axis."""
    bm = bmesh.new()
    verts = [bm.verts.new((r, 0, z)) for r, z in points]
    edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
    bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=segments, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bmesh(bm, name, mat)

def preview(path, size=640, elev=12, azim=30, dist_scale=1.5, target=None):
    """Studio render of everything in the scene, for checking the model by eye."""
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples = 24
    s.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        s.cycles.device = "GPU"
    except Exception:
        pass
    s.render.resolution_x = s.render.resolution_y = size
    s.render.film_transparent = False
    world = bpy.data.worlds.new("World")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.03, 0.035, 0.05, 1)
    bg.inputs["Strength"].default_value = 1.0
    s.world = world
    objs = [o for o in s.objects if o.type == "MESH"]
    lo = Vector((min(min((o.matrix_world @ Vector(c))[i] for c in o.bound_box) for o in objs) for i in range(3)))
    hi = Vector((max(max((o.matrix_world @ Vector(c))[i] for c in o.bound_box) for o in objs) for i in range(3)))
    center = target or (lo + hi) / 2
    radius = (hi - lo).length / 2
    def light(name, loc, energy, size):
        L = bpy.data.lights.new(name, "AREA")
        L.energy = energy
        L.size = size
        ob = bpy.data.objects.new(name, L)
        s.collection.objects.link(ob)
        ob.location = loc
        d = center - Vector(loc)
        ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    r = radius * 6
    light("Key", center + Vector((r * 0.8, -r, r * 0.9)), 900 * radius ** 2 * 6, radius * 3)
    light("Fill", center + Vector((-r, -r * 0.6, r * 0.3)), 250 * radius ** 2 * 6, radius * 4)
    light("Rim", center + Vector((0, r, r * 0.6)), 600 * radius ** 2 * 6, radius * 3)
    cam = bpy.data.cameras.new("Cam")
    cam.lens = 70
    cob = bpy.data.objects.new("Cam", cam)
    s.collection.objects.link(cob)
    e, a = math.radians(elev), math.radians(azim)
    d = radius * dist_scale * 2.2
    cob.location = center + Vector((d * math.cos(e) * math.sin(a), -d * math.cos(e) * math.cos(a), d * math.sin(e)))
    cob.rotation_euler = (center - cob.location).to_track_quat("-Z", "Y").to_euler()
    s.camera = cob
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    for o in [o for o in s.objects if o.type in ("LIGHT", "CAMERA")]:
        bpy.data.objects.remove(o)

def export_glb(path, texcoords=False):
    for o in bpy.context.scene.objects:
        o.select_set(o.type == "MESH")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_texcoords=texcoords, export_normals=True, export_cameras=False, export_lights=False, export_meshopt_compression_enable=True)
    print("exported", path, os.path.getsize(path), "bytes")

def tri_count():
    dg = bpy.context.evaluated_depsgraph_get()
    n = 0
    for o in bpy.context.scene.objects:
        if o.type == "MESH":
            me = o.evaluated_get(dg).to_mesh()
            me.calc_loop_triangles()
            n += len(me.loop_triangles)
    return n
