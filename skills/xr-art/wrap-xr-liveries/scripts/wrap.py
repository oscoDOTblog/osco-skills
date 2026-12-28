"""wrap: paint a livery onto a 3D model by projecting it from five sides, so artwork runs across doors and seams without breaks.

    python wrap.py unwrap car.glb car-uv.glb material=paint size=2048        one flat piece per side, for models without usable UVs
    python wrap.py paint  car-uv.glb out/heron details.json livery.json      -> _base.png, _orm.png and one flat proof per side
    python wrap.py guide  car-uv.glb out/guide details.json                  -> blank pictures of every side, to draw on
    python wrap.py apply  car-uv.glb out/heron car-heron.glb                 -> a copy of the model that wears the livery

Layers with "raise" also give _normal.png, so sunken door gaps catch the light. paint takes shade=shade.png, soft shadows on the same UVs.
material=paint is the default. Give several with commas or a pattern: material=Paint_L,Paint_R or "material=Paint_*". They share one picture.
Needs numpy, scipy, opencv-python and cairocffi. All sizes are metres on the model. GLB axes: +Z front, +Y up, +X the car's own left."""
import fnmatch, json, math, os, struct, sys
import numpy as np, cv2, cairocffi as C
from scipy import ndimage

VIEWS = {  # name: (towards the viewer, viewer's right, viewer's up)
    "left": ((1, 0, 0), (0, 0, -1), (0, 1, 0)), "right": ((-1, 0, 0), (0, 0, 1), (0, 1, 0)), "top": ((0, 1, 0), (-1, 0, 0), (0, 0, 1)),
    "front": ((0, 0, 1), (1, 0, 0), (0, 1, 0)), "rear": ((0, 0, -1), (-1, 0, 0), (0, 1, 0))}
ORDER = ["top", "front", "rear", "left", "right"]                    # later ones win where two sides meet
KIND = {5120: "i1", 5121: "u1", 5122: "i2", 5123: "u2", 5125: "u4", 5126: "f4"}; WIDTH = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)


# ---------------------------------------------------------------- GLB
def load(path):
    b = open(path, "rb").read(); n = struct.unpack_from("<I", b, 12)[0]; return json.loads(b[20:20 + n]), bytearray(b[28 + n:])


def save(path, j, blob):
    blob += b"\0" * (-len(blob) % 4); j["buffers"] = [dict(byteLength=len(blob))]; t = json.dumps(j, separators=(",", ":")).encode(); t += b" " * (-len(t) % 4)
    open(path, "wb").write(struct.pack("<III", 0x46546C67, 2, 28 + len(t) + len(blob)) + struct.pack("<II", len(t), 0x4E4F534A) + t + struct.pack("<II", len(blob), 0x4E4942) + blob)


def read(j, blob, i):
    a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]; w = WIDTH[a["type"]]; t = np.dtype(KIND[a["componentType"]]); o = v.get("byteOffset", 0) + a.get("byteOffset", 0); s = v.get("byteStride") or t.itemsize * w
    q = np.lib.stride_tricks.as_strided(np.frombuffer(blob, np.uint8, offset=o, count=s * (a["count"] - 1) + t.itemsize * w), (a["count"], t.itemsize * w), (s, 1)).copy().view(t).reshape(a["count"], w)
    return q / np.iinfo(t).max if a.get("normalized") else q


def add(j, blob, a, index=False):
    blob += b"\0" * (-len(blob) % 4); j["bufferViews"].append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=34963 if index else 34962)); blob += a.tobytes()
    d = dict(bufferView=len(j["bufferViews"]) - 1, componentType={"f4": 5126, "u4": 5125}[a.dtype.kind + str(a.dtype.itemsize)], count=len(a), type={1: "SCALAR", 2: "VEC2", 3: "VEC3"}[1 if a.ndim == 1 else a.shape[1]])
    if a.ndim > 1 and a.shape[1] == 3: d.update(min=a.min(0).astype(float).tolist(), max=a.max(0).astype(float).tolist())
    j["accessors"].append(d); return len(j["accessors"]) - 1


def match(j, material): return {i for i, m in enumerate(j.get("materials", [])) if any(fnmatch.fnmatchcase(m.get("name", ""), q) for q in material.split(","))}


def parts(j, blob, material):
    """Every painted piece in world space: name, primitive, positions, normals, uv, triangles."""
    out = []; wanted = match(j, material)
    def walk(i, M):
        n = j["nodes"][i]; L = np.eye(4)
        if "matrix" in n: L = np.array(n["matrix"], float).reshape(4, 4).T
        else:
            x, y, z, w = n.get("rotation", (0, 0, 0, 1)); L[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(n.get("scale", (1, 1, 1))); L[:3, 3] = n.get("translation", (0, 0, 0))
        M = M @ L
        for p in j["meshes"][n["mesh"]]["primitives"] if "mesh" in n else ():
            if p.get("material") not in wanted: continue
            if "KHR_draco_mesh_compression" in p.get("extensions", {}) or "bufferView" not in j["accessors"][p["attributes"]["POSITION"]]: raise SystemExit("wrap: this model is compressed. Paint the version from before compression")
            a = p["attributes"]; P = read(j, blob, a["POSITION"]) @ M[:3, :3].T + M[:3, 3]; N = read(j, blob, a["NORMAL"]) @ np.linalg.inv(M[:3, :3]); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-20
            out.append(dict(name=n.get("name", ""), prim=p, P=P, N=N, U=read(j, blob, a["TEXCOORD_0"]) if "TEXCOORD_0" in a else None, T=(read(j, blob, p["indices"]).ravel() if "indices" in p else np.arange(len(P))).astype(np.int64).reshape(-1, 3)))
        for c in n.get("children", ()): walk(c, M)
    for r in j["scenes"][j.get("scene", 0)]["nodes"]: walk(r, np.eye(4))
    if not out: raise SystemExit(f"wrap: nothing uses a material called {material!r}. Found: {[m.get('name') for m in j.get('materials', [])]}")
    return out


# ---------------------------------------------------------------- unwrap: one flat piece per side
def unwrap(src, dst, material="paint", size=2048, gap=6, small=.004):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    j, blob = load(src); ps = parts(j, blob, material); D = np.array([VIEWS[v][0] for v in ORDER] + [(0, -1, 0)], float); isl = []
    for k, p in enumerate(ps):
        T = p["T"]; A = np.cross(p["P"][T[:, 1]] - p["P"][T[:, 0]], p["P"][T[:, 2]] - p["P"][T[:, 0]]); area = np.linalg.norm(A, axis=1) / 2; A = A * np.where((A * p["N"][T].sum(1)).sum(1) < 0, -1, 1)[:, None]; lab = np.argmax(A @ D.T, 1); m = len(T)
        _, w = np.unique(np.round(p["P"], 5), axis=0, return_inverse=True); W = w.reshape(-1)[T]                 # neighbours across split vertices too
        e = np.sort(np.concatenate([W[:, [0, 1]], W[:, [1, 2]], W[:, [2, 0]]]), 1); f = np.tile(np.arange(m), 3); o = np.lexsort((e[:, 1], e[:, 0])); e, f = e[o], f[o]; s = (e[1:] == e[:-1]).all(1); a, b = f[:-1][s], f[1:][s]
        for _ in range(12):                                                                                     # crumbs join the neighbour they share most edges with
            q = lab[a] == lab[b]; n, c = connected_components(coo_matrix((np.ones(q.sum()), (a[q], b[q])), (m, m)), False); ca = np.bincount(c, area, n); tiny = ca < small
            x = ~q & (tiny[c[a]] | tiny[c[b]]); votes = np.zeros((n, 6)); np.add.at(votes, (c[a[x]], lab[b[x]]), 1); np.add.at(votes, (c[b[x]], lab[a[x]]), 1); move = tiny & (votes.sum(1) > 0)
            if not move.any(): break
            lab = np.where(move[c], votes.argmax(1)[c], lab)
        for i in range(n):
            t = np.nonzero(c == i)[0]; v = (ORDER + ["under"])[lab[t[0]]]; r, u = (VIEWS[v][1:] if v != "under" else ((1, 0, 0), (0, 0, 1))); q = p["P"][T[t]] @ np.array([r, u], float).T; turn = v == "top" and np.ptp(q[..., 1]) > np.ptp(q[..., 0])
            if turn: q = np.stack([-q[..., 1], q[..., 0]], -1)
            isl.append(dict(part=k, tri=t, q=q - q.min((0, 1)), wh=np.ptp(q.reshape(-1, 2), 0)))
    isl.sort(key=lambda d: -d["wh"][1]); lo, hi = 1.0, size * 4.0
    def pack(s):
        x = y = gap; row = 0; free = []; pos = []
        for d in isl:
            w, h = (d["wh"] * s + gap); done = False
            for f in free:                                                                                      # corners left beside earlier rows
                if w <= f[2] and h <= f[3]: pos.append((f[0], f[1])); free.append([f[0], f[1] + h, w, f[3] - h]); f[0] += w; f[2] -= w; done = True; break
            if done: continue
            if x + w > size:
                free.append([x, y, size - x, row]); x, y, row = gap, y + row, 0
            if x + w > size or y + h > size: return None
            pos.append((x, y)); row = max(row, h); free.append([x, y + h, w, row - h]) if row > h else None; x += w
        return pos
    for _ in range(30):
        mid = (lo + hi) / 2; lo, hi = (mid, hi) if pack(mid) else (lo, mid)
    pos = pack(lo); new = [dict(P=[], N=[], U=[], T=[], n=0) for _ in ps]
    for d, (x, y) in zip(isl, pos):
        p, o = ps[d["part"]], new[d["part"]]; v, t = np.unique(p["T"][d["tri"]], return_inverse=True); uv = np.empty((len(v), 2)); uv[t.reshape(-1)] = d["q"].reshape(-1, 2) * lo; uv = np.stack([x + uv[:, 0], y + d["wh"][1] * lo - uv[:, 1]], 1) / size
        o["P"].append(v); o["U"].append(uv); o["T"].append(t.reshape(-1, 3) + o["n"]); o["n"] += len(v)
    for p, o in zip(ps, new):
        v = np.concatenate(o["P"]); a = p["prim"]["attributes"]; p["prim"]["attributes"] = dict(POSITION=add(j, blob, read(j, blob, a["POSITION"])[v].astype("f4")), NORMAL=add(j, blob, read(j, blob, a["NORMAL"])[v].astype("f4")), TEXCOORD_0=add(j, blob, np.concatenate(o["U"]).astype("f4"))); p["prim"]["indices"] = add(j, blob, np.concatenate(o["T"]).astype("u4").ravel(), True)
    save(dst, *compact(j, blob)); print(f"{len(isl)} pieces, {lo:.0f} texels per metre, sharp from {180 / math.pi * 25 / lo:.1f} m on a Quest 3"); return lo


def compact(j, blob):
    """Drop what no primitive uses any more."""
    use = sorted({i for m in j["meshes"] for p in m["primitives"] for i in [*p["attributes"].values(), *([p["indices"]] if "indices" in p else [])]}); out = bytearray(); views = []; acc = []
    for i in use:
        a = dict(j["accessors"][i]); q = read(j, blob, i) if not a.get("normalized") else None
        if q is None: v = j["bufferViews"][a["bufferView"]]; o = v.get("byteOffset", 0) + a.get("byteOffset", 0); raw = bytes(blob[o:o + a["count"] * WIDTH[a["type"]] * np.dtype(KIND[a["componentType"]]).itemsize])
        else: raw = q.tobytes()
        out += b"\0" * (-len(out) % 4); views.append(dict(buffer=0, byteOffset=len(out), byteLength=len(raw))); out += raw; a.update(bufferView=len(views) - 1); a.pop("byteOffset", 0); acc.append(a)
    to = {i: k for k, i in enumerate(use)}
    for im in j.get("images", []):
        v = j["bufferViews"][im["bufferView"]]; o = v.get("byteOffset", 0); out += b"\0" * (-len(out) % 4); views.append(dict(buffer=0, byteOffset=len(out), byteLength=v["byteLength"])); out += blob[o:o + v["byteLength"]]; im["bufferView"] = len(views) - 1
    for m in j["meshes"]:
        for p in m["primitives"]:
            p["attributes"] = {k: to[i] for k, i in p["attributes"].items()}
            if "indices" in p: p["indices"] = to[p["indices"]]
    j["accessors"], j["bufferViews"] = acc, views; return j, out


def apply(src, livery, dst, material="paint"):
    """The livery's pictures inside the GLB, for viewers, audits and cars that never change paint."""
    j, blob = load(src); names = match(j, material); parts(j, blob, material); j.setdefault("images", []); j.setdefault("textures", []); j.setdefault("samplers", []).append(dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)); tex = []
    for n in ("base", "orm", "normal"):
        if n == "normal" and not os.path.exists(f"{livery}_normal.png"): continue
        b = open(f"{livery}_{n}.png", "rb").read(); blob += b"\0" * (-len(blob) % 4); j["bufferViews"].append(dict(buffer=0, byteOffset=len(blob), byteLength=len(b))); blob += b; j["images"].append(dict(bufferView=len(j["bufferViews"]) - 1, mimeType="image/png", name=n)); j["textures"].append(dict(sampler=len(j["samplers"]) - 1, source=len(j["images"]) - 1)); tex.append(dict(index=len(j["textures"]) - 1))
    for i in names: j["materials"][i]["pbrMetallicRoughness"] = dict(baseColorTexture=tex[0], metallicRoughnessTexture=tex[1]); j["materials"][i].update(dict(normalTexture=tex[2]) if len(tex) > 2 else {})
    save(dst, j, blob); print(dst)


# ---------------------------------------------------------------- where every texel sits on the car
def texels(ps, size):
    pos = np.full((size, size, 3), np.nan, np.float32); nor = np.zeros((size, size, 3), np.float32); part = np.full((size, size), -1, np.int16); tri = np.zeros((size, size), np.int32); clash = 0
    for k, p in enumerate(ps):
        if p["U"] is None: raise SystemExit("wrap: the painted part has no UVs. Run unwrap first")
        for ti, t in enumerate(p["T"]):
            u = p["U"][t] * size - .5; x0, y0 = np.maximum(np.ceil(u.min(0) - .5), 0).astype(int); x1, y1 = np.minimum(np.floor(u.max(0) + .5), size - 1).astype(int)
            if x1 < x0 or y1 < y0: continue
            (ax, ay), (bx, by), (cx, cy) = u; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(d) < 1e-9: continue
            X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); a = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d; b = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d; c = 1 - a - b; low = np.minimum(np.minimum(a, b), c)
            hit = low >= -1e-6; edge = (low >= -.5 / max(1.0, math.sqrt(abs(d)) / 2)) & ~hit & np.isnan(pos[y0:y1 + 1, x0:x1 + 1, 0]); clash += int((hit & (low > .05) & (part[y0:y1 + 1, x0:x1 + 1] >= 0) & (nor[y0:y1 + 1, x0:x1 + 1] != 0).any(-1) & (np.linalg.norm(np.nan_to_num(pos[y0:y1 + 1, x0:x1 + 1]) - (a[..., None] * p["P"][t[0]] + b[..., None] * p["P"][t[1]] + c[..., None] * p["P"][t[2]]), axis=-1) > .05)).sum())
            for h in (edge, hit):
                w = np.stack([a[h], b[h], c[h]], 1); pos[y0:y1 + 1, x0:x1 + 1][h] = w @ p["P"][t]; nor[y0:y1 + 1, x0:x1 + 1][h] = w @ p["N"][t]; part[y0:y1 + 1, x0:x1 + 1][h] = k; tri[y0:y1 + 1, x0:x1 + 1][h] = ti
    if clash > size: print(f"WARNING: {clash} texels are shared by different places, probably mirrored UVs. Lettering will come out backwards on one side. Run unwrap")
    return pos, nor / (np.linalg.norm(nor, axis=-1, keepdims=True) + 1e-9), part, tri


# ---------------------------------------------------------------- drawing
def rgb(c): c = c.lstrip("#"); return [int(c[i:i + 2], 16) / 255 for i in range(0, 6, 2)]
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Side:
    """A flat picture of one side in metres. Colour and gloss are drawn together."""
    def __init__(s, box, ppm): s.box, s.ppm = box, ppm; s.w, s.h = (int(math.ceil((box[i + 2] - box[i]) * ppm)) for i in (0, 1)); s.surf = [C.ImageSurface(C.FORMAT_ARGB32, s.w, s.h) for _ in range(3)]

    def pens(s, L):
        for k, f in enumerate(s.surf):
            if k == 2 and "raise" not in L: continue
            c = C.Context(f); c.scale(s.ppm, -s.ppm); c.translate(-s.box[0], -s.box[3]); c.set_line_join(C.LINE_JOIN_ROUND); c.set_line_cap(C.LINE_CAP_ROUND)
            yield k, c, (lambda key="color": rgb(L.get(key, "#ffffff")) if k == 0 else [1.0, L.get("rough", .35), L.get("metal", 0.0)] if k == 1 else [min(1, max(0, .5 + L["raise"] / 20))] * 3)

    def draw(s, L, flip, folder):
        g = -1 if flip else 1
        for k, c, col in s.pens(L):
            c.save(); a = L.get("opacity", 1.0); kind = L["type"]
            if kind in ("shape", "line"):
                for pts in L["points"] if isinstance(L["points"][0][0], (list, tuple)) else [L["points"]]:
                    path(c, [(x * g, y) for x, y in pts], L.get("round", 0), kind == "shape" or L.get("closed", False))
                if kind == "shape": c.set_source_rgba(*col(), a); c.fill_preserve() if "outline" in L else c.fill()
                if kind == "line" or "outline" in L: c.set_source_rgba(*(col() if kind == "line" else col("outline")), a); c.set_line_width(L.get("width", .006)); c.stroke()
            elif kind == "disc":
                x, y = L["at"]; c.arc(x * g, y, L["r"], 0, 2 * math.pi); c.set_source_rgba(*col(), a); c.fill()
            elif kind in ("image", "text"):
                x, y = L["at"]; c.translate(x * g, y); c.rotate(math.radians(L.get("turn", 0)) * g)
                if kind == "image":
                    im = picture(os.path.join(folder, L["file"]), k, col()); w = L["width"]; q = w / im.get_width(); c.scale(q * (-1 if flip else 1), -q); c.translate(-im.get_width() / 2, -im.get_height() / 2); p = C.SurfacePattern(im); p.set_filter(C.FILTER_BEST); c.set_source(p); c.paint_with_alpha(a)
                else:                                                               # lettering moves to the mirrored place but always reads normally
                    c.scale(1, -1); c.transform(C.Matrix(1, 0, -math.tan(math.radians(L.get("slant", 0))), 1, 0, 0)); c.select_font_face(L.get("font", "Archivo Black"), C.FONT_SLANT_NORMAL, C.FONT_WEIGHT_BOLD if L.get("bold") else C.FONT_WEIGHT_NORMAL); h = L["height"]; c.set_font_size(h); q = c.text_extents("H")[3]; c.set_font_size(h * h / q)
                    e = c.text_extents(L["text"]); c.move_to(-e[2] / 2 - e[0], h / 2); c.text_path(L["text"])
                    if "outline" in L: c.set_source_rgba(*col("outline"), a); c.set_line_width(2 * L.get("width", .01)); c.stroke_preserve()
                    c.set_source_rgba(*col(), a); c.fill()
            else: raise SystemExit(f"wrap: unknown layer type {kind!r}")
            c.restore()


CACHE = {}
def picture(f, k, orm):
    """PNG with transparency. For the gloss picture only its outline counts."""
    if (f, k, tuple(orm) if k else 0) not in CACHE:
        a = cv2.imread(f, cv2.IMREAD_UNCHANGED)
        if a is None: raise SystemExit(f"wrap: cannot read {f}")
        a = np.dstack([a, np.full(a.shape[:2], 255, np.uint8)]) if a.shape[2] == 3 else a.copy()
        if k: a[..., :3] = [int(v * 255) for v in orm[::-1]]
        a[..., :3] = cv2.multiply(a[..., :3], np.repeat(a[..., 3:], 3, 2), scale=1 / 255); h, w = a.shape[:2]; st = C.ImageSurface.format_stride_for_width(C.FORMAT_ARGB32, w); b = np.zeros((h, st), np.uint8); b[:, :w * 4] = a.reshape(h, -1); CACHE[(f, k, tuple(orm) if k else 0)] = C.ImageSurface(C.FORMAT_ARGB32, w, h, bytearray(b.tobytes()), st)
    return CACHE[(f, k, tuple(orm) if k else 0)]


def path(c, pts, r, closed):
    n = len(pts); pts = [np.array(p, float) for p in pts]
    if not r: [c.line_to(*p) for p in pts]; c.close_path() if closed else None; c.new_sub_path(); return
    for i, p in enumerate(pts):
        if not closed and i in (0, n - 1): c.line_to(*p); continue
        a, b = pts[i - 1], pts[(i + 1) % n]; la, lb = np.linalg.norm(a - p), np.linalg.norm(b - p); q = min(r, la / 2, lb / 2); s, e = p + (a - p) / la * q, p + (b - p) / lb * q; c.line_to(*s); c.curve_to(*(s + (p - s) * .55), *(e + (p - e) * .55), *e)
    if closed: c.close_path()
    c.new_sub_path()


# ---------------------------------------------------------------- paint
def paint(src, out, files, material="paint", size=2048, guide=False, shade=None):
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True); j, blob = load(src); ps = parts(j, blob, material); pos, nor, part, tri = texels(ps, size); on = part >= 0; V = pos[on]; N = nor[on]; K = part[on]
    names = [p["name"] for p in ps]; docs = [(json.load(open(f)), os.path.dirname(os.path.abspath(f))) for f in files]; layers = sorted(((L, d) for D, d in docs for L in D["layers"]), key=lambda q: q[0].get("over", 0)); allP = np.concatenate([p["P"] for p in ps])
    col = np.full((len(V), 3), .5, np.float32); orm = np.tile(np.float32([1, .35, 0]), (len(V), 1)); r = np.random.default_rng(1)
    for L, _ in layers:                                                              # colour that follows the body: solid or fading
        if L["type"] not in ("fill", "fade"): continue
        m = np.isin(K, [i for i, n in enumerate(names) if "parts" not in L or any(q in n for q in L["parts"])]); c = np.array(rgb(L["color"]))
        if L["type"] == "fade": t = smooth(L["from"], L["to"], V[:, "xyz".index(L.get("axis", "y"))])[:, None]; c = c * (1 - t) + np.array(rgb(L["color2"])) * t; c = c[m]
        col[m] = c; orm[m] = [1, L.get("rough", .35), L.get("metal", 0)]
        if L.get("flake"): col[m] *= 1 + L["flake"] * r.standard_normal((m.sum(), 1)).clip(-2, 2)
    ppm = max(500, size / 4); own = np.isin(K, [i for i, n in enumerate(names) if n in docs[0][0].get("parts", names)]); face = np.stack([N @ np.array(VIEWS[v][0], float) for v in ORDER], 1); flat = {}; bumps = np.zeros((len(V), 3), np.float32); relief = not guide and any("raise" in L for L, _ in layers)
    for level in sorted({L.get("over", 0) for L, _ in layers}):                      # artwork first on every side, then what lies above it: windows, lamps, seams
        for i, v in enumerate(ORDER):
            todo = [q for q in layers if q[0].get("over", 0) == level and q[0]["type"] not in ("fill", "fade") and v in np.atleast_1d(q[0]["on"])]
            if not todo: continue
            d, rt, up = (np.array(q, float) for q in VIEWS[v]); h, w = allP @ rt, allP @ up; box = (h.min() - .05, w.min() - .05, h.max() + .05, w.max() + .05); S = Side(box, ppm)
            for L, folder in todo: S.draw(L, v != np.atleast_1d(L["on"])[0], folder)
            flat.setdefault(v, []).append(S)
            if guide: continue
            rest = np.delete(face, i, 1).max(1); a = own * (smooth(.22, .30, face[:, i]) if level < 1 else smooth(-.09, -.03, face[:, i] - rest))      # artwork wraps round corners, windows and lamps stay on their own side
            k = a > 0; x, y = ((V[k] @ rt - box[0]) * ppm - .5).astype(np.float32), ((box[3] - V[k] @ up) * ppm - .5).astype(np.float32)
            if relief:
                S.surf[2].flush(); im = np.frombuffer(S.surf[2].get_data(), np.uint8).reshape(S.h, S.surf[2].get_stride())[:, :S.w * 4].reshape(S.h, S.w, 4).astype(np.float32); hgt = cv2.GaussianBlur((im[..., 0] - im[..., 3] * .5) * (20e-3 / 255), (0, 0), 1.7 * ppm / 450); gx, gy = cv2.Sobel(hgt, cv2.CV_32F, 1, 0, scale=ppm / 8), -cv2.Sobel(hgt, cv2.CV_32F, 0, 1, scale=ppm / 8)
                g = grab(np.dstack([gx, gy, gx, gy]), x, y); bumps[k] += (g[:, :1] * rt + g[:, 1:2] * up) * a[k, None]
            for q, f in ((col, S.surf[0]), (orm, S.surf[1])):
                f.flush(); im = np.frombuffer(f.get_data(), np.uint8).reshape(S.h, f.get_stride())[:, :S.w * 4].reshape(S.h, S.w, 4); px = grab(im, x, y) / 255; q[k] = q[k] * (1 - px[:, 3:] * a[k, None]) + px[:, 2::-1] * a[k, None]
    if relief: normals(f"{out}_normal.png", ps, on, pos, nor, part, tri, bumps, size)
    elif os.path.exists(f"{out}_normal.png") and not guide: os.remove(f"{out}_normal.png")      # left from an earlier run
    if shade and not guide:                                                                        # soft shadows baked by the car's own recipe, same UVs
        a = cv2.imread(shade, cv2.IMREAD_GRAYSCALE)
        if a is None: raise SystemExit(f"wrap: cannot read {shade}")
        a = cv2.resize(a, (size, size)); col *= a[on][:, None] / 255
    for v, Ss in flat.items():                                                       # flat proof of each side
        c = C.Context(Ss[0].surf[0]); [(c.set_source_surface(S.surf[0]), c.paint()) for S in Ss[1:]]; Ss[0].surf[0].write_to_png(f"{out}_{v}.png")
    if guide: return
    _, near = ndimage.distance_transform_edt(~on, return_indices=True)                 # paint runs on past the edges, so far mipmaps stay clean
    for q, n in ((col, "base"), (orm, "orm")):
        a = np.zeros((size, size, 3), np.float32); a[on] = q; a = a[near[0], near[1]]; cv2.imwrite(f"{out}_{n}.png", (a[..., ::-1].clip(0, 1) * 255 + .5).astype(np.uint8))
    print(f"{out}_base.png, {100 * on.mean():.0f} % of the picture used")


def normals(path, ps, on, pos, nor, part, tri, bumps, size):
    """Tangent-space normal map (glTF convention) of the raised and sunken layers. Belongs to the car, not to one livery."""
    N, K, I = nor[on], part[on], tri[on]; U, W = np.zeros_like(N), np.zeros_like(N)
    for k, p in enumerate(ps):
        T = p["T"]; e1, e2 = p["P"][T[:, 1]] - p["P"][T[:, 0]], p["P"][T[:, 2]] - p["P"][T[:, 0]]; d1, d2 = p["U"][T[:, 1]] - p["U"][T[:, 0]], p["U"][T[:, 2]] - p["U"][T[:, 0]]
        a, b, c = (e1 * e1).sum(1), (e1 * e2).sum(1), (e2 * e2).sum(1); D = a * c - b * b + 1e-24; g1, g2 = (c[:, None] * e1 - b[:, None] * e2) / D[:, None], (a[:, None] * e2 - b[:, None] * e1) / D[:, None]; m = K == k
        U[m] = (g1 * d1[:, :1] + g2 * d2[:, :1])[I[m]]; W[m] = -(g1 * d1[:, 1:] + g2 * d2[:, 1:])[I[m]]                 # directions in which the picture runs right and up
    U -= N * (U * N).sum(1, keepdims=True); W -= N * (W * N).sum(1, keepdims=True); s = np.sqrt(np.maximum((U * U).sum(1), (W * W).sum(1)))[:, None] + 1e-9; U /= s; W /= s
    n = -(bumps - N * (bumps * N).sum(1, keepdims=True)); a, b, c, x, y = (U * U).sum(1), (U * W).sum(1), (W * W).sum(1), (n * U).sum(1), (n * W).sum(1); D = a * c - b * b + 1e-9
    q = np.stack([(c * x - b * y) / D, (a * y - b * x) / D, np.ones(len(N))], 1); q /= np.linalg.norm(q, axis=1, keepdims=True); im = np.full((size, size, 3), (.5, .5, 1), np.float32); im[on] = q * .5 + .5; _, near = ndimage.distance_transform_edt(~on, return_indices=True); im = im[near[0], near[1]]; cv2.imwrite(path, (im[..., ::-1] * 255 + .5).astype(np.uint8))


def grab(im, x, y):
    n = len(x); w = 4096; q = np.zeros((-(-n // w)) * w, np.float32); X, Y = q.copy(), q.copy(); X[:n], Y[:n] = x, y
    return cv2.remap(im, X.reshape(-1, w), Y.reshape(-1, w), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT).reshape(-1, 4)[:n].astype(np.float32)


if __name__ == "__main__":
    if len(sys.argv) < 4: raise SystemExit(__doc__)
    cmd, files = sys.argv[1], [a for a in sys.argv[2:] if "=" not in a]; o = dict(a.split("=", 1) for a in sys.argv[2:] if "=" in a); o = {k: int(v) if v.isdigit() else v for k, v in o.items()}
    if cmd == "unwrap": unwrap(*files[:2], **o)
    elif cmd == "apply": apply(*files[:3], **o)
    elif cmd in ("paint", "guide"): paint(files[0], files[1], files[2:], guide=cmd == "guide", **o)
    else: raise SystemExit(f"wrap: unknown command {cmd!r}")
