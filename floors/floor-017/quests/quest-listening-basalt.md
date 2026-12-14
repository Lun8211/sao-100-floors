---
quest_id: "quest-f017-listening-basalt"
floor: 17
strata_act: 2
title_zh: "聽玄武岩的人"
title_en: "The Basalt Listener"
quest_type: "支線任務"
estimated_duration_min: 45
cross_floor_thread: "邊境測繪方法演進（F015 聽潮 ↔ F016 敲鹽殼 ↔ F017 聽玄武岩 ↔ F020 讀影）"
prerequisites:
- "抵達測繪驛舍並取得回音管編號圖"
- "建議等級 Lv.29–32"
world_flags_set:
- "flag_f017_echo_calibration_shared"
- "flag_f017_survey_method_to_upper"
ai_assisted: true
ai_workflow: "測繪方法演進為專案跨層原創銜接；本任務人物與分支全為【本計畫原創】"
human_curator: "@roblox01011"
---

# 📜 劇本與任務：聽玄武岩的人

> 本任務人物、地點與分支均為；第 15、16、20 層測繪人物為專案內原創銜接，非原作角色。

> 索恩把耳朵貼在玄武岩管口，閉著眼睛說：「下層的人聽潮，中層的人聽水，我們聽地熱。等到了更高層，聽說有人開始讀影子——方法會變，但道理一樣：看不見的東西，要用能量的東西去量。」

## 1. 劇情核心與情感張力

測繪學徒私下重算地熱脈動誤差，結果與索恩的紀錄差了四十秒。她不敢當面質疑，請玩家在靜息、升壓、灰雨三個階段各到一處回音管實測音高，驗證誰的數字對。實測結果：兩個人都對——脈動誤差本身隨階段變化，索恩的紀錄缺了灰雨沉降的修正項。

## 2. 觸發條件與感官開場

- **觸發**：測繪驛舍長桌上攤著第 15 層潮汐表、第 16 層水位帳本與本層脈動圖，三張表的誤差欄互相矛盾。
- **感官開場**：驛舍屋簷聽音銅管隨風鳴響，長桌上冷凝水滴落銅槽，節奏與管鳴差了半拍；學徒把兩份紀錄推到玩家面前，小聲說：「師父的數字從沒錯過——所以錯的一定是我，對吧？」

## 3. 分幕與分支

### 第一幕：三階段實測

玩家依序在靜息、升壓、灰雨階段到回音管群三處管口實測，記錄音高、蒸汽密度與地面震動。途中需避開熔潮林狼與灰土掘鼠，測量本身不戰鬥，但站位要選在回音最清楚的高地。

### 第二幕：對帳

- **分支 A（公開修正）**：把灰雨修正項寫入回音帳本並在測繪驛舍公開。脈動表精度永久上升，商隊班次更穩定；索恩起初沉默，隨後親手在帳本上簽名。寫入 `flag_f017_echo_calibration_shared`。
- **分支 B（師徒私下校準）**：先讓學徒與索恩私下對帳，再以兩人共同署名公布。耗時較長，需完成額外一次夜間實測，但師徒關係修復，後續測繪委託報酬上升。寫入 `flag_f017_survey_method_to_upper`。

```yaml
quest_state_machine:
quest_id: "quest-f017-listening-basalt"
initial_state: "S0_available"
states:
- {id: "S0_available", note: "測繪驛舍三張表誤差矛盾"}
- {id: "S1_measure_still", note: "靜息階段實測"}
- {id: "S1_measure_rise", note: "升壓階段實測"}
- {id: "S1_measure_ash", note: "灰雨階段實測"}
- {id: "S2A_publish", note: "公開修正項"}
- {id: "S2B_private", note: "師徒私下校準"}
- {id: "S3_resolved", note: "回音校準完成"}
transitions:
- {from: "S0_available", to: "S1_measure_still", when: "接受學徒委託"}
- {from: "S1_measure_still", to: "S1_measure_rise", when: "靜息實測完成"}
- {from: "S1_measure_rise", to: "S1_measure_ash", when: "升壓實測完成"}
- {from: "S1_measure_ash", to: "S2A_publish", when: "選擇公開修正"}
- {from: "S1_measure_ash", to: "S2B_private", when: "選擇私下校準"}
- {from: "S2A_publish", to: "S3_resolved", when: "修正項公開", set_flag: "flag_f017_echo_calibration_shared"}
- {from: "S2B_private", to: "S3_resolved", when: "共同署名公布", set_flag: "flag_f017_survey_method_to_upper"}
failure_rules:
- "噴泉階段實測點封閉，可等下一個脈動週期，不致死；代價為時間"
- "實測失敗只改變情報精度與價格，不鎖死主線"
```

## 4. 世界狀態、獎勵與伏筆

- **旗標影響**：flag_f017_echo_calibration_shared 使脈動表精度上升、商隊班次穩定；flag_f017_survey_method_to_upper 使測繪方法整理成冊，隨回音帳本送往上層。
- **合規獎勵**：4,200 Col、回音測量尺（道具，可查看當前脈動階段剩餘時間，Act II 標準內）、高空水晶砂 ×3。
- **上下層銜接**：測量方法承接第 15 層海因茨聽鋼柱判潮、第 16 層敲鹽殼判地下水；校準冊隨 `flag_f017_echo_ledger_to_f018` 送往第 18 層，並為第 20 層影鐘鎮讀影測繪埋下「能量測量」的方法論伏筆，不替他層定稿。
