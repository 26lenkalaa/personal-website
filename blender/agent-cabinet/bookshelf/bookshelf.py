"""Walnut bookcase carcass (matches `Bookshelf` in src/components/clubhouse/Bookshelf.tsx).

Only the furniture: sides, plinth, stepped cornice, frieze rail, five shelves and the planked back.
Books, textbooks, notebook, photo, scarf, flask and the BLOG sign stay in the site.

Blender Z-up, metres. Origin = the bookshelf group origin (floor, centred in width and depth).
three.js (x, y, z) = Blender (x, z, -y); Blender -Y is the front (three +Z). No rotation baked:
the site applies SHELF_POS / SHELF_ROT to the group.

v2 detail: two reeding grooves down each side's front edge, raised-and-fielded side panels, richer base
moulding and cornice profiles, a quirk-bead frieze, thumbnail-moulded shelf edges each with a flush brass
inlay line (in BrassInlay), a beaded tongue-and-groove back whose planks sit a few tenths of a mm apart in
depth. Area-weighted normals keep the big faces flat next to their roundings.

UVs: "UVMap" (first) in metres, grain along u (unchanged convention); "UVLight" (second) is a light-map
atlas shared by all four objects. Export: meshopt with the position filter at 20 bits (~8 um at 2.3 m, so
shelf heights stay exact; the exporter's 12 bits moved them by ~1 mm, which is why v1 shipped uncompressed).

Env: OUTD output folder (default blender/out/agent-cabinet); PREVIEW=0 skips renders;
     VIEWS=comma list of three34,front,joint,cornice,plinth,side (default three34,cornice,plinth).
"""
import sys, os, math
sys.path.append(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))  # blender/
from common import *
from mathutils import Vector, Matrix

reset()
OUTD = os.environ.get("OUTD") or os.path.join(OUT, "agent-cabinet")
os.makedirs(OUTD, exist_ok=True)
GLB = os.path.join(OUTD, "bookshelf.glb")

# ---------------------------------------------------------------- materials
M_WAL = material("Walnut", srgb("#6e4c31"), 0.0, 0.45)
M_BACK = material("WalnutBack", srgb("#3b2819"), 0.0, 0.7)
M_BRASS = material("Brass", srgb("#c9a55a"), 1.0, 0.32)
for _m in (M_WAL, M_BACK, M_BRASS):
    _m.use_backface_culling = True  # every mesh is closed

# ---------------------------------------------------------------- dimensions (Blender coords)
XO, XI = 0.925, 0.875          # side outer / inner face (three x)
YF, YB = -0.19, 0.19           # front / back of the case (three z = +0.19 / -0.19)
YBF = 0.17                      # front face of the back panel (three z = -0.17)
SHELF_Y = [0.08, 0.58, 1.08, 1.58, 2.08]
S_BOT, S_TOP = 0.0175, 0.02    # shelf runs y-0.0175 .. y+0.02 (top = item rest height)
R_NOSE = 0.0055                 # shelf nosing radius
PLINTH_TOP = SHELF_Y[0] - S_BOT  # 0.0625: top of the base moulding; sides, bottom shelf and back sit on it
KICK_TOP = 0.0375              # toe-kick 0 .. 0.0375, base moulding 0.0375 .. 0.0625
PLINTH_SET = 0.03              # toe-kick set back at the front and both sides (as the trophy cabinet)
SIDE_TOP = 2.255               # sides stop under the cornice cap
FRIEZE_BOT = 2.215             # front top rail between the sides
TOP = 2.30                     # top of the cornice (BLOG sign starts at 2.31)
R_SIDE = 0.004                 # side front-edge rounding


def arc(cx, cy, r, a0, a1, n):
    """Points on a circular arc, angles in degrees, n segments (n + 1 points)."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * k / n)),
             cy + r * math.sin(math.radians(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]


def dedup(pts, eps=1e-7):
    out = []
    for p in pts:
        if not out or (abs(p[0] - out[-1][0]) > eps or abs(p[1] - out[-1][1]) > eps):
            out.append(p)
    if len(out) > 1 and abs(out[0][0] - out[-1][0]) < eps and abs(out[0][1] - out[-1][1]) < eps:
        out.pop()
    return out


class Builder:
    """bmesh with a UV layer; faces are added with explicit per-loop UVs (metres)."""

    def __init__(self):
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")

    def face(self, verts, uvs, mat=0):
        f = self.bm.faces.new(verts)
        f.material_index = mat
        for loop, t in zip(f.loops, uvs):
            loop[self.uv].uv = t
        return f

    def extrude(self, prof, to3d, a0, a1, mat=0, cap_uv=None, seam=None, v_off=0.0):
        """Closed 2D profile (CCW) extruded along an axis from a0 to a1.
        to3d(s, t, a) -> (x, y, z). Side UVs in metres: u = a - a0 (grain along the extrusion, 0 at the board's
        start so one texture tile can span the whole board), v = arc length round the profile + v_off.
        The v wrap-around seam sits at the profile point nearest `seam` (put it on a hidden edge).
        Caps: planar (s, t) UVs (end grain) unless cap_uv given."""
        prof = dedup(prof)
        n = len(prof)
        if seam is not None:
            k = min(range(n), key=lambda i: math.dist(prof[i], seam))
            prof = prof[k:] + prof[:k]
        L = a1 - a0
        sides = []
        r0 = [self.bm.verts.new(to3d(s, t, a0)) for s, t in prof]
        r1 = [self.bm.verts.new(to3d(s, t, a1)) for s, t in prof]
        acc = 0.0
        for i in range(n):
            j = (i + 1) % n
            seg = math.dist(prof[i], prof[j])
            v0, v1 = v_off + acc, v_off + acc + seg
            sides.append(self.face([r0[i], r0[j], r1[j], r1[i]], [(0.0, v0), (0.0, v1), (L, v1), (L, v0)], mat))
            acc += seg
        cu = cap_uv or (lambda s, t: (s, t))
        self.face(list(reversed(r0)), [cu(*prof[i]) for i in reversed(range(n))], mat)
        self.face(r1, [cu(*p) for p in prof], mat)
        return sides

    def sweep(self, prof, v_off=0.0):
        """Moulding: (p, h) profile (p = projection past the carcass faces) swept round the front and both
        sides with mitred corners, flush at the back. Closed solid: ring 0 is the bottom face, the last ring
        the top face. UVs in metres: front u along x, side returns u along depth, v = profile arc length."""
        S = [0.0]
        for i in range(1, len(prof)):
            S.append(S[-1] + math.dist(prof[i - 1], prof[i]))
        pm = max(p for p, _ in prof)
        US = lambda v: YB - v.co.y
        UF = lambda v: v.co.x + XO + pm
        rings = [[self.bm.verts.new(c) for c in [(-(XO + p), YB, h), (-(XO + p), YF - p, h),
                                                (XO + p, YF - p, h), (XO + p, YB, h)]] for p, h in prof]
        for i in range(len(prof) - 1):
            a, b = rings[i], rings[i + 1]
            s0, s1 = v_off + S[i], v_off + S[i + 1]
            self.face([a[0], a[1], b[1], b[0]], [(US(a[0]), s0), (US(a[1]), s0), (US(b[1]), s1), (US(b[0]), s1)])
            self.face([a[1], a[2], b[2], b[1]], [(UF(a[1]), s0), (UF(a[2]), s0), (UF(b[2]), s1), (UF(b[1]), s1)])
            self.face([a[2], a[3], b[3], b[2]], [(US(a[2]), s0), (US(a[3]), s0), (US(b[3]), s1), (US(b[2]), s1)])
        top, bot = rings[-1], rings[0]
        self.face(top, [(UF(v), YB - v.co.y + 0.2) for v in top])
        self.face(list(reversed(bot)), [(UF(v), YB - v.co.y) for v in reversed(bot)])
        back = [r[0] for r in rings] + [r[3] for r in reversed(rings)]
        self.face(back, [(UF(v), v.co.z) for v in back])

    def finish(self, name, mats, sharp_deg=35):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        ob = obj_from_bmesh(self.bm, name, None, smooth=True)
        for m in mats:
            ob.data.materials.append(m)
        ob.data.set_sharp_from_angle(angle=math.radians(sharp_deg))
        wn = ob.modifiers.new("WN", "WEIGHTED_NORMAL")   # big faces stay flat next to their roundings
        wn.mode = "FACE_AREA"
        wn.weight = 50
        wn.keep_sharp = True
        apply_modifiers(ob)
        return ob


def rounded_rect(x0, y0, x1, y1, r, n=6):
    """CCW rounded rectangle; r = (r_x0y0, r_x1y0, r_x1y1, r_x0y1), 0 = square corner."""
    pts = []
    for (cx, cy, a0), rr in zip([(x0, y0, 180), (x1, y0, 270), (x1, y1, 0), (x0, y1, 90)], r):
        if rr <= 0:
            pts.append((cx, cy))
        else:
            ox = cx + (rr if cx == x0 else -rr)
            oy = cy + (rr if cy == y0 else -rr)
            pts += arc(ox, oy, rr, a0, a0 + 90, n)
    return pts


# ================================================================ FRAME
fr = Builder()

# --- sides: profile in (x, y), extruded up z from the floor to under the cap.
# Front edges rounded 4 mm (both), back outer edge eased 1.5 mm, back inner corner square (back panel butts it).
def grooved_side(x0, x1, r):
    """Side section (CCW): rounded front corners, two 2 mm reeding grooves 10 mm in from each front edge."""
    pts = rounded_rect(x0, YF, x1, YB, r)
    n0 = 7 if r[0] > 0 else 1            # points of the front-left corner arc
    grooves = []
    for g in (x0 + 0.010, x1 - 0.010):
        grooves += [(g - 0.0010, YF), (g - 0.0007, YF + 0.0008), (g, YF + 0.0012), (g + 0.0007, YF + 0.0008), (g + 0.0010, YF)]
    return pts[:n0] + grooves + pts[n0:]


def panel_steps(border, arris, r, nr, fillet, drop, field=()):
    st = [(border, 0.0), (arris, -arris)]
    px = pd = 0.0
    for i in range(1, nr + 1):
        t = math.pi / 2 * i / nr
        x, d = r * math.sin(t), r * (1 - math.cos(t))
        st.append((x - px, -(d - pd)))
        px, pd = x, d
    return st + [(fillet, 0.0), (0.0004, -drop)] + list(field)


SIDE_PANEL = panel_steps(0.056, 0.0008, 0.0030, 5, 0.0010, 0.0020, field=[(0.010, 0.0), (0.020, 0.0035), (0.0012, 0.0010)])
for sgn in (-1, 1):
    if sgn > 0:
        prof = grooved_side(XI, XO, (R_SIDE, R_SIDE, 0.0015, 0.0))
    else:
        prof = grooved_side(-XO, -XI, (R_SIDE, R_SIDE, 0.0, 0.0015))
    faces = fr.extrude(prof, lambda s, t, a: (s, t, a), PLINTH_TOP, SIDE_TOP, seam=(sgn * XI, YB),
                       v_off=0.31 if sgn > 0 else 0.0)
    # Recessed panel on the OUTER face (as the trophy cabinet's sides): ~6 cm stiles and rails, a 1.2 mm 45-degree
    # bevel on the step, then a steep wall down to a field 6 mm deep. UVs are interpolated from the outer face,
    # so the grain stays vertical across the step and the field.
    outer = [f for f in faces if all(abs(v.co.x - sgn * XO) < 1e-7 for v in f.verts)]
    assert len(outer) == 1, len(outer)
    f = outer[0]
    f.normal_update()
    if f.normal.x * sgn < 0:
        f.normal_flip()
    for th, dp in SIDE_PANEL:
        bmesh.ops.inset_region(fr.bm, faces=[f], thickness=th, depth=dp, use_even_offset=True, use_interpolate=True)

# --- toe-kick: floor to under the base moulding, set back 3 cm at the front and both sides, flush at the back.
XK = XO - PLINTH_SET
prof = [(YB, 0.0), (YB, KICK_TOP), (YF + PLINTH_SET, KICK_TOP), (YF + PLINTH_SET, 0.0)]
prof = list(reversed(prof))  # CCW in (y, z)
fr.extrude(prof, lambda s, t, a: (a, s, t), -XK, XK, seam=(YB, 0.0), v_off=0.57)

# --- base moulding (the trophy cabinet's 0.36..0.40 moulding scaled into 25 mm): eased bottom edge, cove,
# fillet step, flat band, round-over; its top (0.0625) carries the sides, the bottom shelf and the back.
def cove(y0, o0, y1, o1, n):
    """Concave quarter: vertical at (y0, o0), horizontal at (y1, o1). Returns (p, h)."""
    return [(o0 + (o1 - o0) * (1 - math.cos(t)), y0 + (y1 - y0) * math.sin(t))
            for t in (math.pi / 2 * i / n for i in range(n + 1))]


def roundover(y0, o0, y1, o1, n):
    """Convex quarter: vertical at (y0, o0), horizontal at (y1, o1), o1 < o0. Returns (p, h)."""
    return [(o1 + (o0 - o1) * math.cos(t), y0 + (y1 - y0) * math.sin(t))
            for t in (math.pi / 2 * i / n for i in range(n + 1))]


def bead(h0, h1, p0, b, n=6):
    """Half-round bead standing out b from p0 between heights h0 and h1. Returns (p, h)."""
    return [(p0 + b * math.sin(math.pi * i / n), h0 + (h1 - h0) * (1 - math.cos(math.pi * i / n)) / 2) for i in range(n + 1)]


MP = [(0.0010, KICK_TOP), (0.0016, KICK_TOP + 0.0006), (0.0016, 0.0385)]
MP += bead(0.0385, 0.0405, 0.0016, 0.0010)
MP += [(0.0020, 0.0405)]
MP += cove(0.0405, 0.0020, 0.0450, 0.0070, 8)
MP += [(0.0085, 0.0452)]
MP += roundover(0.0585, 0.0085, PLINTH_TOP, 0.0045, 6)
fr.sweep(dedup(MP), v_off=0.41)

# --- frieze rail: front top rail between the sides, flush with the side fronts.
# A 3 mm x 1.2 mm groove runs along its face for the flush brass inlay line.
INL_Z, INL_H, INL_D = (FRIEZE_BOT + SIDE_TOP) / 2, 0.0015, 0.0012
# section (CCW): rounded bottom-front bead, eased back edge, square top under the cornice, inlay groove and a
# quirk (V line) above the bead
prof = arc(YF + 0.003, FRIEZE_BOT + 0.003, 0.003, 180, 270, 5)
prof += arc(YF + 0.02 - 0.0015, FRIEZE_BOT + 0.0015, 0.0015, 270, 360, 2)
prof += [(YF + 0.02, SIDE_TOP), (YF, SIDE_TOP)]
prof += [(YF, INL_Z + INL_H), (YF + INL_D, INL_Z + INL_H), (YF + INL_D, INL_Z - INL_H), (YF, INL_Z - INL_H)]
prof += [(YF, FRIEZE_BOT + 0.0075), (YF + 0.0010, FRIEZE_BOT + 0.0066), (YF + 0.0002, FRIEZE_BOT + 0.0058)]
fr.extrude(prof, lambda s, t, a: (a, s, t), -XI, XI, seam=(YF + 0.02, SIDE_TOP), v_off=0.83)

# --- stepped cornice cap: profile (p = projection past the carcass, h) swept round the front and both sides
# (mitred corners), flush at the back. From the bottom: a 7 mm fillet step 6 mm proud, a 14 mm cove out to
# 20 mm, then a 24 mm cap 20 mm proud with a crisp 1 mm-eased lip and a rounded 4 mm top edge.
CP = [(0.0, SIDE_TOP), (0.0020, SIDE_TOP)]
CP += bead(SIDE_TOP, SIDE_TOP + 0.005, 0.0020, 0.0025)          # astragal
CP += [(0.0035, 2.2605), (0.0035, 2.2620)]                       # quirk + fillet
CP += arc(0.0150, 2.2620, 0.0115, 180, 90, 12)                  # cove out under the corona
CP += [(0.0160, 2.2740), (0.0160, 2.2760), (0.0190, 2.2765)]    # fillet, soffit
CP += arc(0.0190, 2.2775, 0.0010, -90, 0, 2)                    # eased drip edge
CP += [(0.0200, 2.2880), (0.0190, 2.2890), (0.0190, 2.2905)]    # corona band, shadow groove
CP += arc(0.0145, TOP - 0.0045, 0.0045, 0, 90, 7)              # rounded top front edge
CP += [(0.0, TOP)]
CP = dedup(CP)
# arc length for v
CS = [0.0]
for i in range(1, len(CP)):
    CS.append(CS[-1] + math.dist(CP[i - 1], CP[i]))

rings = []
for p, h in CP:
    rings.append([fr.bm.verts.new(c) for c in [(-(XO + p), YB, h), (-(XO + p), YF - p, h),
                                               (XO + p, YF - p, h), (XO + p, YB, h)]])
for i in range(len(CP) - 1):
    a, b = rings[i], rings[i + 1]
    s0, s1 = CS[i], CS[i + 1]
    # left strip (grain along depth = Blender y), front strip (grain along x), right strip
    # u from 0 at the board's start: sides run back -> front (u = YB - y), the front runs left -> right (u = x + 0.945)
    US = lambda v: YB - v.co.y
    UF = lambda v: v.co.x + XO + 0.02
    fr.face([a[0], a[1], b[1], b[0]], [(US(a[0]), s0), (US(a[1]), s0), (US(b[1]), s1), (US(b[0]), s1)])
    fr.face([a[1], a[2], b[2], b[1]], [(UF(a[1]), s0), (UF(a[2]), s0), (UF(b[2]), s1), (UF(b[1]), s1)])
    fr.face([a[2], a[3], b[3], b[2]], [(US(a[2]), s0), (US(a[3]), s0), (US(b[3]), s1), (US(b[2]), s1)])
top, bot = rings[-1], rings[0]
fr.face(top, [(UF(v), YB - v.co.y + 0.2) for v in top])
fr.face(list(reversed(bot)), [(UF(v), YB - v.co.y) for v in reversed(bot)])
back = [r[0] for r in rings] + [r[3] for r in reversed(rings)]
fr.face(back, [(UF(v), v.co.z - SIDE_TOP) for v in back])

frame = fr.finish("Frame", [M_WAL])

# ================================================================ SHELVES
sh = Builder()
SI_H, SI_D = 0.0010, 0.0012          # shelf inlay half-height and depth
SHELF_INLAY = []
for k, y0 in enumerate(SHELF_Y):
    zb, zt = y0 - S_BOT, y0 + S_TOP
    g = zb + 0.003 + (S_BOT + S_TOP - 0.009) / 2     # inlay line centred on the flat front face
    SHELF_INLAY.append(g)
    # section in (y, z), CCW: rounded bottom-front edge, square back against the back panel, thumbnail top
    # front edge (elliptical, 9 mm deep x 6 mm tall), front face at exactly YF with the inlay groove
    prof = arc(YF + 0.003, zb + 0.003, 0.003, 180, 270, 4)
    prof += [(YBF, zb), (YBF, zt)]
    prof += [(YF + 0.009 + 0.009 * math.cos(math.radians(a)), zt - 0.006 + 0.006 * math.sin(math.radians(a)))
             for a in (90 + 90 * i / 8 for i in range(9))]
    prof += [(YF, g + SI_H), (YF + SI_D, g + SI_H), (YF + SI_D, g - SI_H), (YF, g - SI_H)]
    sh.extrude(prof, lambda s, t, a: (a, s, t), -XI, XI, seam=(YBF, zb), v_off=0.137 * k)  # vary grain per shelf
shelves = sh.finish("Shelves", [M_WAL])

# ================================================================ BRASS INLAY (fills the frieze groove, face flush at the front)
bi = Builder()
prof = [(YF, INL_Z - INL_H), (YF + INL_D, INL_Z - INL_H), (YF + INL_D, INL_Z + INL_H), (YF, INL_Z + INL_H)]
bi.extrude(prof, lambda s, t, a: (a, s, t), -XI, XI)
for g in SHELF_INLAY:   # the shelf-front lines, flush in their grooves
    bi.extrude([(YF, g - SI_H), (YF + SI_D, g - SI_H), (YF + SI_D, g + SI_H), (YF, g + SI_H)],
               lambda s, t, a: (a, s, t), -XI, XI)
inlay = bi.finish("BrassInlay", [M_BRASS])

# ================================================================ BACK (tongue-and-groove planks)
bk = Builder()
N_PLANK = 12
pitch = 2 * XI / N_PLANK
GW, GF, GD = 0.0025, 0.0009, 0.0018   # groove half-width at the face, half-width at the bottom, depth
# beaded joints: each plank's right edge carries a flush 2.2 mm bead behind a quirk, then a V joint; planks sit
# a few tenths of a mm apart in depth, as real boards do
RB = 0.0022
DEPTH = [0.0, 0.0003, -0.0002, 0.0004, 0.0001, -0.0003, 0.0002, 0.0, 0.0004, -0.0001, 0.0002, -0.0002]
front = [(-XI, YBF + DEPTH[0])]
for k in range(1, N_PLANK):
    xg = -XI + k * pitch
    yf = YBF + DEPTH[k - 1]
    cx = xg - 0.0008 - RB
    front += [(cx - RB - 0.0008, yf), (cx - RB - 0.0003, yf + RB + 0.0004)]   # quirk (no zero-width spike)
    front += [(cx + RB * math.cos(math.radians(a)), yf + RB - RB * math.sin(math.radians(a))) for a in range(180, -1, -30)]
    front += [(xg, YBF + 0.0030), (xg + 0.0016, YBF + DEPTH[k])]
front += [(XI, YBF + DEPTH[-1])]
# CCW in (x, y) seen from +z: front edge runs -x -> +x at low y, back edge returns at high y
prof = front + [(XI, YB), (-XI, YB)]
bk.extrude(prof, lambda s, t, a: (s, t, a), PLINTH_TOP, SIDE_TOP, seam=(-XI, YB))
backp = bk.finish("Back", [M_BACK], sharp_deg=40)

# ================================================================ checks
bpy.context.view_layer.update()
print("=" * 70)
for o in (frame, shelves, backp, inlay):
    assert o.name == o.data.name, (o.name, o.data.name)
    cs = [v.co for v in o.data.vertices]
    lo = [min(c[i] for c in cs) for i in range(3)]
    hi = [max(c[i] for c in cs) for i in range(3)]
    o.data.calc_loop_triangles()
    bmc = bmesh.new()
    bmc.from_mesh(o.data)
    bad = sum(1 for e in bmc.edges if len(e.link_faces) != 2)
    bmc.free()
    print(f"{o.name:8s} tris={len(o.data.loop_triangles):5d} nonmanifold={bad} | three x {lo[0]:+.4f}..{hi[0]:+.4f} "
          f"y {lo[2]:.4f}..{hi[2]:.4f} z {-hi[1]:+.4f}..{-lo[1]:+.4f}")
for y0 in SHELF_Y:
    cs = [v.co for v in shelves.data.vertices if abs(v.co.z - y0) < 0.05]
    print(f"shelf {y0:.2f}: top y={max(c.z for c in cs):.4f} bottom y={min(c.z for c in cs):.4f} "
          f"front z={-min(c.y for c in cs):+.4f} back z={-max(c.y for c in cs):+.4f} x {min(c.x for c in cs):+.4f}..{max(c.x for c in cs):+.4f}")
# grain check: per object, the 3D axis along which UV u runs (area-weighted), and the UV range
for o in (frame, shelves, backp):
    me = o.data
    uvl = me.uv_layers[0].data
    share = {"x": 0.0, "y(three -z)": 0.0, "z(three y)": 0.0}
    names = list(share)
    for p in me.polygons:
        li = list(p.loop_indices)
        best = None
        for i in range(len(li)):
            l0, l1 = li[i], li[(i + 1) % len(li)]
            du = uvl[l1].uv.x - uvl[l0].uv.x
            d3 = me.vertices[me.loops[l1].vertex_index].co - me.vertices[me.loops[l0].vertex_index].co
            if best is None or abs(du) > best[0]:
                best = (abs(du), d3)
        if best and best[0] > 1e-6:
            share[names[max(range(3), key=lambda k: abs(best[1][k]))]] += p.area
    tot_a = sum(share.values())
    us = [d.uv.x for d in uvl]
    vs = [d.uv.y for d in uvl]
    print(f"{o.name:8s} u runs along: " + ", ".join(f"{k} {100 * v / tot_a:.0f}%" for k, v in share.items())
          + f" | u {min(us):.3f}..{max(us):.3f} v {min(vs):.3f}..{max(vs):.3f}")
# probes (three.js coords): side panel field, base moulding, toe-kick
fv = [v.co for v in frame.data.vertices]
def rng(cs, i, neg=False):
    vals = [(-c[i] if neg else c[i]) for c in cs]
    return f"{min(vals):+.4f}..{max(vals):+.4f}"
FIELD_X = XO + sum(d for _, d in SIDE_PANEL)
fld = [c for c in fv if abs(c.x - FIELD_X) < 1e-5]
print(f"right side field (x={FIELD_X:.4f}): y {rng(fld, 2)} z {rng(fld, 1, True)}")
mo = [c for c in fv if KICK_TOP - 1e-6 <= c.z <= PLINTH_TOP + 1e-6 and c.x > XO - 1e-4]
print(f"base moulding (right part): x {rng(mo, 0)} y {rng(mo, 2)} z {rng(mo, 1, True)}")
tk = [c for c in fv if c.z < KICK_TOP - 1e-6]
print(f"toe-kick: x {rng(tk, 0)} y {rng(tk, 2)} z {rng(tk, 1, True)}")
sd = [c for c in fv if c.x > XI - 1e-6 and PLINTH_TOP - 1e-6 <= c.z <= SIDE_TOP + 1e-6]
print(f"right side: x {rng(sd, 0)} y {rng(sd, 2)} z {rng(sd, 1, True)}")
print("triangles:", tri_count())
print("=" * 70)

# ---------------------------------------------------------------- light-map UVs ("UVLight", second layer, one shared atlas)
def lightmap_uvs(objs):
    import numpy as np
    bpy.ops.object.select_all(action="DESELECT")
    copy = []
    for o in objs:
        me = o.data
        if "UVMap" not in me.uv_layers:
            me.uv_layers.new(name="UVMap")
            copy.append(o)
        me.uv_layers.active = me.uv_layers.new(name="UVLight")
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    ts = bpy.context.scene.tool_settings
    ts.use_uv_select_sync = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=0.004)
    bpy.ops.object.mode_set(mode="OBJECT")
    for o in objs:
        me = o.data
        lm = me.uv_layers["UVLight"]
        a = np.empty(len(me.loops) * 2, dtype=np.float32)
        lm.data.foreach_get("uv", a)
        a = np.round(a * 4096) / 4096          # 1/4096 grid: exact for a light map, compresses far better
        lm.data.foreach_set("uv", a)
        if o in copy:
            me.uv_layers["UVMap"].data.foreach_set("uv", a)
        else:
            b = np.empty(len(me.loops) * 2, dtype=np.float32)
            me.uv_layers["UVMap"].data.foreach_get("uv", b)
            me.uv_layers["UVMap"].data.foreach_set("uv", np.round(b * 4096) / 4096)
        me.uv_layers.active = me.uv_layers["UVMap"]
        me.uv_layers["UVMap"].active_render = True
        assert [u.name for u in me.uv_layers] == ["UVMap", "UVLight"], (o.name, [u.name for u in me.uv_layers])
    # report: bounds, texel density per object, overlap (raster 1024^2)
    N = 1024
    cover = np.zeros((N, N), dtype=np.uint16)
    lo, hi = [9.0, 9.0], [-9.0, -9.0]
    dens = {}
    selfov = {}
    for o in objs:
        own = np.zeros((N, N), dtype=np.uint16)
        me = o.data
        me.calc_loop_triangles()
        lm = me.uv_layers["UVLight"].data
        a3 = auv = 0.0
        for t in me.loop_triangles:
            p = [lm[l].uv.copy() for l in t.loops]
            for q in p:
                lo[0], lo[1] = min(lo[0], q.x), min(lo[1], q.y)
                hi[0], hi[1] = max(hi[0], q.x), max(hi[1], q.y)
            ar = abs((p[1].x - p[0].x) * (p[2].y - p[0].y) - (p[2].x - p[0].x) * (p[1].y - p[0].y)) / 2
            auv += ar
            a3 += t.area
            if ar <= 0:
                continue
            xs = [q.x * N for q in p]
            ys = [q.y * N for q in p]
            x0, x1 = max(0, int(math.floor(min(xs)))), min(N - 1, int(math.ceil(max(xs))))
            y0, y1 = max(0, int(math.floor(min(ys)))), min(N - 1, int(math.ceil(max(ys))))
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            def edge(ax, ay, bx, by):
                return (bx - ax) * (gy - ay) - (by - ay) * (gx - ax)
            e0, e1, e2 = edge(xs[0], ys[0], xs[1], ys[1]), edge(xs[1], ys[1], xs[2], ys[2]), edge(xs[2], ys[2], xs[0], ys[0])
            inside = ((e0 > 1e-6) & (e1 > 1e-6) & (e2 > 1e-6)) | ((e0 < -1e-6) & (e1 < -1e-6) & (e2 < -1e-6))
            cover[y0:y1 + 1, x0:x1 + 1] += inside.astype(np.uint16)
            own[y0:y1 + 1, x0:x1 + 1] += inside.astype(np.uint16)
        selfov[o.name] = int((own > 1).sum())
        dens[o.name] = math.sqrt(auv / a3) if a3 > 0 else 0
    ref = sorted(dens.values())[len(dens) // 2]
    print(f"UVLight bounds u {lo[0]:.4f}..{hi[0]:.4f} v {lo[1]:.4f}..{hi[1]:.4f}; "
          f"texels covered {100 * (cover > 0).mean():.1f}%, overlapping texels (1024^2) {(cover > 1).sum()}")
    print("UVLight self-overlap texels per object:", {k: v for k, v in selfov.items() if v})
    print("UVLight texel density / median: " + ", ".join(f"{k} {v / ref:.2f}" for k, v in sorted(dens.items())))


lightmap_uvs(sorted([o for o in bpy.context.scene.objects if o.type == "MESH"], key=lambda o: o.name))


def glb_check(path):
    import json, struct
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    prims = [(me["name"], k, sorted(p["attributes"])) for me in j["meshes"] for k, p in enumerate(me["primitives"])]
    miss = [p for p in prims if "TEXCOORD_0" not in p[2] or "TEXCOORD_1" not in p[2]]
    print(f"GLB check: {len(prims)} primitives, missing TEXCOORD_0/1: {miss or 'none'}; "
          f"nodes {[nd['name'] for nd in j['nodes']]}; materials {[m['name'] for m in j['materials']]}")


# meshopt with the position filter at 20 bits (~8 um at 2.3 m: every shelf height stays exact; the exporter's
# default 12 bits moved vertices by ~1 mm, which is why v1 exported uncompressed); normals at 10 bits.
import io_scene_gltf2.io.exp.meshopt as _mo
_enc = _mo.MeshoptEncoder.encode_attribute


def _enc_bits(attribute_name, *a, **k):
    _mo.EXP_FILTER_BITS = 20 if "POSITION" in str(attribute_name) else 10
    return _enc(attribute_name, *a, **k)
_mo.MeshoptEncoder.encode_attribute = staticmethod(_enc_bits)
export_glb(GLB, texcoords=True)
glb_check(GLB)

# ================================================================ previews (grain shown from the UVs; exported materials stay plain)
def grain(mat, hexc, dark=0.72, light=1.18):
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.2, 140.0, 1.0)   # stretched along u: grain lines run along u
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 1.0
    nz.inputs["Detail"].default_value = 6.0
    nz.inputs["Distortion"].default_value = 0.6
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    c = srgb(hexc)
    ramp.color_ramp.elements[0].color = (*[x * dark for x in c], 1)
    ramp.color_ramp.elements[1].color = (*[x * light for x in c], 1)
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[1].position = 0.65
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], nz.inputs["Vector"])
    nt.links.new(nz.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])


if os.environ.get("PREVIEW", "1") == "1":
    grain(M_WAL, "#6e4c31")
    grain(M_BACK, "#3b2819", 0.8, 1.15)
    tag = os.environ.get("TAG", "")
    bpy.context.scene.view_settings.exposure = float(os.environ.get("EXPO", "-1.2"))  # studio lights are hot: read as walnut
    cfg = {
        "three34": dict(elev=12, azim=32, dist_scale=1.65),
        "side": dict(elev=14, azim=60, dist_scale=0.27, target=Vector((XO, -0.04, 0.2))),
        "base": dict(elev=16, azim=38, dist_scale=0.1, target=Vector((XO, YF, 0.05))),
        "sidefull": dict(elev=8, azim=80, dist_scale=1.45),
        "topslot": dict(elev=-6, azim=28, dist_scale=0.2, target=Vector((0.55, YF, 2.17))),
        "front": dict(elev=4, azim=0, dist_scale=1.6),
        "joint": dict(elev=14, azim=-38, dist_scale=0.11, target=Vector((XI - 0.01, YF, 1.09))),
        "cornice": dict(elev=8, azim=40, dist_scale=0.13, target=Vector((XO, YF, 2.25))),
        "plinth": dict(elev=12, azim=35, dist_scale=0.13, target=Vector((XO - 0.03, YF, 0.07))),
    }
    for v in os.environ.get("VIEWS", "three34,cornice,plinth").split(","):
        preview(os.path.join(OUTD, f"bookshelf_{v}{tag}.png"), **cfg[v])

# ================================================================ re-import check (three.js coords)
reset()
bpy.ops.import_scene.gltf(filepath=GLB)
bpy.context.view_layer.update()
print("=" * 70)
print("RE-IMPORT", GLB, os.path.getsize(GLB), "bytes")
tot = 0
dg = bpy.context.evaluated_depsgraph_get()
for o in bpy.context.scene.objects:
    if o.type != "MESH":
        continue
    me = o.evaluated_get(dg).to_mesh()
    me.calc_loop_triangles()
    tot += len(me.loop_triangles)
    cs = [o.matrix_world @ v.co for v in me.vertices]
    lo = [min(c[i] for c in cs) for i in range(3)]
    hi = [max(c[i] for c in cs) for i in range(3)]
    L = o.matrix_world.translation
    print(f"node {o.name:8s} loc three ({L.x:+.3f}, {L.z:+.3f}, {-L.y:+.3f}) tris={len(me.loop_triangles):5d} "
          f"mats={[m.name for m in o.data.materials]} uv={[u.name for u in o.data.uv_layers]} | "
          f"three x {lo[0]:+.4f}..{hi[0]:+.4f}  y {lo[2]:+.4f}..{hi[2]:+.4f}  z {-hi[1]:+.4f}..{-lo[1]:+.4f}")
print("total triangles:", tot)
print("=" * 70)
