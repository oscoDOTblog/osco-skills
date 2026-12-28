"""Editable sport sedan proportion study. Blender metres, +Z up, -Y nose."""

import json
from math import cos, sin, pi, sqrt, isfinite
from pathlib import Path
import sys
import bpy
from mathutils import Vector


def setup(cfg):
    global X, Y, H, R, T, W, B, AX
    X, Y, H = cfg["width"] / 1.81, cfg["length"] / 4.5, cfg["height"] / 1.48
    R, T, W, B = (cfg[k] for k in ("radius", "track", "tire_width", "wheelbase"))
    if not all(isfinite(d) and d > 0 for d in (X, Y, H, R, T, W, B)):
        raise ValueError("Use positive finite dimensions")
    AX = [-B / 2 + 0.035 * Y, B / 2 + 0.035 * Y]
    if (
        T + W > 1.81 * X
        or T < 2 * W
        or 2 * R + 0.07 > 0.79 * H
        or max(map(abs, AX)) + R + 0.08 > 2.04 * Y
        or B < 2 * R + 0.2
    ):
        raise ValueError("Check wheel spacing, track and body clearances")


def material(name, color, metal=0, rough=0.36):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    for k, v in [
        ("Base Color", (*color, 1)),
        ("Metallic", metal),
        ("Roughness", rough),
    ]:
        p.inputs[k].default_value = v
    m.diffuse_color = (*color, 1)
    return m


def group(name, loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.parent = parent
    o.location = loc
    o.empty_display_size = 0.085
    return o


def mesh(name, verts, faces, mat, normal=None, smooth=True, parent=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    data.materials.append(mat)
    for f in data.polygons:
        if normal and f.normal.dot(Vector(normal)) < 0:
            f.flip()
        f.use_smooth = smooth
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    return obj


def grid(name, rows, mat, normal):
    n = len(rows[0])
    faces = []
    for j in range(len(rows) - 1):
        for i in range(n - 1):
            a = j * n + i
            faces.append((a, a + 1, a + 1 + n, a + n))
    return mesh(name, [p for row in rows for p in row], faces, mat, normal)


def box(name, loc, dims, mat, bevel=0.008, rot=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object
    o.name = name
    o.parent = parent
    o.location = loc
    o.rotation_euler = rot
    for v in o.data.vertices:
        v.co = [v.co[i] * dims[i] for i in range(3)]
    o.data.materials.append(mat)
    if bevel:
        b = o.modifiers.new("Edge", "BEVEL")
        b.width = min(bevel, min(dims) * 0.48)
        b.segments = 3
        b.harden_normals = True
    return o


def rod(name, a, b, r, mat, parent=None, n=12, r2=None):
    delta = Vector(b) - Vector(a)
    bpy.ops.mesh.primitive_cone_add(
        vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=delta.length
    )
    obj = bpy.context.object
    obj.name = name
    obj.parent = parent
    obj.location = (Vector(b) + Vector(a)) * 0.5
    obj.rotation_euler = delta.to_track_quat("Z", "Y").to_euler()
    obj.data.materials.append(mat)
    for f in obj.data.polygons:
        f.use_smooth = len(f.vertices) == 4
    return obj


def line(name, pts, r, mat, parent=None):
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = r
    c.bevel_resolution = 1
    s = c.splines.new("POLY")
    s.points.add(len(pts) - 1)
    for p, v in zip(s.points, pts):
        p.co = (*v, 1)
    o = bpy.data.objects.new(name, c)
    bpy.context.collection.objects.link(o)
    c.materials.append(mat)
    o.parent = parent
    return o


def steps(a, b, n):
    return [a + (b - a) * i / n for i in range(n + 1)]


def interp(t, pairs):
    for (a, u), (b, v) in zip(pairs, pairs[1:]):
        if t <= b:
            return u + (v - u) * (t - a) / (b - a)
    return pairs[-1][1]


def belt(y):
    return H * interp(
        y / Y,
        [
            (-2.25, 0.762),
            (-1.95, 0.813),
            (-1.45, 0.866),
            (-1.05, 0.908),
            (-0.8, 0.95),
            (0.4, 1.008),
            (1.65, 1.062),
            (2.1, 1.045),
            (2.25, 1.027),
        ],
    )


def side_x(z):
    return X * interp(
        z / H,
        [
            (0.12, 0.863),
            (0.18, 0.884),
            (0.23, 0.877),
            (0.42, 0.89),
            (0.65, 0.905),
            (0.735, 0.9),
            (0.84, 0.88),
            (1.13, 0.838),
        ],
    )


def arch(y):
    d = min(abs(y - a) for a in AX)
    r = R + 0.045
    if d <= r:
        return R + sqrt(max(0, r * r - d * d))
    return max(0.148 * H, R - (d - r) * 4)


def end_y(x, s, z):
    return s * Y * (2.25 - 0.21 * (abs(x) / side_x(z)) ** 3.5)


def top(x, y):
    return belt(y) + 0.055 * H * (1 - (x / side_x(belt(y))) ** 2)


def body():
    # Sample the same physical wheel opening in the skin, lip and reveal.
    ys = sorted(
        set(
            steps(-2.04 * Y, 2.04 * Y, 104)
            + [a + (R + 0.045) * cos(t) for a in AX for t in steps(0, pi, 40)]
        )
    )
    for side, tag in [(1, "L"), (-1, "R")]:
        rows = []
        for y in ys:
            lo, hi = arch(y), belt(y)
            rows.append([(side * side_x(z), y, z) for z in steps(lo, hi, 12)])
        grid("Flank_" + tag, rows, paint[tag], (side, 0, 0))
        for a in AX:
            lip = [
                (side * side_x(arch(y)), y, arch(y))
                for y in ys
                if abs(y - a) <= R + 0.1
            ]
            line("Rolled lip", lip, 0.009, trim)
            grid(
                "Wheelhouse",
                [[p, (side * 0.45 * X, p[1], p[2])] for p in lip],
                rubber,
                (0, 0, -1),
            )
            mesh(
                "Liner",
                [(side * 0.45 * X, p[1], p[2]) for p in lip],
                [tuple(range(len(lip)))],
                rubber,
                (side, 0, 0),
            )
        sill = B - 2 * (R + 0.085)
        box(
            "Sill",
            (side * 0.873 * X, 0.035 * Y, 0.182 * H),
            (0.064 * X, sill, 0.113 * H),
            paint[tag],
            0.023,
        )
        for y0, y1 in [(-0.78, -0.83), (0.35, 0.31), (1.52, 0.85)]:
            pts = []
            for t in steps(0, 1, 44):
                y = (y0 + (y1 - y0) * t) * Y
                z = belt(y) * (1 - t) + 0.233 * H * t
                if z < arch(y):
                    break
                pts.append((side * (side_x(z) + 0.003), y, z))
            if len(pts) > 1:
                line("Door seam", pts, 0.0035, trim)
        for y in (0.13, 1.22):
            z = belt(y * Y) - 0.09 * H
            box(
                "Handle",
                (side * (side_x(z) + 0.01), y * Y, z),
                (0.029, 0.16, 0.028),
                dark,
                0.013,
            )
    box("Floor pan", (0, 0, 0.18 * H), (0.90 * X, 4.14 * Y, 0.083 * H), trim)
    for s in (-1, 1):
        # A rounded bumper joins both flanks. Keep the crown on the deck.
        rows = []
        for t in steps(-1, 1, 48):
            y = s * Y * (2.25 - 0.21 * abs(t) ** 3.5)
            row = [(t * side_x(z), y, z) for z in steps(0.148 * H, belt(y), 15)]
            x0, y0, z0 = row[-1]
            row[-1] = (x0, y0, z0 + 0.055 * H * (1 - t * t))
            rows.append(row)
        grid("Bumper", rows, paint["Ends"], (0, s, 0))
        grid(
            "Chin",
            [[r[0], (r[0][0] * 0.9, s * 1.98 * Y, 0.148 * H)] for r in rows],
            trim,
            (0, 0, -1),
        )
    rows = []
    for t in steps(-1, 1, 48):
        edge = Y * (2.25 - 0.21 * abs(t) ** 3.5)
        rows.append(
            [
                (t * side_x(belt(y)), y, belt(y) + 0.055 * H * (1 - t * t))
                for y in steps(-edge, edge, 88)
            ]
        )
    grid("Upper deck", rows, paint["Deck"], (0, 0, 1))


# Windshield, roof and rear glass share a continuous section curve.
PROFILE = [
    (-1.19, 0.91, 0.813),
    (-1.06, 1.013, 0.78),
    (-0.43, 1.384, 0.652),
    (-0.275, 1.445, 0.634),
    (-0.08, 1.469, 0.635),
    (0.36, 1.48, 0.639),
    (0.73, 1.468, 0.64),
    (0.98, 1.436, 0.65),
    (1.13, 1.382, 0.663),
    (1.69, 1.118, 0.77),
    (1.78, 1.065, 0.8),
]


def cabin():
    def point(y, t, side):
        h = interp(y, [(a, b) for a, b, c in PROFILE]) * H
        w = interp(y, [(a, c) for a, b, c in PROFILE]) * X
        low = belt(y * Y)
        return (
            side * (0.834 * X * (1 - t) + w * t),
            y * Y,
            low + (max(low + 0.001, h - 0.041 * H) - low) * t,
        )

    for side in (-1, 1):
        for a, b, m in [
            (-1.19, -0.87, frame),
            (-0.87, 0.26, glass),
            (0.26, 0.377, trim),
            (0.377, 1.09, glass),
            (1.09, 1.115, trim),
            (1.115, 1.427, glass),
            (1.427, 1.78, frame),
        ]:
            ys = steps(a, b, 16)
            grid(
                "Window surround" if m != glass else "Window",
                [[point(y, t, side) for t in (0, 0.5, 1)] for y in ys],
                m,
                (side, 0, 0),
            )
        for t, r in [(0, 0.019), (0.99, 0.033)]:
            line(
                "Window seal",
                [point(y, t, side) for y in steps(-1.19, 1.78, 90)],
                r,
                frame,
            )
        rod(
            "Stalk",
            (side * 0.795 * X, -0.83 * Y, 0.987 * H),
            (side * 0.982 * X, -0.803 * Y, 1.044 * H),
            0.027,
            trim,
        )
        box(
            "Mirror",
            (side * 0.996 * X, -0.815 * Y, 1.065 * H),
            (0.206, 0.128, 0.115),
            paint["Accent"],
            0.05,
        )
        box(
            "Mirror glass",
            (side * 0.996 * X, -0.753 * Y, 1.065 * H),
            (0.171, 0.01, 0.076),
            silver,
        )
    for a, b, m in [
        (-1.19, -1.066, frame),
        (-1.066, -0.333, glass),
        (-0.333, 1.02, paint["Roof"]),
        (1.02, 1.665, glass),
        (1.665, 1.78, frame),
    ]:
        rows = []
        for y in steps(a, b, 24):
            x, dy, z = point(y, 1, 1)
            rows.append(
                [(x * t, dy, z + 0.041 * H * (1 - t * t)) for t in steps(-1, 1, 24)]
            )
        grid("Canopy", rows, m, (0, 0, 1))
    rod(
        "Aerial",
        (0, 0.86 * Y, 1.452 * H),
        (0, 1.038 * Y, 1.639 * H),
        0.012,
        trim,
        r2=0.004,
    )


def wheel(side, tag, y, front):
    key = ("F" if front else "R") + tag
    parent = group(
        "NODE_" + ("Steer_" if front else "Hub_") + key, (side * T / 2, y, R)
    )
    spin = group("NODE_Wheel_" + key, parent=parent)

    def ring(name, profile, mat):
        rows = []
        for x, r in profile:
            rows.append(
                [
                    (side * x * W, r * R * cos(t), r * R * sin(t))
                    for t in steps(0, 2 * pi, 56)
                ]
            )
        faces = []
        for j in range(len(rows) - 1):
            for i in range(56):
                a = j * 57 + i
                f = (a, a + 1, a + 58, a + 57)
                faces.append(f if side > 0 else f[::-1])
        mesh(name, [p for row in rows for p in row], faces, mat, parent=spin)

    ring(
        "Tire",
        [
            (-0.46, 0.68),
            (-0.50, 0.84),
            (-0.43, 0.975),
            (-0.34, 1),
            (0.34, 1),
            (0.43, 0.975),
            (0.50, 0.84),
            (0.47, 0.68),
            (-0.46, 0.68),
        ],
        rubber,
    )
    ring(
        "Rim",
        [
            (-0.44, 0.61),
            (-0.44, 0.7),
            (0.45, 0.7),
            (0.49, 0.675),
            (0.49, 0.618),
            (0.44, 0.60),
            (-0.44, 0.61),
        ],
        alloy,
    )

    def disc(name, x, x2, r, m):
        rod(name, (side * x * W, 0, 0), (side * x2 * W, 0, 0), r * R, m, spin, 48)

    disc("Rotor", 0.07, 0.11, 0.50, silver)
    disc("Bore", 0.11, 0.42, 0.204, alloy)
    disc("Cap", 0.42, 0.455, 0.104, trim)
    box(
        "Caliper",
        (side * 0.19 * W, 0.434 * R, 0),
        (0.142 * W, 0.202 * R, 0.425 * R),
        red,
        0.019,
        parent=parent,
    )
    for i in range(5):
        a = i * 2 * pi / 5
        for offset in (-0.215, 0.215):
            p = (side * 0.38 * W, 0.15 * R * cos(a), 0.15 * R * sin(a))
            q = (
                side * 0.45 * W,
                0.654 * R * cos(a + offset),
                0.654 * R * sin(a + offset),
            )
            rod("Split spoke", p, q, 0.052 * R, alloy, spin, 6, 0.038 * R)
        u, v = 0.146 * R * cos(a), 0.146 * R * sin(a)
        rod(
            "Stud",
            (side * 0.421 * W, u, v),
            (side * 0.45 * W, u, v),
            0.009,
            silver,
            spin,
            6,
        )


def details(cfg):
    def panel(name, s, coords, m, offset=0.014):
        # Subdivide between rails to follow the curvature of the bumper.
        rows = []
        for t in steps(0, 1, 19):
            row = []
            for (a, b), (c, d) in zip(coords[::2], coords[1::2]):
                x = (a + (c - a) * t) * X
                z = (b + (d - b) * t) * H
                row.append((x, end_y(x, s, z) + s * offset * 0.46, z))
            rows.append(row)
        grid(name, rows, m, (0, s, 0))

    panel(
        "Intake",
        -1,
        [(-0.51, 0.152), (0.51, 0.152), (-0.355, 0.721), (0.355, 0.721)],
        trim,
    )
    panel(
        "Crash bar",
        -1,
        [(-0.455, 0.435), (0.455, 0.435), (-0.41, 0.543), (0.41, 0.543)],
        dark,
        0.022,
    )
    for i in range(7):
        z = 0.197 + i * 0.033
        w = 0.48 - i * 0.009
        panel(
            "Intercooler",
            -1,
            [(-w, z), (w, z), (-w, z + 0.009), (w, z + 0.009)],
            dark,
            0.02,
        )
    box("Splitter", (0, -2.244 * Y, 0.15 * H), (1.062 * X, 0.081, 0.039), dark)
    box("Diffuser", (0, 2.224 * Y, 0.199 * H), (1.218 * X, 0.089, 0.139), trim, 0.022)
    box("Plate", (0, 2.279 * Y, 0.32 * H), (0.345, 0.016, 0.158), plate)
    box("Brake strip", (0, 2.259 * Y, 0.981 * H), (0.295, 0.025, 0.024), red)
    for s in (-1, 1):

        def strip(name, end, coords, m, offset=0.02):
            panel(name, end, [(s * x, z) for x, z in coords], m, offset)

        strip(
            "Projector housing",
            -1,
            [(0.403, 0.532), (0.835, 0.598), (0.352, 0.686), (0.805, 0.789)],
            dark,
        )
        strip(
            "Lens",
            -1,
            [(0.436, 0.557), (0.808, 0.613), (0.394, 0.677), (0.792, 0.757)],
            silver,
            0.028,
        )
        strip(
            "Marker",
            -1,
            [(0.758, 0.609), (0.805, 0.615), (0.756, 0.729), (0.79, 0.75)],
            amber,
            0.036,
        )
        strip(
            "Brake lens",
            1,
            [(0.397, 0.78), (0.826, 0.811), (0.34, 0.87), (0.806, 1.003)],
            red,
        )
        strip(
            "Reverse",
            1,
            [(0.423, 0.807), (0.521, 0.816), (0.408, 0.856), (0.514, 0.884)],
            silver,
            0.029,
        )
        strip(
            "Side intake",
            -1,
            [(0.582, 0.232), (0.803, 0.254), (0.54, 0.388), (0.78, 0.4)],
            trim,
        )
        strip(
            "Reflector",
            1,
            [(0.56, 0.404), (0.776, 0.422), (0.567, 0.444), (0.782, 0.466)],
            red,
        )
        for end, x, z, m in [
            (-1, 0.62, 0.653, trim),
            (1, 0.618, 0.884, dark),
            (1, 0.49, 0.841, silver),
        ]:
            for k, (r, surface) in enumerate(
                [
                    (0.055, m),
                    (0.041, silver if end < 0 else red),
                    (0.031, dark if end < 0 else m),
                    (0.018, silver if end < 0 else red),
                ]
            ):

                def lens(u, v):
                    dx = (s * x + u) * X
                    dz = (z + v) * H
                    return dx, end_y(dx, end, dz) + end * (0.018 + 0.0015 * k), dz

                verts = [lens(0, 0)] + [
                    lens(r * cos(a), r * sin(a)) for a in steps(0, 2 * pi, 32)[:-1]
                ]
                mesh(
                    "Lamp",
                    verts,
                    [(0, i + 1, (i + 1) % 32 + 1) for i in range(32)],
                    surface,
                    (0, end, 0),
                )
        rod(
            "Tip",
            (s * 0.47 * X, 2.06 * Y, 0.155 * H),
            (s * 0.47 * X, 2.303 * Y, 0.155 * H),
            0.062,
            silver,
            n=32,
        )
        rod(
            "Pipe",
            (s * 0.47 * X, 2.29 * Y, 0.155 * H),
            (s * 0.47 * X, 2.307 * Y, 0.155 * H),
            0.049,
            trim,
            n=32,
        )
        line(
            "Hood shut",
            [
                (s * x * X, y * Y, top(x * X, y * Y) + 0.003)
                for y, x in [
                    (v, 0.52 + (v + 2.16) * 0.156) for v in steps(-2.16, -1.14, 28)
                ]
            ],
            0.004,
            trim,
        )
        for i in range(4):
            y = (-1.84 + 0.045 * i) * Y
            box(
                "Vent",
                (s * 0.409 * X, y, top(0.409 * X, y) + 0.005),
                (0.219 * X, 0.037 * Y, 0.014),
                trim,
                0.005,
                (0.091, s * 0.059, 0),
            )
        if cfg["wing"]:
            verts = [
                (s * x * X, y * Y, z * H)
                for x, y, z in [
                    (0.671, 1.803, 1.062),
                    (0.687, 2.079, 1.061),
                    (0.764, 2.242, 1.285),
                    (0.733, 2.043, 1.31),
                ]
            ]
            o = mesh("Wing stand", verts, [(0, 1, 2, 3)], paint["Accent"], (s, 0, 0))
            o.modifiers.new("Thickness", "SOLIDIFY").thickness = 0.033
    if cfg["wing"]:
        box(
            "Aerofoil",
            (0, 2.139 * Y, 1.297 * H),
            (1.54 * X, 0.219 * Y, 0.048 * H),
            paint["Accent"],
            0.021,
            (-0.075, 0, 0),
        )
    if cfg["pods"]:
        for x in (-0.285, -0.105, 0.105, 0.285):
            rod(
                "Pod",
                (x, -2.114 * Y, 0.823 * H),
                (x, -2.314 * Y, 0.823 * H),
                0.062,
                trim,
                n=32,
                r2=0.089,
            )
            rod(
                "Cover",
                (x, -2.313 * Y, 0.823 * H),
                (x, -2.324 * Y, 0.823 * H),
                0.08,
                dark,
                n=32,
            )


def build(cfg):
    global dark, trim, glass, rubber, silver, alloy, red, amber, paint, frame, plate
    setup(cfg)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    trim = material("Rubber trim", (0.006, 0.008, 0.012), 0.03, 0.46)
    dark = material("Graphite", (0.05, 0.059, 0.072), 0.62, 0.29)
    frame = material("Pillars", (0.014, 0.019, 0.025), 0.48, 0.212)
    glass = material("Smoked glass", (0.009, 0.018, 0.026), 0.32, 0.145)
    rubber = material("Tread", (0.014, 0.015, 0.018), 0, 0.69)
    silver = material("Machined metal", (0.53, 0.55, 0.56), 0.74, 0.21)
    alloy = material("Forged alloy", (0.115, 0.112, 0.108), 0.81, 0.253)
    red = material("Ruby", (0.29, 0.003, 0.008), 0.28, 0.192)
    amber = material("Amber", (0.94, 0.193, 0.009), 0.14, 0.26)
    plate = material("Plate", (0.68, 0.7, 0.69))
    paint = {
        k: material("Paint_" + k, cfg["paint"], 0.51, 0.235)
        for k in ["L", "R", "Ends", "Deck", "Roof", "Accent"]
    }
    body()
    cabin()
    details(cfg)
    for i, y in enumerate(AX):
        for side, tag in [(1, "L"), (-1, "R")]:
            wheel(side, tag, y, i == 0)
    group("SOCKET_driver", (-0.36 * X, 0.17 * Y, 1.17 * H))
    group("SOCKET_chase", (0, 4.5 * Y, 2.15 * H))


if __name__ == "__main__":
    config, out = map(lambda s: Path(s).resolve(), sys.argv[sys.argv.index("--") + 1 :])
    build(json.loads(config.read_text()))
    out.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "base.blend"), compress=True)
    bpy.ops.export_scene.gltf(
        filepath=str(out / "base.glb"),
        export_format="GLB",
        export_apply=True,
        export_yup=True,
    )
