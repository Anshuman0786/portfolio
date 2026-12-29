"""Download the Poly Haven (CC0) source assets the world's surfaces are made from.

  python3 3d/tools/fetch_polyhaven.py        -> 3d/assets/polyhaven/<asset>/   (never deployed)

Textures: diffuse, OpenGL normal and roughness at 2K (the 1K phone copies are scaled from these).
Models (boulder_01, grass_medium_01): the glTF and its buffers; grass also its alpha and dry
diffuse. One attempt per file: anything that fails is listed at the end with its URL, to be
fetched by hand into the folder named there.
"""
import json
import os
import sys
import urllib.request

DEST = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "polyhaven")
UA = {"User-Agent": "asset-fetch/1.0"}
ASSETS = {
    "old_sandstone_02": "texture", "rocky_terrain": "texture", "gravelly_sand": "texture", "weathered_planks": "texture",
    "metal_plate_02": "texture", "boulder_01": "model", "grass_medium_01": "model",
}
MAPS = ["Diffuse", "nor_gl", "Rough"]
failed = []


def get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return True
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=120) as r, open(path + ".part", "wb") as f:
            f.write(r.read())
        os.replace(path + ".part", path)
        return True
    except Exception as e:  # one attempt only
        failed.append((url, path, str(e)))
        return False


for asset, kind in ASSETS.items():
    d = os.path.join(DEST, asset)
    os.makedirs(d, exist_ok=True)
    meta = os.path.join(DEST, asset + ".files.json")
    if not get(f"https://api.polyhaven.com/files/{asset}", meta):
        continue
    files = json.load(open(meta))
    maps = MAPS + (["Alpha", "dry_diff"] if asset == "grass_medium_01" else [])
    for m in maps:
        if m in files:
            get(files[m]["2k"]["jpg"]["url"] if "jpg" in files[m]["2k"] else files[m]["2k"]["png"]["url"], os.path.join(d, f"{m}.{'jpg' if 'jpg' in files[m]['2k'] else 'png'}"))
        else:
            failed.append((f"(no {m} map listed)", d, "missing in API"))
    if kind == "model":
        g = files["gltf"]["1k"]["gltf"]
        get(g["url"], os.path.join(d, asset + ".gltf"))
        for rel, inc in g.get("include", {}).items():
            if rel.endswith(".bin"):
                get(inc["url"], os.path.join(d, os.path.basename(rel)))
    print(asset, sorted(f for f in os.listdir(d)), flush=True)

if failed:
    print("\nFAILED (download by hand):")
    for url, path, why in failed:
        print(f"  {url}\n     -> {os.path.relpath(path)}   ({why})")
    sys.exit(1)
print("\nall files present:", sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(DEST) for f in fs) // 1024, "kB")
