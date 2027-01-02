---
quest_id: "quest-f015-outer-lost-bells"
floor: 15
strata_act: 2
title_zh: "崖緣的鈴聲"
title_en: "Three Bells Missing on the Rim"
title_ja: "崖縁の鈴の音"
quest_type: "尋物支線"
demo_quest_key: "disc_lost_bells"
prerequisites: []
world_flags_set:
  - "flag_f015_lamb_home"
  - "flag_f015_lamb_mountain"
ai_assisted: true
human_reviewed: false
ai_workflow: "依本層潮汐、鐘聲與聚落設定由 AI 起草，已在 3D Demo 實作並自動跑完；經層主逐字審校"
---

# 📜 外圈支線：崖緣的鈴聲（Three Bells Missing on the Rim）

> 崖緣牧場少了三隻羊。莉娜分得出每一隻的鈴聲，只是風太大，她聽得見方向，卻不敢往崖邊再走一步。

- **委託人**：莉娜（崖緣牧場的牧羊女），位於 崖緣牧場
- **行經地點**：崖緣牧場 → 牧羊人小屋
- **報酬**：620 Col、150 EXP

## 開場

「三個鈴聲，一個在草垛後面，一個在路邊，還有一個……很低，很遠。你幫我找好嗎？」

## 流程

1. **調查／操作｜崖緣牧場**：在崖緣牧場循鈴聲找到三隻羊（3 處）
   - 草垛後面探出一張嚼個不停的臉。第一隻。
   - 這隻把頭卡在推車裡，還一臉是你的錯。第二隻。
   - 第三個鈴鐺掛在石縫上，沒有羊。旁邊有一串往上走的蹄印。
2. **對話｜牧羊人小屋**：蹄印通往最高處，問問老尤恩
   - 「這小傢伙昨晚自己走進我屋裡，窩在爐邊不肯走。牠娘摔下去了吧？這隻才兩個月大。」
3. **抉擇｜崖緣牧場**：回報莉娜，決定小羊的去處
   - 「牠自己爬了那麼遠的山……你覺得，牠應該回來嗎？」

## 抉擇與後果

### 帶小羊回牧場

- 莉娜替牠掛上母羊留下的鈴
- 那只舊鈴聲音很低，在風裡傳得特別遠。
- 寫入旗標：`flag_f015_lamb_home: true`

### 讓牠留在山上

- 老尤恩的屋裡從此多了一個鈴聲
- 「爐火不熄，門不上鎖。」老尤恩說，「多一隻也一樣。」
- 寫入旗標：`flag_f015_lamb_mountain: true`
