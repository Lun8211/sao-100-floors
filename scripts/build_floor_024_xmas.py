"""Christmas town decorations of floor 24, after the accepted sheets in $F024_WORK_DIR/concept-xmas/
(fir-turnaround.png, fir-night.png, city-props.png, city-aerial.png) and the quotas of floors/floor-024/events/winter-night.md.

    blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_xmas.py [-- fir fir_low wreath ...]

Writes into docs/demos/floor-024/ (near file / _low file, triangle limits laptop / phone):
    xmas_fir             snowy fir in an iron-hooped barrel, 8.11 m with the star ring  31,088 / 9,204
    xmas_fir_mid         the same fir from 15 m on, laptop only                    14,000
    xmas_wreath          holly-and-reed wreath for a door                         250 / 150
    xmas_rail_ribbon     red ribbon, rope and three lamps for one railing bay     400 / 240
    xmas_window_candle   glass candle lamp for a window sill                      150 / 80
    xmas_icicles         one run of icicles under an eave                         150 / 80
    xmas_snowman         snowman with fisherman's hat, striped scarf, oar arms   1200 / 600
    xmas_gifts           three roped crates and a net bundle                      400 / 200

Blender axes: Z up, front at -Y (+Z in glTF), west at -X. Metres; origin at the middle of the foot of each piece, except
the hanging pieces (wreath: the hanging loop; rail ribbon: middle of the rail top; icicles: middle of the eave line;
window candle: its foot). Every file holds one picture, a 128 px colour palette: each face takes one flat colour and the
light and shade come from the vertex colour `shade`, as in floor_024_lakeworks.py. Materials: XmasPaint, XmasNeedles
(two-sided), XmasBrass, XmasGlass and XmasGlow (emissive); every ornament of a kind shares them.

The fir's root node carries extras `xmas_fir`: `hook` (glTF point on the low west branch for the quest hook),
`lights` (glTF centres of the storm-lantern glass, for point lights or glow sprites), `star` (centre of the compass star).
An empty node Hook_West sits at the hook point too."""
import math
import shutil
import subprocess
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import floor_024_lakeworks as lw  # noqa: E402
from floor_024_lakeworks import Geo  # noqa: E402

OUT = Path(__file__).resolve().parents[1] / "docs/demos/floor-024"
TAU = 2 * math.pi

PAL = dict(
    fir_dark="27432A", fir="345F33", fir_light="4F7F42", fir_tip="6C9852", snow="F2F5F8", bark="54392A",
    red="BF3A2E", red_dark="8E2622", cream="EFE5CF", brass="D9B65A", brass_dark="8A6A28", teal="3E9E98",
    shell="EAD9BC", shell_rib="D4B994", wood="C0925C", wood_dark="6E4D30", rope="C6A670", net="D9C8A0",
    glow="FFD27A", candle="F1D27E", flame="FFB040", ice="CDE5F2", holly="2E6A38", berry="B5262A",
    straw="D3B061", straw_dark="A9873F", navy="33457A", navy_dark="243258", carrot="E8742A", coal="2B2A2E",
    snowman="F5F7FA", sack="E3D5B4", glass="E8F2F0", iron="4A4A4E", pine="3F7040",
    gold="F2CC58", ball_green="3B7D48", kraft="D6AC78", wood_mid="B07F4C", snow_shade="CBD8E8",
)
NAMES = list(PAL)
GRID = 8  # cells across and down, 16 px each


def hexrgb(code):
    return np.array([int(code[i:i + 2], 16) for i in (0, 2, 4)], float) / 255


def palette():
    px = np.ones((GRID * 16, GRID * 16, 3))
    for i, n in enumerate(NAMES):
        r, c = divmod(i, GRID)
        px[r * 16:(r + 1) * 16, c * 16:(c + 1) * 16] = hexrgb(PAL[n]) ** 2.2  # lw.image stores linear values
    return px


def uv(name):
    r, c = divmod(NAMES.index(name), GRID)
    return ((c + .5) / GRID, 1 - (r + .5) / GRID)  # lw.image flips the rows: row 0 is the top of the picture


# ---------- small geometry ----------

def rz(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def rx(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def ry(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def face(g, pts, col, mat="XmasPaint", shade=1.0, ref=None, up=None, smooth=True):
    """One face of a flat colour. ref: a point inside the solid, the face is turned to look away from it.
    up: a direction the face should look towards."""
    pts = [np.asarray(p, float) for p in pts]
    n = np.cross(pts[1] - pts[0], pts[2] - pts[0])
    if len(pts) == 4:
        n = n + np.cross(pts[2] - pts[0], pts[3] - pts[0])
    want = None
    if ref is not None:
        want = np.mean(pts, 0) - np.asarray(ref, float)
    if up is not None:
        want = np.asarray(up, float)
    if want is not None and n.dot(want) < 0:
        pts = pts[::-1]
        if isinstance(shade, (list, tuple)):
            shade = shade[::-1]
    sh = list(shade) if isinstance(shade, (list, tuple)) else [shade] * len(pts)
    g.face(pts, [uv(col)] * len(pts), mat, sh, smooth)


class Place:
    """Adds faces to g through a rotation and an offset."""

    def __init__(self, g, rot=None, at=(0, 0, 0), scale=1.0):
        self.g, self.rot, self.at, self.s = g, np.eye(3) if rot is None else rot, np.asarray(at, float), scale

    def p(self, v):
        return self.rot @ (np.asarray(v, float) * self.s) + self.at

    def face(self, pts, col, mat="XmasPaint", shade=1.0, ref=None, up=None, smooth=True):
        face(self.g, [self.p(v) for v in pts], col, mat, shade, None if ref is None else self.p(ref),
             None if up is None else self.rot @ np.asarray(up, float), smooth)


def lathe(P, prof, sides, col, mat="XmasPaint", shade=None, phase=0.0, colfn=None, smooth=True):
    """Revolve (radius, height) round local Z; prof runs from the bottom centre up and round to the top."""
    ring = [(math.cos(phase + TAU * i / sides), math.sin(phase + TAU * i / sides)) for i in range(sides + 1)]
    for j in range(len(prof) - 1):
        (r0, h0), (r1, h1) = prof[j], prof[j + 1]
        s0 = shade[j] if shade else 1.0
        s1 = shade[j + 1] if shade else 1.0
        ref = (0, 0, (h0 + h1) / 2)
        for i in range(sides):
            (c0, n0), (c1, n1) = ring[i], ring[i + 1]
            q = [(c0 * r0, n0 * r0, h0), (c1 * r0, n1 * r0, h0), (c1 * r1, n1 * r1, h1), (c0 * r1, n0 * r1, h1)]
            sh = [s0, s0, s1, s1]
            c = colfn(j, i) if colfn else col
            if r0 < 1e-6:
                q, sh = [q[0], q[2], q[3]], [s0, s1, s1]
            elif r1 < 1e-6:
                q, sh = q[:3], [s0, s0, s1]
            # The ring centre is a poor reference for flat discs: use the profile direction instead.
            d = np.array([0, 0, h1 - h0]) if abs(h1 - h0) > 1e-6 else None
            out = np.array([(c0 + c1) / 2, (n0 + n1) / 2, 0])
            if d is not None and abs(r1 - r0) < abs(h1 - h0) * 3:
                P.face(q, c, mat, sh, ref=ref, smooth=smooth)
            else:
                # a disc or a near-flat ring: normal = tangent x profile direction
                t = np.array([-(n0 + n1) / 2, (c0 + c1) / 2, 0])
                dp = out * (r1 - r0) + np.array([0, 0, h1 - h0])
                P.face(q, c, mat, sh, up=np.cross(t, dp), smooth=smooth)


def sphere(P, r, sides, rows, col, mat="XmasPaint", squash=1.0, lit=(.7, 1.0), colfn=None):
    prof = [(r * math.sin(math.pi * k / rows), r * squash * (1 - math.cos(math.pi * k / rows))) for k in range(rows + 1)]
    prof[0], prof[-1] = (0, prof[0][1]), (0, prof[-1][1])
    shade = [lit[0] + (lit[1] - lit[0]) * k / rows for k in range(rows + 1)]
    lathe(P, prof, sides, col, mat, shade, colfn=colfn)


def tube(P, path, r, sides, col, mat="XmasPaint", colfn=None, closed=False, flat=None, shade=1.0):
    """A round (or flattened: flat = (width, thickness) with `flat_up` the width direction) rope along a path."""
    path = [np.asarray(p, float) for p in path]
    n = len(path)
    rings = []
    for k, p in enumerate(path):
        if closed:
            d = path[(k + 1) % n] - path[(k - 1) % n]
        else:
            d = path[min(k + 1, n - 1)] - path[max(k - 1, 0)]
        x, y, z = lw.frame(d)
        rad = r[k] if isinstance(r, (list, tuple, np.ndarray)) else r
        rings.append([p + (y * math.cos(TAU * i / sides) + z * math.sin(TAU * i / sides)) * rad for i in range(sides)])
    segs = n if closed else n - 1
    for k in range(segs):
        a, b = rings[k], rings[(k + 1) % n]
        ref = (path[k] + path[(k + 1) % n]) / 2
        for i in range(sides):
            j = (i + 1) % sides
            c = colfn(k, i) if colfn else col
            P.face([a[i], a[j], b[j], b[i]], c, mat, shade, ref=ref)


def band(P, path, width, normal, col, mat="XmasPaint", twist=None, shade=1.0, both=True):
    """A flat ribbon along path, `width` across in the direction `normal` x tangent; both sides drawn."""
    path = [np.asarray(p, float) for p in path]
    edges = []
    for k, p in enumerate(path):
        d = lw.unit(path[min(k + 1, len(path) - 1)] - path[max(k - 1, 0)])
        nrm = np.asarray(normal(k) if callable(normal) else normal, float)
        side = lw.unit(np.cross(nrm, d))
        w = width(k) if callable(width) else width
        edges.append((p - side * w / 2, p + side * w / 2, nrm))
    for k in range(len(path) - 1):
        (a0, a1, n0), (b0, b1, _) = edges[k], edges[k + 1]
        P.face([a0, a1, b1, b0], col, mat, shade, up=n0)
        if both:
            P.face([a0, a1, b1, b0], col, mat, shade * .8 if not isinstance(shade, list) else shade, up=-n0)


def box(P, center, size, col, mat="XmasPaint", rot=None, shade=(.78, 1.0)):
    c = np.asarray(center, float)
    h = np.asarray(size, float) / 2
    R = np.eye(3) if rot is None else rot
    for axis in range(3):
        for sgn in (-1, 1):
            o = [i for i in range(3) if i != axis]
            pts = []
            for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                q = np.zeros(3)
                q[axis], q[o[0]], q[o[1]] = sgn * h[axis], u * h[o[0]], v * h[o[1]]
                pts.append(c + R @ q)
            s = shade[1] if (axis == 2 and sgn > 0) else (shade[0] * .8 if axis == 2 else shade[0] + (shade[1] - shade[0]) * .5 * (1 + (q[2] > 0)))
            sh = [shade[0] + (shade[1] - shade[0]) * (0.5 + 0.5 * ((R.T @ (p - c))[2] / max(h[2], 1e-6))) for p in pts]
            if axis == 2:
                sh = [s] * 4
            P.face(pts, col, mat, sh, ref=c, smooth=False)


def bipyramid(P, at, r, col, mat="XmasPaint", sides=4, h=None):
    """A tiny gem: coal, berries, knobs."""
    at = np.asarray(at, float)
    h = r if h is None else h
    ring = [at + (r * math.cos(TAU * i / sides), r * math.sin(TAU * i / sides), 0) for i in range(sides)]
    for i in range(sides):
        a, b = ring[i], ring[(i + 1) % sides]
        P.face([a, b, at + (0, 0, h)], col, mat, 1.0, ref=at, smooth=False)
        P.face([a, b, at - (0, 0, h)], col, mat, .7, ref=at, smooth=False)


# ---------- materials ----------

def materials(needles=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    img = lw.image("xmas_palette", palette())
    lw.material("XmasPaint", img, rough=.85)
    lw.material("XmasBrass", img, rough=.38, metal=.7)
    lw.material("XmasGlass", img, rough=.12, two_sided=True)
    pane = lw.material("XmasPane", img, rough=.05, two_sided=True)
    pane.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = .3
    pane.blend_method = "BLEND"
    glow = lw.material("XmasGlow", img, rough=.3, two_sided=True)
    sh = glow.node_tree.nodes["Principled BSDF"]
    sh.inputs["Emission Color"].default_value = (*hexrgb("FFB45A"), 1)
    sh.inputs["Emission Strength"].default_value = 1.2
    if needles:
        lw.material("XmasNeedles", img, rough=.9, two_sided=True)


ORDER = ["XmasNeedles", "XmasPaint", "XmasBrass", "XmasGlass", "XmasPane", "XmasGlow"]


def mesh(g, name, sharp=40):
    return g.mesh(name, [m for m in ORDER if any(f[2] == m for f in g.faces)], sharp=sharp)


def gl(p):
    """Blender point to glTF (x, z, -y)."""
    return [round(float(p[0]), 3), round(float(p[2]), 3), round(float(-p[1]), 3)]


# ---------- ornaments (local: hanging point at the origin, body below, front -Y) ----------

def bell(P, low):
    s = 8 if low else 10
    prof = [(0, -.28), (.13, -.28), (.135, -.26), (.11, -.22), (.075, -.13), (.06, -.06), (.035, -.03), (0, -.025)]
    if low:
        prof = [(0, -.28), (.13, -.28), (.10, -.20), (.06, -.07), (0, -.03)]
    lathe(P, prof, s, "brass", "XmasBrass", [.55] + [.7 + .3 * k / len(prof) for k in range(len(prof) - 1)])
    if not low:
        bipyramid(P, (0, 0, -.29), .035, "brass_dark", "XmasBrass", 4)
        tube(P, [(0, 0, -.03), (0, 0, 0)], .012, 3, "rope")


def float_ball(P, low):
    r = .18
    P2 = Place(P.g, P.rot, P.p((0, 0, -.04 - 2 * r)), P.s)
    sphere(P2, r, 8 if low else 12, 5 if low else 8, "teal", "XmasGlass", lit=(.55, 1.05))
    k = 8 if low else 14
    loops = (0,) if low else (0, math.pi / 2)
    for a in loops:
        pts = [P2.p(rz(a) @ np.array([1.04 * r * math.sin(TAU * i / k), 0, r + 1.04 * r * math.cos(TAU * i / k)]) ) for i in range(k)]
        tube(Place(P.g), pts, .009, 3, "net", closed=True)
    pts = [P2.p(np.array([1.04 * r * math.cos(TAU * i / k), 1.04 * r * math.sin(TAU * i / k), r]) ) for i in range(k)]
    tube(Place(P.g), pts, .009, 3, "net", closed=True)
    if not low:
        tube(P, [(0, 0, -.045), (0, 0, 0)], .012, 3, "rope")


def shell(P, low):
    """Scallop: a ribbed fan facing -Y, hinge up."""
    cols, rows = (6, 2) if low else (10, 3)
    R = .24
    grid = []
    for i in range(rows + 1):
        t = i / rows
        row = []
        for j in range(cols + 1):
            a = -1.05 + 2.1 * j / cols
            rr = R * (.18 + .82 * t)
            rib = .018 * t * (1 if j % 2 else -1)
            row.append(np.array([rr * math.sin(a), -.07 * t * (1 - abs(a) / 1.6) + rib - .01, -.03 - rr * math.cos(a) * .95]))
        grid.append(row)
    for i in range(rows):
        for j in range(cols):
            q = [grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]]
            col = "shell" if j % 2 else "shell_rib"
            P.face(q, col, shade=[.85, .85, 1, 1], up=(0, -1, 0))
            P.face([v + (0, .02, 0) for v in q], "shell_rib", shade=.7, up=(0, 1, 0))
    box(P, (0, -.01, -.035), (.09, .03, .04), "shell_rib")


def conch(P, low):
    s = 5 if low else 8
    prof = [(0, -.36), (.03, -.33), (.07, -.25), (.10, -.15), (.11, -.10), (.085, -.07), (.05, -.04), (0, -.02)]
    if low:
        prof = [(0, -.36), (.06, -.27), (.11, -.12), (.06, -.05), (0, -.02)]
    lathe(P, prof, s, "shell", shade=[.75 + .25 * k / len(prof) for k in range(len(prof))],
          colfn=lambda j, i: "shell_rib" if (i + j) % 3 == 0 else "shell")
    if not low:
        tube(P, [(0, 0, -.025), (0, 0, 0)], .012, 3, "rope")


def lantern(P, low):
    """Small storm lantern, as on the sheet: brass foot, glowing glass, wide hat, ring. Returns its light centre (local)."""
    s = 6 if low else 8
    z0 = -.46
    lathe(P, [(0, z0), (.10, z0), (.105, z0 + .05), (.07, z0 + .07)], s, "brass", "XmasBrass", [.5, .6, .8, .8])
    lathe(P, [(.07, z0 + .07), (.095, z0 + .14), (.095, z0 + .22), (.07, z0 + .28)], s, "glow", "XmasGlow", [1, 1, 1, 1])
    hat = [(.065, z0 + .27), (.15, z0 + .31), (.08, z0 + .35), (.045, z0 + .39), (0, z0 + .41)]
    if low:
        hat = [(.065, z0 + .27), (.14, z0 + .31), (.05, z0 + .37), (0, z0 + .40)]
    lathe(P, hat, s, "brass", "XmasBrass", [.6, .9, .8, 1, 1][:len(hat)])
    if not low:
        for k in range(4):
            a = TAU * k / 4 + math.pi / 4
            d = np.array([math.cos(a), math.sin(a), 0])
            tube(P, [d * .072 + (0, 0, z0 + .07), d * .1 + (0, 0, z0 + .18), d * .072 + (0, 0, z0 + .28)], .008, 3, "brass_dark", "XmasBrass")
        ring = [np.array([.04 * math.sin(a), 0, -.02 + .035 * math.cos(a)]) for a in np.linspace(0, TAU, 8, endpoint=False)]
        tube(P, ring, .007, 3, "brass", "XmasBrass", closed=True)
    return np.array([0, 0, z0 + .18])


ORNAMENT = dict(bell=bell, float=float_ball, shell=shell, conch=conch, lantern=lantern)


# ---------- gifts ----------

def crate(P, at, size, turn, low, bow=True, lean=False):
    """A plank crate tied with red rope both ways, with a bow on top."""
    R = rz(turn)
    c = np.asarray(at, float) + (0, 0, size[2] / 2)
    box(P, c, size, "wood", rot=R, shade=(.62, 1.0))
    if not low and not lean:
        # dark plank seams: two thin battens on the front and an X brace
        w, d, h = size
        for x in (-w / 2 + .03, w / 2 - .03):
            box(P, c + R @ np.array([x, -d / 2 - .006, 0]), (.05, .014, h * .98), "wood_dark", rot=R)
    k = .012
    box(P, c, (size[0] + k, size[1] * .12, size[2] + k), "red", rot=R, shade=(.7, 1))
    box(P, c, (size[0] * .12, size[1] + k, size[2] + k), "red", rot=R, shade=(.7, 1))
    if bow:
        top = c + (0, 0, size[2] / 2 + .005)
        m = min(size[0], size[1])
        segs = 4 if low else 6
        for sgn in (-1, 1):
            loop = [top + R @ np.array([sgn * m * .16 * (1 - math.cos(math.pi * t)), 0, m * .14 * math.sin(math.pi * t)]) for t in np.linspace(0, 1, segs)]
            band(P, loop, m * .09, lambda k_, s=sgn: R @ np.array([0, 1, 0]), "red", both=not (low or lean))
        bipyramid(P, top + (0, 0, .015), m * .05, "red_dark", sides=3)


def bundle(P, at, r, low, lean=False):
    """Cream cloth bundle in a rope net, tied at the top with red cord."""
    Pb = Place(P.g, P.rot, P.p(at), P.s)
    s = (6 if low else 8) if lean else (7 if low else 10)
    prof = [(0, 0), (r * .8, .02), (r, r * .45), (r * .9, r * 1.0), (r * .45, r * 1.35), (r * .12, r * 1.45), (r * .2, r * 1.6), (0, r * 1.62)]
    if low:
        prof = [(0, 0), (r, r * .4), (r * .85, r * 1.05), (r * .15, r * 1.45), (0, r * 1.6)]
    lathe(Pb, prof, s, "sack", shade=[.6 + .4 * k / len(prof) for k in range(len(prof))],
          colfn=lambda j, i: "red" if j >= len(prof) - 3 and j < len(prof) - 1 and not low else "sack")
    k = 6 if lean else (8 if low else 10)
    for a in ((0,) if low else (0, math.pi / 2) if lean else (0, math.pi / 3, 2 * math.pi / 3)):
        pts = []
        for t in np.linspace(0, 1, k):
            z = .03 + t * r * 1.32
            rr = np.interp(z, [p[1] for p in prof], [p[0] for p in prof]) + .012
            pts.append(rz(a) @ np.array([rr, 0, z]))
        pts2 = [rz(math.pi) @ p for p in pts[::-1]]
        if lean and low:
            band(Pb, pts + pts2[1:], .02, (0, -1, 0), "net", both=False)
        else:
            tube(Pb, pts + pts2[1:], .01, 3, "net")


# ---------- the fir (v2 sheet: xmas_tree_v2_views.png / xmas_tree_v2_details.png) ----------

TIP_Z = 7.0             # top of the needles
STAR_Z = 7.62           # centre of the star ring
RING_R = .43            # star ring: centre line radius; tube radius below, so the top is at 8.11
RING_T = .045
BASE_R = 2.55
BARREL_H = .92
# The laptop's fir from some metres on: the tiers, ornaments and lights of the near fir in their places, with fewer rows and simpler
# ornaments. It counts as true, so what only asks for `low` builds the simple form.
MID = 2
# The quest hook keeps the point it had on the first fir (the quest and its tests read these).
HOOK = {False: [-2.1, .85, 0.0], True: [-2.057, .992, 0.0]}


def smooth01(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def tiers(low):
    count = 7 if low is True else 9
    out = []
    for k in range(count):
        t = k / (count - 1)
        z = 1.92 + (TIP_Z - .55 - 1.92) * (1 - (1 - t) ** 1.2)
        R = BASE_R * ((TIP_Z + .1 - z) / (TIP_Z + .1 - 1.92)) ** .9
        droop = .4 + .2 * R
        out.append((z, max(R, .4), droop, k * 2.39996))
    return out


def tier_point(z, R, droop, t, m):
    """A point on a tier: t from the trunk (0) to the tip (1); m the length factor of this column."""
    r = .1 + (R * m - .1) * t
    return r, z - droop * t ** 1.6


def lobe(u, sharp=.7):
    """Length factor across one lobe (u 0..1): round in the middle, shorter at the seams."""
    return math.sin(math.pi * u) ** sharp


def tier(g, z, R, droop, phase, low, rng, lights, balls, fringe=True):
    lobes = max(5, int(round(R * (4.2 if low is True else 5.2))))
    sub = 4 if low is True else 6
    cols = lobes * sub
    rows = 3 if low is True else 5
    keep = (0, 2, 5) if low == MID else range(rows + 1)
    jitter = [rng.uniform(.93, 1.05) for _ in range(lobes)]
    m = []
    for j in range(cols):
        u = (j % sub) / sub
        m.append((.8 + .2 * lobe(u)) * jitter[j // sub] * (1 - (.05 if j % 2 else 0)))
    greens = ["fir_dark", "fir", "fir_light", "fir_tip"]
    grid = []
    for i in range(rows + 1):
        t = i / rows
        row = []
        for j in range(cols):
            a = phase + TAU * j / cols
            mm = 1 - (1 - m[j]) * t ** 1.2
            r, zz = tier_point(z, R, droop, t, mm)
            row.append(np.array([r * math.cos(a), r * math.sin(a), zz]))
        grid.append(row)
    for i in range(rows):
        for j in range(cols):
            j2 = (j + 1) % cols
            q = [grid[i][j], grid[i][j2], grid[i + 1][j2], grid[i + 1][j]]
            level = min(3, int((i + .5) / rows * 3.4 + rng.uniform(-.3, .5)))
            if i not in keep:
                continue
            i1 = min(k for k in keep if k > i)
            if low == MID:
                level = min(3, int((i + i1) / 2 / rows * 3.4 + (j % 3 - 1) * .3))
            q = [grid[i][j], grid[i][j2], grid[i1][j2], grid[i1][j]]
            sh = [.42 + .5 * i / rows] * 2 + [.42 + .5 * (min(k for k in keep if k > i) if i in keep else i) / rows] * 2
            face(g, q, greens[max(0, level)], "XmasNeedles", sh, up=(0, 0, 1))
    # the drooping needle fringe under the tier, darker
    if fringe:
        frows = 1 if low == MID else 2
        fg = []
        for i in range(frows + 1):
            t = .45 + .55 * i / frows
            row = []
            for j in range(cols):
                a = phase + TAU * (j + .5) / cols
                r, zz = tier_point(z - droop * .3, R * .93, droop * .9, t, m[j])
                row.append(np.array([r * math.cos(a), r * math.sin(a), zz - .04]))
            fg.append(row)
        for i in range(frows):
            for j in range(cols):
                j2 = (j + 1) % cols
                q = [fg[i][j], fg[i][j2], fg[i + 1][j2], fg[i + 1][j]]
                face(g, q, "fir" if i == 0 else "fir_light", "XmasNeedles", [.45, .45, .62, .62], up=(0, 0, 1))
    # snow: a rounded blanket on each lobe that follows the branch and rolls over its edge
    srows = 2 if low else 3  # so that the blanket bends over the branch
    lip = [(72, .97), (40, .92), (8, .85), (-28, .76), (-62, .66), (-100, .55)] if not low else [(45, .92), (-10, .8), (-70, .6)]
    thick = .07 + .035 * R
    edge = []
    for j in range(cols + 1):
        u = (j % sub) / sub if j < cols else 0
        edge.append(.6 + .2 * lobe(u, .5) + (.04 * rng.uniform(-1, 1) if j % sub else 0))
    for j in range(cols):
        if j % sub == 0 and j:
            pass
        ring_rows = []
        for jj in (j, j + 1):
            jm = jj % cols
            a = phase + TAU * jj / cols
            out = np.array([math.cos(a), math.sin(a), 0])
            te = edge[jj] if jj < cols else edge[0]
            rr = thick * (.55 + .45 * lobe(((jj % sub) / sub) if jj < cols else 0, .5))
            pts, shades, cols_ = [], [], []
            for i in range(srows + 1):
                t = .06 + (te - .06) * i / srows
                r, zz = tier_point(z, R, droop, t, m[jm])
                h = rr * (.5 + .8 * smooth01(i / srows * 1.4)) * (1.0 if i < srows else .9)
                pts.append(np.array([r * out[0], r * out[1], zz + h + .015]))
                shades.append(1.0)
                cols_.append("snow")
            r_e, z_e = tier_point(z, R, droop, te, m[jm])
            # the roll over the edge, round its own centre
            c = np.array([r_e * out[0], r_e * out[1], z_e + rr * .95 * .9])
            for deg, sh in lip:
                th = math.radians(deg)
                pts.append(c + out * rr * .95 * math.cos(th) + np.array([0, 0, rr * .95 * math.sin(th)]))
                shades.append(sh)
                cols_.append("snow" if deg > 0 else "snow_shade")
            ring_rows.append((pts, shades, cols_))
        (pa, sa, ca), (pb, sb, cb) = ring_rows
        for i in range(len(pa) - 1):
            q = [pa[i], pb[i], pb[i + 1], pa[i + 1]]
            face(g, q, ca[i + 1], "XmasPaint", [sa[i], sb[i], sb[i + 1], sa[i + 1]], up=(0, 0, 1) if i < srows else None,
                 ref=None if i < srows else (0, 0, q[0][2] - .5))
    # lights at the needle tips of each lobe, balls hung under the snow edge between them
    for L in range(lobes):
        j = L * sub + sub // 2
        a = phase + TAU * j / cols
        r, zz = tier_point(z, R, droop, 1.0, m[j])
        lights.append(np.array([r * math.cos(a), r * math.sin(a), zz + .01]))
        a2 = phase + TAU * (L * sub + rng.uniform(.1, .45) * sub) / cols
        tb = rng.uniform(.84, .94)
        r2, z2 = tier_point(z, R, droop, tb, .95)
        balls.append((a2, r2 + .02, z2 - .03))
        if R > 2.0 and low is not True:
            a3 = phase + TAU * (L * sub + rng.uniform(.55, .9) * sub) / cols
            tb = rng.uniform(.4, .62)
            r3, z3 = tier_point(z, R, droop, tb, .9)
            balls.append((a3, r3 + .03, z3 - .06))
        if R > 1.6:
            a4 = phase + TAU * (L * sub + rng.uniform(.2, .8) * sub) / cols
            r4, z4 = tier_point(z, R, droop, rng.uniform(.5, .8), .9)
            lights.append(np.array([r4 * math.cos(a4), r4 * math.sin(a4), z4 - .02]))
    return grid


def envelope(z, low):
    """Outer radius of the tree at height z, snow and lobes included, smoothed for the ribbon."""
    best = 0
    for tz, R, droop, _ in tiers(low):
        if tz - droop - .1 <= z <= tz + .25:
            t = min(1, max(0, (tz - z) / droop)) ** (1 / 1.6)
            best = max(best, .1 + (R * 1.02 - .1) * t)
    return best


def light_bead(P, at, low, r=.04):
    bipyramid(P, at, r, "glow", "XmasGlow", 4 if low else 5, r * 1.2)


def ball(P, at, r, col, low, rng):
    """A bauble with a brass cap and a little light spot; its top hangs at `at`."""
    c = np.asarray(at, float) - (0, 0, r)
    Pb = Place(P.g, None, c)
    sides, rows = (6, 4) if low else (8, 6)
    sphere(Place(P.g, None, c - (0, 0, r)), r, sides, rows, col, "XmasGlass", lit=(.55, 1.08))
    if not low:
        lathe(Pb, [(0, r * .88), (r * .3, r * .88), (r * .26, r * 1.12), (0, r * 1.14)], 4, "brass", "XmasBrass", [.7, .7, 1, 1])
    else:
        bipyramid(Pb, (0, 0, r), r * .3, "brass", "XmasBrass", 3, r * .3)


def ribbon(g, P, low, lights):
    """A narrow red ribbon spiralling 3.25 turns down the tree, its edges a little wavy, with a row of tiny lights."""
    turns, n = 3.25, (150 if low is True else 180 if low else 360)
    z0, z1 = 6.45, 1.15
    zs = np.linspace(z1 - .3, z0 + .4, 160)
    env = np.array([envelope(z, low) for z in zs])
    env = np.array([env[max(0, i - 10):i + 11].max() for i in range(len(env))])
    env = np.convolve(np.pad(env, 8, mode="edge"), np.ones(17) / 17, mode="valid")
    path, nrm = [], []
    for i in range(n):
        t = i / (n - 1)
        z = z0 - (z0 - z1) * t
        a = .9 + TAU * turns * t
        r = float(np.interp(z, zs, env)) + .07
        out = np.array([math.cos(a), math.sin(a), .38])
        path.append(np.array([r * math.cos(a), r * math.sin(a), z]))
        nrm.append(out / np.linalg.norm(out))
    across = 3 if low else 5
    width = .15
    strips = []
    for k, p in enumerate(path):
        d = lw.unit(path[min(k + 1, n - 1)] - path[max(k - 1, 0)])
        side = lw.unit(np.cross(nrm[k], d))
        wave = .018 * math.sin(k * (.55 if not low else 1.5))
        row = []
        for s in range(across):
            v = s / (across - 1) - .5
            edge = abs(v) * 2
            row.append(p + side * v * width + nrm[k] * (wave * edge ** 2 + .012 * math.cos(v * math.pi)))
        strips.append(row)
    for k in range(n - 1):
        for s in range(across - 1):
            q = [strips[k][s], strips[k][s + 1], strips[k + 1][s + 1], strips[k + 1][s]]
            edge = s == 0 or s == across - 2
            sh = .72 + .3 * (1 - abs((s + .5) / (across - 1) - .5) * 2)
            face(g, q, "red_dark" if edge and not low else "red", "XmasNeedles", sh, up=nrm[k])
    step = 7 if low else 9
    for k in range(4, n - 2, step):
        light_bead(P, path[k] + nrm[k] * .03, low, .028)
        lights.append(None)


def barrel(P, low):
    sides = 20 if low else 32
    prof = [(0, .02), (.62, .02), (.66, 0), (.74, .2), (.78, .46), (.75, .72), (.7, BARREL_H), (.64, BARREL_H), (.6, BARREL_H - .08), (0, BARREL_H - .08)]
    staves = sides // 2 if low else sides // 2
    lathe(P, prof, sides, "wood", "XmasPaint", [.45, .45, .5, .78, .95, .88, 1, .9, .55, .5],
          colfn=lambda j, i: ("bark" if j >= 7 else "wood_mid" if (i // 2) % 2 else "wood"))
    if not low:
        # seams between the staves
        for i in range(staves):
            a = TAU * i / staves
            pts = [np.array([(rr + .004) * math.cos(a), (rr + .004) * math.sin(a), z]) for rr, z in ((.66, .01), (.74, .2), (.78, .46), (.75, .72), (.7, BARREL_H - .01))]
            band(P, pts, .012, lambda k, a=a: (math.cos(a), math.sin(a), 0), "wood_dark", both=False)
    for z0, z1 in ((.1, .2), (.68, .78)):
        r0 = float(np.interp(z0, [p[1] for p in prof[2:7]], [p[0] for p in prof[2:7]])) + .015
        r1 = float(np.interp(z1, [p[1] for p in prof[2:7]], [p[0] for p in prof[2:7]])) + .015
        lathe(P, [(r0 - .02, z0), (r0, z0), (r1, z1), (r1 - .02, z1)], sides, "iron", "XmasBrass", [.5, .75, 1, .6], smooth=False)
        if not low:
            for i in range(10):
                a = TAU * (i + .5) / 10
                rm, zm = (r0 + r1) / 2 + .01, (z0 + z1) / 2
                bipyramid(P, (rm * math.cos(a), rm * math.sin(a), zm), .016, "coal", "XmasBrass", 4)


def gift_box(P, at, size, turn, col, low):
    R = rz(turn)
    c = np.asarray(at, float) + (0, 0, size[2] / 2)
    box(P, c, size, col, rot=R, shade=(.6, 1.0))
    k = .01
    box(P, c, (size[0] + k, size[1] * .1, size[2] + k), "red", rot=R, shade=(.65, 1))
    box(P, c, (size[0] * .1, size[1] + k, size[2] + k), "red", rot=R, shade=(.65, 1))
    top = c + (0, 0, size[2] / 2 + .005)
    m = min(size[0], size[1])
    segs = 4 if low else 7
    for sgn in (-1, 1):
        for ang in ((0,) if low else (0, .5)):
            Rb = R @ rz(ang * sgn)
            loop = [top + Rb @ np.array([sgn * m * .2 * (1 - math.cos(math.pi * t)), 0, m * .16 * math.sin(math.pi * t)]) for t in np.linspace(0, 1, segs)]
            band(P, loop, m * .07, lambda k_, Rb=Rb: Rb @ np.array([0, 1, 0]), "red", both=not low)
    if not low:
        for sgn in (-1, 1):
            tail = [top + R @ np.array([sgn * m * t * .3, -m * t * .25, -t * .02]) for t in np.linspace(0, 1, 3)]
            band(P, tail, m * .06, (0, 0, 1), "red_dark")
    bipyramid(P, top + (0, 0, .012), m * .05, "red_dark", sides=4)


def four_star(P, at, long, wide, depth, low, col="glow", mat="XmasGlow"):
    """A four-pointed star facing -Y: the up and down points `long`, the side points `wide`."""
    at = np.asarray(at, float)
    tips = [(0, long), (wide, 0), (0, -long * .72), (-wide, 0)]
    waist = min(long, wide) * .2
    rim = []
    for k in range(4):
        rim.append(np.array([tips[k][0], 0, tips[k][1]]))
        a = TAU * (k + .5) / 4
        rim.append(np.array([waist * math.sin(a), 0, waist * math.cos(a)]))
    for sgn in (-1, 1):
        apex = at + (0, sgn * depth, 0)
        for k in range(8):
            a, b = at + rim[k], at + rim[(k + 1) % 8]
            P.face([a, b, apex], col, mat, [1.0, .75, 1.1] if k % 2 == 0 else [.75, 1.0, 1.1], ref=at + (0, -sgn * .3, 0), smooth=False)


def star_ring(P, low):
    """The golden ring with a four-pointed star in it and a small star on each side, facing -Y; centre at the origin."""
    k, s = (32, 6) if low else (64, 10)
    def at(i, j):
        a, b = TAU * i / k, TAU * j / s
        rr = RING_R + RING_T * math.cos(b)
        return np.array([rr * math.sin(a), RING_T * math.sin(b), rr * math.cos(a)])
    for i in range(k):
        for j in range(s):
            q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
            ctr = np.array([RING_R * math.sin(TAU * (i + .5) / k), 0, RING_R * math.cos(TAU * (i + .5) / k)])
            lit = .8 + .25 * math.cos(TAU * (j + .5) / s - 1.2)
            P.face(q, "brass", "XmasGlow", lit, ref=ctr)
    four_star(P, (0, 0, .02), .34, .24, .07, low)
    for sgn in (-1, 1):
        four_star(P, (sgn * RING_R, 0, 0), .15, .1, .05, low)


def outward_needles(me):
    """The needles' normals lean out from the trunk rather than up: softer light on the tiers, and the town's snow-cover
    shader (which whitens surfaces facing up) leaves the green alone; the modelled snow carries the white."""
    needles = [i for i, m in enumerate(me.materials) if m.name == "XmasNeedles"]
    normals = [tuple(n.vector) for n in me.corner_normals]
    for poly in me.polygons:
        if poly.material_index not in needles:
            continue
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            r = math.hypot(co.x, co.y) or 1.0
            n = np.array([co.x / r, co.y / r, .55])
            normals[li] = tuple(n / np.linalg.norm(n))
    me.normals_split_custom_set(normals)


def fir(low):
    materials(needles=True)
    rng = np.random.default_rng(1224)
    g = Geo()   # needles, snow, ribbon, trunk, barrel
    d = Geo()   # balls, lights, star, gifts
    P = Place(d)
    tube(Place(g), [(0, 0, BARREL_H - .1), (0, 0, 2.0), (0, 0, 4.5), (0, 0, TIP_Z - .2)], [.16, .13, .09, .03], 6 if low else 8, "bark")
    barrel(Place(g), low)
    lights, balls = [], []
    for z, R, droop, ph in tiers(low):
        tier(g, z, R, droop, ph, low, rng, lights, balls, fringe=not low or R > 1.2)
    # the top: a narrow cone of needles and a cap of snow under the star's neck
    lathe(Place(g), [(0, TIP_Z - .75), (.32, TIP_Z - .62), (.16, TIP_Z - .3), (.06, TIP_Z - .05), (0, TIP_Z)], 6 if low else 12, "fir",
          "XmasNeedles", [.5, .7, .9, 1, 1])
    lathe(Place(g), [(0, TIP_Z - .62), (.3, TIP_Z - .66), (.33, TIP_Z - .6), (.27, TIP_Z - .54), (.12, TIP_Z - .5), (0, TIP_Z - .47)],
          6 if low else 12, "snow", "XmasPaint", [.6, .7, 1, 1, 1, 1])
    # baubles: four colours, two sizes, spread evenly over the tiers
    colours = ["gold", "red", "cream", "ball_green"]
    for k, (a, r, z) in enumerate(balls):
        big = k % 3 != 2
        rad = (.14 if big else .095) * (1.0 if z < 4.5 else .85)
        ball(P, (r * math.cos(a), r * math.sin(a), z), rad, colours[(k * 3 + k // 4) % 4], low, rng)
    tip_lights = list(lights)
    print("XMAS parts", len(balls), "balls", len(lights), "lights", d.triangles(), "decor so far")
    for p in lights:
        light_bead(P, p, low)
    ribbon(g, P, low, [])
    # the star and its neck
    lathe(P, [(0, TIP_Z - .12), (.08, TIP_Z - .12), (.1, TIP_Z), (.06, TIP_Z + .04), (.045, STAR_Z - RING_R - .02), (0, STAR_Z - RING_R)],
          6 if low else 12, "brass", "XmasBrass", [.6, .85, 1, .8, 1, 1])
    star_ring(Place(d, None, (0, 0, STAR_Z)), low)
    # three gifts at the front right foot of the barrel
    for at, size, turn, col in (((1.15, -.95, 0), (.55, .5, .6), .35, "kraft"), ((1.6, -.45, 0), (.45, .42, .4), .9, "cream"),
                                ((.7, -1.4, 0), (.4, .38, .34), -.2, "cream")):
        gift_box(P, at, size, turn, col, low)
    # the halo sprites sit on a dozen of the tip lights, spread round and up the tree
    pick = sorted(tip_lights, key=lambda p: p[2])
    spots = [gl(pick[int(i * (len(pick) - 1) / 11)]) for i in range(12)]
    tag = "_Mid" if low == MID else "_Low" if low else ""
    root = bpy.data.objects.new("XmasFir" + tag, None)
    bpy.context.scene.collection.objects.link(root)
    a, b = mesh(g, "Fir_Needles" + tag, 75), mesh(d, "Fir_Decor" + tag)
    outward_needles(a.data)
    a.parent = b.parent = root
    hook = HOOK[low is True]
    hk = bpy.data.objects.new("Hook_West" + tag, None)
    bpy.context.scene.collection.objects.link(hk)
    hk.location = (hook[0], -hook[2], hook[1])
    hk.parent = root
    root["xmas_fir"] = {
        "name": "港灣冷杉", "lod": "far" if low else "near", "height": round(STAR_Z + RING_R + RING_T + .01, 2), "radius": BASE_R,
        "hook": hook, "lights": spots, "star": gl((0, 0, STAR_Z)),
        "note": "Origin: middle of the foot, +Y up, west = -X. hook: glTF point on the low west branch (also the empty Hook_West). "
                "lights: glTF points of a dozen tip lights for the halo sprites. Paint, needles and brass share one palette; "
                "the baubles are XmasGlass, the lights and the star ring XmasGlow.",
    }
    return export("xmas_fir" + tag.lower(), g.triangles() + d.triangles(), 14000 if low == MID else 9204 if low else 31088)


def quantize(path):
    """KHR_mesh_quantization (read by three.js GLTFLoader without a decoder): about half the bytes of float vertices.
    Mesh nodes get a scale and offset to undo it; the root node and its extras stay as they are."""
    raw = path.with_name(path.stem + ".raw.glb")
    path.replace(raw)
    npx = shutil.which("npx") or shutil.which("npx.cmd") or "npx"
    subprocess.run([npx, "-y", "@gltf-transform/cli@4.5.1", "quantize", str(raw), str(path)], check=True, shell=sys.platform == "win32")
    raw.unlink()


def export(name, tris, limit):
    path = OUT / f"{name}.glb"
    lw.export(path)
    quantize(path)
    lw.report(path)
    print("XMAS", name, tris, "limit", limit)
    assert tris <= limit, (name, tris, limit)
    return tris


# ---------- town props ----------

def wreath(low):
    materials()
    g = Geo()
    P = Place(g)  # in the XZ plane facing -Y; origin at the hanging loop
    Rm, k, s = .28, (12 if low else 18), 4
    cz = -.36
    ring = [np.array([Rm * math.sin(TAU * i / k), 0, cz + Rm * math.cos(TAU * i / k)]) for i in range(k)]
    # a braid: diagonal light and dark strands round the tube
    tube(P, ring, .07, s, "straw", closed=True, colfn=lambda a, b: "straw_dark" if (a + b) % 2 else "straw")
    loop = [np.array([.04 * math.sin(a), .0, -.02 + .045 * math.cos(a)]) for a in np.linspace(-2.4, 2.4, 3 if low else 4)]
    tube(P, loop, .009, 3, "rope")
    # reed tufts poking out of the ring
    for c in ((.9, 4.6) if low else (.5, 1.4, 3.2, 4.8, 5.6)):
        d = np.array([math.sin(c), 0, math.cos(c)])
        base = np.array([0, 0, cz]) + d * (Rm + .03)
        sd = np.array([d[2], 0, -d[0]])
        face(g, [base - sd * .03, base + sd * .03, base + d * .14 + sd * .05], "straw", up=(0, -1, 0), smooth=False)
    for c in (-.55, 2.05, 4.1):   # three holly clusters: top left, right, bottom
        at = np.array([Rm * math.sin(c), -.075, cz + Rm * math.cos(c)])
        for j in range(2 if low else 3):
            a = c + .9 + j * 2.1
            d = np.array([math.sin(a), 0, math.cos(a)])
            sd = np.array([d[2], 0, -d[0]])
            tip, mid = at + d * .19, at + d * .095
            face(g, [at, mid + sd * .055 + (0, -.015, 0), tip], "holly", shade=[.8, 1, .9], up=(0, -1, 0), smooth=False)
            face(g, [at, tip, mid - sd * .055 + (0, -.015, 0)], "holly", shade=[.8, .9, .65], up=(0, -1, 0), smooth=False)
        for j in range(1 if low else 3):
            bipyramid(P, at + (.03 * math.cos(j * 2.1), -.035, .03 * math.sin(j * 2.1)), .03, "berry", sides=3)
    root = mesh(g, "XmasWreath" + ("_Low" if low else ""))
    root["xmas_wreath"] = {"name": "冬青蘆葦花圈", "lod": "far" if low else "near",
                           "note": "Origin: the top of the hanging loop; hang on a door nail, front faces +Z glTF. Diameter 0.69 m."}
    return export("xmas_wreath_low" if low else "xmas_wreath", g.triangles(), 150 if low else 250)


def rail_ribbon(low):
    materials()
    g = Geo()
    P = Place(g)
    W = 1.0  # half the bay
    segs = 6 if low else 8
    # the swag, a red ribbon sagging between the posts, on the outer face (-Y)
    sw = [np.array([-W + 2 * W * t, -.08, -.04 - .26 * math.sin(math.pi * t)]) for t in np.linspace(0, 1, segs + 1)]
    band(P, sw, .14, (0, -1, .25), "red", both=not low)
    # a rope with three lamps below it
    rp = [np.array([-W * .92 + 1.84 * W * t, -.1, -.12 - .12 * math.sin(math.pi * t) ** .7]) for t in np.linspace(0, 1, 5 if low else 7)]
    tube(P, rp, .011, 3, "rope")
    lights = []
    for x in (-.5, 0, .5):
        top = np.array([x, -.1, -.12 - .12 * math.sin(math.pi * (x + W * .92) / (1.84 * W)) ** .7])
        L = Place(g, None, top, .62)
        s = 4 if low else 6
        lathe(L, [(0, -.42), (.09, -.42), (.07, -.38)], s, "brass", "XmasBrass", [.5, .6, .8])
        lathe(L, [(.07, -.38), (.085, -.3), (.065, -.2)], s, "glow", "XmasGlow")
        lathe(L, [(.065, -.2), (.12, -.17), (0, -.08)], s, "brass", "XmasBrass", [.7, .9, 1])
        if not low:
            tube(L, [(0, 0, -.08), (0, 0, 0)], .012, 3, "brass_dark", "XmasBrass")
        lights.append(gl(L.p((0, 0, -.3))))
    # bows at both posts with hanging tails
    for sx in (-1, 1):
        k = np.array([sx * W, -.09, -.04])
        n = 4 if low else 5
        for side in (-1, 1):
            lp = [k + np.array([side * .14 * (1 - math.cos(math.pi * t)) * .9, 0, .09 * math.sin(math.pi * t)]) for t in np.linspace(0, 1, n)]
            band(P, lp, .08, (0, -1, 0), "red", both=not low)
        for side in (-1, 1):
            tl = [k + np.array([side * .05 * t, -.01 * t, -.42 * t]) for t in np.linspace(0, 1, 3)]
            band(P, tl, .07, (0, -1, 0), "red_dark", both=not low)
        box(P, k, (.06, .04, .07), "red_dark")
    root = mesh(g, "XmasRailRibbon" + ("_Low" if low else ""))
    root["xmas_rail_ribbon"] = {"name": "橋欄紅緞帶燈串", "lod": "far" if low else "near", "lights": lights, "span": 2 * W,
                                "note": "Origin: middle of the top of the rail bay; the knots sit at x = -1 and +1 (posts 2 m apart), "
                                        "ribbon and lamps hang outward on +Z glTF. Scale x to fit other bays. lights: glass centres."}
    return export("xmas_rail_ribbon_low" if low else "xmas_rail_ribbon", g.triangles(), 240 if low else 400)


def window_candle(low):
    materials()
    g = Geo()
    P = Place(g)
    s = 6  # a hexagonal lantern
    box(P, (0, 0, .015), (.26, .16, .03), "wood", shade=(.6, 1))      # the small sill plank
    lathe(P, [(0, .03), (.085, .03), (.08, .06)], s, "brass", "XmasBrass", [.5, .6, .9, .9], phase=math.pi / 6)
    lathe(P, [(.08, .06), (.08, .22)], s, "glass", "XmasPane", phase=math.pi / 6)
    lathe(P, [(.08, .22), (.1, .235), (0, .3)], s, "brass", "XmasBrass", [.7, .9, 1], phase=math.pi / 6)
    if not low:
        for k2 in range(6):   # the corner bars
            a = math.pi / 6 + TAU * k2 / 6
            d = np.array([math.cos(a), math.sin(a), 0])
            band(P, [d * .082 + (0, 0, .06), d * .082 + (0, 0, .22)], .014, d, "brass_dark", "XmasBrass", both=False)
        tube(P, [(0, 0, .3), (.03, 0, .33), (0, 0, .355), (-.03, 0, .33)], .006, 3, "brass", "XmasBrass", closed=True)
    lathe(P, [(.03, .06), (.03, .15), (0, .15)] if not low else [(.03, .06), (.03, .15), (0, .15)], 6 if not low else 4, "candle", shade=[.8, 1, 1])
    lathe(P, [(0, .15), (.012, .17), (0, .2)], 4 if not low else 3, "flame", "XmasGlow")
    root = mesh(g, "XmasWindowCandle" + ("_Low" if low else ""))
    root["xmas_window_candle"] = {"name": "窗臺燭燈", "lod": "far" if low else "near", "light": gl((0, 0, .17)),
                                  "note": "Origin: under the little sill plank. Clear panes (XmasPane, alpha blend); only the flame glows, no light of its own."}
    return export("xmas_window_candle_low" if low else "xmas_window_candle", g.triangles(), 80 if low else 150)


def icicles(low):
    materials()
    g = Geo()
    P = Place(g)
    W = .75
    # a frozen lip along the eave line
    box(P, (0, 0, -.015), (2 * W, .06, .03), "ice", "XmasGlass", shade=(.85, 1))
    rng = np.random.default_rng(7)
    n = 7 if low else 8
    for k in range(n):
        x = -W + .08 + (2 * W - .16) * k / (n - 1) + rng.uniform(-.03, .03)
        L = (.18, .42, .26, .55, .2, .38, .3, .48)[k % 8] * rng.uniform(.9, 1.1)
        r = .028 + .02 * L
        s = 4 if low else 5
        prof = [(r, -.02), (0, -.02 - L)] if low else [(r, -.02), (r * .55, -.02 - L * .45), (0, -.02 - L)]
        Pk = Place(g, rz(k), (x, 0, 0))
        lathe(Pk, prof, s, "ice", "XmasGlass", [1, .8, .7][:len(prof)])
    root = mesh(g, "XmasIcicles" + ("_Low" if low else ""))
    root["xmas_icicles"] = {"name": "屋簷冰柱", "lod": "far" if low else "near", "span": 2 * W,
                            "note": "Origin: middle of the eave line, icicles hang down from it, 1.5 m run along X. "
                                    "Scale y (glTF) below 1 to melt them back as the thaw comes."}
    return export("xmas_icicles_low" if low else "xmas_icicles", g.triangles(), 80 if low else 150)


def snowman(low):
    materials()
    g = Geo()
    P = Place(g)
    s, rows = (8, 5) if low else (12, 7)
    lathe(P, [(0, 0), (.7, 0), (.5, .1), (0, .14)], s, "snowman", shade=[.7, .7, .85, .9])
    for z, r in ((.0, .48), (.74, .34), (1.26, .24)):
        sphere(Place(g, None, (0, 0, z + (.04 if z == 0 else 0))), r, s, rows, "snowman", lit=(.62, 1.0))
    # face: coal eyes and smile, carrot nose
    hz = 1.26 + .24
    for x in (-.08, .08):
        bipyramid(P, (x, -.215, hz + .06), .022, "coal", sides=3 if low else 4)
    if not low:
        for k in range(5):
            a = -.6 + 1.2 * k / 4
            bipyramid(P, (.13 * math.sin(a), -.205 - .02 * math.cos(a) * 0, hz - .06 - .04 * math.cos(a)), .015, "coal", sides=3)
    lathe(Place(g, rx(math.pi / 2), (0, -.2, hz)), [(.035, 0), (0, .2)], 4 if low else 6, "carrot", shade=[.9, 1])
    for z in (.92, .78, .62) if not low else (.86, .66):
        bipyramid(P, (0, -.33 - (.78 - z) * .0, z), .03, "coal", sides=3 if low else 4)
    # fisherman's bucket hat, navy, rope band
    Hz = 1.26 + .4
    hs = 8 if low else 14
    lathe(Place(g, None, (0, 0, Hz)), [(0, -.03), (.36, -.07), (.37, -.05), (.2, .0), (.19, .14), (.1, .18), (0, .185)]
          if not low else [(0, -.03), (.35, -.07), (.2, 0), (.18, .14), (0, .18)], hs, "navy",
          shade=[.6, .7, .9, .85, 1, 1, 1], colfn=lambda j, i: "navy_dark" if j == 0 else "navy")
    if not low:
        tube(P, [np.array([.205 * math.cos(TAU * i / 12), .205 * math.sin(TAU * i / 12), Hz + .03]) for i in range(12)], .016, 3, "rope", closed=True)
    # striped scarf: a ring at the neck and a tail on the front left
    k = 10 if low else 14
    ring = [np.array([.22 * math.cos(TAU * i / k), .22 * math.sin(TAU * i / k), 1.33 + .02 * math.sin(TAU * i / k)]) for i in range(k)]
    tube(P, ring, .06, 4 if low else 5, "red", closed=True, colfn=lambda a, b: "red" if a % 2 == 0 else "cream")
    tail = [np.array([-.1, -.24, 1.3]), np.array([-.15, -.33, 1.1]), np.array([-.17, -.37, .9])]
    band(P, tail, .11, (0, -1, .2), "red", both=not low)
    if not low:
        tail2 = [np.array([-.02, -.25, 1.28]), np.array([.03, -.34, 1.08])]
        band(P, tail2, .1, (0, -1, .2), "cream")
    # two short oars as arms, blades up and out
    for sx in (-1, 1):
        a = np.array([sx * .3, -.02, .82])
        b = np.array([sx * .85, -.06, 1.25])
        tube(P, [a - (b - a) * .15, b], .025, 4 if low else 6, "wood")
        d = lw.unit(b - a)
        side = lw.unit(np.cross(d, (0, -1, 0)))
        c0, c1 = b, b + d * .34
        blade = [c0 + side * .03, c0 + side * .09 + d * .08, c1 + side * .08, c1 + d * .05,
                 c1 - side * .08, c0 - side * .09 + d * .08, c0 - side * .03]
        blade_f = [p + (0, -.012, 0) for p in blade]
        blade_b = [p + (0, .012, 0) for p in blade]
        mid_f, mid_b = (c0 + c1) / 2 + (0, -.012, 0), (c0 + c1) / 2 + (0, .012, 0)
        for i in range(len(blade) - 1):
            face(g, [mid_f, blade_f[i], blade_f[i + 1]], "wood", shade=1.0, up=(0, -1, 0), smooth=False)
            face(g, [mid_b, blade_b[i], blade_b[i + 1]], "wood_dark", shade=.8, up=(0, 1, 0), smooth=False)
        if not low:
            tube(P, [a + d * .02 + side * .05, a + d * .05 + (0, -.05, 0), a + d * .08 - side * .05], .012, 3, "rope")
    root = mesh(g, "XmasSnowman" + ("_Low" if low else ""))
    root["xmas_snowman"] = {"name": "漁夫帽船槳雪人", "lod": "far" if low else "near", "height": 2.0,
                            "note": "Origin: middle of the snow mound; faces +Z glTF. About 1.9 m to the hat top, oars 1.8 m tip to tip."}
    return export("xmas_snowman_low" if low else "xmas_snowman", g.triangles(), 600 if low else 1200)


def gifts(low):
    materials()
    g = Geo()
    P = Place(g)
    crate(P, (0, 0, 0), (.75, .6, .48), 0, low, bow=False, lean=True)
    crate(P, (.02, .0, .48), (.6, .5, .4), .12, low, bow=not low, lean=True)
    crate(P, (-.02, .02, .88), (.45, .38, .32), -.1, low, lean=True)
    bundle(P, (.62, .15, 0), .26, low, lean=True)
    root = mesh(g, "XmasGifts" + ("_Low" if low else ""))
    root["xmas_gifts"] = {"name": "禮物箱堆", "lod": "far" if low else "near",
                          "note": "Origin: middle of the foot of the stack; three roped crates and a net bundle, front +Z glTF."}
    return export("xmas_gifts_low" if low else "xmas_gifts", g.triangles(), 200 if low else 400)


BUILD = dict(fir=fir, wreath=wreath, rail_ribbon=rail_ribbon, window_candle=window_candle, icicles=icicles, snowman=snowman, gifts=gifts)

if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [k + s for k in BUILD for s in ("", "_low")]
    done = {}
    for a in args:
        low = MID if a.endswith("_mid") else a.endswith("_low")
        done[a] = BUILD[a[:-4] if low else a](low)
    print("XMAS DONE", done)
