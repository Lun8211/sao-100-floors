# 第 16 層試玩版

在倉庫根目錄執行 `python3 -m http.server 8000 -d docs`，開啟 `http://localhost:8000/demos/floor-016/`。加上 `?lang=en` 看英文版。

操作：WASD 移動、Shift 衝刺、左鍵斬擊（按住放劍技）、右鍵彈反、空白鍵閃避、C 跳躍、Tab 鎖定、E 互動、F 回復結晶、G 止血膏、Esc 選單。手機使用共用觸控介面。

`?dev=1` 不寫入存檔，並開放 `window.__f016` 供測試；再加 `&skip=1` 略過登入。

| 檔案 | 內容 |
| :--- | :--- |
| `index.html`、`main.js`、`world.js`、`creatures.js`、`sculpted.js`、`sound.js`、`data.js`、`vfx.js`、`detail.js`、`style.css`、`sky.json`、`assets/` | 現行版本：濕木雨林與鱷魚王琦利克 |
| `classic.html`、`game.js`、`world-data.js` | 舊版世界（@roblox01011），原 `index.html` 改名 |
| `boss.html` | 換殼隱者決戰（@roblox01011），現為野外菁英 |

## 特效與材質

| 檔案 | 內容 |
| :--- | :--- |
| `vfx.js` | 圖集粒子（全部粒子一次繪製）、筆絲刀光、地面預警、後製（光暈、折射震波、調色） |
| `detail.js` | 地面細節、隨風的草、深淺與泡沫水面、轉移門漩渦 |
| `assets/flow.webp` | 8×8 動畫圖集：塵團 32 格、水花 32 格 |
| `assets/marks.webp` | 2×2 圖集：刀光筆絲、爆閃、飛濺環、雲霧 |
| `assets/``ground*`、`planks`、`bark`、`thatch` | 可拼接材質 |
| `assets/creatures.glb` | 沼澤鱷、鱷魚侍衛、濕地蛙兵、鱷魚王琦利克的雕塑部位，含遠處用的低面數版 |
| `assets/sculpt.py`、`assets/bake-*.py` | 產生上列貼圖與模型的程式 |

貼圖與怪物模型全部由 `bake-*.py` 運算產生，沒有外部素材，也不是生圖模型的輸出。手感參考 [miguels-revenge](https://github.com/Zzz12121/miguels-revenge) 的分層命中與頓幀做法，未使用該專案的檔案或程式碼。

畫質「自動」在桌機用中、手機用低；桌機連續約 5 秒低於 30 幀會降為低。低畫質關閉後製並減少草與粒子。「減少動態」會關閉鏡頭震動與折射震波，並減弱閃光。

### 怪物模型

部位以距離場雕塑後取等值面、減面，顏色、粗糙度與環境遮蔽存在頂點色。動作由 `creatures.js` 的姿勢函式計算，軀幹沿 31 節脊椎在 GPU 上彎曲，擺尾與翻滾共用同一套變形。18 公尺外，或低畫質時 8 公尺外，換成低面數版本。

重新產生：`python3 assets/bake-creatures.py assets`（需要 numpy、scipy、scikit-image、fast-simplification）。

### 換成 GPT 生成的遮罩

用下列提示詞生成一張正方形圖，再執行 `python3 assets/bake-vfx.py assets 你的圖.png`，會取代 `marks.webp` 的四個形狀。

> One square 2x2 grayscale VFX density-mask atlas, four equal precisely aligned quadrants, no borders, no text. Pure black background, white = full density, smooth density gradients, fine capillary detail. Top-left: horizontal brushed sword-slash filaments running left to right, brighter toward the lower part, touching both side edges. Top-right: sharp radial impact burst with uneven thin rays, centered. Bottom-left: top-down ring of splashing water with ragged droplets, hollow center. Bottom-right: soft wispy mist cloud fading out before the quadrant edge. Black, grey and white only.

### 存檔

- 本層進度存在瀏覽器的 `sao_floor016_v2`。讀不出來時不會覆寫，由玩家選重試、先玩不儲存，或在選單重來本層。
- 擊敗琦利克時先在本層進度留下 `pendingClear`，確定寫進共用存檔才清掉。沒寫成的話，下次進入本層會補寫；共用存檔若已換成別份，會先問玩家。
- 測試：`node --test docs/demos/floor-016/progress.test.mjs`。

尚未實作：四個支線、店家買賣、室內。難度尚未經真人試玩調整。

AI 協作：場景、角色、程式與合成音效由 AI 協助製作，`human_reviewed: false`。設定見 [`floors/floor-016/`](../../../floors/floor-016/README.md)。
