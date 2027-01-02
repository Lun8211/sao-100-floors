"""Build the sunken old town: bell tower, half-drowned houses, ruin platform, plank ways and what lies between them.

Axes in metres: x east, y north, z up. z = 0 is the lake, except for paving and planks, whose zero is the walking surface.
Vertex colour: red is baked shade, green a random number for each stone, tile or board, blue the share of moss.
"""
import json
import math
import struct
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "scripts"))
from floor_024_sunken_houses import chimney, eaves_house, gable_house, low_house  # noqa: E402
from floor_024_sunken_paint import REGIONS, SIZE, atlas, field  # noqa: E402
from floor_024_sunken_shapes import UP, V, Piece, heap, rng, unit  # noqa: E402

TARGET = root / "docs/demos/floor-024/sunken.glb"
lump = field(128, 128, 60)

# ---------- bell tower ----------

THICK = 1.2
TOP = [  # height of the broken edge along each wall, seen from outside from left to right
    [(0, 11.05), (1.3, 10.9), (2.2, 10.35), (3.2, 9.25), (3.74, 8.3), (3.78, 6.35), (4.5, 6.2), (5.2, 5.5), (6.2, 4.8), (7.2, 4.2), (8, 3.9)],  # east
    [(0, 3.9), (2, 3.9), (4.5, 4.5), (8, 4.3)],  # north
    [(0, 4.3), (2.5, 3.7), (4.5, 3.4), (6, 4.0), (8, 4.7)],  # west
    [(0, 4.7), (2, 5.3), (4, 5.9), (5.2, 6.5), (6.2, 7.5), (6.66, 8.7), (6.8, 10.8), (8, 11.05)]]  # south
# Openings in the east wall: middle, half width, foot, springing line, depth of the wedge stones, how many.
OPENINGS = [(2.2, .72, 6.35, 8.5, .38, 13), (3.0, .16, 3.5, 4.4, .22, 5), (5.1, .85, -9, 1.3, .42, 11)]


def subtract(a, b, lo, hi):
    """What is left of a..b without lo..hi."""
    return [(p, q) for p, q in ((a, min(b, lo)), (max(a, hi), b)) if q - p > .015] if b > lo and a < hi else [(a, b)]


def opening(c, half, foot, spring, ring, _, z0, z1):
    """Half width that a course leaves free. Above the springing line the wall ends behind the wedge stones."""
    mid = (z0 + z1) / 2
    if mid < foot:
        return 0
    return half if mid < spring else math.sqrt(max(0, (half + ring * .5) ** 2 - (mid - spring) ** 2))


def tower(size=1.):
    """`size` above one gives fewer, larger stones for phones."""
    out = Piece()
    out.ledges = []  # places on the broken edge where plants take hold: x, y, z, direction the wall faces
    z = [-1.3]
    while z[-1] < 11.6:
        z.append(z[-1] + rng.uniform(.31, .47) * size)

    def snap(v):
        return min(z, key=lambda line: abs(line - v))
    doors = [(c, half, snap(foot) if foot > -5 else foot, snap(spring), ring, count) for c, half, foot, spring, ring, count in OPENINGS]
    sides = [(V(4, -4, 0), V(0, 1, 0), V(1, 0, 0)), (V(4, 4, 0), V(-1, 0, 0), V(0, 1, 0)),
             (V(-4, 4, 0), V(0, -1, 0), V(-1, 0, 0)), (V(-4, -4, 0), V(1, 0, 0), V(0, -1, 0))]
    for k, side in enumerate(sides):
        for inner in (False, True):
            leaf(out, z, side, np.array(TOP[k]), doors if k == 0 else [], inner, size, -9 if inner or k == 0 else 1.3)
    o, d, n = sides[0]
    for c, half, foot, spring, ring, count in doors:
        for side in (-1, 1):
            start = o + d * (c + side * half) + (-n * THICK if side > 0 else 0)
            for z0, z1 in zip(z, z[1:]):
                if foot - .01 <= z0 and z1 <= spring + .01:
                    cut = rng.uniform(.45, .75)
                    for a, b in ((0, cut), (cut, THICK)):
                        out.face_stone(start, n * side, d * -side, a, b, z0, z1, .004)
            if half > .5:
                out.block(o + d * (c + side * (half + .13)) + n * .02 + UP * (spring - .17), (.42, .50, .17), bevel=.025)
        for i in range(count):
            a0, a1 = (math.pi * (i + e) / count for e in (.012, .988))
            grow = ring * rng.uniform(.94, 1.06) + (.05 if i == count // 2 and half > .5 else 0)
            out.solid([o + d * (c + r * math.cos(a)) + UP * (spring + r * math.sin(a)) + n * e for e in (-THICK - .05, .05 + rng.uniform(0, .02))
                       for a, r in ((a0, half), (a0, half + grow), (a1, half + grow), (a1, half))], .018, "stone", long=2)
    for z0, z1 in zip(z, z[1:]):  # core of the tall corner where the south wall broke away beside it
        if 7 < z0 and z1 < 11.2:
            out.block((3.05 + rng.uniform(-.03, .03), -3.05, z0), (.72, .78, z1 - z0), bevel=.03)
    # Sill of the belfry, the empty beam of the bell, and stones that fell inside.
    c, half, foot, *_ = doors[0]
    out.block(o + d * c - n * THICK / 2 + UP * (foot - .06), (THICK + .16, 2 * half + .1, .1), bevel=.02)
    beam = o + d * c - n * .55 + UP * 8.1
    out.beam(beam - d * (half + .12), beam + d * (half + .12), .2, .22, strip=.3)
    for e in (-.12, .12):
        for a, b in ((V(.125, 0, .13), V(.125, 0, -.3)), (V(-.125, 0, .13), V(-.125, 0, -.3)), (V(-.13, 0, .125), V(.13, 0, .125)), (V(.125, 0, -.3), V(0, e * .6, -.42))):
            out.beam(beam + d * e + a, beam + d * e + b, .035, .02, up=V(0, 1, .01), bevel=.004, region="iron")
    heap(out, V(-1.3, -1.6, -.5), 1.15, .75, 16)
    heap(out, V(1.9, -2.1, -.5), .7, .45, 8)
    return out


def leaf(out, z, side, line, doors, inner, size, since):
    """One face of one wall, course by course, as far down as `since`. Stones along the broken edge are whole blocks, all others only a front."""
    o, d, n = side
    if inner:
        o, d, n, lo, hi = o - n * THICK + d * 8, -d, -n, THICK, 8 - THICK
        line, doors = np.column_stack([8 - line[::-1, 0], line[::-1, 1]]), [(8 - c, *rest) for c, *rest in doors]
    else:
        lo, hi = 0, 8
    rows = []
    for r, (z0, z1) in enumerate(zip(z, z[1:])):
        marks, end = [lo], hi
        if not inner:  # long and short corner stones in turn
            marks.append(.86 if r % 2 else .5)
            end = 8 - (.5 if r % 2 else .86)
        while end - marks[-1] > (1.6 if inner else .95) * size:
            marks.append(marks[-1] + rng.choice([rng.uniform(.34, .5), rng.uniform(.48, .66), rng.uniform(.62, .92)]) * (1.9 if inner else 1) * size)
        if end - marks[-1] < .25 and len(marks) > 2:
            marks.pop()
        marks += [end] if inner else [end, 8]
        row = []
        for a, b in zip(marks, marks[1:]):
            if (z0 + z1) / 2 > np.interp((a + b) / 2, *line.T) + rng.uniform(-.12, .2) - .1 * inner:
                continue
            parts = [(a, b)]
            for door in doors:
                half = opening(*door, z0, z1)
                if half:
                    parts = [q for p in parts for q in subtract(*p, door[0] - half, door[0] + half)]
            row += parts
        rows.append(row)
    for r, row in enumerate(rows):
        z0, z1 = z[r], z[r + 1]
        foot = 0 if inner else .09 if z1 < .95 else .045 if z1 < 1.5 else 0
        if z1 < since:
            continue
        runs = []
        for a, b in row if not inner else []:
            if runs and abs(runs[-1][1] - a) < .001:
                runs[-1][1] = b
            else:
                runs.append([a, b])
        for a, b in runs:  # nothing may shine through the joints
            p = [o + d * s + UP * h - n * .06 for s, h in ((a, z0), (b, z0), (b, z1), (a, z1))]
            out.sheet(*p, "dark", out=n, shade=.5)
        for a, b in row:
            above = sum(max(0, min(b, q) - max(a, p)) for p, q in (rows[r + 1] if r + 1 < len(rows) else []))
            joined = all(s < lo + .02 or s > hi - .02 or any(abs(q[i] - s) < .02 for q in row) for s, i in ((a, 1), (b, 0)))
            around = [door for door in doors if min(abs(a - door[0]), abs(b - door[0])) < door[1] + door[4] or a < door[0] < b]
            # Next to an opening the wedge stones close the gap, only its foot needs tops.
            sill = any(abs(z1 - door[2]) < .1 for door in around)
            in_arch = around and not sill and any(z1 > door[2] and z0 < door[3] + door[1] + door[4] for door in around)
            proud = foot + rng.uniform(0, .026) + (.028 if not inner and (a < .02 or b > 7.98) else 0)
            if not in_arch and (above < (b - a) * .9 or not joined):
                deep, lift = THICK / 2 + rng.uniform(-.02, .05), rng.uniform(-.02, .02)
                p = [o + d * s + n * e for s, e in ((a, proud), (b, proud), (b, -deep), (a, -deep))]
                out.solid([q + UP * (z0 - .05) for q in p] + [q + UP * (z1 + lift + e) for q, e in zip(p, rng.uniform(-.02, .02, 4))],
                          rng.uniform(.02, .04), "stone", skip=(0,))
                if not inner and z1 < 11 and above < .12 and b - a > .4:
                    out.ledges.append([*(o + d * (a + b) / 2 + UP * (z1 + lift)), *n[:2]])
            elif not inner and .45 < b - a < .8 and z1 - z0 > .36 and rng.random() < .07 * (size == 1):  # mended with two flat ones
                half = z0 + (z1 - z0) * rng.uniform(.4, .6)
                out.face_stone(o, d, n, a, b, z0, half, proud)
                out.face_stone(o, d, n, a, b, half, z1, proud + rng.uniform(-.015, .01))
            else:
                out.face_stone(o, d, n, a, b, z0, z1, proud - (.03 if not inner and rng.random() < .05 else 0))
    if not inner:  # fills the corner between the two leaves
        high = max(zz for zz, row in zip(z[1:], rows) if row and row[0][0] < .02)
        out.block(o + d * .85 - n * .85 + UP * (high - .5), (.75, .75, .42), tone=.4, jitter=.04)


# ---------- platform ----------

MIDDLES = [(-4, -9), (7, -9), (-4, 3), (7, 3)]  # of the four quarters that the game draws on their own
# Bands from south to north, each with the stretches that are paved. The edge stones belong to the bank.
BANDS = [(-12.5, -7.5, [(-10.5, 10.5)]), (-7.5, -4, [(-10.5, 4.5)]), (-4, -3.5, [(-10.5, -4), (4, 4.5)]), (-3.5, 3.5, [(-10.5, -4)]),
         (3.5, 4, [(-10.5, -4), (4, 4.5)]), (4, 5.5, [(-10.5, 4.5)]), (5.5, 10.5, [(-10.5, 10.5)])]
MENDED = (-5.05, -2.95, 4.95, 7.05)  # boards lie here


def paver(out, ring, sunk=0., tip=.006):
    """One worn slab with any four corners, counter-clockwise."""
    ring = [np.array(p, float) for p in ring]
    middle, size = sum(ring) / 4, np.ptp(ring, 0)
    win, tone = out.window("stone", *(size + .16)), rng.random()
    tops = rng.uniform(-tip, tip, 4) - sunk - rng.uniform(0, .014)
    inner = [p + (middle - p) / np.linalg.norm(middle - p) * rng.uniform(.015, .04) for p in ring]
    points = [V(*p, -.075) for p in ring] + [V(*p, h) for p, h in zip(inner, tops)]
    out.add(points, [V(*(p - middle) * .8, .5) for p in ring] + [V(*(p - middle) * .18, 1) for p in inner],
            [win(*(p - middle + e * (p - middle) / np.linalg.norm(p - middle) + size / 2 + .08)) for e, part in ((.07, ring), (0, inner)) for p in part], [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
            tone, [.8] * 4 + [0] * 4, [.75] * 4 + [1] * 4)


def paving():
    """The platform: rows of unequal slabs on earth, some split, cracked, sunk or gone. One piece for each quarter."""
    out = [Piece() for _ in MIDDLES]
    wave, gap = rng.uniform(0, 6, 99), .012
    line = 0

    def put(ring, *more):
        u, v = np.mean(ring, 0)
        if MENDED[0] < u < MENDED[1] and MENDED[2] < v < MENDED[3] or rng.random() < .006:
            return
        q = int(u > 3) + 2 * int(v > -5)
        paver(out[q], [(x - MIDDLES[q][0], y - MIDDLES[q][1]) for x, y in ring], *more)
    for v0, v1, runs in BANDS:
        for u0, u1 in runs:
            parts = math.ceil((u1 - u0) / 1.9)
            for i in range(parts):
                a, b = (u0 + (u1 - u0) * (i + e) / parts for e in (0, 1))
                for k in range(tall := math.ceil((v1 - v0) / 1.9)):
                    c, d = (v0 + (v1 - v0) * (k + e) / tall for e in (0, 1))
                    q = int((a + b) / 2 > 3) + 2 * int((c + d) / 2 > -5)
                    x, y = MIDDLES[q]
                    out[q].sheet(*[V(s - x, t - y, -.056) for s, t in ((a, c), (b, c), (b, d), (a, d))], "silt", out=UP, moss=.6, shade=.8)
        rows = [v0]
        while v1 - rows[-1] > .95:
            rows.append(rows[-1] + min(rng.uniform(.42, .98), (v1 - rows[-1]) / 2 + .1))
        rows.append(v1)
        for c, d in zip(rows, rows[1:]):
            line += 1

            def edge(u, v, k):
                return (u, v + (0 if v in (v0, v1) else .055 * math.sin(u * 1.3 + wave[k]) + .035 * math.sin(u * 3.1 + wave[-k])))
            for u0, u1 in runs:
                marks = [u0]
                while u1 - marks[-1] > 1.5:
                    marks.append(marks[-1] + rng.choice([rng.uniform(.4, .7), rng.uniform(.7, 1.05), rng.uniform(1.05, 1.45)]))
                skew = [0, *rng.uniform(-.06, .06, len(marks) - 1), 0]
                marks.append(u1)
                for (a, la), (b, lb) in zip(zip(marks, skew), zip(marks[1:], skew[1:])):
                    low = [edge(a - la + gap, c + gap, line), edge(b - lb - gap, c + gap, line)]
                    high = [edge(b + lb - gap, d - gap, line + 1), edge(a + la + gap, d - gap, line + 1)]
                    ring, fate = [*low, *high], rng.random()

                    def between(i, j, t):
                        return tuple((1 - t) * np.array(ring[i]) + t * np.array(ring[j]))
                    if fate < .13 and b - a > .6:  # cracked across, both halves a little out of level
                        s, t = rng.uniform(.3, .7, 2)
                        put([ring[0], between(0, 1, s), between(3, 2, t), ring[3]], rng.uniform(0, .02), .012)
                        put([between(0, 1, s + .02), ring[1], ring[2], between(3, 2, t + .02)], rng.uniform(0, .02), .012)
                    elif fate < .25 and d - c > .6:  # two thin ones in place of a wide one
                        s = rng.uniform(.38, .62)
                        put([ring[0], ring[1], between(1, 2, s), between(0, 3, s)])
                        put([between(0, 3, s + .03), between(1, 2, s + .03), ring[2], ring[3]])
                    else:
                        put(ring, *((.028, .014) if fate > .93 else ()))
    return out


def bank_wall(kind):
    """Two metres of the platform's edge. The wall faces -y, its top is the walking level."""
    out = Piece()
    o, d, n = V(-1, 0, 0), V(1, 0, 0), V(0, -1, 0)
    z = [-2.6, -1.5, -1.06, -.62, -.2]
    for r, (a, b) in enumerate(zip(z, z[1:])):
        marks = [0, *np.cumsum(rng.uniform(.5, .8, 2)) * (1 if (r + kind) % 2 else .75), 2]
        for p, q in zip(marks, marks[1:]):
            out.face_stone(o, d, n, p, q, a, b, rng.uniform(0, .04) + (.05 if r < 2 else 0))
    cut = rng.uniform(.8, 1.2)
    for p, q in ((0, cut), (cut, 2)):
        ring = [(p - .992, -.09 - rng.uniform(0, .03)), (q - 1.008, -.09 - rng.uniform(0, .03)), (q - 1.008, .5), (p - .992, .5)]
        out.solid([V(x, y, -.2) for x, y in ring] + [V(x, y, rng.uniform(0, .035)) for x, y in ring], .035, "stone", long=0, skip=(0,))
    return out


def steps():
    """Ten steps down, 3.2 m wide. They start at the origin on the walking level and go towards +y."""
    out = Piece()
    rise, going = 1.75 / 10, .34
    for k in range(10):
        marks = [-1.6, rng.uniform(-.9, -.3), rng.uniform(.3, .9), 1.6]
        for a, b in zip(marks, marks[1:]):
            top = -rise * (k + 1) + rng.uniform(-.012, .006)
            out.block(((a + b) / 2, going * (k + .5) + .03, top - .55), (b - a - .008, going + .07, .55), bevel=.022, jitter=.006, skip=(0,))
    for s in (-1, 1):
        for a, b, z in ((0, 1.2, -.35), (1.2, 2.4, -.95), (2.4, 3.4, -1.5)):
            out.block((s * 1.74, (a + b) / 2, z - 1.0), (.3, b - a - .01, 1.0), jitter=.012)
    return out


# ---------- plank ways ----------

def plank(kind):
    """One board across the way, one metre long until it is placed."""
    out = Piece()
    out.strap((-.5, 0, -.022), (.5, 0, -.022), [.174, .184, .165][kind], .05, UP, True, strip=[.05, .3, .55][kind])
    return out


def post(tall):
    """Square post with worn edges. Below the planks nobody sees its ends."""
    out = Piece()
    r, c = .095, .07
    ring = [(c, -r), (r, -c), (r, c), (c, r), (-c, r), (-r, c), (-r, -c), (-c, -r)]
    levels = [(-4, 1), (tall - .03, 1)] + ([(tall, .74)] if tall > .5 else [])
    win = out.window("wood", 4 + tall, .24, strip=.3)
    points, normals, uvs = [], [], []
    for z, grow in levels:
        for k in range(9):
            x, y = ring[k % 8]
            points.append(V(x * grow, y * grow, z))
            normals.append(V(x, y, .0 if grow == 1 else .1))
            uvs.append(win(min(z + 4, 4 + tall), abs((k / 2) % 2 - 1) * .22))
    faces = [(9 * j + k, 9 * j + k + 1, 9 * j + k + 10, 9 * j + k + 9) for j in range(len(levels) - 1) for k in range(8)]
    out.add(points, normals, uvs, faces, rng.random())
    if tall > .5:
        cap = out.window("wood", .2, .2, strip=.6)
        out.add(points[-9:-1], [UP] * 8, [cap(p[0] + .1, p[1] + .1) for p in points[-9:-1]], [tuple(range(8))], rng.random())
    return out


def timber(a, b, w, h, ends=True):
    """Timber under a way. Its upper side is never seen, nor are the ends of a brace: one sits on the pile under water, the other under the joist."""
    out = Piece()
    side = unit(np.cross(UP, V(*b) - V(*a)))
    out.strap(a, b, w, h, np.cross(side, V(*b) - V(*a)), ends)
    return out


def rope_span():
    """Rope from the origin to x = 2 with its own weight, at the height of the rail. Five lengths keep the sag round."""
    out = Piece()
    out.tube([(t * 2, 0, .86 - .23 * (1 - (2 * t - 1) ** 2)) for t in np.linspace(0, 1, 6)], .021, sides=4)
    return out


def knot():
    """Turns of rope around a post, as one bulging band."""
    out = Piece()
    x, y, w, h, _ = REGIONS["rope"]
    points, normals, uvs = [], [], []
    for z, r in ((.795, .112), (.8625, .147), (.93, .112)):
        for k in range(9):
            a = (k + .5) * math.pi / 4
            points.append(V(r * math.cos(a), r * math.sin(a), z + .012 * math.sin(a)))
            normals.append(V(math.cos(a), math.sin(a), (z - .86) * 14))
            uvs.append(((x + 3 + k * 30) / SIZE, (y + 2 + (z - .795) / .135 * (h - 4)) / SIZE))
    out.add(points, normals, uvs, [(9 * j + k, 9 * j + k + 1, 9 * j + k + 10, 9 * j + k + 9) for j in range(2) for k in range(8)], .6)
    return out


# ---------- loose things ----------

def bell():
    """Bronze bell 1.5 m across, mouth down, with its crown and a hanging clapper."""
    out = Piece()
    outside = [(.75, 0), (.768, .04), (.745, .10), (.705, .16), (.712, .185), (.69, .21), (.62, .34), (.555, .58), (.52, .80), (.53, .82), (.53, .85), (.505, .87), (.50, .95), (.46, 1.06), (.36, 1.15), (.20, 1.19), (0, 1.20)]
    inside = [(0, 1.12), (.40, 1.0), (.46, .8), (.52, .5), (.60, .25), (.66, .06), (.75, 0)]
    x, y, w, h, _ = REGIONS["bronze"]
    around = 32
    for profile, shade in ((outside, 1), (inside, .45)):
        points, normals, uvs, run = [], [], [], 0
        for i, (r, z) in enumerate(profile):
            run += math.dist(profile[i], profile[i - 1]) if i else 0
            a, b = profile[max(0, i - 1)], profile[min(len(profile) - 1, i + 1)]
            for k in range(around + 1):
                t = 2 * math.pi * k / around
                away = V(math.cos(t), math.sin(t), 0)
                points.append(away * r + UP * z)
                normals.append(away * (b[1] - a[1]) - UP * (b[0] - a[0]))
                uvs.append(((x + 4 + (w - 8) * abs((k / around * 4) % 2 - 1)) / SIZE, (y + 4 + min(h - 8, run * 118)) / SIZE))
        row = around + 1
        out.add(points, normals, uvs, [(j * row + k, j * row + k + 1, (j + 1) * row + k + 1, (j + 1) * row + k)
                                       for j in range(len(profile) - 1) for k in range(around)], .5, 0, shade)
    for a in (0, math.pi / 2):
        c = V(math.cos(a), math.sin(a), 0)
        out.tube([c * (.19 * math.cos(t)) + UP * (1.16 + .30 * math.sin(t)) for t in np.linspace(0, math.pi, 8)], .055, "bronze", 8)
    out.tube([(0, 0, 1.1), (.03, .05, .22)], .035, "iron")
    out.block((.03, .05, 0), (.17, .17, .24), .3, .07, "iron")
    return out


def rubble(radius, height, count, brick):
    out = Piece()
    heap(out, V(0, 0, 0), radius, height, count, brick)
    return out


def slabs():
    """Three flat stones that broke off the street and slid into the silt."""
    out = Piece()
    for x, y in ((-.55, .1), (.12, -.22), (.5, .25)):
        w, d, t = rng.uniform(.15, .27), rng.uniform(.11, .19), rng.uniform(0, 3)
        ring = [V(s * w * rng.uniform(.8, 1.1), e * d * rng.uniform(.8, 1.1), 0) for s, e in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        ring = [V(x + p[0] * math.cos(t) - p[1] * math.sin(t), y + p[0] * math.sin(t) + p[1] * math.cos(t), 0) for p in ring]
        lean, middle, win = rng.uniform(-.28, .28, 2), V(x, y, 0), out.window("stone", .7, .5)
        top = [p + (middle - p) * .12 + UP * (.05 + np.dot(p - middle, (*lean, 0))) for p in ring]
        points = [p * 1.06 - middle * .06 - UP * .12 for p in ring] + top
        out.add(points, [p - middle + UP * .05 for p in ring] + [UP + (p - middle) * .5 for p in ring], [win(p[0] - x + .35 - 2 * min(0, p[2]), p[1] - y + .25 - min(0, p[2])) for p in points],
                [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], rng.uniform(.1, .5), .5, [.3] * 4 + [.7] * 4)
    return out


def weed():
    """A curtain of water weed one metre wide that hangs from the origin, bent off the wall."""
    out = Piece()
    x, y, w, h, _ = REGIONS["weed"]
    for turn, long, gap, off, across in ((0, 1.55, .05, 0, 3), (.16, 1.15, .11, .12, 2)):
        points, uvs = [], []
        for t in (0, .4, 1):
            for s in np.linspace(0, 1, across + 1):
                bow = .05 * math.sin(s * 7 + turn * 9) * t + gap * (1 - 1.6 * (1 - t) ** 3)
                points.append(V((s - .5) * (.62 + .38 * min(1, t * 2)) + off * t, -bow - turn * (s - .5) * t, -long * t + .16 * math.sin(math.pi * s) * (1 - t)))
                uvs.append(((x + 2 + (w - 4) * s) / SIZE, (y + h - 3 - (h - 5) * t) / SIZE))
        row = across + 1
        out.add(points, [V(0, -1, .35)] * len(points), uvs, [(row * j + i, row * j + row + i, row * j + row + 1 + i, row * j + 1 + i) for j in (0, 1) for i in range(across)], rng.random())
    return out


def sprig():
    out = Piece()
    x, y, w, h, _ = REGIONS["spray"]
    for k in range(3):
        d = V(math.cos(k * math.pi / 3), math.sin(k * math.pi / 3), 0)
        u = x + (k % 2) * w / 2 + 3
        out.add([d * -.34, d * .34, d * .34 + UP * .62, d * -.34 + UP * .62], [UP - V(0, .4, 0)] * 4,
                [((u + (w / 2 - 6) * s) / SIZE, (y + 2 + (h - 5) * t) / SIZE) for s, t in ((0, 0), (1, 0), (1, 1), (0, 1))], [(0, 1, 2, 3)], rng.random())
    return out


PLATFORM = paving()
PIECES = {
    "Tower": tower, "Tower-far": lambda: tower(1.4), "HouseA": lambda: gable_house(False), "HouseB": lambda: eaves_house(False),
    "HouseA-far": lambda: gable_house(True), "HouseB-far": lambda: eaves_house(True), "HouseC-far": low_house, "Chimney": lambda: chimney(False), "Chimney-far": lambda: chimney(True),
    **{f"Paving{i}": lambda i=i: PLATFORM[i] for i in range(4)},
    "Bank0": lambda: bank_wall(0), "Bank1": lambda: bank_wall(1), "Bank2": lambda: bank_wall(2), "Steps": steps,
    "Plank0": lambda: plank(0), "Plank1": lambda: plank(1), "Plank2": lambda: plank(2), "Post": lambda: post(1.05), "Pile": lambda: post(-.06),
    "Joist": lambda: timber((0, 0, -.16), (1, 0, -.16), .12, .2), "Brace": lambda: timber((0, 0, -1.15), (.86, 0, -.2), .1, .11, ends=False),
    "Rope": rope_span, "Knot": knot, "Bell": bell, "Rubble0": lambda: rubble(1.15, .75, 30, .35), "Rubble1": lambda: rubble(.8, .4, 14, .5),
    "Slabs": slabs, "Weed": weed, "Sprig": sprig}
LEAVES = ("Weed", "Sprig")


# ---------- baking and export ----------

def bake(piece, name):
    """Shade from rays into the half space, and moss where it is open to the sky or where the joints stay wet."""
    tree = BVHTree.FromPolygons([Vector(v) for v in piece.verts], piece.faces)
    ways = []
    for i in range(20):
        z, a = 1 - (i + .5) / 20 * .92, i * 2.39996
        ways.append(Vector((math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), z)))
    reach = .35 if name[:4] in ("Plan", "Pavi", "Rope", "Knot", "Slab") else 1.1
    if name[:5] == "Tower":  # light has to find its way in through the door and the open top
        reach = 5
    colors = []
    for (x, y, z), n, tone, moss, own in zip(piece.verts, piece.normals, piece.tone, piece.moss, piece.shade):
        normal = Vector(n)
        turn = Vector((0, 0, 1)).rotation_difference(normal)
        start = Vector((x, y, z)) + normal * .012
        free = sum(min(1, (tree.ray_cast(start, turn @ way, reach)[3] or reach) / reach) for way in ways) / len(ways)
        patch, deep = lump[int(x * 9 + z * 5) % 128, int(y * 9 + z * 7) % 128], lump[int(z * 9 + x * 5) % 128, int(y * 9 + x * 7) % 128]
        if name[:4] in ("Towe", "Bank", "Step"):  # moss runs down the old walls in streaks
            moss = max(moss, np.clip(lump[int((x - y) * 13) % 128, int(z * 3 + x) % 128] * 3.2 - 1.75, 0, .9))
        wet = np.clip((n[2] - .25) * 1.5, 0, 1) * np.clip(patch * 2.4 - .7, 0, 1) + .55 * (1 - free) * np.clip(deep * 1.8 - .5, 0, 1)
        colors.append((own * (.22 + .78 * free ** 1.1), tone, min(1, max(moss, wet)), 1))
    return colors


def image(name, pixels, data, scale=1):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=pixels.shape[2] == 4)
    if data:
        img.colorspace_settings.name = "Non-Color"
    full = np.ones((SIZE, SIZE, 4), np.float32)
    full[:, :, :pixels.shape[2]] = pixels
    img.pixels.foreach_set(full.ravel())
    img.update()
    if scale > 1:
        img.scale(SIZE // scale, SIZE // scale)
    img.pack()
    return img


def materials():
    color, normal, rough, metal, alpha, rise = atlas()
    images = [image("Sunken color", np.dstack([color, alpha]), False), image("Sunken normal", normal * .5 + .5, True, 2),
              image("Sunken surface", np.stack([rise, rough, metal], 2), True, 4)]
    made = []
    for name in ("Sunken", "Sunken leaves"):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        tree, shader = mat.node_tree, mat.node_tree.nodes["Principled BSDF"]
        nodes = []
        for img in images:
            node = tree.nodes.new("ShaderNodeTexImage")
            node.image = img
            nodes.append(node.outputs)
        tree.links.new(nodes[0]["Color"], shader.inputs["Base Color"])
        bump, split = tree.nodes.new("ShaderNodeNormalMap"), tree.nodes.new("ShaderNodeSeparateColor")
        tree.links.new(nodes[1][0], bump.inputs["Color"])
        tree.links.new(bump.outputs[0], shader.inputs["Normal"])
        tree.links.new(nodes[2][0], split.inputs[0])
        tree.links.new(split.outputs["Green"], shader.inputs["Roughness"])
        tree.links.new(split.outputs["Blue"], shader.inputs["Metallic"])
        if made:
            clip = tree.nodes.new("ShaderNodeMath")
            clip.operation = "GREATER_THAN"
            clip.inputs[1].default_value = .5
            tree.links.new(nodes[0]["Alpha"], clip.inputs[0])
            tree.links.new(clip.outputs[0], shader.inputs["Alpha"])
        else:
            mat.use_backface_culling = True
        made.append(mat)
    return made


def shrink(path, extras, ledges):
    """Store positions, normals, texture coordinates and colours as small integers (KHR_mesh_quantization)."""
    data = path.read_bytes()
    size = struct.unpack_from("<I", data, 12)[0]
    doc, blob = json.loads(data[20:20 + size]), data[28 + size:]
    kinds = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}
    wide = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
    views, accessors, parts = [], [], []

    def read(i):
        a = doc["accessors"][i]
        start = doc["bufferViews"][a["bufferView"]].get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(blob, kinds[a["componentType"]], a["count"] * wide[a["type"]], start).reshape(a["count"], -1)

    def store(raw, **view):
        raw += b"\0" * (-len(raw) % 4)
        views.append({"buffer": 0, "byteOffset": sum(map(len, parts)), "byteLength": len(raw), **view})
        parts.append(raw)
        return len(views) - 1

    def accessor(values, kind, code, stride=None, target=34962, **more):
        if stride:
            values = np.pad(values, ((0, 0), (0, stride // values.itemsize - values.shape[1])))
        view = store(values.tobytes(), target=target, **({"byteStride": stride} if stride else {}))
        accessors.append({"bufferView": view, "componentType": code, "count": len(values), "type": kind, **more})
        return len(accessors) - 1
    for node in doc["nodes"]:
        prim, = doc["meshes"][node["mesh"]]["primitives"]
        a = prim["attributes"]
        p = read(a["POSITION"])
        low, high = p.min(0), p.max(0)
        middle, half = (low + high) / 2, float((high - low).max() / 2)
        q = np.round((p - middle) / half * 32767).astype(np.int16)
        color = read(a["COLOR_0"])
        color = np.round(color * {1: 1, 2: 1 / 257, 4: 255}[color.itemsize]).astype(np.uint8)
        color = np.hstack([color[:, :3], np.full((len(color), 1), 255, np.uint8)])
        prim["attributes"] = {
            "POSITION": accessor(q, "VEC3", 5122, 8, normalized=True, min=(q.min(0) / 32767).tolist(), max=(q.max(0) / 32767).tolist()),
            "NORMAL": accessor(np.round(read(a["NORMAL"]) * 127).astype(np.int8), "VEC3", 5120, 4, normalized=True),
            "TEXCOORD_0": accessor(np.round(np.clip(read(a["TEXCOORD_0"]), 0, 1) * 65535).astype(np.uint16), "VEC2", 5123, normalized=True),
            "COLOR_0": accessor(color, "VEC4", 5121, normalized=True)}
        prim["indices"] = accessor(read(prim["indices"]).ravel().astype(np.uint16), "SCALAR", 5123, target=34963)
        assert len(p) < 65536, node["name"]
        node.update(translation=middle.tolist(), scale=[half] * 3)
        if node["name"] in ledges:
            node["extras"] = {"ledges": ledges[node["name"]]}
    for img in doc.get("images", []):
        view = doc["bufferViews"][img["bufferView"]]
        start = view.get("byteOffset", 0)
        img["bufferView"] = store(blob[start:start + view["byteLength"]])
        print("IMAGE", img["name"], view["byteLength"])
    body = b"".join(parts)
    doc.update(bufferViews=views, accessors=accessors, buffers=[{"byteLength": len(body)}])
    for key in ("extensionsUsed", "extensionsRequired"):
        doc[key] = sorted({*doc.get(key, []), "KHR_mesh_quantization"})
    for mat in doc["materials"]:
        mat["extras"] = extras
    head = json.dumps(doc, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(body)) + struct.pack("<I4s", len(head), b"JSON") + head
                     + struct.pack("<I4s", len(body), b"BIN\0") + body)


if __name__ == "__main__":
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    solid, leaves = materials()
    ledges = {}
    for name, make in PIECES.items():
        piece = make()
        if name[:5] == "Tower":
            ledges[name] = [[round(float(v), 3) for v in spot] for spot in piece.ledges]
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(piece.verts, [], piece.faces)
        loops = np.array([i for f in piece.faces for i in f])
        mesh.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(piece.uvs, np.float32)[loops].ravel())
        layer = mesh.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        layer.data.foreach_set("color", np.array(bake(piece, name), np.float32).ravel())
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        mesh.normals_split_custom_set_from_vertices(piece.normals)
        mesh.materials.append(leaves if name in LEAVES else solid)
        bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, mesh))
        print("PIECE", name, sum(len(f) - 2 for f in piece.faces), "triangles", len(piece.verts), "points", flush=True)
    bpy.ops.export_scene.gltf(filepath=str(TARGET), export_format="GLB", export_image_format="WEBP", export_image_quality=66,
                              export_yup=True, export_animations=False, export_vertex_color="ACTIVE", export_normals=True)
    before = TARGET.stat().st_size
    shrink(TARGET, {"regions": {k: [x / SIZE, 1 - (y + h) / SIZE, w / SIZE, h / SIZE] for k in ("cobble", "silt", "tile", "roof", "stone") for x, y, w, h, _ in [REGIONS[k]]}}, ledges)
    print("BYTES", before, "->", TARGET.stat().st_size)
    assert TARGET.stat().st_size <= 3_000_000
