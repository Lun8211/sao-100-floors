"""Floor 85 near props, third set, after the approved 2D sheets:
  maze-log       迷樹 · 苔石倒木       1.88 x 0.82 x 0.70 m
  lake-jetty     幻燈湖畔 · 繫舟短棧   1.80 x 1.20 x 1.42 m
  corridor-lamp  流水迴廊 · 橋首石燈   0.58 x 1.78 x 0.58 m
  bounty-sign    懸賞林 · 菌紋舊路牌   0.84 x 1.64 x 0.46 m

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_085_p4_props.py [-- log jetty lamp sign]

Out ($FLOOR085_MODEL_DIR, default <tmp>/floor-085-models): <name>.glb and <name>_low.glb, one root node each; glTF axes, y up, metres, the front looks
along +z. Built with the tools of the P2 and P3 props.
  MazeLog: origin on the ground under the middle of the log; the rock at the left (-x) is 0.06 under the ground, the torn end
    points to +x. Materials MazeLog_Bark (bark, torn wood, rock; moss patches painted in), MazeLog_Moss (cut-out cards, two
    sided: moss tufts and the bracket fungus).
  LakeJetty: origin at the night water line under the middle of the deck; the deck top is 0.22 above it, the posts go 0.38
    under it. The tall mooring post stands at the front left (-x, +z). One material LakeJetty_Wood.
  CorridorLamp: origin in the middle of the plinth on the ground. Materials CorridorLamp_Stone (stone and brass),
    CorridorLamp_Glass (the four panes, emissive).
  BountySign: origin at the foot of the post on the ground; the arrow points to +x. Materials BountySign_Wood (post, board,
    stones, the cloth knot), BountySign_Cloth (the two cloth tails, cut-out cards, two sided).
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
from build_floor_085_env import Canvas, disc, line, unit  # noqa: E402
from build_floor_085_p2_props import quad  # noqa: E402
from build_floor_085_p3_props import box, iron, link, obox, rivet  # noqa: E402
from floor_085_kit import hexc, mix, smooth  # noqa: E402

OUT = Path(os.environ.get("FLOOR085_MODEL_DIR") or Path(tempfile.gettempdir()) / "floor-085-models")
P.WORK = OUT / "work" / "p4-props"
UP = P.UP
TAU = P.TAU
lod = P.lod
low = P.low
LIMIT = dict(fine=1800, low=500, bytes=300 * 1024)
X3, Y3, Z3 = np.eye(3)


def frame(d):
    """Two unit vectors across the direction d."""
    d = unit(np.asarray(d, float))
    e1 = unit(np.cross(d, UP)) if abs(d @ UP) < .9 else X3
    return e1, np.cross(d, e1)


def crown(B, c, d, r, seed, m, long_=(.08, .15), short=(.02, .05), sink=.05, chart="splinter"):
    """A torn end: a crown of long and short splinters round a sunken heart, from the ring of radius r round c, along d."""
    rng = np.random.default_rng(seed)
    d = unit(np.asarray(d, float))
    e1, e2 = frame(d)
    base, rim = [], []
    for j in range(m):
        a = TAU * j / m
        rad = e1 * math.cos(a) + e2 * math.sin(a)
        base.append(c + rad * r * .98)
        if j % 2 == 0:
            L, k = rng.uniform(*long_), rng.uniform(.35, .7)
        else:
            L, k = rng.uniform(*short), rng.uniform(.7, .9)
        rim.append(c + d * L + rad * r * k + rng.uniform(-.008, .008, 3))
    heart = c + d * sink
    for j in range(m):
        k = (j + 1) % m
        out = unit((base[j] + base[k]) / 2 - c)
        quad(B, [base[j], base[k], rim[k], rim[j]], out + d * .3, [(0, j / m), (0, k / m), (1, k / m), (1, j / m)], chart)
        quad(B, [rim[j], rim[k], heart], d, [(1, j / m), (1, k / m), (.5, .5)], chart)


def prism(B, y0, y1, h0, h1, chart, top=None, bottom=None, node="Main", mat="main"):
    """A square frustum about the y axis: half width h0 at y0, h1 at y1. Each side takes the whole chart, u from left to right
    as seen from outside, v from the top (0) down (1). top / bottom: the chart of the cap, if any."""
    for n in (Z3, X3, -Z3, -X3):
        s = np.cross(UP, n)
        pts = [n * h0 - s * h0 + UP * y0, n * h0 + s * h0 + UP * y0, n * h1 + s * h1 + UP * y1, n * h1 - s * h1 + UP * y1]
        quad(B, pts, unit(n * (y1 - y0) + UP * (h0 - h1)), [(0, 1), (1, 1), (1, 0), (0, 0)], chart, node, mat)
    for y, h, ch, want in ((y1, h1, top, UP), (y0, h0, bottom, -UP)):
        if ch and h > 1e-6:
            pts = [np.array([-h, y, h]), np.array([h, y, h]), np.array([h, y, -h]), np.array([-h, y, -h])]
            quad(B, pts, want, [(0, 1), (1, 1), (1, 0), (0, 0)], ch, node, mat)


def rock(B, centre, radii, seed, chart, around=None, rows=None):
    """A faceted stone, irregular all round."""
    ph = np.random.default_rng(seed).uniform(0, TAU, 3)
    part = kit.lump("Rock", centre, radii, around or lod(9, 6), rows or lod(7, 5), chart,
                    wobble=lambda th, i: 1 + .12 * np.sin(3 * th + ph[0] + i) + .07 * np.sin(5 * th + ph[1] * i) + .05 * math.sin(ph[2] + i * 1.7))
    B.add(kit.facet(part), "Main", "main")


# =====================================================================
# maze log
# =====================================================================

LOG_R = .195
LOG_KEYS = [(-.90, .305, -.01), (-.45, .285, .0), (.15, .245, .012), (.66, .205, .0)]


def log_at(x):
    """The middle of the log above x (it runs nearly straight along x)."""
    xs = [k[0] for k in LOG_KEYS]
    return np.array([x, np.interp(x, xs, [k[1] for k in LOG_KEYS]), np.interp(x, xs, [k[2] for k in LOG_KEYS])])


def maze_log():
    B = P.EB("MazeLog", "prop")
    rng = np.random.default_rng(9001)
    # the grey rock under the left end, 0.06 under the ground
    rock(B, (-.6, .08, .15), (.27, .14, .25), 9002, "rock")
    # the log: red-brown bark, the left end closed and a little narrower, open at the right for the torn end
    n = lod(14, 7)
    path = kit.spline([np.array(k) for k in LOG_KEYS], n=n)
    t = np.linspace(0, 1, n)
    rr = LOG_R * (1 + .04 * np.sin(t * 19 + 1) * np.sin(t * 7)) * (1 - .14 * smooth(.08, .0, t))
    B.add(kit.tube("Log", path, rr, lod(12, 8), "bark", up=UP, caps=(True, False), repeat=.85), "Main", "main", smooth_=True)
    torn_end(B, path[-1], path[-1] - path[-2], rr[-1], 9003)
    # the broken branch stub rising near the left, its top torn
    stub = kit.spline([np.array(p) for p in ((-.61, .40, -.03), (-.645, .60, -.045), (-.69, .745, -.055))], n=lod(5, 3))
    B.add(kit.tube("Stub", stub, np.linspace(.062, .048, len(stub)), lod(8, 5), "bark", up=Z3, caps=(False, False), repeat=.85),
          "Main", "main", smooth_=True)
    crown(B, stub[-1], stub[-1] - stub[-2], .048, 9004, lod(10, 6), long_=(.045, .075), short=(.01, .03), sink=.015)
    # moss cushions lying on the top of the trunk (patches from above), bent round it
    for i in range(lod(26, 9)):
        x = rng.uniform(-.86, .52) if i % 3 else rng.uniform(-.86, -.2)
        phi = rng.normal(.12, .42)
        c = log_at(x)
        rad = unit(UP * math.cos(phi) + Z3 * math.sin(phi))
        ta = unit(np.cross(X3, rad))
        R_ = LOG_R + .008
        w, h = rng.uniform(.22, .34), rng.uniform(.16, .26)
        base = c + rad * R_ - ta * h / 2 - rad * (h * h / (8 * R_))
        gg.card(B, base, unit(X3 + ta * rng.uniform(-.15, .15)), ta + rad * (h / (2 * R_)), w, h, ("patch_a", "patch_b")[i % 2],
                bend=-rad * (h * h / (2 * R_)), segs=lod(2, 1), normal=rad, node="Moss", mat="card")
    # moss tufts standing along the top for the outline, thickest over the left two thirds; crossed pairs of cards
    clumps = lod(22, 6)
    for i in range(clumps):
        x = rng.uniform(-.86, .5) if i % 4 else rng.uniform(-.86, -.1)
        phi = rng.normal(.25, .5)                            # round the top, leaning to the front
        c = log_at(x)
        rad = unit(UP * math.cos(phi) + Z3 * math.sin(phi))
        base = c + rad * LOG_R * .9
        w, h = rng.uniform(.17, .27), rng.uniform(.09, .15) * (1.15 if x < -.1 else .85)
        across = unit(np.cross(rad, X3))
        for right in (X3, across):
            gg.card(B, base, right, unit(rad + rng.uniform(-.2, .2, 3) * .5), w, h, ("tuft_a", "tuft_b")[i % 2],
                    normal=unit(rad + UP), node="Moss", mat="card")
    # two clumps on the rock
    for x, z in ((-.74, .16), (-.5, .2)):
        for right in (X3, Z3):
            gg.card(B, np.array([x, .17, z]), right, UP, .14, .07, "tuft_b", normal=UP, node="Moss", mat="card")
    # bracket fungus: three shelves stacked on the upper front above the rock, rising a little, pale rimmed; a pale pored
    # underside card under each
    shelves = [(-.5, .37, .28, .17), (-.535, .31, .26, .16), (-.475, .25, .23, .14)]
    for k, (x, y, w, h) in enumerate(shelves):
        c = log_at(x)
        dz = math.sqrt(max(LOG_R ** 2 - (y - c[1]) ** 2, .0004))
        out = unit(np.array([0, y - c[1], dz]))
        base = np.array([x, y, c[2]]) + out * (LOG_R - .02)
        right = unit(X3 + Z3 * .08 * (k - 1))
        up_ = unit(Z3 + UP * .85)
        gg.card(B, base, right, up_, w, h, ("fungus_a", "fungus_b")[k % 2], bend=-UP * .03, segs=lod(2, 1),
                normal=unit(UP + Z3 * .6), node="Moss", mat="card")
        gg.card(B, base - UP * .012, right, up_, w * .92, h * .9, "fungus_under", bend=-UP * .03, segs=lod(2, 1),
                normal=unit(-UP + Z3 * .5), node="Moss", mat="card")
    B.extras.update(note="mossy fallen pine on a grey rock, 1.88 long, the trunk 0.39 across, a torn branch stub rising to 0.82: one "
                         "only, in the grass at the front left of the treefolk path in place of the loose branches, the torn end to "
                         "the right; keep clear of the treefolk warning ring and the middle of the path. The rock is 0.06 under the "
                         "ground. Moss and fungus are cut-out cards (MazeLog_Moss)")
    return B


def torn_end(B, c, d, r, seed):
    """The torn end of the log: a pale heartwood face with growth rings, a little sunk, and many splinters of every length
    standing out of it, the long ones near the bark and splaying outwards."""
    rng = np.random.default_rng(seed)
    d = unit(np.asarray(d, float))
    e1, e2 = frame(d)
    m = lod(14, 8)
    face = c - d * .012
    for j in range(m):
        a0, a1 = TAU * j / m, TAU * (j + 1) / m
        q0 = face + (e1 * math.cos(a0) + e2 * math.sin(a0)) * r * .99
        q1 = face + (e1 * math.cos(a1) + e2 * math.sin(a1)) * r * .99
        quad(B, [face, q0, q1], d, [(.5, .5), (.5 + .5 * math.cos(a0), .5 + .5 * math.sin(a0)),
                                    (.5 + .5 * math.cos(a1), .5 + .5 * math.sin(a1))], "endgrain")
    for i in range(lod(72, 18)):
        a = rng.uniform(0, TAU)
        k = math.sqrt(rng.uniform(.04, 1.0)) ** .7 * .94
        rad = e1 * math.cos(a) + e2 * math.sin(a)
        tan = np.cross(d, rad)
        if k > .7:
            L = rng.uniform(.1, .28) if rng.uniform() < .7 else rng.uniform(.03, .08)
        else:
            L = rng.uniform(.03, .14)
        w = rng.uniform(.014, .034) * (1.2 if k > .7 else .9)
        b0 = face + rad * r * k
        base = [b0 + (rad * math.cos(t) + tan * math.sin(t) * 1.6) * w / 2 for t in (rng.uniform(0, 1) + TAU * q / 3 for q in range(3))]
        tip = b0 + d * L + rad * L * rng.uniform(.1, .5) * (k + .2) + tan * rng.uniform(-.3, .3) * L - UP * L * rng.uniform(0, .25)
        tip[1] = max(tip[1], .012)                          # nothing under the ground
        for q in range(3):
            b1, b2 = base[q], base[(q + 1) % 3]
            want = unit((b1 + b2) / 2 - b0) + d * .2
            quad(B, [b1, b2, tip], want, [(0, q / 3), (0, (q + 1) / 3), (1, (q + .5) / 3)], "fibre")


# =====================================================================
# lake jetty
# =====================================================================

DECK = .22                          # the deck top above the night water line
POST_R = .12
POSTS = [(-.70, .53, True), (.70, .53, False), (-.70, -.53, False), (.70, -.53, False)]


def post_shape(seed):
    return lambda th, i: 1 + .045 * np.sin(3 * th + seed) + .03 * np.sin(7 * th + 2 * seed)


def lake_jetty():
    B = P.EB("LakeJetty", "prop")
    rng = np.random.default_rng(9011)
    # four round posts; the front left one rises 0.60 above the deck. u on the post chart is the height (0 at 0.82, 1 at -0.38)
    for k, (x, z, tall) in enumerate(POSTS):
        top = DECK + .60 if tall else DECK - .05
        hs = [h for h in ((top, .5, .05, -.38) if not low() else (top, .05, -.38)) if h <= top]
        if not low() and not tall:
            hs = [top, .05, -.2, -.38]
        if low() and not tall:
            hs = [top, -.38]
        shape = post_shape(k)
        prof = [(POST_R, h) for h in hs]
        u = [(DECK + .60 - h) / 1.2 for h in hs]
        B.add(kit.lathe("Post", prof, lod(12, 7), "post", centre=(x, 0, z), shape=shape, u=u), "Main", "main", smooth_=True)
        if tall:
            cap = [(.0, top + .012), (POST_R * .7, top + .01), (POST_R, top)]
            if low():
                cap = [cap[0], cap[2]]
            B.add(kit.lathe("PostTop", cap, lod(12, 7), "postend", centre=(x, 0, z), shape=shape), "Main", "main", smooth_=True)
    # the frame under the deck: long beams front and back, short beams on the sides, their ends showing at the corners
    beam_faces = "xXzZy"
    for sz in (-1, 1):
        box(B, (-.88, .02, sz * .62 - .035), (.88, DECK - .06, sz * .62 + .035), "beam", faces=beam_faces)
    for sx in (-1, 1):
        box(B, (sx * .80 - .035, .02, -.70), (sx * .80 + .035, DECK - .06, .70), "beam", faces=beam_faces)
    # seven planks along z with 0.01 gaps, a little uneven
    for i in range(7):
        x = -.8175 + .1125 + i * .235
        y = DECK - .03 + rng.uniform(-.004, .002)
        ax = np.c_[Z3, Y3, -X3]
        tilt = rng.uniform(-.015, .015)
        ax = np.c_[Z3, unit(Y3 + X3 * tilt), unit(-X3 + Y3 * tilt)]
        faces = "YxXzZ" if not low() else ("YxXzZ" if i in (0, 6) else "YxX")
        obox(B, (x, y, rng.uniform(-.01, .01)), ax, (.69, .03, .1125), f"plank{i % 3}", faces=faces)
    # bolt heads on the beams
    if not low():
        for sz in (-1, 1):
            for x in (-.62, -.2, .2, .62):
                rivet(B, np.array([x, .095, sz * .655]), sz * Z3, .014, "bolt")
        for sx in (-1, 1):
            for z in (-.38, .38):
                rivet(B, np.array([sx * .835, .095, z]), sx * X3, .014, "bolt")
    # the hemp rope: three turns round the tall post just above the deck
    px, pz = POSTS[0][0], POSTS[0][1]
    pc = np.array([px, 0, pz])
    Rc = POST_R * 1.06 + .03
    per = lod(18, 8)
    ts = np.linspace(0, 3, 3 * per + 1)
    coil = np.array([pc + np.array([math.cos(TAU * t + .4), 0, math.sin(TAU * t + .4)]) * Rc * (1 + .03 * math.sin(5 * t))
                     + UP * (DECK + .04 + t * .06) for t in ts])
    B.add(kit.tube("Rope", coil, .03, lod(6, 4), "rope", caps=(False, False), repeat=.22), "Main", "main", smooth_=True)
    # the indigo cord binding the turns at the front right: a loop over the turns, a knot, two frayed ends hanging down
    out = unit(np.array([.5, 0, .87]))
    side = np.cross(UP, out)
    mid = pc + out * (Rc + .02) + UP * (DECK + .13)
    link(B, mid, UP, out, .12, .045, .014, "ropeblue", rows=lod(10, 6), around=lod(5, 3))
    knot = mid + out * .045 + UP * .0
    B.add(kit.lump("Knot", knot, (.04, .045, .034), lod(7, 5), lod(5, 4), "ropeblue",
                   axes=np.c_[side, UP, out], wobble=lambda th, i: 1 + .12 * np.sin(4 * th + i)), "Main", "main", smooth_=True)
    for sd, drop in ((-1, .15), (1, .19)):
        tail = np.array([knot + side * sd * .012, knot + side * sd * .022 + out * .02 - UP * drop * .5,
                         knot + side * sd * .035 + out * .03 - UP * drop])
        if low():
            tail = tail[[0, 2]]
        B.add(kit.tube("Tail", tail, .013, lod(5, 3), "ropeblue", caps=(False, True)), "Main", "main", smooth_=True)
    B.extras.update(note="short mooring jetty, deck 1.80 x 1.42 on four posts, the front left post 0.60 above the deck with three "
                         "turns of hemp rope bound with indigo cord. The origin is the night water line (deck 0.22 above it, posts "
                         "0.38 below). Right bank between the mossy rock and the tree, the deck running out over the water, the tall "
                         "post towards the camera; keep off the bell flowers on the bank. Collide with the box COL_ node")
    B.col((0, DECK - .1, 0), (1.76, .2, 1.4))
    return B


# =====================================================================
# corridor lamp
# =====================================================================

CH_Y0, CH_Y1, CH_H = 1.34, 1.62, .17          # the lamp chamber: bottom, top, half width


def tier(B, y0, y1, h, chart, top="stonetop", bevel=.012):
    """A square stone course with a bevelled top edge (no bevel in the low model)."""
    if low() or not bevel:
        prism(B, y0, y1, h, h, chart, top=top)
        return
    prism(B, y0, y1 - bevel, h, h, chart)
    prism(B, y1 - bevel, y1, h, h - bevel, "bevel", top=top)


def corridor_lamp():
    B = P.EB("CorridorLamp", "prop")
    # the plinth: three steps, a block with a sunk panel, a collar
    tier(B, .0, .14, .29, "step1")
    tier(B, .14, .22, .25, "step2")
    tier(B, .22, .29, .21, "step3")
    tier(B, .29, .44, .15, "pedestal")
    tier(B, .44, .47, .11, "collar", bevel=.008)
    # the shaft with a teal inlay down every face
    prism(B, .47, 1.20, .075, .075, "shaft")
    # the capital: two courses stepping out, the sill under the chamber
    prism(B, 1.20, 1.235, .10, .10, "collar", bottom="stonetop")
    prism(B, 1.235, 1.30, .135, .135, "capital", bottom="stonetop", top="stonetop")
    prism(B, 1.30, 1.34, .18, .18, "sill", bottom="stonetop", top="stonetop")
    # the chamber: frosted panes between brass corner posts and rails
    g = CH_H - .014
    for nrm in (Z3, X3, -Z3, -X3):
        s = np.cross(UP, nrm)
        pts = [nrm * g - s * g + UP * CH_Y0, nrm * g + s * g + UP * CH_Y0, nrm * g + s * g + UP * CH_Y1, nrm * g - s * g + UP * CH_Y1]
        quad(B, pts, nrm, [(0, 1), (1, 1), (1, 0), (0, 0)], "glass", node="Glass", mat="glow")
    prism(B, CH_Y0, CH_Y0 + .036, CH_H, CH_H, "brassrail")
    prism(B, CH_Y1 - .036, CH_Y1, CH_H, CH_H, "brassrail")
    t = .046
    for sx, sz in ((1, 1), (1, -1), (-1, -1), (-1, 1)):
        x0, z0 = sx * (CH_H - t / 2), sz * (CH_H - t / 2)
        box(B, (x0 - t / 2, CH_Y0 + .036, z0 - t / 2), (x0 + t / 2, CH_Y1 - .036, z0 + t / 2), "brasspost",
            faces=("X" if sx > 0 else "x") + ("Z" if sz > 0 else "z"))
    if not low():
        # corner plates with a rivet at each corner of every pane, and a rivet in the middle of each rail
        for nrm in (Z3, X3, -Z3, -X3):
            s = np.cross(UP, nrm)
            for sd in (-1, 1):
                for y in (CH_Y0 + .026, CH_Y1 - .026):
                    c = nrm * (CH_H + .003) + s * sd * (CH_H - .036) + UP * y
                    pts = [c - s * .036 - UP * .03, c + s * .036 - UP * .03, c + s * .036 + UP * .03, c - s * .036 + UP * .03]
                    quad(B, pts, nrm, [(0, 1), (1, 1), (1, 0), (0, 0)], "brassplate")
                    rivet(B, c + nrm * .001 + s * sd * .008, nrm, .012, "rivet")
            for y in (CH_Y0 + .018, CH_Y1 - .018):
                rivet(B, nrm * CH_H + UP * y, nrm, .01, "rivet")
    # the roof: a stone slab, the eave band edged in brass, a low pyramid, a brass knob
    prism(B, CH_Y1, 1.65, .19, .19, "sill", bottom="stonetop")
    prism(B, 1.65, 1.67, .21, .21, "eave", bottom="stonetop", top="stonetop")
    prism(B, 1.67, 1.684, .17, .17, "brassrail")                  # the brass frame round the foot of the roof
    for nrm in (Z3, X3, -Z3, -X3):
        s = np.cross(UP, nrm)
        pts = [nrm * .195 - s * .195, nrm * .195 + s * .195, nrm * .17 + s * .17, nrm * .17 - s * .17]
        quad(B, [q + UP * 1.6715 for q in pts], UP, [(0, 1), (1, 1), (1, 0), (0, 0)], "brassrail")
    prism(B, 1.684, 1.745, .168, .045, "roof")
    prism(B, 1.745, 1.758, .045, .045, "brasspost", top="brasspost")
    knob = [(.0, 1.78), (.012, 1.778), (.02, 1.772), (.022, 1.766), (.016, 1.76), (.03, 1.758), (.0, 1.758)]
    if low():
        knob = [knob[0], knob[2], knob[4], knob[5], knob[6]]
    B.add(kit.lathe("Knob", knob, lod(8, 5), "brassknob"), "Main", "main", smooth_=True)
    B.points["P_glow"] = np.array([0, (CH_Y0 + CH_Y1) / 2, 0])
    B.extras.update(note="limestone lamp post 1.78 high on a three-step plinth (0.58), a teal inlay down the shaft, a frosted teal "
                         "lamp chamber (0.34) in brass with verdigris under a 0.42 roof. One on the grass bank at the right "
                         "bridgehead, close to the water channel, the plinth off the cobbles and the bridge entrance, clear of the "
                         "sight line under the bridge arch. The glass (CorridorLamp_Glass) is emissive: keep it low by day, no point "
                         "light; P_glow is the middle of the chamber. Collide with the box COL_ node")
    B.col((0, .89, 0), (.42, 1.78, .42))
    return B


# =====================================================================
# bounty sign
# =====================================================================

SIGN_R = .09
BOARD_Z0, BOARD_Z1 = .09, .15
BOARD = [(.48, 1.215), (.312, 1.392), (.30, 1.366), (.12, 1.372), (-.08, 1.366), (-.26, 1.373), (-.355, 1.352), (-.338, 1.31),
         (-.368, 1.262), (-.346, 1.2), (-.37, 1.14), (-.34, 1.072), (-.2, 1.058), (.02, 1.062), (.2, 1.058), (.30, 1.064),
         (.314, 1.038)]
BOARD_BOX = (-.37, 1.02, .86, .37)               # x0, y0, width, height of the board picture


def jag(th):
    return .022 * np.sin(3 * th + 1) + .014 * np.sin(7 * th + 2) - .02 * np.cos(th)


def bounty_sign():
    B = P.EB("BountySign", "prop")
    # the post: weathered chestnut, the top broken off unevenly (end grain on top)
    top = 1.585
    body = [(SIGN_R, top), (SIGN_R * .99, 1.3), (SIGN_R * 1.0, .9), (SIGN_R * 1.03, .4), (SIGN_R * 1.06, .05), (SIGN_R * 1.07, -.03)]
    if low():
        body = [body[0], body[2], body[5]]
    wob = lambda th, i: 1 + .04 * np.sin(4 * th + .5) + .025 * np.sin(9 * th)   # noqa: E731
    B.add(kit.lathe("Post", body, lod(12, 7), "postwood", shape=wob, lift=lambda th, i: jag(th) * (i == 0)), "Main", "main",
          smooth_=True)
    cap = [(.0, top + .012), (SIGN_R * .7, top + .002), (SIGN_R, top)]
    if low():
        cap = [cap[0], cap[2]]
    B.add(kit.lathe("PostTop", cap, lod(12, 7), "postend", shape=wob, lift=lambda th, i: jag(th) * (i > 0) + (i > 0) * .0),
          "Main", "main", smooth_=True)
    # the arrow board on the front of the post: front, back and the edges round its outline
    o = [np.array([x, y]) for x, y in BOARD]
    x0, y0, w, h = BOARD_BOX
    uv_of = lambda q: ((q[0] - x0) / w, (y0 + h - q[1]) / h)                # noqa: E731
    cen = np.array([.0, 1.215])
    m = len(o)
    for j in range(m):
        k = (j + 1) % m
        for z, want, ch in ((BOARD_Z1, Z3, "boardfront"), (BOARD_Z0, -Z3, "boardback")):
            pts = [np.array([q[0], q[1], z]) for q in (cen, o[j], o[k])]
            uvs = [uv_of(q) for q in (cen, o[j], o[k])]
            if ch == "boardback":
                uvs = [(1 - a, b) for a, b in uvs]
            quad(B, pts, want, uvs, ch)
        a, b = o[j], o[k]
        out = unit(np.array([b[1] - a[1], a[0] - b[0], 0]))
        if (np.array([*(a + b) / 2, 0]) - np.array([*cen, 0])) @ out < 0:
            out = -out
        quad(B, [np.array([a[0], a[1], BOARD_Z0]), np.array([b[0], b[1], BOARD_Z0]), np.array([b[0], b[1], BOARD_Z1]),
                 np.array([a[0], a[1], BOARD_Z1])], out, [(j / m, 1), (k / m, 1), (k / m, 0), (j / m, 0)], "boardedge")
    # the rusty square nail
    box(B, (-.022, 1.31, BOARD_Z1), (.022, 1.354, BOARD_Z1 + .016), "nail", faces="xXyYZ")
    # the red cotton tied round the post below the board: a band, a knot at the front right, two tails (cards)
    yk = .86
    n = lod(14, 8)
    ring = np.array([[math.cos(a) * SIGN_R * 1.07, yk + .012 * math.sin(a + .6), math.sin(a) * SIGN_R * 1.07]
                     for a in np.linspace(0, TAU, n + 1)])
    B.add(kit.tube("Band", ring, np.c_[np.full(n + 1, .027), np.full(n + 1, .011)], lod(6, 4), "cloth", up=UP, caps=(False, False)),
          "Main", "main", smooth_=True)
    out = unit(np.array([.55, 0, .83]))
    knot = out * (SIGN_R + .028) + UP * (yk + .004)
    B.add(kit.lump("Knot", knot, (.058, .046, .038), lod(8, 5), lod(6, 4), "cloth", axes=np.c_[np.cross(UP, out), UP, out],
                   wobble=lambda th, i: 1 + .15 * np.sin(3 * th + i)), "Main", "main", smooth_=True)
    side = np.cross(UP, out)
    for k, (dx, dz, drop, ww) in enumerate(((-.015, .02, .31, (.09, .11, .12)), (.06, .0, .27, (.08, .1, .11)))):
        pts = [knot + side * dx * .4 - UP * .01, knot + side * dx + out * dz - UP * drop * .5,
               knot + side * dx * 1.8 + out * dz * 1.2 - UP * drop]
        gg.strip(B, pts, list(ww), lambda t, s=side, k=k: unit(s + out * (.2 if k else -.2)), ("tail_a", "tail_b")[k],
                 lambda t: out, node="Cloth", mat="card")
    # the stones round the foot
    for k, (x, z, s) in enumerate(((-.16, .07, .12), (.15, -.06, .11), (-.04, -.17, .12), (.14, .11, .08), (-.17, -.12, .09))):
        rock(B, (x, s * .62 - .035, z), (s * 1.15, s * .75, s), 9100 + k, "signstone", around=lod(8, 5), rows=lod(6, 4))
    B.extras.update(note="old arrow sign 1.64 high: a chestnut post (0.18) with a 0.06 board painted with a yellow mushroom, a rusty "
                         "square nail, red cotton tied below the board, stones round the foot. One on the left path shoulder behind "
                         "the broken branch, the arrow (+x) pointing along the forest path, away from the monsters; turn it to the "
                         "real route. The mushroom is not emissive. The tails are two sided cards (BountySign_Cloth)")
    return B


# =====================================================================
# pictures
# =====================================================================

def grey_rock(seed, moss=.6, tone=("6A6A66", "9C9C96")):
    """Grey rock (lump: a from the top down, b round): light and dark patches, a few dark cracks, moss on the top."""
    def fn(p, n, a, b):
        out = mix(hexc(tone[0]), hexc(tone[1]), smooth(.3, .7, tn(a, b, 4.0, seed)))
        out = mix(out, hexc("C8C8C0"), smooth(.62, .8, tn(a, b, 11.0, seed + 1)) * .5)
        crack = smooth(.02, .0, np.abs(tn(a, b, 3.0, seed + 2, 2) - .5)) * smooth(.4, .6, tn(a, b, 2.0, seed + 3))
        out = mix(out, hexc("34342F"), crack * .8)
        out = mix(out, hexc("5A6E26"), smooth(.55, .7, tn(a, b, 5.0, seed + 4)) * smooth(.45, .15, a) * moss)
        out = mix(out, hexc("3A3A34"), smooth(.75, 1.0, a) * .4)
        return np.clip(out, 0, 1)
    return fn


def painted_wood(seed, metres=(1.32, .225), nails=True):
    """Grey weathered planking (a along the grain, b across) under blue-grey paint that has flaked off along the long edges;
    a few dark wet spots, nail heads at the ends and in the middle."""
    L, W = metres

    def fn(p, n, a, b):
        out = mix(hexc("6E6A62"), hexc("A8A398"), smooth(.3, .7, tn(a * .15, b, 30.0, seed, 1)))
        grain = smooth(.06, .0, np.abs(((b * 7 + .8 * tn(a, b, 2.0, seed + 1)) % 1) - .5) - .44)
        out = mix(out, hexc("3E3A34"), grain * .65)
        edge = np.minimum(b, 1 - b) * W
        keep = smooth(.55, .66, tn(a * .3, b, 9.0, seed + 2) + edge * 3.0 - .12)
        paint = mix(hexc("52708E"), hexc("8CA6C0"), smooth(.3, .8, tn(a, b, 9.0, seed + 3)))
        paint = mix(paint, hexc("C8D4E0"), smooth(.8, .92, tn(a, b, 18.0, seed + 4)) * .5)
        out = mix(out, paint, keep * .88)
        out = mix(out, hexc("2E2A24"), smooth(.66, .82, tn(a, b, 12.0, seed + 5)) * .35)
        if nails:
            for na in (.04, .5, .96):
                for nb in (.28, .72):
                    d = np.hypot((a - na) * L, (b - nb) * W)
                    out = mix(out, hexc("3A2414"), smooth(.012, .008, d))
                    out = mix(out, hexc("8A6A50"), smooth(.006, .0, d) * .6)
        return np.clip(out, 0, 1)
    return fn


def post_wood(p, n, a, b):
    """The jetty posts (lathe: a is the height, 0 at 0.82 and 1 at -0.38; b round): grey wood split along its length, blue
    paint in long flaking streaks higher up, a green slime band at the water line, dark wet wood below it."""
    y = .82 - a * 1.2
    out = mix(hexc("6A665E"), hexc("A29C90"), smooth(.3, .7, tn(a * .3, b, 20.0, 9021, 1)))
    crack = smooth(.05, .0, np.abs(((b * 11 + .6 * tn(a, b, 2.0, 9022)) % 1) - .5) - .45)
    out = mix(out, hexc("2E2A24"), crack * .7)
    streak = smooth(.5, .62, tn(a * .25, b, 9.0, 9023)) * smooth(-.1, .3, y)
    out = mix(out, mix(hexc("4A6A92"), hexc("86A2C4"), tn(a, b, 8.0, 9024)), streak * .85)
    wet = smooth(.0, -.3, y) * .85
    out = mix(out, out * .55 + hexc("2A2014") * .4, wet)
    slime = smooth(.1, .0, np.abs(y + .06)) * smooth(.3, .6, tn(a, b, 6.0, 9025))
    out = mix(out, hexc("5A7A2A"), slime * .85)
    out = mix(out, hexc("1E1A12"), smooth(-.1, -.38, y) * .5)
    return np.clip(out, 0, 1)


def end_grain(dark, light, seed, moss=0.0):
    def fn(p, n, a, b):
        """Lathe cap: a from the middle (0) out to the edge (1), b round: rings, splits from the middle."""
        rings = .5 + .5 * np.sin(TAU * a * 9 + 2 * tn(a, b, 2.0, seed))
        out = mix(hexc(dark), hexc(light), rings * .6)
        split = smooth(.03, .0, np.abs(((b * 5 + .15 * tn(a, b, 3.0, seed + 1)) % 1) - .5) - .47) * smooth(.1, .4, a)
        out = mix(out, hexc("201810"), split * .8)
        out = mix(out, hexc("3A2C20"), smooth(.85, 1.0, a) * .6)
        out = mix(out, hexc("5A6E26"), smooth(.62, .75, tn(a, b, 5.0, seed + 2)) * moss)
        return np.clip(out, 0, 1)
    return fn


def rope_paint(base, dark, light, seed):
    """Laid rope (tube: a along, b round): three strands twisting round it, each rounded with a dark seam between, fibres."""
    base, dark, light = hexc(base), hexc(dark), hexc(light)

    def fn(p, n, a, b):
        s = (a * 4 + b * 3) % 1
        body = np.sin(math.pi * s)
        out = mix(dark, base, smooth(.0, .5, body))
        out = mix(out, light, smooth(.75, 1.0, body) * .6)
        out = mix(out, dark * .8, smooth(.6, .9, tn(a, b, 24.0, seed)) * .3)
        out = out * (1 - .25 * smooth(.3, .5, np.abs(b - .5) * -1 + .5))[:, None]   # the underside a little darker
        return np.clip(out, 0, 1)
    return fn


def limestone(seed):
    """Pale cream limestone: warm tan clouds, fine golden veins, small pits, a soft darker border on each face."""
    def fn(p, n, u, v):
        out = mix(hexc("B8A27A"), hexc("D8C8A6"), smooth(.3, .7, tn(u, v, 5.0, seed)))
        out = mix(out, hexc("B89660"), smooth(.58, .8, tn(u, v, 3.0, seed + 1)) * .6)
        vein = smooth(.03, .0, np.abs(tn(u, v, 2.5, seed + 2, 2) - .5))
        out = mix(out, hexc("9A7440"), vein * .65)
        out = mix(out, hexc("8E7E62"), smooth(.8, .9, tn(u, v, 30.0, seed + 3)) * .55)
        edge = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
        out = mix(out, hexc("A89878"), smooth(.06, .0, edge) * .35)
        return np.clip(out, 0, 1)
    return fn


def pedestal(p, n, u, v):
    out = limestone(9031)(p, n, u, v)
    dx, dy = np.abs(u - .5), np.abs(v - .5)
    inner = np.maximum(dx / .34, dy / .3)
    out = mix(out, out * .78, smooth(.94, 1.0, inner) * (1 - smooth(1.0, 1.04, inner)))       # the shadowed top/left of the sunk edge
    out = mix(out, np.minimum(out * 1.12, 1), smooth(1.0, 1.04, inner) * (1 - smooth(1.06, 1.1, inner)))
    out = mix(out, out * .92, inner < .97)
    return np.clip(out, 0, 1)


def shaft(p, n, u, v):
    """The shaft face: limestone with a teal stone inlay down the middle, a dark groove each side of it."""
    out = limestone(9032)(p, n, u, v)
    d = np.abs(u - .5)
    inlay = mix(hexc("1E7A78"), hexc("3AB0A4"), smooth(.3, .7, tn(u, v * 4, 6.0, 9033)))
    inlay = mix(inlay, hexc("A8E8D8"), smooth(.75, .9, tn(u, v * 4, 14.0, 9034)) * .5)
    inlay = mix(inlay, hexc("C8A050"), smooth(.02, .0, np.abs(tn(u, v * 4, 3.0, 9035, 2) - .5)) * .6)
    span = smooth(.0, .02, v) * smooth(1.0, .98, v)
    out = mix(out, inlay, smooth(.1, .085, d) * span)
    out = mix(out, hexc("6A5A40"), smooth(.012, .0, np.abs(d - .1)) * span * .7)
    return np.clip(out, 0, 1)


def verdigris(seed, dark=.0):
    """Old brass with verdigris in the hollows and along the edges."""
    def fn(p, n, u, v):
        out = P.worn_gold(seed)(p, n, u, v) * (1 - dark)
        green = smooth(.58, .72, tn(u, v, 6.0, seed + 5)) + smooth(.1, .0, np.minimum(v, 1 - v)) * .5
        out = mix(out, mix(hexc("3E9A86"), hexc("7AC8B0"), tn(u, v, 12.0, seed + 6)), np.clip(green, 0, 1) * .65)
        return np.clip(out, 0, 1)
    return fn


def lamp_glass(p, n, u, v):
    """Frosted teal-green glass lit from inside: brighter in the middle, hammered frost, darker at the frame."""
    out = mix(hexc("5E8A7E"), hexc("8AB2A4"), smooth(.3, .8, tn(u, v, 10.0, 9041)))
    out = mix(out, hexc("C4E2D6"), smooth(.5, .0, np.hypot(u - .5, (v - .45) * .9)) * .5)
    out = mix(out, hexc("A8CCC0"), smooth(.6, .7, tn(u, v, 22.0, 9042)) * .3)
    out = mix(out, hexc("4E9A88"), smooth(.07, .0, np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))) * .6)
    return np.clip(out, 0, 1)


def roof(p, n, u, v):
    out = limestone(9043)(p, n, u, v)
    out = mix(out, hexc("B8A47E"), smooth(.6, 1.0, v) * .25)
    return np.clip(out, 0, 1)


def eave(p, n, u, v):
    """The eave band: stone with a brass strip along its top edge (seen from above as the brass frame round the roof)."""
    out = limestone(9044)(p, n, u, v)
    br = verdigris(9045)(p, n, u, v)
    return np.clip(mix(out, br, v < .45), 0, 1)


def chestnut(seed):
    """Weathered chestnut post (lathe: a from the top down, b round): dark brown, long splits, grey-green lichen, moss low."""
    def fn(p, n, a, b):
        out = mix(hexc("4A3020"), hexc("7E5636"), smooth(.3, .7, tn(a * .3, b, 12.0, seed, 2)))
        out = mix(out, hexc("A07448"), smooth(.68, .85, tn(a, b, 8.0, seed + 1)) * .4)
        w = b * 15 + .7 * (tn(a, b, 2.0, seed + 2, 2) - .5)
        f = w - np.floor(w)
        crack = smooth(.07, .02, np.minimum(f, 1 - f)) * smooth(.3, .5, tn(a * 3, b, 3.0, seed + 3))
        out = mix(out, hexc("1C1008"), crack * .85)
        lich = smooth(.7, .76, tn(a, b, 5.0, seed + 4))
        out = mix(out, hexc("8E9A7E"), lich * .75)
        out = mix(out, hexc("C4CCB4"), lich * smooth(.5, .8, tn(a, b, 30.0, seed + 5)) * .3)
        out = mix(out, hexc("566A22"), smooth(.85, .98, a) * smooth(.4, .6, tn(a, b, 5.0, seed + 6)) * .8)
        return np.clip(out, 0, 1)
    return fn


def board(seed, mark):
    """The arrow board (u along x, v down; 0.86 x 0.37 m): brown chestnut grain along the board, lichen thicker at the broken
    left end, and on the front a yellow ochre mushroom, its paint crazed and flaking."""
    x0, y0, w, h = BOARD_BOX

    def fn(p, n, u, v):
        X, Y = u * w, v * h
        out = mix(hexc("5A3A22"), hexc("8E6640"), smooth(.3, .7, tn(u * .4, v, 10.0, seed, 2)))
        lines = smooth(.05, .0, np.abs(((v * 16 + 1.5 * tn(u, v, 1.5, seed + 1)) % 1) - .5) - .45)
        out = mix(out, hexc("2E1C10"), lines * .6)
        out = mix(out, hexc("B08A5C"), smooth(.7, .85, tn(u, v, 10.0, seed + 2)) * .35)
        lich = smooth(.7, .76, tn(u, v, 5.0, seed + 3) + .22 * smooth(.25, .0, u))
        out = mix(out, hexc("9AA488"), lich * .75)
        out = mix(out, hexc("CCD4BC"), lich * smooth(.5, .8, tn(u, v, 40.0, seed + 4)) * .3)
        out = mix(out, hexc("3A2414"), smooth(.05, .0, np.minimum(v, 1 - v)) * .5)
        if mark:
            cx, cy = .44, .19
            rough = .012 * (tn(u, v, 20.0, seed + 5) - .5)
            cap = (np.hypot((X - cx) / .135, (Y - cy) / .088) < 1 + rough * 6) & (Y < cy + .004 + rough)
            k = np.clip((Y - cy) / .115, 0, 1)
            stem = (np.abs(X - cx - .006 * k) < .024 + .012 * k + rough) & (Y > cy - .01) & (Y < cy + .115 + rough)
            paint = cap | stem
            craze = np.abs(tn(u, v, 34.0, seed + 6, 1) - .5) < .05
            flake = smooth(.7, .76, tn(u, v, 16.0, seed + 7))
            col = mix(hexc("D0B06A"), hexc("E6CC8C"), smooth(.3, .7, tn(u, v, 12.0, seed + 8)))
            out = mix(out, col, (paint & ~craze) * (1 - flake) * .95)
            out = mix(out, hexc("7A5A28"), (paint & craze) * .55)
        return np.clip(out, 0, 1)
    return fn


def rust(p, n, u, v):
    """The square nail head: rust brown with dark pits and a lighter worn crown."""
    out = mix(hexc("5A2E18"), hexc("9A5A30"), smooth(.3, .7, tn(u, v, 6.0, 9111)))
    out = mix(out, hexc("2A160C"), smooth(.62, .75, tn(u, v, 16.0, 9112)) * .7)
    out = mix(out, hexc("C08050"), smooth(.3, .0, np.hypot(u - .45, v - .4)) * .35)
    out = mix(out, hexc("3A1E10"), smooth(.12, .0, np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))) * .6)
    return np.clip(out, 0, 1)


def cloth(p, n, a, b):
    """Faded brick-red cotton: folds across the band, lighter worn patches."""
    out = mix(hexc("8A3628"), hexc("B85A44"), smooth(.3, .7, tn(a, b, 6.0, 9101)))
    fold = .5 + .5 * np.sin(TAU * (a * 6 + .3 * tn(a, b, 2.0, 9102)))
    out = out * (.75 + .3 * fold)[:, None]
    out = mix(out, hexc("D89078"), smooth(.7, .85, tn(a, b, 9.0, 9103)) * .3)
    return np.clip(out, 0, 1)


def draw_tuft(w, h, seed):
    """A moss tuft seen from the side (foot at the bottom): many feathery sprigs, deep green low, yellow green tips."""
    cv = Canvas(w, h)
    rng = np.random.default_rng(seed)
    for _ in range(30):
        x0 = rng.uniform(.06, .94) * w
        L = h * rng.uniform(.4, .95) * math.sin(math.pi * x0 / w) ** .5
        lean = rng.uniform(-.3, .3)
        line(cv, [(x0, h, 1.1), (x0 + lean * L, h - L, .5)], hexc("33481A"))
        for k in range(7):
            t = (k + 1) / 8
            x, y = x0 + lean * L * t, h - L * t
            col = mix(hexc("3E5418"), hexc("B8CC4C"), t ** 1.2)
            for sd in (-1, 1):
                line(cv, [(x, y, .7), (x + sd * rng.uniform(2, 5), y - rng.uniform(1, 3.5), .45)], col)
        disc(cv, x0 + lean * L, h - L, 1.5, hexc("CCDC64"))
    return cv.bleed()


def heartwood(p, n, u, v):
    """The torn face (planar, the middle at .5, .5): pale heartwood with growth rings, a few dark checks from the middle, the
    sapwood ring darker and redder next to the bark."""
    r = np.hypot(u - .5, v - .5) * 2
    rings = .5 + .5 * np.sin(TAU * r * 11 + 1.5 * tn(u, v, 3.0, 9059))
    out = mix(hexc("D8B880"), hexc("F0DCB0"), smooth(.3, .7, tn(u, v, 6.0, 9060)))
    out = mix(out, hexc("A8804C"), (1 - rings) ** 3 * .6)
    th = np.arctan2(v - .5, u - .5)
    check = smooth(.04, .0, np.abs(((th / TAU * 7 + .3 * tn(u, v, 2.0, 9061)) % 1) - .5) - .46) * smooth(.15, .5, r)
    out = mix(out, hexc("4A3018"), check * .7)
    out = mix(out, hexc("9A5434"), smooth(.82, .95, r) * .75)
    out = mix(out, hexc("5A3020"), smooth(.03, .0, np.abs(r - .5)) * .3)
    return np.clip(out, 0, 1)


def fibre(p, n, u, v):
    """Torn heartwood splinters (u from the foot to the tip, v round): pale cream fibres along them, dark grooves between,
    lighter tips."""
    out = mix(hexc("C8A470"), hexc("ECD6AA"), smooth(.3, .7, tn(u * .2, v, 24.0, 9062, 1)))
    groove = smooth(.06, .0, np.abs(((v * 18 + .5 * tn(u, v, 3.0, 9063)) % 1) - .5) - .44)
    out = mix(out, hexc("6A4A28"), groove * .55)
    out = mix(out, hexc("FFF0D0"), smooth(.6, 1.0, u) * .35)
    out = mix(out, hexc("8A6038"), smooth(.25, .0, u) * .35)
    return np.clip(out, 0, 1)


def draw_patch(w, h, seed):
    """A cushion of moss seen from above: an irregular blob packed with little sprigs, yellow green on top, darker at the
    edge, a fringe of loose sprigs round it."""
    cv = Canvas(w, h)
    rng = np.random.default_rng(seed)
    Y, X = np.mgrid[0:h, 0:w] + .5
    q = np.hypot((X - w / 2) / (w * .44), (Y - h / 2) / (h * .42))
    wob = tn((X / w).ravel(), (Y / h).ravel(), 4.0, seed).reshape(X.shape)
    m = q < .78 + .45 * (wob - .5)
    base = mix(hexc("3A5218"), hexc("7A9A2E"), smooth(.3, .7, tn((X / w).ravel(), (Y / h).ravel(), 10.0, seed + 1).reshape(X.shape)))
    base = mix(base, hexc("2A3C12"), smooth(.4, 1.0, q) * .6)
    cv.rgb[m] = base[m]
    cv.a[m] = 1
    for _ in range(170):
        x, y = rng.uniform(.06, .94) * w, rng.uniform(.06, .94) * h
        qq = math.hypot((x - w / 2) / (w * .44), (y - h / 2) / (h * .42))
        if qq > 1.0:
            continue
        col = mix(hexc("9AB43C"), hexc("C8DC5C"), rng.uniform())
        col = mix(col, hexc("4A6420"), min(qq, 1) * .5)
        a = rng.uniform(0, TAU)
        for k in range(3):
            b = a + k * TAU / 3
            line(cv, [(x, y, .8), (x + math.cos(b) * 3.2, y + math.sin(b) * 3.2, .4)], col)
        disc(cv, x, y, 1.1, col)
    return cv.bleed()


def draw_fungus(w, h, seed, inner, mid, outer):
    """A bracket fungus seen from above (the foot against the bark at the bottom): a half disc with a wavy edge, dark brown at
    the foot, rust orange to amber growth bands, a pale cream rim."""
    cv = Canvas(w, h)
    Y, X = np.mgrid[0:h, 0:w] + .5
    th = np.arctan2(h - Y, X - w / 2)
    edge = 1 + .05 * np.sin(th * 9 + seed) + .03 * np.sin(th * 17 + 2 * seed)
    k = np.hypot((X - w / 2) / (w * .48), (h - Y) / (h * .94)) / edge
    m = k < 1
    bands = .5 + .5 * np.sin(k * 30 + 2 * np.sin(th * 5 + seed))
    col = mix(hexc(inner), hexc(mid), smooth(.0, .45, k))
    col = mix(col, hexc(outer), smooth(.45, .82, k) * .85)
    col = col * (.82 + .24 * bands)[..., None]
    col = mix(col, hexc("F0DCA8"), smooth(.88, .95, k))
    cv.rgb[m] = np.clip(col[m], 0, 1)
    cv.a[m] = 1
    return cv.bleed()


def draw_tail(w, h, seed):
    """A tail of faded red cotton hanging down (the knot at the bottom, v 1; the frayed end at the top): folds along it, two
    worn holes, loose threads at the end."""
    cv = Canvas(w, h)
    rng = np.random.default_rng(seed)
    Y, X = np.mgrid[0:h, 0:w] + .5
    half = w * (.46 + .03 * np.sin(Y / h * 7 + seed))
    m = np.abs(X - w / 2) < half
    fray = h * (.1 + .06 * tn((X / w).ravel(), np.full(X.size, .3), 6.0, seed).reshape(X.shape))
    threads = (X.astype(int) % 3 == 0) & (Y > fray - h * .07)
    m = m & ((Y > fray) | threads)
    for _ in range(2):
        cx, cy = rng.uniform(.3, .7) * w, rng.uniform(.25, .7) * h
        m = m & (np.hypot((X - cx) / (w * .09), (Y - cy) / (h * .025)) > 1)
    fold = .5 + .5 * np.sin(X / w * TAU * 1.5 + Y / h * 2 + seed)
    col = mix(hexc("8A3628"), hexc("BE624A"), fold)
    col = mix(col, hexc("D89078"), smooth(.6, .8, tn((X / w).ravel(), (Y / h).ravel(), 8.0, seed + 1).reshape(X.shape)) * .35)
    col = mix(col, hexc("5A2018"), smooth(.85, 1.0, np.abs(X - w / 2) / half) * .5)
    cv.rgb[m] = np.clip(col[m], 0, 1)
    cv.a[m] = 1
    return cv.bleed()


OPAQUE = dict(
    log=[("bark", 512, 256, P.bark(9051, lambda u, v: smooth(.24, .1, np.minimum(v, 1 - v)) * smooth(.4, .56, tn(u, v, 3.0, 9052)),
                                    shade=1.15)), ("endgrain", 128, 128, heartwood), ("fibre", 128, 64, fibre),
         ("splinter", 128, 128, P.paint_splinter), ("rock", 256, 128, grey_rock(9053))],
    jetty=[("plank0", 384, 64, painted_wood(9061)), ("plank1", 384, 64, painted_wood(9062)), ("plank2", 384, 64, painted_wood(9063)),
           ("beam", 384, 48, painted_wood(9064, (1.76, .15), nails=False)), ("post", 384, 128, post_wood),
           ("postend", 64, 64, end_grain("6E685E", "A8A294", 9065, .3)), ("bolt", 16, 16, iron(9066, .5)),
           ("rope", 64, 64, rope_paint("C8B48A", "5E5038", "EEE2C0", 9067)),
           ("ropeblue", 64, 64, rope_paint("2E4C8E", "141E3A", "6E8CC8", 9068))],
    lamp=[("step1", 256, 64, limestone(9071)), ("step2", 256, 32, limestone(9072)), ("step3", 192, 32, limestone(9073)),
          ("pedestal", 128, 64, pedestal), ("collar", 96, 16, limestone(9074)), ("shaft", 64, 320, shaft),
          ("capital", 128, 32, limestone(9075)), ("sill", 160, 24, limestone(9076)), ("eave", 192, 16, limestone(9044)),
          ("roof", 192, 80, roof), ("bevel", 128, 16, limestone(9077)), ("stonetop", 128, 128, limestone(9078)),
          ("glass", 128, 128, lamp_glass), ("brassrail", 160, 16, verdigris(9079)), ("brasspost", 16, 128, verdigris(9080)),
          ("brassplate", 32, 32, verdigris(9081)), ("rivet", 16, 16, P.worn_gold(9082)), ("brassknob", 32, 32, verdigris(9083))],
    sign=[("postwood", 384, 96, chestnut(9091)), ("postend", 64, 64, end_grain("6A4A30", "A07A52", 9092, .2)),
          ("boardfront", 512, 224, board(9093, True)), ("boardback", 256, 112, board(9094, False)),
          ("boardedge", 256, 16, chestnut(9095)), ("nail", 32, 32, rust), ("cloth", 128, 32, cloth),
          ("signstone", 128, 64, grey_rock(9097, .9, ("564E44", "857A6A")))])
CARDS = dict(log=[("tuft_a", 96, 64, lambda w, h: draw_tuft(w, h, 9055)), ("tuft_b", 96, 64, lambda w, h: draw_tuft(w, h, 9056)),
                  ("patch_a", 128, 96, lambda w, h: draw_patch(w, h, 9057)), ("patch_b", 128, 96, lambda w, h: draw_patch(w, h, 9058)),
                  ("fungus_under", 96, 64, lambda w, h: draw_fungus(w, h, 3, "6A4A2A", "A8885A", "BCA070")),
                  ("fungus_a", 96, 64, lambda w, h: draw_fungus(w, h, 1, "5A2E10", "C8641C", "E8A040")),
                  ("fungus_b", 96, 64, lambda w, h: draw_fungus(w, h, 2, "4A2810", "B85A1A", "DC9436"))],
             jetty=[], lamp=[],
             sign=[("tail_a", 48, 160, lambda w, h: draw_tail(w, h, 9098)), ("tail_b", 48, 160, lambda w, h: draw_tail(w, h, 9099))])
P.OPAQUE.update(OPAQUE)
P.CARDS.update(CARDS)
P.SIZES.update(log=1024, jetty=1024, lamp=1024, sign=1024)
P.NAMES.update(log=dict(main="MazeLog_Bark", card="MazeLog_Moss"),
               jetty=dict(main="LakeJetty_Wood"),
               lamp=dict(main="CorridorLamp_Stone", glow="CorridorLamp_Glass"),
               sign=dict(main="BountySign_Wood", card="BountySign_Cloth"))
PROPS = dict(log=(maze_log, "maze-log"), jetty=(lake_jetty, "lake-jetty"), lamp=(corridor_lamp, "corridor-lamp"),
             sign=(bounty_sign, "bounty-sign"))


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
