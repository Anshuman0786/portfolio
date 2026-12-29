#!/usr/bin/env bash
# Blender scene -> the website's 3D assets.
#   1. export_web.py writes the raw GLB and scatter.json to 3d/observatory/export/ (under the memory cap)
#   2. meshopt-compresses the GLB into public/media/3d/ (the only 3D files that are deployed)
# Twice: the full copy for the wide film and a lighter one (observatory-lite.glb) for phones.
# The .blend, its backups and the renders never go near public/.
set -euo pipefail
cd "$(dirname "$0")/.."
CAP="${CAP:-6G}"
DEST=../../public/media/3d
mkdir -p export "$DEST"
for variant in "" "--lite"; do
  name="observatory${variant:+-lite}"
  systemd-run --user --wait --pipe --collect --same-dir -p MemoryMax="$CAP" -p MemorySwapMax=0 \
    blender -b observatory.blend -P scripts/export_web.py -- $variant 2>&1 | grep -E "^WEB (building|Terrain|wrote)|Memory peak|result:|rror|Traceback" || true
  npx --yes @gltf-transform/cli@4 meshopt "export/$name.glb" "$DEST/$name.glb" --level medium 2>&1 | grep -E "→|rror" || true
done
cp export/scatter.json "$DEST/scatter.json"
ls -l "$DEST"
