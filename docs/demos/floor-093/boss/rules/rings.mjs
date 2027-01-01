// 花眠之擁：插在地上的根紋，一圈一圈收網。第一圈由 strikes.mjs 收，這裡管後面幾圈。
import { awake, crew, party } from './crew.mjs';
import { CFG } from './config.mjs';
import { boost, dist, greed, say, target } from './base.mjs';
import { burden } from '../../core/oath.mjs';
import { bind, fall } from './fallen.mjs';

export function plant(g) {
  const p = target(g),
    r = { i: g.boss.rings.length, x: p.x, z: p.z, t: 0, done: false, off: false };
  g.boss.rings.push(r);
  say(g, 'ring', { x: r.x, z: r.z, i: r.i });
  return r;
}
export const ringLive = r => !r.done && !r.off; // 還在亮、還沒收網

function uproot(g) {
  const b = g.boss,
    casting = b.state === 'tele' && b.move === 'embrace';
  for (const r of b.rings)
    if (ringLive(r) && !(casting && !r.i)) {
      // 前兆還在走時，第一圈照樣會收網
      r.off = true;
      r.t = 0;
    }
}

export function burst(g, r) {
  r.done = true;
  r.t = 0;
  say(g, 'burst', { x: r.x, z: r.z, i: r.i });
}

export function stepRings(g, dt) {
  // 第一圈由 strike 收網，這裡管後面幾圈
  const b = g.boss,
    m = CFG.moves.embrace,
    first = b.rings[0];
  if (!first) return;
  for (const r of b.rings) r.t += dt;
  // 有人被纏住，剩下的圈就取消（boss.md §6）：隊友有兩人，不這樣寫會接著纏住第二個
  if (
    b.locked ||
    ['pause', 'root', 'freed', 'claim'].includes(b.state) ||
    !awake(g.player) ||
    !crew(g).some(awake) ||
    party(g).some(a => a.state === 'bound' && !a.sealed)
  )
    return uproot(g);
  b.ringT = b.rings.length === 1 && !first.done ? first.t : b.ringT + dt;
  if (!first.off && !b.ringStop && b.rings.length < m.rings && b.ringT >= m.gap * (b.rings.length === 1 ? 1 : b.rings.length))
    plant(g);
  for (const r of b.rings) {
    if (!r.i || !ringLive(r) || r.t < m.tele) continue;
    burst(g, r);
    const p = g.player,
      hit = dist(p, r) <= m.reach,
      s = g.stats.moves.embrace;
    s.n++; // 隊友會自己跑開
    if (!hit || p.safe > 0) {
      s[hit ? 'dodge' : 'avoid']++;
      if (hit) say(g, 'evade', { move: 'embrace' });
      continue;
    }
    s.hit++;
    const was = p.state,
      dmg = burden(g, m.dmg * CFG.boss.power[b.bar] * boost(g)) * greed(p);
    g.stats.caught[was] = (g.stats.caught[was] || 0) + 1;
    p.hp -= dmg;
    p.state = 'stun';
    p.t = 0;
    const info = { was, lead: null, at: g.time, who: 'player', x: p.x, z: p.z, move: 'embrace', dmg, dir: null };
    g.stats.lastHit = info;
    g.buf = null;
    say(g, 'hit', info);
    if (p.hp <= 0) fall(g, p);
    else bind(g, p);
    return uproot(g);
  }
}
