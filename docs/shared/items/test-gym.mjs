import { memoryAdapter, openSave } from '../aincrad-save/save.js';
import { deriveStats } from '../stats/stats-core.js';
import { loadItemCatalog } from './catalog.mjs';
import { createCrystalEngine, newCrystalOperation } from './crystals.mjs';

const $ = id => document.getElementById(id);
const teleport = 'item-crystal-teleport';
const heal = 'item-crystal-healing';
const messages = {
  busy: '已有請求處理中', cancelled: '已取消載入', cooldown: '等操作完成再試',
  'travel-load-failed': '目的地載入失敗', 'travel-timeout': '目的地載入超時',
  'zone-blocked': '這裡是結晶無效區', 'invalid-destination': '目的地未到訪或不可轉移',
  'action-locked': '角色狀態鎖定結晶', 'already-there': '已經在目的地',
  empty: '沒有可用的結晶', 'no-effect': '目前無須回復',
};
const toneLabel = { ok: '成功', info: '資訊', warn: '警告', error: '阻擋' };

let catalog, rules;
let origin, destination, current, engine, replayEngine, last, actions = 0, statusFilter = 'all';

function status(text, tone = 'info') {
  const el = $('notice');
  el.textContent = text;
  el.dataset.tone = tone;
}

function formatTime() {
  return new Date().toTimeString().slice(0, 8);
}

function updateLogCount() {
  const count = $('log').querySelectorAll('.log-entry').length;
  $('log-count').textContent = count + ' 筆';
}

function log(text, tone = 'info', badge = toneLabel[tone] ?? '紀錄') {
  const list = $('log');
  list.querySelector('.log-empty')?.remove();
  const entry = document.createElement('li');
  entry.className = 'log-entry';
  entry.dataset.tone = tone;
  const time = document.createElement('time');
  time.className = 'log-time num';
  time.textContent = formatTime();
  const chip = document.createElement('span');
  chip.className = 'log-badge';
  chip.textContent = badge;
  const msg = document.createElement('span');
  msg.className = 'log-msg';
  msg.textContent = text;
  entry.append(time, chip, msg);
  list.prepend(entry);
  while (list.children.length > 30) list.lastElementChild.remove();
  updateLogCount();
}

async function showSave() {
  const { doc } = await origin.load();
  if (!doc) throw new Error('測試存檔讀取失敗');
  $('scene').textContent = current === 1 ? 'F001 起點之鎮' : 'F002 主城';
  $('stock').textContent = String(doc.inventory.crystals.teleport ?? 0);
  $('heals').textContent = String(doc.inventory.crystals.healing ?? 0);
  const { hp, hp_max: hpMax } = doc.player;
  $('health').textContent = hp + ' / ' + hpMax;
  const pct = hpMax > 0 ? Math.max(0, Math.min(100, (hp / hpMax) * 100)) : 0;
  const fill = $('hp-fill');
  if (fill) {
    fill.style.width = pct.toFixed(1) + '%';
    fill.dataset.zone = pct <= 25 ? 'danger' : pct <= 55 ? 'warn' : 'ok';
  }
  const resume = doc.progression.resume;
  $('resume').textContent = resume ? resume.floor + 'F / ' + resume.safe_point : '—';
  $('revision').textContent = '#' + doc.save_meta.rev;
}

function getContext(floor) {
  const scenario = $('scenario').value;
  return {
    floor, scene: floor === 1 ? 'start' : 'town',
    zoneTags: scenario === 'forbidden' ? ['field', 'anti_crystal_zone'] : ['field'],
    stats: { state: { sp: 20, exhausted: false }, rules, derived: deriveStats({
      level: 1, statuses: scenario === 'locked' ? ['paralysis'] : [],
    }, rules) },
  };
}

function prepare(_, { signal }) {
  const scenario = $('scenario').value;
  return new Promise((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(new Error('cancelled')); };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      if (scenario === 'failure') { reject(new Error('load failed')); return; }
      resolve({ ready: true, save: destination, arrive() { current = 2; engine = createEngine(destination, 2); }, discard() {} });
    }, scenario === 'slow' ? 2400 : 450);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
  });
}

function createEngine(save, floor, useLiveContext = true) {
  return createCrystalEngine({
    save, catalog, getContext: () => getContext(useLiveContext ? current : floor),
    findDestination: id => id === 'town' ? {
      floor: 2, scene: 'town', safePoint: 'gate', town: true, visited: $('scenario').value !== 'unvisited', unlocked: true,
    } : null,
    prepareTravel: prepare, timeoutMs: 1000, healAmount: () => 160,
  });
}

async function reset() {
  if (actions || !$('seed').reportValidity()) return;
  const qty = Number($('seed').value);
  if (!Number.isSafeInteger(qty) || qty < 0 || qty > 20) { status('請輸入 0–20 個結晶。', 'warn'); return; }
  const adapter = memoryAdapter();
  origin?.close();
  destination?.close();
  const storageOptions = { adapter, legacy: null, channel: null, mirror: false, storage: null, dev: false };
  origin = openSave({ floor: 1, ...storageOptions });
  destination = openSave({ floor: 2, ...storageOptions });
  await origin.patch(w => {
    w.addCrystals('teleport', qty);
    w.addCrystals('healing', 2);
    w.setPlayer({ hp: 100 });
    w.clearBoss();
    w.enterFloor({ scene: 'start', safePoint: 'square' });
  });
  current = 1;
  engine = createEngine(origin, 1);
  replayEngine = createEngine(origin, 1, false);
  last = null;
  $('replay').disabled = true;
  $('cancel').disabled = true;
  const empty = document.createElement('li');
  empty.className = 'log-empty';
  empty.textContent = '尚未執行操作，點擊左側按鈕開始驗證。';
  $('log').replaceChildren(empty);
  updateLogCount();
  await showSave();
  status('測試就緒。可用「連點 10 次」驗證只受理一筆。', 'info');
}

async function run(item, repeat = false, burst = false) {
  const operation = repeat ? last : newCrystalOperation();
  if (!operation) return;
  if (item === teleport && !repeat) {
    last = operation;
    $('replay').disabled = false;
  }
  const e = repeat ? replayEngine : engine;
  actions++;
  $('reset').disabled = true;
  $('cancel').disabled = item !== teleport || repeat;
  const options = { operation, ...(item === teleport ? { destinationId: 'town' } : {}) };
  try {
    const requests = Array.from({ length: burst ? 10 : 1 }, () => e.use(item, options));
    if (item === teleport && !repeat) status('正在準備目的地…', 'busy');
    const results = await Promise.all(requests);
    const first = results[0];
    const ignored = results.slice(1).filter(result => result.reason === 'busy').length;
    const tone = first.ok ? (first.duplicate ? 'info' : 'ok')
      : (first.reason === 'cancelled' || first.reason === 'no-effect' ? 'warn' : 'error');
    const badge = first.ok ? (first.duplicate ? '防重' : '成功')
      : (first.reason === 'cancelled' ? '取消' : first.reason === 'no-effect' ? '無效' : '阻擋');
    const message = first.ok ? first.duplicate ? '這筆已結算，沒有再次扣物。' : '成功提交，剩餘 ' + first.remaining + ' 個。'
      : (messages[first.reason] ?? first.reason) + '。';
    const summary = message + (ignored ? ' 擋下 ' + ignored + ' 次連點。' : '');
    status(summary, tone);
    log(summary, tone, badge);
    await showSave();
  } catch (error) {
    status('測試出錯：' + error.message, 'error');
    log('測試出錯：' + error.message, 'error', '錯誤');
  } finally {
    actions--;
    if (actions === 0) {
      $('reset').disabled = false;
      $('cancel').disabled = true;
    }
  }
}

function renderCatalog() {
  const query = $('search').value.trim().toLowerCase();
  const allEntries = Object.entries(catalog.items);
  const filtered = allEntries.filter(([id, item]) => {
    if (statusFilter !== 'all' && (item.status ?? 'unclassified') !== statusFilter) return false;
    if (!query) return true;
    return [id, item.name_zh, item.name_en, item.name_ja, item.category].some(text => text?.toLowerCase().includes(query));
  });
  const shown = filtered.slice(0, 24);
  $('catalog-count').textContent = allEntries.length + ' 筆';
  $('results-meta').textContent = '符合 ' + filtered.length + ' / ' + allEntries.length + ' 筆'
    + (filtered.length > shown.length ? '（顯示前 ' + shown.length + ' 筆，請輸入關鍵字縮小範圍）' : '');
  if (!shown.length) {
    const empty = document.createElement('li');
    empty.className = 'results-empty';
    empty.textContent = '找不到符合條件的物品，請調整搜尋關鍵字或狀態篩選。';
    $('results').replaceChildren(empty);
    return;
  }
  const entries = shown.map(([id, item]) => {
    const li = document.createElement('li');
    li.className = 'item-card';

    const main = document.createElement('div');
    main.className = 'item-main';
    const name = document.createElement('span');
    name.className = 'item-name';
    name.textContent = item.name_zh ?? item.name_en ?? id;
    main.append(name);
    if (item.name_zh && item.name_en) {
      const sub = document.createElement('span');
      sub.className = 'item-sub';
      sub.textContent = item.name_en;
      main.append(sub);
    }
    const tags = document.createElement('div');
    tags.className = 'item-tags';
    const idChip = document.createElement('span');
    idChip.className = 'id-chip';
    idChip.textContent = id;
    tags.append(idChip);
    if (item.category) {
      const cat = document.createElement('span');
      cat.className = 'cat-chip';
      cat.textContent = item.category;
      tags.append(cat);
    }
    main.append(tags);

    const side = document.createElement('div');
    side.className = 'item-side';
    const badge = document.createElement('span');
    const st = item.status ?? 'unclassified';
    badge.className = 'status-badge';
    badge.dataset.status = st;
    badge.textContent = st;
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'copy-btn';
    copy.textContent = '複製 ID';
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(id);
        copy.textContent = '已複製';
        setTimeout(() => { copy.textContent = '複製 ID'; }, 1200);
      } catch {
        status('無法存取剪貼簿：' + id, 'warn');
      }
    });
    side.append(badge, copy);

    li.append(main, side);
    return li;
  });
  $('results').replaceChildren(...entries);
}

async function main() {
  const embedded = $('test-data');
  if (embedded) ({ catalog, rules } = JSON.parse(embedded.textContent));
  else {
    [catalog, rules] = await Promise.all([loadItemCatalog(), fetch('../stats/stats-rules.json').then(response => {
      if (!response.ok) throw new Error('角色數值規則載入失敗');
      return response.json();
    })]);
  }
  $('use').addEventListener('click', () => run(teleport));
  $('burst').addEventListener('click', () => run(teleport, false, true));
  $('replay').addEventListener('click', () => run(teleport, true));
  $('heal').addEventListener('click', () => run(heal));
  $('cancel').addEventListener('click', () => { if (engine.cancel()) status('正在取消請求…', 'warn'); });
  $('reset').addEventListener('click', () => { reset().catch(error => status(error.message, 'error')); });
  $('search').addEventListener('input', renderCatalog);
  for (const pill of document.querySelectorAll('[data-status-filter]')) {
    pill.addEventListener('click', () => {
      statusFilter = pill.dataset.statusFilter;
      for (const other of document.querySelectorAll('[data-status-filter]')) {
        other.setAttribute('aria-pressed', String(other === pill));
      }
      renderCatalog();
    });
  }
  await reset();
  for (const id of ['use', 'burst', 'heal', 'reset']) $(id).disabled = false;
  renderCatalog();
}

main().catch(error => status(error.message + '。請先執行 python scripts/build_item_catalog.py --build。', 'error'));
