// 野外道具貼地：place.json 只記中心點高度，放在斜坡上時下坡那側會懸空。載入時依腳下地面修正矩陣。
// 圍欄與矮牆沿長邊斜切（柱子仍垂直，相鄰兩片接得起來）；車、船、草堆等跟著坡面傾斜；柱狀物往下埋到低側貼地。
// 無 THREE 依賴，可在 Node 測試。
// ai_assisted: true · human_reviewed: true
import { fieldHeight } from './field.js';
const set = (s) => new Set(s.split(' '));
const SHEAR = { fence: 1.55, fence_wattle: 1.5, stone_wall: 1.9, stone_wall_broken: 1.9, s_palisade: 5.4 };
const TILT = set('cart_empty cart_sacks boat_row boat_blue hay_stack bale log_stack crate_stack crate sack_pile sack_wall bench table table_set wheelbarrow campfire net_pile wreck pan_low salt_pile_big salt_pile tent drying_rack fish_table basket basket_fish basket_apple rope_coil chest jar_group minecart rail stall_bread stall_fish stall_gear stall_produce stall_produce_b stall_salt barrel barrel_water barrel_salt bucket');
const SINK = set('boulder boulder_big boulder_dark ruin_arch well signpost shrine bell_post milestone gravestone standing_stone notice_board lamp_post scarecrow bee_skep brazier watchtower gate_arch bucket');
const clamp = (v, m) => Math.max(-m, Math.min(m, v));
/**
 * @param {string} n 模型名稱
 * @param {number[]} e 4x4 矩陣（column-major），就地修改
 * @param {number} rad 模型水平半徑（未縮放）
 * @returns {boolean} 是否有調整
 */
export function seat(n, e, rad = 0.6, ground = fieldHeight) {
  const x = e[12], y = e[13], z = e[14], g = ground(x, z); if (Math.abs(y - g) > 0.45) return false; // 站在平台、碼頭或屋內的不動
  const s = Math.hypot(e[0], e[1], e[2]) || 1;
  if (SHEAR[n]) {
    const L = SHEAR[n] * s, ux = e[0] / s, uz = e[2] / s, a = ground(x - ux * L, z - uz * L), b = ground(x + ux * L, z + uz * L);
    if (Math.max(a, b, g) - Math.min(a, b, g) > L * 1.6) return false;
    e[1] = clamp((b - a) / (2 * L), 0.9) * s; e[13] = (a + b) / 2 * 0.5 + g * 0.5 + (y - g); return true;
  }
  if (TILT.has(n)) {
    const r = Math.max(0.5, rad * s * 0.8), gx = clamp((ground(x + r, z) - ground(x - r, z)) / (2 * r), 0.5), gz = clamp((ground(x, z + r) - ground(x, z - r)) / (2 * r), 0.5);
    if (Math.hypot(gx, gz) < 0.02) return false; const l = Math.hypot(gx, 1, gz), up = [-gx / l, 1 / l, -gz / l]; let f = [e[8] / s, e[9] / s, e[10] / s]; const d = f[0] * up[0] + f[1] * up[1] + f[2] * up[2]; f = f.map((v, i) => v - up[i] * d); const m = Math.hypot(...f) || 1; f = f.map((v) => v / m);
    const r3 = [up[1] * f[2] - up[2] * f[1], up[2] * f[0] - up[0] * f[2], up[0] * f[1] - up[1] * f[0]];
    for (let i = 0; i < 3; i++) { e[i] = r3[i] * s; e[4 + i] = up[i] * s; e[8 + i] = f[i] * s; } e[13] = y - 0.02; return true;
  }
  if (SINK.has(n)) { const r = Math.max(0.15, rad * s * 0.75); let lo = g; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; lo = Math.min(lo, ground(x + Math.cos(a) * r, z + Math.sin(a) * r)); } const d = Math.min(0.6 * s, g - lo); if (d < 0.03) return false; e[13] = y - d; return true; }
  return false;
}
