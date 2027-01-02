---
quest_id: "quest-f015-outer-light-weights"
floor: 15
strata_act: 2
title_zh: "輕了半兩的砝碼"
title_en: "The Half-Ounce That Went Missing"
title_ja: "半両軽い分銅"
quest_type: "調查支線"
demo_quest_key: "disc_light_weights"
prerequisites: []
world_flags_set:
  - "flag_f015_weights_public"
  - "flag_f015_weights_private"
ai_assisted: true
human_reviewed: false
ai_workflow: "依本層潮汐、鐘聲與聚落設定由 AI 起草，已在 3D Demo 實作並自動跑完；經層主逐字審校"
---

# 📜 外圈支線：輕了半兩的砝碼（The Half-Ounce That Went Missing）

> 外港有人用輕了半兩的砝碼收鹽。奧黛莉不想在市集上大吵，她要先看到證據。

- **委託人**：奧黛莉（外港秤量官），位於 索爾特崖外港市集
- **行經地點**：索爾特崖外港市集 → 鹽工聚落
- **報酬**：1000 Col、260 EXP

## 開場

「鹽工一包一包背上來，每包被吃掉半兩。我要那副假砝碼，不要流言。」

## 流程

1. **調查／操作｜索爾特崖外港市集**：比對外港市集三個攤位的砝碼（3 處）
   - 一百克，九十九點八。海風磨的，正常。
   - 一百克，一百克整。老闆還請你吃了一片蘋果。
   - 一百克，八十四。底部有新鑿的洞，用蠟封住。
2. **機關｜索爾特崖外港市集**：打開收鹽商的砝碼箱
3. **對話｜鹽工聚落**：拿砝碼去鹽工聚落，請多蘿核對帳本
   - 「難怪。」多蘿把帳本往前翻了十頁，「我一直以為是我們的鹽含水。……三十七戶，你要我現在就去跟他們說嗎？」
4. **抉擇｜索爾特崖外港市集**：和奧黛莉決定如何處置
   - 「證據有了。敲鐘公審，還是關起門來算帳？兩種都對，後果不一樣。」

## 抉擇與後果

### 敲鐘，在市集當眾公布

- 收鹽商離開外港，之後的秤都要驗章
- 那天之後，外港每個攤位都掛上了一枚銅章。奧黛莉自己刻的。
- 寫入旗標：`flag_f015_weights_public: true`

### 關起門，要他加倍補還

- 三十七戶當週就拿到錢，名字不公開
- 每戶門口多了一袋鹽錢，沒有署名。多蘿說，這樣也好，孩子們還得在同一個港口長大。
- 寫入旗標：`flag_f015_weights_private: true`
