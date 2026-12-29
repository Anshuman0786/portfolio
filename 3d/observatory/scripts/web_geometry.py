"""Geometry made for the website's copy of the scene (called by export_web.py).

The .blend is not changed: these are built at export time and go straight into the GLB.

  mountains()    the far ranges, sculpted: ridged crests, spurs, valleys between ranges, passes,
                 cliff bands; with a per-vertex "cavity" (ridge 1 … valley 0) the site shades by
  strata()       layered sandstone outcrops: tilted beds of angular slabs, the foreground's rock
  details()      architectural detail for the observatory: pilasters round the drum, string
                 courses with a dentil band, a hood mould and imposts at the door, stone cheeks
                 with ball finials beside the steps, buttresses and corbel courses on the wings
  place_rocks()  where the outcrops and the large foreground rocks stand

Blender axes (Z up, the door faces -Y). Metres.
"""
import math
import random

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector, noise

import building as B
import geo
import terrain
from config import Z0


def _ss(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


# ────────────────────────────────────────────────────────────────── mountains
def mountains(col, mat, lite=False):
    seg, rings = (640, 72) if lite else (1000, 112)
    r_in, r_out = 2100.0, 11500.0
    H = [[0.0] * seg for _ in range(rings)]
    P = [[None] * seg for _ in range(rings)]
    g = lambda t, c, w: math.exp(-((t - c) / w) ** 2)  # noqa: E731
    for k in range(rings):
        t = k / (rings - 1)
        r = r_in + (r_out - r_in) * t ** 1.25
        # three ranges, each higher and further: foothills, the middle range, the far wall
        band = 0.5 * g(t, 0.1, 0.07) + 0.8 * g(t, 0.32, 0.1) + 1.0 * g(t, 0.66, 0.2)
        for s in range(seg):
            a = 2 * math.pi * s / seg
            x, y = r * math.cos(a), r * math.sin(a)
            p = Vector((x, y, 0.0))
            w = noise.noise_vector(p / 2600.0) * 650.0           # bend the ridgelines
            q = Vector((p.x + w.x, p.y + w.y, 0.0))
            rm = noise.ridged_multi_fractal(q / 2300.0, 1.0, 2.08, 6, 1.0, 2.0)
            spur = noise.ridged_multi_fractal(q / 620.0, 0.9, 2.2, 4, 1.0, 2.0)
            # passes and gaps: a range is not a wall
            gap = 0.3 + 0.7 * _ss(-0.3, 0.3, noise.noise(Vector((math.cos(a) * 2.4, math.sin(a) * 2.4, t * 1.7))))
            h = band * gap * (60.0 + (240.0 + 820.0 * t) * max(0.0, rm - 0.35) / 1.5 + (40.0 + 90.0 * t) * (spur - 0.8))
            # cliff bands: part of each rise is taken in one step
            step = 150.0 + 60.0 * t
            u = h / step + 0.35 * noise.noise(q / 900.0)
            f = u - math.floor(u)
            h += (_ss(0.55, 0.8, f) - f) * step * 0.3 * _ss(60.0, 260.0, h)
            h = max(h, 0.0) * _ss(0.0, 0.05, t) * (1 - _ss(0.93, 1.0, t))
            H[k][s] = h
            P[k][s] = (x, y)
    # cavity: how far a point stands above (ridge) or below (valley) the ground around it
    verts, cols = [], []
    R_ = 3
    for k in range(rings):
        for s in range(seg):
            acc, n = 0.0, 0
            for dk in range(-R_, R_ + 1):
                kk = k + dk
                if kk < 0 or kk >= rings:
                    continue
                row = H[kk]
                for ds in (-6, -3, 0, 3, 6):
                    acc += row[(s + ds) % seg]
                    n += 1
            cav = max(0.0, min(1.0, 0.5 + (H[k][s] - acc / n) / 110.0))
            verts.append((P[k][s][0], P[k][s][1], H[k][s] - 22.0))
            cols.extend((cav, 0.0, 0.0, 1.0))
    faces = []
    for k in range(rings - 1):
        for s in range(seg):
            s2 = (s + 1) % seg
            faces.append((k * seg + s, (k + 1) * seg + s, (k + 1) * seg + s2, k * seg + s2))
    ob = geo.obj_from_data("WebMountains", verts, faces, col, mat, smooth=True)
    attr = ob.data.color_attributes.new(name="mask", type="FLOAT_COLOR", domain="POINT")
    attr.data.foreach_set("color", cols)
    return ob


# ────────────────────────────────────────────────────────────────── outcrops
def strata(name, seed, col, mat, tall=False):
    """Beds of sandstone lying on one another, each an angular slab a little smaller and a little
    aside of the one below, the whole stack tipped the way old strata are. About 1.6 m across."""
    r = random.Random(seed)
    bm = bmesh.new()
    z, rad, cx, cy = -0.4, 1.0, 0.0, 0.0
    # `tall`: a broad shelf of a few thick beds; otherwise a lower, wider pile of thinner ones
    rad = 1.25 if tall else 1.0
    for _ in range(r.randint(3, 4) if tall else r.randint(4, 6)):
        th = r.uniform(0.3, 0.5) if tall else r.uniform(0.16, 0.3)
        n = r.randint(6, 9)
        a0 = r.uniform(0, 6.28)
        pts = []
        for i in range(n):
            a = a0 + 2 * math.pi * i / n + r.uniform(-0.28, 0.28)
            rr = rad * r.uniform(0.7, 1.1)
            pts.append((cx + rr * math.cos(a) * 1.5, cy + rr * math.sin(a) * 1.0))
        lean = r.uniform(-0.05, 0.05)
        bot = [bm.verts.new((x, y, z)) for x, y in pts]
        top = [bm.verts.new((x * 0.96 + cx * 0.04 + lean, y * 0.96 + cy * 0.04, z + th)) for x, y in pts]
        bm.faces.new(bot[::-1])
        bm.faces.new(top)
        for i in range(n):
            bm.faces.new((bot[i], bot[(i + 1) % n], top[(i + 1) % n], top[i]))
        z += th * r.uniform(0.9, 1.0)
        rad *= r.uniform(0.86, 0.97)
        cx += r.uniform(-0.22, 0.22)
        cy += r.uniform(-0.16, 0.16)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Euler((r.uniform(-0.2, 0.2), r.uniform(0.06, 0.24), 0)).to_matrix())
    ob = geo.obj_from_bm(name, bm, col, mat)
    bv = ob.modifiers.new("Arris", "BEVEL")
    bv.width = 0.035
    bv.segments = 1
    bv.limit_method = "ANGLE"
    return ob


# ────────────────────────────────────────────────────────────────── observatory details
def _arc(name, r0, r1, z0, z1, a0, a1, col, mat, seg=24):
    """A band following the drum: radii r0..r1, heights z0..z1, azimuths a0..a1 (radians)."""
    bm = bmesh.new()
    rows = []
    for i in range(seg + 1):
        a = a0 + (a1 - a0) * i / seg
        c, s = math.cos(a), math.sin(a)
        rows.append([bm.verts.new((r * c, r * s, z)) for r, z in ((r0, z0), (r1, z0), (r1, z1), (r0, z1))])
    for i in range(seg):
        a, b = rows[i], rows[i + 1]
        for j in range(4):
            bm.faces.new((a[j], b[j], b[(j + 1) % 4], a[(j + 1) % 4]))
    bm.faces.new(rows[0])
    bm.faces.new(rows[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return geo.obj_from_bm(name, bm, col, mat)


def details(col, root):
    """Returns the new objects, parented to the building's root."""
    M = bpy.data.materials
    block, plaster, rough = M["M_Stone_Dressed"], M["M_Plaster_Sandstone"], M["M_Stone_Rough"]
    R, SILL, CZ = B.R, B.SILL, B.CORBEL_Z
    out = []
    rng = random.Random(21)

    def add(ob, bev=None):
        ob.parent = root
        if bev:
            geo.bevel(ob, *bev)
        out.append(ob)
        return ob

    deg = math.radians
    front = deg(-90)
    # the wall is left clear round the door (and its lantern) and where the wings meet the drum
    spans = [(deg(-90 + 30), deg(-90 + 78)), (deg(-90 - 78), deg(-90 - 30)), (deg(20), deg(160))]
    for i, (a0, a1) in enumerate(spans):
        # a dado course low on the wall and a frieze under the corbels, each a moulded band
        add(_arc(f"Detail_Dado_{i}", R - 0.03, R + 0.075, SILL + 1.1, SILL + 1.22, a0, a1, col, block), (0.02, 1))
        add(_arc(f"Detail_Frieze_{i}", R - 0.03, R + 0.06, CZ - 0.5, CZ - 0.4, a0, a1, col, block), (0.015, 1))
        # dentils: small blocks in a row under the frieze
        n = max(2, int((a1 - a0) / deg(3.2)))
        for k in range(n):
            a = a0 + (a1 - a0) * (k + 0.5) / n
            d = geo.box(f"Detail_Dentil_{i}_{k}", (0.11, 0.09, 0.1), (0, 0, 0), col, block)
            geo.place_on_wall(d, a, R + 0.03, CZ - 0.56)
            add(d)
    # pilasters: shallow piers with a base and a cap, dividing the drum's wall into bays
    for a in (deg(-90 + 30), deg(-90 + 78), deg(-90 - 30), deg(-90 - 78), deg(20), deg(55), deg(125), deg(160)):
        for nm, size, z in (("Shaft", (0.46, 0.13, CZ - 0.55 - SILL - 0.3), (SILL + 0.3 + CZ - 0.55) / 2),
                            ("Base", (0.6, 0.2, 0.3), SILL + 0.15), ("Cap", (0.58, 0.19, 0.16), CZ - 0.62)):
            ob = geo.box(f"Detail_Pilaster{nm}", size, (0, 0, 0), col, block)
            geo.place_on_wall(ob, a, R + size[1] / 2 - 0.02, z)
            add(ob, (0.018, 1))
    # the door: a hood mould outside the voussoirs (stones following the wall's curve), and an
    # impost block at each springing
    sz = SILL + B.SPRING
    n = 13
    for i in range(n):
        a0, a1 = math.pi * i / n + 0.006, math.pi * (i + 1) / n - 0.006
        xc = 1.68 * math.cos((a0 + a1) / 2)
        ob = geo.prism(f"Detail_Hood_{i:02d}", geo.annular_sector(1.6, 1.76, a0, a1, 3, sz), B.surf_y(xc, 0.16), B.surf_y(xc, -0.05), col, block)
        add(ob, (0.02, 1))
    for side in (-1, 1):
        x0, x1 = side * 1.0, side * 1.8
        xc = (x0 + x1) / 2
        add(geo.box_minmax(f"Detail_Impost_{side}", (min(x0, x1), B.surf_y(xc, 0.14), sz - 0.09), (max(x0, x1), B.surf_y(xc, -0.05), sz + 0.07), col, block), (0.02, 1))
    # the steps: a stone cheek each side, stepping down with them, with a ball on its end
    for side in (-1, 1):
        x0, x1 = side * 2.2, side * 2.62
        lo, hi = min(x0, x1), max(x0, x1)
        add(geo.box_minmax(f"Detail_Cheek_{side}_a", (lo, -R - 0.75, -0.6), (hi, -R + 0.25, SILL + 0.22), col, rough), (0.03, 1))
        add(geo.box_minmax(f"Detail_Cheek_{side}_b", (lo, -R - 1.75, -0.6), (hi, -R - 0.75, SILL - 0.2), col, rough), (0.03, 1))
        add(geo.box_minmax(f"Detail_CheekCap_{side}_a", (lo - 0.05, -R - 0.8, SILL + 0.22), (hi + 0.05, -R + 0.25, SILL + 0.31), col, block), (0.02, 1))
        add(geo.box_minmax(f"Detail_CheekCap_{side}_b", (lo - 0.05, -R - 1.8, SILL - 0.2), (hi + 0.05, -R - 0.72, SILL - 0.11), col, block), (0.02, 1))
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=9, radius=0.2)
        ball = geo.obj_from_bm(f"Detail_Ball_{side}", bm, col, block, smooth=True)
        ball.location = ((lo + hi) / 2, -R - 1.5, SILL + 0.07)
        add(ball)
    # the wings: a buttress on each arcade pier and at the blocks' corners, and a corbel course
    # under every coping
    for side, x0, x1 in ((-1, -15.6, -8.8), (1, 10.0, 15.6)):
        span = (x1 - x0) / 4
        for i in range(5):
            x = x0 + span * i
            add(geo.box_minmax(f"Detail_Pier_{side}_{i}", (x - 0.2, 0.52, -1.5), (x + 0.2, 0.72, 2.2), col, block), (0.02, 1))
            add(geo.box_minmax(f"Detail_PierFoot_{side}_{i}", (x - 0.28, 0.46, -1.5), (x + 0.28, 0.72, 0.28), col, rough), (0.02, 1))
        k = int((x1 - x0) / 0.42)
        for j in range(k):
            x = x0 + (x1 - x0) * (j + 0.5) / k
            add(geo.box_minmax(f"Detail_ArcadeCorbel_{side}_{j}", (x - 0.07, 0.56, 2.3), (x + 0.07, 0.72, 2.45), col, block))
    for name, xa, xb, y, top in (("L", -8.8, -3.2, 0.4, 2.7), ("R", 3.2, 8.8, 0.4, 2.6)):
        k = int((xb - xa) / 0.4)
        for j in range(k):
            x = xa + (xb - xa) * (j + 0.5) / k
            add(geo.box_minmax(f"Detail_WingCorbel_{name}_{j}", (x - 0.07, y - 0.13, top - 0.24), (x + 0.07, y + 0.02, top - 0.07), col, block))
        for x in (xa + 0.25, xb - 0.25):
            add(geo.box_minmax(f"Detail_WingButtress_{name}", (x - 0.3, y - 0.2, -1.5), (x + 0.3, y + 0.02, top - 0.5), col, block), (0.03, 1))
    # a sill and a small hood for each of the wings' arched windows
    for xs, y, z in (((-7.6, -6.4, -4.6), 0.4, 1.1), ((4.7, 6.2, 7.6), 0.4, 1.05)):
        for x in xs:
            add(geo.box_minmax("Detail_WinSill", (x - 0.27, y - 0.1, z - 0.09), (x + 0.27, y + 0.02, z - 0.01), col, block))
            hood = [(px + x, pz) for px, pz in geo.annular_sector(0.2, 0.29, 0, math.pi, 8, z + 0.42)]   # over ITS window
            add(geo.prism("Detail_WinHood", hood, y - 0.07, y + 0.02, col, block))
    del rng
    return out


# ────────────────────────────────────────────────────────────────── where rocks stand
def place_rocks(ledge):
    """→ { source name: [(x, y, z, rot_z, tilt, scale)] } in Blender axes. `ledge(x, y, h, rocky,
    path)` is the web terrain's own adjustment of the ground height."""
    r = random.Random(77)
    out = {f"SRC_Strata_{i}": [] for i in range(4)}
    out["SRC_HeroRock"] = []

    def ground(x, y):
        h, _, path, rocky = terrain.sample(x, y)
        return h + ledge(x, y, h, rocky, path), rocky, path

    def put(kind, x, y, s, sink=0.25):
        z, _, _ = ground(x, y)
        out[kind].append((x, y, z - sink * s * 0.3, r.uniform(0, 6.28), (r.uniform(-0.1, 0.1), r.uniform(-0.1, 0.1)), s))

    # the foreground of the opening shot: big angular rock low in the frame on both sides, the
    # way the painting's outcrop holds its corner. Forward d, right s of the camera, scale.
    cx, cy = terrain.CAM1
    az = terrain.CAM1_VIEW_AZ
    f = Vector((math.cos(az), math.sin(az)))
    rt = Vector((f.y, -f.x))
    # (kept low and to the sides: the middle of the frame, and the figure's place at its right,
    # stay open to the observatory and the sky)
    for d, s_, sc, kind in ((11.0, -7.5, 2.4, "SRC_Strata_0"), (14.5, -11.0, 3.0, "SRC_Strata_2"), (9.0, -4.6, 1.3, "SRC_HeroRock"),
                            (5.6, -3.3, 1.5, "SRC_HeroRock"), (7.4, -5.6, 1.9, "SRC_Strata_1"), (6.4, 4.7, 1.2, "SRC_HeroRock"),
                            (17.0, -6.0, 1.5, "SRC_HeroRock"), (21.0, -15.0, 2.8, "SRC_Strata_0"), (13.5, 9.5, 1.5, "SRC_Strata_2"),
                            (19.0, 14.0, 2.4, "SRC_Strata_0"), (16.0, 6.8, 1.2, "SRC_HeroRock"), (25.0, 10.5, 1.9, "SRC_HeroRock"),
                            (28.0, -9.0, 2.2, "SRC_HeroRock"), (34.0, 19.0, 3.4, "SRC_Strata_1"), (38.0, -21.0, 3.8, "SRC_Strata_3"),
                            (46.0, 6.0, 2.4, "SRC_Strata_2"), (52.0, -12.0, 3.0, "SRC_Strata_1")):
        p = Vector((cx, cy)) + f * d + rt * s_
        put(kind, p.x, p.y, sc)
    # outcrops on the hill's slopes and rim, where the terrain says rock (never on the path)
    tries = 0
    while sum(len(v) for v in out.values()) < 14 + 95 and tries < 6000:
        tries += 1
        a = r.uniform(0, 2 * math.pi)
        rr = math.sqrt(r.uniform(19.0 ** 2, 115.0 ** 2))
        x, y = rr * math.cos(a), 6.0 + rr * math.sin(a)
        _, rocky, path = ground(x, y)
        if path > 0.05 or (abs(x) < 4.0 and y < 0) or rocky < r.uniform(0.15, 0.6):
            continue
        put(f"SRC_Strata_{r.randint(0, 3)}", x, y, r.uniform(1.3, 3.8) * (0.7 if rr < 30 else 1.0), sink=0.6)
    # and standing out of the basin between the outcrop and the hill
    n0 = sum(len(v) for v in out.values())
    tries = 0
    while sum(len(v) for v in out.values()) < n0 + 60 and tries < 6000:
        tries += 1
        t = r.uniform(0.08, 0.9)
        x = cx * (1 - t) + r.gauss(0, 55)
        y = cy * (1 - t) + r.gauss(0, 40)
        # not on the hill (it has its own), and not round the opening shot's camera or in its view
        if math.hypot(x, y - 6.0) < 100 or math.hypot(x - cx, y - cy) < 60:
            continue
        _, rocky, path = ground(x, y)
        if rocky < r.uniform(0.05, 0.5):
            continue
        put(f"SRC_Strata_{r.randint(0, 3)}", x, y, r.uniform(1.5, 4.5), sink=0.6)
    return out
