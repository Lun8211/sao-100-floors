// aincrad-save：F001–F099 共用存檔與背包層（依 #386 定案實作）
// AI-assisted（Claude Code），經 jeffery0103 校閱。純 ES module，無相依套件，瀏覽器與 Node 18+ 皆可執行。
//
// 原則：
// 1. 寫入前一律重新讀取最新存檔，在同一個交易裡改完寫回（IndexedDB 為原子交易）。
// 2. 每層只改自己的東西：自己的 flag_fNNN_*、自己的 floorNNN_world、這次新增或移除的物品。
// 3. 看不懂的欄位、別層的旗標和資料原樣保留，不刪、不重排。
// 4. 存檔無法解析或版本太新時，不寫入，交由玩家決定。
// 5. 舊鍵 sao_save_state 單向匯入、單向鏡像：只在共用存檔是空的時匯入一次，之後只往舊鍵寫，絕不回讀。
// 6. 旗標只由所屬樓層寫入（flag_fNNN_* 單一 owner，與 the-seed RFC-0002 的共用旗標規則相同），其他樓層只能讀。

export const WRITE_VERSION = '1.0'; // v1.1 欄位全是選填，v1.0 驗證器也會通過；版本字串何時改由站長決定
export const DB_NAME = 'aincrad-save';
export const STORE = 'saves';
export const SLOT = 'main';
export const LEGACY_KEY = 'sao_save_state';
export const EXPORT_KEY = 'last-export';
export const SWAP_KEY = 'main-swap'; // 換檔序號，說明見 swapNo
const OP_DEDUP_KEY = 'op_dedup';
const MAX_OPERATIONS = 256;
const MAX_OPERATION_MS = 5 * 60_000;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const REVOKE_DELAY_MS = 60000; // 下載網址延後撤銷，大檔下載才讀得完
export const CATEGORIES = ['equipment', 'consumable', 'material'];
// addKeyItem 帶 category 時，extra 只接受這些物品欄位
const KEY_ITEM_EXTRA = ['indestructible', 'durability', 'durability_max', 'enhance_level', 'crafted_by'];
// 預設鏡像的開關，改成 false 時全站一起停。第 15 層實機驗證後，是否及何時停止，由站長決定。
// false 時不再寫回舊鍵；共用存檔是空的時仍會從舊鍵匯入一次。
export const LEGACY_MIRROR = true;
// 給玩家看的提示放在 notices.js，層內存檔（floor-save.js）的樓層也用同一份
import { STORAGE_NOTICE, LEGACY_NOTICE, TEMP_NOTICE, REPLACED_NOTICE, ITEM_UID_NOTICE } from './notices.js';
export { STORAGE_NOTICE, LEGACY_NOTICE, TEMP_NOTICE, REPLACED_NOTICE, ITEM_UID_NOTICE };
export const EQUIP_SLOTS = ['main_hand', 'off_hand', 'coat_armor', 'boots', 'accessory'];
export const CRYSTALS = ['healing', 'antidote', 'teleport', 'corridor'];

const FLAG_RE = /^flag_f\d{3}_[a-z0-9_]+$/;
const WORLD_RE = /^floor\d{3}_world$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && v >= min && v <= max;
const isFlagValue = (v) => typeof v === 'boolean' || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));
const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------- 單件裝備的編號（inventory.items[].uid） ----------
// 讀取時不檢查：以前有人用過同名欄位的存檔照樣打得開。新寫入的、整份匯入的才檢查。
const isUid = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= 80;
// 消耗品、材料的同名欄位不當成編號。沒有分類的舊資料可能是裝備，要一起查重
const isGearLike = (it) => it.category === 'equipment' || !CATEGORIES.includes(it.category);
const isGear = (it) => it.category === 'equipment';
function randomId() {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  if (c?.getRandomValues) return [...c.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, '0')).join(''); // 不是 https 的網頁沒有 randomUUID
  throw new Error('no secure random source for uid');
}
// 在 patch 的交易裡呼叫，items 是剛讀到的最新內容。已經用過的重抽
function newUid(items) {
  for (let i = 0; i < 5; i++) {
    const id = randomId();
    if (!items.some((it) => it.uid === id)) return id;
  }
  throw new Error('could not get a unique uid');
}
// 編號有問題的裝備：[{ index, item_id, name_zh, uid, problem }]，problem 是 invalid（格式不對）、duplicate（重複）、quantity（一個編號有好幾件）
export function gearIssues(doc) {
  const items = doc?.inventory?.items ?? [], uses = new Map(), out = [];
  for (const it of items) if (isGearLike(it) && isUid(it.uid)) uses.set(it.uid, (uses.get(it.uid) ?? 0) + 1);
  items.forEach((it, index) => {
    if (it.uid === undefined || !isGearLike(it)) return;
    const problem = !isUid(it.uid) ? (isGear(it) ? 'invalid' : null) : uses.get(it.uid) > 1 ? 'duplicate' : it.qty !== 1 ? 'quantity' : null;
    if (problem) out.push({ index, item_id: it.item_id, ...(it.name_zh ? { name_zh: it.name_zh } : {}), uid: clone(it.uid), problem });
  });
  return out;
}
// 這幾個欄位只要有一個，就是要分開記的那一件，不和別件疊在一起
const SINGLE_FIELDS = ['durability', 'enhance_level', 'uid', 'durability_max'];
const isSingle = (o) => SINGLE_FIELDS.some((k) => k in o);
// 舊版模組只看 durability、enhance_level 決定能不能疊。有編號或上限的裝備兩個都沒有時補等級 0，還開著舊版的分頁就不會把別件疊上來。
// 沒有分類但標了 key_item: false 的也要補：舊版會把裝備疊進去並補上分類，原本的批號就變成有問題的編號
function keepApart(it) {
  const loose = !CATEGORIES.includes(it.category) && it.key_item === false;
  const marked = (loose ? it.uid !== undefined : isUid(it.uid)) || isInt(it.durability_max, 1);
  if ((isGear(it) || loose) && marked && !('durability' in it) && !('enhance_level' in it)) it.enhance_level = 0;
  return it;
}
const aboveMax = (it) => isInt(it.durability) && isInt(it.durability_max, 1) && it.durability > it.durability_max;
// 有給耐久或上限時才檢查；next 是改完的樣子，原本就有的怪值不擋無關的更新
function checkDurability(fields, next = fields) {
  if ('durability_max' in fields && !isInt(fields.durability_max, 1)) throw new TypeError('durability_max must be a positive integer');
  if ('durability' in fields && !isInt(fields.durability)) throw new TypeError('durability must be a non-negative integer');
  if (('durability' in fields || 'durability_max' in fields) && aboveMax(next))
    throw new RangeError('durability is above durability_max');
}
// 模組認得的物品欄位；其他的是樓層或別的程式自己的（外觀、客製）
const ITEM_FIELDS = ['item_id', 'qty', 'crafted_by', 'category', 'name_zh', 'name_en', 'indestructible', 'key_item', 'from_floor', 'obtained_at_iso', ...SINGLE_FIELDS];
const custom = (it) => Object.entries(it).filter(([k, v]) => v !== undefined && !ITEM_FIELDS.includes(k));
// 內容相同就算相同，不管欄位順序
const canon = (v) => JSON.stringify(v, (_, x) => (isObj(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const sameData = (a, b) => canon(a) === canon(b);
// 疊在一起會不會弄丟客製欄位：材料、消耗品只要沒有互相矛盾就能疊；其他的要完全相同
const sameLook = (it, extra) => {
  const a = Object.fromEntries(custom(it)), b = Object.fromEntries(custom(extra));
  return ['consumable', 'material'].includes(it.category ?? extra.category) ? Object.keys(b).every((k) => !(k in a) || sameData(a[k], b[k])) : sameData(a, b);
};

export function floorTag(n) {
  if (!isInt(n, 1, 100)) throw new RangeError(`floor must be 1–100, got ${n}`);
  return String(n).padStart(3, '0');
}

// systems/progression-curve.yaml 各幕 player_level_range 的下限
const ACT_ENTRY = [[10, 1], [20, 21], [30, 34], [40, 46], [50, 56], [60, 68], [75, 78], [85, 94], [95, 106], [100, 118]];
export const entryLevel = (floor) => ACT_ENTRY.find(([last]) => floor <= last)[1];
// systems/CORE_MECHANICS_SPEC.md §2 (#444)
export const hpMax = (lv) => Math.round(342 + (lv - 1) * 128.356 + Math.pow(lv - 1, 1.52) * 5.8);

export function createDefault(floor, handle = 'PLAYER', now = new Date()) {
  const tag = floorTag(floor);
  const level = entryLevel(floor);
  const hp = hpMax(level);
  return {
    schema_version: WRITE_VERSION,
    saved_at_iso: now.toISOString(),
    player: { handle, level, exp: 0, hp, hp_max: hp, col: 0, cursor_color: 'Green' },
    progression: { current_floor: floor, unlocked_floors: [1], cleared_bosses: [] }, // 只有 clearBoss() 會解鎖新樓層
    inventory: {
      equipped: Object.fromEntries(EQUIP_SLOTS.map((s) => [s, null])),
      items: [],
      crystals: {},
    },
    key_items: [],
    world_flags: {},
    save_meta: { rev: 0, created_by: `f${tag}`, placeholder_player: true },
  };
}

// ---------- 驗證：對照 systems/save-schema.json 的每個已定義欄位 ----------
// 不認得的欄位照樣保留；已定義的欄位（必填或選填）都要符合型別和範圍。
// 例外：schema_version 接受任何 1.x（較新的次版本照常讀寫並保留字串），schema 本身只列 1.0、1.1。
const FLOOR_TAG_RE = /^f\d{3}$/;
const REWARD_ID_RE = /^[a-z0-9][a-z0-9_.-]{0,63}$/; // 和任務日誌的任務 ID 同一套規則。只在寫入時檢查
const isStr = (v) => typeof v === 'string';
const isStrOrNull = (v) => v === null || typeof v === 'string';
const isArr = Array.isArray;
const isResume = (r) => isObj(r) && isInt(r.floor, 1, 100) && isStrOrNull(r.scene) && isStrOrNull(r.safe_point);
export function validate(d) {
  const e = [];
  const need = (ok, msg) => { if (!ok) e.push(msg); return ok; };
  const opt = (o, k, ok, msg) => { if (k in o) need(ok(o[k]), msg); };
  if (!isObj(d)) return ['not an object'];
  need(isStr(d.schema_version) && /^1\.\d+$/.test(d.schema_version), 'schema_version');
  opt(d, 'saved_at_iso', isStr, 'saved_at_iso');
  const p = d.player;
  if (need(isObj(p), 'player')) {
    need(isStr(p.handle), 'player.handle');
    need(isInt(p.level, 1, 150), 'player.level');
    for (const k of ['exp', 'hp', 'col']) need(isInt(p[k]), `player.${k}`);
    need(isInt(p.hp_max, 1), 'player.hp_max');
    need(['Green', 'Orange', 'Red'].includes(p.cursor_color), 'player.cursor_color');
    opt(p, 'guild_id', isStrOrNull, 'player.guild_id');
    if ('skill_slots' in p && need(isArr(p.skill_slots), 'player.skill_slots'))
      p.skill_slots.forEach((s, i) => need(isObj(s) && isStr(s.skill_id) && isInt(s.proficiency, 0, 1000), `player.skill_slots[${i}]`));
  }
  const g = d.progression;
  if (need(isObj(g), 'progression')) {
    need(isInt(g.current_floor, 1, 100), 'progression.current_floor');
    for (const k of ['unlocked_floors', 'cleared_bosses'])
      need(isArr(g[k]) && g[k].every((n) => isInt(n, 1, 100)), `progression.${k}`);
    opt(g, 'last_attack_bonuses', (v) => isArr(v) && v.every(isStr), 'progression.last_attack_bonuses');
    opt(g, 'resume', isResume, 'progression.resume');
  }
  const inv = d.inventory;
  if (need(isObj(inv), 'inventory')) {
    if (need(isObj(inv.equipped), 'inventory.equipped'))
      for (const s of EQUIP_SLOTS) opt(inv.equipped, s, isStrOrNull, `inventory.equipped.${s}`);
    if (need(isObj(inv.crystals), 'inventory.crystals'))
      for (const c of CRYSTALS) opt(inv.crystals, c, (v) => isInt(v), `inventory.crystals.${c}`);
    if (need(isArr(inv.items), 'inventory.items'))
      inv.items.forEach((it, i) => {
        const at = `inventory.items[${i}]`;
        if (!need(isObj(it) && isStr(it.item_id) && isInt(it.qty, 1), at)) return;
        opt(it, 'durability', (v) => isInt(v), `${at}.durability`); // uid、durability_max 在這裡不檢查，見 isUid
        opt(it, 'enhance_level', (v) => isInt(v, 0, 15), `${at}.enhance_level`);
        opt(it, 'crafted_by', isStrOrNull, `${at}.crafted_by`);
        opt(it, 'category', (v) => CATEGORIES.includes(v), `${at}.category`);
        for (const k of ['name_zh', 'name_en']) opt(it, k, isStr, `${at}.${k}`);
        for (const k of ['indestructible', 'key_item']) opt(it, k, (v) => typeof v === 'boolean', `${at}.${k}`);
      });
  }
  need(isObj(d.world_flags) && Object.values(d.world_flags).every(isFlagValue), 'world_flags');
  if ('key_items' in d && need(isArr(d.key_items), 'key_items'))
    d.key_items.forEach((k, i) => {
      const at = `key_items[${i}]`;
      if (!need(isObj(k) && isStr(k.item_id) && k.qty === 1, at)) return;
      opt(k, 'from_floor', (v) => isInt(v, 1, 100), `${at}.from_floor`);
      for (const f of ['obtained_at_iso', 'name_zh', 'name_en']) opt(k, f, isStr, `${at}.${f}`);
    });
  if ('save_meta' in d && need(isObj(d.save_meta), 'save_meta')) {
    const m = d.save_meta;
    opt(m, 'rev', (v) => isInt(v), 'save_meta.rev');
    for (const k of ['created_by', 'written_by']) opt(m, k, (v) => isStr(v) && FLOOR_TAG_RE.test(v), `save_meta.${k}`);
    for (const k of ['placeholder_player', 'placeholder_handle']) opt(m, k, (v) => typeof v === 'boolean', `save_meta.${k}`);
    for (const k of ['migrated_from', 'save_id', 'digest', 'legacy_digest', 'restarted_at']) opt(m, k, isStr, `save_meta.${k}`);
    if ('moved_old' in m && need(isObj(m.moved_old), 'save_meta.moved_old'))
      for (const [k, v] of Object.entries(m.moved_old)) need(FLOOR_TAG_RE.test(k) && isArr(v) && v.every((x) => isStr(x) && x), `save_meta.moved_old.${k}`);
    if ('key_item_log' in m && need(isArr(m.key_item_log) && m.key_item_log.length <= 50, 'save_meta.key_item_log'))
      m.key_item_log.forEach((x, i) => need(isObj(x) && isStr(x.item_id) && isStr(x.by) && FLOOR_TAG_RE.test(x.by) && isStr(x.reason) && isStr(x.at), `save_meta.key_item_log[${i}]`));
  }
  if ('reward_claims' in d && need(isObj(d.reward_claims), 'reward_claims'))
    for (const [k, v] of Object.entries(d.reward_claims)) need(FLOOR_TAG_RE.test(k) && isArr(v) && v.every((x) => isStr(x) && x), `reward_claims.${k}`);
  for (const k of Object.keys(d)) if (WORLD_RE.test(k)) need(isObj(d[k]), k);
  return e;
}

// 把原始字串分類：empty / ok / readonly（主版本較新）/ unusable（壞掉）。不會丟例外
export function inspect(raw) {
  if (raw == null) return { status: 'empty', doc: null };
  let doc;
  try { doc = JSON.parse(raw); } catch { return { status: 'unusable', reason: 'json', doc: null }; }
  const m = isObj(doc) && isStr(doc.schema_version) ? /^(\d+)\.(\d+)$/.exec(doc.schema_version) : null;
  if (!m) return { status: 'unusable', reason: 'schema_version', doc: null };
  if (Number(m[1]) > 1) return { status: 'readonly', reason: 'newer-major', doc };
  const errors = validate(doc);
  if (errors.length) return { status: 'unusable', reason: 'invalid', errors, doc: null };
  return { status: 'ok', doc };
}

// ---------- 讀取用的小工具（不需要開 session） ----------
export const getFlag = (doc, name) => doc?.world_flags?.[name];
// 第 floor 層的這份獎勵領過了沒（畫面顯示用；發獎一律走 w.claimReward）
export const isRewardClaimed = (doc, floor, id) => !!doc?.reward_claims?.[`f${floorTag(floor)}`]?.includes(id);
// 第 n 層是否已解鎖：第 1 層永遠開放；或已在 unlocked_floors；或第 n−1 層 Boss 已打倒
export function isUnlocked(doc, n) {
  floorTag(n);
  if (n === 1) return true;
  const p = doc?.progression;
  return !!(p?.unlocked_floors?.includes(n) || p?.cleared_bosses?.includes(n - 1));
}
// 開發、試玩用：網址帶 ?dev=1 時略過解鎖檢查，而且整個 session 只讀不寫
export const devFromURL = (search = globalThis.location?.search ?? '') => new URLSearchParams(search).get('dev') === '1';
// 沒有 key_item 欄位、也沒有分類的舊資料：來路不明，可能是劇情物品。有分類或有標記的不算
const isUntagged = (it) => !('key_item' in it) && !CATEGORIES.includes(it.category);
function legacyKeyIndex(items, id) {
  if (!Array.isArray(items)) return -1;
  const marked = items.findIndex((it) => it.item_id === id && it.key_item === true && it.qty >= 1);
  if (marked >= 0) return marked;
  return items.findIndex((it) => it.item_id === id && isUntagged(it) && it.qty >= 1);
}
export function hasKeyItem(doc, id) {
  if (doc?.key_items?.some((k) => k.item_id === id)) return true;
  // 過渡期：舊樓層可能把關鍵物品放在 inventory.items（標了 key_item: false、或已分類未標記的一般物品不算）
  return legacyKeyIndex(doc?.inventory?.items, id) >= 0;
}
// 建議的續玩位置：格式完整、而且記在存檔目前樓層的 resume 才算數；其他情況回 null
export function resumePoint(doc) {
  const p = doc?.progression;
  const r = p?.resume;
  if (!isResume(r) || r.floor !== p.current_floor) return null;
  return { floor: r.floor, scene: r.scene, safe_point: r.safe_point };
}
export function itemsByTab(doc) {
  const tabs = { equipment: [], consumable: [], material: [], uncategorized: [], key: clone(doc?.key_items || []) };
  for (const it of doc?.inventory?.items || []) {
    // 舊資料標了 key_item: true 又沒有分類 → 關鍵物品分頁；有分類的留在原分頁（畫面看 key_item 藏販售、丟棄）
    const home = tabs[it.category] ? it.category : it.key_item === true ? 'key' : 'uncategorized';
    tabs[home].push(clone(it));
  }
  tabs.crystals = clone(doc?.inventory?.crystals || {}); // 介面放在「消耗品」分頁
  return tabs;
}

// ---------- 寫入用的 Writer：只開放本層可以做的事 ----------
// fail：記下 once、claimReward 裡的錯誤。呼叫端就算把它吃掉，這次 patch 也不寫入
function makeWriter(doc, me, floor, log, fail) {
  let moving = false; // 正在 once 的 fn 裡
  let claiming = false; // 正在 claimReward 的 fn 裡
  const ownFlag = `flag_${me}_`;
  const ownWorld = `floor${me.slice(1)}_world`;
  const keyIds = () => new Set(doc.key_items.map((k) => k.item_id));
  // 關鍵物品有兩個位置：最上層 key_items[]，或舊資料在 inventory.items 標了 key_item: true
  const isKey = (id) => keyIds().has(id) || doc.inventory.items.some((it) => it.item_id === id && it.key_item === true);
  // 穿在身上的東西是否還在：劇情物品（含還沒標記、沒分類的舊資料），或背包裡分類為裝備的同 ID 物品
  const wearable = (id) => hasKeyItem(doc, id) || doc.inventory.items.some((it) => it.item_id === id && it.category === 'equipment');
  // 移除物品後呼叫（was：移除前的 wearable）。最後一件沒了，或同 ID 完全沒了，就在同一次寫入裡卸下
  const unequipGone = (id, was) => {
    if (wearable(id) || (!was && doc.inventory.items.some((it) => it.item_id === id))) return;
    for (const slot of EQUIP_SLOTS) if (doc.inventory.equipped[slot] === id) doc.inventory.equipped[slot] = null;
  };
  // 用編號找單件裝備。找不到或分不出是哪一件就丟錯，整筆不寫：只回 false 的話，前面已經加的錢會留下來
  const byUid = (uid) => {
    if (!isUid(uid)) throw new TypeError('uid must be a non-blank string of 1-80 characters');
    const hits = doc.inventory.items.filter((it) => isGearLike(it) && it.uid === uid);
    if (!hits.length) throw new Error(`uid not found: ${uid}`);
    if (hits.length > 1 || hits[0].qty !== 1 || !isGear(hits[0])) throw new Error(`uid does not point to one piece of equipment: ${uid}`);
    return hits[0];
  };
  const number = (it) => { it.uid ??= newUid(doc.inventory.items); return keepApart(it); };
  // 裡面出錯時整筆不寫，呼叫端接住也一樣：否則前面加的錢、領獎紀錄會留下來，裝備卻沒有動
  const strict = (fn) => { try { return fn(); } catch (e) { fail(e); throw e; } };
  const checkFlag = (name) => {
    if (!FLAG_RE.test(name)) throw new TypeError(`flag name must be flag_fNNN_snake_case: ${name}`);
    if (!name.startsWith(ownFlag)) throw new Error(`floor ${me} may only write ${ownFlag}*: ${name}`);
  };
  const addDelta = (key, delta) => {
    if (!Number.isInteger(delta)) throw new TypeError('delta must be an integer');
    const n = (doc.player[key] ?? 0) + delta;
    if (!isInt(n)) return false;
    doc.player[key] = n;
    return true;
  };
  const w = {
    get: () => clone(doc),
    flag: (name) => doc.world_flags[name],
    setFlag(name, value) {
      checkFlag(name);
      if (!isFlagValue(value)) throw new TypeError(`flag value must be boolean, string or finite number: ${name}`);
      doc.world_flags[name] = value;
    },
    clearFlag(name) { checkFlag(name); delete doc.world_flags[name]; },
    world: () => clone(doc[ownWorld]),
    setWorld(obj) {
      if (!isObj(obj)) throw new TypeError('floor world state must be an object');
      doc[ownWorld] = clone(obj);
    },
    hasKeyItem: (id) => hasKeyItem(doc, id),
    count(id) { return doc.inventory.items.filter((it) => it.item_id === id).reduce((n, it) => n + it.qty, 0); },
    // 單件裝備（數量 1、分類 equipment）帶耐久、上限、強化或客製欄位時自動給編號。有編號就回傳編號，否則回 null。
    // 放回背包的裝備帶原本的 uid；背包裡已經有同一個編號就丟錯，整筆不寫
    addItem(item_id, qty = 1, extra = {}) {
      if (typeof item_id !== 'string' || !item_id) throw new TypeError('item_id');
      if (!isInt(qty, 1)) throw new RangeError('qty must be a positive integer');
      if (!isObj(extra)) throw new TypeError('extra must be an object');
      // item_id、qty 只能用參數給；關鍵物品一律走 addKeyItem
      for (const k of ['item_id', 'qty']) if (k in extra) throw new Error(`extra.${k} is not allowed; pass it as an argument`);
      if ('key_item' in extra) throw new Error(`${item_id} is a key item; use addKeyItem`);
      if (isKey(item_id)) throw new Error(`${item_id} is a key item; use addKeyItem`);
      if ('category' in extra && !CATEGORIES.includes(extra.category)) throw new TypeError(`category: ${extra.category}`);
      strict(() => checkDurability(extra)); // 耐久不合格本來就整筆不寫，呼叫端接住也一樣
      if ('uid' in extra) {
        if (!isUid(extra.uid)) throw new TypeError('uid must be a non-blank string of 1-80 characters');
        if (qty !== 1 || extra.category !== 'equipment') throw new TypeError('uid is only for a single item with category equipment');
        if (doc.inventory.items.some((it) => isGearLike(it) && it.uid === extra.uid)) throw new Error(`uid already in inventory: ${extra.uid}`);
      }
      const single = qty === 1 && isGear(extra) && (isSingle(extra) || custom(extra).length > 0);
      const unique = single || isSingle(extra);
      // 不併進沒標記也沒分類的舊資料：那可能是劇情物品，不能替它補分類或混進數量
      const stack = !unique && doc.inventory.items.find((it) =>
        it.item_id === item_id && !isUntagged(it) && !isSingle(it)
        && (!extra.category || !it.category || it.category === extra.category) // 分類不同就分成兩筆
        && (it.crafted_by ?? null) === (extra.crafted_by ?? null) // 製作者不同也分開，免得弄丟署名
        && sameLook(it, extra)); // 外觀、客製欄位不同也分開
      if (stack) {
        stack.qty += qty;
        for (const [k, v] of Object.entries({ ...extra, key_item: false })) if (!(k in stack)) stack[k] = v; // 只補缺的欄位
        return null;
      }
      const it = { item_id, qty, ...clone(extra), key_item: false };
      if (single) number(it); else keepApart(it);
      doc.inventory.items.push(it);
      return it.uid ?? null;
    },
    // 替還沒有編號的裝備補編號並回傳；已經有就回原本的。shown 是選取當時的整個 inventory.items（load() 或 w.get() 取得），index 是選的那一格。
    // 背包和當時不同（別的分頁動過）就丟錯，重新讀取再選：只比那一格的話，兩把完全一樣的劍移走一把，會選到另一把。
    // 疊著好幾件時分一件出來放在最後面
    ensureUid(index, shown) {
      if (!isInt(index, 0)) throw new TypeError('index must be a non-negative integer');
      if (!isArr(shown) || !isObj(shown[index])) throw new TypeError('ensureUid needs the inventory.items that was shown and an index in it');
      if (!isGear(shown[index])) throw new Error(`${shown[index].item_id} is not equipment`);
      if (shown[index].uid !== undefined) { // 有編號就認得出來，背包別處變了也沒關係；重複或格式不對的不猜，丟錯
        const it = byUid(shown[index].uid);
        if (it.item_id !== shown[index].item_id) throw new Error('inventory changed; load again and choose'); // 同一個編號被拿去給了別種裝備
        return it.uid;
      }
      const items = doc.inventory.items;
      if (!sameData(items, shown)) throw new Error('inventory changed; load again and choose');
      let it = items[index];
      if (it.qty > 1) {
        it.qty -= 1;
        it = { ...clone(it), qty: 1 };
        items.push(it);
      }
      return number(it).uid;
    },
    // 用編號改那一把的耐久、耐久上限、強化等級；其他欄位不動。找不到（例如別的分頁賣掉了）就丟錯，整筆不寫
    updateItem(uid, fields) {
      if (!isObj(fields)) throw new TypeError('updateItem needs an object');
      for (const k of Object.keys(fields)) if (!['durability', 'durability_max', 'enhance_level'].includes(k)) throw new Error(`item.${k} is not writable by updateItem`);
      if ('enhance_level' in fields && !isInt(fields.enhance_level, 0, 15)) throw new TypeError('enhance_level must be an integer 0-15');
      const it = byUid(uid);
      checkDurability(fields, { ...it, ...fields });
      Object.assign(it, fields);
      return true;
    },
    // 用編號移除那一把，回傳移除的整筆資料（寄放、買回時原樣放回）。找不到、劇情裝備都丟錯
    removeByUid(uid) {
      const it = byUid(uid), kept = clone(it);
      w.removeItemAt(doc.inventory.items.indexOf(it), { item_id: it.item_id });
      return kept;
    },
    removeItem(item_id, qty = 1) {
      if (!isInt(qty, 1)) throw new RangeError('qty must be a positive integer');
      // 只有關鍵物品（在 key_items[]，或舊資料在 items 裡標了 key_item: true）不能賣、丟、合成。
      // indestructible 只表示沒有耐久（#315），不影響能不能用掉或賣掉。
      if (isKey(item_id))
        throw new Error(`${item_id} is a key item and cannot be sold, dropped or destroyed`);
      if (w.count(item_id) < qty) return false;
      const was = wearable(item_id);
      let left = qty;
      const items = doc.inventory.items;
      // 先扣一般物品；沒標記也沒分類的舊資料可能是劇情物品，最後才扣。
      // 同名裝備先扣強化等級低的，免得扣掉強化過的那把；等級相同就從後面扣
      const order = items.map((it, i) => ({ it, i })).filter(({ it }) => it.item_id === item_id)
        .sort((a, b) => isUntagged(a.it) - isUntagged(b.it) || (a.it.enhance_level ?? 0) - (b.it.enhance_level ?? 0) || b.i - a.i);
      for (const { it } of order) {
        const take = Math.min(left, it.qty);
        it.qty -= take; left -= take;
        if (it.qty === 0) items.splice(items.indexOf(it), 1);
        if (left === 0) break;
      }
      unequipGone(item_id, was);
      return true;
    },
    // 只刪 inventory.items 的指定那一格（index 用同一個 patch 裡的 w.get() 取得）；不跨格扣
    removeItemAt(index, { item_id, qty = 1 } = {}) {
      if (!isInt(index, 0)) throw new TypeError('index must be a non-negative integer');
      if (typeof item_id !== 'string' || !item_id) throw new TypeError('item_id');
      if (!isInt(qty, 1)) throw new TypeError('qty must be a positive integer');
      const it = doc.inventory.items[index];
      if (!it || it.item_id !== item_id) return false;
      // 同 ID 另有劇情物品時，明確是一般物品的那一格仍可移除
      if (it.key_item === true || (isUntagged(it) && isKey(item_id)))
        throw new Error(`${item_id} is a key item and cannot be sold, dropped or destroyed`);
      if (qty > it.qty) return false;
      const was = wearable(item_id);
      it.qty -= qty;
      if (it.qty === 0) doc.inventory.items.splice(index, 1);
      unequipGone(item_id, was);
      return true;
    },
    addKeyItem({ item_id, name_zh, name_en, category, ...extra }) {
      if (typeof item_id !== 'string' || !item_id) throw new TypeError('item_id');
      if (category !== undefined) {
        // 可裝備的劇情物品：放在 inventory.items，帶 category 與 key_item: true
        if (!CATEGORIES.includes(category)) throw new TypeError(`category: ${category}`);
        for (const k of Object.keys(extra))
          if (!KEY_ITEM_EXTRA.includes(k)) throw new Error(`extra.${k} is not allowed`);
        strict(() => checkDurability(extra));
        if (isKey(item_id)) return false; // 已有受保護的；同 ID 的一般物品不算
        const fields = { category, key_item: true, from_floor: floor, obtained_at_iso: new Date().toISOString(), ...clone(extra) };
        if (name_zh) fields.name_zh = name_zh;
        if (name_en) fields.name_en = name_en;
        // 過渡期的舊資料：取一件升級，保留原欄位（和不帶 category 時的搬移一致）
        const items = doc.inventory.items;
        let old = items[legacyKeyIndex(items, item_id)];
        // 合起來編號會有問題（匯出後匯不回來）或耐久超過上限時，舊的那一件原樣留著，另外放一件新的，不擋劇情。材料、消耗品的 uid 不是裝備編號，不看
        const gear = category === 'equipment';
        if (old && ((gear && old.uid !== undefined && (!isUid(old.uid) || old.qty !== 1 || items.some((it) => it !== old && isGearLike(it) && it.uid === old.uid)))
          || ((gear || 'durability' in extra || 'durability_max' in extra) && aboveMax({ ...old, ...fields })))) old = null;
        if (!old) items.push({ item_id, qty: 1, ...fields });
        else if (old.qty === 1) Object.assign(old, fields);
        else {
          old.qty -= 1;
          items.push({ ...clone(old), qty: 1, ...fields });
        }
        return true;
      }
      if (keyIds().has(item_id)) return false;
      // 已有帶分類的關鍵物品時不搬動
      if (doc.inventory.items.some((it) => it.item_id === item_id && it.key_item === true && CATEGORIES.includes(it.category))) return false;
      // 過渡期：若舊存檔把它放在 items，搬一個過來，保留原欄位（不碰一般物品）
      const i = legacyKeyIndex(doc.inventory.items, item_id);
      const { key_item: _mark, ...old } = i >= 0 ? clone(doc.inventory.items[i]) : {};
      if (i >= 0 && --doc.inventory.items[i].qty === 0) doc.inventory.items.splice(i, 1);
      const entry = { ...old, item_id, qty: 1, from_floor: floor, obtained_at_iso: new Date().toISOString() };
      if (name_zh) entry.name_zh = name_zh;
      if (name_en) entry.name_en = name_en;
      doc.key_items.push(entry);
      return true;
    },
    // 只給劇情腳本用（例如交給 NPC）；介面上永遠沒有丟棄、販售按鈕
    removeKeyItem(item_id, { reason } = {}) {
      if (typeof reason !== 'string' || !reason.trim()) throw new Error('removeKeyItem needs a story reason');
      const i = doc.key_items.findIndex((k) => k.item_id === item_id);
      const was = wearable(item_id);
      if (i >= 0) {
        doc.key_items.splice(i, 1);
      } else {
        const items = doc.inventory.items;
        const j = legacyKeyIndex(items, item_id);
        if (j < 0) return false;
        if (--items[j].qty <= 0) items.splice(j, 1);
      }
      unequipGone(item_id, was);
      log.push(item_id);
      const m = doc.save_meta;
      m.key_item_log = [...(m.key_item_log || []), { item_id, by: me, reason, at: new Date().toISOString() }].slice(-50);
      return true;
    },
    equip(slot, item_id) {
      if (!EQUIP_SLOTS.includes(slot)) throw new TypeError(`slot: ${slot}`);
      if (item_id != null && typeof item_id !== 'string') throw new TypeError('equipped item_id must be a string or null');
      // 只能裝背包裡分類為 equipment 的物品；key_items[] 的項目不能裝
      if (item_id != null && !doc.inventory.items.some((it) => it.item_id === item_id && it.category === 'equipment')) return false;
      doc.inventory.equipped[slot] = item_id ?? null;
      return true;
    },
    addCrystals(kind, delta) {
      if (!CRYSTALS.includes(kind)) throw new TypeError(`crystal: ${kind}`);
      const n = (doc.inventory.crystals[kind] ?? 0) + delta;
      if (!isInt(n)) return false;
      doc.inventory.crystals[kind] = n;
      return true;
    },
    setPlayer(partial) {
      if (!isObj(partial)) throw new TypeError('setPlayer needs an object');
      const allowed = ['handle', 'level', 'exp', 'hp', 'hp_max', 'col', 'cursor_color', 'guild_id', 'skill_slots'];
      for (const [k, v] of Object.entries(partial)) {
        if (!allowed.includes(k)) throw new Error(`player.${k} is not writable`);
        doc.player[k] = clone(v);
      }
      if ('level' in partial || 'hp_max' in partial) doc.save_meta.placeholder_player = false;
      if ('handle' in partial) delete doc.save_meta.placeholder_handle;
    },
    // 差額寫法：兩層各自加減，不會互相蓋掉；結果超出 0～MAX_SAFE_INTEGER 不寫、回 false
    addCol(delta) { return addDelta('col', delta); },
    addExp(delta) { return addDelta('exp', delta); },
    // 只升不降；佔位存檔直接採用傳入的等級。只寫等級，不碰 hp、hp_max
    raiseLevel(lv) {
      if (!isInt(lv, 1, 150)) throw new TypeError('level must be an integer 1-150');
      const m = doc.save_meta;
      if (m.placeholder_player !== true && lv <= doc.player.level) return false;
      doc.player.level = lv;
      m.placeholder_player = false;
      return true;
    },
    // 依 skill_id 合併，熟練度取較大值（同 ID 的既有項目全部寫成同一值），新的接在後面；
    // 不合併或刪除既有項目，不檢查槽數上限。有改變才回 true
    mergeSkillSlots(slots) {
      if (!isArr(slots)) throw new TypeError('skill slots must be an array');
      for (const s of slots)
        if (!isObj(s) || typeof s.skill_id !== 'string' || !s.skill_id || !Number.isInteger(s.proficiency))
          throw new TypeError('each skill slot needs a non-empty skill_id and an integer proficiency');
      if (slots.some((s) => !isInt(s.proficiency, 0, 1000))) return false;
      const merged = clone(isArr(doc.player.skill_slots) ? doc.player.skill_slots : []);
      for (const s of slots) {
        const hits = merged.filter((x) => x.skill_id === s.skill_id);
        if (!hits.length) { merged.push({ ...clone(s) }); continue; }
        // 不是數字的熟練度（同一交易裡 setPlayer 寫出的缺值等）不列入比較
        const top = hits.reduce((m, x) => (Number.isFinite(x.proficiency) ? Math.max(m, x.proficiency) : m), s.proficiency);
        for (const x of hits) x.proficiency = top;
      }
      if (same(merged, doc.player.skill_slots)) return false;
      doc.player.skill_slots = merged;
      return true;
    },
    // 本層的舊進度只搬一次。沒搬過才執行 fn，並在同一次寫入記進 save_meta.moved_old[本層]。
    // 'ran' 這次執行了；'already' 以前搬過；'restarted' 玩家全部重新開始過而本層還沒搬：不執行，由樓層問玩家，
    // 要帶入舊進度（或用空函式表示不要），再帶 afterRestart 呼叫一次，值是詢問當時的 save_meta.restarted_at。
    // 等玩家回答時存檔又被換掉（重新開始、匯入），值就對不上，仍回 'restarted'，要重問。
    // fn 裡不能再呼叫 once：整筆不寫，錯誤被呼叫端接住也一樣。
    once(name, fn, opts = {}) {
      if (moving) { const e = new TypeError('once cannot be called inside another once'); fail(e); throw e; }
      if (!isStr(name) || !name || typeof fn !== 'function' || !isObj(opts)) throw new TypeError('once needs a name, a function and an options object');
      if (opts.afterRestart !== undefined && !isStr(opts.afterRestart)) throw new TypeError('once afterRestart must be the restarted_at the player was asked about');
      const m = doc.save_meta;
      const done = m.moved_old?.[me] ?? [];
      if (done.includes(name)) return 'already';
      if (m.restarted_at !== opts.afterRestart) return 'restarted';
      moving = true;
      try {
        if (typeof fn(w)?.then === 'function') throw new TypeError('once callback must be synchronous (IndexedDB transaction)');
      } catch (e) { fail(e); throw e; } finally { moving = false; }
      m.moved_old = { ...m.moved_old, [me]: [...done, name] };
      return 'ran';
    },
    // 只能領一次的獎勵。沒領過才執行 fn，並在同一次寫入記進 reward_claims[本層]，回 true；領過回 false、不執行。
    // 和 once 不同：紀錄屬於這一份進度，玩家全部重新開始後會清掉、可以再領。
    // fn 丟錯、非同步，或在 fn 裡又領另一份：整筆不寫，錯誤被呼叫端接住也一樣。
    claimReward(id, fn) {
      if (claiming) { const e = new TypeError('claimReward cannot be called inside another claimReward'); fail(e); throw e; }
      if (!isStr(id) || !REWARD_ID_RE.test(id) || typeof fn !== 'function') throw new TypeError('claimReward needs an id (lowercase letters, digits, _ . -) and a function');
      const done = doc.reward_claims?.[me] ?? [];
      if (done.includes(id)) return false;
      claiming = true;
      try {
        const returned = fn(w);
        if (typeof returned?.then === 'function') {
          Promise.resolve(returned).catch(() => {});
          throw new TypeError('claimReward callback must be synchronous (IndexedDB transaction)');
        }
      } catch (e) { fail(e); throw e; } finally { claiming = false; }
      doc.reward_claims = { ...doc.reward_claims, [me]: [...done, id] };
      return true;
    },
    // 只記錄目前所在樓層，不解鎖；要擋的層請先查 isUnlocked()
    // 帶 scene 或 safePoint 時整個換掉 resume；都沒帶時保留本層的、清掉別層的
    enterFloor(at = {}) {
      if (!isObj(at)) throw new TypeError('enterFloor needs an object');
      const { scene, safePoint } = at;
      for (const [k, v] of Object.entries({ scene, safePoint }))
        if (v !== undefined && !isStrOrNull(v)) throw new TypeError(`enterFloor ${k} must be a string or null`);
      const g = doc.progression;
      g.current_floor = floor;
      if (scene !== undefined || safePoint !== undefined) g.resume = { floor, scene: scene ?? null, safe_point: safePoint ?? null };
      else if (g.resume && g.resume.floor !== floor) delete g.resume;
    },
    clearBoss() {
      if (!doc.progression.cleared_bosses.includes(floor)) doc.progression.cleared_bosses.push(floor);
      if (floor < 100 && !doc.progression.unlocked_floors.includes(floor + 1)) doc.progression.unlocked_floors.push(floor + 1);
    },
    addLastAttackBonus(id) {
      if (typeof id !== 'string' || !id) throw new TypeError('last attack bonus id must be a non-empty string');
      doc.progression.last_attack_bonuses ||= [];
      if (doc.progression.last_attack_bonuses.includes(id)) return false;
      doc.progression.last_attack_bonuses.push(id);
      return true;
    },
  };
  // 用編號的操作一律整筆不寫；addItem 只管裝備和帶編號的，addKeyItem 只管領獎、搬移時的裝備（否則會記成領過，卻沒拿到）。其他照舊
  const always = () => true;
  for (const [name, applies] of Object.entries({
    ensureUid: always, updateItem: always, removeByUid: always,
    addItem: (id, qty, extra) => isObj(extra) && (isGear(extra) || 'uid' in extra),
    addKeyItem: (item) => (claiming || moving) && isObj(item) && isGear(item),
  })) {
    const run = w[name];
    w[name] = (...a) => (applies(...a) ? strict(() => run(...a)) : run(...a));
  }
  return w;
}

// 寫回前的防線：別層的東西有沒有被動到
export function checkInvariants(before, after, me, removedKeys = []) {
  const bad = [];
  const ownFlag = `flag_${me}_`;
  const ownWorld = `floor${me.slice(1)}_world`;
  for (const [k, v] of Object.entries(before.world_flags))
    if (!k.startsWith(ownFlag) && !same(after.world_flags[k], v)) bad.push(`world_flags.${k}`);
  for (const k of Object.keys(after.world_flags))
    if (!k.startsWith(ownFlag) && !(k in before.world_flags)) bad.push(`world_flags.${k} (added)`);
  for (const k of Object.keys(before))
    if (!(k in after)) bad.push(`${k} (removed)`);
    else if (WORLD_RE.test(k) && k !== ownWorld && !same(before[k], after[k])) bad.push(k);
  for (const kit of before.key_items || [])
    if (!removedKeys.includes(kit.item_id) && !after.key_items.some((k) => k.item_id === kit.item_id))
      bad.push(`key_items.${kit.item_id}`);
  return bad;
}

// ---------- 儲存後端 ----------
// 介面：read(key) → 字串或 null；update(fn, key) → fn(目前字串) 回傳 {puts:[[key, 字串]], result}，原子執行
// 選用：also 可取一個鍵。具有 atomicKeys 的後端也可取多個鍵，同一筆交易讀寫主檔與旁資料。
// 換檔序號（SWAP_KEY）靠它；不支援的後端照舊，只比對 restarted_at
// durable：確定關掉分頁後內容還在。沒有標 true 的，隔離副本不一定留得住，所以不會換掉舊鍵裡別的進度（見 mirrorOut）
export function memoryAdapter(map = new Map()) {
  const get = key => map.get(key) ?? null;
  const extra = also => Array.isArray(also) ? also.map(get) : get(also);
  return {
    map,
    atomicKeys: true,
    async read(key = SLOT, also) { return also ? [get(key), extra(also)] : get(key); },
    async update(fn, key = SLOT, also) {
      const out = fn(get(key), also && extra(also));
      for (const [k, v] of out?.puts || []) map.set(k, v);
      return out?.result;
    },
  };
}

export function idbAdapter({ indexedDB = globalThis.indexedDB, name = DB_NAME } = {}) {
  const aux = (st, also) => Array.isArray(also) ? also.map(key => st.get(key)) : also && st.get(also);
  const values = requests => Array.isArray(requests) ? requests.map(r => r.result ?? null) : requests && (requests.result ?? null);
  let dbp;
  const db = () => (dbp ||= new Promise((res, rej) => {
    if (!indexedDB) throw new Error('IndexedDB is not available');
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => {
      const d = r.result;
      // 別的分頁要升級資料庫：關掉這條連線，免得擋住新版。進行中的交易照常完成，之後的讀寫會出錯，走降級流程
      d.onversionchange = () => d.close();
      res(d);
    };
    r.onerror = () => rej(r.error);
  }));
  return {
    durable: true,
    atomicKeys: true,
    open: db,
    async read(key = SLOT, also) {
      const d = await db();
      return new Promise((res, rej) => {
        const st = d.transaction(STORE).objectStore(STORE);
        const x = aux(st, also); // 先排的先完成：主檔讀到時，旁鍵也讀到了
        const q = st.get(key);
        q.onsuccess = () => res(x ? [q.result ?? null, values(x)] : q.result ?? null);
        q.onerror = () => rej(q.error);
      });
    },
    async update(fn, key = SLOT, also) {
      const d = await db();
      return new Promise((res, rej) => {
        const tx = d.transaction(STORE, 'readwrite');
        const st = tx.objectStore(STORE);
        let out, err;
        const x = aux(st, also);
        const q = st.get(key);
        q.onsuccess = () => {
          try { out = fn(q.result ?? null, values(x)); } catch (e) { err = e; tx.abort(); return; }
          for (const [k, v] of out?.puts || []) st.put(v, k);
        };
        tx.oncomplete = () => res(out?.result);
        tx.onabort = tx.onerror = () => rej(err || tx.error || new Error('transaction aborted'));
      });
    },
  };
}

// 選用後端：存在 localStorage（例如沒有 IndexedDB 的測試環境），API 不變。
// 不能用舊鍵 sao_save_state 當主鍵：舊鍵只接受單向鏡像，模組不從它回讀。
// 只給單一分頁用：兩個分頁共用同一份主檔時，存檔可能少一筆，而且兩邊都回報成功。加 Web Locks 也擋不住，
// 因為後拿到鎖的分頁可能還讀到 localStorage 的舊內容（Chrome、Edge 實測）。
export function localStorageAdapter(ls = globalThis.localStorage, mainKey = `${DB_NAME}.${SLOT}`) {
  if (mainKey === LEGACY_KEY) throw new Error(`${LEGACY_KEY} is mirror-only; use another key`);
  const k = (key) => (key === SLOT ? mainKey : `${mainKey}.${key}`);
  return {
    durable: ls != null && ls === safeGet(() => globalThis.localStorage), // sessionStorage 或別的視窗的物件：分不出來，當成會消失
    async read(key = SLOT) { return ls.getItem(k(key)); },
    // 多個鍵不是原子交易：先寫隔離副本等旁鍵，主檔最後寫。旁鍵寫入失敗時主檔不變（可能留下一份多餘的隔離副本）
    async update(fn, key = SLOT) {
      const out = fn(ls.getItem(k(key)));
      const puts = out?.puts || [];
      for (const [kk, v] of puts) if (kk !== SLOT) ls.setItem(k(kk), v);
      for (const [kk, v] of puts) if (kk === SLOT) ls.setItem(k(kk), v);
      return out?.result;
    },
  };
}

const validExpectedSwap = (value) => value === undefined || (Number.isSafeInteger(value) && value >= 0);
const validOperation = (op, now) => typeof op?.id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,95}$/.test(op.id)
  && typeof op.intent === 'string' && op.intent.length > 0 && op.intent.length <= 400
  && Number.isSafeInteger(op.expiresAt) && op.expiresAt > now && op.expiresAt <= now + MAX_OPERATION_MS
  && validExpectedSwap(op.expectedSwap);

function operationReceipts(raw, saveId, now) {
  if (raw == null) return [];
  const ledger = JSON.parse(raw);
  if (typeof ledger?.saveId !== 'string' || !Array.isArray(ledger.receipts) || ledger.receipts.length > MAX_OPERATIONS)
    throw new Error('operation-ledger-invalid');
  if (ledger.saveId !== saveId) return []; // 匯入或重設後，新主檔不沿用舊請求
  if (!ledger.receipts.every(row => Array.isArray(row) && row.length === 4
      && typeof row[0] === 'string' && typeof row[1] === 'string' && Number.isSafeInteger(row[2])))
    throw new Error('operation-ledger-invalid');
  return ledger.receipts.filter(row => row[2] > now);
}

// ---------- Session ----------
// openSave({ floor: 80 })：預設存在 IndexedDB。
//
// 舊鍵 sao_save_state（legacy 指向 localStorage）：
// - 只在「確認」正式主檔是空的時匯入一次。load() 會在同一個交易裡把匯入結果寫成主檔；patch() 則和第一次寫入一起寫。
// - 舊鍵存在但不能匯入（無法解析、版本太新、格式不合）時，load / patch 回報 readonly 或 unusable（source: 'legacy'），
//   不寫入、不鏡像，舊鍵原文不動；玩家確認後才能用 replace() 重新開始或匯入，舊鍵原文會先存進隔離區。
// - 沒有傳 legacy 時每次都重新取 globalThis.localStorage；取物件本身就被拒（例如封鎖 cookie）也算讀取例外，下次再試。
//   明確傳 legacy: null 才表示不用舊鍵。
// - 舊鍵讀取時丟例外（不是「沒有這個鍵」）時，不當成空的：主檔是空的就回報 unavailable，不建立正式主檔、不鏡像，等讀得到再說。
// - 之後每次成功寫入只往舊鍵鏡像（LEGACY_MIRROR），絕不回讀。鏡像前先看舊鍵：內容和自帶的摘要相符，
//   就是本模組寫的；不相符、也沒有納入過主檔，就是還沒改用模組的樓層存的進度，不蓋掉。玩家確認 replace() 時，先存進隔離區再換掉。
//   要換掉的內容和剛換下的主檔不同時（例如鏡像落後），也先存進隔離區，存不進去就保留。
//
// 儲存裝置出問題（IndexedDB 打不開、讀寫出錯、空間不足）時降級，並呼叫一次 onStorageIssue({ backend, reason, notice })：
// - 降級後一律不讀舊鍵、不鏡像、不廣播：另一個分頁可能已經寫了更新的進度，這個分頁的內容只供自己繼續玩。
// - 之前讀到過主檔內容時，以那份內容為基準繼續（fallback 'memory' 存在記憶體，關掉分頁就沒了；'readonly' 之後都不寫）。
// - 沒有讀到過主檔時，不知道正式存檔裡有什麼：load() 回報 'unavailable'。
//   fallback 'memory' 時樓層仍可用 patch() 開一份臨時存檔（不會保存）。臨時進度由玩家用 exportFile / importFile 明確匯出、匯入。
// 樓層用 notice（STORAGE_NOTICE）提示玩家；storageStatus() 隨時可查。
// 舊鍵讀不到、玩家同意時，樓層可呼叫 startTemp() 改用記憶體暫存存檔（TEMP_NOTICE），不寫主檔、不碰舊鍵。
// 錯誤轉成文字；轉不成（沒有原型、getter 丟錯）時用 'unavailable'，本身絕不丟例外
const errText = (e) => {
  try { const t = String(e?.message ?? e ?? ''); if (t) return t; } catch { /* 轉不成文字 */ }
  try { return String(e?.name || 'unavailable'); } catch { return 'unavailable'; }
};
const safeGet = (get) => { try { return get() ?? null; } catch { return null; } };
// 簡單的內容指紋（FNV-1a），備份提醒用來分辨「匯出的那份」和「現在這份」
const utf8Bytes = (text) => {
  let n = 0;
  for (const ch of text) { const c = ch.codePointAt(0); n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; }
  return n;
};
function digest(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return `${text.length}:${(h >>> 0).toString(16)}`;
}
// 64 位元、固定 16 字的摘要（cyrb53 的算法，留下全部位元）：用來認出舊鍵的內容，不是防竄改
function checksum(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [b, a].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
}
// 存檔自帶摘要（save_meta.digest，不含摘要本身）。別的樓層改過任何一個值，內容就和摘要不符
function seal(doc) {
  delete doc.save_meta.digest;
  doc.save_meta.digest = checksum(JSON.stringify(doc));
  return JSON.stringify(doc);
}
function sealed(raw) {
  const doc = safeGet(() => JSON.parse(raw));
  const mark = doc?.save_meta?.digest;
  if (!mark) return false;
  delete doc.save_meta.digest;
  return mark === checksum(JSON.stringify(doc));
}
// 這份內容是不是同一份主檔（meta.save_id）寫的鏡像，而且沒被改過
const ownMirror = (raw, meta) => isStr(meta?.save_id) && sealed(raw) && JSON.parse(raw).save_meta.save_id === meta.save_id;
// 舊鍵的內容要不要更新：看起來是這份主檔的鏡像，或已經處理過（meta.legacy_digest）。
// 這兩個記號會跟著匯出檔和舊鍵的複本走，不能證明本機有那份內容，所以真正換掉之前仍要先保全（見 mirrorOut）
const replaceable = (raw, meta) => raw == null || ownMirror(raw, meta) || checksum(raw) === meta?.legacy_digest;

// 換檔序號：主檔每次整份換掉（重新開始、匯入）就在同一筆交易裡變大。只留在本機，不進存檔和匯出檔。
// 取當時的時間當下限，降低清庫或序號損壞後重用舊號碼的機會。時間相同仍可能重號。
const swapNo = (v) => {
  if (typeof v !== 'string' && typeof v !== 'number') return 0;
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
};

const PEEK = Symbol('peek'); // isUnlocked 用的 load：不算樓層重新讀過進度
const REPLACED_BANNER_ID = 'aincrad-save-replaced-banner';
// 樓層沒有自訂 onReplaced 時，在瀏覽器畫面頂端顯示一條不擋操作的提醒，避免舊分頁改存記憶體後玩家誤以為已存檔。
// 同一個頁面開多個 session 時共用同一條；非瀏覽器環境（例如 Node）不做任何事。
function showReplacedBanner() {
  try {
    const doc = globalThis.document;
    if (!doc?.body || typeof doc.createElement !== 'function' || doc.getElementById?.(REPLACED_BANNER_ID)) return;
    const qsLang = safeGet(() => new URLSearchParams(globalThis.location?.search || '').get('lang'));
    const en = qsLang ? /^en\b/i.test(qsLang) : /^en\b/i.test(String(doc.documentElement?.lang || ''));
    const bar = doc.createElement('div');
    bar.id = REPLACED_BANNER_ID;
    if (bar.style) Object.assign(bar.style, {
      position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + min(96px, 20vh))',
      left: 'max(8px, env(safe-area-inset-left, 0px))', right: 'max(8px, env(safe-area-inset-right, 0px))',
      maxWidth: '620px', margin: '0 auto', zIndex: '2147483647', pointerEvents: 'none',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap',
      boxSizing: 'border-box', padding: '8px 12px', background: '#2b1212', color: '#fff7ed',
      border: '1px solid #f59e0b', borderRadius: '6px',
      font: '600 14px/1.45 system-ui,sans-serif', boxShadow: '0 4px 16px rgba(0,0,0,.45)',
    });
    const text = doc.createElement('span');
    text.setAttribute?.('role', 'alert');
    text.textContent = en ? REPLACED_NOTICE.en : REPLACED_NOTICE.zh;
    if (text.style) Object.assign(text.style, { pointerEvents: 'none', flex: '1 1 240px', overflowWrap: 'anywhere' });
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = en ? 'Dismiss' : '關閉';
    if (b.style) Object.assign(b.style, {
      pointerEvents: 'auto', padding: '4px 12px', borderRadius: '4px', cursor: 'pointer',
      font: '600 14px/1.45 system-ui,sans-serif', border: '1px solid #9ca3af',
      background: '#2b1212', color: '#fff7ed', minHeight: '32px', boxSizing: 'border-box',
    });
    b.addEventListener?.('pointerdown', e => e.stopPropagation());
    b.addEventListener?.('click', e => {
      e.stopPropagation();
      try {
        if (typeof bar.remove === 'function') bar.remove();
        else bar.parentNode?.removeChild?.(bar);
      } catch { /* 已移除 */ }
    });
    bar.appendChild(text);
    bar.appendChild(b);
    doc.body.appendChild(bar);
  } catch { /* 提示失敗不擋遊戲 */ }
}

export function openSave(options = {}) {
  const { floor, adapter, handle, channel, mirror = LEGACY_MIRROR, fallback = 'memory', onStorageIssue, onReplaced } = options;
  // 讀全域物件可能丟例外（例如沒有同源權限的頁面）：用 safeGet 包起來；明確傳 null 表示不用
  // 舊鍵來源：明確傳入的物件在這裡固定下來（null = 不用舊鍵），之後改 options 也不影響這個 session；
  // 沒傳時每次重新取 globalThis.localStorage，取值丟例外就是「讀取例外」
  const suppliedLegacy = options.legacy;
  const legacyStore = () => (suppliedLegacy === undefined ? globalThis.localStorage : suppliedLegacy);
  const legacy = suppliedLegacy === undefined ? true : suppliedLegacy; // 只用來判斷「有沒有設定舊鍵」
  const storage = options.storage !== undefined ? options.storage : safeGet(() => globalThis.navigator?.storage);
  const indexedDB = options.indexedDB !== undefined ? options.indexedDB : safeGet(() => globalThis.indexedDB);
  const dev = options.dev !== undefined ? options.dev : safeGet(() => devFromURL()) === true;
  const readOnly = options.readOnly === true || dev;
  if (!['memory', 'readonly'].includes(fallback)) throw new TypeError(`fallback must be 'memory' or 'readonly': ${fallback}`);
  const me = `f${floorTag(floor)}`;
  let askedPersist = false;
  let store = adapter || null;
  let backend = adapter ? 'custom' : null;
  let degraded = false; // 是否已降級（獨立記錄，不靠錯誤訊息）；暫存模式也設成 true，借用它擋掉鏡像、廣播、舊鍵匯入
  let operationUnconfirmed = false;
  let replacedDegraded = false; // 因別頁換檔而降級（通知與狀態改帶 REPLACED_NOTICE）
  let tempMode = false; // 暫存模式（startTemp）：記憶體裡的暫存存檔，完全不碰正式主檔和舊鍵
  let legacyBlocked = false; // 這個 session 是否遇過舊鍵讀不到（startTemp 的前置條件）
  const curNotice = () => (tempMode ? TEMP_NOTICE : replacedDegraded ? REPLACED_NOTICE : STORAGE_NOTICE);
  let issue = null; // 降級原因（可能是空字串）
  // 正式主檔的可信快照：undefined = 還沒讀到過；null = 確認是空的；字串 = 最後一次讀到或寫入成功的內容
  let snap;
  let ready;
  const note = (raw) => { if (!degraded) snap = raw; };
  // 寫入目標：交易排入時記下來。formal = 正式後端；之後 session 降級也照這份判斷舊鍵和回報結果
  const target = () => ({ formal: !degraded, backend, temp: tempMode, replaced: replacedDegraded });
  const modeOf = (t) => ({ backend: t.backend, persistent: t.formal, ...(t.temp ? { temp: true } : {}), ...(t.formal ? {} : { notice: t.temp ? TEMP_NOTICE : t.replaced ? REPLACED_NOTICE : STORAGE_NOTICE }) });
  // 暫存中的結果（不論成敗）都帶模式欄位
  const withTemp = (r) => ({ ...r, temp: true, backend: 'temp', persistent: false, notice: TEMP_NOTICE });
  // 開始執行時已在暫存模式，結果就帶模式欄位。執行途中不會切換：startTemp 和讀寫一起排隊
  const moded = (fn) => async (...args) => { const temp = tempMode; const r = await fn(...args); return temp ? withTemp(r) : r; };
  let seq = 0;
  // 隔離鍵：時間加上本 session 的流水號和亂數，同一毫秒連續替換、兩個分頁同時替換都不會互相蓋掉
  const quarantineKey = (prefix) => {
    const rnd = safeGet(() => globalThis.crypto?.randomUUID?.()) || Math.random().toString(36).slice(2);
    return `${prefix}-${Date.now()}-${++seq}-${rnd}`;
  };
  // 主檔的識別碼（save_meta.save_id，固定 16 字）：每份主檔各自產生，不沿用舊鍵或匯入檔帶來的
  const newSaveId = () => checksum(quarantineKey('save'));
  const degrade = (reason, byReplace = false) => {
    if (degraded) return;
    const keep = byReplace && screen ? screen.raw : snap;
    issue = errText(reason); // 先算好原因再標記，標記之後的步驟不會被打斷
    degraded = true;
    replacedDegraded = byReplace;
    seen = screen = pendingCheck = null;
    stale = told = false;
    store = memoryAdapter(new Map(typeof keep === 'string' ? [[SLOT, keep]] : []));
    backend = fallback === 'readonly' ? 'readonly' : 'memory';
    const notice = curNotice();
    try { onStorageIssue?.({ backend, reason: issue, notice }); } catch { /* 樓層的提示出錯不擋遊戲 */ }
    if (byReplace && !readOnly) showReplacedBanner();
  };
  // 目前的後端（第一次呼叫時開 IndexedDB；降級後回傳記憶體後端）
  const S = async () => {
    await (ready ||= (async () => {
      if (store) return;
      try {
        const idb = idbAdapter({ indexedDB });
        await idb.open();
        store = idb; backend = 'indexeddb';
      } catch (e) {
        degrade(e);
      }
    })());
    return store;
  };
  // 讀主檔；儲存出錯就降級，改讀記憶體
  const readMain = async (key = SLOT) => (await readWith(key))[0];
  // 回傳 [內容, also 的內容]；後端不支援或已經降級時，第二個是 undefined
  const readWith = async (key, also) => {
    const st = await S();
    try {
      const paired = Boolean(also && !degraded);
      const got = paired ? await st.read(key, also) : await st.read(key);
      if (st !== store) return [await store.read(key)];
      const pair = paired && Array.isArray(got) ? got : [got];
      if (key === SLOT) note(pair[0]);
      return pair;
    } catch (e) {
      if (st === store) degrade(e);
      return [await store.read(key)];
    }
  };
  let bc = null, ownChannel = false;
  if (channel !== undefined) bc = channel;
  else if (typeof BroadcastChannel === 'function') {
    try { bc = new BroadcastChannel('aincrad-save'); ownChannel = true; } catch { bc = null; }
  }
  // 預設一律比對換檔狀態：畫面上的進度讀進來之後，主檔被別的分頁整份換掉（重新開始、匯入），就不再寫入正式主檔。
  // 有給 onReplaced 時拒寫並呼叫 onReplaced，直到重新 load()；沒給時比照寫入衝突降級改存記憶體（或唯讀）並提示一次。
  // 在交易裡比對換檔序號；不記序號的舊版模組換的，靠 restarted_at 和分頁通知
  const guard = typeof onReplaced === 'function';
  // screen 記錄畫面真正載入或成功寫入的內容。snap 只供降級時保留最近讀到的內容。
  // pendingCheck 供後續正式寫入核對。換檔未成功時記住確認值，重試讀不出進度時保留原來的依據。
  // 寫入交易查出畫面過期時，有接 onReplaced 就通知重讀，沒接則依 fallback 降級。
  // 重讀先發現不同時，排隊的舊操作會由 turns 直接拒絕。
  // screen 只有重讀看到不同內容時才換成新物件，自己存成時更新原物件：排隊的寫入記著排進來時的那個，就知道畫面是不是重讀前的。
  let screen = null, pendingCheck = null;
  const saved = (raw, no) => { screen = Object.assign(screen ?? {}, { raw, no, legacy: null }); };
  let waiting = 0; // 排隊中、還沒輪到的 patch 有幾筆
  // 正式交易出錯後，在有可用依據時核對同一個實例裡已排隊的 patch。重試成功或重讀確認相同後，left 記下剩餘筆數。
  // 若從未成功載入或寫入，且交易也沒讀到原文，可能沒有依據可留。
  const settle = (basis = screen) => { pendingCheck = pendingCheck && waiting ? { ...basis, error: pendingCheck.error, left: pendingCheck.left ?? waiting } : null; };
  let seen = null; // { at, no }：讀進來那份主檔的 restarted_at 和換檔序號；null = 還沒讀過，不檢查
  let stale = false, told = false;
  let newest = 0; // 這次讀寫開始之後，通知裡最新的換檔序號（舊版模組的通知沒有序號，算無限大）
  let turns = 0; // 換過的進度讀進來幾次：在那之前排進來的寫入，內容還是舊的
  const replaced = (doc, no) => seen !== null && (stale || doc.save_meta?.restarted_at !== seen.at || (no !== undefined && seen.no !== undefined && no !== seen.no));
  const REPLACED = () => ({ ok: false, status: 'rejected', reason: 'replaced', notice: REPLACED_NOTICE });
  const tellReplaced = () => {
    if (!guard) return;
    stale = true; // 重新讀到之前都不寫，即使存檔又換成時間相同的另一份
    if (told) return;
    told = true;
    try { Promise.resolve(onReplaced({ notice: REPLACED_NOTICE })).catch(() => {}); } catch { /* 樓層的提示出錯不擋遊戲 */ }
  };
  // 讀寫途中收到更新的換檔通知，讀到的就已經是舊的
  const rebase = (doc, no) => {
    if (stale) turns++;
    seen = { at: doc?.save_meta?.restarted_at, no };
    if (newest > (no ?? 0)) {
      if (guard) tellReplaced();
      else if (!readOnly) degrade('replaced', true);
    } else {
      stale = told = false;
    }
  };
  const heard = (e) => {
    if (!e.data?.replaced || degraded) return;
    const no = swapNo(e.data.swap) || Infinity;
    newest = Math.max(newest, no);
    if (seen && no > (seen.no ?? 0)) {
      if (guard) tellReplaced();
      else if (!readOnly) degrade('replaced', true);
    }
  };
  try { bc?.addEventListener?.('message', heard); } catch { /* 頻道已關 */ }
  const announce = (msg) => { if (!degraded) try { bc?.postMessage(msg); } catch { /* 頻道關了就算了 */ } };
  // 舊鍵三種情況：disabled（沒有給 legacy）、missing（沒有這個鍵）、error（讀取時丟例外）
  // 只有寫正式後端時才會呼叫（由呼叫端用 formal 把關）
  const readLegacy = () => {
    if (!legacy) return { kind: 'disabled', raw: null };
    try {
      const ls = legacyStore();
      if (ls == null) return { kind: 'disabled', raw: null }; // 這個環境沒有 localStorage
      const raw = ls.getItem(LEGACY_KEY);
      return raw == null ? { kind: 'missing', raw: null } : { kind: 'found', raw };
    } catch (e) {
      return { kind: 'error', raw: null, reason: errText(e) };
    }
  };
  // 玩家名稱。null = 沒有設定；undefined = 讀不到（丟例外，或暫存模式不讀舊鍵），不能當成沒有
  const playerId = (formal = !degraded) => {
    if (handle) return handle;
    if (!legacy) return null;
    if (!formal && tempMode) return undefined;
    try { return legacyStore()?.getItem('sao_player_id') || null; } catch { return undefined; }
  };
  let warned = false;
  // safe：這次交易剛換下的主檔原文，以及已經存進隔離區的舊鍵原文。舊鍵是別的內容時，先存一份到隔離區才換掉；存不進去就保留
  const mirrorOut = async (text, meta, safe) => {
    if (!legacy || !mirror || degraded || tempMode) return;
    const lr = readLegacy();
    if (lr.kind === 'error' || lr.kind === 'disabled') return;
    // 不確定留得住隔離副本的後端：舊鍵只有在就是剛換下的主檔、或已經匯入這份主檔時才更新，其他留在原處
    const stuck = !store.durable && lr.raw != null && !safe.includes(lr.raw) && checksum(lr.raw) !== meta?.legacy_digest;
    if (stuck || !replaceable(lr.raw, meta)) {
      if (!warned) console.warn(`[aincrad-save] ${LEGACY_KEY} 有這份共用存檔沒有納入的內容，保留不蓋掉；共用存檔已正常寫入`);
      warned = true;
      return;
    }
    if (store.durable && lr.raw != null && !safe.includes(lr.raw)) {
      const key = `quarantine-mirror-${checksum(lr.raw)}`; // 同一份內容用同一個鍵，重複保全不會越存越多
      try { await store.update((old) => (old === lr.raw ? {} : { puts: [[key, lr.raw]] }), key); } catch { return; }
      if (readLegacy().raw !== lr.raw) return; // 等待時別的分頁或樓層又寫了：保留最新的，下次再處理
    }
    try { legacyStore().setItem(LEGACY_KEY, text); } catch { /* 鏡像失敗不擋遊戲 */ }
  };
  const LEGACY_UNREADABLE = () => (legacyBlocked = true, { ok: false, status: 'unavailable', reason: 'legacy-unreadable', source: 'legacy', doc: null, notice: LEGACY_NOTICE });
  const RO = () => ({ ok: false, status: 'readonly', reason: replacedDegraded ? 'replaced' : 'storage', notice: curNotice() });
  const UNAVAILABLE = (reason = 'storage', notice = STORAGE_NOTICE) => ({ ok: false, status: 'unavailable', reason, notice });
  const opUnavailable = () => UNAVAILABLE(replacedDegraded ? 'replaced' : 'operation-unconfirmed', curNotice());

  // 決定這次的基準存檔（純函式，不丟例外，可以在交易裡執行）。
  // 只有在正式後端上確認主檔是空的時，才看舊鍵。
  function pick(raw, formal = !degraded) {
    const cur = inspect(raw);
    if (cur.status !== 'empty' || !formal) return cur;
    const lr = readLegacy();
    if (lr.kind === 'error') return LEGACY_UNREADABLE();
    if (lr.kind !== 'found') return cur;
    const leg = inspect(lr.raw);
    if (leg.status !== 'ok') return { status: leg.status, reason: leg.reason, source: 'legacy', doc: leg.status === 'readonly' ? leg.doc : null };
    const doc = leg.doc;
    doc.save_meta = { ...(isObj(doc.save_meta) ? doc.save_meta : {}), migrated_from: `localStorage:${LEGACY_KEY}`, save_id: newSaveId(), legacy_digest: checksum(lr.raw) };
    return { status: 'ok', doc, source: 'legacy', legacyRaw: lr.raw };
  }
  // 要匯出的原文，和 load() 看到的是同一份：正式主檔是空的時，給還沒匯入的舊鍵原文（壞掉、版本較新的也給，讓玩家救援）。
  // 只讀，不建立主檔。降級、暫存中不碰舊鍵
  const exportable = async () => {
    const raw = await readMain();
    if (raw != null || degraded) return { raw };
    const lr = readLegacy();
    if (lr.kind === 'error') return { raw: null, blocked: true };
    return lr.kind === 'found' ? { raw: lr.raw, source: 'legacy' } : { raw: null };
  };
  const view = (r, t = target(), swap) => ({
    status: r.status, reason: r.reason, source: r.source, doc: r.doc == null ? null : clone(r.doc),
    ...modeOf(t), ...(r.notice ? { notice: r.notice } : {}),
    ...(swap !== undefined && !degraded && (r.status === 'ok' || r.status === 'empty') ? { swap } : {}),
  });

  // 有序號時一併核對；空主檔的舊鍵由同一次 pick 提供。
  const matches = (raw, no, basis, legacyRaw) => !basis || (raw === basis.raw &&
    (no === undefined || basis.no === undefined || no === basis.no) &&
    (raw != null || !('legacy' in basis) || (legacyRaw ?? null) === basis.legacy));

  // patch 回呼：不丟例外，所有資料問題都變成結果物件；store.update 丟出來的一定是儲存問題
  const writeBody = (fn, formal, check, old, operation) => (raw, no, retry, opRaw) => {
    if (formal && degraded) return { result: REPLACED(), swapped: true };
    note(raw);
    let legacyRaw;
    try {
      const base = pick(raw, formal);
      legacyRaw = base.legacyRaw;
      if (base.status === 'unusable' || base.status === 'readonly' || base.status === 'unavailable')
        return { result: { ok: false, status: base.status, reason: base.reason, source: base.source, ...(base.notice ? { notice: base.notice } : {}) } };
      if (formal && (stale || (base.doc && replaced(base.doc, no)))) return { result: REPLACED(), swapped: true };
      // 一般存檔照常合併。重試或還有故障待核對時，才查排隊時的畫面和當前原文。
      if (formal && (retry || check) && (old || !matches(raw, no, check, base.legacyRaw) ||
          !matches(raw, no, screen, base.legacyRaw))) return { result: REPLACED() };
      // 新存檔要填名字；上次讀不到名字的存檔，這次讀得到就補上
      const name = !base.doc || base.doc.save_meta?.placeholder_handle ? playerId(formal) : null;
      const before = base.doc || createDefault(floor);
      let receipts;
      if (operation) {
        const now = Date.now();
        if (!validOperation(operation, now)) throw new Error('operation-expired-or-invalid');
        if (operation.expectedSwap !== undefined && no !== operation.expectedSwap) throw new Error('save-changed');
        receipts = operationReceipts(opRaw, before.save_meta?.save_id, now);
        const old = receipts.find(row => row[0] === operation.id);
        if (old) {
          if (old[1] !== operation.intent || old[2] !== operation.expiresAt) throw new Error('operation-conflict');
          return { result: { ok: true, status: 'ok', duplicate: true, value: old[3], doc: before } };
        }
        if (receipts.length >= MAX_OPERATIONS) throw new Error('operation-limit');
      }
      const doc = clone(before);
      doc.key_items = Array.isArray(doc.key_items) ? doc.key_items : [];
      doc.save_meta = isObj(doc.save_meta) ? doc.save_meta : {};
      if (name) { doc.player.handle = name; delete doc.save_meta.placeholder_handle; }
      else if (name === undefined) doc.save_meta.placeholder_handle = true;
      const removed = [];
      let failed = null;
      const value = fn(makeWriter(doc, me, floor, removed, (e) => { failed ??= { e }; }));
      if (failed) throw failed.e;
      if (typeof value?.then === 'function') {
        Promise.resolve(value).catch(() => {}); // 非同步回呼稍後的錯誤也吃掉，不變成未處理的拒絕
        throw new TypeError('patch callback must be synchronous (IndexedDB transaction)');
      }
      const bad = checkInvariants({ ...before, key_items: before.key_items || [] }, doc, me, removed);
      if (bad.length) throw new Error(`save guard: ${bad.join(', ')}`);
      doc.saved_at_iso = new Date().toISOString();
      doc.save_meta.rev = (isInt(doc.save_meta.rev) ? doc.save_meta.rev : 0) + 1;
      doc.save_meta.written_by = me;
      doc.save_meta.save_id ??= newSaveId();
      // 版本字串只升不降：讀到 1.3 就保留 1.3
      const minor = /^1\.(\d+)$/.exec(doc.schema_version)?.[1];
      if (minor == null || Number(minor) < Number(WRITE_VERSION.split('.')[1])) doc.schema_version = WRITE_VERSION;
      // 檢查的是最後真正要寫的內容（序列化後再讀回，含版本、修訂號；稀疏陣列等會在這裡現形）
      // 主檔是還沒有摘要的舊版寫的：舊鍵如果和它相同，就是當時的鏡像
      if (raw != null && !sealed(raw)) doc.save_meta.legacy_digest = checksum(raw);
      doc.inventory.items.forEach(keepApart); // 不是這版寫的裝備（例如匯入的）也一起補
      const text = seal(doc);
      const errors = validate(JSON.parse(text));
      if (errors.length) throw new Error(`save invalid: ${errors.join(', ')}`);
      const puts = [[SLOT, text]];
      if (operation) {
        const serial = JSON.stringify(value ?? null);
        if (!serial || serial.length > 1024) throw new Error('operation-result-invalid');
        receipts.push([operation.id, operation.intent, operation.expiresAt, JSON.parse(serial)]);
        puts.push([OP_DEDUP_KEY, JSON.stringify({ saveId: doc.save_meta.save_id, receipts })]);
      }
      return { puts, result: { ok: true, status: 'ok', value, doc, text, created: !base.doc || base.source === 'legacy' }, legacyRaw: base.legacyRaw };
    } catch (e) {
      return { legacyRaw, result: { ok: false, status: 'rejected', reason: errText(e) } };
    }
  };

  const api = {
    floor, me,
    dev,
    // 要不要擋玩家進入，由各層自己決定；dev 模式一律回 true
    async isUnlocked(n = floor) {
      if (dev) return true;
      const { doc } = await api.load(PEEK); // 只是查一下，樓層畫面沒有跟著更新
      return isUnlocked(doc, n);
    },
    // 儲存狀態：backend 是 'indexeddb'、'custom'、'memory'（不會保存）或 'readonly'；persistent 為 false 時要提示玩家
    async storageStatus() {
      await S();
      return { backend, persistent: !degraded, ...(tempMode ? { temp: true } : {}), reason: degraded ? issue : null, notice: degraded ? curNotice() : null };
    },
    // status：ok / empty / readonly（版本太新）/ unusable（壞掉）/ unavailable（儲存裝置出問題，又沒有可信的存檔內容）。
    // source: 'legacy' 表示內容或問題來自舊鍵。
    load: moded(async (how) => {
      newest = 0;
      const [raw, x] = await readWith(SLOT, SWAP_KEY);
      const no = x === undefined ? x : swapNo(x);
      const read = (r, t, loadedRaw = raw, swap = no) => {
        if (how !== PEEK && (r.status === 'ok' || r.status === 'empty')) {
          // 已有故障待核對時，重讀發現不同就拒絕先前排入的寫入。
          // 若之前沒有故障，只記住畫面換過，等遇到故障時再判斷；若主檔已被整份換掉，同樣拒絕重讀前已排入的舊寫入。
          const changed = !degraded && pendingCheck &&
            (!matches(loadedRaw, no, pendingCheck, r.legacyRaw) || !matches(loadedRaw, no, screen, r.legacyRaw));
          const swapped = !degraded && Boolean(r.doc && replaced(r.doc, no));
          if (swapped && !guard && !readOnly && screen) {
            turns++;
            degrade('replaced', true);
            return loadNow(how);
          }
          if (guard && (changed || swapped)) tellReplaced();
          if ((changed || swapped) && !guard) turns++;
          if (!degraded) rebase(r.doc, no);
          if (!degraded) {
            const same = screen && matches(loadedRaw, no, screen, r.legacyRaw);
            screen = Object.assign(same ? screen : {}, { raw: loadedRaw, no, legacy: loadedRaw == null ? (r.legacyRaw ?? null) : null });
            if (changed) pendingCheck = null; // 已排隊的由 turns 擋下
            else settle();
          }
        }
        return view(r, t, swap);
      };
      if (degraded && !tempMode && raw == null) return { ...view({ status: 'unavailable', reason: replacedDegraded ? 'replaced' : 'storage' }), notice: curNotice() };
      const r = pick(raw);
      // 確認主檔是空的、舊鍵可以匯入：這次就寫成主檔（同一個交易裡再確認一次主檔還是空的）。dev／唯讀不寫
      if (r.source === 'legacy' && r.status === 'ok' && !readOnly) {
        const text = seal(r.doc);
        const t = target();
        try {
          const done = await store.update((cur) => {
            if (t.formal && degraded) return false;
            note(cur);
            return cur == null ? { puts: [[SLOT, text]], result: true } : { result: false };
          });
          if (done) { note(text); return read(r, t, text); }
          return loadNow(how); // 別的分頁剛好先寫了：重讀（已經輪到自己，不再排隊）
        } catch (e) {
          degrade(e);
          return { ...view({ status: 'unavailable', reason: 'storage' }), notice: STORAGE_NOTICE };
        }
      }
      return read(r);
    }),
    // 結果一律是物件，不丟例外：成功 { ok: true, status: 'ok', value, doc, persistent }；
    // 不寫入時 { ok: false, status, reason }，status 是 'readonly'、'unusable'、'rejected'（寫了不該寫的、驗證不過）或 'unavailable'。
    // 回呼或資料遭拒時，不會把被拒的內容寫進主檔。同一次 patch 的回呼最多執行一次。
    // 正式交易因儲存錯誤失敗，符合重試條件時最多再試一次。第一次已提交的效果不會回滾。
    // 連續兩次儲存失敗，或寫入時發現衝突但樓層沒接通知，都可能依 fallback 改存記憶體或轉為唯讀。
    patch: moded(async (fn, turn, basis, operation) => {
      waiting--;
      const old = Boolean(basis && screen && basis !== screen); // 排進來之後，重讀看到了別頁的新進度。平常照樣合併，遇到故障就當成畫面過期
      const check = pendingCheck; // 這一筆要核對的依據
      if (check?.left && --check.left === 0) pendingCheck = null; // 最後一筆。之後的新操作照常合併
      if (readOnly) return { ok: false, status: 'readonly', reason: 'session' };
      if (typeof fn !== 'function') return { ok: false, status: 'rejected', reason: 'patch needs a function' };
      if (operation && (operationUnconfirmed || (degraded && !tempMode))) return opUnavailable();
      await S();
      if (operation && (operationUnconfirmed || (degraded && !tempMode))) return opUnavailable();
      if (backend === 'readonly') return RO();
      if (turn !== turns) return REPLACED();
      if (operation && store.atomicKeys !== true) return { ok: false, status: 'rejected', reason: 'operation-backend' };
      newest = 0;
      let ran = null;
      const swapValue = x => Array.isArray(x) ? x[0] : x;
      const runner = (formal) => {
        const body = writeBody(fn, formal, check, old, operation);
        return (raw, x, retry = false) => {
          const swap = swapValue(x);
          const no = swap === undefined ? swap : swapNo(swap);
          const out = body(raw, no, retry, Array.isArray(x) ? x[1] : undefined);
          ran = { raw, no, out, result: out.result };
          return out;
        };
      };
      let wrote = target();
      const run = runner(wrote.formal);
      const runUpdate = tx => operation ? store.update(tx, SLOT, [SWAP_KEY, OP_DEDUP_KEY])
        : wrote.formal ? store.update(tx, SLOT, SWAP_KEY) : store.update(tx);
      // 第一次交易失敗且回呼已算出結果時，重試交易不重跑回呼：
      // 先擋下已換檔或序號變動，再看第一次是否其實已經寫成，最後核對主檔原文（空主檔時也核對舊鍵）都沒變才寫入。
      const replay = (curRaw, curX) => {
        const swap = swapValue(curX);
        const curNo = swap === undefined ? swap : swapNo(swap);
        const stop = (res, swapped = false) => (ran = { raw: curRaw, no: curNo, out: { result: res, swapped }, result: res }).out;
        if (wrote.formal && degraded) return stop(REPLACED(), true);
        note(curRaw);
        if (stale || curNo !== ran.no) return stop(REPLACED(), true);
        if (curRaw === ran.result.text) return { result: ran.result };
        if (operation && !validOperation(operation, Date.now())) return stop({ ok: false, status: 'rejected', reason: 'operation-expired-or-invalid' });
        if (curRaw !== ran.raw) return stop(REPLACED());
        if (old || !matches(curRaw, curNo, screen, ran.out.legacyRaw)) return stop(REPLACED());
        if (ran.raw == null) {
          const lr = readLegacy();
          if (lr.kind === 'error') { const { doc: _d, ...res } = LEGACY_UNREADABLE(); return stop(res); }
          if (lr.raw !== (ran.out.legacyRaw ?? null)) return stop(REPLACED());
        }
        return ran.out;
      };
      let result;
      // 沒接 onReplaced 時，若寫入交易查到衝突或別頁換檔，交給下方降級流程。
      const outdated = (res) => !guard && res.reason === 'replaced' && res.notice === REPLACED_NOTICE;
      let failed = null; // { error, replaced? }：要降級
      let first = null; // 第一次交易算出的結果
      try {
        result = await runUpdate(run);
        if (outdated(result)) failed = ran?.out?.swapped ? { error: 'replaced', replaced: true } : { error: check.error };
      } catch (e) {
        if (degraded) return UNAVAILABLE(errText(e)); // 記憶體後端不會出錯；真的出錯也不丟例外
        failed = { error: e };
        if (!ran || ran.result.ok) {
          first = ran;
          try {
            result = await runUpdate(ran && !ran.result.duplicate ? replay : (raw, x) => run(raw, x, true));
            if (outdated(result)) {
              if (ran?.out?.swapped) failed = { error: 'replaced', replaced: true };
            } else {
              failed = null;
              // 保留這一筆讀取失敗的原回報。下一筆（含已排隊的）讀得到時，仍須核對畫面。
              if (['unavailable', 'readonly', 'unusable'].includes(result.status)) {
                if (pendingCheck) delete pendingCheck.left; // 又壞了一次：重新等下一次重讀或存成
                const basis = screen ?? (first && { raw: first.raw, no: first.no, legacy: first.out.legacyRaw ?? null });
                if (!pendingCheck && basis) pendingCheck = { ...basis, error: e };
              } else {
                pendingCheck = { error: e }; // 存成的由下面更新 screen 後再 settle
                if (!result.ok) settle(screen ?? { raw: ran.raw, no: ran.no, legacy: ran.out.legacyRaw ?? null }); // 回呼被拒，沒有寫
              }
            }
          } catch (e2) {
            failed = { error: e2 };
          }
        }
      }
      if (failed) {
        if (ran && outdated(ran.result)) ran = first; // 有第一次的結果就放進記憶體，沒有就在記憶體上跑回呼
        degrade(failed.error, Boolean(failed.replaced));
        // 正式交易結果不明時，不在記憶體補做同一筆付費操作。
        if (operation) {
          operationUnconfirmed = !failed.replaced;
          return UNAVAILABLE(failed.replaced ? 'replaced' : 'operation-unconfirmed', curNotice());
        }
        if (backend === 'readonly') return RO();
        wrote = target(); // 改寫記憶體
        if (ran) {
          result = ran.result;
          if (result.ok) await store.update(() => ({ puts: [[SLOT, result.text]] }));
        } else {
          result = await store.update(runner(false)); // 回呼還沒跑過
        }
      }
      if (result.reason === 'replaced' && result.notice === REPLACED_NOTICE) tellReplaced();
      if (result.duplicate) return { ...result, ...modeOf(wrote), doc: clone(result.doc) };
      if (result.ok) {
        note(result.text);
        // 這筆已寫進正式主檔，等它完成時收到換檔通知而降級：記憶體副本也補上這一筆
        if (replacedDegraded && wrote.formal) await store.update(() => ({ puts: ran.out.puts ?? [[SLOT, result.text]] }));
        if (!degraded && wrote.formal) {
          saved(result.text, ran.no);
          settle();
        }
        if (!degraded && (seen === null || result.created)) rebase(result.doc, ran.no);
        Object.assign(result, modeOf(wrote));
        await mirrorOut(result.text, result.doc.save_meta, [ran.raw]);
        announce({ rev: result.doc.save_meta.rev, by: me });
        // 第一次成功寫入後，請瀏覽器不要在空間不足時自動清掉（被拒絕也照常玩，不提示）
        if (!degraded && !askedPersist && typeof storage?.persist === 'function') {
          askedPersist = true;
          try { Promise.resolve(storage.persist()).catch(() => {}); } catch { /* 不支援就算了 */ }
        }
        delete result.text;
        result.doc = clone(result.doc);
      }
      return result;
    }),
    // 玩家明確選擇「放棄損壞的存檔、重新開始」或「匯入 .sao.json」時才用。
    // 舊主檔（以及還沒匯入、即將被鏡像蓋掉的舊鍵原文）和新內容在同一個交易裡存進隔離區；交易失敗就什麼都不改，回報失敗。
    replace: moded(async (rawOrNull, { confirmed } = {}) => {
      if (readOnly) return { ok: false, status: 'readonly', reason: 'session' };
      if (confirmed !== true) return { ok: false, status: 'rejected', reason: 'needs player confirmation' };
      await S();
      if (backend === 'readonly') return RO();
      newest = 0;
      let doc, name;
      if (rawOrNull == null) { name = playerId(); doc = createDefault(floor, name || undefined); }
      else {
        const next = inspect(rawOrNull);
        if (next.status !== 'ok') return { ok: false, status: next.status === 'readonly' ? 'readonly' : 'unusable', reason: next.reason };
        doc = next.doc;
        const items = gearIssues(doc);
        if (items.length) return { ok: false, status: 'unusable', reason: 'item-uid', items, notice: ITEM_UID_NOTICE };
        doc.inventory.items.forEach(keepApart);
      }
      doc.saved_at_iso = new Date().toISOString();
      doc.save_meta = isObj(doc.save_meta) ? doc.save_meta : {};
      // 全部重新開始：留下時間，還沒搬過舊進度的樓層就不會自動搬回來（見 w.once）
      // 匯入的檔案原本就有這個時間時也換成現在：別的分頁還在等玩家回答的舊問題就不會套到這份進度
      if (rawOrNull == null || doc.save_meta.restarted_at) doc.save_meta.restarted_at = doc.saved_at_iso;
      // 匯入檔的識別碼和舊鍵處理紀錄屬於匯出它的那份主檔，在這裡不算數
      doc.save_meta.save_id = newSaveId();
      delete doc.save_meta.legacy_digest;
      let text = seal(doc);
      const wrote = target();
      let r, no, safe = [], attempted = null;
      try {
        r = await store.update((raw, x) => {
          if (wrote.formal && degraded) return { result: { retryMemory: true } };
          note(raw);
          // 隔離副本放在主檔前面（localStorage 後端依這個順序寫，旁鍵失敗時主檔不變）
          const puts = [];
          const temp = wrote.formal && !store.durable; // 副本不一定留得住：舊鍵留著，新主檔也不記成處理過
          let old = raw;
          safe = temp ? [] : [raw];
          // 舊鍵原文：需要時存進隔離區，並在新主檔記下它已經可以換掉
          const keep = (was, copy) => {
            if (copy) puts.push([quarantineKey('quarantine-legacy'), was]);
            if (temp) return;
            safe.push(was);
            doc.save_meta.legacy_digest = checksum(was);
          };
          if (raw != null) {
            puts.push([quarantineKey('quarantine'), raw]);
            const cur = inspect(raw);
            if (cur.status === 'ok' && !temp) {
              // 主檔是好的、已經隔離：它寫過的鏡像和處理過的舊鍵都可以換掉，沿用識別碼和紀錄
              const m = isObj(cur.doc.save_meta) ? cur.doc.save_meta : {};
              if (m.save_id) doc.save_meta.save_id = m.save_id;
              const known = sealed(raw) ? m.legacy_digest : checksum(raw);
              if (known) doc.save_meta.legacy_digest = known;
            }
            // 舊鍵和主檔不同，就可能有主檔沒有的進度：先一起保全（主檔不能用時，關掉鏡像也一樣）。
            // 這時讀不到舊鍵也沒關係：新主檔換了識別碼，之後的寫入不會蓋掉它
            const lr = wrote.formal && (mirror || cur.status !== 'ok') ? readLegacy() : {};
            if (lr.kind === 'found') keep(lr.raw, lr.raw !== raw);
          } else if (wrote.formal && legacy) {
            // 主檔是空的：先保全舊鍵原文（鏡像開著時它即將被蓋掉）。讀不到舊鍵就不替換，關掉鏡像時也一樣
            const lr = readLegacy();
            if (lr.kind === 'error') { const { doc: _d, ...res } = LEGACY_UNREADABLE(); return { result: res }; }
            if (lr.kind === 'found') { old = lr.raw; keep(lr.raw, true); }
          }
          // 重新開始時，已經搬過的紀錄留著（舊存檔讀得懂才有）
          const was = rawOrNull == null ? inspect(old).doc : null;
          if (was?.save_meta?.moved_old) doc.save_meta.moved_old = was.save_meta.moved_old;
          // 讀不到名字：沿用原本的；沒有可用的名字才用預設，並記下來等讀得到再補
          if (rawOrNull == null && name === undefined) {
            const kept = isStr(was?.player?.handle) && was.player.handle;
            if (kept) doc.player.handle = kept;
            if (!kept || was.save_meta?.placeholder_handle) doc.save_meta.placeholder_handle = true;
          }
          text = seal(doc); // 摘要要最後算
          const quarantined = puts.length > 0;
          const prevNo = x === undefined ? undefined : swapNo(x);
          if (wrote.formal && x !== undefined) {
            no = Math.max(prevNo === Number.MAX_SAFE_INTEGER ? 1 : prevNo + 1, Date.now());
            puts.push([SWAP_KEY, String(no)]);
          }
          puts.push([SLOT, text]);
          const res = { ok: true, status: 'ok', quarantined };
          attempted = { prevRaw: raw, prevNo, text, no, result: res };
          return { puts, result: res };
        }, SLOT, SWAP_KEY);
      } catch (e) {
        if (!wrote.formal) return { ...UNAVAILABLE(), backend };
        // 正式交易拋錯時先讀一次主檔與換檔序號確認狀態（這次讀取失敗不另外觸發降級）：
        // 1) 主檔就是這次的新檔 → 視為成功，走完鏡像與廣播；
        // 2) 主檔與交易前完全相同 → 確認沒寫進去，回報失敗且不降級；
        // 3) 回呼沒跑、讀不到、無序號且新舊相同，或主檔已變 → 降級，避免舊畫面蓋掉主檔。
        let checked = null;
        if (attempted) {
          const hasSwap = attempted.no !== undefined;
          try {
            const got = hasSwap ? await store.read(SLOT, SWAP_KEY) : await store.read(SLOT);
            checked = hasSwap && Array.isArray(got) ? got : [got];
          } catch { /* 讀不到就走降級 */ }
        }
        if (checked) {
          const [curRaw, curX] = checked;
          const curNo = curX === undefined ? curX : swapNo(curX);
          const ambiguous = attempted.no === undefined && attempted.text === attempted.prevRaw;
          if (!ambiguous && curRaw === attempted.text && curNo === attempted.no) { r = attempted.result; pendingCheck = { error: e }; }
          else if (!ambiguous && curRaw === attempted.prevRaw && curNo === attempted.prevNo) {
            pendingCheck = { raw: curRaw, no: curNo, error: e };
            return { ...UNAVAILABLE(), backend };
          }
        }
        if (!r) {
          degrade(e);
          return { ...UNAVAILABLE(), backend };
        }
      }
      if (r.retryMemory) return replaceNow(rawOrNull, { confirmed: true });
      if (!r.ok) return r;
      note(text);
      if (!degraded && wrote.formal) { saved(text, no); settle(); }
      if (!degraded) rebase(doc, no);
      Object.assign(r, modeOf(wrote));
      await mirrorOut(text, doc.save_meta, safe); // 降級、暫存模式時不會鏡像
      announce({ rev: doc.save_meta?.rev ?? 0, by: me, replaced: true, ...(no ? { swap: no } : {}) });
      return r;
    }),
    // 暫存模式：舊鍵讀不到時，玩家明確同意後，改用記憶體裡的暫存存檔繼續玩。
    // 不寫正式主檔、不讀寫舊鍵、不廣播、不呼叫 onStorageIssue；關閉或重新整理分頁後就沒了，保存靠 exportFile。
    // 前置條件不符回 { ok:false, status:'rejected', reason }：session（唯讀）、degraded（已降級，走既有降級流程）、
    // not-needed（這個 session 沒遇過舊鍵讀不到）、main-exists（正式主檔已有內容）。重複呼叫不重置暫存內容。
    async startTemp() {
      const no = (reason) => ({ ok: false, status: 'rejected', reason });
      if (readOnly) return no('session');
      if (!tempMode) {
        await S();
        if (degraded) return no('degraded');
        if (!legacyBlocked) return no('not-needed');
        const raw = await readMain(); // 只讀正式主檔，不碰舊鍵
        if (degraded) return no('degraded');
        if (raw != null) return no('main-exists');
        tempMode = true; degraded = true; issue = 'legacy-unreadable';
        store = memoryAdapter(); backend = 'temp';
        seen = screen = pendingCheck = null; stale = told = false; // 暫存進度和正式主檔無關
      }
      const cur = await store.read(SLOT);
      return { ok: true, status: cur == null ? 'empty' : 'ok', temp: true, backend, persistent: false, notice: TEMP_NOTICE };
    },
    // 目前的主檔原文（降級時是記憶體裡的內容）；主檔是空的時是還沒匯入的舊鍵原文。沒有內容或讀不到回 null
    exportJSON: async () => (await exportable()).raw,
    // 備份提醒用：上次匯出時的 rev、時間，以及現在的內容是不是匯出的那一份；要不要提醒、何時提醒由各層決定（RFC §2.7）
    backupStatus: async () => {
      const raw = await readMain();
      const last = await readMain(EXPORT_KEY);
      const r = inspect(raw);
      const rev = r.doc?.save_meta?.rev ?? 0;
      let exp = null;
      try { exp = last ? JSON.parse(last) : null; } catch { exp = null; }
      const matches = raw != null && isObj(exp) && !!exp.digest && exp.digest === digest(raw);
      // 舊版記的「能匯回」沒有查裝備編號，用現在的規則再看一次；只改這次的回報，不改紀錄
      if (matches && exp.restorable === true && r.doc && gearIssues(r.doc).length) exp = { ...exp, restorable: false, reason: 'unusable:item-uid' };
      // 只有確定「能匯回」的那份匯出才算備份；不能匯回或舊紀錄沒寫的（未知），都不消掉提醒
      const same = matches && exp.restorable === true;
      const known = isObj(exp) && typeof exp.restorable === 'boolean';
      return { rev, exported_rev: exp?.rev ?? null, exported_at: exp?.at ?? null, exported_restorable: known ? exp.restorable : null, exported_reason: known && !exp.restorable ? (exp.reason ?? null) : null, changed_since_export: r.status === 'ok' && !same, persistent: !degraded };
    },
    // 下載 .sao.json 備份；匯入走 importFile。內容來自還沒匯入的舊鍵時，結果帶 source: 'legacy'
    exportFile: async ({ filename, document = globalThis.document, URL: U = globalThis.URL, Blob: B = globalThis.Blob } = {}) => {
      const { raw, source, blocked } = await exportable();
      if (blocked) { const { doc: _d, ...res } = LEGACY_UNREADABLE(); return res; }
      if (raw == null) return { ok: false, status: degraded && !tempMode ? 'unavailable' : 'empty', reason: 'empty' };
      const name = filename || `aincrad-save-${new Date().toISOString().slice(0, 10)}${tempMode ? '-temp' : ''}.sao.json`;
      const blob = new B([raw], { type: 'application/json' });
      // 實際檔案大小（位元組），中文一個字是 3 個位元組
      const bytes = Number.isSafeInteger(blob?.size) ? blob.size : utf8Bytes(raw);
      // 先下載再判斷：下載要在玩家點擊的當下觸發，解碼要等一下
      const url = U.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => U.revokeObjectURL(url), REVOKE_DELAY_MS)?.unref?.(); // unref：Node 測試不必等它
      // 能不能匯回：用本版 importFile 的規則判斷（大小、格式、版本），不保證別的裝置有足夠空間
      // 和 importFile 一樣用 Blob 解碼後的文字判斷（解碼會去掉開頭的 BOM）
      let decoded = raw.replace(/^\uFEFF/, '');
      if (typeof blob?.text === 'function') { try { decoded = await blob.text(); } catch { /* 退回去掉 BOM 的原文 */ } }
      const check = inspect(decoded);
      const whyNot = bytes > MAX_IMPORT_BYTES ? 'too large'
        : check.status === 'ok' ? (gearIssues(check.doc).length ? 'unusable:item-uid' : null)
          : check.status === 'readonly' ? 'newer-major' : `unusable:${check.reason}`;
      const restorable = whyNot == null;
      const rev = check.doc?.save_meta?.rev ?? 0;
      // 只記在旁邊的鍵，不改存檔本身。匯出的是舊鍵時不記：主檔還沒建立，匯入後內容也不同
      if (!readOnly && !source) try { await store.update(() => ({ puts: [[EXPORT_KEY, JSON.stringify({ rev, at: new Date().toISOString(), digest: digest(raw), restorable, ...(whyNot ? { reason: whyNot } : {}) })]] }), EXPORT_KEY); } catch { /* 記不到也不影響下載 */ }
      // 不能匯回（太大、壞掉、版本較新）時照樣讓玩家把原文存下來救援，但明白回報原因
      return { ok: true, filename: name, bytes, restorable, ...(restorable ? {} : { reason: whyNot, limit: MAX_IMPORT_BYTES }), ...(source ? { source } : {}), persistent: !degraded };
    },
    // 匯入 .sao.json（<input type=file> 的 File 或 Blob）。先讓玩家確認，舊存檔會留在隔離區
    importFile: moded(async (file, { confirmed } = {}) => {
      const no = (reason) => ({ ok: false, status: 'rejected', reason });
      if (confirmed !== true) return no('needs player confirmation');
      if (!file || typeof file.text !== 'function') return no('not a file');
      if (file.size > MAX_IMPORT_BYTES) return no('too large');
      let text;
      try { text = await file.text(); } catch (e) { return no(errText(e)); }
      return replaceNow(text, { confirmed: true }); // 已經輪到自己，不再排隊
    }),
    // 自己傳 channel 進來時，卸載前請先呼叫這裡回傳的取消函式
    onChange(cb) {
      if (!bc) return () => {};
      const c = bc; const h = (e) => {
        if (tempMode) return; // 暫存分頁不收正式分頁的通知
        if (!e.data?.swap) { cb(e.data); return; }
        const { swap: _, ...data } = e.data; // 換檔序號只給模組自己用
        cb(data);
      };
      c.addEventListener('message', h);
      return () => c.removeEventListener('message', h);
    },
    // 樓層卸載時呼叫：關掉本模組自己開的 BroadcastChannel（樓層自己傳進來的 channel 不動）
    close() { try { bc?.removeEventListener?.('message', heard); } catch { /* 頻道已關 */ } if (ownChannel) try { bc?.close(); } catch { /* 已關閉 */ } bc = null; },
  };
  // 同一個 session 的讀寫排隊，前一件真正結束才做下一件。否則後一件先出錯而降級時，
  // 前一件可能還在正式交易裡：它的結果進不了降級後的內容，也會跳過舊鍵的檢查。
  // 這些方法不能互相呼叫排隊後的版本，會等自己；isUnlocked 只呼叫 load，跟著它排隊
  const { load: loadNow, replace: replaceNow } = api;
  const patch = api.patch;
  let tail = Promise.resolve();
  for (const k of ['load', 'replace', 'exportJSON', 'backupStatus', 'exportFile', 'importFile', 'startTemp']) {
    const run = api[k];
    api[k] = (...args) => {
      const p = tail.then(() => run(...args)); tail = p.catch(() => {}); return p;
    };
  }
  const queuePatch = (fn, op) => {
    const turn = turns, basis = screen;
    waiting++;
    const p = tail.then(() => patch(fn, turn, basis, op));
    tail = p.catch(() => {});
    return p;
  };
  api.patch = fn => queuePatch(fn);
  api.patchOnce = (operation, fn) => queuePatch(fn, { ...operation });
  return api;
}
