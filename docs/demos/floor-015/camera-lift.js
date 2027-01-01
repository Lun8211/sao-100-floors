// 背後貼著岩壁時，鏡頭往上抬到有空間的角度，避免縮進主角身體裡。
// ai_assisted: true · human_reviewed: false
import { clearDistance } from '../../shared/camera/follow-camera.js';

export const ROOM = 2.2; // 這個距離以上看得清楚主角，不必抬高
const STEPS = [0.3, 0.6, 0.9, 1.2], TOP = 1.35;

/** 需要額外增加的俯角（弧度）；所有角度都很擠時選最寬的那個 */
export function liftFor(pivot, yaw, pitch, options) {
  const want = Math.min(ROOM + 0.4, options.distance);
  const room = (p) => { const c = Math.cos(p); return clearDistance(pivot, { x: Math.sin(yaw) * c, y: Math.sin(p), z: Math.cos(yaw) * c }, want, options); };
  let most = room(pitch), lift = 0;
  if (most >= Math.min(ROOM, want)) return 0;
  for (const step of STEPS) {
    const p = Math.min(TOP, pitch + step); if (p <= pitch) break;
    const r = room(p);
    if (r > most + 0.25) { most = r; lift = p - pitch; }
    if (r >= Math.min(ROOM, want) || p === TOP) break;
  }
  return lift;
}
