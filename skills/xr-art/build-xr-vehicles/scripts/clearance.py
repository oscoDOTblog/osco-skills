"""Test front assemblies against static surfaces at one-degree steering increments."""
import sys
from math import radians
from pathlib import Path

import bpy
from mathutils.bvhtree import BVHTree
from mathutils import Quaternion


def tree(obj):
    return BVHTree.FromPolygons([obj.matrix_world @ v.co for v in obj.data.vertices],
                                [p.vertices[:] for p in obj.data.polygons])


def check(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(Path(path).resolve()))
    objects = bpy.context.scene.objects
    moving = {child for name in ("Steer_FL", "Steer_FR", "Hub_RL", "Hub_RR")
              for child in objects["NODE_" + name].children_recursive}
    body = [(o.name, tree(o)) for o in objects if o.type == "MESH" and o not in moving]
    if not body:
        raise ValueError("No static body meshes")
    hits = []
    for side in ("FL", "FR"):
        steer = objects["NODE_Steer_" + side]
        wheel = objects["NODE_Wheel_" + side]
        if wheel.parent != steer or not any(o.type == "MESH" for o in wheel.children_recursive):
            raise ValueError("Missing rolling assembly " + side)
        meshes = [o for o in steer.children_recursive if o.type == "MESH"]
        steer.rotation_mode = "QUATERNION"
        rest = steer.rotation_quaternion.copy()
        for deg in range(-30, 31):
            steer.rotation_quaternion = Quaternion((0, 0, 1), radians(deg)) @ rest
            bpy.context.view_layer.update()
            for obj in meshes:
                shape = tree(obj)
                for name, surface in body:
                    if surface.overlap(shape):
                        hits.append((side, deg, obj.name, name))
        steer.rotation_quaternion = rest
        bpy.context.view_layer.update()
    print(path, "static steering intersections:", len(hits), hits[:6])
    return len(hits)


paths = sys.argv[sys.argv.index("--") + 1:]
if not paths or sum(check(path) for path in paths):
    raise ValueError("Supply GLBs and resolve the reported steering intersections")
