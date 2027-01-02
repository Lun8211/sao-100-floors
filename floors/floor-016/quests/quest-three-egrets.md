---
quest_id: "quest-f016-three-egrets"
floor: 16
recommended_level: 28
strata_act: 2
title_zh: "白鷺不怕誰"
title_en: "Whom the Egrets Trust"
quest_type: "支線任務"
estimated_duration_min: 10
cross_floor_thread: ""
prerequisites:
  - "完成《老銅鑼的竿子》，或主線走到濕木哨站"
world_flags_set:
  - "flag_f016_egret_signs_learned"
ai_assisted: true
ai_workflow: "層主指定每層要有十個以上支線；AI 撰寫劇情與規則並做進試玩版，用程式自動跑完一次確認流程，待層主審閱"
human_curator: "@isc777"
human_reviewed: false
---

# 支線任務：白鷺不怕誰

> 鳥比人先知道。

## 1. 劇情核心與情感張力

哈坎說白鷺肯停的水邊，底下沒有鱷魚。這是整層最便宜也最準的警報，前提是你看得懂。

## 2. 觸發條件與感官開場

到西棧橋找哈坎。

## 3. 分幕劇本與分支

1. **找鳥**：枯木、樁頂、屋脊與淺灘都可能停著白鷺。鱷魚在附近時一隻也不會停。
2. **站定**：慢慢靠近，在 11 公尺內站著不動看 3.4 秒。跑過去牠就飛了。一共看三隻不同的。
3. **回報**：告訴哈坎牠們先看哪裡。答案是水裡：先看魚，看完魚才看你。

沒有選項，也不能攻擊白鷺。

| 數值 | 內容 |
| :--- | :--- |
| 觀察距離 | 11 公尺內 |
| 站定時間 | 3.4 秒 |

## 4. 世界狀態變更、獎勵與跨層伏筆

- **世界狀態**：寫入 `flag_f016_egret_signs_learned`。白鷺沒有飛走，只是把另一隻腳也放下來。
- **獎勵**：400 珂爾。只發一次。
- **伏筆**：教玩家用這一層的規則：越安靜，越危險。
