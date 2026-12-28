"""The detailed model and the baked GLB side by side, in the size a headset shows them, with the difference in numbers.

    blender -b --factory-startup --python-exit-code 1 -P scripts/compare_hero.py -- helmet.blend out/helmet/helmet.glb out/helmet/compare [views=30:12,200:15,320:-10] [samples=48]

Every level is shown at the distance where it takes over (lodDistances in the GLB, distances= to override), at ppd= pixels per degree (25).
sheet.png: one row per level; for every view the source, the GLB and the difference (blue = GLB darker, red = brighter, full colour = one stop).
numbers.json and the console: stops = log2(GLB / source) of the mean light, dark and bright = the same for the 10th and 90th percentile, red and blue = colour against green, detail = strength of fine structure, outline = share of the outline that agrees.

The idea and the measures come from tools/compare.py in RallyBench, https://github.com/matthewthedude/rallybench (Copyright (c) 2026 @matthewabides, MIT licence)."""
import json, math, os, re, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import bpy
import numpy as np
import kit as K
from glb import png

ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
O = dict(views="30:12,200:15,320:-10", samples="48", ppd="25", distances="", ev="0", max="900"); O.update(a.split("=", 1) for a in ARGV if "=" in a); SRC, GLB, OUT = map(os.path.abspath, [a for a in ARGV if "=" not in a])
VIEWS = [tuple(float(x) for x in v.split(":")) for v in O["views"].split(",")]; LUM = np.array([.2126, .7152, .0722], np.float32); os.makedirs(OUT, exist_ok=True)


def distances():
    if O["distances"]: return [float(x) for x in O["distances"].split(",")]
    d = open(GLB, "rb").read(); j = json.loads(d[20:20 + struct.unpack("<I", d[12:16])[0]]); L = next((n["extras"]["lodDistances"] for n in j["nodes"] if "lodDistances" in n.get("extras", {})), [0]); r = json.load(open(os.path.join(os.path.dirname(GLB), "report.json"))) if os.path.exists(os.path.join(os.path.dirname(GLB), "report.json")) else {}; L[0] = float(r.get("settings", {}).get("distances", "0.5").split(",")[0]); return L


def open_model(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if path.lower().endswith(".blend"): bpy.ops.wm.open_mainfile(filepath=path)
    else: bpy.ops.import_scene.gltf(filepath=path)
    for o in list(bpy.context.scene.objects):
        if o.type in ("LIGHT", "CAMERA"): bpy.data.objects.remove(o)
        elif o.name.startswith("COL_"): o.hide_render = True


def shoot(center, radius, dist):
    """One linear picture per view. The camera stands dist metres in front of the surface."""
    out = []
    for i, (a, e) in enumerate(VIEWS):
        d = dist + radius; fov = 2 * math.degrees(math.asin(min(.95, radius * 1.04 / d))); n = int(np.clip(round(fov * float(O["ppd"]) / 4) * 4, 16, int(O["max"]))); q = (math.sin(math.radians(a)) * math.cos(math.radians(e)), math.cos(math.radians(a)) * math.cos(math.radians(e)), math.sin(math.radians(e)))
        K.camera("CAM", [c + v * d for c, v in zip(center, q)], tuple(center), hfov=fov); f = os.path.join(OUT, "tmp.exr"); K.render(f, n, n, max(int(O["samples"]), int(O["samples"]) * 300 // n), transparent=True, raw=True); out.append(K.read_exr(f)[::-1].copy()); os.remove(f)
    return out


def blur(a, n): k = 2 * n + 1; p = np.pad(a, ((n + 1, n), (n + 1, n)), "edge").astype(np.float64).cumsum(0).cumsum(1); return (p[k:, k:] - p[:-k, k:] - p[k:, :-k] + p[:-k, :-k]) / k ** 2
def look(a): x = np.maximum(a[..., :3] + (1 - a[..., 3:]) * .10, 0) * 2.0 ** float(O["ev"]); x = np.clip((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0, 1); return np.where(x < .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)


def measure(a, b):
    m, n = a[..., 3] > .5, b[..., 3] > .5; k = m & n; L, G = a[..., :3] @ LUM, b[..., :3] @ LUM; lg = lambda x, y: float(np.log2(max(y, 1e-5) / max(x, 1e-5))); A, B = a[k][:, :3].mean(0), b[k][:, :3].mean(0); p, q = np.percentile(L[k], (10, 90)), np.percentile(G[k], (10, 90)); fine = lambda x: float((np.abs(x - blur(x, 1)) / (blur(x, 3) + 1e-3))[k].mean())
    s = np.clip(np.log2((blur(G, 1) + 2e-3) / (blur(L, 1) + 2e-3)), -1, 1)[..., None] * (m | n)[..., None]; diff = np.where(s < 0, 1 + s * np.array([.9, .6, .1]), 1 - s * np.array([.1, .6, .9])) * .92
    return dict(stops=lg(A @ LUM, B @ LUM), dark=lg(p[0], q[0]), bright=lg(p[1], q[1]), red=float((B[0] / B[1]) / (A[0] / A[1])), blue=float((B[2] / B[1]) / (A[2] / A[1])), detail=fine(G) / max(fine(L), 1e-6), outline=float(k.sum() / (m | n).sum())), diff


D = distances(); open_model(SRC); lo, hi = K.bounds(); C, R = (lo + hi) / 2, float(np.linalg.norm(hi - lo) / 2) * .92; K.studio(2 * R, C); ref = [shoot(C, R, d) for d in D]; open_model(GLB); K.studio(2 * R, C); rows, numbers = [], []; levels = {}
for o in bpy.context.scene.objects:
    m = re.search(r"_LOD(\d+)$", o.name.split(".")[0])
    if m and o.type == "MESH": levels.setdefault(int(m.group(1)), []).append(o)
for l, d in enumerate(D):
    for k, L in levels.items(): [setattr(o, "hide_render", k != l) for o in L]
    got = shoot(C, R, d); tiles = []
    for v, a, b in zip(VIEWS, ref[l], got): q, diff = measure(a, b); numbers.append(dict(level=l, distance=d, view=list(v), pixels=a.shape[0], **{k: round(x, 3) for k, x in q.items()})); tiles += [look(a), look(b), diff]
    n = 300; rows.append(np.concatenate([np.pad(t[(np.arange(n) * t.shape[0] // n)][:, (np.arange(n) * t.shape[1] // n)], ((2, 2), (2, 2 if i % 3 < 2 else 14), (0, 0)), constant_values=.08) for i, t in enumerate(tiles)], 1))
open(os.path.join(OUT, "sheet.png"), "wb").write(png(np.concatenate(rows).astype(np.float32))); json.dump(numbers, open(os.path.join(OUT, "numbers.json"), "w"), indent=1); keys = ("stops", "dark", "bright", "red", "blue", "detail", "outline")
print("level  from m  view       px  " + "  ".join(k.rjust(7) for k in keys)); [print(f"{q['level']:5d}  {q['distance']:6.2f}  {q['view'][0]:4.0f}:{q['view'][1]:<4.0f}  {q['pixels']:4d}  " + "  ".join(f"{q[k]:7.3f}" for k in keys)) for q in numbers]
bad = [q for q in numbers if abs(q["stops"]) > .15 or q["outline"] < .97 or not .8 < q["detail"] < 1.35 or max(abs(q["red"] - 1), abs(q["blue"] - 1)) > .06]; print(f"{len(numbers) - len(bad)} of {len(numbers)} pictures within .15 stops, 6 % colour, 97 % outline and .8 to 1.35 detail. Look at sheet.png as well.")
