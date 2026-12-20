"""Helpers for the cup trophies: smooth curves, swept handles, sharp-edge shading."""
import sys, os, math
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import *
from mathutils import Vector

OUT_DIR = os.path.join(OUT, "agent-cups")


def catmull(pts, n=10, closed=False):
    """Catmull-Rom through pts (tuples of any length). Returns Vectors, n per span."""
    P = [Vector(p) for p in pts]
    if closed:
        P = [P[-1]] + P + [P[0], P[1]]
    else:
        P = [P[0]] + P + [P[-1]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    if not closed:
        out.append(P[-2])
    return out


def sweep(ctrl, origin, u, v, sides=12, samples=8, name="Handle", mat=None, cap=True, smooth=True):
    """Sweep an elliptical tube along a curve lying in the plane spanned by u and v.

    ctrl: (s, t, a, b) control points: position origin + s*u + t*v, half-thickness a
    in the plane and half-width b across it.
    """
    origin, u, v = Vector(origin), Vector(u).normalized(), Vector(v).normalized()
    w = u.cross(v).normalized()
    pts = catmull(ctrl, samples)
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(pts):
        pos = origin + u * p[0] + v * p[1]
        q0, q1 = pts[max(i - 1, 0)], pts[min(i + 1, len(pts) - 1)]
        T = (u * (q1[0] - q0[0]) + v * (q1[1] - q0[1])).normalized()
        nn = T.cross(w).normalized()
        ring = []
        for k in range(sides):
            th = k / sides * math.tau
            ring.append(bm.verts.new(pos + nn * math.cos(th) * p[2] + w * math.sin(th) * p[3]))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((r0[k], r0[(k + 1) % sides], r1[(k + 1) % sides], r1[k]))
    if cap:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bmesh(bm, name, mat, smooth=smooth)


def sharp_by_angle(ob, deg=35):
    """Smooth shading, but keep creases sharper than deg (foot rims, lips)."""
    me = ob.data
    for p in me.polygons:
        p.use_smooth = True
    try:
        me.set_sharp_from_angle(angle=math.radians(deg))
    except Exception as e:
        print("set_sharp_from_angle failed:", e)


def rounded_box(size, center, name, mat, bevel=0.003, segments=3):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bmesh.ops.translate(bm, verts=bm.verts, vec=center)
    ob = obj_from_bmesh(bm, name, mat, smooth=True)
    b = ob.modifiers.new("Bevel", "BEVEL")
    b.width = bevel
    b.segments = segments
    b.limit_method = "NONE"
    try:
        b.harden_normals = True
    except Exception:
        pass
    apply_modifiers(ob)
    return ob


def join(objs, name):
    """Join objects into the first one and name it."""
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    return ob


def bounds():
    objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    lo = [min(min((o.matrix_world @ Vector(c))[i] for c in o.bound_box) for o in objs) for i in range(3)]
    hi = [max(max((o.matrix_world @ Vector(c))[i] for c in o.bound_box) for o in objs) for i in range(3)]
    return lo, hi


def report():
    lo, hi = bounds()
    print("BOUNDS lo", [round(x, 4) for x in lo], "hi", [round(x, 4) for x in hi])
    print("SIZE", [round(h - l, 4) for l, h in zip(lo, hi)])
    for o in bpy.context.scene.objects:
        if o.type == "MESH":
            me = o.data
            me.calc_loop_triangles()
            print("MESH", o.name, "tris", len(me.loop_triangles), "mats", [m.name for m in me.materials])
    print("TRIANGLES", tri_count())


def renders(tag, views):
    """views: list of (suffix, elev, azim[, dist_scale])."""
    if os.environ.get("RENDER", "1") != "1":
        return
    for v in views:
        suffix, elev, azim = v[:3]
        ds = v[3] if len(v) > 3 else 1.5
        preview(os.path.join(OUT_DIR, f"{tag}{suffix}.png"), elev=elev, azim=azim, dist_scale=ds)
