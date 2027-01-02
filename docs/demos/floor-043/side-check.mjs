// 支線的檢查：地點、對話、步驟順序、獎勵只有一份、存檔銜接，以及台地邊的安全線。無需瀏覽器。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { memoryAdapter, openSave } from '../../shared/aincrad-save/save.js';
import { createQuestLog } from '../../shared/quest-log/quest-log.js';
import { createDuel } from './duel.js';
import { goals, quests, sceneOf, spots, titles } from './story.js';
import { court, swarm } from './rail-plan.js';
import { createGround, townSolids, zoneOf } from './walk.js';
import { gate, step } from './layout.js';
import { blankPlot, places } from './plot-plan.js';
import { rooms } from './rooms-plan.js';
import { FLOOR, LOG, RISE, SLOPE, gather, inLane, keepsakes, kindsOf, lane, leftOf, owesSide, recordSide, relay, resolve, routes, rush, settled, sideGoals, sideQuests, sideStage, sideTitles, spikes, topics, topicsOf, untouched, weave } from './side-plan.js';

const { hypot, sin, cos, PI } = Math;
const ground = createGround({ footing: () => 0, solids: townSolids() });

// ---- 地點 ----
for (const o of spikes) {
  assert.equal(zoneOf(o), 'W01', o.id);
  assert(ground.free(o.x, o.z), o.id + ' 站不下人');
  assert(hypot(o.x - court.x, o.z - court.z) > court.radius + 6, o.id + ' 在台地上');
}
for (const [i, p] of spikes.entries()) for (const q of spikes.slice(i + 1)) assert(hypot(p.x - q.x, p.z - q.z) > 100, '鬆釘太近');
assert(zoneOf(relay) === 'F09' && ground.free(relay.x, relay.z));
for (const q of swarm) assert(hypot(q.x - relay.x, q.z - relay.z) > 12, q.id + ' 守在驛亭上');
// 從金街口一路跑到驛亭，時限要趕得上，也不能輕鬆到沒有意義。疾跑見 trek.js。
{
  const from = spots.get('rowan'),
    mouth = { x: gate * sin(0), z: -gate },
    far = hypot(from.x - mouth.x, from.z - mouth.z) + hypot(mouth.x - relay.x, mouth.z - relay.z);
  assert(far / rush.seconds > 4 && far / rush.seconds < 7.5, `要跑 ${(far / rush.seconds).toFixed(1)} m/s`);
}

// ---- 任務和對話 ----
const steps = [...sideQuests.values()].flatMap((q) => q.steps.map((s) => s.id)),
  main = [...quests.values()].flatMap((q) => q.steps.map((s) => s.id));
assert.equal(new Set([...steps, ...main]).size, steps.length + main.length, '步驟代號和主線重複');
assert.deepEqual(Object.keys(sideGoals).sort(), [...steps].sort());
const pair = (t, where) => {
  assert(t.length === 2 && t.every((s) => typeof s === 'string' && s.trim()), where);
  assert(!/魔法|附魔|magic/i.test(t.join()), where + ' 本層沒有魔法');
};
for (const q of sideQuests.values()) {
  pair(sideTitles[q.id], q.id);
  assert(!titles[q.id]);
  for (const s of q.steps) {
    assert.equal(sideGoals[s.id].quest, q.id);
    pair(sideGoals[s.id].text, s.id);
    if (sideGoals[s.id].at) assert(spots.has(sideGoals[s.id].at), s.id);
  }
}
for (const t of Object.values(routes)) pair(t, 'route');
const deeds = [...[...sideQuests.values()].map((q) => 'side:accept:' + q.id), ...steps.map((id) => 'side:step:' + id), ...[...Object.keys(routes), 'seed', 'veiled'].map((id) => 'side:set:' + id)],
  // 後來那五條支線的動作在 plot-check.mjs 裡逐條走。
  known = (d) => deeds.includes(d) || /^side:(set|clue|take|choose|truth|play|pay):\w+$|^side:(dawn|pick)$/.test(d),
  speakers = new Set([...spots.keys(), ...places.map((o) => o.id), ...Object.values(rooms).flatMap((r) => r.marks.map((m) => m.id)), 'runner', 'doorsill']),
  view = (more) => ({ stage: 'dawned', lit: [], step: () => 'new', kinds: 0, fork: false, open: false, hauling: false, cleared: false, hour: 0, ...more }),
  side = (more) => ({ ...untouched(), ...more });
assert.equal(new Set(topics.map((t) => t.id)).size, topics.length);
let lines = 0;
for (const t of topics) {
  assert(speakers.has(t.who), t.id);
  pair(t.text, t.id);
  for (const route of ['field', 'ridge']) {
    const c = view({ side: side({ route }) }),
      nodes = Object.fromEntries(Object.entries(t.nodes).map(([k, n]) => [k, resolve(n, c)])),
      seen = new Set(['start']);
    for (const name of seen) {
      for (const l of nodes[name].lines) (pair(l, t.id), lines++);
      for (const o of nodes[name].choices ?? []) {
        pair(o.text, t.id);
        for (const d of o.do ?? []) assert(known(d), d);
        if (o.to) seen.add(o.to);
      }
    }
    assert.equal(seen.size, Object.keys(nodes).length, t.id + ' 有走不到的段落');
  }
}
// 每一步都有人能推進：說話的步驟找得到那段話，其餘兩步由世界裡做到的事推進。
const said = topics.flatMap((t) => Object.values(t.nodes).flatMap((n) => ['ridge', 'field'].map((route) => resolve(n, view({ side: side({ route }) })))).flatMap((n) => (n.choices ?? []).flatMap((o) => o.do ?? [])));
for (const id of steps) assert(said.includes('side:step:' + id) || ['walk-route', 'mend-three', 'gather-clues', 'search-depot', 'judge-shuttle', 'fish-chest', 'fill-orders', 'sleep-loft', 'open-window'].includes(id), id + ' 沒有人能推進');

// 照著話題把三條支線走完。stage 是主線走到哪裡。
const box = new Map(),
  storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) },
  open = () => createQuestLog({ quests: new Map([...quests, ...sideQuests]), storage });
let log = open(),
  world = side({});
const context = (more = {}) => ({ stage: 'dawned', lit: [], side: world, step: (id) => sideStage(log, id), kinds: 0, fork: false, open: false, hauling: false, cleared: false, hour: 0, ...more }),
  // 這裡只走前三條支線，其餘的話題先放一邊。
  offers = (who, c) => topicsOf(who, c).map((t) => t.id).filter((id) => /^(rise|slope|log)-/.test(id));
async function follow(id, choice = 0, more = {}) {
  const c = context(more),
    t = topics.find((o) => o.id === id);
  assert(offers(t.who, c).includes(id), id + ' 此刻說不了');
  const script = weave(sceneOf(t.who, c.stage, c.lit), topicsOf(t.who, c), c),
    pick = script.start.choices.find((o) => o.to === id + '.start');
  assert(pick, id);
  for (const d of script[pick.to].choices[choice].do ?? []) {
    const [, verb, what] = d.split(':');
    if (verb === 'accept') assert((await log.accept(FLOOR, what)).ok);
    else if (verb === 'step') assert((await log.advance(FLOOR, sideGoals[what].quest, what)).ok, what);
    else if (what in routes) world.route ||= what;
    else world[what] = true;
  }
  log = open();
}
// 第一幕走完以前沒有支線。
for (const who of spots.keys()) for (const stage of ['new', 'hear-corin', 'take-blueprint']) assert.deepEqual(offers(who, context({ stage })), [], who + ' ' + stage);
// 高一格。
assert.deepEqual(offers('gareth', context()), []);
await follow('rise-ask');
assert.equal((await log.advance(FLOOR, RISE, 'pass-rule')).ok, false, '跳過了織工和阿爾登');
for (const id of ['rise-weaver', 'rise-spindle', 'rise-permit', 'rise-fit']) await follow(id);
assert.equal(sideStage(log, RISE), 'ready');
const twin = open(),
  won = (await Promise.all([log.claim(FLOOR, RISE), twin.claim(FLOOR, RISE), log.claim(FLOOR, RISE)])).filter(Boolean);
assert.equal(won.length, 1, '獎勵領了不只一次');
log = open();
assert.equal(sideStage(log, RISE), 'done');
world.rod = true;
assert.deepEqual(offers('gareth', context()), ['rise-reeds']);
assert.deepEqual(offers('gareth', context({ fork: true })), [], '音叉拿了還在提示');
// 空車下坡：火境打通以後才談，兩條路只能選一條。
assert.deepEqual(offers('rowan', context()), []);
assert.deepEqual(offers('rowan', context({ lit: ['fire'], hauling: true })), [], '主線忙著推車還插話');
await follow('slope-ask', 1, { lit: ['fire'] });
assert.equal(world.route, 'ridge');
assert(!settled('walk-route', context()));
for (const o of spikes) world.flags.push(o.id);
assert(settled('walk-route', context()));
assert((await log.advance(FLOOR, SLOPE, 'walk-route')).ok);
await follow('slope-report', 0, { lit: ['fire'] });
assert(await log.claim(FLOOR, SLOPE));
assert.deepEqual(offers('rowan', context({ lit: ['fire'] })), []);
await follow('slope-seed', 0, { lit: ['fire', 'metal'] });
assert.deepEqual(offers('rowan', context({ lit: ['fire', 'metal'] })), ['slope-flags']);
assert(!settled('walk-route', { side: side({ route: 'field' }) }), '搶早班的貨還沒送就算到了');
assert.equal(leftOf(null, 5), null);
assert(leftOf(0, 1000) === rush.seconds - 1 && leftOf(0, 1e9) === 0);
// 維修日誌：同一種修很多隻只算一種。
const books = (grove, kiln, rail, tide, quarry) => ({ grove: { mended: grove }, kiln: { tuned: kiln }, rail: { honeyed: rail }, tide: { settled: tide }, quarry: { glazed: quarry } });
assert.equal(kindsOf(books(9, 0, 0, 0, 0)), 1);
assert.equal(kindsOf(books(1, 1, 1, 1, 1)), 5);
await follow('log-ask', 0, { lit: ['wood'] });
assert(!settled('mend-three', context({ kinds: 2 })) && settled('mend-three', context({ kinds: 3 })));
assert((await log.advance(FLOOR, LOG, 'mend-three')).ok);
await follow('log-report');
assert(await log.claim(FLOOR, LOG));
assert.deepEqual(offers('alden', context({ kinds: 4 })), []);
await follow('log-canvas', 0, { kinds: 5 });
assert.deepEqual(offers('alden', context({ kinds: 5 })), [], '蓋帆布只演一次');

// 話題接進原本的對話：原本的段落一字不改，離開的選項仍在最後，望遠鏡不插話。
for (const who of spots.keys())
  for (const stage of [...Object.keys(goals), 'done', 'oiled', 'regrown', 'dawned']) {
    const base = sceneOf(who, stage, ['wood', 'fire']),
      list = topics.filter((t) => t.who === who && /^(rise|slope|log)-/.test(t.id)).slice(0, 2),
      c = context({ side: side({ route: 'ridge' }) }),
      out = weave(base, list, c);
    if (base.start.view || !list.length) assert.equal(out, base);
    else {
      for (const k of Object.keys(base)) if (k !== 'start') assert.equal(out[k], base[k]);
      assert.equal(out.start.lines, base.start.lines);
      for (const o of base.start.choices ?? []) assert(out.start.choices.includes(o), who + ' ' + stage + ' 少了選項');
      assert(out.start.choices.length <= 9, who + ' ' + stage + ' 選項太多，數字鍵不夠用');
      for (const o of out.start.choices) if (o.to) assert(out[o.to], o.to);
    }
  }

// ---- 存檔 ----
{
  const save = openSave({ floor: FLOOR, adapter: memoryAdapter(), handle: 'tester' });
  await save.load();
  const write = async (now) => {
    const r = await save.patch((w) => recordSide(w, now));
    assert(r.ok, r.reason);
    return r.doc;
  };
  assert(!owesSide(null, side({ rod: true })));
  let doc = await write(side({ rod: true }));
  const has = (id) => doc.inventory.items.filter((o) => o.item_id === id).length + doc.key_items.filter((o) => o.item_id === id).length;
  assert(doc.world_flags.flag_f043_shutter_rod_built && !doc.world_flags.flag_f043_minecart_markers);
  assert.equal(has('key_f043_honeycake_recipe'), 1);
  assert.equal(has('coat_f043_five_shuttle_shawl'), 0);
  assert(!owesSide(doc, side({ rod: true })) && owesSide(doc, side({ rod: true, badge: true })));
  // 舊的一頁不會蓋掉新的，東西也不會多一份。
  doc = await write(side({ route: 'ridge', flags: ['spike2'] }));
  doc = await write(side({ rod: true, route: 'field', flags: ['spike1', 'spike3', 'nope'], badge: true, seed: true }));
  assert.deepEqual(doc.floor043_world.side, { route: 'field', flags: spikes.map((o) => o.id), rod: true, seed: true, badge: true, veiled: false, ...blankPlot() });
  for (const f of ['flag_f043_minecart_markers', 'flag_f043_caravan_seed_to_f048', 'flag_f043_shutter_rod_built']) assert.equal(doc.world_flags[f], true, f);
  assert(has('key_f043_honeycake_recipe') === 1 && has('coat_f043_five_shuttle_shawl') === 1);
  // 劇情收走以後不補發。
  doc = (await save.patch((w) => w.removeKeyItem('key_f043_honeycake_recipe', { reason: 'test' }))).doc;
  doc = await write(side({ rod: true, veiled: true }));
  assert.equal(has('key_f043_honeycake_recipe'), 0);
  for (const broken of [null, 7, 'x', [], { flags: 'spike1', route: 'moon', rod: 1 }]) assert.deepEqual(gather(broken, untouched()), { route: '', flags: [], rod: false, seed: false, badge: false, veiled: false, ...blankPlot() });
  for (const o of Object.values(keepsakes)) pair([o.name_zh, o.name_en], 'keepsake');
  save.close();
}

// ---- 台地邊的安全線 ----
// 庚鈞真的射一輪釘子。插旗以前外圈落得到，插旗以後一根都沒有，裡面照舊。
{
  const rules = JSON.parse(readFileSync(new URL('../../shared/stats/stats-rules.json', import.meta.url))),
    dice = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  function shower(flagged) {
    let rim = 0,
      inner = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const duel = createDuel({ level: 90, rules, camp: [{ id: 'gengjun', kind: 'gengjun', level: 61, x: 0, z: 0 }], roll: dice(seed * 977) }),
        at = { x: 0, z: 15 };
      Object.assign(duel.rail, { open: true, still: true, flagged });
      for (let n = 0; n < 60 * 60; n++) {
        Object.assign(at, { x: 15 * sin(n / 500), z: 15 * cos(n / 500) });
        duel.hero.hp = duel.hero.max;
        for (const e of duel.step(1 / 60, at, { facing: null }).events) if (e.type === 'volley') for (const t of e.stakes) inLane(t, { x: 0, z: 0 }, court.radius) ? rim++ : inner++;
      }
    }
    return { rim, inner };
  }
  const bare = shower(false),
    kept = shower(true);
  assert(bare.rim > 0, '這個測試沒射到外圈，驗不出差別');
  assert(kept.rim === 0 && kept.inner > 0);
  assert(inLane({ x: court.radius - lane + 0.1, z: 0 }, { x: 0, z: 0 }, court.radius) && !inLane({ x: 5, z: 5 }, { x: 0, z: 0 }, court.radius));
  console.log(`PASS ${sideQuests.size} side quests, ${topics.length} topics, ${lines} lines, single reward, save handover, stakes ${bare.rim}→${kept.rim} on the rim`);
}
