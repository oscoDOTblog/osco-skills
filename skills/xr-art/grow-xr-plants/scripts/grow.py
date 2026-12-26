"""Grow plants from rules and write each one as a GLB with matching levels of detail. Python 3 with numpy, no Blender.

    python scripts/grow.py tree out/plants name=birch_a seed=3 height=7 leaf=8fa63c,c9a227 bark=cfcac0 [distances=6,16,35,80] [px=24]
    python scripts/grow.py grass|fern|bush|tree|conifer out/plants [options]          python scripts/grow.py list

Every leaf is a small triangle. There are no pictures with holes in them, which are slow on a headset because hidden pixels get drawn again and again.
px = headset pixels that one triangle covers at the near end of a level: more = fewer triangles (40 for crowds). ppd = pixels per degree (Quest 3 = 25).

What makes the levels fit (measured, see the report): a level keeps some leaves of the level before and enlarges them until the plant covers the same area in every height band,
gives each the mean colour of the leaves it stands for, and the last level is a handful of cards, each shaped like the cloud of leaves it replaces.
The vertex colour holds colour x sky light inside the plant, its alpha holds how far the wind moves that point.

The method comes from pipeline/veg in RallyBench, https://github.com/matthewthedude/rallybench (Copyright (c) 2026 @matthewabides, MIT licence, see LICENSE-rallybench.txt); pick() and bundles() are adapted from its lod.py, the plants are new."""
import inspect, json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import numpy as np
from glb import Glb, png

UP = np.array([0., 0., 1.]); TAU = 2 * math.pi
nrm = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
to_srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
def hexcol(s): c = np.array([int(s.strip().lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)]) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def ramp(s, t): P = np.array([hexcol(q) for q in s.split(",")]); x = np.clip(t, 0, 1) * (len(P) - 1); return np.stack([np.interp(x, np.arange(len(P)), P[:, k]) for k in range(3)], -1)
def perp(T, ref): return nrm(ref - T * (ref * T).sum(-1, keepdims=True))
def side(T): s = np.cross(T, UP); s[np.linalg.norm(s, axis=-1) < 1e-3] = (1, 0, 0); return nrm(s)
def rsph(g, n): return nrm(g.normal(size=(n, 3)))


# ================================================================ parts of a plant
class Plant:
    """Leaves are flat elements, stems are tubes, blades are bent bands. Metres, Z up, foot at the origin."""
    def __init__(s): s.B, s.D, s.N, s.L, s.W, s.C, s.stems, s.blades = [], [], [], [], [], [], [], []
    def leaf(s, B, D, N, L, W, C): n = len(B); f = lambda x: np.broadcast_to(np.asarray(x, float), (n,)); [a.append(b) for a, b in zip((s.B, s.D, s.N, s.L, s.W, s.C), (B, nrm(D), nrm(N), f(L), f(W), np.broadcast_to(C, (n, 3))))]
    def stem(s, P, R, C, order=1): s.stems.append((np.asarray(P, float), np.asarray(R, float), np.asarray(C, float), order))
    def blade(s, P, W, C): s.blades.append((np.asarray(P, float), np.asarray(W, float), np.asarray(C, float)))

    def done(s):
        for k in "BDNLWC": a = getattr(s, k); setattr(s, k, np.concatenate(a) if a else np.zeros((0, 3) if k in "BDNC" else 0))
        if s.blades: s.P, s.PW, s.PC = (np.concatenate([b[i] for b in s.blades]) for i in range(3))
        else: s.P, s.PW, s.PC = np.zeros((0, 4, 3)), np.zeros(0), np.zeros((0, 3))
        pts = np.concatenate([s.B + s.D * s.L[:, None], s.P.reshape(-1, 3)] + [q[0] for q in s.stems]); s.height, s.radius = float(pts[:, 2].max()), float(np.percentile(np.hypot(pts[:, 0], pts[:, 1]), 99)); return s


def bend(P0, az, el, L, up, n, g, wob=.08):
    """Curved lines from P0: azimuth, elevation (radians), length, up = how much they turn towards the sky on the way. (m, n, 3)"""
    m = len(P0); t = np.linspace(0, 1, n)[None]; e = np.asarray(el)[:, None] + np.asarray(up)[:, None] * t + wob * np.sin(TAU * (t * g.uniform(.5, 1.2, (m, 1)) + g.random((m, 1)))); a = np.asarray(az)[:, None] + wob * 1.5 * np.sin(TAU * (t * g.uniform(.4, 1, (m, 1)) + g.random((m, 1)))); d = np.stack([np.cos(e) * np.cos(a), np.cos(e) * np.sin(a), np.sin(e)], -1) * (np.asarray(L)[:, None, None] / (n - 1)); return np.concatenate([P0[:, None], P0[:, None] + np.cumsum(d[:, :-1], 1)], 1)


def along(P, i, t): n = P.shape[1] - 1; x = np.clip(t, 0, .9999) * n; k = x.astype(int); a, b = P[i, k], P[i, k + 1]; return a + (b - a) * (x - k)[:, None], nrm(b - a)


# ================================================================ the plants
def grass(g, height=.35, spread=.09, blades=46, leaf="4d6b24,8ea043", dry=.15, lean=.6):
    """A tuft of bent blades."""
    p = Plant(); a, r = g.uniform(0, TAU, blades), spread * np.sqrt(g.random(blades)); L = height * g.uniform(.55, 1.15, blades); P = bend(np.stack([r * np.cos(a), r * np.sin(a), 0 * a], 1), a + g.normal(0, .7, blades), np.radians(g.uniform(66, 88, blades)), L, -lean * g.uniform(.4, 1.8, blades), 5, g, .04); C = ramp(leaf, g.random(blades)); C[g.random(blades) < dry] = hexcol("b59a58"); p.blade(P, L * .022 + .0016, C); return p.done()


def fern(g, height=.55, fronds=11, leaf="3b5a1e,7d9a3a", droop=1.0):
    """Arching fronds with leaflets that get shorter towards the tip."""
    p = Plant(); a = np.arange(fronds) * 2.39996 + g.normal(0, .2, fronds); L = height * g.uniform(1.0, 1.45, fronds); P = bend(np.stack([.02 * np.cos(a), .02 * np.sin(a), 0 * a], 1), a, np.radians(g.uniform(58, 80, fronds)), L, -droop * g.uniform(.9, 1.6, fronds), 12, g, .03); c = ramp(leaf, g.random(fronds)); k = 26
    for f in range(fronds): p.stem(P[f], np.linspace(.0035, .0008, 12) * height / .55, hexcol("5d5a2a"), 1)
    i = np.repeat(np.arange(fronds), 2 * k); t = np.tile(np.repeat(np.linspace(.14, .985, k), 2), fronds); s = np.tile([1., -1.], fronds * k); B, T = along(P, i, t); S = side(T); N = np.cross(S, T); q = np.sin(math.pi * np.clip(t * .93 + .05, 0, 1) ** .62) ** .9; p.leaf(B, S * s[:, None] + T * .42 - UP * .10, N + rsph(g, len(B)) * .16, L[i] * .23 * q + .004, L[i] * .036 * (q * .6 + .4), c[i] * g.uniform(.82, 1.15, (len(B), 1))); return p.done()


def _wood(p, g, P, R, C, order):
    for q, r in zip(P, R): p.stem(q, r, C * g.uniform(.85, 1.1), order)


def bush(g, height=1.3, radius=.8, stems=16, leaf="33501f,6f8f34", bark="5a4a38", leaves=3600, size=.085):
    """Many stems from one foot, leaves mostly outside."""
    p = Plant(); a = np.arange(stems) * 2.39996; el = np.radians(g.uniform(30, 84, stems)); L = height * g.uniform(.8, 1.12, stems); P = bend(np.stack([.06 * np.cos(a), .06 * np.sin(a), 0 * a], 1), a, el, L, g.uniform(-.2, .3, stems), 7, g); _wood(p, g, P, np.linspace(.014, .003, 7)[None] * np.ones((stems, 1)) * height, hexcol(bark), 1); m = stems * 9; i = np.repeat(np.arange(stems), 9); B, T = along(P, i, g.uniform(.12, .98, m)); d = nrm(T + rsph(g, m) * 1.1 + UP * .10); L2 = radius * g.uniform(.25, .60, m); Q = bend(B, np.arctan2(d[:, 1], d[:, 0]), np.arcsin(d[:, 2]), L2, g.uniform(-.2, .5, m), 5, g); _wood(p, g, Q, np.linspace(.0045, .0012, 5)[None] * np.ones((m, 1)) * height, hexcol(bark), 2)
    k = g.integers(0, m, leaves); B, T = along(Q, k, g.random(leaves) ** .6); D = nrm(T * .5 + rsph(g, leaves)); s = size * g.uniform(.7, 1.25, leaves); p.leaf(B, D, perp(D, rsph(g, leaves) * .6 + UP), s, s * .55, ramp(leaf, .5 * g.random(leaves) + .5 * g.random(m)[k])); return p.done()


def tree(g, height=7.0, radius=2.2, crown=.28, leaf="3f5c22,86a03a", bark="6b5a48", leaves=9000, size=.17, branches=26, rise=.5):
    """Broadleaf tree: trunk, two orders of branches, leaves at their outer half. crown = share of the height without branches, rise = how steeply the branches go up."""
    p = Plant(); H = height * .94; n = 14; z = np.linspace(0, H, n); w = .018 * height * np.sin(TAU * (z / H * g.uniform(.6, 1.1) + g.random())) * step(0, .25, z / H); q = g.uniform(0, TAU); T0 = np.stack([w * math.cos(q), w * math.sin(q), z], 1); rb = .017 * height; R0 = rb * np.clip(1 - z / H, .03, 1) ** .9 * (1 + .55 * np.exp(-z / (.03 * height))); p.stem(T0, R0, hexcol(bark), 0)
    b = np.arange(branches); h = crown + (1 - crown) * ((b + g.random(branches) * .8) / branches) ** .9 * .97; a = b * 2.39996 + g.normal(0, .25, branches); y = (h - crown) / (1 - crown); prof = np.sin(math.pi * np.clip(.18 + .80 * y, 0, 1)) ** .75; L = radius * prof * g.uniform(.8, 1.2, branches) + .05 * height; P0, _ = along(T0[None], np.zeros(branches, int), h); P = bend(P0, a, np.radians(18 + 48 * y) * (.5 + rise), L, g.uniform(.0, .55, branches), 7, g); _wood(p, g, P, np.linspace(1, .22, 7)[None] * (rb * .36 * (1 - .75 * y))[:, None], hexcol(bark), 1)
    m = branches * 8; i = np.repeat(b, 8); t = g.uniform(.25, 1, m); B, T = along(P, i, t); d = nrm(T * .9 + rsph(g, m) * .85 + UP * .15); L2 = L[i] * g.uniform(.22, .5, m) * (1.2 - .5 * t); Q = bend(B, np.arctan2(d[:, 1], d[:, 0]), np.arcsin(np.clip(d[:, 2], -1, 1)), L2, g.uniform(-.5, .4, m), 5, g); _wood(p, g, Q, np.linspace(1, .3, 5)[None] * (rb * .075) * np.ones((m, 1)), hexcol(bark), 2)
    k = g.choice(m, leaves, p=L2 / L2.sum()); B, T = along(Q, k, g.random(leaves) ** .55); D = nrm(T * .5 + rsph(g, leaves) * .9 - UP * .25); s = size * g.uniform(.65, 1.25, leaves); p.leaf(B + rsph(g, leaves) * size * .5, D, perp(D, rsph(g, leaves) * .7 + UP), s, s * .62, ramp(leaf, .45 * g.random(leaves) + .55 * g.random(m)[k])); return p.done()


def conifer(g, height=9.0, radius=1.9, leaf="1f3820,456b35", bark="54463a", whorls=24, droop=.5, skirt=.06):
    """Spruce or fir: rings of drooping branches with sprays of needles on both sides."""
    p = Plant(); H = height; n = 12; z = np.linspace(0, H, n); rb = .0125 * H; p.stem(np.stack([.004 * H * np.sin(z * 1.3 + g.random() * 6), .004 * H * np.cos(z * 1.1), z], 1), rb * (1 - z / H * .97) * (1 + .5 * np.exp(-z / (.03 * H))), hexcol(bark), 0); hw = skirt + (1 - skirt) * (np.arange(whorls) / whorls) ** .92; per = np.maximum(5, (9 * (1 - hw) + 4).astype(int)); w = np.repeat(np.arange(whorls), per); m = len(w); y = hw[w] + g.normal(0, .006, m); a = np.concatenate([np.arange(k) / k * TAU + g.random() * TAU for k in per]) + g.normal(0, .14, m); L = radius * (1 - y) ** .82 * g.uniform(.78, 1.12, m) + .02 * H
    P = bend(np.stack([0 * y, 0 * y, y * H], 1), a, np.radians(38 * y - 6), L, -droop * (1 - y) * .7 + .25, 7, g, .05); _wood(p, g, P, np.linspace(1, .2, 7)[None] * (.0045 * H * (1 - y) + .002)[:, None], hexcol(bark), 1); c = ramp(leaf, g.random(m)); k = np.maximum(5, (L / (.013 * H)).astype(int)); i = np.repeat(np.arange(m), 2 * k); t = np.concatenate([np.repeat((np.arange(q) + .7) / q, 2) for q in k]); s = np.concatenate([np.tile([1., -1.], q) for q in k]); B, T = along(P, i, t); S = side(T); l = np.minimum(.42 * (1.08 - t) * L[i] + .012 * H, .075 * H) * g.uniform(.75, 1.2, len(i)); D = S * s[:, None] + T * .85 - UP * (.10 + .35 * droop * (1 - y[i]))[:, None] + rsph(g, len(i)) * .15
    p.leaf(B, D, np.cross(S, T) + rsph(g, len(i)) * .3, l, l * .30, c[i] * (.72 + .55 * t)[:, None] * g.uniform(.85, 1.15, (len(i), 1))); p.leaf(P[:, -2], P[:, -1] - P[:, -2] + UP * .02, UP + rsph(g, m) * .2, L * .28, L * .08, c * 1.35); return p.done()


KINDS = {f.__name__: f for f in (grass, fern, bush, tree, conifer)}; NEAR = dict(grass=(1.2, 4, 10, 25), fern=(1.2, 5, 12, 30), bush=(2, 8, 20, 50), tree=(6, 16, 35, 80), conifer=(6, 16, 35, 80))


# ================================================================ light inside the plant
class Sky:
    """How much sky reaches a point: leaves are put into a grid as density, then 16 rays are followed through it."""
    def __init__(s, p):
        c = np.concatenate([p.B + p.D * p.L[:, None] * .5, p.P.reshape(-1, 3)]); a = np.concatenate([p.L * p.W * .5, np.repeat(p.PW * .1 * p.height, p.P.shape[1])]); s.lo = c.min(0) - 1e-3; ext = np.ptp(c, axis=0).max() + 2e-3; s.n = 26; s.h = ext / s.n; s.G = np.zeros((s.n + 1,) * 3); i = ((c - s.lo) / s.h).astype(int); np.add.at(s.G, tuple(i.T), a / s.h ** 3)
        k = np.arange(16) + .5; z = 1 - 1.15 * k / 16; f = k * 2.39996; r = np.sqrt(np.clip(1 - z * z, 0, 1)); s.D = np.stack([r * np.cos(f), r * np.sin(f), z], 1); s.w = np.clip(z + .25, .05, None); s.w /= s.w.sum()

    def at(s, P):
        out = np.zeros(len(P)); q = (P - s.lo) / s.h
        for d, w in zip(s.D, s.w):
            o = np.zeros(len(P))
            for t in np.arange(1.2, s.n * 1.1, 1.3): i = np.floor(q + d * t).astype(int); ok = ((i >= 0) & (i <= s.n)).all(1); o[ok] += s.G[tuple(i[ok].T)] * 1.3 * s.h
            out += w * np.exp(-.5 * o)
        return out


# ================================================================ levels
def morton(P):
    q = ((P - P.min(0)) / (np.ptp(P, axis=0).max() + 1e-9) * 1023).astype(np.int64); o = np.zeros(len(P), np.int64)
    for b in range(10):
        for c in range(3): o |= (q[:, c] >> b & 1) << (3 * b + c)
    return np.argsort(o, kind="stable")


def pick(g, P, w, n):
    """About n elements, chance in proportion to w, evenly spread in space. Returns indices and the chance of each."""
    n = int(n)
    if n >= len(w): return np.arange(len(w)), np.ones(len(w))
    lo, hi = 0.0, n / max(w.min(), 1e-12)
    for _ in range(60): t = (lo + hi) / 2; lo, hi = (t, hi) if np.minimum(1, w * t).sum() < n else (lo, t)
    p = np.minimum(1, w * hi); o = morton(P); c = np.cumsum(p[o]) + g.random(); i = np.sort(o[np.floor(c) > np.floor(c - p[o])]); return i, p[i]


def bundles(g, P, w, C, n):
    """n triangles for a cloud of points: every cluster becomes one with its length, breadth, visible area and colour."""
    i = g.choice(len(P), min(4000, 40 * n + 400), p=w / w.sum()); X = P[i]; M = X[g.choice(len(X), n, replace=False)]
    for _ in range(18): lab = ((X[:, None] - M[None]) ** 2).sum(-1).argmin(1); M = np.stack([X[lab == k].mean(0) if (lab == k).any() else X[g.integers(len(X))] for k in range(n)])
    lab = np.concatenate([((P[a:a + 4000, None] - M[None]) ** 2).sum(-1).argmin(1) for a in range(0, len(P), 4000)]); V, K = [], []
    for k in range(n):
        q = lab == k; a = w[q]
        if a.sum() <= 0: continue
        m = (P[q] * a[:, None]).sum(0) / a.sum(); Y = P[q] - m; e, U = np.linalg.eigh((Y * a[:, None]).T @ Y / a.sum() + np.eye(3) * 1e-8); d = U[:, 2]; f = perp(d[None], np.array([[.3, .2, 1.]]))[0]; f = f * math.cos(k * 2.39996) + np.cross(d, f) * math.sin(k * 2.39996); s1, s2 = math.sqrt(e[2]), math.sqrt(max((Y @ f) ** 2 @ a / a.sum(), 1e-10)); h = g.random() * TAU + np.arange(3) * TAU / 3; V.append(m + 1.9 * (np.cos(h)[:, None] * s1 * d + np.sin(h)[:, None] * s2 * f)); c = (C[q] * a[:, None]).sum(0) / a.sum(); K.append(np.tile(c, (3, 1)))
    return np.array(V), np.array(K)


class Mesh:
    def __init__(s): s.V, s.F, s.C, s.N, s.own, s.n = [], [], [], [], [], 0
    def add(s, V, F, C, N, leafy): s.V.append(V); s.F.append(F + s.n); s.C.append(C); s.N.append(N); s.own.append(np.full(len(V), leafy)); s.n += len(V)
    def get(s): return [np.concatenate(a) for a in (s.V, s.F, s.C, s.N, s.own)]


def tube(M, P, R, C, k, n):
    x = np.linspace(0, len(P) - 1, n); P = np.stack([np.interp(x, np.arange(len(P)), P[:, c]) for c in range(3)], 1); R = np.interp(x, np.arange(len(R)), R); T = nrm(np.gradient(P, axis=0)); S = perp(T, np.eye(3)[np.abs(T.mean(0)).argmin()][None]); U = np.cross(T, S); a = TAU * np.arange(k) / k; N = S[:, None] * np.cos(a)[None, :, None] + U[:, None] * np.sin(a)[None, :, None]; r = R / math.cos(math.pi / k) ** .5; V = P[:, None] + N * r[:, None, None]; i, j = np.meshgrid(np.arange(n - 1), np.arange(k), indexing="ij"); i, j = i.ravel(), j.ravel(); q = (j + 1) % k; F = np.concatenate([np.stack([i * k + j, i * k + q, i * k + k + q], 1), np.stack([i * k + j, i * k + k + q, i * k + k + j], 1)]); M.add(V.reshape(-1, 3), F, np.repeat(np.tile(C, (n, 1)), k, 0), N.reshape(-1, 3), False)


def leaves(M, B, D, N, L, W, C, two, soft, mid):
    """two: a leaf folded along its middle (2 triangles), else one triangle. The normals lean towards the outside of the crown, which gives soft, round shading."""
    S = np.cross(N, D); n = len(B); l, w = L[:, None], W[:, None]
    if two: V = np.stack([B, B + D * l * .42 + S * w * .5 + N * w * .14, B + D * l * .42 - S * w * .5 + N * w * .14, B + D * l], 1); F = np.array([[0, 2, 3], [0, 3, 1]])
    else: s = np.where(np.arange(n) * 7919 % 2, 1., -1.)[:, None]; V = np.stack([B, B + D * l * .45 + S * w * s, B + D * l], 1); F = np.array([[0, 1, 2]])
    k = V.shape[1]; out = nrm(V - mid); Nn = np.where((N * (B - mid)).sum(-1, keepdims=True) < 0, -N, N); X = nrm(Nn[:, None] * (1 - soft) + out * soft + UP * .15); M.add(V.reshape(-1, 3), (np.arange(n)[:, None, None] * k + F[None]).reshape(-1, 3), np.repeat(C, k, 0) * np.tile(np.array([.86, 1., 1., 1.12] if two else [.9, 1., 1.1]), n)[:, None], X.reshape(-1, 3), True)


def bands(M, P, W, C, seg, mid):
    n = len(P); k = P.shape[1]; x = np.linspace(0, k - 1, seg + 1); j = np.minimum(x.astype(int), k - 2); f = (x - j)[None, :, None]; Q = P[:, j] * (1 - f) + P[:, j + 1] * f; T = nrm(np.gradient(Q, axis=1)); S = side(T.reshape(-1, 3)).reshape(T.shape); a = np.arange(n)[:, None, None] * 2.39996; S = nrm(S * np.cos(a) + np.cross(T, S) * np.sin(a) * .6); t = np.linspace(0, 1, seg + 1); w = (W[:, None] * (1 - t ** 2.2) * (1 - .2 * t))[..., None] * .5; V = np.concatenate([np.stack([Q[:, :-1] - S[:, :-1] * w[:, :-1], Q[:, :-1] + S[:, :-1] * w[:, :-1]], 2).reshape(n, -1, 3), Q[:, -1:]], 1); m = V.shape[1]; i = np.arange(seg - 1) * 2; F = np.concatenate([np.stack([i, i + 1, i + 3], 1), np.stack([i, i + 3, i + 2], 1), [[m - 3, m - 2, m - 1]]]); tt = np.append(np.repeat(t[:-1], 2), 1.); N = nrm(nrm(V - mid) * .35 + UP * .9); M.add(V.reshape(-1, 3), (np.arange(n)[:, None, None] * m + F[None]).reshape(-1, 3), np.repeat(C, m, 0) * (.55 + .65 * np.tile(tt, n))[:, None], N.reshape(-1, 3), True)


def cover(V, F, C, box, px=300, views=6):
    """Pictures from the side: covered area (m2) and mean colour in four height bands."""
    hw, z1 = box; s = max(2 * hw, z1) / px; area, col = np.zeros(4), np.zeros((4, 3)); tri = V[F]; tc = C[F].mean(1)
    for v in range(views):
        a = math.pi * v / views; X = tri @ np.array([-math.sin(a), math.cos(a), 0]); Z = tri[..., 2]; Y = tri @ np.array([math.cos(a), math.sin(a), 0]); P = np.stack([(X + hw) / s, Z / s], -1); lo = np.maximum(np.floor(P.min(1)), 0).astype(int); hi = np.minimum(np.ceil(P.max(1)), px).astype(int); w = np.maximum(hi - lo + 1, 0); n = w[:, 0] * w[:, 1]; t = np.repeat(np.arange(len(P)), n); k = np.arange(len(t)) - np.repeat(np.cumsum(n) - n, n); x, y = lo[t, 0] + k % w[t, 0], lo[t, 1] + k // np.maximum(w[t, 0], 1); A, B, D = P[t, 0], P[t, 1], P[t, 2]; d = (B[:, 0] - A[:, 0]) * (D[:, 1] - A[:, 1]) - (D[:, 0] - A[:, 0]) * (B[:, 1] - A[:, 1]); d = np.where(np.abs(d) < 1e-12, 1e30, d); u, q = x + .5 - A[:, 0], y + .5 - A[:, 1]; b1 = (u * (D[:, 1] - A[:, 1]) - (D[:, 0] - A[:, 0]) * q) / d; b2 = ((B[:, 0] - A[:, 0]) * q - u * (B[:, 1] - A[:, 1])) / d; ok = (b1 >= 0) & (b2 >= 0) & (b1 + b2 <= 1); t, x, y = t[ok], x[ok], y[ok]; key = y.astype(np.int64) * 4096 + x; o = np.lexsort((-Y[t].mean(1), key)); f = np.unique(key[o], return_index=True)[1]; t, y = t[o][f], y[o][f]; b = np.clip((y * s / z1 * 4).astype(int), 0, 3); area += np.bincount(b, minlength=4) * s * s / views; col += np.stack([np.bincount(b, tc[t, c], 4) for c in range(3)], 1) * s * s / views
    return area, col / np.maximum(area, 1e-9)[:, None]


def level(p, g, target, l, last, light, truth, box, mid):
    """One level with about target triangles, fitted to the covered area and colour of the full plant."""
    total = len(p.L) * 2 + len(p.P) * 7; full = l == 0 and target >= total; vis = lambda P: .22 + .78 * light.at(P) ** .8; grow, tint = np.ones(4), np.ones((4, 3)); wood = Mesh(); room = target
    for P, R, C, o in p.stems:
        if last: k, n = (3, 2) if o == 0 else (0, 0)
        else: k, n = {0: ((8, 9), (5, 5), (3, 3)), 1: ((4, 4), (3, 2), (0, 0)), 2: ((3, 2), (0, 0), (0, 0))}[o][min(l, 2)]
        if k and (o == 0 or 2 * k * (n - 1) * sum(q[3] == o for q in p.stems) < target * .28): c = nrm(C[None])[0] * np.linalg.norm(C); tube(wood, P, R, c, k, n); room -= 2 * k * (n - 1)
    c = p.B + p.D * p.L[:, None] * .5; w = p.L * p.W * (.15 + light.at(c)) if len(c) else p.L; zb = lambda z: np.clip(z / box[1] * 4 - .5, 0, 3); room = max(room, 1 if last else 8); two = not last and l == 0; band_share = 1 if not len(p.L) else 0; card = last and len(p.L) > 0
    if card: CV, CK = bundles(g, c, w, p.C * vis(c)[:, None], int(min(room, 160)))
    elif len(p.L): i, ch = pick(g, c, w, room / (2 if two else 1)); L, W = p.L[i], p.W[i]; e0 = np.sqrt(1 / ch) if not full else np.ones(len(i)); near = np.minimum(1, .75 * (1 - ch)); C = p.C[i] * vis(c[i])[:, None]; C = C * (1 - near[:, None]) + near[:, None] * np.stack([np.interp(c[i, 2], *_mean(c[:, 2], p.C[:, k] * vis(c), w)) for k in range(3)], 1)
    if len(p.P): seg = 4 if l == 0 else 2 if l == 1 else 1; j, ch2 = pick(g, p.P[:, 0] + p.P[:, -1], p.PW * 1.0, max(1, room * band_share / (2 * seg - 1)))
    for it in range(6):                                                           # measure, correct, measure again
        M = Mesh(); M.V, M.F, M.C, M.N, M.own, M.n = (list(wood.V), list(wood.F), list(wood.C), list(wood.N), list(wood.own), wood.n); f = lambda z: np.interp(zb(z), np.arange(4), grow); h = lambda z: np.stack([np.interp(zb(z), np.arange(4), tint[:, k]) for k in range(3)], 1)
        if card: m = CV.mean(1, keepdims=True); V = m + (CV - m) * np.sqrt(f(m[:, 0, 2]))[:, None, None]; V[..., 2] = np.maximum(V[..., 2], 0); n = nrm(nrm(m[:, 0] - mid) + UP * .25); M.add(V.reshape(-1, 3), np.arange(3 * len(V)).reshape(-1, 3), CK.reshape(-1, 3) * np.repeat(h(m[:, 0, 2]), 3, 0), np.repeat(n, 3, 0), True)
        elif len(p.L): e = e0 * np.sqrt(f(c[i, 2])); leaves(M, c[i] - p.D[i] * (L * e * .5)[:, None], p.D[i], p.N[i], L * e, W * e, C * h(c[i, 2]), two, .25 + .2 * min(l, 2), mid)
        if len(p.P): r = f(p.P[j].mean(1)[:, 2]); s = 1 / ch2; v = vis(p.P[j].mean(1))[:, None]; bands(M, p.P[j], p.PW[j] * s * r, p.PC[j] * v * h(p.P[j].mean(1)[:, 2]), seg, mid)
        V, F, K, N, own = M.get()
        if truth is None: break
        a, k = cover(V, F, K, box); q = truth[0] > truth[0].max() * .02; grow[q] = np.clip(grow[q] * np.clip(truth[0][q] / np.maximum(a[q], 1e-9), .5, 2) ** (1.0 if len(p.P) and not len(p.L) else .9), .15, 4); tint[q] = np.clip(tint[q] * np.clip(truth[1][q] / np.maximum(k[q], 1e-6), .6, 1.6), .5, 2)
    return V, F, K, N, own


def _mean(z, v, w, n=9): b = np.clip(((z - z.min()) / (np.ptp(z) + 1e-9) * n).astype(int), 0, n - 1); s = np.bincount(b, w, n) + 1e-12; return z.min() + (np.arange(n) + .5) / n * np.ptp(z), np.bincount(b, v * w, n) / s


# ================================================================ a picture of the levels
def shot(V, F, C, N, box, px, sun=(.5, -.6, .7), ss=3):
    """Seen from the side under sun and sky, px pixels high."""
    hw, z1 = box; h = px * ss; s = z1 * 1.04 / h; w = int(2 * hw * 1.04 / s); tri = V[F]; X, Z, Y = tri[..., 0], tri[..., 2], -tri[..., 1]; l = nrm(np.array(sun)); n = nrm(N[F].mean(1)); lit = C[F].mean(1) * (.62 + .30 * n[:, 2:3] + 1.15 * np.clip(n @ l * .75 + .25, 0, 1)[:, None]); P = np.stack([(X + hw * 1.04) / s, Z / s + h * .02], -1); im = np.full((h, w, 3), .62) * np.array([1, 1.02, 1.06]); lo = np.maximum(np.floor(P.min(1)), 0).astype(int); hi = np.minimum(np.ceil(P.max(1)), [w - 1, h - 1]).astype(int); q = np.maximum(hi - lo + 1, 0); m = q[:, 0] * q[:, 1]; t = np.repeat(np.arange(len(P)), m); k = np.arange(len(t)) - np.repeat(np.cumsum(m) - m, m); x, y = lo[t, 0] + k % q[t, 0], lo[t, 1] + k // np.maximum(q[t, 0], 1); A, B, D = P[t, 0], P[t, 1], P[t, 2]; d = (B[:, 0] - A[:, 0]) * (D[:, 1] - A[:, 1]) - (D[:, 0] - A[:, 0]) * (B[:, 1] - A[:, 1]); d = np.where(np.abs(d) < 1e-12, 1e30, d); u, v = x + .5 - A[:, 0], y + .5 - A[:, 1]; b1 = (u * (D[:, 1] - A[:, 1]) - (D[:, 0] - A[:, 0]) * v) / d; b2 = ((B[:, 0] - A[:, 0]) * v - u * (B[:, 1] - A[:, 1])) / d; ok = (b1 >= 0) & (b2 >= 0) & (b1 + b2 <= 1); t, x, y = t[ok], x[ok], y[ok]; o = np.argsort(Y[t].mean(1), kind="stable"); im[y[o], x[o]] = lit[t[o]]; w2 = w // ss * ss; return np.clip(im[:, :w2].reshape(px, ss, w2 // ss, ss, 3).mean((1, 3))[::-1], 0, None)


def sheet(path, L, box, dist, ppd):
    """Upper row: every level at the same size. Lower row: level 0 and the level that replaces it, in the size the headset shows at that distance, enlarged."""
    top = [shot(*q[:4], box, 360) for q in L]; w = top[0].shape[1]; W = 2 * w + 24; blank = lambda: np.full((360, W, 3), .62); up, low = [], []
    for t in top: c = blank(); c[:, W // 4 - w // 2 + w // 4:][:, :w] = t; up.append(c)
    for i in range(1, len(L)):
        n = int(np.clip(box[1] / dist[i] * ppd * 57.3, 8, 360)); k = max(1, 360 // n); c = blank()
        for j, q in enumerate((L[0], L[i])): a = shot(*q[:4], box, n).repeat(k, 0).repeat(k, 1)[:360, :w]; c[360 - a.shape[0]:, j * (w + 24):j * (w + 24) + a.shape[1]] = a
        low.append(c)
    open(path, "wb").write(png(to_srgb(np.clip(np.concatenate([np.concatenate(up, 1), np.concatenate([blank()] + low, 1)]), 0, 1))))


YUP = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)


def main():
    A = [a for a in sys.argv[1:] if "=" not in a]; O = dict(a.split("=", 1) for a in sys.argv[1:] if "=" in a)
    if len(A) < 2 or A[0] not in KINDS:
        for k, f in KINDS.items(): print(f"{k:9s} {f.__doc__.splitlines()[0]}\n{'':9s} " + " ".join(f"{p.name}={p.default}" for p in list(inspect.signature(f).parameters.values())[1:]) + f" distances={','.join(map(str, NEAR[k]))}")
        raise SystemExit(0 if A[:1] in ([], ["list"]) else "grow: give a plant from this list and an output folder")
    f = KINDS[A[0]]; P = inspect.signature(f).parameters; seed, name, px, ppd = int(O.pop("seed", 1)), O.pop("name", A[0]), float(O.pop("px", 24)), float(O.pop("ppd", 25)); dist = [float(x) for x in O.pop("distances", ",".join(map(str, NEAR[A[0]]))).split(",")]; bad = [k for k in O if k not in P]
    if bad: raise SystemExit(f"grow: {A[0]} has no option {bad[0]}. It has: {', '.join(list(P)[1:])}, seed, name, px, ppd, distances")
    dist[0] = max(dist[0], .3); g = np.random.default_rng(seed); p = f(g, **{k: type(P[k].default)(float(v)) if isinstance(P[k].default, (int, float)) else v for k, v in O.items()}); box = (max(np.abs(np.concatenate([p.B, p.P.reshape(-1, 3)])[:, :2]).max() * 1.15, .02), p.height); mid = np.array([0, 0, p.height * (.35 if A[0] != "tree" else .6)]); light = Sky(p); ref = level(p, g, 1e9, 0, False, light, None, box, mid); truth = cover(*ref[:3], box); area = truth[0].sum(); L, rows = [], []
    for l, d in enumerate(dist):
        want = area / (px * (d / (ppd * 57.3)) ** 2); last = l == len(dist) - 1; want = max(want, 1 if len(p.P) and not len(p.L) else 12); q = level(p, np.random.default_rng(seed + 100 + l), want, l, last, light, truth, box, mid)
        if l and len(q[1]) >= len(L[-1][1]): q = L[-1]
        a, k = cover(*q[:3], box); L.append(q); rows.append(dict(level=l, from_m=0 if l == 0 else d, triangles=len(q[1]), covered=round(float(a.sum() / area), 3), color=[round(float(x), 3) for x in (k * a[:, None]).sum(0) / np.maximum((truth[1] * truth[0][:, None]).sum(0), 1e-9) * area / max(a.sum(), 1e-9)]))
    os.makedirs(A[1], exist_ok=True); G = Glb("osco-skills grow"); mat = G.material(name="plant", doubleSided=True, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.78)); far = round(p.height * ppd * 57.3 / 2.5, 1); thin = round(dist[-1] * 1.3, 1); root = G.node(name, extras=dict(lodDistances=[0] + dist[1:], thinFrom=thin, far=far, height=round(p.height, 3), radius=round(p.radius, 3)))
    for l, (V, F, C, N, own) in enumerate(L):
        # wood and leaves bend by the same rule, or they come apart in the wind
        up = np.clip(V[:, 2] / p.height, 0, 1); flex = .75 * up ** 1.3 + .25 * np.clip(np.hypot(V[:, 0], V[:, 1]) / max(p.radius, 1e-3), 0, 1) * np.clip(up * 3, 0, 1); rgba = np.round(np.clip(np.column_stack([C, flex]), 0, 1) * 65535).astype(np.uint16); G.node(f"{name}_LOD{l}", root, mesh=G.mesh(f"{name}_LOD{l}", [G.primitive(F, mat, POSITION=V @ YUP.T, NORMAL=nrm(N) @ YUP.T, COLOR_0=(rgba, True))]))
    size = G.save(os.path.join(A[1], name + ".glb")); sheet(os.path.join(A[1], name + "_levels.png"), L, box, dist, ppd); json.dump(dict(name=name, kind=A[0], seed=seed, options=O, px=px, ppd=ppd, height=p.height, radius=p.radius, thin_from_m=thin, two_pixels_high_at_m=far, kilobytes=round(size / 1e3), levels=rows), open(os.path.join(A[1], name + ".json"), "w"), indent=1); print(f"{name}: {p.height:.2f} m high, {size / 1e3:.0f} kB"); [print(f"   level {r['level']} from {r['from_m']:g} m: {r['triangles']} triangles, covers {r['covered']:.2f} of the full plant, colour {r['color']}") for r in rows]


if __name__ == "__main__": main()
