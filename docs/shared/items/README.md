---
ai_assisted: true
human_reviewed: false
---

# N03 物品目錄與結晶執行期

對應 [#958 N03](https://github.com/waterdolphinkiller/sao-100-floors/issues/958)。物品名稱、穩定 ID、分級與維護流程見 [物品規格庫](../../../systems/items/README.md#n03-共用物品目錄)。

## 本機驗收

```sh
python scripts/build_item_catalog.py --build
python -m http.server 8000 --directory docs
```

開啟 `http://localhost:8000/shared/items/test-gym.html`。這一頁接入 S16 檢查與 S06 寫入，但使用隔離的記憶體存檔以及模擬目的地。可切換失敗、超時、結晶無效區、未到訪、麻痺和成功情境，也能取消、連點十次、重送上一筆操作，或把初始結晶改成 0。

## 責任邊界

| 模組 | 接入方式 |
| --- | --- |
| S06 | `createCrystalEngine` 消費 `openSave` session。使用 `patchOnce(operation, fn)`，主檔和回執一起寫入（`op_dedup` 旁鍵，與存檔修訂號分開）。匯出不含回執。回執按 `save_id` 區分，換檔時識別碼可能沿用；準備轉移時會一併讀取 `main-swap` 換檔序號，提交時於同一筆交易核對 `expectedSwap`。直接呼叫 `patchOnce` 且未傳 `expectedSwap` 時，換檔後若仍有同 `save_id` 的有效回執，意圖與到期時間相同會回先前結果，其中一項不同則回 `operation-conflict`。 |
| S16 | 樓層在 `getContext()` 提供當下的區域標籤、樓層、場景，以及角色 `state`、`derived` 與 `rules`。執行期呼叫原有 `explainAction('crystal')`，並在提交時重新核對。 |
| S17、S19、S20 | 生活技能、商店、鍛造沿用各自的交易與背包接法，可用 `resolveItem` 查靜態道具資料。裝備實例的 `uid`、耐久及 `crafted_by` 仍由原有模組維護。 |
| S29、S40 | S29 路石維持原本的使用方式。S40 在第 10／80 層的「物品 → 消耗品」提供轉移結晶。城鎮掛載確認 ready 後，由主程式在同一筆 S06 交易寫入扣物、續玩點和回執。只供檢視、載入失敗或取消時，復原原場景而不重寫存檔。 |

S40 接入走現有換層控制器。`crystal_town: true` 登記目的城鎮，場景實例的 `crystalAllowed()` 回報出發位置可使用結晶。同一筆存檔中必須已解鎖目的樓層，並在 S40 正式進過該城鎮。第 10 層限定竹取町入口附近，第 80 層限定赫利奧斯破雲站。第 80 層的戰鬥試驗場與小院照現有切換方式。原型仍用 `aincrad-shell-trial`，獨立於各單層遊戲的正式存檔。

## 交易接法

- 用 `loadItemCatalog()` 讀目錄，`resolveItem(catalog, itemId)` 查物品。單層舊介面可先用 `resolveFloorItem(catalog, floor, gameId)` 解析。同一個 `gameId` 不跨樓層。
- 轉移接入提供 `findDestination(id)`，回報 `floor/scene/safePoint/visited/unlocked/town`。迴廊目標需有 `corridor: true`。目的地的到訪、開放和主城／迴廊分類由樓層提供。可依同一張地圖傳送規範，設定 `anti_crystal_zone` 或 `crystal_disabled` 區域標籤。
- `prepareTravel(place, { signal })` 先完成目的地載入及檢查，保持原場景可恢復。成功回傳 `{ ready: true, save, arrive, discard }`。其中 `save` 是同一主檔的目的樓層 S06 session，`arrive(doc)` 只做畫面交接，`discard()` 釋放已準備但未提交的資源。可失敗的模型下載、掛載和落點檢查放在準備階段。
- 玩家按一次使用產生一筆請求。可用 `newCrystalOperation()` 保留本筆編號，重送沿用同一物品與目的地。執行期只保留一筆進行中的請求。載入失敗、超時、取消、未到訪或數量不足時原檔不扣物。
- 目的地準備完成後，執行期以目的樓層 session 在同一筆交易扣物、寫續玩點和回執。先提交才呼叫 `arrive`。若提交後畫面交接出錯，回報 `handoff: 'resume-required'` 並以已保存的續玩點恢復。無法確認儲存提交時回報 `operation-unconfirmed`，應先重讀主檔再操作。
- `healAmount(doc, item)` 由樓層明確提供回復值。解毒可接 `applyAntidote(writer, item)`，在 S06 回呼中同步更新樓層存檔並回傳是否有實際效果。滿血、無可解除狀態不扣物。錄影結晶目前保留為草稿，待效果與資料格式確定。
- 四個既有 S06 結晶欄位可照舊存讀。具有獨立身份的分級結晶可放在一般消耗品格。受保護的劇情物品不能拿來消耗。無 IndexedDB 時可搭配 S06 的記憶體模式，本頁的測試存檔也在記憶體。

## 維護與回歸

新增效果時先在物品來源檔確認 `crystal_kind`、發放狀態與實際儲存格，然後為成功、沒有作用、儲存失敗各加一個行為測例。調整傳送時重驗連點、操作重送、遲到的載入、換檔及禁用區。可執行：

```sh
python scripts/test_build_item_catalog.py
python scripts/build_item_catalog.py --check --base origin/main
node --test docs/shared/items/tests/*.test.mjs
node --test docs/shared/aincrad-save/tests/*.test.mjs
```

實際城鎮驗收可執行 `python scripts/browser_n03_crystal_travel.py`（需 Playwright、Chrome 以及兩層現有場景資產）。腳本先在隔離的 IndexedDB 準備結晶和解鎖條件，再操作 S40 物品頁。它驗證第 80 層地形載入失敗、十次連點、雙向轉移、重新整理和從無樓層網址讀回續玩點。
