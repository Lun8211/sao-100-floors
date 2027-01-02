import test from 'node:test';
import assert from 'node:assert/strict';
import { blockersFrom, createTownCamera } from '../town-camera.js';

const inside = ({ x, y, z }, { min, max }) => x > min[0] && x < max[0] && y > min[1] && y < max[1] && z > min[2] && z < max[2];
// 兩棟房子夾著一條 0.8 公尺寬、東西向的巷子。
const lane = blockersFrom([
  { x: 0, z: -4.4, halfX: 6, halfZ: 4, top: 10, soft: true },
  { x: 0, z: 4.4, halfX: 6, halfZ: 4, top: 10, soft: true },
]);

test('only colliders with a height block the camera', () => {
  const { boxes, capsules } = blockersFrom([{ x: 0, z: 0, r: 1 }, { x: 5, z: 0, r: 1, top: 4 }, { x: 9, z: 0, halfX: 1, halfZ: 2, top: 3, eaves: [{ from: 2, out: 1, side: 0 }], lamps: [{ x: 7, z: 0 }] }]);
  assert.equal(capsules.length, 1);
  assert.equal(boxes.length, 3);
});

test('in the open the camera is where the player put it', () => {
  const view = createTownCamera();
  const { position } = view.update({ x: 0, y: 0, z: 0 }, 0, .1, 7.8, 1 / 60);
  assert.ok(Math.abs(position.z - 7.8 * Math.cos(.1)) < .01 && Math.abs(position.y - 1.9 - 7.8 * Math.sin(.1)) < .01);
});

const hero = { x: 0, y: 0, z: 0 };
function settle(view, yaw, pitch = .1, frames = 90) {
  let last;
  for (let n = 0; n < frames; n++) last = view.update(hero, yaw, pitch, 7.8, 1 / 60).position;
  return last;
}
const steepness = p => Math.atan2(p.y - 1.9, Math.hypot(p.x, p.z));

test('across a narrow lane it stays behind him and looks through the house', () => {
  for (let i = 0; i < 8; i++) {
    const view = createTownCamera(), yaw = i * Math.PI / 4;
    view.setBlockers(lane);
    const p = settle(view, yaw);
    assert.ok(steepness(p) < .88, `heading ${i}: ${(steepness(p) * 57.3).toFixed(0)} degrees`);
    assert.ok(Math.hypot(p.x, p.y - 1.9, p.z) > 2.3, `heading ${i} is far enough`);
    assert.equal(view.through(), i % 4 !== 2, `heading ${i}`);
  }
});

test('a wall that is not see-through still stops the camera', () => {
  const view = createTownCamera();
  view.setBlockers(blockersFrom([{ x: 0, z: 6, halfX: 20, halfZ: 4, top: 30 }]));
  const p = settle(view, 0);
  assert.ok(p.z < 2 && !view.through());
});

test('no jump on the way into a lane, along it and out again', () => {
  for (const yaw of [0, .8, Math.PI, -2]) {
    const view = createTownCamera(), walker = { x: -12, y: 0, z: 0 };
    view.setBlockers(lane);
    let last, biggest = 0;
    for (; walker.x < 12; walker.x += 5 / 60) {
      const { position: p } = view.update(walker, yaw, .1, 7.8, 1 / 60);
      if (last) biggest = Math.max(biggest, Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z));
      last = { ...p };
    }
    assert.ok(biggest < .6, `${biggest.toFixed(2)} m in one frame`);
  }
});

test('it stays above the ground', () => {
  const { position } = createTownCamera(() => .65).update({ x: 0, y: 0, z: 0 }, 0, -.5, 7.8, 1 / 60);
  assert.ok(position.y >= .6);
});
