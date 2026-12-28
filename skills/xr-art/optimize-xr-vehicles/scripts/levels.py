"""Generate independent levels from a rigid sedan GLB, preserving paint and pivots."""
import json
import sys
import re
from collections import Counter, defaultdict
from pathlib import Path

import bpy


def read_glb(path):
    with path.open("rb") as f:
        if f.read(4) != b"glTF":
            raise ValueError("Expected a GLB")
        f.seek(12)
        length = int.from_bytes(f.read(4), "little")
        f.seek(20)
        return json.loads(f.read(length))


def anchors(doc):
    nodes = doc["nodes"]
    parents = {child: n.get("name") for n in nodes for child in n.get("children", [])}
    return {n["name"]: (parents.get(i), *[n.get(k) for k in
            ("rotation", "translation", "scale", "matrix")])
            for i, n in enumerate(nodes)
            if n.get("name", "").startswith(("NODE_", "SOCKET_"))}


def paint(doc):
    slots = Counter()
    for m in doc.get("materials", []):
        name = m.get("name", "")
        if name.startswith(("Paint_", "Wrap_")):
            tex = m.get("pbrMetallicRoughness", {}).get("baseColorTexture")
            slots[name, None if tex is None else tex.get("texCoord", 0)] += 1
    return slots


def restore_names(path, doc, original):
    # One named Blender material may export twice on different UV channels.
    # Reimport adds .001 to one copy. Keep both channels and restore the public name.
    counts = Counter(m.get("name") for m in original.get("materials", []))
    for m in doc.get("materials", []):
        name = m.get("name", "")
        base = re.sub(r"\.\d{3}$", "", name)
        if base.startswith(("Wrap_", "Paint_")) and counts[base] > 1 and not counts[name]:
            m["name"] = base
    if paint(doc) != paint(original):
        raise ValueError(f"Paint slot or UV channel mismatch in {path}")
    data = path.read_bytes()
    tail = data[20 + int.from_bytes(data[12:16], "little"):]
    payload = json.dumps(doc, separators=(",", ":")).encode()
    payload += b" " * (-len(payload) % 4)
    total = 20 + len(payload) + len(tail)
    path.write_bytes(data[:8] + total.to_bytes(4, "little") +
                     len(payload).to_bytes(4, "little") + b"JSON" + payload + tail)


def stats(doc, path):
    parts = [p for node in doc["nodes"] if "mesh" in node
             for p in doc["meshes"][node["mesh"]]["primitives"]]
    return dict(file=path.name, bytes=path.stat().st_size, primitives=len(parts),
                triangles=sum(doc["accessors"][p["indices"]]["count"] // 3 for p in parts))


def build(source, dest, ratio):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    buckets = defaultdict(list)
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        if obj.children or obj.name.startswith(("NODE_", "SOCKET_")):
            raise ValueError("Use empty nodes as moving parents: " + obj.name)
        materials = tuple(slot.name for slot in obj.material_slots)
        # Keep tire contact and projection boundaries intact. Do not collapse UV seams.
        protect = (obj.name.lower().startswith(("tire", "tyre"))
                   or any(slot.material and slot.material.use_nodes and
                          any(n.type == "TEX_IMAGE" for n in slot.material.node_tree.nodes)
                          for slot in obj.material_slots)
                   or any(m.startswith(("Paint_", "Wrap_"))
                                                for m in materials))
        if ratio < 1 and not protect and len(obj.data.polygons) >= 24:
            mod = obj.modifiers.new("Reduce", "DECIMATE")
            mod.ratio = ratio
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier=mod.name)
        # Joining only siblings keeps steer, roll and fixed brake assemblies independent.
        # Avoid joining textured parts with incompatible UV names or attributes.
        attrs = tuple(sorted((a.name, a.domain, a.data_type) for a in obj.data.attributes))
        buckets[obj.parent, materials, attrs].append(obj)

    for group in buckets.values():
        if len(group) < 2:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for obj in group:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = group[0]
        if "FINISHED" not in bpy.ops.object.join():
            raise RuntimeError("Could not join " + group[0].name)
    bpy.ops.export_scene.gltf(filepath=str(dest), export_format="GLB", export_yup=True,
                              export_animations=False, export_apply=True)


source, folder = (Path(x).resolve() for x in sys.argv[sys.argv.index("--") + 1:])
original = read_glb(source)
if (original.get("skins") or original.get("animations") or len(original["scenes"]) != 1
        or any(p.get("targets") or p.get("mode", 4) != 4 or "indices" not in p
               for m in original["meshes"] for p in m["primitives"])):
    raise ValueError("Use a single rigid scene with indexed triangles and no clips")
if not {"NODE_Wheel_" + s for s in ("FL", "FR", "RL", "RR")} <= anchors(original).keys():
    raise ValueError("Expected the build-xr-vehicles wheel hierarchy")
folder.mkdir(parents=True, exist_ok=False)
report = [stats(original, source)]
for level, ratio in enumerate((1, .55, .25)):
    path = folder / f"LOD{level}.glb"
    build(source, path, ratio)
    doc = read_glb(path)
    if paint(original) != paint(doc):
        restore_names(path, doc, original)
    if anchors(original) != anchors(doc):
        raise ValueError(f"Pivot, socket or paint mismatch in {path}")
    report.append(stats(doc, path))
(folder / "levels.json").write_text(json.dumps(report, indent=2) + "\n")
print(report)
