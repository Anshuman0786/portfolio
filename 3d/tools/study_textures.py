"""The room painting as the study's projection texture: the same picture with its small, far
notebook painted out to bare desk, because the study has a real notebook lying there
(src/world3d/study.js). Writes public/media/3d/study-room.webp.

  python3 3d/tools/study_textures.py
"""
import os
import random
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
src = Image.open(os.path.join(ROOT, "public/media/transitions/01-observatory-room.webp")).convert("RGB")
W, H = src.size
# the open notebook, a little generously (its cover, page edges and ribbon)
BOOK = [(628, 556), (1072, 556), (1024, 458), (680, 460)]
mask = Image.new("L", (W, H), 0)
ImageDraw.Draw(mask).polygon(BOOK, fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(3))
# desk wood: rows of the bare desk beside the book, stretched across, with their own grain
strip = src.crop((440, 526, 580, 548)).resize((460, 110), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.5))
fill = src.copy()
fill.paste(strip, (620, 452))
random.seed(4)
px = fill.load()
for y in range(452, 562):
    for x in range(620, 1080):
        n = random.randint(-5, 5)
        r, g, b = px[x, y]
        px[x, y] = (max(0, min(255, r + n)), max(0, min(255, g + n)), max(0, min(255, b + n)))
out = Image.composite(fill, src, mask)
dest = os.path.join(ROOT, "public/media/3d/study-room.webp")
out.save(dest, "WEBP", quality=84, method=6)
print("wrote", dest, os.path.getsize(dest), "bytes")
