"""panels: curved bodies as formulas, cut into panels with real gaps and rolled edges.

    F = lambda x, y, z: P.rmax(P.rmax(np.abs(x) - .10, np.abs(y) - .15, .04), np.abs(z) - .05, .02)      # a soft box, negative inside
    top = P.Planar((0, 0, 0), (1, 0, 0), (0, 1, 0), back=.2, depth=.3)                                   # look at it from above
    lid = P.panel(P.Surface(F, top), [P.fillet([(-.06, -.1), (.06, -.1), (.06, .1), (-.06, .1)], .015)], gap=.0008, r=.001)
    P.build("lid", lid.V, lid.F, lid.N, material)

One formula describes the whole body, and every panel is trimmed out of it. So reflections run on across the gaps, as they do on pressed metal.

Adapted from car_core.py and car_shape.py in RallyBench: the film, https://github.com/matthewthedude/rallybench-film
Copyright (c) 2026 @matthewabides, MIT licence, see LICENSE-rallybench.txt.
Changes: car shapes removed, solid() returns vertices, faces, normals in the order it says, runs with numpy 2.
"""
import math
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
import kit as K

TAU = 2 * math.pi


# ---------------------------------------------------------------- smooth building blocks
def rmax(a, b, r, p=2.35):
    """Convex edge between two surfaces, radius r (p > 2: curvature starts at zero, so no break in the highlights)."""
    if r <= 0: return np.maximum(a, b)
    u, v = np.maximum(a + r, 0.0), np.maximum(b + r, 0.0)
    return np.minimum(np.maximum(a, b), -r) + (u ** p + v ** p) ** (1.0 / p)


def rmin(a, b, r, p=2.35): return -rmax(-a, -b, r, p)


def spos(t, w):
    """C2 smooth max(0, t), transition width +-w."""
    q = np.clip((t + w) / (2 * w), 0.0, 1.0)
    return np.where(t >= w, t, 2 * w * (q ** 3 - 0.5 * q ** 4))


def sstep(a, b, x):
    q = np.clip((x - a) / (b - a), 0.0, 1.0)
    return q * q * q * (q * (6 * q - 15) + 10)


# ================================================================ projections
class Planar:
    """Orthographic projection: uv -> o + u e1 + v e2, shot along -(e1 x e2)."""

    def __init__(self, o, e1, e2, back=0.0, depth=1.0):
        self.o, self.e1, self.e2 = (np.asarray(a, float) for a in (o, e1, e2))
        self.e1 = self.e1 / np.linalg.norm(self.e1); self.e2 = self.e2 - self.e1 * self.e2.dot(self.e1); self.e2 /= np.linalg.norm(self.e2)
        self.d = np.cross(self.e1, self.e2); self.back, self.depth = back, depth

    def rays(self, uv):
        O = self.o + uv[:, :1] * self.e1 + uv[:, 1:2] * self.e2 + self.d * self.back
        return O, np.broadcast_to(-self.d, O.shape)

    def uv(self, P):
        q = np.asarray(P, float) - self.o
        return np.stack([q @ self.e1, q @ self.e2], -1)


class Fan:
    """Cylindrical projection around a vertical axis (0, yc): u = angle * rad (0 = forwards if sign = 1), v = z."""

    def __init__(self, yc, rad, sign=1, back=1.3, depth=0.9):
        self.yc, self.rad, self.s, self.back, self.depth = yc, rad, sign, back, depth

    def rays(self, uv):
        a = -uv[:, 0] / self.rad * self.s; d = np.stack([np.sin(a), self.s * np.cos(a), np.zeros_like(a)], 1)
        O = d * self.back + np.stack([np.zeros_like(a), np.full_like(a, self.yc), uv[:, 1]], 1)
        return O, -d

    def uv(self, P):
        P = np.asarray(P, float)
        return np.stack([np.arctan2(P[..., 0], self.s * (P[..., 1] - self.yc)) * self.rad * -self.s, P[..., 2]], -1)


class Surface:
    """Master surface seen through a projection."""

    def __init__(self, F, proj, offset=0.0, h=2.5e-4, steps=26):
        self.F, self.proj, self.off, self.h, self.steps = F, proj, offset, h, steps

    def f(self, P): return self.F(P[:, 0], P[:, 1], P[:, 2]) - self.off

    def P(self, uv):
        uv = np.atleast_2d(np.asarray(uv, float)); O, D = self.proj.rays(uv)
        # coarse march for the first crossing, then bisection
        n = 48; t0 = np.zeros(len(uv)); t1 = np.full(len(uv), np.nan); fp = self.f(O); dt = self.proj.depth / n
        open_ = np.ones(len(uv), bool)
        for i in range(1, n + 1):
            idx = np.nonzero(open_)[0]
            if not len(idx): break
            fi = self.f(O[idx] + D[idx] * (i * dt)); hit = (fi <= 0) & (fp[idx] > 0)
            k = idx[hit]; t0[k] = (i - 1) * dt; t1[k] = i * dt; open_[k] = False; fp[idx] = fi
        ok = ~np.isnan(t1); idx = np.nonzero(ok)[0]
        if len(idx):
            a, b, o, d = t0[idx], t1[idx], O[idx], D[idx]
            for _ in range(self.steps):
                m = 0.5 * (a + b); neg = self.f(o + d * m[:, None]) <= 0
                b = np.where(neg, m, b); a = np.where(neg, a, m)
            t1[idx] = 0.5 * (a + b)
        return O + D * t1[:, None]

    def N(self, P):
        h = self.h; g = np.empty_like(P)
        for a in range(3):
            e = np.zeros(3); e[a] = h; g[:, a] = self.f(P + e) - self.f(P - e)
        return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-12)

    def lift(self, uv): p = self.P(uv); return p, self.N(p)


def snap_to(F, P, it=8, h=2.5e-4):
    """Pull points onto F = 0 along the gradient; returns points and normals."""
    P = np.array(P, float)
    for i in range(it + 1):
        g = np.empty_like(P)
        for a in range(3): e = np.zeros(3); e[a] = h; g[:, a] = (F(*(P + e).T) - F(*(P - e).T)) / (2 * h)
        if i < it: P = P - (np.clip(F(*P.T) / np.maximum((g * g).sum(1), 0.1), -0.02, 0.02))[:, None] * g
    return P, g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-12)


# ================================================================ 2D outlines
def dense(pts, step=0.008):
    """Closed polyline resampled so that no segment is longer than step (corner points are kept)."""
    P = np.asarray(pts, float)[:, :2]; out = []
    for a, b in zip(P, np.roll(P, -1, 0)):
        L = np.linalg.norm(b - a)
        if L < 1e-7: continue
        n = max(1, int(math.ceil(L / step))); out.append(a + (b - a) * (np.arange(n) / n)[:, None])
    return np.vstack(out)


def fillet(pts, r, n=7): return np.array(K.round_poly([(p[0], p[1], 0.0) for p in pts], r, n))[:, :2]


def area(P): return 0.5 * float(np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]))
def orient(P, ccw=True): return P if (area(P) > 0) == ccw else P[::-1].copy()


def inside(polys, Q):
    """Even-odd test of points Q against closed polylines."""
    r = np.zeros(len(Q), bool); x, y = Q[:, 0], Q[:, 1]
    for P in polys:
        a, b = P, np.roll(P, -1, 0)
        for s in range(0, len(Q), 4000):
            yy, xx = y[s:s + 4000, None], x[s:s + 4000, None]
            c = (a[None, :, 1] > yy) != (b[None, :, 1] > yy)
            xi = (b[None, :, 0] - a[None, :, 0]) * (yy - a[None, :, 1]) / np.where(b[None, :, 1] == a[None, :, 1], 1e-30, b[None, :, 1] - a[None, :, 1]) + a[None, :, 0]
            r[s:s + 4000] ^= (np.count_nonzero(c & (xx < xi), axis=1) & 1).astype(bool)
    return r


class Raster:
    """Fast inside / near-outline lookup."""

    def __init__(self, polys, px):
        lo = polys[0].min(0) - 4 * px; hi = polys[0].max(0) + 4 * px; self.lo, self.px = lo, px
        self.n = np.ceil((hi - lo) / px).astype(int) + 1; nx, ny = self.n; self.ins = np.zeros((nx, ny), bool)
        xs = lo[0] + px * (np.arange(nx) + 0.0)
        for j in range(ny):
            y = lo[1] + px * j; row = np.zeros(nx, bool)
            for P in polys:
                a, b = P, np.roll(P, -1, 0); c = (a[:, 1] > y) != (b[:, 1] > y)
                if c.any():
                    xi = np.sort((b[c, 0] - a[c, 0]) * (y - a[c, 1]) / (b[c, 1] - a[c, 1]) + a[c, 0])
                    row ^= (np.searchsorted(xi, xs) & 1).astype(bool)
            self.ins[:, j] = row

    def idx(self, Q): return np.clip(np.round((Q - self.lo) / self.px).astype(int), 0, self.n - 1)
    def inside(self, Q): i = self.idx(Q); return self.ins[i[:, 0], i[:, 1]]

    def near(self, polys, d):
        m = np.zeros(tuple(self.n), bool); k = int(math.ceil(d / self.px)); g = np.arange(-k, k + 1); gx, gy = np.meshgrid(g, g)
        s = (gx ** 2 + gy ** 2) * self.px ** 2 <= d * d; off = np.stack([gx[s], gy[s]], 1)
        for P in polys:
            i = (self.idx(dense(P, self.px))[:, None, :] + off[None]).reshape(-1, 2); i = i[((i >= 0) & (i < self.n)).all(1)]; m[i[:, 0], i[:, 1]] = True
        return m


# ================================================================ meshing
def quadtree(S, ras, H, hmin, tol, lmax, etol=0.30):
    """Adaptive interior points: cells are split until the normals of their corners agree within tol (degrees)."""
    lo = ras.lo; ext = ras.px * (ras.n - 1); L = max(0, int(math.ceil(math.log2(H / hmin)))); hf = H / 2 ** L; ct = math.cos(math.radians(tol))
    n = np.ceil(ext / H).astype(int); cells = np.stack(np.meshgrid(np.arange(n[0]), np.arange(n[1]), indexing="ij"), -1).reshape(-1, 2)
    # coarse occupancy pyramid of the raster so that empty cells are dropped early
    keep = []
    for l in range(L + 1):
        k = 2 ** (L - l); size = hf * k
        c = lo + (cells + 0.5) * size
        r = max(1, int(size * 0.5 / ras.px)); occ = np.zeros(len(cells), bool)
        for ox in np.linspace(-1, 1, min(2 * r + 1, 9)):
            for oy in np.linspace(-1, 1, min(2 * r + 1, 9)): occ |= ras.inside(c + np.array([ox, oy]) * size * 0.5)
        cells = cells[occ]
        if not len(cells): break
        cor = (cells[:, None, :] + np.array([[0, 0], [1, 0], [1, 1], [0, 1]])[None]) * k
        key = cor[..., 0].astype(np.int64) * 10 ** 7 + cor[..., 1]; uq, inv = np.unique(key, return_inverse=True); inv = inv.reshape(key.shape)
        uv = lo + np.stack([uq // 10 ** 7, uq % 10 ** 7], 1) * hf
        p, nn = S.lift(uv); nn = np.nan_to_num(nn); Nn = nn[inv]; Pp = p[inv]
        m = Nn.mean(1); m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-12
        dev = (Nn * m[:, None]).sum(-1).min(1); d3 = np.maximum(np.linalg.norm(Pp[:, 0] - Pp[:, 2], axis=1), np.linalg.norm(Pp[:, 1] - Pp[:, 3], axis=1))
        # interpolation error of the shading normal at the cell centre decides about clean reflections
        nc = np.nan_to_num(S.lift(lo + (cells + 0.5) * size)[1]); cerr = (nc * m).sum(1)
        split = (dev < ct) | (cerr < math.cos(math.radians(etol))) | ~(d3 < lmax * 1.5)
        # grading: neighbours of split cells follow if they are not perfectly even themselves
        ck = cells[:, 0].astype(np.int64) * 10 ** 7 + cells[:, 1]; sk = ck[split]
        if len(sk):
            nb = np.unique((sk[:, None] + np.array([a * 10 ** 7 + b for a in (-1, 0, 1) for b in (-1, 0, 1)])[None]).ravel())
            split |= np.isin(ck, nb) & (cerr < math.cos(math.radians(etol * 0.22)))
        if l == L: split[:] = False
        keep.append(uq[np.unique(inv[~split])]); s = cells[split]
        cells = (s[:, None, :] * 2 + np.array([[0, 0], [1, 0], [0, 1], [1, 1]])[None]).reshape(-1, 2)
        if not len(cells): break
    uq = np.unique(np.concatenate(keep)); return lo + np.stack([uq // 10 ** 7, uq % 10 ** 7], 1) * hf


def refine(S, uv, maxlen=0.012, tol=7.0, rounds=5):
    """Insert outline points where the surface normal turns quickly or segments are long in 3D."""
    for _ in range(rounds):
        P, N = S.lift(uv); a, b = N, np.roll(N, -1, 0); L = np.linalg.norm(np.roll(P, -1, 0) - P, axis=1)
        s = (((a * b).sum(1) < math.cos(math.radians(tol))) & (L > 0.0012)) | (L > maxlen); s &= ~np.isnan(L)
        if not s.any(): break
        out = np.empty((len(uv) + s.sum(), 2)); pos = np.arange(len(uv)) + np.concatenate([[0], np.cumsum(s)[:-1]])
        out[pos] = uv; out[pos[s] + 1] = 0.5 * (uv + np.roll(uv, -1, 0))[s]; uv = out
    return uv


class Panel(dict):
    __getattr__ = dict.__getitem__


def panel(S, outlines, gap=0.0, r=0.002, flange=0.010, H=0.032, hmin=0.0014, tol=6.0, etol=0.30, lmax=0.036, edge_h=0.012, slab=0.0, seg=4, px=0.002, tuck=0.0):
    """Returns Panel(V, N, F, rings): V verts, N normals, F tris; rings[i] = edge data of outline i (E, N, B, uv).
    gap, r, flange: numbers or one value per outline; gap = how far the edge stays back from the drawn line (half a panel gap).
    slab > 0: closed solid of that thickness (glass, lenses). tuck: flange leans under the panel."""
    k = len(outlines); lst = lambda v: list(v) if isinstance(v, (list, tuple)) else [v] * k
    gap, r, flange = lst(gap), lst(r), lst(flange); rings = []; inner = []
    for i, uv in enumerate(outlines):
        uv = refine(S, orient(np.asarray(uv, float)[:, :2], i == 0), edge_h, tol)
        P, N = S.lift(uv)
        bad = np.isnan(P).any(1)
        if bad.any(): raise ValueError(f"outline {i}: {bad.sum()} points miss the surface, e.g. uv={uv[bad][0]}")
        T = np.roll(P, -1, 0) - np.roll(P, 1, 0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
        B = np.cross(T, N); B /= np.linalg.norm(B, axis=1, keepdims=True) + 1e-12
        ri = np.asarray(r[i](P) if callable(r[i]) else np.full(len(P), float(r[i])), float)[:, None]
        e = 2e-4; Su = (S.P(uv + [e, 0]) - S.P(uv - [e, 0])) / (2 * e); Sv = (S.P(uv + [0, e]) - S.P(uv - [0, e])) / (2 * e)
        Su, Sv = (np.where(np.isfinite(q), q, 0) for q in (Su, Sv))
        off = -B * (gap[i] + ri); uu, vv, uvv = (Su * Su).sum(1), (Sv * Sv).sum(1), (Su * Sv).sum(1); det = uu * vv - uvv ** 2 + 1e-12
        a, b = (off * Su).sum(1), (off * Sv).sum(1); duv = np.stack([(a * vv - b * uvv) / det, (b * uu - a * uvv) / det], 1)
        L = np.linalg.norm(duv, axis=1, keepdims=True); lim = 4 * (gap[i] + ri) + 1e-9; duv *= np.minimum(1, lim / np.maximum(L, 1e-12))
        ui = uv + duv; Q = S.P(ui); miss = np.isnan(Q).any(1); Q[miss] = P[miss] + off[miss]; Ni = S.N(Q)
        rings.append(Panel(uv=ui, P=Q, N=Ni, B=B, r=ri, flange=flange[i] * (ri > 0) if callable(r[i]) else np.full_like(ri, flange[i]), E=Q + B * ri)); inner.append(ui)
    ras = Raster(inner, px); pts = quadtree(S, ras, H, hmin, tol, lmax, etol)
    pts = pts[ras.inside(pts)]; near = ras.near(inner, max(px, 0.0022)); i = ras.idx(pts); pts = pts[~near[i[:, 0], i[:, 1]]]
    allp = np.vstack(inner + [pts]); edges = []; o = 0
    for q in inner: edges += [(o + j, o + (j + 1) % len(q)) for j in range(len(q))]; o += len(q)
    nb = o
    v2, _, f2, ov, _, _ = delaunay_2d_cdt([Vector(q) for q in allp], edges, [], 0, 1e-8, True)
    v2 = np.array([tuple(v) for v in v2]); f2 = np.array([f for f in f2 if len(f) == 3], np.int64)
    first = np.full(len(allp), -1, np.int64)
    for new, olds in enumerate(ov):
        for x in olds: first[x] = new
    c = v2[f2].mean(1); isb = np.zeros(len(v2), bool); isb[first[:nb]] = True; doubt = isb[f2].sum(1) >= 2
    keep = ras.inside(c); keep[doubt] = inside(inner, c[doubt]); f2 = f2[keep]
    a, b = v2[f2[:, 1]] - v2[f2[:, 0]], v2[f2[:, 2]] - v2[f2[:, 0]]; ar = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]; f2 = f2[np.abs(ar) > 1e-13]; ar = ar[np.abs(ar) > 1e-13]; f2[ar < 0] = f2[ar < 0][:, ::-1]
    V, N = S.lift(v2)
    o = 0; V = V.copy(); N = N.copy()
    for rg in rings: V[first[o:o + len(rg.uv)]] = rg.P; N[first[o:o + len(rg.uv)]] = rg.N; o += len(rg.uv)
    bad = np.isnan(V).any(1)
    if bad.any(): f2 = f2[~bad[f2].any(1)]
    VV, NN, FF = [V], [N], [f2]; cnt = len(V); o = 0; last_rings = []
    for rg in rings:
        n = len(rg.uv); cur = first[o:o + n]; o += n; j2 = np.roll(np.arange(n), -1)
        prof = [(rg.r * math.sin(a), rg.r * (1 - math.cos(a)), math.sin(a), math.cos(a)) for a in np.linspace(0, math.pi / 2, seg + 1)[1:]] if rg.r.max() > 0 else []
        if rg.flange.max() > 0:
            prof += ([(rg.r, rg.r, 1.0, 0.0)] if rg.r.max() <= 0 else []) + [(rg.r - tuck * rg.flange, rg.r + rg.flange, 1.0, 0.0)]
        for a, b, nb_, nn_ in prof:
            VV.append(rg.P + rg.B * a - rg.N * b); NN.append(rg.B * nb_ + rg.N * nn_); nxt = cnt + np.arange(n); cnt += n
            # outline runs with the panel on its left: (cur, nxt) order gives outward faces
            FF.append(np.stack([cur, nxt, nxt[j2]], 1)); FF.append(np.stack([cur, nxt[j2], cur[j2]], 1)); cur = nxt
        last_rings.append(cur)
    if slab > 0:
        base = cnt; VV.append(V - N * slab); NN.append(-N); FF.append(f2[:, ::-1] + base); cnt += len(V); o = 0
        for rg, cur in zip(rings, last_rings):
            n = len(rg.uv); j2 = np.roll(np.arange(n), -1); low = first[o:o + n] + base; o += n
            FF.append(np.stack([cur, low, low[j2]], 1)); FF.append(np.stack([cur, low[j2], cur[j2]], 1))
    V, N, Fc = np.vstack(VV), np.vstack(NN), np.vstack(FF)
    V, N, Fc = compact(V, N, Fc)
    return Panel(V=V, N=N, F=Fc, rings=rings, n_skin=len(f2))


def compact(V, N, F):
    d = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F = F[d]
    F = F[np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) > 1e-13]
    used = np.zeros(len(V), bool); used[F.ravel()] = True; m = np.cumsum(used) - 1
    return V[used], N[used], m[F]


# ================================================================ free solids
def solid(F, lo, hi, vox, adapt=0.0, newton=4, h=2e-4):
    """Closed implicit solid -> V, F (tris), N. Vertices are pulled onto F = 0, normals come from the gradient."""
    lo = np.asarray(lo, float); n = np.ceil((np.asarray(hi, float) - lo) / vox).astype(int) + 1
    ax = [lo[i] + vox * np.arange(n[i]) for i in range(3)]; d = F(*np.meshgrid(*ax, indexing="ij"))
    g = K.vdb().FloatGrid(vox * 3); g.copyFromArray(np.clip(d, -vox * 3, vox * 3).astype(np.float32)); v, t, q = g.convertToPolygons(0.0, adapt)
    V = v.astype(float) * vox + lo; T = t.astype(np.int64).reshape(-1, 3); q = q.astype(np.int64).reshape(-1, 4)

    def grad(P):
        G = np.empty_like(P)
        for a in range(3): e = np.zeros(3); e[a] = h; G[:, a] = (F(*(P + e).T) - F(*(P - e).T)) / (2 * h)
        return G
    for _ in range(newton):
        G = grad(V); V = V - np.clip(F(*V.T) / np.maximum((G * G).sum(1), 0.05), -vox, vox)[:, None] * G
    N = grad(V); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    a, b = np.linalg.norm(V[q[:, 0]] - V[q[:, 2]], axis=1), np.linalg.norm(V[q[:, 1]] - V[q[:, 3]], axis=1); s = a <= b
    T = np.vstack([T, q[s][:, [0, 1, 2]], q[s][:, [0, 2, 3]], q[~s][:, [0, 1, 3]], q[~s][:, [1, 2, 3]]])
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (fn * N[T[:, 0]]).sum() < 0: T = T[:, ::-1]
    V, N, T = compact(V, N, T); return V, T, N


# ================================================================ Blender objects
def build(name, V, F, N=None, m=None, uv=None, col=None, parent=None, mirror=False, flip=False, smooth=180):
    """Mesh object with exact vertex normals. uv: per-vertex (n, 2), per-loop (k, 3, 2) or a dict of layers."""
    V = np.asarray(V, float); F = np.asarray(F)
    if mirror: V = V * (-1, 1, 1); F = F[:, ::-1]; N = None if N is None else N * (-1, 1, 1)
    if flip: F = F[:, ::-1]; N = None if N is None else -N
    o = K.mesh(name, V, F.astype(np.int32), m, col=col, parent=parent, smooth=None if N is not None else smooth); me = o.data
    layers = uv if isinstance(uv, dict) else ({"UVMap": uv} if uv is not None else {})
    for k, q in layers.items():
        lay = me.uv_layers.new(name=k); q = np.asarray(q, np.float32)
        if q.ndim == 2:
            q = q[F]
        elif mirror or flip: q = q[:, ::-1]
        lay.data.foreach_set("uv", q.reshape(-1))
    if N is not None:
        me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool)); me.normals_split_custom_set_from_vertices(np.asarray(N, np.float32))
    return o


def ribbon(rows, closed=True):
    """Quad strip mesh from rows of points, each (n, 3): returns V, F (quads)."""
    n = len(rows[0]); V = np.vstack(rows); F = []
    i = np.arange(n if closed else n - 1); j = (i + 1) % n
    for k in range(len(rows) - 1): F.append(np.stack([i + k * n, i + (k + 1) * n, j + (k + 1) * n, j + k * n], 1))
    return V, np.vstack(F)


def backing(rg, depth=0.011, inw=0.012, outw=0.014, lip=0.0):
    """Dark strip behind a shut line, so that no light leaks through the gap."""
    E = rg.E - rg.N * depth
    rows = [E - rg.B * inw, E + rg.B * outw]
    if lip: rows.append(E + rg.B * outw + rg.N * lip)
    return ribbon(rows)


def edge_sweep(rg, prof, inset=0.0, drop=0.0):
    """Sweep a closed 2D profile [(along B, along N), ...] along a panel edge: rubber seals, trims."""
    E = rg.E + rg.B * inset - rg.N * drop; rows = [E + rg.B * a + rg.N * b for a, b in prof]
    n = len(E); k = len(prof); V = np.stack(rows, 1).reshape(-1, 3); i = np.arange(n)[:, None]; j = np.arange(k)[None]; i2, j2 = (i + 1) % n, (j + 1) % k
    return V, np.stack([(i * k + j).ravel(), (i * k + j2).ravel(), (i2 * k + j2).ravel(), (i2 * k + j).ravel()], 1)


def fix_flip(V, F):
    """Flip a closed quad/tri mesh if its volume is negative."""
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; vol = (np.cross(a, b) * c).sum()
    if F.shape[1] == 4: d = V[F[:, 3]]; vol += (np.cross(a, c) * d).sum()
    return F if vol > 0 else F[:, ::-1]
