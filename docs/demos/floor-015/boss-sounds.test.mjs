// ai_assisted: true · human_reviewed: true
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BOSS_SOUND_MAP, MOVE_SOUNDS, EVENT_SOUNDS, createBossSounds } from './boss-sounds.js';
import { BOSS_MOVES } from './boss-moves.js';

const GLOBAL = new URL('../floor-001/audio/sfx/global/', import.meta.url);

test('every recording named here is in the repository', () => {
  for (const [name, e] of Object.entries(BOSS_SOUND_MAP)) for (const f of e.files || [e.file])
    assert.ok(fs.existsSync(new URL(f, GLOBAL)), `${name}: ${f}`);
});

test('every move is announced, swung and landed with sounds that exist, and the warning ends before the blow', () => {
  assert.deepEqual(Object.keys(MOVE_SOUNDS).sort(), Object.keys(BOSS_MOVES).sort());
  const known = (list, where) => { for (const [name] of list) assert.ok(BOSS_SOUND_MAP[name], `${where}: ${name}`); };
  for (const [id, m] of Object.entries(MOVE_SOUNDS)) {
    known([...m.tell, ...m.swing, ...m.land], id);
    assert.ok(m.tell.length && m.swing.length, id);
    assert.equal(m.tell[0][1], 0, `${id}: the warning starts with the windup`);
    assert.ok(m.tell.at(-1)[1] <= BOSS_MOVES[id].windup - 0.2, `${id}: last warning sound too late`);
  }
  for (const [id, list] of Object.entries(EVENT_SOUNDS)) known(list, id);
});

test('a warning that is broken off falls silent, and a missing file is reported so the synthesiser can step in', () => {
  const played = [], timers = new Map();
  let n = 0;
  const clock = { later: (fn) => { timers.set(++n, fn); return n; }, cancel: (id) => timers.delete(id), random: () => 0.5, now: () => 0 };
  const s = createBossSounds((name) => { played.push(name); return true; }, clock);
  assert.equal(s.tell('scythe'), true);
  assert.equal(played.length, 1);
  assert.equal(timers.size, MOVE_SOUNDS.scythe.tell.length - 1);
  s.hush();
  assert.equal(timers.size, 0);
  assert.equal(createBossSounds(() => false, clock).swing('maul'), false);
});
