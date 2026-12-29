#!/usr/bin/env bash
# Render the preview angles one at a time, each in its own Blender process under a hard
# memory cap: if a render ever outgrows the cap, only that Blender is stopped, not the desktop.
#   scripts/render_all.sh                        all three angles
#   scripts/render_all.sh 02                     one angle
#   CAP=6G scripts/render_all.sh 02 -- --samples 48     extra args go to render_previews.py
set -euo pipefail
cd "$(dirname "$0")/.."
CAP="${CAP:-6G}"
cams=()
while [ $# -gt 0 ] && [ "$1" != "--" ]; do cams+=("$1"); shift; done
if [ "${1:-}" = "--" ]; then shift; fi
if [ ${#cams[@]} -eq 0 ]; then cams=(01 02 03); fi
for c in "${cams[@]}"; do
  echo "== camera $c (cap $CAP) =="
  systemd-run --user --wait --pipe --collect --same-dir -p MemoryMax="$CAP" -p MemorySwapMax=0 \
    blender -b observatory.blend -P scripts/render_previews.py -- --cam "$c" "$@" 2>&1 \
    | grep -E "^(saved|wrote)|Memory peak|runtime|result:|rror|Traceback|--cam" || true
done
