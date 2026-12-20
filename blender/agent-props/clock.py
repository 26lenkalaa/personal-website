"""Round office wall clock for the clubhouse: navy lathe-turned case with a rolled bezel,
a slim brushed-silver trim ring, a flat UV-mapped dial ("Face") and an optional domed "Glass".

Blender Z-up, metres. The dial faces -Y (three.js +Z after the Y-up export).
Origin = clock centre (midpoint of the old cylinder case): Face at y=-0.021, case back at y=+0.027.
Hands and centre pin are left out (the site owns and animates them).

Run:  ./run_blender.sh agent-props/clock.py
      TAG=clock_r2 EXPORT=out/agent-props/clock.glb ./run_blender.sh agent-props/clock.py
"""
import sys, os, math
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import *
import numpy as np

reset()
SEG = int(os.environ.get("SEG", "96"))  # segments around the clock
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUTDIR = os.path.join(HERE, "out", "agent-props")
os.makedirs(OUTDIR, exist_ok=True)

R_FACE = 0.24
Y_FACE = -0.021


# ---------------------------------------------------------------- profile tools
def rounded(pts, closed=False, per_quarter=6):
    """pts: [(r, d, fillet)], d = distance in front of the origin (= -y).
    Returns [(r, d, sharp)] with every corner that has a fillet replaced by a circular arc."""
    n = len(pts)
    out = []
    for i in range(n):
        r, d, rad = pts[i][:3]
        kfix = pts[i][3] if len(pts[i]) > 3 else None
        P = np.array([r, d])
        has_prev = closed or i > 0
        has_next = closed or i < n - 1
        if rad <= 0 or not (has_prev and has_next):
            out.append((r, d, True))
            continue
        A0 = np.array(pts[(i - 1) % n][:2])
        B0 = np.array(pts[(i + 1) % n][:2])
        u1 = (P - A0) / np.linalg.norm(P - A0)
        u2 = (B0 - P) / np.linalg.norm(B0 - P)
        phi = math.acos(max(-1.0, min(1.0, float(u1 @ u2))))  # turn angle
        if phi < 1e-4:
            out.append((r, d, False))
            continue
        t = rad * math.tan(phi / 2)
        A = P - u1 * t
        B = P + u2 * t
        w = (u2 - u1) / np.linalg.norm(u2 - u1)
        O = P + w * rad / math.cos(phi / 2)
        a0 = math.atan2(*(A - O)[::-1])
        a1 = math.atan2(*(B - O)[::-1])
        da = (a1 - a0 + math.pi) % math.tau - math.pi
        k = kfix or max(2, math.ceil(abs(da) / (math.pi / 2) * per_quarter))
        for j in range(k + 1):
            a = a0 + da * j / k
            out.append((O[0] + rad * math.cos(a), O[1] + rad * math.sin(a), False))
    return out


def revolve(profile, name, mat, closed=False, sharp_deg=38):
    """Spin an (r, d, sharp) profile around the Y axis (dial facing -Y)."""
    bm = bmesh.new()
    rings = []
    for r, d, _ in profile:
        if r < 1e-7:
            rings.append([bm.verts.new((0, -d, 0))])
        else:
            rings.append([bm.verts.new((r * math.cos(a), -d, r * math.sin(a)))
                          for a in (i / SEG * math.tau for i in range(SEG))])
    m = len(rings)
    pairs = [(i, i + 1) for i in range(m - 1)] + ([(m - 1, 0)] if closed else [])
    for i, j in pairs:
        A, B = rings[i], rings[j]
        for k in range(SEG):
            k2 = (k + 1) % SEG
            if len(A) == 1:
                bm.faces.new((A[0], B[k], B[k2]))
            elif len(B) == 1:
                bm.faces.new((A[k], B[0], A[k2]))
            else:
                bm.faces.new((A[k], B[k], B[k2], A[k2]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # crisp creases where the profile turns sharply (all filleted corners stay smooth)
    pts = [np.array(p[:2]) for p in profile]
    for i in range(m):
        if not (closed or 0 < i < m - 1) or len(rings[i]) == 1:
            continue
        u1 = pts[i] - pts[i - 1]
        u2 = pts[(i + 1) % m] - pts[i]
        c = float(u1 @ u2) / (np.linalg.norm(u1) * np.linalg.norm(u2))
        if math.degrees(math.acos(max(-1, min(1, c)))) > sharp_deg:
            ring = set(rings[i])
            for e in bm.edges:
                if e.verts[0] in ring and e.verts[1] in ring:
                    e.smooth = False
    ob = obj_from_bmesh(bm, name, mat)
    return ob


# ---------------------------------------------------------------- materials
case_m = material("Case", srgb("#132257"), 0.0, 0.4)
rim_m = material("Rim", srgb("#c9ced6"), 1.0, 0.3)
face_m = material("Face", srgb("#f5f7fb"), 0.0, 0.55)
glass_m = material("Glass", srgb("#1a1d24"), 0.0, 0.04)
gb = glass_m.node_tree.nodes["Principled BSDF"]
gb.inputs["Alpha"].default_value = float(os.environ.get("GLASS_ALPHA", "0.1"))
gb.inputs["IOR"].default_value = 1.5
try:
    glass_m.surface_render_method = "BLENDED"
except Exception:
    glass_m.blend_method = "BLEND"
for m in (case_m, rim_m, face_m, glass_m):
    m.use_backface_culling = True

# ---------------------------------------------------------------- case (one lathe)
# (r, d, fillet): back plate -> rounded back edge -> side wall (slight taper to the back)
# -> seam groove between case and bezel -> rolled bezel -> inner wall -> dial seat
case_pts = [
    (0.0, -0.027, 0),
    (0.247, -0.027, 0.0120, 6),   # soft back edge
    (0.2555, 0.0262, 0.0012, 2),  # side wall up to the seam
    (0.2532, 0.0270, 0),          # seam groove between case body and bezel
    (0.2532, 0.0294, 0),
    (0.2600, 0.0302, 0.0016, 2),  # bezel foot
    (0.2600, 0.0460, 0.0125, 8),  # rolled outer crest
    (0.2360, 0.0460, 0.0060, 5),  # rounded inner lip
    (0.2360, 0.0190, 0),          # inner wall down to the dial seat
    (0.0, 0.0190, 0),
]
case = revolve(rounded(case_pts), "Case", case_m)

# ---------------------------------------------------------------- brushed trim ring
# sits on the dial edge (covers r 0.230..0.2366) so the dark outer ring of the canvas never shows
rim_pts = [
    (0.2300, 0.0200, 0),
    (0.2300, 0.0226, 0.0009, 2),
    (0.2326, 0.0240, 0.0016, 3),
    (0.2366, 0.0252, 0),
    (0.2366, 0.0200, 0),
]
rim = revolve(rounded(rim_pts, closed=True), "Rim", rim_m, closed=True)

# ---------------------------------------------------------------- dial (UV like three.js circleGeometry)
bm = bmesh.new()
uv = bm.loops.layers.uv.new("UVMap")
c = bm.verts.new((0, Y_FACE, 0))
ring = [bm.verts.new((R_FACE * math.cos(a), Y_FACE, R_FACE * math.sin(a)))
        for a in (i / SEG * math.tau for i in range(SEG))]
for k in range(SEG):
    f = bm.faces.new((c, ring[k], ring[(k + 1) % SEG]))
    for lp in f.loops:
        x, _, z = lp.vert.co
        lp[uv].uv = (0.5 + x / (2 * R_FACE), 0.5 + z / (2 * R_FACE))
face = obj_from_bmesh(bm, "Face", face_m)
assert face.data.polygons[0].normal.y < -0.99, "Face must point -Y"

# ---------------------------------------------------------------- glass (optional, separate)
GR = 0.2364
bm = bmesh.new()
nr = 4
cen = bm.verts.new((0, -0.0405, 0))
rings = []
for j in range(1, nr + 1):
    rr = GR * j / nr
    dd = 0.0380 + 0.0025 * (1 - (rr / GR) ** 2)  # a gentle dome, edge at y=-0.038
    rings.append([bm.verts.new((rr * math.cos(a), -dd, rr * math.sin(a)))
                  for a in (i / SEG * math.tau for i in range(SEG))])
for k in range(SEG):
    bm.faces.new((cen, rings[0][k], rings[0][(k + 1) % SEG]))
for j in range(nr - 1):
    A, B = rings[j], rings[j + 1]
    for k in range(SEG):
        k2 = (k + 1) % SEG
        bm.faces.new((A[k], B[k], B[k2], A[k2]))
glass = obj_from_bmesh(bm, "Glass", glass_m)
if glass.data.polygons[0].normal.y > 0:
    glass.data.flip_normals()

bpy.context.view_layer.update()
print("triangles:", tri_count())
for o in bpy.context.scene.objects:
    if o.type == "MESH":
        me = o.data
        me.calc_loop_triangles()
        ys = [v.co.y for v in me.vertices]
        rs = [math.hypot(v.co.x, v.co.z) for v in me.vertices]
        print(f"  {o.name}: tris={len(me.loop_triangles)} y=[{min(ys):.4f},{max(ys):.4f}] rmax={max(rs):.4f} uv={len(me.uv_layers)}")

# ---------------------------------------------------------------- preview dial (UV check only, never exported)
def preview_dial(size=512):
    N = size
    j, i = np.mgrid[0:N, 0:N].astype(np.float32)   # j = row from the BOTTOM, i = column
    s = N / 256.0
    dx, dy = (i + 0.5 - N / 2) / s, (j + 0.5 - N / 2) / s  # canvas px, y up
    img = np.zeros((N, N, 4), np.float32)
    img[..., 3] = 1
    r = np.hypot(dx, dy)
    img[r < 124] = (0.92, 0.94, 0.97, 1)
    navy = (0.007, 0.016, 0.1, 1)
    for k in range(12):
        a = k / 12 * math.tau
        rad = dx * math.sin(a) + dy * math.cos(a)
        tan = dx * math.cos(a) - dy * math.sin(a)
        L = 30 if k == 0 else (20 if k % 3 == 0 else 12)
        W = 5 if k == 0 else 3
        img[(np.abs(tan) < W) & (rad > 110 - L) & (rad < 110)] = navy
    img[np.hypot(dx - 70, dy) < 9] = (0.8, 0.05, 0.05, 1)   # red dot at 3 o'clock
    im = bpy.data.images.new("preview_dial", N, N)
    im.pixels.foreach_set(img.ravel())
    return im

im = preview_dial()
nt = face_m.node_tree
tex = nt.nodes.new("ShaderNodeTexImage")
tex.image = im
nt.links.new(tex.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])

bpy.context.scene.view_settings.exposure = float(os.environ.get("EXPOSURE", "-1.0"))
tag = os.environ.get("TAG", "clock_r1")
preview(os.path.join(OUTDIR, f"{tag}_front.png"), elev=0, azim=0, dist_scale=1.4)
preview(os.path.join(OUTDIR, f"{tag}_34.png"), elev=14, azim=48, dist_scale=1.4)
if os.environ.get("SIDE"):
    preview(os.path.join(OUTDIR, f"{tag}_side.png"), elev=6, azim=80, dist_scale=1.3)

# strip the preview texture: the exported Face is plain lily white
nt.nodes.remove(tex)
bpy.data.images.remove(im)
nt.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*srgb("#f5f7fb"), 1.0)

if os.environ.get("EXPORT"):
    export_glb(os.environ["EXPORT"], texcoords=True)
