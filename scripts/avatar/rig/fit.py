"""Moves the bare base body onto the standard 65 joints and gives it weights for them. The joints never move; only the skin does.

Axes as in glTF: X to its left, Y up, +Z forward, metres.
"""
import numpy as np

FINGERS = {"Thumb": "Thumb", "Index": "Index", "Middle": "Middle", "Ring": "Ring", "Little": "Little"}
PHALANX = ("Proximal", "Intermediate", "Distal")
TRUNK = ("hips", "spine", "chest", "upperChest")
BACK = ("Pelvis", "Spine", "Spine2", "Spine3", "Chest")


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def toward(a, b):
    """Quaternion (w x y z) of the shortest turn from a to b."""
    a, b = unit(np.asarray(a, float)), unit(np.asarray(b, float))
    return unit(np.r_[1 + a @ b, np.cross(a, b)])


def matrix(q):
    w, x, y, z = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
                     [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
                     [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]])


def times(a, b):
    w, x, y, z = np.moveaxis(a, -1, 0)
    W, X, Y, Z = np.moveaxis(b, -1, 0)
    return np.stack([w * W - x * X - y * Y - z * Z, w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W], -1)


def frames(S, T):
    """For every joint of the base body: where it goes, how the skin round it is stretched and turned."""
    out = {}

    def put(name, parent, goal, scale, turn=None):
        q = np.array([1.0, 0, 0, 0]) if turn is None else turn
        straight = goal if parent is None else out[parent]["mid"] + matrix(out[parent]["turn"]).T @ (goal - out[parent]["goal"])
        out[name] = dict(at=S[name], goal=np.asarray(goal, float), mid=np.asarray(straight, float), scale=scale, turn=q)

    def along(a, b, goal, across):
        """Stretch along the limb from a to b so that it is as long as the standard limb; `across` is the change of its thickness."""
        way, long = unit(b - a), np.linalg.norm(goal) / np.linalg.norm(b - a)
        return np.eye(3) * across + (long - across) * np.outer(way, way), toward(way, goal)
    mid = {"hips": .922, "spine": 1.045, "chest": 1.15, "upperChest": 1.255, "neck": 1.46, "head": 1.577}
    rows = list(mid)
    wide = {"hips": (1.05, 1.02), "spine": (1.08, 1.04), "chest": (1.1, 1.06), "upperChest": (1.12, 1.08), "neck": (1.04, 1.04), "head": (1, 1)}
    for i, n in enumerate(rows):
        up = (mid[rows[i + 1]] - mid[n]) / (S[rows[i + 1]][1] - S[n][1]) if i + 1 < len(rows) else 1.0
        put(n, None, np.array([0, mid[n], 0]), np.diag([wide[n][0], up, wide[n][1]]))
    for s, side in (("L", "left"), ("R", "right")):
        def b(n):
            return S[side + n]
        m, q = along(b("Shoulder"), b("UpperArm"), T["Arm" + s] - T["Clavicle" + s], 1.08)
        put(side + "Shoulder", "upperChest", T["Clavicle" + s], m, q)
        m, q = along(b("UpperArm"), b("LowerArm"), T["Forearm" + s] - T["Arm" + s], 1.1)
        put(side + "UpperArm", side + "Shoulder", T["Arm" + s], m, q)
        m, q = along(b("LowerArm"), b("Hand"), T["Hand" + s] - T["Forearm" + s], 1.1)
        put(side + "LowerArm", side + "UpperArm", T["Forearm" + s], m, q)
        m, q = along(b("Hand"), b("MiddleProximal"), T["Middle1" + s] - T["Hand" + s], 1.0)
        put(side + "Hand", side + "LowerArm", T["Hand" + s], m, q)
        for f in FINGERS:
            goal = [T[f"{f}{k}{s}"] for k in (1, 2, 3)]
            down = unit(goal[2] - goal[1])
            goal.append(goal[2] + down * (.018 if f == "Thumb" else .024))
            at = [b(f + p) for p in PHALANX] + [S[side + f + "DistalEnd"]]
            if f == "Thumb":  # the base thumb starts at the wrist, the standard one at the knuckles: the ball of the thumb bridges the gap
                goal = [T["Hand" + s] + (T["Thumb1" + s] - T["Hand" + s]) * (.3, .25, .55), goal[0], goal[1], goal[3]]
            for k, p in enumerate(PHALANX):
                m, q = along(at[k], at[k + 1], goal[k + 1] - goal[k], .95 if f == "Thumb" else 1.0)
                put(side + f + p, side + "Hand" if k == 0 else side + f + PHALANX[k - 1], goal[k], m, q)
        m, q = along(b("UpperLeg"), b("LowerLeg"), T["Calf" + s] - T["Thigh" + s], 1.04)
        put(side + "UpperLeg", None, T["Thigh" + s], m, q)
        m, q = along(b("LowerLeg"), b("Foot"), T["Foot" + s] - T["Calf" + s], .98)
        put(side + "LowerLeg", side + "UpperLeg", T["Calf" + s], m, q)
        foot = np.diag([1.0, T["Foot" + s][1] / (b("Foot")[1] - S["sole"]), (T["Toe" + s] - T["Foot" + s])[2] / (b("Toes") - b("Foot"))[2]])
        put(side + "Foot", side + "LowerLeg", T["Foot" + s], foot)
        put(side + "Toes", side + "Foot", T["Foot" + s] + foot @ (b("Toes") - b("Foot")), foot)
    return out


def head(p, at):
    """The head is stretched so that its eyes, mouth and chin come to the eye and jaw joints of the standard."""
    y = np.interp(p[:, 1], [1.40, 1.496, 1.537, 1.604, 1.75, 1.80], [1.431, 1.527, 1.568, 1.640, 1.782, 1.83])
    x = p[:, 0] * (.9 + .12 * ease(.03, .085, np.abs(p[:, 0])))
    return np.c_[x, y, (p[:, 2] - at[2]) * 1.04]


def move(p, w, order, S, T):
    F = frames(S, T)
    mid = np.zeros_like(p)
    real, dual, first = np.zeros((len(p), 4)), np.zeros((len(p), 4)), None
    for j, name in enumerate(order):
        if name not in F:
            continue
        f, part = F[name], w[:, j:j + 1]
        mid += part * (head(p, f["at"]) if name == "head" else f["mid"] + (p - f["at"]) @ f["scale"].T)
        q, shift = f["turn"], f["goal"] - matrix(f["turn"]) @ f["mid"]
        first = q if first is None else first
        q = q if q @ first >= 0 else -q
        real += part * q
        dual += part * .5 * times(np.r_[0, shift], q)
    size = np.linalg.norm(real, axis=1, keepdims=True)
    real, dual = real / size, dual / size
    flip = real * (1, -1, -1, -1)
    shift = 2 * times(dual, flip)[:, 1:]
    return times(times(real, np.c_[np.zeros(len(p)), mid]), flip)[:, 1:] + shift


def edges(f):
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1)
    return np.unique(e, axis=0, return_counts=True)


def relax(p, f, amount, rounds, back=-.52):
    """Smooths where `amount` is above 0; every second step gives the volume back."""
    e, _ = edges(f)
    n = np.zeros(len(p))
    np.add.at(n, e.ravel(), 1)
    p = p.copy()
    for i in range(rounds):
        s = np.zeros_like(p)
        np.add.at(s, e[:, 0], p[e[:, 1]])
        np.add.at(s, e[:, 1], p[e[:, 0]])
        p += (s / np.maximum(n, 1)[:, None] - p) * amount[:, None] * (.5 if i % 2 == 0 or back is None else back)
    return p


def normals(p, f):
    n, c = np.zeros_like(p), np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    for k in range(3):
        np.add.at(n, f[:, k], c)
    return unit(n)


def chain(p, joints):
    """How far each point lies along a row of joints, counted in joints: 1.5 is half way between the second and the third."""
    best, far = np.zeros(len(p)), np.full(len(p), 9.0)
    for k in range(len(joints) - 1):
        a, d = joints[k], joints[k + 1] - joints[k]
        t = (p - a) @ d / (d @ d)
        low, high = (-9 if k == 0 else 0), (9 if k == len(joints) - 2 else 1)
        t = np.clip(t, low, high)
        off = np.linalg.norm(p - a - t[:, None] * d, axis=1)
        best, far = np.where(off < far, k + t, best), np.minimum(off, far)
    return best


def weigh(p, w, order, T, names):
    """Weights of the base joints handed on to the 65 standard joints."""
    old, out = {n: w[:, i] for i, n in enumerate(order)}, {n: np.zeros(len(p)) for n in names}
    left = sum(old[n] for n in TRUNK)
    for i, n in enumerate(BACK):
        here = ease(T[n][1] - .035, T[n][1] + .035, p[:, 1]) if i else np.ones(len(p))
        above = ease(T[BACK[i + 1]][1] - .035, T[BACK[i + 1]][1] + .035, p[:, 1]) if i + 1 < len(BACK) else 0
        out[n] += left * here * (1 - above)
    out["Neck"] += old["neck"]
    out["Head"] += old["head"] + old.get("leftEye", 0) + old.get("rightEye", 0)
    for s, side in (("L", "left"), ("R", "right")):
        out["Clavicle" + s] += old[side + "Shoulder"]
        for a, b, twist, end in (("UpperArm", "Arm", "UpperTwist", "Forearm"), ("LowerArm", "Forearm", "Twist", "Hand"), ("UpperLeg", "Thigh", "ThighTwist", "Calf"), ("LowerLeg", "Calf", "CalfTwist", "Foot")):
            way = T[end + s] - T[b + s]
            t, at = (p - T[b + s]) @ way / (way @ way), (T[twist + s] - T[b + s]) @ way / (way @ way)
            share = ease(at - .22, at + .22, t)
            out[b + s] += old[side + a] * (1 - share)
            out[twist + s] += old[side + a] * share
        out["Hand" + s] += old[side + "Hand"]
        out["Foot" + s] += old[side + "Foot"]
        out["Toe" + s] += old[side + "Toes"]
        for f in FINGERS:
            total = sum(old[side + f + q] for q in PHALANX)
            joints = [T["Hand" + s]] + [T[f"{f}{k}{s}"] for k in (1, 2, 3)]
            joints.append(2 * joints[3] - joints[2])
            t = chain(p, np.array(joints))
            steps = [ease(k - .22, k + .22, t) for k in (1, 2, 3)]
            for k in (1, 2, 3):
                out[f"{f}{k}{s}"] += total * steps[k - 1] * (1 - (steps[k] if k < 3 else 0))
            out["Hand" + s] += total * (1 - steps[0])
    return np.stack([out[n] for n in names], 1)


def four(w):
    """At most four joints for each point, sum 1."""
    w = np.where(w < .01, 0, w)
    cut = np.sort(w, 1)[:, -4][:, None]
    w = np.where((w >= cut) & (w > 0), w, 0)
    extra = (w > 0).sum(1) > 4
    for i in np.flatnonzero(extra):
        w[i, np.argsort(-w[i], kind="stable")[4:]] = 0
    return w / w.sum(1, keepdims=True)
