"""Floor 85 grotto gate kit (清流石窟入口): the open canyon before the grotto door, after the approved 2D sheets
(13 pieces, sizes in metres from the sheets).

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_085_grotto_gate.py

Out: $FLOOR085_MODEL_DIR (default: <tmp>/floor-085-models)/grotto-gate-kit.glb and grotto-gate-kit_low.glb, one root node a piece, every root at the origin:
  GrottoGate_StrataA      straight layered wall 6 x 1.6 x 4.8; ends cut straight so pieces join every 6 m along x
  GrottoGate_StrataB      the same with the upper layers standing 0.50 m out (back to the plain section 0.40 m from the ends)
  GrottoGate_StrataC      the same with a 0.45 m wet crack in the middle, water running down it; P_seep at its foot
  GrottoGate_StepsCut     5 cut steps (0.15 up, 0.60 deep each), 5 m clear, a gutter 0.30 m and a kerb 0.20 m each side
  GrottoGate_StepsRubble  2 rough flagstone steps (0.15 up, 0.90 deep), same gutters and kerbs
  GrottoGate_CrystalLamp  stone lamp 1.1 x 1.1 x 2.3 with a cyan crystal heart (#5FF2FF, emissive); P_light marks the light
  GrottoGate_WetRockA/B/C flat stone, pointed spire (0.16 m under the ground), two rocks split by a 0.10 m crack
  GrottoGate_Ivy          ivy from a 0.20 m mossy lip, three bunches to 1.8 m below the origin (origin on the lip, wall at z = 0)
  GrottoGate_Fern, GrottoGate_Flowers  small fern and white flowers
  GrottoGate_Seep         thin seep fall from a mossy lip 1.7 m up into a shallow pool; origin at the foot
Axes as glTF: y up, metres; every piece looks along +z (towards the path). Strata: the back at z = -0.8, the plain front at
z = +0.8. Steps: the low end (front) at +z, they climb towards -z; the origin is the middle of the foot, P_top is where the next
flight starts. COL_* nodes are boxes to collide with (hide them).
Materials: GrottoGate_Stone (one atlas), GrottoGate_CrystalGlow (same atlas, emissive), GrottoGate_Foliage (cut-out cards),
GrottoGate_Pool (see-through card), GrottoGate_Water (see-through, scroll its texture along v like Grotto_Water, about -0.8 a second).
"""
import math
import os
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build_floor_085_cliff as cl  # noqa: E402
import build_floor_085_env as env  # noqa: E402
import floor_085_kit as kit  # noqa: E402
from build_floor_085_buildings import tn, to_blender  # noqa: E402
from build_floor_085_env import EB, Canvas, bezier, leaf, line, disc, unit  # noqa: E402
from floor_024_creature import Atlas  # noqa: E402
from floor_085_kit import hexc, mix, smooth  # noqa: E402

OUT = Path(os.environ.get("FLOOR085_MODEL_DIR") or Path(tempfile.gettempdir()) / "floor-085-models")
WORK = OUT / "work" / "grotto-gate-kit"
TAU = 2 * math.pi
UP = np.array([0, 1.0, 0])
LIMIT_TRIS, LIMIT_TRIS_LOW, LIMIT_BYTES, LIMIT_PIC = 15000, 7000, 3 * 1024 * 1024, 500 * 1024
LOWK = dict(on=False)
GLOW = "5FF2FF"


def low():
    return LOWK["on"]


# =====================================================================
# faces with uv in metres inside a chart
# =====================================================================

def muv(pts, span, rng):
    """Corner places of a face inside its chart: u along the first edge, v downwards, `span` metres across the chart
    (squeezed if the face is bigger), at a random spot so neighbouring faces do not repeat."""
    pts = [np.asarray(q, float) for q in pts]
    e = pts[1] - pts[0]
    if np.linalg.norm(e) < 1e-9:
        e = pts[2] - pts[1]
    ux = unit(e)
    nrm = np.zeros(3)
    for i in range(len(pts)):
        nrm += np.cross(pts[i] - pts[0], pts[(i + 1) % len(pts)] - pts[0])
    nrm = unit(nrm)
    vy = np.cross(nrm, ux)
    a = np.array([(q - pts[0]) @ ux for q in pts])
    b = np.array([(q - pts[0]) @ vy for q in pts])
    a, b = a - a.min(), b.max() - b
    su, sv = 1 / span[0], 1 / span[1]
    su, sv = min(su, 1 / max(a.max(), 1e-6)), min(sv, 1 / max(b.max(), 1e-6))
    ou = rng.uniform(0, max(0.0, 1 - a.max() * su))
    ov = rng.uniform(0, max(0.0, 1 - b.max() * sv))
    return [(ou + x * su, ov + y * sv) for x, y in zip(a, b)]


SPAN = dict(slate=(3.0, 1.6), rust=(3.0, 1.6), pale=(3.0, 1.6), under=(2.0, 2.0), crackwall=(1.0, 2.5), moss=(2.0, 2.0),
            cut=(2.0, 1.0), cutside=(2.0, 1.0), gutter=(1.0, 1.0), kerb=(1.5, 1.0), rubble=(1.5, 1.5), soil=(2.0, 2.0),
            lamp=(1.0, 1.0), carving=(.6, .6), roof=(1.2, 1.2), bronze=(.3, .3), mossrock=(1.2, 1.2), wetrock=(1.2, 1.2))


CELLS = dict(slate=(4, 2), rust=(4, 2), pale=(4, 2), cut=(4, 2), kerb=(2, 2), lamp=(2, 2))


def cell_uv(pts, grid, rng, row=None):
    """The face fills one painted stone of the chart (its outline, tone and moss line come with it), squeezed to fit.
    row: 0 for the mossy stones of a strata chart, 1 for the plain ones (random when None)."""
    pts = [np.asarray(q, float) for q in pts]
    uv = np.array(muv(pts, (1e3, 1e3), rng))
    lo, hi = uv.min(0), uv.max(0)
    uv = (uv - lo) / np.maximum(hi - lo, 1e-9)
    ci, cj = rng.integers(0, grid[0]), (rng.integers(0, grid[1]) if row is None else min(row, grid[1] - 1))
    return [((ci + .03 + .94 * u) / grid[0], (cj + .03 + .94 * v) / grid[1]) for u, v in uv]


def F(B, pts, chart, rng, node="Main", mat="main", span=None, row=None):
    pts = [np.asarray(q, float) for q in pts]
    uv = cell_uv(pts, CELLS[chart], rng, row) if chart in CELLS and span is None else muv(pts, span or SPAN[chart], rng)
    B.face(pts, uv, chart, node, mat)


def box(B, lo, hi, chart, rng, faces="xXyYzZ", node="Main", mat="main", charts=None):
    """An axis box; faces: x/X = -x/+x side, y/Y = bottom/top, z/Z = back/front; charts: a chart per face letter."""
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    P = lambda x, y, z: np.array([x, y, z], float)  # noqa: E731
    quads = dict(x=[P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0)],
                 X=[P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1)],
                 y=[P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)],
                 Y=[P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0)],
                 z=[P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0)],
                 Z=[P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)])
    for k in faces:
        F(B, quads[k], (charts or {}).get(k, chart), rng, node, mat)


def frustum(B, y0, y1, h0, h1, chart, rng, top=True, node="Main", mat="main", charts=None):
    """A square block centred on the y axis, half width h0 at y0 and h1 at y1 (a cap or a tapering pedestal)."""
    c = [(-1, 1), (1, 1), (1, -1), (-1, -1)]
    lo = [np.array([x * h0, y0, z * h0]) for x, z in c]
    hi = [np.array([x * h1, y1, z * h1]) for x, z in c]
    for i in range(4):
        j = (i + 1) % 4
        F(B, [lo[i], lo[j], hi[j], hi[i]], (charts or {}).get("side", chart), rng, node, mat)
    if top:
        F(B, hi, (charts or {}).get("top", chart), rng, node, mat)


def ribbon(B, path, width, side, u0=0.0, node="Water", mat="falls"):
    """Running water along a path (points from upstream down), a flat strip `width` wide along `side`, facing up or out.
    Its v runs along the water in metres / 2, as cl.curtain, so the same scroll works."""
    path = [np.asarray(q, float) for q in path]
    side = unit(side)
    s = 0.0
    for a, b in zip(path, path[1:]):
        L = float(np.linalg.norm(b - a))
        q = [b - side * width / 2, b + side * width / 2, a + side * width / 2, a - side * width / 2]
        uv = [(u0, (s + L) / 2), (u0 + .45, (s + L) / 2), (u0 + .45, s / 2), (u0, s / 2)]
        nrm = np.cross(q[1] - q[0], q[3] - q[0])
        look = np.cross(side, b - a)
        if look @ UP < 0:
            look = -look
        if nrm @ look < 0:
            q, uv = q[::-1], uv[::-1]
        B.face(q, uv, "x", node, mat)
        s += L


def ray_y(B, x, z, node="Main", mat="main"):
    """Heights where the vertical line through (x, z) crosses the part's faces, low to high."""
    part = B.part(node, mat)
    P = np.array(part.p)
    out = []
    for f in part.f:
        for k in range(1, len(f) - 1):
            a, b, c = P[f[0]], P[f[k]], P[f[k + 1]]
            # barycentric in the x-z plane
            d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
            if abs(d) < 1e-9:
                continue
            l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d
            l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d
            l3 = 1 - l1 - l2
            if min(l1, l2, l3) >= -1e-6:
                out.append(l1 * a[1] + l2 * b[1] + l3 * c[1])
    return sorted(out)


def card(B, base, right, up, w, h, chart, bend=None, segs=1, normal=None, node="Cards", mat="card", taper=None):
    """A standing card from its foot `base`, bent along `bend` (an offset added t^2 along its length), in segs pieces."""
    base, right, up = (np.asarray(x, float) for x in (base, right, up))
    bend = np.zeros(3) if bend is None else np.asarray(bend, float)
    p = B.part(node, mat)
    rows = []
    for k in range(segs + 1):
        t = k / segs
        c = base + up * h * t + bend * t * t
        ww = w * (taper(t) if taper else 1)
        rows.append((c - right * ww / 2, c + right * ww / 2, t))
    nd = B.normals.setdefault((node, mat), {})
    for (a0, a1, t0), (b0, b1, t1) in zip(rows, rows[1:]):
        base_i = len(p.p)
        for q in (a0, a1, b1, b0):
            p.point(q)
        p.face((base_i, base_i + 1, base_i + 2, base_i + 3), np.array([(0, 1 - t0), (1, 1 - t0), (1, 1 - t1), (0, 1 - t1)]), chart)
        n = unit(normal) if normal is not None else unit(np.cross(right, up))
        for i in range(4):
            nd[base_i + i] = n


def strip(B, pts, widths, side, chart, normal, node="Cards", mat="card"):
    """A card along a bent path (a frond, a leaf, a stem): v from the foot (1) to the tip (0)."""
    p = B.part(node, mat)
    nd = B.normals.setdefault((node, mat), {})
    pts = [np.asarray(q, float) for q in pts]
    n = len(pts)
    for k in range(n - 1):
        t0, t1 = k / (n - 1), (k + 1) / (n - 1)
        sd0 = unit(side(t0)) * widths[k] / 2
        sd1 = unit(side(t1)) * widths[k + 1] / 2
        q = [pts[k] - sd0, pts[k] + sd0, pts[k + 1] + sd1, pts[k + 1] - sd1]
        base_i = len(p.p)
        for x in q:
            p.point(x)
        p.face((base_i, base_i + 1, base_i + 2, base_i + 3), np.array([(0, 1 - t0), (1, 1 - t0), (1, 1 - t1), (0, 1 - t1)]), chart)
        for i in range(4):
            nd[base_i + i] = unit(normal(t0 if i < 2 else t1))


def tuft(B, foot, size, rng):
    """A crossed pair of grass-and-moss cards."""
    a = rng.uniform(0, math.pi)
    for k in range(2 if not low() else 1):
        r = np.array([math.cos(a + k * math.pi / 2), 0, math.sin(a + k * math.pi / 2)])
        card(B, np.asarray(foot, float) - UP * .03, r, UP, size * 1.4, size * .7, "tuft", normal=(0, 1, .3))


def moss_sheet(B, x0, x1, z0, z1, y, seed, droop=.12, rows=3, cols=None):
    """A soft mossy cap lying on a top face (1 cm over it), falling over the front edge (z1) by `droop`."""
    rng = np.random.default_rng(seed)
    cols = cols or max(3, int(round((x1 - x0) / (1.2 if not low() else 2.4))))
    rows = rows if not low() else 2
    xs = np.linspace(x0, x1, cols + 1)
    zs = list(np.linspace(z0, z1, rows + 1))
    grid = []
    for r, z in enumerate(zs):
        line_ = []
        for c, x in enumerate(xs):
            edge = c in (0, cols)
            h = 0 if edge else .02 + .07 * float(tn(np.array([x * .3 % 1]), np.array([z * .3 % 1]), 3.0, seed)[0])
            line_.append(np.array([x, y + .01 + h, z]))
        grid.append(line_)
    # the lip falling over the front edge
    grid.append([np.array([x, y - droop * (0 if c in (0, cols) else rng.uniform(.5, 1.3)), z1 + .03]) for c, x in enumerate(xs)])
    p = B.part("Moss" if not low() else "Main", "main")  # the low pieces keep the moss in the stone mesh: one draw call less
    for r in range(len(grid) - 1):
        for c in range(cols):
            q = [grid[r + 1][c], grid[r + 1][c + 1], grid[r][c + 1], grid[r][c]]
            base_i = len(p.p)
            for x in q:
                p.point(x)
            u0, u1 = c / cols, (c + 1) / cols
            v0, v1 = r / len(grid), (r + 1) / len(grid)
            p.face((base_i, base_i + 1, base_i + 2, base_i + 3), np.array([(u0, v1), (u1, v1), (u1, v0), (u0, v0)]), "moss")
    if not low():
        B.smooth.add(("Moss", "main"))


# =====================================================================
# 01-03 layered walls
# =====================================================================

W_STRATA, Z_BACK = 6.0, -.8
# the four rock beds of the drawing (bottom grey, red 1.20-2.20, pale 2.20-3.20, grey to 4.80): chart, the standard front z of the
# bed (kept at the cut ends, the same for A, B and C, so the pieces meet), the courses of the bed. Inside a piece every bed wanders
# in and out, so the recessed red bed leaves a mossy ledge on the grey one and the pale bed shows its thickness over the red one.
BEDS = [("slate", .85, [.55, .65]), ("rust", .55, [.5, .5]), ("pale", .95, [1.0]), ("slate", .70, [.8, .8])]
CRACK = .012  # half the joint between two stones of one course
END_CT, END_CB = .10, .05  # the rounded edges at the cut ends (the same for every piece)


def courses():
    out, y = [], 0.0
    for bed, (chart, zf, hs) in enumerate(BEDS):
        for k, h in enumerate(hs):
            out.append(dict(bed=bed, chart=chart, y0=y, y1=y + h, zf=zf, first=k == 0, last=k == len(hs) - 1))
            y += h
    return out


def end_blend(x, half=3.0, width=.6):
    """0 at the cut ends of a piece, 1 from `width` in, so the ends keep the standard section."""
    t = float(np.clip((half - abs(x)) / width, 0, 1))
    return t * t * (3 - 2 * t)


def variant_out(variant, c, x0, x1):
    """How far a stone stands out of its bed. B: the pale bed 0.50 m out (the drawing) and above it an eave of the grey bed,
    its lower course 0.60 m out and its upper course 1.50 m, back to the plain section 0.40 m from the ends."""
    if variant != "B":
        return 0.0
    inside = lambda r: x0 >= -r - 1e-6 and x1 <= r + 1e-6  # noqa: E731
    if c["chart"] == "pale" and inside(2.6):
        return .5
    if c["bed"] == 3 and inside(2.3):
        return .6 if c["first"] else 1.5
    return 0.0


def stone_uv(cell, grid, x, y, xa, xb, y0, y1):
    """A place on one painted stone of the chart: u across the stone, v down from its top."""
    lu = float(np.clip((x - xa) / max(xb - xa, 1e-6), 0, 1))
    lv = float(np.clip((y1 - y) / max(y1 - y0, 1e-6), 0, 1))
    return ((cell[0] + .03 + .94 * lu) / grid[0], (cell[1] + .03 + .94 * lv) / grid[1])


def front_at(row, x, which="t"):
    """The front z of a course at x (bottom 'b' or top 't' of the stones), from the stations of the stone over x."""
    best = None
    for st in row:
        xs = st["xs"]
        if xs[0]["x"] - .05 <= x <= xs[-1]["x"] + .05:
            for p, q in zip(xs, xs[1:]):
                if p["x"] - .05 <= x <= q["x"] + .05:
                    t = float(np.clip((x - p["x"]) / max(q["x"] - p["x"], 1e-6), 0, 1))
                    best = p["z" + which] * (1 - t) + q["z" + which] * t
                    break
            if best is not None:
                return best
    return None


def stone_faces(B, st, c, rng, top_chart, under_row):
    """One stone of a course, full depth from Z_BACK: a rounded front (a bevel of two faces on top, one below, a bulge in the
    middle) on two to four stations along x; its own painted stone across the front; the underside where it stands out."""
    y0, y1 = c["y0"], c["y1"]
    ym = (y0 + y1) / 2
    xs = st["xs"]
    lo = low()

    def prof(p):
        zb, zm, zt, ct, cb = p["zb"], p["zm"], p["zt"], p["ct"], p["cb"]
        if lo:
            return [(Z_BACK, y0), (zb, y0), (zt, y1), (Z_BACK, y1)]
        return [(Z_BACK, y0), (zb - cb, y0), (zb, y0 + cb), (zm, ym), (zt, y1 - ct), (zt - .293 * ct, y1 - .293 * ct), (zt - ct, y1),
                (Z_BACK, y1)]
    pr = [prof(p) for p in xs]
    m = len(pr[0])
    grid = CELLS[c["chart"]]
    cell = (int(rng.integers(0, grid[0])), 0 if st["mossy"] else 1)
    xa, xb = xs[0]["x"], xs[-1]["x"]
    P = lambda x, zy: np.array([x, zy[1], zy[0]])  # noqa: E731
    for i in range(len(xs) - 1):
        a, b = pr[i], pr[i + 1]
        x0, x1 = xs[i]["x"], xs[i + 1]["x"]
        for k in range(1, m - 2):
            pts = [P(x0, a[k]), P(x1, b[k]), P(x1, b[k + 1]), P(x0, a[k + 1])]
            B.face(pts, [stone_uv(cell, grid, q[0], q[1], xa, xb, y0, y1) for q in pts], c["chart"], "Main", "main")
        if under_row is not None:
            za, zb_ = front_at(under_row, x0, "t"), front_at(under_row, x1, "t")
            fa, fb = a[1][0], b[1][0]
            if za is not None and zb_ is not None and max(fa - za, fb - zb_) > .05:
                za, zb_ = min(za, fa - .02), min(zb_, fb - .02)
                F(B, [np.array([x0, y0, za]), np.array([x1, y0, zb_]), np.array([x1, y0, fb]), np.array([x0, y0, fa])], "under", rng)
    top = [P(p["x"], pr[i][-2]) for i, p in enumerate(xs)] + [P(xb, pr[-1][-1]), P(xa, pr[0][-1])]
    F(B, top, top_chart, rng)
    if st["side0"]:
        F(B, [P(xa, q) for q in pr[0]], c["chart"], rng)
    if st["side1"]:
        F(B, [P(xb, q) for q in pr[-1]][::-1], c["chart"], rng)


def moss_band(B, row, up_row, y, x0, x1, seed, droop=(.08, .2)):
    """A strip of moss on a ledge: from under the course above, over the ledge and down its front edge."""
    rng = np.random.default_rng(seed)
    n = max(2, int(round((x1 - x0) / (.6 if not low() else 1.5))))
    xs = np.linspace(x0 + .02, x1 - .02, n + 1)
    lines = []
    for k, x in enumerate(xs):
        zt = front_at(row, x, "t")
        zu = front_at(up_row, x, "b")
        if zt is None:
            zt = .7
        z0 = (zu - .09) if zu is not None else zt - .5
        z1 = max(zt - .1, z0 + .05)
        hump = 0 if k in (0, n) else rng.uniform(.0, .04)
        dr = rng.uniform(*droop) * (0 if k in (0, n) else 1)
        lines.append([np.array([x, y + .012, z0]), np.array([x, y + .02 + hump, (z0 + z1) / 2]), np.array([x, y + .014, z1]),
                      np.array([x, y - dr, zt + .03])])
    p = B.part("Moss" if not low() else "Main", "main")
    for c in range(n):
        for r in range(3):
            q = [lines[c][r + 1], lines[c + 1][r + 1], lines[c + 1][r], lines[c][r]]
            bi = len(p.p)
            for x in q:
                p.point(x)
            u0, u1 = c / n, (c + 1) / n
            p.face((bi, bi + 1, bi + 2, bi + 3), np.array([(u0, (r + 1) / 3), (u1, (r + 1) / 3), (u1, r / 3), (u0, r / 3)]), "moss")
    if not low():
        B.smooth.add(("Moss", "main"))


def strata(name, variant, seed):
    B = EB(name, "strata")
    rng = np.random.default_rng(seed)
    gap = .225 if variant == "C" else 0.0
    cs = courses()
    # every bed wanders in and out along x (kept at the ends); long fractures run up through several courses
    waves = [(rng.uniform(.06, .12), rng.uniform(0, TAU), rng.uniform(.03, .06), rng.uniform(0, TAU)) for _ in BEDS]
    wave = lambda bed, x: waves[bed][0] * math.sin(.9 * x + waves[bed][1]) + waves[bed][2] * math.sin(2.3 * x + waves[bed][3])  # noqa: E731
    fr = [(rng.uniform(-2.0, 2.0), rng.uniform(-.12, .12), rng.uniform(0, 2.0), rng.uniform(2.6, 4.8)) for _ in range(2 if not low() else 0)]
    rows = []
    for c in cs:
        spans = [(-3.0, -gap), (gap, 3.0)] if gap else [(-3.0, 3.0)]
        forced = [x0 + k * (c["y0"] + c["y1"]) / 2 for x0, k, ya, yb in fr if ya <= (c["y0"] + c["y1"]) / 2 <= yb]
        vcuts = ([-2.6, 2.6] if variant == "B" and c["chart"] == "pale" else []) + ([-2.3, 2.3] if variant == "B" and c["bed"] == 3 else [])
        row = []
        for s0, s1 in spans:
            cuts = [s0, s1] + [q for q in vcuts if s0 < q < s1] + [q for q in forced if s0 + .5 < q < s1 - .5 and min(abs(abs(q) - 2.6), abs(abs(q) - 2.3)) > .3]
            x = s0
            while x < s1 - 1e-6:
                w = rng.uniform(1.1, 2.3) if not low() else rng.uniform(2.0, 3.2)
                nxt = min(q for q in cuts if q > x + 1e-6)
                nx = nxt if x + w > nxt - .5 else x + w
                at0, at1 = x <= -3 + 1e-6, nx >= 3 - 1e-6
                crack0, crack1 = gap and abs(x - gap) < 1e-6, gap and abs(nx + gap) < 1e-6
                xa = x + (0 if at0 or crack0 else CRACK)
                xb = nx - (0 if at1 or crack1 else CRACK)
                out = variant_out(variant, c, x, nx)
                jig, lean, bulge = rng.uniform(-.05, .08), rng.uniform(-.12, .04), rng.uniform(.02, .07)
                ct, cb = rng.uniform(.08, .16), rng.uniform(.03, .06)
                n_in = 0 if low() else (2 if xb - xa > 1.6 else 1)
                stations = [xa] + sorted(rng.uniform(xa + .3, xb - .3, n_in).tolist() if xb - xa > .8 else []) + [xb]
                xs = []
                for sx in stations:
                    e = end_blend(sx)
                    zb = c["zf"] + out + e * (wave(c["bed"], sx) + jig + rng.uniform(-.03, .03))
                    zt = zb + e * lean
                    xs.append(dict(x=sx, zb=zb, zt=zt, zm=(zb + zt) / 2 + e * bulge, ct=END_CT + (ct - END_CT) * e, cb=END_CB + (cb - END_CB) * e))
                row.append(dict(xs=xs, out=out, side0=True, side1=True, at0=at0, at1=at1, mossy=False))
                x = nx
        rows.append(row)
    # moss bands on the ledges where the bed above stands back; the stones under a band are the mossy ones of the chart
    bands = []
    for j in range(len(cs) - 1):
        xs_ = np.linspace(-2.8, 2.8, 15)
        rec = [front_at(rows[j], x, "t") - front_at(rows[j + 1], x, "b") for x in xs_
               if front_at(rows[j], x, "t") is not None and front_at(rows[j + 1], x, "b") is not None]
        if rec and np.mean(rec) > .12:
            bands.append(j)
            for st in rows[j]:
                st["mossy"] = True
    for row in rows:
        for st in row:
            st["mossy"] = st["mossy"] or rng.uniform() < .2
            if low():  # the low walls draw the sides only at the cut ends and the crack
                st["side0"], st["side1"] = st["at0"] or (gap and abs(st["xs"][0]["x"] - gap) < 1e-6), st["at1"] or (gap and abs(st["xs"][-1]["x"] + gap) < 1e-6)
    for j, c in enumerate(cs):
        for st in rows[j]:
            xa, xb = st["xs"][0]["x"], st["xs"][-1]["x"]
            if j + 1 == len(cs):
                top_chart = "moss"
            else:
                zt = min(p["zt"] for p in st["xs"])
                ups = [front_at(rows[j + 1], x, "b") for x in (xa, (xa + xb) / 2, xb)]
                ups = [u for u in ups if u is not None]
                top_chart = "moss" if ups and zt - max(ups) > .12 else c["chart"]
            stone_faces(B, st, c, rng, top_chart, rows[j - 1] if j else None)
        # the joints between two stones: a dark back 0.2 m in, so they read as cracks and do not let the light through
        r = rows[j]
        for s1, s2 in zip(r, r[1:]):
            x1, x2 = s1["xs"][-1]["x"], s2["xs"][0]["x"]
            if x2 - x1 > .1 or x2 - x1 < 1e-4:
                continue
            z = min(s1["xs"][-1]["zb"], s2["xs"][0]["zb"], s1["xs"][-1]["zt"], s2["xs"][0]["zt"]) - .2
            F(B, [np.array([x1, c["y0"], z]), np.array([x2, c["y0"], z]), np.array([x2, c["y1"], z]), np.array([x1, c["y1"], z])], "under", rng)
    for j in bands:
        for m0, m1 in ([(-3.0, -gap), (gap, 3.0)] if gap else [(-3.0, 3.0)]):
            moss_band(B, rows[j], rows[j + 1], cs[j]["y1"], m0, m1, seed + 20 + j + int(m0 > 0))
    # moss on top and hanging over the top edge
    top = rows[-1]
    for m0, m1 in ([(-3.0, -gap), (gap, 3.0)] if gap else [(-3.0, 3.0)]):
        zfr = min(front_at(top, x, "t") for x in np.linspace(m0 + .05, m1 - .05, 9) if front_at(top, x, "t") is not None)
        moss_sheet(B, m0, m1, Z_BACK, zfr - .12, 4.8, seed + 1 + int(m0 > 0), droop=.12)
    rngd = np.random.default_rng(seed + 2)
    nd = 5 if not low() else 2
    for k in range(nd):
        x = -2.5 + 5.0 * (k + rngd.uniform(.15, .85)) / nd
        if gap and abs(x) < gap + .4:
            continue
        z = front_at(top, x, "t") or .7
        h = rngd.uniform(.5, 1.2)
        # the top leans back 0.12 m through the moss lip so the drape grows out of it
        card(B, (x, 4.83 - h, z + .02), (1, 0, 0), UP, rngd.uniform(.6, 1.1), h + .07, "mossdrape", bend=(0, 0, -.12), normal=(0, .3, 1))
    # tufts of grass and moss along the top edge, on the ledges and at the foot
    for k in range(8 if not low() else 3):
        x = -2.7 + 5.4 * (k + rngd.uniform(.1, .9)) / (8 if not low() else 3)
        z = (front_at(top, x, "t") or .7) - .14
        tuft(B, (x, 4.8, z), rngd.uniform(.35, .6), rngd)
    for j in bands[: (2 if not low() else 0)]:
        for k in range(4):
            x = -2.6 + 5.2 * (k + rngd.uniform(.1, .9)) / 4
            zt = front_at(rows[j], x, "t")
            if zt is not None:
                tuft(B, (x, cs[j]["y1"] + .02, zt - .2), rngd.uniform(.25, .4), rngd)
    for k in range(4 if not low() else 0):
        x = -2.6 + 5.2 * (k + rngd.uniform(.1, .9)) / 4
        tuft(B, (x, 0, (front_at(rows[0], x, "b") or .85) + .06), rngd.uniform(.3, .5), rngd)
    if variant == "B":
        # moss drapes hanging from the undersides of the pale ledge and of the eave: from the first face above, top 0.1 m in
        for k, (y_from, y_to, zz, hh) in enumerate([(1.6, 2.6, 1.2, (.35, .7))] * 4 + [(3.4, 4.3, 1.75, (.5, 1.1))] * 4):
            x = -2.0 + 4.0 * ((k % 4) + .5) / 4 + rngd.uniform(-.2, .2)
            if low() and k % 2:
                continue
            z = zz + .05 * (k % 2)
            hits = [y for y in ray_y(B, x, z) if y > y_from]
            if not hits or not (y_from < hits[0] < y_to):
                continue
            h = rngd.uniform(*hh)
            card(B, (x, hits[0] - h, z), (1, 0, 0), UP, rngd.uniform(.5, .8), h + .1, "mossdrape", normal=(0, .2, 1))
        B.points["P_ivy"] = np.array([0, 2.2, 1.3])
        B.extras["ivy"] = "hang GrottoGate_Ivy at P_ivy (under the pale ledge), its back to the wall"
        B.extras["eave"] = "the grey bed above the pale ledge juts as an eave: 0.60 m (3.2-4.0 m up) and 1.50 m (4.0-4.8 m up)"
    if variant == "C":
        # the wet back of the crack and the water down it
        zc = .05
        F(B, [np.array([-gap, 0, zc]), np.array([gap, 0, zc]), np.array([gap, 4.8, zc]), np.array([-gap, 4.8, zc])], "crackwall", rng)
        path = [np.array([.02 * math.sin(k * 1.7), 4.75 - 4.7 * k / 6, zc + .05 + .03 * k / 6]) for k in range(7)]
        cl.curtain(B, path, [.10 + .04 * (k / 6) for k in range(7)], u0=.1, seed=5, cols=1)
        cl.splash(B, (0, 0, .35), .45, 2, 31)
        B.points["P_seep"] = np.array([0, 0, 1.0])
        B.extras["seep"] = "the wet crack is 0.45 m wide; set GrottoGate_Seep at P_seep (its lip under the crack)"
    B.col((0, 2.4, (Z_BACK + 1.0) / 2), (W_STRATA, 4.8, 1.0 - Z_BACK))
    B.points["P_join_L"] = np.array([-3.0, 0, 0])
    B.points["P_join_R"] = np.array([3.0, 0, 0])
    B.points["P_top"] = np.array([0, 4.8, 0])
    B.extras["note"] = ("layered wall 6 m along x, 4.8 m high, back at z = -0.8; beds red 1.20-2.20 (set back), pale 2.20-3.20 (out); "
                        "the ends keep the standard section: set the next piece 6 m along x; GrottoGate_StrataFar may stand on P_top")
    return B


def strata_a():
    return strata("GrottoGate_StrataA", "A", 3101)


def strata_b():
    return strata("GrottoGate_StrataB", "B", 3121)


def strata_c():
    return strata("GrottoGate_StrataC", "C", 3141)


def strata_far():
    """A far wall card: 12 m along x, 9.6 m high (the four beds twice), a low relief with the ledges of the beds; one painted stone
    a face. Its beds stand 0.25 m behind the near walls, so on top of a near wall (P_top) it leaves a mossy ledge."""
    B = EB("GrottoGate_StrataFar", "strata")
    rng = np.random.default_rng(3161)
    W, back = 12.0, -1.0
    beds = []
    y = 0.0
    for rep in range(2):
        for chart, zf, hs in BEDS:
            beds.append((y, y + sum(hs), chart, zf - .25))
            y += sum(hs)
    ncol = 6 if not low() else 3
    xs = np.linspace(-W / 2, W / 2, ncol + 1)
    ph = [(rng.uniform(0, TAU), rng.uniform(0, TAU), rng.uniform(-.1, .06)) for _ in beds]
    tops = [y + (0 if k in (0, ncol) else rng.uniform(-.3, .25)) for k in range(ncol + 1)]

    def z(b, x, which):
        e = end_blend(x, W / 2, 1.2)
        zz = beds[b][3] + e * (.12 * math.sin(.5 * x + ph[b][0]) + .06 * math.sin(1.3 * x + ph[b][1]))
        return zz + (e * ph[b][2] if which == "t" else 0)
    nb = len(beds)
    for i in range(ncol):
        x0, x1 = xs[i], xs[i + 1]
        for b, (y0, y1, chart, _) in enumerate(beds):
            yt0 = tops[i] if b == nb - 1 else y1
            yt1 = tops[i + 1] if b == nb - 1 else y1
            if low():
                # one surface: the bed lines meet half way, no ledges
                zb0 = z(b, x0, "b") if b == 0 else (z(b - 1, x0, "t") + z(b, x0, "b")) / 2
                zb1 = z(b, x1, "b") if b == 0 else (z(b - 1, x1, "t") + z(b, x1, "b")) / 2
                zt0 = z(b, x0, "t") if b == nb - 1 else (z(b, x0, "t") + z(b + 1, x0, "b")) / 2
                zt1 = z(b, x1, "t") if b == nb - 1 else (z(b, x1, "t") + z(b + 1, x1, "b")) / 2
            else:
                zb0, zb1, zt0, zt1 = z(b, x0, "b"), z(b, x1, "b"), z(b, x0, "t"), z(b, x1, "t")
            F(B, [np.array([x0, y0, zb0]), np.array([x1, y0, zb1]), np.array([x1, yt1, zt1]), np.array([x0, yt0, zt0])], chart, rng,
              row=0 if (b + 1 < nb and beds[b + 1][3] < beds[b][3] - .1) else 1)
            if not low() and b + 1 < nb:
                # the ledge (the bed above stands back: moss on top) or the underside (it stands out)
                a0, a1 = z(b, x0, "t"), z(b, x1, "t")
                u0, u1 = z(b + 1, x0, "b"), z(b + 1, x1, "b")
                # the same corner order faces up when the bed above stands back and down when it stands out
                F(B, [np.array([x0, y1, a0]), np.array([x1, y1, a1]), np.array([x1, y1, u1]), np.array([x0, y1, u0])],
                  "moss" if a0 + a1 > u0 + u1 else "under", rng)
        # the top: back to the cliff
        zt0, zt1 = z(nb - 1, x0, "t"), z(nb - 1, x1, "t")
        F(B, [np.array([x0, tops[i], zt0]), np.array([x1, tops[i + 1], zt1]), np.array([x1, tops[i + 1], back]), np.array([x0, tops[i], back])], "moss", rng)
    # the ends: the bed profile down to the back
    for sgn, x in ((-1, -W / 2), (1, W / 2)):
        prof = []
        for b in range(nb):
            prof += [(z(b, x, "b"), beds[b][0]), (z(b, x, "t"), beds[b][1])]
        pts = [np.array([x, yy, zz]) for zz, yy in prof] + [np.array([x, beds[-1][1], back]), np.array([x, 0, back])]
        F(B, pts[::-1] if sgn > 0 else pts, "slate", rng)
    B.col((0, 4.8, (back + .9) / 2), (W, 9.6, .9 - back))
    B.points["P_join_L"] = np.array([-W / 2, 0, 0])
    B.points["P_join_R"] = np.array([W / 2, 0, 0])
    B.extras["note"] = ("far wall card 12 x 9.6 m, back at z = -1.0; the beds of the near walls twice, 0.25 m further back; stand it on "
                        "the ground (scale y up to 1.5 for a taller cliff) or on P_top of two near walls")
    return B


# =====================================================================
# 04-05 steps
# =====================================================================

WALK, GUT, KERB = 2.5, 2.8, 3.0
BURY = -.25


def gutter_water(B, treads, rng):
    """Water down both gutters: flat over each tread, a short fall at each riser; a little foam at the foot of a fall."""
    for s in (-1, 1):
        x = s * (WALK + GUT) / 2
        path = []
        for i in range(len(treads) - 1, -1, -1):
            zf, zb, floor = treads[i]
            path.append(np.array([x, floor + .03, zb + (.05 if i < len(treads) - 1 else 0)]))
            path.append(np.array([x, floor + .03, zf - .02]))
        path.append(np.array([x, treads[0][2] + .02, treads[0][0] + .05]))
        # pair the points into segments: along a tread the ribbon lies flat, down a riser it stands
        ribbon(B, path, GUT - WALK - .04, (1, 0, 0), u0=.2 if s > 0 else .6)
        if not low():
            for i in range(1, len(treads)):
                card(B, (x, treads[i - 1][2], treads[i][0] + .07), (1, 0, 0), UP, .26, .12, "foam", normal=UP)


def kerb_and_gutter(B, steps_, rng, chart_kerb="kerb"):
    """steps_: (zf, zb, top, prev) from the foot up. Kerbs stand 0.10 over the treads; the gutter floor 0.12 under them."""
    for i, (zf, zb, top, prev) in enumerate(steps_):
        for s in (-1, 1):
            xi, xo = sorted((s * GUT, s * KERB))
            k0 = (prev + .1) if i else BURY
            box(B, (xi, top, zb), (xo, top + .1, zf), chart_kerb, rng, faces="Y")
            # the kerb front (only above the kerb before it), the inner side above the gutter floor
            F(B, [np.array([xi, k0, zf]), np.array([xo, k0, zf]), np.array([xo, top + .1, zf]), np.array([xi, top + .1, zf])][:: 1 if s > 0 else 1],
              chart_kerb, rng)
            xin = s * GUT
            q = [np.array([xin, top - .12, zf]), np.array([xin, top - .12, zb]), np.array([xin, top + .1, zb]), np.array([xin, top + .1, zf])]
            if not low():
                F(B, q[::-1] if s > 0 else q, chart_kerb, rng)
            # the outer side down to the ground
            q = [np.array([s * KERB, BURY, zb]), np.array([s * KERB, BURY, zf]), np.array([s * KERB, top + .1, zf]), np.array([s * KERB, top + .1, zb])]
            F(B, q[::-1] if s > 0 else q, chart_kerb, rng)
            # the gutter: floor and the drop at its front
            ga, gb = sorted((s * WALK, s * GUT))
            F(B, [np.array([ga, top - .12, zf]), np.array([gb, top - .12, zf]), np.array([gb, top - .12, zb]), np.array([ga, top - .12, zb])], "gutter", rng)
            F(B, [np.array([ga, (prev - .12) if i else BURY, zf]), np.array([gb, (prev - .12) if i else BURY, zf]),
                  np.array([gb, top - .12, zf]), np.array([ga, top - .12, zf])], "gutter", rng)
            # the side of the walk above the gutter floor
            xw = s * WALK
            q = [np.array([xw, top - .12, zb]), np.array([xw, top - .12, zf]), np.array([xw, top, zf]), np.array([xw, top, zb])]
            if not low():
                F(B, q if s < 0 else q[::-1], "cutside", rng)


def steps_cut():
    B = EB("GrottoGate_StepsCut", "steps")
    rng = np.random.default_rng(3201)
    n, rise, run, front = 10, .15, .6, 3.0
    steps_, treads = [], []
    for i in range(n):
        zf, zb = front - run * i, front - run * (i + 1)
        top, prev = rise * (i + 1), rise * i
        steps_.append((zf, zb, top, prev))
        treads.append((zf, zb, top - .12))
        y_lo = BURY if i == 0 else prev
        nose = .03 if not low() else 0.0
        # the riser, the nosing and the tread cut into two or three stones (the joints are drawn in the picture)
        cuts = [-WALK] + (sorted(rng.uniform(-1.6, 1.6, 1 if i % 2 else 2).tolist()) if not low() else []) + [WALK]
        for a, b in zip(cuts, cuts[1:]):
            F(B, [np.array([a, y_lo, zf]), np.array([b, y_lo, zf]), np.array([b, top - nose, zf]), np.array([a, top - nose, zf])], "cut", rng)
            if nose:
                F(B, [np.array([a, top - nose, zf]), np.array([b, top - nose, zf]), np.array([b, top, zf - nose]), np.array([a, top, zf - nose])], "cut", rng)
            F(B, [np.array([a, top, zf - nose]), np.array([b, top, zf - nose]), np.array([b, top, zb]), np.array([a, top, zb])], "cut", rng)
    kerb_and_gutter(B, steps_, rng)
    # the back of the flight, down to the ground (hidden when the next flight follows)
    F(B, [np.array([KERB, BURY, front - run * n]), np.array([-KERB, BURY, front - run * n]), np.array([-KERB, rise * n + .1, front - run * n]),
          np.array([KERB, rise * n + .1, front - run * n])], "kerb", rng)
    gutter_water(B, treads, rng)
    B.points["P_top"] = np.array([0, rise * n, front - run * n])
    B.extras.update(note="10 cut steps, 0.15 up and 0.60 deep each (1.5 up over 6 m; scale y to fit the slope); 5 m clear between two "
                         "gutters 0.30 m and kerbs 0.20 m; climbs towards -z: the next flight starts at P_top",
                    walk=dict(x=[-WALK, WALK], rise=1.5, run=6.0, steps=10))
    return B


def flagstone(B, x0, x1, z0, z1, top, rng, depth=.08):
    """An irregular flat stone: a rough polygon inside the box, a bevelled top, sides down `depth`."""
    z0, z1 = min(z0, z1), max(z0, z1)
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    hx, hz = (x1 - x0) / 2, (z1 - z0) / 2
    n = 8 if not low() else 6
    ring = []
    for k in range(n):
        a = TAU * (k + .5) / n
        c, s = math.cos(a), math.sin(a)
        # a squarish rounded outline: the corner points pulled in
        f = 1 / max(abs(c), abs(s)) ** .6
        r = rng.uniform(.86, 1.0)
        ring.append(np.array([cx + c * f * hx * r * .99, 0, cz + s * f * hz * r * .99]))
    for q in ring:
        q[0] = np.clip(q[0], x0, x1)
        q[2] = np.clip(q[2], min(z0, z1), max(z0, z1))
    t = top + rng.uniform(-.012, .012)
    tilt = rng.normal(0, .01, 2)
    ht = lambda q: t + tilt[0] * (q[0] - cx) + tilt[1] * (q[2] - cz)  # noqa: E731
    outer = [np.array([q[0], ht(q) - (.025 if not low() else 0), q[2]]) for q in ring]
    inner = [np.array([cx + (q[0] - cx) * .9, ht(q), cz + (q[2] - cz) * .9]) for q in ring] if not low() else outer
    bottom = [np.array([q[0], t - depth, q[2]]) for q in ring]
    F(B, inner[::-1], "rubble", rng)
    for k in range(n):
        j = (k + 1) % n
        if inner is not outer:
            F(B, [outer[j], outer[k], inner[k], inner[j]], "rubble", rng)
        F(B, [bottom[j], bottom[k], outer[k], outer[j]], "rubble", rng)


def steps_rubble():
    B = EB("GrottoGate_StepsRubble", "steps")
    rng = np.random.default_rng(3301)
    n, rise, run, front = 4, .15, .9, 1.8
    steps_, treads = [], []
    for i in range(n):
        zf, zb = front - run * i, front - run * (i + 1)
        top, prev = rise * (i + 1), rise * i
        steps_.append((zf, zb, top, prev))
        treads.append((zf, zb, top - .12))
        # the bed under the stones: dark soil and moss in the joints
        y_lo = BURY if i == 0 else prev
        F(B, [np.array([-WALK, y_lo, zf - .06]), np.array([WALK, y_lo, zf - .06]), np.array([WALK, top - .05, zf - .06]), np.array([-WALK, top - .05, zf - .06])], "soil", rng)
        F(B, [np.array([-WALK, top - .05, zf - .06]), np.array([WALK, top - .05, zf - .06]), np.array([WALK, top - .05, zb]), np.array([-WALK, top - .05, zb])], "soil", rng)
        # the flagstones of the tread: one row (or two) across, three or four along
        xs = [-WALK]
        while xs[-1] < WALK - .1:
            xs.append(min(WALK, xs[-1] + rng.uniform(1.0, 1.8) * (1 if not low() else 1.6)))
        if WALK - xs[-2] < .6:
            xs.pop(-2)
        xs[-1] = WALK
        for a, b in zip(xs, xs[1:]):
            if not low() and rng.uniform() < .5 and b - a > 1.1:
                zm = zf - run * rng.uniform(.4, .6)
                flagstone(B, a + .03, b - .03, zf + .02, zm + .02, top, rng)
                flagstone(B, a + .03, b - .03, zm - .02, zb + .03, top, rng)
            else:
                flagstone(B, a + .03, b - .03, zf + .02, zb + .03, top, rng)
        # the riser: rough stones standing in front of the bed
        rx = [-WALK]
        while rx[-1] < WALK - .1:
            rx.append(min(WALK, rx[-1] + rng.uniform(.6, 1.1) * (1 if not low() else 2)))
        for a, b in zip(rx, rx[1:]):
            h0 = (BURY if i == 0 else prev - .04)
            hh = top - .07 + rng.uniform(-.01, .01)
            z_ = zf + rng.uniform(-.01, .02)
            box(B, (a + .015, h0, z_ - .12), (b - .015, hh, z_), "rubble", rng, faces="xXYZ")
    kerb_and_gutter(B, steps_, rng, chart_kerb="rubble")
    F(B, [np.array([KERB, BURY, front - run * n]), np.array([-KERB, BURY, front - run * n]), np.array([-KERB, rise * n + .1, front - run * n]),
          np.array([KERB, rise * n + .1, front - run * n])], "rubble", rng)
    gutter_water(B, treads, rng)
    B.points["P_top"] = np.array([0, rise * n, front - run * n])
    B.extras.update(note="4 rough flagstone steps, 0.15 up and 0.90 deep (0.60 up over 3.6 m; scale y to fit the slope); gutters "
                         "0.30 m and kerbs 0.20 m both sides; climbs towards -z, the next flight starts at P_top",
                    walk=dict(x=[-WALK, WALK], rise=.6, run=3.6, steps=4))
    return B


# =====================================================================
# 06 crystal lamp
# =====================================================================

def square_ring(y, r, lift=0.0, mid=True):
    """Points round a square of half width r at height y, from the front-left corner anticlockwise seen from above
    (front-left, front-mid, front-right, right-mid, ...); the corners raised by `lift`."""
    out = []
    for (x0, z0), (x1, z1) in (((-1, 1), (1, 1)), ((1, 1), (1, -1)), ((1, -1), (-1, -1)), ((-1, -1), (-1, 1))):
        out.append(np.array([x0 * r, y + lift, z0 * r]))
        if mid:
            out.append(np.array([(x0 + x1) / 2 * r, y, (z0 + z1) / 2 * r]))
    return out


def band(B, lo, hi, chart, rng):
    """Faces between two rings of the same length (lo under hi), looking out."""
    n = len(lo)
    for i in range(n):
        j = (i + 1) % n
        F(B, [lo[i], lo[j], hi[j], hi[i]], chart, rng)


def crystal_lamp():
    B = EB("GrottoGate_CrystalLamp", "lamp")
    rng = np.random.default_rng(3401)
    # the pedestal: plinth, a tier, the carved block, two caps narrowing to the lantern floor
    frustum(B, -.05, .12, .55, .55, "lamp", rng)
    frustum(B, .12, .22, .47, .45, "lamp", rng)
    box(B, (-.38, .22, -.38), (.38, .72, .38), "carving", rng, faces="xXzZ")
    frustum(B, .72, .8, .44, .44, "lamp", rng, top=False)
    F(B, square_ring(.8, .44, mid=False), "lamp", rng)
    frustum(B, .8, .9, .36, .3, "lamp", rng)
    frustum(B, .9, .96, .39, .39, "lamp", rng)
    # a lotus seat for the crystals: petals turned out
    n = 8 if not low() else 0
    for k in range(n):
        a0 = TAU * k / n
        d = np.array([math.cos(a0), 0, math.sin(a0)])
        side = np.cross(UP, d)
        foot = UP * .96 + d * .1
        tip = UP * 1.08 + d * .2
        F(B, [foot + side * .06, foot - side * .06, tip], "bronze", rng)
    # four posts and the frame under the roof
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(B, (sx * .3 - .04, .96, sz * .3 - .04), (sx * .3 + .04, 1.7, sz * .3 + .04), "lamp", rng, faces="xXzZ")
    frustum(B, 1.7, 1.78, .38, .38, "lamp", rng, top=False)
    # the roof: a thin eave with lifted corners, slopes curving up to a point, ridges on the hips
    e, y_e, apex = .56, 1.84, 2.12
    lift = .17 if not low() else .1
    rings = []
    for t in ((0, .3, .62, 1.0) if not low() else (0, .5, 1.0)):
        r = e * (1 - t) + .05 * t
        y = y_e + (apex - y_e) * t ** 2.2
        rings.append(square_ring(y, r, lift * (1 - t) ** 2.5))
    eave_lo = [q - UP * .06 for q in rings[0]]
    ceil = square_ring(1.78, .38)
    band(B, eave_lo, rings[0], "roof", rng)
    band(B, ceil, eave_lo, "roof", rng)
    for lo_, hi_ in zip(rings, rings[1:]):
        band(B, lo_, hi_, "roof", rng)
    F(B, rings[-1], "roof", rng)
    if not low():
        for c in range(0, 8, 2):
            for lo_, hi_ in zip(rings, rings[1:]):
                a_, b_ = lo_[c] + UP * .035, hi_[c] + UP * .035
                out = unit(np.r_[lo_[c][0], 0, lo_[c][2]])
                side = np.cross(UP, out) * .025
                F(B, [a_ - side - UP * .035, a_, b_, b_ - side - UP * .035], "roof", rng)
                F(B, [a_ + side - UP * .035, a_, b_, b_ + side - UP * .035][::-1], "roof", rng)
    # finial: a bead and a spike
    n = 6
    ring = lambda y, r: [np.array([r * math.cos(TAU * k / n), y, r * math.sin(TAU * k / n)]) for k in range(n)]  # noqa: E731
    a, b, c = ring(apex - .02, .045), ring(apex + .06, .07), ring(apex + .13, .035)
    for k in range(n):
        j = (k + 1) % n
        for r0, r1 in ((a, b), (b, c)):
            F(B, [r0[j], r0[k], r1[k], r1[j]], "bronze", rng)
        F(B, [c[j], c[k], np.array([0, 2.3, 0])], "bronze", rng)
    # the crystal heart: one long crystal (0.64 m) and small ones round its foot
    cl.crystal(B, (0, .98, 0), UP + np.array([.02, 0, .01]), .64, .085, 3411)
    for k, (a_, L) in enumerate(((0.4, .32), (2.0, .26), (3.4, .3), (5.0, .22))[: 4 if not low() else 2]):
        d = np.array([math.cos(a_), 0, math.sin(a_)])
        cl.crystal(B, d * .06 + UP * .99, unit(UP * 1.3 + d * .75), L, L * .2, 3420 + k)
    B.col((0, 1.15, 0), (1.0, 2.3, 1.0))
    B.points["P_light"] = np.array([0, 1.3, 0])
    B.extras.update(note="stone lamp 1.1 x 1.1 x 2.3 with a cyan crystal heart 0.64 m tall; stands on the flat beside the steps, "
                         "front (+z) towards the path; put a cyan point light (#5FF2FF, 6-8 m) at P_light", glow="#" + GLOW)
    return B


# =====================================================================
# 07-09 wet mossy rocks
# =====================================================================

def fit(B, size, floor=0.0, node="Main", mat="main", centre_x=0.0):
    """Scale the piece to its drawn size (x, y, z) with its foot at `floor`."""
    p = B.part(node, mat)
    q = np.array(p.p)
    lo, hi = q.min(0), q.max(0)
    k = np.asarray(size, float) / np.maximum(hi - lo, 1e-6)
    c = (lo + hi) / 2
    q = (q - [c[0], lo[1], c[2]]) * k + [centre_x, floor, 0]
    p.p = list(q)


def fit_all(B, size, floor=0.0):
    """Scale every part of a small piece to its drawn size (x, y, z), the foot at `floor`, centred on the y axis."""
    q = np.array([x for p in B.parts.values() for x in p.p])
    lo, hi = q.min(0), q.max(0)
    k = np.asarray(size, float) / np.maximum(hi - lo, 1e-6)
    c = (lo + hi) / 2
    for p in B.parts.values():
        p.p = [(np.asarray(x) - [c[0], lo[1], c[2]]) * k + [0, floor, 0] for x in p.p]


def wet_rock_a():
    B = EB("GrottoGate_WetRockA", "rock")
    env.rock_piece(B, (0, .2, 0), (.85, .3, .55), 3501, "wetrock", .14, floor=0, around=14, rows=8, cuts=7)
    fit(B, (1.65, .46, 1.05))
    B.col((0, .2, 0), (1.4, .4, .85))
    B.extras["note"] = "low flat wet stone 1.65 x 1.05 x 0.46 by the shallows; moss on the side away from the water (-z)"
    return B


def wet_rock_b():
    """A pointed spire: a faceted ring at the foot, two narrowing rings and a leaning tip, cut flat (anime rock)."""
    B = EB("GrottoGate_WetRockB", "rock")
    rng = np.random.default_rng(3511)
    n = 7 if not low() else 5
    tip = np.array([.12, 1.0, -.05])
    rings = []
    for y, r in ((0.0, 1.0), (.4, .62), (.72, .3)):
        ring = []
        for k in range(n):
            a = TAU * k / n + rng.uniform(-.2, .2)
            rr = r * rng.uniform(.85, 1.1)
            ring.append(np.array([math.cos(a) * rr * .5 + tip[0] * y, y, math.sin(a) * rr * .3 + tip[2] * y]))
        rings.append(ring)
    rings[0] = [q - UP * .12 for q in rings[0]]
    for lo_, hi_ in zip(rings, rings[1:]):
        for k in range(n):
            j = (k + 1) % n
            F(B, [lo_[j], lo_[k], hi_[k], hi_[j]], "mossrock", rng)
    for k in range(n):
        j = (k + 1) % n
        F(B, [rings[-1][j], rings[-1][k], tip], "mossrock", rng)
    F(B, rings[0], "wetrock", rng)
    fit(B, (1.4, 1.42, .84), floor=-.16)
    B.col((0, .5, 0), (1.0, 1.1, .6))
    B.extras["note"] = "pointed wet spire 1.4 x 0.84 x 1.26 over the ground (0.16 m more under it); set along the cliff foot, broken face to the steps"
    return B


def wet_rock_c():
    B = EB("GrottoGate_WetRockC", "rock")
    env.rock_piece(B, (-.52, .62, 0), (.5, .68, .66), 3521, "mossrock", .14, floor=0, around=13, rows=9, cuts=7)
    n_left = len(B.part("Main", "main").p)
    env.rock_piece(B, (.5, .48, .05), (.42, .52, .6), 3522, "wetrock", .14, floor=0, around=12, rows=8, cuts=7)
    p = B.part("Main", "main")
    q = np.array(p.p)
    lo, hi = q.min(0), q.max(0)
    k = np.array([1.92, 1.32, 1.36]) / (hi - lo)
    c = (lo + hi) / 2
    q = (q - [c[0], lo[1], c[2]]) * k
    # keep the 0.10 m crack between the two halves: each rock slides sideways as a whole (no flattened faces)
    q[:n_left, 0] -= max(0, q[:n_left, 0].max() + .05)
    q[n_left:, 0] += max(0, .05 - q[n_left:, 0].min())
    q[n_left:, 1] -= .01  # flat bottoms must not share the ground plane
    p.p = list(q)
    # the shared foot under both
    env.rock_piece(B, (0, .04, 0), (.9, .12, .6), 3523, "wetrock", .1, floor=-.02, around=10, rows=5, cuts=4)
    B.col((-.5, .6, 0), (.9, 1.2, 1.1))
    B.col((.5, .45, 0), (.8, .9, 1.0))
    B.extras["note"] = "two rocks on one foot with a 0.10 m crack between (seep water runs into the gutter through it); the low one (+x) to the water"
    return B


# =====================================================================
# 10-12 plants
# =====================================================================

def ivy():
    B = EB("GrottoGate_Ivy", "plant")
    rng = np.random.default_rng(3601)
    # the mossy lip the ivy hangs from: 1.6 m along x, 0.2 m high, standing 0.4 m off the wall
    env.rock_piece(B, (0, -.1, .18), (.82, .12, .22), 3602, "mossrock", .12, floor=-.2, around=11, rows=5, cuts=4)
    fit(B, (1.6, .2, .4), floor=-.2)
    p = B.part("Main", "main")
    p.p = [q + [0, 0, .2] for q in p.p]
    for cards_k, (x, L) in enumerate(((-.5, 1.6), (.05, 1.0), (.52, 1.3))):
        for c in range(3 if not low() else 1):
            a = (c - 1) * .55
            r = np.array([math.cos(a), 0, math.sin(a)])
            w = rng.uniform(.38, .5) if c != 1 else rng.uniform(.45, .55)
            top = np.array([x + rng.uniform(-.05, .05), -.12, .2 + c * .03])
            card(B, top - UP * L, r, UP, w, L, "ivy", bend=(0, 0, 0), segs=2 if not low() else 1, normal=(r[2] * 0 + 0, .2, 1))
    del p
    B.extras["note"] = "ivy from a mossy lip: origin on the lip, wall at z = 0, hangs to 1.8 m below; three bunches long, short, middle; keep it off the lamp"
    return B


def fern():
    B = EB("GrottoGate_Fern", "plant")
    rng = np.random.default_rng(3701)
    env.rock_piece(B, (0, .02, 0), (.09, .05, .08), 3702, "soil", .2, floor=-.02, around=7, rows=4, cuts=2)
    n = 9 if not low() else 5
    for k in range(n):
        a = TAU * k / n + rng.uniform(-.2, .2)
        d = np.array([math.sin(a), 0, math.cos(a)])
        short = .7 if d[2] > .3 else 1.0  # shorter towards the path (+z)
        R = (.34 if abs(d[0]) > abs(d[2]) else .27) * short * rng.uniform(.9, 1.0)
        peak = rng.uniform(.38, .44) * (1 if short == 1 else .75)
        segs = 4 if not low() else 2
        # rises to its top at 60 % of its length, the tip bends down to a quarter of that
        pts = [np.array([0, .03, 0]) + d * R * (t ** .7) + UP * peak * (3.33 * t - 2.78 * t * t) for t in np.linspace(0, 1, segs + 1)]
        side = np.cross(UP, d)
        widths = [.03] + [w for w in np.interp(np.linspace(0, 1, segs + 1)[1:], [0, .3, .8, 1], [.07, .2, .15, .03])]
        strip(B, pts, widths, lambda t: side, "frond", lambda t: unit(UP * 1.0 + d * (.2 + t)))
    B.extras["note"] = "small fern 0.68 x 0.55 x 0.44 from a root 0.16 across; shorter fronds to the path side (+z)"
    return B


def flowers():
    B = EB("GrottoGate_Flowers", "plant")
    rng = np.random.default_rng(3801)
    # leaves low round the foot
    n = 7 if not low() else 4
    for k in range(n):
        a = TAU * k / n + rng.uniform(-.2, .2)
        d = np.array([math.sin(a), 0, math.cos(a)])
        L = rng.uniform(.16, .22)
        pts = [d * L * t + UP * (.12 * math.sin(t * math.pi * .7)) for t in np.linspace(0, 1, 3)]
        strip(B, pts, [.02, .07, .03], lambda t, d=d: np.cross(UP, d), "leaf", lambda t: UP)
    # stems and flowers: low at the front (+z), high at the back
    m = 7 if not low() else 4
    for k in range(m):
        a = TAU * k / m + rng.uniform(-.3, .3)
        rr = rng.uniform(.04, .12)
        foot = np.array([math.sin(a) * rr * .4, 0, math.cos(a) * rr * .4])
        top_ = np.array([math.sin(a) * rr, 0, math.cos(a) * rr])
        h = .4 - .16 * (top_[2] + .12) / .24 + rng.uniform(-.02, .02)
        top_[1] = h
        strip(B, [foot, (foot + top_) / 2 + [0, .02, 0], top_], [.012, .01, .008], lambda t: np.array([1, 0, 0]), "stem", lambda t: np.array([0, 0, 1]))
        face_dir = unit(UP * 1.0 + np.array([math.sin(a), 0, math.cos(a)]) * .5 + np.array([0, 0, .5]))
        r = unit(np.cross(face_dir, [0, 0, 1]) if abs(face_dir[2]) < .9 else np.cross(face_dir, [1, 0, 0]))
        u = np.cross(r, face_dir)
        size = .085 if k % 3 else .065
        c = top_ - face_dir * .004  # the stem tip passes through the head
        p = B.part("Cards", "card")
        bi = len(p.p)
        for q in (c - r * size / 2 - u * size / 2, c + r * size / 2 - u * size / 2, c + r * size / 2 + u * size / 2, c - r * size / 2 + u * size / 2):
            p.point(q)
        p.face((bi, bi + 1, bi + 2, bi + 3), np.array([(0, 1), (1, 1), (1, 0), (0, 0)]), "flower" if k % 4 != 3 else "bud")
        nd = B.normals.setdefault(("Cards", "card"), {})
        for i in range(4):
            nd[bi + i] = face_dir
    fit_all(B, (.45, .4, .38))
    B.extras["note"] = "white five-petal flowers 0.45 x 0.38 x 0.4 (heads about 0.08 m), low in front (+z), high behind; scatter by wet rocks"
    return B


# =====================================================================
# 13 seep fall
# =====================================================================

def seep():
    B = EB("GrottoGate_Seep", "falls")
    rng = np.random.default_rng(3901)
    # the lip: mossy rocks 1.7 m up standing out over the pool; a wall of wet rock under them
    for k, (x, w) in enumerate(((-.55, .34), (0, .42), (.55, .32))):
        env.rock_piece(B, (x, 1.5, -.2), (w, .2, .27), 3910 + k, "mossrock", .14, floor=1.3, around=9, rows=5, cuts=4)
    # the wet rock behind the water, and a boulder each side, all reaching up under the lip
    env.rock_piece(B, (0, .8, -.3), (.62, .85, .2), 3920, "wetrock", .1, floor=0, around=9, rows=6, cuts=3)
    for k, (x, h) in enumerate(((-.58, .62), (.56, .5))):
        # the low rock has fewer rows and its round foot stops above the floor: sit it 0.08 m lower
        env.rock_piece(B, (x, h - (.08 if low() else 0), -.14), (.24, h + .1, .22), 3921 + k, "mossrock", .14, floor=0, around=8, rows=6, cuts=4)
    # two thin falls (the main one 0.08 m), a drop of 1.35 m
    path = np.c_[np.full(6, -.1), np.linspace(1.4, .04, 6), .1 + .1 * np.linspace(0, 1, 6) ** 2]
    cl.curtain(B, path, np.linspace(.08, .11, 6), u0=.05, seed=3, cols=1)
    path2 = np.c_[np.full(5, .26), np.linspace(1.36, .04, 5), .08 + .08 * np.linspace(0, 1, 5) ** 2]
    cl.curtain(B, path2, np.linspace(.05, .07, 5), u0=.6, seed=4, cols=1)
    cl.splash(B, (-.1, .0, .2), .4, 3 if not low() else 2, 3931)
    cl.splash(B, (.26, .0, .16), .28, 2, 3932)
    # the shallow pool, its rim of small wet stones
    p = B.part("Pool", "cardwater")
    bi = len(p.p)
    for q in ((-.7, .04, .55), (.7, .04, .55), (.7, .04, -.15), (-.7, .04, -.15)):
        p.point(np.array(q))
    p.face((bi, bi + 1, bi + 2, bi + 3), np.array([(0, 1), (1, 1), (1, 0), (0, 0)]), "pool")
    B.normals.setdefault(("Pool", "cardwater"), {}).update({bi + i: UP for i in range(4)})
    m = 8 if not low() else 5
    for k in range(m):
        a = math.pi * (k + .5) / m
        c = np.array([-.72 * math.cos(a), .03, .2 + .36 * math.sin(a)])
        s = rng.uniform(.08, .13)
        env.rock_piece(B, c, (s * 1.2, s * .5, s), 3940 + k, "rimstone", .12, floor=-.02, around=6, rows=4, cuts=2)
    B.points["P_splash"] = np.array([-.1, 0, .2])
    B.points["P_out"] = np.array([.7, 0, .45])
    B.extras.update(note="thin seep under a crack: origin at the foot, lip 1.7 m up, falls 1.35 m into a pool 0.10 m deep; "
                         "the water leaves at P_out towards the step gutter; scroll GrottoGate_Water along v")
    return B


PIECES = [strata_a, strata_b, strata_c, strata_far, steps_cut, steps_rubble, crystal_lamp, wet_rock_a, wet_rock_b, wet_rock_c, ivy, fern, flowers, seep]


# =====================================================================
# pictures
# =====================================================================

def cells(u, v, grid):
    cu, cv = np.floor(u * grid[0]), np.floor(v * grid[1])
    lu, lv = u * grid[0] - cu, v * grid[1] - cv
    cid = cu + cv * grid[0]
    return lu, lv, cid


def stone_cells(base, light, dark, seed, grid, laminae=3, moss=.8, line="2A2E30", heavy=False):
    """A chart of painted stones, one per cell: its own tone, soft light on the upper left, a dark outline, thin layer lines,
    a crack or two and moss along the top edge (a face fills one cell, see cell_uv). heavy: the top row of cells are the
    mossy stones (a band of moss over the upper half, running down in drips), the bottom row the plain ones."""
    base, light, dark, ink = hexc(base), hexc(light), hexc(dark), hexc(line)

    def fn(p, n, u, v):
        lu, lv, cid = cells(u, v, grid)
        tone = (np.sin(cid * 12.9898 + seed) * 43758.5453) % 1
        out = mix(base, dark, smooth(.3, .8, tn(u, v, 3.0, seed)) * .7)
        out = mix(out, light, smooth(.55, .85, tn(u, v, 6.0, seed + 1)) * .45)
        out = out * (.86 + .26 * tone[:, None])
        out = mix(out, light * 1.05, smooth(.45, .0, lu + lv) * .35)          # light on the upper left
        out = mix(out, dark * .8, smooth(.55, 1.0, lu * .5 + lv * .7) * .3)    # shade lower right
        lam = .5 + .5 * np.sin(TAU * (lv * laminae + .3 * tn(u, v, 2.0, seed + 2)))
        out = mix(out, dark * .85, smooth(.92, 1, lam) * .35)
        crack = smooth(.018, .0, np.abs(tn(u, v, 3.0, seed + 3, 2) - .5)) * smooth(.5, .62, tn(u, v, 2.0, seed + 4))
        out = mix(out, ink, crack * .75)
        edge = np.minimum(np.minimum(lu, 1 - lu), np.minimum(lv, 1 - lv))
        out = mix(out, ink, smooth(.045, .0, edge) * .85)
        out = mix(out, light * 1.12, smooth(.03, .06, edge) * smooth(.1, .06, edge) * smooth(.4, 0, lv) * .4)
        m = smooth(.22, .0, lv + .12 * (tn(u, v, 6.0, seed + 5) - .5)) * smooth(.35, .6, tn(u, v, 5.0, seed + 6)) * moss
        if heavy:
            cv = np.floor(v * grid[1])
            drip = smooth(.03, 0, np.abs(((lu * 5 + .4 * tn(u, v, 2.0, seed + 8)) % 1) - .5) - .12) * smooth(.75, .3, lv)
            band = smooth(.5, .2, lv + .18 * (tn(u, v, 4.0, seed + 9) - .5)) * (.55 + .45 * smooth(.3, .6, tn(u, v, 7.0, seed + 6)))
            m = np.where(cv < 1, np.maximum(band, drip * .8), m)
        out = mix(out, hexc("5E8A34"), m)
        out = mix(out, hexc("9CC458"), m * smooth(.6, .85, tn(u, v, 12.0, seed + 7)) * .7)
        return np.clip(out, 0, 1)
    return fn


def bed_paint(base, light, dark, seed, laminae=4):
    """A bed of rock seen from the front: tone patches, thin layer lines, cracks with a lit edge, a little moss along the top."""
    base, light, dark = hexc(base), hexc(light), hexc(dark)

    def fn(p, n, u, v):
        k = tn(u, v, 3.0, seed)
        out = mix(base, dark, smooth(.35, .78, k))
        out = mix(out, light, smooth(.55, .85, tn(u, v, 6.0, seed + 1)) * .5)
        lam = .5 + .5 * np.sin(TAU * (v * laminae + .35 * tn(u, v, 2.0, seed + 2)))
        out = mix(out, dark * .85, smooth(.9, 1, lam) * .45)
        out = mix(out, light * 1.04, smooth(.12, 0, lam) * .25)
        crack = smooth(.022, .0, np.abs(tn(u, v, 3.0, seed + 3, 2) - .5)) * smooth(.45, .6, tn(u, v, 2.0, seed + 4))
        out = mix(out, dark * .5, crack * .8)
        out = mix(out, light * 1.1, smooth(.02, .0, np.abs(tn(u, v, 3.0, seed + 3, 2) - .53)) * smooth(.45, .6, tn(u, v, 2.0, seed + 4)) * .4)
        moss = smooth(.1, .0, v) * smooth(.45, .65, tn(u, v, 5.0, seed + 5))
        out = mix(out, hexc("5E8A34"), moss * .8)
        return np.clip(out, 0, 1)
    return fn


def paint_under(p, n, u, v):
    out = mix(hexc("464B51"), hexc("2E3236"), smooth(.3, .8, tn(u, v, 3.0, 3051)))
    drip = smooth(.03, 0, np.abs(((u * 7 + .3 * tn(u, v, 2.0, 3052)) % 1) - .5))
    out = mix(out, hexc("6E8A90"), drip * .35)
    return mix(out, hexc("3E5A2A"), smooth(.6, .75, tn(u, v, 4.0, 3053)) * .5)


def paint_crackwall(p, n, u, v):
    out = mix(hexc("2E3438"), hexc("1E2326"), smooth(.3, .8, tn(u, v, 3.0, 3061)))
    out = mix(out, hexc("3F6A3A"), smooth(.55, .7, tn(u, v, 4.0, 3062)) * .7)
    return mix(out, hexc("9ED8E0"), smooth(.03, 0, np.abs(u - .5 - .1 * (tn(u, v, 2.0, 3063) - .5))) * .5)


def paint_moss(p, n, u, v):
    out = mix(hexc("4E7A2C"), hexc("2F5220"), smooth(.35, .75, tn(u, v, 4.0, 3071)))
    out = mix(out, hexc("8CB84A"), smooth(.55, .8, tn(u, v, 9.0, 3072)) * .6)
    out = mix(out, hexc("B8D86A"), smooth(.8, .9, tn(u, v, 16.0, 3073)) * .4)
    bare = smooth(.44, .56, tn(u, v, 3.0, 3074))
    stone = mix(hexc("7A8288"), hexc("525A60"), smooth(.3, .8, tn(u, v, 5.0, 3075)))
    return mix(out, stone, bare * .85)


def paint_cut(p, n, u, v):
    """Cut grey-blue stone; a chiselled darker border all round (the joints between stones fall on the face edges)."""
    out = mix(hexc("9AA0A3"), hexc("767C80"), smooth(.3, .8, tn(u, v, 3.0, 3081)))
    out = mix(out, hexc("C0C5C4"), smooth(.6, .85, tn(u, v, 7.0, 3082)) * .4)
    edge = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    joints = smooth(.025, .0, np.abs(((u * 2.0) % 1) - .5) - .47)
    out = mix(out, hexc("3E4448"), np.maximum(smooth(.02, 0, edge), joints) * .7)
    out = mix(out, hexc("5E8A34"), smooth(.05, .0, edge) * smooth(.5, .7, tn(u, v, 6.0, 3083)) * .8)
    return np.clip(out, 0, 1)


def paint_cutside(p, n, u, v):
    return mix(paint_cut(p, n, u, v) * .78, hexc("2E4A3A"), .15)


def paint_gutter(p, n, u, v):
    out = mix(hexc("3A4248"), hexc("252B30"), smooth(.3, .8, tn(u, v, 4.0, 3091)))
    return mix(out, hexc("3E6A3A"), smooth(.6, .75, tn(u, v, 5.0, 3092)) * .6)


def paint_kerb(p, n, u, v):
    out = mix(hexc("8A8F90"), hexc("646A6C"), smooth(.3, .8, tn(u, v, 3.0, 3101)))
    out = mix(out, hexc("5E8A34"), smooth(.6, .75, tn(u, v, 4.0, 3102)) * .75)
    return mix(out, hexc("2E3436"), smooth(.02, 0, np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))) * .6)


def paint_rubble(p, n, u, v):
    out = mix(hexc("8E918C"), hexc("666A66"), smooth(.3, .8, tn(u, v, 3.0, 3111)))
    out = mix(out, hexc("B8BAB2"), smooth(.6, .85, tn(u, v, 6.0, 3112)) * .45)
    out = mix(out, hexc("4C5048"), smooth(.02, 0, np.abs(tn(u, v, 3.0, 3113, 2) - .5)) * .6)
    return mix(out, hexc("5E8A34"), smooth(.62, .75, tn(u, v, 4.0, 3114)) * .7)


def paint_soil(p, n, u, v):
    out = mix(hexc("3E4630"), hexc("2A3020"), smooth(.3, .8, tn(u, v, 4.0, 3121)))
    return mix(out, hexc("6E9A3C"), smooth(.45, .7, tn(u, v, 7.0, 3122)) * .8)


def paint_lamp(p, n, u, v):
    out = mix(hexc("8C9296"), hexc("62686E"), smooth(.3, .8, tn(u, v, 3.0, 3131)))
    out = mix(out, hexc("B4B8B6"), smooth(.6, .85, tn(u, v, 7.0, 3132)) * .4)
    return mix(out, hexc("5E8A34"), smooth(.66, .78, tn(u, v, 4.0, 3133)) * .6)


def paint_carving(p, n, u, v):
    """A carved panel: a sunk frame and a cloud scroll in low relief (light upper edges, dark lower)."""
    out = paint_lamp(p, n, u, v)
    x, y = u - .5, v - .55
    frame = np.maximum(np.abs(u - .5), np.abs(v - .5))
    out = mix(out, out * .62, smooth(.4, .41, frame) * smooth(.45, .44, frame))
    out = mix(out, out * 1.18, smooth(.37, .38, frame) * smooth(.4, .39, frame))
    r = np.hypot(x * 1.2, y)
    ang = np.arctan2(y, x)
    spiral = np.sin(TAU * (r * 5 - ang / TAU))
    inside = smooth(.3, .26, r)
    out = mix(out, out * .7, smooth(.3, .7, spiral) * inside * .8)
    out = mix(out, np.minimum(out * 1.2, 1), smooth(-.3, -.7, spiral) * inside * .5)
    return np.clip(out, 0, 1)


def paint_roof(p, n, u, v):
    out = mix(hexc("6C7072"), hexc("4A4E50"), smooth(.3, .8, tn(u, v, 3.0, 3141)))
    rib = smooth(.08, .0, np.abs(((u * 6) % 1) - .5) - .38)
    out = mix(out, hexc("2E3234"), rib * .6)
    return mix(out, hexc("5E8A34"), smooth(.6, .75, tn(u, v, 5.0, 3142)) * .7)


def paint_bronze(p, n, u, v):
    out = mix(hexc("B8974E"), hexc("7E6230"), smooth(.3, .8, tn(u, v, 4.0, 3151)))
    return mix(out, hexc("6E9E8A"), smooth(.6, .8, tn(u, v, 5.0, 3152)) * .5)


def paint_glow(p, n, u, v):
    """Cyan crystal round #5FF2FF: light faces, a white core line, deep blue towards the foot."""
    face = np.abs(((u * 6) % 1) - .5) * 2
    out = mix(hexc(GLOW), hexc("1FA8C0"), smooth(.0, 1, face) * .6 + v * .3)
    out = mix(out, hexc("E8FFFF"), smooth(.8, 1, 1 - face) * .7 * (1 - v * .6))
    out = mix(out, hexc("0E5E78"), smooth(.55, 1, v) * .6)
    return np.clip(out, 0, 1)


OPAQUE = [("slate", 384, 192, stone_cells("66707A", "96A0A8", "3E464E", 3001, (4, 2), heavy=True)),
          ("rust", 384, 192, stone_cells("9A5A48", "BC7C64", "683A2E", 3011, (4, 2), 2, .5, "3A2420", heavy=True)),
          ("pale", 384, 192, stone_cells("BDB29C", "DAD2C0", "8E8270", 3021, (4, 2), 4, .7, "4E4A40", heavy=True)),
          ("under", 128, 128, paint_under), ("crackwall", 64, 160, paint_crackwall), ("moss", 192, 192, paint_moss),
          ("cut", 256, 128, stone_cells("8E969C", "B8BEC0", "5E666C", 3081, (4, 2), 0, .5)), ("cutside", 128, 64, paint_cutside), ("gutter", 96, 96, paint_gutter),
          ("kerb", 128, 128, stone_cells("8A9092", "AEB4B4", "5E6466", 3101, (2, 2), 0, 1.0)), ("rubble", 192, 192, paint_rubble), ("soil", 128, 128, paint_soil),
          ("lamp", 128, 128, stone_cells("8C9296", "B4B8B6", "62686E", 3131, (2, 2), 0, .9)), ("carving", 160, 160, paint_carving), ("roof", 128, 128, paint_roof),
          ("bronze", 48, 48, paint_bronze), ("crystal", 96, 128, paint_glow),
          ("wetrock", 192, 192, env.rock_paint(hexc("5A5F66"), hexc("8A9098"), hexc("33373D"), 3031, moss=.5, wet=True)),
          ("mossrock", 192, 192, env.rock_paint(hexc("646A70"), hexc("959BA2"), hexc("3A3F45"), 3041, moss=.95, wet=True)),
          ("rimstone", 128, 128, env.rock_paint(hexc("8E918C"), hexc("BABCB4"), hexc("5A5E5A"), 3045, moss=.35, wet=True))]


def draw_frond(w, h, seed):
    """One fern frond pointing up: a thin stalk and paired leaflets getting smaller to the tip."""
    cv = Canvas(w, h)
    rng = np.random.default_rng(seed)
    tones = [hexc("1F4520"), hexc("3E7F3A"), hexc("6BAF4A"), hexc("9ACF66")]
    base, tip = np.array([w / 2, h - 2]), np.array([w / 2 + rng.uniform(-3, 3), 3])
    pts = bezier(base, (base + tip) / 2 + [rng.uniform(-4, 4), 0], tip, 22)
    for i in range(2, len(pts) - 1):
        t = i / len(pts)
        sz = (1 - t) ** .7 * w * .46 + 3
        for side in (-1, 1):
            ang = -math.pi / 2 + side * 1.05 - side * .25 * t
            c = pts[i] + np.array([math.cos(ang + math.pi / 2 * 0), math.sin(ang)]) * 0 + np.array([side * sz * .45, -sz * .12])
            leaf(cv, c[0], c[1], sz, sz * .36, math.atan2(-.25, side), tones[1 + (i % 3)], tones[0], tip=.1)
    line(cv, np.c_[pts, np.linspace(1.6, .5, len(pts))], hexc("4E7A30"))
    return cv.bleed()


def draw_leafcard(w, h, seed):
    cv = Canvas(w, h)
    leaf(cv, w / 2, h / 2, h * .95, w * .8, math.pi / 2, hexc("4E8C3A"), hexc("23482A"), tip=.25)
    line(cv, [(w / 2, h * .05, .8), (w / 2, h * .95, 1.2)], hexc("8CC060"))
    return cv.bleed()


def draw_stem(w, h, seed):
    cv = Canvas(w, h)
    line(cv, [(w / 2, 0, w * .32), (w / 2, h, w * .38)], hexc("4E8034"))
    return cv.bleed()


def draw_flower(w, h, seed, bud=False):
    """A white flower seen from the front: five petals with a pale green base, a warm yellow heart."""
    cv = Canvas(w, h)
    c = np.array([w / 2, h / 2])
    if bud:
        leaf(cv, c[0], c[1], h * .7, w * .38, -math.pi / 2, hexc("F2F0E6"), hexc("9AB08A"), tip=.3)
        leaf(cv, c[0], c[1] + h * .2, h * .3, w * .3, -math.pi / 2, hexc("5E9040"), hexc("2E5A24"))
        return cv.bleed()
    for k in range(5):
        a = -math.pi / 2 + TAU * k / 5
        pc = c + np.array([math.cos(a), math.sin(a)]) * w * .22
        leaf(cv, pc[0], pc[1], w * .46, w * .3, a, hexc("FBFAF4"), hexc("A6B0A0"), tip=-.3)
    disc(cv, c[0], c[1], w * .1, hexc("F2C232"))
    disc(cv, c[0] - w * .02, c[1] - w * .02, w * .045, hexc("FFE680"))
    return cv.bleed()


CARDS = [("ivy", 128, 256, lambda w, h: cl.draw_drape(w, h, 3201, vines=True)),
         ("mossdrape", 256, 128, lambda w, h: cl.draw_drape(w, h, 3202)),
         ("frond", 64, 256, lambda w, h: draw_frond(w, h, 3203)),
         ("leaf", 48, 128, lambda w, h: draw_leafcard(w, h, 3204)),
         ("stem", 16, 64, lambda w, h: draw_stem(w, h, 3205)),
         ("flower", 64, 64, lambda w, h: draw_flower(w, h, 3206)),
         ("bud", 32, 48, lambda w, h: draw_flower(w, h, 3207, bud=True)),
         ("foam", 256, 128, lambda w, h: cl.draw_foam(w, h, 3208)),
         ("pool", 160, 128, lambda w, h: cl.draw_pool(w, h, 3209)),
         ("tuft", 128, 64, lambda w, h: env.draw_grass(w, h, 3210, n=70, tall=(.3, .9), cols=(hexc("3E6A26"), hexc("C8E070"))))]

PICS = {}


def make_pictures():
    WORK.mkdir(parents=True, exist_ok=True)
    atlas = Atlas(1024)
    for name, w, h, fn in OPAQUE:
        fn.flat = True
        atlas.chart(name, w, h, fn)
    atlas.pack()
    pic = np.clip(atlas.paint([]), 0, 1)
    size, q = cl.jpeg_under(pic, WORK / "grotto_gate_stone.jpg", LIMIT_PIC)
    print(f"PICTURE grotto_gate_stone {size // 1024} KB quality {q}")
    kit.jpeg_bytes(pic, WORK / "grotto_gate_stone_512.jpg", 512, 90)
    cards = env.CardAtlas(512)
    for name, w, h, fn in CARDS:
        cards.chart(name, w, h, fn)
    cards.pack()
    img = cards.paint_rgba()
    env.save_png(img, WORK / "grotto_gate_cards.png", 512)
    env.save_png(img, WORK / "grotto_gate_cards_256.png", 256)
    cl.save_png(cl.water_picture(), WORK / "grotto_gate_water.png")
    for f in ("grotto_gate_cards.png", "grotto_gate_cards_256.png", "grotto_gate_water.png", "grotto_gate_stone_512.jpg"):
        print(f"PICTURE {f} {(WORK / f).stat().st_size // 1024} KB")
    PICS.update(atlas=atlas, cards=cards)


def image_for(mat):
    if mat in ("main", "glow"):
        return (WORK / ("grotto_gate_stone_512.jpg" if low() else "grotto_gate_stone.jpg")), PICS["atlas"]
    if mat in ("card", "cardwater"):
        return (WORK / ("grotto_gate_cards_256.png" if low() else "grotto_gate_cards.png")), PICS["cards"]
    if mat == "falls":
        return WORK / "grotto_gate_water.png", None
    raise KeyError(mat)


MAT_NAMES = dict(main="GrottoGate_Stone", glow="GrottoGate_CrystalGlow", falls="GrottoGate_Water", card="GrottoGate_Foliage", cardwater="GrottoGate_Pool")


def glow_material(image):
    m = env.material(MAT_NAMES["glow"], image, "glow")
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Emission Strength"].default_value = 2.2
    return m


def write(builds, path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats, imgs, report = {}, {}, []
    for B in builds:
        root = bpy.data.objects.new(B.name, None)
        bpy.context.scene.collection.objects.link(root)
        for (node, mat), part in B.parts.items():
            if not part.f:
                continue
            ipath, atlas = image_for(mat)
            if ipath not in imgs:
                imgs[ipath] = bpy.data.images.load(str(ipath))
            if mat not in mats:
                mats[mat] = glow_material(imgs[ipath]) if mat == "glow" else cl.material(MAT_NAMES[mat], imgs[ipath], mat)
            name = f"{B.name}_{node}" + ("" if mat in ("main", "card", "falls", "cardwater", "glow") else f"_{mat.capitalize()}")
            cl.mesh_object(name, part, atlas, mats[mat], root, B.normals.get((node, mat)), (node, mat) in B.smooth)
        for i, (c, s) in enumerate(B.cols):
            bpy.ops.mesh.primitive_cube_add(size=1, location=to_blender(c))
            ob = bpy.context.object
            ob.name = f"COL_{B.name}_{i}"
            ob.scale = (float(s[0]), float(s[2]), float(s[1]))
            ob.parent = root
            ob.display_type = "WIRE"
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        for name, at in B.points.items():
            e = bpy.data.objects.new(f"{B.name}_{name}", None)
            bpy.context.scene.collection.objects.link(e)
            e.location = to_blender(at)
            e.parent = root
        allp = np.array([q for p in B.parts.values() for q in p.p])
        ex = dict(B.extras)
        ex["kind"] = B.kind
        ex["size"] = [round(float(x), 2) for x in (allp.max(0) - allp.min(0))]
        ex["triangles"] = B.triangles()
        if B.cols:
            ex["collision"] = "nodes named COL_* are boxes to collide with; hide them"
        for k, v in ex.items():
            root[k] = v
        report.append((B.name, B.triangles(), ex["size"]))
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_yup=True, export_extras=True, export_apply=False,
                              export_image_format="AUTO", export_animations=False, export_materials="EXPORT", export_texcoords=True,
                              export_normals=True)
    return report


def main():
    make_pictures()
    for lo_ in (False, True):
        LOWK["on"] = lo_
        env.LOW["on"] = lo_
        kit.LOD["k"] = .55 if lo_ else 1.0
        builds = [f() for f in PIECES]
        path = OUT / ("grotto-gate-kit_low.glb" if lo_ else "grotto-gate-kit.glb")
        report = write(builds, path)
        total = 0
        for name, tris, size in report:
            total += tris
            print(f"GATE{'_LOW' if lo_ else ''} {name:24s} {tris:5d} tris  size {size}")
        nbytes = path.stat().st_size
        print(f"GATE{'_LOW' if lo_ else ''} total {total} tris  {nbytes // 1024} KB")
        if total > (LIMIT_TRIS_LOW if lo_ else LIMIT_TRIS) or nbytes > LIMIT_BYTES:
            raise RuntimeError(f"over the limit: {total} triangles, {nbytes} bytes")


if __name__ == "__main__":
    main()
