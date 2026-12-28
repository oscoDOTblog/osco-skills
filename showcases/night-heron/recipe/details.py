"""What is painted on the V2 car, above every livery. raise = height in millimetres, minus is sunk in."""
import json, math, os
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = HERE + "/out"; ART = "../../../../skills/xr-art/wrap-xr-liveries/assets/example/"      # seen from out/
os.makedirs(OUT, exist_ok=True)
INK, GLASS, SEAL, SHINE = "#07080b", "#0e1622", "#06070a", "#2c4358"; S = ["left", "right"]; L = []
def add(type, on, **k): L.append(dict(type=type, on=on, over=k.pop("over", 1), **k))
gap = dict(color=INK, width=.0085, rough=.85, **{"raise": -4})
g = dict(color=GLASS, rough=.06, outline=SEAL, width=.020, round=.03, **{"raise": -6})
R, F, B = .335, -1.40, 1.34; arc = lambda c, r, a0, a1, n=10: [[c + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), R + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))] for i in range(n + 1)]
# --- sides: x along the car, minus towards the front
add("shape", S, points=[[[-.815, .902], [-.375, 1.232], [-.30, 1.262], [.055, 1.282], [.055, .912]], [[.135, .914], [.135, 1.284], [.62, 1.270], [.80, 1.245], [.985, .928]], [[1.045, .930], [.880, 1.225], [.96, 1.190], [1.395, .958]]], **g)
for q in ([[-.62, .915], [-.40, 1.10], [-.30, 1.10], [-.50, .915]], [[.33, .925], [.52, 1.268], [.60, 1.266], [.41, .925]], [[.45, .925], [.64, 1.262], [.665, 1.260], [.475, .925]]): add("shape", S, points=q, color=SHINE, rough=.06, opacity=.7)
for x in (-.13, .60): add("shape", S, points=[[x, .915], [x + .03, 1.12], [x + .045, 1.20], [x + .15, 1.20], [x + .165, 1.12], [x + .21, .915]], round=.03, color="#05070b", rough=.06, opacity=.85)      # seat backs behind the glass
add("line", S, points=[[[-.835, .885], [-.845, .70], [-.80, .52], [-.775, .30], [-.74, .215], [.095, .215], [.095, 1.30]], [[.095, .215], [.755, .215], [.80, .34], [.895, .60], [1.00, .76], [1.03, .905]], [[-.835, .885], [-.38, 1.262], [-.28, 1.295], [.095, 1.315], [.62, 1.302], [.83, 1.275], [1.03, .905]]], round=.05, **gap)
for x in (-.105, .775): add("shape", S, points=[[x - .095, .802], [x + .095, .810], [x + .095, .832], [x - .095, .824]], round=.010, color="#15171d", outline=INK, width=.006, rough=.3, **{"raise": 5})
add("line", S, points=[[-2.02, .55], [-1.915, .545]], **gap); add("line", S, points=[[1.868, .52], [2.12, .56]], **gap)
add("disc", S, at=[1.50, .835], r=.062, **{k: gap[k] for k in ("color", "rough", "raise")}); add("disc", S, at=[1.50, .835], r=.054, color="#1b1e26", rough=.4, **{"raise": 0})
# --- top: front is up
add("shape", "top", points=[[-.650, .900], [.650, .900], [.530, .365], [-.530, .365]], **{**g, "round": .06, "width": .026})
add("shape", "top", points=[[-.590, -1.665], [.590, -1.665], [.500, -1.005], [-.500, -1.005]], **{**g, "round": .07, "width": .026})
for q in ([[-.24, .885], [-.05, .885], [.07, .38], [-.09, .38]], [[.0, .885], [.03, .885], [.14, .38], [.115, .38]], [[.10, -1.64], [.25, -1.64], [.14, -1.03], [.01, -1.03]]): add("shape", "top", points=q, color=SHINE, rough=.06, opacity=.55)
add("line", "top", points=[[[-.735, .985], [-.715, 1.30], [-.665, 1.72], [-.60, 2.00], [.60, 2.00], [.665, 1.72], [.715, 1.30], [.735, .985]], [[-.655, -1.79], [-.665, -2.13]], [[.655, -1.79], [.665, -2.13]], [[-.655, -1.79], [.655, -1.79]]], round=.05, **gap)
add("line", "top", points=[[[-.535, .34], [-.585, -.98]], [[.535, .34], [.585, -.98]]], color=INK, width=.014, rough=.8, **{"raise": -4})
for s in (-1, 1): add("line", "top", points=[[s * .30, .955], [s * .02, .940]], color="#0a0b0f", width=.013, rough=.8); add("disc", "top", at=[s * .47, 1.90], r=.013, color="#8d939c", rough=.3, **{"raise": 3})
# --- front and rear
for s in (1, -1):
    add("line", "front", points=[[s * .84, .500], [s * .60, .498], [s * .53, .525], [s * .53, .555]], round=.02, **gap)
    add("line", "rear", points=[[s * .84, .585], [s * .55, .585], [s * .49, .555], [s * .49, .50], [0, .50]], round=.03, **gap)
add("shape", "rear", points=[[-.20, .545], [.20, .545], [.185, .655], [-.185, .655]], round=.02, color="#0b0c10", rough=.6, **{"raise": -6})
add("shape", "rear", points=[[-.160, .562], [.160, .562], [.160, .638], [-.160, .638]], round=.008, color="#eef0ee", outline=INK, width=.005, rough=.5, **{"raise": 2})
add("text", "rear", at=[0, .600], text="WBMN 27", font="Fira Sans", bold=True, height=.040, color="#14202b", rough=.5)
json.dump(dict(parts=["body"], layers=L), open(OUT + "/details.json", "w"), indent=0)
json.dump(dict(layers=[dict(type="fill", color="#c6cbd1", rough=.26, metal=.25)]), open(OUT + "/silver.json", "w"))
J = [dict(type="fade", axis="y", **{"from": .24, "to": .84}, color="#108088", color2="#06090d", rough=.22, metal=.35, flake=.03), dict(type="fill", parts=["wing"], color="#0a0f14", rough=.24, metal=.35, flake=.03), dict(type="fill", parts=["mirror"], color="#17a09f", rough=.24, metal=.35, flake=.03),
     dict(type="image", on=S, file=ART + "heron.png", at=[.565, .545], width=3.30, rough=.28),
     dict(type="text", on=S, at=[-.545, .255], text="NIGHT HERON", font="Archivo Black", height=.046, slant=14, color="#f3efe2"),
     dict(type="shape", on="top", points=[[-.262, 1.98], [-.236, 1.98], [-.236, 1.02], [-.262, 1.02]], color="#f5a637"), dict(type="shape", on="top", points=[[.236, 1.98], [.262, 1.98], [.262, 1.02], [.236, 1.02]], color="#f5a637"),
     dict(type="image", on="top", file=ART + "emblem.png", at=[0, 1.52], width=.36, rough=.3),
     dict(type="text", on="top", at=[0, -.36], text="27", font="Anton", height=.56, slant=8, color="#f3efe2"), dict(type="line", on="top", points=[[-.34, .20], [.34, .20]], color="#f5a637", width=.020), dict(type="line", on="top", points=[[-.34, -.92], [.34, -.92]], color="#f5a637", width=.020),
     dict(type="text", on="rear", at=[0, .865], text="NIGHT HERON", font="Archivo Black", height=.044, slant=14, color="#f3efe2")]
json.dump(dict(layers=J), open(OUT + "/heron.json", "w"), indent=1)
