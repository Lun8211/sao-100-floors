# 各層本地鍵對照表

各樓層目前存在瀏覽器裡的鍵，對應到共用存檔的哪裡；或者應該繼續留在本地。盤點基準是 upstream `db22aaea`（2026-12-25）。表裡沒有的樓層或鍵，照下面的通則做。

**這份只是對照，本 PR 沒有改任何樓層的程式。** 要不要改、什麼時候改，由各層層主決定。改的時候：

- 每層只寫自己的 `flag_fNNN_*` 和 `floorNNN_world`；共用欄位透過 writer 修改（見 [README.md](README.md)）。
- 舊鍵可以先保留，每層從自己的舊鍵搬一次。**不要用「共用存檔是空的」判斷要不要搬**：全站共用一份存檔，玩家去過別層之後就不是空的。寫法見下方「把本層的舊存檔搬進來」。
- 確認可以正常遊玩後，再由層主決定何時停用舊鍵。
- 偏好設定（語言、音量、畫質、按鍵）、單層的最佳紀錄和 sessionStorage 的暫存狀態，都留在本地，不搬進共用存檔。
- 打倒 Boss 時呼叫 `clearBoss()`，只有它會寫入 `cleared_bosses` 並解鎖下一層。
- 劇情道具（交給 NPC 之前都不能賣、丟、拿去合成的東西）要明確標成關鍵物品：不用裝備的用 `addKeyItem()` 放進 `key_items[]`；要能裝備的用 `addKeyItem({ category: 'equipment' })`，放在 `inventory.items` 並帶 `key_item: true`（`key_items[]` 裡的不能裝）；還留在 `inventory.items` 的舊資料標 `key_item: true`。`indestructible: true` 只表示沒有耐久（和 `systems/stats/stats.schema.json` 一致），不會擋販售或用掉，所以舊劇情道具如果只標了 `indestructible`，要另外補標記。一般的販售、丟棄保護只看 `key_items[]` 和 `key_item: true`；`hasKeyItem`、`addKeyItem`、`removeKeyItem` 在過渡期另外把**沒有 `key_item` 欄位、也沒有 `category`** 的同 ID 舊資料當成劇情物品候選（相容例外）。已經分類或標了 `key_item: false` 的是一般物品。所以舊劇情道具如果要補 `category`，要同時補 `key_item: true`；ID 可能和一般物品撞名的，遷移時也要先補上。
- 舊裝備沒有 `category` 就裝不上（`equip` 回 `false`）。要先依樓層自己的物品表認出是裝備，才補 `category: 'equipment'`；不能靠名稱或耐久猜，認不出來就原樣保留並提示玩家。做法見下方「舊裝備補分類」。
- 搬移前建議先讓玩家備份。正式主檔已有內容時，`exportFile()` 匯出主檔，不會再合併舊鍵。主檔空白而 `sao_save_state` 有內容時，匯出舊鍵原文，結果帶 `source: 'legacy'`。請檢查 `restorable`。兩者都沒有內容才回 `empty`。如果瀏覽器拒絕讀取共用舊鍵，請先停下來重試。本層另外保存的舊鍵不包含在匯出檔裡，請保留原文。

`floorNNN_world` 裡的欄位名稱只是建議，由層主自己決定。

## 把本層的舊存檔搬進來

用 `w.once(名稱, 函式)`：本層沒搬過才執行，並在同一次寫入記下來。兩個分頁同時開也只搬一次，`setWorld` 洗不掉紀錄。

以第 30 層的 `sao_floor030_save` 為例，換成自己的樓層、鍵名和欄位。**自己放一個檔案**，再由主程式匯入；不要貼在 `await startFloor()` 後面，那時常數還沒準備好，會搬不到。

```js
// old-save.js
const OLD_KEY = 'sao_floor030_save';
const QUEST = { steps: 7, col: 2500 };                       // 本層只能領一次的獎勵：任務走完 7 步，給 2500 Col
const int = (v) => (Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0); // 共用存檔的數值要是整數
const isFlag = (v) => ['boolean', 'string', 'number'].includes(typeof v);

// 沒有這個鍵或內容壞掉：回 null，原文留著。瀏覽器不給讀：丟錯，由 moveOldSave 接住
function readKey(key) {
  const raw = localStorage.getItem(key);
  try { return JSON.parse(raw); } catch { console.warn('舊存檔壞掉，略過', key); return null; }
}

// save.load() 回 ok 或 empty 之後呼叫，要在本層其他寫入之前。
// askPlayer 是樓層自己的確認畫面：「你重新開始過。要帶入本層以前的進度嗎？」，回傳 true 或 false
export async function moveOldSave(save, askPlayer) {
  let old;
  try { old = readKey(OLD_KEY); }                            // 有好幾個鍵的樓層，全部在這個 try 裡讀完
  catch (e) { console.warn('讀不到舊存檔，下次再試', e); return { ok: false, reason: 'old-unreadable' }; }
  if (!old) return { ok: true };

  const move = (w) => {
    if (w.world()?.quest_paid === true) w.claimReward('quest', () => {});
    const flags = w.get().world_flags ?? {}, now = w.world() ?? {}; // 搬之前玩家可能已經玩了一段：已經有的新值不要蓋掉
    for (const [k, v] of Object.entries(old.flags ?? {}))
      if (k.startsWith('flag_f030_') && isFlag(v) && (v === true || !(k in flags))) w.setFlag(k, v); // 只搬本層的旗標；混進一個別層的，整筆都不會寫入
    const oldPaid = int(old.questStep) >= QUEST.steps;       // 舊存檔領過任務獎勵
    const twice = oldPaid && !w.claimReward('quest', () => {}); // 舊存檔領過，記下來；回 false 表示新進度也領過，同一份只算一次
    const col = int(old.col - 5000 - (twice ? QUEST.col : 0)); // 5000 是本層試玩的起始金額，這裡只搬多賺的
    if (!w.addCol(col) || !w.addExp(int(old.exp))) throw new Error('Col or EXP limit');
    if (!w.addCrystals('healing', int(old.potions))) throw new Error('healing crystal limit');
    if (old.bossCleared) w.clearBoss();
    w.setWorld({
      ...now, quest_step: Math.max(now.quest_step ?? 0, int(old.questStep)), hp: now.hp ?? int(old.hp),
    });
  };
  let r = await save.patch((w) => w.once('old-save', move));
  while (r.value === 'restarted') {                          // 'ran' 這次搬了，'already' 以前搬過，都不用問
    const asked = r.doc.save_meta.restarted_at;              // 玩家回答的是這一份進度
    const snapshot = asked === undefined ? JSON.stringify(r.doc) : null; // 沒有重新開始過的存檔沒有這個時間，改記整份內容
    const yes = await askPlayer();                           // 要在 patch 外面問；不要的話用空函式記下來，之後不再問
    r = await save.patch((w) => {
      if (snapshot !== null) {
        const current = w.get();
        if (current.save_meta?.moved_old?.f030?.includes('old-save')) return 'already';
        if (JSON.stringify(current) !== snapshot) return 'restarted';
      }
      return w.once('old-save', yes ? move : () => {}, { afterRestart: asked });
    });
  }
  return r;
}
```

- **`ok` 是 `false` 就是沒有搬**，也沒有留紀錄，下次載入會再試。請告訴玩家舊進度還在，讓玩家選「重試」或「先不帶入」，不要當成沒有舊存檔直接開始玩（寫法見 README 的「最小用法」）。只有 `reason` 是 `'session'`（`?dev=1` 或唯讀）時不用提示，這種模式本來就不會搬。`ok` 是 `true` 而且有 `doc` 時，`doc` 是最新的存檔，畫面用它更新。
- **有好幾個舊鍵時**，全部放在同一個 `try` 裡讀完，才開始搬。其中一個讀取丟錯，這次就整批不搬，回 `old-unreadable`，下次再試。**不要每個鍵各自接住錯誤、當成 `null`**：其他鍵搬完後會記成「搬過」，讀不到的那一份以後不會再搬。

  ```js
  let col, bag;
  try { col = readKey('f085.col'); bag = readKey('f085.bag'); }
  catch (e) { console.warn('讀不到舊存檔，下次再試', e); return { ok: false, reason: 'old-unreadable' }; }
  if (col === null && bag === null) return { ok: true };     // 值可能是 0 或 false，不要用 !col 判斷
  ```

  內容壞掉的鍵（讀得到，但解析不了）和讀不到不同：`readKey` 回 `null`，只略過那一個，其他照搬，原文留在舊鍵裡。
- 第一次搬入共用金額前，先讓其他分頁完成存檔並關閉。第 15 層原本會用自己讀到的總額蓋掉別頁剛搬進來的 Col 和 EXP，現在已經修正；但更新前就開著的分頁還在執行舊程式，要關掉或重新整理才會換成新的。
- 一般存檔用 addCol、addExp 寫本頁的增減，避免把舊總額寫回去。placeholder_player 表示角色仍為佔位，不能證明玩家沒拿過錢。起始金額只在角色首次初始化時處理。在同一筆寫入核對最新的起始金額紀錄、Col 和 EXP，只有符合初始化條件、尚未給過且兩者都是 0 才發，發放成功就一併記下。只重來本層也要保留這筆紀錄。玩家之後花到 0 不再補發。
- 驗收兩個分頁時，讓甲先開第 15 層，乙搬入舊進度，甲再存兩次。起初空白和已有佔位角色都要驗，搬入的 Col、EXP 和領獎紀錄應保留，重試搬移回 'already'。有基準時本頁的花費只扣一次。若甲開啟時主檔空白、還沒建立基準，乙已先搬入收益，甲第一次存檔會保留搬入的金額，但這之前的花費及收入不計入。progress.test.mjs 的雙分頁測試有傳比較基準，無基準的情況要另外驗。
- **單頁 Boss 結算的驗收。** 以 `save_meta.placeholder_player === true` 判斷佔位狀態。只開一個分頁，先搬入一筆可辨認的收益，再直接進第 15 層 Boss 頁打贏。確認搬入的 Col、EXP 和領獎紀錄仍在，重試回 `'already'`。第 15 層的結算現在會保留，只有 Col 和 EXP 都是 0 時才給 2,800 Col。
- 同一次 `patch` 要搬多份資料時，把 `w.once` 依序呼叫，不要寫在另一個 `once` 的函式裡：巢狀呼叫會整筆不寫，錯誤被接住也一樣。
- 搬完後舊鍵不要刪，也不要再寫，留著當備份。位置、設定這類要留在本地的東西，另外用一個新的鍵存。
- `int()` 會把負數、小數和缺少的值變成 `0` 或整數。`-1` 有意義的步驟、要判斷有沒有歸零的 HP，請用原始的值。
- 旗標用數字 `1` 表示完成的樓層，搬的時候寫成 `true`；別層是用 `getFlag(…) === true` 讀的。
- 只重來本層時，請在同一次寫入先補記本層所有已領的舊獎勵，再清本層狀態、旗標和續玩位置。下例只示範第 30 層的 quest。共用的物品、Col、等級、通關、領獎和搬移紀錄都會留下。曾選「先不帶入」且還沒搬的進度，下次載入仍可能搬入。

  ```js
  await save.patch((w) => {
    if (w.world()?.quest_paid === true) w.claimReward('quest', () => {});
    w.setWorld({});
    for (const key of Object.keys(w.get().world_flags ?? {})) {
      if (key.startsWith('flag_f030_')) w.clearFlag(key);
    }
    w.enterFloor({ scene: null, safePoint: null });
  });
  ```

- **玩家重新開始過，就要先問。** 玩家在任何一層用 `replace(null)` 全部重新開始後，還沒搬過的樓層會得到 `'restarted'`，不會自動把舊進度搬回來。模組分不出舊鍵裡的進度是重新開始之前還是之後玩的，所以由樓層問玩家。搬過的樓層仍是 `'already'`。
- **玩家的回答只適用於當時那份進度。** 每次詢問都要記下當時的進度，回答時在同一筆 `patch` 內核對。同意和拒絕都要核對。該名稱已經處理過就回 `'already'`。若進度已被換掉且尚未處理，不執行回呼、不留搬移紀錄，回 `'restarted'` 重新確認。兩份從未重新開始過的備份都可能沒有 `restarted_at`，不能只比這一欄。範例只對缺少時間的重問補比對：普通寫入改變快照也可能多問；若兩份內容完全相同就無法辨認替換。套至其他樓層須一併替換 `f030` 和名稱。
- 匯入檔案時以檔案裡的紀錄為準：匯入「搬移前」的備份會再搬一次，匯入「搬移後」的不會。
- `once` 只給搬舊進度用。「第一次進來送禮物」這類事情請用 `w.claimReward`，否則玩家重新開始後拿不到。
- **同一份獎勵不要給兩次。** 玩家可能選了「先不帶入」，在共用存檔重做同一個任務，下次載入才搬舊存檔。範例用 `w.claimReward` 處理這件事：兩邊都領過時，扣掉重複的那一份；只有舊存檔領過時照常給。本層每一個只能領一次的獎勵（任務的 Col、EXP、物品）都用自己的名稱領，發獎和紀錄在同一次寫入，兩個分頁同時按也只發一次：

  ```js
  const r = await save.patch((w) => {
    if (w.world()?.quest_paid === true) w.claimReward('quest', () => {});
    return w.claimReward('quest', () => {
      if (!w.addCol(2500)) throw new Error('Col limit');
    });
  });
  // 先看 r.ok 和 r.persistent，再以 r.value 判斷這一份進度是否新領。
  ```

  舊版用自己的旗標記領獎時，載入後可先補記，例子是 `await save.patch((w) => { if (w.world()?.quest_paid === true) w.claimReward('quest', () => {}); });`。請換成本層的旗標。補記沒成功就先停下來，若只寫到記憶體，要提醒玩家。另一個分頁隨時可能匯回只含舊旗標的備份。每次搬移、發獎、只重來本層，或其他會覆蓋舊旗標的寫入，都要在同一個 patch 裡先看最新的舊旗標並補記，再做原本的事。更新前就開著的舊分頁仍要關掉或重新整理。

  **選項、成本和永久權益，要和獎勵放在同一個 `claimReward` 回呼裡。** 沒有發成功時，分清楚兩種情況：

  - **材料或錢不夠**：在回呼裡丟錯，整筆取消。只回傳 `false` 沒有用，已經扣掉的材料會照存，還會留下領獎紀錄。
  - **`claimReward` 本身回 `false`**：這份進度已經領過。這條分支後面的選項、旗標和權益都不要再寫，改讀主檔已經選好的那一個。只有領獎紀錄、看不出選了哪一條的舊資料，不要自己猜。

  `patch` 失敗時不要標成完成。成功後依回傳的進度更新畫面。若 `persistent` 是 `false`，請標明「只在本頁暫存」並提醒玩家先匯出。另存的永久任務日誌要等主檔成功保存後才記完成。

  補記前，先檢查加上前綴後的完整 `id`。限 1 到 64 字，首字用小寫英文字母或數字，後面還可用底線、句點和連字號。不合格的保留原資料，略過這筆補記。

  打怪這類可以重複賺的，直接相加。
- **二選一的結果不要合併。** 共用存檔裡已經選過的，整組保留新的，舊的那一組略過；直接照範例的旗標迴圈搬，兩個結局會同時成立。以第 27 層為例：

  ```js
  // 放在 move 裡、旗標迴圈前面。每一組只會有一個是 true
  const CHOICES = [
    ['flag_f027_vigil_bell_ringer_caught', 'flag_f027_vigil_bell_watch_kept'],
    ['flag_f027_letter_delivered', 'flag_f027_letter_sealed'],
  ];
  const decided = CHOICES.filter((group) => group.some((k) => flags[k] === true || flags[k] === 1)).flat();
  // 旗標迴圈的 if 多加一個條件：!decided.includes(k)
  ```

- 沒辦法判斷兩邊有沒有重複時，不要自動合併：本層在共用存檔已經有進度，就問玩家要留哪一份。選新的，用 `w.once('old-save', () => {})` 記下來，之後不再問。
- **預設值不算新進度。** 樓層常把還沒發生的事存成 `false`、`0`；舊存檔是 `true` 或比較大時要用舊的，所以範例的旗標「有一邊是 `true` 就是 `true`」、步驟取較大值。其他欄位照同樣的想法合併，不要只寫 `??`。
- **樓層原本的檢查要一起帶過來**：版本號、格式、物品數量。例如 `addItem` 的數量要是正整數，`0` 或小數的先略過；有一個不合格，整筆都不會搬，而且每次載入都一樣。
- 起始就有的東西（這裡是 5000 Col 和 3 瓶藥水）要不要搬，由層主決定。這個範例扣掉起始的 Col，所以花掉一部分的玩家會是 0；藥水則整批搬。
- HP 先留在本層的狀態裡。要寫進 `player` 時，順序是先 `raiseLevel(本層等級)`，回 `true` 才用 `setPlayer({ hp_max, hp })` 一起寫；只寫 `hp` 可能會超過上限。
- 同一種東西搬移、購買、使用都要放同一個地方。例如藥水搬進 `crystals.healing`，商店賣的和「使用藥水」扣的也要是它。

## 舊裝備補分類

`id` 要是樓層物品表裡確定是裝備的物品。移除時指著它的裝備欄會一起卸下，補完要裝回去：

```js
await save.patch((w) => {
  const inv = w.get().inventory;
  const i = inv.items.findIndex((it) => it.item_id === id && !('category' in it) && !('key_item' in it));
  if (i < 0) return;
  const { item_id, qty, ...rest } = inv.items[i];
  const slots = Object.keys(inv.equipped).filter((slot) => inv.equipped[slot] === id);
  w.removeItemAt(i, { item_id, qty });
  w.addItem(item_id, qty, { ...rest, category: 'equipment' }); // 耐久、強化等原欄位照帶
  for (const slot of slots) w.equip(slot, item_id);
});
```

- 劇情裝備不要用這段，直接呼叫 `addKeyItem({ item_id, category: 'equipment' })`：它會把沒標記也沒分類的舊資料升級並保留原欄位；舊的編號不能用，或耐久合起來超過上限時，舊的原樣留著、另外放一件。更新後，若有只在分頁裡暫存的進度，請先匯出備份並確認能匯回。各分頁想保留的進度都存妥後，再重新整理所有舊分頁，回去領劇情裝備。舊頁仍會按舊規則合併劇情物品，若未分類、未標記的舊物品在 `uid` 欄位放了數字（例如批號），合併成裝備後，備份可能無法匯入新版。
- 已經標 `key_item: true` 但沒分類的舊資料，或同 ID 另有受保護的劇情物品時，模組不提供補分類的方法（上面的 `removeItemAt` 會丟例外）。`equip` 回 `false` 就保留物品並提示玩家。

## 全站共用

| 鍵 | 用途 | 對應 |
|---|---|---|
| `sao_player_id` | 登入畫面的玩家名稱（`docs/shared/link-start-login.js`） | 模組建立新存檔時自動帶入 `player.handle`，樓層不用自己寫。登入畫面繼續用這個鍵當預設值 |
| `sao_ui_sfx` | 網站介面音效開關（`docs/app.js`） | 留在本地 |
| `sao_save_state` | 舊的共用存檔。第 15 層改用本模組後，目前沒有樓層直接讀寫 | 模組只在確認共用存檔是空的時匯入一次；之後每次成功寫入單向鏡像回這個鍵，不回讀；別的樓層直接寫過時不蓋掉。舊鍵不能匯入時保留原文。見下方「第 15 層」 |
| IndexedDB `aincrad-save` / `saves` / `main` | 本模組的共用存檔 | 不要手動清除 |
| 同一個 store 的 `last-export`、`quarantine-<時間>`、`quarantine-legacy-<時間>` | 上次匯出的紀錄；重新開始或匯入前的舊主檔、舊鍵原文 | 隔離區是給玩家找回舊資料用的，模組不會自動刪除 |
| `aincrad-save.main` | 選用的 `localStorageAdapter` 主鍵（只在樓層明確選用時存在），和 `sao_save_state` 分開 | 同上，屬於共用存檔 |
| `aincrad-hud.layout.v1` | 共用觸控 HUD 的版面偏好（第 15、16、27、31、32 手機版、47、55、56、80 層透過 `createTouchHud()` 使用；第 24、85 層要加上 `?hud=shared` 才會用） | 留在本地 |
| `avatar:p2:favs` | 共用角色模型庫（`docs/shared/avatar/library.html`）的收藏 | 留在本地 |
| `aincrad-exploration.v1`、`aincrad-quest-log.v1` | 共用探索紀錄、任務日誌模組的預設鍵，第 15 層兩個都用預設鍵，第 74 層的任務日誌也用預設鍵（紀錄依樓層分開）；第 24、85 層的任務日誌用自己的鍵 | 這兩個模組的 README 寫明目前不寫入共用存檔；之後要不要接，由模組維護者決定 |

### 舊鍵 `sao_save_state` 可能落後

兩個分頁幾乎同時存檔時，正式主檔不受影響，舊鍵 `sao_save_state` 卻可能落後。在 Chrome、Edge 各開兩個分頁實測 800 回合，其中 8 次舊鍵沒有跟上。下一次成功更新鏡像才會追上。若在這之前主檔遺失，舊鍵仍在且可讀，模組可能恢復到較早的進度，甚至回到重新開始之前。主檔仍在時不會靠舊鍵自動倒退。

- **層主要注意**：不要從舊鍵讀進度，也不要把它當成備份。要給玩家備份，請用 `exportFile()`。
- **目前的決定**：先記下風險，暫不修改。這次試過的修法會留下更多不會自動清除的隔離副本，而現在沒有樓層直接讀舊鍵。跨分頁的鎖和隔離副本的清理，等跨層試串後再另外評估。

## 第 1 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f001.journey.v1` | 偏好設定，加上 `visited[]` 和 `quest` | 偏好留在本地；`visited` → `floor001_world.visited`；`quest` → `floor001_world.quest` 或本層旗標 |
| `sao_f001_weapon` | 鐵匠選的武器（城鎮帶到 Boss 戰） | `inventory.equipped.main_hand`，物品放 `inventory.items`（`category: equipment`；劇情上不能賣、丟的用 `addKeyItem()`）。共用存檔裡已有沒分類的舊資料時先照「舊裝備補分類」處理；`equip` 回 `false` 時保留物品並提示玩家 |
| `f001.palette.v1` | 劍技按鍵配置，第 32 層也會讀 | 留在本地 |
| `f001.practice.v1` | 劍技練習最佳分數 | 留在本地 |
| `f001.return`（session） | 從 Boss 戰返回的位置 | 留在 session |

Boss 戰勝利目前沒有存下來，可以在勝利畫面呼叫 `clearBoss()`。

## 第 3 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| IndexedDB `sao100floors` / `saves` / `f003-slot1` | 本層自己的存檔：階段、鈴、武器、Col、道具、城鎮和任務 | `flag_f003_*`、四件關鍵物品和打倒 Boss，本層遊玩時已經另外寫入共用存檔；階段、城鎮、任務（`demo_f003`）→ `floor003_world`；Col 和一般道具要不要搬由層主決定。讀 IndexedDB 是非同步的，要先讀好再呼叫 `patch()` |
| 同一個資料庫的 `memorial` | 鐵人模式的陣亡名單 | 留在本地 |
| `sao100.f003.prefs`、`sao100.f003.settings` | 偏好、語言和畫質 | 留在本地 |

## 第 5 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao_f005_inventory` | 背包（中文名稱 → 數量） | `培養抑制劑` → `inventory.items`（`item-f005-mat-inhibitor`，`consumable`）；`活織圓盾` → `inventory.items`（`item-f005-livingweave-buckler`，`equipment`）；`野生菌株` 還沒有物品 ID，先放 `floor005_world`，或由層主定 ID |
| `sao_f005_collected_strains` | 採過的野生菌株 ID | `floor005_world.collected_strains` |
| `sao_f005_boss` | Boss 的 `hp`、`state`、`rewardGranted` | `state` 是 `done` → `clearBoss()`；`rewardGranted` → `flag_f005_buckler_claimed`，圓盾才不會再領一次 |
| `sao_f005_spawn_flag` | 兩個頁面之間的傳送落點，讀過就刪，60 秒內有效 | 留在本地 |
| `sao_f005_last_page`（session） | 上一個開啟的頁面 | 留在 session |

## 第 7 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f007_bag_v1` | 背包（字串陣列） | `pass_vip_beach`、`quest_sealed_ledger` → `key_items[]`；`spice_heat_resistant` → `inventory.items`（`consumable`）；`la_wyrm_reverse_scale` → `inventory.items`（`material`）並用 `addLastAttackBonus()` 記入 `progression.last_attack_bonuses` |
| `f007_life_v1` | 料理、釣魚熟練度和圖鑑 | `floor007_world.life` |
| `f007_discovery_v1` | 首次發現的紀錄 | `floor007_world.discovery` |
| `f007_explore_v1` | 觀景點情報的狀態（`revealed`／`collected`） | `floor007_world.explore` |
| `floor007-casino-v1` | 賭場：持有的獎品、已領獎、已解鎖、籌碼餘額、每日次數、搬貨勞務的領取日期（`labourDate`） | 獎品裡的裝備 → `inventory.items`（`equipment`），回復水晶 → `inventory.crystals.healing`；籌碼是賭場籌碼不是 Col，和已領、已解鎖一起放 `floor007_world.casino`（要不要換算成 Col 由層主決定）；每日次數、搬貨勞務的領取日期和牌局暫存留在本地 |
| `f007_lang`、`f007_ui_collapsed` | 語言、介面收合 | 留在本地 |

背包裡有 `la_wyrm_reverse_scale` 就表示 Boss 已打倒，遷移時可以據此補 `clearBoss()`。

## 第 10 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `floor010-save-v1` | 改版前的手動存檔：位置、HP、進度、補給、時鐘、旗標、到過的地點 | 本層已經改用本模組，不再讀這個鍵，舊進度還留在玩家的瀏覽器裡。新版任務的旗標名稱和舊的不同，要不要搬、怎麼對應由層主決定。照原本的名稱搬時：`flags` 裡的 `flag_f010_*` 已符合命名規則，直接寫入 `world_flags`，其中 `flag_f010_shortcut_exposed` 和 `flag_f010_shortcut_believed` 二選一，寫法見上方「二選一的結果不要合併」，存檔裡的 `flag`（`exposed`／`believed`）跟著選中的那個放 `floor010_world`；`over` 被打倒時也是 `true`，不能當成通關；`flag_f010_boss_cleared` → `clearBoss()`；`stage`、`supply`、`clock`、`visited` → `floor010_world`；位置、HP 等留在本地或放 `floor010_world` |
| `floor010-locale`、`floor010.ui.prefs.v1` | 語言、介面偏好 | 留在本地 |

## 第 15 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao_save_state` | 改用本模組前直接讀寫的舊鍵，含 `floor015_world` 和 `flag_f015_*` | 本層不再直接讀寫。模組確認正式主檔為空、舊資料可匯入時才匯入一次 |
| `floor-015:dev:save`（session） | 網址帶 `?dev=1` 時的試玩副本 | 留在 session，不寫共用存檔和舊鍵 |
| `f015.ui.prefs.v1`、`sao_f015_lang` | 偏好、語言 | 留在本地 |

第 15 層已經改用本模組，讀寫集中在 `progress.js`，其他樓層改接時可以參考：

- 探索由 world-data.js 的 persistState() 存檔。還沒開始寫的快照合併成最新一份。寫入前角色仍為佔位且 Col、EXP 都是 0 時，即使沒有比較基準也採用本頁數值。其他情況有基準才加減本頁差額，沒有基準就保留主檔數值。消耗品和材料在本層背包已同步（bag 為 1）且有基準時才按差額寫入。首次同步可能覆寫別層剛做的變動。旗標用 setFlag，本層狀態用 setWorld，有安全點時用 enterFloor({ scene, safePoint })。
- Boss 勝利由 `boss-settlement.js` 的 `settleBossClear()` 寫入：`clearBoss()`、`addLastAttackBonus()`、`addKeyItem()` 和兩個 `flag_f015_*`。角色仍為佔位時會設定等級和 HP，Col 和經驗值都是 0 才給 2,800 Col。重複執行不會多給獎勵。
- `?dev=1` 第一次開啟時，以唯讀方式讀入共用存檔的內容，之後只寫 session 裡的副本。

正式主檔確認為空且舊資料可用時，模組會匯入一次，之後正常存檔可更新舊鍵。已有主檔時，不自動合併舊版第 15 層另存的進度。一般鏡像會保留未併入的舊鍵內容。玩家確認重新開始或匯入檔案時，主檔和舊鍵不同會先保全舊鍵原文。例外和分頁同時寫入的限制見 [README](README.md)。

已經用到本模組的有第 3、10、15、16、27、29、43、52、68、74 層。接入範圍和寫入時機各層不同，第 29、52 層用於跨層銜接，第 16 層打倒 Boss 時寫入，第 74 層進場時寫入。單純 load() 不會更新舊鍵。儲存降級、樓層關閉鏡像或瀏覽器拒絕寫入 localStorage 時也不會更新。第 15 層實機驗證後，是否及何時將 LEGACY_MIRROR 改成 false，由站長決定。

## 第 16 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao_floor016_v2` | 現在的主程式 `main.js`：任務步驟、擊殺數、水閘、藥、是否打倒 Boss | `floor016_world` |
| `sao_floor016_prefs` | 畫質、音量等偏好 | 留在本地 |
| `sao_floor016_save` | 舊版世界 `classic.html`（`game.js`、`boss.html`）的 `{flags, quest, col}` | `flag_f016_*` → `world_flags`；`quest` → `floor016_world.quest_step`；`col` → `player.col` |

主程式打倒 Boss 時已經透過本模組寫入共用存檔：兩個 `flag_f016_*`、`clearBoss()`、最後一擊獎勵和獎勵物品。其餘進度還在 `sao_floor016_v2`。

舊版世界會在本地把 `flag_f015_cableway_reinforced`、`flag_f015_salt_convoy_canyon_route` 預設為 true（`game.js`）。模組不接受寫入別層的旗標，所以遷移時這兩個值可以改成從共用存檔讀取，沒有時再用本地預設值。

## 第 20 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao-floor020-save-v1` | 進度、稱號、最佳紀錄、偏好（2D 和 3D 共用） | `stage`、`markIdx`、`bossHits`、`title`、`titles` → `floor020_world`；`best` 和偏好留在本地 |

`titles` 不是空的就表示 Boss 已打倒。「重新開始」目前會刪除整個鍵；改用模組後，「重新開始」照上方「只重來本層時」的寫法做就好。

## 第 24 層

本層把所有鍵收進單一存檔物件：localStorage 只剩一個鍵 `floor-024:save`（`save.js`），下表的鍵名是存檔物件裡面的欄位名稱（`store.js` 的 `keys`）。舊的獨立鍵在開啟存檔時會一次搬進去；毀損的存檔會另存一份 `floor-024:save.damaged`。

| 存檔物件裡的鍵 | 內容 | 對應 |
|---|---|---|
| `floor-024:flags` | 只接受 `flag_f024_channel_open`、`flag_f024_bellback_defeated`、`flag_f024_sluice_ruler_done` | 已符合命名規則，直接寫入 `world_flags` |
| `floor-024:combat` | 戰鬥紀錄（`boss.js`、`ecology.js` 共用），含 `bellback`（是否打倒）和 `kills` | `bellback === true` 可補 `clearBoss()`；是否算本層 Boss 由層主確認；其餘留在本地或放 `floor024_world` |
| `floor-024:map`、`floor-024.bells`、`floor-024.bells.map` | 地點、路線、任務步驟、看過的地圖 | `floor024_world.map` 或 `floor024_world.quest` |
| `floor-024:stops` | 路石（共用旅行模組存的已造訪路石） | `floor024_world.stops` |
| `floor-024:story`、`floor-024:board`、`floor-024:ruler`、`floor-024:ruler-lock`、`floor-024:winter`、`floor-024:pets`、`floor-024:chests`、`floor-024:herbs`、`floor-024:mastery`、`floor-024:skills`、`floor-024:loadout`、`floor-024:fishing`、`floor-024:mining`、`floor-024:life`、`floor-024:quest-log`、`floor-024:stall` | 劇情、任務板、支線、冬季事件、寵物、寶箱、採集、熟練度、技能與配置、釣魚、採礦、生活技能、任務紀錄、攤位 | `floor024_world`；技能和配置要不要放共用存檔，由層主決定 |
| `floor-024:growth`、`floor-024:wallet` | 等級經驗、Col | `player.*`（要不要加總由層主決定） |
| `floor-024:bag`、`floor-024:gear`、`floor-024:shop` | 背包、裝備和耐久、商店 | 物品 → `inventory.items`（逐項標分類）；裝備 → `inventory.equipped`；商店留在 `floor024_world` |
| `floor-024:hero`、`floor-024:settings` | 選的角色、偏好 | 留在本地 |
| `floor-024.login`（session） | 登入開場是否播過 | 留在 session |

`sluice-lock.js` 的預設鍵 `floor-024:lock` 目前沒有接進主線，不需要處理。

第 24 層有一個轉接層（`save-adapter.js`，另有 `save-386.js`）：`store.js` 已經改從它匯入 `openSave`，開關 `SHARED` 預設是 `false`，也就是仍走本層的 `save.js`。開關打開時，它預設載入 `../../shared/aincrad-save/index.js`，但本模組的檔名是 `save.js`，所以層主在打開開關前要先把 `sharedPath` 改成 `../../shared/aincrad-save/save.js`。轉接層由層主保管，本 PR 沒有包含。

## 第 27 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `floor027-save-v1` | 改版前的手動存檔：位置、計量、旗標、分支、劇情步驟、經驗、Col、Boss HP | 本層已經改用本模組：`floor027_world` 還不存在時會讀這個鍵，把旗標、分支、劇情步驟和主要計量帶進來，經驗、Col 和玩家 HP 沒有帶入。Boss HP、結局狀態與舊 X 座標另有保留。這段沒有用 `w.once`，所以在共用存檔全部重新開始後，只要舊鍵仍可用，就可能再帶入一次。舊鍵讀取拋錯時會當成沒有舊存檔，之後存過檔就不再帶入。要改用 `w.once` 時：`flag_f027_*` 四個旗標寫入 `world_flags`（舊存檔裡是數字 `1`，要寫成 `true`），兩兩二選一，寫法見上方「二選一的結果不要合併」；`flags` 裡的 `breath`、`corridor`、`heat`、`survey` 和分支、劇情步驟 → `floor027_world`；`col`、`exp` → `player.*`（要不要加總由層主決定；要加的話，兩條支線的獎勵各只能領一次：`bellStep` 到 3 給 2800 Col、14500 EXP，`letterStep` 到 3 給 4200 Col、17500 EXP）；Boss HP 歸零 → `clearBoss()`（用原始的 `bossHp <= 0` 判斷，沒有這個值不算；`bellStep` 的 `-1` 是還沒接，照原值搬）；談判分支選定後不能改，也是選過的保留新的；位置和計量留在本地 |

## 第 28 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f028-goods-v2` | 素材、鍛造的武器、裝備、防具，以及旅店寄物箱 | 素材 → `inventory.items`（`material`）；鍛造的武器和防具 → `inventory.items`（`equipment`）；裝備 → `inventory.equipped`（沒有對應欄位的部位放 `floor028_world`）；寄物箱 → `floor028_world.stash` |
| `f028-save-v1` | 旅店休息時存的醒來位置和任務進度 | `floor028_world.quest`；任務步驟計數不搬進 `world_flags` |
| `f028-craft-v1`、`f028-stash-v1` | 舊格式，本層只在 `f028-goods-v2` 不存在時讀一次 | 遷移時以 `f028-goods-v2` 為準 |
| `f028-quality`、`f028-lang`、`f028-voice-v1` | 畫質、語言、語音 | 留在本地 |

物品 ID 可以對照 `floors/floor-028/items/`。Boss 勝利目前沒有存下來。

## 第 30 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao_floor030_save` | `{col, exp, potions, questStep, flags, hp, bossCleared}` | `flag_f030_*` → `world_flags`；`questStep` → `floor030_world.quest_step`；`bossCleared` → `clearBoss()`；`col`、`exp` → `addCol()`、`addExp()`；`hp` → `floor030_world.hp`；`potions` → `inventory.crystals.healing`（或 `inventory.items` 的 `consumable`，二選一，購買和使用要一致） |

完整寫法見上方「把本層的舊存檔搬進來」。

- `flags` 裡也會有第 29 層的 `flag_f029_unfinished_route_to_f030`。別層的旗標不能寫，搬的時候略過，要用時從共用存檔讀。
- `hp` 可能是小數（藥水回復上限的 35%），先取整數。
- 本地的預設 Col 是 5000。連它一起加到共用存檔，玩家會多拿 5000 Col，要不要扣掉由層主決定。

## 第 32 層

本層刻意把試玩存檔獨立放在自己的 IndexedDB（`vale032.market` / `slots` / `trial`），不寫回正式角色，也已經自己處理舊鍵 `vale032.market.v1` 的匯入。建議維持獨立，不搬進共用存檔。如果之後想在共用存檔留下逛過市集的紀錄，可以只寫 `flag_f032_market_*` 旗標。`vale032.market.reload`（session）留在 session。手機版另外用 `m11.032.<版本>.walk`（以及 `.previous`、`.legacy`、`.ink`）存位置和足跡，`f032.input.v1` 存觸控模式，都留在本地。

## 第 34 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao-floor034-save` | 單一存檔：位置、HP、武器、目標階段、背包（含 Col 和素材）、鍛造、生態、旗標、畫質和音效 | `flag_f034_*` → `world_flags`；素材 → `inventory.items`（`material`）；`inventory.col` → `player.col`（起始就有 5000 Col 和幾種素材，要不要搬由層主決定）；目標階段、鍛造、生態 → `floor034_world`；位置、畫質和音效留在本地 |

本層載入時會刪掉其他 `sao-floor034-` 開頭的鍵，備份不要用這個開頭命名。

## 第 40 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `aincrad.f040.hunt.v1` | 狩獵試玩的等級（從 56 起算）、經驗、Col、擊殺數、屬性 | `floor040_world`；Col 視設計決定要不要加到 `player.col` |
| `aincrad.f040.training.1` | Boss 練習最佳時間 | 留在本地 |

狩獵的等級從 56 開始。直接寫進 `player.level` 會讓新玩家一下跳到 56 級，所以建議留在 `floor040_world`，除非層主想讓本層調整角色等級。

## 第 41 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `floor041.mio.v1` | 謎題塔的機關狀態和是否通關 | 機關狀態 → `floor041_world.mio`；`cleared` → `flag_f041_*`（名稱由層主定） |

## 第 47 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao_f47_v2_save` | 收集、機關開關、旅店存檔點 | `floor047_world` |
| `sao_f47_v2_save_boss` | `{clears, deaths, best}` | 留在本地；`clears > 0` 可補 `clearBoss()` |
| `sao_f47_v2_save_audio` | 語音、音量 | 留在本地 |
| `sao47-expansion-v1`、`sao47-boss`、`sao-audio-047` | 本層自己處理的舊鍵（只讀） | 不需要處理 |
| `sao-sky-clock`（session） | 天空時鐘，第 47、55、56 層共用 | 留在 session |

第 47、55、56 層另外透過共用觸控 HUD 使用 `aincrad-hud.layout.v1`，留在本地。

## 第 49 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f049_save` | 場景、燈、進度、`flag_f049_*`、任務 | 旗標已符合命名規則，直接寫入 `world_flags`；其餘 → `floor049_world` |
| `f049_lang` | 語言 | 留在本地 |

「重新開始」目前會刪除整個鍵；改用模組後，「重新開始」照上方「只重來本層時」的寫法做就好。Boss 勝利目前沒有存下來。

## 第 55 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao055-expansion-v1` | 收集、魚類圖鑑、補給日期 | `floor055_world` |
| `sao055-boss-ironlord` | `{clears, best, la}` | 留在本地；`clears > 0` 可補 `clearBoss()`；只有 `la === true` 而且這層已確定穩定的獎勵字串 ID 時，才呼叫 `addLastAttackBonus(獎勵ID)`；`false`、沒有這個欄位或 ID 還沒定時，略過獎勵，照樣可以補通關。不要傳布林值，也不要把它轉成字串 |
| `sao-audio-055` | 語音、音量 | 留在本地 |

## 第 56 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao56-expansion-v1` | Col、背包、護送與線索進度、收集 | `coins` → `player.col`；`inventory` → `inventory.items`（逐項標分類）；進度 → `flag_f056_*` 或 `floor056_world`；收集 → `floor056_world` |
| `sao56-boss-record` | `{clears, deaths, bestTime, la, lastClear}` | 留在本地；`clears > 0` 可補 `clearBoss()`；只有 `la === true` 而且這層已確定穩定的獎勵字串 ID 時，才呼叫 `addLastAttackBonus(獎勵ID)`；`false`、沒有這個欄位或 ID 還沒定時，略過獎勵，照樣可以補通關。不要傳布林值，也不要把它轉成字串 |
| `sao-audio-056` | 語音、音量 | 留在本地 |

## 第 60 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `demo060.v04.story`、`demo060.v04.town` | 多位旅人輪流遊玩的城鎮模擬 | `floor060_world.story`、`floor060_world.town`；旅人各自的錢和木材也留在這裡，不對應到單一的 `player` |
| `demo060.v04.{story,town}.intro.{旅人}` | 是否看過開場 | `floor060_world` 或留在本地 |
| `demo060.v04.settings` | 偏好 | 留在本地 |
| `demo060.v04.mode` 等 session 鍵 | 模式、目前旅人、路線、鏡頭 | 留在 session |

## 第 61 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao61boot` | 上次載入走到哪一步，沒走完時改用省記憶體的畫法 | 留在本地 |

目前沒有存遊玩進度。

## 第 68 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `dolvarren-068-v06` | 這一輪的進度：機關、到過的地點、背包、鍛造、商店、目前的營火 | 機關和劇情的 `f068_*` 已經寫成 `flag_f068_*`（鍵名裡的大寫字母改成底線加小寫）；背包、鍛造、商店和營火留在本地 |
| `dolvarren-068-prefs`、`dolvarren-068-lang` | 偏好、語言 | 留在本地 |

另外透過共用任務日誌和探索紀錄使用 `aincrad-quest-log.v1`、`aincrad-exploration.v1`，留在本地。網址帶 `?dev=1` 時改用 `dolvarren-068-v06-dev`，不寫共用存檔。

本層在營火休息、推進機關或劇情、打倒 Boss 時寫入共用存檔，載入時用共用旗標補回本地進度。擊破 Boss 時在同一筆寫入呼叫 clearBoss()，首次記下最後一擊獎勵時加入一枚空白銘牌。若共用存檔未成功保存，但本機存下了待補寫的通關紀錄，下次進入會重試。「從頭開始」只重設本機這一輪，共用旗標和通關紀錄仍保留，這輪不再用它們補回本地進度。

## 第 73 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `sao_f073_llm_config_v1` | NPC 對話用的語言模型設定，含玩家自己輸入的 API 金鑰 | 留在本地，**不要搬**。共用存檔可以匯出成檔案，金鑰會跟著流出去 |

## 第 74 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| IndexedDB `aincrad-save` | 等級、經驗值、Col、物品、旗標、任務選擇 | 已經改用本模組（`world/src/progress.mjs`），一進場就寫入，可以當改接的範例 |
| `aincrad-quest-log.v1` | 任務日誌（共用模組的預設鍵；`?dev=1` 時不寫入） | 留在本地，見上方「全站共用」 |
| `floor-074-world.pins.v1` | 玩家放在地圖上的標記 | 留在本地 |
| `floor-074-world.prefs`、`floor-074-world.login`（session） | 偏好、登入畫面是否播過 | 留在 session |

## 第 76 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f076-map-lite-save-v1` | 對話、遺物等進度、風晶收集、是否鍛造武器、Boss 是否打倒 | 進度目前用 camelCase 鍵名，放 `floor076_world`（要讓其他樓層讀到的再取 `flag_f076_*` 名稱）；風晶收集 → `floor076_world`；鍛造的武器 → `inventory.items`（`equipment`）或 `floor076_world`；`bossDown` → `clearBoss()` |

## 第 84 層

本層把一份符合 save-schema 格式的存檔放在自己的 IndexedDB（`sao-floor-084` / `slots` / `active`），每次存檔都整份重寫。如果之後改用共用存檔：

- 等級目前固定寫 105 或 108；改用共用存檔時，要不要用 `setPlayer` 更新角色等級，可以由層主視設計決定。
- `world_flags` 目前用的是 `f084_*` 鍵名（共用存檔的旗標命名是 `flag_fNNN_*`，模組寫入時會檢查；既有鍵名的存檔照樣合格）；數值類的紀錄可以放進 `floor084_world`。
- Boss 勝利可以呼叫 `clearBoss()`；`heals` → `inventory.crystals.healing`；劍 → `inventory.items`（`equipment`，含 `enhance_level`）。

## 第 85 層

本層都放在 localStorage，損壞的值回到預設。格式各不相同：`f085.quest` 是物件，有版本號 `v`；`f085.bag`、`f085.tools` 是沒有版本號的物件；`f085.col` 是一個數字，`0` 是合法的餘額；`f085.mute` 是 `1` 或 `0`。清掉下列鍵就能從頭玩（見該層 README）。

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f085.quest` | 主線進度、`flags`、圖鑑解鎖 | `flag_f085_*` 已符合命名規則，直接寫入 `world_flags`；`flag_f085_trihead_defeated` 打倒本層 Boss → `clearBoss()`；其餘進度和圖鑑 → `floor085_world` |
| `f085.sidequests` | 支線任務日誌（共用任務日誌模組，自訂鍵） | `floor085_world.sidequests` |
| `f085.bag` | 背包（物品 ID → 數量） | `inventory.items`（逐項標分類） |
| `f085.col` | Col 錢包（起始 1620） | `player.col`（起始金額要不要加到共用存檔，由層主決定） |
| `f085.shop` | 商販庫存與當日收購額 | `floor085_world.shop` |
| `f085.tutorialLock` | 教學期間不能賣的物品 | `floor085_world`，或留在本地（由層主確認） |
| `f085.tools` | 採集工具的耐久 | `floor085_world.tools`，或 `inventory.items` 的耐久欄位（由層主確認） |
| `f085.discovered` | 已發現的傳送節點 | `floor085_world.discovered` |
| `f085.bossReturnSeen` | 是否看過 Boss 戰後返回的台詞 | 留在本地 |
| `f085.mute` | 靜音 | 留在本地 |

## 第 87 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `floor-087:settings` | 語言、畫質、視角、音量等設定 | 留在本地 |
| `floor-087:login`（session） | 這個分頁播過登入畫面 | 留在 session |

目前沒有存遊玩進度。

## 第 90 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f090.celestial.prefs.v1` | 畫質、雷達、靜音、特效和環境音量等偏好 | 留在本地 |
| `f090.ambient.life.v1` | 城鎮環境生物的開關（`0`／`1`） | 留在本地 |
| `sao.linkstart.playerId` | `main.js` 讀來顯示玩家名稱 | 共用登入畫面寫入的是 `sao_player_id`，目前沒有程式寫入這個鍵，所以讀不到；改成讀 `sao_player_id` 或共用存檔的 `player.handle`，由層主確認 |

本層目前沒有進度、道具或 Boss 紀錄可以搬。

## 第 93 層

| 鍵 | 內容 | 對應 |
|---|---|---|
| `f093.demo.prefs.v1` | 畫面密度等偏好 | 留在本地 |
| `f093.proto.mobile.hand`、`f093.proto.mobile.known` | 手機操作的左右手、是否看過操作提示 | 留在本地 |

目前沒有存遊玩進度。

## 沒有使用本地鍵的樓層

第 8、11、45、58、59 層，只透過登入畫面讀取 `sao_player_id`。第 43、46 層目前沒有本地存檔。第 31、80 層除了登入畫面，只有共用觸控 HUD 的版面偏好。

## 有 Boss、可以呼叫 `clearBoss()` 的樓層

| 樓層 | 目前有沒有存「已打倒」 |
|---|---|
| 1、28、46、49 | 沒有 |
| 5 | 有，`sao_f005_boss` 的 `state` 是 `done` |
| 7 | 從背包裡的最後一擊獎勵推得出來 |
| 3、27 | 有，已經呼叫 `clearBoss()` |
| 10 | 有，`flag_f010_boss_ichimonji_defeated`。`save.js` 在 `flag_f010_boss_cleared` 是 `true` 時才呼叫 `clearBoss()`，目前打倒 Boss 時不會設定這個旗標 |
| 30、76、84 | 有，存在本層自己的存檔 |
| 85 | 有，`flag_f085_trihead_defeated` |
| 90 | 目前沒有 Boss 紀錄，由層主確認 |
| 15 | 有，已經呼叫 `clearBoss()` |
| 16 | 有，`sao_floor016_v2` 的 `cleared`；打倒時也已呼叫 `clearBoss()` |
| 20 | 從稱號推得出來 |
| 24 | 戰鬥紀錄的 `bellback` 和旗標 `flag_f024_bellback_defeated`，是否算本層 Boss 由層主確認 |
| 68 | 有，`flag_f068_mourner_defeated`，已經呼叫 `clearBoss()` |
| 40 | 只有最佳時間 |
| 47、55、56 | 從紀錄的 `clears` 推得出來 |
| 60 | 劇情階段裡有，選用 |
