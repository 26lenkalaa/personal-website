"""System python3 + PIL: a replica of the site's Notebook cover canvas (400x520 nominal, drawn at 2x),
used ONLY to preview the model in Blender. Not part of the GLB."""
import os
from PIL import Image, ImageDraw, ImageFont

S = 2
W, H = 400 * S, 520 * S
navy, lily = (0x13, 0x22, 0x57), (0xF5, 0xF7, 0xFB)
img = Image.new("RGB", (W, H), navy)
d = ImageDraw.Draw(img, "RGBA")
d.rectangle([0, 0, 26 * S - 1, H], fill=(255, 255, 255, int(0.08 * 255)))
lw = 3 * S
x0, y0, x1, y1 = 60 * S, 70 * S, (400 - 60) * S, 190 * S
d.rectangle([x0 - lw // 2, y0 - lw // 2, x1 + lw // 2, y1 + lw // 2], outline=lily, width=lw)
bold = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 46 * S, index=1)
reg = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 24 * S, index=0)
d.text((200 * S, 145 * S), "DRAFTS", font=bold, fill=lily, anchor="ms")
d.text((200 * S, (520 - 60) * S), "first posts coming soon", font=reg, fill=lily, anchor="ms")
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cover_preview.png")
img.save(out)
print("wrote", out, img.size)
