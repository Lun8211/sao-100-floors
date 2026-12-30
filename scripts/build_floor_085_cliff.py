"""Floor 85 cliffs and grotto kit after the approved paintings of the grotto gate and the boss hall:
layered cliff walls (grey, pale and rust strata, cracked into blocks, moss on the ledges), the grotto entrance steps, small
waterfalls, the dome of the boss hall with stalactites, and glowing crystal clusters.

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_085_cliff.py -- [names...] [notex]
(no names: everything)

Out ($FLOOR085_MODEL_DIR/cliff/, default <tmp>/floor-085-models/cliff/):
  <name>.glb, <name>_low.glb     every piece (<= 3000 triangles each)
  cliff_strata.jpg               the cliff picture: four bands of rock (grey, pale, rust, dark) one above the other, repeating
                                 sideways; a layer of rock takes one band
  cliff_moss.jpg                 moss, repeating both ways (ledges, tops)
  water_fall.png                 falling water with see-through, repeating both ways: scroll it along v (about -0.8 a second)
Shared pictures in models/work/: floor085_cliff_<1024|512>.jpg (crystals, stone, gold) and floor085_cliff_cards_<1024|512>.png
(moss drapes, vines, foam, pool, ferns). Axes as glTF: y up, the front (the cliff face, the falling water) looks along +z.

Cliff modules all start at the origin with the face running along +x and looking along +z, and end at P_port_1:
  cliff_straight 4 m x 8 m, cliff_convex (outer corner, turns to face +x), cliff_concave (inner corner, turns to face -x),
  cliff_tall 4 m x 12.5 m, cliff_low 4 m x 3 m, cliff_mossy 4 m x 8 m with a moss top, drapes and vines.
  The layers (heights, how far each stands out, which band) are the same in every module and the rock is only pushed about
  inside the module, so their ends meet; along a curve turn each next module up to about 15 degrees about its P_port_0.
Nodes: <Title>_Main / _Strata / _Moss / _Glow / _Cards / _Water; COL_<name>_<n> boxes; P_* places (P_port_*, P_light, P_splash).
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
import build_floor_085_buildings as bld  # noqa: E402
import build_floor_085_env as env  # noqa: E402
import floor_085_kit as kit  # noqa: E402
from build_floor_085_buildings import tn, to_blender  # noqa: E402
from build_floor_085_env import EB, Canvas, bezier, disc, face_out, gn, leaf, line, quad, unit  # noqa: E402
from floor_024_creature import Atlas  # noqa: E402
from floor_085_kit import hexc, mix, smooth  # noqa: E402

BASE = Path(os.environ.get("FLOOR085_MODEL_DIR") or Path(tempfile.gettempdir()) / "floor-085-models")
OUT = BASE / "cliff"
WORK = BASE / "work"
TAU = 2 * math.pi
UP = np.array([0, 1.0, 0])
LOW = env.LOW


def low():
    return LOW["on"]


def lod(fine, far):
    return far if low() else fine


# =====================================================================
# the cliff: layers of rock along a base line
# =====================================================================

def _layers():
    rng = np.random.default_rng(8501)
    hs = [1.5, .75, 1.3, .6, 1.6, .9, 1.2, .7, 1.45, 1.0, .8, 1.3, .9, 1.1]
    bands = [3, 0, 1, 0, 2, 0, 3, 1, 0, 2, 0, 1, 3, 0]
    out, y = [], 0.0
    for j, h in enumerate(hs):
        off = float(rng.uniform(-.3, .3)) - .11 * j
        out.append(dict(y0=y, y1=y + h, off=off, band=bands[j], uoff=float(rng.uniform(0, 1)), seed=100 + j))
        y += h
    return out


LAYERS = _layers()
DEPTH = 3.0


def base_straight(L=4.0):
    def f(s):
        return np.array([s, 0, 0.0]), np.array([0, 0, 1.0]), np.array([1.0, 0, 0])
    return f, L


def base_convex(R=2.0):
    def f(s):
        th = s / R
        P = np.array([R * math.sin(th), 0, -R + R * math.cos(th)])
        N = np.array([math.sin(th), 0, math.cos(th)])
        T = np.array([math.cos(th), 0, -math.sin(th)])
        return P, N, T
    return f, R * math.pi / 2


def base_concave(R=2.0):
    def f(s):
        th = s / R
        P = np.array([R * math.sin(th), 0, R - R * math.cos(th)])
        N = np.array([-math.sin(th), 0, math.cos(th)])
        T = np.array([math.cos(th), 0, math.sin(th)])
        return P, N, T
    return f, R * math.pi / 2


def cliff(B, base, H, seed, moss_top=False):
    """Layers of rock up to height H along the base line: each layer is cut into blocks that stand out a little more or less,
    its front has a lower and an upper chamfer, and the ledges between layers are mossy where they face up."""
    f, L = base
    rng = np.random.default_rng(seed)
    step = lod(.5, 1.0)
    n = max(2, int(round(L / step)))
    cols = np.linspace(0, L, n + 1)
    reps = max(1, round(L / 4))
    fade = lambda s: smooth(0, .6, s) * smooth(L, L - .6, s)  # noqa: E731
    layers = [dict(l) for l in LAYERS if l["y0"] < H - .2]
    layers[-1]["y1"] = H
    prof = {}  # (layer, column index, side) -> list of (d, y) front profile from bottom to top
    for j, lay in enumerate(layers):
        y0, y1 = lay["y0"], lay["y1"]
        h = y1 - y0
        blocks_ = []
        k = 0
        while k < n:
            size = int(rng.integers(2, 6)) if not low() else int(rng.integers(1, 3))
            blocks_ += [k] * size
            k += size
        blocks_ = blocks_[:n]
        jit = {b: float(rng.uniform(-.3, .3)) for b in set(blocks_)}
        cham = {b: float(rng.uniform(.14, .42)) for b in set(blocks_)}
        for k in range(n):
            for side, s in ((0, cols[k]), (1, cols[k + 1])):
                w = fade(s)
                d = lay["off"] + jit[blocks_[k]] * w
                crack = (side == 0 and k > 0 and blocks_[k - 1] != blocks_[k]) or (side == 1 and k < n - 1 and blocks_[k + 1] != blocks_[k])
                if crack:
                    d -= .26 * w
                bulge = .06 * w
                c = cham[blocks_[k]] * w + .12 * (1 - w)
                if low():
                    pts = [(d - .12, y0), (d + bulge, y0 + h * .3), (d - c, y1)]
                else:
                    pts = [(d - .14, y0), (d + bulge, y0 + min(.16, h * .2)), (d + bulge * .5, y1 - min(c, h * .35)), (d - c, y1)]
                prof[(j, k, side)] = pts
        lay["blocks"] = blocks_
    bandv = lambda lay, y: lay["band"] * .25 + .012 + (1 - (y - lay["y0"]) / (lay["y1"] - lay["y0"])) * (.25 - .024)  # noqa: E731

    def at(s, d, y):
        P, N, _ = f(s)
        return P + N * d + UP * y

    def put(pts, uv, mat, look):
        """look: a direction the face should look along roughly."""
        pts = [np.asarray(q, float) for q in pts]
        nrm = np.cross(pts[1] - pts[0], pts[-1] - pts[0])
        if len(pts) > 3:
            nrm = np.cross(pts[2] - pts[0], pts[3] - pts[1])
        if nrm @ look < 0:
            pts, uv = pts[::-1], uv[::-1]
        B.face(pts, uv, "x", mat.capitalize(), mat)

    for j, lay in enumerate(layers):
        for k in range(n):
            s0, s1 = cols[k], cols[k + 1]
            a, b = prof[(j, k, 0)], prof[(j, k, 1)]
            u0 = lay["uoff"] + s0 / L * reps
            u1 = lay["uoff"] + s1 / L * reps
            Nm = f((s0 + s1) / 2)[1]
            for r in range(len(a) - 1):
                q = [at(s0, a[r][0], a[r][1]), at(s1, b[r][0], b[r][1]), at(s1, b[r + 1][0], b[r + 1][1]), at(s0, a[r + 1][0], a[r + 1][1])]
                uv = [(u0, bandv(lay, a[r][1])), (u1, bandv(lay, b[r][1])), (u1, bandv(lay, b[r + 1][1])), (u0, bandv(lay, a[r + 1][1]))]
                put(q, uv, "strata", Nm)
            # the side of a block where the next one stands further in or out
            if k < n - 1:
                c = prof[(j, k + 1, 0)]
                if any(abs(p[0] - q_[0]) > 1e-4 for p, q_ in zip(b, c)):
                    T = f(s1)[2]
                    for r in range(len(b) - 1):
                        q = [at(s1, b[r][0], b[r][1]), at(s1, c[r][0], c[r][1]), at(s1, c[r + 1][0], c[r + 1][1]), at(s1, b[r + 1][0], b[r + 1][1])]
                        out_more = (b[r][0] + b[r + 1][0]) > (c[r][0] + c[r + 1][0])
                        uv = [(u1, bandv(lay, b[r][1])), (u1 + .05, bandv(lay, c[r][1])), (u1 + .05, bandv(lay, c[r + 1][1])), (u1, bandv(lay, b[r + 1][1]))]
                        put(q, uv, "strata", T if out_more else -T)
            # the ledge on top of this layer, to the foot of the next one (or the top of the cliff)
            top_a, top_b = a[-1], b[-1]
            y = lay["y1"]
            if j + 1 < len(layers):
                na, nb = prof[(j + 1, k, 0)][0], prof[(j + 1, k, 1)][0]
                q = [at(s0, top_a[0], y), at(s1, top_b[0], y), at(s1, nb[0], y), at(s0, na[0], y)]
                up = (top_a[0] + top_b[0]) > (na[0] + nb[0])
                if up:
                    uv = [(p[0] / 2, p[2] / 2) for p in q]
                    put(q, uv, "moss", UP)
                else:
                    uv = [(u0, bandv(lay, y)), (u1, bandv(lay, y)), (u1, bandv(lay, y) + .01), (u0, bandv(lay, y) + .01)]
                    put(q, uv, "strata", -UP)
            else:
                back = -DEPTH
                q = [at(s0, top_a[0], y), at(s1, top_b[0], y), at(s1, back, y), at(s0, back, y)]
                put(q, [(p[0] / 2, p[2] / 2) for p in q], "moss", UP)
    # the back and the two ends, so the piece is closed
    for k in range(n):
        s0, s1 = cols[k], cols[k + 1]
        q = [at(s0, -DEPTH, 0), at(s1, -DEPTH, 0), at(s1, -DEPTH, H), at(s0, -DEPTH, H)]
        put(q, [(s0 / 4, .76), (s1 / 4, .76), (s1 / 4, .99), (s0 / 4, .99)], "strata", -f((s0 + s1) / 2)[1])
    for s, sign, side in ((0.0, -1, 0), (L, 1, 1)):
        T = f(s)[2] * sign
        for j, lay in enumerate(layers):
            k = 0 if side == 0 else n - 1
            pr = prof[(j, k, side)]
            pts = [at(s, d, y) for d, y in pr] + [at(s, -DEPTH, lay["y1"]), at(s, -DEPTH, lay["y0"])]
            uv = [(.0 + (d + DEPTH) / 8, bandv(lay, y)) for d, y in pr] + [(0, bandv(lay, lay["y1"])), (0, bandv(lay, lay["y0"]))]
            put(pts, uv, "strata", T)
    # simple collision: boxes along the line
    for k in range(0, n, max(1, n // 4) if n > 4 else 1):
        s0, s1 = cols[k], cols[min(n, k + max(1, n // 4))]
        P, N, T = f((s0 + s1) / 2)
        c = P - N * (DEPTH / 2 - .3) + UP * H / 2
        B.cols.append((c, np.array([abs(T[0]) * (s1 - s0) + abs(N[0]) * DEPTH, H, abs(T[2]) * (s1 - s0) + abs(N[2]) * DEPTH])))
    P1, N1, T1 = f(L)
    B.points["P_port_0"] = np.zeros(3)
    B.points["P_port_1"] = P1
    B.extras["port_1_turn_deg"] = round(math.degrees(math.atan2(-T1[2], T1[0])), 1)
    B.extras["height"] = H
    return layers, at, f, L, cols


def moss_dressing(B, f, L, H, seed, drapes=8, tufts=6):
    """Moss lip, hanging moss and vines from the top edge, ferns and grass on the top."""
    rng = np.random.default_rng(seed)
    used = [l for l in LAYERS if l["y0"] < H - .2]
    lay = used[-1]
    for i in range(env.nk(drapes, 3)):
        s = (i + .5) / env.nk(drapes, 3) * L + rng.uniform(-.3, .3)
        P, N, T = f(s)
        h = rng.uniform(.8, 1.0) * (H - lay["y0"]) + rng.uniform(0, .5)
        chart = "moss_drape" if i % 3 else "vines"
        quad(B, P + N * (lay["off"] + .2) + UP * (H - h + .15), T, UP, rng.uniform(1.1, 1.6), h, chart, "Cards", "card",
             normals=lambda q, N=N: unit(N + UP * .5), bottom=True)
    # moss hanging from the ledges lower down, over the face of the layer under the ledge
    for j, lo_ in enumerate(used[:-1]):
        if lo_["off"] <= used[j + 1]["off"] or lo_["y1"] > H - 1.0 or rng.uniform() > drapes / 16:
            continue
        s = rng.uniform(.5, L - .5)
        P, N, T = f(s)
        h = (lo_["y1"] - lo_["y0"]) * rng.uniform(.55, .9)
        quad(B, P + N * (lo_["off"] + .3) + UP * (lo_["y1"] - h + .08), T, UP, rng.uniform(.9, 1.4), h, "moss_drape", "Cards", "card",
             normals=lambda q, N=N: unit(N + UP * .5), bottom=True)
    for i in range(env.nk(tufts, 2)):
        s = rng.uniform(.3, L - .3)
        P, N, T = f(s)
        c = P + N * (lay["off"] - rng.uniform(.4, 1.6)) + UP * H
        chart = ["fern", "grass", "flowers_star"][i % 3]
        for a in (0, math.pi / 2):
            r = T * math.cos(a) + N * math.sin(a)
            quad(B, c - UP * .03, r, UP, 1.0, .5, chart, "Cards", "card", normals=lambda q: UP, bottom=True)
    # a soft moss lip over the top edge
    n = max(2, int(L / lod(.5, 1.0)))
    for k in range(n):
        s0, s1 = k / n * L, (k + 1) / n * L
        rows = []
        for s in (s0, s1):
            P, N, _ = f(s)
            d = lay["off"] - .24
            rows.append([P + N * (d + .12) + UP * (H - .35), P + N * (d + .18) + UP * (H - .05), P + N * (d - .05) + UP * (H + .12),
                         P + N * (d - .6) + UP * (H + .06)])
        for r in range(3):
            q = [rows[0][r], rows[1][r], rows[1][r + 1], rows[0][r + 1]]
            uv = [(p[0] / 2 + p[2] / 2, p[1] / 2) for p in q]
            look = f((s0 + s1) / 2)[1] + UP * (r * .7)
            pts, uvs = (q, uv)
            nrm = np.cross(pts[2] - pts[0], pts[3] - pts[1])
            if nrm @ look < 0:
                pts, uvs = pts[::-1], uvs[::-1]
            B.face(pts, uvs, "x", "Moss", "moss")


def cliff_piece(name, base, H, seed, moss=False, note=""):
    def build():
        B = EB(name, "cliff")
        layers, at, f, L, cols = cliff(B, base(), H, seed)
        if moss:
            moss_dressing(B, f, L, H, 7)
        else:
            moss_dressing(B, f, L, H, 9, drapes=3, tufts=2)
        B.extras["note"] = note
        return B
    return build


# =====================================================================
# grotto steps
# =====================================================================

def slab(B, cx, cz, w, d, y_top, thick, seed, chart_top="slab", chart_side="slab_side"):
    """An uneven stone slab: a jagged outline, a bevelled top."""
    rng = np.random.default_rng(seed)
    m = lod(8, 6)
    pts = []
    for i in range(m):
        a = TAU * i / m + rng.uniform(-.15, .15)
        cx_, cz_ = math.cos(a), math.sin(a)
        k = 1 / max(abs(cx_) ** 4 + abs(cz_) ** 4, 1e-6) ** .25
        k *= rng.uniform(.88, 1.0)
        pts.append(np.array([cx + cx_ * k * w / 2, 0, cz + cz_ * k * d / 2]))
    tilt = rng.uniform(-.03, .03, 2)
    top = [p + UP * (y_top + tilt[0] * (p[0] - cx) + tilt[1] * (p[2] - cz)) for p in pts]
    inner = [np.array([cx, 0, cz]) + (p - np.array([cx, 0, cz])) * .9 + UP * (y_top + .04) for p in pts]
    bottom = [p + UP * (y_top - thick) for p in pts]
    c = np.array([cx, y_top - thick / 2, cz])
    lo_x, hi_x = min(p[0] for p in pts), max(p[0] for p in pts)
    lo_z, hi_z = min(p[2] for p in pts), max(p[2] for p in pts)
    uvt = lambda p: ((p[0] - lo_x) / (hi_x - lo_x), (p[2] - lo_z) / (hi_z - lo_z))  # noqa: E731
    face_out(B, inner, [uvt(p) for p in inner], chart_top, c - UP * 5)
    for i in range(m):
        j = (i + 1) % m
        q = [top[i], top[j], inner[j], inner[i]]
        face_out(B, q, [uvt(p) for p in q], chart_top, c)
        q = [bottom[i], bottom[j], top[j], top[i]]
        face_out(B, q, [(0, 1), (1, 1), (1, 0), (0, 0)], chart_side, c)


def grotto_steps():
    B = EB("grotto_steps", "steps")
    rng = np.random.default_rng(1201)
    nsteps, rise, run, W = 6, .22, .95, 4.4
    for k in range(nsteps):
        zf = -k * run
        y = (k + 1) * rise
        parts = 3 if (k % 2 == 0) else 2
        xs = np.linspace(-W / 2, W / 2, parts + 1)
        for a, b in zip(xs, xs[1:]):
            slab(B, (a + b) / 2 + rng.uniform(-.05, .05), zf - run / 2 - rng.uniform(0, .08), (b - a) * 1.02, run * 1.15, y, .5 + y,
                 1300 + k * 7 + int(a * 10))
        B.col([0, y / 2, zf - run / 2], [W, y, run])
    # landing at the top, before the gate
    zf = -nsteps * run
    slab(B, -1.1, zf - .9, 2.3, 1.9, nsteps * rise + .02, 1.6, 1390)
    slab(B, 1.1, zf - .9, 2.3, 1.9, nsteps * rise + .02, 1.6, 1391)
    B.col([0, nsteps * rise / 2, zf - .9], [W, nsteps * rise, 1.8])
    # boulders on both sides, a few ferns and white flowers in the gaps
    for side in (-1, 1):
        for i in range(lod(4, 2)):
            z = -i * 1.6 - .3
            r = rng.uniform(.55, .9)
            c = (side * (W / 2 + r * .7), r * .45 + i * .28, z)
            env.rock_piece(B, c, (r, r * .75, r * .9), 1400 + i * 3 + (side > 0), "boulder", .18, floor=i * .28 - .1, around=lod(10, 7), rows=lod(7, 5))
            B.col([c[0], c[1], c[2]], [r * 1.6, r * 1.4, r * 1.6])
    for i in range(lod(8, 3)):
        side = -1 if i % 2 else 1
        z = -i * .7
        x = side * (W / 2 - .1)
        chart = ["fern", "flowers_star", "grass"][i % 3]
        for a in (0, math.pi / 2):
            quad(B, (x, (min(nsteps, int(-z / run) + 1)) * rise - .02, z - .3), (math.cos(a), 0, math.sin(a)), UP, .9, .45, chart, "Cards", "card",
                 normals=lambda q: UP, bottom=True)
    B.points["P_port_0"] = np.array([0, 0, .3])
    B.points["P_port_1"] = np.array([0, nsteps * rise, zf - 1.8])
    B.extras["note"] = "grotto entrance stair: six wide uneven slab steps (0.22 m rise) up towards -z, a landing before the gate"
    return B


# =====================================================================
# waterfalls
# =====================================================================

def curtain(B, path, widths, u0=0.0, wav=0.0, seed=0, cols=2):
    """A strip of falling water along a path (top first), facing +z; v runs down the water in metres / 2."""
    path = np.asarray(path, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    rng = np.random.default_rng(seed)
    for i in range(len(path) - 1):
        for c in range(cols):
            fa, fb = c / cols - .5, (c + 1) / cols - .5
            def p(k, fx):
                w = widths[k]
                return path[k] + np.array([fx * w, 0, wav * math.sin(fx * 6 + seed)])
            q = [p(i + 1, fa), p(i + 1, fb), p(i, fb), p(i, fa)]
            uv = [(u0 + (fa + .5) * .5, s[i + 1] / 2), (u0 + (fb + .5) * .5, s[i + 1] / 2), (u0 + (fb + .5) * .5, s[i] / 2), (u0 + (fa + .5) * .5, s[i] / 2)]
            if np.cross(q[1] - q[0], q[3] - q[0])[2] < 0:
                q, uv = q[::-1], uv[::-1]
            B.face(q, uv, "x", "Water", "falls")


def splash(B, c, size, n, seed):
    rng = np.random.default_rng(seed)
    c = np.asarray(c, float)
    for j in range(env.nk(n, 2)):
        a = j * math.pi / env.nk(n, 2) + rng.uniform(-.2, .2)
        r = np.array([math.cos(a), 0, math.sin(a)])
        quad(B, c + r * rng.uniform(-.1, .1) - UP * .05, r, UP, size * rng.uniform(.9, 1.2), size * .55, "foam", "Cards", "card",
             normals=lambda q: UP, bottom=True)


def pool(B, c, r):
    c = np.asarray(c, float)
    quad(B, c + UP * .03, np.array([1.0, 0, 0]), np.array([0, 0, -1.0]), 2 * r, 2 * r, "pool", "Pool", "cardwater", normals=lambda q: UP)


def falls_thin():
    B = EB("falls_thin", "falls")
    H = 6.0
    m = lod(9, 4)
    t = np.linspace(0, 1, m)
    path = np.c_[np.zeros(m), H * (1 - t ** 1.25), .12 + .55 * np.sqrt(t)]
    curtain(B, path, .55 + .25 * t, seed=1)
    curtain(B, path + [0, 0, .04], .3 + .15 * t, u0=.37, seed=2, cols=1)
    splash(B, (0, 0, .7), 1.3, 3, 11)
    pool(B, (0, 0, .9), 1.3)
    B.points["P_splash"] = np.array([0, 0, .7])
    B.extras["note"] = "thin fall from a 6 m lip at the origin (put it on a cliff top edge); scroll env85 water along v"
    return B


def falls_veil():
    B = EB("falls_veil", "falls")
    H = 5.0
    m = lod(8, 4)
    t = np.linspace(0, 1, m)
    path = np.c_[np.zeros(m), H * (1 - t ** 1.15), .15 + .7 * np.sqrt(t)]
    curtain(B, path, 2.6 + .5 * t, wav=.08, seed=3, cols=lod(4, 2))
    curtain(B, path + [0, -.05, .12], 1.8 + .4 * t, u0=.21, wav=.06, seed=4, cols=lod(3, 1))
    for x in (-1.0, 0, 1.0):
        splash(B, (x, 0, .9), 1.5, 2, 21 + int(x * 3))
    pool(B, (0, 0, 1.3), 2.3)
    B.points["P_splash"] = np.array([0, 0, .9])
    B.extras["note"] = "wide veil of water 3 m across from a 5 m lip at the origin"
    return B


def falls_steps():
    """A small stream falling over three steps, as beside the grotto stair: flat runs and short falls, stones under it."""
    B = EB("falls_steps", "falls")
    run, drop, w = 1.0, .45, .9
    pts = []
    for k in range(3):
        y = (3 - k) * drop
        z0 = k * run
        pts += [(0, y + .03, z0), (0, y + .02, z0 + run * .8), (0, y - .05, z0 + run * .95)]
    pts += [(0, .03, 3 * run + .4)]
    path = np.array(pts)
    if low():
        path = path[[0, 2, 3, 5, 6, 8, 9]]
    curtain(B, path, np.full(len(path), w), seed=5)
    for k in range(3):
        y = (3 - k) * drop
        cube = env.cube
        cube(B, (-w / 2 - .25, -.3, k * run - .05), (w / 2 + .25, y, k * run + run), "slab_side", faces="0123", top_chart="slab")
        env.cube(B, (-w / 2 - .25, y - .02, k * run - .05), (-w / 2, y + .12, k * run + run), "slab", faces="t013")
        env.cube(B, (w / 2, y - .02, k * run - .05), (w / 2 + .25, y + .12, k * run + run), "slab", faces="t123")
        splash(B, (0, (2 - k) * drop + .02 if k < 2 else 0, (k + 1) * run + .05), .9, 2, 31 + k)
    pool(B, (0, 0, 3 * run + .6), .9)
    B.col([0, drop * 1.5, 1.5 * run], [w + .5, drop * 3, 3 * run])
    B.extras["note"] = "stepped stream: water enters at the top (origin, 1.35 m up) and runs towards +z over three 0.45 m drops"
    return B


# =====================================================================
# boss hall dome, stalactites, crystals
# =====================================================================

def stalactite(B, top, L, r, seed, chart="stalactite"):
    rng = np.random.default_rng(seed)
    top = np.asarray(top, float)
    n = lod(7, 5)
    rows = lod(4, 2)
    lean = np.array([rng.uniform(-.1, .1), 0, rng.uniform(-.1, .1)]) * L
    ring = lambda t: [top - UP * L * t + lean * t * t + (np.array([math.cos(TAU * i / n), 0, math.sin(TAU * i / n)]) * r * (1 - t) ** 1.3 * rng.uniform(.85, 1.1))  # noqa: E731
                      for i in range(n)]
    rings = [ring(t) for t in np.linspace(0, .9, rows + 1)]
    tip = top - UP * L + lean
    for a, b_ in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            q = [a[i], a[j], b_[j], b_[i]]
            face_out(B, q, [(i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, 1), (i / n, 1)], chart, top - UP * L * .5 + lean * .25)
    for i in range(n):
        j = (i + 1) % n
        q = [rings[-1][i], rings[-1][j], tip]
        face_out(B, q, [(i / n, .9), ((i + 1) / n, .9), ((i + .5) / n, 1)], chart, top - UP * L * .5 + lean * .25)


def hall_dome():
    """One eighth of the rock vault over the round hall (8 copies turned 45 degrees make the whole dome): springs at 10 m on a
    22 m radius and rises to an open eye of 4 m radius at 21 m; rings of strata, stalactites hanging from it."""
    B = EB("hall_dome", "dome")
    Rs, Ro, ys, yt = 22.0, 4.0, 10.0, 21.0
    cols, rows = lod(12, 6), lod(14, 7)
    th = np.linspace(-math.pi / 8, math.pi / 8, cols + 1)
    t = np.linspace(0, 1, rows + 1)
    grid = np.zeros((rows + 1, cols + 1, 3))
    for i, tt in enumerate(t):
        a = tt * math.pi / 2
        r, y = Ro + (Rs - Ro) * math.cos(a), ys + (yt - ys) * math.sin(a)
        for j, ph in enumerate(th):
            p = np.array([r * math.sin(ph), y, r * math.cos(ph)])
            w = min(1.0, (math.pi / 8 - abs(ph)) / .06) if abs(ph) > math.pi / 8 - .06 else 1.0
            w *= smooth(0, .15, tt) * smooth(1, .9, tt)
            n_in = unit(np.array([-p[0], -(y - ys) * .6, -p[2]]))
            nz = kit.fbm(p[None, :] * [1, 1, 1], .18, 851, 3)[0] - .5
            ledge = .9 * ((i * 14 // rows) % 2) * smooth(0, .1, tt) * smooth(1, .85, tt)  # rings of rock stepping in
            grid[i, j] = p + n_in * (nz * 3.2 * w + ledge)
    reps = 4
    for i in range(rows):
        band = [3, 0, 3, 3, 0, 1, 3, 0, 3, 0, 3, 3, 0, 1][i * 14 // rows]
        for j in range(cols):
            q = [grid[i, j], grid[i, j + 1], grid[i + 1, j + 1], grid[i + 1, j]]
            u0, u1 = j / cols * reps, (j + 1) / cols * reps
            v0, v1 = band * .25 + .015, band * .25 + .235
            uv = [(u0, v1), (u1, v1), (u1, v0), (u0, v0)]
            look = np.array([0, ys + 3, 0]) - np.mean(q, 0)
            nrm = np.cross(q[2] - q[0], q[3] - q[1])
            if nrm @ look < 0:
                q, uv = q[::-1], uv[::-1]
            B.face(q, uv, "x", "Strata", "strata")
    # the rim of the eye
    for j in range(cols):
        a, b = grid[-1, j], grid[-1, j + 1]
        a2, b2 = a + UP * .8 + unit(np.r_[a[0], 0, a[2]]) * .6, b + UP * .8 + unit(np.r_[b[0], 0, b[2]]) * .6
        q = [a, b, b2, a2]
        uv = [(p[0] / 2, p[2] / 2) for p in q]
        face_out(B, q, uv, "x", np.array([0, yt - 3, 0]), "Moss", "moss")
    rng = np.random.default_rng(852)
    for k in range(lod(14, 5)):
        ii = int(rng.integers(rows // 4, rows - 1))
        jj = int(rng.integers(1, cols - 1))
        top = grid[ii, jj] + UP * .4
        stalactite(B, top, rng.uniform(2.0, 6.0), rng.uniform(.45, 1.0), 860 + k)
    B.points["P_eye"] = np.array([0, yt, 0])
    B.extras["note"] = "one 45-degree piece of the boss hall vault (centre of the hall at the origin, floor at y=0): place 8, turned 45 degrees each"
    return B


def stalactites():
    B = EB("stalactites", "dome")
    rng = np.random.default_rng(871)
    env.rock_piece(B, (0, .1, 0), (1.4, .45, 1.2), 872, "basestone", .15, floor=-.4, around=lod(10, 7), rows=lod(6, 4))
    for k in range(lod(9, 4)):
        a = rng.uniform(0, TAU)
        r = rng.uniform(0, 1.0)
        stalactite(B, (r * math.cos(a), .05, r * math.sin(a)), rng.uniform(1.0, 4.0) * (1.2 - r * .5), rng.uniform(.18, .38), 880 + k)
    B.extras["note"] = "a bunch of stalactites hanging from a rock patch: put its origin on a ceiling (it hangs down to about -4.5 m)"
    return B


def crystal(B, base, dirn, L, r, seed, n=6):
    """A hexagonal crystal with a pointed tip, glowing; facets shaded flat."""
    rng = np.random.default_rng(seed)
    base, d = np.asarray(base, float), unit(dirn)
    e1 = unit(np.cross(d, [0, 0, 1]) if abs(d[2]) < .9 else np.cross(d, [1, 0, 0]))
    e2 = np.cross(d, e1)
    ph = rng.uniform(0, 1)
    ring = lambda h, rr: [base + d * h + (e1 * math.cos(ph + TAU * i / n) + e2 * math.sin(ph + TAU * i / n)) * rr for i in range(n)]  # noqa: E731
    body = L * rng.uniform(.68, .8)
    a, b = ring(-.1 * L, r * .92), ring(body, r)
    tip = base + d * L
    cen = base + d * L * .4
    for i in range(n):
        j = (i + 1) % n
        face_out(B, [a[i], a[j], b[j], b[i]], [(i / n, 1), ((i + 1) / n, 1), ((i + 1) / n, .25), (i / n, .25)], "crystal", cen, "Glow", "glow")
        face_out(B, [b[i], b[j], tip], [(i / n, .25), ((i + 1) / n, .25), ((i + .5) / n, 0)], "crystal", cen, "Glow", "glow")


def crystal_pillar():
    B = EB("crystal_pillar", "crystal")
    n = lod(8, 6)
    bld.prism(B, (0, 0, 0), (0, .55, 0), .95, n, "basestone", r_top=.85)
    bld.prism(B, (0, .55, 0), (0, .75, 0), .9, n, "gold", r_top=.78)
    # the crown of gold leaves round the foot of the crystal
    for i in range(lod(8, 6)):
        a = TAU * i / lod(8, 6)
        d = np.array([math.cos(a), 0, math.sin(a)])
        p0, p1, tip = d * .78 + UP * .72 + np.cross(UP, d) * .26, d * .78 + UP * .72 - np.cross(UP, d) * .26, d * .9 + UP * 1.45
        face_out(B, [p0, p1, tip], [(0, 1), (1, 1), (.5, 0)], "gold", UP * .9)
        face_out(B, [p1, p0, tip - d * .12], [(0, 1), (1, 1), (.5, 0)], "gold", d * 2 + UP)
    crystal(B, (0, .7, 0), UP, 4.6, .55, 901)
    rng = np.random.default_rng(902)
    for k in range(lod(8, 3)):
        a = TAU * k / lod(8, 3) + rng.uniform(-.3, .3)
        d = np.array([math.cos(a), 0, math.sin(a)])
        crystal(B, d * rng.uniform(.95, 1.25) + UP * .02, unit(UP + d * rng.uniform(.4, .9)), rng.uniform(.5, 1.3), rng.uniform(.1, .2), 910 + k)
    B.col([0, .4, 0], [1.9, .8, 1.9])
    B.col([0, 2.9, 0], [1.0, 4.4, 1.0])
    B.points["P_light"] = np.array([0, 3.0, 0])
    B.extras["note"] = "tall glowing crystal on a stone and gold crown foot (the hall ring); put a cyan point light at P_light"
    return B


def crystal_ground():
    B = EB("crystal_ground", "crystal")
    rng = np.random.default_rng(921)
    env.rock_piece(B, (0, .08, 0), (1.0, .3, .85), 922, "basestone", .2, floor=-.05, around=lod(9, 6), rows=lod(6, 4))
    for k in range(lod(13, 6)):
        a = rng.uniform(0, TAU)
        rr = rng.uniform(0, .7)
        base = np.array([rr * math.cos(a), .2, rr * math.sin(a) * .85])
        d = unit(UP * 1.2 + np.array([math.cos(a), 0, math.sin(a)]) * rr * 1.1 + rng.normal(size=3) * .15)
        L = rng.uniform(.5, 1.8) * (1.2 - rr * .6)
        crystal(B, base, d, L, L * rng.uniform(.12, .17), 930 + k)
    B.col([0, .5, 0], [1.8, 1.0, 1.6])
    B.points["P_light"] = np.array([0, .9, 0])
    B.extras["note"] = "dense cluster of glowing crystals on a rock, about 2 m across"
    return B


def crystal_wall():
    B = EB("crystal_wall", "crystal")
    rng = np.random.default_rng(941)
    env.rock_piece(B, (0, 0, -.05), (1.0, .8, .25), 942, "basestone", .15, floor=-9, around=lod(9, 6), rows=lod(6, 4))
    for k in range(lod(17, 7)):
        a = rng.uniform(0, TAU)
        rr = rng.uniform(0, .7) ** .8
        base = np.array([rr * math.cos(a), rr * math.sin(a) * .8, .12])
        d = unit(np.array([0, 0, 1.0]) + np.array([math.cos(a), math.sin(a), 0]) * rr * 1.2 + rng.normal(size=3) * .15)
        L = rng.uniform(.5, 1.6) * (1.25 - rr * .7)
        crystal(B, base, d, L, L * rng.uniform(.12, .17), 950 + k)
    B.col([0, 0, .3], [1.6, 1.4, .7])
    B.points["P_light"] = np.array([0, 0, .8])
    B.extras["note"] = "crystals growing out of a rock patch that faces +z: set it on a wall or (turned) on a ceiling"
    return B


ASSETS = {
    "cliff_straight": cliff_piece("cliff_straight", base_straight, 8.0, 441, note="layered cliff 4 m long, 8 m high"),
    "cliff_convex": cliff_piece("cliff_convex", base_convex, 8.0, 976, note="outer corner: the face turns from +z to +x round a 2 m radius"),
    "cliff_concave": cliff_piece("cliff_concave", base_concave, 8.0, 124, note="inner corner: the face turns from +z to -x round a 2 m radius"),
    "cliff_tall": cliff_piece("cliff_tall", base_straight, 12.5, 1, note="tall layered cliff 4 m long, 12.5 m high"),
    "cliff_low": cliff_piece("cliff_low", base_straight, 3.0, 2, note="low layered cliff 4 m long, 3 m high"),
    "cliff_mossy": cliff_piece("cliff_mossy", base_straight, 8.0, 439, moss=True, note="8 m cliff with a moss top, hanging moss, vines and ferns"),
    "grotto_steps": grotto_steps,
    "falls_thin": falls_thin, "falls_veil": falls_veil, "falls_steps": falls_steps,
    "hall_dome": hall_dome, "stalactites": stalactites,
    "crystal_pillar": crystal_pillar, "crystal_ground": crystal_ground, "crystal_wall": crystal_wall,
}
LIMIT = (3000, 1500)


# =====================================================================
# pictures
# =====================================================================

def strata_picture(n=1024):
    """Four bands of rock, each repeating sideways: grey, pale, rust, dark. Thin laminae, cracks, a lit lip and a dark seam."""
    v, u = np.mgrid[0:n, 0:n]
    u, v = (u.ravel() + .5) / n, (v.ravel() + .5) / n
    band = np.minimum((v * 4).astype(int), 3)
    lv = (v * 4) % 1
    cols = np.array([[hexc("948F86"), hexc("75716A"), hexc("B5B0A5")], [hexc("C4B9A2"), hexc("A39780"), hexc("DAD0BC")],
                     [hexc("94604A"), hexc("764837"), hexc("B08068")], [hexc("666868"), hexc("4E5050"), hexc("838584")]])
    base, dark, light = cols[band, 0], cols[band, 1], cols[band, 2]
    k = gn(u, lv * .25 + band * .25, 3.0, 701)
    out = mix(base, dark, smooth(.35, .8, k))
    out = mix(out, light, smooth(.55, .85, gn(u, v, 6.0, 702)) * .45)
    out = mix(out, light * 1.05, smooth(.09, .0, lv) * .6)
    out = mix(out, dark * .8, smooth(.7, .97, lv) * .35)
    out = mix(out, hexc("2A2826"), smooth(.93, 1.0, lv) * .85)
    moss = smooth(.62, .7, gn(u, v, 4.0, 705)) * smooth(.3, .0, lv)
    out = mix(out, hexc("5A7A30"), moss * .8)
    out = out.reshape(n, n, 3)
    # drawn by hand: blocks of slightly different tone, jagged vertical cracks with a lit edge, a few thin laminae
    cv = Canvas(n, n, wrap=True)
    cv.rgb = out
    rng = np.random.default_rng(706)
    k = n / 1024
    for b in range(4):
        y0, h = b * n / 4, n / 4
        dk, lt = cols[b, 1] * .55, cols[b, 2] * 1.04
        cuts = np.sort(rng.uniform(0, n, int(rng.integers(6, 9))))
        for x0, x1 in zip(cuts, np.r_[cuts[1:], cuts[0] + n]):
            xs = np.arange(int(x0), int(x1)) % n
            f = rng.uniform(.88, 1.1)
            rows = slice(int(y0 + h * .06), int(y0 + h * .94))
            cv.rgb[rows, xs] = np.clip(cv.rgb[rows, xs] * f, 0, 1)
            # a shaded side on the right of each block: the crack next to it goes in
            sh = np.arange(int(x1) - int(10 * k), int(x1)) % n
            cv.rgb[rows, sh] *= .9
        for x in cuts:
            ys = np.linspace(y0 + h * .05, y0 + h * rng.uniform(.75, .96), 7)
            xs = x + np.cumsum(rng.normal(0, 4 * k, 7))
            line(cv, np.c_[xs - 2.5 * k, ys, np.full(7, 1.3 * k)], lt)
            line(cv, np.c_[xs, ys, np.linspace(2.6, 1.0, 7) * k], dk)
            if rng.uniform() < .6:  # a branch
                i = int(rng.integers(2, 5))
                bx = xs[i] + rng.choice([-1, 1]) * rng.uniform(20, 45) * k
                line(cv, [(xs[i], ys[i], 1.6 * k), (bx, ys[i] + rng.uniform(15, 35) * k, .6 * k)], dk)
        for _ in range(int(rng.integers(3, 6))):  # thin laminae, partial length
            yy = y0 + h * rng.uniform(.25, .85)
            xs = np.linspace(0, rng.uniform(.25, .6) * n, 9) + rng.uniform(0, n)
            line(cv, np.c_[xs, yy + rng.normal(0, 1.5 * k, 9), np.full(9, .9 * k)], mix(cols[b, 0], cols[b, 1], .9) * .9)
        for _ in range(int(14 * k)):  # chips, small pits
            x, y = rng.uniform(0, n), y0 + h * rng.uniform(.15, .85)
            disc(cv, x, y, rng.uniform(1.5, 3.5) * k, dk * 1.2)
    return np.clip(cv.rgb, 0, 1)


def moss_picture(n=1024):
    u, v = env.ground_grid(n)
    out = mix(hexc("3E5A26"), hexc("5C7A30"), smooth(.3, .75, gn(u, v, 4.0, 711)))
    out = mix(out, hexc("2C4220"), smooth(.6, .75, gn(u, v, 2.0, 712)) * .6)
    cv = Canvas(n, n, wrap=True)
    cv.rgb = out.reshape(n, n, 3)
    rng = np.random.default_rng(713)
    k = n / 1024
    tones = [hexc("2C4622"), hexc("4A682C"), hexc("6A8A38"), hexc("8EA84E")]
    for _ in range(int(2600 * k * k)):
        x, y = rng.uniform(0, n, 2)
        L = rng.uniform(7, 14) * k
        leaf(cv, x, y, L, L * .45, rng.uniform(0, TAU), tones[rng.integers(1, 4)], tones[0])
    for _ in range(int(90 * k * k)):
        x, y = rng.uniform(0, n, 2)
        disc(cv, x, y, 2.4 * k, hexc("F4F1E6"))
    return cv.rgb


def gn2(u, v, fu, fv, seed=0, octaves=3):
    """As env.gn but with its own frequency along u and v (whole numbers keep it seamless both ways)."""
    out = 0
    for du in (0, 1):
        for dv in (0, 1):
            w = (1 - u if du == 0 else u) * (1 - v if dv == 0 else v)
            out = out + w * kit.fbm(np.c_[(u - du) * fu, (v - dv) * fv, np.full(len(u), seed * 3.1)], 1.0, seed, octaves)
    return .5 + (out - .5) * 1.6


def water_picture(w=256, h=512):
    v, u = np.mgrid[0:h, 0:w]
    u, v = (u.ravel() + .5) / w, (v.ravel() + .5) / h
    # streaks: noise stretched down the water, made seamless both ways by the tile blend
    warp = gn2(u, v, 6.0, 2.0, 721)
    body = smooth(.35, .7, gn2(u, v, 10.0, 2.0, 722))
    # crisp white streaks: thin lines down the water, each fading in and out along v
    t = (u * 9 + warp * 1.4) % 1
    lines_ = smooth(.12, .03, np.abs(t - .5) * 2) * smooth(.4, .6, gn2(u, v, 9.0, 3.0, 723))
    t2 = (u * 17 + warp * 2.0 + .3) % 1
    thin = smooth(.08, .0, np.abs(t2 - .5) * 2) * smooth(.45, .62, gn2(u, v, 17.0, 4.0, 724))
    out = mix(hexc("5FB4D6"), hexc("A6E2F2"), body)
    out = mix(out, hexc("FFFFFF"), np.maximum(lines_, thin * .8))
    alpha = .42 + .3 * body + .28 * np.maximum(lines_, thin)
    return np.c_[out, alpha].reshape(h, w, 4)


def paint_crystal(p, n, u, v):
    face = np.abs(((u * 6) % 1) - .5) * 2
    out = mix(hexc("8EF4E4"), hexc("22B4A6"), smooth(.0, 1, face) * .7 + v * .3)
    out = mix(out, hexc("F0FFFC"), smooth(.8, 1, 1 - face) * .7 * (1 - v * .6))
    out = mix(out, hexc("0E6E70"), smooth(.5, 1, v) * .65)
    streak = smooth(.02, .0, np.abs(((u * 6 + v * .8) % 1) - .3))
    return mix(out, hexc("E8FFFB"), streak * .5)


def paint_gold(p, n, u, v):
    out = mix(hexc("E0B656"), hexc("A87A2C"), smooth(.3, .8, tn(u, v, 4.0, 731)))
    return mix(out, hexc("FFF0B0"), smooth(.65, .85, tn(u, v, 8.0, 732)) * .5)


def paint_basestone(p, n, u, v):
    out = mix(hexc("54585E"), hexc("3A3E44"), smooth(.3, .8, tn(u, v, 4.0, 741)))
    out = mix(out, hexc("75797E"), smooth(.6, .85, tn(u, v, 8.0, 742)) * .4)
    return mix(out, hexc("4E6E38"), smooth(.66, .74, tn(u, v, 3.0, 743)) * .5)


def paint_slab(p, n, u, v):
    out = mix(hexc("B9B6AE"), hexc("8F8C85"), smooth(.3, .8, tn(u, v, 3.0, 751)))
    out = mix(out, hexc("D6D3CA"), smooth(.6, .85, tn(u, v, 7.0, 752)) * .4)
    crack = smooth(.015, .0, np.abs(tn(u, v, 2.5, 753, 2) - .5))
    out = mix(out, hexc("4A4844"), crack * .7)
    edge = smooth(.12, .0, np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)))
    return mix(out, hexc("5C8236"), edge * smooth(.4, .6, tn(u, v, 5.0, 754)) * .8)


def paint_slab_side(p, n, u, v):
    out = mix(hexc("8A877F"), hexc("64615B"), smooth(.3, .8, tn(u, v, 4.0, 761)))
    return mix(out, hexc("4E6E32"), smooth(.3, .0, v) * .5)


def paint_stalactite(p, n, u, v):
    out = mix(hexc("8A8276"), hexc("5E574E"), smooth(.3, .8, tn(u, v, 4.0, 771)))
    drip = .5 + .5 * np.sin(TAU * (7 * u + .8 * tn(u, v, 2.0, 772)))
    out = mix(out, hexc("B4AC9E"), smooth(.8, 1, drip) * .45)
    return mix(out, hexc("3E3933"), smooth(.25, 0, drip) * .4)


OPAQUE = [("crystal", 96, 128, paint_crystal), ("gold", 64, 64, paint_gold), ("basestone", 128, 128, paint_basestone),
          ("slab", 192, 192, paint_slab), ("slab_side", 128, 64, paint_slab_side), ("stalactite", 128, 128, paint_stalactite),
          ("boulder", 192, 192, env.rock_paint(hexc("A8A49B"), hexc("CFCAC0"), hexc("6C6860"), 781, moss=.6))]


def draw_drape(w, h, seed, vines=False):
    cv = Canvas(w, h)
    rng = np.random.default_rng(seed)
    tones = [hexc("22381A"), hexc("3C5C28"), hexc("5C8034"), hexc("86A64C")]
    for s in range(9 if not vines else 5):
        x0 = w * (.06 + .88 * s / (8 if not vines else 4)) + rng.uniform(-5, 5)
        Lh = h * rng.uniform(.5, .98)
        pts = bezier((x0, 0), (x0 + rng.uniform(-10, 10), Lh * .5), (x0 + rng.uniform(-8, 8), Lh), 12)
        line(cv, np.c_[pts, np.linspace(3.0 if not vines else 1.2, .8, len(pts))], tones[1] if not vines else hexc("5A4A2A"))
        for i in range(1, len(pts)):
            p = pts[i]
            for side in (-1, 1):
                if vines:
                    a = math.pi / 2 + side * rng.uniform(.6, 1.1)
                    L = rng.uniform(10, 15)
                    c = p + np.array([math.cos(a), math.sin(a)]) * L * .45
                    leaf(cv, c[0], c[1], L, L * .7, a, tones[rng.integers(1, 4)], tones[0], tip=.4)
                else:
                    a = math.pi / 2 + side * rng.uniform(.2, .9)
                    L = rng.uniform(6, 11) * (1 - .4 * i / len(pts))
                    c = p + np.array([math.cos(a), math.sin(a)]) * L * .4
                    leaf(cv, c[0], c[1], L, L * .35, a, tones[rng.integers(1, 4)], tones[0])
    return cv.bleed()


def draw_foam(w, h, seed):
    cv = Canvas(w, h)
    rng = np.random.default_rng(seed)
    for _ in range(140):
        x = w / 2 + rng.normal() * w * .2
        y = h - rng.uniform(0, 1) ** 1.6 * h * .85
        r = rng.uniform(4, 13) * (1 - (h - y) / h * .6)
        disc(cv, x, y, r + 1.2, hexc("8FD4EA"))
        disc(cv, x, y, r, mix(hexc("FFFFFF"), hexc("D2F2FA"), rng.uniform(0, .6)))
    for _ in range(30):
        x = w / 2 + rng.normal() * w * .25
        y = h - rng.uniform(.3, 1) * h
        disc(cv, x, y, rng.uniform(1.5, 3), hexc("FFFFFF"))
    return cv.bleed()


def draw_pool(w, h, seed):
    cv = Canvas(w, h)
    c = (w / 2, h / 2)
    R = w * .48
    v, u = np.mgrid[0:h, 0:w]
    r = np.hypot(u + .5 - c[0], v + .5 - c[1]) / R
    a = np.arctan2(v - c[1], u - c[0])
    edge = R * (1 + .05 * np.sin(5 * a) + .03 * np.sin(11 * a + 1))
    inside = np.clip((edge - np.hypot(u + .5 - c[0], v + .5 - c[1])) / 2, 0, 1)
    ring = .5 + .5 * np.sin(r * 26)
    col = mix(hexc("2E8FAE"), hexc("7FD6EA"), (ring * smooth(.9, .2, r)).ravel()).reshape(h, w, 3)
    col = mix(col.reshape(-1, 3), hexc("FFFFFF"), (smooth(.25, 0, r) * .7).ravel()).reshape(h, w, 3)
    cv.rgb = col
    cv.a = inside * (.55 + .35 * smooth(.3, 1, r))
    return cv


def draw_star_flowers(w, h, seed):
    cv = env.draw_grass(w, h, seed, n=50, tall=(.3, .7), cols=(hexc("2E5A26"), hexc("78AE48")))
    rng = np.random.default_rng(seed + 1)
    for _ in range(9):
        x, y = rng.uniform(.12, .88) * w, rng.uniform(.15, .55) * h
        line(cv, [(x + rng.normal() * 3, h, 1.1), (x, y, .7)], hexc("3E7A2E"))
        r = rng.uniform(7, 10) * w / 256
        for j in range(6):
            a = j * TAU / 6 + rng.uniform(0, .4)
            leaf(cv, x + math.cos(a) * r * .5, y + math.sin(a) * r * .5, r, r * .38, a, hexc("FAF8F0"), hexc("9AA8A0"))
        disc(cv, x, y, r * .2, hexc("F2C232"))
    return cv.bleed()


CARDS = [("moss_drape", 128, 256, lambda w, h: draw_drape(w, h, 801)), ("vines", 128, 256, lambda w, h: draw_drape(w, h, 802, vines=True)),
         ("foam", 256, 128, lambda w, h: draw_foam(w, h, 803)), ("pool", 256, 256, lambda w, h: draw_pool(w, h, 804)),
         ("fern", 256, 128, lambda w, h: env.draw_fern(w, h, 805)), ("grass", 256, 128, lambda w, h: env.draw_grass(w, h, 806)),
         ("flowers_star", 256, 128, lambda w, h: draw_star_flowers(w, h, 807))]


def save_png(img, path, size_wh=None):
    h, w = img.shape[:2]
    pic = bpy.data.images.new("p", w, h, alpha=True)
    pic.alpha_mode = "STRAIGHT"
    pic.pixels.foreach_set(np.clip(img[::-1], 0, 1).astype(np.float32).ravel())
    if size_wh and size_wh != (w, h):
        pic.scale(*size_wh)
    pic.file_format = "PNG"
    pic.filepath_raw = str(path)
    bpy.context.scene.render.image_settings.color_mode = "RGBA"
    bpy.context.scene.render.image_settings.compression = 100
    pic.save()
    bpy.data.images.remove(pic)


def jpeg_under(img, path, limit=500 * 1024):
    for q in (95, 92, 90, 86, 82, 78):
        kit.jpeg(img, path, img.shape[0], q)
        if path.stat().st_size <= limit:
            break
    return path.stat().st_size, q


PICS = {}


def make_pictures(tex=True):
    OUT.mkdir(parents=True, exist_ok=True)
    WORK.mkdir(parents=True, exist_ok=True)
    if tex or not (OUT / "cliff_strata.jpg").exists():
        for name, fn in (("cliff_strata", strata_picture), ("cliff_moss", moss_picture)):
            sz, q = jpeg_under(np.clip(fn(1024), 0, 1), OUT / f"{name}.jpg")
            print(f"PICTURE {name} {sz // 1024} KB quality {q}")
        save_png(water_picture(), OUT / "water_fall.png")
        print(f"PICTURE water_fall {(OUT / 'water_fall.png').stat().st_size // 1024} KB")
    atlas = Atlas(1024)
    for name, w, h, fn in OPAQUE:
        fn.flat = True
        atlas.chart(name, w, h, fn)
    atlas.pack()
    pic = atlas.paint([])
    for s in (1024, 512):
        kit.jpeg_bytes(pic, WORK / f"floor085_cliff_{s}.jpg", s, 92)
    cards = env.CardAtlas(1024)
    for name, w, h, fn in CARDS:
        cards.chart(name, w, h, fn)
    cards.pack()
    img = cards.paint_rgba()
    for s in (1024, 512):
        env.save_png(img, WORK / f"floor085_cliff_cards_{s}.png", s)
    PICS.update(atlas=atlas, cards=cards)
    # the strata and moss pictures at half size for the far versions
    for name in ("cliff_strata", "cliff_moss"):
        im = bpy.data.images.load(str(OUT / f"{name}.jpg"))
        im.scale(512, 512)
        im.filepath_raw = str(WORK / f"{name}_512.jpg")
        im.file_format = "JPEG"
        im.save()
        bpy.data.images.remove(im)


def image_for(mat, size):
    small = size == 512
    if mat in ("main", "glow"):
        return WORK / f"floor085_cliff_{size}.jpg", PICS["atlas"]
    if mat in ("card", "cardwater"):
        return WORK / f"floor085_cliff_cards_{size}.png", PICS["cards"]
    if mat == "strata":
        return (WORK / "cliff_strata_512.jpg") if small else (OUT / "cliff_strata.jpg"), None
    if mat == "moss":
        return (WORK / "cliff_moss_512.jpg") if small else (OUT / "cliff_moss.jpg"), None
    if mat == "falls":
        return OUT / "water_fall.png", None
    raise KeyError(mat)


def material(name, image, kind):
    if kind in ("main", "glow", "card"):
        return env.material(name, image, kind)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = .9
    if kind in ("falls", "cardwater"):
        image.alpha_mode = "STRAIGHT"
        nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = .35
        bsdf.inputs["Roughness"].default_value = .15
        try:
            m.surface_render_method = "BLENDED"
        except (AttributeError, TypeError):
            m.blend_method = "BLEND"
        m.use_backface_culling = False
    return m


def mesh_object(name, part, atlas, mat, parent, normals=None, smooth_=False):
    pts = [to_blender(q) for q in part.p]
    me = bpy.data.meshes.new(name)
    me.from_pydata(pts, [], [list(f) for f in part.f])
    uvl = me.uv_layers.new(name="UVMap")
    places = atlas.place(part) if atlas is not None else part.uv
    for poly, uv in zip(me.polygons, places):
        for li, (uu, vv) in zip(poly.loop_indices, uv):
            uvl.data[li].uv = (float(uu), float(1 - vv))
    if smooth_ or normals:
        me.shade_smooth()
    if normals:
        me.normals_split_custom_set_from_vertices([to_blender(normals[i]) if i in normals else (0.0, 0.0, 0.0) for i in range(len(pts))])
    me.validate(clean_customdata=False)
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = parent
    return ob


def write(B, size, path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    root = bpy.data.objects.new(B.name, None)
    bpy.context.scene.collection.objects.link(root)
    title = "".join(w.capitalize() for w in B.name.split("_"))
    mats, imgs = {}, {}
    for (node, mat), part in B.parts.items():
        if not part.f:
            continue
        ipath, atlas = image_for(mat, size)
        if ipath not in imgs:
            imgs[ipath] = bpy.data.images.load(str(ipath))
        if mat not in mats:
            mats[mat] = material(f"cliff85_{mat}", imgs[ipath], mat)
        nm = f"{title}_{node}"
        mesh_object(nm, part, atlas, mats[mat], root, B.normals.get((node, mat)), (node, mat) in B.smooth)
    for i, (c, s) in enumerate(B.cols):
        bpy.ops.mesh.primitive_cube_add(size=1, location=to_blender(c))
        ob = bpy.context.object
        ob.name = f"COL_{B.name}_{i}"
        ob.scale = (float(s[0]), float(s[2]), float(s[1]))
        ob.parent = root
        ob.display_type = "WIRE"
    for name, at in B.points.items():
        e = bpy.data.objects.new(name, None)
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
    if any(m == "falls" for _, m in B.parts):
        ex["water"] = "material cliff85_falls: scroll its texture along v (about -0.8 per second) so the water falls"
    for k, v in ex.items():
        root[k] = v
    bpy.ops.object.select_all(action="DESELECT")
    for o in bpy.context.scene.objects:
        if o.name.startswith("COL_"):
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            o.select_set(False)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_yup=True, export_extras=True, export_apply=False,
                              export_image_format="AUTO", export_animations=False, export_materials="EXPORT", export_texcoords=True,
                              export_normals=True)


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    names = [a for a in args if a in ASSETS] or list(ASSETS)
    make_pictures(tex="notex" not in args)
    report = []
    for name in names:
        for lo in (False, True):
            LOW["on"], bld.LOW["on"], kit.LOD["k"] = lo, lo, (.5 if lo else 1.0)
            B = ASSETS[name]()
            tris = B.triangles()
            lim = LIMIT[1 if lo else 0]
            path = OUT / f"{name}{'_low' if lo else ''}.glb"
            write(B, 512 if lo else 1024, path)
            report.append(f"CLIFF {name:16s} {'low ' if lo else 'fine'} {tris:5d} / {lim}  col {len(B.cols):2d}  {path.stat().st_size // 1024} KB")
            print(report[-1])
            if tris > lim:
                raise RuntimeError(f"{name}: {tris} triangles > {lim}")
    (WORK / "cliff_report.txt").write_text("\n".join(report), encoding="utf-8")


if __name__ == "__main__":
    main()
