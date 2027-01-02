// 第 85 層的移動速度與步態。走路和第 24 層相同（每秒 2.8 公尺）；這一層的主線長約兩公里，奔跑比第 24 層快四成，步幅跟著拉長，每秒步數不變。
// 搖桿推多少算跑的規則來自第 24 層 mover.js，這裡只有本層的速度。純計算，由 scripts/test_floor_085_phone.mjs 測試。
import { stickRuns, walkShare } from '../floor-024/mover.js';

export const PACE = { walk: 2.8, run: 8.4, boss: 7 }; // boss：Boss 戰中的移動速度，閃避環廳捲浪的時間以它為準，不隨走跑改變
const WALKS = 3.4;                 // 每秒低於這個速度用走的步態，以上用跑的
const LONGER = 1.3;                // 奔跑步幅是第 24 層的幾倍；腳著地的時間比例等比縮短，腿不會被拉過頭

export function createPace() {
  let pushed = false;
  return {
    /** move：移動量 0–1；stick：其中搖桿的量；held：按著奔跑；boss：Boss 戰中。回傳每秒公尺數 */
    speed({ move, stick = 0, held = false, boss = false }) {
      pushed = stickRuns(stick, pushed);
      const m = Math.min(1, move);
      if (boss) return PACE.boss * m;
      if (m > 0 && (held || pushed)) return PACE.run;
      return PACE.walk * (stick > 0 ? walkShare(m) : m);
    },
  };
}
export const gaitMode = (speed) => (speed > WALKS ? 'run' : 'walk');
export const topOf = (mode) => (mode === 'run' ? PACE.run : PACE.walk);
/** 第 24 層的步態資料換成本層的奔跑步幅 */
export const longRun = (g) => ({ ...g, run: { ...g.run, step: g.run.step * LONGER, duty: g.run.duty / LONGER } });
/** 這個速度下一步的長度（公尺），和 floor-024/gait.js 的週期公式一致；腳步聲用 */
export function stepLength(g, speed) {
  const mode = gaitMode(speed), top = topOf(mode), share = Math.min(1.2, Math.max(0.12, speed / top));
  return speed * Math.min(0.95, Math.max(0.2, 2 * g[mode].step / top * share ** -0.42)) / 2;
}
