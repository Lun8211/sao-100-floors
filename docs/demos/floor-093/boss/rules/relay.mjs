// Switch「接力」（層主 2026-12-28 選的做法）：兩個人錯身、輪流，最後一起斬下去。
//   交棒：彈開或擋住她、光環轉暗、打完劍技的硬直，按 Switch。玩家往斜後方滑開，隊友從他身邊衝過去，一劍打進破綻。
//   頂著：隊友替玩家擋。她面對新對手的第一劍一定會被彈開，那一刻亮圈。
//   接棒：亮圈裡按哪一招劍技，就用那一招衝回來打進破綻，隊友退開。只按 Switch 是沿用上一招。
//   連攜：交棒、接棒各算一次。第四次兩個人一起斬，之後要隔一陣子才能再來。
// 不碰畫面。十三劍的空檔、主根浮起時換人照原本的做法，不走這裡。
// swing（harm.mjs）與她的下一招由外面傳進來：這裡不引用它們，才不會繞成一圈。
import { CFG } from './config.mjs';
import { awake, tanker, statsOf } from './crew.mjs';
import { bounds, push, say, set, toward, wrap } from './base.mjs';
import { floating } from './airborne.mjs';
import { say2 } from './finale.mjs';

const { sin, cos, min, max } = Math;

export const fresh = () => ({ n: 0, best: 0, cue: 0, at: -99, last: null });
// 現在可以接回來：隊友剛彈開她，圈還亮著，玩家也動得了
export const cueing = g => g.relay.cue > 0 && awake(g.player) && !floating(g.player) && !!tanker(g);

// 一段衝刺：從現在的位置，經過 by 旁邊，停在她面前。她被彈開時還會滑一小段，所以終點跟著她走
const dash = (from, f, side, by, stop, hit) => ({
  t: 0, hit, f, stop,
  from: { x: from.x, z: from.z },
  by: { x: by.x + cos(f) * side, z: by.z - sin(f) * side },
});
function along(a, d, b, dt) {
  d.t += dt;
  const k = max(0, min(1, d.t / d.hit)),
    s = k * k * (3 - 2 * k),
    u = 1 - s,
    end = { x: b.x + sin(d.f) * d.stop, z: b.z + cos(d.f) * d.stop },
    x = u * u * d.from.x + 2 * u * s * d.by.x + s * s * end.x,
    z = u * u * d.from.z + 2 * u * s * d.by.z + s * s * end.z;
  a.f = k < 0.7 && k > 0 ? toward(a, { x, z }) : toward({ x, z }, b);
  Object.assign(a, { x, z });
  bounds(a);
  return k >= 1;
}
const count = g => {
  const q = g.relay;
  q.n = g.time - q.at > CFG.relay.keep ? 1 : q.n + 1;
  q.best = max(q.best, q.n);
  q.at = g.time;
  q.cue = 0;
  g.switchT = 0;
  g.buf = null;
};

/* ---------- 交棒 ---------- */
// just：剛彈開就按，隊友那一劍更重；probe：她面對新對手先試的那一招能不能出
export function handOut(g, a, just, probe) {
  const R = CFG.relay,
    { boss: b, player: p } = g,
    f = toward(b, p),
    side = wrap(toward(b, a) - f) >= 0 ? 1 : -1, // 隊友從他現在站的那一邊過去，玩家往另一邊讓
    sec = a === g.wall ? R.out.wall : R.out.hit;
  count(g);
  g.relay.last = a.who;
  if (p.state !== 'stun' && !floating(p))
    Object.assign(p, {
      state: 'dodge', t: 0, aid: null, seek: null, save: null,
      dodge: { dir: 'back', at: g.time, way: f, slip: -side },
    });
  Object.assign(a, {
    dash: { ...dash(a, wrap(f + side * R.out.turn), side * R.out.wide, p, R.out.stop, sec), dmg: just ? R.out.just : R.out.dmg },
    dashing: true, state: 'free', knock: null, swing: sec, keen: true,
    safe: max(a.safe, sec + 0.15),
  });
  // 她要重新看清楚對手是誰，先試一劍彈得開的。已經決定好的、一定要出的招不搶
  const k = R.first[b.bar];
  if (!b.next && !b.opening && !b.then && !b.forced && probe(k)) b.next = k;
  say2(g, 'relayOut', { n: g.relay.n, who: a.who, x: p.x, z: p.z, f, side, just });
}

/* ---------- 隊友彈開她：亮圈 ---------- */
export function openCue(g, a) {
  const R = CFG.relay,
    q = g.relay;
  if (!a.tank || !q.n || q.n >= R.most || !awake(g.player)) return;
  q.cue = g.switchT = R.cue;
  say2(g, 'relayCue', { n: q.n, who: a.who, x: (a.x + g.boss.x) / 2, z: (a.z + g.boss.z) / 2, sec: R.cue });
}

/* ---------- 接棒 ---------- */
export function handIn(g, id) {
  const R = CFG.relay,
    { boss: b, player: p } = g,
    a = tanker(g),
    k = CFG.skills[id],
    first = k.hits[0][0],
    f = toward(b, a),
    side = wrap(toward(b, p) - f) >= 0 ? 1 : -1;
  count(g);
  g.lastSkill = id;
  const n = g.relay.n,
    both = n >= R.most, // 第四次：兩個人一起
    hit = max(R.in.least, min(R.in.most, first)), // 衝多久：配合那一招的起手，衝到面前剛好落下第一劍
    last = k.hits.at(-1)[0] - first + hit;
  Object.assign(a, { tank: false, tankT: 0, keen: false });
  b.target = 'player';
  b.bored = 0;
  b.queue = [];
  b.chain = 0;
  Object.assign(p, {
    state: 'skill', skill: id, t: first - hit, hitN: 0, landed: 0, busy: 0, stopped: null, aid: null, seek: null, save: null, roots: false,
    gain: R.in.heft[id] * (R.in.gain + R.in.each * (n - 2)),
    dash: dash(p, f, side * R.in.wide, a, R.in.stop, hit),
    safe: max(p.safe, hit + 0.1),
  });
  g.stats.skills[id].n++;
  // 隊友往旁邊跳開；第四次跳開之後再衝回來，和玩家最後一劍同時落下
  a.knock = { f: wrap(f - side * 0.6), left: R.in.back, v: 9 };
  if (both) {
    const d = { ...dash(a, wrap(f - side * 0.5), 0, a, R.out.stop, R.out.hit), dmg: R.both, both };
    a.dash = { ...d, t: min(0, d.hit - last) };
    a.safe = max(a.safe, last + 0.2);
    g.cooldown = R.rest;
    g.relay.n = 0;
  }
  set(b, 'stagger', max(b.state === 'stagger' ? b.dur - b.t : 0, last + (both ? R.in.long : R.in.after), R.in.open));
  say(g, 'skill', { id });
  say2(g, 'relayIn', { n, id, who: a.who, both, x: p.x, z: p.z, f, side, hit });
}

/* ---------- 每一步 ---------- */
// 玩家衝回來的途中：回傳 true 就是還沒到
export function rush(g, p, dt) {
  if (!p.dash) return false;
  if (along(p, p.dash, g.boss, dt)) p.dash = null;
  p.f = toward(p, g.boss);
  return !!p.dash;
}
// 隊友衝過去、落劍、站穩
export function stepDash(g, dt, a, swing) {
  const d = a.dash,
    b = g.boss;
  if (d.t < 0) {
    // 第四次：先退開，等玩家打到最後一劍
    d.t += dt;
    push(a, dt);
    a.f = toward(a, b);
    bounds(a);
    if (d.t >= 0) Object.assign(d, { from: { x: a.x, z: a.z }, by: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } });
    a.swing = d.hit - d.t;
    return;
  }
  if (!along(a, d, b, dt)) return;
  a.dash = null;
  a.dashing = false;
  a.swing = statsOf(a).every;
  a.cuts = (a.cuts ?? 0) + 1;
  const hit = swing(g, a, d.dmg);
  say2(g, 'relayHit', { who: a.who, x: a.x, z: a.z, f: a.f, both: !!d.both, hit, dmg: d.dmg });
}
export function stepRelay(g, dt) {
  const q = g.relay,
    b = g.boss;
  // 她急著試新對手：隊友接手之後的第一招不多等，一來一往才接得上
  if (tanker(g)?.keen && b.state === 'move') b.gap = min(b.gap, CFG.relay.eager);
  if (q.cue <= 0) return;
  if ((q.cue -= dt) > 0 && tanker(g)) return;
  // 沒接到：這一輪到這裡為止
  Object.assign(q, { cue: 0, n: 0 });
  say2(g, 'relayMiss');
}
// 有人倒下、被纏住：這一輪也停，衝到一半的人停下來
export function breakRelay(g, a) {
  Object.assign(g.relay, { cue: 0, n: 0 });
  a.dash = null;
  a.dashing = false;
}
