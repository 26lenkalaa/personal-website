"""Room wall and ceiling detail modules for Room.tsx (Wall, Slats, CeilingLights).

Wall modules are in the Wall group's local frame: X along the wall (module centred on x = 0),
floor at Z = 0, the plaster plane at Y = 0, Blender -Y = into the room (three.js +Z).
Ceiling modules: origin = the module centre ON the ceiling plane (three y = ROOM.H); every part
hangs below it (Blender Z <= 0), because the site's ceiling is one solid plane that would hide
anything recessed above it.

Nodes: SlatPanel (Felt + Slats, 1 m), Slat (one slat, for the InstancedMesh), OakRail (Rail, 1 m),
CoveLight (Channel + Glow, 1 m), SlotLight (Housing + Diffuser, 0.24 x 5.6), Speaker (SpeakerTrim +
SpeakerGrille, r 0.16).

Env: RENDER=room,slats,cove,ceiling (default all) or none; EXPORT=1 (default).
"""
import sys, os, math
sys.path.append("/private/tmp/claude-501/s/511598467265/scratchpad/blender/agent-architecture")
from archlib import *

RENDER = [r for r in os.environ.get("RENDER", "room,slats,cove,ceiling").split(",") if r and r != "none"]
EXPORT = os.environ.get("EXPORT", "1") == "1"

reset()
WAINSCOT, H = 1.15, 3.4

M = {
    "Felt": mat("Felt", "#070c22", 0.0, 1.0),
    "Slat": mat("Slat", "#132257", 0.0, 0.5),
    "Oak": mat("Oak", "#9a7652", 0.0, 0.45),
    "Aluminium": mat("Aluminium", "#c5cbd5", 0.85, 0.35),
    "Glow": mat("Glow", "#fff6ea", 0.0, 0.4, emit="#fff4e6", strength=3.0),
    "SlotTrim": mat("SlotTrim", "#05080f", 0.0, 0.55),
    "Diffuser": mat("Diffuser", "#f4f6ff", 0.0, 0.4, emit="#eef1ff", strength=3.0),
    "SpeakerTrim": mat("SpeakerTrim", "#e6e9ef", 0.0, 0.4),
    "SpeakerGrille": mat("SpeakerGrille", "#c2c8d2", 0.4, 0.6),
}


def node(name, ob_list):
    e = empty(name)
    for ob in ob_list:
        parent(ob, e)
    return e


def set_uv(bm, fn):
    uvl = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for l in f.loops:
            u, v = fn(l.vert.co, f)
            l[uvl].uv = (u, 1.0 - v)


def face_down(bm):
    """Ceiling parts are seen from below: area-weighted normals must point down."""
    for f in bm.faces:
        f.normal_update()
    if sum(f.normal.z * f.calc_area() for f in bm.faces) > 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)


# ================================================================ SlatPanel: felt backing + 13 slats over 1 m
SLAT_W, SLAT_Y0, SLAT_Y1, SLAT_R = 0.048, -0.020, -0.050, 0.003


def slat_outline(cx):
    pts = [(cx + SLAT_W / 2, SLAT_Y0)]
    pts += arc(cx + SLAT_W / 2 - SLAT_R, SLAT_Y1 + SLAT_R, SLAT_R, 0, -90, 3)
    pts += arc(cx - SLAT_W / 2 + SLAT_R, SLAT_Y1 + SLAT_R, SLAT_R, -90, -180, 3)
    pts += [(cx - SLAT_W / 2, SLAT_Y0)]
    return pts


def slat_bm(cx, bm=None):
    bm = prism(slat_outline(cx), 0.0, WAINSCOT, lambda x, y, z: (x, y, z), caps=(False, True), bm=bm)
    return bm


bm = bmesh.new()
N = 13
for i in range(N):
    slat_bm(-0.5 + (i + 0.5) / N, bm)
slats = to_obj(bm, "Slats", M["Slat"])
bm = prism([(-0.5, -0.002), (0.5, -0.002), (0.5, SLAT_Y0), (-0.5, SLAT_Y0)], 0.0, WAINSCOT,
           lambda x, y, z: (x, y, z), caps=(False, True))
felt = to_obj(bm, "Felt", M["Felt"])
single = to_obj(slat_bm(0.0), "Slat", M["Slat"])

# ================================================================ OakRail: moulded cap rail, 1 m
rail2d = [(0.005, 1.150), (0.052, 1.150), (0.052, 1.160)]
rail2d += arc(0.0625, 1.160, 0.0105, 180, 90, 4)[1:]        # concave cove under the nose
rail2d += arc(0.0625, 1.1875, 0.0125, -90, 90, 8)            # half-round bullnose, front at 0.075
rail2d += [(0.0080, 1.200)]
rail2d += arc(0.0080, 1.197, 0.003, 90, 180, 2)[1:]          # eased back-top edge
bm = prism(rail2d, -0.5, 0.5, lambda w, z, x: (x, -w, z))
perim = [0.0]
for (a, b), (c, d) in zip(rail2d, rail2d[1:] + rail2d[:1]):
    perim.append(perim[-1] + math.hypot(c - a, d - b))
P = perim[-1]
key = {(round(w, 6), round(z, 6)): s / P for (w, z), s in zip(rail2d, perim)}


def rail_uv(co, f):
    if abs(f.normal.x) > 0.9:                                    # end caps
        return (-co.y / 0.08, (co.z - 1.15) / 0.05)
    return (co.x + 0.5, key.get((round(-co.y, 6), round(co.z, 6)), 0.0))


set_uv(bm, rail_uv)
rail = to_obj(bm, "Rail", M["Oak"])

# ================================================================ CoveLight: aluminium channel, diffuser on a 45 deg face
body = [(0.045, 3.355), (0.052, 3.355), (0.075, 3.378), (0.075, 3.385), (0.045, 3.385)]
bm = prism(body, -0.5, 0.5, lambda w, z, x: (x, -w, z))
bevel(bm, 0.0012, 2, lambda e: abs(e.verts[0].co.x - e.verts[1].co.x) > 0.5, min_angle=20)
channel_parts = [to_obj(bm, "ChannelBody", M["Aluminium"], "Channel")]
bm = prism([(0.0005, 3.350), (0.004, 3.350), (0.004, 3.390), (0.0005, 3.390)], -0.5, 0.5,
           lambda w, z, x: (x, -w, z))
bevel(bm, 0.0008, 1, lambda e: abs(e.verts[0].co.x - e.verts[1].co.x) > 0.5)
channel_parts.append(to_obj(bm, "WallRail", M["Aluminium"], "Channel"))
for bx in (-0.25, 0.25):
    bm = prism(rrect(0.016, 0.016, 0.002, 2, bx, 3.370), 0.004, 0.046, lambda x, z, w: (x, -w, z))
    channel_parts.append(to_obj(bm, "Bracket", M["Aluminium"], "Channel"))
for p in channel_parts:
    check_volume(p)
channel = join(channel_parts, "Channel")
# the opal lens bulging 1.6 mm out of the chamfer
A, B = Vector((0.0525, 3.3555)), Vector((0.0745, 3.3775))
nrm = Vector((1, -1)).normalized()
lens2d = []
for i in range(7):
    t = i / 6
    p = A.lerp(B, t) + nrm * 0.0016 * (1 - (2 * t - 1) ** 2)
    lens2d.append((p.x, p.y))
bm = bmesh.new()
ra = [bm.verts.new((-0.5, -w, z)) for w, z in lens2d]
rb = [bm.verts.new((0.5, -w, z)) for w, z in lens2d]
for i in range(6):
    f = bm.faces.new((ra[i], ra[i + 1], rb[i + 1], rb[i]))
    f.normal_update()
    if f.normal.dot(Vector((0, -nrm.x, nrm.y))) < 0:
        f.normal_flip()
glow = to_obj(bm, "Glow", M["Glow"])

# ================================================================ SlotLight: black trim, shallow reflector, convex diffuser
rings = [(0.050, 2.700, -0.0018), (0.104, 2.784, -0.0075), (0.106, 2.786, -0.0080), (0.114, 2.794, -0.0080),
         (0.118, 2.798, -0.0060), (0.120, 2.800, -0.0035), (0.120, 2.800, -0.0005)]
bm = bmesh.new()
loops = [[bm.verts.new((sx * hx, sy * hy, z)) for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
         for hx, hy, z in rings]
faces = []
for r0, r1 in zip(loops, loops[1:]):
    for i in range(4):
        faces.append(bm.faces.new((r0[i], r0[(i + 1) % 4], r1[(i + 1) % 4], r1[i])))
probe = faces[2 * 4]                       # a face of the flat lip bottom
probe.normal_update()
if probe.normal.z > 0:
    bmesh.ops.reverse_faces(bm, faces=faces)
housing = to_obj(bm, "Housing", M["SlotTrim"])
bm = bmesh.new()
xs = [-0.05 + 0.1 * i / 6 for i in range(7)]
zf = lambda x: -0.0018 - 0.0015 * (1 - (x / 0.05) ** 2)
ra = [bm.verts.new((x, -2.7, zf(x))) for x in xs]
rb = [bm.verts.new((x, 2.7, zf(x))) for x in xs]
for i in range(6):
    f = bm.faces.new((ra[i], ra[i + 1], rb[i + 1], rb[i]))
    f.normal_update()
    if f.normal.z > 0:
        f.normal_flip()
for row, sgn in ((ra, -1), (rb, 1)):       # end caps close the bow up to the reflector edge
    tops = [bm.verts.new((x, row[0].co.y, -0.0018)) for x in xs[1:-1]]
    f = bm.faces.new([row[0]] + row[1:-1] + [row[-1]] + tops[::-1])
    f.normal_update()
    if f.normal.y * sgn < 0:
        f.normal_flip()
diffuser = to_obj(bm, "Diffuser", M["Diffuser"])

# ================================================================ Speaker: white trim ring + domed grille (UVs for a dot texture)
trim = [(0.1380, -0.0005), (0.1380, -0.0026), (0.1390, -0.0040), (0.1410, -0.0055), (0.1460, -0.0060),
        (0.1520, -0.0058), (0.1570, -0.0045), (0.1600, -0.0020), (0.1600, -0.0005)]
bm = lathe2([(z, r) for r, z in trim], 48, "Z", (0, 0, 0))
face_down(bm)
spk_trim = to_obj(bm, "SpeakerTrim", M["SpeakerTrim"])
gr = [(0.1385, -0.0026), (0.1300, -0.0028), (0.1270, -0.0031)]
for r in (0.115, 0.095, 0.07, 0.045, 0.02):
    gr.append((r, -0.0031 - 0.0011 * (1 - (r / 0.127) ** 2)))
gr.append((0.0, -0.0042))
bm = lathe2([(z, r) for r, z in gr], 48, "Z", (0, 0, 0))
face_down(bm)
set_uv(bm, lambda co, f: (0.5 + co.x / 0.277, 0.5 + co.y / 0.277))
spk_grille = to_obj(bm, "SpeakerGrille", M["SpeakerGrille"])

# ================================================================ finish + nodes
for ob in (slats, felt, single, rail):
    check_volume(ob)
for ob in (slats, felt, single, rail, channel, housing, spk_trim, spk_grille):
    finish(ob, 40 if ob not in (housing,) else 30)
finish(glow, 60, weighted=False)
finish(diffuser, 60, weighted=False)
nodes = {
    "SlatPanel": node("SlatPanel", [felt, slats]),
    "OakRail": node("OakRail", [rail]),
    "CoveLight": node("CoveLight", [channel, glow]),
    "SlotLight": node("SlotLight", [housing, diffuser]),
    "Speaker": node("Speaker", [spk_trim, spk_grille]),
}
bpy.context.view_layer.update()
report([slats, felt, single, rail, channel, glow, housing, diffuser, spk_trim, spk_grille])
if EXPORT:
    export(os.path.join(OUTD, "wall-details.glb"))

# ================================================================ previews: a room corner assembled from the modules
if RENDER:
    def linked_copy(e, loc, rot=None):
        c = empty(e.name + "_p", loc)
        if rot:
            c.rotation_euler = rot
        for ch in e.children:
            d = ch.copy()
            bpy.context.collection.objects.link(d)
            parent(d, c)
        return c

    for e in nodes.values():
        e.location = (0, 0, -50)          # park the originals out of shot
    for x in (-1.0, 0.0, 1.0):
        linked_copy(nodes["SlatPanel"], (x, 0, 0))
        linked_copy(nodes["OakRail"], (x, 0, 0))
        linked_copy(nodes["CoveLight"], (x, 0, 0))
    for x in (-1.2, 1.3):
        linked_copy(nodes["SlotLight"], (x, -3.2, H))
    linked_copy(nodes["Speaker"], (0.1, -1.4, H))
    single.location = (0, 0, -50)
    bm = bmesh.new()
    quad(bm, (-1.5, 0, 0), (-1.5, 0, H), (1.5, 0, H), (1.5, 0, 0))
    me = bpy.data.meshes.new("PreviewShell")
    bm.to_mesh(me)
    ob = bpy.data.objects.new("PreviewShell", me)
    bpy.context.collection.objects.link(ob)
    me.materials.append(mat("PreviewPlaster", "#b4bfd2", 0.0, 0.92, cull=False))
    bm = bmesh.new()
    quad(bm, (-1.5, -6.5, H), (1.5, -6.5, H), (1.5, 0, H), (-1.5, 0, H))
    me = bpy.data.meshes.new("PreviewCeiling")
    bm.to_mesh(me)
    ob = bpy.data.objects.new("PreviewCeiling", me)
    bpy.context.collection.objects.link(ob)
    me.materials.append(mat("PreviewTiles", "#5a6482", 0.0, 0.95, cull=False))
    bm = bmesh.new()
    quad(bm, (-1.5, -6.5, 0), (1.5, -6.5, 0), (1.5, 0, 0), (-1.5, 0, 0))
    me = bpy.data.meshes.new("PreviewFloor")
    bm.to_mesh(me)
    ob = bpy.data.objects.new("PreviewFloor", me)
    bpy.context.collection.objects.link(ob)
    me.materials.append(mat("PreviewCarpet", "#2b3245", 0.0, 0.95, cull=False))
    area_light("Key", (1.2, -3.5, 3.0), (0, 0, 1.2), 500, 2.5)
    area_light("Fill", (-1.4, -2.5, 1.6), (0, 0, 1.4), 160, 2.5)
    area_light("Down", (0, -1.2, 3.3), (0, -1.2, 0), 120, 1.5)
    views = {
        "room": dict(cam_loc=(1.15, -4.6, 1.5), target=(-0.1, 0, 1.75), lens=26),
        "slats": dict(cam_loc=(0.62, -0.62, 1.42), target=(0.18, 0, 1.0), lens=34),
        "cove": dict(cam_loc=(0.45, -0.55, 3.05), target=(0.15, -0.04, 3.36), lens=40),
        "ceiling": dict(cam_loc=(0.55, -2.2, 2.55), target=(0.1, -1.4, H), lens=34),
    }
    for name in RENDER:
        shot(os.path.join(OUTD, f"walls_{name}.png"), world=(0.04, 0.045, 0.06), **views[name])
