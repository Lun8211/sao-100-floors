# 第 24 層可替換的系統

介面、技能、背包、生命值、本機存檔都各由一個「提供者」負責。用哪一個，只寫在 `docs/demos/floor-024/systems.js`。`main.js` 與 `fight.js` 不直接匯入任何提供者。

要換掉一個系統：寫一個提供者檔案，改 `systems.js` 的那一行，跑 `node scripts/test_floor_024_systems.mjs`。

## 誰在做、我們的狀態、怎麼換

認領狀況查於 2026-12-17。

| 系統 | 認領者 | 連結 | 我們的狀態 | 怎麼換 | 玩家資料 |
|---|---|---|---|---|---|
| 介面 `hud` | 觸控：jeffery0103。桌面按鍵與動作代號：CyberNovaPixelPulse | [#355](https://github.com/waterdolphinkiller/sao-100-floors/issues/355)，第一版已合併 [#421](https://github.com/waterdolphinkiller/sao-100-floors/pull/421)。[RFC-0004](../../rfcs/0004-unified-desktop-input.md) 仍是草案 | 預設用自己的。共用版已接好，網址加 `?hud=shared` 就能試 | `systems.js` 的 `hud`，把預設的 `createHud` 改成 `createSharedHud` | 不受影響。共用版另存按鍵位置 `aincrad-hud.layout.v1`，各層共用 |
| 技能 `skills` | 沒有人認領共用技能系統。只有[技能文件格式](../../systems/skills/README.md)與存檔格式的 `skill_slots` | 無 | 用自己的 | `systems.js` 的 `skills` | `floor-024:skills`、`floor-024:loadout` 由技能提供者讀寫。新的提供者要自己決定讀不讀舊紀錄，舊鍵不刪 |
| 背包 `bag` | jeffery0103 | [#386](https://github.com/waterdolphinkiller/sao-100-floors/issues/386)，公開討論到 2026-12-19 22:40，尚未實作 | 沒有背包。提供者是空的，不能寫入 | `systems.js` 的 `bag` | 目前沒有任何背包資料 |
| 本機存檔 `store` | jeffery0103 | 同 #386，未來是 `docs/shared/aincrad-save/save.js` | 用 `localStorage`，所有鍵名列在 `store.js` | 只改 `store.js` | 鍵名與格式都沒變。搬進共用存檔時，先讀新的，沒有才讀舊鍵，舊鍵不刪 |
| 生命值 `vitals`，角色數值、體力 | jeffery0103 | [#315](https://github.com/waterdolphinkiller/sao-100-floors/issues/315)，討論中，尚未實作 | 生命值暫用自己的 `vitals.js`，只有 `?foes=` 試打場會扣血。沒有體力 | `systems.js` 的 `vitals` | 不存檔，重新載入就是滿的 |

系統選單 `docs/shared/aincrad-ui` 已經是共用的，本層還沒接。

### 已改用的共用模組

- 異常與增益狀態：`status.js` 只留本層的狀態表（中毒、出血、緩速、暈眩、麻痺，藥水增益與怪物觸發機率），計時與觸發交給 `docs/shared/status`（S26）。玩家看到的行為不變；狀態本來就不存檔，舊存檔不受影響。
- 租攤寄售：`stall-desk.js` 接 `docs/shared/stall`（S31），由繫舟雜貨店的店員代管，在雜貨店選單選「寄售攤位」。租一次 3 小時遊玩時間、150 Col，最多擺 4 種素材，店員每 10 分鐘有 25% 機會以基準價賣出一件（商店收購只給一半，但當場付清，而且每店每天 600 Col 上限不變）。只算遊玩時間，關掉遊戲不會賣；到期沒賣完的放進櫃台保管箱。紀錄存在 `floor-024:stall`。數值是暫定，由層主決定。
- 下載：`files.js` 接 `docs/shared/steady-load`（S51），所有 glb 都從這裡下載。
  - `must`：遊戲不能沒有的檔案（主城、漁港、道具、主角、武器、店面、兩位主線人物、轉移門、地圖資料）。自動再試一次，還是不行就用 `load-panel.js` 的面板問玩家，只重抓失敗的。
  - `spare`：裝飾與替身（冬夜、聖誕、廣場衛兵、任務板、小道具、星圖、音效）。只試一次，8 秒沒有資料就放棄，遊戲照常開始。
  - 其他檔案在走近時才下載。失敗後用 `later` 隔 30 秒再試，不會每幀重抓。
  - 沉沒舊城、蘆葦淺灘、霧隱群島與閘室的地面在自己的檔案裡。玩家走進去而檔案不在時，`place-guard.js` 暫停遊戲，說明情況，可以「再試一次」或「回到帕納雷澤」。
  - 新增會在開場等待的檔案時，用 `must` 或 `spare`，不要直接用 `loadAsync`。

## 約定

每個約定都有測試，在 `scripts/test_floor_024_systems.mjs`。新的提供者加進測試的清單就會一起檢查。

### 介面 `hud`

`systems.hud(名稱)` 回傳建立函式。`main.js` 用 `await 建立函式(canvas)` 取得下面這些。可以是非同步。

| 函式 | 輸入 | 輸出 | 誰在什麼時候呼叫 |
|---|---|---|---|
| `connect(actions)` | `dispatch(事件)` 與 `reset(原因)` | 無 | `main.js`，場景準備好時一次 |
| `render(狀態)` | 見下 | 無 | `main.js`，每幀一次，以及動作被接受後 |
| `tick(dt)` | 秒 | 無 | `main.js`，每幀一次 |
| `setMinimap(畫布)`、`setMap(畫布)` | 畫好的畫布 | 無 | `main.js`，載入時各一次 |
| `stage()` | 無 | `{x, y, share}`，技能書沒蓋住的畫面中心（−1 到 1）與高度比例 | `main.js`，技能書開著時每幀 |

介面送出的事件是 `{id, phase}`，代號用 RFC-0004，`phase` 不寫就是 `fire`。回答是 `accepted`、`rejected` 或 `unsupported`。面板打開、視窗失焦時要放開所有按住的輸入。

`render` 的狀態：`party`、`place`、`board`、`crossing`、`objective`、`warning`、`message`、`status`、`ready`、`prompt {target, label}`、`fold`（戰鬥中是 `field` 或 `chief`，平常 null）、`boardShort`（手機用的短天氣）、`dialog`、`canReset`、`sound`、`combat`（技能、連擊、數字、招式名）、`book`、`mapOpen`、`mapNote`、`travel`、`minimap`，以及預留的 `hp {now, max}`。本層還沒有生命值，所以 `hp` 目前不會出現，共用版的血條也就不顯示。

三個提供者：

| 名稱 | 檔案 | 用法 |
|---|---|---|
| 自己的 | `hud.js` 的 `createHud` | 預設，桌面與觸控 |
| 沒有介面 | `hud.js` 的 `createBareHud` | `?hud=off` |
| 共用的 | `hud-shared.js` | `?hud=shared`。檔案缺少時改用自己的，並在左上寫「共用介面沒有載入」 |

地圖、技能書、對話、連擊數字與說明文字由 `hud.js` 的 `createPages` 畫，前後兩種介面都用它。

### 技能 `skills`

`systems.skills({heroes, store})` 回傳 `rules(主角)` 與 `book(since)`。

`rules(主角)` 每位主角一份，同一位每次拿到同一份。`fight.js` 只認得這些：

| 函式 | 輸入 | 輸出 | 誰在什麼時候呼叫 |
|---|---|---|---|
| `kit` | 無 | 目前的招式，順序是突進、主力、格擋、大招。可以少，不能換順序 | 舉起格擋時 |
| `ask(i)` | 第幾格 | 不能用的原因，可以就是空字串 | 玩家按技能時 |
| `take()` | 無 | 輪到的招式，沒有就是 `null`。拿走就算用掉，開始冷卻 | 主角有空時每步 |
| `forget()` | 無 | 無 | 閃避或被打中，放棄等著的招式 |
| `raise()`、`release()`、`lower()`、`guard` | 無 | `raise()` 回答是否剛舉起，`guard` 沒舉起時是 `null` | 格擋的開始與結束 |
| `meet(角度)` | 攻擊離正面幾度 | `{kind, factor}`，`kind` 是 `hit`、`guard` 或 `parry` | 被打到時 |
| `gain(量)`、`energy` | 能量 | 無 | 打中、彈刀時 |
| `step()` | 無 | 格擋是否剛放下 | 每 1/60 秒 |
| `view()` | 無 | 每格 `{slot, name, locked, left, seconds, full}`。`locked` 表示還沒學會 | 畫面更新時 |

`book(since)` 是技能書的狀態，`since()` 是距離上次打中或被打中的步數。`main.js` 用 `open`、`toggle`、`close`、`slot`、`pick`、`again`、`equip`、`demo`、`view`。換招就是 `equip(主角)`，換好立刻在戰鬥中生效。沒有技能書的提供者，`open` 一直是 `false`，`view()` 與 `demo()` 回傳 `null`。

招式的動作、傷害和特效仍在本層的 `combat-data.js` 與 `fight.js`。換掉的是規則，不是動作。新提供者的招式必須是 `heroes[主角].skills` 裡的項目。

### 背包 `bag`

分區依 #386：`equipment` 裝備、`consumable` 消耗品、`material` 素材、`key` 關鍵物品。

| 函式 | 輸入 | 輸出 | 誰在什麼時候呼叫 |
|---|---|---|---|
| `items(分區)` | 上面四個之一 | 物品清單 | 還沒有人呼叫 |
| `add(物品)`、`remove(item_id, 數量)` | 物品欄位照 #386 | 有沒有成功 | 還沒有人呼叫 |
| `hasKeyItem(item_id)` | 代號 | 有沒有 | 還沒有人呼叫 |
| `subscribe(函式)` | 內容改變時要呼叫的函式 | 取消用的函式 | 還沒有人呼叫 |
| `open()`，可以不提供 | 無 | 不能開就回 `false` | 玩家按 B（RFC-0004 的 `ui.inventory`） |

目前的提供者沒有 `open`，所以按 B 沒有任何反應。背包畫面由共用介面負責，本層不做。接上時還要決定開著背包時本層要不要暫停。

### 生命值 `vitals`

兩位主角共用一份，所以切換主角不會補血。

| 函式 | 輸入 | 輸出 | 誰在什麼時候呼叫 |
|---|---|---|---|
| `now`、`max` | 無 | 整數，0 到上限 | `fight.js` 判斷倒下，`main.js` 交給介面的 `hp` |
| `hurt(數值)` | 這次扣多少，格擋已經算進去 | 無 | 被打中時。扣到 0 為止 |
| `step(戰鬥中)` | 有沒有怪物在追 | 無 | 每步 1/60 秒一次。回復規則由提供者自己決定 |
| `restore()` | 無 | 無 | 倒下後在路石醒來時補滿 |

介面收到 `hp:{now,max}` 才顯示血條，共用介面也是同一個欄位。

### 本機存檔 `store`

`await systems.store()` 一定成功。取得的 `getItem(鍵)`、`setItem(鍵, 值)` 和 `localStorage` 一樣，讀寫不了就丟出錯誤。各模組接住錯誤後照常玩，需要時提示「未保存」。

| 鍵 | 內容 | 使用者 |
|---|---|---|
| `floor-024.bells`、`floor-024.bells.map` | 調查進度、路線圖 | `quest.js` |
| `floor-024:hero` | 上次的主角 | `heroes.js` |
| `floor-024:map` | 走過的地點與路線 | `map-state.js` |
| `floor-024:skills` | 學會的技能 | `learned.js` |
| `floor-024:loadout` | 每格裝的招式 | `loadout.js` |

#386 的共用存檔是非同步的。接上時在開啟階段先整份讀好，之後 `getItem` 從記憶體回答，`setItem` 在背景寫入。這樣其他檔案不用改，但背景寫入失敗時，玩家不會馬上看到「未保存」。

## 共用介面不合的地方

| 共用版的做法 | 本層需要 | 現在怎麼處理 |
|---|---|---|
| 技能鍵 2 顆 | 4 招 | 主力與大招用兩顆鍵。格擋在輪盤上方，突進在輪盤右方 |
| 輪盤放開才送一次，不能按住 | 按住格擋，看準時機彈刀 | 選了格擋就舉 1 秒再放下。要多一次滑動，彈刀比較難 |
| 技能鍵不顯示冷卻與能量 | 秒數、百分比、未學 | 寫在按鍵下方的小字 |
| 搖桿只送八個方向，不送推多遠 | 輕推走路、推到底跑步 | 一律走路，按住閃避鍵才跑。戰鬥中按住沒有作用 |
| 小地圖不能點，沒有地圖、技能書的按鈕 | 開地圖與技能書 | 放在輪盤左方與下方，平常也能用 |
| 選單鍵送 `ui.back`，沒有面板時應開主選單 | 本層沒有主選單 | 沒有面板時按了不動作 |
| 有跳躍鍵，也一直顯示 FPS 與延遲 | 本層不能跳，也不需要讀數 | 用本層的樣式藏起來。這依賴共用版的類別名稱 `.th-jump`、`.th-stats`，名稱改了只會重新出現 |
| 滑鼠也當成手指，左半邊是搖桿 | 桌面左鍵攻擊、拖曳轉視角 | 用滑鼠的電腦上關掉它的觸控區，鍵盤與滑鼠沿用本層的 |
| 沒有音效鍵、任務文字、連擊數字、對話 | 都需要 | 由 `createPages` 繼續畫 |
| 互動提示貼在角色旁邊，要每幀告訴它位置 | 沒有提供 | 用它的預設，貼在畫面中央。主角本來就在中央附近 |

前六項適合向 #355 反映，尤其是可以按住的第三顆鍵，以及搖桿的力道。
