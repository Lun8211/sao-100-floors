---
quest_id: "quest-f017-steam-ledger"
floor: 17
strata_act: 2
title_zh: "第一本回音帳本"
title_en: "The First Echo Ledger"
quest_type: "主線戰役"
estimated_duration_min: 75
cross_floor_thread: "雲帆商隊經濟史（F008 麵粉 ↔ F015 峽鹽 ↔ F016 清水與濾布 ↔ F017 灰肥與苗木 ↔ F022）"
prerequisites:
- "抵達燼風驛並在回音廣場登記水囊"
- "建議等級 Lv.29–33"
- "可選承接第 16 層 flag_f016_water_ledger_to_f017：水位帳本與商隊補給送達，冷凝效率與情報精度上升，不鎖主線"
world_flags_set:
- "flag_f017_steam_ledger_calibrated"
- "flag_f017_pressure_table_public"
- "flag_f017_condenser_expanded"
- "flag_f017_labyrinth_pressure_open"
ai_assisted: true
ai_workflow: "遊戲版僅借火山沃土與茂密森林主題；城鎮、人物、冷凝衝突與分支全為【本計畫原創】"
human_curator: "@roblox01011"
---

# 📜 劇本與任務：第一本回音帳本

> 原作未描寫第 17 層主城與冷凝制度；本任務人物、地點與分支均為【本計畫原創】。

> 第 16 層送來的水位帳本寫著：「水在地下，聽鹽殼就知道。」燼風驛的測繪師把帳本翻到最後一頁，苦笑著說：「這裡的水在天上，聽回音才知道。問題是，帳本和回音對不上。」

## 1. 劇情核心與情感張力

燼風驛冷凝棚連續三日產水不穩。表面原因是地熱脈動改變，實際同時發生三件事：泉群改道使部分冷凝棚蒸汽不足、回音管被灰堵住使脈動表失真、灰肥商人延遲公布升壓情報以抬高護送價格。帳務官米拉不是壞人，她只是用第 16 層的水位帳本分配本層的蒸汽；攻略組也不是強盜，他們若延誤進迷宮，整層前線都會停滯。玩家要查清真相，並決定脈動表該公開到什麼程度、冷凝水先給誰。

## 2. 觸發條件與感官開場

- **觸發**：回音廣場脈動表與聽音銅管音高不一致，銅鑼敲兩聲；米拉請玩家協助調查。
- **感官開場**：灰雨剛停，黑土氣味濃得像剛翻過的田；冷凝棚白汽比平日稀薄，排隊領水的人把空水囊捏得咯咯作響；廣場聽音銅管有一根音高明顯偏低，像有人在地下捂住了它的嘴。

## 3. 分幕與分支

### 第一幕：三個缺口

玩家依序調查冷凝棚、回音管群與灰土市集。每處都有一部分真相：冷凝棚蒸汽不足是真的，回音管被灰堵住是真的，商人延遲公布情報也是真的，但三者加起來仍不足以解釋全部誤差——真正的大缺口是地熱泉群一條支脈改道，把蒸汽引向廢棄熔潮道。

### 第二幕：校準與分配

- **分支 A（武力清管）**：直接進回音管群清除灰堵與灰土掘鼠，恢復回音判讀。最快，但清管震動會驚動熔潮林狼群，黑曜觀測台巡邏委託增加；寫入 `flag_f017_labyrinth_pressure_open`。
- **分支 B（情報公開）**：蒐集商人延遲公布脈動表的證據並在回音廣場公開，迫使商隊按公開班次運作。短期護送價格下跌，商人信任下降，後續灰肥商隊報酬提高；寫入 `flag_f017_pressure_table_public`。
- **分支 C（生活技擴產）**：協助葛倫改良冷凝棚濾芯並擴建集露布，以產量解決分配。耗時最長，需完成黑曜石採集與耐熱樹脂修補；寫入 `flag_f017_condenser_expanded`，燼風驛清水價格永久下降。

### 第三幕：第一本帳

無論選哪條分支，玩家都要在測繪驛舍把第 16 層水位帳本改寫成第 17 層回音帳本：地下水位欄改為蒸汽壓力，根脈地圖欄改為回音管編號，商隊補給欄新增灰肥與苗木。選擇不改變 Boss 是否可打，但改變 NPC 態度、物價與迷宮壓力閘初始狀態。完成校準後寫入 `flag_f017_steam_ledger_calibrated`。

```yaml
quest_state_machine:
quest_id: "quest-f017-steam-ledger"
initial_state: "S0_available"
states:
- {id: "S0_available", note: "回音廣場銅鑼兩聲，米拉委託"}
- {id: "S1_three_gaps", note: "調查冷凝棚、回音管群、灰土市集"}
- {id: "S2A_clear_tubes", note: "回音管群武力清管"}
- {id: "S2B_publish_table", note: "蒐證並公開脈動表"}
- {id: "S2C_expand_condenser", note: "改良濾芯與擴建集露布"}
- {id: "S3_first_ledger", note: "改寫水位帳本為回音帳本"}
- {id: "S4_resolved", note: "蒸汽帳本校準，迷宮壓力閘開啟"}
transitions:
- {from: "S0_available", to: "S1_three_gaps", when: "接受米拉委託"}
- {from: "S1_three_gaps", to: "S2A_clear_tubes", when: "選擇武力清管"}
- {from: "S1_three_gaps", to: "S2B_publish_table", when: "選擇情報公開"}
- {from: "S1_three_gaps", to: "S2C_expand_condenser", when: "選擇生活技擴產"}
- {from: "S2A_clear_tubes", to: "S3_first_ledger", when: "灰堵清除", set_flag: "flag_f017_labyrinth_pressure_open"}
- {from: "S2B_publish_table", to: "S3_first_ledger", when: "證據公開", set_flag: "flag_f017_pressure_table_public"}
- {from: "S2C_expand_condenser", to: "S3_first_ledger", when: "冷凝棚擴建完成", set_flag: "flag_f017_condenser_expanded"}
- {from: "S3_first_ledger", to: "S4_resolved", when: "完成帳本改寫", set_flag: "flag_f017_steam_ledger_calibrated"}
failure_rules:
- "回音管群蒸汽上升時可撤退至高地棧道，不致死；代價為時間與水囊補給"
- "公開失敗只改變商人態度與價格，不鎖死主線"
```

## 4. 世界狀態、獎勵與伏筆

- **旗標影響**：flag_f017_steam_ledger_calibrated 使回音廣場公告改為即時脈動制；flag_f017_pressure_table_public 使護送價格短期下降、灰肥商隊報酬上升；flag_f017_condenser_expanded 使冷凝棚新增濾芯商店；flag_f017_labyrinth_pressure_open 使迷宮入口壓力閘初始為中壓。
- **合規獎勵**：5,600 Col、風蝕精鋼 ×4、高空水晶砂 ×4、回音水囊（道具，熱壓累積速度小幅下降，Act II 標準內）。
- **上下層銜接**：冷凝棚濾布與蒸餾技術來自第 16 層汲脈鎮（巴魯蒸餾棚線）；測繪方法承接第 15 層海因茨鋼柱聲學與第 16 層敲鹽殼判水。任務完成後，燼風驛與雲帆商隊簽下往上補給約定，Boss 擊破後以 `flag_f017_echo_ledger_to_f018` 把回音帳本與灰肥清單送往尚未定稿的第 18 層，只留種子不替他層定主題。
