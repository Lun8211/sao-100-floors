// 第 34 層 3D 哨站鎮 — 本地存檔（localStorage，零二進位）
// ai_assisted: true | ai_role: 人類層主定機制，AI 協助實作，待層主逐字審校 | human_curator: @jacky013579
// 單一存檔槽，只保留最新一筆：每次寫入覆寫主存檔，並自動刪除本層舊備份/暫存
// key（sao-floor034- 前綴、非主存檔者），不累積。本層 key 總量上限 64KB：
// 寫入前先清舊 key＋壓縮欄位（數值四捨五入、省略預設值），仍超限則拒存、
// 保留舊存檔不覆寫、不崩潰。啟動時清理遺留暫存/舊版 key（絕不刪主進度）。
// 主存檔不自動刪除；超過 30 天僅由選單提示久未遊玩。壞檔/版本不符不崩潰、
// 不自動覆寫，由選單設定頁提示玩家刪除重置或手動覆寫。
export const SAVE_PREFIX = "sao-floor034-";
export const SAVE_KEY = SAVE_PREFIX + "save"; // 舊本地存檔：遷移後保留備份，不再寫入
export const LOCAL_KEY = SAVE_PREFIX + "local"; // 位置/畫質/音效等本地偏好（不進共用存檔）
export const SAVE_VERSION = 1;
export const SAVE_MAX_BYTES = 64 * 1024; // 本層 localStorage key 總量上限（含 key 名，UTF-8 bytes）
export const SAVE_STALE_MS = 30 * 24 * 60 * 60 * 1000; // 超過 30 天提示久未遊玩（不刪檔）

const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const num = (v, fallback, lo = -Infinity, hi = Infinity) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
const bool = (v, fallback = false) => typeof v === "boolean" ? v : fallback;
const str = (v, fallback = "", max = 200) =>
  typeof v === "string" ? v.slice(0, max) : fallback;
const round = (v, dp) => { const f = 10 ** dp; return Math.round(v * f) / f; };

const utf8Encoder = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;
export function utf8Bytes(s) {
  const text = typeof s === "string" ? s : "";
  if (utf8Encoder) return utf8Encoder.encode(text).length;
  let n = 0; // 無 TextEncoder 時的後備計算
  for (const ch of text) {
    const c = ch.codePointAt(0);
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  return n;
}
export function formatBytes(bytes) {
  const n = Number.isFinite(bytes) ? Math.max(0, Math.floor(bytes)) : 0;
  return `${n.toLocaleString("en-US")} bytes（${(n / 1024).toFixed(2)} KB）`;
}

/* 列出本層全部 key（只認 sao-floor034- 前綴，其他樓層/網站的 key 一律不碰）。
   只讀 key 名、不讀其他 key 的值；storage 異常時回傳已收集到的部分，不崩潰。 */
export function listFloorKeys(storage) {
  const keys = [];
  if (!storage) return keys;
  try {
    if (typeof storage.key === "function" && Number.isFinite(storage.length)) {
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (typeof k === "string" && k.startsWith(SAVE_PREFIX)) keys.push(k);
      }
    } else {
      for (const k of Object.keys(storage))
        if (k.startsWith(SAVE_PREFIX)) keys.push(k);
    }
  } catch (_) { /* 回傳已收集到的 key */ }
  return keys;
}

function readRaw(storage, key) {
  try {
    const v = typeof storage.getItem === "function" ? storage.getItem(key) : storage[key];
    return typeof v === "string" ? v : v == null ? "" : String(v);
  } catch (_) { return ""; }
}
function removeRaw(storage, key) {
  if (typeof storage.removeItem === "function") storage.removeItem(key);
  else delete storage[key];
}

/* 本層 key 總量（key 名＋值，UTF-8 bytes）與 key 數量，供上限檢查與選單顯示。 */
export function storageUsage(storage) {
  const keys = [];
  let totalBytes = 0, mainBytes = 0;
  for (const key of listFloorKeys(storage)) {
    const bytes = utf8Bytes(key) + utf8Bytes(readRaw(storage, key));
    keys.push({ key, bytes });
    totalBytes += bytes;
    if (key === SAVE_KEY) mainBytes = bytes;
  }
  return { keyCount: keys.length, totalBytes, mainBytes, maxBytes: SAVE_MAX_BYTES, keys };
}

/* 清理本層遺留暫存/舊版/備份 key：只刪 sao-floor034- 前綴且非主存檔者，
   絕不刪主進度（SAVE_KEY），也不碰其他前綴。回傳已刪清單與釋放 bytes。 */
export function cleanupLegacyKeys(storage) {
  const removed = [];
  let freedBytes = 0;
  if (!storage) return { removed, removedCount: 0, freedBytes };
  for (const key of listFloorKeys(storage)) {
    if (key === SAVE_KEY || key === LOCAL_KEY) continue; // 舊存檔備份與本地偏好永遠保留
    const bytes = utf8Bytes(key) + utf8Bytes(readRaw(storage, key));
    try { removeRaw(storage, key); removed.push(key); freedBytes += bytes; }
    catch (_) { /* 單一 key 刪不掉不崩潰，其餘照清 */ }
  }
  return { removed, removedCount: removed.length, freedBytes };
}

// M13: timestamp 合理範圍（2000 年後、未來容忍 7 天時鐘誤差）；範圍外視同未知 0
export function sanitizeSavedAt(v, now = Date.now()) {
  return Number.isFinite(v) && v >= 946684800000 && v <= now + 7 * 24 * 60 * 60 * 1000
    ? Math.floor(v) : 0;
}
export function isStaleSave(savedAt, now = Date.now()) {
  return Number.isFinite(savedAt) && savedAt > 0 && now - savedAt > SAVE_STALE_MS;
}
export function saveAgeDays(savedAt, now = Date.now()) {
  if (!Number.isFinite(savedAt) || savedAt <= 0 || now <= savedAt) return 0;
  return Math.floor((now - savedAt) / (24 * 60 * 60 * 1000));
}

function sanitizeZoneMap(input, fallback, lo, hi) {
  const out = {};
  for (const id of ["A", "B", "C", "D", "E"])
    out[id] = num(isObj(input) ? input[id] : undefined, fallback[id], lo, hi);
  return out;
}
function sanitizeRest(input) {
  const out = {};
  for (const id of ["A", "B", "C", "D", "E"])
    out[id] = bool(isObj(input) ? input[id] : undefined, false);
  // 制度上同時最多一區休獵；壞資料多區 true 時只保留第一區
  let seen = false;
  for (const id of ["A", "B", "C", "D", "E"]) {
    if (out[id] && seen) out[id] = false;
    if (out[id]) seen = true;
  }
  out.E = false;
  return out;
}
const SANITIZE_MAX_ENTRIES = 128; // M13: 筆數上限，壞檔塞爆物件不拖垮讀檔
function sanitizeFlags(input) {
  const out = {};
  if (!isObj(input)) return out;
  for (const [k, v] of Object.entries(input)) {
    if (Object.keys(out).length >= SANITIZE_MAX_ENTRIES) break;
    if (!/^flag_f034_[a-z0-9_]+$/.test(k)) continue;
    if (typeof v === "boolean") out[k] = v;
    else if (Number.isFinite(v)) out[k] = Math.min(1000000, Math.max(0, Math.floor(v)));
  }
  return out;
}
function sanitizeInventory(input, defaults) {
  const out = { ...defaults };
  if (!isObj(input)) return out;
  for (const [k, v] of Object.entries(input)) {
    if (Object.keys(out).length >= SANITIZE_MAX_ENTRIES) break;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(k)) continue;
    if (Number.isFinite(v)) out[k] = Math.min(999999999, Math.max(0, Math.floor(v)));
  }
  return out;
}

/* 背包（2026-12-26 新增）：容量 20–60（10 的倍數）、待拾掉落清單上限 32 筆。
   舊存檔無 bag 欄位 → 預設 20 格/無待拾，主程式再做素材計數遷移不遺失。 */
function sanitizeBag(input) {
  const cap = isObj(input) && Number.isFinite(input.capacity)
    ? Math.min(60, Math.max(20, Math.round(input.capacity / 10) * 10)) : 20;
  const pending = [];
  if (isObj(input) && Array.isArray(input.pending))
    for (const p of input.pending.slice(0, 32)) {
      if (!isObj(p) || !/^[a-z0-9][a-z0-9-]*$/.test(p.id || "") || !Number.isFinite(p.n)) continue;
      const n = Math.min(999999999, Math.max(0, Math.floor(p.n)));
      if (n > 0) pending.push({ id: p.id, n });
    }
  return { capacity: cap, pending };
}

/* 壓縮存檔欄位（不改原物件）：數值四捨五入到夠用精度、省略等於預設值的欄位
   （validateSave 讀檔時會補回同一預設值，不遺失進度）。背包 0 與生態各區值
   不省略——省略會被預設值「復活」。只保留已知欄位，避免未知大欄位累積膨脹；
   鍛造模組資料原樣保留、僅遞迴四捨五入浮點數。資料不完整回傳 null。 */
export function compactSaveData(data) {
  if (!isObj(data) || !isObj(data.player) || !isObj(data.ecology) || !isObj(data.inventory))
    return null;
  const p = data.player, eco = data.ecology, set = isObj(data.settings) ? data.settings : {};
  const player = {};
  if (Number.isFinite(p.x)) player.x = round(p.x, 2);
  if (Number.isFinite(p.z)) player.z = round(p.z, 2);
  if (Number.isFinite(p.yaw)) player.yaw = round(p.yaw, 4);
  if (Number.isFinite(p.camYaw)) player.camYaw = round(p.camYaw, 4);
  if (Number.isFinite(p.camPitch) && round(p.camPitch, 3) !== 0.34)
    player.camPitch = round(p.camPitch, 3);
  if (Number.isFinite(p.camDist) && round(p.camDist, 3) !== 9.5)
    player.camDist = round(p.camDist, 3);
  if (Number.isFinite(p.hp)) player.hp = Math.max(1, Math.ceil(p.hp));
  if (Number.isFinite(p.weaponIdx) && Math.floor(p.weaponIdx) !== 0)
    player.weaponIdx = Math.floor(p.weaponIdx);
  if (Number.isFinite(p.objectiveStage) && Math.floor(p.objectiveStage) !== 0)
    player.objectiveStage = Math.floor(p.objectiveStage);
  const objectiveText = str(p.objectiveText, "", 300);
  if (objectiveText) player.objectiveText = objectiveText;
  if (Number.isFinite(p.gameMinutes) && round(p.gameMinutes, 1) !== 480)
    player.gameMinutes = round(p.gameMinutes, 1);

  const inventory = {};
  for (const [k, v] of Object.entries(data.inventory)) {
    if (Object.keys(inventory).length >= SANITIZE_MAX_ENTRIES) break;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(k) || !Number.isFinite(v)) continue;
    inventory[k] = Math.min(999999999, Math.max(0, Math.floor(v))); // 0 也保留，避免讀檔被預設數量復活
  }

  const pop = {}, kills = {};
  for (const id of ["A", "B", "C", "D", "E"]) {
    if (isObj(eco.pop) && Number.isFinite(eco.pop[id])) pop[id] = round(eco.pop[id], 2);
    if (isObj(eco.kills) && Number.isFinite(eco.kills[id]))
      kills[id] = Math.max(0, Math.floor(eco.kills[id]));
  }
  const rest = {};
  for (const [id, v] of Object.entries(sanitizeRest(eco.rest))) if (v) rest[id] = true;
  const ecology = { pop, kills };
  if (Number.isFinite(eco.day) && Math.floor(eco.day) !== 0)
    ecology.day = Math.floor(eco.day);
  if (Object.keys(rest).length) ecology.rest = rest;

  const flags = {};
  for (const [k, v] of Object.entries(sanitizeFlags(data.flags)))
    if (v === true || (Number.isFinite(v) && v > 0)) flags[k] = v;

  const settings = {};
  if (["high", "medium", "low"].includes(set.quality)) settings.quality = set.quality;
  if (set.musicMuted === true) settings.musicMuted = true;
  if (set.sfxMuted === true) settings.sfxMuted = true;
  if (set.reduceFlicker === true) settings.reduceFlicker = true;

  const out = { version: SAVE_VERSION, player, inventory, ecology };
  const savedAt = sanitizeSavedAt(data.savedAt);
  if (savedAt > 0) out.savedAt = savedAt;
  const playerId = str(data.playerId, "", 40).replace(/[\u0000-\u001f\u007f]/g, "");
  if (playerId && playerId !== "PLAYER") out.playerId = playerId;
  const bag = sanitizeBag(data.bag);
  if (bag.capacity !== 20 || bag.pending.length) out.bag = bag; // 預設值省略省空間
  if (isObj(data.forge)) out.forge = deepRoundNumbers(data.forge, 0);
  if (Object.keys(flags).length) out.flags = flags;
  if (Object.keys(settings).length) out.settings = settings;
  return out;
}
function deepRoundNumbers(value, depth) {
  if (Number.isFinite(value)) return Number.isInteger(value) ? value : round(value, 4);
  if (typeof value === "string") return value.slice(0, 500); // M13: 字串長度上限
  if (depth > 8 || !value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.slice(0, 256).map(v => deepRoundNumbers(v, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(value).slice(0, 256)) out[k] = deepRoundNumbers(v, depth + 1);
  return out;
}

/* 驗證＋正規化存檔。回傳 {ok:true,data} 或 {ok:false,reason}；
   欄位缺失用預設補齊（向前相容），型別全錯/版本不符才判壞檔。 */
export function validateSave(raw, defaults) {
  if (!isObj(raw)) return { ok: false, reason: "存檔內容不是物件" };
  if (raw.version !== SAVE_VERSION)
    return { ok: false, reason: `存檔版本不符（檔案 v${raw.version ?? "?"}，本版 v${SAVE_VERSION}）` };
  if (!isObj(raw.player) || !isObj(raw.ecology) || !isObj(raw.inventory))
    return { ok: false, reason: "存檔缺少必要欄位（player/ecology/inventory）" };
  const p = raw.player, eco = raw.ecology, set = isObj(raw.settings) ? raw.settings : {};
  const quality = ["auto", "high", "medium", "low"].includes(set.quality) ? set.quality : "auto";
  const data = {
    version: SAVE_VERSION,
    savedAt: sanitizeSavedAt(raw.savedAt),
    playerId: str(raw.playerId, "PLAYER", 40).replace(/[\u0000-\u001f\u007f]/g, "") || "PLAYER",
    player: {
      x: num(p.x, defaults.player.x, -348, 348),
      z: num(p.z, defaults.player.z, -348, 348),
      yaw: num(p.yaw, defaults.player.yaw),
      camYaw: num(p.camYaw, defaults.player.camYaw),
      camPitch: num(p.camPitch, 0.34, -0.55, 1.15),
      camDist: num(p.camDist, 9.5, 4.5, 17),
      hp: num(p.hp, defaults.player.hp, 1, defaults.player.maxHp),
      weaponIdx: Math.floor(num(p.weaponIdx, 0, 0, 2)),
      objectiveStage: Math.floor(num(p.objectiveStage, 0, 0, 9)),
      objectiveText: str(p.objectiveText, "", 300),
      gameMinutes: num(p.gameMinutes, 480, 0, 10000000)
    },
    inventory: sanitizeInventory(raw.inventory, defaults.inventory),
    bag: sanitizeBag(raw.bag),
    // 鍛造共用模組 toJSON() 原樣保存（其自身 version 由 forge.load 驗證）；
    // M13/H2: gear 筆數上限（內容驗證在 main forgeGear，顯示時跳過未知 base）
    forge: isObj(raw.forge)
      ? { ...raw.forge,
          ...(Array.isArray(raw.forge.gear) ? { gear: raw.forge.gear.slice(0, 100) } : {}) }
      : null,
    ecology: {
      day: Math.floor(num(eco.day, 0, 0, 100000)),
      pop: sanitizeZoneMap(eco.pop, defaults.ecology.pop, 0, 100),
      kills: sanitizeZoneMap(eco.kills, defaults.ecology.kills, 0, 100000),
      rest: sanitizeRest(eco.rest)
    },
    flags: sanitizeFlags(raw.flags),
    settings: {
      quality,
      musicMuted: bool(set.musicMuted),
      sfxMuted: bool(set.sfxMuted),
      reduceFlicker: bool(set.reduceFlicker)
    }
  };
  // 位置半徑 clamp（與主程式活動範圍一致）
  const r = Math.hypot(data.player.x, data.player.z);
  if (r > 348) { data.player.x *= 348 / r; data.player.z *= 348 / r; }
  return { ok: true, data };
}

export function readSave(storage, defaults) {
  const usage = storageUsage(storage);
  let text = null;
  try { text = storage.getItem(SAVE_KEY); }
  catch (e) {
    return { state: "unavailable", reason: "localStorage 不可用：" + e.message, usage };
  }
  if (text === null || text === "") return { state: "empty", usage };
  if (typeof text !== "string" || utf8Bytes(SAVE_KEY) + utf8Bytes(text) > SAVE_MAX_BYTES)
    return { state: "corrupt", usage,
      reason: `存檔超過大小上限（${formatBytes(utf8Bytes(String(text)))}，上限 ${formatBytes(SAVE_MAX_BYTES)}），未解析` };
  let raw;
  try { raw = JSON.parse(text); }
  catch (_) { return { state: "corrupt", reason: "存檔 JSON 損壞（無法解析）", usage }; }
  const v = validateSave(raw, defaults);
  if (!v.ok) return { state: "corrupt", reason: v.reason, usage };
  return {
    state: "ok", data: v.data, usage,
    stale: isStaleSave(v.data.savedAt), ageDays: saveAgeDays(v.data.savedAt)
  };
}

/* 寫入最新一筆：先壓縮、清本層舊備份/暫存 key，再檢查總量上限；
   仍超限則拒存（舊存檔保留、不覆寫）。成功後本層只剩主存檔一個 key。 */
export function writeSave(storage, data, opts = {}) {
  const maxBytes = Number.isFinite(opts.maxBytes) && opts.maxBytes > 0
    ? Math.floor(opts.maxBytes) : SAVE_MAX_BYTES;
  const compact = compactSaveData(data);
  if (!compact)
    return { ok: false, bytes: 0, maxBytes, cleaned: [],
      reason: "存檔資料不完整（缺少 player/ecology/inventory），未寫入" };
  let text;
  try { text = JSON.stringify(compact); }
  catch (e) {
    return { ok: false, bytes: 0, maxBytes, cleaned: [],
      reason: "存檔序列化失敗，未寫入：" + e.message };
  }
  const bytes = utf8Bytes(SAVE_KEY) + utf8Bytes(text);
  const cleanup = cleanupLegacyKeys(storage); // 只保留最新一筆：舊備份/暫存先刪
  const after = storageUsage(storage);
  const projected = after.totalBytes - after.mainBytes + bytes;
  if (projected > maxBytes)
    return { ok: false, overLimit: true, bytes, totalBytes: projected, maxBytes,
      cleaned: cleanup.removed, freedBytes: cleanup.freedBytes,
      reason: `存檔超過上限：壓縮後本層總量 ${formatBytes(projected)}，` +
        `上限 ${formatBytes(maxBytes)}，已拒絕寫入（舊存檔保留未覆寫）` };
  try {
    storage.setItem(SAVE_KEY, text);
  } catch (e) {
    try { storage.setItem(SAVE_KEY, text); } // 舊 key 已清，配額釋放後再試一次
    catch (e2) {
      return { ok: false, bytes, maxBytes, cleaned: cleanup.removed,
        freedBytes: cleanup.freedBytes, reason: "寫入失敗：" + e2.message };
    }
  }
  const usage = storageUsage(storage);
  return { ok: true, savedAt: compact.savedAt ?? data.savedAt, bytes,
    totalBytes: usage.totalBytes, keyCount: usage.keyCount, maxBytes,
    cleaned: cleanup.removed, freedBytes: cleanup.freedBytes };
}

export function deleteSave(storage) {
  try {
    storage.removeItem(SAVE_KEY);
    const cleanup = cleanupLegacyKeys(storage); // 明確刪檔時一併清本層暫存/備份
    return { ok: true, cleaned: cleanup.removed };
  } catch (e) { return { ok: false, reason: "刪除失敗：" + e.message }; }
}

export function formatSaveTime(ts) {
  if (!sanitizeSavedAt(ts)) return "未知時間";
  const d = new Date(ts);
  const pad = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/* 本地偏好鍵：位置/鏡頭/設定/playerId。與共用存檔分開，壞掉回 null 不崩潰。 */
export function readLocalPrefs(storage) {
  try { const t = storage?.getItem(LOCAL_KEY); const v = t ? JSON.parse(t) : null;
    return isObj(v) ? v : null; } catch (_) { return null; }
}
export function writeLocalPrefs(storage, prefs) {
  try { storage?.setItem(LOCAL_KEY, JSON.stringify(prefs).slice(0, 8192)); return true; }
  catch (_) { return false; }
}
