"""Illustration treatment: ink lines, brushwork and paper.

Nothing here touches geometry. Three layers sit on top of the Cycles render:

1. INK - Freestyle strokes. Thin sepia lines that taper at both ends, wobble
   slightly like a hand-held pen, and thin out and fade with distance, so the
   far ranges get a whisper of a contour while the doorway gets a drawn edge.
   The building is outlined on silhouettes, creases and material changes;
   rocks and terrain only on their outer contours; plants get no ink at all.
2. BRUSH - an anisotropic Kuwahara filter, blended back over the sharp render,
   which flattens noise into small directional dabs without losing drawing.
3. PAPER - a generated watercolour-paper grain multiplied over everything,
   then a warm print tint and a soft vignette.
"""
import math
import os

import bpy
import numpy as np

import mats

INK = (0.085, 0.050, 0.030)
INK_LAYER = "Ink"


# ---------------------------------------------------------------------- ink
def _lineset(fs, name, collection, *, silhouette=True, border=False, crease=False, material=False,
             contour=True, thickness=1.3, alpha=0.6, far=450.0, wobble=0.5):
    ls = fs.linesets.new(name)
    ls.select_by_visibility = True
    ls.visibility = "VISIBLE"
    ls.select_by_edge_types = True
    ls.select_silhouette = silhouette
    ls.select_border = border
    ls.select_crease = crease
    ls.select_material_boundary = material
    ls.select_external_contour = contour
    ls.select_contour = False
    ls.select_suggestive_contour = False
    ls.select_ridge_valley = False
    ls.select_edge_mark = False
    ls.select_by_collection = True
    ls.collection = collection
    ls.collection_negation = "INCLUSIVE"
    st = bpy.data.linestyles.new("Ink_" + name)
    ls.linestyle = st
    st.color = INK
    st.alpha = alpha
    st.thickness = thickness
    st.thickness_position = "CENTER"
    st.use_chaining = True
    st.chaining = "PLAIN"
    # taper: a pen stroke swells in the middle and lifts off at the ends
    tap = st.thickness_modifiers.new("Taper", "ALONG_STROKE")
    tap.blend = "MULTIPLY"
    tap.mapping = "CURVE"
    c = tap.curve.curves[0]
    c.points[0].location = (0.0, 0.35)
    c.points[1].location = (1.0, 0.35)
    c.points.new(0.5, 1.0)
    tap.curve.update()
    tap.value_min, tap.value_max = 0.0, 1.0
    # distance: thinner and fainter far away, so depth is never fenced in by line
    dt = st.thickness_modifiers.new("Distance", "DISTANCE_FROM_CAMERA")
    dt.blend = "MULTIPLY"
    dt.range_min, dt.range_max = 6.0, far
    dt.value_min, dt.value_max = 1.0, 0.45
    da = st.alpha_modifiers.new("Distance", "DISTANCE_FROM_CAMERA")
    da.blend = "MULTIPLY"
    da.range_min, da.range_max = 6.0, far * 4
    da.invert = True
    # hand wobble
    if wobble:
        gm = st.geometry_modifiers.new("Hand", "PERLIN_NOISE_1D")
        gm.amplitude = wobble
        gm.frequency = 9.0
        gm.octaves = 3
    return ls


def ink_lines():
    sc = bpy.context.scene
    sc.render.use_freestyle = True
    sc.render.line_thickness_mode = "ABSOLUTE"
    sc.render.line_thickness = 1.0
    # Ink has its own view layer WITHOUT the vegetation. Plants get no ink, but
    # Freestyle still computes every edge crossing among whatever it loads, and
    # grass and twigs cost it gigabytes (871 tufts: 2.2 GB; the bushes: over 6).
    # The beauty layer renders everything; this layer is one Cycles sample plus
    # the strokes, which the compositor lays over the beauty image.
    sc.view_layers[0].use_freestyle = False
    vl = sc.view_layers.get(INK_LAYER) or sc.view_layers.new(INK_LAYER)
    vl.layer_collection.children["Vegetation"].exclude = True
    vl.samples = 1
    vl.cycles.use_denoising = False
    vl.use_freestyle = True
    fs = vl.freestyle_settings
    fs.as_render_pass = True
    for ls in list(fs.linesets):
        fs.linesets.remove(ls)
    fs.crease_angle = math.radians(128)
    fs.use_smoothness = True
    fs.use_culling = True   # ink only what the camera sees: off-screen geometry is never loaded
    C = bpy.data.collections
    _lineset(fs, "Building", C["Observatory"], border=True, crease=True, material=True,
             thickness=1.35, alpha=0.62, far=420.0, wobble=0.45)
    _lineset(fs, "Rocks", C["Rocks"], thickness=1.25, alpha=0.5, far=260.0, wobble=0.7)
    _lineset(fs, "Terrain", C["Terrain"], thickness=1.1, alpha=0.38, far=3500.0, wobble=0.6)


# ---------------------------------------------------------------------- paper
def _octave(rng, h, w, cell):
    gh, gw = h // cell + 2, w // cell + 2
    g = rng.random((gh, gw)).astype(np.float32)
    ys = np.linspace(0, gh - 1.001, h)
    xs = np.linspace(0, gw - 1.001, w)
    y0, x0 = ys.astype(int), xs.astype(int)
    fy, fx = (ys - y0)[:, None], (xs - x0)[None, :]
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    a = g[y0][:, x0]
    b = g[y0][:, x0 + 1]
    c = g[y0 + 1][:, x0]
    d = g[y0 + 1][:, x0 + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def paper_texture(path, w=1280, h=720):
    """Cold-press paper: soft blotchy wash, a fine tooth and faint fibres."""
    rng = np.random.default_rng(1947)
    wash = 0.5 * _octave(rng, h, w, 220) + 0.3 * _octave(rng, h, w, 70) + 0.2 * _octave(rng, h, w, 24)
    tooth = 0.6 * _octave(rng, h, w, 3) + 0.4 * rng.random((h, w)).astype(np.float32)
    fibre = _octave(rng, h, w * 6, 2)[:, ::6] * _octave(rng, h, w, 40)
    v = 1.0 + (wash - 0.5) * 0.10 + (tooth - 0.5) * 0.11 - np.clip(fibre - 0.55, 0, 1) * 0.10
    v = np.clip(v, 0.0, 1.2)
    rgb = np.stack([v, v * 0.992, v * 0.975, np.ones_like(v)], axis=-1)
    img = bpy.data.images.get("PaperGrain") or bpy.data.images.new("PaperGrain", w, h)
    img.pixels.foreach_set(rgb.astype(np.float32).ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    img.colorspace_settings.name = "Non-Color"
    img.pack()
    return img


# ---------------------------------------------------------------------- grade
def _menu(node, name, *candidates):
    s = node.inputs[name]
    for c in candidates:
        try:
            s.default_value = c
            return c
        except TypeError:
            continue
    return None


def compositor(paper):
    sc = bpy.context.scene
    ng = bpy.data.node_groups.new("Grade_IllustratedPlate", "CompositorNodeTree")
    ng.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    N, L = ng.nodes, ng.links

    def mix(blend, fac, a=None, b=None):
        n = N.new("ShaderNodeMix")
        n.data_type = "RGBA"
        n.blend_type = blend
        mats.sock_in(n, "Factor_Float").default_value = fac
        for key, v in (("A_Color", a), ("B_Color", b)):
            if isinstance(v, bpy.types.NodeSocket):
                L.new(v, mats.sock_in(n, key))
            elif v is not None:
                mats.sock_in(n, key).default_value = v
        return mats.sock_out(n, "Result_Color")

    rl = N.new("CompositorNodeRLayers")
    rl.layer = sc.view_layers[0].name
    # ink strokes from their own layer, laid over the beauty image before the brushwork
    il = N.new("CompositorNodeRLayers")
    il.layer = INK_LAYER
    ao = N.new("CompositorNodeAlphaOver")
    bg, fg = [s_ for s_ in ao.inputs if s_.type == "RGBA"][:2]
    L.new(rl.outputs["Image"], bg)
    L.new(il.outputs["Freestyle"], fg)
    inked = ao.outputs[0]
    # brushwork
    ku = N.new("CompositorNodeKuwahara")
    _menu(ku, "Type", "Anisotropic", "ANISOTROPIC")
    ku.inputs["Size"].default_value = 3.2
    ku.inputs["Uniformity"].default_value = 3
    ku.inputs["Sharpness"].default_value = 0.6
    ku.inputs["Eccentricity"].default_value = 1.2
    L.new(inked, ku.inputs["Image"])
    painted = mix("MIX", 0.62, inked, ku.outputs["Image"])
    # print tint
    hs = N.new("CompositorNodeHueSat")
    hs.inputs["Saturation"].default_value = 1.04
    L.new(painted, hs.inputs["Image"])
    warm = mix("MULTIPLY", 0.25, hs.outputs[0], (1.0, 0.94, 0.84, 1.0))
    # paper
    im = N.new("CompositorNodeImage")
    im.image = paper
    scn = N.new("CompositorNodeScale")
    _menu(scn, "Type", "Render Size", "RENDER_SIZE")
    _menu(scn, "Frame Type", "Stretch", "STRETCH")
    L.new(im.outputs["Image"], scn.inputs["Image"])
    onpaper = mix("MULTIPLY", 1.0, warm, scn.outputs["Image"])
    # vignette
    em = N.new("CompositorNodeEllipseMask")
    em.inputs["Size"].default_value = (0.95, 0.9)
    bl = N.new("CompositorNodeBlur")
    bl.inputs["Size"].default_value = (300, 300)
    L.new(em.outputs[0], bl.inputs["Image"])
    rm = N.new("ShaderNodeMapRange")
    rm.inputs[3].default_value = 0.74
    rm.inputs[4].default_value = 1.0
    L.new(bl.outputs[0], rm.inputs[0])
    final = mix("MULTIPLY", 1.0, onpaper, rm.outputs[0])
    out = N.new("NodeGroupOutput")
    L.new(final, out.inputs[0])
    sc.compositing_node_group = ng
    sc.render.use_compositing = True


def apply(root):
    ink_lines()
    paper = paper_texture(os.path.join(root, "textures", "paper_grain.png"))
    compositor(paper)
