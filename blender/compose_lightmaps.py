"""Mix each baked surface's light with its ambient occlusion, and save it as an 8-bit PNG.

bake_room.py calls this at the end of a bake. Run it on its own (plain Python, numpy
only) to re-mix the .npy files a bake left, without baking again:

    python3 blender/compose_lightmaps.py <bake-out-dir> [--strength 1.6]

then smooth_lightmaps.py (shell) and convert_prop_lightmaps.py (props) as usual.
The light is multiplied by AO ** k, where k = strength * AO_MIX[surface]: the AO
darkens cavities, contact and corners, and leaves open surfaces (AO 1) as baked.
Surfaces in KNEE have their highlights rolled off above that percentile of their light,
and props in LIFT are scaled by that factor.
"""
import json, os, struct, sys, zlib
import numpy as np

# the shipped mix: AO ** 1.6 (AO ** 2 sank the About view's lockers and bench ~7% darker)
STRENGTH = 1.6
# how hard the AO bites on each surface (its exponent, times the strength; default 1):
# the pale ceiling's fittings would ring it with grime at full strength, and the
# floor's wider AO (AO_DIST_FLOOR) would sink the whole strip in front of the bench
AO_MIX = {"shell-ceiling": 0.6, "shell-wall-back-left": 0.8, "shell-floor": 0.75}
# the props share one light-map intensity on the site (PROP_LIGHT, with the tunnel and
# cabinet), so their level is set here: lifted a touch, so their open faces stay as
# bright as before while the AO darkens the cavities
LIFT = {"locker": 1.1, "locker-ends": 1.1, "bench": 1.1}
# highlights rolled off above this percentile: the glowing fittings ring the ceiling
# right round themselves with hot halos
KNEE = {"shell-ceiling": 99}


def write_png(path, rgb):
    """rgb: uint8 (h, w, 3), first row at the top."""
    h, w, _ = rgb.shape
    raw = b"".join(b"\x00" + rgb[y].tobytes() for y in range(h))
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b""))


def blur5(px):
    """A light 5-tap blur, to hide sampling noise (lighting is smooth anyway)."""
    k = np.array([1, 4, 6, 4, 1], np.float32) / 16
    for axis in (0, 1):
        pad = [(0, 0)] * px.ndim
        pad[axis] = (2, 2)
        p = np.pad(px, pad, mode="edge")
        n = px.shape[axis]
        px = sum(k[i] * np.take(p, np.arange(i, i + n), axis=axis) for i in range(5))
    return px


def compose(name, light, ao, scale, strength=STRENGTH):
    """Light (h, w, 3) and AO (h, w), Blender's bottom-up rows -> sRGB uint8, top row first."""
    k = strength * AO_MIX.get(name, 1.0)
    kind = name.rsplit("-", 1)[0] if name.rsplit("-", 1)[-1].isdigit() else name
    px = light * LIFT.get(kind, 1.0) * (np.clip(ao, 0, 1) ** k)[:, :, None]
    if name in KNEE:
        lum = px.mean(axis=2)
        knee = float(np.percentile(lum, KNEE[name]))
        over = np.maximum(lum - knee, 0)
        rolled = np.where(lum > knee, knee + over / (1 + over / knee), lum)
        px = px * (rolled / np.maximum(lum, 1e-6))[:, :, None]
    px = blur5(px)
    v = np.clip(px * scale, 0, 1)
    v = np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)
    return np.clip(v * 255 + 0.5, 0, 255).astype(np.uint8)[::-1]


def compose_dir(d, scale, strength=STRENGTH):
    for f in sorted(os.listdir(d)):
        if not f.endswith(".light.npy"):
            continue
        name = f[: -len(".light.npy")]
        light = np.load(os.path.join(d, f))
        ao = np.load(os.path.join(d, name + ".ao.npy"))
        write_png(os.path.join(d, name + ".png"), compose(name, light, ao, scale, strength))
        print("composed", name, "ao mean", round(float(ao.mean()), 3))


if __name__ == "__main__":
    args = [a for a in sys.argv[1:]]
    strength = STRENGTH
    if "--strength" in args:
        i = args.index("--strength")
        strength = float(args[i + 1])
        del args[i : i + 2]
    out = args[0]
    scale = json.load(open(os.path.join(out, "bake.json")))["scale"]
    compose_dir(out, scale, strength)
    if os.path.isdir(os.path.join(out, "props")):
        compose_dir(os.path.join(out, "props"), scale, strength)
