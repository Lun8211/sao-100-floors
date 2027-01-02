---
quest_id: "quest-f001-bare-post"
floor: 1
strata_act: 1
title_zh: "沒有毛的那一根"
title_en: "The Bare Post"
quest_type: "支線任務"
estimated_duration_min: 15
cross_floor_thread: ""
prerequisites: []
world_flags_set:
  - "flag_f001_bare_post_spotted"
  - "flag_f001_bare_post_listened"
  - "flag_f001_bare_post_moved"
  - "flag_f001_bare_post_kept"
flag_rules:
  flag_f001_bare_post_spotted:
    npc_present: ["char-f001-inge"]
    trigger: "玩家這回合自己寫出指出哪一根樁子上沒有羊毛，或說出它和別根哪裡不同。只答應幫忙或只沿著柵欄走不算"
  flag_f001_bare_post_listened:
    requires_flags: ["flag_f001_bare_post_spotted"]
    trigger: "玩家這回合自己寫出把耳朵貼在那根樁子上，並安靜地等。只搖一搖或敲一下不算"
  flag_f001_bare_post_moved:
    requires_flags: ["flag_f001_bare_post_listened"]
    excludes_flags: ["flag_f001_bare_post_kept"]
    npc_present: ["char-f001-inge"]
    trigger: "玩家這回合自己寫出選擇今天換樁，並動手抱住或搬走有窩的那一截。只問怎麼換不算"
  flag_f001_bare_post_kept:
    requires_flags: ["flag_f001_bare_post_listened"]
    excludes_flags: ["flag_f001_bare_post_moved"]
    npc_present: ["char-f001-inge"]
    trigger: "玩家這回合自己寫出選擇先不換，並動手幫忙拉繩子把那一角圍起來。只說等一等不算"
ai_assisted: true
ai_role: "AI 依本層設定與公開討論撰寫，提交者已逐字審校"
ai_workflow: "讀本層設定、PR #777、issue #718 與 #796，以及 floor-001-text 分支的鄰區文字後起草，再自行重讀刪修；未試玩"
human_curator: "@YiShan8787"
human_reviewed: true
design_notes:
  - "本計畫原創任務。樁子裡的睡鼠是普通小動物，不是怪物，不掉東西。"
  - "兩個結局用 excludes_flags 互斥，都不算失敗。母鼠回不回來，敘事不給答案。"
  - "睡鼠墊窩用的是樁子上的羊毛，跟荊棘籬上的白色細毛、玩家帶來的狼毛都沒有關係。"
---

# 沒有毛的那一根

**在哪裡開始**：河岸柵欄，過了溝往下游的那一段。英格一根一根搖樁子，看到有人就喊：「有一根會晃，羊不肯靠。你眼睛好，看是哪一根。」

**做什麼**：

1. 羊愛在樁子上蹭癢，每根都掛著一撮一撮的毛，摸起來油油的。只有一根是乾淨的。讓玩家自己說出來。
2. 用手推，它會晃。英格把右耳貼上去：「有聲音。我分不出是風還是裡面。」
3. 換玩家聽。先是河水，再是羊嚼草。等久一點，裡面有東西在抓木頭，接著是一聲很兇的「嘖」。
4. 樁子背後有個拇指大的洞。一隻睡鼠從裡面瞪著人，身體底下墊滿羊毛，還有幾隻沒長毛的小鼠。羊一靠過來就挨罵，所以不敢靠。

**怎麼選**：

- **今天換**：英格鋸斷樁子，玩家抱著有窩的那一截走到柳樹下放好，不能晃。母鼠在鋸的時候跳走了。隔天窩是空的，看不出是搬走了，還是別的原因。柵欄修好，羊照常吃草。
- **等牠們長大**：玩家幫忙拉繩子，把草坡靠河的那一角圍起來。羊少了最好的一片草，要補乾草。野上每天多割一車，手上起了水泡。

**還沒決定**：樁子暫時不會倒，英格先去搖別根。

**不會發生**：羊不會掉進河裡，也沒有時限。
