---
ai_assisted: true
human_reviewed: false
---

# 遊戲詞典與雙語介面

[開啟詞典](https://waterdolphinkiller.github.io/sao-100-floors/dictionary/) · [N05 RFC 討論](https://github.com/waterdolphinkiller/sao-100-floors/issues/958)

詞典供玩家查詢，也讓層主、譯者和維護者整理翻譯。介面支援繁體中文、英文和日文。可搜尋識別碼、各語言名稱、描述和來源，再依樓層篩選缺英文或日文的條目。未有譯文的項目會標明目前顯示的語言。

| 內容 | 來源 | 維護方式 |
| --- | --- | --- |
| 全塔共用介面、按鈕、提示及物品顯示名稱 | `systems/dictionary/common.json` | 透過 PR 由共用模組維護者審查 |
| 原著錨點及對應的專案用語 | `systems/dictionary/canon.json` | 保留來源，按設定法典提案 |
| 單層原創用語、名稱、顯示說明 | `floors/floor-NNN/dictionary.json` | 由層主及授權協作者準備，循 PR 流程審查 |
| 樓層索引，以及能辨識的地圖、人物、任務、裝備、首領、劍技和公會定義 | `floors/` 和 `systems/` 既有的結構化欄位 | 索引自動產生，原規格的內容在來源檔修改 |

索引顯示倉庫已有的譯名。日文可使用結構化來源的 `name_ja` 或 `title_ja`，也可以經詞條提案補上。從樓層索引讀到的原著錨點標記是樓層層級的證據。詞條所列來源可以是專案規範，並應清楚區分該規範與出版原文。

地名優先讀取樓層的 `map.yaml`。沒有地圖檔的樓層會讀取 `areas/*/environment.yaml` 的最外層 `zone_id` 與 `zone_name`，並將來源指向各分區的環境檔。可執行 `python scripts/test_dictionary.py` 驗證這個來源索引。

## 編輯與審核

1. 在詞典選擇「新增詞條」或開啟已有詞條後提出修改。可設定三語名稱、玩家可見說明、維護備註及來源。頁面會依樓層索引顯示登記層主。
2. 填寫修改原因，存草稿後檢查前後差異，再下載提案 JSON。另一位協作者可以匯入同一份草稿。「查看草稿」可回到本站瀏覽器中儲存的草稿。
3. 把提案套用在自己的工作分支，再檢視差異和提交 PR：

   ```sh
   python scripts/dictionary.py --apply path/to/entry.proposal.json
   python scripts/dictionary.py --build
   python scripts/dictionary.py --check
   git status --short
   git diff
   ```

4. 在 PR 說明交代修改原因，請適用的層主／維護者審查。正式詞條的作者、審核與發布紀錄以 GitHub 為準。編輯器支援公開草稿，寫入主線沿用倉庫的 GitHub 權限和 [設定修改法典](../../lore/CONFLICT_AND_EDIT_POLICY.md)。

已發布的識別碼保持穩定。受保護詞條禁止刪除。仍有靜態引用時，可標記廢止，讓現有查詢繼續可用。拆除詞條前仍須查閱呼叫端的動態組鍵方式。新功能若使用動態鍵集合，請在呼叫端集中列出完整鍵名，以便 CI 找到引用。並行變更若已更新同一詞條，舊草稿會提示重整後再提案。

## 接入遊戲

`docs/shared/i18n/i18n.mjs` 提供語言選擇、純文字查詢、插值、缺鍵回退、DOM 標記更新和訂閱。預設選擇順序為網址 `?lang=`、傳入的樓層偏好、本機偏好、瀏覽器語言、繁中。呼叫端可傳入 `storage: null`，保留其既有偏好流程。

`docs/shared/i18n/common.mjs` 由共用與原著錨點名稱產生。各層可在掛載時將共用字串與本層字串合併。正式資料仍在 JSON 來源維護。選單及 HUD 透過 `data-i18n`、`data-i18n-title`、`data-i18n-label`、`data-i18n-placeholder` 更新文字及輔助標籤。動態內容可訂閱語言變更。用 `textContent` 或先跳脫字串後再交給原生選單模板。

S40 的選單分頁、操作標籤和語言選擇展示共用三語字典。第 93 層的既有雙語介面改接可在後續獨立 PR 跟進。第 28 層的日文翻譯仍在自己的介面維護。接入其他樓層介面時，檢查長文字、焦點與遊戲狀態。

要加入新語言時，先在 `scripts/dictionary.py` 的 `LANGUAGES` 登記語言代碼及名稱，再補 `scripts/build_dictionary_seo.py` 的 `LOCALE_META` 與語言清單、管理介面的 `docs/dictionary/dictionary-ui.mjs` 與共用詞條資料。重新建置後，編輯欄位、缺譯篩選、語言選單和校驗會使用同一組設定。

本機執行 `python scripts/dictionary.py --build` 與 `python -m http.server 8000 --directory docs`，開啟 `http://localhost:8000/dictionary/`。Pages 部署時會自動重建索引。
