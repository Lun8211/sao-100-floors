---
quest_id: "quest-f017-tyrant-tusk"
floor: 17
strata_act: 2
title_zh: "暴牙獸道"
title_en: "The Tyrant Tusk Trail"
quest_type: "支線任務"
estimated_duration_min: 55
cross_floor_thread: "雲帆商隊經濟史；啟向第 18 層獸道與陷阱材料種子（不預設第 18 層主題）"
prerequisites:
- "抵達黑曜觀測台並取得熔潮林獸道情報"
- "建議等級 Lv.30–33"
world_flags_set:
- "flag_f017_tarkus_driven_off"
- "flag_f017_tarkus_redirected"
- "flag_f017_trap_trail_restored"
ai_assisted: true
ai_workflow: "Tarkus 名稱為 Integral Factor 遊戲版錨點；獸道、分支與獎勵全為【本計畫原創】"
human_curator: "@roblox01011"
---

# 📜 劇本與任務：暴牙獸道

> `Tarkus the Tyrant Tusk` 為 Integral Factor 遊戲版地城 Boss 名稱；本任務獸道、人物與分支均為，原作未描寫。

> 黑曜觀測台的旗號手說：「獸道不是路，是牠每天走出來的規矩。你們要嘛改牠的規矩，要嘛學會在規矩的縫裡走路。」

## 1. 劇情核心與情感張力

暴牙塔克斯盤踞熔潮林獸道，商隊捷徑與攻略組往迷宮塔的補給路都被牠的衝鋒切斷。殺牠最快，但獸道失去大型獸壓制後，熔潮林狼群會擴張；引誘牠改道能保留生態平衡，卻要犧牲一片苗圃外圍林地；修復舊陷阱架能讓商隊安全通行，但陷阱材料正是上層測繪隊想要的種子，修好就意味著把材料留在本層。

## 2. 觸發條件與感官開場

- **觸發**：黑曜觀測台回報獸道封閉，商隊護送委託改為高價。
- **感官開場**：熔潮林冠下灰霧未散，獸道黑土被獠牙犁出兩道深溝，溝邊黑曜石碎片閃光；遠處回音管音高忽高忽低，像大型獸的腳步在地下敲門。

## 3. 分幕與分支

### 第一幕：讀獸道

玩家跟隨索恩的聽音紀錄與賽菈的苗圃損失報告，確認塔克斯的巡獵時間與噴泉週期的關係：牠避開噴泉低地，專走高地獸道，正好與商隊捷徑重疊。

### 第二幕：三種解法

- **分支 A（武力驅逐）**：在獸道高地迎戰塔克斯，將其擊退至熔潮林深處。最快，商隊捷徑立即恢復；但狼群在下一個靜息期擴張到獸道邊緣，巡邏委託報酬下降。寫入 `flag_f017_tarkus_driven_off`。
- **分支 B（引誘改道）**：以灰肥與煙燻根菜在苗圃外圍佈置餌道，引塔克斯改走低地邊緣。保留生態平衡，但苗圃損失一片外圍林地，賽菈後續委託改為補植。寫入 `flag_f017_tarkus_redirected`。
- **分支 C（修復陷阱）**：收集黑曜石、耐熱樹脂與舊陷阱架零件，修復獸道兩側的非致命陷阱與警鈴。商隊通行最安全，並留下完整的陷阱材料清單供上層測繪隊參考；但修復耗時，需守滿一個升壓階段。寫入 `flag_f017_trap_trail_restored`。

```yaml
quest_state_machine:
quest_id: "quest-f017-tyrant-tusk"
initial_state: "S0_available"
states:
- {id: "S0_available", note: "黑曜觀測台回報獸道封閉"}
- {id: "S1_read_trail", note: "讀獸道與巡獵時間"}
- {id: "S2A_drive_off", note: "武力驅逐塔克斯"}
- {id: "S2B_redirect", note: "餌道引誘改道"}
- {id: "S2C_restore_traps", note: "修復舊陷阱架"}
- {id: "S3_resolved", note: "獸道恢復通行"}
transitions:
- {from: "S0_available", to: "S1_read_trail", when: "接受觀測台委託"}
- {from: "S1_read_trail", to: "S2A_drive_off", when: "選擇武力驅逐"}
- {from: "S1_read_trail", to: "S2B_redirect", when: "選擇引誘改道"}
- {from: "S1_read_trail", to: "S2C_restore_traps", when: "選擇修復陷阱"}
- {from: "S2A_drive_off", to: "S3_resolved", when: "塔克斯被擊退", set_flag: "flag_f017_tarkus_driven_off"}
- {from: "S2B_redirect", to: "S3_resolved", when: "塔克斯改道", set_flag: "flag_f017_tarkus_redirected"}
- {from: "S2C_restore_traps", to: "S3_resolved", when: "陷阱修復完成", set_flag: "flag_f017_trap_trail_restored"}
failure_rules:
- "噴泉階段獸道低地封閉，可撤退至高地棧道，不致死；代價為時間與補給"
- "驅逐失敗只改變狼群活動與委託價格，不鎖死主線"
```

## 4. 世界狀態、獎勵與伏筆

- **旗標影響**：flag_f017_tarkus_driven_off 使商隊捷徑恢復、狼群巡邏委託增加；flag_f017_tarkus_redirected 使苗圃新增補植委託、獸道情報價格下降；flag_f017_trap_trail_restored 使獸道新增警鈴安全點，並留下陷阱材料清單。
- **合規獎勵**：4,800 Col、耐熱狼皮 ×3、黑曜石碎片 ×4、暴牙獸道地圖（道具，熔潮林索敵距離小幅上升，Act II 標準內）。
- **上下層銜接**：獸道紀錄與陷阱材料清單隨 `flag_f017_echo_ledger_to_f018` 送往第 18 層測繪隊；原作已知第 18 層守層 Boss 為 The Dire Tusk，本任務只以「上層大型獠牙獸傳聞」作對照伏筆，不預寫第 18 層地貌或機制。第 19 層已有認領主題「哥布林巢穴與陷阱森林」，陷阱材料種子亦可供其作者取用，但不替他層定稿。
