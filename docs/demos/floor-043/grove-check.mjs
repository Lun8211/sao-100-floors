// 《斷根之林》的檢查：油壺、藤牆、樹瘤、修木傀和蒼骨的四招。無需瀏覽器。血量和傷害照正式數值，不補血。
// 為了單獨看一條規則，會把目標搬到測試用的位置、直接指定招式。自動玩家只證明打得完，不代表難度調好了。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDuel, wrap } from './duel.js';
import { ailments, loot, mend, planOf, wilds } from './duel-plan.js';
import { altar, burls, chests, coat, grove, hearth, hedges, road, spears, woods } from './root-plan.js';
import { zoneOf } from './walk.js';
import { covers } from '../../shared/ground-warn/ground-warn-core.js';

const { sin, cos, hypot, atan2, abs, PI, min } = Math;
const rules = JSON.parse(readFileSync(new URL('../../shared/stats/stats-rules.json', import.meta.url)));
const manifest = JSON.parse(readFileSync(new URL('./asset-manifest.json', import.meta.url)));
const DT = 1 / 60,
  F = (n) => n / 60;
const dice = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
function table(camp, seed = 7) {
  const duel = createDuel({ level: 58, rules, camp, roll: dice(seed) }),
    at = { x: 0, z: 0 },
    log = [];
  let clock = 0;
  // 剛拔劍的狀態，免得一開始就因為附近沒人而收劍。
  duel.hero.calm = 0;
  const run = (sec, input = {}, each) => {
    for (let n = Math.round(sec / DT); n--; ) {
      const wish = duel.step(DT, at, { facing: null, ...input });
      if (wish.push) ((at.x += wish.push.x), (at.z += wish.push.z));
      clock += DT;
      for (const e of wish.events) log.push({ ...e, clock });
      if ([...wish.events, null].some((e) => each?.(e, clock) === 'stop')) return;
    }
  };
  const seen = (type) => log.filter((e) => e.type === type);
  return { duel, at, log, run, seen, count: (t) => seen(t).length, foe: duel.foes[0] };
}
const one = (kind, z = 2, extra = {}) => ({ id: kind, kind, level: 58, x: 0, z, ...extra });

// 位置：都在軸木林裡，沿林道由近到遠，藤牆夾在樹瘤之間。
for (const o of [...burls, ...hedges, hearth, ...chests, altar, spears]) assert.equal(zoneOf(o), 'W03');
assert.deepEqual([burls[0].r, hedges[0].r, burls[1].r, hedges[1].r, burls[2].r], [burls[0].r, hedges[0].r, burls[1].r, hedges[1].r, burls[2].r].sort((a, b) => a - b));
for (const c of chests) assert(loot[c.gift.id], c.id);
for (const d of woods.canggu.drops) assert(loot[d.id], d.id);
assert(manifest.files[woods.canggu.model]);
assert.equal(new Set(wilds.map((q) => q.id)).size, wilds.length);
for (const src of ['root-plan.js', 'warden.js']) assert(!/mana|chant|\bMP\b|魔法|詠唱/i.test(readFileSync(new URL(src, import.meta.url), 'utf8')), src);

// 油：塗好以後管一百八十秒。塗油砍樹瘤是平常的三倍半，砍人沒有差別。
const swat = (kind, oil) => {
  const t = table([one(kind, 1.9)]);
  t.duel.hero.armed = true;
  if (kind === 'shears') Object.assign(t.foe, { state: 'stagger', t: -999, hold: 0, facing: PI });
  if (oil) {
    t.duel.hero.kit.oil = 3;
    assert(t.duel.do('coat'));
    t.run(coat.dur + 0.05);
    assert(t.count('coated') === 1 && t.duel.hero.kit.oil === 2 && abs(t.duel.hero.oil - coat.seconds) < 0.1);
  }
  t.duel.do('attack', 0);
  t.run(0.5);
  return t.seen('hit')[0].amount;
};
assert(abs(swat('burl', true) / swat('burl', false) - coat.bite) < 0.02);
assert.equal(swat('shears', true), swat('shears', false));
{
  const t = table([one('burl', 1.9)]);
  t.duel.hero.oil = 1;
  t.run(1.1);
  assert(t.count('dry') === 1 && t.duel.hero.oil === 0);
  assert(!t.duel.do('coat'), '空壺也能塗');
}
// 三處樹瘤全斷才算斷脈。藤牆不算。
{
  const t = table([one('burl', 1.9, { id: 'burl1' }), one('burl', 2.2, { id: 'burl2', x: 0.6 }), one('hedge', 40, { id: 'hedge1' })]);
  t.duel.hero.oil = 180;
  t.duel.hero.armed = true;
  t.run(25, {}, () => (t.duel.do('attack', 0), t.count('silence') && 'stop'));
  assert(t.count('sever') === 2 && t.count('silence') === 1 && !t.duel.rooted);
}
// 紅線：塗油揮一刀就掙脫，也清得掉地上的網，每次少二十秒。沒塗油掙不開。
for (const oil of [180, 0]) {
  const t = table([one('puppet', 60)]);
  Object.assign(t.duel.hero, { armed: true, oil });
  t.duel.traps.push({ kind: 'net', id: 'n', from: 'x', x: 0, z: 1.2, t: 0, life: 7, r: 1.25 });
  t.run(0.05);
  assert(t.duel.ill.has('bound'));
  t.duel.do('attack', 0);
  t.run(0.4);
  assert.equal(t.duel.ill.has('bound'), !oil);
  assert.equal(t.count('snip'), oil ? 1 : 0);
  if (oil) assert(abs(t.duel.hero.oil - (180 - 2 * coat.thread)) < 1);
}
// 替身：塗油拆掉引信就不炸，沒塗油硬砍會提早炸。
for (const oil of [180, 0]) {
  const t = table([one('puppet', 60)]);
  Object.assign(t.duel.hero, { armed: true, oil });
  t.duel.traps.push({ kind: 'decoy', id: 'd', from: 'x', x: 0, z: 1.4, t: 0, fuse: 1.5, dmg: 0.14, level: 58, area: { x: 0, z: 1.4, facing: 0, radius: 2.6, halfAngle: PI } });
  t.duel.do('attack', 0);
  t.run(0.8);
  assert.equal(t.count('burst'), oil ? 0 : 1);
}

// 修木傀：沒拔劍又帶著油，走近牠也不會動手。修好以後不能打，也不會打人。
{
  const t = table([one('puppet', 6)]);
  t.duel.hero.tender = 1;
  t.run(3);
  assert.equal(t.foe.state, 'idle', '帶著油走近還是被發現');
  Object.assign(t.foe, { x: 0, z: 1.8, goal: null, rest: 9 });
  assert.equal(t.duel.ailing.id, 'puppet');
  assert(t.duel.mend('puppet'));
  t.run(mend.dur + 0.1);
  assert(t.count('mended') === 1 && t.foe.mended && !t.duel.ailing);
  t.duel.hero.armed = true;
  t.duel.do('attack', 0);
  t.run(20);
  assert(t.count('hit') + t.count('hurt') + t.count('alert') === 0);
  // 拔著劍就修不了。
  const u = table([one('puppet', 1.8)]);
  Object.assign(u.duel.hero, { tender: 1, armed: true, calm: 0 });
  assert(!u.duel.mend('puppet'));
}
// 原廠協議：兩秒內捲光地上的紅線，剪娘抽身時把牠扯回來，各一次。
{
  const t = table([one('shears', 2), one('puppet', 6)]);
  const [s, p] = t.duel.foes;
  p.mended = true;
  Object.assign(t.duel.hero, { armed: true });
  Object.assign(s, { state: 'chase', wait: 99, hp: s.max * 0.5, poise: 1 });
  for (let i = 0; i < 3; i++) t.duel.traps.push({ kind: 'net', id: 'n' + i, from: 'shears', x: 20 + i, z: 0, t: 0, life: 7, r: 1.25 });
  t.run(mend.reel + 0.2);
  assert(t.count('reeled') === 1 && !t.duel.traps.length);
  s.poise = 1;
  Object.assign(s, { x: 0, z: 1.8 });
  t.duel.do('attack', 0);
  t.run(0.6);
  assert(t.count('yank') === 1 && s.state === 'stagger' && s.hold === mend.pull);
  t.run(3);
  assert.equal(t.count('burst'), 0, '引信斷了替身還是炸');
  const armed = t.count('escape');
  s.slip = 0;
  s.state = 'chase';
  s.poise = 1;
  Object.assign(s, { x: t.at.x, z: t.at.z + 1.8, wait: 99 });
  t.duel.do('attack', 0);
  t.run(0.6);
  assert(t.count('escape') === armed + 1 && t.count('yank') === 1, '第二次還扯得回來');
}

// ---- 蒼骨 ----
// 把一招單獨拿出來。spot 是人站的位置，act 可以在途中做事。
function trial(id, spot, act) {
  const t = table([one('canggu', 0)]),
    q = t.foe;
  Object.assign(t.at, spot);
  Object.assign(q, { state: 'chase', wait: 0, facing: atan2(spot.x, spot.z), hp: q.max * (id === 'sepulcher' ? 0.4 : 0.9), rage: id === 'sepulcher' ? 0 : 99 });
  q.plan = { ...q.plan, moves: q.plan.moves.filter((m) => m.id === id).map((m) => ({ ...m, from: -9, to: 99, odds: 1, chain: null })) };
  Object.assign(t.duel.hero, { armed: true, facing: atan2(-spot.x, -spot.z) });
  let start = null;
  t.run(6, {}, (e, now) => {
    if (e?.type === 'begin' && start === null) start = now;
    else if (e?.type === 'begin') return 'stop';
    if (e === null && start !== null) return act?.(t, now - start, q);
  });
  const rel = (type, key) => t.seen(type).filter((e) => !key || e.key === key).map((e) => Math.round((e.clock - start) * 60));
  return { ...t, q, rel };
}
const near = (a, b) => assert(a.length === b.length && a.every((v, i) => abs(v - b[i]) <= 1), `${a} 應為 ${b}`);
// 時間軸和 field-bosses.md 的格數一致。
{
  const c = trial('cleave', { x: 0, z: 2.4 });
  near(c.rel('glint'), [43]);
  near(c.rel('smash'), [49, 60, 64, 68]);
  assert.equal(c.count('hurt'), 1, '站在劍下只挨巨劍那一下');
  // 站遠一點只會碰到地刺。
  const far = trial('cleave', { x: 0, z: 9.7 });
  assert.equal(far.count('hurt'), 1);
  near(far.rel('hurt'), [64]);
  const m = trial('maelstrom', { x: 0, z: 3 });
  near(m.rel('smash'), [43]);
  // 外圈荊棘環跳四次，站在內圈不會碰到。
  const edge = trial('maelstrom', { x: 0, z: 6 });
  assert.equal(edge.count('hurt'), 4);
  assert(edge.count('hurt') && edge.log.some((e) => e.type === 'thorns'));
  near(trial('impale', { x: 0, z: 3 }).rel('smash'), [35]);
}
// 彈反：最後五格舉劍。重劈被彈開就沒有地刺，橫掃彈開了也不會停，大招彈開會長時間失衡。
const parryAt = (frame) => (t, s) => void (s >= F(frame - 4) && !t.did && ((t.did = 1), t.duel.do('guard', true)));
{
  const c = trial('cleave', { x: 0, z: 2.4 }, parryAt(49));
  assert(c.count('parry') === 1 && c.rel('smash').length === 1 && c.count('hurt') === 0);
  const early = trial('cleave', { x: 0, z: 2.4 }, parryAt(34));
  assert(early.count('parry') === 0 && early.count('guard') === 1, '提早舉劍只算格擋');
  const m = trial('maelstrom', { x: 0, z: 3 }, parryAt(43));
  assert(m.count('parry') === 1 && m.count('thorns') === 1 && m.count('stagger') === 0);
  const i = trial('impale', { x: 0, z: 3 }, parryAt(35));
  assert(i.count('parry') === 1 && i.count('seize') === 0);
  const g = trial('impale', { x: 0, z: 3 }, parryAt(15));
  assert(g.count('crushed') === 1, '危技擋得住');
}
// 突刺：打中就抓起來再挑飛，閃開就露出背後。
{
  const i = trial('impale', { x: 0, z: 3 });
  assert(i.count('seize') === 1 && i.count('hurt') === 4 && i.log.some((e) => e.fling));
  const miss = trial('impale', { x: 0, z: 3 }, (t, s) => void (s >= F(28) && !t.did && ((t.did = 1), t.duel.do('dodge', PI / 2))));
  assert.equal(miss.count('hurt') + miss.count('seize'), 0);
}
// 大招：三圈枯木依序立起，途中砍不動，最後引爆。兩棵枯木之間站得住，塗油一刀劈開。
{
  const s = trial('sepulcher', { x: 0, z: 20 });
  assert.equal(s.count('pillar'), 24);
  near([...new Set(s.rel('pillar'))], [86, 102, 118]);
  near(s.rel('detonate'), [164]);
  assert.equal(s.count('hurt'), 0, '站在圈外也會受傷');
  const pocket = (a, r) => ({ x: sin(a) * r, z: cos(a) * r });
  let safe = 0;
  for (let k = 0; k < 24; k++) safe += trial('sepulcher', pocket((k * PI) / 12, 6.9), (t) => void Object.assign(t.at, pocket((k * PI) / 12, 6.9))).count('hurt') === 0;
  assert(safe >= 4, '枯木之間沒有站得住的地方 ' + safe);
  const hit = trial('sepulcher', { x: 0, z: 3 }, (t, now) => void (now > F(100) && now < F(150) && t.duel.do('attack', 0)));
  assert(hit.count('ward') > 0 && hit.count('hit') === 0, '霸體期間砍得動');
  const p = trial('sepulcher', { x: 0, z: 3 }, parryAt(159));
  assert(p.count('parry') === 1 && p.count('detonate') === 0 && p.q.state === 'stagger');
  for (const oil of [180, 0]) {
    const t = table([one('puppet', 60)]);
    Object.assign(t.duel.hero, { armed: true, oil });
    t.duel.traps.push({ kind: 'pillar', id: 'p', from: 'x', x: 0, z: 1.8, r: 0.72, t: 0, wear: 3 });
    t.duel.do('attack', 0);
    t.run(0.4);
    assert.equal(t.seen('chop')[0].through, !!oil);
  }
}
// 根沒斷：蒼骨跪著不起身，每三秒補一成。斷光以後走近才現身，倒下就不再出現。
{
  const t = table([one('canggu', 2), one('burl', 60, { id: 'burl1' })]);
  t.foe.hp = t.foe.max * 0.5;
  t.run(9.1);
  assert(t.count('fed') === 3 && abs(t.foe.hp / t.foe.max - 0.8) < 0.01 && t.foe.state === 'bound');
  t.duel.clear({ burls: ['burl1'] });
  t.run(0.1);
  assert(t.foe.state === 'rise' && t.foe.hp === t.foe.max);
  t.run(3);
  t.foe.hp = 1;
  Object.assign(t.foe, { x: 0, z: 1.8, state: 'stagger', t: -9, hold: 0 });
  t.at.x = t.at.z = 0;
  t.duel.do('attack', 0);
  t.run(1.5, {}, () => (t.duel.do('attack', 0), t.count('kill') && 'stop'));
  const k = t.seen('kill')[0];
  assert(k?.last && k.items.length === 2);
  t.at.z = 200;
  t.run(200);
  assert.equal(t.foe.state, 'dead', '首領又出現了');
}

// 自動玩家：看預警躲、看準了彈反、趁破綻出劍技。
const results = [];
for (let seed = 1; seed <= 10; seed++) {
  const duel = createDuel({ level: 58, rules, camp: [one('canggu', 0)], roll: dice(seed * 733) }),
    luck = dice(seed * 91),
    at = { x: 0, z: 14 },
    q = duel.foes[0],
    omens = new Map();
  duel.hero.kit.high = 2;
  let time = 0,
    low = 1,
    parried = 0,
    ends = 0,
    plan = null,
    begun = 0;
  while (time < 600 && q.state !== 'dead' && !duel.hero.dead) {
    const { hero } = duel,
      d = hypot(q.x - at.x, q.z - at.z),
      way = atan2(q.x - at.x, q.z - at.z);
    let go = d > 2.7 ? way : null;
    const m = q.move;
    if (m && plan !== m) ((plan = m), (begun = luck()));
    // 三成彈反，六成閃開，一成失誤。
    const due = m?.plan.beats.find((b) => b.do === 'blow' && b.blade)?.at,
      left = due - q.t;
    if (m && left > 0 && begun < 0.3 && left < 0.07) duel.do('guard', true);
    else if (m && left > 0 && left < 0.17 && begun >= 0.3 && begun < 0.9 && !hero.act) duel.do('dodge', wrap(way + (begun < 0.6 ? PI / 2 : -PI / 2)));
    if (hero.guard && (!m || left < -0.05)) duel.do('guard', false);
    if (m?.plan.last) {
      // 往兩棵枯木中間站。
      const mine = duel.traps.filter((t) => t.kind === 'pillar');
      if (q.t > 0.3 && q.t < 2.6) go = d < 14 ? way + PI : null;
      else if (mine.some((t) => hypot(t.x - at.x, t.z - at.z) < 2.4)) {
        const c = mine.reduce((a, b) => (hypot(a.x - at.x, a.z - at.z) < hypot(b.x - at.x, b.z - at.z) ? a : b));
        go = atan2(at.x - c.x, at.z - c.z);
      } else if (q.t < 2.8) go = null;
    } else if (d < 3 && !hero.act && !hero.guard && (!m || left < 0 || left > 0.6)) q.state === 'stagger' || (m && left < -0.3) ? duel.do('skill', way, 'horizontal_square') : duel.do('attack', way);
    if (hero.hp < hero.max * 0.35) duel.do('crystal');
    if (hero.hp < hero.max * 0.6 && (!m || left > 0.7)) duel.do('potion');
    const wish = duel.step(DT, at, { facing: go, moving: go !== null });
    if (wish.push) ((at.x += wish.push.x), (at.z += wish.push.z));
    if (!wish.hold && go !== null) ((at.x += sin(go) * 4.6 * wish.pace * DT), (at.z += cos(go) * 4.6 * wish.pace * DT));
    for (const e of wish.events) ((parried += e.type === 'parry'), (ends += e.type === 'detonate'));
    low = min(low, hero.hp / hero.max);
    time += DT;
  }
  results.push({ seed, time: Math.round(time), left: +(q.hp / q.max).toFixed(2), low: +low.toFixed(2), parried, ends, dead: duel.hero.dead });
}
if (process.argv.includes('--show')) console.table(results);
const won = results.filter((r) => !r.dead && r.left === 0);
// 打得贏，但每一場都要被逼到用藥。
assert(won.length >= 6 && results.every((r) => r.low < 0.5), '自動玩家的勝負不合理：' + JSON.stringify(results));
assert(won.every((r) => r.time > 75 && r.time < 420), JSON.stringify(won));
assert(ailments.thorned.pace === 0.65 && planOf('canggu') === woods.canggu);
console.log(`斷根之林：${grove.length} 個目標、蒼骨 ${woods.canggu.moves.length} 招，自動玩家 ${won.length}/10 場打贏 PASS`);
