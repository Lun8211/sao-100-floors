// 城鎮的鏡頭：不穿牆，主角一直在畫面裡。窄縫裡鏡頭留在他身後，由 gap-walls.js 把擋住的牆開一個洞。
// 防穿牆由共用模組 S21 負責，這裡只決定擋鏡頭的形狀和要抬高多少。不匯入 three.js，node 可直接測試。
import { clearDistance, createFollowCamera } from '../../shared/camera/follow-camera.js';

const HEIGHT = 1.9;
const CLOSE = 0.9;       // 背靠著牆時越過肩膀往前看
const NEED = 2.4;        // 抬高時至少要這麼遠才值得
const STEEPEST = 0.87;   // 最多往下看 50 度
const UPWARD = 6;        // 往上試幾次
const LEVEL = 0.05;
const THROUGH = 4.5;     // 隔著牆看時離主角多遠
const PULL = 24;         // 縮短的速度（公尺／秒）：全程約 0.3 秒
const TURN = 2.5;        // 抬高和放下的速度（弧度／秒）

// 只擋鏡頭、不擋人的部分，數字量自模型：南門樓通道的頂，黑鐵宮大殿的牆、正面、敞開的門扇和石碑。
const both = (x0, x1, z0, z1, top) => [{ min: [x0, -1, z0], max: [x1, top, z1] }, { min: [-x1, -1, z0], max: [-x0, top, z1] }];
export const HALLS = [
  { min: [-2.2, 4.2, 22.7], max: [2.2, 14, 27.9], soft: true },
  ...both(17.8, 22, -76, -32, 23),
  ...both(4.9, 20, -34.2, -31.4, 23),
  ...both(6.2, 20, -31.4, -29.9, 15),
  ...both(4.6, 5.7, -37.9, -33, 11.5),
  { min: [-22, -1, -80], max: [22, 23, -71.5] },
  { min: [-11.5, -1, -71.5], max: [11.5, 11.5, -66.2] },
];
const ease = (rate, dt) => -Math.expm1(-rate * dt);

// 碰撞資料有 top（高度，公尺）的才會擋鏡頭，soft 的牆可以隔著看。樹和小東西沒有 top：從旁邊經過時鏡頭不該彈一下。
export function blockersFrom(colliders, extra = []) {
  const boxes = [...extra], capsules = [];
  for (const c of colliders) {
    if (!c.top) continue;
    const { soft } = c;
    const hx = c.halfX ?? c.spanX, hz = c.halfZ ?? c.spanZ;   // span：人碰到的是圓，擋鏡頭的是方的
    if (hx !== undefined) boxes.push({ min: [c.x - hx, -1, c.z - hz], max: [c.x + hx, c.top, c.z + hz], soft });
    for (const { from, out, side } of c.eaves ?? []) boxes.push({ min: [c.x - hx - out, from, c.z - hz - side], max: [c.x + hx + out, c.top, c.z + hz + side], soft });
    for (const { x, z } of c.lamps ?? []) boxes.push({ min: [x - 0.2, 1.95, z - 0.2], max: [x + 0.2, 2.6, z + 0.2], soft });
    if (hx === undefined) {
      const radius = c.view ?? c.r;   // view：看得穿的外圈不算，例如噴泉的水池
      capsules.push({ a: [c.x, 0, c.z], b: [c.x, Math.max(0.1, c.top - radius), c.z], radius, soft });
    }
  }
  return { boxes, capsules };
}

export function createTownCamera(floorUnder = () => -Infinity) {
  const arm = createFollowCamera({ height: HEIGHT, follow: 12, minDistance: 0.4 });   // 只用它跟著主角，距離在這裡決定
  const near = { minDistance: 0.4, wallGap: 0.15, probeRadius: 0.1 };
  let all = { ...near, boxes: [], capsules: [] }, hard = all;
  const seen = { yaw: 0, pitch: 0, lift: 0, reach: 0, through: false };
  let fresh = true;
  const dirAt = (yaw, pitch) => ({ x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) });
  // 夠遠就用玩家自己的角度。擋住時先放平（雨棚下），再往上找到 50 度；都不行又只隔著房子或門樓，就留在原來的角度隔著牆看。
  function aim(pivot, yaw, pitch, distance) {
    const room = Math.max(0, STEEPEST - pitch), level = LEVEL - pitch;
    const tries = [0, ...level < -0.05 ? [level] : [], ...Array.from({ length: UPWARD }, (_, i) => room * (i + 1) / UPWARD)];
    let best = { lift: 0, free: -1, through: false };
    for (const lift of tries) {
      const need = Math.min(lift > 0 ? NEED : CLOSE, distance);
      const free = clearDistance(pivot, dirAt(yaw, pitch + lift), distance, all);
      // 已經抬高或隔著牆時，要多出一截空間才換回來，免得在門檻上來回跳。
      if (free >= need + (seen.through || lift < seen.lift - 0.02 ? 0.3 : 0)) return { lift, free, through: false };
      if (free > best.free + 0.05) best = { lift, free, through: false };
    }
    const free = clearDistance(pivot, dirAt(yaw, pitch), Math.min(THROUGH, distance), hard);
    return free > Math.max(CLOSE, best.free) ? { lift: 0, free, through: true } : best;
  }
  const toward = (from, to, step) => from + Math.max(-step, Math.min(step, to - from));
  return {
    state: arm.state,
    through: () => seen.through,
    setBlockers({ boxes, capsules }) {
      all = { ...near, boxes, capsules };
      hard = { ...near, boxes: boxes.filter(b => !b.soft), capsules: capsules.filter(c => !c.soft) };
    },
    reset() { fresh = true; arm.reset(); },
    update(hero, yaw, pitch, distance, dt) {
      if (fresh) { Object.assign(seen, { yaw, pitch, lift: 0, reach: distance, through: false }); arm.state.pivot = null; }
      const turn = ease(20, dt);
      seen.yaw += (yaw - seen.yaw) * turn;
      seen.pitch += (pitch - seen.pitch) * turn;
      // 往上看時鏡頭會變低，不可以低過地面。
      const back = dirAt(seen.yaw, seen.pitch), top = hero.y + HEIGHT;
      const low = floorUnder(hero.x + back.x * distance, hero.z + back.z * distance);
      const tilt = Math.max(seen.pitch, Math.asin(Math.max(-1, Math.min(1, (low - top) / distance))));
      const to = aim(arm.state.pivot ?? { x: hero.x, y: top, z: hero.z }, seen.yaw, tilt, distance);
      if (fresh) Object.assign(seen, { lift: to.lift, reach: to.free });
      seen.lift = toward(seen.lift, to.lift, Math.min(TURN * dt, Math.abs(to.lift - seen.lift) * ease(10, dt) + 0.002));
      seen.reach = to.free < seen.reach ? toward(seen.reach, to.free, PULL * dt) : seen.reach + (to.free - seen.reach) * ease(5, dt);
      // 還沒縮短到位的那幾格，鏡頭也在牆後面。
      seen.through = to.through || seen.reach > to.free + 0.05;
      arm.setOptions({ distance: seen.reach });
      arm.state.arm = seen.reach;
      fresh = false;
      return arm.update(hero, seen.yaw, tilt + seen.lift, dt);
    },
  };
}
