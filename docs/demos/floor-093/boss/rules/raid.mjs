// 48 人攻略組（floors/floor-093/boss.md §7 的編制；層主 2026-12-28 選「參戰版」）：玩家、亞絲娜、Corin 之外的四十五個人。
// 規則把一組當一個單位：誰在前排頂、誰衝進去、誰去割樹根。每個人站在哪裡、怎麼跑，只是畫面（fx/raid-view.mjs）。
//   盾衛三組輪替：她的大招沒有人接住時，由前排那一組頂。頂住一次就換下一組，換手的兩秒多沒有人頂。
//   斬擊兩組：她露出破綻時輪流衝進去；花影齊斬的前兆，先打散一個分身；睡著的人太多，就先去救人。
//   突刺一組：主根浮起時帶頭，和斬擊組一起砍。
//   支援一組：三個人割一個，把睡著的人救醒；沒事的時候打散地上的花瓣軌跡。
// 每睡著一個人亮一根樁（和玩家這一隊合計）。十二根全亮，剩下的人一起睡著，戰敗。她停下劍之後（第三階段末）全部醒來，退到外圈看著。
// CFG.raid.on 沒打開就沒有 g.raid，整場和三個人的時候完全一樣。勝負、扣血等工具由外面傳進來，這裡不引用它們，才不會繞成一圈。
import { CFG } from './config.mjs';
import { asleep, bounds, push, say, toward, wrap } from './base.mjs';
import { awake, party } from './crew.mjs';
import { say2 } from './finale.mjs';
import { keeps } from '../../core/oath.mjs';

const { max, min, floor, sin, cos, hypot } = Math;

/* ---------- 名單 ---------- */
export function muster() {
  const men = [],
    squads = CFG.raid.squads.map(({ id, kind, n }) => ({
      id,
      kind: Array.isArray(kind) ? 'mix' : kind,
      men: Array.from({ length: n }, (_, k) => {
        const i = men.length;
        // down：null 醒著、sleep 睡著、gone 沉進根壁。left：還有幾秒沉下去；by：哪一組來救；cut：割了幾秒（負的是還在跑過去）
        men.push({ i, squad: id, kind: Array.isArray(kind) ? kind[k] : kind, down: null, t: 0, left: 0, times: 0, by: null, cut: 0 });
        return i;
      }),
      // job：post 在自己的位置、front 前排的盾、charge 衝進去、root 砍主根、echo 打散分身、rescue 救人
      job: 'post', t: 0, rest: 0, holds: 0, hits: 0,
    }));
  const R = {
    squads, men, front: 'shield1', swap: 0, turn: 0, cool: CFG.raid.charge.cool, sweepT: CFG.raid.sweep, lit: 0, echoed: 0,
    scattered: 0,
    stats: { most: 0, slept: 0, saved: 0, gone: 0, blocks: 0, swaps: 0, charges: 0, dealt: 0 },
  };
  Object.assign(squadOf(R, 'shield1'), { job: 'front', holds: CFG.raid.shield.holds });
  return R;
}
export const squadOf = (R, id) => R.squads.find(s => s.id === id);
// 這一組還有幾個人醒著
export const fit = (R, s) => s.men.reduce((n, i) => n + (R.men[i].down ? 0 : 1), 0);
const ready = (R, s) => s.job === 'post' && s.rest <= 0 && fit(R, s) >= CFG.raid.least;
const send = (g, s, job) => {
  Object.assign(s, { job, t: 0, hits: 0 });
  say2(g, 'raidJob', { id: s.id, job });
};
const back = (s, rest) => Object.assign(s, { job: 'post', t: 0, rest });
// 全隊幾個人醒著、睡著、沉下去（給血條旁邊的格子）
export const rollcall = R => ({
  awake: R.men.filter(m => !m.down).length,
  asleep: R.men.filter(m => m.down === 'sleep').length,
  gone: R.men.filter(m => m.down === 'gone').length,
});

/* ---------- 她的大招掃過來 ---------- */
// got：她的目標怎麼應對。接得住（格擋、彈反），身後的人就沒事；接不住，由前排的盾衛頂；盾衛正在換手，就有人睡著
export function brunt(g, k, got) {
  const R = g.raid,
    q = CFG.raid.brunt[k],
    b = g.boss;
  if (!R || !q || b.bar > 2 || g.over || g.duel) return;
  if (!q.wide && (got === 'parry' || got === 'guard')) return;
  const s = squadOf(R, R.front);
  if (q.shield && s?.job === 'front' && fit(R, s) >= CFG.raid.least) {
    s.holds--;
    R.stats.blocks++;
    say2(g, 'raidBlock', { id: s.id, left: s.holds, move: k });
    if (g.rnd() < CFG.raid.shield.wear[b.bar]) drop(g, 1, s.id);
    if (s.holds <= 0) relieve(g, s);
    return;
  }
  let n = q.n;
  if (k === 'echo') {
    // 分身從四面八方來，盾擋不住。第一次最容易倒下一片（boss.md §7）
    n = min(q.n, b.echo?.filter(c => !c.dead).length ?? 0) + (R.echoed ? 0 : q.first);
    R.echoed++;
  }
  drop(g, n);
}
function relieve(g, s) {
  const R = g.raid,
    w = g.wall;
  back(s, CFG.raid.shield.rest);
  w.up = false;
  if (w.tank || w.dash) {
    Object.assign(w, { tank: false, tankT: 0, dash: null, dashing: false });
    if (g.boss.target === 'wall') g.boss.target = 'player';
  }
  R.swap = CFG.raid.shield.swap;
  R.stats.swaps++;
  say2(g, 'raidJob', { id: s.id, job: 'back' });
}
// 睡著 n 個人：同一下最多一組倒兩個。支援組站在外圈，最後才輪到。only：只從這一組裡面挑
export function drop(g, n, only = null) {
  const R = g.raid,
    hit = {};
  for (let k = 0; k < n; k++) {
    const list = R.men.filter(
      m => !m.down && (hit[m.squad] ?? 0) < 2 && (only ? m.squad === only : m.squad !== 'aid' || R.men.every(q => q.down || q.squad === 'aid')),
    );
    if (!list.length) return;
    const m = list[min(list.length - 1, floor(g.rnd() * list.length))];
    hit[m.squad] = (hit[m.squad] ?? 0) + 1;
    Object.assign(m, { down: 'sleep', t: 0, left: CFG.sleep.time, times: m.times + 1, by: null, cut: 0 });
    R.stats.slept++;
    R.lit++;
    say2(g, 'raidSleep', { i: m.i, nth: k });
  }
  R.stats.most = max(R.stats.most, asleep(g));
}
// 接手的那一組撐不住（fallen.mjs）
export function wallDown(g) {
  const s = squadOf(g.raid, g.raid.front);
  g.wall.hp = g.wall.max;
  drop(g, 2, s.id);
  relieve(g, s);
}
function rouse(g, m, saved = true) {
  const R = g.raid;
  Object.assign(m, { down: null, t: 0, by: null, cut: 0 });
  R.lit--;
  if (saved) R.stats.saved++;
  say2(g, 'raidWake', { i: m.i, saved });
}

/* ---------- 每一步 ---------- */
// A：{ wake 救醒玩家這一隊的人, end 分出勝負, chip 扣她的血, gash 砍主根 }
export function stepRaid(g, dt, A) {
  const R = g.raid,
    b = g.boss;
  if (!R || g.over) return;
  for (const s of R.squads) {
    s.t += dt;
    s.rest = max(0, s.rest - dt);
  }
  if (b.bar === 3 || b.state === 'cough' || b.released) {
    // 樹把熱收回去，睡著的人都醒了（和玩家這一隊同一個時候）。之後全隊退到外圈看著
    for (const m of R.men) if (m.down) rouse(g, m, false);
    for (const s of R.squads) if (s.job !== 'watch') send(g, s, 'watch');
    Object.assign(g.wall, { up: false, tank: false, dash: null });
    return;
  }
  for (const m of R.men) {
    if (!m.down) continue;
    m.t += dt;
    if (m.down === 'sleep' && (m.left -= dt) <= 0) {
      m.down = 'gone';
      m.t = 0;
      m.by = null;
      R.stats.gone++;
      say2(g, 'raidGone', { i: m.i });
    }
  }
  if (asleep(g) >= CFG.arena.pillars) {
    g.why = 'twelve';
    say2(g, 'raidTwelve');
    return A.end(g, 'lose');
  }
  shields(g, dt);
  hover(g, dt);
  rescue(g, dt, A);
  strikeIn(g, dt, A);
  scatter(g);
  if ((R.sweepT -= dt) <= 0) {
    R.sweepT = CFG.raid.sweep;
    const aid = squadOf(R, 'aid'),
      t = g.path[0];
    // 只掃最舊的、離她遠的那一道，不和玩家搶
    if (t && aid.job === 'post' && fit(R, aid) >= 2 && g.path.length > 3) {
      g.path.shift();
      const q = t.pts[t.pts.length >> 1];
      R.swept = g.time;
      say(g, 'sweep', { id: t.id, slot: t.slot, x: q.x, z: q.z });
    }
  }
}

// 前排：換手的時間到了，下一組補上。沒有哪一組站得滿，就一直空著
function shields(g, dt) {
  const R = g.raid,
    now = squadOf(R, R.front);
  if (now.job === 'front') {
    if (fit(R, now) < CFG.raid.least) relieve(g, now);
    return;
  }
  if ((R.swap -= dt) > 0) return;
  const list = R.squads.filter(s => s.kind === 'shield'),
    from = list.indexOf(now),
    next = [1, 2, 3].map(k => list[(from + k) % 3]).find(s => ready(R, s));
  if (!next) {
    R.swap = 0.3;
    return;
  }
  R.front = next.id;
  next.holds = CFG.raid.shield.holds;
  send(g, next, 'front');
}

// 前排那一組站在哪裡：玩家旁邊、面向她。接了手就照隊友的規則走（mates.mjs），這裡不管
function hover(g, dt) {
  const w = g.wall,
    R = g.raid,
    b = g.boss,
    p = g.player,
    C = CFG.raid.wall,
    s = squadOf(R, R.front);
  // 剛補上的那一組要先跑到位置
  w.up = s.job === 'front' && fit(R, s) >= CFG.raid.least && (s.t > 2 || g.time < 5);
  if (w.tank || w.dash) return;
  w.t += dt;
  w.safe = max(0, w.safe - dt);
  w.swing = max(0, w.swing - dt);
  w.hp = min(w.max, w.hp + C.regen * dt);
  w.state = 'free';
  push(w, dt);
  const a = toward(b, p),
    off = wrap(toward(b, w) - a),
    f = a + (off >= 0 ? 1 : -1) * C.side,
    x = b.x + sin(f) * C.hover - w.x,
    z = b.z + cos(f) * C.hover - w.z,
    d = hypot(x, z);
  if (d > 0.3) {
    const k = min(d, C.speed * dt) / d;
    w.x += x * k;
    w.z += z * k;
  }
  // 她衝過來：往外讓，不從她身上穿過去
  const r = hypot(w.x - b.x, w.z - b.z);
  if (r < 4 && r > 0.01) {
    w.x = b.x + ((w.x - b.x) / r) * min(4, r + 7 * dt);
    w.z = b.z + ((w.z - b.z) / r) * min(4, r + 7 * dt);
  }
  w.f = toward(w, b);
  bounds(w);
}

// 救人：支援組三個人割一個，一次兩個。睡著的人更多，斬擊組也停下來幫忙
function rescue(g, dt, A) {
  const R = g.raid,
    C = CFG.raid.rescue,
    beds = R.men.filter(m => m.down === 'sleep'),
    slots = s => floor(fit(R, s) / C.hands),
    helpers = [squadOf(R, 'aid')];
  if (beds.length > slots(helpers[0])) helpers.push(...R.squads.filter(s => s.kind === 'slash' && (s.job === 'rescue' || ready(R, s))));
  for (const s of helpers) {
    let free = slots(s) - beds.filter(m => m.by === s.id).length;
    // 自己那一組的人先救；快要沉下去的先救
    for (const m of beds.filter(m => !m.by).sort((p, q) => p.left - q.left)) {
      if (free-- <= 0) break;
      if (m.left < 1) continue;
      m.by = s.id;
      m.cut = -C.come;
      if (s.job !== 'rescue') send(g, s, 'rescue');
      say2(g, 'raidHelp', { i: m.i, id: s.id });
    }
  }
  for (const m of beds) {
    if (!m.by) continue;
    m.cut += dt;
    if (m.cut >= C.cut + C.again * (m.times - 1)) rouse(g, m);
  }
  for (const s of R.squads) if (s.job === 'rescue' && !beds.some(m => m.down && m.by === s.id)) back(s, 2);
  // 玩家這一隊的人：支援組也過來一起割，隊友照樣自己救。這一隊全倒了，就整組圍上去割
  const aid = squadOf(R, 'aid');
  if (fit(R, aid) < 2 || g.duel) return;
  const speed = party(g).some(awake) ? C.party : 7.8;
  for (const a of party(g)) {
    if (a.state !== 'sleep' || a.sealed || a.t < C.come) continue;
    a.rootHp -= speed * dt;
    if (a.rootHp <= 0) A.wake(g, a);
  }
}

// 她露出破綻：輪到的那一組衝進去，一人一劍就退。主根浮起時，斬擊與突刺一起砍，最後一刀留給玩家這一隊
const TURN = ['slash1', 'thrust', 'slash2'];
function strikeIn(g, dt, A) {
  const R = g.raid,
    b = g.boss,
    C = CFG.raid.charge,
    Q = CFG.raid.root,
    open = (b.state === 'dim' || b.state === 'stagger') && !b.locked;
  R.cool = max(0, R.cool - dt);
  if (open && R.cool <= 0 && !g.duel && !keeps(g, 'crowd') && b.dur - b.t > C.come + 0.25) {
    const next = [0, 1, 2].map(k => squadOf(R, TURN[(R.turn + k) % 3])).find(s => ready(R, s));
    if (next) {
      R.turn = TURN.indexOf(next.id) + 1;
      R.cool = C.cool;
      R.stats.charges++;
      send(g, next, 'charge');
    }
  }
  for (const s of R.squads) {
    if (s.job === 'charge') {
      while (s.hits < fit(R, s) && s.t >= C.come + s.hits * C.gap) {
        s.hits++;
        if (!open) continue;
        R.stats.dealt += A.chip(g, C.dmg);
        say2(g, 'raidCut', { id: s.id, n: s.hits - 1 });
      }
      if (s.t >= C.out) back(s, C.rest);
    }
    if (TURN.includes(s.id)) {
      if (b.state === 'root' && s.job === 'post' && fit(R, s) >= CFG.raid.least) send(g, s, 'root');
      if (s.job === 'root') {
        if (b.state !== 'root') back(s, 3);
        else if (s.t >= Q.come + s.hits * Q.every) {
          s.hits++;
          A.gash(g, fit(R, s) * Q.dmg);
          say2(g, 'raidGash', { id: s.id, n: s.hits - 1 });
        }
      }
    }
    if (s.job === 'echo' && s.t > 1.4) back(s, CFG.raid.echo.rest);
  }
}

// 花影齊斬的前兆：一組斬擊衝上去，打散一個分身。立誓不以眾凌寡時不動手
function scatter(g) {
  const R = g.raid,
    b = g.boss,
    C = CFG.raid.echo;
  if (b.move !== 'echo' || b.state !== 'tele' || !b.echo || b.t < C.at || R.scattered === b.teleId || keeps(g, 'crowd')) return;
  R.scattered = b.teleId;
  const s = R.squads.find(q => q.kind === 'slash' && ready(R, q)),
    p = g.player,
    list = b.echo.filter(c => !c.dead).sort((m, n) => (n.x - p.x) ** 2 + (n.z - p.z) ** 2 - (m.x - p.x) ** 2 - (m.z - p.z) ** 2);
  if (!s || list.length < 2) return;
  list[0].dead = true;
  send(g, s, 'echo');
  Object.assign(s, { x: list[0].x, z: list[0].z });
  say(g, 'scatter', { x: list[0].x, z: list[0].z });
}
