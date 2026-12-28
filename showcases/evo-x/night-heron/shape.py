"""V2 of the original rally sedan: lower, wider, longer wheelbase, box flares, real recesses. +Z front, +Y up, +X the car's left. Metres."""
import sys, os, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE + "/../../../skills/xr-art/build-xr-hero-assets/scripts"); sys.dont_write_bytecode = True
import numpy as np
import bpy  # before mathutils
import panels as P
from scipy.interpolate import PchipInterpolator
OUT = HERE + "/out"; os.makedirs(OUT, exist_ok=True)

# axle positions, wheel radius, half track, front and back end
AXF, AXR, R, TRACK, NOSE, TAIL = 1.40, -1.34, .335, .800, 2.24, -2.20
def curve(xs, ys): f = PchipInterpolator(xs, ys); return lambda t: f(np.clip(t, xs[0], xs[-1]))
TOP  = curve([-2.3, -2.16, -2.0, -1.7, -1.0, 0, .75, 1.2, 1.7, 2.0, 2.3], [.965, .968, .940, .925, .900, .870, .848, .822, .775, .738, .69])
WIDE = curve([-2.3, -2.0, -1.65, -1.34, -.9, 0, .9, 1.4, 1.75, 2.05, 2.3], [.79, .835, .862, .870, .845, .828, .835, .860, .850, .805, .72])
def plane(y, z, p, n): n = np.hypot(*n), n; return ((y - p[0]) * n[1][0] + (z - p[1]) * n[1][1]) / n[0]
step, clip = P.sstep, np.clip

def sides(a, y, z): return a - (WIDE(z) - .050 * clip((.46 - y) / .30, 0, 1) ** 2 - .030 * np.exp(-((y - .43) / .13) ** 2) * step(-.95, -.55, z) * (1 - step(.55, .95, z)))
def nose_(a, y, z): return z - (NOSE - .36 * (a / .85) ** 2.7 - .34 * clip(y - .57, 0, 1) - .20 * clip(.36 - y, 0, 1))
def tail_(a, y, z): return -(z - (TAIL + .15 * (a / .85) ** 3 + .20 * clip(.84 - y, 0, 1) + .55 * clip(.36 - y, 0, 1)))

def shell(x, y, z):
    """The car without any openings."""
    a = np.abs(x); s = sides(a, y, z); hip = .725 - .022 * z                                     # crease climbs towards the back
    over = (s * .80 + (y - hip) * .60)                                                          # leaning panel above the crease
    side = P.rmax(s, over, .016)
    bulge = .024 * (1 - step(.27, .315, a - .05 * (z - 1.2))) * step(.80, 1.0, z) * (1 - step(1.9, 2.1, z))
    top = (y - (TOP(z) - .045 * (a / .8) ** 2.4 + bulge)) * .97
    f = P.rmax(side, top, .040); f = P.rmax(f, nose_(a, y, z), .030); f = P.rmax(f, tail_(a, y, z), .022); f = P.rmax(f, .170 - y, .02)
    for ax, hx in ((AXF, .515), (AXR, .53)):                                                     # box flares: flat faces, crisp edge, leaning top
        d = ((np.abs(z - ax) / hx) ** 4 + (np.abs(y - R + .02) / .475) ** 4 + 1e-9) ** .25
        fl = P.rmax(a - (WIDE(ax) + .072 - .16 * clip(y - .56, 0, 1)), (d - 1) * .46, .022); fl = P.rmax(fl, .175 - y, .01); fl = P.rmax(fl, .50 - a, .01); f = P.rmin(f, fl, .014)
    lean = clip((y - .86) / .50, 0, 1.2)
    c = P.rmax(a - (.745 - .195 * lean - .012 * (z / 1.2) ** 2), plane(y, z, (.835, 1.03), (.83, .56)) + .05 * (a / .7) ** 2.2, .040)
    c = P.rmax(c, plane(y, z, (.905, -1.80), (.90, -.44)) + .035 * (a / .7) ** 2.2, .040); c = P.rmax(c, y - (1.362 - .030 * (a / .6) ** 2 - .040 * ((z + .25) / .8) ** 2), .075); c = P.rmax(c, .65 - y, .01); c = P.rmax(c, -1.86 - z, .01)
    return P.rmin(f, c, .018)

def lampF(a, y): return P.rmax(np.abs(a - .60) - .215, np.abs(y - (.590 + .10 * (a - .60))) - .034, .012)
def lampR(a, y): return P.rmax(a - .765, np.abs(y - .745) - .046, .012)
def cuts(x, y, z):
    a = np.abs(x); n, t = nose_(a, y, z), tail_(a, y, z); s = sides(a, y, z); deep = lambda b, q, d: P.rmax(b, -(q + d), .014)
    mouth = P.rmax(np.abs(y - .400) - .088, a + .55 * np.abs(y - .400) - .515, .018)
    duct = P.rmax(np.abs(a - .690 - .10 * (y - .38)) - .062, np.abs(y - .375) - .115, .020)
    b = [deep(lampF(a, y), n, .060), deep(mouth, n, .110), deep(duct, n, .080), deep(P.rmax(np.abs(y - .570) - .010, a - .355, .006), n, .022),
         deep(lampR(a, y), t, .050), P.rmax(P.rmax(a - .56, y - .315, .02), z + 1.93, .02)]
    q = z - 1.28 + .30 * (a - .34); b.append(P.rmax(P.rmax(np.abs(a - .345) - .090, np.abs(q) - .150, .022), TOP(z) - .050 - y, .008))                      # bonnet outlets
    b.append(P.rmax(P.rmax(np.abs(z - .815 + .25 * (y - .45)) - .026, np.abs(y - .47) - .125, .012), .77 - a, .008))                                       # slot behind the front wheel
    for ax in (AXF, AXR): b.append(P.rmax(np.hypot(z - ax, y - R) - .388, .50 - a, .02))
    return np.minimum.reduce(b)
def body(x, y, z): return P.rmax(shell(x, y, z), -cuts(x, y, z), .012)

def wing(x, y, z):
    a = np.abs(x); q = z + 2.03; m = y - 1.165 - .13 * q + .9 * q * q; blade = P.rmax(P.rmax(np.abs(m) - .012, np.abs(q) - .130, .011), a - .775, .008)
    gurney = P.rmax(P.rmax(np.abs(q + .122) - .006, np.abs(m - .014) - .018, .004), a - .775, .004)
    plate = P.rmax(P.rmax(np.abs(a - .783) - .008, np.abs(y - 1.135 - .10 * q) - .070, .007), np.abs(q + .02 - .35 * (y - 1.135)) - .155, .03)
    return np.minimum(np.minimum(blade, gurney), plate)
def mirror(x, y, z):
    a = np.abs(x); k = (z - .60) / .10; s = P.rmax(np.abs(a - .935 + .02 * k) - (.092 - .020 * clip(k, 0, 1)), np.abs(y - .962) - (.050 - .022 * clip(k, 0, 1) ** 1.5), .030); s = P.rmax(s, np.abs(z - .605) - .072, .018)
    arm = P.rmax(P.rmax(np.abs(y - .900 - .22 * (a - .76)) - .011, np.abs(z - .60) - .030, .009), np.maximum(a - .90, .70 - a), .01); return P.rmin(s, arm, .010)

if __name__ == "__main__":
    t = time.time()
    for name, F, lo, hi, vox in (("body", body, (-1.0, .1, -2.4), (1.0, 1.45, 2.4), .0082), ("wing", wing, (-.82, 1.02, -2.25), (.82, 1.26, -1.83), .0055), ("mirror", mirror, (-1.08, .85, .48), (1.08, 1.05, .72), .0055)):
        V, T, N = P.solid(F, lo, hi, vox); d = shell(*V.astype(float).T) + .009 if name == "body" else np.ones(len(V))
        np.savez(f"{OUT}/{name}.npz", V=V.astype("f4"), T=T.astype("u4"), N=N.astype("f4"), D=d.astype("f4")); print(name, len(V), len(T), f"{time.time() - t:.1f}s", flush=True)
