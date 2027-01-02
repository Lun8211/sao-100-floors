---
ai_assisted: true
human_reviewed: false
---
# 共用介面風格（ui-skin）

替介面換外觀的模組，有兩款，玩家可以隨時切換：

| 代號 | 名稱 | 樣子 |
| --- | --- | --- |
| `white` | 白色浮列 | 場景上只留淡淡的影子和白字；要按、要讀的東西是不透明的白色橫條，深灰字。 |
| `holo` | 全息投影 | 淺色半透明玻璃、深色字、細邊、切角；選取的東西是主色調成的深色底配白字。寬螢幕上左右兩側輕微側傾。 |

左邊是 `white`，右邊是 `holo`（第 15 層實際畫面）：

![探索與首領戰](preview/play.jpg)

![選單](preview/menu.jpg)

![手機直式](preview/phone.jpg)

樓層只帶自己的主色。每層有自己的切換開關，選擇也分開記住：在一層換了，其他樓層不會跟著變。來源：第 15 層。

## 和其他共用模組的分工

本模組只管外觀，不建立選單，也不處理按鍵、血量或存檔。

| 模組 | 接上之後 |
| --- | --- |
| [aincrad-ui](../aincrad-ui/README.md)（S02 選單） | 選單、設定頁、`.row` 換外觀。`menu.css` 會先停用，`dispose()` 或載入失敗時恢復。 |
| [status-hud](../status-hud/README.md)（S36） | `status-hud.js` 與 `boss-bar.js` 的部分換字型與顏色，位置不變。`frame.js` 的外框與觸控鍵、`menu-frame.js` 由 S36 自己的 `frame-skin.css` 換色，`frame.css` 會載入它。外框是自己寫的樓層（例如第 24 層）要另外接上，做法見 S36 的說明。 |
| [aincrad-hud](../aincrad-hud/README.md)（S08 觸控） | 換搖桿與按鈕的外觀，位置與編輯版面不變。 |
| [minigames](../minigames/README.md)（S24 生活技能） | 面板的底、字、主色與字型。遊戲畫面（canvas）裡的顏色不變。 |
| [group-photo](../group-photo/README.md)（S37 合照） | 入口圓鈕與預覽畫面的按鈕換色，位置不變。入口按鈕用自己 class 的樓層要自己上色。 |

這些模組的程式都沒有改動。首領血條的名字、數量與提示在換款後有深色底，光效經過時仍讀得到；手機上的血條高度和沒有換款時相同，依血條下緣排版或取景的樓層不受影響。沒有接入本模組的樓層不受影響。

## 檔案

| 檔案 | 內容 |
| --- | --- |
| `skin.js` | `createUiSkin(config)`、`SKINS`、`KEY`、`skinKey`、`DEFAULT_ACCENT`、`isSkin`、`inkOn`、`firstSkin`。 |
| `skin.css` | 變數、元件，以及 `white` 的外觀。 |
| `holo.css` | `holo` 的外觀，要放在 `skin.css` 後面。 |
| `talk.css` | 選用。NPC 對話的外觀，放在 `holo.css` 後面，見「NPC 對話」。 |
| `bridge.css` | 選用。給沿用 `floor-001/interface.css` 的樓層，見「既有樓層搬遷」。 |
| `check.js` | 選用，開發時用：在瀏覽器主控台檢查自己樓層的頁面，見「既有樓層搬遷」。 |
| `glyphs.js` | 12 個實心圖示：`glyph(名稱)`、`paintGlyphs(根節點)`、`glyphNames`。可以不用。 |
| `example.html` | 不載入任何樓層的示範頁，`?skin=holo` 直接看第二款。 |
| `tests/` | `node --test "docs/shared/ui-skin/tests/*.test.mjs"` |

## 最小接法：已經用共用選單的樓層

```js
import { createUiSkin } from '../../shared/ui-skin/skin.js';

const skin = createUiSkin({ accent: '#f7a51c' });        // 本層主色，#rgb 或 #rrggbb
// 設定頁：把切換開關放在最前面
const settingsHtml = () => skin.control() + settingsPanel(prefs);
```

樣式表會自己載入。想避免開場瞬間沒有樣式，就先寫在 `<head>`，模組看到已經有了便不會重複載入：

```html
<html data-ui-skin="white" data-ui-panel="sheet">
<link rel="stylesheet" href="../../shared/ui-skin/skin.css">
<link rel="stylesheet" href="../../shared/ui-skin/holo.css">
```

樓層自己的樣式表放在這兩個後面。

## 設定

| 參數 | 說明 |
| --- | --- |
| `accent` | 主色。一個顏色，或兩款各一個：`{ white:'#f7a51c', holo:'#4fd2f7' }`。主色上的字會自動選深色或白色。 |
| `floor` | 哪一層的選擇，例如 `15`。省略時從網址的 `/floor-015/` 或 `?floor=15` 判斷；同一層的多個頁面（探索頁、Boss 頁）因此共用同一個選擇。 |
| `fallback` | 本層玩家還沒選過時用哪一款，預設 `white`。 |
| `skins` | 本層開放哪幾款，預設兩款都有。`['white']`：只用白色款，不載入 `holo.css`，`control()` 是空字串；頁面整理好再開放 `holo`。 |
| `panel` | `sheet`（預設）：選單內容放在一整張面板上，適合現有頁面。`open`：不放面板，適合整頁都用下方元件組成的樓層。 |
| `lean` | 預設 `true`。`false`：`holo` 在寬螢幕不側傾，適合有影片、canvas 或下拉選單的頁面。 |
| `lang` | `zh` 或 `en`，影響切換開關的字。 |
| `onChange(id)` | 換款之後呼叫。畫在 canvas 上的東西可以在這裡重畫。 |
| `storage` | 預設 `localStorage`；`null` 表示不記住，也不跟著其他分頁改變。 |

回傳：

| 成員 | 說明 |
| --- | --- |
| `id`、`on` | 目前款式；是否已經生效。 |
| `ready` | Promise，成功為 `true`，樣式載入失敗為 `false`。 |
| `use(id)`、`next()` | 換成指定的或下一款並記住。沒有改變或代號不存在時回傳 `false`。 |
| `control()` | 設定頁的一列切換開關（可信任的 HTML 字串）。點擊由模組處理，樓層不用接。最外層是 `.us-skin-line`，不含任何 `ac-*` class，樓層用 `querySelector('.ac-settings')` 仍會找到共用設定頁。樣式載入失敗或 `dispose()` 之後是空字串。 |
| `setLang(lang)` | 換語言，已經畫出來的切換開關也會跟著換。`settingsPanel()` 的字仍由樓層自己翻譯。 |
| `dispose()` | 移除監聽、樣式與屬性，恢復原本的 `menu.css`。 |

頁面上任何按鈕也能切換：`data-ui-skin-next`（換下一款）、`data-ui-skin-set="holo"`（指定一款）。`data-ui-skin-next` 按鈕的提示文字由模組寫。

決定順序：網址 `?skin=` → 玩家在本層選過的（`localStorage` 的 `aincrad-ui.skin.v1.015`，結尾是樓層）→ `fallback`。網址只供預覽，不會存起來。

## 畫面元件

都是普通 HTML 加上 class，兩款共用同一份標記。位置由樓層決定，例如 `position:absolute`。完整寫法見 `example.html`。

| class | 用途 |
| --- | --- |
| `us-plate`（`us-name`、`us-hp`、`us-hp-track[data-zone=ok\|warn\|danger]`、`us-hp-fill`、`us-hp-trail`、`us-sp`、`us-plate-tag`） | 名字、血條、體力 |
| `us-state`＋`us-chip`、`us-quest` | 狀態提示、目前目標 |
| `us-map`（`us-map-dial`、`us-map-canvas`、`us-map-ring`）、`us-zone` | 圓形小地圖、外圈倒數、地名 |
| `us-slots`＋`us-slot`（`active`、`out`） | 武器與道具欄 |
| `us-skills`＋`us-skill`（`--cd` 1→0、`cooling`、`held`、`burst ready`） | 技能與冷卻 |
| `us-orb`（`main`、`active`）、`us-btn`（`main`） | 圓鈕、一般按鈕 |
| `us-prompt`、`us-toasts`＋`us-toast`（`good`、`loot`、`warn`、`skill`）、`us-hints`、`us-key` | 互動提示、訊息、按鍵說明 |
| `us-combo`、`us-callout`、`us-dmg` | 連擊、招式名稱、傷害數字 |
| `us-boss`（`us-boss-title`、`us-boss-rail`、`us-boss-fill`、`us-boss-teeth`＋`us-tooth`） | 首領血條與剩餘條數 |
| `us-card`、`us-label`、`us-tag`、`us-meter`、`us-facts`、`us-picks`、`us-status` | 選單頁面內的卡片、小標、標籤、進度、數值、選項、角色狀態 |
| `us-confirm`＋`us-confirm-choice` | 確認視窗的內容 |
| `us-lean-l`、`us-lean-r` | `holo` 在寬螢幕時往內側傾；`white` 沒有作用 |

## NPC 對話

選用。多連結一個檔案，再照下面的結構寫 HTML，對話就會跟著兩款外觀換：

```html
<link rel="stylesheet" href="../../shared/ui-skin/talk.css">

<section class="us-talk talking">
  <p class="us-talk-line" aria-live="polite"><b>守門人：</b><span>風很大，走慢一點。</span></p>
  <div class="us-talk-answers" role="group">
    <button type="button" class="us-answer on">上一層是什麼樣子？<small>打聽消息</small></button>
    <button type="button" class="us-answer quiet">先告辭了</button>
  </div>
</section>
```

| class | 用途 |
| --- | --- |
| `us-talk` | 外層，鋪滿有定位的上層元素。`talking`：正在對話；沒有時，`us-talk-line` 是路過時的一句話，位置較高。 |
| `us-talk-line` | 台詞，`<b>` 是說話的人。預設是場景上的字幕，每次換句時重新加上 `in` 會淡入。 |
| `us-talk-answers`＋`us-answer` | 右側的回答。`on`：目前選到的；`quiet`：繼續、道別這類較小的按鈕；`<small>` 是補充說明，手機上字較小。 |
| （`holo` 的樣子） | 台詞仍直接放在場景上，四角有光框，名字兩側有細線；回答是帶掃描線的切角玻璃，並依順序編號 01、02…，`quiet` 不編號。樓層若用數字鍵選回答，順序要一致。 |
| `us-talk-panel` | 加在 `us-talk` 上，台詞改放在底部橫幅。亮場景或長文字比較好讀。 |
| `us-talk-face` | 選用的頭像，只在 `us-talk-panel` 顯示，放在 `us-talk-line` 前面。沒有頭像就不要放，或加 `hidden`。 |

這裡只有外觀。開關對話、按鍵、焦點、分頁與任務都由樓層處理；之後的共用對話介面（議題 958 的 N06）可以直接沿用這份樣式。`example.html` 有兩種排法可以試。樓層在 `body` 放了別的底部提示時，對話中要自己藏起來。

台詞變長時會把回答往上推，不會互相蓋住；真的放不下時，兩邊各自捲動。沒有套用外觀時（例如 `skin.css` 載入失敗），對話改用內建的素色，仍然看得到、點得到。

接入時檢查：

- **圖層**：預設 `z-index: 45`，高於 S08 觸控鍵（40）與 S36 狀態層（41）。樓層有自己的層級時設 `--us-talk-z`。`us-talk` 要直接放在 `body` 底下；放進本身有 `z-index` 的容器時，只會在那個容器裡比高低。
- **觸控鍵（S08）**：對話時除了按鈕與輪盤，也要藏起搖桿 `.th-stick`，並停用鋪滿畫面的 `.th-zone`，例如 `body:has(.us-talk.talking) .th-root { visibility: hidden; }`，整組一起藏最簡單。
- **`talking`**：只加在 `us-talk` 自己身上。有些樓層的 `body` 或其他元素也用這個名字，請先查過。
- **瀏海手機**：頁面的 viewport 要有 `viewport-fit=cover`，安全區的距離才會生效。
- **樓層的 ID 規則**：`#ui section` 這類選擇器仍會蓋過這份樣式，要在樓層排除 `.us-talk`。

樓層自訂的東西請用變數上色，換款時才會跟著變：`--us-accent` 主色、`--us-on-accent` 主色上的字、`--us-hot` 選取的純色底、`--us-pick` 選取的漸層底、`--us-on` 這兩種選取底上的字、`--us-sheet` 卡片底、`--us-window` 不透明視窗底、`--us-inset` 凹槽底、`--us-ink`／`--us-ink-2` 卡片上的字、`--us-rule` 分隔線、`--us-light` 場景上的字、`--us-shade` 場景上字的陰影（`holo` 是深色描邊）、`--us-mark`／`--us-mark-ink` 重點底與字、`--us-font`／`--us-serif` 字型。

## 注意

- **寫死的字色與底色**：兩款的卡片都是淺色底、深色字。頁面若在卡片上寫死白色或淺色的字會看不清楚，要改用 `--us-ink`；寫死的深色底改用 `--us-inset`。直接放在場景上的字用 `--us-light` 加 `text-shadow: var(--us-shade)`。
- **選取底要成對使用**：`--us-on` 配 `--us-hot` 或 `--us-pick`，`--us-on-accent` 配 `--us-accent`。在 `holo` 把 `--us-on` 放在 `--us-accent` 上會變成淺底白字。
- 樓層對 `.ac-menu` 的舊樣式若比本模組優先，會留下舊外觀。接入時把只改外觀的規則移除，保留版面規則。
- **`#window` 之類的 ID 選擇器一定會蓋過本模組**，和樣式表的順序無關。例如 `#window nav button`、`#window .ac-settings .ac-line`。接入前先在樓層的 CSS 搜尋 `#window`，把只改外觀的規則刪掉，或把 `#window` 換成 `.ac-menu`。某個地方換款後沒有變，就用開發者工具看是哪一條規則生效。
- 選單面板預設寬 `clamp(500px, 45vw, 860px)`，1280 寬的畫面約 576px，扣掉內距剩 528px。有雙欄、表格或地圖的頁面可以在自己的 CSS 加寬：`.ac-menu { --us-panel-w: min(860px, 70vw); }`。視窗寬度在 1080px 以下時面板會自動填滿，不看這個值。
- **主色太淺或太深時，`white` 要另外選一個**。實測太淺的主色（`#e8f4ff`、`#ffe95c`）用在卡片上的重點字，對比不到 4.5；太深的（`#143a8c`、`#7a1020`）用在場景上的重點字，只有約 2。`holo` 的底色與字色都由主色換算，同樣的顏色在全白和全黑的場景上，卡片、視窗與純色選取底上的字都在 4.5 以上；但少數地方仍會低於 4.5：最淺的主色在選取漸層的右端約 4.2，太深的主色在未選取的標籤與卡片裡的凹槽約 3.8～4.4。用 `accent: { white, holo }` 分開給，或從下方「主色參考」挑。
- **主色偏綠或偏紅時**，選中的東西容易和血量、警示色混淆。除了顏色，請同時用外框、圖示或明暗區分。
- `us-hp-fill` 可以用 `width` 或 `transform:scaleX()` 更新。
- 字型用頁面已載入的 Saira 與 Noto Sans TC，本模組不下載字型；沒有時使用系統字型。
- 顏色混合使用 `color-mix()`，需要 2023 年之後的瀏覽器（Chrome 111、Safari 16.2、Firefox 113）。
- `prefers-reduced-motion` 或 `<body class="still">` 時停止動畫，`animationend` 也就不會發生；要自動消失的東西（例如 `us-toast`）請用計時器移除。樓層若用別的記號減少動態（例如 `.calm`），請同步加上 `still`。
- 不要把 `skin.css` 放進 `@layer`：未分層的樓層樣式一定會贏過它。要分層的是樓層自己的 reset。

## 主色參考

以下顏色兩款都能直接用。測試會檢查：卡片上的重點字與選取底上的字，對比都在 4.5 以上。

| 環境 | 主色 | 環境 | 主色 |
| --- | --- | --- | --- |
| 草原 | `#6db33f` | 苔地、沼澤 | `#8fa63f` |
| 夕照、燈火 | `#f7a51c` | 沙漠 | `#dfa64c` |
| 雪原 | `#5bb8e8` | 熔岩 | `#f0704a` |
| 岩壁、銅礦 | `#cc7a40` | 海洋 | `#2fb5b0` |
| 星空、靛紫 | `#8582f0` | 花海 | `#e2709a` |

## 既有樓層搬遷

**1. 先不改檔，看看哪裡會壞。** 開啟自己樓層的頁面，打開選單，在開發者工具的主控台貼上：

```js
const s = await import('../../shared/ui-skin/check.js'); // 相對於 docs/demos/floor-NNN/
await s.tryPage('holo', '#f7a51c');                      // 或 'white'；第三個參數 { bridge: true } 會一起試 bridge.css
s.checkPage();                                           // 換到別的分頁後再檢查一次
```

它會暫時套上外觀，列出對比低於 4.5 的字，以及壓過本模組的 ID 規則。重新整理就恢復，不會存任何東西。底下是圖片或漸層的字不會計算，要自己看；切換開關的滑塊也是。`s.taller(元素)` 回傳換款後高了幾像素，樓層會量高度的東西（例如首領血條）應該是 0。

**2. 沿用 `floor-001/interface.css` 的樓層**（直接引用或複製，例如第 1、3、28、32、47、55、56 層）：在樓層樣式之後加一行，`.character`、`.meter`、`.label`、`.sky`、`.lesson-tabs` 與確認視窗就會跟著換色。

```html
<link rel="stylesheet" href="../../shared/ui-skin/bridge.css">
```

它只改顏色，沒有套用外觀時不起作用。樓層另外用 `#window`、`#confirm` 寫的規則仍要自己改。

**3. 其他寫死的顏色**，照用途換：

| 原本的用途 | 第 1 層的寫法 | 換成 |
| --- | --- | --- |
| 卡片上的主要文字 | `--ink`、`#253241` | `--us-ink` |
| 卡片上的次要文字 | `--mute`、`#526477`、`#44576b` | `--us-ink-2` |
| 小標、重點字 | `#8c5816`、`#93641f` | `--us-mark-ink` |
| 視窗底 | `--paper` | `--us-window` |
| 卡片底 | `rgba(255,255,255,.98)` 之類 | `--us-sheet` |
| 凹槽、次要按鈕底 | `#dee6ec`、`#d1dbe3` | `--us-inset` |
| 分隔線 | `#d2dde6`、`#bac7d5` | `--us-rule` |
| 選取底與上面的字 | `#ffba4f`、`#ffe3b0` | `--us-pick` 與 `--us-on` |
| 線條、進度等主色 | `--amber`、`#efa633` | `--us-accent` |

**4. 自訂視窗與表格**的最小寫法：

```css
[data-ui-skin] .my-window { color: var(--us-ink); background: var(--us-window); font-family: var(--us-font); clip-path: var(--us-shape); }
[data-ui-skin] .my-window small { color: var(--us-ink-2); }
[data-ui-skin] .my-window td { border-bottom: 1px solid var(--us-rule); }
[data-ui-skin] .my-window button { color: var(--us-ink); background: var(--us-inset); }
[data-ui-skin] .my-window button[aria-pressed="true"] { color: var(--us-on); background: var(--us-pick); }
```

## 失敗時

`skin.css` 載不到時，頁面保留原本的外觀，`menu.css` 不會被停用，`ready` 為 `false`。檔案有回應但內容是空的也算載不到。只有 `holo.css` 載不到時，固定用 `white`，`control()` 是空字串，玩家原本存的選擇不會被改掉。兩種情形主控台都有一則警告。瀏覽器不准存資料時仍可切換，只是下次開啟會回到預設。

## 驗法

1. `node --test "docs/shared/ui-skin/tests/*.test.mjs"`。
2. 開 `example.html`，用切換開關來回切換，重新整理後仍是剛才選的那款；同一頁的另一個分頁同時改變。再開另一個接入的樓層，款式不受影響。
3. 在自己的樓層用 `?skin=white` 和 `?skin=holo` 各看一次每個選單分頁，確認字都讀得到。
4. 用開發者工具的 Block request 擋掉 `skin.css`，選單應維持原本的外觀並可正常操作；只擋 `holo.css` 時應固定為 `white`。
5. 手機直式、橫式、鍵盤焦點各看一次。
