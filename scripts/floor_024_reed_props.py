"""Solid things of the reed shore: boards, piles, steps, boat, driftwood, nest, stones. All of them share one baked atlas.

Every builder returns objects whose faces carry a UV map inside 0..1. `RECTS` says where each goes in the atlas."""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector, noise as mnoise

tau = math.tau
SIZE = 2048
BOARDS = 6
# Pixels from the top left.
RECTS = {
    **{f"Board_{'ABCDEF'[k]}": (0, 64 * k, 1024, 60) for k in range(BOARDS)},
    "Beam": (0, 384, 1024, 152), "Rope": (0, 544, 508, 92), "Sticks": (512, 544, 508, 92),
    "Steps": (1024, 0, 764, 764), "Post": (1792, 0, 256, 764), "Boat": (0, 640, 1020, 760),
    "Driftwood": (1024, 768, 1024, 632), "Nest": (0, 1404, 640, 640), "Rock_A": (644, 1404, 480, 480), "Rock_B": (1128, 1404, 400, 400),
    "Shells": (1532, 1404, 512, 256), "Rubble": (1532, 1664, 512, 380),
    "Bilge": (648, 1892, 300, 150), "Iron": (956, 1892, 200, 150), "Flame": (1164, 1892, 200, 150),
}


def fbm(p, scale, octaves=4, seed=0.0):
    return mnoise.fractal(Vector(p) * scale + Vector((seed, seed * 1.7, -seed)), 1.0, 2.0, octaves)


def finish(bm, name, smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = smooth
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def attribute(obj, name, values):
    """One vector per vertex, read by the paint: `grain` holds metres along the fibre and across it, `care` moss, wet and barnacles."""
    a = obj.data.attributes.new(name, "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", np.asarray(values, np.float32).ravel())


def points(obj):
    out = np.empty(len(obj.data.vertices) * 3, np.float32)
    obj.data.vertices.foreach_get("co", out)
    return out.reshape(-1, 3)


def active(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def settle(obj):
    """Writes the place of an object into its points."""
    active(obj)
    bpy.ops.object.transform_apply()


def unwrap(obj, angle=62, margin=.006):
    active(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    layer = obj.data.uv_layers.active.data
    uv = np.empty(len(layer) * 2, np.float32)
    layer.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    uv = (uv - uv.min(0)) / (uv.max(0) - uv.min(0))
    layer.foreach_set("uv", uv.ravel())


def modify(obj, kind, **settings):
    m = obj.modifiers.new(kind, kind)
    for k, v in settings.items():
        setattr(m, k, v)
    active(obj)
    bpy.ops.object.modifier_apply(modifier=m.name)


def join(objects, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    objects[0].name = objects[0].data.name = name
    return objects[0]


# ---------- sawn wood ----------

def board(name, rng, length=4.4, width=.262, thick=.06):
    """Deck board along X, its top at z = 0. The underside is never seen and stays open."""
    bm = bmesh.new()
    rows, n = [], 7
    bow, cup = rng.normal(0, .008), rng.uniform(-.004, .006)
    ends = rng.uniform(-.05, .03, 2)
    for i in range(n):
        t = i / (n - 1)
        x = (t - .5) * length + (-ends[0] if i == 0 else ends[1] if i == n - 1 else 0)
        half = width / 2 - .004 + rng.normal(0, .0022)
        z = bow * math.sin(math.pi * t) + rng.normal(0, .0015) - (.012 * rng.random() if i in (0, n - 1) else 0)
        c = .011
        section = [(-half, -thick), (-half, -c), (-half + c, cup), (half - c, cup), (half, -c), (half, -thick)]
        slant = rng.normal(0, .018) if i in (0, n - 1) else 0
        rows.append([bm.verts.new((x + slant * y / half, y, z + h)) for y, h in section])
    uv = bm.loops.layers.uv.new("UVMap")
    # Across: both sides and the top unrolled. The ends use a strip at the edge of the picture.
    v = [0, .16, .22, .78, .84, 1.0]
    for i in range(n - 1):
        for j in range(5):
            f = bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]))
            for loop, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                loop[uv].uv = (.02 + .96 * a / (n - 1), v[b])
    for row, u0, u1 in ((rows[0], 0, .016), (rows[-1], .984, 1)):
        f = bm.faces.new(row)
        for loop in f.loops:
            loop[uv].uv = (u0 + (u1 - u0) * min(1, max(0, -loop.vert.co.z / thick)), .5 + loop.vert.co.y / width * .9)
    obj = finish(bm, name, smooth=False)
    p = points(obj)
    attribute(obj, "grain", p + [rng.uniform(0, 90), rng.uniform(0, 9), 0])
    attribute(obj, "care", np.stack([np.full(len(p), .30), np.full(len(p), .35), np.zeros(len(p))], 1))
    return obj


def beam(length=3.0, size=.2):
    """Squared timber along X with its middle at the origin."""
    bm = bmesh.new()
    rng = np.random.default_rng(5)
    uv = bm.loops.layers.uv.new("UVMap")
    h, c, n = size / 2, .018, 5
    ring = [(-h + c, -h), (h - c, -h), (h, -h + c), (h, h - c), (h - c, h), (-h + c, h), (-h, h - c), (-h, -h + c)]
    rows = [[bm.verts.new(((i / (n - 1) - .5) * length, y + rng.normal(0, .003), z + rng.normal(0, .003))) for y, z in ring] for i in range(n)]
    for i in range(n - 1):
        for j in range(8):
            f = bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][(j + 1) % 8], rows[i][(j + 1) % 8]))
            for loop, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                loop[uv].uv = (.07 + .86 * a / (n - 1), b / 8)
    for row, u in ((rows[0], .0), (rows[-1], .935)):
        f = bm.faces.new(row)
        for loop in f.loops:
            loop[uv].uv = (u + .065 * (loop.vert.co.y / size + .5) * .98, loop.vert.co.z / size * .4 + .5)
    obj = finish(bm, "Beam", smooth=False)
    p = points(obj)
    attribute(obj, "grain", p + [40, 3, 0])
    attribute(obj, "care", np.stack([np.full(len(p), .5), np.full(len(p), .6), np.zeros(len(p))], 1))
    return obj


def post(height=3.4, radius=.15):
    """Pile from z = 0 to the top. The water stands at 2.0 to 2.6, where weed and barnacles sit."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    n, heights = 12, [0, .9, 1.5, 1.9, 2.15, 2.4, 2.7, 3.05, height - .02, height]
    rows = []
    for z in heights:
        crust = .030 * math.exp(-((z - 2.0) / .33) ** 2)
        row = []
        for i in range(n):
            a = tau * i / n
            p = (math.cos(a), math.sin(a), z)
            r = radius * (1 + .05 * fbm(p, 1.6, 3, 4)) + crust * (1 + fbm(p, 7, 2, 2)) - (.016 if z == height else 0)
            row.append(bm.verts.new((r * p[0], r * p[1], z + (.02 * fbm(p, 2, 2, 9) if z >= height - .03 else 0))))
        rows.append(row)
    for k in range(len(rows) - 1):
        for i in range(n):
            f = bm.faces.new((rows[k][i], rows[k][(i + 1) % n], rows[k + 1][(i + 1) % n], rows[k + 1][i]))
            for loop, (a, b) in zip(f.loops, ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1))):
                loop[uv].uv = (a / n, .88 * heights[b] / height)
    f = bm.faces.new(rows[-1])
    for loop in f.loops:
        loop[uv].uv = (.5 + loop.vert.co.x / radius * .3, .94 + loop.vert.co.y / radius * .055)
    obj = finish(bm, "Post")
    obj.data.polygons[-1].use_smooth = False
    p = points(obj)
    attribute(obj, "grain", np.stack([p[:, 2], p[:, 0], p[:, 1]], 1) + [7, 0, 0])
    z = p[:, 2]
    attribute(obj, "care", np.stack([np.clip(1.25 - np.abs(z - 2.35) * 2.0, .12, 1), np.clip((2.75 - z) * 1.4, .1, 1), np.exp(-((z - 2.0) / .28) ** 2)], 1))
    return obj


def rope():
    """Five turns round a post and a hanging loop. Its zero height is the top of the post."""
    t = np.linspace(0, 5 * tau, 61)
    r = .176 + .008 * np.sin(t * .9)
    k = np.linspace(0, 1, 22)
    paths = [np.stack([r * np.cos(t), r * np.sin(t), -.46 + .20 * t / t[-1] + .006 * np.sin(3 * t)], 1),
             np.stack([.178 + .012 * np.sin(math.pi * k), -.15 + .30 * k, -.34 - .54 * np.sin(math.pi * k) ** .7], 1)]
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    for path in paths:
        along = np.gradient(path, axis=0)
        along /= np.linalg.norm(along, axis=1)[:, None]
        length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
        rows = []
        for p, d in zip(path, along):
            side = np.cross(d, [0, 0, 1] if abs(d[2]) < .9 else [1, 0, 0])
            side /= np.linalg.norm(side)
            up = np.cross(side, d)
            rows.append([bm.verts.new(p + .0185 * (math.cos(a) * side + math.sin(a) * up)) for a in np.arange(6) * tau / 6])
        for i in range(len(rows) - 1):
            # The rope picture repeats every 1.1 m, so a stretch must not cross its edge.
            base = math.floor(length[i] / 1.1)
            for j in range(6):
                f = bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][(j + 1) % 6], rows[i][(j + 1) % 6]))
                for loop, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                    loop[uv].uv = (min(1, length[a] / 1.1 - base), b / 6)
    return finish(bm, "Rope")


# ---------- stone ----------

def stone_block(rng, size, rough=.02, bevel=.05):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])) + Vector(rng.normal(0, .012, 3))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel * min(size), segments=1, affect="EDGES")
    for axis, cuts in ((1, max(2, round(size[1] / .36))), (0, 1)):
        edges = [e for e in bm.edges if abs((e.verts[0].co - e.verts[1].co)[axis]) > .6 * size[axis]]
        bmesh.ops.subdivide_edges(bm, edges=edges, cuts=cuts, use_grid_fill=True)
    seed = rng.uniform(0, 50)
    for v in bm.verts:
        v.co += v.co.normalized() * rough * fbm(v.co, 3.2, 3, seed)
    return bm


def boulder(name, seed, size, level=3, flat=.75):
    """Angular stone: a ball cut by planes and roughened."""
    rng = np.random.default_rng(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=level, radius=1)
    planes = [(Vector(rng.normal(0, 1, 3)).normalized(), rng.uniform(.62, .88)) for _ in range(11)]
    for v in bm.verts:
        for n, d in planes:
            over = v.co.dot(n) - d
            if over > 0:
                v.co -= n * over * .9
        v.co += v.co.normalized() * .10 * fbm(v.co, 1.4, 4, seed % 97)
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2] * flat))
        if v.co.z < -.25 * size[2]:
            v.co.z = -.25 * size[2] + (v.co.z + .25 * size[2]) * .2
    return finish(bm, name)


def crisp(obj, angle=38):
    """Keeps the edges of broken stone hard."""
    active(obj)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    return obj


def slab(rng, size):
    """A split stone with broken front edges. The front looks along +X."""
    bm = stone_block(rng, size, .014, .055)
    for _ in range(rng.integers(2, 5)):
        at, reach = Vector((size[0] / 2, rng.uniform(-.5, .5) * size[1], size[2] / 2)), rng.uniform(.07, .15)
        for v in bm.verts:
            near = max(0, 1 - (v.co - at).length / reach)
            v.co -= Vector((.055, 0, .045)) * near
    return bm


def steps(count=6, going=.42, rise=.1, width=3.2):
    """Runs down along +X from x = 0. The first row is flush with the deck, z = 0 is the mud. Returns the slabs and the rubble that holds them."""
    rng = np.random.default_rng(12)
    parts = []
    for i in range(count):
        top, pieces = rise * (count - i), 3 + i % 2
        share = rng.uniform(.7, 1.35, pieces)
        edges = np.concatenate([[0], np.cumsum(share) / share.sum()]) * width - width / 2
        for a, b in zip(edges, edges[1:]):
            size = (going + .17, b - a - rng.uniform(.018, .040), .30)
            o = finish(slab(rng, size), "s")
            o.location = (going * (i + .5) - .055 + rng.normal(0, .020), (a + b) / 2, top - .15 + rng.normal(0, .009))
            o.rotation_euler = (rng.normal(0, .012), rng.normal(.015, .014), rng.normal(0, .022))
            settle(o)
            parts.append(o)
    slabs = crisp(join(parts, "Steps"))
    # Field stones on both flanks, a little higher than the steps they hold.
    wall = []
    for side in (-1, 1):
        for row in (0, 1):
            x = -.05
            while x < going * count + .1 - .5 * row:
                s = rng.uniform(.17, .27) * (1 - .12 * row)
                tread = rise * max(.4, count - max(0, x) / going)
                o = boulder("b", int(rng.integers(1e6)), (s * 1.15, s, s), 2)
                o.location = (x, side * (width / 2 + .10 + .15 * (1 - row) + rng.uniform(-.03, .05)), (tread - .02 - .3 * s) * (.42 if row == 0 else .98))
                o.rotation_euler = rng.uniform(0, tau, 3)
                wall.append(o)
                x += s * rng.uniform(1.5, 1.9)
    for o in wall:
        settle(o)
    return slabs, crisp(join(wall, "Rubble"))


# ---------- boat ----------

def lines(t, g, inner=0.0, length=3.5):
    """The hull: t runs from the break to the stem, g from the keel to the gunwale."""
    full = 1 - max(0, (t - .22) / .78) ** 2.1
    half = .92 * full * (g ** .46) * (.80 + .20 * g) + .03
    sheer = .66 + .40 * max(0, t - .15) ** 2
    keel = .02 + .20 * max(0, t - .68) ** 1.5 * 4
    x = length * t + .26 * g * max(0, t - .55) * 1.8
    return np.array([x, half - inner, keel + (sheer - keel) * g ** 1.5 + inner * .4])


def bilge(high=.17):
    """Water that stands in the boat, a little over the bottom boards."""
    bm, rows = bmesh.new(), []
    for t in np.linspace(.10, .80, 9):
        g = next(g for g in np.linspace(.02, 1, 60) if lines(t, g, .03)[2] >= high)
        x, y, _ = lines(t, g, .03)
        rows.append([bm.verts.new((x, s * y, high)) for s in (-1, 1)])
    uv = bm.loops.layers.uv.new("UVMap")
    for a, b in zip(rows, rows[1:]):
        f = bm.faces.new((a[0], b[0], b[1], a[1]))
        for loop in f.loops:
            loop[uv].uv = (loop.vert.co.x / 3.5, .5 + loop.vert.co.y / 2)
    obj = finish(bm, "Bilge")
    for p in obj.data.polygons:
        if p.normal.z < 0:
            p.flip()
    return obj


def lantern():
    """Storm lantern on an iron arm. Zero is where the arm meets its own thin pole, which is tied to a post; the lantern hangs at x = 0.3. Returns metal and glass."""
    metal, glass = [], []

    def turned(parts, rows, n=10, x=.30):
        bm, rings = bmesh.new(), []
        for r, z in rows:
            rings.append([bm.verts.new((x + r * math.cos(a), r * math.sin(a), z)) for a in np.arange(n) * tau / n])
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        bm.faces.new(rings[0])
        bm.faces.new(rings[-1])
        parts.append(finish(bm, "turned"))

    def bar(a, b, thick=.009):
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        side = d.cross(Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0))).normalized()
        up, bm = side.cross(d), bmesh.new()
        ends = [[bm.verts.new(p + (side * math.cos(q) + up * math.sin(q)) * thick) for q in np.arange(4) * tau / 4] for p in (a, b)]
        for i in range(4):
            bm.faces.new((ends[0][i], ends[0][(i + 1) % 4], ends[1][(i + 1) % 4], ends[1][i]))
        metal.append(finish(bm, "bar", smooth=False))

    turned(metal, [(.078, -.42), (.085, -.40), (.085, -.35), (.060, -.335), (.048, -.32)])
    turned(metal, [(.052, -.155), (.066, -.145), (.050, -.115), (.034, -.105), (.034, -.085), (.012, -.07)])
    turned(glass, [(.044, -.32), (.062, -.28), (.066, -.24), (.058, -.19), (.046, -.155)])
    for k in range(4):
        a = k * tau / 4 + .4
        x, y = .30 + .074 * math.cos(a), .074 * math.sin(a)
        bar((x, y, -.345), (x, y, -.145), .0045)
    bar((.30, -.085, -.36), (.30, -.05, -.05), .004)
    bar((.30, .085, -.36), (.30, .05, -.05), .004)
    bar((.30, -.05, -.05), (.30, .05, -.05), .004)
    bar((0, 0, -1.05), (0, 0, .10), .026)
    bar((-.04, 0, 0), (.33, 0, 0), .012)
    bar((0, 0, -.22), (.20, 0, 0), .009)
    out = {"Iron": join(metal, "Iron"), "Flame": join(glass, "Flame")}
    for obj in out.values():
        unwrap(obj, 60, .01)
    return out


def light(obj, share, end="-low"):
    """A version with fewer triangles for the distance and for phones. It uses the same picture."""
    low = obj.copy()
    low.data = obj.data.copy()
    low.name = low.data.name = obj.name + end
    bpy.context.scene.collection.objects.link(low)
    modify(low, "DECIMATE", ratio=share)
    return low


def thin(sticks):
    """Every second stick. Each one has six points of its own."""
    low = sticks.copy()
    low.data = sticks.data.copy()
    bpy.context.scene.collection.objects.link(low)
    bm = bmesh.new()
    bm.from_mesh(low.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index // 6 % 2], context="VERTS")
    bm.to_mesh(low.data)
    bm.free()
    return low


def boat():
    """Front half of a clinker boat, bow along +X, broken at the near end. Keel near z = 0."""
    rng = np.random.default_rng(3)
    length, strakes = 3.5, 7

    hull = lines

    parts = []
    for side in (-1, 1):
        for k in range(strakes):
            bm = bmesh.new()
            start = [.02, .10, .0, .14, .05, .17, .03][k] * 1.2 + rng.uniform(0, .05) + (.06 if side > 0 else 0)
            cols, rows = 11, []
            for i in range(cols):
                t = start + (1 - start) * i / (cols - 1)
                g0, g1 = k / strakes, (k + 1.12) / strakes
                # Torn ends: each edge of a plank breaks at its own place.
                t0, t1 = (t + rng.uniform(-.035, .035), t + rng.uniform(-.045, .045)) if i == 0 else (t, t)
                row = []
                for tt, g, out in ((t0, g0, .022), (t1, min(1, g1), 0.0)):
                    for depth in (0, .030):
                        x, y, z = hull(min(1, tt), g, depth - out)
                        row.append(bm.verts.new((x, side * y, z)))
                rows.append(row)
            for a, b in zip(rows, rows[1:]):
                for p, q in ((0, 2), (2, 3), (3, 1), (1, 0)):
                    bm.faces.new((a[p], b[p], b[q], a[q]))
            bm.faces.new((rows[0][0], rows[0][1], rows[0][3], rows[0][2]))
            for _ in range(3):  # splinters at the break
                g = (k + rng.uniform(.1, .95)) / strakes
                t = start + rng.uniform(0, .02)
                a, b = hull(t, g, .006), hull(t, min(1, g + .035), .012)
                tip = hull(t - rng.uniform(.03, .09), min(1, max(.01, g + rng.uniform(-.02, .03))), .01)
                root = a + [0, -.02, .008]
                vs = [bm.verts.new((q[0], side * q[1], q[2])) for q in (a, b, root, tip)]
                for p, q in ((0, 1), (1, 2), (2, 0)):
                    bm.faces.new((vs[p], vs[q], vs[3]))
            parts.append(finish(bm, "plank", smooth=False))

    def stick(path, w, h, up=(0, 0, 1)):
        path = np.asarray(path, float)
        bm = bmesh.new()
        rows = []
        for p, d in zip(path, np.gradient(path, axis=0)):
            side = np.cross(d, up)
            side /= np.linalg.norm(side)
            top = np.cross(side, d)
            top /= np.linalg.norm(top)
            rows.append([bm.verts.new(p + s * side * w / 2 + q * top * h / 2) for s, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        for a, b in zip(rows, rows[1:]):
            for j in range(4):
                bm.faces.new((a[j], b[j], b[(j + 1) % 4], a[(j + 1) % 4]))
        bm.faces.new(rows[0])
        bm.faces.new(rows[-1])
        parts.append(finish(bm, "stick", smooth=False))

    for side in (-1, 1):
        for t in (.20, .34, .48, .62, .75, .86):
            stick([hull(t, g, .045) * [1, side, 1] for g in (.02, .12, .3, .55, .8, 1.0)], .05, .045, up=(1, 0, 0))
        stick([hull(t, 1) * [1, side, 1] + [0, 0, .012] for t in np.linspace(.07 if side < 0 else .17, 1, 12)], .11, .055)
        stick([hull(t, .60, .05) * [1, side, 1] for t in np.linspace(.22, .9, 7)], .03, .06)
    stick([(length * t, 0, .03 + .16 * max(0, t - .72) ** 1.5 * 4) for t in np.linspace(0, .97, 8)], .07, .10)
    stem = [hull(1, g) * [1, 0, 1] + [.02, 0, 0] for g in (.01, .4, .8, 1.0)]
    stick([*stem, stem[-1] + [.03, 0, .17]], .11, .11, up=(0, 1, 0))
    for t, w in ((.56, .24), (.83, .18)):
        _, y, z = hull(t, .66, .04)
        stick([(length * t, -y, z), (length * t, 0, z + .004), (length * t, y, z)], w, .035)
    for y in (-.42, -.21, 0, .21, .42):  # bottom boards
        stick([(length * t, y, .125 + .05 * abs(y)) for t in np.linspace(rng.uniform(.06, .20), .78 - abs(y) * .35, 4)], .17, .022)
    whole = join(parts, "Boat")
    p = points(whole)
    attribute(whole, "grain", p + [60, 4, 0])
    outside = np.clip((np.abs(p[:, 1]) - .2) * 3, 0, 1)
    attribute(whole, "care", np.stack([np.clip(.95 - p[:, 2] * 1.5, .15, 1) * (.35 + .65 * outside), np.clip(1.1 - p[:, 2] * 1.6, .2, 1), np.zeros(len(p))], 1))
    unwrap(whole, 50, .003)
    return whole


# ---------- driftwood ----------

LIMBS = [  # x, y, z, radius
    [(-1.9, -.1, .16, .25), (-1.4, .0, .27, .30), (-.8, .05, .42, .27), (-.2, .06, .60, .22), (.35, .0, .74, .185), (.9, -.12, .80, .15),
     (1.5, -.2, .72, .12), (2.1, -.16, .62, .09), (2.7, -.05, .50, .06), (3.2, .03, .42, .03)],
    [(.1, .04, .68, .18), (.42, .12, 1.02, .13), (.66, .16, 1.34, .085), (.80, .20, 1.62, .03)],
    [(-1.1, .02, .34, .20), (-.5, -.42, .22, .16), (.2, -.72, .17, .12), (.9, -.86, .20, .085), (1.45, -.98, .16, .05), (1.8, -1.1, .20, .02)],
    [(.2, -.72, .17, .09), (.62, -.60, .36, .06), (1.0, -.52, .50, .03), (1.2, -.50, .58, .015)],
    [(1.0, -.13, .80, .10), (1.34, .08, 1.04, .07), (1.62, .20, 1.30, .04), (1.75, .22, 1.46, .015)],
    [(1.6, -.2, .71, .08), (2.0, -.48, .60, .05), (2.45, -.66, .40, .02)],
    [(2.2, -.14, .60, .06), (2.6, .16, .70, .04), (2.95, .30, .78, .015)],
    [(-1.5, .02, .26, .22), (-1.9, .36, .14, .16), (-2.25, .60, .06, .08), (-2.5, .72, .02, .03)],
    [(-1.5, -.02, .26, .20), (-2.05, -.36, .12, .15), (-2.45, -.62, .05, .07), (-2.7, -.7, .02, .025)],
    [(-1.7, .0, .30, .20), (-2.15, .04, .34, .12), (-2.5, .02, .46, .05), (-2.62, .0, .56, .02)],
    [(-.6, .05, .48, .15), (-.72, .20, .82, .08), (-.80, .28, 1.06, .03)],
    [(-.2, .02, .58, .12), (-.1, -.12, .92, .05), (-.06, -.16, 1.12, .02)],
]


def driftwood():
    """Bleached trunk with roots and branches, melted into one skin. Lies along +X. Returns the rough and the light mesh."""
    rng = np.random.default_rng(9)
    skeleton, shells = [], []
    for limb in map(np.array, LIMBS):
        t = np.linspace(0, len(limb) - 1, (len(limb) - 1) * 6 + 1)
        i = np.minimum(t.astype(int), len(limb) - 2)
        f = (t - i)[:, None]
        slope = np.gradient(limb, axis=0)
        q = ((1 + 2 * f) * (1 - f) ** 2 * limb[i] + f * (1 - f) ** 2 * slope[i] + f * f * (3 - 2 * f) * limb[i + 1] + f * f * (f - 1) * slope[i + 1])
        q[:, 3] = np.maximum(.012, q[:, 3])
        q[2:, :3] += rng.normal(0, .014, (len(q) - 2, 3))
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q[:, :3], axis=0), axis=1))]) + rng.uniform(0, 20)
        along = np.gradient(q[:, :3], axis=0)
        along /= np.linalg.norm(along, axis=1)[:, None]
        skeleton.append(np.concatenate([q, s[:, None], along], 1))
        bm = bmesh.new()
        rows = []
        for (x, y, z, r), d in zip(q, along):
            side = np.cross(d, [0, 0, 1])
            side /= np.linalg.norm(side)
            up = np.cross(side, d)
            rows.append([bm.verts.new(np.array([x, y, z]) + r * (1 + .10 * math.sin(3 * a + s[0])) * (math.cos(a) * side + math.sin(a) * up))
                         for a in np.arange(14) * tau / 14])
        for a, b in zip(rows, rows[1:]):
            for j in range(14):
                bm.faces.new((a[j], b[j], b[(j + 1) % 14], a[(j + 1) % 14]))
        bm.faces.new(rows[0])
        bm.faces.new(rows[-1])
        shells.append(finish(bm, "limb"))
    for k in range(18):  # snapped twigs
        line = skeleton[int(rng.choice([0, 0, 1, 2, 4, 5]))]
        row = line[int(rng.integers(len(line) // 3, len(line) - 1))]
        d = Vector(rng.normal(0, 1, 3) + [.9, 0, .5]).normalized()
        bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=max(.02, row[3] * .45), radius2=.005, depth=rng.uniform(.14, .34))
        o = bpy.context.object
        o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
        o.location = Vector(row[:3]) + d * (row[3] + .05)
        settle(o)
        shells.append(o)
    rough = join(shells, "drift")
    modify(rough, "REMESH", mode="VOXEL", voxel_size=.017)
    modify(rough, "SMOOTH", factor=.5, iterations=4)
    nodes = np.concatenate(skeleton)
    p = points(rough)
    near = np.empty(len(p), int)
    for i in range(0, len(p), 4000):
        near[i:i + 4000] = (np.linalg.norm(p[i:i + 4000, None] - nodes[None, :, :3], axis=2) / (nodes[None, :, 3] + .05)).argmin(1)
    n = nodes[near]
    off = p - n[:, :3]
    along = (off * n[:, 5:]).sum(1)
    across = off - along[:, None] * n[:, 5:]
    angle = np.arctan2(across[:, 2], across[:, 1] + across[:, 0] * .3)
    grain = np.stack([n[:, 4] + along, np.cos(angle) * .16, np.sin(angle) * .16], 1)
    attribute(rough, "grain", grain)
    attribute(rough, "care", np.stack([np.clip(.75 - p[:, 2] * 2.2, 0, .8) * np.clip(-.4 - p[:, 0] * .6, 0, 1), np.clip(.9 - p[:, 2] * 3, 0, 1), np.zeros(len(p))], 1))
    light = rough.copy()
    light.data = rough.data.copy()
    bpy.context.scene.collection.objects.link(light)
    # Furrows along the fibre and one knot hole.
    normal = np.empty(len(p) * 3, np.float32)
    rough.data.vertices.foreach_get("normal", normal)
    normal = normal.reshape(-1, 3)
    depth = np.array([abs(fbm((g[0] * .9, g[1] * 15, g[2] * 15), 1, 3, 3)) for g in grain])
    hole = np.linalg.norm((p - [-.52, -.21, .50]) * [1, 1, 1.1], axis=1)
    push = (.5 - np.minimum(1, depth * 2.4)) * .022 - .11 * np.exp(-(hole / .062) ** 4) + .022 * np.exp(-((hole - .105) / .03) ** 2)
    rough.data.vertices.foreach_set("co", (p + normal * push[:, None]).astype(np.float32).ravel())
    rough.data.update()
    light.data.calc_loop_triangles()
    modify(light, "DECIMATE", ratio=2600 / len(light.data.loop_triangles))
    light.name = light.data.name = "Driftwood"
    for poly in (*light.data.polygons, *rough.data.polygons):
        poly.use_smooth = True
    unwrap(light, 66, .004)
    return rough, light


# ---------- crab nest ----------

def dome(a, r):
    """Height of the nest over the mud. The way in faces -Y."""
    h = .44 * max(0, 1 - (abs(r) / .76) ** 2.0) ** .85
    return h * (1 + .07 * math.sin(3 * a + 1) + .05 * math.sin(7 * a))


def steep(a, r):
    return (dome(a, r + .02) - dome(a, r - .02)) / .04


def nest():
    """Heap of broken reed over a burrow. Returns the heap made of thousands of sticks and the light skin below it."""
    rng = np.random.default_rng(14)
    bm = bmesh.new()
    n, rows = 44, []
    for r in (.18, .34, .46, .54, .60, .65, .70, .75, .86):
        rows.append([bm.verts.new((r * math.cos(a), r * math.sin(a), dome(a, r) - (.04 if r > .8 else 0))) for a in np.arange(n) * tau / n])
    top = bm.verts.new((0, 0, .44))
    for i in range(n):
        bm.faces.new((top, rows[0][i], rows[0][(i + 1) % n]))
        for a, b in zip(rows, rows[1:]):
            bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    # The burrow: everything near its mouth is pushed in.
    for v in bm.verts:
        d = math.hypot(v.co.x / .19, (v.co.z - .13) / .16)
        if v.co.y < -.1 and d < 1:
            v.co.y += .36 * max(0, 1 - max(.45, d) ** 5)
    skin = finish(bm, "Nest")
    unwrap(skin, 80, .004)
    sticks = bmesh.new()
    for k in range(3400):
        a, r = rng.uniform(0, tau), .82 * math.sqrt(rng.random())
        x, y, z = r * math.cos(a), r * math.sin(a), dome(a, r)
        if abs(x) < .19 and y < -.35 and z < .30:
            continue
        slope = Vector((-steep(a, r) * math.cos(a), -steep(a, r) * math.sin(a), 1)).normalized()
        turn = a + rng.normal(0, .75) + (math.pi / 2 if k % 3 == 0 else 0)
        d = Vector((math.cos(turn), math.sin(turn), 0))
        d = (d - slope * d.dot(slope)).normalized()
        side = slope.cross(d)
        half, wide = rng.uniform(.07, .24), rng.uniform(.0035, .0085) * (1.8 if k % 9 == 0 else 1)
        c = Vector((x, y, z)) + slope * rng.uniform(-.012, .022)
        vs = [sticks.verts.new(c + d * s * half + (side * math.cos(q * tau / 3) + slope * math.sin(q * tau / 3)) * wide * w - slope * .25 * half * half)
              for s, w in ((-1, .8), (1, .5)) for q in range(3)]
        for q in range(3):
            sticks.faces.new((vs[q], vs[3 + q], vs[3 + (q + 1) % 3], vs[(q + 1) % 3]))
    heap = finish(sticks, "heap", smooth=False)
    count = len(heap.data.vertices)
    attribute(heap, "tone", np.repeat(rng.random((count // 6, 3)), 6, 0))
    earth = skin.copy()
    earth.data = skin.data.copy()
    bpy.context.scene.collection.objects.link(earth)
    attribute(earth, "tone", np.full((len(earth.data.vertices), 3), -1.0))
    return join([heap, earth], "heap"), skin


def loose_sticks():
    """Real sticks that stand out from the heap and break its outline."""
    rng = np.random.default_rng(15)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    for k in range(300):
        long, foot, arch = k % 4 == 0, k % 4 == 1, k >= 280
        a, r = rng.uniform(0, tau), rng.uniform(.62, .92) if foot else rng.uniform(.08, .70)
        if arch:  # sticks laid over the way in
            a, r = -math.pi / 2 + (k - 290) * .030, .47 + .008 * abs(k - 290)
        x, y, z = r * math.cos(a), r * math.sin(a), dome(a, r)
        if abs(x) < .34 and y < -.22 and not arch:
            continue
        turn, half = a + rng.normal(0, .9), rng.uniform(.14, .28)
        if long:  # whole reed stalks that stick out on both sides
            turn, half = a + math.pi / 2 + rng.normal(0, .7), rng.uniform(.30, .55)
        if foot:
            turn, half = a + rng.normal(0, .45), rng.uniform(.14, .34)
        if arch:
            turn, half = a + math.pi / 2 + rng.normal(0, .5), .18
        tip = (0 if foot else steep(a, min(r, .68)) * math.cos(turn - a) * (.55 if long else .9)) + rng.normal(0, .13)
        d = Vector((math.cos(turn), math.sin(turn), tip)).normalized()
        side = d.cross(Vector((0, 0, 1))).normalized()
        up = side.cross(d)
        c, w = Vector((x, y, z + rng.uniform(.012, .060))), rng.uniform(.0045, .0095) * (1.25 if long else 1)
        c.z = max(c.z, .02 + abs(d.z) * half * .8)
        ends = [[bm.verts.new(c + d * s * half + (side * math.cos(q * tau / 3) + up * math.sin(q * tau / 3)) * w * (1 if s < 0 else .6)) for q in range(3)]
                for s in (-1, 1)]
        u, v = rng.uniform(0, .5), rng.integers(8) / 8
        for q in range(3):
            f = bm.faces.new((ends[0][q], ends[1][q], ends[1][(q + 1) % 3], ends[0][(q + 1) % 3]))
            for loop, (a1, b1) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
                loop[uv].uv = (u + a1 * .5, v + .012 + b1 * .1)
    return finish(bm, "Sticks", smooth=False)


def shells():
    """Mussel and cockle halves and one snail, for the top of a nest and the mud before it."""
    rng = np.random.default_rng(16)
    parts = []

    def shell(size, place, turn, tilt, u, deep=.28):
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new("UVMap")
        n, rows = 10, []
        for r, z in ((.45, deep * .86), (.82, deep * .42), (1.0, 0.0)):
            rows.append([bm.verts.new((r * math.cos(a) * 1.22 + .12 * (1 - r), r * math.sin(a) * (1 - .12 * math.cos(a)), z)) for a in np.arange(n) * tau / n])
        top = bm.verts.new((.12, 0, deep))
        faces = [bm.faces.new((top, rows[0][i], rows[0][(i + 1) % n])) for i in range(n)]
        for a, b in zip(rows, rows[1:]):
            faces += [bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n])) for i in range(n)]
        for f in faces:
            for loop in f.loops:
                q = loop.vert.co
                loop[uv].uv = ((u + .5 + q.x * .38) / 4, .5 + q.y * .44)
        bmesh.ops.scale(bm, vec=(size, size, size), verts=bm.verts)
        o = finish(bm, "shell")
        o.location, o.rotation_euler = place, (tilt[0], tilt[1], turn)
        settle(o)
        parts.append(o)

    for k, (x, y, s) in enumerate([(.03, -.05, .135), (-.20, -.17, .105), (.23, -.15, .115), (-.12, .19, .095), (.17, .20, .105), (.38, -.20, .090),
                                   (-.40, -.12, .095), (.43, .10, .075), (-.36, .22, .080), (-.02, .42, .090), (.24, -.36, .070)]):
        a, r = math.atan2(y, x), math.hypot(x, y)
        # Tilted with the slope of the heap before it is turned, which is close enough for things this small.
        shell(s, (x, y, dome(a, r) + .042), 0, (math.atan(steep(a, r) * math.sin(a)), -math.atan(steep(a, r) * math.cos(a))), k % 3)
    for x, y, s, u in ((-.30, -.92, .095, 0), (.30, -.88, .065, 1), (.50, -.78, .055, 2), (.12, -1.00, .05, 1), (-.62, -.66, .065, 2)):
        shell(s, (x, y, .008), rng.uniform(0, tau), (rng.normal(0, .1), rng.normal(0, .1)), u)
    for k in range(6):  # snail: a coil of shrinking balls
        a, r = k * 1.15, .05 * .80 ** k
        bpy.ops.mesh.primitive_uv_sphere_add(segments=7, ring_count=4, radius=r * .8)
        o = bpy.context.object
        o.location = (.36 + r * math.cos(a), -1.0 + r * math.sin(a), .035 + k * .008)
        for d in o.data.uv_layers.active.data:
            d.uv = (.76 + d.uv[0] * .22, .1 + .8 * d.uv[1])
        settle(o)
        bpy.ops.object.shade_smooth()
        parts.append(o)
    return join(parts, "Shells")
