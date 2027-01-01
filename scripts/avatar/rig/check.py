"""Compares every joint of a rig.glb with standard.json: names, parents, places, axes, scale, bind matrices, weights, motion.

python check.py rig.glb                                                  the file as it is
blender -b --factory-startup --python-exit-code 1 -P check.py -- rig.glb    the same joints after Blender has read the file
blender -b --factory-startup --python-exit-code 1 -P check.py -- rig.blend  the controllers: rest pose, export, IK and FK, limits, jumps
Every fault names its joint. Exit code 1 on any fault. This comes on top of p3.mjs check, which stays the reference.
"""
import json
from pathlib import Path
import struct
import sys

import numpy as np

PLACE, ANGLE, SCALE = 2.0, 1.0, .001  # mm, degrees, share
KINDS = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
SIZES = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def turned(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
                     [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
                     [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]])


def titles(nodes):
    """Names of glTF nodes. A name is optional there, so a node without one is called by its number."""
    return [n.get("name") or f"node {i}" for i, n in enumerate(nodes)]


def read(data):
    """Joints of the only skin as (name, parent, 4x4 world matrix), and faults of the skin itself."""
    size = struct.unpack("<I", data[12:16])[0]
    g, body = json.loads(data[20:20 + size]), data[28 + size:]
    nodes, faults = g["nodes"], []
    if len(g.get("skins", ())) != 1:
        return [], [f"expected 1 skin, found {len(g.get('skins', ()))}"]

    def values(index):
        a = g["accessors"][index]
        v, wide = g["bufferViews"][a["bufferView"]], SIZES[a["type"]]
        out = np.frombuffer(body, KINDS[a["componentType"]], a["count"] * wide, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, wide)
        return out / np.iinfo(out.dtype).max if a.get("normalized") else out
    parent, world = {c: i for i, n in enumerate(nodes) for c in n.get("children", ())}, {}
    names = titles(nodes)

    def place(i):
        if i not in world:
            n, m = nodes[i], np.eye(4)
            if "matrix" in n:
                m = np.array(n["matrix"], float).reshape(4, 4).T
            else:
                m[:3, :3] = turned(n.get("rotation", (0, 0, 0, 1))) * n.get("scale", (1, 1, 1))
                m[:3, 3] = n.get("translation", (0, 0, 0))
            world[i] = place(parent[i]) @ m if i in parent else m
        return world[i]
    skin = g["skins"][0]
    joints = [(names[i], names[parent[i]] if parent.get(i) in skin["joints"] else None, place(i)) for i in skin["joints"]]
    bind = values(skin["inverseBindMatrices"])
    if len(bind) != len(joints):
        faults.append(f"{len(joints)} joints but {len(bind)} bind matrices")
        bind = []
    for (name, _, m), b in zip(joints, bind):
        if np.abs(b.reshape(4, 4).T @ m - np.eye(4)).max() > 1e-4:
            faults.append(f"{name}: bind matrix does not match the rest pose")
    for mesh in g["meshes"]:
        for p in mesh["primitives"]:
            a = p["attributes"]
            w = values(a["WEIGHTS_0"])
            if "JOINTS_1" in a or (np.abs(w.sum(1) - 1) > .005).any():
                faults.append(f"{mesh.get('name', 'mesh')}: more than 4 weights on a point, or a sum other than 1")
    for animation in g.get("animations", ()):  # a pose may only turn joints; Root and Pelvis may also move
        for c in animation["channels"]:
            node, path = c["target"]["node"], c["target"]["path"]
            name, rest = names[node], nodes[node].get(path, {"translation": (0, 0, 0), "scale": (1, 1, 1)}.get(path))
            if node not in skin["joints"]:
                faults.append(f"{name}: moves in {animation.get('name')}, but is not a joint")
            elif path == "scale" or path == "translation" and name not in ("Root", "Pelvis"):
                if np.abs(values(animation["samplers"][c["sampler"]]["output"]) - rest).max() > 1e-5:
                    faults.append(f"{name}: {path} changes in {animation.get('name')}")
    return joints, faults


def compare(joints, bones):
    """Faults and the largest errors (mm, degrees)."""
    faults, want, have = [], {b["name"]: b for b in bones}, {}
    for name, parent, m in joints:
        if name in have:
            faults.append(f"{name}: joint appears twice")
        have[name] = parent, m
    missing, extra = [n for n in want if n not in have], [n for n in have if n not in want]
    for n in list(missing):
        spot = [e for e in extra if np.linalg.norm(have[e][1][:3, 3] - want[n]["point"]) * 1000 <= PLACE and have[e][0] == want[n]["parent"]]
        if spot:
            faults.append(f"{n}: joint is called {spot[0]} here")
            missing.remove(n), extra.remove(spot[0])
    faults += [f"{n}: joint is missing" for n in missing] + [f"{n}: joint is not part of the standard" for n in extra]
    worst = {"mm": (0.0, ""), "degrees": (0.0, "")}
    for n in (n for n in want if n in have):
        parent, m = have[n]
        size = np.linalg.norm(m[:3, :3], axis=0)
        far = float(np.linalg.norm(m[:3, 3] - want[n]["point"]) * 1000)
        turn = float(np.degrees(np.arccos(np.clip(np.diag(m[:3, :3] / size), -1, 1))).max())
        worst["mm"], worst["degrees"] = max(worst["mm"], (far, n)), max(worst["degrees"], (turn, n))
        if parent != want[n]["parent"]:
            faults.append(f"{n}: parent is {parent}, should be {want[n]['parent']}")
        if far > PLACE:
            faults.append(f"{n}: {far:.2f} mm away from its place")
        if turn > ANGLE:
            faults.append(f"{n}: an axis is off by {turn:.2f} degrees")
        if np.abs(size - 1).max() > SCALE:
            faults.append(f"{n}: scale is {size.round(4).tolist()}")
    return faults, worst


def differ(a, b, mm, degrees):
    """Two states of the same joints as {name: 4x4}: the largest differences, and a fault for every joint beyond the limits."""
    faults, worst = [f"{n}: joint is missing" for n in a if n not in b], {"mm": (0.0, ""), "degrees": (0.0, "")}
    for n in (n for n in a if n in b):
        m, k = np.array(a[n], float), np.array(b[n], float)
        far = float(np.linalg.norm(m[:3, 3] - k[:3, 3]) * 1000)
        turn = float(np.degrees(2 * np.arcsin(min(1, np.linalg.norm(m[:3, :3] - k[:3, :3]) / 8 ** .5))))
        worst["mm"], worst["degrees"] = max(worst["mm"], (far, n)), max(worst["degrees"], (turn, n))
        if far > mm:
            faults.append(f"{n}: {far:.3f} mm away")
        if turn > degrees:
            faults.append(f"{n}: turned by {turn:.3f} degrees")
    return faults, worst


def tidy(worst):
    """Numbers short enough to read."""
    if isinstance(worst, dict):
        return {k: tidy(v) for k, v in worst.items()}
    return [round(worst[0], 5), worst[1]] if isinstance(worst, tuple) else worst


# ---------- inside Blender ----------


TO_GLTF = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.0]])


def reimport(path):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path), bone_heuristic="BLENDER")
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    return [(b.name, b.parent and b.parent.name, TO_GLTF @ np.array(rig.matrix_world @ b.matrix_local)) for b in rig.data.bones]


def controllers(path, bones):
    """Faults and measurements of the controllers in rig.blend."""
    import tempfile

    import bpy
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import poses
    import rig_ui
    bpy.ops.wm.open_mainfile(filepath=str(path))
    rig, o = bpy.data.objects["Rig"], bpy.data.objects["Controls"]
    p, seen, faults = o.pose.bones, {}, []
    parent = {b.name: b.parent and b.parent.name for b in rig.data.bones}
    sides = [(limb, s) for limb in rig_ui.LIMBS for s in "LR"]

    def now():
        return {n: np.array(m) for n, m in poses.places(rig).items()}

    def note(name, found, worst):
        faults.extend(f"{name}: {f}" for f in found)
        old = seen.get(name)
        seen[name] = {k: max(v, old[k]) if old else v for k, v in worst.items()}

    def settle(pose=None, ik=None):
        for b in p:
            b.matrix_basis.identity()
            b.location, b.rotation_euler, b.rotation_quaternion = (0, 0, 0), (0, 0, 0), (1, 0, 0, 0)
        for limb, s in sides:
            p[f"{rig_ui.LIMBS[limb]['goal']}.{s}"]["ik"] = float(limb == "leg" if ik is None else ik)
        poses.apply(o, pose or {})
    for value in (0, 1):  # with nothing moved, every joint stays where the standard has it
        settle(ik=value)
        note("rest", *compare([(n, parent[n], TO_GLTF @ m) for n, m in now().items()], bones))
        with tempfile.TemporaryDirectory() as folder:
            poses.export(rig, Path(folder) / "rig.glb")
            data = (Path(folder) / "rig.glb").read_bytes()
        joints, wrong = read(data)
        more, worst = compare(joints, bones)
        note("export", wrong + more, worst)
        size = struct.unpack("<I", data[12:16])[0]
        names = set(titles(json.loads(data[20:20 + size])["nodes"]))
        faults += [f"export: {n} does not belong into the file" for n in sorted(names - {b["name"] for b in bones} - {"TestSkin"})]
    trials = list(poses.POSES.values()) + [
        {"hips": dict(ly=-.2, rx=15, ry=20), "foot_ik.L": dict(lx=.1, ly=.2, ry=20, rx=-10), "knee_pole.L": dict(lx=.2), "foot_roll.R": dict(rx=35), "toe_ik.R": dict(rx=-20)},
        {"clavicle.*": dict(rx=15), "upper_arm_fk.L": dict(rx=60, ry=35, rz=40), "upper_arm_fk.R": dict(rx=-25, ry=20), "forearm_fk.*": dict(rx=100), "hand_fk.*": dict(rx=40, ry=-50, rz=15)}]
    for pose in trials:  # there and back again between IK and FK
        settle(pose)
        before = now()
        for _ in range(2):
            for limb, s in sides:
                on = p[f"{rig_ui.LIMBS[limb]['goal']}.{s}"]["ik"] > .5
                (rig_ui.to_fk if on else rig_ui.to_ik)(o, limb, s)
            note("switch", *differ(before, now(), .5, .5))
    # limits hold even against numbers that are typed in
    for control, joint, up, low, high in (("forearm_fk", "Forearm", "Arm", 0, 153), ("shin_fk", "Calf", "Thigh", 0, 158)):
        for angle, want in ((-90, low), (179, high)):
            settle({f"{control}.*": dict(rx=angle)}, 0)
            m = now()
            for s in "LR":
                a, b, c = (m[n + s][:3, 3] for n in (up, joint, {"Forearm": "Hand", "Calf": "Foot"}[joint]))
                bend = float(np.degrees(np.arccos(np.clip((b - a) @ (c - b) / np.linalg.norm(b - a) / np.linalg.norm(c - b), -1, 1))))
                seen[f"{joint}{s} bent by {angle}"] = round(bend, 1)
                if abs(bend - want) > 8:
                    faults.append(f"{joint}{s}: bends to {bend:.0f} degrees")
    # the same limits with IK, wherever the goal and the pole are dragged; counted from rest, above 0 closes the limb
    def turned_low(top, low):
        """Turn of the lower part against the upper one, in its own axes: the bend (X), and whatever is left of Y and Z."""
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).pose.bones
        rest = o.data.bones[top].matrix_local.inverted() @ o.data.bones[low].matrix_local
        m = np.array((rest.inverted() @ e[top].matrix.inverted() @ e[low].matrix).to_3x3().normalized())
        return float(np.degrees(np.arctan2(m[2, 1], m[1, 1]))), float(np.degrees(np.arccos(np.clip(m[0, 0], -1, 1))))
    rest = o.data.bones
    for limb, low, high in (("arm", -3, 150), ("leg", -3, 155)):
        d = rig_ui.LIMBS[limb]
        for s in "LR":
            top, mid, end = (f"MCH_{n}.{s}" for n in d["chain"])
            goal, pole = f"{d['goal']}.{s}", f"{d['pole']}.{s}"
            a, c, side = rest[top].head_local, rest[end].head_local, rest[pole].head_local - rest[mid].head_local
            bends = []
            for flip in (1, -1):  # the pole in its place, then on the wrong side of the limb
                for share in (.02, .2, .5, .9, 1, 1.5):  # from folded up to far out of reach
                    for swing in (-1, 0, 1):
                        settle(ik=1)
                        for name, place in ((pole, rest[mid].head_local + side * flip), (goal, a + (c - a) * share + side * .4 * swing * share)):
                            m = rest[name].matrix_local.copy()
                            m.translation = place
                            rig_ui.put(o, name, m)
                        bend, other = turned_low(top, mid)
                        bends.append(bend)
                        if not low - .5 <= bend <= high + .5 or other > .5:
                            faults.append(f"{mid[4:]} with IK: bends to {bend:.1f} degrees, {other:.1f} sideways")
            seen[f"{mid[4:]} with IK bends from, to"] = [round(min(bends), 1), round(max(bends), 1)]
            if max(bends) < 120 or min(bends) > 10:
                faults.append(f"{mid[4:]} with IK: the test did not reach the ends of the range")
    settle({"fist.*": dict(rx=400)})
    much = now()
    settle({"fist.*": dict(rx=90)})
    note("fist limit", *differ(now(), much, .01, .01))
    # no joint may jump while an arm or a leg swings: at most 4 degrees of turn for each degree of the control
    for control, x, z, ry in (("upper_arm_fk", (-50, 130), (0, 115), 0), ("upper_arm_fk", (-50, 130), (0, 115), 70), ("thigh_fk", (-120, 40), (0, 60), 0)):
        for fixed in range(z[0], z[1] + 1, 23):
            old = None
            for angle in range(x[0], x[1] + 1, 5):
                settle({f"{control}.*": dict(rx=angle, ry=ry, rz=fixed)}, 0)
                m = now()
                if old:
                    note("swing by 5 degrees", *differ(old, m, 400, 20))
                old = m
    settle()
    return faults, seen


def main(path):
    bones = json.loads((Path(__file__).resolve().parent / "standard.json").read_text(encoding="utf-8"))["bones"]
    if Path(path).suffix.lower() == ".blend":
        faults, seen = controllers(Path(path).resolve(), bones)
        print(json.dumps(dict(read_by="Blender", faults=faults, measured=tidy(seen)), indent=1))
        return 1 if faults else 0
    joints, faults = read(Path(path).read_bytes())
    if "bpy" in sys.modules:
        joints, faults = reimport(path), []
    more, worst = compare(joints, bones)
    print(json.dumps(dict(read_by="Blender" if "bpy" in sys.modules else "file", joints=len(joints), faults=faults + more,
                          largest=tidy(worst)), ensure_ascii=False, indent=1))
    return 1 if faults + more else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[-1]))
