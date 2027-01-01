# 第 7 層賭場大廳增量（Tier 2，jimmy77733 協助）

只新增檔案、最小接入，不改既有系統與 provisional 數值。原作錨點：常夏、沃爾普塔、沃爾普塔賭場、輪盤（Progressive 第 7 卷）。原創擴充：大廳格局、NPC 與台詞、預測三籤桌對應、公告板內容。

## PR 實際檔案（與本 PR 同步）
- `index.html`（既有檔最小接入：import 大廳、正門 E 傳送進/出、大廳碰撞邊界、nearestInteract 加入大廳互動點、animate 更新大廳）
- `js/config.js` — 大廳位置/尺寸/互動半徑
- `js/world/casino-hall.js` — 大廳建築、賭桌/輪盤/櫃台、碰撞、17 互動點、eco 降級
- `js/characters/casino-npcs.js` — 9 名 NPC（荷官/櫃員/情報販子/賭客/守衛），靠近 E 對話＋頭頂泡泡
- `js/tests/tests-hall.mjs` — 邏輯測試（mock THREE，`node js/tests/tests-hall.mjs`）
- `CASINO-HALL-README.md` — 本檔

未包含：preview 預覽頁（僅本地開發用，未進 PR）；sky-bgm-bridge 已移除（未接線且引用 floor-001 曲目；第 7 層自有曲目在 `audio/`，BGM 沿用上游 soundscape，天空沿用上游 initSharedSky）。

## 互動
- 預測三籤／前搖提示／委託桌與兌換櫃按 E 開 casino panel；情報販子走 `buyTellHint`（只揭露前搖、不改勝率）；輪盤為展示桌：按 E 轉動動畫＋停格數字，不扣籌碼。預測不下注、不派彩。
- NPC 台詞輪替含原作梗（封測輸光、落潮先生、逆風之路）；守衛巡邏互動位置同步。

## eco 降級行為（`?eco=1`，與上游 ecoMode 同參數，大廳自動偵測）
- 大廳全部 mesh `castShadow=false`（652 個 shadow caster → 0，省 shadow pass）
- 吊燈點光源 3 盞 → 1 盞
- 隱藏火焰/燭杯/蠟燭/水晶 4 組 instanced 裝飾
- 互動、NPC、碰撞、panel 接入不變

## 新增效能數據（本地量測，未實機）
量測方式：Node + three 0.170 實例化 `createCasinoHall`（含 RoundedBoxGeometry），遍歷可見 mesh 計數；draw calls 以可見 mesh 數估（未含 frustum culling 與 shadow pass，實際每幀視角內較少）。未做實機 FPS 量測。

| 模式 | 可見 mesh（≈draw calls 上限） | tris | 點光源 | shadow caster |
|---|---|---|---|---|
| 一般 | 1,657（其中 NPC 751、大廳 906；instanced 14 組） | 496,694 | 3 | 652 |
| eco | 1,653（instanced 10 組） | 482,302 | 1 | 0 |

大廳靜態合批已落地（沿用室外 perfMergeStats 同邏輯）：依 material+cast/receiveShadow 分組，
透明/多材質/NPC/spinners/rouletteBall/sprites/instanced 排除，`?merge=0` rollback。
Node 量測（無 canvas 貼圖口徑）：mesh 1,657→1,056（合批 715→114 組，10m 格分桶保剔除）、tris 330,806 不變、
shadow caster 362→72、draw calls 估計 1,820→1,219（未含 frustum culling）。
NPC 751 件為剩餘大頭，動畫群組內合併列下一階段。實機 calls/FPS 待驗。

## 莊家：Elias Vane（伊萊亞斯・韋恩）· 落潮先生

沃爾普塔海灘提燈小屋的獨立莊家兼情報商，不屬任何賭場家族。深墨綠防水舊風衣、海霧灰圍巾、舊銅色提燈，口袋裡一枚缺角銅錢。說話慢半拍、短句，勸人先看前搖再作判讀。年少錯過關鍵時刻，相信命運在最後一刻才出價，留在第 7 層等一個一定會經過的人。預測三籤登記與前搖提示買賣皆歸他主持。

## 2026-12-30 外觀更新與地下鬥技場

- 大廳與鬥技場共用 `gilded-materials.js`（黑漆描金、螺鈿虹彩、液態黑曜石地面、酒紅絲絨），全部程序化，不載外部貼圖。
- 鬥技場移到大廳正下方（`arena-hall.js`，場心 y -132）。大廳西牆樓梯口按 E 下樓，場內南北廊口可回大廳；同時間只繪製一個室內場景。
- 上方「新增效能數據」量測於舊外觀，不代表現況。
