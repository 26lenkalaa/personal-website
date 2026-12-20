"""Pure-Python (r, z) outlines for the Erlenmeyer flask, in metres, z up.

Shared by flask.py (Blender) and flask_plot.py (a matplotlib check of the
cross-section), so it uses no bpy / mathutils.
"""
import math

H = 0.205        # overall height (top of the rim bead)
R = 0.0735       # widest outer radius, at the heel
RH = 0.009       # outer heel fillet radius
A = math.radians(22.8)   # cone wall tilt from vertical
RN = 0.020       # neck outer radius
RS = 0.025       # outer shoulder fillet radius (cone -> neck)
T = 0.0018       # wall thickness
TB = 0.0028      # base thickness
DOME = 0.0008    # push-up in the middle of the base
RD = 0.045       # radius of the push-up
RB = 0.00275     # rim bead radius (bead inner side flush with the bore)
RF = 0.0008      # small fillet where the neck meets the bead
GAP = 0.0003     # liquid to inner glass clearance
LEVEL = 0.05     # liquid top
MH = 0.0012      # meniscus rise at the wall
MW = 0.003       # meniscus width

ca, sa = math.cos(A), math.sin(A)
N = (ca, sa)                      # outward normal of the cone wall
CH = (R - RH, RH)                 # outer heel centre
D = CH[0] * ca + CH[1] * sa + RH  # outer cone line: r*ca + z*sa = D
CS = (RN + RS, (D + RS - (RN + RS) * ca) / sa)   # shoulder fillet centre (outside the glass)
RHI = RH - T                      # inner heel radius
CHI_Z = TB + RHI
CHI = ((D - T - RHI - CHI_Z * sa) / ca, CHI_Z)   # inner heel centre
BC = (RN - T + RB, H - RB)        # bead centre
CF_X = RN + RF
ZF = BC[1] - math.sqrt((RB + RF) ** 2 - (CF_X - BC[0]) ** 2)
CF = (CF_X, ZF)                   # fillet centre under the bead


def arc(c, rad, a0, a1, steps, include_start=False):
    return [(c[0] + rad * math.cos(a0 + (a1 - a0) * i / steps), c[1] + rad * math.sin(a0 + (a1 - a0) * i / steps))
            for i in range(0 if include_start else 1, steps + 1)]


def dome(r):
    return DOME * (1 - (r / RD) ** 2) ** 2 if r < RD else 0.0


def outer_cone_r(z):
    return (D - z * sa) / ca


BASE_RS = (0.0, 0.018, 0.034, RD)
NCONE = 4   # quads along each straight cone, so no quad is strongly tapered (smooth-normal kinks)


def cone_fill(a, b, n=NCONE):
    """n-1 points strictly between a and b on a straight segment, with an equal radius ratio per step."""
    out = []
    for k in range(1, n):
        r = a[0] * (b[0] / a[0]) ** (k / n)
        t = (r - a[0]) / (b[0] - a[0])
        out.append((r, a[1] + (b[1] - a[1]) * t))
    return out


def glass_profile():
    """Closed outline: outer surface from the base centre up over the bead, then down the bore."""
    p = [(r, dome(r)) for r in BASE_RS]
    p.append((CH[0], 0.0))
    p += arc(CH, RH, -math.pi / 2, A, 6)                 # heel
    top = (CS[0] - RS * ca, CS[1] - RS * sa)              # top of the straight cone
    p += cone_fill(p[-1], top) + [top]
    p += arc(CS, RS, math.pi + A, math.pi, 6)            # shoulder into the neck
    p.append((RN, ZF))                                    # straight neck
    p += arc(CF, RF, math.pi, math.atan2(BC[1] - ZF, BC[0] - CF_X), 3)
    p += arc(BC, RB, math.atan2(ZF - BC[1], CF_X - BC[0]), math.pi, 12)   # rolled rim bead
    # bore: neck, shoulder, cone, heel, base (all offset by the wall thickness)
    p += arc(CS, RS + T, math.pi, math.pi + A, 6, include_start=True)
    heel = arc(CHI, RHI, A, -math.pi / 2, 6, include_start=True)
    p += cone_fill(p[-1], heel[0]) + heel
    p += [(r, TB + dome(r)) for r in reversed(BASE_RS)]
    return p


def liquid_profile():
    """Closed outline of the liquid; returns (points, index of the wall contact ring)."""
    rl = RHI - GAP
    p = [(r, TB + GAP + dome(r)) for r in BASE_RS]
    p.append((CHI[0], TB + GAP))
    p += arc(CHI, rl, -math.pi / 2, A, 6)
    zc = LEVEL + MH
    rc = (D - T - GAP - zc * sa) / ca
    p += cone_fill(p[-1], (rc, zc), 2) + [(rc, zc)]
    contact = len(p) - 1
    for s in (0.96, 0.86, 0.7, 0.48, 0.22, 0.0):      # meniscus, wall -> flat top
        p.append((rc - MW * (1 - s), LEVEL + MH * (1 - math.sqrt(1 - s * s))))
    p.append((0.0, LEVEL))
    return p, contact


def bore_r(z):
    """Inner radius of the glass at height z (for the graduation volumes)."""
    pts = [(CHI[0], TB)] + arc(CHI, RHI, -math.pi / 2, A, 32) + list(reversed(arc(CS, RS + T, math.pi, math.pi + A, 32, include_start=True))) + [(RN - T, H)]
    if z <= TB:
        return 0.0
    for (r0, z0), (r1, z1) in zip(pts, pts[1:]):
        if z0 <= z <= z1:
            return r0 + (r1 - r0) * (z - z0) / (z1 - z0) if z1 > z0 else r1
    return RN - T


def volume_ml(z, dz=0.0001):
    v, zz = 0.0, TB
    while zz < z:
        r = bore_r(zz + dz / 2)
        v += math.pi * r * r * min(dz, z - zz)
        zz += dz
    return v * 1e6


def height_for_ml(ml):
    lo, hi = TB, H
    for _ in range(40):
        mid = (lo + hi) / 2
        if volume_ml(mid, 0.0002) < ml:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2
