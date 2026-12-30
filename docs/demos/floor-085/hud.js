// 小地圖、全層地圖、節點發現與傳送、搖桿
import { FLOOR, NODES } from './data.js';
import { HudLayout } from './hud-layout.js';
import { wayTo } from './goals.js';
import { createMap } from './floor-map.js';
import { paintSheet } from './map-sheet.js';
import { arrow } from '../../shared/floor-map/marks.js';

const SCALE = 0.5; // 小地圖底圖每公尺幾個像素
const SIZE = Math.ceil(FLOOR.radius * 2 * SCALE) + 20;
const toPx = (x, y) => [SIZE / 2 + (x - FLOOR.center.x) * SCALE, SIZE / 2 - (y - FLOOR.center.y) * SCALE];

const KEY = 'f085.discovered';
export function loadDiscovered(store) {
  try { return new Set(JSON.parse(store?.getItem(KEY) || '["nidrat"]')); } catch { return new Set(['nidrat']); }
}
export function saveDiscovered(set, store) { store?.setItem(KEY, JSON.stringify([...set])); }

const GOLD = '#ffd24a', BLUE = '#58c4ff';
// 目標的菱形：黃是主線、藍是支線
function diamond(g, x, y, r, side) {
  g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * 0.72, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.72, y); g.closePath();
  g.fillStyle = side ? BLUE : GOLD; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#0b2530'; g.stroke();
}

export class Hud {
  constructor({ onTravel, store = null }) {
    this.store = store;
    this.world = null; // map-world.js 整理好的地物，見 setWorld
    this.base = document.createElement('canvas'); this.base.width = this.base.height = SIZE;
    this.mini = document.getElementById('minimapCanvas');
    this.mg = this.mini.getContext('2d');
    this.zone = document.getElementById('zone');
    this.coords = document.getElementById('coords');
    this.toast = document.getElementById('toast');
    this.discovered = loadDiscovered(store);
    this.onTravel = onTravel;
    this.lastZone = null;
    this.map = createMap(document.getElementById('mapview'), this, () => this.world);
    this.layout = new HudLayout();
    document.getElementById('mapbtn').onclick = () => this.toggleMap();
    this.mini.onclick = () => this.toggleMap(true);
  }
  discover(id) {
    if (this.discovered.has(id)) return false;
    this.discovered.add(id); saveDiscovered(this.discovered, this.store);
    const n = NODES.find((m) => m.id === id);
    this.flash(`發現　${n.n}．${n.name}`);
    return true;
  }
  flash(text) {
    this.toast.textContent = text; this.toast.classList.add('on');
    this.layout.update(true);
    clearTimeout(this.tt); this.tt = setTimeout(() => this.toast.classList.remove('on'), 2600);
  }
  /** 世界擺好之後呼叫一次：小地圖與全層地圖用同一張底圖 */
  setWorld(world) {
    this.world = world;
    paintSheet(this.base.getContext('2d'), { x: FLOOR.center.x, y: FLOOR.center.y, span: SIZE / SCALE }, { width: SIZE, height: SIZE }, world);
    this.map.refresh({ base: true });
  }
  get open() { return this.map.isOpen; }
  toggleMap(force) { this.map.toggle(force ?? !this.open); }
  /** 地圖開著時人或目標變了才重畫 */
  drawBig() {
    const key = JSON.stringify([Math.round(this.player.x), Math.round(this.player.y), this.yaw.toFixed(1), this.discovered.size, this.goals?.().map((g) => [g.x, g.y])]);
    if (key !== this.drawn) { this.drawn = key; this.map.refresh(); }
  }
  update(p, yaw, zoneNode, inZone) {
    this.layout.update();
    this.player = p; this.yaw = yaw;
    if (this.open) this.drawBig();
    const g = this.mg, S = this.mini.width, half = S / 2, span = 340 * SCALE; // 顯示約 340 m 寬
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath(); g.arc(half, half, half - 2, 0, 7); g.clip();
    g.fillStyle = '#c7d3b4'; g.fillRect(0, 0, S, S);
    const [px, py] = toPx(p.x, p.y);
    g.drawImage(this.base, px - span / 2, py - span / 2, span, span, 0, 0, S, S);
    const k = S / span;
    for (const n of NODES) {
      const [x, y] = toPx(n.x, n.y), dx = (x - px) * k + half, dy = (y - py) * k + half;
      if (Math.hypot(dx - half, dy - half) > half - 8) continue;
      g.fillStyle = this.discovered.has(n.id) ? '#a43d22' : '#8a8a84';
      g.beginPath(); g.arc(dx, dy, 7, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = 'bold 9px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n.n, dx, dy + 1);
    }
    for (const q of (typeof this.pois === 'function' ? this.pois() : this.pois) || []) { // R25：重要 NPC 與設施；與第 24 層同款的小圓標＋單字
      const [x, y] = toPx(q.x, q.y), dx = (x - px) * k + half, dy = (y - py) * k + half;
      if (Math.hypot(dx - half, dy - half) > half - 8) continue;
      g.beginPath(); g.arc(dx, dy, 9, 0, 7); g.fillStyle = q.color; g.fill(); g.lineWidth = 2; g.strokeStyle = '#0b2530'; g.stroke();
      g.font = 'bold 11px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(11,37,48,.85)'; g.strokeText(q.ch, dx, dy + 1); g.fillStyle = '#fff'; g.fillText(q.ch, dx, dy + 1);
    }
    for (const q of [...(this.goals?.() ?? [])].reverse()) { // 看得到的地方畫在原位；看不到的畫在邊上，指該走的方向
      const to = wayTo(p, q), [x, y] = toPx(to.x, to.y); let dx = (x - px) * k, dy = (y - py) * k; const L = Math.hypot(dx, dy), rim = half - 15;
      if (L > rim) { dx *= rim / L; dy *= rim / L; }
      diamond(g, half + dx, half + dy, 13, q.side);
    }
    arrow(g, half, half, yaw, 13, '#1aa0ff', '#fff');
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 3; g.beginPath(); g.arc(half, half, half - 2, 0, 7); g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold 11px system-ui'; g.textAlign = 'center'; g.fillText('N', half, 12);
    const label = inZone ? `${zoneNode.n}．${zoneNode.name}` : `${zoneNode.short} 附近`;
    if (label !== this.lastZone) { this.zone.textContent = label; this.lastZone = label; }
    this.coords.textContent = `X ${p.x.toFixed(0)}　Y ${p.y.toFixed(0)}`;
  }
}

