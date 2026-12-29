"""Editable Blender files with both finishes and every detail level: python blend.py OUT_FOLDER [v1 v2 ... v6]
Run make.sh for V3 to V6 first, and ../make.sh for V2. V1 comes from the example of wrap-xr-liveries."""
import os, sys, tempfile
import bpy
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = HERE + "/../../../.."; WEB = ROOT + "/website/public/studies/evo-x"; TMP = tempfile.mkdtemp()
def sources(v):
    """Detail level, model, and the pictures of both finishes."""
    if v == "v1": return [("near", ROOT + "/skills/xr-art/wrap-xr-liveries/assets/example/sedan.glb", lambda f, p: f"{WEB}/heron-v1-{f}{dict(base='', orm='-gloss', normal='-none')[p]}.webp")]
    if v == "v2": return [("near", HERE + "/../out/sedan.glb", lambda f, p: f"{HERE}/../out/{f}_{p}.png")]
    return [(l, f"{HERE}/out/{v}-{l}.glb", lambda f, p, l=l: f"{HERE}/out/{v}-{l}-{f}_{p}.png") for l in (("near",) if v in ("v3", "v4") else ("near", "mid", "far"))]
def picture(path, name, data):
    f = f"{TMP}/{name}.webp"; Image.open(path).convert("RGB").save(f, quality=93, method=6, lossless=data == "normal"); im = bpy.data.images.load(f); im.name = name; im.colorspace_settings.name = "sRGB" if data == "base" else "Non-Color"; im.pack(); im.filepath_raw = f"//{name}.webp"; return im
def finish_switch():
    """One number for the whole file: 0 is Night Heron, 1 is Silver."""
    g = bpy.data.node_groups.new("FINISH", "ShaderNodeTree"); g.interface.new_socket("Silver", in_out="OUTPUT", socket_type="NodeSocketFloat"); v = g.nodes.new("ShaderNodeValue"); v.label = "0 Night Heron, 1 Silver"; o = g.nodes.new("NodeGroupOutput"); o.location = (220, 0); g.links.new(v.outputs[0], o.inputs[0]); return g
def surface(m, tag, get, switch, tinted):
    """Rebuilds one material so that it shows what the game shows."""
    kind = m.name.split(".")[0]; tinted = tinted and kind != "glass"; old = m.node_tree.nodes.get("Principled BSDF"); keep = {k: old.inputs[k].default_value for k in ("Metallic", "Roughness", "Alpha")} if old else {}; base = tuple(old.inputs["Base Color"].default_value) if old else (1, 1, 1, 1); m.name = kind if tag == "near" else f"{kind}_{tag}"
    t = m.node_tree; t.nodes.clear(); N = lambda k, x, y=0: (lambda n: (setattr(n, "location", (x, y)), n)[1])(t.nodes.new(k)); out = N("ShaderNodeOutputMaterial", 700); tint = N("ShaderNodeVertexColor", -600, 300) if tinted else None
    if kind in ("glow", "lights"): e = N("ShaderNodeEmission", 400); t.links.new(tint.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], out.inputs[0]); return
    b = N("ShaderNodeBsdfPrincipled", 350); t.links.new(b.outputs[0], out.inputs[0]); b.inputs["Base Color"].default_value = base
    for k, v in keep.items(): b.inputs[k].default_value = v
    def by_finish(part, y):
        mix = N("ShaderNodeMix", -100, y); mix.data_type = "RGBA"; s = N("ShaderNodeGroup", -350, y + 160); s.node_tree = switch; t.links.new(s.outputs[0], mix.inputs[0])
        for i, f in enumerate(("heron", "silver")): n = N("ShaderNodeTexImage", -400, y - 280 * i); n.image = picture(get(f, part), f"{tag}_{f}_{part}", part); t.links.new(n.outputs[0], mix.inputs[6 + i])
        return mix.outputs[2]
    if kind == "paint":
        color = by_finish("base", 300); c = N("ShaderNodeSeparateColor", 120, -200); t.links.new(by_finish("orm", -400), c.inputs[0]); t.links.new(c.outputs[1], b.inputs["Roughness"]); t.links.new(c.outputs[2], b.inputs["Metallic"])
        if os.path.exists(get("heron", "normal")): n = N("ShaderNodeTexImage", -400, -1000); n.image = picture(get("heron", "normal"), f"{tag}_relief", "normal"); q = N("ShaderNodeNormalMap", 100, -700); t.links.new(n.outputs[0], q.inputs[1]); t.links.new(q.outputs[0], b.inputs["Normal"])
        if tint: x = N("ShaderNodeMix", 120, 300); x.data_type = "RGBA"; x.blend_type = "MULTIPLY"; x.inputs[0].default_value = 1; t.links.new(color, x.inputs[6]); t.links.new(tint.outputs[0], x.inputs[7]); color = x.outputs[2]
        t.links.new(color, b.inputs["Base Color"])
    elif tint: t.links.new(tint.outputs[0], b.inputs["Base Color"])
def build(v, out):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.preferences.filepaths.save_version = 0; switch = finish_switch(); switch.use_fake_user = True; S = bpy.context.scene; S.name = "Night Heron " + v.upper()
    for tag, model, get in sources(v):
        old, mats = set(bpy.data.objects), set(bpy.data.materials); bpy.ops.import_scene.gltf(filepath=os.path.abspath(model)); new = [o for o in bpy.data.objects if o not in old]; col = bpy.data.collections.new(tag); S.collection.children.link(col)
        for o in new: [c.objects.unlink(o) for c in list(o.users_collection)]; col.objects.link(o)
        for o in new:
            if o.type == "EMPTY": o.empty_display_size = .06; o.empty_display_type = "ARROWS" if "NODE_" in o.name else "SPHERE"
            o.name = o.name.split(".")[0] + ("" if tag == "near" else "_" + tag)
        for m in [m for m in bpy.data.materials if m not in mats]: surface(m, tag, get, switch, any(o.type == "MESH" and o.data.color_attributes and m.name in [s.material.name for s in o.material_slots] for o in new))
        col.hide_viewport = col.hide_render = tag != "near"
    for c in [c for c in bpy.data.collections if c.name not in ("near", "mid", "far") and not c.objects]: bpy.data.collections.remove(c)
    bpy.ops.outliner.orphans_purge(do_recursive=True); f = f"{os.path.abspath(out)}/heron-{v}.blend"; bpy.ops.wm.save_as_mainfile(filepath=f, compress=True, relative_remap=False); print(os.path.basename(f), os.path.getsize(f))
if __name__ == "__main__": [build(v, sys.argv[1]) for v in sys.argv[2:] or ("v1", "v2", "v3", "v4", "v5", "v6")]
