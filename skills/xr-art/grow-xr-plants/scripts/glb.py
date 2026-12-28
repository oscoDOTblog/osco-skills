"""glb: write and read GLB files with numpy only, so that names, pivots, tangents and shared textures end up exactly as intended."""
import json, struct, zlib
import numpy as np

TYPES = {1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4"}


def png(a):
    """(h, w, 1|3|4) floats 0..1 or uint8, row 0 at the top -> PNG bytes."""
    a = np.asarray(a); a = a[..., None] if a.ndim == 2 else a
    if a.dtype != np.uint8: a = np.clip(np.nan_to_num(a) * 255 + .5, 0, 255).astype(np.uint8)
    h, w, c = a.shape; raw = a.reshape(h, -1); f = np.zeros((h, w * c + 1), np.uint8); f[:, 0] = 2; f[0, 1:] = raw[0]; f[1:, 1:] = raw[1:] - raw[:-1]      # filter "up"
    k = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    return b"\x89PNG\r\n\x1a\n" + k(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, {1: 0, 3: 2, 4: 6}[c], 0, 0, 0)) + k(b"IDAT", zlib.compress(f.tobytes(), 7)) + k(b"IEND", b"")


class Glb:
    def __init__(s, generator="osco-skills"):
        s.j = dict(asset=dict(version="2.0", generator=generator), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[{}], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)]); s.b, s.n = [], 0

    def view(s, data, target=None):
        v = dict(buffer=0, byteOffset=s.n, byteLength=len(data)); v.update(target=target) if target else None; s.j["bufferViews"].append(v); data += b"\0" * (-len(data) % 4); s.b.append(data); s.n += len(data); return len(s.j["bufferViews"]) - 1

    def accessor(s, a, index=False, normalized=False):
        a = np.ascontiguousarray(a); c = {"u1": 5121, "u2": 5123, "u4": 5125, "f4": 5126, "i1": 5120, "i2": 5122}[a.dtype.kind + str(a.dtype.itemsize)]; w = a.shape[1] if a.ndim > 1 else 1
        if a.ndim > 1 and a.dtype.itemsize * w % 4: raise ValueError("vertex rows must be a multiple of 4 bytes")
        q = dict(bufferView=s.view(a.tobytes(), 34963 if index else 34962), componentType=c, count=len(a), type=TYPES[w])
        if normalized: q["normalized"] = True
        if w == 3 and not index and len(a): q.update(min=a.min(0).astype(float).tolist(), max=a.max(0).astype(float).tolist())
        s.j["accessors"].append(q); return len(s.j["accessors"]) - 1

    def texture(s, a, name): s.j["images"].append(dict(bufferView=s.view(png(a)), mimeType="image/png", name=name)); s.j["textures"].append(dict(sampler=0, source=len(s.j["images"]) - 1)); return dict(index=len(s.j["textures"]) - 1)
    def material(s, **k): s.j["materials"].append(k); return len(s.j["materials"]) - 1

    def primitive(s, F, material=None, **attributes):
        """attributes by their glTF names: POSITION, NORMAL, TANGENT, TEXCOORD_0, COLOR_0, _NAME. A tuple (array, True) is stored as normalized integers."""
        F = np.asarray(F).ravel(); n = len(attributes["POSITION"]); p = dict(attributes={k: s.accessor(*(v[0], False, v[1]) if isinstance(v, tuple) else (np.asarray(v, np.float32),)) for k, v in attributes.items()}, indices=s.accessor(F.astype(np.uint16 if n < 65536 else np.uint32), True)); p.update(material=material) if material is not None else None; return p

    def mesh(s, name, primitives): s.j["meshes"].append(dict(name=name, primitives=primitives)); return len(s.j["meshes"]) - 1

    def node(s, name, parent=None, **k):
        s.j["nodes"].append(dict(name=name, **{a: (np.asarray(v, float).tolist() if a in ("translation", "rotation", "scale") else v) for a, v in k.items()})); i = len(s.j["nodes"]) - 1
        (s.j["scenes"][0]["nodes"] if parent is None else s.j["nodes"][parent].setdefault("children", [])).append(i); return i

    def save(s, path):
        j = {k: v for k, v in s.j.items() if v != []}; j["buffers"] = [dict(byteLength=s.n)]
        if not s.j["textures"]: j.pop("samplers", None)
        t = json.dumps(j, separators=(",", ":")).encode(); t += b" " * (-len(t) % 4); b = b"".join(s.b)
        with open(path, "wb") as f: f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(t) + len(b)) + struct.pack("<II", len(t), 0x4E4F534A) + t + struct.pack("<II", len(b), 0x004E4942) + b)
        return 28 + len(t) + len(b)
