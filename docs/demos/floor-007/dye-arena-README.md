# F007 染紋競技（地下鬥技場戰棋）

入口：主場景下樓到地下鬥技場，南廊怪物廄舍互動進入；或 `?mode=dye&seed=7`。
返回主場景回到怪物廄舍前。

## 玩法
- 接任務 → 夜間潛行查染紋（擦顏料／查飼料／聽聲辨氣）→ 三輪淘汰賽 → 白天指認作弊者。
- 主角潛行、支配種狼輔助對撞牽制；守衛為狂暴怪物，各帶 deterministic 習慣，意圖公開可預測。
- 染紋三選一構築（爪／鱗／瞳）、隱藏詞條（畏光／暗傷／興奮劑）特定手段解鎖。
- 嗅覺震動警戒反隱身、感應絲線陣列、雙軌聲望三結局。
- 競技積分＋Col；無下注、無派彩、無隨機獎勵，seed 只決定開局重排。
- 教學引導可跳過；移動程序化音效附靜音鈕；場景逐輪變暗。

## 檔案
- `dye-mode.js` 3D 模式（沿用本層地下鬥技場外殼與鍍金材質、共用模型）
- `dye-chess.js` deterministic 規則 core（browser＋node）
- `dye-chess.test.js` core 測試：`node dye-chess.test.js`

## Verified / Unverified
- Verified：語法檢查、deterministic 同 seed 一致、seed 7 可解、fork 試玩真人回饋（潛行感成立、戰鬥演出補強後版本）。
- Unverified：實機手感與 FPS、完整一局節奏、全 seed BFS 覆蓋。
