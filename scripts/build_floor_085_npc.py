"""Floor 85 townspeople after the reviewed 2D sheets (heqing, cenzhou, shaoheng; the
fisher, the vendor and the child). Made the way the floor 24 folk are (build_floor_024_folk.py: CC0 base
bodies, garments that fit themselves, one painted picture, a skeleton with Idle, Walk, Talk and Wave), then brought down
to the budget of floor 85 and given three face shapes.

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_085_npc.py [-- name ...]

Out: $FLOOR085_MODEL_DIR (default: <tmp>/floor-085-models)/npc/npc_<name>.glb (<= 6000 triangles) and npc_<name>_low.glb (<= 2500), each <= 3 MB
with one picture <= 500 KB. Face shapes on every mesh of the head: Blink, Smile (the smile of the base body on top of
the slight one painted in), Worry (inner brows up, outer ends and the mouth corners down).
"""
import tempfile
from pathlib import Path
import math
import os
import sys

import bpy
import numpy as np
from mathutils.kdtree import KDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_floor_024_folk as folk  # noqa: E402
from build_floor_024_folk import make, naked, skirts, waist  # noqa: E402
from build_floor_024_crowd import hidden_faces  # noqa: E402
from floor_024_folk_kit import BONES, bump, ease, mix  # noqa: E402
from floor_024_kit import rgb  # noqa: E402
from floor_024_folk_kit import rough, shadow  # noqa: E402
from floor_024_folk_wear import even, shadow_hex  # noqa: E402
from floor_024_folk_trades import tube  # noqa: E402
from floor_024_folk_people import LOOSE, PEOPLE as P24, fingers, look_around, play, watch  # noqa: E402
from floor_024_folk_trades import belt, box, hat, long_sleeves, scarf, straw_hat, under_cap  # noqa: E402
from floor_024_folk_wear import (apron, bodice, boots, bun_hair, moustache, puffed_sleeves, rolled_sleeves, shawl, shirt, short_hair,  # noqa: E402
                                 skirt, solid, trousers, waistcoat, basket, cloth, hair_rect, hair_base, leather, levels)
from mathutils import Vector  # noqa: E402
from floor_024_kit import export  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(os.environ.get("FLOOR085_MODEL_DIR") or Path(tempfile.gettempdir()) / "floor-085-models") / "npc"
FINE, FAR = 6000, 2500
FACE_SHARE = (.50, .42)  # of the triangles, kept for the head (face, hair, hat): it is what is looked at
HAIR_SHARE = (.42, .40)  # of the head, at most, for the locks of hair
CURRENT = {}


# =====================================================================
# grown-up faces: the base bodies have round young faces
# =====================================================================

import floor_024_folk_kit as kit  # noqa: E402
import floor_024_folk_wear as wear  # noqa: E402

_BASE_FACE = kit.Body._face


def _face(self, p, face):
    """The base reshaping, then for face["cheek"]: cheekbones out, the cheek below them in, a clear corner of the jaw."""
    p = _BASE_FACE(self, p, face)
    c = face.get("cheek", 0)
    if not c:
        return p
    m = self.mark
    level = ease(m["chin"] - .05, m["chin"] - .015, p[:, 2])
    front = ease(m["eye"][1] + .05, m["eye"][1] + .02, p[:, 1])
    for side in (1, -1):
        out = np.zeros_like(p)
        out[:, 0] = side * (.0030 * bump(p, [side * (m["eye"][0] + .014), m["eye"][1] + .012, m["eye"][2] - .016], (.016, .02, .011))
                            - .0040 * bump(p, [side * (m["eye"][0] + .004), m["eye"][1] + .006, m["mouth"][2] + .010], (.014, .02, .013))
                            + .0022 * bump(p, [side * (m["eye"][0] + .016), m["eye"][1] + .030, m["mouth"][2] - .020], (.012, .02, .010)))
        out[:, 0] *= (np.sign(p[:, 0]) == side)
        p = p + c * out * (level * front)[:, None]
    return p


kit.Body._face = _face
HAIR_ROWS = 6  # rings along a lock at most: the hair is made at about the triangles it keeps, not cut down to shards
SHELL = np.array([(-1, 0), (-.62, .78), (0, 1), (.62, .78), (1, 0)])  # the lock across: a round back, flat on the head


def lean_lock(self, path, width, thick, rect, span, rows=11, centre=None, root=.55, tip=.06, w="Head", sizes=None, core=None):
    """Figure.lock with a round shell across instead of a sharp lens, and few rings: a clump of hair that stays round
    with few triangles. Its part is marked as hair, which the triangle count spares."""
    from floor_024_kit import spline
    from floor_024_folk_kit import length, unit
    rows = min(rows, HAIR_ROWS)
    core = core if core is not None else self.body.heart if centre is None else centre
    k = np.asarray(path, float)
    p = spline(np.c_[np.r_[0, np.cumsum(length(np.diff(k, axis=0)))], k], rows)
    d = unit(np.gradient(p, axis=0))
    out = p - core
    out = unit(out - d * np.einsum("ni,ni->n", out, d)[:, None])
    side = np.cross(d, out)
    size = np.interp(np.linspace(0, 1, rows), *(sizes or ([0, .22, .6, .85, 1], [root, 1, .92, .55, tip])))[:, None, None]
    high = np.interp(np.linspace(0, 1, rows), [0, .25], [.35, 1])[:, None, None]
    g = p[:, None] + (side[:, None] * SHELL[None, :, :1] * width + out[:, None] * SHELL[None, :, 1:] * thick * high) * size
    # one more ring, small and a little beyond the end, so that the lock ends round and not in an open tube or a point
    end = p[-1] + d[-1] * thick * .45 * size[-1, 0, 0] + out[-1] * thick * .35 * size[-1, 0, 0]
    g = np.concatenate([g, (end + (g[-1] - g[-1].mean(0)) * .35)[None]])
    placed = g if centre is not None else self.body.on_head(g.reshape(-1, 3)).reshape(g.shape)
    self.grid(placed, rect, w, closed=True, q=g, span=span, flip=True)
    part = self.parts[-1]
    part["n"] = unit(part["n"] * .4 + unit(part["q"] - core) * .6)
    part["hair"] = True


kit.Figure.lock = lean_lock


def mark_hair(obj, f):
    """A vertex group "Hair" over the locks of the Body mesh (its points are the parts of the Body node in order)."""
    at, ids = 0, []
    for part in f.parts:
        if part["node"] != obj.name:
            continue
        if part.get("hair"):
            ids += range(at, at + len(part["p"]))
        at += len(part["p"])
    g = obj.vertex_groups.new(name="Hair")
    g.add([int(i) for i in ids], 1.0, "REPLACE")


_BASE_PAINT = wear.face_paint


def face_paint(f, look, neck=False):
    """The base face paint with, for look["cel"], a clean shadow down the sides of the face under the cheekbones and along
    the jaw, as the sheets draw a grown face."""
    paint0 = _BASE_PAINT(f, look, neck)
    cel = look.get("cel", 0)
    if neck:
        return paint0
    m = f.body.mark
    base, dark = wear.skin_tones(look)

    def paint(s):
        out = paint0(s)
        x, z = np.abs(s.q[:, 0]), s.q[:, 2]
        edge = np.interp(z, [m["chin"] + .004, m["mouth"][2] - .012, m["mouth"][2] + .006, m["eye"][2] - .020, m["eye"][2] - .010],
                         [.010, .036, .050, .058, .075])
        side = ease(-.0015, .0015, x - edge) * ease(m["eye"][2] - .008, m["eye"][2] - .020, z) * ease(-.3, .1, -s.n[:, 1] + .9)
        out = mix(out, dark, cel * .35 * side)
        # the shadow painted on the upper lids becomes a smudge on a shut eye: half of it away
        lid = bump(np.c_[x, z], [m["eye"][0] - .002, m["eye"][2] + .0125], (.018, .0042))
        return mix(out, base, .5 * lid * ease(.02, -.02, s.q[:, 1]))
    return paint


wear.face_paint = face_paint
BIG_EYES = dict(iris_k=1.10)


# =====================================================================
# who they are
# =====================================================================

MALE_ARMS = dict(leftUpperArm=(0, 73, 0), leftLowerArm=(-16, -3, 0), leftHand=(8, 8, 8), leftUpperLeg=(0, -6, 0), leftLowerLeg=(1, 3, 0)) | fingers("left", LOOSE)
FEMALE_ARMS = dict(leftUpperArm=(0, 72, 0), leftLowerArm=(-14, -3, 0), leftHand=(8, 8, 8), leftUpperLeg=(0, -4, 0), leftLowerLeg=(0, 3, 0)) | fingers("left", LOOSE)
HAIRLINE_F = ((0, 42), (40, 38), (62, 22), (78, 8), (100, 2), (125, -26), (180, -42))
HAIRLINE_M = ((0, 44), (40, 40), (62, 22), (80, 6), (100, -4), (125, -30), (180, -44))

PEOPLE = {
    # He Qing, the gardener: white kerchief, low bun, rust bodice, olive apron with three pockets, brown skirt. 162 cm.
    "heqing": dict(
        base="female", glance=1, work=watch, height=1.62,
        build=dict(hips=(1.02, 1.02, 1), spine=(1.04, 1.06, 1.01), chest=(1.02, 1.02, 1.01), neck=(1, 1, .78), head=(.97, .97, .97),
                   leftUpperArm=(1.0, 1.06, 1.06), leftLowerArm=(1.0, 1.06, 1.06), leftUpperLeg=(1.04, 1.04, 1.03), leftLowerLeg=(1.02, 1.02, 1.03)),
        pose=FEMALE_ARMS,
        face=dict(eyes=(1.02, .94), jaw=.95, width=.96, chin=.014, nose=.005, flat=.20, cheek=.7),
        look=dict(skin="F0C6A6", blush="E08670", rosy=.40, freckles=.8, lips="C46A5E", lip=.5, line="8A4A3A", smile=.55, crease=.0044,
                  iris=("6A4A26", "B88C52", 1.10), cel=.8, gaze=.08, near=.04, lash=dict(color="3A2420", wide=.0038, low=.0008, wing=.0042),
                  brow=dict(color="55321E", line=((-.020, .0170, .0024), (-.006, .0205, .0036), (.010, .0212, .0032), (.024, .0172, .0010))),
                  hair=dict(dark="5A3420", mid="8A5634", light="C08C5E"), hairline=HAIRLINE_F, bare=dict(neck=(.050, .050, .054, .035), arm=.40))),
    # Cen Zhou, who walks the roads: blue hooded capelet, ochre neckerchief, beige tunic, grey trousers. 176 cm.
    "cenzhou": dict(
        base="male", glance=-1, work=look_around, height=1.76,
        build=dict(hips=(1.0, 1.02, 1.0), spine=(1.0, 1.04, 1.0), chest=(1.02, 1.04, 1.0), upperChest=(1.04, 1.04, 1.0), neck=(1.04, 1.04, .92), head=(.98, .98, .99),
                   leftUpperArm=(1, 1.06, 1.06), leftLowerArm=(1, 1.06, 1.06), leftUpperLeg=(1.04, 1.04, 1.02), leftLowerLeg=(1.04, 1.04, 1.02)),
        pose=MALE_ARMS,
        face=dict(eyes=(1.04, .90), sink=.001, jaw=.96, width=.97, chin=.018, nose=.007, nostrils=.3, ears=.004, cheek=1.0),
        look=dict(skin="E6B48E", blush="D07A5E", rosy=.26, lips="B06A58", lip=.4, line="7E4836", smile=.5, crease=.0046,
                  iris=("3A4656", "8EA4BE", 1.10), cel=1.0, gaze=.08, near=.04, lash=dict(color="221A1A", wide=.0036, low=.0008, wing=.0034, shape=[.7, .95, 1, .85]),
                  brow=dict(color="2E221C", line=((-.020, .0180, .0026), (-.008, .0205, .0034), (.008, .0210, .0030), (.024, .0170, .0006))),
                  hair=dict(dark="3A281E", mid="5E4430", light="94724F"), hairline=HAIRLINE_M, bare=dict(neck=(.060, .030, .052, .02), arm=.44))),
    # Shao Heng, the stonemason: grey hair and short beard, slate shirt, leather apron, dark trousers. 181 cm, broad.
    "shaoheng": dict(
        base="male", glance=1, work=watch, height=1.81,
        stance={"Spine": (-1, 0, 0), "Head": (0, 0, 2)},
        build=dict(hips=(1.12, 1.14, 1.0), spine=(1.16, 1.24, 1.0), chest=(1.20, 1.20, 1.0), upperChest=(1.24, 1.16, 1.0), neck=(1.26, 1.20, .92), head=(1, 1, 1),
                   leftShoulder=(1.20, 1.1, 1.1), leftUpperArm=(1.03, 1.32, 1.32), leftLowerArm=(1.03, 1.28, 1.28), leftHand=(1.08, 1.16, 1.22),
                   leftUpperLeg=(1.18, 1.16, 1.0), leftLowerLeg=(1.16, 1.16, 1.0)),
        pose=MALE_ARMS,
        face=dict(eyes=(.96, .78), sink=.003, jaw=1.10, width=1.03, chin=.016, nose=.009, nostrils=.3, ears=.006, cheek=1.2, beard=dict(full=.0055)),
        look=dict(skin="C68A62", blush="AE5A40", rosy=.26, lips="94564A", lip=.3, line="6A3628", age=.85, smile=.2, crease=.0054,
                  iris=("4A3A2A", "A08260", 1.04), cel=1.0, gaze=.12, near=.03, lash=dict(color="2A2220", wide=.0030, low=.0007, wing=.0018, shape=[.6, .9, 1, .8]),
                  brow=dict(color="8A8680", line=((-.020, .0160, .0034), (-.008, .0172, .0048), (.008, .0168, .0044), (.024, .0118, .0012))),
                  hair=dict(dark="77746E", mid="A8A49B", light="D6D2C8"), hairline=HAIRLINE_M,
                  beard=dict(full=.0055, color="A4A098", light="DAD6CC"), bare=dict(neck=(.060, .030, .054, .02), arm=.60))),
    # The fisher: straw hat, grey beard, blue-grey tunic, a net over the shoulder. 168 cm.
    "fisher": dict(
        base="male", glance=-1, work=look_around, height=1.68,
        stance={"Spine": (3, 0, 0), "Chest": (2, 0, 0), "Head": (-2, 0, 0)},
        build=dict(hips=(1.10, 1.14, 1), spine=(1.14, 1.26, 1), chest=(1.12, 1.18, 1), upperChest=(1.12, 1.12, 1), neck=(1.16, 1.12, .92), head=(1, 1, 1),
                   leftUpperArm=(1.0, 1.20, 1.20), leftLowerArm=(1.0, 1.18, 1.18), leftUpperLeg=(1.14, 1.12, 1), leftLowerLeg=(1.12, 1.12, 1)),
        pose=MALE_ARMS,
        face=dict(eyes=(.96, .78), sink=.003, jaw=1.04, width=1.02, chin=.014, nose=.010, nostrils=.35, ears=.008, cheek=1.0, beard=dict(full=.0070)),
        look=dict(skin="D9A27C", blush="C4664C", rosy=.40, lips="A0604E", lip=.3, line="74402F", age=1.0, smile=1.1, crease=.0056,
                  iris=("4E5A62", "A6B6BE", 1.04), cel=.9, gaze=.12, near=.03, lash=dict(color="3A3230", wide=.0028, low=.0007, wing=.0016, shape=[.6, .9, 1, .8]),
                  brow=dict(color="A8A296", line=((-.020, .0172, .0032), (-.008, .0182, .0046), (.008, .0178, .0042), (.024, .0110, .0012))),
                  hair=dict(dark="77736A", mid="A6A196", light="D8D3C6"), hairline=HAIRLINE_M,
                  beard=dict(full=.0070, color="A8A296", light="E0DBCE"), bare=dict(neck=(.060, .030, .052, .02), arm=.42))),
    # The vendor: terracotta kerchief, rust bodice, olive skirt, cream apron, a basket of fruit. 164 cm.
    "vendor": P24["matron"] | dict(
        height=1.64, glance=1,
        face=dict(eyes=(1.02, .92), jaw=1.0, width=1.0, chin=.012, nose=.003, flat=.35, cheek=.6),
        look=P24["matron"]["look"] | dict(cel=.7, lash=dict(color="2E2020", wide=.0036, low=.0008, wing=.0040),skin="EDBE9C", blush="E07C66", rosy=.42, lips="C4625A", smile=1.0,
                                          iris=("4A3020", "946A44", 1.0), brow=dict(color="3E281E", line=((-.020, .0178, .0016), (-.006, .0210, .0026), (.010, .0212, .0021), (.023, .0155, .0004))),
                                          hair=dict(dark="2E1C16", mid="4A3024", light="7C5844"))),
    # The child: ochre hooded capelet, cream shirt, green breeches, a small backpack. 132 cm.
    "child": P24["child"] | dict(
        height=1.32, carries="", work=play, swing=22,
        pose=P24["child"]["pose"] | dict(rightUpperArm=(0, -70, 0), rightLowerArm=(-16, 0, 0), rightHand=(6, -6, -8)) | fingers("right", LOOSE),
        look=P24["child"]["look"] | dict(hair=dict(dark="6A4026", mid="9C6A40", light="D4A06C"), iris=("5A3A1E", "B88A50", 1.10), freckles=.3,
                                         lash=dict(color="46281C", wide=.0034, low=.0007, wing=.0032))),
}
PEOPLE["child"].pop("wave_side", None)


# =====================================================================
# what they wear
# =====================================================================

def plain_top(f, color, bound, deep=.05, hem=.085, room=1.0):
    """A long shirt or tunic body without buttons, its lower half from skirts()."""
    return waistcoat(f, color, deep=deep, hem=hem, count=0, sign=lambda s: [], bound=bound, room=room)


def kerchief(f, hair, color, trim):
    """A square kerchief folded to a triangle: close over the crown, its edge above the bun, knotted at the nape with
    the point and both ends hanging. hair: the parts that have to stay under it."""
    b = f.body
    paint = cloth(color, lambda s: .22 * ease(.3, .8, np.sin(s.u * 2 * np.pi * 5 + 3 * np.sin(s.v * 5))) * ease(.15, .6, s.v),
                  lambda s: [(trim, .9 * ease(.06, .03, s.v))])
    before = len(f.parts)
    hat(f, [(-.006, 1.0, .010), (-.010, 1.0, .016), (.0, 1.0, .015), (.02, 1.0, .013), (.05, .97, .013), (.08, .84, .012), (.10, .6, .010), (.112, .3, .006),
            (.116, .02, 0)], f.rect(260, 110, paint), front=34, back=-16, rows=14, cols=32, wave=lambda a, k: .003 * np.cos(a * 7) * k)
    # the kerchief itself, not the round cap hat() closes its top with
    under_cap(f, hair, f.parts[before], gap=.012)
    knot = b.skull_at(180, -14, .020)  # at the back edge, which comes down over the back of the head to the bun
    rect = f.rect(120, 90, paint)
    # the point, hanging down the back of the head over the bun
    g = np.array([[knot + [x * .050 * (1 - t) + .004 * math.sin(7 * t), .012 + .028 * t, -.012 - .095 * t] for x in np.linspace(-1, 1, 5)] for t in np.linspace(0, 1, 6)])
    f.grid(b.on_head(g.reshape(-1, 3)).reshape(g.shape), rect, "Head", q=g, flip=False)
    for side in (1, -1):  # the two ends of the knot
        g = np.array([[knot + [side * (.006 + .040 * t), .016 + .006 * t, -.004 - .040 * t ** 1.3] + np.array([0, 0, 1]) * w * .011 for w in (-1, 0, 1)] for t in np.linspace(0, 1, 5)])
        f.grid(b.on_head(g.reshape(-1, 3)).reshape(g.shape), rect, "Head", q=g, flip=side > 0)
    g = np.array([[knot + [.016 * math.cos(a), .016 + .010 * math.sin(a) ** 2, .014 * math.sin(a) + z] for a in np.linspace(0, 2 * np.pi, 10, endpoint=False)] for z in (-.010, 0, .010)])
    f.grid(b.on_head(g.reshape(-1, 3)).reshape(g.shape), rect, "Head", q=g, closed=True)


def side_locks(f, look, long=.10, wide=.016, pairs=2):
    """Wavy locks before the ears, from the temples to about the chin, as in the sheets."""
    b, rect = f.body, hair_rect(f, look["hair"])
    for s in (1, -1):
        for k in range(pairs):
            top = b.skull_at(s * (36 + 10 * k), 40 - 4 * k, .016)
            mid = b.skull_at(s * (60 + 8 * k), 16 - 2 * k, .019)
            low = b.skull_at(s * (72 + 6 * k), -4, .017)
            path = [top, mid, low, low + [s * .006, -.004, -long * .45], low + [-s * .004, -.008, -long * .8], low + [s * .004, -.006, -long]]
            f.lock(path, wide - .003 * k, .0060, rect, ((k % 3) / 3, (k % 3 + 1) / 3, 0, 1), rows=10, root=.55, tip=.25)


def fluffy_hair(f, look, long=1.0, lift=1.0, curl=1.0, messy=0.0, fringe=((-40, 14), (-24, 8), (-8, 10), (8, 6), (24, 10), (40, 15)),
                ahoge=True, seed=7, wide=1.0, puff=.52):
    """Thick curly hair in clumps, as the sheets draw it: a close layer hides the whole scalp, clumps stand off it in
    rings from the crown down to the nape and the ears, their ends turned in curls; the fringe falls in wavy clumps.
    long: length of the sides and the nape, lift: how far the clumps stand off the head, curl: how much the ends turn,
    messy: ends that flip up and out every way (a boy who never combs), fringe: (degrees to the side, degrees up) of
    each fringe end."""
    b, dice = f.body, np.random.default_rng(seed)
    crown = b.skull_at(180, 74, 0)
    hair_base(f, look, .012, knot=crown)
    rect, n = hair_rect(f, look["hair"]), 0

    def lock(path, w, thick, **kw):
        nonlocal n
        n += 1
        f.lock(path, w * wide, thick, rect, ((n % 3) / 3, (n % 3 + 1) / 3, 0, 1), **kw)

    def out_of(p):
        return (p - b.heart) / np.linalg.norm(p - b.heart)

    def clump(side, up, drop, w, stand):
        root = b.skull_at(side, up, .004)
        a1 = b.skull_at(side * 1.02 + dice.uniform(-4, 4), up - drop * .40, .014 * stand)
        a2 = b.skull_at(side * 1.04 + dice.uniform(-6, 6), up - drop * .80, .022 * stand)
        end = b.skull_at(side * 1.05 + dice.uniform(-6, 6), up - drop, .020 * stand)
        o = out_of(end)
        turn_ = dice.choice([-1, 1])
        flip = messy * dice.uniform(.4, 1.0)
        # the end curls back under (curl) or flips up and out (messy)
        tip = end + o * (.010 * curl + .012 * flip) + np.array([0, 0, .010 * curl * .6 + .020 * flip]) + np.cross(o, [0, 0, 1]) * .010 * turn_ * curl
        # a round end, not a point: the last ring closes it like the end of a thumb
        lock([root, a1, a2, end, tip], w, w * puff, rows=4, sizes=([0, .3, .7, 1], [.65, 1, .95, .62]))
    # rings from the crown down: (degrees up, count, drop in degrees, width, how far they stand)
    for up, count, drop, w, high in ((82, 3, 24, .066, .8), (58, 5, 30, .066, 1.0), (32, 6, 38 * long, .064, 1.1), (8, 6, 42 * long, .060, 1.1)):
        for i in range(count):
            side = -180 + 360 * (i + .5 * (up % 36 > 17)) / count + dice.uniform(-6, 6)
            if abs(side) < 52 and up < 60:
                continue  # the face and the fringe
            stand = lift * high * dice.uniform(.85, 1.15)
            clump(side, up, drop, w, stand)
    # over the ears and at the nape, a last layer that ends low
    for side in (84, 130, 180, -130, -84):
        clump(side + dice.uniform(-4, 4), -4, 30 * long + dice.uniform(-6, 6), .060, lift * .9)
    # the fringe: from the crown forward over the brow, wavy, the ends turned
    for k, (to, up) in enumerate(fringe):
        start = b.skull_at(to * .4, 70, .006)
        mid = b.skull_at(to * .75 + dice.uniform(-4, 4), 52, .024 * lift)
        low = b.skull_at(to + dice.uniform(-3, 3), (52 + up) / 2 + 2, .022 * lift)
        end = b.skull_at(to * 1.08 + np.sign(to) * 4, up, .012)
        tip = end + np.array([np.sign(to) * .008 * curl, -.006, .006 * curl + .014 * messy * dice.uniform(.3, 1)])
        lock([start, mid, low, end, tip], .048, .020, rows=5, sizes=([0, .25, .6, 1], [.55, 1, .95, .55]))
    if ahoge:
        top = b.skull_at(10, 80, .022 * lift)
        lock([top, top + [.002, -.003, .016], top + [.008, -.012, .024], top + [.013, -.018, .020], top + [.011, -.016, .015]], .007, .003, rows=7, root=.7, tip=.2)


def crew_cut(f, look):
    """Short hair all over: the close layer over the whole scalp, short tufts standing on the crown, the sides of short_hair."""
    hair_base(f, look, offset=.008, below=99)
    short_hair(f, look)
    b, rect = f.body, hair_rect(f, look["hair"])
    n = 0
    for up in (44, 58, 72, 86):
        for side in np.arange(-60, 61, 20 if up < 80 else 40) + (10 if up % 28 else 0):
            n += 1
            root = b.skull_at(side, up, .004)
            tip = b.skull_at(side * 1.08, up + 9, .015)
            f.lock([root, (root + tip) / 2 + (tip - root) * [0, 0, .2], tip], .018, .007, rect, ((n % 3) / 3, (n % 3 + 1) / 3, 0, 1), rows=3, root=.8, tip=.35)
    for side in (120, 150, 180, -150, -120):
        root = b.skull_at(side, 40, .004)
        f.lock([root, b.skull_at(side, 30, .012), b.skull_at(side, 20, .009)], .022, .007, rect, (0, 1 / 3, 0, 1), rows=4, root=.8, tip=.35)


def small_pack(f, under, color, strap):
    """A child's small leather backpack with a flap and two straps over the shoulders."""
    b, v, tree = f.body, levels(f.body), solid(*under)
    z = b.follow([[0, .05, v["shoulder"] - .17]])[0][0, 2]
    hit = tree.ray_cast(Vector((0, 1, z)), Vector((0, -1, 0)))[0]
    c = np.array([0, hit.y + .045, z])
    a = np.linspace(0, 2 * np.pi, 16, endpoint=False)
    soft = lambda t: np.sign(t) * np.abs(t) ** .45  # noqa: E731
    g = np.array([[c + [.090 * k * soft(math.sin(t)), -.045 * k * soft(math.cos(t)), h] for t in a]
                  for h, k in ((-.105, .02), (-.105, .80), (-.095, .96), (-.04, 1.04), (.03, 1.0), (.085, .92), (.10, .70), (.105, .02))])
    lid = lambda s: s.v - .58 + .06 * np.cos(s.u * 2 * np.pi)  # noqa: E731
    from floor_024_folk_wear import shadow_hex
    bag = f.rect(160, 90, leather(color, lambda s: [(shadow_hex(color, .45), .9 * np.exp(-(lid(s) / .014) ** 2)),
                                                    ("C9A45C", ease(.05, .035, np.hypot(s.u - .5, s.v - .5) * [1]))]))
    f.grid(g, bag, "Chest", closed=True)
    band = f.rect(24, 120, leather(strap))
    for s in (1, -1):
        top = b.follow([[s * .075, .0, v["shoulder"] + .01]])[0][0]
        hit_front = tree.ray_cast(Vector((s * .075, -1, z - .02)), Vector((0, 1, 0)))[0]
        path = np.array([c + [s * .055, -.040, .085], top + [0, .02, .03], top + [0, -.03, .025], np.array(hit_front) + [0, -.006, 0]])
        from floor_024_folk_trades import tube
        tube(f, path, .009, band, "Chest", 4)


def posed_levels(b):
    """levels() in the rest pose the clothes are built in: the heights taken from the base pose to the posed body
    (for a grown-up they barely move, for the child they drop by a hand's breadth)."""
    v = dict(levels(b))
    for k in ("neck", "shoulder", "chest", "waist", "hips", "knee"):
        x = v["arm"] if k == "shoulder" else 0
        v[k] = float(b.follow([[x, .0, v[k]]])[0][0, 2])
    return v


def worn_since(f, start):
    """The parts made since `start`, as cloth to lay more on."""
    return [(part["p"], part["faces"]) for part in f.parts[start:] if len(part["faces"])]


def onto(tree, point, out, room=.008, reach=.5):
    """A place moved out along `out` to `room` metres off the outside of what is worn."""
    out = np.asarray(out, float) / np.linalg.norm(out)
    hit = tree.ray_cast(Vector(point + out * reach), Vector(-out), reach * 2)[0]
    return np.array(hit) + out * room if hit is not None else np.asarray(point, float)


def wide_trousers(f, color, low, wide=1.0, top=None):
    """Loose trousers that balloon from the hips and gather at `low` (three-quarter length when low is mid-calf)."""
    b, v = f.body, levels(f.body)
    knee = v["knee"]

    def room(q):
        z = q[:, 2]
        out = np.interp(z, [low, low + .025, low + .07, knee - .04, knee + .10, v["hips"] - .07, v["hips"]],
                        [.004, .012 * wide, .026 * wide, .032 * wide, .030 * wide, .018 * wide, .009])
        return out + .003 * rough(q, 22, 4)
    tone = rgb(color)

    def folds(s):
        x, y, z = np.abs(s.q[:, 0]) - .09, s.q[:, 1], s.q[:, 2]
        a = np.arctan2(x, -y)
        k = np.sin(a * 5 + z * 6 + .8 * np.sin(z * 7))
        hem = ease(low + .06, low + .012, z)
        return .55 * np.maximum(ease(.86, .98, k) * ease(low + .02, low + .10, z) * ease(v["hips"], v["hips"] - .2, z), .8 * hem * ease(.5, .95, np.sin(a * 12)))

    def marks(s):
        return [(shadow(tone, .55), .8 * ease(.006, .002, np.abs(s.q[:, 2] - low - .016))), (shadow(tone, .6), .7 * ease(.0012, .0005, np.abs(s.q[:, 1] - .004)) * (np.abs(s.q[:, 0]) > .10))]
    p, _, faces, _ = f.shell(("body",), [lambda q: q[:, 2] - low, lambda q: (top or v["waist"] - .085) - q[:, 2], lambda q: .22 - np.abs(q[:, 0])], room,
                             f.rect(300, 300, cloth(color, folds, marks)), smooth=6, rim=.004)
    return p, faces


SWAP_SHOWN, SWAP_HIDDEN = "Shoe_R_Light", "Boot_R"


def odd_shoes(f, boot, boot_high, shoe, shoe_high):
    """A tall boot on the left foot and a low light shoe on the right, as the sheet of Cen Zhou has them. The right foot
    has both, each its own mesh on the same rig: Shoe_R_Light shown, Boot_R (the pair of the left boot) hidden, so that
    the game can swap them once the side quest of the two left shoes is done."""
    n = len(f.parts)
    boots(f, boot, boot_high, wide=.92, toe=.92)
    half = (len(f.parts) - n) // 2
    for part in f.parts[n + half:]:
        part["p"], part["node"] = part["p"].copy(), SWAP_HIDDEN
    n = len(f.parts)
    boots(f, shoe, shoe_high, sole="7A6A52", wide=.96, toe=.96, short=True)
    half = (len(f.parts) - n) // 2
    del f.parts[n:n + half]
    for part in f.parts[n:]:
        part["p"], part["node"] = part["p"].copy(), SWAP_SHOWN


_bake = kit.Figure._bake


def _bake_apart(self, objects, samples):
    """The hidden boot baked away from the shoe it stands over, or the shoe would come out dark."""
    away = [o for o in objects if o.name == SWAP_HIDDEN]
    for o in away:
        o.location.x += 5
    try:
        return _bake(self, objects, samples)
    finally:
        for o in away:
            o.location.x -= 5


kit.Figure._bake = _bake_apart

PART_GAP = .001  # at least this much between two parts that lie face on face (the eye on the lid, a lock on a lock)


def separate_layers(f):
    """Where a triangle of one part lies on a triangle of another, facing the same way and closer than PART_GAP, the
    later part (the one put on afterwards) is moved off along that normal, on the side it already lies on, so that the
    two do not flicker. The face shapes move with it, so they keep what they do."""
    from mathutils.bvhtree import BVHTree
    pts, tris, owner, base = [], [], [], 0
    for i, part in enumerate(f.parts):
        fc = np.asarray(part["faces"])
        tri = fc if fc.shape[1] == 3 else np.concatenate([fc[:, :3], fc[:, [0, 2, 3]]])
        pts.append(part["p"])
        tris.append(tri + base)
        owner += [i] * len(tri)
        base += len(part["p"])
    pts, tris, owner = np.concatenate(pts), np.concatenate(tris), np.array(owner)
    start = np.cumsum([0] + [len(p["p"]) for p in f.parts])
    a, b, c = pts[tris[:, 0]], pts[tris[:, 1]], pts[tris[:, 2]]
    cross = np.cross(b - a, c - a)
    area = np.linalg.norm(cross, axis=1)
    nrm = cross / np.maximum(area, 1e-20)[:, None]
    cen = (a + b + c) / 3
    bvh = BVHTree.FromPolygons(pts.tolist(), tris.tolist())
    move = np.zeros_like(pts)
    pairs = 0
    for t in np.flatnonzero(area > 1e-10):
        near = set()
        for at in (cen[t], *(cen[t] * .4 + pts[v] * .6 for v in tris[t])):  # the centre and towards each corner
            near |= {u for _, _, u, _ in bvh.find_nearest_range(Vector(at), PART_GAP) if u is not None}
        for u in near:
            if owner[u] == owner[t] or area[u] < 1e-10 or nrm[t] @ nrm[u] < .998:
                continue
            if f.parts[owner[t]]["node"] != f.parts[owner[u]]["node"]:
                continue  # parts of other meshes (a swap pair) are not shown together
            top, low = (t, u) if owner[t] > owner[u] else (u, t)
            if top != t:
                continue  # each pair once, from the later part's triangle
            side = (cen[top] - cen[low]) @ nrm[low]
            # one of the sample points must fall on the other triangle
            A, B, C = pts[tris[low]]
            on = False
            for at in (cen[top], *(cen[top] * .4 + pts[v] * .6 for v in tris[top])):
                q = at - nrm[low] * ((at - A) @ nrm[low])
                if all(np.cross(v - w, q - w) @ nrm[low] >= -1e-9 for w, v in ((A, B), (B, C), (C, A))):
                    on = True
                    break
            if not on:
                continue
            need = PART_GAP - abs(side)
            if need <= 0:
                continue
            step = nrm[top] * need * (1 if side >= -1e-5 else -1)
            for v in tris[top]:
                if np.linalg.norm(step) > np.linalg.norm(move[v]):
                    move[v] = step
            pairs += 1
    for i, part in enumerate(f.parts):
        d = move[start[i]:start[i + 1]]
        if not d.any():
            continue
        part["p"] = part["p"] + d
        for k in part["shapes"]:
            part["shapes"][k] = np.asarray(part["shapes"][k]) + d
    print("NPC layers moved apart:", pairs, "triangle pairs,", int((np.abs(move).sum(1) > 0).sum()), "points")


_object = kit.Figure._object


def _object_apart(self, node):
    if not getattr(self, "_apart", False):
        self._apart = True
        separate_layers(self)
    return _object(self, node)


kit.Figure._object = _object_apart


def npc_export(path, animations=False, extras=False):
    """export(); where there is a hidden swap mesh, with the extras that say so (glTF has no hidden node: the game reads
    userData.visible === false and hides it)."""
    swap = bpy.data.objects.get(SWAP_HIDDEN)
    if swap is not None:
        swap["visible"] = False
        swap["swap_with"] = SWAP_SHOWN
        bpy.data.objects[SWAP_SHOWN]["visible"] = True
        bpy.data.objects[SWAP_SHOWN]["swap_with"] = SWAP_HIDDEN
    export(path, animations=animations, extras=extras or swap is not None)


folk.export = npc_export


def sock(f, side, color, low, high):
    """A knitted sock on one leg (side 1 the left, -1 the right), from the shoe up to below the trousers."""
    tone = rgb(color)
    paint = lambda s: mix(np.broadcast_to(tone, (len(s.u), 3)), shadow(tone, .75), .25 * ease(.2, .7, np.sin(np.arctan2(s.q[:, 0] - side * .09, s.q[:, 1]) * 18)) + .35 * ease(high - .035, high - .012, s.q[:, 2]))  # noqa: E731
    f.shell(("body",), [lambda q: q[:, 2] - low, lambda q: high - q[:, 2], lambda q: side * q[:, 0]], .006, f.rect(90, 120, paint), smooth=3, rim=.003)


def hood(f, under, color, trim, size=1.0, deep=1.0, rise=1.0):
    """A hood down on the back, over the cape: from round the back of the neck it bags out and lies on the shoulders.
    size: how wide and tall the hood is, deep: how far its bag stands out behind."""
    b, v, tree = f.body, posed_levels(f.body), solid(*under)
    z0 = v["neck"] - .035
    # the back of the neck, from the skin: a ray at the cloth alone can miss the back and meet the front of a small body
    skin = b.p[(np.abs(b.p[:, 0]) < .03) & (np.abs(b.p[:, 2] - z0) < .02)]
    back = skin[:, 1].max() if len(skin) else .05
    neck = onto(tree, np.array([0, back, z0]), [0, 1, 0], .0)
    neck = np.array([0, max(neck[1], back + .012), z0])
    rs = float(np.clip((v["neck"] - v["hips"]) / .448, .6, 1.1))  # the ring round the neck, smaller on a child
    rows, cols = 10, 13
    g = np.zeros((rows, cols, 3))
    for i, t in enumerate(np.linspace(0, 1, rows)):
        for j, a in enumerate(np.linspace(-1, 1, cols)):
            th = math.radians(a * 105)
            ring = np.array([.088 * rs * math.sin(th), neck[1] - .062 * rs + .084 * rs * math.cos(th), neck[2] + .030 + .010 * a * a])
            wide = .100 + .040 * math.sin(math.pi * t * .8) - .065 * t ** 1.5
            body = np.array([a * wide, neck[1] + rs * deep * (.040 + .060 * math.sin(math.pi * t * .85) + .040 * (1 - a * a) * math.sin(math.pi * t)),
                             neck[2] + .085 * rise * math.sin(math.pi * t * .9) - .17 * t ** 1.5 + .02 * a * a * t])
            e = ease(0, .3, t)
            g[i, j] = ring * (1 - e) + (neck + (body - neck) * [size * rs, 1, size * rs]) * e
    for i in range(rows):
        for j in range(cols):
            g[i, j] = np.maximum(g[i, j], onto(tree, g[i, j], [0, 1, .25], .016)) * [0, 1, 0] + g[i, j] * [1, 0, 1]
    tone = rgb(color)
    paint = cloth(color, lambda s: .8 * ease(.3, .8, np.sin(s.u * 2 * np.pi * 3 + 2 * s.v)) * ease(.1, .5, s.v),
                  lambda s: [(shadow(tone, .45), .9 * ease(.07, .02, np.minimum(s.u, 1 - s.u))), (shadow(tone, .5), .8 * ease(.16, .05, s.v)), (shadow(tone, .55), .8 * ease(.010, .003, np.abs(s.u - .5)) * ease(.15, .3, s.v)),
                             (shadow(tone, .5), .7 * ease(.25, .05, s.v) * ease(.3, .0, np.abs(s.u - .5)))])
    w = even(b.weights_near(g.reshape(-1, 3), only=["Chest", "Neck", "Spine"]), rows, cols, 3)
    f.grid(g, f.rect(150, 150, paint), w)
    f.grid(g - [0, .003, 0], f.rect(24, 24, cloth(shadow_hex(color, .6))), w, flip=True)


def satchel(f, under, color, strap, side=1, roll="E8DCC0", paint=None, size=1.0):
    """A leather map bag on the hip of `side` (1 the left), its strap over the other shoulder, a rolled map out of the top."""
    b, v, tree = f.body, posed_levels(f.body), solid(*under)
    z = v["hips"] - .095
    n = np.array([side * math.sin(math.radians(32)), -math.cos(math.radians(32)), 0])
    across = np.cross([0, 0, 1], n)
    c = onto(tree, np.array([side * .12, -.02, z]), n, .040)
    a = np.linspace(0, 2 * np.pi, 16, endpoint=False)
    soft = lambda t: np.sign(t) * np.abs(t) ** .45  # noqa: E731
    g = np.array([[c + (across * .095 * k * soft(math.sin(t)) + n * .034 * k * soft(math.cos(t)) + [0, 0, h]) * size for t in a]
                  for h, k in ((-.085, .02), (-.085, .82), (-.075, .97), (-.02, 1.03), (.05, 1.0), (.075, .94), (.085, .72), (.088, .02))])
    lid = lambda s: s.v - .50 + .10 * np.cos(s.u * 2 * np.pi)  # noqa: E731
    bag = paint or leather(color, lambda s: [(shadow_hex(color, .45), .9 * np.exp(-(lid(s) / .012) ** 2)),
                                                     (strap, sum(ease(.016, .012, np.abs(s.u - x)) for x in (.18, .32)) * ease(.30, .32, s.v) * ease(.62, .60, s.v)),
                                                     ("C9A45C", sum(ease(.02, .014, np.hypot(s.u - x, (s.v - .36) * .5)) for x in (.18, .32)))])
    f.grid(g, f.rect(170, 100, bag), "Hips", closed=True)
    if roll:
        start = c - n * .012 + across * .03 + [0, 0, .05]
        path = [start + (across * -.35 + n * -.15 + [0, 0, 1]) * t for t in np.linspace(0, .11, 5)]
        paper = f.rect(60, 90, cloth(roll, lambda s: .7 * ease(.3, .8, np.sin(s.u * 2 * np.pi * 3 + s.v * 9)), lambda s: [("8A6A40", .6 * ease(.06, .02, np.abs(s.v - .7)))]))
        tube(f, path, .017, paper, "Hips", 8, caps=True)
    # the strap: up from both ends of the bag, across the chest and the back, over the other shoulder
    band = f.rect(24, 160, leather(strap, lambda s: [(shadow_hex(strap, .5), .8 * ease(.12, .05, np.minimum(s.u, 1 - s.u)))]))
    shoulder = onto(tree, np.array([-side * .105, .0, v["shoulder"] + .02]), [-side * .3, 0, 1], .008)
    for way in (-1, 1):  # front, back
        end = c + (across * .085 * (-way * side) + [0, 0, .07] - n * .010) * size
        rows = []
        for t in np.linspace(0, 1, 9):
            p = end * (1 - t) + shoulder * t
            if 0 < t < 1:
                p = onto(tree, p * [1, 0, 1], [p[0] * .4, way, 0], .008)
            rows.append(p)
        tube(f, np.array(rows), .006, band, None, 4)


def wicker(color):
    """Woven willow: rows of strands over and under the stakes."""
    tone = rgb(color)

    def paint(s):
        u, v = s.u * 48, s.v * 22
        over = np.sin(u * np.pi + np.pi * np.floor(v)) > 0
        k = np.abs(np.sin(v * np.pi))
        out = mix(np.broadcast_to(tone, (len(u), 3)), shadow(tone, .55), .7 * ease(.35, .05, k))
        out = mix(out, tone * 1.15 + .03, .35 * over * ease(.4, .9, k))
        return mix(out, shadow(tone, .6), .6 * ease(.06, .02, np.minimum(s.v, 1 - s.v)))
    return paint


def apron_pockets(f, g, color, rows=(5, 8), cols=((2, 6), (6, 11), (11, 15)), items=("shears", "charcoal", "note")):
    """Pockets sewn on an apron (g: its grid of points), each with what it carries standing out of it."""
    count, wide = g.shape[:2]
    part = next(p for p in f.parts if p["p"].shape == (count * wide, 3) and np.allclose(p["p"], g.reshape(-1, 3)))
    w = part["w"].reshape(count, wide, -1)
    tone = rgb(color)

    def marks(s):
        edge = np.minimum.reduce([s.u, 1 - s.u, 1 - s.v])
        dash = np.sin((s.u + s.v) * 70) > 0
        return [(shadow(tone, .5), .8 * ease(.10, .02, s.v)), (tone * 1.25 + .04, .8 * ease(.012, .004, np.abs(edge - .07)) * dash),
                (shadow(tone, .55), .7 * ease(.03, .0, edge))]
    rect = f.rect(90, 70, cloth(color, lambda s: .5 * ease(.6, .95, np.sin(s.u * 9 + 1)) * ease(.3, .9, s.v), marks))
    wood, ink = f.rect(16, 30, leather("8A3A2A")), f.rect(12, 30, leather("2A2624"))
    paper = f.rect(40, 50, lambda s: mix(np.broadcast_to(rgb("EDE3CC"), (len(s.u), 3)), rgb("6A5A48"), .6 * ease(.04, .01, np.abs(np.sin(s.v * 18)) * (s.u > .15) * (s.u < .8))))
    for (c0, c1), item in zip(cols, items):
        r0, r1 = rows
        pg = g[r0:r1, c0:c1].copy()
        out = pg * [1, 1, 0]
        out = out / np.linalg.norm(out, axis=-1, keepdims=True)
        uu, vv = np.meshgrid(np.linspace(0, 1, c1 - c0), np.linspace(0, 1, r1 - r0))
        pg = pg + out * (.004 + .004 * np.sin(np.pi * uu) * np.sin(np.pi * vv))[..., None]
        pw = w[r0:r1, c0:c1].reshape(-1, w.shape[-1])
        f.grid(pg, rect, pw, flip=True)
        mid = (c1 - c0) // 2
        top, o, hold = pg[0, mid] - out[0, mid] * .003, out[0, mid], pw[mid]
        held = np.tile(hold, (1, 1))
        up = np.array([0, 0, 1.0])
        side = np.cross(up, o)
        if item == "shears":
            for k in (-1, 1):
                path = [top - up * .02 + side * .004 * k, top + up * .018 + side * .010 * k + o * .004, top + up * .040 + side * .020 * k + o * .006]
                tube(f, np.array(path), .0045, wood, np.tile(hold, (len(path) * 5, 1)), 5)
        elif item == "charcoal":
            path = [top - up * .02 + side * .006, top + up * .045 + side * .012 + o * .003]
            tube(f, np.array(path), .0035, ink, np.tile(hold, (len(path) * 5, 1)), 5, caps=True)
        else:
            q = np.array([[top + side * x + up * z + o * .001 for x in (-.016, .018)] for z in (-.02, .048)])
            q[1] += side * .006
            f.grid(q, paper, np.tile(hold, (4, 1)), flip=True)
            f.grid(q + o * .001, paper, np.tile(hold, (4, 1)))


def belt_tools(f, under, z, side=1):
    """A wooden mallet and a chisel hung from the belt on `side` (1 the left), the mallet head above the belt."""
    tree = solid(*under)
    wood, light, steel = f.rect(40, 80, leather("8A6038")), f.rect(60, 60, leather("B08A5C")), f.rect(30, 80, leather("5C5E62"))
    n = np.array([side * .5, -1, 0]) / np.linalg.norm([side * .5, -1, 0])
    across = np.cross([0, 0, 1], n)
    at = onto(tree, np.array([side * .12, -.05, z - .03]), n, .024)
    tube(f, np.array([at + [0, 0, .03], at - [0, 0, .10], at - [0, 0, .22]]) + n * np.array([[0], [.006], [.016]]), .014, wood, "Hips", 6, caps=True)
    box(f, at + [0, 0, .075], (.060, .042, .046), light, "Hips", axes=np.array([across, n, [0, 0, 1]]))
    at2 = onto(tree, at + across * side * -.075, n, .022)
    tube(f, np.array([at2 + [0, 0, .03], at2 - [0, 0, .07]]), .012, wood, "Hips", 6, caps=True)
    tube(f, np.array([at2 - [0, 0, .07], at2 - [0, 0, .19], at2 - [0, 0, .23] + n * .003]), np.array([.009, .008, .003]), steel, "Hips", 4, caps=True)


def dress_heqing(f, look):
    CURRENT["f"] = f
    start = len(f.parts)
    bun_hair(f, look, part=-8, bun=True)
    hair_end = len(f.parts) - 8  # the bun stays outside the kerchief
    side_locks(f, look, .11, .024)
    kerchief(f, f.parts[start:hair_end] + f.parts[hair_end + 8:], "EAE1CE", "CFC2A6")
    blouse = shirt(f, "E8D6BC", look["bare"]["neck"], collar=False)
    top = bodice(f, "975F45", lace="4E3020", deep=.06, wide=.10)
    puffed_sleeves(f, "E8D6BC", solid(top, blouse))
    body = naked(f)
    long, sway = skirt(f, (body,), "6A4030", .985, .085, width=.15, trim=None)
    g = apron(f, (long,), "928159", .985, .28, 70, folds=.008, waves=4, corner=.07, pocket=False, rect=(220, 230), skirt=(long[0], sway))
    apron_pockets(f, g, "8A794F")
    boots(f, "7A5038", .25, wide=.92, toe=.9)


def dress_cenzhou(f, look):
    CURRENT["f"] = f
    fluffy_hair(f, look, long=.85, lift=.6, curl=1.0, wide=.88, puff=.40)  # thick, but no taller than the sheet
    shirt(f, "D9C9A9", look["bare"]["neck"], collar=False)
    wide_trousers(f, "50525A", .345, wide=1.0)
    tunic = plain_top(f, "D9C9A9", "C9B897")
    long, sway = skirts(f, tunic, "D9C9A9", .84, .19, folds=.012, count=7)
    rolled_sleeves(f, "D9C9A9", solid(tunic), end=2.2, full=.8)
    odd_shoes(f, "77533E", .37, "CDB896", .12)
    n = len(f.parts)
    sock(f, -1, "D6C9AC", .08, .372)
    for part in f.parts[n:]:  # the sock goes with the light shoe: under the boot it would show through
        part["node"] = SWAP_SHOWN
    belt(f, (tunic, long), waist(tunic), "6A4630")
    scarf(f, (tunic, long), "CB974F", "B8843E", thick=.020, tail=.16)
    start = len(f.parts)
    shawl(f, [tunic, long, naked(f)], "465969", "B08A4A", tied=False)
    cape = worn_since(f, start)
    hood(f, cape + [tunic, long], "465969", "B08A4A")
    satchel(f, cape + [tunic, long], "7A5034", "5A3A24", side=1)


def dress_shaoheng(f, look):
    CURRENT["f"] = f
    crew_cut(f, look)
    moustache(f, look, 1.3)
    shirt(f, "53525C", look["bare"]["neck"])
    legs = wide_trousers(f, "393333", .31, wide=1.30)
    tunic = plain_top(f, "53525C", "48474F", deep=.06)
    long, sway = skirts(f, tunic, "53525C", .78, .22, folds=.012, count=6)
    long_sleeves(f, "53525C", "47464F", solid(tunic))
    boots(f, "5A4232", .36)
    z = waist(tunic)
    belt(f, (tunic, long), z, "5A3826", tall=.040)
    start = len(f.parts)
    apron(f, (legs, tunic, long), "794A36", z - .01, .44, 64, folds=.010, waves=4, corner=.05, pocket=False, rect=(220, 230))
    belt_tools(f, worn_since(f, start) + [tunic, long], z, side=1)


def dress_fisher(f, look):
    CURRENT["f"] = f
    short_hair(f, look)
    moustache(f, look, 1.2)
    straw_hat(f, "D2B070", "8A6A40")
    del f.parts[-2:]  # no leaf in the band on this sheet
    f.rects.pop()
    shirt(f, "5E6A80", look["bare"]["neck"])
    wide_trousers(f, "B39C78", .33, wide=1.25)
    for side in (1, -1):
        sock(f, side, "9C8462", .10, .345)
    tunic = plain_top(f, "5E6A80", "525D70", hem=.12)
    long, sway = skirts(f, tunic, "5E6A80", .60, .21, folds=.014, count=7)
    rolled_sleeves(f, "5E6A80", solid(tunic), end=2.3, full=.85)
    boots(f, "6A4A34", .17, short=True)
    belt(f, (tunic, long), waist(tunic), "5A3C28")
    satchel(f, [tunic, long], "A88250", "5A3C28", side=1, roll=None, paint=wicker("A88250"), size=1.05)


def dress_vendor(f, look):
    CURRENT["f"] = f
    start = len(f.parts)
    bun_hair(f, look, part=-6, bun=True)
    hair_end = len(f.parts) - 8
    side_locks(f, look, .09, .022)
    kerchief(f, f.parts[start:hair_end] + f.parts[hair_end + 8:], "B85A45", "9A4636")
    blouse = shirt(f, "EFE6D2", look["bare"]["neck"], collar=False)
    top = bodice(f, "8E5235", deep=.06, wide=.095)
    puffed_sleeves(f, "EFE6D2", solid(top, blouse))
    body = naked(f)
    long, sway = skirt(f, (body,), "5E6B44", .985, .085, width=.32, trim="EDE2CC")
    apron(f, (long,), "EFE6D6", .985, .34, 66, folds=.007, waves=4, corner=.08, rect=(220, 230), skirt=(long[0], sway))
    boots(f, "6A4430", .21, wide=.92, toe=.88)
    basket(f, fill="market")


def dress_child(f, look):
    CURRENT["f"] = f
    fluffy_hair(f, look, long=.7, lift=.85, curl=.35, messy=1.0, ahoge=False, seed=11, wide=.9,
                fringe=((-38, 16), (-22, 10), (-6, 13), (10, 9), (26, 13), (40, 18)))
    shirt(f, "E8DCC2", look["bare"]["neck"], collar=False, room=.004)
    wide_trousers(f, "5E6B48", .27, wide=.85, top=.68)
    for side in (1, -1):
        sock(f, side, "E2D6BC", .12, .29)
    tunic = plain_top(f, "C08A3A", "A8762E", deep=.03, room=.75)
    long_sleeves(f, "E8DCC2", "D3BF98", None, start=.40, room=(.008, .011, .013, .015, .011))
    long, sway = skirts(f, tunic, "C08A3A", .56, .20, folds=.016, count=7)
    boots(f, "6A4630", .205, wide=.88, toe=.80, short=True)
    belt(f, (tunic, long), waist(tunic), "5A3C28", tall=.026)
    start = len(f.parts)
    shawl(f, [tunic, long, naked(f)], "C08A3A", "8A6A3A", tied=False)
    hood(f, worn_since(f, start) + [tunic, long], "C08A3A", "8A6A3A", size=1.35, deep=1.1, rise=.3)
    small_pack(f, (tunic, long), "7A5034", "5A3A24")


# =====================================================================
# face shapes and fewer triangles
# =====================================================================

def head_frame(b):
    """From the rest pose to the base pose of the head and back: places on the head in base-pose words, moves back."""
    i = b.names.index("head")
    m, joint, place = b.matrix[i], b.joints[i], b.places[i]
    back = np.linalg.inv(m.T)
    return (lambda p: (np.asarray(p) - place) @ back + joint), (lambda d: np.asarray(d) @ m.T)


def mouth_line(f, look, more=0.0):
    """The slit of the closed lips in base-pose words: x sorted, the middle height at each x. more: smile beyond the painted one."""
    b = f.body
    to_local, _ = head_frame(b)
    smile = b.shapes["Smile"][0][b.mouth] - b.p[b.mouth]
    loop = to_local(b.p[b.mouth] + (look.get("smile", 0) + more) * smile)
    xs = np.linspace(loop[:, 0].min(), loop[:, 0].max(), 15)
    z = np.array([loop[np.abs(loop[:, 0] - x) < .003, 2].mean() for x in xs])
    y = np.array([loop[np.abs(loop[:, 0] - x) < .003, 1].mean() for x in xs])
    return xs, z, y


def lip_sides(b):
    """True for points of the base skin on the side of the lower lip: nearer, along the skin, to the lower edge of the
    mouth than to the upper. Height alone does not do: the lips roll in, and their faces cross the line of the slit."""
    import heapq
    loop = np.array(b.mouth)
    at = np.arange(len(loop))
    i, j = np.argmin(b.q[loop, 0]), np.argmax(b.q[loop, 0])
    ways = [np.r_[at[i:], at[:i]][:(j - i) % len(at) + 1], np.r_[at[j:], at[:j]][:(i - j) % len(at) + 1]]
    upper, lower = (loop[w][1:-1] for w in sorted(ways, key=lambda w: -b.q[loop[w], 2].mean()))
    centre = b.q[loop].mean(0)
    near = np.linalg.norm(b.q - centre, axis=1) < .06
    links = [[] for _ in range(len(b.q))]
    for face in b.faces:
        for a_, c_ in zip(face, np.roll(face, 1)):
            if near[a_] and near[c_]:
                d = float(np.linalg.norm(b.q[a_] - b.q[c_]))
                links[a_].append((c_, d))
                links[c_].append((a_, d))

    def reach(sources):
        best = np.full(len(b.q), np.inf)
        heap = [(0.0, int(v)) for v in sources]
        best[list(sources)] = 0
        while heap:
            d, v = heapq.heappop(heap)
            if d > best[v]:
                continue
            for u, e in links[v]:
                if d + e < best[u]:
                    best[u] = d + e
                    heapq.heappush(heap, (d + e, u))
        return best
    up, low = reach(upper), reach(lower)
    # the half nearer the tip of the nose is the upper lip, whatever their heights
    nose = int(np.argmin(np.linalg.norm(b.q - b.mark["nose"], axis=1)))
    if up[nose] > low[nose]:
        up, low = low, up
    side = b.q[:, 2] < centre[2]
    side[near] = (low < up)[near]
    return side


SMILE_TO = 1.25  # how far the smile key takes the base smile, the painted part counted
OPEN = dict(smile=(.38, .0030), worry=(.08, .0008))  # the mouth opens this share of its width, plus metres


def mouth_inside(f, look):
    """The dark inside of the mouth and the upper teeth, behind the closed lips: seen only when a face shape opens them."""
    b = f.body
    to_local, _ = head_frame(b)
    sx, _, _ = mouth_line(f, look, SMILE_TO - look.get("smile", 0))
    xs, zs, ys = mouth_line(f, look)
    wide, mz = max(-sx[0], sx[-1]) + .004, np.interp(0, xs, zs)
    half = max(-xs[0], xs[-1])
    drop = 2 * half * OPEN["smile"][0] + OPEN["smile"][1] + .008
    CURRENT["mouth"] = dict(wide=wide, z=mz, half=half)

    def sheet(x_span, z_span, depth, rows, cols):
        out = []
        for z in np.linspace(*z_span, rows):
            row = []
            for x in np.linspace(-x_span, x_span, cols):
                zz = np.interp(np.clip(x, xs[0], xs[-1]), xs, zs) - mz + z
                hits = [b.skull.ray_cast(Vector((x, -1, zz + dz)), Vector((0, 1, 0)))[0] for dz in (.0025, -.0025, .006, -.006)]
                slit = np.interp(np.clip(x, xs[0], xs[-1]), xs, ys)
                hit = ([h for h in hits if h is not None] or [(0, slit, 0)])[0]
                row.append([x, max(slit, hit[1]) + depth(x / x_span, (z - z_span[0]) / (z_span[1] - z_span[0])), zz])
            out.append(row)
        return np.array(out)
    gap = sheet(wide, (mz + .006, mz - drop), lambda u, v: .0045 + .004 * (1 - u * u), 7, 11)
    tone = lambda s: np.broadcast_to(rgb("4A161C"), (len(s.u), 3))  # noqa: E731
    paint = lambda s: mix(mix(tone(s), rgb("6E2830"), ease(.0, .6, s.v)), rgb("B04E58"), ease(.55, .85, s.v) * ease(.42, .25, np.abs(s.u - .5)))  # noqa: E731
    f.grid(b.on_head(gap.reshape(-1, 3)).reshape(gap.shape), f.rect(40, 40, paint, 0), "Head", q=gap, flip=True)
    CURRENT["inside"] = len(f.parts) - 1
    teeth = sheet(half + .002, (mz + .0006, mz - .0045), lambda u, v: .0016 + .0020 * u * u, 3, 9)
    white = lambda s: mix(np.broadcast_to(rgb("F6F2EA"), (len(s.u), 3)), rgb("C8BEB8"), .6 * ease(.25, .0, s.v) + .4 * ease(.7, 1, np.abs(s.u * 2 - 1)))  # noqa: E731
    f.grid(b.on_head(teeth.reshape(-1, 3)).reshape(teeth.shape), f.rect(32, 16, white, 0), "Head", q=teeth, flip=True)
    CURRENT["teeth"] = len(f.parts) - 1


def face_shapes(f, look, first):
    """Smile and Worry as shapes of every part. first: the number of parts made before the clothes (skin, eyes, mouth).
    Smile: the base smile further, the happy eyes of the base (Glad), the lower lip and jaw down so that the teeth show.
    Worry: brows raised inside and dropped outside, heavy lids, the mouth a little open with its corners down."""
    b, m = f.body, f.body.mark
    to_local, to_rest = head_frame(b)
    ls = look.get("smile", 0)
    smile_s = b.shapes["Smile"][0] - b.p
    base = np.r_[b.p + ls * smile_s, b.eye_p]
    happy = np.r_[(SMILE_TO - ls) * smile_s + .9 * (b.shapes["Glad"][0] - b.p),
                  (SMILE_TO - ls) * (b.shapes["Smile"][1] - b.eye_p) + .9 * (b.shapes["Glad"][1] - b.eye_p)]
    tree = KDTree(len(base))
    for i, v in enumerate(base):
        tree.insert(v, i)
    tree.balance()
    xs, zs, _ = mouth_line(f, look)
    mouth = CURRENT["mouth"]
    head = BONES.index("Head")
    inside, teeth = CURRENT["inside"], CURRENT["teeth"]
    brows = {first - 6, first - 2}
    line = first - 1

    hinge = np.array([0, m["eye"][1] + .10, m["mouth"][2] + .012])
    lip = np.array([0, np.interp(0, xs, mouth_line(f, look)[2]), np.interp(0, xs, zs)])

    def opening(q, share, extra, half, corner):
        """Moves (local) of what is below the slit: the jaw turns about a hinge before the ears; the turn fades out
        towards the corners of the mouth and the cheeks, and into the neck."""
        size = 2 * mouth["half"] * share + extra
        a = size / np.linalg.norm((lip - hinge)[1:])
        x, z = q[:, 0], q[:, 2]
        wide = half + np.clip(np.interp(x, xs, zs) - z, 0, None) * 1.1
        w = np.clip(1 - (np.abs(x) / wide) ** 2.4, 0, 1) ** .45 * ease(m["chin"] - .075, m["chin"] - .008, z)
        r = q - hinge
        out = np.zeros_like(q)
        out[:, 1] = (r[:, 1] * math.cos(a) - r[:, 2] * math.sin(a) - r[:, 1]) * w
        out[:, 2] = (r[:, 1] * math.sin(a) + r[:, 2] * math.cos(a) - r[:, 2]) * w
        return out
    lower_lip = lip_sides(b)
    base_tree = KDTree(len(b.q))
    for i, v in enumerate(b.q):
        base_tree.insert(v, i)
    base_tree.balance()
    for k, part in enumerate(f.parts):
        w = part["w"][:, head]
        if k == inside or k == teeth or w.max() < .05:
            continue
        p = part["p"]
        q = to_local(p)
        smile, worry = np.zeros_like(p), np.zeros_like(p)
        near = np.flatnonzero(np.linalg.norm(q - m["eye"] * [0, 1, 1], axis=1) < .16)
        for i in near:
            hits = tree.find_n(p[i], 4)
            if min(h[2] for h in hits) < .02:
                wt = np.array([1 / (d + .002) for _, _, d in hits])
                smile[i] = (happy[[j for _, j, _ in hits]] * wt[:, None]).sum(0) / wt.sum()
        front = ease(m["eye"][1] + .045, m["eye"][1] + .02, q[:, 1]) * ease(.085, .06, np.abs(q[:, 0]))
        if k < 4:  # skin: q are places on the base body
            below = np.array([lower_lip[base_tree.find(v)[1]] for v in part["q"]])
        else:
            below = (q[:, 2] < np.interp(q[:, 0], xs, zs)) & (k != line)
        smile += to_rest(opening(q, *OPEN["smile"], mouth["half"] + .002, 1)) * (below * front * w)[:, None]
        worry += to_rest(opening(q, *OPEN["worry"], mouth["half"] * .8, 1)) * (below * front * w)[:, None]
        # the corners of the mouth down and in for worry
        for side in (1, -1):
            c = np.array([side * mouth["half"], m["mouth"][1], np.interp(side * mouth["half"], xs, zs)])
            g = bump(q, c, (.009, .012, .008))[:, None]
            worry += to_rest(g * [-side * .0016, 0, -(.0032 + .0035 * min(ls, 1.2))]) * (front * w)[:, None]
        if k in brows:
            t = np.clip((np.abs(q[:, 0]) - (m["eye"][0] - .022)) / .048, 0, 1)
            sign = np.sign(q[:, 0])
            worry += to_rest(np.c_[-sign * .0022 * (1 - t), np.zeros(len(t)), .0095 * (1 - t) ** 1.2 - .0045 * t ** 1.3])
            smile += to_rest(np.c_[np.zeros(len(t)), np.zeros(len(t)), .0022 + .001 * (1 - t)])
        else:
            # skin over the inner ends of the brows goes up with them
            for side in (1, -1):
                g = bump(q, np.array([side * (m["eye"][0] - .016), m["eye"][1] - .01, m["eye"][2] + .020]), (.012, .03, .010))
                worry += to_rest(np.c_[np.zeros(len(g)), np.zeros(len(g)), .0035 * g]) * (w * ease(m["eye"][1] + .02, m["eye"][1], q[:, 1]))[:, None]
        if "Blink" in part["shapes"]:
            worry += .22 * (part["shapes"]["Blink"] - p)
        part["shapes"]["Smile"] = p + smile
        part["shapes"]["Worry"] = p + worry
    # the painted eyes are wider than the lids of the base: when they shut, the eyes go back behind them
    for k in (first - 9, first - 5):
        part = f.parts[k]
        shut = part["shapes"]["Blink"] - part["p"]
        part["shapes"]["Blink"] = part["p"] + shut + to_rest(np.array([0, .006, 0]))
    # the inside of the mouth: its lower half goes down with the jaw
    part = f.parts[inside]
    q = to_local(part["p"])
    below = q[:, 2] < np.interp(q[:, 0], xs, zs)
    for name in ("Smile", "Worry"):
        part["shapes"][name] = part["p"] + to_rest(opening(q, *OPEN[name.lower()], mouth["wide"] + .02, 1)) * below[:, None]


def carry_shapes(obj, before, keys):
    """After the triangles were brought down: each point takes the shape moves of the nearest point it was made from."""
    tree = KDTree(len(before))
    for i, v in enumerate(before):
        tree.insert(v, i)
    tree.balance()
    now = np.empty(len(obj.data.vertices) * 3)
    obj.data.vertices.foreach_get("co", now)
    now = now.reshape(-1, 3)
    nearest = np.array([tree.find(v)[1] for v in now])
    obj.shape_key_add(name="Basis")
    for name, move in keys.items():
        key = obj.shape_key_add(name=name, from_mix=False)
        key.data.foreach_set("co", (now + move[nearest]).ravel())


def head_group(obj, f):
    """A vertex group of what is round the head (face, hair, hat): it keeps more of its triangles."""
    b = f.body
    centre = b.on_head(np.array([b.heart]))[0]
    g = obj.vertex_groups.new(name="Keep")
    co = np.empty(len(obj.data.vertices) * 3)
    obj.data.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    on = np.flatnonzero(np.linalg.norm((co - centre) * [1, 1, .8], axis=1) < .17)
    g.add([int(i) for i in on], 1.0, "REPLACE")
    return set(on.tolist())


def head_group_ids(obj):
    g = obj.vertex_groups["Keep"].index
    return {v.index for v in obj.data.vertices if any(e.group == g and e.weight > .5 for e in v.groups)}


def group_ids(obj, name):
    if name not in obj.vertex_groups:
        return set()
    g = obj.vertex_groups[name].index
    return {v.index for v in obj.data.vertices if any(e.group == g and e.weight > .5 for e in v.groups)}


def count(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def bring_down(objects, goal):
    """Hidden faces out, then the head and the rest decimated apart to about `goal` triangles in all."""
    f = CURRENT["f"]
    # in the far pass (it starts from the fine one) the swapped shoe and boot keep twice their share: thinned like the
    # rest, the boot lets the sock under it through
    weight = {n: 2.0 if n in (SWAP_SHOWN, SWAP_HIDDEN) and goal < FINE / 2 else 1.0 for n in objects}
    total = sum(count(o) * weight[n] for n, o in objects.items())
    for name_, obj in objects.items():
        bpy.context.view_layer.objects.active = obj
        share = min(count(obj), goal * count(obj) * weight[name_] / total)
        co = np.empty(len(obj.data.vertices) * 3)
        obj.data.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        keys = {}
        if obj.data.shape_keys:
            for kb in obj.data.shape_keys.key_blocks[1:]:
                moved = np.empty(len(co) * 3)
                kb.data.foreach_get("co", moved)
                keys[kb.name] = moved.reshape(-1, 3) - co
        obj.shape_key_clear()
        import bmesh
        fine_zone = face_zone(f, co)
        hair = group_ids(obj, "Hair")
        heart = f.body.on_head(np.array([f.body.heart]))[0]

        def hair_under(poly):
            """A face of a lock that looks in at the head: the side it lies on. The rest of a lock stays even where
            another lies over it, or the locks fall to open shards."""
            return poly.normal.dot(Vector(heart) - poly.center) > 0
        gone = {i for i in hidden_faces(obj) if not all(fine_zone[v] for v in obj.data.polygons[i].vertices)
                and not (all(v in hair for v in obj.data.polygons[i].vertices) and not hair_under(obj.data.polygons[i]))}
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.delete(bm, geom=[p for p in bm.faces if p.index in gone], context="FACES")
        bm.to_mesh(obj.data)
        bm.free()
        with bpy.context.temp_override(object=obj, active_object=obj):
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        on = head_group(obj, f)
        now_co = np.empty(len(obj.data.vertices) * 3)
        obj.data.vertices.foreach_get("co", now_co)
        zone = face_zone(f, now_co.reshape(-1, 3))
        hair = group_ids(obj, "Hair")
        cut_group = obj.vertex_groups.new(name="Cut")
        cut_group.add([int(i) for i in on if not zone[i] and i not in hair], 1.0, "REPLACE")
        if hair:
            obj.vertex_groups.new(name="HairCut").add(sorted(hair), 1.0, "REPLACE")
        head = sum(len(p.vertices) - 2 for p in obj.data.polygons if all(i in on for i in p.vertices))
        rest = count(obj) - head
        keep_head = share * FACE_SHARE[goal < FINE]
        print("NPC", obj.name, "before", total, "after hidden", head, rest)

        def tris_in(name_):
            ids = group_ids(obj, name_)
            return sum(len(p.vertices) - 2 for p in obj.data.polygons if all(i in ids for i in p.vertices))
        locks = tris_in("Hair") if hair else 0
        # the locks keep their triangles up to a share of the head: cut down hard they fall to flat shards
        hair_goal = min(locks, keep_head * HAIR_SHARE[goal < FINE])
        passes = [("Keep", True, share - min(head, keep_head), lambda: count(obj) - tris_in("Keep")),
                  ("Cut", False, keep_head - hair_goal, lambda: tris_in("Keep") - (tris_in("Hair") if hair else 0))]
        if hair:
            passes.append(("HairCut", False, hair_goal, lambda: tris_in("Hair")))
        for group, invert, want, have_now in passes:
            have, now = have_now(), count(obj)
            if have <= want or have == 0:
                continue
            cut = obj.modifiers.new("Fewer", "DECIMATE")
            # the ratio is of the whole mesh even with a vertex group
            cut.ratio = max(.02, (now - have + want) / now)
            cut.use_collapse_triangulate = True
            cut.vertex_group, cut.invert_vertex_group = group, invert
            cut.vertex_group_factor = 1000
            with bpy.context.temp_override(object=obj, active_object=obj):
                bpy.ops.object.modifier_move_to_index(modifier="Fewer", index=0)
                bpy.ops.object.modifier_apply(modifier="Fewer")
        print("NPC", obj.name, "hair", locks, "->", tris_in("Hair") if hair else 0, "goal", round(hair_goal), "head", tris_in("Keep"), "all", count(obj))
        for name_ in ("Keep", "Cut", "HairCut"):
            if name_ in obj.vertex_groups:
                obj.vertex_groups.remove(obj.vertex_groups[name_])
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
        if any(np.abs(m).max() > 1e-6 for m in keys.values()):
            carry_shapes(obj, co, keys)
        round_hair(obj, f)
    return sum(count(o) for o in objects.values())


def round_hair(obj, f):
    """Light falls on a head of hair as on one round shape (as Figure.lock has it): the normals of the locks turned
    most of the way to point out of the middle of the head, so that where locks cross no edge shows."""
    hair = group_ids(obj, "Hair")
    if not hair:
        return
    mesh = obj.data
    co = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    n = np.empty(len(mesh.vertices) * 3)
    mesh.vertex_normals.foreach_get("vector", n)
    n = n.reshape(-1, 3)
    heart = f.body.on_head(np.array([f.body.heart]))[0]
    ids = np.array(sorted(hair))
    out = co[ids] - heart
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    mix_ = n[ids] * .35 + out * .65
    n[ids] = mix_ / np.linalg.norm(mix_, axis=1, keepdims=True)
    mesh.normals_split_custom_set_from_vertices(n.tolist())


def face_zone(f, co):
    """True round the mouth and the eyes, where the face shapes move most: kept whole when the triangles go down."""
    b, m = f.body, f.body.mark
    q = head_frame(b)[0](co)
    mouth = CURRENT["mouth"]
    front = q[:, 1] < m["eye"][1] + .03
    lips = (np.abs(q[:, 0]) < mouth["wide"] + .010) & (q[:, 2] > mouth["z"] - .045) & (q[:, 2] < mouth["z"] + .010)
    eyes = (np.abs(np.abs(q[:, 0]) - m["eye"][0]) < .030) & (np.abs(q[:, 2] - m["eye"][2] - .009) < .025)
    return front & (lips | (eyes if CURRENT.get("eyes_whole", True) else False))


def net_picture(size=128):
    """One diamond of knotted twine per picture, clear between the strings (the alpha is cut at one half)."""
    y, x = (np.mgrid[:size, :size] + .5) / size
    d = np.minimum(np.abs(((x + y) % 1) - .5), np.abs(((x - y) % 1) - .5))
    line = ease(.26, .20, .5 - d)
    knot = ease(.13, .07, np.minimum(np.hypot(x - .5, y), np.hypot(x - .5, y - 1)))
    knot = np.maximum(knot, ease(.13, .07, np.minimum(np.hypot(x, y - .5), np.hypot(x - 1, y - .5))))
    a = np.maximum(line, knot)
    tone = rgb("BCA576") * (1 - .25 * knot[..., None]) * (1 + .08 * np.sin(x * 40)[..., None])
    img = bpy.data.images.new("Net", size, size, alpha=True)
    img.pixels.foreach_set(np.c_[tone.reshape(-1, 3), a.reshape(-1, 1)].astype(np.float32).ravel())
    img.update()
    img.pack()
    return img


def fisher_net(f, rig):
    """A fishing net thrown over the right shoulder, hanging to the knee in front and to the hips behind, with cork
    floats along its edge. Its own mesh and picture: the twine is cut out by the alpha (glTF MASK)."""
    b = f.body
    # what is worn below the neck only: a ray cast down onto the shoulder must not stop on the hat brim
    neck = posed_levels(b)["neck"]
    parts = [(p["p"], p["faces"]) for p in f.parts if len(p["faces"]) and p["node"] == "Body" and p["p"][:, 2].min() < neck]
    tree = solid(*parts)
    arm = b.p[b.w[:, BONES.index("UpperArm.R")] > .5]
    out_x, top = arm[:, 0].min(), arm[:, 2].max()
    hip, knee = b.bone_at["UpperLeg.R"], b.bone_at["LowerLeg.R"]
    print("NET arm x", round(float(out_x), 3), "top", round(float(top), 3), "hip", round(float(hip[2]), 3), "knee", round(float(knee[2]), 3))
    keys = [(-.15, knee[2] + .12), (-.14, hip[2] - .04), (-.12, hip[2] + .14), (-.09, top - .04), (-.03, top + .045), (.04, top + .04),
            (.10, top - .05), (.13, hip[2] + .12), (.15, hip[2] - .08)]
    ks = np.array(keys)
    arc = np.r_[0, np.cumsum(np.hypot(*np.diff(ks, axis=0).T))]
    rows, cols = 22, 9
    t = np.linspace(0, arc[-1], rows)
    ys, zs = np.interp(t, arc, ks[:, 0]), np.interp(t, arc, ks[:, 1])
    xs = np.linspace(out_x - .05, out_x + .13, cols)
    g = np.zeros((rows, cols, 3))
    for i in range(rows):
        for j in range(cols):
            pt = np.array([xs[j], ys[i], zs[i]])
            pt[1] += np.sign(ys[i]) * (.012 * math.sin(xs[j] * 70 + t[i] * 14) + .010)
            way = np.array([-.35, np.sign(ys[i]) if abs(ys[i]) > .05 else 0, 1 if abs(ys[i]) <= .05 else .1])
            hit = onto(tree, pt, way, .012)
            g[i, j] = hit if np.dot(hit - pt, way) > 0 else pt
    # sag: off the shoulder the net bellies out, its lower edge droops in a curve between the corners and it falls
    # in a few loose folds
    hang = np.clip((top + .04 - g[:, :, 2]) / .45, 0, 1) * (np.abs(ys) > .05)[:, None]
    away, xn = np.sign(ys)[:, None], np.linspace(-1, 1, cols)[None, :]
    g[:, :, 1] += away * (.030 * np.sin(np.pi * hang) + .008 * np.sin(xn * 7 + 1) * hang)
    g[:, :, 2] -= .055 * (1 - xn ** 2) * hang ** 2 - .012 * xn ** 2 * hang
    # a second layer over the first, gathered tighter, so that it reads as a bundle of net
    g2 = g.copy()
    g2[:, :, 0] = g[:, :, 0].mean(1, keepdims=True) + (g[:, :, 0] - g[:, :, 0].mean(1, keepdims=True)) * .7 - .015
    g2[:, :, 1] += np.sign(ys)[:, None] * (.016 + .010 * np.sin(np.linspace(0, 6, cols)))[None, :]
    g2 = g2[3:-1]
    verts = np.r_[g.reshape(-1, 3), g2.reshape(-1, 3)]
    faces = []
    for start, (r, c) in ((0, g.shape[:2]), (g.size // 3, g2.shape[:2])):
        i, j = np.mgrid[:r - 1, :c - 1]
        faces.append(start + np.stack([i * c + j, i * c + j + 1, (i + 1) * c + j + 1, (i + 1) * c + j], -1).reshape(-1, 4))
    faces = np.concatenate(faces)
    uvs = []
    for grid in (g, g2):
        across = np.cumsum(np.r_[0, np.linalg.norm(np.diff(grid, axis=1), axis=-1).mean(0)])
        along = np.cumsum(np.r_[0, np.linalg.norm(np.diff(grid, axis=0), axis=-1).mean(1)])
        uvs.append(np.stack(np.meshgrid(across / .055, along / .055), -1).reshape(-1, 2) + len(uvs) * .37)
    uvs = np.concatenate(uvs)
    # floats: small eight-sided corks along both lower edges
    cork_v, cork_f = [], []
    for row in (0, rows - 1):
        for col in range(0, cols, 2):
            c = g[row, col] + [0, 0, -.012] + [0, -.006 if row == 0 else .006, 0]
            base = len(verts) + len(cork_v)
            r = .013
            cork_v += [c + d for d in ([r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r * 1.3], [0, 0, -r * 1.3])]
            for a_, b_ in ((0, 2), (2, 1), (1, 3), (3, 0)):
                cork_f += [(base + a_, base + b_, base + 4), (base + b_, base + a_, base + 5)]
    mesh = bpy.data.meshes.new("Net")
    allv = np.r_[verts, np.array(cork_v)]
    mesh.from_pydata(allv.tolist(), [], faces.tolist() + cork_f)
    uv = mesh.uv_layers.new(name="UVMap")
    loop_uv = []
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            loop_uv.append(uvs[vi] if vi < len(uvs) else (.5, .5))
    uv.data.foreach_set("uv", np.array(loop_uv, float).ravel())
    net = bpy.data.materials.new("Net")
    net.use_nodes, net.use_backface_culling = True, False
    nodes, links = net.node_tree.nodes, net.node_tree.links
    bsdf = nodes["Principled BSDF"]
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = net_picture()
    cut = nodes.new("ShaderNodeMath")
    cut.operation = "ROUND"
    links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(tex.outputs["Alpha"], cut.inputs[0])
    links.new(cut.outputs[0], bsdf.inputs["Alpha"])
    bsdf.inputs["Roughness"].default_value = .9
    cork = bpy.data.materials.new("Cork")
    cork.use_nodes = True
    cork.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*(rgb("A8743F") ** 2.2), 1)
    mesh.materials.append(net)
    mesh.materials.append(cork)
    for k, poly in enumerate(mesh.polygons):
        poly.material_index = 0 if k < len(faces) else 1
    obj = bpy.data.objects.new("Net", mesh)
    bpy.context.scene.collection.objects.link(obj)
    w = b.weights_near(allv, only=["Chest", "Spine", "UpperArm.R", "Hips", "UpperLeg.R"])
    w = np.where((w >= np.sort(w, 1)[:, -4:-3]) & (w > .02), w, 0)
    w /= w.sum(1, keepdims=True)
    for k, bone in enumerate(BONES):
        on = np.flatnonzero(w[:, k])
        if len(on):
            grp = obj.vertex_groups.new(name=bone)
            for v in on:
                grp.add([int(v)], float(w[v, k]), "REPLACE")
    obj.parent = rig
    obj.modifiers.new("Armature", "ARMATURE").object = rig
    return sum(len(p.vertices) - 2 for p in mesh.polygons)


def finish_for(name):
    def finish(objects, rig):
        for key in (SWAP_SHOWN, SWAP_HIDDEN):  # the face shapes do not reach the feet
            if key in objects:
                objects[key].shape_key_clear()
        mark_hair(objects["Body"], CURRENT["f"])
        extra = fisher_net(CURRENT["f"], rig) if name == "fisher" else 0
        CURRENT["extra"] = extra
        fine = bring_down(objects, FINE - 150 - extra) + extra
        path = OUT / f"npc_{name}.glb"
        npc_export(path, animations=True)
        CURRENT["fine"] = fine, path
        CURRENT["eyes_whole"] = False
        goal = FAR - 100 - extra
        far = bring_down(objects, goal) + extra
        while far > FAR - 20 and goal > FAR / 2:  # the parts kept whole round the mouth and eyes can leave it above
            goal -= max(60, far - FAR + 60)
            far = bring_down(objects, goal) + extra
        CURRENT["far"] = far
    return finish


def build(name):
    person = dict(PEOPLE[name])
    height = person.pop("height")
    CURRENT.clear()
    CURRENT["eyes_whole"] = True
    CURRENT["look"] = person["look"]
    # every joint scaled so the figure stands at its height (base heights measured: see HEIGHT_OF)
    # every joint scaled alike (a joint takes only its own entry, or "all" when it has none), so the top of the head
    # stands at the height of the sheet less the hair
    from floor_024_folk_kit import Body
    build_ = dict(person["build"])
    build_.setdefault("all", (1, 1, 1))
    probe = Body(ROOT / f"scripts/data/floor_024_folk_{person['base']}.npz", build_, person["pose"], person["face"])
    k = (height - .035) / probe.p[:, 2].max()
    person["build"] = {j: tuple(x * k for x in v) for j, v in build_.items()}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    low = OUT / f"npc_{name}_low.glb"
    def dress(f, look):
        first = len(f.parts)
        mouth_inside(f, look)
        globals()["dress_" + name](f, look)
        face_shapes(f, look, first)
    make(name, person, dress, out=low, finish=finish_for(name))
    fine, path = CURRENT["fine"]
    sizes = path.stat().st_size, low.stat().st_size
    print(f"NPC {name} fine {fine} tris {sizes[0] // 1024} KB, low {CURRENT['far']} tris {sizes[1] // 1024} KB")
    return fine, CURRENT["far"], sizes




if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    names = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else list(PEOPLE)
    report = []
    for n in names:
        fine, far, sizes = build(n)
        report.append(f"{n}: fine {fine} / {FINE}, low {far} / {FAR}, {sizes[0] // 1024} KB / {sizes[1] // 1024} KB")
        if fine > FINE or far > FAR or max(sizes) > 3 * 1024 * 1024:
            raise RuntimeError("over budget: " + report[-1])
    (OUT / "report.txt").write_text("\n".join(report), encoding="utf-8")
