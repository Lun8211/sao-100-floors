---
quest_id: "quest-f061-white-granite-rent"
floor: 61
strata_act: 7
title_zh: "白花崗岩的房租"
title_en: "White Granite Rent"
quest_type: "支線任務"
estimated_duration_min: 40
cross_floor_thread: ""
prerequisites: []
world_flags_set:
- "flag_f061_housing_registry_helped"
- "flag_f061_house_sitting"   # 分支 A 才寫入
- "flag_f061_owner_truth_told"   # 分支 C 依選擇寫入
- "flag_f061_owner_truth_kept"   # 分支 C 依選擇寫入
flag_rules:
  flag_f061_house_sitting:
    excludes_flags: ["flag_f061_owner_truth_told", "flag_f061_owner_truth_kept"]
  flag_f061_owner_truth_told:
    excludes_flags: ["flag_f061_house_sitting", "flag_f061_owner_truth_kept"]
  flag_f061_owner_truth_kept:
    excludes_flags: ["flag_f061_house_sitting", "flag_f061_owner_truth_told"]
ai_assisted: true
ai_workflow: "AI 協助查證原作錨點後擴寫原創支線；原創內容已就地標註【本計畫原創】，非原作設定"
---

# 📜 劇本與任務：白花崗岩的房租

> 考據註記：原作確立賽爾姆堡房屋極為昂貴、亞絲娜住處房間加家具約 4,000,000 Cor。住宅仲介、空屋名冊、共用廚房與本任務人物皆為本計畫原創；亞絲娜不是本任務 NPC。

## 1. 劇情核心與情感張力（Synopsis & Stakes）

賽爾姆堡的空屋名冊上永遠只有個位數的房源，每一間的價格都足以讓前線玩家沉默。仲介托賓・白牆維護名冊，也經營共用廚房「湖風灶」——買不起房的人，至少能在這裡煮一頓熱的。最近名冊上多了一間「屋主上前線期間代管」的房子，屋主留下的條件只有一條：代管期間，每週要在廚房裡替回城的隊伍煮一頓飯。玩家要決定：接下代管、把機會讓給更需要的人，或查清屋主為什麼留下這種條件。

## 2. 觸發條件與感官開場（Trigger & Sensory Opening）

- 觸發：進入共用廚房「湖風灶」，與托賓對話；或查看住宅仲介的空屋名冊。
- 開場：傍晚的廚房最熱鬧，鍋鏟聲、燉煮的香氣與壓低的交談聲混在一起；牆上掛著名冊，房價數字後面跟著一長串零。托賓一邊翻炒一邊說：「在這座城，房租不是用錢算的，是用『你還打算活多久』算的。」

## 3. 分幕劇本與有代價的分支矩陣（Scenes & Meaningful Branches）

- **第一幕：名冊**——玩家瀏覽房源，理解賽爾姆堡的貴：不是炒作，是全層只有這一座安全的湖心城市，而安全在 Act VII 是稀缺品。
- **第二幕：代管條件**——屋主是位上了前線的生活玩家，留下代管委託與「每週煮一頓飯」的條件。另一位申請者是剛失去隊友、想離開前線旅店的玩家。托賓不替任何人做決定，只把條件念完。
- **第三幕：第一頓飯**——無論誰接下代管，第一頓飯都在湖風灶開伙。回城的隊伍陸續進門，沒人問屋主去了哪裡——在這座城，不問，是禮貌。

### 分支矩陣

- **分支 A（接下代管）**：玩家取得賽爾姆堡代管住處（休息點與倉庫），但每週須完成一次「湖風灶開伙」日常；怠惰會使名冊信譽下降，影響之後的房源情報。
- **分支 B（讓給另一位申請者）**：玩家放棄代管，換得托賓的長期信任：湖風灶廚房免費使用、食譜交換優先、房源情報第一時間通知。住處沒了，廚房成了家。
- **分支 C（查清屋主去向）**：向瑪拉與葛倫打聽屋主的隊伍動向，得知屋主已在迷宮島整隊平台留下遺書式託付——她不打算回來住，但希望房子裡一直有人煮飯。玩家可選擇把真相告訴托賓（名冊改為長期代管）或保密（維持原條件）。兩種選擇都改變廚房裡人們談起屋主的方式。

## 4. 世界狀態變更、獎勵與跨層伏筆（World Flags & Ripple Effects）

- **寫入狀態旗標**：`flag_f061_housing_registry_helped: true`；分支 A 另寫入 `flag_f061_house_sitting: true`；分支 C 依選擇寫入 `flag_f061_owner_truth_told` 或 `flag_f061_owner_truth_kept`。
- **合規獎勵**：4,500 Col、湖風灶食譜「湖魚燉菜」（料理，城內食用恢復效果提升；野外食用觸發氣味索敵——紀律無所不在）、托賓的房源情報。不超過 Act VII 階梯。
- **通往更高層的伏筆**：名冊角落有一筆來自第 22 層的詢價紀錄——有人在打聽湖畔小屋的行情。原作事件的影子，只到為止，不介入。
