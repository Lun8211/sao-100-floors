// Run from the repository root: node --test docs/demos/floor-027/save.test.mjs
// Exercises the actual main.js save/load code with the Floor 27 and shared save modules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../../', import.meta.url);
const load = rel => import(new URL(rel, root).href);
const { createSaveStore, LEGACY_KEY } = await load('docs/demos/floor-027/js/core/save.js');
const { initFloor27Content, setLang } = await load('docs/demos/floor-027/js/content/index.js');
const { loadContent } = await load('docs/demos/floor-027/js/core/content-bridge.js');
const { createDefault, SLOT, validate } = await load('docs/shared/aincrad-save/save.js');

const sleep = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));
let db = new Map();
let local = new Map();
let controls = {};
let stores = [];
let contents = [];

globalThis.localStorage = {
  getItem: k => local.get(k) ?? null,
  setItem: (k, v) => local.set(k, String(v)),
  removeItem: k => local.delete(k),
};
globalThis.BroadcastChannel = undefined;

globalThis.indexedDB = {
  open() {
    const database = db;
    const fakeDB = {
      transaction(_name, mode = 'readonly') {
        const tx = {};
        const requests = [];
        const puts = [];
        setTimeout(async () => {
          if (mode === 'readwrite') {
            controls.writes = (controls.writes || 0) + 1;
            controls.active = (controls.active || 0) + 1;
            controls.maxActive = Math.max(controls.maxActive || 0, controls.active);
            if (controls.delay) await sleep(controls.delay);
            controls.active--;
          }
          for (const { q, key } of requests) {
            q.result = database.get(key);
            q.onsuccess?.();
          }
          for (const [k, v] of puts) database.set(k, v);
          tx.oncomplete?.();
        }, 0);
        tx.objectStore = () => ({
          get(key) {
            const q = {};
            requests.push({ q, key });
            return q;
          },
          put(value, key) { puts.push([key, value]); },
        });
        return tx;
      },
    };
    const req = { result: fakeDB };
    setTimeout(() => req.onsuccess?.(), 0);
    return req;
  },
};

const main = readFileSync(new URL('docs/demos/floor-027/js/core/main.js', root), 'utf8');
function section(start, end) {
  const a = main.indexOf(start);
  const b = main.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, 'missing main.js section: ' + start);
  return main.slice(a, b);
}
const saveBlock = section('  // ---------- save ----------', '  // ---------- interactions (S14) ----------');
const loadBlock = section('  content = await loadContent(ctx);', '  if (contentCtl) {\n    // Content owns');
const makeCore = new Function('store', 'state', 'player', 'ui', 'ctx', 'loadContent',
  saveBlock + '\nlet content = null;\n' +
  'return { persist, scheduleQuestSave: typeof scheduleQuestSave === "function" ? scheduleQuestSave : () => {}, async load() {\n' +
  loadBlock + '\nreturn contentCtl;\n} };');

function reset(initial = null, legacy = null) {
  db = new Map();
  local = new Map();
  controls = {};
  setLang('zh-TW');
  if (initial) db.set(SLOT, JSON.stringify(initial));
  if (legacy) local.set(LEGACY_KEY, JSON.stringify(legacy));
}

function seed(world, flags = {}) {
  const d = createDefault(27);
  if (world) d.floor027_world = world;
  d.world_flags = { flag_f010_test: true, ...flags };
  d.floor010_world = { checkpoint: { keep: true } };
  reset(d);
}

async function start({ loadNow = true, missing = false } = {}) {
  const store = await createSaveStore();
  stores.push(store);
  const W = store.world;
  const state = { ...W, flags: { ...(W.flags || {}) } };
  const player = { pos: { x: 1, y: 2, z: 3 }, yaw: 0.5 };
  const ui = { saveMsg: { textContent: '' } };
  const savedLine = main.split('\n').find(l => /^\s*savedContent:/.test(l));
  const ctx = {
    autoStartBoss: false,
    savedContent: new Function('store', 'return ({' + savedLine + '}).savedContent;')(store),
  };
  let loaded = null;
  const loader = async c => {
    if (missing) {
      const oldFetch = globalThis.fetch;
      globalThis.fetch = async () => ({ status: 404, ok: false, headers: new Headers() });
      try {
        loaded = await loadContent(c);
        return loaded;
      } finally {
        globalThis.fetch = oldFetch;
      }
    }
    const controller = await initFloor27Content(c);
    contents.push(controller);
    loaded = { present: true, kind: 'floor27', controller };
    return loaded;
  };
  const core = makeCore(store, state, player, ui, ctx, loader);
  if (main.includes('    onEvent: type => {')) {
    const events = section('    onEvent: type => {', '    applyAtmosphere:');
    Object.assign(ctx, new Function('scheduleQuestSave', 'return ({' + events + '});')(core.scheduleQuestSave));
  }
  const session = { store, state, player, ui, ctx, ...core, content: null };
  session.load = async () => {
    session.content = await core.load();
    session.loaded = loaded;
    return session.content;
  };
  if (loadNow) await session.load();
  return session;
}

test.beforeEach(() => reset());
test.afterEach(async () => {
  await sleep(20);
  for (const c of contents) c.dispose();
  for (const s of stores) s.close();
  contents = [];
  stores = [];
});

const doc = () => JSON.parse(db.get(SLOT));
const plain = v => JSON.parse(JSON.stringify(v));
function ok(res) {
  assert.equal(res?.ok, true, JSON.stringify(res && { status: res.status, reason: res.reason }));
  return res;
}
function quests(c) { return plain(c.save().quests); }

async function defeat(c) {
  assert.equal(c.startBossFight(), true);
  c.boss._recordDamage('player', c.boss.hp);
  if (c.boss.state !== 'dying') c.boss._beginDefeat();
  for (let i = 0; i < 60 && c.boss.state !== 'settlement'; i++) c.update(0.1, {});
  assert.equal(c.boss.state, 'settlement');
}

test('manual save restores quest acceptance, progress, inventory, wallet and story flags', async () => {
  seed(null);
  const a = await start();
  assert.equal(a.content.quests.quests.main.status, 'available');
  a.content.choose('main:start');
  await sleep(0);
  ok(await a.persist('manual'));
  assert.equal(a.ui.saveMsg.textContent, '已存入共用存檔');

  const b = await start();
  assert.equal(b.content.quests.quests.main.status, 'active');
  assert.equal(b.content.quests.quests.main.step, 'S1_breath');

  const q = b.content.quests;
  q.quests.main.data.phaseSeen.inhale = true;
  q.quests.main.data.survey.shoal = true;
  q.choose('vigil:accept');
  q._resolveMainBranch('C');
  q._resolveVigil('A');
  q._resolveLetter('A');
  q.inventory.testItem = 2;
  b.content.setLanguage('en');
  b.content.breath.time = 37;
  b.state.flags.breath = true;
  const expected = quests(b.content);
  const expectedContent = plain(b.content.save());
  ok(await b.persist('manual'));

  const c = await start();
  assert.deepEqual(quests(c.content), expected);
  assert.equal(c.content.breath.time, 37);
  assert.equal(c.content.save().lang, expectedContent.lang);
  assert.equal(c.content.breath.disturbanceRate, 1.5);
  assert.equal(c.content.quests.wallet.col, 7000);
  assert.deepEqual(doc().floor027_world.position, [1, 2, 3]);
  assert.equal(doc().floor027_world.flags.breath, true);
  assert.equal(doc().world_flags.flag_f027_main_forced_mining, true);
  assert.equal(doc().world_flags.flag_f027_letter_delivered, true);
  assert.equal(doc().world_flags.flag_f010_test, true);
  assert.deepEqual(doc().floor010_world, { checkpoint: { keep: true } });
  assert.deepEqual(doc().progression.cleared_bosses, []);
  assert.deepEqual(validate(doc()), []);
});

test('boss settlement and reload retain 3,500 Col and unlock Floor 28 without duplicate rewards', async () => {
  const a = await start();
  a.content.choose('main:start');
  await defeat(a.content);
  ok(await a.persist('manual'));
  assert.equal(doc().floor027_world.content.quests.wallet.col, 3500);
  assert.equal(doc().world_flags.flag_f027_vigil_handover, true);
  assert.deepEqual(doc().progression.cleared_bosses, [27]);
  assert.ok(doc().progression.unlocked_floors.includes(28));

  const b = await start();
  assert.deepEqual(plain(b.content.quests.wallet), { exp: 13000, col: 3500 });
  assert.equal(b.content.quests.quests.main.status, 'complete');
  assert.equal(b.content.quests.sceneState.bossGateOpen, true);
  assert.equal(b.content.boss.state, 'done');
  assert.equal(b.content.boss.hp, 0);
  assert.equal(b.content.startBossFight(), false);
  b.content.quests.onBossDefeated();
  assert.equal(b.content.quests.wallet.col, 3500);
  // The content floor still allows normal combat after the boss is defeated.
  assert.equal(b.state.ended, false);

  a.content.quests.onShadowWitnessed();
  ok(await a.persist('manual'));
  const c = await start();
  assert.equal(c.content.quests.flags.flag_f027_dragon_shadow_witnessed, true);
  ok(await c.persist('manual'));
  assert.deepEqual(doc().progression.cleared_bosses, [27]);
  assert.equal(doc().progression.unlocked_floors.filter(n => n === 28).length, 1);
});

test('quest events are coalesced into an automatic save', async () => {
  const a = await start();
  const before = controls.writes || 0;
  a.content.choose('main:start');
  a.content.quests._resolveLetter('B');
  await sleep(40);
  assert.equal((controls.writes || 0) - before, 1);
  assert.equal(doc().floor027_world.content.quests.quests.letter.status, 'complete');

  await defeat(a.content);
  await sleep(40);
  assert.equal(doc().floor027_world.content.quests.wallet.col, 7700);
  assert.deepEqual(doc().progression.cleared_bosses, [27]);
});

test('saving before content loads and missing content preserve previously saved quests', async () => {
  const a = await start();
  a.content.choose('main:start');
  await defeat(a.content);
  ok(await a.persist('manual'));
  const saved = plain(doc().floor027_world.content);

  const early = await start({ loadNow: false });
  ok(await early.persist('manual'));
  assert.deepEqual(doc().floor027_world.content, saved);
  ok(await early.store.write(n => { n.content = null; }));
  assert.deepEqual(doc().floor027_world.content, saved);
  await early.load();
  assert.equal(early.content.quests.wallet.col, 3500);

  const fallback = await start({ missing: true });
  assert.equal(fallback.content, null);
  assert.equal(fallback.loaded.present, false);
  fallback.state.flags.survey = true;
  ok(await fallback.persist('manual'));
  assert.equal(doc().floor027_world.flags.survey, true);
  assert.deepEqual(doc().floor027_world.content, saved);
  const restored = await start();
  assert.equal(restored.content.quests.wallet.col, 3500);

  await sleep(20);
  reset();
  const fresh = await start({ missing: true });
  assert.equal(fresh.ctx.savedContent, null);
  fresh.state.flags.breath = true;
  ok(await fresh.persist('manual'));
  assert.equal(doc().floor027_world.flags.breath, true);
  assert.equal('content' in doc().floor027_world, false);
  fresh.state.ended = true;
  fresh.state.bossHp = 0;
  const marking = fresh.store.markBossCleared();
  const later = fresh.persist('manual');
  ok(await marking);
  ok(await later);
  assert.deepEqual(doc().progression.cleared_bosses, [27]);
  assert.ok(doc().progression.unlocked_floors.includes(28));
  const again = await start({ missing: true });
  assert.equal(again.state.ended, true);
  assert.equal(again.state.bossHp, 0);
  assert.equal(again.state.flags.breath, true);
});

test('older shared saves without content and partial quest data remain compatible', async () => {
  seed(
    { version: 1, breathTime: 12, flags: { breath: true }, branch: 'B', corridorStep: 1, bossHp: 40000, ended: false, custom: 'keep' },
    { flag_f027_main_breath_learned: true },
  );
  const before = await start({ loadNow: false });
  assert.equal(doc().floor027_world.breathTime, 12);
  ok(await before.persist());
  const a = await start();
  assert.equal(a.content.quests.quests.main.status, 'available');
  assert.equal(a.content.quests.flags.flag_f027_main_breath_learned, true);
  assert.equal(a.state.branch, 'B');
  assert.equal(doc().floor027_world.custom, 'keep');
  a.content.choose('main:start');
  ok(await a.persist());
  assert.equal(doc().floor027_world.content.quests.quests.main.status, 'active');

  seed({ version: 1, content: { quests: { quests: { main: { status: 'active', step: 'S1_survey', data: { phaseSeen: { inhale: true } } } }, wallet: { col: 200 } } } });
  const partial = await start();
  assert.equal(partial.content.quests.quests.main.step, 'S1_survey');
  assert.deepEqual(partial.content.quests.quests.main.data.survey, {});
  assert.deepEqual(plain(partial.content.quests.wallet), { exp: 0, col: 200 });
  ok(await partial.persist());
});

test('older completed saves synchronize boss completion on load', async () => {
  for (const world of [
    { version: 1, ended: true, bossHp: 0, flags: {} },
    { version: 1, ended: false, bossHp: 0, flags: {} },
  ]) {
    seed(world);
    const a = await start();
    await sleep(20);
    assert.deepEqual(doc().progression.cleared_bosses, [27]);
    assert.ok(doc().progression.unlocked_floors.includes(28));
    assert.equal(a.content.boss.state, 'done');
    assert.equal(a.content.quests.quests.main.status, 'complete');
    assert.equal(a.content.quests.wallet.col, 0);
    ok(await a.persist());
  }
});

test('legacy floor-local saves migrate and are not reapplied over newer shared saves', async () => {
  reset(null, { v: 1, t: 15, flags: { breath: true, survey: true }, branch: 'A', corrStep: 2, bellStep: 1, bossHp: 1200, ended: false, x: 170 });
  const a = await start();
  assert.equal(a.state.breathTime, 15);
  assert.equal(a.state.branch, 'A');
  assert.equal(a.store.world.migratedFromLegacy, true);
  assert.equal(a.store.world.legacyX, 170);
  a.content.choose('main:start');
  ok(await a.persist());

  local.set(LEGACY_KEY, JSON.stringify({ v: 1, t: 99, ended: true, bossHp: 0 }));
  const b = await start();
  assert.equal(b.state.breathTime, 15);
  assert.equal(b.content.quests.quests.main.status, 'active');
  assert.deepEqual(doc().progression.cleared_bosses, []);

  reset(null, { v: 1, flags: {}, bossHp: 0, ended: true });
  const c = await start({ missing: true });
  await sleep(20);
  ok(await c.persist());
  assert.deepEqual(doc().progression.cleared_bosses, [27]);
  assert.ok(doc().progression.unlocked_floors.includes(28));
});

test('concurrent writes stay ordered and capture snapshots when requested', async () => {
  const a = await start();
  controls.delay = 8;
  a.content.choose('main:start');
  const first = a.persist('manual');
  const flag = a.store.setFlag('flag_f027_test_order', true);
  a.content.quests._resolveLetter('A');
  a.player.pos.x = 25;
  const second = a.persist('manual');
  a.content.quests.wallet.col = 9999;
  a.content.quests.npcs[0].pos.x = 1234;
  const results = await Promise.all([first, flag, second]);
  results.forEach(ok);
  assert.equal(results[0].doc.floor027_world.content.quests.wallet.col, 0);
  assert.equal(results[2].doc.floor027_world.content.quests.wallet.col, 4200);
  assert.notEqual(results[2].doc.floor027_world.content.quests.npcPos[0].pos.x, 1234);
  assert.equal(doc().floor027_world.position[0], 25);
  assert.equal(doc().world_flags.flag_f027_test_order, true);
  assert.deepEqual(plain(a.store.world), doc().floor027_world);
  assert.equal(controls.maxActive, 1);

  const beforeBoss = a.persist('manual');
  const boss = a.store.markBossCleared();
  const afterBoss = a.store.setFlag('heat', true);
  (await Promise.all([beforeBoss, boss, afterBoss])).forEach(ok);
  assert.equal(doc().floor027_world.ended, true);
  assert.equal(doc().floor027_world.bossHp, 0);
  assert.equal(doc().floor027_world.flags.heat, true);
  assert.deepEqual(doc().progression.cleared_bosses, [27]);
  assert.deepEqual(plain(a.store.world), doc().floor027_world);
});

test('a rejected write does not prevent later writes', async () => {
  const a = await start();
  const original = a.store.save.patch;
  let rejectNext = true;
  a.store.save.patch = async (...args) => {
    if (rejectNext) {
      rejectNext = false;
      return { ok: false, status: 'rejected', reason: 'test rejection' };
    }
    return original(...args);
  };
  const failed = await a.store.write(n => { n.heat = 99; });
  assert.equal(failed.ok, false);
  assert.equal(a.store.world.heat, 0);

  rejectNext = true;
  const p1 = a.store.write(n => { n.cycle = 80; });
  a.content.choose('main:start');
  const p2 = a.persist();
  assert.equal((await p1).ok, false);
  ok(await p2);
  assert.equal(doc().floor027_world.content.quests.quests.main.status, 'active');

  rejectNext = true;
  assert.equal((await a.store.markBossCleared()).ok, false);
  ok(await a.persist());
  assert.deepEqual(doc().progression.cleared_bosses, [27]);
  assert.equal(doc().floor027_world.ended, true);
});
