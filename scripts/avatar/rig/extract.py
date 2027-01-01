"""Takes the bare body and face out of the VRoid base model Base_Male.vrm (CC0) for the test skin of the standard 65 rig.

python extract.py Base_Male.vrm base.npz
Kept: body skin, face skin, eye sheets, brows as geometry, the joint positions and the weights.
Left out: every texture, hair, clothes, shoes, the inside of the mouth, face shapes.
The model is turned round to face +Z, so its left side lies at +X as in the standard.
"""
import hashlib
import json
from pathlib import Path
import struct
import sys

import numpy as np

SOURCE = "ab9af434a229283c192546486f9e6eb9cd855bf7d8d45b5037ac211938cb903c"
KINDS = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
SIZES = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
PARTS = {"Body": "Body_00_SKIN", "Face": "Face_00_SKIN", "White": "EyeWhite", "Iris": "EyeIris", "Brow": "FaceBrow"}


def main(source, target):
    data = Path(source).read_bytes()
    if hashlib.sha256(data).hexdigest() != SOURCE:
        raise SystemExit("not the known Base_Male.vrm")
    size = struct.unpack("<I", data[12:16])[0]
    g, body = json.loads(data[20:20 + size]), data[28 + size:]
    if g["extensions"]["VRM"]["meta"]["licenseName"] != "CC0":
        raise SystemExit("the file does not say CC0")

    def values(index):
        a = g["accessors"][index]
        v, wide = g["bufferViews"][a["bufferView"]], SIZES[a["type"]]
        return np.frombuffer(body, KINDS[a["componentType"]], a["count"] * wide, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, wide)
    place, stack = {}, [(i, np.zeros(3)) for i in g["scenes"][0]["nodes"]]
    while stack:
        i, at = stack.pop()
        n = g["nodes"][i]
        if not np.allclose(n.get("rotation", (0, 0, 0, 1)), (0, 0, 0, 1)) or not np.allclose(n.get("scale", (1, 1, 1)), 1):
            raise SystemExit("turned node: " + n["name"])
        place[i] = at + n.get("translation", (0, 0, 0))
        stack += [(c, place[i]) for c in n.get("children", ())]
    turn = np.array([-1, 1, -1.0])
    names = {x["node"]: x["bone"] for x in g["extensions"]["VRM"]["humanoid"]["humanBones"]}
    up = {c: i for i, n in enumerate(g["nodes"]) for c in n.get("children", ())}
    ends = {names[i] + "End": place[c] for i in names for c in g["nodes"][i].get("children", ()) if g["nodes"][c]["name"].endswith("_end")}
    bones = {**{names[i]: place[i] for i in names}, **ends}
    order = [b for b in bones if not b.endswith("End")]

    def human(i):
        while i in up and i not in names:
            i = up[i]
        return order.index(names.get(i, "hips"))
    out = dict(bones=np.array(list(bones)), joints=(np.array(list(bones.values())) * turn).astype("f4"), order=np.array(order))
    for node in (n for n in g["nodes"] if "mesh" in n and "skin" in n):
        joints = np.array([human(i) for i in g["skins"][node["skin"]]["joints"]])
        for key, word in PARTS.items():
            prims = [p for p in g["meshes"][node["mesh"]]["primitives"] if word in g["materials"][p["material"]]["name"]]
            if not prims:
                continue
            a = prims[0]["attributes"]
            faces = np.concatenate([values(p["indices"]).reshape(-1, 3) for p in prims]).astype(int)
            used, faces = np.unique(faces, return_inverse=True)
            weights = np.zeros((len(used), len(order)), "f4")
            for j, w in zip(values(a["JOINTS_0"])[used].T, values(a["WEIGHTS_0"])[used].T):
                np.add.at(weights, (np.arange(len(used)), joints[j]), w)
            print(key, len(used), "points", faces.size // 3, "triangles")
            out |= {key + "_p": (values(a["POSITION"])[used] * turn).astype("f4"), key + "_f": faces.reshape(-1, 3).astype("u2"),
                    key + "_uv": values(a["TEXCOORD_0"])[used].astype("f4"), key + "_w": weights}
    np.savez_compressed(target, **out)


main(*sys.argv[1:3])
