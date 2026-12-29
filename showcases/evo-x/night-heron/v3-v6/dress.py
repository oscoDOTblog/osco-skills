"""Paints a built car: python dress.py v4-near. Writes the pictures of both finishes and a copy of the car that wears each."""
import json, os, sys
import cv2
HERE = os.path.dirname(os.path.abspath(__file__)); sys.dont_write_bytecode = True; sys.path[:0] = [HERE, HERE + "/../../../../skills/xr-art/wrap-xr-liveries/scripts"]
import wrap
O = HERE + "/out"; SIZE = dict(near=2048, mid=1024, far=512)
LOOK = dict(trim=(.45, .35), soft=(.86, 0.), metal=(.30, .85), pane=(.06, 0.))                         # roughness, metalness
def swatches(tag, finish, size):
    """Small squares of white in unused corners. Tires, trim and metal point at them and bring their own color."""
    f = f"{O}/{tag}-swatch.json"
    if not os.path.exists(f): return
    for part in ("base", "orm", "normal"):
        im = cv2.imread(f"{O}/{tag}-{finish}_{part}.png")
        for name, (x, y, e) in json.load(open(f)).items(): r, m = LOOK[name]; a, b, c = (round(v * size) for v in (x, y, e)); im[b:b + c, a:a + c] = dict(base=(255, 255, 255), orm=(round(m * 255), round(r * 255), 255), normal=(255, 128, 128))[part]
        cv2.imwrite(f"{O}/{tag}-{finish}_{part}.png", im)
for tag in sys.argv[1:]:
    size = SIZE[tag.split("-")[1]]
    for finish in ("heron", "silver"):
        wrap.CACHE.clear(); wrap.paint(f"{O}/{tag}-paint.glb", f"{O}/{tag}-{finish}", [f"{O}/details.json", f"{O}/{finish}.json"], size=size, shade=f"{O}/{tag}-shade.png"); swatches(tag, finish, size); wrap.apply(f"{O}/{tag}.glb", f"{O}/{tag}-{finish}", f"{O}/{tag}-{finish}.glb")
