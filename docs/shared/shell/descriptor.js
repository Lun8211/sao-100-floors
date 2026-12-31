// 樓層描述檔的檢查（純函式，不碰頁面）。
// 主程式在換層前用它檢查描述檔（欄位寫錯、介面版本不支援、缺少必要服務），沒過就不掛載。
// 這裡只負責判斷，不顯示畫面。

export const SUPPORTED_MODULE_API = [1];

// 可以由樓層開關的共用系統；名稱就是 docs/shared/ 底下的目錄名，只有 SHARED_DIR_NAMES 列的例外。
// 列入的原則：主程式可以代替樓層掛載，而且不需要碰樓層的鏡頭和繪圖。
// docs/shared/ 的每個目錄最好都分到這份清單或下面的不列名單。
// 還沒分類的新目錄，主程式不會掛載它（只有這份清單裡的名稱才會被掛載，效果等同列進不列名單），
// 直到有人把它分類；測試遇到沒分類的目錄預設只提醒，設環境變數 SHELL_STRICT_SHARED_DIRS=1 才會失敗。
export const SHARED_SYSTEMS = ['quest-log', 'exploration', 'interact', 'stats', 'status', 'shop',
  'forge', 'stall', 'life-skills', 'puzzles', 'minigames', 'audio', 'waystone-travel', 'burst'];

// 清單名稱和目錄名不同的例外：清單名稱 → docs/shared/ 底下的目錄名。沒列在這裡的名稱，目錄名就是名稱本身。
// waystone-travel 是路石快捷傳送（docs/shared/travel/）；改名是為了不和主程式自己的換層服務 travel 同名。
export const SHARED_DIR_NAMES = { 'waystone-travel': 'travel' };

// 描述檔還寫舊名字時，當成寫了新名字：舊名字 → 新名字
const RENAMED_SHARED = { travel: 'waystone-travel' };

// 明確不列的目錄和原因
export const NOT_MOUNTED = {
  sky: '會畫 3D',
  'near-weather': '會畫 3D',
  avatar: '會畫 3D',
  models: '會畫 3D',
  outline: '會畫 3D（角色描邊）',
  anime: '會畫 3D（動漫光影材質）',
  'sword-trail': '會畫 3D（劍光）',
  'town-life': '會畫 3D（城鎮人群）',
  water: '會畫 3D（水面材質）',
  'ground-warn': '會畫 3D（地面攻擊預警）',
  elite: '強化版魔物的倍率、換色與出現規則，由樓層套用到自己的魔物',
  'group-photo': '會畫 3D（合照：同伴進場、鏡頭推近）',
  'fps-meter': '測試用的幀率顯示，要樓層在自己的畫面迴圈裡每一幀呼叫，由樓層決定要不要載入',
  'status-hud': '狀態顯示（血條、怪物名牌、傷害數字等）要樓層提供戰鬥和怪物的資料，由樓層決定要不要載入',
  feel: '只算鏡頭偏移量，由樓層套用到自己的鏡頭',
  camera: '鏡頭碰撞，由樓層套用到自己的鏡頭',
  dynres: '動態解析度，由樓層套用到自己的繪圖',
  'seed-port': '樓層的單層頁要放進 The Seed 的網站時才用，由樓層在自己的頁面載入',
  phone: '手機轉向、連點放大和聲音的處理；這一版主程式沒有代掛，由樓層自己決定要不要載入',
  shell: '主程式本身',
  'aincrad-ui': '主程式直接使用（系統選單的外框和設定頁）；選單不算在開關裡',
  'aincrad-hud': '主程式直接使用',
  almanac: '天氣排程和節日日曆的純函式；由主程式的服務使用，不由這份開關清單控制',
  assets: '外置資產的載入器，由樓層在自己的程式裡載入；這一版主程式沒有代掛',
  'aincrad-save': '主程式直接使用（共用存檔）；由 save 服務提供給樓層，不由開關控制',
  'desktop-input': '主程式直接使用',
  acceptance: '不是執行時模組',
  'winter-christmas-pack': '不是執行時模組',
};

// 樓層可以在 uses_settings 列出「我有照做」的設定；只有這六個要由樓層自己照做。
// 略過登入動畫、減少動態效果和 Esc 的處理方式由主程式自己處理，不用列
export const SETTING_KEYS = ['quality', 'observeMode', 'minimap', 'audioMuted', 'audioEffects', 'audioAmbient'];
const SHELL_HANDLED_SETTINGS = ['skipIntro', 'reduceMotion', 'escMode'];

const ID_PATTERN = /^[a-z0-9-]{1,32}$/;

// 給玩家看的說明；細節放在 detail
const MESSAGES = {
  'bad-entry': '這一層的設定有誤，暫時無法進入。',
  'api-unsupported': '這一層和主程式的版本對不上，暫時無法進入。',
  'missing-service': '這一層需要的功能還沒有提供，暫時無法進入。',
};

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.length > 0;
const isId = (v) => typeof v === 'string' && ID_PATTERN.test(v);
// 陣列的空位會被 every 跳過，先展開才檢查得到
const isTextList = (v) => Array.isArray(v) && Array.from(v).every((s) => typeof s === 'string');

// 把任意值寫進 detail；有些值直接串進字串會丟例外
function show(v) {
  try { return typeof v === 'string' ? `'${v}'` : JSON.stringify(v) ?? typeof v; } catch { return typeof v; }
}

const fail = (code, detail) => ({ ok: false, code, message: MESSAGES[code], detail });

export function resolveShared(shared) {
  const warnings = [];
  const fill = (value) => Object.fromEntries(SHARED_SYSTEMS.map((name) => [name, value]));
  if (shared === undefined) return { ok: true, shared: fill(true), warnings };
  if (shared === false) return { ok: true, shared: fill(false), warnings };
  if (!isObject(shared)) return { ok: false, detail: `shared 要是物件或 false，收到 ${show(shared)}` };

  const out = fill(true);
  const oldNames = [];
  const written = new Set(); // 這一輪列舉到、認得的名稱；改名的判斷只看這裡，不回頭再讀一次
  for (const [name, value] of Object.entries(shared)) {
    if (typeof value !== 'boolean') return { ok: false, detail: `shared.${name} 要是布林，收到 ${show(value)}` };
    if (Object.hasOwn(RENAMED_SHARED, name)) oldNames.push([name, value]);
    else if (Object.hasOwn(out, name)) { out[name] = value; written.add(name); }
    else warnings.push(`不認得的共用系統「${name}」，已忽略。`);
  }
  // 舊名字：照舊的意思生效，並提醒已經改名。新舊都寫了就以新名字為準（和寫的先後無關）
  for (const [name, value] of oldNames) {
    const next = RENAMED_SHARED[name];
    if (written.has(next)) {
      warnings.push(out[next] === value
        ? `共用系統「${name}」已經改名為「${next}」，請改寫新名字。`
        : `共用系統「${name}」已經改名為「${next}」，新舊名字都寫了而且值不同，以「${next}」為準，「${name}」的值已忽略；請拿掉舊名字。`);
    } else {
      out[next] = value;
      warnings.push(`共用系統「${name}」已經改名為「${next}」，已當成寫了「${next}」；請改寫新名字。`);
    }
  }
  return { ok: true, shared: out, warnings };
}

// 任務頁用的任務定義：只查外形。陣列；每筆是物件，id 是非空字串；title 有則字串；steps 有則陣列。
// 步驟的細部格式、旗標、重複等由任務頁載入時的任務日誌檢查（pages/journal.js），這裡不引用它。沒寫 quests 不算錯。
function checkQuests(list) {
  if (list === undefined) return null;
  if (!Array.isArray(list)) return `quests 要是陣列，收到 ${show(list)}`;
  for (const [i, q] of Array.from(list).entries()) {
    if (!isObject(q)) return `quests[${i}] 要是物件，收到 ${show(q)}`;
    if (!isText(q.id)) return `quests[${i}].id 要是非空字串，收到 ${show(q.id)}`;
    if (q.title !== undefined && typeof q.title !== 'string') return `quests[${i}].title 要是字串，收到 ${show(q.title)}`;
    if (q.steps !== undefined && !Array.isArray(q.steps)) return `quests[${i}].steps 要是陣列，收到 ${show(q.steps)}`;
  }
  return null;
}

// 地圖頁用的區域名稱：鍵是探索紀錄的區域 ID（和 exploration.js 的 ID 規則一樣），值是非空字串。沒寫不算錯。
const ZONE_ID = /^[a-z0-9][a-z0-9_.-]{0,63}$/;
function checkZones(zones) {
  if (zones === undefined) return null;
  if (!isObject(zones)) return `zones 要是物件，收到 ${show(zones)}`;
  for (const [id, name] of Object.entries(zones)) {
    if (!ZONE_ID.test(id)) return `zones 的鍵要是小寫英數、底線、點、連字號，收到 ${show(id)}`;
    if (!isText(name)) return `zones.${id} 要是非空字串，收到 ${show(name)}`;
  }
  return null;
}

// 曆書服務的開關和設定：沒寫、布林或物件。只查外形；物件裡哪些欄位合法由曆書的設定檢查決定
function checkAlmanac(value) {
  if (value === undefined || typeof value === 'boolean' || isObject(value)) return null;
  return `almanac 要是布林或物件，收到 ${show(value)}`;
}

// 每個場景照做的設定：場景自己有寫就用場景的，沒寫才用樓層的，兩邊都沒寫是空陣列。
// 只留認得的鍵、去掉重複（順序照第一次出現）；不認得的鍵不擋，記進提醒。
// 欄位的外形要先檢查過。結果是新的陣列，不和描述檔共用
function resolveUsesSettings(entry) {
  const warnings = [];
  const clean = (list, at) => {
    const out = [];
    for (const key of list) {
      if (SETTING_KEYS.includes(key)) {
        if (!out.includes(key)) out.push(key);
        continue;
      }
      const text = SHELL_HANDLED_SETTINGS.includes(key)
        ? `${at} 列了「${key}」，這一項由主程式自己處理，不用列，已忽略。`
        : `${at} 列了不認得的設定「${key}」，已忽略。`;
      if (!warnings.includes(text)) warnings.push(text);
    }
    return out;
  };
  const floorList = entry.uses_settings === undefined ? [] : clean(entry.uses_settings, 'uses_settings');
  const usesSettings = {};
  for (const [id, scene] of Object.entries(entry.scenes)) {
    usesSettings[id] = scene.uses_settings === undefined ? [...floorList] : clean(scene.uses_settings, `scenes.${id}.uses_settings`);
  }
  return { usesSettings, warnings };
}

// legacy_skip_login：這一層原本的單層頁帶哪些網址參數就不跑登入。選填，樓層層級。
// 要是物件，鍵和值都是非空字串（空物件等於沒有）
function checkLegacySkipLogin(value) {
  if (value === undefined) return null;
  if (!isObject(value)) return `legacy_skip_login 要是物件，收到 ${show(value)}`;
  for (const key of Object.keys(value)) {
    if (!key) return `legacy_skip_login 的鍵要是非空字串，收到 ${show(key)}`;
    if (!isText(value[key])) return `legacy_skip_login.${key} 要是非空字串，收到 ${show(value[key])}`;
  }
  return null;
}

// 回傳第一個欄位問題的說明；沒有問題回傳 null
function findFieldProblem(entry) {
  if (!isObject(entry)) return `描述檔要是物件，收到 ${show(entry)}`;
  const need = (ok, field, rule, value) => (ok ? null : `${field} ${rule}，收到 ${show(value)}`);

  const { floor, module_api: api, title, renderer, zone_id: zone, entry: start, scenes, required } = entry;
  const basic = need(Number.isInteger(floor) && floor >= 1 && floor <= 100, 'floor', '要是 1–100 的整數', floor)
    ?? need(Number.isInteger(api), 'module_api', '要是整數', api)
    ?? need(isText(title), 'title', '要是非空字串', title)
    ?? need(entry.title_en === undefined || isText(entry.title_en), 'title_en', '要是非空字串', entry.title_en)
    ?? need(isText(renderer), 'renderer', '要是非空字串', renderer)
    ?? need(zone === null || typeof zone === 'string', 'zone_id', '要是字串或 null', zone)
    ?? need(isText(start), 'entry', '要是非空字串', start)
    ?? need(isObject(scenes) && Object.keys(scenes).length > 0, 'scenes', '要是至少有一筆的物件', scenes);
  if (basic) return basic;

  for (const [id, scene] of Object.entries(scenes)) {
    const at = `scenes.${id}`;
    const problem = need(isId(id), at, '的 ID 要是 1–32 字的小寫英數和連字號', id)
      ?? need(isObject(scene), at, '要是物件', scene)
      ?? need(isId(scene.safe_point), `${at}.safe_point`, '要是 1–32 字的小寫英數和連字號', scene.safe_point)
      ?? need(scene.crystal_town === undefined || typeof scene.crystal_town === 'boolean', `${at}.crystal_town`, '要是布林值', scene.crystal_town)
      ?? need(isText(scene.title), `${at}.title`, '要是非空字串', scene.title)
      ?? need(scene.title_en === undefined || isText(scene.title_en), `${at}.title_en`, '要是非空字串', scene.title_en)
      ?? need(typeof scene.load === 'function', `${at}.load`, '要是函式', scene.load)
      ?? need(scene.renderer === undefined || isText(scene.renderer), `${at}.renderer`, '要是非空字串', scene.renderer)
      ?? need(scene.uses_settings === undefined || isTextList(scene.uses_settings), `${at}.uses_settings`, '要是字串陣列', scene.uses_settings);
    if (problem) return problem;
  }

  const lists = need(Object.hasOwn(scenes, start), 'entry', '要是 scenes 裡有的 ID', start)
    ?? need(isTextList(required), 'required', '要是字串陣列', required);
  if (lists) return lists;

  for (const field of ['optional', 'actions', 'hud_slots']) {
    const value = entry[field];
    const problem = need(value === undefined || isTextList(value), field, '要是字串陣列', value);
    if (problem) return problem;
  }

  const questProblem = checkQuests(entry.quests);
  if (questProblem) return questProblem;
  const zoneProblem = checkZones(entry.zones);
  if (zoneProblem) return zoneProblem;
  const almanacProblem = checkAlmanac(entry.almanac);
  if (almanacProblem) return almanacProblem;
  const usesProblem = need(entry.uses_settings === undefined || isTextList(entry.uses_settings), 'uses_settings', '要是字串陣列', entry.uses_settings);
  if (usesProblem) return usesProblem;
  const skipProblem = checkLegacySkipLogin(entry.legacy_skip_login);
  if (skipProblem) return skipProblem;
  return null; // shared 由 checkFloorEntry 接著查：只解讀一次，同一份結果往下用
}

// available：主程式現在有的服務名稱。任何輸入都回傳結果，不丟例外，也不改動 entry。
export function checkFloorEntry(entry, options) {
  try {
    const problem = findFieldProblem(entry);
    if (problem) return fail('bad-entry', problem);
    const sharedResult = resolveShared(entry.shared);
    if (!sharedResult.ok) return fail('bad-entry', sharedResult.detail);

    if (!SUPPORTED_MODULE_API.includes(entry.module_api)) {
      return fail('api-unsupported', `module_api 是 ${entry.module_api}，支援的是 ${SUPPORTED_MODULE_API.join('、')}`);
    }

    const available = Array.isArray(options?.available) ? options.available : [];
    const lacking = (names) => names.filter((name) => !available.includes(name));
    const missing = lacking(entry.required);
    if (missing.length) return fail('missing-service', `required 缺少服務：${missing.join('、')}`);

    const { shared, warnings } = sharedResult;
    const uses = resolveUsesSettings(entry);
    return { ok: true, missingOptional: lacking(entry.optional ?? []), shared, warnings: [...warnings, ...uses.warnings], usesSettings: uses.usesSettings,
      // 單層頁略過登入的參數（新的物件）。沒宣告是 null
      legacySkipLogin: entry.legacy_skip_login === undefined ? null : { ...entry.legacy_skip_login } };
  } catch (err) {
    // 讀欄位時出錯（例如 getter 丟例外）也當成描述檔有問題
    return fail('bad-entry', `讀取描述檔時出錯：${err?.message ?? '原因不明'}`);
  }
}
