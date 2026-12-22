"""Team-talk table for the middle of the dressing room (CentreTable in src/components/clubhouse/CentreTable.tsx).

Blender Z-up, metres. Origin = floor, centred under the table.
three.js (x, y, z) = Blender (x, z, -y); Blender -Y is the front (towards the overview camera).

A low, solid light-oak bench table, 1.6 x 0.7 m and 0.45 m tall, like the one in
the foreground of an EA FC dressing room: a 60 mm top with a rounded-over upper
edge and a chamfered underside, two solid slab legs and a stretcher, on
brushed-steel sole plates. The club crest is inlaid in the top (the `Inlay`
square, flush with it; the site draws the crest onto it). On the top: a
tactics clipboard (the site draws the sheet) and a folded training bib; the
water bottles are cloned from clutter.glb on the site.

Materials: Oak (the site swaps in its photographic oak; UVs are in metres with
the grain along u), Steel, Inlay, Clipboard, Paper, Bib, BibTrim.

Env: PREVIEW=0 skips renders. OUTD=dir for the renders (the GLB goes to public/models).
"""
import sys, os, math
sys.path.append(os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")))
from common import *
from mathutils import Vector

reset()
HERE = os.path.dirname(os.path.abspath(__file__))
OUTD = os.environ.get("OUTD") or os.path.join(OUT, "agent-furniture")
os.makedirs(OUTD, exist_ok=True)
GLB = os.path.normpath(os.path.join(HERE, "..", "..", "..", "public", "models", "team-table.glb"))

M_OAK = material("Oak", srgb("#b48a5c"), 0.0, 0.5)
M_STEEL = material("Steel", srgb("#aeb6c4"), 1.0, 0.32)
M_INLAY = material("Inlay", srgb("#c9a55a"), 0.6, 0.35)
M_BOARD = material("Clipboard", srgb("#1a2550"), 0.0, 0.45)
M_PAPER = material("Paper", srgb("#f4f2ec"), 0.0, 0.8)
M_BIB = material("Bib", srgb("#d9b545"), 0.0, 0.85)
M_TRIM = material("BibTrim", srgb("#132257"), 0.0, 0.7)

TOP = 0.45            # table height
HX, HY = 0.80, 0.35   # top half-length, half-depth
T_TOP = 0.06          # top thickness


def rrect(cx, cy, hx, hy, r, na=6):
    """Rounded rectangle outline, counter-clockwise from above, starting at the front-right corner arc."""
    pts = []
    for (sx, sy, a0) in ((1, -1, -90), (1, 1, 0), (-1, 1, 90), (-1, -1, 180)):
        ox, oy = cx + sx * (hx - r), cy + sy * (hy - r)
        for k in range(na + 1):
            a = math.radians(a0 + 90 * k / na)
            pts.append((ox + r * math.cos(a), oy + r * math.sin(a)))
    return pts


def slab(name, mat, cx, cy, hx, hy, rc, prof, grain="x", na=6, rot=0.0, smooth_only=False):
    """A plan-rounded slab: rings of the outline inset by each (inset, z) of `prof` (bottom to top), capped."""
    bm = bmesh.new()
    rings = []
    for inset, z in prof:
        ring = rrect(0, 0, hx - inset, hy - inset, max(rc - inset, 0.0015), na)
        rings.append([bm.verts.new((x, y, z)) for x, y in ring])
    for A, B in zip(rings, rings[1:]):
        n = len(A)
        for k in range(n):
            bm.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bmesh(bm, name, mat)
    ob.rotation_euler.z = rot
    ob.location = (cx, cy, 0)
    metre_uvs(ob, grain)
    if not smooth_only:
        weighted(ob)
    return ob


def metre_uvs(ob, grain):
    """UVs in metres by each face's facing (box projection); the grain runs along u: x for the top, z for legs."""
    me = ob.data
    uv = me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        n = p.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            if ax == 2:
                u, v = c.x, c.y
            elif ax == 1:
                u, v = (c.x, c.z) if grain == "x" else (c.z, c.x)
            else:
                u, v = (c.y, c.z) if grain == "x" else (c.z, c.y)
            uv.data[li].uv = (u, v)


def weighted(ob):
    for p in ob.data.polygons:
        p.use_smooth = True
    m = ob.modifiers.new("WN", "WEIGHTED_NORMAL")
    m.mode = "FACE_AREA"
    m.weight = 100
    m.keep_sharp = True
    apply_modifiers(ob)


def roundover(z_top, r, inset0=0.0, n=6):
    """A quarter-round over the top edge: from the side (inset0) to the top face (inset0 + r)."""
    return [(inset0 + r - r * math.cos(math.radians(90 * k / n)), z_top - r + r * math.sin(math.radians(90 * k / n))) for k in range(n + 1)]


# ---------------------------------------------------------------- table
# the top: chamfered underside, straight edge, 14 mm round-over into the face
z0 = TOP - T_TOP
top_prof = [(0.007, z0), (0.0025, z0 + 0.0015), (0.0, z0 + 0.006)] + roundover(TOP, 0.014)
slab("Top", M_OAK, 0, 0, HX, HY, 0.045, top_prof, "x", na=8)

# two solid slab legs, inset from the ends, grain running up them
LEG_X, LEG_HX, LEG_HY = 0.6, 0.045, 0.285
FOOT = 0.022
leg_prof = [(0.004, FOOT), (0.0, FOOT + 0.004), (0.0, z0 - 0.004), (0.004, z0)]
for sx in (-1, 1):
    slab(f"Leg{'R' if sx > 0 else 'L'}", M_OAK, sx * LEG_X, 0, LEG_HX, LEG_HY, 0.012, leg_prof, "z")

# aprons under the top's front and back edges, set in from them, so the table reads as one solid piece
ap_prof = [(0.003, z0 - 0.085), (0.0, z0 - 0.082), (0.0, z0)]
for sy in (-1, 1):
    slab(f"Apron{'B' if sy > 0 else 'F'}", M_OAK, 0, sy * (LEG_HY - 0.03), LEG_X - LEG_HX + 0.002, 0.012, 0.004, ap_prof, "x")
# a broad stretcher between the legs, low and centred
st_prof = [(0.003, 0.12), (0.0, 0.123), (0.0, 0.197), (0.003, 0.2)]
slab("Stretcher", M_OAK, 0, 0.0, LEG_X - LEG_HX + 0.002, 0.045, 0.008, st_prof, "x")

# brushed-steel sole plates under the legs
for sx in (-1, 1):
    slab(f"Foot{'R' if sx > 0 else 'L'}", M_STEEL, sx * LEG_X, 0, LEG_HX + 0.006, LEG_HY + 0.012, 0.01,
         [(0.002, 0.0), (0.0, 0.002), (0.0, FOOT - 0.003), (0.003, FOOT)], "x")

# the crest's inlay: a square flush with the top (0.6 mm proud, so it never z-fights); UVs 0-1
INLAY = 0.62
bpy.ops.mesh.primitive_plane_add(size=INLAY, location=(0, 0.0, TOP + 0.0006))
inlay = bpy.context.active_object
inlay.name = "Inlay"
inlay.data.name = "Inlay"
inlay.data.materials.append(M_INLAY)
# the plane's default UVs run 0-1 with v towards +Y (the far side), so the crest stands upright to the camera

# ---------------------------------------------------------------- clipboard (right of the crest, turned a little)
CB = dict(x=0.53, y=-0.05, rot=math.radians(-14))
cb_w, cb_h, cb_t = 0.115, 0.16, 0.0045
slab("Clipboard", M_BOARD, CB["x"], CB["y"], cb_w, cb_h, 0.012,
     [(0.0008, TOP), (0.0, TOP + 0.0008), (0.0, TOP + cb_t - 0.0008), (0.0008, TOP + cb_t)], "x", rot=CB["rot"])
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0))
paper = bpy.context.active_object
paper.name = "ClipPaper"
paper.data.name = "ClipPaper"
paper.data.materials.append(M_PAPER)
paper.scale = (0.2, 0.27, 1)
bpy.ops.object.transform_apply(scale=True)
# below the clip: the sheet's top edge tucks under it
paper.location = (0, -0.018, TOP + cb_t + 0.0004)
paper.rotation_euler.z = 0
# the clip: a steel bar with a rolled lever, across the board's top edge
clip_y = cb_h - 0.025
clip = slab("Clip", M_STEEL, 0, clip_y, 0.048, 0.017, 0.006,
            [(0.001, TOP + cb_t), (0.0, TOP + cb_t + 0.001), (0.0, TOP + cb_t + 0.008), (0.004, TOP + cb_t + 0.012)], "x")
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.0045, radius2=0.0045, depth=0.07)
lever = obj_from_bmesh(bm, "ClipLever", M_STEEL)
lever.rotation_euler.y = math.pi / 2
lever.location = (0, clip_y + 0.004, TOP + cb_t + 0.016)
# put the sheet, clip and lever in the board's frame
board = bpy.data.objects["Clipboard"]
for o in (paper, clip, lever):
    p = Vector(o.location)
    c, s = math.cos(CB["rot"]), math.sin(CB["rot"])
    o.location = (CB["x"] + p.x * c - p.y * s, CB["y"] + p.x * s + p.y * c, p.z)
    o.rotation_euler.z += CB["rot"]

# ---------------------------------------------------------------- folded bib (left of the crest)
BIB = dict(x=-0.52, y=0.06, rot=math.radians(9))
for i, (hx, hy, t, dx, dy, dr) in enumerate(((0.125, 0.09, 0.011, 0.0, 0.0, 0.0), (0.118, 0.085, 0.012, 0.006, -0.004, 0.035))):
    zb = TOP + i * 0.0105
    r = t * 0.5
    prof = [(r * 0.9, zb), (r * 0.35, zb + r * 0.25), (0.0, zb + r * 0.8)] + roundover(zb + t, r * 1.1, 0.0, 5)
    o = slab(f"Bib{i}", M_BIB, 0, 0, hx, hy, 0.03, prof, "x", na=6, smooth_only=True)
    # the navy binding round the bib's folded edge: a thin band standing just proud of it
    tb = zb + t * 0.25
    trim = slab(f"BibTrim{i}", M_TRIM, 0, 0, hx, hy, 0.03,
                [(r * 0.2, tb - 0.0008), (-0.0012, tb), (-0.0012, tb + t * 0.4), (r * 0.2, tb + t * 0.4 + 0.0008)], "x", na=6, smooth_only=True)
    trim.location = (BIB["x"] + dx, BIB["y"] + dy, 0)
    trim.rotation_euler.z = BIB["rot"] + dr
    for p in o.data.polygons:
        p.use_smooth = True
    c, s = math.cos(BIB["rot"] + dr), math.sin(BIB["rot"] + dr)
    o.location = (BIB["x"] + dx, BIB["y"] + dy, 0)
    o.rotation_euler.z = BIB["rot"] + dr

bpy.context.view_layer.update()
for o in bpy.context.scene.objects:
    if o.type == "MESH":
        bpy.context.view_layer.objects.active = o
        for x in bpy.context.selected_objects:
            x.select_set(False)
        o.select_set(True)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        me = o.data
        lo = Vector((min(v.co[i] for v in me.vertices) for i in range(3))) + o.location
        hi = Vector((max(v.co[i] for v in me.vertices) for i in range(3))) + o.location
        me.calc_loop_triangles()
        print(f"OBJ {o.name:10s} tris={len(me.loop_triangles):5d} min=({lo.x:+.3f},{lo.y:+.3f},{lo.z:.4f}) max=({hi.x:+.3f},{hi.y:+.3f},{hi.z:.4f}) mats={[m.name for m in me.materials]}")
print("tris", tri_count())

export_glb(GLB, texcoords=True)

if os.environ.get("PREVIEW", "1") == "1":
    preview(os.path.join(OUTD, "team_table.png"), size=900, elev=24, azim=18, dist_scale=1.1)
    preview(os.path.join(OUTD, "team_table_low.png"), size=900, elev=8, azim=-30, dist_scale=1.0)
