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

let catalog, rules;
let origin, destination, current, engine, replayEngine, last, actions = 0;

function status(text) { $('notice').textContent = text; }

function log(text) {
  const entry = document.createElement('li');
  entry.textContent = text;
  $('log').prepend(entry);
  if ($('log').children.length > 30) $('log').lastElementChild.remove();
}

async function showSave() {
  const { doc } = await origin.load();
  if (!doc) throw new Error('測試存檔讀取失敗');
  $('scene').textContent = current === 1 ? 'F001 起點之鎮' : 'F002 主城';
  $('stock').textContent = String(doc.inventory.crystals.teleport ?? 0);
  $('heals').textContent = String(doc.inventory.crystals.healing ?? 0);
  $('health').textContent = doc.player.hp + ' / ' + doc.player.hp_max;
  const resume = doc.progression.resume;
  $('resume').textContent = resume ? resume.floor + 'F / ' + resume.safe_point : '—';
  $('revision').textContent = doc.save_meta.rev;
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
  if (!Number.isSafeInteger(qty) || qty < 0 || qty > 20) { status('請輸入 0–20 個結晶。'); return; }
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
  $('log').replaceChildren();
  await showSave();
  status('測試就緒。可用「連點 10 次」驗證只受理一筆。');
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
    if (item === teleport && !repeat) status('正在準備目的地…');
    const results = await Promise.all(requests);
    const first = results[0];
    const ignored = results.slice(1).filter(result => result.reason === 'busy').length;
    const message = first.ok ? first.duplicate ? '這筆已結算，沒有再次扣物。' : '成功提交，剩餘 ' + first.remaining + ' 個。'
      : (messages[first.reason] ?? first.reason) + '。';
    const summary = message + (ignored ? ' 擋下 ' + ignored + ' 次連點。' : '');
    status(summary);
    log(summary);
    await showSave();
  } catch (error) {
    status('測試出錯：' + error.message);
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
  const results = Object.entries(catalog.items)
    .filter(([id, item]) => [id, item.name_zh, item.name_en, item.name_ja].some(text => text?.toLowerCase().includes(query)))
    .slice(0, 25);
  const entries = results.map(([id, item]) => {
    const li = document.createElement('li');
    li.textContent = (item.name_zh ?? item.name_en ?? id) + ' · ' + id + ' · ' + item.status;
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
  $('cancel').addEventListener('click', () => { if (engine.cancel()) status('正在取消請求…'); });
  $('reset').addEventListener('click', () => { reset().catch(error => status(error.message)); });
  $('search').addEventListener('input', renderCatalog);
  await reset();
  for (const id of ['use', 'burst', 'heal', 'reset']) $(id).disabled = false;
  renderCatalog();
}

main().catch(error => status(error.message + '。請先執行 python scripts/build_item_catalog.py --build。'));
