// 揮劍的劍光與命中的斬痕：畫法用共用 docs/shared/sword-trail，這裡只決定什麼時候畫、畫在哪裡。
// 時機照第 24 層：招式資料 hits 的每一段從前兩步畫到後一步；標了 thrust 的是突刺，畫一道直的光。
import * as T from '../floor-041/three.module.min.js';
import { createSwordTrail } from '../../shared/sword-trail/sword-trail.js';

// 顏色同第 24 層；inner 是劍光從劍身哪裡開始（0 劍柄、1 劍尖）
const COLORS = { kirito: { color: '#5ab8ff', inner: 0.35 }, asuna: { color: '#ffc8da', inner: 0.72 }, yuuki: { color: '#b48cff', inner: 0.35 } };
const at = (v, i) => (Array.isArray(v) ? v[i] ?? v.at(-1) : v);

/** 這一步（60 分之一秒）在哪一段劍光裡，沒有就是 -1 */
export const cutAt = (move, step) => (move.hits || []).findIndex(([from, to]) => step >= from - 2 && step < to + 1);

export function createBladeLight({ scene, camera, low = false, calm = false, onCut = () => {} }) {
  const g = new T.Group(); g.name = 'blade-light'; g.visible = false; scene.add(g);
  // onCut(重擊, 突刺)：每一段劍光開始時叫一次，揮劍聲用
  // 手機與減少動態的設定不畫火花
  const fx = createSwordTrail({ THREE: T, scene: g, camera, colors: COLORS, level: low || calm ? 'phone' : 'full' });
  const hilt = new T.Vector3(), tip = new T.Vector3(), was = new T.Vector3(), along = new T.Vector3(1, 0, 0), out = new T.Vector3();
  let cut = -1, now = null, left = 0.2; // 進場先空畫幾幀，把著色器準備好，第一劍才不會頓
  const stop = () => { if (cut >= 0) fx.end(0); cut = -1; };
  return {
    g, get cut() { return cut; },
    /** 每幀在主角姿勢之後呼叫。blade(hilt, tip)：hero.js 給的劍身位置，回傳 { move, step }；沒在出招時是 null */
    update(dt, who, blade) {
      const s = blade(hilt, tip), i = s ? cutAt(s.move, s.step) : -1;
      if (i < 0) stop();
      else {
        if (cut !== i || now !== s.move) { const heavy = !!at(s.move.heavy, i), stab = !!at(s.move.thrust, i); stop(); cut = i; now = s.move; if (stab) fx.thrust(hilt, tip, who, heavy); onCut(heavy, stab); }
        else if (tip.distanceToSquared(was) > 1e-6) along.subVectors(tip, was).normalize();
        if (!at(s.move.thrust, i)) fx.sample(hilt, tip, who);
        left = 0.5;
      }
      was.copy(tip);
      if (left <= 0) { g.visible = false; return; } // 沒在揮劍時不佔繪製次數
      left -= dt; g.visible = true; fx.update(dt);
    },
    /** 命中：point 是傷口的世界座標，(dx, dz) 是從敵人朝向主角的方向（火花往這邊噴） */
    hit(point, dx, dz, who, heavy) { fx.mark(point, along, heavy, who, out.set(dx, 0.2, dz).normalize()); left = 0.5; },
    clear() { stop(); fx.clear(); left = 0; g.visible = false; },
  };
}
