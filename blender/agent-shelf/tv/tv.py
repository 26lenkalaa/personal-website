"""Wall TV above the trophy cabinet: a slim modern panel on a low-profile VESA wall mount.

Blender Z-up, metres, -Y is the front. The screen is a separate quad named "Screen" (1.0 x 0.58) centred on
the origin in the plane y = 0. The wall is the plane y = +0.086: the mount's rear face touches it.
Env: EXPORT=path writes the GLB (helpers and the UV check image are removed first, and the Screen UVs are
read back from the file); VIEWS=uvcheck,front,straight,back,side,mount,corner,cull_front,cull_back picks the
renders; TAG prefixes the PNGs.
"""
import sys, os, math, time, json, struct
sys.path.append("/private/tmp/claude-501/s/511598467265/scratchpad/blender")
from common import *
import bmesh
from mathutils import Vector, Matrix

OUTDIR = os.path.join(OUT, "agent-shelf")
os.makedirs(OUTDIR, exist_ok=True)
TAG = os.environ.get("TAG", "tv")
EXPORT = os.environ.get("EXPORT")
VIEWS = os.environ.get("VIEWS", "front,back,side").split(",")

reset()

SW, SH = 1.0, 0.58          # screen
WALL_Y = 0.086              # back wall plane (screen is 0.086 m in front of it)
B_SIDE, B_BOT = 0.008, 0.0155   # outer edge to screen edge (rim included)
RIM = 0.0016                # width of the metal rim seen from the front
YF = 0.0006                 # rim front (behind the screen plane)
YBZ = 0.0010                # bezel front
YB = 0.0080                 # panel back: a 7.4 mm panel
YH = 0.038                  # back of the electronics housing
OW, OH = SW + 2 * B_SIDE, SH + B_SIDE + B_BOT
OCZ = ((SH / 2 + B_SIDE) + (-SH / 2 - B_BOT)) / 2
RO = 0.004                  # outer corner radius

FRONT, BACK = Vector((0, -1, 0)), Vector((0, 1, 0))


def rrect(cx, cz, w, h, r, seg=6):
    """Rounded rectangle in the x-z plane as (x, z) points; every call has the same point layout."""
    pts = []
    for ox, oz, a0 in ((cx + w / 2 - r, cz - h / 2 + r, -90), (cx + w / 2 - r, cz + h / 2 - r, 0),
                       (cx - w / 2 + r, cz + h / 2 - r, 90), (cx - w / 2 + r, cz - h / 2 + r, 180)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((ox + r * math.cos(a), oz + r * math.sin(a)))
    return pts


def loop(bm, pts, y):
    return [bm.verts.new((x, y, z)) for x, z in pts]


def orient(f, want):
    f.normal_update()
    if f.normal.dot(want) < 0:
        f.normal_flip()


def outward(cx, cz, sign=1, extra=None):
    def fn(f):
        c = f.calc_center_median()
        v = Vector((c.x - cx, 0, c.z - cz)).normalized() * sign
        return v + extra if extra is not None else v
    return fn


def band(bm, A, B, want):
    fs = []
    n = len(A)
    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new((A[i], A[j], B[j], B[i]))
        orient(f, want(f) if callable(want) else want)
        fs.append(f)
    return fs


def cap(bm, L, want):
    f = bm.faces.new(L)
    orient(f, want)
    return f


def finish(bm, name, mats, smooth_angle=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    for m in mats:
        me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = smooth_angle is not None
    if smooth_angle is not None:
        me.set_sharp_from_angle(angle=math.radians(smooth_angle))
    return ob


# ---------------------------------------------------------------- materials
m_bezel = material("Bezel", srgb("#05070d"), 0.3, 0.22)
m_frame = material("Frame", srgb("#4a4e57"), 1.0, 0.3)
m_back = material("Back", srgb("#0f1013"), 0.0, 0.8)
m_mount = material("Mount", srgb("#0e0f12"), 0.45, 0.48)
m_screen = material("Screen", srgb("#04050a"), 0.0, 0.06)
for _m in (m_bezel, m_frame, m_back, m_mount, m_screen):
    _m.use_backface_culling = True

# ---------------------------------------------------------------- frame: the metal rim and the badge
bm = bmesh.new()
outer = lambda d: rrect(0, OCZ, OW - 2 * d, OH - 2 * d, RO - d)
A = loop(bm, outer(0.0006), YF)          # front chamfer
Bq = loop(bm, outer(0), YF + 0.0007)
C = loop(bm, outer(0), YB - 0.0006)
D = loop(bm, outer(0.0006), YB)          # back chamfer
E = loop(bm, outer(RIM), YF)             # inner lip, front
F = loop(bm, outer(RIM), YB)
out = outward(0, OCZ)
rim = []
rim += band(bm, A, Bq, outward(0, OCZ, extra=FRONT))
rim += band(bm, Bq, C, out)
rim += band(bm, C, D, outward(0, OCZ, extra=BACK))
rim += band(bm, D, F, BACK)
rim += band(bm, A, E, FRONT)
rim += band(bm, E, F, outward(0, OCZ, -1))
# the badge: a small metal plate centred on the bottom bezel
bz = (-SH / 2 + 0.001 + (-SH / 2 - B_BOT + RIM)) / 2
P0 = loop(bm, rrect(0, bz, 0.048, 0.0042, 0.0014, 3), YBZ - 0.0005)
P1 = loop(bm, rrect(0, bz, 0.048, 0.0042, 0.0014, 3), YBZ)
cap(bm, P0, FRONT)
band(bm, P0, P1, outward(0, bz))
frame = finish(bm, "Frame", [m_frame], smooth_angle=30)

# ---------------------------------------------------------------- bezel: black border, recess behind the glass, panel back
bm = bmesh.new()
inner = rrect(0, OCZ, OW - 2 * RIM, OH - 2 * RIM, RO - RIM)
S = rrect(0, 0, SW - 0.002, SH - 0.002, 0.0008)   # opening, 1 mm inside the screen edge
Bf = loop(bm, inner, YBZ)
Sf = loop(bm, S, YBZ)
Sr = loop(bm, S, 0.0035)
Bb = loop(bm, inner, YB)
band(bm, Bf, Sf, FRONT)
band(bm, Sf, Sr, outward(0, 0, -1))
cap(bm, Sr, FRONT)
back_cap = cap(bm, Bb, BACK)
back_cap.material_index = 1
bezel = finish(bm, "Bezel", [m_bezel, m_back])

# ---------------------------------------------------------------- housing: the deeper electronics box on the lower-middle back
bm = bmesh.new()
h0 = dict(cz=(-0.282 + 0.12) / 2, w=0.72, h=0.402, r=0.035)
h1 = dict(cz=(-0.245 + 0.05) / 2, w=0.60, h=0.295, r=0.025)
lerp = lambda k: {key: h0[key] + (h1[key] - h0[key]) * k for key in h0}
loops = []
for k, d in ((0, 0), (0.5, 0.55), (0.78, 0.85), (0.93, 0.97), (1, 1)):
    p = lerp(k)
    loops.append((loop(bm, rrect(0, p["cz"], p["w"], p["h"], p["r"], 6), YB + d * (YH - YB)), p["cz"]))
for (La, cza), (Lb, czb) in zip(loops, loops[1:]):
    band(bm, La, Lb, outward(0, (cza + czb) / 2, extra=BACK * 0.5))
Li = loop(bm, rrect(0, h1["cz"], h1["w"] - 0.016, h1["h"] - 0.016, h1["r"] - 0.008, 6), YH)
band(bm, loops[-1][0], Li, BACK)
cap(bm, Li, BACK)


def hbox(x0, x1, z0, z1, y0, y1, mat=0):
    g = bmesh.ops.create_cube(bm, size=1.0)
    for v in g["verts"]:
        v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0)))
    for f in {f for v in g["verts"] for f in v.link_faces}:
        f.material_index = mat


# I/O plate on the right of the back, its ports, the power inlet on the left, vent slots above the mount
hbox(0.198, 0.276, -0.218, -0.058, YH - 0.001, YH + 0.0012)
for z in (-0.078, -0.097, -0.116, -0.135):                      # HDMI
    hbox(0.2295, 0.2455, z - 0.0029, z + 0.0029, YH + 0.0011, YH + 0.0019, 1)
for z in (-0.158, -0.174):                                       # USB
    hbox(0.231, 0.244, z - 0.0026, z + 0.0026, YH + 0.0011, YH + 0.0019, 1)
hbox(0.2295, 0.2455, -0.205, -0.191, YH + 0.0011, YH + 0.0019, 1)  # LAN
hbox(-0.262, -0.238, -0.214, -0.198, YH - 0.001, YH + 0.0016, 1)   # power inlet
for i in range(13):
    x = -0.108 + i * 0.018
    hbox(x - 0.002, x + 0.002, 0.026, 0.041, YH - 0.0005, YH + 0.0004, 1)
housing = finish(bm, "Housing", [m_back, m_mount], smooth_angle=40)

# ---------------------------------------------------------------- mount: wall plate, rails, two arms, bolts
bm = bmesh.new()


def add_box(x0, x1, y0, y1, z0, z1):
    g = bmesh.ops.create_cube(bm, size=1.0)
    for v in g["verts"]:
        v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0)))


def add_cyl(x, z, y0, y1, r, seg):
    m = Matrix.Translation(((x, (y0 + y1) / 2, z))) @ Matrix.Rotation(math.pi / 2, 4, "X")
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=y1 - y0, matrix=m)


def add_prism_x(profile, x0, x1):
    """Extrude a (y, z) side profile along x."""
    a = [bm.verts.new((x0, y, z)) for y, z in profile]
    b = [bm.verts.new((x1, y, z)) for y, z in profile]
    bm.faces.new(a)
    bm.faces.new(list(reversed(b)))
    n = len(a)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], a[j], b[j], b[i]))


PL0, PL1 = WALL_Y - 0.003, WALL_Y       # wall plate, 3 mm steel
RL0 = PL0 - 0.012                        # rails stand 12 mm off the plate
TOP_R, BOT_R = (-0.005, 0.015), (-0.225, -0.205)
# wall plate: a frame with a lightening cut-out
po = loop(bm, rrect(0, -0.105, 0.47, 0.254, 0.008), PL0)
pi_ = loop(bm, rrect(0, -0.105, 0.39, 0.17, 0.010), PL0)
po_b = loop(bm, rrect(0, -0.105, 0.47, 0.254, 0.008), PL1)
pi_b = loop(bm, rrect(0, -0.105, 0.39, 0.17, 0.010), PL1)
band(bm, po, pi_, FRONT)
band(bm, po_b, pi_b, BACK)
band(bm, po, po_b, outward(0, -0.105))
band(bm, pi_, pi_b, outward(0, -0.105, -1))
# two horizontal rails (box section) on the plate
for z0, z1 in (TOP_R, BOT_R):
    add_box(-0.225, 0.225, RL0, PL0, z0, z1)
# lag screws in the plate's side uprights
for x in (-0.215, 0.215):
    for z in (-0.06, -0.15):
        add_cyl(x, z, PL0 - 0.0025, PL0, 0.0055, 12)
# arms: 4 mm strap bolted to the housing, a spacer to each rail, a hook over the top rail and a lock tab under the bottom one
Y0, Y1, YS, YT = YH, YH + 0.004, RL0, PL0 - 0.0015
arm = [
    (Y0, -0.235), (Y1, -0.235), (Y1, BOT_R[0] - 0.004), (YT, BOT_R[0] - 0.004), (YT, BOT_R[0]), (YS, BOT_R[0]),
    (YS, BOT_R[1]), (Y1, BOT_R[1]), (Y1, TOP_R[0]), (YS, TOP_R[0]), (YS, TOP_R[1]), (YT, TOP_R[1]),
    (YT, TOP_R[1] + 0.004), (Y1, TOP_R[1] + 0.004), (Y1, 0.040), (Y0, 0.040),
]
for x in (-0.15, 0.15):
    add_prism_x(arm, x - 0.015, x + 0.015)
    for z in (0.028, -0.172):        # VESA 300 x 200
        add_cyl(x, z, Y1, Y1 + 0.0012, 0.0085, 16)          # washer
        add_cyl(x, z, Y1 + 0.0012, Y1 + 0.0047, 0.0062, 6)  # hex head
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
mount = finish(bm, "Mount", [m_mount])
bev = mount.modifiers.new("Bevel", "BEVEL")
bev.width = 0.0006
bev.segments = 1
bev.limit_method = "ANGLE"
bev.angle_limit = math.radians(40)
apply_modifiers(mount)

# ---------------------------------------------------------------- screen: one quad, UVs 0..1 across it
me = bpy.data.meshes.new("Screen")
me.from_pydata([(-SW / 2, 0, -SH / 2), (SW / 2, 0, -SH / 2), (SW / 2, 0, SH / 2), (-SW / 2, 0, SH / 2)], [], [(0, 1, 2, 3)])
me.update()
uv = me.uv_layers.new(name="UVMap")
for li, l in enumerate(me.loops):
    co = me.vertices[l.vertex_index].co
    uv.data[li].uv = (co.x / SW + 0.5, co.z / SH + 0.5)
me.materials.append(m_screen)
screen = bpy.data.objects.new("Screen", me)
bpy.context.collection.objects.link(screen)
print("screen normal:", tuple(round(c, 3) for c in me.polygons[0].normal))

bpy.context.view_layer.update()
print("triangles:", tri_count())
for o in bpy.context.scene.objects:
    if o.type == "MESH":
        lo = [min((o.matrix_world @ Vector(c))[i] for c in o.bound_box) for i in range(3)]
        hi = [max((o.matrix_world @ Vector(c))[i] for c in o.bound_box) for i in range(3)]
        print(f"  {o.name:8s} x {lo[0]:+.4f}..{hi[0]:+.4f}  y {lo[1]:+.4f}..{hi[1]:+.4f}  z {lo[2]:+.4f}..{hi[2]:+.4f}")
TV_OBJS = [o for o in bpy.context.scene.objects if o.type == "MESH"]


# ---------------------------------------------------------------- previews
def uv_test_material():
    w, h = 256, 148
    img = bpy.data.images.new("UVCheck", w, h)
    px = []
    for j in range(h):            # Blender image rows start at the bottom
        for i in range(w):
            u, v = (i + 0.5) / w, (j + 0.5) / h
            r, g, b = u, v, 0.15
            if u < 0.2 and v > 0.72:   # white block: must land top-left on the screen
                r = g = b = 1.0
            if abs(u - 0.5) < 0.004 or abs(v - 0.5) < 0.006:
                r = g = b = 0.0
            px += [r, g, b, 1.0]
    img.pixels = px
    m = bpy.data.materials.new("UVTest")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    em = nt.nodes.new("ShaderNodeEmission")
    outn = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(tex.outputs["Color"], em.inputs["Color"])
    nt.links.new(em.outputs["Emission"], outn.inputs["Surface"])
    return m, img


def setup_studio():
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
    s.render.resolution_x = s.render.resolution_y = 640
    world = bpy.data.worlds.new("World")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.16, 0.16, 0.17, 1)
    bg.inputs["Strength"].default_value = 1.0
    s.world = world
    center, radius = Vector((0, 0.02, -0.005)), 0.6
    helpers = []

    def light(name, loc, energy, size):
        L = bpy.data.lights.new(name, "AREA")
        L.energy, L.size = energy, size
        ob = bpy.data.objects.new(name, L)
        s.collection.objects.link(ob)
        ob.location = loc
        ob.rotation_euler = (center - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        helpers.append(ob)
    r = radius * 6
    light("Key", center + Vector((r * 0.8, -r, r * 0.9)), 900 * radius ** 2 * 6, radius * 3)
    light("Fill", center + Vector((-r, -r * 0.6, r * 0.3)), 250 * radius ** 2 * 6, radius * 4)
    light("Rim", center + Vector((0, r, r * 0.6)), 600 * radius ** 2 * 6, radius * 3)
    # a wall slab behind the TV (its front face is the wall plane)
    bmw = bmesh.new()
    g = bmesh.ops.create_cube(bmw, size=1.0)
    for v in g["verts"]:
        v.co = Vector((v.co.x * 3.0, WALL_Y + 0.02 + v.co.y * 0.04, -0.2 + v.co.z * 2.4))
    wall = obj_from_bmesh(bmw, "WallHelper", material("WallGrey", srgb("#74777d"), 0.0, 0.85), smooth=False)
    helpers.append(wall)
    return helpers, wall


def shoot(path, elev, azim, dist, target, lens=50, ortho=None):
    s = bpy.context.scene
    cam = bpy.data.cameras.new("Cam")
    cam.lens = lens
    if ortho:
        cam.type = "ORTHO"
        cam.ortho_scale = ortho
    cob = bpy.data.objects.new("Cam", cam)
    s.collection.objects.link(cob)
    e, a = math.radians(elev), math.radians(azim)
    t = Vector(target)
    cob.location = t + Vector((dist * math.cos(e) * math.sin(a), -dist * math.cos(e) * math.cos(a), dist * math.sin(e)))
    cob.rotation_euler = (t - cob.location).to_track_quat("-Z", "Y").to_euler()
    s.camera = cob
    s.render.filepath = path
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print("rendered", path, f"{time.time() - t0:.1f}s")
    bpy.data.objects.remove(cob)


helpers, wall = setup_studio()
uvmat = uvimg = None
for view in VIEWS:
    if view == "uvcheck":    # temporary UV check image on the screen: white block must sit top-left, red grows right, green up
        uvmat, uvimg = uv_test_material()
        screen.data.materials[0] = uvmat
        wall.hide_render = False
        shoot(os.path.join(OUTDIR, f"{TAG}_uvcheck.png"), 6, 20, 1.75, (0, 0.03, -0.01))
        screen.data.materials[0] = m_screen
    elif view == "front":
        wall.hide_render = False
        shoot(os.path.join(OUTDIR, f"{TAG}_front.png"), 6, 28, 1.75, (0, 0.03, -0.01))
    elif view == "straight":
        wall.hide_render = False
        shoot(os.path.join(OUTDIR, f"{TAG}_straight.png"), 0, 0, 2.3, (0, 0, -0.004))
    elif view == "back":
        wall.hide_render = True
        shoot(os.path.join(OUTDIR, f"{TAG}_back.png"), 14, 148, 1.8, (0, 0.03, -0.04))
    elif view == "side":
        wall.hide_render = False
        shoot(os.path.join(OUTDIR, f"{TAG}_side.png"), 0, 90, 4.0, (0, 0.045, -0.004), ortho=0.7)
    elif view == "mount":    # the wall side, from behind and below (wall hidden): arms, hooks, rails, wall plate
        wall.hide_render = True
        shoot(os.path.join(OUTDIR, f"{TAG}_mount.png"), -18, 128, 1.05, (0.08, 0.06, -0.11))
    elif view == "corner":   # close-up of the bottom edge from a little below: bezel, badge, rim, panel depth
        wall.hide_render = False
        shoot(os.path.join(OUTDIR, f"{TAG}_corner.png"), -12, 24, 0.62, (0.12, 0.01, -0.26))
    elif view.startswith("cull"):   # workbench with backface culling: a flipped face shows as a hole
        sc = bpy.context.scene
        eng = sc.render.engine
        sc.render.engine = "BLENDER_WORKBENCH"
        sc.display.shading.show_backface_culling = True
        sc.display.shading.light = "STUDIO"
        sc.display.shading.color_type = "MATERIAL"
        wall.hide_render = True
        if view == "cull_front":
            shoot(os.path.join(OUTDIR, f"{TAG}_cull_front.png"), 10, 35, 1.75, (0, 0.03, -0.01))
        else:
            shoot(os.path.join(OUTDIR, f"{TAG}_cull_back.png"), 14, 148, 1.8, (0, 0.03, -0.04))
        sc.render.engine = eng
screen.data.materials[0] = m_screen

# ---------------------------------------------------------------- export
if EXPORT:
    for h in helpers:
        bpy.data.objects.remove(h)
    if uvmat:
        bpy.data.materials.remove(uvmat)
    for img in list(bpy.data.images):
        bpy.data.images.remove(img)
    for o in bpy.context.scene.objects:
        if o.type == "MESH" and o.name != "Screen":
            for l in list(o.data.uv_layers):
                o.data.uv_layers.remove(l)
    print("meshes:", sorted(o.name for o in bpy.context.scene.objects if o.type == "MESH"))
    print("materials:", sorted(m.name for m in bpy.data.materials if m.users))
    print("triangles:", tri_count())
    export_glb(EXPORT, texcoords=True)

    # raw glTF check: an uncompressed copy of the screen, to read the UVs three.js will get
    dbg = os.path.join(os.path.dirname(os.path.abspath(__file__)), "screen_debug.glb")
    for o in bpy.context.scene.objects:
        o.select_set(o.name == "Screen")
    bpy.ops.export_scene.gltf(filepath=dbg, export_format="GLB", use_selection=True, export_yup=True,
                              export_texcoords=True, export_normals=True, export_meshopt_compression_enable=False)
    data = open(dbg, "rb").read()
    jl = struct.unpack_from("<I", data, 12)[0]
    gj = json.loads(data[20:20 + jl])
    bin_ = data[20 + jl + 8:]
    prim = gj["meshes"][0]["primitives"][0]

    def read(acc_i, n):
        acc = gj["accessors"][acc_i]
        bv = gj["bufferViews"][acc["bufferView"]]
        off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        return [struct.unpack_from(f"<{n}f", bin_, off + 4 * n * i) for i in range(acc["count"])]
    P = read(prim["attributes"]["POSITION"], 3)
    T = read(prim["attributes"]["TEXCOORD_0"], 2)
    print("glTF screen verts (x, y, z) -> (u, v):")
    for p, t in zip(P, T):
        print(f"   ({p[0]:+.3f}, {p[1]:+.3f}, {p[2]:+.3f}) -> ({t[0]:.3f}, {t[1]:.3f})")
    print("glTF material:", gj["materials"][0])
    os.remove(dbg)

    # re-import the shipped GLB and read the Screen UVs back
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try:
        bpy.ops.import_scene.gltf(filepath=EXPORT)
        for o in bpy.context.scene.objects:
            if o.type == "MESH":
                me = o.data
                me.calc_loop_triangles()
                print(f"reimport {o.name}: {len(me.loop_triangles)} tris, mats {[m.name for m in me.materials]}, uv layers {len(me.uv_layers)}")
        sc = bpy.data.objects.get("Screen")
        if sc:
            uvl = sc.data.uv_layers.active
            for l in sc.data.loops:
                co = sc.matrix_world @ sc.data.vertices[l.vertex_index].co
                print(f"   reimported Blender ({co.x:+.3f}, {co.y:+.3f}, {co.z:+.3f}) -> uv {tuple(round(c, 3) for c in uvl.data[l.index].uv)}")
    except Exception as ex:
        print("re-import failed:", ex)
