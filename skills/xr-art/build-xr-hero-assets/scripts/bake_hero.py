"""Detailed Blender model (or a heavy GLB) -> one GLB for a headset, with levels of detail that share one baked atlas.

    blender -b --factory-startup --python-exit-code 1 -P scripts/bake_hero.py -- helmet.blend out/helmet distances=0.4,1.5,5 texture=2048

distances  metres at which each level is first seen; the allowed error is what one headset pixel covers there      triangles  upper limits per level, 0 = none
ppd        pixels per degree of the sharpest headset (Quest 3 = 25)          pixels     allowed error in pixels (1)
eye        x,y,z,reach: the player's head only gets this far, everything it cannot see is dropped. Several with ";". Without it the model is seen from all around
dense      regex=factor;regex=factor: more or fewer texels for objects by name        keep=1  keep hidden surfaces        split=1  also one GLB per level
samples, ss, ao (metres, reach of the occlusion), views (cameras for the visibility test), node (path of Node.js)

Naming in the source: NODE_x = moving part (pivot = its origin), SOCKET_x = attachment point, COL_x = collision mesh (goes to collision.glb).

The order of work comes from pipeline/car/out_*.py in RallyBench, https://github.com/matthewthedude/rallybench (Copyright (c) 2026 @matthewabides, MIT licence):
the full mesh is unwrapped and baked onto itself, the reduction keeps its atlas coordinates, so nothing is ever projected from one mesh to another."""
import json, math, os, re, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import bpy
import numpy as np
from mathutils import Matrix, Vector
import kit as K
from glb import Glb

T0 = time.time(); log = lambda *a: print(f"[{time.time() - T0:6.1f}s]", *a, flush=True)
ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
O = dict(distances="0.4,1.5,5", triangles="", ppd="25", pixels="1", texture="2048", eye="", dense="", keep="0", split="0", samples="4", ss="2", ao="0.05", views="32", node="node")
bad = [a for a in ARGV if "=" in a and a.split("=", 1)[0] not in O]
if bad: raise SystemExit(f"bake_hero: unknown option {bad[0]}")
O.update(a.split("=", 1) for a in ARGV if "=" in a); FILES = [a for a in ARGV if "=" not in a]
if len(FILES) != 2: raise SystemExit("bake_hero: give a source file and an output folder")
SRC, OUT = map(os.path.abspath, FILES); TMP = os.path.join(OUT, "work"); os.makedirs(TMP, exist_ok=True)
SIZE, SS = int(O["texture"]), int(O["ss"]); DIST = [float(x) for x in O["distances"].split(",")]; TRIS = [int(x) for x in O["triangles"].split(",") if x] + [0] * 9
PX = float(O["ppd"]) * 180 / math.pi                                              # pixels per radian


def norm(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-20)
def get(coll, name, n, k, t=np.float32): a = np.empty(n * k, t); coll.foreach_get(name, a); return a.reshape(n, k) if k > 1 else a


# ================================================================ 1. the source as separate, unmodified objects (procedural textures keep their own coordinates)
def is_glass(m):
    if not m: return False
    b = principled(m); return bool(b) and (b.inputs["Transmission Weight"].default_value > .5 or (not b.inputs["Alpha"].is_linked and b.inputs["Alpha"].default_value < .95))


def principled(m):
    if not m.node_tree: return None
    if m.get("hero"): return m.node_tree.nodes[m["hero"]]
    out = next((n for n in m.node_tree.nodes if n.type == "OUTPUT_MATERIAL" and n.is_active_output), None); seen, todo = set(), [l.from_node for l in out.inputs[0].links] if out else []
    while todo:
        n = todo.pop(0)
        if n.type == "BSDF_PRINCIPLED": m["hero"] = n.name; return n
        if n in seen: continue
        seen.add(n); todo += [l.from_node for i in n.inputs if i.type == "SHADER" for l in i.links]
    return None


def named(o, prefix):
    while o and not o.name.startswith(prefix): o = o.parent
    return o


def load():
    ext = os.path.splitext(SRC)[1].lower(); bpy.ops.wm.read_factory_settings(use_empty=True)
    if ext == ".blend": bpy.ops.wm.open_mainfile(filepath=SRC)
    elif ext in (".glb", ".gltf"): bpy.ops.import_scene.gltf(filepath=SRC)
    elif ext == ".fbx": bpy.ops.import_scene.fbx(filepath=SRC)
    elif ext == ".obj": bpy.ops.wm.obj_import(filepath=SRC)
    else: raise SystemExit(f"bake_hero: cannot read {ext}")
    S = bpy.context.scene; dg = bpy.context.evaluated_depsgraph_get(); parts, col, new = [], [], bpy.data.collections.new("BAKE"); share = {}; plain = None
    nodes = {o.name: o for o in S.objects if o.name.startswith("NODE_")}; sockets = [(o.name, (named(o.parent, "NODE_") or o).name if named(o.parent, "NODE_") else None, o.matrix_world.copy()) for o in S.objects if o.name.startswith("SOCKET_")]; pivots = {k: (o.matrix_world.copy(), (named(o.parent, "NODE_") or o).name if named(o.parent, "NODE_") else None) for k, o in nodes.items()}
    found = []
    for i in dg.object_instances:                                                 # entries are only valid inside this loop
        o = i.object.original if not i.is_instance else i.instance_object.original; owner = i.parent.original if i.is_instance else o
        if o.type not in {"MESH", "CURVE", "FONT", "SURFACE", "META"}: continue
        if o.name.startswith("COL_"): me = bpy.data.meshes.new_from_object(i.object, depsgraph=dg); me.calc_loop_triangles(); M = np.array(i.matrix_world); col.append((o.name, get(me.vertices, "co", len(me.vertices), 3) @ M[:3, :3].T + M[:3, 3], get(me.loop_triangles, "vertices", len(me.loop_triangles), 3, np.int32))); continue
        if owner.hide_render or o.hide_render: continue
        me = bpy.data.meshes.new_from_object(i.object, preserve_all_data_layers=True, depsgraph=dg)
        if not len(me.polygons): continue
        found.append((o, owner, me, i.matrix_world.copy()))
    for o, owner, me, W in found:
        q = bpy.data.objects.new(o.name, me); q.matrix_world = W
        for k, m in enumerate(me.materials):
            if m is None or not principled(m): plain = plain or K.M("plain", (.5, .5, .5), .6).mat; log("no Principled material, using grey:", o.name, m.name if m else "none"); me.materials[k] = plain
        if not me.materials: plain = plain or K.M("plain", (.5, .5, .5), .6).mat; me.materials.append(plain)
        n = named(owner, "NODE_"); key = (o.data.name, tuple(m.name for m in me.materials), len(me.polygons)) if o.type == "MESH" and not o.modifiers else (o.name, id(q)); p = dict(o=q, name=o.name, node=n.name if n else None, twin=share.setdefault(key, len(parts))); parts.append(p)
    for o in list(S.objects): bpy.data.objects.remove(o)
    S.collection.children.link(new); [new.objects.link(p["o"]) for p in parts]; bpy.context.view_layer.update()
    for i, p in enumerate(parts): read(p, i)
    for p in parts: bpy.data.objects.remove(p.pop("o"))
    if not parts: raise SystemExit("bake_hero: nothing to bake in this file")
    log(len(parts), "objects,", sum(len(p["T"]) for p in parts), "triangles,", sum(p["twin"] != i for i, p in enumerate(parts)), "copies share texels"); return parts, pivots, sockets, col


def read(p, i):
    """Triangles in world space. Everything a material may ask for (own coordinates, uv maps, colours) is kept per triangle corner."""
    me = p["o"].data; me.calc_loop_triangles(); n, m, l = len(me.vertices), len(me.loop_triangles), len(me.loops); M = np.array(p["o"].matrix_world); R = M[:3, :3]; co = get(me.vertices, "co", n, 3)
    p["V"] = co.astype(float) @ R.T + M[:3, 3]; L = get(me.loop_triangles, "loops", m, 3, np.int32); vi = get(me.loops, "vertex_index", l, 1, np.int32); poly = get(me.loop_triangles, "polygon_index", m, 1, np.int32)
    p["CN"] = norm(get(me.corner_normals, "vector", l, 3).astype(float) @ np.linalg.inv(R))[L]; glass = np.array([is_glass(x) for x in me.materials]); mi = np.clip(get(me.polygons, "material_index", len(me.polygons), 1, np.int32)[poly], 0, len(glass) - 1); p["glass"], p["mi"], p["T"] = glass[mi], mi, vi[L]
    lo = co.min(0); C = p["C"] = {"HERO_OBJ": ("FLOAT_VECTOR", co[p["T"]]), "HERO_GEN": ("FLOAT_VECTOR", ((co - lo) / np.maximum(np.ptp(co, axis=0), 1e-9))[p["T"]])}; uv = me.uv_layers; act = next((u for u in uv if u.active_render), None)
    for u in uv: C[u.name] = ("FLOAT2", get(u.uv, "vector", l, 2)[L])
    C["HERO_UV"] = C[act.name] if act else ("FLOAT2", np.zeros((m, 3, 2), np.float32))
    for a in me.attributes:
        if a.name in C or a.name.startswith(".") or a.domain not in ("POINT", "CORNER") or a.data_type not in ("FLOAT", "FLOAT_VECTOR", "FLOAT_COLOR", "BYTE_COLOR"): continue
        k = dict(FLOAT=("value", 1), FLOAT_VECTOR=("vector", 3), FLOAT_COLOR=("color", 4), BYTE_COLOR=("color", 4))[a.data_type]; C[a.name] = ("FLOAT_COLOR" if k[1] == 4 else a.data_type, get(a.data, k[0], len(a.data), k[1])[p["T"] if a.domain == "POINT" else L])
    p["flip"] = np.linalg.det(R) < 0
    if p["flip"]: p["T"], p["CN"], p["C"] = p["T"][:, ::-1], p["CN"][:, ::-1], {k: (t, v[:, ::-1]) for k, (t, v) in C.items()}
    p["mats"] = list(me.materials); p["names"] = [x.name for x in me.materials]


# ================================================================ 2. what can be seen: pictures in which every triangle has its own colour
def emission(name, fn=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o, e = t.nodes.new("ShaderNodeOutputMaterial"), t.nodes.new("ShaderNodeEmission"); t.links.new(e.outputs[0], o.inputs[0]); m.cycles.emission_sampling = "NONE"
    if fn: t.links.new(fn(t.nodes, t.links), e.inputs[0])
    return m


def cycles(samples):
    s = bpy.context.scene; d = K.gpu(s); c = s.cycles; c.samples = samples; c.use_adaptive_sampling = c.use_denoising = False; c.max_bounces = 0; c.transparent_max_bounces = 8; s.render.bake.use_clear = False; s.render.use_persistent_data = False; return d


def visible(parts):
    S = bpy.context.scene; N = [len(p["T"]) for p in parts]; st = np.concatenate([[0], np.cumsum(N)]); total = st[-1]; W = 4096; hits = np.zeros(total, np.int64); cycles(1); r = S.render
    r.film_transparent = False; r.image_settings.file_format = "OPEN_EXR"; r.image_settings.color_depth = "32"; r.resolution_percentage = 100; S.view_settings.view_transform = "Raw"; S.cycles.pixel_filter_type = "BOX"; S.cycles.filter_width = .01; w = bpy.data.worlds.new("NIGHT"); S.world = w; w.use_nodes = True; next(n for n in w.node_tree.nodes if n.type == "BACKGROUND").inputs[1].default_value = 0

    def number(n, l): u, c = n.new("ShaderNodeUVMap"), n.new("ShaderNodeSeparateXYZ"); u.uv_map = "ID"; q = n.new("ShaderNodeCombineColor"); l.new(u.outputs[0], c.inputs[0]); l.new(c.outputs[0], q.inputs[0]); l.new(c.outputs[1], q.inputs[1]); return q.outputs[0]
    mat = emission("ID", number)
    V = np.concatenate([p["V"] for p in parts]); off = np.concatenate([[0], np.cumsum([len(p["V"]) for p in parts])]); T = np.concatenate([p["T"] + a for p, a in zip(parts, off)]); glass = np.concatenate([p["glass"] for p in parts]); moving = np.concatenate([np.full(n, bool(p["node"])) for p, n in zip(parts, N)])
    lo, hi = V.min(0), V.max(0); C, R = (lo + hi) / 2, float(np.linalg.norm(hi - lo) / 2); cd = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cd); S.collection.objects.link(cam); S.camera = cam; cd.clip_start = R * 1e-3; cd.clip_end = R * 100; tmp = os.path.join(TMP, "id.exr"); r.filepath = tmp
    eyes = [[float(v) for v in e.split(",")] for e in O["eye"].split(";") if e]
    for group in (~moving, moving):                                               # moving parts never hide what stands still, and the other way round
        ids = np.nonzero(group & ~glass)[0]
        if not len(ids): continue
        me = bpy.data.meshes.new("ID"); me.vertices.add(len(V)); me.vertices.foreach_set("co", V.astype(np.float32).ravel()); me.loops.add(3 * len(ids)); me.loops.foreach_set("vertex_index", T[ids].astype(np.int32).ravel()); me.polygons.add(len(ids)); me.polygons.foreach_set("loop_start", np.arange(0, 3 * len(ids), 3, dtype=np.int32)); me.update(); me.materials.append(mat)
        uv = np.repeat(np.stack([(ids % W + .5) / W, (ids // W + .5) / W], 1)[:, None], 3, 1); me.uv_layers.new(name="ID").uv.foreach_set("vector", uv.astype(np.float32).ravel()); ob = bpy.data.objects.new("ID", me); S.collection.objects.link(ob)

        def shoot(): bpy.ops.render.render(write_still=True); a = K.read_exr(tmp); ok = a[..., 0] > 0; t = np.round(a[..., 0][ok] * W - .5).astype(int) + np.round(a[..., 1][ok] * W - .5).astype(int) * W; np.add.at(hits, t[t < total], 1)
        if eyes:
            cd.type = "PANO"; cd.panorama_type = "EQUIRECTANGULAR"; r.resolution_x, r.resolution_y = 3072, 1536; g = np.random.default_rng(1)
            for x, y, z, reach in eyes:
                for k in range(9): d = norm(g.normal(size=3)) * reach * (k > 0); cam.matrix_world = Matrix.Translation(Vector((x, y, z)) + Vector(d)) @ Matrix.Rotation(math.pi / 2, 4, "X"); shoot()
        else:
            cd.type = "PERSP"; cd.angle = math.radians(40); r.resolution_x = r.resolution_y = 1280; n = int(O["views"])
            for k in range(n):                                                    # evenly spread directions, near and far in turn
                z = 1 - 2 * (k + .5) / n; a = k * 2.39996; d = np.array([math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z]); q = C + d * R / math.sin(math.radians(20)) * (1.0 if k % 3 else .62); cam.matrix_world = Matrix.Translation(q) @ (Vector(C) - Vector(q)).to_track_quat("-Z", "Y").to_matrix().to_4x4(); shoot()
        bpy.data.objects.remove(ob)
    bpy.data.objects.remove(cam); seen = (hits > 0) | glass
    for _ in range(3): v = np.zeros(len(V), bool); v[T[seen].ravel()] = True; seen |= v[T].any(1)                      # neighbours too, or small triangles that fell between two pixels would leave holes
    for a, b, p in zip(st[:-1], st[1:], parts): p["seen"] = seen[a:b]
    os.remove(tmp); log("visible:", int(seen.sum()), "of", total, "triangles"); return total, int(seen.sum())


# ================================================================ 3. one mesh to bake, unwrap and pack
def solid(name, V, T, CN=None, corner=None, mats=(), mi=None):
    """Triangle mesh object from arrays; corner = {name: (type, (m, 3, k))}."""
    me = bpy.data.meshes.new(name); m = len(T); me.vertices.add(len(V)); me.vertices.foreach_set("co", np.asarray(V, np.float32).ravel()); me.loops.add(m * 3); me.loops.foreach_set("vertex_index", np.asarray(T, np.int32).ravel()); me.polygons.add(m); me.polygons.foreach_set("loop_start", np.arange(0, m * 3, 3, dtype=np.int32)); [me.materials.append(q) for q in mats]
    if mi is not None: me.polygons.foreach_set("material_index", np.asarray(mi, np.int32))
    me.update(calc_edges=True)
    for k, (t, a) in (corner or {}).items():
        a = np.ascontiguousarray(a, np.float32).ravel()
        if t == "FLOAT2": me.uv_layers.new(name=k, do_init=False).uv.foreach_set("vector", a)
        else: me.attributes.new(k, t, "CORNER").data.foreach_set({"FLOAT": "value", "FLOAT_VECTOR": "vector", "FLOAT_COLOR": "color"}[t], a)
    me.polygons.foreach_set("use_smooth", np.ones(m, bool))
    if CN is not None: me.normals_split_custom_set(np.asarray(CN, np.float32).reshape(-1, 3))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def join(parts):
    """All visible opaque triangles as one object, so that one bake does everything. Materials read the coordinates of their old objects from attributes, so no pattern moves."""
    own = [i for i, p in enumerate(parts) if p["twin"] == i]
    for i in own:                                                                 # copies share the texels of the first one, so it has to show what any of them shows
        for p in parts:
            if p["twin"] == i and p is not parts[i]: parts[i]["seen"] = parts[i]["seen"] | p["seen"]
    use = [parts[i] for i in own if (parts[i]["seen"] & ~parts[i]["glass"]).any()]; kinds = {}; mats = []
    for p in use: p["pick"] = np.nonzero(p["seen"] & ~p["glass"])[0]; [kinds.setdefault(k, (t, 1 if v.ndim == 2 else v.shape[2])) for k, (t, v) in p["C"].items()]; [mats.append(m) for m in p["mats"] if m not in mats and not is_glass(m)]
    if sum(t == "FLOAT2" for t, _ in kinds.values()) > 7: raise SystemExit("bake_hero: more than 6 different uv maps in the source, rename or remove some")
    def corner(k, t, w): return np.concatenate([p["C"][k][1][p["pick"]].reshape(-1, 3, w) if k in p["C"] else np.zeros((len(p["pick"]), 3, w), np.float32) for p in use])
    off = np.cumsum([0] + [len(p["V"]) for p in use]); mi = np.concatenate([np.array([mats.index(m) if m in mats else 0 for m in p["mats"]])[p["mi"][p["pick"]]] for p in use])
    ob = solid("HERO", np.concatenate([p["V"] for p in use]), np.concatenate([p["T"][p["pick"]] + a for p, a in zip(use, off)]), np.concatenate([p["CN"][p["pick"]] for p in use]), {k: (t, corner(k, t, w)) for k, (t, w) in kinds.items()}, mats, mi); done = set(); [rewire(m.node_tree, done) for m in mats]; return ob, use, mats


def only(ob):
    vl = bpy.context.view_layer; vl.update(); [o.select_set(o == ob) for o in vl.objects if o]; vl.objects.active = ob


def rewire(t, done):
    if t in done: return
    done.add(t); N, L = t.nodes, t.links

    def attribute(name): n = N.new("ShaderNodeAttribute"); n.attribute_name = name; return n.outputs["Vector"]
    def uvmap(): n = N.new("ShaderNodeUVMap"); n.uv_map = "HERO_UV"; return n.outputs[0]
    for n in list(N):
        if n.type == "GROUP" and n.node_tree: rewire(n.node_tree, done)
        elif n.type == "TEX_COORD":
            for k, f in (("Object", lambda: attribute("HERO_OBJ")), ("Generated", lambda: attribute("HERO_GEN")), ("UV", uvmap)):
                if k == "Object" and n.object: continue
                to = [l.to_socket for l in n.outputs[k].links]
                if to: q = f(); [L.new(q, s) for s in to]
        elif n.type in ("UVMAP", "NORMAL_MAP", "TANGENT") and not n.uv_map: n.uv_map = "HERO_UV"
        elif n.type.startswith("TEX_") and "Vector" in n.inputs and not n.inputs["Vector"].links: L.new(uvmap() if n.type == "TEX_IMAGE" else attribute("HERO_GEN"), n.inputs["Vector"])


def unwrap(ob, use, parts):
    me = ob.data; u = me.uv_layers.new(name="HERO", do_init=False); me.uv_layers.active = u; only(ob); bpy.context.tool_settings.mesh_select_mode = (False, False, True); part = np.repeat(np.arange(len(use)), [len(p["pick"]) for p in use])
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0, area_weight=0, correct_aspect=False, scale_to_bounds=False); log("unwrapped"); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode="OBJECT")
    rules = [(re.compile(a.rsplit("=", 1)[0]), float(a.rsplit("=", 1)[1])) for a in O["dense"].split(";") if a]; f = np.array([next((v for rx, v in rules if rx.search(p["name"])), 1.0) for p in use])
    u = me.uv_layers["HERO"].uv; n = len(u); u.foreach_set("vector", (get(u, "vector", n, 2) * np.repeat(f[part], 3)[:, None]).astype(np.float32).ravel()); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.uv.select_all(action="SELECT"); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=2.0 / SIZE, shape_method="CONCAVE"); bpy.ops.object.mode_set(mode="OBJECT")
    U = get(me.uv_layers["HERO"].uv, "vector", n, 2).reshape(-1, 3, 2).astype(float); st = np.cumsum([0] + [len(p["pick"]) for p in use])
    for p, a, b in zip(use, st[:-1], st[1:]): p["U"] = np.full((len(p["T"]), 3, 2), -9.0); p["U"][p["pick"]] = U[a:b]
    for p in parts:
        q = parts[p["twin"]]
        if p is not q and "U" in q: p["U"] = q["U"][:, ::-1] if p["flip"] != q["flip"] else q["U"]; p["seen"] = q["seen"]
        p.setdefault("U", np.full((len(p["T"]), 3, 2), -9.0))
    P = np.concatenate([p["V"][p["T"][p["pick"]]] for p in use]); a3 = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) / 2; e, g = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]; a2 = np.abs(e[:, 0] * g[:, 1] - e[:, 1] * g[:, 0]) / 2; k = f[part] >= 1; k = k if k.any() else ~k
    d = math.sqrt(a2[k].sum() / a3[k].sum()) * SIZE; log(f"packed: atlas {100 * a2.sum():.0f} % used, {d:.0f} texels per metre"); return a2.sum(), d


# ================================================================ 4. bake: every channel of the material as plain light
def channel(m, what):
    """Rewire a material so that it shines with one of its own channels."""
    t = m.node_tree; b = principled(m); N, L = t.nodes, t.links; out = next(n for n in N if n.type == "OUTPUT_MATERIAL" and n.is_active_output); e = N.get("HERO_E") or N.new("ShaderNodeEmission"); e.name = "HERO_E"

    def val(sock):
        i = b.inputs[sock]
        if i.links: return i.links[0].from_socket
        if i.type == "RGBA": n = N.new("ShaderNodeRGB"); n.outputs[0].default_value = i.default_value
        else: n = N.new("ShaderNodeValue"); n.outputs[0].default_value = i.default_value
        return n.outputs[0]

    def math_(op, *a):
        n = N.new("ShaderNodeMath"); n.operation = op
        for s, v in zip(n.inputs, a):
            if isinstance(v, (int, float)): s.default_value = v
            else: L.new(v, s)
        return n.outputs[0]

    def rgb(*a):
        n = N.new("ShaderNodeCombineColor")
        for s, v in zip(n.inputs, a):
            if isinstance(v, (int, float)): s.default_value = v
            else: L.new(v, s)
        return n.outputs[0]

    def vec(s): n, k = N.new("ShaderNodeVectorMath"), N.new("ShaderNodeVectorMath"); n.operation = "NORMALIZE"; k.operation = "MULTIPLY_ADD"; L.new(s, n.inputs[0]); L.new(n.outputs[0], k.inputs[0]); k.inputs[1].default_value = k.inputs[2].default_value = (.5, .5, .5); return k.outputs[0]
    if what == "base": c = val("Base Color")
    elif what == "orm":                                                           # a clear coat becomes the roughness of the one layer that is left, except on metal
        me = val("Metallic"); k = math_("MULTIPLY", val("Coat Weight"), math_("SUBTRACT", 1.0, me)); ro = math_("ADD", math_("MULTIPLY", val("Roughness"), math_("SUBTRACT", 1.0, k)), math_("MULTIPLY", val("Coat Roughness"), k)); c = rgb(1.0, ro, me)
    elif what == "emit": n = N.new("ShaderNodeVectorMath"); n.operation = "SCALE"; L.new(val("Emission Color"), n.inputs[0]); L.new(val("Emission Strength"), n.inputs["Scale"]); c = n.outputs[0]
    elif what == "nrm" and b.inputs["Normal"].links: c = vec(b.inputs["Normal"].links[0].from_socket)
    else: c = vec(N.new("ShaderNodeNewGeometry").outputs["Normal"])
    L.new(c, e.inputs[0]); L.new(e.outputs[0], out.inputs[0]); m.cycles.emission_sampling = "NONE"


def run_bake(ob, im, samples):
    bpy.context.scene.cycles.samples = samples; only(ob); ob.data.uv_layers.active = ob.data.uv_layers["HERO"]
    for m in set(ob.data.materials):
        n = m.node_tree.nodes.get("HERO_T") or m.node_tree.nodes.new("ShaderNodeTexImage"); n.name = "HERO_T"; n.image = im; m.node_tree.nodes.active = n
        for q in m.node_tree.nodes: q.select = q == n
    bpy.ops.object.bake(type="EMIT", margin=0, use_clear=False, use_selected_to_active=False)


def picture(size):
    im = bpy.data.images.new("B", size, size, alpha=True, float_buffer=True, is_data=True); im.pixels.foreach_set(np.full(size * size * 4, -1, np.float32)); im.update(); return im


def pixels(im, ss):
    """(h, w, 3) mean over the covered part of every texel and the covered share, row 0 at the top."""
    n = im.size[0]; a = np.empty(n * n * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(n, n, 4)[::-1, :, :3]; k = (a[..., :1] >= 0).astype(np.float32); a = a * k; bpy.data.images.remove(im)
    if ss > 1: h = n // ss; a = a.reshape(h, ss, h, ss, 3).sum((1, 3)); k = k.reshape(h, ss, h, ss, 1).sum((1, 3)); a /= np.maximum(k, 1); k /= ss * ss
    return a, k[..., 0]


def bake(ob, parts, mats):
    cycles(int(O["samples"])); out = {}; glow = any(principled(m).inputs["Emission Strength"].links or principled(m).inputs["Emission Strength"].default_value > 0 for m in mats)
    for what in ("base", "orm", "nrm", "smooth") + (("emit",) if glow else ()):
        [channel(m, what) for m in mats]; im = picture(SIZE * SS); run_bake(ob, im, int(O["samples"]) if what != "smooth" else 1); out[what], cover = pixels(im, SS); out["cover"] = cover; log("baked", what)

    def ao(n, l): a = n.new("ShaderNodeAmbientOcclusion"); a.samples = 16; a.inputs["Distance"].default_value = float(O["ao"]); return a.outputs["AO"]
    f = emission("AO", ao); [ob.data.materials.__setitem__(k, f) for k in range(len(ob.data.materials))]; rest = [(p["V"], p["T"][~p["glass"] & (~p["seen"] if parts[p["twin"]] is p else True)]) for p in parts]; off = np.cumsum([0] + [len(v) for v, _ in rest]); T = np.concatenate([t + a for (_, t), a in zip(rest, off)])
    if len(T): solid("REST", np.concatenate([v for v, _ in rest]), T, None, None, [f])                                   # what is not in the atlas still keeps light away
    im = picture(SIZE); run_bake(ob, im, 6); a, k = pixels(im, 1); out["ao"] = np.where(k > 0, a[..., 0], 1); log("baked occlusion"); return out


# ================================================================ 5. pictures in the atlas
def raster(U, S, grow=0.0, chunk=3_000_000):
    """Triangles U (m, 3, 2) in atlas units, v up -> (triangle, x, y, b1, b2) of every texel centre inside, in portions. Row 0 is at the top."""
    P = U * [S, -S] + [0, S]; a, b, c = P[:, 0], P[:, 1], P[:, 2]; d = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1]); lo = np.clip(np.floor(P.min(1) - grow), 0, S - 1).astype(int); hi = np.clip(np.ceil(P.max(1) + grow), 0, S - 1).astype(int); w = hi - lo + 1; n = w[:, 0] * w[:, 1]; ok = np.abs(d) > 1e-12; n[~ok] = 0; cut = np.concatenate([[0], np.nonzero(np.diff(np.cumsum(n) // chunk))[0] + 1, [len(P)]])
    e = grow / np.maximum(np.sqrt(np.abs(d)), 1e-9)
    for i, j in zip(cut[:-1], cut[1:]):
        m = n[i:j]; t = np.repeat(np.arange(i, j), m)
        if not len(t): continue
        k = np.arange(len(t)) - np.repeat(np.cumsum(m) - m, m); x = lo[t, 0] + k % w[t, 0]; y = lo[t, 1] + k // w[t, 0]; px, py = x + .5 - a[t, 0], y + .5 - a[t, 1]
        b1 = (px * (c[t, 1] - a[t, 1]) - (c[t, 0] - a[t, 0]) * py) / d[t]; b2 = ((b[t, 0] - a[t, 0]) * py - px * (b[t, 1] - a[t, 1])) / d[t]; q = (b1 >= -e[t]) & (b2 >= -e[t]) & (b1 + b2 <= 1 + e[t]); yield t[q], x[q], y[q], b1[q], b2[q]


def interpolate(N, U, I, S, grow=.6):
    """Vertex vectors of a mesh as a picture in the atlas."""
    G = np.zeros((S, S, N.shape[1]), np.float32); k = np.zeros((S, S), bool)
    for t, x, y, b1, b2 in raster(U[I], S, grow): i = I[t]; G[y, x] = N[i[:, 0]] * (1 - b1 - b2)[:, None] + N[i[:, 1]] * b1[:, None] + N[i[:, 2]] * b2[:, None]; k[y, x] = True
    return G, k


def fill(a, cover):
    """Empty texels take the colour of their neighbours, near ones first (pull and push through the mip levels), so no black creeps in from the gutters."""
    a = np.asarray(a, np.float32); a = a[..., None] if a.ndim == 2 else a; L = [(a * (cover > 0)[..., None], (cover > 0).astype(np.float32))]
    while L[-1][0].shape[0] > 1: c, w = L[-1]; h = c.shape[0] // 2; c = c.reshape(h, 2, h, 2, -1).sum((1, 3)); w = w.reshape(h, 2, h, 2).sum((1, 3)); L.append((c / np.maximum(w, 1)[..., None], (w > 0).astype(np.float32)))
    up = L[-1][0]
    for c, w in L[-2::-1]: up = np.where(w[..., None] > 0, c, up.repeat(2, 0).repeat(2, 1))
    return up


# ================================================================ 6. reduce, and fit the normals
def weld(parts):
    """Triangle corners -> vertices that are split only where atlas, shading or part changes."""
    P, N, U, node, vid, tag = [], [], [], [], [], []; names = [None] + sorted({p["node"] for p in parts if p["node"]}); base = 0
    for p in parts:
        k = p["seen"] & ~p["glass"]; T = p["T"][k]; P.append(p["V"][T].reshape(-1, 3)); N.append(p["CN"][k].reshape(-1, 3)); U.append(p["U"][k].reshape(-1, 2)); node.append(np.full(T.size, names.index(p["node"]))); vid.append(T.ravel() + base); base += len(p["V"])
    P, N, U, node, vid = (np.concatenate(a) for a in (P, N, U, node, vid)); key = np.column_stack([vid, np.round(U * 1e6).astype(np.int64), np.round(N * 300).astype(np.int64)]); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); shade = np.unique(np.column_stack([vid[first], np.round(N[first] * 12).astype(np.int64)]), axis=0, return_inverse=True)[1].ravel()
    return dict(P=P[first], N=N[first], U=U[first], node=node[first], shade=shade, names=names), inv.reshape(-1, 3)


def reduce(M, I, prune=True):
    e = [d / PX * float(O["pixels"]) for d in DIST]; M["P"].astype(np.float32).tofile(os.path.join(TMP, "pos.bin")); np.column_stack([M["N"], M["U"]]).astype(np.float32).tofile(os.path.join(TMP, "attr.bin")); I.astype(np.uint32).tofile(os.path.join(TMP, "idx.bin")); f = os.path.join(TMP, "job.json")
    json.dump(dict(levels=[dict(error=a, triangles=t) for a, t in zip(e, TRIS)], normal=.6, uv=500, prune=prune), open(f, "w")); subprocess.run([O["node"], os.path.join(os.path.dirname(os.path.abspath(__file__)), "simplify.mjs"), f], check=True); r = json.load(open(os.path.join(TMP, "result.json")))
    return [np.fromfile(os.path.join(TMP, f"lod{l}.bin"), np.uint32).reshape(-1, 3).astype(np.int64) for l in range(len(DIST))], r


def fit(M, I, G, ok):
    """Vertex normals whose interpolation comes closest to the picture G (least squares). Without this step large smooth areas of a reduced mesh show stars in their reflections."""
    S = G.shape[0]; g = M["shade"]; K_ = g.max() + 1; m = len(I); J = g[I]; A, R = np.zeros((m, 3, 3)), np.zeros((m, 3, 3))
    for t, x, y, b1, b2 in raster(M["U"][I], S):
        q = ok[y, x]; t = t[q]; w = np.stack([1 - b1[q] - b2[q], b1[q], b2[q]], 1); c = G[y[q], x[q]]; face = norm(M["N"][I[t]].sum(1)); h = ((face * c).sum(1) > .5).astype(float)
        for i in range(3):
            for j in range(3): A[:, i, j] += np.bincount(t, w[:, i] * w[:, j] * h, m); R[:, i, j] += np.bincount(t, w[:, i] * c[:, j] * h, m)
    N0 = np.stack([np.bincount(g, M["N"][:, j], K_) for j in range(3)], 1); N0 = norm(N0); diag = np.bincount(J.ravel(), A[:, range(3), range(3)].ravel(), K_); lam = .04 * diag + .5; rhs = np.stack([np.bincount(J.ravel(), R[..., j].ravel(), K_) for j in range(3)], 1) + N0 * lam[:, None]

    def mul(x): y = np.einsum("mij,mjk->mik", A, x[J]); return np.stack([np.bincount(J.ravel(), y[..., j].ravel(), K_) for j in range(3)], 1) + x * lam[:, None]
    x = N0.copy(); r = rhs - mul(x); pre = 1 / (diag + lam)[:, None]; z = r * pre; p = z; rz = (r * z).sum()
    for _ in range(60):                                                           # conjugate gradients
        q = mul(p); a = rz / max((p * q).sum(), 1e-30); x = x + a * p; r = r - a * q; z = r * pre; n = (r * z).sum()
        if n < 1e-10 * max(rz, 1e-30) or n < 1e-14: break
        p = z + n / rz * p; rz = n
    x = norm(x); x = np.where((x * N0).sum(1, keepdims=True) > .3, x, N0); return x[g]


def tangents(P, N, U, I):
    """One tangent per vertex, along +u, with the side of +v in w."""
    a, b, c = (P[I[:, i]] for i in range(3)); e, f = b - a, c - a; du, dv = U[I[:, 1]] - U[I[:, 0]], U[I[:, 2]] - U[I[:, 0]]; det = du[:, 0] * dv[:, 1] - dv[:, 0] * du[:, 1]; s = np.where(np.abs(det) < 1e-16, 0, np.sign(det)); T = (e * dv[:, 1:] - f * du[:, 1:]) * s[:, None]; area = np.linalg.norm(np.cross(e, f), axis=1); T = norm(T) * area[:, None]
    V, W = np.zeros_like(P), np.zeros(len(P))
    for i in range(3): np.add.at(V, I[:, i], T); np.add.at(W, I[:, i], s * area)
    V -= N * (V * N).sum(1, keepdims=True); l = np.linalg.norm(V, axis=1); alt = np.cross(N, np.where(np.abs(N[:, :1]) < .9, [[1., 0, 0]], [[0, 1., 0]])); return np.column_stack([norm(np.where(l[:, None] > 1e-12, V, alt)), np.where(W < 0, -1.0, 1.0)])


def normal_map(M, I, N, T, W, cover):
    """World normals of the full model, seen from the frame of level 0."""
    S = W.shape[0]; F, k = interpolate(np.column_stack([N, T]), M["U"], I, S); n = norm(F[..., :3]); t = norm(F[..., 3:6]); b = norm(np.cross(n, t)) * np.where(F[..., 6:] < 0, -1, 1); w = norm(W); out = np.stack([(w * t).sum(-1), (w * b).sum(-1), (w * n).sum(-1)], -1); out[..., 2] = np.maximum(out[..., 2], .05); out = norm(out); ok = k & (cover > 0); out[~ok] = (0, 0, 1); return out, ok


# ================================================================ 7. the file for the game
YUP = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)                          # Blender Z up -> glTF Y up


def quat(M):
    R = YUP @ np.array(M.to_3x3().normalized()) @ YUP.T; q = Matrix(R.tolist()).to_quaternion(); return [q.x, q.y, q.z, q.w]


def write(path, name, M, lods, maps, glassy, pivots, sockets, info, only=None):
    G = Glb("osco-skills bake_hero"); base = G.texture(maps["base"], "base"); orm = G.texture(maps["orm"], "occlusion_roughness_metal"); nrm = G.texture(maps["nrm"], "normal"); mt = dict(name=name, pbrMetallicRoughness=dict(baseColorTexture=base, metallicRoughnessTexture=orm), normalTexture=nrm, occlusionTexture=orm)
    if "emit" in maps: mt.update(emissiveTexture=G.texture(maps["emit"], "emissive"), emissiveFactor=[1, 1, 1], extensions=dict(KHR_materials_emissive_strength=dict(emissiveStrength=maps["emit_strength"]))); G.j["extensionsUsed"] = ["KHR_materials_emissive_strength"]
    skin = G.material(**mt); panes = {}
    for k, (c, ro, al, tr) in info.items(): a = float(np.clip(1 - np.mean(c), .12, .97)) if tr > .5 else al; panes[k] = G.material(name=k, alphaMode="BLEND", pbrMetallicRoughness=dict(baseColorFactor=[*(float(min(1, v) * (.03 if tr > .5 else 1)) for v in c), a], metallicFactor=0, roughnessFactor=float(ro)))
    root = G.node(name, extras=dict(lodDistances=[0] + DIST[1:])); place = {None: (root, Matrix())}

    def at(n):
        if n not in place:
            W, up = pivots[n]; W = Matrix.LocRotScale(W.to_translation(), W.to_quaternion(), None); q, B = at(up); L = B.inverted() @ W; place[n] = (G.node(n[5:], q, translation=YUP @ np.array(L.to_translation()), rotation=quat(L)), W)
        return place[n]
    calls = []
    for l, (I, N, T) in enumerate(lods):
        if only is not None and l != only: continue
        n = 0
        for j, nd in enumerate(M["names"]):
            k = M["node"][I[:, 0]] == j; panesets = [(g, gl[l]) for (nn, g), gl in glassy.items() if nn == nd and len(gl[l][1])]
            if not k.any() and not panesets: continue
            q, W = at(nd); R = np.array(W.inverted()); f = lambda P: (P @ R[:3, :3].T + R[:3, 3]) @ YUP.T; d = lambda V: V @ R[:3, :3].T @ YUP.T; prims = []
            if k.any(): v, t = np.unique(I[k], return_inverse=True); prims.append(G.primitive(t, skin, POSITION=f(M["P"][v]), NORMAL=norm(d(N[v])), TANGENT=np.column_stack([norm(d(T[v, :3])), T[v, 3]]), TEXCOORD_0=M["U"][v] * [1, -1] + [0, 1]))
            for g, (V, F, NN) in panesets: prims.append(G.primitive(F, panes[g], POSITION=f(V), NORMAL=norm(d(NN))))
            nm = f"{nd[5:] if nd else name}_LOD{l}"; G.node(nm, q, mesh=G.mesh(nm, prims)); n += len(prims)
        calls.append(n)
    for s, nd, W in sockets: q, B = at(nd); L = B.inverted() @ W; G.node(s, q, translation=YUP @ np.array(L.to_translation()), rotation=quat(L))
    return G.save(path), calls


def panes(parts):
    """Glass stays out of the atlas: one set per part and material, the same vertices in the far levels but fewer triangles."""
    out = {}
    for p in parts:
        for i in range(len(p["names"])):
            k = p["glass"] & (p["mi"] == i)
            if not k.any(): continue
            v, t = np.unique(p["T"][k], return_inverse=True); t = t.reshape(-1, 3); N = np.zeros((len(v), 3)); [np.add.at(N, t[:, c], p["CN"][k][:, c]) for c in range(3)]; out.setdefault((p["node"], p["names"][i]), []).append((p["V"][v], t, norm(N)))
    r = {}
    for key, L in out.items():
        o = np.cumsum([0] + [len(a[0]) for a in L]); V, F, N = np.concatenate([a[0] for a in L]), np.concatenate([a[1] + b for a, b in zip(L, o)]), np.concatenate([a[2] for a in L]); M = dict(P=V, N=N, U=np.zeros((len(V), 2))); keep = list(TRIS); TRIS[:] = [0] * 9; LL, _ = reduce(M, F, False); TRIS[:] = keep; r[key] = []
        for I in LL: v, t = np.unique(I, return_inverse=True); r[key].append((V[v], t.reshape(-1, 3), N[v]))
    return r


def main():
    parts, pivots, sockets, col = load(); name = os.path.splitext(os.path.basename(SRC))[0]
    total, kept = (sum(len(p["T"]) for p in parts),) * 2
    if O["keep"] == "1": [p.update(seen=np.ones(len(p["T"]), bool)) for p in parts]
    else: total, kept = visible(parts)
    ob, use, mats = join(parts); used, density = unwrap(ob, use, parts); info = {m.name: [f(principled(m).inputs[k].default_value) for k, f in (("Base Color", lambda c: list(c)[:3]), ("Roughness", float), ("Alpha", float), ("Transmission Weight", float))] for p in parts for m in p["mats"] if is_glass(m)}
    maps = bake(ob, parts, mats); M, I = weld(parts); L, r = reduce(M, I); glassy = panes(parts); cover = maps["cover"]; G, ok = norm(maps["smooth"] * 2 - 1), cover > .5; lods = []
    for l, J in enumerate(L):
        N = fit(M, J, G, ok); T = tangents(M["P"], N, M["U"], J); lods.append((J, N, T))
        if l == 0: first = N, T; G, ok = interpolate(N, M["U"], J, SIZE); G = norm(G)          # the normal map belongs to level 0, so the others follow its shading
    n, k = normal_map(M, L[0], *first, maps["nrm"] * 2 - 1, cover); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055); orm = maps["orm"].copy(); orm[..., 0] = maps["ao"]
    pics = dict(base=srgb(np.clip(fill(maps["base"], cover), 0, 1)), orm=fill(orm, cover), nrm=norm(fill(n, k.astype(np.float32))) * .5 + .5)
    if "emit" in maps: e = fill(maps["emit"], cover); s = float(max(np.percentile(e, 99.99), 1.0)); pics.update(emit=srgb(np.clip(e / s, 0, 1)), emit_strength=s)
    size, calls = write(os.path.join(OUT, name + ".glb"), name, M, lods, pics, glassy, pivots, sockets, info)
    if O["split"] == "1": [write(os.path.join(OUT, f"lod{l}.glb"), name, M, lods, pics, glassy, pivots, sockets, info, l) for l in range(len(lods))]
    if col:
        g = Glb("osco-skills bake_hero"); [g.node(n, mesh=g.mesh(n, [g.primitive(T, None, POSITION=V @ YUP.T)])) for n, V, T in col]; g.save(os.path.join(OUT, "collision.glb"))
    rows = []
    for l, (J, q) in enumerate(zip(L, r)): rows.append(dict(level=l, triangles=len(J) + sum(len(g[l][1]) for g in glassy.values()), draw_calls=calls[l], wanted_from_m=DIST[l], error_mm=round(q["error"] * 1000, 3), one_pixel_from_m=round(q["error"] * PX / float(O["pixels"]), 2)))
    need = PX / DIST[0]; rep = dict(source=os.path.basename(SRC), blender=bpy.app.version_string, source_triangles=total, visible_triangles=kept, levels=rows, texture=SIZE, texels_per_m=round(density), texels_per_m_needed=round(need), sharp_from_m=round(PX / density, 2), atlas_used=round(used, 2), megabytes=round(size / 1e6, 2), sockets=[s[0] for s in sockets], moving_parts=[n[5:] for n in M["names"] if n], settings=O)
    json.dump(rep, open(os.path.join(OUT, "report.json"), "w"), indent=1, default=float); [os.remove(os.path.join(TMP, f)) for f in os.listdir(TMP)]; os.rmdir(TMP)
    log(f"{name}.glb {size / 1e6:.1f} MB"); [print(f"   level {q['level']}: {q['triangles']} triangles, {q['draw_calls']} draw calls, off by {q['error_mm']} mm, which is one pixel from {q['one_pixel_from_m']} m" + (f", over the limit of {TRIS[q['level']]}" if 0 < TRIS[q["level"]] < q["triangles"] else "")) for q in rows]
    print(f"   texture is sharp from {rep['sharp_from_m']} m" + ("" if density >= need else f", but level 0 is meant for {DIST[0]} m: use a larger texture, fewer hidden parts or dense= for the parts that matter"))


if __name__ == "__main__": main()
