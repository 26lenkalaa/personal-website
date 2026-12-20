"""Shared geometry, finishing, report and preview helpers for the agent-architecture models.

Blender Z-up, metres. three.js (x, y, z) = Blender (x, z, -y); Blender -Y is the front.
"""
import sys, os, math
BASE = "/private/tmp/claude-501/s/511598467265/scratchpad/blender"
sys.path.append(BASE)
from common import *          # noqa: F401,F403
from mathutils import Vector, Matrix

OUTD = os.path.join(BASE, "out", "agent-architecture")
os.makedirs(OUTD, exist_ok=True)


# ---------------------------------------------------------------- materials
def mat(name, hexcol, metallic=0.0, roughness=0.5, emit=None, strength=1.0, cull=True):
    m = material(name, srgb(hexcol), metallic, roughness)
    if emit:
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Emission Color"].default_value = (*srgb(emit), 1.0)
        b.inputs["Emission Strength"].default_value = strength
    m.use_backface_culling = cull
    return m


# ---------------------------------------------------------------- 2D helpers
def arc(cx, cy, r, a0, a1, n):
    """Points on an arc, degrees, both ends included."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)),
             cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def rrect(wx, wy, r, n=4, cx=0.0, cy=0.0):
    """Rounded rectangle, CCW, starting at the right end of the top-right corner arc."""
    pts = []
    for qx, qy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        pts += arc(cx + qx * (wx / 2 - r), cy + qy * (wy / 2 - r), r, a0, a0 + 90, n)
    return pts


def signed_area(pts):
    return 0.5 * sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1]
                     for i in range(len(pts)))


def miters(path, closed=True):
    """Per-vertex offset vectors for a CCW planar polyline: offsetting a vertex by u * m moves
    every adjacent edge outward by exactly u (mitred corners)."""
    n = len(path)
    normals = []
    for i in range(n if closed else n - 1):
        (x0, y0), (x1, y1) = path[i], path[(i + 1) % n]
        d = Vector((x1 - x0, y1 - y0)).normalized()
        normals.append(Vector((d.y, -d.x)))
    out = []
    for i in range(n):
        if closed:
            a, b = normals[i - 1], normals[i % len(normals)]
        else:
            a = normals[max(i - 1, 0)]
            b = normals[min(i, len(normals) - 1)]
        out.append((a + b) / (1 + a.dot(b)))
    return out


# ---------------------------------------------------------------- solids
def prism(outline, s0, s1, to3d, caps=(True, True), bm=None):
    """Extrude a 2D outline (p, q) along s from s0 to s1; to3d(p, q, s) -> xyz. Faces outward."""
    bm = bm or bmesh.new()
    pts = outline if signed_area(outline) > 0 else outline[::-1]
    n = len(pts)
    lo = [bm.verts.new(to3d(p, q, s0)) for p, q in pts]
    hi = [bm.verts.new(to3d(p, q, s1)) for p, q in pts]
    sides = [bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i])) for i in range(n)]
    (p0, q0), (p1, q1) = pts[0], pts[1]
    nx, ny = (q1 - q0), -(p1 - p0)
    pm, qm = (p0 + p1) / 2, (q0 + q1) / 2
    exp = Vector(to3d(pm + nx, qm + ny, s0)) - Vector(to3d(pm, qm, s0))
    sides[0].normal_update()
    if sides[0].normal.dot(exp) < 0:
        bmesh.ops.reverse_faces(bm, faces=sides)
    axis = Vector(to3d(pts[0][0], pts[0][1], s1)) - Vector(to3d(pts[0][0], pts[0][1], s0))
    if caps[0]:
        f = bm.faces.new(lo)
        f.normal_update()
        if f.normal.dot(axis) > 0:
            f.normal_flip()
    if caps[1]:
        f = bm.faces.new(hi)
        f.normal_update()
        if f.normal.dot(axis) < 0:
            f.normal_flip()
    return bm


def loft(outlines, to3d, caps=(True, True), bm=None):
    """Loft equal-length outlines [(s, [(p, q)...]), ...]."""
    bm = bm or bmesh.new()
    rings = []
    for s, pts in outlines:
        pts = pts if signed_area(pts) > 0 else pts[::-1]
        rings.append([bm.verts.new(to3d(p, q, s)) for p, q in pts])
    n = len(rings[0])
    new = []
    for r0, r1 in zip(rings, rings[1:]):
        new += [bm.faces.new((r0[i], r0[(i + 1) % n], r1[(i + 1) % n], r1[i])) for i in range(n)]
    if caps[0]:
        new.append(bm.faces.new(rings[0]))
    if caps[1]:
        new.append(bm.faces.new(rings[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=new)
    return bm


def sweep(path, profile, to3d, closed_path=True, closed_profile=True, bm=None, outward_probe=None):
    """Sweep a 2D profile (u, w) along a planar CCW polyline `path` of (a, b) points.
    u is measured along the mitred outward offset, w is passed through: to3d(a, b, w) -> xyz.
    outward_probe(face_center, face_normal) -> True if the face orientation is correct; used on
    the first side face to orient everything (needed for open sweeps)."""
    bm = bm or bmesh.new()
    ms = miters(path, closed_path)
    rings = []
    for (a, b), m in zip(path, ms):
        rings.append([bm.verts.new(to3d(a + u * m.x, b + u * m.y, w)) for u, w in profile])
    npf = len(profile)
    faces = []
    pairs = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed_path else [])
    for r0, r1 in pairs:
        for k in range(npf if closed_profile else npf - 1):
            k1 = (k + 1) % npf
            faces.append(bm.faces.new((r0[k], r0[k1], r1[k1], r1[k])))
    if outward_probe is None:
        bmesh.ops.recalc_face_normals(bm, faces=faces)
    else:
        f = faces[0]
        f.normal_update()
        if not outward_probe(f.calc_center_median(), f.normal):
            bmesh.ops.reverse_faces(bm, faces=faces)
    return bm


def lathe2(hr, segments, axis, center, bm=None, phase=0.0):
    """Revolve (h, r) points around 'X'/'Y'/'Z' through center; r = 0 makes a pole. Faces outward."""
    bm = bm or bmesh.new()
    c = Vector(center)

    def P(h, r, a):
        u, v = r * math.cos(a), r * math.sin(a)
        if axis == "X":
            return c + Vector((h, u, v))
        if axis == "Y":
            return c + Vector((v, h, u))
        return c + Vector((u, v, h))

    rings = []
    for h, r in hr:
        if r < 1e-9:
            rings.append([bm.verts.new(P(h, 0, 0))] * segments)
        else:
            rings.append([bm.verts.new(P(h, r, phase + math.tau * i / segments)) for i in range(segments)])
    faces = []
    for r0, r1 in zip(rings, rings[1:]):
        for i in range(segments):
            j = (i + 1) % segments
            q = [r0[i], r0[j], r1[j], r1[i]]
            q = [v for k, v in enumerate(q) if v not in q[:k]]
            if len(q) >= 3:
                faces.append(bm.faces.new(q))
    ax = {"X": Vector((1, 0, 0)), "Y": Vector((0, 1, 0)), "Z": Vector((0, 0, 1))}[axis]
    score = 0.0
    for f in faces:
        f.normal_update()
        m = f.calc_center_median() - c
        radial = m - ax * m.dot(ax)
        score += f.normal.dot(radial) * f.calc_area()
    if score < 0:
        bmesh.ops.reverse_faces(bm, faces=faces)
    return bm


def bevel_edges(bm, edges, width, segs, profile=0.5):
    edges = [e for e in edges if e.is_valid]
    if edges:
        bmesh.ops.bevel(bm, geom=edges + list({v for e in edges for v in e.verts}), offset=width,
                        offset_type="OFFSET", segments=segs, profile=profile, affect="EDGES",
                        clamp_overlap=True)
    return bm


def bevel(bm, width, segs, pred=None, min_angle=40.0, profile=0.5):
    edges = [e for e in bm.edges if e.is_manifold and e.calc_face_angle(0) > math.radians(min_angle)
             and (pred is None or pred(e))]
    return bevel_edges(bm, edges, width, segs, profile)


def quad(bm, a, b, c, d):
    return bm.faces.new([bm.verts.new(p) for p in (a, b, c, d)])


# ---------------------------------------------------------------- objects
def to_obj(bm, name, m, group=None, smooth=True):
    ob = obj_from_bmesh(bm, name, m, smooth=smooth)
    ob["group"] = group or name
    return ob


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    return ob


def join_groups(order=None):
    groups = {}
    for o in list(bpy.context.scene.objects):
        if o.type == "MESH" and "group" in o:
            groups.setdefault(o["group"], []).append(o)
    out = {}
    for g in (order or sorted(groups)):
        if g in groups:
            out[g] = join(groups[g], g)
    return out


def finish(ob, angle=46, flat=False, weighted=True):
    me = ob.data
    for p in me.polygons:
        p.use_smooth = not flat
    if flat:
        return
    me.set_sharp_from_angle(angle=math.radians(angle))
    if weighted:
        m = ob.modifiers.new("WN", "WEIGHTED_NORMAL")
        m.keep_sharp = True
        m.mode = "FACE_AREA"
        apply_modifiers(ob)


def parent(child, par):
    child.parent = par
    child.matrix_parent_inverse = Matrix.Identity(4)


def empty(name, loc=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(e)
    e.location = loc
    e.empty_display_size = 0.05
    return e


# ---------------------------------------------------------------- report
def signed_volume(ob):
    me = ob.data
    me.calc_loop_triangles()
    vol = 0.0
    for t in me.loop_triangles:
        a, b, c = (me.vertices[i].co for i in t.vertices)
        vol += a.dot(b.cross(c)) / 6.0
    return vol


def check_volume(ob, warn_only=True):
    """Closed (or nearly closed) parts must have positive signed volume = outward normals."""
    v = signed_volume(ob)
    if v < -1e-9:
        print(f"!! NEGATIVE VOLUME {ob.name}: {v:.3e}")
    return v



def bbox_world(ob):
    mw = ob.matrix_world
    vs = [mw @ v.co for v in ob.data.vertices]
    lo = [min(v[i] for v in vs) for i in range(3)]
    hi = [max(v[i] for v in vs) for i in range(3)]
    return lo, hi


def report(objs=None):
    objs = objs or [o for o in bpy.context.scene.objects if o.type == "MESH"]
    total = 0
    print("=" * 78)
    for ob in objs:
        me = ob.data
        me.calc_loop_triangles()
        n = len(me.loop_triangles)
        total += n
        lo, hi = bbox_world(ob)
        print(f"{ob.name:16s} tris {n:5d}  mats {[m.name for m in me.materials]}  uv {len(me.uv_layers)}  "
              f"parent {ob.parent.name if ob.parent else '-'}  loc {tuple(round(c, 4) for c in ob.location)}")
        print(f"    blender X {lo[0]:+.4f}..{hi[0]:+.4f}  Y {lo[1]:+.4f}..{hi[1]:+.4f}  Z {lo[2]:+.4f}..{hi[2]:+.4f}")
        print(f"    three   x {lo[0]:+.4f}..{hi[0]:+.4f}  y {lo[2]:+.4f}..{hi[2]:+.4f}  z {-hi[1]:+.4f}..{-lo[1]:+.4f}")
    print("TOTAL TRIANGLES", total)
    print("=" * 78)
    return total


def export(path, texcoords=True):
    for o in bpy.context.scene.objects:
        o.select_set(o.type in ("MESH", "EMPTY"))
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True,
                              export_yup=True, export_texcoords=texcoords, export_normals=True,
                              export_cameras=False, export_lights=False,
                              export_meshopt_compression_enable=True)
    print("exported", path, os.path.getsize(path), "bytes")


# ---------------------------------------------------------------- previews
def _engine(size, samples=24):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples = samples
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
    if isinstance(size, tuple):
        s.render.resolution_x, s.render.resolution_y = size
    else:
        s.render.resolution_x = s.render.resolution_y = size
    s.render.film_transparent = False
    s.view_settings.view_transform = "AgX"
    return s


def area_light(name, loc, target, energy, size, color=(1, 1, 1), shape="SQUARE", size_y=None):
    s = bpy.context.scene
    L = bpy.data.lights.new(name, "AREA")
    L.energy = energy
    L.color = color
    if size_y:
        L.shape = "RECTANGLE"
        L.size, L.size_y = size, size_y
    else:
        L.size = size
    ob = bpy.data.objects.new(name, L)
    s.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    ob["preview"] = True
    return ob


def point_light(name, loc, energy, radius=0.05, color=(1, 1, 1)):
    s = bpy.context.scene
    L = bpy.data.lights.new(name, "POINT")
    L.energy = energy
    L.shadow_soft_size = radius
    L.color = color
    ob = bpy.data.objects.new(name, L)
    s.collection.objects.link(ob)
    ob.location = loc
    ob["preview"] = True
    return ob


def shot(path, cam_loc, target, lens=50, size=640, world=(0.03, 0.035, 0.05), world_strength=1.0, samples=24):
    """Render from an explicit camera with whatever preview lights are in the scene, then drop
    the camera (lights stay until clear_preview_lights)."""
    s = _engine(size, samples)
    w = bpy.data.worlds.get("PreviewWorld") or bpy.data.worlds.new("PreviewWorld")
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (*world, 1)
    bg.inputs["Strength"].default_value = world_strength
    s.world = w
    cam = bpy.data.cameras.new("Cam")
    cam.lens = lens
    cam.clip_start = 0.005
    cob = bpy.data.objects.new("Cam", cam)
    s.collection.objects.link(cob)
    cob.location = cam_loc
    cob.rotation_euler = (Vector(target) - Vector(cam_loc)).to_track_quat("-Z", "Y").to_euler()
    s.camera = cob
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cob)
    print("preview", path)


def studio_lights(center, radius, scale=1.0):
    """Key / fill / rim like common.preview, for shot()."""
    c = Vector(center)
    r = radius * 6
    e = 900 * radius ** 2 * 6 * scale
    area_light("Key", c + Vector((r * 0.8, -r, r * 0.9)), c, e, radius * 3)
    area_light("Fill", c + Vector((-r, -r * 0.6, r * 0.3)), c, e * 0.28, radius * 4)
    area_light("Rim", c + Vector((0, r, r * 0.6)), c, e * 0.67, radius * 3)


def clear_preview_lights():
    for o in [o for o in bpy.context.scene.objects if o.type == "LIGHT"]:
        bpy.data.objects.remove(o)


def orbit(center, dist, elev, azim):
    e, a = math.radians(elev), math.radians(azim)
    c = Vector(center)
    return c + Vector((dist * math.cos(e) * math.sin(a), -dist * math.cos(e) * math.cos(a), dist * math.sin(e)))
