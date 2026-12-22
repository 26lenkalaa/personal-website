"""Photoreal night-match stadium view: the backdrop at the far end of the players' tunnel.

Camera at the tunnel mouth on the near touchline, 1.5 m eye height, looking straight across the
pitch at the far stand. Portrait 768 x 1600, 55 deg vertical FOV, far touchline ~58% down.

World (Blender Z-up, metres): X along the touchlines, Y across the pitch (near touchline Y = 0,
far touchline Y = 68), the far stand beyond Y = 74.

Scene: striped, floodlit grass with painted markings; abstract navy/white LED boards (no text);
a two-tier stand of navy seats with a hospitality band between the tiers; ~9k instanced low-poly
spectators (one mesh, per-figure colour attribute); a roof with a white fascia and floodlight banks;
light volumetric haze; deep navy sky. Cycles on Metal, AgX, compositor Fog Glow at a low mix.

Env:
  OUTD     output folder (default the session scratchpad /stadium)
  NAME     file stem (default "stadium")
  PCT      resolution percentage (default 100; e.g. 25 for a test)
  SAMPLES  Cycles samples (default 192)
  WEBP=1   also write NAME.webp at quality 88 (default 1)
"""
import bpy, math, os, time
import numpy as np
from mathutils import Vector

OUTD = os.environ.get("OUTD", "/private/tmp/claude-501/s/511598467265/scratchpad/stadium")
NAME = os.environ.get("NAME", "stadium")
PCT = int(os.environ.get("PCT", "100"))
SAMPLES = int(os.environ.get("SAMPLES", "192"))
WEBP = os.environ.get("WEBP", "1") == "1"
os.makedirs(OUTD, exist_ok=True)
rng = np.random.default_rng(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.unit_settings.system = "METRIC"
COL = S.collection
STATS = {"tris": 0, "instances": 0}


def lin(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


# ------------------------------------------------------------------ mesh helpers
def mesh_from_quads(name, V, Q, mat=None, colors=None):
    """V (n,3) float, Q (m,4) int quads -> object. colors: optional (n,3) point colours 'Col'."""
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", np.asarray(V, np.float32).ravel())
    me.loops.add(Q.size)
    me.loops.foreach_set("vertex_index", np.asarray(Q, np.int32).ravel())
    me.polygons.add(len(Q))
    me.polygons.foreach_set("loop_start", np.arange(0, Q.size, 4, dtype=np.int32))
    me.update(calc_edges=True)
    me.validate()
    if colors is not None:
        a = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        c = np.ones((len(V), 4), np.float32)
        c[:, :3] = colors
        a.data.foreach_set("color", c.ravel())
    if mat:
        me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    COL.objects.link(ob)
    STATS["tris"] += 2 * len(Q)
    return ob


BOX_Q = np.array([[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]])


def box_verts(x0, x1, y0, y1, z0, z1, top_shrink=(0.0, 0.0), top_shift=0.0):
    """8 corners; top face optionally narrowed (sx, sy) for tapered shapes, or slid along x."""
    sx, sy = top_shrink
    d = top_shift
    return np.array([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
                     [x0 + sx + d, y0 + sy, z1], [x1 - sx + d, y0 + sy, z1], [x1 - sx + d, y1 - sy, z1], [x0 + sx + d, y1 - sy, z1]], float)


class Boxes:
    """Accumulates boxes into one quad mesh."""
    def __init__(self):
        self.V, self.Q = [], []
        self.n = 0

    def add(self, *a, **k):
        v = box_verts(*a, **k)
        self.V.append(v)
        self.Q.append(BOX_Q + self.n)
        self.n += 8

    def obj(self, name, mat):
        return mesh_from_quads(name, np.vstack(self.V), np.vstack(self.Q), mat)


def extrude_profile(name, prof, x0, x1, mat):
    """Closed YZ profile [(y, z)...] extruded along X (no end caps: never seen)."""
    n = len(prof)
    V = [(x0, y, z) for y, z in prof] + [(x1, y, z) for y, z in prof]
    Q = [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    return mesh_from_quads(name, np.array(V), np.array(Q), mat)


# ------------------------------------------------------------------ shader helpers
class NT:
    def __init__(self, name):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.t.nodes.clear()
        self.out = self.t.nodes.new("ShaderNodeOutputMaterial")

    def n(self, kind, **inputs):
        node = self.t.nodes.new(kind)
        for k, v in inputs.items():
            self.set(node.inputs[k], v)
        return node

    def set(self, sock, v):
        if hasattr(v, "is_output") or isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        elif isinstance(v, bpy.types.Node):
            self.t.links.new(v.outputs[0], sock)
        else:
            if isinstance(v, (tuple, list)) and len(v) == 3 and sock.type == "RGBA":
                v = (*v, 1.0)
            sock.default_value = v

    def math(self, op, a, b=0.0, c=None, clamp=False):
        node = self.t.nodes.new("ShaderNodeMath")
        node.operation = op
        node.use_clamp = clamp
        self.set(node.inputs[0], a)
        self.set(node.inputs[1], b)
        if c is not None:
            self.set(node.inputs[2], c)
        return node.outputs[0]

    def mix(self, fac, a, b, blend="MIX"):
        node = self.t.nodes.new("ShaderNodeMix")
        node.data_type = "RGBA"
        node.blend_type = blend
        self.set(node.inputs[0], fac)
        self.set(node.inputs[6], a)
        self.set(node.inputs[7], b)
        return node.outputs[2]

    def noise(self, vec, scale, detail=2.0, rough=0.5, dim="3D"):
        node = self.t.nodes.new("ShaderNodeTexNoise")
        node.noise_dimensions = dim
        if vec is not None:
            self.t.links.new(vec, node.inputs["Vector"])
        node.inputs["Scale"].default_value = scale
        node.inputs["Detail"].default_value = detail
        node.inputs["Roughness"].default_value = rough
        return node.outputs["Fac"]

    def bsdf(self, **inputs):
        b = self.n("ShaderNodeBsdfPrincipled", **inputs)
        self.t.links.new(b.outputs[0], self.out.inputs["Surface"])
        return b

    def coords(self, kind="Object"):
        return self.n("ShaderNodeTexCoord").outputs[kind]

    def xyz(self, vec):
        s = self.t.nodes.new("ShaderNodeSeparateXYZ")
        self.t.links.new(vec, s.inputs[0])
        return s.outputs


def plain(name, hexcol, rough=0.6, metal=0.0, noise_amt=0.0, scale=1.0):
    nt = NT(name)
    col = lin(hexcol)
    if noise_amt:
        f = nt.noise(nt.coords(), scale, 4.0, 0.6)
        c = nt.mix(1.0, col, nt.math("MULTIPLY_ADD", f, noise_amt * 2, 1.0 - noise_amt), "MULTIPLY")
        nt.bsdf(**{"Base Color": c, "Roughness": rough, "Metallic": metal})
    else:
        nt.bsdf(**{"Base Color": col, "Roughness": rough, "Metallic": metal})
    return nt.m


def emissive(name, hexcol, strength):
    nt = NT(name)
    e = nt.n("ShaderNodeEmission", Color=lin(hexcol), Strength=strength)
    nt.t.links.new(e.outputs[0], nt.out.inputs["Surface"])
    return nt.m


# ================================================================== PITCH
FAR = 68.0


def grass_material():
    nt = NT("Grass")
    p = nt.coords("Object")
    x, y, _ = nt.xyz(p)
    # mowing stripes: 12 bands parallel to the touchlines (5.67 m), with a faint cross-cut; edges wobble a little
    wob = nt.math("MULTIPLY_ADD", nt.noise(p, 0.5, 2.0), 0.12, -0.06)
    ys = nt.math("ADD", y, wob)
    band = nt.math("FLOORED_MODULO", nt.math("MULTIPLY", ys, 12 / FAR), 2.0)
    s_main = nt.math("GREATER_THAN", band, 0.999)
    band2 = nt.math("FLOORED_MODULO", nt.math("MULTIPLY", nt.math("ADD", x, 2.75), 1 / 5.5), 2.0)
    s_cross = nt.math("GREATER_THAN", band2, 0.999)
    stripe = nt.math("MULTIPLY_ADD", s_cross, 0.22, nt.math("MULTIPLY", s_main, 0.78))
    dark, light = lin("#16500c"), lin("#2a8016")
    base = nt.mix(stripe, dark, light)
    # large-scale tonal variation and slightly yellower worn patches
    v1 = nt.noise(p, 0.09, 3.0, 0.55)
    v2 = nt.noise(p, 1.6, 4.0, 0.6)
    tone = nt.math("MULTIPLY_ADD", v1, 0.42, 0.79)
    tone = nt.math("MULTIPLY", tone, nt.math("MULTIPLY_ADD", v2, 0.22, 0.89))
    base = nt.mix(1.0, base, nt.n("ShaderNodeCombineXYZ", X=tone, Y=tone, Z=tone).outputs[0], "MULTIPLY")
    # blade-scale speckle so close turf is not a flat colour
    vm = nt.t.nodes.new("ShaderNodeVectorMath")
    vm.operation = "MULTIPLY"
    nt.t.links.new(p, vm.inputs[0])
    vm.inputs[1].default_value = (0.12, 1.0, 1.0)            # mower grain runs along the bands
    grain = nt.noise(vm.outputs[0], 70.0, 1.0)
    sp = nt.math("MULTIPLY", nt.math("MULTIPLY_ADD", nt.noise(p, 160.0, 1.0), 2.0, 0.0),
                 nt.math("MULTIPLY_ADD", grain, 1.6, 0.2), clamp=False)
    sp = nt.math("MULTIPLY_ADD", nt.math("MULTIPLY", sp, nt.math("MULTIPLY_ADD", nt.noise(p, 18.0, 3.0), 0.8, 0.6)), 0.55, 0.45)
    base = nt.mix(1.0, base, nt.n("ShaderNodeCombineXYZ", X=sp, Y=sp, Z=sp).outputs[0], "MULTIPLY")
    wear = nt.math("MULTIPLY", nt.math("SUBTRACT", nt.noise(p, 0.22, 3.0), 0.55), 3.0, clamp=True)
    base = nt.mix(nt.math("MULTIPLY", wear, 0.35), base, lin("#5a6232"))
    # line markings (12 cm): touchlines, halfway, centre circle, centre spot
    def band_mask(v, c, hw):
        return nt.math("LESS_THAN", nt.math("ABSOLUTE", nt.math("SUBTRACT", v, c)), hw)
    inside = nt.math("MULTIPLY", nt.math("GREATER_THAN", y, -0.12), nt.math("LESS_THAN", y, FAR + 0.12))
    half = nt.math("MULTIPLY", band_mask(x, 0.0, 0.06), inside)
    t1 = band_mask(y, -0.06, 0.06)
    t2 = band_mask(y, FAR + 0.06, 0.06)
    dy = nt.math("SUBTRACT", y, FAR / 2)
    r = nt.math("SQRT", nt.math("ADD", nt.math("MULTIPLY", x, x), nt.math("MULTIPLY", dy, dy)))
    circ = band_mask(r, 9.15, 0.06)
    spot = nt.math("LESS_THAN", r, 0.11)
    lines = nt.math("MAXIMUM", nt.math("MAXIMUM", nt.math("MAXIMUM", half, t1), nt.math("MAXIMUM", t2, circ)), spot)
    paint = nt.mix(0.82, base, lin("#e9ecea"))
    col = nt.mix(lines, base, paint)
    # micro relief of the turf + slight unevenness of the surface
    h = nt.math("ADD", nt.math("MULTIPLY", nt.noise(p, 90.0, 6.0, 0.7), 1.0),
                nt.math("MULTIPLY", nt.noise(p, 0.6, 2.0), 6.0))
    bump = nt.n("ShaderNodeBump", Strength=0.5, Distance=0.006, Height=h)
    rough = nt.math("MULTIPLY_ADD", stripe, -0.12, 0.72)
    nt.bsdf(**{"Base Color": col, "Roughness": rough, "Specular IOR Level": 0.12,
               "Sheen Weight": 0.25, "Sheen Roughness": 0.45, "Sheen Tint": (0.35, 0.7, 0.2, 1.0),
               "Normal": bump.outputs[0]})
    return nt.m


pitch = mesh_from_quads("Pitch", np.array([[-90, -12, 0], [90, -12, 0], [90, 73.5, 0], [-90, 73.5, 0]]),
                        np.array([[0, 1, 2, 3]]), grass_material())
apron = mesh_from_quads("Apron", np.array([[-90, 73.5, 0], [90, 73.5, 0], [90, 76, 0], [-90, 76, 0]]),
                        np.array([[0, 1, 2, 3]]), plain("Apron", "#1e2a22", 0.85, noise_amt=0.15, scale=3))

# ================================================================== LED BOARDS (abstract, no text)
def led_material(name, strength, period=14.0):
    nt = NT(name)
    p = nt.coords("Object")
    x, _, z = nt.xyz(p)
    seg = nt.math("FLOOR", nt.math("DIVIDE", nt.math("ADD", x, 200), period))
    wn = nt.n("ShaderNodeTexWhiteNoise")
    wn.noise_dimensions = "1D"
    nt.set(wn.inputs["W"], seg)
    rnd = wn.outputs["Value"]
    t = nt.math("FRACT", nt.math("DIVIDE", nt.math("ADD", nt.math("ADD", x, 200), nt.math("MULTIPLY", z, 1.5)), period))
    # per-segment curve: soft sweeps and wide bands of navy -> white
    k = nt.math("MULTIPLY_ADD", rnd, 3.0, 0.6)
    g = nt.math("POWER", nt.math("PINGPONG", nt.math("MULTIPLY", t, 2.0), 1.0), k)
    wave = nt.math("MULTIPLY_ADD", nt.math("SINE", nt.math("MULTIPLY", t, nt.math("MULTIPLY_ADD", rnd, 9.0, 3.0))), 0.5, 0.5)
    g = nt.math("MULTIPLY", g, nt.math("MULTIPLY_ADD", wave, 0.5, 0.5))
    c = nt.mix(g, lin("#0b1430"), lin("#dfe6f2"))
    c = nt.mix(nt.math("MULTIPLY", nt.math("LESS_THAN", rnd, 0.12), 0.25), c, lin("#c9a24a"))  # a little warm gold
    e = nt.n("ShaderNodeEmission", Color=c, Strength=strength)
    b = nt.n("ShaderNodeBsdfPrincipled", **{"Base Color": (0.02, 0.02, 0.025, 1), "Roughness": 0.3})
    a = nt.n("ShaderNodeAddShader")
    nt.t.links.new(e.outputs[0], a.inputs[0])
    nt.t.links.new(b.outputs[0], a.inputs[1])
    nt.t.links.new(a.outputs[0], nt.out.inputs["Surface"])
    return nt.m


bx = Boxes()
bx.add(-90, 90, 72.0, 72.15, 0.0, 0.95)
mesh_from_quads("LEDBoards", np.vstack(bx.V), np.vstack(bx.Q), led_material("LED", 1.6))
bx = Boxes()   # board frames / legs (dark)
bx.add(-90, 90, 72.15, 72.6, 0.0, 0.08)
bx.add(-90, 90, 72.0, 72.18, 0.93, 1.0)
bx.obj("BoardFrame", plain("BoardFrame", "#0d0f14", 0.4, metal=0.6))

# ================================================================== STAND
W = 75.0                          # stand half width
CONC = plain("Concrete", "#6e7276", 0.85, noise_amt=0.25, scale=1.2)
DARK = plain("Shadowed", "#1b1f27", 0.8)
NAVY_CLAD = plain("NavyCladding", "#141d33", 0.45, metal=0.3, noise_amt=0.08, scale=0.5)
SEATM = plain("Seats", "#1a2747", 0.38, noise_amt=0.1, scale=6)

LOW = dict(y0=75.0, z0=1.15, rows=22, tread=0.80, riser=0.40)
UP = dict(y0=90.6, z0=14.3, rows=32, tread=0.80, riser=0.50)


def tier_profile(t, back_z):
    prof = [(t["y0"] - 0.25, 0.0 if t is LOW else t["z0"] - 2.4), (t["y0"] - 0.25, t["z0"] + 1.05)]
    prof += [(t["y0"], t["z0"] + 1.05), (t["y0"], t["z0"])]
    y, z = t["y0"], t["z0"]
    for i in range(t["rows"]):
        y += t["tread"]
        prof.append((y, z))
        z += t["riser"]
        prof.append((y, z))
    prof += [(y + 0.5, z), (y + 0.5, back_z), (y + 1.2, back_z), (y + 1.2, 0.0 if t is LOW else t["z0"] - 2.4)]
    return prof[::-1], y, z


lp, low_ye, low_ze = tier_profile(LOW, LOW["z0"] + LOW["rows"] * LOW["riser"] + 0.2)
extrude_profile("LowerTier", lp, -W, W, CONC)
up, up_ye, up_ze = tier_profile(UP, 0)
up = [(a, b) for a, b in up]
# upper tier is a raked slab: drop its back/bottom points to make an underside soffit
prof = [(UP["y0"] - 0.25, UP["z0"] - 2.4), (UP["y0"] - 0.25, UP["z0"] + 1.05), (UP["y0"], UP["z0"] + 1.05), (UP["y0"], UP["z0"])]
yy, zz = UP["y0"], UP["z0"]
for i in range(UP["rows"]):
    yy += UP["tread"]; prof.append((yy, zz)); zz += UP["riser"]; prof.append((yy, zz))
prof += [(yy + 0.6, zz), (yy + 0.6, zz + 3.2), (yy + 1.4, zz + 3.2), (yy + 1.4, UP["z0"] - 2.4 + 4.0)]
extrude_profile("UpperTier", prof[::-1], -W, W, CONC)
UP_TOP = zz

# front fascias
bx = Boxes()
bx.add(-W, W, LOW["y0"] - 0.45, LOW["y0"] - 0.25, 0.0, LOW["z0"] + 1.05)                # lower parapet
bx.add(-W, W, UP["y0"] - 0.45, UP["y0"] - 0.25, UP["z0"] - 2.45, UP["z0"] - 1.35)        # upper fascia trim
bx.add(-W, W, UP["y0"] - 0.45, UP["y0"] - 0.25, UP["z0"] - 0.15, UP["z0"] + 1.05)
bx.obj("Fascias", NAVY_CLAD)
bx = Boxes()
bx.add(-W, W, UP["y0"] - 0.5, UP["y0"] - 0.45, UP["z0"] - 1.35, UP["z0"] - 0.15)
mesh_from_quads("TierLED", np.vstack(bx.V), np.vstack(bx.Q), led_material("TierLED", 1.0, 22.0))

# hospitality band between the tiers: warm glazing with mullions, set back under the overhang
def glazing():
    nt = NT("Glazing")
    p = nt.coords("Object")
    br = nt.n("ShaderNodeTexBrick", Scale=1.0, **{"Mortar Size": 0.06, "Bias": 0.0})
    br.offset = 0.0
    br.squash = 1.0
    br.inputs["Brick Width"].default_value = 1.8
    br.inputs["Row Height"].default_value = 3.6
    nt.t.links.new(p, br.inputs["Vector"])
    v = nt.noise(p, 0.15, 2.0)
    warm = nt.mix(nt.math("MULTIPLY_ADD", v, 1.0, -0.2), lin("#f2c58a"), lin("#e9ecf2"))
    lit = nt.math("MULTIPLY", nt.math("SUBTRACT", 1.0, br.outputs["Fac"]), nt.math("MULTIPLY_ADD", v, 1.4, 0.0, clamp=True))
    e = nt.n("ShaderNodeEmission", Color=warm, Strength=nt.math("MULTIPLY", lit, 0.9))
    b = nt.n("ShaderNodeBsdfPrincipled", **{"Base Color": (0.01, 0.012, 0.016, 1), "Roughness": 0.15})
    a = nt.n("ShaderNodeAddShader")
    nt.t.links.new(e.outputs[0], a.inputs[0]); nt.t.links.new(b.outputs[0], a.inputs[1])
    nt.t.links.new(a.outputs[0], nt.out.inputs["Surface"])
    return nt.m


gl = Boxes()
gl.add(-W, W, low_ye + 0.55, low_ye + 0.6, low_ze + 0.2, UP["z0"] - 2.4)
gl.obj("Hospitality", glazing())
sof = Boxes()   # soffit under the upper tier
sof.add(-W, W, low_ye - 3.0, low_ye + 2.0, UP["z0"] - 2.6, UP["z0"] - 2.4)
sof.obj("Soffit", DARK)

# aisles every N seats; vomitories in the lower tier
SEAT_W = 0.5
AISLE_EVERY, AISLE_W = 28, 1.2
blk = AISLE_EVERY * SEAT_W + AISLE_W


def seat_xs():
    xs = []
    x = -W + 0.6
    while x < W - 0.6:
        for i in range(AISLE_EVERY):
            xs.append(x + i * SEAT_W + SEAT_W / 2)
        x += blk
    return np.array([v for v in xs if v < W - 0.3])


XS = seat_xs()
VOMS = [v for v in np.arange(-W + 0.6 + blk * 1.5, W, blk * 3)]   # centred on blocks
VOM_ROWS = (9, 12)

seats = Boxes()
vom = Boxes()
rows_all = []   # (tier, row, y_back, z_tread, xs)
for tname, t in (("low", LOW), ("up", UP)):
    for r in range(t["rows"]):
        yb = t["y0"] + (r + 1) * t["tread"]
        zt = t["z0"] + r * t["riser"]
        xs = XS
        if tname == "low" and VOM_ROWS[0] <= r < VOM_ROWS[1]:
            keep = np.ones(len(xs), bool)
            for vx in VOMS:
                keep &= np.abs(xs - vx) > 1.6
            xs = xs[keep]
        rows_all.append((tname, r, yb, zt, xs))
        # seat backs + pans as continuous strips per block (individual seats are below pixel size)
        x = -W + 0.6
        while x < W - 0.6:
            x1 = min(x + AISLE_EVERY * SEAT_W, W - 0.3)
            seats.add(x, x1, yb - 0.24, yb - 0.16, zt, zt + 0.82)
            seats.add(x, x1, yb - 0.62, yb - 0.2, zt + 0.40, zt + 0.47)
            x += blk
for vx in VOMS:   # dark tunnel mouths with a little roof slab
    yb = LOW["y0"] + VOM_ROWS[0] * LOW["tread"]
    zt = LOW["z0"] + VOM_ROWS[0] * LOW["riser"]
    vom.add(vx - 1.4, vx + 1.4, yb - 0.05, yb + 2.4, zt - 0.6, zt + 1.15)
seats.obj("Seats", SEATM)
vom.obj("Vomitories", plain("VomDark", "#07080b", 0.9))
rail = Boxes()
for vx in VOMS:
    yb = LOW["y0"] + VOM_ROWS[0] * LOW["tread"]
    zt = LOW["z0"] + VOM_ROWS[0] * LOW["riser"]
    rail.add(vx - 1.5, vx + 1.5, yb - 0.12, yb - 0.04, zt + 1.15, zt + 1.22)
    for sx in (-1.5, 1.5):
        rail.add(vx + sx - 0.04, vx + sx + 0.04, yb - 0.12, yb + 2.4, zt + 1.0, zt + 1.08)
rail.obj("Rails", plain("Steel", "#9aa1a8", 0.35, metal=1.0))

# ================================================================== CROWD (instanced figures, one mesh)
W_CLOTH = [("#1b2540", .26), ("#111a30", .12), ("#c4c7cc", .1), ("#b4b8be", .05), ("#7c8088", .09),
           ("#3a3d44", .1), ("#16171b", .08), ("#4a5a75", .05), ("#c4b597", .012), ("#3d4636", .02), ("#b8963f", .01), ("#2c3e5c", .04)]
SKIN = ["#f0c8a4", "#e2b08a", "#c98e66", "#a8714c", "#7a4e33", "#563624"]
HAIR = [("#17120e", .3), ("#3a2a1d", .25), ("#6b4e33", .1), ("#a58a62", .08), ("#8d8d8d", .07),
        ("#1b2540", .12), ("#e6e8ea", .05), ("#3a3d44", .03)]


def pick(pal, n):
    cols = np.array([lin(h) for h, _ in pal])
    w = np.array([w for _, w in pal]); w = w / w.sum()
    return cols[rng.choice(len(pal), n, p=w)]


# templates in figure space: x right, -y toward the pitch (front), z up from the tread.
def T_seated():
    return [(box_verts(-0.2, 0.2, -0.14, 0.14, 0.42, 1.0, (0.0, 0.03)), "cloth"),
            (box_verts(-0.24, -0.17, -0.12, 0.1, 0.62, 0.98), "cloth"),
            (box_verts(0.17, 0.24, -0.12, 0.1, 0.62, 0.98), "cloth"),
            (box_verts(-0.085, 0.085, -0.1, 0.1, 1.02, 1.24), "skin"),
            (box_verts(-0.095, 0.095, -0.06, 0.11, 1.18, 1.28), "hair"),
            (box_verts(-0.18, 0.18, -0.48, -0.1, 0.4, 0.56), "legs")]


def T_standing(arms_up=False):
    p = [(box_verts(-0.17, 0.17, -0.11, 0.11, 0.0, 0.88, (0.02, 0.0)), "legs"),
         (box_verts(-0.21, 0.21, -0.14, 0.14, 0.86, 1.5, (-0.02, 0.03)), "cloth"),
         (box_verts(-0.085, 0.085, -0.1, 0.1, 1.53, 1.75), "skin"),
         (box_verts(-0.095, 0.095, -0.06, 0.11, 1.69, 1.79), "hair")]
    if arms_up:
        # arms raised in a loose V; one hand holds a scarf that hangs down
        p += [(box_verts(-0.27, -0.19, -0.06, 0.06, 1.36, 1.98, top_shift=-0.2), "cloth"),
              (box_verts(0.19, 0.27, -0.06, 0.06, 1.36, 1.98, top_shift=0.2), "cloth"),
              (box_verts(0.38, 0.5, -0.03, 0.0, 1.5, 1.98), "scarf")]
    else:
        p += [(box_verts(-0.27, -0.2, -0.08, 0.08, 0.95, 1.46), "cloth"),
              (box_verts(0.2, 0.27, -0.08, 0.08, 0.95, 1.46), "cloth")]
    return p


TEMPL = {"seat": T_seated(), "stand": T_standing(), "up": T_standing(True)}

places = []   # (variant, x, y, z)
for tname, r, yb, zt, xs in rows_all:
    occ = 0.9 if tname == "low" else 0.86
    # a few emptier pockets high in the upper tier and at the ends
    edge = np.clip((np.abs(xs) - 50) / 25, 0, 1)
    keep = rng.random(len(xs)) < occ * (1 - 0.35 * edge) - (0.08 if (tname == "up" and r > 23) else 0)
    stand_p = 0.28 if tname == "low" else 0.22
    for x in xs[keep]:
        u = rng.random()
        v = "up" if u < 0.025 else ("stand" if u < stand_p else "seat")
        yy = yb - (0.55 if v == "seat" else 0.42)
        places.append((v, x, yy, zt))
# a handful of stewards / staff along the boards
for x in (-26.0, -11.5, 3.0, 14.0, 31.0):
    places.append(("stand", x + rng.normal(0, 0.5), 73.1 + rng.normal(0, 0.15), 0.0))

V_all, Q_all, C_all = [], [], []
nv = 0
STATS["instances"] = len(places)
for vname, parts in TEMPL.items():
    P = np.array([(x, y, z) for v, x, y, z in places if v == vname], float)
    n = len(P)
    if n == 0:
        continue
    cloth = pick(W_CLOTH, n) * rng.uniform(0.85, 1.12, (n, 1))
    legs = np.where(rng.random((n, 1)) < 0.7, np.array(lin("#191b22")), np.array(lin("#3b4150"))) * rng.uniform(0.8, 1.2, (n, 1))
    skin = np.array([lin(SKIN[i]) for i in rng.integers(0, len(SKIN), n)]) * 0.8
    hair = pick(HAIR, n)
    scarf = np.where(rng.random((n, 1)) < 0.55, np.array(lin("#e6e8ea")), np.array(lin("#1b2540")))
    role = {"cloth": cloth, "legs": legs, "skin": skin, "hair": hair, "scarf": scarf}
    tv = np.vstack([p for p, _ in parts])                                   # (k,3)
    k = len(tv)
    tq = np.vstack([BOX_Q + 8 * i for i in range(len(parts))])
    sc = rng.uniform(0.9, 1.08, n)
    ang = rng.normal(0, 0.18, n)
    lean = rng.normal(0, 0.05, n)
    ca, sa = np.cos(ang), np.sin(ang)
    vx = tv[None, :, 0] * sc[:, None]
    vy = tv[None, :, 1] * sc[:, None]
    vz = tv[None, :, 2] * sc[:, None]
    vx = vx + lean[:, None] * vz                                            # slight sideways lean
    X = ca[:, None] * vx - sa[:, None] * vy + P[:, 0:1] + rng.normal(0, 0.05, (n, 1))
    Y = sa[:, None] * vx + ca[:, None] * vy + P[:, 1:2] + rng.normal(0, 0.04, (n, 1))
    Z = vz + P[:, 2:3]
    V_all.append(np.stack([X, Y, Z], -1).reshape(-1, 3))
    Q_all.append((tq[None] + (np.arange(n) * k)[:, None, None]).reshape(-1, 4) + nv)
    cols = np.zeros((n, k, 3))
    for i, (_, rl) in enumerate(parts):
        cols[:, 8 * i:8 * i + 8] = role[rl][:, None, :]
    # baked self-shadowing: each box darkens toward its base (reads as folds/occlusion, not flat cards)
    shade = np.tile(np.array([0.5] * 4 + [1.0] * 4), len(parts))
    cols *= shade[None, :, None]
    C_all.append(cols.reshape(-1, 3))
    nv += n * k


def crowd_material():
    nt = NT("Crowd")
    a = nt.n("ShaderNodeAttribute")
    a.attribute_name = "Col"
    nt.bsdf(**{"Base Color": a.outputs["Color"], "Roughness": 0.78, "Sheen Weight": 0.3, "Specular IOR Level": 0.3})
    return nt.m


mesh_from_quads("Crowd", np.vstack(V_all), np.vstack(Q_all), crowd_material(), np.clip(np.vstack(C_all), 0, 1))

# ================================================================== ROOF
ROOF_Y0, ROOF_Z = 82.5, UP_TOP + 3.6      # fascia front edge, underside height
roof = Boxes()
roof.add(-W - 5, W + 5, ROOF_Y0 + 0.8, up_ye + 3.0, ROOF_Z, ROOF_Z + 0.6)               # deck
for x in np.arange(-W, W + 0.1, 7.5):                                                   # rafters
    roof.add(x - 0.25, x + 0.25, ROOF_Y0 + 1.0, up_ye + 2.0, ROOF_Z - 1.6, ROOF_Z)
for yq in np.arange(ROOF_Y0 + 3, up_ye + 1.0, 3.0):                                      # purlins
    roof.add(-W - 5, W + 5, yq - 0.12, yq + 0.12, ROOF_Z - 0.5, ROOF_Z)
for yq in (ROOF_Y0 + 9, ROOF_Y0 + 21):                                                    # catwalks
    roof.add(-W - 5, W + 5, yq - 0.6, yq + 0.6, ROOF_Z - 1.7, ROOF_Z - 1.55)
roof.add(-W - 5, W + 5, up_ye + 1.4, up_ye + 3.0, UP_TOP, ROOF_Z)                          # back wall
roof.obj("Roof", plain("RoofSteel", "#0f1217", 0.75, metal=0.0, noise_amt=0.25, scale=0.3))


def fascia_material():
    nt = NT("Fascia")
    p = nt.coords("Object")
    br = nt.n("ShaderNodeTexBrick", Scale=1.0, **{"Mortar Size": 0.015})
    br.inputs["Brick Width"].default_value = 3.0
    br.inputs["Row Height"].default_value = 1.4
    br.offset = 0.0
    nt.t.links.new(p, br.inputs["Vector"])
    seam = nt.math("SUBTRACT", 1.0, br.outputs["Fac"])
    v = nt.noise(p, 0.8, 3.0)
    c = nt.mix(nt.math("MULTIPLY_ADD", v, 0.25, 0.0), lin("#d9dde3"), lin("#9ea6b2"))
    c = nt.mix(nt.math("MULTIPLY", seam, 0.6), c, lin("#2a2f38"))
    bump = nt.n("ShaderNodeBump", Strength=0.3, Distance=0.01, Height=br.outputs["Fac"])
    nt.bsdf(**{"Base Color": c, "Roughness": 0.4, "Metallic": 0.5, "Normal": bump.outputs[0]})
    return nt.m


fz0 = ROOF_Z - 1.0
fas = Boxes()
fas.add(-W - 5, W + 5, ROOF_Y0, ROOF_Y0 + 0.8, fz0, ROOF_Z + 2.2, (0.0, 0.25))
fas.obj("RoofFascia", fascia_material())

# floodlight banks: lamp heads hung below the fascia, tilted down toward the pitch
LAMP_Z = fz0 - 0.55
heads, housings, lamp_pos = Boxes(), Boxes(), []
for bxc in np.arange(-W + 4, W - 3, 10.0):
    for j in range(10):
        x = bxc + (j - 4.5) * 0.56
        for row in range(3):
            z = LAMP_Z - row * 0.5 + 0.3
            housings.add(x - 0.25, x + 0.25, ROOF_Y0 - 0.25, ROOF_Y0 + 0.35, z - 0.23, z + 0.23)
            heads.add(x - 0.14, x + 0.14, ROOF_Y0 - 0.29, ROOF_Y0 - 0.25, z - 0.14, z + 0.14)
    lamp_pos.append(bxc)
housings.obj("LampHousings", plain("LampHousing", "#3c424b", 0.45, metal=0.7))
lamp_glass = heads.obj("LampHeads", emissive("LampGlass", "#fff6ea", float(os.environ.get("LAMP", "90"))))
lamp_glass.rotation_euler = (0, 0, 0)

# ================================================================== LIGHTS
def spot(name, loc, target, energy, size_deg, blend=0.7, color=(1.0, 0.975, 0.94), radius=1.2):
    L = bpy.data.lights.new(name, "SPOT")
    L.energy = energy
    L.spot_size = math.radians(size_deg)
    L.spot_blend = blend
    L.color = color
    L.shadow_soft_size = radius
    ob = bpy.data.objects.new(name, L)
    COL.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return ob


E_FAR = float(os.environ.get("E_FAR", "20000"))
E_NEAR = float(os.environ.get("E_NEAR", "24000"))
for i, x in enumerate(lamp_pos):     # far roof -> pitch (they also shine through the haze toward us)
    ty = (6, 22, 40)[i % 3]
    o = spot(f"FarFlood{i}", (x, ROOF_Y0 - 0.6, LAMP_Z - 0.4), (x * 0.55, ty, 0), E_FAR, 58)
    o.visible_volume_scatter = os.environ.get("FAR_VOL", "1") == "1"
for i, x in enumerate(np.linspace(-60, 60, 11)):   # near roof (behind the camera) -> far half + stand
    spot(f"NearFloodP{i}", (x, -30, ROOF_Z + 12), (x * 0.6, 50 + (i % 2) * 12, 0), E_NEAR * 0.75, 42)
    spot(f"NearFloodS{i}", (x + 5, -30, ROOF_Z + 12), (x * 0.75, 86 + (i % 3) * 6, 4 + (i % 3) * 6), E_NEAR * 0.5, 28)

# ================================================================== HAZE + SKY
hz = Boxes()
hz.add(-120, 120, -40, float(os.environ.get("HAZE_Y1", "73")), -1, float(os.environ.get("HAZE_TOP", "16")))   # hangs over the pitch only
haze = NT("Haze")
pv = haze.n("ShaderNodeVolumePrincipled", Density=float(os.environ.get("HAZE", "0.0003")), Anisotropy=0.55,
            Color=(0.85, 0.88, 0.95, 1))
haze.t.links.new(pv.outputs[0], haze.out.inputs["Volume"])
hz.obj("Haze", haze.m)

world = bpy.data.worlds.new("Night")
world.use_nodes = True
wt = world.node_tree
wt.nodes.clear()
wo = wt.nodes.new("ShaderNodeOutputWorld")
bg = wt.nodes.new("ShaderNodeBackground")
tc = wt.nodes.new("ShaderNodeTexCoord")
sep = wt.nodes.new("ShaderNodeSeparateXYZ")
wt.links.new(tc.outputs["Generated"], sep.inputs[0])
ramp = wt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = 0.0
ramp.color_ramp.elements[0].color = (*[c * 1.0 for c in lin("#1b2d55")], 1)
ramp.color_ramp.elements[1].position = 0.6
ramp.color_ramp.elements[1].color = (*lin("#040916"), 1)
wt.links.new(sep.outputs[2], ramp.inputs[0])
cn = wt.nodes.new("ShaderNodeTexNoise")
cn.inputs["Scale"].default_value = 2.2
cn.inputs["Detail"].default_value = 6.0
wt.links.new(tc.outputs["Generated"], cn.inputs["Vector"])
mx = wt.nodes.new("ShaderNodeMix")
mx.data_type = "RGBA"
mx.blend_type = "MULTIPLY"
mx.inputs[0].default_value = 1.0
wt.links.new(ramp.outputs[0], mx.inputs[6])
mr = wt.nodes.new("ShaderNodeMapRange")
mr.inputs["To Min"].default_value = 0.8
mr.inputs["To Max"].default_value = 1.3
wt.links.new(cn.outputs["Fac"], mr.inputs[0])
wt.links.new(mr.outputs[0], mx.inputs[7])
wt.links.new(mx.outputs[2], bg.inputs["Color"])
bg.inputs["Strength"].default_value = float(os.environ.get("SKY", "0.7"))
wt.links.new(bg.outputs[0], wo.inputs["Surface"])
S.world = world

# ================================================================== CAMERA
CAM_X, CAM_Y, EYE = -4.0, -4.0, 1.5
VFOV = 55.0
e = -math.atan2(EYE, FAR - CAM_Y)                                    # far touchline elevation
pitch_up = e + math.atan(0.16 * math.tan(math.radians(VFOV / 2)))   # put it 58% down the frame
cam = bpy.data.cameras.new("Cam")
cam.sensor_fit = "VERTICAL"
cam.sensor_height = 36.0
cam.lens = 18.0 / math.tan(math.radians(VFOV / 2))
cam.clip_start = 0.1
cam.clip_end = 1000
cam.dof.use_dof = True
cam.dof.focus_distance = float(os.environ.get("FOCUS", "90"))
cam.dof.aperture_fstop = float(os.environ.get("FSTOP", "1.4"))
co = bpy.data.objects.new("Cam", cam)
COL.objects.link(co)
co.location = (CAM_X, CAM_Y, EYE)
co.rotation_euler = (math.pi / 2 + pitch_up, 0, 0)
S.camera = co

# ================================================================== RENDER
S.render.engine = "CYCLES"
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type != "CPU"      # GPU only: keeps the CPU (and the Mac) cool
    S.cycles.device = "GPU"
except Exception as ex:
    print("GPU unavailable:", ex)
S.cycles.samples = SAMPLES
S.cycles.use_adaptive_sampling = True
S.cycles.use_denoising = True
S.cycles.max_bounces = 6
S.cycles.volume_bounces = 1
S.cycles.sample_clamp_indirect = 6.0
S.cycles.filter_width = 1.7
S.render.resolution_x, S.render.resolution_y = 768, 1600
S.render.resolution_percentage = PCT
S.render.film_transparent = False
S.view_settings.view_transform = "AgX"
for look in ("AgX - Medium High Contrast", "Medium High Contrast", "AgX - Base Contrast"):
    try:
        S.view_settings.look = look
        break
    except Exception:
        pass
S.view_settings.exposure = float(os.environ.get("EXPOSURE", "0.4"))

# compositor: Fog Glow at a low mix, nothing else
ng = bpy.data.node_groups.new("Comp", "CompositorNodeTree")
ng.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
rl = ng.nodes.new("CompositorNodeRLayers")
gl = ng.nodes.new("CompositorNodeGlare")
gl.inputs["Type"].default_value = "Fog Glow"
gl.inputs["Quality"].default_value = "High"
gl.inputs["Threshold"].default_value = 1.0
gl.inputs["Strength"].default_value = float(os.environ.get("GLARE", "0.3"))
gl.inputs["Size"].default_value = 0.7
hs = ng.nodes.new("CompositorNodeHueSat")       # a touch of saturation back after AgX
hs.inputs["Saturation"].default_value = float(os.environ.get("SAT", "1.12"))
go = ng.nodes.new("NodeGroupOutput")
ng.links.new(rl.outputs["Image"], gl.inputs["Image"])
ng.links.new(gl.outputs[0], hs.inputs["Image"])
ng.links.new(hs.outputs[0], go.inputs[0])
S.compositing_node_group = ng
S.render.use_compositing = True

S.render.image_settings.file_format = "PNG"
S.render.image_settings.color_mode = "RGB"
S.render.image_settings.color_depth = "8"
png = os.path.join(OUTD, NAME + ".png")
S.render.filepath = png
print(f"STATS triangles={STATS['tris']} figures(instances)={STATS['instances']} pitch_up={math.degrees(pitch_up):.2f}deg lens={cam.lens:.2f}")
t0 = time.time()
bpy.ops.render.render(write_still=True)
print(f"RENDER_TIME {time.time() - t0:.1f}s -> {png}")

# photographic finish on the display-referred PNG: a gentle vignette and fine luminance grain
img = bpy.data.images.load(png)
w, h = img.size
px = np.empty(w * h * 4, np.float32)
img.pixels.foreach_get(px)
px = px.reshape(h, w, 4)
yy, xx = np.mgrid[0:h, 0:w]
r2 = ((xx - w / 2) / (w / 2)) ** 2 * 0.6 + ((yy - h / 2) / (h / 2)) ** 2
px[..., :3] *= (1.0 - 0.16 * np.clip(r2, 0, 1.6) ** 1.3)[..., None]
g = rng.normal(0, 1, (h, w)).astype(np.float32)
g = (g + np.roll(g, 1, 0) + np.roll(g, 1, 1)) / 3 ** 0.5 * 0.55 + g * 0.45
px[..., :3] += (g * 0.008 * np.sqrt(np.clip(px[..., :3].mean(2), 0.02, 1)))[..., None]
px = np.clip(px, 0, 1)
img.pixels.foreach_set(px.ravel())
img.file_format = "PNG"
img.save()
print("FINISHED", png)
if WEBP:
    wp = os.path.join(OUTD, NAME + ".webp")
    S.render.image_settings.file_format = "WEBP"
    S.render.image_settings.quality = 88
    S.view_settings.view_transform = "Standard"     # the pixels are already display-referred
    S.view_settings.look = "None"
    S.view_settings.exposure = 0.0
    img.save_render(wp, scene=S)
    print("WEBP", wp)
