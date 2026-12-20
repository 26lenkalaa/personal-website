"""laptop.glb: a slim aluminium laptop, open on the locker bench.

Blender Z-up, metres. Origin = bottom centre of the base. Front (trackpad, screen face) = -Y.
The lid is its own object with its origin on the hinge axis; Bezel, Camera and Screen are
parented to it, so the site can animate the lid by rotating one node about its local X.
"""
import sys, os, math
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import *
from mathutils import Matrix, Vector
import numpy as np, random

reset()

# ---------------------------------------------------------------- dimensions
BW, BD, BH = 0.34, 0.23, 0.012           # base: width (x), depth (y), height (z)
BR = 0.0095                              # base corner radius in plan
HINGE = Vector((0.0, 0.112, BH))         # hinge axis (three.js (0, 0.012, -0.112))
LID_TILT = -0.32                         # rad about X; tips the top back toward +Y
LW, LH, LT = 0.34, 0.22, 0.0055          # lid width, height, thickness
LZ0 = -0.001                             # lid bottom edge (lid-local z), tucked into the hinge
LR = 0.0095                              # lid corner radius
SW, SH = 0.328, 0.205                    # screen (aspect exactly 1.6)
SZ0 = 0.0085                             # screen bottom edge (lid-local z)
DECK = BH                                # top of the deck

# ---------------------------------------------------------------- materials
alu = material("Aluminium", srgb("#b9c0cc"), 0.8, 0.35)
keys_m = material("Keys", srgb("#1b1f28"), 0.0, 0.6)
pad_m = material("Trackpad", srgb("#c3c9d3"), 0.35, 0.28)
spk_m = material("Speaker", srgb("#2c2f36"), 0.3, 0.75)
hinge_m = material("Hinge", srgb("#202328"), 0.6, 0.45)
bezel_m = material("Bezel", srgb("#050608"), 0.0, 0.08)
screen_m = material("Screen", srgb("#0d1326"), 0.0, 0.3)


# ---------------------------------------------------------------- helpers
def rr(cx, cy, hw, hh, r, seg):
    """Rounded rectangle outline, counter-clockwise, (seg+1) points per corner."""
    r = max(min(r, hw - 1e-5, hh - 1e-5), 1e-4)
    pts = []
    for k, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        ox, oy = cx + sx * (hw - r), cy + sy * (hh - r)
        for i in range(seg + 1):
            a = math.pi / 2 * (k + i / seg)
            pts.append((ox + r * math.cos(a), oy + r * math.sin(a)))
    return pts


def fillet_lo(r, n):
    """(inset, h) from the bottom face round to the side: arc centred at (r, r)."""
    return [(r - r * math.sin(t), r - r * math.cos(t)) for t in (math.pi / 2 * i / n for i in range(n + 1))]


def fillet_hi(r, H, n):
    """(inset, h) from the side round onto the top face at height H."""
    return [(r - r * math.sin(t), H - r + r * math.cos(t)) for t in (math.pi / 2 * (n - i) / n for i in range(n + 1))]


def slab(name, mat, W, D, R, profile, cseg=8, cx=0.0, cy=0.0, xf=None):
    """Loft rounded-rectangle rings through an (inset, h) profile; flat caps at both ends."""
    xf = xf or (lambda x, y, h: (x, y, h))
    bm = bmesh.new()
    rings = []
    for inset, h in profile:
        pts = rr(cx, cy, W / 2 - inset, D / 2 - inset, R - inset, cseg)
        rings.append([bm.verts.new(xf(x, y, h)) for x, y in pts])
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bmesh(bm, name, mat, smooth=True)
    weighted(ob)
    return ob


def weighted(ob):
    """Keep big flat faces flat while the fillets shade smoothly."""
    wn = ob.modifiers.new("WN", "WEIGHTED_NORMAL")
    wn.mode = "FACE_AREA"
    wn.weight = 50
    wn.keep_sharp = True
    apply_modifiers(ob)


def flat_plate(bm, pts, z_or_fn, flip=False):
    vs = [bm.verts.new(z_or_fn(x, y)) for x, y in pts]
    bm.faces.new(list(reversed(vs)) if flip else vs)


# ---------------------------------------------------------------- base
base_profile = fillet_lo(0.0028, 4) + fillet_hi(0.0008, BH, 3)
base = slab("Base", alu, BW, BD, BR, base_profile, cseg=8)

# ---------------------------------------------------------------- keyboard
P, G = 0.019, 0.003                 # key pitch and gap
KB_W = 14.5 * P
KB_X0 = -KB_W / 2 + G / 2
KB_Y0 = -0.0075                     # bottom edge of the bottom row
FN_H = 0.0085                       # function-row key height
K_BOT, K_MID, K_TOP = DECK - 0.00006, DECK + 0.00045, DECK + 0.00078
K_INSET, K_CH = 0.0003, 0.0012

bm = bmesh.new()


def key(x0, y0, w, h):
    """A low-poly key cap: chamfered-corner block with a small bevel on top, no bottom."""
    def ring(inset, z):
        c = max(K_CH - inset * 0.6, 0.0003)
        x1, y1, x2, y2 = x0 + inset, y0 + inset, x0 + w - inset, y0 + h - inset
        c = min(c, (x2 - x1) / 3, (y2 - y1) / 3)
        pts = [(x2, y1 + c), (x2, y2 - c), (x2 - c, y2), (x1 + c, y2), (x1, y2 - c), (x1, y1 + c), (x1 + c, y1), (x2 - c, y1)]
        return [bm.verts.new((px, py, z)) for px, py in pts]
    r0, r1, r2 = ring(0, K_BOT), ring(0, K_MID), ring(K_INSET, K_TOP)
    for a, b in ((r0, r1), (r1, r2)):
        for i in range(8):
            bm.faces.new((a[i], a[(i + 1) % 8], b[(i + 1) % 8], b[i]))
    bm.faces.new(r2)


def row(units, y0, h, x=KB_X0):
    for u in units:
        key(x, y0, u * P - G, h)
        x += u * P
    return x


full = P - G
rows_y = [KB_Y0 + i * P for i in range(5)]
# bottom row: fn ctrl opt cmd space cmd opt, then the inverted-T arrows
x = row([1, 1, 1, 1.25, 5, 1.25, 1], rows_y[0], full)
half = (full - 0.0015) / 2
key(x, rows_y[0], full, half)                          # left
key(x + P, rows_y[0], full, half)                      # down
key(x + P, rows_y[0] + half + 0.0015, full, half)      # up
key(x + 2 * P, rows_y[0], full, half)                  # right
row([2.25] + [1] * 10 + [2.25], rows_y[1], full)       # shift row
row([1.75] + [1] * 11 + [1.75], rows_y[2], full)       # caps row
row([1.5] + [1] * 12 + [1], rows_y[3], full)           # tab row
row([1] * 13 + [1.5], rows_y[4], full)                 # number row
row([1.5] + [1] * 12 + [1], rows_y[4] + P, FN_H)       # function row (esc ... touch id)
keys_ob = obj_from_bmesh(bm, "Keys", keys_m, smooth=False)
KB_TOP = rows_y[4] + P + FN_H

# ---------------------------------------------------------------- trackpad, speakers, ports
TP_W, TP_D = 0.155, 0.088
TP_CY = -BD / 2 + 0.0095 + TP_D / 2
bm = bmesh.new()
flat_plate(bm, rr(0, TP_CY, TP_W / 2 + 0.0007, TP_D / 2 + 0.0007, 0.0067, 6), lambda x, y: (x, y, DECK + 0.0001))
obj_from_bmesh(bm, "TrackpadGap", hinge_m, smooth=False)
bm = bmesh.new()
flat_plate(bm, rr(0, TP_CY, TP_W / 2, TP_D / 2, 0.006, 6), lambda x, y: (x, y, DECK + 0.0002))
obj_from_bmesh(bm, "Trackpad", pad_m, smooth=False)

SPK_W = 0.016
spk_cx = (KB_W / 2 - G / 2 + BW / 2) / 2
spk_cy = (KB_Y0 + KB_TOP) / 2
spk_h = KB_TOP - KB_Y0
bm = bmesh.new()
for s in (-1, 1):
    flat_plate(bm, rr(s * spk_cx, spk_cy, SPK_W / 2, spk_h / 2, 0.003, 4), lambda x, y: (x, y, DECK + 0.00012))
obj_from_bmesh(bm, "Speakers", spk_m, smooth=False)

# ports on the flat part of the sides: (side, y centre, length, height)
ports = [(-1, 0.066, 0.012, 0.0026), (-1, 0.040, 0.0088, 0.0026), (-1, 0.026, 0.0088, 0.0026), (-1, -0.07, 0.0034, 0.0034),
         (1, 0.072, 0.024, 0.0018), (1, 0.040, 0.0088, 0.0026), (1, 0.021, 0.014, 0.0032)]
bm = bmesh.new()
PZ = 0.0068
for s, cy, ln, ht in ports:
    pts = rr(cy, PZ, ln / 2, ht / 2, ht / 2 - 1e-5, 5)
    flat_plate(bm, pts, lambda y, z, s=s: (s * (BW / 2 + 0.0001), y, z), flip=(s < 0))
ports_ob = obj_from_bmesh(bm, "Ports", hinge_m, smooth=False)

# ---------------------------------------------------------------- hinge barrel
HR, HL = 0.0042, 0.296
hp = [(0.0, -HL / 2), (HR - 0.001, -HL / 2), (HR - 0.0003, -HL / 2 + 0.0003), (HR, -HL / 2 + 0.001),
      (HR, HL / 2 - 0.001), (HR - 0.0003, HL / 2 - 0.0003), (HR - 0.001, HL / 2), (0.0, HL / 2)]
hinge = lathe(hp, "Hinge", hinge_m, segments=20)
hinge.data.transform(Matrix.Translation(HINGE) @ Matrix.Rotation(math.pi / 2, 4, "Y"))
weighted(hinge)

# ---------------------------------------------------------------- lid (origin on the hinge axis)
# built in a plane: x across, y up the lid, h through it (0 = inner/screen face, LT = back)
lid_profile = fillet_lo(0.0006, 2) + fillet_hi(0.0018, LT, 3)
lid = slab("Lid", alu, LW, LH, LR, lid_profile, cseg=8, cy=LZ0 + LH / 2,
           xf=lambda x, y, h: (x, h - LT / 2, y))
FACE_Y = -LT / 2                                  # lid inner face (lid-local y)

def xz_plate(name, mat, pts, y):
    """A flat plate in the lid's XZ plane facing the front (-Y)."""
    bm = bmesh.new()
    vs = [bm.verts.new((px, y, pz)) for px, pz in pts]
    bm.faces.new(vs)                               # CCW seen from -Y -> normal -Y
    return obj_from_bmesh(bm, name, mat, smooth=False)

RIM = 0.0015
bezel = xz_plate("Bezel", bezel_m, rr(0, LZ0 + LH / 2, LW / 2 - RIM, LH / 2 - RIM, LR - RIM, 8), FACE_Y - 0.00025)
cam = xz_plate("Camera", hinge_m, rr(0, (SZ0 + SH + LZ0 + LH - RIM) / 2, 0.0011, 0.0011, 0.0011 - 1e-5, 3), FACE_Y - 0.00035)

# the screen: one quad, UV (0,0) bottom-left .. (1,1) top-right seen from the front
bm = bmesh.new()
sy = FACE_Y - 0.00045
corners = [(-SW / 2, SZ0), (SW / 2, SZ0), (SW / 2, SZ0 + SH), (-SW / 2, SZ0 + SH)]
vs = [bm.verts.new((cx_, sy, cz_)) for cx_, cz_ in corners]
f = bm.faces.new(vs)
uv = bm.loops.layers.uv.new("UVMap")
for loop in f.loops:
    co = loop.vert.co
    loop[uv].uv = ((co.x + SW / 2) / SW, (co.z - SZ0) / SH)
screen = obj_from_bmesh(bm, "Screen", screen_m, smooth=False)
print("screen normal:", tuple(round(c, 3) for c in screen.data.polygons[0].normal))

for ch in (bezel, cam, screen):
    ch.parent = lid
lid.location = HINGE
lid.rotation_euler = (LID_TILT, 0, 0)
bpy.context.view_layer.update()

# only the Screen carries a UV map
for o in bpy.context.scene.objects:
    if o.type == "MESH" and o.name != "Screen":
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])

print("triangles:", tri_count())
for o in sorted(bpy.context.scene.objects, key=lambda o: o.name):
    if o.type == "MESH":
        o.data.calc_loop_triangles()
        print(f"  {o.name:12s} {len(o.data.loop_triangles):5d} tris  mat={o.data.materials[0].name}  parent={o.parent.name if o.parent else '-'}")

# ---------------------------------------------------------------- preview screen image (removed before export)
def preview_image():
    W, H = 640, 400
    a = np.zeros((H, W, 4), np.float32)
    a[..., 3] = 1
    hexf = lambda h: [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    a[..., :3] = hexf("#0d1326")
    def box(x0, top, w, h, col):  # top-left origin, like a canvas; Blender rows start at the bottom
        a[H - top - h:H - top, x0:x0 + w, :3] = hexf(col)
    box(0, 0, W, 30, "#26304f")
    for i, c in enumerate(("#ff5f57", "#febc2e", "#28c840")):
        box(14 + i * 20, 10, 10, 10, c)
    random.seed(3)
    cols = ["#7aa2ff", "#c792ea", "#89ddff", "#c3e88d", "#ffcb6b", "#f78c6c"]
    for i in range(15):
        ind = random.choice([0, 0, 1, 1, 2, 3])
        n = random.randint(1, 3)
        x0 = 40 + ind * 28
        for j in range(n):
            w = random.randint(40, 150)
            box(x0, 52 + i * 22, w, 9, cols[(i + j) % len(cols)])
            x0 += w + 12
    img = bpy.data.images.new("ScreenPreview", W, H, alpha=True)
    img.pixels.foreach_set(a.ravel())
    nt = screen_m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 1.6
    return tex, img

tag = os.environ.get("TAG", "laptop")
views = os.environ.get("VIEWS", "34").split(",")
outdir = os.path.join(OUT, "agent-props")
os.makedirs(outdir, exist_ok=True)
if os.environ.get("PREVIEW", "1") == "1":
    tex, img = preview_image()
    presets = {
        "34": dict(elev=25, azim=25),
        "front": dict(elev=8, azim=0),
        "side": dict(elev=6, azim=90),
        "back": dict(elev=20, azim=160),
        "hinge": dict(elev=18, azim=35, dist_scale=0.42, target=Vector((0.1, 0.095, 0.016))),
        "kb": dict(elev=55, azim=10, dist_scale=0.8, target=Vector((0, -0.01, 0.012))),
    }
    for v in views:
        preview(os.path.join(outdir, f"{tag}_{v}.png"), **presets[v])
    # strip the preview image so nothing is embedded in the GLB
    screen_m.node_tree.nodes.remove(tex)
    bpy.data.images.remove(img)
    screen_m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0.0

if os.environ.get("EXPORT"):
    export_glb(os.environ["EXPORT"], texcoords=True)
