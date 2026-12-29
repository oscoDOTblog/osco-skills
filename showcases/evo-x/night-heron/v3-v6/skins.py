"""Cuts the body into panels with thickness: outer paint, folded edges, a dark inner side, glass and the dark openings."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.dont_write_bytecode = True; sys.path[:0] = [HERE, HERE + "/.."]
import numpy as np
import form as F
from build import Trim, clip, simplify, lin
SEAM = .0032                                                                                         # half the gap between two panels
TAPER = .010
PANELS = dict(door_FL=("DOOR_F", 1), door_FR=("DOOR_F", -1), door_RL=("DOOR_R", 1), door_RR=("DOOR_R", -1), hood=("HOOD", 0), trunk=("LID", 0))
PANES = dict(door_FL=[("GLASS_F", 1)], door_FR=[("GLASS_F", -1)], door_RL=[("GLASS_R", 1)], door_RR=[("GLASS_R", -1)], body=[("SCREEN", 0), ("REAR", 0), ("GLASS_Q", 1), ("GLASS_Q", -1)])

def load(n): q = np.load(f"{F.OUT}/{n}.npz"); return q["V"].astype(float), q["N"].astype(float), q["T"].astype(np.int64), q["D"].astype(float)
def out_of(what, V): n, s = what; g = F.region(n, V); return g if s == 0 else np.maximum(g, -s * V[:, 0])      # one side of the car only
def tidy(V, N, T): u, t = np.unique(T, return_inverse=True); return V[u], N[u], t.reshape(-1, 3)
def cut(m, g): return tidy(*clip(*m, g(m[0]))) if len(m[2]) else m

def pieces():
    """Every panel, pane and opening at full detail."""
    V, N, T, D = load("body"); out = {}
    skin = tidy(*clip(V, N, T, np.minimum(D, V[:, 1] - .172))); dark = tidy(*clip(V - N * .0045 * F.step(-.007, -.001, D)[:, None], N, T, .004 - np.minimum(D, V[:, 1] - .172))); rest, hole = skin, dark
    for name, what in PANELS.items():
        out[name] = cut(skin, lambda q: -out_of(what, q) - SEAM); rest = cut(rest, lambda q: out_of(what, q) - SEAM)
        if name in ("hood", "trunk"): own = lambda q: np.maximum(out_of(what, q), np.where(np.abs(q[:, 0]) > .50, F.ARCH + .012 - np.hypot(q[:, 2] - F.AXF, q[:, 1] - F.R), -9)); out[name + "_dark"] = cut(dark, lambda q: -own(q) - SEAM); hole = cut(hole, lambda q: own(q) - SEAM)      # the arches stay with the body
    out["body"], out["body_dark"] = rest, hole
    for name, panes in PANES.items():
        g = []
        for w in panes: g.append(cut(out[name], lambda q: .0045 - out_of(w, q))); out[name] = cut(out[name], lambda q: out_of(w, q))
        out[name + "_glass"] = [(P - n * .0050, n, t) for P, n, t in g]
    for n in ("wing", "mirror"): out[n] = load(n)[:3]
    return out

def rims(m, lines, tol=.0055):
    """The open edges of a panel that lie on a cut line, as pairs of corner numbers."""
    V, N, T = m; _, w = np.unique(np.round(V, 6), axis=0, return_inverse=True); w = w.reshape(-1); e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); k = np.sort(w[e], 1); _, i, n = np.unique(k, axis=0, return_index=True, return_counts=True); e = e[i[n == 1]]
    d = np.minimum.reduce([np.abs(np.abs(out_of(q, V)) - s) for q, s in lines]); return e[(d[e] < tol).all(1)]

def snug(m, name, spare, tol):
    """Puts the edges of a reduced panel back on their cut line, plus some spare room that grows with distance."""
    V, N, T = m; V = V.copy()
    for what, sign in [(PANELS[name], -1)] if name in PANELS else [(w, 1) for w in PANELS.values()]:
        g = sign * out_of(what, V) - SEAM - spare; k = np.where((g < 0) & (g > -tol))[0]                        # these corners have crept into the neighbour
        for _ in range(3):
            if not len(k): break
            p = V[k]; g0 = sign * out_of(what, p); d = np.stack([(sign * out_of(what, p + h) - g0) / 2e-4 for h in np.eye(3) * 2e-4], 1); V[k] = p + d / np.maximum((d * d).sum(1), .3)[:, None] * np.clip(SEAM + spare - g0, 0, tol)[:, None]
    return V, N, T
def inwards(V, N, flat):
    """Direction of a panel's thickness: straight into the car, so an edge on a curve can't come out elsewhere."""
    N = N * .55
    if flat in ("x", "door"): N[:, 0] += np.sign(V[:, 0])
    elif flat == "y": N[:, 1] += 1
    elif flat == "lid": k = np.where(V[:, 2] < -1.8, 1 - F.step(.83, .90, V[:, 1]), 0.); N[:, 2] -= k; N[:, 1] += 1 - k
    return N / np.linalg.norm(N, axis=1, keepdims=True)
def taper(P, V, flat): return P if flat != "door" else np.stack([P[:, 0], P[:, 1], P[:, 2] + TAPER * (V[:, 2].mean() - V[:, 2])], 1)      # a door's inner side is a little shorter, so it clears its frame
def fold(m, e, depth, color, flat=None, start=0.):
    """Folds the open edges inwards, so a panel has thickness and a seam has walls."""
    V, N, _ = m; N = inwards(V, N, flat); a, b = V[e[:, 0]] - N[e[:, 0]] * start, V[e[:, 1]] - N[e[:, 1]] * start; q = taper(V - N * depth, V, flat); c, d = q[e[:, 0]], q[e[:, 1]]
    return Trim().tri(np.concatenate([np.stack([b, a, c], 1), np.stack([b, c, d], 1)]), color)

def lining(m, depth, color, flat=None):
    V, N, T = m; return Trim().tri(taper(V - inwards(V, N, flat) * depth, V, flat)[T][:, ::-1], color, -N[T][:, ::-1])
def seams(name): return [(PANELS[name], SEAM)] if name in PANELS else [(w, SEAM) for w in PANELS.values()]
def sills(name): return [(w, 0.) for w in PANES.get(name, [])]
