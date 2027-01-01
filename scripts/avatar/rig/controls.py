"""Controllers for any rig with the standard 65 joints. They live in an armature of their own ("Controls"); the 65 joints only follow it.

import controls; controls.attach(rig)      rig: the armature object with the 65 joints, at rest
Joints copy the turn of a hidden twin bone in "Controls"; only Root and Pelvis also copy its place. So a pose never stretches a joint,
and removing the armature "Controls" and the constraints named "Controls" leaves the plain rig.
"""
import math

import bpy
from mathutils import Matrix, Vector

FINGERS = ("Thumb", "Index", "Middle", "Ring", "Little")
COLOURS = {"L": (.15, .45, 1.0), "R": (1.0, .22, .18), "": (1.0, .78, .12)}
# degrees of each finger joint in a whole fist: (curl, twist, spread) on the left hand
FIST = {"Thumb": ((99, 12, 0), (0, 0, -42), (0, 0, -45)), "Index": ((84, 0, 0), (100, 0, 0), (72, 0, 0)), "Middle": ((86, 0, 0), (101, 0, 0), (72, 0, 0)),
        "Ring": ((88, 0, 0), (101, 0, 0), (72, 0, 0)), "Little": ((90, 0, 0), (100, 0, 0), (72, 0, 0))}
CURL = (1.0, 1.1, .7)  # how the three joints share the turn of a finger control
HEEL, BALL, TIP = -.056, .115, .172  # metres in front of the ankle line, on the ground
ROLL = 45  # degrees of foot roll on the ball before the tip of the toes takes over
UP, FRONT = Vector((0, 0, 1)), Vector((0, -1, 0))


def mirror(v):
    return Vector((-v.x, v.y, v.z))


def frame(y, x):
    """Turn whose Y runs along a bone and whose X is as close to x as possible."""
    y = y.normalized()
    z = x.cross(y).normalized()
    return Matrix((y.cross(z), y, z)).transposed()


class Builder:
    def __init__(self, rig):
        self.rig, self.at = rig, {b.name: b.head_local.copy() for b in rig.data.bones}
        self.rows, self.shapes = {}, {}
        data = bpy.data.armatures.new("Controls")
        self.o = bpy.data.objects.new("Controls", data)
        self.o.matrix_world = rig.matrix_world
        rig.users_collection[0].objects.link(self.o)

    def bone(self, name, parent, head, turn, long, group="Mechanism"):
        self.rows[name] = parent, head.copy(), turn.copy(), long, group
        return name

    def twin(self, joint, parent):
        """Hidden bone that rests exactly like a joint."""
        b = self.rig.data.bones[joint]
        return self.bone("JNT_" + joint, parent, b.head_local, b.matrix_local.to_3x3(), b.length)

    def make(self):
        view = bpy.context.view_layer
        view.objects.active = self.o
        bpy.ops.object.mode_set(mode="EDIT")
        edit = self.o.data.edit_bones
        for name, (parent, head, turn, long, _) in self.rows.items():
            e = edit.new(name)
            e.head, e.tail = head, head + turn.col[1] * long
            e.align_roll(turn.col[2])
            e.use_deform = False
        for name, (parent, *_) in self.rows.items():
            if parent:
                edit[name].parent = edit[parent]
        bpy.ops.object.mode_set(mode="OBJECT")
        groups = {}
        for name in ("Body", "Arms", "Legs", "Hands", "Finger details", "Face", "Mechanism"):
            groups[name] = self.o.data.collections.new(name)
        for name, (*_, group) in self.rows.items():
            groups[group].assign(self.o.data.bones[name])
        groups["Mechanism"].is_visible = groups["Finger details"].is_visible = False

    def pose(self, name):
        return self.o.pose.bones[name]

    def follow(self, name, kind, target, influence=1.0, space="WORLD", **more):
        c = self.pose(name).constraints.new(kind)
        c.name = f"{kind.title().replace('_', ' ')} {target}"
        c.target, c.subtarget = self.o, target
        if kind.startswith("COPY"):
            c.owner_space = c.target_space = space
        for k, v in more.items():
            setattr(c, k, v)
        if isinstance(influence, str):
            self.drive(c, "influence", influence)
        else:
            c.influence = influence
        return c

    def drive(self, owner, path, expression, index=-1):
        """Expression over {bone:channel} terms. Only plain arithmetic, so the file works with scripts switched off."""
        d = (owner.driver_add(path, index) if index >= 0 else owner.driver_add(path)).driver
        while "{" in expression:
            a, b = expression.index("{"), expression.index("}")
            bone, channel = expression[a + 1:b].split(":")
            v = d.variables.new()
            v.name = f"v{len(d.variables)}"
            v.targets[0].id = self.o
            v.targets[0].data_path = f'pose.bones["{bone}"]' + (f'["{channel[1:]}"]' if channel[0] == "@" else f".rotation_euler[{'xyz'.index(channel)}]")
            expression = expression[:a] + v.name + expression[b + 1:]
        d.type, d.expression = "SCRIPTED", expression

    def shape(self, name, kind, size, offset=(0, 0, 0), turn=(0, 0, 0)):
        side = name[-1] if name[-2:-1] == "." else ""
        p = self.pose(name)
        p.custom_shape = shape(kind)
        p.use_custom_shape_bone_size = False
        p.custom_shape_scale_xyz = (size, size, size) if isinstance(size, (int, float)) else size
        p.custom_shape_translation, p.custom_shape_rotation_euler = offset, [math.radians(a) for a in turn]
        p.custom_shape_wire_width = 2
        colour = COLOURS[side]
        p.color.palette = "CUSTOM"
        p.color.custom.normal, p.color.custom.select, p.color.custom.active = colour, [min(1, c + .35) for c in colour], (1, 1, 1)
        self.shapes[name] = kind

    def control(self, name, order="XYZ", move=False, turn=True):
        p = self.pose(name)
        p.rotation_mode = order
        p.lock_scale = (True,) * 3
        p.lock_location = (not move,) * 3
        turn = turn if isinstance(turn, tuple) else (turn,) * 3
        p.lock_rotation = tuple(not t for t in turn)

    def limit(self, name, **axes):
        """Limits in degrees on the turn of a bone from its rest: x=(low, high). Given for the left; on the right Y and Z turn the other way."""
        c = self.pose(name).constraints.new("LIMIT_ROTATION")
        c.name, c.owner_space, c.use_transform_limit = "Limit", "LOCAL", True
        for a, (low, high) in axes.items():
            if name.endswith(".R") and a != "x":
                low, high = -high, -low
            setattr(c, f"use_limit_{a}", True)
            setattr(c, f"min_{a}", math.radians(low)), setattr(c, f"max_{a}", math.radians(high))
        return c

    def switch(self, name, key, value, text):
        p = self.pose(name)
        p[key] = float(value)
        p.id_properties_ui(key).update(min=0.0, max=1.0, soft_min=0.0, soft_max=1.0, default=float(value), description=text)


# ---------- control shapes ----------


def shape(kind):
    """Wire shapes, one metre wide, shared by all controls."""
    name = "Shape " + kind
    if name in bpy.data.objects:
        return bpy.data.objects[name]
    ring = [(math.cos(a) / 2, 0, math.sin(a) / 2) for a in (math.tau * i / 32 for i in range(32))]
    loop = [(i, (i + 1) % 32) for i in range(32)]
    if kind == "circle":  # round the bone
        points, lines = ring, loop
    elif kind == "sphere":
        points = ring + [(x, z, 0) for x, _, z in ring] + [(0, x, z) for x, _, z in ring]
        lines = [(a + k, b + k) for k in (0, 32, 64) for a, b in loop]
    elif kind == "box":
        points = [(x, y, z) for x in (-.5, .5) for y in (-.5, .5) for z in (-.5, .5)]
        lines = [(a, b) for a in range(8) for b in range(a) if sum(abs(p - q) for p, q in zip(points[a], points[b])) == 1]
    elif kind == "root":  # circle on the ground with an arrow to the front
        points = ring + [(-.1, 0, .5), (-.1, 0, .62), (-.18, 0, .62), (0, 0, .78), (.18, 0, .62), (.1, 0, .62), (.1, 0, .5)]
        lines = loop + [(i, i + 1) for i in range(32, 38)]
    elif kind == "roll":  # bent double arrow
        arc = [(0, -.5 * math.cos(a), .5 * math.sin(a)) for a in (math.radians(20 + 140 * i / 16) for i in range(17))]
        points = arc + [(0, arc[0][1] - .04, arc[0][2] + .2), (0, arc[0][1] + .2, arc[0][2] + .08), (0, arc[-1][1] + .04, arc[-1][2] + .2), (0, arc[-1][1] - .2, arc[-1][2] + .08)]
        lines = [(i, i + 1) for i in range(16)] + [(0, 17), (0, 18), (16, 19), (16, 20)]
    else:  # pin: a stem out of the bone with a small diamond
        points = [(0, 0, 0), (0, 0, .7), (.15, 0, .85), (0, 0, 1), (-.15, 0, .85)]
        lines = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 1)]
    m = bpy.data.meshes.new(name)
    m.from_pydata(points, lines, [])
    return bpy.data.objects.new(name, m)


# ---------- the rig ----------


def lay_bones(k):
    """All bones of the armature at rest."""
    at = k.at
    flat = Matrix((Vector((1, 0, 0)), UP, FRONT)).transposed()  # X to its left, Y up, Z to the front, like the joints
    level = Matrix((Vector((1, 0, 0)), FRONT, -UP)).transposed()
    ground = Vector((0, 0, 0))
    k.bone("root", None, ground, flat, .2, "Body")
    k.twin("Root", "root")
    k.bone("hips", "root", at["Pelvis"], flat, .12, "Body")
    k.twin("Pelvis", "hips")
    k.bone("spine", "hips", at["Spine"], flat, .1, "Body")
    parent = "hips"
    for n in ("Spine", "Spine2", "Spine3"):
        parent = k.twin(n, parent)
    k.bone("chest", parent, at["Chest"], flat, .1, "Body")
    k.twin("Chest", "chest")
    k.bone("neck", "chest", at["Neck"], flat, .07, "Body")
    k.twin("Neck", "neck")
    k.bone("head", "neck", at["Head"], flat, .15, "Body")
    k.twin("Head", "head")
    k.bone("jaw", "head", at["Jaw"], frame(FRONT * .9 - UP * .3, Vector((1, 0, 0))), .05, "Face")
    k.twin("Jaw", "jaw")
    eyes = (at["EyeL"] + at["EyeR"]) / 2 + FRONT * .4
    k.bone("MCH_eyes_head", "head", eyes, level, .05)
    k.bone("MCH_eyes", "root", eyes, level, .05)
    k.bone("eyes", "MCH_eyes", eyes, level, .05, "Face")
    for s, sign in (("L", 1), ("R", -1)):
        side = mirror if sign < 0 else (lambda v: v)

        def j(n):
            return side(at[n + s])  # everything is worked out on the left and mirrored back

        def put(name, parent, head, y, x, long, group="Mechanism"):
            turn = frame(y, x)
            if sign < 0:
                turn = Matrix((-mirror(turn.col[0]), mirror(turn.col[1]), mirror(turn.col[2]))).transposed()
            return k.bone(f"{name}.{s}", parent, side(head), turn, long, group)
        left = Vector((1, 0, 0))
        put("eye", "eyes", j("Eye") + FRONT * .4, FRONT, left, .03, "Face")
        put("MCH_eye", "head", j("Eye"), FRONT, left, .03)
        k.twin("Eye" + s, "MCH_eye." + s)
        put("clavicle", "chest", j("Clavicle"), j("Arm") - j("Clavicle"), FRONT, (j("Arm") - j("Clavicle")).length, "Arms")
        k.twin("Clavicle" + s, "clavicle." + s)
        for limb in LIMBS:
            a, b, c = (j(n) for n in limb["joints"])
            bend = (b - a).cross(c - b).normalized()  # X: a turn above 0 closes the limb
            top, low, end = limb["names"]
            base = "clavicle." + s if limb["arm"] else "hips"
            for way in ("fk", "ik", ""):
                pre, tail, group = ("", "_fk", limb["group"]) if way == "fk" else ("MCH_", "_ik" if way else "", "Mechanism")
                put(pre + top + tail, base, a, b - a, bend, (b - a).length, group)
                put(pre + low + tail, f"{pre}{top}{tail}.{s}", b, c - b, bend, (c - b).length, group)
                if way != "ik":
                    put(pre + end + tail, f"{pre}{low}{tail}.{s}", c, *limb["end"](j), .07, group)
            # the turn about the long axis is shared out: half on the first joint of each part, or on its twist joint
            put(f"MCH_{top}_swing", base, a, b - a, bend, (b - a).length)
            put(f"MCH_{top}_half", base, a, b - a, bend, .05)
            k.twin(limb["joints"][0] + s, f"MCH_{top}_half.{s}")
            put(f"MCH_{top}_twist", f"MCH_{top}.{s}", j(limb["twists"][0]), b - a, bend, .05)
            k.twin(limb["twists"][0] + s, f"MCH_{top}_twist.{s}")
            k.twin(limb["joints"][1] + s, f"MCH_{low}.{s}")
            put(f"MCH_{end}_along", f"MCH_{end}.{s}", b, c - b, bend, .05)
            put(f"MCH_{low}_turn", f"MCH_{low}.{s}", b, c - b, bend, (c - b).length)
            put(f"MCH_{low}_twist", f"MCH_{low}.{s}", j(limb["twists"][1]), c - b, bend, .05)
            k.twin(limb["twists"][1] + s, f"MCH_{low}_twist.{s}")
            k.twin(limb["joints"][2] + s, f"MCH_{end}.{s}")
            out = (b - (a + (c - a) * ((b - a).dot(c - a) / (c - a).length_squared))).normalized()
            put(limb["pole"], "root", b + out * .45, FRONT, left, .04, limb["group"])
        hand, foot, toe = j("Hand"), j("Foot"), j("Toe")
        put("hand_ik", "root", hand, *LIMBS[0]["end"](j), .07, "Arms")
        sole = Vector((foot.x, 0, 0))
        put("foot_ik", "root", foot, *LIMBS[1]["end"](j), .12, "Legs")
        put("foot_roll", f"foot_ik.{s}", sole - FRONT * .14, FRONT, left, .05, "Legs")
        for name, parent, y in (("heel", "foot_ik", HEEL), ("tip", "MCH_heel", TIP), ("ball", "MCH_tip", BALL)):
            put("MCH_" + name, f"{parent}.{s}", Vector((foot.x, -y, toe.z if name == "ball" else 0)), FRONT, left, .04)
        put("MCH_foot_ik", f"MCH_ball.{s}", foot, *LIMBS[1]["end"](j), .07)
        put("toe_ik", f"MCH_tip.{s}", toe, FRONT, left, .05, "Legs")
        put("toe_fk", f"foot_fk.{s}", toe, FRONT, left, .05, "Legs")
        put("MCH_toe", f"MCH_foot.{s}", toe, FRONT, left, .05)
        k.twin("Toe" + s, f"MCH_toe.{s}")
        # fingers: X closes the hand, Z spreads it
        knuckles = (j("Index1") + j("Little1")) / 2
        down = (j("Index2") - j("Index1")).normalized()
        put("fist", f"MCH_hand.{s}", knuckles, down, -FRONT, .04, "Hands")
        for f in FINGERS:
            parent = f"MCH_hand.{s}"
            put(f.lower(), parent, j(f + "1"), down, -FRONT, .026, "Hands")
            for n in "123":
                put(f"MCH_{f.lower()}{n}", parent, j(f + n), down, -FRONT, .026)
                parent = put(f"{f.lower()}{n}", f"MCH_{f.lower()}{n}.{s}", j(f + n), down, -FRONT, .024, "Finger details")
                k.twin(f + n + s, parent)


LIMBS = (
    dict(arm=True, group="Arms", joints=("Arm", "Forearm", "Hand"), twists=("UpperTwist", "Twist"), names=("upper_arm", "forearm", "hand"), pole="elbow_pole", bend=(-3, 150),
         end=lambda j: (j("Middle1") - j("Hand"), -FRONT)),
    dict(arm=False, group="Legs", joints=("Thigh", "Calf", "Foot"), twists=("ThighTwist", "CalfTwist"), names=("thigh", "shin", "foot"), pole="knee_pole", bend=(-3, 155),
         end=lambda j: (Vector((0, j("Toe").y - j("Foot").y, 0)), Vector((1, 0, 0)))),
)


def clamp(term, low, high):
    """Term of a driver, held inside its limits even when a number is typed in."""
    return f"min(max({{{term}}}, {math.radians(low)!r}), {math.radians(high)!r})"


def pole_angle(k, top, pole):
    """Angle of the pole for which the limb at rest does not turn."""
    a, b = k.o.data.bones[top], k.o.data.bones[pole]
    tip = a.children[0].children[0].head_local if a.children[0].children else a.children[0].tail_local
    normal = (tip - a.head_local).cross(b.head_local - a.head_local)
    want = normal.cross(a.tail_local - a.head_local)
    x = a.matrix_local.col[0].to_3d()
    return x.angle(want) * (-1 if x.cross(want).angle(a.tail_local - a.head_local) < 1 else 1)


def wire(k):
    """Constraints, drivers, limits."""
    f, p = k.follow, k.pose
    k.control("root", move=True)
    k.control("hips", "YXZ", move=True)
    for n in ("spine", "chest", "neck", "head"):
        k.control(n, "YXZ")
    for n in ("Spine", "Spine2", "Spine3"):
        f("JNT_" + n, "COPY_ROTATION", "spine", 1 / 3, "LOCAL")
    k.limit("spine", x=(-45, 75), y=(-75, 75), z=(-60, 60))
    k.limit("chest", x=(-25, 35), y=(-35, 35), z=(-25, 25))
    k.limit("neck", x=(-35, 40), y=(-45, 45), z=(-30, 30))
    k.limit("head", x=(-40, 40), y=(-50, 50), z=(-30, 30))
    k.control("jaw", turn=(True, False, True))
    k.limit("jaw", x=(0, 25), y=(0, 0), z=(-6, 6))
    k.control("eyes", move=True, turn=False)
    k.switch("eyes", "follow_head", 1, "1: the target moves with the head. 0: it stays in the room, and the eyes hold on to it")
    f("MCH_eyes", "COPY_TRANSFORMS", "MCH_eyes_head", "{eyes:@follow_head}")
    for s in "LR":
        k.control(f"eye.{s}", move=True, turn=False)
        f(f"MCH_eye.{s}", "DAMPED_TRACK", f"eye.{s}", track_axis="TRACK_Y")
        k.limit(f"MCH_eye.{s}", x=(-20, 20), y=(0, 0), z=(-28, 28))
        k.control(f"clavicle.{s}")
        k.limit(f"clavicle.{s}", x=(-15, 45), y=(-25, 25), z=(-25, 25))
        for limb in LIMBS:
            top, low, end = limb["names"]
            word = "arm" if limb["arm"] else "leg"
            goal = f"hand_ik.{s}" if limb["arm"] else f"foot_ik.{s}"
            aim = goal if limb["arm"] else f"MCH_foot_ik.{s}"
            k.switch(goal, "ik", 0 if limb["arm"] else 1, f"1: this control moves the {word}. 0: the three _fk controls turn it. Use the panel to change over without moving the pose")
            ik = "{" + goal + ":@ik}"
            # fk
            k.control(f"{top}_fk.{s}")
            k.control(f"{low}_fk.{s}", turn=(True, False, False))
            k.limit(f"{low}_fk.{s}", x=limb["bend"], y=(0, 0), z=(0, 0))
            k.control(f"{end}_fk.{s}", "YXZ")
            # ik
            k.control(goal, "YXZ", move=True)
            k.control(f"{limb['pole']}.{s}", move=True, turn=False)
            c = p(f"MCH_{low}_ik.{s}").constraints.new("IK")
            c.name = "IK"
            c.target = c.pole_target = k.o
            c.subtarget, c.pole_subtarget, c.chain_count, c.use_stretch, c.iterations = aim, f"{limb['pole']}.{s}", 2, False, 500
            c.pole_angle = pole_angle(k, f"MCH_{top}_ik.{s}", f"{limb['pole']}.{s}")
            q = p(f"MCH_{low}_ik.{s}")
            q.lock_ik_y = q.lock_ik_z = True
            q.use_ik_limit_x, q.ik_min_x, q.ik_max_x = True, math.radians(limb["bend"][0]), math.radians(limb["bend"][1])
            # both together
            for n in (top, low):
                f(f"MCH_{n}.{s}", "COPY_TRANSFORMS", f"{n}_fk.{s}")
                f(f"MCH_{n}.{s}", "COPY_TRANSFORMS", f"MCH_{n}_ik.{s}", ik)
            f(f"MCH_{end}.{s}", "COPY_ROTATION", f"{end}_fk.{s}")
            f(f"MCH_{end}.{s}", "COPY_ROTATION", aim, ik)
            # twist
            f(f"MCH_{top}_swing.{s}", "DAMPED_TRACK", f"MCH_{low}.{s}", track_axis="TRACK_Y")
            f(f"MCH_{top}_half.{s}", "COPY_ROTATION", f"MCH_{top}_swing.{s}")
            f(f"MCH_{top}_half.{s}", "COPY_ROTATION", f"MCH_{top}.{s}", .5)
            f(f"MCH_{low}_turn.{s}", "COPY_ROTATION", f"MCH_{end}_along.{s}")
            f(f"MCH_{low}_turn.{s}", "DAMPED_TRACK", f"MCH_{end}.{s}", track_axis="TRACK_Y")
            f(f"MCH_{low}_twist.{s}", "COPY_ROTATION", f"MCH_{low}_turn.{s}", .5, "LOCAL")
        k.limit(f"hand_fk.{s}", x=(-75, 80), y=(-95, 95), z=(-35, 35))
        k.limit(f"foot_fk.{s}", x=(-50, 60), y=(-35, 35), z=(-30, 30))
        leg = "{foot_ik." + s + ":@ik}"
        roll = clamp(f"foot_roll.{s}:x", -45, 100)
        k.control(f"foot_roll.{s}", turn=(True, False, False))
        k.limit(f"foot_roll.{s}", x=(-45, 100))
        for name, way in (("heel", f"min({roll}, 0)"), ("ball", f"max(min({roll}, {math.radians(ROLL)!r}), 0)"), ("tip", f"max({roll} - {math.radians(ROLL)!r}, 0)")):
            p(f"MCH_{name}.{s}").rotation_mode = "XYZ"
            k.drive(p(f"MCH_{name}.{s}"), "rotation_euler", way, 0)
        for n in ("toe_ik", "toe_fk"):
            k.control(f"{n}.{s}", turn=(True, False, False))
            k.limit(f"{n}.{s}", x=(-60, 40), y=(0, 0), z=(0, 0))
        f(f"MCH_toe.{s}", "COPY_ROTATION", f"toe_fk.{s}")
        f(f"MCH_toe.{s}", "COPY_ROTATION", f"toe_ik.{s}", leg)
        # fingers
        k.control(f"fist.{s}", turn=(True, False, False))
        k.limit(f"fist.{s}", x=(0, 90))
        fist = clamp(f"fist.{s}:x", 0, 90)
        for name in FINGERS:
            n = name.lower()
            k.control(f"{n}.{s}", turn=(True, False, True))
            k.limit(f"{n}.{s}", x=(-15, 100), y=(0, 0), z=(-20, 20))
            for i, turn in enumerate(FIST[name]):
                q = p(f"MCH_{n}{i + 1}.{s}")
                q.rotation_mode = "XYZ"
                for axis, angle in enumerate(turn):
                    terms = [f"{fist} * {angle * (-1 if axis and s == 'R' else 1) / 90!r}"] if angle else []
                    terms += [clamp(f"{n}.{s}:x", -15, 100) + f" * {CURL[i]}"] if axis == 0 else [clamp(f"{n}.{s}:z", -20, 20)] if axis == 2 and i == 0 else []
                    if terms:
                        k.drive(q, "rotation_euler", " + ".join(terms), axis)
                k.control(f"{n}{i + 1}.{s}")


def draw(k):
    """Shapes and colours."""
    k.shape("root", "root", .7)
    k.shape("hips", "circle", (.46, .46, .38))
    k.shape("spine", "circle", (.38, .38, .32), (0, .03, 0))
    k.shape("chest", "circle", (.44, .44, .36), (0, .04, 0))
    k.shape("neck", "circle", .19)
    k.shape("head", "circle", .3, (0, .29, 0))
    k.shape("jaw", "box", (.05, .012, .02), (0, .06, 0))
    k.shape("eyes", "box", (.17, .004, .07))
    for s in "LR":
        k.shape(f"eye.{s}", "circle", .045)
        k.shape(f"clavicle.{s}", "pin", .16, (0, .06, 0), (0, 0, 0))
        k.shape(f"upper_arm_fk.{s}", "circle", .17, (0, .1, 0))
        k.shape(f"forearm_fk.{s}", "circle", .14, (0, .04, 0))
        k.shape(f"hand_fk.{s}", "circle", .13, (0, .01, 0))
        k.shape(f"hand_ik.{s}", "box", (.12, .10, .07), (0, .05, 0))
        k.shape(f"elbow_pole.{s}", "sphere", .05)
        k.shape(f"thigh_fk.{s}", "circle", .24, (0, .14, 0))
        k.shape(f"shin_fk.{s}", "circle", .18, (0, .06, 0))
        k.shape(f"foot_fk.{s}", "circle", .15, (0, .03, 0))
        k.shape(f"foot_ik.{s}", "box", (.12, .27, .015), (0, .06, .09))
        k.shape(f"foot_roll.{s}", "roll", .11, (0, 0, -.06))
        k.shape(f"knee_pole.{s}", "sphere", .06)
        for n in ("toe_ik", "toe_fk"):
            k.shape(f"{n}.{s}", "box", (.09, .05, .03), (0, .03, 0))
        k.shape(f"fist.{s}", "box", (.10, .012, .012), (0, .01, -.07))
        for f in FINGERS:
            k.shape(f"{f.lower()}.{s}", "pin", .035, (0, 0, 0), (0, 180, 0))
            for n in "123":
                k.shape(f"{f.lower()}{n}.{s}", "circle", .021, (0, .008, 0))
    # only the controls that are in use are shown
    for s in "LR":
        for limb in LIMBS:
            goal = "hand_ik" if limb["arm"] else "foot_ik"
            for n in [f"{n}_fk" for n in limb["names"]] + ([] if limb["arm"] else ["toe_fk"]):
                k.drive(k.o.data.bones[f"{n}.{s}"], "hide", f"{{{goal}.{s}:@ik}} > .5")
            for n in [goal, limb["pole"]] + ([] if limb["arm"] else ["foot_roll", "toe_ik"]):
                if n != goal:  # the goal carries the switch, so it always stays in reach
                    k.drive(k.o.data.bones[f"{n}.{s}"], "hide", f"{{{goal}.{s}:@ik}} <= .5")


def bind(rig, controls):
    """Lets the 65 joints follow the controls."""
    for b in rig.pose.bones:
        for c in [c for c in b.constraints if c.name.startswith("Controls")]:
            b.constraints.remove(c)
        for kind in ("COPY_ROTATION",) + (("COPY_LOCATION",) if b.name in ("Root", "Pelvis") else ()):
            c = b.constraints.new(kind)
            c.name = "Controls " + kind.split("_")[1].lower()
            c.target, c.subtarget = controls, "JNT_" + b.name


def attach(rig):
    k = Builder(rig)
    lay_bones(k)
    k.make()
    wire(k)
    draw(k)
    k.o.show_in_front, k.o.data.display_type = True, "WIRE"
    bind(rig, k.o)
    bpy.context.view_layer.update()
    return k.o


def release(rig, controls):
    """Takes the controls away; the joints go back to rest."""
    for b in rig.pose.bones:
        for c in [c for c in b.constraints if c.name.startswith("Controls")]:
            b.constraints.remove(c)
    data = controls.data
    bpy.data.objects.remove(controls)
    bpy.data.armatures.remove(data)
