"""Cross-section check of the flask outlines (run with plain python3, not Blender)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import flask_profile as fp
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

g = fp.glass_profile()
l, contact = fp.liquid_profile()
out = sys.argv[1]
fig, axes = plt.subplots(1, 3, figsize=(15, 7), gridspec_kw={"width_ratios": [1.2, 1, 1]})
for ax, (xl, yl) in zip(axes, [((-0.08, 0.08), (-0.005, 0.21)), ((0.012, 0.028), (0.19, 0.207)), ((0.045, 0.078), (-0.002, 0.06))]):
    for sgn in (1, -1):
        ax.fill([sgn * r for r, z in g], [z for r, z in g], color="#9cc3ff", alpha=0.6, lw=0.6, ec="k")
        ax.fill([sgn * r for r, z in l], [z for r, z in l], color="#3060d0", alpha=0.7, lw=0.4, ec="navy")
    ax.plot([r for r, z in g], [z for r, z in g], "k.", ms=2)
    ax.plot([r for r, z in l], [z for r, z in l], "r.", ms=2)
    ax.set_xlim(*xl); ax.set_ylim(*yl); ax.set_aspect("equal"); ax.grid(alpha=0.3)
plt.tight_layout()
plt.savefig(out, dpi=90)
print("glass pts", len(g), "liquid pts", len(l))
print("D", fp.D, "shoulder centre", fp.CS, "inner heel centre", fp.CHI, "bead centre", fp.BC, "fillet z", fp.ZF)
print("max r", max(r for r, z in g), "top", max(z for r, z in g))
print("volume at level", round(fp.volume_ml(fp.LEVEL)), "ml; brim-ish (z=0.15)", round(fp.volume_ml(0.15)))
for ml in range(100, 1100, 100):
    print(ml, "ml at z =", round(fp.height_for_ml(ml), 4))
