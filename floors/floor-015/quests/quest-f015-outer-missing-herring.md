---
quest_id: "quest-f015-outer-missing-herring"
floor: 15
strata_act: 2
title_zh: "晾架上少掉的魚"
title_en: "The Short Count on the Racks"
title_ja: "干し棚から消えた魚"
quest_type: "調查支線"
demo_quest_key: "disc_missing_herring"
prerequisites: []
world_flags_set:
  - "flag_f015_osprey_share"
  - "flag_f015_racks_covered"
ai_assisted: true
human_reviewed: false
ai_workflow: "依本層潮汐、鐘聲與聚落設定由 AI 起草，已在 3D Demo 實作並自動跑完；經層主逐字審校"
---

# 📜 外圈支線：晾架上少掉的魚（The Short Count on the Racks）

> 英格博的晾架每天少七條魚。沒有腳印、沒有鱗片拖痕，連麻繩都原封不動地打著結。她懷疑學徒，學徒懷疑鬼。

- **委託人**：英格博（鯡魚灣的煙燻師傅），位於 鯡魚灣
- **行經地點**：鯡魚灣 → 海鳥崖
- **報酬**：700 Col、180 EXP

## 開場

「我不冤枉人。你眼睛好，去把少魚的那三架看一遍，回來告訴我到底是誰。」

## 流程

1. **調查／操作｜鯡魚灣**：檢查鯡魚灣的三座晾魚架（3 處）
   - 繩結完好，是從上面被抽走的。
   - 架頂卡著一根灰白色的長羽毛，沾著魚油。
   - 每一架都只少最靠海的那一排，而且只挑最肥的。
2. **對話｜海鳥崖**：帶著羽毛去問海鳥崖的碧雅
   - 「這是索翼鶚的初級飛羽。……等等，一天七條？牠自己吃不了那麼多。崖上有巢，巢裡有五張嘴。」
3. **抉擇｜鯡魚灣**：回報英格博，決定怎麼處理
   - 「老鷹？牠還會解繩結？……不對，牠根本沒解。這傢伙手藝比我的學徒好。」

## 抉擇與後果

### 每天留七條在最外面那架

- 鶚不再翻其他架子，還會趕走海鷗
- 隔天起，海鷗再也不敢靠近鯡魚灣。英格博把七條魚記在帳上，名目是「保鏢」。
- 寫入旗標：`flag_f015_osprey_share: true`

### 替晾架加上蘆葦蓋

- 席爾維的蘆葦蓆正好派上用場，魚一條也不會少
- 晾架蓋上了蘆葦蓆，煙燻味反而更濃。鶚改去追海裡的魚了。
- 寫入旗標：`flag_f015_racks_covered: true`
