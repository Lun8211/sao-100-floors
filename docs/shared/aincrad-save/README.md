# aincrad-save：共用存檔與分區背包

第 1～99 層共用的存檔與背包模組，依 [#386](https://github.com/waterdolphinkiller/sao-100-floors/issues/386) 的定案實作。純 ES module，沒有相依套件，瀏覽器和 Node 18+ 都能跑。存檔格式是 [`systems/save-schema.json`](../../../systems/save-schema.json) v1.0 加上選填欄位；等 #315 的欄位就緒後，再統一升到 v1.1。v1.0 的必填結構不變；已經帶著同名欄位的舊存檔，也要符合新增的欄位限制（例如 `category` 只能是三個分頁之一），不符合時模組回報 `unusable`、保留原文不寫。

- 存放在 IndexedDB：資料庫 `aincrad-save`，store `saves`，鍵 `main`。S40 主程式原型使用自己的資料庫 `aincrad-shell-trial`，並關閉舊鍵匯入與鏡像（`legacy: null`、`mirror: false`）。
- 舊鍵 `localStorage['sao_save_state']` 單向匯入、單向鏡像：
  - 只在**確認**正式主檔是空的時匯入一次。`load()` 會在同一個交易裡把匯入結果寫成主檔（dev／唯讀 session 只顯示、不寫）；`patch()` 則和第一次寫入一起寫。
  - 舊鍵存在但不能匯入（無法解析、主版本較新、缺必填欄位）時，`load()`／`patch()` 回報 `unusable` 或 `readonly`，並帶 `source: 'legacy'`；不寫主檔、不鏡像，舊鍵原文不動。玩家確認後才能用 `replace()`／`importFile()` 重新開始或匯入，舊鍵原文會在同一個交易裡先存進隔離區（`quarantine-legacy-<時間>`）。在那之前，`exportFile()`、`exportJSON()` 可以拿到舊鍵原文。
  - 讀舊鍵時瀏覽器丟出例外（不是「沒有這個鍵」）時，不當成沒有舊存檔。沒有傳 `legacy` 時，模組每次重新取 `localStorage`，連取這個物件都被拒（例如封鎖 cookie 的瀏覽器）也算讀取例外。主檔是空的時，`load()`、`patch()`、`replace()`、`importFile()` 都回報 `unavailable`（`reason: 'legacy-unreadable'`），附上給玩家看的 `notice`（`{ zh, en }`，`LEGACY_NOTICE`：「暫時讀不到舊存檔。為了保留原進度，目前沒有建立新存檔。請稍後重試。」）；不建立正式主檔、不鏡像，關掉鏡像時確認替換也一樣拒絕。之後再呼叫就會重試，讀得到時照常匯入。主檔已經存在時不受影響。已知限制：瀏覽器給的 `localStorage` 是 `null`（不是丟出例外）時，會當成沒有舊存檔而建立新主檔，之後讀得到也不會再匯入；舊鍵原文仍會留著。這不是儲存裝置的問題，所以不會觸發 `onStorageIssue`，`storageStatus()` 也照常是 `persistent: true`。明確傳 `legacy: null` 才表示不用舊鍵。
  - 之後每次成功寫入只往舊鍵鏡像一份，**不再從舊鍵匯入進度**；鏡像前仍會讀舊鍵，只用來判斷能不能更新和先保全。還沒改用模組的樓層寫進舊鍵的內容，不會進到共用存檔。第 15 層改用本模組後，目前沒有樓層直接寫舊鍵；下面的保護留給改用前存下、還留在玩家瀏覽器裡的進度。
  - **鏡像不蓋掉別的樓層直接存的進度。** 鏡像前先看舊鍵：模組寫出的存檔都帶著主檔的識別碼（`save_meta.save_id`）和內容摘要（`save_meta.digest`），兩個都相符，就當成同一份主檔寫的鏡像，可以更新；已經處理過的那一份（`save_meta.legacy_digest`）也可以。其他都保留，每個 `openSave` 實例在主控台警告一次，主檔照常寫入。這些記號會跟著匯出檔和舊版模組的複製走，不能證明本機有那份內容。所以要換掉的內容和剛換下的主檔不完全相同時（例如鏡像落後），會先存進隔離區（`quarantine-mirror-<內容摘要>`，同一份只留一個），存不進去就保留舊鍵。等候隔離時發現舊鍵又變了，就略過這一輪；兩個分頁共用同一份主檔時，舊鍵可能因此暫時落後，下一次單獨存檔且保全成功時會跟上。最後一次核對到寫入之間，別的分頁剛好直接寫入舊鍵，仍可能被蓋掉。摘要只用來認出內容，不能防止有人故意修改。直接寫舊鍵的樓層不用處理這三個欄位，照舊保留或丟掉都可以。從那之後，還沒改用模組的樓層看不到其他樓層的新進度，直到它改用模組，或玩家重新開始、匯入存檔。
  - **已知限制：兩個分頁同一瞬間存檔時會多留隔離副本，目前沒有數量上限，也不會自動刪除**，免得刪掉最後一份進度。用 IndexedDB、兩個分頁每回合同時各存一次，跑 200 回合（共 400 次存檔），Chrome、Edge 幾次實測留下 28～52 份，這不是上下限；以第 15 層的存檔計算，一份約 3 KB。同一份內容只留一個。只開一個分頁，或兩個分頁輪流存檔，而且舊鍵都能正常讀寫時，不會一直增加；第一次匯入舊鍵可能留一份，舊鍵每次讀寫失敗後又恢復，也可能再多留一份。
  - **已知限制：兩個分頁幾乎同時存檔時，舊鍵可能換回較舊的進度**，其中一邊是重新開始時，也可能換回重新開始前的進度。主檔不受影響，下一次存檔成功並更新舊鍵時會跟上。Chrome、Edge 兩個分頁同時各存一次，共跑 800 回合，舊鍵有 8 次不是最新的。只有主檔不見、舊鍵還在時，才會匯入這份較舊的進度。
  - `replace()`／`importFile()` 是玩家確認要整份換掉，仍會更新舊鍵；舊鍵和主檔不同，或主檔已經壞掉時，舊鍵原文先在同一個交易裡存進隔離區（`quarantine-legacy-<時間>`）。當時讀不到舊鍵、或傳了 `legacy: null` 而沒有隔離到時，這一次不會蓋掉舊鍵原文。主檔原本是好的時，之後讀得到舊鍵、也先存進隔離區後，仍會更新舊鍵。回傳的 `quarantined: true` 只表示有東西存進隔離區（通常是原主檔），不代表舊鍵也存了。匯入檔裡的識別碼和 `legacy_digest` 不採用。寫回之前別的樓層剛好又存了一次時，保留最新的舊鍵。
  - 同一個網站有兩份主檔（例如測試時傳 `memoryAdapter()`）又共用舊鍵時，通常會保留另一份主檔寫的鏡像，自己不再更新舊鍵；但空的主檔先匯入了舊鍵，就可以接著更新那一份。兩份主檔的進度不會自動合併。
  - **關掉分頁後不一定還在的主檔**（`memoryAdapter()`、`localStorageAdapter(sessionStorage)`、自己寫的後端）不一定留得住隔離副本，所以舊鍵只有和剛換下的主檔完全相同、或已經匯入這份主檔時才更新；其他情況（包括舊鍵曾經寫不進去而落後），或玩家在這種主檔上重新開始、匯入存檔時，舊鍵都留在原處，並在主控台警告。只有預設的 IndexedDB，以及模組所在視窗自己的 `localStorage`，會當成關掉後還在。自己寫的後端確定能保存時，在物件上加 `durable: true`。不需要鏡像時請加 `mirror: false`。下面的**暫存模式**是另一回事：它完全不讀寫舊鍵。
  - 如果舊版第 15 層的一般探索分頁還顯示要保留的進度，請先不要關閉或重新整理它。第 16、74 層若仍載入未加入舊鍵保護的共用模組，存檔時可能覆蓋舊鍵，請先關掉那些分頁。再回到原本的第 15 層探索分頁換一把可用的武器，嘗試重新存檔。寫入成功會留在舊鍵，已有共用主檔時不自動合併。舊版 `?dev=1` 只寫分頁內的試玩副本。已被覆蓋且沒有其他副本的資料，更新無法復原。
- `save.js` 的 `LEGACY_MIRROR` 目前預設為 `true`。第 15 層實機驗證後，是否及何時停止預設鏡像，由站長決定。
- 儲存裝置出問題（IndexedDB 打不開、讀寫出錯、交易中止、空間不足，或別的分頁用新版程式升級了資料庫）時降級，遊戲不會卡住。降級後**一律不讀舊鍵、不鏡像、不廣播**：另一個分頁可能已經寫了更新的進度，這個分頁的內容只供自己繼續玩。降級時呼叫一次 `onStorageIssue({ backend, reason, notice })`，`notice` 是中英文提示 `STORAGE_NOTICE`（`{ zh, en }`），由樓層決定怎麼顯示給玩家；也可以隨時用 `await save.storageStatus()` 查。
  - 這個 session 讀到過主檔：以那份內容為基準在這個分頁繼續。預設 `fallback: 'memory'` 存在記憶體裡，關掉分頁就沒了；`fallback: 'readonly'` 之後都不寫。
  - 還沒讀到過主檔（例如私密瀏覽、資料庫版本衝突）：不知道正式存檔裡有什麼，`load()` 回報 `unavailable`。`fallback: 'memory'` 時，樓層可以在提示之後用 `patch()` 開一份臨時存檔讓玩家繼續玩。
  - 正式寫入交易出錯，且回呼和資料未被拒絕時，`patch()` 會立刻重試一次。回呼最多執行一次。已算出的結果須核對主檔原文，以及這次有取得的換檔序號後才寫入。一般交易沒取得序號時，後端即使支援雙鍵也不保證核對序號。回呼尚未執行時，重試也會核對畫面。
  - 重試時，或匯入、重新開始失敗後的下一次存檔，寫入時發現衝突（主檔已經被別的分頁改過），就不會把舊畫面寫進主檔。有接 `onReplaced` 的樓層會收到通知，結果是 `replaced`，重新 `load()` 之前都不再寫入。沒接的樓層照儲存失敗處理：改存記憶體並呼叫一次 `onStorageIssue`（`fallback: 'readonly'` 時改為唯讀），重新整理或開新的 session 才恢復正式存檔。新 session 看不到舊畫面，不能直接重送更新位置或任務的舊參數。已經排隊的寫入也一樣，不會寫進主檔。
  - 重試時若舊鍵讀不到，或回呼還沒執行就讀到無法使用、版本過新的主檔，當次仍回報該項問題。回呼已算出結果時，主檔原文改變就按衝突處理。下一筆能讀取時仍要核對原畫面。若沒有先載入也沒有可用的前次交易原文，模組無法推斷畫面依據。第一次 `load()` 完成前就排入的 `patch()` 也是如此，請在回呼裡依最新資料合併，不要直接寫入預設值。即使第一次讀取已經排在前面，讀完時拿到的進度也無法說明先前排入的固定內容是依哪一份畫面算的。
  - 有故障待核對時，若 `load()` 讀到不同進度，重讀時已排隊的舊 `patch()` 會回報 `replaced`，不執行回呼。重讀時若內容相同，或排在前面的一筆已經存成，其餘已排隊的寫入仍在各自的交易裡繼續核對。其間別頁若推進，就按前述通知或降級規則保護主檔。
  - 主檔交易失敗後，即使重試成功或讀回確認已寫成，當時已交給同一個 `openSave` 實例排隊的 `patch()` 仍逐筆核對。解除核對後，新操作照常合併差額。樓層自己暫存的舊操作要先取消，或在排隊時就交給模組。玩家確認的整份換檔另依換檔規則處理。
  - 沒有故障待核對時，別頁的一般存檔不會取消已排隊的寫入。即使重讀看到新進度，舊回呼仍可能把檢查點改回去。重讀看到不同進度後才遇到故障，有先前畫面可核對時會擋下尚未寫成的過期內容。若第一筆其實已提交，原有結果仍在，後面排隊的舊寫入才會被擋下。重讀前先停寫，等已呼叫的 `patch()` 結束。`load()` 成功並重建畫面後，才送新操作。寫入時只合併本次變動。
  - 第二次仍失敗時，預設將結果放進記憶體並回報 `persistent: false`。若設定 `fallback: 'readonly'`，則改為唯讀。正常存檔仍以交易當下的主檔合併差額。
  - 重新開始或匯入已算出換檔內容但正式交易拋錯時，會嘗試讀回確認。還沒算出結果就發生儲存錯誤，或讀回後無法判斷，就依設定降級。已寫成新檔就完成鏡像與廣播。確認沒有換檔時回報 `unavailable`，下一次存檔仍會核對畫面與主檔，不同就照上面「被別的分頁改過」處理。讀回失敗也依設定降級。
  - 同一個 session 的讀寫依呼叫順序一件一件做，前一件結束才做下一件，所以降級時不會有寫到一半的內容。`importFile()` 也在呼叫時就排好順序：後面的讀寫會等檔案讀完，再以匯入的內容為準；匯入失敗時照原進度繼續，所以仍要檢查 `ok`。
  - 臨時進度只能由玩家用 `exportFile()`／`importFile()` 明確匯出、匯入。
  - **降級後，這個分頁看到的可能比正式主檔舊**：別的分頁可能寫了新進度，`load()` 讀不到。要回到正式進度，請重新整理，或開新的 session 再 `load()`。把降級時匯出的檔案匯回去會整份換掉正式主檔（原本的進隔離區），所以要先用新的 session 讀出正式進度，讓玩家比較後再確認。
- **暫存模式**（`save.startTemp()`）：舊鍵長期讀不到（`legacy-unreadable`）時，讓玩家先用一份暫存存檔玩。
  - 由樓層在玩家確認後明確呼叫，不會自動開。建議在 `legacy-unreadable` 的畫面放兩個按鈕：「重試」（再呼叫 `load()`）和「暫存遊玩」（確認後呼叫 `startTemp()`）。
  - 前置條件：這個 session 先遇過 `legacy-unreadable`，而且正式主檔仍是空的，也不是唯讀 session、尚未降級。不符時回 `{ ok: false, status: 'rejected', reason }`，`reason` 是 `not-needed`、`main-exists`、`degraded` 或 `session`。重複呼叫不會重置暫存內容。
  - 暫存內容只在記憶體，關閉或重新整理分頁就消失。不寫正式主檔（日後舊鍵讀得到時照常匯入）、**完全不讀寫舊鍵**、不廣播、不呼叫 `onStorageIssue`。
  - `startTemp()` 和讀寫一起依呼叫順序排隊：先送出的照正式流程做完才切換，之後送出的寫進暫存。先送出的寫入如果成功存進主檔，`startTemp()` 會回 `main-exists`。介面仍建議在切換時停用按鈕。
  - 確認 `ok` 是 `true` 才顯示「暫存中」。回 `main-exists` 表示正式存檔已經有了（例如玩家考慮時，另一個分頁先存了檔）：重新呼叫 `load()`，照讀到的正式進度繼續。
  - 結果的 `backend`、`persistent`、`temp`、`notice` 反映那次操作實際寫到哪裡。
  - 暫存分頁不收正式分頁的 `onChange` 通知。
  - 之後的 `load()`／`patch()`／`replace()`／`importFile()` 都只作用在暫存內容，不論成功或失敗，結果都帶 `temp: true`、`backend: 'temp'`、`persistent: false`，`notice` 一律是 `TEMP_NOTICE`（不是 `STORAGE_NOTICE`）；`storageStatus()` 回 `{ backend: 'temp', temp: true, persistent: false, reason: 'legacy-unreadable', notice }`。`load()` 不再回 `unavailable`。
  - 保存和帶回：暫存期間用 `exportFile()` 匯出（預設檔名多一個 `-temp`；樓層自己給 `filename` 時不改）。日後舊鍵讀得到時，新的 session 照常匯入舊進度，暫存內容不參與、不合併；玩家確認後才用 `importFile(file, { confirmed: true })` 蓋上去，原本的內容會進隔離區。暫存模式不偵測舊鍵是否恢復（偵測就要讀舊鍵）。
  - IndexedDB 本身也打不開時走的是上面的既有降級流程（`memory`／`readonly`），不是暫存模式；已降級時 `startTemp()` 回 `degraded`。
- `schema_version` 在站長宣布改版前一律寫 `"1.0"`。讀到較新的次版本（例如 `"1.3"`）時保留原字串，讀到較新的主版本時只讀不寫。

各層原本的本地鍵怎麼對應到共用存檔，以及怎麼把本層的舊存檔搬進來，見 [MIGRATION.md](MIGRATION.md)。

## 最小用法

```js
import { openSave, getFlag } from '../../shared/aincrad-save/save.js';

// showNotice 由樓層 UI 提供。收到的 notice 是 { zh, en } 物件，不是字串，要自己挑語言顯示。
// 載入時和玩家按「重試」時，都呼叫同一個 startFloor()。
const save = openSave({
  floor: 80,
  onStorageIssue: ({ notice }) => showNotice(notice),
  onReplaced: () => location.reload(), // 別的分頁重新開始或匯入了存檔：這一頁的進度已經過期，重新載入
});
const off = save.onChange(({ replaced }) => {
  if (replaced) return; // 交給 onReplaced 統一處理，避免重複讀檔。
  // 一般通知可標記畫面待更新。要 load 時先停寫，讀完後同步更新整個遊戲狀態。
});
addEventListener('pagehide', () => { off(); save.close(); }, { once: true }); // 卸載時先取消訂閱，再關掉 BroadcastChannel
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }); // 按上一頁回來時頁面可能是從快取恢復的，頻道已經關了：重新載入

export async function startFloor() {
  // 先看這次操作的 status、reason、notice；不能只用 (await save.storageStatus()).persistent 判斷進度有沒有載入
  const state = await save.load();
  const { status, reason, notice } = state;
  let { doc } = state;
  // status：ok | empty（確認沒有存檔）| readonly（版本太新，只讀）| unusable（壞掉，要玩家決定）| unavailable（不知道正式存檔的狀態）
  if (status === 'unavailable' && reason === 'legacy-unreadable') {
    showNotice(notice);  // 「暫時讀不到舊存檔…請稍後重試」：保留舊存檔，等玩家按「重試」
    return state;
  }
  if (status === 'unavailable') {
    return state;        // 儲存裝置出問題（已由 onStorageIssue 提示）：由 UI 取得玩家同意，才用 patch() 開始臨時遊玩（不是 startTemp()），或走匯入流程
  }
  if (status === 'unusable' || status === 'readonly') return state; // 不要直接 patch；由 UI 提供匯出原文、重新開始或匯入
  // 本層有自己的舊存檔時，在這裡搬進來（MIGRATION.md「把本層的舊存檔搬進來」），並改用搬完的內容。
  // skipOld 是樓層自己的變數，一開始是 false：
  // if (!skipOld) {
  //   const old = await moveOldSave(save, askPlayer);
  //   // 沒搬成就先停下來，不要直接往下玩。告訴玩家舊進度還在，給兩個按鈕：
  //   // 「重試」再呼叫 startFloor()；「先不帶入」把 skipOld 設成 true 再呼叫 startFloor()，下次載入會再試。
  //   // startTemp() 成功後也把 skipOld 設成 true，暫存遊玩才不會又問一次
  //   if (!old.ok && old.reason !== 'session') { showOldSaveRetry(); return old; }
  //   if (old.doc) doc = old.doc;
  // }
  if (getFlag(doc, 'flag_f021_soran_tune_heard') === true) { /* 給提示 */ }

  const r = await save.patch((w) => {          // 同步函式；在同一個交易裡讀最新、修改、寫回
    w.enterFloor();
    w.setFlag('flag_f080_caravan_song_heard', true);
    if (!w.hasKeyItem('item-f021-soran-heirloom-flute'))
      w.addKeyItem({ item_id: 'item-f021-soran-heirloom-flute', name_zh: '…', name_en: '…' });
  });
  // r.ok === false 時沒有寫入：r.status 是 readonly、unusable、rejected（寫了不該寫的、驗證不過）或 unavailable，原因在 r.reason
  // r.ok === true 時，r.doc 是寫入後的完整存檔，畫面用它更新；前面 load() 拿到的 doc 是舊的。
  // 失敗時沿用原本的：doc = r.ok ? r.doc : doc
  // r.persistent === false 表示這次只存在記憶體裡（見上方降級說明）
  if (r.reason === 'legacy-unreadable' && r.notice) showNotice(r.notice);
  return r;
}

await startFloor();
```

玩家按了「重試」、「重新開始」、「暫存遊玩」、匯入檔案，或同意臨時遊玩後的第一次 `patch()`，成功後都再呼叫一次 `startFloor()`，畫面就會照新的內容重來。

降級提示用 `onStorageIssue`（只發一次）或結果裡的 `notice` 二擇一；用了 `onStorageIssue` 就不要再顯示結果裡的 `STORAGE_NOTICE`。

### 容易漏掉的地方

- **`save` 的方法除了 `onChange()` 和 `close()`，都回傳 Promise，要 `await`。** 例如 `if (!(await save.isUnlocked(80)))`；少了 `await`，條件永遠不成立。`patch` 回呼裡的 `w` 則全部是同步的。
- **有進度就存，不要等玩家離開頁面。** 寫入是非同步的，在 `pagehide`、`visibilitychange` 裡才 `patch`，多半來不及寫完。換頁前先等 `save.patch(…)` 完成。確認 `ok` 和 `persistent` 都是 `true` 再換頁。若只存到記憶體，請先保留本頁並提醒玩家匯出。
- **別的分頁重新開始或匯入時，舊分頁預設不會再寫入正式主檔（每次存檔都重開連線的樓層除外）；建議仍加上 `onReplaced` 並在提示時重新載入頁面。** 沒傳 `onReplaced` 時，模組會改存記憶體（`fallback: 'readonly'` 時轉為唯讀），呼叫一次 `onStorageIssue`（`reason: 'replaced'`、`notice: REPLACED_NOTICE`），並在瀏覽器畫面頂端顯示內建換檔提示條；加上 `onReplaced` 才能由樓層統一停寫並重整。範圍及限制見「[其他](#其他)」。
- **每次 `patch` 都要看 `ok`。** 有一個欄位不合格（例如 HP 是小數、寫了別層的旗標），整筆都不會寫入，也不會丟錯；原因在 `reason`。
- **顯示「已存檔」之前，也要看 `persistent`。** `ok` 是 `true`、`persistent` 是 `false`，表示只存在記憶體，關掉或重新整理分頁就沒了。這時告訴玩家進度沒有存下來，請先匯出備份。匯入和重新開始也一樣：`persistent` 是 `false` 時不要重新載入頁面，否則剛換好的進度會不見。
- **先等本層的存檔排完再匯出。** `exportFile()` 會等同一個 `save` 已收到的操作。匯出後先看 `ok`，再看 `restorable`。若已觸發下載但目前匯不回來，請提醒玩家保留原存檔。
- **第一次進場的補給也用 `w.claimReward`。** 檢查、發放和記錄要在同一次寫入。先看旗標、再另外發東西的話，兩個分頁同時進場會各拿一份。以前用自己的旗標記過的，先補記，寫法見 [MIGRATION.md](MIGRATION.md)「同一份獎勵不要給兩次」。
- **同一層也可能開著兩個分頁，`setWorld` 只改這一頁真的動過的那幾項。** 把開頁時讀到的整份進度寫回去，另一頁剛完成的任務、開過的寶箱和旗標會倒退，`onReplaced` 擋不到這種情況。每次都從 `w.world()` 的最新內容逐項合併；只展開最外層，仍會把整批任務蓋掉。旗標也只寫這一頁有變的。
- **完成過的別被舊狀態蓋掉。** 主檔裡已經完成的任務，不要被這一頁還在進行中的舊狀態蓋掉。寶箱、一次性事件也一樣：

  ```js
  // changes 只放本頁修改的欄位。巢狀欄位還要各自合併。
  function updateQuest(w, id, changes) {
    const now = w.world() ?? {}, quests = now.quests ?? {};
    if (quests[id]?.status === 'completed') return false;
    const next = { ...quests[id], ...changes };
    w.setWorld({ ...now, quests: { ...quests, [id]: next } });
    return true;
  }
  ```

- 網址帶 `?dev=1` 或用 `readOnly: true` 時，`patch` 一律回 `{ ok: false, status: 'readonly', reason: 'session' }`，畫面不會有進度。要在這種模式試玩，樓層要自己留一份畫面用的狀態。
- 在 Node 裡用完要 `close()`，否則頻道開著，程式不會結束。Node 沒有 IndexedDB，測試時用 `openSave({ floor, adapter: memoryAdapter(), legacy: null })`（`memoryAdapter` 也從 `save.js` 匯入）；兩個 session 共用同一個 `memoryAdapter()`，就等於兩個分頁。`exportFile()` 要下載檔案，只能在瀏覽器裡用。

## Writer 可以做的事

| 方法 | 說明 |
|---|---|
| `setFlag(name, v)`、`clearFlag(name)` | 只接受本層的 `flag_fNNN_*`；值只能是 boolean、string 或有限數字。每個旗標只由所屬樓層寫入，其他樓層只能讀，和 the-seed [RFC-0002](https://github.com/waterdolphinkiller/the-seed/issues/8) 的共用旗標規則相同（`fNNN` 對應那邊的 owner 區域） |
| `world()`、`setWorld(obj)` | 本層的私有狀態 `floorNNN_world`。`world()` 回傳副本，還沒有資料時是 `undefined`。`setWorld` 是**整份替換**，只改一欄要寫 `w.setWorld({ ...w.world(), quest_step: 3 })` |
| `addItem(id, qty, {category, name_zh, name_en, durability, indestructible, …})`、`removeItem(id, qty)`、`count(id)` | 一般物品（裝備、消耗品、素材）。`id`、`qty` 只能用參數給，`qty` 要是正整數。新建的那一筆寫入 `key_item: false`（呼叫端不能自己傳 `key_item`）。可以堆疊時併進同 ID 的一般物品並補缺的欄位，但不併進沒有 `key_item` 也沒有 `category` 的舊資料（可能是舊劇情物品），而是另開一筆；所以同一 ID 可能分成兩筆，要數量請用 `count()`。同一 ID 給了不同的 `category` 或不同的 `crafted_by`（製作者）也分成兩筆；自訂欄位（例如外觀）不同時也分開，材料、消耗品則是同一個欄位的值互相矛盾，或其中一邊帶耐久、上限、強化、編號時才分開。單件裝備帶耐久、耐久上限、強化等級或自訂欄位時會自動有編號，`addItem` 回傳那個編號，其他情況回 `null`，見下方「分得出是哪一把裝備」。`removeItem` 扣掉回 `true`；數量不夠時回 `false`，一個都不扣（要不要取消整筆，見下方「失敗和交易結果」）。`removeItem` 先扣一般物品，最後才扣這種舊資料；只剩它時仍然扣得掉，劇情物品要先標記才受保護。同名裝備先扣強化等級低的，等級相同就從後面扣；要指定哪一把，用 `removeByUid` 或 `removeItemAt`。同 ID 有受保護的劇情物品（在 `key_items[]` 裡，或標了 `key_item: true`）時，`addItem`、`removeItem` 丟例外；`indestructible: true` 只表示沒有耐久、不會毀損，照樣可以用掉、賣掉（和 `systems/stats/stats.schema.json` 的定義一致） |
| `removeItemAt(index, {item_id, qty = 1})` | 刪 `inventory.items` 指定位置的那一格（同名但耐久、強化不同的裝備要指定哪一把時用）。`index` 要在同一個 `patch` 回呼裡用 `w.get()` 取得。`index` 超過陣列長度或 `item_id` 不符回 `false`（防止拿舊畫面的索引刪錯）；`qty` 大於那一格的數量回 `false`，不跨格扣；歸 0 時刪掉那一格。`index` 是負數或非整數、其他參數型別錯時丟 `TypeError`。那一格是 `key_item: true`，或是沒標記也沒分類的舊資料而同 ID 有受保護的劇情物品時丟例外；明確是一般物品的那一格（`key_item: false`，或有分類但沒標記）照樣可以刪 |
| `ensureUid(index, items)`、`updateItem(uid, {durability, durability_max, enhance_level})`、`removeByUid(uid)` | 用編號處理某一把裝備，見下方「分得出是哪一把裝備」 |
| `addKeyItem({item_id, name_zh, name_en, category, …})`、`hasKeyItem(id)` | 關鍵（劇情）物品，`item_id` 必填。`hasKeyItem` 認三種：`key_items[]` 裡的、`inventory.items` 標了 `key_item: true` 的、沒有 `key_item` 也沒有 `category` 的舊資料；一般物品不算。`addKeyItem` 沒給 `category`：放在最上層的 `key_items[]`，並把過渡期的舊資料（標了 `true`，或沒標記也沒分類）搬一件過來，保留原本的名稱、備註、耐久等欄位（樓層、時間和這次給的名稱用新的）；同 ID 的一般物品留在原處。有給 `category`（`equipment`／`consumable`／`material`）：放進 `inventory.items`，帶 `key_item: true`、`qty: 1`、`from_floor`、`obtained_at_iso`，不進 `key_items[]`；有沒標記也沒分類的舊資料時，取一件升級並保留原欄位，否則另外新增一筆（舊的編號不能用，或耐久會超過上限時也是，見「分得出是哪一把裝備」），同 ID 的一般物品不動。`name_zh`、`name_en` 以外的擴充欄位只接受 `indestructible`、`durability`、`durability_max`、`enhance_level`、`crafted_by`，其他（含 `qty`、`key_item`）丟錯。已經有受保護的劇情物品就回 `false` |
| `removeKeyItem(id, {reason})` | 只給劇情腳本用，必須寫原因，會記在 `save_meta.key_item_log`；也會移除過渡期留在 `inventory.items` 的關鍵物品（標了 `key_item: true`，或沒有 `key_item` 也沒有 `category` 的舊資料；一般物品不算） |
| `equip(slot, id)` | **行為改變**：以前只寫入 id、不檢查物品；現在只接受 `inventory.items` 裡存在、`category` 為 `equipment` 的物品，符合回 `true`，否則回 `false` 且不寫入（`key_items[]` 的項目、無分類或其他分類的物品都不能裝）。`id` 為 `null`／`undefined` 表示卸下，回 `true`；`slot` 是 `main_hand`、`off_hand`、`coat_armor`、`boots`、`accessory`，不合法、`id` 型別錯仍丟 `TypeError`。回 `true` 只表示背包有同 ID 的裝備，不表示拿到劇情物品 |
| `addCrystals(kind, n)` | 結晶。`kind` 是 `healing`、`antidote`、`teleport`、`corridor`；`n` 是整數，負數是用掉。不夠扣時回 `false`、不變，否則回 `true` |
| `setPlayer(partial)` | 共用的角色欄位，只改有給的欄位。數值要是整數 |
| `addCol(delta)`、`addExp(delta)` | 在 `patch` 交易裡加減差額。`delta` 要是整數（否則丟 `TypeError`）；新值要落在 0～`Number.MAX_SAFE_INTEGER`，超出（太小或太大）回傳 `false`、欄位不變，否則寫入並回傳 `true` |
| `raiseLevel(lv)` | `lv` 要是 1～150 的整數（否則丟 `TypeError`）。只升不降：大於目前等級才寫入並回傳 `true`，小於或等於回傳 `false`。只寫等級，不動 `hp`、`hp_max`。存檔還是佔位（`save_meta.placeholder_player` 為 `true`）時，直接採用傳入的等級（可以比佔位值低），並把旗標設成 `false` |
| `mergeSkillSlots(slots)` | `slots` 要是陣列，每項是 `{skill_id, proficiency}`，`skill_id` 為非空字串、`proficiency` 為整數（否則丟 `TypeError`）。任一項熟練度不在 0～1000 就回傳 `false`、整批不寫。依 `skill_id` 和既有技能槽合併，已存在的取較大的熟練度，新的依輸入順序接在後面；同一批裡重複的 `skill_id` 也取較大值。存檔裡原本就有重複的 `skill_id` 時，這批有碰到的 ID 會把所有同 ID 項目都寫成同一個最大值，順序和擴充欄位照舊，不合併、不刪除；沒碰到的不動。**有任何改變才回傳 `true`，完全沒變回傳 `false`** |
| `save.startTemp()`（session 方法，不是 Writer） | 舊鍵讀不到時，玩家同意後開暫存存檔；見上方「暫存模式」 |
| `enterFloor({ scene, safePoint })`、`clearBoss()` | 只作用在本層。`enterFloor()` 記錄目前所在樓層，不會解鎖；只有 `clearBoss()` 會解鎖下一層。帶 `scene`、`safePoint`（字串或 null）任一個時，把 `progression.resume` 整個換成本層的位置，沒給的那個是 null；都不帶時，本層的 `resume` 保留，別層的刪掉。型別不對會丟 `TypeError`，這次 `patch` 不寫入 |
| `once(name, fn, { afterRestart })` | 把本層的舊存檔搬進來，只做一次。沒搬過就執行 `fn(w)`（同步函式）、在同一次寫入記下來，回 `'ran'`；搬過回 `'already'`；玩家全部重新開始過、本層還沒搬時回 `'restarted'`，不執行，問過玩家後帶 `afterRestart` 再呼叫，值是詢問當時的 `save_meta.restarted_at`。每次詢問都要記下當時的進度，回答時在同一筆 `patch` 內核對。同意和拒絕都要核對。該名稱已經處理過就回 `'already'`。若進度已被換掉且尚未處理，不執行回呼、不留搬移紀錄，回 `'restarted'` 重新確認。兩份從未重新開始過的備份都可能沒有 `restarted_at`，不能只比這一欄。`fn` 丟錯時整筆不寫、不留紀錄；在 `fn` 裡再呼叫 `once` 也一樣，錯誤被接住也不寫。每層的名稱各自分開。寫法見 [MIGRATION.md](MIGRATION.md)「把本層的舊存檔搬進來」 |
| `claimReward(id, fn)` | 只能領一次的獎勵（任務、寶箱、首次擊敗）。沒領過就執行 `fn()`（同步函式）發獎，在同一次寫入記進 `reward_claims`，回 `true`；領過回 `false`，不執行。`id` 長 1 到 64 字，首字為小寫英文字母或數字，後續也可用底線、句點和連字號，每層各自分開。`fn` 丟錯、或在 `fn` 裡又領另一份時，整筆不寫、不留紀錄，錯誤被接住也一樣。`addCol` 這類回 `false` 不算丟錯，要自己檢查。紀錄屬於這一份進度：匯出匯入會跟著走，`setWorld` 洗不掉，玩家全部重新開始後清掉、可以再領。每日任務、打怪這類可以重複拿的不要用。畫面要顯示領過了沒，用匯出的 `isRewardClaimed(doc, 樓層, id)`。範例見 [MIGRATION.md](MIGRATION.md)「同一份獎勵不要給兩次」 |
| `addLastAttackBonus(id)` | 記錄拿到的最後一擊獎勵（LA）ID，只增不減、自動去重；獎勵物品本身仍用 `addItem` 放進背包 |

### 角色欄位怎麼寫

- Col、經驗值請用 `addCol`、`addExp` 在 `patch` 交易裡加減差額，**不要讀出來再用 `setPlayer` 覆寫**，不然兩層各自讀到舊值再覆寫，會互相蓋掉。
- 升級也在 `patch` 裡算。先用 `addExp` 加這次實得的經驗，再依主檔最新的等級和經驗判斷是否升級。如果兩頁都先在畫面上升級，再把各自的剩餘經驗減去原本的經驗寫回去，就可能重複扣掉升級所需的經驗。

  ```js
  // 示範用門檻（正整數），請換成本層的公式。
  const need = level => level <= 27 ? 600 : 768;
  function gainExp(w, amount) {
    if (!w.addExp(amount)) throw new Error('EXP limit');
    for (;;) {
      const { level, exp } = w.get().player;
      if (level >= 150 || exp < need(level)) return; // 升級後的 HP 上限另外用 setPlayer 寫
      if (!w.addExp(-need(level))) throw new Error('EXP limit');
      w.raiseLevel(level + 1);
    }
  }
  ```

  如果門檻還取決於其他進度，請在同一筆 `patch` 裡從 `w.world()` 讀取門檻，升級後把新門檻合併寫回 `w.setWorld()`。重新開頁時也要讀回來。
- `addCol`、`addExp` 回 `false` 表示沒有寫入（加完會是負數或超過上限）。發獎時建議丟錯讓整筆取消：只略過的話，獎勵已經記成領過，數量卻沒有進去，玩家也不能再領。改用 `setPlayer` 寫成 0，會把別層賺的也一起清掉。
- `w.get()` 給的是副本，改它不會存回去。
- 等級用 `raiseLevel`（只升不降，避免被別層寫低）；技能槽用 `mergeSkillSlots`（合併，不整份替換）。
- 槽數上限由技能規則判斷（`systems/skills`），存檔只負責合併，不檢查。
- `raiseLevel` 只寫等級。`docs/shared/stats/stats-core.js` 有等級換算 HP 上限的 `hpMax(level)`，沒有經驗值換算等級的函式；經驗值換算等級由樓層或主程式自己算。HP 上限算好後用 `setPlayer` 寫。
- 新存檔的角色欄位是佔位值（該幕等級下限）。佔位期間 `raiseLevel` 會採用傳入的等級，即使比佔位值低，並清掉 `placeholder_player`。
- 玩家名稱來自 `openSave` 的 `handle`，沒給就讀 `sao_player_id`。讀取丟出例外時不擋存檔：重新開始會沿用原本的名字；沒有名字可用才先寫 `PLAYER`，並記下 `save_meta.placeholder_handle: true`，之後哪次寫入讀得到，就自動補上並拿掉記號。
- 佔位角色的更新順序：先 `raiseLevel`，再依 `w.get().player.level` 的實際等級算 HP 上限、用 `setPlayer` 寫。反過來先寫 `hp_max` 會清掉佔位旗標，比佔位值低的真實等級就會被拒。`setPlayer` 不會自動調整 `hp`，要不要跟著改由呼叫端決定。
- `setPlayer` 行為不變，仍是整欄覆寫（寫 `level` 或 `hp_max` 時一樣會清掉佔位旗標）。

### 失敗和交易結果

Writer 方法回傳 `false` 只代表那一項沒套用；`patch` 仍會提交回呼裡的其他動作並更新修訂號，外層是 `{ ok: true, value }`。要整筆取消，就在回呼裡丟錯，`patch` 回傳 `{ ok: false, status: 'rejected', reason }`，存檔不變。

```js
const r = await save.patch((w) => {
  if (!w.addCol(-price)) throw new Error('insufficient Col'); // price 是已驗證的正整數
  w.addItem(itemId, 1, { category: 'consumable' });
});
if (r.ok) showBought(); // 只有 r.ok 才顯示購買完成
```

用共用商店 `createShop` 的樓層：它的 `persist` 只支援同步保存，`save.patch` 是非同步的，不能直接接上去（會回 `async_persist_unsupported`，買不了）。這裡的買賣請照本節寫在同一個 `patch` 裡，庫存放 `floorNNN_world`。

賣出、使用也一樣，要先確認真的扣掉了，再給錢或效果：

```js
const sold = await save.patch((w) => {
  if (!w.removeItem(itemId, 1)) throw new Error('item missing');
  if (!w.addCol(price)) throw new Error('Col limit');  // 錢沒加進去，東西也不要扣
});
const used = await save.patch((w) => {
  if (!w.addCrystals('healing', -1)) throw new Error('no healing crystal');
});
if (used.ok) heal(); // 效果在存檔成功後才套用
```

**自動卸下**：`removeItem`、`removeItemAt`、`removeKeyItem` 移掉最後一件同 ID 的裝備或劇情物品，或背包裡已經沒有同 ID 的物品時，指著它的裝備欄會在同一次寫入裡設成 `null`。還有同 ID 的裝備或劇情物品時不動；`addKeyItem` 把舊資料搬進 `key_items[]` 也不動，因為玩家仍持有它（但卸下後就不能再用 `equip` 裝回）。回 `false` 或整筆被拒絕時也不動。

寫回前會再檢查一次：別層的旗標、別層的 `floorNNN_world`、最上層的鍵和關鍵物品都沒有被動到，而且最後要寫的內容（含版本、修訂號）符合 `save-schema.json` 每個已定義的欄位；看不懂的擴充欄位照樣保留。不合格就整筆放棄，原本的存檔不變，`patch` 回傳 `{ ok: false, status: 'rejected', reason }`。`patch` 的回呼必須是同步函式。參數有效時，模組的方法不丟例外：存檔資料的問題回傳結果物件，儲存裝置的問題走上面的降級流程（`openSave` 收到不合法的樓層編號或 `fallback` 仍會丟出）。

## 續玩位置

`resumePoint(doc)` 回傳 `{ floor, scene, safe_point }` 的副本；沒有 `progression.resume`、它不是存檔目前樓層的、缺欄位或型別不對，或 `doc` 是 null 時回傳 null。

`resume` 只是**建議的續玩位置**。採用前要先核對三件事，不要報錯；前兩項不符合就走自己的預設入口：

- `floor` 是本層。剛從別層過來、還沒呼叫 `enterFloor()` 時，存檔的目前樓層還是別層，讀到的是別層的位置。
- 場景名稱是本層場景表自己的鍵。用 `Object.hasOwn` 查，不要直接 `scenes[name]`，否則 `toString` 這類名稱會取到繼承來的函式。
- 安全點屬於那個場景。場景還在、安全點卻不在時，留在那個場景，`safePoint` 是 null，由樓層決定放在場景的哪裡；只記了場景、沒記安全點時也一樣。

範例不檢查那個場景或安全點現在能不能進入，樓層要自己檢查；不能進入就走預設入口。起點在載入時決定，之後別的分頁再存新的安全點，這一頁不會跟著移動。

- 場景表裡每個場景都要有 `safePoints`，沒有安全點的寫 `safePoints: {}`，否則範例會出錯。
- 下面的載入片段要接在「最小用法」的狀態檢查後面：`load()` 的 `status` 是 `ok` 或 `empty` 才往下做。已經有 `startFloor()` 時併進去，不要再開一個 session。
- 還開著不認得 `resume` 的舊版模組分頁時，那一頁存檔不會更新位置，下次可能回到前一次的安全點。
- 存檔裡如果已經有格式不同的 `progression.resume`，會被當成格式不合（`unusable`），原文保留、不會寫入。

```js
import { openSave, resumePoint } from '../../shared/aincrad-save/save.js';

// scenes 是樓層自己的場景表：{ entrance: { safePoints: {} }, camp: { safePoints: { campfire: … } } }
function pickResume(at, floor, scenes) {
  if (at?.floor !== floor || typeof at.scene !== 'string' || !Object.hasOwn(scenes, at.scene)) return { scene: 'entrance', safePoint: null };
  const known = typeof at.safe_point === 'string' && Object.hasOwn(scenes[at.scene].safePoints, at.safe_point);
  return { scene: at.scene, safePoint: known ? at.safe_point : null };
}

const FLOOR = 80;
const save = openSave({ floor: FLOOR });
const { doc } = await save.load();
// 正式交易先讀位置，再進入樓層。降級時可能沿用當頁快照。`r.ok` 為假才退回 `load()`。
const r = await save.patch((w) => { const at = resumePoint(w.get()); w.enterFloor(); return at; });
const start = pickResume(r.ok ? r.value : resumePoint(doc), FLOOR, scenes);

// 玩家抵達安全點時
await save.patch((w) => w.enterFloor({ scene: 'camp', safePoint: 'campfire' }));
```

## 背包分頁

`itemsByTab(doc)`（從 `save.js` 匯入）回傳 `equipment`、`consumable`、`material`、`uncategorized`、`key` 和 `crystals`。`key` 分頁是 `key_items[]`，加上 `inventory.items` 裡標了 `key_item: true`、但沒有 `category` 的舊物品。有 `category` 的物品留在原分頁（帶著 `key_item: true`，畫面可據此藏起販售、丟棄按鈕）。沒有 `key_item` 欄位也沒有 `category` 的舊物品放在「未分類」，模組不猜分類。同一 ID 可能分成兩筆（例如舊資料和後來 `addItem` 的一筆，或一般裝備和劇情裝備），畫面要總數請用 `count()`。結晶顯示在「消耗品」分頁。

### 可裝備的劇情物品

要能裝備的劇情物品，用 `addKeyItem` 並給 `category`。例如「劇情取得、可以裝備、不能賣也不能丟的武器」（`fNNN` 要先換成自己的樓層編號，例如 `f030`）：

```js
const id = 'item-fNNN-story-blade';
let equipped = false;
const r = await save.patch((w) => {
  w.addKeyItem({ item_id: id, name_zh: '…', category: 'equipment', indestructible: true }); // 已持有時回 false
  if (!w.hasKeyItem(id)) throw new Error(`${id} not granted`); // 先確認拿到受保護的物品；沒拿到就整筆不寫
  w.setFlag('flag_fNNN_story_blade_given', true);             // 再推進劇情
  equipped = w.equip('main_hand', id);                        // 裝備失敗另外處理，不影響發獎
});
if (r.ok && !equipped) { /* 例如舊資料放在 key_items[]，不能裝：告訴玩家物品已取得 */ }
```

不要用 `equip` 回 `true` 當作發獎成功：它只看背包有沒有同 ID 的裝備，一般裝備也算。

這種物品擋販售、丟棄、合成（`removeItem` 和對那一格的 `removeItemAt` 都會丟例外），只有 `removeKeyItem` 能在劇情裡移除。

要刪同名裝備中的某一把，在 `patch` 回呼裡用 `removeItemAt`：

```js
await save.patch((w) => {
  const i = w.get().inventory.items.findIndex((it) => it.item_id === 'blade-fNNN-iron' && it.durability === 100);
  if (i >= 0) w.removeItemAt(i, { item_id: 'blade-fNNN-iron' });
});
```

要連續刪好幾格時，每刪一次就用 `w.get()` 重新找一次 `index`。刪掉一格後，後面的格子會往前移；同 ID 的物品用舊的 `index` 可能刪到另一把，模組認不出來。

### 分得出是哪一把裝備

`inventory.items[]` 有兩個選填欄位，舊存檔沒有也照常讀寫：

| 欄位 | 內容 |
|---|---|
| `uid` | 這一把裝備的編號，1～80 字的非空白字串，同一份存檔裡不重複。由模組隨機產生，內容沒有意義，不要拆開來讀。和 `item_id` 不同：同一款劍的 `item_id` 都一樣，每一把的 `uid` 不一樣 |
| `durability_max` | 這一把目前的耐久上限，正整數。修理扣掉的上限也算在內。有它的時候，`durability` 不能超過它 |

有編號的一定是單件裝備（`qty` 是 1、`category` 是 `equipment`）。`addItem` 加入一件裝備，並帶 `durability`、`durability_max`、`enhance_level` 或自訂欄位（例如外觀）時，會自動給編號，之後不和別件疊在一起。消耗品、材料和沒有這些資料的普通裝備照舊疊加，沒有編號。劇情裝備（`addKeyItem`）不會自動給編號，要改它的耐久時先用 `ensureUid`。沒有分類的舊物品要變成劇情裝備時，如果舊的編號不能用（格式不對、重複、有好幾件），或合起來之後耐久超過上限，舊的那一件原樣留在背包，另外放一件新的。之後用 `removeKeyItem` 收走時，一次只拿走一件。

```js
const made = await save.patch((w) => w.addItem('blade-fNNN-iron', 1, { category: 'equipment', durability: 100, durability_max: 100 }));
const uid = made.value; // made.ok 是 true 才算成功

// 之後修改這一把。用 w.get() 的最新數值計算，不要用畫面上的舊數值。只找裝備：材料可能有同名的自訂欄位
const worn = await save.patch((w) => {
  const it = w.get().inventory.items.find((x) => x.category === 'equipment' && x.uid === uid);
  if (!it || !Number.isSafeInteger(it.durability)) return false; // 已經不在背包，或沒有記耐久
  return w.updateItem(uid, { durability: Math.max(0, it.durability - 1) });
}); // worn.ok 和 worn.value 都是 true 才算扣到
```

- **`updateItem(uid, {…})`**：只改 `durability`、`durability_max`、`enhance_level`，其他欄位（包括外觀和劇情標記）不動。
- **`removeByUid(uid)`**：只移除那一把，回傳移除的整筆資料。劇情裝備不能這樣移除，仍要用 `removeKeyItem`。
- **`ensureUid(index, items)`**：舊裝備沒有編號，模組讀取時不會自動補，要處理某一把時才呼叫。`items` 是玩家選取當時的整個 `inventory.items`，從 `load()` 或 `w.get()` 取得；`index` 是選的那一格在裡面的位置，畫面有分頁或排序時要換算回來。已經有編號就回原本的，但那個編號現在是別種裝備時丟錯；好幾把疊在一起時，分一把出來放在最後面。還沒有編號、背包又和選取當時不同（別的分頁移走、改過，或先補了編號）時丟錯，請重新讀取再讓玩家選。同一個 `patch` 裡要補好幾把時，第二把起改傳 `w.get().inventory.items`。沒有分類的舊資料也丟錯。
  - 沒有編號時，`ensureUid` 比對整個背包的內容。別的分頁取走一把再補上一把完全相同的，若背包內容恢復原狀，舊選取仍會操作當下該格的一把。每次仍只操作一把。
- **編號不要換給別的裝備用。** 放回原本那一把時才帶原本的 `uid`。
- **找不到或分不出是哪一把時丟錯，整筆不寫**，在回呼裡接住錯誤也一樣；`addItem` 加入裝備時出錯，以及在 `claimReward`、`once` 裡用 `addKeyItem` 發裝備出錯也是。否則先加的錢、領獎紀錄會留下來，裝備卻沒有動，也不能再領。不想讓整筆失敗，就先用 `w.get()` 查。材料和消耗品的一般參數錯誤照舊可以接住。耐久或上限檢查失敗，或用 `addItem` 對材料和消耗品傳入 `uid`，即使接住錯誤，這筆交易也不會寫入。
- **還開著舊版的分頁**：舊版只看 `durability` 和 `enhance_level` 決定能不能疊。有編號或上限、卻兩個都沒有的裝備，會在匯入或下一次存檔時補上 `enhance_level: 0`，舊版就不會把別件疊上來；沒有分類、標了 `key_item: false` 的物品也一樣。只有外觀、沒有編號的舊裝備沒有這個保護。更新後，若有只在分頁裡暫存的進度，請先匯出備份並確認能匯回。各分頁想保留的進度都存妥後，再重新整理所有舊分頁，回去領劇情裝備。舊頁仍會按舊規則合併劇情物品，若未分類、未標記的舊物品在 `uid` 欄位放了數字（例如批號），合併成裝備後，備份可能無法匯入新版。
- **寄放後放回背包**：保管 `removeByUid` 回傳的整筆資料，放回時帶原本的 `uid`。背包裡已經有同一個編號時丟錯。移除最後一把同名裝備時會卸下，放回後要重新裝備。

  ```js
  const { item_id, qty, key_item, ...rest } = kept; // kept 是 removeByUid 回傳的那一筆
  w.addItem(item_id, qty, rest);
  ```
- **換層、匯出、匯入都不改編號。** `importFile()` 和 `replace()` 換檔前會檢查檔案裡的裝備。編號重複、一個編號有好幾件，或裝備的編號格式不對時，不匯入，主檔不變，回傳 `{ ok: false, status: 'unusable', reason: 'item-uid', items, notice }`。`items` 列出位置：`{ index, item_id, name_zh, uid, problem }`，`problem` 是 `duplicate`、`quantity` 或 `invalid`；`notice` 是 `ITEM_UID_NOTICE`，可以直接顯示。只檢查檔案本身，和現在的主檔同號不算重複。`exportFile()` 遇到這種存檔照樣下載，`restorable` 是 `false`；舊版匯出時記成能匯回的，`backupStatus()` 也會重新檢查編號。
- **沒有分類的舊物品也會查**：同一個字串編號重複或有好幾件，一樣不匯入。寫明是材料、消耗品的不查。
- **主檔裡原本就有這種問題時**：照常開啟、存檔、匯出，編號和數量不改。只有那幾把不能用編號操作，也不會自動換號。用 `gearIssues(doc)` 可以查出是哪幾格。
- 裝備欄 `equipped` 目前仍只記 `item_id`，同名的兩把分不出裝的是哪一把。

**接其他共用模組時**（這些模組不用改，由接的樓層轉換）：

| 模組 | 對應 |
|---|---|
| 鍛造 `forge` | 它的 `uid`（工坊加流水號）只在那份工坊紀錄裡用。放進背包時由 `addItem` 另外給編號，樓層自己記兩個編號的對應。`base`→`item_id`、`maxDurability`→`durability_max`、`level`→`enhance_level`、`maker`→`crafted_by` |
| 屬性 `stats` | 欄位同名，但磨損和修理會算出小數，這裡只收整數。每次都進位會讓小磨損消失，要不要另外記餘額由接的樓層決定。修理後的上限照實際結果寫回。沒有上限的裝備從物品規格取得，不要拿目前的耐久當上限 |
| 商店 `shop`、寄售 `stall` | 查價格、庫存和能不能賣用 `item_id`；移除、放回哪一把用 `uid`，並保管整筆資料。兩個模組的保存回呼是同步的，不能直接接 `save.patch` |

### 不認得的欄位

外觀、客製這類模組不認得的欄位，不論放在存檔最上層、`player`、`inventory`、物品、`key_items[]` 或 `save_meta`，換層、存檔、匯出、匯入時都原樣保留。玩家全部重新開始時會建立新存檔，這些欄位不會留下，舊存檔在隔離區。

## 其他

- `openSave({ floor, readOnly: true })`：給截圖、自動測試和檢查工具用，永遠不寫入。
- 網址帶 `?dev=1`：略過解鎖檢查，整個 session 只讀不寫（開發用），`patch` 一律失敗。
- `await save.isUnlocked(n)`、`isUnlocked(doc, n)`（匯入的函式，同步）：第 n 層是否已解鎖。第 1 層永遠開放；在 `unlocked_floors` 裡，或第 n−1 層的 Boss 已經打倒，也算解鎖。要不要擋玩家進入，由各層自己決定。
- `save.onChange(cb)`：別的分頁寫入時會通知（BroadcastChannel `aincrad-save`），回傳取消函式。換層或卸載時先呼叫取消函式，再呼叫 `save.close()` 關掉模組自己開的 channel；樓層自己用 `openSave({ channel })` 傳進來的 channel，模組不會替它關。只存在記憶體的寫入不廣播。
- `openSave({ floor, onReplaced })` 預設就會比對換檔狀態，不傳 `onReplaced` 也一樣（適用於共用同一份正式 IndexedDB 主檔的新版分頁）。首次成功 `load()` 或寫入後開始比對。別的分頁成功 `replace()` 或 `importFile()` 時：
  - **有傳 `onReplaced`**：行為不變——尚未讀取新進度的分頁會收到 `onReplaced({ notice })`（`notice` 是中英文提示 `REPLACED_NOTICE`），過期的 `patch()` 整筆拒絕並回傳 `{ ok: false, status: 'rejected', reason: 'replaced', notice }`，重新 `load()` 後可恢復正式寫入。
  - **沒傳 `onReplaced`（且非唯讀 session）**：比照寫入失敗後的衝突處理，改存記憶體（`persistent: false`；`fallback: 'readonly'` 時轉為唯讀並回傳 `reason: 'replaced'`），不再寫入正式主檔、不再鏡像也不再廣播；同時呼叫一次 `onStorageIssue({ backend, reason: 'replaced', notice: REPLACED_NOTICE })`，並在瀏覽器畫面上方顯示一條共用的換檔提示條（同一頁多個 session 共用一條，提供「關閉」按鈕，重整由玩家自行操作；非瀏覽器環境與唯讀 session 不顯示）。玩家可先匯出記憶體裡的進度，重新整理或開新 session 後才恢復正式存檔。
  - 訊息能提前通知，沒有收到時也會在寫入交易或下一次正常讀取發現。重新讀取前多次換檔可合併提示。自己確認換檔成功會採用新進度。
  - 收到提示就停止操作與自動存檔，建議 `location.reload()`。若要留在頁面（有接 `onReplaced`），取消排定的舊寫入，等 `load()` 回傳 `ok` 或 `empty`，用該結果重建遊戲狀態與畫面。期間若再次換檔，重新讀取後才恢復操作。
  - `load()` 發現別頁換檔時，有接 `onReplaced` 的 session 可採用新進度並重建畫面。未接回呼的非唯讀 session 會保留舊畫面進度並降級，重讀前已排隊的舊寫入回 `replaced`。新開 session 才能正式寫入新檔。選單查詢與 `onChange` 裡的讀取也要注意。單純呼叫 `isUnlocked()` 不會重設基準。
  - 預設在一般讀寫即核對本機換檔序號，且平常一般存檔仍合併差額；從未 `load()` 過、每次新開連線直接 `patch()` 的短命寫入會以當下主檔為準，不誤擋。使用舊模組或未支援本機序號的後端，本機序號遺失、損壞或整庫重建後剛好重號，或讀取成功卻繼續傳入舊遊戲資料，都可能失去保護。`localStorageAdapter` 僅適合單一分頁。
  - 本機序號存在同一個資料庫的 `main-swap`，每次換檔在同一筆交易裡更新，不進存檔和匯出檔。自己寫的後端要支援時，`read`、`update` 的寫法見 `save.js` 的「儲存後端」。
- `openSave({ floor, adapter: localStorageAdapter() })`：改存 `localStorage['aincrad-save.main']`（例如沒有 IndexedDB 的測試環境），API 不變。不能拿舊鍵 `sao_save_state` 當主鍵。**只給單一分頁或測試用，不要用在正式樓層**：兩個分頁共用同一份主檔時，存檔可能少一筆，而且兩邊都回報成功（預設的 IndexedDB 沒有這個問題）。另外，localStorage 的多個鍵**不是** IndexedDB 那樣的原子交易。模組先寫隔離副本，主檔最後寫；隔離副本寫不進去（例如空間不足）時主檔不變、回報失敗，但可能留下一份多餘的隔離副本。

## 防重交易（`patchOnce`）

`save.patchOnce(operation, fn)` 供付費消耗或跨層提交等不可重複執行的操作使用；在同一個交易裡讀寫主檔（`main`）、換檔序號（`main-swap`）與有限的回執旁鍵（`op_dedup`）。匯出與舊鍵鏡像只取主檔，不含回執；主程式 S40 使用自己的資料庫並關閉舊鍵同步。

- **後端需求**：後端須宣告 `atomicKeys: true` 並支援原子多鍵讀寫，否則回 `{ ok: false, status: 'rejected', reason: 'operation-backend' }`。
- **操作參數**：
  - `id`：長度 1–96 字元，首字限英數（`A-Z`、`a-z`、`0-9`），後續可用英數、底線 `_`、句點 `.`、冒號 `:` 和連字號 `-`。
  - `intent`：非空字串，最多 400 個 UTF-16 碼元。
  - `expiresAt`：整數毫秒時間戳，須晚於現在且最多往後 5 分鐘。
  - `expectedSwap`（選填）：從 `load()` 取得之非負安全整數（`main-swap` 換檔序號）。若傳入，會在比對回執與執行回呼前於同一筆交易核對；序號不符或後端無法提供序號時，拒絕並回傳 `save-changed`（防止持久後端換檔沿用 `save_id` 時誤扣新存檔）。
- **回執與上限**：最多保留 **256** 筆有效回執；回呼回傳值經 `JSON.stringify(value ?? null)` 序列化後最多 **1,024** 個 UTF-16 碼元（否則回 `operation-result-invalid`）。回執依 `save_id` 區分（持久後端換檔時可能沿用 `save_id`）；已到期列不參與比對，於下一次成功寫入新回執時一併移除。若既有 `op_dedup` 內容損壞，模組會回報 `operation-ledger-invalid` 並保留原資料，不把無法辨識的紀錄當成從未執行。
- **常見結果與錯誤代碼**：
  - `duplicate: true`：同一 `save_id` 已有未到期的相同 `id`、`intent` 與 `expiresAt`，直接回傳先前保存的結果，不重跑回呼。
  - `operation-conflict`：同 `id` 但 `intent` 或 `expiresAt` 不同。
  - `operation-limit`：有效回執已達 256 筆上限。
  - `operation-expired-or-invalid`：`id`、`intent`、`expiresAt` 或 `expectedSwap` 格式／期限不合法。
  - `operation-unconfirmed`：正式交易結果不明，或正式 session 在儲存故障降級至記憶體後已無法確認回執是否與主檔同版。收到時請先重新讀取持久主檔確認，避免換一個新編號重送。從一開始就使用記憶體後端（如 `memoryAdapter()`）或暫存模式（`startTemp()`）的 session 仍可照常使用 `patchOnce`。

## 防止存檔遺失

- 第一次成功寫入後，模組會呼叫一次 `navigator.storage.persist()`。瀏覽器拒絕也照常遊玩，不會提示。
- `await save.exportJSON()`：回傳同一份內容的字串，不下載；沒有存檔或讀不到時是 `null`。
- `await save.exportFile()`：下載 `.sao.json` 備份，不會改動存檔。回傳 `{ ok, filename, bytes, restorable, reason }`，`bytes` 是實際檔案的位元組數（中文一個字 3 位元組）。**`ok` 只表示已觸發下載，能不能匯回要看 `restorable`**：讓玩家離開或關掉暫存分頁之前先檢查，是 `false` 就告訴玩家這份檔案目前匯不回來。`restorable` 表示這一版的 `importFile` 是否接受這份檔案的大小、格式和版本（不保證別的裝置有足夠空間）。不接受時照樣下載原文讓玩家救援，但 `restorable: false`，`reason` 是 `too large`（超過 5 MB）、`newer-major`（主版本較新）或 `unusable:<原因>`（壞掉、欄位不合），備份提醒也不會因此取消。正式主檔是空的、舊鍵有內容時，匯出的是舊鍵原文，結果多帶 `source: 'legacy'`；舊鍵讀不到時回 `unavailable`（`reason: 'legacy-unreadable'`）。備份提醒只針對能正常載入的進度；救援檔能否匯回看 `restorable`，壞檔或新版存檔先照 `load()` 的狀態處理。
- `save.importFile(file, { confirmed: true })`：匯入 `.sao.json`（`<input type=file>` 選到的檔案）。必須先讓玩家確認。原本的存檔會移到隔離區（`quarantine-<時間>-<流水號>-<亂數>`，同一毫秒替換兩次也不會互相蓋掉），不會刪除。壞掉的檔案、超過 5 MB 的檔案、主版本較新的存檔，或裝備編號分不出是哪一件的存檔（見「分得出是哪一把裝備」）都會被拒絕，原存檔不變。
- `save.replace(null, { confirmed: true })`：玩家明確選擇「重新開始」時使用，舊內容同樣移到隔離區。**會清掉所有樓層的進度**；只重來本層請用 `setWorld`、`clearFlag`，再用 `enterFloor({ scene: null, safePoint: null })` 清掉續玩位置；一次性獎勵的領獎紀錄要留著，寫法見 [MIGRATION.md](MIGRATION.md)。重新開始會在新存檔記下 `save_meta.restarted_at`，還沒搬過舊存檔的樓層會先問玩家才搬（見 `w.once`）。匯入和重新開始都會把 `saved_at_iso` 換成現在的時間。
- `await save.backupStatus()`：回傳 `{ rev, exported_rev, exported_at, exported_restorable, exported_reason, changed_since_export, persistent }`。`exported_restorable` 是 `true`、`false`，或 `null`（沒有匯出紀錄，或舊版紀錄沒有記錄，視為未知）。`changed_since_export` 比對的是內容本身，不只是 `rev`（匯入另一份同 `rev` 的存檔、重新開始後都會變回 `true`）；上次匯出的檔案不能匯回或未知時也算沒有備份，讓樓層在打倒 Boss、拿到關鍵物品之後決定要不要問玩家「要不要匯出一份備份？」。不要自動跳出，也不要常常問。備份提醒只針對能正常載入的進度；救援檔能否匯回看 `restorable`，壞檔或新版存檔先照 `load()` 的狀態處理。

## 層內存檔（floor-save.js）

樓層還沒改用上面的共用存檔時，用這個檔案把本層進度存在 localStorage 的一個鍵裡（`floor-NNN:save`）。它和共用存檔互不讀寫。

```js
import { createFloorSave, bufferSave } from '../../shared/aincrad-save/floor-save.js';
const file = createFloorSave({ floor: 85, prefix: 'f085.', keep: ['f085.mute'], oneTab: true, adoptOnce: true });
const store = bufferSave(await file.openSave(), { hold: () => bossFight, onProblem: (code) => notice(code) });
```

- `openSave()` 不會失敗。存檔毀損或來自較新版本時，原文不動並另留一份 `floor-NNN:save.damaged`，遊戲在記憶體裡繼續，直到玩家匯入或重新開始。
- 帶有 `prefix` 的散落舊鍵會搬進存檔，**讀回確認後就把舊鍵刪除**；第一次寫不進去，或舊鍵一時讀不到、刪不掉時，之後每次存成功都再試。`adoptOnce` 表示只在還沒有存檔時搬。
- 沒有開 `adoptOnce` 時（第 24 層），散落的舊鍵會取代存檔裡的同名項目。還沒刪掉的舊鍵，存檔會在 `taken` 記下搬過的是哪一份內容（長度加短摘要）：內容相同就只是殘留，不會蓋回來，只再試著刪除；內容不同才當成新的收進來。
- 存檔毀損或來自較新版本時，散落的舊鍵先不動；玩家匯入或重新開始以後，內容仍和開啟當時相同的舊鍵算搬過，會清掉，不會蓋回新進度；開啟以後才改過的不刪。開啟當時有舊鍵讀不到時，無法確認有沒有改過，所以先不換檔，丟出 `code: 'unread'`，請玩家重新整理再試；`adoptOnce` 的樓層不會再收舊鍵，可以匯入，讀不到的那個留在原處。重新開始時，只存在舊鍵裡的 `keep` 會先帶進新檔；要保留的讀不到時也先不換檔。
- 別層也在讀的鍵要用 `except` 排除，否則會被搬走。例如 `prefix: 'f001.'` 會帶走第 32 層也在讀的 `f001.palette.v1`，要寫 `except: ['f001.palette.v1']`。排除的鍵不搬、不刪，也不能寫進存檔。
- 舊鍵要全部讀到才會建立存檔。有一個讀不到，或存檔本身讀不到，這次遊玩就只放在記憶體，什麼都不寫，也不接受匯入與重新開始；請玩家重新整理再試。`info().lost` 會是 `unread`（舊鍵）或 `blocked`（存檔本身），這時匯出的內容可能不完整，請在畫面上說明。給玩家看的說明在 `notices.js` 的 `LOST_NOTICE`。
- 名稱不以 `prefix` 開頭時，寫入當下就丟出 `code: 'name'` 的錯誤（`bufferSave` 也會），不會等到下次開啟才被判成毀損。
- `oneTab`：別的分頁存過之後，這個分頁停止寫入，不會蓋掉較新的進度。寫入前讀不到存檔、無法比對時也不寫，原檔保留，稍後自動再試。沒有開啟時（第 24 層），最後寫入的分頁為準。
- `oneTab` 的限制：它是寫入前先比對，不是鎖。兩個分頁幾乎同時寫入時，可能都回報成功，只留下較晚的一份。匯入與重新開始是玩家的選擇，不受 `oneTab` 阻擋；請先看 `elsewhere()`：`'tab'` 是另一個分頁較新，`'unsure'` 是暫時讀不到、無法確認，兩種都要再問玩家一次；空字串才可以直接執行。
- `bufferSave` 的介面同 `getItem`／`setItem`，只有名稱錯誤才丟例外；同時變動的項目一次寫入。`hold()` 為真時（例如 Boss 戰）先不寫。離開頁面時請呼叫 `flush()`。
- `onProblem` 的代碼：`blocked` 瀏覽器不允許或存檔讀不到、`unread` 舊鍵讀不到、`full` 空間不足（會自動再試）、`damaged` 存檔毀損、`tab` 另一個分頁較新、`unsure` 暫時無法比對（會自動再試）。
- 存檔讀不到時的做法與上面的暫存模式相同：這次遊玩只放在記憶體，不寫入、不動原檔，玩家可以匯出帶走。這些情況下 `exportText()` 都包含還沒存進去的最新進度，只有 `hold()` 期間的變動不算。提示文字共用 `notices.js` 的 `TEMP_NOTICE`、`STORAGE_NOTICE`。

## 測試

在 repo 根目錄執行：

```
node --test docs/shared/aincrad-save/tests/*.test.mjs
python -m pip install -r systems/creatures/requirements.txt
python docs/shared/aincrad-save/tests/test_save_schema.py -v
```

- `tests/save.test.mjs`：模組本身的測試（Node 18+，不需安裝套件），包括審查時提出的每個重現案例。選定的寫入樣本另以第 32 層既有的 v1.0 驗證器 `docs/demos/floor-032/save-schema.js` 複驗。
- `tests/gear-uid.test.mjs`：裝備編號、耐久上限，以及不認得的欄位在換層、匯出、匯入時原樣保留。
- `tests/test_save_schema.py`：用 `jsonschema`（版本鎖在 `systems/creatures/requirements.txt`）檢查 `systems/save-schema.json`。

下面兩個是網頁：在 repo 根目錄執行 `python -m http.server 8000 --bind 127.0.0.1`，再開啟 `http://127.0.0.1:8000/docs/shared/aincrad-save/tests/idb-check.html` 或 `storage-states.html`。

- `tests/idb-check.html`：在瀏覽器裡測試 IndexedDB 後端，包括兩個 session 同時寫入、預設後端是 IndexedDB、真實交易在寫入後被中止、資料庫版本衝突時不讀舊鍵。
- `tests/storage-states.html`：四種儲存狀態（正常 IndexedDB、讀取出錯、提交中止、localStorage 額度用盡）的驗收，每種記錄這個 session 的結果、重新開啟後的主檔、舊鍵和隔離副本。只用測試專用的資料庫和鍵名，結束時清掉。
