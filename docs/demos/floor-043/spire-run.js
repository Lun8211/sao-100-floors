// 三座配重過橋怎麼動：踩板、倒數、橫桿、齊踩和鐵閘，還有石像鬼的飛行。不碰畫面，Node 可以直接測。
import { NOOK, PLATE, WIDE, barAt, beat, bridgeOf, bridges, hold, indoors, inward, lash, plateAt, spireAt, state, swept, sync } from './spire-plan.js';

const { sin, cos, abs, hypot, min, max, atan2, PI } = Math;

// tools 由 duel.js 提供：at 是玩家，suffer 結算玩家挨打，stumble、fell 是怪物的下場。
export function createSpire({ at, hero, foes, tell, suffer, stumble, fell, lookAt, headingTo, begin, roll }) {
  const works = bridges.map((b) => ({ id: b.id, plan: b, t: -1, head: 1, hit: new Set(), ticks: 0 }));
  // 第三座橋：閘還會開多久、倒數走到哪裡、誰站在另一塊踏板上。
  const gate = { left: 0, forever: false, count: null, chest: 0, prized: false, winding: 0 };
  let level = 0;
  const near = (y) => abs(level - y) < 2.5;

  // 踩到踏板，配重就往下掉。走完八秒才會復位。
  function trip(w, head) {
    Object.assign(w, { t: 0, head, ticks: 0 });
    w.hit.clear();
    tell('weigh', { id: w.id, head });
  }
  function lashFoe(w, bar, q, x) {
    if (w.hit.has(q.id + bar.low)) return;
    const [u, v] = inward(q),
      upper = bar.low > 2;
    if (abs(u - x) > 0.9 + q.plan.body || !swept(v)) return;
    const flying = q.kind === 'gargoyle',
      low = flying ? q.height ?? 0 : 0;
    // 上桿掃得到剛撲下來的石像鬼，下桿掃地上的。
    if (flying && (upper ? q.state !== 'attack' && low > 3.4 : low > 1.3)) return;
    if (!flying && upper) return;
    w.hit.add(q.id + bar.low);
    const amount = Math.round(q.max * lash[q.kind]);
    q.hp = max(0, q.hp - amount);
    q.seen = true;
    tell('hit', { id: q.id, amount, share: q.hp / q.max, skill: null, last: true, open: false, ping: false, heavy: true, oiled: false, dull: false, shut: false });
    const way = w.head * bar.way;
    Object.assign(q, spireAt(u + way * 1.2, v, q.y));
    if (!q.hp) return fell(q);
    if (q.plan.shield && !q.bare) {
      q.bare = true;
      tell('unshield', { id: q.id, x: q.x, z: q.z });
    }
    if (flying && upper && !q.clipped) {
      q.clipped = true;
      tell('clipped', { id: q.id });
      return stumble(q, lash.fall, 'swept');
    }
    stumble(q, lash.hold, 'swept');
  }
  function stepBridge(w, dt) {
    const { plan: b } = w,
      [u, v] = inward(at),
      here = near(b.y) && indoors(at) && abs(u) < 36;
    if (w.t < 0) {
      if (!here || hero.dead || abs(v) > NOOK) return;
      for (const p of plateAt(b)) if (abs(u - p) < PLATE && abs(v) < WIDE + 0.2) return trip(w, Math.sign(p));
      return;
    }
    const before = w.t;
    w.t += dt;
    // 對面的護欄嗒、嗒兩聲。
    for (const [i, s] of [0.7, 1.4].entries()) if (before < s && w.t >= s) tell('rattle', { id: w.id, n: i });
    // 有人躲進壁龕，石像鬼就撲過來。
    if (before < 1.4 && w.t >= 1.4 && here) {
      const q = foes.filter((o) => o.deck === b.id && o.kind === 'gargoyle' && o.state === 'chase' && !o.clipped).sort((m, n) => hypot(m.x - at.x, m.z - at.z) - hypot(n.x - at.x, n.z - at.z))[0];
      if (q) q.dare = true;
    }
    for (const bar of b.bars) {
      if (before < bar.from && w.t >= bar.from) tell('sweep', { id: w.id, low: bar.low, time: bar.to - bar.from });
      const x = barAt(b, bar, w.t, w.head),
        old = barAt(b, bar, max(bar.from, before), w.head);
      if (x === null || old === null) continue;
      // 這一格掃過的一段，兩頭各留一點桿子的粗細。
      if (here && bar.low < 2 && !w.hit.has('hero') && swept(v) && u > min(x, old) - 0.42 && u < max(x, old) + 0.42) {
        const r = suffer({ id: 'bar', level: hero.level, x: at.x - cos(0) * w.head, z: at.z, ...spireAt(u - w.head * bar.way, v) }, { dmg: lash.hero, crush: true, fling: true, just: -1, big: true });
        if (r) w.hit.add('hero');
        if (r === 'evade') tell('slipped', { id: w.id });
      }
      for (const q of foes) if (q.deck === b.id && !['dead', 'pop'].includes(q.state)) lashFoe(w, bar, q, x);
    }
    if (before < beat.sweep && w.t >= beat.sweep) tell('lull3', { id: w.id, time: beat.reset - beat.sweep });
    if (w.t < beat.reset) return;
    w.t = -1;
    tell('reset3', { id: w.id });
  }
  function lift(time) {
    state.gate = true;
    gate.left = time;
    if (time === Infinity) gate.forever = true;
    tell('grille', { open: true, time });
  }
  function stepGate(dt) {
    if (gate.chest > 0 && (gate.chest = max(0, gate.chest - dt)) === 0 && !gate.prized) tell('hoist');
    if (gate.count) {
      const c = gate.count,
        before = c.t;
      c.t += dt;
      for (const n of sync.count) if (before < (n - 1) * sync.beat && c.t >= (n - 1) * sync.beat) tell('count', { n: 4 - n });
      const mark = sync.count.length * sync.beat;
      if (before < mark && c.t >= mark) tell('stamp');
      if (c.t > mark + sync.loose) ((gate.count = null), tell('missed'));
    }
    if (!state.gate || gate.forever) return;
    if ((gate.left -= dt) > 0) return;
    // 有人站在閘口底下就再等一下。
    const [u] = inward(at);
    if (near(bridges[2].y) && abs(u) < 1.4) return;
    state.gate = false;
    tell('grille', { open: false });
  }
  // 石像鬼平時繞著橋盤旋。撲下來、撞歪或歇腳的時候才砍得到。傳回 true 表示這一格由這裡接管。
  function flap(q, dt, way, turn) {
    const w = q.plan.wings;
    if (!w || q.state === 'dead') return false;
    if (q.clipped) return (q.height = max(0, (q.height ?? 0) - 9 * dt)), (q.up = false), false;
    if (q.state === 'attack' || q.state === 'stagger') {
      const dive = q.state === 'attack' && q.move.plan.id === 'dive';
      const to = dive ? (q.t < 0.95 ? 3.2 : 0) : 0;
      q.height = (q.height ?? 0) + (to - (q.height ?? 0)) * (1 - Math.exp(-(dive && q.t > 0.95 ? 16 : 6) * dt));
      q.up = q.height > 1.4;
      q.perch = w.rest;
      return false;
    }
    if (q.state !== 'chase') return (q.height = max(0, (q.height ?? 0) - 5 * dt)), (q.up = q.height > 1.4), false;
    // 剛撲完，在地上喘一口氣，這時候照一般的怪物打。
    if ((q.perch ?? 0) > 0) {
      q.perch -= dt;
      q.height = max(0, (q.height ?? 0) - 9 * dt);
      return (q.up = false);
    }
    const b = bridgeOf(q.deck);
    q.height = (q.height ?? 0) + (w.high - (q.height ?? 0)) * (1 - Math.exp(-2.2 * dt));
    q.up = q.height > 1.4;
    q.loop = (q.loop ?? roll() * 6) + dt * 0.75;
    const [u] = inward(at),
      goal = spireAt(u + 4.2 * sin(q.loop), w.orbit * cos(q.loop * 0.7) * (q.id.at(-1) % 2 ? 1 : -1), b.y),
      a = atan2(goal.x - q.x, goal.z - q.z),
      d = min(hypot(goal.x - q.x, goal.z - q.z), 6.4 * dt);
    q.x += sin(a) * d;
    q.z += cos(a) * d;
    q.gait = 5;
    lookAt(q, way, 3, dt);
    q.wait -= dt;
    if ((q.dare || (q.wait <= 0 && !turn())) && q.height > 2.4) {
      q.dare = false;
      q.wait = w.every;
      begin(q, q.plan.moves.find((m) => m.id === 'dive'));
    }
    return true;
  }
  return {
    works,
    gate,
    // 懷表看的：腳下這座橋走了幾秒，或雙梯數到哪裡。
    timing() {
      if (gate.count) return { stairs: gate.count.t };
      const w = works.find((o) => o.t >= 0 && near(o.plan.y));
      return w ? { bridge: w.t } : null;
    },
    flap,
    hold: (q) => q.deck && q.deck !== 'hall' && hold(q),
    step(dt, y) {
      level = y ?? 0;
      if (level < 20 && works.every((w) => w.t < 0) && !gate.count && gate.left <= 0) return;
      for (const w of works) stepBridge(w, dt);
      stepGate(dt);
    },
    // 站上共振踏板，和另一塊踏板上的人對拍子。第一下開始倒數，倒數到底再踩一下。
    stamp() {
      if (state.gate || hero.dead) return null;
      if (!gate.count) return (gate.count = { t: 0 }), 'count';
      const off = abs(gate.count.t - sync.count.length * sync.beat);
      gate.count = null;
      if (off > sync.loose) return tell('missed'), 'missed';
      const tight = off <= sync.tight;
      lift(tight ? Infinity : sync.open);
      tell('resonant', { off, tight });
      if (tight) {
        gate.chest = sync.hang;
        for (const q of foes)
          if (q.deck === 'bridge3' && q.state !== 'dead' && q.plan.shield) {
            if (!q.bare) ((q.bare = true), tell('unshield', { id: q.id, x: q.x, z: q.z }));
            stumble(q, 2.6, 'swept');
          }
        tell('goldfall', { time: sync.hang });
      }
      return tight ? 'tight' : 'loose';
    },
    // 沒有人幫忙的時候，沿外側的窄道過去，用絞盤把閘搖上來。
    wind() {
      if (gate.forever) return false;
      lift(Infinity);
      return true;
    },
    // 存檔裡已經做完的部分。
    settle({ open = false, gate: up = false, chest = false } = {}) {
      state.open ||= open;
      if (up) ((state.gate = true), (gate.forever = true));
      if (chest) gate.prized = true;
    },
    reset() {
      for (const w of works) ((w.t = -1), w.hit.clear());
      gate.count = null;
      gate.chest = 0;
      if (!gate.forever) ((state.gate = false), (gate.left = 0));
    },
  };
}
