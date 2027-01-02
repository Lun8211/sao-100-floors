---
quest_id: "quest-f016-snaggletooth"
floor: 16
recommended_level: 28
strata_act: 2
title_zh: "懸賞：老斷牙"
title_en: "Bounty: Old Snaggletooth"
quest_type: "支線任務"
estimated_duration_min: 10
cross_floor_thread: ""
prerequisites:
  - "主線走到濕木哨站"
world_flags_set:
  - "flag_f016_snaggletooth_slain"
ai_assisted: true
ai_workflow: "層主指定每層要有十個以上支線；AI 撰寫劇情與規則並做進試玩版，用程式自動跑完一次確認流程，待層主審閱"
human_curator: "@isc777"
human_reviewed: false
---

# 支線任務：懸賞：老斷牙

> 左邊的牙全斷了，所以牠一定往右咬。

## 1. 劇情核心與情感張力

東邊長岬上有一隻缺了半排牙的老鱷，咬沉過兩艘獨木舟。其中一艘是盧卡父親的。盧卡和佩塔湊了一筆賞金，沒有寫自己為什麼要出這筆錢。

## 2. 觸發條件與感官開場

看廣場的委託板。懸賞單上的字是兩個人寫的。

## 3. 分幕劇本與分支

1. **長岬**：老斷牙趴在東邊長岬的水邊，頭上有名字。打法和沼澤鱷相同，體型大兩成二，血量是一般沼澤鱷的四倍多。
2. **脫戰**：把牠引離長岬 26 公尺以上，牠會回去並補滿血。
3. **領賞**：找盧卡。他聽完先去找佩塔，賞金是跑回來才想起要給的。

沒有選項。

| 數值 | 內容 |
| :--- | :--- |
| 等級 | 31 |
| 血量 | 4,600 |
| 活動範圍 | 26 公尺 |

## 4. 世界狀態變更、獎勵與跨層伏筆

- **世界狀態**：寫入 `flag_f016_snaggletooth_slain`。碼頭多了一塊木板，刻著兩艘船的名字。
- **獎勵**：1,500 珂爾、沼澤韌革 ×2、風蝕精鋼 ×1。只發一次。
- **伏筆**：無跨層伏筆。
