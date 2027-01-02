// Floor 95 shared UI wiring: menu, status bar, quest log, shop, save.
// Shared modules stay under ../../shared/; this file only connects them for the blank map.
import { createMenu, settingsPanel, syncSettings, paintVolume } from '../../shared/aincrad-ui/menu.js';
import { createStatusHud } from '../../shared/status-hud/status-hud.js';
import { defineQuests, createQuestLog } from '../../shared/quest-log/quest-log.js';
import { createShop } from '../../shared/shop/shop.js';
import { openSave, hpMax } from '../../shared/aincrad-save/save.js';

const FLOOR = 95;
const PREFS_KEY = 'floor-095-prefs';
const defaults = { quality: 'auto', skip: false, quiet: false, muted: false, effects: 80, ambient: 80, show: false, radar: false };

function loadPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return { ...defaults };
    const out = { ...defaults };
    for (const k of Object.keys(defaults)) if (k in raw) out[k] = raw[k];
    return out;
  } catch {
    return { ...defaults };
  }
}

function savePrefs(prefs) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
}

const QUEST_LIST = [
  {
    floor: FLOOR,
    id: 'walk-the-rim',
    title: '沿牆走一圈',
    steps: [
      { id: 'leave-spawn', text: '離開出生點，走到半徑 100 m 以外' },
      { id: 'near-wall', text: '靠近外牆，距離邊緣約 30 m 以內' },
      { id: 'report', text: '打開任務紀錄確認進度' },
    ],
  },
];
const QUEST_DEFS = defineQuests(QUEST_LIST);

const ITEM_NAMES = {
  water_ration: '水糧',
  rope: '繩索',
  flare: '信號彈',
};

/**
 * Wire the five shared modules into Floor 95.
 * @param {{ walk: { keys: Set<string> }, getPosition: () => number[], setPosition: (x:number,z:number)=>void, getHeading?: () => number, setHeading?: (h:number)=>void }} host
 */
export async function mountFloor95Ui(host) {
  const prefs = loadPrefs();
  const START_BAG = { water_ration: 1, rope: 0, flare: 0 };
  const bag = { ...START_BAG };
  // 餘額只來自 player.col。floor095_world.col 與 flag_f095_col 是舊值，不再讀寫。
  let col = 200;
  const SHOP_ID = 'f095-dock';
  const SHOP_SHELF = {
    water_ration: { price: 20, stock: 20 },
    rope: { price: 45, stock: 8 },
    flare: { price: 60, stock: 5 },
  };

  function copyBag(src) {
    const out = {};
    if (!src || typeof src !== 'object') return out;
    for (const [id, n] of Object.entries(src)) {
      if (Number.isFinite(n)) out[id] = n;
    }
    return out;
  }

  function bagInventory(target) {
    return {
      count: (id) => target[id] ?? 0,
      canAdd: (id, n) => (target[id] ?? 0) + n <= 99,
      add(id, n) {
        if (!this.canAdd(id, n)) return false;
        target[id] = (target[id] ?? 0) + n;
        return true;
      },
      remove(id, n) {
        if ((target[id] ?? 0) < n) return false;
        target[id] -= n;
        if (!target[id]) delete target[id];
        return true;
      },
    };
  }

  function replaceBag(next) {
    for (const k of Object.keys(bag)) delete bag[k];
    Object.assign(bag, next);
  }

  let loadedShop = null;
  let saveApi = null;
  let saveStatus = 'empty';
  let player = { handle: 'Kirito', level: 1, hp: hpMax(1), hp_max: hpMax(1), col: 200 };

  try {
    saveApi = openSave({ floor: FLOOR, handle: 'Kirito' });
    const loaded = await saveApi.load();
    saveStatus = loaded.status;
    if (loaded.doc?.player) {
      player = { ...player, ...loaded.doc.player };
      col = Number.isFinite(player.col) ? player.col : col;
    }
    const world = loaded.doc?.floor095_world;
    if (world && typeof world === 'object') {
      if (Array.isArray(world.position) && world.position.length >= 3) {
        host.setPosition(world.position[0], world.position[2]);
      }
      if (typeof world.heading === 'number') host.setHeading?.(world.heading);
      if (world.bag && typeof world.bag === 'object') replaceBag(copyBag(world.bag));
      if (world.shop) loadedShop = world.shop;
    }
  } catch (err) {
    console.warn('Floor 95: shared save unavailable', err);
    saveStatus = 'unavailable';
  }

  function latestWorld(w) {
    const prev = w.world();
    return prev && typeof prev === 'object' && !Array.isArray(prev) ? { ...prev } : {};
  }

  // 用存檔內容更新畫面：餘額只讀 player.col，行囊與商店庫存讀本層 floor095_world。
  function applySavedDoc(doc) {
    if (!doc || typeof doc !== 'object') return;
    if (doc.player && typeof doc.player === 'object') {
      player = { ...player, ...doc.player };
      col = Number.isFinite(player.col) ? player.col : 0;
    }
    const world = doc.floor095_world;
    if (world && typeof world === 'object') {
      if (world.bag && typeof world.bag === 'object') replaceBag(copyBag(world.bag));
      if (world.shop) shop.load(world.shop);
    }
  }

  // 手動存檔與 pagehide：只把本層的位置、朝向合併進最新的本層狀態。
  // 不回寫記憶體裡的舊行囊，也不用差額調整 player.col。
  async function persist(reason = 'manual') {
    if (!saveApi) return { ok: false, persistent: false, reason: 'no-save' };
    const pos = host.getPosition();
    const heading = host.getHeading?.() ?? 0;
    try {
      const result = await saveApi.patch((w) => {
        w.enterFloor({ scene: 'water-map', safePoint: 'spawn' });
        const world = latestWorld(w);
        w.setWorld({
          ...world,
          position: pos,
          heading,
          savedReason: reason,
          at: Date.now(),
        });
        w.setFlag('flag_f095_visited', true);
      });
      if (result?.ok && result.doc) applySavedDoc(result.doc);
      if (result?.ok && result.persistent === true) saveStatus = 'ok';
      else if (result?.ok) saveStatus = 'not-persistent';
      return result ?? { ok: false, persistent: false, reason: 'no-result' };
    } catch (err) {
      console.warn('Floor 95: save failed', err);
      return { ok: false, persistent: false, reason: String(err && err.message ? err.message : err) };
    }
  }

  const questLog = createQuestLog({ quests: QUEST_DEFS });
  try { await questLog.accept(FLOOR, 'walk-the-rim'); } catch { /* already accepted */ }

  let openPanel = null;

  async function syncQuests() {
    const [x, , z] = host.getPosition();
    const r = Math.hypot(x, z);
    const next = questLog.next(FLOOR, 'walk-the-rim');
    if (next?.id === 'leave-spawn' && r >= 100) await questLog.advance(FLOOR, 'walk-the-rim', 'leave-spawn');
    else if (next?.id === 'near-wall' && r >= 620) await questLog.advance(FLOOR, 'walk-the-rim', 'near-wall');
    else if (next?.id === 'report' && openPanel === 'journal') await questLog.advance(FLOOR, 'walk-the-rim', 'report');
  }

  // 畫面用的商店只負責顯示庫存。真正的購買在 purchase() 裡，用最新存檔建立暫用商店。
  const shop = createShop({
    id: SHOP_ID,
    shelf: SHOP_SHELF,
    now: () => Date.now(),
    wallet: { col: () => col, add: () => true },
    inventory: bagInventory(bag),
    persist: () => true,
  });
  if (loadedShop) shop.load(loadedShop);

  // 購買：扣款與拿到物品在同一次同步 patch 裡完成，失敗就整筆取消。
  async function purchase(id) {
    if (!saveApi) return { ok: false, reason: 'no-save' };
    try {
      const result = await saveApi.patch((w) => {
        const world = latestWorld(w);
        const latestBag = world.bag && typeof world.bag === 'object' ? copyBag(world.bag) : { ...START_BAG };
        const wallet = {
          col: () => w.get().player.col ?? 0,
          add(n) {
            if (w.addCol(n) !== true) throw new Error('addCol failed');
            return true;
          },
        };
        const tmpShop = createShop({
          id: SHOP_ID,
          shelf: SHOP_SHELF,
          now: () => Date.now(),
          wallet,
          inventory: bagInventory(latestBag),
          // 商店的 persist 只接受同步結果；存檔由外層的 patch 負責，這裡不接非同步 patch。
          persist: () => true,
        });
        if (world.shop) tmpShop.load(world.shop);
        // buy() 自己扣一次款；這裡不再另外扣。
        const bought = tmpShop.buy(id, 1, { txId: 'buy-' + id + '-' + Date.now() });
        if (!bought?.ok) throw new Error(bought?.reason || 'purchase failed');
        w.setWorld({
          ...world,
          bag: { ...latestBag },
          shop: tmpShop.toJSON(),
        });
        return bought;
      });
      if (result?.ok && result.doc) applySavedDoc(result.doc);
      return result ?? { ok: false, reason: 'no-result' };
    } catch (err) {
      console.warn('Floor 95: purchase failed', err);
      return { ok: false, reason: String(err && err.message ? err.message : err) };
    }
  }

  const status = createStatusHud({
    name: '95F',
    labels: { currency: 'Col', fold: 'H 說明' },
    foldKey: '', // H 由 map.js 統一控制右下操作說明。
  });

  function questObjective() {
    const next = questLog.next(FLOOR, 'walk-the-rim');
    if (!next) return '任務完成';
    return next.text;
  }

  function paintStatus(extra = {}) {
    // 只隱藏畫面上的任務提示；任務紀錄仍使用 questObjective()。
    const saveText = saveStatus === 'ok' || saveStatus === 'empty' ? '存檔就緒' : '存檔：' + saveStatus;
    const saveNode = document.getElementById('controls-save-status');
    if (saveNode && saveNode.textContent !== saveText) saveNode.textContent = saveText;
    status.render({
      objective: '',
      hints: [],
      status: '',
      place: '第 95 層 · 星海皓月之下',
      hp: { now: player.hp, max: player.hp_max },
      growth: { level: player.level, exp: 0, need: 0 },
      // wallet hidden on status HUD; col kept for shop/save
      ...extra,
    });
  }
  paintStatus();

  let sheet = document.getElementById('window');
  if (!sheet) {
    sheet = document.createElement('dialog');
    sheet.id = 'window';
    document.body.appendChild(sheet);
  }
  const tabs = {
    profile: ['角色', 'STATUS'],
    journal: ['日誌', 'JOURNAL'],
    shop: ['商店', 'SHOP'],
    settings: ['設定', 'SYSTEM'],
  };
  const menu = createMenu(sheet, tabs, '95');

  function profileHtml() {
    const items = Object.entries(bag).map(([id, n]) => `${ITEM_NAMES[id] || id} ×${n}`).join('、') || '空';
    return `<p class="who"><b>${player.handle}</b><small>第 95 層 · 水面地圖</small></p>
      <p>HP ${player.hp} / ${player.hp_max}　Lv. ${player.level}　Col ${col}</p>
      <p>行囊：${items}</p>
      <p>存檔狀態：${saveStatus}</p>
      <p><button type="button" data-action="save-now">立即存檔</button></p>`;
  }

  function journalHtml() {
    const q = QUEST_DEFS.get('f095:walk-the-rim');
    const state = questLog.state(FLOOR, 'walk-the-rim');
    const entry = questLog.entries().find((e) => e.id === 'walk-the-rim');
    const done = entry?.done ?? 0;
    const steps = q.steps.map((s, i) => {
      const cls = i < done ? 'done' : (i === done && state !== 'done' ? 'now' : '');
      return `<li class="${cls}">${s.text}</li>`;
    }).join('');
    return `<p class="now">${questObjective()}</p>
      <section class="quest"><h3>${q.title}<small> ${state}</small></h3><ul>${steps}</ul></section>
      ${questLog.warning ? `<p>${questLog.warning}</p>` : ''}`;
  }

  function shopHtml() {
    const rows = Object.keys(ITEM_NAMES).map((id) => {
      const q = shop.quote(id);
      const stock = shop.stock(id);
      return `<p><b>${ITEM_NAMES[id]}</b>　售價 ${q.buy ?? '—'} Col　庫存 ${stock}
        <button type="button" data-action="buy" data-item="${id}" ${stock <= 0 ? 'disabled' : ''}>購買</button></p>`;
    }).join('');
    const items = Object.entries(bag).map(([id, n]) => `${ITEM_NAMES[id]} ×${n}`).join('、') || '空';
    return `<p>碼頭雜貨 · 身上 Col：${col}</p>${rows}<p>行囊：${items}</p>`;
  }

  function show(id = 'profile') {
    openPanel = id;
    let html = '';
    if (id === 'profile') html = profileHtml();
    else if (id === 'journal') html = journalHtml();
    else if (id === 'shop') html = shopHtml();
    else if (id === 'settings') html = settingsPanel(prefs);
    menu.render({ id, html, info: '第 95 層' });
    if (!sheet.open) sheet.showModal();
    syncQuests().then(() => paintStatus());
  }

  function closeMenu() {
    if (sheet.open) sheet.close();
    openPanel = null;
  }

  sheet.addEventListener('click', (e) => {
    const btn = e.target.closest?.('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'close') { closeMenu(); return; }
    if (action === 'back') { closeMenu(); return; }
    // createMenu puts the tab id on data-action (profile/journal/shop/settings).
    if (Object.prototype.hasOwnProperty.call(tabs, action)) { show(action); return; }
    if (action?.startsWith('quality-')) {
      prefs.quality = action.slice(8);
      savePrefs(prefs);
      syncSettings(sheet, prefs);
      return;
    }
    if (action?.startsWith('toggle-')) {
      const key = action.slice(7);
      if (key in prefs && typeof prefs[key] === 'boolean') {
        prefs[key] = !prefs[key];
        savePrefs(prefs);
        syncSettings(sheet, prefs);
      }
      return;
    }
    if (action === 'buy') {
      const id = btn.dataset.item;
      purchase(id).then(() => {
        show('shop');
        paintStatus();
      });
      return;
    }
    if (action === 'save-now') {
      persist('manual').then((r) => {
        show('profile');
        // 只有寫入成功且確實保存時才說已存檔。
        if (r?.ok === true && r?.persistent === true) paintStatus({ message: '已存檔' });
        else paintStatus({ message: '未存檔' });
      });
    }
  });
  sheet.addEventListener('input', (e) => {
    if (e.target.matches?.('input[type=range]')) paintVolume(e.target);
  });
  sheet.addEventListener('change', (e) => {
    const input = e.target;
    if (!input.matches?.('input[type=range][data-vol]')) return;
    prefs[input.dataset.vol] = Number(input.value);
    savePrefs(prefs);
  });
  sheet.addEventListener('close', () => { openPanel = null; });

  // 選單、任務、商店與存檔的操作說明集中在 #controls-common。

  function typingInField(e) {
    if (e.isComposing) return true;
    const target = e.target;
    if (!(target instanceof Element)) return false;
    return target.isContentEditable || !!target.closest('input, textarea, select, [contenteditable]');
  }

  function onKey(e) {
    if (e.repeat) return;
    // 登入框等輸入中：M、J、B、Esc 不攔截，讓字打得進去。
    if (typingInField(e)) return;
    if (e.code === 'Escape') {
      if (sheet.open) { closeMenu(); e.preventDefault(); }
      else { show('profile'); e.preventDefault(); }
      return;
    }
    if (sheet.open) return;
    if (e.code === 'KeyM') { show('profile'); e.preventDefault(); }
    else if (e.code === 'KeyJ') { show('journal'); e.preventDefault(); }
    else if (e.code === 'KeyB') { show('shop'); e.preventDefault(); }
  }
  window.addEventListener('keydown', onKey);
  const onHide = () => { persist('pagehide'); };
  window.addEventListener('pagehide', onHide);

  return {
    menu: { show, close: closeMenu, get open() { return !!sheet.open; } },
    questLog,
    shop,
    status,
    prefs,
    get col() { return col; },
    get bag() { return { ...bag }; },
    get saveStatus() { return saveStatus; },
    persist,
    tick() { syncQuests(); paintStatus(); },
    dispose() {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pagehide', onHide);
      status.dispose?.();
      saveApi?.close?.();
    },
  };
}
