"""Build reed.glb for the reed shore: plants as cut-out cards, solid things with baked paint, and the mud pictures.

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_024_reed.py [-- DIR]
Pictures that take minutes are kept in DIR when it is given and are used again. Empty it after a change to their paint."""
import json
import math
import struct
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "scripts"))
import floor_024_reed_paint as paint
import floor_024_reed_plants as plants
import floor_024_reed_props as props

tau = math.tau
keep = Path(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else None
work = keep or Path(tempfile.mkdtemp())


def once(name, make):
    """Arrays from DIR, or made now."""
    path = work / (name + ".npz")
    if keep and path.exists():
        return [v for _, v in sorted(np.load(path).items())]
    made = make()
    if keep:
        np.savez_compressed(path, *(np.asarray(a, np.float32) for a in made))
    return made


# ---------- cards ----------

class Cards:
    """Triangles of one plant model, with their own normals so that a stand is lit as one soft body."""

    def __init__(self):
        self.p, self.n, self.uv, self.c, self.f = [], [], [], [], []

    def sheet(self, rows, normals, uvs, shade):
        """Grid of points. Every entry of `rows` is a left and a right point."""
        start = len(self.p)
        for (a, b), n, (ua, ub), s in zip(rows, normals, uvs, shade):
            self.p += [a, b]
            self.n += [n, n]
            self.uv += [ua, ub]
            self.c += [s, s]
        for i in range(len(rows) - 1):
            k = start + 2 * i
            self.f += [(k, k + 1, k + 3), (k, k + 3, k + 2)]

    def mesh(self, name, material):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([tuple(map(float, p)) for p in self.p], [], self.f)
        uv = mesh.uv_layers.new(name="UVMap")
        flat = np.array(self.f).ravel()
        uv.data.foreach_set("uv", np.array(self.uv, np.float32)[flat].ravel())
        # Shade near the foot, which the light in the game cannot work out.
        tone = mesh.color_attributes.new("shade", "FLOAT_COLOR", "POINT")
        c = np.ones((len(self.p), 4), np.float32)
        c[:, :3] = np.array(self.c, np.float32)[:, None]
        tone.data.foreach_set("color", c.ravel())
        for p in mesh.polygons:
            p.use_smooth = True
        n = np.array(self.n, float)
        mesh.normals_split_custom_set_from_vertices((n / np.linalg.norm(n, axis=1)[:, None]).tolist())
        mesh.materials.append(material)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj


def corner(rect, u, v):
    """Point of a picture in the atlas, u from the left, v from the bottom."""
    x, y, w, h = rect
    return ((x + 1.5 + u * (w - 3)) / plants.SIZE, 1 - (y + 1.5 + (1 - v) * (h - 3)) / plants.SIZE)


def shade_at(z, inner=0.0):
    return (.34 + .66 * min(1, max(0, z) / 1.25) ** .8) * (1 - .25 * inner)


def stand(c, rng, kind, at, turn, rows, size=1.0, high=1.0, flip=False):
    """One picture of a few whole plants, leaning a little and bent at the top."""
    rect, (w, h) = plants.STANDS[kind]
    d, side = np.array([math.cos(turn), math.sin(turn), 0]), np.array([-math.sin(turn), math.cos(turn), 0])
    lean, bow = rng.normal(0, .05), rng.normal(0, .08)
    out = np.array([*at, 0]) / .42
    sheet, normals, uvs, shades = [], [], [], []
    for t in np.linspace(0, 1, rows):
        mid = np.array([*at, 0]) + (side * (lean * t + bow * t * t) + out * .13 * t ** 1.6) * h + [0, 0, t * h * high]
        half = d * w / 2 * size
        sheet.append((mid - half, mid + half))
        normals.append(out * .55 + [0, 0, .62 + .3 * t] + side * .15)
        uvs.append((corner(rect, float(flip), t), corner(rect, float(not flip), t)))
        shades.append(shade_at(t * h))
    c.sheet(sheet, normals, uvs, shades)


def blade(c, rng, at, z, heading, length, width, rise, droop, kind, cuts=5):
    """One real leaf that arches out of the stand."""
    rect = plants.LEAVES[kind]
    d, across = np.array([math.cos(heading), math.sin(heading), 0]), np.array([-math.sin(heading), math.cos(heading), 0])
    p, sheet, normals, uvs, shades = np.array([*at, z], float), [], [], [], []
    roll = rng.normal(0, .5)
    for i in range(cuts + 1):
        t = i / cuts
        a = rise - droop * t ** 1.5
        step = d * math.cos(a) + np.array([0, 0, math.sin(a)])
        if i:
            p = p + step * length / cuts
        up = np.array([0, 0, math.cos(a)]) - d * math.sin(a)
        side = across * math.cos(roll * t) + up * math.sin(roll * t)
        sheet.append((p - side * width / 2, p + side * width / 2))
        normals.append(up * .8 + d * .35 + [0, 0, .3])
        uvs.append((corner(rect, 0, t), corner(rect, 1, t)))
        shades.append(shade_at(p[2]))
    c.sheet(sheet, normals, uvs, shades)


def cane(c, rng, at, height, width=.011):
    """A single stem in front of the stand: two crossed strips. Returns its top."""
    lean = rng.normal(0, .07, 2) + np.array(at) * .30
    for turn in (0, math.pi / 2):
        d = np.array([math.cos(turn), math.sin(turn), 0])
        sheet, uvs = [], []
        rect = plants.STEMS[rng.integers(3)]
        for t in (0, .5, 1):
            mid = np.array([*at, 0]) + np.array([*lean, 0]) * height * t * t + [0, 0, height * t]
            w = d * width / 2 * (1 - .45 * t)
            sheet.append((mid - w, mid + w))
            uvs.append((corner(rect, 0, t), corner(rect, 1, t)))
        c.sheet(sheet, [np.array([*at, 0]) * 1.4 + [0, 0, .6]] * 3, uvs, [shade_at(0), shade_at(height / 2), 1])
    return np.array([*at, 0]) + np.array([*lean, 0]) * height + [0, 0, height]


def head(c, rng, at, kind, size=1.0):
    """A feathery head on two crossed cards. All heads of a stand hang to about the same side."""
    rect, (w, h) = plants.HEADS[kind]
    turn = rng.normal(0, .5)
    for k in (0, 1):
        d = np.array([math.cos(turn + k * 1.25), math.sin(turn + k * 1.25), 0])
        foot = at - np.array([0, 0, .055 * size])
        a, b = foot - d * w * .17 * size, foot + d * w * .83 * size
        top = np.array([0, 0, h * size])
        c.sheet([(a, b), (a + top, b + top)], [d * .3 + [0, 0, .9]] * 2, [(corner(rect, 0, 0), corner(rect, 1, 0)), (corner(rect, 0, 1), corner(rect, 1, 1))], [1.0, 1.0])


def reed(name, seed, high, material):
    """Near, middle and far model of a ragged group about 1.2 m wide. The far ones reuse the first cards, so a change is hard to see."""
    rng = np.random.default_rng(seed)
    count = 9
    spots = []
    for i in range(count):
        a, r = i * 2.4 + rng.uniform(0, .5), .40 * math.sqrt((i + .5) / count)
        spots.append((np.array([r * math.cos(a), r * math.sin(a)]), rng.uniform(0, math.pi), int((i + seed) % 5), bool(rng.integers(2)), [1, .74, .92, .60, .84, .66, .96, .55, .78][i] * high))
    near, mid, far = Cards(), Cards(), Cards()
    for i, (at, turn, kind, flip, tall) in enumerate(spots):
        stand(near, rng, kind, at, turn, 5, 1, tall, flip)
        if i < 5:
            stand(mid, rng, kind, at * 1.2, turn, 3, 1.08, tall, flip)
        if i < 3:
            stand(far, rng, kind, at * 1.1, i * math.pi / 3 + .3, 2, 1.25, tall, flip)
    for i in range(34):
        a, r = rng.uniform(0, tau), rng.uniform(.18, .44)
        blade(near, rng, (r * math.cos(a), r * math.sin(a)), rng.uniform(.25, 1.95) * high, a + rng.normal(0, .5), rng.uniform(.45, .85), rng.uniform(.020, .034),
              rng.uniform(.75, 1.2), rng.uniform(1.3, 2.7), int(rng.integers(8)))
    for i in range(9):
        a, r = rng.uniform(0, tau), rng.uniform(.28, .47)
        top = cane(near, rng, (r * math.cos(a), r * math.sin(a)), rng.uniform(1.5, 2.55) * high)
        head(near, rng, top, i % 4, rng.uniform(.75, 1.0))
        if i < 3:
            head(mid, rng, top, i % 4, 1.05)
    return [near.mesh(name, material), mid.mesh(name + "-mid", material), far.mesh(name + "-far", material)]


def grass(name, kind, material):
    c, (rect, (w, h)) = Cards(), plants.TUFTS[kind]
    for k in range(3):
        a = k * math.pi / 3 + .2
        d = np.array([math.cos(a), math.sin(a), 0]) * w / 2
        c.sheet([(-d - [0, 0, .02], d - [0, 0, .02]), (-d + [0, 0, h], d + [0, 0, h])], [[0, 0, 1]] * 2,
                [(corner(rect, 0, 0), corner(rect, 1, 0)), (corner(rect, 0, 1), corner(rect, 1, 1))], [.55, 1.05])
    return c.mesh(name, material)


def litter(name, kind, material):
    """Straw that lies flat. The game lets its points follow the ground."""
    c, (rect, (w, d)) = Cards(), plants.MATS[kind]
    for i in (0, 1):
        rows, uvs = [], []
        for j in range(3):
            y = (j / 2 - .5) * d
            rows.append((np.array([(i / 2 - .5) * w, y, 0]), np.array([((i + 1) / 2 - .5) * w, y, 0])))
            uvs.append((corner(rect, i / 2, j / 2), corner(rect, (i + 1) / 2, j / 2)))
        c.sheet(rows, [[0, 0, 1]] * 3, uvs, [.9] * 3)
    return c.mesh(name, material)


def fallen(material):
    """Reed that has come down: a low heap of stems, leaves and two heads."""
    c, rng = Cards(), np.random.default_rng(77)
    for i in range(40):
        a = rng.normal(.1, .42) + (math.pi if i % 5 == 0 else 0)
        x, y = rng.normal(0, .32) - .5 * math.cos(a), rng.normal(0, .26) - .5 * math.sin(a)
        z = rng.uniform(.02, .26) * math.exp(-(x * x + y * y) * .7)
        if i % 2:
            blade(c, rng, (x, y), z, a, rng.uniform(.6, 1.15), rng.uniform(.018, .03), rng.uniform(.0, .5), rng.uniform(.2, .8), int(rng.choice([0, 2, 4, 5, 6, 6])), 3)
        else:
            d, side = np.array([math.cos(a), math.sin(a), rng.uniform(-.06, .05)]), np.array([-math.sin(a), math.cos(a), 0])
            rect, length, p = plants.STEMS[i % 3], rng.uniform(.9, 1.7), np.array([x, y, z + .02])
            for across in (side, np.array([0, 0, 1.])):
                c.sheet([(p - across * .006, p + across * .006), (p + d * length - across * .004, p + d * length + across * .004)], [[0, 0, 1]] * 2,
                        [(corner(rect, 0, 0), corner(rect, 1, 0)), (corner(rect, 0, 1), corner(rect, 1, 1))], [.75, .95])
    for k, (x, y) in enumerate([(-.9, .12), (.95, -.2)]):
        rect, w, h = plants.HEADS[k][0], .2, .4
        p, d, s = np.array([x, y, .05]), np.array([1 - 2 * (k == 0), .3, .1]), np.array([.25, 1, .15])
        c.sheet([(p, p + s * w), (p + d * h, p + d * h + s * w)], [[0, 0, 1]] * 2, [(corner(rect, 0, 0), corner(rect, 1, 0)), (corner(rect, 0, 1), corner(rect, 1, 1))], [.9, .9])
    return c.mesh("Fallen", material)


# ---------- materials ----------

def image(name, pixels):
    h, w, depth = pixels.shape
    img = bpy.data.images.new(name, w, h, alpha=depth == 4)
    full = np.ones((h, w, 4), np.float32)
    full[:, :, :depth] = np.clip(pixels, 0, 1)
    img.pixels.foreach_set(full[::-1].ravel())
    img.pack()
    return img


def material(name, color, relief=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree, shader = mat.node_tree, mat.node_tree.nodes["Principled BSDF"]
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = color
    tree.links.new(tex.outputs["Color"], shader.inputs["Base Color"])
    shader.inputs["Roughness"].default_value = .85
    shader.inputs["Metallic"].default_value = 0
    if relief:
        bump, pic = tree.nodes.new("ShaderNodeNormalMap"), tree.nodes.new("ShaderNodeTexImage")
        pic.image = relief
        relief.colorspace_settings.name = "Non-Color"
        tree.links.new(pic.outputs["Color"], bump.inputs["Color"])
        tree.links.new(bump.outputs[0], shader.inputs["Normal"])
    else:
        clip = tree.nodes.new("ShaderNodeMath")
        clip.operation = "GREATER_THAN"
        clip.inputs[1].default_value = .4
        tree.links.new(tex.outputs["Alpha"], clip.inputs[0])
        tree.links.new(clip.outputs[0], shader.inputs["Alpha"])
    return mat


def solids():
    rng = np.random.default_rng(6)
    models = {f"Board_{'ABCDEF'[k]}": props.board(f"Board_{'ABCDEF'[k]}", rng) for k in range(props.BOARDS)}
    models |= {"Beam": props.beam(), "Post": props.post(), "Boat": props.boat()}
    models["Steps"], models["Rubble"] = props.steps()
    models["Rock_A"], models["Rock_B"] = props.boulder("Rock_A", 31, (.52, .42, .46), 3), props.boulder("Rock_B", 45, (.34, .28, .32), 3)
    for name in ("Steps", "Rubble", "Rock_A", "Rock_B"):
        props.unwrap(models[name], 62, .005)
    rough = {}
    rough["Driftwood"], models["Driftwood"] = props.driftwood()
    rough["Nest"], models["Nest"] = props.nest()
    models["Shells"] = props.shells()
    extra = {"Rope": props.rope(), "Sticks": props.loose_sticks(), "Bilge": props.bilge()} | props.lantern()
    for name, obj in (models | extra).items():
        obj.name = obj.data.name = name
        paint.place(obj, props.RECTS[name])
    return models, rough, extra


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    atlas, = once("plants", lambda: [plants.paint(work)])
    models, rough, extra = solids()
    pictures = once("bake", lambda: (lambda b: [b[k] for k in ("color", "rough", "normal", "ao")])(paint.bake(models, rough)))
    color, relief = paint.solid_maps(dict(zip(("color", "rough", "normal", "ao"), pictures)))
    mud = once("mud", paint.mud)
    for obj in rough.values():
        bpy.data.objects.remove(obj)
    things = [*models.values(), *extra.values()]
    solid = material("Solid", image("solid", color), image("solid_relief", half(relief)))
    for obj in things:
        obj.data.materials.clear()
        obj.data.materials.append(solid)
        for a in [a.name for a in obj.data.attributes if a.name in ("grain", "care", "tone")]:
            obj.data.attributes.remove(obj.data.attributes[a])
    # What always stands together is one model.
    props.join([models["Steps"], models["Rubble"]], "Steps")
    low = [props.light(models["Nest"], .4), props.light(models["Shells"], .5), props.thin(extra["Sticks"])]
    props.join(low, "Nest-low")
    props.join([models["Nest"], extra["Sticks"], models["Shells"]], "Nest")
    for name, share in (("Steps", .36), ("Boat", .40), ("Driftwood", .34), ("Post", .42), ("Rock_A", .40), ("Rock_B", .40), ("Rope", .35), ("Iron", .40)):
        props.light((models | extra)[name], share)
    for name, share in (("Nest", .17), ("Driftwood", .15), ("Post", .17), ("Steps", .15), ("Rock_A", .11), ("Rock_B", .11)):
        props.light(models[name], share, "-far")
    pebble = props.light(models["Rock_B"], .09)
    pebble.name = pebble.data.name = "Pebble"
    leafy = material("Reed", image("reed", atlas))
    for k, (seed, high) in enumerate([(1, 1.0), (2, .88), (8, 1.08)]):
        props.light(reed("Reed_" + "ABC"[k], seed, high, leafy)[0], .45)
    for k in (0, 1):
        grass("Tuft_" + "AB"[k], k, leafy)
        litter("Straw_" + "AB"[k], k, leafy)
    props.light(fallen(leafy), .35)
    bpy.ops.mesh.primitive_plane_add(size=1)
    sample = bpy.context.object
    sample.name = sample.data.name = "Mud"
    sample.data.materials.append(material("Mud", image("mud", mud[0]), image("mud_relief", mud[1])))


def half(pixels):
    h, w, d = pixels.shape
    return pixels.reshape(h // 2, 2, w // 2, 2, d).mean((1, 3))


def report(path):
    data = path.read_bytes()
    size = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + size])
    for mesh in doc["meshes"]:
        primitive, = mesh["primitives"]
        print(f"{mesh['name']:14} {doc['accessors'][primitive['indices']]['count'] // 3:6} triangles {doc['accessors'][primitive['attributes']['POSITION']]['count']:6} points")
    for img in doc["images"]:
        print(f"{img['name']:14} {doc['bufferViews'][img['bufferView']]['byteLength'] / 1000:7.0f} KB")
    print(f"{path.name} {len(data) / 1e6:.2f} MB")
    assert len(data) <= 3_000_000 and len(doc["materials"]) == 3
    assert all(doc["bufferViews"][img["bufferView"]]["byteLength"] <= 500_000 for img in doc["images"])
    assert next(m for m in doc["materials"] if m["name"] == "Reed")["alphaMode"] == "MASK"


if __name__ == "__main__":
    build()
    target = root / "docs/demos/floor-024/reed.glb"
    # The shade of the plants is wanted too, which the shared export leaves out.
    bpy.ops.export_scene.gltf(filepath=str(target), export_format="GLB", export_yup=True, export_animations=False, export_vertex_color="ACTIVE",
                              export_all_vertex_colors=False, export_image_format="WEBP", export_image_quality=72)
    report(target)
