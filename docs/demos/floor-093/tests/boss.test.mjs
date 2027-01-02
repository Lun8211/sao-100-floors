// 團長戰第二批的規則：流程、前兆、死亡、第十三劍、最後一擊
import test from 'node:test';
import assert from 'node:assert/strict';
const { C } = await import('./finale-bots.mjs'),
  { CFG, FINALE, SWORDS, newGame, nextBar, step, press, rootAt } = C;
const T = 1 / 60,
  run = (g, sec, each) => {
    for (let i = 0; i < sec * 60 && !g.over; i++) {
      each?.(g);
      step(g, T);
      g.events.length = 0;
      (g.log ??= []).push(...(g.extra ?? []));
      if (g.extra) g.extra.length = 0;
    }
    return g;
  };
// 作弊起點：直接跳到她停下劍的那一刻
const last = () => {
  const g = newGame(() => 0.5);
  while (g.boss.bar < 2) {
    nextBar(g);
    g.boss.locked = false;
  }
  nextBar(g);
  return g;
};
const until = (g, name, each) => {
  for (let i = 0; i < 90 * 60 && !g.over; i++) {
    each?.(g);
    step(g, T);
    g.events.length = 0;
    g.log ??= [];
    g.log.push(...(g.extra ?? []));
    if (g.extra) g.extra.length = 0;
    if (g.log.some(e => e.type === name)) return true;
  }
  return false;
};
const heal = g => {
  g.player.hp = 100;
};
test('四條血，十三劍都有名字', () => {
  assert.equal(CFG.boss.hp.length, 4);
  assert.equal(SWORDS.length, 13);
  assert.equal(new Set(SWORDS).size, 13);
});
test('致命攻擊的前兆至少 0.8 秒', () => {
  for (const k of ['aurora', 'chop', 'sweep', 'thrust', 'wild']) assert.ok(CFG.moves[k].tele >= 0.8, k + ' ' + CFG.moves[k].tele);
  assert.ok(FINALE.raise >= 0.8);
});
test('第三條血打空後：停劍、斬斷主根、十三劍，順序不變', () => {
  const g = last();
  assert.ok(until(g, 'raise', heal));
  const names = g.log.map(e => e.type);
  assert.ok(names.indexOf('cough') < names.indexOf('oath') && names.indexOf('oath') < names.indexOf('finale'));
  assert.deepEqual(
    g.log.filter(e => e.type === 'sword').map(e => e.n),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  );
  assert.equal(g.log.filter(e => e.type === 'gap').length, 3);
});
// 層主 2026-12-23：「快速回到中央時的走路很奇怪，像橫著奔跑」「化成櫻花分身消失，櫻花與極光在中央匯聚成團長」
test('斬斷主根後回中央：看得見她的時候不移動，看不見才換位置，也不會疊在人身上', async () => {
  const { away } = await import('../boss/rules/finale.mjs');
  for (const [name, at, him] of [
    ['離中央很遠', [20, -14], [22, -12]],
    ['玩家就站在中央', [4, 3], [0, 0]],
    ['玩家在中央旁邊', [-9, 6], [1.2, -0.8]],
  ]) {
    const g = last(),
      b = g.boss,
      p = g.player;
    let px = null,
      moved = 0,
      seen = 0;
    const pin = () => {
      heal(g);
      [p.x, p.z] = him;
      p.state = 'free';
      p.knock = null;
    };
    assert.ok(
      until(g, 'oath', g => {
        pin();
        if (b.state === 'cough') [b.x, b.z] = at;
      }),
    );
    for (let i = 0; i < 60 * 9 && b.state === 'oath'; i++) {
      pin();
      step(g, T);
      if (px) {
        const d = Math.hypot(b.x - px[0], b.z - px[1]);
        moved += d;
        if (!away(b)) seen += d;
      }
      px = [b.x, b.z];
    }
    assert.equal(b.state, 'finale');
    assert.ok(seen < 0.01, `${name}：看得見的時候移動了 ${seen.toFixed(2)} 公尺`);
    assert.ok(moved > 1, name + '：沒有換位置');
    assert.ok(Math.hypot(b.x, b.z) <= FINALE.reform.room + 0.01, name + '：不在中央');
    assert.ok(
      Math.hypot(b.x - p.x, b.z - p.z) >= FINALE.reform.room - 0.01,
      `${name}：離玩家只有 ${Math.hypot(b.x - p.x, b.z - p.z).toFixed(2)} 公尺`,
    );
  }
});
// 層主 2026-12-23：「彈反的時間有點太長，就算快一拍或是慢一拍還是可以成功彈反」
test('彈反時段 0.2 秒：太早按只算格擋，落下前按才是彈反', () => {
  const tryAt = left => {
    const g = newGame(() => 0.5),
      b = g.boss,
      p = g.player;
    run(g, 6);
    g.player.safe = 0;
    Object.assign(p, { x: 0, z: 2.6, state: 'free', hp: 100, knock: null });
    Object.assign(g.ally, { x: 14, z: 10 });
    Object.assign(b, {
      x: 0, z: 0, state: 'move', t: 0, gap: 0, queue: [], chain: 0, target: 'player', next: 'refuse', forced: 'refuse',
    });
    g.forceNext = 'refuse';
    const was = { ...g.stats.moves.refuse };
    let done = false;
    run(g, 2.4, g => {
      b.target = 'player';
      if (!done && b.state === 'tele' && b.move === 'refuse' && b.dur - b.t <= left) {
        done = true;
        press(g, 'guard');
        g.input.guard = true;
      }
    });
    const s = g.stats.moves.refuse;
    return s.parry > was.parry ? 'parry' : s.guard > was.guard ? 'guard' : 'other';
  };
  assert.equal(CFG.guard.parry, 0.2);
  assert.ok(
    Object.keys(CFG.moves).every(k => (CFG.moves[k].parry ?? 0) <= 0.23),
    '有招式另外放寬',
  );
  assert.deepEqual([0.34, 0.26, 0.17, 0.1, 0.05].map(tryAt), ['guard', 'guard', 'parry', 'parry', 'parry']);
});
// 層主 2026-12-23：「十三劍若是閃得很遠，則 boss 動作會停下，改為追擊」「連續格擋三次 boss 會僵直太簡單了」
const { beat13, heavy13, ahead } = await import('../boss/rules/finale.mjs');
const STILL = FINALE.chase + 0.15; // 劍落下前她鎖定位置（chase 秒，這時正在揮劍），接下一劍的起步再給 .15 秒；超過就是真的停下來了
const watch = (g, each) => {
  const b = g.boss,
    swords = [],
    states = new Set(),
    mv = [];
  let px = b.x,
    pz = b.z,
    still = 0,
    most = 0,
    n = 0;
  assert.ok(
    until(g, 'raise', g => {
      g.player.hp = g.player.max;
      const f = b.fin;
      if (b.state === 'finale' && ['swords', 'gap'].includes(f.phase) && !(f.phase === 'gap' && f.n === 12)) {
        states.add(b.state + '/' + f.phase);
        const v = Math.hypot(b.x - px, b.z - pz) / T;
        still = v < 0.15 ? still + T : 0;
        most = Math.max(most, still);
        mv.push(v);
        if (f.n !== n) {
          n = f.n;
          swords.push({ n, t: g.time, d: Math.hypot(b.x - g.player.x, b.z - g.player.z) });
        }
      }
      px = b.x;
      pz = b.z;
      each(g, f);
    }),
  );
  return { swords, states: [...states], most, top: Math.max(...mv) };
};
test('十三劍：一直往後跑、一直閃，她照樣每一劍都追到身邊，中途不停手', () => {
  for (const seed of [1, 2, 3]) {
    const g = last(seed);
    let k = 0;
    const w = watch(g, g => {
      Object.assign(g.input, { x: seed === 2 ? 0 : 1, y: -1, run: true });
      if (g.time - k > 0.62) {
        k = g.time;
        press(g, 'dodge', seed === 3 ? 'left' : 'back');
      }
    });
    assert.ok(w.swords.length >= 11, '劍數 ' + w.swords.length);
    assert.ok(
      w.swords.every(q => q.d <= CFG.moves.finale.reach),
      '落下時離多遠 ' + w.swords.map(q => q.d.toFixed(1)),
    );
    assert.ok(w.most < STILL, '最長站著不動 ' + w.most.toFixed(2) + ' 秒');
  }
});
test('十三劍：每一劍都彈開，她也不會僵住，節奏不變', () => {
  const g = last(5);
  const w = watch(g, (g, f) => {
    if (f?.phase === 'swords') {
      const left = f.dur - f.t;
      if (left < 0.13 && left > 0.1) press(g, 'guard');
      if (f.t > 0.1 && f.t < 0.14) C.release(g, 'guard');
    }
  });
  assert.ok(g.stats.moves.finale.parry >= 10, '彈反 ' + JSON.stringify(g.stats.moves.finale));
  assert.deepEqual(w.states.sort(), ['finale/gap', 'finale/swords']);
  assert.ok(w.most < STILL, '最長站著不動 ' + w.most.toFixed(2) + ' 秒');
  const gaps = w.swords.slice(1).map((q, i) => q.t - w.swords[i].t),
    every = g.boss.fin.every;
  w.swords.slice(1).forEach((q, i) => {
    // 每一劍都彈開，她會認真起來，之後的組別拍子換順序（2026-12-29 層主選的加難）。所以比的是這一場真的用的拍子
    const want = beat13(every, q.n, g.boss.fin.beats) + (heavy13(q.n - 1) ? FINALE.gap[(q.n - 1) / 4 - 1] : 0);
    assert.ok(Math.abs(gaps[i] - want) < 0.06, `第 ${q.n} 劍隔 ${gaps[i].toFixed(2)}，應為 ${want.toFixed(2)}`);
  });
});
// 2026-12-24 層主：「攻擊間隔太過統一，加上速度不夠快」，所以最短間隔由 0.8 秒改成 0.5 秒。
// 致命攻擊的前兆仍然至少 0.8 秒：改測亮圈提前多久出現，不再用間隔代替（原本的寫法假設一次只有一個圈）
test('十三劍：間隔比 0.8 秒短，但每一劍的亮圈都至少提前 0.8 秒出現', () => {
  for (const path of [0, FINALE.full]) {
    const g = last(7);
    g.path = Array.from({ length: path }, () => ({ x: 9, z: 9 }));
    const b = g.boss,
      shown = {},
      fell = {};
    assert.ok(
      until(g, 'raise', g => {
        g.player.hp = g.player.max;
        const f = b.fin;
        if (b.state !== 'finale' || !f) return;
        // 和畫面同一個條件：離落下 0.9 秒加上到位提示的時間以內就看得到（boss/court.mjs 的 RING）
        for (const { n, left } of ahead(b)) if (left < 0.9 + CFG.guard.cue) shown[n] ??= g.time;
        if (f.n && !fell[f.n]) fell[f.n] = g.time;
      }),
    );
    for (let n = 1; n <= 12; n++)
      assert.ok(fell[n] - shown[n] >= FINALE.seen - 0.02, `第 ${n} 劍只提前 ${(fell[n] - shown[n]).toFixed(2)} 秒`);
  }
});
test('十三劍：三組的拍子不同，而且同一組裡快慢差得夠多', () => {
  for (const e of FINALE.every) {
    const set = [0, 1, 2].map(k => [1, 2, 3, 4].map(i => beat13(e, k * 4 + i)));
    for (const s of set) assert.ok(Math.max(...s) / Math.min(...s) >= 1.8, s.map(x => x.toFixed(2)).join(' '));
    assert.equal(new Set(set.map(s => s.indexOf(Math.max(...s)) + '/' + s.indexOf(Math.min(...s)))).size, 3);
    assert.ok(Math.min(...set.flat()) >= FINALE.least);
  }
});
// 層主 2026-12-24：「彈反十三劍並 switch 時，團長會突然瞬移到很遠」。換位的圓心在換人的那一刻直接換成新對手，她一格就跳過去（最遠 13 公尺）
const relay = (at, back = null) => {
  // 第 at 秒按 Switch；back：隊友接到第幾劍之後，玩家又按一次要換回來
  const g = last(),
    b = g.boss,
    seen = { most: 0, away: 0, turns: [], hands: 0 };
  let px = b.x,
    pz = b.z,
    who = 'player';
  until(g, 'raise', g => {
    for (const a of [g.player, g.ally, g.ally2]) a.hp = a.max;
    const f = b.fin;
    if (b.state === 'finale') {
      seen.most = Math.max(seen.most, Math.hypot(b.x - px, b.z - pz));
      if (b.target !== 'player') seen.away = Math.max(seen.away, Math.hypot(b.x - g.player.x, b.z - g.player.z));
      if (b.target !== who) seen.turns.push([f.phase, f.n]);
      who = b.target; // 要在按 Switch 之前記，按下去的那一次才會在下一格算到
      if (f.phase === 'gap' && f.n === 4 && f.t > at && b.target === 'player' && !seen.hands++) press(g, 'switch');
      if (back && b.target !== 'player' && f.phase === 'swords' && f.n === back) press(g, 'switch');
    }
    px = b.x;
    pz = b.z;
  });
  return seen;
};
test('十三劍：Switch 的時候，她用跑的去找新對手，不會瞬移', () => {
  for (const at of [0.05, 0.4, 0.9, 1.2]) {
    const r = relay(at);
    assert.equal(r.turns.length, 2, '換過去、換回來 ' + JSON.stringify(r.turns));
    assert.ok(r.most < 0.45, `第 ${at} 秒換人，一格移動了 ${r.most.toFixed(2)} 公尺`);
    assert.ok(r.away < 12, `離玩家最遠 ${r.away.toFixed(1)} 公尺`); // 隊友站定了擋，兩個人不會一路退走
  }
});
test('十三劍：隊友接手時又按 Switch，要等這一組打完才換回來', () => {
  const r = relay(0.4, 6);
  assert.deepEqual(
    r.turns.map(q => q[0]),
    ['gap', 'gap'],
  );
  assert.ok(r.most < 0.45, r.most.toFixed(2));
});
test('十三劍：每組第四劍是重劍，格擋扣得比較多', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter(heavy13), [4, 8, 12]);
  const a = CFG.moves.finale,
    b = CFG.moves.finale4;
  assert.ok(b.dmg * b.guard > a.dmg * a.guard * 1.5);
});
test('正面接下第十三劍，得到她的承認與五秒破綻', () => {
  const g = last();
  assert.ok(
    until(g, 'caught', g => {
      heal(g);
      if (g.boss.fin?.phase === 'raise' && g.boss.fin.dur - g.boss.fin.t < 0.4 && g.player.state !== 'guard') press(g, 'guard');
    }),
  );
  assert.equal(g.heir, 'player');
  assert.equal(g.boss.fin.dur, FINALE.caught);
});
test('沒有人接：她再舉一次，之後不再等', () => {
  const g = last();
  assert.ok(until(g, 'duel', heal));
  assert.equal(g.log.filter(e => e.type === 'raise').length, 2);
  assert.equal(g.log.filter(e => e.type === 'unanswered').length, 2);
  assert.ok(!g.heir);
});
test('歸誓之後血歸零就是倒下，不會睡著', () => {
  const g = last();
  assert.ok(until(g, 'duel', heal));
  run(g, 60, g => {
    if (g.player.hp > 1) g.player.hp = 1;
  });
  assert.equal(g.over, 'lose');
  assert.equal(g.why, 'dead');
  assert.ok(g.log.some(e => e.type === 'dead' && e.who === 'player'));
});
// 2026-12-24 層主改的規則：她在原地跪下，裂口在她背後那截主根上；以前裂口在樹幹上，她會被拖過去。測試的站位照新規則改
test('裂口十秒內沒有人落劍就輸了；玩家落劍才會贏', () => {
  const end = hit => {
    const g = last();
    assert.ok(until(g, 'duel', heal));
    assert.ok(
      until(g, 'crack', g => {
        heal(g);
        g.player.safe = 1;
        g.boss.hp = Math.min(g.boss.hp, 1);
        if (g.boss.state !== 'pull') {
          g.player.x = g.boss.x;
          g.player.z = g.boss.z + 1.4;
          g.player.f = Math.PI;
        }
        if (g.time % 0.3 < T) press(g, 'attack');
      }),
    );
    // 沒有人落劍：站遠一點、放下劍。上面一路連按攻擊，最後一下可能剛好砍到裂口（2026-12-25 加了連擊之後，她停下的位置變了）
    if (!hit) Object.assign(g.player, { x: g.boss.x + 9, z: g.boss.z + 9, state: 'free' });
    g.buf = null;
    return run(g, 14, g => {
      if (!hit) return;
      const w = rootAt(g.boss);
      g.player.x = w.x + 1.6;
      g.player.z = w.z;
      if (g.time % 0.4 < T) press(g, 'attack');
    });
  };
  const a = end(false);
  assert.equal(a.over, 'lose');
  assert.equal(a.why, 'crack');
  assert.equal(end(true).over, 'win');
});
// 打到她的最後一條血見底，再走完她跪下的那一段。each 每一步都會叫，g.boss.state 是 pull 時主根正在伸過來
const toCrack = (g, each = () => {}) =>
  until(g, 'crack', g => {
    heal(g);
    g.boss.hp = Math.min(g.boss.hp, 1);
    each(g);
    if (g.boss.state === 'pull') return;
    g.player.safe = 1;
    Object.assign(g.player, { x: g.boss.x, z: g.boss.z + 1.4, f: Math.PI });
    if (g.time % 0.3 < T) press(g, 'attack');
  });
const far = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
test('最後一條血見底，她在原地跪下、背對著樹，不會被拖回樹旁邊；裂口離玩家不到四公尺', () => {
  const g = last();
  assert.ok(until(g, 'duel', heal));
  let from = null;
  assert.ok(toCrack(g, g => g.boss.state === 'pull' && (from ??= { x: g.boss.x, z: g.boss.z })));
  const b = g.boss,
    w = rootAt(b);
  assert.ok(far(b, from) < 0.01, `她移動了 ${far(b, from).toFixed(1)} 公尺`);
  assert.ok(far(w, FINALE.trunk) < far(b, FINALE.trunk), '裂口在靠樹的那一邊');
  assert.ok(far(g.player, w) < 4, `玩家離裂口 ${far(g.player, w).toFixed(1)} 公尺`);
});
test('主根伸過來時，站在路上的人讓開；隊友退到她面前左右兩側', () => {
  const g = last(),
    b = g.boss,
    side = q => (q.x - b.x) * Math.cos(b.f) - (q.z - b.z) * Math.sin(b.f),
    front = q => (q.x - b.x) * Math.sin(b.f) + (q.z - b.z) * Math.cos(b.f);
  assert.ok(until(g, 'duel', heal));
  let put = false;
  assert.ok(
    toCrack(g, g => {
      if (put || b.state !== 'pull') return;
      put = true;
      Object.assign(g.player, { x: b.x, z: b.z - 3, state: 'free', knock: null });
      Object.assign(g.ally, { x: b.x + 0.5, z: b.z - 5 });
      Object.assign(g.ally2, { x: b.x + 1, z: b.z - 2 });
    }),
  );
  assert.ok(Math.abs(side(g.player)) >= FINALE.lane - 0.05, `玩家離主根的路線 ${Math.abs(side(g.player)).toFixed(2)} 公尺`);
  run(g, 3, heal);
  assert.ok(front(g.ally) > 1.5 && front(g.ally2) > 1.5, '隊友在她面前');
  assert.ok(side(g.ally) * side(g.ally2) < 0, '一左一右');
});
test('主根浮起時可以 Switch，十二秒倒數照走', () => {
  const g = newGame(() => 0.5);
  g.boss.hp = 1;
  g.boss.state = 'dim';
  g.boss.dur = 9;
  g.ally.x = 1;
  g.ally.z = -5;
  g.player.x = 0;
  g.player.z = -4;
  for (let i = 0; i < 90 && g.boss.state !== 'root'; i++) {
    if (i % 20 === 0) press(g, 'attack');
    step(g, T);
  }
  assert.equal(g.boss.state, 'root');
  assert.ok(C.canSwitch(g));
  const t = g.boss.t;
  press(g, 'switch');
  assert.equal(g.boss.state, 'root');
  assert.equal(g.boss.t, t);
  assert.ok(g.ally.tank);
  assert.equal(g.boss.target, 'ally');
});
test('雙翼散落後正面不再減傷；十三劍之後軌跡不再替她加速', () => {
  const g = last();
  g.player.x = 0;
  g.player.z = 0;
  g.boss.f = 0;
  Object.assign(g.boss, { x: 0, z: -2, state: 'move' });
  const at = bar => {
    g.boss.bar = bar;
    return C.strength(g, g.player);
  };
  assert.equal(at(2), CFG.attack.front);
  assert.equal(at(3), CFG.attack.flank);
  const h = last();
  assert.ok(until(h, 'duel', heal));
  assert.equal(h.path.length, 0);
});
const { stepWild } = await import('../boss/rules/finale.mjs');
test('失控的主根：躲開也要記一次；被打中的那一輪不另外記躲開', () => {
  for (const stay of [false, true]) {
    const g = last(),
      b = g.boss,
      p = g.player;
    Object.assign(b, { state: 'move', bar: 3, fin: { phase: 'done' } });
    Object.assign(g, { wildT: 0, wild: [], shielded: true });
    const at = { x: p.x, z: p.z },
      answers = [],
      A = {
        answer: (g0, q, r, k) => {
          answers.push(r);
          const s = g0.stats.moves[k];
          s.n++;
          s[r]++;
        },
        set() {},
      };
    for (let i = 0; i < (CFG.moves.wild.tele + 0.5) / T; i++) {
      stepWild(g, T, A);
      if (!stay) p.x = at.x + 20;
    }
    const s = g.stats.moves.wild;
    assert.equal(s.avoid, stay ? 0 : 1);
    assert.equal(s.hit > 0, stay);
    assert.equal(s.n, s.avoid + s.hit);
  }
});
// 層主 2026-12-26：原本她收招 1.4 秒後石板才亮、再 1 秒破土，正好在她的破綻中間，劍技還沒收完，看到也躲不掉
test('失控的主根：她一收招就亮，打完最長的一招還走得開', () => {
  const W = FINALE.wild,
    tele = CFG.moves.wild.tele,
    long = Math.max(...Object.values(CFG.skills).map(s => s.t));
  // 看到她收招才出手（0.25 秒），打完之後還有時間按閃避
  assert.ok(W.after + tele - (0.25 + long) >= 0.3, `只剩 ${(W.after + tele - 0.25 - long).toFixed(2)} 秒`);
  let safe = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const g = last(),
      b = g.boss,
      p = g.player,
      log = [];
    g.rnd = B_seed(seed * 97);
    Object.assign(b, { state: 'art', t: 0, dur: 9, bar: 3, hp: b.max * 0.9, move: 'endgame', target: 'player', art: null, fin: { ...b.fin, phase: 'done' } });
    Object.assign(g, { wildT: 0.5, wild: [], shielded: true });
    const A = { answer: (g0, q, r, k) => k === 'wild' && log.push(r), set() {} };
    for (let i = 0; i < 2 / T; i++) stepWild(g, T, A);
    assert.equal(g.wild.length, 0, '她出連擊時主根不隆起');
    // 收招：馬上亮
    Object.assign(b, { state: 'stagger', t: 0, dur: 2.4 });
    let t = 0;
    while (!g.wild.length && t < 3) {
      stepWild(g, T, A);
      t += T;
    }
    assert.ok(t <= W.after + 2 * T, `收招後 ${t.toFixed(2)} 秒才亮`);
    // 打完一招才走：這段時間站著不動，之後往旁邊閃 3.2 公尺
    const at = { x: p.x, z: p.z };
    for (let s = 0; s < tele + 0.2; s += T) {
      if (s > 0.25 + long + 0.1) Object.assign(p, { x: at.x + 3.2, z: at.z });
      stepWild(g, T, A);
    }
    if (!log.length) safe++;
  }
  assert.ok(safe >= 8, `12 次裡只有 ${safe} 次走得開`); // 另外兩塊是隨機的，閃過去剛好踩到不算
});
test('失控的主根：石板亮到一半她出連擊，就沉回去，不會在連擊途中破土', () => {
  const g = last(),
    b = g.boss,
    out = [],
    A = { answer: (g0, q, r, k) => out.push(k), set() {} };
  Object.assign(b, { state: 'move', bar: 3, move: 'chop', fin: { ...b.fin, phase: 'done' } });
  Object.assign(g, { wildT: 0, wild: [], shielded: true });
  g.extra.length = 0;
  const n = g.stats.moves.wild.n;
  for (let i = 0; i < (CFG.moves.wild.tele - 0.2) / T; i++) stepWild(g, T, A);
  assert.equal(g.wild.length, FINALE.wild.n);
  Object.assign(b, { state: 'art', move: 'sakura', t: 0 });
  let most = 0;
  for (let i = 0; i < 1.5 / T; i++) {
    const was = g.wild[0]?.t ?? 0;
    stepWild(g, T, A);
    most = Math.max(most, (g.wild[0]?.t ?? 0) - was);
  }
  assert.ok(most <= 0, '石板只會往下沉');
  assert.equal(g.wild.length, 0);
  assert.ok(!g.extra.some(e => e.type === 'erupt'), '連擊途中沒有破土');
  assert.deepEqual([out.length, g.stats.moves.wild.n], [0, n], '沒有破土的不記');
  // 收招之後再亮一次
  Object.assign(b, { state: 'stagger', t: 0, dur: 3 });
  for (let i = 0; i < (FINALE.wild.after + 0.05) / T; i++) stepWild(g, T, A);
  assert.equal(g.wild.length, FINALE.wild.n);
});
// boss.md §6「也會替自己身後的玩家擋下一次。這是她第一次把背留給玩家」。層主 2026-12-26：大破綻時也會來擋，不然那一幕十場只看得到一兩場
test('失控的主根：她替玩家擋第一次，露出大破綻時也會；正在出劍時不會；第二次就不擋了', () => {
  const stand = (state, shielded = false) => {
    const g = last(),
      b = g.boss,
      p = g.player,
      hits = [],
      A = { answer: (g0, q, r, k) => hits.push(k), set: (q, state, dur) => Object.assign(q, { state, dur, t: 0 }) };
    Object.assign(b, { state, t: 0, dur: 9, bar: 3, move: 'chop', fin: { ...b.fin, phase: 'done' } });
    Object.assign(g, { wildT: 0, wild: [], shielded });
    for (let i = 0; i < (CFG.moves.wild.tele + 0.1) / T; i++) stepWild(g, T, A);
    return { g, b, p, hits };
  };
  for (const state of ['move', 'recover', 'link', 'stagger']) {
    const { g, b, p, hits } = stand(state);
    assert.deepEqual([g.shielded, b.state, hits.length], [true, 'shield', 0], state);
    // 站在玩家面前，背對玩家
    assert.ok(Math.abs(C.dist(b, p) - 1.35) < 1e-6 && Math.abs(b.f - p.f) < 1e-6, state);
    assert.ok(p.safe >= 0.8, state);
  }
  for (const state of ['tele', 'strike']) {
    const { g, b, hits } = stand(state);
    assert.deepEqual([g.shielded, b.state], [false, state]);
    assert.ok(hits.length > 0, state);
  }
  const again = stand('stagger', true);
  assert.equal(again.b.state, 'stagger');
  assert.ok(again.hits.length > 0, '第二次照樣打中');
});
/* ---------- 三人小隊（boss/rules/crew.mjs） ---------- */
const crewGame = (bar, seed = 5) => {
  const g = newGame(B_seed(seed));
  for (let i = 0; i < 160; i++) step(g, T);
  for (let i = 0; i < bar; i++) C.nextBar(g);
  for (let i = 0; i < 260 && g.boss.state === 'pause'; i++) step(g, T);
  return g;
};
const B_seed = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const toDuel = (g, n = 900) => {
  g.boss.hp = g.boss.max * 0.5;
  for (let i = 0; i < n && !g.duel; i++) {
    for (const a of [g.player, g.ally, g.ally2]) {
      a.hp = 100;
      if (a.state !== 'free') Object.assign(a, { state: 'free', t: 0, tank: false });
    }
    g.boss.target = 'player';
    step(g, T);
  }
  return g;
};
test('單挑：第二、三條血各一次。亞絲娜睡著、Corin 被纏住，樹根封著砍不斷；時間到就解開', () => {
  for (const bar of [1, 2]) {
    const g = toDuel(crewGame(bar));
    assert.ok(g.duel, '沒有開始');
    for (let i = 0; i < 200 && g.boss.state === 'claim'; i++) step(g, T);
    assert.equal(g.ally.state, 'sleep');
    assert.equal(g.ally2.state, 'bound');
    assert.ok(C.asleep(g) === 1);
    assert.ok(!C.canSwitch(g));
    const was = g.ally.rootHp;
    Object.assign(g.player, { x: g.ally.x, z: g.ally.z + 1, state: 'free', hp: 100 });
    g.boss.x = 20;
    g.boss.z = -20;
    press(g, 'attack');
    for (let i = 0; i < 30; i++) step(g, T);
    assert.equal(g.ally.rootHp, was, '封著的樹根被砍斷了');
    for (let i = 0; i < 60 * 24 && g.duel; i++) {
      g.player.hp = 100;
      g.player.safe = 9;
      step(g, T);
    }
    assert.equal(g.duel, null);
    assert.equal(g.ally2.state, 'free');
    assert.equal(g.ally.state, 'sleep');
    assert.ok(!g.ally.sealed);
    assert.deepEqual(g.duelled, [bar]);
  }
});
// #836 的回饋：她舉手準備單挑時，剛用完劍技的玩家按 Switch，她會變成 stagger，兩名隊友就不會被帶走
test('單挑：她舉手的那段不能 Switch，隊友照樣被帶走', () => {
  for (const how of ['劍技剛打完', '剛擋下一劍']) {
    const g = toDuel(crewGame(1));
    assert.equal(g.boss.state, 'claim');
    for (let i = 0; i < 20; i++) step(g, T);
    if (how === '劍技剛打完')
      Object.assign(g.player, { state: 'skill', skill: 'slant', t: 0.3, hitN: C.CFG.skills.slant.hits.length, landed: 1 });
    else g.switchT = 1;
    g.cooldown = 0;
    assert.equal(C.canSwitch(g), false, how);
    press(g, 'switch');
    assert.equal(g.boss.state, 'claim', how);
    assert.equal(g.stats.switches, 0, how);
    for (let i = 0; i < 200 && g.boss.state === 'claim'; i++) step(g, T);
    assert.ok(g.duel, how + '：單挑被取消了');
    assert.equal(g.ally.state, 'sleep', how);
    assert.equal(g.ally2.state, 'bound', how);
  }
});
test('單挑時玩家倒下：Corin 掙脫，不會直接輸', () => {
  const g = toDuel(crewGame(1));
  for (let i = 0; i < 200 && g.boss.state === 'claim'; i++) step(g, T);
  g.player.hp = 1;
  g.player.safe = 0;
  for (let i = 0; i < 60 * 30 && g.player.state !== 'sleep'; i++) {
    g.player.hp = Math.min(g.player.hp, 1);
    step(g, T);
  }
  assert.equal(g.player.state, 'sleep');
  assert.equal(g.over, null);
  assert.equal(g.duel, null);
  assert.notEqual(g.ally2.state, 'bound');
});
test('殘影：有人睡著時才有；慢半拍落下，擋得住也閃得掉，不會打死人', () => {
  const g = crewGame(1);
  assert.equal(g.ghosts.length, 0);
  Object.assign(g.ally, { state: 'sleep', sleepT: 99, rootHp: 99, rootMax: 99 });
  let n = 0;
  for (let i = 0; i < 60 * 40 && n < 4; i++) {
    Object.assign(g.player, { hp: 2, safe: 0 });
    if (g.player.state === 'sleep') Object.assign(g.player, { state: 'free' });
    if (g.boss.state === 'tele' && g.boss.dur - g.boss.t < 0.1) g.player.safe = 0.2;
    if (g.ghosts.some(q => !q.done)) {
      n = g.stats.ghosts.n;
      g.player.hp = Math.min(g.player.hp, 2);
    }
    step(g, T);
    assert.ok(g.player.hp > 0);
  }
  assert.ok(g.stats.ghosts.n >= 1, '沒有殘影');
  assert.ok(CFG.ghost.delay >= 0.5);
});
test('藥水慢慢回、結晶馬上回；被打斷就沒有用掉，血滿不能用', () => {
  const g = crewGame(0),
    p = g.player,
    // 她停在遠處：只看藥效
    still = n => {
      for (let i = 0; i < n; i++) {
        Object.assign(g.boss, { state: 'recover', t: 0, dur: 99, x: 25, z: -20, bored: 0, target: 'player' });
        step(g, T);
      }
    };
  press(g, 'potion');
  still(90);
  assert.equal(g.items.potion, CFG.items.potion.n, '血滿還是喝掉了');
  p.hp = 30;
  press(g, 'potion');
  still(60 * 10);
  assert.equal(g.items.potion, CFG.items.potion.n - 1);
  assert.ok(Math.abs(p.hp - 30 - CFG.items.potion.heal * 100) < 1.5, '回到 ' + p.hp);
  p.hp = 20;
  press(g, 'crystal');
  still(45);
  assert.ok(Math.abs(p.hp - 20 - CFG.items.crystal.heal * 100) < 1.5, '結晶 ' + p.hp);
  assert.equal(g.items.crystal, 0);
  press(g, 'crystal');
  assert.equal(g.buf, null);
  p.hp = 20;
  press(g, 'potion');
  still(12);
  assert.equal(p.state, 'use');
  Object.assign(p, { state: 'stun', t: 0 });
  still(60);
  assert.equal(g.items.potion, CFG.items.potion.n - 1, '被打斷還是扣了');
});
