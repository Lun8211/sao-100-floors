// 第 85 層主角大招特寫：停住戰鬥、結束才出招、只花一次 SP、特寫中不接受其他動作
import assert from 'node:assert/strict';
import test from 'node:test';
import { createHeroBurst, pickTurn, TURNS, LENGTH, PEACE } from '../docs/demos/floor-085/burst.js';
import { EarlyTap, PlayerCombat, SKILLS } from '../docs/demos/floor-085/combat.js';

function setup({ calm = false } = {}) {
  const log = [], pc = new PlayerCombat(), drawn = [];
  const fight = { pc, early: new EarlyTap(pc), swing: null, tri: { engaged: false, dead: false }, softLock: () => null, attack: () => log.push('attack'), dodge: () => log.push('dodge'), guard: (on) => log.push('guard ' + on),
    skill(id) { const s = pc.skill(id); if (!s) return false; log.push('cast ' + id); this.swing = { kind: id }; return true; }, resolveSwing() { pc.sp += 3; } };
  const foes = { list: [] }, hero = { id: 'kirito', skillName: () => '音速衝擊', skillMove: () => 'sonic_leap', asked: [], select(slot) { this.asked.push(slot); return Promise.resolve(); }, cycle() { this.asked.push('next'); return Promise.resolve(); } };
  const burst = createHeroBurst({ fight, hero, foes, boss: { g: { visible: false } }, state: { x: 0, y: 0, yaw: 0 }, collider: { blocked: () => false }, heightAt: () => 0, overlay: { render: (v) => drawn.push(v) }, calm });
  const run = (steps) => { for (let i = 0; i < steps; i++) { burst.update(1 / 60); burst.draw(); } };
  return { log, pc, fight, foes, hero, burst, run, drawn };
}

test('特寫結束才出招，SP 與冷卻只算一次；特寫中不接受其他動作', () => {
  const { log, pc, fight, burst, run } = setup(), sp = pc.sp;
  assert.equal(fight.skill('leap'), true); assert.equal(burst.cutting, true); assert.equal(pc.sp, sp);
  assert.equal(burst.view().name, '音速衝擊'); assert.equal(burst.view().reading, 'ソニックリープ');
  fight.attack(); fight.dodge(); fight.guard(true); fight.guard(false); assert.equal(fight.skill('arc'), false); assert.equal(fight.skill('leap'), false);
  assert.deepEqual(log, ['guard false']);
  run(LENGTH + 1); assert.equal(burst.cutting, false); assert.deepEqual(log, ['guard false', 'cast leap']); assert.equal(pc.sp, sp - SKILLS.leap.sp);
  fight.resolveSwing(); assert.ok(burst.view().flash > 0 && burst.view().peak < 0.5, '命中閃光短而淡');
  fight.swing = null; run(12); assert.equal(burst.view(), null); fight.attack(); assert.equal(log.at(-1), 'attack');
});
test('特寫開始時，先前早按的攻擊與翻滾作廢', () => {
  const { pc, fight, burst, run } = setup(); let late = 0;
  pc.cd.dodge = 0.2; fight.early.press('dodge', () => late++); assert.equal(fight.early.act, 'dodge');
  fight.skill('leap'); assert.equal(burst.cutting, true); assert.equal(fight.early.act, null);
  run(LENGTH + 1); pc.tick(2); fight.early.tick(); assert.equal(late, 0);
});
test('每場戰鬥每位主角只播一次特寫；同一場再放直接出招，戰鬥照常', () => {
  const { log, pc, fight, foes, hero, burst, run } = setup(), foe = { st: 'chase', g: { visible: true }, x: 9, y: 9 };
  const cast = () => { assert.equal(fight.skill('leap'), true); const cut = burst.cutting; run(LENGTH + 1); fight.swing = null; run(12); pc.cd.leap = 0; pc.busy = 0; pc.sp = 100; return cut ? 'cut' : 'plain'; };
  foes.list.push(foe);
  assert.equal(cast(), 'cut'); const n = log.length;
  assert.equal(fight.skill('leap'), true); assert.equal(burst.cutting, false); assert.equal(log.length, n + 1, '當場出招'); assert.equal(burst.view(), null);
  fight.swing = null; pc.cd.leap = 0; pc.busy = 0; pc.sp = 100;
  hero.id = 'asuna'; assert.equal(cast(), 'cut', '換人'); hero.id = 'kirito'; assert.equal(cast(), 'plain');
  foe.st = 'idle'; run(PEACE - 5); foe.st = 'chase'; run(1); assert.equal(cast(), 'plain', '短暫脫離仍是同一場');
  foe.st = 'dead'; run(PEACE); assert.equal(cast(), 'plain', '不在戰鬥中、不是第一次');
  fight.tri.engaged = true; assert.equal(cast(), 'cut', '下一場'); assert.equal(cast(), 'plain');
});
test('不在戰鬥中：第一次播特寫，之後不顯示；特寫引來的戰鬥算同一場', () => {
  const { pc, fight, foes, burst, run } = setup(), foe = { st: 'idle', g: { visible: true }, x: 9, y: 9 }; foes.list.push(foe);
  fight.skill('leap'); assert.equal(burst.cutting, true); run(LENGTH + 1); foe.st = 'chase'; fight.swing = null; run(12); pc.cd.leap = 0; pc.busy = 0; pc.sp = 100;
  assert.equal(fight.skill('leap'), true); assert.equal(burst.cutting, false); assert.equal(burst.view(), null);
});
test('SP 不足、冷卻中、不能動作時沒有特寫；水平迴旋照原本直接出招', () => {
  const { log, pc, fight, burst } = setup();
  pc.sp = 10; assert.equal(fight.skill('leap'), false); pc.sp = 100; pc.cd.leap = 1; assert.equal(fight.skill('leap'), false); pc.cd.leap = 0; assert.equal(burst.cutting, false);
  assert.equal(fight.skill('arc'), true); assert.deepEqual(log, ['cast arc']); assert.equal(burst.cutting, false);
  assert.equal(fight.skill('leap'), false, '出招中'); assert.equal(burst.cutting, false);
});
test('鏡頭避開擋住臉的方向；減少動態時縮短且不閃光', () => {
  assert.equal(pickTurn(() => true), TURNS[0]); assert.equal(pickTurn((a) => a < 0), -0.6); assert.equal(pickTurn(() => false), TURNS[0]);
  const { fight, burst, run } = setup({ calm: true }); fight.skill('leap'); run(31); assert.equal(burst.cutting, false); fight.resolveSwing(); assert.equal(burst.view().flash, 0);
});
test('特寫中不能切換主角；特寫前就按下、特寫中才載入完成的，收掉特寫，不會由新主角放出別人的招式', () => {
  const { log, pc, fight, hero, burst, run } = setup(), { asked } = hero;
  fight.skill('leap'); assert.equal(burst.cutting, true);
  assert.ok(hero.select(2) instanceof Promise && hero.cycle() instanceof Promise); assert.deepEqual(asked, []);
  run(LENGTH + 1); assert.deepEqual(log, ['cast leap']); hero.select(2); hero.cycle(); assert.deepEqual(asked, [2, 'next']);
  fight.swing = null; run(PEACE); pc.cd.leap = 0; pc.busy = 0; pc.sp = 100; hero.id = 'asuna';
  fight.skill('leap'); assert.equal(burst.cutting, true); run(10); hero.id = 'yuuki'; run(1); assert.equal(burst.cutting, false); assert.equal(pc.sp, 100);
  run(LENGTH); assert.deepEqual(log, ['cast leap'], '沒有出招'); hero.id = 'asuna'; fight.skill('leap'); assert.equal(burst.cutting, true, '沒播完的不算播過');
});
