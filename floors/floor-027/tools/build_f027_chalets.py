"""Floor 27 — build two Alpine timber-and-stone pitched-roof snow chalets in Blender 5.3.

  chalet027_a        Cozy Ronbaru snow chalet (inn / shop / watch barracks)
  chalet027_b        Grand cross-gabled Alpine guild hall / longhouse

Each GLB has clean named materials (stone, plaster, timber, slate, window, snow_cap) so
the runtime InstancedMesh loader can hide `snow_cap` cleanly when the snow toggle is off!
All geometry is authored in the placed Y-up frame and grounded strictly at Y=0.

Usage:
  python floors/floor-027/tools/f027_chalet_textures.py <texdir> 512
  blender -b --factory-startup -P floors/floor-027/tools/build_f027_chalets.py -- --tex <texdir> --out <outdir>
"""
import math
import os
import sys

import bpy
from mathutils import Vector


def P(x, y, z):
    """Placed (x, y-up, z) -> Blender (x, -z, y)."""
    return Vector((x, -z, y))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load_img(path, noncolor):
    im = bpy.data.images.load(path, check_existing=True)
    im.colorspace_settings.name = "Non-Color" if noncolor else "sRGB"
    return im


def make_mat(name, texdir, prefix, emissive=False, emi_strength=1.9):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")

    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = load_img(os.path.join(texdir, f"{prefix}_base.png"), False)
    nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])

    o = nt.nodes.new("ShaderNodeTexImage")
    o.image = load_img(os.path.join(texdir, f"{prefix}_orm.png"), True)
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(o.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    n = nt.nodes.new("ShaderNodeTexImage")
    n.image = load_img(os.path.join(texdir, f"{prefix}_normal.png"), True)
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = 0.9
    nt.links.new(n.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])

    if emissive:
        e = nt.nodes.new("ShaderNodeTexImage")
        e.image = load_img(os.path.join(texdir, f"{prefix}_emi.png"), False)
        nt.links.new(e.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emi_strength
    bsdf.inputs["Metallic"].default_value = 0.0
    m.use_backface_culling = False
    return m


class MB:
    def __init__(self):
        self.v = []
        self.f = []
        self.uv = []

    def _add_face(self, pts, uvs):
        i = len(self.v)
        self.v.extend([P(*p) for p in pts])
        self.f.append(tuple(range(i, i + len(pts))))
        self.uv.append(uvs)

    def box(self, cx, cy, cz, w, h, d, uv_tile=2.2, unit_uv=False, rx=0.0, ry=0.0, rz=0.0):
        hw, hh, hd = w * 0.5, h * 0.5, d * 0.5
        corners = [
            (-hw, -hh, -hd), (hw, -hh, -hd), (hw, hh, -hd), (-hw, hh, -hd),
            (-hw, -hh, hd), (hw, -hh, hd), (hw, hh, hd), (-hw, hh, hd),
        ]
        crx, srx = math.cos(rx), math.sin(rx)
        cry, sry = math.cos(ry), math.sin(ry)
        crz, srz = math.cos(rz), math.sin(rz)

        def xf(p):
            x, y, z = p
            # X
            y, z = y * crx - z * srx, y * srx + z * crx
            # Z
            x, y = x * crz - y * srz, x * srz + y * crz
            # Y
            x, z = x * cry + z * sry, -x * sry + z * cry
            return (cx + x, cy + y, cz + z)

        pts = [xf(c) for c in corners]
        faces = [
            ((4, 5, 6, 7), w, h),  # +Z front
            ((1, 0, 3, 2), w, h),  # -Z back
            ((5, 1, 2, 6), d, h),  # +X right
            ((0, 4, 7, 3), d, h),  # -X left
            ((3, 7, 6, 2), w, d),  # +Y top
            ((0, 1, 5, 4), w, d),  # -Y bottom
        ]
        for idx, fw, fh in faces:
            u1 = 1.0 if unit_uv else max(0.25, fw / uv_tile)
            v1 = 1.0 if unit_uv else max(0.25, fh / uv_tile)
            self._add_face([pts[k] for k in idx], [(0, 0), (u1, 0), (u1, v1), (0, v1)])

    def prism_gable_x(self, cx, base_y, cz, length_x, width_z, ridge_h, uv_tile=2.2):
        """Triangular gable prism running along X axis (ridge along X)."""
        hl = length_x * 0.5
        hw = width_z * 0.5
        a0 = (cx - hl, base_y, cz - hw)
        b0 = (cx - hl, base_y, cz + hw)
        c0 = (cx - hl, base_y + ridge_h, cz)
        a1 = (cx + hl, base_y, cz - hw)
        b1 = (cx + hl, base_y, cz + hw)
        c1 = (cx + hl, base_y + ridge_h, cz)
        # triangle ends
        self._add_face([a0, b0, c0], [(0, 0), (width_z / uv_tile, 0), (width_z * 0.5 / uv_tile, ridge_h / uv_tile)])
        self._add_face([b1, a1, c1], [(0, 0), (width_z / uv_tile, 0), (width_z * 0.5 / uv_tile, ridge_h / uv_tile)])
        # slopes
        sl = math.hypot(hw, ridge_h)
        self._add_face([b0, b1, c1, c0], [(0, 0), (length_x / uv_tile, 0), (length_x / uv_tile, sl / uv_tile), (0, sl / uv_tile)])
        self._add_face([a1, a0, c0, c1], [(0, 0), (length_x / uv_tile, 0), (length_x / uv_tile, sl / uv_tile), (0, sl / uv_tile)])
        # underside
        self._add_face([a0, a1, b1, b0], [(0, 0), (length_x / uv_tile, 0), (length_x / uv_tile, width_z / uv_tile), (0, width_z / uv_tile)])

    def prism_gable_z(self, cx, base_y, cz, width_x, length_z, ridge_h, uv_tile=2.2):
        """Triangular gable prism running along Z axis (ridge along Z)."""
        hw = width_x * 0.5
        hl = length_z * 0.5
        a0 = (cx - hw, base_y, cz - hl)
        b0 = (cx + hw, base_y, cz - hl)
        c0 = (cx, base_y + ridge_h, cz - hl)
        a1 = (cx - hw, base_y, cz + hl)
        b1 = (cx + hw, base_y, cz + hl)
        c1 = (cx, base_y + ridge_h, cz + hl)
        self._add_face([b0, a0, c0], [(0, 0), (width_x / uv_tile, 0), (width_x * 0.5 / uv_tile, ridge_h / uv_tile)])
        self._add_face([a1, b1, c1], [(0, 0), (width_x / uv_tile, 0), (width_x * 0.5 / uv_tile, ridge_h / uv_tile)])
        sl = math.hypot(hw, ridge_h)
        self._add_face([b1, b0, c0, c1], [(0, 0), (length_z / uv_tile, 0), (length_z / uv_tile, sl / uv_tile), (0, sl / uv_tile)])
        self._add_face([a0, a1, c1, c0], [(0, 0), (length_z / uv_tile, 0), (length_z / uv_tile, sl / uv_tile), (0, sl / uv_tile)])
        self._add_face([a1, a0, b0, b1], [(0, 0), (width_x / uv_tile, 0), (width_x / uv_tile, length_z / uv_tile), (0, length_z / uv_tile)])

    def roof_slab_pair_x(self, cx, eave_y, cz, length_x, half_span_z, ridge_h, thickness=0.22, uv_tile=2.2):
        """Two true pitched roof slabs meeting at ridge (running along X axis)."""
        slope_len = math.hypot(half_span_z, ridge_h)
        ang = math.atan2(ridge_h, half_span_z)
        mid_y = eave_y + ridge_h * 0.5
        mid_z = half_span_z * 0.5
        self.box(cx, mid_y, cz + mid_z, length_x, thickness, slope_len + 0.14, uv_tile=uv_tile, rx=ang)
        self.box(cx, mid_y, cz - mid_z, length_x, thickness, slope_len + 0.14, uv_tile=uv_tile, rx=-ang)

    def roof_slab_pair_z(self, cx, eave_y, cz, half_span_x, length_z, ridge_h, thickness=0.22, uv_tile=2.2):
        """Two true pitched roof slabs meeting at ridge (running along Z axis)."""
        slope_len = math.hypot(half_span_x, ridge_h)
        ang = math.atan2(ridge_h, half_span_x)
        mid_y = eave_y + ridge_h * 0.5
        mid_x = half_span_x * 0.5
        self.box(cx + mid_x, mid_y, cz, slope_len + 0.14, thickness, length_z, uv_tile=uv_tile, rz=-ang)
        self.box(cx - mid_x, mid_y, cz, slope_len + 0.14, thickness, length_z, uv_tile=uv_tile, rz=ang)

    def to_object(self, name, mat):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(p) for p in self.v], [], [list(f) for f in self.f])
        me.update()
        uvl = me.uv_layers.new(name="UVMap")
        for poly, uvs in zip(me.polygons, self.uv):
            for li, uv in zip(poly.loop_indices, uvs):
                uvl.data[li].uv = uv
        me.materials.append(mat)
        for p in me.polygons:
            p.use_smooth = False
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def add_window(timber, window, cx, cy, cz, w, h, face):
    """Add framed glowing mullion window + sloped sill + side shutters on specified face."""
    if face in ("+z", "-z"):
        s = 1.0 if face == "+z" else -1.0
        window.box(cx, cy, cz + s * 0.04, w, h, 0.08, unit_uv=True)
        # frame bars
        timber.box(cx, cy + h * 0.5 + 0.06, cz + s * 0.08, w + 0.22, 0.12, 0.14)
        timber.box(cx, cy - h * 0.5 - 0.07, cz + s * 0.11, w + 0.28, 0.12, 0.22)  # sill
        timber.box(cx - w * 0.5 - 0.06, cy, cz + s * 0.08, 0.12, h + 0.04, 0.14)
        timber.box(cx + w * 0.5 + 0.06, cy, cz + s * 0.08, 0.12, h + 0.04, 0.14)
        # shutters
        timber.box(cx - w * 0.5 - 0.24, cy, cz + s * 0.07, 0.26, h + 0.02, 0.06)
        timber.box(cx + w * 0.5 + 0.24, cy, cz + s * 0.07, 0.26, h + 0.02, 0.06)
    else:
        s = 1.0 if face == "+x" else -1.0
        window.box(cx + s * 0.04, cy, cz, 0.08, h, w, unit_uv=True)
        timber.box(cx + s * 0.08, cy + h * 0.5 + 0.06, cz, 0.14, 0.12, w + 0.22)
        timber.box(cx + s * 0.11, cy - h * 0.5 - 0.07, cz, 0.22, 0.12, w + 0.28)
        timber.box(cx + s * 0.08, cy, cz - w * 0.5 - 0.06, 0.14, h + 0.04, 0.12)
        timber.box(cx + s * 0.08, cy, cz + w * 0.5 + 0.06, 0.14, h + 0.04, 0.12)


def build_chalet_a(low, texdir, out_path):
    """Cozy two-story Alpine snow chalet (~7.0m x 5.4m)."""
    reset()
    mats = {
        "stone": make_mat("stone", texdir, "chalet_stone"),
        "plaster": make_mat("plaster", texdir, "chalet_plaster"),
        "timber": make_mat("timber", texdir, "chalet_timber"),
        "slate": make_mat("slate", texdir, "chalet_slate"),
        "window": make_mat("window", texdir, "chalet_window", emissive=True, emi_strength=2.2),
        "snow_cap": make_mat("snow_cap", texdir, "chalet_snow"),
    }
    stone, plaster, timber, slate, window, snow = MB(), MB(), MB(), MB(), MB(), MB()

    bw, bd = 6.8, 5.2
    plinth_h = 0.85
    f1_h = 2.65
    f2_h = 2.15
    eave_y = plinth_h + f1_h + f2_h
    ridge_h = 2.55

    # Grounded stone foundation plinth (min Y = 0.0)
    stone.box(0, plinth_h * 0.5, 0, bw + 0.36, plinth_h, bd + 0.36)
    # Front stone entry steps
    stone.box(0, 0.18, bd * 0.5 + 0.52, 2.1, 0.36, 0.92)
    stone.box(0, 0.42, bd * 0.5 + 0.30, 1.85, 0.32, 0.55)

    # First-floor cream stucco core
    plaster.box(0, plinth_h + f1_h * 0.5, 0, bw, f1_h, bd)
    # Jetty overhang upper floor (dark cedar alpine cladding)
    uw, ud = bw + 0.36, bd + 0.36
    timber.box(0, plinth_h + f1_h + f2_h * 0.5, 0, uw, f2_h, ud)
    # Gable triangles filled with stucco/timber
    plaster.prism_gable_x(0, eave_y, 0, uw - 0.08, ud - 0.08, ridge_h - 0.18)

    # Half-timber corner posts & mid belly beam on ground floor
    for sx in (-1, 1):
        for sz in (-1, 1):
            timber.box(sx * (bw * 0.5 + 0.02), plinth_h + f1_h * 0.5, sz * (bd * 0.5 + 0.02), 0.28, f1_h + 0.08, 0.28)
    timber.box(0, plinth_h + f1_h, bd * 0.5 + 0.1, bw + 0.42, 0.22, 0.24)
    timber.box(0, plinth_h + f1_h, -bd * 0.5 - 0.1, bw + 0.42, 0.22, 0.24)
    timber.box(bw * 0.5 + 0.1, plinth_h + f1_h, 0, 0.24, 0.22, bd + 0.42)
    timber.box(-bw * 0.5 - 0.1, plinth_h + f1_h, 0, 0.24, 0.22, bd + 0.42)

    if not low:
        # Diagonal knee braces under upper jetty on front & back
        for sx in (-1, 1):
            timber.box(sx * 2.55, plinth_h + f1_h - 0.28, bd * 0.5 + 0.14, 0.16, 0.65, 0.16, rx=0.62)
            timber.box(sx * 2.55, plinth_h + f1_h - 0.28, -bd * 0.5 - 0.14, 0.16, 0.65, 0.16, rx=-0.62)
        # Front balcony deck + posts + railing
        bal_z = ud * 0.5 + 0.48
        timber.box(0, plinth_h + f1_h + 0.06, bal_z, 3.6, 0.14, 0.96)
        timber.box(0, plinth_h + f1_h + 0.92, bal_z + 0.42, 3.65, 0.12, 0.12)
        for bx in (-1.72, -0.86, 0, 0.86, 1.72):
            timber.box(bx, plinth_h + f1_h + 0.5, bal_z + 0.42, 0.10, 0.86, 0.10)
        snow.box(0, plinth_h + f1_h + 1.02, bal_z + 0.42, 3.6, 0.10, 0.16)

    # Heavy planked front door + pitched porch awning
    timber.box(0, plinth_h + 1.15, bd * 0.5 + 0.08, 1.24, 2.28, 0.16)
    timber.box(0, plinth_h + 2.48, bd * 0.5 + 0.52, 2.05, 0.14, 1.05, rx=0.28)
    timber.box(-0.92, plinth_h + 1.2, bd * 0.5 + 0.88, 0.14, 2.38, 0.14)
    timber.box(0.92, plinth_h + 1.2, bd * 0.5 + 0.88, 0.14, 2.38, 0.14)
    if not low:
        snow.box(0, plinth_h + 2.60, bd * 0.5 + 0.52, 2.0, 0.12, 0.98, rx=0.28)

    # Windows on all 4 walls
    add_window(timber, window, -1.95, plinth_h + 1.48, bd * 0.5, 0.95, 1.06, "+z")
    add_window(timber, window, 1.95, plinth_h + 1.48, bd * 0.5, 0.95, 1.06, "+z")
    add_window(timber, window, 0, plinth_h + f1_h + 1.12, ud * 0.5, 1.1, 0.96, "+z")
    add_window(timber, window, -1.65, plinth_h + 1.48, -bd * 0.5, 0.95, 1.02, "-z")
    add_window(timber, window, 1.65, plinth_h + 1.48, -bd * 0.5, 0.95, 1.02, "-z")
    add_window(timber, window, bw * 0.5, plinth_h + 1.48, 0, 0.95, 1.02, "+x")
    add_window(timber, window, -bw * 0.5, plinth_h + 1.48, 0, 0.95, 1.02, "-x")
    add_window(timber, window, uw * 0.5, plinth_h + f1_h + 1.05, 0, 0.9, 0.9, "+x")
    add_window(timber, window, -uw * 0.5, plinth_h + f1_h + 1.05, 0, 0.9, 0.9, "-x")

    # Main overhanging pitched gable roof + ridge beam
    roof_len = uw + 1.4
    half_span = ud * 0.5 + 0.85
    slate.roof_slab_pair_x(0, eave_y - 0.14, 0, roof_len, half_span, ridge_h + 0.14, thickness=0.22)
    timber.box(0, eave_y + ridge_h + 0.04, 0, roof_len + 0.12, 0.22, 0.22)
    # Sculpted snow blanket resting flush on top of the pitched roof slabs (toggleable!)
    snow.roof_slab_pair_x(0, eave_y + 0.04, 0, roof_len - 0.16, half_span - 0.06, ridge_h + 0.14, thickness=0.18)

    if not low:
        # Exposed rafter tails along eaves
        for rx_pos in (-3.6, -2.4, -1.2, 0.0, 1.2, 2.4, 3.6):
            timber.box(rx_pos, eave_y - 0.22, ud * 0.5 + 0.45, 0.14, 0.18, 0.95, rx=0.62)
            timber.box(rx_pos, eave_y - 0.22, -ud * 0.5 - 0.45, 0.14, 0.18, 0.95, rx=-0.62)
        # Front roof dormer
        timber.box(1.55, eave_y + 0.95, ud * 0.5 - 0.65, 1.35, 1.15, 1.45)
        slate.roof_slab_pair_z(1.55, eave_y + 1.48, ud * 0.5 - 0.62, 0.92, 1.72, 0.68, thickness=0.14)
        snow.roof_slab_pair_z(1.55, eave_y + 1.60, ud * 0.5 - 0.62, 0.88, 1.64, 0.68, thickness=0.12)
        add_window(timber, window, 1.55, eave_y + 1.0, ud * 0.5 + 0.08, 0.68, 0.66, "+z")

    # Tall tapered stone chimney piercing rear roof slope + cap + snow ledge
    ch_x, ch_z = -1.95, -1.35
    stone.box(ch_x, eave_y + 1.65, ch_z, 0.92, 2.95, 0.92)
    stone.box(ch_x, eave_y + 3.16, ch_z, 1.16, 0.22, 1.16)
    snow.box(ch_x, eave_y + 3.31, ch_z, 1.08, 0.12, 1.08)

    for name, mb in (("stone", stone), ("plaster", plaster), ("timber", timber), ("slate", slate), ("window", window), ("snow_cap", snow)):
        if mb.f:
            mb.to_object(name, mats[name])

    export_glb(out_path)


def build_chalet_b(low, texdir, out_path):
    """Grand cross-gabled Alpine guild hall / inn (~8.6m x 6.4m)."""
    reset()
    mats = {
        "stone": make_mat("stone", texdir, "chalet_stone"),
        "plaster": make_mat("plaster", texdir, "chalet_plaster"),
        "timber": make_mat("timber", texdir, "chalet_timber"),
        "slate": make_mat("slate", texdir, "chalet_slate"),
        "window": make_mat("window", texdir, "chalet_window", emissive=True, emi_strength=2.2),
        "snow_cap": make_mat("snow_cap", texdir, "chalet_snow"),
    }
    stone, plaster, timber, slate, window, snow = MB(), MB(), MB(), MB(), MB(), MB()

    bw, bd = 8.4, 6.2
    plinth_h = 0.95
    f1_h = 2.95
    f2_h = 2.35
    eave_y = plinth_h + f1_h + f2_h
    ridge_h = 2.95

    # Grounded stone plinth (min Y = 0.0)
    stone.box(0, plinth_h * 0.5, 0, bw + 0.44, plinth_h, bd + 0.44)
    # Wide front entry stone staircase
    stone.box(0, 0.22, bd * 0.5 + 0.95, 3.2, 0.44, 1.1)
    stone.box(0, 0.50, bd * 0.5 + 0.52, 2.8, 0.42, 0.72)

    # First-floor cream stucco hall
    plaster.box(0, plinth_h + f1_h * 0.5, 0, bw, f1_h, bd)
    # Upper floor timber-framed gallery (slight overhang)
    uw, ud = bw + 0.4, bd + 0.4
    plaster.box(0, plinth_h + f1_h + f2_h * 0.5, 0, uw, f2_h, ud)
    plaster.prism_gable_x(0, eave_y, 0, uw - 0.08, ud - 0.08, ridge_h - 0.2)

    # Cross-gable front projecting wing
    ww, wd = 3.8, 1.85
    stone.box(0, plinth_h * 0.5, bd * 0.5 + wd * 0.35, ww + 0.2, plinth_h, wd * 0.7 + 0.2)
    plaster.box(0, plinth_h + f1_h * 0.5, bd * 0.5 + wd * 0.35, ww, f1_h, wd * 0.7)
    timber.box(0, plinth_h + f1_h + f2_h * 0.5, bd * 0.5 + wd * 0.42, ww + 0.22, f2_h, wd * 0.85)
    plaster.prism_gable_z(0, eave_y, bd * 0.5 + wd * 0.42, ww + 0.16, wd * 0.85, 2.35)

    # Half-timber framing grid
    for sx in (-1, 1):
        for sz in (-1, 1):
            timber.box(sx * (bw * 0.5 + 0.04), plinth_h + f1_h * 0.5, sz * (bd * 0.5 + 0.04), 0.30, f1_h + 0.1, 0.30)
            timber.box(sx * (uw * 0.5 + 0.04), plinth_h + f1_h + f2_h * 0.5, sz * (ud * 0.5 + 0.04), 0.28, f2_h + 0.1, 0.28)
    for fx in (-2.2, 2.2):
        timber.box(fx, plinth_h + f1_h * 0.5, -bd * 0.5 - 0.04, 0.24, f1_h, 0.22)
        timber.box(fx, plinth_h + f1_h + f2_h * 0.5, -ud * 0.5 - 0.04, 0.22, f2_h, 0.22)
    timber.box(0, plinth_h + f1_h, bd * 0.5 + 0.12, bw + 0.48, 0.24, 0.28)
    timber.box(0, plinth_h + f1_h, -bd * 0.5 - 0.12, bw + 0.48, 0.24, 0.28)
    timber.box(bw * 0.5 + 0.12, plinth_h + f1_h, 0, 0.28, 0.24, bd + 0.48)
    timber.box(-bw * 0.5 - 0.12, plinth_h + f1_h, 0, 0.28, 0.24, bd + 0.48)

    # Double grand wooden doors in front wing
    timber.box(0, plinth_h + 1.25, bd * 0.5 + wd * 0.7 + 0.08, 1.85, 2.48, 0.18)

    # Windows on all faces
    front_wing_z = bd * 0.5 + wd * 0.85
    add_window(timber, window, -0.95, plinth_h + f1_h + 1.22, front_wing_z, 0.96, 1.04, "+z")
    add_window(timber, window, 0.95, plinth_h + f1_h + 1.22, front_wing_z, 0.96, 1.04, "+z")
    add_window(timber, window, -3.0, plinth_h + 1.62, bd * 0.5, 1.05, 1.12, "+z")
    add_window(timber, window, 3.0, plinth_h + 1.62, bd * 0.5, 1.05, 1.12, "+z")
    add_window(timber, window, -3.0, plinth_h + f1_h + 1.22, ud * 0.5, 1.0, 1.04, "+z")
    add_window(timber, window, 3.0, plinth_h + f1_h + 1.22, ud * 0.5, 1.0, 1.04, "+z")
    add_window(timber, window, -2.5, plinth_h + 1.62, -bd * 0.5, 1.05, 1.12, "-z")
    add_window(timber, window, 2.5, plinth_h + 1.62, -bd * 0.5, 1.05, 1.12, "-z")
    add_window(timber, window, 0, plinth_h + f1_h + 1.22, -ud * 0.5, 1.15, 1.04, "-z")
    add_window(timber, window, bw * 0.5, plinth_h + 1.62, 0, 1.15, 1.1, "+x")
    add_window(timber, window, -bw * 0.5, plinth_h + 1.62, 0, 1.15, 1.1, "-x")
    add_window(timber, window, uw * 0.5, plinth_h + f1_h + 1.22, 0, 1.05, 1.0, "+x")
    add_window(timber, window, -uw * 0.5, plinth_h + f1_h + 1.22, 0, 1.05, 1.0, "-x")

    # Main roof (ridge along X) + cross-gable wing roof (ridge along Z)
    roof_len = uw + 1.6
    half_span = ud * 0.5 + 0.95
    slate.roof_slab_pair_x(0, eave_y - 0.14, 0, roof_len, half_span, ridge_h + 0.16, thickness=0.24)
    timber.box(0, eave_y + ridge_h + 0.06, 0, roof_len + 0.14, 0.24, 0.24)
    snow.roof_slab_pair_x(0, eave_y + 0.06, 0, roof_len - 0.16, half_span - 0.08, ridge_h + 0.16, thickness=0.20)

    wing_half_x = ww * 0.5 + 0.65
    wing_len_z = wd + 1.6
    wing_cz = bd * 0.5 + wd * 0.35
    slate.roof_slab_pair_z(0, eave_y - 0.10, wing_cz, wing_half_x, wing_len_z, 2.45, thickness=0.20)
    snow.roof_slab_pair_z(0, eave_y + 0.08, wing_cz, wing_half_x - 0.08, wing_len_z - 0.14, 2.45, thickness=0.16)

    if not low:
        # Decorative diagonal gable trusses + ridge finial
        for sx in (-1, 1):
            timber.box(sx * 0.88, eave_y + 1.1, bd * 0.5 + wd * 0.86 + 0.06, 0.16, 2.1, 0.14, rz=sx * 0.72)
        for rx_pos in (-4.4, -3.0, -1.5, 1.5, 3.0, 4.4):
            timber.box(rx_pos, eave_y - 0.24, ud * 0.5 + 0.52, 0.16, 0.18, 1.05, rx=0.62)
            timber.box(rx_pos, eave_y - 0.24, -ud * 0.5 - 0.52, 0.16, 0.18, 1.05, rx=-0.62)

    # Twin tapered stone chimneys
    for ch_x in (-2.95, 2.95):
        stone.box(ch_x, eave_y + 1.85, -1.65, 1.02, 3.3, 1.02)
        stone.box(ch_x, eave_y + 3.55, -1.65, 1.28, 0.24, 1.28)
        snow.box(ch_x, eave_y + 3.72, -1.65, 1.20, 0.12, 1.20)

    for name, mb in (("stone", stone), ("plaster", plaster), ("timber", timber), ("slate", slate), ("window", window), ("snow_cap", snow)):
        if mb.f:
            mb.to_object(name, mats[name])

    export_glb(out_path)


def export_glb(out_path):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    # Ground min Z (Blender Z = glTF Y) strictly at 0.0
    bpy.context.view_layer.update()
    min_z = min(
        min((ob.matrix_world @ v.co).z for v in ob.data.vertices)
        for ob in bpy.context.scene.objects if ob.type == "MESH"
    )
    if abs(min_z) > 1e-5:
        for ob in bpy.context.scene.objects:
            if ob.type == "MESH":
                ob.location.z -= min_z
        bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        use_selection=True,
    )
    tris = sum(sum(len(p.vertices) - 2 for p in ob.data.polygons) for ob in bpy.context.scene.objects if ob.type == "MESH")
    print(f"Exported {out_path} ({os.path.getsize(out_path)} bytes, tris={tris})")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    texdir = argv[argv.index("--tex") + 1]
    outdir = argv[argv.index("--out") + 1]
    build_chalet_a(False, texdir, os.path.join(outdir, "chalet027_a.glb"))
    build_chalet_a(True, texdir, os.path.join(outdir, "chalet027_a_low.glb"))
    build_chalet_b(False, texdir, os.path.join(outdir, "chalet027_b.glb"))
    build_chalet_b(True, texdir, os.path.join(outdir, "chalet027_b_low.glb"))


if __name__ == "__main__":
    main()
