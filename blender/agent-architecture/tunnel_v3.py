"""Players' tunnel, v3: the walk-out, for Tunnel.tsx (public/models/tunnel.glb) and its baked light
(public/lightmaps/matchday/props/tunnel.webp).

v2 read as "an accessible ramp" (blank blockwork, steel handrails on brackets) and from the room as a
dark rectangle. v3 is a stadium players' tunnel: club-navy channel-quilted padding in bays between
backlit light columns, a continuous navy bulkhead band along the top of each wall with a satin gold
edge line running the full length to the exit, ceiling light bars over each pair of columns (the
light rhythm down the tunnel), two backlit crest panels (one per wall, at different bays), and over
the exit a crest badge between gold rules. No handrails. The floodlit pitch (the site's Stadium
plane) lights the far end; the room lights the near end.

Frame of reference as tunnel.py / tunnel_v2.py: origin = floor level, centre of the opening, on the
back-wall plane ([TUNNEL.x, 0, ROOM.BACK] in the room). Blender +Y runs INTO the tunnel (three.js
-Z); the corridor ends at Blender Y = 4.998, just short of the site's Stadium plane (Y = 5).

Materials and how Tunnel.tsx draws them:
  baked (MeshBasic x light map): PortalNavy, WallPad (+ the site's vinyl grain), WallNavy, Bezel,
      RubberBase, Ceiling, Rubber, FloorLine. All dielectric (a metal bakes black).
  live: PortalGold (satin metal), Steel (threshold).
  glowing, unlit on the site: LED (ceiling bars), LEDGraze (the grazing lines over the padding),
      LEDColumn / LEDColumnFront (the columns' light bars: UVMap u from the front corner back across
      each side face, 0 over the front face, v up the column), LEDCrest (the wall
      panels: UVMap 0-1 over each panel as seen from inside, v from the top down), LEDBadge (UVMap =
      the crest drawing, see drawCrestBadge in src/lib/crest.ts: canvas x across, y down, the badge
      filling it). Both v-down layouts suit a canvas texture with its default flipY.
  "LED*" and the gold/steel match LIVE in useModel.ts, so they never sample the light map.

UV layers on every mesh: "UVMap" (padding: metres along the wall / up it, for the vinyl grain;
panels and badge as above; elsewhere a copy of UVLight) and "UVLight" (baked surfaces packed into
one 0-1 square; the rest get a planar layout that is never sampled).

The light map is baked here, from the tunnel alone (not bake_room.py, which needs an export of the
whole room): Cycles diffuse light (direct + bounced, no colour) into UVLight, stored as light *
FIXED_SCALE (the matchday SCALE in lightmaps.ts, as the other props), blurred and sRGB-encoded
exactly like bake_room.py, then converted like convert_prop_lightmaps.py.

Env: OUTD (default scratchpad/muse/tunnel/blender); EXPORT=1 (tunnel.glb), BAKE=1 (tunnel.png and
tunnel.webp), RENDER=1 (previews: down the tunnel from the Contact camera, and in from the room);
SAMPLES (bake, default 512); BAKE_SIZE (default 1024).
Run: blender/run_blender.sh agent-architecture/tunnel_v3.py
then copy OUTD/tunnel.glb to public/models/ and OUTD/webp/tunnel.webp to public/lightmaps/matchday/props/.
"""
import sys, os, math, subprocess
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))      # blender/ (common.py)
sys.path.insert(0, HERE)                       # archlib.py
from archlib import *
import common
import numpy as np

REPO = os.path.dirname(os.path.dirname(HERE))
OUTD = os.environ.get("OUTD") or "/private/tmp/claude-501/s/511598467265/scratchpad/muse/tunnel/blender"
os.makedirs(OUTD, exist_ok=True)
EXPORT = os.environ.get("EXPORT", "1") == "1"
BAKE = os.environ.get("BAKE", "1") == "1"
RENDER = os.environ.get("RENDER", "1") == "1"
SAMPLES = int(os.environ.get("SAMPLES", "512"))
BAKE_SIZE = int(os.environ.get("BAKE_SIZE", "1024"))
FIXED_SCALE = 0.27843                          # SCALE of the matchday bake (lightmaps.ts)
STADIUM = os.path.join(REPO, "public", "textures", "stadium-color.webp")

reset()

HW, HT, LEN = 0.6, 2.5, 5.0
Y0, Y1 = 0.01, 4.998            # corridor: behind the room portal .. just short of the stadium plane
YP = 4.86                       # room-side face of the pitch-end portal frame
RET = 0.04                      # depth of the navy returns just inside the room portal
NB = 6                          # bays per wall
PL = (YP - Y0) / NB
FINS = [Y0 + PL * i for i in range(1, NB)]     # light columns and ceiling bars
PF = 0.575                      # face of the padding at its seams (|x|)
CR = 0.03                       # how far each channel puffs out at its crown
FX = 0.515                      # face of the light columns and the bulkhead band (|x|), clear of the crowns
LD = 0.03                       # depth of the frosted light bar at the front of each column
FW = 0.03                       # half width of a light column, along the tunnel
Z_SK = 0.12                     # top of the rubber skirting
Z_PT = 2.18                     # top of the padding = underside of the bulkhead band
NCH = 9                         # quilted channels per bay
LIGHTBOX = {(-1, 2), (1, 3)}    # (side, bay) of the two backlit crest panels: not a mirror pair
# pitch-end opening: half width, height. Lower than v2's 2.32 to give the crest a header: it only hides
# night sky at the top of the stadium picture (the floodlights sit at about 1.95 m)
PX, PZ = 0.48, 2.12
# exit crest: width (height 1.2x), centre height; low in the header so it stays whole in the phones'
# narrower framing of the Contact view, which shows the far end up to about 2.41 m
BADGE_W, BADGE_Z = 0.19, 2.27

M = {
    "PortalNavy": mat("PortalNavy", "#17224f", 0.0, 0.4),
    "Steel": mat("Steel", "#b8c0cc", 0.95, 0.3),
    "PortalGold": mat("PortalGold", "#c9a55a", 1.0, 0.3),
    # lighter than the room's navy on purpose: the site's grade (contrast in linear light) crushes anything
    # much darker to flat black-blue, and the quilting's relief went with it
    "WallPad": mat("WallPad", "#363e64", 0.0, 0.45),
    "WallNavy": mat("WallNavy", "#141c3f", 0.0, 0.55),
    "Bezel": mat("Bezel", "#6f7683", 0.0, 0.4),
    "RubberBase": mat("RubberBase", "#15181e", 0.0, 0.6),
    "Ceiling": mat("Ceiling", "#11162c", 0.0, 0.7),
    "LED": mat("LED", "#fff2de", 0.0, 0.4, emit="#ffe9d0", strength=20.0),
    # the columns' side faces wash the padding along the wall; their front face, across the tunnel, is
    # kept dim in the bake: frontal light flattens the quilting (on the site both glow alike)
    "LEDColumn": mat("LEDColumn", "#fff2de", 0.0, 0.4, emit="#ffe9d0", strength=2.2),
    "LEDColumnFront": mat("LEDColumnFront", "#fff2de", 0.0, 0.4, emit="#ffe9d0", strength=0.5),
    "LEDGraze": mat("LEDGraze", "#fff2de", 0.0, 0.4, emit="#ffe9d0", strength=14.0),
    "LEDCrest": mat("LEDCrest", "#22346f", 0.0, 0.5, emit="#5a6ea8", strength=0.7),
    "LEDBadge": mat("LEDBadge", "#c9a55a", 0.0, 0.5, emit="#c9a55a", strength=0.6),
    "Rubber": mat("Rubber", "#34373e", 0.0, 0.82),
    "FloorLine": mat("FloorLine", "#e6e8ec", 0.0, 0.5),
}


def add(bm, name, m, group, smooth=True):
    ob = to_obj(bm, name, M[m], group, smooth)
    check_volume(ob)
    return ob


def face_dir(bm, d):
    """Orient every face of bm so its normal points along vector d."""
    for f in bm.faces:
        f.normal_update()
        if f.normal.dot(Vector(d)) < 0:
            f.normal_flip()


def set_uv(bm, fn, name="UVMap"):
    """fn(co) -> (u, v), Blender convention (v up)."""
    uvl = bm.loops.layers.uv.get(name) or bm.loops.layers.uv.new(name)
    for f in bm.faces:
        for l in f.loops:
            l[uvl].uv = fn(l.vert.co)


def box(bm, x0, x1, y0, y1, z0, z1, keep=None):
    """An axis-aligned box; keep = set of faces to build among {'-x','+x','-y','+y','-z','+z'}."""
    keep = keep or {"-x", "+x", "-y", "+y", "-z", "+z"}
    V = lambda x, y, z: (x, y, z)
    F = {
        "-x": [V(x0, y0, z0), V(x0, y0, z1), V(x0, y1, z1), V(x0, y1, z0)],
        "+x": [V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1), V(x1, y0, z1)],
        "-y": [V(x0, y0, z0), V(x1, y0, z0), V(x1, y0, z1), V(x0, y0, z1)],
        "+y": [V(x0, y1, z0), V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0)],
        "-z": [V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0), V(x1, y0, z0)],
        "+z": [V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1)],
    }
    out = []
    for k, pts in F.items():
        if k in keep:
            f = quad(bm, *pts)
            f.normal_update()
            want = Vector({"-x": (-1, 0, 0), "+x": (1, 0, 0), "-y": (0, -1, 0), "+y": (0, 1, 0),
                           "-z": (0, 0, -1), "+z": (0, 0, 1)}[k])
            if f.normal.dot(want) < 0:
                f.normal_flip()
            out.append(f)
    return out


def xs(s, a, b):
    """The x range between distances a and b from the centre line, on side s, as (lo, hi)."""
    return (min(s * a, s * b), max(s * a, s * b))


# ---------------------------------------------------------------- room-end portal (as v2): navy frame, gold edge bead
PATH = [(HW, 0.0), (HW, HT), (-HW, HT), (-HW, 0.0)]          # outward offset = away from the opening
to_portal = lambda a, b, w: (a, -w, b)
prof = [(0.000, -0.010), (0.000, 0.068), (0.016, 0.068), (0.016, 0.090), (0.150, 0.090)]
prof += arc(0.150, 0.084, 0.006, 90, 0, 3)[1:]
prof += [(0.156, 0.072), (0.160, 0.066), (0.160, -0.010)]
add(sweep(PATH, prof, to_portal, closed_path=False, outward_probe=lambda c, n: n.x < 0), "Portal", "PortalNavy", "Portal")
bead = [(0.0005, 0.0685), (0.0005, 0.0860)] + arc(0.0045, 0.0860, 0.0040, 180, 90, 3)[1:] + [(0.0155, 0.0900), (0.0155, 0.0685)]
add(sweep(PATH, bead, to_portal, closed_path=False, outward_probe=lambda c, n: n.x < 0), "PortalBead", "PortalGold", "Gold")

thr = [(-0.090, 0.0), (-0.078, 0.004)]
for c in [-0.070, -0.062, -0.054, -0.046, -0.038, -0.008, 0.000, 0.008, 0.016]:
    thr += [(c - 0.0012, 0.004), (c - 0.0008, 0.0028), (c + 0.0008, 0.0028), (c + 0.0012, 0.004)]
thr += [(0.026, 0.004), (0.040, 0.0)]
add(prism(thr, -HW + 0.06, HW - 0.06, lambda y, z, x: (x, y, z), caps=(True, True)), "Threshold", "Steel", "Trim")

# navy returns just inside the portal: they close off the padding and the band at the room end
for s in (-1, 1):
    bm = bmesh.new()
    x0, x1 = xs(s, FX, HW)
    box(bm, x0, x1, Y0, Y0 + RET, 0.0, HT, keep={"-y", "+y", "-x" if s > 0 else "+x"})
    add(bm, "Return", "PortalNavy", "Portal", smooth=False)

# ---------------------------------------------------------------- pitch-end portal: navy frame, gold edge, crest between gold rules
outline = [(-HW, 0.0), (-PX, 0.0), (-PX, PZ), (PX, PZ), (PX, 0.0), (HW, 0.0), (HW, HT), (-HW, HT)]
add(prism(outline, YP, Y1, lambda p, q, s: (p, s, q)), "PitchPortal", "PortalNavy", "Portal")
PATH2 = [(PX, 0.0), (PX, PZ), (-PX, PZ), (-PX, 0.0)]
pbead = [(-0.0015, -0.018), (-0.0015, 0.0)] + arc(0.0020, 0.0, 0.0035, 180, 90, 3)[1:] + \
        [(0.016, 0.0035), (0.016, -0.002), (0.002, -0.002), (0.002, -0.018)]
add(sweep(PATH2, pbead, lambda a, b, w: (a, YP - w, b), closed_path=False, outward_probe=lambda c, n: n.x < 0),
    "PitchBead", "PortalGold", "Gold")


def bez2(p0, p1, p2, n):
    return [tuple((1 - t) ** 2 * p0[i] + 2 * (1 - t) * t * p1[i] + t * t * p2[i] for i in range(2))
            for t in (k / n for k in range(n + 1))]


def bez3(p0, p1, p2, p3, n):
    return [tuple((1 - t) ** 3 * p0[i] + 3 * (1 - t) ** 2 * t * p1[i] + 3 * (1 - t) * t * t * p2[i] + t ** 3 * p3[i]
                  for i in range(2)) for t in (k / n for k in range(n + 1))]


def shield_outline(w):
    """The crest's shield (drawCrestBadge, inset 0) in canvas units: x across from the centre, y down."""
    h, hw = 1.2 * w, w / 2
    pts = bez2((-hw, 0), (0, h * 0.05), (hw, 0), 8)
    pts += [(hw, h * 0.46)]
    pts += bez3((hw, h * 0.46), (hw, h * 0.78), (hw * 0.45, h * 0.9), (0, h), 10)[1:]
    pts += bez3((0, h), (-hw * 0.45, h * 0.9), (-hw, h * 0.78), (-hw, h * 0.46), 10)[1:]
    return pts, h


pts, bh = shield_outline(BADGE_W)
top = BADGE_Z + bh / 2
bm = bmesh.new()
f = bm.faces.new([bm.verts.new((x, YP - 0.003, top - y)) for x, y in pts])
face_dir(bm, (0, -1, 0))
set_uv(bm, lambda co: (co.x / BADGE_W + 0.5, (top - co.z) / bh))      # v down: a canvas texture's default flipY
add(bm, "Badge", "LEDBadge", "Badge", smooth=False)

# the gold rules either side of the crest
rule = [(0.0, BADGE_Z - 0.007), (0.005, BADGE_Z - 0.007), (0.006, BADGE_Z - 0.006), (0.006, BADGE_Z + 0.006),
        (0.005, BADGE_Z + 0.007), (0.0, BADGE_Z + 0.007)]
for s in (-1, 1):
    a, b = xs(s, BADGE_W / 2 + 0.05, PX - 0.03)
    add(prism(rule, a, b, lambda u, z, x: (x, YP - u, z)), "Rule", "PortalGold", "Gold")

# ---------------------------------------------------------------- the walls: bays of quilted padding between light columns
def bay_span(b):
    ya = Y0 + b * PL + (FW if b > 0 else RET)
    yb = Y0 + (b + 1) * PL - (FW if b < NB - 1 else 0.0)
    return ya, yb


def channel(bm, s, ya, yb, za, zb):
    """One quilted channel: puffed across its height, tucked in at both ends (into the columns)."""
    NZ = 6
    L = yb - ya
    rows = [(0.0, 0.3), (0.022, 0.75), (0.06, 1.0), (L - 0.06, 1.0), (L - 0.022, 0.75), (L, 0.3)]
    grid = []
    for yy, k in rows:
        grid.append([bm.verts.new((s * (PF - CR * k * math.sin(math.pi * i / NZ) ** 0.4), ya + yy, za + (zb - za) * i / NZ))
                     for i in range(NZ + 1)])
    for r0, r1 in zip(grid, grid[1:]):
        for i in range(NZ):
            bm.faces.new((r0[i], r1[i], r1[i + 1], r0[i + 1]))


for s in (-1, 1):
    pad = bmesh.new()
    for b in range(NB):
        ya, yb = bay_span(b)
        if (s, b) in LIGHTBOX:
            continue
        ch = (Z_PT - Z_SK) / NCH
        for k in range(NCH):
            channel(pad, s, ya, yb, Z_SK + k * ch, Z_SK + (k + 1) * ch)
    face_dir(pad, (-s, 0, 0))
    set_uv(pad, lambda co: (co.y, co.z))
    add(pad, "Pad", "WallPad", "Walls")

# the backlit crest panels: a navy bezel round a glowing panel, filling the bay
BZ = 0.03
for (s, b) in sorted(LIGHTBOX):
    ya, yb = bay_span(b)
    bm = bmesh.new()
    x0, x1 = xs(s, PF - 0.012, PF)
    keep = {"-y", "+y", "-z", "+z", "+x" if s < 0 else "-x"}
    box(bm, x0, x1, ya, yb, Z_SK, Z_SK + BZ, keep)
    box(bm, x0, x1, ya, yb, Z_PT - BZ, Z_PT, keep)
    box(bm, x0, x1, ya, ya + BZ, Z_SK + BZ, Z_PT - BZ, keep)
    box(bm, x0, x1, yb - BZ, yb, Z_SK + BZ, Z_PT - BZ, keep)
    add(bm, "Bezel", "PortalNavy", "Portal", smooth=False)
    bm = bmesh.new()
    pa, pb, za, zb = ya + BZ, yb - BZ, Z_SK + BZ, Z_PT - BZ
    xp = s * (PF - 0.004)
    quad(bm, (xp, pa, za), (xp, pb, za), (xp, pb, zb), (xp, pa, zb))
    face_dir(bm, (-s, 0, 0))
    # u runs left to right as seen from inside (+Y on the left wall, -Y on the right), v top to bottom
    set_uv(bm, lambda co: (((co.y - pa) if s < 0 else (pb - co.y)) / (pb - pa), (zb - co.z) / (zb - za)))
    add(bm, "Crest", "LEDCrest", "Crest", smooth=False)

# light columns: a navy pilaster with a frosted light bar along its front edge (glowing on its three
# open faces), standing clear of the padding so its edges stay straight
for s in (-1, 1):
    bm = bmesh.new()
    fr = bmesh.new()
    nv = bmesh.new()
    for y in FINS:
        x0, x1 = xs(s, FX, FX + LD)
        box(bm, x0, x1, y - FW, y + FW, Z_SK, Z_PT, keep={"-y", "+y"})
        box(fr, x0, x1, y - FW, y + FW, Z_SK, Z_PT, keep={"+x" if s < 0 else "-x"})
        x0, x1 = xs(s, FX + LD, PF)
        box(nv, x0, x1, y - FW, y + FW, Z_SK, Z_PT, keep={"-y", "+y"})
    # UVMap: u from the front corner back across each side face (the front face is all u = 0), v up
    set_uv(bm, lambda co: ((abs(co.x) - FX) / LD, (co.z - Z_SK) / (Z_PT - Z_SK)))
    set_uv(fr, lambda co: (0.0, (co.z - Z_SK) / (Z_PT - Z_SK)))
    add(bm, "Column", "LEDColumn", "Columns", smooth=False)
    add(fr, "ColumnFront", "LEDColumnFront", "Columns", smooth=False)
    add(nv, "Pilaster", "PortalNavy", "Portal", smooth=False)

# the bulkhead band along the top of each wall (front and underside), and its gold edge line
for s in (-1, 1):
    bm = bmesh.new()
    x0, x1 = xs(s, FX, PF)
    box(bm, x0, x1, Y0 + RET, YP, Z_PT, HT, keep={"+x" if s < 0 else "-x", "-z"})
    set_uv(bm, lambda co: (co.y, co.z))
    add(bm, "Band", "WallNavy", "Band", smooth=False)
    edge = [(-0.006, Z_PT - 0.004), (0.010, Z_PT - 0.004), (0.010, Z_PT + 0.016), (-0.003, Z_PT + 0.016),
            (-0.006, Z_PT + 0.013)]
    add(prism(edge, Y0 + RET, YP, lambda u, z, y: (s * (FX - u), y, z)), "GoldLine", "PortalGold", "Gold")
    # a wall-grazing LED line in the band's underside, just in front of the padding: it rakes light
    # down the quilting so every channel shows its crown and seams
    bm = bmesh.new()
    a, b = xs(s, PF - 0.027, PF - 0.013)
    quad(bm, (a, Y0 + RET, Z_PT - 0.001), (b, Y0 + RET, Z_PT - 0.001), (b, YP, Z_PT - 0.001), (a, YP, Z_PT - 0.001))
    face_dir(bm, (0, 0, -1))
    add(bm, "Graze", "LEDGraze", "LED", smooth=False)

# rubber cove skirting (120 mm), continuous under the columns
skirt = [(0.0, 0.120), (0.009, 0.120), (0.013, 0.116), (0.013, 0.040)]
skirt += arc(0.043, 0.040, 0.030, 180, 270, 8)[1:]
skirt += [(0.050, 0.006), (0.054, 0.0), (0.0, 0.0)]
for s in (-1, 1):
    add(prism(skirt, Y0 + RET, YP, lambda u, z, y: (s * (PF - u), y, z), caps=(False, False)), "Skirting", "RubberBase", "Skirting")

# ---------------------------------------------------------------- ceiling between the bands, a recessed light bar over each pair of columns
TW, TL = 0.035, FX - 0.04
bm = bmesh.new()
edges = [Y0] + [e for r in FINS for e in (r - TW, r + TW)] + [YP]
for a, b in zip(edges[::2], edges[1::2]):
    quad(bm, (-FX, a, HT), (FX, a, HT), (FX, b, HT), (-FX, b, HT))
for r in FINS:
    for s in (-1, 1):
        quad(bm, (s * TL, r - TW, HT), (s * FX, r - TW, HT), (s * FX, r + TW, HT), (s * TL, r + TW, HT))
face_dir(bm, (0, 0, -1))
set_uv(bm, lambda co: (co.x, co.y))
add(bm, "Ceiling", "Ceiling", "Ceiling", smooth=False)

for r in FINS:
    bm = bmesh.new()
    out_, in_ = rrect(2 * TL, 2 * TW, 0.006, 2, 0, r), rrect(2 * TL - 0.016, 2 * TW - 0.016, 0.003, 2, 0, r)
    rings = [[bm.verts.new((x, y, z)) for x, y in pts_] for pts_, z in
             ((out_, HT), (out_, HT - 0.0012), (in_, HT - 0.0012), (in_, HT + 0.008))]
    n = len(out_)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(n):
            bm.faces.new((r0[k], r0[(k + 1) % n], r1[(k + 1) % n], r1[k]))
    for g in bm.faces:                               # all seen from below / inside the slot
        g.normal_update()
        c = g.calc_center_median()
        if abs(g.normal.z) > 0.7 and g.normal.z > 0:
            g.normal_flip()
        elif abs(g.normal.z) <= 0.7 and g.normal.dot(Vector((-c.x, r - c.y, 0))) < 0:
            g.normal_flip()
    add(bm, "Bezel", "Bezel", "Bezels")
    bm = bmesh.new()
    rows = []
    for i in range(5):
        t = -1 + 2 * i / 4
        rows.append([bm.verts.new((x, r + (TW - 0.009) * t, HT + 0.006 - 0.006 * (1 - t * t))) for x in (-TL + 0.009, TL - 0.009)])
    for r0, r1 in zip(rows, rows[1:]):
        bm.faces.new((r0[0], r1[0], r1[1], r0[1]))
    face_dir(bm, (0, 0, -1))
    add(bm, "LED", "LED", "LED")

# ---------------------------------------------------------------- floor (as v2): dark rubber, ribbed field, white edge lines
FXR, RH, PITCH = 0.44, 0.0028, 0.022
RY0 = 0.05
bm = bmesh.new()                                     # flat rubber where the ribbed field doesn't cover it
for s in (-1, 1):
    a, b = xs(s, FXR + 0.006, HW)
    quad(bm, (a, RY0, 0.0), (b, RY0, 0.0), (b, Y1, 0.0), (a, Y1, 0.0))
quad(bm, (-HW, Y0, 0.0), (HW, Y0, 0.0), (HW, RY0, 0.0), (-HW, RY0, 0.0))
face_dir(bm, (0, 0, 1))
add(bm, "FloorBase", "Rubber", "Floor", smooth=False)

run = [(-FXR - 0.006, 0.0), (-FXR, 0.0007)]
x0 = -FXR
while x0 + PITCH <= FXR + 1e-6:
    run += [(x0 + 0.004, 0.0007), (x0 + 0.0065, RH), (x0 + 0.0155, RH), (x0 + 0.018, 0.0007)]
    x0 += PITCH
run += [(FXR, 0.0007), (FXR + 0.006, 0.0)]
bm = bmesh.new()
# ramped down at both ends: open rib ends showed as a dotted line across the exit
rings = [[bm.verts.new((x, y, z * k)) for x, z in run]
         for y, k in ((RY0, 0.0), (RY0 + 0.012, 1.0), (Y1 - 0.012, 1.0), (Y1, 0.0))]
for ra, rb in zip(rings, rings[1:]):
    for i in range(len(run) - 1):
        bm.faces.new((ra[i], ra[i + 1], rb[i + 1], rb[i]))
for f in bm.faces:
    f.normal_update()
    if f.normal.z < 0:
        f.normal_flip()
add(bm, "Ribbed", "Rubber", "Floor")

bm = bmesh.new()
for s in (-1, 1):
    quad(bm, (s * 0.458, RY0, 0.0006), (s * 0.508, RY0, 0.0006), (s * 0.508, YP, 0.0006), (s * 0.458, YP, 0.0006))
face_dir(bm, (0, 0, 1))
add(bm, "FloorLines", "FloorLine", "FloorLines", smooth=False)

# ---------------------------------------------------------------- join, shade
ORDER = ["Portal", "Gold", "Trim", "Walls", "Crest", "Columns", "Band", "Skirting", "Ceiling", "Bezels", "LED",
         "Badge", "Floor", "FloorLines"]
final = join_groups(ORDER)
for g, ob in final.items():
    if g in ("Band", "Ceiling", "FloorLines", "Floor", "Crest", "Columns", "Badge", "Portal"):
        finish(ob, 30) if g == "Portal" else finish(ob, flat=True)
    elif g in ("Walls", "LED"):
        finish(ob, 60, weighted=False)
    else:
        finish(ob, 40)

# ---------------------------------------------------------------- UV layers
LIVE_GROUPS = {"Gold", "Trim", "LED", "Columns", "Crest", "Badge"}   # never sample the light map
BAKED = [ob for g, ob in final.items() if g not in LIVE_GROUPS]


def light_uvs(objs):
    baked = [o for o in objs if o.name not in LIVE_GROUPS]
    live = [o for o in objs if o.name in LIVE_GROUPS]
    copy = set()
    for ob in objs:
        me = ob.data
        if "UVMap" not in me.uv_layers:
            me.uv_layers.new(name="UVMap")
            copy.add(ob.name)
        me.uv_layers.active = me.uv_layers.get("UVLight") or me.uv_layers.new(name="UVLight")
    bpy.ops.object.select_all(action="DESELECT")
    for ob in baked:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = baked[0]
    bpy.context.scene.tool_settings.use_uv_select_sync = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.reveal()
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.01, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin=0.006)
    bpy.ops.object.mode_set(mode="OBJECT")
    for ob in live:
        me = ob.data
        lay = me.uv_layers["UVLight"]
        for poly in me.polygons:
            for li in poly.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                lay.data[li].uv = (min(max((co.y + 0.1) / 5.2, 0), 1), min(max(co.z / 2.7, 0), 1))
    for ob in objs:
        me = ob.data
        if ob.name in copy:
            buf = [0.0] * (2 * len(me.loops))
            me.uv_layers["UVLight"].data.foreach_get("uv", buf)
            me.uv_layers["UVMap"].data.foreach_set("uv", buf)
        for lay in me.uv_layers:                     # snap to a 1/8192 grid: compresses ~2x better
            buf = [0.0] * (2 * len(me.loops))
            lay.data.foreach_get("uv", buf)
            lay.data.foreach_set("uv", [round(x * 8192.0) / 8192.0 for x in buf])
        me.uv_layers.active = me.uv_layers["UVMap"]
        me.uv_layers["UVMap"].active_render = True
        assert [l.name for l in me.uv_layers] == ["UVMap", "UVLight"], (ob.name, [l.name for l in me.uv_layers])


light_uvs(list(final.values()))
report(list(final.values()))
if EXPORT:
    common.export_glb(os.path.join(OUTD, "tunnel.glb"), texcoords=True)

# ---------------------------------------------------------------- the room and the pitch, for the bake and previews only
def plane(name, corners, m):
    bm = bmesh.new()
    quad(bm, *corners)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    me.materials.append(m)
    return ob


def emitter(name, rgb, strength, image=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*rgb, 1)
    em.inputs["Strength"].default_value = strength
    if image:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(image)
        nt.links.new(tex.outputs["Color"], em.inputs["Color"])
    nt.links.new(em.outputs[0], out.inputs[0])
    return m


# the room's back wall round the portal (pale plaster) and its floor: the room's light comes in through the portal
wallm = mat("RoomWall", "#d9d2c3", 0.0, 0.9, cull=False)
for (xa, xb, za, zb) in ((-3.2, -0.76, 0, 3.4), (0.76, 3.2, 0, 3.4), (-0.76, 0.76, 2.66, 3.4)):
    plane("RoomWall", [(xa, -0.0905, za), (xa, -0.0905, zb), (xb, -0.0905, zb), (xb, -0.0905, za)], wallm)
plane("RoomFloor", [(-3.2, -6, 0), (3.2, -6, 0), (3.2, -0.0905, 0), (-3.2, -0.0905, 0)], mat("RoomFloor", "#3c3e44", 0.0, 0.9, cull=False))
# the room's lit expanse behind the camera: a big soft warm source
glow = plane("RoomGlow", [(-3.2, -2.0, 0.0), (3.2, -2.0, 0.0), (3.2, -2.0, 3.4), (-3.2, -2.0, 3.4)],
             emitter("RoomGlowM", (1.0, 0.86, 0.7), 3.2))
glow.visible_camera = False
# the floodlit pitch through the far opening (Tunnel.tsx draws the photo there)
pitch = plane("Pitch", [(-HW, 5.0, 0), (HW, 5.0, 0), (HW, 5.0, HT), (-HW, 5.0, HT)],
              emitter("PitchM", (0.82, 0.9, 1.0), 10.0))

world = bpy.data.worlds.new("W")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0, 0, 0, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.0
S = bpy.context.scene
S.world = world
S.render.engine = "CYCLES"
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    S.cycles.device = "GPU"
except Exception as ex:
    print("GPU unavailable:", ex)

# ---------------------------------------------------------------- bake the light map
if BAKE:
    S.cycles.samples = SAMPLES
    S.cycles.use_denoising = False
    S.render.bake.use_pass_direct = True
    S.render.bake.use_pass_indirect = True
    S.render.bake.use_pass_color = False
    S.render.bake.margin = 4
    img = bpy.data.images.new("tunnel", BAKE_SIZE, BAKE_SIZE, float_buffer=True)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in BAKED:
        ob.data.uv_layers.active = ob.data.uv_layers["UVLight"]
        for slot in ob.material_slots:
            m = slot.material.copy()
            slot.material = m
            node = m.node_tree.nodes.new("ShaderNodeTexImage")
            node.image = img
            m.node_tree.nodes.active = node
        ob.select_set(True)
    bpy.context.view_layer.objects.active = BAKED[0]
    bpy.ops.object.bake(type="DIFFUSE")
    px = np.array(img.pixels[:], dtype=np.float32).reshape(BAKE_SIZE, BAKE_SIZE, 4)[:, :, :3]
    lit = px[px.max(axis=2) > 1e-4]
    print("bake p50 %.3f p99 %.3f p99.9 %.3f max %.3f  (clips above %.2f)" % (
        float(np.percentile(lit, 50)), float(np.percentile(lit, 99)), float(np.percentile(lit, 99.9)), float(lit.max()), 1 / FIXED_SCALE))
    k = np.array([1, 4, 6, 4, 1], np.float32) / 16                   # as bake_room.py
    for axis in (0, 1):
        px = np.apply_along_axis(lambda r: np.convolve(np.pad(r, 2, mode="edge"), k, mode="valid"), axis, px)
    v = np.clip(px * FIXED_SCALE, 0, 1)
    v = np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)
    out = bpy.data.images.new("tunnel-8", BAKE_SIZE, BAKE_SIZE, alpha=False)
    out.colorspace_settings.name = "Non-Color"
    out.pixels = np.concatenate([v, np.ones((BAKE_SIZE, BAKE_SIZE, 1), np.float32)], axis=2).ravel().tolist()
    pdir = os.path.join(OUTD, "props")
    os.makedirs(pdir, exist_ok=True)
    out.filepath_raw = os.path.join(pdir, "tunnel.png")
    out.file_format = "PNG"
    out.save()
    print("saved", out.filepath_raw)
    # to WebP like convert_prop_lightmaps.py (needs the system python's numpy + Pillow)
    r = subprocess.run(["/usr/bin/env", "python3", os.path.join(os.path.dirname(HERE), "convert_prop_lightmaps.py"),
                        pdir, os.path.join(OUTD, "webp")], capture_output=True, text=True)
    print(r.stdout, r.stderr)
    # restore the plain materials for the previews
    for ob in BAKED:
        ob.data.uv_layers.active = ob.data.uv_layers["UVMap"]

# ---------------------------------------------------------------- previews, graded roughly like the site (Neutral, exposure 1.85)
if RENDER:
    pitch.data.materials[0] = emitter("PitchPhoto", (1, 1, 1), 1.15, image=STADIUM)
    # the photo is a plain picture on the plane: u across, v up
    me = pitch.data
    uvl = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uvl.data[li].uv = ((co.x + HW) / (2 * HW), co.z / HT)
    S.view_settings.view_transform = "Khronos PBR Neutral"
    S.view_settings.look = "None"
    S.view_settings.exposure = math.log2(1.85 * 1.012)
    S.cycles.samples = 96
    S.cycles.use_denoising = True
    for name, loc, target, lens, size in (
        ("contact", (0.0, 0.55, 1.45), (0.0, 5.0, 1.3), None, (960, 600)),
        ("room", (3.75, -12.5, 1.6), (-0.3, 0.0, 1.25), 70, (900, 900)),
    ):
        cam = bpy.data.cameras.new("Cam")
        if lens:
            cam.lens = lens
        else:
            cam.sensor_fit = "VERTICAL"
            cam.angle_y = math.radians(45)
        cam.clip_start = 0.05
        cob = bpy.data.objects.new("Cam", cam)
        S.collection.objects.link(cob)
        cob.location = loc
        cob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        S.camera = cob
        S.render.resolution_x, S.render.resolution_y = size
        S.render.filepath = os.path.join(OUTD, f"preview-{name}.png")
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cob)
        print("preview", S.render.filepath)
