// What the floor keeps in the shared save: the prize once, the same state after a reload, and a game that goes on when the save cannot be read.
//   node --test floors/floor-031/tools/progress.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryAdapter, openSave } from '../../../docs/shared/aincrad-save/save.js';
import { createProgress, flagsOf, merge, NOTICE, readWorld, REWARD } from '../../../docs/demos/floor-031/quests/progress.js';
import { createNight, PRIZE } from '../../../docs/demos/floor-031/quests/night-visit.js';
import { createIronQuest } from '../../../docs/demos/floor-031/quests/iron-quest.js';
import { createDrainQuest } from '../../../docs/demos/floor-031/quests/drain-quest.js';

const START = { karma: 0, met: false, signed: false, outcome: null, round: 'semi', night: createNight().save(), iron: createIronQuest().save(), drain: createDrainQuest().save(), read: [] };
const with_ = (more) => ({ ...structuredClone(START), ...more });
/** One tab. Two with the same `adapter` are two tabs, or a page before and after a reload. */
function tab(t, adapter = memoryAdapter(), more = {}) {
  const session = openSave({ floor: 31, adapter, legacy: null, handle: 'TEST', storage: null, ...more }); t.after(() => session.close()); const said = []; const cols = [];
  return { adapter, session, said, cols, progress: createProgress(session, { say: (words) => said.push(words), onCol: (col) => cols.push(col) }), doc: async () => (await session.load()).doc };
}
const won = with_({ outcome: 'honorable', karma: 20, met: true, signed: true, round: 'final' });

test('The prize: 3,000 Col and 6,000 EXP, once, however often it is asked for', async (t) => {
  assert.equal(REWARD.col, PRIZE); const a = tab(t); assert.deepEqual(await a.progress.load(), { world: null, col: 0 }); await a.progress.keep(won, { won: true }); await a.progress.keep({ ...won, karma: 21 }, { won: true });
  const again = tab(t, a.adapter); const { world, col } = await again.progress.load(); assert.equal(col, 3000); assert.equal(world.outcome, 'honorable'); await again.progress.keep({ ...won, karma: 22 }, { won: true });
  const { player, world_flags, reward_claims } = await a.doc(); assert.deepEqual([player.col, player.exp], [3000, 6000]); assert.equal(world_flags.flag_f031_trial_honorable_win, true); assert.deepEqual(reward_claims.f031, [REWARD.id]); assert.deepEqual(a.said, []); assert.equal(world_flags.flag_f031_citadel_pass, undefined, 'nobody gives that yet');
});

test('The prize fails as a whole when a part of it cannot be paid', async (t) => {
  const a = tab(t); await a.progress.load(); await a.session.patch((w) => w.setPlayer({ exp: Number.MAX_SAFE_INTEGER })); await a.progress.keep(won, { won: true }); const { player, reward_claims, floor031_world } = await a.doc(); assert.equal(player.col, 0); assert.equal(reward_claims?.f031, undefined); assert.equal(floor031_world, undefined); assert.deepEqual(a.said, [NOTICE.failed]);
  await a.session.patch((w) => w.setPlayer({ exp: 0 })); await a.progress.keep({ ...won, karma: 19 }); const later = await a.doc(); assert.deepEqual([later.player.col, later.player.exp, later.floor031_world.karma], [3000, 6000, 19], 'tried again with the next change');
});

test('A bed is paid for in the same write as the night, and not when the money is gone', async (t) => {
  const a = tab(t); await a.progress.load(); await a.progress.keep(won, { won: true }); const night = { ...won.night, lodging: 'fortress', paid: 'fortress' }; await a.progress.keep({ ...won, night }, { spend: 1100 });
  assert.equal(a.cols.at(-1), 1900); const doc = await a.doc(); assert.equal(doc.player.col, 1900); assert.equal(doc.floor031_world.night.paid, 'fortress');
  const b = tab(t, a.adapter); await b.progress.load(); await a.session.patch((w) => w.addCol(-1900)); await b.progress.keep({ ...won, night: { ...night, bought: true } }, { spend: 300 }); const after = await a.doc(); assert.equal(after.player.col, 0); assert.equal(after.floor031_world.night.bought, false, 'nothing without paying'); assert.deepEqual(b.said, [NOTICE.spent]);
});

test('A reload: the same night, the same quests, nobody comes twice', async (t) => {
  const a = tab(t); await a.progress.load(); const night = createNight({ outcome: () => 'honorable', karma: () => 20, purse: () => 3000, where: () => 'slum', rng: () => 1 });
  const go = (events) => { for (const e of events) { if (e.type === 'bed') go(night.enterRoom()); else if (e.type === 'open') go(night.arrived()); else if (e.type === 'leave') go(night.gone()); } }; const talk = () => { while (night.speaking) go(night.next()); };
  go(night.use('bed')); while (night.stage !== 'visit') go(night.tick(1)); talk(); go(night.choose(0)); talk(); go(night.choose(1)); talk();   // Lu Hengshan: by the law, then: let me think
  const iron = createIronQuest(); iron.use('zhou'); iron.use('rubble'); iron.use('lock'); const drain = createDrainQuest(); drain.use('messenger'); drain.use('wheel');
  const state = { ...won, night: night.save(), iron: iron.save(), drain: drain.save(), read: ['inn', 'trial'] }; await a.progress.keep(state, { won: true, spend: 100 });
  const { world, col } = await tab(t, a.adapter).progress.load(); assert.deepEqual(world, JSON.parse(JSON.stringify(state))); assert.equal(col, 2900);
  const back = createNight({ outcome: () => world.outcome, karma: () => world.karma, saved: world.night }); assert.deepEqual(back.expected, ['merchants']); assert.equal(back.stage, 'booked'); assert.deepEqual(back.sides.codes, ['Order']); assert.equal(back.sides.termsOf('order'), 'better');
  const iron2 = createIronQuest({ saved: world.iron }); assert.deepEqual([iron2.stage, iron2.guards, iron2.target], [iron.stage, iron.guards, iron.target]); const drain2 = createDrainQuest({ saved: world.drain }); assert.deepEqual([drain2.stage, drain2.open], ['opened', true]);
  for (const bad of [null, 3, { stage: 'x', clue: 'x' }, { stage: 'toString' }, { stage: 'truth' }]) { const q = createIronQuest({ saved: bad }); assert.ok(Array.isArray(q.guards)); assert.equal(q.goal === undefined, false); assert.equal(createDrainQuest({ saved: bad }).stage, 'available'); }
});

test('Changing sides changes the flags; the flags of the trial stay', () => {
  const night = (joined, terms) => ({ sides: { joined, terms } }); assert.deepEqual(flagsOf({ outcome: 'tactical', night: night('merchants', { merchants: 'better' }) }), ['flag_f031_trial_tactical_win', 'flag_f031_side_merchants', 'flag_f031_side_terms_won']); assert.deepEqual(flagsOf({}), []);
});
test('The flag of the side one has left goes', async (t) => {
  const a = tab(t); await a.progress.load(); const joined = (side, terms) => ({ ...won, night: { ...won.night, sides: { ...won.night.sides, joined: side, terms } } });
  await a.progress.keep(joined('order', { order: 'better' })); assert.equal((await a.doc()).world_flags.flag_f031_side_terms_won, true); await a.progress.keep(joined('merchants', { order: 'none', merchants: 'basic' })); const { world_flags } = await a.doc();
  assert.deepEqual(Object.keys(world_flags).sort(), ['flag_f031_side_merchants', 'flag_f031_trial_honorable_win']);
});

test('Two tabs: each puts in only what it has changed, and nothing goes back', async (t) => {
  const a = tab(t); await a.progress.load(); await a.progress.keep(won, { won: true }); const b = tab(t, a.adapter); await b.progress.load();
  await a.progress.keep({ ...won, iron: { stage: 'reported', ring: true, clue: 'dig', bay: true }, read: ['inn'] }); await b.progress.keep({ ...won, iron: { stage: 'investigate', ring: false, clue: null, bay: false }, read: ['trial'] }); const { floor031_world: world } = await a.doc();
  assert.equal(world.iron.stage, 'reported'); assert.deepEqual(world.read, ['inn', 'trial']);
  assert.deepEqual(merge({ list: ['a', 'b'], x: 1, own: 5 }, { list: ['a'], x: 0 }, { list: ['c'], x: 0 }), { list: ['b', 'c'], x: 1, own: 5 }); assert.equal(merge({ outcome: 'dirty' }, {}, { outcome: 'honorable' }).outcome, 'dirty');
  assert.equal(merge({ iron: { stage: 'avenged' } }, {}, { iron: { stage: 'reported' } }).iron.stage, 'avenged');
});

test('A save that cannot be read, or not be written, does not stop the game', async (t) => {
  const broken = tab(t, memoryAdapter(new Map([['main', '{ not json']]))); assert.deepEqual(await broken.progress.load(), { world: null, col: 0 }); assert.equal(broken.progress.saving, false); await broken.progress.keep(won, { won: true }); assert.equal(broken.said.length, 1); assert.equal(await broken.adapter.read('main'), '{ not json', 'the file is left as it is');
  const dev = tab(t, memoryAdapter(), { dev: true }); assert.deepEqual(await dev.progress.load(), { world: null, col: 0 }); await dev.progress.keep(won, { won: true }); assert.deepEqual(dev.said, [NOTICE.session]);
  const dead = { load: async () => { throw new Error('x'); }, patch: async () => { throw new Error('x'); } }; const said = []; const p = createProgress(dead, { say: (words) => said.push(words) }); assert.deepEqual(await p.load(), { world: null, col: 0 }); await p.keep(won, { won: true }); assert.deepEqual(said, [NOTICE.unavailable]);
  const down = { read: async () => { throw new Error('disk'); }, update: async () => { throw new Error('disk'); } }; const u = tab(t, down); assert.deepEqual(await u.progress.load(), { world: null, col: 0 }); await u.progress.keep(won, { won: true }); assert.equal(u.said.length, 1);
});

test('Written only to memory: the player is told', async (t) => {
  let ok = true; const inner = memoryAdapter(); const flaky = { read: (...a) => inner.read(...a), update: (...a) => { if (!ok) throw new Error('full'); return inner.update(...a); } }; const a = tab(t, flaky); await a.progress.load(); ok = false; await a.progress.keep(won, { won: true }); assert.equal(a.said.length, 1); assert.equal(a.cols.at(-1), 3000, 'the game goes on');
});

test('Nonsense in the save is not taken over', () => {
  assert.equal(readWorld(null), null); assert.equal(readWorld([]), null); assert.deepEqual(readWorld({ karma: 'x', met: 1, outcome: 'cheat', round: 7, night: 3, iron: [], read: [1, 'a'] }), { karma: 0, met: false, signed: false, outcome: null, round: 'semi', night: null, iron: null, drain: null, read: ['a'] }); assert.equal(readWorld({ karma: 500 }).karma, 100);
});
