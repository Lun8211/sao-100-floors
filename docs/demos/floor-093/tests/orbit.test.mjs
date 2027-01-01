// 走路時的鏡頭（core/orbit.mjs）：左右一整圈、抬頭低頭都看得到人，不鑽進地面
import test from 'node:test';
import assert from 'node:assert/strict';
import { orbit, tilted, VIEW } from '../core/orbit.mjs';
const O = () => ({ eye: {}, aim: {} }),
  near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
test('不抬頭不低頭時，和原本的鏡頭一模一樣', () => {
  for (let yaw = -4; yaw < 4; yaw += 0.3) {
    const { eye, aim } = orbit(yaw, 0, O());
    near(eye.x, Math.sin(yaw) * 6.9);
    near(eye.y, 3.3);
    near(eye.z, Math.cos(yaw) * 6.9);
    near(aim.x, -Math.sin(yaw) * 5);
    near(aim.y, 1.9);
    near(aim.z, -Math.cos(yaw) * 5);
  }
});
test('任何角度，鏡頭都在地面以上，人都在鏡頭前面', () => {
  for (let yaw = 0; yaw < 6.3; yaw += 0.5)
    for (let t = VIEW.up; t <= VIEW.down; t += 0.05) {
      const { eye, aim } = orbit(yaw, t, O()),
        d = [aim.x - eye.x, aim.y - eye.y, aim.z - eye.z],
        L = Math.hypot(...d),
        me = [-eye.x, VIEW.chest - eye.y, -eye.z],
        M = Math.hypot(...me),
        deg = (Math.acos((d[0] * me[0] + d[1] * me[1] + d[2] * me[2]) / L / M) * 180) / Math.PI;
      assert.ok(eye.y >= VIEW.low - 1e-9, `高度 ${eye.y}`);
      assert.ok(M > 1.6, `離人 ${M.toFixed(2)} 公尺`);
      assert.ok(deg < 27, `人離畫面中央 ${deg.toFixed(0)} 度（tilt ${t.toFixed(2)}）`);
    }
});
test('直式畫面抬頭時，人整個都在畫面裡', () => {
  // 直式 390×844，垂直 68 度，水平只有 34.6 度；肩寬算 0.5 公尺
  const half = (Math.atan(Math.tan((34 * Math.PI) / 180) * (390 / 844)) * 180) / Math.PI;
  for (let t = VIEW.up; t <= 0; t += 0.03) {
    const { eye, aim } = orbit(0, t, O(), true),
      to = Math.atan2(aim.x - eye.x, eye.z - aim.z),
      me = Math.atan2(-eye.x, eye.z),
      off = (Math.abs(me - to) * 180) / Math.PI,
      wide = (Math.atan(0.25 / Math.hypot(eye.x, eye.z)) * 180) / Math.PI;
    assert.ok(off + wide < half - 1, `tilt ${t.toFixed(2)}：偏 ${off.toFixed(1)} 度、寬 ${wide.toFixed(1)} 度，畫面只有 ${half.toFixed(1)} 度`);
  }
});
test('抬頭看得到頭頂的天，低頭接近俯視；超過範圍就停住', () => {
  const pitch = t => {
    const { eye, aim } = orbit(0, t, O());
    return (Math.atan2(aim.y - eye.y, eye.z - aim.z) * 180) / Math.PI;
  };
  assert.ok(pitch(VIEW.up) > 32, String(pitch(VIEW.up)));
  assert.ok(pitch(VIEW.down) < -60, String(pitch(VIEW.down)));
  assert.equal(tilted(-9), VIEW.up);
  assert.equal(tilted(9), VIEW.down);
});
