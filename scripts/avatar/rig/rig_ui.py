"""Panel of the standard 65 rig (sidebar of the 3D view, tab "Rig"): changes a limb over between IK and FK without moving the pose.

In rig.blend it loads by itself where Auto Run Python Scripts is on. Otherwise: Scripting workspace, text rig_ui.py, Run Script.
"""
import bpy

LIMBS = {"arm": dict(chain=("upper_arm", "forearm", "hand"), goal="hand_ik", pole="elbow_pole"),
         "leg": dict(chain=("thigh", "shin", "foot"), goal="foot_ik", pole="knee_pole")}
GROUPS = ("Body", "Arms", "Legs", "Hands", "Finger details", "Face")


def put(o, name, matrix):
    o.pose.bones[name].matrix = matrix
    bpy.context.view_layer.update()


def to_fk(o, limb, side):
    """The _fk controls take over the present pose."""
    d = LIMBS[limb]
    for n in d["chain"] + (("toe",) if limb == "leg" else ()):
        put(o, f"{n}_fk.{side}", o.pose.bones[f"MCH_{n}.{side}"].matrix.copy())
    change(o, limb, side, 0)


def to_ik(o, limb, side):
    """The goal and the pole take over the present pose; the foot roll goes back to 0."""
    d, p = LIMBS[limb], o.pose.bones
    top, low, end = (p[f"MCH_{n}.{side}"] for n in d["chain"])
    goal, toe = end.matrix.copy(), limb == "leg" and p[f"MCH_toe.{side}"].matrix.copy()
    a, b, c = top.matrix.translation, low.matrix.translation, end.matrix.translation
    rest = o.data.bones
    pole = rest[f"{d['pole']}.{side}"]
    outward = top.matrix.to_3x3() @ rest[top.name].matrix_local.to_3x3().inverted() @ (pole.head_local - rest[low.name].head_local)
    way = top.matrix.col[0].to_3d().cross(c - a).normalized()
    way *= .45 if way.dot(outward) > 0 else -.45
    at = pole.matrix_local.copy()
    at.translation = b + way
    if toe:
        p[f"foot_roll.{side}"].rotation_euler = 0, 0, 0
    put(o, f"{d['goal']}.{side}", goal)
    put(o, f"{d['pole']}.{side}", at)
    if toe:
        put(o, f"toe_ik.{side}", toe)
    change(o, limb, side, 1)


def change(o, limb, side, value):
    o.pose.bones[f"{LIMBS[limb]['goal']}.{side}"]["ik"] = float(value)
    o.update_tag()
    bpy.context.view_layer.update()


class RIG65_OT_switch(bpy.types.Operator):
    """Change over between IK and FK; the pose stays where it is"""
    bl_idname, bl_label, bl_options = "rig65.switch", "IK / FK", {"REGISTER", "UNDO"}
    limb: bpy.props.StringProperty()
    side: bpy.props.StringProperty()

    @classmethod
    def poll(cls, context):
        return controls(context) is not None

    def execute(self, context):
        o = controls(context)
        now = o.pose.bones[f"{LIMBS[self.limb]['goal']}.{self.side}"]["ik"] > .5
        (to_fk if now else to_ik)(o, self.limb, self.side)
        return {"FINISHED"}


class RIG65_PT_panel(bpy.types.Panel):
    bl_idname, bl_label, bl_space_type, bl_region_type, bl_category = "RIG65_PT_panel", "Standard 65", "VIEW_3D", "UI", "Rig"

    @classmethod
    def poll(cls, context):
        return controls(context) is not None

    def draw(self, context):
        o, box = controls(context), self.layout.column(align=True)
        for limb, d in LIMBS.items():
            for side in "LR":
                p = o.pose.bones[f"{d['goal']}.{side}"]
                row = box.row(align=True)
                row.label(text=f"{limb.title()} {side}: {'IK' if p['ik'] > .5 else 'FK'}")
                b = row.operator("rig65.switch", text="to FK" if p["ik"] > .5 else "to IK")
                b.limb, b.side = limb, side
        self.layout.prop(o.pose.bones["eyes"], '["follow_head"]', text="Eyes follow head", slider=True)
        box = self.layout.column(align=True)
        for n in GROUPS:
            box.prop(o.data.collections[n], "is_visible", text=n, toggle=True)


def controls(context):
    o = context.object
    return o if o and o.type == "ARMATURE" and "hand_ik.L" in o.pose.bones else None


def register():
    unregister()  # an earlier run of this script may have left its own classes
    for c in (RIG65_OT_switch, RIG65_PT_panel):
        bpy.utils.register_class(c)


def unregister():
    for name in ("RIG65_PT_panel", "RIG65_OT_switch"):
        old = getattr(bpy.types, name, None)
        if old:
            bpy.utils.unregister_class(old)


if __name__ == "__main__":
    register()
