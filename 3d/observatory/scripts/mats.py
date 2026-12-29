"""Procedural materials and the painted sky.

Every surface material ends in the "AtmosHaze" group: the further a surface is
from the camera, the more it is replaced by a warm haze colour that brightens
toward the sun. That one group is what gives the illustration its layered
distance (the pale far ranges), and it only acts on camera rays so it never
leaks into bounce light.
"""
import math
import bpy
from mathutils import Vector

# Palette sampled by eye from approach.webp / desert.webp (linear values).
from config import SUN_DIR, Z0
HAZE = (0.50, 0.38, 0.30)
HAZE_SUN = (0.95, 0.70, 0.45)
HAZE_DIST = 4200.0


# ------------------------------------------------------------------ node DSL
class NB:
    def __init__(self, tree):
        self.t = tree
        self.x = 0

    def new(self, kind, *, inputs=None, **props):
        n = self.t.nodes.new(kind)
        n.location = (self.x, 0)
        self.x += 40
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            sock_in(n, k).default_value = v
        return n

    def link(self, out, inp):
        self.t.links.new(out, inp)


def _find(socks, key):
    if isinstance(key, int):
        return socks[key]
    for s in socks:
        if s.identifier == key and s.enabled:
            return s
    for s in socks:
        if s.name == key and s.enabled:
            return s
    for s in socks:
        if s.name == key:
            return s
    raise KeyError(key)


def sock_in(n, k):
    return _find(n.inputs, k)


def sock_out(n, k):
    return _find(n.outputs, k)


def wire(nb, src, node, key):
    """src may be a socket, a (node, out) tuple, or a constant."""
    dst = sock_in(node, key)
    if isinstance(src, bpy.types.NodeSocket):
        nb.link(src, dst)
    elif isinstance(src, tuple) and len(src) == 2 and isinstance(src[0], bpy.types.Node):
        nb.link(sock_out(src[0], src[1]), dst)
    else:
        if isinstance(src, (tuple, list)) and len(src) == 3:
            try:
                if len(dst.default_value) == 4:
                    src = (*src, 1.0)
            except TypeError:
                pass
        dst.default_value = src


def math_(nb, op, a, b=None, clamp=False):
    n = nb.new("ShaderNodeMath", operation=op, use_clamp=clamp)
    wire(nb, a, n, 0)
    if b is not None:
        wire(nb, b, n, 1)
    return n.outputs[0]


def maprange(nb, v, a, b, c=0.0, d=1.0, clamp=True, smooth=False):
    n = nb.new("ShaderNodeMapRange", clamp=clamp)
    if smooth:
        n.interpolation_type = "SMOOTHSTEP"
    wire(nb, v, n, 0)
    for i, val in zip((1, 2, 3, 4), (a, b, c, d)):
        n.inputs[i].default_value = val
    return sock_out(n, "Result")


def mixc(nb, fac, a, b):
    n = nb.new("ShaderNodeMix", data_type="RGBA")
    wire(nb, fac, n, "Factor_Float")
    wire(nb, a, n, "A_Color")
    wire(nb, b, n, "B_Color")
    return sock_out(n, "Result_Color")


def multc(nb, fac, a, b):
    n = nb.new("ShaderNodeMix", data_type="RGBA", blend_type="MULTIPLY")
    wire(nb, fac, n, "Factor_Float")
    wire(nb, a, n, "A_Color")
    wire(nb, b, n, "B_Color")
    return sock_out(n, "Result_Color")


def ramp(nb, v, stops, interp="LINEAR"):
    n = nb.new("ShaderNodeValToRGB")
    n.color_ramp.interpolation = interp
    els = n.color_ramp.elements
    while len(els) > 1:
        els.remove(els[-1])
    els[0].position, els[0].color = stops[0][0], (*stops[0][1], 1)
    for p, c in stops[1:]:
        e = els.new(p)
        e.color = (*c, 1)
    wire(nb, v, n, 0)
    return n.outputs[0]


def coord(nb, kind="Object", scale=(1, 1, 1), loc=(0, 0, 0)):
    tc = nb.new("ShaderNodeTexCoord")
    mp = nb.new("ShaderNodeMapping")
    nb.link(sock_out(tc, kind), mp.inputs[0])
    mp.inputs["Location"].default_value = loc
    mp.inputs["Scale"].default_value = scale
    return mp.outputs[0]


def noise(nb, vec, scale, detail=4, rough=0.55, dist=0.0, out="Factor", w=None):
    n = nb.new("ShaderNodeTexNoise")
    if w is not None:
        n.noise_dimensions = "4D"
        n.inputs["W"].default_value = w
    wire(nb, vec, n, "Vector")
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = detail
    n.inputs["Roughness"].default_value = rough
    n.inputs["Distortion"].default_value = dist
    return sock_out(n, 0 if out == "Factor" else 1)


def voronoi(nb, vec, scale, feature="F1", out=0, rnd=1.0):
    n = nb.new("ShaderNodeTexVoronoi", feature=feature)
    wire(nb, vec, n, "Vector")
    n.inputs["Scale"].default_value = scale
    n.inputs["Randomness"].default_value = rnd
    return n.outputs[out]


def bump(nb, height, strength, distance=0.05, normal=None):
    n = nb.new("ShaderNodeBump")
    wire(nb, height, n, "Height")
    n.inputs["Strength"].default_value = strength
    n.inputs["Distance"].default_value = distance
    if normal is not None:
        wire(nb, normal, n, "Normal")
    return sock_out(n, "Normal")


def principled(nb, color, rough=0.85, normal=None, metallic=0.0, spec=0.35):
    p = nb.new("ShaderNodeBsdfPrincipled")
    wire(nb, color, p, "Base Color")
    wire(nb, rough, p, "Roughness")
    wire(nb, metallic, p, "Metallic")
    p.inputs["Specular IOR Level"].default_value = spec
    if normal is not None:
        wire(nb, normal, p, "Normal")
    return p.outputs[0]


def edge_wear(nb, distance=0.07):
    """1 on exposed convex edges and corners (AO sampled inside the surface)."""
    ao = nb.new("ShaderNodeAmbientOcclusion", samples=8, inside=True, only_local=True)
    ao.inputs["Distance"].default_value = distance
    return maprange(nb, sock_out(ao, "AO"), 0.8, 0.45)


def breakup(nb, mask, vec, scale=14.0):
    """Multiply a mask by noise so wear is patchy, never a uniform outline."""
    return math_(nb, "MULTIPLY", mask, maprange(nb, noise(nb, vec, scale, 4, 0.6), 0.35, 0.65))


# ------------------------------------------------------------------ haze group
def haze_group():
    ng = bpy.data.node_groups.get("AtmosHaze")
    if ng:
        return ng
    ng = bpy.data.node_groups.new("AtmosHaze", "ShaderNodeTree")
    ng.interface.new_socket(name="Shader", in_out="INPUT", socket_type="NodeSocketShader")
    ng.interface.new_socket(name="Shader", in_out="OUTPUT", socket_type="NodeSocketShader")
    nb = NB(ng)
    gi = nb.new("NodeGroupInput")
    go = nb.new("NodeGroupOutput")
    cam = nb.new("ShaderNodeCameraData")
    lp = nb.new("ShaderNodeLightPath")
    geo = nb.new("ShaderNodeNewGeometry")
    # density: 1 - exp(-d / L), capped
    d = math_(nb, "DIVIDE", sock_out(cam, "View Distance"), HAZE_DIST)
    e = math_(nb, "EXPONENT", math_(nb, "MULTIPLY", d, -1.0))
    fac = math_(nb, "SUBTRACT", 1.0, e)
    fac = math_(nb, "MULTIPLY", fac, 0.93)
    fac = math_(nb, "MULTIPLY", fac, sock_out(lp, "Is Camera Ray"))
    # colour: brighter and warmer toward the sun (forward scattering)
    vd = nb.new("ShaderNodeVectorMath", operation="SCALE")
    nb.link(sock_out(geo, "Incoming"), vd.inputs[0])
    sock_in(vd, "Scale").default_value = -1.0
    dot = nb.new("ShaderNodeVectorMath", operation="DOT_PRODUCT")
    nb.link(vd.outputs[0], dot.inputs[0])
    dot.inputs[1].default_value = SUN_DIR
    c = math_(nb, "MAXIMUM", sock_out(dot, "Value"), 0.0)
    c = math_(nb, "POWER", c, 5.0)
    col = mixc(nb, c, HAZE, HAZE_SUN)
    em = nb.new("ShaderNodeEmission")
    nb.link(col, em.inputs["Color"])
    em.inputs["Strength"].default_value = 1.0
    ms = nb.new("ShaderNodeMixShader")
    nb.link(fac, ms.inputs[0])
    nb.link(gi.outputs[0], ms.inputs[1])
    nb.link(em.outputs[0], ms.inputs[2])
    nb.link(ms.outputs[0], go.inputs[0])
    return ng


def new_mat(name):
    m = bpy.data.materials.get(name)
    if m:
        bpy.data.materials.remove(m)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes.clear()
    return m, NB(m.node_tree)


def finish(m, nb, shader, haze=True, viewport=(0.6, 0.5, 0.4)):
    out = nb.new("ShaderNodeOutputMaterial")
    if haze:
        g = nb.new("ShaderNodeGroup")
        g.node_tree = haze_group()
        nb.link(shader, g.inputs[0])
        nb.link(g.outputs[0], out.inputs["Surface"])
    else:
        nb.link(shader, out.inputs["Surface"])
    m.diffuse_color = (*viewport, 1)
    return m


# ------------------------------------------------------------------ materials
def plaster_stone(name, base, light, dark, patch_scale=0.9, viewport=None):
    """Lime-rendered sandstone: warm base, flaking lighter/darker patches with
    hard edges (as painted), fine grit, grime near the ground and in crevices."""
    m, nb = new_mat(name)
    v = coord(nb, "Object")
    geo = nb.new("ShaderNodeNewGeometry")
    # flaking patches: thresholded noise with a hard edge
    pn = noise(nb, v, patch_scale, detail=6, rough=0.62, dist=0.25)
    patch = maprange(nb, pn, 0.55, 0.57)
    pn2 = noise(nb, v, patch_scale * 1.7, detail=6, rough=0.6, dist=0.3, w=None)
    patch2 = maprange(nb, pn2, 0.38, 0.41, 1.0, 0.0)
    mottled = noise(nb, v, 6.0, detail=8, rough=0.7)
    col = mixc(nb, maprange(nb, mottled, 0.35, 0.65), dark, base)
    rim = math_(nb, "SUBTRACT", maprange(nb, pn, 0.535, 0.55), patch, clamp=True)
    col = mixc(nb, math_(nb, "MULTIPLY", patch, 0.55), col, light)
    col = mixc(nb, math_(nb, "MULTIPLY", rim, 0.45), col, dark)
    col = mixc(nb, math_(nb, "MULTIPLY", patch2, 0.22), col, dark)
    cell = voronoi(nb, v, 26.0, "F1", 1)
    cellv = nb.new("ShaderNodeRGBToBW")
    nb.link(cell, cellv.inputs[0])
    col = mixc(nb, math_(nb, "MULTIPLY", maprange(nb, cellv.outputs[0], 0.2, 0.8), 0.22), col, light)
    col = mixc(nb, math_(nb, "MULTIPLY", maprange(nb, cellv.outputs[0], 0.75, 0.95), 0.25), col, dark)
    # exposed masonry: where the render has fallen away, courses of block show
    sxyz = nb.new("ShaderNodeSeparateXYZ")
    nb.link(v, sxyz.inputs[0])
    uu = nb.new("ShaderNodeCombineXYZ")
    nb.link(math_(nb, "ADD", sxyz.outputs[0], sxyz.outputs[1]), uu.inputs[0])
    nb.link(sxyz.outputs[2], uu.inputs[1])
    brick = nb.new("ShaderNodeTexBrick")
    nb.link(uu.outputs[0], brick.inputs["Vector"])
    brick.inputs["Scale"].default_value = 1.6
    brick.inputs["Mortar Size"].default_value = 0.035
    brick.inputs["Mortar Smooth"].default_value = 0.4
    brick.inputs["Brick Width"].default_value = 0.9
    brick.inputs["Row Height"].default_value = 0.42
    mortar = sock_out(brick, "Factor")
    bare = math_(nb, "MULTIPLY", patch2, 1.0)
    col = mixc(nb, math_(nb, "MULTIPLY", bare, 0.35), col, dark)
    col = mixc(nb, math_(nb, "MULTIPLY", math_(nb, "MULTIPLY", mortar, bare), 0.75), col, (0.10, 0.07, 0.05))
    # rain streaks running down from the cornice and sills
    vst = nb.new("ShaderNodeMapping")
    nb.link(v, vst.inputs[0])
    vst.inputs["Scale"].default_value = (7.0, 7.0, 0.35)
    streak = maprange(nb, noise(nb, vst.outputs[0], 1.0, 6, 0.65, 0.4), 0.52, 0.72)
    col = multc(nb, math_(nb, "MULTIPLY", streak, 0.5), col, (0.50, 0.40, 0.33))
    # worn, sand-blasted arrises
    wear = breakup(nb, edge_wear(nb, 0.09), v, 9.0)
    col = mixc(nb, math_(nb, "MULTIPLY", wear, 0.55), col, light)
    # grit
    grit = noise(nb, v, 90.0, detail=3, rough=0.5)
    col = mixc(nb, math_(nb, "MULTIPLY", maprange(nb, grit, 0.45, 0.7), 0.18), col, dark)
    # grime: darker toward ground (world Z) and in crevices (AO)
    sep = nb.new("ShaderNodeSeparateXYZ")
    nb.link(sock_out(geo, "Position"), sep.inputs[0])
    low = maprange(nb, sep.outputs[2], Z0 + 1.6, Z0 - 0.2)
    col = multc(nb, math_(nb, "MULTIPLY", low, 0.55), col, (0.55, 0.42, 0.30))
    ao = nb.new("ShaderNodeAmbientOcclusion", samples=8)
    ao.inputs["Distance"].default_value = 0.35
    nb.link(col, ao.inputs["Color"])
    aof = maprange(nb, sock_out(ao, "AO"), 0.2, 1.0, 0.55, 1.0)
    col = multc(nb, 1.0, col, ramp(nb, aof, [(0, (0, 0, 0)), (1, (1, 1, 1))]))
    # surface relief: patch edges raised, pitted grain
    h = math_(nb, "ADD", math_(nb, "MULTIPLY", patch, 0.4),
              math_(nb, "MULTIPLY", noise(nb, v, 40.0, 6, 0.7), 0.6))
    h = math_(nb, "SUBTRACT", h, math_(nb, "MULTIPLY", voronoi(nb, v, 22.0, "F1", 0), 0.25))
    h = math_(nb, "SUBTRACT", h, math_(nb, "MULTIPLY", bare, 0.9))
    h = math_(nb, "SUBTRACT", h, math_(nb, "MULTIPLY", math_(nb, "MULTIPLY", mortar, bare), 1.2))
    nrm = bump(nb, h, 0.5, 0.025)
    sh = principled(nb, col, 0.9, nrm, spec=0.25)
    return finish(m, nb, sh, viewport=viewport or base)


def block_stone(name, base, dark, viewport=None):
    """Dressed blocks (voussoirs, quoins, steps): per-block tint variation,
    chipped edges and worn top surfaces."""
    m, nb = new_mat(name)
    v = coord(nb, "Object")
    oi = nb.new("ShaderNodeObjectInfo")
    rnd = sock_out(oi, "Random")
    tint = ramp(nb, rnd, [(0.0, (0.86, 0.80, 0.74)), (0.5, (1.0, 1.0, 1.0)), (1.0, (1.08, 1.0, 0.9))])
    mott = noise(nb, v, 3.0, 8, 0.68, 0.2)
    col = mixc(nb, maprange(nb, mott, 0.35, 0.68), dark, base)
    col = multc(nb, 1.0, col, tint)
    pit = voronoi(nb, v, 14.0, "F1", 0)
    col = mixc(nb, math_(nb, "MULTIPLY", maprange(nb, pit, 0.12, 0.0), 0.5), col, dark)
    ao = nb.new("ShaderNodeAmbientOcclusion", samples=8)
    ao.inputs["Distance"].default_value = 0.2
    nb.link(col, ao.inputs["Color"])
    aof = maprange(nb, sock_out(ao, "AO"), 0.1, 1.0, 0.5, 1.0)
    col = multc(nb, 1.0, col, ramp(nb, aof, [(0, (0, 0, 0)), (1, (1, 1, 1))]))
    wear = breakup(nb, edge_wear(nb, 0.06), v, 11.0)
    col = mixc(nb, math_(nb, "MULTIPLY", wear, 0.6), col, (0.62, 0.50, 0.36))
    stain = maprange(nb, noise(nb, v, 2.2, 6, 0.7, 0.6), 0.55, 0.72)
    col = multc(nb, math_(nb, "MULTIPLY", stain, 0.55), col, (0.50, 0.40, 0.32))
    geo_ = nb.new("ShaderNodeNewGeometry")
    sn = nb.new("ShaderNodeSeparateXYZ")
    nb.link(sock_out(geo_, "Normal"), sn.inputs[0])
    sand = math_(nb, "MULTIPLY", maprange(nb, sn.outputs[2], 0.7, 0.98),
                 maprange(nb, sock_out(ao, "AO"), 0.75, 0.35))
    col = mixc(nb, math_(nb, "MULTIPLY", sand, 0.8), col, (0.50, 0.34, 0.19))
    chips = maprange(nb, voronoi(nb, v, 5.0, "DISTANCE_TO_EDGE", 0), 0.02, 0.0)
    h = math_(nb, "ADD", noise(nb, v, 18.0, 8, 0.72), math_(nb, "MULTIPLY", pit, 0.8))
    h = math_(nb, "SUBTRACT", h, math_(nb, "MULTIPLY", breakup(nb, chips, v, 3.0), 0.6))
    nrm = bump(nb, h, 0.6, 0.025)
    sh = principled(nb, col, 0.88, nrm, spec=0.25)
    return finish(m, nb, sh, viewport=viewport or base)


def wood():
    m, nb = new_mat("M_Wood_Door")
    v = coord(nb, "Object", scale=(1, 1, 1))
    oi = nb.new("ShaderNodeObjectInfo")
    # grain runs along Z (vertical planks)
    vs = nb.new("ShaderNodeMapping")
    nb.link(v, vs.inputs[0])
    vs.inputs["Scale"].default_value = (14.0, 14.0, 0.7)
    off = math_(nb, "MULTIPLY", sock_out(oi, "Random"), 50.0)
    comb = nb.new("ShaderNodeCombineXYZ")
    nb.link(off, comb.inputs[0])
    nb.link(off, comb.inputs[2])
    nb.link(comb.outputs[0], vs.inputs["Location"])
    grain = noise(nb, vs.outputs[0], 3.0, 10, 0.68, 2.5)
    streak = maprange(nb, grain, 0.3, 0.75)
    col = mixc(nb, streak, (0.035, 0.022, 0.013), (0.14, 0.085, 0.045))
    tint = ramp(nb, sock_out(oi, "Random"), [(0, (0.8, 0.85, 0.9)), (1, (1.15, 1.05, 0.95))])
    col = multc(nb, 1.0, col, tint)
    # dry, pale weathering at plank edges and bottom
    wx = noise(nb, v, 9.0, 6, 0.7)
    col = mixc(nb, math_(nb, "MULTIPLY", maprange(nb, wx, 0.6, 0.75), 0.4), col, (0.34, 0.22, 0.12))
    nrm = bump(nb, math_(nb, "ADD", streak, math_(nb, "MULTIPLY", wx, 0.3)), 0.5, 0.01)
    sh = principled(nb, col, 0.78, nrm, spec=0.3)
    return finish(m, nb, sh, viewport=(0.15, 0.08, 0.04))


def iron():
    m, nb = new_mat("M_Iron")
    v = coord(nb, "Object")
    rust = noise(nb, v, 18.0, 8, 0.7, 0.5)
    r = maprange(nb, rust, 0.45, 0.62)
    col = mixc(nb, r, (0.035, 0.030, 0.028), (0.20, 0.085, 0.035))
    rough = maprange(nb, rust, 0.45, 0.62, 0.45, 0.9)
    nrm = bump(nb, noise(nb, v, 60.0, 6, 0.7), 0.3, 0.005)
    sh = principled(nb, col, rough, nrm, metallic=maprange(nb, rust, 0.45, 0.62, 0.85, 0.1))
    return finish(m, nb, sh, viewport=(0.06, 0.04, 0.03))


def brass():
    m, nb = new_mat("M_Brass_Telescope")
    v = coord(nb, "Object")
    n = noise(nb, v, 8.0, 6, 0.6)
    col = mixc(nb, maprange(nb, n, 0.4, 0.6), (0.30, 0.19, 0.07), (0.55, 0.38, 0.16))
    sh = principled(nb, col, 0.42, None, metallic=0.9)
    return finish(m, nb, sh, viewport=(0.5, 0.35, 0.15))


def lantern_glass():
    m, nb = new_mat("M_Lantern_Glow")
    v = coord(nb, "Object")
    flick = noise(nb, v, 12.0, 3, 0.5)
    col = mixc(nb, maprange(nb, flick, 0.4, 0.6), (1.0, 0.42, 0.10), (1.0, 0.70, 0.32))
    em = nb.new("ShaderNodeEmission")
    nb.link(col, em.inputs["Color"])
    em.inputs["Strength"].default_value = 16.0
    return finish(m, nb, em.outputs[0], viewport=(1, 0.6, 0.2))


def flat(name, color, rough=0.9, haze=True, metallic=0.0):
    m, nb = new_mat(name)
    sh = principled(nb, color, rough, metallic=metallic)
    return finish(m, nb, sh, haze=haze, viewport=color)


def rock():
    m, nb = new_mat("M_Rock")
    v = coord(nb, "Object")
    oi = nb.new("ShaderNodeObjectInfo")
    geo = nb.new("ShaderNodeNewGeometry")
    tint = ramp(nb, sock_out(oi, "Random"), [(0, (0.85, 0.85, 0.9)), (1, (1.1, 1.0, 0.9))])
    big = noise(nb, v, 1.2, 6, 0.6, 0.4)
    col = mixc(nb, maprange(nb, big, 0.35, 0.68), (0.06, 0.045, 0.035), (0.27, 0.195, 0.13))
    col = multc(nb, 1.0, col, tint)
    # lichen / desert varnish: dark speckle
    sp = noise(nb, v, 25.0, 4, 0.6)
    col = mixc(nb, math_(nb, "MULTIPLY", maprange(nb, sp, 0.6, 0.7), 0.6), col, (0.05, 0.04, 0.035))
    # sun-bleached, dust-covered tops (world normal Z)
    sep = nb.new("ShaderNodeSeparateXYZ")
    nb.link(sock_out(geo, "Normal"), sep.inputs[0])
    top = maprange(nb, sep.outputs[2], 0.55, 0.95)
    dust = noise(nb, v, 4.0, 5, 0.6)
    top = math_(nb, "MULTIPLY", top, maprange(nb, dust, 0.35, 0.6))
    col = mixc(nb, math_(nb, "MULTIPLY", top, 0.5), col, (0.40, 0.29, 0.18))
    ao = nb.new("ShaderNodeAmbientOcclusion", samples=8)
    ao.inputs["Distance"].default_value = 0.6
    nb.link(col, ao.inputs["Color"])
    aof = maprange(nb, sock_out(ao, "AO"), 0.0, 1.0, 0.45, 1.0)
    col = multc(nb, 1.0, col, ramp(nb, aof, [(0, (0, 0, 0)), (1, (1, 1, 1))]))
    # sedimentary strata: thin tilted bands, broken by noise
    vs_ = nb.new("ShaderNodeMapping")
    nb.link(v, vs_.inputs[0])
    vs_.inputs["Rotation"].default_value = (0.18, -0.12, 0.0)
    vs_.inputs["Scale"].default_value = (0.6, 0.6, 9.0)
    strata = noise(nb, vs_.outputs[0], 1.0, 5, 0.6, 0.25)
    col = mixc(nb, math_(nb, "MULTIPLY", maprange(nb, strata, 0.5, 0.62), 0.5), col, (0.055, 0.04, 0.032))
    col = mixc(nb, math_(nb, "MULTIPLY", maprange(nb, strata, 0.42, 0.3), 0.35), col, (0.36, 0.26, 0.17))
    # wind-worn arrises bleach pale, hollows stay dark
    pt = maprange(nb, sock_out(geo, "Pointiness"), 0.52, 0.62)
    col = mixc(nb, math_(nb, "MULTIPLY", breakup(nb, pt, v, 6.0), 0.75), col, (0.50, 0.38, 0.25))
    cav = maprange(nb, sock_out(geo, "Pointiness"), 0.47, 0.38)
    col = mixc(nb, math_(nb, "MULTIPLY", cav, 0.6), col, (0.035, 0.026, 0.02))
    h = math_(nb, "ADD", math_(nb, "MULTIPLY", noise(nb, v, 10.0, 10, 0.7), 0.6),
              math_(nb, "MULTIPLY", strata, 0.8))
    nrm = bump(nb, h, 0.7, 0.05)
    sh = principled(nb, col, 0.92, nrm, spec=0.2)
    return finish(m, nb, sh, viewport=(0.25, 0.18, 0.12))


def ground():
    """Desert floor. Uses the terrain's 'mask' colour attribute:
    R = dry riverbed (pale salt/silt), G = trodden path, B = rocky slope."""
    m, nb = new_mat("M_Ground")
    geo = nb.new("ShaderNodeNewGeometry")
    v = coord(nb, "Object")
    at = nb.new("ShaderNodeAttribute", attribute_name="mask")
    sep_m = nb.new("ShaderNodeSeparateColor")
    nb.link(sock_out(at, "Color"), sep_m.inputs[0])
    large = noise(nb, v, 0.012, 6, 0.6, 0.5)
    med = noise(nb, v, 0.15, 6, 0.6)
    col = ramp(nb, large, [(0.30, (0.30, 0.17, 0.08)), (0.5, (0.46, 0.28, 0.14)), (0.7, (0.55, 0.38, 0.21))])
    col = mixc(nb, math_(nb, "MULTIPLY", maprange(nb, med, 0.35, 0.65), 0.35), (0.36, 0.22, 0.12), col)
    # scrub speckle in the far plain
    sp = noise(nb, v, 1.4, 3, 0.5)
    col = mixc(nb, math_(nb, "MULTIPLY", maprange(nb, sp, 0.58, 0.68), 0.55), col, (0.13, 0.09, 0.055))
    # slopes: darker, rockier
    sep = nb.new("ShaderNodeSeparateXYZ")
    nb.link(sock_out(geo, "Normal"), sep.inputs[0])
    slope = maprange(nb, sep.outputs[2], 0.93, 0.75)
    slope = math_(nb, "MAXIMUM", slope, sep_m.outputs[2])
    col = mixc(nb, math_(nb, "MULTIPLY", slope, 0.8), col, (0.15, 0.095, 0.06))
    # riverbed
    bank = math_(nb, "MULTIPLY", maprange(nb, sep_m.outputs[0], 0.0, 0.35),
                 maprange(nb, sep_m.outputs[0], 0.7, 0.35))
    col = mixc(nb, math_(nb, "MULTIPLY", bank, 0.55), col, (0.17, 0.11, 0.07))
    col = mixc(nb, math_(nb, "MULTIPLY", maprange(nb, sep_m.outputs[0], 0.45, 0.8), 0.92), col, (1.0, 0.80, 0.56))
    # path
    col = mixc(nb, math_(nb, "MULTIPLY", sep_m.outputs[1], 0.6), col, (0.58, 0.42, 0.26))
    pebbles = voronoi(nb, v, 9.0, "F1", 0)
    h = math_(nb, "ADD", math_(nb, "MULTIPLY", noise(nb, v, 3.0, 8, 0.65), 1.0),
              math_(nb, "MULTIPLY", maprange(nb, pebbles, 0.15, 0.0), 0.5))
    nrm = bump(nb, h, 0.35, 0.05)
    sh = principled(nb, col, 0.95, nrm, spec=0.2)
    return finish(m, nb, sh, viewport=(0.5, 0.33, 0.18))


def mountain():
    m, nb = new_mat("M_Mountains")
    geo = nb.new("ShaderNodeNewGeometry")
    v = coord(nb, "Object")
    sep = nb.new("ShaderNodeSeparateXYZ")
    nb.link(sock_out(geo, "Normal"), sep.inputs[0])
    n = noise(nb, v, 0.002, 6, 0.6)
    col = mixc(nb, maprange(nb, n, 0.35, 0.65), (0.25, 0.15, 0.10), (0.42, 0.28, 0.18))
    col = mixc(nb, maprange(nb, sep.outputs[2], 0.85, 0.5), col, (0.17, 0.12, 0.11))
    sh = principled(nb, col, 0.95, spec=0.1)
    return finish(m, nb, sh, viewport=(0.6, 0.48, 0.4))


def straw():
    m, nb = new_mat("M_DryGrass")
    oi = nb.new("ShaderNodeObjectInfo")
    v = coord(nb, "Object")
    col = ramp(nb, noise(nb, v, 3, 3, 0.5), [(0.3, (0.40, 0.26, 0.10)), (0.7, (0.70, 0.52, 0.25))])
    col = mixc(nb, math_(nb, "MULTIPLY", sock_out(oi, "Random"), 0.35), col, (0.33, 0.30, 0.12))
    p = nb.new("ShaderNodeBsdfPrincipled")
    nb.link(col, p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.8
    p.inputs["Transmission Weight"].default_value = 0.0
    p.inputs["Subsurface Weight"].default_value = 0.15
    return finish(m, nb, p.outputs[0], viewport=(0.6, 0.45, 0.2))


def twig():
    return flat("M_Twig", (0.24, 0.15, 0.08), 0.9)


def shrub_leaf():
    m, nb = new_mat("M_ShrubLeaf")
    oi = nb.new("ShaderNodeObjectInfo")
    col = ramp(nb, sock_out(oi, "Random"), [(0, (0.20, 0.21, 0.075)), (0.55, (0.34, 0.33, 0.12)), (1, (0.52, 0.45, 0.17))])
    p = nb.new("ShaderNodeBsdfPrincipled")
    nb.link(col, p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.7
    p.inputs["Subsurface Weight"].default_value = 0.35
    p.inputs["Subsurface Radius"].default_value = (0.08, 0.08, 0.03)
    return finish(m, nb, p.outputs[0], viewport=(0.25, 0.25, 0.08))


# ------------------------------------------------------------------ sky
def sky_world(sun_dir):
    """A painted sky, not a physical one: teal-grey zenith, peach horizon,
    a soft pale sun disc and streaky diagonal cumulus like desert.webp.
    Lighting rays see a cloud-free, disc-free version so the sun lamp alone
    carries the key light."""
    w = bpy.data.worlds.get("W_PaintedSky") or bpy.data.worlds.new("W_PaintedSky")
    w.use_nodes = True
    w.node_tree.nodes.clear()
    nb = NB(w.node_tree)
    tc = nb.new("ShaderNodeTexCoord")
    lp = nb.new("ShaderNodeLightPath")
    dirn = nb.new("ShaderNodeVectorMath", operation="NORMALIZE")
    nb.link(sock_out(tc, "Generated"), dirn.inputs[0])
    d = dirn.outputs[0]
    sep = nb.new("ShaderNodeSeparateXYZ")
    nb.link(d, sep.inputs[0])
    z = sep.outputs[2]
    # gradient
    grad = ramp(nb, z, [(0.0, (0.62, 0.44, 0.29)),
                        (0.025, (0.46, 0.38, 0.30)),
                        (0.09, (0.20, 0.235, 0.21)),
                        (0.5, (0.085, 0.12, 0.115)),
                        (1.0, (0.06, 0.09, 0.09))])
    below = maprange(nb, z, 0.0, -0.05)
    grad = mixc(nb, below, grad, (0.55, 0.40, 0.26))
    # sun proximity
    dot = nb.new("ShaderNodeVectorMath", operation="DOT_PRODUCT")
    nb.link(d, dot.inputs[0])
    dot.inputs[1].default_value = sun_dir
    cosang = sock_out(dot, "Value")
    glow_wide = math_(nb, "POWER", math_(nb, "MAXIMUM", cosang, 0.0), 24.0)
    glow_tight = math_(nb, "POWER", math_(nb, "MAXIMUM", cosang, 0.0), 400.0)
    grad = mixc(nb, math_(nb, "MULTIPLY", glow_wide, 0.6), grad, (0.95, 0.66, 0.40))
    # clouds: project onto a high plane, stretch diagonally
    zz = math_(nb, "ADD", z, 0.10)
    comb = nb.new("ShaderNodeCombineXYZ")
    for i in range(3):
        nb.link(zz, comb.inputs[i])
    proj = nb.new("ShaderNodeVectorMath", operation="DIVIDE")
    nb.link(d, proj.inputs[0])
    nb.link(comb.outputs[0], proj.inputs[1])
    mp = nb.new("ShaderNodeMapping")
    nb.link(proj.outputs[0], mp.inputs[0])
    mp.inputs["Rotation"].default_value = (0, 0, math.radians(35))
    mp.inputs["Scale"].default_value = (0.8, 1.25, 1.0)
    cn = noise(nb, mp.outputs[0], 0.75, 10, 0.6, 0.3)
    cn2 = noise(nb, mp.outputs[0], 4.5, 6, 0.6)
    dens = maprange(nb, math_(nb, "ADD", cn, math_(nb, "MULTIPLY", cn2, 0.22)), 0.615, 0.67)
    fade = maprange(nb, z, 0.02, 0.25)
    dens = math_(nb, "MULTIPLY", dens, fade)
    shade = maprange(nb, cn2, 0.35, 0.65)
    ccol = mixc(nb, shade, (0.34, 0.30, 0.25), (0.88, 0.66, 0.42))
    ccol = mixc(nb, math_(nb, "MULTIPLY", glow_wide, 0.7), ccol, (1.2, 0.88, 0.58))
    col = mixc(nb, math_(nb, "MULTIPLY", dens, 0.95), grad, ccol)
    # sun disc (camera only)
    disc = maprange(nb, cosang, 0.99987, 0.99991)
    col_cam = mixc(nb, math_(nb, "MULTIPLY", glow_tight, 0.6), col, (1.4, 1.1, 0.75))
    col_cam = mixc(nb, disc, col_cam, (2.6, 2.1, 1.5))
    sky_cam = nb.new("ShaderNodeBackground")
    nb.link(col_cam, sky_cam.inputs[0])
    sky_cam.inputs[1].default_value = 1.0
    sky_light = nb.new("ShaderNodeBackground")
    nb.link(grad, sky_light.inputs[0])
    sky_light.inputs[1].default_value = 1.0
    ms = nb.new("ShaderNodeMixShader")
    nb.link(sock_out(lp, "Is Camera Ray"), ms.inputs[0])
    nb.link(sky_light.outputs[0], ms.inputs[1])
    nb.link(sky_cam.outputs[0], ms.inputs[2])
    out = nb.new("ShaderNodeOutputWorld")
    nb.link(ms.outputs[0], out.inputs[0])
    bpy.context.scene.world = w
    return w
