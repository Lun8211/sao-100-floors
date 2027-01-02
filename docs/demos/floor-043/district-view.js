import { hidden, sift } from './screen.js';

export const veiled = (x, z, { a, side }, veil) => {
  if (!veil || veil.a !== a || (veil.side && veil.side !== side)) return false;
  const d = x * Math.sin(a) - z * Math.cos(a),
    house = 150 + 22.3 * Math.round((d - 150) / 22.3);
  return Math.abs(house - veil.r) <= 50;
};

// 每個區塊同時測試兩個視錐。倒影等同於把平面沿水面翻轉，遠離兩個視野的街區直接跳過。
function touches(sides, { min, max }, pad) {
  for (let p = 0; p < 24; p += 4) {
    const a = sides[p], b = sides[p+1], c = sides[p+2];
    if (a*(a > 0 ? max.x : min.x) + b*(b > 0 ? max.y : min.y) +
        c*(c > 0 ? max.z : min.z) + sides[p+3] < -pad) return false;
  }
  return true;
}
function within(sides, x, y, z, r) {
  for (let p = 0; p < 24; p += 4)
    if (sides[p]*x + sides[p+1]*y + sides[p+2]*z + sides[p+3] < -r) return false;
  return true;
}
function level(row, i, r, px) {
  const { levels, girth } = row;
  for (let j = 0; j < levels.length; j++)
    if ((levels[j].thin ? girth[i] : r) < px * levels[j].px) return j + 1;
  return 0;
}
// 跨材質建立街區包圍盒樹。樹葉指向原始批次，裁切不會改變透明物件或實例順序。
export function districtTree(rows) {
  const order = rows.map((_, i) => i), flags = new Uint8Array(rows.length);
  function branch(lo, hi) {
    const min = { x: Infinity, y: Infinity, z: Infinity };
    const max = { x: -Infinity, y: -Infinity, z: -Infinity };
    let mirror = false;
    for (let i = lo; i < hi; i++) {
      const row = rows[order[i]], box = row.hull;
      min.x = Math.min(min.x, box.min.x);
      min.y = Math.min(min.y, box.min.y);
      min.z = Math.min(min.z, box.min.z);
      max.x = Math.max(max.x, box.max.x);
      max.y = Math.max(max.y, box.max.y);
      max.z = Math.max(max.z, box.max.z);
      mirror ||= row.mirror;
    }
    const node = { min, max, mirror, lo, hi };
    if (hi-lo <= 10) return node;
    const axis = max.x-min.x > max.z-min.z ? 'x' : 'z';
    const mid = (max[axis]+min[axis])/2;
    let split = lo;
    for (let i = lo; i < hi; i++) {
      const box = rows[order[i]].hull;
      if ((box.min[axis]+box.max[axis])/2 < mid) {
        const t = order[split];
        order[split++] = order[i];
        order[i] = t;
      }
    }
    // 跨整條街的長物件可能使中心集中在同一側，限制最差樹深。
    if (Math.min(split-lo, hi-split) < (hi-lo)/8) split = (lo+hi) >>> 1;
    node.left = branch(lo, split);
    node.right = branch(split, hi);
    return node;
  }
  const root = branch(0, order.length), scratch = [];
  return ({ sides, step, reflect, mirrorY, walls, from }, echo) => {
    flags.fill(0);
    function visit(node, main, water) {
      main = main && touches(sides, node, step) && !(walls.length && sift(walls, node, from, scratch));
      water = water && node.mirror && node.max.y >= mirrorY && touches(echo, node, step);
      if (!main && !water) return;
      if (node.left) {
        visit(node.left, main, water);
        visit(node.right, main, water);
      } else {
        const bits = (main ? 1 : 0) | (water ? 2 : 0);
        for (let j = node.lo; j < node.hi; j++) flags[order[j]] = bits;
      }
    }
    if (order.length) visit(root, true, reflect);
    return flags;
  };
}
// 只讀幾何索引，與 Three 場景、相機和 GPU 緩衝區分離。同步與背景路徑共用相同判定。
export function* select(rows, job, emit, tree) {
  const { sides, from, walls, veil, step, mirrorY, reflect, pixel, reflectedPixel, smallest, wide, axis } = job;
  const [ox, oy, oz] = from, my = 2 * mirrorY - oy;
  const echo = sides.slice(), whole = [], partly = [];
  for (let p = 0; p < 24; p += 4) {
    echo[p+3] += 2 * mirrorY * sides[p+1];
    echo[p+1] *= -1;
  }
  // 圓台的視錐測試改用點積，保留邊緣與位移餘量。
  const visible = tree?.(job, echo);
  const co = Math.cos(wide), si = Math.sin(wide);
  for (let t = 0; t < rows.length; t++) {
    if (t && t % 32 === 0) yield;
    const mask = visible ? visible[t] : 3;
    if (!mask) continue;
    const row = rows[t], { hull, cells, spheres: s, order, absent, near, far, facade } = row;
    const direct = (mask & 1) && touches(sides, hull, step);
    const mirrored = (mask & 2) && reflect && row.mirror && hull.max.y >= mirrorY && touches(echo, hull, step);
    if (!direct && !mirrored) continue;
    const blocked = !direct || (walls.length && sift(walls, hull, from, whole));
    if (blocked && !mirrored) continue;
    for (let a = 0; a < cells.length; a++) {
      const cell = cells[a], single = cells.length === 1;
      const main = !blocked && (single || touches(sides, cell.box, step)) &&
        (single || !whole.length || !sift(whole, cell.box, from, partly));
      const water = mirrored && (single || (cell.box.max.y >= mirrorY && touches(echo, cell.box, step)));
      if (!main && !water) continue;
      const screens = single || !whole.length ? whole : partly;
      for (let j = cell.from; j < cell.to; j++) {
        const i = order[j], k = i * 4;
        if (absent?.[i]) continue;
        const x = s[k], y = s[k+1], z = s[k+2], r = s[k+3];
        const dx = x-ox, dz = z-oz, flat = dx*dx + dz*dz;
        const off = Math.sqrt(flat + (y-oy)*(y-oy)), d = off-r-step;
        if (off > near || off <= far || r < d*smallest) continue;
        const radius = r+step;
        const draw = main && within(sides, x, y, z, radius);
        let seen = false;
        if (water && y+r >= mirrorY && within(echo, x, y, z, radius)) {
          const dy = y-my, gap2 = flat + dy*dy;
          // wide + asin(radius/gap) >= pi 時整球通過。
          seen = gap2 <= radius*radius || (co < 0 && gap2*si*si <= radius*radius) ||
            dx*axis[0]+dy*axis[1]+dz*axis[2] >= co*Math.sqrt(gap2-radius*radius)-si*radius;
        }
        if (!(draw || seen) || (facade && veiled(x, z, facade, veil))) continue;
        if (seen) emit(t, i, ~level(row, i, r, d*reflectedPixel));
        if (draw && !(screens.length && hidden(screens, x, y, z, r, off))) {
          // 六度轉向的法線差小於 0.105，另留抖動餘量。負編號只用於標記常駐區。
          const fixed = row.fixed && job.inner && within(job.inner, x, y, z, r-step-0.11*off);
          emit(t, fixed ? ~i : i, level(row, i, r, d*pixel));
        }
      }
    }
  }
}
