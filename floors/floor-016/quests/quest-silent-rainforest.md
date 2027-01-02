---
quest_id: "quest-f016-silent-rainforest"
floor: 16
recommended_level: 30
strata_act: 2
title_zh: "沉默的雨林"
title_en: "The Silent Rainforest"
quest_type: "主線戰役"
estimated_duration_min: 25
cross_floor_thread: ""
prerequisites: []
world_flags_set:
  - "flag_f016_water_ledger_to_f017"
ai_assisted: true
ai_workflow: "層主指定雨林、鱷魚王與聲音變化，AI 擴寫流程並製作試玩版，已由層主審閱"
human_reviewed: true
---

# 劇本與任務：沉默的雨林

> 試玩版已可完整遊玩。

## 1. 劇情核心與情感張力

汲脈鎮的人不看警報，只聽鳥叫。最近北邊沒有聲音了。鱷群堵住汲水口，鎮上只剩一桶清水。塔莉亞必須決定把它留給鎮民，還是交給願意往北走的人。

## 2. 觸發條件與感官開場

在汲脈鎮配水廣場找塔莉亞・汲水。鎮裡仍聽得到南邊的鳥，北邊則完全安靜。

## 3. 分幕劇本與分支

- **第一幕：汲水口**。清掉三隻沼澤鱷和兩名濕地蛙兵。玩家在這裡學會看水面上的眼睛，以及掉進深水時先爬上倒木。
- **第二幕：根讀者**。到濕木哨站找希婭。她說明鱷群聽命於琦利克，並交給玩家三份止血膏。
- **第三幕：三座水閘**。轉開西、東、北三座舊水閘。每座都有一名鱷魚侍衛守著，順序不限。
- **第三幕之後：迷根林**（AI 擴寫，待層主審閱）。鐵閘升起，後面是活根纏成的迷宮。打倒巡邏隊長，問出琦利克躲在哪一處水潭，再潛進獸道。規則見[迷根林](../rootmaze.md)。
- **第四幕：沉木王沼**。從獸道游進王沼，擊敗[鱷魚王琦利克](../boss.md)。
- **尾聲**：鳥叫回來了。塔莉亞把水位帳本交給往上層的測繪隊，最後一桶清水請玩家喝。

本任務沒有劇情分支。配水制度的抉擇在[《最後一桶清水》](./quest-last-barrel.md)處理，兩條任務可以並行。迷宮水閘的旗標 `flag_f016_labyrinth_sluice_open` 也由那條任務宣告，本任務不重複列出。其他支線見[總表](../side-quests.md)。

## 4. 獎勵與跨層伏筆

- **獎勵**：琦利克王牙（Last Attack）、止血膏配方。
- **伏筆**：`flag_f016_water_ledger_to_f017` 代表水位帳本已送往第 17 層。
