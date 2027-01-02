// 目標在哪裡：小地圖與全層地圖上的菱形（黃＝主線，藍＝支線）。遠的目標沿著土路指，不直直穿過樹林。純計算，由 scripts/test_floor_085_goals.mjs 測試。
import { ROUTE } from './data.js';
import { SPOTS, SIDE, SKILL_STEPS } from './quest.js';

const AHEAD = 170, CLOSE = 170; // 公尺；小地圖一邊看得到的距離
const along = [0];
for (let i = 1; i < ROUTE.length; i++) along.push(along[i - 1] + Math.hypot(ROUTE[i].x - ROUTE[i - 1].x, ROUTE[i].y - ROUTE[i - 1].y));
/** 路上最近的點：{ s 沿路多遠, d 離路多遠, x, y } */
export function onRoute(x, y) {
  let best = { d: Infinity };
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const a = ROUTE[i], b = ROUTE[i + 1], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (L * L))), px = a.x + dx * t, py = a.y + dy * t, d = Math.hypot(x - px, y - py);
    if (d < best.d) best = { d, s: along[i] + t * L, x: px, y: py };
  }
  return best;
}
const at = (s) => { let i = 1; while (i < ROUTE.length - 1 && along[i] < s) i++; const a = ROUTE[i - 1], b = ROUTE[i], t = Math.max(0, Math.min(1, (s - along[i - 1]) / (along[i] - along[i - 1] || 1))); return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; };
/** 人在 me、目標在 goal 時該往哪個點走：近的就是目標，遠的是土路上往前 AHEAD 公尺的地方 */
export function wayTo(me, goal) {
  if (Math.hypot(goal.x - me.x, goal.y - me.y) < CLOSE) return { x: goal.x, y: goal.y };
  const a = onRoute(me.x, me.y), b = onRoute(goal.x, goal.y);
  if (Math.abs(b.s - a.s) < AHEAD) return { x: goal.x, y: goal.y };
  return at(a.s + Math.sign(b.s - a.s) * AHEAD);
}

/** 進行中的支線下一步在哪裡；生活技能的步驟指最近的採集點 */
export function sideGoals(quest, spots, me) {
  const out = [];
  for (const q of SIDE) {
    const n = quest.sideNext(q.id); if (!n) continue;
    let p = n.spot && SPOTS[n.spot];
    if (!p) {
      const want = SKILL_STEPS[q.id]?.[n.id], zone = { herbs: 'shroud', fishing: 'lake' }[want?.kind];
      p = spots.filter((s) => s.kind === want?.kind && (!zone || s.zone === zone) && (s.kind !== 'mining' || s.ore === want.item))
        .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    }
    if (p) out.push({ id: q.id, x: p.x, y: p.y, side: true });
  }
  return out;
}
