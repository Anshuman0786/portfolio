"""Render ONE preview angle from observatory.blend, memory-safe.

  blender -b observatory.blend -P scripts/render_previews.py -- --cam 02 [--height 720] [--samples 96]
                                                                [--threads 4] [--suffix _test] [--cpu]

One camera per Blender process, so everything a render allocated is returned to
the system before the next angle starts. Use scripts/render_all.sh to run the
three angles in turn under a hard memory cap. The .blend is saved before the
render starts, so a killed render never costs scene work.
"""
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lod  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(name, default):
    return type(default)(ARGS[ARGS.index(name) + 1]) if name in ARGS else default


want = arg("--cam", "")
height = arg("--height", 720)
samples = arg("--samples", 0)
threads = arg("--threads", 4)
suffix = arg("--suffix", "")
cams = sorted((o for o in bpy.data.objects if o.type == "CAMERA" and o.name.startswith("CAM_")), key=lambda o: o.name)
match = [c for c in cams if want and want in c.name]
if len(match) != 1:
    sys.exit(f"--cam must pick exactly one of {[c.name for c in cams]} (got {want!r}); one angle per process")
cam = match[0]

root = os.path.dirname(bpy.data.filepath)
outdir = os.path.join(root, "renders", f"preview_{height}p")
os.makedirs(outdir, exist_ok=True)

sc = bpy.context.scene
sc.camera = cam
sc.render.resolution_x = round(height * 16 / 9)
sc.render.resolution_y = height
sc.render.resolution_percentage = 100
sc.render.threads_mode = "FIXED"
sc.render.threads = threads
sc.render.use_persistent_data = False
if samples:
    sc.cycles.samples = samples
sc.render.image_settings.file_format = "PNG"

lod.apply(cam, sc)   # detail of every scattered rock and bush, chosen for this camera

# save first: the settings above and any scene edits are on disk before a single sample is traced
bpy.ops.wm.save_mainfile(compress=True)
print("saved", bpy.data.filepath, flush=True)

if "--cpu" in ARGS:
    sc.cycles.device = "CPU"
else:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    sc.cycles.device = "GPU"

path = os.path.join(outdir, cam.name.replace("CAM_", "").lower() + suffix + ".png")
sc.render.filepath = path
bpy.ops.render.render(write_still=True)
print("wrote", path, flush=True)
