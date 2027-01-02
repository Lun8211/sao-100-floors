// 後五條支線的檢查：三種處置各走一遍，獎勵只有一份，補贖洗得掉勒索，存檔不倒退。無需瀏覽器。
import assert from 'node:assert/strict';
import { memoryAdapter, openSave } from '../../shared/aincrad-save/save.js';
import { createQuestLog } from '../../shared/quest-log/quest-log.js';
import { readFileSync } from 'node:fs';
import { createDuel } from './duel.js';
import { planOf, wilds } from './duel-plan.js';
import { CHEST, CRATE, FAIR, MORNING, TIDE, blankPlot, clueIds, crafts, dawn, hunting, joined, ladder, placeOf, places, plotPlace, quota, runner, stocked, supplyIds } from './plot-plan.js';
import { roomScript } from './rooms-words.js';
import { FLOOR, gather, owesSide, recordSide, settled, sideGoals, sideQuests, sideStage, topics, topicsOf, untouched, weave } from './side-plan.js';
import { quests, sceneOf, spots } from './story.js';
import { rooms } from './rooms-plan.js';
import { createGround, townSolids, zoneOf } from './walk.js';
import { priceOf } from './wares.js';

const { hypot } = Math,
  ground = createGround({ footing: () => 0, solids: townSolids() });
for (const o of [...places, runner]) {
  const spot = ground.settle(o);
  assert(hypot(spot.x - o.x, spot.z - o.z) < 2.2, `${o.id} 離站得住的地方 ${hypot(spot.x - o.x, spot.z - o.z).toFixed(1)} 公尺`);
  for (const s of spots.values()) assert(hypot(s.x - o.x, s.z - o.z) > 1.2, `${o.id} 和 ${s.id} 疊在一起`);
}
// 貨棧門口的人和門要分得開，不然提示永遠是推門。
assert(hypot(runner.x - rooms.depot.door.x, runner.z - rooms.depot.door.z) > 4);
assert(Math.abs(ladder.rise) > 20 && ladder.top.y > ladder.foot.y);
const outlaws = wilds.filter((q) => q.kind === 'cutter');
assert(outlaws.length === 3 && planOf('cutter').hunted && planOf('cutter').once);
for (const q of outlaws) assert(hypot(q.x - placeOf('wreck').x, q.z - placeOf('wreck').z) < 46 && ground.free(q.x, q.z), q.id);

const ALL = ['wood', 'fire', 'metal', 'water', 'earth'];
// 一個人從頭走一遍。do 照著對話選，選項用文字的片段找。
function player() {
  const box = new Map(),
    storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) },
    p = { side: untouched(), paid: 0, won: [], more: {} };
  let log = createQuestLog({ quests: new Map([...quests, ...sideQuests]), storage });
  p.step = (id) => sideStage(log, id);
  p.view = () => ({ stage: 'dawned', lit: ALL, side: p.side, step: p.step, kinds: 4, fork: true, open: true, hauling: false, cleared: false, hour: 0, key: false, owned: [], ...p.more });
  p.offers = (who) => topicsOf(who, p.view()).map((t) => t.id);
  p.settle = async () => {
    for (const q of sideQuests.values()) {
      const at = p.step(q.id);
      if (sideGoals[at] && settled(at, p.view())) assert((await log.advance(FLOOR, q.id, at)).ok, at);
      if (p.step(q.id) === 'ready' && (await log.claim(FLOOR, q.id))) p.won.push(q.id);
    }
  };
  p.talk = async (id, ...words) => {
    const t = topics.find((o) => o.id === id),
      c = p.view();
    assert(p.offers(t.who).includes(id), id + ' 此刻說不了');
    const base = sceneOf(t.who, c.stage, c.lit) ?? roomScript(t.who, c),
      script = weave(base, topicsOf(t.who, c), c);
    assert(script.start.choices.length <= 9, `${t.who} 有 ${script.start.choices.length} 個選項，數字鍵不夠用`);
    let node = script[id + '.start'];
    assert(node, id + ' 沒有接進對話');
    while (node) {
      const list = node.choices ?? [],
        o = list.length > 1 && words.length ? list.find((x) => x.text[0].includes(words[0])) : list[0];
      if (list.length > 1 && words.length) (assert(o, `${id} 沒有「${words[0]}」`), words.shift());
      for (const d of o?.do ?? []) {
        const [, verb, what] = d.split(':');
        if (verb === 'accept') assert((await log.accept(FLOOR, what)).ok, what);
        else if (verb === 'step') assert((await log.advance(FLOOR, sideGoals[what].quest, what)).ok, what);
        else if (verb === 'clue') p.side.clues.push(what);
        else if (verb === 'take') p.side.depot.push(what);
        else if (verb === 'choose') p.side.choice ||= what;
        else if (verb === 'truth') p.side.truth ||= what;
        else if (verb === 'pay') p.side[what === 'mercy' ? 'paid' : 'stamped'] = true;
        else if (verb === 'set') p.side[what] = true;
        else if (verb === 'dawn') p.side.morning = true;
        else if (verb === 'play') what === 'fishing' ? (p.side.box = true) : p.side.supplies.push(supplyIds.find((s) => s.startsWith(what) && !p.side.supplies.includes(s)));
        else assert.fail(d);
      }
      node = o?.to ? script[o.to] : null;
    }
    await p.settle();
  };
  p.reach = async (id, step) => assert((await log.advance(FLOOR, id, step)).ok, step);
  return p;
}
async function investigate(p) {
  await p.talk('letter');
  await p.talk('tide-ask', '我去查');
  for (const k of clueIds) {
    assert(plotPlace('gather-clues', p.view()), k);
    await p.talk('clue-' + k);
  }
  assert.equal(p.step(TIDE), 'ask-warrant');
  await p.talk('tide-warrant');
  await p.talk('tide-sign');
  assert(p.side.warrant && p.step(TIDE) === 'search-depot');
  p.more.hour = 2;
  assert(!p.offers('depot-sheets').length, '鎖還沒開就翻得到證物');
  p.side.picked = true;
  for (const k of ['sheets', 'seal', 'page']) await p.talk('depot-' + k);
  assert.equal(p.step(TIDE), 'judge-shuttle');
}
async function errands(p, revealed) {
  p.more.hour = 0;
  await p.talk('chest-ask', '我去撈');
  p.more.hour = 2;
  assert(!p.offers('pier').includes('chest-fish'), '夜裡不該釣得到');
  p.more.hour = 0;
  await p.talk('chest-fish');
  await p.talk('chest-altar');
  assert(p.side.handed && p.won.includes(CHEST));
  await p.talk(...(revealed ? ['truth-val', '把信交給'] : ['truth-burn', '放進餘燼']));
  assert.equal(p.side.truth, revealed ? 'revealed' : 'mercy_concealed');
  await p.talk('fair-ask', '算我一份');
  let made = 0;
  for (const k of crafts) while (stocked(p.side, k) < quota(p.side)) (await p.talk('fair-' + k, '動手'), made++);
  assert.equal(made, 3 * quota(p.side));
  await p.talk('fair-report');
  assert(p.won.includes(FAIR));
}
// 當眾圍捕：真相交給瓦爾，再把兩條隱藏支線走完。
{
  const p = player();
  assert.deepEqual(p.offers('corin').filter((id) => id.startsWith('tide')), []);
  await investigate(p);
  await p.talk('tide-expose', '一起去');
  assert(p.side.choice === 'exposed' && p.won.includes(TIDE) && joined(p.side) && hunting(p.side));
  assert(!p.offers('runner').length, '抓了人還能勒索');
  await errands(p, true);
  assert.equal(quota(p.side), 2);
  p.side.avenged = p.side.rod = p.side.prosper = p.side.seed = true;
  p.more = { hour: 0, cleared: true };
  if (p.offers('mailbox').includes('crate-letter')) {
    await p.talk('crate-letter', '我來辦');
    for (const id of ['crate-ash', 'crate-stamp', 'crate-bill', 'crate-door']) await p.talk(id);
    assert(p.side.pin && p.won.includes(CRATE));
  } else assert.fail('沒有收到琥珀燈籍的信');
  await p.talk('morning-ask', '謝謝');
  await p.reach(MORNING, 'sleep-loft');
  await p.talk('morning-window');
  assert(p.won.includes(MORNING) && new Set(p.won).size === p.won.length);
  assert.equal(p.won.length, 5);
}
// 私下勒索：瓦爾不歸隊。退回圖紙、付撫卹金、除掉三個人以後才補得回來。
{
  const p = player();
  await investigate(p);
  await p.talk('tide-blackmail', '把圖紙');
  assert(p.side.choice === 'blackmail' && !joined(p.side) && !hunting(p.side));
  assert(!p.offers('corin').includes('tide-expose'), '勒索完還能告發');
  assert.equal(quota(p.side), 3);
  p.more.hour = 0;
  await p.talk('redeem-post', '投進去');
  await p.talk('redeem-pay');
  assert(p.side.posted && p.side.paid && hunting(p.side));
  Object.assign(p.side, { avenged: true, choice: 'redeemed' });
  assert(joined(p.side) && !hunting(p.side));
  await p.talk('redeem-val');
  await errands(p, false);
}
// ---- 存檔 ----
{
  const save = openSave({ floor: FLOOR, adapter: memoryAdapter(), handle: 'tester' }),
    side = (more) => ({ ...untouched(), ...more }),
    write = async (now) => {
      const r = await save.patch((w) => recordSide(w, now));
      assert(r.ok, r.reason);
      return r.doc;
    },
    keys = (doc) => doc.key_items.map((o) => o.item_id).sort();
  await save.load();
  let doc = await write(side({ clues: ['chart', 'clinic'], choice: 'blackmail', box: true }));
  assert.deepEqual(keys(doc), ['key_f043_forged_tide_chart', 'key_f043_rian_confession', 'key_f043_tower_shortcut_map']);
  assert.equal(doc.world_flags.flag_f043_traitor_choice, 'blackmail');
  // 另一頁晚到的告發蓋不掉已經做過的處置，補贖可以。
  doc = await write(side({ choice: 'exposed' }));
  assert.equal(doc.world_flags.flag_f043_traitor_choice, 'blackmail');
  doc = await write(side({ choice: 'redeemed', posted: true, paid: true, avenged: true, truth: 'mercy_concealed' }));
  assert.equal(doc.world_flags.flag_f043_traitor_choice, 'redeemed');
  assert.deepEqual(keys(doc), ['key_f043_forged_tide_chart']);
  doc = await write(side({ choice: 'blackmail', prosper: true, handed: true, pin: true, morning: true }));
  assert.equal(doc.world_flags.flag_f043_traitor_choice, 'redeemed');
  assert.deepEqual(keys(doc), ['key_f043_echo_of_five_shuttles', 'key_f043_five_shuttle_pin', 'key_f043_forged_tide_chart']);
  assert(['flag_f043_town_prosperity', 'flag_f043_amber_crate_sealed', 'flag_f043_fifth_morning_seen'].every((f) => doc.world_flags[f] === true));
  assert.equal(doc.inventory.items.filter((o) => o.item_id === 'gear_f043_lake_grip').length, 1);
  assert(!owesSide(doc, gather(doc.floor043_world.side, untouched())));
  for (const broken of [{ clues: 'chart', choice: 'king', truth: 3, supplies: [1, 'x'] }]) assert.deepEqual(gather(broken, untouched()), untouched());
  assert.deepEqual(Object.keys(blankPlot()).filter((k) => !(k in untouched())), []);
  save.close();
}
// ---- 價錢 ----
const GEM = 'cons_f043_heal_crystal';
assert.equal(priceOf('luna', GEM), 2800);
assert.equal(priceOf('luna', GEM, [], { choice: 'exposed' }), 2520);
assert.equal(priceOf('luna', GEM, [], { choice: 'exposed', prosper: true }), 2100);
// ---- 逃犯 ----
// 平時不在場，叫了才現身，三個都倒下就不再回來。
{
  const rules = JSON.parse(readFileSync(new URL('../../shared/stats/stats-rules.json', import.meta.url))),
    duel = createDuel({ level: 90, rules, camp: outlaws.map((q, i) => ({ ...q, x: 3 * i, z: 0 })), roll: () => 0.5 }),
    at = { x: 0, z: -8 },
    run = (s) => {
      for (let n = 0; n < s * 60; n++) ((duel.hero.hp = duel.hero.max), duel.step(1 / 60, at, { facing: null }));
    };
  run(30);
  assert.equal(duel.outlaws, 0, '還沒結案就出現了');
  duel.ambush();
  run(3);
  assert.equal(duel.outlaws, 3);
  let hurt = 0;
  for (let n = 0; n < 40 * 60; n++) {
    const before = duel.hero.hp;
    duel.step(1 / 60, at, { facing: null });
    if (duel.hero.hp < before) hurt++;
    duel.hero.hp = duel.hero.max;
  }
  assert(hurt > 3, '逃犯不會還手');
  duel.ambush();
  assert.equal(duel.outlaws, 3);
}
// 照正常等級走過去揮劍，三個都打得倒，倒下以後不再回來。
{
  const rules = JSON.parse(readFileSync(new URL('../../shared/stats/stats-rules.json', import.meta.url))),
    duel = createDuel({ level: 60, rules, camp: outlaws.map((q, i) => ({ ...q, x: 3 * i, z: 0 })), roll: () => 0.5 }),
    at = { x: 0, z: -4 },
    DT = 1 / 60;
  duel.step(DT, at, {});
  duel.ambush();
  let t = 0,
    low = 1;
  for (; t < 240 && duel.outlaws && !duel.hero.dead; t += DT) {
    const { hero } = duel,
      foe = duel.foes.filter((q) => q.state !== 'dead').sort((a, b) => hypot(a.x - at.x, a.z - at.z) - hypot(b.x - at.x, b.z - at.z))[0],
      d = hypot(foe.x - at.x, foe.z - at.z),
      way = Math.atan2(foe.x - at.x, foe.z - at.z),
      m = foe.move;
    if (m && m.plan.wind - foe.t < 0.16 && m.plan.wind > foe.t) duel.do('dodge', way + Math.PI / 2);
    else if (hero.hp < hero.max * 0.35 && duel.do('crystal'));
    else if (hero.hp < hero.max * 0.55 && !m) duel.do('potion');
    else if (d < 2.6 && !hero.act) duel.do('attack', way);
    const wish = duel.step(DT, at, { facing: d > 1.7 ? way : null, moving: d > 1.7 });
    if (wish.push) ((at.x += wish.push.x), (at.z += wish.push.z));
    else if (!wish.hold && d > 1.7) ((at.x += Math.sin(way) * 4.6 * wish.pace * DT), (at.z += Math.cos(way) * 4.6 * wish.pace * DT));
    low = Math.min(low, hero.hp / hero.max);
  }
  assert.equal(duel.outlaws, 0, `${t.toFixed(0)} 秒還打不倒逃犯，生命剩 ${duel.hero.hp}`);
  for (let k = 0; k < 90 * 60; k++) duel.step(DT, at, {});
  assert.equal(duel.outlaws, 0, '倒下的逃犯又站起來了');
  console.log(`outlaws down in ${t.toFixed(0)} s, lowest HP ${(100 * low).toFixed(0)}%`);
}
// ---- 那個清晨 ----
for (const c of [{ side: untouched(), kinds: 0 }, { side: { ...untouched(), rod: true, choice: 'exposed', truth: 'revealed', prosper: true }, kinds: 5 }]) {
  const list = dawn.lines(c);
  assert(list[0][0] === 0 && list.at(-1)[0] < dawn.length && list.every(([t, l], i) => l.length === 2 && l.every(Boolean) && (!i || t > list[i - 1][0])));
}
console.log(`PASS five quests, two verdicts, redemption, one reward each, no save rollback`);
