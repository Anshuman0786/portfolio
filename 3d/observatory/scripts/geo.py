"""Geometry helpers: every mesh in the scene is built from these few primitives.

Conventions
- Metres, Z up. The observatory door faces -Y (south). +X is east.
- Prisms are drawn as 2D outlines in the XZ plane and extruded along +Y,
  which is how a stonemason thinks of an arch: elevation first, then depth.
"""
import math
import bmesh
import bpy
from mathutils import Matrix, Vector


# ---------------------------------------------------------------- collections
def collection(name, parent=None, hide_render=False):
    col = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if col.name not in (parent or bpy.context.scene.collection).children:
        (parent or bpy.context.scene.collection).children.link(col)
    col.hide_render = hide_render
    return col


def link(obj, col):
    for c in obj.users_collection:
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


# ---------------------------------------------------------------- object build
def obj_from_bm(name, bm, col, mat=None, smooth=False, sharp_angle=None):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    if mat:
        mats = mat if isinstance(mat, (list, tuple)) else [mat]
        for m in mats:
            me.materials.append(m)
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        if sharp_angle:
            try:
                me.set_sharp_from_angle(angle=sharp_angle)
            except Exception:
                pass
    return ob


def obj_from_data(name, verts, faces, col, mat=None, smooth=False, sharp_angle=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate(clean_customdata=False)
    me.update()
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    if mat:
        me.materials.append(mat)
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        if sharp_angle:
            try:
                me.set_sharp_from_angle(angle=sharp_angle)
            except Exception:
                pass
    return ob


def bevel(ob, width=0.03, segments=2, angle=math.radians(40)):
    m = ob.modifiers.new("Bevel", "BEVEL")
    m.width = width
    m.segments = segments
    m.limit_method = "ANGLE"
    m.angle_limit = angle
    m.harden_normals = False
    return m


def boolean(ob, cutter=None, collection_=None, op="DIFFERENCE"):
    m = ob.modifiers.new("Cut", "BOOLEAN")
    m.operation = op
    m.solver = "EXACT"
    if collection_ is not None:
        m.operand_type = "COLLECTION"
        m.collection = collection_
    else:
        m.object = cutter
    return m


def as_cutter(ob):
    ob.display_type = "WIRE"
    ob.hide_render = True
    ob.visible_camera = False
    ob.visible_shadow = False
    return ob


# ---------------------------------------------------------------- primitives
def box(name, size, loc, col, mat=None, rot_z=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    ob = obj_from_bm(name, bm, col, mat)
    ob.location = loc
    ob.rotation_euler.z = rot_z
    return ob


def box_minmax(name, lo, hi, col, mat=None):
    size = [hi[i] - lo[i] for i in range(3)]
    loc = [(hi[i] + lo[i]) / 2 for i in range(3)]
    return box(name, size, loc, col, mat)


def cylinder(name, r, depth, loc, col, mat=None, seg=32, r2=None, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg,
                          radius1=r, radius2=r if r2 is None else r2, depth=depth)
    ob = obj_from_bm(name, bm, col, mat, smooth=smooth, sharp_angle=math.radians(50))
    ob.location = loc
    return ob


def prism(name, poly, y0, y1, col, mat=None, smooth=False):
    """Extrude a closed 2D outline (x, z) along Y from y0 to y1."""
    n = len(poly)
    verts = [(x, y0, z) for x, z in poly] + [(x, y1, z) for x, z in poly]
    faces = [list(range(n))[::-1], list(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append([i, j, n + j, n + i])
    ob = obj_from_data(name, verts, faces, col, mat, smooth=smooth, sharp_angle=math.radians(35))
    # keep winding consistent whatever the outline direction
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def arch_outline(half_w, spring_h, base_z=0.0, seg=18, inset=0.0):
    """A round-headed arch opening: rectangle with a semicircular head."""
    a = half_w - inset
    pts = [(-a, base_z + inset), (a, base_z + inset)]
    for i in range(seg + 1):
        t = i / seg * math.pi
        pts.append((a * math.cos(t), base_z + spring_h + a * math.sin(t)))
    return pts


def annular_sector(r0, r1, a0, a1, seg, cz=0.0):
    pts = []
    for i in range(seg + 1):
        t = a0 + (a1 - a0) * i / seg
        pts.append((r1 * math.cos(t), cz + r1 * math.sin(t)))
    for i in range(seg, -1, -1):
        t = a0 + (a1 - a0) * i / seg
        pts.append((r0 * math.cos(t), cz + r0 * math.sin(t)))
    return pts


def lathe(name, profile, col, mat=None, seg=96, smooth=True, closed=True):
    """Spin a (r, z) profile around Z. closed=True joins last point to first."""
    n = len(profile)
    verts, faces = [], []
    for s in range(seg):
        a = 2 * math.pi * s / seg
        ca, sa = math.cos(a), math.sin(a)
        for r, z in profile:
            verts.append((r * ca, r * sa, z))
    segs = n if closed else n - 1
    for s in range(seg):
        s2 = (s + 1) % seg
        for i in range(segs):
            j = (i + 1) % n
            faces.append([s * n + i, s2 * n + i, s2 * n + j, s * n + j])
    ob = obj_from_data(name, verts, faces, col, mat, smooth=smooth, sharp_angle=math.radians(40))
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def place_on_wall(ob, angle, radius, z):
    """Rotate an object authored facing -Y at the origin onto a drum wall."""
    a = angle  # azimuth of wall normal, radians (-pi/2 = south / front)
    ob.location = (radius * math.cos(a), radius * math.sin(a), z)
    ob.rotation_euler.z = a + math.pi / 2
    return ob


def look_at(ob, target):
    d = Vector(target) - ob.location
    ob.rotation_euler = (-d).to_track_quat("Z", "Y").to_euler()


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)
