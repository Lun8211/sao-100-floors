// ai_assisted: true · human_reviewed: true
// 從別層來到第 15 層的起始值與安全點（#958，AI 協助撰寫）。執行：node --test docs/demos/floor-015/shared-start.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { memoryAdapter, openSave, validate } from '../../shared/aincrad-save/save.js';

const START = { lv: 27, col: 2800, exp: 140, hp: 1200, hpMax: 1200 };
const at = (map) => JSON.parse(map.get('main'));
const floor = async (map, n, fn) => {
  const s = openSave({ floor: n, adapter: memoryAdapter(map), legacy: null, channel: null }); await s.load();
  const r = await s.patch(fn); assert.equal(r.ok, true);
};
/** What floor 10 writes when it saves: its own world and the resume point, never level, Col or EXP. */
const tenth = (map) => floor(map, 10, (w) => { w.setWorld({ version: 1, checkpoint: {} }); w.enterFloor({ scene: 'floor010' }); });

/** One page load of this floor, in its own process: read the save, apply `edit`, save when asked. Returns the state as read. */
const PAGE = `
  globalThis.location = { search: '' };
  const { memoryAdapter } = await import('../../shared/aincrad-save/save.js');
  const progress = await import('./progress.js'), world = await import('./world-data.js');
  const { main, edit } = JSON.parse(process.env.VISIT), map = new Map(main ? [['main', main]] : []);
  await progress.openProgress({ adapter: memoryAdapter(map), legacy: null, channel: null });
  const st = world.loadPersistedState(), read = { lv: st.lv, col: st.col, exp: st.exp, hp: st.hp, hpMax: st.hpMax, safePoint: st.safePoint };
  if (edit) { Object.assign(st, edit); const r = await world.persistState(st); if (!r.ok) throw new Error(JSON.stringify(r)); }
  process.stdout.write(JSON.stringify({ read, main: map.get('main') ?? null }));`;
function visit(map, edit = null) {
  const out = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', PAGE], {
    cwd: new URL('.', import.meta.url), env: { ...process.env, VISIT: JSON.stringify({ main: map.get('main') ?? null, edit }) }, encoding: 'utf8'
  }));
  if (edit) map.set('main', out.main);
  const { safePoint, ...numbers } = out.read;
  return { numbers, safePoint };
}

test('a new player starts the same, whether this floor or floor 10 made the save', async () => {
  const map = new Map();
  assert.deepEqual(visit(map).numbers, START);
  await tenth(map);
  assert.equal(at(map).player.level, 1);
  assert.deepEqual(visit(map, {}).numbers, START);
  const p = at(map).player;
  assert.deepEqual(validate(at(map)), []);
  assert.deepEqual([p.level, p.col, p.exp, p.hp, p.hp_max], [27, 2800, 140, 1200, 1200]);
});

test('starting money is given once: spent to nothing, it stays nothing', async () => {
  const map = new Map();
  await tenth(map);
  visit(map, { col: 0, exp: 0 });
  await tenth(map);
  assert.deepEqual(visit(map, {}).numbers, { ...START, col: 0, exp: 0 });
  assert.equal(at(map).player.col, 0);
});

test('a character with progress, or one we cannot be sure about, is read as it stands', async () => {
  for (const [fn, want] of [
    [(w) => w.raiseLevel(5), { lv: 5, col: 0, exp: 0 }],
    [(w) => w.addCol(30), { lv: 1, col: 30, exp: 0 }],
    [(w) => w.addExp(9), { lv: 1, col: 0, exp: 9 }]
  ]) {
    const map = new Map();
    await tenth(map); await floor(map, 24, fn);
    const { lv, col, exp } = visit(map).numbers;
    assert.deepEqual({ lv, col, exp }, want);
  }
});

test('starting over from this floor gives the same start, HP included', async () => {
  const map = new Map(), s = openSave({ floor: 15, adapter: memoryAdapter(map), legacy: null, channel: null });
  await s.load(); await s.patch((w) => { w.raiseLevel(40); w.addCol(9000); w.setWorld({ safePoint: 'training_grounds' }); });
  assert.equal((await s.replace(null, { confirmed: true })).ok, true);
  assert.deepEqual([at(map).player.level, at(map).player.hp_max], [21, 3460]); // what the shared module writes, unchanged
  assert.deepEqual(visit(map, {}), { numbers: START, safePoint: null });
  assert.equal(at(map).player.hp_max, 1200);
});

test('the safe point of this floor survives a save on another floor', async () => {
  const map = new Map();
  visit(map, { safePoint: 'training_grounds' });
  assert.equal(at(map).progression.resume.safe_point, 'training_grounds');
  await tenth(map);
  assert.deepEqual(at(map).progression.resume, { floor: 10, scene: 'floor010', safe_point: null }); // still one shared point
  assert.equal(visit(map, {}).safePoint, 'training_grounds');
  visit(map, { safePoint: 'saltledge' });
  assert.equal(visit(map).safePoint, 'saltledge');
});
