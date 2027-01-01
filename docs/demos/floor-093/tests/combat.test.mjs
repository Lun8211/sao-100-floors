// 基本招式、格擋、閃避、Switch、花眠、主根的規則。原本是舊正式 Demo 的測試，2026-12-24 移過來跑現在的規則。
// 改過前提的地方（規則改了，不是放寬）：隊友由一人變兩人，「沒有隊友」要兩個都不在；她的步調會讓收招長短浮動；
// 第三條血打空後改接第四階段（見 boss.test.mjs），所以拿掉「斬斷主根就贏」那一條；
// 第二條血起，血打到一定的比例會先停住，等她出完連擊（層主 2026-12-25：四招放兩招到前面的階段）。這裡測的是基本招式，
// 用的模擬玩家也是連擊加進來之前寫的，不會應付，所以先當作都出完了。連擊本身在 last-arts.test.mjs 測。
import test from 'node:test';
import assert from 'node:assert/strict';
const { CFG, SAFE, newGame, step, press, release, steer, canSwitch, strength, alone, rootAt, dist, raised } =
  await import('../boss/rules/combat.mjs');
const { seeded, person, PEOPLE } = await import('./bots.mjs');

const noArts = g => {
  for (const d of CFG.due) g.arts[d.bar + d.k] = 2;
  return g;
};
const run = (g, sec, each) => {
  for (let i = 0; i < Math.round(sec * 60) && !g.over; i++) {
    each?.(g);
    step(g, 1 / 60);
  }
  return g;
};
// 讓團長用指定的招式攻擊玩家，停在前兆剛開始
function tele(
  move,
  {
    bar = ['shadow', 'embrace'].includes(move) ? 2 : ['petal', 'dash', 'roots', 'echo'].includes(move) ? 1 : 0,
    k = 0,
    seed = 5,
    queue = [],
  } = {},
) {
  const g = noArts(newGame(seeded(seed)));
  g.boss.bar = bar;
  for (let i = 0; i < 900 && g.boss.state !== 'move'; i++) step(g, 1 / 60);
  g.boss.next = move;
  g.boss.queue = [...queue];
  g.boss.chain = queue.length ? 1 : 0;
  for (let i = 0; i < 900 && g.boss.state !== 'tele'; i++) step(g, 1 / 60);
  assert.equal(g.boss.move, move);
  if (move === 'petal') g.boss.petal.k = k;
  g.events.length = 0;
  return g;
}
const until = (g, left, each) => {
  for (let i = 0; i < 300 && g.boss.state === 'tele' && g.boss.dur - g.boss.t > left; i++) {
    each?.(g);
    step(g, 1 / 60);
  }
};
const land = (g, each) => {
  for (let i = 0; i < 300 && g.boss.state === 'tele'; i++) {
    each?.(g);
    step(g, 1 / 60);
  }
  return g;
};
const count = g => {
  const m = g.stats.moves[g.boss.move];
  return ['avoid', 'dodge', 'guard', 'parry', 'hit'].find(k => m[k]);
};
const lost = g => Math.round(100 - g.player.hp);

test('前兆時間和 boss.md 一致，而且不會因為階段或花眠縮短', () => {
  const first = ['refuse', 'wing', 'salute', 'petal', 'dash', 'roots', 'echo', 'shadow', 'embrace'];
  assert.deepEqual(Object.fromEntries(first.map(k => [k, CFG.moves[k].tele])), {
    refuse: 1.2, wing: 1, salute: 1.5, petal: 1.1, dash: 1.1, roots: 1.3, echo: 1.3, shadow: 1.7, embrace: 1.5,
  });
  for (const bar of [0, 1, 2]) {
    const g = tele('refuse', { bar });
    g.ally.state = g.ally2.state = 'gone';
    let t = 0;
    while (g.boss.state === 'tele') {
      step(g, 1 / 60);
      t += 1 / 60;
    }
    assert.ok(t >= 1.19, `第 ${bar + 1} 條血：${t}`);
  }
});
// 會主動打過來的招。靜心是等人來砍，另外測（arts.test.mjs）
// 連擊（art）不是一次前兆、一次落劍，另外在 last-arts.test.mjs 測
const HITS = [...new Set(CFG.boss.pick.slice(0, 3).flatMap(Object.keys))].filter(m => m !== 'stance' && !CFG.moves[m].art);
test('站著不動，每一招都會被打中', () => {
  for (const m of HITS) {
    const g = land(tele(m));
    assert.equal(count(g), 'hit', m);
    assert.ok(g.player.hp < 100);
  }
});
test('拒步：退到劍痕外就沒事', () => {
  const g = land(tele('refuse'), g => {
    g.input.y = -1;
  });
  assert.equal(count(g), 'avoid');
  assert.equal(lost(g), 0);
});
test('翼壓：側移躲得掉，格擋擋不住', () => {
  assert.equal(
    count(
      land(tele('wing'), g => {
        g.input.x = 1;
      }),
    ),
    'avoid',
  );
  const g = tele('wing');
  press(g, 'guard');
  land(g);
  assert.equal(count(g), 'hit');
  const d = dist(g.player, g.boss);
  run(g, 0.6);
  assert.ok(dist(g.player, g.boss) > d + 4, '會被推得很遠');
});
test('無敵時間涵蓋斬擊就閃過，太早閃會被打中', () => {
  for (const m of ['refuse', 'salute']) {
    let g = tele(m);
    until(g, 0.18);
    press(g, 'dodge', 'left');
    assert.equal(count(land(g)), 'dodge', m);
    g = tele(m);
    until(g, 0.7);
    press(g, 'dodge', 'fwd');
    assert.equal(count(land(g)), 'hit', m);
  }
});
test('彈反只在落下前約 0.25 秒內有效，更早是一般格擋', () => {
  for (const m of ['refuse', 'salute']) {
    let g = tele(m);
    until(g, 0.12);
    press(g, 'guard');
    land(g);
    assert.equal(count(g), 'parry', m);
    assert.equal(lost(g), 0);
    g = tele(m);
    until(g, 0.5);
    press(g, 'guard');
    land(g);
    assert.equal(count(g), 'guard', m);
    assert.ok(lost(g) > 0);
  }
});
test('提示到位時按格擋，早晚差 0.08 秒都算彈反', () => {
  for (const m of ['refuse', 'salute'])
    for (const off of [-0.08, 0, 0.08]) {
      const g = tele(m);
      until(g, CFG.guard.cue + off + 1 / 120);
      press(g, 'guard');
      land(g);
      assert.equal(count(g), 'parry', `${m} 差 ${off}`);
    }
});
test('點一下就放開也能彈反', () => {
  for (const m of ['refuse', 'salute']) {
    const g = tele(m);
    until(g, 0.2);
    press(g, 'guard');
    step(g, 1 / 60);
    release(g, 'guard');
    land(g);
    assert.equal(count(g), 'parry', m);
  }
  const g = tele('salute');
  until(g, 0.7);
  press(g, 'guard');
  step(g, 1 / 60);
  release(g, 'guard');
  land(g);
  assert.equal(count(g), 'hit');
  assert.ok(g.stats.lastHit.lead > 0.6, '太早放開也會記下差多少');
});
// 讓團長停在長破綻，測劍技
function open(id, d = 2) {
  const g = tele('refuse');
  Object.assign(g.boss, { state: 'stagger', t: 0, dur: 9, queue: [] });
  g.player.x = g.boss.x + Math.sin(g.boss.f) * d;
  g.player.z = g.boss.z + Math.cos(g.boss.f) * d;
  g.ally.swing = 99;
  g.boss.hp = g.boss.max;
  press(g, 'skill', id);
  return g;
}
test('劍技：擊數、倍率與總時間照設定，而且比普通攻擊痛', () => {
  for (const [id, k] of Object.entries(CFG.skills)) {
    const g = open(id);
    let t = 0;
    do {
      step(g, 1 / 60);
      t += 1 / 60;
    } while (g.player.state === 'skill' && t < 5);
    assert.ok(Math.abs(t - k.t) < 0.05, `${id} ${t}`);
    assert.equal(g.stats.skills[id].hit, k.hits.length);
    const mult = k.hits.reduce((s, h) => s + h[1], 0);
    assert.ok(Math.abs(g.stats.skills[id].dealt - ((mult * 38) / 3) * 1.5) < 0.1, id);
  }
});
test('劍技：出招到收招都不能閃、不能擋、不能接下一招', () => {
  for (const key of ['dodge', 'guard', 'attack', 'skill']) {
    const g = open('horizontal_square');
    step(g, 1 / 60);
    run(g, 1.5, g => press(g, key, key === 'skill' ? 'slant' : 'left'));
    assert.equal(g.player.state, 'skill', key);
    assert.equal(g.stats.skills.slant.n, 0);
  }
});
test('音速衝擊：5 m 外也打得到，停在劍能碰到的距離', () => {
  const g = open('sonic_leap', 6);
  run(g, 0.6);
  assert.equal(g.stats.skills.sonic_leap.hit, 1);
  const d = dist(g.player, g.boss);
  assert.ok(d > 1 && d < 2.7, `${d}`);
  const far = open('sonic_leap', 9);
  run(far, 0.6);
  assert.equal(far.stats.skills.sonic_leap.hit, 0);
});
test('劍技打中後的硬直可以 Switch，揮空或還沒打完不行', () => {
  const g = open('horizontal_square');
  g.ally.x = g.player.x + 3;
  g.ally.z = g.player.z;
  run(g, 0.6);
  assert.equal(canSwitch(g), false);
  run(g, 0.5);
  assert.equal(canSwitch(g), true);
  press(g, 'switch');
  assert.equal(g.boss.target, 'ally');
  const m = open('slant', 8);
  run(m, 0.4);
  assert.equal(canSwitch(m), false);
});
test('連招：每招前兆照舊，中間沒有破綻，打完破綻較長', () => {
  const g = tele('refuse', { bar: 1, queue: ['petal'] });
  g.player.safe = 99;
  land(g);
  run(g, 0.25);
  assert.equal(g.boss.state, 'link');
  assert.equal(strength(g, g.player), CFG.attack.front);
  for (let i = 0; i < 200 && g.boss.state !== 'tele'; i++) step(g, 1 / 60);
  assert.equal(g.boss.move, 'petal');
  let t = 0;
  while (g.boss.state === 'tele') {
    step(g, 1 / 60);
    t += 1 / 60;
  }
  assert.ok(t > 0.88, `${t}`);
  run(g, 0.25);
  assert.equal(g.boss.state, 'recover');
  assert.ok(
    g.boss.dur >= CFG.boss.after * CFG.boss.heat.recover[1] && g.boss.dur <= CFG.boss.after * CFG.boss.heat.recover[0],
    `${g.boss.dur}`,
  );
});
test('掠翼突刺：側閃躲得掉，後退躲不掉；衝過身邊後停在遠處、轉身面對玩家、光環轉暗', () => {
  for (const dir of ['left', 'right']) {
    const g = tele('dash'),
      side = dir === 'left' ? -1 : 1;
    g.ally.state = 'gone';
    until(g, 0.3);
    const b = g.boss,
      f = b.f,
      p = g.player,
      x0 = p.x,
      z0 = p.z;
    press(g, 'dodge', dir);
    land(g);
    assert.ok(['avoid', 'dodge'].includes(count(g)));
    run(g, 0.7);
    assert.ok(((p.x - x0) * Math.cos(f) - (p.z - z0) * Math.sin(f)) * side > 1.5, '閃避方向不會中途反過來');
    assert.equal(b.state, 'dim');
    const d = dist(p, b);
    assert.ok(d > 3.6 && d < 7.5, `${d}`);
    assert.ok(
      Math.abs(Math.atan2(Math.sin(b.f - Math.atan2(p.x - b.x, p.z - b.z)), Math.cos(b.f - Math.atan2(p.x - b.x, p.z - b.z)))) <
        0.2,
      '面對玩家',
    );
    press(g, 'skill', 'sonic_leap');
    run(g, 0.5);
    assert.equal(g.stats.skills.sonic_leap.hit, 1, '音速衝擊追得上');
  }
  assert.equal(
    count(
      land(tele('dash'), g => {
        g.input.y = -1;
      }),
    ),
    'hit',
  );
});
test('掠翼突刺、根潮只能格擋，不算彈反；團長之後照常行動', () => {
  for (const m of ['dash', 'roots']) {
    const g = tele(m);
    until(g, 0.12);
    press(g, 'guard');
    land(g);
    assert.equal(count(g), 'guard', m);
    run(g, 6);
    assert.ok(g.boss.teleId > 1 || g.over, `${m} 之後卡在 ${g.boss.state}`);
  }
});
test('根潮：原地一定會中，走到旁邊沒隆起的石板就沒事', () => {
  for (let s = 1; s <= 12; s++) {
    const g = tele('roots', { seed: s });
    assert.ok(raised(g.boss, g.player));
    assert.equal(count(land(g)), 'hit');
    const h = tele('roots', { seed: s });
    let t = 0;
    land(h, g => {
      g.input.x = raised(g.boss, g.player) ? 1 : 0;
      t += g.input.x / 60;
    });
    assert.equal(count(h), 'avoid');
    assert.ok(t < 0.7, `要走 ${t} 秒`);
  }
});
test('花影齊斬：第二條血 2 個分身、第三條血 3 個，全都站在玩家正面，本體的位置會變', () => {
  for (const bar of [1, 2]) {
    const seen = new Set();
    for (let s = 1; s < 30; s++) {
      const g = tele('echo', { bar, seed: s }),
        p = { ...g.player },
        f = Math.atan2(g.boss.veil.x - p.x, g.boss.veil.z - p.z);
      run(g, 0.4);
      assert.equal(g.boss.echo.length, bar + 1);
      for (const c of [g.boss, ...g.boss.echo]) {
        const o = Math.atan2(c.x - p.x, c.z - p.z) - f;
        assert.ok(Math.abs(Math.atan2(Math.sin(o), Math.cos(o))) < 1.3);
      }
      seen.add(Math.round(g.boss.goal.a));
    }
    assert.equal(seen.size, bar + 2);
  }
});
test('花影齊斬：站著被全部砍中，格擋減半；靠到本體旁邊才彈反得到，離太遠只算格擋', () => {
  const G = CFG.moves.echo,
    full = (G.dmg + G.each * 2) * CFG.boss.power[1];
  const a = land(tele('echo'));
  assert.equal(count(a), 'hit');
  assert.equal(lost(a), Math.round(full));
  const b = tele('echo');
  until(b, 0.12);
  press(b, 'guard');
  land(b);
  assert.equal(count(b), 'guard');
  assert.equal(lost(b), Math.round(full / 2));
  const c = tele('echo');
  run(c, 0.5);
  const q = c.boss;
  c.player.x = q.x + Math.sin(q.f) * 2;
  c.player.z = q.z + Math.cos(q.f) * 2;
  until(c, 0.12);
  press(c, 'guard');
  land(c);
  assert.equal(count(c), 'parry');
  assert.equal(lost(c), 0);
  run(c, 0.4);
  assert.equal(c.boss.state, 'stagger');
  assert.equal(c.boss.echo, null);
  const d = tele('echo');
  until(d, 0.2);
  press(d, 'dodge', 'left');
  land(d);
  assert.equal(count(d), 'dodge');
});
test('花影齊斬：砍散分身就少挨一劍', () => {
  const g = tele('echo');
  run(g, 0.4);
  const c = g.boss.echo[0];
  g.player.x = c.x + Math.sin(c.f) * 1.8;
  g.player.z = c.z + Math.cos(c.f) * 1.8;
  press(g, 'attack');
  run(g, 0.4);
  assert.ok(g.boss.echo[0].dead);
  assert.equal(g.boss.hp, g.boss.max);
  land(g);
  assert.equal(lost(g), Math.round((CFG.moves.echo.dmg + CFG.moves.echo.each) * CFG.boss.power[1]));
});
const shade = side => {
  for (let s = 1; s < 60; s++) {
    const g = tele('shadow', { seed: s });
    if (g.boss.veil.side === side) return g;
  }
};
test('無光之影：往她現身的另一側閃才算，站著、後退、閃錯邊、太早閃都會被打中', () => {
  for (const [side, good, bad] of [
    [1, ['right'], ['left', 'back']],
    [-1, ['left'], ['right', 'back']],
    [0, ['left', 'right'], ['back']],
  ]) {
    for (const dir of good) {
      const g = shade(side);
      until(g, 0.5);
      press(g, 'dodge', dir);
      land(g);
      assert.equal(count(g), 'dodge', side + dir);
    }
    for (const dir of bad) {
      const g = shade(side);
      until(g, 0.5);
      press(g, 'dodge', dir);
      land(g);
      assert.equal(count(g), 'hit', side + dir);
    }
    const g = shade(side);
    until(g, 1.6);
    press(g, 'dodge', good[0]);
    land(g);
    assert.equal(count(g), 'hit', '太早');
    const h = shade(side);
    land(h, g => {
      g.input.y = -1;
    });
    assert.equal(count(h), 'hit', '後退');
  }
});
test('無光之影：光熄滅 1 秒以上，踩五步，停在玩家正面的左、右或前方，現身後至少 0.6 秒才出劍', () => {
  const m = CFG.moves.shadow;
  assert.equal(m.dark, 1);
  assert.ok(m.tele - m.dark >= 0.6);
  for (let s = 1; s < 30; s++) {
    const g = tele('shadow', { seed: s }),
      q = g.boss.veil,
      side = q.side;
    let steps = 0;
    const face = () => Math.atan2(q.x - g.player.x, q.z - g.player.z);
    while (g.boss.state === 'tele' && g.boss.t < m.dark + 0.05) {
      step(g, 1 / 60);
      steps += g.events.filter(e => e.type === 'step').length;
      g.events.length = 0;
    }
    const o = Math.atan2(g.boss.x - g.player.x, g.boss.z - g.player.z) - face(),
      off = (Math.atan2(Math.sin(o), Math.cos(o)) * 180) / Math.PI;
    assert.equal(steps, m.steps);
    assert.ok(Math.abs(off) < 85, '不會繞到背後');
    assert.equal(Math.sign(Math.round(off / 40)) + 0, side);
    assert.ok(dist(g.player, g.boss) < 3.6);
  }
});
test('無光之影：可以彈反；熄燈時玩家仍以原本的方向移動', () => {
  const g = shade(1);
  until(g, 0.1);
  press(g, 'guard');
  land(g);
  assert.equal(count(g), 'parry');
  const h = shade(1),
    x = h.player.x,
    v = h.boss.veil,
    f = Math.atan2(h.player.x - v.x, h.player.z - v.z);
  h.input.x = 1;
  until(h, 0.7);
  const w = Math.atan2(h.player.x - v.x, h.player.z - v.z);
  assert.ok(Math.atan2(Math.sin(w - f), Math.cos(w - f)) > 0.2, '一直往右繞');
  void x;
  const r = shade(0);
  run(r, 4);
  assert.equal(
    r.boss.veil,
    ['shadow', 'echo'].includes(r.boss.move) && ['tele', 'strike'].includes(r.boss.state) ? r.boss.veil : null,
  );
});
test('無光之影只在第三條血出現，不會對隊友用', () => {
  assert.ok(!CFG.boss.pick[0].shadow && !CFG.boss.pick[1].shadow && CFG.boss.pick[2].shadow);
  for (const n of [0, 1]) for (const c of CFG.boss.combos[n]) assert.ok(!c.includes('shadow'));
});
test('花眠之擁：亮完前跑出根紋就沒事；站著、格擋、原地翻滾都會被纏住', () => {
  for (const key of ['back', 'left', 'right']) {
    const g = tele('embrace');
    run(g, 0.45);
    land(g, g => {
      g.input.y = key === 'back' ? -1 : 0;
      g.input.x = key === 'left' ? -1 : key === 'right' ? 1 : 0;
    });
    assert.equal(count(g), 'avoid', key);
    assert.equal(lost(g), 0);
  }
  const a = land(tele('embrace'));
  assert.equal(a.player.state, 'bound');
  assert.equal(a.boss.target, 'ally');
  assert.ok(a.player.hp > 80);
  const b = tele('embrace');
  until(b, 0.12);
  press(b, 'guard');
  land(b);
  assert.equal(b.player.state, 'bound');
  const c = tele('embrace');
  until(c, 0.2);
  press(c, 'dodge', 'left');
  land(c);
  assert.equal(c.player.state, 'bound');
});
test('花眠之擁：隊友多半在 6 秒內救回；沒人救就直接睡著；不會同時纏住兩個人', () => {
  let saved = 0;
  for (let s = 1; s <= 30; s++) {
    const g = land(tele('embrace', { seed: s }));
    assert.ok([g.player, g.ally, g.ally2].filter(a => a.state === 'bound').length <= 1);
    for (let i = 0; i < 420 && g.player.state === 'bound'; i++) step(g, 1 / 60);
    if (g.player.state === 'free') saved++;
  }
  assert.ok(saved >= 26, `30 次救回 ${saved} 次`);
  const h = land(tele('embrace')),
    busy = g => {
      for (const a of [g.ally, g.ally2]) Object.assign(a, { state: 'stun', t: 0, safe: 9 });
    };
  busy(h);
  run(h, 5.9, busy);
  assert.equal(h.player.state, 'bound');
  run(h, 0.3, busy);
  assert.equal(h.player.state, 'sleep');
  assert.equal(h.over, null);
});
test('花眠之擁：隊友被纏住時，玩家砍幾下就能救回，不算花眠', () => {
  const g = tele('embrace');
  g.boss.target = 'ally';
  g.boss.ring = { x: g.ally.x, z: g.ally.z };
  g.ally.planFor = g.boss.teleId;
  g.ally.plan = 'hit';
  g.player.x = g.ally.x + 6;
  g.player.z = g.ally.z;
  land(g, g => {
    g.boss.ring = { x: g.ally.x, z: g.ally.z };
  });
  assert.equal(g.ally.state, 'bound');
  assert.equal(g.boss.target, 'player');
  assert.equal(canSwitch(g), false);
  g.player.x = g.ally.x + 1;
  g.player.safe = 9;
  run(g, 2, g => press(g, 'attack'));
  assert.equal(g.ally.state, 'free');
  assert.equal(g.stats.rescues, 0);
  assert.equal(g.stats.unbinds, 1);
});
test('花眠之擁：間隔放三圈，每圈都有完整前兆；沒抓到人樹根照樣竄出', () => {
  const g = tele('embrace'),
    seen = [],
    out = [];
  g.events.length = 0;
  run(g, 3.2, g => {
    g.player.x = g.boss.x + 14 * Math.cos(g.time * 0.5);
    g.player.z = g.boss.z + 14 * Math.sin(g.time * 0.5);
    for (const e of g.events) {
      if (e.type === 'ring') seen.push(g.time);
      if (e.type === 'burst') out.push(g.time);
    }
    g.events.length = 0;
  });
  const E = CFG.moves.embrace;
  assert.equal(g.boss.rings.length, E.rings);
  assert.equal(out.length, E.rings);
  assert.equal(g.player.state, 'free');
  assert.equal(g.stats.moves.embrace.hit, 0);
  assert.ok(Math.abs(seen.at(-1) - seen.at(-2) - E.gap) < 0.05);
  for (let i = 1; i < out.length; i++) assert.ok(Math.abs(out[i] - out[i - 1] - E.gap) < 0.05);
});
test('花眠之擁：站在後面的圈裡一樣會被纏住，之後的圈就取消', () => {
  const g = tele('embrace');
  run(g, 1.6, g => {
    g.player.x = g.boss.rings[0].x + 5;
    g.player.z = g.boss.rings[0].z;
  });
  assert.equal(g.player.state, 'free');
  run(g, 0.8);
  assert.equal(g.player.state, 'bound');
  assert.ok(g.boss.rings[2].off);
  run(g, 1);
  assert.equal(g.stats.moves.embrace.hit, 1);
});
test('花眠之擁只在第三條血出現，有人倒下時不用', () => {
  assert.ok(!CFG.boss.pick[0].embrace && !CFG.boss.pick[1].embrace && CFG.boss.pick[2].embrace);
  for (const n of [0, 1]) for (const c of CFG.boss.combos[n]) assert.ok(!c.includes('embrace'));
});
test('第三條血：無光之影之後，兩人都醒著就一定出一次花眠之擁', () => {
  let n = 0;
  // 要打得到第三條血才算一場。2026-12-28 難度重訂之後走得到的變少（18 場裡 5 場），所以多試幾個種子，湊滿八場為止
  for (let s = 1; s <= 60 && n < 8; s++) {
    const g = noArts(newGame(seeded(s))),
      bot = person(PEOPLE.normal, seeded(s + 7777)),
      cast = [];
    let last = -1;
    while (!g.over && g.time < 900 && cast.length < 2) {
      bot(g, 1 / 60);
      step(g, 1 / 60);
      g.events.length = 0;
      const b = g.boss;
      if (b.bar === 2 && b.state === 'tele' && b.teleId !== last) {
        last = b.teleId;
        cast.push(b.move);
      }
    }
    if (cast.length === 2) {
      n++;
      assert.equal(cast[0], 'shadow', 'seed ' + s);
      assert.equal(cast[1], 'embrace', 'seed ' + s);
    }
  }
  assert.ok(n >= 8, '進到第三條血的場太少：' + n);
});
test('櫻之路：揮劍才留下軌跡，翼壓、根潮、花眠之擁不留；軌跡不扣血，最多留 36 道', () => {
  for (const m of HITS) {
    const g = tele(m);
    g.path = [];
    g.player.safe = 99;
    land(g);
    assert.equal(g.path.length, CFG.path.by.includes(m) ? 1 : 0, m);
  }
  const g = tele('refuse');
  g.player.safe = 99;
  for (let i = 0; i < 9000 && g.boss.bar === 0 && g.pathN < 40; i++) {
    g.player.safe = 99;
    step(g, 1 / 60);
  }
  assert.ok(g.path.length <= CFG.path.max);
  assert.equal(g.player.hp, 100);
});
test('櫻之路：她踩著軌跡走得比較快，玩家揮劍掃過就散，離太遠掃不到', () => {
  const pace = on => {
    const g = newGame(seeded(3));
    for (let i = 0; i < 900 && g.boss.state !== 'move'; i++) step(g, 1 / 60);
    const b = g.boss;
    b.gap = 9;
    b.next = 'refuse';
    Object.assign(b, { x: 0, z: 0 });
    Object.assign(g.player, { x: 0, z: 6 });
    g.path = on
      ? [
          {
            id: 0,
            pts: [
              { x: 0, z: -1 },
              { x: 0, z: 7 },
            ],
          },
        ]
      : [];
    const z = b.z;
    run(g, 0.3);
    return b.z - z;
  };
  assert.ok(Math.abs(pace(true) / pace(false) - CFG.path.speed) < 0.02);
  const g = newGame(seeded(3)),
    p = g.player,
    at = d => ({
      id: d,
      pts: [
        { x: p.x - 2, z: p.z + d },
        { x: p.x + 2, z: p.z + d },
      ],
    });
  for (let i = 0; i < 200; i++) step(g, 1 / 60);
  p.f = 0;
  Object.assign(g.boss, { x: p.x, z: p.z + 2 });
  g.path = [at(1), at(8)];
  press(g, 'attack');
  run(g, 0.3);
  assert.deepEqual(
    g.path.map(t => t.id),
    [8],
  );
  assert.equal(g.stats.swept, 1);
});
test('新招從第二條血才出現', () => {
  assert.ok(!CFG.boss.pick[0].echo && !CFG.boss.pick[0].dash && !CFG.boss.pick[0].roots && !CFG.boss.pick[0].petal);
  for (const c of CFG.boss.combos[0]) for (const m of c) assert.ok(CFG.boss.pick[0][m], m);
});
test('連招：彈反或 Switch 會打斷；會轉暗的招式只放最後', () => {
  const g = tele('refuse', { bar: 1, queue: ['petal'] });
  until(g, 0.12);
  press(g, 'guard');
  land(g);
  run(g, 0.25);
  assert.equal(g.boss.state, 'stagger');
  assert.equal(g.boss.queue.length, 0);
  for (const list of CFG.boss.combos) for (const c of list) assert.ok(!c.slice(0, -1).some(m => CFG.moves[m].dim), c.join());
});
test('按太早、太晚都會記下差了多少', () => {
  let g = tele('salute');
  until(g, 0.5);
  press(g, 'guard');
  land(g);
  const e = g.events.find(e => e.type === 'guard');
  assert.ok(Math.abs(e.lead - 0.5) < 0.04 && e.fresh);
  g = land(tele('salute'));
  step(g, 0.1);
  press(g, 'guard');
  const l = g.events.find(e => e.type === 'late');
  assert.ok(Math.abs(l.by - 0.1) < 0.03);
  press(g, 'guard');
  assert.equal(g.stats.timing.length, 1, '只記一次');
});
test('連點格擋碰不到彈反', () => {
  for (let s = 1; s <= 12; s++) {
    const g = tele('salute', { seed: s });
    let n = s;
    land(g, g => {
      if (++n % 8 === 0) press(g, 'guard');
      if (n % 8 === 4) release(g, 'guard');
    });
    assert.notEqual(count(g), 'parry');
  }
});
test('舉劍致意：一般格擋仍很痛，彈反換得較長破綻', () => {
  const a = tele('salute');
  press(a, 'guard');
  land(a);
  assert.ok(lost(a) >= 20);
  const b = tele('salute');
  until(b, 0.1);
  press(b, 'guard');
  land(b);
  run(b, 0.3);
  assert.equal(b.boss.state, 'stagger');
  assert.ok(b.boss.dur >= 3);
});
test('落櫻斬：只有往對的方向閃才算，方向錯了有無敵時間也會被打中', () => {
  for (let k = 0; k < 4; k++)
    for (const dir of ['left', 'right', 'back', 'fwd'])
      for (const left of [0.4, 0.15]) {
        const g = tele('petal', { k });
        until(g, left);
        press(g, 'dodge', dir);
        land(g);
        assert.equal(count(g) === 'hit', !SAFE[k].includes(dir), `方向 ${k} 往 ${dir}，剩 ${left} 秒`);
      }
});
test('落櫻斬：沒閃會被打中，前兆開始前閃的不算，格擋只能減傷，也不能彈反', () => {
  let g = tele('petal', { k: 2 });
  g.player.dodge = { dir: 'left', at: g.boss.teleAt - 0.1 };
  assert.equal(count(land(g)), 'hit');
  g = tele('petal', { k: 2 });
  until(g, 0.1);
  press(g, 'guard');
  land(g);
  assert.equal(count(g), 'guard');
  assert.ok(lost(g) > 10);
});
test('落櫻斬沒閃的時候，記得下當時在做什麼、是起手前還是起手後開始的', () => {
  const last = g => g.stats.petals.at(-1);
  // 她起手前就放了水平四方斬
  let g = tele('petal', { k: 2 });
  Object.assign(g.player, { state: 'skill', skill: 'horizontal_square', t: 0.3, hitN: 0, landed: 0 });
  land(g);
  assert.equal(last(g).was, 'skill');
  assert.ok(Math.abs(last(g).at + 0.3) < 0.05, String(last(g).at));
  // 她起手 0.3 秒之後才放
  g = tele('petal', { k: 2 });
  run(g, 0.3);
  press(g, 'skill', 'horizontal_square');
  land(g);
  assert.equal(last(g).was, 'skill');
  assert.ok(Math.abs(last(g).at - 0.3) < 0.05, String(last(g).at));
  assert.equal(last(land(tele('petal', { k: 2 }))).was, 'free');
});
test('落櫻斬：橫斬可以走遠躲開，直劈會被追上', () => {
  assert.equal(
    count(
      land(tele('petal', { k: 0 }), g => {
        g.input.y = -1;
      }),
    ),
    'avoid',
  );
  assert.equal(
    count(
      land(tele('petal', { k: 1 }), g => {
        g.input.y = -1;
      }),
    ),
    'hit',
  );
});
test('先按空白鍵、0.1 秒內補方向也算', () => {
  const g = tele('petal', { k: 3 });
  until(g, 0.3);
  press(g, 'dodge', 'back');
  step(g, 0.05);
  steer(g, 'right');
  land(g);
  assert.equal(count(g), 'dodge');
});
test('落櫻斬從第二條血才出現，不會對隊友用', () => {
  for (let s = 1; s <= 6; s++) {
    const g = newGame(seeded(s)),
      bot = person(PEOPLE.skilled, seeded(s));
    while (!g.over && g.time < 300) {
      bot(g, 1 / 60);
      step(g, 1 / 60);
      for (const e of g.events)
        if (e.type === 'tele' && e.move === 'petal') {
          assert.ok(g.boss.bar >= 1);
          assert.equal(g.boss.target, 'player');
        }
      g.events.length = 0;
    }
  }
});
test('Switch：格擋成功後可以用，離太遠或冷卻中不行', () => {
  const g = tele('refuse');
  assert.equal(canSwitch(g), false);
  press(g, 'guard');
  land(g);
  release(g, 'guard');
  assert.equal(canSwitch(g), true);
  const far = [g.ally, g.ally2].map(a => ({ x: a.x, z: a.z }));
  for (const a of [g.ally, g.ally2]) Object.assign(a, { x: g.player.x + 10.5, z: g.player.z });
  assert.equal(canSwitch(g), false);
  [g.ally, g.ally2].forEach((a, i) => Object.assign(a, far[i]));
  press(g, 'switch');
  assert.equal(g.boss.target, 'ally');
  assert.equal(g.ally.tank, true);
  g.player.hp = 50;
  run(g, 2);
  assert.ok(g.player.hp > 55, '換人後會回復');
  for (let i = 0; i < 900 && g.ally.tank; i++) step(g, 1 / 60);
  assert.equal(g.boss.target, 'player');
  g.switchT = 1;
  assert.equal(canSwitch(g), false, '冷卻中');
});
test('Switch：光環轉暗時可以用，側面傷害比正面高', () => {
  const g = tele('wing');
  land(g, g => {
    g.input.x = 1;
  });
  g.input.x = 0;
  run(g, 0.3);
  assert.equal(g.boss.state, 'dim');
  assert.equal(canSwitch(g), true);
  press(g, 'switch');
  const b = g.boss;
  b.state = 'move';
  g.player.x = b.x + Math.sin(b.f) * 2;
  g.player.z = b.z + Math.cos(b.f) * 2;
  const front = strength(g, g.player);
  g.player.x = b.x - Math.sin(b.f) * 2;
  g.player.z = b.z - Math.cos(b.f) * 2;
  assert.ok(strength(g, g.player) >= front * 4);
});
test('不退：隊友不在 10 m 內，格擋的擊退加倍', () => {
  const push = far => {
    const g = tele('refuse');
    if (far) g.ally.state = g.ally2.state = 'gone';
    assert.equal(alone(g), far);
    press(g, 'guard');
    until(g, 0);
    return g.player.knock.left;
  };
  assert.ok(Math.abs(push(true) / push(false) - 2) < 0.15);
});
test('花眠：致命傷停在 1，隊友會來救；三人都睡著就輸', () => {
  const g = tele('salute');
  g.player.hp = 5;
  land(g);
  assert.equal(g.player.state, 'sleep');
  assert.equal(g.player.hp, 1);
  assert.equal(g.boss.target, 'ally');
  assert.equal(g.ally.hp, 100, '同一擊不會連帶打到隊友');
  let saved = 0;
  for (let s = 1; s <= 30; s++) {
    const g = tele('salute', { seed: s });
    g.player.hp = 5;
    land(g);
    for (let i = 0; i < 1200 && g.player.state === 'sleep' && !g.over; i++) step(g, 1 / 60);
    if (!g.over && g.player.state !== 'sleep') saved++;
  }
  assert.ok(saved >= 24, `第一次睡著，30 次救回 ${saved} 次`);
  const h = tele('salute');
  for (const a of [h.ally, h.ally2]) Object.assign(a, { state: 'sleep', sleepT: 9 });
  h.player.hp = 5;
  land(h);
  assert.equal(h.over, 'lose');
});
test('隊友睡著：20 秒內斬斷樹根可以救回，逾時就沉進根壁', () => {
  const make = () => {
    const g = newGame(seeded(3));
    Object.assign(g.ally, { state: 'sleep', sleepT: 20, rootHp: 50, rootMax: 50, x: g.player.x, z: g.player.z + 1 });
    g.ally2.state = 'gone';
    g.boss.state = 'root';
    g.boss.dur = 99;
    return g;
  };
  const a = run(make(), 3, g => press(g, 'attack'));
  assert.equal(a.ally.state, 'free');
  const b = run(make(), 21);
  assert.equal(b.ally.state, 'gone');
  assert.equal(canSwitch(b), false);
});
test('主根：第一、二條血見底也鎖血，停 12 秒；逾時 20 秒後再浮起、不回血；斬斷才進下一條', () => {
  for (const bar of [0, 1]) {
    const hitTo = (g, ok) => {
      for (let i = 0; i < 1800 && !ok(); i++) {
        const b = g.boss,
          q = b.state === 'root' ? rootAt(b) : { x: b.x + Math.sin(b.f + 1.8) * 1.6, z: b.z + Math.cos(b.f + 1.8) * 1.6 };
        g.player.x = q.x;
        g.player.z = q.z;
        g.player.safe = 99;
        press(g, 'attack');
        step(g, 1 / 60);
      }
    };
    const g = tele('refuse', { bar });
    g.ally.state = 'gone';
    g.boss.hp = 1;
    hitTo(g, () => g.boss.locked);
    assert.deepEqual([g.boss.bar, g.boss.state, g.boss.hp, g.boss.dur], [bar, 'root', 1, 12], `第 ${bar + 1} 條血見底`);
    const away = () => {
      g.player.x = 0;
      g.player.z = 25;
      g.player.safe = 99;
    };
    away();
    g.buf = null;
    run(g, 12.2, away);
    assert.notEqual(g.boss.state, 'root');
    assert.equal(g.boss.hp, 1);
    assert.equal(g.boss.bar, bar);
    const t = g.time;
    for (let i = 0; i < 1800 && g.boss.state !== 'root'; i++) {
      away();
      step(g, 1 / 60);
    }
    assert.ok(g.time - t >= 16 && g.time - t < 26, `${g.time - t}`);
    assert.equal(g.boss.hp, 1);
    hitTo(g, () => g.boss.bar > bar || g.over);
    assert.equal(g.over, null);
    assert.equal(g.boss.bar, bar + 1);
    assert.equal(g.boss.locked, false);
    assert.equal(g.boss.hp, CFG.boss.hp[bar + 1]);
  }
});
test('跑步：往前與左右快 1.5 倍；後退、格擋、攻擊中不加速', () => {
  const path = (x, y, run, act) => {
    const g = newGame(seeded(3));
    Object.assign(g.player, { x: 0, z: 8 });
    g.boss.x = g.boss.z = 0;
    g.ally.x = 25;
    if (act) press(g, act);
    step(g, 1 / 60);
    const at = { ...g.player };
    Object.assign(g.input, { x, y, run });
    for (let i = 0; i < 12; i++) step(g, 1 / 60);
    return Math.hypot(g.player.x - at.x, g.player.z - at.z);
  };
  for (const [x, y, k] of [
    [1, 0, CFG.player.run],
    [-1, 0, CFG.player.run],
    [0, 1, CFG.player.run],
    [0, -1, 1],
  ])
    assert.ok(Math.abs(path(x, y, true) / path(x, y, false) - k) < 0.02, `${x},${y}`);
  for (const act of ['guard', 'attack']) assert.ok(Math.abs(path(1, 0, true, act) / path(1, 0, false, act) - 1) < 1e-9, act);
});
