# 🛡️ 裝備、結晶、礦材與消耗品總庫（Items, Gear & Crystals）

> 所有跨樓層流通的武器、防具、結晶道具、鍛造礦石與料理規格均統一收錄於此（單層專屬 LA 掉落可在該層 `boss.md` 描述後，於本庫登記索引）。
>
> ⚠️ **新增武器或裝備前必讀**：[**《SAO 武器大類規範、自創鐵律與原著知名裝備圖鑑》**](./WEAPONS_AND_GEAR_SPEC.md)（嚴守「**無弓箭、無槍械、無魔法杖**」的艾恩葛朗特近戰冷兵器鐵律！）。

---

## 📂 建議子目錄分類

- `weapons/`：單手直劍、細劍、曲刀、雙手巨劍、槍矛、匕首、戰斧、戰錘、投擲刃（如「闡釋者」「逐暗者」「閃爍之光」級別的原創同人武器）
- `armor/`：輕甲、皮甲、鎖子甲、重板甲、防風披風、防滑釘鞋與飾品
- `crystals/`：**SAO 獨有結晶系統**（見下方細則）
- `materials/`：礦石、皮革、木材、魔獸牙羽與鍛造強化石（必須嚴格對齊 [`../progression-curve.yaml`](../progression-curve.yaml) 該幕階梯）
- `consumables/`：藥水、解毒劑、飽食度料理與特產食材

---

## ⚙️ 原著裝備核心細節（必須保留！）

1. **耐久度（Durability）與破損風險**：
   - 武器與防具在激戰中會消耗耐久度；耐久歸零會**當場碎裂消失**！玩家必須定期回主城找鍛造師修補，或隨身攜帶應急磨刀石。
2. **重量與體型限制（Weight & Mobility）**：
   - 重型金屬板甲防禦高，但會顯著拖慢迴避步法與跳躍（在第 8 層強風棧道等地形甚至成為致命負擔）。
3. **鍛造強化系統（Blacksmith Enhancement）**：
   - 每件裝備有固定強化上限（例如 `+1` ～ `+10`），可客製化加點在「鋒利度 / 耐久度 / 輕量化」；高階強化伴隨**強化失敗導致裝備損毀**的緊張博弈。
4. **結晶系統（Crystals）規則**：
   - **回復結晶**：唸出「`ヒール！`」瞬間回復 HP（1 卷；比喝藥快，保命關鍵）；
   - **解毒結晶**：解除中毒／異常（1 卷）；
   - **轉移結晶**：唸出「`転移……<已去過的主城名>`」瞬間脫離險境（1 卷「転移……グランザム」）——**注意：原著極端陷阱房與高層 Boss 房有「結晶無効化空間」，無法使用結晶（1 卷）！**
   - **迴廊結晶 / 錄影結晶**：本專案設計的稀有結晶。

新增道具或裝備請使用模板 [`../../templates/item-template.md`](../../templates/item-template.md)！

## 🔎 物品索引（唯讀檢查）

全塔通用品放在本目錄，樓層特產留在各層 `floors/floor-NNN/`。要看全塔有哪些 `item_id`、有沒有撞 ID 或缺定義，執行：

```
python scripts/item_index.py           # 列出索引與警告，不會失敗
python scripts/item_index.py --json    # 輸出完整索引
python scripts/item_index.py --check   # 同一 ID 指向兩種不同物品時回傳 1
```

腳本只讀不寫，不會搬動或改名任何檔案。同一物品在兩處寫成相同名稱不算撞 ID。

## N03 共用物品目錄

全塔定義繼續放在 `systems/items/`，單層定義放在 `floors/floor-NNN/`。每次合併後，Pages 依這些資料生成 `docs/shared/items/catalog.json`。樓層只編輯自己的來源檔，生成目錄可以隨時重建。翻譯欄位支援 `name_zh`、`name_en`、`name_ja` 和對應的 `description_*`。

| 想做的變更 | 如何維護 |
| --- | --- |
| 測試道具、文案或數值還在調整 | 使用 `status: draft`。同一件道具沿用 ID，直接修改名稱、價格、耐久或描述。舊資料未宣告狀態時會顯示 `unclassified`。 |
| 道具已供樓層正式發放 | 標記 `status: active`，或在 `id-history.json` 的 `published` 登記已存在於舊存檔的 ID。保留 `item_id`，仍可編輯名稱和數值。 |
| 停止再發放或停止使用 | 標記 `status: deprecated` 並保留定義。舊 ID 仍可查到供顯示，結晶執行期只接受 `active`。 |
| 必須更換已發布的 ID | 在 `systems/items/id-history.json` 新增 `aliases`，例如 `"old-example": "new-example"`。保留 `published` 的原 ID。轉移存檔時保留原始道具 ID，目錄按別名解析；樓層專有任務欄位有遷移需求時另行確認。 |
| 只有廢止紀錄需要保留 | 將舊 ID 列入 `retired`，留下歷史占位。CI 會拒絕用該 ID 定義另一件物品。 |

全塔身份使用 `item_id`。本層的 `game_id` 按樓層解析；F007 的既有 `items/items.yaml` 也承認其頂層道具表使用的 `id`／`type`／`code_id`。例如 F024 的 `crystal-heal` 是該層本地名稱，與 `f024_crystal_heal` 對照；這件中階結晶有自己的身份。轉移、迴廊和回復等通用結晶的定義見 `crystals/catalog.json`。只有明確宣告 `legacy_crystal_slot: true` 的定義會使用 S06 的舊計數桶；分級或單層結晶可以維持各自的 `inventory.items`。

```sh
python scripts/build_item_catalog.py --build
python scripts/build_item_catalog.py --check --base origin/main
```

CI 阻擋衝突定義、重用失效 ID、把同一層的遊戲用 ID 指向不同道具，以及移除已發布的 ID 卻沒有留下別名或停用紀錄。缺定義的引用列出位置，讓仍在對稿的樓層可逐步補齊。生成目錄會保留來源檔路徑和行號，方便在 GitHub 檢視歷史。結晶轉移、存檔與測試請見 [執行期指南](../../docs/shared/items/README.md)。

若兩個 PR 各自通過檢查、先後合併後仍發生撞號，GitHub Pages 的 `build_item_catalog.py --build` 會中斷發布。遇到時先在本機執行 `python scripts/build_item_catalog.py --build` 找出衝突的 `item_id` 與來源檔行號，對照 `id-history.json` 保留已發布或已登記的 ID，將尚未發放的定義改用新 ID（若兩者都已發放，則依上表以 `aliases` 相容保留原 ID），重跑 `python scripts/build_item_catalog.py --check --base origin/main` 通過後再合併修正。

`published` 初始登記來自已核對的共用存檔發放程式。舊程式才有的定義集中在 `legacy-issued.json`，樓層新增完整規格時可以把定義搬回自己的來源檔，沿用同一 ID。已登記的物品不能改回草稿；已發布的結晶也不能直接改用另一個存檔欄位。S40 讀背包時可從別名補上顯示名稱，保留原背包列、數量、裝備引用與劇情物品。沒有發放的測試物品仍能改名、調整數值、換 ID 或移除。
