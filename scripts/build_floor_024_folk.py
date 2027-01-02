"""Run with blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_folk.py [-- name ...]

Townspeople of the main city on CC0 base bodies (see scripts/data/README.md). A further person is an entry in PEOPLE:
base, build, pose, face, colours, and the garments to put on. Every garment fits itself to the body it gets.
The files the game loads are the lighter ones build_floor_024_light_folk.py derives from what this writes (committed first).
"""
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from floor_024_kit import export  # noqa: E402
from floor_024_folk_kit import BONES, FPS, Body, Figure, Walk, ease, record, wave  # noqa: E402
from floor_024_folk_people import PEOPLE  # noqa: E402
from floor_024_folk_trades import *  # noqa: E402,F403
from floor_024_folk_wear import *  # noqa: E402,F403

root = Path(__file__).resolve().parents[1]
def worn(f, rect):
    """Everything that is painted on one rectangle, as cloth for what goes over it."""
    return [(p["p"], p["faces"]) for p in f.parts if p["rect"] == rect]


def naked(f):
    """The body below the clothes, as the thing a skirt hangs from."""
    return f.body.p, f.body.faces[f.body.labels == "body"]


def dress_fisher(f, look):
    short_hair(f, look)
    moustache(f, look)
    flat_cap(f)
    shirt(f, "E9DFC8", look["bare"]["neck"])
    legs = trousers(f, "6A6154", .30)
    vest = waistcoat(f, "46505F")
    rolled_sleeves(f, "E9DFC8", solid(vest))
    boots(f, "5C3E2C", .37)
    apron(f, (legs, vest), "6E5038", .985, .50, 74)
    rope_belt(f, (legs, vest), 1.0)


def dress_flower(f, look):
    bun_hair(f, look)
    blouse = shirt(f, "F1E8D6", look["bare"]["neck"], collar=False)
    arms = puffed_sleeves(f, "F1E8D6")
    top = bodice(f, "7C9177")
    body = naked(f)
    long, sway = skirt(f, (body,), "9E6A55", .985, .085, trim="E6D3AE")
    apron(f, (long,), "EFE3CB", .985, .36, 62, folds=.006, waves=4, corner=.10, rect=(210, 230), skirt=(long[0], sway))
    boots(f, "6B4430", .21, wide=.88, toe=.88)
    shawl(f, [top, body, blouse, *worn(f, arms)], "CDBB98", "8E5A4C")
    basket(f)


def waist(vest):
    return vest[0][:, 2].min() + .030


def skirts(f, vest, color, hem, width, trim=None, folds=.014, count=7):
    """The lower half of a tunic or a coat, from just above the edge of the upper half."""
    b = f.body
    arms = b.w[:, [i for i, n in enumerate(BONES) if "Arm" in n or "Hand" in n]].sum(1) > .2
    trunk = b.p, b.faces[(b.labels == "body") & ~arms[b.faces].any(1)]
    return skirt(f, (trunk, vest), color, waist(vest), hem, width, folds, count, trim, rows=8, cols=46)


def dress_baker(f, look):
    start = len(f.parts)
    bun_hair(f, look, bun=False)
    coif(f, f.parts[start:])
    blouse = shirt(f, "EFE6D4", look["bare"]["neck"], collar=False)
    top = bodice(f, "8A6660", deep=.045, wide=.085, straps=True)
    puffed_sleeves(f, "EFE6D4", solid(top, blouse))
    body = naked(f)
    long, sway = skirt(f, (body,), "6C7684", .985, .085, width=.33, trim=None)
    apron(f, (long,), "F3ECDD", .985, .22, 74, folds=.007, waves=4, corner=.06, band=.030, stain="FFFDF6", rect=(230, 230), skirt=(long[0], sway))
    boots(f, "4E3A2E", .21, wide=.95, toe=.9)
    left, right = grip(f.body, ".L")[0], grip(f.body, ".R")[0]
    bowl(f, np.array([left[0] - .085, left[1] - .02, min(left[2], right[2]) - .035]), "LowerArm.L")


def dress_mender(f, look):
    short_hair(f, look)
    moustache(f, look)
    long_beard(f, look)
    knit_cap(f, "86564A", "B7A382")
    shirt(f, "D9CFB9", look["bare"]["neck"])
    legs = trousers(f, "5E5A55", .28)
    vest = waistcoat(f, "6E6B56", deep=.11, count=5, button="6B4A30")
    rolled_sleeves(f, "D9CFB9", solid(vest), end=2.45)
    boots(f, "4C3A2F", .34)
    belt(f, (legs, vest), .985, "4A3222")
    needle(f)
    crate_and_net(f, .45)


def dress_ferry(f, look):
    loose_hair(f, look, side=(-30, -42), ends=.010, wild=.35, count=9, part=-16, fringe=((40, 8), (29, 13), (14, 16), (-1, 16), (-17, 15), (-38, 8)))
    shirt(f, "DCE0DC", look["bare"]["neck"])
    trousers(f, "4F5862", .28, .86)
    vest = waistcoat(f, "9C8763", deep=.13, hem=.085, button="5C4630", bound="84704F")
    long, sway = skirts(f, vest, "9C8763", .80, .185, folds=.008, count=5)
    rolled_sleeves(f, "DCE0DC", solid(vest), end=1.75, full=.45)
    boots(f, "5B4638", .36, wide=.92, toe=.9)
    belt(f, (long, vest), waist(vest), "5A3C28")
    rope_coil(f, (vest, long), turns=3)


def dress_guard(f, look):
    short_hair(f, look)
    moustache(f, look, 1.7)
    kettle_hat(f)
    teal, cream = "4C7A7C", "DFD6C0"
    trousers(f, "55524E", .30, .70)
    v = levels(f.body)
    vest = waistcoat(f, teal, deep=.03, hem=.085, count=0, sign=lambda s: [sash_mark(s, cream, (0, v["neck"] - .285), .070)])
    long_sleeves(f, "A99F8C", "6E4D36", solid(vest))
    long, sway = skirts(f, vest, teal, .60, .215, cream, folds=.016, count=6)
    boots(f, "3E332D", .40)
    belt(f, (vest, long), waist(vest), "4A3222")
    body = naked(f)
    shawl(f, [vest, body], "8A939A", "B9A162", tied=False, paint=mail("8A939A", "B9A162"))
    halberd(f)


def dress_child(f, look):
    loose_hair(f, look, side=(-14, -34), wild=1.0, count=10, part=14, fringe=((42, 12), (28, 12), (12, 15), (-4, 11), (-20, 14), (-36, 9)))
    shirt(f, "E8DCC2", look["bare"]["neck"], collar=False, room=.004)
    trousers(f, "6B5B4A", .195, .68)
    tunic = waistcoat(f, "77846A", deep=.03, hem=.085, count=0, sign=lambda s: [], bound="66735A", room=.75)
    long_sleeves(f, "E8DCC2", "D3BF98", None, start=.40, room=(.008, .011, .013, .015, .011))
    long, sway = skirts(f, tunic, "77846A", .435, .165, "CDB27A", folds=.012, count=7)
    boots(f, "6A4630", .205, wide=.88, toe=.80, short=True)
    belt(f, (tunic, long), waist(tunic), "5A3C28", tall=.026)
    scarf(f, (tunic, long), "A3584A", "EAD9B6", thick=.022, tail=.20)
    toy_boat(f)


def dress_merchant(f, look):
    short_hair(f, look)
    moustache(f, look)
    wide_hat(f, "5E4836", "A98450", "5A8A86")
    coat = "6A4A55"
    shirt(f, "E2D2AE", look["bare"]["neck"])
    trousers(f, "4A4038", .30, .55)
    vest = waistcoat(f, coat, deep=.12, hem=.085, button="C9A45C", count=3, bound=coat)
    long_sleeves(f, coat, "A8844F", solid(vest))
    long, sway = skirts(f, vest, coat, .40, .245, "A8844F", folds=.018, count=6)
    boots(f, "54382A", .38)
    belt(f, (vest, long), waist(vest), "A98450", tall=.048)
    outer = solid(vest, long)
    flap = f.rect(44, 50, cloth(coat, None, lambda s: [(shadow(rgb(coat), .5), np.maximum(ease(.06, .03, np.abs(s.v - .34)), ease(.07, .03, np.minimum(np.minimum(s.u, 1 - s.u), 1 - s.v)))),
                                                       ("C9A45C", ease(.085, .065, np.hypot(s.u - .5, s.v - .26)))]))
    for x, z, w, h in ((.118, .83, .050, .060), (-.118, .83, .050, .060), (.128, .66, .054, .062), (-.128, .66, .054, .062), (.082, 1.225, .034, .036), (-.082, 1.225, .034, .036)):
        laid_on(f, outer, (x, z), (w, h), flap, (lambda g: moves_with(g, long[0], sway)) if z < 1 else lambda g: f.body.weights_near(g.reshape(-1, 3), only=["Chest", "Spine"]), lift=.012)
    pack(f, (vest, long), "7C5A3C", "96704A", "4E3424")


def dress_matron(f, look):
    start = len(f.parts)
    bun_hair(f, look, bun=False)
    coif(f, f.parts[start:], "B4553F", "E6CFA0")
    blouse = shirt(f, "EDE2CC", look["bare"]["neck"], collar=False)
    top = bodice(f, "5C4A3E", deep=.06, wide=.095)
    puffed_sleeves(f, "EDE2CC", solid(top, blouse))
    body = naked(f)
    long, sway = skirt(f, (body,), "4E6078", .985, .085, width=.32, trim="C9B48A")
    apron(f, (long,), "E3D6BA", .985, .30, 66, folds=.007, waves=4, corner=.08, rect=(220, 230), skirt=(long[0], sway))
    boots(f, "4E3A2E", .21, wide=.92, toe=.88)
    basket(f, fill="market")


def dress_porter(f, look):
    short_hair(f, look)
    knit_cap(f, "5A6A70", "8A9A9A")
    shirt(f, "CDBE9E", look["bare"]["neck"])
    legs = trousers(f, "5C5244", .30)
    vest = waistcoat(f, "6A4E36", deep=.10, count=3, button="4A3424")
    rolled_sleeves(f, "CDBE9E", solid(vest))
    boots(f, "4A3628", .36)
    belt(f, (legs, vest), .985, "3E2A1C")
    crate(f)


def dress_elder(f, look):
    short_hair(f, look)
    moustache(f, look, 1.2)
    flat_cap(f, "6E6A5E", "4A473F")
    coat, trim = "5E6A58", "4A5446"
    shirt(f, "DCD3BE", look["bare"]["neck"])
    trousers(f, "57514A", .30, .55)
    vest = waistcoat(f, coat, deep=.12, hem=.085, button="8A6A44", count=3, bound=coat)
    long_sleeves(f, coat, trim, solid(vest), start=.40, room=(.007, .010, .013, .015, .012))
    long, sway = skirts(f, vest, coat, .52, .225, trim, folds=.016, count=6)
    boots(f, "45362C", .30)
    belt(f, (vest, long), waist(vest), "4A3222")
    scarf(f, (vest, long), "8E6A4A", "C9B48A", thick=.022, tail=.18)
    cane(f)


def dress_herbalist(f, look):
    bun_hair(f, look, part=-10, bun=False)
    straw_hat(f)
    shirt(f, "E4DAC4", look["bare"]["neck"], collar=False)
    trousers(f, "5A3A2C", .29, .86)
    tunic = waistcoat(f, "6B7546", deep=.05, hem=.085, count=0, sign=lambda s: [], bound="5E6A3E")
    long, sway = skirts(f, tunic, "6B7546", .47, .215, folds=.014, count=7)
    rolled_sleeves(f, "E4DAC4", solid(tunic), end=2.40, full=.75)
    boots(f, "7A5A40", .30, wide=.95, toe=.92)
    z = waist(tunic)
    belt(f, (tunic, long), z, "6A4028", tall=.030)
    braid(f, look, [tunic, long])
    herb_kit(f, [tunic, long], (long[0], sway), z)


def idle(p, person, seated):
    """Four seconds of breathing with one small glance to the side, on top of the stance and the work of the person."""
    breath, look = wave(p * 2), ease(.30, .42, p) * (1 - ease(.64, .80, p))
    side = person.get("glance", 1)
    pose = dict(Spine=(.5 * breath, 0, .5 * wave(p)), Chest=(-.7 * breath, 0, 0), Neck=(.2 * breath, 0, 4 * side * look),
                Head=(.4 * breath + 1.5 * look, 1.5 * side * look, 11 * side * look + .8 * wave(p, 1, .1)))
    for tag, s in ((".L", 1), (".R", -1)):
        pose["UpperArm" + tag], pose["LowerArm" + tag] = (.5 * breath, -.5 * s * breath, 0), (-.8 * breath, 0, 0)
    for extra in (person.get("stance", {}), person["work"](p) if "work" in person else {}, seated):
        for bone, turn_ in extra.items():
            pose[bone] = tuple(np.add(pose.get(bone, (0, 0, 0)), turn_))
    return pose


def stroll(p, person):
    """What the upper body does while walking. An arm that carries something swings a little and bobs with the steps,
    so what it holds moves with the walk without flying about."""
    step, carries = math.cos(2 * math.pi * p), person.get("carries", "")
    bounce = math.cos(4 * math.pi * p)
    pose = dict(Spine=(1.5, 0, 2 * step), Chest=(1, 0, 3.5 * step), Neck=(-1, 0, -2 * step), Head=(-1.2 + .6 * wave(p * 2, 1, .2), 0, -3.2 * step))
    for tag, s in ((".L", 1), (".R", -1)):
        swing = person.get("swing", 16) * s * step
        hold = person.get("hold", 4.5) * s * step
        pose["UpperArm" + tag], pose["LowerArm" + tag] = ((hold, 0, 0), (-2.2 * bounce, 0, 0)) if tag in carries else ((swing, 0, 0), (-9 + .45 * swing, 0, 0))
    for bone, turn_ in person.get("stroll", {}).items():
        pose[bone] = tuple(np.add(pose.get(bone, (0, 0, 0)), turn_))
    return pose


def calm(person):
    """The person without the work of their trade, for the short clips."""
    return {k: v for k, v in person.items() if k != "work"}


def free_arms(person):
    """The sides whose hands hold nothing, the waving hand first."""
    carries = person.get("carries", "")
    first = person.get("wave_side", ".R")
    return [t for t in (first, ".L" if first == ".R" else ".R") if t not in carries]


def talk(p, person, seated):
    """Two seconds of talking: nods on the words, the chest lifting, the free hand opening forward and back."""
    pose = idle(p, calm(person), seated)
    out = .5 - .5 * math.cos(2 * math.pi * p)
    words = max(0, wave(p * 4)) ** .8
    for bone, turn_ in {"Head": (4 * words - 1.5 * out, 0, 4 * wave(p, 1, .1)), "Neck": (1.5 * words, 0, 0), "Chest": (-1.5 * out, 0, 1.5 * wave(p))}.items():
        pose[bone] = tuple(np.add(pose.get(bone, (0, 0, 0)), turn_))
    free = free_arms(person)
    if free:
        tag, s = free[0], 1 if free[0] == ".L" else -1
        for bone, turn_ in {"UpperArm" + tag: (-14 * out, 0, 0), "LowerArm" + tag: (-48 * out + 6 * wave(p * 4) * out, 0, 0),
                            "Hand" + tag: (-12 * out, 0, -s * 10 * out)}.items():
            pose[bone] = tuple(np.add(pose.get(bone, (0, 0, 0)), turn_))
    return pose


def greet(p, person, seated):
    """A wave of the free hand: the arm out to the side, the forearm raised beside the head (turning about the same axis as
    the arm, or the elbow would bend it forward), the hand swung three times, then lowered."""
    pose = idle(p * .5, calm(person), seated)
    tag = free_arms(person)[0]
    s = 1 if tag == ".L" else -1
    up = ease(.0, .22, p) * (1 - ease(.80, 1, p))
    hello = wave(p * 3) * ease(.18, .30, p) * (1 - ease(.72, .84, p))
    for bone, turn_ in {"UpperArm" + tag: (-14 * up, -s * 50 * up, 0), "LowerArm" + tag: (-22 * up, -s * (74 + 16 * hello) * up, 0),
                        "Hand" + tag: (0, -s * 8 * hello * up, 0), "Head": (-2 * up, 0, s * 6 * up), "Chest": (0, -s * 2 * up, s * 2 * up)}.items():
        pose[bone] = tuple(np.add(pose.get(bone, (0, 0, 0)), turn_))
    return pose


def bare_legs(f, look, low, high, color=None, room=.0012):
    """Shins (or stockings) between the boot and the hem, so the legs run unbroken from the clothes to the shoes."""
    v = levels(f.body)
    tone = color or look["skin"]
    f.shell(("body",), [lambda q: q[:, 2] - low, lambda q: high - q[:, 2], lambda q: .22 - np.abs(q[:, 0])], room,
            f.rect(60, 60, plain(tone)), smooth=2, rim=0)


def satchel(f, under, strap="6A4630", bag="D8C9A6", side=1):
    """A small cloth bag on the hip and its strap from the other shoulder across the chest."""
    b, v, tree = f.body, levels(f.body), solid(*under)

    def on(x, z, front, lift):
        x, _, z = b.follow([[x, 0, z]])[0][0]
        hit = tree.ray_cast(Vector((x, -front, z)), Vector((0, front, 0)))[0]
        return np.array([x, (hit.y if hit else 0) - front * lift, z])
    hip = on(side * .13, v["hips"] + .02, 1, .028)
    path = [on(-side * .09, v["shoulder"] + .02, -1, .008), on(-side * .09, v["shoulder"] + .02, 1, .010),
            on(-side * .05, v["shoulder"] - .10, 1, .008), on(side * .03, v["shoulder"] - .24, 1, .008), on(side * .10, v["hips"] + .10, 1, .012), hip + [0, 0, .04]]
    band = f.rect(24, 120, leather(strap))
    tube(f, bend(np.array(path), 16), .0075, band, "Chest", 5)
    sack = f.rect(80, 80, cloth(bag, None, lambda s: [(shadow_hex(bag, .6), .8 * ease(.05, .02, np.abs(s.v - .62)))]))
    box(f, hip, np.array([.032, .020, .042]), sack, "Hips")


def dress_kid_boy(f, look):
    loose_hair(f, look, side=(-20, -36), wild=1.0, count=11, part=10, fringe=((42, 12), (28, 14), (12, 16), (-4, 14), (-20, 15), (-36, 10)))
    tunic = waistcoat(f, "3E6E6C", deep=.03, hem=.085, count=0, sign=lambda s: [], bound="E6DCC4", room=.75)
    shirt(f, "3E6E6C", look["bare"]["neck"], collar=False, room=.004)
    rolled_sleeves(f, "3E6E6C", solid(tunic), end=1.75, full=.45)
    legs = trousers(f, "6A4A32", .30)
    long, sway = skirts(f, tunic, "3E6E6C", .56, .175, folds=.012, count=7)
    bare_legs(f, look, .0, .32)
    boots(f, "6A4630", .205, wide=.88, toe=.80, short=True)  # the base leg ends at .12: a sandal would leave a gap
    rope_belt(f, (tunic, long), waist(tunic))
    satchel(f, (tunic, long))


def dress_kid_girl(f, look):
    loose_hair(f, look, side=(-30, -40), ends=.010, count=10, part=-4, fringe=((40, 8), (29, 12), (14, 14), (-1, 14), (-17, 13), (-38, 8)))
    blouse = shirt(f, "EEE6D4", look["bare"]["neck"], collar=False, room=.004)
    long_sleeves(f, "EEE6D4", "E2D6BC", None, start=.40, room=(.010, .013, .016, .018, .012))
    top = bodice(f, "D2A23C", lace="D2A23C", deep=.05, wide=.09, straps=True)
    body = naked(f)
    long, sway = skirt(f, (body,), "D2A23C", .70, .33, width=.24, trim="9A6A2A", folds=.014, count=9)
    bare_legs(f, look, .0, .42)
    bare_legs(f, look, .0, .30, color="EEE6D4", room=.0030)
    boots(f, "7A5036", .215, wide=.88, toe=.82, short=True)
    scarf(f, (top, blouse), "A8342C", "A8342C", thick=.016, tail=.08)
    for side in (1, -1):
        braid(f, look, [top, blouse], side=side, long=.12, tie_color="E2B83A", tie=.016)
    basket(f, side="right", fill="fish")


def dress_elder_man(f, look):
    short_hair(f, look)
    moustache(f, look, 1.3)
    long_beard(f, look, long=.06)
    knit_cap(f, "7A3632", "6A2E2A")
    shirt(f, "2E3650", look["bare"]["neck"])
    legs = trousers(f, "5E626A", .34)
    vest = waistcoat(f, "2E3650", deep=.02, hem=.150, count=0, sign=lambda s: [], bound="262C44")
    long_sleeves(f, "2E3650", "262C44", None, start=.40, room=(.012, .014, .015, .016, .013))  # tucking over the body pushed the hanging sleeve out
    boots(f, "5A4232", .36, wide=1.02)
    cane(f)


def dress_elder_woman(f, look):
    bun_hair(f, look)
    blouse = shirt(f, "E8E0CE", look["bare"]["neck"], collar=False)
    arms = puffed_sleeves(f, "E8E0CE")
    top = bodice(f, "E8E0CE", lace="E8E0CE", deep=.03, wide=.08)
    body = naked(f)
    long, sway = skirt(f, (body,), "5E3450", .985, .05, width=.32)
    apron(f, (long,), "7A5240", .985, .32, 64, folds=.007, waves=4, corner=.08, rect=(220, 230), skirt=(long[0], sway))
    boots(f, "3A2E28", .10, wide=.92, toe=.88, short=True)
    shawl(f, [top, body, blouse, *worn(f, arms)], "5E6A3A", "4A5430")
    basket(f, fill="market")
    glasses(f)


def glasses(f, color="5A4630", r=.0150):
    """Round wire spectacles on the nose, with arms back to the ears."""
    b, m = f.body, f.body.mark
    front = b.eye_q[:, 1].min() - .006
    near = lambda q: b.follow([q])[0][0]  # noqa: E731
    wire = f.rect(8, 8, plain(color))
    a = np.linspace(0, 2 * np.pi, 14, endpoint=False)
    for s in (1, -1):
        c = np.array([s * abs(m["eye"][0]), front, m["eye"][2]])
        tube(f, [near(c + [r * math.cos(t), 0, r * math.sin(t)]) for t in a], .0019, wire, "Head", 5, closed=True)
        tube(f, [near(c + [s * r, 0, .002]), near(c + [s * (r + .012), .02, .003]), near(c + [s * (r + .016), .07, .0])], .0016, wire, "Head", 4)
    tube(f, [near([abs(m["eye"][0]) - r, front, m["eye"][2] + .002]), near([0, front - .003, m["eye"][2] + .004]), near([-abs(m["eye"][0]) + r, front, m["eye"][2] + .002])], .0016, wire, "Head", 4)


def stowed(f, node):
    """A shape that folds every point of `node` into the middle of the hips, where the body hides it."""
    hips = np.array([0, 0, levels(f.body)["hips"]])
    for part in f.parts:
        if part["node"] == node:
            part["shapes"]["Stow"] = np.broadcast_to(hips, part["p"].shape).copy()


def stow_while_walking(objects, frames):
    """Keys Stow at 1 through the Walk clip, in a slot of the same action; the other clips keep what he sits on."""
    walk = bpy.data.actions["Walk"]
    for obj in objects.values():
        keys = obj.data.shape_keys
        if not keys or "Stow" not in keys.key_blocks:
            continue
        slot = walk.slots.new(id_type="KEY", name=obj.name)
        keys.animation_data_create()
        keys.animation_data.action = walk
        keys.animation_data.action_slot = slot
        block = keys.key_blocks["Stow"]
        block.value = 1
        for frame in (0, frames):
            block.keyframe_insert("value", frame=frame)
        block.value = 0
        track = keys.animation_data.nla_tracks.new()
        track.name = "Walk"
        strip = track.strips.new("Walk", 0, walk)
        strip.action_slot = slot
        track.mute = True
        keys.animation_data.action = None


def stick_path(walk, frames, down=.45, lift=.045):
    """Where the foot of a walking stick goes in one cycle, from its place at rest (across, back, up). It is put down
    with the left foot, so with the right hand forward, and runs back with the ground as the feet do while it is down."""
    reach = walk.reach / walk.stand * down

    def at(p):
        p %= 1
        if p < down:
            return 0, -reach + 2 * reach * p / down, 0
        s = (p - down) / (1 - down)
        return 0, reach - 2 * reach * (ease(0, 1, s) * .8 + s * .2), lift * math.sin(math.pi * s)
    return at


def hold_the_stick(rig, foot, clips):
    """Keys the right arm in every key of the clips so the foot of the stick in the hand is where clips[name] =
    (frames, step, path) puts it: path(p) is the way from where the stick would stand under the hand. The hand turns
    about the wrist to point the stick there, and the elbow bends until the stick, which does not get longer, reaches."""
    from mathutils import Matrix, Vector
    hand, arm, data, scene = rig.pose.bones["Hand.R"], rig.pose.bones["LowerArm.R"], rig.animation_data, bpy.context.scene
    local = hand.bone.matrix_local.inverted() @ Vector(foot)

    def turned(bone, about, q):
        bone.matrix = Matrix.Translation(about) @ q.to_matrix().to_4x4() @ Matrix.Translation(-about) @ bone.matrix
        bpy.context.view_layer.update()

    def point(to):
        h = hand.matrix.translation.copy()
        turned(hand, h, (hand.matrix @ local - h).rotation_difference(to - h))
        return (hand.matrix @ local).z - to.z

    for bone in (hand, arm):
        bone.rotation_mode = "QUATERNION"
    for name, (frames, step, path) in clips.items():
        action = bpy.data.actions[name]
        data.action = action
        if action.slots:
            data.action_slot = action.slots[0]
        keys = range(0, frames + 1, step)
        moved = []
        for f in keys:
            scene.frame_set(f)
            moved.append(hand.head - hand.bone.head_local)
        under = Vector(foot) + sum(moved, Vector()) / len(moved) * Vector((1, 1, 0))
        for f in keys:
            scene.frame_set(f)
            to = under + Vector(path(f / frames))
            miss, last, bend = point(to), None, 0.0
            for _ in range(8):
                if abs(miss) < .002:
                    break
                slope = -1.0 if last is None or abs(miss - last[0]) < 1e-6 else (miss - last[0]) / (bend - last[1])
                step_ = max(-.15, min(.15, -miss / slope)) if last is not None else .03 * (1 if miss < 0 else -1)
                last = miss, bend
                bend += step_
                turned(arm, arm.matrix.translation.copy(), Matrix.Rotation(step_, 4, "X").to_quaternion())
                miss = point(to)
            arm.keyframe_insert("rotation_quaternion", frame=f)
            hand.keyframe_insert("rotation_quaternion", frame=f)
        data.action = None
    for bone in rig.pose.bones:
        bone.rotation_quaternion, bone.location = (1, 0, 0, 0), (0, 0, 0)


def make(name, person=None, dress=None, out=None, clips=("Idle", "Walk", "Talk", "Wave"), finish=None):
    """finish(objects, rig): a last change before the export, such as a lower count of faces."""
    person = person or PEOPLE[name]
    body = Body(root / f"scripts/data/floor_024_folk_{person['base']}.npz", person["build"], person["pose"], person["face"])
    f = Figure("Folk " + name, body)
    skin(f, person["look"])
    eyes(f, person["look"])
    (dress or globals()["dress_" + name])(f, person["look"])
    if "stow" in person:
        stowed(f, person["stow"])
    tip = min(p["p"][p["p"][:, 2] < .03, 1].min(initial=0) for p in f.parts if p["node"] == "Body")
    objects = f.build(tint=person.get("tint", (.55, .61, .58)))
    rig = f.skeleton()
    for o in objects.values():
        o.parent = rig
        o.modifiers.new("Armature", "ARMATURE").object = rig
    bpy.context.scene.render.fps = FPS
    # gait: frames of one cycle of two steps, speed in m/s and the up-and-down of the hips; a child steps short and quick.
    gait = dict(frames=24, speed=1.2, bob=.014) | person.get("gait", {})
    frames = gait["frames"]
    walk = Walk(body, tip, speed=gait["speed"], seconds=frames / FPS)
    seated = walk.sit(person["seat"] + .085) if "seat" in person else {}
    still = lambda p: (0, 0, 0)  # noqa: E731
    made = {}
    if "Idle" in clips:
        record(rig, "Idle", 96, lambda p: idle(p, person, seated), 4)
        made["Idle"] = 96, 4, still
    if "Walk" in clips:
        record(rig, "Walk", frames, walk.clip(lambda p: stroll(p, person), bob=gait["bob"]), 1)
        made["Walk"] = frames, 1, stick_path(walk, frames)
    if "Talk" in clips:
        record(rig, "Talk", 48, lambda p: talk(p, person, seated), 2)
        made["Talk"] = 48, 2, still
    if "Wave" in clips and free_arms(person):
        record(rig, "Wave", 36, lambda p: greet(p, person, seated), 2)
        made["Wave"] = 36, 2, still
    if getattr(f, "stick", None) is not None:
        hold_the_stick(rig, f.stick, made)
    if "stow" in person:
        stow_while_walking(objects, frames)
    if finish:
        finish(objects, rig)
    out = out or root / "docs/demos/floor-024" / f"folk_{name}.glb"
    export(out, animations=True)
    count = {n: sum(len(p.vertices) - 2 for p in o.data.polygons) for n, o in objects.items()}
    high = [v.co.z for v in objects["Body"].data.vertices]
    clips = [a.name for a in bpy.data.actions if a.users]
    print("FOLK", out.name, out.stat().st_size, "bytes", count, "triangles", round(min(high), 3), round(max(high), 3), "m", clips, gait)
    return out


if __name__ == "__main__":
    for name in sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else PEOPLE:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        make(name)
