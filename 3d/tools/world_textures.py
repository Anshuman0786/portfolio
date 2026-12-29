"""Painterly textures for the real-time world, cut from the approved paintings.

  python3 3d/tools/world_textures.py        -> public/media/3d/tex/*.webp

Sky: the desert painting's own sky divided by its soft blur, so only its clouds and brush grain
remain (neutral at mid-grey); the shader lays that over its own gradient.

Surfaces: the Poly Haven CC0 materials (sandstone, rocky terrain, gravelly sand, planks, metal
plate, the boulder's own maps), packed and resized for the web.

Foliage: Poly Haven's dry grass clumps and two scrub bushes drawn stroke by stroke in the
paintings' colours, all with a dark ink edge, on transparent cards.
"""
import math
import os
import random

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
M = os.path.join(ROOT, "public", "media")
OUT = os.path.join(M, "3d", "tex")
os.makedirs(OUT, exist_ok=True)
ART = {
    "desert": Image.open(os.path.join(M, "desktop", "wanderer.webp")).convert("RGB"),
    "approach": Image.open(os.path.join(M, "transitions", "01-observatory-approach.webp")).convert("RGB"),
    "gate": Image.open(os.path.join(M, "transitions", "01-observatory-gate.webp")).convert("RGB"),
}


def detail(img, sigma):
    """img / blur(img), stored with 1.0 at 128."""
    low = img.filter(ImageFilter.GaussianBlur(sigma))
    out = Image.new("RGB", img.size)
    a, b, o = img.load(), low.load(), out.load()
    for y in range(img.size[1]):
        for x in range(img.size[0]):
            o[x, y] = tuple(max(0, min(255, round(128 * a[x, y][c] / max(b[x, y][c], 6)))) for c in range(3))
    return out


def save(img, name, q=88):
    p = os.path.join(OUT, name + ".webp")
    img.save(p, "WEBP", quality=q, method=6)
    print(f"{name:10s} {img.size[0]}x{img.size[1]}  {os.path.getsize(p):7d} bytes")


# the sky: the desert painting's own, clouds and brush grain, less its large gradient (the shader
# supplies that, so the glow stays with the 3D sun whichever way the lens points)
sky = ART["desert"].crop((40, 30, 1190, 462))
save(detail(sky, 110).resize((2048, 512), Image.LANCZOS), "sky", 86)

# ── foliage cards ──
PAL = {
    "ink": (52, 36, 22),
    "olive": [(98, 100, 52), (122, 118, 62), (84, 82, 44), (140, 128, 70)],
    "straw": [(214, 170, 92), (196, 150, 78), (228, 190, 118), (170, 128, 66)],
    "twig": [(96, 70, 46), (120, 88, 56)],
}
S = 4  # supersample


def stroke(d, pts, col, w):
    d.line(pts, fill=PAL["ink"] + (255,), width=w + 2 * S, joint="curve")
    d.line(pts, fill=col + (255,), width=w, joint="curve")


def blade(r, x0, y0, ang, length, bend, n=7):
    pts = []
    for i in range(n + 1):
        t = i / n
        a = ang + bend * t * t
        pts.append((x0 + math.sin(a) * length * t, y0 - math.cos(a) * length * t))
    return pts


def grass(seed, size=512):
    r = random.Random(seed)
    im = Image.new("RGBA", (size * S, size * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    base = size * S * 0.97
    for _ in range(46):
        x0 = size * S * (0.5 + r.gauss(0, 0.07))
        ang = r.gauss(0, 0.42)
        ln = size * S * r.uniform(0.45, 0.93)
        stroke(d, blade(r, x0, base, ang, ln, r.gauss(0, 0.5)), r.choice(PAL["straw"]), int(S * r.uniform(2.2, 4.2)))
    return im.resize((size, size), Image.LANCZOS)


def shrub(seed, size=512):
    r = random.Random(seed)
    im = Image.new("RGBA", (size * S, size * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    base = size * S * 0.98
    tips = []
    for _ in range(13):   # woody stems fanning from the root
        x0 = size * S * (0.5 + r.gauss(0, 0.03))
        ang = r.gauss(0, 0.6)
        ln = size * S * r.uniform(0.4, 0.8)
        pts = blade(r, x0, base, ang, ln, r.gauss(0, 0.45), 9)
        stroke(d, pts, r.choice(PAL["twig"]), int(S * 3.2))
        tips += pts[3:]
    for (x, y) in tips:   # small leaves in clumps along them
        for _ in range(r.randint(3, 6)):
            cx, cy = x + r.gauss(0, size * S * 0.035), y + r.gauss(0, size * S * 0.03)
            a = r.uniform(0, math.pi)
            lw, lh = size * S * r.uniform(0.018, 0.032), size * S * r.uniform(0.008, 0.014)
            leaf = Image.new("RGBA", (int(lw * 2 + 6 * S), int(lw * 2 + 6 * S)), (0, 0, 0, 0))
            ld = ImageDraw.Draw(leaf)
            c = leaf.size[0] / 2
            ld.ellipse((c - lw - S, c - lh - S, c + lw + S, c + lh + S), fill=PAL["ink"] + (255,))
            ld.ellipse((c - lw, c - lh, c + lw, c + lh), fill=r.choice(PAL["olive"]) + (255,))
            leaf = leaf.rotate(math.degrees(a), resample=Image.BICUBIC)
            im.alpha_composite(leaf, (int(cx - c), int(cy - c)))
    return im.resize((size, size), Image.LANCZOS)


# ── Poly Haven surfaces (CC0; fetched by fetch_polyhaven.py into 3d/assets/polyhaven) ──
# Each becomes two files per size: <name>_d (diffuse) and <name>_n (normal x, y in red and green,
# roughness in blue). 2K for the wide film, 1K for phones. The mean diffuse colour goes into
# surfaces.json: the shaders divide by it, so a surface keeps the photograph's detail and takes
# its colour from the paintings' palette.
import json

PH = os.path.join(ROOT, "3d", "assets", "polyhaven")
SURFACES = {"sandstone": "old_sandstone_02", "terrain": "rocky_terrain", "sand": "gravelly_sand", "planks": "weathered_planks",
            "metal": "metal_plate_02", "boulder": "boulder_01"}
manifest = {}
for name, asset in SURFACES.items():
    d = Image.open(os.path.join(PH, asset, "Diffuse.jpg")).convert("RGB")
    n = Image.open(os.path.join(PH, asset, "nor_gl.jpg")).convert("RGB")
    r = Image.open(os.path.join(PH, asset, "Rough.jpg")).convert("L")
    nr = Image.merge("RGB", (n.getchannel("R"), n.getchannel("G"), r))
    mean = d.resize((1, 1), Image.BOX).getpixel((0, 0))
    manifest[name] = {"source": f"polyhaven.com/a/{asset}", "mean": [round(v / 255, 4) for v in mean]}
    for size, tag in ((2048, "2k"), (1024, "1k")):
        # (fine-grained sand is the costliest to compress and the least hurt by it)
        save(d.resize((size, size), Image.LANCZOS), f"{name}_d_{tag}", 58 if name == "sand" else 72)
        save(nr.resize((size, size), Image.LANCZOS), f"{name}_n_{tag}", 50 if name == "sand" else 68)
with open(os.path.join(OUT, "surfaces.json"), "w") as f:
    json.dump(manifest, f, indent=1)

# ── foliage atlas: 3 x 2 cells of 512. Top row and first of the second: Poly Haven's dry grass
# clumps (the whole-clump sprites of grass_medium_01), given a thin ink edge like the drawn
# plants; then the two drawn scrub bushes. ──
GRASS = [(420, 1520, 1116, 1852), (1204, 1552, 1872, 1816), (488, 1824, 1020, 2048), (1180, 1768, 1616, 2048)]
g_rgb = Image.open(os.path.join(PH, "grass_medium_01", "dry_diff.jpg")).convert("RGB")
g_a = Image.open(os.path.join(PH, "grass_medium_01", "Alpha.jpg")).convert("L")


def clump(box, size=512):
    rgb, a = g_rgb.crop(box), g_a.crop(box)
    k = min(size / rgb.size[0], size / rgb.size[1]) * 0.98
    w, h = round(rgb.size[0] * k), round(rgb.size[1] * k)
    rgb, a = rgb.resize((w, h), Image.LANCZOS), a.resize((w, h), Image.LANCZOS)
    # the photograph's straw, lifted toward the paintings' (it is darker and greyer than they are)
    rgb = Image.merge("RGB", [c.point(lambda v, m=m: min(255, int(v * m + 18))) for c, m in zip(rgb.split(), (1.5, 1.42, 1.15))])
    a = a.point(lambda v: min(255, int(v * 1.6)))
    cell = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ink = Image.new("RGBA", (w, h), PAL["ink"] + (0,))
    ink.putalpha(a.filter(ImageFilter.MaxFilter(5)).point(lambda v: int(v * 0.85)))
    cell.alpha_composite(ink, ((size - w) // 2, size - h))
    body = rgb.convert("RGBA")
    body.putalpha(a)
    cell.alpha_composite(body, ((size - w) // 2, size - h))
    return cell


cells = [clump(b) for b in GRASS] + [shrub(5), shrub(12)]
atlas = Image.new("RGBA", (1536, 1024), (0, 0, 0, 0))
for i, cell in enumerate(cells):
    atlas.paste(cell, ((i % 3) * 512, (i // 3) * 512))
# colour bleeds under the transparent edge so filtering never pulls in black
rgb = atlas.convert("RGB")
bleed = rgb.filter(ImageFilter.GaussianBlur(6))
solid = Image.composite(rgb, bleed, atlas.getchannel("A").point(lambda v: 255 if v > 8 else 0))
solid.putalpha(atlas.getchannel("A"))
p = os.path.join(OUT, "foliage.webp")
solid.save(p, "WEBP", quality=86, method=6, exact=True)
print(f"foliage    1536x1024  {os.path.getsize(p):7d} bytes")
half = solid.resize((768, 512), Image.LANCZOS)
p = os.path.join(OUT, "foliage_1k.webp")
half.save(p, "WEBP", quality=84, method=6, exact=True)
print(f"foliage_1k  768x512   {os.path.getsize(p):7d} bytes")
