"""texkit: paint seamless textures with numpy. No image model, no scans, nothing else to install.

    import texkit as X
    n = 1024; h = X.noise(n, n, 4, 200, seed=1) * .0004                # height in metres, seamless
    X.save_set("out", "putty", base=X.mix((.4, .38, .35), (.5, .48, .44), X.step(-1, 1, h / .0004)), height=h, rough=.7, metres=.5)

Conventions: arrays are (rows, columns), row 0 = v 0 = the lower edge. Colours are linear. Heights and sizes are metres, so a texture has a true size and
everything that is derived from it (normals, occlusion, texels per metre) follows. Everything wraps around at the borders, and a seed always gives the same picture.

Adapted from cabin_tex.py and road_tex.py in RallyBench: the film, https://github.com/matthewthedude/rallybench-film
Copyright (c) 2026 @matthewabides, MIT licence, see LICENSE-rallybench.txt.
Changes: general functions only, new saving, preview and layer helpers.
"""
import json, math, os, struct, zlib
import numpy as np

F = np.float32
to_srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
to_linear = lambda c: np.where(np.asarray(c, float) <= .04045, np.asarray(c, float) / 12.92, ((np.asarray(c, float) + .055) / 1.055) ** 2.4)
hexcol = lambda s: to_linear(np.array([int(s.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)]) / 255)


def step(a, b, x): t = np.clip((np.asarray(x, F) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)                # smooth, also falling when a > b
def mix(a, b, f): f = np.asarray(f, F)[..., None]; return (np.asarray(a, F) * (1 - f) + np.asarray(b, F) * f).astype(F)
def smax(a, b, k): h = np.clip(.5 + .5 * (a - b) / k, 0, 1); return b + (a - b) * h + k * h * (1 - h)
def rank(a): o = np.empty(a.size, F); o[np.argsort(a, axis=None, kind="stable")] = np.linspace(0, 1, a.size, dtype=F); return o.reshape(a.shape)      # every value equally likely, so "x < .3" covers exactly 30 %


# ================================================================ periodic noise
def noise(h, w, lo, hi, beta=1.0, seed=0, aspect=(1.0, 1.0), rot=0.0):
    """Band-limited periodic noise, normalised to mean 0, std 1. lo / hi = cycles per image height; aspect stretches (y, x)."""
    r = np.random.default_rng(seed); F = np.fft.rfft2(r.standard_normal((h, w)).astype(np.float32))
    fy = np.fft.fftfreq(h)[:, None] * h; fx = np.fft.rfftfreq(w)[None, :] * w * (h / w)
    if rot: fy, fx = fy * math.cos(rot) - fx * math.sin(rot), fy * math.sin(rot) + fx * math.cos(rot)
    k = np.sqrt((fy * aspect[0]) ** 2 + (fx * aspect[1]) ** 2)
    g = np.where((k >= lo * 0.7) & (k <= hi), np.maximum(k, 1e-6) ** -beta, 0) * np.exp(-(k / hi) ** 4)
    x = np.fft.irfft2(F * g, s=(h, w)); x -= x.mean(); return (x / x.std()).astype(np.float32)


def blur(a, s):
    h, w = a.shape; fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.rfftfreq(w)[None, :]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (math.pi * s) ** 2 * (fy ** 2 + fx ** 2)), s=(h, w)).astype(np.float32)


def worley(n, cells, seed, jitter=0.95, warp=None):
    """F1, F2 and cell id on an n x n periodic tile, distances in cell units."""
    r = np.random.default_rng(seed); P = r.random((cells, cells, 2)) * jitter + (1 - jitter) / 2
    g = (np.arange(n) + 0.5) / n * cells; X, Y = np.meshgrid(g, g)
    if warp is not None: X, Y = X + warp[0], Y + warp[1]
    ix, iy = np.floor(X).astype(int), np.floor(Y).astype(int); f1 = np.full((n, n), 9.0, np.float32); f2 = f1.copy(); idc = np.zeros((n, n), np.int32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cx, cy = ix + dx, iy + dy; p = P[cy % cells, cx % cells]
            d = np.sqrt((cx + p[..., 0] - X) ** 2 + (cy + p[..., 1] - Y) ** 2).astype(np.float32)
            near = d < f1; f2 = np.where(near, f1, np.minimum(f2, d)); f1 = np.where(near, d, f1)
            idc = np.where(near, (cy % cells) * cells + cx % cells, idc)
    return f1, f2, idc


# ================================================================ vector painting
class Canvas:
    """Distance based stroke painter. Size in metres, ppm = pixels per metre, origin = lower left corner."""

    def __init__(self, w, h, ppm, org=(0.0, 0.0), wrap=False):
        self.nx, self.ny, self.ppm, self.org, self.wrap = int(round(w * ppm)), int(round(h * ppm)), ppm, np.asarray(org, float), wrap

    def zeros(self): return np.zeros((self.ny, self.nx), np.float32)

    def grid(self):
        X, Y = np.meshgrid((np.arange(self.nx) + 0.5) / self.ppm + self.org[0], (np.arange(self.ny) + 0.5) / self.ppm + self.org[1])
        return X.astype(np.float32), Y.astype(np.float32)

    def segs(self, a, b, reach):
        """Yields (row idx, col idx, distance in metres, position along 0..1) of the window around one segment."""
        a, b = (np.asarray(a, float) - self.org) * self.ppm, (np.asarray(b, float) - self.org) * self.ppm; R = reach * self.ppm + 1.5
        x0, x1 = int(math.floor(min(a[0], b[0]) - R)), int(math.ceil(max(a[0], b[0]) + R)); y0, y1 = int(math.floor(min(a[1], b[1]) - R)), int(math.ceil(max(a[1], b[1]) + R))
        if not self.wrap: x0, y0, x1, y1 = max(0, x0), max(0, y0), min(self.nx, x1), min(self.ny, y1)
        if x1 <= x0 or y1 <= y0: return None
        c, r = np.arange(x0, x1), np.arange(y0, y1); px, py = c[None, :] + 0.5 - a[0], r[:, None] + 0.5 - a[1]
        d = b - a; L = d @ d; t = np.clip((px * d[0] + py * d[1]) / L, 0, 1) if L > 1e-9 else np.zeros((len(r), len(c)))
        D = np.sqrt((px - t * d[0]) ** 2 + (py - t * d[1]) ** 2) / self.ppm
        if self.wrap: c, r = c % self.nx, r % self.ny
        return r, c, D.astype(np.float32), t

    def stroke(self, img, pts, width, val=1.0, soft=0.0, taper=False, mode="max"):
        """Anti-aliased polyline with round ends. soft = extra feather (m)."""
        n = len(pts) - 1; e = 0.5 / self.ppm + soft / 2
        for i in range(n):
            s = self.segs(pts[i], pts[i + 1], width / 2 + soft + e)
            if s is None: continue
            r, c, D, t = s; hw = width / 2
            if taper: q = (i + t) / n; hw = hw * np.sin(math.pi * np.clip(q, 0.02, 0.98)) ** 0.6
            m = np.clip((hw + e - D) / (2 * e), 0, 1) * val
            if taper: m = m * np.sin(math.pi * np.clip(q, 0.0, 1.0)) ** 0.4
            ix = np.ix_(r, c); img[ix] = np.maximum(img[ix], m) if mode == "max" else img[ix] + m
        return img

    def strokes(self, img, lines, width, **k):
        for p in lines: self.stroke(img, p, width, **k)
        return img

    def dist(self, lines, reach):
        out = np.full((self.ny, self.nx), reach, np.float32)
        for p in lines:
            for i in range(len(p) - 1):
                s = self.segs(p[i], p[i + 1], reach)
                if s is None: continue
                ix = np.ix_(s[0], s[1]); out[ix] = np.minimum(out[ix], s[2])
        return out

    def rrect(self, cx, cy, w, h, r):
        """Signed distance of a rounded rectangle (negative inside)."""
        X, Y = self.grid(); qx, qy = np.abs(X - cx) - (w / 2 - r), np.abs(Y - cy) - (h / 2 - r)
        return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r


# ================================================================ single stroke engraving alphabet (own drawing, cap height 1)
def arc(cx, cy, rx, ry, a0, a1, n=11):
    t = np.radians(np.linspace(a0, a1, n)); return [(cx + rx * math.cos(a), cy + ry * math.sin(a)) for a in t]


def _font():
    G = {}; O = arc(.32, .68, .32, .32, 0, 180) + arc(.32, .32, .32, .32, 180, 360) + [(.64, .68)]
    G["A"] = .68, [[(0, 0), (.34, 1), (.68, 0)], [(.115, .34), (.565, .34)]]
    G["B"] = .57, [[(0, .53), (0, 1), (.30, 1)] + arc(.30, .765, .235, .235, 90, -90) + [(0, .53)], [(.29, .53)] + arc(.30, .265, .27, .265, 90, -90) + [(0, 0), (0, .53)]]
    G["C"] = .62, [arc(.32, .68, .32, .32, 25, 180) + arc(.32, .32, .32, .32, 180, 335)]
    G["D"] = .62, [[(0, 0), (0, 1), (.27, 1)] + arc(.27, .65, .35, .35, 90, 0) + arc(.27, .35, .35, .35, 0, -90) + [(0, 0)]]
    G["E"] = .50, [[(.50, 1), (0, 1), (0, 0), (.50, 0)], [(0, .53), (.42, .53)]]
    G["F"] = .48, [[(.48, 1), (0, 1), (0, 0)], [(0, .53), (.40, .53)]]
    G["G"] = .64, [arc(.32, .68, .32, .32, 28, 180) + arc(.32, .32, .32, .32, 180, 360) + [(.64, .47), (.38, .47)]]
    G["H"] = .60, [[(0, 0), (0, 1)], [(.6, 0), (.6, 1)], [(0, .53), (.6, .53)]]
    G["I"] = .0, [[(0, 0), (0, 1)]]
    G["J"] = .42, [[(.42, 1), (.42, .24)] + arc(.20, .23, .22, .23, 0, -165)]
    G["K"] = .58, [[(0, 0), (0, 1)], [(.56, 1), (0, .38)], [(.20, .60), (.58, 0)]]
    G["L"] = .47, [[(0, 1), (0, 0), (.47, 0)]]
    G["M"] = .76, [[(0, 0), (0, 1), (.38, .40), (.76, 1), (.76, 0)]]
    G["N"] = .62, [[(0, 0), (0, 1), (.62, 0), (.62, 1)]]
    G["O"] = .64, [O]
    G["P"] = .56, [[(0, 0), (0, 1), (.29, 1)] + arc(.29, .735, .27, .265, 90, -90) + [(0, .47)]]
    G["Q"] = .66, [O, [(.38, .25), (.68, -.05)]]
    G["R"] = .58, [[(0, 0), (0, 1), (.29, 1)] + arc(.29, .735, .27, .265, 90, -90) + [(0, .47)], [(.29, .47), (.58, 0)]]
    G["S"] = .56, [arc(.28, .755, .26, .245, 28, 270) + arc(.28, .255, .28, .255, 90, -152)]
    G["T"] = .60, [[(0, 1), (.6, 1)], [(.3, 1), (.3, 0)]]
    G["U"] = .62, [[(0, 1), (0, .31)] + arc(.31, .31, .31, .31, 180, 360) + [(.62, 1)]]
    G["V"] = .66, [[(0, 1), (.33, 0), (.66, 1)]]
    G["W"] = .92, [[(0, 1), (.22, 0), (.46, .78), (.70, 0), (.92, 1)]]
    G["X"] = .60, [[(0, 0), (.6, 1)], [(0, 1), (.6, 0)]]
    G["Y"] = .60, [[(0, 1), (.3, .47), (.6, 1)], [(.3, .47), (.3, 0)]]
    G["Z"] = .56, [[(0, 1), (.56, 1), (0, 0), (.56, 0)]]
    G["0"] = .54, [arc(.27, .73, .27, .27, 0, 180) + arc(.27, .27, .27, .27, 180, 360) + [(.54, .73)]]
    G["1"] = .25, [[(0, .78), (.24, 1), (.24, 0)]]
    G["2"] = .54, [arc(.27, .73, .27, .27, 160, -32) + [(0, 0), (.54, 0)]]
    G["3"] = .54, [arc(.26, .755, .25, .245, 150, -90) + arc(.26, .265, .28, .265, 90, -150)]
    G["4"] = .58, [[(.43, 0), (.43, 1), (0, .28), (.58, .28)]]
    G["5"] = .54, [[(.48, 1), (.07, 1), (.03, .54)] + arc(.255, .32, .285, .32, 128, -150)]
    G["6"] = .54, [arc(.27, .29, .27, .29, 0, 360, 24), [(0, .30), (.03, .50), (.13, .72), (.36, 1)]]
    G["7"] = .52, [[(0, 1), (.52, 1), (.17, 0)]]
    G["8"] = .54, [arc(.27, .765, .235, .235, -90, 270, 22), arc(.27, .265, .27, .265, 90, 450, 22)]
    G["9"] = .54, [arc(.27, .71, .27, .29, 0, 360, 24), [(.54, .70), (.51, .50), (.41, .28), (.18, 0)]]
    G["."] = .0, [[(0, 0), (0, .004)]]
    G[","] = .05, [[(.04, .02), (0, -.14)]]
    G["-"] = .34, [[(0, .47), (.34, .47)]]
    G["+"] = .44, [[(0, .47), (.44, .47)], [(.22, .25), (.22, .69)]]
    G["/"] = .40, [[(0, -.06), (.40, 1.06)]]
    G[":"] = .0, [[(0, .22), (0, .224)], [(0, .66), (0, .664)]]
    G["("] = .18, [arc(.50, .5, .50, .72, 128, 232, 9)]
    G[")"] = .18, [arc(-.32, .5, .50, .72, 52, -52, 9)]
    G["!"] = .0, [[(0, 1), (0, .32)], [(0, 0), (0, .004)]]
    G["#"] = .60, [[(.12, 0), (.24, 1)], [(.38, 0), (.50, 1)], [(0, .32), (.58, .32)], [(.04, .68), (.62, .68)]]
    G[">"] = .40, [[(0, .82), (.40, .47), (0, .12)]]
    G["<"] = .40, [[(.40, .82), (0, .47), (.40, .12)]]
    G["°"] = .26, [arc(.13, .87, .13, .13, 0, 360, 14)]
    G[" "] = .30, []
    return G


FONT = _font()


def lettering(s, cap, x=0.0, y=0.0, align="c", track=0.27, hand=None, slant=0.0):
    """Polylines (metres) of a line of text; y = middle of the cap height. hand = rng for marker pen handwriting."""
    lines, cx = [], 0.0
    for ch in s.upper():
        w, st = FONT[ch]; k = 1.0; dy = rot = 0.0
        if hand is not None: k, dy, rot = 1 + hand.normal(0, .07), hand.normal(0, .035), hand.normal(0, .045)
        for p in st:
            q = np.array(p, float) * k; q = q @ np.array([[math.cos(rot), math.sin(rot)], [-math.sin(rot), math.cos(rot)]])
            if hand is not None and len(q) > 1: q = q + np.cumsum(hand.normal(0, .010, q.shape), 0)
            q[:, 0] += cx + slant * q[:, 1]; q[:, 1] += dy; lines.append(q)
        cx += w * k + track
    W = cx - track; ox = {"c": -W / 2, "l": 0.0, "r": -W}[align]
    return [np.stack([x + (p[:, 0] + ox) * cap, y + (p[:, 1] - 0.5) * cap], 1) for p in lines]


# ================================================================ single things on a tile
def scatter(n, metres, count, size, shape, seed=0, tries=1, upright=False):
    """Stamps count things of size (lo, hi) metres onto a seamless tile. shape(X, Y, rng) -> (height above the ground or -1 outside, any value 0..1), X and Y in units of the size.
    Later things lie on top. Returns height (metres, 0 = bare ground), value, number of the thing (-1 = none) and a random number per thing."""
    g = np.random.default_rng(seed); H, V, I = np.zeros((n, n), F), np.zeros((n, n), F), np.full((n, n), -1, np.int32); R = g.random(count).astype(F); px = metres / n
    for i in range(count):
        s = size[0] * (size[1] / size[0]) ** g.random(); r = int(s * .75 / px) + 2; cx, cy, a = g.uniform(0, n), g.uniform(0, n), 0 if upright else g.uniform(0, 2 * math.pi); x, y = np.arange(int(cx) - r, int(cx) + r + 1), np.arange(int(cy) - r, int(cy) + r + 1)
        dx, dy = (x[None] + .5 - cx) * px / s, (y[:, None] + .5 - cy) * px / s; X, Y = dx * math.cos(a) + dy * math.sin(a), dy * math.cos(a) - dx * math.sin(a); h, v = shape(X, Y, g); m = h >= 0; ix = np.ix_(y % n, x % n); under = H[ix][m].mean() if m.any() else 0
        A, B, C = H[ix], V[ix], I[ix]; A[m] = under * .5 + h[m] * s; B[m] = np.broadcast_to(v, m.shape)[m]; C[m] = i; H[ix], V[ix], I[ix] = A, B, C
    return H, V, I, np.where(I >= 0, R[np.maximum(I, 0)], 0)


def walk(a, b, rng, rough=.14, step_m=.004):
    """Jagged way from a to b (metres): a straight line with fractal offsets. For cracks, scratches, veins."""
    a, b = np.asarray(a, float), np.asarray(b, float); ln = np.hypot(*(b - a)); o = np.zeros(2); s, m = ln * rough, 1
    while ln / m > step_m: q = np.empty(2 * m + 1); q[::2] = o; q[1::2] = (o[1:] + o[:-1]) / 2 + rng.normal(0, s, m); o = q; m *= 2; s *= .55
    t = np.linspace(0, 1, m + 1); d = (b - a) / max(ln, 1e-9); return a + (b - a) * t[:, None] + np.array([-d[1], d[0]]) * o[:, None]


# ================================================================ from height to a set of pictures
def slopes(h, metres): px = metres / h.shape[1]; return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px), (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px)
def normal(h, metres): x, y = slopes(h, metres); n = np.stack([-x, -y, np.ones_like(h)], -1); return (n / np.linalg.norm(n, axis=-1, keepdims=True)).astype(F)


def occlusion(h, metres, reach=None, strength=1.0):
    """How much sky a point sees: it is darker the lower it lies below the mean of its surroundings, at four sizes of surroundings."""
    n = h.shape[1]; o = np.zeros_like(h, F)
    for k in (2, 5, 12, 30): s = k if reach is None else reach * n / metres * k / 30; o += np.maximum(blur(h, s) - h, 0) / (s * metres / n)
    return np.clip(1 - .55 * strength * o, .15, 1).astype(F)


def png(a, bits=8):
    """Array with row 0 = lower edge, values 0..1 -> PNG bytes."""
    a = np.asarray(a); a = (a[..., None] if a.ndim == 2 else a)[::-1]; h, w, c = a.shape; mx = (1 << bits) - 1; q = np.clip(a * mx + .5, 0, mx).astype(np.uint8 if bits == 8 else ">u2"); raw = np.frombuffer(q.tobytes(), np.uint8).reshape(h, -1); f = np.zeros((h, raw.shape[1] + 1), np.uint8); f[:, 0] = 2; f[0, 1:] = raw[0]; f[1:, 1:] = raw[1:] - raw[:-1]
    k = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d)); return b"\x89PNG\r\n\x1a\n" + k(b"IHDR", struct.pack(">IIBBBBB", w, h, bits, {1: 0, 3: 2, 4: 6}[c], 0, 0, 0)) + k(b"IDAT", zlib.compress(f.tobytes(), 7)) + k(b"IEND", b"")


def full(v, shape): return np.broadcast_to(np.asarray(v, F), shape).astype(F)


def save_set(folder, name, base, height, rough, metres, metal=0.0, alpha=None, ao=None, tiles=True, **notes):
    """Writes name_base.png (sRGB, alpha = height 0..1 unless alpha is given), name_normal.png (OpenGL, as in glTF), name_orm.png (R occlusion, G roughness, B metal), name.json and name_preview.png."""
    os.makedirs(folder, exist_ok=True); height = np.asarray(height, F); s = height.shape; base = full(base, s + (3,)); rough, metal = full(rough, s), full(metal, s); ao = occlusion(height, metres) if ao is None else full(ao, s); N = normal(height, metres); lo, hi = np.percentile(height, (.2, 99.8)); a = np.clip((height - lo) / max(hi - lo, 1e-9), 0, 1) if alpha is None else full(alpha, s)
    write = lambda k, v: open(os.path.join(folder, f"{name}_{k}.png"), "wb").write(png(v)); size = write("base", np.dstack([to_srgb(np.clip(base, 0, 1)), a])) + write("normal", N * .5 + .5) + write("orm", np.dstack([ao, np.clip(rough, .03, 1), metal])); lum = base @ np.array([.2126, .7152, .0722], F)
    seam = max(float(np.abs(np.take(lum, 0, k) - np.take(lum, -1, k)).mean() / (np.percentile(np.abs(np.diff(lum, axis=k)).mean(1 - k), 99) + 1e-9)) for k in (0, 1)); r = dict(name=name, metres=metres, pixels=list(s[::-1]), texels_per_m=round(s[1] / metres), sharp_from_m=round(1432 / (s[1] / metres), 2), height_mm=round(float(hi - lo) * 1000, 3), mean_color_linear=[round(float(v), 4) for v in base.mean((0, 1))], mean_roughness=round(float(rough.mean()), 3), seam=round(seam, 2), megabytes=round(size / 1e6, 1), alpha="height" if alpha is None else "coverage", tiles=tiles, **notes)
    json.dump(r, open(os.path.join(folder, name + ".json"), "w"), indent=1); open(os.path.join(folder, name + "_preview.png"), "wb").write(png(preview(base, N, rough, metal, ao) if tiles else to_srgb(np.clip(mix((.12, .12, .12), base, a), 0, 1)))); print(f"{name}: {s[1]} px = {metres} m, sharp from {r['sharp_from_m']} m, seam {r['seam']}" + ("" if r['seam'] < 1.3 or not tiles else " (visible, should be near 1 or less)") + f", {r['megabytes']} MB"); return r


def shade(base, N, rough, metal, ao, sun=(-.5, .35, .6), view=(0, -.45, .9)):
    """One sun, a grey sky and a bright window, as a quick look at a flat piece."""
    l, v = (np.asarray(q, F) / np.linalg.norm(q) for q in (sun, view)); h = (l + v) / np.linalg.norm(l + v); nl, nv, nh = (np.clip((N * q).sum(-1), 1e-3, 1) for q in (l, v, h)); a2 = np.maximum(rough, .05) ** 4; D = a2 / (math.pi * (nh * nh * (a2 - 1) + 1) ** 2); k = np.maximum(rough, .05) ** 2 / 2; G = 1 / ((nl * (1 - k) + k) * (nv * (1 - k) + k) * 4)
    f0 = mix((.04, .04, .04), 1, metal) * mix((1, 1, 1), 1, metal); f0 = .04 * (1 - metal[..., None]) + base * metal[..., None]; R = 2 * (N * v).sum(-1, keepdims=True) * N - v; sky = (.45 + .55 * step(-.1, .9, R[..., 2]))[..., None]; fres = f0 + (np.maximum(1 - rough[..., None], f0) - f0) * (1 - nv[..., None]) ** 5
    return (base * (1 - metal[..., None]) * (nl[..., None] * 2.1 + .75 * ao[..., None]) + f0 * (D * G * nl)[..., None] * 2.6 * math.pi / 2 + fres * sky * ao[..., None] * .8) * .6


def preview(base, N, rough, metal, ao, px=512):
    """Left: 3 x 3 tiles, where repetition shows. Right: a piece at full size."""
    n = base.shape[0]; w = base.shape[1]; k = max(1, 3 * n // px); small = lambda a: a[:n // k * k, :w // k * k].reshape(n // k, k, w // k, k, -1).mean((1, 3)); q = [small(np.asarray(a).reshape(n, w, -1)) for a in (base, N, rough, metal, ao)]; q = [np.tile(a, (3, 3, 1)) for a in q]; m = min(q[0].shape[0], q[0].shape[1], px); q = [a[:m, :m] for a in q]; A = shade(q[0], q[1] / np.linalg.norm(q[1], axis=-1, keepdims=True), q[2][..., 0], q[3][..., 0], q[4][..., 0]); c = min(m, n, w); B = shade(base[:c, :c], N[:c, :c], rough[:c, :c], metal[:c, :c], ao[:c, :c]); C = np.full((max(m, c), m + c + 8, 3), .02, F); C[:m, :m] = A; C[:c, m + 8:] = B; x = np.maximum(C, 0); return to_srgb(np.clip(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0, 1))
