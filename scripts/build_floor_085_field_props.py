"""Floor 85 field props and sluice gear, after the approved 2D sheets: rocks, the lantern flower, the guide plate and the return lever.

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_085_field_props.py [-- field sluice]

Out: $FLOOR085_MODEL_DIR (default: <tmp>/floor-085-models)/props/
  field-props.glb  rock_large, rock_medium, rock_small, lantern_flower, lantern_flower_far (one 1024 picture, 512 for the light of the bells)
  sluice-gear.glb  guide_plate with guide_plate_turn, return_lever with return_lever_arm (one 1024 picture)
Shapes: floor_085_field_shapes.py. Pictures: paint_floor_085_field_props.py, run in the system Python ($PROPS_PYTHON or `python` on the path).
"""

import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from floor_085_field_shapes import field_props, sluice_gear  # noqa: E402

OUT = Path(os.environ.get("FLOOR085_MODEL_DIR") or Path(tempfile.gettempdir()) / "floor-085-models") / "props"
WORK = OUT.parent / "work" / "field-props"
PY = os.environ.get("PROPS_PYTHON") or shutil.which("python")
CONF = dict(
    field=dict(
        shapes=field_props,
        file="field-props.glb",
        image="f085-field.jpg",
        glow="f085-field-glow.jpg",
        size=1024,
        quality=82,
        margin=0.006,
        ao=0.45,
    ),
    sluice=dict(shapes=sluice_gear, file="sluice-gear.glb", image="f085-sluice.jpg", size=1024, quality=82, margin=0.004, ao=0.22),
)
# y up to z up
B = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


def mesh(name, parts, origin=0):
    V = []
    F = []
    sm = []
    n = 0
    for p in parts:
        V.append(B(p.V - origin))
        F += [[i + n for i in f] for f in p.F]
        sm += [p.smooth] * len(p.F)
        n += len(p.V)
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.concatenate(V).tolist(), [], F)
    assert len(me.polygons) == len(F), name
    me.polygons.foreach_set("use_smooth", sm)
    me.update()
    me.set_sharp_from_angle(angle=math.radians(50))
    return me


def obj(name, me):
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def edges_of(p):
    """Per face: its edges with 1 outer corner, -1 inner corner, 0 open; round shapes have none between their own faces."""
    N = []
    C = []
    E = {}
    for i, f in enumerate(p.F):
        q = p.V[f]
        n = np.zeros(3)
        for k in range(1, len(q) - 1):
            n += np.cross(q[k] - q[0], q[k + 1] - q[0])
        N.append(n / max(np.linalg.norm(n), 1e-12))
        C.append(q.mean(0))
        for a, b in zip(f, list(f[1:]) + [f[0]]):
            E.setdefault((min(a, b), max(a, b)), []).append(i)
    o = [[] for _ in p.F]
    for (a, b), fs in E.items():
        for i in fs:
            j = next((x for x in fs if x != i), None)
            if j is None:
                k = 0
            else:
                d = float(N[i] @ N[j])
                if d > math.cos(math.radians(50 if p.smooth else 14)):
                    continue
                k = 1 if (C[j] - C[i]) @ N[i] < 0 else -1
            o[i].append((p.V[a].tolist(), p.V[b].tolist(), k))
    return o


def unwrap(which, parts, cf):
    o = obj("u", mesh("u", parts))
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    me = o.data
    me.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(52), island_margin=0, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = np.zeros(len(me.loops) * 2, np.float32)
    me.uv_layers[0].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    k = 0
    for p in parts:
        n = sum(map(len, p.F))
        uv[k : k + n] *= p.dens
        k += n
    me.uv_layers[0].data.foreach_set("uv", uv.ravel())
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(
        rotate=True, rotate_method="ANY", scale=True, margin_method="FRACTION", margin=cf["margin"], shape_method="CONCAVE"
    )
    bpy.ops.object.mode_set(mode="OBJECT")
    q = np.zeros(uv.size, np.float32)
    me.uv_layers[0].data.foreach_get("uv", q)
    return (o, q.reshape(-1, 2))


def ao(which, ns, parts, uv, cf):
    """Shade in the corners, from Cycles, with the ground underneath; pieces that do not touch are set apart."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 48
    sc.cycles.seed = 1
    sc.world = bpy.data.worlds.new("w")
    sc.world.light_settings.distance = cf["ao"]
    sc.render.threads_mode = "AUTO"
    own = []
    rest = []
    for i, n in enumerate(ns):
        off = (
            np.array([7.0 * i, 0, 0])
            if which == "field"
            else np.array([4.0 * i, 0, 0]) if which == "sluice" and n["name"].startswith("return") else np.zeros(3)
        )
        if which == "sluice" and n["name"] == "return_lever_arm":
            off = np.array([8.0, 0, 0])
        for p in n["parts"]:
            # both faces of the plate share one picture, the rivets are on one: no shade from them
            q = p.copy()
            q.V = p.V + off + (np.array([0, 5.0, 0]) if which == "sluice" and p.name == "鉚釘" else 0)
            (own if p.src is None else rest).append((p, q))
    ix = {id(p): q for p, q in own}
    a = obj("a", mesh("a", [ix[id(p)] for p in parts]))
    a.data.uv_layers.new(name="UVMap").data.foreach_set("uv", uv.ravel())
    if rest:
        obj("r", mesh("r", [q for _, q in rest]))
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -0.002))
    bpy.context.active_object.name = "ground"
    im = bpy.data.images.new("ao", cf["size"], cf["size"], alpha=False)
    im.colorspace_settings.name = "Non-Color"
    m = bpy.data.materials.new("m")
    m.use_nodes = True
    t = m.node_tree.nodes.new("ShaderNodeTexImage")
    t.image = im
    m.node_tree.nodes.active = t
    a.data.materials.append(m)
    for x in bpy.data.objects:
        x.select_set(x is a)
    bpy.context.view_layer.objects.active = a
    sc.render.bake.margin = 2
    sc.render.bake.use_clear = True
    bpy.ops.object.bake(type="AO")
    im.filepath_raw = f"{WORK}/{which}_ao.png"
    im.file_format = "PNG"
    im.save()


def dump(which, o, uv, parts, cf):
    me = o.data
    me.calc_loop_triangles()
    T = me.loop_triangles
    L = np.array([t.loops[:] for t in T])
    face = np.array([t.polygon_index for t in T])
    cn = np.zeros(len(me.loops) * 3, np.float32)
    me.corner_normals.foreach_get("vector", cn)
    cn = cn.reshape(-1, 3)
    cn = np.stack([cn[:, 0], cn[:, 2], -cn[:, 1]], 1)
    P = np.concatenate([p.V[[i for f in p.F for i in f]] for p in parts])
    part = np.concatenate([[i] * len(p.F) for i, p in enumerate(parts)])
    loc = []
    for p in parts:
        ix = [i for f in p.F for i in f]
        if p.loc is not None:
            loc.append(p.loc[ix])
            continue
        g = p.grain
        a = np.array([0, 1, 0.0]) if abs(g[1]) < 0.9 else np.array([0, 0, 1.0])
        u = np.cross(g, a)
        u /= np.linalg.norm(u)
        loc.append(p.V[ix] @ np.stack([g, u, np.cross(g, u)], 1))
    loc = np.concatenate(loc)
    a3 = np.linalg.norm(np.cross(P[L[:, 1]] - P[L[:, 0]], P[L[:, 2]] - P[L[:, 0]]), axis=1)
    d = uv[L[:, 1]] - uv[L[:, 0]]
    e = uv[L[:, 2]] - uv[L[:, 0]]
    a2 = np.abs(d[:, 0] * e[:, 1] - d[:, 1] * e[:, 0])
    tx = float(np.sqrt(np.median(a3 / np.maximum(a2, 1e-12))) / cf["size"])
    np.savez(f"{WORK}/{which}.npz", P=P[L], N=cn[L], U=uv[L], L=loc[L], face=face, part=part[face])
    json.dump(
        dict(
            {k: v for k, v in cf.items() if k != "shapes"},
            texel=tx,
            parts=[dict(mat=p.mat, name=p.name, wet=p.wet, seam=p.seam, tag=p.tag, grain=p.grain.tolist()) for p in parts],
            edges=[e for p in parts for e in edges_of(p)],
        ),
        open(f"{WORK}/{which}.json", "w", encoding="utf8"),
    )


def material(name, cf):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Metallic"].default_value = 0
    b.inputs["Roughness"].default_value = 0.9
    m.use_backface_culling = name != "lantern_flower"

    def pic(f):
        im = bpy.data.images.get(Path(f).stem) or bpy.data.images.load(str(WORK / f))
        im.name = Path(f).stem
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = im
        return t

    t = pic(cf["image"])
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    if name == "lantern_flower":
        e = pic(cf["glow"])
        nt.links.new(e.outputs["Color"], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = 1.0
    return m


def build(which):
    cf = CONF[which]
    clear()
    ns = cf["shapes"]()
    parts = [p for n in ns for p in n["parts"] if p.src is None]
    uvs = {}
    o, uv = unwrap(which, parts, cf)
    dump(which, o, uv, parts, cf)
    k = 0
    for p in parts:
        n = sum(map(len, p.F))
        uvs[p.id] = uv[k : k + n]
        k += n
    bpy.data.objects.remove(o)
    ao(which, ns, parts, uv, cf)
    subprocess.run(
        [PY, "-B", str(HERE / "paint_floor_085_field_props.py"), which, str(WORK)],
        check=True,
        env={k: v for k, v in os.environ.items() if not k.startswith("PYTHON")},
    )
    clear()
    mats = {}
    obs = {}
    piv = {}
    for n in ns:
        t = n["pivot"]
        piv[n["name"]] = t
        me = mesh(n["name"], n["parts"], t)
        u = [uvs[(p.src or p).id] for p in n["parts"]]
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.concatenate(u).astype(np.float32).ravel())
        if n["mat"] not in mats:
            mats[n["mat"]] = material(n["mat"], cf)
        me.materials.append(mats[n["mat"]])
        o = obj(n["name"], me)
        obs[n["name"]] = o
        pa = n["parent"]
        d = t - (piv[pa] if pa else 0)
        o.parent = obs[pa] if pa else None
        o.location = B(d).tolist()
    f = str(OUT / cf["file"])
    bpy.ops.export_scene.gltf(
        filepath=f,
        export_format="GLB",
        export_yup=True,
        export_animations=False,
        export_extras=False,
        export_cameras=False,
        export_lights=False,
        export_image_format="AUTO",
        export_apply=False,
        export_skins=False,
        export_morph=False,
    )
    print("OK", which, os.path.getsize(f))


if __name__ == "__main__":
    WORK.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    for w in sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else list(CONF):
        build(w)
