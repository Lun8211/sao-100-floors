// fighthit.js — 打没打中（只有算数，不碰画面；fight.js 和检查用的 warcal.mjs 共用同一份，才不会「检查过了、玩起来不一样」）2026-12-26
//   王的攻击＝king.js 登记的 HURT：看得到的地方＝打得到的地方。单位：米、真的秒
const { sin, cos, abs, hypot, max, min, atan2 } = Math, wrap = (a) => atan2(sin(a), cos(a));
// 人＝一根 1.7 米高的胶囊（脚底在 p.y）。点 (x, y, z) 离人多远
const near = (p, x, y, z) => { const cy = min(p.y + 1.45, max(p.y + 0.25, y)); return hypot(p.x - x, cy - y, p.z - z); };
const seg = (p, a, b) => { const c = [p.x, p.y + 0.9, p.z], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1, u = min(1, max(0, ((c[0] - a[0]) * d[0] + (c[1] - a[1]) * d[1] + (c[2] - a[2]) * d[2]) / L)); return hypot(a[0] + d[0] * u - c[0], a[1] + d[1] * u - c[1], a[2] + d[2] * u - c[2]); };
import { sAt, yAt, wide, lag, rise } from './bladeway.js';
export const BODY = 0.35;   // 人的身体多粗
// q＝一条攻击、p＝人的脚底、dt＝这一格多久（飞得快的要连上一格一起看，不然会穿过去）、dry＝人站在石头上（大浪打不到）
export function struck(q, p, dt = 0.016, dry = false) {
  if (q.t < 0 || q.t > q.dur) return false; const t = q.t;
  if (q.kind === 'ball') return near(p, q.x, q.y, q.z) < q.r + BODY;
  if (q.kind === 'col') return p.y < q.h && hypot(p.x - q.x, p.z - q.z) < q.r + BODY;
  if (q.kind === 'ring') { if (dry && q.h < 3 || p.y > 0.5 + q.h) return false; const d = hypot(p.x - q.x, p.z - q.z), b = q.r + q.v * t; return d < b + 0.9 && d > b - q.v * dt - 0.9; }
  if (q.kind === 'beam') return seg(p, q.a, q.b) < q.w * 0.55 + BODY;
  if (q.kind === 'blade') { const s = sAt(q, t), back = t > dt ? sAt(q, t - dt) : s - q.v * dt, qy = yAt(q, t), fx = sin(q.yaw), fz = cos(q.yaw), rx = cos(q.yaw) * cos(q.roll), ry = sin(q.roll), rz = -sin(q.yaw) * cos(q.roll), u = (p.x - q.x) * fx + (p.z - q.z) * fz, c = [q.x + fx * u, qy, q.z + fz * u], g = u + lag(q, (p.x - c[0]) * rx + (p.y + 0.9 - qy) * ry + (p.z - c[2]) * rz, t); if (g < back - 0.8 || g > s + 0.8) return false; const R = q.R * 0.94 * wide(q, t); { const h = rise(q, (p.x - c[0]) * rx + (p.y + 0.9 - qy) * ry + (p.z - c[2]) * rz, t); c[0] -= fz * sin(q.roll) * h; c[1] += cos(q.roll) * h; c[2] += fx * sin(q.roll) * h; } return seg(p, [c[0] - rx * R, c[1] - ry * R, c[2] - rz * R], [c[0] + rx * R, c[1] + ry * R, c[2] + rz * R]) < 1.6 + BODY; }   // 星刃有厚度，前后上下各留一点；刀是弯的，两边晚一点到（lag）；飞远了会长大（wide）——都跟画出来的一样
  if (q.kind === 'wind') { const d = hypot(p.x - q.x, p.z - q.z); return d < q.r && (q.a > 3 || abs(wrap(atan2(p.x - q.x, p.z - q.z) - q.yaw)) < q.a); }
  return false;
}
// 撞开的方向（从打中的地方往外；星刃、光束顺着它飞的方向）
export function away(q, p) { if (q.kind === 'blade') return [sin(q.yaw), cos(q.yaw)]; const x = p.x - (q.kind === 'beam' ? q.a[0] : q.x), z = p.z - (q.kind === 'beam' ? q.a[2] : q.z), L = hypot(x, z); return L > 0.05 ? [x / L, z / L] : [0, 1]; }
// 剑打在王身上哪里：c＝剑扫过的那一团的中心、r＝多大。回最值得打的那颗球（弱点优先，再看近的）
export function reach(parts, c, r) { let best = null, top = -1e9; for (const q of parts) { const d = hypot(c.x - q.x, c.y - q.y, c.z - q.z) - q.r; if (d > r) continue; const v = q.w * 3 - max(0, d); if (v > top) { top = v; best = q; } } return best; }
