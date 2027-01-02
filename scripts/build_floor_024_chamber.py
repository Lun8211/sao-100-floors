"""Build the lock chamber of the floor guardian: the round fighting floor, basins, platforms and stairs, the walls with their
high windows and the great gate, the hall in front, railings, bells, drift logs and torches.

Axes in metres from the middle of the chamber: x east, y north, z up, heights as in the game (the floor is at +5.2).
Pieces that the game places or moves on their own (rails, bells, frames, logs, piles, torches) have their origin where
they are set down; a bell's origin is the pivot of its yoke. Vertex colour as in the sunken town: red baked shade, green a
random number for each stone or board, blue moss. The textures are the sunken town's, made by our own code.
Rebuild: blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_chamber.py
With `-- far` it writes chamber_far.glb instead: the pieces of FAR without worn edges, for 18 m and more, no pictures. After either,
scripts/floor_024_chamber_seen.py takes out what nobody can see.
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "scripts"))
from build_floor_024_sunken import bake, image, shrink  # noqa: E402
from floor_024_sunken_paint import REGIONS, SIZE, atlas  # noqa: E402
from floor_024_sunken_shapes import UP, V, Piece, rng, unit  # noqa: E402

TARGET = root / "docs/demos/floor-024/chamber.glb"
FLOOR, TOP, BED = 5.2, 6.8, 3.6
HIGH, HALL_HIGH = 20., 14.2


# ---------- floor ----------

def ring_floor():
    """The round floor in rings of stones round a carved middle, with the two walkways. Drains lie in the ring at 9 m."""
    out = Piece()
    edges = [0, 1.6, 2.6, *np.arange(3.8, 18.01, 1.2)]
    for r0, r1 in zip(edges, edges[1:]):
        count = 1 if r0 == 0 else max(8, round(2 * math.pi * (r0 + r1) / 2 / 1.5))
        start = rng.uniform(0, 1)
        for k in range(count):
            a0, a1 = (2 * math.pi * (k + start + e) / count for e in (0, 1))
            if count == 1:
                ring = [V(1.6 * math.cos(t), 1.6 * math.sin(t), FLOOR) for t in np.linspace(0, 2 * math.pi, 17)[:-1]]
                out.sheet(ring[0], ring[4], ring[8], ring[12], "stone", tone=.3)
                continue
            mid = ((r0 + r1) / 2 * math.cos((a0 + a1) / 2), (r0 + r1) / 2 * math.sin((a0 + a1) / 2))
            if min(math.dist(mid, p) for p in DRAINS) < 1.1:
                continue
            tone = rng.uniform(.2, .8)
            sink = rng.uniform(-.012, .004)
            pts = [V(r * math.cos(a), r * math.sin(a), FLOOR + sink) for r, a in ((r0 + .012, a0 + .004), (r0 + .012, a1 - .004), (r1 - .012, a1 - .004), (r1 - .012, a0 + .004))]
            out.sheet(pts[0], pts[1], pts[2], pts[3], "cobble" if r0 < 3 else "stone", nx=2 if r1 > 10 else 1, tone=tone, out=UP, moss=.15 * rng.random())
            for p, q in ((pts[0], pts[1]), (pts[2], pts[3])):  # the joint shows as a short drop
                out.sheet(p, q, q - UP * .05, p - UP * .05, "stone", tone=tone, shade=.35)
    for s in (-1, 1):  # walkways to the north and south stairs
        for v0 in np.arange(16.6, 20.8, 1.05):
            for u0 in np.arange(-6, 6, 1.5):
                if math.hypot(u0 + .75, v0) < 18:
                    continue
                tone = rng.uniform(.2, .8)
                c = [V(u, s * v, FLOOR + rng.uniform(-.01, .004)) for u, v in ((u0 + .01, v0 + .01), (u0 + 1.49, v0 + .01), (u0 + 1.49, min(20.8, v0 + 1.04)), (u0 + .01, min(20.8, v0 + 1.04)))]
                out.sheet(*(c if s > 0 else c[::-1]), "stone", tone=tone, out=UP)
    for p in DRAINS:
        drain(out, p)
    return out


DRAINS = [(9 * math.cos(a), 9 * math.sin(a)) for a in (math.pi / 4, 3 * math.pi / 4, 5 * math.pi / 4, 7 * math.pi / 4)]


def drain(out, at):
    """Square iron grate in a stone frame, set into the floor at `at`."""
    at = V(*at, 0)
    for k in range(4):
        t = k * math.pi / 2
        d, n = V(math.cos(t), math.sin(t), 0), V(-math.sin(t), math.cos(t), 0)
        out.block(at + d * .55 + V(0, 0, FLOOR - .2), (.3, 1.4, .2), turn=t, bevel=.02, jitter=.004)
    out.sheet(at + V(-.4, -.4, FLOOR - .25), at + V(.4, -.4, FLOOR - .25), at + V(.4, .4, FLOOR - .25), at + V(-.4, .4, FLOOR - .25), "silt", out=UP, shade=.2)
    for i in range(7):
        x = -.36 + i * .12
        out.tube([at + V(x, -.4, FLOOR - .04), at + V(x, .4, FLOOR - .04)], .022, "iron", 4)


# ---------- walls ----------

def stone_rows(out, o, d, n, width, z0, z1, rows):
    """Squared stones over a width, rows of unequal length."""
    zs = np.linspace(z0, z1, rows + 1)
    for r, (a, b) in enumerate(zip(zs, zs[1:])):
        marks, s = [0.], rng.uniform(.2, .9)
        while s < width - .3:
            marks.append(s)
            s += rng.uniform(.75, 1.25)
        marks.append(width)
        for p, q in zip(marks, marks[1:]):
            out.face_stone(o, d, n, p, q, a, b, rng.uniform(0, .03))


def voussoirs(out, o, d, n, middle, half, spring, region="stone", count=5):
    """Wedge stones round a half circle, standing 10 cm proud of the face."""
    for k in range(count):
        t0, t1 = math.pi * k / count, math.pi * (k + 1) / count
        inner = [o + d * (middle + half * math.cos(t)) + UP * (spring + half * math.sin(t)) for t in (t0, t1)]
        outer = [o + d * (middle + (half + .38) * math.cos(t)) + UP * (spring + (half + .38) * math.sin(t)) for t in (t0, t1)]
        ring = [inner[0], inner[1], outer[1], outer[0]]
        out.solid([p - n * .02 for p in ring] + [p + n * .1 for p in ring], .02, region, skip=(0,))


def arch(out, o, d, n, middle, half, spring, region="stone", depth=.9):
    """Wedge stones round a half circle, with a dark reveal behind the opening."""
    voussoirs(out, o, d, n, middle, half, spring, region)
    for s in (-1, 1):  # jambs: reveal sides
        x = middle + s * half
        side = [o + d * x + UP * (spring - 6), o + d * x + UP * spring, o + d * x + UP * spring - n * depth, o + d * x + UP * (spring - 6) - n * depth]
        out.sheet(*(side if s > 0 else side[::-1]), "stone", shade=.5)


def wall_bay(width, z0, z1, gates, windows, gate_top, window_top, fine=True):
    """One stretch of wall facing -y (into the room from the north), its foot at z0. Lower arched openings with grates at
    the water, high arched windows. The flat ashlar between is a textured sheet; only what stands out is modelled."""
    out = Piece()
    o, d, n = V(-width / 2, 0, 0), V(1, 0, 0), V(0, -1, 0)
    if fine:
        stone_rows(out, o, d, n, width, z0, FLOOR + 1.1, 2)  # the wet foot, close to the eye
    else:
        out.sheet(o + UP * z0, o + d * width + UP * z0, o + d * width + UP * (FLOOR + 1.1), o + UP * (FLOOR + 1.1), "stone", nx=4, out=n, moss=.5)
    holes = [(g[0], g[1], *(g[2:] or (z0 + .2, gate_top)), len(g) > 2) for g in gates] + [(m, h, window_top - TALL, window_top, False) for m, h in windows]
    # Ashlar sheets in vertical strips round the openings.
    xs = sorted({0., width, *[m - h - .4 for m, h, *_ in holes], *[m + h + .4 for m, h, *_ in holes]})
    for a, b in zip(xs, xs[1:]):
        inside = [hole for hole in holes if hole[0] - hole[1] - .41 < (a + b) / 2 < hole[0] + hole[1] + .41]
        spans, last = [], FLOOR + 1.1
        for m, h, foot, spring, _ in sorted(inside, key=lambda k: k[2]):
            if foot > last:
                spans.append((last, max(last, foot)))
            last = max(last, spring + h + .4)
        spans.append((last, z1))
        for lo, hi in spans:
            if hi - lo > .05:
                out.sheet(o + d * a + UP * lo, o + d * b + UP * lo, o + d * b + UP * hi, o + d * a + UP * hi, "stone", nx=1, ny=max(1, round((hi - lo) / 4)), out=n, moss=.25 if lo < 9 else 0)
    for m, h, foot, spring, door in holes:
        if not fine:  # a square opening: stone beside it and above it, the sky behind
            for a, b, lo in ((m - h - .4, m - h, foot), (m + h, m + h + .4, foot), (m - h, m + h, spring + h)):
                out.sheet(o + d * a + UP * lo, o + d * b + UP * lo, o + d * b + UP * (spring + h + .4), o + d * a + UP * (spring + h + .4), "stone", out=n)
            continue
        arch(out, o, d, n, m, h, spring)
        for s in (-1, 1):  # spandrels: the ashlar between the arch and the square round it, a fan from the corner
            corner = o + d * (m + s * (h + .4)) + UP * (spring + h + .4)
            chain = [o + d * (m + s * (h + .4)) + UP * spring]
            chain += [o + d * (m + s * h * math.cos(t)) + UP * (spring + h * math.sin(t)) for t in np.linspace(0, math.pi / 2, 4)]
            chain.append(o + d * m + UP * (spring + h + .4))
            for p, q in zip(chain, chain[1:]):
                if np.dot(np.cross(q - p, corner - p), n) < 0:
                    p, q = q, p
                out.sheet(p, q, q, corner, "stone", out=n)
        for a, b in ((m - h - .4, m - h), (m + h, m + h + .4)):  # beside the opening, from its foot to where the arch springs
            lo = max(foot, FLOOR + 1.1)
            out.sheet(o + d * a + UP * lo, o + d * b + UP * lo, o + d * b + UP * spring, o + d * a + UP * spring, "stone", out=n)
        top = o + d * (m - h - .4) + UP * (spring + h + .4)
        out.sheet(top, top + d * (2 * h + .8), top + d * (2 * h + .8) + UP * .001, top + UP * .001, "stone", out=n)
        if door:  # the door to the hall stays open
            continue
        back = -n * .9
        wide = h + .45  # wider than the opening, so that no gap round the arch shows the sky
        out.sheet(o + d * (m - wide) + UP * foot + back, o + d * (m + wide) + UP * foot + back, o + d * (m + wide) + UP * (spring + wide) + back, o + d * (m - wide) + UP * (spring + wide) + back, "dark", out=n, shade=.08)
        bars = 6 if spring - foot > 3 else 4
        for i in range(1, bars):
            x = m - h + 2 * h * i / bars
            rise = spring + h * math.sqrt(max(0, 1 - ((x - m) / h) ** 2))
            out.tube([o + d * x + UP * foot - n * .25, o + d * x + UP * rise - n * .25], .025, "iron", 4)
        for z in np.arange(foot + 1.2, spring + h * .7, 1.6):
            reach = h if z < spring else h * math.sqrt(max(0, 1 - ((z - spring) / h) ** 2))
            out.tube([o + d * (m - reach) + UP * z - n * .25, o + d * (m + reach) + UP * z - n * .25], .025, "iron", 4)
    for x in (0, width):  # pilasters between bays
        out.block(o + d * x + n * .2 + UP * z0, (.9, .5, z1 - z0), bevel=.04, moss=.2)
    out.block(o + d * (width / 2) + n * .18 + UP * (window_top - TALL - .9), (width, .45, .35), bevel=.03)  # string course
    return out


def glow(width, windows, window_top):
    """The sky behind the high windows in the openings' own arched shape, drawn bright by the game."""
    out = Piece()
    for m, h in windows:
        x, z0 = m - width / 2, window_top - TALL
        out.sheet(V(x - h, .85, z0), V(x + h, .85, z0), V(x + h, .85, window_top), V(x - h, .85, window_top), "spray", out=V(0, -1, 0))
        arc = [V(x + h * math.cos(t), .85, window_top + h * math.sin(t)) for t in np.linspace(0, math.pi, 9)]
        for p, q in zip(arc, arc[1:]):
            out.sheet(p, q, q, V(x, .85, window_top), "spray", out=V(0, -1, 0))
    return out


def great_gate():
    """The lock gate in the north wall: oak planks, iron bands and a diagonal brace between two stone towers."""
    out = Piece()
    w, h = 16., 11.
    for i in range(16):
        x0 = -w / 2 + i * w / 16
        top = h + math.sqrt(max(0, (w / 2) ** 2 - (x0 + w / 32) ** 2)) * .55
        out.strap((x0 + w / 32, -.1, FLOOR - 1.2), (x0 + w / 32, -.1, FLOOR + top - 1.2), w / 16 - .02, .16, V(0, -1, 0), strip=rng.random() * .7)
    for z in (FLOOR + .6, FLOOR + 3.6, FLOOR + 6.6, FLOOR + 9.6, FLOOR + 12.6):
        out.beam((-w / 2, -.24, z), (w / 2, -.24, z), .06, .32, up=UP, region="iron", bevel=.01)
        # 14 rivets per band were modelled here: 7 cm boxes of 44 triangles, but they sat inside the 6 cm band with their
        # faces flush on its front, so all that showed was flicker. 3,080 triangles (2026-12-18, phone budget). The dice
        # they threw are still thrown, so every piece after the gate keeps its random numbers.
        rng.random(14 * 3)
    out.strap((-w / 2 + .5, -.2, FLOOR + .8), (w / 2 - .5, -.2, FLOOR + 11), .45, .14, V(0, -1, 0))
    out.beam((0, -.24, FLOOR - 1.2), (0, -.24, FLOOR + h + 1.5), .2, .06, up=V(0, -1, 0), region="iron", bevel=.01)
    for s in (-1, 1):
        x = s * (w / 2 + 1.4)
        out.block((x, .1, BED), (2.8, 2.6, FLOOR + 9 - BED), bevel=.06, moss=.3)
        out.block((x, .1, FLOOR + 9), (3.2, 3.0, .6), bevel=.05)
        out.block((x, .1, FLOOR + 9.6), (2.6, 2.4, 6.2), bevel=.05)
        out.block((x, .1, FLOOR + 15.8), (3.0, 2.8, .5), bevel=.05)
        out.beam((s * (w / 2 + .15), -.3, FLOOR - 1), (s * (w / 2 + .15), -.3, FLOOR + 14), .28, .28, up=V(0, -1, 0), region="iron")
    arch(out, V(0, 0, 0), V(1, 0, 0), V(0, -1, 0), 0, w / 2, FLOOR + h - 1.2)
    return out


# ---------- platforms, stairs, basins ----------

def platform(w, d, open_sides):
    """A raised platform w x d with its top at 1.6 m over the floor and its foot in the basin. Faces that look into the
    room are squared stones, the top is paved in rows. `open_sides` names the sides that face the room: n, s, e, w."""
    out = Piece()
    for v0 in np.arange(-d / 2, d / 2 - .01, 2):
        for u0 in np.arange(-w / 2, w / 2 - .01, 3):
            u1, v1 = min(w / 2, u0 + 3), min(d / 2, v0 + 2)
            out.sheet(V(u0 + .01, v0 + .01, TOP), V(u1 - .01, v0 + .01, TOP), V(u1 - .01, v1 - .01, TOP), V(u0 + .01, v1 - .01, TOP), "stone", tone=rng.random(), out=UP, moss=.1)
    sides = {"s": (V(-w / 2, -d / 2, 0), V(1, 0, 0), V(0, -1, 0), w), "n": (V(w / 2, d / 2, 0), V(-1, 0, 0), V(0, 1, 0), w),
             "e": (V(w / 2, -d / 2, 0), V(0, 1, 0), V(1, 0, 0), d), "w": (V(-w / 2, d / 2, 0), V(0, -1, 0), V(-1, 0, 0), d)}
    for key, (o, along, n, length) in sides.items():
        if key in open_sides:
            stone_rows(out, o, along, n, length, BED, TOP, 2)
        out.solid([o + n * .02 + UP * (TOP - .05), o + along * length + n * .02 + UP * (TOP - .05), o + along * length - n * .4 + UP * (TOP - .05), o - n * .4 + UP * (TOP - .05)]
                  + [o + n * .06 + UP * (TOP + .04), o + along * length + n * .06 + UP * (TOP + .04), o + along * length - n * .4 + UP * (TOP + .04), o - n * .4 + UP * (TOP + .04)], .02, "stone", skip=(0,))
    return out


def stairs(width):
    """Ten steps of 16 by 32 cm from the floor up to the platform, climbing towards +y, the foot at the origin."""
    out = Piece()
    for k in range(10):
        marks = [-width / 2, *sorted(rng.uniform(-width / 2 + .6, width / 2 - .6, max(1, int(width / 4)))), width / 2]
        for a, b in zip(marks, marks[1:]):
            top = FLOOR + .16 * (k + 1) + rng.uniform(-.008, .004)
            out.block(((a + b) / 2, .32 * k + .17, top - .5), (b - a - .008, .34, .5), bevel=.02, jitter=.004, skip=(0,))
    for s in (-1, 1):
        out.block((s * (width / 2 + .22), 1.6, BED), (.44, 3.2, TOP + .35 - BED), bevel=.03, moss=.2)
    return out


def basin_edge():
    """Two metres of the wall round the fighting floor, from the basin bed up to the floor, facing -y, top at z 0 local."""
    out = Piece()
    out.sheet(V(-1, -.1, BED - FLOOR), V(1, -.1, BED - FLOOR), V(1, -.1, -.06), V(-1, -.1, -.06), "stone", ny=2, out=V(0, -1, 0), moss=.6)
    out.solid([V(-1, -.12, -.06), V(1, -.12, -.06), V(1, .3, -.06), V(-1, .3, -.06), V(-1, -.12, .02), V(1, -.12, .02), V(1, .3, .02), V(-1, .3, .02)], .02, "stone", skip=(0,))
    return out


def basin_bed():
    out = Piece()
    for u0 in np.arange(-32, 32, 8):
        for v0 in np.arange(-36, 36, 8):
            out.sheet(V(u0, v0, BED), V(u0 + 8, v0, BED), V(u0 + 8, v0 + 8, BED), V(u0, v0 + 8, BED), "silt", out=UP, shade=.5, moss=.5)
    return out


def rail_low():
    """The phone's railing: post and two bars, no curb."""
    out = Piece()
    out.tube([V(0, -.12, 0), V(0, -.12, 1.12)], .045, "iron", 3)
    for z in (.62, 1.02):
        out.tube([V(0, -.12, z), V(2, -.12, z)], .025, "iron", 3)
    return out


def rail():
    """Two metres of railing: a low stone curb, an iron post with a ball and two bars. Origin at the start of the curb on
    the walking level, running along +x, the outside towards -y."""
    out = Piece()
    out.block((1, -.12, -.02), (2, .3, .3))
    out.tube([V(0, -.12, .28), V(0, -.12, 1.12)], .04, "iron", 4)
    out.block((0, -.12, 1.1), (.11, .11, .11), region="iron")
    for z in (.62, 1.02):
        out.tube([V(0, -.12, z), V(2, -.12, z)], .02, "iron", 3)
    return out


# ---------- bells, frames, logs ----------

def bell(around=30, spare=False):
    """Bronze bell 1.9 m across with a band of waves, hanging 1.2 m of chain below its yoke. Origin at the pivot.
    `around`: sides. 30 has everything, 20 and less has rods for chains, and `spare` also leaves out the beads of the profile."""
    out = Piece()
    size = 1.25
    outside = [(.75, 0), (.768, .04), (.745, .10), (.705, .16), (.712, .185), (.69, .21), (.62, .34), (.555, .58), (.52, .80), (.53, .82), (.53, .85), (.505, .87), (.50, .95), (.46, 1.06), (.36, 1.15), (.20, 1.19), (0, 1.20)]
    inside = [(0, 1.12), (.40, 1.0), (.46, .8), (.52, .5), (.60, .25), (.66, .06), (.75, 0)]
    if spare:
        outside = [outside[k] for k in (0, 3, 5, 6, 7, 9, 13, 15, 16)]
        inside = [inside[k] for k in (0, 1, 3, 6)]
    x, y, w, h, _ = REGIONS["bronze"]
    drop = 1.2 + 1.2 * size
    for profile, shade in ((outside, 1), (inside, .45)):
        fine = []
        for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
            steps = 3 if shade == 1 and .3 < z0 < .9 and around > 20 else 1
            fine += [(r0 + (r1 - r0) * t / steps, z0 + (z1 - z0) * t / steps) for t in range(steps)]
        fine.append(profile[-1])
        points, normals, uvs, run = [], [], [], 0
        for i, (r, z) in enumerate(fine):
            run += math.dist(fine[i], fine[i - 1]) if i else 0
            a, b = fine[max(0, i - 1)], fine[min(len(fine) - 1, i + 1)]
            for k in range(around + 1):
                t = 2 * math.pi * k / around
                # Waves: crests that roll round the waist, rising and falling twice between the two rims.
                wave = .06 * max(0, math.sin(6 * t + 9 * z)) * (1 if shade == 1 and .36 < z < .78 else 0)
                away = V(math.cos(t), math.sin(t), 0)
                points.append((away * (r + wave) + UP * z) * size - UP * drop)
                normals.append(away * (b[1] - a[1]) - UP * (b[0] - a[0]) + away * wave * 6)
                uvs.append(((x + 4 + (w - 8) * abs((k / around * 4) % 2 - 1)) / SIZE, (y + 4 + min(h - 8, run * 118)) / SIZE))
        row = around + 1
        out.add(points, normals, uvs, [(j * row + k, j * row + k + 1, (j + 1) * row + k + 1, (j + 1) * row + k)
                                       for j in range(len(fine) - 1) for k in range(around)], .5, 0, shade)
    top = 1.2 * size - drop
    for a in (0, math.pi / 2):
        c = V(math.cos(a), math.sin(a), 0)
        out.tube([c * (.24 * math.cos(t)) + UP * (top - .04 + .34 * math.sin(t)) for t in np.linspace(0, math.pi, 5 if spare else 8)], .07, "bronze", 4 if spare else 8)
    for s in (-1, 1):  # chains: links as small flattened tubes
        if around <= 20:
            out.tube([V(s * .14, 0, top + .2), V(s * .14, 0, -.2)], .03, "iron", 4)
        for k in range(6 if around > 20 else 0):
            z = top + .3 + k * .16
            turn = V(0, 1, 0) if k % 2 else V(1, 0, 0)
            out.tube([V(s * .14, 0, 0) + turn * (.05 * math.cos(t)) + UP * (z + .09 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 7)], .016, "iron", 4)
    out.beam((-.9, 0, -.05), (.9, 0, -.05), .3, .34)
    for s in (-1, 1):
        out.block((s * .62, 0, -.26), (.12, .36, .44), bevel=.02, region="iron")
    out.tube([(0, 0, top), (0, .02, top - 1.0 * size)], .045, "iron")
    out.block((0, .02, top - 1.15 * size), (.22, .22, .26), .3, .08, "iron")
    return out


def chain():
    """One metre of the two chains, hanging down from the origin. The game stretches it to each bell's own length."""
    out = Piece()
    for s in (-1, 1):
        for k in range(6):
            turn = V(0, 1, 0) if k % 2 else V(1, 0, 0)
            out.tube([V(s * .14, 0, 0) + turn * (.05 * math.cos(t)) + UP * (-.09 - k / 6 + .09 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 7)], .016, "iron", 4)
    return out


def chain_low():
    """The same metre from across the room: two rods, as in the low bell."""
    out = Piece()
    for s in (-1, 1):
        out.tube([V(s * .14, 0, 0), V(s * .14, 0, -1)], .03, "iron", 4)
    return out


def gallows(height):
    """Stone pier in the basin, oak post and arm with a brace and iron straps. The pivot hangs 2.2 m out along +x at
    `height` above the floor's zero; the origin is the middle of the post at z 0."""
    out = Piece()
    out.block((0, 0, BED), (1.3, 1.3, FLOOR + 1.0 - BED), bevel=.05, moss=.45)
    out.block((0, 0, FLOOR + 1.0), (1.5, 1.5, .25), bevel=.04)
    out.beam((0, 0, FLOOR + 1.25), (0, 0, height + .9), .42, .42, up=V(0, -1, 0))
    out.beam((-.4, 0, height + .55), (2.9, 0, height + .55), .38, .42)
    out.beam((.1, 0, height - 1.6), (1.6, 0, height + .4), .26, .26)
    for z in (FLOOR + 2, height - .2):
        out.block((0, 0, z), (.47, .47, .14), bevel=.01, region="iron")
    out.block((2.2, 0, height + .3), (.5, .42, .52), bevel=.01, region="iron")
    return out


def span():
    """Oak beam over the whole room for the middle bell, on knee braces against the east and west walls, at the pivot
    height. Origin in the middle."""
    out = Piece()
    out.beam((-31.6, 0, 17.95), (31.6, 0, 17.95), .55, .7)
    for s in (-1, 1):
        out.beam((s * 31.6, 0, 14), (s * 28.4, 0, 17.6), .4, .4)
        out.block((s * 31.5, 0, 13.4), (.8, 1.2, .6), bevel=.04)
    out.beam((-.5, 0, 17.6), (.5, 0, 17.6), .7, .2, region="iron")
    return out


def log(length):
    """A drowned trunk with mossy bark and a few broken branches, lying along +x, its middle at the origin."""
    out = Piece()
    r = .32
    path = [V(-length / 2 + length * t, .06 * math.sin(t * 5), .03 * math.sin(t * 3)) for t in np.linspace(0, 1, 7)]
    out.tube(path, r, "wood", 9, tone=.4)
    for p in (path[0], path[-1]):
        ring = [p + V(0, r * math.cos(t), r * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 9)[:-1]]
        out.sheet(ring[0], ring[2], ring[4], ring[6], "wood", tone=.8)
    for k in range(5):
        at = path[1 + k] + V(0, 0, r * .6)
        tip = at + V(rng.uniform(-.4, .4), rng.choice([-1, 1]) * rng.uniform(.4, .9), rng.uniform(.1, .5))
        out.tube([at, tip], .06 - .01 * k, "wood", 5)
    return out


def heap():
    """Logs jammed against the basin wall in the south-east, as in the sheet."""
    out = Piece()
    for k in range(12):
        a = rng.uniform(-.9, .9) + (k % 2) * .5
        at = V(rng.uniform(-2.8, 2.8), rng.uniform(-2.2, 2.2), 4.85 + .18 * k)
        d = V(math.cos(a), math.sin(a), rng.uniform(-.12, .22)) * rng.uniform(1.8, 3.2)
        out.tube([at - d, at, at + d], rng.uniform(.18, .3), "wood", 7, tone=rng.random())
    return out


def tuft():
    """Reeds standing in the water, their feet 0.6 m under the origin, which the game sets at the water line."""
    out = Piece()
    for k in range(9):
        a, r = rng.uniform(0, 2 * math.pi), rng.uniform(0, .35)
        foot = V(r * math.cos(a), r * math.sin(a), -.6)
        tip = foot + V(rng.uniform(-.3, .3), rng.uniform(-.3, .3), rng.uniform(1.3, 2.1))
        side = V(-math.sin(a), math.cos(a), 0) * .04
        blade = [foot - side, foot + side, tip, tip]
        out.sheet(*blade, "weed", tone=rng.random())
        out.sheet(*blade[::-1], "weed", tone=rng.random())
    return out


def debris():
    """Sticks floating together at the edge of a basin, the origin at the water line."""
    out = Piece()
    for k in range(5):
        a, at = rng.uniform(0, math.pi), V(rng.uniform(-.8, .8), rng.uniform(-.8, .8), 0)
        d = V(math.cos(a), math.sin(a), 0) * rng.uniform(.3, .8)
        out.tube([at - d, at + d], rng.uniform(.03, .07), "wood", 4)
    return out


def pile():
    """Oak pile standing in the basin with an iron ring for mooring, its foot on the bed."""
    out = Piece()
    out.tube([V(0, 0, BED), V(.02, 0, FLOOR + .9)], .2, "wood", 8)
    out.sheet(V(-.2, -.2, FLOOR + .9), V(.2, -.2, FLOOR + .9), V(.2, .2, FLOOR + .9), V(-.2, .2, FLOOR + .9), "wood", out=UP, tone=.8)
    out.tube([V(.21, .14 * math.cos(t), FLOOR + .4 + .14 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 9)], .02, "iron", 4)
    return out


def torch():
    """Iron bracket with a cup, the flame is drawn by the game. Origin on the wall, the bracket sticks out along -y."""
    out = Piece()
    out.block((0, -.04, -.4), (.18, .08, .8), bevel=.02, region="iron")
    out.beam((0, -.05, -.1), (0, -.45, .1), .06, .06, region="iron")
    out.tube([V(.12 * math.cos(t), -.5 + .12 * math.sin(t), .12) for t in np.linspace(0, 2 * math.pi, 9)], .025, "iron", 4)
    out.tube([V(0, -.5, -.05), V(0, -.5, .14)], .1, "iron", 8)
    return out


def ceiling():
    """Dark planked roof over the room on heavy beams, high above the windows."""
    out = Piece()
    out.sheet(V(-32, -36, HIGH + 2), V(32, -36, HIGH + 2), V(32, 36, HIGH + 2), V(-32, 36, HIGH + 2), "wood", nx=4, ny=4, out=-UP, shade=.25)
    for v in np.arange(-32, 33, 8):
        out.beam((-32, v, HIGH + 1.6), (32, v, HIGH + 1.6), .6, .8)
    chamber_outside(out)
    return out


def hall():
    """The hall south of the chamber: paved floor, plain walls with torches, two rows of pillars, a flat roof, and the
    stairs that climb 1.6 m to the door of the south platform."""
    out = Piece()
    for v0 in np.arange(-90, -39.2, 1.2):
        for u0 in np.arange(-16, 8, 1.6):
            v1 = min(-39.2, v0 + 1.2)
            out.sheet(V(u0 + .01, v0 + .01, FLOOR), V(u0 + 1.59, v0 + .01, FLOOR), V(u0 + 1.59, v1 - .01, FLOOR), V(u0 + .01, v1 - .01, FLOOR), "stone", tone=rng.random(), out=UP)
    for x, d, n, length in ((-16, V(0, 1, 0), V(1, 0, 0), 54), (8, V(0, -1, 0), V(-1, 0, 0), 54)):
        o = V(x, -90 if x < 0 else -36, 0)
        stone_rows(out, o, d, n, length, FLOOR, FLOOR + 1.2, 1)
        out.sheet(o + UP * (FLOOR + 1.2), o + d * length + UP * (FLOOR + 1.2), o + d * length + UP * HALL_HIGH, o + UP * HALL_HIGH, "stone", nx=6, ny=2, out=n)
    for x0, x1 in ((-16, -4.6), (4.6, 8)):  # the south wall of the chamber seen from the hall, the door between
        out.sheet(V(x1, -36, FLOOR), V(x0, -36, FLOOR), V(x0, -36, HALL_HIGH), V(x1, -36, HALL_HIGH), "stone", ny=2, out=V(0, -1, 0))
    out.sheet(V(4.6, -36, TOP + 4.2), V(-4.6, -36, TOP + 4.2), V(-4.6, -36, HALL_HIGH), V(4.6, -36, HALL_HIGH), "stone", out=V(0, -1, 0))
    arch(out, V(0, -36.05, 0), V(-1, 0, 0), V(0, -1, 0), 0, 4.6, TOP + 3.6 - 4.6 + 4.6)
    out.sheet(V(-16, -90, HALL_HIGH), V(8, -90, HALL_HIGH), V(8, -36, HALL_HIGH), V(-16, -36, HALL_HIGH), "wood", nx=3, ny=6, out=-UP, shade=.3)
    for v in np.arange(-86, -37, 6):
        out.beam((-16, v, HALL_HIGH - .4), (8, v, HALL_HIGH - .4), .45, .6)
    for v in (-50, -64, -78):
        for u in (-14.6, 6.6):
            out.block((u, v, FLOOR), (1.1, 1.1, .5), bevel=.04)
            out.block((u, v, FLOOR + .5), (.8, .8, HALL_HIGH - FLOOR - 1.4), bevel=.04, moss=.15)
            out.block((u, v, HALL_HIGH - .9), (1.1, 1.1, .5), bevel=.04)
    for k in range(10):  # the hall stairs, u -4..4, v -39.2..-36
        out.block((0, -39.2 + .32 * k + .17, FLOOR + .16 * (k + 1) - .5), (8, .34, .5), bevel=.02, jitter=.004, skip=(0,))
    south_gate(out)
    hall_outside(out)
    return out


# The side canal arrives through the south wall of the hall: `walls.gate` in chamber-plan.js is the gap (u), and its
# barriers make the wall 1 m thick, v -91..-90. An open arch as wide as the gap, springing 4.4 m over the floor, so its
# crown (13.6 m) stays under the roof (14.2 m) and the camera following the hero clears it.
GATE, GATE_SPRING, SOUTH = (-8., 0.), FLOOR + 4.4, (-90., -91.)
HALL_U, OUTSIDE_TOP = (-16., 8.), HALL_HIGH + .5


def arched_face(out, o, d, n, length, m, h, spring, z0, z1, nx):
    """A wall face along d, z0 to z1, with an arched opening from z0 up: middle m and half width h, measured along d."""
    a, b, top = m - h - .4, m + h + .4, spring + h + .4
    for s0, s1 in ((0, a), (b, length)):
        out.sheet(o + d * s0 + UP * z0, o + d * s1 + UP * z0, o + d * s1 + UP * z1, o + d * s0 + UP * z1, "stone", nx=max(1, round((s1 - s0) / 8 * nx)), ny=2, out=n)
    for s0, s1 in ((a, m - h), (m + h, b)):  # beside the opening, up to where the arch springs
        out.sheet(o + d * s0 + UP * z0, o + d * s1 + UP * z0, o + d * s1 + UP * spring, o + d * s0 + UP * spring, "stone", out=n)
    out.sheet(o + d * a + UP * top, o + d * b + UP * top, o + d * b + UP * z1, o + d * a + UP * z1, "stone", out=n)
    for s in (-1, 1):  # spandrels: the ashlar between the arch and the square round it, a fan from the corner
        corner = o + d * (m + s * (h + .4)) + UP * top
        chain = [o + d * (m + s * (h + .4)) + UP * spring]
        chain += [o + d * (m + s * h * math.cos(t)) + UP * (spring + h * math.sin(t)) for t in np.linspace(0, math.pi / 2, 7)]
        chain.append(o + d * m + UP * top)
        for p, q in zip(chain, chain[1:]):
            if np.dot(np.cross(q - p, corner - p), n) < 0:
                p, q = q, p
            out.sheet(p, q, q, corner, "stone", out=n)
    voussoirs(out, o, d, n, m, h, spring, count=7)


def south_gate(out):
    (g0, g1), (inner, outer), (u0, u1) = GATE, SOUTH, HALL_U
    m, h = (g0 + g1) / 2, (g1 - g0) / 2
    # Inside the hall, seen from the north (the face it replaces ran u 8 -> -16), and outside, seen from the canal road.
    arched_face(out, V(u1, inner, 0), V(-1, 0, 0), V(0, 1, 0), u1 - u0, u1 - m, h, GATE_SPRING, FLOOR, HALL_HIGH, 1)
    arched_face(out, V(u0 - 1, outer, 0), V(1, 0, 0), V(0, -1, 0), u1 - u0 + 2, m - u0 + 1, h, GATE_SPRING, FLOOR - 1, OUTSIDE_TOP, 1)
    out.sheet(V(u0 - 1, outer, OUTSIDE_TOP), V(u1 + 1, outer, OUTSIDE_TOP), V(u1 + 1, inner, OUTSIDE_TOP), V(u0 - 1, inner, OUTSIDE_TOP), "stone", nx=3, out=UP)
    # The thickness of the wall: jambs, the soffit round the arch and a threshold slab.
    for x, face in ((g0, V(1, 0, 0)), (g1, V(-1, 0, 0))):
        out.sheet(V(x, outer, FLOOR), V(x, inner, FLOOR), V(x, inner, GATE_SPRING), V(x, outer, GATE_SPRING), "stone", ny=2, out=face, shade=.7)
    steps = 14
    for k in range(steps):
        t0, t1 = math.pi * k / steps, math.pi * (k + 1) / steps
        p, q = (V(m + h * math.cos(t), 0, GATE_SPRING + h * math.sin(t)) for t in (t0, t1))
        out.sheet(p + V(0, outer, 0), q + V(0, outer, 0), q + V(0, inner, 0), p + V(0, inner, 0), "stone", out=unit(V(m, 0, GATE_SPRING) - (p + q) / 2), shade=.6)
    out.sheet(V(g0, outer, FLOOR), V(g1, outer, FLOOR), V(g1, inner, FLOOR), V(g0, inner, FLOOR), "stone", nx=4, out=UP, tone=rng.random())
    out.block((m, outer - .2, FLOOR - .25), (g1 - g0 + .6, .4, .25), bevel=.03, moss=.4)  # the kerb where the road meets the sill



# ---------- seen from outside ----------
# The walls inside are single faces looking into the room. From the lake they would be glass, so the outer faces of the
# 1 m thick walls (the barriers in chamber-plan.js) and flat stone roofs close them. They look outwards only, so nothing
# changes indoors. Their feet stand in the lake (water at 0). Own dice, so every other piece keeps its random numbers.
LAKE_FOOT, CHAMBER_TOP = -1., HIGH + 2.5


class own_dice:
    def __init__(self, seed):
        self.seed = seed

    def __enter__(self):
        self.saved = rng.bit_generator.state
        rng.bit_generator.state = np.random.default_rng(self.seed).bit_generator.state

    def __exit__(self, *_):
        rng.bit_generator.state = self.saved


def outer_face(out, a, b, z0, z1, n, tile=8.):
    """Ashlar from a to b (on the ground plan) between z0 and z1, facing n, in patches of at most `tile` metres."""
    a, b = V(*a, 0), V(*b, 0)
    across, up = max(1, math.ceil(np.linalg.norm(b - a) / tile)), max(1, math.ceil((z1 - z0) / tile))
    for i in range(across):
        p, q = a + (b - a) * i / across, a + (b - a) * (i + 1) / across
        for j in range(up):
            lo, hi = z0 + (z1 - z0) * j / up, z0 + (z1 - z0) * (j + 1) / up
            out.sheet(p + UP * lo, q + UP * lo, q + UP * hi, p + UP * hi, "stone", out=n, tone=rng.random(), moss=.5 if lo < 1 else 0)


def flat_roof(out, u0, v0, u1, v1, z, tile=8.):
    nu, nv = max(1, math.ceil((u1 - u0) / tile)), max(1, math.ceil((v1 - v0) / tile))
    for i in range(nu):
        for j in range(nv):
            a, b = u0 + (u1 - u0) * i / nu, u0 + (u1 - u0) * (i + 1) / nu
            c, d = v0 + (v1 - v0) * j / nv, v0 + (v1 - v0) * (j + 1) / nv
            out.sheet(V(a, c, z), V(b, c, z), V(b, d, z), V(a, d, z), "stone", out=UP, tone=rng.random(), shade=.8)


def hall_outside(out):
    """East and west walls of the hall (u -17..-16 and 8..9), the south wall below its foot, and the roof. The south wall
    above the road, with the arch and its coping (v -91..-90), is south_gate's."""
    (u0, u1), (inner, outer), far = HALL_U, SOUTH, -37.
    with own_dice(2401):
        outer_face(out, (u0 - 1, far), (u0 - 1, outer), LAKE_FOOT, OUTSIDE_TOP, V(-1, 0, 0))
        outer_face(out, (u1 + 1, outer), (u1 + 1, far), LAKE_FOOT, OUTSIDE_TOP, V(1, 0, 0))
        outer_face(out, (u0 - 1, outer), (u1 + 1, outer), LAKE_FOOT, FLOOR - 1, V(0, -1, 0))
        flat_roof(out, u0 - 1, inner, u1 + 1, far, OUTSIDE_TOP)


def chamber_outside(out):
    """The four walls of the chamber, 1 m thick round u -32..32, v -36..36, and its roof. Where the hall stands against
    the south wall only the part over the hall's roof shows."""
    hall0, hall1 = HALL_U[0] - 1, HALL_U[1] + 1
    with own_dice(2402):
        outer_face(out, (-33, 37), (-33, -37), LAKE_FOOT, CHAMBER_TOP, V(-1, 0, 0))
        outer_face(out, (33, -37), (33, 37), LAKE_FOOT, CHAMBER_TOP, V(1, 0, 0))
        outer_face(out, (33, 37), (-33, 37), LAKE_FOOT, CHAMBER_TOP, V(0, 1, 0))
        outer_face(out, (-33, -37), (hall0, -37), LAKE_FOOT, CHAMBER_TOP, V(0, -1, 0))
        outer_face(out, (hall1, -37), (33, -37), LAKE_FOOT, CHAMBER_TOP, V(0, -1, 0))
        outer_face(out, (hall0, -37), (hall1, -37), OUTSIDE_TOP, CHAMBER_TOP, V(0, -1, 0))
        flat_roof(out, -33, -37, 33, 37, CHAMBER_TOP)


# ---------- the room as pieces ----------

GATES, WINDOWS, TALL = [(2.0, 1.25), (6.0, 1.25)], [(4.0, 1.5)], 7.5


def bay():
    return wall_bay(8, BED, HIGH + 2, GATES, WINDOWS, FLOOR + 3.4, 17.5)


def door_bay():
    """The south wall over the door to the hall, 17.2 m wide, the door 8 m across on the platform."""
    return wall_bay(17.2, BED, HIGH + 2, [(8.6, 4, TOP, TOP + 2.6)], [], FLOOR + 3.4, 17.5)


def plain_bay():
    """Behind the platforms: no low openings, only the high windows."""
    return wall_bay(8, BED, HIGH + 2, [], WINDOWS, FLOOR + 3.4, 17.5)


PIECES = {
    "Ring": ring_floor, "Bay": bay, "PlainBay": plain_bay, "DoorBay": door_bay, "Glow": lambda: glow(8, WINDOWS, 17.5), "Gate": great_gate,
    "PlatformEW": lambda: platform(12, 20, "nsew"), "PlatformNS": lambda: platform(24, 12, "nsew"),
    "Stairs12": lambda: stairs(12), "Stairs8": lambda: stairs(8), "Edge": basin_edge, "Bed": basin_bed, "Rail": rail, "RailLow": rail_low,
    "Bell": bell, "Chain": chain, "BellLow": lambda: bell(16), "WallLow": lambda: wall_bay(8, BED, HIGH + 2, [], WINDOWS, FLOOR + 3.4, 16.5, False), "Gallows": lambda: gallows(13.2), "GallowsLow": lambda: gallows(12.4), "Span": span,
    "Log": lambda: log(6.4), "Heap": heap, "Pile": pile, "Tuft": tuft, "Debris": debris, "Torch": torch, "Ceiling": ceiling, "Hall": hall}


def materials():
    color, normal, rough, metal, alpha, rise = atlas()
    images = [image("Chamber color", color, False), image("Chamber normal", normal * .5 + .5, True, 2),
              image("Chamber surface", np.stack([rise, rough, metal], 2), True, 4)]
    mat = bpy.data.materials.new("Chamber")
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
    mat.use_backface_culling = True
    return mat


# Large or many, and with edges of one to six centimetres that are below a point across the room.
FAR = ("Bay", "PlainBay", "DoorBay", "Gate", "Stairs12", "Stairs8", "Gallows", "GallowsLow", "Torch", "Chain", "BellLow")
# These have a far form of their own instead of losing only their worn edges.
OWN = {"Chain": chain_low, "BellLow": lambda: bell(16, True)}


def plain_twin(make, before):
    """The piece again from the same dice, with sharp edges."""
    after, usual = rng.bit_generator.state, Piece.__init__.__defaults__
    rng.bit_generator.state = before
    Piece.__init__.__defaults__ = (True,)
    piece = make()
    Piece.__init__.__defaults__ = usual
    rng.bit_generator.state = after
    return piece


if __name__ == "__main__":
    far = sys.argv[-1] == "far"
    if far:
        TARGET = TARGET.with_name("chamber_far.glb")
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    solid = bpy.data.materials.new("Chamber") if far else materials()
    total = 0
    for name, make in PIECES.items():
        before = rng.bit_generator.state
        piece = make()
        if far and name not in FAR:
            continue
        fine, piece = piece, plain_twin(OWN.get(name, make), before) if far else piece
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(piece.verts, [], piece.faces)
        loops = np.array([i for f in piece.faces for i in f])
        mesh.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(piece.uvs, np.float32)[loops].ravel())
        layer = mesh.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        layer.data.foreach_set("color", np.array(bake(piece, name), np.float32).ravel())
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        mesh.normals_split_custom_set_from_vertices(piece.normals)
        mesh.materials.append(solid)
        bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, mesh))
        count = sum(len(f) - 2 for f in piece.faces)
        total += count
        print("PIECE", name, count, "triangles", len(piece.verts), "points, fine", sum(len(f) - 2 for f in fine.faces), flush=True)
    print("TOTAL", total)
    bpy.ops.export_scene.gltf(filepath=str(TARGET), export_format="GLB", export_image_format="WEBP", export_image_quality=66,
                              export_yup=True, export_animations=False, export_vertex_color="ACTIVE", export_normals=True)
    before = TARGET.stat().st_size
    shrink(TARGET, {"regions": {k: [x / SIZE, 1 - (y + h) / SIZE, w / SIZE, h / SIZE] for k in ("cobble", "silt", "tile", "roof", "stone") for x, y, w, h, _ in [REGIONS[k]]}}, {})
    print("BYTES", before, "->", TARGET.stat().st_size)
    assert TARGET.stat().st_size <= 3_000_000
