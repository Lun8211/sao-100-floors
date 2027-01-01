// 新被動「反英雄」與四招連擊（層主 2026-12-25：第四階段還是太簡單）。第二階段起就會遇到，越後面劍數越多。數值在 config.mjs，不碰畫面。
//   反英雄（第四階段）：獨自面對她越久，她越快、越痛；Switch 換人就歸零。
//   連擊分成幾「串」，每串的第一劍有亮圈。彈準第一劍，整串都彈開；舉著劍擋得住，但每一劍都扣血；沒擋就挨整串。
//   血打到 due 寫的比例時一定出一次，出完之前她的血不會再往下掉。哪一條血出哪一招寫在 CFG.due；斷想與終局之後也會當成一般招式出。
// 狀態叫 art，走到第幾秒記在 b.art.t（反英雄會讓它走得比較快），所以畫面一律讀 b.art，不讀 b.t。
import { CFG } from './config.mjs';
import { floating } from './airborne.mjs';
import { awake, crew, tanker } from './crew.mjs';
import { say2 } from './finale.mjs';
import { onward, swayArt, tally, until } from './sway.mjs';
const { sin, cos, atan2, hypot, abs, min, max, floor, PI } = Math,
  rad = d => (d * PI) / 180,
  wrap = a => atan2(sin(a), cos(a)),
  dist = (a, b) => hypot(a.x - b.x, a.z - b.z),
  toward = (a, b) => atan2(b.x - a.x, b.z - a.z),
  smooth = x => {
    x = min(1, max(0, x));
    return x * x * (3 - 2 * x);
  };

/* ---------- 反英雄 ---------- */
const H = CFG.hero,
  REST = ['cough', 'oath', 'pull', 'crack', 'shield'];
export const heroes = g => (g.boss.bar === 3 ? (g.hero?.n ?? 0) : 0);
export const heroGap = g => 1 - H.gap * heroes(g); // 招式之間的空檔
const heroRate = g => 1 + H.rate * heroes(g); // 連擊與十三劍的快慢
export function stepHero(g, dt) {
  const b = g.boss,
    q = g.hero;
  if (b.bar !== 3 || g.over) return;
  if (b.target !== 'player') {
    if (q.n) say2(g, 'heroOff');
    q.t = q.n = 0;
    return;
  }
  if (REST.includes(b.state)) return;
  q.t += dt;
  const n = min(H.most, floor(q.t / H.every));
  if (n > q.n) say2(g, 'heroUp', { n });
  q.n = n;
}

/* ---------- 什麼時候一定要出、血最多打到哪裡 ---------- */
// 同一招在不同階段各算各的。g.arts 記 1 是出了、2 是出完
export const slot = (bar, k) => bar + k;
const owed = (g, k) => !g.arts[slot(g.boss.bar, k)] && CFG.due.some(d => d.bar === g.boss.bar && d.k === k);
export const dueArt = g => {
  const b = g.boss;
  // 十三劍打完之前、單挑中、玩家睡著時都不出
  if ((b.bar === 3 && b.fin?.phase !== 'done') || g.duel || b.locked || !awake(g.player)) return null;
  return CFG.due.find(d => d.bar === b.bar && !g.arts[slot(d.bar, d.k)] && b.hp / b.max <= d.at)?.k ?? null;
};
// 該出的還沒出完：血停在這個比例
export const holdAt = g => max(0, ...CFG.due.map(d => (d.bar !== g.boss.bar || g.arts[slot(d.bar, d.k)] === 2 ? 0 : d.hold)));

/* ---------- 連擊 ---------- */
const table = {};
// 一招的每一劍：第幾秒、屬於第幾串、是不是那一串的頭尾、是不是最後一擊
export const hitsOf = k =>
  (table[k] ??= CFG.moves[k].strings.flatMap(([t, n, gap], i, all) =>
    Array.from({ length: n }, (_, j) => ({ t: t + j * gap, string: i, lead: !j, end: j === n - 1, last: i === all.length - 1 })),
  ));
const TAIL = 0.24, // 最後一劍之後，還算在出劍的時間
  DAZE = 0.18;
export const lengthOf = k => hitsOf(k).at(-1).t + TAIL;
// 櫻滅：已經被打到空中的話，最後一刀彈不開，只能擋（層主 2026-12-29）。落回地面就彈得開
const aloft = (k, p) => !!CFG.moves[k].lift && floating(p);
// 接下來幾個亮圈各還有幾秒（和 finale.mjs 的 ahead 同一種格式）。shut：這一圈彈不開
export function aheadArt(b, most = 3) {
  const q = b.art;
  if (b.state !== 'art' || !q) return [];
  return hitsOf(q.k)
    .map((h, n) => ({ n, left: until(q, h.t), lead: h.lead, last: h.last, shut: h.last && !!q.shut }))
    .filter(h => h.lead && h.n >= q.n)
    .slice(0, most);
}
// 打完連擊、還沒站穩：收招，或最後一擊被彈開的破綻
export const spent = b => ['recover', 'stagger'].includes(b.state) && !!CFG.moves[b.move]?.art;
// 這整段都可以 Switch（boss.md §5「連擊」，層主 2026-12-25）。連擊走的是十三劍的結算，不像一般招式擋住就會開換人的時機，所以在這裡開
// 寫成還剩幾成，Switch 鈕上的條才會跟著縮短
export function stepSpent(g) {
  const b = g.boss;
  if (spent(b)) g.switchT = CFG.switch.window * max(0, 1 - b.t / b.dur);
  // 接手的隊友衝到她面前的那一刻：只給畫面用，在那之前她還在收招（poses/last-arts-pose.mjs）
  if (b.relay && b.relay.at === undefined && !tanker(g)?.dashing) b.relay.at = b.t;
}

export function startArt(g, k, A) {
  const b = g.boss;
  // 一定要出的那一次只對玩家出：隊友擋著的話先換回來
  if (owed(g, k)) {
    for (const a of [g.ally, g.ally2])
      if (a.tank) {
        a.tank = false;
        a.tankT = 0;
      }
    b.target = 'player';
    b.queue = [];
    b.chain = 0;
  }
  // 出完的記號不能蓋掉：之後當一般招式再出時，血的下限會變回來（2026-12-25：打到剩一成，被擋回六成）
  g.arts[slot(b.bar, k)] ||= 1;
  b.last = b.move = k;
  b.next = b.forced = null;
  b.clean = 0;
  b.air = 0;
  b.met = false;
  b.teleAt = g.time;
  b.teleId++;
  // slow：主根還拖著她，慢一點、輕一點
  const slow = b.bar < 3 ? CFG.bound[k] : null,
    sway = swayArt(g, k);
  b.art = {
    k,
    t: 0, n: 0,
    rate: heroRate(g) * (slow?.rate ?? 1),
    dmg: slow?.dmg ?? 1,
    sway,
    flow: false, mark: null, from: { x: b.x, z: b.z }, id: b.teleId,
  };
  A.set(b, 'art', until(b.art, lengthOf(k)));
  say2(g, 'art', { k });
}

// 收掉：大字、劍痕、劍氣、拉寬的鏡頭都等這裡。她的血在連擊途中見底時，harm.mjs 的 seal 也會叫
export function closeArt(g, won = false) {
  const b = g.boss;
  if (!b.art) return;
  g.arts[slot(b.bar, b.art.k)] = 2;
  say2(g, 'artEnd', { k: b.art.k, won });
  b.art = null;
  b.air = 0;
  g.player.lift = 0;
}
function finish(g, A, parried) {
  const b = g.boss,
    m = CFG.moves[b.move];
  closeArt(g, parried);
  if (parried) {
    b.queue = [];
    b.chain = 0;
    A.set(b, 'stagger', A.opened(g, m.parried));
    return A.say(g, 'stagger', { long: true });
  }
  if (b.queue.length && b.target === 'player') return A.set(b, 'link', CFG.boss.link);
  A.set(b, 'recover', m.recover);
  b.chain = 0;
}

// 範圍招式也掃到站在裡面的隊友（層主 2026-12-25）：他們多半擋得住，被推開、掉一點血，不會因此倒下。最後一擊會讓他們站不穩
// q：這一招。人可能就倒在這一劍，那時 b.art 已經收掉了，所以由外面交進來
function sweep(g, A, h, L, q) {
  const b = g.boss,
    from = q.mark ?? b;
  for (const a of crew(g)) {
    if (!awake(a) || a.dead) continue;
    if (dist(a, from) > L.reach || (from === b && abs(wrap(toward(b, a) - b.f)) > rad(L.half))) continue;
    a.hp = max(min(a.hp, 15), a.hp - L.dmg * CFG.boss.power[b.bar] * q.dmg * 0.22);
    A.push(a, from, h.last ? min(3.2, L.knock * 0.9) : 0.22);
    if (h.last && a.state === 'free') Object.assign(a, { state: 'stun', t: 0 });
    say2(g, 'swept', { who: a.who, x: a.x, z: a.z, last: h.last });
  }
}

// 被哪一招、在做什麼的時候打倒的：結果頁的那一句要用
const downed = (g, open, move, dmg) => {
  const { x, z } = g.player;
  g.stats.lastHit = { was: open ? 'skill' : 'free', lead: null, at: g.time, who: 'player', x, z, move, dmg, dir: null };
};

// 一劍落下
function blow(g, A, h) {
  const b = g.boss,
    q = b.art,
    p = g.player,
    m = CFG.moves[q.k],
    L = h.last ? { ...m, ...m.last } : m,
    D = CFG.dodge,
    s = g.stats.moves[q.k],
    d = q.mark ? dist(p, q.mark) : dist(p, b),
    off = q.mark ? 0 : abs(wrap(toward(b, p) - b.f)),
    in_ = d <= L.reach && off <= rad(L.half),
    shut = h.last && aloft(q.k, p);
  if (h.lead) {
    q.flow = false;
    // 每一串算一次「出劍」：手機的手勢用它分辨是不是同一下
    b.teleId++;
  }
  const r = !in_
    ? 'avoid'
    : p.safe > 0 || (p.state === 'dodge' && p.t >= D.from && p.t <= D.to)
      ? 'dodge'
      : q.flow
        ? 'parry'
        : p.state === 'guard'
          ? h.lead && !shut && p.fresh && g.time - p.guardAt <= (m.parry ?? CFG.guard.parry)
            ? 'parry'
            : 'guard'
          : 'hit';
  if (h.lead && r === 'parry') q.flow = true;
  if (h.lead) {
    // 和上一圈隔幾秒。接得很密時，不必先放下劍，再按一次就能彈下一串
    if (q.sway.length && h.string && !shut) tally(g, r, q.k, g.time - q.rang);
    q.rang = g.time;
    const more = hitsOf(q.k).find(o => o.lead && o.t > h.t),
      wait = more ? until(q, more.t) : 9;
    if (wait < CFG.sway.quick) p.flow = g.time + wait + 0.05;
  }
  b.met = r === 'parry' || r === 'guard';
  say2(g, 'cut4', { k: q.k, n: q.n, r, last: h.last, lead: h.lead, x: b.x, z: b.z, f: b.f, tx: p.x, tz: p.z, air: p.air ?? 0 });
  // 越打越高（櫻滅）
  if (m.lift && !h.last && (r === 'hit' || r === 'guard' || r === 'parry'))
    p.lift = min(m.lift.top, max(0, (p.lift ?? 0) + m.lift[r]));
  const dmg = L.dmg * CFG.boss.power[b.bar] * q.dmg;
  // 每一劍各算一劍（層主 2026-12-25：結果寫「終末 4 次」，看起來像四連擊）
  if (h.last || (h.lead && r !== 'parry')) A.answer(g, p, r, q.k, dmg, L);
  else {
    s.n++;
    s[r]++;
    if (h.lead) A.read(g, r, q.k);
    // 彈開的那一串：一劍一劍把人往後推。不送 parry 事件，那會放慢半秒，把後面幾劍整個蓋過去
    if (r === 'parry') A.shove(g, p, 0.1);
    if (r === 'hit' || r === 'guard') {
      const open = r === 'hit' && p.state === 'skill',
        real = A.hurt(g, p, dmg * (r === 'guard' ? L.guard : A.greed(p)));
      if (r === 'hit') {
        g.stats.caught[p.state] = (g.stats.caught[p.state] || 0) + 1;
        // 一串打完只再硬直 DAZE 秒：下一串來之前還舉得起劍，不會一劍沒擋到就整套吃滿
        Object.assign(p, { state: 'stun', t: max(0, CFG.player.stun - DAZE) });
      }
      A.shove(g, p, L.knock * (r === 'guard' ? 1 : 0.6));
      say2(g, 'scratch', { r, x: p.x, z: p.z, dmg: real, open });
      if (p.hp <= 0) {
        downed(g, open, q.k, real);
        A.fall(g, p);
      }
    }
  }
  if (!m.solo || h.last) sweep(g, A, h, L, q);
  // 一串算一次：沒有人接住，身後的人就要挨這一串
  if (h.end) A.brunt(g, q.k, r);
  // 終末：落地之後，震波從圈的邊緣往外滾
  if (h.last && m.shock) g.wave = { ...q.mark, k: q.k, r: 0.6, from: L.reach, done: in_ ? ['player'] : [] };
  if (h.last) {
    if (m.lift) {
      p.lift = 0;
      if (r === 'hit') p.slam = true;
    }
    q.won = r === 'parry';
  }
}

// 震波滾到誰腳下，誰就要舉著劍或閃開。她收招之後還會繼續滾，所以不算在連擊裡
export function stepWave(g, dt, A) {
  const w = g.wave;
  if (!w || g.over) return;
  const { shock } = CFG.moves[w.k],
    D = CFG.dodge;
  w.r += shock.v * dt;
  for (const a of [g.player, ...crew(g)]) {
    const d = dist(a, w);
    if (w.done.includes(a.who) || d > w.r || !awake(a) || a.dead) continue;
    w.done.push(a.who);
    if (d <= w.from) continue;
    const me = a.who === 'player',
      safe = a.safe > 0 || (a.state === 'dodge' && a.t >= D.from && a.t <= D.to),
      r = safe ? 'dodge' : !me || a.state === 'guard' ? 'guard' : 'hit';
    say2(g, 'waved', { who: a.who, x: a.x, z: a.z, r });
    if (r === 'dodge') continue;
    A.push(a, w, r === 'hit' ? 2.6 : 1.1);
    if (r !== 'hit') continue;
    const open = me && a.state === 'skill',
      real = A.hurt(g, a, shock.dmg * CFG.boss.power[g.boss.bar] * A.greed(a));
    Object.assign(a, { state: 'stun', t: 0 });
    say2(g, 'scratch', { r, x: a.x, z: a.z, dmg: real, open });
    if (a.hp <= 0) {
      downed(g, open, w.k, real);
      A.fall(g, a);
    }
  }
  if (w.r >= shock.r) g.wave = null;
}

export function stepArt(g, dt, A) {
  const b = g.boss,
    q = b.art,
    p = g.player,
    m = CFG.moves[q.k],
    H = hitsOf(q.k),
    was = q.t;
  // 人倒下就收劍。不收的話，後面幾劍會把睡著的人一次次再打倒：救他要砍的樹根跟著變粗，從 50 變成 170（2026-12-25）
  if (!awake(p)) {
    // 只給畫面用：半路收劍，不接著揮完的姿勢
    b.cut = b.teleId;
    return finish(g, A, false);
  }
  q.t = onward(q, dt);
  q.shut = aloft(q.k, p);
  const t = q.t,
    next = H[q.n],
    // 最後一擊前的劇本：櫻滅收劍入鞘、踏地、追上空中的人；終末飛上天再墜落
    act = m.stomp !== undefined && t >= m.stomp - 0.55 ? 'iai' : m.rise !== undefined && t >= m.rise ? 'sky' : '';
  if (!act) {
    A.turn(b, toward(b, p), 11 * dt);
    const d = dist(b, p),
      go = t < H[0].t - 0.3 ? 1.6 : m.slide;
    if (d > m.near) {
      const s = min(d - m.near, go * dt);
      b.x += sin(b.f) * s;
      b.z += cos(b.f) * s;
    }
  } else if (act === 'iai') {
    const hit = H.at(-1).t,
      jump = hit - 0.36,
      up = p.air ?? 0;
    A.turn(b, toward(b, p), 9 * dt);
    if (was < m.stomp && t >= m.stomp) say2(g, 'stomp', { x: b.x, z: b.z, f: b.f, air: up });
    if (t < jump) q.from = { x: b.x, z: b.z };
    else {
      // 蹬地：斜著衝上去，刀光落下時正好在他面前。從哪一側衝過來在起跳時就決定：
      // 每格重算的話，人剛好閃過她起跳的位置，她會從這一側一格跳到另一側（2026-12-26 亂打 4,000 場碰到 3 次）
      q.side ??= dist(p, q.from) > 0.3 ? toward(p, q.from) : wrap(b.f + PI);
      const k = smooth((t - jump) / (hit - jump)),
        f = q.side,
        x = p.x + sin(f) * 1.7,
        z = p.z + cos(f) * 1.7;
      if (t < hit) {
        b.x = q.from.x + (x - q.from.x) * k;
        b.z = q.from.z + (z - q.from.z) * k;
        b.air = max(0, up - 0.1) * k;
      } else b.air = max(0, b.air - (3 + 9 * (t - hit)) * dt);
    }
  } else {
    const hit = H.at(-1).t,
      fall = hit - m.drop;
    q.mark ??= { x: p.x, z: p.z };
    if (was < m.rise) {
      q.from = { x: b.x, z: b.z };
      say2(g, 'soar', { x: b.x, z: b.z });
    }
    // 落點跟著人走，鎖定之後才跑得掉
    if (t < m.lock) {
      const d = dist(q.mark, p),
        s = min(d, m.chase * dt),
        f = toward(q.mark, p);
      q.mark.x += sin(f) * s;
      q.mark.z += cos(f) * s;
    } else if (was < m.lock) say2(g, 'locked', { ...q.mark });
    q.way ??= toward(q.mark, b);
    const { far } = m,
      up = { x: q.mark.x + sin(q.way) * far, z: q.mark.z + cos(q.way) * far },
      down = { x: q.mark.x + sin(q.way) * 1.15, z: q.mark.z + cos(q.way) * 1.15 };
    if (t < fall) {
      const k = smooth((t - m.rise) / 0.5),
        s = smooth((t - m.rise - 0.35) / 0.7);
      b.air = m.high * k;
      b.x = q.from.x + (up.x - q.from.x) * s;
      b.z = q.from.z + (up.z - q.from.z) * s;
    } else {
      if (was < fall) say2(g, 'plunge', { ...q.mark });
      const k = min(1, (t - fall) / m.drop) ** 1.7;
      b.air = m.high * (1 - k);
      b.x = up.x + (down.x - up.x) * k;
      b.z = up.z + (down.z - up.z) * k;
    }
    b.f = toward(b, q.mark);
  }
  A.bounds(b);
  while (next && q.n < H.length && t >= H[q.n].t) {
    blow(g, A, H[q.n]);
    q.n++;
    if (g.over || !awake(p)) return;
  }
  if (t >= lengthOf(q.k)) finish(g, A, q.won);
}

/* ---------- 玩家被打離地面 ---------- */
export function stepAir(g, dt) {
  const p = g.player,
    to = p.lift ?? 0;
  if (!to && !p.air) return;
  if ((p.air ?? 0) < to) {
    p.air = (p.air ?? 0) + (to - (p.air ?? 0)) * (1 - Math.exp(-9 * dt));
    p.vy = 0;
    return;
  }
  p.vy = (p.vy ?? 0) + (p.slam ? 46 : 17) * dt;
  p.air = max(to, p.air - p.vy * dt);
  if (p.air > 0.001 || to) return;
  if (p.vy > 2) say2(g, 'landed', { x: p.x, z: p.z, hard: !!p.slam });
  Object.assign(p, { air: 0, vy: 0, slam: false, safe: max(p.safe, 0.45) });
}
