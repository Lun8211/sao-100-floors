---
quest_id: "quest-f063-heat-allocation"
floor: 63
strata_act: 7
title_zh: "今天先讓誰暖起來"
title_en: "Warmth for Whom"
quest_type: "主線戰役"
estimated_duration_min: 8
prerequisites: []
world_flags_set:
  - "flag_f063_inspected"
  - "flag_f063_route_shelter"
  - "flag_f063_route_shortcut"
  - "flag_f063_supply_confirmed"
  - "flag_f063_warden_vented"
  - "flag_f063_return_flow_restored"
ai_assisted: true
ai_role: "AI 協助草擬分支與狀態"
human_curator: "@GgQaQ2016"
human_reviewed: true
---
# 今天先讓誰暖起來

1. 在堡內讀刻度，確定兩支路不能同時全開。觸發 inspected，未讀不可選擇。
2. 選溫室補給（route_shelter）或迷宮捷徑（route_shortcut），兩旗標互斥。前者救下幼苗、繞道；後者省路、居民拿冷糧。不得用同一份熱量兩次。
3. 溫室支路由左閘繞到西側配給站確認收據（原型 supplyDelivered），無額外暖量消耗，不可重領；未確認時守衛不啟動。捷徑由右閘直接進維修室，不得取得溫室配給收據。進入維修室，從地面和守衛動作判讀危險，在停頓期間依序操作三柱。原型不授予正式裝備或跨層解鎖。
4. 通過三次測試後恢復回流，兩閘開放，玩家可正常走回堡內三位居民地標聽取分支結局台詞。守衛不能重新啟動，不發獎勵。固定地標手寫對話暫不接共用任務或跨日作息。重新開始只清本原型暫存，不觸及共用存檔。
