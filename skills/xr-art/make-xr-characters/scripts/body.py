"""Get a rigged character GLB ready for a game, and show what is wrong with it. Needs Blender 4.5 or newer.

  blender -b --factory-startup --python-exit-code 1 -P body.py -- in.glb out.glb height=0.8 [options]
  python body.py in.glb out.glb height=0.8 [options]          with "pip install bpy"

  height=0.8          meters from the feet to the top of the head
  texture=1024        size of the new texture
  margin=8            pixels of color around every texture island, which removes the cracks seen from a distance
  triangles=3500      upper limit
  need=head,hand_l    bones the game looks up. Exact names
  bones=map.json      optional {"old name": "new name"}
  colors=shirt:#00a0a0,trousers:#c000c0   marker colors the game will replace. Reports how much of the body each covers
  preview=folder      pictures from three sides and in a bent pose

Writes one skinned mesh with one texture, feet on the floor, without clips. Prints a report and exits with 1 if something has to be fixed."""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
paths, opts = [a for a in argv if "=" not in a], dict(a.split("=", 1) for a in argv if "=" in a)
if len(paths) != 2 or "height" not in opts:
    sys.exit(__doc__)
SIZE, MARGIN = int(opts.get("texture", 1024)), int(opts.get("margin", 8))
bad, notes = [], []


def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(path))
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)
    # The importer adds small meshes as bone shapes. The body is what has vertex groups.
    for o in [o for o in bpy.data.objects if o.type == "MESH" and not o.vertex_groups]:
        bpy.data.objects.remove(o, do_unlink=True)
    meshes, rigs = [[o for o in bpy.data.objects if o.type == kind] for kind in ("MESH", "ARMATURE")]
    if len(meshes) != 1 or len(rigs) != 1:
        sys.exit(f"Expected one skinned mesh and one skeleton, got {len(meshes)} and {len(rigs)}")
    rigs[0].animation_data_clear()
    return meshes[0], rigs[0]


def points(mesh):
    return np.array([mesh.matrix_world @ v.co for v in mesh.data.vertices])


def picture(mesh):
    """The color texture as rows from the bottom up, in sRGB."""
    for node in mesh.data.materials[0].node_tree.nodes:
        if node.type == "TEX_IMAGE" and node.image:
            w, h = node.image.size
            data = np.empty(w * h * 4, dtype=np.float32)
            node.image.pixels.foreach_get(data)
            return node, data.reshape(h, w, 4)[:, :, :3].copy()
    sys.exit("The body has no color texture")


def corners(mesh):
    """Triangles as vertex indices and texture coordinates."""
    mesh.data.calc_loop_triangles()
    uv = np.empty(len(mesh.data.loops) * 2, dtype=np.float32)
    mesh.data.uv_layers.active.data.foreach_get("uv", uv)
    loops = np.array([t.loops for t in mesh.data.loop_triangles])
    return np.array([t.vertices for t in mesh.data.loop_triangles]), uv.reshape(-1, 2)[loops]


def sample(image, uv):
    h, w = image.shape[:2]
    x, y = np.clip(uv[..., 0] * w - .5, 0, w - 1), np.clip(uv[..., 1] * h - .5, 0, h - 1)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    x1, y1, fx, fy = np.minimum(x0 + 1, w - 1), np.minimum(y0 + 1, h - 1), (x - x0)[..., None], (y - y0)[..., None]
    return (image[y0, x0] * (1 - fx) + image[y0, x1] * fx) * (1 - fy) + (image[y1, x0] * (1 - fx) + image[y1, x1] * fx) * fy


def seams(mesh, image):
    """Average brightness step across texture seams, close up and far away. Far away the texture is shrunk and neighbors on it mix."""
    tris, uv = corners(mesh)
    place = {}
    keys = [tuple(np.round(v, 5)) for v in points(mesh)]
    for tri, coords in zip(tris, uv):
        for a, b in ((0, 1), (1, 2), (2, 0)):
            edge = (keys[tri[a]], keys[tri[b]])
            flip = edge[0] > edge[1]
            place.setdefault(edge[::-1] if flip else edge, []).append((coords[b], coords[a]) if flip else (coords[a], coords[b]))
    pairs = [p for p in place.values() if len(p) == 2 and max(np.abs(p[0][0] - p[1][0]).max(), np.abs(p[0][1] - p[1][1]).max()) > 1e-4]
    if not pairs:
        return 0, 0
    middle = np.array([[(a + b) / 2 for a, b in p] for p in pairs])
    small, step = image, []
    for level in range(4):
        if level in (0, 3):
            light = sample(small, middle) @ np.array([.2126, .7152, .0722])
            step.append(float(np.abs(light[:, 0] - light[:, 1]).mean()))
        h, w = small.shape[0] // 2 * 2, small.shape[1] // 2 * 2
        small = (small[0:h:2, 0:w:2] + small[1:h:2, 0:w:2] + small[0:h:2, 1:w:2] + small[1:h:2, 1:w:2]) / 4
    return step


def repack(mesh, image):
    """Lay the texture islands out again with room between them, and copy the colors over."""
    _, old = corners(mesh)
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=False, scale=True, margin_method="FRACTION", margin=MARGIN / SIZE)
    bpy.ops.object.mode_set(mode="OBJECT")
    _, new = corners(mesh)
    out, done = np.zeros((SIZE, SIZE, 3), dtype=np.float32), np.zeros((SIZE, SIZE), dtype=bool)
    for source, target in zip(old, new):
        t = target * SIZE - .5
        (x0, y0), (x1, y1) = np.floor(t.min(0)).astype(int), np.ceil(t.max(0)).astype(int)
        xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1, SIZE - 1) + 1), np.arange(max(y0, 0), min(y1, SIZE - 1) + 1))
        (ax, ay), (bx, by), (cx, cy) = t
        area = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(area) < 1e-9 or not xs.size:
            continue
        a = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / area
        b = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / area
        weight = np.stack([a, b, 1 - a - b], -1)
        # A little over the edge, so the border pixels get their own color and not the background.
        inside = (weight > -.35).all(-1) if area and xs.size < 9 else (weight > -.02).all(-1)
        weight = np.clip(weight, 0, 1)
        weight /= weight.sum(-1, keepdims=True)
        out[ys[inside], xs[inside]] = sample(image, (weight @ source)[inside])
        done[ys[inside], xs[inside]] = True
    for _ in range(MARGIN):  # Grow every island outwards by one pixel at a time.
        total, count = np.zeros_like(out), np.zeros((SIZE, SIZE, 1), dtype=np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            near = np.roll(done, (dy, dx), (0, 1))[..., None]
            total += np.roll(out, (dy, dx), (0, 1)) * near
            count += near
        grow = ~done & (count[..., 0] > 0)
        out[grow] = (total / np.maximum(count, 1))[grow]
        done |= grow
    out[~done] = out[done].mean(0)
    return out


def coverage(mesh, image, colors):
    """Share of the body's surface in each marker color. The same rule as recolor.mjs."""
    linear = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    tris, uv = corners(mesh)
    p = points(mesh)[tris]
    area = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1)
    spots = np.array([[1 / 3] * 3, [.6, .2, .2], [.2, .6, .2], [.2, .2, .6]])
    texel = linear(sample(image, np.einsum("sk,tkc->tsc", spots, uv)))
    chroma = texel - texel.mean(-1, keepdims=True)
    strength = np.linalg.norm(chroma, axis=-1)
    share, total = {}, np.zeros(texel.shape[:2])
    for name, value in colors.items():
        marker = linear(np.array([int(value[i:i + 2], 16) / 255 for i in (1, 3, 5)]))
        m = marker - marker.mean()
        alike = (chroma @ m) / np.maximum(strength * np.linalg.norm(m), 1e-6)
        hit = (alike > .94) & (strength > .25 * texel.max(-1))
        share[name] = float((hit.mean(1) * area).sum() / area.sum())
        total += hit
    if (total > 1).mean() > .01:
        bad.append("two marker colors are too alike. Choose colors further apart")
    return share


def front(rig):
    """Which way the toes point, in glTF's terms. Blender's -Y is glTF's +Z."""
    bones = {b.name.lower(): b for b in rig.data.bones}
    for name, toe in bones.items():
        if ("toe" in name or name.startswith("ball")) and toe.parent:
            d = rig.matrix_world.to_3x3() @ (toe.head_local - toe.parent.head_local)
            return "+Z" if -d.y > abs(d.x) else "-Z" if d.y > abs(d.x) else "sideways"


def render(mesh, rig, folder, height):
    scene = bpy.context.scene
    scene.render.engine, scene.cycles.samples, scene.cycles.device = "CYCLES", 12, "CPU"
    scene.render.resolution_x, scene.render.resolution_y = 480, 600
    scene.view_settings.view_transform = "Standard"
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (.8, .8, .8, 1)
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.type, camera.data.ortho_scale = "ORTHO", max(height * 1.35, np.ptp(points(mesh)[:, 0]) * 1.35)
    scene.collection.objects.link(camera)
    scene.camera = camera
    os.makedirs(folder, exist_ok=True)

    def shot(name, angle):
        turn = Matrix.Rotation(math.radians(angle), 4, "Z")
        camera.matrix_world = turn @ Matrix.Translation((0, -height * 4, height * .5)) @ Matrix.Rotation(math.pi / 2, 4, "X")
        scene.render.filepath = os.path.join(os.path.abspath(folder), name)
        bpy.ops.render.render(write_still=True)
    for name, angle in (("front", 0), ("side", 90), ("back", 180)):
        shot(name + ".png", angle)
    # Arms down, elbows and knees bent: this shows torn shoulders and weights on the wrong bone.
    for b in rig.pose.bones:
        n, left = b.name.lower(), "left" in b.name.lower() or b.name.lower().endswith(("_l", ".l"))
        turn = (("Y", 65 if left else -65) if ("upperarm" in n or n.split(":")[-1] in ("leftarm", "rightarm")) else ("X", -50) if "forearm" in n or "lowerarm" in n
                else ("X", -45) if "thigh" in n or "upleg" in n else ("X", 60) if "calf" in n or n.split(":")[-1] in ("leftleg", "rightleg") else ("Z", 35) if n.split(":")[-1] == "head" else None)
        if turn:
            pivot = b.matrix.translation.copy()
            b.matrix = Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(turn[1]), 4, turn[0]) @ Matrix.Translation(-pivot) @ b.matrix
            bpy.context.view_layer.update()
    shot("bent.png", 25)


mesh, rig = load(paths[0])
if "bones" in opts:
    for old, new in json.load(open(opts["bones"])).items():
        if old in rig.data.bones:
            rig.data.bones[old].name = new  # Blender renames the vertex groups too.
for _ in range(2):  # Scale first, then put the feet on the floor.
    p = points(mesh)
    grow = float(opts["height"]) / (p[:, 2].max() - p[:, 2].min())
    move = Matrix.Diagonal((grow, grow, grow, 1)) @ Matrix.Translation((0, 0, -p[:, 2].min()))
    for o in [o for o in bpy.data.objects if o.parent is None]:
        o.matrix_world = move @ o.matrix_world
    bpy.context.view_layer.update()
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

if len(mesh.data.materials) != 1:
    bad.append(f"{len(mesh.data.materials)} materials. Each one is a draw call per eye, so ask for one")
node, image = picture(mesh)
before = seams(mesh, image)
new = repack(mesh, image)
after = seams(mesh, new)
atlas = bpy.data.images.new("body", SIZE, SIZE)
atlas.pixels.foreach_set(np.concatenate([new, np.ones((SIZE, SIZE, 1), dtype=np.float32)], -1).ravel())
atlas.pack()
node.image = atlas
mesh.name = mesh.data.name = "Body"
os.makedirs(os.path.dirname(os.path.abspath(paths[1])), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(paths[1]), export_format="GLB", export_animations=False, export_skins=True, export_morph=False, export_image_format="AUTO")

# Look at the exported file, not at what should be in it.
mesh, rig = load(paths[1])
p, tris = points(mesh), corners(mesh)[0]
names = [b.name for b in rig.data.bones]
missing = [b for b in opts.get("need", "").split(",") if b and b not in names]
if missing:
    bad.append(f"bones missing: {', '.join(missing)}. It has {', '.join(names)}")
if any(c in n for n in names for c in "[].:/ "):
    notes.append("bone names contain characters that three.js drops when it loads them, such as the colon in mixamorig:Head")
if abs(p[:, 2].max() - p[:, 2].min() - float(opts["height"])) > .01 or abs(p[:, 2].min()) > .005:
    bad.append(f"it stands at {p[:, 2].min():.3f} and is {p[:, 2].max() - p[:, 2].min():.3f} m tall")
if len(tris) > int(opts.get("triangles", 3500)):
    bad.append(f"{len(tris)} triangles, limit {opts.get('triangles', 3500)}")
way = front(rig)
if way != "+Z":
    (bad if way else notes).append(f"the toes point to {way}, and a character faces +Z" if way else "no toe bone, so check in the pictures that it faces +Z")
if (p[:, 0].max() - p[:, 0].min()) < .55 * float(opts["height"]):
    notes.append("the arms seem to be down. A T-pose or A-pose bends better")
loose = sum(1 for v in mesh.data.vertices if not .98 < sum(g.weight for g in v.groups) < 1.02)
if loose:
    bad.append(f"{loose} vertices don't fully follow the skeleton")
colors = dict(c.split(":") for c in opts.get("colors", "").split(",") if c)
share = coverage(mesh, picture(mesh)[1], colors) if colors else {}
for name, part in share.items():
    if part < .02:
        bad.append(f"{name} covers {part:.1%} of the body, so its marker color is missing")
if "preview" in opts:
    render(mesh, rig, opts["preview"], float(opts["height"]))
print(json.dumps({"file": paths[1], "triangles": len(tris), "bones": len(names), "facing": way, "kilobytes": round(os.path.getsize(paths[1]) / 1000),
                  "seamStep": {"closeUp": [round(before[0], 4), round(after[0], 4)], "farAway": [round(before[1], 4), round(after[1], 4)]}, "colors": {k: round(v, 3) for k, v in share.items()}}, indent=1))
for text in notes:
    print("NOTE ", text)
for text in bad:
    print("FIX  ", text)
sys.exit(1 if bad else 0)
