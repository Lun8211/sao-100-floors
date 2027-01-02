"""Run with blender -b --factory-startup --python-exit-code 1 -P floors/floor-043/tools/build_rowan.py -- [--draft] [--out DIR]

第 43 層的送貨人洛安。造型依 floors/floor-043/npcs/npc-rowan-carter.md：二十出頭，精瘦，肩上搭著墊扁擔的厚麻布巾，
腰間掛著小銅槌、一捲紅油布路標旗和一疊用麻繩捆好的貨運清單。
身體、衣服和動作沿用第 24 層的居民工具，部分零件沿用第 59 層的 build_danac_npcs.py，都只匯入，不修改。
"""
from pathlib import Path
import sys

import bpy
from mathutils import Vector
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_elders import OUT, circle  # noqa: E402  這一行也會把第 24、59 層的工具加進路徑
from build_danac_npcs import BARE_ARM, BRASS, BROW, MAN, X, Y, Z, held, hull, metal, on, rod, speaking_mouth, windblown  # noqa: E402
from build_floor_024_folk import idle, make  # noqa: E402
from floor_024_folk_kit import Walk, ease, mix, record, rough, unit, wave  # noqa: E402
from floor_024_folk_people import FIST, LOOSE, fingers  # noqa: E402
from floor_024_folk_trades import belt, box, rope_rect, tube, wood  # noqa: E402
from floor_024_folk_wear import boots, cloth, leather, levels, rolled_sleeves, shadow_hex, shirt, solid, trousers, waistcoat  # noqa: E402
from floor_024_kit import rgb  # noqa: E402

RED = "B3261E"
SEAT = .66  # 蹲在車尾時胯部離地的高度


# ---------- 隨身物件 ----------

def shoulder_cloth(f, under, color="CDB78A", side=-1, across=(.058, .156), front=.235, back=.29):
    """厚麻布巾：搭過一邊肩頭，前後各垂一段。side -1 是右肩。"""
    tree, v = solid(*under), levels(f.body)
    cols, rows = 9, 31
    heart = np.array([0, .012, v["shoulder"] - .060])
    xs, ks = np.linspace(*across, cols) * side, np.linspace(-1, 1, rows)
    # 每個點由一個底點和一個向外的方向量出去：肩頭那段繞著肩膀轉，垂下的兩段朝前或朝後。
    base, way = np.zeros((rows, 3)), np.zeros((rows, 3))
    for i, k in enumerate(ks):
        s, t = (1 if k > 0 else -1), abs(k)
        a = min(1, t / .42) * np.pi / 2
        way[i] = 0, s * np.sin(a), np.cos(a)
        base[i] = heart - Z * max(0, t - .42) / .58 * (back if s > 0 else front)
    r = np.full((rows, cols), np.nan)
    for i in range(rows):
        for j, x in enumerate(xs):
            hit = tree.ray_cast(Vector(base[i] + X * x + way[i] * .4), Vector(-way[i]), .4)
            if hit[0]:
                r[i, j] = .4 - hit[3]
        good = ~np.isnan(r[i])
        # 比身體寬的地方照最靠外的一處垂下去，稍微往裡收。
        r[i] = np.interp(np.arange(cols), np.arange(cols)[good], r[i, good]) if good.any() else .1
    pad = lambda q, ax: np.pad(q, [(1, 1) if n == ax else (0, 0) for n in (0, 1)], "edge")  # noqa: E731
    for _ in range(4):  # 布撐在高處，不陷進衣褶
        for one, two in ((pad(r, 0)[:-2], pad(r, 0)[2:]), (pad(r, 1)[:, :-2], pad(r, 1)[:, 2:])):
            r = np.maximum(r, r * .4 + (one + two) * .3)
    k, j = np.mgrid[:rows, :cols]
    fold = .0045 * np.sin(j * 1.9 + .6 * np.sin(k * .35)) + .0025 * np.sin(j * 3.4 + k * .30)
    core, away = base[:, None] + X * xs[None, :, None], np.repeat(way[:, None], cols, 1)
    top, low = core + away * (r + .013 + fold)[..., None], core + away * (r + .002)[..., None]
    # 兩側和兩端都折下去，看得到厚度。
    sheet = np.concatenate([low[:, :1], top, low[:, -1:]], 1)
    sheet = np.concatenate([np.concatenate([low[:1, :1], low[:1], low[:1, -1:]], 1), sheet, np.concatenate([low[-1:, :1], low[-1:], low[-1:, -1:]], 1)])

    def marks(s):
        ends = np.minimum(s.v, 1 - s.v)
        band = ease(.004, .0, np.abs(ends - .075) - .010) + ease(.004, .0, np.abs(ends - .110) - .0035)
        seam = ease(.010, .004, np.abs(np.minimum(s.u, 1 - s.u) - .11)) * ease(-.2, .3, np.sin(s.v * 330))
        weave = ease(.2, .9, np.sin(s.u * 150) * np.sin(s.v * 420))
        worn_ = ease(.5, .8, rough(s.p, 26, 3)) * ease(.24, .10, np.abs(s.v - .5))
        return [("8A4B2C", .85 * band), (shadow_hex(color, .55), .55 * seam), (shadow_hex(color, .72), .28 * weave), ("9C8558", .5 * worn_)]
    rect = f.rect(150, 340, cloth(color, lambda s: .55 * ease(.25, .9, np.sin(s.u * 27 + 1.5 * np.sin(s.v * 9))), marks, grain=.06))
    w = f.body.weights_near(sheet.reshape(-1, 3), count=16, only=["Chest", "Spine"])
    du, dv = np.gradient(sheet, axis=1), np.gradient(sheet, axis=0)
    f.grid(sheet, rect, w, flip=bool((np.cross(du, dv)[3:-3, 2:-2] * np.pad(away, ((1, 1), (1, 1), (0, 0)), "edge")[3:-3, 2:-2]).sum() < 0))


def rail_hammer(f, tree, x, z):
    """敲軌聽音的小銅槌，槌頭朝上，插在腰帶的皮環裡。"""
    c = on(tree, x, z, lift=.0)
    out = unit(np.array([np.sign(x), -.45, 0]))
    c = c + out * .022
    way, side = unit(np.array([np.sign(x) * .10, .10, -1])), unit(np.cross(out, Z))
    hold = f.rect(30, 130, lambda s: mix(wood("8A5E3C")(s), rgb("3A271A"), ease(.72, .76, s.v)))
    rod(f, [c - way * .060, c - way * .055, c + way * .04, c + way * .15, c + way * .205, c + way * .212], [.0070, .0082, .0082, .0092, .0108, .0050], hold, "Hips", 9)
    bronze = f.rect(90, 70, metal("B06C34", lambda s: [("F0C48A", .7 * ease(.55, .75, rough(s.p, 90, 5)) * (np.minimum(s.v, 1 - s.v) < .16)), ("5E3318", .6 * ease(.025, .010, np.abs(np.abs(s.v - .5) - .20)))]))
    top, a, rows = c - way * .062, circle(12), []
    for t, r in ((-.0465, .004), (-.046, .0165), (-.041, .0205), (-.026, .0205), (-.022, .0150), (-.012, .0150), (-.009, .0190), (.009, .0190), (.012, .0150), (.022, .0150), (.028, .0205), (.040, .0205), (.046, .0150), (.0465, .003)):
        rows.append(top + side * t + r * (np.cos(a)[:, None] * way + np.sin(a)[:, None] * out))
    hull(f, rows, bronze, "Hips")
    loop = f.rect(40, 20, leather("4A3020"))
    tube(f, [c + way * .004 + (np.cos(t) * side + np.sin(t) * out) * .0135 for t in circle(12)], .0048, loop, "Hips", 6, closed=True)
    tube(f, [c + way * .018 + (np.cos(t) * side + np.sin(t) * out) * .0140 for t in circle(12)], .0048, loop, "Hips", 6, closed=True)
    box(f, c - out * .014 + way * .008, (.014, .005, .024), loop, "Hips")


def track_flags(f, tree, x, z):
    """一捲紅油布路標旗：旗桿露在兩頭，兩道皮帶扣住，外層那面鬆開一角。"""
    c = on(tree, x, z)
    out = unit(np.array([np.sign(x), -.25, 0]))
    c = c + out * .040
    way = unit(np.array([0, .94, .34]))
    up = unit(np.cross(way, out))
    up = up if up[2] > 0 else -up
    # 捲起來的布，兩端看得到一圈圈的邊。
    red = f.rect(180, 120, lambda s: mix(mix(np.broadcast_to(rgb(RED), (len(s.u), 3)), rgb("6E120E"), .75 * ease(.35, .9, np.sin(s.u * 40 + 3 * np.sin(s.v * 7)))), rgb("F0776A"), .55 * ease(.80, .97, np.sin(s.u * 6.283 * 2 + .8))))
    a, turns, rows = circle(18), 1 + .10 * (circle(18) / (2 * np.pi)), []
    for t, r in ((-.128, .012), (-.128, .031), (-.123, .034), (-.07, .0335), (.0, .035), (.07, .0335), (.123, .034), (.128, .031), (.128, .012)):
        rows.append(c + way * t + (r * turns)[:, None] * (np.cos(a)[:, None] * out + np.sin(a)[:, None] * up))
    hull(f, rows, red, "Hips")
    rings = f.rect(60, 60, lambda s: mix(np.broadcast_to(rgb("C9382E"), (len(s.u), 3)), rgb("4E0C0A"), ease(-.1, .5, np.sin(s.v * 34 + s.u * 6.283))))
    pole = f.rect(20, 60, wood("B08A58"))
    for s in (1, -1):
        ends = [c + way * s * t + (r * turns)[:, None] * (np.cos(a)[:, None] * out + np.sin(a)[:, None] * up) for t, r in ((.1275, .030), (.1295, .022), (.1290, .012), (.1295, .004))]
        hull(f, ends, rings, "Hips", closed=False, core=c)
        for h, v, far in ((.004, .006, .166), (-.013, -.004, .154), (.010, -.012, .160)):
            rod(f, [c + out * h + up * v + way * s * t for t in (.120, far, far + .004)], [.0042, .0042, .0018], pole, "Hips", 6)
    strap, brass = f.rect(60, 16, leather("4A3020")), f.rect(14, 14, metal(BRASS))
    for t in (-.066, .066):
        rod_ = [c + way * t + (.0375 * np.cos(k)) * out + (.0375 * np.sin(k)) * up for k in circle(16)]
        tube(f, rod_, .0052, strap, "Hips", 6, closed=True)
        box(f, c + way * t + out * .0425, (.0055, .0095, .0085), brass, "Hips")
    # 鬆開的一角，掛在下面。
    n, m = 6, 7
    flap = np.array([[c + way * (.105 - .19 * i / (n - 1) * (1 - .82 * j / (m - 1))) + out * (.034 * np.cos(-.5 - j * .14) + .004 * np.sin(i * 1.7 + j)) - up * .0 - Z * (.014 + .150 * j / (m - 1) * (1 - .10 * i / (n - 1))) for i in range(n)] for j in range(m)])
    face = f.rect(100, 90, cloth(RED, lambda s: .8 * ease(.2, .9, np.sin(s.u * 14 + s.v * 5)), lambda s: [("F2E4C4", ease(.012, .004, np.abs(np.minimum(np.minimum(s.u, 1 - s.u), 1 - s.v) - .06)))]))
    for s in (1, -1):
        f.grid(flap + out * .0012 * s, face, "Hips", flip=(np.cross(flap[0, 1] - flap[0, 0], flap[1, 0] - flap[0, 0]) @ out * s < 0))


def freight_papers(f, tree, x, z):
    """一疊貨運清單，用麻繩十字捆好，掛在腰帶前面。"""
    c = on(tree, x, z) + np.array([0, -.026, 0])
    lean = unit(np.array([.10, -.06, 1]))
    side = unit(X - lean * lean[0])
    out = np.cross(side, lean)
    out = out if out[1] < 0 else -out
    axes = np.array([side, out, lean])
    w = f.body.weights_near(np.array([c]), count=30, only=["Hips", "UpperLeg.L" if x > 0 else "UpperLeg.R"])[0]
    keep = lambda n: np.repeat(w[None], n, 0)  # noqa: E731
    dice = np.random.default_rng(43)

    def sheet(s):
        """朝外那張：抬頭、幾行字和一枚紅印。"""
        base = np.broadcast_to(rgb("EADFC4"), (len(s.u), 3))
        words = ease(.5, .2, np.abs((s.v * 11) % 1 - .5)) * (np.abs(s.v - .56) < .28) * (np.abs(s.u - .5) < .36) * ease(-.92, -.75, np.sin(s.u * 24 + np.floor(s.v * 11) * 2.1))
        seal = ease(.085, .07, np.hypot(s.u - .70, (s.v - .20) * 1.35))
        return mix(mix(mix(base, rgb("CBB88E"), .6 * ease(.4, .8, rough(s.p, 40, 2))), rgb("4A3A2C"), .75 * words), rgb("9E2A22"), .9 * seal)
    edge = f.rect(40, 40, lambda s: mix(np.broadcast_to(rgb("E3D5B4"), (len(s.u), 3)), rgb("A08A5E"), .8 * ease(.1, .7, np.sin(s.v * 60))))
    front = f.rect(90, 120, sheet)
    count = 6
    for i in range(count):
        slip = dice.uniform(-.0026, .0026, 2)
        mark = len(f.parts)
        box(f, c + out * (-.018 + .0072 * i) + side * slip[0] + lean * slip[1], (.044 - .0012 * (i % 2), .0033, .062 - .0014 * (i % 3)), front if i == count - 1 else edge, "Hips", axes)
        for part in f.parts[mark:]:
            part["w"] = keep(len(part["p"]))
    rope, first = rope_rect(f, "A98A54"), len(f.parts)
    d = .0245
    tube(f, [c + side * a + out * b for a, b in ((-.047, -d), (.047, -d), (.0485, 0), (.047, d), (0, d + .002), (-.047, d), (-.0485, 0))], .0030, rope, "Hips", 6, closed=True)
    tube(f, [c + lean * a + out * b for a, b in ((-.065, -d), (.065, -d), (.0665, 0), (.065, d), (0, d + .002), (-.065, d), (-.0665, 0))], .0030, rope, "Hips", 6, closed=True)
    knot = c + out * (d + .006)
    for s in (1, -1):
        tube(f, [knot, knot + side * s * .012 + lean * .010 + out * .004, knot + side * s * .023 + lean * .005 + out * .003, knot + side * s * .014 - lean * .003 + out * .003, knot], .0024, rope, "Hips", 5)
        tube(f, [knot, knot + side * s * .008 - lean * .014 + out * .003, knot + side * s * .012 - lean * .034 + out * .001], .0024, rope, "Hips", 5, caps=True)
    tube(f, [knot - side * .006, knot + side * .006], .0050, rope, "Hips", 6, caps=True)
    # 吊在腰帶上的繩環。
    tube(f, [c + lean * .064 + out * .004, c + lean * .094 + out * .012, c + lean * .096 - out * .004, c + lean * .064 - out * .006], .0030, rope, "Hips", 6)
    for part in f.parts[first:]:
        part["w"] = keep(len(part["p"]))


def dress_rowan(f, look):
    windblown(f, look, part=22, seed=43)
    shirt(f, "E6DCC4", look["bare"]["neck"])
    legs = trousers(f, "6B5B47", .30)
    vest = waistcoat(f, "3F6168", deep=.11, hem=.100, button=BRASS, count=4, bound="2F4A50")
    v = levels(f.body)
    # 背心袖孔到袖子之間的襯衫：一片肩蓋，下緣壓在袖子外面，縫線才乾淨。
    f.shell(("body",), [lambda q: np.abs(q[:, 0]) - v["arm"] + .050, lambda q: v["arm"] + .078 - np.abs(q[:, 0]), lambda q: q[:, 2] - v["shoulder"] + .190],
            lambda q: .003 + .0155 * ease(v["arm"] - .005, v["arm"] + .045, np.abs(q[:, 0])),
            f.rect(110, 90, cloth("E6DCC4")), smooth=8, line=30, rim=.010)
    rolled_sleeves(f, "E6DCC4", solid(vest), end=2.16, full=.70)
    boots(f, "5A3B28", .33, wide=.96)
    waist_ = f.body.follow([[0, -.1, levels(f.body)["waist"] - .055]])[0][0, 2]
    belt(f, (legs, vest), waist_, "4A2E1E", BRASS, tall=.040)
    outer = solid(legs, vest)
    shoulder_cloth(f, (vest, legs))
    rail_hammer(f, outer, .150, waist_ - .006)
    track_flags(f, outer, -.150, waist_ - .050)
    freight_papers(f, outer, .092, waist_ - .100)


# ---------- 動作 ----------

def listen(p):
    """側過頭，手攏在耳後聽。"""
    k = held(p, .22, .78)
    return {"UpperArm.L": (-46 * k, -30 * k, 0), "LowerArm.L": (-112 * k, -8 * k, -8 * k), "Hand.L": (-8 * k, 0, 0), "Head": (3 * k, 10 * k, -16 * k + 2 * k * wave(p * 2)),
            "Neck": (2 * k, 4 * k, -5 * k), "Spine": (4 * k, 2 * k, 0), "Chest": (3 * k, 2 * k, -4 * k)}


def crouch(walk):
    """蹲在車尾，兩手拉著煞車桿，身子跟著車顛。過彎和坡度由 carter.js 另外加上。"""
    turns = walk.reach_for(-.09, 0, 0, walk.hip[1] - SEAT)
    legs = {bone + tag: (a, 0, 0) for tag in (".L", ".R") for bone, a in zip(("UpperLeg", "LowerLeg", "Foot"), turns)}

    def pose(p):
        shake, sway = wave(p * 6), wave(p)
        out = dict(legs)
        out["move"] = (0, 0, SEAT - walk.hip[1])
        out |= {"Spine": (13 + .8 * shake, 0, 0), "Chest": (7 - .6 * shake, 0, 2 * sway), "Neck": (-6, 0, 3 * sway), "Head": (-9 + 1.0 * shake, 3 * sway, 11 * sway)}
        for tag, s in ((".L", 1), (".R", -1)):
            out |= {"UpperArm" + tag: (-46 + 1.6 * shake, -s * 4, 0), "LowerArm" + tag: (-34, 0, -s * 14), "Hand" + tag: (8, 0, 0)}
        return out
    return pose


PERSON = dict(
    base="male", glance=-1, swing=20, tint=(.52, .57, .56),
    stance={"Spine": (0, 1, 2), "Chest": (-1, 0, 1), "Neck": (0, 1.5, 0), "Head": (-1, 3.5, -3), "UpperArm.R": (4, 0, 0), "LowerArm.R": (-14, 0, -5), "UpperArm.L": (2, 0, 0), "LowerArm.L": (-6, 0, 0)},
    build=dict(all=(.985, .985, .985), hips=(.96, .97, .985), spine=(.95, .96, .985), chest=(.99, .98, .985), upperChest=(1.03, .99, .985), neck=(.98, .98, .92), head=(.985, .985, .99),
               leftUpperArm=(.985, 1.04, 1.04), leftLowerArm=(.985, 1.05, 1.05), leftUpperLeg=(.99, .99, 1.0), leftLowerLeg=(.98, .98, 1.0)),
    pose=dict(leftUpperArm=(0, 68, 0), leftLowerArm=(-16, -3, 0), leftHand=(8, 8, 8), leftUpperLeg=(0, -5, 0), leftLowerLeg=(0, 3, 0)) | BARE_ARM | dict(rightUpperArm=(0, -67, 0))
    | fingers("left", LOOSE) | fingers("right", LOOSE),
    face=dict(eyes=(1.0, .90), jaw=.97, width=.98, chin=.003, nose=.003, ears=.007),
    look=MAN | dict(skin="E6B48C", blush="D87458", rosy=.36, freckles=.5, lips="B86C5A", lip=.35, line="824A38", age=0, smile=1.5, crease=.0048,
                    iris=("6A4418", "D29A48", 1.0), gaze=.06, near=.04, lash=dict(color="2A1E1C", wide=.0027, low=.0006, wing=.0026, shape=[.6, .9, 1, .8]),
                    brow=BROW("4A2A1A", .0185, .0222, .0027, .0180), hair=dict(dark="3E2114", mid="70402A", light="B8784E"), beard=None, bare=dict(neck=(.070, .034, .052, .02), arm=.40)))


def build(out):
    PERSON["look"] = {k: v for k, v in PERSON["look"].items() if v is not None}
    kept = {}

    def dressed(f, look):
        speaking_mouth(f, look)
        dress_rowan(f, look)
        kept["body"] = f.body

    def finish(objects, rig):
        # Blender 5 起新的表情鍵預設為 1，匯出前歸零，否則一直閉眼張嘴。
        for o in objects.values():
            for key in (o.data.shape_keys.key_blocks if o.data.shape_keys else ()):
                key.value = 0

        def clip(p):
            pose = idle(p * .75, PERSON, {})
            for bone, turned in listen(p).items():
                pose[bone] = tuple(np.add(pose.get(bone, (0, 0, 0)), turned))
            return pose
        record(rig, "Gesture", 72, clip, 3)
        record(rig, "Ride", 48, crouch(Walk(kept["body"], -.2)), 1)
    make("rowan", PERSON, dressed, out=out / "npc-rowan-carter.glb", clips=("Idle", "Walk", "Talk"), finish=finish)


if __name__ == "__main__":
    words = [w for w in (sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []) if w != "--draft"]
    out = Path(words[words.index("--out") + 1]) if "--out" in words else OUT
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build(out)
