"""Smooth baked light maps (blur in linear light) and save them as WebP for the site.

Run with plain Python after bake_room.py:  python3 blender/smooth_lightmaps.py <bake-out-dir>
Lighting on the walls and ceiling changes slowly, so a blur removes the
sampling noise of a quick, low-sample bake without losing anything.

Each map is then stretched to the full 8-bit range before it is saved
(WebP, quality 92): the shader multiplies these values by ~60, so dim maps stored
in a few dozen levels, or with lossy WebP blocks, showed as blotches on the
walls. The stretch factor of every map is printed; put it in GAIN in
src/components/clubhouse/lightmaps.ts so the brightness stays the same.

Pass --refine to re-process the WebPs already in public/lightmaps (no bake
needed): a light blur smooths out old quantisation, then the same stretch.
The gains it prints then multiply into the GAIN values already in lightmaps.ts.
"""
import sys
import numpy as np
from PIL import Image

REFINE = "--refine" in sys.argv
args = [a for a in sys.argv[1:] if a != "--refine"]
SRC = args[0] if args else "out/lightmaps"
DST = args[1] if len(args) > 1 else "public/lightmaps"
SIGMA = {  # texels
    "shell-wall-left": 5, "shell-wall-right": 5, "shell-wall-back-right": 4,
    "shell-wall-back-left": 3, "shell-ceiling": 4, "shell-floor": 2,
}

def lin(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)

def enc(v):
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)

def gblur(img, s):
    r = int(3 * s)
    x = np.arange(-r, r + 1)
    k = np.exp(-x * x / (2 * s * s))
    k /= k.sum()
    for axis in (0, 1):
        pad = [(0, 0)] * 3
        pad[axis] = (r, r)
        p = np.pad(img, pad, mode="edge")
        img = sum(k[i] * np.take(p, np.arange(i, i + img.shape[axis]), axis=axis) for i in range(len(k)))
    return img

for name, s in SIGMA.items():
    if REFINE:
        src, s = f"{DST}/{name}.webp", 2
    else:
        src = f"{SRC}/{name}.png"
    a = gblur(lin(np.asarray(Image.open(src).convert("RGB"), dtype=np.float32) / 255.0), s)
    a = np.clip(a, 0, None)
    gain = 0.98 / max(float(a.max()), 1e-6)  # brightest texel just under white
    out = enc(np.clip(a * gain, 0, 1)) * 255
    img = Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8), "RGB")
    img.save(f"{DST}/{name}.webp", "WEBP", quality=92, method=6)
    print(f"saved {name}  gain {gain:.4f}")
