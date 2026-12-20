"""Section sign plaque for Sign.tsx: a bevelled navy body, a raised polished-gold frame, a flat
text Face (UVs 0..1, the site draws the words) and a recessed shadow-gap mount behind.

Modelled at 1.0 m x 0.24 m; the site sizes it per sign. Origin = the centre of the plaque, exactly
where Sign.tsx puts its box centre. Blender -Y = front (three.js +Z).

All vertices stay out of the band |x| < 0.45, |z| < 0.07, so the site can 9-slice it (shift each
half outward) instead of scaling: corners and bevels keep their modelled size.

Env: RENDER=34,close,side,slice (default all) or none; EXPORT=1 (default).
"""
import sys, os, math
sys.path.append("/private/tmp/claude-501/s/511598467265/scratchpad/blender/agent-architecture")
from archlib import *

RENDER = [r for r in os.environ.get("RENDER", "34,close,side,slice").split(",") if r and r != "none"]
EXPORT = os.environ.get("EXPORT", "1") == "1"

reset()

W, H, R = 1.0, 0.24, 0.03
Y_BACK, Y_FRONT = 0.0045, -0.006          # body: 10.5 mm thick
Y_FACE = -0.0065                          # text face, 0.5 mm proud of the body front
MOUNT_BACK = 0.0125                       # shadow-gap mount, 8 mm deep
BAND_IN = 0.0195                          # frame centreline inset from the body edge
BAND_W = 0.017                            # band: 11 mm .. 28 mm in from the edge
BAND_R = 0.022                            # centreline corner radius
FACE_IN = 0.022                           # Face quad inset (its corners hide under the frame)

M = {
    "SignNavy": mat("SignNavy", "#0c1636", 0.0, 0.5),
    "SignGold": mat("SignGold", "#d4b062", 1.0, 0.17),
    "SignFace": mat("SignFace", "#0c1636", 0.1, 0.45),
    "SignMount": mat("SignMount", "#04060f", 0.0, 0.7),
}

# ---------------------------------------------------------------- body
bm = prism(rrect(W, H, R, 8), Y_BACK, Y_FRONT, lambda p, q, s: (p, s, q))
front = [e for e in bm.edges if all(abs(v.co.y - Y_FRONT) < 1e-7 for v in e.verts)]
back = [e for e in bm.edges if all(abs(v.co.y - Y_BACK) < 1e-7 for v in e.verts)]
bevel_edges(bm, front, 0.0042, 3, profile=0.62)
bevel_edges(bm, [e for e in back if e.is_valid], 0.0008, 1)
body = to_obj(bm, "Body", M["SignNavy"])

# ---------------------------------------------------------------- gold frame (profile swept round the plaque)
# (s inward from the band's outer edge, w height above the body front)
prof = [(0.0, 0.0), (0.0, 0.0016)]
prof += arc(0.0026, 0.0016, 0.0026, 180, 90, 5)[1:]          # outer bead -> top at w 0.0042
prof += [(0.0060, 0.0045), (0.0095, 0.0045)]                 # polished crown
prof += arc(0.0095, 0.0033, 0.0012, 90, 0, 3)[1:]           # shoulder down to w 0.0033
prof += [(0.0110, 0.0026), (0.0140, 0.0024)]                 # step: a narrow flat
prof += arc(0.0140, 0.0016, 0.0008, 90, 0, 2)[1:]
prof += [(0.0154, 0.0012), (0.0170, 0.0003), (0.0170, 0.0)]  # inner chamfered lip down to the face
profile = [(BAND_W / 2 - s, w) for s, w in prof]          # u = outward offset from the centreline
path = rrect(W - 2 * BAND_IN, H - 2 * BAND_IN, BAND_R, 8)
bm = sweep(path, profile, lambda a, b, w: (a, Y_FRONT - w, b))
frame = to_obj(bm, "Frame", M["SignGold"])

# ---------------------------------------------------------------- text face: one quad, UVs like three's PlaneGeometry
bm = bmesh.new()
uvl = bm.loops.layers.uv.new("UVMap")
fx, fz = W / 2 - FACE_IN, H / 2 - FACE_IN
f = bm.faces.new([bm.verts.new((x, Y_FACE, z)) for x, z in ((-fx, -fz), (fx, -fz), (fx, fz), (-fx, fz))])
f.normal_update()
if f.normal.y > 0:
    f.normal_flip()
assert f.normal.y < -0.99
for loop in f.loops:
    x, _, z = loop.vert.co
    # Blender v = 0 at the top -> glTF stores v = 1 at the top (three's plane convention, flipY = true)
    loop[uvl].uv = (0.0 if x < 0 else 1.0, 0.0 if z > 0 else 1.0)
face = to_obj(bm, "Face", M["SignFace"], smooth=False)

# ---------------------------------------------------------------- shadow-gap mount
bm = prism(rrect(W - 0.036, H - 0.036, 0.012, 4), Y_BACK - 0.0005, MOUNT_BACK, lambda p, q, s: (p, s, q))
bevel(bm, 0.0006, 1, lambda e: all(abs(v.co.y - MOUNT_BACK) < 1e-7 for v in e.verts))
mount = to_obj(bm, "Mount", M["SignMount"])

for ob in (body, frame, mount):
    finish(ob, 40)
finish(face, flat=True)

# 9-slice safety: nothing may sit in the stretch band
for ob in (body, frame, face, mount):
    for v in ob.data.vertices:
        assert abs(v.co.x) > 0.45 and abs(v.co.z) > 0.07, (ob.name, tuple(v.co))

report()
if EXPORT:
    export(os.path.join(OUTD, "sign.glb"))


# ---------------------------------------------------------------- previews
def nine_slice(obs, w, h):
    dx, dz = (w - W) / 2, (h - H) / 2
    for ob in obs:
        for v in ob.data.vertices:
            v.co.x += math.copysign(dx, v.co.x)
            v.co.z += math.copysign(dz, v.co.z)


def preview_text(txt, height, width):
    bpy.ops.object.text_add(location=(0, 0, 0))
    t = bpy.context.active_object
    t.data.body = txt
    t.data.align_x = "CENTER"
    t.data.align_y = "CENTER"
    t.data.space_character = 1.25
    t.data.size = 1.0
    bpy.ops.object.convert(target="MESH")
    t = bpy.context.active_object
    lo, hi = bbox_world(t)
    sc = height / (hi[1] - lo[1])
    if (hi[0] - lo[0]) * sc > width:
        sc = width / (hi[0] - lo[0])
    t.scale = (sc, sc, sc)
    t.rotation_euler = (math.pi / 2, 0, 0)
    t.location = (0, Y_FACE - 0.0002, 0)
    bpy.context.view_layer.update()
    lo, hi = bbox_world(t)
    t.location.x -= (lo[0] + hi[0]) / 2
    t.location.z -= (lo[2] + hi[2]) / 2
    m = mat("PreviewLetters", "#f5f7fb", 0.0, 0.5, emit="#f5f7fb", strength=0.5)
    t.data.materials.append(m)
    return t


if RENDER:
    wall = bpy.data.meshes.new("PreviewWall")
    bmw = bmesh.new()
    quad(bmw, (-1.2, 0.0225, -0.6), (1.2, 0.0225, -0.6), (1.2, 0.0225, 0.6), (-1.2, 0.0225, 0.6))
    bmw.to_mesh(wall)
    wob = bpy.data.objects.new("PreviewWall", wall)
    bpy.context.collection.objects.link(wob)
    wall.materials.append(mat("PreviewPlaster", "#b4bfd2", 0.0, 0.9, cull=False))
    txt = preview_text("CONTACT", 0.072, 0.8)
    studio_lights((0, 0, 0), 0.55, 0.55)
    views = {
        "34": dict(cam_loc=orbit((0, 0, 0), 1.9, 8, 28), target=(0, 0, 0), lens=60),
        "close": dict(cam_loc=orbit((0.44, 0, 0.07), 0.32, 22, 40), target=(0.44, 0, 0.07), lens=60),
        "side": dict(cam_loc=orbit((0.46, 0, 0.06), 0.30, 18, 62), target=(0.46, 0, 0.06), lens=60),
    }
    for name in RENDER:
        if name == "slice":
            continue
        shot(os.path.join(OUTD, f"sign_{name}.png"), world=(0.2, 0.21, 0.24), **views[name])
    if "slice" in RENDER:
        bpy.data.objects.remove(txt)
        nine_slice([body, frame, face, mount], 1.16, 0.22)
        txt = preview_text("PROJECTS", 0.066, 0.95)
        shot(os.path.join(OUTD, "sign_slice.png"), world=(0.2, 0.21, 0.24), cam_loc=orbit((0, 0, 0), 2.1, 4, 12), target=(0, 0, 0), lens=60)
