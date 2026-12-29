"""Export the observatory for the website (Three.js).

  scripts/export_web.sh        (runs this under the memory cap, then compresses into public/media/3d)

Writes to 3d/observatory/export/, without changing observatory.blend:
  observatory.glb   static building (one mesh, one primitive per material), the door leaf as its
                    own node `Gate_Leaf` with its origin on the hinge line, the three terrain
                    meshes (decimated, vertex colour = bed / path / rocky mask) and one copy of
                    every scattered source mesh under `Sources`
  scatter.json      where every rock and plant stands (position, quaternion, scale per source),
                    for GPU instancing, plus cameras, sun, hinge, lantern and a height grid

Blender is Z up, glTF is Y up: everything written here is already in glTF axes
(x, y, z)_blender -> (x, z, -y), so the site never converts.

Procedural materials and Freestyle ink do not survive glTF; only material NAMES are exported and
the site recreates each surface with a small shader (src/world3d/materials.js).
"""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import building  # noqa: E402
import lod  # noqa: E402
import terrain  # noqa: E402
import web_geometry  # noqa: E402
from config import SUN_DIR, Z0  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.abspath(ARGS[ARGS.index("--out") + 1]) if "--out" in ARGS else \
    os.path.abspath(os.path.join(HERE, "..", "export"))
os.makedirs(OUT, exist_ok=True)

C = Matrix.Rotation(-math.pi / 2, 4, "X")   # Blender -> glTF axes
CI = C.inverted()
r3 = lambda v: [round(x, 3) for x in v]     # noqa: E731

sc = bpy.context.scene
col = bpy.data.collections.new("_WebExport")
sc.collection.children.link(col)
LEAF = ("Door_Plank", "Door_Strap", "Door_Rivet", "Door_Ring")
HINGE = Vector((-0.9, building.RECESS, Z0 + building.SILL))
# --lite: the phone's copy. Coarser ground, lighter bushes, and only the far boulder meshes.
LITE = "--lite" in ARGS
NAME = "observatory-lite" if LITE else "observatory"
TERRAIN = {"Terrain_Near": 0.13, "Terrain_Far": 0.07, "Mountain_Ranges": 0.3} if LITE else \
    {"Terrain_Near": 0.3, "Terrain_Far": 0.12, "Mountain_Ranges": 0.32}
PH = os.path.abspath(os.path.join(HERE, "..", "..", "assets", "polyhaven"))   # tools/fetch_polyhaven.py
TWIG_RATIO = 0.13 if LITE else 0.22
LEAF_RATIO = 0.4 if LITE else 1.0


def named(ob, name):
    """Give an export object (and its mesh) exactly this name: the scene's own object steps aside."""
    for data in (bpy.data.objects, bpy.data.meshes):
        old = data.get(name)
        if old and old not in (ob, ob.data):
            old.name = name + "__scene"
    ob.name = name
    if ob.data:
        ob.data.name = name
    return ob


def tris(me):
    return sum(len(p.vertices) - 2 for p in me.polygons)


def baked(ob, name, world=True):
    """A plain mesh object holding ob's evaluated geometry (in world space if asked)."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    if world:
        me.transform(ob.matrix_world)
    nb = bpy.data.objects.new(name, me)
    col.objects.link(nb)
    return nb


def join(obs, name):
    with bpy.context.temp_override(active_object=obs[0], selected_editable_objects=obs, selected_objects=obs):
        bpy.ops.object.join()
    return named(obs[0], name)


# ------------------------------------------------------------------ building
# the stone weathering is a level-3 subdivision per block: one level is plenty in a browser
for ob in bpy.data.objects:
    for m in ob.modifiers:
        if m.type == "SUBSURF" and ob.users_collection and ob.users_collection[0].name != "_NatureSources":
            m.levels = m.render_levels = min(m.levels, 1)
        if m.type == "BEVEL":
            m.segments = 1
bpy.context.view_layer.update()

static, leaf = [], []
obs_cols = [bpy.data.collections["Observatory"]] + list(bpy.data.collections["Observatory"].children)
for c in obs_cols:
    for ob in c.objects:
        if ob.type not in ("MESH", "CURVE") or ob.hide_render:
            continue
        nb = baked(ob, "tmp_" + ob.name)
        if ob.name == "Drum_Wall":
            # the recess ends in a stone face right behind the door: remove it, the study is there
            bm = bmesh.new()
            bm.from_mesh(nb.data)
            dead = [f for f in bm.faces if f.normal.y < -0.9 and abs(f.calc_center_median().x) < 1.02
                    and all(abs(v.co.y - building.RECESS) < 0.02 for v in f.verts)]
            print("WEB removed recess back faces:", len(dead))
            bmesh.ops.delete(bm, geom=dead, context="FACES")
            bm.to_mesh(nb.data)
            bm.free()
        (leaf if ob.name.startswith(LEAF) else static).append(nb)
# architectural detail made for the web copy (web_geometry.details): pilasters, string courses
# and dentils on the drum, a hood mould at the door, cheeks beside the steps, buttresses and
# corbel courses on the wings
extra = web_geometry.details(col, bpy.data.objects["Observatory_Root"])
bpy.context.view_layer.update()
for ob in extra:
    static.append(baked(ob, "tmp_" + ob.name))
    bpy.data.objects.remove(ob)
print("WEB detail pieces:", len(extra))
building_ob = join(static, "Observatory")
leaf_ob = join(leaf, "Gate_Leaf")
leaf_ob.data.transform(Matrix.Translation(-HINGE))
leaf_ob.location = HINGE
print("WEB building tris", tris(building_ob.data), "leaf tris", tris(leaf_ob.data))

# ------------------------------------------------------------------ terrain
# Rocky ground is cut into ledges for the web copy: beds of stone with a flat top and a short
# cliff, where the scene's own ground is a smooth slope. Only where the terrain's mask says rock,
# never on the path or the building's pad; everything standing on it is moved by the same amount.
LEDGE = 0.85   # metres per bed


def ledge(x, y, h, rocky, path):
    w = max(0.0, min(1.0, (rocky - 0.12) / 0.4)) * (1.0 - min(1.0, path * 3.0)) * max(0.0, min(1.0, (math.hypot(x, y - 6.0) - 20.0) / 8.0))
    if w <= 0.0:
        return 0.0
    t = h / LEDGE + 0.9 * noise.noise(Vector((x / 11.0, y / 11.0, 0.0)))
    f = t - math.floor(t)
    rise = max(0.0, min(1.0, (f - 0.66) / 0.3))
    return (rise * rise * (3 - 2 * rise) - f) * LEDGE * w


def ridges(co):
    """Far ranges: sharper crests and spurs on top of the scene's rounded ones."""
    x, y, z = co
    if z < 25.0:
        return 0.0
    env = min(1.0, (z - 25.0) / 140.0)
    big = 1.0 - abs(noise.noise(Vector((x / 620.0, y / 620.0, 3.0))))
    small = 1.0 - abs(noise.noise(Vector((x / 190.0, y / 190.0, 9.0))))
    return env * ((big * big - 0.45) * 130.0 + (small * small - 0.45) * 42.0)


exports = [building_ob, leaf_ob]
for name, ratio in TERRAIN.items():
    if name == "Mountain_Ranges":
        # the far ranges are sculpted afresh for the web (web_geometry.mountains)
        nb = web_geometry.mountains(col, bpy.data.materials["M_Mountains"], LITE)
    else:
        nb = baked(bpy.data.objects[name], "tmp_" + name)
    me = nb.data
    if name == "Terrain_Near":
        mask = me.color_attributes["mask"].data
        # open sand is smoothed into long dunes (its small lumps repeat); rock keeps its shape
        vg = nb.vertex_groups.new(name="sand")
        for v in me.vertices:
            c = mask[v.index].color
            vg.add([v.index], max(0.0, 1.0 - c[2] * 2.5 - c[1] * 4.0), "REPLACE")
        sm = nb.modifiers.new("Dunes", "SMOOTH")
        sm.factor, sm.iterations, sm.vertex_group = 0.5, 10, "sand"
        sm.use_x = sm.use_y = False
        sm2 = baked(nb, "tmp_s_" + name, world=False)
        bpy.data.objects.remove(nb)
        nb, me = sm2, sm2.data
        mask = me.color_attributes["mask"].data
        for v in me.vertices:
            c = mask[v.index].color
            v.co.z += ledge(v.co.x, v.co.y, v.co.z, c[2], c[1])
    me.update()
    dm = nb.modifiers.new("WebDecimate", "DECIMATE")
    dm.ratio = ratio
    fin = baked(nb, "tmp2_" + name, world=False)
    bpy.data.objects.remove(nb)
    nb = named(fin, name)
    print("WEB", name, "tris", tris(nb.data), "colours", [a.name for a in nb.data.color_attributes])
    exports.append(nb)

# ------------------------------------------------------------------ scatter sources
src_root = bpy.data.objects.new("Sources", None)
col.objects.link(src_root)
exports.append(src_root)
want = {}
for cname in ("Rocks", "Vegetation"):
    for ob in bpy.data.collections[cname].objects:
        if ob.type != "MESH":
            continue
        base = lod.base_name(ob.data)
        w = ob.matrix_world.copy()
        h, _, path, rocky = terrain.sample(w.translation.x, w.translation.y)
        w.translation.z += ledge(w.translation.x, w.translation.y, h, rocky, path)   # stays on the ledged ground
        m = (C @ w @ CI)
        loc, quat, scale = m.decompose()
        want.setdefault(base, {"kind": cname.lower(), "at": []})["at"].append(
            r3(loc) + [round(q, 4) for q in (quat.x, quat.y, quat.z, quat.w)] + r3(scale))
names = []
for base in sorted(want):
    variants = ([base + "_far"] if LITE else [base + "_mid", base + "_far"]) if base + "_mid" in bpy.data.meshes else [base]
    for n in variants:
        ob = bpy.data.objects.new("SRC_tmp", bpy.data.meshes[n].copy())
        col.objects.link(ob)
        ratio = TWIG_RATIO if "Twig" in n or ("Olive" in n and "Leaves" not in n) else LEAF_RATIO if "Leaves" in n else 1.0
        if ratio < 1.0:
            dm = ob.modifiers.new("WebDecimate", "DECIMATE")
            dm.ratio = ratio
            nb = baked(ob, "x", world=False)
            bpy.data.objects.remove(ob)
            ob = nb
        named(ob, n)
        ob.parent = src_root
        exports.append(ob)
        names.append((n, tris(ob.data)))
# Poly Haven's boulder_01 (a 66k-triangle scan) as a second kind of boulder: brought to the size
# and seat of the scene's own (about a metre across, a quarter sunk), then decimated with its UVs
bpy.ops.import_scene.gltf(filepath=os.path.join(PH, "boulder_01", "boulder_01.gltf"))
scan = [o for o in bpy.context.selected_objects if o.type == "MESH"][0]
scan.data.transform(scan.matrix_world)
scan.matrix_world = Matrix.Identity(4)
lo = Vector((min(v.co[i] for v in scan.data.vertices) for i in range(3)))
hi = Vector((max(v.co[i] for v in scan.data.vertices) for i in range(3)))
k = 2.0 / max(hi.x - lo.x, hi.y - lo.y)
scan.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)))
scan.data.transform(Matrix.Translation((0, 0, -0.26)))
scan.data.materials.clear()
scan.data.materials.append(bpy.data.materials.get("M_BoulderScan") or bpy.data.materials.new("M_BoulderScan"))
# (the scan's vertices are split along its UV seams; welded, it can be collapsed freely)
bm = bmesh.new()
bm.from_mesh(scan.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bm.to_mesh(scan.data)
bm.free()
full = tris(scan.data)
# (a third, fuller copy for the few large rocks that stand in the opening shot's foreground)
for tag, target in (("far", 560), ("hero", 3200)) if LITE else (("mid", 2800), ("far", 560), ("hero", 9000)):
    dm = scan.modifiers.new("WebDecimate", "DECIMATE")
    dm.ratio = target / full
    nb = baked(scan, "x", world=False)
    scan.modifiers.remove(dm)
    named(nb, "SRC_HeroRock" if tag == "hero" else f"SRC_BoulderScan_{tag}")
    nb.parent = src_root
    exports.append(nb)
    names.append((nb.name, tris(nb.data)))
bpy.data.objects.remove(scan)
# layered sandstone outcrops (web_geometry.strata) and where they and the hero rocks stand
strata_mat = bpy.data.materials.get("M_Strata") or bpy.data.materials.new("M_Strata")
for i in range(4):
    raw = web_geometry.strata(f"tmp_strata_{i}", 40 + i, col, strata_mat, tall=i % 2 == 1)
    nb = baked(raw, "x", world=False)
    bpy.data.objects.remove(raw)
    named(nb, f"SRC_Strata_{i}")
    nb.parent = src_root
    exports.append(nb)
    names.append((nb.name, tris(nb.data)))
for kind, spots in web_geometry.place_rocks(ledge).items():
    at = []
    for x, y, z, rz, tilt, sc in spots:
        w = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(tilt[0], 4, "X") @ Matrix.Rotation(tilt[1], 4, "Y") @ Matrix.Scale(sc, 4)
        loc, quat, scale = (C @ w @ CI).decompose()
        at.append(r3(loc) + [round(q, 4) for q in (quat.x, quat.y, quat.z, quat.w)] + r3(scale))
    want[kind] = {"kind": "rocks", "at": at}
print("WEB sources", names[-8:])
print("WEB instances", {k: len(v["at"]) for k, v in want.items()})

# ------------------------------------------------------------------ glb
for o in bpy.context.selected_objects:
    o.select_set(False)
for o in exports:
    o.select_set(True)
glb = os.path.join(OUT, NAME + ".glb")
bpy.ops.export_scene.gltf(
    filepath=glb, export_format="GLB", use_selection=True, export_yup=True, export_apply=False,
    export_texcoords=True, export_normals=True, export_tangents=False, export_materials="EXPORT",
    export_vertex_color="ACTIVE", export_all_vertex_colors=True, export_active_vertex_color_when_no_material=True,
    export_cameras=False, export_lights=False, export_animations=False, export_skins=False, export_morph=False,
    export_extras=False)

# ------------------------------------------------------------------ meta
def cam(name):
    ob = bpy.data.objects[name]
    loc, quat, _ = (C @ ob.matrix_world @ CI).decompose()
    return {"pos": r3(loc), "quat": [round(q, 5) for q in (quat.x, quat.y, quat.z, quat.w)],
            "lens": ob.data.lens, "sensor": ob.data.sensor_width}


def g(v):
    v = C @ Vector(v)
    return r3(v)


x0, x1, y0, y1, _ = terrain.NEAR
STEP = 2.5
nx, ny = int((x1 - x0) / STEP) + 1, int((y1 - y0) / STEP) + 1
grid = [round(terrain.height(x0 + i * STEP, y0 + j * STEP) * 100) for j in range(ny) for i in range(nx)]
lantern = bpy.data.objects["Lantern_Light"].matrix_world.translation
meta = {
    "axes": "glTF: +Y up, the door faces +Z (Blender -Y). Metres.",
    "plateau": Z0,
    "sill": Z0 + building.SILL,
    "sun": g(SUN_DIR),
    "cameras": {n: cam(n) for n in ("CAM_01_Establishing", "CAM_02_Approach", "CAM_03_Gate")},
    "hinge": g(HINGE),
    "door": {"halfWidth": building.DOOR_HW, "spring": building.SPRING, "recessY": building.RECESS},
    "lantern": g(lantern),
    # ground height (cm) on a grid in BLENDER x, y (x east, y north): h[j * nx + i]
    "ground": {"x0": x0, "y0": y0, "step": STEP, "nx": nx, "ny": ny, "cm": grid},
    "scatter": want,
}
if not LITE:   # one scatter.json serves both copies
    with open(os.path.join(OUT, "scatter.json"), "w") as f:
        json.dump(meta, f, separators=(",", ":"))
for fn in (NAME + ".glb",) + (() if LITE else ("scatter.json",)):
    print("WEB wrote", os.path.join(OUT, fn), os.path.getsize(os.path.join(OUT, fn)), "bytes")
