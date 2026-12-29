"""The observatory, modelled from approach.webp and gate.webp.

Everything is parented to the empty 'Observatory_Root' (at plateau height), so
the whole building can be moved or rotated as one. Openings are non-destructive
Boolean modifiers driven by hidden cutter objects in '_Cutters', so the door,
windows, arcade arches and dome slot stay editable after the script has run.

Measured proportions (approach.webp, door ~2 m wide as the scale reference):
  drum radius 4.0 m, door 2.0 x 3.1 m, threshold 0.8 m up four steps,
  corbel band just above the arch crown, dome radius 3.45 m on a collar.
"""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

import geo
from config import Z0

R = 4.0             # drum radius
PLINTH_R = 4.18
SILL = 0.8          # threshold height above plateau
DOOR_HW = 1.0       # half width of door opening
SPRING = 2.1        # height of the straight jambs before the arch springs
RECESS = -R + 0.55  # y of the recess back wall
CORBEL_Z = 4.42
CORNICE = (4.75, 5.12)
DOME_C = 5.5
DOME_R = 3.45
SLOT_AZ = math.radians(245)   # slot runs from front-left over the crown
SLOT_HW = 0.55

rng = random.Random(7)


def surf_y(x, out=0.0):
    """y of the drum's front surface at a given x (plus an outward offset)."""
    return -math.sqrt(max(R * R - x * x, 0.0)) - out


class Builder:
    def __init__(self, mats):
        self.m = mats
        self.col = geo.collection("Observatory")
        self.cut = geo.collection("_Cutters", hide_render=True)
        self.cut.hide_viewport = False
        self.root = bpy.data.objects.new("Observatory_Root", None)
        self.root.location = (0, 0, Z0)
        self.root.empty_display_size = 3
        self.col.objects.link(self.root)
        self.sub = {}

    def group(self, name):
        if name not in self.sub:
            self.sub[name] = geo.collection(name, self.col)
        return self.sub[name]

    def own(self, ob, bev=None, worn=0.0):
        ob.parent = self.root
        if bev:
            geo.bevel(ob, *bev)
        if worn:
            self.weather(ob, worn)
        return ob

    def weather(self, ob, strength):
        """Uneven, eroded faces: subdivide (no smoothing) then push the surface
        about with world-space noise so neighbouring stones never match."""
        tex = bpy.data.textures.get("T_StoneWear") or bpy.data.textures.new("T_StoneWear", "CLOUDS")
        tex.noise_scale = 0.22
        tex.noise_depth = 4
        fine = bpy.data.textures.get("T_StonePits") or bpy.data.textures.new("T_StonePits", "VORONOI")
        fine.noise_scale = 0.09
        ss = ob.modifiers.new("WearSubdiv", "SUBSURF")
        ss.subdivision_type = "SIMPLE"
        ss.levels = ss.render_levels = 3
        for t, k in ((tex, 1.0), (fine, -0.35)):
            d = ob.modifiers.new("Wear", "DISPLACE")
            d.texture = t
            d.texture_coords = "GLOBAL"
            d.strength = strength * k
            d.mid_level = 0.5
        ob.data.polygons.foreach_set("use_smooth", [True] * len(ob.data.polygons))

    def cutter(self, ob, col=None):
        geo.link(ob, col or self.cut)
        ob.parent = self.root
        return geo.as_cutter(ob)

    # ----------------------------------------------------------------- drum
    def drum(self):
        g = self.group("Drum")
        plinth = geo.cylinder("Drum_Plinth", PLINTH_R, 2.3, (0, 0, SILL - 1.15), g, self.m["stone"], seg=128)
        self.own(plinth, (0.04, 2))
        cap = geo.lathe("Drum_PlinthCap", [(4.0, SILL - 0.02), (4.24, SILL - 0.02), (4.24, SILL + 0.06),
                                          (4.16, SILL + 0.1), (4.0, SILL + 0.1)], g, self.m["block"], seg=128)
        self.own(cap)
        wall = geo.cylinder("Drum_Wall", R, CORNICE[0] - SILL + 0.1, (0, 0, (CORNICE[0] + SILL) / 2), g,
                            self.m["plaster"], seg=160)
        self.own(wall)
        cuts = geo.collection("_Cut_DrumWall", self.cut, hide_render=True)
        # door recess
        door = geo.prism("Cut_DoorRecess", geo.arch_outline(DOOR_HW, SPRING, SILL - 0.02, 32),
                         -R - 1.0, RECESS, cuts)
        self.cutter(door, cuts)
        # two arched windows either side of the door, plus two around the back
        for k, az in enumerate((-90 - 50, -90 + 50, 30, 150)):
            c = geo.prism(f"Cut_Window_{k}", geo.arch_outline(0.22, 0.95, 1.95, 16), -R - 1.0, -R + 0.28, cuts)
            c.rotation_euler.z = math.radians(az + 90)
            self.cutter(c, cuts)
            pane = geo.prism(f"Drum_WindowPane_{k}", geo.arch_outline(0.22, 0.95, 1.95, 16),
                             -R + 0.24, -R + 0.27, g, self.m["window"])
            pane.rotation_euler.z = math.radians(az + 90)
            self.own(pane)
            pivot = bpy.data.objects.new(f"Drum_WindowPivot_{k}", None)
            g.objects.link(pivot)
            pivot.parent = self.root
            pivot.rotation_euler.z = math.radians(az + 90)
            sill = geo.box(f"Drum_WindowSill_{k}", (0.72, 0.26, 0.1), (0, 0, 0), g, self.m["block"])
            sill.parent = pivot
            sill.location = (0, -R - 0.05, 1.9)
            geo.bevel(sill, 0.015, 2)
            for s in (-0.24, 0.24):
                # wedge bracket: profile drawn as (outward, z), thickness 0.1
                br = geo.prism(f"Drum_SillBracket_{k}", [(0.0, 0.0), (-0.2, 0.0), (-0.05, -0.2), (0.0, -0.2)],
                               -0.05, 0.05, g, self.m["block"])
                br.data.transform(Matrix.Rotation(math.pi / 2, 4, "Z"))
                br.parent = pivot
                br.location = (s, -R + 0.03, 1.85)
        geo.boolean(wall, collection_=cuts)

        # corbel band
        n = 40
        prof = [(R - 0.05, CORBEL_Z), (R + 0.08, CORBEL_Z), (R + 0.12, CORBEL_Z + 0.08),
                (R + 0.17, CORBEL_Z + 0.16), (R + 0.17, CORBEL_Z + 0.22), (R + 0.22, CORBEL_Z + 0.26),
                (R + 0.22, CORNICE[0] + 0.01), (R - 0.05, CORNICE[0] + 0.01)]
        base = geo.prism("Drum_Corbel", prof, -0.09, 0.09, g, self.m["block"])
        geo.bevel(base, 0.012, 2)
        for i in range(n):
            ob = base if i == 0 else base.copy()
            if i:
                g.objects.link(ob)
            ob.parent = self.root
            ob.rotation_euler = (math.radians(rng.uniform(-1.5, 1.5)), 0,
                                 2 * math.pi * i / n - math.pi / 2 + math.pi / n + math.radians(rng.uniform(-0.5, 0.5)))
            ob.scale = (1.0 + rng.uniform(-0.01, 0.02), rng.uniform(0.9, 1.08), rng.uniform(0.96, 1.03))
        # cornice ring and dome collar
        self.own(geo.lathe("Drum_Cornice", [(3.95, CORNICE[0]), (4.3, CORNICE[0]), (4.3, CORNICE[0] + 0.1),
                                            (4.37, CORNICE[0] + 0.15), (4.37, CORNICE[1] - 0.07),
                                            (4.27, CORNICE[1]), (3.95, CORNICE[1])],
                           g, self.m["block"], seg=160))
        self.own(geo.lathe("Dome_Collar", [(3.2, CORNICE[1] - 0.02), (3.74, CORNICE[1] - 0.02),
                                           (3.74, DOME_C - 0.14), (3.64, DOME_C - 0.08),
                                           (3.64, DOME_C + 0.04), (3.2, DOME_C + 0.04)],
                           g, self.m["plaster"], seg=160))

    # ----------------------------------------------------------------- arch + door
    def portal(self):
        g = self.group("Portal")
        blk = self.m["block"]
        sz = SILL + SPRING
        # voussoirs: 11 wedge stones, keystone taller
        n = 11
        gap = 0.012
        for i in range(n):
            a0 = math.pi * i / n + gap
            a1 = math.pi * (i + 1) / n - gap
            key = i == n // 2
            r1 = 1.56 if key else 1.43
            mid = (a0 + a1) / 2
            xc = 1.2 * math.cos(mid)
            ob = geo.prism(f"Arch_Voussoir_{i:02d}", geo.annular_sector(DOOR_HW, r1, a0, a1, 4, sz),
                           surf_y(xc, 0.07 + rng.uniform(-0.01, 0.015)), RECESS + 0.02, g, blk)
            self.own(ob, (0.022, 2), worn=0.03)
        # quoins: alternating long/short jamb blocks, both sides
        h = SPRING / 4
        for side in (-1, 1):
            for k in range(4):
                w = 0.58 if (k % 2 == 0) == (side < 0) else 0.4
                z0, z1 = SILL + k * h + 0.008, SILL + (k + 1) * h - 0.008
                x0, x1 = DOOR_HW, DOOR_HW + w
                xc = side * (x0 + x1) / 2
                poly = [(side * x0, z0), (side * x1, z0), (side * x1, z1), (side * x0, z1)]
                ob = geo.prism(f"Arch_Quoin_{'L' if side < 0 else 'R'}{k}", poly,
                               surf_y(xc, 0.06 + rng.uniform(-0.01, 0.01)), RECESS + 0.02, g, blk)
                self.own(ob, (0.022, 2), worn=0.03)

        # door: timber frame, six planks, two iron straps, hinges, ring pull
        wood, iron = self.m["wood"], self.m["iron"]
        fy0, fy1 = RECESS - 0.07, RECESS + 0.01
        for side in (-1, 1):
            post = geo.prism("Door_FramePost", [(side * 0.9, SILL), (side * 1.0, SILL), (side * 1.0, sz),
                                                (side * 0.9, sz)], fy0, fy1, g, wood)
            self.own(post, (0.008, 1))
        self.own(geo.prism("Door_FrameArch", geo.annular_sector(0.9, 1.0, 0, math.pi, 32, sz), fy0, fy1, g, wood),
                 (0.008, 1))
        n = 6
        pw = 1.8 / n
        for i in range(n):
            x0 = -0.9 + i * pw + 0.006
            x1 = -0.9 + (i + 1) * pw - 0.006
            pts = [(x0, SILL + 0.01), (x1, SILL + 0.01)]
            for k in range(9):
                x = x1 + (x0 - x1) * k / 8
                pts.append((x, sz + math.sqrt(max(0.9 ** 2 - x * x, 0)) - 0.004))
            dy = rng.uniform(-0.006, 0.006)
            ob = geo.prism(f"Door_Plank_{i}", pts, RECESS - 0.055 + dy, RECESS + 0.005, g, wood)
            self.own(ob, (0.01, 2))
        sy0, sy1 = RECESS - 0.075, RECESS - 0.05
        for j, zc in enumerate((SILL + 0.45, SILL + 1.95)):
            strap = geo.box_minmax(f"Door_Strap_{j}", (-1.12, sy0, zc - 0.065), (0.82, sy1, zc + 0.065), g, iron)
            self.own(strap, (0.006, 1))
            for k in range(5):
                x = -0.72 + k * 0.37
                bm = bmesh.new()
                bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=0.024)
                rv = geo.obj_from_bm(f"Door_Rivet_{j}{k}", bm, g, iron, smooth=True)
                rv.location = (x, sy0, zc)
                self.own(rv)
            pin = geo.cylinder(f"Door_HingePin_{j}", 0.03, 0.34, (-0.98, sy0 - 0.01, zc), g, iron, seg=12)
            self.own(pin)
        # ring pull on a back-plate
        plate = geo.box("Door_RingPlate", (0.17, 0.025, 0.26), (0.56, sy1 - 0.012, SILL + 1.3), g, iron)
        self.own(plate, (0.006, 1))
        boss = geo.cylinder("Door_RingBoss", 0.035, 0.05, (0.56, sy1 - 0.04, SILL + 1.36), g, iron, seg=16)
        boss.rotation_euler.x = math.pi / 2
        self.own(boss)
        ring = geo.lathe("Door_Ring", [(0.10 + 0.017 * math.cos(t), 0.017 * math.sin(t))
                                      for t in [2 * math.pi * i / 12 for i in range(12)]], g, iron, seg=40)
        ring.rotation_euler.x = math.pi / 2 + 0.12
        ring.location = (0.56, sy1 - 0.06, SILL + 1.26)
        self.own(ring)

    # ----------------------------------------------------------------- lantern
    def lantern(self):
        g = self.group("Lantern")
        iron, glow = self.m["iron"], self.m["glow"]
        lx, ly, lz = -1.78, surf_y(-1.78), SILL + 2.55
        self.own(geo.box("Lantern_WallPlate", (0.13, 0.04, 0.5), (lx, ly - 0.02, lz + 0.15), g, iron), (0.008, 1))
        # scrolled bracket arm as a bevelled poly curve
        cu = bpy.data.curves.new("Lantern_Arm", "CURVE")
        cu.dimensions = "3D"
        cu.bevel_depth = 0.016
        cu.bevel_resolution = 2
        pts = [(lx, ly - 0.03, lz + 0.32), (lx, ly - 0.2, lz + 0.36), (lx, ly - 0.36, lz + 0.33),
               (lx, ly - 0.44, lz + 0.24), (lx, ly - 0.44, lz + 0.08)]
        sp = cu.splines.new("POLY")
        sp.points.add(len(pts) - 1)
        for p, c in zip(sp.points, pts):
            p.co = (*c, 1)
        # the scroll under the arm
        sp2 = cu.splines.new("POLY")
        sc = []
        for i in range(22):
            t = i / 21 * 1.8 * math.pi
            r = 0.1 * (1 - i / 30)
            sc.append((lx, ly - 0.12 - r * math.sin(t), lz + 0.22 - r * math.cos(t) + 0.1))
        sp2.points.add(len(sc) - 1)
        for p, c in zip(sp2.points, sc):
            p.co = (*c, 1)
        arm = bpy.data.objects.new("Lantern_Arm", cu)
        g.objects.link(arm)
        cu.materials.append(iron)
        self.own(arm)
        hx, hy, hz = lx, ly - 0.44, lz + 0.06
        cap = geo.lathe("Lantern_Cap", [(0.0, 0.32), (0.04, 0.32), (0.05, 0.28), (0.15, 0.2), (0.15, 0.17),
                                        (0.12, 0.16), (0.0, 0.16)], g, iron, seg=24)
        cap.location = (hx, hy, hz - 0.36)
        self.own(cap)
        glass = geo.cylinder("Lantern_Glass", 0.105, 0.26, (hx, hy, hz - 0.33), g, glow, seg=24)
        self.own(glass)
        base = geo.lathe("Lantern_Base", [(0.0, 0.0), (0.13, 0.0), (0.13, 0.04), (0.09, 0.07), (0.0, 0.07)],
                         g, iron, seg=24)
        base.location = (hx, hy, hz - 0.5)
        self.own(base)
        for i in range(6):
            a = 2 * math.pi * i / 6
            bar = geo.cylinder(f"Lantern_Bar_{i}", 0.009, 0.28, (hx + 0.112 * math.cos(a), hy + 0.112 * math.sin(a),
                                                                 hz - 0.33), g, iron, seg=6)
            self.own(bar)
        ring = geo.lathe("Lantern_Band", [(0.112, -0.008), (0.122, -0.008), (0.122, 0.008), (0.112, 0.008)],
                         g, iron, seg=24)
        ring.location = (hx, hy, hz - 0.33)
        self.own(ring)
        ld = bpy.data.lights.new("Lantern_Light", "POINT")
        ld.energy = 320.0
        ld.color = (1.0, 0.52, 0.2)
        ld.shadow_soft_size = 0.05
        lo = bpy.data.objects.new("Lantern_Light", ld)
        g.objects.link(lo)
        lo.location = (hx, hy - 0.02, hz - 0.33)
        self.own(lo)

    # ----------------------------------------------------------------- dome
    def dome(self):
        g = self.group("Dome")
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=128, v_segments=64, radius=DOME_R)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -1e-4], context="VERTS")
        dome = geo.obj_from_bm("Dome_Shell", bm, g, [self.m["dome"], self.m["interior"]], smooth=True)
        dome.location = (0, 0, DOME_C)
        self.own(dome)
        so = dome.modifiers.new("Thickness", "SOLIDIFY")
        so.thickness = 0.12
        so.offset = -1
        so.material_offset = 1
        so.material_offset_rim = 1
        so.use_even_offset = True
        ca, sa = math.cos(SLOT_AZ), math.sin(SLOT_AZ)
        slot = geo.box("Cut_DomeSlot", (5.3, 2 * SLOT_HW, 4.2), (1.95 * ca, 1.95 * sa, DOME_C + 0.42 + 2.1), self.cut,
                       rot_z=SLOT_AZ)
        self.cutter(slot)
        geo.boolean(dome, slot)

        def band(name, rho0, rho1, t0, t1, th0, th1, az, seg=72, mat=None):
            verts, faces = [], []
            ring = [(rho0, t0), (rho1, t0), (rho1, t1), (rho0, t1)]
            c, s = math.cos(az), math.sin(az)
            for i in range(seg + 1):
                th = th0 + (th1 - th0) * i / seg
                for rho, t in ring:
                    sx, z = rho * math.cos(th), rho * math.sin(th)
                    verts.append((sx * c - t * s, sx * s + t * c, z))
            for i in range(seg):
                for k in range(4):
                    k2 = (k + 1) % 4
                    faces.append((i * 4 + k, i * 4 + k2, (i + 1) * 4 + k2, (i + 1) * 4 + k))
            faces.append((3, 2, 1, 0))
            e = seg * 4
            faces.append((e, e + 1, e + 2, e + 3))
            ob = geo.obj_from_data(name, verts, faces, g, mat or self.m["dome"], smooth=True,
                                   sharp_angle=math.radians(40))
            bmx = bmesh.new()
            bmx.from_mesh(ob.data)
            bmesh.ops.recalc_face_normals(bmx, faces=bmx.faces)
            bmx.to_mesh(ob.data)
            bmx.free()
            ob.location = (0, 0, DOME_C)
            return self.own(ob, (0.012, 2))

        # the two shutter leaves either side of the slot: raised full arcs
        for side in (-1, 1):
            t_in = side * (SLOT_HW + 0.0)
            t_out = side * (SLOT_HW + 0.38)
            rr = math.sqrt(DOME_R ** 2 - (SLOT_HW + 0.19) ** 2)
            band(f"Dome_Shutter_{'L' if side < 0 else 'R'}", rr - 0.06, rr + 0.17,
                 min(t_in, t_out), max(t_in, t_out), 0.06, math.pi, SLOT_AZ, mat=self.m["dome"])
        # meridian panel ribs
        for k in range(1, 12):
            az = SLOT_AZ + k * math.radians(30)
            band(f"Dome_Rib_{k:02d}", DOME_R - 0.03, DOME_R + 0.045, -0.045, 0.045, 0.02, math.radians(62), az, 40)
        # a horizontal ring course near the base
        self.own(geo.lathe("Dome_BaseRing", [(DOME_R - 0.05, DOME_C - 0.02), (DOME_R + 0.06, DOME_C - 0.02),
                                             (DOME_R + 0.06, DOME_C + 0.22), (DOME_R - 0.05, DOME_C + 0.26)],
                           g, self.m["block"], seg=160))

        # interior: floor, pier and telescope seen through the slot
        self.own(geo.cylinder("Dome_InteriorFloor", 3.5, 0.06, (0, 0, DOME_C - 0.05), g, self.m["interior"], seg=64))
        pier = geo.cylinder("Telescope_Pier", 0.32, 1.0, (0.55 * ca, 0.55 * sa, DOME_C + 0.45), g, self.m["iron"])
        self.own(pier)
        d = Vector((math.cos(math.radians(54)) * ca, math.cos(math.radians(54)) * sa, math.sin(math.radians(54))))
        c0 = Vector((0.55 * ca, 0.55 * sa, DOME_C + 0.9))
        tube = geo.cylinder("Telescope_Tube", 0.36, 3.0, c0 + d * 1.25, g, self.m["brass"], seg=32)
        tube.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
        self.own(tube)
        for j, (off, r) in enumerate(((2.62, 0.42), (2.2, 0.39), (-0.2, 0.4), (1.1, 0.39))):
            band_ = geo.cylinder(f"Telescope_Band_{j}", r, 0.12, c0 + d * off, g, self.m["iron"], seg=32)
            band_.rotation_euler = tube.rotation_euler
            self.own(band_)
        cw = geo.cylinder("Telescope_Counterweight", 0.22, 0.5, c0 - d * 0.55, g, self.m["iron"], seg=20)
        cw.rotation_euler = tube.rotation_euler
        self.own(cw)
        il = bpy.data.lights.new("Dome_InteriorGlow", "POINT")
        il.energy = 260.0
        il.color = (1.0, 0.62, 0.32)
        il.shadow_soft_size = 0.4
        io = bpy.data.objects.new("Dome_InteriorGlow", il)
        g.objects.link(io)
        io.location = (1.9 * ca - 0.5 * sa, 1.9 * sa + 0.5 * ca, DOME_C + 0.7)
        self.own(io)

    # ----------------------------------------------------------------- wings
    def wings(self):
        g = self.group("Wings")
        P = self.m["plaster"]
        B = self.m["block"]

        def block(name, lo, hi, cap=True):
            ob = geo.box_minmax(name, (lo[0], lo[1], -1.5), (hi[0], hi[1], hi[2]), g, P)
            self.own(ob, (0.035, 2))
            if cap:
                c = geo.box_minmax(name + "_Coping", (lo[0] - 0.1, lo[1] - 0.1, hi[2] - 0.05),
                                   (hi[0] + 0.1, hi[1] + 0.1, hi[2] + 0.14), g, B)
                self.own(c, (0.02, 2))
            return ob

        def windows(prefix, xs, y, z, hw=0.17, sh=0.42):
            for i, x in enumerate(xs):
                ob = geo.prism(f"{prefix}_Win{i}", [(px + x, pz) for px, pz in geo.arch_outline(hw, sh, z, 10)],
                               y - 0.015, y + 0.03, g, self.m["window"])
                self.own(ob)

        # left: block, tower with mast
        block("WingL_Block", (-8.8, 0.4), (-3.2, 5.6, 2.7))
        windows("WingL_Block", (-7.6, -6.4, -4.6), 0.4, 1.1)
        block("WingL_Upper", (-6.9, 1.6), (-4.0, 4.8, 3.5))
        windows("WingL_Upper", (-5.4,), 1.6, 2.75, 0.13, 0.25)
        block("Tower", (-7.7, 2.0), (-5.6, 4.1, 5.4))
        windows("Tower", (-6.65,), 2.0, 4.15, 0.13, 0.3)
        block("Tower_Top", (-7.25, 2.45), (-6.05, 3.65, 6.3))
        mx, my = -6.65, 3.05
        for name, r0, r1, z0, z1 in (("Mast_Base", 0.2, 0.14, 6.3, 7.5), ("Mast_Mid", 0.12, 0.07, 7.5, 9.0),
                                     ("Mast_Top", 0.05, 0.015, 9.0, 10.8)):
            ob = geo.cylinder(name, r0, z1 - z0, (mx, my, (z0 + z1) / 2), g, self.m["iron"], seg=12, r2=r1)
            self.own(ob)
        for j, z in enumerate((7.0, 7.5, 8.2, 9.0, 9.6)):
            ob = geo.cylinder(f"Mast_Ring_{j}", 0.26 - j * 0.04, 0.05, (mx, my, z), g, self.m["iron"], seg=12)
            self.own(ob)
        # right: two stepped blocks
        block("WingR_Block", (3.2, 0.4), (8.8, 5.6, 2.6))
        windows("WingR_Block", (4.7, 6.2, 7.6), 0.4, 1.05)
        block("WingR_Upper", (5.0, 1.4), (8.0, 4.6, 3.4))
        windows("WingR_Upper", (6.5,), 1.4, 2.65, 0.13, 0.25)
        block("WingR_Annex", (8.8, 1.2), (10.0, 4.8, 2.9))

        # arcades at both ends
        for side, x0, x1 in ((-1, -15.6, -8.8), (1, 10.0, 15.6)):
            tag = "L" if side < 0 else "R"
            cuts = geo.collection(f"_Cut_Arcade{tag}", self.cut, hide_render=True)
            front = geo.box_minmax(f"Arcade{tag}_Front", (x0, 0.7, -1.5), (x1, 1.2, 2.5), g, P)
            self.own(front, (0.03, 2))
            n = 4
            span = (x1 - x0) / n
            for i in range(n):
                xc = x0 + span * (i + 0.5)
                c = geo.prism(f"Cut_Arcade{tag}_{i}", [(x + xc, z) for x, z in geo.arch_outline(span * 0.32, 1.15, 0.0, 16)],
                              0.5, 1.4, cuts)
                self.cutter(c, cuts)
            geo.boolean(front, collection_=cuts)
            self.own(geo.box_minmax(f"Arcade{tag}_Roof", (x0 - 0.1, 0.6, 2.45), (x1 + 0.1, 4.7, 2.7), g, B), (0.02, 2))
            self.own(geo.box_minmax(f"Arcade{tag}_Back", (x0, 4.2, -1.5), (x1, 4.6, 2.5), g, P), (0.03, 2))
            endx = (x0, x0 + 0.5) if side < 0 else (x1 - 0.5, x1)
            self.own(geo.box_minmax(f"Arcade{tag}_End", (endx[0], 0.7, -1.5), (endx[1], 4.6, 2.5), g, P), (0.03, 2))
            self.own(geo.box_minmax(f"Arcade{tag}_Floor", (x0, 1.2, -0.3), (x1, 4.2, 0.08), g, B))

    # ----------------------------------------------------------------- steps
    def steps(self):
        g = self.group("Steps")
        B = self.m["block"]
        n = 4
        rise = SILL / n
        for i in range(n):
            top = rise * (i + 1)
            depth_front = -R - 0.5 - (n - 1 - i) * 0.42
            back = RECESS - 0.08 if i == n - 1 else -R + 0.2
            half = 1.3 + (n - 1 - i) * 0.26
            # split each tread into 2-3 slabs of random width
            parts = 3 if i < 2 else 2
            cuts = sorted(rng.uniform(-half * 0.45, half * 0.45) for _ in range(parts - 1))
            xs = [-half] + cuts + [half]
            for k in range(parts):
                xa, xb = xs[k] + 0.006, xs[k + 1] - 0.006
                dz = rng.uniform(-0.018, 0.012)
                ob = geo.box_minmax(f"Step_{i}_{k}", (xa, depth_front + rng.uniform(-0.03, 0.03), -0.6),
                                    (xb, back, top + dz), g, B)
                ob.rotation_euler = (math.radians(rng.uniform(-0.7, 0.7)), math.radians(rng.uniform(-0.9, 0.9)),
                                     math.radians(rng.uniform(-1.4, 1.4)))
                self.own(ob, (0.05, 3), worn=0.075)
        # threshold slab under the door
        self.own(geo.box_minmax("Step_Threshold", (-1.05, RECESS - 0.5, SILL - 0.1), (1.05, RECESS + 0.05, SILL + 0.025),
                                g, B), (0.02, 2), worn=0.03)

    def build(self):
        self.drum()
        self.portal()
        self.lantern()
        self.dome()
        self.wings()
        self.steps()
        return self.root
