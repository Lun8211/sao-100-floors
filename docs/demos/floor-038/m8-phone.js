// AI-assisted（Claude Code）· 第 38 層手機版介面。只有觸控裝置會由 m3.js 載入；電腦不載入，版面與操作不變。human_reviewed: true
// 開發面板、原本的開發控制列、座標與說明原樣搬進左上 ☰ 的面板裡，預設收起；功能一項不少，程式仍在原本的檔案。
import { watchOrientation } from '../../shared/phone/orient.js';
import { stopZoom } from '../../shared/phone/zoom.js';
import { createDynres, enabled } from '../../shared/dynres/dynres.js';

// 四邊的留白。選擇器都以 html.m8-phone 開頭，才蓋得過各模組自己的樣式
const EDGE = `
html.m8-phone { --sa-t: env(safe-area-inset-top, 0px); --sa-r: env(safe-area-inset-right, 0px); --sa-b: env(safe-area-inset-bottom, 0px); --sa-l: env(safe-area-inset-left, 0px);
  --pt: max(10px, calc(var(--sa-t) + 4px)); --pr: max(10px, calc(var(--sa-r) + 4px)); --pb: max(10px, calc(var(--sa-b) + 4px)); --pl: max(10px, calc(var(--sa-l) + 4px)); }`;
// 收起的面板與常駐按鈕
const FOLD = `
html.m8-phone :is(#m8-menu, #m8-end, #m8-sheet)[hidden] { display: none; }
html.m8-phone :is(#m8-menu, #m8-end) { position: fixed; z-index: 12; height: 44px; padding: 0; color: var(--ink); font-size: 14px; font-weight: 600; }
html.m8-phone #m8-menu { left: var(--pl); top: var(--pt); width: 44px; font-size: 20px; }
html.m8-phone #m8-end { left: calc(var(--pl) + 134px); bottom: var(--pb); padding: 0 10px; } /* 搖桿右邊：上方留給導覽開始時的長訊息 */
html.m8-phone body.m8-open #m8-end { display: none; }
html.m8-phone #m8-sheet { position: fixed; z-index: 12; left: var(--pl); right: var(--pr); top: calc(var(--pt) + 52px); max-height: calc(100vh - var(--pt) - var(--pb) - 194px); max-height: calc(100dvh - var(--pt) - var(--pb) - 194px); overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; padding: 8px 10px; }
html.m8-phone #m8-hud > #m8-sheet > * { position: static; transform: none; width: auto; max-width: none; padding: 0; border: 0; background: none; -webkit-backdrop-filter: none; backdrop-filter: none; pointer-events: auto; }
html.m8-phone #m8-sheet #m135 { max-height: none; overflow: visible; }
html.m8-phone #m8-sheet > :is(#m8-bar, #m8-status, #m8-help) { margin-top: 8px; }
html.m8-phone #m8-sheet #m8-bar select { flex: 1 1 40%; min-width: 0; max-width: none; }
html.m8-phone body:not(.m13-min) #m8-sheet > #m8-help:not([hidden]) { display: block; }
html.m8-phone body > #m18-ab { display: none !important; } /* 林口對照鈕也在面板裡；面板還沒好之前先不顯示 */
html.m8-phone #m8-hud > #m8-toast { left: 50%; top: var(--pt); bottom: auto; width: max-content; max-width: calc(100vw - 2 * max(var(--pl), var(--pr)) - 108px); text-align: center; }
html.m8-phone #m8-stick { left: calc(var(--pl) + 12px); bottom: calc(var(--pb) + 18px); }`;
// 直向與橫向：看方向，不看寬度（橫放手機寬 800 以上）
const TURN = `
html.m8-phone #title { left: var(--pl); right: calc(var(--pr) + 52px); top: var(--pt); }
html.m8-phone #title h1 { font-size: 15px; } html.m8-phone #title p { display: none; }
html.m8-phone #north { right: var(--pr); top: var(--pt); width: 44px; height: 44px; }
html.m8-phone #jump { height: 44px; }
html.m8-phone #panel { left: var(--pl); z-index: 7; } /* 打開圖層時要在「步行探索」那一排之上 */
html.m8-phone #tools { padding: 4px; gap: 4px; }
html.m8-phone :is(#panel.collapsed, #m8-enter) { padding: 0 8px; } /* 每排高 46，排距 52 */
html.m8-phone #foot { left: var(--pl); bottom: var(--pb); max-width: calc(100vw - var(--pl) - var(--pr)); } html.m8-phone #readout { font-size: 10.5px; }
html.m8-phone #card { overflow: auto; }
html.m8-phone body.has-card #foot { display: none; }
@media (orientation: portrait) {
  html.m8-phone #jump { left: calc(var(--pl) + 116px); right: var(--pr); top: calc(var(--pt) + 52px); width: auto; }
  html.m8-phone #panel { top: calc(var(--pt) + 52px); max-height: calc(100vh - var(--pt) - var(--pb) - 250px); }
  html.m8-phone #m8-enter { left: var(--pl); right: var(--pr); top: calc(var(--pt) + 104px); justify-content: center; }
  html.m8-phone body.has-card #m8-enter { display: none; }
  html.m8-phone #tools { left: 50%; right: auto; top: auto; bottom: calc(var(--pb) + 128px); transform: translateX(-50%); flex-direction: row; }
  html.m8-phone body.has-card #tools { top: calc(var(--pt) + 104px); bottom: auto; }
  html.m8-phone #foot { flex-direction: column; align-items: flex-start; gap: 4px; }
  html.m8-phone #card { left: var(--pl); right: var(--pr); bottom: var(--pb); width: auto; max-height: 50vh; }
  html.m8-phone :is(#m17-panel, #m13-bench) { left: var(--pl) !important; right: var(--pr) !important; bottom: calc(var(--pb) + 140px) !important; width: auto; max-width: none !important; max-height: 45vh; overflow: auto; }
}
@media (orientation: landscape) {
  html.m8-phone #m8-sheet { left: calc(var(--pl) + 136px); right: auto; top: var(--pt); width: min(380px, calc(100vw - var(--pl) - var(--pr) - 226px)); max-height: calc(100vh - var(--pt) - var(--pb)); max-height: calc(100dvh - var(--pt) - var(--pb)); }
  html.m8-phone #title { right: calc(var(--pr) + 360px); }
  html.m8-phone #jump { left: var(--pl); right: auto; top: calc(var(--pt) + 44px); width: 216px; }
  html.m8-phone #panel { top: calc(var(--pt) + 96px); max-height: calc(100vh - var(--pt) - var(--pb) - 156px); }
  html.m8-phone #m8-enter { left: auto; right: calc(var(--pr) + 52px); top: var(--pt); }
  html.m8-phone #tools { display: grid; grid-template-columns: 44px 44px; left: auto; right: var(--pr); top: calc(var(--pt) + 52px); bottom: auto; transform: none; }
  html.m8-phone #foot { flex-direction: row; align-items: flex-end; }
  html.m8-phone #card { left: auto; right: calc(var(--pr) + 116px); bottom: var(--pb); width: 300px; max-height: calc(100vh - var(--pt) - var(--pb) - 60px); }
  html.m8-phone :is(#m17-panel, #m13-bench) { left: calc(var(--pl) + 136px) !important; right: calc(var(--pr) + 90px) !important; bottom: var(--pb) !important; width: auto; max-width: none !important; max-height: calc(100vh - var(--pt) - var(--pb) - 60px); overflow: auto; }
}`;
// 錯誤訊息與檢查表也避開瀏海和底部橫條
const SAFE = `
html.m8-phone #errors { left: var(--pl); right: var(--pr); bottom: var(--pb); }
html.m8-phone #qa { top: var(--pt); right: var(--pr); bottom: var(--pb); max-width: calc(100vw - var(--pl) - var(--pr)); }
html.m8-phone #qa.mini { bottom: auto; }`;
// 頁面本身不放大也不捲動；只有面板可以上下捲。選單的字 16px 以上，iPhone 點選時才不會放大
const TOUCH = `
html.m8-phone, html.m8-phone body { touch-action: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
html.m8-phone :is(#m8-sheet, #panel, #card, #errors, #qa, #m17-panel, #m13-bench) { touch-action: pan-y; }
html.m8-phone :is(#jump, #m8-sheet select) { font-size: 16px; }`;
// 按鈕至少 44 px。地形圖上的地名太密，維持原大小，可改用「前往地標」選單
const SIZE = `
html.m8-phone :is(#m8-sheet, #m8-enter, #tools, #panel, #card, #errors, #qa, #m17-panel, #m13-bench) :is(button, a, select, summary) { min-width: 44px; min-height: 44px; }
html.m8-phone #m8-sheet a { line-height: 42px; } html.m8-phone #m8-sheet summary { line-height: 44px; }
html.m8-phone #m8-sheet .r { gap: 6px; margin-top: 6px; }
html.m8-phone #panel .layer { min-height: 44px; } html.m8-phone #panel .layer input { width: 22px; height: 22px; }`;
const RUN = `
html.m8-phone #m8-run-touch { position: fixed; z-index: 12; right: calc(var(--pr) + 12px); bottom: calc(var(--pb) + 40px); width: 68px; height: 68px; padding: 0; border-radius: 50%; color: var(--ink); font-size: 15px; font-weight: 600; }
html.m8-phone #m8-run-touch[aria-pressed="true"] { border-color: var(--gold); background: rgba(231, 195, 107, 0.92); color: #1b1408; }`;

// 每幀超過 25 ms（低於 40 FPS）持續一秒才降，最低到七成；回到 18.5 ms 以內（約 55 FPS）滿三秒再一級一級調回，來回跳時最多等 12 秒
const PACE = { high: 25, low: 18.5, floor: 0.7, backoff: 4 }, LOAD_MAX = 120000;
/** 共用 dynres 只看快慢，不看降了有沒有用。這裡補一步：降到最低兩秒後，每幀時間沒有少一成半（例如 iPhone 低耗電模式固定 30 幀），就回到原本解析度並停在那裡。
 *  比的是第一次降之後那一秒，和降到最低之後的兩秒；第一次降之前常混著還沒變慢的幀。慢的時候一秒只有二十來幀，所以去掉最慢的一成再取平均，一兩次停頓才不會左右結果。
 *  判斷可能碰上一時的停頓，所以有用但還是慢的時候，二十秒後從頭再試一次，只試一次。 */
export function createPace(on, apply) {
  let dyn, held, run, recent, again, tried; // run：這一輪降的時刻，與第一次降之後的每幀時間；again：什麼時候再試
  const typical = () => { const s = [...recent].sort((a, b) => a - b), n = Math.ceil(s.length * 0.9); return s.slice(0, n).reduce((a, b) => a + b, 0) / n; };
  const begin = () => { dyn = createDynres({ on, ...PACE }); held = false; run = null; recent = []; again = 0; };
  const restart = () => { begin(); tried = false; };
  restart();
  return {
    get scale() { return held ? 1 : dyn.scale; }, get held() { return held; },
    restart() { restart(); apply(); },
    reset(ts) { dyn.reset(ts); run = null; recent = []; },
    sample(ts, ms) {
      if (!on || held) return;
      const was = dyn.scale; dyn.sample(ts, ms);
      if (ms <= dyn.config.pause) { recent.push(ms); if (recent.length > 300) recent.shift(); }
      if (dyn.scale < was) { run = { ms: run && ts - run.at < 5000 ? run.ms || typical() : 0, at: ts }; recent = []; }
      else if (dyn.scale > was) { run = null; recent = []; again = 0; }
      else if (run && dyn.scale === PACE.floor && recent.length && ts - run.at > 2000) { const now = typical(); held = run.ms > 0 && now > run.ms * 0.85; run = null; if (!held && now > PACE.high && !tried) { tried = true; again = ts + 20000; } }
      else if (again && ts > again) begin();
      if (held || this.scale !== was) apply();
    },
  };
}
// 按下就生效：iPhone 上另一根手指還按著搖桿時不會送出 click。隨後補來的 click 不重複算；讀屏軟體與鍵盤只有 click，照常有反應
// 補來的 click 緊接在放開之後；被取消或過了這段時間還沒來就不再等，免得擋掉下一次鍵盤或輔助操作
const CLICK_WAIT = 700;
function onTap(b, run) {
  let until = 0;
  b.addEventListener('pointerdown', () => { until = Infinity; run(); });
  b.addEventListener('pointerup', () => { if (until) until = performance.now() + CLICK_WAIT; });
  b.addEventListener('pointercancel', () => { until = 0; });
  b.addEventListener('click', () => { const repeat = performance.now() < until; until = 0; if (!repeat) run(); });
}

/** 在建立世界之前呼叫，載入中也有效。q：網址參數。世界建好後再呼叫 mount(api, apply)。 */
export function startPhone(q, doc = document, win = window) {
  const $ = (id) => doc.getElementById(id), root = doc.documentElement, hud = $('m8-hud');
  const make = (tag, id, text, label) => { const e = doc.createElement(tag); e.id = id; e.className = 'glass'; if (text) e.textContent = text; if (label) e.setAttribute('aria-label', label); return e; };
  let api = null, open = false, before = '', greeted = false;
  root.classList.add('m8-phone');
  const style = doc.createElement('style'); style.textContent = EDGE + FOLD + TURN + SAFE + TOUCH + SIZE + RUN; doc.head.append(style);
  watchOrientation(win, root);
  stopZoom(doc);

  // ---- 左上 ☰ 與面板
  const menu = make('button', 'm8-menu', '☰', '視點、導覽與設定'), end = make('button', 'm8-end', '■ 停止導覽'), sheet = make('section', 'm8-sheet', '', '視點、導覽與設定');
  menu.type = end.type = 'button'; end.hidden = true;
  sheet.append($('m8-bar'), $('m8-status'), $('m8-help'));
  hud.append(menu, end, sheet);
  const setOpen = (on) => { open = on; sheet.hidden = !on; doc.body.classList.toggle('m8-open', on); menu.textContent = on ? '✕' : '☰'; menu.setAttribute('aria-expanded', String(on)); };
  setOpen(false);
  onTap(menu, () => setOpen(!open));
  onTap(end, () => { const e = api && api.explore(); if (e) e.endTour('已停止導覽'); });
  // 在面板裡換了視點、開始導覽或離開實景，就收起面板讓出畫面；只改設定時留著
  const where = () => { const e = api && api.explore(), s = e && e.st; return s ? [e.active, s.mode, s.x, s.n, s.fx, s.fn, !!e.tour()].join() : ''; };
  for (const t of ['click', 'change']) { sheet.addEventListener(t, () => { before = where(); }, true); sheet.addEventListener(t, () => { if (open && where() !== before) setOpen(false); }); }

  // ---- 右下跑步鍵：和「常跑」是同一個開關
  const run = make('button', 'm8-run-touch', '跑步'); run.type = 'button'; run.setAttribute('aria-pressed', 'false');
  hud.append(run);
  onTap(run, () => $('m8-run').click());

  // ---- 解析度：慢的時候自動降，順了再調回（?dynres=0 關閉；自測與量測時不動）
  let apply = () => {}, last = null;
  const pace = createPace(enabled(q.get('dynres')) && !q.has('qa') && !q.has('bench'), () => apply());
  const state = (k) => (win[k] && win[k].state) || '';
  const loading = (ts) => ts < LOAD_MAX && (doc.body.dataset.m135 === 'loading' || ['__m22', '__m23', '__m25'].some((k) => /loading|world/.test(state(k)))); // 建城時的停頓不算慢
  doc.addEventListener('visibilitychange', () => { last = null; if (pace.held) pace.restart(); }); // 回到頁面時重新判斷：可能已經關掉低耗電模式

  return {
    sheet, setOpen, get open() { return open; },
    pace, get scale() { return pace.scale; },
    setRun: (on) => run.setAttribute('aria-pressed', String(on)),
    onTurn: (f) => win.matchMedia('(orientation: portrait)').addEventListener('change', f),
    mount(a, f) { api = a; apply = f; },
    /** 每幀畫之前呼叫（毫秒） */
    frame(ts) {
      const e = api && api.explore(), on = !!(e && e.active);
      const ms = last === null ? null : ts - last; last = ts;
      if (on && ms !== null && !loading(ts)) pace.sample(ts, ms); else pace.reset(ts);
      if (!on) return;
      if (end.hidden !== !e.tour()) end.hidden = !e.tour();
      if (!greeted) { greeted = true; e.toast('左下搖桿走路，拖曳畫面轉頭，右下按鈕跑步'); }
    },
  };
}
