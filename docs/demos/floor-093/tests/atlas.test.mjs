// 地圖與轉移的規則：每個轉移點都站得住、離對手夠遠、不會一落地就走出這張地圖；城外的路石走過才亮；眠櫻庭一定去不了。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const { STOPS, PLAN, TREES, contours, landings, skips, stopOf } = await import('../scene/floor-plan.mjs');
const { createJourney } = await import('../core/journey.mjs');
const { SHAPES, BLOCKS, CITY, within } = await import('../scene/castle-map.mjs');
const { trail, BEASTS, PAD, LINE, world } = await import('../scene/mountain-map.mjs');
const { KINDS } = await import('../field/wild.mjs');
const { GOLEM } = await import('../field/golem.mjs');
const { FOES, RULE } = await import('../road/duel.mjs');
const { ROAD, GORGE } = await import('../road/road-map.mjs');
const { TIMING } = await import('../../../shared/travel/travel.js');
const { MOVES_EN } = await import('../ui/text.mjs');
const { LANGS } = await import('../ui/i18n.mjs');
void MOVES_EN;
const open = STOPS.filter(s => !s.sealed),
  far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('城裡的轉移點：站在街上，四周 60 公分沒有東西，離出口 8 公尺以上', () => {
  const on = (x, z) =>
    SHAPES.some(s => within(s, x, z)) &&
    BLOCKS.every(([a, b, r]) => Math.hypot(x - a, z - b) > r + 0.35);
  for (const s of open.filter(s => s.zone === 'castle')) {
    for (let a = 0; a < 6.28; a += 0.4) assert.ok(on(s.x + Math.cos(a) * 0.6, s.z + Math.sin(a) * 0.6), s.id);
    assert.ok(s.z > 120.5 + 8, s.id + ' 太靠近北城門的出口');
    assert.ok(s.x > -200.5 + 8, s.id + ' 太靠近西側門的出口');
  }
});
test('裂谷橋頭：在橋的南邊、路的中間，不會驚動空甲；從這裡到庭門還有 300 公尺左右', () => {
  const s = stopOf('bridge');
  assert.ok(s.z > GORGE.from + 3 && s.z < GORGE.from + 12);
  assert.ok(Math.abs(s.x) < ROAD.half);
  for (const f of FOES) assert.ok(Math.abs(f.z - s.z) > RULE.leash, `離第 ${FOES.indexOf(f) + 1} 具 ${Math.abs(f.z - s.z)} m`);
  const left = s.z - ROAD.to;
  assert.ok(left > 290 && left < 330, left + ' m');
  // 離團長最近的轉移點就是這裡
  for (const o of open) assert.ok(far(o, stopOf('court')) >= far(s, stopOf('court')) - 0.01, o.id);
});
test('礦口：在山路上，野獸與人偶都還沒發現你', () => {
  const s = stopOf('pithead');
  assert.ok(trail.near(s.x, s.z).out < -1);
  for (const b of BEASTS) assert.ok(far(b, s) > KINDS[b.kind].near + 4, b.kind);
  assert.ok(far(world(0, LINE), s) > GOLEM.near && far(PAD, s) < 25);
});
test('每個轉移點離隔壁地圖都超過 10 公尺：共用模組只看距離，近了會說「你就在這裡」', () => {
  const edge = { castle: p => Math.min(p.z - ROAD.from, p.x + 200), avenue: p => ROAD.from - p.z, mountain: p => -200 - p.x };
  for (const s of open) assert.ok(edge[s.zone](s) > TIMING.close, `${s.id} ${edge[s.zone](s)} m`);
});
test('眠櫻庭：看得到，但不是任何一張地圖的入口', () => {
  assert.deepEqual(
    STOPS.filter(s => s.sealed).map(s => s.id),
    ['court'],
  );
  assert.deepEqual(landings('court'), {});
  assert.ok(!open.some(s => s.zone === 'court'));
});
test('跳過的空甲：只有裂谷橋頭會跳過前三具，已經讓路的不重複算', () => {
  assert.deepEqual(skips('bridge', new Set()), [0, 1, 2]);
  assert.deepEqual(skips('bridge', new Set([0, 2])), [1]);
  for (const s of STOPS) if (s.id !== 'bridge') assert.deepEqual(skips(s.id, new Set()), [], s.id);
});
test('平面圖：櫻樹不長在裂谷上；等高線一圈比一圈小，都在樓層裡', () => {
  for (const [, z] of TREES) assert.ok(z > GORGE.from - 4.1 || z < GORGE.to + 0.1, '樹在 z=' + z);
  const size = contours().map(r => r.reduce((a, [x, z]) => a + Math.hypot(x - PLAN.peak.x, z - PLAN.peak.z), 0));
  for (let i = 1; i < size.length; i++) assert.ok(size[i] < size[i - 1]);
  for (const r of contours()) for (const [x, z] of r) assert.ok(Math.hypot(x, z) <= PLAN.edge + 0.01);
});
test('每個地點的名稱、說明與所有提示，兩種語言都有', () => {
  const [z, e] = [LANGS['zh-Hant'], LANGS.en],
    keys = Object.keys(z).filter(k => k.startsWith('map.'));
  for (const s of STOPS) for (const k of [s.name, s.note]) assert.ok(z[k] && e[k], k);
  assert.deepEqual(
    keys,
    Object.keys(e).filter(k => k.startsWith('map.')),
  );
  // 眠櫻庭的提示要說清楚怎麼進去
  assert.match(z['map.sealed'], /走進庭門/);
});
// systems/CORE_MECHANICS_SPEC.md §5：一開始只亮主城，野外與迷宮區要親自走過
test('城牆裡的路石一開始就亮；城外三塊走到旁邊才亮', () => {
  const outside = s => s.zone !== 'castle' || Math.hypot(s.x - CITY.x, s.z - CITY.z) > CITY.r;
  for (const s of open) assert.equal(!!s.visit, outside(s), s.id);
  assert.deepEqual(
    open.filter(s => s.visit).map(s => s.id),
    ['stairs', 'bridge', 'pithead'],
  );
});
// 規格 floors/floor-093/map.yaml：地點的位置要對得上。這份檔在別的分支，工作資料夾裡沒有時用 MAP_YAML 指定
const spec = process.env.MAP_YAML || new URL('../../../../floors/floor-093/map.yaml', import.meta.url),
  yaml = existsSync(spec) ? readFileSync(spec, 'utf8') : '';
test('和地圖規格對得上', { skip: !yaml && '這個分支還沒有 map.yaml' }, () => {
  const text = yaml,
    at = id => {
      const m = new RegExp(`id: "${id}"[^\\n]*?at: \\{ x: (-?[\\d.]+), y: (-?[\\d.]+)`).exec(text);
      assert.ok(m, id);
      return { x: Number(m[1]), z: -Number(m[2]) };
    };
  for (const [id, mark, m] of [
    ['plaza', 'teleport-plaza', 30],
    ['forge', 'forge', 22],
    ['grave', 'graveyard', 22],
    ['lookout', 'south-lookout', 12],
    ['north', 'north-gate', 14],
    ['west', 'west-postern', 18],
    ['bridge', 'gorge', 24],
    ['pithead', 'pithead', 21],
  ])
    assert.ok(far(stopOf(id), at(mark)) <= m, `${id} 離規格的位置 ${far(stopOf(id), at(mark)).toFixed(1)} m`);
  assert.match(text, /zone_tag: "anti_teleport_zone"/);
});
// 路石：規格的十塊，九塊就是遊戲的轉移點（廣場用轉移門），不會亮的那一塊在庭門前。lit 一開始就亮，visit 走到旁邊才亮
const stones = [
  ...yaml.matchAll(
    /id: "(way-[a-z-]+)", name_zh: "[^"]+", at: \{ x: (-?[\d.]+), y: (-?[\d.]+)[^}]*\}, lit: (true|false)(, visit: true)?/g,
  ),
].map(m => ({ id: m[1], x: Number(m[2]), z: -Number(m[3]), lit: m[4] === 'true', visit: !!m[5] }));
test('路石的位置和地圖規格對得上', { skip: !stones.length && 'map.yaml 還沒有路石那一段' }, () => {
  const works = stones.filter(q => q.lit || q.visit),
    stops = STOPS.filter(q => !q.sealed && q.id !== 'plaza');
  assert.equal(stones.length, 10);
  assert.equal(works.length, stops.length);
  for (const q of stops) {
    const w = works.find(w => far(q, w) < 1.5);
    assert.ok(w, q.id + ' 旁邊沒有路石');
    assert.equal(!!q.visit, w.visit, `${q.id} 是不是要走過才亮，規格和遊戲不同`);
    assert.equal(w.lit, !w.visit, q.id);
  }
  assert.ok(
    far(
      stones.find(q => !q.lit && !q.visit),
      { x: 0, z: -444 },
    ) < 20,
    '不會亮的那一塊在庭門前',
  );
});

// 轉移的流程：時間自己推進
const trip = (o = {}) => {
  const log = [],
    p = { x: 0, z: 311.8 },
    j = createJourney({
      stops: STOPS,
      at: () => p,
      busy: () => o.busy ?? '',
      prepare: async s => {
        log.push('prepare ' + s.id);
        if (o.fail) throw new Error('抓不到');
      },
      move: async s => {
        log.push('move ' + s.id + ' ' + j.dark);
        await o.hold;
        Object.assign(p, { x: s.x, z: s.z });
      },
      tell: k => log.push('tell ' + k),
      light: s => log.push('light ' + s.id),
      all: !!o.all,
    });
  const run = async sec => {
    const seen = [];
    for (let t = 0; t < sec; t += 0.05) {
      j.dark = j.step(0.05).dark;
      seen.push(j.dark);
      await null;
      await new Promise(r => setImmediate(r));
    }
    return seen;
  };
  return { j, p, log, run };
};
test('轉移：先變黑，全黑時才換一次，再變亮', async () => {
  const { j, p, log, run } = trip();
  assert.equal(j.request('north'), '');
  assert.ok(j.moving);
  assert.equal(j.request('west'), 'map.moving', '出發之後不能再改');
  const dark = await run(1);
  assert.deepEqual(log, ['prepare north', 'move north 1']);
  assert.ok(Math.max(...dark) === 1 && dark.at(-1) === 0, dark.join(' '));
  assert.equal(p.z, stopOf('north').z);
  assert.ok(!j.moving);
});
test('換地圖要一段時間：換好之前一直是黑的', async () => {
  let done;
  const { j, log, run } = trip({ all: true, hold: new Promise(r => (done = r)) });
  j.request('pithead');
  const dark = await run(1.5);
  assert.equal(dark.at(-1), 1);
  assert.ok(j.moving);
  done();
  assert.equal((await run(0.6)).at(-1), 0);
  assert.equal(log.filter(l => l.startsWith('move')).length, 1);
});
test('檔案抓不到：留在原地，告訴玩家', async () => {
  const { j, p, log, run } = trip({ all: true, fail: true });
  assert.equal(j.request('bridge'), '');
  assert.equal((await run(1)).at(-1), 0);
  assert.deepEqual(log, ['prepare bridge', 'tell map.lost']);
  assert.equal(p.z, 311.8);
});
test('城外的路石：沒走到過就去不了，也說得出原因；走到旁邊亮一次，之後從哪裡都去得了', async () => {
  const { j, p, log, run } = trip();
  assert.equal(j.lit.size, 7, '廣場與城牆裡的六塊');
  for (const id of ['stairs', 'bridge', 'pithead']) {
    assert.equal(j.request(id), 'map.unlit', id);
    assert.equal(j.why(id), 'map.unlit', id);
  }
  await run(0.3);
  assert.deepEqual(log, []);
  // 貼著並木道的路邊走過橋頭，也算走到過
  for (let z = -110; z > -140; z--) {
    Object.assign(p, { x: ROAD.side, z });
    j.step(0.05);
  }
  assert.deepEqual(log, ['light bridge'], '只亮一次');
  Object.assign(p, { x: 0, z: 311.8 });
  assert.equal(j.why('bridge'), '');
  assert.equal(j.request('bridge'), '');
  await run(1);
  assert.equal(p.z, stopOf('bridge').z);
  assert.equal(j.why('pithead'), 'map.unlit', '其他的照舊');
});
test('礦口：上山、下山都會先經過整條路離路石不到十公尺的地方，不會漏掉', () => {
  const s = stopOf('pithead'),
    s0 = trail.near(s.x, s.z).s,
    widest = d => {
      let r = 0;
      for (let x = -14; x <= 14; x += 0.5)
        for (let z = -14; z <= 14; z += 0.5) {
          const n = trail.near(s.x + x, s.z + z);
          if (n.out < 0 && Math.abs(n.s - s0 - d) < 0.5) r = Math.max(r, Math.hypot(x, z));
        }
      return r;
    };
  for (const d of [-6, 6]) assert.ok(widest(d) > 3 && widest(d) < 9, `${d} m 處，路邊離路石 ${widest(d).toFixed(1)} m`);
});
test('測試用的 ?travel=all：全部一開始就亮，眠櫻庭還是去不了', () => {
  const { j } = trip({ all: true });
  assert.equal(j.lit.size, 10);
  assert.equal(j.why('pithead'), '');
  assert.equal(j.request('court'), 'map.sealed');
});
test('不能走的時候說原因：眠櫻庭、戰鬥中、倒下、就在這裡', async () => {
  const { j, log, run } = trip();
  assert.equal(j.request('court'), 'map.sealed');
  assert.equal(j.why('court'), 'map.sealed');
  assert.equal(j.request('plaza'), 'map.same');
  assert.equal(j.why('plaza'), 'map.same');
  assert.equal(j.why('north'), '');
  await run(0.5);
  assert.deepEqual(log, []);
  for (const [busy, k] of [
    ['combat', 'map.fight'],
    ['down', 'map.down'],
    ['act', 'map.act'],
  ]) {
    const t = trip({ busy });
    assert.equal(t.j.request('north'), k);
    assert.equal(t.j.why('north'), k);
    assert.equal(t.j.why('court'), 'map.sealed', '眠櫻庭的原因不因為戰鬥而改變');
    assert.notEqual(t.j.request('court'), '', '戰鬥中也不能去眠櫻庭');
    await t.run(0.5);
    assert.deepEqual(t.log, []);
  }
});
