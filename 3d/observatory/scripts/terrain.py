"""Terrain: one analytic height function, sampled at two resolutions.

height(x, y) =   desert plain (low fBm swells)
               + the observatory hill (plateau, eroded slopes, gullies)
               + the rocky outcrop the establishing camera stands on
               - a dry, winding riverbed in the plain
The plateau is flattened under the building and its approach path.
A third mesh, a polar ring, carries the far mountain ranges.
"""
import math
from mathutils import Vector, noise

from config import Z0
from geo import obj_from_data, smoothstep

HILL_C = (0.0, 6.0)
CAM1_DIST = 260.0
CAM1_VIEW_AZ = math.radians(79.0)   # establishing camera looks NNE
CAM1_BLD_AZ = math.radians(71.0)    # bearing to the observatory: 8 deg right of centre
CAM1 = (-CAM1_DIST * math.cos(CAM1_BLD_AZ), -CAM1_DIST * math.sin(CAM1_BLD_AZ))
NEAR = (-175.0, 150.0, -290.0, 110.0, 0.8)   # xmin, xmax, ymin, ymax, step
FAR = 2600.0
FAR_STEP = 16.0


def fbm(x, y, s, octaves=5, seed=0.0, h=1.0):
    return noise.fractal(Vector((x * s + seed * 17.3, y * s - seed * 9.1, seed * 3.7)),
                         h, 2.0, octaves, noise_basis="PERLIN_NEW")


def ridged(x, y, s, octaves=6, seed=0.0):
    return noise.ridged_multi_fractal(Vector((x * s + seed * 5.3, y * s + seed * 2.9, seed)),
                                      0.9, 2.1, octaves, 1.0, 2.0, noise_basis="PERLIN_NEW")


def cam_uv(x, y):
    """World point -> (forward, left) distances in the establishing camera's frame."""
    fx, fy = math.cos(CAM1_VIEW_AZ), math.sin(CAM1_VIEW_AZ)
    dx, dy = x - CAM1[0], y - CAM1[1]
    return dx * fx + dy * fy, -dx * fy + dy * fx


# Low rock ridges that step back across the plain: (forward, left, half-length,
# half-width, height, skew). They are what layers the middle distance.
RIDGES = ((470.0, 150.0, 150.0, 26.0, 9.0, 0.10), (560.0, 330.0, 190.0, 30.0, 12.0, -0.12),
          (980.0, 180.0, 300.0, 45.0, 24.0, 0.06), (1050.0, -260.0, 320.0, 50.0, 26.0, -0.05),
          (1500.0, 420.0, 420.0, 70.0, 42.0, 0.08), (1650.0, -80.0, 480.0, 80.0, 48.0, -0.04))


def wash(x, y):
    """The dry riverbed: a broad braided wash lying across the camera's view
    beyond the hill's left shoulder (wide, because it is seen at a grazing angle)."""
    u, v = cam_uv(x, y)
    centre = 700.0 + 0.22 * v + 70.0 * math.sin(v / 140.0 + 0.4) + 25.0 * math.sin(v / 47.0 + 2.0)
    half = 55.0 + 30.0 * fbm(x, y, 1 / 160, 3, 11)
    d = abs(u - centre)
    core = 1 - smoothstep(half * 0.55, half, d)
    braid = smoothstep(-0.25, 0.1, fbm(x, y, 1 / 55, 4, 15) + 0.35 * (1 - d / max(half, 1.0)))
    ends = smoothstep(-420.0, -120.0, v) * (1 - smoothstep(900.0, 1500.0, v))
    return core * braid * ends


def sample(x, y):
    """Return (height, riverbed, path, rocky) for a world point."""
    # plain
    h = 1.6 * fbm(x, y, 1 / 160, 4, 1) + 0.45 * fbm(x, y, 1 / 28, 4, 2) + 0.08 * fbm(x, y, 1 / 4, 3, 3)
    # distant low hills inside the far plain, rising with distance
    r0 = math.hypot(x, y)
    h += smoothstep(450, 1400, r0) * (12 + 70 * max(0.0, ridged(x, y, 1 / 600, 5, 4) - 1.1))

    # observatory hill: anisotropic, eroded rim
    dx, dy = (x - HILL_C[0]) / 1.35, (y - HILL_C[1])
    r = math.hypot(dx, dy)
    a = math.atan2(dy, dx)
    rn = r * (1 + 0.2 * fbm(math.cos(a) * 1.6, math.sin(a) * 1.6, 1.0, 3, 5)) + 5.0 * fbm(x, y, 1 / 30, 4, 6)
    prof = 1 - smoothstep(20, 100, rn)
    hill = Z0 * prof ** 1.15
    gully = smoothstep(18, 40, rn) * (1 - smoothstep(70, 105, rn))
    rg = ridged(x, y, 1 / 16, 5, 7)
    hill += gully * 2.2 * (rg - 1.2)
    hill += prof * 0.6 * fbm(x, y, 1 / 6, 4, 8)
    rocky = gully * smoothstep(1.3, 1.6, rg)
    h += hill

    # establishing-camera outcrop: a ledge that runs back behind the camera and
    # breaks away steeply in front of it, so the plain opens up below the lens
    fx, fy = math.cos(CAM1_VIEW_AZ), math.sin(CAM1_VIEW_AZ)
    u = (x - CAM1[0]) * fx + (y - CAM1[1]) * fy
    v = -(x - CAM1[0]) * fy + (y - CAM1[1]) * fx
    edge = 14.0 + 6.0 * fbm(v, 0, 1 / 25, 3, 9) - 0.12 * max(v, 0.0)
    front = 1 - smoothstep(edge - 4.0, edge + 22.0, u)
    back = smoothstep(-160.0, -60.0, u)
    side = math.exp(-((v + 10.0) / 75.0) ** 2)
    shape = front * back * side
    out = 21.0 * shape ** 0.8 + shape * (1.0 * fbm(x, y, 1 / 9, 4, 10) + 0.25 * fbm(x, y, 1 / 2.5, 3, 14))
    h = h * (1 - smoothstep(0.0, 0.6, shape)) + out + h * 0.3 * smoothstep(0.0, 0.6, shape)
    rocky = max(rocky, smoothstep(0.25, 0.7, shape) * (1 - front) + smoothstep(0.3, 0.9, shape) * 0.5)

    # layered ridges across the plain
    u_, v_ = cam_uv(x, y)
    for ru, rv, rl, rw, rh, skew in RIDGES:
        a = (v_ - rv)
        b = (u_ - ru) - skew * a
        if abs(a) > rl * 2.2 or abs(b) > rw * 3.0:
            continue
        g = math.exp(-(a / rl) ** 2 - (b / rw) ** 2)
        crest = 0.65 + 0.5 * fbm(x, y, 1 / (rw * 1.5), 4, 30 + rl)
        h += rh * g * crest
        rocky = max(rocky, smoothstep(0.12, 0.5, g))

    # dry riverbed, only in the flat plain
    bed = wash(x, y) * (1 - smoothstep(1.0, 4.0, hill + out)) * (1 - rocky)
    h -= 1.4 * bed

    # plateau pad under the building and its approach
    pd = math.hypot((x - 0.0) / 1.25, y + 2.0)
    pad = 1 - smoothstep(14.0, 22.0, pd)
    h = h * (1 - pad) + (Z0 - 0.05 + 0.12 * fbm(x, y, 1 / 7, 3, 12)) * pad
    # a trodden path from the steps southward over the rim
    path = (1 - smoothstep(0.9, 2.2 + 0.6 * fbm(x, y, 1 / 9, 3, 13), abs(x + 0.15 * math.sin(y / 5)))) \
        * smoothstep(-5.0, -7.0, y) * (1 - smoothstep(-26.0, -32.0, y))
    rocky *= (1 - pad)
    return h, bed, path, rocky


def build_near(col, mat):
    x0, x1, y0, y1, st = NEAR
    nx = int((x1 - x0) / st) + 1
    ny = int((y1 - y0) / st) + 1
    verts, cols = [], []
    for j in range(ny):
        y = y0 + j * st
        for i in range(nx):
            x = x0 + i * st
            h, bed, path, rocky = sample(x, y)
            verts.append((x, y, h))
            cols.extend((bed, path, rocky, 1.0))
    faces = []
    for j in range(ny - 1):
        for i in range(nx - 1):
            a = j * nx + i
            faces.append((a, a + 1, a + nx + 1, a + nx))
    ob = obj_from_data("Terrain_Near", verts, faces, col, mat, smooth=True)
    attr = ob.data.color_attributes.new(name="mask", type="FLOAT_COLOR", domain="POINT")
    attr.data.foreach_set("color", cols)
    return ob


def inside_near(x, y):
    x0, x1, y0, y1, _ = NEAR
    d = min(x - x0, x1 - x, y - y0, y1 - y)
    return smoothstep(0.0, 25.0, d)


def build_far(col, mat):
    n = int(2 * FAR / FAR_STEP) + 1
    verts, cols = [], []
    for j in range(n):
        y = -FAR + j * FAR_STEP
        for i in range(n):
            x = -FAR + i * FAR_STEP
            h, bed, path, rocky = sample(x, y)
            h -= 1.2 * inside_near(x, y)   # tuck under the detailed mesh
            verts.append((x, y, h))
            cols.extend((bed, 0.0, rocky, 1.0))
    faces = []
    for j in range(n - 1):
        for i in range(n - 1):
            a = j * n + i
            faces.append((a, a + 1, a + n + 1, a + n))
    ob = obj_from_data("Terrain_Far", verts, faces, col, mat, smooth=True)
    attr = ob.data.color_attributes.new(name="mask", type="FLOAT_COLOR", domain="POINT")
    attr.data.foreach_set("color", cols)
    return ob


def build_ranges(col, mat):
    """Layered mountain ranges as a polar ring beyond the plain."""
    seg, rings = 900, 70
    r_in, r_out = 2300.0, 9000.0
    verts = []
    for k in range(rings):
        t = k / (rings - 1)
        r = r_in + (r_out - r_in) * t ** 1.3
        env = smoothstep(0.0, 0.18, t) * (0.6 + 0.4 * smoothstep(0.2, 0.7, t))
        for s in range(seg):
            a = 2 * math.pi * s / seg
            x, y = r * math.cos(a), r * math.sin(a)
            ridge = ridged(x, y, 1 / 1500, 7, 20)
            band = 0.55 + 0.45 * fbm(math.cos(a) * 3, math.sin(a) * 3, 1.0, 3, 21)
            h = env * band * (70 + 480 * max(0.0, ridge - 0.9))
            verts.append((x, y, h - 20))
    faces = []
    for k in range(rings - 1):
        for s in range(seg):
            s2 = (s + 1) % seg
            faces.append((k * seg + s, (k + 1) * seg + s, (k + 1) * seg + s2, k * seg + s2))
    return obj_from_data("Mountain_Ranges", verts, faces, col, mat, smooth=True)


def height(x, y):
    return sample(x, y)[0]
