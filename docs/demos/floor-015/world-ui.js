/**
 * SAO 100 Floors — Floor 015 Unified Aincrad System Menu & HUD Controller
 * Integrates the official shared floating system menu (../../shared/aincrad-ui/menu.js)
 * with all Floor 015 systems: 5 NPCs & 5 branching quests (incl. @bruceko Lotti),
 * 6 signature items & materials, 4 Sword Skills, 12-landmark interactive Salt-Fjord map,
 * live tide/weather/lighting Observatory, audio mixer, quality control, and ZH/EN toggle.
 */
import {
  createMenu, quality, settingsPanel, syncSettings, paintVolume, symbol
} from '../../shared/aincrad-ui/menu.js?v=1';
import { createTouchHud } from '../../shared/aincrad-hud/hud.js?v=1';
import { createActionBridge, bindKeyboard } from '../../shared/aincrad-hud/action-bridge.js?v=1';
import {
  devMode, floorQuery, openProgress, progressSettled, progressStatus, exportProgress, importProgress, restartProgress
} from './progress.js';
import { phoneReady } from './phone-ready.js';
import { createCraftDialog, enhanceLevel, enhanceMult, yieldOf, HAND_BONUS, MAX_ENHANCE } from './world-crafts.js';
import { launchLinkStartLogin } from '../../shared/link-start-login.js';
import { initSaoVfx } from '../../sao-vfx.js';
import { Floor015WorldEngine } from './world-engine.js';
import { createFloor15Puzzle } from './floor-systems.js';
import { mountPuzzlePanel } from '../../shared/puzzles/puzzle-panel.js';
import { discMapHtml, bindMap, loadPlaceNames, discGroups, drawDiscRadar, drawDiscOverview } from './disc/map.js';
import { outside } from './disc/field.js';
import {
  WEAPONS, ITEMS, MATERIALS, LANDMARKS, WEATHERS, NPC_DEFS,
  QUEST_CATALOG, TAVERN_RUMORS, SWORD_SKILLS, SWORD_SKILL_MAP, DEFAULT_EQUIPPED_SKILLS,
  getPrice, persistState
} from './world-data.js';
import { MAP_ROADS, MAP_POIS } from './world-fill.js';
import { gorgeWestX, gorgeEastX, channelAt } from './world-gorge.js';

try { initSaoVfx(); } catch {}

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

// Floor 015 UI icon paths (matching aincrad-ui 24x24, stroke-width 1.65 aesthetic)
const EXTRA_ICONS = {
  menu: 'M4 5h16M6 11h12M9 17l3 3 3-3',
  tower: 'M3 20h18M5 16h14L16 6H8zM12 2v4M4 11h16M9 20v-4m6 4v-4',
  check: 'M4 12l5 5L20 6',
  next: 'm9 5 7 7-7 7',
  wave: 'M2 12c2-3 4-3 6 0s4 3 6 0 4-3 6 0M2 17c2-3 4-3 6 0s4 3 6 0 4-3 6 0',
  eye: 'M1 12q11-16 22 0-11 16-22 0ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  sword: 'M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2',
  globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20ZM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20',
  rumor: 'M4 5h16v11H9l-5 4V5ZM8 9h8M8 12h5',
  npc: 'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 1 0 0 9ZM4 21v-1q0-6 8-6t8 6v1H4Z',
  close: 'M6 6l12 12M18 6 6 18'
};
function icon(key) {
  if (Object.hasOwn(EXTRA_ICONS, key)) {
    return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${EXTRA_ICONS[key]}"/></svg>`;
  }
  return symbol(key);
}
document.querySelectorAll('[data-icon]').forEach((el) => {
  el.innerHTML = icon(el.dataset.icon);
});

const sheet = $('window');
const ask = $('confirm');
const titleOverlay = $('title-overlay');
const hudLayer = $('hud-layer');
const interactBtn = $('interact-prompt');
const radarWrap = document.querySelector('.radar-wrap');
const radarCtx = $('radar-canvas').getContext('2d');
const damageLayer = $('damage-layer');

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const PREFS_KEY = 'f015.ui.prefs.v1';
let savedPrefs = {};
try { savedPrefs = JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch {}

const prefs = {
  quality: Object.hasOwn(quality, savedPrefs.quality) ? savedPrefs.quality : 'auto',
  show: savedPrefs.show === true,
  skip: savedPrefs.skip === true,
  quiet: savedPrefs.quiet === true,
  radar: savedPrefs.radar !== false,
  radarNear: savedPrefs.radarNear === true, // false: the whole floor, true: the surroundings
  muted: savedPrefs.muted === true,
  effects: Number.isFinite(savedPrefs.effects) ? Math.max(0, Math.min(100, savedPrefs.effects)) : 70,
  ambient: Number.isFinite(savedPrefs.ambient) ? Math.max(0, Math.min(100, savedPrefs.ambient)) : 80
};

function savePrefs() {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch {}
}

let playerName = 'KIRITO';
try {
  const savedPlayer = localStorage.getItem('sao_player_id');
  if (savedPlayer) playerName = savedPlayer;
} catch {}
if ($('hud-player-name')) $('hud-player-name').textContent = playerName;

const urlLang = new URLSearchParams(location.search).get('lang');
let lang = urlLang === 'en' ? 'en' : (urlLang === 'zh' ? 'zh' : (localStorage.getItem('sao_f015_lang') === 'en' ? 'en' : 'zh'));

const tabs = {
  profile: ['角色', 'STATUS'],
  storage: ['裝備', 'EQUIPMENT'],
  skills: ['技能', 'SKILLS'],
  journal: ['日誌', 'JOURNAL'],
  map: ['地圖', 'MAP'],
  settings: ['設定', 'SYSTEM']
};
const extras = {
  tools: ['觀測工具', 'OBSERVATORY'],
  help: ['操作手冊', 'CONTROLS'],
  rumors: ['潮痕亭異聞錄', 'TAVERN RUMORS'],
  npc: ['交談', 'DIALOGUE'],
  item: ['物產詳情', 'ITEM DETAIL']
};

const menu = createMenu(sheet, tabs, '15');

let page = null;
let lastTab = 'profile';
let activeNpcId = null;
let activeItemId = null;
let npcHandlers = [];
let afterYes = null;
let lastFocus = null;
let bannerTimer = null;
let latestHud = null;
const stack = [];

const motion = () => !(reduced.matches || prefs.quiet);
const exploring = () => !!engine?.started;

/* ============================================================================
 * BILINGUAL COPY (ZH / EN)
 * ============================================================================ */
const UI_COPY = {
  zh: {
    docTitle: '第 15 層：潮汐鹽峽與懸索渡口（直徑 8.6 公里 3D 世界）| SAO 100 Floors',
    heroTitle: '第 15 層：潮汐鹽峽與懸索渡口',
    heroDesc: '整座直徑 8.6 公里的圓盤都走得到：白殼鹽灘峽谷切開東西兩岸，沿途是布萊恩港、索爾特崖、白殼階梯鹽場與錨石站鹽晶窟市，高地上散布牧場、風車坡、礦坑、墓園、要塞、燈塔與攻略組前進營，共 53 個外圈地點。<br>64 位有名字的居民、27 條任務劇本（含 <code>@bruceko</code> 洛緹支線與 4 座共用解謎機關）、4 間共用買賣商店與 18 公尺動態潮汐，直通守層 Boss「斷潮重螯・克萊斯」！',
    enterWorld: 'LINK START · 進入第 15 層圓盤世界',
    enterOrbit: '全層圓盤俯瞰視角（Ø8.6 km）',
    enterBoss: '直赴克萊斯 Boss 決戰廳',
    heroSettings: '體驗設定',
    heroHome: '觀測塔',
    langPill: 'EN',
    controlsHtml: '<kbd>WASD</kbd>移動 <kbd>SPACE</kbd>閃/跳 <kbd>J</kbd>普攻 <kbd>Z</kbd>突進 <kbd>R</kbd>主力 <kbd>X</kbd>格擋 <kbd>T</kbd>爆氣 <kbd>Q</kbd>Switch <kbd>E</kbd>互動 <kbd>K</kbd>技能',
    hotbar: {
      hammer: ['[1] 打擊', '精鋼戰錘'],
      sword: ['[2] 斬擊', '防鏽直劍'],
      rapier: ['[3] 突刺', '潮霧細劍'],
      falchion: ['[4] LA', '碎潮曲刃'],
      skill: ['[R] 劍技', '強擊破甲'],
      filletKey: '[F] 魚排',
      oilKey: '[G] 防鏽油'
    },
    touch: { interact: 'E 互動', jump: '跳 / 閃', skill: '劍技', atk: '⚔ 揮劍' },
    phases: null
  },
  en: {
    docTitle: 'Floor 015: Tidal Salt-Fjord & Cable Crossings (8.6 km Walkable Disc) | SAO 100 Floors',
    heroTitle: 'Floor 015: Tidal Salt-Fjord & Cable Crossings',
    heroDesc: 'The whole 8.6 km disc is walkable. The Crustflat gorge splits two shores between Brinehold, Saltledge, the terraced saltworks and the amber salt cavern market, while farms, windmills, mines, graveyards, forts, lighthouses and the raid camp cover the highlands: 53 outer places in all.<br>64 named residents, 27 quests (incl. <code>@bruceko</code>’s Lotti and 4 shared puzzles), 4 buy/sell shops, 18 m living tides, and the floor boss <strong>Crassus the Tide-Breaker</strong>!',
    enterWorld: 'LINK START · Enter Floor 015 Disc World',
    enterOrbit: 'Full Circular Disc Orbit (Ø8.6 km)',
    enterBoss: 'Jump to Crassus Boss Chamber',
    heroSettings: 'Settings',
    heroHome: 'Tower',
    langPill: '繁中',
    controlsHtml: '<kbd>WASD</kbd>Move <kbd>SPACE</kbd>Jump <kbd>J</kbd>Atk <kbd>Z</kbd>Dash <kbd>R</kbd>Skill <kbd>X</kbd>Guard <kbd>T</kbd>Burst <kbd>Q</kbd>Switch <kbd>E</kbd>Act <kbd>K</kbd>Skills',
    hotbar: {
      hammer: ['[1] Blunt', 'Warhammer'],
      sword: ['[2] Slash', 'Straight Sword'],
      rapier: ['[3] Pierce', 'Tide Rapier'],
      falchion: ['[4] LA', 'Falchion'],
      skill: ['[R] Skill', 'Armor Break'],
      filletKey: '[F] Fillet',
      oilKey: '[G] Anti-Rust'
    },
    touch: { interact: 'E ACT', jump: 'JUMP', skill: 'SKILL', atk: '⚔ ATK' },
    phases: { low_tide: 'Low Tide', rising_surge: 'Rising Surge', high_tide: 'High Tide', ebbing_drain: 'Ebbing Tide' }
  }
};

function applyWorldLang(l) {
  lang = l === 'en' ? 'en' : 'zh';
  try { localStorage.setItem('sao_f015_lang', lang); } catch {}
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-Hant';
  const C = UI_COPY[lang];
  document.title = C.docTitle;
  const ht = titleOverlay.querySelector('.hero-title');
  const hd = titleOverlay.querySelector('.hero-desc');
  if (ht) ht.textContent = C.heroTitle;
  if (hd) hd.innerHTML = C.heroDesc;
  $('enter-world-label').textContent = C.enterWorld;
  $('enter-orbit-label').textContent = C.enterOrbit;
  $('hero-boss-label').textContent = C.enterBoss;
  $('hero-settings-label').textContent = C.heroSettings;
  $('hero-home-label').textContent = C.heroHome;
  $('btn-lang-top').textContent = C.langPill;
  $('btn-hero-lang').textContent = C.langPill;
  $('controls-hint').innerHTML = C.controlsHtml;
  const hbSet = (id, pair) => {
    const el = $(id);
    if (el && el.children.length >= 2) {
      el.children[0].textContent = pair[0];
      el.children[1].textContent = pair[1];
    }
  };
  hbSet('hb-hammer', C.hotbar.hammer);
  hbSet('hb-sword', C.hotbar.sword);
  hbSet('hb-rapier', C.hotbar.rapier);
  hbSet('hb-falchion', C.hotbar.falchion);
  hbSet('hb-skill', C.hotbar.skill);
  if ($('hb-fillet')?.children[0]) $('hb-fillet').children[0].textContent = C.hotbar.filletKey;
  if ($('hb-oil')?.children[0]) $('hb-oil').children[0].textContent = C.hotbar.oilKey;
  if ($('t-interact')) $('t-interact').textContent = C.touch.interact;
  if ($('t-jump')) $('t-jump').textContent = C.touch.jump;
  if ($('t-skill')) $('t-skill').textContent = C.touch.skill;
  if ($('t-atk')) $('t-atk').textContent = C.touch.atk;
  const suffix = floorQuery(lang);
  $('link-hero-boss').href = `./boss.html${suffix}`;
  $('link-hero-home').href = lang === 'en' ? '../../en/' : '../../';
}

/* ============================================================================
 * TOAST & 2D FJORD MINI-RADAR
 * ============================================================================ */
function addToast(msg, kind = 'info') {
  const feed = $('toast-feed');
  const el = document.createElement('div');
  el.className = `toast-item ${kind}`;
  el.textContent = msg;
  feed.appendChild(el);
  while (feed.children.length > 4) feed.firstChild.remove();
  setTimeout(() => { el.remove(); }, 6200);
}

// Shoreline and low-tide channel sampled from the collision source, shared by the radar and the World Map.
const MAP_SHORE = (() => {
  const west = [], east = [], chanW = [], chanE = [];
  for (let z = -330; z <= 330; z += 10) {
    const wx = gorgeWestX(z), ex = gorgeEastX(z), ch = channelAt(z);
    west.push([wx, z]); east.push([ex, z]);
    chanW.push([Math.max(wx, ch.x - ch.half), z]); chanE.push([Math.min(ex, ch.x + ch.half), z]);
  }
  return { gorge: [...west, ...east.reverse()], channel: [...chanW, ...chanE.reverse()] };
})();
/** Line style per road kind: [stroke, width, dash]. */
const ROAD_STYLE = {
  street: ['#ecd9ac', 1.5, null],
  track: ['#c9a56c', 1.1, null],
  stairs: ['#f1f5f9', 1.5, [1.2, 1.2]],
  causeway: ['#a88f6a', 1.3, [2.6, 1.6]],
  deck: ['#e59a55', 1.4, null],
  cable: ['#7dd3fc', 1.8, [3, 2.5]]
};
const RADAR_SCALE = 0.215; // ±320m circular playable disc fits cleanly inside r=69px
function makeRadarBase(flooded) {
  const c = document.createElement('canvas');
  c.width = 152; c.height = 152;
  const ctx = c.getContext('2d');
  const cx = 76, cy = 76, scale = RADAR_SCALE;
  const rx = (x) => cx + x * scale;
  const ry = (z) => cy + z * scale;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, 71, 0, Math.PI * 2); ctx.clip();
  // Outer Aincrad abyss backdrop
  ctx.fillStyle = '#0c1622';
  ctx.fillRect(0, 0, 152, 152);
  // Circular Playable Disc (R=320m)
  ctx.fillStyle = '#25394d';
  ctx.beginPath(); ctx.arc(cx, cy, 320 * scale, 0, Math.PI * 2); ctx.fill();
  // Salt gorge between the two cliff lines, then the low-tide channel inside it
  const fillPoly = (pts, style) => {
    ctx.fillStyle = style;
    ctx.beginPath();
    pts.forEach(([px, pz], k) => (k ? ctx.lineTo(rx(px), ry(pz)) : ctx.moveTo(rx(px), ry(pz))));
    ctx.closePath();
    ctx.fill();
  };
  fillPoly(MAP_SHORE.gorge, flooded ? 'rgba(24, 128, 150, 0.92)' : 'rgba(118, 104, 84, 0.78)');
  if (!flooded) fillPoly(MAP_SHORE.channel, 'rgba(34, 150, 160, 0.92)');
  // Outer circular district soft pads
  ctx.fillStyle = 'rgba(214, 168, 90, 0.22)';
  [
    [-198, 0, 32], [-115, -212, 26], [-195, 165, 28],
    [216, 10, 34], [225, 212, 24], [166, -140, 22], [0, 212, 22]
  ].forEach(([dx, dz, dr]) => {
    ctx.beginPath(); ctx.arc(rx(dx), ry(dz), dr * scale, 0, Math.PI * 2); ctx.fill();
  });
  // Brine-Mist Fen
  ctx.fillStyle = 'rgba(38, 118, 102, 0.56)';
  ctx.beginPath(); ctx.arc(rx(-96), ry(102), 14, 0, Math.PI * 2); ctx.fill();
  // Subtle inner concentric ring (r=160m)
  ctx.strokeStyle = 'rgba(226, 200, 148, 0.16)';
  ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.arc(cx, cy, 160 * scale, 0, Math.PI * 2); ctx.stroke();
  // All walkable roads, stairs, decks and the ferry span
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const { kind, pts } of MAP_ROADS) {
    const [stroke, width, dash] = ROAD_STYLE[kind];
    ctx.strokeStyle = stroke;
    ctx.globalAlpha = kind === 'causeway' && flooded ? 0.3 : 0.86;
    ctx.lineWidth = width * 0.86;
    ctx.setLineDash(dash || []);
    ctx.beginPath();
    pts.forEach(([px, pz], k) => (k ? ctx.lineTo(rx(px), ry(pz)) : ctx.moveTo(rx(px), ry(pz))));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  // Gathering nodes (faint cyan dots)
  ctx.fillStyle = 'rgba(125, 211, 252, 0.72)';
  for (const nd of MAP_POIS.nodes) {
    if (nd.lowTideOnly && flooded) continue;
    ctx.beginPath(); ctx.arc(rx(nd.x), ry(nd.z), 1.3, 0, Math.PI * 2); ctx.fill();
  }
  // Story vignettes (lavender dots)
  ctx.fillStyle = '#c4b5fd';
  for (const st of MAP_POIS.stories) {
    ctx.beginPath(); ctx.arc(rx(st.x), ry(st.z), 1.7, 0, Math.PI * 2); ctx.fill();
  }
  // Facilities and lookouts (mint dots)
  ctx.fillStyle = '#5eead4';
  for (const fc of MAP_POIS.facilities) {
    ctx.beginPath(); ctx.arc(rx(fc.x), ry(fc.z), 1.5, 0, Math.PI * 2); ctx.fill();
  }
  // Shelter shrines (amber diamonds)
  ctx.fillStyle = '#fbbf24';
  for (const sh of MAP_POIS.shrines) {
    const sx = rx(sh.x), sy = ry(sh.z);
    ctx.beginPath(); ctx.moveTo(sx, sy - 2.4); ctx.lineTo(sx + 2.2, sy); ctx.lineTo(sx, sy + 2.4); ctx.lineTo(sx - 2.2, sy); ctx.closePath(); ctx.fill();
  }
  // Loot chests (gold squares)
  ctx.fillStyle = '#fde047';
  for (const ch of MAP_POIS.chests) {
    ctx.fillRect(rx(ch.x) - 1.5, ry(ch.z) - 1.5, 3, 3);
  }
  // Outer landmark pins (mint dots)
  ctx.fillStyle = '#5eead4';
  ['west_bazaar', 'nw_ruins', 'reef_cove', 'windmill_town', 'se_lighthouse', 'south_atolls'].forEach((id) => {
    const lm = LANDMARKS[id];
    if (lm) { ctx.beginPath(); ctx.arc(rx(lm.x), ry(lm.z), 2.3, 0, Math.PI * 2); ctx.fill(); }
  });
  // Boss gate beacon
  ctx.fillStyle = '#f43f5e';
  ctx.beginPath(); ctx.arc(rx(0), ry(-152), 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(214, 168, 90, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx, cy, 71, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.28)';
  ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.arc(cx, cy, 66, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#d6a85a';
  ctx.font = 'bold 10px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, 13);
  return c;
}
radarCtx.canvas.width = radarCtx.canvas.height = 304; // drawn in 152 units, twice as sharp
radarCtx.scale(2, 2);
loadPlaceNames();
const radarBaseLow = makeRadarBase(false);
const radarBaseHigh = makeRadarBase(true);

function drawRadar(data) {
  if (!prefs.radar) return;
  const ctx = radarCtx;
  if (!prefs.radarNear) { drawDiscOverview(ctx, data, engine.disc); return; }
  if (outside(data.pos.x, data.pos.z)) { drawDiscRadar(ctx, data, engine.disc); return; }
  const w = 152, h = 152, cx = 76, cy = 76, scale = RADAR_SCALE;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(data.waterY > 2.2 ? radarBaseHigh : radarBaseLow, 0, 0);

  data.npcs.forEach((n) => {
    const nx = cx + n.def.x * scale;
    const ny = cy + n.def.z * scale;
    ctx.fillStyle = n.def.id === 'lotti' ? '#fbbf24' : '#34e0a1';
    ctx.beginPath(); ctx.arc(nx, ny, 2.8, 0, Math.PI * 2); ctx.fill();
  });

  data.monsters.forEach((m) => {
    if (!m.alive || !m.mesh.visible) return;
    const mx = cx + m.pos.x * scale;
    const my = cy + m.pos.z * scale;
    ctx.fillStyle = m.def.elite ? '#f59e0b' : '#fb7185';
    ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
  });

  const px = cx + data.pos.x * scale;
  const py = cy + data.pos.z * scale;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-data.yaw + Math.PI);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -5.5); ctx.lineTo(4, 4.5); ctx.lineTo(-4, 4.5);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

/* ============================================================================
 * INSTANTIATE 3D ENGINE
 * ============================================================================ */
const wepButtons = Array.from(document.querySelectorAll('.hb-slot[data-wep]'));
const HUD = {
  title: $('hud-title'),
  lvCol: $('hud-lv-col'),
  hpTrack: $('hud-hp-track'),
  hpTrail: $('hud-hp-trail'),
  hpFill: $('hud-hp-fill'),
  hpText: $('hud-hp-text'),
  durText: $('hud-dur-text'),
  spFill: $('hud-sp-fill'),
  spText: $('hud-sp-text'),
  zDot: $('hud-zone-dot'),
  zText: $('hud-zone-text'),
  surfText: $('hud-surface-text'),
  quest: $('hud-quest'),
  tideBadge: $('hud-tide-phase'),
  waterY: $('hud-water-y'),
  hz: $('hud-hz'),
  surgeMin: $('hud-surge-min'),
  labWrap: $('hud-lab-wrap'),
  labMin: $('hud-lab-min'),
  coords: $('hud-coords'),
  filletCnt: $('hb-fillet-cnt'),
  oilCnt: $('hb-oil-cnt'),
  falchion: $('hb-falchion')
};

// v4.0 Zero-VDOM 16-Slot Pre-Allocated GPU-Composited Damage Popup Pool (0ms Layout Reflow!)
const DMG_POOL_SIZE = 16;
const dmgPoolNodes = [];
let dmgPoolCursor = 0;
for (let i = 0; i < DMG_POOL_SIZE; i++) {
  const span = document.createElement('span');
  span.className = 'dmg-pop';
  span.style.cssText = 'position:fixed;left:0;top:0;opacity:0;animation:none;pointer-events:none;will-change:transform,opacity;';
  damageLayer.appendChild(span);
  dmgPoolNodes.push(span);
}
let _lastHpRatio = -1;
let _lastHpInt = -1;
let touchHud = null;
let unbindKeyboard = null;
let bridge = null;

let skillCalloutTimer = null;
const SKILL_BURST_CIRC = 175.93;
const SLOT_META = {
  dash: ['突進', 'Z'],
  main: ['主力', 'R'],
  guard: ['格擋', 'X'],
  burst: ['爆氣奧義', 'T']
};
const BURST_SHORT_LABELS = { horizontal_square: '四方斬', starburst_stream: '星爆斬' };
function showSkillCallout(name, color = '#5ab8ff') {
  const el = $('skill-callout');
  if (!el) return;
  el.textContent = name;
  el.style.setProperty('--sk-col', color);
  el.classList.add('show');
  clearTimeout(skillCalloutTimer);
  skillCalloutTimer = setTimeout(() => el.classList.remove('show'), 1750);
}
function updateSkillClusterHud(sk) {
  if (!sk) return;
  const eq = sk.equipped || DEFAULT_EQUIPPED_SKILLS;
  const cds = sk.cooldowns || {};
  const setSlot = (slot, lblId, cdId, btnId) => {
    const def = SWORD_SKILL_MAP[eq[slot]];
    const lbl = $(lblId);
    if (lbl && def) lbl.textContent = slot === 'burst' ? `[T] ${BURST_SHORT_LABELS[def.id] || def.name.slice(-3)}` : def.name;
    const cdVal = cds[slot] || 0;
    const cdEl = $(cdId);
    const btn = $(btnId);
    if (cdEl) {
      if (cdVal > 0.05) { cdEl.hidden = false; cdEl.textContent = Math.ceil(cdVal); btn?.classList.add('cooling'); }
      else { cdEl.hidden = true; btn?.classList.remove('cooling'); }
    }
  };
  setSlot('dash', 'sk-dash-lbl', 'sk-dash-cd', 'sk-dash');
  setSlot('main', 'sk-main-lbl', 'sk-main-cd', 'sk-main');
  setSlot('guard', null, 'sk-guard-cd', 'sk-guard');
  setSlot('burst', 'sk-burst-lbl', null, 'sk-burst');
  $('sk-guard')?.classList.toggle('active-guard', !!sk.guardActive);

  const pct = Math.max(0, Math.min(100, sk.burstPct || 0));
  const pctEl = $('sk-burst-pct');
  const ring = $('sk-burst-ring');
  const bBtn = $('sk-burst');
  if (pctEl) pctEl.textContent = `${pct}%`;
  if (ring) ring.style.strokeDashoffset = (SKILL_BURST_CIRC * (1 - pct / 100)).toFixed(2);
  if (bBtn) bBtn.classList.toggle('ready', pct >= 100 && (cds.burst || 0) <= 0.05);

  const cHud = $('combo-hud');
  if (cHud) {
    if ((sk.comboHits || 0) > 0) {
      cHud.hidden = false;
      $('combo-hits').textContent = String(sk.comboHits);
      $('combo-dmg').textContent = `${(sk.comboTotalDmg || 0).toLocaleString()} DMG`;
    } else {
      cHud.hidden = true;
    }
  }
}

let engine = null;
let engineInitError = null;
const sayNotice = (n) => addToast(lang === 'en' ? n.en : n.zh, 'warn');
phoneReady(() => engine?.audio);
await openProgress({ onNotice: sayNotice });
try {
  engine = new Floor015WorldEngine({
    canvas: $('world-canvas'),
    callbacks: {
    onToast: addToast,
    onDiscProgress: (v) => { if (v === 1) setTimeout(() => { if (sheet.open && page === 'map') show('map', true); }); },
    onFloatingDamage(x, y, text, color) {
      const el = dmgPoolNodes[dmgPoolCursor];
      dmgPoolCursor = (dmgPoolCursor + 1) % DMG_POOL_SIZE;
      const isHighlight = String(text).includes('!') || color === '#fde047' || color === '#7deaff';
      el.textContent = text;
      el.style.color = color || '#ffffff';
      el.animate(
        [
          { opacity: 0, transform: `translate3d(${x.toFixed(1)}px, ${(y - 8).toFixed(1)}px, 0) translate(-50%,-50%) scale(${isHighlight ? 0.92 : 0.84})` },
          { opacity: 1, offset: 0.16, transform: `translate3d(${x.toFixed(1)}px, ${(y - 26).toFixed(1)}px, 0) translate(-50%,-50%) scale(${isHighlight ? 1.24 : 1.04})` },
          { opacity: 0, transform: `translate3d(${x.toFixed(1)}px, ${(y - 72).toFixed(1)}px, 0) translate(-50%,-50%) scale(0.94)` }
        ],
        { duration: 760, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }
      );
    },
    onQualityChange() {
      if (sheet.open && page === 'tools') show('tools', true);
    },
    onZoneBanner(title, sub) {
      $('zb-title').textContent = title;
      $('zb-sub').textContent = sub;
      $('zone-banner').classList.add('show');
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => $('zone-banner').classList.remove('show'), 3200);
    },
    onInteractPrompt(txt, picked) {
      if (txt) {
        interactBtn.textContent = txt;
        interactBtn.disabled = false;
        interactBtn.classList.add('show');
        if (touchHud && picked) {
          touchHud.clearInteract();
          touchHud.registerInteract({ id: picked.id, label: [txt.replace(/^\[E\]\s*/, ''), 'ACT'], icon: 'hand' });
        }
      } else {
        interactBtn.disabled = true;
        interactBtn.classList.remove('show');
        touchHud?.clearInteract();
      }
    },
    onKeyInteract() {
      const target = engine.interactTargets?.getInteractTarget?.();
      if (bridge && target) {
        bridge.send({ type: 'fire', id: 'world.interact', detail: { target } });
      } else {
        engine.triggerInteract(target);
      }
    },
    onOpenNpc(npcId) {
      activeNpcId = npcId;
      show('npc');
    },
    onOpenRumors() {
      show('rumors');
    },
    onOpenJournal() {
      show('journal');
    },
    onCraft: (job, context) => crafts.play(job, context),
    onOpenPuzzle(cfg) {
      openPuzzleModal(cfg);
    },
    onSkillCallout(name, color) {
      showSkillCallout(name, color);
    },
    onEnterBoss() {
      confirmBossGate();
    },
    onCameraMode(mode) {
      $('btn-cam-mode')?.classList.toggle('active', mode === 'orbit');
      const povBtn = $('btn-pov-mode');
      if (povBtn) {
        const isFirst = mode === 'first' || (mode === 'orbit' && engine?.playCamMode === 'first');
        povBtn.textContent = lang === 'en' ? (isFirst ? '→3P' : '→1P') : (isFirst ? '切3P' : '切1P');
        povBtn.title = isFirst ? '目前 1P，點擊切換第三人稱 (C)' : '目前 3P，點擊切換第一人稱 (C)';
        povBtn.setAttribute('aria-label', isFirst ? '目前第一人稱，點擊切換第三人稱' : '目前第三人稱，點擊切換第一人稱');
        povBtn.classList.toggle('active', mode === 'first');
      }
    },
    onHudUpdate(d) {
      latestHud = d;
      const st = d.state;
      HUD.title.textContent = st.title;
      HUD.lvCol.textContent = `LV ${st.lv} · ${st.col.toLocaleString()} Col`;
      // Pure GPU-composited scaleX() dual-buffer skewed HP bar (0ms Layout reflow, crisp edge at 5% HP!)
      const ratio = Math.max(0, Math.min(1, st.hp / Math.max(1, st.hpMax)));
      if (Math.abs(ratio - _lastHpRatio) > 0.0004) {
        _lastHpRatio = ratio;
        const scaleStr = `scaleX(${ratio.toFixed(4)})`;
        HUD.hpFill.style.transform = scaleStr;
        if (HUD.hpTrail) HUD.hpTrail.style.transform = scaleStr;
        const zone = ratio <= 0.2 ? 'danger' : (ratio <= 0.5 ? 'warn' : 'ok');
        if (HUD.hpTrack && HUD.hpTrack.dataset.zone !== zone) HUD.hpTrack.dataset.zone = zone;
      }
      const hpInt = Math.round(st.hp);
      if (hpInt !== _lastHpInt) {
        _lastHpInt = hpInt;
        HUD.hpText.textContent = `HP ${hpInt} / ${st.hpMax}`;
      }

      const oilTag = st.oilTimerMin > 0
        ? ` · 防鏽 ${Math.ceil(st.oilTimerMin / 60)}h`
        : (WEAPONS[st.weaponId]?.antiRust ? ' · 抗鹽氧化膜' : ' · 易鏽');
      HUD.durText.textContent = `耐久 ${Math.round(st.durability)}%${oilTag}`;
      if (d.stamina && HUD.spFill && HUD.spText) {
        const spRatio = Math.max(0, Math.min(1, d.stamina.sp / Math.max(1, d.stamina.max)));
        HUD.spFill.style.transform = `scaleX(${spRatio.toFixed(3)})`;
        HUD.spFill.classList.toggle('exhausted', !!d.stamina.exhausted);
        const loadStr = d.loadTier ? ` · ${d.loadTier.toUpperCase()}` : '';
        HUD.spText.textContent = `SP ${d.stamina.sp}/${d.stamina.max}${loadStr}`;
      }

      HUD.zDot.className = `zone-dot ${d.surface.safe ? '' : (d.surface.zone === 'labyrinth' ? 'danger' : 'field')}`;
      HUD.zText.textContent = d.surface.zoneZh;
      HUD.surfText.textContent = `地表：${d.surface.surfaceZh} · μ=${(d.surface.effFriction || d.surface.friction).toFixed(2)} · ${d.weather.zh}`;
      const q = engine.disc?.story?.tracked();
      const qTxt = q ? `${q.title}${q.more ? `（另有 ${q.more} 項）` : ''}|${q.text} · ${q.where}` : '';
      if (HUD.quest.dataset.txt !== qTxt) {
        HUD.quest.dataset.txt = qTxt;
        HUD.quest.hidden = !q;
        const [head, body = ''] = qTxt.split('|');
        const strong = document.createElement('b');
        strong.textContent = head;
        HUD.quest.replaceChildren(strong, body);
      }

      HUD.tideBadge.textContent = (UI_COPY[lang].phases && UI_COPY[lang].phases[d.tidePhase.id]) || d.tidePhase.zh;
      HUD.tideBadge.style.color = d.tidePhase.color;
      HUD.tideBadge.style.borderColor = d.tidePhase.color;
      HUD.waterY.textContent = `${d.waterY.toFixed(1)} m`;
      HUD.hz.textContent = `${Math.round(d.pillarHz)} Hz`;
      HUD.surgeMin.textContent = d.tidePhase.id === 'low_tide'
        ? `${d.minToSurge} 分`
        : (d.tidePhase.id === 'rising_surge' ? '湧潮中!' : '高潮期');
      const showDial = st.hasDial || st.world_flags.flag_f015_resonance_pipes_calibrated;
      HUD.labWrap.hidden = !showDial || d.tidePhase.id !== 'low_tide';
      if (showDial) HUD.labMin.textContent = `${d.labMinToSurge} 分`;

      HUD.coords.textContent = `X ${Math.round(d.pos.x)} · Y ${d.pos.y.toFixed(1)}m · Z ${Math.round(d.pos.z)} · ${d.fps || 60} FPS`;
      HUD.filletCnt.textContent = `×${st.items['item-f015-smoked-fjord-fillet'] || 0}`;
      HUD.oilCnt.textContent = `×${st.items['item-f015-salt-bath-oil'] || 0}`;
      HUD.falchion.disabled = !st.hasFalchion;
      wepButtons.forEach((b) => b.classList.toggle('active', b.dataset.wep === st.weaponId));
      updateSkillClusterHud(d.skills);
      drawRadar(d);
    }
  }
  });
} catch (err) {
  engineInitError = err;
  console.error('[Floor015World] Engine init failed:', err);
  const heroBox = titleOverlay?.querySelector('.hero-box');
  if (heroBox) {
    const warn = document.createElement('div');
    warn.style.cssText = 'margin:0 auto 14px;max-width:640px;padding:10px 14px;border:1px solid #fb7185;background:rgba(153,27,45,0.42);color:#ffe4e6;font-size:12.5px;line-height:1.55;';
    warn.innerHTML = '⚠ 3D WebGL 畫面暫時無法建立（常見於剛從 Boss 廳返回時 GPU 資源尚未釋放）。請點擊下方 <strong>重新載入</strong> 恢復完整 3D 世界。';
    heroBox.prepend(warn);
  }
  const enterLbl = $('enter-world-label');
  if (enterLbl) enterLbl.textContent = '↻ 重新載入第 15 層 3D 世界';
}

// Robust touch device detection so virtual joystick never vanishes on hybrid/landscape mobile browsers
try {
  const hasTouch = window.matchMedia?.('(pointer: coarse), (hover: none)')?.matches || 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;
  document.body.classList.toggle('has-touch', !!hasTouch);
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') document.body.classList.add('has-touch');
  }, { passive: true });
} catch {}

function canWarpToLandmark(landmarkId) {
  return engine?.travel?.canGo(landmarkId) ?? false;
}

/* ============================================================================
 * PREFERENCE SYNC (SHARED AINCRAD-UI SETTINGS -> FLOOR 015 ENGINE & AUDIO)
 * ============================================================================ */
function syncPrefs({ applyQuality = true } = {}) {
  const still = !motion();
  document.body.classList.toggle('still', still);
  if (!engine) return;
  engine.setSkyComfort?.({ reduceFlicker: still ? true : 'auto' });
  engine._syncNearWeather?.();
  engine.setStill?.(still);
  if (radarWrap) radarWrap.hidden = !prefs.radar;
  if (prefs.radar && latestHud) drawRadar(latestHud);
  engine.audio.setMuted(prefs.muted);
  engine.audio.setLevels(prefs.effects / 100, prefs.ambient / 100);
  if (applyQuality) engine.setQualityPreference(prefs.quality, true);
}

/* ============================================================================
 * AINCRAD-UI MENU PANEL BUILDERS (6 MAIN TABS + SUBPAGES)
 * ============================================================================ */
function caption(title) {
  return `<div class="f15-label">${title}</div>`;
}
function row(action, name, sub = '', mark = 'next', selected = false, disabled = false) {
  return `<button type="button" class="row" data-action="${esc(action)}" ${selected ? 'aria-current="true"' : ''} ${disabled ? 'disabled' : ''}>
    <span>${name}${sub ? `<small>${sub}</small>` : ''}</span>${icon(mark)}</button>`;
}

function silhouette() {
  return `<svg class="figure" viewBox="0 0 160 214" aria-hidden="true">
    <g fill="none" stroke="currentColor" opacity=".28">
      <circle cx="80" cy="106" r="70"/><circle cx="80" cy="106" r="61" stroke-dasharray="2 5"/>
      <path d="M0 106h160M80 0v214M17 25l126 162M17 187 143 25"/></g>
    <g fill="currentColor">
      <path d="M68 23l4-9 9-3 10 6 1 10-4 12-8 4-9-6Z"/>
      <path d="M68 42l12 6 12-6 12 9-9 31-3 13H68l-3-13-9-31Z"/>
      <path d="M53 53l9 22-13 26-7 26-8 2-1-10 9-30ZM107 53l-9 22 13 26 7 26 8 2 1-10-9-30Z"/>
      <path d="M68 99h24l7 35 3 56 7 11H91l-11-78-11 78H51l7-11 3-56Z"/>
    </g>
    <g stroke="#ca8721" stroke-width="1.5" fill="white"><path d="M28 124h-14V98M96 64h42V46" fill="none"/>
    <circle cx="34" cy="124" r="5"/><circle cx="94" cy="64" r="5"/></g>
  </svg>`;
}

function renderProfile() {
  const st = engine.state;
  const surf = engine.currentSurface;
  const wep = WEAPONS[st.weaponId] || WEAPONS.hammer;
  const hpPct = Math.max(0, Math.min(100, (st.hp / st.hpMax) * 100));
  const expPct = Math.max(0, Math.min(100, (st.exp / st.expNext) * 100));
  const durPct = Math.max(0, Math.min(100, st.durability));
  const doneQuests = Object.values(st.quests).filter((q) => q.status === 'completed').length;
  const onFlags = Object.values(st.world_flags).filter(Boolean).length;
  const oilText = st.oilTimerMin > 0
    ? `鹽浴防鏽 ${Math.ceil(st.oilTimerMin / 60)}h`
    : (wep.antiRust ? '天然抗鹽氧化膜' : '未塗防鏽油（鹽霧易鏽）');

  return `<div class="character">
      <button type="button" data-action="storage" aria-label="檢視隨身裝備" class="figure-slot">${silhouette()}</button>
      <div class="char-stats">
        ${caption(`LV. ${st.lv}　·　${st.col.toLocaleString()} Col`)}
        <strong id="f15-player-name"></strong>
        <div class="char-title">${esc(st.title)}</div>
        <div class="meter"><b style="width:${hpPct.toFixed(1)}%"></b></div>
        <div class="meter-cap">HP　${Math.round(st.hp)} / ${st.hpMax}</div>
        <div class="meter xp"><b style="width:${expPct.toFixed(1)}%"></b></div>
        <div class="meter-cap">EXP　${Math.round(st.exp)} / ${st.expNext}</div>
        <div class="meter dur"><b style="width:${durPct.toFixed(1)}%"></b></div>
        <div class="meter-cap">耐久　${Math.round(st.durability)}%　·　${oilText}</div>
        <p class="char-zone">${surf.safe ? '圈內安全區' : '圈外危險區'}　·　${esc(surf.zoneZh)}（μ=${(surf.effFriction || surf.friction).toFixed(2)}）</p>
      </div>
    </div>
    ${row('storage', esc(wep.name), `目前武器 · ${wep.dmgLabel}`, 'storage')}
    ${row('skills', esc(wep.skillName), `劍技傷害 ${wep.skillDmg} · 破殼 ×${wep.shellBonus.toFixed(2)}`, 'skills')}
    ${row('journal', '任務與世界旗標', `已完成 ${doneQuests} / ${Object.keys(QUEST_CATALOG).length} 劇本 · ${onFlags} / ${Object.keys(st.world_flags).length} World Flags`, 'journal')}
    ${row('tools', `潮汐觀測 · ${esc(engine.tidePhase.zh)}`, `水位 ${engine.waterY.toFixed(1)}m · 鋼柱 ${Math.round(engine.pillarHz)} Hz · ${esc(WEATHERS[engine.weatherIdx].zh)}`, 'wave')}`;
}

function renderStorage() {
  const st = engine.state;
  const wepRows = Object.values(WEAPONS).map((w) => {
    const locked = w.id === 'falchion' && !st.hasFalchion;
    const current = st.weaponId === w.id;
    const plus = enhanceLevel(st.forge, w.id);
    const sub = locked
      ? '尚未持有 · 擊敗守層 Boss 克萊斯（LA 專屬獎勵）'
      : `${current ? '已裝備　' : ''}${w.dmgLabel} · 基礎 ${Math.round(w.baseDmg * enhanceMult(plus))}`;
    return row(`equip-${w.id}`, `${esc(w.name)}${plus ? ` +${plus}` : ''}`, sub, current ? 'check' : (locked ? 'seal' : 'next'), current, locked);
  }).join('');

  const itemRows = Object.values(ITEMS).map((it) => {
    let status = '';
    let action = `item-${it.id}`;
    let mark = 'next';
    let current = false;
    if (it.id === 'item-f015-hemp-cleat-boots') {
      current = st.hasBoots;
      status = st.hasBoots ? '已裝備 · 濕地防滑 ≥ 0.56' : '未持有 · 托比亞斯購買 / 洛緹支線';
      mark = st.hasBoots ? 'check' : 'next';
    } else if (it.id === 'item-f015-brine-mist-coat') {
      current = st.hasCoat;
      status = st.hasCoat ? '已裝備 · 水中移速僅 -6%' : '未持有 · 索爾特崖訂製 / 購買';
      mark = st.hasCoat ? 'check' : 'next';
    } else if (it.id === 'item-f015-tide-gauge-dial') {
      current = st.hasDial;
      status = st.hasDial ? '已裝備 · HUD 顯示海閘倒數' : '未持有 · 完成海因茨支線贈送';
      mark = st.hasDial ? 'check' : 'next';
    } else if (it.id === 'item-f015-tide-cleaver-falchion') {
      current = st.hasFalchion;
      status = st.hasFalchion ? '已持有 · 按 4 鍵或上方裝備' : '未持有 · Boss 克萊斯 LA 獎勵';
      mark = st.hasFalchion ? 'check' : 'seal';
    } else if (it.id === 'item-f015-smoked-fjord-fillet') {
      const cnt = st.items[it.id] || 0;
      status = `持有 ×${cnt} · ${cnt > 0 ? '點擊立刻食用 (+380 HP)' : '可向托比亞斯補給'}`;
      action = cnt > 0 ? 'use-fillet' : `item-${it.id}`;
    } else if (it.id === 'item-f015-salt-bath-oil') {
      const cnt = st.items[it.id] || 0;
      status = `持有 ×${cnt} · ${cnt > 0 ? '點擊立刻塗抹防鏽油' : '可向克勞斯或托比亞斯購買'}`;
      action = cnt > 0 ? 'use-oil' : `item-${it.id}`;
    }
    return row(action, `${esc(it.name)} <em class="f15-tag">${esc(it.rarity)}</em>`, status, mark, current);
  }).join('');

  const matsHtml = Object.entries(MATERIALS).map(([k, m]) => {
    const qty = st.materials[k] || 0;
    return `<span class="f15-chip${qty > 0 ? ' on' : ''}" title="${esc(m.desc)}">${esc(m.name)} ×${qty}</span>`;
  }).join('');

  return `${caption('武器切換　/　PURE PHYSICAL')}
    ${wepRows}
    ${caption('第 15 層 6 件專屬原創物產')}
    ${itemRows}
    ${caption('野外採集與怪物掉落素材')}
    <div class="f15-chip-grid">${matsHtml}</div>`;
}

function renderItemDetail() {
  const it = ITEMS[activeItemId];
  if (!it) return '<p>查無物產資料。</p>';
  const st = engine.state;
  let owned = '';
  if (it.id === 'item-f015-hemp-cleat-boots') owned = st.hasBoots ? '已裝備' : '未持有（東岸托比亞斯 1,450 Col 或洛緹和平誘遷贈送）';
  else if (it.id === 'item-f015-brine-mist-coat') owned = st.hasCoat ? '已裝備（HP 上限 +60）' : '未持有（東岸托比亞斯 4,800 Col 或 沼澤韌革×3 + 1,900 Col 訂製）';
  else if (it.id === 'item-f015-tide-gauge-dial') owned = st.hasDial ? '已裝備（已啟用海閘提早 9m15s 倒數）' : '未持有（完成海因茨支線《聽鐘的測潮人》贈送）';
  else if (it.id === 'item-f015-tide-cleaver-falchion') owned = st.hasFalchion ? '已持有（免疫鹽蝕 · 可於武器欄切換）' : '未持有（於 Boss 戰擊破斷潮重螯・克萊斯獲得 LA 獎勵）';
  else owned = `持有數量：×${st.items[it.id] || 0}`;

  return `<div class="f15-card">
      <div class="f15-card-head"><strong>${esc(it.name)}</strong><span class="f15-tag">${esc(it.rarity)}</span></div>
      <div class="f15-en">${esc(it.en)}</div>
      <p>${esc(it.desc)}</p>
      <div class="f15-meta-line">基準價：${it.basePrice.toLocaleString()} Col　·　狀態：${owned}</div>
    </div>
    ${it.id === 'item-f015-smoked-fjord-fillet' && (st.items[it.id] || 0) > 0 ? row('use-fillet', '立刻食用煙燻峽鹽魚排', '回復 380 HP 並附加驅寒穩息', 'check') : ''}
    ${it.id === 'item-f015-salt-bath-oil' && (st.items[it.id] || 0) > 0 ? row('use-oil', '立刻塗抹鹽浴回火防鏽油', '抵消第 15 層 1.20× 鹽霧腐蝕', 'check') : ''}
    ${row('warp-saltledge', '傳送至東岸索爾特崖（托比亞斯商隊）', canWarpToLandmark('saltledge') ? '補給物產、訂製防潮大衣與防滑縛鞋' : '🔒 須先親自抵達探索後解鎖傳送（S13 規則）', canWarpToLandmark('saltledge') ? 'map' : 'seal', false, !canWarpToLandmark('saltledge'))}
    ${row('warp-smithy', '傳送至鹽崖鍛造街（克勞斯工坊）', '修繕磨刃、購買防鏽油與 24h 鹽浴回火', 'map')}`;
}

function renderSkills() {
  const st = engine.state;
  const wep = WEAPONS[st.weaponId] || WEAPONS.hammer;
  const eq = st.equippedSkills || DEFAULT_EQUIPPED_SKILLS;
  const burstPct = Math.round(engine.burstEnergy || 0);

  const slotCards = ['dash', 'main', 'guard', 'burst'].map((slot) => {
    const def = SWORD_SKILL_MAP[eq[slot]];
    const [slotZh, keyTxt] = SLOT_META[slot];
    return `<div class="f15-slot-card" style="--sk-col:${def?.color || '#5ab8ff'}">
      <small>[${keyTxt}] ${slotZh}${slot === 'burst' ? ` · 爆氣 ${burstPct}%` : ''}</small>
      <strong>${esc(def ? def.name : '未裝備')}</strong>
    </div>`;
  }).join('');

  const swordSkillRows = SWORD_SKILLS.map((sk) => {
    const isEq = eq[sk.slot] === sk.id;
    const [slotZh, keyTxt] = SLOT_META[sk.slot];
    const hitInfo = sk.hits?.length
      ? `${sk.hits.length} 段 · 合計 ×${sk.hits.reduce((a, h) => a + h.mult, 0).toFixed(2)}`
      : `減傷 ${Math.round((1 - (sk.factor ?? 0.3)) * 100)}% · 彈反 ${sk.parryWindow}s`;
    return `<div class="f15-skill-row${isEq ? ' equipped' : ''}" style="--sk-col:${sk.color}">
      <div class="f15-skill-info">
        <strong>${esc(sk.name)} <em class="f15-tag">${slotZh} [${keyTxt}]</em></strong>
        <small>${esc(sk.desc)}（${hitInfo} · CD ${sk.cd}s）</small>
      </div>
      <div class="f15-skill-btns">
        <button type="button" class="f15-shop-btn buy" data-action="equipskill-${esc(sk.id)}" ${isEq ? 'disabled' : ''}>${isEq ? '使用中' : '裝備'}</button>
        ${exploring() ? `<button type="button" class="f15-shop-btn sell" data-action="demoskill-${esc(sk.id)}">示範</button>` : ''}
      </div>
    </div>`;
  }).join('');

  const skillRows = Object.values(WEAPONS).map((w) => {
    const locked = w.id === 'falchion' && !st.hasFalchion;
    const current = st.weaponId === w.id;
    const sub = locked
      ? `${w.name}（尚未解鎖） · 基礎 ${w.baseDmg}`
      : `${w.name} · 基礎 ${w.baseDmg} · 破殼 ×${w.shellBonus.toFixed(2)} · 冷卻 ${w.cooldown.toFixed(2)}s`;
    return row(`equip-${w.id}`, esc(w.skillName), sub, current ? 'check' : (locked ? 'seal' : 'skills'), current, locked);
  }).join('');

  return `${caption('目前裝備的四槽劍技（右下圓鈕與快捷鍵同步）')}
    <div class="f15-slot-grid">${slotCards}</div>
    ${exploring() ? row('warp-training_grounds', '傳送至「布萊恩港・劍技訓練場」', '3 座黃金甲冑訓練木人 · 安全圈內自由試招與連擊計傷', 'sword') : ''}
    ${caption('SAO 劍技庫（可自由裝備並點擊「示範」立即出招）')}
    ${swordSkillRows}
    ${caption(`目前武器：${esc(wep.name)} · 切換對應武器`)}
    ${skillRows}
    ${caption('即時補給與迴避快捷鍵')}
    ${row('use-fillet', '[F] 索爾特崖煙燻魚排', `剩餘 ×${st.items['item-f015-smoked-fjord-fillet'] || 0} · 回復 380 HP`, 'next', false, (st.items['item-f015-smoked-fjord-fillet'] || 0) <= 0)}
    ${row('use-oil', '[G] 鹽浴回火防鏽油', `剩餘 ×${st.items['item-f015-salt-bath-oil'] || 0} · 保護武器免受鹽蝕`, 'next', false, (st.items['item-f015-salt-bath-oil'] || 0) <= 0)}`;
}

function renderJournal() {
  const st = engine.state;
  const order = { active: 0, available: 1, completed: 2 };
  const questKeys = Object.keys(QUEST_CATALOG).filter((qk) => st.quests[qk]).sort((a, b) => order[st.quests[a].status] - order[st.quests[b].status]);
  const questHtml = questKeys.map((qk) => {
    const meta = QUEST_CATALOG[qk];
    const qs = st.quests[qk];
    const outer = engine.disc?.story?.note(qk);
    const badgeCls = qs.status === 'completed' ? 'done' : (qs.status === 'active' ? 'active' : '');
    const badgeTxt = qs.status === 'completed' ? '已完成' : (qs.status === 'active' ? '進行中' : '可接取');
    let extraNote = '';
    if (outer) {
      extraNote = `<div class="f15-progress">${esc(outer.text)}</div>${outer.warp && exploring() ? row(`warp-disc_${outer.warp}`, `前往${esc(outer.name)}`, '快速傳送', 'map') : ''}`;
    } else if (qk === 'bell_listener' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">目前水位管進度：${qs.pipes.filter(Boolean).length} / 3</div>`;
    } else if (qk === 'salt_convoy' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">選擇路線：${qs.choice === 'A' ? `分支 A 底谷搶運（擊破甲獸 ${qs.canyonKills || 0}/3）` : '分支 B 重絞主鋼索（需精鋼×2＋韌革×2）'}</div>`;
    } else if (qk === 'tide_niche_keeper' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">南龕 ${qs.southInspected ? '✓' : '·'} ｜ 北龕繩索 ${qs.northRopeFound ? '✓' : '·'} ｜ 中央龕 ${qs.centralResolved ? '✓' : '·'}</div>`;
    } else if (qk === 'bazaar_delivery' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">${qs.delivered ? '已送達東岸托比亞斯 · 請返回西崖海風市集回報費利克斯' : '請攜帶急件鹽箱前往東岸索爾特崖對話托比亞斯'}</div>`;
    } else if (qk === 'windmill_sync' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">風車轉速校準：${qs.synced ? '已完成' : '前往東台風車鹽田鎮（X 218, Z 4）操作時機條機關'}</div>`;
    } else if (qk === 'ruin_valves' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">北西古閘燈陣：${qs.solved ? '已洩壓' : '前往北西古閘遺跡（X -115, Z -204）破解 3×3 燈陣'}</div>`;
    } else if (qk === 'smuggler_vault' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">走私鹽庫鐵箱：${qs.opened ? '已解鎖' : '前往礁灣漁村碼頭（X -208, Z 162）破解 1A2B 暗號'}</div>`;
    } else if (qk === 'twin_beacon' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">雙岬燈塔潮鐘：${qs.chimed ? '已和聲' : '前往南東岬角大燈塔（X 221, Z 208）敲響 4 音順序鐘'}</div>`;
    }
    return `<div class="f15-card">
      <div class="f15-card-head">
        <div><span class="f15-badge ${badgeCls}">${badgeTxt}</span><span class="f15-tag">${esc(meta.type)}</span></div>
        <small>${esc(meta.giver)}</small>
      </div>
      <h3>${esc(meta.title)}</h3>
      <p>${esc(meta.summary)}</p>
      ${extraNote}
      <ul class="f15-obj">${meta.objectives.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>
    </div>`;
  }).join('');

  const flagsHtml = Object.entries(st.world_flags).map(([k, v]) =>
    `<span class="f15-chip${v ? ' on' : ''}">${v ? '✓' : '·'} ${esc(k)}</span>`
  ).join('');
  const qlEntries = engine.questLog?.entries?.() || [];
  const qlSummary = qlEntries.length
    ? `<div class="f15-chip-grid">${qlEntries.map((e) =>
        `<span class="f15-chip${e.state === 'done' ? ' on' : ''}">${esc(e.id)} · ${esc(e.state)}</span>`
      ).join('')}</div>`
    : '';
  const lsGatherLv = engine.lifeSkills?.proficiency?.level?.('gather') ?? 1;
  const lsBrewLv = engine.lifeSkills?.proficiency?.level?.('brew') ?? 1;
  const lsForgeLv = engine.lifeSkills?.proficiency?.level?.('forge') ?? 1;

  return `${caption('共用任務日誌同步（S15 · 跨分頁安全防重複領獎）')}
    ${qlSummary}
    ${caption(`生活技能熟練度（S17）· 採集 Lv.${lsGatherLv} / 調製 Lv.${lsBrewLv} / 鍛造 Lv.${lsForgeLv}`)}
    ${caption(`第 15 層 ${Object.keys(QUEST_CATALOG).length} 條核心、共創與外環探索劇本`)}
    ${questHtml}
    ${caption(devMode ? 'WORLD FLAGS（開發模式 · 僅分頁暫存 / Tab only）' : 'WORLD FLAGS（已存入艾恩葛朗特共用存檔）')}
    <div class="f15-chip-grid">${flagsHtml}</div>
    ${caption('延伸查閱')}
    ${row('rumors', '潮痕亭酒館異聞錄', '布萊恩港流傳的三則真假秘聞與伏筆', 'rumor')}
    ${row('help', '操作手冊', '移動、戰鬥、潮汐與選單快捷鍵', 'help')}`;
}

/** Roads + POIs as SVG for a given projection; `s` scales symbols. */
function mapLayersSvg(mapX, mapY, s, flooded) {
  const P = (x, z) => `${mapX(x).toFixed(1)},${mapY(z).toFixed(1)}`;
  const poly = (pts) => pts.map(([x, z]) => P(x, z)).join(' ');
  const n = (v) => v.toFixed(1);
  const gorge = `<polygon points="${poly(MAP_SHORE.gorge)}" fill="${flooded ? '#1c7f93' : '#7d705c'}" stroke="#e8edf0" stroke-opacity=".55" stroke-width="${n(0.7 * s)}"/>
    ${flooded ? '' : `<polygon points="${poly(MAP_SHORE.channel)}" fill="#2a98a3"/>`}`;
  const roads = MAP_ROADS.map(({ kind, pts }) => {
    const [stroke, width, dash] = ROAD_STYLE[kind];
    const op = kind === 'causeway' && flooded ? 0.35 : 0.92;
    return `<polyline points="${poly(pts)}" fill="none" stroke="${stroke}" stroke-opacity="${op}" stroke-width="${n(width * s)}"${dash ? ` stroke-dasharray="${dash.map((d) => n(d * s)).join(' ')}"` : ''} stroke-linejoin="round" stroke-linecap="${dash ? 'butt' : 'round'}"/>`;
  }).join('');
  const dot = (p, r, fill, extra = '') => `<circle cx="${n(mapX(p.x))}" cy="${n(mapY(p.z))}" r="${n(r * s)}" fill="${fill}"${extra}><title>${esc(p.name || p.label || p.title || '')}</title></circle>`;
  const nodes = MAP_POIS.nodes.filter((p) => !(p.lowTideOnly && flooded))
    .map((p) => dot(p, 1.6, p.lowTideOnly ? '#fb923c' : '#7dd3fc', ' stroke="#0c1824" stroke-width=".4"')).join('');
  const stories = MAP_POIS.stories.map((p) => dot(p, 2.1, '#c4b5fd', ' stroke="#1e1b4b" stroke-width=".6"')).join('');
  const facilities = MAP_POIS.facilities.map((p) => dot(p, 1.9, '#5eead4', ' stroke="#0c2a28" stroke-width=".5"')).join('');
  const chests = MAP_POIS.chests.map((ch) => {
    const done = engine.state?.openedChests?.[ch.id];
    return `<rect x="${n(mapX(ch.x) - 2.1 * s)}" y="${n(mapY(ch.z) - 2.1 * s)}" width="${n(4.2 * s)}" height="${n(4.2 * s)}" fill="${done ? '#64748b' : '#fde047'}" stroke="#1e293b" stroke-width=".6"><title>${esc(ch.name)}</title></rect>`;
  }).join('');
  const shrines = MAP_POIS.shrines.map((sh) => {
    const sx = mapX(sh.x), sy = mapY(sh.z), a = 3.1 * s, b = 2.7 * s;
    return `<path d="M${n(sx)} ${n(sy - a)} ${n(sx + b)} ${n(sy)} ${n(sx)} ${n(sy + a)} ${n(sx - b)} ${n(sy)}Z" fill="#fbbf24" stroke="#451a03" stroke-width=".65"/>`;
  }).join('');
  return { gorge, roads, pois: nodes + stories + facilities + shrines + chests };
}

const mapLabel = (x, y, text, size = 7.2, anchor = 'middle') =>
  `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" style="font-size:${size}px;font-weight:700;fill:#f8fafc;paint-order:stroke;stroke:#0c1824;stroke-width:2.3px;stroke-linejoin:round">${esc(text)}</text>`;
const mapPlayer = (px, py) => `<g transform="translate(${px.toFixed(1)} ${py.toFixed(1)})">
      <path d="M0-7 5.6 0 0 7-5.6 0Z" fill="#ffb536" stroke="#fff6d6" stroke-width="1.3"/>
      <circle r="1.8" fill="#5e3e15"/>
    </g>`;

/** Enlarged chart of the gorge itself (X ±125 m, Z -190..+130 m), where most roads and POIs sit. */
function gorgeChartSvg() {
  const flooded = engine.waterY > 2.2;
  const k = 1.4, W = 360, H = 448;
  const mapX = (x) => 180 + x * k;
  const mapY = (z) => 266 + z * k;
  const L = mapLayersSvg(mapX, mapY, 1.55, flooded);
  const pos = engine.playerPos;
  const inside = Math.abs(pos.x) < 125 && pos.z > -188 && pos.z < 128;
  const names = [
    ['布萊恩港', -94, 2], ['鍛造街', -98, -30], ['潮鐘樓', -88, 24], ['西渡口', -66, 9], ['東渡口', 66, 14],
    ['索爾特崖採鹽村', 88, -6], ['高架木橋', 61, -72], ['錨石站', 58, -124], ['海門要塞', 0, -124],
    ['沉潮海閘塔', 0, -170], ['鋼柱潮穴', 0, 82], ['淬火窖', -50, 50], ['鹽沼', -100, 92],
    ['西崖棧道', -62, -58], ['東崖棧道', 62, 24], ['低潮堤道', -4, 26]
  ].map(([t, x, z]) => mapLabel(mapX(x), mapY(z), t, 8.4)).join('');
  return `<svg class="fjord-chart fjord-chart-gorge" viewBox="0 0 ${W} ${H + 40}" role="img" aria-label="峽灣核心區道路與據點詳圖">
    <defs><clipPath id="f15-gorge-clip"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath></defs>
    <g clip-path="url(#f15-gorge-clip)">
      <rect width="${W}" height="${H}" fill="#3a4f45"/>
      ${L.gorge}
      <ellipse cx="${mapX(-96)}" cy="${mapY(102)}" rx="44" ry="32" fill="#2c7a72" opacity=".5"/>
      ${L.roads}
      <rect x="${mapX(-42)}" y="${mapY(-121.2)}" width="${74 * k}" height="${6.4 * k}" fill="#a8a294" stroke="#2b2f33" stroke-width=".8"/>
      <rect x="${mapX(-15.1)}" y="${mapY(-122.5)}" width="${8.2 * k}" height="${9 * k}" fill="#c4beae" stroke="#2b2f33" stroke-width=".8"/>
      <rect x="${mapX(5.5)}" y="${mapY(-122.5)}" width="${8.2 * k}" height="${9 * k}" fill="#c4beae" stroke="#2b2f33" stroke-width=".8"/>
      ${L.pois}
      ${names}
      ${inside ? mapPlayer(mapX(pos.x), mapY(pos.z)) : ''}
      ${mapLabel(W - 12, 16, 'N ↑', 9, 'end')}
      <path d="M14 ${H - 14} h${50 * k}" stroke="#f8fafc" stroke-width="1.6"/>
      ${mapLabel(14 + 25 * k, H - 19, '50 m', 8)}
    </g>
    <rect x="0" y="${H}" width="${W}" height="40" fill="#0d1722"/>
    ${[['street', '街道'], ['track', '黃土車道'], ['stairs', '石階'], ['causeway', '低潮堤道'], ['deck', '木棧道'], ['cable', '懸索']].map(([kind, t], i) => {
      const [c, w, d] = ROAD_STYLE[kind];
      return `<path d="M${10 + i * 58} ${H + 12} h13" stroke="${c}" stroke-width="${w * 1.5}"${d ? ` stroke-dasharray="${d.join(' ')}"` : ''}/><text x="${26 + i * 58}" y="${H + 15}" style="font-size:7.6px;fill:#e2e8f0">${t}</text>`;
    }).join('')}
    ${[['#fbbf24', '石龕'], ['#fde047', '寶箱'], ['#7dd3fc', '採集點'], ['#fb923c', '沉鐵（退潮）'], ['#c4b5fd', '遺跡故事'], ['#5eead4', '設施']].map(([c, t], i) =>
      `<circle cx="${16 + i * 58}" cy="${H + 28}" r="3" fill="${c}"/><text x="${22 + i * 58}" y="${H + 31}" style="font-size:7.6px;fill:#e2e8f0">${t}</text>`).join('')}
  </svg>`;
}

const mapContext = () => ({ disc: engine.disc, landmarks: LANDMARKS, canWarp: canWarpToLandmark, pos: engine.playerPos, yaw: engine.playerYaw, waterY: engine.waterY });

function renderMap() {
  const curZone = engine.currentSurface.zone;
  const disc = engine.disc?.ready ? engine.disc : null;
  const discRows = disc ? Object.entries(discGroups(disc)).map(([title, list]) => `${caption(title)}<div class="f15-route">${list.map((p) => row(`warp-disc_${p.id}`, esc(p.name), `海拔 ${p.elev} m · ${p.safe ? '安全圈' : '圈外'} · ${esc(p.note)}`, 'next', p.zone === curZone)).join('')}</div>`).join('') : '';
  const rows = Object.values(LANDMARKS).filter((lm) => !lm.disc).map((lm) => {
    const level = engine.exploration?.levelForLocal?.(lm.zone) || (lm.safe ? 'visited' : 'hidden');
    const canTravel = lm.zone === 'brinehold' || (engine.exploration?.canTravelToLocal?.(lm.zone) ?? true);
    const expBadge = level === 'visited' ? '已到訪' : (level === 'charted' ? '已購圖・未到訪' : '未探索');
    const tag = `${lm.safe ? `+${lm.elev}m 安全` : `+${lm.elev}m 圈外`} · ${expBadge}`;
    return row(`warp-${lm.id}`, esc(lm.name), `${tag} · ${esc(lm.note)}`, canTravel ? 'next' : 'seal', lm.zone === curZone, !canTravel);
  }).join('');

  return `${caption('第 15 層全圖（直徑 8.6 公里）')}
    ${discMapHtml(mapContext())}
    ${caption('峽灣核心區詳圖（道路、棧道與全部據點）')}
    ${gorgeChartSvg()}
    ${row('boss', '沉潮海閘塔頂層 · 斷潮重螯・克萊斯', '直接進入守層 Boss 決戰廳（保留目前存檔與裝備）', 'sword')}
    ${caption(`核心峽谷 ${Object.values(LANDMARKS).filter((lm) => !lm.disc).length} 大地標快速傳送（S13 探索資格：僅限親自到訪區域）`)}
    <div class="f15-route">${rows}</div>
    ${discRows}
    <p class="f15-footnote">目前座標 X ${Math.round(engine.playerPos.x)}　Y ${engine.playerPos.y.toFixed(1)}m　Z ${Math.round(engine.playerPos.z)}　·　水位 ${engine.waterY.toFixed(1)}m</p>`;
}

function renderTools() {
  const perf = window.__floor015Stats || {};
  const w = WEATHERS[engine.weatherIdx];
  const curTide = engine.tidePhase.id;
  const tidePresets = [
    ['lowest', '最低潮 (0.2m)', '開淬火室'],
    ['warn20', '急漲前 20m', '雙響促鐘'],
    ['surge', '怒潮白浪牆', '湧潮警戒'],
    ['high', '滿潮 (18m)', '吊籠限定']
  ];
  const speeds = [
    [0, '暫停'], [1, '1× 即時'], [30, '30× 預設'], [60, '60× 探索'], [300, '300× 觀潮']
  ];
  const moods = [
    ['afternoon', '北歐晴日'], ['dawn', '晨曦薄霧'], ['dusk', '黃昏金雲'], ['warning', '紅蓮警戒']
  ];
  const qualModes = [
    ['cinema', '電影 4×AO'], ['balanced', '平衡 60fps'], ['fast', '極速省電']
  ];

  return `<div class="f15-telemetry">
      <div><small>潮汐狀態</small><strong>${esc(engine.tidePhase.zh)}</strong></div>
      <div><small>即時水位</small><strong>${engine.waterY.toFixed(1)} m</strong></div>
      <div><small>鋼柱共鳴</small><strong>${Math.round(engine.pillarHz)} Hz</strong></div>
      <div><small>效能監測</small><strong>${perf.fps || 60} FPS · ${perf.mainDrawCalls || 0} DC</strong></div>
    </div>
    ${caption('TIDE // 快速切換潮位（0m ↔ 18m 雙態地貌）')}
    <div class="seg-grid">${tidePresets.map(([id, label, sub]) =>
      `<button type="button" data-action="tide-${id}" aria-pressed="${(id === 'lowest' && curTide === 'low_tide' && engine.waterY < 1.0) || (id === 'surge' && curTide === 'rising_surge') || (id === 'high' && curTide === 'high_tide')}">${label}<small>${sub}</small></button>`
    ).join('')}</div>
    ${caption('TIME SCALE // 潮汐流速')}
    <div class="seg-grid">${speeds.map(([spd, label]) =>
      `<button type="button" data-action="speed-${spd}" aria-pressed="${engine.timeScale === spd}">${label}</button>`
    ).join('')}</div>
    ${caption(`WEATHER // 峽灣天氣（目前風速 ${w.wind.toFixed(1)} m/s）`)}
    <div class="seg-grid">${WEATHERS.map((wt, idx) =>
      `<button type="button" data-action="weather-${idx}" aria-pressed="${engine.weatherIdx === idx}">${esc(wt.zh)}</button>`
    ).join('')}</div>
    ${caption('LIGHTING // 電影光影調色')}
    <div class="seg-grid">${moods.map(([id, label]) =>
      `<button type="button" data-action="mood-${id}" aria-pressed="${engine.lightingMood === id}">${label}</button>`
    ).join('')}</div>
    ${caption('RENDERER // 進階畫質模式')}
    <div class="seg-grid cols-3">${qualModes.map(([id, label]) =>
      `<button type="button" data-action="rawqual-${id}" aria-pressed="${engine.qualityMode === id}">${label}</button>`
    ).join('')}</div>
    ${caption('快捷工具')}
    ${exploring() ? row('toggle-pov', engine.camMode === 'first' ? '切換為第三人稱冒險視角 (3P)' : '切換為第一人稱沉浸視角 (1P)', '快捷鍵 C · 第一／第三人稱即時切換', 'npc') : ''}
    ${exploring() ? row('toggle-cam', engine.camMode === 'orbit' ? '返回冒險視角' : '切換全圖俯瞰軌道視角', '快捷鍵 V · 俯瞰直徑 8.6 公里的圓盤', 'eye') : ''}
    ${row('sky-realtime', '同步全塔即時塔鐘 (JST)', 'S04 共用天空 · 對齊真實日月星表與日月蝕', 'globe')}
    ${row('sky-nv-toggle', '切換天空夜視（浦金野效應）', 'S04 顯示舒適度設定', 'eye')}
    ${row('edit-hud', '調整觸控按鍵配置', '拖曳、縮放與透明度（跨層共用版面）', 'settings')}
    ${row('toggle-lang', lang === 'en' ? '切換介面語言：繁體中文' : 'Switch HUD Language: English', '雙語即時切換', 'globe')}
    ${row('boss', '守層挑戰 · 斷潮重螯・克萊斯', '直接前往沉潮海閘塔頂層 Boss 決戰廳', 'sword')}`;
}

function renderRumors() {
  return `<p class="f15-intro">已享用熱薑鹽湯休息回滿 HP！這裡流傳著布萊恩港的三則真假秘聞：</p>` +
    TAVERN_RUMORS.map((r) => `
      <div class="f15-card">
        <div class="f15-card-head"><strong>${esc(r.title)}</strong><small>${esc(r.source)}</small></div>
        <p>${esc(r.body)}</p>
        <div class="f15-hint">${esc(r.hint)}</div>
      </div>`).join('');
}

function renderHelp() {
  return `<h3>移動與視角</h3>
    <p>WASD 移動，Shift 奔跑，空白鍵跳躍與閃避，E 與 NPC／機關互動。左鍵拖曳轉動視角，第三人稱滾輪縮放；按 C 即時切換第一人稱（1P）與第三人稱（3P），按 V 切換全圖俯瞰軌道視角。</p>
    <h3>戰鬥與劍技</h3>
    <p>滑鼠左鍵或 J 揮擊，右鍵或 R 施展武器專屬劍技；數字鍵 1–4 切換戰錘、直劍、細劍與碎潮曲刃；F 食用煙燻魚排回血，G 塗抹鹽浴防鏽油抵消鹽蝕。</p>
    <h3>潮汐與生存機制</h3>
    <p>低潮期（0.2m）開放白殼鹽灘、鋼柱潮穴與隱藏沉鐵淬火室；鋼柱共鳴由 68 Hz 升至 132 Hz 即將湧潮，請立刻登上 +20m 避潮石龕或搭乘高空懸索吊籠。</p>
    <h3>系統選單快捷鍵</h3>
    <p>M 開啟或關閉主選單，I 檢視裝備與物產，K 開啟劍技欄，L 查看任務日誌，Esc 返回上一頁或關閉視窗。在「設定」開啟觀測模式即可使用「觀測工具」自由模擬潮位與天氣。</p>
    <h3>觸控操作</h3>
    <p>觸控裝置自動顯示左下虛擬搖桿與右下攻擊／劍技／跳躍／互動鈕；點按右上主選單圓鈕或上方潮汐列皆可開啟系統視窗。</p>`;
}

const IS_SHOP_MATERIAL = new Set([
  'salted_crab_bait', 'weathered_steel_ore', 'salt_shell_shard',
  'fen_leather', 'osprey_tendon', 'sluice_gear_core', 'fjord_fish'
]);
const SHOP_ITEM_LABELS = {
  'item-f015-smoked-fjord-fillet': '煙燻峽鹽魚排',
  'item-f015-salt-bath-oil': '鹽浴防鏽油',
  'item-f015-hemp-cleat-boots': '粗麻防滑縛鞋',
  'item-f015-brine-mist-coat': '礁霧防潮大衣',
  'item-f015-tide-gauge-dial': '潮汐刻度尺',
  salted_crab_bait: '鹽漬魚餌筐',
  weathered_steel_ore: '風蝕精鋼碎塊',
  salt_shell_shard: '結晶鹽甲片',
  fen_leather: '沼澤韌革',
  osprey_tendon: '高韌腱索',
  sluice_gear_core: '青銅齒輪軸芯',
  fjord_fish: '峽灣鮮魚'
};
function _newTxId() {
  return (globalThis.crypto?.randomUUID?.() || `tx-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
}
function _ownedCount(id) {
  const st = engine.state;
  return IS_SHOP_MATERIAL.has(id) ? (st.materials?.[id] || 0) : (st.items?.[id] || 0);
}
function renderShopSection(shopId) {
  const shop = engine.shops?.[shopId];
  if (!shop?.meta) return '';
  const st = engine.state;
  const rows = shop.meta.shelfIds.map((itemId) => {
    const q = shop.quote(itemId);
    const label = SHOP_ITEM_LABELS[itemId] || ITEMS[itemId]?.name || MATERIALS[itemId]?.name || itemId;
    const stockStr = Number.isFinite(q.stock) ? `庫存 ${q.stock}` : '無限';
    const owned = _ownedCount(itemId);
    const canBuy = q.buy !== null && !q.buyReason && st.col >= q.buy;
    const canSell = q.sell !== null && !q.sellReason && owned > 0;
    const buyLabel = q.buy !== null ? `買 ${q.buy} Col` : '售罄';
    const sellLabel = q.sell !== null ? `賣 ${q.sell} Col` : '不收';
    return `<div class="f15-shop-row">
      <div class="f15-shop-info"><strong>${esc(label)}</strong><small>${stockStr} · 持有 ×${owned}</small></div>
      <div class="f15-shop-btns">
        <button type="button" class="f15-shop-btn buy" data-action="${esc(`shopbuy-${shopId}::${itemId}`)}" ${canBuy ? '' : 'disabled'}>${buyLabel}</button>
        <button type="button" class="f15-shop-btn sell" data-action="${esc(`shopsell-${shopId}::${itemId}`)}" ${canSell ? '' : 'disabled'}>${sellLabel}</button>
      </div>
    </div>`;
  }).join('');
  return `${caption(`S19 共用商店 · ${esc(shop.meta.name)}（持有 ${st.col.toLocaleString()} Col）`)}
    <div class="f15-shop-grid">${rows}</div>`;
}

let puzzleDialog = null;
let activePuzzlePanel = null;
/** Klaus's anvil (S20): hand the weapon over, or work it yourself for a better chance (S24). */
function addEnhanceActs(addAct) {
  const st = engine.state, wep = WEAPONS[st.weaponId], next = engine.smithy.next(wep.id), level = enhanceLevel(st.forge, wep.id);
  const pct = (v) => `${Math.round(Math.min(1, v) * 100)}%`;
  if (!next) { addAct(`《${wep.name}》已達強化上限 +${MAX_ENHANCE}`, `傷害 +${Math.round((enhanceMult(level) - 1) * 100)}%`, () => {}); return; }
  const cost = [...Object.entries(next.inputs).map(([k, n]) => `${MATERIALS[k].name}×${n}（持有 ${st.materials[k] || 0}）`), `${next.fee} Col`].join('、');
  const strike = (quality) => {
    const res = engine.smithy.enhance(wep.id, { quality, opId: _newTxId() });
    if (!res.ok) return addToast('材料或柯爾不足，克勞斯把武器還給了你。', 'warn');
    engine.audio.playHit(true);
    if (res.success) { engine.celebrate(); addToast(`🔥 強化成功！《${wep.name}》升至 +${res.level}，傷害共提升 ${Math.round((enhanceMult(res.level) - 1) * 100)}%。`, 'good'); }
    else addToast(`火候差了一點，《${wep.name}》維持 +${res.level}，沒有受損。`, 'warn');
  };
  const short = () => addToast('材料或柯爾不足！', 'warn');
  addAct(`強化《${wep.name}》+${level} → +${next.to}（成功率 ${pct(next.rate)}）`, `交給克勞斯 · ${cost} · 失敗不降級`, () => (next.ready ? strike() : short()), next.ready);
  if (next.rate >= 1) return;
  addAct(`親手鍛打《${wep.name}》（成功率最高 ${pct(next.rate + HAND_BONUS.perfect)}）`, `依鍛打品質加成 · ${cost}`, () => {
    if (!next.ready) return short();
    closeWindow();
    crafts.play('anvil').then((r) => {
      if (!r) return;
      if (r.status === 'fail') { addToast('鐵坯冷裂了，這次沒有動到武器與材料。', 'warn'); return; }
      strike(r.quality);
      persistState(engine.state);
      engine._emitHud();
    });
    return 'closed';
  });
}

/** The smokehouse (S17 recipe, S24 cooking): one fresh fish becomes one to three fillets. */
function addSmokeAct(addAct) {
  const st = engine.state, fish = st.materials.fjord_fish || 0;
  addAct('借用煙燻屋，燻製魚排（峽灣鮮魚 ×1）', `持有鮮魚 ×${fish} · 火候越好，魚排越多`, () => {
    if (fish < 1) return addToast('需要「峽灣鮮魚」。到鯡魚灣的岸邊垂釣就能取得。', 'warn');
    closeWindow();
    crafts.play('smoke').then((r) => {
      const n = yieldOf(r);
      if (!n) { if (r) addToast('火候失控，還好及時把魚搶了下來，鮮魚沒有損失。', 'warn'); return; }
      const inv = engine.lifeSkills.inventory;
      inv.add('fjord_fish', 1);
      if (!engine.lifeSkills.recipes.craft('smoke_fillet')?.ok) return;
      st.materials.fjord_fish = Math.max(0, (st.materials.fjord_fish || 0) - 1);
      st.items['item-f015-smoked-fjord-fillet'] = (st.items['item-f015-smoked-fjord-fillet'] || 0) + n;
      st.lifeSkills = engine.lifeSkills.toJSON();
      addToast(`🐟 燻製完成，獲得《煙燻峽鹽魚排 ×${n}》。`, 'good');
      persistState(st);
      engine._emitHud();
    });
    return 'closed';
  });
}

const crafts = createCraftDialog({
  lock: () => lockEngine(),
  sound: () => ({ volume: prefs.effects / 100, muted: prefs.muted }),
  still: () => !motion()
});
function ensurePuzzleDialog() {
  if (puzzleDialog) return puzzleDialog;
  const d = document.createElement('dialog');
  d.id = 'f15-puzzle-dialog';
  d.setAttribute('aria-labelledby', 'f15-puzzle-title');
  d.innerHTML = `<div class="f15-puzzle-shell">
    <div class="f15-puzzle-head">
      <div><small>AINCRAD PUZZLE SYSTEM</small><h2 id="f15-puzzle-title"></h2></div>
      <button type="button" class="f15-puzzle-close" id="f15-puzzle-close" aria-label="關閉解謎">✕</button>
    </div>
    <div id="f15-puzzle-mount"></div>
    <p class="f15-puzzle-tip">點擊「?」取得提示 · 點擊「»」略過機關</p>
  </div>`;
  document.body.appendChild(d);
  const cleanup = () => {
    activePuzzlePanel?.destroy?.();
    activePuzzlePanel = null;
    lockEngine();
  };
  d.addEventListener('close', cleanup);
  d.addEventListener('cancel', (e) => { e.preventDefault(); d.close(); });
  d.querySelector('#f15-puzzle-close').addEventListener('click', () => d.close());
  puzzleDialog = d;
  return d;
}

function openPuzzleModal({ kind, title, onSolved } = {}) {
  const d = ensurePuzzleDialog();
  const titleEl = d.querySelector('#f15-puzzle-title');
  const mount = d.querySelector('#f15-puzzle-mount');
  if (titleEl) titleEl.textContent = title || '機關解謎';
  activePuzzlePanel?.destroy?.();
  mount.textContent = '';
  const game = createFloor15Puzzle(kind);
  let finished = false;
  activePuzzlePanel = mountPuzzlePanel(mount, game, {
    labels: { ok: '確認', stop: '停止', hint: '提示 ?', skip: '略過 »' },
    onDone: (res) => {
      if (finished) return;
      if (res?.status === 'solved' || res?.status === 'skipped') {
        finished = true;
        onSolved?.(res);
        setTimeout(() => { if (d.open) d.close(); }, res.status === 'solved' ? 520 : 120);
      } else if (res?.status === 'failed') {
        addToast('⚠ 機關校準失敗，再試一次吧！', 'warn');
        setTimeout(() => { if (d.open) d.close(); }, 650);
      }
    }
  });
  if (!d.open) d.showModal();
  lockEngine();
  engine.audio.playUiPing(820);
}

/** Core cast first, then the residents of the outer disc. */
function npcDef(id) {
  return NPC_DEFS.find((n) => n.id === id) || engine?.disc?.story?.def(id) || null;
}

function renderNpc() {
  npcHandlers = [];
  const def = npcDef(activeNpcId);
  if (!def) return '<p>找不到對應的 NPC。</p>';
  const st = engine.state;
  const f = st.world_flags;
  const actions = [];
  const addAct = (label, sub, fn, primary = false) => {
    const idx = npcHandlers.length;
    npcHandlers.push(fn);
    actions.push(row(`npcact-${idx}`, label, sub, primary ? 'check' : 'next', primary));
  };

  if (def.q) {
    engine.disc.story.actions(activeNpcId, { addAct, close: closeWindow });
  } else if (activeNpcId === 'heinz') {
    const q = st.quests.bell_listener;
    const planted = q.pipes.filter(Boolean).length;
    if (q.status === 'available') {
      addAct('接取支線《聽鐘的測潮人》', '領取三根青銅共鳴水位管', () => {
        q.status = 'active';
        engine.questLog?.accept?.(15, 'bell_listener');
        engine.audio.playTuningFork(132, false);
        addToast('📜 已接取《聽鐘的測潮人》！低潮時前往底谷 3 處藍色標記點按 [E] 打入青銅水位管。', 'good');
      }, true);
    } else if (q.status === 'active' && planted >= 3) {
      addAct('回報 3 根水位管數據', '領取《校準懷錶型潮汐刻度尺》＋ 1,800 Col', async () => {
        await engine.questLog?.accept?.(15, 'bell_listener');
        await engine.questLog?.advance?.(15, 'bell_listener', 'accept');
        await engine.questLog?.advance?.(15, 'bell_listener', 'plant-pipes');
        await engine.questLog?.advance?.(15, 'bell_listener', 'report');
        const reward = await engine.questLog?.claim?.(15, 'bell_listener');
        if (!reward && q.status === 'completed') return;
        q.status = 'completed';
        f.flag_f015_resonance_pipes_calibrated = true;
        st.hasDial = true;
        st.col += 1800;
        engine.celebrate();
        addToast('🧭 任務完成！獲得《校準懷錶型潮汐刻度尺》與 1,800 Col，HUD 已解鎖迷宮提前 9m15s 精準倒數！', 'good');
      }, true);
    }
    const chartMapPrice = 120;
    addAct(`購買峽灣探勘海圖（${chartMapPrice} Col）`, 'S13 解鎖鹽灘／斷崖／鹽沼地圖資訊（未到訪前不可傳送）', () => {
      if (st.col < chartMapPrice) return addToast('柯爾不足！', 'warn');
      if (engine.exploration?.chartFjord?.()) {
        st.col -= chartMapPrice;
        addToast('🗺️ 已購得峽灣海圖！地圖已顯示鄰近區域（快捷傳送仍需親自抵達後解鎖）。', 'good');
      } else {
        addToast('⚠️ 地圖紀錄暫時無法保存，本次不收費。', 'warn');
      }
    });
    const chartPrice = f.flag_f015_north_niche_prioritized ? 27 : 30;
    addAct(`購買當日手抄潮汐表（${chartPrice} Col）`, '即時讀取水位、鋼柱頻率與淬火室露口條件', () => {
      if (st.col < chartPrice) return addToast('柯爾不足！', 'warn');
      st.col -= chartPrice;
      engine.audio.playTuningFork(68, true);
      addToast(`📜 檢閱潮汐表：目前水位 ${engine.waterY.toFixed(1)}m，鋼柱頻率 ${engine.pillarHz.toFixed(0)} Hz，沉鐵淬火室於水位 <1.2m 開啟！`, 'info');
    });
    actions.push(row('journal', '檢視主線《搶在鐘響之前》聯軍進度', '前往任務日誌與 World Flags', 'journal'));
  } else if (activeNpcId === 'marta') {
    const q = st.quests.salt_convoy;
    const ore = st.materials.weathered_steel_ore || 0;
    const leather = st.materials.fen_leather || 0;
    if (q.status !== 'completed') {
      if (q.status === 'available') {
        addAct('接受瑪爾塔方案（分支 B）', '收集風蝕精鋼碎塊×2 ＋ 沼澤韌革×2 重絞主鋼索', () => {
          q.status = 'active';
          q.choice = 'B';
          addToast('📜 已選《鹽道渡口的第一班籠》分支 B！前往鋼柱潮穴採礦並到西南海霧鹽沼狩獵礁霧蜥。', 'good');
        }, true);
      }
      if (ore >= 2 && leather >= 2) {
        addAct('交付精鋼×2 ＋ 韌革×2 · 重絞主鋼索', '吊籠永久提速 25%、終身免票、1,600 Col 與魚排×4', () => {
          st.materials.weathered_steel_ore -= 2;
          st.materials.fen_leather -= 2;
          q.status = 'completed';
          q.choice = 'B';
          f.flag_f015_cableway_reinforced = true;
          st.freeCablePass = true;
          st.col += 1600;
          st.items['item-f015-smoked-fjord-fillet'] = (st.items['item-f015-smoked-fjord-fillet'] || 0) + 4;
          engine.celebrate();
          addToast('🚠 主懸索渡口全面升級！獲得終身免費通行牌、1,600 Col、魚排 ×4，強風紅旗門檻放寬至 16 m/s！', 'good');
        }, true);
      }
    }
    addAct('從西站搭乘高空懸索吊籠前往東岸', st.freeCablePass ? '持有免費通行牌' : '單程 15 Col · 實走跨度 116m（全層設定 650m）', () => {
      closeWindow();
      engine.requestCablewayFromDialog?.('west');
      return 'closed';
    });
  } else if (activeNpcId === 'tobias') {
    const q = st.quests.salt_convoy;
    const filletP = getPrice(180, 'food', f);
    const oilP = getPrice(320, 'oil', f);
    if (q.status !== 'completed') {
      if (q.status === 'available') {
        addAct('接受托比亞斯方案（分支 A）', '清剿白殼鹽灘 3 隻甲獸護送鹽車', () => {
          q.status = 'active';
          q.choice = 'A';
          addToast('📜 已選《鹽道渡口的第一班籠》分支 A！下切白殼鹽灘擊敗 3 隻鹽殼寄居蟹或巨螯蝦即可交貨。', 'good');
        }, true);
      } else if (q.choice === 'A' && (q.canyonKills || 0) >= 3) {
        addAct('完成底谷搶運交貨', '防鏽油／料理永久 85 折 ＋ 柯爾、魚排×4、防鏽油×3', () => {
          q.status = 'completed';
          f.flag_f015_salt_convoy_canyon_route = true;
          const bonus = f.flag_f015_south_niche_prioritized ? 2000 : 1600;
          st.col += bonus;
          st.items['item-f015-smoked-fjord-fillet'] = (st.items['item-f015-smoked-fjord-fillet'] || 0) + 4;
          st.items['item-f015-salt-bath-oil'] = (st.items['item-f015-salt-bath-oil'] || 0) + 3;
          engine.celebrate();
          addToast(`🎉 商隊搶運成功！獲得 ${bonus} Col、魚排 ×4、防鏽油 ×3，全城油料與料理永久 85 折！`, 'good');
        }, true);
      }
    }
    addAct(`購買《煙燻峽鹽魚排》（${filletP} Col）`, '回復 380 HP 並附加驅寒穩息', () => {
      if (st.col < filletP) return addToast('柯爾不足！', 'warn');
      st.col -= filletP;
      st.items['item-f015-smoked-fjord-fillet'] = (st.items['item-f015-smoked-fjord-fillet'] || 0) + 1;
      addToast('🍖 已購入《索爾特崖煙燻峽鹽厚切魚排 ×1》！', 'good');
    });
    addAct(`購買《鹽浴回火防鏽油》（${oilP} Col）`, '抵消第 15 層鹽霧武器腐蝕', () => {
      if (st.col < oilP) return addToast('柯爾不足！', 'warn');
      st.col -= oilP;
      st.items['item-f015-salt-bath-oil'] = (st.items['item-f015-salt-bath-oil'] || 0) + 1;
      addToast('🧪 已購入《鹽浴回火防鏽油 ×1》！', 'good');
    });
    if (!st.hasBoots) {
      addAct('購買《粗麻防滑縛鞋》（1,450 Col）', '鹽泥與濕鹽苔石道防滑強制 ≥ 0.56', () => {
        if (st.col < 1450) return addToast('柯爾不足！', 'warn');
        st.col -= 1450;
        st.hasBoots = true;
        addToast('🥾 已裝備《粗麻防滑縛鞋》！白殼鹽灘與濕鹽苔古石道不再打滑！', 'good');
      });
    }
    if (!st.hasCoat) {
      const fl = st.materials.fen_leather || 0;
      const cost = fl >= 3 ? 1900 : 4800;
      addAct(
        fl >= 3 ? '訂製《礁霧韌革防潮大衣》（韌革×3 ＋ 1,900 Col）' : '購買《礁霧韌革防潮大衣》（4,800 Col）',
        'HP 上限 +60 · 水中移速懲罰降為 -6%',
        () => {
          if (st.col < cost) return addToast(`柯爾不足（需 ${cost} Col）！`, 'warn');
          st.col -= cost;
          if (fl >= 3) st.materials.fen_leather -= 3;
          st.hasCoat = true;
          st.hpMax = Math.max(1260, st.hpMax + 60);
          st.hp = Math.min(st.hpMax, st.hp + 60);
          addToast('🧥 已裝備《礁霧韌革防潮大衣》！齊膝海水移速懲罰壓低至 -6%，鹽沼濃霧視野大幅清晰！', 'good');
        }
      );
    }
    if (st.quests.bazaar_delivery?.status === 'active' && !st.quests.bazaar_delivery.delivered) {
      addAct('交付費利克斯的「急件鹽箱」', '完成西崖市集跑商交付步驟，返回海風市集領賞', () => {
        st.quests.bazaar_delivery.delivered = true;
        engine.audio.playTuningFork(92, true);
        addToast('📦 已將封印鹽箱交給托比亞斯！返回西崖海風市集向費利克斯回報領取 650 Col。', 'good');
      }, true);
    }
    if (st.quests.tide_niche_keeper.status === 'active' && !st.quests.tide_niche_keeper.centralResolved && (st.materials.salted_crab_bait || 0) === 0) {
      addAct('購買《鹽漬魚餌筐》（300 Col）', '供洛緹支線和平誘遷中央避潮石龕蟹窩', () => {
        if (st.col < 300) return addToast('柯爾不足！', 'warn');
        st.col -= 300;
        st.materials.salted_crab_bait = 1;
        addToast('🐟 已購入《鹽漬魚餌筐》！前往中央避潮石龕按 [E] 即可和平誘遷寄居蟹群。', 'good');
      }, true);
    }
  } else if (activeNpcId === 'klaus') {
    const q = st.quests.quench_seal;
    const oilP = getPrice(320, 'oil', f);
    if (q.status === 'available') {
      addAct('接取隱藏支線《退潮底谷的鍛造鐵印》', '最低潮前往沉鐵淬火室拓印無名鍛造大師石碑', () => {
        q.status = 'active';
        addToast('📜 已接取《退潮底谷的鍛造鐵印》！最低潮時從鋼柱潮穴往西進入沉鐵淬火室。', 'good');
      }, true);
    } else if (q.status === 'active' && q.rubbed) {
      addAct(
        `交付石碑拓印（${q.choice === 'B' ? '分支 B 完整拓本' : '分支 A 殘文'}）`,
        '解鎖 24 小時鹽浴回火工藝 ＋ 防鏽油×3 ＋ 1,200 Col',
        () => {
          q.status = 'completed';
          f.flag_f015_salt_bath_tempering_unlocked = true;
          st.col += 1200;
          st.items['item-f015-salt-bath-oil'] = (st.items['item-f015-salt-bath-oil'] || 0) + 3;
          if (q.choice === 'B') st.oilTimerMin = 24 * 60;
          engine.celebrate();
          addToast('🔥 克勞斯右槽燃起紅焰！解鎖 24 小時鹽浴回火防鏽工藝，獲得防鏽油 ×3 與 1,200 Col！', 'good');
        },
        true
      );
    }
    const repCost = st.hasFalchion ? 0 : 80;
    addAct(`武器修繕磨刃（${repCost === 0 ? 'LA 免費' : `${repCost} Col`}）`, '立刻將武器耐久度恢復至 100%', () => {
      if (st.col < repCost) return addToast('柯爾不足！', 'warn');
      st.col -= repCost;
      st.durability = 100;
      engine.audio.playHit(true);
      addToast('🔧 克勞斯替你仔細研磨除鏽，武器耐久度恢復 100%！', 'good');
    });
    addEnhanceActs(addAct);
    if (f.flag_f015_salt_bath_tempering_unlocked) {
      addAct('進行 24 小時「鹽浴回火防鏽加工」（150 Col）', '耐久回滿且 24 小時免疫鹽霧腐蝕', () => {
        if (st.col < 150) return addToast('柯爾不足！', 'warn');
        st.col -= 150;
        st.oilTimerMin = 24 * 60;
        st.durability = 100;
        addToast('♨️ 刀刃浸入熔融鹽浴泛出青灰氧化膜！24 小時完全免疫鹽霧耐久腐蝕！', 'good');
      });
    }
    addAct(`購買《鹽浴回火防鏽油》（${oilP} Col）`, '隨身備用防鏽塗層', () => {
      if (st.col < oilP) return addToast('柯爾不足！', 'warn');
      st.col -= oilP;
      st.items['item-f015-salt-bath-oil'] = (st.items['item-f015-salt-bath-oil'] || 0) + 1;
      addToast('🧪 已購入《鹽浴回火防鏽油 ×1》！', 'good');
    });
    const craftOilReady = (st.materials.salt_shell_shard || 0) >= 1 && (st.materials.weathered_steel_ore || 0) >= 1;
    addAct('調製《鹽浴回火防鏽油》（鹽甲×1＋精鋼×1）', `S17 生活技能調製 · 目前調製 Lv.${engine.lifeSkills?.proficiency?.level?.('brew') ?? 1}`, () => {
      const inv = engine.lifeSkills.inventory;
      const shells = st.materials.salt_shell_shard || 0;
      const ore = st.materials.weathered_steel_ore || 0;
      const haveShell = inv.count('salt_shell_shard');
      const haveOre = inv.count('weathered_steel_ore');
      if (shells > haveShell) inv.add('salt_shell_shard', shells - haveShell);
      if (ore > haveOre) inv.add('weathered_steel_ore', ore - haveOre);
      const res = engine.lifeSkills.recipes.craft('craft_anti_rust_oil');
      if (!res?.ok) return addToast('材料不足（需結晶鹽甲片×1 ＋ 風蝕精鋼碎塊×1）！', 'warn');
      st.materials.salt_shell_shard = Math.max(0, shells - 1);
      st.materials.weathered_steel_ore = Math.max(0, ore - 1);
      st.items['item-f015-salt-bath-oil'] = (st.items['item-f015-salt-bath-oil'] || 0) + 1;
      st.lifeSkills = engine.lifeSkills.toJSON();
      addToast(`⚗️ 調製成功！獲得《鹽浴回火防鏽油 ×1》（調製 Lv.${engine.lifeSkills.proficiency.level('brew')}）`, 'good');
    }, craftOilReady);
  } else if (activeNpcId === 'lotti') {
    const q = st.quests.tide_niche_keeper;
    if (q.status === 'active' && q.northRopeFound && !q.leftSupply) {
      addAct('在第三座石龕自願留下補給', '換取洛緹回寄《沼澤韌革 ×2》', () => {
        q.leftSupply = true;
        st.materials.fen_leather = (st.materials.fen_leather || 0) + 2;
        addToast('📜 洛緹回寄《沼澤韌革 ×2》與字條：「你的結晶救了採鹽人的腳踝。謝那個留退路的人。」', 'good');
      });
    }
    if (q.status === 'available') {
      addAct('接取支線《鐘響之前，先把梯子修好》', '@bruceko 共創支線 · 領取三面黃銅狀態牌', () => {
        q.status = 'active';
        addToast('🪜 已接取 @bruceko 共創支線《鐘響之前，先把梯子修好》！低潮時前往南龕、中央龕與北龕調查。', 'good');
      }, true);
    } else if (q.status === 'active' && q.southInspected && q.centralResolved) {
      addAct('優先完整修復「北龕」（攻略組退路）', '稱號「退路守望者」、1,400 Col、潮汐表 9 折', () => {
        q.status = 'completed';
        q.priority = 'north';
        f.flag_f015_tide_niches_inspected = true;
        f.flag_f015_north_niche_prioritized = true;
        st.col += 1400;
        st.title = '退路守望者';
        if (q.centralResolved === 'relocated') st.hasBoots = true;
        engine.celebrate();
        addToast('🪜 任務完成！獲得稱號「退路守望者」、1,400 Col' + (q.centralResolved === 'relocated' ? ' 與洛緹親手綁的《粗麻防滑縛鞋》！' : '！'), 'good');
      }, true);
      addAct('優先完整修復「南龕」（採鹽村生路）', '稱號「退路守望者」、1,400 Col、商隊報酬提升', () => {
        q.status = 'completed';
        q.priority = 'south';
        f.flag_f015_tide_niches_inspected = true;
        f.flag_f015_south_niche_prioritized = true;
        st.col += 1400;
        st.title = '退路守望者';
        if (q.centralResolved === 'relocated') st.hasBoots = true;
        engine.celebrate();
        addToast('🪜 任務完成！獲得稱號「退路守望者」、1,400 Col' + (q.centralResolved === 'relocated' ? ' 與洛緹親手綁的《粗麻防滑縛鞋》！' : '！'), 'good');
      }, true);
    }
  } else if (activeNpcId === 'felix') {
    const q = st.quests.bazaar_delivery;
    if (q?.status === 'available') {
      addAct('接取支線《西崖市集的急件鹽箱》', '把封印精鹽送交東岸索爾特崖托比亞斯（650 Col ＋ 防鏽油×2）', () => {
        q.status = 'active';
        engine.questLog?.accept?.(15, 'bazaar_delivery');
        addToast('📦 已接取《西崖市集的急件鹽箱》！前往東岸索爾特崖找托比亞斯交貨。', 'good');
      }, true);
    } else if (q?.status === 'active' && q.delivered) {
      addAct('回報急件鹽箱已送達', '領取 650 Col ＋ 鹽浴防鏽油 ×2', () => {
        q.status = 'completed';
        st.col += 650;
        st.items['item-f015-salt-bath-oil'] = (st.items['item-f015-salt-bath-oil'] || 0) + 2;
        engine.celebrate();
        addToast('🎉 《西崖市集的急件鹽箱》完成！獲得 650 Col 與防鏽油 ×2！', 'good');
      }, true);
    }
  } else if (activeNpcId === 'mina') {
    const q = st.quests.twin_beacon;
    if (q?.status === 'available') {
      addAct('接取支線《雙岬燈塔的潮鐘和聲》', '登上南東岬角大燈塔，敲響 4 音順序記憶鐘聲', () => {
        q.status = 'active';
        engine.questLog?.accept?.(15, 'twin_beacon');
        addToast('🔔 已接取《雙岬燈塔的潮鐘和聲》！前往南東岬角大燈塔（X 221, Z 208）操作潮鐘。', 'good');
      }, true);
    } else if (q?.status === 'completed') {
      addAct('重聽燈塔潮鐘對音筆記', '雙岬和聲已校準完成', () => {
        engine.audio.playTuningFork(110, true);
        addToast('🔔 西崖與南東燈塔共振完美同步！', 'info');
      });
    }
  } else if (activeNpcId === 'ingrid') {
    const q = st.quests.windmill_sync;
    if (q?.status === 'available') {
      addAct('接取支線《風車鹽田的轉速校準》', '通過「時機條」機關校準抽鹵風車閥門（800 Col ＋ 魚排×3 ＋ 精鋼×3）', () => {
        q.status = 'active';
        engine.questLog?.accept?.(15, 'windmill_sync');
        addToast('🌬️ 已接取《風車鹽田的轉速校準》！在風車旁（X 218, Z 4）按 [E] 校準轉速閥。', 'good');
      }, true);
    } else if (q?.status === 'active' && !q.synced) {
      addAct('立刻現場校準風車轉速閥', '開啟「時機條」共用解謎面板', () => {
        closeWindow();
        openPuzzleModal({
          questId: 'windmill_sync',
          kind: 'windmill_sync',
          title: '風車抽鹵轉速校準（時機條）',
          onSolved: () => engine._completePuzzleQuest?.('windmill_sync')
        });
        return 'closed';
      }, true);
    }
  } else if (activeNpcId === 'baron') {
    const q = st.quests.ruin_valves;
    if (q?.status === 'available') {
      addAct('接取支線《北西古閘的洩壓機關》', '破解北西古閘遺跡 3×3 燈陣（1,100 Col ＋ 齒輪軸芯×2）', () => {
        q.status = 'active';
        engine.questLog?.accept?.(15, 'ruin_valves');
        addToast('⚔️ 已接取《北西古閘的洩壓機關》！前往北西古閘遺跡（X -115, Z -204）操作洩壓燈陣。', 'good');
      }, true);
    }
    actions.push(row('warp-nw_ruins', '前往北西古閘遺跡群', canWarpToLandmark('nw_ruins') ? '已到訪，可直接快速傳送' : '🔒 須先親自抵達探索後解鎖傳送（S13 規則）', canWarpToLandmark('nw_ruins') ? 'map' : 'seal', false, !canWarpToLandmark('nw_ruins')));
  } else if (activeNpcId === 'otto') {
    const q = st.quests.smuggler_vault;
    if (q?.status === 'available') {
      addAct('接取支線《南西暗礁的走私鹽庫》', '前往礁灣漁村碼頭破解 3 碼 1A2B 密碼鐵箱（950 Col）', () => {
        q.status = 'active';
        engine.questLog?.accept?.(15, 'smuggler_vault');
        addToast('🗝️ 已接取《南西暗礁的走私鹽庫》！前往礁灣漁村碼頭（X -208, Z 162）破解密碼箱。', 'good');
      }, true);
    }
    addSmokeAct(addAct);
    actions.push(row('warp-reef_cove', '前往礁灣漁村碼頭', canWarpToLandmark('reef_cove') ? '已到訪，可直接快速傳送' : '🔒 須先親自抵達探索後解鎖傳送（S13 規則）', canWarpToLandmark('reef_cove') ? 'map' : 'seal', false, !canWarpToLandmark('reef_cove')));
  } else if (activeNpcId === 'ren') {
    actions.push(row('boss', '檢視北端沉潮海閘總攻路線', '直接挑戰守層 Boss 斷潮重螯・克萊斯', 'sword'));
    actions.push(row('map', '開啟 Ø8.6 km 圓盤地形圖', '查看北東前進營與周邊地標位置', 'map'));
  }

  const shopId = def.shopId || (activeNpcId === 'klaus' ? 'smithy_exchange' : null);
  const shopHtml = shopId ? renderShopSection(shopId) : '';

  return `<div class="f15-npc-role">${esc(def.role)}</div>
    <div class="f15-quote" id="f15-npc-quote"></div>
    ${shopHtml}
    ${caption('互動與任務選項')}
    ${actions.join('')}`;
}

function content(id) {
  switch (id) {
    case 'profile': return renderProfile();
    case 'storage': return renderStorage();
    case 'skills': return renderSkills();
    case 'journal': return renderJournal();
    case 'map': return renderMap();
    case 'settings': return settingsPanel(prefs) + renderSaveTools();
    case 'tools': return renderTools();
    case 'rumors': return renderRumors();
    case 'help': return renderHelp();
    case 'npc': return renderNpc();
    case 'item': return renderItemDetail();
    default: return '';
  }
}

/** Backup of the shared save (S06): a file the player keeps, and the way back in. */
function renderSaveTools() {
  const zh = lang !== 'en';
  const broken = !['ok', 'empty'].includes(progressStatus());
  return `<div class="save-tools">${caption(zh ? '存檔（全塔共用）' : 'SAVE (SHARED BY EVERY FLOOR)')}
    ${row('save-export', zh ? '匯出存檔' : 'Export save', zh ? '下載 .sao.json 備份檔' : 'Download a .sao.json backup')}
    ${row('save-import', zh ? '匯入存檔' : 'Import save', zh ? '以備份檔取代目前進度，會先請你確認' : 'Replaces current progress, after you confirm')}
    ${broken ? row('save-restart', zh ? '重新開始' : 'Start over', zh ? '原存檔無法使用，保留副本後建立新存檔' : 'Keeps a copy of the unusable save and starts a new one') : ''}
  </div>`;
}

const SAVE_FAIL = {
  'too large': ['檔案太大', 'the file is too large'], unusable: ['檔案不是可用的存檔', 'the file is not a usable save'],
  readonly: ['檔案來自較新的版本', 'the file comes from a newer version'], empty: ['目前還沒有存檔', 'there is no save yet']
};
function saveResult(r, doneZh, doneEn) {
  const why = SAVE_FAIL[r?.reason] || SAVE_FAIL[r?.status] || ['儲存裝置沒有回應', 'the storage did not respond'];
  addToast(r?.ok ? (lang === 'en' ? doneEn : doneZh) : (lang === 'en' ? `⚠ Not done: ${why[1]}` : `⚠ 沒有完成：${why[0]}`), r?.ok ? 'good' : 'warn');
  return !!r?.ok;
}
function pickSaveFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) return;
    question(lang === 'en' ? 'Replace current progress?' : '取代目前進度？',
      lang === 'en' ? `“${file.name}” will replace progress on every floor. The current save is kept as a hidden copy.`
        : `「${file.name}」會取代所有樓層的進度，目前的存檔會另存一份副本。`,
      async () => { if (saveResult(await importProgress(file), '存檔已匯入，重新載入中', 'Save imported, reloading')) location.reload(); });
  });
  input.click();
}

/* ============================================================================
 * MENU NAVIGATION, DIALOG LOCK & CONFIRMATION SHEET
 * ============================================================================ */
function lockEngine() {
  const paused = sheet.open || ask.open || !!puzzleDialog?.open || crafts.open || !!touchHud?.editing;
  if (paused) unbindKeyboard?.release?.();
  engine?.setPaused?.(paused);
}

function show(id, update = false) {
  const first = !sheet.open;
  if (!first && !update && page === id) return;
  if (first) {
    lastFocus = document.activeElement;
    stack.length = 0;
  } else if (!update) {
    if (!tabs[id] || !tabs[page]) stack.push(page);
    else stack.length = 0;
  }
  page = id;
  if (tabs[id] && exploring()) lastTab = id;
  const rail = exploring() && !!tabs[id];
  let heading = tabs[id] || extras[id];
  if (id === 'npc') {
    const def = npcDef(activeNpcId);
    heading = [def ? def.name : '交談', def ? def.en.toUpperCase() : 'DIALOGUE'];
  } else if (id === 'item') {
    const it = ITEMS[activeItemId];
    heading = [it ? it.name : '物產詳情', it ? it.en.toUpperCase() : 'ITEM DETAIL'];
  }
  menu.render({
    id,
    heading,
    html: content(id),
    nav: rail,
    hasBack: stack.length > 0,
    info: prefs.show ? '觀測模式' : '探索模式',
    animate: !update && motion()
  });

  if (id === 'map') bindMap($('f15-map'), mapContext);

  // Safe textContent injection for dynamic / user-supplied strings
  const nameEl = $('f15-player-name');
  if (nameEl) nameEl.textContent = playerName;
  const quoteEl = $('f15-npc-quote');
  if (quoteEl) {
    const def = npcDef(activeNpcId);
    if (def) {
      // Populate quote text safely via pre-computed body
      quoteEl.textContent = buildNpcQuoteText(activeNpcId);
    }
  }

  if (first) {
    sheet.showModal();
    lockEngine();
  }
  const focusTarget = sheet.querySelector(rail ? 'nav [aria-pressed="true"]' : '[data-action="close"]');
  if (focusTarget && focusTarget !== document.activeElement) {
    focusTarget.focus({ preventScroll: true });
  }
  if (!update) {
    const bp = sheet.querySelector('#body-panel');
    if (bp) bp.scrollTop = 0;
    requestAnimationFrame(() => {
      const bpRaf = sheet.querySelector('#body-panel');
      if (bpRaf) bpRaf.scrollTop = 0;
    });
    engine?.audio?.playUiPing?.(first ? 780 : 920);
  }
}

function buildNpcQuoteText(npcId) {
  const def = npcDef(npcId);
  if (!def) return '';
  if (def.q) return engine.disc.story.quote(npcId);
  const st = engine.state;
  const f = st.world_flags;
  let text = `${def.catchphrase}\n\n`;
  if (npcId === 'heinz') {
    const planted = st.quests.bell_listener.pipes.filter(Boolean).length;
    if (f.flag_f015_boss_cleared) text += '（輕敲黃銅音叉露出一絲笑意）「這層的潮鐘以後不會再是催命鐘，只是這座海港的日常節拍了。」';
    else if (f.flag_f015_resonance_pipes_calibrated) text += '「多虧了你，沉潮海閘塔北口提前 9 分 15 秒的文丘里湧潮已經徹底鎖死！DKB 與 ALS 兩大公會終於點頭在北岬錨石站聯合突擊。」';
    else text += `「封測舊潮汐表已經害先遣隊差點滅團了——正式版相位偏移 18 分鐘，迷宮北口更是提前湧潮。請帶著我這三根青銅共鳴水位管，在低潮打入鹽灘、鋼柱潮穴與海閘北口（目前進度 ${planted}/3）。」`;
  } else if (npcId === 'marta') {
    const ore = st.materials.weathered_steel_ore || 0;
    const leather = st.materials.fen_leather || 0;
    if (f.flag_f015_cableway_reinforced) text += '「哈哈哈！看看這三條新絞的高碳精鋼主索——提速 25%、16 m/s 強風照跑！你拿著我的免費通行銅牌，這層渡口以後都算我的！」';
    else if (f.flag_f015_salt_convoy_canyon_route) text += '「哼，托比亞斯那傢伙命大沒被底谷潮水吞掉……下次換你來修南號主索，別老靠運氣硬闖白殼鹽灘！」';
    else text += `「南號承重鋼索鏽斷了兩股，我絕不讓滿載貨籠硬開！如果你肯站在安全這邊（分支 B），幫我從鋼柱潮穴帶回『風蝕精鋼碎塊 ×2』（現有 ${ore}）與海霧鹽沼『沼澤韌革 ×2』（現有 ${leather}），咱們一天內絞出十年不斷的新主索！」`;
  } else if (npcId === 'tobias') {
    const q = st.quests.salt_convoy;
    if (f.flag_f015_salt_convoy_canyon_route) text += '「多虧你替商隊搶下交期，東岸三間鹽村工坊都保住了！防鏽油與煙燻魚排全部給你永久八五折！」';
    else if (f.flag_f015_cableway_reinforced) text += '「雖然這趟折損了三成鮮魚利潤，但看著夜裡平穩滑過峽谷的新吊籠……換一條十年不斷的路，這筆長線帳我認了。」';
    else text += `「瑪爾塔拉下紅旗不放貨，但我這 12 箱半煙燻魚排再拖就要變質了！若你願幫我走低潮白殼鹽灘護航（分支 A：擊破底谷甲獸 ${q.canyonKills || 0}/3），我立刻讓全城防鏽油與料理永久八五折！」`;
  } else if (npcId === 'klaus') {
    if (st.hasFalchion) text += '（眼神發亮地盯著你的《碎潮曲刃》）「這刀面天然生成的青灰抗鹽氧化膜簡直是活教材！跟失傳的無名大師鹽浴工藝如出一轍——今天這趟保養免費！」';
    else if (f.flag_f015_salt_bath_tempering_unlocked) text += f.flag_f015_f033_forgemaster_clue_intact
      ? '「完整的碑底落款寫著：『風已切、鹽已馴；下一爐在三十三層沉岩深處……』這份 24 小時鹽浴回火防鏽加工，我隨時替你開爐！」'
      : '「靠你帶回來的上半部殘文，我總算還原出 24 小時鹽浴回火防鏽塗層了！隨時把武器拿來泡一趟熱鹽槽吧。」';
    else text += '「最低潮水位退到 1.2m 以下時，鋼柱潮穴西側裂縫會露出失傳的『沉鐵淬火室』。洞裡盤踞著一隻巨螯蝦，後方石碑已經裂了——若不想震碎碑底落款，試著敲碎入口乾鹽殼把牠引開再拓印！」';
  } else if (npcId === 'lotti') {
    const q = st.quests.tide_niche_keeper;
    const bootLine = st.hasBoots
      ? '（低頭瞥了一眼你的粗麻防滑縛鞋，微微點頭）「鞋底有鹽泥、也綁了粗麻繩——你下去過，也回來了。」'
      : '（先低頭看你的鞋底）「鞋底沒鹽，你還沒下去過吧？記住，下去之前先告訴我你打算從哪一座石龕退回來。」';
    text += `${bootLine}\n\n`;
    if (q.status === 'completed') text += '「我把你的名字寫進巡查簿『回來領牌子的人』那一欄了。你看，退路不是逃跑用的，是讓你敢再下去一次用的。」\n\n（巡查簿末頁夾著一張第 22 層針葉林湖畔的「歸途登記表」拓本——雲帆商隊正準備把這套退路登記制度試點到更高層。）';
    else if (q.status === 'available') text += '「這輪低潮，北龕鐵梯第三階鏽斷、中央龕被鹽殼寄居蟹佔了窩、南龕補給箱被搬空。材料只夠修好兩座——幫我下谷巡檢這三座 +20m 避潮石龕吧。」';
    else text += `巡查簿進度：\n• 南龕補給箱調查：${q.southInspected ? '已讀粉筆字「借繩固定傷者，北龕見，必還」' : '未查（前往南避潮石龕攀梯）'}\n• 北龕傷者繩索回收：${q.northRopeFound ? '已回收半捆繩索（可補齊兩座半）' : '選做（查完南龕後前往北龕檢視）'}\n• 中央龕蟹窩處理：${q.centralResolved === 'relocated' ? '和平誘遷（分支 B）' : (q.centralResolved === 'force' ? '劍技清窩（分支 A）' : '未解（擊破蟹群或找托比亞斯買鹽漬魚餌）')}`;
  } else if (npcId === 'felix') {
    const q = st.quests.bazaar_delivery;
    if (q?.status === 'completed') text += '「急件鹽箱準時送到東岸了！這趟你幫大忙，市集貨物隨時算你實價！」';
    else if (q?.delivered) text += '「太好了，托比亞斯已經簽收了吧？快領走你的報酬！」';
    else if (q?.status === 'active') text += '「記得把鹽箱親手交給東岸索爾特崖的托比亞斯，趁退潮或搭吊籠過去都行！」';
    else text += '「我們西崖海風市集剛烤好一批封印精鹽急件，正缺快腳送去東岸索爾特崖呢！」';
  } else if (npcId === 'mina') {
    const q = st.quests.twin_beacon;
    if (q?.status === 'completed') text += '「風吹過峽灣時，我真的聽到南東燈塔傳回來的潮鐘和聲了！你真是我們西崖的恩人。」';
    else text += '「只要爬上南東岬角大燈塔（圓盤最高瞭望點），按順序敲響『鐘、潮、風、礁』四音，兩座岬角就會共振！」';
  } else if (npcId === 'ingrid') {
    const q = st.quests.windmill_sync;
    if (q?.status === 'completed') text += '「聽見這四座抽鹵風車均勻的呼呼聲了嗎？整片梯田鹽池的產量至少提升三成！」';
    else text += '「海風變強時，風車轉速閥得抓準指針落在目標區的瞬間鎖定！幫我試試吧？」';
  } else if (npcId === 'baron') {
    const q = st.quests.ruin_valves;
    if (q?.status === 'completed') text += '「北西古閘的洩壓燈陣已穩定，DKB 盾衛隊終於能安心支援北端海閘突擊！」';
    else text += '「遺跡裡那隻重裝哨兵可不好惹，燈陣洩壓閥得把 3×3 所有燈號調成一致狀態才能打開壓力鎖。」';
  } else if (npcId === 'otto') {
    const q = st.quests.smuggler_vault;
    if (q?.status === 'completed') text += '「沒想到你真的解開 1A2B 暗號箱了！礁灣碼頭的魚排攤永遠替你留著最新鮮的一盤。」';
    else text += '「西南礁灣碼頭藏著走私鹽庫密碼箱，3 碼不重複數字，照 1A2B 提示推理很快就能撬開！」';
  } else if (npcId === 'ren') {
    text += '「這裡是 ALS 北東前進營。遠方 8.6 公里的巨型圓盤峽灣一覽無遺——隨時準備好就從西面突襲沉潮海閘塔吧！」';
  }
  return text;
}

function closeWindow() {
  if (!sheet.open) return;
  sheet.close();
  page = null;
  lockEngine();
  if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
  engine.audio.playUiPing(620);
}

function back() {
  if (ask.open) { answer(false); return; }
  if (stack.length) show(stack.pop(), true);
  else closeWindow();
}

function question(title, desc, yes) {
  afterYes = yes;
  ask.innerHTML = `<div class="confirm-panel"><small>CONFIRMATION</small><h2 id="question"></h2><p></p>
    <div class="confirm-choice">
      <button type="button" data-action="yes">${icon('check')}確認</button>
      <button type="button" autofocus data-action="no">${icon('close')}取消</button>
    </div></div>`;
  $('question').textContent = title;
  ask.querySelector('p').textContent = desc;
  ask.showModal();
  lockEngine();
  engine.audio.playUiPing(780);
}

function answer(ok) {
  const done = afterYes;
  afterYes = null;
  ask.close();
  lockEngine();
  engine?.audio?.playUiPing?.(ok ? 980 : 600);
  if (ok) done?.();
}

function confirmBossGate() {
  question(
    '前往守層 Boss 決戰廳？',
    '推開沉潮海閘塔頂層青銅巨門，迎戰第 15 層守層 Boss「斷潮重螯・克萊斯」（目前進度與裝備將自動存檔）。',
    () => {
      if (engine) persistState(engine.state);
      closeWindow();
      addToast(lang === 'en'
        ? '⛩ Opening Sunken Sluice Boss Gate — entering Crassus the Tide-Breaker Arena!'
        : '⛩ 推開沉潮海閘塔頂層青銅巨門，傳送至「斷潮重螯・克萊斯」Boss 決戰廳！', 'skill');
      const suffix = floorQuery(lang);
      document.body.classList.add('depart');
      setTimeout(async () => {
        await progressSettled();
        try { engine?.dispose?.(); } catch {}
        location.assign(`./boss.html${suffix}`);
      }, motion() ? 220 : 0);
    }
  );
}

for (const d of [sheet, ask]) {
  let downOnBackdrop = false;
  d.addEventListener('cancel', (e) => { e.preventDefault(); back(); });
  d.addEventListener('pointerdown', (e) => { downOnBackdrop = e.target === d; });
  d.addEventListener('click', (e) => {
    if (downOnBackdrop && e.target === d) back();
    downOnBackdrop = false;
  });
}

/* ============================================================================
 * UNIFIED ACTION DISPATCHER (DELEGATED VIA [data-action])
 * ============================================================================ */
function useAction(action) {
  if (action === 'yes' || action === 'no') return answer(action === 'yes');
  if (ask.open) return;
  if (action === 'back') return back();
  if (action === 'close') return closeWindow();
  if (action === 'boss') return confirmBossGate();
  if (action === 'home') {
    return question('返回百層觀測塔？', '第 15 層本機探索進度與設定會自動保留。', async () => {
      if (engine) persistState(engine.state);
      await progressSettled();
      try { engine?.dispose?.(); } catch {}
      location.assign(lang === 'en' ? '../../en/' : '../../');
    });
  }
  if (action === 'save-export') {
    exportProgress().then((r) => saveResult(r, '已下載存檔備份', 'Backup downloaded'));
    return;
  }
  if (action === 'save-import') return pickSaveFile();
  if (action === 'save-restart') {
    return question(lang === 'en' ? 'Start over?' : '重新開始？',
      lang === 'en' ? 'A new save is created for every floor. The unusable one is kept as a hidden copy.' : '會為所有樓層建立新的存檔，無法使用的那份另存副本。',
      async () => { if (saveResult(await restartProgress(), '已建立新存檔，重新載入中', 'New save created, reloading')) location.reload(); });
  }
  if (action === 'demo-skill') {
    closeWindow();
    engine.audio.ensure();
    engine.performAttack(true);
    return;
  }
  if (action === 'use-fillet') {
    engine.useFillet();
    persistState(engine.state);
    if (sheet.open) show(page, true);
    return;
  }
  if (action === 'use-oil') {
    engine.useOil();
    persistState(engine.state);
    if (sheet.open) show(page, true);
    return;
  }
  if (action === 'toggle-pov') {
    engine.toggleFirstPerson();
    if (sheet.open) show(page, true);
    return;
  }
  if (action === 'toggle-cam') {
    engine.toggleCameraMode();
    if (sheet.open) show(page, true);
    return;
  }
  if (action === 'edit-hud') {
    closeWindow();
    touchHud?.editLayout(true);
    lockEngine();
    return;
  }
  if (action === 'sky-realtime') {
    engine.setSkyRealTime?.();
    if (sheet.open) show('tools', true);
    return;
  }
  if (action === 'sky-nv-toggle') {
    const cur = engine.aincradSky?.comfort?.nightVision ?? true;
    engine.setSkyComfort?.({ nightVision: !cur });
    addToast(!cur ? '🌙 已開啟天空夜視（浦金野效應）' : '☀️ 已關閉天空夜視', 'info');
    if (sheet.open) show('tools', true);
    return;
  }
  if (action === 'toggle-lang') {
    applyWorldLang(lang === 'en' ? 'zh' : 'en');
    if (sheet.open) show(page, true);
    return;
  }
  if (tabs[action] || extras[action]) return show(action);

  const dash = action.indexOf('-');
  if (dash < 0) return;
  const type = action.slice(0, dash);
  const k = action.slice(dash + 1);

  if (type === 'quality' && Object.hasOwn(quality, k)) {
    prefs.quality = k;
    savePrefs();
    engine.setQualityPreference(k, false);
    syncSettings(sheet, prefs);
    engine.audio.playUiPing(920);
  } else if (type === 'toggle' && Object.hasOwn(prefs, k)) {
    prefs[k] = !prefs[k];
    savePrefs();
    syncPrefs({ applyQuality: false });
    syncSettings(sheet, prefs);
    if (k === 'show') menu.mode(prefs.show ? '觀測模式' : '探索模式');
    engine.audio.playUiPing(900);
  } else if (type === 'rawqual') {
    engine.setQuality(k, false);
    prefs.quality = k === 'fast' ? 'smooth' : (k === 'cinema' ? 'detail' : 'auto');
    savePrefs();
    show('tools', true);
  } else if (type === 'tide') {
    engine.setTidePreset(k);
    show('tools', true);
  } else if (type === 'speed') {
    engine.setTimeScale(Number(k));
    show('tools', true);
  } else if (type === 'weather') {
    engine.setWeather(Number(k));
    show('tools', true);
  } else if (type === 'mood') {
    engine.setLightingMood(k);
    show('tools', true);
  } else if (type === 'mappin') {
    $('f15-map')?.pick(k);
  } else if (type === 'warp') {
    if (!canWarpToLandmark(k)) {
      const lmName = LANDMARKS[k]?.name || k;
      addToast(`🔒 尚未親自到訪「${lmName}」，須先探索抵達一次後方可解鎖快速傳送（S13 規則）。`, 'warn');
      return;
    }
    closeWindow();
    if (!engine) { location.reload(); return; }
    if (!engine.started) enterWorldDirect();
    const why = engine.travel.request(k); // S29: fades out, moves in the dark, refuses while a foe is near
    if (why) addToast(why, 'warn');
  } else if (type === 'equipskill') {
    engine.equipSwordSkill?.(k);
    if (sheet.open) show('skills', true);
  } else if (type === 'demoskill') {
    closeWindow();
    engine.audio.ensure();
    engine.demoSwordSkill?.(k);
  } else if (type === 'equip') {
    if (!engine.started) return;
    if (k === 'falchion' && !engine.state.hasFalchion) return;
    engine.equipWeapon(k);
    show(page, true);
  } else if (type === 'item') {
    if (ITEMS[k]) {
      activeItemId = k;
      show('item');
    }
  } else if (type === 'shopbuy' || type === 'shopsell') {
    const sep = k.indexOf('::');
    if (sep < 0) return;
    const shopId = k.slice(0, sep);
    const itemId = k.slice(sep + 2);
    const shop = engine.shops?.[shopId];
    if (!shop) return;
    const txId = _newTxId();
    const res = type === 'shopbuy'
      ? shop.buy(itemId, 1, { txId })
      : shop.sell(itemId, 1, { txId });
    const label = SHOP_ITEM_LABELS[itemId] || ITEMS[itemId]?.name || MATERIALS[itemId]?.name || itemId;
    if (res?.ok) {
      engine.audio.playUiPing(type === 'shopbuy' ? 980 : 860);
      addToast(type === 'shopbuy' ? `🛒 已購入《${label} ×1》！` : `💰 已售出《${label} ×1》！`, 'good');
      persistState(engine.state);
      engine._emitHud();
    } else {
      addToast(`⚠ 交易無法完成（${res?.reason || 'unknown'}）`, 'warn');
    }
    if (sheet.open) show(page, true);
  } else if (type === 'npcact') {
    const fn = npcHandlers[Number(k)];
    if (!fn) return;
    const finalize = (res) => {
      persistState(engine.state);
      engine._syncWorldFlagsVisuals();
      engine._emitHud();
      if (res !== 'closed' && sheet.open) show('npc', true);
    };
    const res = fn();
    if (res && typeof res.then === 'function') res.then(finalize);
    else finalize(res);
  }
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (el && !el.disabled) useAction(el.dataset.action);
});

sheet.addEventListener('input', (e) => {
  const key = e.target.dataset.level;
  if (!key) return;
  prefs[key] = e.target.valueAsNumber;
  paintVolume(e.target);
  engine?.audio?.setLevels?.(prefs.effects / 100, prefs.ambient / 100);
});

sheet.addEventListener('change', (e) => {
  if (e.target.dataset.level) {
    savePrefs();
    engine?.audio?.playUiPing?.(860);
  }
});

/* ============================================================================
 * KEYBOARD SHORTCUTS (PRESERVING FLOOR 015 COMBAT KEYS: J/R/F/G/E/V/1-4)
 * ============================================================================ */
window.addEventListener('keydown', (e) => {
  if (sheet.open && e.target.closest('nav') && ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
    const keys = Object.keys(tabs);
    const step = ['ArrowLeft', 'ArrowUp'].includes(e.code) ? -1 : 1;
    show(keys[(keys.indexOf(page) + step + keys.length) % keys.length]);
    return;
  }
  if (e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || ask.open || puzzleDialog?.open || crafts.open || !exploring()) return;
  if (
    e.target?.matches?.('input, textarea, select') ||
    e.target?.isContentEditable ||
    document.activeElement?.matches?.('input, textarea, select') ||
    document.activeElement?.isContentEditable
  ) return;

  const mapKey = { KeyM: lastTab, KeyI: 'storage', KeyK: 'skills', KeyL: 'journal' }[e.code];
  if (mapKey) {
    e.preventDefault();
    if (sheet.open && (e.code === 'KeyM' || page === mapKey)) closeWindow();
    else show(mapKey);
  }
});

/* ============================================================================
 * ENTRY FLOW, HUD BUTTONS & MOBILE TOUCH CONTROLS
 * ============================================================================ */
function enterWorldDirect(orbit = false) {
  if (!engine) { location.reload(); return; }
  titleOverlay.classList.add('hidden');
  titleOverlay.inert = true;
  hudLayer.inert = false;
  hudLayer.classList.add('visible');
  engine.warmupShaders?.();
  engine.startWorld();
  syncPrefs({ applyQuality: false });
  if (orbit) engine.toggleCameraMode('orbit');
}

$('btn-enter-world').addEventListener('click', () => {
  if (!engine) { location.reload(); return; }
  // Pre-compile all world/combat shaders during LINK START overlay to eliminate first-slash stutter!
  engine.warmupShaders?.();
  if (prefs.skip || !motion()) {
    enterWorldDirect(false);
    return;
  }
  titleOverlay.classList.add('hidden');
  titleOverlay.inert = true;
  launchLinkStartLogin({
    floorNumber: 15,
    floorTitle: '潮汐鹽峽與懸索渡口',
    floorSubtitle: 'FLOOR 015 // TIDAL SALT-FJORD & CABLE CROSSINGS',
    allowCustomId: true,
    muted: prefs.muted,
    onComplete: ({ playerId }) => {
      if (playerId) {
        playerName = playerId;
        if ($('hud-player-name')) $('hud-player-name').textContent = playerName;
      }
      hudLayer.inert = false;
      hudLayer.classList.add('visible');
      engine.startWorld();
      syncPrefs({ applyQuality: false });
    }
  });
});

$('btn-enter-orbit').addEventListener('click', () => enterWorldDirect(true));
$('btn-pov-mode')?.addEventListener('click', () => engine?.toggleFirstPerson?.());
$('btn-cam-mode')?.addEventListener('click', () => engine?.toggleCameraMode?.());
$('btn-lang-top').addEventListener('click', () => applyWorldLang(lang === 'en' ? 'zh' : 'en'));
$('btn-hero-lang').addEventListener('click', () => applyWorldLang(lang === 'en' ? 'zh' : 'en'));
$('link-hero-boss').addEventListener('click', () => {
  if (engine) {
    persistState(engine.state);
    try { engine.dispose?.(); } catch {}
  }
});
$('radar-canvas').addEventListener('click', () => show('map'));
const radarMode = $('radar-mode');
const syncRadarMode = () => {
  radarMode.textContent = prefs.radarNear ? '周邊' : '全層';
  radarMode.setAttribute('aria-label', prefs.radarNear ? '小地圖：目前顯示周邊，改為全層' : '小地圖：目前顯示全層，改為周邊');
};
radarMode.addEventListener('click', () => {
  prefs.radarNear = !prefs.radarNear;
  savePrefs();
  syncRadarMode();
  if (latestHud) drawRadar(latestHud);
  radarMode.blur(); // Space and Enter belong to the game again
});
syncRadarMode();
interactBtn.addEventListener('click', () => engine.triggerInteract());

document.querySelectorAll('.hb-slot[data-wep]').forEach((b) => {
  b.addEventListener('click', () => engine.equipWeapon(b.dataset.wep));
});
$('hb-skill').addEventListener('click', () => engine.triggerSwordSkill('main'));
$('sk-atk')?.addEventListener('click', () => { engine.audio.ensure(); engine.performAttack(false); });
$('sk-dash')?.addEventListener('click', () => { engine.audio.ensure(); engine.triggerSwordSkill('dash'); });
$('sk-main')?.addEventListener('click', () => { engine.audio.ensure(); engine.triggerSwordSkill('main'); });
$('sk-guard')?.addEventListener('click', () => { engine.audio.ensure(); engine.triggerSwordSkill('guard'); });
$('sk-dodge')?.addEventListener('click', () => { engine.audio.ensure(); engine.triggerJump(); });
$('sk-burst')?.addEventListener('click', () => { engine.audio.ensure(); engine.triggerSwordSkill('burst'); });
$('hb-switch')?.addEventListener('click', () => engine.triggerSwitch());
$('hb-fillet').addEventListener('click', () => engine.useFillet());
$('hb-oil').addEventListener('click', () => engine.useOil());

// Shared S08 Action Bridge + Keyboard Focus Guard + S02 Shared Touch HUD
const moveMap = {
  'move.forward': 'forward',
  'move.back': 'back',
  'move.left': 'left',
  'move.right': 'right'
};
bridge = createActionBridge({
  dispatch(e) {
    if (e.id === 'ui.back') {
      if (ask.open || sheet.open) { back(); return 'accepted'; }
      if (exploring()) { show(lastTab); return 'accepted'; }
      return 'rejected';
    }
    if (!exploring() || sheet.open || ask.open || puzzleDialog?.open || crafts.open || touchHud?.editing) return 'rejected';
    if (Object.hasOwn(moveMap, e.id)) {
      engine.bridgeMoves[moveMap[e.id]] = e.phase === 'start';
      return 'accepted';
    }
    if (e.id === 'move.sprint') {
      if (e.phase === 'tap') return 'accepted';
      if (e.phase === 'hold') { engine.bridgeSprint = true; return 'accepted'; }
      if (e.phase === 'stop') { engine.bridgeSprint = false; return 'accepted'; }
      return 'rejected';
    }
    if (e.id === 'move.jump') {
      if (e.phase === 'start') { engine.triggerJump(); return 'accepted'; }
      return 'accepted';
    }
    if (e.id === 'camera.look') {
      engine.addCameraDrag(e.dx || 0, e.dy || 0);
      return 'accepted';
    }
    if (e.id === 'world.interact') {
      if (e.target) return engine.triggerInteract(e.target);
      // Floor 015 compatibility: KeyF with no nearby interactable consumes smoked fjord fillet!
      engine.useFillet();
      return 'accepted';
    }
    if (e.id === 'combat.attack') {
      engine.audio.ensure();
      engine.performAttack(false);
      return 'accepted';
    }
    if (e.id === 'combat.skill') {
      engine.audio.ensure();
      engine.performAttack(true);
      return 'accepted';
    }
    if (e.id === 'combat.burst') {
      engine.audio.ensure();
      engine.triggerSwitch();
      return 'accepted';
    }
    return 'unsupported';
  },
  reset() {
    engine.resetInput();
  }
}, { scheme: 'a', holdMs: 0, deadzone: 0.18 });

touchHud = createTouchHud({
  bridge,
  trapBack: false,
  idleMs: 600000,
  storage: devMode ? null : undefined,
  onEditEnd: () => lockEngine()
});
touchHud.showMinimap(false);
touchHud.setSkills([
  { id: 'skill', label: ['劍技', 'Skill'] },
  { id: 'burst', label: ['連攜', 'Switch'] }
]);
touchHud.setWheel([
  { dir: 'up', id: 'combat.burst', label: ['Switch', 'Q'] },
  { dir: 'right', id: 'combat.skill', label: ['劍技', 'R'] },
  { dir: 'left', id: 'world.interact', label: ['互動', 'E'] }
]);

unbindKeyboard = bindKeyboard(bridge, {
  getInteractTarget: () => engine?.interactTargets?.getInteractTarget?.(),
  isEnabled: () => exploring() && !sheet.open && !ask.open && !puzzleDialog?.open && !crafts.open && !touchHud?.editing && !document.querySelector('[data-link-start], .sao-ls-overlay, #link-start-overlay')
});

window.addEventListener('pagehide', () => {
  unbindKeyboard?.();
  touchHud?.destroy?.();
  try { engine?.dispose?.(); } catch {}
});

window.addEventListener('pageshow', (e) => {
  document.body.classList.remove('depart');
  if (e.persisted || engine?._disposed) {
    location.reload();
    return;
  }
  closeWindow();
});
reduced.addEventListener('change', () => syncPrefs({ applyQuality: false }));

// Initial bootstrap
applyWorldLang(lang);
syncPrefs({ applyQuality: true });
if (latestHud) drawRadar(latestHud);
