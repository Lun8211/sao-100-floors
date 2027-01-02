#!/bin/bash
# 重做第 016 層的角色模型：主角 hero.glb 與居民 cast.glb。用法：bash build.sh <中間檔資料夾>
# 需要 Python 3 的 numpy、scipy、Pillow、xatlas、bpy（減面用），以及這個資料夾裡的
#   npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer
# 中間檔約 1 GB，請放在 repo 外面。四核心約 6 分鐘。輸出與已提交的 GLB 逐位元組相同。
set -e
H=$(cd "$(dirname "$0")" && pwd); D=$(cd "$H/../../../.." && pwd); export CAST_WORK=$(mkdir -p "$1" && cd "$1" && pwd); cd "$H"
mkdir -p "$CAST_WORK"/{src,canon,rig,out,pose}
# 底模：全部取自本專案共用資產（CC BY-SA 4.0）
for q in knight:shared/models/npcs/npc_assault_light_knight ranger:shared/models/npcs/npc_intel_ranger guard:shared/models/npcs/npc_town_gate_guard \
  merchant:shared/models/npcs/npc_potion_crystal_merchant smithf:shared/models/npcs/npc_female_blacksmith_classic bob:shared/models/npcs/npc_female_blacksmith_lisbeth \
  kob:shared/models/npcs/npc_kob_shield_guard elf:shared/models/monsters/monster_dark_elf_swordswoman smithm:demos/floor-001/models/npc_blacksmith \
  argo:demos/floor-001/models/npc_argo fencer:demos/floor-001/models/ally_rapier_fencer v4:demos/floor-001/models/player-run; do
  node decode.mjs "$D/${q#*:}.glb" "$CAST_WORK/src/${q%%:*}"; done
A="knight kob ranger guard merchant smithf bob argo smithm elf fencer v4"
for m in base nrm mr; do cp "$CAST_WORK/src/guard.$m.webp" "$CAST_WORK/src/guardm.$m.webp"; done # guardm 是左右鏡射的 guard，貼圖相同
python3 rig.py $A; python3 canon.py $A guardm # 對齊到同一副骨架、算蒙皮權重
python3 hero.py 2; python3 tov4.py hero; node hero.mjs "$CAST_WORK/out/hero" ../hero.glb
I="talia baru oren sia luka uma hakan petta dongo"
for n in $I; do python3 people.py $n 2; done
python3 castpack.py 016 $I; node cast.mjs 016 ../cast.glb
