// 變拍與貪刀（層主 2026-12-29 選的兩種加難）。規則在 boss/rules/sway.mjs、CFG.sway、CFG.player.greed
// 變拍原本是舉著劍忍一下才落；第 22 場 14 次都沒打中層主，他說「時間點蠻長的更容易」，改成圈與圈接得更密
import test from 'node:test';
import assert from 'node:assert/strict';
import './three-stub.mjs';
const { C } = await import('./finale-bots.mjs'),
  V = await import('../boss/rules/sway.mjs'),
  { ahead, beat13 } = await import('../boss/rules/finale.mjs'),
  { read } = await import('../boss/rules/choose.mjs'),
  { artsPose } = await import('../boss/poses/last-arts-pose.mjs'),
  { CFG, FINALE, newGame, nextBar, step, press, release, aheadArt, hitsOf } = C;
const { abs, hypot, max, min } = Math,
  T = 1 / 60,
  ARTS = ['endgame', 'reverie', 'sakura', 'demise'],
  SEEDS = Array.from({ length: 24 }, (_, i) => 1 + i * 7919);
const dice = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// 她站在玩家面前，馬上出這一招。keen：她有沒有認真起來
const face = (move, seed, { keen = true, bar = 3, layers = 0, setup } = {}) => {
  const g = newGame(dice(seed));
  for (let i = 0; i < min(bar, 2); i++) nextBar(g);
  if (bar === 3) {
    Object.assign(g.boss, { bar: 3, hp: 999, max: 1100, locked: false, fin: { phase: 'done', n: 13, t: 0 } });
    g.path = [];
  }
  Object.assign(g.boss, {
    state: 'move', x: 0, z: 0, f: 0, gap: 0, target: 'player', queue: [], chain: 0, next: move, forced: move, then: null,
    opening: false,
  });
  g.duelled = [1, 2];
  Object.assign(g.player, { x: 0, z: 2.6, f: Math.PI });
  for (const a of [g.ally, g.ally2]) Object.assign(a, { x: 12, z: -10 });
  g.log = [];
  setup?.(g);
  g.hold = () => {
    g.keen = keen;
    g.heat = keen ? 1 : 0.4;
    g.wildT = 9;
    if (layers) g.hero = { ...g.hero, n: layers, t: 0 };
    g.player.hp = 100;
  };
  return g;
};
const tick = g => {
  g.hold();
  step(g, T);
  g.events.length = 0;
  g.log.push(...g.extra.splice(0).map(e => ({ ...e, at: g.time })));
};
// 打完這一招。each 在每一步之後
const play = (g, each, sec = 16) => {
  let on = false;
  for (let i = 0; i < sec * 60 && !g.over; i++) {
    tick(g);
    const busy = ['tele', 'strike', 'art'].includes(g.boss.state);
    on ||= busy;
    if (on && !busy && g.boss.state !== 'move') break;
    each?.(g);
  }
  assert.ok(on, '她沒有出招');
  return g;
};
const barOf = k => (k === 'reverie' ? 1 : 3);
// 每一段都壓到最多（full）或最少
const tight = full => ({ setup: g => (g.rnd = () => (full ? 0.999999 : 0)) });
const leads = k => hitsOf(k).filter(h => h.lead);

test('四招連擊：亮圈第一次出現時說幾秒，就真的幾秒落下', () => {
  for (const k of ARTS) {
    const seen = new Set();
    for (const seed of SEEDS) {
      const said = {},
        g = face(k, seed, { bar: barOf(k) });
      play(g, g => {
        for (const { n, left } of aheadArt(g.boss, 9)) said[n] ??= g.time + left;
      });
      const cuts = g.log.filter(e => e.type === 'cut4' && e.lead);
      assert.equal(cuts.length, leads(k).length, k);
      for (const e of cuts)
        assert.ok(abs(e.at - said[e.n]) < T * 1.6, `${k} 第 ${e.n + 1} 劍差 ${(e.at - said[e.n]).toFixed(3)} 秒`);
      seen.add(
        cuts
          .slice(1)
          .map((e, i) => (e.at - cuts[i].at).toFixed(2))
          .join(),
      );
    }
    assert.ok(seen.size > 5, `${k} 每次都一樣快：${[...seen]}`);
  }
});
test('她認真起來，圈與圈接得更密；再密也有 0.5 秒，每一圈仍然提早 0.8 秒看得到', () => {
  for (const k of ARTS)
    for (const layers of [0, CFG.hero.most])
      for (const full of [false, true]) {
        const shown = {},
          rate = 1 + CFG.hero.rate * (barOf(k) === 3 ? layers : 0),
          g = face(k, 3, { bar: barOf(k), layers, ...tight(full) });
        play(g, g => {
          // 和畫面同一個條件（boss/cues.mjs 的 RING）
          for (const { n, left } of aheadArt(g.boss, 3)) if (left < 0.9 + CFG.guard.cue) shown[n] ??= g.time;
        });
        const cuts = g.log.filter(e => e.type === 'cut4' && e.lead),
          was = leads(k).map(h => h.t / rate);
        cuts.slice(1).forEach((e, i) => {
          const gap = e.at - cuts[i].at;
          assert.ok(gap < was[i + 1] - was[i] - 0.05, `${k} 第 ${i + 2} 圈沒有變密：${gap.toFixed(2)}`);
          assert.ok(gap >= 0.5, `${k} 第 ${i + 2} 圈只隔 ${gap.toFixed(2)} 秒`);
        });
        for (const e of cuts)
          assert.ok(e.at - shown[e.n] >= 0.8, `${k} 第 ${e.n + 1} 劍的圈只提早 ${(e.at - shown[e.n]).toFixed(2)} 秒`);
      }
  // 層主第 22 場點名終末太慢：前三圈要壓到 0.7 秒以內
  const q = { t: 0, rate: 1, sway: CFG.sway.art.demise.map(([from, to, less]) => ({ from, to, less })) },
    at = leads('demise').map(h => V.until(q, h.t));
  assert.ok(at[1] - at[0] <= 0.7 && at[2] - at[1] <= 0.7, at.map(t => t.toFixed(2)).join(' '));
});
test('最密的時候，鍵盤照樣一圈按一下就全部彈開，不必等放下劍', () => {
  for (const k of ARTS)
    for (const layers of [0, CFG.hero.most]) {
      const g = face(k, 3, { bar: barOf(k), layers, ...tight(true) });
      let up = -1;
      // 真的按鍵：落下前 0.1 秒按、0.12 秒後放開。不改任何狀態
      play(g, g => {
        const [h] = g.boss.state === 'art' ? aheadArt(g.boss, 1) : [];
        if (h && h.left < 0.1 && h.left > 0.1 - T * 1.5) {
          press(g, 'guard');
          up = g.time + 0.12;
        } else if (up > 0 && g.time >= up) {
          release(g, 'guard');
          up = -1;
        }
      });
      const r = g.log.filter(e => e.type === 'cut4').map(e => e.r);
      assert.ok(
        r.every(x => x === 'parry'),
        `${k} ${layers} 層：${r.join(' ')}`,
      );
    }
});
test('最密的時候，前一串被打中，下一串來之前還來得及舉劍', () => {
  for (const k of ['sakura', 'demise', 'endgame']) {
    const g = face(k, 3, { bar: 3, layers: CFG.hero.most, ...tight(true) }),
      first = hitsOf(k).findIndex(h => h.end);
    play(g, g => {
      const down = g.boss.art?.n > first;
      if (down && !g.input.guard) press(g, 'guard');
      g.input.guard = !!down;
    });
    const L = g.log.filter(e => e.type === 'cut4'),
      second = hitsOf(k).findIndex((h, i) => i && h.lead);
    assert.equal(L[0].r, 'hit', k);
    assert.notEqual(L[second].r, 'hit', `${k}：${L.map(e => e.r).join(' ')}`);
  }
});
test('終末飛上去之後，落點先停住，還有時間跑出去', () => {
  const m = CFG.moves.demise,
    last = hitsOf('demise').at(-1).t;
  for (const layers of [0, CFG.hero.most]) {
    const q = {
      t: m.rise, rate: 1 + CFG.hero.rate * layers,
      sway: CFG.sway.art.demise.map(([from, to, , less]) => ({ from, to, less })),
    };
    assert.ok(V.until(q, last) >= 0.8 * 1.75, `起飛到落地 ${V.until(q, last).toFixed(2)} 秒`);
    // 落點鎖定之後，跑得出落地的範圍
    assert.ok((V.until(q, last) - V.until(q, m.lock)) * CFG.player.fwd * CFG.player.run > m.last.reach);
  }
});
test('認真過一次就到底：之後一直被打中，大招也不會變回慢的', () => {
  const g = newGame(dice(9));
  assert.deepEqual(V.swayArt(g, 'demise'), []);
  for (let i = 0; i < 9; i++) read(g, 'parry', 'refuse');
  assert.ok(g.keen, '一直彈開，她卻沒有認真');
  assert.equal(g.extra.filter(e => e.type === 'keen').length, 1);
  for (let i = 0; i < 9; i++) read(g, 'hit', 'refuse');
  // 步調照樣掉下來，但圈還是接得密；說明也不會再跳一次
  assert.equal(g.heat, 0);
  assert.equal(V.swayArt(g, 'demise').length, CFG.sway.art.demise.length);
  for (let i = 0; i < 9; i++) read(g, 'parry', 'refuse');
  assert.equal(g.extra.filter(e => e.type === 'keen').length, 1);
});
test('她認真之後，隊友頂著時補的血打七折；藥水不受影響', () => {
  const rest = (keen, brew) => {
    const g = newGame(dice(3)),
      p = g.player;
    Object.assign(g, { keen, duelled: [1, 2] });
    Object.assign(g.boss, { state: 'move', gap: 99, x: 0, z: 0, target: 'ally' });
    Object.assign(p, { x: 0, z: 9, hp: 40, busy: 9, state: 'free' });
    if (brew) p.brew = { left: 30, rate: 10 };
    else Object.assign(g.ally, { tank: true, tankT: 9, x: 0, z: 2, hp: 80, state: 'free' });
    for (let i = 0; i < 60; i++) step(g, T);
    return p.hp - 40;
  };
  const [calm, keen] = [rest(false), rest(true)];
  assert.ok(calm > 4, `還沒認真時一秒只補 ${calm.toFixed(1)}`);
  assert.ok(abs(keen / calm - CFG.boss.heat.rest) < 0.02, `${(keen / calm).toFixed(2)} 倍`);
  assert.ok(abs(rest(true, true) - rest(false, true)) < 1e-6, '藥水也被打折了');
});
test('她還沒認真、或正在對付隊友：節奏和原本一模一樣', () => {
  for (const seed of SEEDS.slice(0, 8))
    for (const who of ['calm', 'ally']) {
      const g = newGame(dice(seed));
      g.keen = who === 'ally';
      g.boss.target = who === 'ally' ? 'ally' : 'player';
      for (const k of ARTS) assert.deepEqual(V.swayArt(g, k), []);
      for (const i of [0, 1, 2]) assert.equal(V.swayBeats(g, i), FINALE.beats[i]);
    }
  for (const k of ARTS) {
    const g = play(face(k, 5, { bar: barOf(k), keen: false })),
      at = g.log.filter(e => e.type === 'cut4').map(e => e.at),
      was = hitsOf(k).map(h => h.t);
    at.forEach((t, i) => assert.ok(abs(t - at[0] - (was[i] - was[0])) < T * 1.6, `${k} 第 ${i + 1} 劍`));
    assert.equal(g.stats.sway.n, 0);
  }
});
test('十三劍：同一組換順序、整組一樣長；重劍前至少留 0.7 秒，每一劍的亮圈都提早 0.8 秒看得到', () => {
  const g = newGame(dice(5));
  g.keen = true;
  const seen = [0, 1, 2].map(() => new Set()),
    sum = l => l.reduce((a, v) => a + v, 0);
  for (let i = 0; i < 300; i++)
    for (const n of [0, 1, 2]) {
      const own = V.swayBeats(g, n);
      seen[n].add(own.join());
      assert.ok(abs(sum(own) - sum(FINALE.beats[n])) < 1e-9);
      assert.deepEqual([...own].sort(), [...FINALE.beats[n]].sort());
      if (own !== FINALE.beats[n]) assert.ok(own.at(-1) >= CFG.sway.heavy);
      for (const e of FINALE.every) for (let k = 1; k <= 4; k++) assert.ok(beat13(e, n * 4 + k, [own, own, own]) >= FINALE.least);
    }
  for (const s of seen) assert.ok(s.size > 1, '從來沒有換過順序');
  // 真的打一輪：亮圈從換位時就開始畫，換了順序也一樣早
  for (const seed of SEEDS.slice(0, 6)) {
    const q = newGame(dice(seed)),
      shown = {},
      said = {},
      fell = {};
    while (q.boss.bar < 2) {
      nextBar(q);
      q.boss.locked = false;
    }
    nextBar(q);
    for (let i = 0; i < 90 * 60 && !q.over && !(q.boss.fin?.phase === 'raise'); i++) {
      Object.assign(q, { keen: true, heat: 1 });
      for (const a of [q.player, q.ally, q.ally2]) a.hp = a.max;
      step(q, T);
      q.events.length = q.extra.length = 0;
      const f = q.boss.fin;
      if (q.boss.state !== 'finale' || !f) continue;
      for (const { n, left } of ahead(q.boss)) {
        if (left < 0.9 + CFG.guard.cue) shown[n] ??= q.time;
        said[n] ??= q.time + left;
      }
      if (f.n && !fell[f.n]) fell[f.n] = q.time;
    }
    for (let n = 1; n <= 12; n++) {
      assert.ok(fell[n] - shown[n] >= FINALE.seen - 0.02, `第 ${n} 劍只提早 ${(fell[n] - shown[n]).toFixed(2)} 秒`);
      assert.ok(abs(fell[n] - said[n]) < 0.05, `第 ${n} 劍的圈差 ${(fell[n] - said[n]).toFixed(2)} 秒`);
    }
  }
});

// 劍尖在哪裡：手加上劍身
const tip = q => {
  const l = hypot(q.dx, q.dy, q.dz);
  return [q.rx + (q.dx / l) * 1.1, q.ry + (q.dy / l) * 1.1, q.rz + (q.dz / l) * 1.1];
};
test('壓短之後動作照樣接得上：劍一格走的距離，不超過原本最快那一格的一倍半', () => {
  const fastest = (k, sway) => {
    const art = { k, t: 0, rate: 1, sway };
    let was = null,
      most = 0;
    for (let t = 0; art.t < hitsOf(k).at(-1).t; t += T) {
      const now = tip(artsPose({ state: 'art', bar: 3, art, t })[0]);
      if (was) most = max(most, hypot(...now.map((v, i) => v - was[i])));
      was = now;
      art.t = V.onward(art, T);
    }
    return most;
  };
  for (const k of ARTS) {
    const plain = fastest(k, []),
      quick = fastest(
        k,
        CFG.sway.art[k].map(([from, to, , less]) => ({ from, to, less })),
      );
    assert.ok(quick <= plain * 1.5, `${k} 一格 ${quick.toFixed(2)} 公尺，原本最快 ${plain.toFixed(2)}`);
  }
});
test('結果頁的紀錄：第二圈起每一圈都算到，沒彈開的記下隔了幾秒', () => {
  for (const k of ARTS)
    for (const seed of SEEDS.slice(0, 6)) {
      const g = play(face(k, seed, { bar: barOf(k) })),
        s = g.stats.sway;
      // 櫻滅打到空中之後，最後一刀本來就彈不開（層主 2026-12-29），不能記成沒接住
      const shut = g.log.some(e => e.type === 'cut4' && e.k === 'sakura' && e.last && e.air > 0.18) ? 1 : 0;
      assert.equal(s.n, leads(k).length - 1 - shut, `${k} ${seed}`);
      assert.equal(s.avoid + s.dodge + s.guard + s.parry + s.hit, s.n);
      assert.equal(s.late.length, s.hit + s.guard);
      const at = g.log.filter(e => e.type === 'cut4' && e.lead).map(e => e.at);
      s.late.forEach(([what, gap], i) => {
        assert.equal(what, k);
        assert.ok(abs(gap - (at[i + 1] - at[i])) < T, `${k} 第 ${i + 2} 圈記成 ${gap.toFixed(2)}`);
      });
    }
});

/* ---------- 貪刀 ---------- */
// 她這一劍落下的前一步，把玩家換成指定的樣子，看扣多少血。nth：連擊的第幾劍（從 0 算）
const wound = (move, state, bar, nth = 0, keen = false) => {
  const g = face(move, 11, { bar, keen }),
    b = g.boss,
    p = g.player;
  for (let i = 0; i < 900; i++) {
    const near = b.state === 'art' ? V.until(b.art, hitsOf(move)[nth].t) : b.state === 'tele' ? b.dur - b.t : 9;
    if (near <= T * 1.01) break;
    if (b.state === 'art') p.safe = 9;
    tick(g);
  }
  g.hold();
  const hp = p.hp;
  // 浮點誤差會讓劍晚一格才落下
  for (let i = 0; i < 3 && p.hp === hp; i++) {
    Object.assign(p, { state, t: 0.3, skill: 'horizontal_square', safe: 0, hits: 0 });
    step(g, T);
  }
  return { g, lost: hp - p.hp, open: g.extra.find(e => e.type === 'scratch')?.open, felt: g.felt.find(e => e.type === 'hit') };
};
test('放劍技的途中被打中，那一下 1.65 倍；沒有出手的時候照原本的', () => {
  assert.equal(CFG.player.greed, 1.65);
  for (const [move, bar] of [
    ['refuse', 1],
    ['triple', 1],
    ['spin', 1],
    ['chop', 3],
    ['endgame', 3],
    ['demise', 3],
  ]) {
    const calm = wound(move, 'free', bar),
      open = wound(move, 'skill', bar);
    assert.ok(calm.lost > 0 && open.lost > 0, move);
    assert.ok(abs(open.lost / calm.lost - CFG.player.greed) < 0.01, `${move} ${(open.lost / calm.lost).toFixed(2)} 倍`);
    // 畫面靠這個欄位決定要不要跳「破綻」
    assert.equal(open.felt?.was, 'skill', move);
    assert.equal(calm.felt?.was, 'free', move);
  }
  // 連擊裡同一串後面的劍，另外送一種事件
  const [calm, open] = ['free', 'skill'].map(state => wound('endgame', state, 3, 2));
  assert.ok(abs(open.lost / calm.lost - CFG.player.greed) < 0.01, `第三劍 ${(open.lost / calm.lost).toFixed(2)} 倍`);
  assert.deepEqual([calm.open, open.open], [false, true]);
});
// 2026-12-29 第 25 場以前，貪刀也一律最多八成。那幾場最重都頂到上限，層主選了「認真之後不留」，所以這一條跟著改
test('一劍最多打掉八成血；她認真起來之後，只有放劍技時被打中沒有上限', async () => {
  const { greed, atMost } = await import('../boss/rules/base.mjs');
  assert.deepEqual([CFG.player.most, CFG.player.bare], [0.8, 1]);
  assert.equal(greed({ who: 'ally', state: 'skill' }), 1);
  assert.equal(atMost({ keen: true }, { who: 'ally', state: 'skill', max: 100 }), 80, '隊友不算');
  for (const state of ['free', 'attack', 'dodge', 'stun', 'guard', 'use']) {
    assert.equal(greed({ who: 'player', state }), 1, state);
    assert.equal(atMost({ keen: true }, { who: 'player', state, max: 100 }), 80, state);
  }
  // 三條扣血的路都要走過：一般招式、連擊的最後一劍、連擊中間的劍
  const was = structuredClone(CFG.moves);
  for (const k of ['refuse', 'demise', 'endgame']) CFG.moves[k].dmg = 500;
  CFG.moves.demise.last.dmg = 500;
  try {
    for (const [move, bar, nth] of [
      ['refuse', 1, 0],
      ['refuse', 3, 0],
      ['endgame', 3, 2],
      ['demise', 3, hitsOf('demise').length - 1],
    ]) {
      const name = `${move} 第 ${bar + 1} 條血`,
        lost = (state, keen) => wound(move, state, bar, nth, keen).lost;
      assert.ok(abs(lost('skill', false) - 80) < 1e-6, `${name}：還沒認真，放劍技也留兩成`);
      assert.ok(abs(lost('free', true) - 80) < 1e-6, `${name}：認真了，沒有出招就留兩成`);
      // 前三條血倒下是睡著，血停在 1（fallen.mjs）；第四條血是 0
      const { g } = wound(move, 'skill', bar, nth, true);
      assert.deepEqual([g.player.state, g.player.hp], bar < 3 ? ['sleep', 1] : ['gone', 0], `${name}：認真了，放劍技時不留`);
    }
  } finally {
    for (const k of ['refuse', 'demise', 'endgame']) Object.assign(CFG.moves[k], was[k]);
  }
});
test('放劍技時被打倒：第四條血是輸，前三條血是睡著；都記得是在放劍技時挨的', () => {
  const was = CFG.moves.refuse.dmg,
    mid = CFG.moves.endgame.dmg;
  CFG.moves.refuse.dmg = CFG.moves.endgame.dmg = 500;
  try {
    for (const [move, nth] of [
      ['refuse', 0],
      ['endgame', 2],
    ]) {
      const { g } = wound(move, 'skill', 3, nth, true);
      assert.deepEqual([g.over, g.why, g.stats.lastHit.was, g.stats.lastHit.move], ['lose', 'dead', 'skill', move], move);
    }
    const { g } = wound('refuse', 'skill', 1, 0, true);
    assert.equal(g.over, null);
    assert.equal(g.player.state, 'sleep');
  } finally {
    CFG.moves.refuse.dmg = was;
    CFG.moves.endgame.dmg = mid;
  }
});
