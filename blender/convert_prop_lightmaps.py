"""Convert baked prop light maps (PNG, bake_room.py PROPS=1) to WebP for the site.

python3 blender/convert_prop_lightmaps.py <bake-out-dir>/props <public-dir>/props
A one-texel blur in linear light hides the bake's sampling noise.
"""
import os, sys
import numpy as np
from PIL import Image

SRC, DST = sys.argv[1], sys.argv[2]
os.makedirs(DST, exist_ok=True)

def lin(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)

def enc(v):
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)

k = np.array([0.25, 0.5, 0.25])
for f in sorted(os.listdir(SRC)):
    if not f.endswith(".png"):
        continue
    a = lin(np.asarray(Image.open(os.path.join(SRC, f)).convert("RGB"), dtype=np.float32) / 255.0)
    for axis in (0, 1):
        p = np.pad(a, [(1, 1) if i == axis else (0, 0) for i in range(3)], mode="edge")
        a = sum(k[i] * np.take(p, np.arange(i, i + a.shape[axis]), axis=axis) for i in range(3))
    out = np.clip(enc(np.clip(a, 0, 1)) * 255 + 0.5, 0, 255).astype(np.uint8)
    Image.fromarray(out, "RGB").save(os.path.join(DST, f[:-4] + ".webp"), "WEBP", quality=90, method=6)
    print("saved", f[:-4])
