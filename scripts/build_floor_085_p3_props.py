"""Floor 85 near props, second set, after the approved 2D sheets:
  hall-candle     首領圓廳 · 潮石三燭臺     0.48 x 0.42 x 0.48 m
  shroud-leaves   霧林道 · 路肩落葉堆       0.78 x 0.19 x 0.56 m
  street-lantern  尼德拉特 · 屋簷菱窗吊燈   0.34 x 0.72 x 0.34 m
  sluice-winch    水閘機關房 · 鐵鏈絞盤     1.32 x 1.10 x 0.86 m

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_085_p3_props.py [-- candle leaves lantern winch]

Out ($FLOOR085_MODEL_DIR, default <tmp>/floor-085-models): <name>.glb and <name>_low.glb, one root node each; glTF axes, y up, metres, the front looks
along +z. Built with the parts and picture tools of the P2 props (build_floor_085_p2_props.py).
  HallCandle: origin in the middle of the octagonal basalt foot on the floor. Materials HallCandle_Main (stone, brass, wax),
    HallCandle_Flame (the three flames, emissive, no light of their own).
  ShroudLeaves: origin in the middle of the heap on the ground (the lowest layer 0.02 under it). Materials ShroudLeaves_Litter
    (the litter under the cards, the cone, the twig), ShroudLeaves_Leaf (cut-out cards, two sided). No collision.
  StreetLantern: origin at the top of the hook (fix it under the eave beam), everything hangs below to -0.72. Materials
    StreetLantern_Iron (hook, chain, cap, frame, brass foot), StreetLantern_Glass (the four panes, emissive).
  SluiceWinch: origin in the middle of the stone base on the floor; the hand wheel on the right (+x), the chain hangs to the
    front (+z). Materials SluiceWinch_Main (one picture; the chain wound on the drum is painted), SluiceWinch_Chain (low only:
    the hanging chain as cut-out cards). P_axle marks the shared axle of drum and wheel, P_pawl the ratchet pawl's pivot.
"""
import math
import os
import sys
import tempfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build_floor_085_p2_props as P  # noqa: E402
import build_floor_085_grotto_gate as gg  # noqa: E402
import floor_085_kit as kit  # noqa: E402
from build_floor_085_buildings import tn  # noqa: E402
from build_floor_085_env import Canvas, leaf, line, unit  # noqa: E402
from build_floor_085_p2_props import hash01, quad  # noqa: E402
from floor_085_kit import hexc, mix, smooth  # noqa: E402

OUT = Path(os.environ.get("FLOOR085_MODEL_DIR") or Path(tempfile.gettempdir()) / "floor-085-models")
P.WORK = OUT / "work" / "p3-props"
UP = P.UP
TAU = P.TAU
lod = P.lod
low = P.low
LIMIT = dict(fine=1600, low=450, bytes=300 * 1024)
X3, Y3, Z3 = np.eye(3)


def axes_x():
    """Lathe axes whose up runs along +x (columns: local x, up, z; right handed)."""
    return np.c_[[0, 1.0, 0], [1.0, 0, 0], [0, 0, -1.0]]


def obox(B, c, ax, half, chart, faces="xXyYzZ", node="Main", mat="main"):
    """A box round centre c with the unit axes ax (3 columns) and half sizes; each face takes the whole chart."""
    c, ax, half = np.asarray(c, float), np.asarray(ax, float), np.asarray(half, float)
    e = [ax[:, i] * half[i] for i in range(3)]
    corner = lambda sx, sy, sz: c + sx * e[0] + sy * e[1] + sz * e[2]  # noqa: E731
    uv = [(0, 1), (1, 1), (1, 0), (0, 0)]
    quads = dict(x=([corner(-1, -1, -1), corner(-1, -1, 1), corner(-1, 1, 1), corner(-1, 1, -1)], -ax[:, 0]),
                 X=([corner(1, -1, 1), corner(1, -1, -1), corner(1, 1, -1), corner(1, 1, 1)], ax[:, 0]),
                 y=([corner(-1, -1, -1), corner(1, -1, -1), corner(1, -1, 1), corner(-1, -1, 1)], -ax[:, 1]),
                 Y=([corner(-1, 1, 1), corner(1, 1, 1), corner(1, 1, -1), corner(-1, 1, -1)], ax[:, 1]),
                 z=([corner(1, -1, -1), corner(-1, -1, -1), corner(-1, 1, -1), corner(1, 1, -1)], -ax[:, 2]),
                 Z=([corner(-1, -1, 1), corner(1, -1, 1), corner(1, 1, 1), corner(-1, 1, 1)], ax[:, 2]))
    for k in faces:
        pts, want = quads[k]
        quad(B, pts, want, uv, chart, node, mat)


def box(B, lo, hi, chart, faces="xXyYzZ", node="Main", mat="main"):
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    obox(B, (lo + hi) / 2, np.eye(3), (hi - lo) / 2, chart, faces, node, mat)


def beam(B, a, b, side, w_side, w_other, chart, faces="xXyYzZ", node="Main", mat="main"):
    """A square bar from a to b; `side` is the direction its w_side width lies along."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = unit(b - a)
    s = unit(np.asarray(side, float) - d * (np.asarray(side, float) @ d))
    o = np.cross(s, d)
    obox(B, (a + b) / 2, np.c_[s, d, o], (w_side / 2, np.linalg.norm(b - a) / 2, w_other / 2), chart, faces, node, mat)


def rivet(B, at, out, r, chart, node="Main", mat="main"):
    """A round rivet head on a surface facing `out`."""
    ax = P.axes_for(unit(out))
    B.add(kit.lathe("Rivet", [(0, r * .7), (r * .75, r * .45), (r, 0)], 4 if r > .012 else lod(5, 4), chart, centre=at, axes=ax), node, mat, smooth_=True)


# =====================================================================
# hall candle
# =====================================================================

FOOT_R, FOOT_H, TRAY_R = .24, .15, .18          # the foot across its flats, its height; the tray's rim radius


def candle(B, x, z, r, top, seed, rng):
    """A pillar candle from the tray floor to `top`: a melted crater rim, wax runs bulging down the side, a foot of wax
    pooling on the tray, a wick and an emissive flame."""
    y0 = FOOT_H + .012
    H = top - y0
    prof = [(.0, top - .014), (.55, top - .01), (.92, top + .002), (1.06, top - .006), (1.08, top - .03), (1.0, top - .06),
            (1.0, y0 + H * .45), (1.04, y0 + H * .2), (1.1, y0 + .012), (1.32, y0)]
    if low():
        prof = [prof[0], prof[2], prof[4], prof[6], prof[8], prof[9]]
    prof = [(k * r, h) for k, h in prof]
    phase = rng.uniform(0, TAU)
    n_rows = len(prof)

    def drips(th, i):                                    # runs of wax: bulges on some sides, longer the lower the row
        k = i / (n_rows - 1)
        run = np.maximum(0, np.sin(5 * th + phase)) ** 3 + .6 * np.maximum(0, np.sin(3 * th + 2 * phase)) ** 4
        return 1 + .13 * run * smooth(.05, .25, k) * (1 - smooth(.75, 1.0, k)) + .05 * run * (k < .2)
    B.add(kit.lathe("Candle", prof, lod(12, 7), "wax", centre=(x, 0, z), shape=drips), "Main", "main", smooth_=True)
    # 3-5 runs of wax hanging from the rim down the side, each ending in a drop
    n_runs = lod(4 if r > .06 else 3, 2 if r > .06 else 1)
    for k in range(n_runs):
        th = phase + k * TAU / n_runs + rng.uniform(-.4, .4)
        out = np.array([math.cos(th), 0, -math.sin(th)])
        L = H * rng.uniform(.3, .75)
        c = np.array([x, 0, z])
        path = np.array([c + out * r * 1.04 + UP * (top - .006), c + out * r * 1.07 + UP * (top - .006 - L * .45),
                         c + out * r * 1.06 + UP * (top - .006 - L * .85), c + out * r * 1.04 + UP * (top - .006 - L)])
        rad = np.array([.0075, .0065, .008, .0055]) * (r / .065) ** .5
        if low():
            path, rad = path[[0, 3]], rad[[0, 2]]
        B.add(kit.tube("Run", path, rad, lod(4, 3), "waxrun", caps=(False, True)),
              "Main", "main", smooth_=True)
    wick = np.array([[x, top - .012, z], [x + .002, top + .012, z]])
    if not low():
        B.add(kit.tube("Wick", wick, .0035, 3, "wick", caps=(False, True)), "Main", "main")
    s = .85 + .3 * (r / .065)                            # the tall candle has the larger flame
    flame = [(.0, .05), (.12, .04), (.3, .026), (.38, .014), (.28, .004), (.0, .0)]
    if low():
        flame = [flame[0], flame[2], flame[3], flame[5]]
    flame = [(k * .042 * s, h * s * 1.1) for k, h in flame]
    B.add(kit.lathe("Flame", flame, lod(6, 4), "flame", centre=(x, top + .006, z)), "Flame", "glow", smooth_=True)


def hall_candle():
    B = P.EB("HallCandle", "prop")
    rng = np.random.default_rng(8901)
    # the octagonal basalt foot, its edges chamfered, flats to the front; cut-stone shading
    corner = FOOT_R / math.cos(math.pi / 8)
    prof = [(.0, FOOT_H), (.84, FOOT_H), (1.0, FOOT_H - .032), (1.0, .028), (.93, .0), (.0, .0)]
    if low():
        prof = [prof[0], prof[1], prof[2], prof[3], prof[5]]
    rot = np.array([[math.cos(math.pi / 8), 0, -math.sin(math.pi / 8)], [0, 1, 0], [math.sin(math.pi / 8), 0, math.cos(math.pi / 8)]])
    foot = kit.lathe("Foot", [(k * corner, h) for k, h in prof], 8, "basalt", axes=rot)
    B.add(kit.facet(foot), "Main", "main")
    # the brass tray: an engraved wall with a rolled lip, the floor inside
    wall = [(TRAY_R - .006, FOOT_H + .042), (TRAY_R + .004, FOOT_H + .046), (TRAY_R + .01, FOOT_H + .04), (TRAY_R + .006, FOOT_H + .002),
            (TRAY_R - .004, FOOT_H - .001)]
    B.add(kit.lathe("Tray", wall, lod(24, 10), "brasswave", u=[0, .1, .2, .95, 1.0]), "Main", "main", smooth_=True)
    floor_ = kit.lathe("TrayIn", [(TRAY_R - .006, FOOT_H + .042), (TRAY_R - .014, FOOT_H + .012), (.0, FOOT_H + .012)], lod(24, 10), "brassfloor")
    floor_.flip()
    B.add(floor_, "Main", "main", smooth_=True)
    # three candles: the tall one behind, two short ones in front
    candle(B, .0, -.05, .065, .36, 0, rng)
    candle(B, -.085, .055, .058, .245, 1, rng)
    candle(B, .085, .055, .056, .235, 2, rng)
    # a run of wax over the tray lip at the front left and down the stone
    if not low():
        run = np.array([[-.1, FOOT_H + .016, .1], [-.108, FOOT_H + .022, .13], [-.112, FOOT_H + .05, .148], [-.114, FOOT_H + .044, .158],
                        [-.115, FOOT_H + .02, .162], [-.115, FOOT_H + .004, .163]])
        B.add(kit.tube("Run", run, np.array([.012, .011, .01, .01, .011, .009]), 5, "waxrun", caps=(False, True)), "Main", "main",
              smooth_=True)
    B.points.update(P_flame_back=np.array([0, .405, -.05]), P_flame_left=np.array([-.085, .28, .055]),
                    P_flame_right=np.array([.085, .27, .055]))
    B.extras.update(note="three candles on a brass tray on an octagonal basalt foot (0.48 across, 0.15 high, tray 0.36): 2 sets only, at "
                         "the feet of the back-lit pillars of the outer ring; keep off the red warning rings and the crystal lamp "
                         "stands. The flames are emissive (HallCandle_Flame), no point light; P_flame_* mark them for a halo sprite. "
                         "Hidden at range")
    return B


# =====================================================================
# shroud leaves
# =====================================================================

HEAP_RX, HEAP_RZ, HEAP_H = .35, .245, .085


def heap_y(x, z):
    q = (x / HEAP_RX) ** 2 + (z / HEAP_RZ) ** 2
    return -.02 + (HEAP_H + .02) * max(0.0, 1 - q) ** .8


def shroud_leaves():
    B = P.EB("ShroudLeaves", "prop")
    rng = np.random.default_rng(8911)
    # the litter mound, painted from above; its edge 0.02 under the ground
    mound = [(.0, heap_y(0, 0)), (.35, heap_y(.35 * HEAP_RX, 0)), (.65, heap_y(.65 * HEAP_RX, 0)), (.88, heap_y(.88 * HEAP_RX, 0)),
             (1.0, -.02)]
    if low():
        mound = [mound[0], mound[2], mound[4]]
    ax = np.diag([HEAP_RX, 1, HEAP_RZ])
    part = kit.lathe("Mound", mound, lod(22, 12), "litter", axes=ax,
                     shape=lambda th, i: 1 + .06 * np.sin(5 * th + 1.3) + .04 * np.sin(9 * th))
    part.uv = [np.array([(part.p[i][0] / (2.2 * HEAP_RX) + .5, part.p[i][2] / (2.2 * HEAP_RZ) + .5) for i in f]) for f in part.f]
    B.add(part, "Main", "main", smooth_=True)
    # the top layers of leaves: lying on the mound, the upper ones curling up at the tip
    n = lod(44, 16)
    spots = []
    while len(spots) < n:
        x, z = rng.uniform(-1, 1, 2)
        if x * x + z * z < .78:
            spots.append((x * HEAP_RX, z * HEAP_RZ))
    spots.sort(key=lambda s: -((s[0] / HEAP_RX) ** 2 + (s[1] / HEAP_RZ) ** 2))      # the outer ones first, the crown on top
    for i, (x, z) in enumerate(spots):
        a = rng.uniform(0, TAU)
        d = np.array([math.cos(a), 0, math.sin(a)])
        side = np.cross(UP, d)
        tilt = rng.uniform(-.25, .25)
        up_ = unit(d + UP * (.15 + .35 * (1 - (x / HEAP_RX) ** 2 - (z / HEAP_RZ) ** 2)) * rng.uniform(.2, 1))
        L = rng.uniform(.11, .15)
        base = np.array([x, heap_y(x, z) + .004 + .01 * i / n, z]) - d * L * .45
        curl = UP * rng.uniform(.004, .03) * (1.0 if i > n * .5 else .3)
        normal = unit(UP + side * tilt)
        gg.card(B, base, unit(side + UP * tilt), up_, L * .5, L, ("leaf_a", "leaf_b", "leaf_c")[i % 3], bend=curl, segs=lod(2, 1),
                normal=normal, node="Leaves", mat="card")
    # pine needles strewn across, sticking out past the leaves at the edge
    for i in range(lod(22, 6)):
        a = rng.uniform(0, TAU)
        r = rng.uniform(.3, 1.0)
        x, z = math.cos(a) * r * HEAP_RX, math.sin(a) * r * HEAP_RZ
        b = rng.uniform(0, TAU)
        d = np.array([math.cos(b), 0, math.sin(b)])
        base = np.array([x, heap_y(x, z) + .006, z]) - d * .07
        gg.card(B, base, np.cross(UP, d), d, .08, .17, "needles", normal=UP, node="Leaves", mat="card")
    # moss tufts round the foot
    for i in range(lod(20, 8)):
        a = i / lod(20, 8) * TAU + rng.uniform(-.15, .15)
        foot = np.array([math.cos(a) * HEAP_RX * .86, -.004, math.sin(a) * HEAP_RZ * .86])
        out = np.array([math.cos(a), 0, math.sin(a)])
        gg.card(B, foot, np.cross(UP, out), unit(UP * .35 + out), .13, .075, "moss", normal=unit(UP + out * .3), node="Leaves",
                mat="card")
    # the pine cone on the left, lying on its side, half sunk in the litter
    ax = np.c_[[0, 1.0, 0], unit([1.0, -.15, .35]), np.cross([0, 1.0, 0], unit([1.0, -.15, .35]))]
    cone = kit.lump("Cone", (-.27, .028, .07), (.034, .052, .034), lod(8, 5), lod(7, 4), "cone", axes=ax,
                    wobble=lambda th, i: 1 + .08 * np.sin(6 * th + i * 2.1))
    B.add(cone, "Main", "main", smooth_=True)
    # the broken twig on the right, rising out of the heap, with a fork and a snapped end
    twig = [np.array(p) for p in ((.13, .02, .12), (.22, .08, .06), (.30, .15, .0), (.34, .19, -.03))]
    B.add(kit.tube("Twig", kit.spline(twig, n=lod(6, 3)), np.linspace(.011, .007, lod(6, 3)), lod(5, 3), "twig", caps=(True, True)),
          "Main", "main", smooth_=True)
    fork = [np.array(p) for p in ((.24, .095, .05), (.29, .115, .09), (.33, .14, .11))]
    B.add(kit.tube("Fork", np.array(fork), np.array([.007, .006, .005]), lod(4, 3), "twig", caps=(False, True)), "Main", "main",
          smooth_=True)
    if not low():
        stub = [np.array(p) for p in ((.27, .125, .02), (.285, .16, .035))]
        B.add(kit.tube("Stub", np.array(stub), np.array([.005, .004]), 3, "twig", caps=(False, True)), "Main", "main")
    B.extras.update(note="wet fallen leaves on pine needles and moss, a pine cone (0.10) on the left, a broken twig on the right: 1-2 heaps "
                         "every 8 m of the path shoulder, staggered, hugging the outer side of the buttress roots; keep off the blue "
                         "flowers and the middle of the path. The lowest layer is 0.02 under the ground. Uses the ground's shadow, "
                         "no collision")
    return B


# =====================================================================
# street lantern
# =====================================================================

BODY_HALF, BODY_TOP, BODY_BOT = .135, -.305, -.60


def link(B, centre, along, flat, half_len, half_w, r, chart, rows=8, around=4, node="Main", mat="main"):
    """One oval chain link round `centre`, long along `along`, lying in the plane of `along` and `flat`."""
    ts = np.linspace(0, TAU, rows + 1)
    path = np.array([centre + along * math.cos(t) * half_len + flat * math.sin(t) * half_w for t in ts])
    nrm = unit(np.cross(along, flat))
    B.add(kit.tube("Link", path, r, around, chart, up=nrm, caps=(False, False), repeat=.06), node, mat, smooth_=True)


def street_lantern():
    B = P.EB("StreetLantern", "prop")
    # the hook: an upturned J under the beam
    hook = kit.spline([np.array(p) for p in ((0, -.058, 0), (0, -.02, 0), (0, .0, .008), (0, -.004, .026), (0, -.02, .03))], n=lod(8, 4))
    B.add(kit.tube("Hook", hook, .008, lod(5, 4), "iron", caps=(True, True), repeat=.08), "Main", "main", smooth_=True)
    # the short chain: two links turned a quarter to each other, and the eye on the cap
    link(B, np.array([0, -.082, 0]), Y3, X3, .03, .018, .0065, "iron", rows=lod(8, 6), around=lod(4, 3))
    link(B, np.array([0, -.128, 0]), Y3, Z3, .03, .018, .0065, "iron", rows=lod(8, 6), around=lod(4, 3))
    link(B, np.array([0, -.168, 0]), Y3, X3, .02, .018, .007, "iron", rows=lod(8, 6), around=lod(4, 3))
    # the cap: a red-lacquered pyramid on an eave band
    top_h, eave = .022, .17
    cnr = [(-1, 1), (1, 1), (1, -1), (-1, -1)]
    apex_y, eave_y = -.185, -.29
    for i in range(4):
        j = (i + 1) % 4
        (ax_, az), (bx, bz) = cnr[i], cnr[j]
        pts = [np.array([ax_ * eave, eave_y, az * eave]), np.array([bx * eave, eave_y, bz * eave]),
               np.array([bx * top_h, apex_y, bz * top_h]), np.array([ax_ * top_h, apex_y, az * top_h])]
        out = unit(np.array([(ax_ + bx) / 2, .9, (az + bz) / 2]))
        quad(B, pts, out, [(0, 1), (1, 1), (.56, 0), (.44, 0)], "capface")
    box(B, (-top_h, apex_y, -top_h), (top_h, apex_y + .008, top_h), "iron", faces="xXzZY")
    box(B, (-eave, eave_y - .016, -eave), (eave, eave_y, eave), "capedge", faces="xXzZy")
    # the body: rails top and bottom, a post at each corner, a pane in each side
    h, t = BODY_HALF, .024
    box(B, (-h, BODY_TOP - .026, -h), (h, BODY_TOP, h), "frame", faces="xXzZ")
    box(B, (-h, BODY_BOT, -h), (h, BODY_BOT + .026, h), "frame", faces="xXzZy")
    for sx, sz in cnr:
        x0, z0 = sx * (h - t / 2), sz * (h - t / 2)
        box(B, (x0 - t / 2, BODY_BOT + .026, z0 - t / 2), (x0 + t / 2, BODY_TOP - .026, z0 + t / 2), "post",
            faces=("X" if sx > 0 else "x") + ("Z" if sz > 0 else "z"))
    gy0, gy1, g, inset = BODY_BOT + .026, BODY_TOP - .026, h - t, h - .008
    for nrm in (X3, -X3, Z3, -Z3):
        side = np.cross(UP, nrm)
        pts = [nrm * inset - side * g + UP * gy0, nrm * inset + side * g + UP * gy0, nrm * inset + side * g + UP * gy1,
               nrm * inset - side * g + UP * gy1]
        quad(B, pts, nrm, [(0, 1), (1, 1), (1, 0), (0, 0)], "glass", node="Glass", mat="glow")
    # rivets at the frame corners and round the eave
    if not low():
        for sx, sz in cnr:
            for y in (BODY_TOP - .013, BODY_BOT + .013):
                for nrm in (np.array([sx, 0, 0]), np.array([0, 0, sz])):
                    side = np.cross(UP, nrm)
                    at = np.array([sx * (h - t / 2), y, sz * (h - t / 2)])
                    at = at - nrm * (at @ nrm) + nrm * h
                    rivet(B, at, nrm, .011, "rivet")
            for nrm in (np.array([sx, 0, 0]), np.array([0, 0, sz])):
                at = np.array([sx * (eave - .012), eave_y - .008, sz * (eave - .012)])
                at = at - nrm * (at @ nrm) + nrm * eave
                rivet(B, at, nrm, .012, "rivet")
    # the bottom plate and the brass finial
    for i in range(4):
        j = (i + 1) % 4
        (ax_, az), (bx, bz) = cnr[i], cnr[j]
        pts = [np.array([ax_ * .07, BODY_BOT - .018, az * .07]), np.array([bx * .07, BODY_BOT - .018, bz * .07]),
               np.array([bx * h, BODY_BOT, bz * h]), np.array([ax_ * h, BODY_BOT, az * h])]
        quad(B, pts, unit(np.array([(ax_ + bx) / 2, -1.2, (az + bz) / 2])), [(0, 1), (1, 1), (1, 0), (0, 0)], "frame")
    fin = [(.052, BODY_BOT - .018), (.04, BODY_BOT - .028), (.018, BODY_BOT - .04), (.03, BODY_BOT - .05), (.018, BODY_BOT - .06),
           (.036, BODY_BOT - .072), (.042, BODY_BOT - .088), (.034, BODY_BOT - .102), (.012, BODY_BOT - .11), (.008, BODY_BOT - .12),
           (.0, BODY_BOT - .12)]
    if low():
        fin = [fin[0], fin[2], fin[3], fin[4], fin[6], fin[8], fin[10]]
    B.add(kit.lathe("Finial", fin, lod(10, 6), "brass"), "Main", "main", smooth_=True)
    B.points["P_glow"] = np.array([0, (BODY_TOP + BODY_BOT) / 2, 0])
    B.extras.update(note="square eave lantern, 0.34 across the cap, 0.27 body, 0.72 from the hook to the finial. The origin is the top of "
                         "the hook: fix it under the eave beam, the lantern bottom at least 2.40 above the street. One eave corner every "
                         "two shops, clear of the signboards. The glass (StreetLantern_Glass) is emissive: brighten it at night only, "
                         "no dynamic shadow; P_glow is the middle of the body for a halo. Hidden at range")
    return B


# =====================================================================
# sluice winch
# =====================================================================

BASE_X, BASE_Z, BASE_H = .58, .37, .26
AXLE_Y = .80
BRACKET_X = .42
WHEEL_X, WHEEL_R = .58, .22


def chain_path():
    keys = [(0, AXLE_Y - .02, .232), (0, .48, .236), (0, .30, .238), (0, .272, .30), (0, .262, .372), (0, .18, .392),
            (0, .05, .398), (0, .015, .43), (.01, .012, .47)]
    return kit.spline([np.array(k) for k in keys], step=.01)


def sluice_winch():
    B = P.EB("SluiceWinch", "prop")
    rng = np.random.default_rng(8931)
    # the stone base: two courses of blocks, the top edge chamfered
    c = .025
    lo = [np.array([sx * BASE_X, 0, sz * BASE_Z]) for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    mid = [q + UP * (BASE_H - c) for q in lo]
    top = [np.array([q[0] - np.sign(q[0]) * c, BASE_H, q[2] - np.sign(q[2]) * c]) for q in lo]
    for i in range(4):
        j = (i + 1) % 4
        outw = unit((lo[i] + lo[j]) * np.array([1, 0, 1]))
        chart = "stonelong" if i % 2 == 0 else "stoneshort"
        quad(B, [lo[i], lo[j], mid[j], mid[i]], outw, [(0, 1), (1, 1), (1, .1), (0, .1)], chart)
        quad(B, [mid[i], mid[j], top[j], top[i]], unit(outw + UP), [(0, .1), (1, .1), (1, 0), (0, 0)], chart)
    quad(B, top, UP, [(0, 1), (1, 1), (1, 0), (0, 0)], "stonetop")
    # the two forged brackets: a foot plate, two legs leaning in to the bearing block
    for s in (-1, 1):
        x0 = s * BRACKET_X
        box(B, (x0 - .07, BASE_H, -.25), (x0 + .07, BASE_H + .035, .25), "iron", faces="xXzZY")
        for sz in (-1, 1):
            beam(B, (x0, BASE_H + .03, sz * .19), (x0, AXLE_Y - .05, sz * .045), X3, .095, .055, "ironleg", faces="xXzZ")
        box(B, (x0 - .05, AXLE_Y - .07, -.085), (x0 + .05, AXLE_Y + .075, .085), "bearing")
        # the side plate: a triangle between the legs with a triangular opening (a whole plate in the low model)
        O = [np.array([0, BASE_H + .035, -.19]), np.array([0, BASE_H + .035, .19]), np.array([0, AXLE_Y - .07, .0])]
        cen = sum(O) / 3 + UP * .02
        I = [cen + (q - cen) * .48 for q in O]
        for side in (-1, 1):
            xs = X3 * (x0 + side * .016)
            if low():
                quad(B, [q + xs for q in O], side * X3, [(0, 1), (1, 1), (.5, 0)], "ironplate")
                continue
            for i in range(3):
                j = (i + 1) % 3
                quad(B, [O[i] + xs, O[j] + xs, I[j] + xs, I[i] + xs], side * X3, [(0, 1), (1, 1), (.75, .5), (.25, .5)], "ironplate")
        if not low():
            for i in range(3):
                j = (i + 1) % 3
                inward = unit(cen - (I[i] + I[j]) / 2)
                quad(B, [I[i] + X3 * (x0 - .016), I[j] + X3 * (x0 - .016), I[j] + X3 * (x0 + .016), I[i] + X3 * (x0 + .016)], inward,
                     [(0, 0), (1, 0), (1, .1), (0, .1)], "ironplate")
        if not low():
            for sz in (-1, 1):
                for sx in (-1, 1):
                    rivet(B, np.array([x0 + sx * .045, BASE_H + .035, sz * .21]), UP, .014, "bolt")
    # the axle through both brackets to the wheel
    axle = np.array([[-BRACKET_X - .07, AXLE_Y, 0], [WHEEL_X + .03, AXLE_Y, 0]])
    B.add(kit.tube("Axle", axle, .03, lod(8, 4), "ironleg", up=UP, caps=(True, True)), "Main", "main", smooth_=True)
    # the drum: oak ends, the chain-wound middle a little fuller (the windings are painted on)
    prof = [(.19, .275), (.224, .2), (.232, .0), (.224, -.2), (.19, -.275)]
    place = [0, .16, .5, .84, 1.0]
    if low():
        prof, place = [prof[i] for i in (0, 1, 3, 4)], [place[i] for i in (0, 1, 3, 4)]
    B.add(kit.lathe("Drum", prof, lod(16, 8), "drum", axes=axes_x(), centre=(0, AXLE_Y, 0), u=place), "Main", "main", smooth_=True)
    # iron flanges at the drum ends
    for s in (-1, 1):
        fl = [(.18, .022), (.272, .022), (.272, -.022), (.18, -.022)][: lod(4, 3)]
        B.add(kit.facet(kit.lathe("Flange", fl, lod(14, 8), "flange", axes=axes_x(), centre=(s * .29, AXLE_Y, 0))), "Main", "main")
    # the ratchet gear inside the right bracket, and its pawl
    gx = .335
    if not low():
        teeth = 13
        outline = []
        for k in range(teeth):
            a0 = k / teeth * TAU
            for da, r in ((0, .25), (.22, .25), (.32, .29), (.62, .29)):
                a = a0 + da * TAU / teeth
                outline.append([gx, AXLE_Y + math.sin(a) * r, math.cos(a) * r])
        B.add(kit.facet(kit.slab("Gear", np.array(outline), .03, "gear", up=X3)), "Main", "main")
    else:
        g = [(.0, .015), (.285, .015), (.285, -.015), (.0, -.015)]
        B.add(kit.facet(kit.lathe("Gear", g, 8, "gear", axes=axes_x(), centre=(gx, AXLE_Y, 0))), "Main", "main")
    pivot = np.array([gx + .03, AXLE_Y + .2, -.22])
    beam(B, (BRACKET_X, AXLE_Y + .06, -.07), pivot, X3, .03, .035, "ironleg")      # the arm carrying the pawl
    beam(B, pivot, (gx + .03, AXLE_Y + .278, -.05), Z3, .045, .028, "pawl")
    if not low():
        rivet(B, pivot + X3 * .018, X3, .016, "bolt")
    # the brass hand wheel: rim, six spokes, hub, and the wooden grip sticking out of the rim
    n = lod(18, 10)
    rim = np.array([[WHEEL_X, AXLE_Y + math.sin(a) * WHEEL_R, math.cos(a) * WHEEL_R] for a in np.linspace(0, TAU, n + 1)])
    B.add(kit.tube("Rim", rim, .02, lod(5, 3), "brass", up=X3, caps=(False, False), repeat=.25), "Main", "main", smooth_=True)
    for k in range(6):
        a = k / 6 * TAU + .3
        d = np.array([0, math.sin(a), math.cos(a)])
        sp = np.array([[WHEEL_X, AXLE_Y, 0] + d * .04, [WHEEL_X, AXLE_Y, 0] + d * (WHEEL_R - .01)])
        B.add(kit.tube("Spoke", sp, .012, lod(4, 3), "brass", caps=(False, False)), "Main", "main", smooth_=True)
    hub = [(.0, .03), (.042, .03), (.05, .0), (.042, -.03), (.0, -.03)]
    if not low():
        B.add(kit.lathe("Hub", hub, lod(6, 5), "brass", axes=axes_x(), centre=(WHEEL_X, AXLE_Y, 0)), "Main", "main", smooth_=True)
    gp = np.array([WHEEL_X, AXLE_Y, -WHEEL_R])
    B.add(kit.tube("Shaft", np.array([gp, gp + X3 * .06]), .011, lod(5, 3), "ironleg", caps=(False, False)), "Main", "main")
    grip = [(.0, .1), (.013, .098), (.021, .083), (.018, .04), (.022, .014), (.014, .0)]
    if low():
        grip = [grip[0], grip[2], grip[4], grip[5]]
    B.add(kit.lathe("Grip", grip, lod(6, 4), "grip", axes=axes_x(), centre=gp + X3 * .055), "Main", "main", smooth_=True)
    # the hanging chain: links down the front of the drum, over the base and onto the floor (cut-out cards in the low model)
    path = chain_path()
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    if not low():
        pitch = .074
        for k, s_ in enumerate(np.arange(.03, seg[-1] - .02, pitch)):
            i = min(np.searchsorted(seg, s_), len(path) - 2)
            at = path[i]
            T = unit(path[i + 1] - path[i])
            flat = X3 if k % 2 == 0 else unit(np.cross(T, X3))
            link(B, at, T, flat, .04, .024, .011, "chainlink", rows=6, around=3)
    else:
        pts = list(path[::10]) + [path[-1]]

        def tang(t):
            i = min(int(t * (len(pts) - 1)), len(pts) - 2)
            return unit(pts[i + 1] - pts[i])
        gg.strip(B, pts, [.042] * len(pts), lambda t: X3, "chaincard", lambda t: unit(np.cross(X3, tang(t))), node="Chain", mat="card")
        gg.strip(B, pts, [.042] * len(pts), lambda t: unit(np.cross(tang(t), X3)), "chaincard", lambda t: X3, node="Chain", mat="card")
    B.points.update(P_axle=np.array([0, AXLE_Y, 0]), P_pawl=pivot)
    B.extras.update(note="chain winch on a stone base (1.16 x 0.26): drum and brass hand wheel (0.48) on one axle (P_axle), the ratchet "
                         "pawl a part of its own (pivot P_pawl). One a sluice, against the side wall, the chain towards the water "
                         "channel; keep off the gold floor marks and the middle water way. The wound chain is painted, the hanging "
                         "chain keeps its outline. Collide with the box COL_ node")
    B.col((0, .55, 0), (1.16, 1.1, .74))   # the base and the frame; the wheel side stays open
    return B


# =====================================================================
# pictures
# =====================================================================

def basalt(seed, k=3.5):
    """Blue-black basalt (lathe: u down the profile, v round, k times longer): dark mottles, blue flecks, moss low down, broken
    wet streaks running down."""
    def fn(p, n, u, v):
        w = v * k
        out = mix(hexc("222C40"), hexc("3E5480"), smooth(.35, .7, tn(u, w, 5.0, seed)))
        out = mix(out, hexc("141822"), smooth(.55, .75, tn(u, w, 12.0, seed + 1)) * .75)
        out = mix(out, hexc("6A86C0"), smooth(.74, .84, tn(u, w, 26.0, seed + 2)) * .8)
        out = mix(out, hexc("4A5A26"), smooth(.6, .72, tn(u, w, 6.0, seed + 3)) * smooth(.55, .9, u) * .7)
        wet = smooth(.66, .72, tn(u * .5, w * 3.0, 4.0, seed + 4)) * (1 - smooth(.35, .6, tn(u, w, 2.5, seed + 5)))
        out = mix(out, hexc("D0E0F8"), wet * .6)
        return np.clip(out, 0, 1)
    return fn


def engraved_waves(x, y):
    """Engraved curling waves in a band (x along, one wave a unit; y 0..1 across): two wave lines, a curl at every crest,
    a row of dots above. Returns the groove mask and the lit lower lip of each groove."""
    f = x - np.floor(x)
    def lines(yy):
        y1 = .62 + .16 * np.sin(TAU * f)
        g = (np.abs(yy - y1) < .05) | (np.abs(yy - y1 - .2) < .04)
        r = np.hypot((f - .25) * 2.2, (yy - .32) * 1.4)
        g = g | ((np.abs(r - .2) < .045) & (yy < .5)) | ((np.abs(r - .1) < .04) & (f > .2))
        g = g | (np.hypot(((x * 2) % 1 - .5) * 2.0, (yy - .1) * 3) < .12)
        return g
    groove = lines(y)
    lip = lines(y - .06) & ~groove
    return groove.astype(float), lip.astype(float)


def brass_wave(p, n, v, u):
    """The tray wall (lathe: v down the wall, u round): old brass with a band of engraved curling waves and dots."""
    out = P.worn_gold(8941)(p, n, u, v) * .82
    band = smooth(.18, .24, v) * (1 - smooth(.9, .95, v))
    groove, lip = engraved_waves(u * 14, np.clip((v - .2) / .72, 0, 1))
    out = mix(out, hexc("2A1C08"), groove * band * .9)
    out = mix(out, hexc("FFE6A0"), lip * band * .55)
    out = mix(out, hexc("FFE8A0"), smooth(.0, .06, v) * (1 - smooth(.06, .12, v)) * .5)
    return np.clip(out, 0, 1)


def brass_floor(p, n, v, u):
    """The tray floor (lathe: v from the rim in to the middle): darker brass, a ring of engraved waves round the edge."""
    out = P.worn_gold(8942)(p, n, u, v) * .66
    out = mix(out, hexc("E8D8B0"), smooth(.6, .8, tn(u, v, 9.0, 8943)) * .2)
    band = smooth(.04, .1, v) * (1 - smooth(.42, .48, v))
    groove, lip = engraved_waves(u * 10, np.clip((v - .06) / .4, 0, 1))
    out = mix(out, hexc("2A1C08"), groove * band * .85)
    out = mix(out, hexc("F0D890"), lip * band * .45)
    return np.clip(out, 0, 1)


def wax(p, n, v, u):
    """Honey-cream wax (lathe: v from the crater down, u round): glossy runs of wax down the side with shadowed edges, warmer
    and lighter at the top where light comes through, a dirtier foot."""
    out = mix(hexc("C4A472"), hexc("DCC496"), smooth(.4, .7, tn(u, v, 6.0, 8944)))
    phase = np.sin(TAU * (u * 7 + .35 * tn(u, v, 3.0, 8945)))
    reach = .3 + .5 * tn(u * 3, np.full_like(u, .5), 4.0, 8946)
    run = smooth(.35, .75, phase) * (1 - smooth(reach - .1, reach, v))
    out = mix(out, hexc("ECDAB0"), run * .5)
    out = mix(out, hexc("A88A58"), smooth(.15, .0, np.abs(phase - .35)) * (1 - smooth(reach - .1, reach, v)) * .3)
    out = mix(out, hexc("FFD9A0"), smooth(.22, .0, v) * .45)
    out = mix(out, hexc("8A7250"), smooth(.85, 1.0, v) * .45)
    return np.clip(out, 0, 1)


def flame(p, n, v, u):
    """The flame (lathe: v from the tip down): an orange tip, a pale yellow body, white at the wick, a blue foot."""
    out = mix(hexc("FF9A30"), hexc("FFE890"), smooth(.05, .35, v))
    out = mix(out, hexc("FFFCE8"), smooth(.4, .65, v))
    out = mix(out, hexc("6A8AE0"), smooth(.82, .98, v) * .7)
    return np.clip(out, 0, 1)


def flat_colour(hexv, noise=0.0, seed=0):
    def fn(p, n, u, v):
        base = np.tile(hexc(hexv), (len(u), 1))
        return np.clip(base * (1 + noise * (tn(u, v, 8.0, seed) - .5))[:, None], 0, 1)
    return fn


def iron(seed, rust=.3, light="8A8C90"):
    """Hammered dark iron: dents as light and dark patches, worn light edges, a little rust."""
    def fn(p, n, u, v):
        out = mix(hexc("3A3A3E"), hexc("54545A"), smooth(.3, .7, tn(u, v, 9.0, seed)))
        dent = tn(u, v, 22.0, seed + 1)
        out = mix(out, hexc("26262A"), smooth(.6, .75, dent) * .6)
        out = mix(out, hexc(light), smooth(.78, .88, tn(u, v, 18.0, seed + 2)) * .5)
        edge = smooth(.08, .0, np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)))
        out = mix(out, hexc(light), edge * .45)
        out = mix(out, hexc("7A4A2A"), smooth(.62, .78, tn(u, v, 5.0, seed + 3)) * rust)
        return np.clip(out, 0, 1)
    return fn


def red_cap(p, n, u, v):
    """Terracotta-red lacquered iron, worn through to grey iron in a few patches, darker towards the edges."""
    out = mix(hexc("9A3424"), hexc("C25038"), smooth(.35, .7, tn(u, v, 3.0, 8951)))
    worn = smooth(.66, .72, tn(u, v, 4.0, 8952))
    out = mix(out, hexc("6E6864"), worn * .8)
    out = mix(out, hexc("E88A68"), smooth(.8, .9, tn(u, v, 12.0, 8953)) * .3)
    out = mix(out, hexc("4A1A12"), smooth(.08, .0, np.minimum(u, 1 - u)) * .5)
    return np.clip(out, 0, 1)


def glass(p, n, u, v):
    """Honey frosted glass with indigo leading: a diamond in the middle and a cross from its points to the frame."""
    out = mix(hexc("D89848"), hexc("F0C070"), smooth(.3, .8, tn(u, v, 10.0, 8954)))
    out = mix(out, hexc("FFE0A0"), smooth(.45, .0, np.hypot(u - .5, (v - .5) * .8)) * .5)
    dx, dy = np.abs(u - .5), np.abs(v - .5)
    w = .02
    lead = (np.abs(dx + dy - .27) < w * 1.3) | ((dx < w) & (dy > .27)) | ((dy < w) & (dx > .27))
    out = np.where(lead[:, None], hexc("2A3A6E"), out)
    out = mix(out, hexc("C89A50"), smooth(.06, .0, np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))) * .6)
    return np.clip(out, 0, 1)


def stone_blocks(cols, rows, seed):
    """Grey cut stone in courses: blocks with dark joints, wet pale patches, moss low down (v 1 at the foot)."""
    def fn(p, n, u, v):
        ry = v * rows
        r = np.floor(ry)
        bx = u * cols + .5 * (r % 2)
        cell = hash01(np.floor(bx) * 7.3 + r * 3.1, seed)
        out = mix(hexc("5A5C56"), hexc("86887E"), np.clip(cell * .6 + smooth(.4, .7, tn(u, v, 10.0, seed)) * .5, 0, 1))
        out = mix(out, hexc("C8CCC8"), smooth(.64, .72, tn(u, v, 7.0, seed + 1)) * .45)
        out = mix(out, hexc("5A7030"), smooth(.55, .7, tn(u, v, 9.0, seed + 2)) * smooth(.45, .9, v) * .8)
        fx = bx - np.floor(bx)
        joint = smooth(.07, .0, np.minimum(ry - r, 1 - (ry - r))) + smooth(.035, .0, np.minimum(fx, 1 - fx))
        out = mix(out, hexc("2E302C"), np.clip(joint, 0, 1) * .85)
        return np.clip(out, 0, 1)
    return fn


def drum(p, n, v, u):
    """The drum (lathe: v from the right end to the left, u round): oak staves at both ends, the middle wound with chain in
    rows running round it. In each row a flat link (an oval ring round a dark hole) and an edge-on link (a narrow bar over the
    join) take turns, turned 90 degrees to each other; dark iron, a light crown on the upper side of each bar, shadow
    underneath, near black between the links."""
    wood = mix(hexc("6A4424"), hexc("9A6A3A"), smooth(.3, .7, tn(u, v, 6.0, 8961)))
    stave = np.abs((u * 24) % 1 - .5)
    wood = mix(wood, hexc("2E1C0E"), smooth(.44, .5, stave) * .8)
    mid = smooth(.13, .16, v) * (1 - smooth(.84, .87, v))
    a = (v - .16) / .68 * 7
    row = np.floor(a)
    y = a - row - .5
    b = u * 20 + .5 * (row % 2)
    x1 = b - np.floor(b) - .5                               # across a flat link, its middle at the cell middle
    x2 = (b + .5) - np.floor(b + .5) - .5                   # across an edge-on link, over the join
    e = np.hypot(x1 / .62, y / .4)
    t = np.clip((e - .58) / .42, 0, 1)
    ring = (e > .58) & (e < 1.0)
    ring_round = np.sin(math.pi * t)
    ring_lit = np.where(y < 0, 1.0, .55)                     # the upper half of the ring catches the light
    bar = (np.abs(x2) < .5) & (np.abs(y) < .15)
    bar_round = np.cos(np.clip(y / .15, -1, 1) * math.pi / 2) * smooth(.5, .4, np.abs(x2))
    lit = np.where(bar, bar_round * np.where(y < 0, 1.0, .7), ring_round * ring_lit)
    metal = bar | ring
    chain = mix(hexc("1E1E22"), hexc("4A4A52"), np.clip(lit, 0, 1))
    chain = mix(chain, hexc("9EA2AA"), smooth(.78, .95, lit) * .6)
    chain = mix(chain, hexc("5A3420"), smooth(.58, .74, tn(u, v, 12.0, 8962)) * .45)
    edge_shadow = bar | (ring & (np.abs(x2) < .56) & (np.abs(y) < .22))
    chain = np.where((ring & ~bar & (np.abs(x2) < .56) & (np.abs(y) < .22))[:, None], chain * .45, chain)   # under the bars
    under = np.tile(hexc("100E0C"), (len(u), 1))
    out = mix(wood, np.where(metal[:, None], chain, under), mid)
    del edge_shadow
    return np.clip(out, 0, 1)


def flange(p, n, v, u):
    out = iron(8963)(p, n, u, v)
    riv = smooth(.12, .06, np.hypot(((u * 12) % 1) - .5, (v - .25) * 3))
    out = mix(out, hexc("9A9A9E"), riv * .8)
    return np.clip(out, 0, 1)


def grip_wood(p, n, v, u):
    out = mix(hexc("5A3018"), hexc("8A5030"), smooth(.3, .7, tn(u, v, 8.0, 8964)))
    out = mix(out, hexc("C88A60"), smooth(.5, .0, np.abs(u - .25)) * .35)
    return np.clip(out, 0, 1)


def chain_tube(p, n, u, v):
    out = mix(hexc("26262C"), hexc("46464E"), smooth(.3, .7, tn(u, v, 10.0, 8965)))
    out = mix(out, hexc("9EA2AA"), smooth(.18, .0, np.abs(v - .2)) * .55)       # the worn silver crown
    out = mix(out, hexc("141418"), smooth(.2, .0, np.abs(v - .7)) * .5)        # the shadowed underside
    out = mix(out, hexc("7A4426"), smooth(.6, .75, tn(u, v, 7.0, 8966)) * .5)
    return np.clip(out, 0, 1)


def draw_chain(w, h, seed):
    """The hanging chain for the low model (v along it): oval links in a row, flat and edge-on in turn."""
    cv = Canvas(w, h)
    n = 8
    Y, X = np.mgrid[0:h, 0:w]
    for k in range(n):
        cy = (k + .5) / n * h
        if k % 2 == 0:
            ring = np.hypot((X + .5 - w / 2) / (w * .45), (Y + .5 - cy) / (h / n * .75))
            m = (ring < 1) & (ring > .55)
            cv.rgb[m] = mix(hexc("6A6C72"), hexc("2E2E34"), np.clip(ring[m] - .55, 0, 1) * 2)
            cv.a[m] = 1
        else:
            line(cv, [(w / 2, cy - h / n * .8, w * .13), (w / 2, cy + h / n * .8, w * .13)], hexc("5A5C62"))
    return cv.bleed()


def litter_picture():
    """The litter seen from above for the mound: dark moss at the edge, rust-brown needles, ochre leaves with mid ribs."""
    S = 256
    cv = Canvas(S, S, bg=hexc("4A3A22"), alpha=1.0)
    rng = np.random.default_rng(8971)
    Y, X = np.mgrid[0:S, 0:S]
    r = np.hypot((X - S / 2) / (S / 2), (Y - S / 2) / (S / 2))
    moss = smooth(.62, .9, r + .15 * (tn((X / S).ravel(), (Y / S).ravel(), 6.0, 8972).reshape(S, S) - .5))
    cv.rgb[:] = mix(cv.rgb, hexc("4E6A22"), moss * .9)
    cv.rgb[:] = mix(cv.rgb, hexc("8AA040"), (moss * smooth(.6, .8, tn((X / S).ravel(), (Y / S).ravel(), 20.0, 8973).reshape(S, S))) * .6)
    for _ in range(140):
        x, y = rng.uniform(0, S, 2)
        a = rng.uniform(0, TAU)
        L = rng.uniform(14, 30)
        line(cv, [(x, y, .7), (x + math.cos(a) * L, y + math.sin(a) * L, .5)], hexc(("8A4A1E", "A65E28", "6A3A18")[rng.integers(3)]))
    for _ in range(70):
        x, y = rng.uniform(.12, .88, 2) * S
        if np.hypot(x / S - .5, y / S - .5) > .4:
            continue
        a = rng.uniform(0, TAU)
        col = hexc(("C88A38", "B06A28", "D8A048", "9A5A26")[rng.integers(4)])
        leaf(cv, x, y, rng.uniform(18, 28), rng.uniform(7, 10), a, col, col * .55)
        line(cv, [(x - math.cos(a) * 9, y - math.sin(a) * 9, .5), (x + math.cos(a) * 9, y + math.sin(a) * 9, .4)], col * .6)
    return cv.rgb.copy()


LITTER = None


def paint_litter(p, n, u, v):
    global LITTER
    if LITTER is None:
        LITTER = litter_picture()
    S = LITTER.shape[0]
    return LITTER[np.clip((v * S).astype(int), 0, S - 1), np.clip((u * S).astype(int), 0, S - 1)]


def draw_leaf(w, h, seed, body, dark):
    """A wet beech-like leaf pointing up: a serrated edge, a mid rib and side veins, a darker rim, a dew glint on a vein."""
    cv = Canvas(w, h)
    body, dark = hexc(body), hexc(dark)
    leaf(cv, w / 2, h * .5, h * .94, w * .66, -math.pi / 2, body, dark, tip=.45)
    for k in range(7):
        y = h * (.18 + k * .1)
        sw = w * .24 * math.sin(math.pi * (k + 1) / 8)
        for sd in (-1, 1):
            line(cv, [(w / 2, y + h * .03, .5), (w / 2 + sd * sw, y - h * .03, .3)], mix(body, dark, .5))
    Y, X = np.mgrid[0:h, 0:w]
    k = cv.a > .5
    mott = tn((X[k] / w).astype(float), (Y[k] / h).astype(float), 5.0, seed)
    cv.rgb[k] = mix(cv.rgb[k], dark, smooth(.6, .8, mott) * .4)
    line(cv, [(w / 2, h * .06, .5), (w / 2, h * .98, 1.2)], mix(body, hexc("F0E0B0"), .4))
    line(cv, [(w / 2 - 3, h * .42, .7), (w / 2 - 2.5, h * .43, .6)], hexc("FFFFFF"))
    return cv.bleed()


def draw_needles(w, h, seed):
    cv = Canvas(w, h)
    rng = np.random.default_rng(seed)
    for _ in range(16):
        x0 = rng.uniform(.1, .9) * w
        a = rng.uniform(-.25, .25)
        line(cv, [(x0, h * .02, .7), (x0 + math.sin(a) * h, h * .98, .5)], hexc(("8A4A1E", "A65E28", "6A3A18")[rng.integers(3)]))
    return cv.bleed()


def draw_moss(w, h, seed):
    """A cushion of moss seen from the side (the foot at the bottom): many small round green sprigs, darker inside, light tips."""
    from build_floor_085_env import disc
    cv = Canvas(w, h)
    rng = np.random.default_rng(seed)
    for _ in range(90):
        x = rng.uniform(.06, .94) * w
        top = h * (1 - .85 * math.sin(math.pi * x / w) ** .7)
        y = rng.uniform(top, h * .98)
        r = rng.uniform(2.0, 4.5)
        k = (y - top) / max(h - top, 1)
        col = mix(hexc("9AB048"), hexc("3A5218"), k * .9 + rng.uniform(0, .2))
        disc(cv, x, y, r, col)
    return cv.bleed()


def cone(p, n, v, u):
    """Pine cone scales (lathe: v along it, u round): rows of brown scales with light tips and dark gaps."""
    a, b = v * 8, u * 10 + .5 * (np.floor(v * 8) % 2)
    fa, fb = a - np.floor(a), b - np.floor(b)
    scale = smooth(.5, .3, np.hypot(fb - .5, (fa - .6) * 1.3))
    out = mix(hexc("3A2010"), hexc("8A5A30"), scale)
    out = mix(out, hexc("C89A60"), smooth(.75, .95, fa) * scale * .6)
    return np.clip(out, 0, 1)


def twig(p, n, u, v):
    out = mix(hexc("5A4A36"), hexc("8A7A5E"), smooth(.3, .7, tn(u, v, 10.0, 8974)))
    out = mix(out, hexc("6A8A3A"), smooth(.6, .75, tn(u, v, 6.0, 8975)) * .5)
    return np.clip(out, 0, 1)


OPAQUE = dict(
    candle=[("basalt", 128, 384, basalt(8940)), ("brasswave", 96, 320, brass_wave), ("brassfloor", 96, 320, brass_floor),
            ("wax", 128, 160, wax), ("waxrun", 64, 32, lambda p, n, u, v: wax(p, n, v * .5, u)), ("wick", 16, 16, flat_colour("201810")),
            ("flame", 32, 64, flame)],
    leaves=[("litter", 256, 256, paint_litter), ("cone", 64, 64, cone), ("twig", 64, 32, twig)],
    lantern=[("iron", 64, 64, iron(8955, .15)), ("capface", 128, 128, red_cap), ("capedge", 128, 16, red_cap),
             ("frame", 128, 32, iron(8956, .2)), ("post", 32, 128, iron(8957, .2)), ("rivet", 16, 16, iron(8958, .0, "B0B0B4")),
             ("glass", 128, 128, glass), ("brass", 64, 64, P.worn_gold(8959))],
    winch=[("stonelong", 384, 96, stone_blocks(5, 2, 8960)), ("stoneshort", 256, 96, stone_blocks(3, 2, 8967)),
           ("stonetop", 384, 256, stone_blocks(5, 3, 8968)), ("iron", 96, 96, iron(8969)), ("ironleg", 64, 128, iron(8970, .35)),
           ("bearing", 64, 64, iron(8976, .3)), ("ironplate", 128, 128, iron(8987, .4)), ("bolt", 16, 16, iron(8977, .2, "A0A0A4")), ("drum", 256, 512, drum),
           ("flange", 64, 256, flange), ("gear", 128, 128, iron(8978, .45)), ("pawl", 32, 64, iron(8979, .3)),
           ("brass", 128, 64, P.worn_gold(8980)), ("grip", 32, 64, grip_wood), ("chainlink", 32, 32, chain_tube)])
CARDS = dict(candle=[], lantern=[],
             leaves=[("leaf_a", 64, 96, lambda w, h: draw_leaf(w, h, 8981, "C88A38", "7A4818")),
                     ("leaf_b", 64, 96, lambda w, h: draw_leaf(w, h, 8982, "B06A28", "5A3014")),
                     ("leaf_c", 64, 96, lambda w, h: draw_leaf(w, h, 8983, "D8A848", "8A5A20")),
                     ("needles", 48, 128, lambda w, h: draw_needles(w, h, 8984)), ("moss", 96, 48, lambda w, h: draw_moss(w, h, 8985))],
             winch=[("chaincard", 32, 256, lambda w, h: draw_chain(w, h, 8986))])
P.OPAQUE.update(OPAQUE)
P.CARDS.update(CARDS)
P.SIZES.update(candle=512, leaves=512, lantern=512, winch=1024)
P.NAMES.update(candle=dict(main="HallCandle_Main", glow="HallCandle_Flame"),
               leaves=dict(main="ShroudLeaves_Litter", card="ShroudLeaves_Leaf"),
               lantern=dict(main="StreetLantern_Iron", glow="StreetLantern_Glass"),
               winch=dict(main="SluiceWinch_Main", card="SluiceWinch_Chain"))
PROPS = dict(candle=(hall_candle, "hall-candle"), leaves=(shroud_leaves, "shroud-leaves"), lantern=(street_lantern, "street-lantern"),
             winch=(sluice_winch, "sluice-winch"))


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for kind in (argv or list(PROPS)):
        fn, stem_ = PROPS[kind]
        P.make_pictures(kind)
        for lo_ in (False, True):
            P.LOWK["on"] = lo_
            kit.LOD["k"] = .55 if lo_ else 1.0
            B = fn()
            path = OUT / f"{stem_}{'_low' if lo_ else ''}.glb"
            tris, size, lo, hi = P.write(B, kind, path)
            nbytes = path.stat().st_size
            print(f"PROP {path.name:26s} {tris:5d} tris  {nbytes // 1024} KB  size {size}  y {lo[1]:.3f}..{hi[1]:.3f}")
            if tris > (LIMIT["low"] if lo_ else LIMIT["fine"]) or nbytes > LIMIT["bytes"]:
                raise RuntimeError(f"over the limit: {path.name} {tris} triangles, {nbytes} bytes")


if __name__ == "__main__":
    main()
