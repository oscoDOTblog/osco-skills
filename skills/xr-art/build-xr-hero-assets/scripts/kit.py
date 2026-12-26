"""kit: build detailed models from code in Blender, without touching the interface.

    import kit as K
    K.reset(); K.collection("SCANNER")
    body = K.box("body", (.06, .12, .03), r=.006, m=K.M("shell", (.08, .09, .1), .45).micro().mat)
    K.save("scanner.blend")

Metres everywhere, Z up. Builders take m=<material>, col=<collection> (default: the active one) and parent=<object>.
For curved bodies that are cut into panels, see panels.py.

Adapted from rk.py in RallyBench: the film, https://github.com/matthewthedude/rallybench-film
Copyright (c) 2026 @matthewabides, MIT licence, see LICENSE-rallybench.txt.
Changes: runs as a module and in Blender 4.5 to 5.3, a review sheet, sockets and nodes for export, car parts removed.
"""
import bpy, bmesh, math, os, sys, random
import numpy as np
from math import sin, cos, pi, radians
from mathutils import Vector, Matrix

COL = None


def vdb():
    """OpenVDB ships inside Blender, but its import name and path differ between versions."""
    try: bpy.utils.expose_bundled_modules()
    except AttributeError: pass
    try: import openvdb as v
    except ImportError: import pyopenvdb as v
    return v


# ================================================================ scene
def reset():
    global COL
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system = "METRIC"
    COL = s.collection
    _cache.clear()
    return s


def collection(name, parent=None, active=True):
    global COL
    c = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(c)
    if active: COL = c
    return c


def save(path):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(path), compress=True)
    print("SAVED", path)


def empty(name, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, col=None, size=0.05):
    o = bpy.data.objects.new(name, None)
    o.empty_display_size = size
    o.location, o.rotation_euler = loc, rot
    o.parent = parent
    (col or COL).objects.link(o)
    return o


def obj(name, me, m=None, col=None, parent=None, matrix=None, smooth=35.0):
    """Wrap mesh data. smooth = auto-smooth angle in degrees, None = flat."""
    o = bpy.data.objects.new(name, me)
    (col or COL).objects.link(o)
    if m is not None:
        me.materials.clear()
        for x in (m if isinstance(m, (list, tuple)) else [m]): me.materials.append(x)
    if smooth is not None: shade(me, smooth)
    if parent: o.parent = parent
    if matrix is not None: o.matrix_world = matrix
    return o


def shade(me, angle=35.0):
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    me.set_sharp_from_angle(angle=radians(angle))


def mesh(name, verts, faces, m=None, uv=None, **kw):
    """verts (n,3), faces list of index tuples or (k,3|4) int array, uv per-vertex (n,2) optional."""
    me = bpy.data.meshes.new(name)
    verts = np.asarray(verts, np.float32)
    if isinstance(faces, np.ndarray):
        k, n = faces.shape
        me.vertices.add(len(verts)); me.vertices.foreach_set("co", verts.ravel())
        me.loops.add(k * n); me.loops.foreach_set("vertex_index", faces.astype(np.int32).ravel())
        me.polygons.add(k); me.polygons.foreach_set("loop_start", np.arange(0, k * n, n, dtype=np.int32))
        me.update(calc_edges=True)
    else:
        me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces]); me.update()
    if uv is not None:
        lay = me.uv_layers.new(name="UVMap")
        idx = np.empty(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", idx)
        lay.data.foreach_set("uv", np.asarray(uv, np.float32)[idx].ravel())
    return obj(name, me, m, **kw)


def from_bm(name, bm, m=None, **kw):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return obj(name, me, m, **kw)


def apply(o):
    """Bake modifiers into the mesh (also turns curves / text into meshes)."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
    if o.type == "MESH":
        o.modifiers.clear(); old = o.data; o.data = me
        if old.users == 0: bpy.data.meshes.remove(old)
        return o
    n = bpy.data.objects.new(o.name, me); n.matrix_world = o.matrix_world.copy(); n.parent = o.parent
    for c in o.users_collection: c.objects.link(n)
    bpy.data.objects.remove(o)
    return n


def join(objs, name):
    """Join meshes into the first object, keeping materials and world positions."""
    objs = [apply(o) if (o.type != "MESH" or o.modifiers) else o for o in objs]
    bm = bmesh.new(); mats = []
    for o in objs:
        me = o.data.copy(); me.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0: me.flip_normals()
        remap = []
        for mt in me.materials:
            if mt not in mats: mats.append(mt)
            remap.append(mats.index(mt))
        if remap:
            mi = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get("material_index", mi)
            me.polygons.foreach_set("material_index", np.asarray(remap, np.int32)[np.clip(mi, 0, len(remap) - 1)])
        bm.from_mesh(me); bpy.data.meshes.remove(me)
    keep = objs[0]
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for mt in mats: me.materials.append(mt)
    col = keep.users_collection[0]
    for o in objs: bpy.data.objects.remove(o)
    n = bpy.data.objects.new(name, me); col.objects.link(n)
    return n


# ================================================================ modifiers
def bevel(o, w, seg=3, angle=30, harden=True):
    b = o.modifiers.new("bevel", "BEVEL")
    b.width, b.segments, b.limit_method, b.angle_limit, b.harden_normals = w, seg, "ANGLE", radians(angle), harden
    b.miter_outer = "MITER_ARC"
    return o


def subsurf(o, lv=2):
    s = o.modifiers.new("sub", "SUBSURF"); s.levels = s.render_levels = lv
    return o


def solidify(o, t, offset=-1):
    s = o.modifiers.new("solid", "SOLIDIFY"); s.thickness, s.offset, s.use_even_offset = t, offset, True
    return o


def boolean(o, cutter, op="DIFFERENCE", keep=False, solver="EXACT"):
    b = o.modifiers.new("bool", "BOOLEAN"); b.operation, b.object, b.solver = op, cutter, solver
    apply(o)
    if not keep: bpy.data.objects.remove(cutter)
    return o


# ================================================================ primitives
def box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), r=0.0, seg=3, m=None, **kw):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if r > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(r, min(size) * 0.499), segments=seg, profile=0.5,
                        affect="EDGES", clamp_overlap=True)
    o = from_bm(name, bm, m, smooth=30, **kw)
    o.location, o.rotation_euler = loc, rot
    return o


def cyl(name, r, h, loc=(0, 0, 0), rot=(0, 0, 0), m=None, seg=48, b=0.0, **kw):
    b = b or min(r, h) * 0.06
    return lathe(name, [(0, -h / 2), (r - b, -h / 2), (r, -h / 2 + b), (r, h / 2 - b), (r - b, h / 2), (0, h / 2)],
                 m, seg, loc=loc, rot=rot, **kw)


def lathe(name, prof, m=None, seg=64, loc=(0, 0, 0), rot=(0, 0, 0), smooth=35, **kw):
    """Revolve [(radius, z), ...] around local Z."""
    vs, fs, rings = [], [], []
    for r, z in prof:
        if r < 1e-7: rings.append([len(vs)]); vs.append((0, 0, z))
        else:
            rings.append(list(range(len(vs), len(vs) + seg)))
            vs += [(r * cos(2 * pi * i / seg), r * sin(2 * pi * i / seg), z) for i in range(seg)]
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1 and len(b) == 1: continue
            if len(a) == 1: fs.append((a[0], b[j], b[i]))
            elif len(b) == 1: fs.append((a[i], a[j], b[0]))
            else: fs.append((a[i], a[j], b[j], b[i]))
    o = mesh(name, vs, fs, m, smooth=smooth, **kw)
    o.location, o.rotation_euler = loc, rot
    return o


# ---------------------------------------------------------------- 2D outlines
def circle(x, y, r, n=48): return [(x + r * cos(2 * pi * i / n), y + r * sin(2 * pi * i / n)) for i in range(n)]


def rrect(w, h, r, n=8, cx=0.0, cy=0.0):
    p = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1):
            a = radians(a0 + 90 * i / n)
            p.append((cx + sx * (w / 2 - r) + r * cos(a), cy + sy * (h / 2 - r) + r * sin(a)))
    return p


def round_poly(pts, r, n=6, closed=True):
    """Fillet the corners of a 2D/3D polyline. r = radius or list of radii."""
    P = [Vector(p) for p in pts]; k = len(P); out = []
    rr = r if isinstance(r, (list, tuple)) else [r] * k
    for i, p in enumerate(P):
        if not closed and i in (0, k - 1): out.append(p.copy()); continue
        a, b = P[i - 1] - p, P[(i + 1) % k] - p
        la, lb = a.length, b.length
        if la < 1e-9 or lb < 1e-9 or rr[i] <= 0: out.append(p.copy()); continue
        a, b = a / la, b / lb
        ang = math.acos(max(-1, min(1, a.dot(b))))
        if ang > pi - 1e-3 or ang < 1e-3: out.append(p.copy()); continue
        t = min(rr[i] / math.tan(ang / 2), la * 0.49, lb * 0.49); rad = t * math.tan(ang / 2)
        c = p + (a + b).normalized() * (rad / sin(ang / 2))
        s, e = p + a * t - c, p + b * t - c
        w = math.acos(max(-1, min(1, s.normalized().dot(e.normalized()))))
        for j in range(n + 1):
            q = j / n
            v = (s * sin((1 - q) * w) + e * sin(q * w)) / sin(w) if w > 1e-5 else s.lerp(e, q)
            out.append(c + v)
    return [tuple(v) for v in out]


def plate(name, outlines, t, bev=0.0005, m=None, loc=(0, 0, 0), rot=(0, 0, 0), matrix=None, **kw):
    """Flat plate in local XY from closed 2D outlines (first = outer, rest = holes), centred on z = 0."""
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions, cu.fill_mode = "2D", "BOTH"
    cu.extrude, cu.bevel_depth, cu.bevel_resolution, cu.offset = max(1e-5, t / 2 - bev), bev, 2, -bev
    for pts in outlines:
        sp = cu.splines.new("POLY"); sp.points.add(len(pts) - 1)
        sp.points.foreach_set("co", np.array([(p[0], p[1], 0, 1) for p in pts], np.float32).ravel()); sp.use_cyclic_u = True
    o = bpy.data.objects.new(name, cu); (kw.get("col") or COL).objects.link(o)
    bpy.context.view_layer.update()
    o = apply(o)
    if m: o.data.materials.clear(); o.data.materials.append(m)
    shade(o.data, 35)
    if kw.get("parent"): o.parent = kw["parent"]
    if matrix is not None: o.matrix_world = matrix
    else: o.location, o.rotation_euler = loc, rot
    return o


def text(body, size, m=None, loc=(0, 0, 0), rot=(0, 0, 0), matrix=None, align="CENTER", extrude=0.00004, name=None,
         font=None, spacing=1.0, shear=0.0, **kw):
    cu = bpy.data.curves.new("txt", "FONT"); cu.body, cu.size, cu.extrude = body, size, extrude
    cu.align_x, cu.align_y, cu.space_character, cu.shear = align, "CENTER", spacing, shear
    if font: cu.font = bpy.data.fonts.load(font, check_existing=True)
    o = bpy.data.objects.new(name or "txt_" + body[:12], cu); (kw.get("col") or COL).objects.link(o)
    bpy.context.view_layer.update(); o = apply(o)
    if m: o.data.materials.clear(); o.data.materials.append(m)
    if kw.get("parent"): o.parent = kw["parent"]
    if matrix is not None: o.matrix_world = matrix
    else: o.location, o.rotation_euler = loc, rot
    return o


# ---------------------------------------------------------------- sweeps
def frames(path, closed=False, up=None):
    """Rotation-minimising frames along a polyline: returns points, tangents, normals, binormals, arc length."""
    P = np.asarray(path, float); n = len(P)
    T = np.empty_like(P)
    if closed: T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    else: T[1:-1] = P[2:] - P[:-2]; T[0] = P[1] - P[0]; T[-1] = P[-1] - P[-2]
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    N = np.empty_like(P)
    a = np.array(up if up is not None else ((0, 0, 1) if abs(T[0][2]) < 0.9 else (0, 1, 0)), float)
    N[0] = a - T[0] * a.dot(T[0]); N[0] /= np.linalg.norm(N[0])
    for i in range(1, n):
        if up is not None: v = a - T[i] * a.dot(T[i])
        else: v = N[i - 1] - T[i] * N[i - 1].dot(T[i])
        l = np.linalg.norm(v); N[i] = v / l if l > 1e-9 else N[i - 1]
    B = np.cross(T, N)
    S = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    return P, T, N, B, S


def sweep(name, path, r=None, prof=None, m=None, seg=20, closed=False, up=None, cap=True, rfun=None, **kw):
    """Tube (r) or arbitrary closed 2D profile [(n, b), ...] along a polyline. UV: u = around, v = metres along."""
    P, T, N, B, S = frames(path, closed, up); n = len(P)
    prof = np.asarray(prof if prof is not None else [(cos(2 * pi * i / seg), sin(2 * pi * i / seg)) for i in range(seg)], float)
    k = len(prof); sc = np.ones(n) * (r if r is not None else 1.0)
    if rfun is not None: sc = sc * np.array([rfun(s / max(S[-1], 1e-9)) for s in S])
    V = (P[:, None, :] + sc[:, None, None] * (N[:, None, :] * prof[None, :, 0:1] + B[:, None, :] * prof[None, :, 1:2])).reshape(-1, 3)
    i = np.arange(n if closed else n - 1)[:, None]; j = np.arange(k)[None, :]
    i2, j2 = (i + 1) % n, (j + 1) % k
    F = np.stack([(i * k + j).ravel(), (i * k + j2).ravel(), (i2 * k + j2).ravel(), (i2 * k + j).ravel()], 1)
    uv = np.stack([np.tile(np.arange(k) / k, n), np.repeat(S[:n] if len(S) >= n else S, k)], 1)
    F = [tuple(f) for f in F]
    if cap and not closed: F += [tuple(range(k))[::-1], tuple((n - 1) * k + q for q in range(k))]
    return mesh(name, V, F, m, uv=uv, **kw)


def tube(name, pts, r, m=None, bend=0.06, n=10, seg=24, **kw):
    """Straight segments with bent corners, e.g. roll-cage tube or hose."""
    return sweep(name, round_poly(pts, bend, n, closed=False), r=r, m=m, seg=seg, **kw)


def smooth_path(pts, n=12):
    """Catmull-Rom through the points: cables, straps."""
    P = np.asarray(pts, float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = Q[i - 1:i + 3]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    return np.array(out + [P[-1]])


def cable(name, pts, r, m=None, n=12, seg=10, **kw): return sweep(name, smooth_path(pts, n), r=r, m=m, seg=seg, **kw)


def strap(name, pts, width, t=0.0022, m=None, normals=None, n=10, **kw):
    """Flat webbing along a smooth path; normals = facing direction per control point (or one vector). UV in metres."""
    P = smooth_path(pts, n); k = len(P)
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    nn = np.asarray(normals if normals is not None else (0, 0, 1), float)
    if nn.ndim == 1: nn = np.tile(nn, (len(pts), 1))
    q = np.linspace(0, len(pts) - 1, k); NN = np.stack([np.interp(q, np.arange(len(pts)), nn[:, a]) for a in range(3)], 1)
    NN -= T * (NN * T).sum(1, keepdims=True); NN /= np.linalg.norm(NN, axis=1, keepdims=True)
    W = np.cross(T, NN); S = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    e = t * 0.45
    prof = [(-width / 2, 0), (-width / 2 + e, t / 2), (0, t / 2 * 1.06), (width / 2 - e, t / 2), (width / 2, 0),
            (width / 2 - e, -t / 2), (0, -t / 2), (-width / 2 + e, -t / 2)]
    V, uv = [], []
    for a, b in prof: V.append(P + W * a + NN * b); uv.append(np.stack([np.full(k, a), S], 1))
    V = np.stack(V, 1).reshape(-1, 3); uv = np.stack(uv, 1).reshape(-1, 2); c = len(prof); F = []
    for i in range(k - 1):
        for j in range(c): F.append((i * c + j, i * c + (j + 1) % c, (i + 1) * c + (j + 1) % c, (i + 1) * c + j))
    F += [tuple(range(c)), tuple((k - 1) * c + j for j in range(c))[::-1]]
    return mesh(name, V, F, m, uv=uv, smooth=50, **kw)


def grid(name, fn, nu, nv, m=None, uv_scale=(1, 1), u=(0, 1), v=(0, 1), **kw):
    """Surface from fn(U, V) -> (..., 3) evaluated on arrays."""
    U, V = np.meshgrid(np.linspace(*u, nu), np.linspace(*v, nv)); P = np.asarray(fn(U, V), float).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1)); a = (j * nu + i).ravel()
    return mesh(name, P, np.stack([a, a + 1, a + nu + 1, a + nu], 1), m, uv=np.stack([U.ravel() * uv_scale[0], V.ravel() * uv_scale[1]], 1), **kw)


# ================================================================ fasteners and details (mesh data is shared)
_cache = {}


def frame_matrix(loc, normal, up=(0, 0, 1), scale=1.0):
    """Local Z = normal, local Y = as close to `up` as possible."""
    z = Vector(normal).normalized(); u = Vector(up)
    if abs(u.normalized().dot(z)) > 0.98: u = Vector((0, 1, 0)) if abs(z.y) < 0.9 else Vector((1, 0, 0))
    x = u.cross(z).normalized(); y = z.cross(x)
    M = Matrix((x, y, z)).transposed().to_4x4(); M.translation = Vector(loc)
    return M @ Matrix.Scale(scale, 4)


def fastener(kind, d, loc, normal=(0, 0, 1), m=None, spin=None, parent=None, col=None):
    """kind: 'hex' (bolt head + washer), 'cap' (socket cap), 'button' (dome socket), 'rivet', 'dzus' (quarter-turn). d = head diameter."""
    key = (kind, m.name if m else "")
    if key not in _cache:
        tmp = bpy.data.collections.new("_tmp")
        if kind == "rivet": o = lathe("f", [(.5, 0), (.5, .05), (.42, .16), (.25, .24), (.12, .26), (.10, .22), (0, .22)], m, 24, col=tmp)
        elif kind == "button": o = lathe("f", [(.5, 0), (.5, .04), (.44, .16), (.32, .25), (.27, .27), (.25, .25), (.25, .08), (0, .08)], m, 30, col=tmp)
        elif kind == "cap": o = lathe("f", [(.5, 0), (.5, .54), (.45, .6), (.30, .6), (.27, .57), (.27, .28), (0, .28)], m, 36, col=tmp)
        elif kind == "dzus": o = lathe("f", [(.5, 0), (.5, .05), (.45, .10), (.36, .10), (.34, .06), (.12, .06), (.10, .09), (0, .09)], m, 36, col=tmp)
        else:
            a = lathe("f", [(0, 0), (.62, 0), (.62, .07), (.59, .10), (.3, .10)], m, 36, col=tmp)
            bm = bmesh.new(); bm.from_mesh(a.data)
            h = [bm.verts.new((.5 * cos(pi / 3 * i), .5 * sin(pi / 3 * i), .10)) for i in range(6)]
            t = [bm.verts.new((.5 * cos(pi / 3 * i), .5 * sin(pi / 3 * i), .40)) for i in range(6)]
            c = [bm.verts.new((.43 * cos(pi / 3 * i), .43 * sin(pi / 3 * i), .455)) for i in range(6)]
            for i in range(6):
                j = (i + 1) % 6; bm.faces.new((h[i], h[j], t[j], t[i])); bm.faces.new((t[i], t[j], c[j], c[i]))
            bm.faces.new(c); bm.to_mesh(a.data); bm.free(); shade(a.data, 25); o = a
        _cache[key] = o.data; bpy.data.objects.remove(o); bpy.data.collections.remove(tmp)
    o = bpy.data.objects.new("fast_" + kind, _cache[key]); (col or COL).objects.link(o)
    M = frame_matrix(loc, normal) @ Matrix.Rotation(random.uniform(0, 6.28) if spin is None else spin, 4, "Z") @ Matrix.Scale(d, 4)
    if parent: o.parent = parent; o.matrix_local = M
    else: o.matrix_world = M
    return o


def weld(name, pts, r=0.0028, m=None, pitch=0.0032, closed=True, **kw):
    """'Stack of dimes' TIG bead along a dense polyline."""
    P = np.asarray(pts, float); d = np.linalg.norm(np.diff(np.vstack([P, P[:1]]) if closed else P, axis=0), axis=1)
    S = np.concatenate([[0], np.cumsum(d)]); L = S[-1]; k = max(8, int(L / pitch * 6)); q = np.linspace(0, L, k, endpoint=not closed)
    Q = np.vstack([P, P[:1]]) if closed else P
    R = np.stack([np.interp(q, S, Q[:, a]) for a in range(3)], 1); ph = (q / pitch) % 1.0
    return sweep(name, R, r=1.0, prof=[(cos(2 * pi * i / 8), sin(2 * pi * i / 8)) for i in range(8)], m=m, closed=closed,
                 rfun=lambda s: r * (0.80 + 0.28 * math.sqrt(max(0, 1 - ((s * L / pitch) % 1.0) ** 2))), cap=not closed, **kw)


def stitches(name, pts, normals, m=None, spacing=0.0042, length=0.0030, r=0.00036, lift=0.0002, **kw):
    """Row of raised thread stitches along a polyline lying on a surface."""
    P = np.asarray(pts, float); N = np.asarray(normals, float)
    if N.ndim == 1: N = np.tile(N, (len(P), 1))
    S = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); k = int(S[-1] / spacing)
    if k < 1: return None
    f = lambda q, A: np.stack([np.interp(q, S, A[:, a]) for a in range(3)], 1)
    q = (np.arange(k) + 0.5) * spacing; A, B, Q = f(q - length / 2, P), f(q + length / 2, P), f(q, N)
    Q /= np.linalg.norm(Q, axis=1, keepdims=True); D = B - A; D /= np.linalg.norm(D, axis=1, keepdims=True) + 1e-12; W = np.cross(D, Q)
    V = []; sides = 6
    for t, w, h in ((0, .35, -.6), (.2, 1, .25), (.5, 1, .55), (.8, 1, .25), (1, .35, -.6)):
        c = A + (B - A) * t + Q * (lift + r * h)
        for j in range(sides): V.append(c + (W * cos(2 * pi * j / sides) + Q * sin(2 * pi * j / sides)) * r * w)
    V = np.stack(V, 1).reshape(-1, 3); per = 5 * sides; F = []
    for a in range(4):
        for j in range(sides): F.append((a * sides + j, a * sides + (j + 1) % sides, (a + 1) * sides + (j + 1) % sides, (a + 1) * sides + j))
    F = (np.array(F)[None] + (np.arange(k) * per)[:, None, None]).reshape(-1, 4)
    return mesh(name, V, F, m, smooth=80, **kw)


# ================================================================ SDF sculpting (numpy -> OpenVDB -> quads)
class SDF:
    """Signed distance sculpting. Build with smooth unions, then .mesh(). Example:
        s = K.SDF((-.1,-.1,-.1), (.1,.1,.1), 0.001); s.add(K.sd_capsule(s.p, a, b, r1, r2), k=0.006); o = s.mesh("Hand", mat)"""

    def __init__(self, lo, hi, voxel):
        self.lo, self.h = np.asarray(lo, float), voxel
        n = np.ceil((np.asarray(hi, float) - self.lo) / voxel).astype(int) + 1
        ax = [np.float32(self.lo[i] + voxel * np.arange(n[i])) for i in range(3)]
        self.p = np.stack(np.meshgrid(*ax, indexing="ij"), -1); self.d = np.full(n, 1e3, np.float32)

    def add(self, d, k=0.0): self.d = smin(self.d, d, k); return self
    def cut(self, d, k=0.0): self.d = -smin(-self.d, d, k); return self
    def intersect(self, d, k=0.0): self.d = -smin(-self.d, -d, k); return self
    def shell(self, t): self.d = np.abs(self.d) - t / 2; return self

    def mesh(self, name, m=None, iso=0.0, relax=0, **kw):
        g = vdb().FloatGrid(self.h * 4); g.copyFromArray(np.clip(self.d, -self.h * 4, self.h * 4).astype(np.float32))
        v, q = g.convertToQuads(isovalue=iso)
        o = mesh(name, v * self.h + self.lo, q[:, ::-1].astype(np.int32), m, smooth=None, **kw)
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        for _ in range(relax): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        bm.to_mesh(o.data); bm.free(); shade(o.data, 180)
        return o


def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)


def _len(v): return np.sqrt((v * v).sum(-1))


def sd_sphere(p, c, r): return _len(p - np.asarray(c, np.float32)) - r


def sd_ellipsoid(p, c, r, R=None):
    q = p - np.asarray(c, np.float32)
    if R is not None: q = q @ np.asarray(R, np.float32)
    r = np.asarray(r, np.float32); k0 = _len(q / r); k1 = _len(q / (r * r)); return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def sd_capsule(p, a, b, r1, r2=None):
    a, b = np.asarray(a, np.float32), np.asarray(b, np.float32); r2 = r1 if r2 is None else r2
    pa, ba = p - a, b - a; h = np.clip((pa @ ba) / max(1e-12, float(ba @ ba)), 0, 1)
    return _len(pa - h[..., None] * ba) - (r1 + (r2 - r1) * h)


def sd_box(p, c, half, r=0.0, R=None):
    q = p - np.asarray(c, np.float32)
    if R is not None: q = q @ np.asarray(R, np.float32)
    q = np.abs(q) - (np.asarray(half, np.float32) - r); return _len(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r


def sd_torus(p, c, axis, R, r):
    ax = np.asarray(axis, np.float32); ax = ax / np.linalg.norm(ax); q = p - np.asarray(c, np.float32)
    h = q @ ax; return np.sqrt((_len(q - h[..., None] * ax) - R) ** 2 + h * h) - r


def displace(o, fn):
    """fn(co (n,3), no (n,3)) -> signed offset (n,) along the normal, or (n,3) vector."""
    me = o.data; n = len(me.vertices); co = np.empty(n * 3, np.float32); no = np.empty(n * 3, np.float32)
    me.vertices.foreach_get("co", co); me.vertex_normals.foreach_get("vector", no); co, no = co.reshape(-1, 3), no.reshape(-1, 3)
    d = np.asarray(fn(co, no)); co = co + (no * d[:, None] if d.ndim == 1 else d)
    me.vertices.foreach_set("co", co.astype(np.float32).ravel()); me.update()
    return o


def fbm(p, scale=1.0, octaves=4, seed=0, gain=0.5):
    """Vectorised gradient-free value noise, range about [-1, 1]. p (n, 3) or (n, 2)."""
    p = np.asarray(p, np.float64) * scale
    if p.shape[-1] == 2: p = np.concatenate([p, np.zeros(p.shape[:-1] + (1,))], -1)
    out, amp, tot = 0, 1.0, 0.0
    for o in range(octaves):
        i = np.floor(p).astype(np.int64); f = p - i; f = f * f * f * (f * (f * 6 - 15) + 10); v = 0
        for c in range(8):
            q = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); g = i + q
            h = (g[..., 0] * 73856093 ^ g[..., 1] * 19349663 ^ g[..., 2] * 83492791 ^ (seed + o) * 2654435761) & 0xFFFFFFFF
            h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF; h = (h ^ (h >> 16)) / 4294967295.0 * 2 - 1
            v = v + h * np.prod(np.where(q == 1, f, 1 - f), -1)
        out = out + v * amp; tot += amp; amp *= gain; p = p * 2.03 + 17.17
    return out / tot


# ================================================================ materials
class M:
    """Small node-graph helper around one Principled BSDF."""

    def __init__(self, name, color=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, **kw):
        self.m = bpy.data.materials.new(name); self.m.use_nodes = True
        self.nt = self.m.node_tree; self.b = self.nt.nodes["Principled BSDF"]
        self.b.inputs["Base Color"].default_value = (*color, 1); self.b.inputs["Roughness"].default_value = rough
        self.b.inputs["Metallic"].default_value = metal; self.color = color; self.last_normal = None; self._tc = None
        for k, v in kw.items(): self.b.inputs[k.replace("_", " ")].default_value = (*v, 1) if isinstance(v, tuple) and len(v) == 3 and "Color" in k or k.endswith("Tint") and isinstance(v, tuple) else v

    def n(self, t, **inp):
        x = self.nt.nodes.new("ShaderNode" + t)
        for k, v in inp.items():
            k2 = k.replace("_", " ")
            if hasattr(x, k) and k not in x.inputs and k2 not in x.inputs: setattr(x, k, v)
            else: self.set(x, k2 if k2 in x.inputs else k, v)
        return x

    def set(self, node, sock, v):
        s = node.inputs[sock]
        if isinstance(v, bpy.types.NodeSocket): self.nt.links.new(v, s)
        elif isinstance(v, bpy.types.Node): self.nt.links.new(v.outputs[0], s)
        else: s.default_value = (*v, 1) if s.type == "RGBA" and len(v) == 3 else v

    def coord(self, kind="Object"):
        if self._tc is None: self._tc = self.n("TexCoord")
        return self._tc.outputs[kind]

    def noise(self, scale, detail=5, rough=0.55, coord=None, dist=0.0, out="Fac"):
        x = self.n("TexNoise", Vector=coord or self.coord(), Scale=scale, Detail=detail, Roughness=rough, Distortion=dist); return x.outputs[out]

    def ramp(self, fac, stops):
        """stops [(pos, colour or grey), ...]"""
        r = self.n("ValToRGB", Fac=fac); e = r.color_ramp.elements
        g = lambda c: (*c, 1) if isinstance(c, (tuple, list)) else (c, c, c, 1)
        e[0].position, e[0].color = stops[0][0], g(stops[0][1]); e[1].position, e[1].color = stops[-1][0], g(stops[-1][1])
        for p, c in stops[1:-1]: x = e.new(p); x.color = g(c)
        return r.outputs["Color"]

    def range(self, v, a, b, c, d): return self.n("MapRange", Value=v, From_Min=a, From_Max=b, To_Min=c, To_Max=d).outputs["Result"]

    def math(self, op, a, b=0.0, c=None):
        x = self.n("Math"); x.operation = op; self.set(x, 0, a); self.set(x, 1, b)
        if c is not None: self.set(x, 2, c)
        return x.outputs[0]

    def mix(self, fac, a, b):
        x = self.n("Mix"); x.data_type = "RGBA"
        ins = [s for s in x.inputs if s.enabled]; self.set_sock(ins[0], fac); self.set_sock(ins[1], a); self.set_sock(ins[2], b)
        return [s for s in x.outputs if s.enabled][0]

    def set_sock(self, s, v):
        if isinstance(v, bpy.types.NodeSocket): self.nt.links.new(v, s)
        else: s.default_value = (*v, 1) if s.type == "RGBA" and len(v) == 3 else v

    def bump(self, height, strength=0.3, dist=0.001):
        x = self.n("Bump", Height=height, Strength=strength, Distance=dist)
        if self.last_normal: self.nt.links.new(self.last_normal, x.inputs["Normal"])
        self.last_normal = x.outputs["Normal"]; self.nt.links.new(self.last_normal, self.b.inputs["Normal"]); return self

    def base(self, v): self.set(self.b, "Base Color", v); return self
    def rough(self, v): self.set(self.b, "Roughness", v); return self
    def link(self, sock, v): self.set(self.b, sock, v); return self

    # ---- ready-made layers
    def micro(self, scale=1500, strength=0.2, dist=0.0002): return self.bump(self.noise(scale, 3), strength, dist)
    def rough_var(self, lo, hi, scale=25): return self.rough(self.range(self.noise(scale, 8, 0.65), 0.35, 0.65, lo, hi))

    def wear(self, color, amount=0.5, scale=60):
        """Lighter scuffs on convex edges (needs reasonably dense meshes) broken up by noise."""
        p = self.range(self.n("NewGeometry").outputs["Pointiness"], 0.505, 0.56, 0, 1); k = self.range(self.noise(scale, 8, 0.7), 0.40, 0.62, 0, 1)
        f = self.math("MULTIPLY", self.math("MULTIPLY", p, k), amount)
        cur = self.b.inputs["Base Color"]; src = cur.links[0].from_socket if cur.links else tuple(cur.default_value)[:3]
        return self.base(self.mix(f, src, color))

    def dust(self, color=(0.16, 0.13, 0.10), amount=0.35, scale=9, up=True):
        """Dust and dried mud film, stronger on upward faces."""
        k = self.range(self.noise(scale, 9, 0.68), 0.42, 0.72, 0, 1)
        if up:
            z = self.n("SeparateXYZ", Vector=self.n("NewGeometry").outputs["Normal"]).outputs["Z"]
            k = self.math("MULTIPLY", k, self.range(z, -0.2, 0.9, 0.25, 1.0))
        f = self.math("MULTIPLY", k, amount); cur = self.b.inputs["Base Color"]
        src = cur.links[0].from_socket if cur.links else tuple(cur.default_value)[:3]
        self.base(self.mix(f, src, color)); r = self.b.inputs["Roughness"]
        rs = r.links[0].from_socket if r.links else r.default_value
        return self.rough(self.math("ADD", self.math("MULTIPLY", rs, self.math("SUBTRACT", 1.0, f)), self.math("MULTIPLY", f, 0.92)))

    @property
    def mat(self): return self.m


def emissive(name, color, strength):
    x = M(name, (0, 0, 0), 0.4); x.link("Emission Color", color); x.link("Emission Strength", strength); return x.mat


def tex_image(path, colorspace="sRGB"):
    im = bpy.data.images.load(path, check_existing=True); im.colorspace_settings.name = colorspace; return im


# ================================================================ rendering
def gpu(scene=None):
    s = scene or bpy.context.scene; s.render.engine = "CYCLES"
    p = bpy.context.preferences.addons["cycles"].preferences
    for t in (("METAL",) if sys.platform == "darwin" else ("OPTIX", "CUDA", "HIP", "ONEAPI")):
        try:
            p.compute_device_type = t; p.get_devices()
            for d in p.devices: d.use = d.type == t
            if any(d.use for d in p.devices): s.cycles.device = "GPU"; return t
        except Exception: pass
    s.cycles.device = "CPU"; return "CPU"


def look_at(loc, target, up=(0, 0, 1), roll=0.0):
    z = (Vector(loc) - Vector(target)).normalized(); x = Vector(up).cross(z).normalized()
    R = Matrix((x, z.cross(x), z)).transposed(); return (R @ Matrix.Rotation(radians(roll), 3, "Z")).to_euler()


def camera(name, loc, target, hfov=None, lens=None, roll=0.0, fstop=None, focus=None, up=(0, 0, 1)):
    c = bpy.data.cameras.new(name); o = bpy.data.objects.new(name, c); bpy.context.scene.collection.objects.link(o)
    o.location = loc; o.rotation_euler = look_at(loc, target, up, roll); c.clip_start = 0.01; c.clip_end = 5000
    if hfov: c.angle = radians(hfov)
    if lens: c.lens = lens
    if fstop: c.dof.use_dof = True; c.dof.aperture_fstop = fstop; c.dof.focus_distance = focus or (Vector(target) - Vector(loc)).length
    bpy.context.scene.camera = o; return o


def area(name, loc, target, sx, sy, power, color=(1, 1, 1)):
    d = bpy.data.lights.new(name, "AREA"); d.shape, d.size, d.size_y, d.energy, d.color = "RECTANGLE", sx, sy, power, color
    o = bpy.data.objects.new(name, d); o.location = loc; o.rotation_euler = look_at(loc, target, (0, 0, 1) if abs((Vector(loc) - Vector(target)).normalized().z) < .98 else (0, 1, 0))
    bpy.context.scene.collection.objects.link(o); return o


def studio(size=1.0, center=(0, 0, 0), strength=1.0):
    """Neutral softboxes and a grey sky, scaled to the model. The same light for every review and comparison picture."""
    s = bpy.context.scene; c = Vector(center); w = bpy.data.worlds.new("STUDIO"); s.world = w; w.use_nodes = True
    b = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); b.inputs[0].default_value = (.62, .68, .76, 1); b.inputs[1].default_value = .55 * strength; k = size * size * strength
    return [area("KEY", c + Vector((1.5, 2.0, 1.9)) * size, c, 1.6 * size, 1.6 * size, 85 * k, (1, .96, .90)),
            area("FILL", c + Vector((-2.2, .9, .8)) * size, c, 1.8 * size, 1.8 * size, 26 * k, (.86, .93, 1)),
            area("RIM", c + Vector((-.6, -2.3, 1.7)) * size, c, 2.4 * size, .6 * size, 70 * k)]


def bounds(objs=None):
    """Lowest and highest corner of all visible meshes, in world space."""
    P = []; bpy.context.view_layer.update()
    for o in objs or bpy.context.scene.objects:
        if o.type in {"MESH", "CURVE", "FONT"} and not o.hide_render and not o.name.startswith("COL_"): P += [o.matrix_world @ Vector(v) for v in o.bound_box]
    P = np.array([tuple(p) for p in P]); return P.min(0), P.max(0)


def orbit(center, radius, azimuth, elevation, hfov=30, fill=1.25):
    """Camera on a sphere that frames a ball of the given radius. Azimuth 0 looks at the front (+Y side), 90 at the right (+X) side, degrees."""
    a, e = radians(azimuth), radians(elevation); d = radius / sin(radians(hfov) / 2) / fill; c = Vector(center)
    return camera("CAM", c + Vector((sin(a) * cos(e), cos(a) * cos(e), sin(e))) * d, c, hfov=hfov)


def render(path, w=960, h=720, samples=48, exposure=0.0, transparent=False, raw=False):
    """One Cycles picture. raw = linear EXR without a film curve, for measuring."""
    s = bpy.context.scene; dev = gpu(s); r = s.render; r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100; r.film_transparent = transparent; r.filepath = os.path.abspath(path)
    r.image_settings.file_format = "OPEN_EXR" if raw else "PNG"; s.cycles.samples = samples; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = .02; s.cycles.use_denoising = True; s.cycles.seed = 1
    s.view_settings.view_transform = "Raw" if raw else "AgX"; s.view_settings.exposure = 0 if raw else exposure
    os.makedirs(os.path.dirname(r.filepath), exist_ok=True); bpy.ops.render.render(write_still=True); print("RENDERED", dev, r.filepath, flush=True)


def read_exr(path):
    """Linear picture as (h, w, 4) floats, row 0 at the bottom."""
    im = bpy.data.images.load(os.path.abspath(path), check_existing=False); im.colorspace_settings.name = "Non-Color"; a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(im.size[1], im.size[0], 4); bpy.data.images.remove(im); return a


def review(folder, views=((30, 12), (150, 20), (270, 5), (0, 65)), close=None, w=800, h=640, samples=40):
    """Pictures from several sides (azimuth, elevation) under the studio light. close = [(name, position, target, hfov)] for details and for the player's own view."""
    lo, hi = bounds(); c = (lo + hi) / 2; r = float(np.linalg.norm(hi - lo) / 2); L = studio(2 * r, c); out = []
    for a, e in views: orbit(c, r, a, e); out.append(os.path.join(folder, f"view_{a:03d}_{e:+03d}.png")); render(out[-1], w, h, samples)
    for n, p, t, f in close or []: camera("CLOSE", p, t, hfov=f); out.append(os.path.join(folder, f"close_{n}.png")); render(out[-1], w, h, samples)
    for o in L: bpy.data.objects.remove(o)
    for o in [o for o in bpy.context.scene.objects if o.type == "CAMERA"]: bpy.data.objects.remove(o)
    return out


# ================================================================ what the game needs
def node(name, pivot=(0, 0, 0), rot=(0, 0, 0), parent=None):
    """A part that moves on its own in the game (wheel, lid, visor, trigger). Give its meshes parent=<this>. pivot = the point it turns about."""
    return empty("NODE_" + name, pivot, rot, parent=parent, size=.02)


def socket(name, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    """A named place the game can look up: grip, muzzle, seat."""
    return empty("SOCKET_" + name, loc, rot, parent=parent, size=.02)


def stats():
    dg = bpy.context.evaluated_depsgraph_get(); t = n = 0
    for o in bpy.context.scene.objects:
        if o.type in {"MESH", "CURVE", "FONT"} and not o.hide_render:
            e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); t += len(me.loop_triangles); n += 1; e.to_mesh_clear()
    print(f"STATS objects={n} triangles={t}"); return t
