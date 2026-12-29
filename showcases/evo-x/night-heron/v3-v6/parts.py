"""Everything on the car that isn't bodywork: wheels, front end, aero, lamps, cabin, engine bay and trunk.
Each function returns {(node, material): Trim}. lv is the detail level: 0 near, 1 mid, 2 far."""
import numpy as np
import form as F
from skins import Trim, simplify
from collections import defaultdict
BLACK, SOOT, RUBBER, DARK, GREY, STEEL, SILVER = "#0c0d11", "#15171c", "#17181c", "#2a2d35", "#4a4f59", "#9298a1", "#c9ced4"
BRONZE, DEEPB, CORAL, TEAL, DTEAL, IVORY, AMBER = "#b98d55", "#6e5233", "#e8573a", "#127f86", "#0b4a50", "#ece7d8", "#f5a637"
WHITE, WARM, RED, HOT, ORANGE, DIM, CYAN = "#f4fbff", "#ffd9a0", "#d01226", "#ff5a50", "#ff9a2e", "#7d1420", "#7fe9e4"
CABIN, FABRIC, CARPET = "#1d2026", "#262a31", "#141619"
FINAL = False                                                                 # V6: keeps what the eye catches when the detail level changes
LEAN = False                                                                  # V5 and V6: fewer corners where nobody can tell
AXF, AXR, R, TRACK, H = F.AXF, F.AXR, F.R, F.TRACK, F.TIRE
X = np.array([1., 0, 0]); ray = lambda a: np.array([0, np.cos(a), np.sin(a)])
class Shape(Trim):
    def lathe(s, prof, c, n=24, o=(0, 0, 0), axis="x", soft=.75, back=False):
        """Also around the vertical. A profile that runs towards plus along its axis faces outwards. back=True turns it inside out."""
        t = Trim().lathe(prof, c, n, (0, 0, 0), "z" if axis == "y" else axis, soft)
        for P, N, C in zip(t.P, t.N, t.C):
            if axis == "y": P, N = P[:, [0, 2, 1]] * [1, 1, -1], N[:, [0, 2, 1]] * [1, 1, -1]
            if back: P, N = P.reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3), -N.reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3)
            s.P.append(P + o); s.N.append(N); s.C.append(C)
        return s
Kit = lambda: defaultdict(Shape)

def front(x, y, back=0.): a = abs(x); return F.NOSE - .38 * (a / .86) ** 2.7 - .42 * max(y - .56, 0) - .30 * max(.33 - y, 0) - back
def rear(x, y, back=0.): a = abs(x); return F.TAIL + .15 * (a / .86) ** 3 + .24 * max(.84 - y, 0) + .62 * max(.38 - y, 0) + back
def root(f, lo, hi):                                                          # outside at hi, inside at lo
    for _ in range(40): m = (lo + hi) / 2; lo, hi = (m, hi) if f(m) < 0 else (lo, m)
    return (lo + hi) / 2
def skin_x(y, z): return root(lambda x: float(F.shell(np.array(x), np.array(y), np.array(z))), .3, 1.2)
def skin_y(x, z): return root(lambda y: float(F.shell(np.array(x), np.array(y), np.array(z))), .5, 1.6)
def tube(q, path, r, c, n=8, caps=True):
    p = np.asarray(path, float); t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); u = np.cross(t[0], [0, 1, 0] if abs(t[0][1]) < .9 else [1, 0, 0]); rings, nor = [], []
    for k in range(len(p)):
        u = u - t[k] * (u @ t[k]); u /= np.linalg.norm(u); w = np.cross(t[k], u); a = np.linspace(0, 2 * np.pi, n, endpoint=False)[:, None]; o = np.cos(a) * u + np.sin(a) * w; rr = r[k] if np.ndim(r) else r; rings.append(p[k] + o * rr); nor.append(o)
    for a, b, m, o in zip(rings, rings[1:], nor, nor[1:]):
        j = lambda v: np.roll(v, -1, 0); q.tri(np.concatenate([np.stack([a, j(a), j(b)], 1), np.stack([a, j(b), b], 1)]), c, np.concatenate([np.stack([m, j(m), j(o)], 1), np.stack([m, j(o), o], 1)]))
    if caps:
        for g, d in ((rings[0], -t[0]), (rings[-1], t[-1])):
            m = g.mean(0); f = np.stack([g, np.roll(g, -1, 0), np.tile(m, (n, 1))], 1); s = np.cross(f[0, 1] - f[0, 0], f[0, 2] - f[0, 0]) @ d; q.tri(f if s > 0 else f[:, ::-1], c)
    return q
def bend(pts, n=6):                                                           # smooth path through points
    p = np.array(pts, float); p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); o = []
    for i in range(1, len(p) - 2): t = np.linspace(0, 1, n, endpoint=False)[:, None]; o.append(.5 * (2 * p[i] + (p[i + 1] - p[i - 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t ** 2 + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3))
    return np.vstack(o + [p[-2]])
def turned(q, axis, deg, at=(0, 0, 0)):                                       # rotate a part about the origin, then move it
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); M = {"x": [[1, 0, 0], [0, c, -s], [0, s, c]], "y": [[c, 0, s], [0, 1, 0], [-s, 0, c]], "z": [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis]; M = np.array(M); o = Trim()
    for P, N, C in zip(q.P, q.N, q.C): o.P.append(P @ M.T + at); o.N.append(N @ M.T); o.C.append(C)
    return o
def bevel(q, at, size, c, r=.01):                                             # box with chamfered long edges, long side along x
    x, y, z = np.array(size) / 2; r = min(r, y * .8, z * .8); s = [(-y, -z + r), (-y, z - r), (-y + r, z), (y - r, z), (y, z - r), (y, -z + r), (y - r, -z), (-y + r, -z)]; return q.skin([[(at[0] + e, at[1] + a, at[2] + b) for a, b in s] for e in (-x, x)], c)
def form_part(q, f, lo, hi, vox, tris, colour, err=.003, cache={}):
    """A soft shape from a formula, reduced to a triangle count."""
    tris = int(tris * (.62 if LEAN else 1)); err *= 1.6 if LEAN else 1; k = (lo, hi, vox, tris, f.__name__)
    if k not in cache: V, T, N = F.P.solid(f, lo, hi, vox); cache[k] = simplify(f.__name__, V.astype(float), N.astype(float), T.astype(np.int64), tris, err)
    V, N, T = cache[k]; return q.tri(V[T], colour, N[T])

# ================================================================ wheel. Outside towards +X
def wheel(lv):
    k = Kit(); W, M, L = k["wheel", "trim"], k["wheel", "metal"], k["wheel", "soft"]; n = (28 if LEAN else 36, 20 if LEAN else 24, 14)[lv]; r = .252; h = H
    tread = [(-h + .034, R), (-.050, R), (-.046, R - .006), (-.036, R - .006), (-.032, R), (.032, R), (.036, R - .006), (.046, R - .006), (.050, R), (h - .034, R)] if lv == 0 else [(-h + .034, R), (h - .034, R)]
    L.lathe([(-h + .006, r - .004), (-h - .003, .272), (-h - .002, .305), (-h + .012, .330)] + tread + [(h - .012, .330), (h + .002, .305), (h + .003, .272), (h - .004, r)], RUBBER, n)
    if lv == 0 or FINAL: L.lathe([(h + .0035, .284), (h + .0040, .2875), (h + .0035, .291)], IVORY, n, back=True)                                             # thin white line on the sidewall
    M.lathe([(h - .004, r), (h + .002, r - .006), (h - .003, r - .013), (h - .012, r - .017)], SILVER if lv == 0 or FINAL else BRONZE, n); W.lathe([(h - .012, r - .017), (h - .050, r - .024), (-h + .01, r - .030)], BRONZE, n); W.lathe([(h - .125, 0), (h - .125, r - .03)], BLACK, max(12, n // 2), back=True)
    if lv < 2:
        M.lathe([(h - .118, .080), (h - .100, .082), (h - .100, .186), (h - .118, .188)], STEEL, n, back=True); W.lathe([(h - .118, .072), (h - .084, .070), (h - .080, .060), (h - .080, 0)], DARK, 14)
        if lv == 0:
            for i in range(0 if LEAN else 20): a = 2 * np.pi * i / 20; o = ray(a) * (.115 + .020 * (i % 3)); k["wheel", "soft"].lathe([(h - .0992, .0052), (h - .0992, 0)], BLACK, 6, tuple(o), soft=2)
    def bar(a, rad, x, w, d): c = ray(a) * rad; p = np.cross(X, ray(a)); return [c - p * w + X * (x - d), c + p * w + X * (x - d), c + p * w + X * (x - .005), c + p * w * .55 + X * x, c - p * w * .55 + X * x, c - p * w + X * (x - .005)]
    for i in range(6):                                                         # six pairs of deep spokes
        m = 2 * np.pi * (i + .25) / 6
        for e in (-1, 1): s = [bar(m + e * .20, .036, h - .064, .012, .020), bar(m + e * .135, .095, h - .066, .0115, .020), bar(m + e * .130, .165, h - .046, .0105, .018), bar(m + e * .150, .236, h - .008, .0120, .020)]; W.skin(s if lv < 2 else [s[0], s[2], s[3]], BRONZE, False)
        if lv == 0: W.skin([bar(m, .150, h - .056, .024, .010), bar(m, .172, h - .050, .025, .010)], DEEPB)                                                  # web between a pair
    W.lathe([(h - .050, 0), (h - .051, .022), (h - .058, .030), (h - .066, .058), (h - .086, .062)], BRONZE, max(8, n // 2), back=True)
    M.lathe([(h - .030, 0), (h - .031, .013), (h - .050, .016)], CORAL, 6 if lv == 0 else 5, soft=2, back=True)                                         # centre lock
    return k
def caliper(front_, lv):
    q = Trim(); w = .62 if front_ else .48; ring = lambda a: [ray(a) * rr + X * xx for rr, xx in ((.126, H - .130), (.206, H - .130), (.212, H - .096), (.200, H - .072), (.132, H - .072))]; c = np.pi / 2 if front_ else -np.pi / 2; c = -c      # behind the front axle, ahead of the rear one
    return q.skin([ring(c + a) for a in np.linspace(-w, w, (6, 4, 3)[lv])], CORAL)
def spring(k, s, z, lv):                                                      # coil spring and damper above each wheel
    if lv: return
    t = np.linspace(0, 1, 24 if LEAN else 44); a = t * 2 * np.pi * 5; tube(k["body", "metal"], np.stack([s * (.594 + .032 * np.cos(a)), .46 + .22 * t, z + .032 * np.sin(a)], 1), .0065, AMBER, 5); tube(k["body", "metal"], [(s * .594, .42, z), (s * .594, .72, z)], .016, STEEL, 8)

# ================================================================ outside
def outside(lv, lights=True):
    k = Kit(); Q, S, M, G = k["body", "trim"], k["body", "soft"], k["body", "metal"], k["body", "glow"]; nx = (23, 15, 9)[lv]
    def ribbon(q, xs, y0, y1, z0, z1, c): q.skin([[(x, y0(x), z0(x)), (x, y1(x), z0(x)), (x, y1(x), z1(x)), (x, y0(x), z1(x))] for x in xs], c)
    # ---- splitter: thick board, raised lip, end plates, two stays
    lip = lambda x: front(x * .93, .3) + .078; back = lambda x: 1.815 if abs(x) > .46 else 1.70; xs = np.linspace(-.945, .945, nx); ribbon(Q, xs, lambda x: .100, lambda x: .121, lip, back, BLACK)
    if lv < 2: ribbon(Q, xs, lambda x: .121, lambda x: .127, lambda x: lip(x) + .001, lambda x: lip(x) - .008, TEAL)
    for s in (1, -1):
        e = s * .945; Q.skin([[(e - s * .010, .10, 1.815), (e - s * .010, .10, lip(.945) + .01), (e - s * .010, .245, lip(.945) - .06), (e - s * .010, .275, 1.835)], [(e, .10, 1.815), (e, .10, lip(.945) + .01), (e, .245, lip(.945) - .06), (e, .275, 1.835)]], BLACK)
        if lv < 2: tube(M, [(s * .33, .118, lip(.33) - .030), (s * .33, .238, front(.33, .24) - .004)], .0055, STEEL, 6)
        for i, y in enumerate((.300, .395) if lv < 2 else (.34,)):                                                                    # canards
            a0 = F.WIDE(1.42) + .118 - .02 * i; Q.skin([[(s * a0, y + yy - .012, z), (s * (a0 + w), y + yy + .008, z), (s * (a0 + w), y + yy + .030 * (w > .02), z), (s * a0, y + yy - .004, z)] for z, yy, w in ((1.950, -.030, .010), (1.895, .000, .045), (1.815, .045, .060))], BLACK)
        # ---- skirts: board, upright fin
        Q.skin([[(s * .70, .118, z), (s * o, .118, z), (s * (o + .004), .140, z), (s * (o - .055), .190, z), (s * .70, .190, z)] for z, o in ((.905, .945), (.60, .925), (-.55, .925), (-.83, .950))], BLACK)
        Q.skin([[(s * a, .138, .02), (s * a, .138, -.80), (s * a, .235, -.80), (s * a, .215, -.60), (s * a, .150, -.12)] for a in (.916, .927)], BLACK)
        # ---- mud flaps, tow hook, exhaust
        for z in (.968, -1.812): S.skin([[(s * .745, .085, z + d), (s * .955, .085, z + d), (s * .960, .335, z + d + .012), (s * .745, .335, z + d + .012)] for d in (-.003, .003)], CORAL)
        x = s * .150; n = (22, 14, 10)[lv]; M.lathe([(-1.90, .054), (-2.105, .058), (-2.108, .050)], STEEL, n, (x, .262, 0), "z", back=True); k["body", "soft"].lathe([(-2.108, .050), (-2.02, .047), (-2.02, 0)], BLACK, n, (x, .262, 0), "z", soft=2, back=True)
        if lv == 0: M.lathe([(-2.1085, .058), (-2.112, .054), (-2.108, .050)], BRONZE, n, (x, .262, 0), "z", back=True)
        for i in range(3 if lv < 2 else 0): Q.box((s * .905, .385 + .080 * i, .944 - .013 * i), (.10, .008, .055), SOOT)                      # blades behind the front wheel
        if lv < 2: Q.skin([[(s * a, y, z) for y, z in ((.545, -.955), (.545, -.990), (.655, -1.020), (.655, -.985))] for a in (.86, .90)], SOOT)
        # ---- rear bumper vent and mud guards
        for i in range(4 if lv == 0 else 2 if lv == 1 else 0): y = .395 + (.040 if lv == 0 else .08) * i; Q.box((s * .705, y, rear(.705, y, .018)), (.105, .006, .030), SOOT, (.35, 0))
    if lv < 2: Q.skin([[(x, .118, lip(.60) - .02), (x, .160, lip(.60) - .01), (x, .160, lip(.60) + .060), (x, .118, lip(.60) + .050)] for x in (.590, .612)], CORAL)                  # tow strap
    # ---- diffuser: ramp, fins, rain light
    Q.skin([[(x, .118, -1.50), (x, .134, -1.50), (x, .322, -2.045), (x, .306, -2.050)] for x in (-.60, .60)], BLACK)
    for x in np.linspace(-.57, .57, (9, 7, 5)[lv]): Q.skin([[(x + e, y, z) for y, z in ((.105, -1.62), (.105, -2.135), (.225, -2.150), (.315, -2.050), (.150, -1.62))] for e in (-.005, .005)], BLACK)
    Q.box((0, .345, rear(0, .345) - .004), (.090, .046, .030), SOOT); G.box((0, .345, rear(0, .345) - .021), (.070, .028, .006), RED)
    # ---- grille: dark core with fins, hexagonal mesh in front
    c = k["body", "metal"]; S.box((0, .345, front(0, .345, .150)), (1.0, .26, .010), BLACK); c.box((0, .325, front(0, .34, .120)), (.82, .175, .020), GREY)
    for i in range((9, 5, 0)[lv]): y = .245 + .020 * i * (1 if lv == 0 else 2); c.box((0, y, front(0, .34, .106)), (.82, .0045, .012), STEEL)
    if lv == 0:
        s = .0245 if LEAN else .0205; e = set(); hx = lambda i, j, a: (round(i * s * 1.5 + s * np.cos(a), 5), round((j + (i % 2) / 2) * s * 3 ** .5 + .345 + s * np.sin(a), 5))
        for i in range(-19, 20):
            for j in range(-5, 6):
                p = [hx(i, j, np.pi / 3 * t) for t in range(6)]
                if all(F.mouth(np.array(abs(a)), np.array(b)) < .004 for a, b in p): e |= {tuple(sorted((p[t], p[(t + 1) % 6]))) for t in range(6)}
        t = []
        for a, b in sorted(e): a, b = np.array(a), np.array(b); d = b - a; m = np.array([-d[1], d[0]]) / np.linalg.norm(d) * .0024; v = [np.array([*q, front(q[0], q[1], .040)]) for q in (a - m, b - m, b + m, a + m)]; t += [(v[0], v[1], v[2]), (v[0], v[2], v[3])]
        t = np.array(t); f = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 2] < 0; t[f] = t[f][:, ::-1]; Q.tri(t, GREY)
        for s2 in (1, -1):                                                     # small vanes in the brake ducts
            for i in range(3): x = s2 * (.648 + .034 * i); Q.skin([[(x + e + s2 * .16 * (y - .37), y, front(.7, y, .012 + d)) for e, d in ((-.003, 0), (.003, 0), (.003, .06), (-.003, .06))] for y in (.245, .485)], SOOT)
    else:
        for s2 in (1, -1) if FINAL and lv == 1 else ():
            for x in (.655, .705): Q.skin([[(s2 * (x + e + .16 * (y - .37)), y, front(.7, y, .012 + d)) for e, d in ((-.003, 0), (.003, 0), (.003, .06), (-.003, .06))] for y in (.245, .485)], SOOT)
        for y in np.linspace(.255, .435, (5, 3)[lv - 1]): w = .50 + .30 * (y - .345); ribbon(Q, np.linspace(-w, w, 7), lambda x: y - .004, lambda x: y + .004, lambda x: front(x, y, .040), lambda x: front(x, y, .058), GREY)
    for y in (.5745,): ribbon(M, np.linspace(-.365, .365, nx // 2 | 1), lambda x: y - .003, lambda x: y + .003, lambda x: front(x, y, .010), lambda x: front(x, y, .030), BRONZE)      # slim upper grille
    # ---- front lamps
    y0 = lambda x: .578 + .17 * (x - .615); hh = lambda x: .040 - .05 * (x - .615); n = (18, 12, 8)[lv]
    for s in (1, -1):
        pts = np.linspace(.422, .806, (7, 5, 3)[lv]); G.skin([[(s * x, y0(x) + hh(x) - .018, front(x, .58, .016)), (s * x, y0(x) + hh(x) - .009, front(x, .58, .020)), (s * x, y0(x) + hh(x) - .009, front(x, .58, .05)), (s * x, y0(x) + hh(x) - .018, front(x, .58, .05))] for x in pts], WHITE)      # daylight strip
        if lv < 2: G.skin([[(s * x, y0(x) - hh(x) + .004, front(x, .55, .012)), (s * x, y0(x) - hh(x) + .009, front(x, .55, .014)), (s * x, y0(x) - hh(x) + .009, front(x, .55, .04)), (s * x, y0(x) - hh(x) + .004, front(x, .55, .04))] for x in np.linspace(.62, .80, 4)], ORANGE)
        for i, (x, r) in enumerate(((.465, .031), (.560, .027), (.650, .024), (.735, .020))):
            z = front(x, .58, .052); y = y0(x) - .008; Q.lathe([(z - .02, r + .004), (z + .022, r + .003), (z + .026, r - .001), (z + .016, r - .004)], SOOT, n, (s * x, y, 0), "z")
            M.lathe([(z + .010, r - .003), (z + .020, r * .55), (z + .023, 0)], SILVER if i else AMBER, n, (s * x, y, 0), "z")
            if i == 0: G.lathe([(z + .0225, r - .002), (z + .0235, r - .008)], AMBER, n, (s * x, y, 0), "z")                                      # the heron's eye
            if lights: k["NODE_Beams", "glow"].lathe([(z + .024, r * .80), (z + .0265, 0)], WHITE if i else WARM, n, (s * x, y, 0), "z")
        for x, r in ((.130, .066), (.330, .066)):                              # rally lamps on the grille
            z = front(x, .40, -.012); y = .395; n2 = (24, 16, 10)[lv]; Q.lathe([(z - .060, r * .55), (z - .025, r + .001), (z + .012, r + .004), (z + .016, r), (z + .012, r - .005)], BLACK, n2, (s * x, y, 0), "z"); M.lathe([(z + .004, r - .005), (z - .008, r * .5), (z - .012, 0)], AMBER, n2, (s * x, y, 0), "z")
            G.lathe([(z + .011, r - .006), (z + .0125, r - .013)], ORANGE, n2, (s * x, y, 0), "z"); Q.box((s * x, y - r - .02, z - .02), (.014, .05, .014), BLACK)
            if lv == 0: [Q.skin([[(s * x + a, y + b, z + .013) for a, b in ((-w * .9, -.0022), (w * .9, -.0022), (w * .9, .0022), (-w * .9, .0022))], [(s * x + a, y + b, z + .016) for a, b in ((-w * .9, -.0018), (w * .9, -.0018), (w * .9, .0018), (-w * .9, .0018))]], BLACK) for w in (r,)]
            if lights: k["NODE_Beams", "glow"].lathe([(z + .006, r - .014), (z + .008, r * .4), (z + .009, 0)], WARM, n2, (s * x, y, 0), "z")
        # ---- rear lamps: four leaning blades, dim until switched on
        for i, x in enumerate((.735, .655, .575, .495)):
            for node, d, col, sh in (("body", 0, DIM, 1.), ("NODE_Tails", -.004, HOT if i == 0 else RED, .86)):
                if node == "body" or lights: k[node, "glow"].skin([[(s * (x + b * sh + .022 * (y - .755) / .035), y, rear(x, y, .010 + d + e)) for b, e in ((-.023, 0), (.023, 0), (.023, .02), (-.023, .02))] for y in (.755 - .031 * sh, .755 + .031 * sh)], col)
        if lights: k["NODE_Tails", "glow"].box((s * .705, .505, rear(.705, .505) - .004), (.085, .012, .012), RED)
        # ---- wing mounts, drawn on the lid
        t = k["trunk", "trim"]; prof = [(.945, -1.93), (.985, -2.10), (1.180, -2.145), (1.305, -2.105), (1.325, -2.00), (1.300, -1.965), (1.265, -2.055), (1.170, -2.075), (1.020, -2.01)]
        t.skin([[(s * .40 + e, y, z) for y, z in prof] for e in (-.007, .007)], BLACK)
        # ---- hood: outlet blades, pins
        g = k["hood", "trim"]
        for i in range((4, 3, 0)[lv]): z = 1.42 - .078 * i * (4 / 3 if lv == 1 else 1); g.box((s * .385, F.TOP(z) - .018, z + (.0)), (.128, .006, .050), SOOT, (-.42, 0))
        if lv == 0: k["hood", "metal"].lathe([(F.TOP(1.90) - .032, .020), (F.TOP(1.90) - .012, .020), (F.TOP(1.90) - .010, .012), (F.TOP(1.90) + .004, .010), (F.TOP(1.90) + .005, 0)], STEEL, 12, (s * .500, 0, 1.90), "y")
    for i in range((5, 3, 0)[lv]): z = 1.485 - .062 * i * (1 if lv == 0 else 2); k["hood", "trim"].box((0, F.TOP(z) + .008, z), (.330, .006, .046), SOOT, (-.42, 0))
    k["trunk", "glow"].skin([[(x, .750, rear(x, .755, .006)), (x, .760, rear(x, .755, .006)), (x, .760, rear(x, .755, .018)), (x, .750, rear(x, .755, .018))] for x in np.linspace(-.41, .41, 7)], RED)
    # ---- doors: handles, mirror glass
    for node, z in (("door_F", .085), ("door_R", -.800)):
        for s, n in ((1, "L"), (-1, "R")):
            y = .792 if node == "door_F" else .806; a, b = skin_x(y - .012, z - .09), skin_x(y + .012, z - .09); a2, b2 = skin_x(y - .012, z + .09), skin_x(y + .012, z + .09)
            k[node + n, "trim"].skin([[(s * (a + .006), y - .012, z - .09), (s * (b + .008), y + .012, z - .09), (s * (b - .010), y + .012, z - .09), (s * (a - .010), y - .012, z - .09)], [(s * (a2 + .006), y - .012, z + .09), (s * (b2 + .008), y + .012, z + .09), (s * (b2 - .010), y + .012, z + .09), (s * (a2 - .010), y - .012, z + .09)]], BLACK)
            if node == "door_F" and lv < 2: k[node + n, "metal"].skin([[(s * x, y, z) for x, y in ((.862, .925), (1.018, .934), (1.018, .986), (.862, .978))] for z in (.5475, .5505)], "#8fa3b3")
    # ---- glass and roof
    if lv < 2:
        for x0, x1 in ((.10, -.30), (.62, .16)):
            p = [(x0 + (x1 - x0) * t, skin_y(x0 + (x1 - x0) * t, z) + .007, z) for t, z in zip(np.linspace(0, 1, 7), np.linspace(.965, .905, 7))]; tube(Q, p, .0055, BLACK, 5)
        z = -.56; y = skin_y(0, z); Q.skin([[(0, y + .055, z - .055), (.004, y + .050, z - .060), (-.004, y + .050, z - .060)], [(0, y - .004, z + .090), (.018, y - .004, z - .070), (-.018, y - .004, z - .070)]], BLACK)
    return k

# ================================================================ cabin, right-hand drive
DX = -.36
def seat_shell(x, y, z):
    a = np.abs(x); u, v = (y - .335) * .951 - (z + .335) * .309, (y - .335) * .309 + (z + .335) * .951; w = np.interp(u, [-.1, .10, .40, .52, .60, .72], [.235, .245, .262, .240, .150, .135]); k = np.clip(a / .245, 0, 1) ** 3.2
    head = np.clip((u - .52) / .10, 0, 1); f = F.rmax(a - w, F.rmax(v - (.010 + .125 * k * (1 - head) * np.clip(1.15 - .5 * np.abs(u - .30) / .30, .3, 1.15) + .05 * head * np.clip(a / .14, 0, 1) ** 2), -(v + .050), .015), .030); f = F.rmax(f, np.maximum(u - .735, -.07 - u), .03)
    t = .385 + .10 * (z + .20) + .085 * k; g = F.rmax(F.rmax(a - .255, y - t, .025), .265 - y, .02); g = F.rmax(g, np.maximum(z - .165, -.375 - z), .04); return F.rmin(f, g, .03)
def seat_pad(x, y, z):
    a = np.abs(x); u, v = (y - .335) * .951 - (z + .335) * .309, (y - .335) * .309 + (z + .335) * .951; rib = .005 * np.abs(np.sin(u * 42)) ** .6
    f = F.rmax(F.rmax(a - .135, np.abs(v - .012) - .018 - rib, .016), np.abs(u - .30) - .185, .020); h = F.rmax(F.rmax(a - .095, np.abs(v - .020) - .022, .016), np.abs(u - .635) - .055, .02); rib2 = .005 * np.abs(np.sin(z * 42)) ** .6
    g = F.rmax(F.rmax(a - .140, np.abs(y - (.385 + .10 * (z + .20))) - .018 - rib2, .016), np.abs(z + .055) - .180, .02); return np.minimum(np.minimum(f, g), h)
def bench(x, y, z):
    a = np.abs(x); q = np.abs(a - .33); k = np.clip(q / .30, 0, 1) ** 2.5; g = F.rmax(F.rmax(a - .665, y - (.395 + .035 * k + .07 * (z + .70)), .03), .24 - y, .02); g = F.rmax(g, np.maximum(z + .470, -.950 - z), .05)
    u, v = (y - .37) * .93 - (z + .90) * .367, (y - .37) * .367 + (z + .90) * .93; f = F.rmax(F.rmax(a - .665, F.rmax(v - .030 - .045 * k, -(v + .06), .02), .03), np.maximum(u - .47, -.06 - u), .03); h = F.rmax(F.rmax(q - .115, np.abs(v - .0) - .040, .03), np.abs(u - .52) - .075, .03); return F.rmin(F.rmin(f, g, .03), h, .01)
def dash_form(x, y, z):
    a = np.abs(x); f = F.rmax(-(z - .415) + .28 * np.clip(.74 - y, 0, 1), y - (.838 + .030 * np.clip((z - .42) / .5, 0, 1)), .040); f = F.rmax(f, z - 1.00, .01); f = F.rmax(f, .485 + .30 * np.clip(z - .55, 0, 1) - y, .03); f = F.rmax(f, a - .715, .02)
    f = F.rmax(f, -F.rmax(F.rmax(.735 - y, y - .765, .008), F.rmax(z - .435, a - .70, .01), .008), .006)                                                            # shadow line across the dash
    b = F.rmax(F.rmax(np.abs(x - DX) - .185 + .5 * np.clip(y - .90, 0, 1), y - (.955 + .10 * np.clip(z - .40, 0, 1) - 1.1 * (x - DX) ** 2), .025), F.rmax(.330 - z + .0, z - .66 + 1.4 * np.clip(y - .84, 0, 1), .02), .02); b = F.rmax(b, .80 - y, .02); b = F.rmax(b, -F.rmax(F.rmax(np.abs(x - DX) - .160, np.abs(y - .880) - .062 + .8 * (x - DX) ** 2, .015), z - .405, .01), .008)      # instrument hood
    c = F.rmax(F.rmax(a - .150, np.abs(y - .70) - .115, .02), F.rmax(.375 - .10 * (y - .70) - z, z - .60, .02), .02); s = F.rmax(F.rmax(a - .118, np.abs(y - .745) - .056, .008), z - (.388 - .10 * (y - .70)), .004); return F.rmax(F.rmin(F.rmin(f, b, .02), F.rmax(c, -s, .005), .015), F.house(a, y, z) + .038, .01)

def dash_open(x, y, z): return F.rmax(dash_form(x, y, z), -F.rmax(F.rmax(np.abs(x - .385) - .188, np.abs(y - .6035) - .068, .01), z - .520, .01), .004)      # with a real glovebox

def cabin(lv, moving):
    """Seats, dash, floor and roof side. moving puts the storage lids on their own hinges."""
    k = Kit()
    if lv == 2 and FINAL: [k["cabin", "soft"].skin([[(s * x, y, z) for s in (-1, 1) for x, y in (((w, y0), (w, y1)) if s < 0 else ((w, y1), (w, y0)))] for z, w, y0, y1 in q], CABIN) for q in (((-1.05, .62, .24, .86), (.95, .66, .24, .80)), ((-.95, .50, .80, 1.05), (-.55, .47, .80, 1.20), (.15, .47, .80, 1.20), (.70, .52, .80, .92)))]      # keeps daylight out of the door gaps
    if lv == 2: return k
    C, S, M, G = k["cabin", "trim"], k["cabin", "soft"], k["cabin", "metal"], k["cabin", "glow"]; n = (12, 8)[lv]
    # floor, tunnel, firewall, rear shelf
    S.skin([[(-.735, .205, z), (.735, .205, z), (.735, .228, z), (-.735, .228, z)] for z in (-1.00, .82)], CARPET); S.skin([[(x, .205, .80), (x, .232, .80), (x, .440, 1.000), (x, .440, 1.012)] for x in (-.735, .735)], CARPET); S.skin([[(x, .43, .992), (x, .43, 1.010), (x, .795, 1.010), (x, .795, .992)] for x in (-.70, .70)], CARPET)
    S.skin([[(-.135, .22, z), (.135, .22, z), (.105, y, z), (-.105, y, z)] for z, y in ((-1.0, .37), (-.30, .37), (.30, .385), (.62, .42), (.95, .47))], CARPET)
    S.skin([[(x, y, z) for y, z in ((.80, -1.075), (.872, -1.12), (.862, -1.70), (.845, -1.82), (.830, -1.80), (.785, -1.13))] for x in (-.58, .58)], CABIN)
    for s in (1, -1):
        S.skin([[(s * a, y, z) for a, y in ((.725, .200), (.800, .200), (.800, .222), (.725, .238))] for z in (-.92, 1.0)], CABIN)            # sill
        S.skin([[(s * a, y, z) for a, z in ((.56, z0), (o, z0), (o, z0 - .05), (.56, z0 - .22))] for y, z0, o in ((.215, -.800, .745), (.52, -.830, .745), (.76, -1.000, .715), (.86, -1.090, .665))], CABIN)      # trim beside the rear seat
        xb = [(.235, .690, .745), (.55, .690, .745), (.86, .650, .700), (1.255, .495, .540)]; S.skin([[(s * i, y, -.045), (s * o, y, -.045), (s * o, y, -.145), (s * i, y, -.145)] for y, i, o in xb], CABIN)      # pillar between the doors
    # seats
    for x, m in ((DX, 0), (-DX, 0)):
        a, b = Trim(), Trim(); form_part(a, seat_shell, (-.30, .20, -.62), (.30, 1.12, .22), .0115, (1500, 520)[lv], FABRIC, (.003, .012)[lv]); form_part(b, seat_pad, (-.18, .33, -.62), (.18, 1.10, .17), .0070, (900, 260)[lv], TEAL, (.003, .012)[lv]); S.join(a, (x, 0, 0)); S.join(b, (x, 0, 0))
        C.box((x, .236, -.10), (.40, .030, .44), BLACK)
        if lv == 0:
            for e in (-.075, .075): S.skin([[(x + e - .022, y, z), (x + e + .022, y, z), (x + e + .022, y - .003, z - .003), (x + e - .022, y - .003, z - .003)] for y, z in ((.905, -.515), (.885, -.470), (.78, -.427), (.62, -.372), (.50, -.325), (.435, -.24))], CORAL)
            M.lathe([(-.236, .034), (-.222, .030), (-.220, 0)], STEEL, 12, (x, .432, 0), "z")
    a = Trim(); form_part(a, bench, (-.70, .20, -1.20), (.70, .96, -.42), .0140, (1300, 420)[lv], FABRIC, (.003, .012)[lv]); S.join(a)
    # half cage: hoop, brace, stays
    if lv == 0 or FINAL:
        cn = 9 if lv == 0 else 5; hoop = bend([(-.700, .235, -.40), (-.700, .70, -.40), (-.612, 1.00, -.405), (-.485, 1.215, -.41), (0, 1.262, -.41), (.485, 1.215, -.41), (.612, 1.00, -.405), (.700, .70, -.40), (.700, .235, -.40)], 5 if lv == 0 else 2); tube(C, hoop, .019, IVORY, cn)
        cn -= cn > 5; tube(C, [(-.690, .74, -.40), (.690, .74, -.40)], .016, IVORY, cn); tube(C, [(.660, .30, -.40), (-.535, 1.14, -.408)], .016, IVORY, cn); [tube(C, [(s * .47, 1.205, -.41), (s * .53, .90, -1.16)], .016, IVORY, cn) for s in (1, -1)]
    # dash
    form_part(S, dash_open if moving else dash_form, (-.76, .42, .28), (.76, 1.0, 1.04), .0085, (4200, 1300)[lv], CABIN, (.0016, .006)[lv])
    # instruments: faces, rings, ticks, needles
    for x, node in ((DX + .078, "NODE_Speed"), (DX - .078, "NODE_Tach")):       # speed on the driver's left
        S.lathe([(.4042, 0), (.4042, .056)], BLACK, 28, (x, .882, 0), "z"); M.lathe([(.4040, .056), (.3990, .058), (.3990, .061), (.4060, .063)], BRONZE, (28, 16)[lv], (x, .882, 0), "z")
        t = np.linspace(-.66, 3.80, (17, 9)[lv]); big = 4 if lv == 0 else 2
        for i, a in enumerate(t):
            w = .0017 if i % big == 0 else .0009; r0 = .040 if i % big == 0 else .046; c, s = np.cos(a), np.sin(a); p = lambda r, e: (x + c * r - s * e, .882 + s * r + c * e, .4033); hot = node == "NODE_Tach" and i >= len(t) * .8; G.tri([[p(r0, -w), p(.053, w), p(.053, -w)], [p(r0, -w), p(r0, w), p(.053, w)]], HOT if hot else CYAN if i % big == 0 else "#cfe6e6")
        q = k[node, "glow"]; q.tri([[(x - .012, .8785, .4010), (x - .012, .8855, .4010), (x + .049, .8822, .4010)], [(x - .012, .8785, .4010), (x + .049, .8822, .4010), (x + .049, .8818, .4010)]], CORAL); k["cabin", "trim"].lathe([(.3985, 0), (.3985, .008), (.4030, .009)], SOOT, 10, (x, .882, 0), "z")
    G.box((DX, .845, .4025), (.040, .020, .002), "#0f3a3d"); [G.box((DX - .013 + .0065 * i, .845, .4010), (.004, .004 + .0022 * i, .001), CYAN) for i in range(5 if lv == 0 else 0)]
    # middle screen: a moon over water, vents, switches
    zc = lambda y: .3835 - .10 * (y - .70); y = .745; G.skin([[(-.112, y - .050, zc(y - .05)), (.112, y - .050, zc(y - .05)), (.112, y + .050, zc(y + .05)), (-.112, y + .050, zc(y + .05))], [(-.112, y - .050, zc(y - .05) + .004), (.112, y - .050, zc(y - .05) + .004), (.112, y + .050, zc(y + .05) + .004), (-.112, y + .050, zc(y + .05) + .004)]], "#072a33")
    G.lathe([(zc(.76) - .001, 0), (zc(.76) - .001, .026)], AMBER, (20, 12)[lv], (.045, .757, 0), "z")
    for i in range(4 if lv == 0 else 2): yy = .705 + .009 * i; G.tri([[(-.10, yy, zc(yy) - .001), (.105 - .03 * i, yy + .002, zc(yy) - .001), (.10 - .02 * i, yy - .002, zc(yy) - .001)]], CYAN if i % 2 else TEAL); G.tri([[(-.10, yy, zc(yy) - .001), (.10 - .02 * i, yy - .002, zc(yy) - .001), (.105 - .03 * i, yy + .002, zc(yy) - .001)]], CYAN if i % 2 else TEAL)
    for x in (-.655, -.150 - .035, .150 + .035, .655):
        if abs(x) > .5 or lv == 0: C.lathe([(.424, .040), (.400, .042), (.398, .036), (.412, .034), (.412, 0)], SOOT, (20, 12)[lv], (x, .795, 0), "z", back=True); M.lathe([(.3985, .042), (.3965, .040), (.3975, .036)], BRONZE, (20, 12)[lv], (x, .795, 0), "z", back=True)
    for i in range(5 if lv == 0 else 0): x = -.080 + .040 * i; M.lathe([(zc(.655) + .004, .009), (zc(.655) - .003, .009), (zc(.655) - .004, .004), (zc(.655) - .022, .0035), (zc(.655) - .023, 0)], STEEL if i != 2 else CORAL, 8, (x, .655, 0), "z", back=True)
    for i in range(3 if lv == 0 else 0): C.lathe([(zc(.615) + .004, .016), (zc(.615) - .012, .014), (zc(.615) - .013, 0)], GREY, 14, (-.06 + .06 * i, .612, 0), "z", back=True)
    # shifter console, hand brake lever
    S.skin([[(-.100, .37, z), (.100, .37, z), (.092, y, z), (-.092, y, z)] for z, y in ((-.02, .455), (.10, .462), (.34, .470), (.50, .560), (.56, .60))], CABIN); C.lathe([(.462, .052), (.480, .044), (.498, .022), (.500, 0)], BLACK, n, (0, 0, .235), "y")
    if lv == 0: tube(M, bend([(-.066, .46, .115), (-.066, .56, .10), (-.066, .68, .055)], 4), .008, STEEL, 7); tube(C, [(-.066, .66, .064), (-.066, .76, .018)], .014, CORAL, 9)
    q = k["NODE_Shifter", "metal"]; tube(q, [(0, .465, .235), (0, .575, .222)], .0065, STEEL, 8); k["NODE_Shifter", "trim"].lathe([(.566, .008), (.574, .018), (.592, .0255), (.608, .024), (.620, .014), (.623, 0)], AMBER, (16, 10)[lv], (0, 0, .220), "y")
    # pedals, hung from above
    for node, x, w in (("NODE_Clutch", DX + .145, .060), ("NODE_Brake", DX + .012, .072), ("NODE_Throttle", DX - .125, .050)):
        q = k[node, "metal"]; tube(q, [(x, .565, .700), (x, .470, .668), (x, .395, .640)], .008, STEEL, 6); h2 = .085 if node != "NODE_Throttle" else .150; q.skin([[(x - w / 2, .380 + a * .95, .632 + a * .31 - b) for a, b in ((-h2 / 2, 0), (h2 / 2, 0), (h2 / 2, .008), (-h2 / 2, .008))], [(x + w / 2, .380 + a * .95, .632 + a * .31 - b) for a, b in ((-h2 / 2, 0), (h2 / 2, 0), (h2 / 2, .008), (-h2 / 2, .008))]], SILVER)
        if lv == 0: [k[node, "soft"].box((x, .380 + e * .95, .632 + e * .31 - .010), (w * .75, .007, .004), BLACK, (3.0, 0)) for e in np.linspace(-h2 * .33, h2 * .33, 3)]
    # glovebox on the passenger's side, armrest between the seats
    g = "NODE_Glovebox" if moving else "cabin"; bevel(k[g, "soft"], (.385, .605, .402 + .0), (.400, .150, .022), FABRIC, .008); k[g, "metal"].box((.385, .655, .388), (.075, .012, .008), BRONZE)
    a = "NODE_Armrest" if moving else "cabin"; bevel(k[a, "soft"], (0, .512, -.170), (.170, .034, .300), TEAL, .012)
    if moving:                                                                 # what the lids reveal
        G.box((.385, .664, .455), (.14, .005, .020), WARM); C.box((.325, .580, .485), (.13, .080, .035), IVORY); C.box((.460, .562, .470), (.10, .045, .050), CORAL)
        for x0, x1, z0, z1 in ((-.092, -.080, -.32, -.02), (.080, .092, -.32, -.02), (-.08, .08, -.32, -.310), (-.08, .08, -.03, -.02)): S.box(((x0 + x1) / 2, .432, (z0 + z1) / 2), (x1 - x0, .122, z1 - z0), CABIN)
        S.box((0, .385, -.17), (.16, .01, .28), CARPET); C.lathe([(.39, .034), (.470, .034), (.474, .028), (.474, 0)], TEAL, n, (0, 0, -.10), "y"); M.box((0, .405, -.225), (.10, .025, .07), BRONZE)
    else: S.box((0, .43, -.17), (.150, .13, .28), CABIN)
    # steering wheel in its own space: Y runs up the column to the driver, X points to the driver's right
    W, B, E = k["NODE_SteeringWheel", "soft"], k["NODE_SteeringWheel", "metal"], k["NODE_SteeringWheel", "trim"]; m = (28 if LEAN else 40, 16)[lv]; t = (8 if LEAN else 10, 5)[lv]; a = np.linspace(0, 2 * np.pi, m + 1); b = np.linspace(0, 2 * np.pi, t + 1); ring = lambda A, r: np.stack([np.cos(A) * (.171 + r * np.cos(b)), r * 1.1 * np.sin(b), np.sin(A) * (.171 + r * np.cos(b))], 1); nr = lambda A: np.stack([np.cos(A) * np.cos(b), np.sin(b), np.sin(A) * np.cos(b)], 1)
    for i in range(m):
        p, q2, u, v = ring(a[i], .0155), ring(a[i + 1], .0155), nr(a[i]), nr(a[i + 1]); mid = (a[i] + a[i + 1]) / 2; top = abs((mid - 1.5 * np.pi + np.pi) % (2 * np.pi) - np.pi) < (.09 if m == 40 else .125)
        W.tri(np.concatenate([np.stack([p[:-1], p[1:], q2[1:]], 1), np.stack([p[:-1], q2[1:], q2[:-1]], 1)]), CORAL if top else "#20242b", np.concatenate([np.stack([u[:-1], u[1:], v[1:]], 1), np.stack([u[:-1], v[1:], v[:-1]], 1)]))
    for ang in (0, 180, 90): c, s = np.cos(np.radians(ang)), np.sin(np.radians(ang)); sp = lambda r, w, y: [(c * r - s * w, y, s * r + c * w), (c * r + s * w, y, s * r - c * w), (c * r + s * w, y - .005, s * r - c * w), (c * r - s * w, y - .005, s * r + c * w)]; B.skin([sp(.035, .022, -.022), sp(.10, .015, -.012), sp(.164, .019, -.001)], BRONZE)
    E.lathe([(-.060, .030), (-.030, .046), (-.012, .046), (-.006, .040), (-.005, .026)], SOOT, (22, 12)[lv], (0, 0, 0), "y"); k["NODE_SteeringWheel", "glow"].lathe([(-.0045, .026), (-.0035, 0)], AMBER, (18, 10)[lv], (0, 0, 0), "y"); E.lathe([(-.16, .024), (-.060, .026)], SOOT, 10, (0, 0, 0), "y")
    # door cards: rest, handle, speaker
    for node, z0, z1 in (("door_F", .70, .02), ("door_R", -.18, -.72)):
        for s, side in ((1, "L"), (-1, "R")):
            zs = np.linspace(z0, z1, 4); at = lambda y, z: skin_x(y, z) - .032; q = k[node + side, "soft"]; q.skin([[(s * (at(.60, z) + .004), .575, z), (s * (at(.60, z) - .050), .590, z), (s * (at(.60, z) - .055), .632, z), (s * (at(.60, z) + .004), .640, z)] for z in zs], TEAL)
            zz = z0 - .10; k[node + side, "metal"].box((s * (at(.70, zz) - .008), .700, zz), (.012, .020, .095), BRONZE)
            if lv == 0: k[node + side, "trim"].lathe([(s * (at(.38, z0 - .16) + .002), .078), (s * (at(.38, z0 - .16) - .010), .074), (s * (at(.38, z0 - .16) - .006), .040), (s * (at(.38, z0 - .16) - .012), 0)], SOOT, 18, (0, .38, z0 - .16), "x", back=s > 0); tube(k[node + side, "soft"], bend([(s * (at(.70, z1 + .06)), .70, z1 + .06), (s * (at(.70, z1 + .1) - .035), .69, z1 + .13), (s * at(.70, z1 + .20), .70, z1 + .20)], 4), .008, CORAL, 6)
    return k

# ================================================================ engine bay and trunk
def bay(lv):
    k = Kit()
    if lv == 2: return k
    far = LEAN and lv == 1                                                    # small lines and hoses are gone by the time you stand this far away
    C, S, M = k["bay", "trim"], k["bay", "soft"], k["bay", "metal"]; n = (18, 10)[lv]
    S.skin([[(x, y, z) for y, z in ((.235, 1.02), (.255, 1.02), (.300, 2.04), (.280, 2.04))] for x in (-.50, .50)], BLACK); S.skin([[(x, .24, z) for z in (2.005, 2.020)] + [(x, .640, z) for z in (2.005, 1.990)] for x in (-.60, .60)], BLACK)      # tray, front wall
    S.skin([[(x, .235, z), (x, .785, z)] + [(x, .785, z + .006), (x, .235, z + .006)] for z in (1.020,) for x in (-.70, .70)], CARPET)
    for s in (1, -1):
        a = np.linspace(np.pi * .02, np.pi * .98, (11, 7)[lv]); arc = [(R + .384 * np.sin(t), AXF - .384 * np.cos(t)) for t in a]; arc = [(max(y, .28), z) for y, z in arc]                                                         # wheel housing, seen from inside
        S.skin([[(s * .505, y, z), (s * .730, y, z), (s * .730, y - .008, z), (s * .505, y - .008, z)] for y, z in arc], DARK); f = [(s * .505, y, z) for y, z in arc] ; c = (s * .505, .28, AXF); t = np.array([[f[i], f[i + 1], c] for i in range(len(f) - 1)]); g = np.cross(t[0, 1] - t[0, 0], t[0, 2] - t[0, 0])[0] * -s; S.tri(t if g > 0 else t[:, ::-1], DARK)
        S.skin([[(s * .58, y - .03, z), (s * o, y - .015, z), (s * o, y - .035, z), (s * .58, y - .05, z)] for z, y, o in ((1.04, .755, .71), (1.42, .722, .71), (1.80, .655, .68), (1.95, .615, .62))], DARK)                                       # rail under the fender
        C.lathe([(.60, .070), (.700, .060), (.706, .050), (.706, 0)], SOOT, n, (s * .440, 0, 1.36), "y"); M.lathe([(.706, .034), (.713, .030), (.713, .013), (.721, .011), (.721, 0)], BRONZE, n, (s * .440, 0, 1.36), "y")      # strut top
    tube(M, [(-.44, .714, 1.36), (-.34, .728, 1.352), (.34, .728, 1.352), (.44, .714, 1.36)], .012, BRONZE, 9)
    # engine: block, teal cam cover, coils
    C.box((0, .420, 1.43), (.30, .26, .52), DARK); bevel(M, (0, .575, 1.43), (.33, .06, .54), GREY, .012); zz = np.linspace(1.17, 1.69, 5)
    cover = [(-.135, .600), (.135, .600), (.125, .655), (.075, .672), (-.075, .672), (-.125, .655)]; C.skin([[(x * w, y, z) for x, y in cover] for z, w in ((1.175, .92), (1.19, 1), (1.67, 1), (1.685, .92))], TEAL)
    for z in np.linspace(1.24, 1.62, 4):
        C.box((0, .679, z), (.055, .018, .070), BLACK)
        if lv == 0: tube(S, bend([(0, .690, z), (.05, .705, z + .01), (.110, .690, z + .03), (.135, .640, z + .04)], 3), .006, CORAL, 5)
    for x in (-.105, .105) if lv == 0 else (): [C.box((x, .668, z), (.020, .012, .46), DTEAL) for z in (1.43,)]
    M.lathe([(.690, .022), (.704, .022), (.706, 0)], BRONZE, 10, (-.070, 0, 1.22), "y")
    # left: intake with runners. right: exhaust and turbo
    tube(M, [(.300, .610, 1.18), (.300, .620, 1.30), (.300, .620, 1.56), (.300, .605, 1.70)], [.050, .062, .060, .044], SILVER, n)
    for z in np.linspace(1.24, 1.62, 4): tube(M, bend([(.150, .555, z), (.215, .575, z), (.270, .600, z)], 3), .021, SILVER, (9, 6)[lv]); tube(M, bend([(-.150, .530, z), (-.215, .530, z + .01), (-.265, .490, 1.50 + (z - 1.43) * .3)], 3), .020, DEEPB, (9, 6)[lv])
    M.lathe([(-.390, .030), (-.375, .070), (-.345, .082), (-.320, .072), (-.310, .040), (-.285, .040)], SILVER, n, (0, .520, 1.56), "x"); M.lathe([(-.285, .040), (-.270, .072), (-.235, .080), (-.215, .060)], BRONZE, n, (0, .520, 1.56), "x"); C.lathe([(-.391, .030), (-.375, .022), (-.375, 0)], BLACK, n, (0, .520, 1.56), "x", back=True)
    tube(M, bend([(-.345, .600, 1.56), (-.345, .625, 1.66), (-.330, .560, 1.84), (-.290, .470, 1.955)], 5), .031, STEEL, (12, 8)[lv]); tube(M, bend([(.300, .600, 1.70), (.310, .590, 1.79), (.320, .520, 1.89), (.300, .460, 1.955)], 5), .031, STEEL, (12, 8)[lv])
    S.lathe([(-.500, 0), (-.500, .062), (-.440, .070), (-.410, .050)], CORAL, n, (0, .520, 1.56), "x")
    # radiator, fans, tank, battery, brake booster
    C.box((0, .470, 1.975), (.86, .33, .045), SOOT, (-.25, 0)); [M.box((0, .345 + .032 * i, 1.948 - .0), (.80, .006, .010), GREY) for i in range((9, 0 if far else 4)[lv])]
    for x in () if far else (-.19, .19): C.lathe([(1.945, .135), (1.915, .140), (1.912, .128), (1.935, .124)], BLACK, (24, 12)[lv], (x, .470, 0), "z", back=True); C.lathe([(1.915, .030), (1.905, .028), (1.904, 0)], DARK, 12, (x, .470, 0), "z", back=True); [C.skin([[(x + np.cos(t + e) * r, .470 + np.sin(t + e) * r, 1.918 + d) for e, d in ((0, 0), (.20, .010), (.20, .012), (0, .002))] for r in (.026, .122)], DARK) for t in np.linspace(0, 2 * np.pi, (7, 5)[lv], endpoint=False)]
    C.box((.400, .565, 1.135), (.20, .165, .160), SOOT); C.box((.400, .652, 1.135), (.205, .012, .165), CORAL); [M.lathe([(.655, .011), (.674, .010), (.674, 0)], STEEL, 8, (.400 + e, 0, 1.10), "y") for e in (-.065, .065)]
    M.lathe([(1.020, .100), (1.045, .108), (1.075, .100), (1.090, .045), (1.130, .030), (1.180, .028), (1.180, 0)], DARK, n, (-.370, .600, 0), "z"); S.box((-.370, .665, 1.150), (.055, .055, .090), "#d8d3c2")
    S.lathe([(.54, .050), (.640, .052), (.650, .040), (.658, .020), (.665, .020), (.666, 0)], "#cfd6d2", n, (.415, 0, 1.80), "y"); _ = far or (tube(S, bend([(-.10, .600, 1.70), (-.12, .610, 1.80), (-.10, .580, 1.90)], 4), .021, BLACK, 9), tube(S, bend([(.36, .60, 1.80), (.22, .590, 1.82), (.10, .565, 1.90)], 4), .011, BLACK, 6))
    return k
def cargo(lv):
    k = Kit()
    if lv == 2: return k
    C, S, M = k["cargo", "trim"], k["cargo", "soft"], k["cargo", "metal"]; n = (20, 12)[lv]
    S.skin([[(x, y, z) for y, z in ((.405, -1.09), (.420, -1.09), (.420, -2.03), (.405, -2.03))] for x in (-.56, .56)], CARPET); S.skin([[(x, .40, -1.085), (x, .40, -1.10), (x, .80, -1.135), (x, .80, -1.12)] for x in (-.60, .60)], CARPET); S.skin([[(x, .40, -2.020), (x, .40, -2.032), (x, .640, -2.055), (x, .640, -2.043)] for x in (-.62, .62)], CARPET)
    for s in (1, -1):
        S.skin([[(s * a, y, z) for a, y in ((.560, .40), (.575, .40), (.650, .80), (.635, .80))] for z in (-1.10, -2.04)], CARPET); C.box((s * .30, .424, -1.56), (.016, .008, .86), BRONZE)
    for i in range(7 if lv == 0 else 0): S.box((0, .422, -1.18 - .12 * i), (.54, .006, .014), DARK)
    # spare wheel, tool case, helmet bag
    S.lathe([(.425, .30), (.440, .325), (.510, .325), (.525, .30), (.525, .19)], RUBBER, n, (.12, 0, -1.60), "y"); M.lathe([(.505, .19), (.500, .15), (.480, .12), (.480, 0)], BRONZE, n, (.12, 0, -1.60), "y"); M.lathe([(.480, .030), (.530, .026), (.532, 0)], STEEL, 10, (.12, 0, -1.60), "y")
    bevel(C, (-.375, .500, -1.42), (.26, .15, .42), TEAL, .02); [M.box((-.375 + e, .575, -1.42), (.030, .010, .43), BRONZE) for e in (-.075, .075)]; tube(C, bend([(-.43, .578, -1.42), (-.42, .605, -1.42), (-.33, .605, -1.42), (-.32, .578, -1.42)], 3), .008, BLACK, 6)
    return k
