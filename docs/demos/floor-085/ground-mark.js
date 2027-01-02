// 攻擊預兆：範圍、畫法、貼地與命中判定都用共用的 ground-warn（docs/shared/ground-warn），畫出來的就是會打到的。
// 這裡只有本層的攻擊範圍、地面高度與座標換算（樓層平面的 y 是場景的 −z）。
import * as T from '../floor-041/three.module.min.js';
import { createGroundWarn } from '../../shared/ground-warn/ground-warn.js';
import { drapeGroundWarn } from '../../shared/ground-warn/ground-drape.js';
import { LIFT, onFloor } from './kit.js';
import { FOE_STATS } from './combat.js';

/** 魔物這一擊會打到的範圍（共用 ground-warn 的 area）。(x, y) 是樓層平面，yaw 是模型朝向，size 是體型倍率 */
export function foeArea(kind, x, y, yaw, size = 1) {
  const S = FOE_STATS[kind];
  return S.aoe ? { x, z: -y, radius: S.reach * size } : { x, z: -y, radius: S.reach * size + 0.4, facing: yaw, halfAngle: 1.1 };
}

/** ground(x, y)：標示鋪在哪個高度。g 是畫面上的網格，沒有預兆時不顯示 */
export function createMark({ scene, ground, color, calm = false }) {
  const mark = drapeGroundWarn({ THREE: T, warn: createGroundWarn({ THREE: T, scene, color, calm, lift: LIFT }), height: (x, z) => ground(x, -z), lift: LIFT }), g = mark.mesh;
  onFloor(g.material); g.renderOrder = 4;
  return {
    g,
    get area() { return mark.area; },
    get active() { return mark.active; },
    covers: (x, y) => mark.covers(x, -y),
    show: mark.show, follow: mark.follow, progress: mark.progress, land: mark.land, cancel: mark.cancel, update: mark.update,
  };
}
