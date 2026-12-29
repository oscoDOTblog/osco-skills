"""Original artwork for Night Heron V3 to V6, drawn from curves: a night heron over moonlit water, and its feathers across the hood.
Metres on the car. Side: x runs to the back, minus is the front. Top: y runs to the front. Writes out/side.png, out/top.png and out/moon.png."""
import math, os
import numpy as np, cairosvg
OUT = os.path.dirname(os.path.abspath(__file__)) + "/out"
INK, NIGHT, DEEP, MIDN, TEAL, SEA, ICE, IVORY, AMBER, GOLD, CORAL = "#05080d", "#081a22", "#0a2a36", "#15505f", "#0f5f68", "#2fa6a4", "#a9dcd8", "#f3efe2", "#f5a637", "#f7b24c", "#ef5a3c"
class Sheet:
    def __init__(s, x0, x1, y0, y1, px): s.b, s.px, s.o = (x0, x1, y0, y1), px, []
    def p(s, q): return f"{(q[0] - s.b[0]) * s.px:.1f},{(s.b[3] - q[1]) * s.px:.1f}"
    def poly(s, pts, fill, stroke=None, w=0, op=1): s.o.append(f'<path d="M{" L".join(s.p(q) for q in pts)}Z" fill="{fill}" fill-opacity="{op}"' + (f' stroke="{stroke}" stroke-width="{w * s.px:.1f}" stroke-linejoin="round"' if stroke else "") + "/>")
    def line(s, pts, c, w, op=1): s.o.append(f'<path d="M{" L".join(s.p(q) for q in pts)}" fill="none" stroke="{c}" stroke-opacity="{op}" stroke-width="{w * s.px:.1f}" stroke-linecap="round" stroke-linejoin="round"/>')
    def disc(s, c, r, fill, op=1): x, y = s.p(c).split(","); s.o.append(f'<circle cx="{x}" cy="{y}" r="{r * s.px:.1f}" fill="{fill}" fill-opacity="{op}"/>')
    def save(s, name): w, h = ((s.b[1] - s.b[0]) * s.px, (s.b[3] - s.b[2]) * s.px); cairosvg.svg2png(bytestring=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}" width="{w:.0f}" height="{h:.0f}">{"".join(s.o)}</svg>'.encode(), write_to=f"{OUT}/{name}.png")
def bez(a, b, c, d, n=26): t = np.linspace(0, 1, n)[:, None]; a, b, c, d = (np.array(q, float) for q in (a, b, c, d)); return (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d
def spline(pts, n=14):
    p = np.array(pts, float); p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); r = []
    for i in range(1, len(p) - 2): t = np.linspace(0, 1, n, endpoint=False)[:, None]; r.append(.5 * (2 * p[i] + (p[i + 1] - p[i - 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t ** 2 + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3))
    return np.vstack(r + [p[-2]])
def ribbon(c, w): d = np.gradient(c, axis=0); n = np.stack([-d[:, 1], d[:, 0]], 1); n /= np.linalg.norm(n, axis=1, keepdims=True); w = np.asarray(w)[:, None]; return c + n * w, c - n * w
def feather(s, root, tip, width, bend, base, shade, tipc, ink=.007):
    root, tip = np.array(root, float), np.array(tip, float); d = tip - root; L = np.linalg.norm(d); d /= L; n = np.array([-d[1], d[0]]); c = bez(root, root + d * L * .35 + n * bend, root + d * L * .72 + n * bend, tip, 40); t = np.linspace(0, 1, 40)
    prof = np.where(t < .70, .45 + .55 * np.sin(np.clip(t / .70, 0, 1) * np.pi / 2), np.sqrt(np.clip(1 - (np.clip(t - .70, 0, 1) / .30) ** 2.2, 0, 1))); up, dn = ribbon(c, prof * width / 2); all_ = np.vstack([up, dn[::-1]])
    s.poly(all_, base, INK, ink * 1.4); s.poly(np.vstack([c, dn[::-1]]), shade); k = 29; s.poly(np.vstack([up[k:], dn[k:][::-1], c[k + 2]]), tipc)
    for i in range(6, 28, 3): s.line([c[i], c[min(39, i + 5)] * .2 + up[min(39, i + 5)] * .8], INK, ink * .28, .55)                              # fine barbs
    s.poly(all_, "none", INK, ink); s.line(c[3:36], INK, ink * .55)
    for a in (.38, .55): i = int(a * 40); s.line([dn[i], c[i - 3] * .55 + dn[i] * .45], INK, ink * .7)

def moon(s, c, r):
    x, y = c; s.disc(c, r, "#e08a24"); s.disc((x - .006, y + .008), r * .965, AMBER); s.disc((x - .045 * r / .3, y + .035 * r / .3), r * .86, GOLD)
    for a, b, q in ((-.35, .30, .17), (.28, .10, .12), (-.05, -.38, .20), (.42, -.42, .09), (-.55, -.12, .08), (.10, .55, .07)): s.disc((x + a * r, y + b * r), q * r, "#e79a30", .55)

def side():
    s = Sheet(-1.945, 2.30, .14, 1.42, 760); wheels = ((-1.42, .345), (1.36, .345)); r = np.random.default_rng(4)
    # mist along the shoulder, stars, far birds
    for x, y, w, h, c, o in ((-2.2, .66, 1.3, .016, TEAL, .9), (-1.2, .80, .9, .010, MIDN, .9), (-.95, .715, .9, .012, TEAL, .8), (.9, .955, 1.2, .010, MIDN, .9), (1.25, .60, 1.0, .013, TEAL, .9), (1.1, 1.02, .8, .007, TEAL, .6)): s.poly([(x, y), (x + w * .4, y + h), (x + w, y), (x + w * .5, y - h)], c, op=o)
    for x, y, q in zip(r.uniform(-2.1, 2.1, 60), r.uniform(.72, 1.25, 60), r.uniform(.0015, .0042, 60)): s.disc((x, y), q, ICE, .8)
    for x, y, w in ((-1.00, .800, .070), (-1.12, .838, .055)): s.poly(np.vstack([spline([(x - w, y + w * .32), (x - w * .45, y + w * .30), (x, y)]), spline([(x, y), (x + w * .45, y + w * .34), (x + w, y + w * .25)]), spline([(x + w, y + w * .25), (x + w * .4, y + w * .14), (x, y - w * .16), (x - w * .4, y + w * .12), (x - w, y + w * .32)])]), IVORY)
    # moon behind the bird
    moon(s, (-.20, .625), .345)
    for x, y, w, h in ((-.62, .50, .66, .015), (-.42, .425, .56, .012), (-.10, .83, .46, .012)): s.poly([(x, y), (x + w * .5, y + h), (x + w, y), (x + w * .5, y - h)], TEAL)
    # water: rows of scale waves, then a bright crest
    for k, (y, q, c, e) in enumerate(((.335, .082, DEEP, TEAL), (.292, .082, NIGHT, SEA), (.249, .082, DEEP, TEAL), (.206, .082, NIGHT, SEA), (.163, .082, DEEP, TEAL))):
        for i in range(-16, 17):
            x = i * .164 + (k % 2) * .082 - .05
            a = np.linspace(0, np.pi, 24);
            s.poly(np.stack([x + q * np.cos(a), y - .06 + q * np.sin(a)], 1), c); [s.line(np.stack([x + q * f * np.cos(a), y - .06 + q * f * np.sin(a)], 1), e, .0050 if f > .9 else .0036, 1 if f > .9 else .75) for f in (.96, .66, .36)]
    for x, y, w, c in ((-.52, .335, .74, AMBER), (-.38, .297, .46, GOLD), (-.45, .258, .60, AMBER), (-.33, .222, .34, GOLD), (-.40, .188, .46, AMBER)): s.poly([(x, y), (x + w * .3, y + .0085), (x + w, y), (x + w * .6, y - .0085)], c)         # the moon on the water
    crest = spline([(-2.36, .355), (-2.0, .385), (-1.6, .350), (-1.1, .372), (-.7, .348), (-.2, .366), (.3, .342), (.8, .372), (1.2, .350), (1.7, .384), (2.30, .352)], 20); a, b = ribbon(crest, np.full(len(crest), .0065)); s.poly(np.vstack([a, b[::-1]]), ICE)
    # rings on the water around each wheel
    for wx, wy in wheels:
        for q, c, w in ((.445, IVORY, .0100), (.480, SEA, .0085), (.520, AMBER, .0065), (.570, SEA, .0060), (.630, TEAL, .0055)):
            n = 3 if q > .5 else 1; a0, a1 = -12, 192
            for i in range(n): t = np.radians(np.linspace(a0 + (a1 - a0) * i / n + 5 * (n > 1), a0 + (a1 - a0) * (i + 1) / n - 5 * (n > 1), 40)); s.line(np.stack([wx + q * np.cos(t), wy + q * np.sin(t)], 1), c, w)
    # reeds at both ends
    for x0, y1, b in ((-1.885, .69, .045), (-1.850, .58, .03), (1.80, .70, .05), (1.87, .80, .04), (1.93, .64, .03), (1.75, .58, -.03)):
        c = bez((x0, .16), (x0, .35), (x0 + b * .3, y1 - .2), (x0 + b, y1), 24); a, d = ribbon(c, np.linspace(.0045, .0022, 24)); s.poly(np.vstack([a, d[::-1]]), SEA); t = bez(c[-1], c[-1] + (b * .1, .03), c[-1] + (b * .2, .06), c[-1] + (b * .3, .095), 10); a, d = ribbon(t, np.full(10, .0125)); s.poly(np.vstack([a, d[::-1]]), CORAL, INK, .006)
        l = bez((x0, .16), (x0 - b, .34), (x0 - b * 2.2, y1 - .24), (x0 - b * 3.2, y1 - .17), 24); a, d = ribbon(l, .010 * np.sin(np.linspace(.15, np.pi, 24))); s.poly(np.vstack([a, d[::-1]]), TEAL)
    # ---- the heron, a little larger than on V2, with a second row of quills and drops from its feet
    k = 1.06; T = lambda p: (np.array(p, float) - (-.16, .60)) * k + (-.20, .635); F = lambda root, tip, w, b, *c: feather(s, T(root), T(tip), w * k, b * k, *c); S = lambda pts, n=14: spline([T(p) for p in pts], n)
    for i, (tx, ty) in enumerate(((.90, .30), (.94, .37), (.93, .44))): F((.42, .44), (tx, ty), .085, -.02, [TEAL, DEEP, TEAL][i], DEEP, ICE)
    for i, (x, y) in enumerate(((.56, .345), (.60, .315))): c = np.array([T((.30, .38)), T((x, y)), T((x + .40, y - .035))]); a, b = ribbon(spline(c), np.linspace(.013, .006, 29)); s.poly(np.vstack([a, b[::-1]]), CORAL, INK, .006); [s.line([c[2], c[2] + (.055, e)], CORAL, .007) for e in (-.02, .0, .02)]
    for i in range(8): q = i / 7; F((.10 + .045 * i, .66 + .010 * i), (.50 + .29 * i, .955 - .006 * i), .092, .035, MIDN, DEEP, [SEA, ICE][i % 2])
    s.poly(S([(-.30, .60), (-.12, .47), (.08, .37), (.32, .35), (.52, .42), (.44, .54), (.20, .62), (.02, .665), (-.10, .70), (-.22, .74), (-.30, .72)]), IVORY, INK, .012); s.poly(S([(-.16, .50), (.08, .375), (.32, .355), (.51, .42), (.30, .42), (.08, .455), (-.06, .53)]), ICE)
    for i in range(6): p = T((-.02 + .075 * i, .455 - .012 * i + .004 * i * i)); s.line([p, p + (.045, -.012)], SEA, .0042)
    tips = [(.96, .455), (1.00, .535), (1.08, .615), (1.22, .690), (1.40, .748), (1.58, .792), (1.76, .826), (1.92, .856), (2.05, .888)]
    for i, t in enumerate(tips): F((.10 + .042 * i, .480 + .026 * i), t, .128 - .005 * i, .032 + .006 * i, [SEA, TEAL][i % 2], [TEAL, DEEP][i % 2], [IVORY, ICE, AMBER][i % 3])
    for i in range(9): q = i / 8; F((.04 + .034 * i, .488 + .024 * i), (.72 + .088 * i, .480 + .046 * i), .098, .020, [MIDN, TEAL][i % 2], DEEP, SEA)
    for i in range(8): q = i / 7; F((.00 + .030 * i, .487 + .025 * i), (.50 + .066 * i + .08 * q, .478 + .050 * i), .090, .016, MIDN, DEEP, ICE)
    for i in range(7): q = i / 6; F((-.06 + .027 * i, .505 + .023 * i), (.27 + .050 * i, .482 + .045 * i), .078, .010, TEAL, DEEP, AMBER)
    for i in range(5): F((-.09 + .026 * i, .530 + .024 * i), (.10 + .040 * i, .515 + .036 * i), .066, .006, SEA, TEAL, IVORY)
    s.poly(S([(-.13, .545), (-.03, .49), (.05, .51), (.12, .585), (.17, .69), (.08, .70), (-.03, .665)]), DEEP, INK, .009); s.poly(S([(-.10, .575), (-.01, .53), (.05, .565), (.11, .645), (.05, .665), (-.03, .64)]), TEAL)
    c = S([(-.18, .66), (-.27, .705), (-.36, .72)]); a, b = ribbon(c, np.linspace(.10, .085, len(c)) * k); s.poly(np.vstack([a, b[::-1]]), IVORY)
    beak, low = S([(-.50, .765), (-.70, .738), (-.88, .700), (-1.045, .648)]), S([(-1.045, .648), (-.86, .668), (-.68, .672), (-.50, .672)]); s.poly(np.vstack([beak, low]), CORAL, INK, .012); s.poly(np.vstack([S([(-.50, .705), (-.72, .695), (-1.045, .648)]), low]), "#a9322a"); s.line(S([(-.47, .708), (-.72, .697), (-1.02, .652)]), INK, .006)
    s.poly(S([(-.26, .62), (-.38, .63), (-.49, .66), (-.545, .705), (-.53, .765), (-.45, .815), (-.35, .825), (-.25, .79), (-.18, .73)]), IVORY, INK, .012); s.poly(S([(-.36, .645), (-.24, .612), (-.12, .585), (-.08, .68), (-.12, .735), (-.30, .745)]), IVORY); s.line(S([(-.36, .632), (-.29, .612), (-.235, .560)]), INK, .010); s.poly(S([(-.545, .728), (-.50, .795), (-.42, .835), (-.33, .838), (-.22, .80), (-.06, .725), (-.17, .735), (-.28, .745), (-.38, .752), (-.47, .738)]), INK); s.line(S([(-.47, .795), (-.40, .818), (-.30, .815)]), SEA, .010)
    for e, y in (((.66, .81), .775), ((.54, .735), .755), ((.76, .875), .79)): c = bez(T((-.27, y)), T((-.05, y + .03)), T((.20, e[1] + .035)), T(e), 40); a, b = ribbon(c, .014 * np.linspace(1, .1, 40)); s.poly(np.vstack([a, b[::-1]]), IVORY, INK, .006)
    e = T((-.435, .722)); s.disc(e, .034, INK); s.disc(e, .0265, CORAL); s.disc(e, .0215, AMBER); s.disc(e - (.005, 0), .0135, INK); s.disc(e + (-.012, .009), .0055, IVORY); s.poly([T(p) for p in ((-.485, .752), (-.395, .752), (-.40, .738), (-.47, .738))], INK)
    for i in range(7): s.disc((.95 + .10 * i + .02 * math.sin(i * 2), .43 + .018 * math.sin(i * 1.7)), .0075 - .0007 * i, ICE)                    # drops
    for x, y in ((-.88, .50), (-.78, .92), (.72, .43), (1.80, .95), (-1.90, .80), (.62, 1.0)): s.disc((x, y), .017, AMBER, .35); s.disc((x, y), .0075, GOLD)     # fireflies
    moon(s, (2.085, 1.262), .066)                                                                                                               # on the wing's end plates
    s.save("side"); return s.b

def top():
    s = Sheet(-1.06, 1.06, -2.30, 2.34, 620)
    for e in (1, -1):                                                                                                                           # wings folded back over the hood and fenders
        F = lambda root, tip, *a: feather(s, (root[0] * e, root[1]), (tip[0] * e, tip[1]), a[0], a[1] * e, *a[2:])
        for i in range(8): q = i / 7; F((.10 + .030 * i, 2.06 - .012 * i), (1.02 - .050 * i, 1.62 - .115 * i), .135, -.05, [MIDN, TEAL][i % 2], DEEP, [ICE, SEA][i % 2])
        for i in range(7): q = i / 6; F((.10 + .020 * i, 2.02 - .012 * i), (.80 - .060 * i, 1.72 - .110 * i), .115, -.035, [SEA, TEAL][i % 2], [TEAL, DEEP][i % 2], [IVORY, ICE][i % 2])
        for i in range(6): F((.09 + .010 * i, 1.99 - .010 * i), (.56 - .055 * i, 1.80 - .070 * i), .085, -.02, TEAL, DEEP, AMBER)
        c = bez((e * .16, 2.12), (e * .40, 2.10), (e * .62, 2.04), (e * .86, 1.90), 40); a, b = ribbon(c, .012 * np.linspace(1, .1, 40)); s.poly(np.vstack([a, b[::-1]]), IVORY, INK, .006)
        for x, w in ((.318, .012), (.345, .004)): s.poly([(e * x, .34), (e * (x + w), .34), (e * (x + w), -.96), (e * x, -.96)], AMBER if w > .01 else ICE)
        for i in range(5): F((.10 + .12 * i, -1.86), (.18 + .135 * i, -2.14 + .012 * i), .105, .01, [TEAL, MIDN][i % 2], DEEP, [AMBER, ICE][i % 2])                    # tail feathers on the ducktail
    moon(s, (0, 1.80), .150)
    # the bird's head from above, beak to the front
    s.poly(np.vstack([spline([(-.050, 1.90), (-.026, 2.03), (0, 2.215)]), spline([(0, 2.215), (.026, 2.03), (.050, 1.90)])]), CORAL, INK, .009); s.line([(0, 2.19), (0, 1.90)], INK, .004)
    s.poly(spline([(0, 1.955), (.062, 1.925), (.092, 1.850), (.085, 1.765), (.050, 1.690), (0, 1.665), (-.050, 1.690), (-.085, 1.765), (-.092, 1.850), (-.062, 1.925), (0, 1.955)]), IVORY, INK, .010)
    s.poly(spline([(0, 1.945), (.046, 1.905), (.060, 1.835), (.050, 1.750), (.018, 1.640), (0, 1.575), (-.018, 1.640), (-.050, 1.750), (-.060, 1.835), (-.046, 1.905), (0, 1.945)]), INK); s.line([(0, 1.90), (0, 1.70)], SEA, .008)
    for e in (1, -1): s.disc((e * .074, 1.862), .0185, INK); s.disc((e * .075, 1.862), .0135, AMBER); s.disc((e * .077, 1.864), .0065, INK)
    s.save("top"); return s.b
def water(name, crest):
    """Scale waves for the front and rear bumpers."""
    s = Sheet(-1.02, 1.02, .14, 1.02, 620); a = np.linspace(0, np.pi, 24)
    for k, (y, c, e) in enumerate(((.565, DEEP, TEAL), (.522, NIGHT, SEA), (.479, DEEP, TEAL), (.436, NIGHT, SEA), (.393, DEEP, TEAL), (.350, NIGHT, SEA), (.307, DEEP, TEAL), (.264, NIGHT, SEA), (.221, DEEP, TEAL))):
        for i in range(-7, 8): x = i * .164 + (k % 2) * .082; s.poly(np.stack([x + .082 * np.cos(a), y - .06 + .082 * np.sin(a)], 1), c); [s.line(np.stack([x + .082 * f * np.cos(a), y - .06 + .082 * f * np.sin(a)], 1), e, .0048 if f > .9 else .0034, 1 if f > .9 else .75) for f in (.96, .66, .36)]
    if crest: s.o = []; waves(s); a, b = ribbon(spline([(-1.02, .385), (-.6, .355), (-.2, .372), (.2, .372), (.6, .355), (1.02, .385)], 20), np.full(101, .0065)); s.poly(np.vstack([a, b[::-1]]), ICE)
    s.save(name); return s.b
def waves(s):
    a = np.linspace(0, np.pi, 24)
    for k, (y, c, e) in enumerate(((.335, DEEP, TEAL), (.292, NIGHT, SEA), (.249, DEEP, TEAL), (.206, NIGHT, SEA), (.163, DEEP, TEAL))):
        for i in range(-7, 8): x = i * .164 + (k % 2) * .082; s.poly(np.stack([x + .082 * np.cos(a), y - .02 + .082 * np.sin(a)], 1), c); [s.line(np.stack([x + .082 * f * np.cos(a), y - .02 + .082 * f * np.sin(a)], 1), e, .0048 if f > .9 else .0034, 1 if f > .9 else .75) for f in (.96, .66, .36)]
if __name__ == "__main__": os.makedirs(OUT, exist_ok=True); print(side(), top(), water("rear", False), water("front", True))
