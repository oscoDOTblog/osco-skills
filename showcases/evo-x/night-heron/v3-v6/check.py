"""Swings every hinge, both lids, the suspension and the steering of a finished car and lists what touches: python check.py out/v4-near.glb [steps]"""
import json, struct, sys
import numpy as np
import bpy  # before mathutils
from mathutils.bvhtree import BVHTree
KIND = {5121: "u1", 5123: "u2", 5125: "u4", 5126: "f4"}; WIDTH = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)
OPEN = dict(NODE_Door_FL=("y", -58), NODE_Door_FR=("y", 58), NODE_Door_RL=("y", -58), NODE_Door_RR=("y", 58), NODE_Hood=("x", -54), NODE_Trunk=("x", 64), NODE_Glovebox=("x", -48), NODE_Armrest=("x", -65))
def turn(ax, deg): c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg)); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]] if ax == "x" else [[c, 0, s], [0, 1, 0], [-s, 0, c]])
def load(path):
    """Parts of the car: (moving group, own name, corners relative to the group, triangles) and where each group turns."""
    b = open(path, "rb").read(); n = struct.unpack_from("<I", b, 12)[0]; j = json.loads(b[20:20 + n]); d = b[28 + n:]; parts, pivot = [], {}
    def read(i): a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]; t = np.dtype(KIND[a["componentType"]]); w = WIDTH[a["type"]]; return np.frombuffer(d, t, a["count"] * w, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, w)
    def walk(i, M, at, group):
        q = j["nodes"][i]; name = q["name"]; x, y, z, w = q.get("rotation", (0, 0, 0, 1)); L = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]); at = at + M @ np.array(q.get("translation", (0, 0, 0)), float); M = M @ L
        if name in OPEN or name.startswith(("NODE_Steer_F", "NODE_Hub")): group = name; pivot[name] = at
        if "mesh" in q:
            for p in j["meshes"][q["mesh"]]["primitives"]: parts.append((group, name + "/" + j["materials"][p["material"]]["name"], read(p["attributes"]["POSITION"]) @ M.T + at - pivot.get(group, 0), read(p["indices"]).reshape(-1, 3).astype(int)))
        for c in q.get("children", ()): walk(c, M, at, group)
    for r in j["scenes"][0]["nodes"]: walk(r, np.eye(3), np.zeros(3), "car")
    return parts, pivot
def tree(P, T): return BVHTree.FromPolygons(P.tolist(), T.tolist())
def run(path, steps=24, log=print):
    parts, pivot = load(path); still = {g: [(n, tree(P + pivot.get(g, 0), T)) for h, n, P, T in parts if h == g] for g in {p[0] for p in parts}}; bad = {}; tests = 0
    def hit(what, a, b, where):
        nonlocal tests
        for n, t in a:
            for m, u in b:
                tests += 1; k = t.overlap(u)
                if k: bad.setdefault((what, n, m), []).append((where, len(k)))
    def posed(g, f, lift=0., deg=0.):
        R = turn(OPEN[g][0], OPEN[g][1] * f) if g in OPEN else turn("y", deg); return [(n, tree(P @ R.T + pivot[g] + [0, lift, 0], T)) for h, n, P, T in parts if h == g]
    fixed = [x for g in still if g not in OPEN and not g.startswith(("NODE_Steer", "NODE_Hub")) for x in still[g]]; have = [g for g in OPEN if g in still]
    for g in have:
        for i in range(steps + 1): p = posed(g, i / steps); hit(g, p, fixed, round(i / steps, 2)); [hit(g, p, still[o], round(i / steps, 2)) for o in have if o != g]
    for s in "LR":                                                           # neighbouring doors in every mix of positions, and the open hood against the front doors
        for a, b in ((f"NODE_Door_F{s}", f"NODE_Door_R{s}"), ("NODE_Hood", f"NODE_Door_F{s}"), ("NODE_Trunk", f"NODE_Door_R{s}")):
            if a in still and b in still: A = [posed(a, i / 8) for i in range(9)]; B = [posed(b, i / 8) for i in range(9)]; [hit("pair", x, y, (i / 8, k / 8)) for i, x in enumerate(A) for k, y in enumerate(B)]
    body = fixed + [x for g in have for x in still[g]]
    for g in [g for g in still if g.startswith(("NODE_Steer", "NODE_Hub"))]:
        for lift in np.linspace(0, -.034, 3):
            for deg in range(-30, 31, 2) if "Steer" in g else (0,): hit(g, posed(g, 0, lift, deg), body, (round(float(lift), 3), deg))
    log(path.split("/")[-1], tests, "tests,", len(bad), "contacts"); [log("  ", k, len(v), "poses, first", v[0], "worst", max(q[1] for q in v)) for k, v in sorted(bad.items(), key=lambda q: -max(w[1] for w in q[1]))[:40]]; return bad
if __name__ == "__main__": a = sys.argv[1:]; n = int(a.pop()) if a[-1].isdigit() else 24; sys.exit(1 if any([run(p, n) for p in a]) else 0)
