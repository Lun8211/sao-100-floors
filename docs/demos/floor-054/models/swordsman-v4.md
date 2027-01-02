---
ai_assisted: true
ai_role: "角色造型、蒙皮、動畫銜接、網格壓縮與檢查"
human_curator: "@jerry860416-del"
human_reviewed: true
---

# 第 054 層黑衣劍士（第四版）

[swordsman-v4.glb](./swordsman-v4.glb) 由第 054 層作者 jerry860416-del 在[第 001 層城鎮玩家模型](../../floor-001/models/player-run.md)的基礎上改作，沿用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。原作的人工審校者為 CyberNovaPixelPulse，原模型 player-run.glb 源自[共用資產庫的 player_swordsman.glb](../../../../assets/README.md)。程式碼另依 MIT 授權。

保留手部網格、46 根骨骼、待機與跑步動作及部分權重。重做臉、頭髮、服裝、背劍與材質，重配衣襬權重。遊戲版使用 Meshopt 和 1K WebP。街裝本體 29,021 個三角面，收劍時另有 936 面，戴花冠時會簡化背劍配件。拔劍沿用本層的武器和命中判定。舞會只使用新頭部，身體仍穿原禮服。

跑步動作沿用第 001 層的改編版本，參考 [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/) 的 [09-01](https://mocap.cs.cmu.edu/search.php?subjectnumber=9)（[BVH 轉換版本](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/data/009/09_01.bvh)）。資料收集由 NSF Grant 0196217 支持。CMU 允許產品使用，禁止轉售動捕資料或其轉檔。此處只提供角色動畫，未附動捕原檔。

## 驗收

1. 由主城跑出北門，確認背劍收起、右手拔劍，出招後劍光跟隨劍尖。回到城內戴花冠，開啟合照並切換姿勢。
2. 進入舞會，確認花冠與新髮型隨頭部移動，離開後穿回街裝。
3. 在網址加上 `?hero=classic` 重載，或擋下 `swordsman-v4.glb` 再重載。兩種情況均應能以原造型遊玩。已經有參數時改用 `&hero=classic`。
4. 在專案根目錄執行 `node --test floors/floor-054/tests/check-054-swordsman.mjs`。這項檢查使用實際模型，以替身處理圖片解碼與畫布，仍須在瀏覽器確認畫面。
