"""python -m unittest scripts/avatar/rig/test_check.py    Spoils one joint at a time, at rest and in motion, and expects a fault that names it."""
import json
from pathlib import Path
import struct
import sys
import unittest

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import check  # noqa: E402

GLB = (HERE.parents[2] / "docs/shared/avatar/submissions/rig.glb").read_bytes()
BONES = json.loads((HERE / "standard.json").read_text(encoding="utf-8"))["bones"]


def spoil(change, more=b""):
    size = struct.unpack("<I", GLB[12:16])[0]
    g = json.loads(GLB[20:20 + size])
    nodes = {n.get("name"): (i, n) for i, n in enumerate(g["nodes"])}
    change(g, nodes)
    text = json.dumps(g).encode()
    text += b" " * (-len(text) % 4)
    joints, faults = check.read(GLB[:12] + struct.pack("<I", len(text)) + GLB[16:20] + text + GLB[20 + size:] + more)
    return faults + check.compare(joints, BONES)[0]


def moving(name, path, rows):
    """Adds a motion of one node to the file: its first value, then `rows`."""
    wide = len(rows[0])
    data = struct.pack(f"<{len(rows)}f", *range(len(rows))) + b"".join(struct.pack(f"<{wide}f", *r) for r in rows)
    start = len(GLB) - 28 - struct.unpack("<I", GLB[12:16])[0]

    def change(g, n):
        if name not in n:
            g["nodes"].append(dict(name=name))
            n[name] = len(g["nodes"]) - 1, g["nodes"][-1]
        first = len(g["accessors"])
        g["bufferViews"].append(dict(buffer=0, byteOffset=start, byteLength=len(data)))
        g["accessors"] += [dict(bufferView=len(g["bufferViews"]) - 1, byteOffset=at, componentType=5126, count=len(rows), type=kind)
                           for at, kind in ((0, "SCALAR"), (4 * len(rows), {3: "VEC3", 4: "VEC4"}[wide]))]
        g["animations"] = [dict(name="pose", samplers=[dict(input=first, output=first + 1)], channels=[dict(sampler=0, target=dict(node=n[name][0], path=path))])]
    return spoil(change, data)


class Joints(unittest.TestCase):
    def test_delivered(self):
        self.assertEqual(spoil(lambda g, n: None), [])

    def test_every_joint_missing(self):
        for name in (b["name"] for b in BONES if b["name"] != "Root"):
            def drop(g, n):
                g["skins"][0]["joints"].remove(n[name][0])
            self.assertIn(f"{name}: joint is missing", spoil(drop))

    def test_every_joint_renamed(self):
        for name in (b["name"] for b in BONES):
            self.assertIn(f"{name}: joint is called Other here", spoil(lambda g, n: n[name][1].update(name="Other")))

    def test_extra(self):
        def add(g, n):
            g["nodes"].append(dict(name="ControlX", translation=[0, .1, 0]))
            n["Pelvis"][1]["children"].append(len(g["nodes"]) - 1)
            g["skins"][0]["joints"].append(len(g["nodes"]) - 1)
        self.assertIn("ControlX: joint is not part of the standard", spoil(add))

    def test_without_names(self):
        def strip(g, n):
            for item in g["nodes"] + g["meshes"]:
                item.pop("name", None)
        faults = spoil(strip)  # every joint is found by its place and parent, or reported; nothing breaks
        self.assertTrue(any(f.startswith("Root: joint is called node ") for f in faults))
        i = []
        self.assertIn("HandL: joint is called node {} here", [f.replace(str(i[0]), "{}") for f in spoil(lambda g, n: (i.append(n["HandL"][0]), n["HandL"][1].pop("name")))])
        self.assertEqual(check.titles([{"name": "Root"}, {}, {"name": ""}]), ["Root", "node 1", "node 2"])

    def test_moved_turned_scaled(self):
        self.assertTrue(any(f.startswith("HandL: ") and "mm away" in f for f in spoil(lambda g, n: n["HandL"][1]["translation"].__setitem__(0, 0))))
        self.assertTrue(any(f.startswith("EyeR: an axis is off by 2.00") for f in spoil(lambda g, n: n["EyeR"][1].update(rotation=[.0174524, 0, 0, .9998477]))))
        self.assertTrue(any(f.startswith("Jaw: scale") for f in spoil(lambda g, n: n["Jaw"][1].update(scale=[1, 1.01, 1]))))

    def test_other_parent(self):
        def move(g, n):
            n["ForearmL"][1]["children"].remove(n["TwistL"][0])
            n["ArmL"][1]["children"].append(n["TwistL"][0])
        self.assertIn("TwistL: parent is ArmL, should be ForearmL", spoil(move))


class Poses(unittest.TestCase):
    def test_turning_is_fine(self):
        self.assertEqual(moving("HandL", "rotation", [(0, 0, 0, 1), (0, .7071068, 0, .7071068)]), [])
        self.assertEqual(moving("Pelvis", "translation", [(0, .9, 0), (0, .5, 0)]), [])

    def test_stretching_is_a_fault(self):
        self.assertIn("HandL: translation changes in pose", moving("HandL", "translation", [(0, 0, 0), (0, .1, 0)]))
        self.assertIn("ArmR: scale changes in pose", moving("ArmR", "scale", [(1, 1, 1), (1, 1.1, 1)]))

    def test_moving_controller(self):
        self.assertIn("hand_ik.L: moves in pose, but is not a joint", moving("hand_ik.L", "rotation", [(0, 0, 0, 1), (0, 1, 0, 0)]))

    def test_every_joint_that_ends_elsewhere(self):
        a = {b["name"]: np.eye(4) for b in BONES}
        self.assertEqual(check.differ(a, a, .1, .05)[0], [])
        turned = np.eye(4)
        turned[:3, :3] = check.turned((.0087265, 0, 0, .9999619))  # 1 degree
        moved = np.eye(4)
        moved[0, 3] = .001
        for name in a:
            self.assertEqual(check.differ(a, {**a, name: moved}, .1, .05)[0], [f"{name}: 1.000 mm away"])
            self.assertEqual(check.differ(a, {**a, name: turned}, .1, .05)[0], [f"{name}: turned by 1.000 degrees"])
            self.assertEqual(check.differ(a, {k: v for k, v in a.items() if k != name}, .1, .05)[0], [f"{name}: joint is missing"])


if __name__ == "__main__":
    unittest.main()
