"""The light bodies of the people of Floor 24, derived from their approved models.

  python scripts/build_floor_024_light_folk.py [name ...] [--tiers _low,_far] [--work FOLDER] [--blender PATH]

Three files per person, body, clothes and what he carries in one mesh with one material:
  <name>.glb       near on a laptop, at most 8,000 triangles
  <name>_low.glb   near on a phone, at most 3,000
  <name>_far.glb   beyond 15 m, under 1,000, with one small picture

The approved models are read from git (SOURCE_REV), so running this again never thins a model twice. Blender takes away what
no pose shows (the body under the clothes) and collapses edges, the eyes and the mouth least of all. Skeleton, clips, expressions and
colour pictures are carried over from the source; relief and gloss are halved, and Cheng and Hoen have no relief on the phone, where it
is as good as flat. The far body has the colours alone, at 256 pixels. All of them take about five minutes, the first run (which looks
for what no pose shows) about ten more; give names to rebuild a few, and --tiers to leave
the near bodies as they are.

An apron over a skirt must not let the skirt through while its wearer walks: the light bodies lose the apron's lining and the skirt right
under it, and the strip of skirt at the hem moves with the apron. scripts/test_floor_024_light_folk.mjs looks at the whole walk."""
import argparse
import io
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
FLOOR = "docs/demos/floor-024/"
SOURCE_REV = "920f9ccf"
FOLK = [f"folk_{n}" for n in ("baker", "child", "elder", "elder_man", "elder_woman", "ferry", "fisher", "flower", "guard", "herbalist", "kid_boy", "kid_girl",
                              "matron", "mender", "merchant", "porter")]
STAFF = ["npc_cheng", "npc_hoen", "npc_daiheng", "npc_qianxu"]
SAME_LAYOUT = [*FOLK, "npc_cheng", "npc_hoen"]  # whose former light file has a smaller picture of the same layout
CROWD = ["crowd_f1", "crowd_f2", "crowd_m1", "crowd_m2"]
# The crowd does not blink, which is how the eyes of the others are found.
CROWD_FACES = {"f": dict(eye=(0, 1.427, .071), apart=.142), "m": dict(eye=(0, 1.621, .088), apart=.156)}
# The guard of the teleport gate is a shared statue of 46,000 triangles without bones; this floor gets its own light bodies of him.
STATUES = {"npc_gate_guard": ("docs/shared/models/npcs/npc_town_gate_guard.glb", dict(eye=(-.035, .775, .14), apart=.13))}
# How strongly the head resists the thinning, how much of that is left for the middle of the face (0 freezes it), and how many triangles
# the eyes and the mouth keep; they are thinned to that share first and by themselves, so that neither the face nor the body eats up the other.
CARE = {"": (.012, .0, 2000), "_low": (.006, .0, 700), "_far": (.004, .02, 0)}
# Round thin things, by a point on them: a collapse makes wedges and needles of them, so the light bodies have them swept anew along
# their middle, with so many pieces along and corners round.
BASKET = dict(at=(.26, 1.082, .114), along=10, corners=3)
SWEPT = {"folk_flower": [BASKET], "folk_elder_woman": [BASKET], "folk_matron": [BASKET], "folk_kid_girl": [dict(at=(-.19, .802, .085), along=10, corners=3)],
         "folk_elder": [dict(at=(-.252, .25, .328), along=5, corners=4, plain=True)], "folk_elder_man": [dict(at=(-.25, .5, .3), along=5, corners=4, plain=True)]}
# Things that are thinned by themselves to a share of their own, for the phone and for afar.
SHARES = {"npc_hoen": [dict(at=(.18, 1.7, 0), _low=420, _far=110), dict(at=(.099, 1.69, 0), _low=130, _far=40, out=.004)]
            + [dict(at=(x, 1.625, .108), _far=36) for x in (-.032, .032)],
          "crowd_m1": [dict(at=(0, 1.783, 0), _far=70), dict(at=(0, 1.65, .156), _far=30)]}
SHARES["folk_elder"] = [dict(at=(0, 1.59, .157), _low=70, _far=30)]
# Head and ears, whose few triangles would else turn to spikes.
SHARES["crowd_f1"] = SHARES["crowd_f2"] = [dict(at=(0, 1.39, .073), _far=110), dict(at=(.104, 1.443, 0), _far=8), dict(at=(-.104, 1.443, 0), _far=8)]
SHARES["folk_mender"] = [dict(at=(0, 1.719, 0), _far=40), dict(at=(.27, .012, .06), _low=12, _far=12), dict(at=(.285, .434, .08), _low=12, _far=12)] + [
    dict(at=(x, 0, z), _low=12) for x in (-.22, .28) for z in (-.333, .077)]  # his cap, and his seat with its four legs
SHARES["folk_kid_girl"] = [dict(at=(-.219, .53, .214), _far=40), dict(at=(-.23, .61, -.025), _far=20)]
SHARES["folk_herbalist"] = [dict(at=(-.274, 1.45, 0), _far=70)]
SHARES["folk_merchant"] = [dict(at=(-.228, 1.66, 0), _far=70)]
SHARES["crowd_m2"] = SHARES["crowd_m1"]
# Whose hair, ears or cap a collapse pulls out into spikes on the far body.
SPIKY = ["folk_elder_woman", "folk_matron", "crowd_f1", "crowd_f2"]
# Their aprons have a lining a millimetre beneath the cloth, which on a light body comes through it; the skirt fills the place behind.
APRONS = ["folk_matron", "folk_baker", "folk_flower", "folk_elder_woman"]
# Who wears one layer of skirt under another; on the rest, taking out what lies under a cuff or a boot only opens gaps.
LAYERED = [*APRONS, "npc_qianxu", "crowd_f1", "crowd_f2"]
TIERS = {"": 7800, "_low": 2950, "_far": 950}
TYPES = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
SIZES = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


# ---------- the glTF file ----------

class Glb:
    def __init__(self, data):
        n = struct.unpack("<I", data[12:16])[0]
        self.json = json.loads(data[20:20 + n])
        self.bin = data[28 + n:]

    def view(self, i):
        v = self.json["bufferViews"][i]
        at = v.get("byteOffset", 0)
        return self.bin[at:at + v["byteLength"]]

    def read(self, i):
        a = self.json["accessors"][i]
        width, kind = SIZES[a["type"]], np.dtype(TYPES[a["componentType"]])
        out = np.zeros((a["count"], width), kind)
        if "bufferView" in a:
            v = self.json["bufferViews"][a["bufferView"]]
            step = v.get("byteStride", kind.itemsize * width)
            raw = np.frombuffer(self.view(a["bufferView"]), np.uint8)[a.get("byteOffset", 0):]
            rows = np.lib.stride_tricks.as_strided(raw, (a["count"], kind.itemsize * width), (step, 1))
            out = np.ascontiguousarray(rows).view(kind).reshape(-1, width).copy()
        if "sparse" in a:
            s = a["sparse"]
            at = np.frombuffer(self.view(s["indices"]["bufferView"])[s["indices"].get("byteOffset", 0):], TYPES[s["indices"]["componentType"]], s["count"])
            out[at] = np.frombuffer(self.view(s["values"]["bufferView"])[s["values"].get("byteOffset", 0):], kind, s["count"] * width).reshape(-1, width)
        if a.get("normalized"):
            out = out.astype(np.float32) / np.iinfo(kind).max
        return out


def gather(glb):
    """All skinned meshes of a person as one: points, normals, uv, joints, weights, triangles and the moves of the expressions."""
    g, parts, names = glb.json, [], []
    for node in g["nodes"]:
        if "mesh" in node:
            mesh = g["meshes"][node["mesh"]]
            for n in mesh.get("extras", {}).get("targetNames", []):
                if n not in names:
                    names.append(n)
            parts += [(node, mesh, p) for p in mesh["primitives"]]
    out, base = {k: [] for k in ("p", "n", "uv", "j", "w", "f", *names)}, 0
    for node, mesh, prim in parts:
        a = prim["attributes"]
        p, normal = glb.read(a["POSITION"]), glb.read(a["NORMAL"])
        if "skins" not in g:
            out["j"].append(np.zeros((len(p), 4), np.uint8))
            out["w"].append(np.tile([1.0, 0, 0, 0], (len(p), 1)))
        elif "JOINTS_0" in a:
            out["j"].append(glb.read(a["JOINTS_0"]))
            out["w"].append(glb.read(a["WEIGHTS_0"]))
        else:
            # A thing that hangs on a bone becomes part of the skin of that bone.
            at = next(i for i, n in enumerate(g["nodes"]) if g["nodes"].index(node) in n.get("children", []))
            joint = g["skins"][0]["joints"].index(at)
            inverse = glb.read(g["skins"][0]["inverseBindMatrices"])[joint].reshape(4, 4).T
            to = np.linalg.inv(inverse) @ matrix(node.get("translation", [0, 0, 0]), node.get("rotation", [0, 0, 0, 1]), node.get("scale", [1, 1, 1]))
            p, normal = (p @ to[:3, :3].T + to[:3, 3]).astype(np.float32), (normal @ to[:3, :3].T).astype(np.float32)
            out["j"].append(np.tile([joint, 0, 0, 0], (len(p), 1)))
            out["w"].append(np.tile([1.0, 0, 0, 0], (len(p), 1)))
        out["n"].append(normal)
        out["uv"].append(glb.read(a["TEXCOORD_0"]))
        out["p"].append(p)
        out["f"].append(glb.read(prim["indices"]).reshape(-1, 3).astype(np.int64) + base)
        own = mesh.get("extras", {}).get("targetNames", [])
        for n in names:
            out[n].append(glb.read(prim["targets"][own.index(n)]["POSITION"]) if n in own else np.zeros_like(p))
        base += len(p)
    out = {k: np.concatenate(v) for k, v in out.items()}
    if "skins" in g:
        out["f"] = outward(out)
    return out, names


def matrix(t, r, s):
    x, y, z, w = r
    out = np.eye(4)
    out[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                            [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * s
    out[:3, 3] = t
    return out


def pieces(triangles, count):
    """A number per point: the same for everything that hangs together."""
    label = np.arange(count)
    while True:
        least, now = label[triangles].min(1), label.copy()
        for k in range(3):
            np.minimum.at(now, triangles[:, k], least)
        now = now[now]
        if (now == label).all():
            return label
        label = now


def outward(data):
    """The strands of hair are wound inside out in the sources, so that only the inside of their far wall is drawn; what looks for
    hidden faces would take them for hidden. A piece with an inward volume, most of whose faces turn against their light, is turned round."""
    p, f = data["p"].astype(float), data["f"]
    _, to = np.unique(np.round(p / 2e-5).astype(np.int64), axis=0, return_inverse=True)
    label = pieces(to.ravel()[f], len(p))[to.ravel()[f][:, 0]]
    turn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    size = np.maximum(np.bincount(label, minlength=len(p)), 1)
    middle = np.stack([np.bincount(label, p[f].mean(1)[:, k], len(p)) / size for k in range(3)], 1)
    volume = np.bincount(label, ((p[f[:, 0]] - middle[label]) * turn).sum(1), len(p))
    against = np.bincount(label, (turn * data["n"][f].mean(1)).sum(1) < 0, len(p)) / size
    return np.where(((volume < 0) & (against > .5))[label][:, None], f[:, ::-1], f)


def poses(glb, walk=3):
    """Joint matrices in a few moments of every clip, to see which faces ever show."""
    if "skins" not in glb.json:
        return np.eye(4)[None, None]
    g, skin = glb.json, glb.json["skins"][0]
    inverse = glb.read(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
    parent = {c: i for i, n in enumerate(g["nodes"]) for c in n.get("children", [])}
    out = []
    for clip, moments in (("Idle", 1), ("Walk", walk), ("Talk", 2), ("Wave", 1)):
        anim = next((a for a in g["animations"] if a["name"] == clip), None)
        if not anim:
            continue
        for m in range(moments):
            local = {i: dict(t=n.get("translation", [0, 0, 0]), r=n.get("rotation", [0, 0, 0, 1]), s=n.get("scale", [1, 1, 1])) for i, n in enumerate(g["nodes"])}
            for c in anim["channels"]:
                key = {"translation": "t", "rotation": "r", "scale": "s"}.get(c["target"]["path"])
                if key:
                    v = glb.read(anim["samplers"][c["sampler"]]["output"])
                    local[c["target"]["node"]][key] = v[int((m + .5) / moments * (len(v) - 1))]

            def world(i):
                own = matrix(local[i]["t"], local[i]["r"], local[i]["s"])
                return world(parent[i]) @ own if i in parent else own
            out.append(np.stack([world(j) for j in skin["joints"]]) @ inverse)
    return np.stack(out)


def write(glb, names, body, path, picture=None, most=1024):
    """The source with its meshes replaced by one light body. `picture`: edge in pixels of its one picture; else each keeps its own, of `most` pixels."""
    from PIL import Image
    g, views, blob = json.loads(json.dumps(glb.json)), [], bytearray()

    def view(data):
        while len(blob) % 4:
            blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data)})
        blob.extend(data)
        return len(views) - 1

    accessors = []

    def put(array, kind, bounds=False):
        a = {"bufferView": view(array.tobytes()), "componentType": {np.dtype(v): k for k, v in TYPES.items()}[array.dtype], "count": len(array), "type": kind}
        if bounds:
            a |= {"min": array.min(0).tolist(), "max": array.max(0).tolist()}
        accessors.append(a)
        return len(accessors) - 1

    def carry(i):
        old = glb.json["accessors"][i]
        return put(glb.read(i), old["type"], "min" in old)

    weights = np.round(body["w"] * 255)
    weights[np.arange(len(weights)), weights.argmax(1)] += 255 - weights.sum(1)
    prim = {"attributes": {"POSITION": put(body["p"].astype(np.float32), "VEC3", True), "NORMAL": put(body["n"].astype(np.float32), "VEC3"),
                           "TEXCOORD_0": put(body["uv"].astype(np.float32), "VEC2"), "JOINTS_0": put(body["j"].astype(np.uint8), "VEC4"),
                           "WEIGHTS_0": put(weights.astype(np.uint8), "VEC4")},
            "indices": put(body["f"].astype(np.uint16).reshape(-1, 1), "SCALAR"), "material": 0}
    accessors[prim["attributes"]["WEIGHTS_0"]]["normalized"] = True
    still = "skins" not in g
    if still:
        del prim["attributes"]["JOINTS_0"], prim["attributes"]["WEIGHTS_0"]
    mesh = {"name": "Body", "primitives": [prim]}
    if names:
        prim["targets"] = [{"POSITION": put(body[n].astype(np.float32), "VEC3", True)} for n in names]
        mesh |= {"extras": {"targetNames": names}, "weights": [0] * len(names)}

    # One node draws the person; the nodes of what he carried stay as empty names, so that no index in the file moves.
    drawn = [i for i, n in enumerate(g["nodes"]) if "mesh" in n]
    keep = next((i for i in drawn if g["nodes"][i]["name"] == "Body"), drawn[0])
    for i in drawn:
        g["nodes"][i].pop("mesh")
        g["nodes"][i].pop("skin", None)
        g["nodes"][i].pop("weights", None)
    g["nodes"][keep] |= {"mesh": 0} | ({} if still else {"skin": 0})
    g["meshes"] = [mesh]
    for key in ("extensionsUsed", "extensionsRequired"):
        g[key] = [e for e in g.get(key, []) if e == "EXT_texture_webp"]
    if not still:
        g["skins"] = [glb.json["skins"][0] | {"inverseBindMatrices": carry(glb.json["skins"][0]["inverseBindMatrices"])}]
    done = {}
    for a in g.get("animations", []):
        a["channels"] = [c for c in a["channels"] if c["target"]["node"] == keep or c["target"]["node"] not in drawn]
        for s in a["samplers"]:
            for end in ("input", "output"):
                if s[end] not in done:
                    done[s[end]] = carry(s[end])
                s[end] = done[s[end]]

    material = g["materials"][0]
    if picture:
        # The far body: its colours only.
        pbr = material["pbrMetallicRoughness"]
        texture = g["textures"][pbr["baseColorTexture"]["index"]]
        source = texture.get("extensions", {}).get("EXT_texture_webp", {}).get("source", texture.get("source"))
        image = Image.open(io.BytesIO(glb.view(glb.json["images"][source]["bufferView"]))).convert("RGB").resize((picture, picture), Image.LANCZOS)
        data = io.BytesIO()
        image.save(data, "WEBP", quality=86, method=6)
        rough = 1 if "metallicRoughnessTexture" not in pbr else .8
        for key in ("normalTexture", "occlusionTexture", "emissiveTexture"):
            material.pop(key, None)
        pbr.pop("metallicRoughnessTexture", None)
        pbr["baseColorTexture"] = {"index": 0}
        pbr.setdefault("metallicFactor", 0)
        pbr.setdefault("roughnessFactor", rough)
        g["textures"] = [texture | {"extensions": {"EXT_texture_webp": {"source": 0}}}]
        g["textures"][0].pop("source", None)
        g["images"] = [{"name": glb.json["images"][source].get("name", "color"), "mimeType": "image/webp", "bufferView": view(data.getvalue())}]
    else:
        # Colours as they are; relief and gloss at half the size, which pays for the pictures of the far bodies.
        texture = g["textures"][material["pbrMetallicRoughness"]["baseColorTexture"]["index"]]
        colour = texture.get("extensions", {}).get("EXT_texture_webp", {}).get("source", texture.get("source"))
        for i, (old, image) in enumerate(zip(glb.json["images"], g["images"])):
            data = bytes(glb.view(old["bufferView"]))
            pic = Image.open(io.BytesIO(data))
            edge = most if i == colour else most // 2
            if pic.width > edge:
                small = io.BytesIO()
                pic.convert("RGB").resize((edge, edge), Image.LANCZOS).save(small, "WEBP", quality=90, method=6)
                data = small.getvalue()
            image["bufferView"] = view(data)
    g["materials"] = [material]
    while len(blob) % 4:
        blob.append(0)
    g |= {"accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}
    g["asset"]["generator"] = "build_floor_024_light_folk.py"
    head = json.dumps(g, ensure_ascii=False, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(blob)) + struct.pack("<I4s", len(head), b"JSON") + head
                     + struct.pack("<I4s", len(blob), b"BIN\0") + bytes(blob))


# ---------- in Blender ----------

def covered(points, faces, only, near=.2):
    """Which faces lie close under another layer, straight out and tilted four ways, in every pose: the skirt under an apron. A
    glimpse under the hem is not worth them, since on a light body they come through the cloth above."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    under = only.copy()
    for p in points:
        tree = BVHTree.FromPolygons(p.tolist(), faces.tolist())
        a, b, c = (p[faces[:, k]] for k in range(3))
        n = np.cross(b - a, c - a)
        n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
        for i in np.flatnonzero(under):
            side = np.cross(n[i], [0, 1, 0])
            side /= max(np.linalg.norm(side), 1e-9)
            up = np.cross(side, n[i])
            start = Vector((a[i] + b[i] + c[i]) / 3 + n[i] * 4e-4)
            for tilt in (0 * up, .45 * side, -.45 * side, .45 * up, -.28 * up):
                if tree.ray_cast(start, Vector(n[i] + tilt).normalized(), near)[0] is None:
                    under[i] = False
                    break
    return under


def unlined(p, f):
    """Without the inner one of two large pieces of the same number of triangles that lie on each other."""
    _, to = np.unique(np.round(p / 2e-5).astype(np.int64), axis=0, return_inverse=True)
    label = pieces(to.ravel()[f], len(p))[to.ravel()[f][:, 0]]
    large = [(k, (label == k).sum(), np.ptp(p[f[label == k]].reshape(-1, 3), axis=0)) for k in np.unique(label)]
    large = [x for x in large if x[2][1] > .3 and x[2][0] > .3]
    lining = [a[0] for a in large for b in large if a[1] == b[1] and np.abs(a[2] - b[2]).max() < .02 and a[2][0] < b[2][0]]
    print("LIGHT", len(lining), "lining", flush=True)
    return f[~np.isin(label, lining)]


def overlapped(p, f, under, by=.045):
    """`under` without a strip at its edge: the cloth that shows goes on for a hand's breadth beneath the layer above it."""
    _, to = np.unique(np.round(p / 2e-5).astype(np.int64), axis=0, return_inverse=True)
    g = to.ravel()[f]
    low = np.full(g.max() + 1, np.inf)
    low[np.unique(g[~under])] = 0
    size = np.linalg.norm(p[f] - np.roll(p[f], 1, axis=1), axis=2)
    for _ in range(40):
        was = low.copy()
        for k in range(3):
            a, b = g[:, k], g[:, k - 1]
            np.minimum.at(low, a, was[b] + size[:, k])
            np.minimum.at(low, b, was[a] + size[:, k])
        if np.array_equal(was, low):
            break
    # Of skirts only: no sleeve, boot or stocking gets a strip.
    label, skirt = pieces(g, len(p))[g[:, 0]], np.zeros(len(f), bool)
    height = p[f].max((0, 1))[1]
    for piece in np.unique(label[under]):
        mine = label == piece
        q = p[f[mine]].reshape(-1, 3)
        skirt |= mine & bool(np.ptp(q[:, 0]) > height * .2 and np.ptp(q[:, 1]) > height * .2 and q[:, 1].min() < height * .4)
    return under & ((low[g].min(1) > by) | ~skirt)


def tucked(body, high, strip, near=.065, by=.03):
    """The `strip` moves with the layer above it from now on, a little beneath it. What is left of a skirt under the edge of another layer goes in a little, so that the edge does not cut into it."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    p, f = body["p"].astype(float), body["f"]
    tree = BVHTree.FromPolygons(p.tolist(), f.tolist())
    _, first, to = np.unique(np.round(p / 2e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    to, turn = to.ravel(), np.zeros((len(first), 3))
    out = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    for k in range(3):
        np.add.at(turn, to[f[:, k]], out)
    turn /= np.maximum(np.linalg.norm(turn, axis=1), 1e-12)[:, None]
    move, joints, weights = np.zeros((len(first), 3)), body["j"][first].copy(), body["w"][first].copy()
    for i in np.unique(to[f]):
        n, at = turn[i], p[first[i]]
        if strip[first[i]] and n @ n > .5:
            place, _, face, _ = tree.ray_cast(Vector(at + n * 5e-4), Vector(n), .2)
            if place is not None:
                corner = f[face][np.linalg.norm(p[f[face]] - np.array(place), axis=1).argmin()]
                joints[i], weights[i] = body["j"][corner], body["w"][corner]
                move[i] = np.array(place) - 1.5 * by * n - at
                continue
        # Not the soles nor the legs, whose skin lies far under the cloth.
        if at[1] < high and n @ n > .5 and abs(n[1]) < .8 and tree.ray_cast(Vector(at + n * 5e-4), Vector(n), near)[0] is not None:
            move[i] = -by * n
    return body | {"p": (p + move[to]).astype(body["p"].dtype), "j": joints[to], "w": weights[to]}


def held_back(out, poses, by=.012):
    """Where the `strip` of a skirt beneath another layer still comes through that layer in a step of the walk, its points go in, a
    little at a time; a triangle that comes through even then goes."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    p, f = out["p"].astype(float), out["f"]
    strip = out.pop("strip")
    under = strip[f].min(1) > .5
    some = strip[f].max(1) > .5
    _, to = np.unique(np.round(p / 2e-5).astype(np.int64), axis=0, return_inverse=True)
    to = to.ravel()
    free = np.zeros(to.max() + 1, bool)
    free[to[strip > .5]] = True
    spots = np.array([(1, 1, 1), (4, 1, 1), (1, 4, 1), (1, 1, 4), (3, 3, 1), (1, 3, 3), (3, 1, 3)]) / [[3], [6], [6], [6], [7], [7], [7]]
    for turn in range(6):
        through = np.zeros(len(f), bool)
        home = np.c_[p, np.ones(len(p))]
        for m in poses:
            q = np.einsum("nk,nkij,nj->ni", out["w"], m[out["j"]], home)[:, :3]
            tree = BVHTree.FromPolygons(q.tolist(), f.tolist())
            for i in np.flatnonzero(some & ~through):
                n = np.cross(q[f[i, 1]] - q[f[i, 0]], q[f[i, 2]] - q[f[i, 0]])
                n = Vector(n / max(np.linalg.norm(n), 1e-12))
                through[i] = any(tree.ray_cast(Vector(x) + n * 4e-4, n, .2)[0] is None for x in spots[spots @ strip[f[i]] > .55] @ q[f[i]])
        if not through.any() or turn == 5:
            break
        normal = np.zeros((len(free), 3))
        np.add.at(normal, to, out["n"])
        normal /= np.maximum(np.linalg.norm(normal, axis=1), 1e-9)[:, None]
        move = np.zeros(len(free), bool)
        move[to[f[through]]] = True
        p -= by * normal[to] * (move & free)[to][:, None]
    through &= under
    print("LIGHT", int(some.sum()), "in the strip,", int(through.sum()), "taken out", flush=True)
    return out | {"p": p, "f": f[~through]}


def inside_out(p, f, shown):
    """The faces of nearly closed pieces with an inward volume that no pose shows, such as the peak of a cap: the game draws the inside
    of their far wall, so they are seen after all once they are turned round."""
    _, to = np.unique(np.round(p / 2e-5).astype(np.int64), axis=0, return_inverse=True)
    g = to.ravel()[f]
    label = pieces(g, len(p))[g[:, 0]]
    turn = np.zeros(len(f), bool)
    for piece in np.unique(label):
        k = label == piece
        if k.sum() < 20 or shown[k].mean() > .1:
            continue
        t = p[f[k]] - p[f[k]].mean((0, 1))
        _, uses = np.unique(np.sort(np.concatenate([g[k][:, :2], g[k][:, 1:], g[k][:, ::2]]), 1), axis=0, return_counts=True)
        turn |= k & bool((uses == 1).mean() < .25 and (t[:, 0] * np.cross(t[:, 1], t[:, 2])).sum() < 0)
    return turn


def standing():
    """Where people look from: all round, from a little below to well above."""
    turn, rise = np.meshgrid(np.arange(12) * np.pi / 6 + .1, np.radians([-8, 12, 40]))
    return np.stack([np.cos(turn) * np.cos(rise), np.sin(rise), np.sin(turn) * np.cos(rise)], -1).reshape(-1, 3)


def piece_at(p, f, at):
    """The faces of the piece that has the point nearest to `at`."""
    _, to = np.unique(np.round(p / 2e-5).astype(np.int64), axis=0, return_inverse=True)
    g = to.ravel()[f]
    label = pieces(g, len(p))
    used = np.unique(f)
    return label[g[:, 0]] == label[to.ravel()[used[np.linalg.norm(p[used] - at, axis=1).argmin()]]]


def eyes(data, first):
    """The eyeballs, lashes and lids of a face with an expression, each with the few triangles it keeps from afar: without them the
    eyes are empty sockets, or look closed."""
    p, f = data["p"].astype(float), data["f"]
    move = np.linalg.norm(data[first], axis=1)
    lids = p[move > move.max() * .3]
    middle, apart = lids.mean(0), np.ptp(lids[:, 0])
    _, to = np.unique(np.round(p / 2e-5).astype(np.int64), axis=0, return_inverse=True)
    g = to.ravel()[f]
    label, found = pieces(g, len(p))[g[:, 0]], []
    for piece in np.unique(label):
        mine = label == piece
        q = p[f[mine]].reshape(-1, 3)
        if (np.abs(q - middle) < np.array([.6, .3, .5]) * apart).all():
            found.append((mine.sum(), q[:, 0].mean() > middle[0], mine))
    most = [max([size for size, side, _ in found if side == k], default=0) for k in (False, True)]
    return [(mine, 24 if size == most[side] else 8) for size, side, mine in found]


def strands(data, first):
    """The points of the loose pieces over a face (beard, fringe): the face and what `eyes` finds are worth sparing, they are not."""
    p, f = data["p"].astype(float), data["f"]
    move = np.linalg.norm(data[first], axis=1)
    lids = p[move > move.max() * .3]
    low = lids[:, 1].mean() - 2 * np.ptp(lids[:, 0])
    _, to = np.unique(np.round(p / 2e-5).astype(np.int64), axis=0, return_inverse=True)
    label = pieces(to.ravel()[f], len(p))[to.ravel()[f][:, 0]]
    above = [(int((label == k).sum()), k) for k in np.unique(label) if p[f[label == k]][:, :, 1].min() > low]
    keep = (label == max(above)[1]) | np.any([mine for mine, _ in eyes(data, first)], 0)
    loose = np.zeros(len(p), bool)
    loose[np.unique(f[~keep])] = True
    return loose


def sweep(data, spec):
    """The piece at `spec` drawn anew: its points are sorted by the way along it from one end, and each stretch gives a ring as wide."""
    import heapq
    p, f = data["p"].astype(float), data["f"]
    mine = piece_at(p, f, spec["at"])
    used = np.unique(f[mine])
    _, first, to = np.unique(np.round(p[used] / 2e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    q, back = p[used[first]], np.full(len(p), -1)
    back[used] = to.ravel()
    near = [set() for _ in q]
    for a, b, c in back[f[mine]]:
        near[a] |= {b, c}
        near[b] |= {a, c}
        near[c] |= {a, b}

    def way(start):
        far, heap = np.full(len(q), np.inf), [(0., int(start))]
        far[start] = 0
        while heap:
            d, i = heapq.heappop(heap)
            if d > far[i]:
                continue
            for k in near[i]:
                e = d + np.linalg.norm(q[i] - q[k])
                if e < far[k]:
                    far[k] = e
                    heapq.heappush(heap, (e, int(k)))
        return np.where(np.isfinite(far), far, 0)
    along = way(way(0).argmax())
    n, m = spec["along"], spec["corners"]
    fine = np.linspace(0, along.max(), 61)
    takes = [np.argsort(np.abs(along - x))[:max(6, int((np.abs(along - x) < along.max() / 60).sum()))] for x in fine]
    line = np.array([q[t].mean(0) for t in takes])
    line[0], line[-1] = q[along < 1e-3].mean(0), q[along > along.max() - 1e-3].mean(0)
    # The pieces are shortest where it bends most.
    stops = [0, 60]
    while len(stops) < n + 1:
        off = np.zeros(61)
        for a, b in zip(stops, stops[1:]):
            way_ = (line[b] - line[a]) / max(np.linalg.norm(line[b] - line[a]), 1e-9)
            d = line[a:b + 1] - line[a]
            off[a:b + 1] = np.linalg.norm(d - (d @ way_)[:, None] * way_, axis=1) + 1e-6 * np.minimum(np.arange(b - a + 1), np.arange(b - a, -1, -1))
        stops = sorted({*stops, int(off.argmax())})
    middles, rings = line[stops], [(line[k], takes[k]) for k in stops]
    steps = np.diff(middles, axis=0)
    steps /= np.maximum(np.linalg.norm(steps, axis=1), 1e-9)[:, None]
    tangents = np.concatenate([steps[:1], steps[:-1] + steps[1:], steps[-1:]])
    tangents /= np.maximum(np.linalg.norm(tangents, axis=1), 1e-9)[:, None]
    thick = []
    for (_, take), t, c in zip(rings, tangents, middles):
        off = q[take] - q[take].mean(0)
        off -= (off @ t)[:, None] * t
        thick.append(np.linalg.norm(off, axis=1).mean())
    thick = np.full(len(middles), np.median(thick)) * 1.15
    side = np.cross(tangents[0], [0.3, .2, 1.])
    points, normals = [], []
    for c, t, r in zip(middles, tangents, thick):
        side = side - (side @ t) * t
        side /= np.linalg.norm(side)
        other = np.cross(t, side)
        for k in range(m):
            out = side * np.cos(2 * np.pi * k / m) + other * np.sin(2 * np.pi * k / m)
            points.append(c + out * r)
            normals.append(out)
    faces = []
    for i in range(n):
        for k in range(m):
            a, b, c, d = i * m + k, i * m + (k + 1) % m, (i + 1) * m + k, (i + 1) * m + (k + 1) % m
            faces += [(a, b, d), (a, d, c)]
    points, faces = np.array(points), np.array(faces)
    # Weights, moves and the place in the picture from the nearest old point.
    like = used[first][np.linalg.norm(points[:, None] - q[None], axis=2).argmin(1)]
    size = len(p)
    if spec.get("plain"):  # one colour: long faces would else run across other parts of the picture
        wood = data["uv"][used[first][np.linalg.norm(q - middles.mean(0), axis=1).argmin()]]
    out = {k: np.concatenate([v, v[like]]) for k, v in data.items() if k != "f"}
    out["p"][size:], out["n"][size:] = points, normals
    if spec.get("plain"):
        out["uv"][size:] = wood
    out["f"] = np.concatenate([f[~mine], faces + size])
    return out, np.arange(len(out["f"])) >= (~mine).sum()


def seen(points, faces, two_sided, only=None, rays=None):
    """Which faces (of `only` these) can be looked at from outside in at least one of the poses."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    rng = np.random.default_rng(1)
    loose = rays is None
    if loose:
        rays = rng.normal(size=(14, 3))
        rays /= np.linalg.norm(rays, axis=1)[:, None]
    shown = np.zeros(len(faces), bool) if only is None else ~only
    for p in points:
        tree = BVHTree.FromPolygons(p.tolist(), faces.tolist())
        a, b, c = (p[faces[:, k]] for k in range(3))
        n = np.cross(b - a, c - a)
        n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
        for i in np.flatnonzero(~shown):
            for w in ((1, 1, 1), (4, 1, 1), (1, 4, 1), (1, 1, 4)):
                at = (a[i] * w[0] + b[i] * w[1] + c[i] * w[2]) / sum(w)
                for side in ((1, -1) if two_sided else (1,)):
                    out = n[i] * side
                    start = Vector(at + out * 4e-4)
                    for r in rays:
                        if not loose and r @ out < .05:
                            continue
                        d = r if r @ out > 0 else -r
                        if tree.ray_cast(start, Vector(d + out * .2 if loose else d), 3)[0] is None:
                            shown[i] = True
                            break
                    if shown[i]:
                        break
                if shown[i]:
                    break
    return shown if only is None else shown & only


def settle(data, q, tri, uv):
    """The picture slides a little with every collapse, which bends stripes and closes eyes. Each corner takes its place in the picture
    from the source again, looked up just inside its own triangle so that a seam keeps its two sides."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    p, f, was = data["p"].astype(float), data["f"], data["uv"].astype(float)
    tree = BVHTree.FromPolygons(p.tolist(), f.tolist())
    old, uv = uv, uv.copy()
    for i, t in enumerate(tri):
        middle, out = q[t].mean(0), np.cross(q[t[1]] - q[t[0]], q[t[2]] - q[t[0]])
        for k, v in enumerate(t):
            place, _, face, _ = tree.find_nearest(Vector(q[v] * .97 + middle * .03))
            a, b, c = p[f[face]]
            u, w = b - a, c - a
            turn = np.cross(u, w)
            if turn @ out <= 0:
                continue
            d = np.array(place) - a
            y, z = np.cross(d, w) @ turn / (turn @ turn), np.cross(u, d) @ turn / (turn @ turn)
            new = was[f[face]].T @ [1 - y - z, y, z]
            if np.linalg.norm(new - uv[i * 3 + k]) < .04:
                uv[i * 3 + k] = new
    # Corners that shared a place in the picture go on sharing one, or every triangle would need points of its own.
    _, to = np.unique(np.c_[tri.ravel(), np.round(old * 16384)].astype(np.int64), axis=0, return_inverse=True)
    to = to.ravel()
    return np.stack([np.bincount(to, uv[:, k]) for k in (0, 1)], 1)[to] / np.bincount(to)[to][:, None]


def light(data, names, *rest, target, frozen=None, shares=(), flex=None, loose=None, spiky=False):
    """`thin`, past which the `frozen` faces go as they are: even a collapse at the highest price takes some of them."""
    data.setdefault("strip", np.zeros(len(data["p"])))
    if frozen is None or not frozen.any():
        return thin(data, names, *rest, target, flex=flex, shares=shares, light=frozen is not None, loose=loose, spiky=spiky)
    out = thin(data | {"f": data["f"][~frozen]}, names, *rest, target - int(frozen.sum()), flex=flex, light=True, loose=loose, spiky=spiky,
               shares=[(mine[~frozen], stay) for mine, stay in shares])
    used, to = np.unique(data["f"][frozen], return_inverse=True)
    order = np.argsort(-data["w"][used], axis=1)[:, :4]
    own = {k: data[k][used] for k in ("p", "n", "uv", "strip", *names)} | {k: np.take_along_axis(data[k][used], order, 1) for k in ("j", "w")}
    own["w"] = own["w"] / own["w"].sum(1)[:, None]
    return {k: np.concatenate([out[k], own[k]]) for k in own} | {"f": np.concatenate([out["f"], to.reshape(-1, 3) + len(out["p"])])}


def thin(data, names, head, hands, face_care, core, share, face, target, shares=(), flex=None, light=False, loose=None, spiky=False):
    """Collapses edges until `target` triangles are left. `flex` is what two opposite strides add to each point: with it a cloth that is
    flat at rest but bends over the knee counts as bent, and keeps the points to bend with. Weights, moves and normals ride along as vertex groups, so they stay
    with their own layer of cloth or lid."""
    import bmesh
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    p, f = data["p"].astype(float), data["f"]
    joints = data["w"].shape[1]
    # One point per place: the file splits them along the seams of the picture.
    layer = np.round(np.c_[p, *[data[n] for n in names]] / 2e-5).astype(np.int64)
    _, first, to = np.unique(layer, axis=0, return_index=True, return_inverse=True)
    to = to.ravel()
    bones = int(data["j"].max()) + 1
    skin = np.zeros((len(p), bones))
    for k in range(joints):
        np.add.at(skin, (np.arange(len(p)), data["j"][:, k]), data["w"][:, k])
    normal = np.zeros((len(first), 3))
    np.add.at(normal, to, data["n"])
    even = np.linalg.norm(normal, axis=1) / np.bincount(to)
    normal /= np.maximum(np.linalg.norm(normal, axis=1), 1e-9)[:, None]
    q, skin = p[first], skin[first]
    reach = max([1e-6] + [np.abs(data[n]).max() for n in names])
    # The rest shape and the strides ride along too; what a collapse moves a point by is added to its place at rest.
    flex = np.zeros_like(p) if flex is None else flex
    bent = q + flex[first]
    both = np.concatenate([q, bent], 1)
    base, span = both.min(), np.ptp(both)
    extra = np.concatenate([normal * .5 + .5] + [data[n][first] / reach * .5 + .5 for n in names] + [(both - base) / span], 1)
    size = extra.shape[1]

    # How much a point may give: the face least, the rest of the head somewhat, the feet and the far side of everything freely.
    give = np.ones(len(q))
    core_only = np.zeros(len(q))
    if face_care:
        blink = np.linalg.norm(data[names[0]][first], axis=1) if names else np.zeros(len(q))
        lids = q[blink > blink.max() * .3] if blink.max() > 0 else None
        if face or lids is not None:
            eye, apart = (np.array(face["eye"]), face["apart"]) if face else (lids.mean(0), np.ptp(lids[:, 0]))
            low = eye - [0, apart * .48, 0]
            d = np.linalg.norm((q - low) / [apart * .78, apart * 1.02, apart * .8], axis=1)
            on = skin[:, head] > .5
            give = np.where(on, np.clip((d - .8) / .9, .0, 1) * .55 + core, 1)
            eyes = np.linalg.norm((q - eye) / [apart * .62, apart * .36, apart * .8], axis=1)
            mouth = np.linalg.norm((q - eye + [0, apart * .75, 0]) / [apart * .4, apart * .4, apart * .8], axis=1)
            core_only = (on & (np.minimum(eyes, mouth) < 1)).astype(float)
            give = np.where(core_only > 0, min(.02, core), give)

        if loose is not None:
            give, core_only = np.where(loose[first], 1, give), np.where(loose[first], 0, core_only)

        # A thin thing in the hand (a pole, a cane) would shrink to a needle.
        for hand in hands:
            at = q[skin[:, hand] > .5]
            if len(at):
                away = np.linalg.norm(q - np.median(at, 0), axis=1)
                give = np.where((skin[:, hand] > .9) & (away > .16), 0 if target < 1000 else np.minimum(give, .3), give)

    # `shares`: (faces, how many of them stay).
    alone = np.zeros((len(q), len(shares)))
    for k, (mine, _) in enumerate(shares):
        alone[np.unique(to[f[mine]]), k] = 1
        give[alone[:, k] > 0] = 0

    # A weight is only a price per length of an edge. On the light bodies it is set so high that what must stay does stay.
    if light and face_care:
        give, face_care = np.where(give > 0, 1 - (1 - give) * face_care, 0), 1.
    slight = 1. if light else 1e-6

    tri = to[f]
    ok = (tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])
    tri, corner = tri[ok], f[ok]
    me = bpy.data.meshes.new("Body")
    me.from_pydata(bent.tolist(), [], tri.tolist())
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", data["uv"][corner].astype(np.float32).ravel())
    obj = bpy.data.objects.new("Body", me)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    columns = np.concatenate([skin, extra, data["strip"][first][:, None], alone, core_only[:, None], give[:, None]], 1)
    for k in range(columns.shape[1]):
        obj.vertex_groups.new(name=str(k))
    bm = bmesh.new()
    bm.from_mesh(me)
    deform = bm.verts.layers.deform.verify()
    bm.verts.ensure_lookup_table()
    for v, row in zip(bm.verts, columns):
        slot = v[deform]
        for k in np.flatnonzero(row > 0):
            slot[int(k)] = float(row[k])
    bm.to_mesh(me)
    bm.free()
    count = len(me.polygons)

    def collapse(left, group, strength):
        mod = obj.modifiers.new("thin", "DECIMATE")
        mod.ratio = left / len(obj.data.polygons)
        mod.use_collapse_triangulate = True
        if strength:
            mod.vertex_group, mod.vertex_group_factor = str(group), strength
        bpy.ops.object.modifier_apply(modifier=mod.name)

    last = columns.shape[1] - 1
    inner = columns[:, last - 1][tri].min(1) > 0
    if share and inner.sum() > share:
        collapse(count - inner.sum() + share, last - 1, slight)
    for k, (_, stay) in enumerate(shares):
        group = last - 1 - len(shares) + k
        inner = alone[:, k][tri].min(1) > 0
        if inner.sum() > stay:
            collapse(len(obj.data.polygons) - inner.sum() + stay, group, slight)
    if count > target:
        collapse(target, last, face_care)
    me = obj.data
    q = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", q)
    q = q.reshape(-1, 3)
    got = np.zeros((len(q), columns.shape[1]))
    for v in me.vertices:
        for e in v.groups:
            got[v.index, e.group] = e.weight
    carried = got[:, bones + size - 6:bones + size] * span + base
    q = carried[:, :3] + q - carried[:, 3:]
    if spiky:
        from mathutils import Vector
        from mathutils.bvhtree import BVHTree
        tree = BVHTree.FromPolygons(p.tolist(), f.tolist())
        for i in np.flatnonzero(got[:, head] > .5):
            place, _, _, away = tree.find_nearest(Vector(q[i]))
            if away > .004:
                q[i] = place
    tri = np.empty(len(me.polygons) * 3, np.int64)
    me.polygons.foreach_get("vertices", tri) if all(len(x.vertices) == 3 for x in me.polygons) else None
    tri = tri.reshape(-1, 3)
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers[0].data.foreach_get("uv", uv)
    uv = settle(data, q, tri, uv.reshape(-1, 2))

    # The light falls as on the source, except across an edge that is sharp now.
    normal = got[:, bones:bones + 3] * 2 - 1
    normal /= np.maximum(np.linalg.norm(normal, axis=1), 1e-9)[:, None]
    flat = np.cross(q[tri[:, 1]] - q[tri[:, 0]], q[tri[:, 2]] - q[tri[:, 0]])
    area = np.linalg.norm(flat, axis=1)
    flat /= np.maximum(area, 1e-12)[:, None]
    around = [[] for _ in q]
    for i, t in enumerate(tri):
        for v in t:
            around[v].append(i)
    n = np.empty((len(tri) * 3, 3))
    for i, t in enumerate(tri):
        for k, v in enumerate(t):
            if normal[v] @ flat[i] > .35:
                n[i * 3 + k] = normal[v]
            else:
                mates = [j for j in around[v] if flat[j] @ flat[i] > .6] or [i]
                s = (flat[mates] * area[mates][:, None]).sum(0)
                n[i * 3 + k] = s / max(np.linalg.norm(s), 1e-12)
    skin = got[:, :bones]
    order = np.argsort(-skin, axis=1)[:, :4]
    w = np.take_along_axis(skin, order, 1)
    w /= w.sum(1)[:, None]
    if order.shape[1] < 4:
        pad = 4 - order.shape[1]
        order, w = np.pad(order, ((0, 0), (0, pad))), np.pad(w, ((0, 0), (0, pad)))
    order[w == 0] = 0
    v = tri.ravel()
    key = np.round(np.c_[v, uv * 16384, n * 200]).astype(np.int64)
    _, first, to = np.unique(key, axis=0, return_index=True, return_inverse=True)
    out = {"p": q[v[first]], "n": n[first], "uv": uv[first], "j": order[v[first]], "w": w[v[first]], "strip": got[v[first], bones + size], "f": to.reshape(-1, 3)}
    for k, name in enumerate(names):
        at = bones + 3 + k * 3
        move = (got[v[first], at:at + 3] * 2 - 1) * reach
        out[name] = np.where(np.abs(move) < reach * .004, 0, move)
    return out


def visible(job, data, points, two_sided, label, rows, rays=None):
    """The faces that show, with inside-out pieces turned round; what is found is kept in files beside the job."""
    keep = [job.with_name(job.name.replace(".in.npz", f".{label}{k}.npy")) for k in ("", "-turned")]
    shown = np.load(keep[0]) if keep[0].exists() else seen(points, data["f"], two_sided, rays=rays)
    np.save(keep[0], shown)
    turn = inside_out(data["p"].astype(float), data["f"], shown)
    f = np.where(turn[:, None], data["f"][:, ::-1], data["f"])
    again = np.load(keep[1]) if keep[1].exists() else seen(points, f, two_sided, turn, rays)
    np.save(keep[1], again)
    shown = (shown & ~turn) | again
    print("LIGHT", job.name.split(".")[0], label, len(f), "triangles,", int(shown.sum()), "ever seen", flush=True)
    # What touches a visible face stays too, so that no gap opens at the edge of the hair or a sleeve.
    _, to = np.unique(np.round(data["p"] / 2e-5).astype(np.int64), axis=0, return_inverse=True)
    faces = to.ravel()[f]
    for _ in range(rows):
        touched = np.zeros(to.max() + 1, bool)
        touched[faces[shown]] = True
        shown = shown | touched[faces].any(1)
    return data | {"f": f[shown]}


def in_blender(jobs):
    for job in map(Path, jobs):
        data = dict(np.load(job, allow_pickle=True))
        names, head, hands, tiers = list(data.pop("names")), int(data.pop("head")), data.pop("hands").tolist(), json.loads(str(data.pop("tiers")))
        matrices, walk, two_sided = data.pop("poses"), data.pop("walk"), bool(data.pop("two_sided"))
        face, name = json.loads(str(data.pop("face"))), job.name.split(".")[0]
        home = np.c_[data["p"], np.ones(len(data["p"]))]
        posed = lambda ms: [np.einsum("nk,nkij,nj->ni", data["w"], m[data["j"]], home)[:, :3] for m in ms]
        heavy, ready = len(data["f"]) > 60000, {}
        for tier, target in tiers.items():
            care, core, share = CARE[tier]
            if heavy:  # Cheng and Hoen: large hats and clothes, and a face whose picture carries it
                share = share * 3 // 5
            if name in CROWD:
                care = .012  # small ears and strands, which would turn to spikes
            if tier == "_far" and (face or name in FOLK):  # the crowd and the statue have few enough triangles in the face to keep most of them
                core, share = 0, 130 if face else 80
            if tier == "":
                body, shares, frozen, flex = visible(job, data, posed(matrices), two_sided, "seen", 2), [], None, None
            else:
                # The light bodies keep what shows from where people stand, over the whole walk: the skirt under an apron would
                # come through it, since the two no longer bend in the same places.
                flex = None
                body = ready.get("light") or visible(job, data, posed(walk), two_sided, "standing", 1, standing())
                if "light" not in ready:
                    if name in APRONS:
                        kept = {tuple(t) for t in np.sort(unlined(data["p"].astype(float), data["f"]), 1).tolist()}
                        body = body | {"f": np.array([t for t in body["f"].tolist() if tuple(sorted(t)) in kept])}
                if "light" not in ready and name in LAYERED:
                    # Only the skirts: a collar or a cuff would get a ragged edge.
                    height = body["p"][:, 1].max()
                    under = covered(posed(walk), body["f"], body["p"][body["f"]][:, :, 1].max(1) < height * .57)
                    all_under = under
                    under = overlapped(body["p"].astype(float), body["f"], under)
                    print("LIGHT", name, int(under.sum()), "covered", flush=True)
                    # Points of the strip alone, by their place, since the picture has them more than once.
                    _, to = np.unique(np.round(body["p"] / 2e-5).astype(np.int64), axis=0, return_inverse=True)
                    strip = np.ones(to.max() + 1)
                    strip[to.ravel()[body["f"][~all_under]]] = 0
                    body = tucked(body | {"f": body["f"][~under]}, height * .57, strip[to.ravel()]) | {"strip": strip[to.ravel()]}
                body = ready["light"] = {"strip": np.zeros(len(body["p"]))} | body
                frozen = np.zeros(len(body["f"]), bool)
                for spec in SWEPT.get(name, []):
                    # From the whole body, since a part of the ring may be hidden in the hand.
                    whole = data | {"strip": body["strip"]} | {"f": np.concatenate([body["f"][~piece_at(body["p"].astype(float), body["f"], spec["at"])],
                                                         data["f"][piece_at(data["p"].astype(float), data["f"], spec["at"])]])}
                    body, frozen = sweep(whole, spec)
                strides = [np.einsum("nk,nkij,nj->ni", body["w"], m[body["j"]], np.c_[body["p"], np.ones(len(body["p"]))])[:, :3] - body["p"] for m in walk[1:9]] if len(walk) > 8 else []
                if strides:
                    k = max(range(4), key=lambda k: np.abs(strides[k] - strides[k + 4]).sum())
                    flex = strides[k] + strides[k + 4]
                shares = eyes(body, names[0]) if tier == "_far" and names else []
                if shares:
                    # The thinned face closes over its sockets, so the eyes come forward a little.
                    body = body | {"p": body["p"].copy()}
                    body["p"][np.unique(body["f"][np.any([mine for mine, _ in shares], 0)]), 2] += .013 if name in FOLK else .007
                for spec in SHARES.get(name, []):
                    mine = piece_at(body["p"].astype(float), body["f"], spec["at"])
                    if spec.get("out"):  # a band stands off a little, or the corners of the crown come through
                        at = np.unique(body["f"][mine])
                        flat = body["p"][at] - body["p"][at].mean(0)
                        flat[:, 1] = 0
                        body = body | {"p": body["p"].copy()}
                        body["p"][at] += spec["out"] * flat / np.linalg.norm(flat, axis=1)[:, None]
                    if tier in spec:
                        shares.append((mine, spec[tier]))
            out = light(body, names, head, hands, care, core, share, face, target=target, frozen=frozen, shares=shares, flex=flex,
                        loose=strands(body, names[0]) if tier == "_far" and name in ("folk_mender", "folk_kid_girl") else None,
                        spiky=tier == "_far" and name in SPIKY)
            out = held_back(out, walk) if tier else {k: v for k, v in out.items() if k != "strip"}
            np.savez(job.with_name(job.name.replace(".in.npz", tier + ".out.npz")), **out)


# ---------- all together ----------

def source(path):
    return subprocess.run(["git", "show", f"{SOURCE_REV}:{path}"], cwd=ROOT, capture_output=True, check=True).stdout


def statue(path, folder):
    """A shared model, unpacked: the shared files are compressed."""
    (folder / "packed.glb").write_bytes(source(path))
    subprocess.run(["node", str(ROOT / "scripts/floor_024_glb_tool.mjs"), "unpack", str(folder / "packed.glb"), str(folder / "plain.glb")], check=True, cwd=ROOT)
    return Glb((folder / "plain.glb").read_bytes())


def main():
    args = argparse.ArgumentParser()
    args.add_argument("names", nargs="*")
    args.add_argument("--work", help="a folder that keeps what no pose shows, for a quicker second run")
    args.add_argument("--tiers", default=",_low,_far", help='which bodies: "" near, "_low", "_far", with commas between')
    args.add_argument("--blender", default=r"C:\Users\tas287\AppData\Local\Programs\Blender Foundation\blender-4.5.18-windows-x64\blender.exe")
    args = args.parse_args()
    with tempfile.TemporaryDirectory() as folder:
        folder, files = Path(args.work or folder), {}
        for name in args.names or FOLK + STAFF + CROWD + list(STATUES):
            glb = files[name] = statue(STATUES[name][0], folder) if name in STATUES else Glb(source(f"{FLOOR}{name}.glb"))
            data, names = gather(glb)
            bones = [glb.json["nodes"][j]["name"] for j in glb.json["skins"][0]["joints"]] if name not in STATUES else ["Head"]
            tiers = {t: n for t, n in TIERS.items() if (t in args.tiers.split(",")) and (t == "_far" or name not in CROWD)}
            np.savez(folder / f"{name}.in.npz", **data, names=np.array(names, object), head=bones.index("Head"), hands=np.array([bones.index(h) for h in ("Hand.L", "Hand.R") if h in bones], int), face=json.dumps(STATUES[name][1] if name in STATUES else CROWD_FACES[name[6]] if name in CROWD else None), tiers=json.dumps(tiers), poses=poses(glb), walk=poses(glb, 8),
                     two_sided=glb.json["materials"][0].get("doubleSided", False))
        # The heavy ones first, three at a time.
        jobs = sorted((folder / f"{name}.in.npz" for name in files), key=lambda p: -p.stat().st_size)
        runs = [subprocess.Popen([args.blender, "-b", "--factory-startup", "--python-exit-code", "1", "-P", __file__, "--", "--inside", *map(str, jobs[k::3])],
                                 stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace") for k in range(3) if jobs[k::3]]
        for run, (text, _) in [(run, run.communicate()) for run in runs]:
            print("\n".join(line for line in text.splitlines() if line.startswith("LIGHT")))
            if run.returncode:
                sys.exit(text[-3000:])
        for name, glb in files.items():
            _, names = gather(glb)
            for tier in args.tiers.split(","):
                got = folder / f"{name}{tier}.out.npz"
                if not got.exists():
                    continue
                body = dict(np.load(got))
                path = ROOT / FLOOR / f"{name}{tier}.glb"
                base = pictures_of(glb, Glb(source(f"{FLOOR}{name}_low.glb"))) if tier == "_low" and name in SAME_LAYOUT else glb
                write(base, names, body, path, 256 if tier == "_far" else None, 512 if tier == "_low" else 1024)
                print(f"{path.name:30} {len(body['f']):6} triangles {len(body['p']):6} points {path.stat().st_size:8} bytes")


def pictures_of(glb, low):
    """The source with the smaller pictures and the material of its former light file."""
    joined = Glb.__new__(Glb)
    joined.json = json.loads(json.dumps(glb.json))
    for key in ("materials", "textures", "samplers", "images"):
        joined.json[key] = json.loads(json.dumps(low.json[key]))
    # At a phone's size the relief of the cloth is as good as flat: one picture less to hold and to sample.
    if "normalTexture" in joined.json["materials"][0]:
        gone = joined.json["materials"][0].pop("normalTexture")["index"]
        where = lambda t: t["extensions"]["EXT_texture_webp"]
        image = where(joined.json["textures"].pop(gone))["source"]
        joined.json["images"].pop(image)
        for texture in joined.json["textures"]:
            where(texture)["source"] -= where(texture)["source"] > image
        pbr = joined.json["materials"][0]["pbrMetallicRoughness"]
        for spot in [v for v in (*pbr.values(), *joined.json["materials"][0].values()) if isinstance(v, dict) and "index" in v]:
            spot["index"] -= spot["index"] > gone
    at = len(glb.bin)
    joined.bin = bytes(glb.bin) + bytes(low.bin)
    for image in joined.json["images"]:
        v = low.json["bufferViews"][image["bufferView"]]
        joined.json["bufferViews"].append(v | {"byteOffset": at + v.get("byteOffset", 0)})
        image["bufferView"] = len(joined.json["bufferViews"]) - 1
    return joined


if __name__ == "__main__":
    if "--inside" in sys.argv:
        in_blender(sys.argv[sys.argv.index("--inside") + 1:])
    else:
        main()
