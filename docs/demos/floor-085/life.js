// 第 85 層生活技能：釣魚、採藥、採礦、煉金，接共用小遊戲（docs/shared/minigames）。
// 開關：data.js 的 FLOOR.minigames（或網址 ?minigames=1）。關閉時不發出任何 /shared/minigames/ 請求、不放採集點。
import * as T from '../floor-041/three.module.min.js';
import { LIFE_DATA } from './life-data.js';
import { FLOOR } from './data.js';
import { groundAt } from './ground.js';
import { TOOLS, toolForMethod } from './tools.js';
/** 生活技能是否啟用：樓層資料開關，或網址 ?minigames=1 */
export const minigamesEnabled = (search = globalThis.location?.search || '') => FLOOR.minigames === true || new URLSearchParams(search).get('minigames') === '1';

const MG_URL = '../../shared/minigames/';
let mgPromise = null;
/** 動態載入共用小遊戲（只在開關打開時呼叫）；載入失敗回傳 null。 */
export function loadMinigames(base = MG_URL) {
  if (!mgPromise) {
    mgPromise = Promise.all([import(`${base}index.js`), import(`${base}panel.js`)])
      .then(([core, panel]) => (core.createMinigame && panel.mountMinigamePanel ? { ...core, mountMinigamePanel: panel.mountMinigamePanel } : null))
      .catch(() => null);
  }
  return mgPromise;
}

// 時段與天氣：晨午暮夜；天氣每 15 分鐘輪換（晴、霧、小雨）
export const SLOT_NAME = (h) => (h >= 5 && h < 10 ? '晨' : h >= 10 && h < 16 ? '午' : h >= 16 && h < 19 ? '暮' : '夜');
export const WEATHER_NAME = { clear: '晴', fog: '霧', rain: '小雨' };
export function gameHour(night, now = new Date()) { if (night) return 22; const h = now.getHours(); return h >= 5 && h < 19 ? h : 12; }
export const weatherAt = (ms) => ['clear', 'fog', 'rain'][Math.floor(ms / 900000) % 3];

/** 這個釣點此刻可能上鉤的魚；依時段與天氣篩不到時放寬天氣，再放寬時段，保證有魚。 */
export function fishFor(zone, hour, weather) {
  const inH = (f) => { const [a, b] = f.hours; return a <= b ? hour >= a && hour < b : hour >= a || hour < b; };
  const here = LIFE_DATA.fish.filter((f) => f.zones.includes(zone));
  const strict = here.filter((f) => inH(f) && (!f.weather || f.weather.includes(weather)));
  if (strict.length) return { species: strict, relaxed: false };
  const loose = here.filter(inH);
  return { species: (loose.length ? loose : here).map(({ weather: _w, hours: _h, ...f }) => f), relaxed: true };
}
export const herbsFor = (zone) => LIFE_DATA.herbs.filter((h) => h.zone === zone);
/** 煉金：材料齊全才可開爐；回傳缺的材料 ID。 */
export const missingFor = (recipe, bag) => recipe.order.filter((id) => bag.count(id) < 1);
// 釣餌：湖畔與迴廊先用浮麩餌，石窟水潭先用沉珠麵餌；首選用完換另一種；都沒有回 null
export const BAIT = { bran: 'f085_vendor_bran', sinker: 'f085_vendor_sinker' };
export const baitFor = (zone, bag) => { const pref = zone === 'grotto' ? [BAIT.sinker, BAIT.bran] : [BAIT.bran, BAIT.sinker]; return pref.find((id) => bag.count(id) > 0) || null; };
const grade = (x) => (x >= 0.9 ? 'perfect' : x >= 0.7 ? 'good' : x >= 0.4 ? 'normal' : 'poor');
/** 徒手（沒有草剪／鏟子）：完整度與分數依工具倍率下降 */
export function handPenalty(r, method) {
  const k = toolForMethod(method); if (!k || !r || r.status !== 'success') return r;
  const m = TOOLS[k].handMul, score = +(r.score * m).toFixed(3);
  return { ...r, score, quality: grade(score), intact: r.intact != null ? +(r.intact * m).toFixed(2) : r.intact, bareHand: true };
}

const KIND_LABEL = { fishing: '釣魚', herbs: '採藥', mining: '採礦', alchemy: '煉金' };

export class Life {
  /** spots: [{kind, zone, x, y, ore?, gate?}]；gate() 回傳 false 時不可用 */
  /** tools：createTools()；teach()：入門支線進行中的借用與指定 {fish, pick, shears}；onResult(kind, r)：結果回報給任務 */
  constructor(scene, { bag, hud, sfx, state, quest, names, tools = null, teach = () => ({}), onResult = null }) {
    Object.assign(this, { scene, bag, hud, sfx, state, quest, names, tools, teach, onResult });
    this.spots = []; this.mg = null; this.game = null; this.panel = null; this.near = null; this.paid = null;
    this.el = document.getElementById('life');
  }
  async init(spots, base, enabled = minigamesEnabled()) {
    if (!enabled) return false;
    this.mg = await loadMinigames(base);
    if (!this.mg) return false;
    this.spots = spots;
    const colors = { fishing: '#6fd0ff', herbs: '#9be070', mining: '#e0b070', alchemy: '#d090ff' };
    const m = new T.InstancedMesh(new T.OctahedronGeometry(0.35, 0), new T.MeshBasicMaterial({ color: '#ffffff' }), spots.length);
    m.name = 'life-spots'; this.mesh = m;
    const c = new T.Color(), o = new T.Object3D();
    spots.forEach((s, i) => { o.position.set(s.x, groundAt(s.x, s.y) + 1.6, -s.y); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(colors[s.kind]).multiplyScalar(1.4)); });
    this.scene.add(m);
    return true;
  }
  label(s) {
    if (s.kind === 'fishing') { const h = gameHour(this.state.night), w = weatherAt(Date.now()); return `${KIND_LABEL.fishing}（${SLOT_NAME(h)}・${WEATHER_NAME[w]}${baitFor(s.zone, this.bag) ? '' : '・無餌'}）`; }
    if (s.kind === 'mining') return `${KIND_LABEL.mining}：${LIFE_DATA.ores.find((o) => o.id === s.ore).name}`;
    return KIND_LABEL[s.kind];
  }
  get open() { return !!this.game; }
  update() {
    if (!this.mesh) return null;
    const { x, y } = this.state; let best = null, bd = 3.2;
    for (const s of this.spots) { const d = Math.hypot(x - s.x, y - s.y); if (d < bd && (!s.gate || s.gate())) { bd = d; best = s; } }
    this.near = best;
    return best;
  }
  /** 開始小遊戲；opts.recipe 指定煉金配方，opts.seed 測試用 */
  start(s = this.near, opts = {}) {
    if (!this.mg || !s || this.game) return { ok: false, reason: 'unavailable' };
    // 觸控放開時合成的 click 會落在面板下的互動鈕：關閉後 0.6 秒內不重開
    if (performance.now() - (this.closedAt || -1e9) < 600) return { ok: false, reason: 'cooldown' };
    const seed = opts.seed ?? (Date.now() & 0x7fffffff), mg = this.mg;
    let game;
    if (s.kind === 'fishing') {
      const hour = gameHour(this.state.night), t = this.teach(), bait = baitFor(s.zone, this.bag);
      // 入門支線「浮標過花」：湖畔固定釣到指定的魚（教學場景）
      const forced = t.fish && s.zone === 'lake' ? LIFE_DATA.fish.filter((f) => f.id === t.fish).map(({ weather: _w, hours: _h, ...f }) => f) : null;
      const species = forced || fishFor(s.zone, hour, weatherAt(Date.now())).species;
      game = mg.createMinigame('fishing', { species, hour, weather: weatherAt(Date.now()), zone: undefined, bait: !!bait, seed });
      // 拋竿才扣餌：拋前離開不扣
      if (bait) { let used = false; game.on('cast', () => { if (!used) { used = true; this.bag.remove(bait, 1); } }); }
      this.bait = bait;
    } else if (s.kind === 'herbs') {
      const list = herbsFor(s.zone), t = this.teach();
      const herb = (t.herb && list.find((h) => h.id === t.herb)) || list[Math.floor((seed % 997) / 997 * list.length)];
      const k = toolForMethod(herb.method); this.tool = k && this.tools?.usable(k) ? k : null; this.hand = !!k && !this.tool && !(t.shears && k === 'shears'); this.method = herb.method;
      game = mg.createMinigame('herbs', { herb, hour: gameHour(this.state.night), decoys: 3, seed });
    } else if (s.kind === 'mining') {
      const borrowed = this.teach().pick;
      if (this.tools && !this.tools.usable('pick') && !borrowed) { this.hud?.flash(this.tools.broken('pick') ? '短柄探礦鎬損壞了，請到商販修理' : '需要短柄探礦鎬'); return { ok: false, reason: 'no_tool' }; }
      this.tool = this.tools?.usable('pick') ? 'pick' : null;
      game = mg.createMinigame('mining', { ore: LIFE_DATA.ores.find((o) => o.id === s.ore), seed });
    } else if (s.kind === 'alchemy') {
      const recipe = opts.recipe ? LIFE_DATA.alchemy.find((r) => r.id === opts.recipe) : LIFE_DATA.alchemy.find((r) => !missingFor(r, this.bag).length);
      if (!recipe) {
        const r0 = LIFE_DATA.alchemy[0];
        this.hud?.flash(`材料不足：${r0.name} 要 ${r0.order.map((id) => this.names(id)).join('、')}`);
        return { ok: false, reason: 'missing' };
      }
      const miss = missingFor(recipe, this.bag); if (miss.length) { this.hud?.flash(`缺少 ${miss.map((id) => this.names(id)).join('、')}`); return { ok: false, reason: 'missing', miss }; }
      for (const id of recipe.order) this.bag.remove(id, 1); // 開爐即投料；失敗得失敗產物，中途離開退回材料
      this.paid = recipe.order;
      game = mg.createMinigame('alchemy', { recipe, seed, names: this.names });
    }
    if (!game) return { ok: false, reason: 'unavailable' };
    this.game = game; this.kind = s.kind;
    this.el.classList.add('on'); this.el.querySelector('h2').textContent = this.label(s);
    const host = this.el.querySelector('.mg-host'); host.innerHTML = '';
    this.panel = mg.mountMinigamePanel(host, game, { icons: false, names: Object.fromEntries((LIFE_DATA.alchemy.find((r) => r.id === game.state?.recipe?.id)?.order || []).map((id) => [id, this.names(id)])), onDone: (r) => this.finish(r) });
    this.sfx?.play('click');
    return { ok: true, game };
  }
  finish(r) {
    if (r && this.kind === 'herbs' && this.hand) r = handPenalty(r, this.method);
    // 完成一次採集（成功或失敗）扣 1 耐久；放棄、中途離開不扣
    if (this.tool && r && (r.status === 'success' || r.status === 'fail')) { const w = this.tools.wear(this.tool); if (w?.broke) this.hud?.flash(`${TOOLS[this.tool].name}損壞了`); }
    this.tool = null; this.hand = false;
    this.lastResult = r; this.onResult?.(this.kind, r);
    let got = null;
    if (r && (r.status === 'success' || r.status === 'skipped') && r.item) got = r.item;
    else if (r && this.kind === 'alchemy' && r.status === 'fail' && r.item) got = r.item;
    if (got && this.bag.add(got, 1)) { this.sfx?.play('pickup'); this.hud?.flash(`獲得 ${this.names(got)}`); }
    else if (r?.status === 'fail') this.hud?.flash('沒有收穫');
    this.paid = null; this.close(); return got;
  }
  close() {
    if (this.panel) { this.panel.destroy?.(); this.panel = null; }
    if (this.game && this.game.result().status === 'playing') { this.game.abort(); for (const id of this.paid || []) this.bag.add(id, 1); }
    this.paid = null;
    this.game = null; this.tool = null; this.hand = false; this.el.classList.remove('on'); this.closedAt = performance.now();
  }
}
