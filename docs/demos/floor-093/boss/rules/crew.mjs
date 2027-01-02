// 三人小隊的規則（層主 2026-12-23）：第二名隊友、反天使的單挑、殘影追擊、藥水與回復結晶。
// 不碰畫面。combat.mjs 在每一步呼叫這裡，A 是它傳進來的工具（避免互相 import）。和 floors/floor-093/boss.md 不同的地方見 README「三人小隊」。
//   g.player 玩家、g.ally 亞絲娜（Switch 優先找她）、g.ally2 Corin（自己找空檔出手，也比較容易倒）。
import { CFG } from './config.mjs';
import { say2 } from './finale.mjs';
const { sin, cos, atan2, hypot, min, max, abs } = Math,
  wrap = a => atan2(sin(a), cos(a)),
  dist = (a, b) => hypot(a.x - b.x, a.z - b.z),
  toward = (a, b) => atan2(b.x - a.x, b.z - a.z);

export const party = g => [g.player, g.ally, g.ally2],
  crew = g => [g.ally, g.ally2];
export const held = a => a.state === 'sleep' || a.state === 'bound',
  awake = a => !held(a) && a.state !== 'gone'; // held：要靠隊友斬斷樹根
export const statsOf = a => (a.who === 'ally2' ? CFG.mate : a.who === 'wall' ? CFG.raid.wall : CFG.ally);
// 攻略組前排的盾衛，當成第三個搭檔（raid.mjs）：站穩了、不是單挑，就接得了手
export const wallUp = g => !!g.wall?.up && !g.duel;
export const tanker = g => crew(g).find(a => a.tank && awake(a)) || (g.wall?.tank ? g.wall : null); // 正替玩家擋著的人
// 現在喊 Switch 會是誰接手。亞絲娜、Corin、盾衛輪流，剛下來的那一位先喘口氣
export const partner = g => {
  const list = [g.ally, g.ally2, g.wall],
    from = list.findIndex(a => a?.who === g.relay?.last),
    ok = a => a && (a === g.wall ? wallUp(g) : awake(a)) && dist(g.player, a) <= CFG.switch.range;
  return [1, 2, 3].map(k => list[(from + k) % 3]).find(ok) ?? null;
};
// 玩家倒下或被纏住：由醒著的隊友頂上。已經有人在擋就由他繼續，不會兩個人同時擋著
export function cover(g) {
  const a = tanker(g) || crew(g).find(awake) || (wallUp(g) ? g.wall : null);
  if (a) {
    a.tank = true;
    a.tankT = 99;
    g.boss.target = a.who;
  }
  return a;
}

/* ---------- 第二名隊友：自己找空檔衝進去砍一劍再退開 ---------- */
const canLunge = (g, a) =>
  a.who === 'ally2' &&
  g.boss.target === 'player' &&
  g.boss.bar < 3 &&
  !g.duel &&
  ['move', 'recover', 'link'].includes(g.boss.state);
export function lunge(g, a, dt) {
  if (a.lunge) return true;
  if (!canLunge(g, a)) return false;
  if ((a.lungeT -= dt) > 0) return false;
  a.lunge = true;
  return true;
}
export function lunged(g, a, A) {
  // 砍完：有時會被她反手一劍
  const C = CFG.mate;
  a.lunge = false;
  a.lungeT = C.lunge[0] + g.rnd() * (C.lunge[1] - C.lunge[0]);
  if (g.rnd() >= C.risk) return;
  a.hp -= C.hurt * CFG.boss.power[g.boss.bar];
  a.state = 'stun';
  a.t = 0;
  A.shove(g, a, 1.3);
  A.note(g, 'hit', { who: a.who, x: a.x, z: a.z, move: 'riposte', dmg: C.hurt, was: 'free', lead: null });
  if (a.hp <= 0) A.fall(g, a);
}

/* ---------- 單挑：第二、三條血各一次 ---------- */
// 她把亞絲娜拖進花眠（亮起一根樁）、把 Corin 纏住，樹根封著砍不斷。打出三次破綻或撐過時間，封就解開。玩家先倒下，Corin 會掙脫來救
const duelReady = g => {
  const b = g.boss,
    D = CFG.duel;
  return (
    !g.duel &&
    D.bars.includes(b.bar) &&
    !g.duelled.includes(b.bar) &&
    b.hp / b.max <= D.at &&
    b.state === 'move' &&
    !b.locked &&
    b.target === 'player' &&
    party(g).every(awake) &&
    g.player.state !== 'stun'
  );
};
function startDuel(g, A) {
  const b = g.boss,
    D = CFG.duel;
  g.duelled.push(b.bar);
  g.duel = { t: 0, open: 0, taken: false, was: b.state };
  for (const a of crew(g)) {
    a.tank = a.lunge = false;
  }
  b.queue = [];
  b.chain = 0;
  b.next = null;
  b.rings = [];
  A.set(b, 'claim', D.call);
  say2(g, 'duelCall', { bar: b.bar });
}
export function claim(g, A) {
  // 她舉起手的那段：時間到就收人
  const b = g.boss,
    d = g.duel;
  if (b.t < 0.9 || b.t > 1.65) A.turn(b, toward(b, g.player), 0.06);
  if (!d.taken && b.t >= CFG.duel.take) {
    d.taken = true;
    const [a, m] = crew(g);
    a.sealed = m.sealed = true;
    A.fall(g, a, true);
    Object.assign(m, { state: 'bound', t: 0, knock: null, bindT: 999, rootHp: 99, rootMax: 99, tank: false });
    say2(g, 'taken', { x: m.x, z: m.z });
    b.target = 'player';
  }
  if (b.t >= b.dur) A.rest(g);
}
export function stepDuel(g, dt, A) {
  const b = g.boss,
    d = g.duel;
  if (!d) {
    if (duelReady(g)) startDuel(g, A);
    return;
  }
  if (b.state === 'claim') return;
  if (b.locked || b.bar === 3) return endDuel(g, 'open');
  d.t += dt;
  if (['stagger', 'dim'].includes(b.state) && d.was !== b.state) {
    d.open++;
    say2(g, 'duelOpen', { n: d.open });
  }
  d.was = b.state;
  if (d.open >= CFG.duel.need) endDuel(g, 'open');
  else if (d.t >= CFG.duel.time) endDuel(g, 'time');
}
export function endDuel(g, how) {
  const [a, m] = crew(g);
  g.duel = null;
  a.sealed = m.sealed = false;
  if (a.state === 'sleep') a.sleepT = CFG.sleep.time;
  if (m.state === 'bound') Object.assign(m, { state: 'free', t: 0, safe: 2, rootHp: 0 });
  say2(g, 'duelEnd', { how });
}

/* ---------- 殘影：反天使亮著時，她每一劍後面跟一道夜色花瓣的影子，慢半拍落在同一個地方 ---------- */
export const haunted = (g, k) => {
  const b = g.boss,
    m = CFG.moves[k];
  return (
    b.bar < 3 &&
    !g.over &&
    b.target === 'player' &&
    !m.then &&
    CFG.ghost.by.includes(k) &&
    (g.raid?.lit > 0 || party(g).some(a => a.state === 'sleep' || (a.state === 'gone' && !a.dead)))
  );
};
export function haunt(g, k) {
  const b = g.boss,
    m = CFG.moves[k],
    q = {
      id: ++g.ghostN,
      k,
      x: b.goal.x, z: b.goal.z, f: b.f, t: 0, done: false,
      reach: min(5.2, m.reach ?? 3.4) + 0.3,
      dmg: m.dmg * CFG.ghost.dmg * CFG.boss.power[b.bar],
    };
  g.ghosts.push(q);
  g.stats.ghosts.n++;
  say2(g, 'ghost', { id: q.id, k });
}
// 下一道會砍到玩家的殘影：{ q, left 還有幾秒 }。站在它的扇形外面就回傳 null。手機的手勢與畫面上的紫圈都看這個
export function menace(g) {
  const q = g.ghosts?.find(q => !q.done),
    p = g.player;
  return q && awake(p) && dist(q, p) <= q.reach + 0.8 && abs(wrap(toward(q, p) - q.f)) <= CFG.ghost.half + 0.4
    ? { q, left: max(0, CFG.ghost.delay - q.t) }
    : null;
}
export function stepGhosts(g, dt, A) {
  const p = g.player,
    G = CFG.ghost;
  for (const q of g.ghosts) {
    q.t += dt;
    if (q.t < 0.3) q.f = wrap(q.f + max(-2.4 * dt, min(2.4 * dt, wrap(toward(q, p) - q.f))));
    if (q.done || q.t < G.delay) continue;
    q.done = true;
    if (!awake(p)) continue;
    const d = dist(q, p),
      off = abs(wrap(toward(q, p) - q.f)),
      s = g.stats.ghosts,
      at = { x: p.x, z: p.z, id: q.id };
    if (d > q.reach || off > G.half) {
      s.avoid++;
      say2(g, 'ghostMiss', at);
      continue;
    }
    if (p.safe > 0 || (p.state === 'dodge' && p.t >= CFG.dodge.from && p.t <= CFG.dodge.to)) {
      s.dodge++;
      say2(g, 'ghostMiss', { ...at, near: true });
      continue;
    }
    if (p.state === 'guard') {
      const parry = p.fresh && g.time - p.guardAt <= CFG.guard.parry;
      s[parry ? 'parry' : 'guard']++;
      if (!parry) p.hp = max(1, p.hp - q.dmg * 0.15);
      say2(g, 'ghostGuard', { ...at, parry });
      continue;
    }
    s.hit++;
    p.hp = max(1, p.hp - q.dmg);
    A.push(p, q, 0.7);
    say2(g, 'ghostHit', { ...at, dmg: q.dmg }); // 殘影不會打死人：最多剩 1 點血
  }
  if (g.ghosts.length && g.ghosts[0].t > G.delay + 1) g.ghosts.shift();
}

/* ---------- 藥水與回復結晶 ---------- */
// 藥水慢慢回，結晶唸完指令馬上回。使用時走得慢、不能出劍；做到一半被打斷就沒有用掉。眠櫻庭只禁轉移結晶（boss.md §3）
export const canUse = (g, k) =>
  g.items[k] > 0 && g.player.hp < g.player.max - 0.5 && (k !== 'potion' || !(g.player.brew?.left > 0));
export function startUse(g, p, k) {
  Object.assign(p, { state: 'use', t: 0, item: k, used: false });
  say2(g, 'use', { k });
}
export function stepUse(g, p) {
  const I = CFG.items[p.item];
  if (!p.used && p.t >= I.at) {
    p.used = true;
    g.items[p.item]--;
    g.stats.used[p.item]++;
    if (p.item === 'crystal') p.hp = min(p.max, p.hp + p.max * I.heal);
    else p.brew = { left: I.over, rate: (p.max * I.heal) / I.over };
    say2(g, 'used', { k: p.item, x: p.x, z: p.z });
  }
  if (p.t >= I.t) p.state = 'free';
}
export function stepBrew(g, dt) {
  const p = g.player,
    q = p.brew;
  if (!q || q.left <= 0 || !awake(p)) return;
  const h = min(dt, q.left);
  q.left -= h;
  p.hp = min(p.max, p.hp + q.rate * h);
}
