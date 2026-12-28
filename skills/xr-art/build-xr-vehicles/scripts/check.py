"""Read a sedan export back into Blender and check the moving assemblies."""

import json, sys, math
from pathlib import Path
import bpy
from mathutils import Vector

cfg, path = sys.argv[sys.argv.index("--") + 1 :]
c = json.loads(Path(cfg).read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(Path(path).resolve()))
objs = bpy.context.scene.objects


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def points(items):
    return [
        o.matrix_world @ v.co
        for o in items
        if o.type == "MESH"
        for v in o.data.vertices
    ]


allverts = points(objs)
check(
    allverts and all(math.isfinite(x) for p in allverts for x in p),
    "Empty or nonfinite mesh",
)
check(abs(min(p.z for p in allverts)) < 0.002, "Expected tire contact at ground")
for axle, z in [("F", -1), ("R", 1)]:
    for s, sign in [("L", 1), ("R", -1)]:
        key = axle + s
        wheel = objs["NODE_Wheel_" + key]
        check(
            wheel.parent
            and wheel.parent.name == ("NODE_Steer_" if z == -1 else "NODE_Hub_") + key,
            key + " hierarchy",
        )
        target = Vector(
            (
                sign * c["track"] / 2,
                0.035 * c["length"] / 4.5 + z * c["wheelbase"] / 2,
                c["radius"],
            )
        )
        check((wheel.matrix_world.translation - target).length < 0.001, key + " pivot")
        verts = points(wheel.children_recursive)
        check(
            verts
            and abs(min(p.z for p in verts)) < 0.002
            and abs(max(p.z for p in verts) - 2 * c["radius"]) < 0.002,
            key + " radius",
        )
        check(
            abs(max(p.x for p in verts) - min(p.x for p in verts) - c["tire_width"])
            < 0.002,
            key + " tire width",
        )
for name in ["SOCKET_driver", "SOCKET_chase"]:
    check(name in objs, name)
print(
    "Verified four wheel centers, ground contact and sockets.",
    len(allverts),
    "vertices",
)
