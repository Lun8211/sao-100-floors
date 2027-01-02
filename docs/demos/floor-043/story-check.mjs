// 人物、對話和第一個任務的檢查。無需瀏覽器，任務紀錄用記憶體裡的替身。
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { memoryAdapter, openSave } from '../../shared/aincrad-save/save.js';
import { createQuestLog } from '../../shared/quest-log/quest-log.js';
import { createInteractTargets } from '../../shared/interact/target.js';
import { gate, point, step } from './layout.js';
import { createGround, lead, townSolids, zoneOf } from './walk.js';
import { owesAct, recordAct } from './passage.js';
import { payBill, shortOf, stocked, takeLoot, worthOf } from './purse.js';
import { expToNext, loot } from './duel-plan.js';
import { ASCENT, EARTH, FIRE, FLOOR, GROVE, METAL, OIL, QUEST, SUMMIT, WATER, bearing, bill, bills, everyScene, gifts, goals, people, quests, sceneOf, sites, skyline, spots, stageOf } from './story.js';
import { FORK, GLAZE, PATTENS, RESUME, WATERSKIN, WEDGE, hushed, lay, owesEarth, owesSpire, recordEarth, recordSpire, rise, rough } from './wares.js';
import { AMBER, BELL, BLOSSOM, CANVAS, COG, GEM, HIGH, HONEY, MID, PLUGS, POWDER, PURE, SALT, SALVE, SILK, STRAPS, about, achieved, blend, calm, cold, fresh, join, lit, merge, mix, oilIn, owesGrove, owesKiln, owesRail, owesTide, priceOf, recordGrove, recordKiln, recordRail, recordTide, shelves, still, trade, accepts, offerFor, resell } from './wares.js';
import { arena, altar, blooming, chests, coat, thicket } from './root-plan.js';
import { valve } from './kiln-plan.js';
import { boarding, caches, court, hoard, landing, plate, rests, stands, upper } from './rail-plan.js';
import { buoys, court as pool, hoard as saltbox, inSea, winch } from './tide-plan.js';
import { createTurning, heaves, turns } from './valve.js';
import { baskets, boulder, caches as vaults, court as scaffold, hoard as orangebox, marks, pins, rests as troughs, stones, wedge, wedges } from './quarry-plan.js';

const { hypot, sin, cos, PI } = Math;
const solids = townSolids(),
  ground = createGround({ footing: () => 0, solids });

// 站位：在城裡，不陷進牆或攤位，面前兩公尺站得了人，模型檔都在。
// 塔裡營地的人另外查，見 spire-check.mjs。
const ashore = [...spots.values()].filter((p) => !p.y);
assert.deepEqual([...spots.keys()].filter((id) => spots.get(id).y), ['wren', 'barton']);
for (const p of ashore) {
  assert.equal(zoneOf(p), 'city', p.id);
  const others = createGround({ footing: () => 0, solids: solids.filter((o) => hypot(o.x - p.x, o.z - p.z) > 1e-6) });
  assert(others.free(p.x, p.z), p.id + ' 站在障礙裡');
  assert(!ground.free(p.x, p.z), p.id + ' 可以直接穿過去');
  if (p.id === 'telescope') continue;
  assert(ground.free(p.x + 1.8 * sin(p.yaw), p.z + 1.8 * cos(p.yaw)), p.id + ' 面前站不下人');
}
// 共用模型在站上，本層專屬的登記在資產清單。
const stored = JSON.parse(readFileSync(new URL('./asset-manifest.json', import.meta.url), 'utf8')).files;
for (const p of people) assert(p.model.startsWith('../') ? existsSync(new URL(p.model, import.meta.url)) : stored[p.model], p.model);

// 不用傳送，從廣場沿街走得到每一處互動距離以內。
function travel(p, to, stop) {
  for (let n = 0; n < 12000; n++) {
    const d = hypot(to.x - p.x, to.z - p.z);
    if (d < stop) return p;
    const q = ground.move(p, ((to.x - p.x) / d) * 0.15, ((to.z - p.z) / d) * 0.15);
    if (hypot(q.x - p.x, q.z - p.z) < 0.004) return null;
    p = q;
  }
  return null;
}
const street = (i, r, x = 0) => {
  const [e, , s] = point(i * step, r, x, 0);
  return { x: e, z: s };
};
const routes = {
  hazel: [street(1, 100)],
  corin: [street(1, 100)],
  gareth: [street(1, 96, 3)],
  selena: [{ x: -4, z: -22 }],
  marla: [street(3, 60, 8), street(3, 150, 7)],
  luna: [street(1, 100), street(1, 360, 7)],
  telescope: [street(1, 100), street(1, gate - 20, 7)],
  val: [street(1, 100), street(1, gate - 30, 3)],
  dyer: [street(1, 100), street(1, 140), street(1, 173.6, -7)],
  silver: [street(0, 32, 0), street(0, 62, -1), street(0, 118, 0), street(0, 172.3, 7)],
  tackle: [street(1, 100), street(1, 360, 7), street(1, 796.7, 7)],
  desk: [street(2, 60, 7), street(2, gate - 60, 2)],
  alden: [street(2, 60, 7), street(2, gate - 60, 2)],
  rowan: [street(0, 32, 0), street(0, 62, -1), street(0, 118, 0), street(0, 140, 0), street(0, gate - 40, 3)],
  chimes: [street(1, 40, 4), { x: 50, z: 6 }],
  wagon: [street(0, 32, 0), street(0, 62, -1), street(0, 118, 0), street(0, 140, 0), street(0, gate - 40, 3)],
};
for (const [id, stops] of Object.entries(routes)) {
  let p = ground.settle({ x: 0, z: 11.5 });
  // 繞開廣場正中的傳送門。
  for (const to of [{ x: 9 * Math.sign(stops[0].x || 1), z: 6 }, ...stops]) p = p && travel(p, to, 1.5);
  assert(p && travel(p, spots.get(id), 2.5), '走不到 ' + id);
}

assert.deepEqual(Object.keys(routes).sort(), ashore.map((p) => p.id).sort(), '有人沒查走不走得到');
// 城外的地點：斷矛在軸木林的祭壇後面，刻字在鳴汽谷的銅閥上。
assert.deepEqual([...sites.keys()], ['spears', 'lid', 'claws', 'wedge1', 'wedge2', 'marks', 'relic', 'aidbox', 'camp', 'base', 'plaza', 'plate']);
for (const id of ['wedge1', 'wedge2', 'marks']) assert.equal(zoneOf(sites.get(id)), 'W05', id);
// 採石場裡每個能按的東西也彼此隔得開。楔子散在刑場上，主楔撬掉以後才看得到，不算。
{
  const list = [...baskets, ...pins.map((o) => ({ ...o, id: 'pin-' + o.id })), ...stones, ...wedges, wedge, boulder, ...troughs, ...vaults];
  for (const [i, p] of list.entries()) for (const q of list.slice(i + 1)) assert(hypot(p.x - q.x, p.z - q.z) > 2.4, `${p.id} 和 ${q.id} 太近`);
  for (const p of list) assert.equal(zoneOf(p), 'W05', p.id);
  assert(hypot(marks.x - scaffold.x, marks.z - scaffold.z) < scaffold.radius && zoneOf(orangebox) === 'F08');
}
assert(zoneOf(sites.get('spears')) === 'W03' && hypot(sites.get('spears').x - altar.x, sites.get('spears').z - altar.z) < arena);
for (const id of ['claws', 'plate']) assert.equal(zoneOf(sites.get(id)), 'W01', id);
// 洛安在城外的兩個位置：碼頭離礦車近，台地上不站進決戰的圈子。
assert(zoneOf(stands.dock) === 'W01' && hypot(stands.dock.x - boarding.x, stands.dock.z - boarding.z) < 7);
assert(zoneOf(stands.terrace) === 'W01' && hypot(stands.terrace.x - court.x, stands.terrace.z - court.z) > court.radius);
// 鳴鉚嶺上每個能按的東西彼此隔得開，提示不會搶錯。
{
  const list = [boarding, upper, plate, ...rests, ...caches, stands.dock, stands.terrace];
  for (const [i, p] of list.entries()) for (const q of list.slice(i + 1)) assert(hypot(p.x - q.x, p.z - q.z) > 2.6, `${p.id} 和 ${q.id} 太近`);
  assert(hypot(landing.x - court.x, landing.z - court.z) < court.radius && zoneOf(hoard) === 'F09');
}
// 鏡堤：航標和決戰的水域都在海上，鹽箱在淺藍花海，絞盤和瓦爾不搶同一個提示。
for (const p of [...buoys, pool]) assert(inSea(p) && zoneOf(p) === 'W02', p.id ?? 'court');
assert.equal(zoneOf(saltbox), 'F01');
assert(hypot(winch.x - spots.get('val').x, winch.z - spots.get('val').z) > 1.6);
assert(zoneOf(sites.get('lid')) === 'W04' && sites.get('lid').x === valve.x);

// 對話：每一段都有中英文，選項指得到，做得到的事只有接任務和各步驟，也都走得出來。
const steps = [...quests.values()].flatMap((q) => q.steps),
  deeds = ['accept', 'accept-oil', 'accept-grove', 'accept-fire', 'accept-earth', 'accept-metal', 'accept-water', 'accept-ascent', 'accept-summit', 'life:patch', 'wedges', 'chimes', 'board', ...Object.keys(shelves).map((id) => 'shop:' + id), ...steps.map((s) => s.id)],
  stages = [...Object.keys(goals), 'ready', 'filled', 'rooted', 'cooled', 'raised', 'struck', 'crossed', 'climbed', 'sounded', 'dawned'],
  everyone = new Map([...spots, ...sites]);
const pair = (t, where) => assert(t.length === 2 && t.every((s) => typeof s === 'string' && s.trim()), where);
let lines = 0;
for (const [id, own] of Object.entries(everyScene)) {
  assert(everyone.has(id), id);
  pair(everyone.get(id).name, id);
  for (const [stage, nodes] of Object.entries(own)) {
    // 帶 -late 的是土境還沒走時的說法，帶 -last 的是最後才走土境時的說法。
    assert(['any', 'camped', 'dawned', ...Object.keys(goals)].includes(stage.replace(/-(late|last)$/, '')), id + ' ' + stage);
    const seen = new Set(['start']);
    for (const name of seen) {
      const node = nodes[name];
      assert(node?.lines.length, `${id}.${stage}.${name}`);
      for (const t of node.lines) {
        pair(t, `${id}.${stage}.${name}`);
        assert(!/魔法|附魔|magic/i.test(t.join()), '本層沒有魔法');
        lines++;
      }
      for (const c of node.choices ?? []) {
        pair(c.text, id);
        for (const d of c.do ?? []) assert(deeds.includes(d), d);
        if (c.to) seen.add(c.to);
      }
    }
    assert.equal(seen.size, Object.keys(nodes).length, `${id}.${stage} 有走不到的段落`);
  }
}
const all = ['metal', 'water', 'wood', 'fire', 'earth'];
// 三顆路石的話看能去哪裡當場湊出來，另外在 spire-check.mjs 查。
const sayings = [...everyone.keys()].filter((id) => !['plaza', 'base', 'camp'].includes(id));
for (const id of sayings) for (const stage of stages) for (const on of [[], ['wood', 'fire'], ['wood', 'fire', 'earth'], ['wood', 'fire', 'metal'], ['wood', 'fire', 'metal', 'water'], all]) assert(sceneOf(id, stage, on).start, id + ' ' + stage);

// 任務：照順序走，跳步無效，重開續做，獎勵只有一份，壞掉的紀錄不覆寫。
const box = new Map(),
  storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) },
  open = () => createQuestLog({ quests, storage });
let log = open();
assert.equal(stageOf(log), 'new');
assert.equal((await log.advance(FLOOR, QUEST, 'see-five-marks')).ok, false, '沒接任務也能前進');
assert.equal(box.size, 0, '還沒接任務就寫了紀錄');
assert((await log.accept(FLOOR, QUEST)).ok);
assert.equal((await log.advance(FLOOR, QUEST, 'take-blueprint')).ok, false, '跳過了前面的步驟');
for (const id of ['hear-corin', 'see-five-marks', 'ask-val']) {
  assert.equal(stageOf(log), id);
  assert(!owesAct({ world_flags: { flag_f043_arrived: true } }, id), '還沒到幕末就要發東西');
  assert((await log.advance(FLOOR, QUEST, id)).ok);
  log = open();
}
assert.equal(stageOf(log), 'take-blueprint');
assert((await log.advance(FLOOR, QUEST, 'take-blueprint')).ok);
assert.equal(stageOf(log), 'ready');
const twin = open(),
  prizes = await Promise.all([log.claim(FLOOR, QUEST), twin.claim(FLOOR, QUEST), log.claim(FLOOR, QUEST)]);
assert.deepEqual(prizes.filter(Boolean).map((p) => p.id), ['key_f043_five_realm_blueprint']);
assert.equal(stageOf(open()), 'done');
// 第二件事：第一幕走完才接得到，剪娘那一步靠戰利品推進，付完帳才算完成。
assert((await log.accept(FLOOR, OIL)).ok);
assert.equal(stageOf(log), 'cut-shears');
assert.equal((await log.advance(FLOOR, OIL, 'fill-flask')).ok, false, '沒打剪娘就能灌油');
assert((await log.advance(FLOOR, OIL, 'cut-shears')).ok);
log = open();
assert.equal(stageOf(log), 'fill-flask');
assert((await log.advance(FLOOR, OIL, 'fill-flask')).ok);
assert.equal(stageOf(log), 'filled');
assert(await log.claim(FLOOR, OIL));
assert.equal(await log.claim(FLOOR, OIL), null);
assert.equal(stageOf(open()), 'oiled');
// 斷根之林：七步照順序，每一步重開都接得上，懸賞只領一次。
assert((await log.accept(FLOOR, GROVE)).ok);
for (const { id } of quests.get(GROVE)?.steps ?? [...quests.values()].find((q) => q.id === GROVE).steps) {
  assert.equal(stageOf(log), id);
  if (id !== 'report-corin') assert.equal((await log.advance(FLOOR, GROVE, 'report-corin')).ok, false, '沒打完就能領懸賞');
  assert((await log.advance(FLOOR, GROVE, id)).ok);
  log = open();
}
assert.equal(stageOf(log), 'rooted');
assert(await log.claim(FLOOR, GROVE));
assert.equal(await log.claim(FLOOR, GROVE), null);
assert.equal(stageOf(open()), 'regrown');
// 減壓古窯：八步照順序，重開接得上，懸賞只領一次。
assert((await log.accept(FLOOR, FIRE)).ok);
for (const { id } of [...quests.values()].find((q) => q.id === FIRE).steps) {
  assert.equal(stageOf(log), id);
  if (id !== 'report-fire') assert.equal((await log.advance(FLOOR, FIRE, 'report-fire')).ok, false, '沒打完就能領懸賞');
  assert((await log.advance(FLOOR, FIRE, id)).ok);
  log = open();
}
assert.equal(stageOf(log), 'cooled');
assert(await log.claim(FLOOR, FIRE));
assert.equal(await log.claim(FLOOR, FIRE), null);
assert.equal(stageOf(open()), 'windblown');
// 階硯鎮楔：九步照順序，重開接得上，懸賞只領一次。已經先接了金境的舊存檔把金、水走完再輪到它。
{
  const early = new Map(box),
    past = createQuestLog({ quests, storage: { getItem: (k) => early.get(k) ?? null, setItem: (k, v) => early.set(k, v) } });
  assert((await past.accept(FLOOR, METAL)).ok);
  assert.equal(stageOf(past), 'win-ambers');
  for (const [quest, after] of [[METAL, 'ringing'], [WATER, 'windblown'], [EARTH, 'stilled']]) {
    if (quest !== METAL) assert((await past.accept(FLOOR, quest)).ok);
    for (const { id } of [...quests.values()].find((q) => q.id === quest).steps) (assert.equal(stageOf(past), id), assert((await past.advance(FLOOR, quest, id)).ok));
    assert(await past.claim(FLOOR, quest));
    assert.equal(stageOf(past), after);
  }
}
assert((await log.accept(FLOOR, EARTH)).ok);
for (const { id } of [...quests.values()].find((q) => q.id === EARTH).steps) {
  assert.equal(stageOf(log), id);
  if (id !== 'report-earth') assert.equal((await log.advance(FLOOR, EARTH, 'report-earth')).ok, false, '沒打完就能領懸賞');
  assert((await log.advance(FLOOR, EARTH, id)).ok);
  log = open();
}
assert.equal(stageOf(log), 'raised');
assert(await log.claim(FLOOR, EARTH));
assert.equal(await log.claim(FLOOR, EARTH), null);
assert.equal(stageOf(open()), 'rekindled');
// 空車撞閘：六步照順序，重開接得上，懸賞只領一次。
assert((await log.accept(FLOOR, METAL)).ok);
for (const { id } of [...quests.values()].find((q) => q.id === METAL).steps) {
  assert.equal(stageOf(log), id);
  if (id !== 'report-metal') assert.equal((await log.advance(FLOOR, METAL, 'report-metal')).ok, false, '沒打完就能領懸賞');
  assert((await log.advance(FLOOR, METAL, id)).ok);
  log = open();
}
assert.equal(stageOf(log), 'struck');
assert(await log.claim(FLOOR, METAL));
assert.equal(await log.claim(FLOOR, METAL), null);
assert.equal(stageOf(open()), 'ringing');
// 凝霜踏潮：八步照順序，重開接得上，懸賞只領一次。
assert((await log.accept(FLOOR, WATER)).ok);
for (const { id } of [...quests.values()].find((q) => q.id === WATER).steps) {
  assert.equal(stageOf(log), id);
  if (id !== 'report-water') assert.equal((await log.advance(FLOOR, WATER, 'report-water')).ok, false, '沒打完就能領懸賞');
  assert((await log.advance(FLOOR, WATER, id)).ok);
  log = open();
}
assert.equal(stageOf(log), 'crossed');
assert(await log.claim(FLOOR, WATER));
assert.equal(await log.claim(FLOOR, WATER), null);
assert.equal(stageOf(open()), 'stilled');
// 孤塔的兩段：領完一段才接得到下一段，照順序走，重新打開也接得回去。
for (const [quest, ready, after] of [[ASCENT, 'climbed', 'encamped'], [SUMMIT, 'sounded', 'dawned']]) {
  assert((await log.accept(FLOOR, quest)).ok);
  for (const { id } of [...quests.values()].find((q) => q.id === quest).steps) {
    assert.equal(stageOf(log), id);
    assert((await log.advance(FLOOR, quest, id)).ok);
    log = open();
  }
  assert.equal(stageOf(log), ready);
  assert(await log.claim(FLOOR, quest));
  assert.equal(await log.claim(FLOOR, quest), null);
  assert.equal(stageOf(open()), after);
}
const [key] = box.keys();
box.set(key, '{');
log = open();
await log.accept(FLOOR, QUEST);
assert.equal(box.get(key), '{');
assert(log.warning);
// 直達網址只在記憶體裡走。
const guest = createQuestLog({ quests, memoryOnly: true, storage: { getItem: assert.fail, setItem: assert.fail } });
await guest.accept(FLOOR, QUEST);
assert.equal(stageOf(guest), 'hear-corin');

// 每一步的指引都指向說得出那一步的人或物，那一步也只有一處做得到。
for (const { id } of steps) {
  // 城外的一步由世界裡發生的事推進，不在城裡的對話完成。
  if (goals[id].place) {
    // 每一步在哪一區。
    const zone = { 'cut-shears': 'F06', 'mend-puppet': 'F06', 'win-gears': 'F07', 'pack-cloak': 'W03', 'shut-valve': 'W04', 'slay-kael': 'W04', 'read-lid': 'W04', 'win-ambers': 'F09', 'ram-gate': 'W01', 'slay-gengjun': 'W01', 'read-plate': 'W01', 'win-powder': 'F01', 'light-buoy-1': 'W02', 'light-buoy-2': 'W02', 'light-buoy-3': 'W02', 'slay-serentis': 'W02', 'win-joints': 'F08', 'pin-bridge-1': 'W05', 'pin-bridge-2': 'W05', 'pin-bridge-3': 'W05', 'pry-wedge': 'W05', 'slay-targon': 'W05', 'read-marks': 'W05', 'enter-tower': 'W02', 'cross-bridge-1': 'W02', 'cross-bridge-2': 'W02', 'light-waystone': 'W02', 'cross-bridge-3': 'W02', 'open-hall': 'W02', 'slay-azrael': 'W02' }[id] ?? 'W03';
    assert.equal(zoneOf(goals[id].place), zone, id);
    if (goals[id].quest === FIRE) {
      const done = { ...cold(), goggles: true, cloak: true, valve: true, cleared: true, read: true };
      assert(!achieved(id, fresh()) && achieved(id, fresh(), done), id);
    }
    if (goals[id].quest === METAL) {
      const done = { ...still(), bracers: true, gate: true, cleared: true, read: true };
      assert(!achieved(id, fresh()) && achieved(id, fresh(), cold(), () => 0, done), id);
    }
    if (goals[id].quest === EARTH) {
      const done = { ...rough(), treads: true, bridges: 3, wedge: true, cleared: true, read: true };
      assert(!achieved(id, fresh()) && achieved(id, fresh(), cold(), () => 0, still(), calm(), done), id);
    }
    if (goals[id].quest === WATER) {
      const done = { ...calm(), boots: true, lit: buoys.map((o) => o.id), cleared: true, read: true };
      assert(!achieved(id, fresh()) && achieved(id, fresh(), cold(), () => 0, still(), done), id);
    }
    if ([ASCENT, SUMMIT].includes(goals[id].quest)) {
      const done = { ...hushed(), entered: true, climbed: 3, camp: true, opened: true, cleared: true };
      assert(!achieved(id, fresh()) && achieved(id, fresh(), cold(), () => 0, still(), calm(), rough(), done), id);
    }
    if (goals[id].quest === GROVE) {
      const done = { ...fresh(), burls: ['burl1', 'burl2', 'burl3'], mended: 1, cleared: true, read: true };
      assert(!achieved(id, fresh()) && achieved(id, done), id);
    }
    continue;
  }
  const doers = [...spots.keys()].filter((who) => Object.values(sceneOf(who, id)).some((n) => n.choices?.some((c) => c.do?.includes(id))));
  assert.deepEqual(doers, [goals[id].at], id);
}
const oilers = [...spots.keys()].filter((who) => Object.values(sceneOf(who, 'done')).some((n) => n.choices?.some((c) => c.do?.[0] === 'accept-oil')));
assert.deepEqual(oilers, [goals.done.at]);
const wardens = [...spots.keys()].filter((who) => Object.values(sceneOf(who, 'oiled')).some((n) => n.choices?.some((c) => c.do?.[0] === 'accept-grove')));
assert.deepEqual(wardens, [goals.oiled.at]);
// 隔著城牆時先指向木門，走到門口才指向花海。回程也一樣。
{
  const shears = goals['cut-shears'].place,
    marla = spots.get('marla'),
    gateway = lead(marla, shears);
  assert(gateway !== shears && hypot(gateway.x - point(2 * step, gate)[0], gateway.z - point(2 * step, gate)[2]) < 6);
  assert.equal(lead(gateway, shears), shears);
  assert(lead(shears, marla) !== marla);
}
const smiths = [...spots.keys()].filter((who) => Object.values(sceneOf(who, 'regrown')).some((n) => n.choices?.some((c) => c.do?.[0] === 'accept-fire')));
assert.deepEqual(smiths, [goals.regrown.at]);
const masons = [...spots.keys()].filter((who) => Object.values(sceneOf(who, 'windblown')).some((n) => n.choices?.some((c) => c.do?.[0] === 'accept-earth')));
assert.deepEqual(masons, [goals.windblown.at]);
// 走土境的時候，誰也不會搶先派金境和水境的差事。
for (const stage of ['windblown', ...[...quests.values()].find((q) => q.id === EARTH).steps.map((s) => s.id), 'raised']) for (const who of spots.keys()) for (const on of [['wood', 'fire'], ['wood', 'fire', 'metal'], ['wood', 'fire', 'metal', 'water']]) assert(!Object.values(sceneOf(who, stage, on)).some((n) => n.choices?.some((c) => ['accept-metal', 'accept-water'].includes(c.do?.[0]))), who + ' ' + stage);
const carters = [...spots.keys()].filter((who) => Object.values(sceneOf(who, 'rekindled')).some((n) => n.choices?.some((c) => c.do?.[0] === 'accept-metal')));
assert.deepEqual(carters, [goals.rekindled.at]);
const divers = [...spots.keys()].filter((who) => Object.values(sceneOf(who, 'ringing')).some((n) => n.choices?.some((c) => c.do?.[0] === 'accept-water')));
assert.deepEqual(divers, [goals.ringing.at]);
// 塔上的刻紋在首領倒下那一刻就亮，望遠鏡裡看到的要跟得上。
// 五境的先後不固定，所以照實際亮了哪幾枚寫，每一枚都要說到，亮的和暗的不能弄混。
{
  const mark = { metal: '金', water: '水', wood: '木', fire: '火', earth: '土' };
  for (let n = 1; n < 32; n++) {
    const on = all.filter((_, i) => n & (1 << i)),
      [zh, en] = skyline(on).start.lines[0],
      [bright, dark = ''] = zh.replace('塔門上方，', '').split('刻紋亮著。');
    pair([zh, en], 'telescope');
    if (n === 31) continue;
    for (const k of all) assert((on.includes(k) ? bright : dark).includes(mark[k]) && !(on.includes(k) ? dark : bright).includes(mark[k]), zh);
  }
  assert.equal(sceneOf('telescope', 'see-five-marks', ['wood']), everyScene.telescope['see-five-marks']);
  assert.deepEqual(sceneOf('telescope', 'slay-targon', ['wood', 'fire']), skyline(['wood', 'fire']));
}
const givers = [...spots.keys()].filter((who) => Object.values(sceneOf(who, 'new')).some((n) => n.choices?.some((c) => c.do?.[0] === 'accept')));
assert.deepEqual(givers.sort(), ['corin', 'hazel']);

// 幕末：旗標和兩件東西進共用存檔，只給一次，別的資料不動，之後被劇情收走也不補。
const save = openSave({ floor: FLOOR, adapter: memoryAdapter(), legacy: null });
await save.patch((w) => w.setWorld({ viewer: { last: 'C01' } }));
const before = (await save.load()).doc;
assert(!owesAct(before, 'new') && !owesAct(null, 'done') && owesAct(before, 'hear-corin') && owesAct(before, 'done'));
await save.patch((w) => recordAct(w, 'new', gifts));
assert.deepEqual((await save.load()).doc.world_flags, before.world_flags);
await save.patch((w) => recordAct(w, 'hear-corin', gifts));
let { doc } = await save.load();
assert.equal(doc.world_flags.flag_f043_arrived, true);
assert(!('flag_f043_story_act1' in doc.world_flags) && !doc.key_items.length && owesAct(doc, 'done'));
for (let i = 0; i < 2; i++) assert((await save.patch((w) => recordAct(w, 'done', gifts))).ok);
({ doc } = await save.load());
assert.equal(doc.world_flags.flag_f043_story_act1, true);
assert(!owesAct(doc, 'done'));
assert.deepEqual(doc.key_items.map((k) => k.item_id), ['key_f043_five_realm_blueprint']);
const oil = doc.inventory.items.filter((i) => i.item_id === 'gear_f043_root_oil');
assert.equal(oil.length, 1);
assert(oil[0].key_item && oil[0].indestructible && oil[0].category === 'equipment' && oil[0].qty === 1);
for (const k of ['player', 'progression', 'floor043_world']) assert.deepEqual(doc[k], before[k], k + ' 被改動');
await save.patch((w) => w.removeKeyItem('gear_f043_root_oil', { reason: '測試' }));
await save.patch((w) => recordAct(w, 'done', gifts));
assert(!(await save.load()).doc.inventory.items.some((i) => i.item_id === 'gear_f043_root_oil'));
// 戰利品和帳單：一次寫完，不夠就整筆不動，灌過不再收錢，升級時多的經驗留到下一級。
{
  const before = (await save.load()).doc,
    { level } = before.player;
  const lack = await save.patch(payBill);
  assert(!lack.ok, '沒有材料也能付帳');
  assert.deepEqual((await save.load()).doc.player, before.player);
  const over = 25,
    gain = { exp: expToNext(level) + over, col: 420, items: [{ id: 'mat_f043_crimson_blade', qty: 2 }, { id: 'mat_f043_tung_oil', qty: 1 }] };
  assert((await save.patch((w) => takeLoot(w, gain))).ok);
  const rich = (await save.load()).doc;
  assert.equal(rich.player.level, level + 1);
  assert.equal(rich.player.exp, over);
  assert(rich.player.hp_max > before.player.hp_max);
  const have = (d) => (id) => d.inventory.items.filter((o) => o.item_id === id).reduce((n, o) => n + o.qty, 0);
  assert.equal(shortOf(have(rich), rich.player.col), null);
  assert.equal(shortOf(have(rich), bill.col - 1), 'col');
  for (let i = 0; i < 2; i++) assert((await save.patch(payBill)).ok);
  const paid = (await save.load()).doc;
  assert.equal(paid.player.col, rich.player.col - bill.col);
  for (const id of Object.keys(bill.items)) assert.equal(have(paid)(id), 0);
  assert.equal(paid.world_flags.flag_f043_root_oil_filled, true);
}
// 店鋪：貨都有名稱和說明，錢不夠或壺滿了不扣款，買到的正好一件。
{
  const items = {};
  let money = 1000;
  const book = { col: () => money, add: (n) => (money += n), count: (id) => items[id] ?? 0, give: (id, n) => (items[id] = (items[id] ?? 0) + n) };
  for (const { name, list } of Object.values(shelves)) {
    pair(name, 'shop');
    for (const id in list) pair(about[id].name, id), pair(about[id].note, id);
  }
  assert(trade(book, 'luna', HIGH).ok);
  assert.deepEqual([money, items[HIGH]], [550, 1]);
  assert.equal(trade(book, 'luna', GEM).reason, 'not_enough_col');
  assert.equal(trade(book, 'marla', 'refill', () => true).reason, 'bag_full');
  assert.deepEqual([money, items[GEM], items.refill], [550, undefined, undefined]);
  assert(trade(book, 'dyer', SILK).ok && trade(book, 'luna', MID).ok);
  assert.equal(money, 80);
  money = 1830;
  for (const [who, id] of [['luna', SALVE], ['alden', COG], ['dyer', CANVAS]]) assert(trade(book, who, id).ok, id);
  assert.equal(money, 0);
  money = 1550 + 120;
  for (const [who, id] of [['hazel', HONEY], ['luna', PLUGS]]) assert(trade(book, who, id).ok, id);
  money = 650 + 1800 + 250;
  for (const [who, id] of [['luna', SALT], ['luna', STRAPS], ['tackle', BELL]]) assert(trade(book, who, id).ok, id);
  assert.equal(money, 0);
  assert.equal(trade(book, 'tackle', BELL).reason, 'not_enough_col');
  money = 250 + 1200;
  for (const [who, id] of [['silver', GLAZE], ['luna', PATTENS]]) assert(trade(book, who, id).ok, id);
  assert.equal(money, 0);
  money = 120;
  // 金境打通以後，只有瑪拉的東西打八折。
  assert.equal(priceOf('marla', 'refill'), 150);
  assert.equal(trade(book, 'marla', 'refill').reason, 'not_enough_col');
  assert(trade(book, 'marla', 'refill', () => false, ['wood', 'metal']).ok);
  assert.equal(money, 0);
  for (const who in shelves) for (const id in shelves[who].list) if (who !== 'marla') assert.equal(priceOf(who, id, ['metal']), shelves[who].list[id], id);
  // 回收：原價四成，不受折扣影響，店裡不賣的不收，配給品最後才賣而且只給一成。
  const pocket = { [HIGH]: 1, [MID]: 3, [CANVAS]: 1 },
    till = { col: () => money, add: (n) => (money += n), count: (id) => pocket[id] ?? 0, take: (id, n) => (pocket[id] >= n ? ((pocket[id] -= n), true) : false) };
  money = 0;
  assert.deepEqual(resell(till, 'luna', HIGH), { ok: true, item: HIGH, n: 1, gain: 180, given: false });
  assert.deepEqual([money, pocket[HIGH]], [180, 0]);
  assert.equal(resell(till, 'luna', HIGH).reason, 'not_enough_items');
  assert.equal(resell(till, 'luna', CANVAS).reason, 'no_price');
  assert.equal(resell({ ...till, take: () => false }, 'luna', MID).reason, 'remove_failed');
  assert.deepEqual([1, 2, 3].map(() => resell(till, 'luna', MID, 2).gain), [88, 22, 22]);
  assert.deepEqual([money, pocket[MID]], [312, 0]);
  assert.deepEqual([accepts('marla'), accepts('aidbox')], [[], []]);
  assert(accepts('luna').includes(GEM) && accepts('crystal').includes(MID));
  // 真的寫進共用存檔：扣貨和加錢同進退，讀回來還在。
  const vault = openSave({ floor: FLOOR, adapter: memoryAdapter(), legacy: null });
  await vault.patch((w) => w.addItem(MID, 2, { category: 'consumable' }));
  const sale = (n, fail) =>
    vault.patch((w) => {
      const r = resell({ col: () => w.get().player.col ?? 0, add: (k) => { if (fail || !w.addCol(k)) throw Error('col'); }, count: (id) => w.count(id), take: (id, k) => w.removeItem(id, k) }, 'luna', MID, n);
      if (!r.ok) throw Error(r.reason);
    }).catch((e) => ({ ok: false, reason: e.message }));
  const held = async () => {
    const { doc } = await vault.load();
    return [doc.player.col ?? 0, doc.inventory.items.find((i) => i.item_id === MID)?.qty ?? 0];
  };
  const [purse0] = await held();
  assert((await sale(1)).ok);
  assert.deepEqual(await held(), [purse0 + 88, 1]);
  assert(!(await sale(1, true)).ok);
  assert.deepEqual(await held(), [purse0 + 88, 1]);
  assert((await sale(1)).ok && !(await sale(0)).ok);
  assert.deepEqual(await held(), [purse0 + 110, 0]);
  vault.close();
  // 折到最低也沒有賺頭。
  for (const who in shelves)
    for (const id of accepts(who)) {
      const { col, given } = offerFor(who, id);
      assert(Number.isInteger(col) && col > 0 && !given && pair(about[id].name, id) === undefined);
      if (id in shelves[who].list) assert(col < priceOf(who, id, ['metal', 'water', 'wood', 'fire', 'earth'], { choice: 'exposed', prosper: true }), id);
    }
}
// 護目鏡和斗篷：材料齊了才付得了，一人一件，賣不掉。先齊了材料，任務那一步就算到了。
{
  const have = (d) => (id) => d.inventory.items.filter((o) => o.item_id === id).reduce((n, o) => n + o.qty, 0),
    load = async () => (await save.load()).doc;
  for (const [name, before] of [['fit-goggles', 'win-gears'], ['forge-cloak', 'pack-cloak'], ['fit-treads', 'win-joints'], ['forge-bracers', 'win-ambers'], ['forge-boots', 'win-powder']]) {
    const due = bills[name];
    assert(!(await save.patch((w) => payBill(w, name))).ok, '沒有材料也能付帳');
    assert(!achieved(before, fresh(), cold(), have(await load())));
    const items = Object.entries(due.items).map(([id, qty]) => ({ id, qty }));
    for (const { id } of items) assert(loot[id]?.name_zh && loot[id].name_en, id);
    assert((await save.patch((w) => takeLoot(w, { col: due.col, items }))).ok);
    const rich = await load();
    assert(achieved(before, fresh(), cold(), have(rich)));
    assert.equal(shortOf(have(rich), due.col - 1, due), 'col');
    for (let i = 0; i < 2; i++) assert((await save.patch((w) => payBill(w, name))).ok);
    const paid = await load();
    assert.equal(paid.player.col, rich.player.col - due.col);
    for (const id in due.items) assert.equal(have(paid)(id), 0);
    const gear = paid.inventory.items.filter((o) => o.item_id === due.gear);
    assert(gear.length === 1 && gear[0].key_item && gear[0].indestructible && gear[0].category === 'equipment', due.gear);
  }
}
// 踏潮靴的冷晶粉：高純度一份抵兩份，先收常規的，湊不齊就一樣都不拿。
{
  const due = bills['forge-boots'],
    rest = Object.entries(due.items).filter(([id]) => id !== POWDER).map(([id, qty]) => ({ id, qty }));
  for (const [plain, pure, ok, left] of [[6, 0, true, [0, 0]], [0, 3, true, [0, 0]], [3, 2, true, [1, 0]], [7, 1, true, [1, 1]], [1, 2, false, [1, 2]], [5, 0, false, [5, 0]], [0, 2, false, [0, 2]]]) {
    const shelf = openSave({ floor: FLOOR, adapter: memoryAdapter(), legacy: null });
    await shelf.patch((w) => takeLoot(w, { exp: 0, col: due.col, items: [...rest, { id: POWDER, qty: plain }, { id: PURE, qty: pure }].filter((o) => o.qty) }));
    const count = (d, id) => d.inventory.items.filter((o) => o.item_id === id).reduce((n, o) => n + o.qty, 0),
      d = (await shelf.load()).doc,
      have = (id) => count(d, id);
    assert.equal(worthOf(have, POWDER, due), plain + pure * 2);
    assert.equal(stocked(have, due), ok, plain + ' ' + pure);
    assert.equal(shortOf(have, d.player.col, due), ok ? null : POWDER);
    assert.equal((await shelf.patch((w) => payBill(w, 'forge-boots'))).ok, ok);
    const after = (await shelf.load()).doc;
    assert.deepEqual([count(after, POWDER), count(after, PURE)], left, `${plain} ${pure}`);
    assert.equal(after.player.col, d.player.col - (ok ? due.col : 0));
    shelf.close();
  }
}
// 粉英採得到：第一處在木門外的花叢，往回走幾步仍然是花。
assert(zoneOf(thicket) === 'W03' && blooming(thicket) && !blooming(spots.get('marla')));
// 關閥和撬楔：各三下，按對才前進，一直失手亮區會放寬。
for (const list of [turns, heaves]) {
  let time = 0;
  const game = createTurning({ list, rng: () => 0.5, now: () => time });
  const aim = (hit) => {
    for (let n = 0; n < 4000; n++, time += 7) if (Math.abs(game.pointer() - game.zone.at) < game.zone.half * 0.6 === hit && Math.abs(game.pointer() - game.zone.at) > (hit ? -1 : game.zone.half * 1.5)) return;
    assert.fail('指針走不到');
  };
  const { half } = game.zone;
  for (let i = 0; i < 3; i++) aim(false), assert(!game.press().ok);
  assert(game.zone.half > half && game.step === 0);
  for (let i = 0; i < list.length; i++) aim(true), assert(game.press().ok);
  assert(game.done && !game.press().ok);
}
// 軸木林的進度：只進不退，重寫不重複，記下刻文和木紋。五境齊了塔門才開。
{
  const start = (await save.load()).doc;
  assert.equal(oilIn(start), coat.charges, '灌過油的舊存檔應該有整壺');
  const now = { ...fresh(), oil: 1, burls: ['burl2'], chests: [chests[0].id], mended: 1 };
  assert(owesGrove(start, now) && !owesGrove(null, now));
  assert((await save.patch((w) => recordGrove(w, now))).ok);
  let d = (await save.load()).doc;
  assert(!owesGrove(d, now) && oilIn(d) === 1 && !lit(d).length);
  assert.deepEqual(d.floor043_world.viewer, start.floor043_world.viewer);
  assert.deepEqual(blend(d.floor043_world.act2, { ...fresh(), burls: ['burl1'] }).burls, ['burl2', 'burl1']);
  for (let i = 0; i < 2; i++) assert((await save.patch((w) => recordGrove(w, { ...fresh(), cleared: true, read: true }))).ok);
  d = (await save.load()).doc;
  assert.deepEqual(lit(d), ['wood']);
  assert.deepEqual(d.floor043_world.inscriptions_read, ['wood']);
  assert.equal(d.world_flags.flag_f043_five_inscriptions_count, 1);
  assert(!d.world_flags.flag_f043_tower_gate_open);
  // 古窯同一套規矩。沒動過的不留空紀錄，兩境加起來是兩處刻文、兩種機偶。
  assert(!owesKiln(d, cold()) && !owesKiln(null, { ...cold(), valve: true }));
  const fired = { ...cold(), valve: true, chests: ['kiln1'], tuned: 2 };
  assert(owesKiln(d, fired));
  assert((await save.patch((w) => recordKiln(w, fired))).ok);
  d = (await save.load()).doc;
  assert(!owesKiln(d, fired) && !owesKiln(d, cold()));
  assert.deepEqual(mix(d.floor043_world.kiln, { ...cold(), chests: ['kiln2'] }).chests, ['kiln1', 'kiln2']);
  assert.deepEqual(lit(d), ['wood']);
  assert.equal(d.world_flags.flag_f043_automata_repaired_count, 2);
  for (let i = 0; i < 2; i++) assert((await save.patch((w) => recordKiln(w, { ...cold(), cleared: true, read: true, cloak: true }))).ok);
  d = (await save.load()).doc;
  assert.deepEqual(lit(d).sort(), ['fire', 'wood']);
  assert.deepEqual(d.floor043_world.inscriptions_read, ['wood', 'fire']);
  assert.equal(d.world_flags.flag_f043_five_inscriptions_count, 2);
  assert.equal(d.inventory.items.filter((o) => o.item_id === bills['forge-cloak'].gear).length, 1, '斗篷給了兩件');
  // 鳴鉚嶺同一套規矩：閘門撞開、箱子、餵過的藥罐蟲都記著，打通了閘門一定是開的。
  assert(!owesRail(d, still()) && !owesRail(null, { ...still(), gate: true }));
  const rung = { ...still(), gate: true, chests: ['rail1'], honeyed: 1 };
  assert(owesRail(d, rung));
  assert((await save.patch((w) => recordRail(w, rung))).ok);
  d = (await save.load()).doc;
  assert(!owesRail(d, rung) && !owesRail(d, still()) && !lit(d).includes('metal'));
  assert.deepEqual(join(d.floor043_world.rail, { ...still(), chests: ['pink1'] }).chests, ['rail1', 'pink1']);
  assert(join(null, { ...still(), cleared: true }).gate);
  assert.equal(d.world_flags.flag_f043_automata_repaired_count, 3);
  for (let i = 0; i < 2; i++) assert((await save.patch((w) => recordRail(w, { ...still(), cleared: true, read: true, bracers: true }))).ok);
  d = (await save.load()).doc;
  assert.deepEqual(lit(d).sort(), ['fire', 'metal', 'wood']);
  assert.deepEqual(d.floor043_world.inscriptions_read, ['wood', 'fire', 'metal']);
  assert.equal(d.inventory.items.filter((o) => o.item_id === bills['forge-bracers'].gear).length, 1, '護腕給了兩副');
  assert.deepEqual(d.floor043_world.kiln.chests, ['kiln1'], '記金境動到了古窯');
  // 鏡堤：點過的航標、開過的箱子不會變少，打贏和讀過蠟紙各記一次，靴子只有一雙。
  assert(!owesTide(d, calm()) && !owesTide(null, { ...calm(), lit: ['buoy1'] }));
  const damp = { ...calm(), boots: true, lit: ['buoy2'], chests: ['blue1'], settled: 2 };
  assert(owesTide(d, damp));
  assert((await save.patch((w) => recordTide(w, damp))).ok);
  d = (await save.load()).doc;
  assert(!owesTide(d, damp) && !owesTide(d, calm()) && !lit(d).includes('water'));
  assert.deepEqual(merge(d.floor043_world.tide, { ...calm(), lit: ['buoy1'] }).lit, ['buoy2', 'buoy1']);
  assert.equal(d.world_flags.flag_f043_automata_repaired_count, 4);
  for (let i = 0; i < 2; i++) assert((await save.patch((w) => recordTide(w, { ...calm(), boots: true, cleared: true, read: true }))).ok);
  d = (await save.load()).doc;
  assert.deepEqual(lit(d).sort(), ['fire', 'metal', 'water', 'wood']);
  assert.deepEqual(d.floor043_world.inscriptions_read, ['wood', 'fire', 'metal', 'water']);
  assert.equal(d.inventory.items.filter((o) => o.item_id === bills['forge-boots'].gear).length, 1, '靴子給了兩雙');
  assert.deepEqual(d.floor043_world.rail.chests, ['rail1'], '記水境動到了鳴鉚嶺');
  assert(!d.world_flags.flag_f043_tower_gate_open, '土境還沒過就開了塔門');
  // 階硯臺：放平過的橋、開過的箱子不會變少，打贏了橋和楔子一定都過了，靴子只有一雙。五境齊了塔門就開。
  assert(!owesEarth(d, rough()) && !owesEarth(null, { ...rough(), bridges: 1 }));
  const dusty = { ...rough(), treads: true, bridges: 2, chests: ['earth1'], glazed: 1 };
  assert(owesEarth(d, dusty));
  assert((await save.patch((w) => recordEarth(w, dusty))).ok);
  d = (await save.load()).doc;
  assert(!owesEarth(d, dusty) && !owesEarth(d, rough()) && !lit(d).includes('earth') && !d.world_flags.flag_f043_tower_gate_open);
  assert.deepEqual([lay(d.floor043_world.quarry, { ...rough(), bridges: 1 }).bridges, lay(null, { ...rough(), cleared: true }).bridges, lay(null, { ...rough(), cleared: true }).wedge], [2, 3, true]);
  assert.deepEqual(lay({ bridges: 99, chests: 'x', glazed: -4 }, rough()), { ...rough(), bridges: 3 }, '壞掉的紀錄照範圍收回來');
  assert.equal(d.world_flags.flag_f043_automata_repaired_count, 5);
  for (let i = 0; i < 2; i++) assert((await save.patch((w) => recordEarth(w, { ...rough(), treads: true, cleared: true, read: true }))).ok);
  d = (await save.load()).doc;
  assert.deepEqual(lit(d).sort(), ['earth', 'fire', 'metal', 'water', 'wood']);
  assert.deepEqual(d.floor043_world.inscriptions_read, ['wood', 'fire', 'metal', 'water', 'earth']);
  assert.equal(d.world_flags.flag_f043_five_inscriptions_count, 5);
  assert.equal(d.inventory.items.filter((o) => o.item_id === bills['fit-treads'].gear).length, 1, '踏沙靴給了兩雙');
  assert.deepEqual(d.floor043_world.tide.chests, ['blue1'], '記土境動到了鏡堤');
  assert.equal((await save.load()).doc.world_flags.flag_f043_tower_gate_open, true);
  // 孤塔：上得去的就是走過的，營地點亮後續玩點記在那裡，音叉、第 44 層和最後一擊的獎勵都只給一次。
  assert(!owesSpire(d, hushed()) && !owesSpire(null, { ...hushed(), entered: true }));
  const midway = { ...hushed(), camp: true, chests: ['spire1'], fork: true };
  assert(owesSpire(d, midway));
  assert((await save.patch((w) => recordSpire(w, midway))).ok);
  d = (await save.load()).doc;
  assert(!owesSpire(d, midway) && !owesSpire(d, hushed()));
  assert.deepEqual([d.floor043_world.spire.climbed, d.floor043_world.spire.entered, d.world_flags.flag_f043_tower_camp_reached, d.world_flags.flag_f043_boss_cleared], [2, true, true, undefined]);
  assert.deepEqual(d.progression.resume, { floor: 43, scene: RESUME.scene, safe_point: RESUME.safePoint });
  assert.equal(d.key_items.filter((o) => o.item_id === FORK).length, 1);
  assert(!d.progression.unlocked_floors.includes(44));
  assert.deepEqual(rise({ climbed: 99, chests: 'x', camp: 'yes' }, hushed()), { ...hushed(), entered: true, climbed: 3 }, '壞掉的紀錄照範圍收回來');
  for (let i = 0; i < 2; i++) assert((await save.patch((w) => recordSpire(w, { ...hushed(), cleared: true, fifth: true, lucid: true }))).ok);
  d = (await save.load()).doc;
  assert(d.progression.unlocked_floors.includes(44) && d.progression.cleared_bosses.filter((n) => n === 43).length === 1);
  assert.equal(d.inventory.items.filter((o) => o.item_id === 'acc_f043_fifth_note_clasp').reduce((n, o) => n + o.qty, 0), 1, '護手扣給了兩次');
  for (const flag of ['boss_cleared', 'fifth_note_played', 'azrael_lucid_seen']) assert.equal(d.world_flags['flag_f043_' + flag], true, flag);
  assert.deepEqual(d.floor043_world.spire.chests, ['spire1']);
  assert.deepEqual(d.floor043_world.quarry.chests, ['earth1'], '記孤塔動到了階硯臺');
}
save.close();

// 每個互動點各自分得開，提示哪個就啟動哪個。
for (const p of spots.values()) {
  let used = null;
  const pick = createInteractTargets({ range: 2.6 });
  pick.update([...spots.values()].map((s) => ({ id: s.id, distance: hypot(s.x - p.x, s.z - p.z - 1.5), use: () => (used = s.id) })));
  assert.equal(pick.getInteractTarget(), p.id);
  assert.equal(pick.dispatch({ id: 'world.interact', target: 'other' }), 'rejected');
  pick.dispatch({ id: 'world.interact', target: p.id });
  assert.equal(used, p.id);
}
// 指引箭頭：正前方為零，右手邊為正，跟著鏡頭轉。
const near = (a, b) => assert(Math.abs(a - b) < 1e-9, a + ' ' + b);
near(bearing({ x: 0, z: 0 }, { x: 0, z: -5 }, 0), 0);
near(bearing({ x: 0, z: 0 }, { x: 5, z: 0 }, 0), PI / 2);
near(bearing({ x: 0, z: 0 }, { x: -5, z: 0 }, PI / 2), 0);
console.log(`PASS ${people.length} people, ${spots.size} reachable spots, ${lines} lines, quest order, resume, single reward, save handover`);
