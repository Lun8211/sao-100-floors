// 已登錄的樓層與場景。網址只接受這裡登錄過的識別碼（RFC-0011 §2.4）。
// 欄位沿用 RFC-0011 §2.3 的描述檔草案；zone_id 先留空，對應世界包區域 id 時再補。
//
// 第 10、80 層的城鎮沿用原本可玩的單層頁面。

function floor010CrystalAllowed(win) {
  const position = win.__demo?.scene?.getObjectByName('floor010-player')?.position;
  const health = win.document.querySelector('.f10v-nums')?.textContent.match(/^HP\s+(\d+)\s*\//)?.[1];
  // 原竹取町入口在 (0, 47)。只在實際角色仍靠近入口、原頁 HUD 顯示 HP 大於零時開放。
  return Boolean(position && Number(health) > 0 && Math.hypot(position.x, position.z - 47) <= 12);
}

export const FLOORS = {
  10: {
    floor: 10,
    module_api: 1,
    title: '第 10 層：和風竹林與武士之城',
    renderer: 'three-r170',
    zone_id: null,
    entry: 'town',
    scenes: {
      town: {
        title: '竹取町',
        safe_point: 'town-gate',
        crystal_town: true,
        load: async () => {
          const { createLegacyFrameModule } = await import('./adapters/legacy-frame.js');
          return createLegacyFrameModule({
            url: new URL('../../demos/floor-010/index.html', import.meta.url).href,
            params: { nolinkstart: '1', shot: 'town' },
            title: '第 10 層 竹取町',
            readyWhen: (win) => win.document.documentElement.dataset.floor010Demo === 'ready',
            failedWhen: (win) => win.performance?.getEntriesByType?.('navigation')?.[0]?.responseStatus >= 400
              && '竹取町頁面無法載入',
            crystalAllowed: floor010CrystalAllowed,
          });
        },
      },
    },
    legacy_skip_login: { nolinkstart: '1' },
    required: ['input', 'ui'],
    optional: [],
    actions: [],
    hud_slots: [],
  },
  80: {
    floor: 80,
    module_api: 1,
    title: '第 80 層：雲層穿破點',
    renderer: 'three-r170',
    zone_id: null,
    entry: 'town',
    scenes: {
      // 城鎮／UI 場景：原本的單層頁面，用可嵌入舊頁的方式掛載，不改原檔
      town: {
        title: '赫利奧斯破雲站',
        safe_point: 'gate',
        crystal_town: true,
        load: async () => {
          const { createLegacyFrameModule } = await import('./adapters/legacy-frame.js');
          return createLegacyFrameModule({
            url: new URL('../../demos/floor-080/index.html', import.meta.url).href,
            params: { linkstart: '0' }, // 原頁已支援：主程式登入過一次，子頁不再重播
            forward: ['tdQ', 'tier', 'tdTime'], // 轉送畫質與天空時間參數，便於對照量測
            title: '第 80 層 赫利奧斯破雲站',
            crystalAllowed: (win) => win.document.getElementById('f80Loading')?.classList.contains('done') === true,
            // 用原頁現有的載入畫面判斷就緒，不改原頁
            readyWhen: (win) => !!win.document.getElementById('f80Loading')?.classList.contains('done'),
            progress: (win) => win.document.getElementById('f80LoadingText')?.textContent,
            // 原頁較新的版本在載入失敗時會加上 failed 類別並寫說明。舊版的原頁不會出現這個類別，
            // 那時這個判斷永遠不成立，行為和沒寫一樣
            failedWhen: (win) => {
              if (!win.document.getElementById('f80Loading')?.classList.contains('failed')) return false;
              return win.document.getElementById('f80LoadingText')?.textContent || true;
            },
          });
        },
      },
      // 戰鬥場景：直接照樓層模組介面寫的原生模組，用來驗證掛載、卸載和輸入路由
      arena: {
        title: '戰鬥試驗場（測試場景）',
        safe_point: 'entrance',
        uses_settings: ['quality'],
        load: () => import('../../demos/floor-080/shell/arena.js'),
      },
      yard: {
        title: '測試小院（測試場景）',
        safe_point: 'yard-gate',
        load: () => import('../../demos/floor-080/shell/yard.js'),
      },
    },
    // 這一層原本的單層頁帶這些參數就不跑登入；登入出錯時「開原本的單層網址」用它，才不會又卡在同一個登入
    legacy_skip_login: { linkstart: '0' },
    required: ['input', 'ui', 'frame', 'travel'],
    optional: ['save', 'settings'],
    actions: ['move.forward', 'move.back', 'move.left', 'move.right', 'move.jump', 'combat.attack', 'combat.skill', 'combat.dodge', 'world.interact'],
    hud_slots: ['objective'],
  },
};

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function resolveDestination(floorParam, sceneParam) {
  // 只收整數，和整串都是數字的字串；'80abc'、80.9、' 80 ' 都不是有效的樓層。'080' 當成 80
  const n = typeof floorParam === 'number' ? floorParam : (typeof floorParam === 'string' && /^\d+$/.test(floorParam) ? Number(floorParam) : NaN);
  if (!Number.isInteger(n)) return null;
  const floor = FLOORS[n];
  if (!floor) return null;
  // 場景參數只收字串（沒給是 undefined、null 或空字串）。陣列、物件這些不收：
  // 它們會被轉成字串去查表，回傳時卻還是呼叫的人手上那份，之後他改了，主程式記下的場景也跟著變
  const omitted = sceneParam === undefined || sceneParam === null || sceneParam === '';
  if (!omitted && typeof sceneParam !== 'string') return null;
  const { scenes } = floor;
  const entry = typeof floor.entry === 'string' ? floor.entry : '';
  // 描述檔壞到沒有 scenes：照樣回傳目的地，讓掛載前的檢查回報，不要在這裡丟例外
  if (!isObject(scenes)) return { floor: n, scene: omitted ? entry : sceneParam };
  // 沒給場景才用預設場景；給了但沒登錄，就是沒有這個目的地
  if (omitted) return { floor: n, scene: entry };
  return Object.hasOwn(scenes, sceneParam) ? { floor: n, scene: sceneParam } : null;
}

// 系統選單的目的地清單。壞掉的樓層或場景略過，一筆壞資料不能讓整個選單打不開。
// 樓層編號一律用登錄表的鍵（換層也是用鍵查），不看描述檔自己寫的 floor；鍵不是樓層編號的略過。
// floors 可以換成假的登錄表，給測試用
export function destinationsOf(floors) {
  const out = [];
  for (const [key, f] of Object.entries(floors)) {
    if (!/^\d+$/.test(key) || !isObject(f) || !isObject(f.scenes)) continue;
    const floor = Number(key);
    for (const [id, s] of Object.entries(f.scenes)) {
      if (!isObject(s) || typeof s.title !== 'string' || !s.title) continue;
      out.push({ floor, scene: id, title: `${floor}F ${s.title}` });
    }
  }
  return out;
}

export const listDestinations = () => destinationsOf(FLOORS);

// 登入畫面顯示的樓層名稱：拿掉前面的「第 N 層：」。沒有可用的名稱就回空字串
export function loginTitleFor(floor) {
  const title = FLOORS[floor]?.title;
  return typeof title === 'string' ? title.replace(/^第 \d+ 層：/, '') : '';
}
