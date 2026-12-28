"""Compare the two single-scene GLBs produced by the Blender workflow."""

import json
import struct
import sys
from pathlib import Path
from collections import Counter


def inspect(path):
    data = Path(path).read_bytes()
    magic, version, total, length, kind = struct.unpack_from("<4s4I", data)
    if (magic, version, total, kind) != (b"glTF", 2, len(data), 0x4E4F534A):
        raise ValueError("Expected glTF 2.0 GLB")
    g = json.loads(data[20 : 20 + length])
    if any("uri" in r for k in ("buffers", "images") for r in g.get(k, [])):
        raise ValueError("Expected embedded resources")
    nodes = {}
    wrapped = Counter()
    for n in g["nodes"]:
        key = n["name"]
        if key in nodes:
            raise ValueError("Use unique node names")
        transform = [n.get(f) for f in ("matrix", "translation", "rotation", "scale")]
        children = sorted(g["nodes"][j]["name"] for j in n.get("children", []))
        tris = 0
        extrema = []
        if "mesh" in n:
            for p in g["meshes"][n["mesh"]]["primitives"]:
                if p.get("mode", 4) != 4:
                    raise ValueError("Triangulate the mesh")
                attr = p["attributes"]
                pos = g["accessors"][attr["POSITION"]]
                extrema.append((pos["min"], pos["max"]))
                tris += g["accessors"][p.get("indices", attr["POSITION"])]["count"] // 3
                if "material" in p:
                    mat = g["materials"][p["material"]]
                    if mat.get("name", "").startswith("Wrap_"):
                        tex = mat.get("pbrMetallicRoughness", {}).get(
                            "baseColorTexture"
                        )
                        if (
                            tex is not None
                            and "TEXCOORD_" + str(tex.get("texCoord", 0)) not in attr
                        ):
                            raise ValueError("Missing wrap UVs on " + key)
                        wrapped[mat["name"]] += 1
        nodes[key] = (transform, children, tris, sorted(extrema))
    return nodes, wrapped


if __name__ == "__main__":
    base, wrap = sys.argv[1:]
    clean, _ = inspect(base)
    result, coverage = inspect(wrap)
    changed = sorted(
        k for k in set(clean) | set(result) if clean.get(k) != result.get(k)
    )
    if changed or not coverage:
        raise ValueError(f"Changed nodes {changed}, wrapped materials {coverage}")
    print("Matched", len(clean), "nodes.", dict(coverage))
