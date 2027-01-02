# 新舊版守門（ab_gate）

改動樓層前後各跑一次同樣的畫面，變慢就擋下，畫面有變就等人核可。樓層不需要加任何程式碼。工具只供本層使用。與共用的 [demo_acceptance](../../../shared/acceptance/README.md) 分工：那支檢查是否超過上限，這支檢查是否比舊版差。

## 使用

```bash
pip install playwright pillow
python docs/demos/floor-043/tools/ab_gate.py run --view F01 --quick
```

舊版預設取 `origin/main`，新版是目前的工作目錄。`--base` 可換成任何 commit，`--new-root` 可指到另一個資料夾。

- `--quick` 同時載入兩版，不判定載入時間，適合邊改邊測。
- 交付前拿掉 `--quick`，才會比較載入秒數與最長卡死時間。
- 不加 `--view` 會跑設定檔裡全部機位。

結果在 `tools/out/`。打開 `compare.html` 拖曳比較，按「新版可以」或「退回」，下載核可檔後重新判定：

```bash
python docs/demos/floor-043/tools/ab_gate.py judge --approvals approvals.json
```

## 判定

| 結果 | 結束碼 | 條件 |
| --- | ---: | --- |
| 通過 | 0 | 量測足以排除變慢 5% 以上，畫面相同或已核可 |
| 擋下 | 1 | 變慢、載入變久、新的頁面錯誤、畫面空白或無法量測 |
| 待核可 | 3 | 畫面改變，或繪製次數、三角形、貼圖增加超過 5% |
| 測不準 | 4 | 雜訊太大。關掉其他程式、接上電源後重跑 |

核可綁定那一張圖。重新修改後畫面不同，就要重新看過。核可不能抵銷變慢。

## 量法

- 兩版各用一個獨立瀏覽器，輪流執行同樣的虛擬幀，另一邊完全停住。順序為舊新、新舊、新舊、舊新。
- 後啟動的瀏覽器會偏慢，同一份程式最多差約 15%。速度未通過時，自動對調啟動順序再測一輪，兩輪取幾何平均抵消偏差。真正的退步在兩輪都會出現。
- 每段先熱身 3 幀再計時，取較快的四分位，以成對比值算 95% 區間。測不準時自動加測，最多 16 對。
- 幀時鐘由探針接管，每幀固定 17 毫秒，所以兩版停在同一刻。畫面若用到 `Math.random()` 或系統時間就不會完全相同。
- 毫秒數只適合同一台電腦前後比較。貼圖記憶體是估計值。
- 載入要慢 25% 且多 2 秒才算變慢。疑似變慢時，兩版各自單獨重測，最多兩輪，取最快值再判定。

## 設定檔

參考 `quality-gate.json`。`paths` 列出執行樓層需要的資料夾，`views` 的 `name` 會接在網址 `#` 後面，`move` 是測速時按住的方向鍵，`wait_event` 與 `wait_count` 用來等延遲載入的物件，`goals` 只在對比頁顯示，不影響判定。

## 測試

```bash
python docs/demos/floor-043/tools/test_ab_gate.py
```

## 預先算好的間接光

五座花海（F01、F06–F09）和五行星角（W01–W05）入口的回光存在 `light/`，開場直接讀取。改動這些地方的地形、大型植物、材質顏色、日照或入口鏡頭後要重新產生。火境和土境的回光不分晝夜，各只有一份。其他位置仍然當場計算。

```bash
python docs/demos/floor-043/tools/bake_light.py          # 重新產生
python docs/demos/floor-043/tools/bake_light.py --check  # 只核對，過期時以 1 結束
python docs/demos/floor-043/tools/bake_light.py F01 W03  # 只處理指定機位
```

## 遠處輕量網格

望遠鏡和小動物在十八米外改畫輕量網格，外形最多偏離六毫米。網格事先算好存在 `light/lite.bin.gz`。改動 `props/` 的模型、`herd.js`、`mend.js` 或 `weld.js` 後要重新產生：

```bash
python docs/demos/floor-043/tools/bake_lite.py          # 重新產生
python docs/demos/floor-043/tools/bake_lite.py --check  # 只核對，過期時以 1 結束
```
