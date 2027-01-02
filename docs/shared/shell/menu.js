// 系統選單：共用選單（aincrad-ui）和主程式之間的轉接。
// 外框、版面、關閉鍵由共用選單畫；這裡把它的設定名稱和 0 到 100 的音量換成主程式的名稱和 0 到 1。
// 頁面：角色、物品、任務、地圖、設定、操作手冊、返回百層觀測塔的確認頁，以及只給開發用的分頁（state.dev 有值時）。

import { createMenu, settingsPanel, syncSettings, paintVolume } from '../aincrad-ui/menu.js';
import { SETTING_KEYS } from './descriptor.js';
import { COMMON_LOCALES } from '../i18n/common.mjs';

// 共用選單的名稱 → 主程式的設定名稱
export const MENU_TO_SETTING = Object.freeze({
  quality: 'quality', show: 'observeMode', skip: 'skipIntro', quiet: 'reduceMotion',
  radar: 'minimap', muted: 'audioMuted', effects: 'audioEffects', ambient: 'audioAmbient',
});

// 設定頁上要由樓層自己照做的六個項目（設定鍵名 → 選單鍵名），順序固定。
// 找元素用的選擇器：開關本身就是那一列；畫質和音量的控制項外面還有一層「那一列」
const MENU_KEY_OF = Object.fromEntries(Object.entries(MENU_TO_SETTING).map(([menuKey, name]) => [name, menuKey]));
const ROW_SELECTOR = {
  quality: '.ac-choice', show: '[data-action=toggle-show]', radar: '[data-action=toggle-radar]', muted: '[data-action=toggle-muted]',
  effects: '[data-level=effects]', ambient: '[data-level=ambient]',
};
const OWN_ROW = new Set(['show', 'radar', 'muted']);
const UNUSED_TEXT = '這一層沒有用到';
const LEGACY_TEXT = '這一頁用它自己的設定';

// 哪些項目要標「這一層沒有用到」。uses 是目前場景照做的設定鍵；嵌入的舊頁拿不到設定，六個都標並多一句說明
export function unusedSettings(uses, legacy) {
  if (legacy === true) return { keys: [...SETTING_KEYS], note: LEGACY_TEXT };
  const used = Array.isArray(uses) ? uses : [];
  return { keys: SETTING_KEYS.filter((name) => !used.includes(name)), note: null };
}

// 主程式沒給值時用（音量用共用選單的 0 到 100）
const FALLBACK = Object.freeze({
  quality: 'auto', show: false, skip: false, quiet: false, radar: true, muted: false, effects: 100, ambient: 100,
});
const LEVELS = new Set(['effects', 'ambient']);
const SWITCHES = new Set(['show', 'skip', 'quiet', 'radar', 'muted']);
const QUALITIES = new Set(['auto', 'detail', 'smooth']);

const CATEGORIES = [['equipment', '裝備'], ['consumable', '消耗品'], ['material', '素材'], ['key', '關鍵物品'], ['uncategorized', '未分類']];
const CRYSTALS = [
  ['healing', '回復結晶', 'common.item.healing'], ['antidote', '解毒結晶', 'common.item.antidote'],
  ['teleport', '轉移結晶', 'common.item.teleport'], ['corridor', '迴廊結晶', 'common.item.corridor'],
];
const TAB_PAGES = ['profile', 'storage', 'journal', 'map', 'settings', 'dev'];
// 角色頁、任務頁、地圖頁：標題和向主程式要內容的處理函式。內容是產生好的 HTML，這裡原樣放進去
const CONTENT_PAGES = { profile: ['角色', 'loadCharacter'], journal: ['任務', 'loadJournal'], map: ['地圖', 'loadMap'] };
const NOTICE_MS = 3000; // 頁尾訊息停留多久

const ESC_RULES = [['rfc0004', 'RFC-0004：Esc 只解鎖'], ['menu-once', '試驗：失鎖開一次選單']];
const HELP = [
  ['電腦', [
    '點一下畫面開始操作，滑鼠會鎖定在畫面裡。',
    'W、A、S、D 移動，空白鍵跳躍，滑鼠轉視角，滾輪拉近拉遠。',
    '滑鼠左鍵攻擊，F 互動。',
    '左 Shift 衝刺，左 Ctrl 慢走，Tab 開輪盤，左 Alt 叫出游標。',
    'Esc 解除滑鼠鎖定。按畫面上方的 ☰ 開系統選單。',
  ]],
  ['觸控', [
    '左下的搖桿移動，右下的按鍵攻擊、劍技、閃避和跳躍。',
    '在畫面空白處拖動轉視角。',
    '按 ☰ 開系統選單。按鍵位置可以在設定頁調整。',
  ]],
  ['注意', [
    '每一層支援的動作不一樣，以樓層裡的說明為準。',
    '嵌入的舊頁用它自己的操作和設定。',
  ]],
];

// 曆書（天氣、季節、節日）的顯示：給開發和驗收看的，正式的選單沒有
const WEATHER_KIND = { clear: '晴', overcast: '陰', rain: '雨', storm: '雷雨', snow: '雪', fog: '霧' };
const WEATHER_SOURCE = { schedule: '排程', cycle: '樓層清單', holiday: '節日', floor: '樓層固定', story: '劇情', event: '全塔事件' };
const SEASON = { spring: '春', plum: '梅雨', summer: '盛夏', autumn: '秋', winter: '冬' };
const label = (table, key) => (Object.hasOwn(table, key) ? table[key] : String(key)); // 不認得的照原文
const JST_OFFSET_MS = 9 * 3_600_000;
const pad2 = (n) => String(n).padStart(2, '0');

// 毫秒數換成塔內時間（UTC+9），格式 2026-12-24 12:00。
// 自己加 9 小時再用 UTC 的方法取，所以不看這台電腦的時區
export function jstText(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '—';
  const d = new Date(ms + JST_OFFSET_MS);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}
const clockText = (ms) => jstText(ms).slice(11) || '—';

// 天氣的種類加上層主寫的名稱。照樓層清單抽到、沒有對應種類的項目，kind 是 null：寫「沒有對應」，不能當成晴
function weatherName(kind, shown) {
  const base = kind === null || kind === undefined ? '沒有對應' : label(WEATHER_KIND, kind);
  return typeof shown === 'string' && shown !== '' ? `${base}（${shown}）` : base;
}

// 曆書快照和預報（凍結的物件，見 INTERFACE.md）轉成一行一行的文字。空字串代表空一行
export function almanacLines(snapshot, forecast) {
  if (!snapshot || typeof snapshot !== 'object') return ['這一層沒有接曆書，或還沒進場'];
  const w = snapshot.weather ?? {};
  const percent = Number.isFinite(w.intensity) ? `${Math.round(w.intensity * 100)}%` : '—';
  const out = [
    `艾恩葛朗特標準時間　${jstText(snapshot.ms)}（UTC+9）`,
    `天氣　${weatherName(w.kind, w.shown)}　強度 ${percent}　來源 ${label(WEATHER_SOURCE, w.source)}${w.visibilityM != null ? `　能見度 ${w.visibilityM} 公尺` : ''}`,
    `下次改變　${w.untilMs == null ? '不會自己改變' : jstText(w.untilMs)}`,
    `季節　${label(SEASON, snapshot.season)}`,
  ];
  const holidays = Array.isArray(snapshot.holidays) ? snapshot.holidays : [];
  if (!holidays.length) out.push('節日　今天沒有節日');
  for (const h of holidays) out.push(`節日　${h.id}　${jstText(h.startMs)} – ${jstText(h.endMs)}`);
  out.push('', '接下來 6 小時');
  const periods = Array.isArray(forecast) ? forecast : [];
  if (!periods.length) out.push('（沒有預報）');
  for (const p of periods) out.push(`${clockText(p.startMs)}–${clockText(p.endMs)}　${weatherName(p.kind, p.shown)}（${label(WEATHER_SOURCE, p.source)}）`);
  return out;
}

// 元素有沒有真的顯示出來。共用選單在畫面很矮時會把頁尾藏起來，門檻是它的事，這裡只看結果：
// display:none（含祖先）時 offsetParent 是 null；沒有 offsetParent 的環境改看計算後的 display
export function isRendered(el) {
  if (!el) return false;
  if (el.offsetParent !== undefined) return el.offsetParent !== null;
  const view = el.ownerDocument?.defaultView;
  return !!view && view.getComputedStyle(el).display !== 'none';
}

// 放進 HTML 的文字一律跳脫
const esc = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

const section = (label, ...parts) => `<section class="shell-extra" aria-label="${label}">${parts.join('')}</section>`;
const note = (text) => `<p class="shell-note">${text}</p>`;
const lines = (...texts) => `<p class="shell-row shell-info">${texts.map((t) => `<span>${t}</span>`).join('')}</p>`;
const button = (action, text, extra = '') => `<button type="button" class="shell-row" data-action="${action}"${extra}>${text}</button>`;

// 接在共用設定項目後面。不能用 role="switch" 和 ac-choice，syncSettings 會把它們當成自己的項目
function shellSettings(state, volatile, locale) {
  const choices = locale ? Object.entries(COMMON_LOCALES).map(([code, label]) =>
    `<option value="${esc(code)}" lang="${esc(code)}"${locale.locale === code ? ' selected' : ''}>${esc(label)}</option>`).join('') : '';
  const language = locale ? `<label class="shell-row"><span data-i18n="common.settings.language">介面語言</span>
    <select data-shell-language>${choices}</select></label>
    <a class="shell-row" data-i18n="common.settings.dictionary" href="../../dictionary/?lang=${encodeURIComponent(locale.locale)}" target="_blank" rel="noopener">遊戲詞典</a>` : '';
  return section('主程式',
    language,
    note('這些設定會交給樓層，要不要照做由各層決定。嵌入的舊頁用它自己的設定。'),
    `<p class="shell-row shell-info"><span>目前位置　${esc(state.where)}</span><span data-save-line>存檔　${esc(saveNoteOf(state, volatile))}</span></p>`,
    button('backup-export', '匯出備份', ' data-backup-button hidden'), // 讀到存檔狀態才顯示
    state.touchLayout === true ? button('touch-layout', '調整觸控按鍵位置') : '',
    state.legacyUrl ? `<a class="shell-row" href="${esc(state.legacyUrl)}" target="_blank" rel="noopener">用原本的單層網址開啟</a>` : '');
}

// 進度沒有存在本機（只在記憶體裡）時，設定頁、離開確認頁和提示都要講的那一句
export const VOLATILE_NOTE = '進度只存在這個分頁，重新整理或關掉就沒了';

// 沒有保存時，不管 saveNote 寫什麼都用這一句。volatile 是「現在」有沒有保存，不是打開時的狀態
const saveNoteOf = (state, volatile) => (volatile ? VOLATILE_NOTE : state.saveNote);

// 匯出的檔不能還原的原因（共用存檔的 reason）。原因照回傳的寫，不認得的原樣放在括號裡
function unrestorableWhy(reason) {
  if (reason === 'too large') return '太大';
  if (reason === 'newer-major') return '是比較新的版本';
  if (typeof reason === 'string' && reason.startsWith('unusable:') && reason.length > 'unusable:'.length) return `有問題（${reason.slice('unusable:'.length)}）`;
  if (typeof reason === 'string' && reason !== '') return `不符合還原的條件（${reason}）`;
  return '不符合還原的條件';
}

// 匯出之後選單顯示的那一句。ok 是檔案有沒有匯出，restorable 是這個檔之後能不能還原，兩件事分開講。
// 沒有 restorable（舊的或測試用的）當成可以還原
export function exportMessage(result) {
  if (!result || typeof result !== 'object' || !result.ok) return '匯出失敗';
  return result.restorable === false ? `已匯出，但這個檔${unrestorableWhy(result.reason)}，之後沒辦法還原` : '已匯出備份';
}

// 設定頁「存檔」那一行的字。backup 是存檔服務的備份狀態，讀不到就沿用 fallback。
// 沒有保存（persistent 或備份狀態裡的 persistent 是 false）時，每一種備份狀態都要帶 VOLATILE_NOTE，備份狀態接在後面
export function saveLineText({ persistent, backup, fallback } = {}) {
  const status = backup && typeof backup === 'object' ? backup : null;
  const volatile = persistent === false || status?.persistent === false;
  if (!status) return `存檔　${volatile ? VOLATILE_NOTE : fallback}`;
  const tail = status.exported_restorable === false ? `。最近匯出的檔${unrestorableWhy(status.exported_reason)}，之後沒辦法還原`
    : !status.exported_at ? '。還沒有備份'
      : status.changed_since_export === true ? '。上次備份後有新的進度' : '。已備份';
  return `存檔　${volatile ? VOLATILE_NOTE : '試驗用，和正式存檔分開'}${tail}`;
}

// 進度變成只存在記憶體時提示玩家：同一次開網頁只提示一次，進場時發現和途中才發現都一樣。
// read 讀目前有沒有保存；提示丟錯或讀不到都不丟出去，提示出錯那次不算已經提示
export function createVolatileWatch({ read, notify, warn = () => {} }) {
  let told = false;
  return {
    check() {
      if (told) return;
      try {
        if (read() !== false) return;
        notify();
        told = true;
      } catch (err) {
        warn('[shell] 檢查存檔有沒有保存出錯', err);
      }
    },
  };
}

// 開機可能先收到儲存失效通知，接下來還要登入、掛載。等第一次真正進場才決定開機提示。
export function watchSaveStorage({ save, ui, warn }) {
  let starting = true;
  let unreadable = false;
  let bootProblem = null;
  let viewOnly = false;
  let shownNow = false;
  const watch = createVolatileWatch({
    read: () => save.persistent,
    notify() {
      // 提示共用同一個位置，同時發生時合成一則，並走獨立倒數避免被短訊息蓋掉。
      const extra = viewOnly ? '還沒確認載入完成，續玩位置不變。' : '';
      if (unreadable) ui.toast(`目前讀不到上次的進度，原存檔沒有被改寫。${extra}這次的${VOLATILE_NOTE}。`, 8000, { storage: true });
      else if (bootProblem === 'unusable') ui.toast(`存檔格式有誤，無法接續進度。原檔未改動。${extra}這次的${VOLATILE_NOTE}。`, 8000, { storage: true });
      else if (bootProblem === 'readonly') ui.toast(`存檔版本較新，無法接續進度。原檔未改動。${extra}這次的${VOLATILE_NOTE}。`, 8000, { storage: true });
      else if (viewOnly) ui.toast(`${extra}這次的${VOLATILE_NOTE}。`, 8000, { storage: true });
      else ui.toast(VOLATILE_NOTE);
      shownNow = true;
    },
    warn,
  });
  save.onChange(() => {
    if (!starting) {
      viewOnly = false;
      unreadable = false;
      bootProblem = null;
      watch.check();
    }
    ui.saveChanged();
  });
  return {
    // 只在沒指定樓層、確實試過接回進度時呼叫。別把稍後才發生的寫入失敗說成讀不到。
    afterRead(saved) {
      unreadable = !saved && save.persistent === false;
      bootProblem = !saved && (save.bootReadProblem === 'unusable' || save.bootReadProblem === 'readonly')
        ? save.bootReadProblem
        : null;
    },
    afterTravel(isViewOnly) {
      if (!starting) return;
      viewOnly = !!isViewOnly;
      starting = false;
      shownNow = false;
      watch.check();
      if (!shownNow && viewOnly && save.persistent !== false && (bootProblem === 'unusable' || bootProblem === 'readonly')) {
        try {
          const head = bootProblem === 'readonly'
            ? '存檔版本較新，無法接續進度。原檔未改動。'
            : '存檔格式有誤，無法接續進度。原檔未改動。';
          ui.toast(`${head}還沒確認載入完成，續玩位置不變。`, 8000, { storage: true });
          shownNow = true;
        } catch (err) {
          warn?.('[shell] 顯示開機存檔提示出錯', err);
        }
      }
      viewOnly = false;
      unreadable = false;
      bootProblem = null;
    },
  };
}

// 建立存檔服務。建不起來（例如瀏覽器不讓這個頁面存資料）不能讓整個主程式停在啟動畫面：
// 回傳一個什麼都存不了的替身和失敗說明，讓主程式顯示有出口的錯誤畫面
export function guardedSave(create, warn = () => {}) {
  try {
    return { save: create(), failure: null };
  } catch (err) {
    let detail;
    try { detail = String(err?.message ?? err); } catch { detail = ''; }
    try { warn('[shell] 存檔服務建立失敗', err); } catch { /* 記錄壞了不影響結果 */ }
    const unavailable = '存檔現在不能用';
    return {
      save: {
        persistent: false,
        backend: 'none',
        onChange: () => () => {},
        close() {},
        forMount() { throw new Error(unavailable); },
      },
      failure: { text: `${unavailable}，暫時無法進入。`, detail },
    };
  }
}

// 物品頁。data 是存檔服務回的背包，或 { status: 'loading' }
const listed = (v) => (Array.isArray(v) ? v : []);
function itemRows(data, category, locale) {
  const tabs = data.tabs ?? {};
  const equipped = new Set(Object.values(data.equipped ?? {}).filter(Boolean));
  const localizedName = { en: 'name_en', ja: 'name_ja' }[locale?.locale];
  const rows = listed(tabs[category]).map((item) => ({
    name: (localizedName && item[localizedName]) || item.name_zh || item.item_id,
    qty: item.qty ?? 1,
    durability: category === 'equipment' ? item.durability : undefined,
    equipped: category === 'equipment' && equipped.has(item.item_id),
  }));
  if (category === 'consumable') {
    const crystals = tabs.crystals ?? {};
    const known = Object.assign(Object.create(null), Object.fromEntries(CRYSTALS.map(([id, label, translation]) => [id, locale?.t(translation) || label])));
    for (const key of [...CRYSTALS.map(([id]) => id), ...Object.keys(crystals).filter((id) => !Object.hasOwn(known, id))]) {
      const qty = Number(crystals[key]);
      if (qty > 0) rows.push({ name: Object.hasOwn(known, key) ? known[key] : key, qty });
    }
  }
  return rows;
}
const itemList = (data, category, locale) => {
  const rows = itemRows(data, category, locale);
  if (!rows.length) return '<li class="shell-empty">這一類目前沒有物品</li>';
  const routes = category === 'consumable' ? listed(data.crystalRoutes) : [];
  const crystalIcon = '<span class="shell-crystal-glyph" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none">'
    + '<path d="M12 2.5 18.8 9.3 12 21.5 5.2 9.3Z" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg></span>';
  const crystalRows = routes.length
    ? '<li class="shell-crystal-head" aria-hidden="true">轉移結晶傳送</li>'
      + routes.map((d, index) => `<li class="shell-crystal-item"><button type="button" class="shell-crystal-btn" data-action="crystal-travel" data-index="${index}">`
        + `${crystalIcon}<span class="shell-crystal-copy"><strong>轉移至 ${esc(d.title)}</strong>`
        + `<small>就緒後扣除 1 顆並更新續玩點</small></span>`
        + `<span class="shell-crystal-cost">消耗 ×1</span></button></li>`).join('')
    : '';
  return rows.map((r) => `<li class="shell-item"><span class="shell-item-name">${esc(r.name)}`
    + `${r.durability != null ? `<small>耐久 ${esc(r.durability)}</small>` : ''}`
    + `${r.equipped ? '<em class="shell-tag">已裝備</em>' : ''}</span><span class="shell-qty">×${esc(r.qty)}</span></li>`).join('')
    + crystalRows;
};
function storagePage(data, category, locale) {
  if (data.status === 'loading') return section('物品', note('讀取中…'));
  if (data.status !== 'ok' && data.status !== 'empty') return section('物品', note(data.status === 'missing' ? '存檔還沒接上' : '現在讀不到存檔'));
  const shown = CATEGORIES.filter(([id]) => id !== 'uncategorized' || itemRows(data, id).length);
  const col = Number.isFinite(Number(data.col)) ? Number(data.col).toLocaleString('en-US') : '—';
  return section('物品',
    `<p class="shell-row shell-info"><span>珂爾　${col}</span></p>`,
    `<div class="shell-cats" role="group" aria-label="分類">${shown.map(([id, label]) =>
      `<button type="button" class="shell-cat" data-action="inv-cat" data-cat="${id}" aria-pressed="${id === category}">${label}</button>`).join('')}</div>`,
    `<ul class="shell-items" data-inv-list>${itemList(data, category, locale)}</ul>`);
}

const contentPage = (label, content) => section(label, content.status === 'loading' ? note('讀取中…')
  : content.status === 'ok' ? `<div class="shell-content">${content.html}</div>` : note('現在讀不到資料'));

const helpPage = () => section('操作手冊',
  ...HELP.map(([title, items]) => `<h3 class="shell-note">${title}</h3><ul class="shell-list">${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`));

const homePage = (state, volatile) => section('返回百層觀測塔',
  `<p class="shell-row shell-info"><span>要離開主程式，回到百層觀測塔嗎？</span><span data-home-save>${esc(saveNoteOf(state, volatile))}</span></p>`,
  button('home-yes', '離開'),
  `<button type="button" class="shell-row shell-stay" data-action="back">留下</button>`);

// Esc 紀錄：滑鼠鎖定時按 Esc，各瀏覽器反應不同，把主程式記下的事件列出來給人抄
const ESC_LOG_EMPTY = '還沒有紀錄。鎖住滑鼠後按一次 Esc，再回來看。';
const ESC_LOG_SHOWN = 15;
const ESC_LOG_GAP_MS = 2000; // 差超過這麼久就當作另一次操作
const ESC_LOG_TEXT = {
  'lock ': '鎖定滑鼠',
  'unlock player': '解除鎖定（玩家或瀏覽器）', 'unlock shell': '解除鎖定（主程式）',
  'esc locked': '收到 Esc（鎖著）', 'esc unlocked': '收到 Esc（沒鎖）',
  'esc locked repeat': '收到 Esc（鎖著）重複', 'esc unlocked repeat': '收到 Esc（沒鎖）重複',
  'menu-open esc': '開選單（因為 Esc）', 'menu-open unlock': '開選單（因為失鎖）',
  'owner scene': '操作權 → 場景', 'owner menu': '操作權 → 選單', 'owner travel': '操作權 → 換層',
};

// 紀錄（由舊到新）轉成一行一行的文字，只取最新幾筆；空字串代表空一行
export function escLogLines(log) {
  const out = [];
  let previous;
  for (const { t, event, detail = '', source } of (log ?? []).slice(-ESC_LOG_SHOWN)) {
    const gap = t - previous; // 第一行沒有上一行，是 NaN
    const near = gap <= ESC_LOG_GAP_MS;
    if (previous !== undefined && !near) out.push('');
    const key = `${event} ${detail}`;
    const text = Object.hasOwn(ESC_LOG_TEXT, key) ? ESC_LOG_TEXT[key] : key.trim();
    out.push(`${(near ? `+${gap.toFixed(1)}` : '—').padStart(7)}  ${text}${source === 'frame' ? '（舊頁）' : ''}`);
    previous = t;
  }
  return out;
}

// 只分得出這四種。順序有關係：Edge 和 Chrome 的字串裡也帶著後面的名稱。
// Safari 的版本號寫在 Version/，Safari/ 後面的是引擎版本
export function browserName(userAgent) {
  const ua = String(userAgent ?? '');
  for (const [mark, name, version] of [['Edg/', 'Edge', 'Edg/'], ['Chrome/', 'Chrome', 'Chrome/'], ['Firefox/', 'Firefox', 'Firefox/'], ['Safari/', 'Safari', 'Version/']]) {
    if (!ua.includes(mark)) continue;
    const at = ua.indexOf(version);
    const major = at < 0 ? '' : /^\d+/.exec(ua.slice(at + version.length))?.[0] ?? '';
    return major ? `${name} ${major}` : name;
  }
  return '其他';
}

const ruleLine = (escMode, userAgent) => `規則：${escMode}　瀏覽器：${browserName(userAgent)}`;
const escLogSection = ({ escMode, escLog }, userAgent) => [
  note('Esc 紀錄（對照試驗）'),
  `<p class="shell-row shell-info"><span data-esc-rule-line>${esc(ruleLine(escMode, userAgent))}</span></p>`,
  `<pre class="shell-log" data-esc-log>${esc(escLogLines(escLog).join('\n') || ESC_LOG_EMPTY)}</pre>`,
  button('esc-log-clear', '清除紀錄'),
].join('');

const almanacSection = (almanac) => [
  note('天氣和節日（艾恩葛朗特標準時間）'),
  `<pre class="shell-log" data-almanac-text>${esc(almanacLines(almanac?.snapshot, almanac?.forecast).join('\n'))}</pre>`,
  button('almanac-refresh', '重新讀取'),
  '<p class="shell-hint">要看別的日子，網址加 <code>towerTime</code>，例如 <code>&amp;towerTime=2026-12-24T12:00:00%2B09:00</code>（要有 <code>dev=1</code>）</p>',
].join('');

const devPage = ({ destinations, ...dev }, userAgent) => section('開發',
  note('轉移門（試驗用）'),
  ...destinations.map((d, i) => button('travel', esc(d.title), ` data-index="${i}"${d.current ? ' disabled' : ''}`)),
  dev.canGrant === true ? note('存檔（試驗用）') + button('grant-test-items', '加入測試物品') : '',
  note('Esc 規則（對照試驗）'),
  ...ESC_RULES.map(([id, label]) => button('esc-rule', label, ` data-rule="${id}" aria-pressed="${dev.escMode === id}"`)),
  almanacSection(dev.almanac),
  escLogSection(dev, userAgent));

function toPrefs(settings = {}) {
  const prefs = {};
  for (const [key, name] of Object.entries(MENU_TO_SETTING)) {
    const value = settings[name];
    if (value === undefined) prefs[key] = FALLBACK[key];
    else prefs[key] = LEVELS.has(key) ? Math.round(value * 100) : value;
  }
  return prefs;
}

export function createShellMenu({
  root,
  lib = { createMenu, settingsPanel, syncSettings, paintVolume },
  doc = globalThis.document,
  userAgent = globalThis.navigator?.userAgent,
  locale,
  timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) },
}) {
  const dialog = doc.createElement('dialog');
  dialog.className = 'shell-menu';
  root.append(dialog);
  // 狀態列：頁尾被藏起來時，操作的結果顯示在這裡。是主程式自己的元素，放在內容區前面，
  // 換頁重畫內容不會動到它。用 textContent 放字，所以不會被當成 HTML
  const status = doc.createElement('p');
  status.className = 'shell-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  let handlers = {};
  let menu = null;      // 共用選單的外框
  let frameKey;         // 建外框時給的樓層文字和分頁組合，之後改不了
  let state = {};       // 這次打開時主程式給的內容
  let page = 'settings';
  let lastTab = 'storage'; // 上次看的分頁，只記在這次開網頁的期間
  let prefs = toPrefs();
  let isOpen = false;
  let inventory = { status: 'loading' };
  let category = 'equipment';
  let inventoryLoads = 0; // 每讀一次加一，晚到或過時的回應用它認出來
  let backupLoads = 0;
  let contentLoads = 0;
  let almanacLoads = 0;
  let opens = 0;          // 打開過幾次，上一次打開時留下的訊息不算
  let noticeTimer = null;
  let lastBackup = null; // 最近一次讀到的備份狀態；存檔狀態變了要馬上改設定頁那一行，要靠它把備份資訊接在後面
  let homeWarned = false; // 離開確認頁上現在顯示的是不是「沒保存」的警告
  let noticeText = null;  // 正在顯示的短訊息；沒有就是 null，過了三秒或關掉選單就清掉

  // 現在有沒有保存：向主程式現在查，不用打開選單時的快照（選單開著的時候存檔可能才壞掉）。
  // 沒有這個處理函式、丟錯或回傳不是布林時，才用打開時的快照
  const volatileNow = () => {
    if (typeof handlers.isPersistent === 'function') {
      try {
        const now = handlers.isPersistent();
        if (typeof now === 'boolean') return now === false;
      } catch (err) {
        console.error('[shell] 選單查存檔有沒有保存出錯', err);
      }
    }
    return state.persistent === false;
  };
  // 頁尾右邊平常寫目前位置；沒有保存時改寫那句警告，到選單關掉為止
  const footerText = () => (volatileNow() ? VOLATILE_NOTE : state.where);

  // 頁尾看得到：短訊息或目前位置（沒保存時是警告）放在頁尾，狀態列是空的。
  // 頁尾藏著（畫面很矮）：狀態列放短訊息；沒有短訊息時放沒保存的警告，有保存就是空的。兩邊同時只會有一邊。
  // 寫入前先比對，同一句不重寫，讀屏軟體不會因為換頁把同一句重唸一次
  const setStatus = (text) => { if (status.textContent !== text) status.textContent = text; };
  // 頁尾的文字只在有短訊息時才改（平常由畫頁時給的目前位置或警告決定），不需要的時候不碰它
  const paintStatus = () => {
    if (!menu) return;
    if (isRendered(dialog.querySelector('footer'))) {
      setStatus('');
      if (noticeText !== null) menu.mode(noticeText);
    } else {
      setStatus(noticeText ?? (volatileNow() ? VOLATILE_NOTE : ''));
    }
  };
  // 畫內容的地方都走這裡：換頁、重新讀取之後，狀態列要跟著對
  const draw = (options) => { menu.render(options); locale?.apply(dialog); paintStatus(); };
  const refreshLocale = () => {
    if (!menu || !locale) return;
    const labels = {
      nav: locale.t('common.menu.label'), back: locale.t('common.action.back'), close: locale.t('common.action.close'),
      profile: locale.t('common.menu.profile'), storage: locale.t('common.menu.storage'),
      journal: locale.t('common.menu.journal'), map: locale.t('common.menu.map'),
      settings: locale.t('common.menu.settings'), dev: locale.t('common.menu.dev'),
    };
    menu.setLabels?.(labels);
    const chooser = dialog.querySelector('[data-shell-language]');
    if (chooser) chooser.value = locale.locale;
    const dictionary = dialog.querySelector('[data-i18n="common.settings.dictionary"]');
    if (dictionary) dictionary.href = '../../dictionary/?lang=' + encodeURIComponent(locale.locale);
    const inventoryList = dialog.querySelector('[data-inv-list]');
    if (inventoryList) inventoryList.innerHTML = itemList(inventory, category, locale);
    locale.apply(dialog);
  };
  locale?.subscribe(refreshLocale);
  // 畫面大小改變（手機轉向、視窗拉矮）時，頁尾可能被藏起來或回來，位置要跟著換。只在選單開著時聽
  const win = doc.defaultView;
  const onResize = () => { if (isOpen) paintStatus(); };

  const call = (name, ...args) => {
    try { handlers[name]?.(...args); } catch (err) { console.error('[shell] 選單操作出錯', err); }
  };

  // 「觀測工具」還沒有對應的功能，先藏起來。不能移除：syncSettings 找不到它會出錯
  const hideExtras = () => {
    const el = dialog.querySelector('[data-action=tools]');
    if (el) el.hidden = true;
  };

  // 把沒有用到的項目標出來：那一列的控制項變淡，列裡最後面加一行小字，控制項用 aria-describedby 連到小字。
  // 小字一定要放在那一列裡面：共用選單的設定區在矮畫面是格狀版面，接在旁邊的元素會自己佔一格，把後面的項目擠開。
  // 小字在按鈕或標籤裡面，加 aria-hidden 才不會算進控制項的名稱；說明靠 aria-describedby 唸一次。
  // 值照樣可以改、照樣會存，所以不停用、不擋操作。找不到某個元素就跳過那一個（共用選單改版不能讓選單打不開）。
  // 共用選單每次畫設定頁都會換掉元素，所以每次畫完都要再標一次
  const markUnused = (keys) => {
    for (const name of keys) {
      try {
        const key = MENU_KEY_OF[name];
        const control = dialog.querySelector(ROW_SELECTOR[key]);
        const row = control && (OWN_ROW.has(key) ? control : control.parentElement);
        if (!row || row.classList.contains('shell-unused')) continue;
        const note = doc.createElement('small');
        note.className = 'shell-unused-note';
        note.id = `shell-unused-${key}`;
        note.textContent = UNUSED_TEXT;
        note.setAttribute('aria-hidden', 'true');
        row.classList.add('shell-unused');
        row.append(note);
        control.setAttribute('aria-describedby', note.id);
      } catch (err) {
        console.error('[shell] 標示沒有用到的設定出錯', err);
      }
    }
  };

  // 向主程式要資料。沒有這個處理函式回 missing，丟錯回 failed
  const ask = async (name, missing, failed) => {
    if (typeof handlers[name] !== 'function') return missing;
    try { return await handlers[name](); } catch (err) { console.error('[shell] 選單讀取出錯', err); return failed; }
  };
  const stale = (mine, loads, where) => mine !== loads || page !== where || !isOpen;

  const renderStorage = (animate) => draw({ id: 'storage', html: storagePage(inventory, category, locale), nav: true, info: footerText(), animate });
  const loadInventory = async () => {
    const mine = ++inventoryLoads;
    inventory = { status: 'loading' };
    renderStorage(!prefs.quiet);
    const data = await ask('loadInventory', { status: 'missing' }, { status: 'error' });
    if (stale(mine, inventoryLoads, 'storage')) return; // 玩家已經切走、關掉或重開
    inventory = data && typeof data === 'object' ? data : { status: 'error' };
    renderStorage(false);
  };

  // 讀到存檔狀態只更新那一行，不重畫整頁
  const loadBackup = async () => {
    const mine = ++backupLoads;
    const status = await ask('loadBackup', null, null);
    if (stale(mine, backupLoads, 'settings')) return;
    lastBackup = status;
    const line = dialog.querySelector('[data-save-line]');
    if (line) line.textContent = saveLineText({ persistent: !volatileNow(), backup: status, fallback: state.saveNote });
    const exportButton = dialog.querySelector('[data-backup-button]');
    if (exportButton) exportButton.hidden = !status;
  };
  const exportBackup = async () => {
    await say('onExportBackup');
    if (isOpen && page === 'settings') loadBackup();
  };

  const renderContent = (id, content, animate) => draw({ id, html: contentPage(CONTENT_PAGES[id][0], content), nav: true, info: footerText(), animate });
  const loadContent = async (id) => {
    const mine = ++contentLoads;
    renderContent(id, { status: 'loading' }, !prefs.quiet);
    const html = await ask(CONTENT_PAGES[id][1]); // 沒有處理函式或丟錯都是 undefined
    if (stale(mine, contentLoads, id)) return;
    renderContent(id, typeof html === 'string' ? { status: 'ok', html } : { status: 'failed' }, false);
  };

  // 把頁尾右邊的文字換成一句訊息，過一會兒換回目前位置。連續兩次以後面那次為準
  // 頁尾看得到就顯示在頁尾，看不到（畫面很矮）就顯示在狀態列；另一邊同時清掉，不會兩邊都有
  const notice = (text) => {
    timers.clear(noticeTimer);
    noticeText = text;
    paintStatus();
    noticeTimer = timers.set(() => { noticeTimer = null; noticeText = null; menu.mode(footerText()); paintStatus(); }, NOTICE_MS);
  };
  // 呼叫會回傳一句話的處理函式，把那句話顯示在頁尾；丟錯顯示「操作失敗」
  const say = async (name, ...args) => {
    if (typeof handlers[name] !== 'function') return;
    const mine = opens;
    let text;
    try { text = await handlers[name](...args); } catch (err) { console.error('[shell] 選單操作出錯', err); text = '操作失敗'; }
    if (typeof text === 'string' && text && isOpen && mine === opens) notice(text);
  };

  // 存檔變成沒保存：頁尾換成警告；設定頁那一行和離開確認頁正在顯示的話，文字馬上換。
  // 只改文字，不重畫整頁（重畫會讓按鈕失去焦點、滑桿拖到一半斷掉）
  const refreshVolatile = () => {
    if (noticeTimer === null) menu.mode(footerText()); // 正在顯示別的訊息就等它過了，會換回警告
    paintStatus();
    if (page === 'settings') {
      const line = dialog.querySelector('[data-save-line]');
      if (line) line.textContent = saveLineText({ persistent: false, backup: lastBackup, fallback: state.saveNote });
      loadBackup(); // 備份狀態也重讀一次
    }
    if (page === 'home') {
      const el = dialog.querySelector('[data-home-save]');
      if (el) el.textContent = VOLATILE_NOTE;
      homeWarned = true;
    }
  };

  // 「重新讀取」只更新那一塊文字，不重畫整頁。讀不到顯示「現在讀不到」
  const validAlmanac = (d) => d && typeof d === 'object' && (d.snapshot === null || (d.snapshot && typeof d.snapshot === 'object')) && Array.isArray(d.forecast);
  const refreshAlmanac = async () => {
    const mine = ++almanacLoads;
    const data = await ask('loadAlmanac');
    if (stale(mine, almanacLoads, 'dev')) return;
    const text = dialog.querySelector('[data-almanac-text]');
    if (validAlmanac(data)) {
      state = { ...state, dev: { ...state.dev, almanac: data } }; // 切分頁再回來時要是新的
      if (text) text.textContent = almanacLines(data.snapshot, data.forecast).join('\n');
    } else if (text) text.textContent = '現在讀不到';
  };

  const selectCategory = (id) => {
    if (!CATEGORIES.some(([key]) => key === id) || (inventory.status !== 'ok' && inventory.status !== 'empty')) return;
    category = id;
    const list = dialog.querySelector('[data-inv-list]');
    if (list) list.innerHTML = itemList(inventory, id, locale);
    for (const b of dialog.querySelectorAll('[data-cat]')) b.setAttribute('aria-pressed', String(b.dataset.cat === id));
  };

  const show = (next) => {
    page = next;
    if (TAB_PAGES.includes(page)) lastTab = page;
    const volatile = volatileNow();
    homeWarned = page === 'home' && volatile;
    const common = { info: footerText(), animate: !prefs.quiet };
    if (page === 'storage') loadInventory();
    else if (Object.hasOwn(CONTENT_PAGES, page)) loadContent(page);
    else if (page === 'help') draw({ ...common, id: 'help', heading: ['操作手冊', 'MANUAL'], html: helpPage(), nav: false, hasBack: true });
    else if (page === 'home') draw({ ...common, id: 'home', heading: ['返回百層觀測塔', 'EXIT'], html: homePage(state, volatile), nav: false, hasBack: true });
    else if (page === 'dev') draw({ ...common, id: 'dev', html: devPage(state.dev, userAgent), nav: true });
    else {
      const unused = unusedSettings(state.usesSettings, state.legacyFrame);
      const legacyNote = unused.note === null ? '' : `<p class="shell-note shell-legacy-note">${esc(unused.note)}</p>`;
      draw({ ...common, id: 'settings', html: legacyNote + lib.settingsPanel(prefs, { localized: !!locale }) + shellSettings(state, volatile, locale), nav: true });
      markUnused(unused.keys);
    }
    hideExtras();
    if (page === 'settings') loadBackup();
  };
  const focus = (selector) => dialog.querySelector(selector)?.focus();
  // 「返回」和「關閉」分開：返回只在子頁有作用（回設定頁並回傳 true），關閉一律關掉整個選單
  const back = () => {
    if (!isOpen || (page !== 'help' && page !== 'home')) return false;
    const from = page;
    show('settings');
    focus(`[data-action=${from}]`);
    return true;
  };

  // 只更新畫面上的狀態，不重畫整頁：重畫會讓滑桿拖到一半斷掉、按鈕失去焦點
  const change = (key, value) => {
    prefs[key] = value;
    lib.syncSettings(dialog, prefs);
    hideExtras(); // syncSettings 會把「觀測工具」再顯示出來
    call('onSetting', MENU_TO_SETTING[key], value);
  };

  dialog.addEventListener('click', (e) => {
    const target = e.target.closest?.('[data-action]');
    const action = target?.dataset.action;
    if (!action) return;
    const value = action.slice(action.indexOf('-') + 1);
    if (action === 'close') call('onResume');
    else if (action.startsWith('quality-') && QUALITIES.has(value)) change('quality', value);
    else if (action.startsWith('toggle-') && SWITCHES.has(value)) change(value, !prefs[value]);
    else if (action === 'help') { show('help'); focus('.back'); }
    else if (action === 'home') { show('home'); focus('.shell-stay'); } // 焦點放「留下」，誤按 Enter 不會離開
    else if (action === 'back') back();
    else if (TAB_PAGES.includes(action) && (action !== 'dev' || state.dev)) show(action);
    else if (action === 'inv-cat' && page === 'storage') selectCategory(target.dataset.cat);
    else if (action === 'crystal-travel' && page === 'storage' && category === 'consumable') {
      const dest = inventory.crystalRoutes?.[Number(target.dataset.index)];
      if (dest) say('onCrystalTravel', dest);
    }
    else if (action === 'backup-export') exportBackup();
    else if (action === 'almanac-refresh' && state.dev) refreshAlmanac();
    else if (action === 'grant-test-items' && state.dev?.canGrant === true) say('onGrantTestItems');
    else if (action === 'home-yes' && page === 'home') {
      // 離開前再查一次：確認頁還沒顯示警告、但現在其實沒保存，就先換成警告，焦點留在離開鈕，要再按一次才離開
      if (volatileNow() && !homeWarned) { refreshVolatile(); focus('[data-action=home-yes]'); } else call('onHome');
    }
    else if (action === 'touch-layout') call('onTouchLayout');
    else if (action === 'travel') {
      const destination = state.dev?.destinations[Number(target.dataset.index)];
      if (destination && !destination.current) call('onTravel', destination);
    } else if (action === 'esc-rule' && state.dev && ESC_RULES.some(([id]) => id === target.dataset.rule)) {
      const { rule } = target.dataset;
      state = { ...state, dev: { ...state.dev, escMode: rule } }; // 切分頁再回來時要是新的
      call('onEscMode', rule);
      for (const b of dialog.querySelectorAll('[data-rule]')) b.setAttribute('aria-pressed', String(b.dataset.rule === rule));
      const current = dialog.querySelector('[data-esc-rule-line]');
      if (current) current.textContent = ruleLine(rule, userAgent);
    } else if (action === 'esc-log-clear' && state.dev) {
      state = { ...state, dev: { ...state.dev, escLog: [] } };
      call('onEscLogClear');
      const list = dialog.querySelector('[data-esc-log]');
      if (list) list.textContent = ESC_LOG_EMPTY;
    }
  });

  const onLevel = (e) => {
    if (e.target?.matches?.('[data-shell-language]')) {
      if (e.type === 'change') locale?.setLocale(e.target.value);
      return;
    }
    const slider = e.target.closest?.('[data-level]');
    const key = slider?.dataset.level;
    if (!LEVELS.has(key)) return;
    lib.paintVolume(slider);
    prefs[key] = Number(slider.value);
    call('onSetting', MENU_TO_SETTING[key], prefs[key] / 100);
  };
  dialog.addEventListener('input', onLevel);
  dialog.addEventListener('change', onLevel);

  // 手機的返回鍵，或瀏覽器自己處理的 Esc：在子頁回上一頁，其他情況由主程式決定怎麼關
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); if (!back()) call('onResume'); });
  // 瀏覽器仍然自己關掉時，把操作交還場景。事件是晚一步送到的，期間又打開就不算
  dialog.addEventListener('close', () => { if (isOpen && !dialog.open) call('onResume'); });

  return {
    open(next) {
      state = next;
      prefs = toPrefs(state.settings);
      category = 'equipment';
      opens += 1;
      const key = `${state.floorLabel}|${state.dev ? 'dev' : ''}`;
      if (!menu || frameKey !== key) {
        frameKey = key;
        const tabs = {
          profile: ['角色', 'CHARACTER'], storage: ['物品', 'ITEMS'], journal: ['任務', 'QUESTS'], map: ['地圖', 'MAP'], settings: ['設定', 'SYSTEM'],
          ...(state.dev ? { dev: ['開發', 'DEV'] } : {}),
        };
        menu = lib.createMenu(dialog, tabs, state.floorLabel);
        refreshLocale();
        // 共用選單的標題用固定的 id，樓層自己也用共用選單時同一頁會有兩個，換成主程式專用的。
        // body-panel 這個 id 樣式表有用到，不能改
        const heading = dialog.querySelector('#heading');
        if (heading) heading.id = 'shell-menu-heading';
        dialog.setAttribute('aria-labelledby', 'shell-menu-heading');
        // 外框重建後內容區是新的，狀態列重新插回去；頁尾的文字格標成 status，不然讀螢幕的軟體不會唸
        dialog.querySelector('#body-panel')?.before(status);
        const footerText = dialog.querySelector('footer span');
        footerText?.setAttribute('role', 'status');
        footerText?.setAttribute('aria-live', 'polite');
      }
      status.textContent = '';
      show(lastTab === 'dev' && !state.dev ? 'storage' : lastTab);
      if (!dialog.open) dialog.showModal();
      isOpen = true;
      // 上面畫頁時對話框還沒打開，頁尾量不到，這裡再補一次
      win?.removeEventListener?.('resize', onResize); // 不能每開一次多掛一個
      win?.addEventListener?.('resize', onResize);
      paintStatus();
    },
    close() {
      if (!isOpen) return;
      isOpen = false;
      timers.clear(noticeTimer);
      noticeTimer = null;
      noticeText = null;
      win?.removeEventListener?.('resize', onResize);
      status.textContent = ''; // 不能留到下一次打開
      dialog.close();
    },
    back,
    // 存檔服務通知有變化時由主程式呼叫。選單沒開時什麼都不做；只有現在沒保存才要改畫面
    saveChanged() {
      if (isOpen && volatileNow()) refreshVolatile();
    },
    get isOpen() { return isOpen; },
    setHandlers(h) { handlers = h; },
  };
}
