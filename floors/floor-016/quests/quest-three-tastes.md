---
quest_id: "quest-f016-three-tastes"
floor: 16
recommended_level: 28
strata_act: 2
title_zh: "一鍋鮮缺三味"
title_en: "Three Tastes Short"
quest_type: "支線任務"
estimated_duration_min: 8
cross_floor_thread: ""
prerequisites: []
world_flags_set:
  - "flag_f016_uma_stew_restored"
ai_assisted: true
ai_workflow: "層主指定每層要有十個以上支線；AI 撰寫劇情與規則並做進試玩版，用程式自動跑完一次確認流程，待層主審閱"
human_curator: "@isc777"
human_reviewed: false
---

# 支線任務：一鍋鮮缺三味

> 烏瑪離不開鍋子，鍋子離不開三樣東西。

## 1. 劇情核心與情感張力

一鍋鮮今天的味道不對。烏瑪的野薑、水椒和岩鹽同時用完，因為前兩樣長在鎮外，最近沒有人敢去採。

## 2. 觸發條件與感官開場

到廣場魚攤找烏瑪；入夜後她在長屋火塘邊。湯在滾，味道卻是平的。

## 3. 分幕劇本與分支

1. **野薑**：鎮北淺灘的樹腳邊。
2. **水椒**：雨林深處的水邊。蛙兵也愛吃，伸手去摘時會有兩名跳出來。
3. **岩鹽**：中央泥島上的鹽殼，要用敲的。
4. **回報**：三樣交給烏瑪。薑拍碎，椒整串，鹽最後放。

沒有選項。採集順序自由，水椒那一處可以先清掉蛙兵再採，也可以採到一半被打斷後重來。

| 數值 | 內容 |
| :--- | :--- |
| 蛙兵 | 2 名 |

## 4. 世界狀態變更、獎勵與跨層伏筆

- **世界狀態**：寫入 `flag_f016_uma_stew_restored`。烏瑪在鍋邊綁了三條繩子，用完一味就解一條，往後誰看到都知道該去採什麼。
- **獎勵**：500 珂爾；一鍋鮮的效果從三分鐘延長到五分鐘。只發一次。
- **伏筆**：無跨層伏筆。
