// 團長戰規則的共用小工具：事件、距離與角度、擊退、場地邊界、現在的對手是誰。其他規則檔都從這裡拿。
import { say as tell } from '../../rules/events.mjs';
import { say2 } from './finale.mjs';
import { CFG } from './config.mjs';
import { party, partner } from './crew.mjs';

const { PI, atan2, sin, cos, hypot, max, min } = Math;

// 正式 Demo 的畫面每一步都會清空 g.events，外層（boss/court.mjs）要用的另外留一份在 g.felt
export const say = (g, type, o) => {
  tell(g, type, o);
  if (g.felt && g.felt.push(g.events.at(-1)) > 90) g.felt.splice(0, 60);
};
// 正式 Demo 的畫面只認得一名隊友：第二名的事件另外送
export const note = (g, type, o) => {
  if (o.who !== 'ally2') return say(g, type, o);
  say2(g, type + '2', o);
  if (g.felt) g.felt.push({ type, ...o });
};
export const rad = d => (d * PI) / 180;
export const wrap = a => atan2(sin(a), cos(a));
export const dist = (a, b) => hypot(a.x - b.x, a.z - b.z);
export const toward = (a, b) => atan2(b.x - a.x, b.z - a.z);
export const go = (a, f, d) => {
  a.x += sin(f) * d;
  a.z += cos(f) * d;
};
export const turn = (a, f, step) => {
  const d = wrap(f - a.f);
  a.f = wrap(a.f + max(-step, min(step, d)));
};
export const PILLARS = Array.from({ length: CFG.arena.pillars }, (_, i) => {
  const a = ((i + 0.5) / CFG.arena.pillars) * PI * 2;
  return { x: sin(a) * CFG.arena.pillarR, z: cos(a) * CFG.arena.pillarR };
});
// 亮著幾根樁：玩家這一隊加上攻略組其他人（raid.mjs）
export const asleep = g => party(g).filter(a => a.state === 'sleep' || a.state === 'gone').length + (g.raid?.lit ?? 0);
// 反天使在第四階段失效，換成反英雄（last-arts.mjs）
export const boost = g => (g.boss.bar === 3 ? 1 + CFG.hero.dmg * (g.hero?.n ?? 0) : 1 + CFG.sleep.power * asleep(g));
export const target = g => g[g.boss.target];
// 劍技還沒收完就挨打，那一下更痛（CFG.player.greed）。閃避、走動、硬直時照原本的；殘影本來就輕，不算
const exposed = a => a.who === 'player' && a.state === 'skill';
export const greed = a => (exposed(a) ? CFG.player.greed : 1);
// 一劍最多扣多少血。平常留兩成，滿血不會被一劍打光；她認真起來之後，放劍技的途中被打中就不留
export const atMost = (g, a) => a.max * (g.keen && exposed(a) ? CFG.player.bare : CFG.player.most);
export const pivot = b => (b.state === 'crack' ? rootAt(b) : b.veil || b); // 玩家繞著誰移動、鏡頭看著誰。光熄滅時停在她原本的位置，才不會洩漏她去了哪裡
export const alone = g => !partner(g) && !g.duel; // 單挑時不算落單：格擋不會被推得更遠
export const rootAt = b => ({ x: b.x - sin(b.f) * CFG.root.back, z: b.z - cos(b.f) * CFG.root.back });

export function push(a, dt) {
  if (!a.knock) return;
  const k = a.knock,
    d = min(k.left, k.v * dt);
  go(a, k.f, d);
  k.left -= d;
  if (k.left <= 0.001) a.knock = null;
}
export const shove = (g, a, d) => {
  a.knock = { f: toward(g.boss, a), left: d, v: max(6, d * 4) };
};

export function bounds(a) {
  const r = hypot(a.x, a.z),
    R = CFG.arena.r;
  if (r > R) {
    a.x *= R / r;
    a.z *= R / r;
  }
  for (const q of PILLARS) {
    const d = dist(a, q),
      s = CFG.arena.pillarSize;
    if (d < s && d > 0.001) {
      a.x = q.x + ((a.x - q.x) * s) / d;
      a.z = q.z + ((a.z - q.z) * s) / d;
    }
  }
}

/* ---------- 櫻之路：每次揮劍留下的花瓣軌跡 ---------- */
export function along(t, q) {
  // 點到軌跡的最短距離
  let best = 1e9;
  for (let i = 1; i < t.pts.length; i++) {
    const a = t.pts[i - 1],
      b = t.pts[i],
      x = b.x - a.x,
      z = b.z - a.z,
      k = max(0, min(1, ((q.x - a.x) * x + (q.z - a.z) * z) / (x * x + z * z || 1)));
    best = min(best, hypot(q.x - a.x - x * k, q.z - a.z - z * k));
  }
  return best;
}
export const onPath = g => g.path.some(t => along(t, g.boss) < CFG.path.width);

/* ---------- 團長 ---------- */
export function set(b, state, dur) {
  b.state = state;
  b.t = 0;
  b.dur = dur;
}

// 她的步調：看玩家接得好不好。tempo 給出某一項的倍率，heat 在起始值時是 1。
// 第三個數是彎多少：1 是一路等比例，越大就是接得普通時幾乎不變、接得非常好才急著加上去
export const tempo = (g, k) => {
  const H = CFG.boss.heat,
    [lo, hi, bend = 1] = H[k],
    h = g.heat;
  return h < H.start ? lo + ((1 - lo) * h) / H.start : 1 + (hi - 1) * ((h - H.start) / (1 - H.start)) ** bend;
};
