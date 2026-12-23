"""The shirts' hanger: public/models/hanger.glb, for Lockers.tsx, and the collider drape.py lets the cloth fall onto.

Run with `[ENV=value ...] blender/run_blender.sh agent-jerseys/hanger.py` (one Blender job at a time); drape.py
imports the shape from here, so the shirt is simulated on exactly the hanger that's drawn.

A slim, contoured club hanger, as kit men use for match shirts: a navy moulded-plastic body about 7 mm thick, its
arms sloping like shoulders (about 17 degrees at the neck, 21 at the tips, the shirt pattern's own shoulder slope)
and curving a little forward, the tips rounded off and barely thicker than the arms; a chrome swivel hook rises
from a short boss at the centre and curls over the locker's rail. (It replaces jersey.py's walnut hanger, whose
2 cm flared tips and flat top squared the shirt's shoulders.)

Blender Z-up, metres; three.js (x, y, z) = Blender (x, z, -y). The origin is the <Shirt> group's origin, 0.42 m
under the rail's axis; the shirt's back faces Blender -Y (the room), so the tips curve towards +Y.

Output (OUT, default the scratchpad): hanger.glb, two meshes: HangerBody (material Plastic) and HangerHook
(material Chrome). About 1.3k triangles.

Env:
  VIEWS   comma list of preview renders: 34, front, side, top (default "34,front,side"); "none"
  EXPORT  "1" (default) writes hanger.glb
"""
import sys, os, math
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import *
import bpy, bmesh
from mathutils import Vector

def _smoothstep(e0, e1, x):
    t = min(max((x - e0) / (e1 - e0), 0.0), 1.0)
    return t * t * (3 - 2 * t)

RAIL_Z = 0.42              # the rail's axis above the origin (locker y 1.80 - shirt origin 1.38)
RAIL_R = 0.008
HL = 0.196                 # half length, to the tip (a 39 cm hanger; the shirt's shoulder seams are 44 cm apart)
HCAP = 0.010               # the rounded tip's length
# the top edge: nearly level across the neck, then sloping like shoulders (a smooth max of the level and a
# 22 degree line from X0), so the back of the collar can lie on it rather than the hanger arching up through it
T0 = float(os.environ.get("H_T0", "0.338"))
C_SLOPE = float(os.environ.get("H_SLOPE", "0.40"))
X0 = float(os.environ.get("H_X0", "0.085"))
R_NECK = float(os.environ.get("H_R", "0.025"))

def _ramp(X):
    d = abs(X) - X0
    return C_SLOPE * (math.sqrt(d * d + R_NECK * R_NECK) + d) / 2

def h_top(X):
    return T0 - (_ramp(X) - _ramp(0.0))

def h_height(X):
    """The body's depth, top to bottom edge: a deeper bridge under the hook, slim arms, a slightly fuller tip."""
    ax = abs(X)
    return 0.0165 + 0.0145 * math.exp(-(ax / 0.055) ** 2) + 0.0025 * _smoothstep(0.15, 0.185, ax)

def h_thick(X):
    """Front to back: 7 mm arms, a fuller boss under the hook, the tips just rounded out to 8.5 mm."""
    ax = abs(X)
    return 0.007 + 0.004 * math.exp(-(ax / 0.03) ** 2) + 0.0015 * _smoothstep(0.15, 0.185, ax)

def hanger_y(X):
    """The arms curve forward (+Y, towards the shirt's front) like shoulders: 1.3 cm at the tips."""
    return 0.020 * (X / 0.24) ** 2

def body_bmesh(grow=0.0, nm=40, seg=5):
    """The moulded body as a bmesh, `grow` metres bigger all round (for the collider's margin)."""
    b = bmesh.new()
    xs = []
    for k in range(0, 9):
        th = k / 8 * math.pi / 2
        xs.append((-(HL - HCAP) - HCAP * math.cos(th), math.sin(th)))
    for k in range(1, nm):
        xs.append((-(HL - HCAP) + 2 * (HL - HCAP) * k / nm, 1.0))
    for k in range(8, -1, -1):
        th = k / 8 * math.pi / 2
        xs.append(((HL - HCAP) + HCAP * math.cos(th), math.sin(th)))
    rings = []
    for X, sc in xs:
        t = h_thick(X) + 2 * grow
        hh = h_height(X) + 2 * grow
        zc = h_top(X) - h_height(X) / 2
        yc = hanger_y(X)
        r = min(0.48 * t, 0.48 * hh)
        pts = []
        for qy, qz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            cy, cz = qy * (t / 2 - r), qz * (hh / 2 - r)
            for j in range(seg):
                a = math.radians(a0 + 90 * j / (seg - 1))
                pts.append((cy + r * math.cos(a), cz + r * math.sin(a)))
        X2 = X * (1 + grow / HL)
        if sc < 1e-6:
            rings.append([b.verts.new((X2, yc, zc))] * len(pts))
        else:
            # the rounded tip: an ellipsoid cap, shrinking towards the end
            s2 = math.sqrt(sc)
            rings.append([b.verts.new((X2, yc + py * s2, zc + pz * s2)) for py, pz in pts])
    m = len(rings[0])
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(m):
            q = [r0[j], r0[(j + 1) % m], r1[(j + 1) % m], r1[j]]
            q = [v for k, v in enumerate(q) if v not in q[:k]]
            if len(q) >= 3:
                b.faces.new(q)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-7)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    return b

def hanger_body(name, mat=None, grow=0.0):
    return obj_from_bmesh(body_bmesh(grow), name, mat)

def tube(path, r, sides, name, mat, cap_end=True):
    b = bmesh.new()
    P = [Vector(p) for p in path]
    rings = []
    Bx = Vector((1, 0, 0))
    for i, p in enumerate(P):
        T = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        N = T.cross(Bx).normalized()
        rings.append([b.verts.new(p + r * (math.cos(a) * Bx + math.sin(a) * N)) for a in (k * math.tau / sides for k in range(sides))])
    if cap_end:
        T = (P[-1] - P[-2]).normalized()
        N = T.cross(Bx).normalized()
        for k in (1, 2, 3):
            th = k / 4 * math.pi / 2
            rings.append([b.verts.new(P[-1] + T * r * math.sin(th) + r * math.cos(th) * (math.cos(a) * Bx + math.sin(a) * N))
                          for a in (kk * math.tau / sides for kk in range(sides))])
        rings.append([b.verts.new(P[-1] + T * r)] * sides)
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(sides):
            q = [r0[j], r0[(j + 1) % sides], r1[(j + 1) % sides], r1[j]]
            q = [v for k, v in enumerate(q) if v not in q[:k]]
            if len(q) >= 3:
                b.faces.new(q)
    b.faces.new(rings[0][::-1])
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-7)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    return obj_from_bmesh(b, name, mat)

HOOK_R = 0.0024            # a 4.8 mm chrome wire
CURL_R = 0.0155
CURL_ZC = RAIL_Z + RAIL_R + HOOK_R - CURL_R     # the curl's inner top rests on the rail
BOSS_R = 0.0052
BOSS_H = 0.007

def hook(mat):
    """The swivel hook: up out of the boss, a soft S into the curl, and over the rail."""
    z0 = T0 - 0.008
    zA = CURL_ZC - 0.026
    path = [(0, 0, z0 + (zA - z0) * k / 6) for k in range(7)]
    p0, c0, c1, p1 = Vector((0, 0, zA)), Vector((0, 0, zA + 0.014)), Vector((0, -CURL_R, CURL_ZC - 0.014)), Vector((0, -CURL_R, CURL_ZC))
    for k in range(1, 9):
        t = k / 8
        p = (1 - t) ** 3 * p0 + 3 * t * (1 - t) ** 2 * c0 + 3 * t * t * (1 - t) * c1 + t ** 3 * p1
        path.append(tuple(p))
    for k in range(1, 21):
        th = math.radians(180 - 212 * k / 20)
        path.append((0, CURL_R * math.cos(th), CURL_ZC + CURL_R * math.sin(th)))
    hk = tube(path, HOOK_R, 10, "HangerHook", mat)
    # the chrome boss the hook swivels in, sat on the body's top
    zt = T0
    pts = [(0.0, zt - 0.004), (BOSS_R, zt - 0.004), (BOSS_R, zt + BOSS_H - 0.0018), (BOSS_R - 0.0012, zt + BOSS_H - 0.0003),
           (HOOK_R + 0.0008, zt + BOSS_H), (0.0, zt + BOSS_H)]
    boss = lathe(pts, "HangerBoss", mat, 20)
    for o in bpy.context.scene.objects:
        o.select_set(False)
    hk.select_set(True)
    boss.select_set(True)
    bpy.context.view_layer.objects.active = hk
    bpy.ops.object.join()
    return hk

def summary():
    for X in (0.0, 0.05, 0.093, 0.15, 0.19):
        h = 1e-4
        slope = math.degrees(math.atan(-(h_top(X + h) - h_top(X - h)) / (2 * h)))
        print(f"  hanger X {X:.3f}: top {h_top(X):.4f}, slope {slope:.1f} deg, depth {h_height(X) * 1000:.1f} mm, thick {h_thick(X) * 1000:.1f} mm")

if __name__ == "__main__":
    OUTD = os.environ.get("OUT", "/private/tmp/claude-501/s/511598467265/scratchpad/muse/kit/blender")
    os.makedirs(OUTD, exist_ok=True)
    VIEWS = [v for v in os.environ.get("VIEWS", "34,front,side").split(",") if v and v != "none"]
    reset()
    plastic = material("Plastic", srgb("#1b2a66"), 0.0, 0.38)
    chrome = material("Chrome", srgb("#e8ebf0"), 1.0, 0.12)
    body = hanger_body("HangerBody", plastic)
    hk = hook(chrome)
    summary()
    print("hanger tris", tri_count())
    if os.environ.get("EXPORT", "1") == "1":
        path = os.path.join(OUTD, "hanger.glb")
        export_glb(path)
    if VIEWS:
        rb = bmesh.new()
        bmesh.ops.create_cone(rb, cap_ends=True, segments=24, radius1=RAIL_R, radius2=RAIL_R, depth=0.5)
        rail = obj_from_bmesh(rb, "Rail", material("Steel", srgb("#aeb6c4"), 1.0, 0.25))
        rail.rotation_euler = (0, math.pi / 2, 0)
        rail.location = (0, 0, RAIL_Z)
        bpy.context.scene.view_settings.exposure = -1.0
        for v in VIEWS:
            kw = {"34": dict(elev=16, azim=32), "front": dict(elev=4, azim=0), "side": dict(elev=4, azim=90), "top": dict(elev=70, azim=10)}[v]
            preview(os.path.join(OUTD, f"hanger_{v}.png"), dist_scale=1.3, **kw)
