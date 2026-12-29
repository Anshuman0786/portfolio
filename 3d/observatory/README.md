# THE UNFINISHED: observatory, Phase 1 (Blender 5.3)

A real 3D build of the desert observatory from `CHAPTERS_01_02/assets/desert.webp`,
`approach.webp` and `gate.webp`. The website films it in real time (`src/world3d`): see
**Export for the web** below. Nothing in this folder is deployed.

```
observatory.blend          editable scene (open in Blender 5.3+)
renders/preview_720p/01_establishing.png   matches desert.webp
renders/preview_720p/02_approach.png       matches approach.webp
renders/preview_720p/03_gate.png           matches gate.webp
renders/v1/                                the first pass, kept for comparison
scripts/                   the source of truth: rebuilds the .blend from nothing
```

## Rebuild / re-render

```sh
cd 3d/observatory
blender -b --factory-startup -P scripts/build_scene.py     # ~13 s, under 1 GB, writes observatory.blend
scripts/render_all.sh                                      # 01, 02, 03 in turn: 720p, 4 threads, 6 GB cap each
scripts/render_all.sh 02 -- --samples 48 --suffix _test    # one angle, extra args for render_previews.py
```

## Export for the web

```sh
scripts/export_web.sh      # two exports under the 6 GB cap (each peaks near 1 GB), then meshopt compression
```

Writes `public/media/3d/observatory.glb` (3.16 MB), `observatory-lite.glb` (1.72 MB, phones) and
`scatter.json` (198 kB, 72 kB gzipped). Needs `3d/assets/polyhaven/boulder_01` (run
`python3 3d/tools/fetch_polyhaven.py` once). The raw GLBs stay in `export/` (git-ignored).

- **What is in the GLB**: the building joined into one mesh with a primitive per material; the door
  leaf (planks, straps, rivets, ring) as its own node `Gate_Leaf`; the three terrain meshes,
  decimated, with the bed / path / rocky mask as vertex colour; one copy of each boulder, bush and
  tuft under `Sources`.
- **Made at export for the web copy** (`scripts/web_geometry.py`; the .blend is untouched):
  - *Ranges*: sculpted afresh as three ranges of ridged crests, spurs, passes and cliff bands,
    with a per-vertex cavity (ridge … valley) the site shades by.
  - *Outcrops*: four layered sandstone formations (tilted beds of angular slabs), about 170 of
    them on the hill, in the basin and in the opening shot's foreground, plus fuller copies of
    the scanned boulder there.
  - *Observatory detail*: pilasters, a dado and a dentilled frieze round the drum, a hood mould
    and imposts at the door, stone cheeks with ball finials beside the steps, buttresses,
    corbel courses and window sills on the wings (about 8,500 triangles).
  - *Ground*: open sand is smoothed into long dunes; ground the mask calls rocky is cut into
    ledges, and everything standing on it is moved by the same amount.
- **Scanned boulder**: Poly Haven's `boulder_01` (66k triangles) is welded and decimated to 2,800
  and 560 triangles with its UVs, and stands in for five of the nine boulder kinds.
- **Instances**: `scatter.json` lists where each of the 1,744 rocks and plants stands; the site
  draws them as GPU instances of the 37 source meshes.
- **Triangles**: stone weathering is exported at subdivision 1 instead of 3 and bevels at one
  segment (building 365k → 50k); near terrain 406k → 122k; twig bushes 11k → 2.4k each.
- **Axes**: everything is written in glTF axes (Y up, the door facing +Z), so Blender camera
  positions, the hinge line and the lantern arrive as usable numbers in `scatter.json`.
- **Not exported**: procedural materials and Freestyle ink. Only material names survive; the site
  gives each name a shader (`src/world3d/materials.js`) and draws its own ink from scene depth.
- The recess behind the door is opened in the export (one face removed) so the study can stand
  behind it. `observatory.blend` itself is not changed by exporting.

## Memory (16 GB RAM, 4 GB VRAM)

Two renders of this scene were stopped by the kernel at 11.3 GB. The Cycles render was never the
problem (about 2.5 GB); the Freestyle ink pass was. It expands every instance into real triangles
and computes every crossing between the edges it loads, in or out of frame. What keeps it small now:

- **Ink has its own view layer** (`Ink`) without the Vegetation collection. Grass and twigs get no
  ink, yet they cost Freestyle gigabytes (871 grass tufts: 2.2 GB; the bushes: more than 6). The
  compositor lays the strokes over the beauty layer. Trade-off: a rock outline is no longer hidden
  where a plant stands in front of it.
- **Boulders**: subdivision 3 instead of 4 (about 15k triangles, not 60-86k), each with a `_mid` and
  a `_far` mesh. `scripts/lod.py` picks one per copy from its size on screen for the camera being
  rendered, and gives `_far` to copies outside the frame. The .blend stores the choice for the
  camera that was rendered last; run a render script (or `lod.apply(camera)`) before pressing F12
  on another camera.
- **Instances**: rocks, grass and bushes are all linked copies of a few meshes. Twig bushes used to
  be curve objects; they are baked to meshes so their copies are instances too.
- Far plain sampled at 16 m (was 12 m). Paper grain is 1280x720, 8-bit (was 1672x941 float).
- `render_previews.py` renders exactly one camera per Blender process and saves the .blend before
  the first sample. `render_all.sh` runs each under `systemd-run -p MemoryMax=6G`, so a runaway
  render stops alone and reports its peak. Measured peaks: 01: 3.7 GB, 02: 2.8 GB, 03: 2.8 GB.

Final-size plates: `scripts/render_all.sh 02 -- --height 941` gives 1672x941 (not measured yet).

## Scripts

| file | what it builds |
|---|---|
| `config.py` | plateau height, sun direction (shared by lamp, sky and haze) |
| `geo.py` | primitives: prisms from 2D outlines, lathe, arches, bevel and boolean helpers |
| `terrain.py` | one height function sampled into a near mesh (0.8 m), a far plain (12 m) and a ring of ranges |
| `building.py` | drum, door recess, voussoir arch, quoins, plank door and ironwork, lantern, corbels, cornice, split dome and telescope, wings, arcades, tower and mast, steps |
| `lod.py` | picks full, `_mid` or `_far` for every boulder copy, per camera |
| `render_previews.py`, `render_all.sh` | one camera per process, save first, memory cap |
| `export_web.py`, `export_web.sh` | the website's GLBs and `scatter.json` |
| `web_geometry.py` | geometry made only for the web copy: ranges, outcrops, architectural detail |
| `nature.py` | fractured boulders, twig shrubs, olive scrub, grass tufts, and a scatter that keeps the path and camera lines clear |
| `mats.py` | procedural materials, the painted sky, and the `AtmosHaze` distance group |
| `build_scene.py` | assembles everything, sets up lights, cameras, Cycles settings and the grade, then saves |

## Scene layout in the .blend

- **Observatory**: everything is parented to `Observatory_Root`, so move or rotate that one empty.
  The door, windows, arcade arches and dome slot are live Boolean modifiers. Their cutters are in the
  hidden `_Cutters` collection, so you can still move an opening after the script has run.
- **Terrain**, **Rocks**, **Vegetation**: rocks and plants are linked duplicates of the sources in
  `_NatureSources`. Edit one source and every copy changes (boulders: rebuild to refresh `_mid`/`_far`).
- **Lighting**: `Sun_GoldenHour`, plus `Fill_DesertBounce`, which is light-linked to the building
  only. The lantern and dome-interior lights are in the Observatory hierarchy.
- **Cameras**: `CAM_01_Establishing`, `CAM_02_Approach`, `CAM_03_Gate`.
- World: `W_PaintedSky`. Compositor: `Grade_IllustratedPlate`. View layers: the beauty layer and `Ink`.

Units are metres. The door faces -Y (south). The building stands at z = 24 m on its plateau.
