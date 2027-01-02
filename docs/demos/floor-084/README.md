---
ai_assisted: true
ai_role: "協助旅程設計、瀏覽器實作與驗證"
human_curator: "@Angus20030"
human_review: pending
---

# 第 084 層｜星穹鋼鐵之城

這是第 084 層的單機 3D v1，可從星穹王城一路探索至鋼冠殿。可與陸鉚交談、校準觀星台、救出吊籠工人、打開檢修捷徑、挑戰五階段守層機械，並把通關結果存回 IndexedDB。實機將原設計中長距離的樓層路網壓縮為可徒步攻略的主環。

## 遊玩

- 電腦用 W／A／S／D 移動，拖曳視角。雙擊畫面可鎖定滑鼠，Shift 奔跑。
- E 互動，J 輕斬，K 重擊，L 格擋，Space 閃避，Q 連攜，R 回復，F 鎖定。
- 觸控用左搖桿移動、右側畫面拖曳轉向，右下按鍵操作戰鬥。
- 第一次載入使用固定版本的 Three.js／Rapier。瀏覽器允許 Service Worker 時，成功載入後可在相同網址離線重新開啟。遊戲進度只保存在同一瀏覽器與來源。
- 支援 WebGPU 的裝置會使用 Three.js r187 的 MRT／GTAO／SSR／TRAA 管線；不支援時提供 WebGL2 相容模式。加上 `?quality=compat` 可選用相容模式。

## 探索提示

- 黃銅箭頭沿主路鋪設。在三衡風橋沿橋中央前進，格擋可抵住側風。
- 鋼冠殿的「外環啟動」會標出橘紅色危險環，金色內緣圈起安全區。

## 從原始碼執行

由 repo 根目錄啟動 HTTP 靜態伺服器（例如 `python -m http.server 8000 --directory docs`），再開啟 `http://localhost:8000/demos/floor-084/`。在 Pages 上可由樓層卡進入。

`src/` 保存八個 TypeScript 模組，`runtime/` 是 Pages 直接載入的編譯結果。更新原始碼後，從 repo 根目錄執行：

```sh
npm install --no-save --no-package-lock typescript@5.9.3 three@0.187.0 @types/three@0.187.0 @webgpu/types@0.1.69 @dimforge/rapier3d-compat@0.21.0
npx tsc -p docs/demos/floor-084/tsconfig.json --noEmit
npx tsc -p docs/demos/floor-084/tsconfig.json
```

## 驗證介面

`window.__QA_RIG__.getTelemetry()` 會回傳渲染器、接地、通關與效能統計。`auditGroundingRayCasts()` 會檢查主路標記和角色腳下的 Rapier 射線。只有 localhost 加上 `?qa` 時才提供 QA 機位切換。線上遊戲只能用一般控制推進。

安裝 Playwright Core 後可由 repo 根目錄執行 `node scripts/test_floor_084_game.mjs` 測試 WebGL2 相容模式，或加上 `--gpu` 測試 WebGPU 管線。測試由 localhost 提供已安裝的依賴，會檢查移動、鎖門碰撞、主線互動、近戰、Boss 通關、存檔與離線續玩。可使用 `CHROME_PATH` 指定 Chromium 執行檔，使用 `FLOOR084_QA_DIR` 指定截圖存放位置。

## 角色造型

- 玩家、戰鬥夥伴、陸鉚、岑曜、吊籠工人（含街上 6 位居民）、失控監工、巡梁獵犬與星穹鋼鐵帝王，都由少數基本形體即時組成，不使用匯入的 3D 模型。
- 登場角色依層主提供的「第 84 層角色概念圖」（AI 生成）重做，程式碼在 `src/cast.ts`，取概念圖的輪廓、配色與裝備：鏽蝕鐵甲、黃銅、破損紅布、皮圍裙、長大衣、安全帽與提燈等。
- 層主另以圖片轉 3D 製作的角色模型，等確認來源授權可依 CC BY-SA 4.0 公開散布、並補齊 ACL 登記後，再另開 PR 加入。

## 時間與天氣

- 時間跟隨玩家電腦的現實時鐘：白天太陽由東升起、傍晚在王城西邊落下，夜晚有月亮、星空與城市燈火。
- 天氣有晴、陰、雨、雪，每 30 分鐘依現實時間自動變化（冬季較常下雪）；雨天地面會變濕反光，並有即時合成的雨聲（雨幕、雨滴與打在鋼板上的清響，隨雨勢漸強漸弱，靜音鍵一併關閉）；雪天向上的表面會積雪。
- 旅人選單的「設定」可固定時間（白天／黃昏／夜晚）或天氣；網址加 `?time=night&weather=snow` 也能預覽。天氣只影響畫面，不影響戰鬥與路線。

## 素材來源

- `textures/`：Poly Haven 的 `metal_plate`（鋼構、盔甲與青銅表面的鉚接鋼板紋）與 `cobblestone_floor_02`（城中石板地），皆為 CC0，從本倉庫 `docs/demos/floor-001/textures/pbr/` 原檔複製，詳見 `textures/CREDITS_CC0.json`。遊戲只取貼圖亮度做世界座標三向投影，顏色仍沿用本層配色。
- `models/props/`：Poly Haven 的木箱、鐵桶、桶爐、工具箱、木桶堆與工業吊燈，皆為 CC0，作者與修改方式見 `models/props/CREDITS.json`（1k 版簡化、貼圖縮為 512 px WebP、meshopt 壓縮）。
- 飛艇、纜車、旗幟、齒輪、蒸汽、機械海鷗與街上行人都是程式生成的佈景，沒有碰撞，也不影響路線與戰鬥。
