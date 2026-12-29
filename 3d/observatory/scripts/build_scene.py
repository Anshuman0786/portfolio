"""THE UNFINISHED - Phase 1: the desert observatory as a real 3D scene.

Run headless:
  blender -b --factory-startup -P scripts/build_scene.py -- [--fast]

Writes observatory.blend next to the scripts folder. Re-running rebuilds the
scene from nothing, so the scripts are the source of truth and the .blend is
the editable result.
"""
import math
import os
import sys
import time

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import config  # noqa: E402
import geo  # noqa: E402
import lod  # noqa: E402
import mats  # noqa: E402
import style  # noqa: E402
import terrain  # noqa: E402
from building import Builder  # noqa: E402
from config import SUN_DIR, Z0  # noqa: E402
from nature import Nature  # noqa: E402

OUT = os.path.join(os.path.dirname(HERE), "observatory.blend")
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
FAST = "--fast" in ARGS


def log(msg, t0=[time.time()]):
    print(f"[{time.time() - t0[0]:7.1f}s] {msg}", flush=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)


def materials():
    m = {
        "plaster": mats.plaster_stone("M_Plaster_Sandstone", (0.50, 0.38, 0.25), (0.66, 0.53, 0.38),
                                      (0.30, 0.21, 0.13)),
        "dome": mats.plaster_stone("M_Dome_Weathered", (0.46, 0.37, 0.27), (0.62, 0.52, 0.40),
                                   (0.24, 0.18, 0.13), patch_scale=0.7),
        "stone": mats.block_stone("M_Stone_Rough", (0.36, 0.27, 0.18), (0.18, 0.13, 0.09)),
        "block": mats.block_stone("M_Stone_Dressed", (0.52, 0.40, 0.27), (0.28, 0.20, 0.13)),
        "wood": mats.wood(),
        "iron": mats.iron(),
        "brass": mats.brass(),
        "glow": mats.lantern_glass(),
        "window": mats.flat("M_Window_Dark", (0.012, 0.010, 0.010), 0.35),
        "interior": mats.flat("M_Dome_Interior", (0.02, 0.018, 0.016), 0.9),
        "rock": mats.rock(),
        "ground": mats.ground(),
        "mountain": mats.mountain(),
        "straw": mats.straw(),
        "twig": mats.twig(),
        "leaf": mats.shrub_leaf(),
    }
    return m


def lights_and_world():
    col = geo.collection("Lighting")
    mats.sky_world(SUN_DIR)
    sd = bpy.data.lights.new("Sun_GoldenHour", "SUN")
    sd.energy = 5.0
    sd.color = (1.0, 0.70, 0.45)
    sd.angle = math.radians(1.2)
    sun = bpy.data.objects.new("Sun_GoldenHour", sd)
    col.objects.link(sun)
    sun.location = SUN_DIR * 60 + Vector((0, 0, Z0))
    geo.look_at(sun, Vector((0, 0, Z0)))
    # ONE sun: the lamp above, the disc in the sky and the haze glow all read the
    # same config.SUN_DIR. This area light is not a second sun: it lies low over
    # the sunlit ground in front of the building and stands in for the warm light
    # the desert floor throws back up at the shaded facade.
    fd = bpy.data.lights.new("Fill_DesertBounce", "AREA")
    fd.shape = "DISK"
    fd.size = 46.0
    fd.energy = 15000.0
    fd.color = (1.0, 0.66, 0.40)
    fill = bpy.data.objects.new("Fill_DesertBounce", fd)
    col.objects.link(fill)
    fill.location = (10, -34, Z0 + 0.3)
    geo.look_at(fill, (0, 0, Z0 + 4))
    # light-link the bounce to the building only, so it cannot paint the hills
    fill.light_linking.receiver_collection = bpy.data.collections["Observatory"]
    fill.light_linking.blocker_collection = bpy.data.collections["Observatory"]


def cameras():
    col = geo.collection("Cameras")
    cams = {}

    def cam(name, loc, target, lens, shift_y=0.0):
        cd = bpy.data.cameras.new(name)
        cd.lens = lens
        cd.sensor_width = 36
        cd.clip_start = 0.1
        cd.clip_end = 20000
        cd.shift_y = shift_y
        ob = bpy.data.objects.new(name, cd)
        col.objects.link(ob)
        ob.location = loc
        geo.look_at(ob, target)
        cams[name] = ob
        return ob

    # 01 establishing - desert.webp: from a rocky outcrop, dome right of centre, sun upper right
    cx, cy = terrain.CAM1
    cz = terrain.height(cx, cy) + 1.7
    az, pitch = terrain.CAM1_VIEW_AZ, math.radians(1.5)
    tgt = Vector((cx, cy, cz)) + Vector((math.cos(az) * math.cos(pitch), math.sin(az) * math.cos(pitch),
                                         math.sin(pitch))) * 100
    cam("CAM_01_Establishing", (cx, cy, cz), tgt, 70.0)
    # 02 approach - approach.webp: whole building, steps and closed door, low and centred
    cam("CAM_02_Approach", (0.1, -15.6, Z0 + 1.4), (0.0, 0.0, Z0 + 4.3), 30.0)
    # 03 gate - gate.webp: frontal on the door, lantern left, corbels at the top
    cam("CAM_03_Gate", (0.0, -10.9, Z0 + 1.9), (0.0, -3.9, Z0 + 2.2), 38.0)
    bpy.context.scene.camera = cams["CAM_02_Approach"]
    return cams


def render_settings():
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == "OPTIX"
        sc.cycles.device = "GPU"
    except Exception as e:  # CPU fallback keeps the script portable
        print("GPU unavailable:", e)
    sc.cycles.samples = 96 if FAST else 256
    sc.cycles.adaptive_threshold = 0.02
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 3
    sc.cycles.glossy_bounces = 2
    sc.cycles.transmission_bounces = 2
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.render.resolution_x = 1280        # 720p preview; same 16:9 as the 1672x941 plates
    sc.render.resolution_y = 720
    sc.render.threads_mode = "FIXED"     # 16 GB laptop: 4 threads keeps CPU-side buffers small
    sc.render.threads = 4
    sc.render.use_persistent_data = False
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    sc.view_settings.view_transform = "AgX"
    try:
        sc.view_settings.look = "AgX - Medium High Contrast"
    except TypeError:
        pass
    sc.view_settings.exposure = 0.0


def main():
    reset()
    log("materials")
    m = materials()
    log("terrain near")
    tc = geo.collection("Terrain")
    terrain.build_near(tc, m["ground"])
    log("terrain far")
    terrain.build_far(tc, m["ground"])
    terrain.build_ranges(tc, m["mountain"])
    log("observatory")
    Builder(m).build()
    log("nature")
    Nature(m).build()
    log("lights, cameras")
    lights_and_world()
    cams = cameras()
    render_settings()
    lod.apply(cams["CAM_02_Approach"])   # the saved scene suits its active camera
    log("ink, brush, paper")
    style.apply(os.path.dirname(HERE))
    bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)
    log(f"saved {OUT}")


if __name__ == "__main__":
    main()
