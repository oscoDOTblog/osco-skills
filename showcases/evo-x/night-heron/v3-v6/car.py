"""Puts the car together: python car.py v3 | v4 | v5 | v6. Writes out/<version>-<level>.glb, its paint file and soft shadows."""
import json, os, pickle, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); ART = HERE + "/../../../../skills/xr-art/"; sys.dont_write_bytecode = True; sys.path[:0] = [HERE, HERE + "/..", ART + "build-xr-hero-assets/scripts", ART + "wrap-xr-liveries/scripts"]
import numpy as np, cv2
import form as F, skins as S, parts as Q
from skins import Trim, simplify, lin
from glb import Glb
import wrap
from trimesh import Trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector
O = F.OUT; AXF, AXR, R, TRACK = F.AXF, F.AXR, F.R, F.TRACK; f4 = lambda q: np.asarray(q, np.float32)
LINING, EDGE = "#1a1c21", "#0e0f13"
HINGE = dict(door_FL=(.852, .60, .838), door_FR=(-.852, .60, .838), door_RL=(.846, .60, -.102), door_RR=(-.846, .60, -.102), hood=(0, .866, 1.050), trunk=(0, .934, -1.851), NODE_Glovebox=(.385, .531, .411), NODE_Armrest=(0, .497, -.318),
             NODE_Shifter=(0, .470, .235), NODE_Speed=(Q.DX + .078, .882, 0), NODE_Tach=(Q.DX - .078, .882, 0), NODE_Clutch=(Q.DX + .145, .565, .70), NODE_Brake=(Q.DX + .012, .565, .70), NODE_Throttle=(Q.DX - .125, .565, .70))
WHEEL = (Q.DX, .862, .232); TILT = np.radians(18.5)                             # steering wheel centre, column angle
MOVES = ["door_FL", "door_FR", "door_RL", "door_RR", "hood", "trunk"]
MAT = dict(trim=(.35, .45), soft=(0., .86), metal=(.85, .30))                   # metalness, roughness
# triangles per panel, by level: body, opening, front door, rear door, hood, trunk, wing, mirrors, glass error
SIZE = dict(v3=[(15000, 5200, 1500, 1700, 2200, 1500, 900, 900, .0009)], v4=[(15000, 5200, 1500, 1700, 2200, 1500, 900, 900, .0009)],
            v5=[(9000, 2800, 900, 1000, 1300, 900, 520, 420, .0013), (4800, 1500, 480, 560, 700, 480, 260, 200, .0026), (2700, 800, 260, 300, 380, 260, 150, 100, .0055)])
SIZE["v6"] = SIZE["v5"]

def pieces():
    f = O + "/pieces.pkl"
    if not os.path.exists(f) or os.path.getmtime(f) < os.path.getmtime(O + "/body.npz"): pickle.dump(S.pieces(), open(f, "wb"))
    return pickle.load(open(f, "rb"))
def side(p): return np.minimum(np.abs(S.out_of(("DOOR_F", 0), p)), np.abs(S.out_of(("DOOR_R", 0), p))) < .02
def halves(m): return {n: S.cut(m, lambda q, s=s: s * q[:, 0]) for n, s in (("L", 1), ("R", -1))}

def shadows(P, N, blockers, rays=40, reach=.9, seed=3):
    """Share of the sky each point can see, worked out by tracing rays. 1 is open, 0 is enclosed."""
    r = np.random.default_rng(seed); i = np.arange(rays) + .5; z = np.sqrt(1 - i / rays); a = np.pi * (1 + 5 ** .5) * i; D = np.stack([np.cos(a) * np.sqrt(1 - z * z), np.sin(a) * np.sqrt(1 - z * z), z], 1)
    h = np.where(np.abs(N[:, :1]) < .9, [[1., 0, 0]], [[0, 1., 0]]); u = np.cross(N, h); u /= np.linalg.norm(u, axis=1, keepdims=True) + 1e-12; v = np.cross(N, u); out = np.zeros(len(P))
    for s in range(0, len(P), 30000):
        q = slice(s, s + 30000); n = len(P[q]); t = r.uniform(0, 2 * np.pi, (n, 1)); U = u[q] * np.cos(t) + v[q] * np.sin(t); W = np.cross(N[q], U); d = (D[None, :, :1] * U[:, None] + D[None, :, 1:2] * W[:, None] + D[None, :, 2:] * N[q][:, None]).reshape(-1, 3); o = np.repeat(P[q] + N[q] * .004, rays, 0)
        idx = np.full(len(o), np.inf); loc, ray, _ = blockers.intersects_location(o, d, multiple_hits=False); idx[ray] = np.linalg.norm(loc - o[ray], axis=1); out[q] = np.clip(idx / reach, 0, 1).reshape(n, rays).mean(1) ** 1.0
    return out
def scene(tris, ground=True):
    t = np.concatenate(tris + ([np.array([[[-9, 0, -9], [-9, 0, 9], [9, 0, 9]], [[-9, 0, -9], [9, 0, 9], [9, 0, -9]]], float)] if ground else [])); return RayMeshIntersector(Trimesh(t.reshape(-1, 3), np.arange(len(t) * 3).reshape(-1, 3), process=False))
def soup(k): return [np.concatenate(q.P).reshape(-1, 3, 3) for (n, m), q in k.items() if m != "glow" and q.P]

def build(version, lv, log=print):
    t0 = time.time(); tag = f"{version}-{('near', 'mid', 'far')[lv]}"; moving = version != "v3"; lean = Q.LEAN = version in ("v5", "v6"); Q.FINAL = version == "v6"; S.TAPER = .014 if Q.FINAL else .010; src = pieces(); z = SIZE[version][lv if len(SIZE[version]) > 1 else 0]; count = dict(body=z[0], hood=z[4], trunk=z[5], **{f"door_F{s}": z[2] for s in "LR"}, **{f"door_R{s}": z[3] for s in "LR"}); err = z[8]
    # ---------------------------------------------------------------- panels
    paint, K = {}, Q.Kit()                                                      # paint by part name, everything else by (node, material)
    for n, c in count.items():
        room = (.0008, .0018, .0075)[lv] if Q.FINAL else (0, .0014, .0032)[lv] if lean else 0; m = simplify(n, *src[n], c, err); m = paint[n] = S.snug(m, n, room, .020); tol = (.0055, .009, .016)[lv]; e = S.rims(m, S.seams(n), tol); g = S.rims(m, S.sills(n), tol) if n in S.PANES else np.zeros((0, 2), int); d = .046 if n == "body" and moving else .014 if n == "hood" else .026
        [K[n, "trim"].join(S.fold(m, q, d, EDGE, f)) for f, q in ((("y", e),) if n == "hood" else (("lid", e),) if n == "trunk" else (("door", e),) if n != "body" else (("x", e[side(m[0][e].mean(1))]), ("lid", e[~side(m[0][e].mean(1))])))]; K[n, "trim"].join(S.fold(m, g, .022, EDGE)) if len(g) else None
        if n != "body" and (lv < 2 or n in ("hood", "trunk")) : K[n, "soft"].join(S.lining(simplify(n + "_in", *m, max(120, c // 3) if n != "hood" else c // 2, .006 if n != "hood" else .0022), .007 if n == "hood" else .024, LINING, "y" if n == "hood" else "lid" if n == "trunk" else "door"))
    b = src["body"]; far = lambda q, ax: np.hypot(q[:, 2] - ax, q[:, 1] - R) - F.ARCH - .10; keep = lambda q: np.minimum.reduce([np.maximum(q[:, 1] - .765, np.minimum(far(q, AXF), far(q, AXR))), 1.99 - q[:, 2], q[:, 2] + 2.04, q[:, 1] - .262])
    if lv < 2: K["body", "soft"].join(S.lining(simplify("body_in", *S.cut(b, keep), (1500 if lean else 2600, 800)[lv], .005), .026, LINING))
    dark = lambda n, c: (lambda m: Trim().tri(m[0][m[2]], Q.BLACK, m[1][m[2]]))(simplify(n, *src[n], c, .003 if not lean else (.006, .015, .04)[lv]))
    K["body", "soft"].join(dark("body_dark", z[1])); K["hood", "soft"].join(dark("hood_dark", (500 if lean else 700, 220, 110)[lv])); K["trunk", "soft"].join(dark("trunk_dark", (160, 80, 40)[lv]))
    paint["wing"] = simplify("wing", *src["wing"], z[6], (.02 if lean else .003, .04, .08)[lv]); mir = halves(src["mirror"]); paint["mirror_L"], paint["mirror_R"] = (simplify("mirror", *mir[s], z[7] // 2, (.012 if lean else .003, .03, .08)[lv]) for s in "LR")
    glass = {n: [simplify("glass", *m, (130 if lean else 260, 70, 30)[lv] if n != "body" else (230 if lean else 420, 110, 46)[lv], (.0025, .008, .02)[lv]) for m in src[n + "_glass"]] for n in S.PANES}
    # ---------------------------------------------------------------- everything else
    for part in (Q.outside(lv), Q.cabin(lv, moving), Q.bay(lv) if moving else {}, Q.cargo(lv) if moving else {}):
        for k, v in part.items(): K[k].join(v)
    for s, a, z0 in ((1, "FL", AXF), (-1, "FR", AXF), (1, "RL", AXR), (-1, "RR", AXR)): K["hub_" + a, "trim"].join(Q.caliper(a[0] == "F", lv), (s * TRACK, R, z0), s < 0); moving and Q.spring(K, s, z0, lv)
    if lean:                                                                    # everything that never moves becomes one part, small controls only move up close
        still = {"cabin", "bay", "cargo"} | ({"NODE_Shifter", "NODE_Speed", "NODE_Tach", "NODE_Clutch", "NODE_Brake", "NODE_Throttle", "NODE_Glovebox", "NODE_Armrest"} if lv else set()); [K["body", m].join(K.pop((n, m))) for n, m in list(K) if n in still]
    if not moving:                                                              # V3: lamps and panels belong to the body
        for (n, m) in [k for k in K if k[0] in MOVES + ["NODE_Beams", "NODE_Tails"]]: K["body", m].join(K.pop((n, m)))
    # ---------------------------------------------------------------- soft shadows
    static = lambda n: n not in MOVES; world = {k: v for k, v in K.items() if k[0] != "NODE_SteeringWheel"}; skin = lambda names: [m[0][m[2]] for n, m in paint.items() if n in names]
    own = {n: [n] + (["wing"] if n == "trunk" else [f"mirror_{n[-1]}"] if n.startswith("door_F") else []) for n in MOVES}; everything = scene(soup(world) + skin(paint)); without = lambda gone: scene(soup({k: v for k, v in world.items() if k[0] not in gone}) + skin([n for n in paint if not any(n in own[g] for g in gone)]))
    inner = without(MOVES) if moving else everything; bay = without(["hood"]) if moving else everything; cargo = without(["trunk"]) if moving else everything; alone = {n: scene(soup({k: v for k, v in world.items() if k[0] == n}) + skin(own[n]), False) for n in MOVES} if moving else {}
    wk = Q.wheel(lv); whl = scene(soup(wk), False); half = lambda g, a, p: (lambda P, N: a + (1 - a) * shadows(P, N, g) ** p); out = {}
    for (n, m), v in K.items():
        if not v.P: continue
        if m == "glow": out[n, m] = v.out(); continue
        if n == "NODE_SteeringWheel":                                           # authored in its own space, lit where it sits
            B = basis(); g = half(everything, .42, .6); out[n, m] = v.out(lambda P, N: g(P @ B.T + WHEEL, N @ B.T)); continue
        f = half(alone[n], .45, .7) if n in alone else half(bay, .34, .6) if n == "bay" else half(cargo, .40, .6) if n == "cargo" else half(inner, .30, .7) if n == "body" else half(everything, .36, .55) if n == "cabin" or n.startswith("NODE_") else half(everything, .30, .8); out[n, m] = v.out(f)
    wheels = {}
    for (n, m), v in wk.items(): g = half(whl, .30, .8); wheels["L", m] = v.out(g); fl = Trim().join(v, flip=True); wheels["R", m] = fl.out(lambda P, N: g(P * [-1, 1, 1], N * [-1, 1, 1]))
    # ---------------------------------------------------------------- flat paint: five sides into one picture
    G = Glb(); pm = G.material(name="paint"); [G.node(n, mesh=G.mesh(n, [G.primitive(m[2], pm, POSITION=f4(m[0]), NORMAL=f4(m[1]))])) for n, m in paint.items()]; G.save(f"{O}/{tag}-raw.glb"); size = (2048, 1024, 512)[lv]; wrap.unwrap(f"{O}/{tag}-raw.glb", f"{O}/{tag}-paint.glb", size=size, gap=(6, 5, 4)[lv])
    j, blob = wrap.load(f"{O}/{tag}-paint.glb"); ps = {p["name"]: p for p in wrap.parts(j, blob, "paint")}; Z = min(size, 1024); pos, nor, part, _ = wrap.texels(list(ps.values()), Z); on = part >= 0; from scipy import ndimage
    a = np.ones((Z, Z), np.float32); a[on] = .16 + .84 * shadows(pos[on].astype(float), nor[on].astype(float), everything, 32, .8) ** .75; near = ndimage.distance_transform_edt(~on, return_distances=False, return_indices=True); a = cv2.GaussianBlur(a[near[0], near[1]], (0, 0), 1.1); cv2.imwrite(f"{O}/{tag}-shade.png", (a.clip(0, 1) * 255).astype(np.uint8))
    if lean:                                                                    # room for four small swatches: one picture then serves every solid surface
        busy = cv2.dilate(on.astype(np.uint8), np.ones((3, 3), np.uint8)); e = 28 * Z // 1024 if Z == 1024 else 20; spots = []; full = cv2.integral(busy)
        for y in range(0, Z - e, 4):
            for x in range(0, Z - e, 4):
                if len(spots) < 4 and full[y + e, x + e] - full[y, x + e] - full[y + e, x] + full[y, x] == 0: spots.append((x / Z, y / Z, e / Z)); cv2.rectangle(busy, (x, y), (x + e, y + e), 1, -1); full = cv2.integral(busy)
        assert len(spots) == 4, "no room for the swatches"; json.dump(dict(zip(("trim", "soft", "metal", "pane"), spots)), open(f"{O}/{tag}-swatch.json", "w"))
    log(tag, "paint", sum(len(p["T"]) for p in ps.values()), "other", sum(len(v[3]) for v in out.values()), "wheel", sum(len(v[3]) for k, v in wheels.items() if k[0] == "L"), f"{time.time() - t0:.0f}s"); pickle.dump((paint and {n: (p["P"], p["N"], p["T"], p["U"]) for n, p in ps.items()}, out, wheels, glass), open(f"{O}/{tag}.pkl", "wb")); return tag

def basis():
    """Steering wheel axes in the car: X to the driver's right, Y up the column towards the driver."""
    y = np.array([0, np.sin(TILT), -np.cos(TILT)]); x = np.array([-1., 0, 0]); return np.stack([x, y, np.cross(x, y)], 1)

def export(version, lv):
    tag = f"{version}-{('near', 'mid', 'far')[lv]}"; moving = version != "v3"; paint, out, wheels, glass = pickle.load(open(f"{O}/{tag}.pkl", "rb")); G = Glb(); G.j["extensionsUsed"] = ["KHR_materials_unlit"]
    pbr = lambda c, m, r: dict(baseColorFactor=[*c, 1], metallicFactor=m, roughnessFactor=r); mats = dict(paint=G.material(name="paint", pbrMetallicRoughness=pbr([.8] * 3, 0, .4)), **{n: G.material(name=n, pbrMetallicRoughness=pbr([1] * 3, *v)) for n, v in MAT.items()},
        glow=G.material(name="glow", pbrMetallicRoughness=pbr([1] * 3, 0, 1), extensions=dict(KHR_materials_unlit={})), glass=G.material(name="glass", alphaMode="BLEND", pbrMetallicRoughness=dict(baseColorFactor=[.035, .075, .095, .42], metallicFactor=0, roughnessFactor=.05)))
    car = G.node("night_heron"); at = lambda n: np.array(HINGE.get(n, (0, 0, 0)), float); nodes = {}
    label = lambda n: {"hood": "NODE_Hood", "trunk": "NODE_Trunk"}.get(n, "NODE_Door_" + n[-2:] if n.startswith("door_") else n)
    lean = version in ("v5", "v6"); sw = json.load(open(f"{O}/{tag}-swatch.json")) if lean else {}; mid = lambda m: [sw[m][0] + sw[m][2] / 2, sw[m][1] + sw[m][2] / 2]
    def solid(P, N, U, C, T): return G.primitive(T, mats["paint"], POSITION=f4(P), NORMAL=f4(N), TEXCOORD_0=f4(U), COLOR_0=((np.hstack([C, np.ones((len(C), 1))]).clip(0, 1) * 255 + .5).astype(np.uint8), True))
    def merged(name, off, own, glazing):                                        # V5: paint and all solid trim in one draw
        q = [(*paint[n][:2], paint[n][3], np.ones((len(paint[n][0]), 3)), paint[n][2]) for n in own]; q = [(P - off, N, U, C, T) for P, N, U, C, T in q]
        for m in ("trim", "soft", "metal"):
            if (name, m) in out: v = out[name, m]; q.append((v[0] - off, v[1], np.tile(mid(m), (len(v[0]), 1)), v[2][:, :3], v[3]))
        if lv == 2: q += [(P - off, N, np.tile(mid("pane"), (len(P), 1)), np.tile([.030, .046, .056] if version == "v6" else [.012, .020, .026], (len(P), 1)), T) for P, N, T in glazing]
        if not q: return []
        k = np.cumsum([0] + [len(a[0]) for a in q]); return [solid(*(np.concatenate([a[i] for a in q]) for i in range(4)), np.concatenate([a[4] + o for a, o in zip(q, k)]))]
    def prims(name, off):                                                       # one primitive per material
        p = []; own = [n for n in paint if (n if moving else n if n in ("body",) else "body") == name or moving and {"wing": "trunk", "mirror_L": "door_FL", "mirror_R": "door_FR"}.get(n) == name] if name != "body" or moving else list(paint)
        if lean: p = merged(name, off, own, glass.get(name, []))
        elif own: k = np.cumsum([0] + [len(paint[n][0]) for n in own]); p.append(G.primitive(np.concatenate([paint[n][2] + o for n, o in zip(own, k)]), mats["paint"], POSITION=f4(np.concatenate([paint[n][0] for n in own]) - off), NORMAL=f4(np.concatenate([paint[n][1] for n in own])), TEXCOORD_0=f4(np.concatenate([paint[n][3] for n in own]))))
        for m in ("glow",) if lean else ("trim", "soft", "metal", "glow"):
            if (name, m) in out: v = out[name, m]; p.append(G.primitive(v[3], mats[m], POSITION=f4(v[0] - off), NORMAL=f4(v[1]), COLOR_0=((v[2].clip(0, 1) * 255 + .5).astype(np.uint8), True)))
        g = [q for n, l in glass.items() if (n if moving else "body") == name for q in l] if lv < 2 else []
        if g: k = np.cumsum([0] + [len(q[0]) for q in g]); p.append(G.primitive(np.concatenate([q[2] + o for q, o in zip(g, k)]), mats["glass"], POSITION=f4(np.concatenate([q[0] for q in g]) - off), NORMAL=f4(np.concatenate([q[1] for q in g]))))
        return p
    def wheel_solid(s): q = [(v[0], v[1], np.tile(mid(m), (len(v[0]), 1)), v[2][:, :3], v[3]) for (t, m), v in wheels.items() if t == s]; k = np.cumsum([0] + [len(a[0]) for a in q]); return [solid(*(np.concatenate([a[i] for a in q]) for i in range(4)), np.concatenate([a[4] + o for a, o in zip(q, k)]))]
    names = ["body"] + (MOVES if moving else []) + sorted({n for n, _ in out if n not in MOVES + ["body"] and not n.startswith("hub_")})
    for n in names:
        if n == "NODE_SteeringWheel": continue
        mesh = G.mesh(label(n), prims(n, at(n)))                                # pivots stay empty: compressors shift a node that carries a mesh
        if label(n).startswith("NODE_"): nodes[n] = G.node(label(n), car, **(dict(translation=at(n)) if n in HINGE else {})); G.node(label(n)[5:].lower() + "_mesh", nodes[n], mesh=mesh)
        else: nodes[n] = G.node(n, car, mesh=mesh)
    B = basis(); w = np.trace(B); q = rot(B); nodes["wheel"] = G.node("NODE_SteeringWheel", car, translation=WHEEL, rotation=q)
    if any(n == "NODE_SteeringWheel" for n, _ in out): G.node("steeringwheel_mesh", nodes["wheel"], mesh=G.mesh("NODE_SteeringWheel", prims("NODE_SteeringWheel", 0)))
    for n in ("NODE_Speed", "NODE_Tach", "NODE_Clutch", "NODE_Brake", "NODE_Throttle", "NODE_Shifter"):
        if n not in nodes: nodes[n] = G.node(n, car, translation=at(n))
    for n in ("NODE_Glovebox", "NODE_Armrest") if moving else ():
        if n not in nodes: nodes[n] = G.node(n, car, translation=at(n))
    for s, x in (("L", -.171), ("R", .171)): G.node("SOCKET_grip_" + s, nodes["wheel"], translation=(x, 0, 0))
    G.node("SOCKET_shift", nodes["NODE_Shifter"], translation=(0, .130, -.015)); G.node("SOCKET_driver", car, translation=(Q.DX, 1.105, -.165)); G.node("SOCKET_chase", car, translation=(0, 2.1, -6.0))
    roll = {s: G.mesh("wheel_" + s, wheel_solid(s)) for s in "LR"} if lean else {s: G.mesh("wheel_" + s, [G.primitive(v[3], mats[m], POSITION=f4(v[0]), NORMAL=f4(v[1]), COLOR_0=((v[2].clip(0, 1) * 255 + .5).astype(np.uint8), True)) for (t, m), v in wheels.items() if t == s]) for s in "LR"}
    for a, s, z in (("FL", 1, AXF), ("FR", -1, AXF), ("RL", 1, AXR), ("RR", -1, AXR)):
        c = np.array([s * TRACK, R, z]); up = G.node("NODE_Travel_" + a, car) if moving else car; hub = G.node(("NODE_Steer_" if a[0] == "F" else "NODE_Hub_") + a, up, translation=c); G.node("wheel_" + a, G.node("NODE_Wheel_" + a, hub), mesh=roll[a[1]]); G.node("caliper_" + a, hub, mesh=G.mesh("caliper_" + a, prims("hub_" + a, c)))
    n = G.save(f"{O}/{tag}.glb"); tri = lambda i: sum(G.j["accessors"][p["indices"]]["count"] // 3 for p in G.j["meshes"][i]["primitives"]); use = [q["mesh"] for q in G.j["nodes"] if "mesh" in q]; info = dict(triangles=sum(map(tri, use)), draws=sum(len(G.j["meshes"][i]["primitives"]) for i in use), bytes=n); json.dump(info, open(f"{O}/{tag}.json", "w")); print(tag, info); return info
def rot(M):
    from mathutils import Matrix
    q = Matrix(M.tolist()).to_quaternion(); return (q.x, q.y, q.z, q.w)

if __name__ == "__main__":
    v = sys.argv[1]
    for lv in range(len(SIZE[v])) if len(sys.argv) < 3 else [int(sys.argv[2])]: build(v, lv); export(v, lv)
