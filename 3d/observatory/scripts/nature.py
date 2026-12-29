"""Rocks and desert vegetation.

Boulders: an icosphere pushed out by fractal noise, then 'chiselled' by a few
random planes so it reads as fractured sandstone with flat faces and rounded
edges (the painted rocks have exactly that mix), flattened where it beds into
the ground. A handful of unique boulders are instanced as linked duplicates.

Shrubs: recursive branching poly-curves with tapered radius (the leafless
twiggy scrub in desert.webp), optional olive leaf clumps (the shrubs flanking
the steps in approach.webp), and ribbon-blade grass tufts.
"""
import math
import random

import bmesh
import bpy
from mathutils import Vector, noise

import geo
import terrain
from config import Z0


def rock_mesh(name, seed, col, mat, subdiv=4, chisel=7, lumpy=0.22):
    r = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    off = Vector((r.uniform(-50, 50), r.uniform(-50, 50), r.uniform(-50, 50)))
    planes = []
    for _ in range(chisel):
        n = Vector((r.gauss(0, 1), r.gauss(0, 1), abs(r.gauss(0, 1)) * 0.8 + 0.2)).normalized()
        planes.append((n, r.uniform(0.55, 0.85)))
    for v in bm.verts:
        p = v.co.copy()
        p *= 1 + lumpy * noise.fractal(p * 1.2 + off, 1.0, 2.0, 4, noise_basis="PERLIN_NEW")
        p += p.normalized() * 0.035 * noise.fractal(p * 6 + off, 0.8, 2.0, 4, noise_basis="PERLIN_NEW")
        for n, d in planes:
            k = p.dot(n)
            if k > d:
                p -= n * (k - d) * 0.9
        if p.z < -0.3:
            p.z = -0.3 + (p.z + 0.3) * 0.25
        v.co = p
    return geo.obj_from_bm(name, bm, col, mat, smooth=True, sharp_angle=math.radians(38))


def slab_rock(name, seed, col, mat, points=15, levels=3):
    """An angular, weathered block: the convex hull of a few random points
    (flat fracture faces, hard corners), then
      - coplanar faces merged so the facets stay large and planar,
      - a bevel to round the arrises the way wind-blown sand does,
      - a simple subdivision and two displacements (pitting + crackle),
      - horizontal strata: thin ledges stepped in and out with height.
    Everything is baked so linked duplicates share one detailed mesh."""
    r = random.Random(seed)
    bm = bmesh.new()
    for _ in range(points):
        d = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized()
        bm.verts.new((d.x * r.uniform(0.7, 1.1), d.y * r.uniform(0.6, 1.0), d.z * r.uniform(0.4, 0.75)))
    res = bmesh.ops.convex_hull(bm, input=bm.verts)
    junk = list({e for e in res.get("geom_interior", []) + res.get("geom_unused", [])
                 if isinstance(e, bmesh.types.BMVert)})
    if junk:
        bmesh.ops.delete(bm, geom=junk, context="VERTS")
    for v in bm.verts:
        if v.co.z < -0.28:
            v.co.z = -0.28
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(14), verts=bm.verts, edges=bm.edges)
    ob = geo.obj_from_bm(name, bm, col, mat)
    bv = ob.modifiers.new("Arris", "BEVEL")
    bv.width = 0.05
    bv.segments = 2
    tri = ob.modifiers.new("Tri", "TRIANGULATE")
    ss = ob.modifiers.new("Subdiv", "SUBSURF")
    ss.subdivision_type = "SIMPLE"
    ss.levels = ss.render_levels = levels   # 3 = ~8k tris; 4 cost 60-86k each for no visible gain
    t1 = bpy.data.textures.get("T_RockCrackle") or bpy.data.textures.new("T_RockCrackle", "VORONOI")
    t1.noise_scale = 0.30
    t1.distance_metric = "DISTANCE"
    t2 = bpy.data.textures.get("T_RockPits") or bpy.data.textures.new("T_RockPits", "CLOUDS")
    t2.noise_scale = 0.10
    t2.noise_depth = 5
    for tex, st in ((t1, -0.05), (t2, 0.045)):
        d = ob.modifiers.new("Displace", "DISPLACE")
        d.texture = tex
        d.texture_coords = "LOCAL"
        d.strength = st
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    name = old.name
    bpy.data.meshes.remove(old)
    me.name = name
    # strata ledges
    tilt = Vector((r.uniform(-0.25, 0.25), r.uniform(-0.25, 0.25), 1.0)).normalized()
    off = r.uniform(0, 100)
    for v in me.vertices:
        hgt = v.co.dot(tilt)
        band = noise.noise(Vector((off, 0.0, hgt * 7.0)))
        step = 0.03 if band > 0.08 else (-0.025 if band < -0.12 else 0.0)
        v.co.x *= 1 + step
        v.co.y *= 1 + step
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    try:
        me.set_sharp_from_angle(angle=math.radians(32))
    except Exception:
        pass
    return ob


def twig_bush(name, seed, col, twig_mat, leaf_mat=None, height=0.8, stems=7, depth=3, leaf_density=0.0):
    r = random.Random(seed)
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 0.012 * height
    cu.bevel_resolution = 1
    cu.materials.append(twig_mat)
    tips = []

    def grow(p, d, length, radius, lvl):
        n = 5
        pts = [p.copy()]
        cur = p.copy()
        dd = d.copy()
        for i in range(n):
            dd = (dd + Vector((r.gauss(0, 0.25), r.gauss(0, 0.25), r.gauss(0.05, 0.15)))).normalized()
            cur = cur + dd * (length / n)
            pts.append(cur.copy())
        sp = cu.splines.new("POLY")
        sp.points.add(len(pts) - 1)
        for i, (pt, q) in enumerate(zip(sp.points, pts)):
            pt.co = (*q, 1)
            pt.radius = radius * (1 - 0.6 * i / n)
        if lvl == 0:
            tips.append(cur.copy())
            return
        kids = r.randint(2, 3)
        for _ in range(kids):
            t = r.uniform(0.35, 0.95)
            idx = min(int(t * n), n - 1)
            base = pts[idx]
            nd = (dd + Vector((r.gauss(0, 0.7), r.gauss(0, 0.7), r.uniform(-0.1, 0.5)))).normalized()
            grow(base, nd, length * r.uniform(0.5, 0.7), radius * 0.6, lvl - 1)

    for k in range(stems):
        a = 2 * math.pi * k / stems + r.uniform(-0.3, 0.3)
        tilt = r.uniform(0.25, 0.8)
        d = Vector((math.cos(a) * tilt, math.sin(a) * tilt, 1.0)).normalized()
        grow(Vector((r.gauss(0, 0.03), r.gauss(0, 0.03), 0)), d, height * r.uniform(0.45, 0.7), 1.0, depth)
    ob = bpy.data.objects.new(name, cu)
    col.objects.link(ob)
    if leaf_mat and leaf_density > 0:
        bm = bmesh.new()
        for t in tips:
            if r.random() > leaf_density:
                continue
            for _ in range(r.randint(2, 5)):
                c = t + Vector((r.gauss(0, 0.05), r.gauss(0, 0.05), r.gauss(0, 0.04))) * height
                g = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r.uniform(0.025, 0.06) * height)
                for v in g["verts"]:
                    v.co = v.co * Vector((1, 1, 0.7)) + c
        lv = geo.obj_from_bm(name + "_Leaves", bm, col, leaf_mat, smooth=True)
        lv.parent = ob
    return bake_curve(ob)


def lod(src, ratio, tag):
    """A collapse-decimated twin of a baked source, for copies far from every
    camera. Collapsing the detailed mesh keeps the silhouette, which a lower
    subdivision level would not."""
    ob = src.copy()
    ob.data = src.data.copy()
    ob.name = ob.data.name = f"{src.data.name}_{tag}"
    for c in src.users_collection:
        c.objects.link(ob)
    dm = ob.modifiers.new("LOD", "DECIMATE")
    dm.ratio = ratio
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    name = old.name
    bpy.data.meshes.remove(old)
    me.name = name
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    try:
        me.set_sharp_from_angle(angle=math.radians(32))
    except Exception:
        pass
    return ob


def bake_curve(ob):
    """Turn a twig curve into a plain mesh so every copy is one shared mesh
    (an instance) instead of a curve re-tessellated per object."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    cu = ob.data
    nb = bpy.data.objects.new(ob.name + "_tmp", me)
    for c in ob.users_collection:
        c.objects.link(nb)
    for ch in ob.children:
        ch.parent = nb
    name = ob.name
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    nb.name = me.name = name
    return nb


def grass_tuft(name, seed, col, mat, blades=36, height=0.45):
    r = random.Random(seed)
    verts, faces = [], []
    for _ in range(blades):
        a = r.uniform(0, 2 * math.pi)
        rad = r.uniform(0, 0.07)
        base = Vector((math.cos(a) * rad, math.sin(a) * rad, 0))
        out = Vector((math.cos(a), math.sin(a), 0))
        h = height * r.uniform(0.5, 1.15)
        lean = r.uniform(0.15, 0.6)
        w = r.uniform(0.008, 0.016)
        side = out.cross(Vector((0, 0, 1))).normalized()
        segs = 4
        i0 = len(verts)
        for s in range(segs + 1):
            t = s / segs
            p = base + out * (lean * h * t * t) + Vector((0, 0, h * t - lean * h * 0.35 * t * t * t))
            ww = w * (1 - t) + 0.0005
            verts.append(tuple(p - side * ww))
            verts.append(tuple(p + side * ww))
        for s in range(segs):
            a0 = i0 + s * 2
            faces.append((a0, a0 + 1, a0 + 3, a0 + 2))
    return geo.obj_from_data(name, verts, faces, col, mat, smooth=True)


def detail_rock(ob):
    """Subdivide once and displace with crackle + cloud noise, then bake the
    result into the mesh so every linked duplicate shares the detailed data."""
    t1 = bpy.data.textures.get("T_RockCrackle") or bpy.data.textures.new("T_RockCrackle", "VORONOI")
    t1.noise_scale = 0.32
    t1.distance_metric = "DISTANCE"
    t2 = bpy.data.textures.get("T_RockClouds") or bpy.data.textures.new("T_RockClouds", "CLOUDS")
    t2.noise_scale = 0.12
    t2.noise_depth = 4
    ss = ob.modifiers.new("Subdiv", "SUBSURF")
    ss.levels = ss.render_levels = 1
    for tex, st in ((t1, -0.09), (t2, 0.035)):
        d = ob.modifiers.new("Displace", "DISPLACE")
        d.texture = tex
        d.texture_coords = "LOCAL"
        d.strength = st
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    name = old.name
    bpy.data.meshes.remove(old)
    me.name = name
    try:
        me.set_sharp_from_angle(angle=math.radians(38))
    except Exception:
        pass


# ------------------------------------------------------------------ scatter
def ground_z(x, y):
    return terrain.height(x, y)


def instance(src, col, loc, rot_z, scale, tilt=(0.0, 0.0)):
    ob = src.copy()
    col.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (tilt[0], tilt[1], rot_z)
    ob.scale = scale if isinstance(scale, (tuple, list)) else (scale, scale, scale)
    for ch in src.children:
        c = ch.copy()
        col.objects.link(c)
        c.parent = ob
    return ob


def keep_clear(x, y):
    """False where nothing may be placed: building footprint, steps, path,
    and the sight line of the approach and gate cameras."""
    if math.hypot(x, y) < 5.2:
        return False
    if -16.5 < x < 16.5 and -0.2 < y < 6.4:
        return False
    if abs(x) < 2.6 and -21.0 < y < -3.5:
        return False
    return True


class Nature:
    def __init__(self, mats):
        self.m = mats
        self.src = geo.collection("_NatureSources", hide_render=True)
        self.rocks = geo.collection("Rocks")
        self.veg = geo.collection("Vegetation")
        self.r = random.Random(11)
        self.boulders = [slab_rock(f"SRC_Boulder_{i}", 100 + i, self.src, self.m["rock"], points=12 + i % 5)
                         for i in range(9)]
        # three meshes per boulder (full, _mid, _far); lod.apply() picks per camera
        for b in self.boulders:
            lod(b, 0.25, "mid")
            lod(b, 0.04, "far")
        self.pebbles = [rock_mesh(f"SRC_Pebble_{i}", 300 + i, self.src, self.m["rock"], subdiv=2, chisel=5)
                        for i in range(3)]
        self.twigs = [twig_bush(f"SRC_Twig_{i}", 500 + i, self.src, self.m["twig"], height=0.9 + 0.2 * i, depth=3)
                      for i in range(3)]
        self.olive = [twig_bush(f"SRC_Olive_{i}", 600 + i, self.src, self.m["twig"], self.m["leaf"],
                                height=0.7 + 0.15 * i, stems=9, depth=3, leaf_density=0.9) for i in range(3)]
        self.grass = [grass_tuft(f"SRC_Grass_{i}", 700 + i, self.src, self.m["straw"], blades=30 + 8 * i,
                                 height=0.35 + 0.1 * i) for i in range(4)]

    def boulder(self, x, y, s, flat=0.75, sink=0.25, src=None):
        z = ground_z(x, y)
        b = src or self.r.choice(self.boulders)
        sx = s * self.r.uniform(0.9, 1.35)
        sy = s * self.r.uniform(0.8, 1.2)
        sz = s * flat * self.r.uniform(0.8, 1.15)
        return instance(b, self.rocks, (x, y, z + sz * (0.3 - sink)), self.r.uniform(0, 6.28), (sx, sy, sz),
                        (self.r.uniform(-0.12, 0.12), self.r.uniform(-0.12, 0.12)))

    def plant(self, kind, x, y, s):
        src = self.r.choice({"twig": self.twigs, "olive": self.olive, "grass": self.grass}[kind])
        return instance(src, self.veg, (x, y, ground_z(x, y) - 0.03), self.r.uniform(0, 6.28), s)

    def scatter_ring(self, n, c, r0, r1, fn, accept=None):
        placed = 0
        tries = 0
        while placed < n and tries < n * 40:
            tries += 1
            a = self.r.uniform(0, 2 * math.pi)
            rr = math.sqrt(self.r.uniform(r0 * r0, r1 * r1))
            x, y = c[0] + rr * math.cos(a), c[1] + rr * math.sin(a)
            if not keep_clear(x, y):
                continue
            if accept and not accept(x, y):
                continue
            fn(x, y)
            placed += 1

    def build(self):
        self.src.hide_viewport = True
        R = self.r
        # hero boulders framing the steps (approach.webp composition)
        for x, y, s in ((-3.7, -6.3, 1.0), (-5.4, -8.6, 1.35), (-3.3, -10.6, 0.75), (3.6, -6.1, 0.95),
                        (4.8, -8.2, 1.45), (3.4, -11.2, 0.85), (-7.6, -5.4, 1.15), (7.9, -5.3, 1.05),
                        (-9.3, -11.0, 1.6), (9.6, -12.0, 1.75), (-4.9, -14.6, 1.25), (5.4, -15.6, 1.35),
                        (-7.2, -17.0, 1.5), (8.4, -17.8, 1.6), (-11.5, -6.5, 1.3), (12.0, -7.5, 1.2),
                        (-3.4, -18.2, 0.9), (3.9, -19.5, 1.0), (-5.8, -12.6, 1.5), (6.2, -12.9, 1.6),
                        (-8.0, -14.0, 1.8), (8.6, -14.6, 1.9)):
            self.boulder(x, y, s)
        # plateau and rim scatter
        self.scatter_ring(70, (0, -1), 6.0, 26.0, lambda x, y: self.boulder(x, y, R.uniform(0.25, 0.9)))
        # hill slopes: rockier where the terrain mask says so
        self.scatter_ring(220, (0, 6), 24.0, 100.0,
                          lambda x, y: self.boulder(x, y, R.uniform(0.6, 2.4), flat=0.6, sink=0.35),
                          accept=lambda x, y: terrain.sample(x, y)[3] > 0.15 or R.random() < 0.25)
        # plain: sparse small rocks between the hill and the outcrop
        self.scatter_ring(220, (-40, -130), 10.0, 95.0,
                          lambda x, y: self.boulder(x, y, R.uniform(0.3, 1.6), flat=0.5, sink=0.3))
        # pebbles along the steps and path edge
        for _ in range(120):
            x, y = R.uniform(-6, 6), R.uniform(-20, -4.5)
            if abs(x) < 1.0:
                continue
            z = ground_z(x, y)
            instance(R.choice(self.pebbles), self.rocks, (x, y, z), R.uniform(0, 6.28), R.uniform(0.05, 0.16))

        # establishing camera foreground: big fractured slabs low right of frame
        cx, cy = terrain.CAM1
        f = Vector((math.cos(terrain.CAM1_VIEW_AZ), math.sin(terrain.CAM1_VIEW_AZ)))
        rt = Vector((f.y, -f.x))
        for d, s_, sc in ((9.0, 3.2, 2.4), (11.5, 6.0, 3.4), (8.0, 1.2, 1.5), (14.0, 9.0, 4.0), (10.5, 1.6, 1.8),
                          (16.0, 12.5, 4.6), (7.0, 3.8, 1.3), (12.5, -0.8, 1.4), (19.0, 15.0, 5.0), (13.0, 4.5, 2.2)):
            p = Vector((cx, cy)) + f * d + rt * s_
            self.boulder(p.x, p.y, sc, flat=0.55, sink=0.2)
            q = p + Vector((R.gauss(0, sc * 0.6), R.gauss(0, sc * 0.6)))
            self.plant(R.choice(["twig", "grass", "grass"]), q.x, q.y, R.uniform(0.45, 0.75))

        # vegetation
        for x, y in ((-2.9, -5.2), (2.9, -5.0), (-4.6, -7.4), (4.2, -9.6), (-6.2, -4.4), (6.4, -4.8),
                     (-2.8, -12.4), (2.9, -13.6), (-8.4, -9.2), (8.8, -10.0)):
            self.plant("olive", x, y, R.uniform(0.9, 1.3))
        self.scatter_ring(60, (0, -1), 5.5, 28.0, lambda x, y: self.plant("twig", x, y, R.uniform(0.6, 1.2)))
        self.scatter_ring(500, (0, -1), 5.0, 30.0, lambda x, y: self.plant("grass", x, y, R.uniform(0.7, 1.4)))
        self.scatter_ring(250, (cx, cy), 0.0, 24.0, lambda x, y: self.plant("grass", x, y, R.uniform(0.8, 1.5)))
        self.scatter_ring(45, (cx, cy), 0.0, 24.0, lambda x, y: self.plant("twig", x, y, R.uniform(0.5, 1.0)))
        self.scatter_ring(220, (0, 6), 22.0, 95.0, lambda x, y: self.plant(R.choice(["twig", "grass"]), x, y,
                                                                           R.uniform(0.8, 1.5)))
