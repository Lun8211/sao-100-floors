// 全層地圖與小地圖共用的底圖：畫成一張水彩風的手繪地圖。所有位置都來自 data.js 的樓層座標與 map-world.js 的實際地物。
import { FLOOR, NODES, LAKE, ROUTE, heightAt, inDisc, signedDist, caveDist, lanternSpots, rng } from './data.js';
import { treeLevel } from './map-world.js';

const C = FLOOR.center, R = FLOOR.radius, STEP = 15, N = Math.ceil(2 * R / STEP) + 1; // 地勢每 15 公尺取一點
const node = (id) => NODES.find((n) => n.id === id);
const INK = { sky: '#14313c', sky2: '#0d222b', land: [214, 216, 170], rock: [176, 174, 164], line: '#5b5138', road: '#f8ecc6', deep: '#2f8794', shore: '#bfe3d6', foam: '#eefaf0', roof: '#a5553b', roofLit: '#c67a55', stone: '#e6dcc0', wall: '#5e5546', cave: '#cfc7b4', water: '#57b3bb' };
// 各區的底色，向最近的節點靠攏
const TINT = { nidrat: [226, 214, 168], shroud: [176, 196, 170], bounty: [212, 214, 146], maze: [178, 194, 138], lake: [196, 214, 178], passage: [206, 206, 178], grotto: [190, 190, 178], sluice: [190, 190, 178], hall: [190, 190, 178] };

let land = null;
/** 地勢與分區底色：一張很小的圖，畫的時候放大。只算一次 */
function landSheet() {
  if (land) return land;
  const h = new Float32Array(N * N), c = document.createElement('canvas'); c.width = c.height = N;
  const at = (i, j) => [C.x - R + i * STEP, C.y + R - j * STEP], g = c.getContext('2d'), px = g.createImageData(N, N), r = rng(24);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const [x, y] = at(i, j); h[j * N + i] = inDisc(x, y, -40) ? heightAt(x, y) : 0; }
  const H = (i, j) => h[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const [x, y] = at(i, j), sum = [0, 0, 0]; let all = 0;
    for (const n of NODES) { const w = 1 / (900 + (x - n.x) ** 2 + (y - n.y) ** 2) ** 1.6; all += w; TINT[n.id].forEach((v, k) => { sum[k] += v * w; }); }
    const high = Math.max(0, Math.min(1, (H(i, j) - 9) / 14)), slope = ((H(i + 1, j) - H(i - 1, j)) + (H(i, j + 1) - H(i, j - 1))) / (4 * STEP); // 光從西北來
    const lit = Math.max(-0.4, Math.min(0.24, slope * 0.85)) + (r() - 0.5) * 0.045;
    for (let k = 0; k < 3; k++) { const v = sum[k] / all, b = v * 0.72 + INK.land[k] * 0.28; px.data[(j * N + i) * 4 + k] = (b + (INK.rock[k] - b) * high) * (1 + lit); }
    px.data[(j * N + i) * 4 + 3] = 255;
  }
  g.putImageData(px, 0, 0);
  // 山頭：岩山上比四周都高的點，畫成一座小山
  const peaks = [];
  for (let j = 3; j < N - 3; j++) for (let i = 3; i < N - 3; i++) {
    const v = H(i, j), [x, y] = at(i, j); if (v < 30 || !inDisc(x, y, 30) || caveDist(x, y) < 42) continue;
    let top = true; for (let q = -3; q <= 3 && top; q++) for (let p = -3; p <= 3; p++) if ((p || q) && H(i + p, j + q) > v) { top = false; break; }
    if (top) peaks.push({ x, y, h: v });
  }
  return land = { image: c, peaks };
}

const ripples = (() => { // 湖面的小水紋與岸邊燈花的位置
  const r = rng(77), out = [];
  for (let i = 0; i < 900 && out.length < 90; i++) { const x = -150 + r() * 820, y = -120 + r() * 1300; if (signedDist(x, y, LAKE) < -22 && out.every((o) => Math.hypot(o.x - x, o.y - y) > 46)) out.push({ x, y, w: 10 + r() * 14 }); }
  return out;
})();
let lamps = null;

const stamps = new Map();
/** 一種樹的圖章；size 是高度（像素） */
function stamp(kind, size, ratio) {
  const key = `${kind}${size}@${ratio}`; if (stamps.has(key)) return stamps.get(key);
  const c = document.createElement('canvas'), pad = 3; c.width = c.height = Math.ceil((size + pad * 2) * ratio);
  const g = c.getContext('2d'), s = size, m = s / 2; g.scale(ratio, ratio); g.translate(pad + m, pad); g.lineJoin = 'round'; g.lineWidth = Math.max(0.8, s * 0.055);
  const [dark, mid, light] = { tree_pine: ['#2c5546', '#477a5d', '#6b9c74'], tree_oak: ['#4a6a34', '#7d9f4c', '#a9c069'], tree_twist: ['#3e5636', '#66824a', '#93a45c'] }[kind];
  g.fillStyle = 'rgba(40,50,30,.22)'; g.beginPath(); g.ellipse(s * 0.08, s * 0.93, s * 0.3, s * 0.08, 0, 0, 7); g.fill();
  g.strokeStyle = g.fillStyle = '#5a4630'; g.fillRect(-s * 0.045, s * 0.7, s * 0.09, s * 0.24);
  const shape = (path, fill) => { g.beginPath(); path(); g.closePath(); g.fillStyle = fill; g.fill(); };
  if (kind === 'tree_pine') {
    const body = () => { g.moveTo(0, 0); g.lineTo(m * 0.42, s * 0.34); g.lineTo(m * 0.24, s * 0.34); g.lineTo(m * 0.6, s * 0.78); g.lineTo(-m * 0.6, s * 0.78); g.lineTo(-m * 0.24, s * 0.34); g.lineTo(-m * 0.42, s * 0.34); };
    shape(body, mid); g.strokeStyle = dark; g.stroke(); shape(() => { g.moveTo(-s * 0.02, s * 0.08); g.lineTo(-m * 0.34, s * 0.31); g.lineTo(-m * 0.12, s * 0.31); g.lineTo(-m * 0.44, s * 0.72); g.lineTo(-m * 0.1, s * 0.72); }, light);
  } else {
    const puffs = kind === 'tree_oak' ? [[0, 0.3, 0.28], [-0.22, 0.5, 0.23], [0.22, 0.5, 0.23], [0, 0.55, 0.26]] : [[-0.2, 0.32, 0.22], [0.2, 0.24, 0.2], [0.02, 0.44, 0.24], [0.28, 0.5, 0.16], [-0.3, 0.55, 0.14]];
    if (kind === 'tree_twist') { g.lineWidth = s * 0.08; g.strokeStyle = '#5a4630'; g.beginPath(); g.moveTo(0, s * 0.92); g.bezierCurveTo(-s * 0.2, s * 0.75, s * 0.22, s * 0.66, 0, s * 0.42); g.stroke(); g.lineWidth = Math.max(0.8, s * 0.055); }
    const all = (grow, fill) => { g.beginPath(); for (const [x, y, q] of puffs) { g.moveTo((x + q + grow) * s, y * s); g.arc(x * s, y * s, (q + grow) * s, 0, 7); } g.fillStyle = fill; g.fill(); };
    all(0.03, dark); all(-0.015, mid); g.beginPath(); for (const [x, y, q] of puffs.slice(0, 3)) { g.moveTo((x - 0.05 + q * 0.55) * s, (y - 0.05) * s); g.arc((x - 0.05) * s, (y - 0.05) * s, q * 0.55 * s, 0, 7); } g.fillStyle = light; g.fill();
  }
  stamps.set(key, c); return c;
}

/** ctx 的單位是 CSS 像素；view 與 size 同 floor-map/view.js；world 是 mapWorld() 的結果（還沒載完時沒有） */
export function paintSheet(ctx, view, size, world = null) {
  const k = size.width / view.span, X = (x) => size.width / 2 + (x - view.x) * k, Y = (y) => size.height / 2 - (y - view.y) * k;
  const ratio = Math.max(1, ctx.getTransform().a), { peaks, image } = landSheet();
  const trace = (pts, close = true) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y)))); if (close) ctx.closePath(); };
  const seen = (x, y, m) => X(x) > -m && X(x) < size.width + m && Y(y) > -m && Y(y) < size.height + m;
  const disc = (n, r, fill, line, width = 1.5) => { ctx.beginPath(); ctx.arc(X(n.x), Y(n.y), r * k, 0, 7); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (line) { ctx.lineWidth = width; ctx.strokeStyle = line; ctx.stroke(); } };
  ctx.lineJoin = ctx.lineCap = 'round';

  // 浮空的樓層：外面是天空，邊上一圈石緣
  ctx.fillStyle = INK.sky2; ctx.fillRect(0, 0, size.width, size.height);
  disc(C, R + 46, INK.sky); disc(C, R + 9, '#80745a'); disc(C, R + 5, '#d9cba0');
  ctx.save(); ctx.beginPath(); ctx.arc(X(C.x), Y(C.y), R * k, 0, 7); ctx.clip();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, X(C.x - R - STEP / 2), Y(C.y + R + STEP / 2), N * STEP * k, N * STEP * k);

  // 湖：岸邊淺、中央深，一圈一圈的水彩
  trace(LAKE); ctx.lineWidth = Math.max(3, 9 * k); ctx.strokeStyle = 'rgba(238,226,176,.85)'; ctx.stroke();
  ctx.save(); trace(LAKE); ctx.fillStyle = INK.deep; ctx.fill(); ctx.clip();
  for (const [w, a] of [[250, 0.07], [200, 0.08], [155, 0.09], [115, 0.11], [80, 0.14], [50, 0.2], [26, 0.3], [10, 0.55]]) { trace(LAKE); ctx.lineWidth = w * k; ctx.globalAlpha = a; ctx.strokeStyle = INK.shore; ctx.stroke(); }
  ctx.globalAlpha = 0.55; ctx.strokeStyle = INK.foam; ctx.lineWidth = Math.max(1, Math.min(2, 1.1 * k));
  for (const [i, w] of ripples.entries()) { if ((k < 0.35 && i % 3) || !seen(w.x, w.y, 40)) continue; const L = Math.max(7, w.w * k * 0.7), x = X(w.x), y = Y(w.y); ctx.beginPath(); ctx.moveTo(x - L, y); ctx.quadraticCurveTo(x - L / 2, y - L * 0.28, x, y); ctx.quadraticCurveTo(x + L / 2, y + L * 0.28, x + L, y); ctx.stroke(); }
  ctx.restore(); ctx.globalAlpha = 1;
  trace(LAKE); ctx.lineWidth = Math.max(1.2, Math.min(2.5, 1.2 * k)); ctx.strokeStyle = '#2a626c'; ctx.stroke();

  // 岩山的山頭：亮面朝西北、暗面朝東南，加幾道岩紋
  for (const p of peaks) {
    if (!seen(p.x, p.y, 90 * k + 30)) continue;
    const w = Math.max(19, (30 + p.h * 0.5) * k) * (0.78 + 0.5 * Math.abs(Math.sin(p.x * 0.37 + p.y * 0.21))), h = w * 0.92, x = X(p.x), y = Y(p.y) + h * 0.45, face = (pts, fill) => { ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(x + a * w, y - b * h) : ctx.moveTo(x + a * w, y - b * h))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
    const rim = [[-0.62, 0], [-0.36, 0.42], [-0.2, 0.55], [-0.02, 1], [0.14, 0.72], [0.3, 0.58], [0.42, 0.3], [0.66, 0]], fold = [[-0.02, 1], [0.05, 0.62], [-0.04, 0.4], [0.08, 0.16], [0, 0]];
    face([...rim], '#cbc6b6'); face([...rim.slice(3), ...fold.slice().reverse().slice(0, 4)], '#8d887d'); face([[-0.02, 1], [-0.13, 0.74], [-0.04, 0.78], [0.05, 0.62], [0.09, 0.8]], '#f0eee4');
    ctx.beginPath(); rim.forEach(([a, b], i) => (i ? ctx.lineTo(x + a * w, y - b * h) : ctx.moveTo(x + a * w, y - b * h))); ctx.moveTo(x - 0.28 * w, y - 0.3 * h); ctx.lineTo(x - 0.2 * w, y - 0.08 * h); ctx.lineWidth = Math.max(0.9, Math.min(2, 0.9 * k)); ctx.strokeStyle = '#5d574c'; ctx.stroke();
  }

  // 石窟：岩山裡切出來的谷道、機關房與圓形石廳
  const cave = ['grotto', 'sluice', 'hall'].map(node);
  for (const [w, c] of [[25, INK.wall], [19, INK.cave]]) { trace(cave, false); ctx.lineWidth = Math.max(w > 20 ? 6 : 3.5, w * k); ctx.strokeStyle = c; ctx.stroke(); }
  disc(cave[1], 22, INK.wall); disc(cave[1], 20, INK.cave); disc(cave[2], 38, INK.wall); disc(cave[2], 35.4, INK.cave); disc(cave[2], 14, INK.water, '#3d8b95');
  // 流水迴廊：兩側的水槽跟著橋走
  const span = world?.bridges?.length ? [world.bridges[0], world.bridges.at(-1)] : null;
  // 土路：深色邊、淺色面
  for (const [add, c] of [[3, '#7d6b45'], [0, INK.road]]) { trace(ROUTE.filter((p) => p.y < 1262), false); ctx.lineWidth = Math.max(3, 5.5 * k) + add; ctx.strokeStyle = c; ctx.stroke(); }
  if (span) { ctx.lineCap = 'butt'; for (const [w, c] of [[13.4, INK.wall], [12, INK.water], [5.8, INK.wall], [5, INK.stone]]) { trace(span, false); ctx.lineWidth = Math.max(w * k, w > 10 ? w * 0.75 : w * 0.5); ctx.strokeStyle = c; ctx.stroke(); } ctx.lineCap = 'round'; }
  // 轉移門廣場
  const plaza = node('nidrat'); disc(plaza, 25.5, '#8d7b57'); disc(plaza, 23.9, INK.stone); if (k > 0.5) { disc(plaza, 16, '#ede4ca', 'rgba(120,104,72,.45)', 1); disc(plaza, 9.5, '#f5eedb', 'rgba(120,104,72,.45)', 1); }

  if (world) {
    const shapes = (list, fill, line, w = 1) => { ctx.beginPath(); for (const pts of list) { if (!seen(pts[0].x, pts[0].y, 60)) continue; pts.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y)))); ctx.closePath(); } ctx.fillStyle = fill; ctx.fill(); if (line) { ctx.lineWidth = w; ctx.strokeStyle = line; ctx.stroke(); } };
    if (k > 0.45) {
      shapes(world.water, INK.water, '#3d8b95'); shapes(world.ruins, '#b9b09a', INK.wall, 0.8); shapes(world.walls, INK.wall);
      ctx.fillStyle = INK.wall; for (const p of world.pillars) { ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), Math.max(1.5, p.r * k), 0, 7); ctx.fill(); }
    }
    // 屋頂：沿長邊一條屋脊，朝西北的一面較亮
    for (const { kind, pts } of world.roofs) {
      if (!seen(pts[0].x, pts[0].y, 60)) continue;
      const long = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) >= Math.hypot(pts[2].x - pts[1].x, pts[2].y - pts[1].y), q = long ? pts : [pts[1], pts[2], pts[3], pts[0]], mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      const ridge = [mid(q[0], q[3]), mid(q[1], q[2])], [col, lit] = kind === 'inn' ? ['#4d6f91', '#7598b4'] : kind === 'shop' ? ['#9a6a32', '#c99a55'] : [INK.roof, INK.roofLit];
      const a = [q[0], q[1], ridge[1], ridge[0]], b = [ridge[0], ridge[1], q[2], q[3]], nw = (p) => p.reduce((s, o) => s + o.y - o.x, 0);
      shapes([q], 'rgba(50,40,24,.35)', 'rgba(50,40,24,.35)', Math.max(1, 1.6 * k)); shapes([a], nw(a) > nw(b) ? lit : col); shapes([b], nw(a) > nw(b) ? col : lit);
      trace(q); ctx.lineWidth = 1.2; ctx.strokeStyle = '#5a2f22'; ctx.stroke(); if (k > 0.8) { trace(ridge, false); ctx.stroke(); }
    }
    // 湖畔的燈花
    if (k > 0.3) { lamps ??= lanternSpots(900); ctx.fillStyle = 'rgba(255,214,128,.95)'; ctx.beginPath(); lamps.forEach((l, i) => { if ((k < 1 && i % (k < 0.6 ? 6 : 3)) || !seen(l.x, l.y, 5)) return; const r = Math.max(1.1, Math.min(2.4, 0.6 * k)); ctx.moveTo(X(l.x) + r, Y(l.y)); ctx.arc(X(l.x), Y(l.y), r, 0, 7); }); ctx.fill(); }
    // 樹：遠看時抽稀成較大的圖章，近看時一棵一棵照實際位置
    const tall = Math.max(13, Math.min(56, 9 + 7.5 * k)), level = treeLevel(tall * 0.9 / k), clear = tall * 0.42 + 3, sizes = [0.86, 1, 1.16].map((s) => Math.round(tall * s));
    for (const t of world.trees) { if (t.level > level || t.road * k < clear) continue; const x = X(t.x), y = Y(t.y); if (x < -tall || y < -tall || x > size.width + tall || y > size.height + tall * 1.5) continue; const s = sizes[t.s < 0.98 ? 0 : t.s < 1.2 ? 1 : 2]; ctx.drawImage(stamp(t.kind, s, ratio), x - s / 2 - 3, y - s * 0.92 - 3, s + 6, s + 6); }
  }
  ctx.restore();
  disc(C, R, null, 'rgba(70,58,36,.8)', Math.max(1.5, 2 * k));
}
