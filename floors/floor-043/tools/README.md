# 第 43 層模型工具

`build_elders.py` 產生榛婆和阿爾登的模型，`build_rowan.py` 產生洛安的，都輸出到 `docs/demos/floor-043/models/`，由 `docs/demos/floor-043/folk.js` 載入。三個模型都已登記在[資產倉](https://huggingface.co/datasets/sao-100-floors/sao-100-floors-assets/tree/main/floor-043/models)，重產後要用 `node scripts/asset_upload.mjs docs/demos/floor-043 models/檔名` 再上傳一次，新的 GLB 不要加入 Git。

需要 Blender（本次以 5.3.0 產生）。在專案根目錄執行：

```bash
blender -b --factory-startup --python-exit-code 1 -P floors/floor-043/tools/build_elders.py              # 兩位
blender -b --factory-startup --python-exit-code 1 -P floors/floor-043/tools/build_elders.py -- hazel     # 指定的人
blender -b --factory-startup --python-exit-code 1 -P floors/floor-043/tools/build_elders.py -- --draft --out /tmp/elders alden   # 粗略預覽
blender -b --factory-startup --python-exit-code 1 -P floors/floor-043/tools/build_rowan.py               # 洛安，也接受 --draft 和 --out
```

- 外觀依據 `floors/floor-043/npcs/` 的人物檔案。要改造型，改腳本再重產，不要直接改 GLB。
- 每個模型有 `Idle`、`Talk`、`Gesture` 三段動作，以及 `Blink`、`Talk` 兩個表情。洛安另有 `Walk`（小劇場裡會走動）和 `Ride`（蹲在礦車尾拉煞車桿）。動作都會播放，表情還沒有接上。
- 腳本匯入 `scripts/floor_024_folk_*.py`、`scripts/build_floor_024_folk.py` 和 `floors/floor-059/tools/build_danac_npcs.py`，不修改它們。那些工具若改版，重產前先用 `--draft` 看一次。

| 模型 | 三角形 | 大小 |
| --- | --- | --- |
| `npc-hazel-honeycake.glb` | 19,021 | 877 KB |
| `npc-alden-wheelwright.glb` | 24,043 | 1,110 KB |
| `npc-rowan-carter.glb` | 25,831 | 1,235 KB |

## 來源與授權

- 身體底模：VRoid Project 的 `Base_Male.vrm`、`Base_Female.vrm`，CC0，來源見 [`scripts/data/README.md`](../../../scripts/data/README.md)。
- 服裝、骨架與部分動作：第 24 層的居民工具（本專案，MIT）。部分零件與頭髮：第 59 層的居民工具（本專案，MIT）。
- 髮簪、銅鍋、鍋鏟、雙片放大鏡、圍裙工具、肩上的麻布巾、銅槌、路標旗、貨運清單與習慣動作：由 AI（Claude）依人物檔案撰寫程式產生，沒有使用外部圖片或模型。
- 模型依本專案內容授權 CC BY-SA 4.0，程式依 MIT。
- `human_reviewed: false`：造型和程式碼都還沒有經過真人審閱。
