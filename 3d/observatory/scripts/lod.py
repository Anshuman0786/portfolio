"""Camera-relative level of detail for the scattered boulders.

Every boulder source has three meshes: full, `_mid` and `_far`. Each
copy in the scene is an instance of one of them. apply() picks, per copy, the
lightest mesh that still holds up at the size it has on screen for ONE camera;
copies outside the frame drop to `_far` (they still cast their shadow).

Why it matters: Cycles instances these copies, but the Freestyle ink pass
expands every copy into real triangles in RAM (about 1.25 kB each), in or out
of frame. Picking detail per camera is what keeps a render under the 6 GB cap.
(Vegetation is left out of the ink layer altogether; see style.ink_lines.)
"""
import math

import bpy

FULL_PX = 220.0   # on-screen size (at the render width) above which a copy gets the full mesh
MID_PX = 60.0
TAGS = ("_mid", "_far")


def base_name(me):
    n = me.name
    return n[:-4] if n.endswith(TAGS) else n


def apply(cam, scene=None):
    scene = scene or bpy.context.scene
    bpy.context.view_layer.update()
    rx, ry = scene.render.resolution_x, scene.render.resolution_y
    f_px = cam.data.lens / cam.data.sensor_width * rx
    half_h = math.atan(cam.data.sensor_width / 2 / cam.data.lens)
    half_v = math.atan(cam.data.sensor_width * ry / rx / 2 / cam.data.lens)
    inv = cam.matrix_world.inverted()
    M = bpy.data.meshes
    count = {"full": 0, "mid": 0, "far": 0}
    tris = 0
    for col in ("Rocks",):
        for ob in bpy.data.collections[col].objects:
            if ob.type != "MESH":
                continue
            base = base_name(ob.data)
            if base + "_mid" not in M:      # pebbles, grass, leaves: already light
                continue
            size = max(ob.dimensions)
            q = inv @ ob.matrix_world.translation
            d = max(q.length, 0.1)
            slack = math.atan(size / d) + math.radians(3)
            seen = q.z < size and abs(math.atan2(q.x, -q.z)) < half_h + slack \
                and abs(math.atan2(q.y, -q.z)) < half_v + slack
            px = size * f_px / d
            pick = "far" if not seen or px < MID_PX else ("mid" if px < FULL_PX else "full")
            me = M[base if pick == "full" else f"{base}_{pick}"]
            if ob.data != me:
                ob.data = me
            count[pick] += 1
            tris += len(me.polygons)
    print(f"LOD for {cam.name}: {count}, about {tris:,} faces in scattered boulders", flush=True)
    return count
