// 主線：第 1 章三劍的教學（quest/lesson.mjs）、第 2 章換花燈（quest/marks.mjs）、任務進度（quest/main.mjs，存檔用共用的任務日誌）
import test from 'node:test';
import assert from 'node:assert/strict';
const { C } = await import('./finale-bots.mjs'),
  { CFG } = C,
  D = await import('../road/duel.mjs'),
  { createLesson, LESSON, dodged, ANGLE } = await import('../quest/lesson.mjs'),
  { createStory, STEPS, BUILT, QUEST, FLOOR } = await import('../quest/main.mjs'),
  { SAFE, DIRS } = await import('../rules/config.mjs');
D.setup(CFG);
const T = 1 / 60,
  WAYS = ['left', 'right', 'back', 'fwd'],
  // 種子小的時候，前幾個數都很小，先轉幾次
  seeded = s => {
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    r(), r(), r();
    return r;
  };

// 開始一次練習：玩家站在她面前三公尺。act(g, her, 事件) 每一格呼叫
function lesson({ seed = 5, more = false, act = () => {}, sec = 90, limit } = {}) {
  const g = D.newWalk(seeded(seed)),
    L = createLesson({ home: { x: 0, z: 0 }, rnd: seeded(seed) }),
    log = [];
  g.foes = [];
  g.shades = [];
  Object.assign(g.player, { x: 0, z: 3 });
  L.start(g, { x: 0, z: 0, f: 0 }, more);
  for (let i = 0; i < sec * 60 && (L.on || !i); i++) {
    act(g, L.her, log);
    D.step(g, T, limit);
    log.push(...g.events.splice(0).map(e => ({ ...e, at: g.time })));
  }
  return { g, L, log, teach: log.filter(e => e.type === 'teach') };
}
// 看到縫之後 react 秒，往 way(k) 閃
const player = (way, react = 0.5) => {
  let seen = -1;
  return (g, her) => {
    if (her.state === 'tele' && her.t > react && seen !== her.teleId) {
      seen = her.teleId;
      const w = way(her.k);
      if (w) D.press(g, 'dodge', w);
    }
  };
};

test('三劍的順序是一橫、一直、一斜；斜的兩個方向都會出現', () => {
  const slants = new Set();
  for (let seed = 1; seed < 40; seed++) {
    const { teach, L } = lesson({ seed, act: player(k => SAFE[k][0]) }),
      kinds = teach.filter(e => e.step === 'tele').map(e => e.k);
    assert.equal(kinds.length, 3);
    assert.deepEqual(kinds.slice(0, 2), [0, 1]);
    slants.add(kinds[2]);
    assert.equal(teach.at(-1).step, 'done');
    assert.equal(teach.at(-1).misses, 0);
    assert.equal(L.on, false);
  }
  assert.deepEqual([...slants].sort(), [2, 3]);
});
test('閃法和團長的落櫻斬一樣：每個方向的縫，只有該閃的那一邊閃得開', () => {
  for (let k = 0; k < 4; k++)
    for (const w of WAYS) {
      const her = { x: 0, z: 0, teleAt: 1 };
      assert.equal(dodged(k, { x: 0, z: 3, dodge: { dir: w, at: 1.5 } }, her), SAFE[k].includes(w), `${DIRS[k]} 往 ${w}`);
      assert.equal(dodged(k, { x: 0, z: 3, dodge: { dir: w, at: 0.5 } }, her), false, '前兆開始之前閃的不算');
    }
  assert.equal(ANGLE.length, 4);
});
test('閃錯不扣血，同一劍再揮一次，直到閃過', () => {
  let tries = 0;
  const { g, teach } = lesson({ act: player(k => (++tries <= 2 ? (k === 0 ? 'left' : 'fwd') : SAFE[k][0])) }),
    cuts = teach.filter(e => e.step === 'cut');
  assert.equal(g.player.hp, g.player.max);
  assert.notEqual(g.player.state, 'down');
  assert.deepEqual(cuts.map(e => [e.k, e.ok]).slice(0, 3), [
    [0, false],
    [0, false],
    [0, true],
  ]);
  assert.equal(cuts.filter(e => e.ok).length, 3);
  assert.equal(teach.at(-1).misses, 2);
});
test('只是走開、格擋或站著不動都不算閃開', () => {
  for (const act of [
    () => {},
    g => D.press(g, 'guard'),
    (g, her) => Object.assign(g.input, { x: her.state === 'tele' ? 1 : 0, y: 0 }),
  ]) {
    const { g, teach } = lesson({ act, sec: 25 }),
      cuts = teach.filter(e => e.step === 'cut');
    assert.ok(cuts.length >= 4);
    // 往旁邊走繞著她轉，距離不變，所以連第一劍都過不了
    assert.ok(cuts.every(e => !e.ok));
    assert.equal(g.player.hp, g.player.max);
  }
});
test('前兆至少 0.8 秒，看到縫之後慢慢反應也來得及', () => {
  assert.ok(LESSON.tele >= 0.8 && LESSON.quick >= 0.8);
  const { teach } = lesson({ act: player(k => SAFE[k][0], 1.6) });
  assert.equal(teach.at(-1).step, 'done');
  assert.equal(teach.at(-1).misses, 0);
});
test('他的劍砍不到她，她不會倒下；提醒看花瓣', () => {
  const { g, teach } = lesson({
    sec: 20,
    act: g => {
      D.press(g, 'attack');
    },
  });
  assert.ok(teach.some(e => e.step === 'struck'));
  assert.equal(g.shade?.hp, undefined);
});
test('走遠了練習就停，鏡頭放開；她不會離開練習的位置太遠', () => {
  let far = 0;
  const { g, L, teach } = lesson({
    sec: 30,
    act: (g, her) => {
      Object.assign(g.input, { x: 0, y: -1, run: true });
      far = Math.max(far, Math.hypot(her.x, her.z));
    },
  });
  assert.equal(teach.at(-1).step, 'left');
  assert.equal(L.on, false);
  assert.equal(D.locked(g), false);
  assert.ok(far <= LESSON.roam + LESSON.step);
});
test('她走不過去、他又不過來：提醒一次，不會一直催', () => {
  const { teach } = lesson({
    sec: 12,
    act: g => {
      Object.assign(g.player, { x: 0, z: 10.5 });
    },
  });
  assert.equal(teach.filter(e => e.step === 'far').length, 1);
  assert.ok(!teach.some(e => e.step === 'tele'));
});
test('之後再來練習：四個方向各一次，前兆短一點', () => {
  const { teach } = lesson({ more: true, act: player(k => SAFE[k][0]) }),
    kinds = teach.filter(e => e.step === 'tele').map(e => e.k);
  assert.deepEqual([...kinds].sort(), [0, 1, 2, 3]);
  const at = teach.filter(e => e.step !== 'done'),
    lead = at[1].at - at[0].at;
  assert.ok(Math.abs(lead - LESSON.quick) < 0.05, String(lead));
});

/* ---------- 換花燈 ---------- */
const { MARKS, BOX, HOMES, createRound, pathOf } = await import('../quest/marks.mjs');
test('四扇窗照順序換，記號對了才裝得進去；拿錯不影響進度', () => {
  const r = createRound();
  for (const [i, h] of HOMES.entries()) {
    assert.equal(r.at, i);
    assert.equal(r.home.id, h.id);
    const right = BOX.indexOf(h.mark);
    for (const [k, c] of r.cells().entries()) if (c.full && k !== right) assert.equal(r.take(k), 'wrong');
    assert.equal(r.at, i, '拿錯了還是同一扇');
    assert.equal(r.take(right), 'right');
    assert.equal(r.cells()[right].full, false);
    assert.equal(r.take(right), 'empty', '空的那一格不能再拿');
  }
  assert.equal(r.done, true);
  assert.equal(r.home, null);
  assert.equal(r.cells().filter(c => c.full).length, BOX.length - HOMES.length);
});
test('記號都不一樣，箱子裡找得到每一扇窗的記號，而且都在框裡', () => {
  assert.equal(new Set(BOX).size, BOX.length);
  for (const h of HOMES) assert.equal(BOX.filter(m => m === h.mark).length, 1);
  const seen = new Set(BOX.map(m => pathOf(m)));
  assert.equal(seen.size, BOX.length);
  for (const m of BOX) for (const l of MARKS[m]) assert.ok(l.every(v => v >= 0 && v <= 1), m);
});
test('重新整理後接著走，換好的那幾格是空的', () => {
  const r = createRound();
  r.skip(2);
  assert.equal(r.home.id, 'granny');
  assert.equal(r.cells().filter(c => !c.full).length, 2);
});

/* ---------- 進度 ---------- */
const shelf = (seed = {}) => {
  const m = new Map(Object.entries(seed));
  return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
};
test('步驟照順序走，做到第幾步就停在第幾步', async () => {
  const s = await createStory({ memory: true }).ready;
  assert.equal(STEPS.length, 12);
  assert.equal(s.next, 'take-oath');
  assert.equal(s.done('read-petals'), false, '不能跳步');
  assert.equal(s.done('take-oath'), true);
  assert.equal(s.done('take-oath'), false, '同一步不能做兩次');
  for (let i = 1; i < BUILT; i++) assert.equal(s.done(STEPS[i]), true);
  assert.equal(s.at, BUILT);
  assert.equal(s.next, null, '後面還沒有做');
  assert.equal(s.done(STEPS[BUILT]), false, '還沒有做的步驟不能完成');
  assert.ok(STEPS.every((id, i) => s.passed(id) === i < BUILT));
});
test('重新打開網頁，從上次做到的地方接著做', async () => {
  const storage = shelf(),
    a = await createStory({ storage }).ready;
  a.done('take-oath');
  await new Promise(r => setTimeout(r, 20));
  const saved = JSON.parse(storage.m.get('aincrad-quest-log.v1'));
  assert.equal(Object.keys(saved.quests).length, 1);
  assert.equal(Object.values(saved.quests)[0].done, 1);
  const b = await createStory({ storage }).ready;
  assert.equal(b.next, 'read-petals');
  // 別的樓層的任務紀錄不能被洗掉
  const other = { version: saved.version, quests: { ...saved.quests, 'f7/else': { done: 2, claimed: false } } };
  storage.m.set('aincrad-quest-log.v1', JSON.stringify(other));
  const c = await createStory({ storage }).ready;
  c.done('read-petals');
  await new Promise(r => setTimeout(r, 20));
  const after = JSON.parse(storage.m.get('aincrad-quest-log.v1')).quests;
  assert.deepEqual(after['f7/else'], { done: 2, claimed: false });
  assert.equal(FLOOR, 93);
  assert.ok(QUEST);
});
test('日誌還沒載完就走的步驟，載完後補寫；載不到也能玩', async () => {
  const storage = shelf(),
    s = createStory({ storage });
  assert.equal(s.done('take-oath'), true);
  await s.ready;
  await new Promise(r => setTimeout(r, 20));
  assert.equal(s.next, 'read-petals');
  assert.equal(Object.values(JSON.parse(storage.m.get('aincrad-quest-log.v1')).quests)[0].done, 1);
  const warn = console.warn;
  console.warn = () => {};
  const lost = await createStory({ load: () => Promise.reject(new Error('沒有網路')) }).ready;
  console.warn = warn;
  assert.equal(lost.next, 'take-oath');
  assert.equal(lost.done('take-oath'), true);
});
test('從頭再走一次：這次遊玩從第一步開始，存檔不會退回去', async () => {
  const storage = shelf(),
    s = await createStory({ storage }).ready;
  s.done('take-oath');
  s.done('read-petals');
  await new Promise(r => setTimeout(r, 20));
  s.replay();
  assert.equal(s.next, 'take-oath');
  assert.equal(s.done('take-oath'), true);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(Object.values(JSON.parse(storage.m.get('aincrad-quest-log.v1')).quests)[0].done, 2);
  assert.equal((await createStory({ storage }).ready).at, 2);
});
test('檢查用的入口不寫玩家的存檔；存檔壞掉時保留原檔', async () => {
  const storage = shelf(),
    s = await createStory({ memory: true, storage }).ready;
  s.done('take-oath');
  await new Promise(r => setTimeout(r, 20));
  assert.equal(storage.m.size, 0);
  const bad = shelf({ 'aincrad-quest-log.v1': '{壞掉' }),
    t = await createStory({ storage: bad }).ready;
  t.done('take-oath');
  await new Promise(r => setTimeout(r, 20));
  assert.equal(bad.m.get('aincrad-quest-log.v1'), '{壞掉');
  assert.equal(t.next, 'read-petals');
});

// 第 2 章的位置從真正的房子裡挑。這是 2026-12-28 南街兩側與西巷北側的房子 [x, z, 寬, 深, 面向, 哪一種, 高的倍率]
const HOUSES = [
  [-11.8, 363.5, 13, 9, 1.571, 1, 1.074], [-11.8, 375.773, 9, 9, 1.571, 0, 1.056], [-11.8, 385.198, 9, 9, 1.571, 0, 1.03],
  [-11.3, 395.48, 10, 8, 1.571, 3, 1.056], [-11.8, 405.795, 9, 9, 1.571, 2, 0.98], [-11.8, 417.826, 13, 9, 1.571, 1, 1.156],
  [-11.3, 429.824, 10, 8, 1.571, 3, 0.951], [-11.8, 440.34, 9, 9, 1.571, 2, 1.031], [-11.8, 450.594, 9, 9, 1.571, 2, 1.029],
  [-11.8, 461.916, 13, 9, 1.571, 1, 1.143], [-11.8, 474.209, 9, 9, 1.571, 0, 0.943], [-11.8, 485.872, 13, 9, 1.571, 1, 1.111],
  [-11.8, 497.739, 9, 9, 1.571, 0, 1.062], [11.3, 362, 10, 8, -1.571, 3, 0.948], [11.8, 372.366, 9, 9, -1.571, 2, 1.072],
  [11.8, 382.539, 9, 9, -1.571, 2, 0.98], [11.8, 392.193, 9, 9, -1.571, 2, 1.042], [11.8, 401.394, 9, 9, -1.571, 0, 0.938],
  [11.8, 412.648, 13, 9, -1.571, 1, 0.961], [11.8, 426.196, 13, 9, -1.571, 1, 1.018], [11.8, 437.618, 9, 9, -1.571, 2, 0.987],
  [11.3, 447.435, 10, 8, -1.571, 3, 1.035], [11.8, 457.845, 9, 9, -1.571, 2, 0.943], [11.3, 467.768, 10, 8, -1.571, 3, 1.058],
  [11.3, 478.246, 10, 8, -1.571, 3, 1.034], [11.8, 508.939, 13, 9, -1.571, 1, 1.102], [-94.5, 309.2, 9, 9, 0, 0, 0.937],
  [-82.72, 309.2, 13, 9, 0, 1, 0.961], [-69.039, 309.2, 13, 9, 0, 1, 0.958], [-56.358, 309.7, 10, 8, 0, 3, 1.047],
  [-46.471, 309.2, 9, 9, 0, 0, 1.037], [-36.73, 309.2, 9, 9, 0, 0, 1.053],
];
const { placeStreet } = await import('../quest/street-map.mjs'),
  { doorOf } = await import('../scene/house-front.mjs'),
  { LAMPS, TREES } = await import('../scene/castle-map.mjs'),
  THINGS = [...LAMPS, ...TREES];
test('五扇窗都在自己那棟房子的牆上：不蓋到門，也不超出牆角；前面沒有街燈擋著', () => {
  const p = placeStreet(HOUSES, THINGS),
    all = { hut: p.HUT_WINDOW, ...p.WINDOWS },
    used = new Set();
  for (const [id, w] of Object.entries(all)) {
    const h = HOUSES.find(h => Math.hypot(doorOf(h).x - w.door.x, doorOf(h).z - w.door.z) < 0.01),
      along = Math.hypot(w.x - w.door.x, w.z - w.door.z);
    assert.ok(h, id);
    assert.ok(!used.has(h), id + ' 和別人同一棟');
    used.add(h);
    assert.ok(along - w.wide / 2 > 1.49, `${id} 蓋到門框`);
    assert.ok(along + w.wide / 2 < h[2] / 2 - 0.2, `${id} 超出牆角`);
    for (const [x, z] of THINGS) {
      const out = (x - w.x) * Math.sin(w.ry) + (z - w.z) * Math.cos(w.ry),
        off = Math.abs((x - w.x) * Math.cos(w.ry) - (z - w.z) * Math.sin(w.ry));
      assert.ok(out < 0 || out > 3.5 || off > w.wide / 2 + 0.8, `${id} 前面有東西`);
    }
  }
  assert.ok(p.WINDOWS.granny.y0 > 2 && p.WINDOWS.granny.oriel, '老婦人住二樓');
  assert.equal(p.WINDOWS.host.y0, 0);
});
test('露米娜帶路是一路往北、再往西，不會走回頭路；門前的人都站在街上', () => {
  const p = placeStreet(HOUSES, THINGS),
    south = [p.HUT, ...p.WALK.slice(0, 3).flat()].map(v => v.z);
  south.reduce((a, b) => (assert.ok(b < a + 0.1, `${a} → ${b}`), b));
  const west = p.WALK[3].map(v => v.x);
  assert.ok(west.at(-1) < -60);
  for (const who of ['host', 'mother', 'child']) assert.ok(Math.abs(p.DOORS[who].x) > 5.5 && Math.abs(p.DOORS[who].x) < 7, who);
});
test('找不到放得下窗的房子就說清楚，不要默默蓋在門上', () => {
  assert.throws(() => placeStreet(HOUSES.slice(0, 3), THINGS), /找不到放得下窗的房子/);
});
