// 第四階段「歸誓」的規則（boss.md §6）：停劍 → 斬斷主根 → 花落之日（十三劍）→ 對劍與失控的主根 → 最後一擊。
// 不碰畫面。combat.mjs 在每一步與出劍時呼叫這裡，A 是它傳進來的工具（避免互相 import）。
// 戰鬥中會死人：反天使已經失效，血歸零就是倒下，不會被樹根救走。
import { CFG, FINALE as F } from './config.mjs';
import { swayBeats } from './sway.mjs';
const { sin, cos, atan2, hypot, abs, min, max, PI } = Math,
  dist = (a, b) => hypot(a.x - b.x, a.z - b.z),
  toward = (a, b) => atan2(b.x - a.x, b.z - a.z),
  smooth = x => {
    x = min(1, max(0, x));
    return x * x * (3 - 2 * x);
  };
export const SCENES = ['cough', 'oath', 'finale', 'shield', 'pull', 'crack']; // 這些狀態由本檔推進
export const say2 = (g, type, o = {}) => (g.extra ??= []).push({ type, ...o }); // 新事件另外排隊：正式 Demo 的畫面會清空 g.events，不認得的就丟掉

/* ---------- 第三階段末：她停下劍 ---------- */
export function halt(g, A) {
  const b = g.boss;
  Object.assign(b, { queue: [], chain: 0, veil: null, echo: null, hp: 1, locked: true, dark: 0, next: null, then: null });
  A.set(b, 'cough', F.cough);
  say2(g, 'cough');
  g.duel = null;
  g.ghosts = [];
  for (const a of [g.player, g.ally, g.ally2]) a.sealed = false;
  for (const a of [g.player, g.ally, g.ally2])
    // 樹把熱收回去，睡著的人開始醒來
    if (['sleep', 'bound'].includes(a.state)) {
      Object.assign(a, { state: 'free', t: 0, hp: max(a.hp, CFG.sleep.wakeHp), safe: 2 });
      say2(g, 'roused', { who: a.who });
    }
  for (const a of [g.ally, g.ally2]) {
    if (a.state === 'gone') Object.assign(a, { state: 'free', t: 0, hp: CFG.sleep.wakeHp, safe: 2 });
    a.tank = a.lunge = false;
  }
  g.boss.target = 'player';
}
// 斬斷主根之後她化成花瓣，在庭院中央重新聚起來再行禮（層主 2026-12-23：跑回中央看起來像橫著奔跑）。位置在看不見她的時候換，所以不用跑。
// 有人站在中央，就在那個人面前現身，不會疊在一起
function oath(g, A) {
  const b = g.boss;
  b.from = { x: b.x, z: b.z };
  b.to = null;
  b.gone = b.moved = b.whole = false;
  A.set(b, 'oath', F.oath);
  say2(g, 'oath');
}
const centre = p => {
  const d = hypot(p.x, p.z),
    f = d > 0.1 ? atan2(-p.x, -p.z) : PI,
    k = max(0, F.reform.room - d);
  return { x: sin(f) * k, z: cos(f) * k };
};
function reform(g, h, A) {
  const b = g.boss,
    p = g.player,
    R = F.reform;
  if (!b.to && b.t >= R.cover) b.to = centre(p);
  if (!b.gone && b.t >= R.gone) {
    b.gone = true;
    say2(g, 'bloomAway', { x: b.x, z: b.z });
  }
  if (!b.moved && b.t >= R.move) {
    b.moved = true;
    b.x = b.to.x;
    b.z = b.to.z;
    b.f = toward(b, p);
  }
  if (b.moved && !b.whole && b.t >= R.back) {
    b.whole = true;
    say2(g, 'bloomBack', { x: b.x, z: b.z });
  }
  if (b.to)
    // 隊友讓出位置
    for (const a of [g.ally, g.ally2]) {
      const d = dist(a, b.to);
      if (a.state !== 'gone' && d < 1.9) {
        const f = d > 0.05 ? toward(b.to, a) : 0;
        a.x += sin(f) * 2.4 * h;
        a.z += cos(f) * 2.4 * h;
      }
    }
  if (dist(b, p) > 0.5 && (b.t < R.cover || b.moved)) A.turn(b, toward(b, p), 4 * h);
}
export const away = b => b.state === 'oath' && b.t >= F.reform.gone && b.t < F.reform.back; // 這段時間看不見她
/* ---------- 花落之日 ---------- */
export const pace = g => F.every[0] - (F.every[0] - F.every[1]) * min(1, g.path.length / F.full);
function finale(g, A) {
  const b = g.boss;
  Object.assign(b, { bar: 3, hp: CFG.boss.hp[3], max: CFG.boss.hp[3], locked: false, move: 'finale' });
  g.ally.t = 0;
  b.fin = { phase: 'still', n: 0, t: 0, dur: F.still, every: pace(g), base: pace(g), tries: 0, from: null, to: null };
  deal(g, 0);
  A.set(b, 'finale', 99);
  b.fin.id = ++b.teleId;
  say2(g, 'finale', { every: b.fin.every });
}
const phase = (g, p, dur) => {
  const f = g.boss.fin;
  f.phase = p;
  f.t = 0;
  f.dur = dur;
};
// 反英雄的層數（last-arts.mjs）會讓十三劍快一點，每一組開始時才換，同一組的亮圈才對得上
const quick = g => (g.boss.fin.every = g.boss.fin.base / (1 + CFG.hero.rate * (g.hero?.n ?? 0)));
// 第 n 劍（1～12）和上一劍隔幾秒。三組的拍子各不相同（config.mjs 的 beats），每組第四劍是重劍。
// own：這一次的拍子，她認真起來之後每一組會換順序（sway.mjs）
export const heavy13 = n => n % 4 === 0;
export const beat13 = (every, n, own = F.beats) => max(F.least, every * own[Math.floor((n - 1) / 4)][(n - 1) % 4]);
const beatOf = (f, n) => beat13(f.every, n, f.beats);
// 換位之前就決定下一組的拍子：亮圈從這時就開始畫。打過的那幾組留著，這一場真的用了哪些拍子就看 fin.beats
const deal = (g, i) => {
  const f = g.boss.fin;
  f.beats = (f.beats ?? F.beats).map((own, j) => (j === i ? swayBeats(g, i) : own));
};
// 接下來幾劍各還有幾秒落下，最多列到這一組的重劍。間隔短的時候，亮圈照這份先畫出來，每一劍才都有足夠的前兆
export function ahead(b, most = 3) {
  const f = b.fin,
    out = [];
  if (b.state !== 'finale' || !f) return out;
  if (f.phase === 'raise') return [{ n: 13, left: f.dur - f.t }];
  if (f.phase !== 'swords' && !(f.phase === 'gap' && f.n < 12)) return out;
  let n = f.n + 1,
    left = f.dur - f.t + (f.phase === 'gap' ? beatOf(f, n) : 0);
  for (;;) {
    out.push({ n, left });
    if (out.length >= most || heavy13(n)) return out;
    n++;
    left += beatOf(f, n);
  }
}
// 下一劍從哪裡來：沿著目標周圍換邊，永遠在正面。只記角度，位置每一步照目標「現在」站的地方算，所以跑再遠她也不用停下來追
function aim(g, side) {
  const b = g.boss,
    f = b.fin,
    p = g[b.target];
  f.from = { x: b.x, z: b.z };
  f.who = b.target;
  f.ang = toward(p, b) + side * 0.5;
  f.side = side;
  f.id = ++b.teleId;
  b.teleAt = g.time;
}
function sword(g, A) {
  // 一劍落下
  const b = g.boss,
    f = b.fin,
    a = g[b.target],
    n = f.n + 1,
    k = heavy13(n) ? 'finale4' : 'finale',
    M = CFG.moves[k],
    me = a.who === 'player',
    d = dist(a, b);
  f.n = n;
  const r = !me
    ? 'guard'
    : d > M.reach
      ? 'avoid'
      : a.safe > 0 || (a.state === 'dodge' && a.t >= CFG.dodge.from && a.t <= CFG.dodge.to)
        ? 'dodge'
        : a.state === 'guard'
          ? a.fresh && g.time - a.guardAt <= CFG.guard.parry
            ? 'parry'
            : 'guard'
          : 'hit';
  // 下一劍來得快：不必先放下劍，再按一次就能彈下一劍（和她的連斬同一條規則）
  if (me && !heavy13(n)) a.flow = g.time + beatOf(f, n + 1) + 0.05;
  // 這一劍被擋下了：只給畫面用，劍會彈開（poses/thirteen.mjs）
  f.met = r === 'guard' || r === 'parry';
  say2(g, 'sword', { n, x: b.x, z: b.z, f: b.f, r, heavy: heavy13(n), tx: a.x, tz: a.z });
  if (!me) {
    a.hp = max(10, a.hp - 5);
    return say2(g, 'allyGuard', { x: a.x, z: a.z });
  }
  A.answer(g, a, r, k, M.dmg * CFG.boss.power[3]);
}
function next(g) {
  // 四劍一組，之後換位；十二劍之後舉起第十三劍
  const b = g.boss,
    f = b.fin,
    p = g[b.target];
  if (f.n % 4) {
    aim(g, f.n % 2 ? 1 : -1);
    return phase(g, 'swords', beatOf(f, f.n + 1));
  }
  if (f.n < 12) deal(g, f.n / 4);
  phase(g, 'gap', F.gap[f.n / 4 - 1]);
  f.who = b.target;
  f.ang = toward(p, b);
  f.r = dist(p, b);
  f.way = f.n === 4 ? 1 : -1;
  say2(g, 'gap', { n: f.n });
}
function raise(g) {
  const b = g.boss;
  for (const a of [g.ally, g.ally2])
    if (a.tank) {
      a.tank = false;
      a.tankT = 0;
    }
  b.target = 'player';
  const f = b.fin;
  aim(g, 0);
  phase(g, 'raise', F.raise);
  say2(g, 'raise', { again: f.tries > 0 });
}
function thirteenth(g, A) {
  const b = g.boss,
    f = b.fin,
    p = g.player;
  f.tries++;
  // 「不退」：獨自面對她，擊退加倍
  if (p.state === 'guard' && dist(p, b) <= F.reach) {
    g.heir = 'player';
    f.n = 13;
    A.shove(g, p, CFG.guard.knock * CFG.guard.lone);
    phase(g, 'caught', F.caught);
    return say2(g, 'caught', { x: p.x, z: p.z });
  }
  say2(g, 'unanswered', { last: f.tries > 1 });
  phase(g, 'sheathe', F.sheathe);
}
// 換了對手（Switch、隊友打完換回來）時，她不能一格就跳到新對手身邊（層主 2026-12-24 回報：彈反後 Switch，她突然瞬移到很遠）。
// 換位途中換人：圓心換成新對手，角度從她現在站的地方接過去，再用跑的過去。
// 出劍途中換人（只剩隊友倒下這種情形）：這一劍照原本瞄準的地方落下，下一劍才追新的對手
function foe(g, w) {
  const b = g.boss,
    f = b.fin,
    now = g[b.target];
  if (f.who !== b.target) {
    if (f.phase !== 'gap') return f.spot ?? now;
    f.who = b.target;
    f.ang = toward(now, b) - w;
  }
  f.spot = { x: now.x, z: now.z };
  return now;
}
function stepFinale(g, h, A) {
  const b = g.boss,
    f = b.fin,
    ox = b.x,
    oz = b.z;
  f.t += h;
  // 換位時已經繞了多少
  const w = f.phase === 'gap' && f.n < 12 ? smooth(f.t / f.dur) * F.round[0] * f.way : 0,
    p = foe(g, w);
  if (f.phase === 'swords' || f.phase === 'raise') {
    const n = f.phase === 'raise' ? 13 : f.n + 1,
      R = F.nears[n - 1],
      k = smooth((f.t - 0.04) / max(0.2, f.dur - F.chase - 0.04)),
      arc = sin(k * PI) * 0.7 * (f.side || 0);
    if (f.t < f.dur - F.chase) {
      // 邊走邊蓄力：一路跟著目標，落下前才定下來
      const q = { x: p.x + sin(f.ang) * R, z: p.z + cos(f.ang) * R };
      b.x = f.from.x + (q.x - f.from.x) * k + cos(b.f) * arc;
      b.z = f.from.z + (q.z - f.from.z) * k - sin(b.f) * arc;
      A.bounds(b);
    }
    if (f.t < f.dur - 0.16) A.turn(b, toward(b, p), 14 * h);
    const d = dist(b, p);
    // 最後一步往前踏
    if (f.t > f.dur - 0.16 && d > R && f.phase === 'swords') {
      const s = min(d - R, F.step * h);
      b.x += sin(b.f) * s;
      b.z += cos(b.f) * s;
      A.bounds(b);
    }
    b.air = n === 11 ? 1.25 * max(0, sin(PI * min(1, max(0, (f.t - f.dur + 0.62) / 0.6)))) : 0; // 舉肘落鎚：躍起再砸下
  } else if (f.phase === 'gap' && f.n < 12) {
    // 換位：面向目標繞到另一側，不停下來等
    const r = f.r + (F.round[1] - f.r) * smooth(f.t / f.dur / 0.55),
      dx = p.x + sin(f.ang + w) * r - b.x,
      dz = p.z + cos(f.ang + w) * r - b.z,
      d = hypot(dx, dz),
      s = min(1, (F.dash * h) / max(d, 1e-6));
    b.air = 0;
    b.x += dx * s;
    b.z += dz * s;
    A.bounds(b);
    A.turn(b, toward(b, p), 16 * h);
  } else {
    // 十二劍之後：退半步，停下來
    if (f.phase === 'gap') {
      const d = dist(b, p);
      if (d < 3.5) {
        const s = min(3.5 - d, 2.4 * h);
        b.x -= sin(b.f) * s;
        b.z -= cos(b.f) * s;
        A.bounds(b);
      }
    }
    b.air = 0;
    A.turn(b, toward(b, p), 6 * h);
  }
  const k = 1 - Math.exp(-18 * h);
  f.vx = (f.vx || 0) + ((b.x - ox) / h - (f.vx || 0)) * k;
  f.vz = (f.vz || 0) + ((b.z - oz) / h - (f.vz || 0)) * k; // 她現在走多快、往哪裡：腳步與身體前傾照這個（boss/poses/thirteen.mjs）
  if (f.t < f.dur) return;
  switch (f.phase) {
    case 'still':
      aim(g, 1);
      phase(g, 'swords', beatOf(f, 1) + 0.3);
      say2(g, 'go');
      break; // 第一劍多給一點準備時間
    case 'swords':
      sword(g, A);
      if (!g.over) next(g);
      break;
    case 'gap':
      if (f.n >= 12) raise(g);
      else {
        quick(g);
        aim(g, 1);
        phase(g, 'swords', beatOf(f, f.n + 1));
      }
      break;
    case 'raise':
      thirteenth(g, A);
      break;
    case 'sheathe':
      if (f.tries < 2) raise(g);
      else duel(g, A);
      break;
    case 'caught':
      duel(g, A);
      break;
  }
}
/* ---------- 對劍 ---------- */
function duel(g, A) {
  const b = g.boss;
  g.pathLeft = g.path.length;
  g.path = [];
  b.fin.phase = 'done'; // 軌跡已經走完：之後不再替她加速
  for (const a of [g.player, g.ally, g.ally2]) if (a && !a.dead && a.hp > 0) a.hp = min(a.max, a.hp + a.max * F.breath);
  b.move = null;
  b.next = null;
  g.wildT = 3;
  g.wild = [];
  say2(g, 'duel');
  A.rest(g);
}
// 失控的主根：石板隆起幾秒後破土，誰站在上面都會被打中。她替玩家擋一次
// 她出連擊時主根不來湊熱鬧，還沒破土的也沉回去。她一收招（after 秒後）石板就亮，留的時間夠打完最長的一招再離開
// （層主 2026-12-26：原本收招 1.4 秒後才亮、再 1 秒破土，正好在她的破綻中間，劍技還沒收完，看到也躲不掉）
const SINK = 2.5; // 沉回去比隆起快幾倍
export function stepWild(g, h, A) {
  const b = g.boss,
    W = F.wild,
    m = CFG.moves.wild,
    p = g.player;
  if (b.bar !== 3 || !b.fin || b.fin.phase !== 'done' || ['pull', 'crack'].includes(b.state)) {
    if (g.wild?.length) g.wild = g.wild.filter(w => (w.t += h) < m.tele + 0.6 && w.done);
    return;
  }
  if (b.state === 'art') {
    for (const w of g.wild)
      if (!w.done && !w.sunk) {
        w.sunk = true;
        g.wildT = 0;
      }
    g.wildT = max(g.wildT, W.after);
  }
  if ((g.wildT -= h) <= 0) {
    g.wildT = W.every[0] + g.rnd() * (W.every[1] - W.every[0]);
    const batch = { hit: false };
    for (let i = 0; i < W.n; i++) {
      const a = g.rnd() * PI * 2,
        r = i ? 2.6 + g.rnd() * W.spread : 0;
      g.wild.push({ x: p.x + sin(a) * r, z: p.z + cos(a) * r, t: 0, done: false, batch, last: i === W.n - 1 });
    }
    say2(g, 'wild', { list: g.wild.slice(-W.n) });
  }
  for (const w of g.wild) {
    w.t += w.sunk ? -SINK * h : h;
    if (w.sunk || w.done || w.t < m.tele) continue;
    w.done = true;
    const hit = dist(p, w) <= m.reach && p.safe <= 0 && !(p.state === 'dodge' && p.t >= CFG.dodge.from && p.t <= CFG.dodge.to);
    if (hit) w.batch.hit = true;
    // 第一次把背留給玩家。露出大破綻時也會來擋（層主 2026-12-26）：石板多半在那時破土，只在走動、收招時擋的話，十場只看得到一兩場
    if (hit && !g.shielded && ['move', 'recover', 'link', 'stagger'].includes(b.state)) {
      g.shielded = true;
      const f = p.f;
      b.x = p.x + sin(f) * 1.35;
      b.z = p.z + cos(f) * 1.35;
      b.f = f;
      b.queue = [];
      b.chain = 0;
      A.set(b, 'shield', F.shield);
      p.safe = max(p.safe, 0.8);
      say2(g, 'shield', { x: b.x, z: b.z });
      continue;
    }
    say2(g, 'erupt', { x: w.x, z: w.z });
    if (hit) {
      A.answer(g, p, 'hit', 'wild', m.dmg);
      if (g.why === 'dead') g.why = 'root';
    }
    // 一次隆起三塊，全部躲開算一次閃開
    if (w.last && !w.batch.hit) {
      const s = g.stats.moves.wild;
      s.n++;
      s.avoid++;
    }
  }
  g.wild = g.wild.filter(w => w.t > 0 && w.t < m.tele + 0.7);
}
/* ---------- 最後一擊 ---------- */
// 她留在原地跪下，背對著樹；主根從樹那邊貼著地伸過來，撞進背甲，被她用全身壓住。裂口就在她背後那截根上，和前三條血斬主根的位置相同
// （層主 2026-12-24：以前她會被拖回樹幹前，玩家得跟著跑三十幾公尺，改成不要跑過去）
const T = F.trunk,
  fromTree = b => atan2(b.x - T.x, b.z - T.z);
export function pull(g, A) {
  const b = g.boss;
  Object.assign(b, { hp: 1, queue: [], chain: 0, dark: 0, target: 'player', art: null, air: 0 });
  g.ally.tank = g.ally2.tank = false;
  for (const a of [g.player, g.ally, g.ally2]) a.safe = 99;
  A.set(b, 'pull', F.pull);
  say2(g, 'pull');
}
// 裂口：她背後那截主根。隊友不搶：這一劍要由玩家落下
export const wound = b => ({ x: b.x - sin(b.f) * CFG.root.back, z: b.z - cos(b.f) * CFG.root.back });
export const crackHit = (g, a) =>
  a.who === 'player' && g.boss.state === 'crack' && dist(a, wound(g.boss)) <= CFG.attack.rootRange;
// 主根要經過的地方讓出來：站在她和樹之間那條線上的人，往旁邊退開
function lane(g, h) {
  const b = g.boss,
    d = hypot(T.x - b.x, T.z - b.z) || 1,
    ux = (T.x - b.x) / d,
    uz = (T.z - b.z) / d;
  for (const a of [g.player, g.ally, g.ally2]) {
    if (a.dead || a.state === 'gone') continue;
    const along = (a.x - b.x) * ux + (a.z - b.z) * uz,
      side = (a.x - b.x) * uz - (a.z - b.z) * ux,
      short = F.lane - abs(side);
    if (along < -0.3 || short <= 0) continue;
    const s = min(short, 3.4 * h) * (side < 0 ? -1 : 1);
    a.x += uz * s;
    a.z -= ux * s;
  }
}

export function stepScene(g, h, A) {
  const b = g.boss,
    p = g.player;
  switch (b.state) {
    case 'cough':
      A.turn(b, toward(b, p), 2 * h);
      if (b.t >= b.dur) oath(g, A);
      break;
    case 'oath': {
      reform(g, h, A);
      if (b.t >= b.dur) {
        for (const a of [g.player, g.ally, g.ally2]) if (a.state !== 'gone') a.hp = a.max;
        finale(g, A);
      }
      break;
    }
    case 'finale':
      stepFinale(g, h, A);
      break;
    case 'shield':
      if (b.t >= b.dur) A.rest(g);
      break;
    case 'pull':
      A.turn(b, fromTree(b), 8 * h);
      lane(g, h);
      if (b.t >= b.dur) {
        b.f = fromTree(b);
        A.set(b, 'crack', F.crack);
        say2(g, 'crack');
      }
      break;
    case 'crack':
      if (b.t >= b.dur) {
        g.why = 'crack';
        A.end(g, 'lose');
      }
      break;
  }
}
