// 誰傷到誰：玩家與隊友的劍砍中什麼、她的血見底與換血條。倒下、花眠、醒來與勝負在 fallen.mjs。
import * as ART from './arts.mjs';
import { CFG, FINALE } from './config.mjs';
import { wrap, toward, rad, along, say, dist, rootAt, shove, set } from './base.mjs';
import { held, party, tanker } from './crew.mjs';
import { say2, crackHit, halt, pull, wound } from './finale.mjs';
import { end, wake } from './fallen.mjs';
import { follow } from './tell.mjs';
import { behind, breakOath } from '../../core/oath.mjs';
import { TOOLS } from './tools.mjs';
import { closeArt, holdAt } from './last-arts.mjs';

const { abs, max, min, sin, cos } = Math;

/* ---------- 出劍打中什麼 ---------- */
export function strength(g, a) {
  const b = g.boss,
    A = CFG.attack,
    side = abs(wrap(toward(b, a) - b.f)) > rad(A.flankAngle);
  let m = b.bar === 3 ? A.flank : A.front; // 第四階段雙翼已經散落，正面沒有東西擋
  if (side) m = A.flank;
  if (b.state === 'recover' || b.state === 'strike') m = max(m, A.recover);
  if (b.state === 'dim' || b.state === 'stagger' || (b.state === 'recover' && ['stance', 'fall'].includes(b.move)))
    m = max(m, A.open); // 批次 3：靜心收劍、墜櫻拔劍時破綻最大
  if (a.who === 'player' && tanker(g) && side) m = max(m, A.switched);
  return m;
}
export const NORMAL = CFG.attack.combo.reduce((s, c) => s + c.dmg, 0) / CFG.attack.combo.length;

// 掃散花瓣軌跡：揮劍掃劍尖前方；自己跑過去時（seek.mjs）掃腳下
export function sweep(g, a, ahead = CFG.path.ahead, wide = CFG.path.sweep) {
  const q = { x: a.x + sin(a.f) * ahead, z: a.z + cos(a.f) * ahead };
  g.path = g.path.filter(t => {
    if (along(t, q) > wide) return true;
    g.stats.swept++;
    say(g, 'sweep', { id: t.id, slot: t.slot, x: q.x, z: q.z });
    return false;
  });
}

export function swing(g, a, dmg, skill = null) {
  if (a.who === 'player') sweep(g, a);
  const b = g.boss,
    near = party(g)
      .filter(o => o !== a && held(o) && dist(a, o) <= CFG.attack.rootRange)
      .sort((p, q) => dist(a, p) - dist(a, q)),
    // 玩家砍誰由 seek.mjs 決定，站在睡著的隊友旁邊也能照常打她；AI 隊友砍身邊的樹根
    mate = a.who === 'player' ? (near.includes(a.aid) && !a.aid.sealed ? a.aid : null) : near.find(o => !o.sealed),
    shut = near.find(o => o.sealed);
  // 單挑時樹根封著，砍不斷
  if (!mate && shut && a.who === 'player' && dist(a, b) > CFG.attack.range) {
    say2(g, 'rootSealed', { x: shut.x, z: shut.z });
    return false;
  }
  if (mate) {
    mate.rootHp -= dmg;
    say(g, 'cut', { x: mate.x, z: mate.z, dmg });
    if (mate.rootHp <= 0) wake(g, mate);
    return true;
  }
  // 一擊就斷
  if (b.state === 'crack') {
    if (!crackHit(g, a)) return false;
    g.last = a.who;
    say(g, 'cut', { ...wound(b), dmg, main: true });
    end(g, 'win');
    return true;
  }
  if (b.state === 'root') {
    const q = rootAt(b);
    if (dist(a, q) <= CFG.attack.rootRange) {
      b.rootHp -= dmg;
      say(g, 'cut', { x: q.x, z: q.z, dmg, main: true });
      if (b.rootHp <= 0) {
        nextBar(g);
      }
      return true;
    }
    return false;
  }
  if (b.echo && a.who === 'player') {
    // 分身挨一下就散開
    const c = b.echo
      .filter(c => !c.dead && dist(a, c) <= CFG.attack.range && dist(a, c) < dist(a, b))
      .sort((p, q) => dist(a, p) - dist(a, q))[0];
    if (c && b.t > CFG.moves.echo.fan) {
      c.dead = true;
      say(g, 'scatter', { x: c.x, z: c.z });
      return true;
    }
  }
  if (dist(a, b) > CFG.attack.range || ART.aloft(b)) return false;
  // 批次 3：砍到靜心的劍，被彈開並反斬
  if (ART.poke(g, a)) {
    b.poked = a.who;
    say2(g, 'counter', { who: a.who, x: b.x, z: b.z });
    follow(g, 'riposte');
    a.state = 'stun';
    a.t = CFG.player.stun - 0.28;
    shove(g, a, 0.7);
    if (a.who === 'player') g.buf = null;
    return false;
  }
  if (['intro', 'pause', 'cough', 'oath', 'pull', 'claim'].includes(b.state) || b.locked) {
    say(g, 'sealed', { x: b.x, z: b.z });
    return false;
  }
  // 立誓：她換對手之前就揮出去的劍不算
  if (a.who === 'player' && g.time - a.t >= (b.turnedAt ?? 0)) {
    if (behind(b, a) && !b.bare) breakOath(g, 'back', say2);
    if (b.target !== 'player') breakOath(g, 'crowd', say2);
  }
  const m = strength(g, a),
    d = dmg * m;
  if (a.who === 'player' && m < 1) g.habit.mash++;
  // 十三劍途中、一定要出的連擊還沒出完時，血有下限。只會停在那裡，不會往上加
  const least = b.max * (b.state === 'finale' ? FINALE.floor : holdAt(g));
  b.hp = max(b.hp - d, min(b.hp, least));
  g.stats.dealt[a.who] += d;
  if (m === CFG.attack.switched) g.stats.dealt.switched += d;
  if (skill) {
    g.stats.skills[skill].hit++;
    g.stats.skills[skill].dealt += d;
  }
  say(g, 'damage', { skill, who: a.who, x: b.x, z: b.z, dmg: d, kind: m < 1 ? 'block' : m > 1 ? 'strong' : 'normal' });
  if (b.hp <= 0) seal(g);
  return true;
}

// 血條打空（boss.md §4）：鎖在 1，主根浮起，她停下 12 秒。斬斷主根才進下一條血
function seal(g) {
  const b = g.boss;
  closeArt(g);
  if (b.bar === 2) return halt(g, TOOLS);
  if (b.bar === 3) return pull(g, TOOLS); // 批次 2：最深的主根玩家斬不斷；最後一條血見底後是最後一擊
  b.queue = [];
  b.chain = 0;
  b.veil = b.echo = null;
  b.hp = 1;
  b.locked = true;
  b.rootHp = 0;
  expose(g);
}

// 主根斬斷後進下一條血；已經是最後一條就鎖血。?dev=1 的 jumpBar 也走這裡，會跳過前兩條的主根
export function nextBar(g) {
  const b = g.boss;
  closeArt(g);
  if (b.bar > 1) {
    seal(g);
    return false;
  }
  b.queue = [];
  b.chain = 0;
  b.locked = false;
  b.rootHp = b.rootT = 0;
  b.bar++;
  b.hp = b.max = CFG.boss.hp[b.bar] * (g.raid ? CFG.raid.tough : 1);
  b.dark = 0;
  b.veil = b.echo = null;
  b.next = b.bar === 1 ? 'petal' : 'shadow';
  b.then = b.bar === 2 ? 'embrace' : null;
  b.opening = b.bar === 2;
  set(b, 'pause', CFG.boss.pause[b.bar]);
  say(g, 'bar', { bar: b.bar });
  return true;
}

export function expose(g) {
  const b = g.boss;
  b.dark = 0;
  if (b.rootHp <= 0) b.rootHp = b.rootMax = CFG.root.hp[b.bar] * (g.raid ? CFG.raid.root.tough : 1);
  set(b, 'root', CFG.root.time);
  say(g, 'root');
}

// 給攻略組用的（raid.mjs）：他們的劍不會打空她的血條，也不會砍斷主根，那一下留給玩家這一隊
export const RAID = {
  wake,
  end,
  chip(g, dmg) {
    const b = g.boss,
      least = max(1, b.max * holdAt(g)),
      d = max(0, min(dmg, b.hp - least));
    b.hp -= d;
    return d;
  },
  gash(g, dmg) {
    const b = g.boss;
    b.rootHp = max(min(b.rootHp, 1), b.rootHp - dmg);
  },
};
