// 圓廳首領戰的畫面：鏡頭（主角與三個頭都在介面沒蓋到的地方，出手的頭優先）、頭上提示字的位置、戰鬥中精簡介面的開關。
// 怎麼挑角度在共用模組 docs/shared/camera/fight-view.js；這裡只有本層的柱子、牆、頭的大小與介面留白。介面樣式在 fight-view.css，
// 血條與收合在共用模組 docs/shared/status-hud/boss-bar.js。
import * as T from '../floor-041/three.module.min.js';
import { createFightView } from '../../shared/camera/fight-view.js';
import { createFightFold } from '../../shared/status-hud/boss-bar.js';
import { NODES } from './data.js';

const hall = NODES.find((n) => n.id === 'hall');
const WALL = 41;          // 鏡頭最多退到離圓心幾公尺；廢墟牆在 37 公尺，會變透
const LEAVE = 37;         // 走出這個距離就把鏡頭交還
const HEADS = { L: 'Left', M: 'Mid', R: 'Right' };
// 手機打首領時用不到的：小地圖、地名、等級與工具鈕，留下日誌（選單）與換主角
const FOLD = { chief: ['#minimap', '#lv', '#hero', 'header.hf h1', '#quick b', '.gp-button', '.gp-phone', 'nav.hf>:not(#switch):not(#openJournal)'] };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createHallView({ camera, state, fight, boss, collider, ground, lens = camera.fov }) {
  const floor = ground(hall.x + 26, hall.y), cx = hall.x, cz = -hall.y;
  // 水晶柱、列柱與斷柱的碎塊：鏡頭可以經過（會變透），但盡量不隔著它們看
  const thin = [], known = new Set();
  for (let x = -38; x <= 38; x += 2) for (let y = -38; y <= 38; y += 2) {
    const o = collider.hit(hall.x + x, hall.y + y, 1.5, new Set(['pillar']));
    if (o?.t === 1 && !known.has(o)) { known.add(o); thin.push({ a: { x: o.x, y: floor, z: -o.y }, b: { x: o.x, y: floor + 9, z: -o.y }, radius: Math.min(o.r, 1.9) }); }
  }
  const g = boss.g.position, body = { capsules: [{ a: { x: g.x, y: g.y + 1, z: g.z }, b: { x: g.x, y: g.y + 5, z: g.z }, radius: boss.radius }] };
  // 圓形的牆：從裡面往外碰到的距離；另外不低於地面
  const cast = (from, dir, far) => {
    const x = from.x - cx, z = from.z - cz, a = dir.x ** 2 + dir.z ** 2, b = x * dir.x + z * dir.z, c = x * x + z * z - WALL * WALL;
    const wall = c >= 0 ? (b > 0 ? 0 : Infinity) : a > 1e-9 ? (-b + Math.sqrt(b * b - a * c)) / a : Infinity;
    const down = dir.y < 0 ? (from.y - floor - 0.4) / -dir.y : Infinity;
    const d = Math.min(wall, Math.max(0, down));
    return d <= far ? d : Infinity;
  };
  const view = createFightView({ shapes: { cast, bodies: [body] }, thin, lens, height: 1.4 });

  // 每個頭（含下顎與頭冠）在自己骨架裡的範圍，取六個面的中心當作要入鏡的點
  boss.g.updateMatrixWorld(true);
  const heads = {}, v = new T.Vector3(), back = new T.Matrix4();
  for (const k in HEADS) {
    const box = new T.Box3(), node = boss.head[k];
    back.copy(node.matrixWorld).invert();
    boss.g.traverse((o) => { if (!new RegExp(`^(Head|Jaw|Crest)${HEADS[k]}Mesh$`).test(o.name)) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(back)); });
    const c = box.getCenter(new T.Vector3()), h = box.getSize(new T.Vector3()).multiplyScalar(0.44);
    heads[k] = { node, at: [[0, 0, 0], [h.x, 0, 0], [-h.x, 0, 0], [0, h.y, 0], [0, -h.y, 0], [0, 0, h.z], [0, 0, -h.z]].map((d) => new T.Vector3(...d).add(c)), points: null };
  }
  const folded = createFightFold({ fold: FOLD }), toast = document.getElementById('toast');
  let weight = 0, wrote = null, wasCut = false, start = 0, on = false, since = 0, tight = null, measured = 0, free = {};
  // 被打掉的頭縮在頸子末端，照樣留在取景範圍裡：打掉一個頭鏡頭不會忽然拉近
  // 出手的頭；沒有出手時看露出破綻的頭
  const attacker = () => { const t = fight.tri; if (t.act) return t.act.head ?? (t.heads.R.broken ? null : 'R'); let k = null; for (const q in t.exposed) if (t.exposed[q] > 0 && !t.heads[q].broken && (!k || t.exposed[q] > t.exposed[k])) k = q; return k; };
  function follow(dt) {
    const k = -Math.expm1(-7 * dt);
    for (const id in heads) {
      const h = heads[id];
      const now = h.at.map((p) => v.copy(p).applyMatrix4(h.node.matrixWorld).clone());
      if (h.points) h.points.forEach((p, i) => p.lerp(now[i], k)); else h.points = now;
    }
  }
  // 介面留下的範圍（-1 到 1）：上緣量血條，其餘依畫面形狀
  function measure() {
    const W = innerWidth, H = innerHeight, bar = document.getElementById('bossbar').getBoundingClientRect(), touch = matchMedia('(pointer:coarse),(max-width:640px)').matches, tall = H > W;
    const y = (px) => 1 - 2 * px / H, under = bar.height ? Math.ceil(bar.bottom) + 1 : 40;
    const top = y(tall && touch ? Math.max(under + 24, 118) : under + (touch ? 22 : 34));
    free = tall && touch ? { heads: { left: -0.94, right: 0.94, top, bottom: -0.2 }, hero: { left: -0.3, right: 0.3, top, bottom: y(H - 270) } }
      : touch ? { heads: { left: -0.62, right: 0.62, top, bottom: -0.5 }, hero: { left: -0.35, right: 0.3, top, bottom: y(H - 48) } }
        : { heads: { left: -0.68, right: 0.76, top, bottom: -0.6 }, hero: { left: -0.4, right: 0.4, top, bottom: y(H - 150) } };
  }
  const q0 = new T.Quaternion(), q1 = new T.Quaternion(), aim = new T.Euler(0, 0, 0, 'YXZ'), sight = new T.Vector3();
  return {
    view, thin,
    get weight() { return weight; },
    /** 出手的頭（或首領）的位置，給變透用；不在這個鏡頭時是 null */
    get foe() { return weight > 0.5 ? sight : null; },
    /** 每幀在平常的鏡頭算好之後呼叫；holding：手指還按在畫面上 */
    update(dt, { off = false, cut = false, holding = false } = {}) {
      const t = fight.tri, r = Math.hypot(state.x - hall.x, state.y - hall.y);
      since = t.engaged && !t.dead ? 0 : since + dt;
      on = !off && !fight.pc.dead && r < LEAVE && (t.engaged && (!t.dead || since < 3));
      const chief = t.engaged && !t.dead && !cut;
      if (chief !== tight) { tight = chief; folded.set(chief ? 'chief' : null); measured = 0; }
      weight = on ? (cut ? 1 : Math.min(1, weight + dt / 0.8)) : off || r > 45 ? 0 : Math.max(0, weight - dt / 0.8);
      if (!weight || !on) { if (!weight) { view.reset(); wrote = null; if (camera.fov !== lens) { camera.fov = lens; camera.updateProjectionMatrix(); } return; } }
      if ((measured -= dt) <= 0) { measured = 0.4; measure(); }
      follow(view.state ? dt : 1);
      const who = attacker(), all = [], points = who && heads[who].points;
      for (const id in heads) if (heads[id].points) all.push(...heads[id].points);
      const y = ground(state.x, state.y), hero = { x: state.x, y, z: -state.y };
      if (!all.length) all.push(new T.Vector3(g.x, g.y + 6, g.z));
      const groups = [{ points: all, free: free.heads, worth: 1.4 }];
      groups.push({ points: [{ x: hero.x, y, z: hero.z }], free: free.hero, worth: 0.5 });
      if (points) groups.push({ points, free: free.heads, worth: 3, clear: 0.5 });
      groups.push({ points: [{ x: hero.x, y: y + 1.75, z: hero.z }, { x: hero.x, y: y + 0.8, z: hero.z }], free: free.hero, worth: 6, clear: 0.6 });
      // 玩家自己轉的量：和上一幀寫進去的差多少
      const turned = wrote && !cut && !wasCut && { yaw: -wrap(state.camYaw - wrote.yaw), pitch: state.pitch - wrote.pitch };
      if (turned && Math.abs(turned.yaw) < 1e-6) turned.yaw = 0;
      wasCut = cut;
      if (!wrote) start = state.dist;
      const zoom = Math.max(0.5, Math.min(1.5, state.dist / start));
      const s = view.update({ hero, foe: { x: g.x, z: g.z }, groups, aspect: camera.aspect, dt, yaw: cut ? undefined : -state.camYaw, pitch: Math.min(0.6, state.pitch), turned, holding, zoom });
      state.camYaw = wrap(-s.yaw); state.pitch = s.pitch; wrote = { yaw: state.camYaw, pitch: state.pitch };
      const c = points ?? all, n = points ? 1 : all.length; sight.set(0, 0, 0); for (let i = 0; i < n; i++) sight.add(c[i]); sight.multiplyScalar(1 / n);
      const k = weight * weight * (3 - 2 * weight);
      aim.set(s.look.pitch, s.look.yaw + Math.PI, 0); q1.setFromEuler(aim); q0.copy(camera.quaternion);
      camera.position.lerp(v.set(s.position.x, s.position.y, s.position.z), k); camera.quaternion.copy(q0.slerp(q1, k));
      const fov = lens + (s.lens - lens) * k;
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    },
    /** 鏡頭定案後：頭上的提示字移到看得到的地方；頭在畫面外時貼在那一側的邊上 */
    tags() {
      if (!tight || !weight) return;
      const W = innerWidth, H = innerHeight, f = free.heads; if (!f) return;
      for (const k in heads) {
        const el = fight.tagEls[k]; if (el.style.display !== 'block') continue;
        const p = heads[k].points; if (p) { v.copy(p[0]); v.y = Math.max(...p.map((q) => q.y)); } else boss.neck[k].getWorldPosition(v);
        v.applyMatrix4(camera.matrixWorldInverse); const behind = v.z > -0.5; if (behind) v.z = -0.5; v.applyMatrix4(camera.projectionMatrix);
        const w = el.offsetWidth, h = el.offsetHeight, x = (v.x * 0.5 + 0.5) * W, top = (-v.y * 0.5 + 0.5) * H;
        const lo = Math.max(8, (f.left * 0.5 + 0.5) * W), hi = Math.min(W - 8, (f.right * 0.5 + 0.5) * W) - w;
        const left = Math.max(lo, Math.min(hi, x - w / 2)); let y = Math.max((0.5 - f.top * 0.5) * H - 22, Math.min(H * 0.62, top - h));
        if (toast.classList.contains('on')) { const r = toast.getBoundingClientRect(); if (left < r.right + 6 && left + w > r.left - 6 && y < r.bottom + 6 && y + h > r.top - 6) y = r.bottom + 6; } // 讓開訊息
        el.style.transform = `translate(${Math.round(left)}px, ${Math.round(y)}px)`;
      }
    },
  };
}
