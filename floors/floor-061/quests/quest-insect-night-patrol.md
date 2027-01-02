---
quest_id: "quest-f061-insect-night-patrol"
floor: 61
strata_act: 7
title_zh: "昆蟲之地的夜巡"
title_en: "Night Patrol in Insect Land"
quest_type: "支線任務"
estimated_duration_min: 50
cross_floor_thread: ""
prerequisites:
- "quest-f061-ferry-rules"
world_flags_set:
- "flag_f061_waterway_cleared"
- "flag_f061_slug_nest_destroyed"   # 分支 A 才寫入
- "flag_f061_waterway_sealed"   # 分支 C 才寫入
flag_rules:
  flag_f061_slug_nest_destroyed:
    excludes_flags: ["flag_f061_waterway_sealed"]
  flag_f061_waterway_sealed:
    excludes_flags: ["flag_f061_slug_nest_destroyed"]
ai_assisted: true
ai_workflow: "AI 協助查證原作錨點後擴寫原創支線；原創內容已就地標註【本計畫原創】，非原作設定"
---

# 📜 劇本與任務：昆蟲之地的夜巡

> 考據註記：原作僅列 «Bull Slug» 為本層已知怪物，能力未明；其黏液、夜間活動與引水道事件皆為本計畫原創生態設計。

## 1. 劇情核心與情感張力（Synopsis & Stakes）

賽爾姆堡的引水道連續三夜被黏液堵住，清晨的水壓低得連廚房都開不了火。昆蟲研究者伊薇・翅紋判斷是 Bull Slug 沿排水鋼管爬進城牆基座——牠們不是來攻擊城市的，是來找潮濕陰暗的地方產卵。夜巡隊的標準做法是全數清除；伊薇主張引導遷移，理由是黏液囊是解毒用品的原料，殺光這一窩，明年整層的解毒藥都得漲價。玩家要在「今晚就通水」與「留一條生態的路」之間做決定。

## 2. 觸發條件與感官開場（Trigger & Sensory Opening）

- 觸發：完成《渡湖的規矩》後，夜間在碼頭或湖風灶接到夜巡委託；或與伊薇對話。
- 開場：入夜的賽爾姆堡只剩城牆燈與湖水聲，尖塔夜蛾繞著燈撲翅。引水道檢修口掀開時，一股濕苔與甜腥的氣味湧出來，黏液痕跡在冷光下泛著微光，一路通向城牆基座的陰影。

## 3. 分幕劇本與有代價的分支矩陣（Scenes & Meaningful Branches）

- **第一幕：痕跡**——跟隨黏液痕跡進入引水道，學習 Bull Slug 的習性：牠們循潮濕與氣味移動，黏液痕跡會引來掠翅蟲——在城牆基座動手，等于在城市頭頂敲鑼。
- **第二幕：巢穴**——城牆基座的檢修夾層裡是一窩產卵的 Bull Slug，旁邊露出鉚接鋼肋與排水鋼管——這座白花崗岩城市的骨架，原來一直泡在湖水與黏液裡。夜巡隊長要求立即清除；伊薇提出以氣味誘餌把牠們引回島外沼澤，需要一整夜且不能點燈。
- **第三幕：通水**——無論哪種解法，清晨廚房重新開火。差別在於：湖風灶的解毒藥櫃，明年還補不補得滿。

### 分支矩陣

- **分支 A（全數清除）**：戰鬥解決，當晚通水，獎勵最高；但 `flag_f061_slug_nest_destroyed` 使本層解毒用品價格上升，持續至下一個生態週期，伊薇的好感與研究情報同時關閉。
- **分支 B（氣味引導遷移）**：以無味冷光與氣味誘餌整夜引導 Bull Slug 回沼澤，不戰鬥但耗時，且中途必須熄燈靜默躲過掠翅蟲群。通水延遲至次日正午，廚房少開一頓飯；換得伊薇的完整生態筆記與黏液囊的永續採集點。
- **分支 C（封堵檢修口）**：不處理巢穴，直接封死引水道檢修口並改道供水。最快，但城牆基座的潮濕問題被埋進牆裡——葛倫會警告這是「把問題留給下一層的人」，並在測繪圖上標記此處。

## 4. 世界狀態變更、獎勵與跨層伏筆（World Flags & Ripple Effects）

- **寫入狀態旗標**：`flag_f061_waterway_cleared: true`；分支 A 另寫入 `flag_f061_slug_nest_destroyed: true`；分支 C 另寫入 `flag_f061_waterway_sealed: true`。
- **合規獎勵**：5,500 Col、蛞蝓黏液囊 ×4、濕地苔 ×6；分支 B 另得伊薇的生態筆記（昆蟲型怪物索敵範圍可視化）。不超過 Act VII 階梯。
- **通往更高層的伏筆**：檢修夾層的鋼肋上有一道舊刻痕，與跨層長線「無名鍛造大師的五把試作劍」的鍛造銘文形似——伊薇只記錄，不解讀，留給更高層的層主接力。
