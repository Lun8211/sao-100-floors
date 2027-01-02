# 角色製作程式（第 016 層）

主角與居民都由這裡的程式做出來，沒有手動改過的步驟。第 16、33 層共用同一套程式，只有居民配方（`people.py`）不同。

1. `decode.mjs`：讀共用模型。
2. `rig.py`、`canon.py`：把十二個底模對齊到同一副骨架，重算蒙皮權重與斗篷。
3. `kit.py`、`gear.py`、`head.py`、`face.py`：自製的衣服、配件、頭髮與動畫風五官。
4. `hero.py`、`people.py`：每個角色一份配方，寫明用哪些部位、怎麼染色、臉怎麼畫。
5. `core.py`、`bake.py`、`bakeres.py`：減面、展開貼圖、把高面數版的顏色與凹凸轉印過來。
6. `tov4.py`、`hero.mjs`、`castpack.py`、`cast.mjs`：輸出 `../hero.glb` 與 `../cast.glb`。

全部步驟寫在 `build.sh`。

## 底模來源

底模取自本專案的共用資產，依原授權 **CC BY-SA 4.0** 改作，成品同樣以 CC BY-SA 4.0 釋出。

| 代號 | 檔案 |
| --- | --- |
| knight、ranger、guard | `docs/shared/models/npcs/` 的 `npc_assault_light_knight`、`npc_intel_ranger`、`npc_town_gate_guard` |
| merchant、smithf、bob、kob | `docs/shared/models/npcs/` 的 `npc_potion_crystal_merchant`、`npc_female_blacksmith_classic`、`npc_female_blacksmith_lisbeth`、`npc_kob_shield_guard` |
| elf | `docs/shared/models/monsters/monster_dark_elf_swordswoman` |
| smithm、argo、fencer、v4 | `docs/demos/floor-001/models/` 的 `npc_blacksmith`、`npc_argo`、`ally_rapier_fencer`、`player-run` |

`hero.glb` 的骨架與動作沿用 `player-run.glb`，換掉網格與貼圖。

`ai_assisted: true`、`human_reviewed: false`。
