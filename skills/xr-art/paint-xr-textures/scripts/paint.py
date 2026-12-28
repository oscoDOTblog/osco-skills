"""Ready-made seamless surfaces. Each is a short function: copy one and change it for a new material.

    python scripts/paint.py list
    python scripts/paint.py asphalt out/textures [size=2048] [seed=1] [name=road] [wear=.7 ...]
    python scripts/paint.py label out/textures text="PIT 4" height=.06 color=f2efe6 plate=1f2a30        lettering and signs, drawn by the script, so no typeface licence is needed

Needs Python 3 with numpy. The ideas for the road and the vinyl come from RallyBench: the film (see texkit.py)."""
import inspect, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import numpy as np
import texkit as X
from texkit import F, blur, hexcol, mix, noise, rank, smax, step, worley


def asphalt(n, seed, metres=2.0, cracks=0.0, wear=.5):
    """Stones of three sizes in bitumen. wear = how far the stones stand out. cracks repeat visibly on large areas, so leave them out there."""
    g = np.random.default_rng(seed); w = [noise(n, n, 40, 300, 1.0, seed + k) * .10 for k in (1, 2)]; h = np.full((n, n), -9.0, F); col = np.zeros((n, n, 3), F); top = np.full((n, n), -9.0, F)
    pal = np.array([(.150, .152, .155), (.105, .108, .112), (.060, .063, .068), (.185, .150, .125), (.250, .240, .215), (.330, .315, .290)], F); share = [.30, .25, .18, .12, .11, .04]
    for size, lift, k in ((.0125, .30, 1), (.0085, .10, 2), (.0055, -.15, 3)):                                      # big stones first; small ones fill the gaps
        c = int(metres / size); f1, f2, i = worley(n, c, seed + 10 * k, .92, (w[0] * k, w[1] * k)); r = g.random((c * c, 3)).astype(F); e = np.clip((f2 - f1) / .28, 0, 1); z = (lift + (r[i, 0] - .5) * .55 + .38 * e ** .5 - .35 * f1) * np.where(r[i, 1] < .72, 1, -9); m = z > top; top[m] = z[m]; col[m] = pal[g.choice(6, c * c, p=share)][i][m] * (.78 + .44 * r[i, 2])[m][:, None]
    n1, n2, n3 = noise(n, n, 200, 900, .4, seed + 5), noise(n, n, 3, 30, 1.2, seed + 6), noise(n, n, 60, 400, .7, seed + 7); mastic = .22 - .55 * wear + .10 * n3 + .10 * n2; h = smax(top, mastic, .14); ex = step(-.05, .16, top - mastic); base = mix(np.array((.030, .029, .028), F) * (1 + .22 * n3 + .15 * n1)[..., None], col * (1 + .10 * n1)[..., None], ex); height = h * .0016 + noise(n, n, 1, 6, 1.0, seed + 8) * .0011; rough = .90 - .14 * ex + .04 * n1
    if cracks > 0:
        C = X.Canvas(metres, metres, n / metres, wrap=True); L = []
        for _ in range(int(round(3 * cracks * metres / 2))): a = g.uniform(0, metres, 2); t = g.uniform(0, 6.28); b = a + np.array([math.cos(t), math.sin(t)]) * g.uniform(.5, .9) * metres; p = X.walk(a, b, g, .10); L.append(p); q = p[len(p) // 3]; L.append(X.walk(q, q + g.normal(0, .22, 2) * metres * .6, g, .13))
        d = C.dist(L, .02); wd = .0016 * (1 + .5 * noise(n, n, 4, 40, .8, seed + 9)); k = step(1.5, .4, d / np.maximum(wd, 2e-4)); height = height - .0032 * k; base = base * (1 - .75 * k)[..., None] * (1 - .25 * step(.012, .001, d))[..., None]; rough = np.clip(rough + .08 * k, 0, 1)
    return dict(base=base * .72, height=height, rough=rough, metres=metres)


def concrete(n, seed, metres=2.0, panels=1, stains=.5, color="8d8a83"):
    """Cast concrete: cloudy tone, pores, fine cracks. panels = boards of the formwork per tile, 0 = none."""
    c = hexcol(color); a, b, f = noise(n, n, 1, 12, 1.4, seed), noise(n, n, 8, 120, 1.0, seed + 1), noise(n, n, 200, 900, .3, seed + 2); base = c * (1 + .10 * a + .07 * b + .05 * f)[..., None]; h = .00035 * b + .00008 * f + .0006 * a
    def pore(x, y, g): d = np.hypot(x * g.uniform(1, 1.5), y) * 2; return np.where(d < 1, 0.0, -1), np.sqrt(np.clip(1 - d * d, 0, 1))
    _, depth, _, _ = X.scatter(n, metres, int(420 * metres ** 2), (.002, .011), pore, seed + 3); h = h - depth * .0022; base = base * (1 - .45 * depth)[..., None]
    if stains: s = step(.4, 2.2, noise(n, n, 2, 60, 1.3, seed + 4, (.35, 1.6))) * stains; base = mix(base, base * np.array((.62, .58, .50), F), s)
    if panels: x = np.abs(((np.arange(n) + .5) / n * panels + .5) % 1 - .5) * metres / panels; e = step(.0040, .0008, x)[None]; h = h + .0012 * e * (1 + .4 * b); base = base * (1 - .16 * step(.014, 0, x)[None] * (1 + .5 * a))[..., None]
    return dict(base=base, height=h, rough=np.clip(.80 + .05 * b + .04 * f - .10 * (a > 1), 0, 1), metres=metres)


def painted_metal(n, seed, metres=1.0, color="c0451f", chips=.4, primer="7d7468", rust=.3):
    """Sprayed sheet metal: orange peel, chips down to primer and steel, scratches, rust round the larger chips."""
    g = np.random.default_rng(seed); p, a, b = noise(n, n, 60, 160, .5, seed), noise(n, n, 6, 260, 1.05, seed + 1), noise(n, n, 1, 8, 1.2, seed + 2); lim = 3.6 - 1.7 * chips; q = a + .45 * b; c1, c2 = step(lim - .12, lim + .02, q), step(lim + .30, lim + .44, q); C = X.Canvas(metres, metres, n / metres, wrap=True); s = C.zeros()
    for _ in range(int(150 * chips * metres ** 2)): u = g.uniform(0, metres, 2); t = g.normal(.5, .5); C.stroke(s, X.walk(u, u + np.array([math.cos(t), math.sin(t)]) * g.uniform(.02, .20), g, .02, .01), g.uniform(.0003, .0009), g.uniform(.3, 1), taper=True)
    c2 = np.maximum(c2, step(.55, .9, s)); base = hexcol(color) * (1 + .03 * b + .015 * p)[..., None]; base = mix(base, base * 1.35 + .02, step(.05, .5, s) * .5); base = mix(base, hexcol(primer), c1); base = mix(base, (.46, .45, .43), c2); r = step(.3, .95, blur(c2, 5) * 2.4 + .22 * a) * rust * (1 - .55 * c2); base = mix(base, np.array((.20, .075, .028), F) * (1 + .35 * a)[..., None], r)
    return dict(base=base, height=.000018 * p - .00008 * c1 - .00006 * c2 - .00002 * s + .00005 * r * a, rough=np.clip(.30 + .04 * b + .30 * c1 - .12 * c2 + .45 * r + .12 * step(.05, .5, s), .1, 1), metal=np.clip(c2 - r, 0, 1), metres=metres)


def brushed_metal(n, seed, metres=.5, color="b9b6b0", scratches=.4):
    """Bare metal, brushed along u."""
    a, b = noise(n, n, 60, 900, .35, seed, (1, 45)), noise(n, n, 1, 10, 1.2, seed + 1); s = step(1.6, 2.6, noise(n, n, 20, 700, .6, seed + 2, (1, 22))) * scratches; return dict(base=hexcol(color) * (1 + .09 * a + .03 * b - .15 * s)[..., None], height=(a * 2.4 - 6 * s) * 1e-6, rough=np.clip(.34 + .06 * a + .05 * b + .15 * s, .1, 1), metal=1.0, metres=metres)


def leather(n, seed, metres=.18, color="26221f", grain=.0028):
    """Vinyl or leather: pebbles of two sizes with valleys between them. grain = size of a pebble in metres."""
    c = int(metres / grain); wx, wy = [noise(n, n, 10, 80, 1.1, seed + k) * .16 + noise(n, n, 2, 8, 1.0, seed + k + 9) * .10 for k in (1, 2)]; f1, f2, i = worley(n, c, seed + 5, .95, (wx, wy)); r = np.random.default_rng(seed).random(c * c).astype(F); peb = step(0, .34, f2 - f1) ** .8 * (1 - .30 * np.clip(f1, 0, 1) ** 2) * (.82 + .36 * r[i]); g1, g2, _ = worley(n, int(c * 2.7), seed + 8, .95, (wx * 2.1, wy * 2.1)); fine = step(0, .40, g2 - g1); h = .78 * peb + .17 * fine * (.35 + .65 * peb) + .03 * noise(n, n, 200, 900, .4, seed + 11); b = noise(n, n, 1, 10, 1.2, seed + 3)
    return dict(base=hexcol(color) * (.62 + .48 * h + .05 * b)[..., None], height=h * .00022, rough=np.clip(.66 - .16 * h + .04 * b, 0, 1), metres=metres)


def fabric(n, seed, metres=.10, color="31404f", second="", threads=48, twill=0):
    """Woven cloth. threads per tile (even), twill = 0 plain weave, 2 = 2/2 twill, as in denim and carbon fibre."""
    u, v = np.meshgrid((np.arange(n) + .5) / n * threads, (np.arange(n) + .5) / n * threads); wob = noise(n, n, 6, 60, .8, seed) * .05; u, v = u + wob, v + noise(n, n, 6, 60, .8, seed + 1) * .05; i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = u - i, v - j; up = ((i + j) % 2 == 0) if not twill else ((i + j) % (2 * twill) < twill); round_ = lambda t: np.sqrt(np.clip(1 - (2 * t - 1) ** 2, 0, 1)); L = 1 if not twill else twill
    warp = round_(a) * (.55 + .45 * (np.sin(math.pi * b) if L == 1 else 1)); weft = round_(b) * (.55 + .45 * (np.sin(math.pi * a) if L == 1 else 1)); h = np.where(up, warp, weft); fib = noise(n, n, 200, 900, .2, seed + 2); twist = .5 + .5 * np.sin(2 * math.pi * np.where(up, a * 1.5 + b * 3, b * 1.5 + a * 3)); r = np.random.default_rng(seed).random((2, threads)).astype(F); c = np.where(up[..., None], hexcol(color), hexcol(second or color)); base = c * ((.55 + .55 * h) * (1 + .10 * fib) * (.86 + .28 * np.where(up, r[0][i % threads], r[1][j % threads])) * (.92 + .16 * twist))[..., None]
    return dict(base=base, height=(h + .10 * twist + .05 * fib) * metres / threads * .30, rough=np.clip(.88 - .06 * h, 0, 1), metres=metres)


def carbon(n, seed, metres=.06, tows=12, gloss=1.0):
    """Carbon fibre in 2/2 twill under clear resin."""
    u, v = np.meshgrid((np.arange(n) + .5) / n * tows, (np.arange(n) + .5) / n * tows); i, j = np.floor(u).astype(int), np.floor(v).astype(int); up = (i + j) % 4 < 2; a = np.where(up, u - i, v - j); fib = np.where(up, noise(n, n, 60, 900, .1, seed, (30, 1)), noise(n, n, 60, 900, .1, seed + 1, (1, 30))); bow = np.sqrt(np.clip(1 - (2 * a - 1) ** 2, 0, 1)); lit = np.where(up, .055, .020) * (.45 + .55 * bow) * (1 + .20 * fib); return dict(base=lit[..., None] * np.array((1, 1.02, 1.05), F), height=bow * 1.2e-5, rough=.08 + .30 * (1 - gloss) + .02 * bow, metres=metres)


def forest_floor(n, seed, metres=2.0, leaves=.5, stones=.4, color="2b2118"):
    """Soil with stones, needles and fallen leaves."""
    a, b, f = noise(n, n, 2, 60, 1.3, seed), noise(n, n, 20, 500, .9, seed + 1), noise(n, n, 200, 900, .3, seed + 2); base = hexcol(color) * (1 + .25 * a + .20 * b + .12 * f)[..., None]; h = .004 * a + .0016 * b + .0004 * f; rough = .92 + .03 * f; area = metres ** 2
    def stone(x, y, g): e, k = g.uniform(1, 1.7), g.uniform(3, 5); d = (np.abs(x * 2.1) ** k + np.abs(y * 2.1 * e) ** k) ** (1 / k); return np.where(d < 1, .24 * np.sqrt(np.clip(1 - d ** 2.5, 0, 1)), -1), .5
    def needle(x, y, g): y = y + g.uniform(-.25, .25) * (x * x - .1); w = .022; return np.where((np.abs(x) < .5) & (np.abs(y) < w), .02 * np.sqrt(np.clip(1 - (y / w) ** 2, 0, 1)) + .01, -1), .5
    def leaf(x, y, g): t = np.clip(x + .5, 0, 1); w = .34 * np.sin(math.pi * t ** .72) ** .9 * (1 + .05 * np.sin(t * 60)); m = (np.abs(x) < .5) & (np.abs(y) < w); vein = np.minimum(np.abs(y), np.abs((np.abs(y) - (t - .15) * .8 ) % .11 - .055) + .004); c = g.uniform(-.25, .5); return np.where(m, .03 + .10 * np.maximum(c * (y * 2) ** 2 + g.uniform(-.1, .2) * x * x + .06, 0), -1), np.clip(vein / .012, 0, 1)
    pal = np.array([(.155, .150, .140), (.10, .10, .102), (.21, .18, .15)], F); gold = np.array([(.42, .22, .035), (.30, .105, .022), (.22, .13, .05), (.36, .28, .06), (.13, .075, .035)], F)
    for k, (cnt, size, fn, P, ro) in enumerate(((int(230 * stones * area), (.012, .060), stone, pal, .72), (int(900 * leaves * area), (.012, .022), needle, np.array([(.10, .055, .022), (.16, .095, .04)], F), .75), (int(170 * leaves * area), (.035, .075), leaf, gold, .55))):
        H, V, I, R = X.scatter(n, metres, cnt, size, fn, seed + 20 + k); m = I >= 0; c = P[(R * len(P) * .999).astype(int)] * (.75 + .5 * ((R * 97) % 1))[..., None] * (1 + .12 * b)[..., None]; c = c * (.72 + .28 * V)[..., None] if fn is leaf else c; base = np.where(m[..., None], c, base * (1 - .35 * np.clip(blur(m.astype(F), 4) * 2, 0, 1))[..., None]); h = np.where(m, blur(h, 6) + H, h); rough = np.where(m, ro, rough)
    return dict(base=base, height=h, rough=rough, metres=metres)


def label(n, seed, text="READY", height=.05, color="f2efe6", plate="", width=.11, wear=.2, engraved=0, hand=0):
    """Lettering as a decal: base colour with coverage in the alpha channel. height = of the capitals in metres, plate = colour of a rounded plate behind it, width = of the stroke in capitals."""
    rows = text.upper().split("|"); g = np.random.default_rng(seed); probe = [X.lettering(t, height, hand=np.random.default_rng(seed + i) if hand else None) for i, t in enumerate(rows)]; w = max(np.ptp(np.concatenate(p)[:, 0]) for p in probe) + height * 1.3; h = height * (1.65 * len(rows) + .55); C = X.Canvas(w, h, n / max(w, h), (-w / 2, -h / 2)); ink = C.zeros()
    for i, p in enumerate(probe): C.strokes(ink, [q + [0, height * 1.65 * ((len(rows) - 1) / 2 - i)] for q in p], height * width)
    s = ink.shape; rub = step(1.0, 2.6, noise(*s, 6, 260, .9, seed + 1)) * wear if min(s) > 32 else 0; ink = ink * (1 - np.clip(rub * 1.6, 0, 1)); back = step(.5 / C.ppm, -.5 / C.ppm, C.rrect(0, 0, w - 2 / C.ppm, h - 2 / C.ppm, height * .22)) if plate else 0 * ink; base = mix(np.broadcast_to(hexcol(plate or color), s + (3,)), hexcol(color), ink if plate else 1); return dict(base=base, height=(-1 if engraved else 1) * ink * .0002, rough=.5, metres=w, alpha=np.maximum(back, ink), tile=False)


RECIPES = {f.__name__: f for f in (asphalt, concrete, painted_metal, brushed_metal, leather, fabric, carbon, forest_floor, label)}


def main():
    A = [a for a in sys.argv[1:] if "=" not in a]; O = dict(a.split("=", 1) for a in sys.argv[1:] if "=" in a)
    if not A or A[0] == "list" or A[0] not in RECIPES or len(A) < 2:
        for k, f in RECIPES.items(): print(f"{k:14s} {f.__doc__.splitlines()[0]}\n{'':14s} " + " ".join(f"{p.name}={p.default}" for p in list(inspect.signature(f).parameters.values())[2:]))
        raise SystemExit(0 if A[:1] in ([], ["list"]) else "paint: give a surface from this list and an output folder")
    f = RECIPES[A[0]]; P = inspect.signature(f).parameters; size, seed, name = int(O.pop("size", 2048)), int(O.pop("seed", 1)), O.pop("name", A[0]); bad = [k for k in O if k not in P]
    if bad: raise SystemExit(f"paint: {A[0]} has no option {bad[0]}. It has: {', '.join(list(P)[2:])}")
    r = f(size, seed, **{k: type(P[k].default)(float(v)) if isinstance(P[k].default, (int, float)) else v for k, v in O.items()}); tile = r.pop("tile", True); X.save_set(A[1], name, **r, seed=seed, recipe=A[0], options=O, tiles=tile)


if __name__ == "__main__": main()
