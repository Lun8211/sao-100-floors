// 圓廳守層戰的規則檢查。無需瀏覽器。
// 前半段把血量直接歸零或把時間往前撥，只驗證規則。後半段的自動玩家不補血、不傳送，
// 但只會照固定的反應行動，它的勝負不代表真人的難度。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drive, eggs, fork, forms, heaps, heart, heat, lineAt, mercy, orders, party, cordon } from './crown-plan.js';
import { createDuel } from './duel.js';
import { wilds } from './duel-plan.js';
import { WALK } from './crater-plan.js';
import { TOP, inward, spireAt, threshold, tread } from './spire-plan.js';

const { hypot, sin, cos, atan2, abs, PI } = Math;
const rules = JSON.parse(readFileSync(new URL('../../shared/stats/stats-rules.json', import.meta.url)));
const dice = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const DT = 1 / 60;
function hall(seed = 7, level = 60) {
  const duel = createDuel({ level, rules, camp: wilds, roll: dice(seed), safe: () => false }),
    p = { ...threshold },
    log = [];
  duel.hero.kit.wedge = 5;
  function step(input = { moving: false, facing: null }) {
    const w = duel.step(DT, p, input);
    log.push(...w.events);
    return w;
  }
  return {
    duel, p, log, step,
    raid: duel.raid,
    has: (type, more = {}) => log.find((e) => e.type === type && Object.entries(more).every(([k, v]) => e[k] === v)),
    // 走時間。sturdy 時玩家不掉血，只用來等規則發生。
    run(sec, { until, sturdy = true } = {}) {
      for (let t = 0; t < sec; t += DT) {
        if (sturdy) duel.hero.hp = duel.hero.max;
        step();
        if (until?.()) return t;
      }
      return sec;
    },
    up() {
      this.run(9, { until: () => duel.raid.lord() && !['bound', 'rise'].includes(duel.raid.lord().state) });
      return duel.raid.lord();
    },
    // 作弊：血量剩一點，由玩家自己打出最後一下。
    finish() {
      const q = duel.raid.lord(),
        n = duel.raid.form,
        stage = () => duel.raid.stage !== 'fight' || duel.raid.form !== n;
      q.hp = 1;
      for (let k = 0; k < 400 && !stage(); k++) {
        Object.assign(p, { x: q.x + sin(q.facing + PI) * (q.plan.body + 0.9), z: q.z + cos(q.facing + PI) * (q.plan.body + 0.9) });
        duel.do('attack', atan2(q.x - p.x, q.z - p.z));
        this.run(0.1, { until: stage });
      }
    },
  };
}

// ---- 編制和場地 ----
assert.deepEqual(forms, ['gorgon', 'seraphina', 'azrael']);
// 玩家、三個隊友和外圈三十二人，正好三十六人。
assert.equal(1 + party.length + cordon.length, 36);
{
  const h = hall();
  h.run(2);
  assert.equal(h.raid.stage, 'idle');
  assert.equal(h.raid.lord(), null);
  h.raid.enter();
  const q = h.up();
  assert.equal(q.id, 'gorgon');
  assert.equal(q.plan.bars + q.plan.under, 6);

  // Switch：主坦頂五秒，頭目改盯著他。
  assert.equal(h.raid.order('switch'), true);
  assert.equal(h.raid.mark(q).id, 'barton');
  h.run(orders.switch.hold + 0.2);
  assert.notEqual(h.raid.mark(q).id, 'barton');
  assert.equal(h.raid.order('switch'), false, '換過以後要歇一下');

  // 尾刀留給玩家：隊友把血磨到最後一截就停手。
  q.hp = Math.ceil(q.max * mercy) + 5;
  h.run(12);
  assert(q.hp >= Math.floor(q.max * mercy), '隊友不能收尾');
  assert.equal(h.raid.stage, 'fight');

  // 第一次黑蛋：十秒，踢三堆碎渣，最多清兩條銅槽。
  for (const o of h.raid.lines) o.caked = true;
  h.finish();
  assert.equal(h.raid.stage, 'egg');
  assert(h.has('molt', { id: 'gorgon', next: 'seraphina' }));
  assert.equal(h.raid.tasks().filter((o) => o.kind === 'slag').length, heaps.length);
  for (const o of heaps) h.raid.finish({ kind: 'slag', id: o.id });
  for (const o of ['metal', 'water']) h.raid.finish({ kind: 'scour', id: o });
  assert.equal(h.raid.grit, 3);
  assert.equal(h.raid.tasks().length, 0, '清過兩條就沒有別的事');
  const hatched = h.run(20, { until: () => h.raid.stage === 'fight' });
  assert(abs(hatched - eggs.gorgon) < 0.6, '黑蛋 ' + hatched);
  assert.equal(h.log.filter((e) => e.type === 'heartbeat').length, 3);
  assert.equal(h.up().id, 'seraphina');

  // 第二次白瓷蛋：十五秒，插翼片，先敲進一枚半楔。
  h.finish();
  assert.equal(h.raid.stage, 'egg');
  assert.equal(h.raid.tasks().filter((o) => o.kind === 'shard').length, 3);
  h.raid.finish({ kind: 'shard', id: 'mount1' });
  h.raid.finish({ kind: 'preset', id: 'metal' });
  assert.equal(h.duel.hero.kit.wedge, 4);
  assert(!h.raid.tasks().some((o) => o.kind === 'preset'), '半楔只留一枚');
  const second = h.run(25, { until: () => h.raid.stage === 'fight' });
  assert(abs(second - eggs.seraphina) < 0.6, '白瓷蛋 ' + second);
  const last = h.up();
  assert.equal(last.id, 'azrael');
  assert(h.raid.shards[0].wear > 0, '翼片立到第三形態');

  // 導流窗八秒，楔子撐四十五秒，同時最多兩條。
  h.run(heat.every + 1, { until: () => h.raid.window > 0 });
  assert(h.raid.window > 0);
  const jobs = h.raid.tasks().filter((o) => o.kind === 'drive');
  assert.equal(jobs.find((o) => o.id === 'metal').time, drive.half);
  h.raid.finish({ kind: 'drive', id: 'metal' });
  assert.equal(h.duel.hero.kit.wedge, 4, '半楔已經付過了');
  h.raid.finish({ kind: 'drive', id: 'fire' });
  h.raid.finish({ kind: 'drive', id: 'wood' });
  h.run(DT);
  assert(h.has('ejected', { id: 'wood' }));
  assert(h.raid.cut('metal') && h.raid.cut('fire') && !h.raid.cut('wood'));
  assert.equal(h.duel.hero.kit.wedge, 3);

  // 五聲校音叉：沒有音叉敲不了；早了走音；對準那一拍，頭目停四秒，整場只有一次。
  const reversal = last.plan.moves.find((m) => m.id === 'reversal');
  Object.assign(h.p, { x: heart.x + 3, z: heart.z });
  h.run(DT);
  const cast = (t) => Object.assign(last, { state: 'attack', t, dull: 0, move: { plan: reversal, done: 99, areas: new Map(), total: reversal.total } });
  cast(reversal.fifth);
  assert.equal(h.raid.order('fifth'), false);
  h.run(DT);
  assert(h.has('nofork', { why: 'none' }));
  h.duel.hero.fork = true;
  cast(reversal.fifth - fork.slack - 0.1);
  assert.equal(h.raid.order('fifth'), false);
  assert(!h.raid.fifth);
  Object.assign(h.p, { ...lineAt(0, fork.reach + 2) });
  h.run(DT);
  cast(reversal.fifth);
  assert.equal(h.raid.order('fifth'), false, '離廳心太遠');
  Object.assign(h.p, { x: heart.x + 3, z: heart.z });
  h.run(DT);
  cast(reversal.fifth);
  assert.equal(h.raid.order('fifth'), true);
  assert.equal(last.state, 'stagger');
  assert.equal(h.raid.lucid, fork.lucid);
  h.run(fork.lucid + 0.3);
  cast(reversal.fifth);
  assert.equal(h.raid.order('fifth'), false, '整場只有一次');

  h.finish();
  assert.equal(h.raid.stage, 'over');
}

// ---- 黑冰 ----
{
  const h = hall(11);
  h.raid.enter();
  const q = h.up(),
    { hero, tide } = h.duel,
    splash = () => (h.run(1.2, { until: () => !hero.act }), (hero.act = null), h.duel.do('vent'));
  hero.kit.water = 4;
  tide.boots = false;
  assert.equal(splash(), false, '沒有踏潮靴，水凍不起來');
  assert.equal(hero.kit.water, 4);
  tide.boots = true;
  // 越滑越穩：1.5 秒、0.8 秒，第三次就站得住了。
  for (const time of [1.5, 0.8, 0]) {
    Object.assign(q, { x: heart.x, z: heart.z, state: 'chase', move: null, wait: 9 });
    Object.assign(h.p, { ...spireAt(0, 15, TOP) });
    assert.equal(splash(), true);
    const ice = h.duel.traps.find((t) => t.kind === 'blackice' && !t.gone);
    assert(ice);
    Object.assign(q, { x: ice.x, z: ice.z, state: 'chase', move: null, wait: 9 });
    h.log.length = 0;
    h.run(0.1);
    assert.equal(h.has('iced')?.time, time);
    h.run(2);
  }
  assert.equal(hero.kit.water, 1);
}

// ---- 倒下以後 ----
{
  const h = hall(5);
  h.raid.enter();
  h.up();
  h.finish();
  h.raid.finish({ kind: 'slag', id: heaps[0].id });
  h.duel.hero.kit.wedge = 1;
  h.raid.reset();
  assert.equal(h.raid.stage, 'idle');
  assert.equal(h.raid.form, 0);
  assert.equal(h.raid.grit, 0);
  assert.equal(h.duel.hero.kit.wedge, 5, '帶進來的楔子補回來');
}

// ---- 自動玩家 ----
// 裝備齊全、不作弊。看招式接不接得上、三個形態走不走得完，不判斷難度。
function play(seed) {
  const h = hall(seed, 63),
    { duel, p, raid } = h,
    luck = dice(seed * 31 + 5),
    hero = duel.hero,
    used = new Set();
  Object.assign(hero, { fork: true, bracers: true, treads: true, cloak: true });
  Object.assign(hero.kit, { high: 4, gem: 2 });
  raid.enter();
  for (let t = 0; t < 420 && !hero.dead && raid.stage !== 'over'; t += DT) {
    const q = raid.lord(),
      m = q?.move;
    let go = null;
    if (m) used.add(m.plan.id);
    if (raid.stage === 'egg') {
      const job = raid.tasks()[0];
      if (job) hypot(job.x - p.x, job.z - p.z) < 2 ? duel.tend(job) : (go = atan2(job.x - p.x, job.z - p.z));
    } else if (q && !['bound', 'rise', 'dead'].includes(q.state)) {
      const d = hypot(q.x - p.x, q.z - p.z),
        way = atan2(q.x - p.x, q.z - p.z),
        soon = [...(m?.areas.values() ?? [])].some((o) => o.due - q.t > 0 && o.due - q.t < 0.22 && hypot(o.area.x - p.x, o.area.z - p.z) < (o.area.radius ?? o.area.length) + 1),
        front = duel.traps.some((c) => {
          if (!['wave', 'crest'].includes(c.kind) || c.done) return false;
          const v = (c.far - c.near) / c.life,
            gap = hypot(c.x - p.x, c.z - p.z) - c.near - v * c.t;
          return gap > 0 && gap / v < 0.18;
        });
      if (m?.plan.fifth && abs(q.t - m.plan.fifth) < 0.02) raid.order('fifth');
      if (soon || front) duel.do('dodge', way + PI * 0.6);
      else if (hero.hp < hero.max * 0.4) duel.do('potion') || duel.do('crystal');
      const near = raid.near(p);
      if (near?.kind === 'drive') duel.tend(near);
      if (raid.window > 0) raid.order('wedge');
      if (q.state === 'stagger') raid.order('rush');
      if (m && !raid.lure) raid.order('switch');
      if (d > q.plan.body + 1.2) go = way;
      else if (!soon && !front && (q.state === 'stagger' || !m || (m.plan.open && q.t > m.plan.open[0]))) duel.do(luck() < 0.2 ? 'skill' : 'attack', way, 'vertical_arc');
    }
    const w = h.step({ moving: go !== null, facing: go });
    if (go !== null && !w.hold) ((p.x += sin(go) * 4.8 * w.pace * DT), (p.z += cos(go) * 4.8 * w.pace * DT));
    if (w.push) ((p.x += w.push.x), (p.z += w.push.z));
    const [u, v] = inward(p),
      r = hypot(u, v);
    if (r > WALK) Object.assign(p, spireAt((u / r) * WALK, (v / r) * WALK, p.y));
    // 走路那一段由 walk.js 負責，這裡用同一套腳下的規則。
    const o = tread(p);
    if (o) Object.assign(p, spireAt(o.u, o.v, o.y));
    assert(Number.isFinite(hero.hp) && Number.isFinite(p.x) && (!q || (Number.isFinite(q.hp) && Number.isFinite(q.x))), '數值壞掉');
    if (q && q.state !== 'dead') assert(hypot(...inward(q)) < WALK + 0.5 && abs(q.y - TOP) < 2.2, q.id + ' 走出天坑');
  }
  return { form: raid.form, stage: raid.stage, used };
}
const games = [3, 7, 12, 21].map(play),
  seen = new Set(games.flatMap((g) => [...g.used]));
assert(games.some((g) => g.form === 2), '自動玩家到不了第三形態');
for (const id of ['guillotine', 'fetter', 'plunge', 'pirouette', 'stigmata', 'duplex', 'verdict']) assert(seen.has(id), '沒有用過 ' + id);
console.log(`PASS 三個形態、兩次蛋殼、導流、第五聲、黑冰、重來；自動玩家 ${games.map((g) => (g.stage === 'over' ? '獲勝' : `到第 ${g.form + 1} 形態`)).join('、')}，出過 ${seen.size} 種招式`);
