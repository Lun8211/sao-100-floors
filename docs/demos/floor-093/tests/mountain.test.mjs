// 櫻花山的規則：路走得通、野獸與黑鋼騎士人偶。node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
const {
    trail,
    POINTS,
    BEASTS,
    SPOTS,
    LINE,
    SPAN,
    WIND,
    POUR,
    CART,
    ORE,
    PAD,
    MOUTH,
    ceiling,
    wall,
    mine,
    mouthS,
    ground,
    hill,
    outdoor,
    local,
    world: place,
  } = await import('../scene/mountain-map.mjs'),
  { CFG } = await import('../rules/config.mjs'),
  D = await import('../road/duel.mjs'),
  { createWild, KINDS, LEAD, MOVES } = await import('../field/wild.mjs'),
  { createGolem, GOLEM, G_MOVES } = await import('../field/golem.mjs');
D.setup(CFG);
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647,
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// 只放一隻野獸的測試，當作人偶已經讓路：不然人在坑道裡會被推回它守的線外
function start({ x, z, seed = 5, beasts = BEASTS, memory = beasts.length === 1 ? { golem: 'yielded' } : {} }) {
  const g = D.newWalk(seeded(seed));
  g.foes = [];
  g.shades = [];
  g.home = { x: SPOTS.south.x, z: SPOTS.south.z, f: 0 };
  g.wild = createWild(beasts, { keep: e => trail.limit(e, 0.8), gone: memory.gone ?? new Set() });
  g.wild.extra = createGolem(memory);
  Object.assign(g.player, { x, z });
  const log = [];
  return {
    g,
    p: g.player, W: g.wild, X: g.wild.extra,
    log,
    run(sec, each) {
      for (let t = 0; t < sec; t += 1 / 60) {
        if (each?.(t) === true) return true;
        D.step(g, 1 / 60, q => trail.limit(q));
        log.push(...g.events.splice(0));
      }
      return false;
    },
  };
}
const face = (g, o) => {
  g.player.f = Math.atan2(o.x - g.player.x, o.z - g.player.z);
};
test('路是連著的，坡度不超過 25%，寬度走得過去', () => {
  for (let i = 1; i < POINTS.length; i++) {
    const a = POINTS[i - 1],
      b = POINTS[i],
      l = Math.hypot(a[0] - b[0], a[1] - b[1]);
    assert.ok(Math.abs(a[2] - b[2]) / l <= 0.25, `第 ${i} 段 ${(Math.abs(a[2] - b[2]) / l).toFixed(2)}`);
    assert.ok(b[3] >= 3.3);
  }
});
test('腳下高度連續：每走 0.5 m 高低差不到 0.25 m', () => {
  let y = null;
  for (let s = 0; s <= trail.length; s += 0.5) {
    const c = trail.at(s),
      h = trail.stand(c.x, c.z);
    if (y !== null) assert.ok(Math.abs(h - y) < 0.25, `s=${s} ${(h - y).toFixed(2)}`);
    y = h;
  }
});
test('地面與腳下的高度一致；山頂 85 m', () => {
  for (let s = 2; s < outdoor.length - 6; s += 3) {
    const c = trail.at(s);
    assert.ok(Math.abs(ground(c.x, c.z) - trail.stand(c.x, c.z)) < 0.3, `s=${s}`);
  }
  assert.ok(Math.abs(hill(-380, -180) - 85) < 9);
});
test('走出邊界會被推回來；每個東西都在路上', () => {
  for (let i = 0; i < 3000; i++) {
    const p = { x: -400 + Math.sin(i * 12.9) * 210, z: 40 + Math.sin(i * 78.2) * 300 };
    trail.limit(p);
    assert.ok(trail.inside(p.x, p.z, 0.2));
  }
  for (const o of [...BEASTS, ...Object.values(SPOTS)]) assert.ok(trail.inside(o.x, o.z, 0.8), JSON.stringify(o));
  for (const o of [CART, ORE]) assert.ok(trail.inside(o.x, o.z), JSON.stringify(o));
});
test('每種敵人至少三招、不重複，至少一招會移動；前兆至少 0.9 秒', () => {
  for (const [n, K] of [...Object.entries(KINDS), ['lead', LEAD]]) {
    assert.ok(new Set(K.moves).size >= 3, n);
    assert.ok(
      K.moves.some(m => MOVES[m].leap || MOVES[m].shift),
      n,
    );
    for (const m of K.moves) assert.ok(MOVES[m].tele >= 0.9, m);
  }
  for (const m of Object.values(G_MOVES)) assert.ok(m.tele >= 0.9);
});
test('野獸走近才會動，每一招都會用到，退遠了就回去', () => {
  for (const kind of ['lizard', 'wolf', 'eater']) {
    const b = BEASTS.find(b => b.kind === kind && (b.lead || kind !== 'wolf')),
      t = start({ x: b.x + 5, z: b.z + 3, beasts: [b] }),
      e = t.W.beasts[0],
      used = new Set();
    t.run(60, () => {
      t.p.hp = 100;
      if (e.state === 'strike') used.add(e.id);
    });
    assert.deepEqual([...used].sort(), [...e.list].sort(), kind);
    Object.assign(t.p, { x: SPOTS.south.x, z: SPOTS.south.z });
    if (kind === 'lizard') Object.assign(t.p, { x: -420, z: 60 });
    t.run(20);
    assert.equal(e.state, 'idle', kind);
    assert.equal(e.hp, e.max);
  }
});
test('站著不動會被打中；往旁邊閃得開飛撲與滾動', () => {
  for (const [kind, id] of [
    ['wolf', 'leap'],
    ['lizard', 'bite'],
    ['eater', 'roll'],
  ])
    for (const dodge of [false, true]) {
      const b = BEASTS.find(q => q.kind === kind),
        t = start({ x: b.x + 3.4, z: b.z + 3, beasts: [b] }),
        e = t.W.beasts[0];
      e.list = [id];
      let res = null;
      t.run(9, () => {
        if (res) return true;
        if (e.state === 'tele' && dodge && e.dur - e.t < 0.08) D.press(t.g, 'dodge', 'left');
        const h = t.log.find(l => l.type === 'hit' || l.type === 'evade');
        if (h) res = h.type;
      });
      assert.equal(res, dodge ? 'evade' : 'hit', kind + ' ' + dodge);
    }
});
test('同一群狼輪流出招；帶頭的倒下，其他的散去', () => {
  const t = start({ x: -416, z: 66, beasts: BEASTS.filter(b => b.kind === 'wolf') });
  let most = 0;
  t.run(20, () => {
    t.p.hp = 100;
    most = Math.max(most, t.W.beasts.filter(e => e.state === 'tele' || e.state === 'strike').length);
  });
  assert.equal(most, 1);
  const L = t.W.beasts.find(e => e.lead);
  L.hp = 1;
  t.W.struck(t.g, L, 5, false, () => {});
  assert.equal(L.state, 'dead');
  assert.ok(t.W.beasts.every(e => e.state === 'dead' || e.state === 'flee'));
});
test('熔渣蜥：亮的時候砍不太動；噬鋼獸：正面是甲、撞牆後翻開', () => {
  const hurt = (kind, set, side = false) => {
    const b = BEASTS.find(q => q.kind === kind),
      t = start({ x: b.x + 2, z: b.z, beasts: [b] }),
      e = t.W.beasts[0];
    e.state = 'move';
    e.f = side ? 0 : Math.PI / 2;
    Object.assign(e, set);
    const h = e.hp;
    t.W.struck(t.g, e, 10, false, () => {});
    return h - e.hp;
  };
  assert.ok(hurt('lizard', { heat: 1 }) < 4);
  assert.ok(hurt('lizard', { heat: 0 }) > 12);
  assert.ok(hurt('eater', {}) < 4);
  assert.equal(hurt('eater', { state: 'stagger' }), 16);
  assert.equal(hurt('eater', {}, true), 10);
});
test('噬鋼獸滾過來撞上岩壁，會露出破綻', () => {
  const b = BEASTS.find(q => q.kind === 'eater'),
    t = start({ x: b.x - 6, z: b.z, beasts: [b] }),
    e = t.W.beasts[0];
  e.list = ['roll'];
  t.run(14, () => {
    t.p.hp = 100;
    if (e.state === 'tele' && e.dur - e.t < 0.06) D.press(t.g, 'dodge', 'left');
    return t.log.some(l => l.type === 'crash');
  });
  assert.ok(t.log.some(l => l.type === 'crash'));
});
test('不會和野獸疊在一起', () => {
  for (const kind of ['lizard', 'wolf', 'eater']) {
    const b = BEASTS.find(q => q.kind === kind),
      t = start({ x: b.x + 4, z: b.z + 3, beasts: [b] }),
      e = t.W.beasts[0];
    t.g.input.y = 1;
    let least = 9;
    t.run(15, () => {
      t.p.hp = 100;
      if (e.state !== 'strike' && e.state !== 'recover') least = Math.min(least, dist(e, t.p));
    });
    assert.ok(least > KINDS[kind].size - 0.3, kind + ' ' + least.toFixed(2));
  }
});
test('倒下後從入口重來，沒打倒的回滿血，打倒的不重來', () => {
  const gone = new Set([1]),
    t = start({ x: -266, z: 272, memory: { gone } }),
    e = t.W.beasts[0];
  t.run(2);
  e.hp = 50;
  t.p.hp = 1;
  t.run(30, () => t.log.some(l => l.type === 'respawn'));
  assert.ok(dist(t.p, SPOTS.south) < 1);
  assert.equal(e.hp, e.max);
  assert.equal(t.W.beasts[1].state, 'dead');
});
// 黑鋼騎士人偶
const pad = (u, w) => ({ ...place(u, w), beasts: [] });
test('人偶不會先動手：站遠一點，它只跟著橫移', () => {
  const t = start(pad(3, 1));
  t.X.wait = 99;
  t.run(20);
  assert.ok(!t.log.some(l => l.type === 'hit' || l.type === 'tele'));
  assert.ok(Math.abs(t.X.foe.u - 3) < 0.3);
});
test('沒有讓路之前，坑口過不去', () => {
  const t = start(pad(0, 2));
  t.X.wait = 99;
  t.g.input.y = 1;
  t.g.input.run = true;
  t.g.input.yaw = Math.atan2(-(MOUTH.x - PAD.x), -(MOUTH.z - PAD.z));
  t.run(12, () => {
    t.p.hp = 100;
    assert.ok(local(t.p).w < LINE - 1);
  });
});
test('正面砍不動；裂紋出現後才砍得動', () => {
  const t = start(pad(0, LINE - 2.4)),
    e = t.X.foe;
  face(t.g, e);
  const hit = () => {
    const h = e.hp;
    e.state = 'stand';
    t.X.struck(t.g, e, 10, false, () => {});
    return h - e.hp;
  };
  assert.equal(hit(), 0);
  e.crack = 5;
  assert.equal(hit(), 17);
});
test('反震時砍正面會被彈開', () => {
  const t = start(pad(0, LINE - 2.4)),
    e = t.X.foe;
  face(t.g, e);
  e.state = 'hum';
  t.X.struck(t.g, e, 10, false, () => {});
  assert.equal(t.p.state, 'stun');
  assert.equal(e.hp, e.max);
});
test('溫差破甲：左邊淋熱渣、右邊吹寒風，走得到也來得及', () => {
  for (let seed = 1; seed < 13; seed++) {
    const t = start({ ...pad(-7, 2.5), seed });
    t.X.wait = 99;
    t.X.clock = seed * 0.61;
    t.run(6);
    let poured = false;
    const ok = t.run(40, () => {
      t.p.hp = 100;
      if (!poured) {
        if (t.X.foe.u < -4) poured = t.X.tip(t.g, (g, type, o = {}) => g.events.push({ type, ...o }));
        return;
      }
      if (t.X.foe.hot > 0) {
        const to = place(6, 2.5),
          d = dist(t.p, to);
        if (d > 0.2) {
          const v = Math.min(D.RULE.walk / 60, d);
          t.p.x += ((to.x - t.p.x) / d) * v;
          t.p.z += ((to.z - t.p.z) / d) * v;
        }
      }
      return t.X.foe.crack > 0;
    });
    assert.ok(ok, '種子 ' + seed);
  }
});
test('連續三次落石待在它身邊、不攻擊，它就讓路；攻擊會重算', () => {
  const mem = {},
    t = start({ ...pad(1, LINE - 5), memory: mem });
  const stay = () => {
    t.p.hp = Math.max(t.p.hp, 60);
    const e = t.X.foe;
    if (!t.X.open() && e.state !== 'yield') Object.assign(t.p, place(e.u, LINE - 4.6));
    return t.X.open();
  };
  t.run(60, () => {
    stay();
    return t.X.saved >= 2;
  });
  assert.equal(t.X.saved, 2);
  t.p.x = place(t.X.foe.u, LINE - 2.4).x;
  t.p.z = place(t.X.foe.u, LINE - 2.4).z;
  face(t.g, t.X.foe);
  t.X.struck(t.g, t.X.foe, 10, false, () => {});
  assert.equal(t.X.saved, 0);
  assert.ok(t.run(80, stay));
  assert.equal(mem.golem, 'yielded');
  assert.equal(t.X.foe.hp, t.X.foe.max);
});
test('離它太遠又站在影子裡會受傷；走出影子就沒事', () => {
  for (const stay of [true, false]) {
    const t = start(pad(0, -10));
    t.X.wait = 0.1;
    const p0 = { x: t.p.x, z: t.p.z };
    t.run(3.2, () => {
      if (!stay && t.X.rock) Object.assign(t.p, place(5, -10));
      else Object.assign(t.p, p0);
    });
    assert.equal(t.p.hp < 100, stay);
  }
});
test('打倒或讓路之後，重進地圖維持原樣，坑口走得進去', () => {
  for (const golem of ['beaten', 'yielded']) {
    const t = start({ ...pad(0, LINE - 2), memory: { golem } });
    assert.ok(t.X.open());
    const to = trail.at(mouthS + 6);
    for (let i = 0; i < 400; i++) {
      const d = dist(t.p, to);
      if (d < 0.3) break;
      t.p.x += ((to.x - t.p.x) / d) * 0.08;
      t.p.z += ((to.z - t.p.z) / d) * 0.08;
      D.step(t.g, 1 / 60, q => trail.limit(q));
    }
    assert.ok(dist(t.p, to) < 0.5);
  }
});
test('坑道裡鏡頭不會跑進岩壁：任何位置、任何方向', () => {
  for (let s = mouthS + 5; s <= trail.length; s += 2) {
    const c = trail.at(s);
    for (const side of [-1, 0, 1]) {
      const p = { x: c.x - c.dz * side * 9, z: c.z + c.dx * side * 9 };
      trail.limit(p);
      for (let a = 0; a < 6.28; a += 0.4) {
        const k = trail.reach(p.x, p.z, p.x + Math.sin(a) * 9, p.z + Math.cos(a) * 9, -0.75, 0.05),
          out = trail.near(p.x + Math.sin(a) * 9 * k, p.z + Math.cos(a) * 9 * k).out;
        assert.ok(out < wall - 0.3, `s=${s.toFixed(0)} ${out.toFixed(2)}`);
        const q = { x: p.x + Math.sin(a) * 9 * k, z: p.z + Math.cos(a) * 9 * k };
        if (mine.near(q.x, q.z).s > 4)
          assert.ok(ceiling(q.x, q.z) > 0.9, `s=${s.toFixed(0)} 洞頂 ${ceiling(q.x, q.z).toFixed(1)}`);
      }
    }
  }
});
test('倒渣的圈與寒風的範圍，人偶都走得到', () => {
  assert.ok(dist(place(-SPAN, LINE), POUR) < POUR.r);
  assert.ok(WIND.from < SPAN);
  assert.ok(GOLEM.heat > (SPAN + WIND.from) / GOLEM.slide + GOLEM.gust.every);
});
test('山路兩側都有繩欄：一路接得上，立在走得到的邊界外，人碰不到', async () => {
  const { fenceLine, FENCE, outdoor, trail: road } = await import('../scene/mountain-map.mjs');
  for (const side of [-1, 1]) {
    const line = fenceLine(side);
    let last = 0;
    assert.ok(line.length > 140, `${line.length} 根`);
    line.forEach(([x, z], i) => {
      const n = outdoor.near(x, z);
      assert.ok(Math.abs(n.out - FENCE) < 0.02, `第 ${i} 根離邊界 ${n.out}`);
      assert.ok(n.s > last - 1.5, '沒有往回走');
      last = n.s;
      if (i) assert.ok(Math.hypot(x - line[i - 1][0], z - line[i - 1][1]) < 3.7, `第 ${i} 根離前一根太遠`);
      const p = { x, z };
      road.limit(p);
      assert.ok(Math.hypot(p.x - x, p.z - z) > 0.5, '人站不到樁上');
    });
    assert.ok(last > outdoor.length - 20, '一路到坑口前');
  }
});
