"""Bake the room's lighting (direct + bounced, no albedo) onto the floor, walls and ceiling,
and (PROPS=1) onto every prop exported as "bake:<group>", into its second UV layer.

Env: SAMPLES (default 64); PROPS=1 also bakes the props; ONLY_PROPS=1 skips the
shell; FIXED_SCALE=<n> stores light * n instead of working the scale out, so new
prop maps match the shell maps already on the site (SCALE in lightmaps.ts).
"""
import bpy, math, os, json
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
# LOOK=matchday bakes the night look: warmer, stronger spots, dimmer strips and
# downlights along the walls (into out/lightmaps-matchday)
LOOK = os.environ.get("LOOK", "")
OUTD = os.path.join(HERE, "out", "lightmaps" + (f"-{LOOK}" if LOOK else ""))
os.makedirs(OUTD, exist_ok=True)
SAMPLES = int(os.environ.get("SAMPLES", "64"))
PROPS = os.environ.get("PROPS") == "1" or os.environ.get("ONLY_PROPS") == "1"
ONLY_PROPS = os.environ.get("ONLY_PROPS") == "1"
FIXED_SCALE = float(os.environ["FIXED_SCALE"]) if os.environ.get("FIXED_SCALE") else None
PROPS_OUTD = os.path.join(OUTD, "props")
os.makedirs(PROPS_OUTD, exist_ok=True)
# light-map size per prop (square): about 2-3 cm per texel over each model
PROP_SIZES = {"locker": 512, "locker-ends": 256, "bench": 1024, "cabinet": 512, "bookshelf": 512, "whiteboard": 512, "tunnel": 1024}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, "room.glb"))
s = bpy.context.scene

def b(v):  # three.js (x, y, z), y up  ->  Blender (x, -z, y), z up
    return Vector((v[0], -v[2], v[1]))

# --- drop any mesh with invalid (NaN/inf) vertex positions: one would poison the whole bake
_bad = []
for o in s.objects:
    if o.type == "MESH" and len(o.data.vertices):
        co = np.empty(len(o.data.vertices) * 3, dtype=np.float64)
        o.data.vertices.foreach_get("co", co)
        if not np.isfinite(co).all():
            _bad.append(o)
for o in _bad:
    bpy.data.objects.remove(o)
print("removed invalid meshes:", len(_bad))

# --- things that move (the kickable ball) must not leave a baked shadow behind
def moving(o):
    while o:
        if o.name.startswith("dynamic-"):
            return True
        o = o.parent
    return False
for o in [o for o in s.objects if moving(o)]:
    bpy.data.objects.remove(o)

# --- NO_TV=1: the wall TV above the trophy cabinet was taken out of the room; drop it from
# the scene so its shadow isn't baked onto the wall (anything mounted high over the cabinet)
if os.environ.get("NO_TV") == "1":
    gone = 0
    for o in [o for o in s.objects if o.type == "MESH"]:
        c = o.matrix_world @ (sum((Vector(v) for v in o.bound_box), Vector()) / 8)
        if 3.0 < c.x < 4.5 and c.y > 4.4 and c.z > 2.5:
            bpy.data.objects.remove(o)
            gone += 1
    print("removed TV parts:", gone)

# --- clean up: see-through things don't block light; unlit fixtures become real emitters
removed = emit = 0
for o in list(s.objects):
    if o.type != "MESH" or not o.material_slots:
        continue
    m = o.material_slots[0].material
    if m and getattr(m, "surface_render_method", "") == "BLENDED":
        bpy.data.objects.remove(o)
        removed += 1
        continue
    if m and "BSDF_PRINCIPLED" not in [n.type for n in m.node_tree.nodes]:
        e = next(n for n in m.node_tree.nodes if n.type == "EMISSION")
        col = list(e.inputs["Color"].default_value)[:3]
        lum = 0.2126 * col[0] + 0.7152 * col[1] + 0.0722 * col[2]
        nt = m.node_tree
        for n in list(nt.nodes):
            nt.nodes.remove(n)
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        if lum > 0.85:  # a light fixture: glow
            em = nt.nodes.new("ShaderNodeEmission")
            em.inputs["Color"].default_value = (*col, 1)
            em.inputs["Strength"].default_value = 6.0 * (0.55 if LOOK == "matchday" else 1.0)
            nt.links.new(em.outputs[0], out.inputs[0])
            emit += 1
        else:  # an unlit picture (sign, screen): just a surface
            bs = nt.nodes.new("ShaderNodeBsdfDiffuse")
            bs.inputs["Color"].default_value = (*col, 1)
            nt.links.new(bs.outputs[0], out.inputs[0])
print("removed see-through:", removed, "emitters:", emit)

# --- the floor, walls and ceiling are drawn unlit on the site (with these very light maps), so
# they export as "unlit" and must not be mistaken for light fixtures: give them their real colours
ALBEDO = {"shell-floor": (0.045, 0.05, 0.08), "shell-ceiling": (0.1, 0.11, 0.16)}
for o in s.objects:
    if o.type == "MESH" and o.name.startswith("shell-"):
        m = bpy.data.materials.new(o.name + "-albedo")
        m.use_nodes = True
        nt = m.node_tree
        for n in list(nt.nodes):
            nt.nodes.remove(n)
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bs = nt.nodes.new("ShaderNodeBsdfDiffuse")
        bs.inputs["Color"].default_value = (*ALBEDO.get(o.name, (0.42, 0.47, 0.58)), 1)
        nt.links.new(bs.outputs[0], out.inputs[0])
        o.data.materials.clear()
        o.data.materials.append(m)

# --- the site's spotlights, in the same places
spots = [  # position, target, half-angle, three.js intensity, colour
    ((0, 3.3, 1.2), (0, 0, 0.5), 1.1, 34, (1.0, 0.97, 0.93)),
    ((0, 3.3, -1.2), (0, 1.2, -4.6), 0.75, 26, (1.0, 0.89, 0.72)),
    ((3.75, 3.3, -1.8), (3.75, 1.2, -4.6), 0.5, 14, (1.0, 0.85, 0.63)),
    ((-3.2, 3.3, -0.6), (-4.3, 1.2, -2.2), 0.7, 10, (1.0, 0.9, 0.78)),
    ((3.2, 3.3, 0.4), (4.35, 1.2, -1.3), 0.7, 10, (1.0, 0.97, 0.93)),
]
if LOOK == "matchday":
    warm, key = (1.0, 0.81, 0.59), (1.0, 0.91, 0.81)
    spots = [(p, t, ang, inten * 1.45, key if i in (0, 4) else warm) for i, (p, t, ang, inten, _) in enumerate(spots)]
    # recessed downlights ~40 cm off the walls: scallops of light down the plaster
    down = [((x, 3.36, -4.6), 95) for x in (-2.75, -0.94, 0.94, 2.8)]
    down += [((sx * 4.5, 3.36, z), 85) for sx in (-1, 1) for z in (-3.2, -1.2, 0.8, 2.8, 4.8)]
    for j, (p, watts) in enumerate(down):
        L = bpy.data.lights.new(f"Down{j}", "SPOT")
        L.energy = watts
        L.spot_size = math.radians(105)
        L.spot_blend = 0.55
        L.color = (1.0, 0.86, 0.68)
        L.shadow_soft_size = 0.04
        ob = bpy.data.objects.new(f"Down{j}", L)
        s.collection.objects.link(ob)
        ob.location = b(p)
        ob.rotation_euler = (0, 0, 0)  # straight down
for i, (p, t, ang, inten, col) in enumerate(spots):
    L = bpy.data.lights.new(f"Spot{i}", "SPOT")
    L.energy = inten * 30
    L.spot_size = min(ang * 2, math.pi)
    L.spot_blend = 0.85
    L.color = col
    L.shadow_soft_size = 0.25
    ob = bpy.data.objects.new(f"Spot{i}", L)
    s.collection.objects.link(ob)
    ob.location = b(p)
    ob.rotation_euler = (b(t) - b(p)).to_track_quat("-Z", "Y").to_euler()

world = bpy.data.worlds.new("W")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.75, 0.8, 0.95, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.03 if LOOK == "matchday" else 0.05
s.world = world

# --- render settings: GPU, modest samples
s.render.engine = "CYCLES"
s.cycles.samples = SAMPLES
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    s.cycles.device = "GPU"
except Exception as ex:
    print("GPU unavailable:", ex)
s.render.bake.use_pass_direct = True
s.render.bake.use_pass_indirect = True
s.render.bake.use_pass_color = False
s.render.bake.margin = 6

SIZES = {  # texels: about 1-2 cm each; lighting is smooth
    "shell-floor": (768, 1024),
    "shell-ceiling": (768, 1024),
    "shell-wall-left": (1024, 256),
    "shell-wall-right": (1024, 256),
    "shell-wall-back-right": (1024, 448),
    "shell-wall-back-left": (64, 256),
}
baked = {}
for name, (w, h) in ({} if ONLY_PROPS else SIZES).items():
    o = s.objects.get(name)
    if not o:
        print("missing", name)
        continue
    m = o.material_slots[0].material.copy()
    o.material_slots[0].material = m
    img = bpy.data.images.new(name, w, h, float_buffer=True)
    node = m.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = img
    m.node_tree.nodes.active = node
    for x in s.objects:
        x.select_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type="DIFFUSE")
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[:, :, :3]
    baked[name] = px
    print("baked", name, "max", float(px.max()), "p99", float(np.percentile(px, 99)))

# --- the props: each "bake:<group>" model gets one light map, in its second UV layer
def meshes_under(root):
    out, stack = [], [root]
    while stack:
        o = stack.pop()
        if o.type == "MESH":
            out.append(o)
        stack.extend(o.children)
    return out

prop_names = set()
# Props with their own bake script, whose light this room-wide bake would get
# wrong (the tunnel's light columns are lights there, plain pictures here):
#   tunnel  -> agent-architecture/tunnel_v3.py
#   cabinet -> agent-cabinet/cabinet/bake_cabinet.py
OWN_BAKE = {"tunnel", "cabinet"}
for root in [o for o in s.objects if PROPS and o.name.startswith("bake:")]:
    group = root.name[len("bake:"):]
    if group in OWN_BAKE and os.environ.get("FORCE_OWN_BAKE") != "1":
        print("skipping", group, "(it has its own bake script; FORCE_OWN_BAKE=1 to bake it here)")
        continue
    kind = group.rsplit("-", 1)[0] if group.rsplit("-", 1)[-1].isdigit() else group
    size = PROP_SIZES.get(kind, 512)
    meshes = [m for m in meshes_under(root) if len(m.data.uv_layers) >= 2 and m.material_slots]
    if not meshes:
        print("no light-map UVs under", root.name)
        continue
    img = bpy.data.images.new(group, size, size, float_buffer=True)
    for x in s.objects:
        x.select_set(False)
    for m in meshes:
        m.data.uv_layers.active_index = 1  # bake into the light-map layout
        for slot in m.material_slots:
            if not slot.material:
                continue
            mat = slot.material.copy()
            slot.material = mat
            node = mat.node_tree.nodes.new("ShaderNodeTexImage")
            node.image = img
            mat.node_tree.nodes.active = node
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.bake(type="DIFFUSE")
    px = np.array(img.pixels[:], dtype=np.float32).reshape(size, size, 4)[:, :, :3]
    baked[group] = px
    prop_names.add(group)
    print("baked prop", group, len(meshes), "meshes", "p99", float(np.percentile(px, 99)))

# one shared scale for every surface, so they match; then sRGB-encode into 8-bit PNGs
allpx = np.concatenate([p.reshape(-1, 3) for p in baked.values()])
scale = FIXED_SCALE or 0.92 / float(np.percentile(allpx, 99.7))
for name, px in baked.items():
    h, w, _ = px.shape
    # a light blur hides sampling noise (lighting is smooth anyway)
    k = np.array([1, 4, 6, 4, 1], np.float32) / 16
    for axis in (0, 1):
        px = np.apply_along_axis(lambda r: np.convolve(np.pad(r, 2, mode="edge"), k, mode="valid"), axis, px)
    v = np.clip(px * scale, 0, 1)
    v = np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)
    out = bpy.data.images.new(name + "-8", w, h, alpha=False)
    out.colorspace_settings.name = "Non-Color"
    rgba = np.concatenate([v, np.ones((h, w, 1), np.float32)], axis=2)
    out.pixels = rgba.ravel().tolist()
    out.filepath_raw = os.path.join(PROPS_OUTD if name in prop_names else OUTD, name + ".png")
    out.file_format = "PNG"
    out.save()
json.dump({"scale": scale}, open(os.path.join(OUTD, "bake.json"), "w"))
print("scale", scale)
