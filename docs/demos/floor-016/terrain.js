// 第 16 層的地形與立足點：高度函式、倒木與樹根橋、甲板、碰撞。畫面在 world.js，這裡只有數學。
// 水面固定在 y = 0；深水約 -2.7 公尺，高過人頂。甲板與橋可以從底下經過（游泳或划船），所以查地面時要帶目前高度。
// ai_assisted: true，human_reviewed: false。
import { TOWN, ARENA, SALT, ISLES, LINKS, WORLD_R } from './data.js';
import { maze, mazeHeight } from './mazeplan.js';

const TAU = Math.PI * 2;
export const DEEP = -1.2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
/** 點到線段的距離與投影位置 */
export const segDist = (x, z, l) => { const dx = l.bx - l.ax, dz = l.bz - l.az, t = clamp(((x - l.ax) * dx + (z - l.az) * dz) / (dx * dx + dz * dz)); return [Math.hypot(x - l.ax - dx * t, z - l.az - dz * t), t]; };

// ── 島與島之間：多半是倒木，四處改成拱起的樹根橋，船從底下過 ──
const OVER = new Set(['4-5', '6-9', '6-10', '7-8']);
export const LOGS = [], ARCHES = [];
for (const [a, b] of LINKS) {
  const [ax, az, ar] = ISLES[a], [bx, bz, br] = ISLES[b], d = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / d, uz = (bz - az) / d, over = OVER.has(`${a}-${b}`), k = over ? 3.4 : 2.6, l = { ax: ax + ux * (ar - k), az: az + uz * (ar - k), bx: bx - ux * (br - k), bz: bz - uz * (br - k), from: a, to: b };
  if (over) ARCHES.push({ ...l, r: .98, len: d - ar - br + k * 2, H: t => .46 + 2.32 * Math.sin(Math.PI * clamp(t)) ** .62 }); else LOGS.push({ ...l, r: .85, top: .78 });
}
LOGS.push({ ax: 2, az: -150, bx: 0, bz: -163, r: 1.3, top: .7 });

export function height(x, z) {
  if (z < -700) return mazeHeight(x, z); // 迷根林是另一塊地，離濕木林一公里
  const n = Math.sin(x * .043 + Math.sin(z * .031) * 1.9) * .5 + Math.sin(z * .057 + Math.sin(x * .027) * 1.7) * .5 + Math.sin(x * .13 + z * .11) * .16;
  let h = -2.7 + Math.sin(x * .21) * Math.cos(z * .19) * .2 + smooth(.12, .72, n) * 3.0;
  for (const [ix, iz, r] of ISLES) { const dx = x - ix, dz = z - iz; if (dx * dx + dz * dz > (r + 6) * (r + 6)) continue; const d = Math.hypot(dx, dz) + Math.sin(Math.atan2(dz, dx) * 3 + ix) * .9; if (d < r + 5) h = Math.max(h, .5 - smooth(r - 3.5, r + 4, d) * 3.2 + Math.sin(x * .7) * Math.sin(z * .6) * .1); }
  const s = Math.hypot(x - SALT.x, z - SALT.z); if (s < SALT.r) h = Math.max(h, -2.7 + 6.2 * smooth(SALT.r, SALT.r * .25, s) + Math.floor(3 * smooth(SALT.r * .9, 4, s)) * .8);
  const a = Math.hypot(x - ARENA.x, z - ARENA.z); if (a < ARENA.r + 16) { const k = smooth(ARENA.r + 14, ARENA.r + 2, a); h = h * (1 - k) + (-.32 + Math.sin(x * .3) * Math.cos(z * .27) * .1) * k; }
  const b = Math.hypot((x - 44) / 9, (z - 91) / 12); if (b < 1.4) h = Math.min(h, h + (-2.5 - h) * smooth(1.4, .9, b)); // 渡船口清過淤，船才靠得了岸
  const t = Math.hypot(x - TOWN.x, z - TOWN.z); if (t < TOWN.r + 14) h = Math.min(h, h + (-2.6 - h) * smooth(TOWN.r + 14, TOWN.r + 2, t) * (z < 64 ? smooth(56, 64, z) : 1));
  return h;
}

// ── 方格索引：查甲板與碰撞時只看附近的幾個 ──
const CELL = 8, NONE = -99; let deckMap = new Map();
const each = (x0, x1, z0, z1, f) => { for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) f(i * 4096 + j); };
const at = (map, x, z) => map.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL));
const index = (map, o, x0, x1, z0, z1) => each(x0, x1, z0, z1, k => { const a = map.get(k); if (a) a.push(o); else map.set(k, [o]); });

/** 可以踩的面：圓盤、扇形與長條（可以有弧度）。ready() 之後 floorAt() 才查得到 */
export function createDecks() {
  const list = [], put = (x0, x1, z0, z1, top) => list.push({ x0, x1, z0, z1, top });
  return {
    list,
    disc(cx, cz, r, y) { put(cx - r, cx + r, cz - r, cz + r, (x, z) => ((x - cx) ** 2 + (z - cz) ** 2 <= r * r ? y : NONE)); },
    sector(cx, cz, r0, r1, a0, a1, y) { const m = (a0 + a1) / 2, w = (a1 - a0) / 2; put(cx - r1, cx + r1, cz - r1, cz + r1, (x, z) => { const d = Math.hypot(x - cx, z - cz); return d < r0 || d > r1 || Math.abs(((Math.atan2(x - cx, z - cz) - m + Math.PI * 5) % TAU) - Math.PI) > w ? NONE : y; }); },
    /** f(t) 為弧形橋面的高度；w(t) 為沿途的半寬（r 是最寬處）；crown 讓倒木的頂面中間高、兩側低 */
    strip({ ax, az, bx, bz, r, y0, y1 = y0, f = null, w = null, crown = 0 }) { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz; put(Math.min(ax, bx) - r, Math.max(ax, bx) + r, Math.min(az, bz) - r, Math.max(az, bz) + r, (x, z) => { const t = ((x - ax) * dx + (z - az) * dz) / L; if (t < -.02 || t > 1.02) return NONE; const k = clamp(t), ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez; return d > (w ? w(k) ** 2 : r * r) ? NONE : (f ? f(k) : y0 + (y1 - y0) * k) - d * crown; }); },
    ready() { deckMap = new Map(); for (const d of list) index(deckMap, d, d.x0, d.x1, d.z0, d.z1); },
  };
}

/** 腳下高度：泥地、甲板、倒木與橋。y 為目前高度：只踩得上比自己高半步以內的面；人在水裡時，岸邊與低甲板攀得上去 */
export function floorAt(x, z, y = 99) {
  let h = height(x, z); const near = at(deckMap, x, z); if (!near) return h;
  for (const d of near) { if (x < d.x0 || x > d.x1 || z < d.z0 || z > d.z1) continue; const t = d.top(x, z); if (t > h && (t <= y + .62 || (y < .5 && t <= 1.4))) h = t; } return h;
}
/** 這一點上方最低的橋面或甲板；沒有就回傳 99。船用它判斷過不過得去 */
export function overhead(x, z, y = 0) { let m = 99; const near = at(deckMap, x, z); if (near) for (const d of near) { if (x < d.x0 || x > d.x1 || z < d.z0 || z > d.z1) continue; const t = d.top(x, z); if (t > y && t < m) m = t; } return m; }

/** 碰撞：圓柱、可轉向的方塊、線段（欄杆）。top／base 為上下緣，腳底高過 top 或頭頂低於 base 就不擋 */
export function createBody(solids, gate, roofs = []) {
  let map = new Map(), tops = new Map(), fixed = 0;
  const bounds = s => { if (s.ax !== undefined) return [Math.min(s.ax, s.bx) - s.r, Math.max(s.ax, s.bx) + s.r, Math.min(s.az, s.bz) - s.r, Math.max(s.az, s.bz) + s.r]; const r = s.r ?? Math.hypot(s.hx, s.hz); return [s.x - r, s.x + r, s.z - r, s.z + r]; };
  const local = (s, x, z) => { const c = Math.cos(s.ry || 0), n = Math.sin(s.ry || 0), dx = x - s.x, dz = z - s.z; return [dx * c - dz * n, dx * n + dz * c, c, n]; };
  function push(p, r, s, head) {
    const y = p.y || 0; if (s.off || (s.top !== undefined && y > s.top - .12) || (s.base !== undefined && y + head < s.base)) return false;
    if (s.hx !== undefined) { const [lx, lz, c, n] = local(s, p.x, p.z), ox = s.hx + r - Math.abs(lx), oz = s.hz + r - Math.abs(lz); if (ox <= 0 || oz <= 0) return false; let qx = lx, qz = lz; if (ox < oz) qx += ox * Math.sign(lx || 1); else qz += oz * Math.sign(lz || 1); p.x = s.x + qx * c + qz * n; p.z = s.z - qx * n + qz * c; return true; }
    let cx = s.x, cz = s.z; if (s.ax !== undefined) { const dx = s.bx - s.ax, dz = s.bz - s.az, t = clamp(((p.x - s.ax) * dx + (p.z - s.az) * dz) / (dx * dx + dz * dz)); cx = s.ax + dx * t; cz = s.az + dz * t; }
    const dx = p.x - cx, dz = p.z - cz, m = s.r + r, d2 = dx * dx + dz * dz; if (d2 >= m * m || d2 < 1e-8) return false; const d = Math.sqrt(d2); p.x = cx + dx / d * m; p.z = cz + dz / d * m; return true;
  }
  return {
    /** 靜物擺完後呼叫一次；之後再加進 solids 的（鎮民、活動道具）會逐個檢查 */
    ready() { map = new Map(); fixed = solids.length; for (const s of solids) index(map, s, ...bounds(s)); tops = new Map(); for (const q of roofs) index(tops, q, ...bounds(q)); },
    /** head 為身高：船與划船的人比站著的人矮 */
    collide(p, r, head = 1.65) {
      if (p.z < -700) return maze.push(p, r);
      let hit = false; for (let i = Math.floor((p.x - r) / CELL); i <= Math.floor((p.x + r) / CELL); i++) for (let j = Math.floor((p.z - r) / CELL); j <= Math.floor((p.z + r) / CELL); j++) { const l = map.get(i * 4096 + j); if (l) for (const s of l) if (push(p, r, s, head)) hit = true; }
      for (let i = fixed; i < solids.length; i++) if (push(p, r, solids[i], head)) hit = true;
      const d = Math.hypot(p.x, p.z); if (d > WORLD_R) { p.x *= WORLD_R / d; p.z *= WORLD_R / d; hit = true; }
      const ax = p.x - ARENA.x, az = p.z - ARENA.z, ad = Math.hypot(ax, az), wall = ARENA.r - .5; // 巨根圍牆與鐵閘
      if (ad > wall - r && ad < wall + 6 + r && !(gate() && Math.abs(ax) < 5 - r && az > 0)) { const k = (ad < wall + 3 ? wall - r : wall + 6 + r) / (ad || 1); p.x = ARENA.x + ax * k; p.z = ARENA.z + az * k; hit = true; } return hit;
    },
    /** 鏡頭能不能站在這一點：只看房子、大樹、塔這類大塊的東西 */
    blocks,
    /** 從主角看出去，到第一個擋住視線的牆或屋頂為止，走了幾成 */
    sight(ax, ay, az, bx, by, bz) { const l = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(1, Math.ceil(l / .22)); for (let i = Math.min(n, 3); i <= n; i++) { const t = i / n; if (blocks(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t)) return Math.max(0, (i - 1.4) / n); } return 1; },
  };
  /** 屋面：只算那層厚度，站在屋簷下不算擋住。兩坡（預設）、單坡（slope）、圓錐（r）或自訂高度（f） */
  function covered(x, y, z) {
    const near = at(tops, x, z); if (near) for (const q of near) { let h; if (q.f) { h = q.f(x, z); if (h === undefined) continue; } else if (q.r) { const d = Math.hypot(x - q.x, z - q.z); if (d > q.r + .15) continue; h = q.y + q.rise * (1 - d / q.r); } else { const [lx, lz] = local(q, x, z); if (Math.abs(lx) > q.hx + .15 || Math.abs(lz) > q.hz + .15) continue; h = q.y + q.rise * (q.slope ? (lz + q.hz) / (2 * q.hz) : 1 - Math.abs(lz) / q.hz); } if (y < h + .4 && y > h - .5) return true; } return false;
  }
  function blocks(x, y, z) {
    if (z < -700) return y < 5.4 && maze.dist(x, z) > -.75;
    const near = at(map, x, z); if (near) for (const s of near) { if (s.off || s.base !== undefined || (s.top !== undefined && y > s.top + .2)) continue; if (s.hx !== undefined) { if (s.hx < .3 || s.hz < .3) continue; const [lx, lz] = local(s, x, z); if (Math.abs(lx) < s.hx + .25 && Math.abs(lz) < s.hz + .25) return true; } else if (s.r > .9 && y < 12 && Math.hypot(x - s.x, z - s.z) < s.r + .3) return true; }
    if (covered(x, y, z)) return true; const ad = Math.hypot(x - ARENA.x, z - ARENA.z); return ad > ARENA.r - 1 && ad < ARENA.r + 6 && y < 6 && !(Math.abs(x - ARENA.x) < 5 && z > ARENA.z);
  }
}
