"""Bakes the light of a scene that stands still: a lightmap for the scene itself, and a grid of light for everything that moves through it.

    python bake_light.py scene.glb out/light  [name=value ...]          with the bpy package (pip install bpy)
    blender -b -P bake_light.py -- scene.blend out/light                with the Blender app
    python bake_light.py example out/light                              a small yard to try it with

  sun=-40:35:4:fff0d8:2     direction (degrees from -Z to +X), height, strength, color, width in degrees. sun=none for a cloudy day
  sky=8fb4d8:d9e2e6:6b6a5e:1    color above, at the horizon, below, strength. Or sky=file.hdr:1
                            A .blend keeps its own sun, lamps and world unless these are given
  moves=car,door            objects whose names contain these words are left out
  size=2048                 pixels of the lightmap     detail=hut:2,cliff:.5   more or fewer pixels for some objects
  samples=256               light paths per pixel. 32 for a first look
  probe=1.5  probeh=1       metres between the points of the grid, sideways and upwards     box=x0,y0,z0,x1,y1,z1   only here, three.js axes
  views=3                   reference pictures to compare the game with, or "x,y,z>x,y,z;…" = from > to     balls=6   white balls in them, lit by the grid

Writes static.glb (with a second set of UVs), lightmap.png, volume.bin, light.json and reference_<n>.png. baked-light.mjs shows them in three.js.
The idea of six small plates per point that no ray can see comes from pipeline/light in RallyBench, https://github.com/matthewthedude/rallybench
Copyright (c) 2026 @matthewabides, MIT licence, see LICENSE-rallybench.txt."""
import json, logging, math, os, sys, time, warnings
warnings.filterwarnings("ignore", category=DeprecationWarning); logging.disable(logging.INFO)
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

A = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
O = dict(a.split("=", 1) for a in A if "=" in a); W = [a for a in A if "=" not in a]
if len(W) < 2: print(__doc__); sys.exit(2)
SRC, OUT = W[0], os.path.abspath(W[1]); os.makedirs(OUT, exist_ok=True); T0 = time.time()
log = lambda *a: print(f"[{time.time() - T0:5.0f} s]", *a, flush=True)
SIX = [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]                                          # +X -X +Y -Y +Z -Z in three.js axes
to_blender = lambda p: Vector((p[0], -p[2], p[1])); to_three = lambda p: (p[0], p[2], -p[1])
linear = lambda h: [((c / 12.92) if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))]


# ---------------------------------------------------------------- the scene
def example():
    def mat(name, color, metal=0.0, rough=.9):
        m = bpy.data.materials.new(name); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"); b.inputs["Base Color"].default_value = (*linear(color), 1); b.inputs["Metallic"].default_value = metal; b.inputs["Roughness"].default_value = rough; return m
    def box(name, x, y, z, w, h, d, m, turn=0):
        bpy.ops.mesh.primitive_cube_add(size=1, location=to_blender((x, y + h / 2, z)), rotation=(0, 0, math.radians(turn))); o = bpy.context.object; o.name = name; o.scale = (w, d, h); o.data.materials.append(m); return o
    bpy.ops.mesh.primitive_plane_add(size=16); g = bpy.context.object; g.name = "ground"; g.data.materials.append(mat("sand", "b9a98a")); plaster, red, wood, blue, steel = mat("plaster", "e6dfd2"), mat("red wall", "b8402c"), mat("wood", "6d4a2f"), mat("blue door", "2f5f8f"), mat("steel", "b9bcc0", 1, .35)
    box("wall back", 0, 0, -5, 9, 3.2, .3, plaster); box("wall red", -4.35, 0, -1.5, .3, 3.2, 6.7, red); box("roof", -2.4, 3.2, -3.2, 4.2, .15, 3.8, wood); box("post", -.5, 0, -1.5, .22, 3.2, .22, wood); box("bench", -2.6, 0, -4.2, 2.2, .45, .6, wood); box("door", 2.2, 0, -4.8, 1.2, 2.3, .12, blue)
    for i in range(4): box(f"step {i}", 3.4, 0, 1.2 - i * .4, 1.8, .22 * (i + 1), .4, plaster)
    box("crate", 1.0, 0, -2.6, .9, .9, .9, wood, 25); box("barrel", -.9, 0, 1.6, .7, 1.0, .7, steel, 40)


def load():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if SRC == "example": example()
    elif SRC.lower().endswith(".blend"): bpy.ops.wm.open_mainfile(filepath=os.path.abspath(SRC))
    elif SRC.lower().endswith((".glb", ".gltf")): bpy.ops.import_scene.gltf(filepath=os.path.abspath(SRC))
    else: sys.exit(f"bake_light: {SRC} is no .blend, .glb or .gltf")
    words = [w for w in O.get("moves", "").lower().split(",") if w]; S = bpy.context.scene
    for o in list(S.objects):                                                                                          # everything becomes one plain mesh per object, instances get their own light
        if o.type in ("LIGHT", "CAMERA"): continue
        if any(w in o.name.lower() for w in words): o.hide_render = True; o["moves"] = True
    dg = bpy.context.evaluated_depsgraph_get(); made = []
    for i in dg.object_instances:
        o = i.object; src = i.parent.original if i.is_instance and i.parent else o.original
        if o.type != "MESH" or o.hide_render or src.get("moves") or src.hide_render or (not i.is_instance and not o.original.visible_get()): continue
        me = bpy.data.meshes.new_from_object(o, preserve_all_data_layers=True, depsgraph=dg); M = i.matrix_world.copy(); me.transform(M)
        if M.determinant() < 0: me.flip_normals()
        if len(me.polygons): made.append((o.name, me))
        else: bpy.data.meshes.remove(me)
    if not made: sys.exit("bake_light: there is nothing to bake")
    for o in [o for o in bpy.data.objects if o.type != "LIGHT"]:
        if o.type == "CAMERA" and O.get("views", "") == "cameras": continue
        bpy.data.objects.remove(o)
    out = []
    for name, me in made: o = bpy.data.objects.new(name, me); S.collection.objects.link(o); out.append(o)
    for o in out:
        if not o.data.materials: o.data.materials.append(bpy.data.materials.get("plain") or bpy.data.materials.new("plain"))
    bpy.context.view_layer.update(); return out


def light():
    """Sun and sky. Returns what the game has to know about them."""
    S = bpy.context.scene; lamps = [o for o in S.objects if o.type == "LIGHT"]; own = SRC.lower().endswith(".blend"); sun = next((o for o in lamps if o.data.type == "SUN"), None)
    if "sun" in O or not (own and lamps):
        if sun: bpy.data.objects.remove(sun); sun = None
        if O.get("sun") != "none":
            az, el, power, color, width = (O.get("sun", "-40:35:4:fff0d8:2").split(":") + ["", "", "", ""])[:5]; d = bpy.data.lights.new("Sun", "SUN"); sun = bpy.data.objects.new("Sun", d); S.collection.objects.link(sun); a, e = math.radians(float(az)), math.radians(float(el or 35))
            to = Vector(to_blender((math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)))); sun.rotation_euler = to.to_track_quat("Z", "Y").to_euler(); d.energy = float(power or 4); d.color = linear(color or "fff0d8"); d.angle = math.radians(float(width or 2))
    sky = None
    if "sky" in O or not (own and S.world):
        q = O.get("sky", "8fb4d8:d9e2e6:6b6a5e:1"); w = S.world = bpy.data.worlds.new("Sky"); w.use_nodes = True; N, K = w.node_tree.nodes, w.node_tree.links; N.clear(); bg, out = N.new("ShaderNodeBackground"), N.new("ShaderNodeOutputWorld"); K.new(bg.outputs[0], out.inputs[0])
        if ".hdr" in q.lower() or ".exr" in q.lower():
            f, _, p = q.rpartition(":"); f, p = (q, 1) if not f or not p.replace(".", "", 1).isdigit() else (f, float(p)); t = N.new("ShaderNodeTexEnvironment"); t.image = bpy.data.images.load(os.path.abspath(f)); K.new(t.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = p
        else:
            top, mid, low, p = (q.split(":") + ["1"])[:4]; sky = dict(top=linear(top), horizon=linear(mid), ground=linear(low), strength=float(p)); c, s, r = N.new("ShaderNodeTexCoord"), N.new("ShaderNodeSeparateXYZ"), N.new("ShaderNodeValToRGB"); m = N.new("ShaderNodeMapRange"); m.inputs[1].default_value = -1; K.new(c.outputs["Generated"], s.inputs[0]); K.new(s.outputs[2], m.inputs[0]); K.new(m.outputs[0], r.inputs[0]); K.new(r.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = float(p)
            e = r.color_ramp.elements; e[0].position, e[1].position = .49, 1.0; e[0].color, e[1].color = (*sky["ground"], 1), (*sky["top"], 1); q = e.new(.5); q.color = (*sky["horizon"], 1)
    if sky is None and S.world:                                                                                          # one plain color all round can be shown by the game as well
        b = next((n for n in (S.world.node_tree.nodes if S.world.node_tree else []) if n.type == "BACKGROUND"), None)
        if b and not b.inputs[0].is_linked: c = [float(x) for x in b.inputs[0].default_value[:3]]; sky = dict(top=c, horizon=c, ground=c, strength=float(b.inputs[1].default_value))
    bpy.context.view_layer.update(); info = dict(sun=None, sky=sky)
    if sun: d = sun.matrix_world.to_3x3() @ Vector((0, 0, 1)); info["sun"] = dict(direction=[round(x, 5) for x in to_three(d.normalized())], color=[round(x, 4) for x in sun.data.color], intensity=round(sun.data.energy * 2 ** getattr(sun.data, "exposure", 0), 4))
    return sun, info


def cycles(samples):
    S = bpy.context.scene; S.render.engine = "CYCLES"; c = S.cycles; c.samples = samples; c.use_adaptive_sampling = False; c.max_bounces = c.diffuse_bounces = 8; c.sample_clamp_indirect = 20; c.caustics_reflective = c.caustics_refractive = False
    try:
        p = bpy.context.preferences.addons["cycles"].preferences
        for kind in ("OPTIX", "CUDA", "METAL", "HIP", "ONEAPI"):
            try: p.compute_device_type = kind
            except TypeError: continue
            p.get_devices(); on = [d for d in p.devices if d.type == kind]
            if on:
                for d in p.devices: d.use = d.type == kind
                c.device = "GPU"; return kind
    except (KeyError, AttributeError): pass
    return "processor"


# ---------------------------------------------------------------- receivers: seen by nobody, white, they only collect light
def receiver(name, me, w, h):
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree.nodes; N.clear(); b, o, t = N.new("ShaderNodeBsdfDiffuse"), N.new("ShaderNodeOutputMaterial"), N.new("ShaderNodeTexImage"); b.inputs[0].default_value = (1, 1, 1, 1); m.node_tree.links.new(b.outputs[0], o.inputs[0]); im = bpy.data.images.new(name, w, h, alpha=True, float_buffer=True); im.colorspace_settings.name = "Non-Color"; t.image = im; N.active = t
    me.materials.clear(); me.materials.append(m); me.polygons.foreach_set("material_index", np.zeros(len(me.polygons), np.int32)); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    for k in ("diffuse", "glossy", "transmission", "volume_scatter", "shadow"): setattr(ob, "visible_" + k, False)            # still seen by the camera: Blender 4.5 leaves out what nothing can see
    return ob, im


def bake(ob, im, parts, margin=0):
    """parts: DIRECT, INDIRECT. Light as a white surface would show it (irradiance / pi)."""
    for o in bpy.context.selected_objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob; a = np.zeros(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_set(a); bpy.ops.object.bake(type="DIFFUSE", pass_filter=set(parts), margin=margin, use_clear=True); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)


def unwrap(objects, size):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objects:
        L = o.data.uv_layers
        if not len(L): L.new(name="UVMap")
        while len(L) > 1: L.remove(L[-1])
        L.new(name="Light"); L.active = L["Light"]; o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]; margin = 4 / size; bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=margin); bpy.ops.uv.select_all(action="SELECT"); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode="OBJECT")
    words = [q.split(":") for q in O.get("detail", "").split(",") if ":" in q]
    for o in objects:
        for word, k in words:
            if word.lower() in o.name.lower(): d = o.data.uv_layers["Light"].data; u = np.empty(len(d) * 2, np.float32); d.foreach_get("uv", u); d.foreach_set("uv", u * float(k))
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.select_all(action="SELECT"); bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=margin); bpy.ops.object.mode_set(mode="OBJECT")
    area = used = 0
    for o in objects:
        me = o.data; me.calc_loop_triangles(); t = np.array([q.loops for q in me.loop_triangles]).reshape(-1, 3); u = np.empty(len(me.loops) * 2, np.float32); me.uv_layers["Light"].data.foreach_get("uv", u); u = u.reshape(-1, 2)[t]; a, b = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]; used += np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum() / 2; area += sum(p.area for p in me.polygons)
    return area, float(used)


def soften(a, mask, sigma=1.6):
    """A little blur inside the islands against the grain. They are four pixels apart, so nothing comes over from the next one."""
    k = np.exp(-np.arange(-3, 4) ** 2 / (2 * sigma ** 2)); m = mask.astype(np.float32)[..., None]; x, n = a * m, m
    for ax in (0, 1): x = sum(np.roll(x, i - 3, ax) * k[i] for i in range(7)); n = sum(np.roll(n, i - 3, ax) * k[i] for i in range(7))
    return np.where(mask[..., None], x / np.maximum(n, 1e-6), a)


def spread(a, mask, n=6):
    """Colors run over the edges of the islands, else dark lines appear at the seams."""
    a, mask = a.copy(), mask.copy()
    for _ in range(n):
        s = np.zeros_like(a); c = np.zeros(mask.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)): q = np.roll(mask, (dy, dx), (0, 1)); s += np.roll(a, (dy, dx), (0, 1)) * q[..., None]; c += q
        k = ~mask & (c > 0); a[k] = s[k] / c[k][:, None]; mask |= k
    return a


def save_png(name, a):
    """a: 0..1, rows from below, values as they stand in the file."""
    h, w = a.shape[:2]; im = bpy.data.images.new("save", w, h, alpha=False); im.colorspace_settings.name = "sRGB"; im.pixels.foreach_set(np.dstack([a, np.ones((h, w), np.float32)]).astype(np.float32).ravel()); im.filepath_raw = os.path.join(OUT, name); im.file_format = "PNG"; im.save(); bpy.data.images.remove(im)


srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)


# ---------------------------------------------------------------- the grid
def grid(objects, sun, samples):
    P = np.concatenate([np.array([v.co for v in o.data.vertices]) for o in objects]); lo, hi = P.min(0), P.max(0); lo3, hi3 = np.array([lo[0], lo[2], -hi[1]]), np.array([hi[0], hi[2], -lo[1]]); side, up = float(O.get("probe", 1.5)), float(O.get("probeh", 1))
    if "box" in O: b = [float(x) for x in O["box"].split(",")]; lo3, hi3 = np.array(b[:3]), np.array(b[3:])
    else: lo3[1] += .1; hi3[1] = max(hi3[1] + .5, lo3[1] + 2)
    step = np.array([side, up, side]); n = np.maximum(np.ceil((hi3 - lo3) / step).astype(int) + 1, 2); step = (hi3 - lo3) / (n - 1); total = int(n.prod()); log(f"grid of {n[0]} x {n[1]} x {n[2]} = {total} points")
    if total > 60000: sys.exit("bake_light: too many points. Give a larger probe= or a smaller box=")
    # order: up, z, x as in the file; places in three.js axes
    iy, iz, ix = np.meshgrid(*(np.arange(k) for k in (n[1], n[2], n[0])), indexing="ij"); at = lo3 + np.stack([ix, iy, iz], -1).reshape(-1, 3) * step
    bm = bmesh.new()
    for o in objects: bm.from_mesh(o.data)
    tree = BVHTree.FromBMesh(bm); bm.free(); rnd = np.random.default_rng(1); dirs = [Vector(d).normalized() for d in rnd.normal(size=(26, 3))]
    good = np.ones(total, bool); seen = np.ones(total, np.float32)
    for i, p in enumerate(at):
        q = to_blender(p); back = near = 0
        for d in dirs:
            h = tree.ray_cast(q, d)
            if h[0] is not None and h[1].dot(d) > 0: back += 1
        good[i] = back < 9                                                                                              # a third of all rays meets the inside of a surface: the point is in a wall or under the ground
    if sun:
        M = sun.matrix_world.to_3x3(); r = math.tan(sun.data.angle / 2); D = [(M @ Vector((r * math.sqrt((k + .5) / 16) * math.cos(k * 2.39996), r * math.sqrt((k + .5) / 16) * math.sin(k * 2.39996), 1))).normalized() for k in range(16)]; off = [to_blender(((a - .5) * step[0] * .6, 0, (b - .5) * step[2] * .6)) for a, b in ((.5, .5), (0, .2), (1, .3), (.3, 1), (.8, .9))]
        for i, p in enumerate(at):
            q = to_blender(p); hit = [tree.ray_cast(q + off[k % 5] if tree.ray_cast(q, off[k % 5].normalized(), off[k % 5].length)[0] is None or k % 5 == 0 else q, d)[0] is None for k, d in enumerate(D)]; seen[i] = sum(hit) / 16
    log(f"{(~good).sum()} points inside walls or under the ground, they take the light of their neighbours")
    # six plates of 2 cm per point, each with 3 x 3 pixels
    side_n = int(math.ceil(math.sqrt(total * 6))); W3 = side_n * 3; V = np.zeros((total * 6 * 4, 3), np.float32); U = np.zeros((total * 6 * 4, 2), np.float32); B = np.array([to_blender(p) for p in at])
    for k, d in enumerate(SIX):
        z = to_blender(d); x = z.orthogonal().normalized(); y = z.cross(x); idx = np.arange(total) * 6 + k; cx, cy = idx % side_n, idx // side_n
        for c, (a, b) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))): V[idx * 4 + c] = B + np.array(x * a + y * b) * .01; U[idx * 4 + c, 0] = (cx + (a + 1) / 2) / side_n; U[idx * 4 + c, 1] = (cy + (b + 1) / 2) / side_n
    me = bpy.data.meshes.new("plates"); me.from_pydata(V.tolist(), [], np.arange(total * 24).reshape(-1, 4).tolist()); me.uv_layers.new(name="UVMap").data.foreach_set("uv", U.ravel()); me.update(); ob, im = receiver("plates", me, W3, W3); cycles(max(16, samples // 3)); a = bake(ob, im, ("INDIRECT",))[..., :3].copy()
    if sun: sun.hide_render = True                                                                                      # the sun itself is not in the grid, the game shines it on what moves
    a += bake(ob, im, ("DIRECT",))[..., :3]
    if sun: sun.hide_render = False
    bpy.data.objects.remove(ob); L = a.reshape(side_n, 3, side_n, 3, 3).mean((1, 3)).reshape(-1, 3)[:total * 6].reshape(n[1], n[2], n[0], 6, 3); g, s = good.reshape(n[1], n[2], n[0]).copy(), seen.reshape(n[1], n[2], n[0]).copy()
    for _ in range(int(n.max())):                                                                                       # light of the free neighbours for the points in walls
        if g.all(): break
        c = np.zeros(g.shape, np.float32); q, t = np.zeros_like(L), np.zeros_like(s)
        for ax in range(3):
            for d in (1, -1):
                m = np.roll(g, d, ax).copy(); e = [slice(None)] * 3; e[ax] = 0 if d == 1 else -1; m[tuple(e)] = False; c += m; q += np.roll(L, d, ax) * m[..., None, None]; t += np.roll(s, d, ax) * m
        k = ~g & (c > 0); L[k] = q[k] / c[k][:, None, None]; s[k] = t[k] / c[k]; g |= k
    vol = np.concatenate([np.concatenate([L[..., k, :], s[..., None]], -1) for k in range(6)], 0).astype(np.float16); vol.tofile(os.path.join(OUT, "volume.bin"))
    return dict(size=[int(x) for x in n], origin=[round(float(x), 4) for x in lo3], step=[round(float(x), 5) for x in step], file="volume.bin"), np.concatenate([at, seen[:, None]], 1)[good.ravel()], tree


# ---------------------------------------------------------------- pictures to compare with
def references(objects, free, tree, samples):
    S = bpy.context.scene; P = np.concatenate([np.array([v.co for v in o.data.vertices]) for o in objects]); lo, hi = P.min(0), P.max(0); q = O.get("views", "3"); size = np.linalg.norm((hi - lo)[:2]); mid = (lo + hi) / 2; views = []; count = int(O.get("balls", 6)); balls = []
    eye = min(1.6 + lo[2], hi[2] + 1); F = np.array([to_blender(p[:3]) for p in free]); lit = np.array([p[3] for p in free])
    if ">" in q: views = [([float(x) for x in a.split(",")], [float(x) for x in b.split(",")]) for a, b in (v.split(">") for v in q.split(";"))]
    else:
        aim = Vector((mid[0], mid[1], eye * .55 + lo[2] * .45))
        for i in range(int(q)):                                                                                         # from all round, but not with a wall before the nose
            a = i * 2.2 + .6; want = np.array([mid[0] + math.sin(a) * size * .33, mid[1] - math.cos(a) * size * .33, eye]); best = None
            for k in np.argsort(np.linalg.norm((F - want) * (1, 1, 3), axis=1))[:200]:
                d = aim - Vector(F[k]); way = tree.ray_cast(Vector(F[k]), d.normalized())[3] or 1e9
                if tree.find_nearest(Vector(F[k]))[3] < .3: continue
                if best is None or way > best[0]: best = (way, k)
                if way > .6 * d.length and d.length > 1: break
            if best: views.append((to_three(F[best[1]]), to_three(aim)))
    if not views: return []
    order = np.random.default_rng(4).permutation(len(F)); dark, bright = [i for i in order if lit[i] < .1], [i for i in order if lit[i] > .9]; order = [i for n in range(len(F)) for q in (dark, bright) if n < len(q) for i in (q[n],)] if dark and bright else order
    for i in order:                                                                                                     # white balls where there is room, in shade and in the sun, not too close together
        p = Vector(F[i]) + Vector((.13, .21, -.1))
        if len(balls) >= count: break
        e = to_blender(views[len(balls) % len(views)][0]); d = p - e; look = (to_blender(views[len(balls) % len(views)][1]) - e).normalized()
        if d.normalized().dot(look) < .8 or p.z < lo[2] + .3 or p.z > lo[2] + 2.4 or d.length < 1.5 or d.length > size * .8 or tree.find_nearest(p)[3] < .32 or tree.ray_cast(e, d.normalized(), d.length)[0] is not None or any((p - b).length < 1.0 for b in balls) or any((p - to_blender(v[0])).length < 1 for v in views): continue
        balls.append(p)
    m = bpy.data.materials.new("ball"); m.use_nodes = True; N = m.node_tree.nodes; N.clear(); b, o = N.new("ShaderNodeBsdfDiffuse"), N.new("ShaderNodeOutputMaterial"); b.inputs[0].default_value = (.8, .8, .8, 1); m.node_tree.links.new(b.outputs[0], o.inputs[0]); made = []
    for p in balls: bpy.ops.mesh.primitive_uv_sphere_add(radius=.22, location=p, segments=48, ring_count=24); ob = bpy.context.object; bpy.ops.object.shade_smooth(); ob.data.materials.append(m); ob.visible_diffuse = ob.visible_glossy = ob.visible_shadow = False; made.append(ob)
    cam = bpy.data.objects.new("view", bpy.data.cameras.new("view")); S.collection.objects.link(cam); S.camera = cam; cam.data.sensor_fit = "VERTICAL"; cam.data.angle = math.radians(60); r = S.render; r.resolution_x, r.resolution_y, r.resolution_percentage = 960, 540, 100; r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGB"; r.dither_intensity = 0; S.view_settings.view_transform = "Standard"; S.view_settings.look = "None"; S.view_settings.exposure = 0; S.view_settings.gamma = 1; S.cycles.use_denoising = False
    cycles(max(64, samples)); out = []
    for i, (a, t) in enumerate(views): e, t2 = to_blender(a), to_blender(t); cam.location = e; cam.rotation_euler = (t2 - e).to_track_quat("-Z", "Y").to_euler(); r.filepath = os.path.join(OUT, f"reference_{i}.png"); bpy.ops.render.render(write_still=True); out.append(dict(position=[round(float(x), 4) for x in a], target=[round(float(x), 4) for x in t], fov=60, picture=f"reference_{i}.png")); log("reference", i)
    for ob in made: bpy.data.objects.remove(ob)
    return out, [[round(float(x), 4) for x in to_three(p)] for p in balls]


def main():
    objects = load(); sun, info = light(); size, samples = int(O.get("size", 2048)), int(O.get("samples", 256)); log(f"{len(objects)} objects, {sum(len(o.data.polygons) for o in objects)} faces")
    area, used = unwrap(objects, size); texel = math.sqrt(area / max(used, 1e-9)) / size; log(f"{area:.0f} m² on {used:.0%} of the lightmap: one pixel is {texel * 100:.1f} cm")
    where = cycles(samples); me = [o.data.copy() for o in objects]; bm = bmesh.new()
    for q in me: bm.from_mesh(q)
    all_ = bpy.data.meshes.new("receiver")
    bm.to_mesh(all_); bm.free(); all_.uv_layers.active = all_.uv_layers["Light"]; normals = np.empty(len(all_.vertices) * 3, np.float32); co = np.empty_like(normals)
    # a hair above the surfaces, so that their own faces are not in the way: every face on its own, moved along its normal
    bm = bmesh.new(); bm.from_mesh(all_); uv = bm.loops.layers.uv["Light"]; bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if not e.smooth or not all(f.smooth for f in e.link_faces)]); bm.normal_update(); lift = min(.002, texel * .1)
    for v in bm.verts: v.co += v.normal * lift
    bm.to_mesh(all_); bm.free(); ob, im = receiver("receiver", all_, size, size); all_.uv_layers.active = all_.uv_layers["Light"]; all_.uv_layers["Light"].active_render = True
    # lamps and sun make sharp shadows and little grain, sky and bounced light the opposite: they are baked apart, and only the second part is smoothed
    S = bpy.context.scene; world, lamps = S.world, [o for o in S.objects if o.type == "LIGHT" and not o.hide_render]; S.world = bpy.data.worlds.new("Dark"); S.world.color = (0, 0, 0); S.world.use_nodes = False; a = bake(ob, im, ("DIRECT",)); mask = a[..., 3] > .5; sharp = a[..., :3].copy(); S.world = world
    for o in lamps: o.hide_render = True
    L = bake(ob, im, ("DIRECT",))[..., :3].copy()
    for o in lamps: o.hide_render = False
    L += bake(ob, im, ("INDIRECT",))[..., :3]; log(f"lightmap done on the {where}, {samples} samples"); bpy.data.objects.remove(ob); L = spread(soften(L, mask) + sharp, mask); top = float(np.percentile(L[mask], 99.9)); scale = max(top, .05); save_png("lightmap.png", srgb(np.clip(L / scale, 0, 1)))
    dark = float((L[mask].max(-1) < scale * .004).mean()); info["lightmap"] = dict(file="lightmap.png", size=size, scale=round(scale, 5), texel=round(texel, 4)); log(f"brightest {top:.2f}, average {L[mask].mean():.2f}, {dark:.1%} black")
    if dark > .25: log("LOOK: more than a quarter is black. Faces may point inwards, or lie inside each other")
    info["volume"], free, tree = grid(objects, sun, samples); log("grid done"); r = references(objects, free, tree, samples)
    if r: info["views"], info["balls"] = r
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objects: o.select_set(True); o.data.uv_layers.active = o.data.uv_layers[0]
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "static.glb"), export_format="GLB", use_selection=True, export_apply=False, export_yup=True, export_cameras=False, export_lights=False, export_animations=False); json.dump(info, open(os.path.join(OUT, "light.json"), "w"), indent="\t")
    log("written: " + ", ".join(f"{f} {os.path.getsize(os.path.join(OUT, f)) // 1024} kB" for f in ("static.glb", "lightmap.png", "volume.bin")))


main()
