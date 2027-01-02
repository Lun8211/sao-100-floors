"""Sylvern, the named wyvern of floor 85, after the approved turnaround sheet.
Axes as in glTF: X to the creature's left, Y up, +Z forward, metres. Origin on the ground between the feet.

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_085_sylvern.py
  -> $FLOOR085_MODEL_DIR (default: <tmp>/floor-085-models)/sylvern.glb and sylvern_low.glb (one 1024 / 512 WebP picture, two materials:
     SylvernBody and SylvernMembrane, the second double sided for the wing membranes and tail fins).
Bound with the wings spread; the file stands in the first frame of Perch (wings folded). 44 joints.
Clips (in place, the game moves the root): Glide 2.0 s loop, Flap 0.8 s loop, Bank 1.2 s loop, Land 1.0 s (ends on Perch frame 0),
Perch 4.0 s loop, Look 1.5 s, Takeoff 1.0 s (ends on Glide frame 0). Head top about 2.6 m, nose to fin 5.7 m, span 7 m.
"""
import json
import struct
import os
import sys
import tempfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import floor_085_kit as kit  # noqa: E402
import floor_024_rig as rigmod  # noqa: E402
from floor_024_rig import FPS, Pose, Rig, aim, blend, keys, reach, rx, ry, rz, turn  # noqa: E402
from floor_085_kit import TAU, Atlas, aim2, count, fbm, hexc, lathe, length, mix, smooth, spline, tube, unit  # noqa: E402

OUT = Path(os.environ.get("FLOOR085_MODEL_DIR") or Path(tempfile.gettempdir()) / "floor-085-models")
WORK = OUT / "work"
X, UP, FWD = np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), np.array([0, 0, 1.0])
SIDES = (("L", 1.0), ("R", -1.0))

SLATE, TEAL, IVORY = hexc("626C79"), hexc("456363"), hexc("E4CBA9")
AMBER, CLAW, INK = hexc("D89C41"), hexc("3D3631"), hexc("262B33")

# ---------------------------------------------------------------- skeleton
SPINE = [("Head", (0, 2.36, .14)), ("Neck5", (0, 2.25, .16)), ("Neck4", (0, 2.12, .20)), ("Neck3", (0, 1.98, .22)), ("Neck2", (0, 1.82, .23)),
         ("Neck1", (0, 1.64, .20)), ("Chest", (0, 1.46, .12)), ("Spine2", (0, 1.32, .0)), ("Spine1", (0, 1.20, -.18)), ("Hips", (0, 1.10, -.38)),
         ("Tail1", (0, 1.00, -.64)), ("Tail2", (0, .86, -1.06)), ("Tail3", (0, .74, -1.52)), ("Tail4", (0, .66, -2.02)), ("Tail5", (0, .62, -2.52)),
         ("Tail6", (0, .63, -3.02)), ("Tail7", (0, .68, -3.52)), ("Tail8", (0, .78, -3.98))]
TAIL_TIP = np.array([0, .88, -4.32])
# body radius at each spine key and the tail tip: (towards the back, towards the side)
RADII = [(.11, .095), (.125, .10), (.135, .11), (.15, .12), (.175, .14), (.23, .185), (.35, .27), (.375, .29), (.355, .285), (.30, .255),
         (.21, .18), (.16, .14), (.12, .105), (.09, .08), (.072, .064), (.06, .053), (.05, .044), (.042, .036), (.022, .02)]
JAW = np.array([0, 2.33, .10])
# left wing, bound spread; the right is the mirror
WING = dict(UpperArm=(.20, 1.60, -.02), Forearm=(.84, 1.74, -.20), Wrist=(1.72, 1.86, -.02), F1a=(1.72, 1.86, -.02), F1b=(2.60, 1.94, -.36),
            F2a=(1.72, 1.86, -.02), F2b=(2.28, 1.80, -.72), F3=(1.72, 1.86, -.02))
WING_PARENT = dict(UpperArm="Chest", Forearm="UpperArm", Wrist="Forearm", F1a="Wrist", F1b="F1a", F2a="Wrist", F2b="F2a", F3="Wrist")
TIP = dict(F1=np.array([3.48, 1.86, -.88]), F2=np.array([2.68, 1.68, -1.50]), F3=np.array([1.88, 1.70, -1.48]))
HIP_ATTACH = np.array([.26, 1.14, -.62])
CLAW_DIR = unit(np.array([.10, .35, 1.0]))
LEG = dict(Thigh=(.19, 1.12, -.38), Shin=(.27, .70, -.06), Foot=(.28, .30, -.26), Toes=(.28, .081, .02))
WING_BONES = ["UpperArm", "Forearm", "Wrist", "F1a", "F1b", "F2a", "F2b", "F3"]
# folded wing (left): the direction of every bone, in the chest frame at rest
FOLD = dict(UpperArm=(.30, -.16, -.42), Forearm=(.06, 1.0, .10), Wrist=(.05, .9, .45), F1a=(.20, -1.0, -.36), F1b=(.17, -1.0, -.46),
            F2a=(.12, -1.0, -.92), F2b=(.10, -1.0, -1.02), F3=(-.08, -.55, -1.15))
FLEX = dict(F1a=.4, F1b=1.0, F2a=.4, F2b=1.0, F3=.8)
FOLD_AT = dict(F1=(.92, .45, -.88), F2=(.66, .62, -1.22), F3=(.40, 1.15, -1.42))  # where the folded finger tips point (left, rest frame)


def folded_wrist():
    S = np.array(WING["UpperArm"])
    la, lf = length(np.subtract(WING["Forearm"], WING["UpperArm"])), length(np.subtract(WING["Wrist"], WING["Forearm"]))
    return S + unit(np.array(FOLD["UpperArm"])) * la + unit(np.array(FOLD["Forearm"])) * lf


for _f, _bs in (("F1", ("F1a", "F1b")), ("F2", ("F2a", "F2b")), ("F3", ("F3",))):
    for _b in _bs:
        FOLD[_b] = tuple(np.array(FOLD_AT[_f]) - folded_wrist())


def mirror(p, k):
    return np.asarray(p, float) * [k, 1, 1]


def make_rig():
    j = [("Root", None, (0, 0, 0))]
    spine = dict(SPINE)
    order = ["Hips", "Spine1", "Spine2", "Chest", "Neck1", "Neck2", "Neck3", "Neck4", "Neck5", "Head"]
    parent = "Root"
    for n in order:
        j.append((n, parent, spine[n]))
        parent = n
    j.append(("Jaw", "Head", tuple(JAW)))
    parent = "Hips"
    for i in range(1, 9):
        j.append((f"Tail{i}", parent, spine[f"Tail{i}"]))
        parent = f"Tail{i}"
    for s, k in SIDES:
        for b in WING_BONES:
            par = WING_PARENT[b]
            j.append((b + s, par if par == "Chest" else par + s, tuple(mirror(WING[b], k))))
    for s, k in SIDES:
        parent = "Hips"
        for b in ("Thigh", "Shin", "Foot", "Toes"):
            j.append((b + s, parent, tuple(mirror(LEG[b], k))))
            parent = b + s
    return Rig(j)


def at(rig, n):
    return rig.at[rig.index[n]]


def tips_of(rig):
    t = {"Hips": at(rig, "Spine1"), "Chest": at(rig, "Neck1"), "Head": at(rig, "Head") + [0, 0, .6]}
    for s, k in SIDES:
        t["UpperArm" + s], t["Forearm" + s] = at(rig, "Forearm" + s), at(rig, "Wrist" + s)
        t["Wrist" + s] = at(rig, "Wrist" + s) + mirror(CLAW_DIR, k) * .1
        t["F1a" + s], t["F1b" + s] = at(rig, "F1b" + s), mirror(TIP["F1"], k)
        t["F2a" + s], t["F2b" + s] = at(rig, "F2b" + s), mirror(TIP["F2"], k)
        t["F3" + s] = mirror(TIP["F3"], k)
        t["Thigh" + s], t["Shin" + s], t["Foot" + s] = at(rig, "Shin" + s), at(rig, "Foot" + s), at(rig, "Toes" + s)
        t["Toes" + s] = at(rig, "Toes" + s) + [0, 0, .2]
    return t


# ---------------------------------------------------------------- shapes
def body_path():
    keys_ = [np.array(p, float) for _, p in SPINE] + [TAIL_TIP]
    path = spline(keys_, n=count(78, 34))
    s = np.r_[0, np.cumsum(length(np.diff(path, axis=0)))]
    ks = [float(s[np.argmin(length(path - k))]) for k in keys_]
    return path, s, ks, keys_


def body_bones_centres(s, ks):
    """Bones along the body tube from the head end, each owning the middle of its stretch."""
    names = [n for n, _ in SPINE]
    k = dict(zip(names + ["tip"], ks))
    bones = ["Head", "Neck5", "Neck4", "Neck3", "Neck2", "Neck1", "Chest", "Spine2", "Spine1", "Hips"] + [f"Tail{i}" for i in range(1, 9)]
    nxt = {"Neck5": "Head", "Neck4": "Neck5", "Neck3": "Neck4", "Neck2": "Neck3", "Neck1": "Neck2", "Chest": "Neck1", "Spine2": "Chest",
           "Spine1": "Spine2"}
    for i in range(1, 8):
        nxt[f"Tail{i}"] = f"Tail{i + 1}"
    nxt["Tail8"] = "tip"
    c = []
    for b in bones:
        if b in ("Head", "Hips"):
            c.append(k[b])
        else:
            c.append((k[b] + k[nxt[b]]) / 2)
    return bones, c


def body_tube():
    path, s, ks, keys_ = body_path()
    r = np.array(RADII)
    rad = np.c_[np.interp(s, ks, r[:, 0]), np.interp(s, ks, r[:, 1])]
    T = unit(np.gradient(path, axis=0))
    ups = unit(np.cross(X, T))  # the back
    part = tube("Body", path, rad, count(14, 8), "body", up=ups, caps=(True, True), bulge=.5)
    bones, centres = body_bones_centres(s, ks)
    kit.bind(part, bones)
    part.centres = centres
    return part, path, s, ks, ups, rad


def head_parts():
    hp = spline([(0, 2.42, -.03), (0, 2.465, .16), (0, 2.45, .40), (0, 2.40, .62), (0, 2.335, .82)], n=count(16, 9))
    t = np.linspace(0, 1, len(hp))
    up_r = np.interp(t, [0, .2, .5, .78, 1], [.13, .135, .105, .07, .04])
    side_r = np.interp(t, [0, .2, .5, .78, 1], [.135, .135, .105, .068, .042])

    def flat_low(th, i):  # a flatter underside and cheeks
        return 1 - .10 * np.clip(-np.cos(th), 0, 1) ** 2
    head = tube("Head", hp, np.c_[up_r, side_r], count(16, 10), "head", up=UP, caps=(True, True), bulge=.55, shape=flat_low)
    kit.bind(head, ["Head"])
    jp = spline([(0, 2.315, .02), (0, 2.31, .30), (0, 2.30, .55), (0, 2.288, .76)], n=count(10, 6))
    tj = np.linspace(0, 1, len(jp))
    jaw = tube("Jaw", jp, np.c_[np.interp(tj, [0, 1], [.055, .022]), np.interp(tj, [0, .5, 1], [.105, .07, .03])], count(12, 8), "jaw", up=UP,
               caps=(True, True), bulge=.5)
    kit.bind(jaw, ["Jaw"])
    parts = [head, jaw]
    for s, k in SIDES:
        hk = [mirror(p, k) for p in ((.075, 2.49, .20), (.15, 2.66, .03), (.28, 2.80, -.20), (.43, 2.90, -.46), (.58, 2.94, -.70))]
        path = spline(hk, n=count(16, 8))
        tt = np.linspace(0, 1, len(path))
        thin = .046 * (1 - tt) ** .8 + .005
        wide = np.interp(tt, [0, .12, .35, .7, 1], [.17, .20, .15, .075, .006])
        horn = tube("Horn", path, np.c_[thin, wide], count(10, 6), "horn", up=mirror(X, k) + [0, .25, 0], caps=(False, True), bulge=.8)
        kit.bind(horn, ["Head"])
        parts.append(horn)
    # the crest: a fan of spikes round the back of the skull, and one behind each cheek
    c0 = np.array([0, 2.44, -.01])
    angles = np.radians([-100, -75, -50, -25, 0, 25, 50, 75, 100])
    for a in angles if kit.LOD["k"] > .7 else angles[::2]:
        out = np.array([np.sin(a), np.cos(a) * 1.05, 0])
        L = .30 - .12 * abs(a) / np.radians(100)
        parts.append(kit.bind(spike(c0 + out * .11 + [0, 0, -.02], unit(out * .9 + [0, 0, -1.0]), L, .075, np.array([np.cos(a), -np.sin(a), 0])), ["Head"]))
    for s, k in SIDES:
        parts.append(kit.bind(spike(mirror((.10, 2.36, .06), k), unit(mirror((.6, -.1, -1), k)), .16, .05, UP), ["Head"]))
    return parts


def spike(base, way, L, w, across):
    """A flat thorn: diamond section, wide along `across`, thin across that."""
    way = unit(way)
    a = unit(across - way * (across @ way))
    th = np.cross(a, way)
    axes = np.c_[a * w / 2, way * L, th * w / 6]
    prof = np.array([(0, 1.0), (.75, .45), (1.0, 0)])
    return lathe("Spike", prof, 4, "spike", centre=base, axes=axes)


def body_spikes(path, s, ups, rad, bones, centres):
    """Mane down the neck (three rows) and a row of small thorns down the back to the tail tip, skinned like the body."""
    parts = []
    T = unit(np.gradient(path, axis=0))
    side = np.cross(T, ups)
    neck_end = s[np.argmin(length(path - np.array([0, 1.55, .17])))]
    step_n, step_b = (.11, .15) if kit.LOD["k"] > .7 else (.18, .30)
    spots = [(si, a) for si in np.arange(.10, neck_end, step_n) for a in ((0, .9, -.9) if kit.LOD["k"] > .7 else (0, .9, -.9))]
    spots += [(si, 0) for si in np.arange(neck_end + .06, s[-1] - .25, step_b)]
    for si, a in spots:
        i = int(np.argmin(np.abs(s - si)))
        radial = ups[i] * np.cos(a) + side[i] * np.sin(a)
        rr = rad[i, 0] * np.cos(a) ** 2 + rad[i, 1] * np.sin(a) ** 2
        neck = si < neck_end
        L = (.22 - .08 * si / neck_end) if neck else max(.03, .11 * (1 - (si - neck_end) / (s[-1] - neck_end)) ** .8)
        if neck and a:
            L *= .8
        way = unit(radial * (.75 if neck else .55) + T[i])
        sp = spike(path[i] + radial * rr * .8, way, L, (.08 if neck else .06) * (L / .2) ** .5 + .02, side[i] if a == 0 else ups[i])
        kit.bind(sp, bones)
        sp.centres, sp.s = centres, [s[i]] * len(sp.p)
        parts.append(sp)
    return parts


def leg_parts():
    parts = []
    for s, k in SIDES:
        th, sh, ft, to = (mirror(LEG[b], k) for b in ("Thigh", "Shin", "Foot", "Toes"))
        keys_ = [mirror((.18, 1.22, -.44), k), mirror((.25, .98, -.26), k), sh, ft, to]

        def radius(t):
            fb = np.interp(t, [0, .15, .30, .40, .46, .7, 1], [.28, .34, .30, .25, .20, .14, .095])
            sd = np.interp(t, [0, .15, .30, .40, .46, .7, 1], [.25, .285, .25, .215, .18, .13, .09])
            return np.c_[fb, sd]
        leg = kit.rope("Leg", keys_, radius, count(12, 8), "leg", rep=9, step=.06, up=FWD, caps=(True, True), bulge=.4)
        kit.bind(leg, ["Hips", "Thigh" + s, "Shin" + s, "Foot" + s], soft=.06)
        parts.append(leg)
        for a in (-.42, 0, .42):  # three toes forward and one back, each with a dark claw
            d = np.array([np.sin(a) * k, 0, np.cos(a)])
            parts += toe(to + [0, -.01, 0], d, .29 if a == 0 else .24, "Toes" + s)
        parts += toe(to + [0, .035, -.09], np.array([0, -.12, -1.0]), .17, "Foot" + s)
    return parts


def toe(base, d, L, bone):
    d = unit(d)
    tip = base + d * L + [0, -.035, 0]
    p = spline([base, base + d * L * .5 + [0, -.008, 0], tip], n=count(5, 3))
    tt = np.linspace(0, 1, len(p))
    t = tube("Toe", p, np.c_[.052 - .016 * tt, .056 - .018 * tt], count(7, 5), "toe", up=UP, caps=(False, False))
    c = spline([tip - d * .015, tip + d * .07 + [0, .002, 0], tip + d * .125 + [0, -.03, 0]], n=count(5, 3))
    claw = tube("Claw", c, np.c_[np.linspace(.036, .004, len(c)), np.linspace(.028, .003, len(c))], count(6, 4), "claw", up=UP, caps=(True, True), bulge=.6)
    return [kit.bind(t, [bone]), kit.bind(claw, [bone])]


def wing_bone_parts():
    parts = []
    for s, k in SIDES:
        S, E, W = (mirror(WING[b], k) for b in ("UpperArm", "Forearm", "Wrist"))
        arm = kit.rope("Arm", [mirror((.10, 1.58, .0), k), S, (S + E) / 2 + [0, .03, 0], E, W],
                       lambda t: np.c_[np.interp(t, [0, .2, .45, .62, .75, 1], [.13, .12, .085, .09, .075, .06])] * [1, .82],
                       count(9, 6), "arm", rep=9, step=.08, up=UP, caps=(False, True), bulge=.5)
        kit.bind(arm, ["Chest", "UpperArm" + s, "Forearm" + s, "Wrist" + s], soft=.08)
        parts.append(arm)
        for f, mid, r0 in (("F1", "F1b", .048), ("F2", "F2b", .042), ("F3", None, .036)):
            pts = [W, mirror(WING[mid], k), mirror(TIP[f], k)] if mid else [W, mirror(TIP[f], k)]
            fin = kit.rope("Finger", pts, lambda t: r0 * (1 - .6 * t), count(6, 4), "finger", rep=9, step=.14, up=UP, caps=(False, True), bulge=.6)
            kit.bind(fin, ["Wrist" + s, f + ("a" if mid else "") + s] + ([f + "b" + s] if mid else []), soft=.06)
            parts.append(fin)
        cd = mirror(CLAW_DIR, k)
        c = spline([W + cd * .03, W + cd * .17, W + cd * .27 + [0, -.06, 0]], n=count(6, 4))
        claw = tube("WingClaw", c, np.linspace(.046, .004, len(c)), count(6, 4), "claw", up=UP, caps=(True, True), bulge=.6)
        parts.append(kit.bind(claw, ["Wrist" + s]))
        tipd = unit(mirror(TIP["F1"], k) - mirror(WING["F1b"], k))
        c = spline([mirror(TIP["F1"], k) - tipd * .02, mirror(TIP["F1"], k) + tipd * .07 + [0, -.03, 0]], n=3)
        parts.append(kit.bind(tube("TipClaw", c, np.linspace(.016, .002, 3), count(5, 4), "claw", up=UP, caps=(True, True)), ["F1b" + s]))
    return parts


def polyline(points, r):
    p = np.asarray(points, float)
    s = np.r_[0, np.cumsum(length(np.diff(p, axis=0)))]
    t = np.asarray(r) * s[-1]
    return np.stack([np.interp(t, s, p[:, j]) for j in range(3)], 1), s / s[-1]


def wsum(parts_):
    """Sum of weighted weight dicts: [(factor (n,), dict)]."""
    out = {}
    for f, d in parts_:
        for b, w in d.items():
            out[b] = out.get(b, 0) + f * w
    return out


def membrane(s, k):
    """One wing membrane as a single grid: the panels F1-F2, F2-F3, then F3 - arm - body side - hip. Weights by hand."""
    W, S, E, H = mirror(WING["Wrist"], k), mirror(WING["UpperArm"], k), mirror(WING["Forearm"], k), mirror(HIP_ATTACH, k)
    rows = count(12, 6)
    r = np.linspace(0, 1, rows)
    sp, sw = {}, {}
    for f, mid in (("F1", "F1b"), ("F2", "F2b"), ("F3", None)):
        pts = [W, mirror(WING[mid], k), mirror(TIP[f], k)] if mid else [W, mirror(TIP[f], k)]
        sp[f], knots = polyline(pts, r)
        hub = 1 - smooth(0, .12, r)
        if mid:
            rj = knots[1]
            b = smooth(rj - .07, rj + .07, r)
            sw[f] = {"Wrist" + s: hub, f + "a" + s: (1 - hub) * (1 - b), f + "b" + s: (1 - hub) * b}
        else:
            sw[f] = {"Wrist" + s: hub, f + s: 1 - hub}
    cols, pts_, wts, us = [], [], [], []

    def add_col(P, Wd, u):
        cols.append(len(cols))
        pts_.append(P)
        wts.append(Wd)
        us.append(u)
    nA = count(6, 3)
    for pi, (fa, fb) in enumerate((("F1", "F2"), ("F2", "F3"))):
        ta, tb = mirror(TIP[fa], k), mirror(TIP[fb], k)
        out = unit((ta + tb) / 2 - W)
        sag = .16 * length(ta - tb)
        for j, c in enumerate(np.linspace(0, 1, nA)):
            if pi == 1 and j == 0:
                continue
            P = sp[fa] * (1 - c) + sp[fb] * c - np.outer(r ** 3, out) * sag * np.sin(np.pi * c)
            add_col(P, wsum([(1 - c, sw[fa]), (c, sw[fb])]), (pi + c) / 3)
    # the inner panel, a Coons patch: arm on top (s from the wrist to the shoulder), trailing edge below, F3 and the body side
    nC = count(8, 4)
    arm_pts = [W, E, S]
    seg = length(W - E) / (length(W - E) + length(E - S))
    f3t = mirror(TIP["F3"], k)
    for j, c in enumerate(np.linspace(0, 1, nC)):
        if j == 0:
            continue
        a, _ = polyline(arm_pts, [c])
        a = a[0]
        aw = {"Wrist" + s: 1 - smooth(0, .05, c), "Forearm" + s: smooth(0, .05, c) * (1 - smooth(seg - .07, seg + .07, c)),
              "UpperArm" + s: smooth(seg - .07, seg + .07, c) * (1 - smooth(.82, 1.0, c)), "Chest": smooth(.82, 1.0, c)}
        lin = f3t * (1 - c) + H * c
        bot = lin + unit(a - lin) * .12 * length(f3t - H) * np.sin(np.pi * c)
        bw = {"F3" + s: 1 - c, "Hips": c}
        left, right = sp["F3"], S * (1 - r)[:, None] + H * r[:, None]
        P = ((1 - r)[:, None] * a + r[:, None] * bot + (1 - c) * left + c * right
             - ((1 - c) * (1 - r)[:, None] * W + c * (1 - r)[:, None] * S + (1 - c) * r[:, None] * f3t + c * r[:, None] * H))
        one = np.ones(rows)
        Wd = wsum([((1 - r), {b: w * one for b, w in aw.items()}), (r, {b: w * one for b, w in bw.items()}), ((1 - c) * one, sw["F3"]),
                   (c * one, {"Chest": 1 - r, "Hips": r}), (-(1 - c) * (1 - r), {"Wrist" + s: one}), (-c * (1 - r), {"Chest": one}),
                   (-(1 - c) * r, {"F3" + s: one}), (-c * r, {"Hips": one})])
        add_col(P, Wd, (2 + c) / 3)
    G = np.stack(pts_, 1)  # rows x columns
    nc = G.shape[1]
    part = kit.new("Membrane")
    idx = np.zeros((rows, nc), int)
    hub = None
    for j in range(nc):
        for i in range(rows):
            if i == 0 and us[j] <= 2 / 3 + 1e-9:
                if hub is None:
                    hub = part.point(W)
                idx[i, j] = hub
            else:
                idx[i, j] = part.point(G[i, j])
    for j in range(nc - 1):
        for i in range(rows - 1):
            a, b, c_, d = idx[i, j], idx[i, j + 1], idx[i + 1, j + 1], idx[i + 1, j]
            ua, ub = us[j], us[j + 1]
            for tri, uv in (((a, b, c_), [(ua, r[i]), (ub, r[i]), (ub, r[i + 1])]), ((a, c_, d), [(ua, r[i]), (ub, r[i + 1]), (ua, r[i + 1])])):
                if len(set(tri)) == 3:
                    part.face(tri if k > 0 else tri[::-1], uv if k > 0 else uv[::-1], "membrane")
    # weights a point
    wt = {}
    npnt = len(part.p)
    for j in range(nc):
        for i in range(rows):
            for b, w in wts[j].items():
                w = np.broadcast_to(w, (rows,))
                wt.setdefault(b, np.zeros(npnt))
                wt[b][idx[i, j]] = max(w[i], 0) if not (i == 0 and us[j] <= 2 / 3 + 1e-9) else (1.0 if b == "Wrist" + s else 0.0)
    tot = sum(wt.values())
    part.wt = {b: w / np.maximum(tot, 1e-9) for b, w in wt.items()}
    part.axis = list(part.p)
    part.bones = list(part.wt)
    # turn the faces up at rest (the left wing's membrane looks up)
    p = np.array(part.p)
    nrm = sum(np.cross(p[f[1]] - p[f[0]], p[f[2]] - p[f[0]]) for f in part.f)
    if nrm[1] < 0:
        part.flip()
    return part


def tail_fins():
    parts = []
    base = TAIL_TIP + [0, 0, .02]
    for s, k in SIDES:
        d = unit(np.array([.40 * k, .16, -1.0]))
        wdir = unit(np.cross(d, X))
        wdir = wdir if wdir[1] > 0 else -wdir
        wdir = unit(kit_about(d, -.6 * k) @ wdir)
        nrm = unit(np.cross(d, wdir))
        n = count(12, 6)
        t = np.linspace(0, 1, n)
        L = 1.05
        half = .27 * np.sin(np.pi * np.clip(t, 0, 1) ** .75) ** .9 + .006
        centre = base + np.outer(t * L, d) + np.outer(np.sin(np.pi * t) * .05, wdir)
        part = kit.new("Fin")
        g = np.stack([centre + wdir * half[:, None], centre + nrm[None] * (.04 * np.sin(np.pi * t))[:, None], centre - wdir * half[:, None]], 1)
        part.grid(g, "fin", u=t, v=np.array([0, .5, 1.0]))
        part.axis = list(part.p)
        kit.bind(part, ["Tail8"])
        parts.append(part)
    return parts


# ---------------------------------------------------------------- paint
def scales(a, b, rim=.07):
    """Overlapping scales in scale units: the dark rim of each and a lighter middle."""
    row = np.floor(a)
    fa = a - row
    bb = b + .5 * (row % 2)
    fb = bb - np.floor(bb)
    d = np.hypot(fb - .5, (fa + .15) * 1.05)
    edge = smooth(.50 - rim, .52, d) * (1 - smooth(.56, .62, d))
    inner = 1 - smooth(.2, .55, d)
    return edge, inner


BODY = {}


def paint_body(p, n, u, v):
    L = BODY["len"]
    a = u * L
    ks = BODY["ks"]
    rr = np.array(RADII)
    circ = TAU * np.interp(a, ks, (rr[:, 0] + rr[:, 1]) / 2)
    dv = np.abs(v - .5)
    w = np.interp(a, [0, ks[5], ks[6], ks[9], ks[11], L], [.21, .21, .19, .15, .12, .10])
    sc = .075
    e, inner = scales(a / sc, dv * circ / sc)
    small = SLATE * (.93 + .12 * inner[:, None]) * (1 - .38 * e[:, None])
    # the back: big shingles, each lit at its free (tail) edge and shaded where the one before it lies on it
    big = np.interp(a, [0, ks[5], ks[7], ks[10], ks[14], L], [.10, .13, .19, .17, .10, .06])
    ra = a / big
    row = np.floor(ra)
    fa = ra - row
    bb = dv * circ / (big * 1.15) + .5 * (row % 2)
    fb = bb - np.floor(bb)
    shape_ = np.hypot((fb - .5) * 1.1, fa * .95)
    rim = smooth(.47, .52, shape_)
    lit = (.80 + .30 * fa) * (1 - .35 * smooth(.30, .05, fa) * (1 - rim))
    back = SLATE * lit[:, None] * (1 - .45 * rim[:, None])
    back = mix(back, back * 1.18, smooth(.20, .45, shape_) * (1 - rim) * .45)
    blue = mix(small, back, smooth(.27, .36, dv))
    blue = mix(blue, blue * .86, smooth(.47, .5, dv) * .6)  # the ridge line
    # belly plates in V rows
    pl = a / np.interp(a, [0, ks[6], ks[9], L], [.085, .12, .10, .055]) + dv * 4.0
    fr = pl - np.floor(pl)
    belly = IVORY * (.90 + .12 * fr[:, None])
    belly = mix(belly, IVORY * .70, smooth(.10, .02, fr) + smooth(.92, .99, fr) * .6)
    col = np.where((dv < w)[:, None], belly, blue)
    col = mix(col, INK, smooth(.012, .0, np.abs(dv - w)) * .75)
    col = col * (.95 + .1 * fbm(p, 9, 3))[:, None]
    return kit.cel(col, n)


def eye_mask(p):
    x, y, z = p.T
    e = ((z - .435) / .058) ** 2 + ((y - 2.488) / .031) ** 2
    return e, (np.abs(x) > .04)


def paint_head(p, n, u, v):
    x, y, z = p.T
    ax = np.abs(x)
    e1, e2 = scales(z / .05, (y + ax * .8) / .05, rim=.05)
    col = SLATE * (.95 + .08 * e2[:, None]) * (1 - .25 * e1[:, None])
    col = mix(col, col * .86, smooth(2.49, 2.56, y))
    mouth = 2.392 - .075 * np.clip((z - .15) / .65, 0, 1)
    low = y < mouth - .004
    col = np.where(low[:, None], IVORY * (.92 + .05 * fbm(p, 20, 4))[:, None], col)
    col = mix(col, INK, smooth(.008, .002, np.abs(y - mouth)) * (z > .12) * (ax > .03))
    # the eye: amber, a slit, a light, a dark lid line on top
    e, side = eye_mask(p)
    iris = (e < 1) & side
    tone = AMBER * (.78 + .32 * np.clip((2.488 - y) / .031 * .5 + .5, 0, 1))[:, None]
    col = np.where(iris[:, None], tone, col)
    pupil = iris & (np.abs(z - .44) < .010 * np.sqrt(np.clip(1 - e, 0, 1)) + .002)
    col = np.where(pupil[:, None], INK, col)
    hl = side & ((((z - .455) / .013) ** 2 + ((y - 2.497) / .009) ** 2) < 1)
    col = np.where(hl[:, None], np.array([1, .98, .92]), col)
    lid = side & (e >= 1) & (e < 1.5) & (y > 2.478)
    col = np.where(lid[:, None], INK, col)
    ring = side & (e >= 1) & (e < 1.25)
    col = np.where(ring[:, None], mix(col, INK, .6), col)
    # small teal leaf scales under the eye
    for cz, cy, rz_, ry_ in ((.405, 2.449, .016, .009), (.43, 2.443, .014, .008), (.38, 2.455, .013, .008), (.455, 2.437, .012, .007),
                             (.36, 2.46, .010, .007), (.415, 2.432, .010, .006)):
        m = side & ((((z - cz) / rz_) ** 2 + ((y - cy) / ry_) ** 2) < 1) & ~low
        col = np.where(m[:, None], hexc("5E9C96"), col)
        m2 = side & ((((z - cz) / rz_) ** 2 + ((y - cy) / ry_) ** 2) < 1.6) & ~m & ~low & ~iris
        col = np.where(m2[:, None], mix(col, hexc("2E5552"), .5), col)
    nost = (ax > .012) & ((((z - .775) / .016) ** 2 + ((y - 2.372) / .008) ** 2) < 1)
    col = np.where(nost[:, None], INK, col)
    return kit.cel(col, n)


def paint_jaw(p, n, u, v):
    col = IVORY * (.9 + .06 * fbm(p, 18, 5))[:, None]
    return kit.cel(col, n, dark=.82)


def limb_paint(size, darker_from):
    def f(p, n, u, v):
        e, inner = scales(u * size[0], v * size[1])
        col = SLATE * (.93 + .1 * inner[:, None]) * (1 - .35 * e[:, None])
        col = mix(col, col * .84, smooth(darker_from, 1.0, u))
        col = col * (.95 + .1 * fbm(p, 8, 7))[:, None]
        return kit.cel(col, n)
    return f


def flat(f):
    f.flat = True
    return f


def seg_dist(px, py, a, b):
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    t = np.clip(((px - ax) * dx + (py - ay) * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1)
    return np.hypot(px - ax - t * dx, py - ay - t * dy), t


@flat
def paint_membrane(p, n, u, v):
    W_, H_ = 576, 416
    panel = np.clip(np.floor(u * 3), 0, 2)
    x = u * 3 - panel
    y = v
    col = TEAL * (.90 + .14 * y[:, None]) * (.96 + .08 * fbm(np.c_[u * 9, v * 9, panel], 1, 11))[:, None]
    col = mix(col, col * .8, smooth(.12, 0, np.minimum(x, 1 - x)) * .6)  # shade along the bones
    px, py = x * W_ / 3, y * H_
    vein = np.zeros_like(u)
    mid = W_ / 6
    d, t = seg_dist(px, py, (mid, 0), (mid, H_ * .97))
    vein = np.maximum(vein, smooth(3.2, 1.6, d + t * 1.6))
    for kk in range(6):
        y0 = H_ * (.10 + .14 * kk)
        for sg in (-1, 1):
            d, t = seg_dist(px, py, (mid, y0), (mid + sg * W_ / 6 * .9, y0 + H_ * .26))
            vein = np.maximum(vein, smooth(2.2, 1.0, d + t * 1.0))
            d2, t2 = seg_dist(px, py, (mid + sg * W_ / 6 * .45, y0 + H_ * .13), (mid + sg * W_ / 6 * .55, y0 + H_ * .24))
            vein = np.maximum(vein, smooth(1.5, .7, d2) * .8)
    col = mix(col, IVORY * .95, vein * .9)
    col = mix(col, col * .7, smooth(.93, 1.0, y))
    col = mix(col, INK, smooth(.985, 1.0, y) * .8)
    return col


@flat
def paint_fin(p, n, u, v):
    col = TEAL * (.92 + .12 * u[:, None])
    px, py = u * 224, v * 144
    vein = smooth(2.6, 1.2, np.abs(py - 72) + u * 1.2) * (u < .96)
    for kk in range(7):
        x0 = 224 * (.08 + .12 * kk)
        for sg in (-1, 1):
            d, t = seg_dist(px, py, (x0, 72), (x0 + 224 * .16, 72 + sg * 62))
            vein = np.maximum(vein, smooth(1.8, .8, d + t))
    col = mix(col, IVORY * .95, vein * .9)
    edge = np.minimum(v, 1 - v)
    col = mix(col, col * .72, smooth(.06, .0, edge))
    return col


@flat
def paint_horn(p, n, u, v):
    col = IVORY * (.84 + .16 * (.5 + .5 * np.cos(v * TAU - 1.0)))[:, None]
    g = v * 7
    groove = smooth(.12, .0, np.abs(g - np.round(g)))
    col = mix(col, IVORY * .62, groove * .8)
    col = mix(col, col * .78, smooth(.12, 0, u) + smooth(.85, 1, u) * .5)
    return col


@flat
def paint_finger(p, n, u, v):
    col = SLATE * (.88 + .14 * (.5 + .5 * np.cos(v * TAU)))[:, None]
    return mix(col, col * .8, smooth(.7, 1, u))


@flat
def paint_spike(p, n, u, v):
    col = mix(SLATE * 1.05, SLATE * .62, smooth(0, 1, 1 - u))
    return mix(col, col * 1.25, smooth(.1, 0, np.abs(((v * 4) % 1) - .5) - .38) * .5)


@flat
def paint_toe(p, n, u, v):
    return SLATE * (.80 + .12 * (.5 + .5 * np.cos(v * TAU)))[:, None]


@flat
def paint_claw(p, n, u, v):
    return CLAW * (.85 + .4 * (.5 + .5 * np.cos(v * TAU)))[:, None] * (1 + .3 * u[:, None])


def charts(atlas):
    atlas.chart("membrane", 576, 416, paint_membrane)
    atlas.chart("body", 896, 224, paint_body)
    atlas.chart("head", 288, 224, paint_head)
    atlas.chart("leg", 288, 192, limb_paint((26, 9), .55))
    atlas.chart("fin", 224, 144, paint_fin)
    atlas.chart("jaw", 160, 96, paint_jaw)
    atlas.chart("arm", 224, 96, limb_paint((30, 6), .9))
    atlas.chart("horn", 192, 48, paint_horn)
    atlas.chart("finger", 128, 48, paint_finger)
    atlas.chart("spike", 96, 48, paint_spike)
    atlas.chart("toe", 96, 48, paint_toe)
    atlas.chart("claw", 64, 32, paint_claw)


# ---------------------------------------------------------------- build
def build():
    rig = make_rig()
    body, path, s, ks, ups, rad = body_tube()
    BODY.update(len=float(s[-1]), ks=ks)
    parts = [body] + head_parts() + body_spikes(path, s, ups, rad, body.bones, body.centres) + leg_parts() + wing_bone_parts()
    parts += [membrane(sd, k) for sd, k in SIDES] + tail_fins()
    return rig, parts


def skin(parts, atlas, rig, tips):
    for p in parts:
        p.n = p.normals()
    mesh = kit.gather(parts, atlas)
    total = sum(len(p.p) for p in parts)
    groups, start = {}, 0
    for part in parts:
        n = len(part.p)
        g = part.wt if hasattr(part, "wt") else kit.weights([part], rig, tips)
        for b, w in g.items():
            groups.setdefault(b, np.zeros(total))[start:start + n] += w
        start += n
    mesh["joints"], mesh["weights"] = kit.four({k: v[mesh["source"]] for k, v in groups.items()}, rig.names)
    mesh["groups"] = groups
    return mesh


# ---------------------------------------------------------------- poses
def wing_data(rig):
    out = {}
    for s, k in SIDES:
        d = {}
        rest = {"UpperArm": at(rig, "Forearm" + s) - at(rig, "UpperArm" + s), "Forearm": at(rig, "Wrist" + s) - at(rig, "Forearm" + s),
                "Wrist": mirror(CLAW_DIR, k), "F1a": at(rig, "F1b" + s) - at(rig, "F1a" + s), "F1b": mirror(TIP["F1"], k) - at(rig, "F1b" + s),
                "F2a": at(rig, "F2b" + s) - at(rig, "F2a" + s), "F2b": mirror(TIP["F2"], k) - at(rig, "F2b" + s), "F3": mirror(TIP["F3"], k) - at(rig, "F3" + s)}
        for b in WING_BONES:
            d[b] = aim2(rest[b], mirror(FOLD[b], k), UP, np.array([k, 0, 0]))
        flexax = {b: unit(np.cross(rest[b], UP)) for b in FLEX}
        out[s] = dict(fold=d, flexax=flexax)
    return out


BASE = dict(pitch=0., yaw=0., roll=0., lift=0., fwd=0., curl=0., breath=0., neck_pitch=0., neck_yaw=0., head_pitch=0., head_yaw=0., head_roll=0.,
            jaw=0., tail_pitch=np.zeros(8), tail_yaw=np.zeros(8), fold=1., flap=0., flap_diff=0., sweep=0., wing_pitch=0., flex=0., tuck=0.,
            reach=0., foot_up=0., toe_curl=0.)
FLY = dict(BASE, pitch=.62, fold=0., wing_pitch=-.62, flap=.10, tuck=1., neck_pitch=.55, head_pitch=-1.10,
           tail_pitch=np.array([-.32, -.24, -.12, -.06, -.03, .0, .02, .03]))
TUCK = (1.05, -.35, 1.75, .9)


def pmix(a, b, k):
    return {key: a[key] + (b[key] - a[key]) * k for key in a}


def pkeys(t, *pairs):
    """keys() over whole parameter sets."""
    names = list(pairs[0][1])
    flat_ = lambda d: np.concatenate([np.atleast_1d(np.asarray(d[n], float)) for n in names])  # noqa: E731
    vec = keys(t, *[(tt, flat_(d)) for tt, d in pairs])
    out, i = {}, 0
    for n in names:
        size = np.size(pairs[0][1][n])
        out[n] = vec[i] if size == 1 and np.ndim(pairs[0][1][n]) == 0 else vec[i:i + size]
        i += size
    return out


def pose(rig, P, WD):
    q = Pose(rig)
    q.set("Root")
    q.set("Hips", world=turn(P["pitch"], P["yaw"], P["roll"]), move=np.array([0, P["lift"], P["fwd"]]))
    q.set("Spine1", local=turn(P["curl"]))
    q.set("Spine2", local=turn(P["curl"]))
    q.set("Chest", local=turn(P["curl"] + P["breath"]))
    for i in range(5):
        q.set(f"Neck{i + 1}", local=turn(P["neck_pitch"] / 5, P["neck_yaw"] / 5))
    q.set("Head", local=turn(P["head_pitch"], P["head_yaw"], P["head_roll"]))
    q.set("Jaw", local=rx(P["jaw"]))
    for i in range(8):
        q.set(f"Tail{i + 1}", local=turn(P["tail_pitch"][i], P["tail_yaw"][i]))
    C = q["Chest"]
    for s, k in SIDES:
        Fl = rx(P["wing_pitch"]) @ rz(k * (P["flap"] + k * P["flap_diff"])) @ ry(k * P["sweep"])
        for b in WING_BONES:
            R = C @ Fl @ blend(np.eye(3), WD[s]["fold"][b], P["fold"])
            if b in FLEX:
                R = R @ kit_about(WD[s]["flexax"][b], P["flex"] * FLEX[b] * (1 - P["fold"]))
            q.set(b + s, world=R)
    Ry = ry(P["yaw"])
    side = Ry @ X
    for s, k in SIDES:
        hipsR, hipsP = q["Hips"], q.place[rig.index["Hips"]]
        thJ = hipsP + hipsR @ (at(rig, "Thigh" + s) - at(rig, "Hips"))
        rest_th = at(rig, "Shin" + s) - at(rig, "Thigh" + s)
        rest_sh = at(rig, "Foot" + s) - at(rig, "Shin" + s)
        rest_ft = at(rig, "Toes" + s) - at(rig, "Foot" + s)
        ball = Ry @ (at(rig, "Toes" + s) + [0, P["foot_up"], P["reach"]])
        ankle = ball - Ry @ rest_ft
        knee, ank2, _ = reach(thJ, ankle, length(rest_th), length(rest_sh), Ry @ FWD)
        stand = [aim(rest_th, knee - thJ, side), aim(rest_sh, ank2 - knee, side), aim(rest_ft, ball - ank2, side), Ry @ rx(P["toe_curl"])]
        tk, R = [], hipsR
        for a in TUCK:
            R = R @ rx(a)
            tk.append(R)
        for b, Rs, Rt in zip(("Thigh", "Shin", "Foot", "Toes"), stand, tk):
            q.set(b + s, world=blend(Rs, Rt, P["tuck"]))
    return q


def kit_about(axis, angle):
    a = unit(np.asarray(axis, float))
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(angle) * K + (1 - np.cos(angle)) * K @ K


def pulse(t, a, b, c, d):
    return smooth(a, b, t) * (1 - smooth(c, d, t))


def glide(t):
    w = TAU / 2.0
    P = dict(FLY)
    P.update(flap=.10 + .04 * np.sin(w * t), flex=.06 * np.sin(w * t + 1), sweep=.03 * np.sin(w * t), lift=.02 * np.sin(w * t),
             head_pitch=FLY["head_pitch"] + .02 * np.sin(w * t),
             tail_yaw=.05 * np.sin(w * t - .5 * np.arange(8)), tail_pitch=FLY["tail_pitch"] + .03 * np.sin(w * t - .4 * np.arange(8) + 1))
    return P


def perch(t):
    w = TAU / 4.0
    P = dict(BASE)
    pre = pulse(t, 1.4, 1.8, 2.15, 2.7)
    P.update(breath=.025 * np.sin(2 * w * t), lift=-.008 * (1 - np.cos(2 * w * t)), head_yaw=.08 * np.sin(w * t), head_pitch=.03 * np.sin(2 * w * t + 1),
             tail_yaw=.07 * np.sin(w * t - .45 * np.arange(8)) * np.linspace(.4, 1.3, 8), fold=1 - .32 * pre, flap=.22 * pre, sweep=-.06 * pre,
             neck_pitch=.04 * pre)
    return P


def flap_(t):
    ph = t / .8 * TAU
    P = dict(FLY)
    P.update(flap=.20 + .75 * np.cos(ph), fold=.38 * np.clip(-np.sin(ph), 0, 1) ** 1.2, flex=-.30 * np.sin(ph), lift=-.05 * np.cos(ph),
             pitch=FLY["pitch"] + .04 * np.sin(ph), sweep=.10 * np.sin(ph), head_pitch=FLY["head_pitch"] - .04 * np.sin(ph),
             tail_pitch=FLY["tail_pitch"] + .07 * np.sin(ph - .5 * np.arange(8)))
    return P


def bank(t):
    w = TAU / 1.2
    P = dict(FLY)
    P.update(roll=.44 + .03 * np.sin(w * t), yaw=.06, flap=.10 + .03 * np.sin(w * t), flap_diff=.04, head_roll=-.24, head_yaw=.12,
             tail_yaw=-.05 + .04 * np.sin(w * t - .5 * np.arange(8)), flex=.05 * np.sin(w * t))
    return P


def land(t):
    g0, p0 = glide(0), perch(0)
    reachy = dict(g0, pitch=.20, fold=0., flap=.45, sweep=-.22, tuck=0., reach=.22, foot_up=.38, lift=.32, neck_pitch=.30, head_pitch=-.55,
                  wing_pitch=-.20, tail_pitch=np.array([-.25, -.15, -.05, .0, .05, .08, .08, .06]))
    touch = dict(p0, pitch=-.08, fold=.08, flap=.65, sweep=-.18, lift=.04, reach=0., foot_up=0., wing_pitch=-.05, neck_pitch=.10, head_pitch=-.10,
                 tail_pitch=np.array([.10, .06, .0, .0, .0, .0, .0, .0]))
    absorb = dict(p0, pitch=.16, lift=-.20, fold=.5, flap=.25, curl=.05, neck_pitch=-.06, head_pitch=.04, toe_curl=.0)
    settle_ = dict(p0, lift=-.04, fold=.92, pitch=.03)
    return pkeys(t, (0, g0), (.28, reachy), (.46, touch), (.64, absorb), (.86, settle_), (1.0, p0))


def look(t):
    p0 = perch(0)
    turned = dict(p0, neck_yaw=.90, head_yaw=.32, head_pitch=-.08, neck_pitch=.05, tail_yaw=p0["tail_yaw"] - .06)
    return pkeys(t, (0, p0), (.45, turned), (.95, turned), (1.5, p0))


def takeoff(t):
    p0, g0 = perch(0), glide(0)
    crouch = dict(p0, lift=-.26, pitch=.34, fold=.55, flap=.45, sweep=-.05, neck_pitch=.12, head_pitch=-.20, curl=.05,
                  tail_pitch=np.array([-.10, -.05, .0, .0, .0, .0, .0, .0]))
    spring = dict(p0, lift=.16, pitch=.42, fold=.0, flap=.85, sweep=.05, wing_pitch=-.35, neck_pitch=.35, head_pitch=-.65, toe_curl=-.12,
                  tail_pitch=np.array([-.25, -.15, -.05, .0, .03, .05, .05, .05]))
    push = dict(g0, flap=-.22, flex=-.2, tuck=.55, lift=.32, pitch=.55)
    return pkeys(t, (0, p0), (.32, crouch), (.56, spring), (.76, push), (1.0, g0))


CLIPS = [("Glide", glide, 2.0, True), ("Flap", flap_, .8, True), ("Bank", bank, 1.2, True), ("Land", land, 1.0, False),
         ("Perch", perch, 4.0, True), ("Look", look, 1.5, False), ("Takeoff", takeoff, 1.0, False)]


def clips_of(rig):
    WD = wing_data(rig)
    out = {}
    for name, f, T, loop in CLIPS:
        n = int(round(T * FPS))
        frames = range(n) if loop else range(n + 1)
        out[name] = [pose(rig, f(i / FPS), WD) for i in frames]
    return out, WD


# ---------------------------------------------------------------- checks
def posed(points, groups, rig, q, idx=None):
    out = np.zeros_like(points)
    for b, w in groups.items():
        i = rig.index[b]
        ww = w if idx is None else w[idx]
        if not np.any(ww):
            continue
        out += ww[:, None] * ((points - rig.at[i]) @ q.world[i].T + q.place[i])
    return out


def through_body(parts, rig, tips, q):
    """Membrane points (not the strip sewn to the body) that are inside the body tube or a thigh in this pose."""
    out = 0
    solids = [p for p in parts if p.name in ("Body", "Leg")]
    for m in [p for p in parts if p.name == "Membrane"]:
        mp = posed(np.array(m.p), m.wt, rig, q)
        sewn = (m.wt.get("Chest", 0) + m.wt.get("Hips", 0)) > .25
        for sp in solids:
            g = kit.weights([sp], rig, tips) if not hasattr(sp, "wt") else sp.wt
            P = posed(np.array(sp.p), g, rig, q)
            A = posed(np.array(sp.axis), g, rig, q)
            d = length(mp[:, None, :] - P[None])
            j = np.argmin(d, 1)
            inside = length(mp - A[j]) < length(P[j] - A[j]) * .97
            out += int(np.sum(inside & ~sewn))
    return out


# ---------------------------------------------------------------- file
def webp_bytes(image, path, size, quality=88):
    import bpy
    h = image.shape[0]
    pic = bpy.data.images.new("Base", h, h)
    pic.pixels.foreach_set(np.concatenate([image, np.ones((h, h, 1))], 2)[::-1].astype(np.float32).ravel())
    if size != h:
        pic.scale(size, size)
    pic.file_format = "WEBP"
    pic.filepath_raw = str(path)
    pic.save(filepath=str(path), quality=quality)
    bpy.data.images.remove(pic)
    return Path(path).read_bytes()


def write(path, title, mesh, rig, image, clips, extras, stand, thin_mask):
    facts = rigmod.write_glb(path, title, mesh, rig, image, clips, extras=extras, rough=.88, lamp=("SylvernMembrane", thin_mask, 1.0), stand=stand,
                             thin=.0004)
    b = Path(path).read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    info = json.loads(b[20:20 + n])
    tex = dict(index=0)
    info["materials"][0]["name"] = "SylvernBody"
    info["materials"][1] = dict(name="SylvernMembrane", pbrMetallicRoughness=dict(baseColorTexture=tex, metallicFactor=0, roughnessFactor=.9),
                                emissiveTexture=tex, emissiveFactor=[.14] * 3, doubleSided=True)
    info["images"][0]["mimeType"] = "image/webp"
    info["textures"][0] = dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=0)))
    info["extensionsUsed"] = ["KHR_mesh_quantization", "EXT_texture_webp"]
    info["extensionsRequired"] = ["KHR_mesh_quantization", "EXT_texture_webp"]
    rest = b[20 + n:]
    text = json.dumps(info, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    Path(path).write_bytes(struct.pack("<4sII", b"glTF", 2, 20 + len(text) + len(rest)) + struct.pack("<I4s", len(text), b"JSON") + text + rest)
    facts["bytes"] = 20 + len(text) + len(rest)
    return facts


def keep_every_track(path):
    """A bone that one clip moves gets a one-key track in every clip that leaves it alone, so that a clip never inherits
    the last pose of another (Blender keeps it; three.js only restores it when the old action is stopped)."""
    b = Path(path).read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    info = json.loads(b[20:20 + n])
    m = struct.unpack("<I", b[20 + n:24 + n])[0]
    blob = bytearray(b[28 + n:28 + n + m])
    image_view = info["images"][0]["bufferView"]

    def put(arr, kind, box=False):
        while len(blob) % 4:
            blob.append(0)
        arr = np.ascontiguousarray(arr, np.float32)
        info["bufferViews"].append(dict(buffer=0, byteOffset=len(blob), byteLength=arr.nbytes))
        blob.extend(arr.tobytes())
        row = dict(bufferView=len(info["bufferViews"]) - 1, componentType=5126, count=1, type=kind)
        if box:
            row.update(min=[0.0], max=[0.0])
        info["accessors"].append(row)
        return len(info["accessors"]) - 1
    used = set()
    for a in info["animations"]:
        used |= {(c["target"]["node"], c["target"]["path"]) for c in a["channels"]}
    t0 = put([0.0], "SCALAR", True)
    added = 0
    for a in info["animations"]:
        have = {(c["target"]["node"], c["target"]["path"]) for c in a["channels"]}
        for node, kind in sorted(used - have):
            nd = info["nodes"][node]
            v = nd.get("rotation", [0, 0, 0, 1]) if kind == "rotation" else nd.get("translation", [0, 0, 0])
            a["samplers"].append(dict(input=t0, output=put(v, "VEC4" if kind == "rotation" else "VEC3"), interpolation="LINEAR"))
            a["channels"].append(dict(sampler=len(a["samplers"]) - 1, target=dict(node=node, path=kind)))
            added += 1
    while len(blob) % 4:
        blob.append(0)
    info["buffers"][0]["byteLength"] = len(blob)
    assert image_view < len(info["bufferViews"])
    text = json.dumps(info, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    Path(path).write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)) + struct.pack("<I4s", len(text), b"JSON") + text
                           + struct.pack("<I4s", len(blob), b"BIN\0") + bytes(blob))
    return added, 28 + len(text) + len(blob)


def shade(mesh):
    """A light from above and a cheap crevice shade: points of the mesh close in front of a point darken it."""
    P, N = mesh["points"], mesh["normals"]
    occ = np.zeros(len(P))
    for i in range(0, len(P), 600):
        d = P[None] - P[i:i + 600, None]
        dist = np.sqrt((d ** 2).sum(-1))
        front = np.einsum("ijk,ik->ij", d, N[i:i + 600]) / np.maximum(dist, 1e-6)
        occ[i:i + 600] = (np.clip(1 - dist / .22, 0, 1) * np.clip(front - .25, 0, 1) * (dist > .015)).sum(1)
    occ = np.clip(occ / max(np.percentile(occ, 97), 1e-6), 0, 1)
    up = .5 + .5 * N[:, 1]
    tone = (1 - .42 * occ ** 1.2) * (.86 + .14 * up) * (.94 + .06 * smooth(.3, 2.2, P[:, 1]))
    return np.clip(tone, 0, 1)


def add_colours(path, tone):
    """COLOR_0 (unsigned bytes, normalised) on both primitives; three.js and Blender multiply it into the base colour."""
    b = Path(path).read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    info = json.loads(b[20:20 + n])
    m = struct.unpack("<I", b[20 + n:24 + n])[0]
    blob = bytearray(b[28 + n:28 + n + m])
    while len(blob) % 4:
        blob.append(0)
    c = np.ascontiguousarray(np.c_[np.repeat(np.round(tone * 255)[:, None], 3, 1), np.full(len(tone), 255)], np.uint8)
    info["bufferViews"].append(dict(buffer=0, byteOffset=len(blob), byteLength=c.nbytes, byteStride=4, target=34962))
    blob.extend(c.tobytes())
    info["accessors"].append(dict(bufferView=len(info["bufferViews"]) - 1, componentType=5121, normalized=True, count=len(tone), type="VEC4"))
    for prim in info["meshes"][0]["primitives"]:
        prim["attributes"]["COLOR_0"] = len(info["accessors"]) - 1
    info["buffers"][0]["byteLength"] = len(blob)
    text = json.dumps(info, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    Path(path).write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)) + struct.pack("<I4s", len(text), b"JSON") + text
                           + struct.pack("<I4s", len(blob), b"BIN\0") + bytes(blob))
    return 28 + len(text) + len(blob)


def thin_faces(mesh, atlas):
    uv = mesh["uv"][mesh["faces"]].mean(1) * atlas.size
    m = np.zeros(len(uv), bool)
    for name in ("membrane", "fin"):
        c = atlas.charts[name]
        m |= (uv[:, 0] >= c["x"]) & (uv[:, 0] <= c["x"] + c["w"]) & (uv[:, 1] >= c["y"]) & (uv[:, 1] <= c["y"] + c["h"])
    return m


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    WORK.mkdir(exist_ok=True)
    atlas = Atlas(1024)
    charts(atlas)
    atlas.pack()
    print("atlas used", atlas.used)
    kit.LOD["k"] = 1.0
    rig, parts = build()
    for p in parts:
        p.n = p.normals()
    pic = atlas.paint(parts)
    image = {sz: webp_bytes(pic, WORK / f"floor085_sylvern_{sz}.webp", sz) for sz in (1024, 512)}
    print("picture bytes", {k: len(v) for k, v in image.items()})
    for version in ("fine", "low"):
        kit.LOD["k"] = 1.0 if version == "fine" else .45
        rig, parts = build()
        tips = tips_of(rig)
        mesh = skin(parts, atlas, rig, tips)
        clips, WD = clips_of(rig)
        stand = clips["Perch"][0]
        span = rigmod.skinned(mesh["points"], mesh["joints"], mesh["weights"], rig, clips["Glide"][0])
        pts = mesh["points"]
        extras = dict(height=round(float(pts[:, 1].max()), 2), length=round(float(pts[:, 2].max() - pts[:, 2].min()), 2),
                      span=round(float(span[:, 0].max() - span[:, 0].min()), 2), clips=list(clips),
                      note="bound with the wings spread; stands in Perch frame 0. Look: the game may turn Neck4, Neck5 and Head (70 deg sideways, 30 up/down).")
        title = "sylvern" + ("" if version == "fine" else "_low")
        facts = write(OUT / f"{title}.glb", title, mesh, rig, image[1024 if version == "fine" else 512], clips, extras, stand, thin_faces(mesh, atlas))
        facts["triangles"] = len(mesh["faces"])
        added, facts["bytes"] = keep_every_track(OUT / f"{title}.glb")
        tone = shade(mesh)
        facts["bytes"] = add_colours(OUT / f"{title}.glb", tone)
        print("  vertex tone min/mean", round(float(tone.min()), 2), round(float(tone.mean()), 2), "vertices", len(tone))
        print("  constant tracks added", added)
        kit.check(facts, 12000 if version == "fine" else 4000, 45)
        print("SYLVERN", version, "triangles", facts["triangles"], "bytes", facts["bytes"], "joints", len(rig.names), extras)
        for clip, frames in clips.items():
            lows = [kit.lowest(mesh, rig, q) for q in frames]
            a, b = frames[0].locals(), frames[-1].locals()
            gap = max(np.abs(a[1] - b[1]).max(), np.abs(np.abs(np.einsum("ij,ij->i", a[0], b[0])) - 1).max())
            hits = [through_body(parts, rig, tips, frames[i]) for i in range(0, len(frames), max(1, len(frames) // 6))]
            print(f"  {clip:8s} frames {len(frames):3d} lowest {min(lows) * 1000:7.1f} mm  last {lows[-1] * 1000:6.1f}  first-last {gap * 1000:6.1f}  membrane-in-body {hits}")
        for a_, b_ in (("Land", "Perch"), ("Takeoff", "Glide")):
            x, y = clips[a_][-1].locals(), clips[b_][0].locals()
            print(f"  {a_} end -> {b_} start: rot {np.abs(np.abs(np.einsum('ij,ij->i', x[0], y[0])) - 1).max():.2e} move {np.abs(x[1] - y[1]).max():.2e}")


if __name__ == "__main__":
    main()
