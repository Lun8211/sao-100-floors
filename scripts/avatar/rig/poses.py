"""The six poses of issue #668, made with the controls, exported, read back and compared.

blender -b --factory-startup --python-exit-code 1 -P scripts/avatar/rig/poses.py -- rig.blend OUT_DIR [--pictures]
Writes OUT_DIR/<pose>.glb (24 frames from rest to the pose, 65 joints, no controls) and OUT_DIR/poses.json with the largest differences.
Each file is read into an empty scene twice: once to compare every joint on every frame, once to put new controls on the
joints that were read and make the same pose again. Pictures are taken from the files that were read back.
"""
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import check  # noqa: E402
import controls  # noqa: E402

LAST = 24
STANDARD = json.loads((Path(__file__).resolve().parent / "standard.json").read_text(encoding="utf-8"))["bones"]
CLOSE = .1, .05  # mm and degrees allowed between a pose and its copy
# control: {channel: value}; r = turn in degrees, l = shift in metres, each in the axes of the control.
# ".*" sets both sides: the value is for the left, and the right gets its mirror image
POSES = {
    "shoulder-raise": {"clavicle.L": dict(rx=30), "upper_arm_fk.L": dict(rz=105), "forearm_fk.L": dict(rx=6), "clavicle.R": dict(rx=12), "upper_arm_fk.R": dict(rz=-50), "forearm_fk.R": dict(rx=6)},
    "elbow-bend": {"forearm_fk.L": dict(rx=90), "forearm_fk.R": dict(rx=135)},
    "forearm-twist": {"forearm_fk.*": dict(rx=80), "hand_fk.L": dict(ry=85), "hand_fk.R": dict(ry=85)},
    "fist": {"fist.*": dict(rx=90)},
    "hip-knee-bend": {"hips": dict(lx=0, ly=-.38, lz=-.10, rx=22), "spine": dict(rx=10), "neck": dict(rx=-14), "head": dict(rx=-12), "upper_arm_fk.*": dict(rx=55)},
    "tip-toe": {"foot_roll.*": dict(rx=48), "hips": dict(ly=.066, lz=.055)},
}
# pictures: centre and height for front and side, then one closer look from a direction of its own
VIEWS = {
    "shoulder-raise": ((0, 0, 1.4), 1.7, (.17, 0, 1.42), .5, (1, -.8, .2)),
    "elbow-bend": ((0, 0, 1.25), 1.15, (-.32, -.03, 1.17), .4, (-1, 0, 0)),
    "forearm-twist": ((0, 0, 1.25), 1.15, (.30, -.12, 1.1), .42, (0, 0, 1)),
    "fist": ((.455, -.03, .88), .2, (.45, -.03, .865), .13, (-.58, -1, -1)),
    "hip-knee-bend": ((0, 0, .8), 1.8, (.05, -.05, .55), .75, (.7, -.7, .2)),
    "tip-toe": ((0, 0, .45), 1.05, (.1, -.05, .14), .32, (1, -.35, .1)),
}


def spread(pose):
    for name, channels in pose.items():
        if name.endswith("*"):
            yield name.replace("*", "L"), channels
            yield name.replace("*", "R"), {k: -v if k in ("lx", "ry", "rz") else v for k, v in channels.items()}
        else:
            yield name, channels


def apply(o, pose, frame=None):
    for name, channels in spread(pose):
        p = o.pose.bones[name]
        for key, value in channels.items():
            path, i = ("rotation_euler", "location")[key[0] == "l"], "xyz".index(key[1])
            if frame is not None:
                p.keyframe_insert(path, index=i, frame=0)
            getattr(p, path)[i] = math.radians(value) if key[0] == "r" else value
            if frame is not None:
                p.keyframe_insert(path, index=i, frame=frame)
    o.update_tag()
    bpy.context.view_layer.update()


def places(rig):
    e = rig.evaluated_get(bpy.context.evaluated_depsgraph_get())
    return {b.name: (e.matrix_world @ b.matrix).copy() for b in e.pose.bones}


def worst(rows):
    return {k: max(r[k] for r in rows) for k in ("mm", "degrees")}


def bake(rig, frames):
    """Writes the followed motion onto the joints themselves: turns only, and shifts for Root and Pelvis."""
    rest, slip = {b.name: b.matrix_local for b in rig.data.bones}, 0.0
    for f, pose in enumerate(frames):
        for p in rig.pose.bones:
            up = pose[p.parent.name] @ rest[p.parent.name].inverted() if p.parent else Matrix()
            place, turn, _ = ((up @ rest[p.name]).inverted() @ pose[p.name]).decompose()
            p.rotation_mode = "QUATERNION"
            if f and p.rotation_quaternion.dot(turn) < 0:
                turn.negate()
            p.rotation_quaternion = turn
            p.keyframe_insert("rotation_quaternion", frame=f)
            if p.name in ("Root", "Pelvis"):
                p.location = place
                p.keyframe_insert("location", frame=f)
            else:
                slip = max(slip, place.length * 1000)
    return slip


def export(rig, path, **more):
    """The 65 joints and what hangs on them; nothing else in the scene."""
    for o in bpy.context.view_layer.objects:
        o.select_set(o == rig or o.parent == rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=str(path), **{**dict(
        export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_morph=False, export_skins=True,
        export_influence_nb=4, export_all_influences=False, export_def_bones=False, export_armature_object_remove=True,
        export_hierarchy_flatten_bones=False, export_rest_position_armature=True, export_image_format="AUTO", export_extras=False,
        export_cameras=False, export_lights=False, export_copyright="Joints: standard-65-rc1. Test skin: made from VRoid Project Base_Male (CC0)."), **more})


def read(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path), bone_heuristic="BLENDER")
    return next(o for o in bpy.data.objects if o.type == "ARMATURE")


def film(rig):
    out = []
    for f in range(LAST + 1):
        bpy.context.scene.frame_set(f)
        out.append(places(rig))
    return out


def one(source, name, out):
    bpy.ops.wm.open_mainfile(filepath=str(source))
    rig, o = bpy.data.objects["Rig"], bpy.data.objects["Controls"]
    apply(o, POSES[name], LAST)
    made = film(rig)
    controls.release(rig, o)
    slip = bake(rig, made)
    rig.animation_data.action.name = name
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 0, LAST
    export(rig, out / f"{name}.glb", export_animations=True, export_animation_mode="ACTIVE_ACTIONS", export_optimize_animation_size=False)
    rig = read(out / f"{name}.glb")
    frames = [check.differ(a, b, *CLOSE) for a, b in zip(made, film(rig), strict=True)]
    # the joints that were read back get controls of their own and must reach the same pose
    rig.animation_data_clear()
    for p in rig.pose.bones:
        p.matrix_basis = Matrix()
    o = controls.attach(rig)
    apply(o, POSES[name])
    operated = check.differ(made[-1], places(rig), *CLOSE)
    joints, faults = check.read((out / f"{name}.glb").read_bytes())
    faults += check.compare(joints, STANDARD)[0] + [f"read back, frame {f}: {x}" for f, (found, _) in enumerate(frames) for x in found] + [f"operated again: {x}" for x in operated[0]]
    moved = check.differ(made[0], made[-1], 0, 0)[1]
    return dict(joints=len(joints), moved=moved, stretch_mm=round(slip, 5), read_back=worst([w for _, w in frames]), operated_again=operated[1], faults=faults)


def picture(path, views, size=700):
    """views: (file, centre, height, direction to the camera)"""
    rig = read(path)
    scene = bpy.context.scene
    scene.frame_set(LAST)
    for o in bpy.data.objects:
        if o.type == "MESH" and o.parent != rig:
            o.hide_render = True
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value, world.node_tree.nodes["Background"].inputs[1].default_value = (.32, .37, .43, 1), .55
    scene.world = world
    camera = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    camera.data.type = "ORTHO"
    scene.collection.objects.link(camera)
    scene.camera = camera
    for turn, power in (((50, 0, 35), 2.6), ((65, 0, -60), .9), ((-70, 0, 180), .8)):
        light = bpy.data.objects.new("l", bpy.data.lights.new("l", "SUN"))
        light.data.energy, light.data.angle, light.rotation_euler = power, .1, [math.radians(a) for a in turn]
        scene.collection.objects.link(light)
    scene.render.engine, scene.render.resolution_x, scene.render.resolution_y = "BLENDER_EEVEE_NEXT", size, size
    scene.view_settings.view_transform, scene.eevee.taa_render_samples = "Standard", 32
    for file, centre, height, way in views:
        way = Vector(way).normalized()
        camera.data.ortho_scale, camera.location = height, Vector(centre) + way * 4
        camera.rotation_euler = way.to_track_quat("Z", "Y").to_euler()
        scene.render.filepath = str(file)
        bpy.ops.render.render(write_still=True)


def main(source, out, pictures):
    out.mkdir(parents=True, exist_ok=True)
    report = {}
    for name in POSES:
        report[name] = one(source, name, out)
        if pictures:
            centre, height, near, small, way = VIEWS[name]
            picture(out / f"{name}.glb", [(out / f"{name}-front.png", centre, height, (0, -1, 0)), (out / f"{name}-side.png", centre, height, (1, 0, 0)),
                                                (out / f"{name}-near.png", near, small, way)])
    text = json.dumps({k: check.tidy(v) for k, v in report.items()}, indent=1)
    (out / "poses.json").write_text(text + "\n", encoding="utf-8", newline="\n")
    print(text)
    return 1 if any(r["faults"] for r in report.values()) else 0


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:]
    sys.exit(main(Path(args[0]).resolve(), Path(args[1]).resolve(), "--pictures" in args))
