"""Helpers for headphones.py and cap.py: grid lofting into one bmesh, a lighter studio render."""
import bpy, bmesh, math, os
from mathutils import Vector

WD = "/private/tmp/claude-501/s/511598467265/scratchpad/blender"
OUTDIR = os.path.join(WD, "out", "agent-shelf")
os.makedirs(OUTDIR, exist_ok=True)


def grid(bm, rings, closed_u=True, closed_v=False, mat=0, smooth=True):
    """Quads between consecutive rings of BMVerts (all rings the same length)."""
    faces = []
    nr, n = len(rings), len(rings[0])
    for j in range(nr - 1 + (1 if closed_v else 0)):
        r0, r1 = rings[j], rings[(j + 1) % nr]
        for i in range(n if closed_u else n - 1):
            i1 = (i + 1) % n
            f = bm.faces.new((r0[i], r0[i1], r1[i1], r1[i]))
            f.material_index = mat
            f.smooth = smooth
            faces.append(f)
    return faces


def fan(bm, ring, centre_co, mat=0, smooth=True, flip=False):
    c = bm.verts.new(centre_co)
    faces = []
    n = len(ring)
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        f = bm.faces.new((a, b, c) if not flip else (b, a, c))
        f.material_index = mat
        f.smooth = smooth
        faces.append(f)
    return faces, c


def verts(bm, pts):
    return [bm.verts.new(p) for p in pts]


def finish(bm, name, mats):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def mat(name, hexcol, metallic=0.0, roughness=0.5):
    from common import material, srgb
    return material(name, srgb(hexcol), metallic, roughness)


def render_views(views, size=640, bg=0.09, floor_col=0.2):
    """Same lights/camera maths as common.preview, but a lighter grey world and a floor
    plane (left out of the framing, deleted afterwards). views = [(path, elev, azim, dist_scale)]."""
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
    s.view_settings.view_transform = "AgX"
    # common.preview's lights are tuned for gold/silver on black; at that level a 0.2 floor
    # renders white and navy turns periwinkle, so pull the exposure down to judge colours
    s.view_settings.exposure = -2.2
    world = bpy.data.worlds.new("World")
    world.use_nodes = True
    bgn = world.node_tree.nodes["Background"]
    bgn.inputs["Color"].default_value = (bg, bg, bg * 1.04, 1)
    bgn.inputs["Strength"].default_value = 1.0
    s.world = world
    objs = [o for o in s.objects if o.type == "MESH"]
    lo = Vector((min(min((o.matrix_world @ Vector(c))[i] for c in o.bound_box) for o in objs) for i in range(3)))
    hi = Vector((max(max((o.matrix_world @ Vector(c))[i] for c in o.bound_box) for o in objs) for i in range(3)))
    center = (lo + hi) / 2
    radius = (hi - lo).length / 2
    helpers = []
    # floor
    bm = bmesh.new()
    sz = radius * 30
    vs = [bm.verts.new((center.x + x * sz, center.y + y * sz, lo.z - 0.0001)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    bm.faces.new(vs)
    fm = bpy.data.materials.new("FloorTmp")
    fm.use_nodes = True
    b = fm.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (floor_col, floor_col, floor_col * 1.03, 1)
    b.inputs["Roughness"].default_value = 0.7
    fl = finish(bm, "FloorTmp", [fm])
    helpers.append(fl)

    def light(name, loc, energy, size):
        L = bpy.data.lights.new(name, "AREA")
        L.energy = energy
        L.size = size
        ob = bpy.data.objects.new(name, L)
        s.collection.objects.link(ob)
        ob.location = loc
        d = center - Vector(loc)
        ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        helpers.append(ob)
    r = radius * 6
    light("Key", center + Vector((r * 0.8, -r, r * 0.9)), 900 * radius ** 2 * 6, radius * 3)
    light("Fill", center + Vector((-r, -r * 0.6, r * 0.3)), 250 * radius ** 2 * 6, radius * 4)
    light("Rim", center + Vector((0, r, r * 0.6)), 600 * radius ** 2 * 6, radius * 3)
    cam = bpy.data.cameras.new("Cam")
    cam.lens = 70
    cob = bpy.data.objects.new("Cam", cam)
    s.collection.objects.link(cob)
    helpers.append(cob)
    s.camera = cob
    for path, elev, azim, ds in views:
        e, a = math.radians(elev), math.radians(azim)
        d = radius * ds * 2.2
        cob.location = center + Vector((d * math.cos(e) * math.sin(a), -d * math.cos(e) * math.cos(a), d * math.sin(e)))
        cob.rotation_euler = (center - cob.location).to_track_quat("-Z", "Y").to_euler()
        s.render.filepath = path
        bpy.ops.render.render(write_still=True)
    for o in helpers:
        bpy.data.objects.remove(o)


def tris(ob):
    me = ob.data
    me.calc_loop_triangles()
    return len(me.loop_triangles)


def bbox(ob):
    xs = [v.co for v in ob.data.vertices]
    lo = Vector((min(c.x for c in xs), min(c.y for c in xs), min(c.z for c in xs)))
    hi = Vector((max(c.x for c in xs), max(c.y for c in xs), max(c.z for c in xs)))
    return lo, hi


def text_mesh(body, size, bold=0.0, res=3):
    """2D triangulated text (builtin font), centred on the origin: (pts2d, faces2d)."""
    cu = bpy.data.curves.new("txt", "FONT")
    if cu.font is None:
        cu.font = bpy.data.fonts.load("<builtin>")
    cu.body = body
    cu.size = size
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    cu.offset = bold
    cu.resolution_u = res
    ob = bpy.data.objects.new("txt", cu)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = ev.to_mesh()
    pts = [(v.co.x, v.co.y) for v in me.vertices]
    faces = [list(p.vertices) for p in me.polygons]
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    return pts, faces


def emboss(bm, pts2d, faces2d, emap, matidx, top=0.00075, bottom=-0.0002):
    """Raise a flat 2D shape onto a surface. emap(s, h, offset) -> Vector, with (s, h) mapped so
    that counter-clockwise 2D faces face out of the surface. Top faces plus side walls."""
    def area(f):
        return sum(pts2d[a][0] * pts2d[b][1] - pts2d[b][0] * pts2d[a][1] for a, b in zip(f, f[1:] + f[:1]))
    faces2d = [f if area(f) > 0 else list(reversed(f)) for f in faces2d]
    tv = [bm.verts.new(emap(s, h, top)) for s, h in pts2d]
    bv = [bm.verts.new(emap(s, h, bottom)) for s, h in pts2d]
    fs, cnt = [], {}
    for f in faces2d:
        fs.append(bm.faces.new([tv[i] for i in f]))
        for a, b in zip(f, f[1:] + f[:1]):
            k = (min(a, b), max(a, b))
            cnt[k] = cnt.get(k, 0) + 1
    for f in faces2d:
        for a, b in zip(f, f[1:] + f[:1]):
            if cnt[(min(a, b), max(a, b))] == 1:
                fs.append(bm.faces.new((tv[b], tv[a], bv[a], bv[b])))
    for f in fs:
        f.material_index = matidx
        f.smooth = False
    return fs
