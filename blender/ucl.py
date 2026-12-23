import sys, os, math
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "agent-cups"))
from common import *
from cuplib import sweep
from mathutils import Vector

# The legends' big-eared European cup (Bale's honour on the bench): an
# original design in the spirit of the famous trophy, not a replica. Its first
# version had a slender stem and ears like bent wire (narrow bands, a few
# millimetres thick, tapering to nothing at the foot), so from the room it
# read as a wire outline. This one has the weight of solid silver: a broad
# stepped foot on a black plinth, a stout stem with a knop, a fuller vase with
# a rolled lip, and ears as broad, thick bands with domed faces that join the
# rim in a shoulder and run down into the foot of the vase.

reset()
silver = SILVER()
plinth_m = material("Plinth", srgb("#111318"), 0.0, 0.42)
HEIGHT = float(os.environ.get("HEIGHT", "0.32"))  # the cup's height in the room (the plinth adds to it)
PLINTH = 0.07  # plinth height, in the cup's units

# body, modelled 1 unit tall, standing on the plinth's top (z = 0): a broad
# stepped foot, a stout stem with a knop, then a vase opening steadily to a
# rolled lip
body = [
    (0.0, 0.0), (0.175, 0.0), (0.178, 0.012), (0.172, 0.026), (0.158, 0.032),
    (0.152, 0.046), (0.138, 0.054), (0.118, 0.066), (0.1, 0.084), (0.086, 0.11), (0.076, 0.14), (0.072, 0.165),
    (0.084, 0.176), (0.094, 0.19), (0.09, 0.205), (0.078, 0.216),
    (0.074, 0.235), (0.08, 0.27), (0.092, 0.33), (0.106, 0.41), (0.12, 0.5), (0.133, 0.6), (0.143, 0.7),
    (0.15, 0.79), (0.154, 0.86), (0.157, 0.91), (0.162, 0.948), (0.168, 0.975), (0.174, 0.992),
    (0.18, 1.0), (0.18, 1.012), (0.17, 1.014), (0.16, 1.002), (0.15, 0.99), (0.13, 0.975), (0.0, 0.965),
]
lathe(body, "Body", silver, segments=72)

# a round black plinth: a slightly tapered drum with a rounded top edge and a foot band
plinth = [
    (0.0, -PLINTH), (0.24, -PLINTH), (0.244, -PLINTH + 0.006), (0.244, -PLINTH + 0.016), (0.236, -PLINTH + 0.02),
    (0.228, -0.012), (0.224, -0.004), (0.216, 0.0), (0.0, 0.0),
]
lathe(plinth, "Plinth", plinth_m, segments=56)


# The "big ears": each a broad band springing from the rim in a shoulder,
# swinging out to about twice the body's width and sweeping down in one long
# curve to the foot of the vase. Swept along its centre line with an oval
# section, about a ninth of the cup's height across and a quarter of that deep:
# its faces are gently domed, so the room's light rolls across them as on
# polished silver, where flat bands showed one tone, like card. The ends tuck
# inside the body (into the vase wall just under the lip, and into the foot of
# the vase above the stem). (s, t, half-width, half-depth), from the rim down.
EAR = [
    (0.12, 0.95, 0.03, 0.011), (0.16, 0.99, 0.039, 0.012), (0.205, 1.018, 0.045, 0.012),
    (0.255, 1.025, 0.05, 0.013), (0.31, 0.998, 0.054, 0.013), (0.343, 0.925, 0.056, 0.013),
    (0.354, 0.8, 0.057, 0.013), (0.337, 0.675, 0.056, 0.013), (0.292, 0.545, 0.054, 0.013),
    (0.226, 0.433, 0.05, 0.012), (0.15, 0.352, 0.045, 0.012), (0.075, 0.3, 0.038, 0.012),
    (0.04, 0.28, 0.03, 0.011),
]
for side in (1, -1):
    sweep(EAR, (0, 0, 0), (side, 0, 0), (0, 0, 1), sides=16, samples=7, name=f"Ear{side}", mat=silver)

# scale the whole trophy to its size in the room
for o in bpy.context.scene.objects:
    if o.type == "MESH":
        o.scale = (HEIGHT, HEIGHT, HEIGHT)
        o.location = (o.location.x * HEIGHT, o.location.y * HEIGHT, o.location.z * HEIGHT)
bpy.context.view_layer.update()
print("triangles:", tri_count())
tag = os.environ.get("TAG", "ucl")
preview(os.path.join(OUT, f"{tag}.png"), elev=8, azim=12)
preview(os.path.join(OUT, f"{tag}-front.png"), elev=14, azim=0)
if os.environ.get("EXPORT"):
    export_glb(os.environ["EXPORT"])
