// 48 人攻略組的規則（boss/rules/raid.mjs）：編制、輪替、接不接得住、樁、救人、衝進去、十二樁
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
const C = await import('../boss/rules/combat.mjs'),
  { brunt, drop, squadOf, fit, rollcall } = await import('../boss/rules/raid.mjs'),
  { RAID } = await import('../boss/rules/harm.mjs'),
  { stepRaid } = await import('../boss/rules/raid.mjs'),
  { boost } = await import('../boss/rules/base.mjs'),
  { haunted } = await import('../boss/rules/crew.mjs'),
  { fall } = await import('../boss/rules/fallen.mjs'),
  { play, PEOPLE } = await import('./finale-bots.mjs');
const { CFG, newGame, asleep } = C,
  was = CFG.raid.on;
after(() => (CFG.raid.on = was));
const start = (o = {}) => {
  CFG.raid.on = true;
  let s = 3;
  const g = newGame(() => (s = (s * 16807) % 2147483647) / 2147483647);
  CFG.raid.on = was;
  Object.assign(g.boss, { state: 'move', t: 0, dur: 9, x: 0, z: 0, ...o });
  g.extra.length = 0;
  return g;
};
const run = (g, sec) => {
    for (let i = 0; i < sec * 60; i++) stepRaid(g, 1 / 60, RAID);
  },
  seen = (g, type) => g.extra.filter(e => e.type === type);

test('沒有打開就沒有攻略組，三個人的規則不變', () => {
  assert.equal(CFG.raid.on, false);
  const g = newGame(() => 0.5);
  assert.equal(g.raid, undefined);
  assert.equal(g.boss.hp, CFG.boss.hp[0]);
});

test('四十八人：玩家這一組六個，盾衛三組、斬擊兩組、突刺一組、支援一組（boss.md §7）', () => {
  const { squads, men } = start().raid,
    n = k => squads.filter(s => s.kind === k).length;
  assert.equal(men.length + 3, 48);
  assert.deepEqual([n('shield'), n('slash'), n('thrust'), n('aid')], [3, 2, 1, 1]);
  assert.ok(squads.filter(s => s.id !== 'own').every(s => s.men.length === 6));
  assert.equal(squadOf({ squads }, 'own').men.length, 3);
});

test('有人接住她的大招，身後的人就沒事；沒有人接，前排的盾衛頂幾次就換手', () => {
  const g = start({ bar: 2 }),
    R = g.raid,
    { wear } = CFG.raid.shield;
  CFG.raid.shield.wear = [0, 0, 0];
  for (const got of ['parry', 'guard']) brunt(g, 'aurora', got);
  assert.equal(R.stats.blocks, 0);
  assert.equal(asleep(g), 0);
  for (let i = 0; i < CFG.raid.shield.holds; i++) brunt(g, 'aurora', 'hit');
  assert.equal(R.stats.blocks, CFG.raid.shield.holds);
  assert.equal(asleep(g), 0);
  assert.notEqual(squadOf(R, 'shield1').job, 'front');
  // 換手的空檔沒有人頂
  brunt(g, 'aurora', 'hit');
  assert.equal(asleep(g), CFG.raid.brunt.aurora.n);
  run(g, CFG.raid.shield.swap + 0.1);
  assert.equal(R.front, 'shield2');
  assert.equal(squadOf(R, 'shield2').job, 'front');
  CFG.raid.shield.wear = wear;
});

test('每睡一個人亮一根樁，她的傷害多 3%，殘影也跟著出現', () => {
  const g = start({ bar: 1 });
  assert.equal(boost(g), 1);
  assert.equal(haunted(g, 'refuse'), false);
  drop(g, 3);
  assert.equal(asleep(g), 3);
  assert.ok(Math.abs(boost(g) - (1 + 3 * CFG.sleep.power)) < 1e-9);
  assert.equal(haunted(g, 'refuse'), true);
  assert.equal(rollcall(g.raid).asleep, 3);
  assert.equal(seen(g, 'raidSleep').length, 3);
});

test('支援組會把人救醒；同一個人每多睡一次，救得越久', () => {
  const time = times => {
    const g = start();
    drop(g, 1);
    g.raid.men.find(m => m.down).times = times;
    let t = 0;
    while (asleep(g) && t < 60) {
      stepRaid(g, 1 / 60, RAID);
      t += 1 / 60;
    }
    return t;
  };
  const [a, b] = [time(1), time(2)];
  assert.ok(a < 9, `${a.toFixed(1)} 秒`);
  assert.ok(b > a + 1, `${a.toFixed(1)} → ${b.toFixed(1)} 秒`);
});

test('二十秒沒有人來，沉進根壁，樁一直亮著；她停下劍的時候全部醒來', () => {
  const g = start(),
    R = g.raid;
  for (const s of R.squads) if (['aid', 'slash1', 'slash2'].includes(s.id)) s.men.forEach(i => (R.men[i].down = 'gone'));
  // 上面那十八個人只是用來讓沒有人能去救，不算進樁裡
  R.lit = 0;
  drop(g, 1);
  run(g, CFG.sleep.time + 0.2);
  assert.equal(R.stats.gone, 1);
  assert.equal(R.lit, 1);
  Object.assign(g.boss, { state: 'cough' });
  stepRaid(g, 1 / 60, RAID);
  assert.equal(R.men.filter(m => m.down).length, 0);
  assert.ok(R.squads.every(s => s.job === 'watch'));
});

test('十二根樁全亮：剩下的人一起睡著，戰敗', () => {
  const g = start({ bar: 1 });
  drop(g, 11);
  stepRaid(g, 1 / 60, RAID);
  assert.equal(g.over, null);
  drop(g, 1);
  stepRaid(g, 1 / 60, RAID);
  assert.equal(g.over, 'lose');
  assert.equal(g.why, 'twelve');
});

test('只在破綻時衝進去，一次一組、輪流；不會打空她的血條', () => {
  const g = start(),
    R = g.raid,
    ids = [];
  run(g, 12);
  assert.equal(R.stats.charges, 0);
  for (let k = 0; k < 3; k++) {
    Object.assign(g.boss, { state: 'stagger', t: 0, dur: 9 });
    run(g, 3);
    Object.assign(g.boss, { state: 'move' });
    run(g, 6);
  }
  for (const e of seen(g, 'raidJob')) if (e.job === 'charge') ids.push(e.id);
  assert.deepEqual(ids, ['slash1', 'thrust', 'slash2']);
  g.boss.hp = 4;
  Object.assign(g.boss, { state: 'stagger', t: 0, dur: 9 });
  run(g, 40);
  assert.ok(g.boss.hp >= 1);
});

test('主根浮起：斬擊與突刺一起砍，最後一刀留給玩家這一隊', () => {
  const g = start({ state: 'root', dur: 12, rootHp: 60, rootMax: 60 });
  run(g, 11);
  assert.ok(g.boss.rootHp < 5 && g.boss.rootHp >= 1, String(g.boss.rootHp));
  assert.deepEqual([...new Set(seen(g, 'raidGash').map(e => e.id))].sort(), ['slash1', 'slash2', 'thrust']);
});

test('單挑與立誓「不以眾凌寡」時不插手', () => {
  const charges = o => {
    const g = start({ state: 'stagger', dur: 9 });
    Object.assign(g, o);
    run(g, 8);
    return g.raid.stats.charges;
  };
  assert.equal(charges({}), 1);
  assert.equal(charges({ duel: { t: 0 } }), 0);
  assert.equal(charges({ oath: { id: 'crowd', broken: false } }), 0);
});

test('一整場打下來，名單與樁數對得起來', () => {
  CFG.raid.on = true;
  const g = play(PEOPLE.novice, 41, 400, g => {
    let t = 0;
    Object.defineProperty(g, 'time', {
      get: () => t,
      set(v) {
        t = v;
        if (g.boss.bar > 2) return;
        assert.equal(g.raid.lit, g.raid.men.filter(m => m.down).length);
        assert.ok(g.raid.squads.every(s => fit(g.raid, s) >= 0 && s.t >= 0));
      },
    });
  });
  CFG.raid.on = was;
  assert.ok(g.raid.stats.charges > 3 && g.raid.stats.slept > 2);
});

test('盾衛接 Switch：亞絲娜、Corin 之後輪到他們；她的劍落在盾上，撐不住就倒下兩個、換一組', () => {
  const g = start({ bar: 1 }),
    w = g.wall;
  Object.assign(g.player, { x: 0, z: 2.6 });
  Object.assign(g.ally, { x: 4, z: 3 });
  Object.assign(g.ally2, { x: -4, z: 3 });
  run(g, 1);
  assert.ok(w.up);
  const order = [];
  for (let i = 0; i < 4; i++) {
    const a = C.partner(g);
    order.push(a.who);
    g.relay.last = a.who;
  }
  assert.deepEqual(order, ['ally', 'ally2', 'wall', 'ally']);
  g.duel = { t: 0 };
  g.relay.last = 'ally2';
  assert.equal(C.partner(g).who, 'ally', '單挑時盾衛進不來');
  g.duel = null;
  Object.assign(w, { tank: true, tankT: 5 });
  g.boss.target = 'wall';
  assert.equal(C.tanker(g), w);
  fall(g, w);
  assert.equal(g.boss.target, 'player');
  assert.equal(g.raid.men.filter(m => m.down).length, 2);
  assert.equal(C.tanker(g), null);
  assert.equal(w.up, false);
});

test('玩家這一隊全倒：盾衛頂著，支援組來救，不會馬上戰敗', () => {
  const g = start({ bar: 1 });
  run(g, 1);
  for (const a of [g.ally, g.ally2, g.player]) fall(g, a);
  assert.equal(g.over, null);
  assert.equal(g.boss.target, 'wall');
  // 照整場的每一步走，她也會繼續出劍
  let t = 0;
  while (!C.party(g).some(C.awake) && !g.over && t < 20) {
    C.step(g, 1 / 60);
    t += 1 / 60;
  }
  assert.equal(g.over, null);
  assert.ok(t < 14, `${t.toFixed(1)} 秒才有人醒來`);
});
