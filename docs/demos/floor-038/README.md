# 第 38 層 Demo（開發中）

> AI-assisted（Claude Code），由層主 @hozircon 規劃並審看畫面。`human_reviewed: false`。

| 入口 | 內容 |
| :--- | :--- |
| `index.html`、`play.html` | **科里基昂主城試走版**：石門、下山道、城外農牧區、平原城區與洞內，可在同一個世界內步行。`index.html` 轉到 `play.html`，再轉到 `m3.html` 並帶上試走參數。 |
| `m3.html`（不帶參數） | **全層立體地形圖**（A2 配置的白盒）：看整層的山勢、河道、巨橋與各地標位置。 |

## 執行

瀏覽器不允許 `file://` 讀資料檔，請從儲存庫根目錄啟動本機伺服器：

```bash
python -m http.server 8038 --bind 127.0.0.1 --directory docs
```

開啟 <http://127.0.0.1:8038/demos/floor-038/>（試走版）或 <http://127.0.0.1:8038/demos/floor-038/m3.html>（全層立體地形圖）。

## 試走版

- 操作：WASD 行走、拖曳轉頭、Shift 跑步、R 重置；面板可切換視點與導覽路線。
- 手機：左下搖桿走路、拖曳畫面轉頭、右下「跑步」按一下切換。面板收在左上 ☰，功能和電腦相同；直放、橫放都可以，途中轉向也可以。
- 手機介面在 `m8-phone.js`，只有觸控裝置會載入，電腦不變。轉向、防放大、自動降解析度用 `docs/shared/phone` 與 `docs/shared/dynres`；網址加 `?dynres=0` 不降解析度。
- 程式：`m3.html`／`m3.js` 為主程式，其餘 `mNN-*.js` 依開發階段分檔（地形、下山道、城外、城區、民房、重要建築、石紋與鋪面），由 `m3.js` 依網址參數載入。
- 素材：`assets/corycion-house.glb`、`assets/m18/mouth.glb` 為本層以程式產生的模型；`assets/m18/` 的三組地面／岩石貼圖取自 Poly Haven（CC0），來源見 `assets/m18/CREDITS_CC0.json`。其餘貼圖沿用第 1 層共用 PBR 貼圖或由程式產生，樹木沿用第 41、74 層素材，天空與水面使用 `docs/shared/`。

### 已知限制

- 高畫質最高約 136 draw calls、291 萬面，開頁約 22 秒（RTX 3080 Ti、1920×1080）；中低畫質尚未調整；手機介面還沒有在實機上測過。
- 沒有戰鬥、NPC 與任務；建築不能進入；15 號特殊建物仍是佔位。
- 面板保留開發用的切換項（美術版本、規模等）。
- 尚未接入共用登入／HUD 等跨層系統。

## 測試

本層的純世界驗證（不需瀏覽器）：

```bash
for t in m8 m10 m22 m24 m26 m31 m32 m33; do node docs/demos/floor-038/$t-verify.mjs; done
```

`m22-verify.mjs` 會拿程式內的城外規劃與定案稿 `m22-plan-03.svg` 逐點比對。瀏覽器內的檢查以 `m3.html?qa=1`、`?qa=8`、`?qa=10` 等參數執行。`m1.html?qa=1`、`m2.html?qa=1` 是下山道與初見視野兩組模組的回歸檢查頁。
