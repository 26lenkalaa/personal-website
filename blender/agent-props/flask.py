"""Erlenmeyer flask souvenir for the bookshelf: thick glass, blue liquid, white graduations.

Run: [EXPORT=out/agent-props/flask.glb] [TAG=flask_r1] ./run_blender.sh agent-props/flask.py
"""
import sys, os, math
BASE = "/private/tmp/claude-501/s/511598467265/scratchpad/blender"
sys.path.append(BASE)
sys.path.append(os.path.join(BASE, "agent-props"))
from common import *
from mathutils import Vector
import flask_profile as fp

TAG = os.environ.get("TAG", "flask_r1")
OUTDIR = os.path.join(OUT, "agent-props")
os.makedirs(OUTDIR, exist_ok=True)
SEG = 64
MARKS = os.environ.get("MARKS", "1") == "1"

reset()

# ---------------------------------------------------------------- materials
glass = material("Glass", srgb("#e8f1ff"), 0.0, 0.04)
gb = glass.node_tree.nodes["Principled BSDF"]
gb.inputs["Transmission Weight"].default_value = 1.0
gb.inputs["IOR"].default_value = 1.47          # borosilicate
glass.use_backface_culling = True              # closed solid: single-sided in glTF

liquid_m = material("Liquid", srgb("#5f8fe8"), 0.0, 0.12)
lb = liquid_m.node_tree.nodes["Principled BSDF"]
lb.inputs["Emission Color"].default_value = (*srgb("#2b4fa0"), 1.0)
lb.inputs["Emission Strength"].default_value = 0.3
liquid_m.use_backface_culling = True

marks_m = material("Marks", srgb("#e9edf2"), 0.0, 0.6)
marks_m.use_backface_culling = False           # thin decals, seen through the glass from behind too


# ---------------------------------------------------------------- lathe with optional sharp rings
def lathe2(points, name, mat, segments=SEG, sharp=()):
    bm = bmesh.new()
    verts = [bm.verts.new((r, 0, z)) for r, z in points]
    edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
    bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=segments, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for i in sharp:
        r, z = points[i]
        for e in bm.edges:
            if all(abs(v.co.z - z) < 1e-6 and abs(math.hypot(v.co.x, v.co.y) - r) < 1e-6 for v in e.verts):
                e.smooth = False
    return obj_from_bmesh(bm, name, mat)


flask = lathe2(fp.glass_profile(), "Flask", glass)
lpts, contact = fp.liquid_profile()
liquid = lathe2(lpts, "Liquid", liquid_m, sharp=(contact,))   # thin edge where the liquid meets the wall


# ---------------------------------------------------------------- printed marks on the front (-Y) of the cone
HOFF = 0.00025   # standoff above the glass


def cone_point(z, phi, v=0.0, h=HOFF):
    """Point on the outer cone at height z and azimuth phi, moved v up the slant and h off the surface."""
    r0 = fp.outer_cone_r(z)
    r = r0 - v * fp.sa + h * fp.ca
    zz = z + v * fp.ca + h * fp.sa
    return Vector((r * math.cos(phi), r * math.sin(phi), zz))


def face_out(bm, faces):
    flip = []
    for f in faces:
        c = f.calc_center_median()
        if f.normal.dot(Vector((c.x, c.y, 0.0))) < 0:
            flip.append(f)
    if flip:
        bmesh.ops.reverse_faces(bm, faces=flip)


if MARKS:
    bm = bmesh.new()
    FRONT = -math.pi / 2
    faces = []
    # graduations every 100 ml (300..900), longer at 400/600/800, left ends on one meridian
    PHI_L = FRONT - 0.36
    for ml in range(300, 1000, 100):
        z = fp.height_for_ml(ml)
        L = 0.011 if ml % 200 == 0 else 0.0065
        w = 0.0007
        r0 = fp.outer_cone_r(z)
        n = 8
        rows = []
        for v in (-w / 2, w / 2):
            rows.append([bm.verts.new(cone_point(z, PHI_L + (L * i / n) / r0, v)) for i in range(n + 1)])
        for i in range(n):
            faces.append(bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i])))
        print(f"tick {ml} ml at z={z:.4f}")
    # a white marking spot (rounded rectangle) to the right of the scale
    ZC, UC, PA, PB = 0.083, 0.010, 0.0062, 0.0042
    r0 = fp.outer_cone_r(ZC)
    centre = bm.verts.new(cone_point(ZC, FRONT + UC / r0))
    prev = None
    NP = 32
    for k in (1, 2, 3):
        f = k / 3
        ring = []
        for i in range(NP):
            t = i / NP * math.tau
            c, s = math.cos(t), math.sin(t)
            x = PA * f * math.copysign(abs(c) ** 0.4, c)
            y = PB * f * math.copysign(abs(s) ** 0.4, s)
            ring.append(bm.verts.new(cone_point(ZC, FRONT + (UC + x) / r0, y)))
        for i in range(NP):
            j = (i + 1) % NP
            if prev is None:
                faces.append(bm.faces.new((centre, ring[i], ring[j])))
            else:
                faces.append(bm.faces.new((prev[i], ring[i], ring[j], prev[j])))
        prev = ring
    face_out(bm, faces)
    obj_from_bmesh(bm, "Marks", marks_m)

bpy.context.view_layer.update()
print("triangles:", tri_count())
for o in bpy.context.scene.objects:
    if o.type == "MESH":
        print("mesh", o.name, [m.name for m in o.data.materials], "dims", tuple(round(x, 4) for x in o.dimensions), "verts", len(o.data.vertices))


# ---------------------------------------------------------------- previews
def gpu(s):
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


def studio(path, elev=10.0, azim=25.0, dist=0.62, lens=70, target=(0, 0, 0.1), size=640):
    """Glass needs something to refract: a light checker sweep and strip lights. All helpers are removed after."""
    s = bpy.context.scene
    gpu(s)
    s.render.resolution_x = s.render.resolution_y = size
    s.render.film_transparent = False
    world = bpy.data.worlds.new("Studio")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.55, 0.57, 0.6, 1)
    bg.inputs["Strength"].default_value = 0.22
    s.world = world
    helpers = []
    # sweep backdrop
    prof = [(-0.9, 0.0), (0.1, 0.0)] + [(0.1 + 0.15 * math.sin(t), 0.15 - 0.15 * math.cos(t)) for t in [i / 8 * math.pi / 2 for i in range(1, 9)]] + [(0.25, 1.0)]
    bm = bmesh.new()
    rows = [[bm.verts.new((x, y, z)) for (y, z) in prof] for x in (-1.0, 1.0)]
    for i in range(len(prof) - 1):
        bm.faces.new((rows[0][i], rows[1][i], rows[1][i + 1], rows[0][i + 1]))
    bmat = bpy.data.materials.new("PreviewBackdrop")
    bmat.use_nodes = True
    nt = bmat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.85
    chk = nt.nodes.new("ShaderNodeTexChecker")
    chk.inputs["Scale"].default_value = 40.0
    chk.inputs["Color1"].default_value = (0.36, 0.37, 0.4, 1)
    chk.inputs["Color2"].default_value = (0.25, 0.26, 0.29, 1)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nt.links.new(tc.outputs["Object"], chk.inputs["Vector"])
    nt.links.new(chk.outputs["Color"], bsdf.inputs["Base Color"])
    helpers.append(obj_from_bmesh(bm, "PreviewBackdrop", bmat))
    tgt = Vector(target)

    def area(name, loc, energy, size, size_y=None):
        L = bpy.data.lights.new(name, "AREA")
        L.energy = energy
        L.size = size
        if size_y:
            L.shape = "RECTANGLE"
            L.size_y = size_y
        ob = bpy.data.objects.new(name, L)
        s.collection.objects.link(ob)
        ob.location = loc
        ob.rotation_euler = (tgt - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        helpers.append(ob)

    area("Key", (0.45, -0.5, 0.6), 40, 0.4)
    area("StripL", (-0.42, -0.08, 0.2), 20, 0.06, 0.6)
    area("StripR", (0.38, 0.12, 0.22), 16, 0.06, 0.6)
    cam = bpy.data.cameras.new("Cam")
    cam.lens = lens
    cob = bpy.data.objects.new("Cam", cam)
    s.collection.objects.link(cob)
    e, a = math.radians(elev), math.radians(azim)
    cob.location = tgt + Vector((dist * math.cos(e) * math.sin(a), -dist * math.cos(e) * math.cos(a), dist * math.sin(e)))
    cob.rotation_euler = (tgt - cob.location).to_track_quat("-Z", "Y").to_euler()
    helpers.append(cob)
    s.camera = cob
    s.render.filepath = path
    s.view_settings.exposure = -1.3
    bpy.ops.render.render(write_still=True)
    s.view_settings.exposure = 0.0
    for ob in helpers:
        data = ob.data
        bpy.data.objects.remove(ob)
        if isinstance(data, bpy.types.Mesh):
            bpy.data.meshes.remove(data)
    bpy.data.materials.remove(bmat)


VIEWS = os.environ.get("VIEWS", "studio,front,close,dark").split(",")
if "studio" in VIEWS:
    studio(os.path.join(OUTDIR, f"{TAG}.png"))
if "front" in VIEWS:   # roughly how the shelf camera sees it: straight on, a little above
    studio(os.path.join(OUTDIR, f"{TAG}_front.png"), elev=8, azim=0)
if "close" in VIEWS:
    studio(os.path.join(OUTDIR, f"{TAG}_neck.png"), elev=18, azim=15, dist=0.26, target=(0, 0, 0.16))
if "base" in VIEWS:
    studio(os.path.join(OUTDIR, f"{TAG}_base.png"), elev=22, azim=-20, dist=0.36, target=(0, 0, 0.04))
if "dark" in VIEWS:
    preview(os.path.join(OUTDIR, f"{TAG}_dark.png"), elev=12, azim=30)
if os.environ.get("EXPORT"):
    stray = [o.name for o in bpy.context.scene.objects if o.type == "MESH" and o.name not in ("Flask", "Liquid", "Marks")]
    assert not stray, f"helper meshes left in the scene: {stray}"
    export_glb(os.environ["EXPORT"])
