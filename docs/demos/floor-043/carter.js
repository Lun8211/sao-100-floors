// 洛安坐在車尾時，身子跟著車走。模型和蹲著拉煞車桿的動作由 floors/floor-043/tools/build_rowan.py 產生，
// 這裡只在動作上面疊車身的傾斜、坡度和過彎時指路的手。
import { T } from './kit.js';

const { sin, max, min, PI } = Math;
const smooth = (t) => ((t = min(1, max(0, t))), t * t * (3 - 2 * t));
const X = new T.Vector3(1, 0, 0),
  Y = new T.Vector3(0, 1, 0),
  Z = new T.Vector3(0, 0, 1);

// made 是 rig-loader.js 傳回的人。before 在播動作前呼叫，把上一幀疊上去的轉動收回來；after 在播完後疊上這一幀的。
export function createCarter({ model }) {
  const bone = (name) => model.getObjectByName(name);
  const [hips, spine, head, left, right] = ['Hips', 'Spine', 'Head', 'UpperArmL', 'UpperArmR'].map(bone);
  const plain = new Map(),
    frame = new T.Quaternion(),
    above = new T.Quaternion(),
    turn = new T.Quaternion();
  // 繞著人身的橫、直、前後軸轉，不管骨頭自己朝哪邊。
  function add(b, axis, angle) {
    if (!plain.has(b)) plain.set(b, b.quaternion.clone());
    model.getWorldQuaternion(frame);
    b.parent.getWorldQuaternion(above);
    above.premultiply(frame.invert());
    turn.setFromAxisAngle(axis, angle);
    b.quaternion.premultiply(above.clone().invert().multiply(turn).multiply(above));
  }
  let sat = 0;
  return {
    before() {
      for (const [b, q] of plain) b.quaternion.copy(q);
      plain.clear();
    },
    // now 是秒數，ride 是坐在車上時的車速和坡度。
    after(now, dt, ride) {
      sat = ride ? min(1, sat + dt * 4) : 0;
      if (!ride) return;
      const k = smooth(sat),
        { roll = 0, pitch = 0, speed = 0 } = ride,
        shake = sin(now * 27) * 0.014 * min(1, speed / 8);
      add(hips, Z, roll * 0.5 * k);
      add(spine, X, (pitch * 0.6 + shake) * k);
      add(spine, Z, -roll * 0.8 * k);
      add(head, X, -pitch * 0.4 * k);
      add(head, Y, 0.16 * sin(now * 0.9) * k);
      // 彎道上騰出一隻手指路。
      const bend = smooth((Math.abs(roll) - 0.05) / 0.06) * k;
      if (bend > 0) {
        const arm = roll > 0 ? left : right;
        add(arm, X, -0.6 * bend);
        add(arm, Z, (roll > 0 ? 1 : -1) * (PI / 7) * bend);
      }
    },
  };
}
