// 第 85 層三頭漩渦的進場特寫：停住戰鬥、只播一次、被打倒後播短的、跳過的那一下不出招
import assert from 'node:assert/strict';
import test from 'node:test';
import { createBossEntrance, ENTRANCES } from '../docs/demos/floor-085/entrance.js';
import { SHORT, viewOf } from '../docs/shared/burst/entrance.js';

function setup(calm = false) {
  const log = [], on = {}, win = { addEventListener: (t, f) => { on[t] = f; } };
  const fight = { attack: () => log.push('attack'), skill: (id) => log.push('skill ' + id), dodge: () => log.push('dodge'), guard: (v) => log.push('guard ' + v), opening: () => log.push('opening') };
  const state = { x: 0, y: -20, yaw: 1, camYaw: 2 }, boss = { x: 0, y: 0, g: { position: { x: 0, y: 5, z: 0 }, rotation: { y: 0 } } };
  const entrance = createBossEntrance({ fight, boss, state, top: () => 0, win, calm });
  const run = () => { let n = 0; while (entrance.entering && n < 999) { entrance.update(1 / 60); n++; } return n; };
  const press = (type, more = {}) => on[type]({ code: '', pointerId: 1, preventDefault() {}, stopImmediatePropagation() {}, ...more });
  return { log, fight, state, boss, entrance, run, press };
}

test('第一次播 2.4 秒，結束後才出現開場台詞；走出去再進來不重播，被打倒後播 0.6 秒', () => {
  const { log, entrance, run } = setup();
  assert.equal(entrance.begin(), true); assert.equal(entrance.view().name, '三頭漩渦'); assert.equal(entrance.view().reading, '守層首領');
  assert.deepEqual(log, []); assert.equal(run(), 144); assert.deepEqual(log, ['opening']); assert.equal(entrance.view(), null);
  assert.equal(entrance.begin(), false);
  entrance.lost(); assert.equal(entrance.begin(), true); assert.equal(run(), SHORT); assert.equal(entrance.begin(), false);
});
test('減少動態時只播短的；當作看過就不播', () => {
  const calm = setup(true); calm.entrance.begin(); assert.equal(calm.run(), SHORT);
  const { log, entrance } = setup(); entrance.known(); assert.equal(entrance.begin(), false); assert.deepEqual(log, []);
});
test('特寫中不出招、面向首領；放開格擋照常，結束後馬上可以出招', () => {
  const { log, fight, state, entrance, run } = setup(); entrance.begin(); entrance.update(1 / 60);
  fight.attack(); fight.skill('arc'); fight.dodge(); fight.guard(true); fight.guard(false);
  assert.deepEqual(log, ['guard false']); assert.deepEqual([state.yaw, state.camYaw], [0, 0]);
  run(); fight.attack(); assert.equal(log.at(-1), 'attack');
});
test('點一下跳過；那一下不出招，放開後才接受下一下', () => {
  const { log, fight, entrance, press } = setup(); entrance.begin(); entrance.update(1 / 60);
  press('pointerdown'); entrance.update(1 / 60); assert.equal(entrance.entering, false);
  fight.attack(); assert.deepEqual(log, ['opening']);
  press('pointerup'); for (let i = 0; i < 6; i++) entrance.update(1 / 60);
  fight.attack(); assert.deepEqual(log, ['opening', 'attack']);
});
test('短版從快吼完開始；被傳到遠處時馬上結束，不出現開場台詞，下次播短的', () => {
  const { log, state, boss, entrance, run } = setup(); boss.cur = { time: 0 }; entrance.begin(); assert.equal(boss.cur.time, 0.1); entrance.update(1 / 60);
  state.y = -500; entrance.update(1 / 60); assert.equal(entrance.entering, false); assert.equal(entrance.view(), null); assert.deepEqual(log, []);
  state.y = -20; assert.equal(entrance.begin(), true); assert.equal(boss.cur.time, 1.7); assert.equal(run(), SHORT);
});
test('名號不提魔法；鏡頭在首領前方、不跳動、離頭夠遠', () => {
  for (const r of Object.values(ENTRANCES)) {
    assert.ok(!/[魔咒術]/.test(r.name + r.reading) && r.length >= 120 && r.length <= 150);
    for (const aspect of [390 / 844, 844 / 390, 16 / 9]) for (const brief of [false, true]) {
      let last = null;
      for (let i = 0; i <= 144; i++) {
        const { eye } = viewOf(r.view, i / 144, { x: 0, z: 0, ground: 0, yaw: 0 }, { aspect, brief, most: r.wide });
        assert.ok(eye.z > 12 && eye.z < 40 && eye.y > 1, JSON.stringify(eye));
        if (last) assert.ok(Math.hypot(eye.x - last.x, eye.y - last.y, eye.z - last.z) < 0.25);
        last = eye;
      }
    }
  }
});
