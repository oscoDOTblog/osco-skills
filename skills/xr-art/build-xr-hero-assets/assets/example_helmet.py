"""Worked example: a racing helmet with a visor that opens. Original design, 0.28 m wide, front = +Y.

    blender -b --factory-startup --python-exit-code 1 -P assets/example_helmet.py -- out/helmet [review=1]

Order of work: measurements, one formula for the body, panels cut out of it, hardware, materials, sockets."""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import bpy
import numpy as np
from mathutils import Matrix, Vector
import kit as K, panels as P

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
OUT = next((a for a in ARGS if "=" not in a), "out/helmet"); REVIEW = "review=1" in ARGS; TAU = 2 * math.pi

# ---------------------------------------------------------------- 1. measurements: every part reads its key positions from here
WALL = .0055                                     # thickness of the shell
PIVOT_Y, PIVOT_Z = .012, .018                    # hinge of the visor
WINDOW = [(-.150, .058), (0, .066), (.150, .058), (.176, .030), (.160, -.012), (.075, -.034), (0, -.037), (-.075, -.034), (-.160, -.012), (-.176, .030)]      # angle x .14 m, height
RIM_Z = -.112                                    # lower edge
FAN = P.Fan(0, .14, back=.26, depth=.24)         # unrolls the front of the helmet
TOP = P.Planar((0, 0, 0), (1, 0, 0), (0, 1, 0), back=.24, depth=.22)


# ---------------------------------------------------------------- 2. the body as one formula, negative inside
def ball(x, y, z, c, r):
    q = np.stack([(x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]]); k = np.sqrt((q ** 2).sum(0)); g = np.sqrt(((q / np.reshape(r, (3,) + (1,) * np.ndim(x))) ** 2).sum(0)); return k * (k - 1) / np.maximum(g, 1e-9)


def F(x, y, z):
    x = np.abs(x); a = P.rmin(ball(x, y, z, (0, -.010, .018), (.127, .153, .137)), ball(x, y, z, (0, .034, -.062), (.103, .128, .078)), .055)
    a = a - .0042 * (1 - P.sstep(.016, .030, x)) * P.sstep(.02, .09, z)                                            # spine over the crown
    return a + .0034 * (1 - P.sstep(-.070, -.058, z - .16 * (y - .05)))      # the lower band steps in


def window(u, z, grow=0.0):
    """Distance to the outline of the opening in the unrolled plane (negative inside)."""
    O = P.fillet(WINDOW, .022, 10); A, B = O, np.roll(O, -1, 0); q = np.stack([u, z], -1); d = np.full(np.shape(u), 9.0); s = np.zeros(np.shape(u), bool)
    for a, b in zip(A, B):
        e = b - a; w = q - a; t = np.clip((w @ e) / (e @ e), 0, 1); d = np.minimum(d, np.hypot(w[..., 0] - t * e[0], w[..., 1] - t * e[1])); c = (a[1] > z) != (b[1] > z); s ^= c & (u < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1] + 1e-12) + a[0])
    return np.where(s, -d, d) - grow


def F_shell(x, y, z):
    """Hollow shell with the opening for the face and a rolled lower edge."""
    a = F(x, y, z); a = P.rmax(a, -(a + WALL), .0012); a = P.rmax(a, RIM_Z + .10 * (y - .02) ** 2 / .1 - z, .0016)
    u = np.arctan2(x, y) * .14; near = (y > -.05) & (np.abs(z) < .10); w = np.full(np.shape(x), -9.0); w[near] = -window(u[near], z[near]); return P.rmax(a, w, .0014)


# ---------------------------------------------------------------- 3. materials: a base, then layers from fine to coarse
def paint():
    m = K.M("Paint", (.62, .60, .55), .28, Coat_Weight=1.0, Coat_Roughness=.06); p = m.n("SeparateXYZ", Vector=m.coord()); x, y, z = p.outputs[0], p.outputs[1], p.outputs[2]
    ax = m.math("ABSOLUTE", x); inside = lambda v, a, b: m.math("MULTIPLY", m.math("GREATER_THAN", v, a), m.math("LESS_THAN", v, b)); low = m.math("SUBTRACT", z, m.math("MULTIPLY", y, .16))
    c = m.mix(inside(ax, .019, .046), (.62, .60, .55), (.62, .075, .020)); c = m.mix(inside(ax, .050, .055), c, (.030, .055, .075)); c = m.mix(m.math("LESS_THAN", low, -.066), c, (.030, .055, .075)); m.base(c)
    m.rough_var(.22, .36, 60); m.wear((.30, .30, .29), .6, 220); m.dust((.17, .14, .10), .22, 30); m.bump(m.noise(900, 2), .05, .0002); return m.mat


def build():
    K.reset(); K.collection("HELMET"); black = K.M("Rubber", (.018, .018, .019), .72).micro(900, .25).mat; steel = K.M("Steel", (.56, .55, .53), .30, 1.0).rough_var(.22, .42, 200).mat; dark = K.M("Grille", (.022, .024, .027), .55).micro().mat; body = paint()
    foam = K.M("Lining", (.035, .036, .040), .95); foam.bump(foam.noise(1400, 2), .5, .0006); web = K.M("Webbing", (.05, .052, .056), .85); web.bump(web.n("TexWave", Vector=web.coord("UV"), Scale=380).outputs[0], .6, .0004)

    # shell, lining, edge trim
    s = P.solid(F_shell, (-.145, -.18, -.135), (.145, .18, .172), .0021); P.build("shell", *s, body)
    def F_lining(x, y, z): a = F(x, y, z) + WALL + .0004; a = P.rmax(a, -(a + .016), .004); a = P.rmax(a, RIM_Z + .006 - z, .004); u = np.arctan2(x, y) * .14; near = (y > -.05) & (np.abs(z) < .11); w = np.full(np.shape(x), -9.0); w[near] = -window(u[near], z[near], .006); return P.rmax(a, w, .005)
    s = P.solid(F_lining, (-.135, -.17, -.125), (.135, .17, .16), .0032); P.build("lining", *s, foam.mat)
    a = np.linspace(0, 2 * math.pi, 180, endpoint=False); ring = np.stack([np.sin(a) * .1, np.cos(a) * .12 - .0, np.full(180, RIM_Z)], 1); ring[:, 2] = RIM_Z + .10 * (ring[:, 1] - .02) ** 2 / .1
    for _ in range(12): q, _n = P.snap_to(F, ring); ring[:, :2] = q[:, :2]; ring[:, 2] = RIM_Z + .10 * (ring[:, 1] - .02) ** 2 / .1
    K.sweep("edge_trim", ring - np.concatenate([_n[:, :2] * WALL / 2, np.zeros((180, 1))], 1), r=.0046, m=black, seg=12, closed=True, up=(0, 0, 1))

    # visor: its own moving part, a second skin just outside the shell
    v = K.node("visor", (0, PIVOT_Y, PIVOT_Z)); bpy.context.view_layer.update(); tint = K.M("VisorGlass", (.055, .080, .095), .05, Transmission_Weight=1.0, IOR=1.35).mat; local = lambda V: V - np.array([0, PIVOT_Y, PIVOT_Z]); outline = P.fillet(WINDOW, .022, 10); out = outline * [1.045, 1.0] + np.sign(outline - [0, .012]) * [0, .0052]
    g = P.panel(P.Surface(F, FAN, offset=.0016), [out], r=.0007, flange=0, slab=.0022, H=.02, lmax=.02); P.build("visor_glass", local(g.V), g.F, g.N, tint, parent=v)
    e = g.rings[0]; K.sweep("visor_frame", local(e.P - e.N * .0004), r=1, prof=[(-.0018, -.0016), (.0018, -.0016), (.0018, .0014), (-.0018, .0014)], m=black, closed=True, parent=v)
    for sx in (-1, 1):
        p, n = P.snap_to(F, [(sx * .13, PIVOT_Y, PIVOT_Z)]); p, n = p[0], n[0]; M = K.frame_matrix(p - n * .001 - np.array([0, PIVOT_Y, PIVOT_Z]), n)
        K.lathe("pivot_disc", [(0, 0), (.0235, 0), (.0235, .0040), (.0215, .0058), (.0165, .0058), (.0155, .0046), (0, .0046)], dark, 64, parent=v).matrix_local = M
        K.fastener("button", .0125, p + n * .0036 - np.array([0, PIVOT_Y, PIVOT_Z]), n, steel, parent=v)
        for k in range(3): a = k * TAU / 3 + .5; q = Matrix.Translation(M.translation) @ M.to_3x3().to_4x4() @ Vector((math.cos(a) * .0190, math.sin(a) * .0190, .0056)); K.fastener("cap", .0040, q, n, steel, parent=v)
    tab, tn = P.Surface(F, FAN, offset=.0040).lift(np.array([[0, -.0375]])); K.box("visor_tab", (.026, .0042, .0050), local(tab[0]), r=.0012, m=black, parent=v)

    # vents cut as panels out of the same body, so they follow its curve
    for sx in (-1, 1):
        o = P.fillet([(sx * .024, .062), (sx * .046, .054), (sx * .050, .004), (sx * .030, .010)], .004); c = P.panel(P.Surface(F, TOP, offset=.0052), [o], r=.0022, flange=.0060); P.build("crown_vent", c.V, c.F, c.N, dark)
        for y in (.020, .030, .040): q, n = P.Surface(F, TOP, offset=.0053).lift(np.array([[sx * .038, y]])); K.box("slot", (.0150, .0032, .0012), q[0], K.frame_matrix(q[0], n[0], (0, 1, 0)).to_euler(), r=.0004, m=black)
    o = P.fillet([(-.050, -.064), (.050, -.064), (.040, -.090), (-.040, -.090)], .006); c = P.panel(P.Surface(F, FAN, offset=.0024), [o], r=.0018, flange=.0050); P.build("chin_vent", c.V, c.F, c.N, dark)
    for u in np.linspace(-.036, .036, 7): q, n = P.Surface(F, FAN, offset=.0026).lift(np.array([[u, -.077]])); K.box("chin_slot", (.0052, .0150, .0014), q[0], K.frame_matrix(q[0], n[0]).to_euler(), r=.0005, m=black)

    # chin strap, sewn
    sp = [(-.092, .000, -.070), (-.082, .026, -.112), (-.040, .044, -.139), (0, .048, -.146), (.040, .044, -.139), (.082, .026, -.112), (.092, .000, -.070)]; K.strap("strap", sp, .021, .0022, web.mat, normals=[(-1, 0, 0), (-.8, .1, -.6), (-.3, .1, -1), (0, .1, -1), (.3, .1, -1), (.8, .1, -.6), (1, 0, 0)])
    for sx in (-1, 1): K.weld("d_ring", [(sx * .054 + math.cos(a) * .0105, .0415, -.1330 + math.sin(a) * .0105) for a in np.linspace(0, TAU, 40, endpoint=False)], .0014, steel, pitch=.02)

    K.socket("head", (0, -.01, .0)); K.socket("visor_hinge", (0, PIVOT_Y, PIVOT_Z)); bpy.context.view_layer.update()
    c = K.SDF((-.15, -.18, -.14), (.15, .18, .17), .02); c.add(F(c.p[..., 0], c.p[..., 1], c.p[..., 2]).astype(np.float32)); o = c.mesh("COL_helmet"); o.hide_render = True


if __name__ == "__main__":
    build(); K.stats(); K.save(OUT + "/helmet.blend")
    if REVIEW: K.review(OUT + "/review", close=[("vent", (.16, .22, .26), (.03, .03, .13), 26), ("hinge", (.36, .10, .06), (.12, PIVOT_Y, PIVOT_Z), 18)])
