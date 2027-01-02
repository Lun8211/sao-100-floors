# 探索紀錄（exploration）

討論：Issue #415「全塔地圖與探索」 · 存檔位置：配合 Issue #386 · 狀態：**第一版，可選用**

不含畫面的模組：記住玩家在各層知道哪些區域與道路。2D 大地圖、3D 小地圖、快捷傳送讀同一份資料，各自繪製。

## 三種紀錄分開存

| 種類 | 何時記錄 | 用途 |
| --- | --- | --- |
| `visited` 親自到訪 | 玩家走進該區域；首次進入樓層時只記主城 | 完整顯示、快捷傳送 |
| `walked` 走過的道路 | 玩家走在道路上 | 畫出已走過的路 |
| `charted` 看過地圖 | 向 NPC 購圖等 | 只顯示道路與已知地標，完整地形留給親自走過的人 |

鍵是「樓層 + 區域 ID」，不同樓層的同名區域互不影響。區域 ID 建議沿用各層 `environment.yaml` 的 `sub_zones`。紀錄只會增加。

## 接入

```js
import { createExploration } from '../../shared/exploration/exploration.js';
const map = createExploration();             // 預設 localStorage['aincrad-exploration.v1']
map.enterFloor(24, 'panareze');              // 首次只亮主城
map.walk(24, 'panareze--dawn-harbor');
map.visit(24, 'dawn-harbor');
map.chart(24, ['reed-shore']);               // NPC 購圖
map.level(24, 'reed-shore');                 // 'visited' | 'charted' | 'hidden'
map.canTravel(24, 'reed-shore');             // false：只認親自到訪
map.known(24);                               // {visited:[], walked:[], charted:[]}，給地圖繪製
const off = map.onChange(({floor, kind, ids}) => redraw());
```

| 匯出 | 說明 |
| --- | --- |
| `createExploration({storage, key, readOnly})` | `storage` 需有 `getItem`／`setItem`／`key(i)`／`length`（`localStorage` 皆有），傳 `null` 只存在記憶體；`readOnly:true` 永不寫入 |
| `.enterFloor(floor, hub)`、`.visit(floor, zone)`、`.walk(floor, route)`、`.chart(floor, zones)` | 新增紀錄，回傳是否有新的 |
| `.level(floor, zone)`、`.walked(floor, route)`、`.canTravel(floor, zone)`、`.known(floor)` | 查詢 |
| `.status`、`.warning` | `empty`／`ok`／`unusable`；無法讀寫時給玩家看的說明 |
| `.persistent` | 是否有可寫的儲存空間；`false` 代表只存在記憶體（停用儲存、傳 `null`、唯讀或紀錄損壞），重開會遺失本次新增 |
| `.unsaved`、`.saved`、`.flush()` | 尚未確認寫入的筆數（無法保存時新增的紀錄也算，不會歸零）；`saved` 即 `unsaved === 0`；`flush()` 重試保存，回傳是否全部確認寫入，無法保存時有新增就回傳 `false`。之後任何新增也會順便重試 |
| `.onChange(fn)`、`.exportJSON()` | 通知與匯出 |
| `STORAGE_KEY`、`VERSION` | `aincrad-exploration.v1`、`1` |

### 商店交付（購圖）

只有確認寫入後才算交付完成；沒存到就不扣款或可退款：

```js
map.chart(24, ['reed-shore']);
if (map.flush()) completePurchase();          // 已確認寫入
else showWarning(map.warning || '地圖未能保存，本次不收費'); // 可稍後再 flush() 重試
```

## 存在樓層自己的存檔裡

樓層已經有自己的存檔（例如 `aincrad-save/floor-save.js`）時，用 `in-save.js` 把紀錄放進去，匯出、匯入、重新開始都會帶到它，不另外佔 localStorage 的鍵：

```js
import { exploreInSave } from '../../shared/exploration/in-save.js';
const map = exploreInSave({store, key:'floor-024:explored', floor:24, hub:'panareze', zones, routes,
  old:() => 舊紀錄});                        // {visited, walked, charted} 或 null
map.visit('dawn-harbor'); map.walk('panareze--dawn-harbor'); map.chart(['reed-shore']);
map.level('reed-shore'); map.walked('panareze--dawn-harbor'); map.known();
```

- `store` 只需要 `getItem`、`setItem`；有 `setItems(entries)` 時，舊紀錄一次寫完。
- `zones`、`routes` 給本層全部的 ID，只讀這些。單筆損壞，或這個版本不認得的地點，不影響其他筆，原文留在存檔裡。
- `old()` 每次開啟都讀一次，只補不減，也不改它；還開著舊版頁面的分頁繼續寫舊紀錄時，下次開啟會補進來。用不到的筆數在 `skipped`。
- 主城一律算到過，第一次有新發現時才一起寫入。讀不到存檔（`problem` 為 `unread`）或紀錄版本較新（`newer`）時不寫入，`warning` 是給玩家看的說明。

## 存檔安全

- 分筆紀錄：每筆一個鍵 `aincrad-exploration.v1/<樓層>/<種類>/<ID>` = `'1'`，版本記在 `aincrad-exploration.v1` = `{"version":1}`。寫入只新增自己的鍵，從不讀取後改寫整份資料，兩個分頁交錯寫入不會互相覆蓋。
- 毀損、未知版本或任何一筆鍵名不合規（樓層限 `001`–`100`、種類限三種、ID 規則同上、值須為 `'1'`）：`status` 為 `unusable`，保留原值、之後所有操作都不寫入，本次進度只在記憶體。
- 批次（如 `chart(floor, [...])`）先驗證整批，任一筆不合法就丟錯，記憶體、存檔與通知都不變。
- 寫入中途失敗（如容量滿）時，記憶體與通知照常更新，未寫成功的筆留在 `unsaved`，恢復可寫後 `flush()` 或下一次新增會補寫。
- 未傳 `storage` 時才讀 `globalThis.localStorage`；瀏覽器停用儲存空間而丟錯時，改為只存在記憶體並給 `warning`。顯式傳 `null` 同樣只存在記憶體。這些情況下 `persistent` 為 `false`、新增的紀錄計入 `unsaved`、`flush()` 回傳 `false`，不會被誤判為已保存。
- 只寫自己的鍵，不碰 `sao_save_state` 與各層鍵。#386 的共用存檔定案後，可把 `exportJSON()` 的內容放進共用存檔的對應欄位，或傳入相容的 `storage` 轉接。
- 測試請傳隔離的 `storage` 或 `readOnly:true`。

## 不在範圍內

畫面、迷霧繪製、地標資料、購圖交易（Col 扣款屬 X05）、伺服器同步。地圖要顯示什麼由樓層決定。

## 測試

```
node --test docs/shared/exploration/tests/*.test.mjs
```

共 28 項，涵蓋 #415 的驗收：首次只亮主城；探索一條路再買鄰區地圖兩區都保留、迷宮深處仍隱藏；切換樓層後同名區域不會一起解鎖；快捷傳送只認親自到訪；另含強制交錯寫入、結構損壞不覆寫、批次驗證不留局部變更、唯讀模式；`in-save.js` 的舊紀錄搬移、單筆損壞、第二次開啟、空間不足與兩個分頁。

_AI 協作聲明：使用 Claude Code 協助撰寫，依第 24 層層主指示，待人工審閱。_
