// 會動的機關轉到人站的地方時，由近到遠找一個站得住的位置；本來就站得住回傳 null
export function nearestFree(x, y, ok, reach = 3) {
  if (ok(x, y)) return null;
  for (let r = 0.1; r <= reach; r += 0.1) for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12, nx = x + Math.cos(a) * r, ny = y + Math.sin(a) * r;
    if (ok(nx, ny)) return { x: nx, y: ny };
  }
  return null;
}

// 平面碰撞：旋轉矩形（建築 COL_* 盒）與圓（樹幹、柱、Boss），以 4 公尺格雜湊查詢。不依賴 three.js，供測試直接使用。
// 座標為樓層平面 (x 東, y 北)。

const CELL = 4;

export class Collider {
  constructor() { this.grid = new Map(); this.count = 0; this.over = null; } // over：身體以上、只擋鏡頭的外挑岩面
  _insert(shape, x0, y0, x1, y1) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
      const k = i * 4096 + j;
      if (!this.grid.has(k)) this.grid.set(k, []);
      this.grid.get(k).push(shape);
    }
    this.count++;
  }
  // 中心 (cx,cy)、半寬 hx（沿局部 x）、半深 hy（沿局部 y）、rot：局部 x 軸自東逆時針轉角
  addBox(cx, cy, hx, hy, rot = 0, tag = '') {
    const c = Math.cos(rot), s = Math.sin(rot), ex = Math.abs(c) * hx + Math.abs(s) * hy, ey = Math.abs(s) * hx + Math.abs(c) * hy;
    const o = { t: 0, cx, cy, hx, hy, c, s, tag };
    this._insert(o, cx - ex, cy - ey, cx + ex, cy + ey);
    return o;
  }
  addCircle(x, y, r, tag = '') { const o = { t: 1, x, y, r, tag }; this._insert(o, x - r, y - r, x + r, y + r); return o; }
  // 半徑 pr 的玩家圓是否與任何形狀重疊；tags 只看這些標記的形狀
  hit(x, y, pr = 0.4, tags = null) {
    // 玩家圓碰到的每一格都要看：形狀只登記在自己佔到的格子，隔著格線的牆不在中心那一格
    for (let i = Math.floor((x - pr) / CELL), i1 = Math.floor((x + pr) / CELL), j0 = Math.floor((y - pr) / CELL), j1 = Math.floor((y + pr) / CELL); i <= i1; i++) for (let j = j0; j <= j1; j++) for (const o of this.grid.get(i * 4096 + j) || []) {
      if (o.off || (tags && !tags.has(o.tag))) continue;
      if (o.t === 1) { if (Math.hypot(x - o.x, y - o.y) < o.r + pr) return o; continue; }
      const dx = x - o.cx, dy = y - o.cy, lx = dx * o.c + dy * o.s, ly = -dx * o.s + dy * o.c;
      const qx = Math.max(0, Math.abs(lx) - o.hx), qy = Math.max(0, Math.abs(ly) - o.hy);
      if (qx * qx + qy * qy < pr * pr) return o;
    }
    return null;
  }
  blocked(x, y, pr = 0.4) { return this.hit(x, y, pr) !== null; }
}
