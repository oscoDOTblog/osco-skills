#!/bin/sh
# Rebuilds Night Heron V2 from its formulas, about two minutes. Run from the repository root. Results land in night-heron/out.
set -e
R=showcases/evo-x/night-heron; WRAP=skills/xr-art/wrap-xr-liveries/scripts/wrap.py; PY=${PYTHON:-python3}
$PY $R/shape.py
$PY $R/build.py
$PY $R/details.py
for finish in silver heron; do
  $PY $WRAP paint $R/out/paint.glb $R/out/$finish $R/out/details.json $R/out/$finish.json shade=$R/out/shade.png
  $PY $WRAP apply $R/out/sedan.glb $R/out/$finish $R/out/car-$finish.glb
done
