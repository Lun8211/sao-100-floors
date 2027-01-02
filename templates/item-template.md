---
item_id: "item-weapon-example"
status: "draft" # 測試時用 draft；發布後改 active，停用時用 deprecated 並保留 ID
name_zh: "道具／裝備中文名"
name_en: "Item English Name"
category: "weapon / armor / crystal / material / consumable"
sub_category: "單手直劍 / 輕甲 / 回復結晶 / 鍛造礦石 / 料理"
strata_act: 1 # 必須對齊 systems/progression-curve.yaml 對應大幕階梯
rarity: "Common / Uncommon / Rare / LastAttackBonus"
origin_floor: 1 # 0 代表全塔通用商店流通
weight_kg: 1.25
durability_max: 450
enhance_slots: 8
base_price_col: 1200
key_item: false # 選填。true = 劇情信物：存檔放在 key_items[]，不能販賣、丟棄、毀壞或拿去合成（docs/shared/aincrad-save）
ai_assisted: false
---

# 🛡️ 道具／裝備規格：名稱

## 1. 外觀、材質與觸感（Sensory & Craft）
描述其視覺工藝、金屬紋理、重心手感、揮舞時的破空聲或料理入口的氣味與層次。

## 2. 屬性與物理特性（Stats & Mechanics）
- **傷害類型／防禦特長**：斬擊 / 突刺 / 打擊（嚴禁元素魔法特效！）
- **特色加成**：例如對特定體型怪物、特定地形（防滑／抗強風）的物理優勢
- **耐久與保養**：磨損速度與修補所需礦材

## 3. 獲取方式與背景傳說
商店購買、怪物掉落、鍛造配方或某層守層 Boss 的 Last Attack Bonus。
