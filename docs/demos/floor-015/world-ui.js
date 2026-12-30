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
import { HEROES } from './hero-cast.js';
import { createCraftDialog, enhanceLevel, enhanceMult, yieldOf, HAND_BONUS, MAX_ENHANCE } from './world-crafts.js';
import { launchLinkStartLogin } from '../../shared/link-start-login.js';
import { initSaoVfx } from '../../sao-vfx.js';
import { Floor015WorldEngine } from './world-engine.js';
import { detail } from './interaction-sounds.js';
import { createFloor15Puzzle, stallForNpc } from './floor-systems.js';
import { mountPuzzlePanel } from '../../shared/puzzles/puzzle-panel.js';
import { discMapHtml, bindMap, loadPlaceNames, discGroups, drawDiscRadar, drawDiscOverview } from './disc/map.js';
import { DISC_QUEST_MAP } from './disc/story.js';
import { personaForTownCrowd, EAST_VILLAGERS } from './npc-persona.js';
import { pickTalkLine, pickShopChatter } from './disc/talk.js';
import { createTalkView, readingTime } from './talk-view.js';
import { TIDEFOLK_TALK, tidefolkAside, ivoWindReport } from './npc-tidefolk.js';
import {
  guardTideReport, nearestUnvisitedDirection, elderLocalRumor,
  pickKidRiddle, riddleOptions, workStatusReply, buyerStallOpinion
} from './disc/interactions.js';
import {
  EASTER_EGGS, EGG_TITLE_ZH, EGG_TITLE_EN, recordEasterEgg, countEasterEggs,
  eggImpatientLine, eggBigFishLine, eggExtraGuardLine, eggBridgeOriginLine,
  eggFloor8AirAction, eggFullHpCookLine, eggWrongBossTaleLine, eggNightBellstonesLine,
  eggSaltBootsLine, eggFifthPillarLine, eggHerringCatsLine, eggTideWatchLine
} from './disc/eggs.js';
import { outside } from './disc/field.js';
import { HOLIDAY_NAMES, SEASON_NAMES } from './almanac.js';
import {
  WEAPONS, ITEMS, MATERIALS, LANDMARKS, WEATHERS, NPC_DEFS,
  QUEST_CATALOG, TAVERN_RUMORS, SWORD_SKILLS, SWORD_SKILL_MAP, DEFAULT_EQUIPPED_SKILLS,
  getPrice, payReward, persistState
} from './world-data.js';
import {
  isEn, say, TABS_EN, EXTRAS_EN, trTitle, WEAPON_EN, MATERIAL_EN, SHOP_ITEM_EN,
  SHOP_NAME_EN, WEATHER_EN, PHASE_EN, LANDMARK_EN, GORGE_LABEL_EN, OUTER_PLACE_NAMES_EN,
  CORE_ITEM_DESC_EN, CORE_SKILL_DESC_EN, CORE_RUMORS_EN, CORE_NPC_EN, CORE_QUEST_EN,
  DISC_QUESTS_EN, FOLK_EN, trFrozen
} from './i18n-en.js';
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
let placeTimer = null;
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
    controlsHtml: '<kbd>WASD</kbd>移動 <kbd>SHIFT</kbd>閃避・跑 <kbd>SPACE</kbd>跳躍 <kbd>J</kbd>普攻 <kbd>Z</kbd>突進 <kbd>R</kbd>主力 <kbd>X</kbd>格擋 <kbd>T</kbd>爆氣 <kbd>Q</kbd>Switch <kbd>E</kbd>互動 <kbd>K</kbd>技能',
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
    controlsHtml: '<kbd>WASD</kbd>Move <kbd>SHIFT</kbd>Dodge/Run <kbd>SPACE</kbd>Jump <kbd>J</kbd>Atk <kbd>Z</kbd>Dash <kbd>R</kbd>Skill <kbd>X</kbd>Guard <kbd>T</kbd>Burst <kbd>Q</kbd>Switch <kbd>E</kbd>Act <kbd>K</kbd>Skills',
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
  const ht = titleOverlay?.querySelector?.('.hero-title');
  const hd = titleOverlay?.querySelector?.('.hero-desc');
  const htag = titleOverlay?.querySelector?.('.hero-tag');
  if (ht) ht.textContent = C.heroTitle;
  if (hd) hd.innerHTML = C.heroDesc;
  if (htag) htag.textContent = lang === 'en' ? 'AINCRAD ACT II · FLOOR 15 · 8.6 KM WALKABLE DISC' : 'AINCRAD ACT II · FLOOR 15 · 直徑 8.6 公里全域可走';
  const setText = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  setText('enter-world-label', C.enterWorld);
  setText('enter-orbit-label', C.enterOrbit);
  setText('hero-boss-label', C.enterBoss);
  setText('hero-settings-label', C.heroSettings);
  setText('hero-home-label', C.heroHome);
  setText('btn-lang-top', C.langPill);
  setText('btn-hero-lang', C.langPill);
  if ($('controls-hint')) $('controls-hint').innerHTML = C.controlsHtml;
  const tideMetrics = document.querySelectorAll('.tide-bar .tide-metric');
  const tidePrefixes = lang === 'en' ? ['Tide ', 'Pillar ', 'Surge ', 'Sluice '] : ['水位 ', '鋼柱共鳴 ', '距急漲 ', '海閘提前 '];
  tideMetrics.forEach((m, i) => { if (m.firstChild?.nodeType === 3 && tidePrefixes[i]) m.firstChild.nodeValue = tidePrefixes[i]; });
  const skGuardNm = document.querySelector('#sk-guard .sk-name');
  const skDodgeNm = document.querySelector('#sk-dodge .sk-name');
  const skAtkNm = document.querySelector('#sk-atk .sk-name');
  if (skGuardNm) skGuardNm.textContent = lang === 'en' ? 'Guard' : '格擋';
  if (skDodgeNm) skDodgeNm.textContent = lang === 'en' ? 'Dodge' : '閃避';
  if (skAtkNm) skAtkNm.textContent = lang === 'en' ? 'Attack' : '攻擊';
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
  if ($('hb-switch')?.children[0]) $('hb-switch').children[0].textContent = lang === 'en' ? '[Q] Chain' : '[Q] 連攜';
  if ($('t-interact')) $('t-interact').textContent = C.touch.interact;
  if ($('t-jump')) $('t-jump').textContent = C.touch.jump;
  if ($('t-skill')) $('t-skill').textContent = C.touch.skill;
  if ($('t-atk')) $('t-atk').textContent = C.touch.atk;
  const suffix = floorQuery(lang);
  if ($('link-hero-boss')) $('link-hero-boss').href = `./boss.html${suffix}`;
  if ($('link-hero-home')) $('link-hero-home').href = lang === 'en' ? '../../en/' : '../../';
  syncRadarMode?.();
  if (typeof _resetHudCache === 'function') _resetHudCache();
  if (engine) {
    engine.cb.onCameraMode?.(engine.camMode);
    engine._lastPromptLabel = '';
    engine._emitHud?.();
  }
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
let radarBaseLow = null;
let radarBaseHigh = null;
function getRadarBase(flooded) {
  if (flooded) return radarBaseHigh || (radarBaseHigh = makeRadarBase(true));
  return radarBaseLow || (radarBaseLow = makeRadarBase(false));
}

const _radarState = {
  x: 1e9, z: 1e9, yaw: 1e9, flooded: null, near: null, isOut: null, discReady: null, at: -1e9, dirty: true
};

function drawRadar(data, force = false) {
  if (!prefs.radar) return;
  const now = performance.now();
  const flooded = data.waterY > 2.2;
  const isOut = outside(data.pos.x, data.pos.z);
  const discReady = !!engine.disc?.ready;
  if (!force && !_radarState.dirty) {
    const dx = data.pos.x - _radarState.x;
    const dz = data.pos.z - _radarState.z;
    const dyaw = Math.abs(data.yaw - _radarState.yaw);
    if ((dx * dx + dz * dz) <= 0.25 && dyaw <= 0.03
      && flooded === _radarState.flooded
      && prefs.radarNear === _radarState.near
      && isOut === _radarState.isOut
      && discReady === _radarState.discReady
      && (now - _radarState.at) < 2000) {
      return;
    }
  }
  _radarState.x = data.pos.x;
  _radarState.z = data.pos.z;
  _radarState.yaw = data.yaw;
  _radarState.flooded = flooded;
  _radarState.near = prefs.radarNear;
  _radarState.isOut = isOut;
  _radarState.discReady = discReady;
  _radarState.at = now;
  _radarState.dirty = false;

  const ctx = radarCtx;
  if (!prefs.radarNear) { drawDiscOverview(ctx, data, engine.disc); return; }
  if (isOut) { drawDiscRadar(ctx, data, engine.disc); return; }
  const w = 152, h = 152, cx = 76, cy = 76, scale = RADAR_SCALE;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(getRadarBase(flooded), 0, 0);

  data.npcs.forEach((n) => {
    const nx = cx + n.def.x * scale;
    const ny = cy + n.def.z * scale;
    ctx.fillStyle = n.def.id === 'lotti' ? '#fbbf24' : '#34e0a1';
    ctx.beginPath(); ctx.arc(nx, ny, 2.8, 0, Math.PI * 2); ctx.fill();
  });
  const xNpcs = engine.mapFill?.extraNpcs;
  if (xNpcs) for (let i = 0; i < xNpcs.length; i++) {
    const n = xNpcs[i];
    ctx.fillStyle = '#34e0a1';
    ctx.beginPath(); ctx.arc(cx + n.def.x * scale, cy + n.def.z * scale, 2.3, 0, Math.PI * 2); ctx.fill();
  }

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
  dash: ['突進', 'Z', 'Dash'],
  main: ['主力', 'R', 'Main'],
  guard: ['格擋', 'X', 'Guard'],
  burst: ['爆氣奧義', 'T', 'Burst']
};
const BURST_SHORT_LABELS = { horizontal_square: '四方斬', starburst_stream: '星爆斬' };
const BURST_SHORT_LABELS_EN = { horizontal_square: 'Square', starburst_stream: 'Starburst' };
function showSkillCallout(name, color = '#5ab8ff') {
  const el = $('skill-callout');
  if (!el) return;
  el.textContent = name;
  el.style.setProperty('--sk-col', color);
  el.classList.add('show');
  clearTimeout(skillCalloutTimer);
  skillCalloutTimer = setTimeout(() => el.classList.remove('show'), 1750);
}
const SKILL_HUD = {
  dashLbl: $('sk-dash-lbl'),
  dashCd: $('sk-dash-cd'),
  dashBtn: $('sk-dash'),
  mainLbl: $('sk-main-lbl'),
  mainCd: $('sk-main-cd'),
  mainBtn: $('sk-main'),
  guardCd: $('sk-guard-cd'),
  guardBtn: $('sk-guard'),
  burstLbl: $('sk-burst-lbl'),
  burstBtn: $('sk-burst'),
  burstPct: $('sk-burst-pct'),
  burstRing: $('sk-burst-ring'),
  comboHud: $('combo-hud'),
  comboHits: $('combo-hits'),
  comboDmg: $('combo-dmg')
};
const _hudCache = Object.create(null);
function _resetHudCache() {
  for (const k in _hudCache) delete _hudCache[k];
  _radarState.dirty = true;
}
function _setHudText(key, el, val) {
  if (el && _hudCache[key] !== val) {
    _hudCache[key] = val;
    el.textContent = val;
  }
}

function updateSkillClusterHud(sk) {
  if (!sk) return;
  const eq = sk.equipped || DEFAULT_EQUIPPED_SKILLS;
  const cds = sk.cooldowns || {};
  const setSlot = (slot, lbl, cdEl, btn) => {
    const def = SWORD_SKILL_MAP[eq[slot]];
    if (lbl && def) {
      const txt = slot === 'burst'
        ? `[T] ${(lang === 'en' ? BURST_SHORT_LABELS_EN[def.id] : BURST_SHORT_LABELS[def.id]) || (lang === 'en' ? def.en : def.name.slice(-3))}`
        : (lang === 'en' ? def.en : def.name);
      _setHudText(`sk_lbl_${slot}`, lbl, txt);
    }
    const cdVal = cds[slot] || 0;
    const cooling = cdVal > 0.05;
    const cdInt = cooling ? Math.ceil(cdVal) : 0;
    if (cdEl) {
      const kHid = `sk_hid_${slot}`;
      if (_hudCache[kHid] !== !cooling) {
        _hudCache[kHid] = !cooling;
        cdEl.hidden = !cooling;
        btn?.classList.toggle('cooling', cooling);
      }
      if (cooling) _setHudText(`sk_cd_${slot}`, cdEl, String(cdInt));
    }
  };
  setSlot('dash', SKILL_HUD.dashLbl, SKILL_HUD.dashCd, SKILL_HUD.dashBtn);
  setSlot('main', SKILL_HUD.mainLbl, SKILL_HUD.mainCd, SKILL_HUD.mainBtn);
  setSlot('guard', null, SKILL_HUD.guardCd, SKILL_HUD.guardBtn);
  setSlot('burst', SKILL_HUD.burstLbl, null, SKILL_HUD.burstBtn);
  const guardOn = !!sk.guardActive;
  if (_hudCache.skGuard !== guardOn) {
    _hudCache.skGuard = guardOn;
    SKILL_HUD.guardBtn?.classList.toggle('active-guard', guardOn);
  }

  const pct = Math.max(0, Math.min(100, sk.burstPct || 0));
  if (_hudCache.burstPct !== pct) {
    _hudCache.burstPct = pct;
    if (SKILL_HUD.burstPct) SKILL_HUD.burstPct.textContent = `${pct}%`;
    if (SKILL_HUD.burstRing) SKILL_HUD.burstRing.style.strokeDashoffset = (SKILL_BURST_CIRC * (1 - pct / 100)).toFixed(2);
  }
  const burstReady = pct >= 100 && (cds.burst || 0) <= 0.05;
  if (_hudCache.burstReady !== burstReady) {
    _hudCache.burstReady = burstReady;
    SKILL_HUD.burstBtn?.classList.toggle('ready', burstReady);
  }

  const cHud = SKILL_HUD.comboHud;
  if (cHud) {
    const hits = sk.comboHits || 0;
    const showCombo = hits > 0;
    if (_hudCache.comboShow !== showCombo) {
      _hudCache.comboShow = showCombo;
      cHud.hidden = !showCombo;
    }
    if (showCombo) {
      _setHudText('comboHits', SKILL_HUD.comboHits, String(hits));
      _setHudText('comboDmg', SKILL_HUD.comboDmg, `${(sk.comboTotalDmg || 0).toLocaleString()} DMG`);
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
    /** Arriving somewhere: the name rises over the view. Held back while a panel covers it. */
    onPlaceTitle(title, line) {
      const box = $('place-title');
      let waits = 0;
      const rise = () => {
        if (document.querySelector('dialog[open]') && waits++ < 60) { placeTimer = setTimeout(rise, 250); return; }
        $('pt-name').textContent = title;
        $('pt-line').textContent = line || '';
        box.classList.add('show');
        placeTimer = setTimeout(() => box.classList.remove('show'), 4200);
      };
      clearTimeout(placeTimer);
      if (!box.classList.contains('show')) { rise(); return; }
      box.classList.remove('show'); // let the last name go before the next one comes
      placeTimer = setTimeout(rise, 700);
    },
    onInteractPrompt(txt, picked) {
      const near = txt ? talkTarget() : null;
      interactBtn.classList.toggle('talk', !!near);
      talk.hushBark(); // whoever was near before
      if (near) {
        interactBtn.textContent = say(`跟${near.name}說話`, `Talk to ${near.name}`);
        interactBtn.disabled = talk.open;
        interactBtn.classList.add('show');
        touchHud?.clearInteract();
        remark(near);
        return;
      }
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
      npcQuoteOverride = null;
      activeRiddle = null;
      openTalk();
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
        povBtn.title = lang === 'en'
          ? (isFirst ? 'In 1P — click for Third-Person (C)' : 'In 3P — click for First-Person (C)')
          : (isFirst ? '目前 1P，點擊切換第三人稱 (C)' : '目前 3P，點擊切換第一人稱 (C)');
        povBtn.setAttribute('aria-label', lang === 'en'
          ? (isFirst ? 'First-person active, switch to third-person' : 'Third-person active, switch to first-person')
          : (isFirst ? '目前第一人稱，點擊切換第三人稱' : '目前第三人稱，點擊切換第一人稱'));
        povBtn.classList.toggle('active', mode === 'first');
      }
    },
    onHudUpdate(d) {
      latestHud = d;
      const st = d.state;
      _setHudText('title', HUD.title, trTitle(st.title));
      _setHudText('lvCol', HUD.lvCol, `LV ${st.lv} · ${st.col.toLocaleString()} Col`);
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
      if (hpInt !== _lastHpInt || _hudCache.hpMax !== st.hpMax) {
        _lastHpInt = hpInt;
        _hudCache.hpMax = st.hpMax;
        HUD.hpText.textContent = `HP ${hpInt} / ${st.hpMax}`;
      }

      const oilTag = st.oilTimerMin > 0
        ? say(` · 防鏽 ${Math.ceil(st.oilTimerMin / 60)}h`, ` · Oiled ${Math.ceil(st.oilTimerMin / 60)}h`)
        : (WEAPONS[st.weaponId]?.antiRust ? say(' · 抗鹽氧化膜', ' · Rust-Proof') : say(' · 易鏽', ' · Uncoated'));
      _setHudText('dur', HUD.durText, say(`耐久 ${Math.round(st.durability)}%${oilTag}`, `DUR ${Math.round(st.durability)}%${oilTag}`));
      if (d.stamina && HUD.spFill && HUD.spText) {
        const spRatioStr = `scaleX(${Math.max(0, Math.min(1, d.stamina.sp / Math.max(1, d.stamina.max))).toFixed(3)})`;
        if (_hudCache.spScale !== spRatioStr) {
          _hudCache.spScale = spRatioStr;
          HUD.spFill.style.transform = spRatioStr;
        }
        const spEx = !!d.stamina.exhausted;
        if (_hudCache.spEx !== spEx) {
          _hudCache.spEx = spEx;
          HUD.spFill.classList.toggle('exhausted', spEx);
        }
        const loadStr = d.loadTier ? ` · ${d.loadTier.toUpperCase()}` : '';
        _setHudText('spText', HUD.spText, `SP ${d.stamina.sp}/${d.stamina.max}${loadStr}`);
      }

      const zDotCls = `zone-dot ${d.surface.safe ? '' : (d.surface.zone === 'labyrinth' ? 'danger' : 'field')}`;
      if (_hudCache.zDot !== zDotCls) {
        _hudCache.zDot = zDotCls;
        HUD.zDot.className = zDotCls;
      }
      _setHudText('zText', HUD.zText, trFrozen(d.surface.zoneZh));
      const wName = isEn() ? (WEATHER_EN[d.weather.id]?.name || d.weather.zh) : d.weather.zh;
      _setHudText('surf', HUD.surfText, say(
        `地表：${d.surface.surfaceZh} · μ=${(d.surface.effFriction || d.surface.friction).toFixed(2)} · ${d.weather.zh}`,
        `Surface: ${trFrozen(d.surface.surfaceZh)} · μ=${(d.surface.effFriction || d.surface.friction).toFixed(2)} · ${wName}`
      ));
      const q = engine.disc?.story?.tracked();
      const qTxt = q ? `${q.title}${q.more ? say(`（另有 ${q.more} 項）`, ` (+${q.more} more)`) : ''}|${q.text} · ${q.where}` : '';
      if (HUD.quest.dataset.txt !== qTxt) {
        HUD.quest.dataset.txt = qTxt;
        HUD.quest.hidden = !q;
        const [head, body = ''] = qTxt.split('|');
        const strong = document.createElement('b');
        strong.textContent = head;
        HUD.quest.replaceChildren(strong, body);
      }

      _setHudText('tideBadge', HUD.tideBadge, (UI_COPY[lang].phases && UI_COPY[lang].phases[d.tidePhase.id]) || d.tidePhase.zh);
      if (_hudCache.tideCol !== d.tidePhase.color) {
        _hudCache.tideCol = d.tidePhase.color;
        HUD.tideBadge.style.color = d.tidePhase.color;
        HUD.tideBadge.style.borderColor = d.tidePhase.color;
      }
      _setHudText('waterY', HUD.waterY, `${d.waterY.toFixed(1)} m`);
      _setHudText('hz', HUD.hz, `${Math.round(d.pillarHz)} Hz`);
      _setHudText('surgeMin', HUD.surgeMin, d.tidePhase.id === 'low_tide'
        ? say(`${d.minToSurge} 分`, `${d.minToSurge}m`)
        : (d.tidePhase.id === 'rising_surge' ? say('湧潮中!', 'SURGE!') : say('高潮期', 'High Tide')));
      const showDial = st.hasDial || st.world_flags.flag_f015_resonance_pipes_calibrated;
      const labHide = !showDial || d.tidePhase.id !== 'low_tide';
      if (_hudCache.labHide !== labHide) {
        _hudCache.labHide = labHide;
        HUD.labWrap.hidden = labHide;
      }
      if (showDial) _setHudText('labMin', HUD.labMin, say(`${d.labMinToSurge} 分`, `${d.labMinToSurge}m`));

      _setHudText('coords', HUD.coords, `X ${Math.round(d.pos.x)} · Y ${d.pos.y.toFixed(1)}m · Z ${Math.round(d.pos.z)} · ${d.fps || 60} FPS`);
      _setHudText('fillet', HUD.filletCnt, `×${st.items['item-f015-smoked-fjord-fillet'] || 0}`);
      _setHudText('oil', HUD.oilCnt, `×${st.items['item-f015-salt-bath-oil'] || 0}`);
      const falDis = !st.hasFalchion;
      if (_hudCache.falDis !== falDis) {
        _hudCache.falDis = falDis;
        HUD.falchion.disabled = falDis;
      }
      if (_hudCache.wepId !== st.weaponId) {
        _hudCache.wepId = st.weaponId;
        wepButtons.forEach((b) => b.classList.toggle('active', b.dataset.wep === st.weaponId));
      }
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
    warn.innerHTML = lang === 'en'
      ? '⚠ Failed to create 3D WebGL context (GPU memory may still be clearing after returning from the Boss chamber). Click <strong>Reload</strong> below to restore the 3D world.'
      : '⚠ 3D WebGL 畫面暫時無法建立（常見於剛從 Boss 廳返回時 GPU 資源尚未釋放）。請點擊下方 <strong>重新載入</strong> 恢復完整 3D 世界。';
    heroBox.prepend(warn);
  }
  const enterLbl = $('enter-world-label');
  if (enterLbl) enterLbl.textContent = lang === 'en' ? '↻ Reload Floor 15 3D World' : '↻ 重新載入第 15 層 3D 世界';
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
  if (prefs.radar && latestHud) drawRadar(latestHud, true);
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
const menuRow = row;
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
  const en = lang === 'en';
  const oilText = st.oilTimerMin > 0
    ? (en ? `Anti-Rust Oil ${Math.ceil(st.oilTimerMin / 60)}h` : `鹽浴防鏽 ${Math.ceil(st.oilTimerMin / 60)}h`)
    : (wep.antiRust ? (en ? 'Natural Rust-Proof Oxide' : '天然抗鹽氧化膜') : (en ? 'Uncoated (vulnerable to brine)' : '未塗防鏽油（鹽霧易鏽）'));
  const ownWep = wep.id === 'sword' ? HEROES[st.character]?.weapon : null;
  const wepName = ownWep ? (en ? ownWep.en : ownWep.name) : en ? (WEAPON_EN[wep.id]?.name || wep.en) : wep.name;
  const wepDmgLbl = en ? (WEAPON_EN[wep.id]?.dmgLabel || wep.dmgLabel) : wep.dmgLabel;
  const wepSkName = en ? (WEAPON_EN[wep.id]?.skillName || wep.skillName) : wep.skillName;
  const phaseName = en ? (PHASE_EN[engine.tidePhase.id] || engine.tidePhase.zh) : engine.tidePhase.zh;
  const weatherName = en ? (WEATHER_EN[WEATHERS[engine.weatherIdx].id]?.name || WEATHERS[engine.weatherIdx].zh) : WEATHERS[engine.weatherIdx].zh;

  return `<div class="character">
      <button type="button" data-action="storage" aria-label="${en ? 'Inspect equipment' : '檢視隨身裝備'}" class="figure-slot">${silhouette()}</button>
      <div class="char-stats">
        ${caption(`LV. ${st.lv}　·　${st.col.toLocaleString()} Col`)}
        <strong id="f15-player-name"></strong>
        <div class="char-title">${esc(trTitle(st.title))}</div>
        <div class="meter"><b style="width:${hpPct.toFixed(1)}%"></b></div>
        <div class="meter-cap">HP　${Math.round(st.hp)} / ${st.hpMax}</div>
        <div class="meter xp"><b style="width:${expPct.toFixed(1)}%"></b></div>
        <div class="meter-cap">EXP　${Math.round(st.exp)} / ${st.expNext}</div>
        <div class="meter dur"><b style="width:${durPct.toFixed(1)}%"></b></div>
        <div class="meter-cap">${en ? 'DUR' : '耐久'}　${Math.round(st.durability)}%　·　${oilText}</div>
        <p class="char-zone">${surf.safe ? (en ? 'Safe Zone' : '圈內安全區') : (en ? 'Field / Danger Zone' : '圈外危險區')}　·　${esc(trFrozen(surf.zoneZh))}（μ=${(surf.effFriction || surf.friction).toFixed(2)}）</p>
      </div>
    </div>
    ${row('storage', esc((en ? HEROES[st.character]?.en : HEROES[st.character]?.name) || ''), en ? 'Playable hero · change in Equipment' : '目前角色 · 到「裝備」更換', 'storage')}
    ${row('storage', esc(wepName), en ? `Equipped Weapon · ${wepDmgLbl}` : `目前武器 · ${wep.dmgLabel}`, 'storage')}
    ${row('skills', esc(wepSkName), en ? `Skill DMG ${wep.skillDmg} · Shell Break ×${wep.shellBonus.toFixed(2)}` : `劍技傷害 ${wep.skillDmg} · 破殼 ×${wep.shellBonus.toFixed(2)}`, 'skills')}
    ${row('journal', en ? 'Quests & World Flags' : '任務與世界旗標', en ? `${doneQuests} / ${Object.keys(QUEST_CATALOG).length} Quests Completed · ${onFlags} / ${Object.keys(st.world_flags).length} World Flags` : `已完成 ${doneQuests} / ${Object.keys(QUEST_CATALOG).length} 劇本 · ${onFlags} / ${Object.keys(st.world_flags).length} World Flags`, 'journal')}
    ${row('tools', en ? `Tide Observatory · ${esc(phaseName)}` : `潮汐觀測 · ${esc(engine.tidePhase.zh)}`, en ? `Water ${engine.waterY.toFixed(1)}m · Pillar ${Math.round(engine.pillarHz)} Hz · ${esc(weatherName)}` : `水位 ${engine.waterY.toFixed(1)}m · 鋼柱 ${Math.round(engine.pillarHz)} Hz · ${esc(WEATHERS[engine.weatherIdx].zh)}`, 'wave')}`;
}

function renderHeroes() {
  const en = lang === 'en', now = engine.state.character;
  const rows = Object.values(HEROES).map((h) => {
    const busy = engine.heroLoading === h.id, current = now === h.id;
    const sub = busy ? (en ? 'Loading… you can keep playing' : '載入中…可以先繼續遊玩')
      : `${current ? (en ? 'Playing · ' : '使用中　') : ''}${en ? h.descEn : h.desc}`;
    return row(`hero-${h.id}`, esc(en ? h.en : h.name), esc(sub), current ? 'check' : 'next', current, !!engine.heroLoading);
  }).join('');
  return caption(en ? 'PLAYABLE HERO' : '選擇角色　/　PLAYABLE HERO') + rows;
}

function renderStorage() {
  const st = engine.state;
  const en = lang === 'en';
  const wepRows = Object.values(WEAPONS).map((w) => {
    const locked = w.id === 'falchion' && !st.hasFalchion;
    const current = st.weaponId === w.id;
    const plus = enhanceLevel(st.forge, w.id);
    const own = w.id === 'sword' ? HEROES[st.character]?.weapon : null; // carried in place of the floor's sword, same strength
    const wName = own ? (en ? own.en : own.name) : en ? (WEAPON_EN[w.id]?.name || w.en) : w.name;
    const wDmg = en ? (WEAPON_EN[w.id]?.dmgLabel || w.dmgLabel) : w.dmgLabel;
    const sub = locked
      ? (en ? 'Locked · Defeat Floor Boss Crassus (Last Attack Bonus)' : '尚未持有 · 擊敗守層 Boss 克萊斯（LA 專屬獎勵）')
      : (en ? `${current ? 'Equipped · ' : ''}${wDmg} · Base ${Math.round(w.baseDmg * enhanceMult(plus))}` : `${current ? '已裝備　' : ''}${w.dmgLabel} · 基礎 ${Math.round(w.baseDmg * enhanceMult(plus))}`);
    return row(`equip-${w.id}`, `${esc(wName)}${plus ? ` +${plus}` : ''}`, sub, current ? 'check' : (locked ? 'seal' : 'next'), current, locked);
  }).join('');

  const itemRows = Object.values(ITEMS).map((it) => {
    let status = '';
    let action = `item-${it.id}`;
    let mark = 'next';
    let current = false;
    if (it.id === 'item-f015-hemp-cleat-boots') {
      current = st.hasBoots;
      status = st.hasBoots ? (en ? 'Equipped · Wet grip ≥ 0.56' : '已裝備 · 濕地防滑 ≥ 0.56') : (en ? 'Not owned · Tobias or Lotti’s quest' : '未持有 · 托比亞斯購買 / 洛緹支線');
      mark = st.hasBoots ? 'check' : 'next';
    } else if (it.id === 'item-f015-brine-mist-coat') {
      current = st.hasCoat;
      status = st.hasCoat ? (en ? 'Equipped · Water drag only -6%' : '已裝備 · 水中移速僅 -6%') : (en ? 'Not owned · Tailor or buy in Saltledge' : '未持有 · 索爾特崖訂製 / 購買');
      mark = st.hasCoat ? 'check' : 'next';
    } else if (it.id === 'item-f015-tide-gauge-dial') {
      current = st.hasDial;
      status = st.hasDial ? (en ? 'Equipped · Shows early sluice countdown' : '已裝備 · HUD 顯示海閘倒數') : (en ? 'Not owned · Reward from Heinz’s quest' : '未持有 · 完成海因茨支線贈送');
      mark = st.hasDial ? 'check' : 'next';
    } else if (it.id === 'item-f015-tide-cleaver-falchion') {
      current = st.hasFalchion;
      status = st.hasFalchion ? (en ? 'Owned · Press 4 or equip above' : '已持有 · 按 4 鍵或上方裝備') : (en ? 'Not owned · Crassus Last Attack Bonus' : '未持有 · Boss 克萊斯 LA 獎勵');
      mark = st.hasFalchion ? 'check' : 'seal';
    } else if (it.id === 'item-f015-smoked-fjord-fillet') {
      const cnt = st.items[it.id] || 0;
      status = en ? `Owned ×${cnt} · ${cnt > 0 ? 'Click to eat (+380 HP)' : 'Restock from Tobias'}` : `持有 ×${cnt} · ${cnt > 0 ? '點擊立刻食用 (+380 HP)' : '可向托比亞斯補給'}`;
      action = cnt > 0 ? 'use-fillet' : `item-${it.id}`;
    } else if (it.id === 'item-f015-salt-bath-oil') {
      const cnt = st.items[it.id] || 0;
      status = en ? `Owned ×${cnt} · ${cnt > 0 ? 'Click to coat weapon' : 'Buy from Klaus or Tobias'}` : `持有 ×${cnt} · ${cnt > 0 ? '點擊立刻塗抹防鏽油' : '可向克勞斯或托比亞斯購買'}`;
      action = cnt > 0 ? 'use-oil' : `item-${it.id}`;
    }
    return row(action, `${esc(en ? it.en : it.name)} <em class="f15-tag">${esc(it.rarity)}</em>`, status, mark, current);
  }).join('');

  const matsHtml = Object.entries(MATERIALS).map(([k, m]) => {
    const qty = st.materials[k] || 0;
    const mName = en ? (MATERIAL_EN[k]?.name || m.name) : m.name;
    const mDesc = en ? (MATERIAL_EN[k]?.desc || m.desc) : m.desc;
    return `<span class="f15-chip${qty > 0 ? ' on' : ''}" title="${esc(mDesc)}">${esc(mName)} ×${qty}</span>`;
  }).join('');

  return `${renderHeroes()}
    ${caption(en ? 'WEAPONS / PURE PHYSICAL' : '武器切換　/　PURE PHYSICAL')}
    ${wepRows}
    ${caption(en ? 'FLOOR 15 SIGNATURE ITEMS (6)' : '第 15 層 6 件專屬原創物產')}
    ${itemRows}
    ${caption(en ? 'GATHERED & MONSTER MATERIALS' : '野外採集與怪物掉落素材')}
    <div class="f15-chip-grid">${matsHtml}</div>`;
}

function renderItemDetail() {
  const it = ITEMS[activeItemId];
  const en = lang === 'en';
  if (!it) return `<p>${en ? 'Item data not found.' : '查無物產資料。'}</p>`;
  const st = engine.state;
  let owned = '';
  if (it.id === 'item-f015-hemp-cleat-boots') owned = st.hasBoots ? (en ? 'Equipped' : '已裝備') : (en ? 'Not owned (Tobias 1,450 Col or Lotti’s peaceful relocation)' : '未持有（東岸托比亞斯 1,450 Col 或洛緹和平誘遷贈送）');
  else if (it.id === 'item-f015-brine-mist-coat') owned = st.hasCoat ? (en ? 'Equipped (Max HP +60)' : '已裝備（HP 上限 +60）') : (en ? 'Not owned (Tobias 4,800 Col, or Fen Leather ×3 + 1,900 Col)' : '未持有（東岸托比亞斯 4,800 Col 或 沼澤韌革×3 + 1,900 Col 訂製）');
  else if (it.id === 'item-f015-tide-gauge-dial') owned = st.hasDial ? (en ? 'Equipped (9m15s early sluice countdown active)' : '已裝備（已啟用海閘提早 9m15s 倒數）') : (en ? 'Not owned (Reward from Heinz’s quest)' : '未持有（完成海因茨支線《聽鐘的測潮人》贈送）');
  else if (it.id === 'item-f015-tide-cleaver-falchion') owned = st.hasFalchion ? (en ? 'Owned (Rust-proof · equip in Weapons)' : '已持有（免疫鹽蝕 · 可於武器欄切換）') : (en ? 'Not owned (Crassus Last Attack Bonus)' : '未持有（於 Boss 戰擊破斷潮重螯・克萊斯獲得 LA 獎勵）');
  else owned = en ? `Owned: ×${st.items[it.id] || 0}` : `持有數量：×${st.items[it.id] || 0}`;

  return `<div class="f15-card">
      <div class="f15-card-head"><strong>${esc(en ? it.en : it.name)}</strong><span class="f15-tag">${esc(it.rarity)}</span></div>
      <div class="f15-en">${esc(en ? it.name : it.en)}</div>
      <p>${esc(en ? (CORE_ITEM_DESC_EN[it.id] || it.desc) : it.desc)}</p>
      <div class="f15-meta-line">${en ? `Base Price: ${it.basePrice.toLocaleString()} Col · Status: ${owned}` : `基準價：${it.basePrice.toLocaleString()} Col　·　狀態：${owned}`}</div>
    </div>
    ${it.id === 'item-f015-smoked-fjord-fillet' && (st.items[it.id] || 0) > 0 ? row('use-fillet', en ? 'Eat Smoked Fjord-Salt Fillet Now' : '立刻食用煙燻峽鹽魚排', en ? 'Restores 380 HP and grants Warmth' : '回復 380 HP 並附加驅寒穩息', 'check') : ''}
    ${it.id === 'item-f015-salt-bath-oil' && (st.items[it.id] || 0) > 0 ? row('use-oil', en ? 'Apply Salt-Bath Anti-Rust Oil Now' : '立刻塗抹鹽浴回火防鏽油', en ? 'Negates Floor 15 1.20× salt-spray corrosion' : '抵消第 15 層 1.20× 鹽霧腐蝕', 'check') : ''}
    ${row('warp-saltledge', en ? 'Warp to Saltledge (Tobias’s Caravan)' : '傳送至東岸索爾特崖（托比亞斯商隊）', canWarpToLandmark('saltledge') ? (en ? 'Restock supplies, tailor coat & buy cleat boots' : '補給物產、訂製防潮大衣與防滑縛鞋') : (en ? '🔒 Visit on foot once to unlock fast travel (S13)' : '🔒 須先親自抵達探索後解鎖傳送（S13 規則）'), canWarpToLandmark('saltledge') ? 'map' : 'seal', false, !canWarpToLandmark('saltledge'))}
    ${row('warp-smithy', en ? 'Warp to Brine-Smithy Row (Klaus’s Forge)' : '傳送至鹽崖鍛造街（克勞斯工坊）', en ? 'Repair weapons, buy oil & 24h salt-bath temper' : '修繕磨刃、購買防鏽油與 24h 鹽浴回火', 'map')}`;
}

function renderSkills() {
  const st = engine.state;
  const en = lang === 'en';
  const wep = WEAPONS[st.weaponId] || WEAPONS.hammer;
  const eq = st.equippedSkills || DEFAULT_EQUIPPED_SKILLS;
  const burstPct = Math.round(engine.burstEnergy || 0);

  const slotCards = ['dash', 'main', 'guard', 'burst'].map((slot) => {
    const def = SWORD_SKILL_MAP[eq[slot]];
    const [slotZh, keyTxt, slotEn] = SLOT_META[slot];
    return `<div class="f15-slot-card" style="--sk-col:${def?.color || '#5ab8ff'}">
      <small>[${keyTxt}] ${en ? slotEn : slotZh}${slot === 'burst' ? (en ? ` · Burst ${burstPct}%` : ` · 爆氣 ${burstPct}%`) : ''}</small>
      <strong>${esc(def ? (en ? def.en : def.name) : (en ? 'Empty' : '未裝備'))}</strong>
    </div>`;
  }).join('');

  const swordSkillRows = SWORD_SKILLS.map((sk) => {
    const isEq = eq[sk.slot] === sk.id;
    const [slotZh, keyTxt, slotEn] = SLOT_META[sk.slot];
    const hitInfo = sk.hits?.length
      ? (en ? `${sk.hits.length} hits · Total ×${sk.hits.reduce((a, h) => a + h.mult, 0).toFixed(2)}` : `${sk.hits.length} 段 · 合計 ×${sk.hits.reduce((a, h) => a + h.mult, 0).toFixed(2)}`)
      : (en ? `-${Math.round((1 - (sk.factor ?? 0.3)) * 100)}% DMG · Parry ${sk.parryWindow}s` : `減傷 ${Math.round((1 - (sk.factor ?? 0.3)) * 100)}% · 彈反 ${sk.parryWindow}s`);
    return `<div class="f15-skill-row${isEq ? ' equipped' : ''}" style="--sk-col:${sk.color}">
      <div class="f15-skill-info">
        <strong>${esc(en ? sk.en : sk.name)} <em class="f15-tag">${en ? slotEn : slotZh} [${keyTxt}]</em></strong>
        <small>${esc(en ? (CORE_SKILL_DESC_EN[sk.id] || sk.desc) : sk.desc)} (${hitInfo} · CD ${sk.cd}s)</small>
      </div>
      <div class="f15-skill-btns">
        <button type="button" class="f15-shop-btn buy" data-action="equipskill-${esc(sk.id)}" ${isEq ? 'disabled' : ''}>${isEq ? (en ? 'Equipped' : '使用中') : (en ? 'Equip' : '裝備')}</button>
        ${exploring() ? `<button type="button" class="f15-shop-btn sell" data-action="demoskill-${esc(sk.id)}">${en ? 'Demo' : '示範'}</button>` : ''}
      </div>
    </div>`;
  }).join('');

  const skillRows = Object.values(WEAPONS).map((w) => {
    const locked = w.id === 'falchion' && !st.hasFalchion;
    const current = st.weaponId === w.id;
    const wName = en ? (WEAPON_EN[w.id]?.name || w.en) : w.name;
    const wSk = en ? (WEAPON_EN[w.id]?.skillName || w.skillName) : w.skillName;
    const sub = locked
      ? (en ? `${wName} (Locked) · Base ${w.baseDmg}` : `${w.name}（尚未解鎖） · 基礎 ${w.baseDmg}`)
      : (en ? `${wName} · Base ${w.baseDmg} · Shell ×${w.shellBonus.toFixed(2)} · CD ${w.cooldown.toFixed(2)}s` : `${w.name} · 基礎 ${w.baseDmg} · 破殼 ×${w.shellBonus.toFixed(2)} · 冷卻 ${w.cooldown.toFixed(2)}s`);
    return row(`equip-${w.id}`, esc(wSk), sub, current ? 'check' : (locked ? 'seal' : 'skills'), current, locked);
  }).join('');

  return `${caption(en ? 'EQUIPPED SWORD SKILLS (SYNCED WITH CLUSTER & HOTKEYS)' : '目前裝備的四槽劍技（右下圓鈕與快捷鍵同步）')}
    <div class="f15-slot-grid">${slotCards}</div>
    ${exploring() ? row('warp-training_grounds', en ? 'Warp to Brinehold Training Grounds' : '傳送至「布萊恩港・劍技訓練場」', en ? '3 armored dummies inside the safe zone for free skill & combo practice' : '3 座黃金甲冑訓練木人 · 安全圈內自由試招與連擊計傷', 'sword') : ''}
    ${caption(en ? 'SAO SWORD SKILL LIBRARY (EQUIP OR CLICK DEMO)' : 'SAO 劍技庫（可自由裝備並點擊「示範」立即出招）')}
    ${swordSkillRows}
    ${caption(en ? `EQUIPPED WEAPON: ${esc(WEAPON_EN[wep.id]?.name || wep.en)} · SWITCH WEAPON` : `目前武器：${esc(wep.name)} · 切換對應武器`)}
    ${skillRows}
    ${caption(en ? 'QUICK CONSUMABLES' : '即時補給與迴避快捷鍵')}
    ${row('use-fillet', en ? '[F] Smoked Fjord-Salt Fillet' : '[F] 索爾特崖煙燻魚排', en ? `Left ×${st.items['item-f015-smoked-fjord-fillet'] || 0} · Restores 380 HP` : `剩餘 ×${st.items['item-f015-smoked-fjord-fillet'] || 0} · 回復 380 HP`, 'next', false, (st.items['item-f015-smoked-fjord-fillet'] || 0) <= 0)}
    ${row('use-oil', en ? '[G] Salt-Bath Anti-Rust Oil' : '[G] 鹽浴回火防鏽油', en ? `Left ×${st.items['item-f015-salt-bath-oil'] || 0} · Protects blade from salt wear` : `剩餘 ×${st.items['item-f015-salt-bath-oil'] || 0} · 保護武器免受鹽蝕`, 'next', false, (st.items['item-f015-salt-bath-oil'] || 0) <= 0)}`;
}

function renderJournal() {
  const st = engine.state;
  const en = lang === 'en';
  const order = { active: 0, available: 1, completed: 2 };
  const questKeys = Object.keys(QUEST_CATALOG).filter((qk) => st.quests[qk]).sort((a, b) => order[st.quests[a].status] - order[st.quests[b].status]);
  const questHtml = questKeys.map((qk) => {
    const meta = QUEST_CATALOG[qk];
    const qs = st.quests[qk];
    const outer = engine.disc?.story?.note(qk);
    const cq = en ? CORE_QUEST_EN[qk] : null;
    const dq = en ? DISC_QUESTS_EN[qk] : null;
    const qType = en ? (cq?.type || (dq ? `Outer · ${dq.type}` : meta.type)) : meta.type;
    const qTitle = en ? (cq?.title || dq?.title || meta.en || meta.title) : meta.title;
    const dqDef = en ? DISC_QUEST_MAP.get(qk) : null;
    const dqFolk = dqDef ? FOLK_EN[dqDef.giver] : null;
    const qGiver = en ? (cq?.giver || (dqFolk ? `${dqFolk[0]} (${dqFolk[1]})` : meta.giver)) : meta.giver;
    const qSummary = en ? (cq?.summary || dq?.summary || meta.summary) : meta.summary;
    const qObjs = en ? (cq?.objectives || (dq ? dq.steps.map((s) => s.obj) : meta.objectives)) : meta.objectives;
    const badgeCls = qs.status === 'completed' ? 'done' : (qs.status === 'active' ? 'active' : '');
    const badgeTxt = en
      ? (qs.status === 'completed' ? 'Completed' : (qs.status === 'active' ? 'Active' : 'Available'))
      : (qs.status === 'completed' ? '已完成' : (qs.status === 'active' ? '進行中' : '可接取'));
    let extraNote = '';
    if (outer) {
      extraNote = `<div class="f15-progress">${esc(outer.text)}</div>${outer.warp && exploring() ? row(`warp-disc_${outer.warp}`, en ? `Go to ${esc(outer.name)}` : `前往${esc(outer.name)}`, en ? 'Fast Travel' : '快速傳送', 'map') : ''}`;
    } else if (qk === 'bell_listener' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">${en ? `Resonance pipes placed: ${qs.pipes.filter(Boolean).length} / 3` : `目前水位管進度：${qs.pipes.filter(Boolean).length} / 3`}</div>`;
    } else if (qk === 'salt_convoy' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">${en ? `Chosen route: ${qs.choice === 'A' ? `Branch A Canyon Convoy (crustaceans cleared ${qs.canyonKills || 0}/3)` : 'Branch B Re-Strand Main Cables (need Ore ×2 + Fen Leather ×2)'}` : `選擇路線：${qs.choice === 'A' ? `分支 A 底谷搶運（擊破甲獸 ${qs.canyonKills || 0}/3）` : '分支 B 重絞主鋼索（需精鋼×2＋韌革×2）'}`}</div>`;
    } else if (qk === 'tide_niche_keeper' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">${en ? `South ${qs.southInspected ? '✓' : '·'} | North Rope ${qs.northRopeFound ? '✓' : '·'} | Central ${qs.centralResolved ? '✓' : '·'}` : `南龕 ${qs.southInspected ? '✓' : '·'} ｜ 北龕繩索 ${qs.northRopeFound ? '✓' : '·'} ｜ 中央龕 ${qs.centralResolved ? '✓' : '·'}`}</div>`;
    } else if (qk === 'bazaar_delivery' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">${en ? (qs.delivered ? 'Delivered to Tobias in Saltledge · Return to Felix at Sea-Breeze Bazaar' : 'Bring the express salt crate to Tobias in Saltledge') : (qs.delivered ? '已送達東岸托比亞斯 · 請返回西崖海風市集回報費利克斯' : '請攜帶急件鹽箱前往東岸索爾特崖對話托比亞斯')}</div>`;
    } else if (qk === 'windmill_sync' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">${en ? `Windmill sync: ${qs.synced ? 'Complete' : 'Head to Windmill Saltworks (X 218, Z 4) for the Timing Bar'}` : `風車轉速校準：${qs.synced ? '已完成' : '前往東台風車鹽田鎮（X 218, Z 4）操作時機條機關'}`}</div>`;
    } else if (qk === 'ruin_valves' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">${en ? `NW Sluice lamp array: ${qs.solved ? 'Pressure released' : 'Head to NW Old Sluice Ruins (X -115, Z -204) for the 3×3 Lights Out'}` : `北西古閘燈陣：${qs.solved ? '已洩壓' : '前往北西古閘遺跡（X -115, Z -204）破解 3×3 燈陣'}`}</div>`;
    } else if (qk === 'smuggler_vault' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">${en ? `Smuggler cipher chest: ${qs.opened ? 'Unlocked' : 'Head to Reef-Cove Wharf (X -208, Z 162) to crack the 1A2B lock'}` : `走私鹽庫鐵箱：${qs.opened ? '已解鎖' : '前往礁灣漁村碼頭（X -208, Z 162）破解 1A2B 暗號'}`}</div>`;
    } else if (qk === 'twin_beacon' && qs.status === 'active') {
      extraNote = `<div class="f15-progress">${en ? `Twin-Beacon bell: ${qs.chimed ? 'Harmonized' : 'Head to SE Cape Great Lighthouse (X 221, Z 208) for the 4-tone sequence'}` : `雙岬燈塔潮鐘：${qs.chimed ? '已和聲' : '前往南東岬角大燈塔（X 221, Z 208）敲響 4 音順序鐘'}`}</div>`;
    }
    return `<div class="f15-card">
      <div class="f15-card-head">
        <div><span class="f15-badge ${badgeCls}">${badgeTxt}</span><span class="f15-tag">${esc(qType)}</span></div>
        <small>${esc(qGiver)}</small>
      </div>
      <h3>${esc(qTitle)}</h3>
      <p>${esc(qSummary)}</p>
      ${extraNote}
      <ul class="f15-obj">${qObjs.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>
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

  const eggs = countEasterEggs(st);
  const eggsHtml = `<div class="f15-card"><ul class="f15-obj">${eggs.list.map((e) => (e.found
    ? `<li><b>${esc(en ? e.titleEn : e.titleZh)}</b></li>`
    : `<li>${esc(en ? `Unheard: ${e.hintEn}` : `未聽過：${e.hintZh}`)}</li>`)).join('')}</ul></div>`;

  return `${caption(en ? 'SHARED QUEST LOG (S15 · ONE-TIME REWARD PROTECTION)' : '共用任務日誌同步（S15 · 跨分頁安全防重複領獎）')}
    ${qlSummary}
    ${caption(en ? `LIFE SKILLS (S17) · Gathering Lv.${lsGatherLv} / Brewing Lv.${lsBrewLv} / Smithing Lv.${lsForgeLv}` : `生活技能熟練度（S17）· 採集 Lv.${lsGatherLv} / 調製 Lv.${lsBrewLv} / 鍛造 Lv.${lsForgeLv}`)}
    ${caption(en ? `FLOOR 15 QUESTS (${Object.keys(QUEST_CATALOG).length} CORE, COMMUNITY & OUTER SCRIPTS)` : `第 15 層 ${Object.keys(QUEST_CATALOG).length} 條核心、共創與外環探索劇本`)}
    ${questHtml}
    ${caption(en ? `ODDITIES HEARD ${eggs.found}/${eggs.total}` : `聽過的怪事 ${eggs.found}／${eggs.total}`)}
    ${eggsHtml}
    ${caption(devMode ? (en ? 'WORLD FLAGS (DEV MODE · TAB ONLY)' : 'WORLD FLAGS（開發模式 · 僅分頁暫存 / Tab only）') : (en ? 'WORLD FLAGS (SHARED AINCRAD SAVE)' : 'WORLD FLAGS（已存入艾恩葛朗特共用存檔）'))}
    <div class="f15-chip-grid">${flagsHtml}</div>
    ${caption(en ? 'MORE' : '延伸查閱')}
    ${row('rumors', en ? 'Tidemark Inn Tavern Rumors' : '潮痕亭酒館異聞錄', en ? 'Three half-true tales & clues circulating around Brinehold' : '布萊恩港流傳的三則真假秘聞與伏筆', 'rumor')}
    ${row('help', en ? 'Controls & Guide' : '操作手冊', en ? 'Movement, combat, tides, and menu hotkeys' : '移動、戰鬥、潮汐與選單快捷鍵', 'help')}`;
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
  const en = lang === 'en';
  const names = [
    ['布萊恩港', -94, 2], ['鍛造街', -98, -30], ['潮鐘樓', -88, 24], ['西渡口', -66, 9], ['東渡口', 66, 14],
    ['索爾特崖採鹽村', 88, -6], ['高架木橋', 61, -72], ['錨石站', 58, -124], ['海門要塞', 0, -124],
    ['沉潮海閘塔', 0, -170], ['鋼柱潮穴', 0, 82], ['淬火窖', -50, 50], ['鹽沼', -100, 92],
    ['西崖棧道', -62, -58], ['東崖棧道', 62, 24], ['低潮堤道', -4, 26]
  ].map(([t, x, z]) => mapLabel(mapX(x), mapY(z), en ? (GORGE_LABEL_EN[t] || t) : t, en ? 7.6 : 8.4)).join('');
  return `<svg class="fjord-chart fjord-chart-gorge" viewBox="0 0 ${W} ${H + 40}" role="img" aria-label="${en ? 'Core gorge roads and landmarks chart' : '峽灣核心區道路與據點詳圖'}">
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
    ${(en
      ? [['street', 'Street'], ['track', 'Dirt'], ['stairs', 'Stairs'], ['causeway', 'Causeway'], ['deck', 'Deck'], ['cable', 'Cable']]
      : [['street', '街道'], ['track', '黃土車道'], ['stairs', '石階'], ['causeway', '低潮堤道'], ['deck', '木棧道'], ['cable', '懸索']]
    ).map(([kind, t], i) => {
      const [c, w, d] = ROAD_STYLE[kind];
      return `<path d="M${10 + i * 58} ${H + 12} h13" stroke="${c}" stroke-width="${w * 1.5}"${d ? ` stroke-dasharray="${d.join(' ')}"` : ''}/><text x="${26 + i * 58}" y="${H + 15}" style="font-size:7.6px;fill:#e2e8f0">${t}</text>`;
    }).join('')}
    ${(en
      ? [['#fbbf24', 'Niche'], ['#fde047', 'Chest'], ['#7dd3fc', 'Gather'], ['#fb923c', 'Sunken Iron'], ['#c4b5fd', 'Lore'], ['#5eead4', 'Facility']]
      : [['#fbbf24', '石龕'], ['#fde047', '寶箱'], ['#7dd3fc', '採集點'], ['#fb923c', '沉鐵（退潮）'], ['#c4b5fd', '遺跡故事'], ['#5eead4', '設施']]
    ).map(([c, t], i) =>
      `<circle cx="${16 + i * 58}" cy="${H + 28}" r="3" fill="${c}"/><text x="${22 + i * 58}" y="${H + 31}" style="font-size:7.6px;fill:#e2e8f0">${t}</text>`).join('')}
  </svg>`;
}

const mapContext = () => ({ disc: engine.disc, landmarks: LANDMARKS, canWarp: canWarpToLandmark, pos: engine.playerPos, yaw: engine.playerYaw, waterY: engine.waterY });

function renderMap() {
  const en = lang === 'en';
  const curZone = engine.currentSurface.zone;
  const disc = engine.disc?.ready ? engine.disc : null;
  const discRows = disc ? Object.entries(discGroups(disc)).map(([title, list]) => `${caption(title)}<div class="f15-route">${list.map((p) => {
    const pName = en ? (OUTER_PLACE_NAMES_EN[p.id] || p.name) : p.name;
    const pNote = en ? (p.noteEn || p.note) : p.note;
    const meta = en ? `Elev. ${p.elev} m · ${p.safe ? 'Safe Zone' : 'Wilds'} · ${pNote}` : `海拔 ${p.elev} m · ${p.safe ? '安全圈' : '圈外'} · ${p.note}`;
    return row(`warp-disc_${p.id}`, esc(pName), esc(meta), 'next', p.zone === curZone);
  }).join('')}</div>`).join('') : '';
  const rows = Object.values(LANDMARKS).filter((lm) => !lm.disc).map((lm) => {
    const level = engine.exploration?.levelForLocal?.(lm.zone) || (lm.safe ? 'visited' : 'hidden');
    const canTravel = lm.zone === 'brinehold' || (engine.exploration?.canTravelToLocal?.(lm.zone) ?? true);
    const expBadge = en
      ? (level === 'visited' ? 'Visited' : (level === 'charted' ? 'Charted · Unvisited' : 'Unexplored'))
      : (level === 'visited' ? '已到訪' : (level === 'charted' ? '已購圖・未到訪' : '未探索'));
    const tag = en
      ? `${lm.safe ? `+${lm.elev}m Safe` : `+${lm.elev}m Field`} · ${expBadge}`
      : `${lm.safe ? `+${lm.elev}m 安全` : `+${lm.elev}m 圈外`} · ${expBadge}`;
    const lmName = en ? (LANDMARK_EN[lm.id]?.name || lm.name) : lm.name;
    const lmNote = en ? (LANDMARK_EN[lm.id]?.note || lm.note) : lm.note;
    return row(`warp-${lm.id}`, esc(lmName), `${tag} · ${esc(lmNote)}`, canTravel ? 'next' : 'seal', lm.zone === curZone, !canTravel);
  }).join('');

  return `${caption(en ? 'FLOOR 15 FULL MAP (8.6 KM DIAMETER)' : '第 15 層全圖（直徑 8.6 公里）')}
    ${discMapHtml(mapContext())}
    ${caption(en ? 'CORE GORGE DETAIL (ROADS, CATWALKS & POIS)' : '峽灣核心區詳圖（道路、棧道與全部據點）')}
    ${gorgeChartSvg()}
    ${row('boss', en ? 'Sunken Sluice Top · Crassus the Tide-Breaker' : '沉潮海閘塔頂層 · 斷潮重螯・克萊斯', en ? 'Enter the Floor Boss Arena directly (keeps current save & gear)' : '直接進入守層 Boss 決戰廳（保留目前存檔與裝備）', 'sword')}
    ${caption(en ? `CORE GORGE FAST TRAVEL (${Object.values(LANDMARKS).filter((lm) => !lm.disc).length} LANDMARKS · VISIT ON FOOT TO UNLOCK)` : `核心峽谷 ${Object.values(LANDMARKS).filter((lm) => !lm.disc).length} 大地標快速傳送（S13 探索資格：僅限親自到訪區域）`)}
    <div class="f15-route">${rows}</div>
    ${discRows}
    <p class="f15-footnote">${en ? `Position X ${Math.round(engine.playerPos.x)}  Y ${engine.playerPos.y.toFixed(1)}m  Z ${Math.round(engine.playerPos.z)} · Tide ${engine.waterY.toFixed(1)}m` : `目前座標 X ${Math.round(engine.playerPos.x)}　Y ${engine.playerPos.y.toFixed(1)}m　Z ${Math.round(engine.playerPos.z)}　·　水位 ${engine.waterY.toFixed(1)}m`}</p>`;
}

/** S45: what the shared almanac says right now, and the way back to it after a weather picked by hand. */
function almanacRow(en) {
  const day = engine.towerDay;
  if (!engine.almanac?.enabled || !day) return '';
  const k = en ? 1 : 0;
  const time = new Date(engine.almanac.now()).toLocaleTimeString('en-GB', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' });
  const today = [SEASON_NAMES[day.season]?.[k], ...day.holidays.map((id) => HOLIDAY_NAMES[id]?.[k])].filter(Boolean).join(' · ');
  const next = engine.weatherAuto ? engine.almanac.minutesUntil((id) => id !== day.id) : null;
  const note = engine.weatherAuto
    ? (next ? (en ? `Next change in about ${next} min` : `約 ${next} 分鐘後換天氣`) : (en ? 'Shared by the whole tower' : '全塔同一份天氣'))
    : (en ? 'Weather picked by hand · tap to follow the tower again' : '目前是手動天氣 · 點一下恢復跟隨');
  return row('almanac-follow', en ? `Tower Almanac · ${today}` : `全塔曆書 · ${today}`, en ? `Tower time ${time} · ${note}` : `塔內時間 ${time} · ${note}`, 'globe');
}

function renderTools() {
  const en = lang === 'en';
  const perf = window.__floor015Stats || {};
  const w = WEATHERS[engine.weatherIdx];
  const curTide = engine.tidePhase.id;
  const tidePresets = en ? [
    ['lowest', 'Lowest (0.2m)', 'Quench-Vault'],
    ['warn20', '20m Warning', 'Double Bell'],
    ['surge', 'Tidal Bore', 'Surge Alert'],
    ['high', 'High Tide (18m)', 'Cableway Only']
  ] : [
    ['lowest', '最低潮 (0.2m)', '開淬火室'],
    ['warn20', '急漲前 20m', '雙響促鐘'],
    ['surge', '怒潮白浪牆', '湧潮警戒'],
    ['high', '滿潮 (18m)', '吊籠限定']
  ];
  const speeds = en ? [
    [0, 'Pause'], [1, '1× Real'], [30, '30× Default'], [60, '60× Explore'], [300, '300× Watch']
  ] : [
    [0, '暫停'], [1, '1× 即時'], [30, '30× 預設'], [60, '60× 探索'], [300, '300× 觀潮']
  ];
  const moods = en ? [
    ['afternoon', 'Nordic Sun'], ['dawn', 'Dawn Mist'], ['dusk', 'Amber Dusk'], ['warning', 'Crimson Alert']
  ] : [
    ['afternoon', '北歐晴日'], ['dawn', '晨曦薄霧'], ['dusk', '黃昏金雲'], ['warning', '紅蓮警戒']
  ];
  const qualModes = en ? [
    ['cinema', 'Cinema 4×AO'], ['balanced', 'Balanced 60fps'], ['fast', 'Fast / Battery']
  ] : [
    ['cinema', '電影 4×AO'], ['balanced', '平衡 60fps'], ['fast', '極速省電']
  ];

  return `<div class="f15-telemetry">
      <div><small>${en ? 'Tide Phase' : '潮汐狀態'}</small><strong>${esc(en ? (PHASE_EN[engine.tidePhase.id] || engine.tidePhase.zh) : engine.tidePhase.zh)}</strong></div>
      <div><small>${en ? 'Water Level' : '即時水位'}</small><strong>${engine.waterY.toFixed(1)} m</strong></div>
      <div><small>${en ? 'Pillar Tone' : '鋼柱共鳴'}</small><strong>${Math.round(engine.pillarHz)} Hz</strong></div>
      <div><small>${en ? 'Performance' : '效能監測'}</small><strong>${perf.fps || 60} FPS · ${perf.mainDrawCalls || 0} DC</strong></div>
    </div>
    ${caption(en ? 'TIDE // QUICK WATER LEVEL (0m ↔ 18m DUAL TERRAIN)' : 'TIDE // 快速切換潮位（0m ↔ 18m 雙態地貌）')}
    <div class="seg-grid">${tidePresets.map(([id, label, sub]) =>
      `<button type="button" data-action="tide-${id}" aria-pressed="${(id === 'lowest' && curTide === 'low_tide' && engine.waterY < 1.0) || (id === 'surge' && curTide === 'rising_surge') || (id === 'high' && curTide === 'high_tide')}">${label}<small>${sub}</small></button>`
    ).join('')}</div>
    ${caption(en ? 'TIME SCALE // TIDE SPEED' : 'TIME SCALE // 潮汐流速')}
    <div class="seg-grid">${speeds.map(([spd, label]) =>
      `<button type="button" data-action="speed-${spd}" aria-pressed="${engine.timeScale === spd}">${label}</button>`
    ).join('')}</div>
    ${caption(en ? `WEATHER // FJORD WEATHER (WIND ${w.wind.toFixed(1)} m/s)` : `WEATHER // 峽灣天氣（目前風速 ${w.wind.toFixed(1)} m/s）`)}
    <div class="seg-grid">${WEATHERS.map((wt, idx) =>
      `<button type="button" data-action="weather-${idx}" aria-pressed="${engine.weatherIdx === idx}">${esc(en ? (WEATHER_EN[wt.id]?.name || wt.zh) : wt.zh)}</button>`
    ).join('')}</div>
    ${almanacRow(en)}
    ${caption(en ? 'LIGHTING // COLOR GRADING' : 'LIGHTING // 電影光影調色')}
    <div class="seg-grid">${moods.map(([id, label]) =>
      `<button type="button" data-action="mood-${id}" aria-pressed="${engine.lightingMood === id}">${label}</button>`
    ).join('')}</div>
    ${caption(en ? 'RENDERER // QUALITY MODE' : 'RENDERER // 進階畫質模式')}
    <div class="seg-grid cols-3">${qualModes.map(([id, label]) =>
      `<button type="button" data-action="rawqual-${id}" aria-pressed="${engine.qualityMode === id}">${label}</button>`
    ).join('')}</div>
    ${caption(en ? 'QUICK TOOLS' : '快捷工具')}
    ${exploring() ? row('toggle-pov', engine.camMode === 'first' ? (en ? 'Switch to Third-Person View (3P)' : '切換為第三人稱冒險視角 (3P)') : (en ? 'Switch to First-Person View (1P)' : '切換為第一人稱沉浸視角 (1P)'), en ? 'Hotkey C · Instant 1P / 3P toggle' : '快捷鍵 C · 第一／第三人稱即時切換', 'npc') : ''}
    ${exploring() ? row('toggle-cam', engine.camMode === 'orbit' ? (en ? 'Return to Adventure Camera' : '返回冒險視角') : (en ? 'Full-Disc Orbit Overview' : '切換全圖俯瞰軌道視角'), en ? 'Hotkey V · Survey the 8.6 km circular disc' : '快捷鍵 V · 俯瞰直徑 8.6 公里的圓盤', 'eye') : ''}
    ${row('sky-realtime', en ? 'Sync Live Tower Clock (JST)' : '同步全塔即時塔鐘 (JST)', en ? 'S04 Shared Sky · Live sun, moon, starfield & eclipses' : 'S04 共用天空 · 對齊真實日月星表與日月蝕', 'globe')}
    ${row('sky-nv-toggle', en ? 'Toggle Sky Night Vision (Purkinje)' : '切換天空夜視（浦金野效應）', en ? 'S04 visual comfort setting' : 'S04 顯示舒適度設定', 'eye')}
    ${row('edit-hud', en ? 'Edit Touch HUD Layout' : '調整觸控按鍵配置', en ? 'Drag, resize & adjust opacity (shared across floors)' : '拖曳、縮放與透明度（跨層共用版面）', 'settings')}
    ${row('toggle-lang', lang === 'en' ? '切換介面語言：繁體中文' : 'Switch HUD Language: English', en ? 'Instant ZH / EN switch' : '雙語即時切換', 'globe')}
    ${row('boss', en ? 'Floor Boss · Crassus the Tide-Breaker' : '守層挑戰 · 斷潮重螯・克萊斯', en ? 'Enter the Sunken Sluice Boss Arena directly' : '直接前往沉潮海閘塔頂層 Boss 決戰廳', 'sword')}`;
}

function renderRumors() {
  const en = lang === 'en';
  return `<p class="f15-intro">${en ? 'Hot ginger-salt broth restored your HP to full! Here are three rumors making the rounds in Brinehold:' : '已享用熱薑鹽湯休息回滿 HP！這裡流傳著布萊恩港的三則真假秘聞：'}</p>` +
    TAVERN_RUMORS.map((r) => {
      const re = en ? CORE_RUMORS_EN[r.id] : null;
      return `
      <div class="f15-card">
        <div class="f15-card-head"><strong>${esc(re?.title || r.title)}</strong><small>${esc(re?.source || r.source)}</small></div>
        <p>${esc(re?.body || r.body)}</p>
        <div class="f15-hint">${esc(re?.hint || r.hint)}</div>
      </div>`;
    }).join('');
}

function renderHelp() {
  if (lang === 'en') {
    return `<h3>Movement & Camera</h3>
      <p>WASD to move, tap Shift to dodge and hold it to sprint, Space to jump, and E to interact with NPCs or devices. Drag LMB to look around, scroll to zoom in 3P; press C to toggle First-Person (1P) / Third-Person (3P), and V for Full-Disc Orbit Overview.</p>
      <h3>Combat & Sword Skills</h3>
      <p>LMB or J to attack, RMB or R for your main Sword Skill; keys 1–4 switch between Warhammer, Straight Sword, Rapier, and Tide-Cleaver Falchion; F eats Smoked Fjord-Salt Fillet, G applies Anti-Rust Oil.</p>
      <h3>Tides & Survival</h3>
      <p>Low tide (0.2m) opens White Crustflat, Rivet-Pillar Hollow, and the hidden Submerged Quench-Vault. When pillar resonance climbs from 68 Hz toward 132 Hz, climb a +20m Shelter Niche or ride the cable-cage before the bore hits.</p>
      <h3>Menu Shortcuts</h3>
      <p>M toggles the main menu, I opens Equipment, K opens Skills, L opens Journal, and Esc goes back or closes. Enable Observatory Mode in Settings to simulate tides and weather freely.</p>
      <h3>Touch Controls</h3>
      <p>Touch devices show the virtual joystick on the bottom-left and action buttons on the bottom-right; tap the menu orb or the top tide bar anytime.</p>`;
  }
  return `<h3>移動與視角</h3>
    <p>WASD 移動，輕點 Shift 閃避、按住奔跑，空白鍵跳躍，E 與 NPC／機關互動。左鍵拖曳轉動視角，第三人稱滾輪縮放；按 C 即時切換第一人稱（1P）與第三人稱（3P），按 V 切換全圖俯瞰軌道視角。</p>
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
const SHOP_FAIL = {
  not_enough_col: ['柯爾不夠', 'not enough Col'],
  out_of_stock: ['今天賣完了', 'sold out today'],
  not_enough_items: ['身上沒有這件貨', 'you carry none'],
  budget_exhausted: ['攤商今天的收購金用完了', 'the vendor is out of coin today'],
  subsidy_exhausted: ['攤商今天的收購金用完了', 'the vendor is out of coin today'],
  bag_full: ['背包滿了', 'your bag is full'],
  key_item: ['重要物品不能賣', 'key items cannot be sold'],
  no_price: ['這裡不收這件貨', 'not bought here']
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
  const en = lang === 'en';
  const buyOnly = new Set(shop.meta.buyOnlyIds || []);
  const itemIds = [...shop.meta.shelfIds, ...(shop.meta.buyOnlyIds || [])];
  const rows = itemIds.map((itemId) => {
    const q = shop.quote(itemId);
    const label = en
      ? (SHOP_ITEM_EN[itemId] || ITEMS[itemId]?.en || MATERIAL_EN[itemId]?.name || itemId)
      : (SHOP_ITEM_LABELS[itemId] || ITEMS[itemId]?.name || MATERIALS[itemId]?.name || itemId);
    const isBuyOnly = buyOnly.has(itemId);
    const stockStr = isBuyOnly
      ? (en ? 'Buyback Only' : '僅收購')
      : (Number.isFinite(q.stock) ? (en ? `Stock ${q.stock}` : `庫存 ${q.stock}`) : (en ? 'Unlimited' : '無限'));
    const owned = _ownedCount(itemId);
    const canBuy = !isBuyOnly && q.buy !== null && !q.buyReason && st.col >= q.buy;
    const canSell = q.sell !== null && !q.sellReason && owned > 0;
    const buyLabel = isBuyOnly
      ? (en ? 'Not Sold' : '不賣')
      : (q.buy !== null && q.stock !== 0 ? (en ? `Buy ${q.buy} Col` : `買 ${q.buy} Col`) : (en ? 'Sold Out' : '售罄'));
    const sellLabel = q.sell !== null ? (en ? `Sell ${q.sell} Col` : `賣 ${q.sell} Col`) : (en ? 'N/A' : '不收');
    return `<div class="f15-shop-row">
      <div class="f15-shop-info"><strong>${esc(label)}</strong><small>${stockStr} · ${en ? 'Owned' : '持有'} ×${owned}</small></div>
      <div class="f15-shop-btns">
        <button type="button" class="f15-shop-btn buy${canBuy ? '' : ' is-dim'}" data-action="${esc(`shopbuy-${shopId}::${itemId}`)}" ${isBuyOnly ? 'disabled' : ''}>${buyLabel}</button>
        <button type="button" class="f15-shop-btn sell${canSell ? '' : ' is-dim'}" data-action="${esc(`shopsell-${shopId}::${itemId}`)}">${sellLabel}</button>
      </div>
    </div>`;
  }).join('');
  const shopName = en ? (SHOP_NAME_EN[shopId] || shop.meta.name) : shop.meta.name;
  return `${caption(en ? `S19 SHOP · ${esc(shopName)} (${st.col.toLocaleString()} Col)` : `S19 共用商店 · ${esc(shop.meta.name)}（持有 ${st.col.toLocaleString()} Col）`)}
    <div class="f15-shop-grid">${rows}</div>`;
}

let puzzleDialog = null;
let activePuzzlePanel = null;
/** Klaus's anvil (S20): hand the weapon over, or work it yourself for a better chance (S24). */
function addEnhanceActs(addAct) {
  const en = lang === 'en';
  const st = engine.state, wep = WEAPONS[st.weaponId], next = engine.smithy.next(wep.id), level = enhanceLevel(st.forge, wep.id);
  const wName = en ? (WEAPON_EN[wep.id]?.name || wep.en) : wep.name;
  const pct = (v) => `${Math.round(Math.min(1, v) * 100)}%`;
  if (!next) {
    addAct(
      en ? `${wName} is at max enhancement (+${MAX_ENHANCE})` : `《${wep.name}》已達強化上限 +${MAX_ENHANCE}`,
      en ? `Damage +${Math.round((enhanceMult(level) - 1) * 100)}%` : `傷害 +${Math.round((enhanceMult(level) - 1) * 100)}%`,
      () => {}
    );
    return;
  }
  const cost = en
    ? [...Object.entries(next.inputs).map(([k, n]) => `${MATERIAL_EN[k]?.name || MATERIALS[k].name} ×${n} (have ${st.materials[k] || 0})`), `${next.fee} Col`].join(', ')
    : [...Object.entries(next.inputs).map(([k, n]) => `${MATERIALS[k].name}×${n}（持有 ${st.materials[k] || 0}）`), `${next.fee} Col`].join('、');
  const strike = (quality) => {
    const res = engine.smithy.enhance(wep.id, { quality, opId: _newTxId() });
    if (!res.ok) return addToast(say('材料或柯爾不足，克勞斯把武器還給了你。', 'Not enough materials or Col—Klaus hands your weapon back.'), 'warn');
    detail(engine.audio,res.success?'forge':'fracture');
    if (res.success) {
      engine.celebrate();
      addToast(say(
        `🔥 強化成功！《${wep.name}》升至 +${res.level}，傷害共提升 ${Math.round((enhanceMult(res.level) - 1) * 100)}%。`,
        `🔥 Enhancement succeeded! ${wName} is now +${res.level} (+${Math.round((enhanceMult(res.level) - 1) * 100)}% total DMG).`
      ), 'good');
    } else {
      addToast(say(
        `火候差了一點，《${wep.name}》維持 +${res.level}，沒有受損。`,
        `Just missed the heat—${wName} stays at +${res.level}, unharmed.`
      ), 'warn');
    }
  };
  const short = () => addToast(say('材料或柯爾不足！', 'Not enough materials or Col!'), 'warn');
  addAct(
    en ? `Enhance ${wName} +${level} → +${next.to} (${pct(next.rate)} chance)` : `強化《${wep.name}》+${level} → +${next.to}（成功率 ${pct(next.rate)}）`,
    en ? `Let Klaus forge · ${cost} · no downgrade on fail` : `交給克勞斯 · ${cost} · 失敗不降級`,
    () => (next.ready ? strike() : short()), next.ready
  );
  if (next.rate >= 1) return;
  addAct(
    en ? `Temper ${wName} by hand (up to ${pct(next.rate + HAND_BONUS.perfect)})` : `親手鍛打《${wep.name}》（成功率最高 ${pct(next.rate + HAND_BONUS.perfect)}）`,
    en ? `Bonus rate from smithing quality · ${cost}` : `依鍛打品質加成 · ${cost}`,
    () => {
      if (!next.ready) return short();
      closeWindow();
      crafts.play('anvil').then((r) => {
        if (!r) return;
        if (r.status === 'fail') { detail(engine.audio,'fracture'); addToast(say('鐵坯冷裂了，這次沒有動到武器與材料。', 'The blank cracked cold—your weapon and materials were untouched.'), 'warn'); return; }
        strike(r.quality);
        persistState(engine.state);
        engine._emitHud();
      });
      return 'closed';
    }
  );
}

/** The smokehouse (S17 recipe, S24 cooking): one fresh fish becomes one to three fillets. */
function addSmokeAct(addAct) {
  const en = lang === 'en';
  const st = engine.state, fish = st.materials.fjord_fish || 0;
  addAct(
    en ? 'Use Smokehouse: Smoke Fjord Fillet (Fresh Fjord Fish ×1)' : '借用煙燻屋，燻製魚排（峽灣鮮魚 ×1）',
    en ? `Have ×${fish} · Better heat yields more fillets` : `持有鮮魚 ×${fish} · 火候越好，魚排越多`,
    () => {
      if (fish < 1) return addToast(say('需要「峽灣鮮魚」。到鯡魚灣的岸邊垂釣就能取得。', 'You need Fresh Fjord Fish—go fishing off the shore at Herring Bay.'), 'warn');
      closeWindow();
      crafts.play('smoke').then((r) => {
        const n = yieldOf(r);
        if (!n) { if (r) addToast(say('火候失控，還好及時把魚搶了下來，鮮魚沒有損失。', 'Heat got away from you, but you pulled the fish out in time—nothing lost.'), 'warn'); return; }
        const inv = engine.lifeSkills.inventory;
        inv.add('fjord_fish', 1);
        if (!engine.lifeSkills.recipes.craft('smoke_fillet')?.ok) return;
        detail(engine.audio,'fire');
        st.materials.fjord_fish = Math.max(0, (st.materials.fjord_fish || 0) - 1);
        st.items['item-f015-smoked-fjord-fillet'] = (st.items['item-f015-smoked-fjord-fillet'] || 0) + n;
        st.lifeSkills = engine.lifeSkills.toJSON();
        addToast(say(`🐟 燻製完成，獲得《煙燻峽鹽魚排 ×${n}》。`, `🐟 Done smoking! Received Smoked Fjord-Salt Fillet ×${n}.`), 'good');
        persistState(st);
        engine._emitHud();
      });
      return 'closed';
    }
  );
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
  const en = lang === 'en';
  const titleEl = d.querySelector('#f15-puzzle-title');
  const mount = d.querySelector('#f15-puzzle-mount');
  const tipEl = d.querySelector('.f15-puzzle-tip');
  const closeEl = d.querySelector('#f15-puzzle-close');
  if (titleEl) titleEl.textContent = title || (en ? 'Mechanism Puzzle' : '機關解謎');
  if (tipEl) tipEl.textContent = en ? 'Click "?" for a hint · Click "»" to skip mechanism' : '點擊「?」取得提示 · 點擊「»」略過機關';
  if (closeEl) closeEl.setAttribute('aria-label', en ? 'Close puzzle' : '關閉解謎');
  activePuzzlePanel?.destroy?.();
  mount.textContent = '';
  const game = createFloor15Puzzle(kind);
  let finished = false;
  activePuzzlePanel = mountPuzzlePanel(mount, game, {
    labels: en ? { ok: 'Confirm', stop: 'Stop', hint: 'Hint ?', skip: 'Skip »' } : { ok: '確認', stop: '停止', hint: '提示 ?', skip: '略過 »' },
    onDone: (res) => {
      if (finished) return;
      if (res?.status === 'solved' || res?.status === 'skipped') {
        finished = true;
        onSolved?.(res);
        setTimeout(() => { if (d.open) d.close(); }, res.status === 'solved' ? 520 : 120);
      } else if (res?.status === 'failed') {
        addToast(say('⚠ 機關校準失敗，再試一次吧！', '⚠ Calibration failed—give it another try!'), 'warn');
        // 燈陣用完步數後留在原盤面重試；換新局會讓失敗次數歸零，提示與略過永遠不出現。
        if (game.retry?.().ok) { activePuzzlePanel?.refresh?.(); return; }
        setTimeout(() => { if (d.open) d.close(); }, 650);
      }
    }
  });
  if (!d.open) d.showModal();
  lockEngine();
  engine.audio.playUiPing(820);
}

/** Core cast first, then East Saltledge villagers, Brinehold crowd, and outer-disc residents. */
function npcDef(id) {
  const core = NPC_DEFS.find((n) => n.id === id);
  if (core) return core;
  if (typeof id === 'string' && id.startsWith('villager:')) {
    const v = EAST_VILLAGERS[id.slice(9)];
    if (!v) return null;
    const en = lang === 'en';
    return {
      id: v.id,
      villager: v,
      name: en ? v.nameEn : v.nameZh,
      en: v.nameEn,
      role: en ? v.roleEn : v.roleZh,
      roleEn: v.roleEn,
      roleKey: v.roleKey,
      shopId: v.shopId,
      catchphrase: en ? v.quoteEn : v.quoteZh,
      questIds: []
    };
  }
  if (typeof id === 'string' && id.startsWith('crowd:')) {
    const idx = parseInt(id.slice(6), 10);
    const m = engine?.townCrowd?.byIndex?.(idx) || { index: idx, kid: false, elder: false, female: false };
    const per = personaForTownCrowd(m);
    const en = lang === 'en';
    return {
      id,
      crowd: { ...m, persona: per },
      name: en ? `${per.nameEn} (${per.roleEn})` : `${per.roleZh}・${per.nameZh}`,
      en: per.nameEn,
      role: en ? `Brinehold · ${per.roleEn}` : `布萊恩港・${per.roleZh}`,
      roleEn: `Brinehold · ${per.roleEn}`,
      roleKey: per.roleKey,
      persona: per,
      catchphrase: '',
      questIds: []
    };
  }
  return engine?.disc?.story?.def(id) || null;
}

/* ============================================================================
 * TALKING OVER THE SCENE (talk-view.js): subtitles and answers, no window, no pause
 * ============================================================================ */
const talk = createTalkView({
  root: $('talk-view'),
  labels: () => (lang === 'en' ? { next: 'Go on', leave: 'Goodbye' } : { next: '繼續', leave: '先這樣' }),
  onEnd: () => {
    engine.talkingNpcId = null;
    clearInterval(talkWatch);
    document.body.classList.remove('talking');
    interactBtn.disabled = !interactBtn.classList.contains('show');
    talkedAt.set(activeNpcId, performance.now());
  }
});
let talkWatch = 0, lastRemark = -1e9;
const talkedAt = new Map(); // npc id -> when he last spoke, so nobody repeats himself at every step
/** The plain name: subtitles have no room for a trade. */
function speakerName(def) {
  if (lang === 'en') return (CORE_NPC_EN[def.id]?.name || def.persona?.nameEn || def.en || def.name).split(' the ')[0];
  return def.persona?.nameZh || String(def.name).split('・').pop();
}
function talkTarget() {
  const it = engine?.activeInteractable;
  const id = it?.type === 'npc' ? it.npcId : it?.id === 'npc_extra_marin' ? 'villager:marin' : it?.id === 'npc_extra_torren' ? 'villager:torren' : null;
  const def = id && npcDef(id);
  return def ? { id, def, name: speakerName(def) } : null;
}
const inQuotes = (line) => (/^[「“（(]/.test(line) ? line : lang === 'en' ? `“${line}”` : `「${line}」`);
/** Coming near, people say something of their own accord; it costs nothing and starts nothing. */
function remark({ id, def, name }) {
  const now = performance.now();
  if (talk.open || sheet.open || now - lastRemark < 7000 || now - (talkedAt.get(id) ?? -1e9) < 90000) return;
  lastRemark = now;
  talkedAt.set(id, now);
  const en = lang === 'en';
  const line = def.villager ? (en ? def.villager.quoteEn : def.villager.quoteZh)
    : def.q?.named ? engine.disc.story.greeting(id)
    : !def.q && !def.crowd ? (en ? CORE_NPC_EN[id]?.catchphrase || def.catchphrase : def.catchphrase)
    : pickTalkLine({ role: def.roleKey || 'crowd', site: def.q?.site || '', idx: (def.q?.idx ?? def.crowd?.index ?? 0) + 3, turn: Math.floor(now / 90000), context: currentTalkContext(), lang: en ? 'en' : 'zh' });
  if (line) talk.bark(name, inQuotes(line), readingTime(line, en));
}
function speakerPos(def) {
  if (def.q) return { x: def.q.wx ?? def.q.x, z: def.q.wz ?? def.q.z };
  if (def.crowd) return engine.townCrowd?.byIndex(def.crowd.index);
  return engine.interactables.find((it) => it.npcId === def.id || it.id === `npc_extra_${def.villager?.shortId}`);
}
function openTalk() {
  const def = npcDef(activeNpcId);
  if (!def) return;
  if (sheet.open) closeWindow();
  const first = !talk.open;
  const brief = !first && !npcQuoteOverride && !def.q && !def.crowd && !def.villager;
  const text = buildNpcQuoteText(activeNpcId); // first: what he says may use up a pending question
  const choices = talkChoices();
  talk.say(speakerName(def), text, choices, lang === 'en' ? 130 : 56, brief);
  engine.audio.playUiPing(first ? 780 : 920);
  if (!first) return;
  document.body.classList.add('talking');
  engine.talkingNpcId = activeNpcId;
  interactBtn.disabled = true;
  let hp = engine.state.hp;
  clearInterval(talkWatch);
  talkWatch = setInterval(() => {
    const now = npcDef(activeNpcId), at = now && speakerPos(now), p = engine.playerPos;
    if (now?.crowd) engine.townCrowd?.hold(now.crowd.index, p);
    // Walking off ends it, and so does being struck
    if (!at || Math.hypot(at.x - p.x, at.z - p.z) > 7.5 || engine.state.hp < hp) talk.stop();
    hp = engine.state.hp;
  }, 200);
}
/** The answers of the menu page, as data. Buying and selling needs a list, so that one still opens the page. */
function talkChoices() {
  npcRows = [];
  renderNpc();
  const rows = npcRows, def = npcDef(activeNpcId);
  npcRows = null;
  if (def.shopId || activeNpcId === 'klaus') rows.unshift({ action: 'talk-shop', label: say('看看貨架', 'See the wares'), sub: say('買賣物品', 'Buy and sell') });
  return rows.sort((a, b) => !!b.primary - !!a.primary);
}

/** What the bell-keepers and guards know: water, the next bell, the nearest ground that stays dry. */
function tideReport() {
  const en = lang === 'en';
  const lmList = Object.values(LANDMARKS).filter((l) => !l.disc).map((l) => ({
    id: l.id, name: en ? (LANDMARK_EN[l.id]?.name || l.name) : l.name, x: l.x, z: l.z, safe: l.safe, elev: l.elev
  }));
  const plList = [...(engine.disc?.places?.values() || [])].map((p) => ({
    id: p.id, name: en ? (OUTER_PLACE_NAMES_EN[p.id] || p.name) : p.name, x: p.x, z: p.z, safe: p.safe, y: p.y
  }));
  return guardTideReport({
    waterY: engine.waterY,
    tideHours: engine.tideHours,
    tidePhase: engine.tidePhase,
    playerPos: engine.playerPos,
    landmarks: lmList,
    places: plList,
    lang: en ? 'en' : 'zh'
  });
}

let npcRows = null;
function renderNpc() {
  npcHandlers = [];
  const row = (action, label, sub = '', mark = 'next', primary = false, disabled = false) => {
    npcRows?.push({ action, label, sub, primary, disabled });
    return menuRow(action, label, sub, mark, primary, disabled);
  };
  const en = lang === 'en';
  const def = npcDef(activeNpcId);
  if (!def) return `<p>${en ? 'NPC not found.' : '找不到對應的 NPC。'}</p>`;
  const st = engine.state;
  const f = st.world_flags;
  const actions = [];
  const addAct = (label, sub, fn, primary = false) => {
    const idx = npcHandlers.length;
    npcHandlers.push(fn);
    actions.push(row(`npcact-${idx}`, label, sub, primary ? 'check' : 'next', primary));
  };

  const addRoleInteractions = (roleKey, site, idx) => {
    const langCode = en ? 'en' : 'zh';
    if (roleKey === 'guard') {
      addAct(
        en ? 'Ask about tide, bells & nearest safe ground' : '問目前潮位、下一次鐘聲與安全區',
        en ? 'Live water level, 45/20/5m bell & refuge bearing' : '查詢即時水位、潮鐘倒數與高處石龕方向',
        () => {
          npcQuoteOverride = tideReport();
        }
      );
    } else if (roleKey === 'walk' || roleKey === 'townsfolk') {
      addAct(
        en ? 'Ask directions (nearest unvisited place)' : '向他問路（最近還沒去過的地點）',
        en ? 'Compass bearing & distance using your exploration log' : '依實際探索進度報出方向與距離',
        () => {
          const lmList = Object.values(LANDMARKS).filter((l) => !l.disc && !/^(隱藏|Hidden)/.test(l.name)).map((l) => ({
            id: l.id, name: en ? (LANDMARK_EN[l.id]?.name || l.name) : l.name, x: l.x, z: l.z
          }));
          const plList = [...(engine.disc?.places?.values() || [])].map((p) => ({
            id: p.id, name: en ? (OUTER_PLACE_NAMES_EN[p.id] || p.name) : p.name, x: p.x, z: p.z
          }));
          const isVisited = (pid) => Boolean(engine.state?.visitedSites?.[pid]);
          npcQuoteOverride = nearestUnvisitedDirection({
            playerPos: engine.playerPos,
            landmarks: lmList,
            places: plList,
            isVisited,
            lang: langCode
          });
        }
      );
    } else if (roleKey === 'elder' || roleKey === 'matron') {
      addAct(
        en ? 'Hear a local rumor' : '聽一則地方傳聞',
        en ? 'Stories tied to this spot' : '聽聽只有當地人才知道的事',
        () => {
          const turn = (roleActionTurns.get(`${activeNpcId}:rumor`) || 0);
          roleActionTurns.set(`${activeNpcId}:rumor`, turn + 1);
          npcQuoteOverride = elderLocalRumor({ site, idx, turn, lang: langCode });
        }
      );
    } else if (roleKey === 'kid') {
      if (activeRiddle && activeRiddle.npcId === activeNpcId) {
        const r = activeRiddle.riddle;
        for (const opt of riddleOptions(r, idx)) {
          addAct(
            en ? `Answer: ${opt.en}` : `回答：${opt.zh}`,
            en ? 'Guess the riddle (just for fun)' : '猜猜看（純粹好玩，不給獎勵）',
            () => {
              npcQuoteOverride = opt.ok
                ? (en ? r.rightEn : r.rightZh)
                : (en ? opt.wrongEn : opt.wrongZh);
              activeRiddle = null;
            },
            true
          );
        }
      } else {
        addAct(
          en ? 'Play a riddle game' : '陪他玩猜謎',
          en ? 'Floor 15 riddles—just for laughs, no reward' : '第十五層原創猜謎（不給獎勵）',
          () => {
            const turn = (roleActionTurns.get(`${activeNpcId}:riddle`) || 0);
            roleActionTurns.set(`${activeNpcId}:riddle`, turn + 1);
            const r = pickKidRiddle(idx, turn);
            activeRiddle = { npcId: activeNpcId, riddle: r };
            npcQuoteOverride = en ? r.qEn : r.qZh;
          }
        );
      }
    } else if (roleKey === 'farmer' || roleKey === 'salter' || roleKey === 'porter') {
      addAct(
        en ? 'Ask what they’re working on' : '問他現在在做什麼',
        en ? 'Changes with location, time of day & tide' : '回答會配合地點、時間與潮位',
        () => {
          const pObj = site ? engine.disc?.places?.get(site) : null;
          const pName = pObj ? (en ? (OUTER_PLACE_NAMES_EN[pObj.id] || pObj.name) : pObj.name) : (en ? 'Brinehold' : '布萊恩港');
          npcQuoteOverride = workStatusReply({
            role: roleKey,
            placeName: pName,
            hour: engine.aincradClock?.time?.hours ?? 10,
            tidePhaseId: engine.tidePhase?.id || 'low_tide',
            waterY: engine.waterY,
            lang: langCode
          });
        }
      );
    } else if (roleKey === 'buyer') {
      addAct(
        en ? 'Ask if this stall is worth buying from' : '問這攤值不值得買',
        en ? 'Honest (sometimes blunt) shopper review' : '聽聽客人的真實評價，偶爾會說壞話',
        () => {
          const turn = (roleActionTurns.get(`${activeNpcId}:buyer`) || 0);
          roleActionTurns.set(`${activeNpcId}:buyer`, turn + 1);
          const stallId = stallForNpc('merchant', site || '') || 'default';
          npcQuoteOverride = buyerStallOpinion({ stallId, idx, turn, lang: langCode });
        }
      );
    }
  };

  const grantEgg = (flag) => {
    if (!flag) return;
    const res = recordEasterEgg(st, flag);
    if (res.newlyFound) {
      const meta = EASTER_EGGS.find((e) => e.flag === flag);
      engine.audio.playUiPing(1040);
      addToast(say(
        `✨ 聽過的怪事（${res.count}／${res.total}）：${meta?.titleZh || flag}`,
        `✨ Oddities Heard (${res.count}/${res.total}): ${meta?.titleEn || flag}`
      ), 'good');
    }
    if (res.titleAwarded) {
      engine.celebrate?.();
      addToast(say(
        `🏅 集滿 12 則怪事！獲得稱號「${EGG_TITLE_ZH}」！`,
        `🏅 All 12 oddities heard! Earned title "${EGG_TITLE_EN}"!`
      ), 'skill');
    }
  };

  const addEggInteractions = (roleKey, site, idx, isCrowd = false) => {
    const langCode = en ? 'en' : 'zh';
    const hour = engine.aincradClock?.time?.hours ?? 10;
    const isNight = hour >= 20 || hour < 5;

    // #2 Fisher giant fish brag
    if (roleKey === 'fisher') {
      addAct(
        en ? 'Ask about the fish that got away yesterday' : '問他昨天差點釣到什麼魚',
        en ? 'Every fisher has a fish story' : '每個漁夫都有一條差點拉上來的魚',
        () => {
          const step = (eggMemory.fishSteps.get(activeNpcId) || 0) + 1;
          eggMemory.fishSteps.set(activeNpcId, step);
          const r = eggBigFishLine(step, langCode);
          npcQuoteOverride = r.text;
          if (r.triggered) grantEgg(r.flag);
        }
      );
    }
    // #3 North Pass guard headcount +1
    if (roleKey === 'guard' && site === 'northpass') {
      addAct(
        en ? 'Help run the watchtower headcount' : '幫他清點北隘人數',
        en ? 'Count helmets along the parapet' : '幫忙數一下哨塔上的頭盔',
        () => {
          const r = eggExtraGuardLine(langCode);
          npcQuoteOverride = r.text;
          if (r.triggered) grantEgg(r.flag);
        }
      );
    }
    // #4 Brinehold cableway origin debate
    if (isCrowd && roleKey === 'townsfolk') {
      const side = idx % 3 === 0 ? 'east' : (idx % 3 === 1 ? 'west' : 'truth');
      addAct(
        en ? 'Ask which end built the cableway first' : '問懸索橋是從哪邊先蓋的',
        en ? 'Brinehold’s oldest street argument' : '布萊恩港吵了最久的街頭爭論',
        () => {
          const r = eggBridgeOriginLine(side, eggMemory, langCode);
          npcQuoteOverride = r.text;
          if (r.triggered) grantEgg(r.flag);
        }
      );
    }
    // #5 Merchant Floor 8 Air (1 Col; 2nd purchase refunds 1 Col)
    if (roleKey === 'merchant') {
      addAct(
        en ? 'Buy "Floor 8 Air" (1 Col)' : '買一瓶「第八層的空氣」（1 Col）',
        en ? 'A corked glass bottle on the corner of the stall' : '攤角擺著一只塞著軟木塞的空玻璃瓶',
        () => {
          const r = eggFloor8AirAction(st, eggMemory, langCode);
          npcQuoteOverride = r.text;
          if (r.triggered) grantEgg(r.flag);
        }
      );
    }
    // #7 Post-boss ridiculously wrong retelling
    if (f.flag_f015_boss_cleared && (roleKey === 'walk' || roleKey === 'townsfolk' || roleKey === 'crowd')) {
      addAct(
        en ? 'Hear their version of the Boss fight' : '聽他轉述打倒 Boss 的經過',
        en ? 'Word travels fast—and gets weirder' : '港裡都在傳那一戰，內容越傳越誇張',
        () => {
          const r = eggWrongBossTaleLine(langCode);
          npcQuoteOverride = r.text;
          if (r.triggered) grantEgg(r.flag);
        }
      );
    }
    // #8 Night-only Bell Stones hum
    if (isNight && site === 'bellstones') {
      addAct(
        en ? 'Listen to the Bell Stones after dark' : '問問潮鐘立石入夜後的聲音',
        en ? 'Night-only resonance' : '只有晚上才聽得見的低鳴',
        () => {
          const r = eggNightBellstonesLine(langCode);
          npcQuoteOverride = r.text;
          if (r.triggered) grantEgg(r.flag);
        }
      );
    }
    // #9 Saltworks standing boots
    if (roleKey === 'salter' && (site === 'saltworks' || site === 'saltersrow')) {
      addAct(
        en ? 'Ask how they dry those salt-caked boots' : '問問他的鹽靴怎麼晾乾',
        en ? 'Salter trade secret' : '鹽工才知道的小事',
        () => {
          const r = eggSaltBootsLine(langCode);
          npcQuoteOverride = r.text;
          if (r.triggered) grantEgg(r.flag);
        }
      );
    }
    // #10 Brinehold fifth-pillar rumor truth
    if ((roleKey === 'elder' || roleKey === 'matron') && !site) {
      addAct(
        en ? 'Press about the tavern’s "fifth pillar" rumor' : '追問酒館「第五根柱子」的真相',
        en ? 'What really happened at the dock?' : '碼頭石柱到底有幾根？',
        () => {
          const r = eggFifthPillarLine(langCode);
          npcQuoteOverride = r.text;
          if (r.triggered) grantEgg(r.flag);
        }
      );
    }
    // #11 Herring Bay no-cats legend
    if (site === 'herring') {
      addAct(
        en ? 'Ask why Herring Bay has no cats' : '問問鯡魚灣為什麼沒有貓',
        en ? 'Strange for a fishing village' : '滿地魚乾卻看不見半隻貓',
        () => {
          const r = eggHerringCatsLine(langCode);
          npcQuoteOverride = r.text;
          if (r.triggered) grantEgg(r.flag);
        }
      );
    }
    // #12 Tide Gauge / Lakewatch watch-runner mishap
    if (site === 'tidegauge' || site === 'lakewatch') {
      addAct(
        en ? 'Ask about the 9m15s watch-runner mishap' : '問問信使對錶時出過的洋相',
        en ? 'Off the record from Heinz’s ledger' : '海因茨帳本裡沒寫的那一次',
        () => {
          const r = eggTideWatchLine(langCode);
          npcQuoteOverride = r.text;
          if (r.triggered) grantEgg(r.flag);
        }
      );
    }
  };

  if (def.q) {
    const discAddAct = (label, sub, fn, primary = false) => {
      const isKeepChat = label === '多聊兩句' || label === 'Keep chatting';
      addAct(label, sub, () => {
        if (isKeepChat && def.roleKey === 'walk') {
          if (eggMemory.lastChatNpc === activeNpcId) eggMemory.chatStreak += 1;
          else { eggMemory.lastChatNpc = activeNpcId; eggMemory.chatStreak = 2; }
          const imp = eggImpatientLine(eggMemory.chatStreak, en ? 'en' : 'zh');
          if (imp.text) {
            npcQuoteOverride = imp.text;
            if (imp.triggered) grantEgg(imp.flag);
            return;
          }
        }
        return fn();
      }, primary);
    };
    engine.disc.story.actions(activeNpcId, { addAct: discAddAct, close: closeWindow });
    addRoleInteractions(def.roleKey, def.q.site, def.q.idx || 0);
    addEggInteractions(def.roleKey, def.q.site, def.q.idx || 0, false);
    if (def.roleKey === 'cook') {
      const orderHotFood = (nameZh, nameEn, price, heal) => {
        if (st.hp >= st.hpMax) {
          const r = eggFullHpCookLine(en ? 'en' : 'zh');
          npcQuoteOverride = r.text;
          if (r.triggered) grantEgg(r.flag);
          return;
        }
        if (st.col < price) {
          npcQuoteOverride = en
            ? `“Short on Col—${nameEn} is ${price} Col. Even the broth costs firewood.”`
            : `「柯爾不夠喔，${nameZh}一碗 ${price} Col，連柴火錢都不夠補呢。」`;
          return;
        }
        st.col -= price;
        const before = st.hp;
        st.hp = Math.min(st.hpMax, st.hp + heal);
        const gained = Math.round(st.hp - before);
        engine.audio.playUiPing(920);
        npcQuoteOverride = en
          ? `“Careful, it’s piping hot! One bowl of ${nameEn} down (+${gained} HP)—now go walk off the chill.”`
          : `「小心燙嘴！一碗${nameZh}下肚（HP +${gained}），這下身上暖了吧。」`;
        addToast(say(`🍲 喝下${nameZh}（-${price} Col，HP +${gained}）`, `🍲 Ate ${nameEn} (-${price} Col, +${gained} HP)`), 'good');
      };
      addAct(
        en ? 'Order Hot Fish Soup (40 Col · +120 HP)' : '點一碗熱魚湯（40 Col · 回復 120 HP）',
        en ? 'Eaten on the spot, does not enter inventory' : '當場喝完，不進背包',
        () => orderHotFood('熱魚湯', 'Hot Fish Soup', 40, 120)
      );
      addAct(
        en ? 'Order Oat Porridge (25 Col · +60 HP)' : '點一碗燕麥粥（25 Col · 回復 60 HP）',
        en ? 'Eaten on the spot, does not enter inventory' : '當場吃完，不進背包',
        () => orderHotFood('燕麥粥', 'Oat Porridge', 25, 60)
      );
    }
  } else if (def.villager) {
    const v = def.villager;
    addAct(
      en ? 'Keep chatting' : '多聊兩句',
      en ? 'Ask about Saltledge and the crossing' : '聊聊東岸與峽灣近況',
      () => {}
    );
    if (v.shortId === 'torren') {
      addAct(
        en ? 'Check current wind & cableway status' : '詢問目前風速與吊籠班次',
        en ? 'Live weather and tide window' : '查看即時風況與通行狀態',
        () => {
          const w = WEATHERS[engine.weatherIdx];
          const lim = f.flag_f015_cableway_reinforced ? 16 : 14;
          const halted = w.wind >= lim;
          addToast(say(
            `🚡 托倫：「目前側風 ${w.wind} m/s（上限 ${lim} m/s），${halted ? '瑪爾塔那頭掛紅旗停駛中！' : '吊籠正常發車，跨峽只需十幾秒。'}」`,
            `🚡 Torren: "Crosswind is ${w.wind} m/s (limit ${lim} m/s)—${halted ? 'red flag is up, cages are halted!' : 'cages are running steady across the gorge.'}"`
          ), halted ? 'warn' : 'info');
        }
      );
    }
  } else if (def.crowd) {
    addAct(
      en ? 'Keep chatting' : '多聊兩句',
      en ? 'Hear what’s going on in Brinehold' : '聽聽布萊恩港的街頭近況',
      () => {
        activeRiddle = null;
        if (def.roleKey === 'townsfolk' || def.roleKey === 'walk') {
          if (eggMemory.lastChatNpc === activeNpcId) eggMemory.chatStreak += 1;
          else { eggMemory.lastChatNpc = activeNpcId; eggMemory.chatStreak = 2; }
          const imp = eggImpatientLine(eggMemory.chatStreak, en ? 'en' : 'zh');
          if (imp.text) {
            npcQuoteOverride = imp.text;
            if (imp.triggered) grantEgg(imp.flag);
          }
        }
      }
    );
    addRoleInteractions(def.roleKey, '', def.crowd.index || 0);
    addEggInteractions(def.roleKey, '', def.crowd.index || 0, true);
    addAct(
      en ? 'Ask about Brinehold' : '打聽布萊恩港',
      en ? 'Hear local harbor tips' : '問問這座港城的事',
      () => {
        addToast(say(
          '🏛️ 布萊恩港建在 +32m 玄武岩崖上，三響青銅鐘（45／20／5 分）決定全城作息。',
          '🏛️ Brinehold perches on the +32m basalt cliff; the three bronze bells (45/20/5m) govern the whole town.'
        ), 'info');
      }
    );
  } else if (activeNpcId === 'heinz') {
    const q = st.quests.bell_listener;
    const planted = q.pipes.filter(Boolean).length;
    if (q.status === 'available') {
      addAct(
        en ? 'Accept Quest: The Bell-Listener of Brinehold' : '接取支線《聽鐘的測潮人》',
        en ? 'Receive three bronze resonance pipes' : '領取三根青銅共鳴水位管',
        () => {
          q.status = 'active';
          engine.questLog?.accept?.(15, 'bell_listener');
          engine.audio.playTuningFork(132, false);
          addToast(say(
            '📜 已接取《聽鐘的測潮人》！低潮時前往底谷 3 處藍色標記點按 [E] 打入青銅水位管。',
            '📜 Accepted "The Bell-Listener of Brinehold"! Drive the 3 bronze pipes at the blue markers during low tide.'
          ), 'good');
        }, true
      );
    } else if (q.status === 'active' && planted >= 3) {
      addAct(
        en ? 'Report All 3 Resonance Pipe Readings' : '回報 3 根水位管數據',
        en ? 'Claim Calibrated Tide-Gauge Pocket Dial + 1,800 Col' : '領取《校準懷錶型潮汐刻度尺》＋ 1,800 Col',
        async () => {
          await engine.questLog?.accept?.(15, 'bell_listener');
          await engine.questLog?.advance?.(15, 'bell_listener', 'accept');
          await engine.questLog?.advance?.(15, 'bell_listener', 'plant-pipes');
          await engine.questLog?.advance?.(15, 'bell_listener', 'report');
          const reward = await engine.questLog?.claim?.(15, 'bell_listener');
          if (!reward && q.status === 'completed') return;
          q.status = 'completed';
          f.flag_f015_resonance_pipes_calibrated = true;
          st.hasDial = true;
          const paid = payReward(st, 'quest.bell_listener', () => {
            st.col += 1800;
          });
          engine.celebrate();
          if (!paid) engine.cb.onRewardRepeat();
          else addToast(say(
            '🧭 任務完成！獲得《校準懷錶型潮汐刻度尺》與 1,800 Col，HUD 已解鎖迷宮提前 9m15s 精準倒數！',
            '🧭 Quest Complete! Earned Calibrated Tide-Gauge Pocket Dial + 1,800 Col. Your HUD now tracks the 9m 15s early labyrinth surge!'
          ), 'good');
        }, true
      );
    }
    const chartMapPrice = 120;
    addAct(
      en ? `Buy Fjord Survey Chart (${chartMapPrice} Col)` : `購買峽灣探勘海圖（${chartMapPrice} Col）`,
      en ? 'S13: Reveals Crustflat / Cliffline / Fen map info (visit on foot to unlock warp)' : 'S13 解鎖鹽灘／斷崖／鹽沼地圖資訊（未到訪前不可傳送）',
      () => {
        if (st.col < chartMapPrice) return addToast(say('柯爾不足！', 'Not enough Col!'), 'warn');
        if (engine.exploration?.chartFjord?.()) {
          st.col -= chartMapPrice;
          addToast(say(
            '🗺️ 已購得峽灣海圖！地圖已顯示鄰近區域（快捷傳送仍需親自抵達後解鎖）。',
            '🗺️ Fjord chart purchased! Nearby zones now appear on your map (fast travel still requires visiting on foot).'
          ), 'good');
        } else {
          addToast(say('⚠️ 地圖紀錄暫時無法保存，本次不收費。', '⚠️ Could not save map data—you were not charged.'), 'warn');
        }
      }
    );
    const chartPrice = f.flag_f015_north_niche_prioritized ? 27 : 30;
    addAct(
      en ? `Buy Daily Hand-Copied Tide Chart (${chartPrice} Col)` : `購買當日手抄潮汐表（${chartPrice} Col）`,
      en ? 'Read live water level, pillar pitch & Quench-Vault window' : '即時讀取水位、鋼柱頻率與淬火室露口條件',
      () => {
        if (st.col < chartPrice) return addToast(say('柯爾不足！', 'Not enough Col!'), 'warn');
        st.col -= chartPrice;
        engine.audio.playTuningFork(68, true);
        addToast(say(
          `📜 檢閱潮汐表：目前水位 ${engine.waterY.toFixed(1)}m，鋼柱頻率 ${engine.pillarHz.toFixed(0)} Hz，沉鐵淬火室於水位 <1.2m 開啟！`,
          `📜 Tide Chart: Water ${engine.waterY.toFixed(1)}m, Pillar pitch ${engine.pillarHz.toFixed(0)} Hz—Submerged Quench-Vault opens below 1.2m!`
        ), 'info');
      }
    );
    actions.push(row('journal', en ? 'Check Main Arc: Before the Bronze Bell Tolls' : '檢視主線《搶在鐘響之前》聯軍進度', en ? 'Open Quest Journal & World Flags' : '前往任務日誌與 World Flags', 'journal'));
  } else if (activeNpcId === 'marta') {
    const q = st.quests.salt_convoy;
    const ore = st.materials.weathered_steel_ore || 0;
    const leather = st.materials.fen_leather || 0;
    if (q.status !== 'completed') {
      if (q.status === 'available') {
        addAct(
          en ? 'Side with Marta (Branch B)' : '接受瑪爾塔方案（分支 B）',
          en ? 'Gather Weathered Steel Ore ×2 + Fen Leather ×2 to re-strand the cables' : '收集風蝕精鋼碎塊×2 ＋ 沼澤韌革×2 重絞主鋼索',
          () => {
            q.status = 'active';
            q.choice = 'B';
            addToast(say(
              '📜 已選《鹽道渡口的第一班籠》分支 B！前往鋼柱潮穴採礦並到西南海霧鹽沼狩獵礁霧蜥。',
              '📜 Chose Branch B of "First Cage Across the Salt Crossing"! Mine in Rivet-Pillar Hollow and hunt Reef-Mist Monitors in Brine-Mist Fen.'
            ), 'good');
          }, true
        );
      }
      if (ore >= 2 && leather >= 2) {
        addAct(
          en ? 'Deliver Ore ×2 + Fen Leather ×2 · Re-Strand Cables' : '交付精鋼×2 ＋ 韌革×2 · 重絞主鋼索',
          en ? '+25% cage speed, lifetime free pass, 1,600 Col & Fillets ×4' : '吊籠永久提速 25%、終身免票、1,600 Col 與魚排×4',
          () => {
            const paid = payReward(st, 'quest.salt_convoy', () => {
              st.materials.weathered_steel_ore -= 2;
              st.materials.fen_leather -= 2;
              st.col += 1600;
              st.items['item-f015-smoked-fjord-fillet'] = (st.items['item-f015-smoked-fjord-fillet'] || 0) + 4;
            });
            q.status = 'completed';
            q.choice = 'B';
            f.flag_f015_cableway_reinforced = true;
            st.freeCablePass = true;
            engine.celebrate();
            if (!paid) engine.cb.onRewardRepeat();
            else addToast(say(
              '🚠 主懸索渡口全面升級！獲得終身免費通行牌、1,600 Col、魚排 ×4，強風紅旗門檻放寬至 16 m/s！',
              '🚠 Main Triple Cableway upgraded! Earned lifetime free pass, 1,600 Col, Fillets ×4, and 16 m/s wind tolerance!'
            ), 'good');
          }, true
        );
      }
    }
    addAct(
      en ? 'Board West Cableway to Saltledge' : '從西站搭乘高空懸索吊籠前往東岸',
      st.freeCablePass ? (en ? 'Lifetime Free Pass active' : '持有免費通行牌') : (en ? '15 Col one-way · 116m playable span (650m lore)' : '單程 15 Col · 實走跨度 116m（全層設定 650m）'),
      () => {
        closeWindow();
        engine.requestCablewayFromDialog?.('west');
        return 'closed';
      }
    );
  } else if (activeNpcId === 'tobias') {
    const q = st.quests.salt_convoy;
    const filletP = getPrice(180, 'food', f);
    const oilP = getPrice(320, 'oil', f);
    if (q.status !== 'completed') {
      if (q.status === 'available') {
        addAct(
          en ? 'Side with Tobias (Branch A)' : '接受托比亞斯方案（分支 A）',
          en ? 'Clear 3 crustaceans on White Crustflat to escort the convoy' : '清剿白殼鹽灘 3 隻甲獸護送鹽車',
          () => {
            q.status = 'active';
            q.choice = 'A';
            addToast(say(
              '📜 已選《鹽道渡口的第一班籠》分支 A！下切白殼鹽灘擊敗 3 隻鹽殼寄居蟹或巨螯蝦即可交貨。',
              '📜 Chose Branch A of "First Cage Across the Salt Crossing"! Defeat 3 hermits or lobsters on White Crustflat.'
            ), 'good');
          }, true
        );
      } else if (q.choice === 'A' && (q.canyonKills || 0) >= 3) {
        addAct(
          en ? 'Complete Canyon Convoy Delivery' : '完成底谷搶運交貨',
          en ? 'Permanent -15% on oil & food + Col, Fillets ×4, Anti-Rust Oil ×3' : '防鏽油／料理永久 85 折 ＋ 柯爾、魚排×4、防鏽油×3',
          () => {
            q.status = 'completed';
            f.flag_f015_salt_convoy_canyon_route = true;
            const bonus = f.flag_f015_south_niche_prioritized ? 2000 : 1600;
            const paid = payReward(st, 'quest.salt_convoy', () => {
              st.col += bonus;
              st.items['item-f015-smoked-fjord-fillet'] = (st.items['item-f015-smoked-fjord-fillet'] || 0) + 4;
              st.items['item-f015-salt-bath-oil'] = (st.items['item-f015-salt-bath-oil'] || 0) + 3;
            });
            engine.celebrate();
            if (!paid) engine.cb.onRewardRepeat();
            else addToast(say(
              `🎉 商隊搶運成功！獲得 ${bonus} Col、魚排 ×4、防鏽油 ×3，全城油料與料理永久 85 折！`,
              `🎉 Convoy delivered! Gained ${bonus} Col, Fillets ×4, Anti-Rust Oil ×3, and permanent -15% on oil & food!`
            ), 'good');
          }, true
        );
      }
    }
    addAct(
      en ? `Buy Smoked Fjord-Salt Fillet (${filletP} Col)` : `購買《煙燻峽鹽魚排》（${filletP} Col）`,
      en ? 'Restores 380 HP and grants Warmth' : '回復 380 HP 並附加驅寒穩息',
      () => {
        if (st.col < filletP) return addToast(say('柯爾不足！', 'Not enough Col!'), 'warn');
        st.col -= filletP;
        st.items['item-f015-smoked-fjord-fillet'] = (st.items['item-f015-smoked-fjord-fillet'] || 0) + 1;
        addToast(say('🍖 已購入《索爾特崖煙燻峽鹽厚切魚排 ×1》！', '🍖 Bought Smoked Fjord-Salt Fillet ×1!'), 'good');
      }
    );
    addAct(
      en ? `Buy Salt-Bath Anti-Rust Oil (${oilP} Col)` : `購買《鹽浴回火防鏽油》（${oilP} Col）`,
      en ? 'Negates Floor 15 salt-spray weapon corrosion' : '抵消第 15 層鹽霧武器腐蝕',
      () => {
        if (st.col < oilP) return addToast(say('柯爾不足！', 'Not enough Col!'), 'warn');
        st.col -= oilP;
        st.items['item-f015-salt-bath-oil'] = (st.items['item-f015-salt-bath-oil'] || 0) + 1;
        addToast(say('🧪 已購入《鹽浴回火防鏽油 ×1》！', '🧪 Bought Salt-Bath Anti-Rust Oil ×1!'), 'good');
      }
    );
    if (!st.hasBoots) {
      addAct(
        en ? 'Buy Hemp-Cleat Salt Boots (1,450 Col)' : '購買《粗麻防滑縛鞋》（1,450 Col）',
        en ? 'Locks minimum wet traction at μ ≥ 0.56' : '鹽泥與濕鹽苔石道防滑強制 ≥ 0.56',
        () => {
          if (st.col < 1450) return addToast(say('柯爾不足！', 'Not enough Col!'), 'warn');
          st.col -= 1450;
          st.hasBoots = true;
          addToast(say('🥾 已裝備《粗麻防滑縛鞋》！白殼鹽灘與濕鹽苔古石道不再打滑！', '🥾 Equipped Hemp-Cleat Salt Boots! No more slipping on mud or moss stone!'), 'good');
        }
      );
    }
    if (!st.hasCoat) {
      const fl = st.materials.fen_leather || 0;
      const cost = fl >= 3 ? 1900 : 4800;
      addAct(
        fl >= 3
          ? (en ? 'Tailor Brine-Mist Slicker Coat (Fen Leather ×3 + 1,900 Col)' : '訂製《礁霧韌革防潮大衣》（韌革×3 ＋ 1,900 Col）')
          : (en ? 'Buy Brine-Mist Slicker Coat (4,800 Col)' : '購買《礁霧韌革防潮大衣》（4,800 Col）'),
        en ? 'Max HP +60 · Cuts knee-deep water drag to -6%' : 'HP 上限 +60 · 水中移速懲罰降為 -6%',
        () => {
          if (st.col < cost) return addToast(say(`柯爾不足（需 ${cost} Col）！`, `Not enough Col (need ${cost} Col)!`), 'warn');
          st.col -= cost;
          if (fl >= 3) st.materials.fen_leather -= 3;
          st.hasCoat = true;
          st.hpMax = Math.max(1260, st.hpMax + 60);
          st.hp = Math.min(st.hpMax, st.hp + 60);
          addToast(say(
            '🧥 已裝備《礁霧韌革防潮大衣》！齊膝海水移速懲罰壓低至 -6%，鹽沼濃霧視野大幅清晰！',
            '🧥 Equipped Brine-Mist Slicker Coat! Knee-deep water drag cut to -6% and fen vision cleared!'
          ), 'good');
        }
      );
    }
    if (st.quests.bazaar_delivery?.status === 'active' && !st.quests.bazaar_delivery.delivered) {
      addAct(
        en ? 'Deliver Felix’s Express Salt Crate' : '交付費利克斯的「急件鹽箱」',
        en ? 'Hand over the sealed crate, then return to Felix for payment' : '完成西崖市集跑商交付步驟，返回海風市集領賞',
        () => {
          st.quests.bazaar_delivery.delivered = true;
          engine.audio.playTuningFork(92, true);
          addToast(say(
            '📦 已將封印鹽箱交給托比亞斯！返回西崖海風市集向費利克斯回報領取 650 Col。',
            '📦 Handed the sealed salt crate to Tobias! Return to Felix at Sea-Breeze Bazaar for 650 Col.'
          ), 'good');
        }, true
      );
    }
    if (st.quests.tide_niche_keeper.status === 'active' && !st.quests.tide_niche_keeper.centralResolved && (st.materials.salted_crab_bait || 0) === 0) {
      addAct(
        en ? 'Buy Salted Crab Bait (300 Col)' : '購買《鹽漬魚餌筐》（300 Col）',
        en ? 'Peacefully relocate the Central Niche hermit crabs (Lotti’s quest)' : '供洛緹支線和平誘遷中央避潮石龕蟹窩',
        () => {
          if (st.col < 300) return addToast(say('柯爾不足！', 'Not enough Col!'), 'warn');
          st.col -= 300;
          st.materials.salted_crab_bait = 1;
          addToast(say(
            '🐟 已購入《鹽漬魚餌筐》！前往中央避潮石龕按 [E] 即可和平誘遷寄居蟹群。',
            '🐟 Bought Salted Crab Bait! Climb to Central Shelter Niche and press [E] to lure the crabs away peacefully.'
          ), 'good');
        }, true
      );
    }
  } else if (activeNpcId === 'klaus') {
    const q = st.quests.quench_seal;
    const oilP = getPrice(320, 'oil', f);
    if (q.status === 'available') {
      addAct(
        en ? 'Accept Hidden Quest: The Forgemaster’s Seal' : '接取隱藏支線《退潮底谷的鍛造鐵印》',
        en ? 'Enter the Submerged Quench-Vault at lowest tide to rub the stele' : '最低潮前往沉鐵淬火室拓印無名鍛造大師石碑',
        () => {
          q.status = 'active';
          addToast(say(
            '📜 已接取《退潮底谷的鍛造鐵印》！最低潮時從鋼柱潮穴往西進入沉鐵淬火室。',
            '📜 Accepted "The Forgemaster’s Seal"! At lowest tide, slip into the west cleft inside Rivet-Pillar Hollow.'
          ), 'good');
        }, true
      );
    } else if (q.status === 'active' && q.rubbed) {
      addAct(
        en ? `Deliver Stele Rubbing (${q.choice === 'B' ? 'Branch B: Intact Rubbing' : 'Branch A: Partial Lines'})` : `交付石碑拓印（${q.choice === 'B' ? '分支 B 完整拓本' : '分支 A 殘文'}）`,
        en ? 'Unlocks 24h Salt-Bath Tempering + Anti-Rust Oil ×3 + 1,200 Col' : '解鎖 24 小時鹽浴回火工藝 ＋ 防鏽油×3 ＋ 1,200 Col',
        () => {
          q.status = 'completed';
          f.flag_f015_salt_bath_tempering_unlocked = true;
          const paid = payReward(st, 'quest.quench_seal', () => {
            st.col += 1200;
            st.items['item-f015-salt-bath-oil'] = (st.items['item-f015-salt-bath-oil'] || 0) + 3;
          });
          if (q.choice === 'B') st.oilTimerMin = 24 * 60;
          engine.celebrate();
          if (!paid) engine.cb.onRewardRepeat();
          else addToast(say(
            '🔥 克勞斯右槽燃起紅焰！解鎖 24 小時鹽浴回火防鏽工藝，獲得防鏽油 ×3 與 1,200 Col！',
            '🔥 Klaus fires up the right tank! Unlocked 24h Salt-Bath Tempering, plus Anti-Rust Oil ×3 and 1,200 Col!'
          ), 'good');
        },
        true
      );
    }
    const repCost = st.hasFalchion ? 0 : 80;
    addAct(
      en ? `Repair & Sharpen Weapon (${repCost === 0 ? 'Free with LA' : `${repCost} Col`})` : `武器修繕磨刃（${repCost === 0 ? 'LA 免費' : `${repCost} Col`}）`,
      en ? 'Restores weapon durability to 100% immediately' : '立刻將武器耐久度恢復至 100%',
      () => {
        if (st.col < repCost) return addToast(say('柯爾不足！', 'Not enough Col!'), 'warn');
        st.col -= repCost;
        st.durability = 100;
        detail(engine.audio,'repair');
        addToast(say('🔧 克勞斯替你仔細研磨除鏽，武器耐久度恢復 100%！', '🔧 Klaus grinds off the rust and hones your edge—durability back to 100%!'), 'good');
      }
    );
    addEnhanceActs(addAct);
    if (f.flag_f015_salt_bath_tempering_unlocked) {
      addAct(
        en ? '24h Salt-Bath Anti-Rust Tempering (150 Col)' : '進行 24 小時「鹽浴回火防鏽加工」（150 Col）',
        en ? 'Full durability + 24h immunity to brine corrosion' : '耐久回滿且 24 小時免疫鹽霧腐蝕',
        () => {
          if (st.col < 150) return addToast(say('柯爾不足！', 'Not enough Col!'), 'warn');
          st.col -= 150;
          st.oilTimerMin = 24 * 60;
          st.durability = 100;
          addToast(say(
            '♨️ 刀刃浸入熔融鹽浴泛出青灰氧化膜！24 小時完全免疫鹽霧耐久腐蝕！',
            '♨️ Molten salt leaves a blue-grey oxide sheen—immune to salt-spray wear for 24h!'
          ), 'good');
        }
      );
    }
    addAct(
      en ? `Buy Salt-Bath Anti-Rust Oil (${oilP} Col)` : `購買《鹽浴回火防鏽油》（${oilP} Col）`,
      en ? 'Portable anti-rust coating' : '隨身備用防鏽塗層',
      () => {
        if (st.col < oilP) return addToast(say('柯爾不足！', 'Not enough Col!'), 'warn');
        st.col -= oilP;
        st.items['item-f015-salt-bath-oil'] = (st.items['item-f015-salt-bath-oil'] || 0) + 1;
        addToast(say('🧪 已購入《鹽浴回火防鏽油 ×1》！', '🧪 Bought Salt-Bath Anti-Rust Oil ×1!'), 'good');
      }
    );
    const craftOilReady = (st.materials.salt_shell_shard || 0) >= 1 && (st.materials.weathered_steel_ore || 0) >= 1;
    addAct(
      en ? 'Brew Salt-Bath Anti-Rust Oil (Salt Shell ×1 + Steel Ore ×1)' : '調製《鹽浴回火防鏽油》（鹽甲×1＋精鋼×1）',
      en ? `S17 Brewing · Current Lv.${engine.lifeSkills?.proficiency?.level?.('brew') ?? 1}` : `S17 生活技能調製 · 目前調製 Lv.${engine.lifeSkills?.proficiency?.level?.('brew') ?? 1}`,
      () => {
        const inv = engine.lifeSkills.inventory;
        const shells = st.materials.salt_shell_shard || 0;
        const ore = st.materials.weathered_steel_ore || 0;
        const haveShell = inv.count('salt_shell_shard');
        const haveOre = inv.count('weathered_steel_ore');
        if (shells > haveShell) inv.add('salt_shell_shard', shells - haveShell);
        if (ore > haveOre) inv.add('weathered_steel_ore', ore - haveOre);
        const res = engine.lifeSkills.recipes.craft('craft_anti_rust_oil');
        if (!res?.ok) return addToast(say('材料不足（需結晶鹽甲片×1 ＋ 風蝕精鋼碎塊×1）！', 'Missing materials (need Crystal Salt Shell ×1 + Weathered Steel Ore ×1)!'), 'warn');
        st.materials.salt_shell_shard = Math.max(0, shells - 1);
        st.materials.weathered_steel_ore = Math.max(0, ore - 1);
        st.items['item-f015-salt-bath-oil'] = (st.items['item-f015-salt-bath-oil'] || 0) + 1;
        st.lifeSkills = engine.lifeSkills.toJSON();
        addToast(say(
          `⚗️ 調製成功！獲得《鹽浴回火防鏽油 ×1》（調製 Lv.${engine.lifeSkills.proficiency.level('brew')}）`,
          `⚗️ Brewed Salt-Bath Anti-Rust Oil ×1! (Brewing Lv.${engine.lifeSkills.proficiency.level('brew')})`
        ), 'good');
      }, craftOilReady
    );
  } else if (activeNpcId === 'lotti') {
    const q = st.quests.tide_niche_keeper;
    if (q.status === 'active' && q.northRopeFound && !q.leftSupply) {
      addAct(
        en ? 'Leave Extra Supplies in the Third Niche' : '在第三座石龕自願留下補給',
        en ? 'Lotti mails back Fen Leather ×2' : '換取洛緹回寄《沼澤韌革 ×2》',
        () => {
          q.leftSupply = true;
          const paid = payReward(st, 'gift.lotti_supply', () => {
            st.materials.fen_leather = (st.materials.fen_leather || 0) + 2;
          });
          if (!paid) engine.cb.onRewardRepeat();
          else addToast(say(
            '📜 洛緹回寄《沼澤韌革 ×2》與字條：「你的結晶救了採鹽人的腳踝。謝那個留退路的人。」',
            '📜 Lotti sent Fen Leather ×2 with a note: "Your crystal saved a salter’s ankle. Thanks to whoever left a way back."'
          ), 'good');
        }
      );
    }
    if (q.status === 'available') {
      addAct(
        en ? 'Accept Quest: Before the Bell, Mend the Ladder' : '接取支線《鐘響之前，先把梯子修好》',
        en ? '@bruceko Community Side · Receive three brass status tags' : '@bruceko 共創支線 · 領取三面黃銅狀態牌',
        () => {
          q.status = 'active';
          addToast(say(
            '🪜 已接取 @bruceko 共創支線《鐘響之前，先把梯子修好》！低潮時前往南龕、中央龕與北龕調查。',
            '🪜 Accepted @bruceko’s "Before the Bell, Mend the Ladder"! Inspect South, Central, and North Niches at low tide.'
          ), 'good');
        }, true
      );
    } else if (q.status === 'active' && q.southInspected && q.centralResolved) {
      addAct(
        en ? 'Prioritize Full Repair of North Niche (Raiders’ Retreat)' : '優先完整修復「北龕」（攻略組退路）',
        en ? 'Title "Watcher of the Way Back", 1,400 Col, -10% tide charts' : '稱號「退路守望者」、1,400 Col、潮汐表 9 折',
        () => {
          q.status = 'completed';
          q.priority = 'north';
          f.flag_f015_tide_niches_inspected = true;
          f.flag_f015_north_niche_prioritized = true;
          const paid = payReward(st, 'quest.tide_niche_keeper', () => {
            st.col += 1400;
          });
          st.title = '退路守望者';
          if (q.centralResolved === 'relocated') st.hasBoots = true;
          engine.celebrate();
          if (!paid) engine.cb.onRewardRepeat();
          else addToast(say(
            '🪜 任務完成！獲得稱號「退路守望者」、1,400 Col' + (q.centralResolved === 'relocated' ? ' 與洛緹親手綁的《粗麻防滑縛鞋》！' : '！'),
            '🪜 Quest Complete! Earned Title "Watcher of the Way Back", 1,400 Col' + (q.centralResolved === 'relocated' ? ', and Lotti’s hand-lashed Hemp-Cleat Salt Boots!' : '!')
          ), 'good');
        }, true
      );
      addAct(
        en ? 'Prioritize Full Repair of South Niche (Salters’ Lifeline)' : '優先完整修復「南龕」（採鹽村生路）',
        en ? 'Title "Watcher of the Way Back", 1,400 Col, higher caravan pay' : '稱號「退路守望者」、1,400 Col、商隊報酬提升',
        () => {
          q.status = 'completed';
          q.priority = 'south';
          f.flag_f015_tide_niches_inspected = true;
          f.flag_f015_south_niche_prioritized = true;
          const paid = payReward(st, 'quest.tide_niche_keeper', () => {
            st.col += 1400;
          });
          st.title = '退路守望者';
          if (q.centralResolved === 'relocated') st.hasBoots = true;
          engine.celebrate();
          if (!paid) engine.cb.onRewardRepeat();
          else addToast(say(
            '🪜 任務完成！獲得稱號「退路守望者」、1,400 Col' + (q.centralResolved === 'relocated' ? ' 與洛緹親手綁的《粗麻防滑縛鞋》！' : '！'),
            '🪜 Quest Complete! Earned Title "Watcher of the Way Back", 1,400 Col' + (q.centralResolved === 'relocated' ? ', and Lotti’s hand-lashed Hemp-Cleat Salt Boots!' : '!')
          ), 'good');
        }, true
      );
    }
  } else if (activeNpcId === 'felix') {
    const q = st.quests.bazaar_delivery;
    if (q?.status === 'available') {
      addAct(
        en ? 'Accept Quest: Express Salt Cargo from West Bazaar' : '接取支線《西崖市集的急件鹽箱》',
        en ? 'Deliver sealed salt to Tobias in Saltledge (650 Col + Oil ×2)' : '把封印精鹽送交東岸索爾特崖托比亞斯（650 Col ＋ 防鏽油×2）',
        () => {
          q.status = 'active';
          engine.questLog?.accept?.(15, 'bazaar_delivery');
          addToast(say(
            '📦 已接取《西崖市集的急件鹽箱》！前往東岸索爾特崖找托比亞斯交貨。',
            '📦 Accepted "Express Salt Cargo"! Bring the crate to Tobias in Saltledge.'
          ), 'good');
        }, true
      );
    } else if (q?.status === 'active' && q.delivered) {
      addAct(
        en ? 'Report Express Delivery Complete' : '回報急件鹽箱已送達',
        en ? 'Claim 650 Col + Salt-Bath Anti-Rust Oil ×2' : '領取 650 Col ＋ 鹽浴防鏽油 ×2',
        () => {
          q.status = 'completed';
          const paid = payReward(st, 'quest.bazaar_delivery', () => {
            st.col += 650;
            st.items['item-f015-salt-bath-oil'] = (st.items['item-f015-salt-bath-oil'] || 0) + 2;
          });
          engine.celebrate();
          if (!paid) engine.cb.onRewardRepeat();
          else addToast(say('🎉 《西崖市集的急件鹽箱》完成！獲得 650 Col 與防鏽油 ×2！', '🎉 "Express Salt Cargo" Complete! Gained 650 Col and Anti-Rust Oil ×2!'), 'good');
        }, true
      );
    }
  } else if (activeNpcId === 'mina') {
    const q = st.quests.twin_beacon;
    if (q?.status === 'available') {
      addAct(
        en ? 'Accept Quest: Harmonic Chime of the Twin Beacons' : '接取支線《雙岬燈塔的潮鐘和聲》',
        en ? 'Climb SE Cape Great Lighthouse and ring the 4-tone sequence' : '登上南東岬角大燈塔，敲響 4 音順序記憶鐘聲',
        () => {
          q.status = 'active';
          engine.questLog?.accept?.(15, 'twin_beacon');
          addToast(say(
            '🔔 已接取《雙岬燈塔的潮鐘和聲》！前往南東岬角大燈塔（X 221, Z 208）操作潮鐘。',
            '🔔 Accepted "Harmonic Chime of the Twin Beacons"! Head to SE Cape Great Lighthouse (X 221, Z 208).'
          ), 'good');
        }, true
      );
    } else if (q?.status === 'completed') {
      addAct(
        en ? 'Re-listen to Twin-Beacon Resonance Notes' : '重聽燈塔潮鐘對音筆記',
        en ? 'Twin-cape harmony calibrated' : '雙岬和聲已校準完成',
        () => {
          engine.audio.playTuningFork(110, true);
          addToast(say('🔔 西崖與南東燈塔共振完美同步！', '🔔 West cliff and SE lighthouse ring in perfect harmony!'), 'info');
        }
      );
    }
  } else if (activeNpcId === 'ingrid') {
    const q = st.quests.windmill_sync;
    if (q?.status === 'available') {
      addAct(
        en ? 'Accept Quest: Windmill Brine-Pump Sync' : '接取支線《風車鹽田的轉速校準》',
        en ? 'Calibrate the governor valve via Timing Bar (800 Col + Fillets ×3 + Ore ×3)' : '通過「時機條」機關校準抽鹵風車閥門（800 Col ＋ 魚排×3 ＋ 精鋼×3）',
        () => {
          q.status = 'active';
          engine.questLog?.accept?.(15, 'windmill_sync');
          addToast(say(
            '🌬️ 已接取《風車鹽田的轉速校準》！在風車旁（X 218, Z 4）按 [E] 校準轉速閥。',
            '🌬️ Accepted "Windmill Brine-Pump Sync"! Press [E] by the windmill valve (X 218, Z 4).'
          ), 'good');
        }, true
      );
    } else if (q?.status === 'active' && !q.synced) {
      addAct(
        en ? 'Calibrate Windmill Speed Valve Now' : '立刻現場校準風車轉速閥',
        en ? 'Open shared Timing Bar puzzle panel' : '開啟「時機條」共用解謎面板',
        () => {
          closeWindow();
          openPuzzleModal({
            questId: 'windmill_sync',
            kind: 'windmill_sync',
            title: en ? 'Windmill Brine-Pump Sync (Timing Bar)' : '風車抽鹵轉速校準（時機條）',
            onSolved: () => engine._completePuzzleQuest?.('windmill_sync')
          });
          return 'closed';
        }, true
      );
    }
  } else if (activeNpcId === 'baron') {
    const q = st.quests.ruin_valves;
    if (q?.status === 'available') {
      addAct(
        en ? 'Accept Quest: NW Ruins Pressure-Valve Array' : '接取支線《北西古閘的洩壓機關》',
        en ? 'Solve the 3×3 Lights Out lock at NW Ruins (1,100 Col + Gear Cores ×2)' : '破解北西古閘遺跡 3×3 燈陣（1,100 Col ＋ 齒輪軸芯×2）',
        () => {
          q.status = 'active';
          engine.questLog?.accept?.(15, 'ruin_valves');
          addToast(say(
            '⚔️ 已接取《北西古閘的洩壓機關》！前往北西古閘遺跡（X -115, Z -204）操作洩壓燈陣。',
            '⚔️ Accepted "NW Ruins Pressure-Valve Array"! Head to NW Old Sluice Ruins (X -115, Z -204).'
          ), 'good');
        }, true
      );
    }
    actions.push(row('warp-nw_ruins', en ? 'Go to NW Old Sluice Ruins' : '前往北西古閘遺跡群', canWarpToLandmark('nw_ruins') ? (en ? 'Visited—ready for fast travel' : '已到訪，可直接快速傳送') : (en ? '🔒 Visit on foot first to unlock fast travel (S13)' : '🔒 須先親自抵達探索後解鎖傳送（S13 規則）'), canWarpToLandmark('nw_ruins') ? 'map' : 'seal', false, !canWarpToLandmark('nw_ruins')));
  } else if (activeNpcId === 'otto') {
    const q = st.quests.smuggler_vault;
    if (q?.status === 'available') {
      addAct(
        en ? 'Accept Quest: Smuggler Vault at Reef-Cove' : '接取支線《南西暗礁的走私鹽庫》',
        en ? 'Crack the 3-digit 1A2B chest at Reef-Cove Wharf (950 Col)' : '前往礁灣漁村碼頭破解 3 碼 1A2B 密碼鐵箱（950 Col）',
        () => {
          q.status = 'active';
          engine.questLog?.accept?.(15, 'smuggler_vault');
          addToast(say(
            '🗝️ 已接取《南西暗礁的走私鹽庫》！前往礁灣漁村碼頭（X -208, Z 162）破解密碼箱。',
            '🗝️ Accepted "Smuggler Vault at Reef-Cove"! Head to Reef-Cove Wharf (X -208, Z 162).'
          ), 'good');
        }, true
      );
    }
    addSmokeAct(addAct);
    actions.push(row('warp-reef_cove', en ? 'Go to Reef-Cove Wharf' : '前往礁灣漁村碼頭', canWarpToLandmark('reef_cove') ? (en ? 'Visited—ready for fast travel' : '已到訪，可直接快速傳送') : (en ? '🔒 Visit on foot first to unlock fast travel (S13)' : '🔒 須先親自抵達探索後解鎖傳送（S13 規則）'), canWarpToLandmark('reef_cove') ? 'map' : 'seal', false, !canWarpToLandmark('reef_cove')));
  } else if (activeNpcId === 'ren') {
    actions.push(row('boss', en ? 'Review Sunken Sluice Boss Assault' : '檢視北端沉潮海閘總攻路線', en ? 'Challenge Crassus the Tide-Breaker directly' : '直接挑戰守層 Boss 斷潮重螯・克萊斯', 'sword'));
    actions.push(row('map', en ? 'Open 8.6 km Full-Disc Map' : '開啟 Ø8.6 km 圓盤地形圖', en ? 'Inspect NE Raid Camp and nearby landmarks' : '查看北東前進營與周邊地標位置', 'map'));
  } else if (TIDEFOLK_TALK[activeNpcId]) {
    const who = activeNpcId;
    for (const topic of TIDEFOLK_TALK[who]) {
      addAct(en ? topic.en : topic.zh, en ? topic.subEn : topic.subZh, () => {
        if (topic.key === 'tide') npcQuoteOverride = tideReport();
        else if (topic.key === 'wind') npcQuoteOverride = ivoWindReport(WEATHERS[engine.weatherIdx]?.wind, f.flag_f015_cableway_reinforced ? 16 : 14, en);
        else {
          const key = `${who}:${topic.key}`, turn = npcTalkTurns.get(key) || 0;
          npcTalkTurns.set(key, turn + 1);
          npcQuoteOverride = topic.lines[turn % topic.lines.length][en ? 1 : 0];
        }
        if (topic.sound) engine.audio.playTuningFork(topic.sound, true);
      });
    }
  }

  const shopId = def.shopId || (activeNpcId === 'klaus' ? 'smithy_exchange' : null);
  const shopHtml = shopId ? renderShopSection(shopId) : '';
  const roleLabel = en ? (CORE_NPC_EN[activeNpcId]?.role || def.roleEn || def.role) : def.role;

  return `<div class="f15-npc-role">${esc(roleLabel)}</div>
    <div class="f15-quote" id="f15-npc-quote"></div>
    ${shopHtml}
    ${caption(en ? 'ACTIONS & QUESTS' : '互動與任務選項')}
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
  memory: ['瀏覽器現在無法保存，重新載入後不會留下', 'the browser cannot store it now, so it would be lost after a reload'],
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
window.addEventListener('keydown', (e) => {
  if (!talk.open || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || e.target?.closest?.('input, textarea, select, [contenteditable]')) return;
  if (e.repeat ? ['KeyE', 'Enter', 'Escape'].includes(e.code) : talk.key(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);

function lockEngine() {
  const paused = sheet.open || ask.open || !!puzzleDialog?.open || crafts.open || !!touchHud?.editing;
  if (paused) unbindKeyboard?.release?.();
  engine?.setPaused?.(paused);
}

function show(id, update = false) {
  const first = !sheet.open;
  if (!first && !update && page === id) return;
  talk.stop();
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
  const en = lang === 'en';
  let heading = (en ? (TABS_EN[id] || EXTRAS_EN[id]) : null) || tabs[id] || extras[id];
  if (id === 'npc') {
    const def = npcDef(activeNpcId);
    const subEn = CORE_NPC_EN[activeNpcId]?.role || def?.roleEn || def?.role || 'DIALOGUE';
    heading = [def ? (en ? (CORE_NPC_EN[activeNpcId]?.name || def.en || def.name) : def.name) : (en ? 'Dialogue' : '交談'), def ? (en ? subEn.toUpperCase() : def.en.toUpperCase()) : 'DIALOGUE'];
  } else if (id === 'item') {
    const it = ITEMS[activeItemId];
    heading = [it ? (en ? it.en : it.name) : (en ? 'Item Detail' : '物產詳情'), it ? (en ? 'ITEM DETAIL' : it.en.toUpperCase()) : 'ITEM DETAIL'];
  }
  menu.render({
    id,
    heading,
    html: content(id),
    nav: rail,
    hasBack: stack.length > 0,
    info: prefs.show ? (en ? 'Observatory Mode' : '觀測模式') : (en ? 'Exploration Mode' : '探索模式'),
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

const npcTalkTurns = new Map();
const roleActionTurns = new Map();
const eggMemory = { lastChatNpc: null, chatStreak: 0, sawEast: false, sawWest: false, airBought: 0, fishSteps: new Map() };
let npcQuoteOverride = null;
let activeRiddle = null;
let shopChatterTurn = 0;
function currentTalkContext() {
  const wObj = WEATHERS[engine?.weatherIdx || 0] || {};
  return {
    waterY: engine?.waterY,
    weather: `${wObj.id || ''} ${wObj.name || ''} ${wObj.en || ''}`,
    hour: engine?.aincradClock?.time?.hours ?? 10,
    flags: engine?.state?.world_flags || {}
  };
}

function buildNpcQuoteText(npcId) {
  if (npcQuoteOverride) return npcQuoteOverride;
  const def = npcDef(npcId);
  if (!def) return '';
  if (def.q) {
    if (def.shopId && !engine.disc.story._turns?.has(npcId) && !def.q.named) {
      const en = lang === 'en';
      const g = pickShopChatter(def.shopId, 'greet', def.q.idx || 0, en ? 'en' : 'zh');
      engine.disc.story._turns?.set(npcId, 1);
      return en ? `“${g}”` : `「${g}」`;
    }
    return engine.disc.story.quote(npcId);
  }
  if (def.villager) {
    const turn = npcTalkTurns.get(npcId) || 0;
    npcTalkTurns.set(npcId, turn + 1);
    if (turn === 0) return lang === 'en' ? def.villager.quoteEn : def.villager.quoteZh;
    const en = lang === 'en';
    const line = pickTalkLine({
      role: def.roleKey || 'merchant',
      site: def.villager.shortId === 'marin' ? 'market' : 'westlookout',
      idx: def.villager.shortId === 'marin' ? 7 : 13,
      turn: turn - 1,
      context: currentTalkContext(),
      lang: en ? 'en' : 'zh'
    });
    return en ? `“${line}”` : `「${line}」`;
  }
  if (def.crowd) {
    const en = lang === 'en';
    const per = def.crowd.persona;
    const turn = npcTalkTurns.get(npcId) || 0;
    npcTalkTurns.set(npcId, turn + 1);
    const line = pickTalkLine({
      role: per.roleKey || 'townsfolk',
      site: '',
      idx: def.crowd.index || 0,
      turn,
      context: currentTalkContext(),
      lang: en ? 'en' : 'zh'
    });
    return en ? `“${line}”` : `「${line}」`;
  }
  const st = engine.state;
  const f = st.world_flags;
  const en = lang === 'en';
  let text = `${en ? (CORE_NPC_EN[npcId]?.catchphrase || def.catchphrase) : def.catchphrase}\n\n`;
  if (TIDEFOLK_TALK[npcId]) {
    text += tidefolkAside(npcId, { phase: engine.tidePhase?.id, bossCleared: f.flag_f015_boss_cleared, reinforced: f.flag_f015_cableway_reinforced }, en);
  } else if (npcId === 'heinz') {
    const planted = st.quests.bell_listener.pipes.filter(Boolean).length;
    if (f.flag_f015_boss_cleared) text += en
      ? '(Taps his brass tuning fork with a faint smile) “From today on, this floor’s bronze bell isn’t a death knell anymore—just the harbor keeping time.”'
      : '（輕敲黃銅音叉露出一絲笑意）「這層的潮鐘以後不會再是催命鐘，只是這座海港的日常節拍了。」';
    else if (f.flag_f015_resonance_pipes_calibrated) text += en
      ? '“Thanks to you, that 9-minute-15-second Venturi surge at the labyrinth gate is pinned down to the second! DKB and ALS finally agreed to stage a joint raid out of Anchorpost.”'
      : '「多虧了你，沉潮海閘塔北口提前 9 分 15 秒的文丘里湧潮已經徹底鎖死！DKB 與 ALS 兩大公會終於點頭在北岬錨石站聯合突擊。」';
    else text += en
      ? `“The old beta tide charts nearly wiped the vanguard—release shifted the phase by 18 minutes, and the labyrinth gate floods even earlier. Take these three bronze resonance pipes and drive them into Crustflat, Rivet-Pillar Hollow, and the Sluice North Gate at low tide (${planted}/3 placed).”`
      : `「封測舊潮汐表已經害先遣隊差點滅團了——正式版相位偏移 18 分鐘，迷宮北口更是提前湧潮。請帶著我這三根青銅共鳴水位管，在低潮打入鹽灘、鋼柱潮穴與海閘北口（目前進度 ${planted}/3）。」`;
  } else if (npcId === 'marta') {
    const ore = st.materials.weathered_steel_ore || 0;
    const leather = st.materials.fen_leather || 0;
    if (f.flag_f015_cableway_reinforced) text += en
      ? '“Hah! Look at those three freshly stranded high-carbon cables—25% faster, and still running in 16 m/s gusts! Keep my brass pass; every ride across this fjord is on me.”'
      : '「哈哈哈！看看這三條新絞的高碳精鋼主索——提速 25%、16 m/s 強風照跑！你拿著我的免費通行銅牌，這層渡口以後都算我的！」';
    else if (f.flag_f015_salt_convoy_canyon_route) text += en
      ? '“Hmph, Tobias got lucky the bore didn’t swallow him whole... Next time, help me fix the south strand instead of gambling on White Crustflat!”'
      : '「哼，托比亞斯那傢伙命大沒被底谷潮水吞掉……下次換你來修南號主索，別老靠運氣硬闖白殼鹽灘！」';
    else text += en
      ? `“Two strands snapped on the south bearing cable—I’m not sending loaded cages out over a 650-meter drop! Stand on the side of safety (Branch B): bring me Weathered Steel Ore ×2 (have ${ore}) from Rivet-Pillar Hollow and Fen Leather ×2 (have ${leather}) from Brine-Mist Fen, and we’ll lay cables good for ten years!”`
      : `「南號承重鋼索鏽斷了兩股，我絕不讓滿載貨籠硬開！如果你肯站在安全這邊（分支 B），幫我從鋼柱潮穴帶回『風蝕精鋼碎塊 ×2』（現有 ${ore}）與海霧鹽沼『沼澤韌革 ×2』（現有 ${leather}），咱們一天內絞出十年不斷的新主索！」`;
  } else if (npcId === 'tobias') {
    const q = st.quests.salt_convoy;
    if (f.flag_f015_salt_convoy_canyon_route) text += en
      ? '“You saved the convoy’s deadline—all three east-cliff workshops stay open! Anti-rust oil and smoked fillets are 15% off for you, permanently.”'
      : '「多虧你替商隊搶下交期，東岸三間鹽村工坊都保住了！防鏽油與煙燻魚排全部給你永久八五折！」';
    else if (f.flag_f015_cableway_reinforced) text += en
      ? '“We ate a thirty-percent hit on spoiled fish this run, sure—but watching those new cages glide steady through the night... I’ll take a ten-year crossing over one week’s margin.”'
      : '「雖然這趟折損了三成鮮魚利潤，但看著夜裡平穩滑過峽谷的新吊籠……換一條十年不斷的路，這筆長線帳我認了。」';
    else text += en
      ? `“Marta’s got the red flag up, and twelve and a half crates of smoked fillets are going to spoil! Escort my salt convoy across low-tide White Crustflat (Branch A: clear crustaceans ${q.canyonKills || 0}/3) and I’ll lock in a permanent 15% discount on oil and food!”`
      : `「瑪爾塔拉下紅旗不放貨，但我這 12 箱半煙燻魚排再拖就要變質了！若你願幫我走低潮白殼鹽灘護航（分支 A：擊破底谷甲獸 ${q.canyonKills || 0}/3），我立刻讓全城防鏽油與料理永久八五折！」`;
  } else if (npcId === 'klaus') {
    if (st.hasFalchion) text += en
      ? '(Eyes bright on your Tide-Cleaver Falchion) “That natural blue-grey anti-rust oxide film is a living textbook—the exact lost craft of the Unnamed Forgemaster! Today’s sharpening is on the house.”'
      : '（眼神發亮地盯著你的《碎潮曲刃》）「這刀面天然生成的青灰抗鹽氧化膜簡直是活教材！跟失傳的無名大師鹽浴工藝如出一轍——今天這趟保養免費！」';
    else if (f.flag_f015_salt_bath_tempering_unlocked) text += f.flag_f015_f033_forgemaster_clue_intact
      ? (en ? '“The intact lower line reads: ‘Wind cut, salt tamed; the next furnace sleeps deep in the stone of Floor 33...’ Whenever you need 24-hour salt-bath tempering, my forge is hot.”' : '「完整的碑底落款寫著：『風已切、鹽已馴；下一爐在三十三層沉岩深處……』這份 24 小時鹽浴回火防鏽加工，我隨時替你開爐！」')
      : (en ? '“From the upper lines you brought back, I’ve restored the 24-hour salt-bath tempering mix! Bring your blade by anytime for a hot brine dip.”' : '「靠你帶回來的上半部殘文，我總算還原出 24 小時鹽浴回火防鏽塗層了！隨時把武器拿來泡一趟熱鹽槽吧。」');
    else text += en
      ? '“When the tide drops below 1.2 meters, a west cleft in Rivet-Pillar Hollow exposes the lost Submerged Quench-Vault. A giant lobster guards the cracked stele inside—smash dry salt crust at the entrance to lure it out if you don’t want the fighting to shatter the lower inscription!”'
      : '「最低潮水位退到 1.2m 以下時，鋼柱潮穴西側裂縫會露出失傳的『沉鐵淬火室』。洞裡盤踞著一隻巨螯蝦，後方石碑已經裂了——若不想震碎碑底落款，試著敲碎入口乾鹽殼把牠引開再拓印！」';
  } else if (npcId === 'lotti') {
    const q = st.quests.tide_niche_keeper;
    const bootLine = st.hasBoots
      ? (en ? '(Glances down at your Hemp-Cleat Salt Boots and gives a small nod) “Brine mud on the soles, hemp lashed tight—you’ve been down there, and you made it back.”' : '（低頭瞥了一眼你的粗麻防滑縛鞋，微微點頭）「鞋底有鹽泥、也綁了粗麻繩——你下去過，也回來了。」')
      : (en ? '(Looks straight at your boots first) “Clean soles—haven’t gone down yet, have you? Remember: before you drop into the gorge, tell me which niche you plan to climb back out of.”' : '（先低頭看你的鞋底）「鞋底沒鹽，你還沒下去過吧？記住，下去之前先告訴我你打算從哪一座石龕退回來。」');
    text += `${bootLine}\n\n`;
    if (q.status === 'completed') text += en
      ? '“I wrote your name in the ledger under ‘Returned to claim their tag.’ See? A way back isn’t for running away—it’s what lets you dare go down again.”\n\n(Tucked into the back page is a draft “Return Registry” bound for Floor 22’s pine lakes—the Cloud-Sail Caravan plans to pilot her system higher up the tower.)'
      : '「我把你的名字寫進巡查簿『回來領牌子的人』那一欄了。你看，退路不是逃跑用的，是讓你敢再下去一次用的。」\n\n（巡查簿末頁夾著一張第 22 層針葉林湖畔的「歸途登記表」拓本——雲帆商隊正準備把這套退路登記制度試點到更高層。）';
    else if (q.status === 'available') text += en
      ? '“This low tide, North Niche’s third rung rusted through, hermit crabs nested in Central Niche, and South Niche’s supply crate was cleaned out. I’ve only got materials to fix two—help me inspect all three +20m Shelter Niches.”'
      : '「這輪低潮，北龕鐵梯第三階鏽斷、中央龕被鹽殼寄居蟹佔了窩、南龕補給箱被搬空。材料只夠修好兩座——幫我下谷巡檢這三座 +20m 避潮石龕吧。」';
    else text += en
      ? `Inspection Ledger:\n• South Niche crate: ${q.southInspected ? 'Read chalk note ("Borrowed rope... Meet at North Niche")' : 'Unchecked (climb South Shelter Niche)'}\n• North Niche rope recovery: ${q.northRopeFound ? 'Recovered half a coil (enough for 2.5 niches)' : 'Optional (check North Niche after South)'}\n• Central Niche crab nest: ${q.centralResolved === 'relocated' ? 'Relocated peacefully (Branch B)' : (q.centralResolved === 'force' ? 'Cleared by force (Branch A)' : 'Unresolved (clear crabs or buy Salted Crab Bait from Tobias)')}`
      : `巡查簿進度：\n• 南龕補給箱調查：${q.southInspected ? '已讀粉筆字「借繩固定傷者，北龕見，必還」' : '未查（前往南避潮石龕攀梯）'}\n• 北龕傷者繩索回收：${q.northRopeFound ? '已回收半捆繩索（可補齊兩座半）' : '選做（查完南龕後前往北龕檢視）'}\n• 中央龕蟹窩處理：${q.centralResolved === 'relocated' ? '和平誘遷（分支 B）' : (q.centralResolved === 'force' ? '劍技清窩（分支 A）' : '未解（擊破蟹群或找托比亞斯買鹽漬魚餌）')}`;
  } else if (npcId === 'felix') {
    const q = st.quests.bazaar_delivery;
    if (q?.status === 'completed') text += en
      ? '“Express crate arrived right on time! You really bailed me out—fair prices for you anytime at the bazaar.”'
      : '「急件鹽箱準時送到東岸了！這趟你幫大忙，市集貨物隨時算你實價！」';
    else if (q?.delivered) text += en
      ? '“Tobias signed for it? Brilliant—take your pay!”'
      : '「太好了，托比亞斯已經簽收了吧？快領走你的報酬！」';
    else if (q?.status === 'active') text += en
      ? '“Hand that sealed crate straight to Tobias over in Saltledge—cross at low tide or take the cable-cage!”'
      : '「記得把鹽箱親手交給東岸索爾特崖的托比亞斯，趁退潮或搭吊籠過去都行！」';
    else text += en
      ? '“We just kiln-dried an urgent batch of fine salt at Sea-Breeze Bazaar and need a quick runner to Saltledge!”'
      : '「我們西崖海風市集剛烤好一批封印精鹽急件，正缺快腳送去東岸索爾特崖呢！」';
  } else if (npcId === 'mina') {
    const q = st.quests.twin_beacon;
    if (q?.status === 'completed') text += en
      ? '“When the wind blew across the fjord, I actually heard the harmonic chime echoing back from the SE lighthouse! Thank you!”'
      : '「風吹過峽灣時，我真的聽到南東燈塔傳回來的潮鐘和聲了！你真是我們西崖的恩人。」';
    else text += en
      ? '“Climb the SE Cape Great Lighthouse—the highest point on the disc—and ring the four-tone sequence so both capes resonate together!”'
      : '「只要爬上南東岬角大燈塔（圓盤最高瞭望點），按順序敲響『鐘、潮、風、礁』四音，兩座岬角就會共振！」';
  } else if (npcId === 'ingrid') {
    const q = st.quests.windmill_sync;
    if (q?.status === 'completed') text += en
      ? '“Hear that steady hum from all four brine windmills? The terraced pans are already producing thirty percent more salt!”'
      : '「聽見這四座抽鹵風車均勻的呼呼聲了嗎？整片梯田鹽池的產量至少提升三成！」';
    else text += en
      ? '“When the sea wind picks up, you have to lock the governor valve the instant the needle hits the sweet spot. Give it a shot?”'
      : '「海風變強時，風車轉速閥得抓準指針落在目標區的瞬間鎖定！幫我試試吧？」';
  } else if (npcId === 'baron') {
    const q = st.quests.ruin_valves;
    if (q?.status === 'completed') text += en
      ? '“Pressure array at the NW ruins is stable—DKB’s shield squad can finally back up the northern sluice assault!”'
      : '「北西古閘的洩壓燈陣已穩定，DKB 盾衛隊終於能安心支援北端海閘突擊！」';
    else text += en
      ? '“That heavy sentinel in the ruins is tough, and the 3×3 lamp array has to match across every light to pop the pressure lock.”'
      : '「遺跡裡那隻重裝哨兵可不好惹，燈陣洩壓閥得把 3×3 所有燈號調成一致狀態才能打開壓力鎖。」';
  } else if (npcId === 'otto') {
    const q = st.quests.smuggler_vault;
    if (q?.status === 'completed') text += en
      ? '“You actually cracked that 1A2B lock! Reef-Cove’s fish stall will always keep the freshest plate waiting for you.”'
      : '「沒想到你真的解開 1A2B 暗號箱了！礁灣碼頭的魚排攤永遠替你留著最新鮮的一盤。」';
    else text += en
      ? '“There’s a smuggler’s iron chest down at Reef-Cove Wharf—three non-repeating digits. Follow the 1A2B clues and it’ll pop right open!”'
      : '「西南礁灣碼頭藏著走私鹽庫密碼箱，3 碼不重複數字，照 1A2B 提示推理很快就能撬開！」';
  } else if (npcId === 'ren') {
    text += en
      ? '“Welcome to the ALS Northeast Vanguard Camp. You can survey the entire 8.6 km fjord from here—push west on the Sunken Sluice whenever you’re ready!”'
      : '「這裡是 ALS 北東前進營。遠方 8.6 公里的巨型圓盤峽灣一覽無遺——隨時準備好就從西面突襲沉潮海閘塔吧！」';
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
      <button type="button" data-action="yes">${icon('check')}${lang === 'en' ? 'Confirm' : '確認'}</button>
      <button type="button" autofocus data-action="no">${icon('close')}${lang === 'en' ? 'Cancel' : '取消'}</button>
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
    lang === 'en' ? 'Enter Floor Boss Chamber?' : '前往守層 Boss 決戰廳？',
    lang === 'en'
      ? 'Push open the bronze doors atop Sunken Sluice Labyrinth and face Crassus the Tide-Breaker. Your progress and gear will be saved automatically.'
      : '推開沉潮海閘塔頂層青銅巨門，迎戰第 15 層守層 Boss「斷潮重螯・克萊斯」（目前進度與裝備將自動存檔）。',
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
  if (action === 'talk-next') return talk.next();
  if (action === 'talk-end') return talk.stop();
  if (action === 'talk-shop') return show('npc');
  if (action === 'back') return back();
  if (action === 'close') return closeWindow();
  if (action === 'boss') return confirmBossGate();
  if (action === 'home') {
    return question(
      lang === 'en' ? 'Return to the 100-Floor Tower?' : '返回百層觀測塔？',
      lang === 'en' ? 'Your Floor 15 progress and settings are saved automatically.' : '第 15 層本機探索進度與設定會自動保留。',
      async () => {
        if (engine) persistState(engine.state);
        await progressSettled();
        try { engine?.dispose?.(); } catch {}
        location.assign(lang === 'en' ? '../../en/' : '../../');
      }
    );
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
  if (action === 'almanac-follow') {
    engine.followAlmanac();
    show('tools', true);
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
    addToast(!cur ? say('🌙 已開啟天空夜視（浦金野效應）', '🌙 Sky Night Vision (Purkinje) enabled') : say('☀️ 已關閉天空夜視', '☀️ Sky Night Vision disabled'), 'info');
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
    if (k === 'show') menu.mode(prefs.show ? (lang === 'en' ? 'Observatory Mode' : '觀測模式') : (lang === 'en' ? 'Exploration Mode' : '探索模式'));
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
      const lmName = lang === 'en' ? (LANDMARK_EN[k]?.name || LANDMARKS[k]?.name || k) : (LANDMARKS[k]?.name || k);
      addToast(say(
        `🔒 尚未親自到訪「${LANDMARKS[k]?.name || k}」，須先探索抵達一次後方可解鎖快速傳送（S13 規則）。`,
        `🔒 You haven’t visited ${lmName} on foot yet. Reach it once to unlock fast travel (S13).`
      ), 'warn');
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
  } else if (type === 'hero') {
    if (!engine.started || !HEROES[k]) return;
    const change = engine.chooseHero(k);
    show(page, true);
    change.then((done) => {
      if (done) addToast(say(`⚔ 換由${HEROES[k].name}上場`, `⚔ ${HEROES[k].en} takes the field`), 'good');
      if (sheet.open && page) show(page, true);
    });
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
    const label = lang === 'en'
      ? (SHOP_ITEM_EN[itemId] || ITEMS[itemId]?.en || MATERIAL_EN[itemId]?.name || itemId)
      : (SHOP_ITEM_LABELS[itemId] || ITEMS[itemId]?.name || MATERIALS[itemId]?.name || itemId);
    if (res?.ok) {
      detail(engine.audio,type === 'shopbuy' ? 'buy' : 'sell');
      const chatter = pickShopChatter(shopId, type === 'shopbuy' ? 'buy' : 'sell', shopChatterTurn++, lang === 'en' ? 'en' : 'zh');
      npcQuoteOverride = lang === 'en' ? `“${chatter}”` : `「${chatter}」`;
      addToast(type === 'shopbuy'
        ? say(`🛒 已購入《${SHOP_ITEM_LABELS[itemId] || label} ×1》！`, `🛒 Bought ${label} ×1!`)
        : say(`💰 已售出《${SHOP_ITEM_LABELS[itemId] || label} ×1》！`, `💰 Sold ${label} ×1!`), 'good');
      persistState(engine.state);
      engine._emitHud();
    } else {
      const r = res?.reason || 'unknown';
      const kind = r === 'not_enough_col' ? 'broke' : (r === 'out_of_stock' ? 'sold_out' : 'no_buy');
      // The three no_buy lines answer: nothing to hand over / not my trade / out of coin today
      const turn = kind !== 'no_buy' ? shopChatterTurn++ : r === 'not_enough_items' ? 0 : r === 'budget_exhausted' || r === 'subsidy_exhausted' ? 2 : 1;
      const chatter = pickShopChatter(shopId, kind, turn, lang === 'en' ? 'en' : 'zh');
      npcQuoteOverride = lang === 'en' ? `“${chatter}”` : `「${chatter}」`;
      const why = SHOP_FAIL[r] || ['現在沒辦法成交', 'no deal right now'];
      detail(engine.audio,'denied');
      addToast(say(`⚠ 交易沒有成立：${why[0]}`, `⚠ No trade: ${why[1]}`), 'warn');
    }
    if (sheet.open) show(page, true);
  } else if (type === 'npcact') {
    const fn = npcHandlers[Number(k)];
    if (!fn) return;
    npcQuoteOverride = null;
    const finalize = (res) => {
      persistState(engine.state);
      engine._syncWorldFlagsVisuals();
      engine._emitHud();
      if (res === 'closed') talk.stop();
      else if (sheet.open) show('npc', true);
      else if (talk.open) openTalk();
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
    floorTitle: lang === 'en' ? 'Tidal Salt-Fjord & Cable Crossings' : '潮汐鹽峽與懸索渡口',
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
  radarMode.textContent = prefs.radarNear ? (lang === 'en' ? 'Near' : '周邊') : (lang === 'en' ? 'Disc' : '全層');
  radarMode.setAttribute('aria-label', prefs.radarNear
    ? (lang === 'en' ? 'Minimap: showing surroundings, switch to full disc' : '小地圖：目前顯示周邊，改為全層')
    : (lang === 'en' ? 'Minimap: showing full disc, switch to surroundings' : '小地圖：目前顯示全層，改為周邊'));
};
radarMode.addEventListener('click', () => {
  prefs.radarNear = !prefs.radarNear;
  savePrefs();
  syncRadarMode();
  if (latestHud) drawRadar(latestHud, true);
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
$('sk-dodge')?.addEventListener('click', () => { engine.audio.ensure(); engine.triggerDodge(); });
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
      if (e.phase === 'tap') return engine.triggerDodge() ? 'accepted' : 'rejected';
      if (e.phase === 'hold') { engine.bridgeSprint = true; return 'accepted'; }
      if (e.phase === 'stop') { engine.bridgeSprint = false; return 'accepted'; }
      return 'rejected';
    }
    if (e.id === 'move.jump') {
      if (e.phase === 'start') return engine.triggerJump() ? 'accepted' : 'rejected';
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
}, { scheme: 'a', deadzone: 0.18 }); // a short press dodges on release; held, it goes straight into the run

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
if (latestHud) drawRadar(latestHud, true);
