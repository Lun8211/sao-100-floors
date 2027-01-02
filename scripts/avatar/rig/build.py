"""Builds the "Standard 65" humanoid rig (issue #668): 65 joints straight from standard.json, one plain test skin, and controllers in an armature of their own.

blender -b --factory-startup --python-exit-code 1 -P scripts/avatar/rig/build.py -- OUT_DIR [BLEND_DIR]
Writes OUT_DIR/rig.glb, rig.glb.avatar.json, bones.json and BLEND_DIR/rig.blend (default: OUT_DIR). Needs only the files next to this script.
"""
import hashlib
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
import controls  # noqa: E402
import fit  # noqa: E402
import poses  # noqa: E402

STANDARD = "e592126fb3e1e317bc1ed8257e99edaf7d663cc5293d8def878c808d564a01dd"
KEEP = .75  # share of triangles left after thinning
SKIN, TOP, SHORTS, TRIM = (.80, .74, .68), (.42, .49, .56), (.20, .24, .30), (.90, .88, .84)
WHITE, IRIS, RIM, PUPIL, HAIR = (.95, .95, .94), (.36, .46, .52), (.17, .22, .27), (.06, .07, .09), (.30, .27, .25)


def blender(p):
    """glTF axes to Blender axes."""
    return np.c_[p[:, 0], -p[:, 2], p[:, 1]]


def standard():
    data = (HERE / "standard.json").read_bytes()
    if hashlib.sha256(data).hexdigest() != STANDARD:
        raise SystemExit("standard.json is not the agreed version")
    return json.loads(data)["bones"]


# ---------- skin ----------


def loops(f):
    """The open borders of a mesh as sets of points."""
    e, n = fit.edges(f)
    open_, group = e[n == 1], {}
    for v in open_.ravel():
        group[v] = v

    def root(v):
        while group[v] != v:
            v = group[v]
        return v
    for a, b in open_:
        group[root(a)] = root(b)
    out = {}
    for v in group:
        out.setdefault(root(v), []).append(v)
    return [np.array(sorted(v)) for v in out.values()]


def tidy(p, f, w):
    """Drops points that nothing uses."""
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    used, f = np.unique(f, return_inverse=True)
    return p[used], f.reshape(-1, 3), w[used]


def weld(p, f, w):
    """Joins points split for textures, then the cuts at neck, wrists and ankles. The line between the lips stays open."""
    _, first, same = np.unique((p * 1e5).round().astype(int), axis=0, return_index=True, return_inverse=True)
    p, f, w = tidy(p[first], same.ravel()[f], w[first])
    rings, goal = loops(f), np.arange(len(p))
    for i, ring in enumerate(rings):
        for other in rings[:i]:
            far = np.linalg.norm(p[ring][:, None] - p[other][None], axis=2)
            near = far.min(1) < .0015
            goal[ring[near]] = other[far.argmin(1)[near]]
    p, f, w = tidy(p, goal[f], w)
    for ring in loops(f):
        if len(ring) == 4:  # a small hole at the nape
            mid, out = p[ring].mean(0), fit.normals(p, f)[ring].mean(0)
            side = fit.unit(p[ring[0]] - mid)
            turn = np.arctan2((p[ring] - mid) @ np.cross(out, side), (p[ring] - mid) @ side)
            a, b, c, d = ring[np.argsort(turn)]
            f = np.r_[f, [[a, b, c], [a, c, d]]]
    return p, f, w


def thin(p, f, w, order):
    """Fewer triangles where nothing bends; the head and the hands keep theirs."""
    m = bpy.data.meshes.new("thin")
    m.from_pydata(blender(p).tolist(), [], f.tolist())
    o = bpy.data.objects.new("thin", m)
    bpy.context.collection.objects.link(o)
    for i, n in enumerate(order):
        g = o.vertex_groups.new(name=n)
        for v in np.flatnonzero(w[:, i] > 0):
            g.add([int(v)], float(w[v, i]), "REPLACE")
    hands = sum(w[:, i] for i, n in enumerate(order) if any(k in n for k in ("Hand", "Thumb", "Index", "Middle", "Ring", "Little")))
    free = np.where((p[:, 1] > 1.5) | (np.abs(p[:, 0]) > .56), 0, 1 - np.clip(hands, 0, 1))
    g = o.vertex_groups.new(name="free")
    for v, x in enumerate(free):
        g.add([v], float(x), "REPLACE")
    d = o.modifiers.new("thin", "DECIMATE")
    d.ratio, d.vertex_group, d.vertex_group_factor, d.use_symmetry, d.symmetry_axis = KEEP, "free", 1.0, True, "X"
    t = o.modifiers.new("tri", "TRIANGULATE")
    t.keep_custom_normals = False
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    r = e.to_mesh()
    q = np.array([v.co for v in r.vertices])
    p = np.c_[q[:, 0], q[:, 2], -q[:, 1]]
    f = np.array([list(x.vertices) for x in r.polygons])
    w = np.zeros((len(p), len(order)))
    for v in r.vertices:
        for x in v.groups:
            if x.group < len(order):
                w[v.index, x.group] = x.weight
    e.to_mesh_clear()
    bpy.data.objects.remove(o)
    bpy.data.meshes.remove(m)
    return tidy(p, f, w / w.sum(1, keepdims=True))


def jaw(p, f, chin, mouth):
    """How much of each point follows the jaw: all of the chin, none of the upper lip, a smooth change between."""
    x, y, z = p.T
    fixed, value = (y > mouth + .004) | (z < .02) | (y < chin - .012), np.zeros(len(p))
    low = (np.abs(x) < .02) & (y < chin + .012) & (z > .06)
    fixed, value = fixed | low, np.where(low, 1.0, value)
    middle = p[f].mean(1)
    for ring in loops(f):
        if len(ring) > 12 and np.ptp(p[ring, 1]) < .004 and abs(p[ring, 1].mean() - mouth) < .01:
            for v in ring:
                below = middle[(f == v).any(1), 1].mean() < y[v]
                corner = 1 - fit.ease(.55, 1, abs(x[v]) / np.abs(x[ring]).max())
                fixed[v], value[v] = True, .85 * corner if below else 0
    e, _ = fit.edges(f)
    n = np.bincount(e.ravel(), minlength=len(p))
    for _ in range(300):
        s = np.bincount(e[:, 0], value[e[:, 1]], len(p)) + np.bincount(e[:, 1], value[e[:, 0]], len(p))
        value = np.where(fixed, value, s / np.maximum(n, 1))
    return value


def lashes(p, f):
    """A dark line along the upper edge of each eye, so that the plain face reads as a face."""
    points, faces = [], []
    n = fit.normals(p, f)
    for ring in loops(f):
        c = p[ring].mean(0)
        if len(ring) < 16 or abs(c[0]) < .02:
            continue
        ring = ring[np.argsort(p[ring, 0] * np.sign(c[0]))]
        inner, outer = p[ring[0]], p[ring[-1]]
        level = inner[1] + (outer[1] - inner[1]) * (p[ring, 0] - inner[0]) / (outer[0] - inner[0])
        ring = np.r_[ring[0], [v for v, l in zip(ring[1:-1], level[1:-1]) if p[v, 1] > l], ring[-1]]
        t = np.linspace(0, 1, len(ring))
        thick = .0042 * np.sin(np.pi * np.clip(t * .8 + .12, 0, 1)) ** .8
        a = p[ring] + n[ring] * .0008 - (0, .0004, 0)
        b = a + np.c_[np.sign(c[0]) * .5 * thick * t, thick, 0 * t] + n[ring] * .0006
        base = sum(map(len, points))
        points += [a, b]
        k = len(ring)
        for i in range(k - 1):
            q = [base + i, base + i + 1, base + k + i + 1, base + k + i]
            q = q if c[0] > 0 else q[::-1]
            faces += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
    return np.concatenate(points), np.array(faces)


def garment(p, arm, T):
    """Distance in metres to the edge of the painted underlayer, above 0 inside it: a T-shirt with a round neck, and shorts."""
    neck = np.minimum(np.linalg.norm((p - (0, 1.478, .014)) / (1.1, 1, 1), axis=1) - .088, 1.49 - p[:, 1])
    sleeve = np.full(len(p), .2)
    for s in "LR":
        way = T["Forearm" + s] - T["Arm" + s]
        sleeve = np.where(p[:, 0] * way[0] > 0, .12 - (p - T["Arm" + s]) @ fit.unit(way), sleeve)
    return np.minimum(neck, np.where(arm > .3, sleeve, p[:, 1] - .665))


def cut(p, f, w, d):
    """Splits the triangles along d = 0, so that the edge of the underlayer is a clean line. Gives the points, triangles and weights, and d at the new points."""
    d = np.where(np.abs(d) < .0008, 0, d)
    p, w, d, new, out = list(p), list(w), list(d), {}, []

    def between(a, b):
        key = min(a, b), max(a, b)
        if key not in new:
            a, b = key
            t = d[a] / (d[a] - d[b])
            new[key] = len(p)
            p.append(p[a] + (p[b] - p[a]) * t), w.append(w[a] + (w[b] - w[a]) * t), d.append(0.0)
        return new[key]
    for tri in f.tolist():
        side = [np.sign(d[v]) for v in tri]
        if -1 not in side or 1 not in side:
            out.append(tri)
        elif 0 in side:
            a, b, c = np.roll(tri, -side.index(0)).tolist()
            m = between(b, c)
            out += [[a, b, m], [a, m, c]]
        else:
            a, b, c = np.roll(tri, -next(k for k in range(3) if side[k] != side[k - 1] and side[k] != side[(k + 1) % 3])).tolist()
            m, n = between(a, b), between(a, c)
            out += [[a, m, n], [m, b, c], [m, c, n]]
    return np.array(p), np.array(out), np.array(w), np.array(d)


def skin(T, names):
    d = np.load(HERE / "base.npz")
    order = [str(n) for n in d["order"]]
    S = {str(n): v.astype(float) for n, v in zip(d["bones"], d["joints"])}
    centre = np.array([S["head"][0], 0, 0])
    S = {n: v - centre for n, v in S.items()}
    S["sole"] = float(d["Body_p"][:, 1].min())

    def part(*keys):
        size = np.cumsum([0] + [len(d[k + "_p"]) for k in keys])
        return (np.concatenate([d[k + "_p"] for k in keys]).astype(float) - centre, np.concatenate([d[k + "_f"].astype(int) + n for k, n in zip(keys, size)]),
                np.concatenate([d[k + "_w"] for k in keys]).astype(float))
    p, f, w = thin(*weld(*part("Body", "Face")), order)
    w /= w.sum(1, keepdims=True)
    p = fit.move(p, w, order, S, T)
    p[:, 1] = np.maximum(p[:, 1], 0)
    # the turn of the arms from the T pose leaves folds at the shoulders; the seat becomes one smooth form for the shorts
    near = np.zeros(len(p))
    for s in "LR":
        near = np.maximum(near, 1 - fit.ease(.05, .15, np.linalg.norm(p - T["Arm" + s] - (0, -.03, 0), axis=1)))
    p = fit.relax(p, f, near, 16)
    seat = (1 - fit.ease(.05, .10, np.abs(p[:, 0]))) * fit.ease(.76, .81, p[:, 1]) * (1 - fit.ease(.98, 1.04, p[:, 1]))
    p = fit.relax(p, f, seat, 40, None)
    collar = (1 - fit.ease(.07, .13, np.linalg.norm(p - (0, 1.39, .06), axis=1))) * (p[:, 1] < 1.47)
    p = fit.relax(p, f, collar, 16, None)
    for s, side in (("L", "left"), ("R", "right")):  # the skin between thumb and palm, and the seam at the wrist
        palm = 1 - fit.ease(.35, .9, sum(w[:, order.index(side + n + k)] for n in fit.FINGERS for k in fit.PHALANX if n + k != "ThumbProximal"))
        web = palm * (1 - fit.ease(.022, .042, np.linalg.norm(p - T["Thumb1" + s] - (0, .008, 0), axis=1)))
        wrist = palm * (1 - fit.ease(.038, .062, np.linalg.norm(p - T["Hand" + s] - (0, .002, .008), axis=1)))
        p = fit.relax(fit.relax(p, f, web, 9, None), f, wrist, 60)
    limb = [i for i, n in enumerate(order) if any(k in n for k in ("Arm", "Hand", "Thumb", "Index", "Middle", "Ring", "Little"))]
    for step in (0, .0025):  # the edge itself, and just outside it where the cloth begins to lift
        p, f, w, _ = cut(p, f, w, garment(p, w[:, limb].sum(1), T) + step)
    cloth = garment(p, w[:, limb].sum(1), T)
    p += fit.normals(p, f) * (.003 * fit.ease(-.0025, 0, cloth))[:, None]
    W = fit.weigh(p, w, order, T, names)
    crotch = (1 - fit.ease(.03, .08, np.abs(p[:, 0]))) * fit.ease(.74, .79, p[:, 1]) * (1 - fit.ease(.86, .93, p[:, 1]))
    W = fit.relax(W, f, crotch, 60, None)
    chin, mouth = p[(p[:, 2] > .08) & (p[:, 1] > 1.4)][:, 1].min(), fit.head(np.array([[0, 1.536, 0]]), S["head"])[0, 1]
    follow = jaw(p, f, chin, mouth) * W[:, names.index("Head")]
    W[:, names.index("Head")] -= follow
    W[:, names.index("Jaw")] += follow
    uv = np.c_[np.clip(.5 + cloth * 4, .02, .98), np.clip(.02 + (p[:, 1] - .6) * .46, .02, .48)]
    parts = [("Skin", p, f, W, uv)]

    def rigid(n, name):
        out = np.zeros((n, len(names)))
        out[:, names.index(name)] = 1
        return out
    lp, lf = lashes(p, f)
    parts.append(("Lash", lp, lf, rigid(len(lp), "Head"), np.tile([.9, .9], (len(lp), 1))))
    for key in ("White", "Iris", "Brow"):
        q, g, _ = part(key)
        _, first, same = np.unique((q * 1e5).round().astype(int), axis=0, return_index=True, return_inverse=True)
        q, g = q[first], same.ravel()[g]
        weight, uv = rigid(len(q), "Head"), np.zeros((len(q), 2))
        for s, sign in (("L", 1), ("R", -1)):
            at = q[:, 0] * sign > 0
            if key == "Brow":  # the sheet is as high as its picture; only a slim, level brow is wanted
                x, y = q[at, 0] * sign, q[at, 1]
                t = (x - x.min()) / np.ptp(x)
                rows = np.polyval(np.polyfit(x, y, 2), x)
                q[at, 1] = y.mean() + .002 + .003 * t + .003 * np.sin(np.pi * t) + (y - rows) * .22 * np.interp(t, [0, .15, .55, 1], [.7, 1, .8, .1])
                q[at, 2] += .0006
                uv[at] = .5, .9
            else:
                weight[at] = rigid(at.sum(), "Eye" + s)
                mid = (q[at].min(0) + q[at].max(0)) / 2
                r = np.linalg.norm((q[at] - mid)[:, :2] / (np.ptp(q[at], axis=0)[:2] / 2), axis=1)
                uv[at] = np.c_[.1 + 0 * r, .9 + 0 * r] if key == "White" else np.c_[np.clip(r * .9, .01, .99), .62 + 0 * r]
        parts.append((key, fit.head(q, S["head"]), g, weight, uv))
    return parts


# ---------- blender ----------


def picture():
    """One small picture for everything: the underlayer by distance to its edge and height, the iris by radius, flat fields."""
    n = 512
    v, u = np.mgrid[0:n, 0:n] / (n - 1)
    far, high = (u - .5) / 4, (v - .02) / .46 + .6
    rgb = np.empty((n, n, 3))

    def lay(colour, where):
        k = np.clip(where, 0, 1)[..., None]
        rgb[:] = rgb * (1 - k) + np.array(colour) * k
    rgb[:] = SKIN
    lay(TOP, far * 1200 + .5)
    lay(SHORTS, np.minimum(far * 1200 + .5, (.965 - high) * 300 + .5))
    lay(TRIM, np.minimum.reduce([far * 1200 + .5, 6 - far * 1200, (high - .97) * 300]))
    lay(TRIM, np.minimum.reduce([far * 1200 + .5, 1.8 - np.abs(high - .965) * 300]))
    iris = v > .5
    r = u / .9
    lay(IRIS, iris * 1.0)
    lay(RIM, iris * ((r - .72) * 12))
    lay(PUPIL, iris * ((.38 - r) * 20))
    for a, b, colour in ((0, .3, WHITE), (.3, .7, HAIR), (.7, 1.1, HAIR)):
        lay(colour, 1.0 * ((v > .75) & (u >= a) & (u < b)))
    image = bpy.data.images.new("rig", n, n)
    image.pixels.foreach_set(np.concatenate([rgb, np.ones((n, n, 1))], 2).astype("f4").ravel())
    image.file_format = "PNG"
    image.pack()
    return image


def rig(bones):
    data = bpy.data.armatures.new("Rig")
    o = bpy.data.objects.new("Rig", data)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT")
    for b in bones:
        # every joint points straight up with its Z to the front: that is what gives rotation 0 0 0 1 in glTF
        e = data.edit_bones.new(b["name"])
        e.head = Vector(blender(np.array([b["point"]]))[0])
        e.tail = e.head + Vector((0, 0, {"finger": .012, "face": .015, "twist": .03}.get(b["role"], .05)))
        e.align_roll((0, -1, 0))
        if b["parent"]:
            e.parent, e.use_connect = data.edit_bones[b["parent"]], False
    bpy.ops.object.mode_set(mode="OBJECT")
    data.display_type = "STICK"
    o.show_in_front = True
    return o


def main(out, keep):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bones = standard()
    names = [b["name"] for b in bones]
    T = {b["name"]: np.array(b["point"], float) for b in bones}
    body = rig(bones)
    points, faces, weights, uvs, normals, base = [], [], [], [], [], 0
    for name, p, f, w, uv in skin(T, names):
        print("part", name, len(p), "points", len(f), "triangles")
        points.append(p), faces.append(f + base), weights.append(w), uvs.append(uv), normals.append(fit.normals(p, f))
        base += len(p)
    p, f, w, uv, n = np.concatenate(points), np.concatenate(faces), fit.four(np.concatenate(weights)), np.concatenate(uvs), np.concatenate(normals)
    m = bpy.data.meshes.new("TestSkin")
    m.from_pydata(blender(p).tolist(), [], f.tolist())
    m.polygons.foreach_set("use_smooth", np.ones(len(f), bool))
    layer = m.uv_layers.new(name="UVMap")
    layer.data.foreach_set("uv", uv[f.ravel()].astype("f4").ravel())
    m.normals_split_custom_set_from_vertices(blender(n).tolist())
    material = bpy.data.materials.new("TestSkin")
    material.use_nodes = True
    shader = material.node_tree.nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value, shader.inputs["Metallic"].default_value = .75, 0
    image = material.node_tree.nodes.new("ShaderNodeTexImage")
    image.image = picture()
    material.node_tree.links.new(image.outputs["Color"], shader.inputs["Base Color"])
    m.materials.append(material)
    o = bpy.data.objects.new("TestSkin", m)
    bpy.context.collection.objects.link(o)
    for i, name in enumerate(names):
        g = o.vertex_groups.new(name=name)
        for v in np.flatnonzero(w[:, i] > 0):
            g.add([int(v)], float(w[v, i]), "REPLACE")
    o.parent = body
    o.modifiers.new("Rig", "ARMATURE").object = body
    out.mkdir(parents=True, exist_ok=True)
    keep.mkdir(parents=True, exist_ok=True)
    controls.attach(body)
    panel = bpy.data.texts.new("rig_ui.py")
    panel.from_string((HERE / "rig_ui.py").read_text(encoding="utf-8"))
    panel.use_module = True  # shows the panel at once where Blender is allowed to run scripts of a file
    # only the scene and that text: a normal save also stores the window layout, with folder names of this computer
    bpy.data.libraries.write(str(keep / "rig.blend"), {bpy.context.scene, panel}, path_remap="NONE", compress=True)
    poses.export(body, out / "rig.glb")
    used = dict(zip(names, (w > 0).sum(0).tolist()))
    (out / "bones.json").write_text(json.dumps(dict(
        profile="standard-65-rc1", standard_sha256=STANDARD, units="metre", up="+Y", forward="+Z", left="+X", rotation="0 0 0 1 (xyzw) for every joint at rest",
        bones=[dict(name=b["name"], parent=b["parent"], role=b["role"], world=b["point"], local=[round(a - c, 6) + 0.0 for a, c in zip(b["point"], T[b["parent"]] if b["parent"] else (0, 0, 0))],
                    points=used[b["name"]]) for b in bones]), indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    (out / "rig.glb.avatar.json").write_text(json.dumps(dict(
        id="standard_sample_a", profile="standard-65-rc1", sha256=hashlib.sha256((out / "rig.glb").read_bytes()).hexdigest(), owner="YiShan8787",
        source="65 joints: standard.json of standard-65-rc1. Test skin: Base_Male.vrm, exported by VRoidStudio-0.14.0, SHA-256 ab9af434a229283c192546486f9e6eb9cd855bf7d8d45b5037ac211938cb903c. Steps: docs/shared/avatar/submissions/README.md",
        credit="Rig sample: YiShan8787 with AI help. Base body: VRoid Project", license="CC0-1.0"), indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print("total", len(p), "points", len(f), "triangles,", (out / "rig.glb").stat().st_size, "bytes")


if __name__ == "__main__":
    to = [Path(a).resolve() for a in sys.argv[sys.argv.index("--") + 1:]]
    main(to[0], to[-1])
