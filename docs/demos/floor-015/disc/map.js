// 全層地圖與小地圖：底圖 data/map.webp 由高度場與分布圖烘焙，地點、玩家與任務標記在這裡疊上去。
// ai_assisted: true · human_reviewed: false
import { DISC_R, CORE_R } from './field.js';
import { fileUrl, knownUrl } from './files.js';
import { TYPE_COLOR, PLACE_TEXT, SCENE_PLACES } from './places.js';
import { isEn, say, CORE_SHORT_EN, CORE_FAR_EN, LANDMARK_EN, OUTER_PLACE_NAMES_EN, OUTER_PLACE_NOTES_EN } from '../i18n-en.js';
export const MAP_URL = new URL('./data/map.webp', import.meta.url).href;
const W = 720, C = W / 2, K = (C - 14) / DISC_R, X = (v) => C + v * K;
let img = null; const image = () => { if (!img) { img = new Image(); img.decoding = 'async'; fileUrl(MAP_URL).then((u) => { img.src = u; }, () => setTimeout(() => { img = null; }, 30000)); } return img.complete && img.naturalWidth ? img : null; };
const CORE_URL = new URL('./data/map_core.webp', import.meta.url).href, CORE_HALF = 345;
const CORE_MIN = 4.2; // 放大到這個倍率，才展開核心峽谷的二十處據點
const MAX_K = 26;
/** 縮小時代表核心區的兩個圖釘；放大後由完整清單接手 */
/** 核心據點彼此很近，圖上用短名；選取後的說明仍顯示全名 */
const CORE_SHORT = { plaza: '布萊恩港', training_grounds: '劍技訓練場', belltower: '潮鐘樓', smithy: '鍛造街', cableway_w: '懸索渡口', saltledge: '索爾特崖', crustflat: '白殼鹽灘', cliffline: '東崖棧道', anchorpost: '錨石站', west_bazaar: '海風市集', nw_ruins: '北西古閘遺跡', windmill_town: '風車鹽田鎮', se_lighthouse: '南東岬角燈塔', reef_cove: '礁灣漁村' };
const CORE_FAR = { plaza: '布萊恩港', labyrinth: '沉潮海閘塔' };
const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** 外圈還在載入時，先用同一份地點資料把地名畫出來 */
let early = null;
export const loadPlaceNames = () => (early ??= fetch(new URL('./data/meta.json', import.meta.url)).then((r) => r.json()).then((m) => {
  const out = Object.entries(m.sites).map(([id, q]) => ({ id, name: q.name, type: q.type, cx: q.x, cz: q.z, elev: Math.round(q.y), safe: !!(PLACE_TEXT[id] || [0])[0], note: (PLACE_TEXT[id] || [0, ''])[1] }));
  for (const [id, q] of Object.entries(SCENE_PLACES)) out.push({ id, name: q.name, type: q.type, cx: m.scenes[id][0], cz: m.scenes[id][2], elev: Math.round(q.arrive[1]), safe: q.safe, note: q.note, scene: true });
  return (names = out);
}).catch(() => { early = null; return []; }));
let names = [];

/** 貪婪擺放地名，避免互相重疊；mul 是該層級開始顯示時的倍率 */
function place(list, mul) {
  const box = [], hit = (b) => box.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]), out = []; for (const p of list) { const x = X(p.cx) * mul, y = X(p.cz) * mul; box.push([x - 5, y - 5, x + 5, y + 5]); }
  for (const p of [...list].sort((a, b) => (b.scene ? 1 : 0) - (a.scene ? 1 : 0))) {
    const x = X(p.cx) * mul, y = X(p.cz) * mul, s = p.scene ? 13 : 11, lbl = p.short || p.name, w = lbl.length * (isEn() ? s * 0.62 : s) + (p.core && !p.open ? 16 : 0); let best = null;
    for (const [dx, dy, an] of [[8, s * 0.36, 'start'], [-8, s * 0.36, 'end'], [0, -8, 'middle'], [0, s + 5, 'middle'], [7, -6, 'start'], [-7, -6, 'end'], [7, s + 2, 'start'], [-7, s + 2, 'end']]) { const l = an === 'start' ? x + dx : an === 'end' ? x + dx - w : x - w / 2, b = [l, y + dy - s, l + w, y + dy + 2]; if (mul <= 1 && (l < 4 || l + w > W * mul - 4)) continue; if (!hit(b)) { best = [dx, dy, an, b]; break; } best ??= [dx, dy, an, b]; }
    box.push(best[3]); out.push({ p, dx: best[0], dy: best[1], an: best[2], s });
  }
  return out;
}
const layouts = new Map(); const layout = (key, list, mul) => { const k = `${isEn() ? 'en' : 'zh'}:${key}:${list.length}:${mul.toFixed(2)}`; if (!layouts.has(k)) layouts.set(k, place(list, mul)); return layouts.get(k); };

/** 縮放、平移與選取狀態跨越重繪保留；分頁每次更新都會整頁重建 */
const view = { k: 1, x: C, y: C, pick: null, f: 1 };
/** 小螢幕的地圖較小，字放大一些；擺放時也用同一比例避開重疊 */
const fit = () => { const wide = innerWidth >= 820, px = wide ? Math.min(innerHeight * 0.94 - 185, innerWidth * 0.96 - 380) : innerWidth - 40; return Math.min(1.5, Math.max(1, 690 / Math.max(260, px))); };
const clampView = () => { view.k = Math.min(MAX_K, Math.max(1, view.k)); const h = C / view.k; view.x = Math.min(W - h, Math.max(h, view.x)); view.y = Math.min(W - h, Math.max(h, view.y)); };
const viewBox = () => { const s = W / view.k; return `${(view.x - s / 2).toFixed(3)} ${(view.y - s / 2).toFixed(3)} ${s.toFixed(3)} ${s.toFixed(3)}`; };

/** 地圖上所有可傳送的地點：外圈四十九處＋核心峽谷據點 */
function targets({ disc, landmarks, canWarp }) {
  const ready = !!disc?.ready, outer = ready ? [...disc.places.values()] : names, en = isEn();
  return [
    ...outer.map((p) => ({
      ...p,
      name: en ? (OUTER_PLACE_NAMES_EN[p.id] || p.name) : p.name,
      short: en ? OUTER_SHORT_EN[p.id] : undefined,
      note: en ? (OUTER_PLACE_NOTES_EN[p.id] || p.note) : p.note,
      lm: `disc_${p.id}`,
      open: ready,
      why: disc?.failed
        ? say('外圈載入失敗，請重新整理頁面', 'Outer disc failed to load; please reload the page')
        : say('外圈載入中，完成後即可傳送', 'Outer disc is still loading; fast travel unlocks once ready')
    })),
    ...Object.values(landmarks).filter((l) => !l.disc).map((l) => ({
      id: l.id,
      lm: l.id,
      name: en ? (LANDMARK_EN[l.id]?.name || l.name) : l.name,
      short: en ? (CORE_SHORT_EN[l.id] || LANDMARK_EN[l.id]?.name || l.name) : (CORE_SHORT[l.id] || l.name.replace(/（.*?）|隱藏：/g, '')),
      type: 'core',
      core: true,
      cx: l.x,
      cz: l.z,
      elev: l.elev,
      safe: l.safe,
      note: en ? (LANDMARK_EN[l.id]?.note || l.note) : l.note,
      open: canWarp(l.id),
      why: say('須先親自抵達一次，才能傳送到這裡', 'Visit on foot once to unlock fast travel here')
    }))
  ];
}
/** 英文全名太長，圖上用短名；選取後的說明與提示仍是全名 */
const OUTER_SHORT_EN = {
  market: 'Wharf Market', plaza: 'Fountain Square', saltworks: 'Terraced Saltworks', cave: 'Amber Salt Cavern',
  whitefold: 'Whitefold', charcoal: 'Charcoal Camp', shepherd: 'Shepherd’s Hut', ropewalk: 'Ropewalk', apiary: 'Apiary',
  barrow: 'Settlers’ Barrow', pineshrine: 'Pine Shrine', cliffwalk: 'Cliff Trailhead', vanguard: 'Vanguard Camp', eastfold: 'Eastcliff Pasture',
  tidegauge: 'Tide Gauge', westlookout: 'West Cable Tower', southfarm: 'Southcliff Farm', cloudfarm: 'Cloudfoot Farm', saltersrow: 'Salters’ Row',
  rimfold: 'Rimfold', windgap: 'Windgap Mill', cragshrine: 'Crag Shrine', eastrim: 'East Lookout', bellstones: 'Bell Stones', oldsluice: 'Old Sluice',
  saltinn: 'Salt-Road Inn', labferry: 'Lab Ferry', lakewatch: 'Lake Watch', northpass: 'North Pass', saltmine: 'Salt Mine', ambermine: 'Amber Pit',
  ebbchapel: 'Ebbtide Chapel', tidegraves: 'Tide Graveyard', terracefarm: 'Terrace Farm', southgate: 'South Seagate', selight: 'SE Lighthouse'
};
const pin = ({ p, dx, dy, an, s }, far, pick) => {
  const r = p.core ? 4.4 : p.scene ? 5 : 3.8, name = far || p.short || p.name, fill = p.core ? '#7ceeff' : TYPE_COLOR[p.type] || '#d6a85a', ink = p.core ? '#d4f8ff' : p.scene ? '#ffe3a6' : '#f4f6f2';
  const prio = p.scene ? 2 : (far || p.id === 'plaza') ? 2 : p.core ? 1 : 0;
  return `<g class="f15-pin${p.open ? '' : ' locked'}${pick ? ' picked' : ''}" data-x="${X(p.cx).toFixed(3)}" data-y="${X(p.cz).toFixed(3)}" data-id="${esc(p.id)}" data-prio="${prio}" data-fs="${s}" data-action="mappin-${esc(p.lm)}" data-lm="${esc(p.lm)}" tabindex="0" role="button" aria-pressed="${pick}" aria-label="${esc(say(`選擇${name}`, `Select ${name}`))}"><title>${esc(p.name)}</title><path class="lead"/><circle r="13" fill="transparent"/><circle class="dot" r="${r}" fill="${fill}"/><text x="${dx.toFixed(1)}" y="${dy.toFixed(1)}" text-anchor="${an}" style="font-size:${s}px;font-weight:${p.scene || p.core ? 700 : 600};fill:${ink}">${esc(name)}${p.open || !p.core ? '' : ' 🔒'}</text></g>`;
};
function card(t, waterY) {
  if (!t) return `<p>${say('點選圖上的地點，再按「傳送」。滾輪或 ＋－ 可縮放，拖曳可移動。', 'Select a pin on the map, then click Warp. Scroll or use +/- to zoom, drag to pan.')}</p>`;
  const meta = isEn()
    ? `Elev. ${t.elev} m · ${t.safe ? 'Safe Zone' : 'Wilds'}${!t.safe && t.elev < waterY ? ' · Submerged now; shifts to lowest tide on arrival' : ''}`
    : `海拔 ${t.elev} m · ${t.safe ? '安全圈' : '圈外'}${!t.safe && t.elev < waterY ? ' · 目前在水面下，抵達時會切到最低潮' : ''}`;
  return `<div><strong>${esc(t.name)}</strong><small>${meta}</small><p>${esc(t.note || '')}</p></div><button type="button" class="f15-map-go" data-action="warp-${esc(t.lm)}" ${t.open ? '' : 'disabled'}>${t.open ? say('傳送', 'Warp') : say('尚未開放', 'Locked')}${t.open ? '' : `<small>${esc(t.why)}</small>`}</button>`;
}

/** 全層地圖頁：整個圓盤一次看完，選地點後傳送 */
export function discMapHtml(ctx) {
  const { disc, pos, yaw, waterY } = ctx, all = targets(ctx), outer = all.filter((p) => !p.core), core = all.filter((p) => p.core), pick = (id) => id === view.pick; clampView(); view.f = fit();
  const far = core.filter((p) => CORE_FAR[p.id]);
  const farLabel = (id) => (isEn() ? (CORE_FAR_EN[id] || CORE_FAR[id]) : CORE_FAR[id]);
  return `<div class="f15-map" id="f15-map"><div class="f15-map-view">
    <svg class="fjord-chart fjord-chart-disc f15-worldmap" viewBox="${viewBox()}" role="group" aria-label="${esc(say('第 15 層全圖，直徑 8.6 公里', 'Floor 15 full map, 8.6 km diameter'))}">
      <image data-file="${MAP_URL}" href="${knownUrl(MAP_URL)}" x="14" y="14" width="${W - 28}" height="${W - 28}"/>
      <image class="core" data-file="${CORE_URL}" href="${knownUrl(CORE_URL)}" x="${X(-CORE_HALF).toFixed(3)}" y="${X(-CORE_HALF).toFixed(3)}" width="${(CORE_HALF * 2 * K).toFixed(3)}" height="${(CORE_HALF * 2 * K).toFixed(3)}"/>
      <circle cx="${C}" cy="${C}" r="${C - 13}" fill="none" stroke="#d6a85a" stroke-width="2"/>
      <g class="far">${far.map((p) => pin({ p, dx: p.cx < -50 ? -8 : 8, dy: 4, an: p.cx < -50 ? 'end' : 'start', s: 12 }, farLabel(p.id), pick(p.lm))).join('')}</g>
      <g class="near">${layout('core', core, 12 / view.f).map((q) => pin(q, '', pick(q.p.lm))).join('')}</g>
      ${(outer.length ? layout(disc?.ready ? 'disc' : 'early', outer, 1 / view.f) : []).map((q) => pin({ ...q, p: outer.find((o) => o.id === q.p.id) }, '', pick(q.p.lm))).join('')}
      <g class="me" data-x="${X(pos.x).toFixed(3)}" data-y="${X(pos.z).toFixed(3)}"><circle r="15" fill="none" stroke="#fff" stroke-width="1.6" opacity=".75"/><path transform="rotate(${(180 - yaw * 57.29578).toFixed(1)})" d="M0 -11 L7 8 L0 4 L-7 8 Z" fill="#fff" stroke="#10161d" stroke-width="1.4"/></g>
    </svg>
    <span class="f15-map-n" aria-hidden="true">N</span><span class="f15-map-scale" aria-hidden="true"><i></i><b></b></span>
 </div><div class="f15-map-side"><div class="f15-map-tools" role="group" aria-label="${esc(say('地圖縮放', 'Map zoom'))}"><button type="button" data-map="all">${say('全層', 'Full Disc')}</button><button type="button" data-map="core">${say('核心峽谷', 'Core Gorge')}</button><button type="button" data-map="me">${say('我的位置', 'My Location')}</button><button type="button" data-map="in" aria-label="${esc(say('放大', 'Zoom in'))}">＋</button><button type="button" data-map="out" aria-label="${esc(say('縮小', 'Zoom out'))}">－</button></div>
    <div class="f15-map-card" aria-live="polite">${card(all.find((p) => pick(p.lm)), waterY)}</div></div></div>`;
}

/** 掛上縮放、拖曳與選取；地圖頁每次重建後呼叫一次 */
export function bindMap(root, ctx) {
  if (!root) return; const svg = root.querySelector('svg'), info = root.querySelector('.f15-map-card'), bar = root.querySelector('.f15-map-scale');
  for (const el of svg.querySelectorAll('image[data-file]')) if (!el.getAttribute('href')) fileUrl(el.dataset.file).then((u) => el.setAttribute('href', u), () => {}); // 底圖沒到也能看地名與傳送
  const paint = () => {
    clampView(); svg.setAttribute('viewBox', viewBox()); const near = view.k >= CORE_MIN; svg.classList.toggle('zoomed', near); svg.style.touchAction = view.k > 1.01 ? 'none' : 'pan-y';
    for (const g of svg.querySelectorAll('[data-x]')) g.setAttribute('transform', `translate(${g.dataset.x} ${g.dataset.y}) scale(${(view.f / view.k).toFixed(5)})`);
    const px = svg.clientWidth / W * view.k * K || 1; let m = 1000; for (const v of [2000, 1000, 500, 200, 100, 50, 20]) { m = v; if (v * px < 130) break; } bar.firstElementChild.style.width = `${(m * px).toFixed(1)}px`; bar.lastElementChild.textContent = m >= 1000 ? `${m / 1000} km` : `${m} m`;
    layoutLabels(svg, ctx(), near);
  };
  const at = (e) => { const b = svg.getBoundingClientRect(), s = W / view.k; return [view.x - s / 2 + (e.clientX - b.left) / b.width * s, view.y - s / 2 + (e.clientY - b.top) / b.height * s]; };
  const zoom = (f, x = view.x, y = view.y) => { const k = view.k; view.k = Math.min(MAX_K, Math.max(1, k * f)); const q = k / view.k; view.x = x + (view.x - x) * q; view.y = y + (view.y - y) * q; paint(); };
  const go = (k, x, z) => { view.k = k; view.x = X(x); view.y = X(z); paint(); };
  svg.addEventListener('wheel', (e) => { if (view.k <= 1 && e.deltaY > 0) return; e.preventDefault(); zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0028), ...at(e)); }, { passive: false });
  const down = new Map(); let moved = 0, gap = 0;
  svg.addEventListener('pointerdown', (e) => { if (e.button) return; if (!down.size) moved = 0; down.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; });
  svg.addEventListener('pointermove', (e) => {
    const p = down.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.hypot(dx, dy); if (moved > 5 && !svg.hasPointerCapture(e.pointerId)) svg.setPointerCapture(e.pointerId); p[0] = e.clientX; p[1] = e.clientY;
    if (down.size === 2) { const [a, b] = [...down.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(g / gap, ...at({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 })); gap = g; } else if (moved > 5) { const s = W / view.k / svg.clientWidth; view.x -= dx * s; view.y -= dy * s; paint(); }
  });
  const up = (e) => { down.delete(e.pointerId); gap = 0; }; svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up); svg.addEventListener('lostpointercapture', up);
  svg.addEventListener('click', (e) => { if (moved > 5) { e.stopPropagation(); e.preventDefault(); } }, true); // 拖曳結束不算點選
  root.querySelector('.f15-map-tools').addEventListener('click', (e) => {
    const m = e.target.closest('[data-map]')?.dataset.map; if (!m) return; const p = ctx().pos;
    if (m === 'all') go(1, 0, 0); else if (m === 'core') go(12, 0, -10); else if (m === 'me') go(Math.max(view.k, Math.hypot(p.x, p.z) < CORE_R ? 14 : 6), p.x, p.z); else zoom(m === 'in' ? 1.7 : 1 / 1.7);
  });
  root.pick = (id) => {
    view.pick = id; const t = targets(ctx()).find((p) => p.lm === id); info.innerHTML = card(t, ctx().waterY);
    if (innerWidth < 820) root.querySelector('.f15-map-side').scrollIntoView({ block: 'nearest' }); // 小螢幕要看得到傳送鈕
    for (const g of svg.querySelectorAll('.f15-pin')) { const on = g.dataset.lm === id; g.classList.toggle('picked', on); g.setAttribute('aria-pressed', on); }
    paint();
  };
  new ResizeObserver(paint).observe(svg); paint();
  requestAnimationFrame(() => { if (svg.isConnected) paint(); });
  document.fonts?.ready?.then?.(() => { _labelBBoxCache.clear(); if (svg.isConnected) paint(); });
}

/** Cached SVG text metrics keyed by `lang|fontSize|text` to avoid ~70 forced reflows per pan/zoom frame. */
const _labelBBoxCache = new Map();

/** 圖釘旁邊放不下時，往外找位置：八圈、每圈十六個方向 */
const FAR_SPOTS = [18, 26, 36, 48, 60, 74, 90, 110].flatMap((d) => Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2, c = Math.cos(a);
  return [c * d, Math.sin(a) * d, c > 0.3 ? 'start' : c < -0.3 ? 'end' : 'middle'];
}));
/** 引線沿途的小方格，讓其他地名避開 */
const leadBoxes = (x, y, dx, dy) => Array.from({ length: 6 }, (_, i) => { const t = (i + 1.5) / 7.5; return [x + dx * t - 1, y + dy * t - 1, x + dx * t + 1, y + dy * t + 1]; });

/** 實際量測文字寬度並依優先級排布地名，確保在任何縮放與視窗下均不重疊；放不下的先隱藏、放大或停留時顯示 */
function layoutLabels(svg, c, near) {
  if (!svg.clientWidth || !svg.clientHeight) return;
  const u = view.k / view.f; // SVG map units -> local label units (1 unit ≈ 1px at base scale)
  const sView = W / view.k;
  const minX = (view.x - sView / 2) * u + 2, maxX = (view.x + sView / 2) * u - 2;
  const minY = (view.y - sView / 2) * u + 2, maxY = (view.y + sView / 2) * u - 2;

  // Determine player's current site & active quest target sites for priority boost
  const pos = c?.pos;
  const hereId = c?.disc?.ready && pos ? c.disc.siteAt(pos.x, pos.z)?.id : (pos && Math.hypot(pos.x, pos.z) < CORE_R ? 'plaza' : null);
  const questIds = new Set();
  if (c?.disc?.story?.marks) {
    for (const mk of c.disc.story.marks()) {
      if (mk.kind === 'new') continue;
      const at = mk.d?.at || mk.q?.giver;
      if (at) questIds.add(at);
    }
  }

  const pins = [];
  for (const g of svg.querySelectorAll('.f15-pin')) {
    const inFar = !!g.closest('.far'), inNear = !!g.closest('.near');
    if ((inFar && near) || (inNear && !near)) continue;
    const tx = g.querySelector('text');
    if (!tx) continue;
    const x = parseFloat(g.dataset.x) * u;
    const y = parseFloat(g.dataset.y) * u;
    const fs = parseFloat(g.dataset.fs) || 11;
    const id = g.dataset.id || '';
    const isPick = g.dataset.lm === view.pick;
    const isHere = id && id === hereId;
    const isQuest = id && questIds.has(id);
    const basePrio = parseInt(g.dataset.prio || '0', 10);
    const prio = (isPick ? 100 : 0) + (isHere ? 50 : 0) + (isQuest ? 30 : 0) + basePrio * 5;
    pins.push({ g, tx, x, y, fs, prio });
  }

  // Reserve pin dot circles first so labels never cover another pin's dot
  const boxes = [], names = [];
  const pad = 0.75; // both boxes carry it, so names stay at least 1.5 px apart
  const overlaps = (b) => boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
  for (const it of pins) boxes.push([it.x - 5.5, it.y - 5.5, it.x + 5.5, it.y + 5.5, it.prio]);
  // The main port, the major sites, the hero's place and quest targets must always be named: they may cover a minor dot
  const coversMajor = (b) => boxes.some((q) => !(q[4] < 10) && b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);

  pins.sort((a, b) => b.prio - a.prio);

  // Batch-read uncached SVG text boxes BEFORE any DOM writes (eliminates read-write layout thrashing)
  const langKey = isEn() ? 'en' : 'zh';
  const toMeasure = [];
  for (const it of pins) {
    const txt = it.tx.textContent || '';
    const key = `${langKey}|${it.fs}|${txt}`;
    it._mKey = key;
    if (!_labelBBoxCache.has(key)) {
      it.g.classList.remove('lbl-hide');
      toMeasure.push(it);
    }
  }
  for (const it of toMeasure) {
    let tw = 0, th = it.fs + 3.5, rise = it.fs * 0.88 + 1.5;
    try {
      const bb = it.tx.getBBox();
      tw = bb.width || it.tx.getComputedTextLength();
      if (bb.height > 0) { th = bb.height + 1; rise = parseFloat(it.tx.getAttribute('y') || '0') - bb.y + 0.5; }
    } catch {
      try { tw = it.tx.getComputedTextLength(); } catch { tw = 0; }
    }
    if (!tw || !Number.isFinite(tw)) {
      const txt = it.tx.textContent || '';
      tw = txt.length * (isEn() ? it.fs * 0.62 : it.fs);
    }
    _labelBBoxCache.set(it._mKey, { tw, th, rise });
  }

  // Compute label placements in pure JS, then apply DOM attributes in one pass
  const placedItems = [];
  for (const it of pins) {
    const met = _labelBBoxCache.get(it._mKey);
    const w = met.tw + 4; // include 3px stroke halo
    const h = met.th;
    const rise = met.rise;
    const s = it.fs;
    const candidates = [
      [8, s * 0.36, 'start'],
      [-8, s * 0.36, 'end'],
      [0, -8, 'middle'],
      [0, s + 5, 'middle'],
      [7, -6, 'start'],
      [-7, -6, 'end'],
      [7, s + 3, 'start'],
      [-7, s + 3, 'end'],
      [12, s * 0.36, 'start'],
      [-12, s * 0.36, 'end'],
      [0, -13, 'middle'],
      [0, s + 10, 'middle'],
      ...(it.prio >= 10 ? FAR_SPOTS : FAR_SPOTS.slice(0, 96)).map(([dx, dy, an]) => [dx, dy + s * 0.36, an])
    ];
    const seek = (blocked) => {
      for (const [dx, dy, an] of candidates) {
        const l = an === 'start' ? it.x + dx - 2 : an === 'end' ? it.x + dx - w + 2 : it.x - w / 2 + (Math.abs(dx) > 1 ? dx : 0);
        const top = it.y + dy - rise;
        const b = [l - pad, top - pad, l + w + pad, top + h + pad];
        if (l < minX || l + w > maxX || top < minY || top + h > maxY) continue;
        if (blocked(b)) continue;
        // A label that had to move away is tied to its pin by a thin line; the line may not run through other names
        const lead = Math.hypot(dx, dy - s * 0.36) > 16 ? leadBoxes(it.x, it.y, dx, dy - s * 0.36) : [];
        if (lead.some((q) => names.some((n) => q[0] < n[2] && q[2] > n[0] && q[1] < n[3] && q[3] > n[1]))) continue;
        return [dx, dy, an, b, lead];
      }
      return null;
    };
    const placed = seek(overlaps) || (it.prio >= 10 ? seek(coversMajor) : null);
    if (placed) {
      it.g.classList.remove('lbl-hide');
      it.tx.setAttribute('x', placed[0].toFixed(1));
      it.tx.setAttribute('y', placed[1].toFixed(1));
      it.tx.setAttribute('text-anchor', placed[2]);
      it.g.querySelector('.lead')?.setAttribute('d', placed[4].length ? `M0 0L${placed[0].toFixed(1)} ${(placed[1] - s * 0.36).toFixed(1)}` : '');
      names.push(placed[3]);
      boxes.push(placed[3], ...placed[4]);
      placedItems.push(it);
    } else {
      it.g.classList.add('lbl-hide');
      it.g.querySelector('.lead')?.setAttribute('d', '');
    }
  }

  // Final screen-space getBoundingClientRect() guard: batch ALL reads first (1 layout), then hide overlaps
  const measuredRects = placedItems.map((it) => it.tx.getBoundingClientRect());
  const rects = [];
  const hitsRect = (r) => rects.some((o) => r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top);
  for (let i = 0; i < placedItems.length; i++) {
    const r = measuredRects[i];
    if (!r.width || !r.height) continue;
    if (hitsRect(r)) {
      placedItems[i].g.classList.add('lbl-hide');
      placedItems[i].g.querySelector('.lead')?.setAttribute('d', '');
      continue;
    }
    rects.push(r);
  }
}
/** 依東西岸與峽谷分組，供傳送清單使用 */
export function discGroups(disc) {
  const kMain = say('主要場景', 'Major Landmarks'), kWest = say('西岸高地', 'West Highlands'), kShore = say('峽谷沿岸', 'Gorge Shore'), kEast = say('東岸高地', 'East Highlands');
  const g = { [kMain]: [], [kWest]: [], [kShore]: [], [kEast]: [] };
  for (const p of disc.places.values()) g[p.scene ? kMain : Math.abs(p.cx) < 560 || p.elev < 24 ? kShore : p.cx < 0 ? kWest : kEast].push(p);
  for (const k in g) g[k].sort((a, b) => a.cz - b.cz);
  return g;
}
/** 外圈小地圖：以玩家為中心、北方朝上，半徑 520 m */
export function drawDiscRadar(ctx, data, disc) {
  const cx = 76, R = 71, s = R / 520, p = data.pos, m = image(), T = Math.PI * 2; ctx.clearRect(0, 0, 152, 152); ctx.save(); ctx.beginPath(); ctx.arc(cx, cx, R, 0, T); ctx.clip(); ctx.fillStyle = '#0c1622'; ctx.fillRect(0, 0, 152, 152);
  if (m) { const u = m.naturalWidth / (2 * DISC_R), w = 520 * 2 * u; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(m, (p.x - 520 + DISC_R) * u, (p.z - 520 + DISC_R) * u, w, w, cx - R, cx - R, R * 2, R * 2); }
  if (disc.marks) for (const q of disc.marks()) { let x = (q.x - p.x) * s, y = (q.z - p.z) * s; const d = Math.hypot(x, y); if (d > R - 7) { x *= (R - 7) / d; y *= (R - 7) / d; } ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.moveTo(cx + x, cx + y - 5); ctx.lineTo(cx + x + 4, cx + y); ctx.lineTo(cx + x, cx + y + 5); ctx.lineTo(cx + x - 4, cx + y); ctx.fill(); }
  ctx.font = '600 9px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 2.6; ctx.strokeStyle = '#0b1119';
  for (const q of disc.places.values()) { const x = (q.cx - p.x) * s, y = (q.cz - p.z) * s, d = Math.hypot(x, y); if (d > R - 4) continue; ctx.fillStyle = TYPE_COLOR[q.type] || '#d6a85a'; ctx.beginPath(); ctx.arc(cx + x, cx + y, 3, 0, T); ctx.fill(); if (d < R - 16) { const nm = isEn() ? (OUTER_PLACE_NAMES_EN[q.id] || q.name) : q.name; ctx.strokeText(nm, cx + x, cx + y - 6); ctx.fillStyle = '#eef1f4'; ctx.fillText(nm, cx + x, cx + y - 6); } }
  ctx.save(); ctx.translate(cx, cx); ctx.rotate(-data.yaw + Math.PI); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4.2, 5); ctx.lineTo(0, 2.6); ctx.lineTo(-4.2, 5); ctx.fill(); ctx.restore(); ctx.restore();
  ctx.strokeStyle = 'rgba(214, 168, 90, 0.72)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(cx, cx, R, 0, T); ctx.stroke(); ctx.fillStyle = '#d6a85a'; ctx.font = 'bold 10px Consolas, monospace'; ctx.fillText('N', cx, 13);
}
/** 全層小地圖：整個圓盤縮進小窗，北方朝上；底圖先縮好，每次只疊標記 */
let small = null;
export function drawDiscOverview(ctx, data, disc) {
  const cx = 76, R = 71, s = R / DISC_R, p = data.pos, m = image(), T = Math.PI * 2; ctx.clearRect(0, 0, 152, 152);
  if (!small && m) { small = document.createElement('canvas'); small.width = small.height = R * 4; const g = small.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(m, 0, 0, R * 4, R * 4); }
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cx, R, 0, T); ctx.clip(); ctx.fillStyle = '#0c1622'; ctx.fillRect(0, 0, 152, 152); if (small) ctx.drawImage(small, cx - R, cx - R, R * 2, R * 2);
  const here = disc?.ready ? disc.siteAt(p.x, p.z)?.id : null; for (const q of disc?.ready ? disc.places.values() : names) { ctx.beginPath(); ctx.arc(cx + q.cx * s, cx + q.cz * s, q.id === here ? 2.6 : q.scene ? 2.1 : 1.5, 0, T); ctx.fillStyle = TYPE_COLOR[q.type] || '#d6a85a'; ctx.fill(); ctx.lineWidth = 0.7; ctx.strokeStyle = '#10161d'; ctx.stroke(); }
  ctx.beginPath(); ctx.arc(cx, cx, 2.4, 0, T); ctx.fillStyle = '#7ceeff'; ctx.fill(); ctx.stroke();
  if (disc?.marks) for (const q of disc.marks()) { const x = cx + q.x * s, y = cx + q.z * s; ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.moveTo(x, y - 4.4); ctx.lineTo(x + 3.4, y); ctx.lineTo(x, y + 4.4); ctx.lineTo(x - 3.4, y); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  const a = Math.min(1, (DISC_R - 60) / Math.max(1, Math.hypot(p.x, p.z))); ctx.translate(cx + p.x * s * a, cx + p.z * s * a); ctx.beginPath(); ctx.arc(0, 0, 8, 0, T); ctx.lineWidth = 1.1; ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.stroke();
  ctx.rotate(-data.yaw + Math.PI); ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4.2, 5); ctx.lineTo(0, 2.6); ctx.lineTo(-4.2, 5); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 0.9; ctx.strokeStyle = '#10161d'; ctx.stroke(); ctx.restore();
  ctx.strokeStyle = 'rgba(214, 168, 90, 0.8)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(cx, cx, R, 0, T); ctx.stroke(); ctx.fillStyle = '#ffe3a6'; ctx.strokeStyle = '#0b1119'; ctx.lineWidth = 2.6; ctx.font = 'bold 10px Consolas, monospace'; ctx.textAlign = 'center'; ctx.strokeText('N', cx, 13); ctx.fillText('N', cx, 13);
}
