"""Floor 85 near props, first set, after the approved 2D sheets (the other sets, p3 and p4, use the tools of this file):
  buttress-root    霧林道 · 分叉板根               2.10 x 2.20 x 1.45 m
  pillar-collar    首領圓廳 · 金邊波紋柱腳套環     2.38 x 2.38 x 0.42 m
  berry-basket     街道 · 紅果藤籃                 0.64 x 0.38 x 0.21 m
  plaza-curb       轉移門廣場 · 缺角弧形緣石       2.07 m of arc, 0.28 x 0.12 m
  bounty-branch    懸賞林 · 折斷的橡木枝           1.20 x 0.36 x 0.72 m
  thin-ledge       石窟 · 薄頁岩簷                 1.80 x 0.24 x 0.76 m

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_085_p2_props.py [-- kind ...]
  kind: root collar basket curb branch ledge (all when none given)

Out ($FLOOR085_MODEL_DIR, default <tmp>/floor-085-models): <name>.glb and <name>_low.glb, one root node each at the origin on the ground (the collar: on
the plinth top round the pillar axis); glTF axes, y up, metres, the front looks along +z.
  ButtressRoot: a round trunk foot 1.45 m high with a notch at the back (-z) 0.56 wide and 0.32 deep that fits the pine, two
    round-ridged buttress roots growing out of it to the path shoulder, five moss clumps on the ridges; 0.12 m under the ground.
    P_trunk is the middle of the pine. Materials ButtressRoot_Bark (one picture), ButtressRoot_Fern (cut-out cards). COL_* boxes.
  PillarCollar: octagonal collar, 2.38 across the corners outside, 1.96 inside, 0.42 high; old-gold bands 0.05 top and bottom,
    the wave frieze painted; corners on the diagonals like the pillar. One material PillarCollar_Stone; keep the pillar's own
    1.20 m collision.
  BerryBasket: oval rattan basket 0.64 x 0.38, 0.10 high, red apples (about 0.08 m) heaped to 0.21; the basket bottom on the
    stall top. Materials BerryBasket_Main, BerryBasket_Leaf (cut-out).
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
import build_floor_085_grotto_gate as gg  # noqa: E402
import floor_085_kit as kit  # noqa: E402
from build_floor_085_buildings import tn, to_blender  # noqa: E402
from build_floor_085_env import EB, Canvas, leaf, line, unit  # noqa: E402
from floor_024_creature import Atlas  # noqa: E402
from floor_085_kit import hexc, mix, smooth, spline  # noqa: E402

OUT = Path(os.environ.get("FLOOR085_MODEL_DIR") or Path(tempfile.gettempdir()) / "floor-085-models")
WORK = OUT / "work" / "p2-props"
TAU = 2 * math.pi
UP = np.array([0, 1.0, 0])
LIMIT = dict(fine=1600, low=450, bytes=400 * 1024)
LOWK = dict(on=False)


def low():
    return LOWK["on"]


def lod(a, b):
    return b if low() else a


def quad(B, pts, want, uv, chart, node="Main", mat="main"):
    """A face turned so that its normal looks along `want`."""
    pts = [np.asarray(q, float) for q in pts]
    n = np.zeros(3)
    for i in range(len(pts)):
        n += np.cross(pts[i] - pts[0], pts[(i + 1) % len(pts)] - pts[0])
    if n @ np.asarray(want, float) < 0:
        pts, uv = pts[::-1], uv[::-1]
    B.face(pts, uv, chart, node, mat)


def hash01(x, seed):
    return (np.sin(np.asarray(x, float) * 12.9898 + seed * 78.233) * 43758.5453) % 1


def axes_for(up):
    up = unit(up)
    x = unit(np.cross(up, [0, 0, 1.0]))
    z = np.cross(x, up)
    return np.c_[x, up, z]


# =====================================================================
# buttress root
# =====================================================================

BURY = -.12
TOP = 1.45
TRUNK_C = np.array([0, -.62])          # the axis the trunk rings are drawn round (x, z)
OUTER_C, OUTER_R = np.array([0, -.80]), .42
NOTCH_C, NOTCH_AX = np.array([0, -1.11]), np.array([.28, .32])


def ray_circle(c, d, o, a):
    b = d @ (c - o)
    cc = (c - o) @ (c - o) - a * a
    return -b + math.sqrt(max(b * b - cc, 0))


def ray_notch(c, d):
    P, D = (c - NOTCH_C) / NOTCH_AX, d / NOTCH_AX
    A, Bq, C = D @ D, P @ D, P @ P - 1
    disc = Bq * Bq - A * C
    if disc <= 0:
        return None
    t = (-Bq - math.sqrt(disc)) / A
    return t if t > 0 else None


def trunk_ring(y, n):
    taper = .80 + .62 * max(0.0, 1 - y / TOP) ** 1.1 + .25 * math.exp(-(y - BURY) / .25)   # wide at the foot, 0.8 at the top
    out = []
    for j in range(n):
        th = TAU * j / n                        # from the front (+z) round through +x
        d = np.array([math.sin(th), math.cos(th)])
        back = smooth(math.radians(100), math.radians(140), abs(math.atan2(d[0], d[1])))
        phi = abs(math.atan2(d[0], d[1]))       # 0 at the front, pi at the back
        bulge = .45 * math.exp(-((phi - math.radians(40)) / math.radians(24)) ** 2) * smooth(.95, -.05, y)
        r = ray_circle(TRUNK_C, d, OUTER_C, OUTER_R) * (taper * (1 - .25 * back * (1 - y / TOP)) + bulge)
        rn = ray_notch(TRUNK_C, d)
        if rn is not None:
            r = min(r, rn)
        out.append(np.array([TRUNK_C[0] + r * d[0], y, TRUNK_C[1] + r * d[1]]))
    return out


def trunk(B):
    """The foot of the trunk: rings round TRUNK_C, a notch at the back, flaring into the roots at the front sides; a bevelled
    smaller sawn face on top."""
    n = lod(26, 14)
    ys = [BURY, .08, .32, .7, 1.1, TOP] if not low() else [BURY, .3, .9, TOP]
    rings = [trunk_ring(y, n) for y in ys]
    cen = np.array([TRUNK_C[0], 0, TRUNK_C[1]])
    for a, b, ya, yb in zip(rings, rings[1:], ys, ys[1:]):
        for j in range(n):
            k = (j + 1) % n
            pts = [a[j], a[k], b[k], b[j]]
            want = (a[j] + a[k]) / 2 - cen
            want[1] = 0
            u0, u1 = (ya - BURY) / 1.7, (yb - BURY) / 1.7
            quad(B, pts, want, [(u0, j / n), (u0, (j + 1) / n), (u1, (j + 1) / n), (u1, j / n)], "trunkbark")
    # the rim: a short bevel in to 86 %, then the sawn face
    top = rings[-1]
    rim = [cen + (q - cen) * [.86, 0, .86] + UP * (TOP + .02) for q in top]
    for j in range(n):
        k = (j + 1) % n
        pts = [top[j], top[k], rim[k], rim[j]]
        want = (top[j] + top[k]) / 2 - cen
        want[1] = .6
        quad(B, pts, want, [(.97, j / n), (.97, (j + 1) / n), (1, (j + 1) / n), (1, j / n)], "trunkbark")
    mid = cen + UP * (TOP + .025)
    for j in range(n):
        k = (j + 1) % n
        pts = [mid, rim[j], rim[k]]
        uv = [(.5 + (q[0] - cen[0]) / 1.2, .5 + (q[2] - cen[2]) / 1.2) for q in pts]
        quad(B, pts, UP, uv, "endgrain")


def root_arm(B, sx, seed, clumps):
    """One buttress root growing out of the trunk's flare to its tip on the path shoulder: a round ridge over a flared foot,
    moss clumps sitting on the ridge at the given places (0 at the trunk, 1 at the tip)."""
    rng = np.random.default_rng(seed)
    xz = np.array([(.06, -.62), (.24, -.22), (.47, .20), (.70, .58), (.97, 1.00)]) * [sx, 1]
    t = np.linspace(0, 1, len(xz))
    ridge = np.array([1.30, .86, .50, .25, .05]) + np.array([0, rng.uniform(-.03, .03), rng.uniform(-.03, .03), 0, 0])
    keys = [np.array([x, h / 2, z]) for (x, z), h in zip(xz, ridge)]
    path = spline(keys, n=lod(16, 8))
    tt = np.linspace(0, 1, len(path))
    h = np.interp(tt, t, ridge)
    up_r = (h - BURY) / 2.55                    # the ring is 0.92 up_r above its middle and 1.55 below (the flare)
    side_r = np.clip(1.0 * up_r, .035, .48) * np.interp(tt, [0, .3, 1], [.55, 1, 1])   # slim where it leaves the trunk
    path[:, 1] = h - up_r

    def flare(th, i):
        c = np.cos(th)
        return 1 + .55 * np.clip(-c, 0, 1) ** 1.3 - .08 * np.clip(c, 0, 1) ** 2
    part = kit.tube("Root", path, np.c_[up_r, side_r], lod(12, 7), "rootbark", up=UP, caps=(False, True), shape=flare, repeat=1.2, bulge=.3)
    B.add(part, "Main", "main", smooth_=True)
    T = unit(np.gradient(path, axis=0))
    for c, size in clumps:
        i = int(round(c * (len(path) - 1)))
        top = path[i] + UP * up_r[i] * .86
        along, side = T[i] * size * 1.5, unit(np.cross(T[i], UP)) * size * .95
        prof = [(.0, .62 * size), (.55, .52 * size), (.9, .24 * size), (1.0, -.08 * size)]
        if low():
            prof = [prof[0], prof[2], prof[3]]
        bump = rng.uniform(0, TAU)
        lump = kit.lathe("Moss", prof, lod(8, 5), "mossclump", centre=top, axes=np.c_[along, UP, side],
                         shape=lambda th, i, b=bump: 1 + .14 * np.sin(3 * th + b) + .06 * np.sin(5 * th + 2 * b))
        B.add(lump, "Main", "main", smooth_=True)


def buttress_root():
    B = EB("ButtressRoot", "prop")
    trunk(B)
    root_arm(B, -1, 8601, [(.22, .19), (.47, .16), (.71, .12)])
    root_arm(B, 1, 8602, [(.30, .18), (.60, .14)])
    rng = np.random.default_rng(8611)
    for foot, n, R in (((.0, .0, -.12), lod(6, 3), .30), ((.44, .40, .02), lod(4, 2), .22)):
        foot = np.array(foot)
        for k in range(n):
            a = TAU * k / n + rng.uniform(-.25, .25)
            d = np.array([math.sin(a), 0, math.cos(a)])
            peak = rng.uniform(.22, .3) * R / .32
            segs = lod(3, 2)
            pts = [foot + d * R * (t ** .7) + UP * peak * (3.33 * t - 2.78 * t * t) for t in np.linspace(0, 1, segs + 1)]
            widths = [.03] + list(np.interp(np.linspace(0, 1, segs + 1)[1:], [0, .3, .8, 1], [.07, .17, .13, .03]) * R / .32)
            side = np.cross(UP, d)
            gg.strip(B, pts, widths, lambda t, s=side: s, "frond", lambda t, d=d: unit(UP + d * (.2 + t)), node="Ferns", mat="card")
    B.col((0, .66, -.75), (.9, 1.56, .7))
    for sx in (-1, 1):
        B.col((.55 * sx, .3, .3), (.55, .6, 1.2))
    B.points["P_trunk"] = np.array([0, 0, -1.16])
    B.extras.update(note="forked buttress root 2.10 x 2.20 x 1.45: the notch at the back (-z, 0.56 wide, 0.32 deep) fits the foot of a pine "
                         "(P_trunk = its middle), the tips splay along the path shoulder (+z); 0.12 m of the foot is under the ground. "
                         "One every 12-18 m, off the fighting lane; at range keep the trunk and its dark ground patch")
    return B


# =====================================================================
# pillar collar
# =====================================================================

COLLAR_RO, COLLAR_RI, COLLAR_H, BAND = 1.155, .98, .42, .05  # the gold bands reach 1.19 at the corners


def pillar_collar():
    """Octagonal ring round a pillar foot: a profile swept round eight sides (corners on the diagonals, flat sides facing
    the axes like the 2D top view). The radii below are to the corners."""
    B = EB("PillarCollar", "prop")
    Ro, Ri, H = COLLAR_RO, COLLAR_RI, COLLAR_H
    lip, bev = .028, .007
    if not low():
        prof = [(Ro + lip, 0, "gold"), (Ro + lip + bev, bev, "gold"), (Ro + lip + bev, BAND - bev, "gold"), (Ro + lip, BAND, "gold"),
                (Ro, BAND, "wave"), (Ro, H - BAND, "gold"), (Ro + lip, H - BAND, "gold"), (Ro + lip + bev, H - BAND + bev, "gold"),
                (Ro + lip + bev, H - bev, "gold"), (Ro + lip, H, "goldtop"), (Ro - .03, H, "stonetop"), (Ri + .05, H, "goldtop"),
                (Ri + .012, H, "gold"), (Ri, H - .012, "stonein"), (Ri, 0, None)]
    else:
        prof = [(Ro + lip, 0, "gold"), (Ro + lip, BAND, "gold"), (Ro, BAND, "wave"), (Ro, H - BAND, "gold"), (Ro + lip, H - BAND, "gold"),
                (Ro + lip, H, "goldtop"), (Ro - .03, H, "stonetop"), (Ri + .05, H, "goldtop"), (Ri, H, "stonein"), (Ri, 0, None)]
    corner = [np.array([math.cos(math.radians(22.5 + 45 * k)), 0, math.sin(math.radians(22.5 + 45 * k))]) for k in range(8)]
    for (r0, y0, chart), (r1, y1, _) in zip(prof, prof[1:]):
        nr, ny = y1 - y0, -(r1 - r0)            # right of the walk up the outside, in, down the inside
        for k in range(8):
            a, b = corner[k], corner[(k + 1) % 8]
            side_n = unit(a + b)
            pts = [a * r0 + UP * y0, b * r0 + UP * y0, b * r1 + UP * y1, a * r1 + UP * y1]
            want = side_n * nr + UP * ny
            if chart == "wave":
                uv = [(1, 1), (0, 1), (0, 0), (1, 0)]
            elif chart in ("goldtop", "stonetop"):
                uv = [(0, 0), (1, 0), (.9, 1), (.1, 1)]
            else:
                v0, v1 = (y0 / H, y1 / H) if chart != "stonein" else (1 - y0 / H, 1 - y1 / H)
                uv = [(0, v0), (1, v0), (1, v1), (0, v1)]
            quad(B, pts, want, uv, chart)
    B.extras.update(note="old-gold wave collar for the 8 outer pillars of the boss hall (radius 34.2 m, every 45 deg): 2.38 across the "
                         "corners outside, 1.96 inside (the pillar foot is 1.90, 0.03 each side), 0.42 high; same axis and turn as the "
                         "pillar, on the plinth top. Keep the pillar's 1.20 m collision; at range use a gold band instead")
    return B


# =====================================================================
# berry basket
# =====================================================================

BASKET_RX, BASKET_RZ, BASKET_H = .300, .172, .082      # the rim's middle line; the braid takes it to 0.64 x 0.38 x 0.10
BRAID_R = .018
APPLE_R = .042


def basket_axes(sx=1.0):
    return np.c_[[BASKET_RX * sx, 0, 0], [0, 1, 0], [0, 0, BASKET_RZ * sx]]


def heap_y(x, z):
    """The top of the painted lower layer of fruit: from the rim up to a low crown."""
    q = (x / BASKET_RX) ** 2 + (z / BASKET_RZ) ** 2
    return BASKET_H + .01 + .05 * max(0.0, 1 - q) ** .7


def planar_uv(part):
    """Top-down chart places (x across the basket, z front to back) instead of the lathe's rings."""
    part.uv = [np.array([(part.p[i][0] / (2.1 * BASKET_RX) + .5, part.p[i][2] / (2.1 * BASKET_RZ) + .5) for i in f]) for f in part.f]
    return part


def apple(B, at, size, chart, rng, stalk=True):
    """A low round apple: a dimple round the stalk, the shoulder and the widest ring; the lower half is hidden in the heap."""
    prof = [(.0, .074), (.52, .085), (1.0, .056), (.90, .020)]          # widest in the middle, tucking in below
    if low():
        prof = [prof[0], prof[2], prof[3]]
    prof = [(r * APPLE_R * size, h * size) for r, h in prof]
    tilt = unit(UP + np.array([rng.uniform(-.3, .3), 0, rng.uniform(-.3, .3)]))
    ax = axes_for(tilt)
    B.add(kit.lathe("Apple", prof, lod(12, 8), chart, centre=at, axes=ax), "Main", "main", smooth_=True)
    if stalk and not low():
        s0 = at + tilt * .07 * size
        lean = ax[:, 0] * rng.uniform(-.008, .008) + ax[:, 2] * rng.uniform(-.008, .008)
        B.add(kit.tube("Stalk", np.array([s0, s0 + tilt * .026 + lean]), np.array([.0032, .0022]), 3, "stalk", caps=(False, False)),
              "Main", "main")


def berry_basket():
    B = EB("BerryBasket", "prop")
    rng = np.random.default_rng(8701)
    H = BASKET_H
    # a shallow oval basket flaring out to the rim; the chart rows are kept on the wall, the hidden bottom gets the last strip
    outer = [(1.0, H), (.94, .058), (.85, .026), (.76, .0), (.0, .0)]
    place = [0, .34, .68, .96, 1.0]
    if low():
        outer, place = [outer[i] for i in (0, 2, 3, 4)], [place[i] for i in (0, 2, 3, 4)]
    B.add(kit.lathe("Basket", outer, lod(16, 10), "weave", centre=(0, 0, 0), axes=basket_axes(), u=place), "Main", "main", smooth_=True)
    inner = kit.lathe("Inner", [(1.0, H), (.93, H - .03)], lod(16, 10), "weave", centre=(0, 0, 0), axes=basket_axes())
    inner.flip()
    B.add(inner, "Main", "main", smooth_=True)
    n = lod(22, 12)
    ring = [np.array([math.cos(a) * BASKET_RX, H, math.sin(a) * BASKET_RZ]) for a in np.linspace(0, TAU, n + 1)]
    B.add(kit.tube("Rim", np.array(ring), BRAID_R, lod(4, 3), "braid", up=UP, caps=(False, False), repeat=.12), "Main", "main", smooth_=True)
    # the lower apples as one low mound painted from above
    mound = [(.0, heap_y(0, 0)), (.6, heap_y(.6 * BASKET_RX, 0)), (1.0, H + .004)]
    B.add(planar_uv(kit.lathe("Heap", mound, lod(12, 8), "heap", centre=(0, 0, 0), axes=basket_axes(.96))), "Main", "main", smooth_=True)
    # the top layer: eleven round the rim, five inside, two on the crown, each sitting with its widest ring on the mound
    spots = [(.78, a) for a in np.linspace(0, TAU, 11, endpoint=False) + .15]
    spots += [(.38, a) for a in np.linspace(0, TAU, 5, endpoint=False) + .6]
    spots += [(.06, 0.0), (.06, math.pi)]
    if low():
        spots = [(.74, a) for a in (.5, 1.6, 2.6, 3.7, 4.8, 5.8)] + [(.0, 0.0)]
    for i, (r, a) in enumerate(spots):
        x = r * BASKET_RX * math.cos(a) + rng.uniform(-.006, .006)
        z = r * BASKET_RZ * math.sin(a) + rng.uniform(-.006, .006)
        if r < .1:
            x = (1 if a == 0 else -1) * .045
        size = rng.uniform(.94, 1.06)
        at = np.array([x, heap_y(x, z) - .026 * size, z])
        apple(B, at, size, "apple_a" if i % 3 else "apple_b", rng)
    # a few leaves tucked between the fruit
    for x, z, a in ((-.17, .03, .6), (.10, -.09, 2.4), (.20, .08, -.5), (-.04, .11, 1.9))[: lod(4, 2)]:
        d = np.array([math.cos(a), 0, math.sin(a)])
        base = np.array([x, heap_y(x, z) + .025, z])
        tip = base + d * .10 + UP * .012
        gg.strip(B, [base, (base + tip) / 2 + UP * .014, tip], [.03, .05, .02], lambda t, d=d: np.cross(UP, d), "leafc",
                 lambda t: UP, node="Leaves", mat="card")
    B.extras.update(note="red apple rattan basket 0.64 x 0.38, basket 0.10 high, fruit to 0.21: 1-2 baskets a fruit stall 0.10 apart, long "
                         "axis (x) along the counter edge, 0.05 from it; one basket on stalls under 1.48 m; near street stalls only")
    return B


# =====================================================================
# plaza curb
# =====================================================================

CURB_RI, CURB_RO, CURB_H, CURB_HALF = 23.50, 23.78, .12, math.radians(2.5)
CHIP_LEN, CHIP_IN, CHIP_DOWN = .08, .03, .04


def curb_point(phi, d, y):
    """phi: angle round the plaza from the segment's middle (+ towards +x); d: out from the inner edge; y: up. The segment's
    origin is the middle of its inner bottom edge, the plaza centre is at (0, 0, -23.50)."""
    r = CURB_RI + d
    return np.array([r * math.sin(phi), y, r * math.cos(phi) - CURB_RI])


def plaza_curb():
    """A low arc of warm sandstone, the outer top edge rounded, a chip broken out of the outer top corner at the +x end."""
    B = EB("PlazaCurb", "prop")
    W = CURB_RO - CURB_RI
    if not low():
        prof = [(0, 0), (0, .100), (.006, .114), (.020, .12), (W - .042, .12), (W - .022, .12), (W - .007, .113), (W, .097), (W, .068), (W, 0)]
    else:
        prof = [(0, 0), (0, CURB_H), (W, CURB_H), (W, 0)]
    L = CURB_RO * 2 * CURB_HALF
    n = lod(20, 4)
    s_chip = L - CHIP_LEN
    st = [(-CURB_HALF + 2 * CURB_HALF * k / n, False) for k in range(n + 1)]
    if not low():                                            # a sharp step where the chip begins
        phi_c = -CURB_HALF + 2 * CURB_HALF * s_chip / L
        st = [q for q in st if abs(q[0] - phi_c) > 1e-4]
        st += [(phi_c, False), (phi_c, True)]
        st = sorted(st, key=lambda q: (q[0], q[1]))
        st = [(phi, phi > phi_c + 1e-6 or chip) for phi, chip in st]
    rng = np.random.default_rng(8801)

    def ring(phi, chip):
        out = []
        for d, y in prof:
            if chip and d > W - .03 and y > .09:             # the broken corner: in and down, a little ragged
                d, y = min(d, W - CHIP_IN - rng.uniform(0, .008)), min(y, CURB_H - CHIP_DOWN - rng.uniform(0, .01))
            out.append(curb_point(phi, d, y))
        return out
    rings = [(phi, chip, ring(phi, chip)) for phi, chip in st]
    for (pa, ca, A), (pb, cb, Bq) in zip(rings, rings[1:]):
        ua, ub = (pa + CURB_HALF) / (2 * CURB_HALF), (pb + CURB_HALF) / (2 * CURB_HALF)
        mid = curb_point((pa + pb) / 2, W / 2, CURB_H / 2)
        for i in range(len(prof) - 1):
            pts = [A[i], Bq[i], Bq[i + 1], A[i + 1]]
            area = np.linalg.norm(np.cross(pts[2] - pts[0], pts[3] - pts[1]))
            if area < 1e-7:
                continue
            (d0, y0), (d1, y1) = prof[i], prof[i + 1]
            want = (pts[0] + pts[2]) / 2 - mid
            chipped = any(np.linalg.norm(a - b) > 1e-4 for a, b in zip((A[i], A[i + 1], Bq[i], Bq[i + 1]),
                                                                     (ring(pa, False)[i], ring(pa, False)[i + 1],
                                                                      ring(pb, False)[i], ring(pb, False)[i + 1])))
            if chipped:
                quad(B, pts, want, [(ua, 0), (ub, 0), (ub, 1), (ua, 1)], "chip")
            elif abs(y0 - y1) < 1e-6 or (y0 > .09 and y1 > .09):     # the top and its rounded edges
                quad(B, pts, want, [(ua, d0 / W), (ub, d0 / W), (ub, d1 / W), (ua, d1 / W)], "curbtop")
            else:                                                     # inner and outer faces
                quad(B, pts, want, [(ua, 1 - y0 / CURB_H), (ub, 1 - y0 / CURB_H), (ub, 1 - y1 / CURB_H), (ua, 1 - y1 / CURB_H)], "curbface")
    for phi, chip, R in (rings[0], rings[-1]):                         # the two end faces
        c = np.mean(R, 0)
        out = curb_point(phi + (1 if phi > 0 else -1) * .1, W / 2, CURB_H / 2) - c
        for i in range(len(R)):
            j = (i + 1) % len(R)
            quad(B, [c, R[i], R[j]], out, [(.5, .5), (prof[i][0] / W, 1 - prof[i][1] / CURB_H), (prof[j][0] / W, 1 - prof[j][1] / CURB_H)],
                 "curbend")
    B.points["P_plaza_centre"] = np.array([0, 0, -CURB_RI])
    B.extras.update(note="low chipped arc curb stone: outer radius 23.78, inner 23.50, 5 deg a segment (outer arc 2.07), 0.12 high "
                         "(top at 0.72, bottom at 0.60 in the plaza). The origin is the middle of the inner bottom edge, the plaza centre "
                         "is P_plaza_centre (0, 0, -23.50): put it at the plaza centre + 23.50 along the segment's middle direction, +z "
                         "facing out, y = 0.60. Only 2 segments on the camera side, 2-3 whole curbs between them, away from the main "
                         "entrance, lamps and stall fronts; same steps and collision as the curb it replaces")
    return B


# =====================================================================
# bounty branch
# =====================================================================

def branch_tube(B, keys, r0, r1, n_rows, around, bumps=0.0, seed=0, caps=(True, False)):
    path = spline([np.asarray(k, float) for k in keys], n=n_rows)
    t = np.linspace(0, 1, len(path))
    rr = r0 + (r1 - r0) * t
    if bumps:
        rr = rr * (1 + bumps * np.sin(t * 17 + seed) * np.sin(t * 7 + 2 * seed))
    B.add(kit.tube("Branch", path, rr, around, "oakbark", up=UP, caps=caps, repeat=.5), "Main", "main", smooth_=True)
    return path, rr


def splinters(B, x0, r, seed):
    """The torn end of the log at +x: a crown of long and short honey splinters round a sunken heart."""
    rng = np.random.default_rng(seed)
    m = lod(18, 10)
    cy = .025
    base, rim = [], []
    for j in range(m):
        a = TAU * j / m
        d = np.array([0, math.cos(a), math.sin(a)])
        base.append(np.array([x0, cy, 0]) + d * r * .97)
        long_ = j % 2 == 0
        L = rng.uniform(.08, .15) if long_ else rng.uniform(.02, .05)
        k = rng.uniform(.30, .70) if long_ else rng.uniform(.70, .90)
        rim.append(np.array([x0 + L, cy, 0]) + d * r * k + np.array([0, rng.uniform(-.01, .01), rng.uniform(-.01, .01)]))
    heart = np.array([x0 + .055, cy + .01, 0])
    for j in range(m):
        k = (j + 1) % m
        out = (base[j] + base[k]) / 2 - np.array([x0, cy, 0])
        quad(B, [base[j], base[k], rim[k], rim[j]], out + np.array([.3, 0, 0]) * np.linalg.norm(out), [(0, j / m), (0, k / m), (1, k / m), (1, j / m)],
             "splinter")
        quad(B, [rim[j], rim[k], heart], [1, 0, 0], [(1, j / m), (1, k / m), (.5, .5)], "splinter")


def oak_leaves(B, at, toward, n, seed):
    rng = np.random.default_rng(seed)
    for k in range(n):
        a = math.atan2(toward[2], toward[0]) + rng.uniform(-.9, .9)
        d = np.array([math.cos(a), 0, math.sin(a)])
        L = rng.uniform(.13, .16)
        base = np.asarray(at, float) + rng.uniform(-.01, .01, 3)
        lift = rng.uniform(.25, .7)
        tip = base + d * L + UP * L * lift
        mid = (base + tip) / 2 + UP * .015
        side = np.cross(UP, d)
        tw = rng.uniform(-.4, .4)
        gg.strip(B, [base, mid, tip], [.035, .095, .03], lambda t, s=side, tw=tw: unit(s + UP * tw), "oakleaf",
                 lambda t, d=d, tw=tw: unit(UP - np.cross(UP, d) * tw), node="Leaves", mat="card")


def bounty_branch():
    """A broken oak branch lying in the grass: the thick log (0.17 across) torn at +x, forking at -x into a branch rising
    to the back and one running low to the front, a few short leaves at their ends; 0.06 of it under the ground."""
    B = EB("BountyBranch", "prop")
    R = .085
    log_path, _ = branch_tube(B, [(-.14, .035, .0), (.08, .028, .005), (.30, .03, -.004), (.49, .025, .0)], R * .9, R, lod(12, 6), lod(12, 8),
                              bumps=.06, seed=1, caps=(True, False))
    splinters(B, .48, R, 8811)
    # the fork
    b1 = [(-.06, .05, -.01), (-.19, .09, -.08), (-.28, .17, -.15), (-.33, .25, -.21)]
    b2 = [(-.06, .035, .02), (-.23, .055, .12), (-.38, .075, .21), (-.49, .095, .27)]
    branch_tube(B, b1, .052, .016, lod(9, 4), lod(8, 5), bumps=.05, seed=2, caps=(False, True))
    branch_tube(B, b2, .055, .015, lod(9, 4), lod(8, 5), bumps=.05, seed=3, caps=(False, True))
    if not low():
        # small twigs: two with leaves, two broken stubs
        branch_tube(B, [(-.28, .17, -.15), (-.24, .23, -.10), (-.22, .28, -.07)], .012, .007, 3, 4, caps=(False, True))
        branch_tube(B, [(-.38, .075, .21), (-.42, .12, .17), (-.44, .16, .16)], .012, .007, 3, 4, caps=(False, True))
        branch_tube(B, [(.18, .09, .03), (.21, .14, .06)], .016, .014, 2, 5, caps=(False, True))
        branch_tube(B, [(-.16, .08, -.06), (-.13, .12, -.10)], .012, .011, 2, 4, caps=(False, True))
        oak_leaves(B, (-.33, .255, -.21), (-.4, 0, -.6), 3, 8821)
        oak_leaves(B, (-.49, .10, .27), (-.6, 0, .5), 3, 8822)
        oak_leaves(B, (-.22, .28, -.07), (.2, 0, .3), 2, 8823)
        oak_leaves(B, (-.44, .16, .16), (.1, 0, -.4), 1, 8824)
    B.extras.update(note="broken oak branch 1.20 x 0.36 x 0.72 lying in the grass: the torn end (+x) faces the path side, the thick end "
                         "is 0.06 under the ground; one every 12-18 m of path shoulder, sides staggered, at least 0.60 m from the walkable "
                         "edge, at most 2 near at once; no collision of its own. The low version has no twigs or leaves")
    return B


# =====================================================================
# thin ledge
# =====================================================================

LEDGE_W, LEDGE_OUT, LEDGE_IN, LEDGE_H = 1.80, .56, .20, .24


def ledge_radius(th, seed=0, inset=0.0, scale=1.0):
    """The outline round the middle of the buried back edge, th from +x (0) over the front (pi/2) to -x (pi): an oval
    reaching 0.90 to the sides and 0.76 forward, broken into short ragged steps."""
    base = 1 / np.sqrt((np.cos(th) / (LEDGE_W / 2)) ** 2 + (np.sin(th) / (LEDGE_OUT + LEDGE_IN)) ** 2)
    k = np.floor(th * 9 + seed * 3.1)
    step = .055 * (hash01(k, 8901 + seed) - .5) + .025 * np.sin(th * 37 + seed)
    return np.maximum(base * scale * (1 + step) - inset, .02)


LEDGE_LAYERS = [  # name, chart for the sides, inset (m), thickness at the back -> at the front edge
    ("top", "slateside", .0, .065, .05),
    ("seam", "rust", .025, .03, .018),
    ("mid", "slateside", .07, .075, .015),
    ("low", "slateside", .19, .07, .02),
]


def thin_ledge():
    """A thin outcrop of blue-grey shale: four plates stacked down from the top (the second a rust-red seam), each smaller than
    the one above so the underside steps back up to the wall; 0.24 thick at the wall, 0.05 at the front edge. The back edge
    runs along z = 0 at the rock face and 0.20 of the plates go into the wall (to z = -0.20)."""
    B = EB("ThinLedge", "prop")
    n = lod(30, 12)
    th = np.linspace(0, math.pi, n + 1)
    c = np.array([0, 0, -LEDGE_IN])
    top_y = LEDGE_H
    layers = LEDGE_LAYERS if not low() else [LEDGE_LAYERS[0], ("seam", "rust", .025, .03, .018), ("mid", "slateside", .09, .145, .03)]
    above = []                                                  # (back, front) thickness of the plates above

    def depth(f):                                               # from the top face down to the top of the next plate
        return .012 * f + sum(tb + (tf - tb) * f for tb, tf in above)
    for li, (name, side_chart, inset, t_back, t_front) in enumerate(layers):
        r = ledge_radius(th, li, inset)
        ring = [c + np.array([math.cos(a) * rr, 0, math.sin(a) * rr]) for a, rr in zip(th, r)]
        frac = np.clip(r / ledge_radius(th, 0), 0, 1)
        top = [q + UP * (LEDGE_H - depth(f)) for q, f in zip(ring, frac)]
        bot = [q + UP * (LEDGE_H - depth(f) - (t_back + (t_front - t_back) * f)) for q, f in zip(ring, frac)]
        ctop, cbot = c + UP * (LEDGE_H - depth(0)), c + UP * (LEDGE_H - depth(0) - t_back)
        if li == 0:                                             # only the top plate shows its upper face
            for i in range(n):
                quad(B, [ctop, top[i], top[i + 1]], UP, [ledge_uv(q) for q in (ctop, top[i], top[i + 1])], "slatetop")
        for i in range(n):                                      # every plate shows its underside where it reaches past the next
            quad(B, [cbot, bot[i], bot[i + 1]], -UP, [ledge_uv(q) for q in (cbot, bot[i], bot[i + 1])], "slatebottom")
        for i in range(n):                                      # the broken edge
            out = (top[i] + top[i + 1]) / 2 - ctop
            out[1] = 0
            u0, u1 = i / n, (i + 1) / n
            quad(B, [top[i], top[i + 1], bot[i + 1], bot[i]], out, [(u0, 0), (u1, 0), (u1, 1), (u0, 1)], side_chart)
        above.append((t_back, t_front))
    B.extras.update(note="thin shale outcrop 1.80 x 0.24, 0.76 deep: the origin is on the rock face (z = 0) at the middle of the "
                         "back edge, at the bottom of the plates; 0.20 goes into the wall, the front edge reaches 0.56 out and is 0.05 "
                         "thick. One every 8-12 m at the foot of the near cliff, sides staggered, never both sides at once; pull it back "
                         "into the wall if it reaches into the walkway; at most 3 on screen; keep the cliff collision, not a step")
    return B


def ledge_uv(q):
    return (q[0] / LEDGE_W + .5, (q[2] + LEDGE_IN) / (LEDGE_OUT + LEDGE_IN))


# =====================================================================
# pictures
# =====================================================================

def bark(seed, moss_where, shade=1.0):
    """Red-brown bark in long plates split by long, uneven cracks along u (the length of a root, the height of the trunk);
    no cross cracks. Moss where moss_where says, pale lichen spots."""
    base, light, dark, ink = hexc("844432"), hexc("B0694A"), hexc("5C2E24"), hexc("26120C")

    def fn(p, n, u, v):
        F = 13.0
        warp = 1.2 * (tn(u, v, 1.0, seed, 2) - .5) + .35 * (tn(u, v, 3.0, seed + 1, 1) - .5)
        w = v * F + warp
        f = w - np.floor(w)
        d = np.minimum(f, 1 - f)
        width = .045 + .07 * tn(u, v, 2.0, seed + 2, 1)
        gap = smooth(.32, .46, tn(u, v, 3.0, seed + 3, 1))
        crack = smooth(width, width * .3, d) * (.3 + .7 * gap)
        w2 = v * F * 2.7 + warp * 1.4 + .6 * (tn(u, v, 4.0, seed + 4, 1) - .5)
        f2 = w2 - np.floor(w2)
        fine = smooth(.05, .0, np.minimum(f2, 1 - f2)) * smooth(.45, .65, tn(u, v, 3.0, seed + 5, 1))
        tone = hash01(np.floor(w), seed)
        out = base * (.84 + .2 * tone + .16 * (tn(u, v, 2.0, seed + 6, 2) - .5))[:, None]
        fib = .5 + .5 * np.sin(TAU * (v * F * 2 + warp * 2))
        out = out * (.95 + .07 * fib)[:, None]
        out = mix(out, light, smooth(width + .08, width, d) * (1 - crack) * .4)
        out = mix(out, dark, fine * .55)
        out = mix(out, ink, crack * .9)
        m = moss_where(u, v) * smooth(.18, .40, tn(u, v, 1.0, seed + 7, 2))
        out = mix(out, hexc("566A1C"), m * .92)
        out = mix(out, hexc("8A9E34"), m * smooth(.55, .8, tn(u, v, 14.0, seed + 8)) * .45)
        lichen = smooth(.84, .89, tn(u, v, 9.0, seed + 9)) * (1 - m)
        out = mix(out, hexc("B8BCA4"), lichen * .65)
        return np.clip(out * shade, 0, 1)
    return fn


def paint_endgrain(p, n, u, v):
    r = np.hypot(u - .5, v - .5)
    rings = .5 + .5 * np.sin(TAU * r * 14 + 2 * tn(u, v, 2.0, 8621))
    out = mix(hexc("A86A48"), hexc("C89068"), rings * .5)
    out = mix(out, hexc("6A3A28"), smooth(.03, .0, np.abs(((r * 14 + .3 * tn(u, v, 3.0, 8623)) % 1) - .5) - .46) * .5)
    out = mix(out, hexc("5C2E22"), smooth(.40, .48, r) * .5)
    out = mix(out, hexc("6E8A26"), smooth(.6, .75, tn(u, v, 4.0, 8622)) * .6)
    return np.clip(out, 0, 1)


def paint_mossclump(p, n, u, v):
    out = mix(hexc("6A7E22"), hexc("3E5418"), smooth(.35, .75, tn(u, v, 4.0, 8661)))
    out = mix(out, hexc("A0B444"), smooth(.55, .8, tn(u, v, 9.0, 8662)) * .55)
    out = mix(out, hexc("2E4418"), smooth(.85, 1.0, u) * .5)  # the edge where it meets the bark
    return np.clip(out, 0, 1)


# --- collar


def worn_gold(seed):
    def fn(p, n, u, v):
        out = mix(hexc("A88432"), hexc("D8B458"), smooth(.4, .7, tn(u, v, 6.0, seed)) * .7)
        worn = smooth(.55, .62, tn(u, v, 5.0, seed + 1))
        out = mix(out, hexc("7A6030"), worn * .75)
        out = mix(out, hexc("FFF0A0"), smooth(.8, .9, tn(u, v, 16.0, seed + 2)) * .45)
        out = mix(out, hexc("5A4420"), smooth(.03, .0, np.minimum(v, 1 - v)) * .5)
        return np.clip(out, 0, 1)
    return fn


def stone(seed, k=1.0):
    def fn(p, n, u, v):
        out = mix(hexc("6E7C92"), hexc("4E5A6C"), smooth(.3, .75, tn(u, v, 4.0, seed)))
        out = mix(out, hexc("94A2B4"), smooth(.6, .85, tn(u, v, 9.0, seed + 1)) * .45)
        crack = smooth(.015, .0, np.abs(tn(u, v, 3.0, seed + 2, 2) - .5)) * smooth(.45, .6, tn(u, v, 2.0, seed + 3))
        out = mix(out, hexc("2E3644"), crack * .8)
        return np.clip(out * k, 0, 1)
    return fn


WAVE_W = 1.375        # a wave is 0.44 m long on a 0.32 m high band: its length in band heights


def _wave_line():
    """One running wave in band heights (x along, y up): the tail rises from the trough to the crest, rolls over clockwise
    into a curl, and the next tail leaves the bottom of the curl. Points and half widths of the gold ribbon."""
    pts, hw = [], []
    for t in np.linspace(0, 1, 40):                       # the tail
        pts.append((.80 * t, .17 + .62 * (3 * t * t - 2 * t ** 3)))
        hw.append(.045 + .035 * t)
    cx, cy = .80, .52
    for t in np.linspace(0, 1, 90):                       # the curl, shrinking inwards
        a = math.radians(90 - 470 * t)
        r = .27 - .19 * t
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        hw.append(.08 - .045 * t)
    a = math.radians(-70)
    x0, y0 = cx + .21 * math.cos(a), cy + .21 * math.sin(a)
    for t in np.linspace(0, 1, 30):                       # out of the curl down to the next trough
        pts.append((x0 + (WAVE_W - x0) * t, y0 + (.17 - y0) * (1 - (1 - t) ** 2)))
        hw.append(.05 - .005 * t)
    pts, hw = np.array(pts), np.array(hw)
    allp = np.r_[pts - [WAVE_W, 0], pts, pts + [WAVE_W, 0]]
    return allp, np.r_[hw, hw, hw]


WAVE = _wave_line()


def wave_field(X, Y):
    """Signed distance to the gold ribbon (< 0 inside), in band heights."""
    P, hw = WAVE
    out = np.full(len(X), 9.0)
    for i in range(0, len(P), 64):
        d = np.hypot(X[:, None] - P[None, i:i + 64, 0], Y[:, None] - P[None, i:i + 64, 1]) - hw[None, i:i + 64]
        out = np.minimum(out, d.min(1))
    return out


def paint_wave(p, n, u, v):
    """The frieze of one side: blue-grey stone, two gold running waves curling to the right, raised (lit from above) with a dark
    outline; the waves run on across the corners."""
    out = stone(8711)(p, n, u, v) * .92
    X = ((u * 2) % 1) * WAVE_W
    Y = 1 - v                                # 0 at the bottom of the band
    g = wave_field(X, Y)
    relief = np.clip((wave_field(X, Y - .012) - wave_field(X, Y + .012)) / .024, -1, 1)   # > 0 on the upper edge
    gold = worn_gold(8712)(p, n, u, v) * (1 + .28 * relief * smooth(-.03, .0, g))[:, None]
    out = np.where((g < 0)[:, None], gold, out)
    out = mix(out, hexc("2E3644"), smooth(.03, .0, g) * (g > 0) * .45)           # its shadow on the stone
    out = mix(out, hexc("3A2E18"), smooth(.008, .0, np.abs(g)) * .8)
    return np.clip(out, 0, 1)


# --- basket


def apple_paint(base, dark, seed):
    base, dark = hexc(base), hexc(dark)

    def fn(p, n, v, u):
        # lathe: v from the top dimple (0) to the bottom (1), u round the apple
        out = mix(base, dark, smooth(.3, .8, tn(u, v, 3.0, seed)) * .45)
        streak = (.5 + .5 * np.sin(TAU * (u * 11 + .5 * tn(u, v, 2.0, seed + 1)))) ** 3 * smooth(.35, .9, v)
        out = mix(out, hexc("E89040"), streak * .14)
        out = mix(out, hexc("5A0C12"), smooth(.18, .0, v) * .5)           # dark round the stalk
        out = mix(out, hexc("6A0E14"), smooth(.7, 1.0, v) * .4)           # darker underneath
        out = mix(out, hexc("FFE6C0"), smooth(.85, .92, tn(u, v, 18.0, seed + 2)) * .5)  # pale specks
        out = mix(out, out * 1.25, smooth(.25, .0, np.hypot(v - .32, (u - .2) * 2)) * .6)  # a soft light
        return np.clip(out, 0, 1)
    return fn


def _heap_apples():
    rng = np.random.default_rng(8733)
    out = []
    for row, z in enumerate(np.arange(-.15, .16, .066)):
        for x in np.arange(-.30, .31, .074) + (.037 if row % 2 else 0):
            out.append((x + rng.uniform(-.01, .01), z + rng.uniform(-.008, .008), rng.uniform(.036, .043), rng.uniform()))
    return np.array(out)


HEAP_APPLES = _heap_apples()


def paint_heap(p, n, u, v):
    """The lower layer seen from above (planar chart): packed apples, each with a dark outline, a shaded round, a light spot
    to the upper left and a stalk dimple; dark gaps between."""
    X, Z = (u - .5) * 2.1 * BASKET_RX, (v - .5) * 2.1 * BASKET_RZ
    best, which = np.full(len(u), 9.0), np.zeros(len(u), int)
    for i, (cx, cz, r, _) in enumerate(HEAP_APPLES):
        d = np.hypot(X - cx, Z - cz) / r
        better = d < best
        best, which = np.where(better, d, best), np.where(better, i, which)
    A = HEAP_APPLES[which]
    lx, lz = (X - A[:, 0]) / A[:, 2], (Z - A[:, 1]) / A[:, 2]
    tone = A[:, 3]
    out = mix(hexc("D02830"), hexc("8E141C"), tone * .8)
    out = out * (1.08 - .45 * np.clip(best, 0, 1) ** 2)[:, None]
    streak = (.5 + .5 * np.sin(TAU * (np.arctan2(lz, lx) / TAU * 9 + tone))) ** 3 * smooth(.3, .9, best)
    out = mix(out, hexc("F0B848"), streak * .25)
    out = mix(out, hexc("FFE8D8"), smooth(.28, .05, np.hypot(lx + .35, lz + .35)) * .8)      # the light spot
    out = mix(out, hexc("4A0A10"), smooth(.16, .05, best) * .7)                            # the stalk dimple
    out = mix(out, hexc("2A0608"), smooth(.86, 1.0, best) * .95)                           # the outline and the gaps
    return np.clip(out, 0, 1)


def paint_weave(p, n, v, u):
    """Honey rattan: horizontal weavers over upright stakes (lathe: v down the wall, u round)."""
    rows, stakes = 7, 40
    ry = v * rows
    fy = ry - np.floor(ry)
    sx = u * stakes + .5 * (np.floor(ry) % 2)              # the strands pass the stakes in turn, row by row
    fx = sx - np.floor(sx)
    strand = np.sin(math.pi * fy) ** .6                     # each weaver a round strand across
    dip = smooth(.16, .0, np.minimum(fx, 1 - fx))           # where it bends behind a stake
    shade = .55 + .55 * strand - .25 * dip
    out = mix(hexc("C08A48"), hexc("E4B868"), smooth(.4, .7, tn(u, v, 8.0, 8741)) * .6) * shade[:, None]
    out = mix(out, hexc("4A2E14"), smooth(.14, .0, np.minimum(fy, 1 - fy)) * .8)
    return np.clip(out, 0, 1)


def paint_braid(p, n, u, v):
    f = (u * 6 + v * 2) % 1
    g = (u * 6 - v * 2) % 1
    s = np.where(np.floor(v * 4) % 2 == 0, f, g)
    out = hexc("D4A25A") * (.72 + .4 * np.sin(math.pi * s))[:, None]
    out = mix(out, hexc("5A3A1A"), smooth(.07, .0, np.minimum(s, 1 - s)) * .7)
    return np.clip(out, 0, 1)


def paint_stalk(p, n, u, v):
    return np.tile(hexc("5A3A1E"), (len(u), 1))


# --- curb


def sandstone(seed, vscale):
    """Warm sandstone: cloudy ochre patches, fine cracks, pits, a breath of moss low down; three joints across the segment.
    vscale: the chart's height over its length, to keep the noise round."""
    joints = np.array([.27, .52, .77])

    def fn(p, n, u, v):
        vv = v * vscale
        out = mix(hexc("D8B67A"), hexc("ECD4A0"), smooth(.4, .7, tn(u, vv, 26.0, seed)) * .7)
        out = mix(out, hexc("B48A4A"), smooth(.52, .75, tn(u, vv, 15.0, seed + 1, 2)) * .6)
        out = mix(out, hexc("F4E4BC"), smooth(.62, .8, tn(u, vv, 40.0, seed + 5)) * .4)
        crack = smooth(.02, .0, np.abs(tn(u, vv, 14.0, seed + 2, 2) - .5)) * smooth(.45, .6, tn(u, vv, 8.0, seed + 3))
        out = mix(out, hexc("8A6A3A"), crack * .7)
        pits = smooth(.86, .9, tn(u, vv, 40.0, seed + 4))
        out = mix(out, hexc("9A7A4A"), pits * .6)
        dj = np.min(np.abs(u[:, None] - joints[None, :]), 1) * 2.07
        out = mix(out, hexc("6A5030"), smooth(.006, .0, dj) * .85)
        out = mix(out, hexc("FFF4DA"), smooth(.016, .006, dj) * .3)
        return np.clip(out, 0, 1)
    return fn


def curb_face(p, n, u, v):
    out = sandstone(8831, .12 / 2.07)(p, n, u, v)
    out = mix(out, hexc("8A8A40"), smooth(.55, 1.0, v) * smooth(.5, .7, tn(u, v * .06, 12.0, 8832)) * .45)   # thin moss low down
    out = mix(out, hexc("B89860"), smooth(.8, 1.0, v) * .4)
    chip = smooth(.958, .965, u) * smooth(.45, .3, v)                  # the low version shows the chip in the picture
    return np.clip(mix(out, paint_chip(p, n, u, v) * .9, chip), 0, 1)


def curb_top(p, n, u, v):
    out = sandstone(8833, .28 / 2.07)(p, n, u, v)
    out = mix(out, hexc("A08050"), smooth(.85, 1.0, v) * .25)          # the rounded outer edge darker
    chip = smooth(.958, .965, u) * smooth(.84, .9, v)
    return np.clip(mix(out, paint_chip(p, n, u, v) * .9, chip), 0, 1)


def paint_chip(p, n, u, v):
    """Freshly broken sandstone: paler, crumbly, with dark pits."""
    out = mix(hexc("F2DDB0"), hexc("D8B880"), smooth(.3, .7, tn(u, v, 14.0, 8834)))
    out = mix(out, hexc("7A5A32"), smooth(.78, .86, tn(u, v, 28.0, 8835)) * .7)
    return np.clip(out, 0, 1)


def curb_end(p, n, u, v):
    return sandstone(8836, 1.0)(p, n, u * .2, v)


# --- oak branch


def oak_bark(p, n, u, v):
    """Chestnut oak bark in blocky plates: long fissures along the branch, short breaks across, set off row by row; moss in
    spots on the upper side (v near 0)."""
    F = 12.0
    warp = 1.1 * (tn(u, v, 2.0, 8841) - .5)
    w = v * F + warp
    col = np.floor(w)
    f = w - col
    along = u * 6.0 + hash01(col, 8842) + .5 * (tn(u, v, 4.0, 8848) - .5)
    g = along - np.floor(along)
    fiss = smooth(.10, .03, np.minimum(f, 1 - f))
    brk = smooth(.06, .015, np.minimum(g, 1 - g))
    plate = hash01(col * 7 + np.floor(along), 8843)
    out = mix(hexc("553826"), hexc("7E5838"), plate * .8)
    out = out * (.85 + .25 * smooth(.1, .45, np.minimum(f, 1 - f)) * smooth(.06, .3, np.minimum(g, 1 - g)))[:, None]
    out = mix(out, hexc("9A7656"), smooth(.16, .1, np.minimum(f, 1 - f)) * (1 - fiss) * .35)     # lit plate edges
    out = mix(out, hexc("22140C"), np.maximum(fiss, brk) * .9)
    top = smooth(.2, .05, np.minimum(v, 1 - v))
    moss = top * smooth(.5, .66, tn(u, v, 6.0, 8844, 2))
    out = mix(out, hexc("6A8A28"), moss * .85)
    out = mix(out, hexc("A0B848"), moss * smooth(.6, .8, tn(u, v, 18.0, 8845)) * .4)
    return np.clip(out, 0, 1)


def paint_splinter(p, n, u, v):
    """Torn oak: honey wood in long fibres along the tear (u), darker grooves between."""
    fib = tn(u * .2, v, 24.0, 8846, 1)
    out = mix(hexc("E8C080"), hexc("C8945A"), smooth(.35, .7, fib))
    groove = smooth(.06, .0, np.abs(((v * 30 + .6 * tn(u, v, 3.0, 8847)) % 1) - .5) - .44)
    out = mix(out, hexc("7A5028"), groove * .6)
    out = mix(out, hexc("FFE0A8"), smooth(.7, 1, u) * .3)
    return np.clip(out, 0, 1)


def draw_oak(w, h, seed):
    """An oak leaf pointing up: round lobes down both sides, a short stalk, yellow-green mottles."""
    cv = Canvas(w, h)
    body, edge = hexc("6E9230"), hexc("34481A")
    leaf(cv, w / 2, h * .5, h * .86, w * .44, -math.pi / 2, body, edge, tip=.3)
    for k, t in enumerate((.25, .42, .58, .73)):
        y = h * (.9 - t * .95)
        s = w * (.17 + .07 * math.sin(t * math.pi))
        for sd in (-1, 1):
            leaf(cv, w / 2 + sd * w * .2, y, s * 1.6, s * 1.15, -math.pi / 2 + sd * .9, body, edge, tip=.05)
    Y, X = np.mgrid[0:h, 0:w]
    k = cv.a > .5
    mott = tn((X[k] / w).astype(float), (Y[k] / h).astype(float), 4.0, seed)
    cv.rgb[k] = mix(cv.rgb[k], hexc("B4C450"), smooth(.55, .78, mott) * .5)
    line(cv, [(w / 2, h * .1, .8), (w / 2, h * .98, 1.8)], hexc("C8D880"))
    return cv.bleed()


# --- ledge


def slate(seed, base="5E6E80", dark="3A4656", light="8A9AAA"):
    def fn(p, n, u, v):
        out = mix(hexc(base), hexc(dark), smooth(.4, .75, tn(u, v, 6.0, seed, 2)) * .6)
        out = mix(out, hexc(light), smooth(.6, .82, tn(u, v, 14.0, seed + 1)) * .5)
        out = mix(out, hexc("B8C4CC"), smooth(.86, .92, tn(u, v, 40.0, seed + 2)) * .4)     # pale flecks
        return np.clip(out, 0, 1)
    return fn


def _plate_seeds():
    rng = np.random.default_rng(8922)
    xs, zs = np.meshgrid(np.linspace(-1.0, 1.0, 6), np.linspace(-.2, .6, 3))
    return np.c_[xs.ravel() + rng.uniform(-.17, .17, xs.size), zs.ravel() + rng.uniform(-.12, .12, xs.size)]


PLATE_SEEDS = _plate_seeds()


def ledge_top(p, n, u, v):
    """The upper face (planar, x across, z out from the wall): grey-blue shale broken into plates (the cracks are where two
    plates meet), each plate its own tone, moss sprigs in a few cracks, a wet light rim along the broken edge."""
    X, Z = (u - .5) * LEDGE_W, v * (LEDGE_OUT + LEDGE_IN) - LEDGE_IN
    wob = .07 * (tn(u, v, 6.0, 8923, 2) - .5)
    d = np.hypot((X + wob)[:, None] - PLATE_SEEDS[None, :, 0], (Z - wob)[:, None] - PLATE_SEEDS[None, :, 1])
    order = np.argsort(d, 1)
    f1 = np.take_along_axis(d, order[:, :1], 1)[:, 0]
    f2 = np.take_along_axis(d, order[:, 1:2], 1)[:, 0]
    edge = f2 - f1
    tone = hash01(order[:, 0], 8924)
    out = slate(8911, "4E5E70", "323C4A", "7A8A9C")(p, n, u, v) * (.86 + .24 * tone)[:, None]
    crack = smooth(.014, .004, edge) * smooth(.3, .45, tn(u, v, 4.0, 8925))   # some cracks die out
    crack = np.maximum(crack, smooth(.012, .003, np.abs(tn(u, v, 6.0, 8926, 2) - .5)) * smooth(.55, .7, tn(u, v, 3.0, 8927)) * .8)
    out = mix(out, hexc("8E9EAE"), smooth(.035, .014, edge) * (1 - crack) * .35)          # lit lips beside the cracks
    out = mix(out, hexc("161C24"), crack * .9)
    moss = crack * smooth(.6, .72, tn(u, v, 4.0, 8913))
    out = mix(out, hexc("7A9A2E"), moss * .95)
    a = np.arctan2(Z + LEDGE_IN, X)
    r = np.hypot(X, Z + LEDGE_IN) / ledge_radius(np.clip(a, 0, math.pi), 0)
    out = mix(out, hexc("B4C2CE"), smooth(.84, .98, r) * .45)                             # wet rim
    out = mix(out, hexc("232A34"), smooth(.22, .0, Z + LEDGE_IN) * .6)                    # dark where it goes into the wall
    return np.clip(out, 0, 1)


def ledge_side(p, n, u, v):
    """A broken edge: thin laminae across (v down the plate), chipped."""
    out = slate(8915, "566676", "343E4C", "7E8E9E")(p, n, u, v)
    lam = smooth(.08, .0, np.abs(((v * 4 + .3 * tn(u, v, 6.0, 8916)) % 1) - .5) - .42)
    out = mix(out, hexc("242C36"), lam * .6)
    out = mix(out, hexc("A8B6C4"), smooth(.2, .0, v) * .35)                               # the wet top edge
    return np.clip(out, 0, 1)


def ledge_rust(p, n, u, v):
    out = mix(hexc("A24A34"), hexc("7A3226"), smooth(.35, .7, tn(u, v, 10.0, 8917)))
    out = mix(out, hexc("C8684A"), smooth(.65, .85, tn(u, v, 24.0, 8918)) * .4)
    return np.clip(out, 0, 1)


def ledge_bottom(p, n, u, v):
    return np.clip(slate(8919, "46525E", "2C343E", "5E6C7A")(p, n, u, v) * .9, 0, 1)


OPAQUE = dict(
    root=[("rootbark", 512, 256, bark(8641, lambda u, v: smooth(.17, .05, np.minimum(v, 1 - v) + .10 * (tn(u, v, 6.0, 8645, 2) - .5)))),
          ("trunkbark", 512, 256, bark(8642, lambda u, v: smooth(.62, .95, u) * .7)),
          ("endgrain", 128, 128, paint_endgrain), ("mossclump", 128, 64, paint_mossclump)],
    collar=[("wave", 480, 160, paint_wave), ("gold", 240, 64, worn_gold(8721)), ("goldtop", 240, 32, worn_gold(8722)),
            ("stonetop", 240, 64, stone(8723)), ("stonein", 128, 64, stone(8724, .7))],
    basket=[("apple_a", 128, 128, apple_paint("D42430", "A0141C", 8751)), ("apple_b", 128, 128, apple_paint("A6161E", "6E0C12", 8752)),
            ("heap", 176, 104, paint_heap), ("weave", 48, 400, paint_weave), ("braid", 128, 64, paint_braid), ("stalk", 16, 16, paint_stalk)],
    curb=[("curbtop", 480, 72, curb_top), ("curbface", 480, 40, curb_face), ("chip", 64, 64, paint_chip), ("curbend", 64, 32, curb_end)],
    branch=[("oakbark", 256, 256, oak_bark), ("splinter", 128, 128, paint_splinter)],
    ledge=[("slatetop", 512, 224, ledge_top), ("slateside", 480, 48, ledge_side), ("rust", 256, 32, ledge_rust),
           ("slatebottom", 256, 128, ledge_bottom)])
CARDS = dict(root=[("frond", 64, 256, lambda w, h: gg.draw_frond(w, h, 8653))],
             collar=[],
             basket=[("leafc", 48, 128, lambda w, h: gg.draw_leafcard(w, h, 8654))],
             curb=[],
             branch=[("oakleaf", 96, 128, lambda w, h: draw_oak(w, h, 8851))],
             ledge=[])
SIZES = dict(root=1024, collar=512, basket=512, curb=512, branch=512, ledge=1024)
PICS = {}


def make_pictures(kind):
    WORK.mkdir(parents=True, exist_ok=True)
    size = SIZES[kind]
    atlas = Atlas(size)
    for name, w, h, fn in OPAQUE[kind]:
        fn.flat = True
        atlas.chart(name, w, h, fn)
    atlas.pack()
    pic = np.clip(atlas.paint([]), 0, 1)
    kit.jpeg_bytes(pic, WORK / f"{kind}_main.jpg", size, 90)
    kit.jpeg_bytes(pic, WORK / f"{kind}_main_low.jpg", size // 2, 88)
    files = [f"{kind}_main.jpg", f"{kind}_main_low.jpg"]
    cards = None
    if CARDS[kind]:
        cards = env.CardAtlas(512)
        for name, w, h, fn in CARDS[kind]:
            cards.chart(name, w, h, fn)
        cards.pack()
        img = cards.paint_rgba()
        env.save_png(img, WORK / f"{kind}_cards.png", cards.size)
        env.save_png(img, WORK / f"{kind}_cards_low.png", cards.size // 2)
        files += [f"{kind}_cards.png", f"{kind}_cards_low.png"]
    PICS[kind] = dict(atlas=atlas, cards=cards)
    for f in files:
        print(f"PICTURE {f} {(WORK / f).stat().st_size // 1024} KB")


NAMES = dict(root=dict(main="ButtressRoot_Bark", card="ButtressRoot_Fern"),
             collar=dict(main="PillarCollar_Stone"),
             basket=dict(main="BerryBasket_Main", card="BerryBasket_Leaf"),
             curb=dict(main="PlazaCurb_Sandstone"),
             branch=dict(main="OakBranch_Bark", card="OakBranch_Leaf"),
             ledge=dict(main="ThinLedge_Shale"))


def write(B, kind, path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    imgs, mats = {}, {}
    root = bpy.data.objects.new(B.name, None)
    bpy.context.scene.collection.objects.link(root)
    sfx = "_low" if low() else ""
    for (node, mat), part in B.parts.items():
        if not part.f:
            continue
        if mat == "card":
            ipath, atlas = WORK / f"{kind}_cards{sfx}.png", PICS[kind]["cards"]
        else:
            ipath, atlas = WORK / f"{kind}_main{sfx}.jpg", PICS[kind]["atlas"]
        if ipath not in imgs:
            imgs[ipath] = bpy.data.images.load(str(ipath))
        if mat not in mats:
            m = env.material(NAMES[kind][mat], imgs[ipath], "glow" if mat == "glow" else ("card" if mat == "card" else "main"))
            if mat == "glow":
                m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 1.1
                m.use_backface_culling = False
            if kind == "collar":
                m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .7
            mats[mat] = m
        cl.mesh_object(f"{B.name}_{node}", part, atlas, mats[mat], root, B.normals.get((node, mat)), (node, mat) in B.smooth)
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
    ex["size"] = [round(float(x), 2) for x in (allp.max(0) - allp.min(0))]
    ex["triangles"] = B.triangles()
    if B.cols:
        ex["collision"] = "nodes named COL_* are boxes to collide with; hide them"
    for k, v in ex.items():
        root[k] = v
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_yup=True, export_extras=True, export_apply=False,
                              export_image_format="AUTO", export_animations=False, export_materials="EXPORT", export_texcoords=True,
                              export_normals=True)
    return B.triangles(), ex["size"], allp.min(0), allp.max(0)


PROPS = dict(root=(buttress_root, "buttress-root"), collar=(pillar_collar, "pillar-collar"),
             basket=(berry_basket, "berry-basket"), curb=(plaza_curb, "plaza-curb"), branch=(bounty_branch, "bounty-branch"),
             ledge=(thin_ledge, "thin-ledge"))


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for kind in (argv or list(PROPS)):
        fn, stem_ = PROPS[kind]
        make_pictures(kind)
        for lo_ in (False, True):
            LOWK["on"] = lo_
            kit.LOD["k"] = .55 if lo_ else 1.0
            B = fn()
            path = OUT / f"{stem_}{'_low' if lo_ else ''}.glb"
            tris, size, lo, hi = write(B, kind, path)
            nbytes = path.stat().st_size
            print(f"PROP {path.name:26s} {tris:5d} tris  {nbytes // 1024} KB  size {size}  y {lo[1]:.3f}..{hi[1]:.3f}")
            if tris > (LIMIT["low"] if lo_ else LIMIT["fine"]) or nbytes > LIMIT["bytes"]:
                raise RuntimeError(f"over the limit: {path.name} {tris} triangles, {nbytes} bytes")


if __name__ == "__main__":
    main()
