"""What is painted on V3 to V6: black panels, seams and badges on every finish, then the two finishes. raise is height in millimetres."""
import json, math, os
import art
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = HERE + "/out"; os.makedirs(OUT, exist_ok=True)
INK, S, L = "#07080b", ["left", "right"], []
BODY = ["body", "door_FL", "door_FR", "door_RL", "door_RR", "hood", "trunk", "wing"]
def add(type, on, **k): L.append(dict(type=type, on=on, over=k.pop("over", 1), **k))
gap = dict(color=INK, width=.0065, rough=.85, **{"raise": -4}); black = dict(color="#090a0d", rough=.16)
# --- sides, minus is the front
add("shape", S, points=[[-.805, .896], [-.395, 1.200], [-.295, 1.234], [.040, 1.245], [.62, 1.232], [.812, 1.200], [.900, 1.196], [.985, 1.156], [1.385, .958], [1.050, .922], [.055, .904]], round=.03, **black)      # one dark band around the side windows
add("line", S, points=[[-1.98, .52], [-1.90, .515], [-1.835, .56]], round=.02, **gap); add("line", S, points=[[1.80, .50], [1.90, .50], [2.10, .555]], round=.02, **gap)
add("disc", S, at=[1.62, .868], r=.058, **{k: gap[k] for k in ("color", "rough", "raise")}); add("disc", S, at=[1.62, .868], r=.052, color="#14161b", rough=.35, **{"raise": 0})                                                       # fuel flap
for x in (-1.60, 1.12): add("shape", S, points=[[x - .035, .738], [x + .035, .738], [x + .030, .748], [x - .030, .748]], color="#f5a637", rough=.2)
for i in range(4): add("disc", S, at=[-1.42 + .36 * math.cos(math.radians(60 + 20 * i)) * 1.42, .325 + .43 * math.sin(math.radians(60 + 20 * i))], r=.0075, color="#8d939c", rough=.3, metal=.8, **{"raise": 2})      # flare bolts
# --- top, front is up
for s in (1, -1): add("line", "top", points=[[s * .545, .36], [s * .560, -.98]], color=INK, width=.010, rough=.8, **{"raise": -4})
add("shape", "top", points=[[-.60, .345], [.60, .345], [.575, .200], [-.575, .200]], round=.05, **black)                                                                                                            # dark brow over the screen
# --- front and rear: dark masks that join the lamps
add("shape", "front", points=[[-.835, .672], [-.40, .600], [.40, .600], [.835, .672], [.835, .560], [.40, .5475], [-.40, .5475], [-.835, .560]], round=.02, **black)
for s in (1, -1): add("line", "front", points=[[s * .60, .200], [s * .62, .165]], **gap)
add("shape", "rear", points=[[-.80, .705], [.80, .705], [.80, .812], [-.80, .812]], round=.02, **black)
add("shape", "rear", points=[[-.20, .485], [.20, .485], [.185, .592], [-.185, .592]], round=.02, color="#0b0c10", rough=.6, **{"raise": -5})
add("shape", "rear", points=[[-.160, .500], [.160, .500], [.160, .576], [-.160, .576]], round=.008, color="#eef0ee", outline=INK, width=.005, rough=.5, **{"raise": 2}); add("text", "rear", at=[0, .538], text="WBMN 27", font="Fira Sans", bold=True, height=.040, color="#14202b", rough=.5)
json.dump(dict(parts=BODY, layers=L), open(OUT + "/details.json", "w"), indent=0)
# ================================================================ finishes
silver = [dict(type="fill", color="#c3c8cf", rough=.24, metal=.35), dict(type="fill", parts=["wing", "mirror"], color="#101217", rough=.22, metal=.1), dict(type="shape", on="top", points=[[[-.300, 2.30], [-.255, 2.30], [-.255, -2.3], [-.300, -2.3]], [[.255, 2.30], [.300, 2.30], [.300, -2.3], [.255, -2.3]]], color="#101217", rough=.24),
          dict(type="shape", on=S, points=[[-2.4, .262], [2.4, .262], [2.4, .238], [-2.4, .238]], color="#127f86", rough=.24, metal=.3), dict(type="text", on="rear", at=[0, .872], text="NIGHT HERON", font="Archivo Black", height=.040, slant=14, color="#101217")]
json.dump(dict(layers=silver), open(OUT + "/silver.json", "w"))
IV, AM = "#f3efe2", "#f5a637"
def picture(on, name, b, **k): return dict(type="image", on=on, file=name + ".png", at=[(b[0] + b[1]) / 2, (b[2] + b[3]) / 2], width=b[1] - b[0], rough=.26, **k)
def livery():
    b = dict(side=art.side(), top=art.top(), rear=art.water("rear", False), front=art.water("front", True))
    return [dict(type="fade", axis="y", **{"from": .30, "to": .92}, color="#0d6a72", color2="#060a0e", rough=.20, metal=.35, flake=.03), dict(type="fill", parts=["wing"], color="#0a0f14", rough=.22, metal=.3, flake=.03), dict(type="fill", parts=["mirror"], color="#17a09f", rough=.22, metal=.35, flake=.03),
        picture("rear", "rear", b["rear"]), picture("front", "front", b["front"]), picture("top", "top", b["top"]), picture(S, "side", b["side"]),
        dict(type="text", on="top", at=[0, -.66], text="27", font="Anton", height=.40, slant=8, color=IV), dict(type="text", on="top", at=[0, .272], text="NIGHT HERON", font="Archivo Black", height=.062, slant=14, turn=180, color=IV, over=2),
        dict(type="text", on=S, at=[-1.42, .858], text="27", font="Anton", height=.070, slant=10, color=IV),
        dict(type="text", on=S, at=[.40, .262], text="NIGHT HERON", font="Archivo Black", height=.052, slant=14, color=IV, outline="#05080d", width=.006),
        dict(type="text", on="rear", at=[0, .872], text="NIGHT HERON", font="Archivo Black", height=.040, slant=14, color=IV), dict(type="text", on="front", at=[.60, .205], text="27", font="Anton", height=.060, slant=8, color=IV)]
json.dump(dict(layers=livery()), open(OUT + "/heron.json", "w"), indent=1, ensure_ascii=False)
