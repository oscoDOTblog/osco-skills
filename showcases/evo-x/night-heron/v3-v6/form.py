"""The body of Night Heron V3 to V6 as one formula, and the outlines that cut it into doors, hood, trunk and windows.
+Z front, +Y up, +X the car's left. Metres. The driver sits on the right, at -X."""
import os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); ART = HERE + "/../../../../skills/xr-art/"; sys.dont_write_bytecode = True; sys.path[:0] = [ART + "build-xr-hero-assets/scripts"]
import numpy as np
import bpy  # before mathutils
import panels as P
from scipy.interpolate import PchipInterpolator
OUT = HERE + "/out"; os.makedirs(OUT, exist_ok=True)

# axles, wheel radius, tire centre, half tire width, front and back end
AXF, AXR, R, TRACK, TIRE, NOSE, TAIL = 1.42, -1.36, .345, .842, .132, 2.27, -2.20
ARCH = .402
def curve(xs, ys): f = PchipInterpolator(xs, ys); return lambda t: f(np.clip(t, xs[0], xs[-1]))
TOP = curve([-2.3, -2.19, -2.08, -1.95, -1.7, -1.0, 0, .75, 1.05, 1.45, 1.8, 2.05, 2.3], [.985, .985, .955, .925, .908, .892, .864, .842, .826, .788, .744, .702, .650])   # kicks up into a ducktail
WIDE = curve([-2.3, -2.0, -1.65, -1.36, -.9, 0, .9, 1.4, 1.75, 2.05, 2.3], [.80, .845, .872, .878, .846, .826, .836, .864, .858, .820, .74])
def plane(y, z, p, n): n = np.hypot(*n), n; return ((y - p[0]) * n[1][0] + (z - p[1]) * n[1][1]) / n[0]
step, clip, rmax, rmin = P.sstep, np.clip, P.rmax, P.rmin

def sides(a, y, z): return a - (WIDE(z) - .055 * clip((.46 - y) / .30, 0, 1) ** 2 - .040 * np.exp(-((y - .45 - .05 * z) / .115) ** 2) * step(-.95, -.55, z) * (1 - step(.45, .90, z)))
def nose_(a, y, z): return z - (NOSE - .38 * (a / .86) ** 2.7 - .42 * clip(y - .56, 0, 1) - .30 * clip(.33 - y, 0, 1))
def tail_(a, y, z): return -(z - (TAIL + .15 * (a / .86) ** 3 + .24 * clip(.84 - y, 0, 1) + .62 * clip(.38 - y, 0, 1) - .10 * clip(y - .90, 0, 1)))
def house(a, y, z):
    """The cabin above the shoulder line."""
    lean = clip((y - .86) / .50, 0, 1.2)
    c = rmax(a - (.748 - .205 * lean - .012 * (z / 1.2) ** 2), plane(y, z, (.835, 1.05), (.83, .56)) + .05 * (a / .7) ** 2.2, .040)
    c = rmax(c, plane(y, z, (.905, -1.82), (.90, -.44)) + .035 * (a / .7) ** 2.2, .040)
    c = rmax(c, y - (1.334 - .030 * (a / .6) ** 2 - .040 * ((z + .25) / .8) ** 2), .070); c = rmax(c, .65 - y, .01); return rmax(c, -1.88 - z, .01)
def flares(a, y, z):
    f = np.full(np.shape(a), 9.) if np.shape(a) else 9.
    for ax, hx, out in ((AXF, .545, .122), (AXR, .575, .128)):                                   # wide box flares: flat faces, crisp edge, leaning top
        d = ((np.abs(z - ax) / hx) ** 4 + (np.abs(y - R + .02) / .470) ** 4 + 1e-9) ** .25
        q = rmax(a - (WIDE(ax) + out - .20 * clip(y - .55, 0, 1) - .10 * clip(.30 - y, 0, 1)), (d - 1) * .46, .018); q = rmax(q, .170 - y, .01); f = np.minimum(f, rmax(q, .50 - a, .01))
    return f
def scoop(a, y, z):                                                                              # roof intake, open to the front
    k = clip((.16 - z) / .44, 0, 1); s = rmax(a - (.165 - .055 * k), y - (1.334 + .062 * (1 - k ** 1.6) - .040 * ((z + .25) / .8) ** 2), .022); s = rmax(s, z - .165, .012); return rmax(rmax(s, -.30 - z, .02), 1.25 - y, .01)

def shell(x, y, z):
    """The car without any openings."""
    a = np.abs(x); s = sides(a, y, z); hip = .722 - .026 * z                                     # crease climbs towards the back
    side = rmax(s, s * .78 + (y - hip) * .62, .012)                                              # panel leans in above the crease
    bulge = .030 * (1 - step(.265, .310, a - .06 * (z - 1.2))) * step(.86, 1.06, z) * (1 - step(1.85, 2.08, z)) + .010 * (1 - step(.055, .075, a)) * step(1.55, 1.70, z) * (1 - step(1.95, 2.12, z))
    f = rmax(side, (y - (TOP(z) - .045 * (a / .8) ** 2.4 + bulge)) * .97, .034); f = rmax(f, nose_(a, y, z), .024); f = rmax(f, tail_(a, y, z), .016); f = rmax(f, .165 - y, .02)
    f = rmin(f, flares(a, y, z), .010); f = rmin(f, house(a, y, z), .016); return rmin(f, scoop(a, y, z), .010)

def lampF(a, y): return rmax(np.abs(a - .615) - .205, np.abs(y - (.578 + .17 * (a - .615))) - (.040 - .05 * (a - .615)), .010)
def lampR(a, y): return rmax(rmax(a - .775, .435 - a, .01), np.abs(y - .755) - .044, .012)
def mouth(a, y): return rmax(np.abs(y - .345) - .125, a - .505 - .30 * (y - .345), .022)         # wide lower intake, narrower at the bottom
def cuts(x, y, z):
    a = np.abs(x); n, t = nose_(a, y, z), tail_(a, y, z); deep = lambda b, q, d: rmax(b, -(q + d), .012)
    duct = rmax(np.abs(a - .682 - .13 * (y - .37)) - .064, np.abs(y - .365) - .130, .018)
    b = [deep(lampF(a, y), n, .070), deep(mouth(a, y), n, .150), deep(duct, n, .100), deep(rmax(np.abs(y - .5745) - .017, a - .375, .008), n, .040),
         deep(lampR(a, y), t, .055), deep(rmax(a - .435, np.abs(y - .755) - .020, .008), t, .020), rmax(rmax(a - .60, y - .335, .02), z + 1.90, .02),
         deep(rmax(np.abs(a - .705) - .055, np.abs(y - .455) - .085, .016), t, .045)]
    q = z - 1.30 + .34 * (a - .36); b.append(rmax(rmax(np.abs(a - .385) - .070, np.abs(q) - .165, .018), TOP(z) - .055 - y, .008))                           # side outlets of the hood
    b.append(rmax(rmax(a - .185 + .10 * (z - 1.3), np.abs(z - 1.36) - .165, .020), TOP(z) - .050 - y, .008))                                                    # radiator outlet in the middle
    b.append(rmax(rmax(np.abs(z - .940 + .16 * (y - .45)) - .036, np.abs(y - .47) - .155, .014), .800 - a, .008))                                                # behind the front wheel
    b.append(rmax(rmax(np.abs(z + .972 + .26 * (y - .605)) - .034, np.abs(y - .600) - .080, .014), .845 - a, .008))                                               # brake duct ahead of the rear wheel
    b.append(rmax(rmax(rmax(a - .128, np.abs(y - 1.349) - .021, .010), .02 - z, .004), 1.2 - y, .004))                                                           # roof scoop mouth
    for ax in (AXF, AXR): b.append(rmax(np.hypot(z - ax, y - R) - ARCH, .52 - a, .02))
    return np.minimum.reduce(b)
def body(x, y, z): return rmax(shell(x, y, z), -cuts(x, y, z), .009)

WZ, WY = -2.06, 1.255
def wing(x, y, z):
    a = np.abs(x); drop = .024 * step(.10, .60, a); q = z - WZ; m = y - WY + .16 * q - .9 * q * q + drop; blade = rmax(rmax(np.abs(m) - .013, np.abs(q) - .150, .012), a - .835, .008)
    q2 = z - WZ + .172; m2 = y - WY - .062 + .62 * q2 + drop; flap = rmax(rmax(np.abs(m2) - .010, np.abs(q2) - .046, .009), a - .835, .006)
    plate = rmax(rmax(np.abs(a - .842) - .008, np.abs(y - WY + .010 + .12 * q) - .112, .007), np.abs(q + .040 - .30 * (y - WY)) - .190, .035); return np.minimum(np.minimum(blade, flap), plate)
def mirror(x, y, z):
    a = np.abs(x); k = (z - .62) / .10; s = rmax(np.abs(a - .940 + .03 * k) - (.095 - .024 * clip(k, 0, 1)), np.abs(y - .958 - .10 * (a - .94)) - (.047 - .022 * clip(k, 0, 1) ** 1.5), .020); s = rmax(s, np.abs(z - .625) - .075, .014)
    arm = rmax(rmax(np.abs(y - .897 - .24 * (a - .76)) - .010, np.abs(z - .62) - .032, .008), np.maximum(a - .90, .70 - a), .01); return rmin(s, arm, .008)

# ---------------------------------------------------------------- outlines. Sides use (z, y), top uses (x, z)
def arc(c, r, a0, a1, n=12): t = np.radians(np.linspace(a0, a1, n + 1)); return [(c + r * np.cos(q), R + r * np.sin(q)) for q in t]
DOOR_F = [(.842, .885), (.838, .68), (.806, .50), (.780, .30), (.755, .232), (-.092, .232), (-.092, 1.262), (.300, 1.252), (.400, 1.220)]
EDGE_R = [(AXR + (.575 + .016) * (1 - ((y - .325) / (.470 + .023)) ** 4) ** .25, y) for y in np.linspace(.34, .795, 22)]                           # the rear door ends just ahead of the flare
DOOR_R = [(-.098, .232), (-.752, .232)] + EDGE_R + [(-1.030, .905), (-.835, 1.222), (-.620, 1.252), (-.098, 1.262)]
GLASS_F = [(.790, .908), (.388, 1.186), (.292, 1.216), (-.040, 1.226), (-.040, .918)]
GLASS_R = [(-.150, .920), (-.150, 1.226), (-.610, 1.214), (-.800, 1.186), (-.965, .934)]
GLASS_Q = [(-1.058, .938), (-.888, 1.178), (-.965, 1.142), (-1.350, .966)]
SCREEN = [(-.648, .915), (.648, .915), (.520, .400), (-.520, .400)]
REAR = [(-.590, -1.680), (.590, -1.680), (.490, -1.035), (-.490, -1.035)]
HOOD = [(-.690, 1.045), (.690, 1.045), (.690, 1.40), (.650, 1.75), (.585, 2.035), (-.585, 2.035), (-.650, 1.75), (-.690, 1.40)]
ROUND = dict(DOOR_F=.018, DOOR_R=.018, GLASS_F=.028, GLASS_R=.028, GLASS_Q=.020, SCREEN=.055, REAR=.060, HOOD=.050)

def far(poly, r, u, v):
    """Signed distance to a rounded outline, negative inside."""
    q = P.dense(P.fillet(poly, r), .012); Q = np.stack([u, v], 1); a, b = q, np.roll(q, -1, 0); d = b - a; L = (d * d).sum(1) + 1e-18; out = np.empty(len(Q))
    for s in range(0, len(Q), 20000):
        w = Q[s:s + 20000, None] - a[None]; t = np.clip((w * d).sum(2) / L, 0, 1); out[s:s + 20000] = np.sqrt(((w - t[..., None] * d) ** 2).sum(2)).min(1)
    return np.where(P.inside([q], Q), -out, out)
def region(name, V):
    """How far each point of the skin lies outside a panel."""
    x, y, z = V.T; r = ROUND.get(name, 0); poly = globals().get(name)
    if name in ("DOOR_F", "DOOR_R", "GLASS_F", "GLASS_R", "GLASS_Q"): return np.maximum(far(poly, r, z, y), .52 - np.abs(x))
    if name == "SCREEN": return np.maximum(far(poly, r, x, z), .84 - y)
    if name == "REAR": return np.maximum(far(poly, r, x, z), .88 - y)
    if name == "HOOD": return np.maximum(far(poly, r, x, z), TOP(z) - .085 - y)
    if name == "LID":                                                                             # top of the trunk and the panel between the rear lamps
        a = np.abs(x); back = np.where(y < .84, tail_(a, y, z) + .10, 9.); half = lambda y: .425 + .230 * step(.795, .845, y); slope = (half(y + 1e-4) - half(y - 1e-4)) / 2e-4; return np.maximum.reduce([(a - half(y)) / np.sqrt(1 + slope ** 2), z + 1.850, .600 - y, -back])
def slices(F, n=12):
    """The same formula, worked out in thin slices, so a fine grid fits into a few GB."""
    return lambda x, y, z: np.concatenate([F(x[i:i + n], y[i:i + n], z[i:i + n]).astype(np.float32) for i in range(0, len(x), n)]) if np.ndim(x) == 3 else F(x, y, z)

if __name__ == "__main__":
    t = time.time()
    for name, F, lo, hi, vox in (("body", body, (-1.03, .1, -2.45), (1.03, 1.45, 2.40), .0080), ("wing", wing, (-.88, 1.08, -2.36), (.88, 1.42, -1.80), .0055), ("mirror", mirror, (-1.08, .85, .50), (1.08, 1.05, .74), .0055)):
        V, T, N = P.solid(slices(F), lo, hi, vox); d = shell(*V.astype(float).T) + .008 if name == "body" else np.ones(len(V)); np.savez(f"{OUT}/{name}.npz", V=V.astype("f4"), T=T.astype("u4"), N=N.astype("f4"), D=d.astype("f4")); print(name, len(V), len(T), f"{time.time() - t:.1f}s", flush=True)
