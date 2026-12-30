"""Shapes of the floor 85 field props and sluice gear, used by build_floor_085_field_props.py: three rocks, the lantern flower
(near and far version), the guide plate and the return lever. Metres, y up, the front looks along +z.
Every piece is a Part: points, faces and the name of its painted material (see paint_floor_085_field_props.py).
"""

import numpy as np

nz = lambda v: np.asarray(v, float) / max(np.linalg.norm(v), 1e-12)


def rot(ax, d):
    a = np.radians(d)
    c, s = (np.cos(a), np.sin(a))
    return np.array(
        {"x": [[1, 0, 0], [0, c, -s], [0, s, c]], "y": [[c, 0, s], [0, 1, 0], [-s, 0, c]], "z": [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax]
    )


class Part:
    """One piece: points, faces, painted material. A copy uses the picture of its first one."""

    count = 0

    def __init__(s, V, F, mat, name, grain=(1, 0, 0), smooth=False, dens=1.0, wet=None, seam=False, tag=None, loc=None):
        s.V = np.asarray(V, float)
        s.F = [list(f) for f in F]
        s.mat, s.name, s.smooth, s.dens, s.wet, s.seam, s.tag = (mat, name, smooth, dens, wet, seam, tag)
        s.grain = nz(grain)
        s.loc = loc
        s.src = None
        Part.count += 1
        s.id = Part.count

    def copy(s, R=np.eye(3), t=(0, 0, 0)):
        R = np.asarray(R, float)
        q = Part(s.V @ R.T + np.asarray(t, float), s.F, s.mat, s.name, s.grain, s.smooth, s.dens, s.wet, s.seam, s.tag, s.loc)
        q.src = s.src or s
        return q


def box(c, sz, mat, name, cham=0, edges="", skip="", R=None, **k):
    """edges: '' plain, 'x'/'y'/'z' chamfer along that axis, 'all' every edge. skip: faces left out, as '+x-y'."""
    c = np.asarray(c, float)
    h = np.asarray(sz, float) / 2
    sk = {skip[i : i + 2] for i in range(0, len(skip), 2)}
    V = []
    F = []
    ix = {}

    def v(p):
        t = tuple(np.round(p, 7))
        if t not in ix:
            ix[t] = len(V)
            V.append(p)
        return ix[t]

    if edges in ("x", "y", "z") and cham:
        a = "xyz".index(edges)
        u, w = ((a + 1) % 3, (a + 2) % 3)
        U, W = (h[u], h[w])
        b = cham
        P = [(U - b, -W), (U, -W + b), (U, W - b), (U - b, W), (-U + b, W), (-U, W - b), (-U, -W + b), (-U + b, -W)]

        def at(p, s):
            q = np.zeros(3)
            q[u], q[w] = p
            q[a] = s * h[a]
            return q

        nm = {0: None, 1: "+" + "xyz"[u], 2: None, 3: "+" + "xyz"[w], 4: None, 5: "-" + "xyz"[u], 6: None, 7: "-" + "xyz"[w]}
        for i in range(8):
            if nm[i] in sk:
                continue
            p, q = (P[i], P[(i + 1) % 8])
            F.append([v(at(p, -1)), v(at(q, -1)), v(at(q, 1)), v(at(p, 1))])
        if "+" + edges not in sk:
            F.append([v(at(p, 1)) for p in P])
        if "-" + edges not in sk:
            F.append([v(at(p, -1)) for p in P[::-1]])
    else:
        b = cham if edges == "all" else 0

        def pt(s, ax):
            return np.array([s[i] * (h[i] - (0 if i == ax or ("+" if s[i] > 0 else "-") + "xyz"[i] in sk else b)) for i in range(3)])

        for ax in range(3):
            u, w = ((ax + 1) % 3, (ax + 2) % 3)
            for s in (1, -1):
                if ("+" if s > 0 else "-") + "xyz"[ax] in sk:
                    continue
                f = []
                for a_, d in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    e = [0, 0, 0]
                    e[ax] = s
                    e[u] = a_
                    e[w] = d
                    f.append(v(pt(e, ax)))
                F.append(f if s > 0 else f[::-1])
        if b:
            for ax in range(3):
                u, w = ((ax + 1) % 3, (ax + 2) % 3)
                for su in (1, -1):
                    for sw in (1, -1):
                        if ("+" if su > 0 else "-") + "xyz"[u] in sk or ("+" if sw > 0 else "-") + "xyz"[w] in sk:
                            continue
                        f = []
                        for s, face in ((-1, u), (1, u), (1, w), (-1, w)):
                            e = [0, 0, 0]
                            e[ax] = s
                            e[u] = su
                            e[w] = sw
                            f.append(v(pt(e, face)))
                        q = np.array([V[i] for i in f])
                        F.append(f if np.cross(q[1] - q[0], q[2] - q[0]) @ q.mean(0) > 0 else f[::-1])
            for sx in (1, -1):
                for sy in (1, -1):
                    for sz_ in (1, -1):
                        if any((("+" if s > 0 else "-") + a_ in sk for s, a_ in ((sx, "x"), (sy, "y"), (sz_, "z")))):
                            continue
                        f = [v(pt((sx, sy, sz_), ax)) for ax in range(3)]
                        q = np.array([V[i] for i in f])
                        F.append(f if np.cross(q[1] - q[0], q[2] - q[0]) @ q.mean(0) > 0 else f[::-1])
    V = np.array(V)
    V = V @ (np.eye(3) if R is None else np.asarray(R)).T + c
    return Part(V, F, mat, name, **k)


def _ccw(P):
    P = [np.asarray(p, float) for p in P]
    a = sum((P[i - 1][0] * P[i][1] - P[i][0] * P[i - 1][1] for i in range(len(P))))
    return P if a > 0 else P[::-1]


def inset(P, b):
    o = []
    n = len(P)
    for i in range(n):
        a, c, d = (P[i - 1], P[i], P[(i + 1) % n])
        e, f = (nz(c - a), nz(d - c))
        m = np.array([-e[1], e[0]]) + np.array([-f[1], f[0]])
        o.append(c + m * b / max(1 + e @ f, 0.25))
    return o


def prism(P, d0, d1, mat, name, O=(0, 0, 0), ux=(1, 0, 0), uy=(0, 1, 0), bev=0, back=True, front=True, sides=None, **k):
    """Outline P pushed out from d0 to d1; `bev` slopes the front rim; `sides` picks the outline edges that get a side."""
    P = _ccw(P)
    n = len(P)
    O, ux, uy = (np.asarray(x, float) for x in (O, ux, uy))
    w = np.cross(ux, uy)
    at = lambda p, d: O + ux * p[0] + uy * p[1] + w * d
    S = range(n) if sides is None else [i for i in range(n) if sides((P[i] + P[(i + 1) % n]) / 2)]
    V = [at(p, d0) for p in P] + [at(p, d1 - bev) for p in P]
    F = [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in S]
    top = list(range(n, 2 * n))
    if bev:
        V += [at(p, d1) for p in inset(P, bev)]
        F += [[n + i, n + (i + 1) % n, 2 * n + (i + 1) % n, 2 * n + i] for i in range(n)]
        top = list(range(2 * n, 3 * n))
    if front:
        F.append(top)
    if back:
        F.append(list(range(n))[::-1])
    return Part(V, F, mat, name, **k)


def _frame(a):
    a = nz(a)
    u = nz(np.cross(a, [0, 0, 1.0] if abs(a[2]) < 0.8 else [1.0, 0, 0]))
    return (u, np.cross(a, u), a)


def grid(R, wrap, mat, name, **k):
    K, n = (len(R), len(R[0]))
    V = [p for r in R for p in r]
    F = []
    for i in range(K - 1):
        for j in range(n if wrap else n - 1):
            q = [i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j]
            r = []
            for x in q:
                if not any((np.allclose(V[x], V[y], atol=1e-07) for y in r)):
                    r.append(x)
            if len(r) > 2:
                F.append(r)
    return Part(V, F, mat, name, **k)


def lathe(pr, c, ax, n, mat, name, ph=0, **k):
    u, v, a = _frame(ax)
    t = np.arange(n) * 2 * np.pi / n + ph
    k.setdefault("smooth", True)
    return grid([[np.asarray(c, float) + a * h + (u * np.cos(q) + v * np.sin(q)) * r for q in t] for r, h in pr], True, mat, name, **k)


def tube(P, r, n, mat, name, closed=False, cap=False, ph=0, **k):
    P = np.asarray(P, float)
    m = len(P)
    r = np.broadcast_to(r, m)
    T = [nz(P[(i + 1) % m] - P[i - 1] if closed else P[min(i + 1, m - 1)] - P[max(i - 1, 0)]) for i in range(m)]
    u, _, _ = _frame(T[0])
    R = []
    k.setdefault("smooth", True)
    for i in range(m):
        u = nz(u - T[i] * (u @ T[i]))
        v = np.cross(T[i], u)
        R.append([P[i] + (u * np.cos(q) + v * np.sin(q)) * r[i] for q in np.arange(n) * 2 * np.pi / n + ph])
    if closed:
        R.append(R[0])
    p = grid(R, True, mat, name, **k)
    if closed:
        # the last ring is the first one again
        e = m * n
        p.F = [[i - e if i >= e else i for i in f] for f in p.F]
        p.V = p.V[:e]
    if cap:
        p.F += [list(range(n))[::-1], list(range((m - 1) * n, m * n))]
    return p


def rivet(c, ax, r, mat="iron", n=6, h=0.45, name="鉚釘", **k):
    k.setdefault("tag", "pale")
    return lathe([(r, 0), (0, r * h * 1.3)], c, ax, n, mat, name, dens=0.8, **k)


def rock(c, r, seed, n=22, extra=(), below=0.15):
    """Faces of a rock: a box cut by random planes, going on `below` metres under the ground."""
    g = np.random.default_rng(seed)
    R = np.array(r, float)
    d = []
    i = 0
    u = lambda v: v / np.linalg.norm(v)
    while len(d) < n and i < 4000:
        i += 1
        v = u(g.normal(size=3))
        if v[1] < -0.35:
            continue
        if all((v @ w < 0.8 for w in d)):
            d.append(v)
    pl = (
        [(v, g.uniform(0.8, 1.0)) for v in d]
        + [(u(np.array(a, float)), b) for a, b in extra]
        + [(np.array([0, -1.0, 0]), (c[1] + below) / R[1])]
    )
    B = 1.6
    q = lambda a, s: [
        np.roll(np.array([s * B, x * B, y * B]), a)
        for x, y in (((-1, -1), (1, -1), (1, 1), (-1, 1)) if s > 0 else ((-1, -1), (-1, 1), (1, 1), (1, -1)))
    ]
    fs = [np.array(q(a, s)) for a in range(3) for s in (1, -1)]
    for nn, dd in pl:
        out = []
        cut = []
        for f in fs:
            k = f @ nn - dd
            o = []
            for j in range(len(f)):
                a, b = (f[j], f[(j + 1) % len(f)])
                ka, kb = (k[j], k[(j + 1) % len(f)])
                if ka <= 1e-09:
                    o.append(a)
                if ka < -1e-09 and kb > 1e-09 or (ka > 1e-09 and kb < -1e-09):
                    p = a + (b - a) * ka / (ka - kb)
                    o.append(p)
                    cut.append(p)
                elif abs(ka) <= 1e-09:
                    cut.append(a)
            if len(o) >= 3:
                out.append(np.array(o))
        if len(cut) >= 3:
            C = np.array(cut)
            m = C.mean(0)
            e = u(C[np.argmax(np.linalg.norm(C - m, axis=1))] - m)
            v = np.cross(nn, e)
            C = C[np.argsort(np.arctan2((C - m) @ v, (C - m) @ e))]
            K = [C[0]]
            for x in C[1:]:
                if np.linalg.norm(x - K[-1]) > 1e-06 and np.linalg.norm(x - K[0]) > 1e-06:
                    K.append(x)
            if len(K) >= 3:
                out.append(np.array(K))
        fs = out
    return [f * R + np.array(c) for f in fs]


def solid(fs, mat, name, open_below=-0.14, weld=0.0001, **k):
    """Faces to one welded piece, without the face on the underside."""
    V = []
    F = []
    cen = np.concatenate(fs).mean(0)
    for f in fs:
        if f[:, 1].max() < open_below:
            continue
        if np.cross(f[1] - f[0], f[2] - f[0]) @ (f.mean(0) - cen) < 0:
            f = f[::-1]
        o = []
        for p in f:
            j = next((i for i, q in enumerate(V) if np.linalg.norm(q - p) < weld), None)
            if j is None:
                j = len(V)
                V.append(p)
            if j not in o:
                o.append(j)
        if len(o) > 2:
            F.append(o)
    return Part(V, F, mat, name, **k)


def soil(rx, rz, c, seed, n=12):
    """A low patch of earth under the foot; its rim dips below the ground, so the grass line hides the edge."""
    th = np.arange(n) * 2 * np.pi / n
    k = 1 + 0.06 * np.sin(th * 3 + seed) + 0.03 * np.sin(th * 2 + seed * 2)
    V = [(c[0] + rx * q * a * np.cos(t), y, c[1] - rz * q * a * np.sin(t)) for q, y in ((1.0, -0.05), (0.8, 0.03)) for t, a in zip(th, k)]
    return Part(
        V, [[j, (j + 1) % n, n + (j + 1) % n, n + j] for j in range(n)] + [list(range(n, 2 * n))], "dirt", "露土", smooth=True, dens=0.5
    )


def big():
    return [
        solid(
            rock(
                (-0.36, 0.1, -0.03),
                (0.66, 1.32, 0.7),
                11,
                20,
                (((0.95, 0.25, 0.1), 0.72), ((-0.45, 0.75, 0.45), 0.78), ((0.15, 1, 0.2), 0.93)),
            ),
            "rock",
            "高塊",
        ),
        solid(rock((0.5, 0.06, 0.1), (0.56, 0.92, 0.64), 23, 18, (((-0.95, 0.3, 0), 0.7), ((0.3, 0.85, 0.45), 0.74))), "rock", "低塊"),
        solid(rock((0.1, 0.0, 0.44), (0.34, 0.34, 0.3), 31, 12), "rock", "前腳石"),
        soil(1.18, 0.92, (0.04, 0.05), 3),
    ]


def mid():
    return [
        solid(rock((0, 0.05, 0), (0.7, 0.56, 0.5), 41, 17, (((-0.12, 1, 0.16), 0.8), ((0.6, 0.7, 0.35), 0.82))), "rock", "主塊"),
        solid(rock((-0.52, 0.0, 0.24), (0.24, 0.24, 0.2), 44, 11), "rock", "腳石"),
        soil(0.88, 0.66, (-0.04, 0.03), 5),
    ]


def small():
    return [
        solid(rock((-0.24, 0.02, -0.02), (0.3, 0.4, 0.28), 52, 13, (((0.1, 1, 0.2), 0.84),)), "rock", "小石一"),
        solid(rock((0.2, 0.01, 0.08), (0.25, 0.26, 0.23), 57, 12, (((-0.1, 1, 0.1), 0.82),)), "rock", "小石二"),
        solid(rock((0.02, 0.0, 0.34), (0.14, 0.14, 0.13), 63, 9), "rock", "小石三"),
        solid(rock((0.46, 0.0, -0.16), (0.12, 0.13, 0.11), 66, 9), "rock", "小石四"),
        soil(0.7, 0.55, (0.05, 0.05), 8),
    ]


def flower_leaf(base, mid, tip, w, seed, ts=(0, 0.4, 0.74, 1), ks=(0.45, 1.0, 0.74)):
    # Runs through `mid` half way along; the blade is turned a little to the front, so it is not seen edge on.
    b, m, t = (np.asarray(x, float) for x in (base, mid, tip))
    k = 2 * m - (b + t) / 2
    C = [(1 - x) ** 2 * b + 2 * x * (1 - x) * k + x * x * t for x in ts]
    d = nz(t - b)
    side = nz(np.cross(d, [0, 1, 0]))
    up = np.cross(side, d)
    a = np.radians(46) * abs(nz([d[0], 0, d[2]])[0])
    side = side * np.cos(a) + up * np.sin(a) * (1 if side[2] * 1 < 0 else -1)
    V = []
    L = []
    for i, (p, k) in enumerate(zip(C[:-1], ks)):
        e = nz(C[i + 1] - C[max(i - 1, 0)])
        n = nz(np.cross(side, e))
        n = n if n[1] >= 0 else -n
        for s in (-1, 0, 1):
            V.append(p + side * s * w * 0.62 * k - n * (0 if s else 0.22 * w * k))
            L.append((ts[i] * 1.04, s, seed))
    m = len(ks)
    V.append(C[-1])
    L.append((1, 0, seed))
    F = []
    for i in range(m - 1):
        F += [[3 * i, 3 * i + 1, 3 * i + 4, 3 * i + 3], [3 * i + 1, 3 * i + 2, 3 * i + 5, 3 * i + 4]]
    F += [[3 * m - 3, 3 * m - 2, 3 * m], [3 * m - 2, 3 * m - 1, 3 * m]]
    p = Part(V, F, "leaf", "葉", smooth=True, dens=1.9, loc=np.array(L, float))
    q = np.cross(p.V[3] - p.V[0], p.V[4] - p.V[0])
    if q[1] < 0:
        p.F = [f[::-1] for f in p.F]
    return p


def bell(top, ax, rs, n, mat, ph, flare=True, inner=True):
    """rs: (radius, distance from the calyx). The last ring gets petal tips between the corners. loc: angle in petals, 0 top - 1 mouth, inside flag."""
    ax = nz(ax)
    u, v, _ = _frame(ax)
    o = []
    top = np.asarray(top, float)
    H = rs[-1][1]
    pt = lambda r, h, a: top + ax * h + (u * np.cos(a) + v * np.sin(a)) * r

    def shell(rs, ins, tips):
        V = []
        L = []
        F = []
        for r, h in rs:
            for j in range(n + 1):
                V.append(pt(r, h, 2 * np.pi * j / n + ph))
                L.append((j, h / H, ins))
        m = n + 1
        for i in range(len(rs) - 1):
            for j in range(n):
                F.append([i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1])
        if tips:
            k = (len(rs) - 1) * m
            r, h = tips
            for j in range(n):
                V.append(pt(r, h, 2 * np.pi * (j + 0.5) / n + ph))
                L.append((j + 0.5, 1.16, ins))
                F.append([k + j, len(V) - 1, k + j + 1])
        p = Part(V, F, mat, "花鐘內側" if ins else "花鐘", smooth=True, dens=2.6 if not ins else 1.6, loc=np.array(L, float))
        f = p.F[0]
        q = p.V[f]
        nn = np.cross(q[1] - q[0], q[2] - q[0])
        c = top + ax * ((q.mean(0) - top) @ ax)
        if (nn @ (q.mean(0) - c) < 0) != bool(ins):
            p.F = [x[::-1] for x in p.F]
        return p

    o.append(shell(rs, 0, (rs[-1][0] * 1.2, H * 1.03) if flare else None))
    if inner:
        o.append(shell([(rs[1][0] * 0.7, rs[1][1] * 1.15), (rs[-1][0] * 0.92, rs[-1][1] * 0.985)], 1, None))
    return o


def calyx(top, ax, rs, k, ph=0):
    """Four pointed green leaves lying on the outside of the bell."""
    ax = nz(ax)
    u, v, _ = _frame(ax)
    V = []
    F = []
    L = []
    top = np.asarray(top, float)
    h, r = ([x[1] for x in rs], [x[0] for x in rs])
    R = lambda y: float(np.interp(y, h, r)) + 0.007
    for i in range(4):
        a = np.pi / 2 * i + ph
        d = u * np.cos(a) + v * np.sin(a)
        s = -u * np.sin(a) + v * np.cos(a)
        j = len(V)
        y = 0.03 * k
        V += [
            top - ax * 0.01,
            top + ax * y + d * R(y) * 0.98 - s * 0.034 * k,
            top + ax * y + d * R(y) * 0.98 + s * 0.034 * k,
            top + ax * 0.088 * k + d * (R(0.088 * k) + 0.012 * k),
        ]
        L += [(0, 0, 3), (0.5, -1, 3), (0.5, 1, 3), (1, 0, 3)]
        F += [[j, j + 1, j + 2], [j + 1, j + 3, j + 2]]
    p = Part(V, F, "leaf", "花萼", smooth=True, dens=2.0, loc=np.array(L, float))
    q = p.V[p.F[0]]
    if np.cross(q[1] - q[0], q[2] - q[0]) @ (q.mean(0) - (top + ax * 0.05 * k)) < 0:
        p.F = [f[::-1] for f in p.F]
    return p


def stamen(top, ax, l, w, n, spread):
    """Thin threads with a broad tip, set round the middle."""
    ax = nz(ax)
    u, v, _ = _frame(ax)
    V = []
    F = []
    L = []
    top = np.asarray(top, float)
    for i in range(n):
        a = 2 * np.pi * i / n + 0.5
        d = u * np.cos(a) + v * np.sin(a)
        s = -u * np.sin(a) + v * np.cos(a)
        m = l * (1 - 0.14 * i)
        j = len(V)
        e = top + ax * m + d * spread
        V += [top + d * spread * 0.2, e - ax * 0.026 - s * w, e, e - ax * 0.026 + s * w]
        L += [(0, 0, 0), (0.82, -1, 0), (1.1, 0, 0), (0.82, 1, 0)]
        F.append([j, j + 1, j + 2, j + 3])
    return Part(V, F, "stamen", "花蕊", smooth=False, dens=2.4, loc=np.array(L, float))


def flower():
    o = []
    main = np.array(
        [
            (0, -0.02, 0),
            (0.01, 0.6, 0),
            (0.045, 0.82, 0),
            (0.022, 0.95, 0.01),
            (-0.045, 1.032, 0.035),
            (-0.128, 1.053, 0.066),
            (-0.192, 1.022, 0.094),
            (-0.222, 0.965, 0.108),
        ]
    )
    o.append(tube(main, np.linspace(0.017, 0.0095, 8), 3, "stem", "主莖", dens=1.6, ph=0.5))
    side = np.array([(0.036, 0.745, 0), (0.08, 0.825, 0.01), (0.15, 0.868, 0.028), (0.222, 0.852, 0.048), (0.25, 0.8, 0.058)])
    o.append(tube(side, np.linspace(0.0115, 0.008, 5), 3, "stem", "副莖", dens=1.6))
    T, ax, rs = (main[-1], nz([-0.13, -1, 0.16]), [(0.024, 0.0), (0.082, 0.04), (0.104, 0.115), (0.134, 0.182)])
    o += bell(T, ax, rs, 6, "bellA", 0.2)
    o.append(calyx(T, ax, rs, 1.0, 0.3))
    o.append(stamen(T + ax * 0.1, ax, 0.185, 0.0085, 3, 0.045))
    T, ax, rs = (side[-1], nz([0.16, -1, 0.14]), [(0.016, 0.0), (0.06, 0.034), (0.089, 0.125)])
    o += bell(T, ax, rs, 5, "bellB", 0.5)
    o.append(calyx(T, ax, rs, 0.72, 0.1))
    o.append(stamen(T + ax * 0.07, ax, 0.125, 0.0065, 2, 0.026))
    r = (0, 0.0, 0)
    for i, (m, t, w) in enumerate(
        (
            ((-0.27, 0.335, -0.06), (-0.49, 0.2, -0.11), 0.078),
            ((0.27, 0.325, 0.035), (0.475, 0.18, 0.06), 0.078),
            ((-0.1, 0.345, -0.185), (-0.2, 0.5, -0.44), 0.075),
            ((0.13, 0.32, -0.12), (0.255, 0.475, -0.27), 0.072),
            ((-0.165, 0.185, 0.165), (-0.31, 0.05, 0.31), 0.062),
            ((0.155, 0.195, 0.235), (0.27, 0.05, 0.47), 0.066),
        )
    ):
        o.append(flower_leaf(r, m, t, w, i, *(((0, 0.27, 0.52, 0.78, 1), (0.45, 0.9, 1.0, 0.68)) if i in (2, 3) else ())))
    return o


# scale and foot of the drawn flower: pixels a metre, x of the stem, y of the ground
PX, ROOT, B3 = (532.0755, 301, 578)


def far():
    o = []
    X = lambda x, y: np.array([(x * 0.75 - ROOT) / PX, (B3 - y * 0.75) / PX])
    w = 0.016
    st = [(400, 760), (418, 300), (330, 30), (243, 78)]
    q = [np.append(X(*p), z) for p, z in zip(st, (0, 0, 0.03, 0.07))]
    V = []
    F = []
    for a, b in zip(q[:-1], q[1:]):
        d = nz(b - a)
        s = nz(np.array([d[1] * 0.75, -d[0] * 0.75, 0.66])) * w * 1.25
        k = len(V)
        V += [a - s, a + s, b + s, b - s]
        F.append([k, k + 1, k + 2, k + 3])
    o.append(Part(V, F, "stem", "遠・主莖"))
    s, t, u = [np.append(X(*p), z) for p, z in (((425, 235), 0), ((520, 155), 0.04), ((575, 195), 0.08))]
    h = np.array([0, 0.013, 0.01])
    o.append(Part([s, t + h, t - h, u], [[0, 1, 2], [1, 3, 2]], "stem", "遠・副莖"))
    for i, (tip, md, z) in enumerate(
        (
            ((50, 625), (200, 540), 0.1),
            ((745, 650), (610, 555), -0.05),
            ((240, 405), (330, 500), -0.28),
            ((578, 433), (480, 540), -0.26),
            ((610, 740), (520, 670), 0.38),
        )
    ):
        r = np.array([0, 0.0, 0])
        t = np.append(X(*tip), z)
        k = np.append(X(*md), z * 0.55)
        d = nz(t - r)
        s = nz(np.cross(d, [0, 0, 1.0])) * 0.045 + np.array([0, 0, 0.02])
        p = Part(
            [r, k - s, k + s, t],
            [[0, 1, 2], [1, 3, 2]],
            "leaf",
            "遠・葉",
            loc=np.array([(0, 0, i), (0.55, -1, i), (0.55, 1, i), (1, 0, i)], float),
        )
        n = np.cross(p.V[1] - p.V[0], p.V[2] - p.V[0])
        if n[1] < 0:
            p.F = [f[::-1] for f in p.F]
        o.append(p)

    def bl(cx, ty, by, hw, n, mat, z):
        a = np.append(X(cx, ty), z)
        y = X(cx, by)[1]
        r = hw * 0.75 / PX
        f = lambda t, k, h: np.array([a[0] + r * k * np.cos(t), h, z + r * k * np.sin(t)])
        V = [a]
        L = [(0, 0, 0)]
        F = []
        for i in range(n):
            V.append(f(2 * np.pi * (i + 0.5) / n, 1.05 if n == 4 else 1.1, y))
            L.append((i, 0.95, 0))
        for i in range(n):
            j = (i + 1) % n
            F.append([0, 1 + j, 1 + i])
            if n == 4:
                V.append(f(2 * np.pi * (i + 1) / n, 1.15, y - 0.035))
                L.append((i + 0.5, 1.1, 0))
                F.append([1 + i, 1 + j, len(V) - 1])
        p = Part(V, F, mat, "遠・花鐘", dens=1.6, loc=np.array(L, float))
        return p

    o.append(bl(235, 75, 215, 105, 4, "bellA", 0.1))
    o.append(bl(580, 195, 300, 75, 3, "bellB", 0.08))
    return o


# plate: width, lower and upper edge, radius of the rail; lever: height of the axle
PW = 2.6
PB, PT = (0.16, 1.18)
RA = 1.12
PV = 0.8


def plate_base():
    o = []
    pol = lambda r, a: (r * np.cos(a), r * np.sin(a))
    G = dict(ux=(1, 0, 0), uy=(0, 0, -1), back=False)
    # eight stones in a ring, two pictures
    two = []
    for i in range(8):
        if i < 2:
            A = np.radians([0, 22.5, 45])
            P = [pol(0.46, a) for a in A] + [pol(0.215, A[2]), pol(0.215, A[0])]
            two.append(
                prism(P, 0, 0.13 + 0.005 * i, "stone", "圓石座", bev=0.018, sides=lambda m: np.hypot(*m) > 0.4, tag="turn%d" % i, **G)
            )
        o.append(two[i % 2].copy(rot("y", 45 * i)))
        if i < 2:
            o[-1].src = None
    for i in range(2, 8):
        o[i].src = o[i % 2]
    o.append(
        lathe(
            [(0.23, 0.1), (0.23, 0.145), (0.2, 0.165), (0.13, 0.165), (0.12, 0.2), (0.07, 0.2)],
            (0, 0, 0),
            (0, 1, 0),
            12,
            "bronze",
            "銅軸承",
        )
    )
    o += [rivet((0.172 * np.cos(a), 0.163, 0.172 * np.sin(a)), (0, 1, 0), 0.02, n=5) for a in np.arange(6) * np.pi / 3 + 0.3]
    for i in range(5):
        A = np.pi + np.radians([-9 + 16.4 * i, -9 + 16.4 * (i + 0.5), -9 + 16.4 * (i + 1)])
        r = RA
        P = [pol(r + 0.15, a) for a in A] + [pol(r - 0.15, a) for a in A[::-1]]
        ends = [pol(r, A[0]), pol(r, A[2])]
        hide = [e for e, k in zip(ends, (i > 0, i < 4)) if k]
        o.append(
            prism(
                P,
                0,
                0.05,
                "stone",
                "弧形石條",
                bev=0.012,
                sides=lambda m, h=hide: all((np.hypot(m[0] - e[0], m[1] - e[1]) > 0.03 for e in h)),
                **G
            )
        )
    A = np.pi + np.radians(np.linspace(-6, 70, 9))
    for ro, ri in ((RA + 0.045, RA + 0.018), (RA - 0.018, RA - 0.045)):
        o.append(
            grid(
                [[(r * np.cos(a), y, -r * np.sin(a)) for r, y in ((ri, 0.045), (ri, 0.078), (ro, 0.078), (ro, 0.045))] for a in A],
                False,
                "bronze",
                "銅弧軌",
            )
        )
    for a in (171.5, 251.5):
        q = np.radians(a)
        c = np.array([RA * np.cos(q), 0.12, -RA * np.sin(q)])
        o.append(box(c, (0.36, 0.24, 0.17), "stone", "擋石", cham=0.03, edges="all", skip="-y", R=rot("y", a)))
        t = np.array([-np.sin(q), 0, -np.cos(q)]) * (1 if a < 200 else -1)
        o.append(
            box(
                c + t * 0.09 + (0, 0.01, 0),
                (0.17, 0.12, 0.022),
                "iron",
                "擋石鐵片",
                R=rot("y", a),
                skip="-z" if t @ rot("y", a)[:, 2] > 0 else "+z",
            )
        )
    return o


def plate_turn():
    o = []
    w = dict(wet="plate")
    A = []
    o.append(lathe([(0.075, 0.18), (0.075, PT + 0.02)], (0, 0, 0), (0, 1, 0), 8, "iron", "中軸柱", grain=(0, 1, 0), **w))
    c = lathe([(0.108, -0.045), (0.108, 0.045), (0.075, 0.045)], (0, 0.26, 0), (0, 1, 0), 8, "bronze", "銅套環", **w)
    o += [c, lathe([(0.075, -0.045), (0.108, -0.045), (0.108, 0.045), (0.075, 0.045)], (0, 0.68, 0), (0, 1, 0), 8, "bronze", "銅套環")]
    o.append(lathe([(0.075, -0.045), (0.108, -0.045), (0.108, 0.045)], (0, 1.1, 0), (0, 1, 0), 8, "bronze", "銅套環"))
    h = 0.32
    y = PB + 0.03
    for i in range(3):
        A.append(
            box(
                (0.055 + 1.225 / 2 - 0.01, y + h / 2, 0),
                (1.225, h, 0.075),
                "wood",
                "橡木板",
                cham=0.014,
                edges="x",
                skip="+y-y+x-x",
                seam=True,
                **w
            )
        )
        y += h
    x = PW / 2 - 0.038
    A.append(box((x, (PB + PT) / 2, 0), (0.07, PT - PB + 0.02, 0.115), "iron", "鐵包邊", grain=(0, 1, 0), **w))
    for yy in (0.3, 1.04):
        for t in (1, -1):
            P = [(0.1, -0.045), (0.95, -0.045), (1.06, 0), (0.95, 0.045), (0.1, 0.045)]
            P = P if t > 0 else [(-a, b) for a, b in P]
            A.append(
                prism(
                    P,
                    0,
                    0.016,
                    "iron",
                    "長鐵箍",
                    O=(0, yy, t * 0.037),
                    ux=(t, 0, 0),
                    back=False,
                    sides=lambda m: abs(abs(m[0]) - 0.1) > 1e-06,
                    **w
                )
            )
    A.append(box(((PW / 2 + 0.075) / 2, PT - 0.012, 0), (PW / 2 - 0.075, 0.05, 0.125), "bronze", "銅上緣", **w))
    A.append(box(((PW / 2 + 0.075) / 2, PB + 0.012, 0), (PW / 2 - 0.075, 0.04, 0.105), "iron", "下緣鐵", skip="-x+x", **w))
    o += A + [p.copy(rot("y", 180)) for p in A]
    for s in (1, -1):
        o += [rivet((s * x, yy, 0.0575), (0, 0, 1), 0.02, n=5, **w) for yy in (0.3, 0.67, 1.04)] + [
            rivet((s * xx, yy, 0.053), (0, 0, 1), 0.019, n=5, **w) for yy in (0.3, 1.04) for xx in (0.22, 0.56, 0.9)
        ]
    o.append(box((-RA, 0.15, 0), (0.05, 0.08, 0.06), "iron", "滾輪架", skip="+y"))
    o.append(lathe([(0, -0.03), (0.045, -0.03), (0.045, 0.03), (0, 0.03)], (-RA, 0.123, 0), (1, 0, 0), 8, "bronze", "滾輪"))
    yw = 1.36
    o.append(
        lathe(
            [
                (0.1, PT),
                (0.1, PT + 0.05),
                (0.058, PT + 0.075),
                (0.058, yw - 0.05),
                (0.1, yw - 0.04),
                (0.1, yw + 0.045),
                (0.05, yw + 0.095),
                (0, yw + 0.1),
            ],
            (0, 0, 0),
            (0, 1, 0),
            8,
            "bronze",
            "輪轂",
        )
    )
    R = 0.42
    o.append(tube([(R * np.cos(a), yw, R * np.sin(a)) for a in np.arange(16) * np.pi / 8], 0.036, 5, "bronze", "手輪圈", closed=True))
    sp = tube([(0.08, yw, 0), (0.4, yw, 0)], [0.032, 0.027], 4, "bronze", "輪輻")
    o += [sp.copy(rot("y", 60 * i + 30)) for i in range(6)]
    k = len(o) - 6
    o[k].src = None
    for i in range(1, 6):
        o[k + i].src = o[k]
    g = lathe(
        [(0.028, 0), (0.022, 0.032), (0.04, 0.13), (0.031, 0.19), (0, 0.205)],
        (R, yw + 0.03, 0),
        (0, 1, 0),
        7,
        "woodlight",
        "木握把",
        grain=(0, 1, 0),
        dens=1.3,
    )
    o += [g, g.copy(rot("y", 180))]
    return o


def _block(x0, x1, y0, y1, z0, z1, skip, seed):
    return box(
        ((x0 + x1) / 2, (y0 + y1) / 2 - 0.006, (z0 + z1) / 2),
        (x1 - x0 - 0.008, y1 - y0 + 0.012, z1 - z0 - 0.008),
        "stone",
        "砌石",
        cham=0.022,
        edges="all",
        skip="-y" + skip,
    )


def lever_base():
    o = []
    for hx, hz, y0, y1, seed in ((0.42, 0.46, 0, 0.25, 5), (0.4, 0.43, 0.25, 0.48, 9)):
        r = np.random.default_rng(seed)
        o.append(box((0, (y0 + y1) / 2 - 0.003, 0), (2 * hx - 0.05, y1 - y0 - 0.006, 2 * hz - 0.05), "dark", "石縫底", skip="-y", dens=0.1))
        for s in (1, -1):
            c = 0.03 * r.uniform(-1, 1) * 2
            for a, b in ((-hx, c), (c, hx)):
                e = "+x" if b == c else "-x"
                z = (hz - 0.27, hz) if s > 0 else (-hz, -hz + 0.27)
                o.append(_block(a, b, y0, y1, *z, "-z" if s > 0 else "+z", 0))
            o.append(_block(*((hx - 0.27, hx) if s > 0 else (-hx, -hx + 0.27)), y0, y1, -hz + 0.27, hz - 0.27, "-x" if s > 0 else "+x", 0))
    o.append(box((0, 0.4995, 0), (0.62, 0.036, 0.66), "iron", "鐵底板", skip="-y", grain=(0, 0, 1)))
    for sx in (1, -1):
        for sz in (1, -1):
            o.append(
                lathe(
                    [(0.038, 0), (0.038, 0.03), (0, 0.038)], (sx * 0.26, 0.517, sz * 0.28), (0, 1, 0), 6, "iron", "六角螺帽", smooth=False
                )
            )
        P = [
            (-0.25, 0.517),
            (-0.25, 0.56),
            (-0.085, PV + 0.03),
            (-0.055, PV + 0.085),
            (0, PV + 0.105),
            (0.055, PV + 0.085),
            (0.085, PV + 0.03),
            (0.25, 0.56),
            (0.25, 0.517),
            (0.15, 0.517),
            (0.045, 0.7),
            (-0.045, 0.7),
            (-0.15, 0.517),
        ]
        o.append(
            prism(
                P,
                -0.022,
                0.022,
                "iron",
                "A 形鐵架",
                O=(sx * 0.17, 0, 0),
                ux=(0, 0, -1),
                uy=(0, 1, 0),
                grain=(0, 1, 0),
                sides=lambda m: m[1] > 0.518,
            )
        )
        o.append(lathe([(0.06, 0), (0.06, 0.03), (0, 0.05)], (sx * 0.192, PV, 0), (sx, 0, 0), 10, "bronze", "軸帽"))
    o.append(lathe([(0.035, -0.16), (0.035, 0.16)], (0, PV, 0), (1, 0, 0), 8, "iron", "橫軸"))
    q = [(0.3, -16)]
    for d0 in (0, 57):
        q += [(0.3, d0 - 5), (0.243, d0 - 4), (0.243, d0 + 4), (0.3, d0 + 5)] + ([(0.3, 18), (0.3, 31), (0.3, 42)] if d0 == 0 else [])
    q += [(0.3, 72), (0.3, 82), (0.1, 82), (0.1, 33), (0.1, -16)]
    P = [(-r * np.sin(np.radians(d)), PV + r * np.cos(np.radians(d))) for r, d in q]
    o.append(prism(P, -0.016, 0.016, "bronze", "青銅缺口板", O=(0.105, 0, 0), ux=(0, 0, -1), uy=(0, 1, 0)))
    return o


def lever_arm():
    o = []
    X = (-0.02, PV, 0)
    o.append(lathe([(0.035, -0.085), (0.095, -0.085), (0.095, 0.075), (0.035, 0.075)], (-0.015, PV, 0), (1, 0, 0), 12, "bronze", "銅桿轂"))
    o.append(box((-0.02, PV + 0.3, 0), (0.085, 0.5, 0.1), "iron", "鐵桿套", cham=0.014, edges="y", skip="-y", grain=(0, 1, 0)))
    o.append(box((0.055, PV + 0.265, 0), (0.13, 0.05, 0.05), "iron", "卡榫", skip="-x"))
    for y in (0.18, 0.44):
        o += [rivet((-0.0625, PV + y, 0), (-1, 0, 0), 0.018, n=5)] + [
            rivet((-0.02, PV + y, t * 0.05), (0, 0, t), 0.018, n=5) for t in (1, -1)
        ]
    o.append(lathe([(0.055, 0.545), (0.061, 0.6), (0.052, 0.75), (0.05, 0.91)], X, (0, 1, 0), 8, "wood", "橡木桿", grain=(0, 1, 0)))
    o.append(lathe([(0.05, 0.49), (0.073, 0.49), (0.073, 0.56), (0.05, 0.56)], X, (0, 1, 0), 10, "bronze", "銅箍"))
    o.append(
        lathe([(0.048, 0.9), (0.066, 0.9), (0.072, 0.92), (0.072, 1.05), (0.056, 1.08), (0, 1.08)], X, (0, 1, 0), 10, "bronze", "銅桿頭")
    )
    g = lathe(
        [(0.036, 0.05), (0.036, 0.09), (0.03, 0.11), (0.047, 0.19), (0.05, 0.26), (0.04, 0.335), (0, 0.36)],
        (-0.02, PV + 0.99, 0),
        (1, 0, 0),
        8,
        "woodlight",
        "橫木握把",
        grain=(1, 0, 0),
        dens=1.3,
    )
    o.append(g)
    o.append(g.copy(rot("y", 180), (-0.04, 0, 0)))
    o.append(lathe([(0.043, -0.17), (0.043, -0.075)], (-0.015, PV, 0), (0, 1, 0), 6, "iron", "配重桿"))
    o.append(
        lathe(
            [(0, -0.245), (0.06, -0.245), (0.075, -0.225), (0.075, -0.165), (0.06, -0.145), (0.04, -0.145)],
            (-0.015, PV, 0),
            (0, 1, 0),
            8,
            "iron",
            "配重",
        )
    )
    return o


def node(name, parts, mat, parent=None, pivot=(0, 0, 0)):
    return dict(name=name, parts=parts, mat=mat, parent=parent, pivot=np.array(pivot, float))


def field_props():
    return [
        node("rock_large", big(), "rock_paint"),
        node("rock_medium", mid(), "rock_paint"),
        node("rock_small", small(), "rock_paint"),
        node("lantern_flower", flower(), "lantern_flower"),
        node("lantern_flower_far", far(), "lantern_flower"),
    ]


def sluice_gear():
    return [
        node("guide_plate", plate_base(), "sluice_paint"),
        node("guide_plate_turn", plate_turn(), "sluice_paint", "guide_plate"),
        node("return_lever", lever_base(), "sluice_paint"),
        node("return_lever_arm", lever_arm(), "sluice_paint", "return_lever", (0, PV, 0)),
    ]
