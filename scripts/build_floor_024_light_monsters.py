"""Lighter files of the monsters of the lake and of the old sluice drain, derived from their approved models; no older file is changed.

  python scripts/build_floor_024_light_monsters.py [name ...] [--blender PATH]     about three minutes for all

  monster_<name>_phone.glb   about 3,000 triangles: near on a phone, and on a laptop for those the full bodies leave no room for
  monster_<name>_far.glb     about 1,000: beyond 15 m, for the older monsters whose `_low` file has several thousand
  monster_<name>_shade.glb   about 600 (the floor guardian 2,400): what throws the shadow; one skinned mesh, the staff or valve in the hand of its bone

None of them holds a picture or a clip: foe-bodies.js gives them the materials of the full model by name, and the clips are those of the
full model anyway. Skeleton, nodes and names are the same, so skills, weak points and lights find their bones. Faces, hands, weapons and
glowing parts give way last. Thinning is that of build_floor_024_light_hero.py."""
import argparse
import json
from pathlib import Path
import re
import struct
import subprocess
import sys
import tempfile

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_floor_024_light_hero import BLENDER, SIZES, TYPES, Glb, thin  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
FLOOR, SHARED = "docs/demos/floor-024/", "docs/shared/models/monsters/"
SOURCE_REV = "c29124eb"
OWN = {n: f"{FLOOR}monster_{n}.glb" for n in ("boiler_golem", "drowned_lich", "frost_siren", "gate_shade", "goblin_shaman", "marsh_hag", "prism_warden", "storm_eel", "vortex_jelly")}
OLD = {"crab": SHARED + "monster_crab.glb", "goblin": SHARED + "monster_goblin.glb", "snail": FLOOR + "foe_moss_snail.glb", "slime": FLOOR + "slime.glb",
       "lockguard": SHARED + "monster_lockguard.glb", "perch": SHARED + "monster_perch.glb", "reedshade_wolf": SHARED + "monster_reedshade_wolf.glb",
       "mist_heron": FLOOR + "foe_mist_heron.glb", "winter_crab": FLOOR + "winter_crab.glb", "gold_perch": FLOOR + "foe_gold_perch.glb"}
# The floor guardian has his light body already (boss_low.glb); only the shadow was missing.
CHIEF = {"bellback": FLOOR + "boss.glb"}
SOURCES = OWN | OLD | CHIEF
# The lich and the gold perch keep their full bodies on a phone, the slime its `_low` one (its water is a shader of its own).
TIERS = {"_phone": [n for n in SOURCES if n not in ("drowned_lich", "gold_perch", "slime", "bellback")], "_far": [n for n in OLD if n not in ("gold_perch", "slime")]}
WHOLE = {"_phone": 2950, "_far": 1000}
# Loose planks and tufts lose their neighbours when they are thinned; here the approved `_low` file, one closed body, is the source.
CLOSED = {"lockguard": ("_phone", "_far", "_shade"), "reedshade_wolf": ("_shade",)}
# From afar the planks of the barrel count more than the chain and the hands.
AFAR = {"lockguard": (1300, re.compile("body|head|cap|shield"))}
SHADE = {"drowned_lich": 900, "crab": 700, "winter_crab": 700, "lockguard": 700, "bellback": 2400}
# Parts with a share of their own, by material or node; the body gets the rest.
SHARES = {"_phone": {"PrismWardenGlow": 340, "VortexJellyGlow": 800, "WeakSpot": 320, "Valve": 260, "Staff": 420, "HookStaff": 260},
          "_far": {"WeakSpot": 130, "HookStaff": 90}}
CAREFUL = re.compile(r"head|jaw|eye|hand|finger|thumb|weapon|blade|spear|shield|staff|lantern|bell|gourd|fork|core|ear|stalk|weak|jar$", re.I)
# Thin layers close to each other: the lining of a mouth, the panels of a robe. They stay as they are, or the one behind would show.
FIXED = {"storm_eel": re.compile("head|jaw"), "marsh_hag": re.compile("hips|skirt")}


def pieces(glb):
    """Every primitive: its node, whether it has a skin, and its data. A thing without a skin hangs on the bone above it."""
    g, out = glb.json, []
    joints = g["skins"][0]["joints"]
    for i, node in enumerate(g["nodes"]):
        for prim in g["meshes"][node["mesh"]]["primitives"] if "mesh" in node else []:
            a = prim["attributes"]
            data = {"p": glb.read(a["POSITION"]), "n": glb.read(a["NORMAL"]), "f": glb.read(prim["indices"]).reshape(-1, 3).astype(np.int64)}
            data["uv"] = glb.read(a["TEXCOORD_0"]) if "TEXCOORD_0" in a else np.zeros((len(data["p"]), 2), np.float32)
            if "skin" in node:
                data |= {"j": glb.read(a["JOINTS_0"]).astype(np.int64), "w": glb.read(a["WEIGHTS_0"]).astype(float)}
            else:
                parent = next(k for k, n in enumerate(g["nodes"]) if i in n.get("children", []))
                data |= {"j": np.tile([joints.index(parent), 0, 0, 0], (len(data["p"]), 1)), "w": np.tile([1.0, 0, 0, 0], (len(data["p"]), 1))}
            out.append((node, prim, data))
    return out


def attached(glb, node, data):
    """A thing without a skin in the pose in which the skin was bound."""
    assert not {"rotation", "scale"} & set(node), node
    inverse = glb.read(glb.json["skins"][0]["inverseBindMatrices"])[data["j"][0, 0]].reshape(4, 4).T
    to = np.linalg.inv(inverse)
    size = np.cbrt(abs(np.linalg.det(to[:3, :3])))
    return data | {"p": (data["p"] + node.get("translation", [0, 0, 0])) @ to[:3, :3].T + to[:3, 3], "n": data["n"] @ to[:3, :3].T / size}


def in_blender(job):
    """Each tier: a list of arrays per primitive with how freely its points give, and how many triangles are to stay."""
    data = dict(np.load(job, allow_pickle=True))
    for key in sorted({k.split("|")[0] for k in data}):
        d = {k.split("|")[1]: v for k, v in data.items() if k.split("|")[0] == key}
        target, bare = int(d.pop("target")), bool(d.pop("bare"))
        give = d.pop("give")
        if target >= len(d["f"]):
            got = d
        else:
            # `thin` rounds off what has no expressions, as a shadow may be; a body gets an empty one.
            got = thin(d if bare else d | {"Still": np.zeros_like(d["p"])}, [] if bare else ["Still"], give, target)
            got.pop("Still", None)
        np.savez(job.with_name(key + ".out.npz"), **got)
        print("LIGHT", key, len(d["f"]), "->", len(got["f"]), flush=True)


def write(glb, bodies, path, one=False):
    """The nodes and the skeleton of the source with other meshes and bare materials; `one`: a single mesh for the shadow."""
    g = json.loads(json.dumps(glb.json))
    blob, views, accessors = bytearray(), [], []

    def put(array, kind, bounds=False, **more):
        blob.extend(b"\0" * (-len(blob) % 4))
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": array.nbytes})
        blob.extend(array.tobytes())
        accessors.append({"bufferView": len(views) - 1, "componentType": {np.dtype(v): k for k, v in TYPES.items()}[array.dtype], "count": len(array), "type": kind}
                         | ({"min": array.min(0).tolist(), "max": array.max(0).tolist()} if bounds else {}) | more)
        return len(accessors) - 1

    def prim(d, skinned, material=None):
        used, f = np.unique(d["f"], return_inverse=True)
        at = {"POSITION": put(d["p"][used].astype(np.float32), "VEC3", True), "NORMAL": put(d["n"][used].astype(np.float32), "VEC3")}
        if material is not None:
            at["TEXCOORD_0"] = put(d["uv"][used].astype(np.float32), "VEC2")
        if skinned:
            w = np.round(d["w"][used] / d["w"][used].sum(1)[:, None] * 255)
            w[np.arange(len(w)), w.argmax(1)] += 255 - w.sum(1)
            at |= {"JOINTS_0": put(d["j"][used].astype(np.uint8), "VEC4"), "WEIGHTS_0": put(w.astype(np.uint8), "VEC4", normalized=True)}
        return {"attributes": at, "indices": put(f.astype(np.uint16).reshape(-1, 1), "SCALAR")} | ({} if material is None else {"material": material})

    for key in ("animations", "textures", "samplers", "images", "extensionsUsed", "extensionsRequired"):
        g.pop(key, None)
    drawn = [n for n in g["nodes"] if "mesh" in n]
    if one:
        keep = next(n for n in drawn if "skin" in n)
        for n in drawn:
            if n is not keep:
                n.pop("mesh"), n.pop("skin", None)
        keep["mesh"], g["meshes"] = 0, [{"name": "Shade", "primitives": [prim(bodies[0], True) | {"material": 0}]}]
        g["materials"] = [{"name": "Shade", "pbrMetallicRoughness": {"metallicFactor": 0}}]  # without one, glTF says bare metal
    else:
        rest = iter(bodies)
        for n in drawn:
            mesh = g["meshes"][n["mesh"]]
            mesh["primitives"] = [prim(next(rest), "skin" in n, p["material"]) for p in mesh["primitives"]]
        g["materials"] = [{k: m[k] for k in ("name", "doubleSided", "alphaMode", "alphaCutoff") if k in m} for m in g["materials"]]
    g["skins"] = [g["skins"][0] | {"inverseBindMatrices": put(glb.read(glb.json["skins"][0]["inverseBindMatrices"]), "MAT4")}]
    blob.extend(b"\0" * (-len(blob) % 4))
    g |= {"accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}
    g["asset"]["generator"] = Path(__file__).name
    head = json.dumps(g, ensure_ascii=False, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(blob)) + struct.pack("<I4s", len(head), b"JSON") + head
                     + struct.pack("<I4s", len(blob), b"BIN\0") + bytes(blob))


def main():
    args = argparse.ArgumentParser()
    args.add_argument("names", nargs="*")
    args.add_argument("--blender", default=BLENDER)
    args = args.parse_args()
    with tempfile.TemporaryDirectory() as folder:
        every = ("_phone", "_far", "_shade")
        jobs = [(n, low, [t for t in every if (t in CLOSED.get(n, ())) == low]) for n in args.names or SOURCES for low in (False, True)]
        for name, low, wanted in jobs:
            if not wanted:
                continue
            path = SOURCES[name].replace(".glb", "_low.glb") if low else SOURCES[name]
            glb = Glb(subprocess.run(["git", "show", f"{SOURCE_REV}:{path}"], cwd=ROOT, capture_output=True, check=True).stdout)
            g, parts, job, count = glb.json, pieces(glb), {}, {}
            bones = [g["nodes"][j]["name"] for j in g["skins"][0]["joints"]]
            careful = np.array([bool(CAREFUL.search(b)) for b in bones])
            fixed = np.array([bool(name in FIXED and FIXED[name].match(b)) for b in bones])
            tag = lambda node, prim: node["name"] if "skin" not in node else g["materials"][prim["material"]]["name"]
            for tier in (t for t, names in TIERS.items() if name in names and t in wanted):
                sizes = [len(d["f"]) for *_, d in parts]
                whole, first = AFAR.get(name, (WHOLE[tier], None)) if tier == "_far" else (WHOLE[tier], None)
                kept = np.array([bool(first.match(b)) for b in bones]) if first else careful
                body = int(np.argmax(sizes))
                stay = [min(n, SHARES[tier].get(tag(node, prim), n)) for n, (node, prim, _) in zip(sizes, parts)]
                stay[body] = whole - sum(stay) + stay[body]
                # Points where two parts meet stay where they are, or a gap would open.
                place = [np.round(d["p"] / 2e-5).astype(np.int64) for *_, d in parts]
                for k, (node, prim, d) in enumerate(parts):
                    give = np.where((d["w"] * kept[d["j"]]).sum(1) > .5, .15 if first else .3, .8) if k == body else np.full(len(d["p"]), .8)
                    give[(d["w"] * fixed[d["j"]]).sum(1) > .3] = 0
                    mates = [place[m][np.unique(parts[m][2]["f"])] for m, (other, *_) in enumerate(parts) if m != k and "skin" in other and "skin" in node]
                    if mates:
                        shared = set(map(tuple, np.concatenate(mates)))
                        give[[tuple(q) in shared for q in place[k]]] = 0
                    job |= {f"{tier}{k}|{key}": v for key, v in (d | dict(give=give, target=stay[k], bare=False)).items()}
                count[tier] = len(parts)
            if "_shade" in wanted:
                # What floats in the slime throws no shadow of its own.
                whole = [attached(glb, node, d) if "skin" not in node else d for node, _, d in parts if node["name"] != "SlimeInside"]
                starts = np.cumsum([0] + [len(d["p"]) for d in whole])
                shell = {k: np.concatenate([d[k] + s if k == "f" else d[k] for d, s in zip(whole, starts)]) for k in ("p", "n", "uv", "j", "w", "f")}
                # Two layers in one place, a front and a back, would keep each other from giving way.
                _, at = np.unique(np.round(shell["p"] / 2e-5).astype(np.int64), axis=0, return_inverse=True)
                _, first = np.unique(np.sort(at.ravel()[shell["f"]], 1), axis=0, return_index=True)
                shell["f"] = shell["f"][np.sort(first)]
                job |= {f"_shade0|{key}": v for key, v in (shell | dict(give=np.ones(len(shell["p"])), target=SHADE.get(name, 600), bare=True)).items()}
                count["_shade"] = 1
            path = Path(folder) / "job.npz"
            np.savez(path, **job)
            run = subprocess.run([args.blender, "-b", "--factory-startup", "--python-exit-code", "1", "-P", __file__, "--", "--inside", str(path)],
                                 capture_output=True, text=True, encoding="utf-8", errors="replace")
            if run.returncode:
                sys.exit((run.stdout + run.stderr)[-3000:])
            for tier, n in count.items():
                bodies, to = [dict(np.load(Path(folder) / f"{tier}{k}.out.npz")) for k in range(n)], ROOT / FLOOR / f"monster_{name}{tier}.glb"
                write(glb, bodies, to, tier == "_shade")
                print(f"{to.name:32} {sum(len(b['f']) for b in bodies):6} triangles {to.stat().st_size:8} bytes", flush=True)


if __name__ == "__main__":
    if "--inside" in sys.argv:
        in_blender(Path(sys.argv[sys.argv.index("--inside") + 1]))
    else:
        main()
