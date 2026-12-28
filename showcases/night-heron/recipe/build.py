"""Game version of V2: reduced shell, glowing lamps as their own mesh, steering pivots, 9 draw calls."""
import sys, os, subprocess, math, json
sys.dont_write_bytecode = True; HERE = os.path.dirname(os.path.abspath(__file__)); ART = HERE + "/../../../skills/xr-art/"; sys.path[:0] = [HERE, ART + "build-xr-hero-assets/scripts", ART + "wrap-xr-liveries/scripts"]
import numpy as np, cv2
import shape as K
from glb import Glb
import wrap
O = HERE + "/out"; AXF, AXR, R, TRACK = K.AXF, K.AXR, K.R, K.TRACK
lin = lambda h: [(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))]
BLACK, SOOT, RUBBER, DARK, STEEL, BRONZE, DEEPB, CALI = "#0c0d11", "#15171c", "#191a1f", "#2a2d35", "#9298a1", "#b98d55", "#6e5233", "#e8573a"
WHITE, WARM, RED, HOT, ORANGE = "#f4fbff", "#ffb546", "#e0182a", "#ff5a50", "#ff9a2e"

def clip(V, N, T, g):
    """The part of a mesh where g >= 0, cut exactly along g = 0 with shared corners."""
    n = (g[T] >= 0).sum(1); keep = [T[n == 3]]; V, N = [V], [N]; m = len(V[0]); E = {}; mixed = T[(n == 1) | (n == 2)]; q = g[mixed] >= 0; lone = np.where(q.sum(1) == 1, q.argmax(1), (~q).argmax(1)); a, b, c = (mixed[np.arange(len(mixed)), (lone + o) % 3] for o in range(3))
    e = np.concatenate([np.stack([a, b], 1), np.stack([a, c], 1)]); u, back = np.unique(np.sort(e, 1), axis=0, return_inverse=True); t = (g[u[:, 0]] / (g[u[:, 0]] - g[u[:, 1]]))[:, None]; V.append(V[0][u[:, 0]] * (1 - t) + V[0][u[:, 1]] * t); w = N[0][u[:, 0]] * (1 - t) + N[0][u[:, 1]] * t; N.append(w / np.linalg.norm(w, axis=1, keepdims=True))
    back = back.reshape(-1) + m; ab, ac = back[:len(a)], back[len(a):]; one = q.sum(1) == 1; keep += [np.stack([a, ab, ac], 1)[one], np.stack([ab, b, c], 1)[~one], np.stack([ab, c, ac], 1)[~one]]; return np.vstack(V), np.vstack(N), np.concatenate(keep)

def simplify(n, V, N, T, tris, err=.004):
    d = f"{O}/tmp"; os.makedirs(d, exist_ok=True); v, T = np.unique(T, return_inverse=True); V, N, T = V[v], N[v], T.reshape(-1, 3); V.astype("f4").tofile(d + "/p.bin"); N.astype("f4").tofile(d + "/n.bin"); T.astype("u4").tofile(d + "/i.bin"); print(n, subprocess.run(["node", HERE + "/simplify.mjs", d, str(tris), str(err)], capture_output=True, text=True, check=True).stdout.strip())
    I = np.fromfile(d + "/o.bin", np.uint32); u, t = np.unique(I, return_inverse=True); return V[u], N[u], t.reshape(-1, 3)
def get(n): q = np.load(f"{O}/{n}.npz"); return q["V"].astype(float), q["N"].astype(float), q["T"].astype(np.int64), q["D"].astype(float)

class Trim:
    def __init__(s): s.P, s.N, s.C = [], [], []
    def tri(s, p, c, n=None):
        p = np.asarray(p, float); f = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); l = np.linalg.norm(f, axis=1); ok = l > 1e-10; p, f = p[ok], f[ok] / l[ok, None]
        s.P.append(p.reshape(-1, 3)); s.N.append(np.repeat(f, 3, 0) if n is None else np.asarray(n, float)[ok].reshape(-1, 3)); s.C.append(np.tile(lin(c), (len(p) * 3, 1))); return s
    def skin(s, rings, c, caps=True):                                       # tube through equal rings, flat faces
        rings = [np.asarray(r, float) for r in rings]; t = []
        for a, b in zip(rings, rings[1:]): a2, b2 = np.roll(a, -1, 0), np.roll(b, -1, 0); q = np.concatenate([np.stack([a, a2, b2], 1), np.stack([a, b2, b], 1)]); m = (a.mean(0) + b.mean(0)) / 2; f = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); t.append(q[:, ::-1] if (f * (q.mean(1) - m)).sum() < 0 else q)
        if caps:
            for r, o in ((rings[0], rings[1]), (rings[-1], rings[-2])): m = r.mean(0); q = np.stack([r, np.roll(r, -1, 0), np.tile(m, (len(r), 1))], 1); f = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]).sum(0); t.append(q[:, ::-1] if f @ (m - o.mean(0)) < 0 else q)
        return s.tri(np.concatenate(t), c)
    def box(s, at, size, c, shear=(0, 0)):                                   # shear: y and x shift per metre of z
        x, y, z = np.array(size) / 2; q = [(-x, -y), (x, -y), (x, y), (-x, y)]; return s.skin([[(at[0] + a + shear[1] * k, at[1] + b + shear[0] * k, at[2] + k) for a, b in q] for k in (-z, z)], c)
    def lathe(s, prof, c, n=24, o=(0, 0, 0), axis="x", soft=.75):            # prof: (along, radius)
        prof = np.array(prof, float); a = np.linspace(0, 2 * np.pi, n + 1); d = np.diff(prof, axis=0); m = np.stack([-d[:, 1], d[:, 0]], 1); m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-12
        def pt(h, r): z = np.zeros_like(a) + h; q = [z, np.cos(a) * r, np.sin(a) * r]; return np.stack(q if axis == "x" else [q[1], q[2], q[0]], 1)
        def nor(k, e):
            v = m[k].copy(); i = k - 1 if e == 0 else k + 1
            if 0 <= i < len(m) and m[i] @ m[k] > soft: v = v + m[i]; v /= np.linalg.norm(v)
            return pt(v[0], v[1])
        for k in range(len(d)):
            p, q, u, w = pt(*prof[k]) + o, pt(*prof[k + 1]) + o, nor(k, 0), nor(k, 1); t = np.concatenate([np.stack([p[:-1], q[:-1], q[1:]], 1), np.stack([p[:-1], q[1:], p[1:]], 1)]); g = np.concatenate([np.stack([u[:-1], w[:-1], w[1:]], 1), np.stack([u[:-1], w[1:], u[1:]], 1)])
            f = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); l = np.linalg.norm(f, axis=1) > 1e-10; t, g, f = t[l], g[l], f[l]; fl = (f * g.sum(1)).sum(1) < 0; t[fl], g[fl] = t[fl][:, ::-1], g[fl][:, ::-1]; s.tri(t, c, g)
        return s
    def join(s, o, move=(0, 0, 0), flip=False):
        for P, N, C in zip(o.P, o.N, o.C):
            k = np.array([-1, 1, 1]) if flip else np.ones(3); P, N = P * k + move, N * k
            if flip: P, N, C = (q.reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3) for q in (P, N, C))
            s.P.append(P); s.N.append(N); s.C.append(C)
        return s
    def out(s, shade=None):
        P, N, C = (np.concatenate(q) for q in (s.P, s.N, s.C)); C = C * shade(P, N)[:, None] if shade else C
        k = np.round(np.hstack([P, N, C]), 4); _, i, t = np.unique(k, axis=0, return_index=True, return_inverse=True); return P[i], N[i], np.hstack([C[i], np.ones((len(i), 1))]), t.reshape(-1, 3)

# ---------------------------------------------------------------- wheel: deep five-pair spokes. Outside towards +X
W = Trim(); h = .1225; r = .238
W.lathe([(-h + .006, r - .004), (-h - .003, .262), (-h - .002, .295), (-h + .012, .320), (-h + .034, R), (h - .034, R), (h - .012, .320), (h + .002, .295), (h + .003, .262), (h - .004, r)], RUBBER, 32)
W.lathe([(h - .004, r), (h + .001, r - .006), (h - .004, r - .014), (h - .020, r - .020), (h - .055, r - .026), (-h + .01, r - .030)], BRONZE, 32)
W.lathe([(h - .098, 0), (h - .098, r - .03)], BLACK, 20)
W.lathe([(h - .100, .070), (h - .086, .072), (h - .086, .172), (h - .100, .174)], STEEL, 28)
W.lathe([(h - .100, .062), (h - .070, .060), (h - .066, .052)], DARK, 14)
X = np.array([1., 0, 0]); ray = lambda a: np.array([0, np.cos(a), np.sin(a)])
def bar(a, rad, x, w, d): c = ray(a) * rad; p = np.cross(X, ray(a)); return [c - p * w + X * (x - d), c + p * w + X * (x - d), c + p * w + X * (x - .004), c + p * w * .55 + X * x, c - p * w * .55 + X * x, c - p * w + X * (x - .004)]
for i in range(5):
    m = 2 * np.pi * (i + .25) / 5
    for e in (-1, 1): W.skin([bar(m + e * .20, .034, h - .046, .013, .020), bar(m + e * .155, .090, h - .047, .0125, .020), bar(m + e * .165, .160, h - .034, .0115, .018), bar(m + e * .185, .221, h - .006, .0125, .020)], BRONZE, False)
    a = m + np.pi / 5; W.lathe([(h - .040, 0), (h - .040, .0065), (h - .056, .0065)], STEEL, 6, tuple(ray(a) * .038), soft=2)
W.lathe([(h - .030, 0), (h - .031, .018), (h - .038, .024), (h - .046, .052), (h - .066, .056)], BRONZE, 20); W.lathe([(h - .0285, 0), (h - .0295, .015)], DARK, 12)
def caliper(front):
    q = Trim(); a0, a1 = (-.55, .55); mid = 0 if front else np.pi; ring = lambda a: [ray(a) * rr + X * xx for rr, xx in ((.118, h - .108), (.196, h - .108), (.200, h - .080), (.190, h - .062), (.124, h - .062))]
    k = mid + np.pi / 2 * 1.0; return q.skin([ring(k + a) for a in np.linspace(a0, a1, 5)], CALI)                    # rides at the back of the front wheel, front of the rear one
# ---------------------------------------------------------------- soft shading from the body formula
def shadeF(P, N, ground=True, amount=.85):
    P, N = np.asarray(P, float), np.asarray(N, float); o = np.zeros(len(P)); tot = 0
    for hh, w in ((.02, .8), (.05, 1), (.11, 1), (.22, .8), (.40, .5)):
        q = P + N * hh; x, y, z = q.T; f = np.minimum(np.minimum(K.body(x, y, z), K.wing(x, y, z)), K.mirror(x, y, z)); a = np.abs(x)
        for ax in (AXF, AXR): f = np.minimum(f, np.maximum(np.hypot(z - ax, y - R) - R, np.abs(a - TRACK) - h))
        f = np.minimum(f, y) if ground else f; o += w * np.clip((hh - f) / hh, 0, 1); tot += w
    return 1 - amount * np.clip(o / tot, 0, 1) ** .9

if __name__ == "__main__":
    # ------------------------------------------------------------ trim fixed to the body
    Q = Trim(); L = Trim()
    front = lambda x, y, back=0.: 2.24 - .36 * (abs(x) / .85) ** 2.7 - .34 * max(y - .57, 0) - .20 * max(.36 - y, 0) - back
    rear = lambda x, y, back=0.: -2.20 + .15 * (abs(x) / .85) ** 3 + .20 * max(.84 - y, 0) + .55 * max(.36 - y, 0) + back
    def ribbon(q, xs, y0, y1, z0, z1, c): q.skin([[(x, y0(x), z0(x)), (x, y1(x), z0(x) if callable(z0) else z0), (x, y1(x), z1(x)), (x, y0(x), z1(x))] for x in xs], c)
    xs = np.linspace(-.86, .86, 19); ribbon(Q, xs, lambda x: .128, lambda x: .146, lambda x: front(x, .3) + .055, lambda x: max(front(x, .3) - .30, 1.77 if abs(x) > .5 else 0), BLACK)          # splitter, kept clear of the steered tires
    for s in (1, -1):
        Q.skin([[(s * (.862), .13, front(.86, .3) + .05), (s * .874, .13, front(.86, .3) + .05), (s * .874, .20, front(.86, .3) - .03), (s * .862, .20, front(.86, .3) - .03)], [(s * .862, .13, 1.77), (s * .874, .13, 1.77), (s * .874, .21, 1.77), (s * .862, .21, 1.77)]], BLACK)
        Q.skin([[(s * .70, .125, z), (s * o, .125, z), (s * (o + .004), .145, z), (s * (o - .05), .185, z), (s * .70, .185, z)] for z, o in ((.86, .925), (.55, .905), (-.50, .905), (-.80, .925))], BLACK)                                                                        # skirt
        Q.skin([[(s * .905, .145, -.36), (s * .917, .145, -.36), (s * .917, .145, -.78), (s * .905, .145, -.78)], [(s * .905, .150, -.52), (s * .917, .150, -.52), (s * .917, .235, -.78), (s * .905, .235, -.78)]], BLACK)
        for k, y in enumerate((.26, .33)): Q.skin([[(s * a, y + .05 * (1.98 - z) / .2 + b, z) for a, b in ((.80, 0), (.90, .012), (.90, .020), (.80, .010))] for z in (1.985, 1.87, 1.76)], BLACK)                                                                                 # canards
        Q.lathe([(-1.98, .046), (-2.135, .050), (-2.137, .043)], "#6b7078", 20, (s * .44, .262, 0), "z"); Q.lathe([(-2.137, .043), (-2.05, .040), (-2.05, 0)], BLACK, 20, (s * .44, .262, 0), "z", soft=2)
        # wing stands
        prof = [(.925, -1.86), (.925, -2.02), (1.145, -2.10), (1.155, -1.95)]; Q.skin([[(s * .36 + e, y, z) for y, z in prof] for e in (-.006, .006)], BLACK)
        for k in range(4): Q.box((s * (.345), .786 - .012 * k, 1.385 - .070 * k - .0), (.165, .006, .045), SOOT, (-.35, 0))                      # bonnet louvres
        for k in range(3): Q.box((s * .885, .40 + .07 * k, .822 - .018 * k), (.05, .008, .05), SOOT)
    for x in np.linspace(-.42, .42, 7): Q.skin([[(x - .006, .130, z0), (x + .006, .130, z0), (x + .006, t, z0), (x - .006, t, z0)] for z0, t in ((-2.12, .20), (-1.95, .295), (-1.70, .20))], BLACK)
    Q.skin([[(x, .128, -2.08), (x, .142, -2.08), (x, .200, -1.62), (x, .186, -1.62)] for x in (-.56, .56)], BLACK)
    for y in (.345, .380, .415, .450): ribbon(Q, np.linspace(-.50, .50, 9) * (1 - .55 * abs(y - .40) / .5), lambda x: y - .005, lambda x: y + .005, lambda x: front(x, y, .035), lambda x: front(x, y, .060), DARK)
    for s in (1, -1):
        c = caliper(False); Q.join(c, (TRACK, R, AXR)) if s > 0 else Q.join(c, (-TRACK, R, AXR), True)
        for ax in (AXF, AXR): Q.box((s * .30, .43, ax), (.42, .50, .80), BLACK)
    # ------------------------------------------------------------ lamps, all glowing parts in one mesh
    for s in (1, -1):
        pts = [.405, .50, .60, .70, .795]; y0 = lambda x: .590 + .10 * (x - .60)
        L.skin([[(s * x, y0(x) + .017, front(x, .6, .014)), (s * x, y0(x) + .027, front(x, .6, .016)), (s * x, y0(x) + .027, front(x, .6, .05)), (s * x, y0(x) + .017, front(x, .6, .05))] for x in pts], WHITE)
        for x in (.470, .565, .660, .745): z = front(x, .6, .050); Q.box((s * x, y0(x) - .010, z + .006), (.066, .036, .020), DARK); L.lathe([(z + .017, .0155), (z + .025, .011), (z + .028, 0)], WHITE, 12, (s * x, y0(x) - .010, 0), "z")
        for x in (.105, .315): z = front(x, .4, .060); Q.lathe([(z - .03, .05), (z + .030, .064), (z + .040, .064), (z + .040, .057)], BLACK, 20, (s * x, .400, 0), "z"); L.lathe([(z + .034, .057), (z + .038, .040)], ORANGE, 20, (s * x, .400, 0), "z"); L.lathe([(z + .038, .040), (z + .042, 0)], WARM, 20, (s * x, .400, 0), "z")
        for k, x in enumerate((.735, .660, .585, .510)):                                    # rear: four leaning blades each side
            L.skin([[(s * (x + b + .022 * (y - .745) / .035), y, rear(x, y, .008 + e)) for b, e in ((-.021, 0), (.021, 0), (.021, .03), (-.021, .03))] for y in (.712, .778)], HOT if k == 0 else RED)
        L.box((s * .690, .270, rear(.69, .27) + .010), (.12, .016, .02), RED)
    L.skin([[(x, .741, rear(x, .745, .010)), (x, .749, rear(x, .745, .010)), (x, .749, rear(x, .745, .03)), (x, .741, rear(x, .745, .03))] for x in np.linspace(-.47, .47, 9)], RED)
    # ------------------------------------------------------------ shell
    V, N, T, g = get("body"); g = np.minimum(g, V[:, 1] - .176); skin = simplify("paint", *clip(V, N, T, g), 10500, .0009)
    U = V - N * .0045 * K.step(-.007, -.001, g)[:, None]; dk = simplify("openings", *clip(U, N, T, .004 - g), 5200, .0016); under = (dk[0], dk[1], np.hstack([np.tile(lin(BLACK), (len(dk[0]), 1)), np.ones((len(dk[0]), 1))]), dk[2])           # the dark part runs on 5 mm behind the paint's edge, so no light shows between them
    f4 = lambda q: np.asarray(q, np.float32); G = Glb(); pm = G.material(name="paint")
    for nme, (V, N, T) in (("body", skin), ("wing", simplify("wing", *get("wing")[:3], 700)), ("mirror", simplify("mirror", *get("mirror")[:3], 800))): G.node(nme, mesh=G.mesh(nme, [G.primitive(T, pm, POSITION=f4(V), NORMAL=f4(N))]))
    G.save(f"{O}/paint-raw.glb"); wrap.unwrap(f"{O}/paint-raw.glb", f"{O}/paint.glb")
    j, blob = wrap.load(f"{O}/paint.glb"); ps = wrap.parts(j, blob, "paint"); S = 1024; pos, nor, part, _ = wrap.texels(ps, S); on = part >= 0
    from scipy import ndimage
    a = np.ones((S, S), np.float32); a[on] = shadeF(pos[on] + nor[on] * .002, nor[on]); near = ndimage.distance_transform_edt(~on, return_distances=False, return_indices=True); a = a[near[0], near[1]]; cv2.imwrite(f"{O}/shade.png", (cv2.GaussianBlur(a, (0, 0), .8) * 255).astype(np.uint8))
    # ------------------------------------------------------------ one GLB, nine draw calls. Names follow build-xr-vehicles
    G = Glb(); G.j["extensionsUsed"] = ["KHR_materials_unlit"]; pm = G.material(name="paint", pbrMetallicRoughness=dict(baseColorFactor=[.8, .8, .8, 1], metallicFactor=0, roughnessFactor=.4)); tm = G.material(name="trim", pbrMetallicRoughness=dict(metallicFactor=.35, roughnessFactor=.45)); lm = G.material(name="lights", pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=1), extensions=dict(KHR_materials_unlit={}))
    car = G.node("sedan"); k = np.cumsum([0] + [len(p["P"]) for p in ps])
    G.node("body", car, mesh=G.mesh("body", [G.primitive(np.concatenate([p["T"] + o for p, o in zip(ps, k)]), pm, POSITION=f4(np.concatenate([p["P"] for p in ps])), NORMAL=f4(np.concatenate([p["N"] for p in ps])), TEXCOORD_0=f4(np.concatenate([p["U"] for p in ps])))]))
    put = lambda name, up, q, m=tm, **o: G.node(name, up, mesh=G.mesh(name, [G.primitive(q[3], m, POSITION=f4(q[0]), NORMAL=f4(q[1]), COLOR_0=f4(q[2]))]), **o)
    q = Q.out(lambda P, N: shadeF(P, N, True, .6)); q = (np.vstack([q[0], under[0]]), np.vstack([q[1], under[1]]), np.vstack([q[2], under[2]]), np.vstack([q[3], under[3] + len(q[0])])); put("trim", car, q); put("lights", car, L.out(), lm)
    inner = lambda P, N: 1 - .55 * np.clip((h - .03 - P[:, 0]) / .09, 0, 1) * (np.hypot(P[:, 1], P[:, 2]) < .23); wl = W.out(inner); fl = lambda t: Trim().join(t, flip=True)
    Wr = fl(W); wr = Wr.out(lambda P, N: inner(P * [-1, 1, 1], N))
    for side, s, w in (("L", 1, wl), ("R", -1, wr)):                                        # front and rear share one mesh per side. All wheels roll about +X
        roll = G.mesh("wheel_" + side, [G.primitive(w[3], tm, POSITION=f4(w[0]), NORMAL=f4(w[1]), COLOR_0=f4(w[2]))])
        for axle, z, up in (("F", AXF, "NODE_Steer_"), ("R", AXR, "NODE_Hub_")):
            hub = G.node(up + axle + side, car, translation=(s * TRACK, R, z)); G.node("wheel_" + axle + side, G.node("NODE_Wheel_" + axle + side, hub), mesh=roll)
            if axle == "F": c = caliper(True); put("caliper_F" + side, hub, (c if s > 0 else fl(c)).out())
    G.node("SOCKET_driver", car, translation=(.36, 1.08, -.18)); G.node("SOCKET_chase", car, translation=(0, 2.1, -6.2))
    G.save(f"{O}/sedan.glb"); print("skin", len(skin[2]), "trim", len(q[3]), "wheel", len(wl[3]), "lights", len(L.out()[3]))
