"""Project strips of artwork onto named paint slots in a working copy."""

import json
import math
from pathlib import Path
import sys

import bpy

# Coordinates on the car as seen in each reference, in metres.
# The car faces -Y. Both side charts run nose to tail.
CHARTS = {
    "left": lambda p: (p.y, p.z),
    "right": lambda p: (p.y, p.z),
    "top": lambda p: (p.x, p.y),
    "rear": lambda p: (-p.x, p.z),
    "front": lambda p: (p.x, p.z),
}


def check(rule):
    if rule["view"] not in CHARTS:
        raise ValueError("Unknown view")
    rows = rule["stations"]
    if len(rows) < 2 or any(
        len(r) != 7 or not all(math.isfinite(v) for v in r) for r in rows
    ):
        raise ValueError("Expected two or more finite 7-value stations")
    if any(a[0] >= b[0] for a, b in zip(rows, rows[1:])):
        raise ValueError("Stations must increase")
    for _, low, high, u0, v0, u1, v1 in rows:
        if low >= high or min(u0, v0, u1, v1) < 0 or max(u0, v0, u1, v1) > 1:
            raise ValueError("Invalid height or image coordinate")
    # A bilinear strip must have a nonzero Jacobian of consistent sign.
    signs = set()
    for a, b in zip(rows, rows[1:]):
        for i in (3, 5):
            for edge in (a, b):
                det = (b[i] - a[i]) * (edge[6] - edge[4]) - (b[i + 1] - a[i + 1]) * (
                    edge[5] - edge[3]
                )
                if abs(det) < 1e-10:
                    raise ValueError("Collapsed image region")
                signs.add(det > 0)
    if len(signs) != 1:
        raise ValueError("Folded image region")


def project(rows, x, y, clamp=False):
    if not clamp and not rows[0][0] - 1e-5 <= x <= rows[-1][0] + 1e-5:
        raise ValueError(f"Outside horizontal chart at {x:.4f}")
    x = max(rows[0][0], min(x, rows[-1][0]))
    for a, b in zip(rows, rows[1:]):
        if x <= b[0]:
            t = (x - a[0]) / (b[0] - a[0])
            low, high, u0, v0, u1, v1 = [p + (q - p) * t for p, q in zip(a[1:], b[1:])]
            if not clamp and not low - 1e-5 <= y <= high + 1e-5:
                raise ValueError(f"Outside vertical chart at {x:.4f}, {y:.4f}")
            h = max(0, min(1, (y - low) / (high - low)))
            return u0 + (u1 - u0) * h, 1 - (v0 + (v1 - v0) * h)


def paint(source, rule, folder):
    mat = source.copy()
    mat.name = "Wrap_" + source.name
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    # Replace only this duplicate. Base color maps cover the full selected slots.
    nodes.clear()
    shader = nodes.new("ShaderNodeBsdfPrincipled")
    for name, default in [
        ("Metallic", 0.16),
        ("Roughness", 0.29),
        ("Coat Weight", 0.35),
    ]:
        shader.inputs[name].default_value = rule.get(name, default)
    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (360, 0)
    links.new(shader.outputs[0], out.inputs["Surface"])
    if "image" in rule:
        tex = nodes.new("ShaderNodeTexImage")
        tex.location = (-350, 0)
        if rule["image"] == "@grid":
            tex.image = bpy.data.images.new("Alignment", 1024, 1024)
            tex.image.generated_type = "COLOR_GRID"
        else:
            tex.image = bpy.data.images.load(
                str((folder / rule["image"]).resolve()), check_existing=True
            )
        tex.image.pack()
        tex.extension = "EXTEND"
        uv = nodes.new("ShaderNodeUVMap")
        uv.uv_map = "WrapUV"
        uv.location = (-640, 0)
        links.new(uv.outputs["UV"], tex.inputs["Vector"])
        links.new(tex.outputs["Color"], shader.inputs["Base Color"])
    else:
        shader.inputs["Base Color"].default_value = (*rule["linear_rgb"], 1)
    return mat


def apply(config):
    rules = json.loads(config.read_text())["materials"]
    if not rules:
        raise ValueError("No materials")
    for rule in rules.values():
        if "image" in rule:
            check(rule)
    copies = {}
    counts = {k: 0 for k in rules}
    objects = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for obj in objects:
        names = {
            i: s.material.name
            for i, s in enumerate(obj.material_slots)
            if s.material and s.material.name in rules
        }
        if not names:
            continue
        if obj.data.users > 1:
            obj.data = obj.data.copy()
        mesh = obj.data
        layer = None
        if any("image" in rules[k] for k in names.values()):
            if mesh.uv_layers.get("WrapUV"):
                raise ValueError("WrapUV exists. Start from the clean source.")
            layer = mesh.uv_layers.new(name="WrapUV", do_init=False)
            if not layer:
                raise ValueError("No free UV layer")
        for face in mesh.polygons:
            key = names.get(face.material_index)
            if not key:
                continue
            counts[key] += 1
            rule = rules[key]
            if "image" in rule:
                for i in face.loop_indices:
                    p = obj.matrix_world @ mesh.vertices[mesh.loops[i].vertex_index].co
                    xy = CHARTS[rule["view"]](p)
                    layer.data[i].uv = project(
                        rule["stations"], *xy, clamp=rule.get("clamp", False)
                    )
        for i, key in names.items():
            if key not in copies:
                copies[key] = paint(
                    obj.material_slots[i].material, rules[key], config.parent
                )
            obj.material_slots[i].material = copies[key]
    if not all(counts.values()):
        raise ValueError(f"Some requested slots have no faces: {counts}")
    return counts


def main():
    config, out = map(lambda a: Path(a).resolve(), sys.argv[sys.argv.index("--") + 1 :])
    if not bpy.data.filepath:
        raise ValueError("Open the base .blend first")
    counts = apply(config)
    out.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "wrap.blend"), compress=True)
    bpy.ops.export_scene.gltf(
        filepath=str(out / "wrap.glb"),
        export_format="GLB",
        export_apply=True,
        export_texcoords=True,
        export_yup=True,
    )
    (out / "coverage.json").write_text(json.dumps(counts, indent=2))


if __name__ == "__main__":
    main()
