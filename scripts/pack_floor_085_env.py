"""Pack the floor 85 environment kit into two textureless glb files for the demo (one per detail level).

blender -b --factory-startup --python-exit-code 1 -P scripts/pack_floor_085_env.py -- <kit dir> <demo models/env dir>
<kit dir> is $FLOOR085_MODEL_DIR/env (output of build_floor_085_env.py). Each asset becomes one root node with its own name;
materials keep their names (env85_main, env85_card, ...) and the demo puts the shared atlases on them by name, so the
atlas pictures are downloaded once instead of once per asset. UNUSED pieces stay out: the floor draws no caves or willows
from the kit, and its rocks come from models/props/field-props.glb.
"""
import sys
from pathlib import Path

import bpy

src, dst = (Path(p) for p in sys.argv[sys.argv.index("--") + 1:][:2])
stems = {p.stem for p in src.glob("*.glb")}
UNUSED = {"rock_boulder", "rock_cluster", "rock_mossy", "rock_slab", "cave_corner", "cave_end", "cave_straight", "curb_curve", "tree_willow"}
names = sorted(s for s in stems if s not in UNUSED and not s.endswith("_card") and not (s.endswith("_low") and s[:-4] in stems))
for level in ("", "_low"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for n in names:
        files = [src / f"{n}{level}.glb"] + ([src / f"{n}_card.glb"] if (src / f"{n}_card.glb").exists() else [])
        for f in files:
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=str(f))
            new = [o for o in bpy.data.objects if o not in before]
            roots = [o for o in new if o.parent is None]
            assert len(roots) == 1, (f, [o.name for o in roots])
            roots[0].name = f.stem.replace("_low", "")
    out = dst / f"env{level}.glb"
    bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_image_format="NONE", export_extras=False,
                              export_apply=False, export_yup=True)
    print("wrote", out, out.stat().st_size)
