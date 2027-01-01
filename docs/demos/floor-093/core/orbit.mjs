// 走路時的鏡頭：左右可以轉一整圈（yaw），上下可以抬頭低頭（tilt）。不碰畫面，可以用 Node 測。
// 整個鏡頭架繞著玩家的胸口轉，所以不管怎麼看，人在畫面上的位置都差不多。tilt 0 就是原本的角度，正的是從高處往下看。
import { sin, cos, clamp, smooth } from './math.mjs';

export const VIEW = {
  up: -0.72, // 抬頭最多到這裡（弧度）：看得到頭頂的極光
  down: 1.05, // 低頭最多到這裡：接近俯視
  back: 6.9, // 鏡頭在背後幾公尺（層主 2026-12-25：太靠近，視野偏小）
  high: 1.7, // 比胸口高幾公尺
  ahead: 5, // 看向前方幾公尺、比胸口高幾公尺
  rise: 0.3,
  chest: 1.6, // 胸口離地多高：鏡頭架的圓心
  low: 0.5, // 抬頭時鏡頭會降到地面附近，最低離地這麼高；再低就沿著原本的方向拉近
  side: 0.62, // 抬頭時往旁邊讓開幾公尺，人才不會擋在正中間
  tall: 0.42, // 直式畫面窄，讓開的只有這幾成，不然人會被切掉一半
};
export const tilted = v => clamp(v, VIEW.up, VIEW.down);

// yaw、tilt → 鏡頭與看的點，都以腳下為原點。out 是 { eye: {x,y,z}, aim: {x,y,z} }，直接改寫，不配置新物件。tall：直式畫面
export function orbit(yaw, tilt, out, tall = false) {
  const c = cos(tilt),
    s = sin(tilt),
    sx = sin(yaw),
    cx = cos(yaw),
    V = VIEW;
  let back = V.back * c - V.high * s,
    up = V.high * c + V.back * s;
  const floor = V.low - V.chest;
  if (up < floor) {
    back *= floor / up;
    up = floor;
  }
  const side = V.side * (tall ? V.tall : 1) * smooth(-tilt / 0.6),
    ahead = V.ahead * c + V.rise * s,
    rise = V.rise * c - V.ahead * s;
  out.eye.x = sx * back + cx * side;
  out.eye.y = V.chest + up;
  out.eye.z = cx * back - sx * side;
  out.aim.x = -sx * ahead + cx * side;
  out.aim.y = V.chest + rise;
  out.aim.z = -cx * ahead - sx * side;
  return out;
}
