---
quest_id: "quest-f026-the-lantern-at-night"
floor: 26
strata_act: 3
title_zh: "夜裡的燈籠"
title_en: "The Lantern at Night"
quest_type: "支線任務"
estimated_duration_min: 40
cross_floor_thread: ""
prerequisites:
  - "夜晚時段，從山頂看見丘陵上移動的燈籠"
  - "第三幕要等樹下會議以後"
  - "要是燈還沒重新亮起來，第三幕就等它亮了再開始"
world_flags_set:
  - "flag_f026_wren_secret_kept"
  - "flag_f026_wren_secret_told"
  - "flag_f026_chalk_marks_learned"
  - "flag_f026_wren_truth_told"
flag_rules:
  flag_f026_wren_secret_kept:
    excludes_flags: ["flag_f026_wren_secret_told"]
    phases: ["night"]
    trigger: "沒有告訴任何人，隔天夜裡再來，跟芮恩走完一圈"
  flag_f026_wren_secret_told:
    excludes_flags: ["flag_f026_wren_secret_kept"]
    trigger: "把芮恩每晚做的事告訴鎮上的人"
  flag_f026_chalk_marks_learned:
    phases: ["night"]
    trigger: "陪芮恩把整條路走完一圈"
  flag_f026_wren_truth_told:
    phases: ["morning"]
    trigger: "樹下會議以後，清晨在牧鈴村外，已經在第 25 層查到報告被改過的玩家告訴芮恩"
ai_assisted: true
ai_role: "層主定下芮恩用玩笑藏住難過，並選定玩家可以說出祕密、但有代價；其餘劇情與規則由 AI 補寫，層主已讀完英文版；中文由 @HentaiP 校對（讀完全文，並用 AI 核對劇情前後）"
ai_workflow: "依 README.md 第 3 節與 npc-wren.md 擴寫；與第 25 層的銜接只寫『被改過』，不寫是誰改的"
human_curator: "@justatipfromthedeadsequoiatree"
human_reviewed: true
---

# 📜 劇本與任務：夜裡的燈籠

> 白天說自己是最爛的嚮導，夜裡卻一個人把整條路走完。

## 1. 劇情核心與情感張力（Synopsis & Stakes）

夜裡的丘陵上，有一盞燈慢慢移動，每晚都走同一條路。跟上去才知道，是芮恩在查看羊走的路。

玩家撞見的，是別人的祕密。在樹下會議之前，這裡先問一個小一點的問題：有件事是真的，卻不該由你來說，你說不說？

## 2. 觸發條件與感官開場（Trigger & Sensory Opening）

- **觸發**：夜晚在山頂附近，看見丘陵上的燈。提燈的把手會輕輕碰響，看不清的玩家也能循聲跟上去。
- **感官**：4°C，羊和鳥都睡了，只剩風聲，還有遠處很輕的腳步聲。

## 3. 分幕劇本與有代價的分支矩陣（Scenes & Meaningful Branches）

### 第一幕：跟上去

燈每晚都走同一條路線：從旅店出發，經過南坡、東坡、山頂外圍、北坡，天快亮時走到牧鈴村外，再回鎮上。

跟到 30 m 以內，燈忽然熄了 [暫定]。過了一會兒，背後傳來芮恩的聲音：

> 「跟了這麼久，腳步聲比羊還大。」

地上有道剛裂開的縫，旁邊已經畫上粉筆記號。芮恩重新點亮提燈：

> 「別說出去。全艾恩葛朗特最爛的嚮導，你以為很好當喔？」

### 第二幕：說，還是不說

- **替芮恩保密**（寫入 `flag_f026_wren_secret_kept`）
  - 隔天夜裡再來，芮恩會多帶一盞燈，陪玩家走完全程，教玩家認粉筆記號：畫圈的別踩，畫橫線的走這邊。寫入 `flag_f026_chalk_marks_learned`。
  - 一路上沒開半個玩笑，只說了一句：「得有人先走一趟，這條路才算安全。」
  - **之後**：玩家看得懂空響塔枯根階上的記號，也能在自己走過的裂縫旁畫記號，提醒別的玩家。
- **告訴鎮上的人**（寫入 `flag_f026_wren_secret_told`）
  - 旅店裡的人開始跟芮恩道謝，把熱湯端到門口，還有人請芮恩帶路。笑話再也沒人笑，因為大家都知道那不是真的。
  - 接下來三個夜晚（本層的夜晚），丘陵上沒有燈，新的裂縫也沒人做記號。從山頂望下去，就少了那一盞。第三天清晨，霍登帶羊出門時說：「刺果，那盞燈三天沒亮了。」
  - 第四個夜晚，燈又亮了。在路上碰見玩家，芮恩就說：「你可真行。我那麼爛的名聲，硬是給你救回來了。」
  - **之後**：等燈重新亮起來，還是可以陪芮恩走一圈，學會認記號（`flag_f026_chalk_marks_learned`）。

不管怎麼選，都不會卡住主線。要是開完會時燈還沒重新亮起來，第三幕就等它亮了再開始。

### 第三幕：天快亮

樹下會議過後，山丘上到處都有人在談那天誰說了什麼，誰又沒說。清晨在牧鈴村外，霍登正帶羊出門，芮恩也剛走完一圈。芮恩停下腳步，這回沒說笑，把第 25 層的事說了出來。那份說 Boss 動作慢、反應鈍的報告，是自己交給隊伍的，大家看完，換上了輕裝。這些話，芮恩還是頭一回說給別人聽。

- **找到過原始紀錄**（`flag_f025_tampered_log_found`）：玩家可以告訴芮恩，那份報告傳到芮恩手上之前，就已經讓人改過了。原件還在灰楔哨站，玩家只能轉述。是誰改的，玩家不知道，也沒有人問。
  - 芮恩沉默了好久，才說：「原來我沒帶錯路。有人改了地圖。」
  - 霍登看著芮恩說：「你照實說了，是人家騙了你。我看見了，卻沒吭聲。」
  - 寫入 `flag_f026_wren_truth_told`。
- **沒有找到過，或是找到了卻沒說**：霍登看著芮恩說：「你聽見什麼，就說了什麼。我看見了，卻沒吭聲。」

芮恩想說個笑話，想了半天也想不出來。刺果在兩個人中間坐下。過了一會兒，霍登帶羊上坡，芮恩提著燈往鎮上走。天都亮了，那盞燈還沒熄。

**羊群已經遷走的話**：地點不變，還是在牧鈴村外，只是村子空了。霍登把羊託給一起搬過去的村民，日落就動身，走了一整夜回來看刺果。話說完，他沒有羊要帶，就一個人往北走。刺果站在村口看著，沒有跟上去。

## 4. 世界狀態變更、獎勵與跨層伏筆（World Flags & Ripple Effects）

- **旗標**：`flag_f026_wren_secret_kept` 與 `flag_f026_wren_secret_told` 二選一，兩條路都能得到 `flag_f026_chalk_marks_learned`。`flag_f026_wren_truth_told` 會改變芮恩往後的說話方式，見 [`npc-wren.md`](../npcs/npc-wren.md)。
- **獎勵**：學會看粉筆記號，也學會怎麼畫。沒有裝備，除了經驗值，也沒有其他數值 [暫定]。
- **跨層**：芮恩的過去接到第 25 層的《第 25 層的誤算》，已取得該層層主同意（[#860](https://github.com/waterdolphinkiller/sao-100-floors/issues/860)）。報告是誰改的，本層不寫。
