---
quest_id: "quest-f055-white-wyrm-nest"
floor: 55
strata_act: 6
title_zh: "白龍巢穴裡沒有礦脈"
title_en: "No Vein in the White Wyrm's Nest"
quest_type: "支線任務 / 原作錨點任務"
estimated_duration_min: 60
cross_floor_thread: "鍛造素材長線（水晶鑄塊與第 48 層琳達斯鍛造街的關係，僅建議接力）"
prerequisites:
  - "抵達北方無名小村並與長老托瑪斯對話"
  - "建議等級 Lv.72–76，建議組隊並備防寒裝備與轉移結晶"
world_flags_set:
  - "flag_f055_wyrm_nest_truth_known"
  - "flag_f055_wyrm_spared"
  - "flag_f055_wyrm_slain"
  - "flag_f055_crystallite_ingot_obtained"
ai_assisted: true
ai_workflow: "考據先行：原作錨點（無名小村接任務、西山、水晶柱、巢穴、鑄塊來源、白龍夜行與暴風雪）與原創分支分開標註；不冒充桐人與莉茲貝特的原作事件"
human_curator: "@roblox01011"
---

# 📜 劇本與任務：白龍巢穴裡沒有礦脈

> 所有人都以為高級金屬長在山裡。真相是，它長在龍的肚子裡，然後留在巢穴裡。知道真相的人，要先決定自己還想不想要。

## 考據邊界

- **原作錨點**：北方角落無名小村可接白龍任務；西山為西部野外迷宮，山頂水晶柱與直徑約 10 m 深洞巢穴；白龍 X'rphan 食晶、夜行，以爪擊、冰凍吐息、振翼暴風雪攻擊；水晶鑄塊是其固體排泄物，只在巢穴取得；2024-06-25–26 桐人與莉茲貝特曾墜入巢穴過夜並取得鑄塊。
- **本計畫原創**：玩家隊伍的接取對話、分支解法、獎勵數值與 World Flags。玩家不是桐人，任務不保證複製墜巢、過夜或抓龍尾脫困；那些是原作事件，不是可刷流程。

## 1. 劇情核心與情感張力

鍛造師與攻略組都想要水晶鑄塊，卻沒人說得清它從哪來：傳聞說白龍「掉落」高級金屬，於是隊伍前仆後繼去殺龍，殺完什麼都沒有。長老托瑪斯只給一句話：「去的人都盯著龍，沒人低頭看巢。」玩家要面對的資訊差是：目標不在龍身上，在巢穴裡；而取得它最穩妥的方法，可能不是殺死守巢者，而是理解牠的作息。

## 2. 觸發條件與感官開場

- **觸發**：北麓小村（原創暫名，原作無名）與托瑪斯對話。他先檢查防寒裝備，沒有就指向租借站——任務用身體先教玩家雪原有多貴。
- **感官開場（聯動 environment.yaml）**：西山雪面摩擦低、冰面滑，水晶柱在光線下呈灰紫色；風雪抹去腳印，遠處白龍嘯聲在夜間較頻繁。山頂接近上層底部，抬頭的壓迫感與腳下深洞同時存在。

## 3. 分幕劇本與分支

### 第一幕：盯著龍的人

托瑪斯說明傳聞與歷次失敗隊伍的共同點：都準備了殺龍的武器，沒人準備進巢的繩索與照明。玩家可先在村裡打聽三條情報（鍛造師要鑄塊、情報商賣龍的作息、村民怕龍被激怒後暴風雪封村），每條情報改變第二幕選項成本。

### 第二幕：上西山（擇一主解法，可中途改選，已付成本不退）

- **分支 A（武力殺龍）**：正面挑戰 X'rphan。戰鬥含爪擊、冰凍吐息前搖與振翼暴風雪推擠；勝利後巢穴可安全採集，但寫入 `flag_f055_wyrm_slain`，北麓小村後續出現雪原生態回流事件（Frozen Bone 與冰蛛擴張），鑄塊產出中斷——殺掉的是素材的生產者。
- **分支 B（作息採集）**：依情報掌握白龍夜行作息，在牠離巢時以繩索進入巢穴採集，低頭挖掘取得鑄塊並理解真相，寫入 `flag_f055_wyrm_spared` 與 `flag_f055_wyrm_nest_truth_known`。風險是時間窗口與撤離路線，暴風雪提前來襲時要在「多挖一塊」與「立刻撤」之間抉擇。
- **分支 C（鍛造／生活技）**：與蕾娜合作製作水晶柱共振誘餌與防滑裝備，把白龍引離巢穴方向再採集。最慢、材料成本最高，但村子與鍛爐巷後續委託升級，且不激怒白龍。

### 第三幕：低頭看巢

無論分支，玩家都在巢穴中發現鑄塊的真相。托瑪斯的反應依分支不同：殺龍者得到沉默與生態後果，採集者得到一句「你們是第一隊低頭的人」。獎勵發放，真相是否公開由玩家選擇，影響後續物價與情報商態度。

### 狀態機規格

```yaml
quest_state_machine:
  quest_id: "quest-f055-white-wyrm-nest"
  initial_state: "S0_available"
  variables:
    method: null          # slay / gather / lure
    truth_public: null    # true / false
  states:
    - {id: "S0_available", note: "北麓小村接取，檢查防寒裝備"}
    - {id: "S1_briefing", note: "托瑪斯說明傳聞與失敗隊伍共同點，可打聽三條情報"}
    - {id: "S2A_slay", note: "正面挑戰 X'rphan"}
    - {id: "S2B_gather", note: "依夜行作息入巢採集"}
    - {id: "S2C_lure", note: "製作誘餌引離白龍後採集"}
    - {id: "S3_nest_truth", note: "巢穴中發現鑄塊真相，選擇是否公開"}
    - {id: "S4_resolved", note: "回村結算，依分支寫入旗標"}
  transitions:
    - {from: "S0_available", to: "S1_briefing", when: "與托瑪斯對話且防寒裝備齊備"}
    - {from: "S1_briefing", to: "S2A_slay", when: "選擇武力"}
    - {from: "S1_briefing", to: "S2B_gather", when: "選擇作息採集"}
    - {from: "S1_briefing", to: "S2C_lure", when: "選擇生活技且材料齊備"}
    - {from: "S2A_slay", to: "S3_nest_truth", when: "擊敗白龍並進入巢穴", set_flag: "flag_f055_wyrm_slain"}
    - {from: "S2B_gather", to: "S3_nest_truth", when: "窗口內入巢採集", set_flag: "flag_f055_wyrm_spared"}
    - {from: "S2C_lure", to: "S3_nest_truth", when: "誘餌成功並入巢", set_flag: "flag_f055_wyrm_spared"}
    - {from: "S3_nest_truth", to: "S4_resolved", when: "取得鑄塊並回村", set_flag: "flag_f055_crystallite_ingot_obtained"}
  failure_rules:
    - "寒壓不直接致死；失敗代價為時間、補給與窗口錯失"
    - "巢穴內轉移結晶無法直接脫困（依原作事件），任務提供繩索撤離路線，不把玩家永久困死"
```

## 4. 世界狀態變更、獎勵與跨層伏筆

- **旗標**：真相公開後，鑄塊情報價格下跌、鍛造委託增加；隱瞞真相則情報商對玩家漲價。殺龍後雪原生態回流事件開啟；保龍後採集窗口成為可重複但低產的日常。
- **合規獎勵**：12,000 Col、水晶鑄塊 ×1（高級素材，不直接給成品武器，避免超過 Act VI 階梯）、防寒斗篷（Act VI 標準內）。
- **跨層伏筆**：鑄塊的鍛造去向指向第 48 層琳達斯鍛造街；接力與否由該層層主決定，不替他層定稿。
