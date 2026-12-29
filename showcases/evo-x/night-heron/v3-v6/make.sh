#!/bin/sh
# Rebuilds Night Heron V3 to V6 from formulas, about ten minutes on two cores. Run from the repository root. Results land in v3-v6/out.
set -e
R=showcases/evo-x/night-heron/v3-v6; PY=${PYTHON:-python3}
$PY $R/form.py
$PY $R/paintwork.py
for v in v3 v4 v5 v6; do $PY $R/car.py $v; done
CARS="v3-near v4-near v5-near v5-mid v5-far v6-near v6-mid v6-far"
$PY $R/dress.py $CARS
for c in v4-near v6-near v6-mid v6-far; do $PY $R/check.py $R/out/$c.glb 90; done
