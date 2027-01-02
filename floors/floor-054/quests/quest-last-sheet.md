---
quest_id: quest-f054-last-sheet
floor: 54
strata_act: 6
title_zh: "先收床單"
title_en: "Bring in the Last Sheet"
quest_type: "支線任務"
recommended_level: 72
estimated_duration_min: 15
prerequisites: []
repeatable: false
ai_assisted: true
ai_role: "Codex 設計無戰鬥導覽、感官線索與旅店回訪"
human_curator: "@jerry860416-del"
human_reviewed: false
world_flags_set: [flag_f054_folded, flag_f054_sheet]
flag_rules:
  flag_f054_folded:
    trigger: "從雲崖花徑的石凳收起最末一張床單，順著雙摺邊疊好，送到旅店南窗。"
  flag_f054_sheet:
    requires_flags: [flag_f054_folded]
    phases: [evening]
    npc_present: [npc-f054-hemo]
    trigger: "傍晚將南窗木栓交給禾沫，請她留一掌寬的縫。"
---

# 先收床單

餘溫旅店有十八張床。禾沫的母親坐在窗邊，看掌櫃抱著十八張床單，一間一間鋪過去。鋪完了，掌櫃還站在樓梯口盼著第十九張。

出了北門沿雲崖花徑靠西走。第一道斷拱邊有張石凳，籃子裡的白布被風掀起一角。只有旅店的床單兩邊都反摺，朝光看，兩條邊透出一樣寬的灰線。先拆下風夾，再拆上風夾，沿雙摺邊把床單疊好。若反過來，床單就兜住風貼上護網，退回兩步取下重試。沿矮牆可繞開花庭甲，毋須擊殺。

送到旅店南窗，才知道每逢鯨群低鳴，這扇窗就會響上一整晚。掌櫃多訂了一張，想替老太太把窗縫塞死。

她掀起布角。「那她叫我的時候呢？」

照她的意思，把床單摺成窗台軟墊，只墊住會震響的木框。她把木栓交給你。傍晚把它遞給禾沫，請她替母親留一掌寬的縫。禾沫走到窗下，往上喊「收工了」。樓上敲了兩下碗。窗簾被風吹得輕輕一偏，碗沿的光跟著閃了兩下。

首次完成得 160 Col。再走過南窗，能看見那一掌寬的縫。房價只受[長衣委託](./quest-one-coat.md)的交衣選擇影響。這趟不用先去花冠門試劍。
