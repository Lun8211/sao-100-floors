// 共用觸控 HUD（v0.1 對照表版）。
// HUD 是上層：畫出所有觸控按鈕，追蹤每根手指，只呼叫 bridge.send(訊息)。
// 動作派送、短長按判定與合併多個來源都在 action-bridge.js；樓層只實作 adapter。
// 樓層不建立按鈕，只透過 registerInteract／setSkills／setWheel 登記內容。

// 兩顆技能鍵，對齊 RFC-0004 的 E／Q（位置依右下拇指區：左下、左上）：
// 劍技 combat.skill（鍵盤 E）、爆發 combat.burst（Q）。按鍵只畫圖示與文字，不標鍵盤鍵名。
// 第 1 層三格快捷欄（skill.slot）不佔觸控鍵，由輪盤或樓層自己處理。
const SKILL_BTNS = [
  { id:'combat.skill', zh:'劍技', en:'Skill', icon:'skill' },
  { id:'combat.burst', zh:'爆發', en:'Burst', icon:'burst' },
];

const ICONS = {
  sword:'<path d="M14.5 3.5h6v6L9 21l-2-2-3 1 1-3-2-2L14.5 3.5z"/><path d="M7 14l3 3"/>',
  skill:'<path d="M5 19L17 7M13 5l6 0 0 6"/><path d="M4 14l6 6"/>',
  burst:'<path d="M12 3l2.2 5.6L20 9.5l-4.4 3.9L17 19l-5-3-5 3 1.4-5.6L4 9.5l5.8-.9z"/>',
  jump:'<path d="M12 19V7M6.5 12.5L12 7l5.5 5.5"/><path d="M5 21h14"/>',
  dash:'<path d="M4 12h9M4 7h6M4 17h6"/><path d="M14 6l6 6-6 6"/>',
  wheel:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3.5v6M12 14.5v6M3.5 12h6M14.5 12h6"/>',
  menu:'<path d="M5 7h14M5 12h14M5 17h14"/>',
  hand:'<path d="M8 13V6.5a1.5 1.5 0 013 0V12M11 11V5a1.5 1.5 0 013 0v6M14 11V6.5a1.5 1.5 0 013 0V14a6 6 0 01-6 6h-1a5 5 0 01-4-2l-3-4a1.5 1.5 0 012.3-2L8 14"/>',
  up:'<path d="M12 20V5M6 11l6-6 6 6"/>',
  open:'<path d="M4 10h16v9H4zM4 10l2-5h12l2 5M10 14h4"/>',
  read:'<path d="M5 4h10l4 4v12H5z"/><path d="M8 11h8M8 15h6"/>',
  spark:'<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/>',
};
const svg = name => `<svg viewBox="0 0 24 24">${ICONS[name] || ICONS.spark}</svg>`;
const pair = label => Array.isArray(label) ? label : typeof label === 'object' && label ? [label.zh, label.en] : [String(label ?? ''), ''];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
import { CONTROLS, CONTROL_NAMES, LIMITS, loadPrefs, savePrefs, getOverride, setOverride, setStyleOverride, resetPrefs, placeWithin, orientationOf, hasNewAnchor, hasPositionOverride, partyColumn, partyJumpShift, placePrompt } from './layout-prefs.js';

const WDIRS = ['up','right','down','left'];
const SLOP = 12;   // 手指滑出按鈕外多少 px 才算「滑出」

/**
 * @param {object} opt
 * @param {{send:Function, onDispatch:Function, activeMoves:Function}} opt.bridge  createActionBridge() 的結果
 * @param {HTMLElement} [opt.root=document.body]
 * @param {number} [opt.stickRadius=56]
 * @param {number} [opt.idleMs=3500]  搖桿多久沒碰就淡出
 * @param {boolean} [opt.debug=false]
 * @param {Storage|null} [opt.storage=localStorage]  玩家自訂版面存放處；null＝不存（每次都是預設）
 * @param {boolean} [opt.trapBack=false]  Android 系統返回改送 ui.back
 * @param {number} [opt.minimapSize=96]  小地圖槽預設直徑
 */
export function createTouchHud(opt = {}) {
  const bridge = opt.bridge;
  if (!bridge) throw new Error('createTouchHud: opt.bridge is required');
  const root = opt.root || document.body;
  const R0 = opt.stickRadius ?? 56;
  let R = R0;                                     // 搖桿半徑（玩家可調大小）
  const idleMs = opt.idleMs ?? 3500;
  const debug = !!opt.debug;
  const trapBack = !!opt.trapBack;
  const MM = opt.minimapSize ?? 96;              // 小地圖槽預設直徑（玩家可在編輯模式調整）
  let minimapEl = null, minimapOn = true;
  const storage = opt.storage === undefined ? globalThis.localStorage : opt.storage;
  let prefs = loadPrefs(storage);

  const el = document.createElement('div');
  el.className = 'th-root' + (debug ? ' debug' : '');
  el.innerHTML = `
    <div class="th-zone"></div>
    <div class="th-hp"><span><b>HP</b><em>—</em></span><div><i></i></div></div>
    <div class="th-stick"><i></i></div>
    <div class="th-interact"></div>
    <div class="th-wheel">${WDIRS.map(d => `<button type="button" data-dir="${d}" class="empty"></button>`).join('')}</div>
    <button type="button" class="th-btn th-attack" aria-label="攻擊 Attack"><span class="th-face">${svg('sword')}</span></button>
    ${SKILL_BTNS.map(b => `<button type="button" class="th-btn th-skill" aria-label="${b.zh} ${b.en}"><span class="th-face">${svg(b.icon)}</span><small>${b.zh} ${b.en.toUpperCase()}</small></button>`).join('')}
    <button type="button" class="th-btn th-dodge" aria-label="閃避／疾跑 Dodge / Sprint"><span class="th-face">${svg('dash')}</span><small>閃避 DODGE</small></button>
    <button type="button" class="th-btn th-jump" aria-label="跳躍 Jump"><span class="th-face">${svg('jump')}</span><small>跳躍 JUMP</small></button>
    <button type="button" class="th-btn th-wheelbtn" aria-label="快捷輪盤 Quick wheel"><span class="th-face">${svg('wheel')}</span></button>
    <button type="button" class="th-btn th-menu" aria-label="選單 Menu"><span class="th-face">${svg('menu')}</span></button>
    <div class="th-minimap" hidden></div>
    <div class="th-party"></div>
    <div class="th-stats"></div>
    ${debug ? '<div class="th-debug"></div>' : ''}`;
  root.append(el);
  const $ = s => el.querySelector(s);
  const zone = $('.th-zone'), stick = $('.th-stick'), knob = stick.firstElementChild;
  const interactBox = $('.th-interact'), wheel = $('.th-wheel'), statsEl = $('.th-stats'), debugEl = $('.th-debug');
  const btn = {
    attack:$('.th-attack'), dodge:$('.th-dodge'), jump:$('.th-jump'), wheel:$('.th-wheelbtn'), menu:$('.th-menu'),
    skills:[...el.querySelectorAll('.th-skill')],
  };

  // ---------- 送訊息給橋接器，並記錄派送 ----------
  const log = [];
  const counters = { resets:{}, staleCleared:0, rightLiftChecks:0, rightLiftFails:0, maxPointers:0, dispatches:0, slideOut:0, prematureHold:0 };
  let lastHoldAt = -Infinity;   // 最近一次 move.sprint hold 的派送時間，用來偵測短按被誤判成長按
  // 離散指標事件（按下、放開）從發生到處理的延遲；取最近 16 筆最大值當 hold 的等待餘裕（上限 150 ms）。
  const discreteLag = [];
  const noteLag = ts => { const d = performance.now() - ts; if (d >= 0 && d < 1000) { discreteLag.push(d); if (discreteLag.length > 16) discreteLag.shift(); } };
  const holdGrace = () => Math.min(150, Math.round(Math.max(0, ...discreteLag)));
  let lastAction = '';
  const offDispatch = bridge.onDispatch((evt, result) => {
    if (evt.type === 'reset') {
      counters.resets[evt.reason] = (counters.resets[evt.reason] || 0) + 1;
      log.unshift(`${(evt.time / 1000).toFixed(2)} reset(${evt.reason})`);
    } else {
      counters.dispatches++;
      if (evt.id === 'move.sprint' && evt.phase === 'hold') lastHoldAt = evt.time;
      if (evt.id === 'camera.look') return;   // 太頻繁，不記入事件列
      log.unshift(`${(evt.time / 1000).toFixed(2)} ${evt.id} ${evt.phase}${evt.slot ? ' #' + evt.slot : ''}${evt.target ? ' ' + evt.target : ''}${evt.via ? ' via ' + evt.via : ''} = ${result}`);
      lastAction = `${evt.id} ${evt.phase}${result === 'accepted' ? '' : ' (' + result + ')'}`;
    }
    log.length = Math.min(log.length, 12);
  });
  const send = msg => bridge.send(msg);
  function feedback(node, result) {
    if (!node || !result) return;
    node.classList.remove('rejected', 'unsupported');
    if (result === 'rejected') { void node.offsetWidth; node.classList.add('rejected'); }
    if (result === 'unsupported') node.classList.add('unsupported');
  }

  // ---------- 狀態 ----------
  const pointers = new Map();          // pointerId -> {role, x, y, t0, node?, dead?}
  let stickPid = null;
  let lastTouch = performance.now();
  let W = innerWidth, H = innerHeight, layout = {};
  let interacts = [], skills = [null,null,null], wheelItems = {}, party = [], wheelState = null;
  let anchor = null;                   // 角色在畫面上的位置；未設定時用畫面中心

  // ---------- 版面 ----------
  // 定位只用 transform: translate3d（合成層，不重排）。按下時的縮小放在按鈕內層 .th-face，
  // 不和定位寫在同一個元素上，否則 scale 會連位移一起縮，按鈕會往左上角跳。
  const place = (node, x, y) => { node.style.transform = `translate3d(${x}px,${y}px,0)`; };
  const rectAt = ([x, y], half, label = 0) => ({ left:x - half, right:x + half, top:y - half, bottom:y + half + label });
  function insets() {
    // env() 透過自訂屬性讀不到數值，改量測一個暫時元素。
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:0;top:0;padding:env(safe-area-inset-top,0) env(safe-area-inset-right,0) env(safe-area-inset-bottom,0) env(safe-area-inset-left,0);visibility:hidden;pointer-events:none';
    document.body.append(probe);
    const p = getComputedStyle(probe);
    const r = { top:parseFloat(p.paddingTop)||0, right:parseFloat(p.paddingRight)||0, bottom:parseFloat(p.paddingBottom)||0, left:parseFloat(p.paddingLeft)||0 };
    probe.remove();
    return r;
  }
  function relayout() {
    W = innerWidth; H = innerHeight;
    const sa = insets();
    const orient = orientationOf(W, H);
    R = R0 * getOverride(prefs, orient, 'stick').scale;
    const s = Math.max(.8, Math.min(1.1, Math.min(W, H * 1.6) / 420));
    // 右下拇指區（常見的手機動作遊戲右下拇指區配置，依使用者草圖）：
    // 攻擊最大、在中心偏右下；閃避在攻擊右下（最角落）；跳躍在攻擊右上；
    // 輪盤在攻擊正上方偏左、整組最高；劍技沿攻擊左側成弧：劍技 1 左下、劍技 2 左上、劍技 3 最左。
    // OFF 是以攻擊鍵中心為原點的草圖相對位置（單位：草圖 px），乘上 k 換成 CSS px。
    const OFF = { dodge:[222, 69], jump:[206, -185], wheel:[-33, -276], skills:[[-241, 59], [-239, -153]] };
    // 縮放比例沿用三顆技能鍵時的整組寬度 622k + 58（草圖最左曾是第三顆技能），版面大小不變。直向窄畫面依寬度縮小，但不小於 0.36，
    // 以免攻擊和閃避靠太近；縮不下時把搖桿的待機位置往上移（搖桿本來就跟著手指，只影響提示位置）。
    const room = W - sa.left - sa.right - 18 - (26 + 2 * R + 12) - 58;
    const k = Math.max(.36, Math.min(.42 * s, room / 622));
    const dx = W - sa.right - 18 - 31, dy = H - sa.bottom - 22 - 31;   // 閃避鍵中心（最角落）
    const ax = dx - OFF.dodge[0] * k, ay = dy - OFF.dodge[1] * k;     // 攻擊鍵中心
    const rel = ([x, y]) => [ax + x * k, ay + y * k];
    layout = {
      sa, s, k,
      attack:[ax, ay],
      skills:OFF.skills.map(rel),
      dodge:[dx, dy], jump:rel(OFF.jump),
      // 矮的橫向畫面往下壓，留出上方資訊列。
      wheel:(([x, y]) => [x, Math.max(y, sa.top + 100)])(rel(OFF.wheel)),
      stickRest:[sa.left + 26 + R, H - sa.bottom - 26 - R],
      skillLeft:ax + Math.min(...OFF.skills.map(([x]) => x)) * k - 27,   // 最左技能鍵的左緣
      // 輪盤開在畫面中央（角色上），開啟時暫時收起互動提示，避免重疊。
      wheelCenter:[W / 2, Math.max(sa.top + 110, Math.min(H / 2, H - sa.bottom - 110))],
    };
    if (layout.stickRest[0] + R + 12 > layout.skillLeft) {
      const top = Math.min(...layout.skills.map(([, y]) => y)) - 27;   // 劍技群上緣
      layout.stickRest[1] = Math.max(sa.top + 120 + R, Math.min(layout.stickRest[1], top - 16 - R));
    }
    applyPrefs(orient);
    place(btn.attack, ...layout.attack);
    btn.skills.forEach((b, i) => place(b, ...layout.skills[i]));
    place(btn.dodge, ...layout.dodge);
    place(btn.wheel, ...layout.wheel);
    layoutHeader();
    layoutParty();
    place(wheel, ...layout.wheelCenter);
    if (stickPid === null) place(stick, ...layout.stickRest);
    placeInteract();
  }
  // 套用玩家自訂：預設位置加位移後夾在 safe-area 內，並設定大小（--k）與透明度（--o）。
  // layout.base／layout.pos 記下每項的預設與實際中心，編輯模式用來換算位移。
  const HALF = { attack:39, skill1:27, skill2:27, dodge:31, jump:28, wheel:26, menu:25 };
  const ACTION_BTNS = ['attack', 'skill1', 'skill2', 'dodge', 'jump', 'wheel'];
  const HAS_LABEL = ['skill1', 'skill2', 'dodge', 'jump'];
  function applyPrefs(orient) {
    const sa = layout.sa;
    layout.orient = orient;
    layout.box = { left:sa.left + 2, top:sa.top + 2, right:W - sa.right - 2, bottom:H - sa.bottom - 2 };
    layout.base = {}; layout.pos = {}; layout.editBase = {};
    const fix = (id, base, node) => {
      const o = getOverride(prefs, orient, id);
      const p = placeWithin(base, o, HALF[id] * o.scale, layout.box);
      node.style.setProperty('--k', o.scale); node.style.setProperty('--o', o.opacity);
      layout.base[id] = base; layout.pos[id] = p;
      return p;
    };
    layout.attack = fix('attack', layout.attack, btn.attack);
    layout.skills = layout.skills.map((p, i) => fix('skill' + (i + 1), p, btn.skills[i]));
    layout.dodge = fix('dodge', layout.dodge, btn.dodge);
    layout.jump = fix('jump', layout.jump, btn.jump);
    layout.wheel = fix('wheel', layout.wheel, btn.wheel);
    const so = getOverride(prefs, orient, 'stick');
    layout.base.stick = layout.stickRest;
    layout.stickRest = layout.pos.stick = placeWithin(layout.stickRest, so, R, layout.box);
    Object.assign(stick.style, { width:2 * R + 'px', height:2 * R + 'px', margin:`${-R}px 0 0 ${-R}px` });
    stick.style.setProperty('--o', so.opacity);
    // 拇指區（攻擊、技能、閃避、跳躍、輪盤）的上緣，隊友頭像和互動提示用來讓開。
    const ks = id => getOverride(prefs, orient, id).scale;
    layout.thumbTop = Math.min(...ACTION_BTNS.map(id => layout.pos[id][1] - HALF[id] * ks(id)));
  }
  // 隊友頭像預設直排在右側，已保存的舊版位置沿用當時的排列與錨點。
  const PM0 = 48, PM_GAP = 8;
  function layoutParty() {
    const all = [...$('.th-party').children];
    layout.partyBounds = null;
    const { sa, box, orient } = layout;
    const actionRect = id => rectAt(layout.pos[id], HALF[id] * getOverride(prefs, orient, id).scale,
      HAS_LABEL.includes(id) ? 15 : 0);
    const fixed = ACTION_BTNS.filter(id => id !== 'jump').map(actionRect).concat(layout.headerBounds);
    const placeJump = offset => {
      layout.pos.jump = offset ? [layout.jump[0] + offset, layout.jump[1]] : layout.jump;
      place(btn.jump, ...layout.pos.jump);
      layout.interactObstacles = [...fixed, actionRect('jump'), rectAt(layout.stickRest, R)];
    };
    placeJump(0);
    if (!all.length) return;
    const o = getOverride(prefs, layout.orient, 'party'), PM = PM0 * o.scale;
    const manualParty = o.anchor === 'safe-area';
    const legacy = hasPositionOverride(prefs, orient, 'party') && !manualParty;
    const render = (b, p, size) => {
      b.style.setProperty('--k', size / PM0); b.style.setProperty('--o', o.opacity);
      place(b, ...p);
      const rect = rectAt(p, size / 2, 3);
      rect.right += 3;
      const bounds = layout.partyBounds;
      layout.partyBounds = bounds ? {
        left:Math.min(bounds.left, rect.left), right:Math.max(bounds.right, rect.right),
        top:Math.min(bounds.top, rect.top), bottom:Math.max(bounds.bottom, rect.bottom),
      } : rect;
    };
    if (legacy) {
      const mapSpace = minimapShown() ? layout.mm + 12 : 0;
      const top = sa.top + 10 + mapSpace, bottom = layout.thumbTop - 16;
      const len = all.length * PM + (all.length - 1) * PM_GAP;
      const right = W - sa.right - 14 - PM / 2;
      const column = bottom - top >= len;
      const hpRight = sa.left + 76 + Math.min(230, W * .44);
      const rowLeft = right - mapSpace - (all.length - 1) * (PM + PM_GAP);
      const belowMap = rowLeft - PM / 2 < hpRight + 12;
      all.forEach((b, i) => {
        const base = column
          ? [right, top + (bottom - top - len) / 2 + PM / 2 + i * (PM + PM_GAP)]
          : [rowLeft + (belowMap ? mapSpace : 0) + i * (PM + PM_GAP), (belowMap ? top : sa.top + 10) + PM / 2];
        const p = placeWithin(base, o, PM / 2, box);
        if (i === 0) { layout.base.party = base; layout.pos.party = p; }
        render(b, p, PM);
      });
      return;
    }
    const jump = actionRect('jump');
    const movableJump = !hasPositionOverride(prefs, orient, 'jump');
    const col = partyColumn(all.length, PM, box, movableJump ? fixed : [...fixed, jump], movableJump ? jump : undefined);
    const half = col.size / 2;
    const base = [box.right - 12 - half, box.top + 8 + half];
    const stack = (all.length - 1) * (col.size + col.gap);
    const groupBox = { ...box, right:box.right - 3, bottom:box.bottom - stack - 3 };
    const first = manualParty ? placeWithin(base, o, half, groupBox) : [col.x, col.y];
    if (manualParty && movableJump) {
      const party = rectAt(first, half, stack + 3);
      party.right += 3;
      const shift = partyJumpShift(jump, party, box, fixed);
      if (shift) placeJump(shift);
    } else if (col.jumpShift) placeJump(col.jumpShift);
    layout.editBase.party = layout.base.party = base;
    layout.pos.party = first;
    all.forEach((b, i) => render(b, [first[0], first[1] + i * (col.size + col.gap)], col.size));
  }
  // 小地圖、選單與 HP 構成左上資訊區。樓層可用 setMinimap 和 showMinimap 控制小地圖。
  const minimapBox = $('.th-minimap');
  const minimapShown = () => !!minimapEl && minimapOn;
  function layoutHeader() {
    const { sa, box, orient } = layout;
    const left = sa.left + 14, top = sa.top + 10;
    const mm = getOverride(prefs, orient, 'minimap'), menu = getOverride(prefs, orient, 'menu');
    const size = layout.mm = MM * mm.scale, menuHalf = HALF.menu * menu.scale;
    const hasMap = minimapShown();
    const menuBase = [left + HALF.menu, top + HALF.menu];
    const savedMenu = hasPositionOverride(prefs, orient, 'menu') && placeWithin(menuBase, menu, menuHalf, box);
    const savedMap = hasPositionOverride(prefs, orient, 'minimap');
    const mapBase = [left + size / 2, top + size / 2];
    if (savedMap && !mm.anchor) mapBase[0] = W - sa.right - 14 - size / 2;
    layout.editBase.minimap = mapBase;
    let mapPos = placeWithin(mapBase, mm, size / 2, box);
    let mapRect = rectAt(mapPos, size / 2);
    if (hasMap && !savedMap && savedMenu) {
      const rect = rectAt(savedMenu, menuHalf);
      if (rect.left < mapRect.right + 8 && rect.right + 8 > mapRect.left && rect.top < mapRect.bottom + 8 && rect.bottom + 8 > mapRect.top) {
        mapPos = placeWithin([rect.right + 8 + size / 2, mapPos[1]], mm, size / 2, box);
        mapRect = rectAt(mapPos, size / 2);
      }
    }
    layout.base.minimap = mapBase;
    layout.pos.minimap = mapPos;
    minimapBox.hidden = !hasMap;
    minimapBox.style.setProperty('--mm', size + 'px');
    minimapBox.style.setProperty('--o', mm.opacity);
    place(minimapBox, ...mapPos);

    const inHeader = hasMap && (!savedMap
      || (mapRect.left <= left + menuHalf * 2 + 12 && mapRect.top < top + 28));
    const besideMap = inHeader ? [mapRect.right + 10 + menuHalf, mapPos[1]] : menuBase;
    const menuPos = savedMenu || placeWithin(besideMap, menu, menuHalf, box);
    layout.editBase.menu = layout.base.menu = menuBase;
    layout.pos.menu = menuPos;
    btn.menu.style.setProperty('--k', menu.scale);
    btn.menu.style.setProperty('--o', menu.opacity);
    place(btn.menu, ...menuPos);

    const menuRect = rectAt(menuPos, menuHalf);
    const nearbyMenu = menuRect.left <= left + 50 && menuRect.top < top + 28;
    const hpLeft = hasMap ? left : sa.left + 76;
    let hpTop = hasMap ? Math.max(top + 50, inHeader ? mapRect.bottom : 0, nearbyMenu ? menuRect.bottom : 0) + 10 : top;
    const hpWidth = Math.max(0, Math.min(230, W * .44, box.right - hpLeft));
    const fixed = [];
    if (savedMenu) fixed.push(menuRect);
    if (hasMap && savedMap) fixed.push(mapRect);
    const readoutRight = hpLeft + (fixed.length ? Math.max(hpWidth, 230, statsEl.offsetWidth) : hpWidth);
    for (const rect of fixed.sort((a, b) => a.top - b.top)) {
      // 血條與讀數一起為玩家自訂的選單或小地圖讓位。
      if (rect.left < readoutRight && rect.right > hpLeft && rect.top < hpTop + 53 && rect.bottom > hpTop) {
        hpTop = rect.bottom + 10;
      }
    }
    el.style.setProperty('--th-header-left', hpLeft + 'px');
    el.style.setProperty('--th-hp-top', hpTop + 'px');
    el.style.setProperty('--th-hp-width', hpWidth + 'px');
    layout.headerBounds = [menuRect, { left:hpLeft, top:hpTop, right:hpLeft + hpWidth, bottom:hpTop + 28 }];
    if (hasMap) layout.headerBounds.push(mapRect);
  }
  function setMinimap(node) {
    minimapBox.replaceChildren(...(node ? [node] : []));
    minimapEl = node || null;
    layoutHeader(); layoutParty(); placeInteract();
  }
  function showMinimap(on) { minimapOn = !!on; layoutHeader(); layoutParty(); placeInteract(); }
  function setParty(list = []) {
    party = list.filter(m => m && m.slot >= 1 && m.slot <= 5).sort((a, b) => a.slot - b.slot).slice(0, 5);
    const box = $('.th-party');
    box.innerHTML = party.map(m => {
      const [zh, en] = pair(m.label);
      return `<button type="button" class="th-btn th-pm${m.active ? ' active' : ''}" data-slot="${m.slot}" aria-label="隊員 ${m.slot} ${esc(zh)} ${esc(en)}"><span class="th-face"><b>${esc((zh || String(m.slot)).slice(0, 1))}</b><i>${m.slot}</i></span></button>`;
    }).join('');
    for (const b of box.children) {
      const m = party.find(x => x.slot === +b.dataset.slot);
      bindFire(b, () => ({ id:'party.select', detail:{ slot:m.slot, member:m.id } }));
    }
    layoutParty(); placeInteract();
  }

  // 互動提示從角色右側（橫向）或下方（直向）找空位，讓開其他觸控目標。
  function placeInteract() {
    const [cx, cy] = anchor || [W / 2, H / 2];
    const w = interactBox.offsetWidth, h = interactBox.offsetHeight;
    if (!w || !h) return;
    const { sa, partyBounds, interactObstacles } = layout;
    const portrait = H > W;
    const yMax = Math.min(layout.thumbTop, layout.stickRest[1] - R) - 12 - h;
    const y = Math.max(sa.top + 60, portrait ? Math.min(cy + 60, yMax) : cy - h / 2);
    const x = portrait ? cx - w / 2 : cx + 52;
    const box = { left:sa.left + 8, top:sa.top + 8, right:W - sa.right - 8, bottom:H - sa.bottom - 8 };
    const obstacles = partyBounds ? [...interactObstacles, partyBounds] : interactObstacles;
    place(interactBox, ...placePrompt(x, y, w, h, box, obstacles));
  }

  // ---------- 內容登記（樓層呼叫） ----------
  function renderInteract() {
    interactBox.innerHTML = interacts.slice(0, 4).map(it => {
      const [zh, en] = pair(it.label);
      return `<button type="button" data-target="${esc(it.id)}"><span class="ic">${svg(it.icon)}</span><span><em>${esc(zh)}</em><small>${esc(en)}</small></span></button>`;
    }).join('');
    // 重畫後把仍按著的手指接回新節點（同一目標）。
    for (const p of pointers.values()) if (p.role === 'interact') p.node = interactBox.querySelector(`[data-target="${CSS.escape(p.target)}"]`) || p.node;
    placeInteract();
  }
  function registerInteract(item) {
    interacts = interacts.filter(i => i.id !== item.id);
    interacts.push(item);
    renderInteract();
    return () => unregisterInteract(item.id);
  }
  function unregisterInteract(id) {
    const before = interacts.length;
    interacts = interacts.filter(i => i.id !== id);
    if (before === interacts.length) return;
    // 按著的目標消失：先撤銷這根手指，放開時不會互動。
    for (const [pid, p] of [...pointers]) if (p.role === 'interact' && p.target === id) dropPointer(pid, 'touchcancel');
    renderInteract();
  }
  // 樓層登記兩顆技能鍵的內容：list[0]＝劍技、list[1]＝爆發。
  // 每項 { id, label:[中,英], icon? }；沒登記的鍵顯示預設圖示並半透明，按了回 unsupported 由樓層決定。
  function setSkills(list = []) {
    skills = SKILL_BTNS.map((_, i) => list[i] || null);
    btn.skills.forEach((b, i) => {
      const sk = skills[i], def = SKILL_BTNS[i];
      b.classList.toggle('empty', !sk);
      const [zh, en] = sk ? pair(sk.label) : [def.zh, def.en];
      b.innerHTML = `<span class="th-face">${svg(sk?.icon || def.icon)}</span><small>${esc(zh)}${en ? ' ' + esc(en.toUpperCase()) : ''}</small>`;
    });
  }
  function setWheel(list = []) {
    wheelItems = {};
    for (const it of list) if (WDIRS.includes(it.dir)) wheelItems[it.dir] = it;
    for (const b of wheel.querySelectorAll('button')) {
      const it = wheelItems[b.dataset.dir];
      b.classList.toggle('empty', !it);
      const [zh, en] = it ? pair(it.label) : ['', ''];
      b.innerHTML = it ? `<span>${esc(zh)}<small>${esc(en)}</small></span>` : '';
    }
  }
  function setHp(cur, max) {
    const r = Math.max(0, Math.min(1, cur / max));
    $('.th-hp em').textContent = `${Math.round(cur)} / ${max}`;
    $('.th-hp i').style.transform = `scaleX(${r})`;
    $('.th-hp').classList.toggle('low', r < .3);
  }

  // ---------- 指標處理 ----------
  function track(e, info) {
    const p = { x:e.clientX, y:e.clientY, x0:e.clientX, y0:e.clientY, t0:performance.now(), ts:e.timeStamp, type:e.pointerType, ...info };
    pointers.set(e.pointerId, p);
    counters.maxPointers = Math.max(counters.maxPointers, pointers.size);
    noteLatency(e);
    noteLag(e.timeStamp);
    lastTouch = performance.now();
    stick.classList.remove('idle');
    return p;
  }
  // 第一根觸控手指（isPrimary）落下時，之前的觸控一定都已離開；殘留的就是漏掉的 pointerup。
  function sweepStale(e) {
    if (e.pointerType !== 'touch' || !e.isPrimary) return;
    for (const [pid, p] of [...pointers]) if (p.type === 'touch') { dropPointer(pid, 'touchcancel'); counters.staleCleared++; }
  }
  const mouseOk = e => e.pointerType !== 'mouse' || e.button === 0;
  const stickAxes = p => [
    Math.max(-1, Math.min(1, (p.x - p.cx) / R)),
    Math.max(-1, Math.min(1, (p.y - p.cy) / R)),
  ];

  zone.addEventListener('pointerdown', e => {
    sweepStale(e);
    if (!mouseOk(e)) return;
    e.preventDefault();
    const left = e.clientX < W / 2;
    // 玩家明確移動過搖桿時，改以自訂位置判定；移到右半邊時，左半邊留給轉鏡頭。
    const so = getOverride(prefs, layout.orient, 'stick');
    const stickMoved = so.dx !== 0 || so.dy !== 0;
    const [sx, sy] = layout.stickRest;
    const onStick = stickMoved && Math.hypot(e.clientX - sx, e.clientY - sy) <= R;
    const floatLeft = !(stickMoved && sx >= W / 2) && left;
    const hasLook = [...pointers.values()].some(p => p.role === 'look');
    if ((floatLeft || onStick) && stickPid === null) {
      const x = onStick
        ? Math.max(layout.box.left, Math.min(layout.box.right, e.clientX))
        : Math.max(layout.sa.left + R + 4, Math.min(W / 2, e.clientX));
      const y = onStick
        ? Math.max(layout.box.top, Math.min(layout.box.bottom, e.clientY))
        : Math.max(layout.sa.top + R + 4, Math.min(H - layout.sa.bottom - R - 4, e.clientY));
      const p = track(e, { role:'stick', cx:x, cy:y });
      stickPid = e.pointerId;
      stick.classList.add('active');
      place(stick, x, y);
      knob.style.transform = '';
      send({ type:'touchstart', pointerId:e.pointerId, role:'stick', ...xy(stickAxes(p)), time:e.timeStamp });
    } else if (!hasLook) {
      track(e, { role:'look' });
      send({ type:'touchstart', pointerId:e.pointerId, role:'look', x:e.clientX, y:e.clientY, time:e.timeStamp });
    } else track(e, { role:'none' });
  });
  const xy = ([x, y]) => ({ x, y });

  // 一般按鈕（攻擊、劍技、選單）：v0.1 表外，按下送一次 fire（佔位）。
  function bindFire(node, getMsg) {
    node.addEventListener('pointerdown', e => {
      sweepStale(e);
      if (!mouseOk(e)) return;
      e.preventDefault(); e.stopPropagation();
      track(e, { role:'button', node });
      node.classList.add('down');
      feedback(node, send({ type:'touchstart', pointerId:e.pointerId, role:'button', ...getMsg(), time:e.timeStamp }));
    });
  }
  bindFire(btn.attack, () => ({ id:'combat.attack' }));
  btn.skills.forEach((b, i) => bindFire(b, () => ({ id:SKILL_BTNS[i].id, detail:{ ...SKILL_BTNS[i].detail, skill:skills[i]?.id } })));
  bindFire(btn.menu, () => ({ id:'ui.back' }));

  // 閃避／疾跑：橋接器負責 A/B 與 180 ms 判定。
  btn.dodge.addEventListener('pointerdown', e => {
    sweepStale(e);
    if (!mouseOk(e)) return;
    e.preventDefault(); e.stopPropagation();
    track(e, { role:'sprint', node:btn.dodge });
    btn.dodge.classList.add('down');
    feedback(btn.dodge, send({ type:'touchstart', pointerId:e.pointerId, role:'sprint', time:e.timeStamp }));
  });

  // 跳躍：按下送 move.jump start，放開送 stop（支援飛行的樓層可按住上升）。按住中滑出不中斷。
  btn.jump.addEventListener('pointerdown', e => {
    sweepStale(e);
    if (!mouseOk(e)) return;
    e.preventDefault(); e.stopPropagation();
    track(e, { role:'jump', node:btn.jump });
    btn.jump.classList.add('down');
    feedback(btn.jump, send({ type:'touchstart', pointerId:e.pointerId, role:'jump', time:e.timeStamp }));
  });

  interactBox.addEventListener('pointerdown', e => {
    const b = e.target.closest('button[data-target]');
    if (!b) return;
    sweepStale(e);
    if (!mouseOk(e)) return;
    e.preventDefault(); e.stopPropagation();
    track(e, { role:'interact', target:b.dataset.target, node:b });
    b.classList.add('down');
    send({ type:'touchstart', pointerId:e.pointerId, role:'interact', target:b.dataset.target, time:e.timeStamp });
  });

  // 輪盤：手指一碰到輪盤鍵就在畫面中央展開（不被拇指擋住）。手指不放開，往哪個方向滑就選哪一格：
  // 超過 22 px 死區後只看觸點相對按下點的角度（四個 90° 扇區），不必真的移到格子上，滑多遠都一樣。
  // 放開＝選高亮那格並關閉（送一次 fire，v0.1 表外）；在死區內放開或單擊＝取消並關閉，不送任何動作。
  // 開著時其他手指照常操作；pointercancel、切到背景、旋轉都會關閉。
  btn.wheel.addEventListener('pointerdown', e => {
    sweepStale(e);
    if (!mouseOk(e)) return;
    e.preventDefault(); e.stopPropagation();
    if (wheelState) closeWheel(null);                  // 保險：理論上不會發生
    // RFC-0004 ui.wheel：按住開（start），放開確認（stop 附選到的方向與動作，沒選＝取消）。
    // start 沒被受理（rejected／unsupported）：不展開、不提交任何選項，這根手指放開時什麼都不送。
    const r = send({ type:'phase', id:'ui.wheel', phase:'start', time:e.timeStamp });
    if (r !== 'accepted') { track(e, { role:'none' }); feedback(btn.wheel, r); return; }
    track(e, { role:'wheel' });
    btn.wheel.classList.add('down');
    wheelState = { pid:e.pointerId, sel:null, accepted:true };
    wheel.classList.add('open');
    el.classList.add('wheel-open');
  });
  // 方向判定：觸點相對按下點超過 22 px 死區才算，依角度分四個 90° 扇區；死區內＝null（回中心）。
  // pointermove 和 pointerup 都用這個函式，放開前沒有回中心的 pointermove 時仍以放開座標為準。
  const WHEEL_DEAD = 22;
  function wheelDir(p, x, y) {
    const vx = x - p.x0, vy = y - p.y0;
    if (Math.hypot(vx, vy) < WHEEL_DEAD) return null;
    return Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'down' : 'up');
  }
  function selectWheel(dir) {
    if (wheelState) wheelState.sel = dir;
    for (const b of wheel.querySelectorAll('button')) b.classList.toggle('sel', b.dataset.dir === dir);
  }
  function closeWheel(dir, time = performance.now()) {
    if (!wheelState) return;
    const it = dir && wheelItems[dir];
    const accepted = wheelState.accepted;
    wheelState = null;
    wheel.classList.remove('open');
    el.classList.remove('wheel-open');
    btn.wheel.classList.remove('down');
    selectWheel(null);
    if (accepted) send({ type:'phase', id:'ui.wheel', phase:'stop', detail:{ dir:it ? dir : null, select:it ? it.id : null }, time });
    if (it) send({ type:'fire', id:it.id, detail:{ via:'wheel', dir }, time });
  }

  const outside = (node, x, y) => {
    const r = node.getBoundingClientRect();
    return x < r.left - SLOP || x > r.right + SLOP || y < r.top - SLOP || y > r.bottom + SLOP;
  };
  const onMove = e => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    noteLatency(e);
    if (p.role === 'stick') {
      let vx = p.x - p.cx, vy = p.y - p.cy;
      const d = Math.hypot(vx, vy);
      if (d > R * 1.5) {                       // 手指拖太遠時搖桿跟著走
        const k = (d - R * 1.5) / d;
        p.cx += vx * k; p.cy += vy * k;
        place(stick, p.cx, p.cy);
        vx = p.x - p.cx; vy = p.y - p.cy;
      }
      const dd = Math.hypot(vx, vy), n = dd > R ? R / dd : 1;
      knob.style.transform = `translate3d(${vx * n}px,${vy * n}px,0)`;
      send({ type:'touchmove', pointerId:e.pointerId, ...xy(stickAxes(p)), time:e.timeStamp });
    } else if (p.role === 'look') {
      send({ type:'touchmove', pointerId:e.pointerId, x:p.x, y:p.y, time:e.timeStamp });
    } else if ((p.role === 'sprint' || p.role === 'interact') && !p.dead && outside(p.node, p.x, p.y)) {
      p.dead = true;                           // 滑出即作廢，滑回不復活
      counters.slideOut++;
      p.node.classList.remove('down');
      send({ type:'touchmove', pointerId:e.pointerId, inside:false, time:e.timeStamp });
    } else if (p.role === 'wheel' && wheelState && wheelState.pid === e.pointerId) {
      selectWheel(wheelDir(p, p.x, p.y));
    }
  };
  addEventListener('pointermove', onMove, { passive:true });

  // 釋放一根手指（type = touchend 或 touchcancel）。只影響這根手指持有的操作。
  function dropPointer(pid, type, time = performance.now()) {
    const p = pointers.get(pid);
    if (!p) return;
    pointers.delete(pid);
    if (type === 'touchend') noteLag(time);
    const movesBefore = bridge.activeMoves().length;
    if (p.role === 'stick') {
      stickPid = null;
      stick.classList.remove('active');
      place(stick, ...layout.stickRest);
      knob.style.transform = '';
    }
    if (p.node) p.node.classList.remove('down');
    if (p.role === 'wheel' && wheelState?.pid === pid) {
      // 取消（系統取消、停在中心、指到空格）都只關閉，不送動作。
      closeWheel(type === 'touchcancel' ? null : wheelState.sel, time);
    }
    const r = ['stick','look','sprint','jump','interact','button'].includes(p.role) ? send({ type, pointerId:pid, time }) : undefined;
    if (p.role === 'interact' || p.role === 'sprint') feedback(p.node, r);
    // 自動檢查：依事件時間戳按住不到 180 ms，卻已送出 hold，代表放開事件被延遲處理。
    if (p.role === 'sprint' && type === 'touchend' && !p.dead && time - p.ts < (bridge.holdMs ?? 180) && lastHoldAt >= p.ts) counters.prematureHold++;
    // 自動檢查：非搖桿的手指放開，移動方向不能因此停止。
    if (type === 'touchend' && p.role !== 'stick' && stickPid !== null && movesBefore) {
      counters.rightLiftChecks++;
      const holder = stickPid;
      requestAnimationFrame(() => {
        if (destroyed) return;
        if (pointers.has(holder) && !bridge.activeMoves().length) counters.rightLiftFails++;
      });
    }
    lastTouch = performance.now();
  }
  // 放開時用放開座標再和按鈕「當下」的範圍比一次：中間沒有 pointermove、或按鈕（例如跟著角色走的互動提示）
  // 自己移走時，同樣算在外面放開＝作廢。已滑出的手指維持作廢，滑回也不復活。
  const onUp = e => {
    const p = pointers.get(e.pointerId);
    if (p && (p.role === 'sprint' || p.role === 'interact') && !p.dead && (!p.node.isConnected || outside(p.node, e.clientX, e.clientY))) {
      p.dead = true;
      counters.slideOut++;
      p.node.classList.remove('down');
      send({ type:'touchmove', pointerId:e.pointerId, inside:false, time:e.timeStamp });
    }
    // 輪盤：用放開座標重算一次方向（例如上滑後直接在中心放開、中間沒有回中心的 pointermove＝取消）。
    if (p && p.role === 'wheel' && wheelState?.pid === e.pointerId) selectWheel(wheelDir(p, e.clientX, e.clientY));
    dropPointer(e.pointerId, 'touchend', e.timeStamp);
  };
  const onCancel = e => dropPointer(e.pointerId, 'touchcancel', e.timeStamp);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onCancel);
  el.addEventListener('contextmenu', e => e.preventDefault());

  // ---------- 整體重設（旋轉、切頁、失焦） ----------
  function reset(reason = 'manual') {
    for (const p of pointers.values()) p.node?.classList.remove('down');
    pointers.clear();
    stickPid = null;
    stick.classList.remove('active');
    knob.style.transform = '';
    if (wheelState) { wheelState = null; wheel.classList.remove('open'); el.classList.remove('wheel-open'); btn.wheel.classList.remove('down'); selectWheel(null); }
    send({ type:'reset', reason, time:performance.now() });
    relayout();
  }
  let lastW = W, lastOrient = orientationOf(W, H);
  function resetOrientation(orient) {
    if (orient !== lastOrient && edit?.drag) {
      edit.drag = null;
      edit.el.classList.remove('dragging');
    }
    lastW = innerWidth;
    lastOrient = orient;
    reset('orientation');
    paintEdit();
  }
  const onResize = () => {
    // 只有寬度或方向改變才重設；網址列伸縮造成的高度變化不重設。
    const orient = orientationOf(innerWidth, innerHeight);
    if (innerWidth !== lastW || orient !== lastOrient) resetOrientation(orient);
    else relayout();
  };
  const onOrient = () => resetOrientation(orientationOf(innerWidth, innerHeight));
  const onVis = () => { if (document.hidden) reset('hidden'); };
  const onBlur = () => reset('blur');
  addEventListener('resize', onResize);
  addEventListener('orientationchange', onOrient);
  document.addEventListener('visibilitychange', onVis);
  addEventListener('blur', onBlur);

  // ---------- 每幀：tick 給橋接器、FPS 與輸入延遲 ----------
  const pendingInput = [];
  const lat = [];
  const frames = [];
  const fpsWindows = [];
  let winStart = performance.now(), winFrames = 0, frameNo = 0;
  function noteLatency(e) { if (pendingInput.length < 32) pendingInput.push(e.timeStamp); }
  // 長按判定的 tick 不在 rAF 裡直接送：主執行緒忙時，已發生的 pointerup 可能還在佇列裡，
  // 直接送會讓 180 ms 計時先到、把慢一點的短按誤判成長按（realme C3 實測延遲 43–55 ms）。
  // 改成排到下一個工作，讓排隊中的輸入先以自己的 e.timeStamp 處理；若瀏覽器回報仍有輸入待處理，就留到下一幀。
  const tickChan = new MessageChannel();
  let tickTime = null;
  let destroyed = false;
  tickChan.port1.onmessage = () => {
    const t = tickTime; tickTime = null;
    if (t === null || destroyed) return;
    if (navigator.scheduling?.isInputPending?.()) return;
    send({ type:'tick', time:t, grace:holdGrace() });
  };
  function frame(now) {
    if (destroyed) return;
    tickTime = now;
    tickChan.port2.postMessage(0);
    // 事件時間戳到下一幀開始的差距 = 輸入等待畫面處理的時間。
    for (const ts of pendingInput) { const d = now - ts; if (d >= 0 && d < 1000) lat.push(d); }
    pendingInput.length = 0;
    if (lat.length > 240) lat.splice(0, lat.length - 240);
    frames.push(now);
    while (frames.length && now - frames[0] > 1000) frames.shift();
    winFrames++;
    if (now - winStart >= 1000) { if (!document.hidden && now - winStart < 1500) fpsWindows.push(winFrames * 1000 / (now - winStart)); winFrames = 0; winStart = now; if (fpsWindows.length > 600) fpsWindows.shift(); }
    if (stickPid === null && now - lastTouch > idleMs) stick.classList.add('idle');
    if (++frameNo % 6 === 0) paintStats();
    raf = requestAnimationFrame(frame);
  }
  const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
  const pct = (a, q) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  function stats() {
    const ft = frames.slice(1).map((t, i) => t - frames[i]);
    return {
      fps:frames.length, frameP95:Math.round(pct(ft, .95) * 10) / 10,
      fpsAvg:Math.round(avg(fpsWindows) * 10) / 10, fpsMin:fpsWindows.length ? Math.round(Math.min(...fpsWindows)) : 0,
      latAvg:Math.round(avg(lat) * 10) / 10, latP50:Math.round(pct(lat, .5) * 10) / 10, latP95:Math.round(pct(lat, .95) * 10) / 10, latMax:Math.round(Math.max(0, ...lat)),
      pointers:pointers.size, moves:bridge.activeMoves(), holdGrace:holdGrace(), ...counters,
    };
  }
  function paintStats() {
    const s = stats();
    statsEl.textContent = `${s.fps} FPS · 輸入 ${s.latAvg} ms (p50 ${s.latP50} · p95 ${s.latP95})${lastAction ? '\n' + lastAction : ''}`;
    if (debugEl) {
      const ptr = [...pointers].map(([id, p]) => `#${id} ${p.role}${p.target ? ' ' + p.target : ''}${p.dead ? ' (滑出 out)' : ''}`).join('\n') || '(無 none)';
      debugEl.textContent = `move [${s.moves.map(m => m.slice(5)).join(',')}]  ${W}×${H}  dpr ${devicePixelRatio}\n` +
        `safe ${['top','right','bottom','left'].map(k => layout.sa[k]).join('/')}  frame p95 ${s.frameP95} ms\n` +
        `指標 pointers:\n${ptr}\nresets ${JSON.stringify(counters.resets)} stale ${counters.staleCleared} slide-out ${counters.slideOut}\n` +
        `右手放開檢查 right-lift ${counters.rightLiftChecks - counters.rightLiftFails}/${counters.rightLiftChecks}  短按誤判 premature-hold ${counters.prematureHold}  hold 餘裕 grace ${holdGrace()} ms\n— 派送 dispatch —\n${log.join('\n')}`;
      paintDots();
    }
  }
  const dots = new Map();
  function paintDots() {
    for (const [id, d] of dots) if (!pointers.has(id)) { d.remove(); dots.delete(id); }
    for (const [id, p] of pointers) {
      let d = dots.get(id);
      if (!d) { d = document.createElement('div'); d.className = 'th-dot'; el.append(d); dots.set(id, d); }
      d.dataset.role = p.role === 'stick' ? 'move' : ['sprint','interact','button','wheel'].includes(p.role) ? 'btn' : p.role;
      d.textContent = id; place(d, p.x, p.y);
    }
  }
  let raf = requestAnimationFrame(frame);

  // ---------- 玩家自訂：編輯模式 ----------
  // editLayout(true) 蓋上一層編輯層：遊戲輸入暫停（先 reset 放開所有按著的鍵），拖曳任何按鍵即可移動，
  // 點一下選取後可調大小、透明度、重設這一項；「全部恢復預設」只重設目前方向（直向、橫向各自一份）。
  // 每次放開手指或調整滑桿都會立刻存進 localStorage（見 layout-prefs.js）。
  let edit = null;
  const nodesOf = id => ({
    stick:[stick], attack:[btn.attack], skill1:[btn.skills[0]], skill2:[btn.skills[1]], dodge:[btn.dodge], jump:[btn.jump],
    wheel:[btn.wheel], menu:[btn.menu], party:[...$('.th-party').children], minimap:minimapShown() ? [minimapBox] : [],
  })[id] || [];
  function rectOf(id) {
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const n of nodesOf(id)) {
      const q = n.getBoundingClientRect();
      if (!q.width) continue;
      l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
    }
    return r > l ? { left:l, top:t, right:r, bottom:b } : null;
  }
  function pick(x, y) {
    let best = null, bd = 16;   // 手指離項目邊緣 16 px 內都算點到
    for (const id of CONTROLS) {
      const q = rectOf(id);
      if (!q) continue;
      const d = Math.hypot(Math.max(q.left - x, 0, x - q.right), Math.max(q.top - y, 0, y - q.bottom));
      if (d < bd || (d === 0 && best === null)) { bd = d; best = id; }
    }
    return best;
  }
  const persist = () => { savePrefs(prefs, storage); };
  function editOffset(id) {
    const orient = layout.orient;
    const positioned = hasPositionOverride(prefs, orient, id);
    const base = layout.editBase[id] ?? layout.base[id], position = layout.pos[id];
    if (positioned || (!hasNewAnchor(id) && id !== 'jump') || !base || !position) return getOverride(prefs, orient, id);
    return { anchor:hasNewAnchor(id) ? 'safe-area' : undefined, dx:position[0] - base[0], dy:position[1] - base[1] };
  }
  function paintEdit() {
    if (!edit) return;
    for (const id of CONTROLS) for (const n of nodesOf(id)) n.classList.toggle('th-sel', id === edit.sel);
    edit.el.querySelector('.th-edit-orient').textContent = layout.orient === 'portrait' ? '直向 Portrait' : '橫向 Landscape';
    const panel = edit.el.querySelector('.th-edit-sel');
    panel.hidden = !edit.sel;
    if (!edit.sel) return;
    const o = getOverride(prefs, layout.orient, edit.sel), [zh, en] = CONTROL_NAMES[edit.sel];
    panel.querySelector('b').textContent = `${zh} ${en}`;
    for (const inp of panel.querySelectorAll('input')) {
      inp.value = Math.round(o[inp.dataset.k] * 100);
      inp.nextElementSibling.textContent = inp.value + '%';
    }
  }
  function editLayout(on = true) {
    if (!!on === !!edit) return;
    if (!on) {
      for (const id of CONTROLS) for (const n of nodesOf(id)) n.classList.remove('th-sel');
      removeEventListener('keydown', edit.onKey, true);
      edit.el.remove(); edit = null; el.classList.remove('th-editing'); persist(); relayout();
      opt.onEditEnd?.();
      return;
    }
    reset('edit');
    el.classList.add('th-editing');
    const ed = document.createElement('div');
    ed.className = 'th-edit';
    ed.innerHTML = `<div class="th-edit-panel" role="dialog" aria-label="調整按鍵配置 Edit layout">
      <p class="th-edit-title">調整按鍵配置 <small>Edit layout · <span class="th-edit-orient"></span></small></p>
      <p class="th-edit-hint">拖曳按鍵移動，點一下可調大小與透明度。直向、橫向各存一份。<small>Drag to move, tap to resize. Saved per orientation.</small></p>
      <div class="th-edit-sel" hidden><b></b>
        <label>大小 Size <input type="range" data-k="scale" min="${LIMITS.scale[0] * 100}" max="${LIMITS.scale[1] * 100}" step="5"><output></output></label>
        <label>透明度 Opacity <input type="range" data-k="opacity" min="${LIMITS.opacity[0] * 100}" max="${LIMITS.opacity[1] * 100}" step="5"><output></output></label>
        <button type="button" data-act="one">重設這一項 Reset item</button></div>
      <div class="th-edit-row"><button type="button" data-act="all">全部恢復預設 Reset all</button><button type="button" data-act="done" class="primary">完成 Done</button></div>
    </div>`;
    el.append(ed);
    edit = { el:ed, sel:null, drag:null };
    ed.addEventListener('pointerdown', e => {
      if (e.target.closest('.th-edit-panel')) return;
      e.preventDefault();
      const id = pick(e.clientX, e.clientY);
      edit.sel = id;
      if (id) {
        const offset = editOffset(id);
        edit.drag = { pid:e.pointerId, x0:e.clientX, y0:e.clientY, offset, id, orient:layout.orient, moved:false };
        ed.setPointerCapture?.(e.pointerId);
        ed.classList.add('dragging');
      }
      paintEdit();
    });
    ed.addEventListener('pointermove', e => {
      const d = edit?.drag;
      if (!d || d.pid !== e.pointerId || d.orient !== layout.orient) return;
      if (!d.moved && e.clientX === d.x0 && e.clientY === d.y0) return;
      d.moved = true;
      prefs = setOverride(prefs, d.orient, d.id, { ...d.offset, dx:d.offset.dx + e.clientX - d.x0, dy:d.offset.dy + e.clientY - d.y0 });
      relayout();
    });
    const endDrag = e => {
      const d = edit?.drag;
      if (!d || d.pid !== e.pointerId) return;
      // 拖出畫面時存的是夾住後的實際位置，不留看不見的多餘位移。
      const b = layout.base[d.id], p = layout.pos[d.id];
      if (b && p && d.moved && d.orient === layout.orient) {
        prefs = setOverride(prefs, d.orient, d.id, { dx:p[0] - b[0], dy:p[1] - b[1] });
      }
      edit.drag = null; ed.classList.remove('dragging');
      persist(); relayout(); paintEdit();
    };
    ed.addEventListener('pointerup', endDrag);
    ed.addEventListener('pointercancel', endDrag);
    ed.addEventListener('input', e => {
      const k = e.target.dataset?.k;
      if (!k || !edit.sel) return;
      prefs = setStyleOverride(prefs, layout.orient, edit.sel, k, e.target.value / 100);
      relayout(); paintEdit();
    });
    ed.addEventListener('change', persist);
    ed.addEventListener('click', e => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'one' && edit.sel) prefs = resetPrefs(prefs, layout.orient, edit.sel);
      else if (act === 'all') { prefs = resetPrefs(prefs, layout.orient); edit.sel = null; }
      else if (act === 'done') return editLayout(false);
      else return;
      persist(); relayout(); paintEdit();
    });
    // 編輯模式是模態面板：Esc 由面板自己處理（＝完成編輯），不送 ui.back、不開主選單。
    edit.onKey = e => {
      if (e.code !== 'Escape' || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); e.stopImmediatePropagation();
      editLayout(false);
    };
    addEventListener('keydown', edit.onKey, true);
    relayout(); paintEdit();
  }

  // Android 系統返回手勢／返回鍵 → ui.back（opt-in：createTouchHud({ trapBack:true })）。
  // 做法：使用者第一次觸控後 history.pushState 多放一層；按返回時瀏覽器先退掉這一層並觸發 popstate，
  // HUD 改送 ui.back（附 via:'system-back'）。樓層回 accepted＝已處理（關面板或開主選單），HUD 在下一次觸控時再放一層；
  // 回其他值（例如沒有面板、主選單也已開著）＝讓瀏覽器照原本行為再退一頁離開。
  // 限制：Chrome 會略過「沒有使用者操作就加入」的歷史紀錄，所以只在觸控當下才 pushState；
  // 連按兩次返回而中間沒有碰螢幕，第二次會直接離開。iOS 邊緣滑動也走同一套，但不保證每版瀏覽器都觸發 popstate。
  let backArmed = false;
  const armBack = () => { if (!trapBack || backArmed) return; history.pushState({ touchHudBack:true }, ''); backArmed = true; };
  const onPop = () => {
    if (!trapBack || !backArmed) return;
    backArmed = false;
    if (edit) { editLayout(false); armBack(); return; }   // 編輯模式中按返回＝完成編輯，留在頁面
    const r = send({ type:'fire', id:'ui.back', detail:{ via:'system-back' } });
    if (r !== 'accepted') history.back();
  };
  if (trapBack) { addEventListener('pointerdown', armBack, true); addEventListener('popstate', onPop); }

  relayout();
  setSkills([]); setWheel([]);

  return {
    el,
    registerInteract, unregisterInteract,
    clearInteract() { for (const it of [...interacts]) unregisterInteract(it.id); },
    /** 目前畫面上的互動目標 id（第一個），供鍵盤 F 使用。 */
    get firstInteract() { return interacts[0]?.id; },
    setSkills, setWheel, setParty, setHp, setMinimap, showMinimap,
    /** 小地圖槽的容器與直徑，樓層可依此決定畫布大小。 */
    get minimapSlot() { return { el:minimapBox, size:layout.mm ?? MM }; },
    /** 玩家自訂版面：editLayout(true／false) 開關編輯模式；resetLayout('portrait'|'landscape') 不給參數＝兩個方向都重設。 */
    editLayout,
    get editing() { return !!edit; },
    resetLayout(orient) {
      prefs = orient ? resetPrefs(prefs, orient) : resetPrefs(resetPrefs(prefs, 'portrait'), 'landscape');
      persist(); relayout(); paintEdit();
    },
    get layoutPrefs() { return JSON.parse(JSON.stringify(prefs)); },
    /** 樓層每幀告訴 HUD 角色在畫面上的位置，互動提示會貼在右側。 */
    setAnchor(x, y) { anchor = [x, y]; placeInteract(); },
    reset,
    stats,
    /** 量測目前所有觸控目標的最小邊長，供驗收第 4 點。 */
    targetSizes() {
      return [...el.querySelectorAll('.th-btn,.th-interact button')].map(b => {
        const r = b.getBoundingClientRect();
        return { name:b.getAttribute('aria-label') || b.textContent.trim(), w:Math.round(r.width), h:Math.round(r.height) };
      });
    },
    get safeArea() { return { ...layout.sa }; },
    /**
     * 卸載：先取消這個 HUD 持有的所有輸入（按著的手指、展開的輪盤），以整體重設 `reset('destroy')` 通知橋接器，
     * 不補送 stop（和旋轉、失焦相同，樓層在 adapter.reset 結算）；再解除所有全域監聽、onDispatch 訂閱與排程。
     * 之後同一個 pointerId 放開不會再送任何事件。可重複呼叫。
     */
    destroy() {
      if (destroyed) return;
      if (edit) editLayout(false);
      if (pointers.size || wheelState) reset('destroy');
      destroyed = true;
      cancelAnimationFrame(raf);
      tickTime = null;
      tickChan.port1.onmessage = null;
      tickChan.port1.close(); tickChan.port2.close();
      offDispatch();
      removeEventListener('pointermove', onMove, { passive:true });
      removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onCancel);
      removeEventListener('resize', onResize); removeEventListener('orientationchange', onOrient);
      document.removeEventListener('visibilitychange', onVis); removeEventListener('blur', onBlur);
      removeEventListener('pointerdown', armBack, true); removeEventListener('popstate', onPop);
      el.remove();
    },
    get destroyed() { return destroyed; },
  };
}
