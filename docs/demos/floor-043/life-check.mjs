// 城鎮日常的檢查：地點站得住、每句話都有兩種語言、每個動作都做得成、獎勵只給一次、每一輪的上限守得住、存檔不倒退。無需瀏覽器。
import assert from 'node:assert/strict';
import { memoryAdapter, openSave } from '../../shared/aincrad-save/save.js';
import { loot } from './duel-plan.js';
import * as plan from './life-plan.js';
import { beastScript, counterScript, houseScript, knock, leaseScript, lifeTopics, reliefScript, songs, vignettes } from './life-words.js';
import { createLife } from './life-run.js';
import { homes, rooms } from './rooms-plan.js';
import { boxes, ladders } from './roof-plan.js';
import { roomScript } from './rooms-words.js';
import { places } from './plot-plan.js';
import { FLOOR, resolve, untouched } from './side-plan.js';
import { spots } from './story.js';
import { createGround, townSolids } from './walk.js';
import { shelves } from './wares.js';

const { beasts, blankLife, bondOf, caches, cycle, doors, dyes, lifeSolids, ration, rationed, readLife, reliefs, renew, stocked, trades, wage } = plan,
  gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  ground = createGround({ footing: () => 0, solids: [...townSolids(), ...lifeSolids()] });
// ---- 地點 ----
assert.deepEqual([caches.length, doors.length, trades.length, reliefs.length, homes.length], [30, 15, 22, 10, 5]);
const all = [...caches, ...doors, ...trades, ...reliefs.filter((o) => !o.high)];
for (const o of all) {
  const s = ground.settle(o);
  assert(gap(s, o) - o.wide < 1.6, `${o.id} 走不到，差 ${gap(s, o).toFixed(1)}`);
  for (const p of [...spots.values(), ...places, ...Object.values(rooms).filter((r) => r.door).map((r) => ({ id: r.id, ...r.door }))]) assert(gap(p, o) > 1.6, `${o.id} 和 ${p.id} 疊在一起`);
}
all.forEach((o, i) => all.slice(i + 1).forEach((p) => assert(gap(o, p) > 2.4, `${o.id} 和 ${p.id} 太近`)));
assert.equal(new Set(doors.map((o) => o.lot)).size, 15);
// 擋路的新東西沒有把原來的人和地方圍住。
for (const p of [...spots.values(), ...places]) if (!p.y) assert(gap(ground.settle(p), p) < 2.6, p.id);
// 每一輪都有七處，同一輪永遠一樣，三十處都輪得到。
const seen = new Set();
for (let n = 1; n < 60; n++) {
  assert.deepEqual(stocked(n), stocked(n));
  assert.equal(new Set(stocked(n)).size, cycle.open);
  stocked(n).forEach((id) => seen.add(id));
}
assert.equal(seen.size, 30);
for (const list of plan.finds) for (const f of list) assert(f.col || f.bag in plan.trinkets || f.item in loot, JSON.stringify(f));
for (const o of caches) if (o.first) assert(o.first.item in loot);
assert.equal(Object.keys(dyes).length, 15);
assert.deepEqual(Object.keys(dyes).sort(), Object.keys(plan.dyeHues).sort());

// ---- 存檔 ----
const same = (a, b) => assert.equal(JSON.stringify(a), JSON.stringify(b));
same(readLife(undefined), blankLife());
same(readLife({ pets: 3, bag: { nope: 4, tea: 2, fish: -1 }, doors_completed: ['knock-1', 'x', 4], player_house: { lease_state: 'king', nests: 'cat' }, exploration_cycle: { n: 'a', seconds: -4 } }), { ...blankLife(), bag: { tea: 2 }, doors_completed: ['knock-1'] });
const life0 = blankLife();
assert.equal(wage(life0, 900) + wage(life0, 900) + wage(life0, 900), cycle.cap);
renew(life0);
assert.equal(life0.exploration_cycle.cycle_col_earned_misc, 0);
assert.equal(life0.exploration_cycle.n, 2);

// ---- 一個人 ----
const ALL = ['wood', 'fire', 'metal', 'water', 'earth'];
const open = [];
async function player(col = 200000) {
  const save = openSave({ floor: FLOOR, adapter: memoryAdapter(), handle: 'T' });
  open.push(save);
  await save.load();
  await save.create?.();
  await save.patch((w) => w.addCol(col));
  const p = { told: [], opened: [], score: { ok: true, hits: 5, early: 0, late: 0, share: 1, quality: 'perfect' }, near: [] },
    side = { ...untouched(), clues: [], supplies: [] };
  p.view = { stage: 'ready', lit: [], side, step: () => 'new', kinds: 0, fork: false, open: false, hauling: false, cleared: false, hour: 0, key: false, owned: [] };
  p.gear = { worn: null, top: false, dull: false, boots: false, treads: false, bracers: false, goggles: false, clasp: false, oil: false };
  p.doc = async () => (await save.load()).doc;
  let doc = await p.doc();
  p.life = () => readLife(doc.floor043_world);
  p.col = () => doc.player.col;
  p.count = (id) => doc.inventory.items.filter((o) => o.item_id === id).reduce((n, o) => n + o.qty, 0);
  const { takeLoot } = await import('./purse.js');
  const live = async (deal) => {
    let gain = null;
    const r = await save
      .patch((w) => {
        const world = w.world() ?? {},
          now = readLife(world);
        gain = deal(now, (id) => w.count(id));
        if (!gain || (w.get().player.col ?? 0) + (gain.col ?? 0) < 0 || gain.take?.some((o) => w.count(o.id) < o.qty)) throw Error('refused');
        w.setWorld({ ...world, ...now });
        for (const o of gain.take ?? []) w.removeItem(o.id, o.qty);
        takeLoot(w, { col: gain.col ?? 0, items: gain.items ?? [] });
      })
      .catch(() => ({ ok: false }));
    if (r.ok) doc = r.doc;
    return r.ok ? gain : null;
  };
  p.live = live;
  p.day = createLife({
    live, life: p.life, view: () => p.view, has: p.count, gear: () => p.gear, tell: (zh, en) => (assert(zh && en), p.told.push([zh, en])), ring() {}, bell() {}, flute() {}, eat() {}, warm() {}, sip() {}, pass() {}, stuck: () => null, yard: () => true, restore: async () => true, wear: () => 0.4, flash() {}, snap: (who, name) => assert(who && name.length === 2), moved() {},
    play: async () => p.score, counter: (id) => (assert(id in shelves, id), p.opened.push(id)), blink: (fn) => fn(), peer() {}, climb: (o, up) => p.told.push([o.id, String(up)]), watch: (id) => p.told.push(['watch', id]), watchmen: () => [], prints: { version: 0, has: () => true, get: () => null }, perch: (at) => (p.at = { ...at, high: true }), animals: () => p.near, after: (s, fn) => fn(),
  });
  p.c = () => ({ ...p.view, life: p.life(), gear: p.gear, pack: { water: p.count('cons_f043_water_skin') > 0 } });
  p.do = async (deed) => {
    const r = await p.day.act('life:' + deed);
    await new Promise((next) => setTimeout(next, 3));
    return r;
  };
  p.bag = (id, n = 1) => live((l) => (plan.stow(l, id, n), {}));
  return p;
}
// 走遍一份對話的每一段：文字齊全、去處存在、沒有禁用的字。傳回所有動作。
const words = [];
function walk(script, c, where) {
  assert(script?.start, where);
  const found = [];
  for (const [id, made] of Object.entries(script)) {
    const node = resolve(made, c);
    assert(node.lines.length, `${where} ${id}`);
    for (const pair of [...node.lines, ...(node.choices ?? []).map((o) => o.text)]) {
      assert(Array.isArray(pair) && pair.length === 2 && pair.every((t) => typeof t === 'string' && t.trim() && !t.includes('undefined')), `${where} ${id} ${JSON.stringify(pair)}`);
      assert(!/魔法|附魔|magic/i.test(pair.join()), pair.join());
      words.push(pair);
    }
    assert((node.choices ?? []).length <= 9, `${where} ${id} 選項太多`);
    for (const o of node.choices ?? []) {
      if (o.to) assert(o.to in script, `${where} → ${o.to}`);
      found.push(...(o.do ?? []));
    }
  }
  return found;
}
const p = await player();
const states = [];
for (const hour of [0, 1, 2])
  for (const lit of [[], ['fire'], ALL])
    for (const [choice, truth] of [['', ''], ['exposed', 'revealed'], ['blackmail', ''], ['redeemed', '']])
      states.push({ hour, lit, cleared: lit.length === 5 && !!choice, fork: lit.length === 5, kinds: lit.length, owned: lit.length ? ['great', 'sword'] : [], side: { ...p.view.side, rod: !!choice, badge: !!choice, letter: !!choice, handed: !!choice, prosper: !!choice, morning: !!choice, route: choice ? 'ridge' : '', choice, truth, clues: choice ? ['chart'] : [] } });
const rich = blankLife(),
  acts = new Set();
Object.assign(rich, { bag: Object.fromEntries(Object.keys(plan.trinkets).map((id) => [id, 5])), found: ['pan'] });
Object.assign(rich.pets, { fed: { pigeon: 9, squirrel: 9, shiba: 9, cat: 9 }, roofs: ['roof-sea', 'roof-grove'] });
Object.assign(rich.exploration_cycle, { traded: 5, searched: caches.slice(0, 3).map((o) => o.id) });
Object.assign(rich.city_minigames, { book: true, cooked: 2, photos_album: ['line'], dye_recipes_unlocked: ['01-0'] });
Object.assign(rich.player_house, { lease_state: 'owned', owned_street: 'sea', resident_pet: 'cat', nests: Object.keys(beasts), trophies_placed: ['earth'] });
const every = Object.fromEntries(Object.keys(p.gear).map((k) => [k, true]));
for (const s of states)
  for (const life of [blankLife(), rich])
    for (const gear of [p.gear, { ...every, worn: 'great' }, { ...every, worn: 'rapier' }]) {
      const c = { ...p.view, ...s, life, gear, pack: { water: true } },
        take = (script, where) => walk(script, c, where).forEach((d) => acts.add(d));
      for (const o of doors) take(knock(o.n, c), o.id);
      for (const o of trades) take(counterScript(o.kind, c), o.id);
      for (const o of reliefs) take(reliefScript(o, c), o.id);
      for (const h of homes) take(leaseScript(h, c), h.id);
      for (const k of Object.keys(beasts)) take(beastScript(k, c), k);
      for (const m of rooms.cabin.marks) take(houseScript(m.id, c) ?? roomScript(m.id, c), m.id);
      for (const t of lifeTopics) if (t.when(c)) (take(t.nodes, t.id), assert(t.who === 'paper' || t.who === 'chimes' || spots.has(t.who), t.who));
    }
const verbs = new Set([...acts].filter((d) => d.startsWith('life:')).map((d) => d.split(':')[1]));
for (const v of ['door', 'buy', 'sell', 'tick', 'play', 'shop', 'appraise', 'lamps', 'coin', 'dye', 'nest', 'polish', 'gift', 'wine', 'courier', 'tide', 'feed', 'tease', 'barter', 'dig', 'rub', 'sniff', 'lead', 'own', 'rent', 'place', 'tea', 'adopt', 'echo', 'give', 'book', 'song', 'photo', 'watch']) assert(verbs.has(v), '沒有人用到 ' + v);
for (const t of lifeTopics.filter((o) => o.id.startsWith('life-photo'))) assert(spots.has(t.who));
for (const o of plan.poses) assert((o.at === 'beast' || spots.has(o.at)) && acts.has('life:photo:' + o.id), `photo ${o.id}`);
// 每個動作都接得住，不會丟例外。
for (const d of acts) {
  if (!d.startsWith('life:')) continue;
  const q = await player();
  await q.live((l) => (Object.assign(l, structuredClone(rich), { player_house: d.startsWith('life:own') || d.startsWith('life:rent') ? blankLife().player_house : structuredClone(rich.player_house) }), {}));
  Object.assign(q.view, states.at(-1));
  await q.do(d.slice(5));
}

// ---- 規矩 ----
// 補給箱：一輪只翻得到一次，第一次的東西不再給。
const at = caches[0];
const use = async (q, o) => {
  const mark = q.day.around(o).find((m) => m.id === o.id);
  return mark ? mark.use() : false;
};
assert(await use(p, at));
assert.equal(p.count(at.first.item), 1);
assert.equal(await use(p, at), false);
await p.live((l) => (renew(l), {}));
for (const o of caches) await use(p, o);
assert.equal(p.count('mat_f043_silver_bell') >= 1, true);
assert.equal(p.life().exploration_cycle.searched.length, 7);
assert(p.life().exploration_cycle.cycle_col_earned_misc <= cycle.cap);
for (const o of caches) assert.equal(await use(p, o), false);
// 門的謝禮只給一次，要交東西的沒帶就不給。
const col = p.col();
assert(await p.do('door:10'));
assert.equal(p.col(), col + 500);
assert.equal(await p.do('door:10'), false);
assert.equal(await p.do('door:4'), false);
await p.bag('bouquet');
assert(await p.do('door:4'));
// 雜項工錢一輪最多一千二。
await p.live((l) => (renew(l), {}));
const from = p.col();
for (let k = 0; k < 4; k++) for (const s of Object.keys(songs)) await p.do('song:' + s);
for (let k = 0; k < 4; k++) await p.do('play:watch');
for (let k = 0; k < 5; k++) await p.do('courier:note');
await p.do('lamps:three');
await p.do('lamps:three');
await p.do('appraise:stone');
assert(p.col() - from <= cycle.cap && p.col() - from > 600, String(p.col() - from));
assert.equal(p.life().exploration_cycle.cycle_courier_used, 3);
assert.equal(p.life().city_minigames.watch_repairs_done, 2);
await p.live((l) => (renew(l), {}));
await p.do('play:watch');
assert(p.told.some(([zh]) => zh.includes('21:17')), '第三只懷錶');
// 動物的三階。
for (const kind of Object.keys(beasts)) {
  await p.bag(beasts[kind].likes, 9);
  assert.equal(bondOf(kind, p.life(), p.c()), 0);
  for (let k = 0; k < 3; k++) assert(await p.do('feed:' + kind));
  assert.equal(bondOf(kind, p.life(), p.c()), 1, kind);
  for (let k = 0; k < 3; k++) await p.do('feed:' + kind);
  assert.equal(bondOf(kind, p.life(), p.c()), 2, kind);
}
p.view.lit = ['wood'];
p.view.side.clues = ['chart'];
assert(await p.do('dig:bag'));
assert.equal(await p.do('dig:bag'), false);
for (let k = 0; k < 3; k++) (await p.live((l) => (renew(l), {})), await p.do('barter:hole'), await p.do('barter:hole'), assert.equal(await p.do('barter:hole'), false));
// 墨紋帶上屋頂，五只鐵箱要自己走過去開。站在街上碰不到屋頂的東西，在屋頂上也碰不到街上的。
for (const o of boxes) {
  await p.do('lead:roof');
  assert(p.at.high && p.at.y > 9);
  assert.equal(p.day.spots.length, 1, o.id);
  const [aim] = p.day.spots;
  assert(!p.day.around({ ...aim, y: 0 }).some((m) => m.id.startsWith('box-')));
  const mark = p.day.around({ ...aim, high: true }).find((m) => m.id === 'box-' + aim.id);
  assert(await mark.use());
  assert.equal(await mark.use(), false);
}
for (const o of reliefs.filter((o) => o.high)) {
  assert(p.day.around({ ...o, high: true }).some((m) => m.id === o.id), o.id);
  assert(!p.day.around({ x: o.x, y: 0, z: o.z }).some((m) => m.id === o.id), o.id);
}
for (const o of ladders) {
  assert(p.day.around(o.foot).find((m) => m.id === o.id)?.use, o.id);
  assert(p.day.around({ ...o.top, high: true }).find((m) => m.id === o.id)?.use, o.id);
}
assert.equal(p.life().pets.roofs.length, 5);
for (const kind of Object.keys(beasts)) assert.equal(bondOf(kind, p.life(), p.c()), 3, kind);
assert(await p.do('sniff:crate'));
assert.equal(p.day.spots.length, 1);
assert(p.day.full(p.day.spots[0].id));
// 走近街上的動物才有提示。
p.near = [{ kind: 'shibaDog', x: 1, z: 1 }, { kind: 'cityPigeon', x: 0, z: 0, air: true }];
assert.deepEqual(p.day.around({ x: 0, y: 0, z: 0 }).map((o) => o.id).filter((id) => id.startsWith('beast')), ['beast-shiba']);
// 染坊：配對了記一色，配錯了是泥漿。
await p.live((l) => (l.found.push('free-dye'), {}));
const cash = p.col();
await p.do('dye:01-0');
assert.equal(p.col(), cash);
await p.do('dye:01-2');
assert.equal(p.col(), cash - plan.DYE);
same(p.life().city_minigames.dye_recipes_unlocked, ['01-0']);
assert.equal(plan.holds(p.life(), 'mud'), 1);
// 拓印十處。
await p.do('book:buy');
for (const o of reliefs) assert(await p.do('rub:' + o.id));
assert(['scroll', 'surveyor'].every((id) => p.life().found.includes(id)));
assert.equal(p.day.spots.length, caches.filter((o) => p.day.full(o.id)).length);
// 小屋：短租可以換地方，買斷時全額折抵，買了就不能再買。
const poor = await player(100);
assert.equal(await poor.do('rent:sea'), false);
assert.equal(poor.col(), 100);
const h = await player();
let had = h.col();
assert(!h.day.cabin && h.day.around(homes[1].door).some((o) => o.id === 'let-sea'));
assert(await h.do('rent:sea'));
assert(await h.do('move:earth'));
assert.equal(h.col(), had - 3500);
h.day.update(0.1, true);
assert(gap(rooms.cabin.door, homes[4].door) < 0.01);
h.view.lit = ALL;
assert(await h.do('own:grove'));
assert.equal(h.col(), had - 29000);
assert.equal(await h.do('own:ore'), false);
assert(!h.day.around(homes[1].door).some((o) => o.id === 'let-sea'));
await h.do('place:all');
assert.equal(h.life().player_house.trophies_placed.length, 5);
// 小劇場各看一次。
for (const v of vignettes) assert((await h.do('seen:' + v.id)) && !(await h.do('seen:' + v.id)), v.id);
// 探索週期：時間到、打倒十隻、出城夠久，三種都會換；在城外不換。
const w = await player();
const n = () => w.life().exploration_cycle.n;
const settle = () => new Promise((next) => setTimeout(next, 5));
for (let k = 0; k < 10; k++) w.day.felled();
w.day.update(1, false);
await settle();
assert.equal(n(), 1);
w.day.update(1, true);
await settle();
assert.equal(n(), 2);
for (let k = 0; k < 19; k++) w.day.update(10, false);
w.day.update(1, true);
await settle();
assert.equal(n(), 3);
for (let k = 0; k < 170; k++) (w.day.update(10, true), await settle());
assert.equal(n(), 4);
// 寄售台：接單、做貨、交貨，全程走真的存檔。
w.view.lit = ['fire'];
const stall = () => w.life().stall;
assert(await w.day.act('life:consign:order-1'), '接不了單');
assert.equal(stall().order, 'order-1');
assert(!(await w.day.act('life:consign:order-2')) && !(await w.day.act('life:consign:hand')), '手上有單還能再接，或沒做就能交貨');
assert.notEqual(await w.day.crafted('cooking', 'perfect'), 'order');
assert.equal(await w.day.crafted('smithing', 'perfect'), 'order');
assert(await w.day.act('life:consign:hand'));
assert.deepEqual([stall().order, stall().done, stall().earned], ['', ['order-1'], 1600]);
assert(await w.day.act('life:consign:order-3') && (await w.day.act('life:consign:drop')) && !stall().order && !(await w.day.act('life:consign:order-4')), '退單不行，或還沒開的單子接得到');
// 軟木板：拍過的才釘得上，最多六張。
await w.live((l) => ((l.city_minigames.photos_album = plan.poses.slice(0, 8).map((o) => o.id)), (l.player_house.wall_photos = []), {}));
for (const o of plan.poses.slice(0, 6)) assert(await w.day.act('life:hang:' + o.id));
assert(!(await w.day.act('life:hang:' + plan.poses[6].id)) && !(await w.day.act('life:hang:' + plan.poses[0].id)), '釘超過六張或重複');
assert((await w.day.act('life:unhang:' + plan.poses[0].id)) && (await w.day.act('life:hang:' + plan.poses[6].id)) && !(await w.day.act('life:hang:' + plan.poses[9].id)), '拿不下來，或沒拍過的也能釘');
// 別的樓層資料不受影響。
const doc = await w.doc();
assert(doc.floor043_world.exploration_cycle && doc.floor043_world.pets && doc.floor043_world.player_house);
for (const save of open) save.close();
// 補給箱的配給品：先用掉的算配給的，壞掉的紀錄不留。
{
  const l = blankLife(),
    id = 'cons_f043_potion_mid';
  assert(rationed.has(id));
  ration(l, id, 2);
  ration(l, id, -1);
  assert.deepEqual(l.rations, { [id]: 1 });
  ration(l, id, -4);
  assert.deepEqual(l.rations, {});
  assert.deepEqual(readLife({ rations: { [id]: 3, cons_f043_salt_pack: -1, key_fake: 2 } }).rations, { [id]: 3 });
}
console.log(`PASS life: ${caches.length} crates, ${doors.length} doors, ${trades.length} counters, ${reliefs.length} rubbings, ${acts.size} actions, ${new Set(words.map(String)).size} lines`);
