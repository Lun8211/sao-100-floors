// The four places to sleep: prices, what they add, where everybody stands.
//   node --test floors/floor-031/tools/lodging.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMP_REACH, CAMP_REST, goThere, LIN_MO_SAYS, LODGINGS, lodgingOfRoom, MEETING, NIGHT_CAMP, priceTag } from '../../../docs/demos/floor-031/quests/lodging.js';

const each = (what) => Object.fromEntries(Object.entries(LODGINGS).map(([id, one]) => [id, one[what]]));

test('Prices and opinion are those of the floor (README, environment.yaml)', () => {
  assert.deepEqual(each('price'), { inn: 600, fortress: 1100, slum: 100, camp: 0 }); assert.deepEqual(each('opinion'), { inn: 0, fortress: 1, slum: 0, camp: -1 });
  assert.deepEqual(Object.values(LODGINGS).filter(({ raid }) => raid).map(({ name }) => name), ['城外營地'], 'only the camp is disturbed at night');
  assert.equal(priceTag('fortress'), '一晚 1,100 Col'); assert.equal(priceTag('camp'), '不用錢');
});
test('A room leads to its lodging, and nothing else does', () => {
  for (const [id, { room }] of Object.entries(LODGINGS)) if (room) assert.equal(lodgingOfRoom(room), id);
  for (const other of [null, undefined, 'greystone-inn', 'garrison-hall']) assert.equal(lodgingOfRoom(other), null);
});
test('At the camp everybody stands near the fire, not in it, and the visitor stops before the player', () => {
  for (const { x, z } of [CAMP_REST, MEETING.camp.player, ...MEETING.camp.way]) { const d = Math.hypot(x - NIGHT_CAMP.x, z - NIGHT_CAMP.z); assert.ok(d > 0.9 && d < CAMP_REACH, `${d}`); }
  for (const { player, way } of Object.values(MEETING)) { const end = way.at(-1); const d = Math.hypot(player.x - end.x, player.z - end.z); assert.ok(d > 1.2 && d < 2.4, `${d}`); }
});
test('Lin Mo has an answer for each, and each has its words', () => {
  for (const id of Object.keys(LODGINGS)) { assert.match(LIN_MO_SAYS.go[id], /^林默：「.+」$/); assert.ok(goThere(id).includes(LODGINGS[id].name)); for (const key of ['night', 'morning', 'about']) assert.ok(LODGINGS[id][key]); }
  assert.ok(LODGINGS.camp.raided);
});
