// 水流機關房的主槽：把地形、路面與石室地坪在槽口的部分裁掉，水、槽底與石脊才看得見。
// 看得見的槽口就是擋路的範圍（SLUICE 的 halfW、halfLen），石脊畫多寬、碰撞就留多寬。高度為世界座標（公尺）。
import * as T from '../floor-041/three.module.min.js';
import { SLUICE } from './quest.js';
import { floorAt } from './ground.js';
import { cutStone, merge, painted } from './kit.js';

const { c, u, p, halfW, halfLen } = SLUICE;
const RIM = floorAt(c.x, c.y); // 岸邊地坪
export const CHANNEL = {
  rim: RIM, bed: RIM - 1.2, ridge: 1.6, // ridge：石脊半寬
  full: { water: RIM - 0.12, ridge: RIM - 0.72 }, open: { water: RIM - 0.6, ridge: RIM }, // 水面與石脊頂：導板轉對之前、之後
};
/** 平面座標 → 主槽座標：a 沿谷道（正向是圓廳），b 沿主槽 */
export const inChannel = (x, y) => [(x - c.x) * u.x + (y - c.y) * u.y, (x - c.x) * p.x + (y - c.y) * p.y];
export const atChannel = (a, b) => ({ x: c.x + u.x * a + p.x * b, y: c.y + u.y * a + p.y * b });

/** 緣石：排在槽口裡緣，外側面就是擋路的邊；石脊兩端留缺口，坡腳高過石頂的地方不放 */
export const CURB = { wide: 0.45, high: 0.5, up: 0.16 };
export function curbs() {
  const out = [], long = [1.55, 1.3, 1.7, 1.4];
  for (const sa of [-1, 1]) for (const sb of [-1, 1]) for (let b = CHANNEL.ridge, i = sa + sb + 2; b < halfLen; i++) {
    const len = long[i % 4], a = sa * (halfW - CURB.wide / 2), mid = sb * (b + len / 2); b += len;
    if ([b - len, b].some((e) => { const q = atChannel(sa * (halfW + 0.05), sb * e); return floorAt(q.x, q.y) > RIM + CURB.up - 0.04; })) break;
    const q = atChannel(a, mid); out.push({ ...q, a, b: mid, len: len - 0.04, tone: ['#cdbf9d', '#c2b592', '#d6c9a8'][i % 3] });
  }
  return out;
}

const SIDES = [[0, 1, halfW], [0, -1, halfW], [1, 1, halfLen], [1, -1, halfLen]]; // 哪個座標、正負、界線
/**
 * 裁掉幾何（世界座標）落在槽口裡的部分，其餘頂點與屬性照舊；edges 收下切口的線段 [[x, y, z], [x, y, z]]，供槽壁接上。
 * 回傳新的幾何；沒碰到槽口就回傳原來那個。
 */
export function openChannel(geo, edges = []) {
  const names = Object.keys(geo.attributes), at = names.map((k) => geo.attributes[k]), P = geo.attributes.position, n0 = P.count;
  const ab = Array.from({ length: n0 }, (_, i) => inChannel(P.getX(i), -P.getZ(i)));
  const index = [], extra = at.map(() => []); let n = n0, hit = false;
  // 頂點：{ id 原編號 } 或 { v 各屬性的值 }；ab 為主槽座標
  const read = (q) => q.v ?? at.map((a) => Array.from({ length: a.itemSize }, (_, k) => a.getComponent(q.id, k)));
  const mix = (q, r, t) => { const A = read(q), B = read(r); return { ab: [0, 1].map((i) => q.ab[i] + (r.ab[i] - q.ab[i]) * t), v: A.map((a, i) => a.map((x, k) => x + (B[i][k] - x) * t)) }; };
  const id = (q) => { if (q.id === undefined) { q.v.forEach((v, i) => extra[i].push(...v)); q.id = n++; } return q.id; };
  const split = (poly, [axis, sign, lim]) => { const out = [], kept = [];
    poly.forEach((q, i) => { const r = poly[(i + 1) % poly.length], d0 = q.ab[axis] * sign - lim, d1 = r.ab[axis] * sign - lim;
      if (d0 >= 0) out.push(q); if (d0 <= 0) kept.push(q);
      if (d0 * d1 < 0) { const m = mix(q, r, d0 / (d0 - d1)); out.push(m); kept.push(m); } });
    return [out, kept]; };
  const pi = names.indexOf('position'), A = new T.Vector3(), B = new T.Vector3(), O = new T.Vector3(), sum = new T.Vector3();
  const area = (poly) => { const v = poly.map((q) => read(q)[pi]); sum.set(0, 0, 0); O.fromArray(v[0]); for (let i = 1; i + 1 < v.length; i++) sum.add(A.fromArray(v[i]).sub(O).cross(B.fromArray(v[i + 1]).sub(O))); return sum.length() / 2; }; // 直立的面也算得出來
  for (let t = 0, m = geo.index ? geo.index.count : n0; t < m; t += 3) {
    const tri = [0, 1, 2].map((k) => { const i = geo.index ? geo.index.getX(t + k) : t + k; return { id: i, ab: ab[i] }; });
    let poly = SIDES.some(([x, s, l]) => tri.every((q) => q.ab[x] * s >= l)) ? [] : tri; const outer = [];
    for (const side of SIDES) { if (poly.length < 3) break; const [out, kept] = split(poly, side); if (out.length > 2) outer.push(out); poly = kept; }
    if (poly.length < 3 || area(poly) < 1e-6) { index.push(...tri.map((q) => q.id)); continue; }
    hit = true;
    for (const o of outer) for (let k = 1; k + 1 < o.length; k++) if (area([o[0], o[k], o[k + 1]]) > 1e-7) index.push(id(o[0]), id(o[k]), id(o[k + 1]));
    poly.forEach((q, i) => { const r = poly[(i + 1) % poly.length];
      if (Math.hypot(q.ab[0] - r.ab[0], q.ab[1] - r.ab[1]) > 1e-6 && SIDES.some(([x, s, l]) => Math.abs(q.ab[x] * s - l) < 1e-6 && Math.abs(r.ab[x] * s - l) < 1e-6)) edges.push([read(q)[pi], read(r)[pi]]); });
  }
  if (!hit) return geo;
  const g = new T.BufferGeometry();
  names.forEach((k, i) => { const a = at[i], arr = new a.array.constructor(n * a.itemSize); arr.set(a.array); arr.set(extra[i], n0 * a.itemSize); g.setAttribute(k, new T.BufferAttribute(arr, a.itemSize, a.normalized)); });
  g.setIndex(index); return g;
}
/** 槽壁：從切口垂到槽底，面朝槽內。upper 為真時只給岸邊地坪以上的部分（切進岩坡的地方，跟岩壁同色），否則只給以下的部分 */
export function channelWalls(edges, upper = false) {
  const pos = [], nor = [], line = RIM + 0.02;
  const halves = edges.flatMap(([q, r]) => { const d0 = q[1] - line, d1 = r[1] - line; if (d0 * d1 >= 0) return [[q, r]]; const m = q.map((v, i) => v + (r[i] - v) * d0 / (d0 - d1)); return [[q, m], [m, r]]; }); // 跨過岸邊高度的切口分成兩段
  for (const [q, r] of halves) {
    if (Math.max(q[1], r[1]) <= CHANNEL.bed) continue;
    const [a, b] = inChannel((q[0] + r[0]) / 2, -(q[2] + r[2]) / 2), long = Math.abs(Math.abs(a) - halfW) < Math.abs(Math.abs(b) - halfLen);
    const d = long ? { x: -Math.sign(a) * u.x, y: -Math.sign(a) * u.y } : { x: -Math.sign(b) * p.x, y: -Math.sign(b) * p.y };
    const high = q[1] + r[1] > line * 2; if (upper && !high) continue;
    const face = (r[0] - q[0]) * -d.y - (r[2] - q[2]) * d.x > 0 ? [q, r] : [r, q]; // 從槽內看是正面
    const [s, e] = face, at = (v, y) => [v[0], y, v[2]], y0 = upper ? RIM : CHANNEL.bed, top = (v) => at(v, high && !upper ? RIM : v[1]);
    pos.push(...at(s, y0), ...at(e, y0), ...top(e), ...at(s, y0), ...top(e), ...top(s)); for (let i = 0; i < 6; i++) nor.push(d.x, 0, -d.y);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); return g;
}

// 石脊：三塊石板並排，板縫 4 公分；縫底墊一塊深色石，看不穿
function slabs() {
  const w = CHANNEL.ridge * 2, d = halfW * 2 / 3;
  const parts = [-1, 0, 1].map((i) => painted(cutStone(w, 1.2, d - 0.04, 0.03).translate(0, -1.2, i * d), ['#dfe3e0', '#e8ebe7', '#d8dcd8'][i + 1]));
  parts.push(painted(new T.BoxGeometry(w - 0.1, 1.1, halfW * 2 - 0.1).translate(0, -0.6, 0), '#6d7674')); return merge(parts);
}

const REACH = 0.4, SETTLED = 0.03, TAGS = new Set(['channel']); // 身體半徑；石脊離岸邊地坪這麼近就踩得上去
/** 槽裡的水與石脊，以及擋路的範圍。set(true) 之後水退、石脊升起，升到跟岸齊平才放行 */
export class Channel {
  constructor(scene, collider) {
    this.collider = collider;
    const turn = Math.atan2(p.y, p.x), put = (geo, mat) => { const m = new T.Mesh(geo, mat); m.position.set(c.x, 0, -c.y); m.rotation.y = turn; scene.add(m); return m; }; // 原點在頂面
    this.water = put(new T.BoxGeometry(halfLen * 2, 0.05, halfW * 2).translate(0, -0.025, 0), new T.MeshLambertMaterial({ color: '#3fa6c8', transparent: true, opacity: 0.85, depthWrite: false })); this.water.name = 'channel-water';
    this.ridge = put(slabs(), new T.MeshLambertMaterial({ vertexColors: true, emissive: '#2c3a40' })); this.ridge.name = 'channel-ridge'; this.ridge.receiveShadow = true;
    const half = (halfLen - CHANNEL.ridge) / 2, mid = CHANNEL.ridge + half;
    this.full = collider.addBox(c.x, c.y, halfLen, halfW, turn, 'channel');
    this.sides = [-1, 1].map((s) => { const q = atChannel(0, s * mid); return collider.addBox(q.x, q.y, half, halfW, turn, 'channel'); });
    this.set(false, true);
  }
  set(open, instant = false) {
    this.open = open; this.to = open ? CHANNEL.open : CHANNEL.full;
    if (instant) { this.water.position.y = this.to.water; this.ridge.position.y = this.to.ridge; }
    this.block();
  }
  block() { const up = this.open && CHANNEL.rim - this.ridge.position.y < SETTLED; this.full.off = up; for (const b of this.sides) b.off = !up; }
  update(dt) {
    const w = this.water.position, r = this.ridge.position, d = this.to.ridge - r.y;
    w.y += (this.to.water - w.y) * Math.min(1, dt * 1.5);
    if (d) { r.y += Math.sign(d) * Math.min(Math.abs(d), dt * 0.6); this.block(); }
  }
  /** 人在槽裡時該站到哪一岸：石脊沒通就回入口這岸，通了就到比較近的那岸；不在槽裡回傳 null */
  bank(x, y) {
    if (!this.collider.hit(x, y, REACH, TAGS)) return null;
    const [a, b] = inChannel(x, y);
    return atChannel((this.full.off && a > 0 ? 1 : -1) * (halfW + REACH + 0.05), Math.max(-5, Math.min(5, b)));
  }
}
