"""Whiteboard props for Whiteboard.tsx: player magnet, three marker pens, felt eraser.

Frames:
- "Magnet" (template node at the origin) is in the code's Magnet group frame BEFORE its
  rotation-x(pi/2): disc axis = three +Y (Blender +Z), centred on the origin, printed top up.
  Keep the <group position rotation-x={Math.PI/2}> and put a clone inside it.
- MarkerNavy / MarkerBlue / MarkerBlack and Eraser are placed in the <group position={[0, CENTER_Y, 0]}>
  frame at the code positions (node translation = each prop's centre).

Env: RENDER=tray,close,magnet (default all) or none; EXPORT=1 (default).
"""
import sys, os, math
sys.path.append("/private/tmp/claude-501/s/511598467265/scratchpad/blender/agent-architecture")
from archlib import *

RENDER = [r for r in os.environ.get("RENDER", "tray,close,eraser,magnet").split(",") if r and r != "none"]
EXPORT = os.environ.get("EXPORT", "1") == "1"

reset()
BH = 1.03
TRAY_TOP = 0.8175 - 1.36            # tray floor (whiteboard.glb) in the CENTER_Y frame: -0.5425

M = {
    "MagnetBody": mat("MagnetBody", "#132257", 0.0, 0.35),
    "MagnetTop": mat("MagnetTop", "#132257", 0.0, 0.35),
    "MagnetBase": mat("MagnetBase", "#15171c", 0.0, 0.6),
    "MarkerNavy": mat("MarkerNavy", "#132257", 0.0, 0.38),
    "MarkerBlue": mat("MarkerBlue", "#1d3aa0", 0.0, 0.38),
    "MarkerBlack": mat("MarkerBlack", "#111111", 0.0, 0.42),
    "MarkerLabel": mat("MarkerLabel", "#eef1f6", 0.0, 0.45),
    "EraserBody": mat("EraserBody", "#1e2a52", 0.0, 0.45),
    "EraserFelt": mat("EraserFelt", "#cfd2d8", 0.0, 1.0),
    "EraserFeltDark": mat("EraserFeltDark", "#8a8f99", 0.0, 1.0),
}

# ================================================================ magnet
SEG = 32
R, RT = 0.032, 0.0295
body = [(-0.006, 0.0), (-0.006, 0.0305), (-0.0045, 0.032), (0.0035, 0.032)]
body += [(0.0035 + 0.0025 * math.sin(math.radians(a)), RT + 0.0025 * math.cos(math.radians(a))) for a in (22.5, 45, 67.5)]
body += [(0.006, RT)]
mag_body = to_obj(lathe2(body, SEG, "Z", (0, 0, 0)), "MagnetBody", M["MagnetBody"])
base = [(-0.008, 0.0), (-0.008, 0.0248), (-0.0058, 0.026)]
mag_base = to_obj(lathe2(base, SEG, "Z", (0, 0, 0)), "MagnetBase", M["MagnetBase"])
bm = bmesh.new()
uvl = bm.loops.layers.uv.new("UVMap")
c = bm.verts.new((0, 0, 0.006))
ring = [bm.verts.new((RT * math.cos(math.tau * i / SEG), RT * math.sin(math.tau * i / SEG), 0.006)) for i in range(SEG)]
for i in range(SEG):
    f = bm.faces.new((c, ring[i], ring[(i + 1) % SEG]))
    f.normal_update()
    if f.normal.z < 0:
        f.normal_flip()
    for l in f.loops:
        x, y, _ = l.vert.co
        # three's CircleGeometry convention: canvas top (v = 1) towards Blender +Y, which the
        # group's rotation-x(pi/2) turns to world up. Blender stores v flipped.
        l[uvl].uv = (0.5 + x / (2 * RT), 1.0 - (0.5 + y / (2 * RT)))
mag_top = to_obj(bm, "MagnetTop", M["MagnetTop"])
finish(mag_body, 50)
finish(mag_base, 50)
finish(mag_top, flat=True)
magnet = empty("Magnet")
for o in (mag_body, mag_top, mag_base):
    parent(o, magnet)
    check_volume(o)


# ================================================================ markers (axis along X, cap at +X, clip on top)
PEN = [(-0.0600, 0.0), (-0.0600, 0.0040), (-0.0597, 0.0062), (-0.0590, 0.0074), (-0.0578, 0.0079),
       (-0.0560, 0.0079), (-0.0557, 0.0086), (-0.0400, 0.0086), (-0.0200, 0.0086), (0.0120, 0.0086),
       (0.0121, 0.0097), (0.0135, 0.0099), (0.0152, 0.0096), (0.0500, 0.0096), (0.0560, 0.0091),
       (0.0584, 0.0079), (0.0596, 0.0057), (0.0600, 0.0030), (0.0600, 0.0)]
LABEL = (-0.0400, -0.0200)
CLIP = [(0.0200, 0.0104), (0.0196, 0.0112), (0.0200, 0.0121), (0.0215, 0.0125), (0.0480, 0.0123),
        (0.0545, 0.0109), (0.0574, 0.0082), (0.0556, 0.0076), (0.0531, 0.0099), (0.0478, 0.0108),
        (0.0215, 0.0108)]


def marker(name, ink, loc, roll, flip):
    bm = lathe2([(h, r) for h, r in PEN], 20, "X", (0, 0, 0))
    for f in bm.faces:
        x = f.calc_center_median().x
        f.material_index = 1 if LABEL[0] < x < LABEL[1] else 0
    pen = to_obj(bm, name, M[ink])
    pen.data.materials.append(M["MarkerLabel"])
    bm = prism(CLIP, -0.00225, 0.00225, lambda x, z, y: (x, y, z))
    bevel(bm, 0.0004, 1, min_angle=30)
    clip = to_obj(bm, name + "Clip", M[ink])
    check_volume(pen)
    check_volume(clip)
    ob = join([pen, clip], name)
    finish(ob, 40)
    ob.location = loc
    ob.rotation_euler = (math.radians(roll), 0, math.pi if flip else 0)
    return ob


markers = []
for i, (name, ink, roll, flip) in enumerate((("MarkerNavy", "MarkerNavy", 0, False),
                                             ("MarkerBlue", "MarkerBlue", 22, True),
                                             ("MarkerBlack", "MarkerBlack", -14, False))):
    x = -0.3 + i * 0.12
    # three (x, -BH/2 - 0.018 ... ) -> resting on the tray: centre = tray top + cap radius
    markers.append(marker(name, ink, (x, -0.045, TRAY_TOP + 0.0099), roll, flip))

# ================================================================ eraser: layered felt, navy base and moulded handle
parts = []
for (z0, z1, inset, m) in ((-0.0175, -0.0147, 0.0, "EraserFelt"), (-0.0147, -0.0123, 0.0006, "EraserFeltDark"),
                           (-0.0123, -0.0095, 0.0, "EraserFelt")):
    bm = prism(rrect(0.13 - 2 * inset, 0.042 - 2 * inset, 0.004, 3), z0, z1, lambda x, y, z: (x, y, z))
    if z0 < -0.017:
        bevel(bm, 0.0012, 2, lambda e: all(v.co.z < z0 + 1e-6 for v in e.verts))
    parts.append(to_obj(bm, "Felt", M[m], "Eraser"))
bm = prism(rrect(0.128, 0.040, 0.005, 3), -0.0095, -0.0035, lambda x, y, z: (x, y, z))
bevel(bm, 0.0018, 2, lambda e: all(v.co.z > -0.0035 - 1e-6 for v in e.verts))
parts.append(to_obj(bm, "Base", M["EraserBody"], "Eraser"))
sections = [(-0.0040, 0.116, 0.032, 0.0080), (0.0010, 0.110, 0.026, 0.0080), (0.0060, 0.104, 0.0205, 0.0075),
            (0.0110, 0.104, 0.0230, 0.0085), (0.0150, 0.100, 0.0240, 0.0090), (0.0170, 0.094, 0.0210, 0.0090),
            (0.0175, 0.086, 0.0150, 0.0065)]
bm = loft([(z, rrect(w, d, r, 4)) for z, w, d, r in sections], lambda x, y, z: (x, y, z), caps=(False, True))
parts.append(to_obj(bm, "Handle", M["EraserBody"], "Eraser"))
for p in parts:
    check_volume(p)
eraser = join(parts, "Eraser")
finish(eraser, 40)
eraser.location = (0.22, -0.0495, -BH / 2 - 0.01)

bpy.context.view_layer.update()
report([mag_body, mag_top, mag_base] + markers + [eraser])
for o in markers + [eraser]:
    lo, hi = bbox_world(o)
    print(f"{o.name}: bottom (three y) {lo[2]:+.4f}  tray top {TRAY_TOP:+.4f}  three z {-hi[1]:+.4f}..{-lo[1]:+.4f}")
if EXPORT:
    export(os.path.join(OUTD, "board-props.glb"))

# ================================================================ previews, on the real whiteboard model
if RENDER:
    keep = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(BASE, "out", "agent-furniture", "whiteboard.glb"))
    for o in set(bpy.context.scene.objects) - keep:
        if o.parent is None:
            o.location.z -= 1.36
    # player magnets on the board, rotated like the code's Magnet group, with preview print
    top_m = bpy.data.materials.new("TopPreview")
    top_m.use_nodes = True
    nt = top_m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.35
    uvn = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(uvn.outputs["UV"], sep.inputs[0])
    dist = nt.nodes.new("ShaderNodeVectorMath")
    dist.operation = "DISTANCE"
    dist.inputs[1].default_value = (0.5, 0.5, 0)
    nt.links.new(uvn.outputs["UV"], dist.inputs[0])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.interpolation = "CONSTANT"
    cr.elements[0].position = 0.0
    cr.elements[0].color = (*srgb("#132257"), 1)
    cr.elements[1].position = 0.398
    cr.elements[1].color = (0.92, 0.93, 0.95, 1)
    e = cr.elements.new(0.445)
    e.color = (*srgb("#132257"), 1)
    nt.links.new(dist.outputs["Value"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    for k, (mx, my, num) in enumerate(((-0.45, -0.30, "7"), (-0.25, -0.12, "10"), (0.05, -0.33, "9"), (0.36, -0.16, "11"))):
        g = empty(f"MagPrev{k}", (mx, -0.03, my))
        g.rotation_euler = (math.pi / 2, 0, 0)
        for o in (mag_body, mag_top, mag_base):
            d = o.copy()
            d.data = o.data.copy() if o is mag_top else o.data
            bpy.context.collection.objects.link(d)
            parent(d, g)
            if o is mag_top:
                d.data.materials[0] = top_m
        bpy.ops.object.text_add(location=(0, 0, 0))
        t = bpy.context.active_object
        t.data.body = num
        t.data.align_x = "CENTER"
        t.data.align_y = "CENTER"
        t.data.size = 0.026
        t.data.materials.append(mat("NumWhite", "#ffffff", 0.0, 0.4))
        t.location = (mx, -0.0362, my)
        t.rotation_euler = (math.pi / 2, 0, 0)
    magnet.location = (0, 0, -5)
    # pitch-ish board face for context
    for o in bpy.context.scene.objects:
        if o.type == "MESH" and o.name.startswith("Board"):
            o.data.materials[0] = mat("PitchGreen", "#348f55", 0.0, 0.35)
    area_light("Key", (0.8, -1.6, 0.6), (0, 0, -0.3), 260, 1.4)
    area_light("Fill", (-1.2, -1.2, 0.0), (0, 0, -0.4), 90, 1.6)
    area_light("Top", (0.0, -0.4, 1.0), (0, -0.05, -0.5), 120, 1.2)
    views = {
        "tray": dict(cam_loc=(0.15, -0.95, -0.12), target=(-0.02, -0.03, -0.42), lens=40),
        "close": dict(cam_loc=(0.05, -0.36, -0.40), target=(-0.06, -0.045, -0.535), lens=50),
        "magnet": dict(cam_loc=(-0.33, -0.17, -0.20), target=(-0.45, -0.03, -0.30), lens=60),
        "eraser": dict(cam_loc=(0.33, -0.30, -0.42), target=(0.215, -0.05, -0.528), lens=50),
    }
    for name in RENDER:
        shot(os.path.join(OUTD, f"props_{name}.png"), world=(0.1, 0.11, 0.13), **views[name])
