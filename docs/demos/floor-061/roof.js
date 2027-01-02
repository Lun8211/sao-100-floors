// 第 61 层：主岛每一栋房子的屋顶（2026-12-24 第十一批）
// 以前全城一千六百多栋只有两种屋顶（陡两坡、陡四坡）、一种石板。现在一栋一个样，像迪南、圣马洛、罗滕堡那种老城：
//   形状：平行街道的两坡、山墙朝街（阶梯 / 石压顶 / 木风板）、四坡、半四坡、孟莎双折、一高一低、正面冒出小山墙、钟形檐、平顶石栏杆，街角再加小圆塔
//   瓦：蓝灰石板、暖灰石片、陶土平瓦、长青苔的旧红瓦、木瓦，小塔有铜绿；每种瓦自己的大小、排法、厚薄、破的补的都在着色器里画
// 怎么省：全部屋顶、山墙、老虎窗、烟囱是一个 BatchedMesh＝一次绘制，照 45 米一格切块，镜头外的不画。分四层，每个像素照离镜头几米淡进淡出：
//   0 主体（一直画，几十个三角面一栋）、1 老虎窗、阶梯山墙、陶管…（340 米内）、2 脊瓦、檐沟、窗框…（60 米内，走近才现做）、3 檐口一片片有厚度的瓦（28 米内）
// planRoofs 只决定「这栋长什么样」（别的程式问屋顶多高、哪面墙有屋檐都问它）；buildRoofs 才真的盖。
import * as THREE from 'three';
import { NZ_U, NZ_GLSL } from './noise.js';
import { lite } from './lite.js';
import { GABLE_WOOD } from './wall.js';   // 木架的六种颜色（跟外墙同一组）
import { rng, WG, UG, AV_LEN } from './layout.js';
import { PART_COV_GLSL } from './parts.js';
import { clumpSort } from './clumpgeo.js';   // 三角面分成一小堆一小堆，画之前挑（clump.js，2026-12-28）

export const ROOF_DIST = [[1e7, 1e8], [300, 340], [50, 60], [23, 28]];   // 每一层：完全显出来的距离, 完全看不到的距离
// 料的编号（着色器照它画）
const S = { slate: 0, slab: 1, clay: 2, red: 3, shingle: 4, copper: 5, lead: 6, stone: 7, timber: 8, hung: 9, trim: 10, wood: 11, win: 12, cstone: 13, brick: 14, pot: 15, iron: 16, plaster: 17, deck: 18, rail: 19 };
// 边的编号：每个面最多记四条边，离边多远存在顶点里 → 脊瓦、铅皮、压边都不用另外加面
const E = { none: 0, ridge: 1, hip: 2, vstone: 3, vwood: 4, valley: 5, flash: 6, eave: 7, gable: 8, soot: 9, fold: 10 };
const TILES = ['slate', 'slab', 'clay', 'red', 'shingle'];
// 每种瓦的颜色：都压得偏灰，远看才是一片和谐的马赛克（陶瓦不能太橘、青苔不能太绿）
const TONES = {
  slate: ['#5B6675', '#525D6C', '#474F5B', '#677382', '#7A8491', '#686C71', '#5C6664', '#5F5C69'],
  slab: ['#7C7467', '#8A8172', '#6E695F', '#948B7B', '#7B7770'],
  clay: ['#94654F', '#875A49', '#9E735A', '#8E6455', '#A67F65', '#7E5A4C'],
  red: ['#83584C', '#785047', '#8C6354', '#7C5E54'],
  shingle: ['#7D756A', '#8B8378', '#6B6259', '#94897A', '#75706A'],
  copper: ['#5F8E7F', '#6B978A', '#577F76'],
};
// 街区的性格：每种瓦占几成（主街、湖边、半山坡、中间）
const TILE_W = { avenue: [0.66, 0.1, 0.13, 0.05, 0.06], lake: [0.24, 0.1, 0.36, 0.22, 0.08], mid: [0.46, 0.13, 0.19, 0.11, 0.11], high: [0.36, 0.23, 0.09, 0.07, 0.25] };
const SHAPES = ['gable', 'front', 'hip', 'half', 'mansard', 'duo', 'cross', 'bell', 'flat'];
const SHAPE_W = { avenue: [0.7, 1.25, 0.5, 0.5, 1.8, 0.8, 1.35, 0.5, 0], lake: [0.9, 1.1, 0.5, 1.3, 0.45, 1.0, 0.9, 1.1, 0.34], mid: [0.85, 1.15, 0.65, 0.85, 0.85, 1.0, 1.05, 0.75, 0.22], high: [1.0, 0.9, 0.7, 1.4, 0.45, 1.25, 0.8, 0.8, 0.22] };
const PITCH = { slate: [1.15, 1.6], slab: [0.9, 1.15], clay: [1.05, 1.45], red: [0.78, 1.02], shingle: [1.15, 1.6] };   // 坡度 tan

// ---- 剖面：P＝[[从檐口往里几米, 多高], …]，两坡、双折、钟形檐都用同一套 ----
const yAt = (P, s) => { if (s <= 0) return 0; for (let k = 1; k < P.length; k++) if (s <= P[k][0]) { const a = P[k - 1], b = P[k]; return a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0]); } return P[P.length - 1][1]; };
const sAt = (P, y) => { if (y <= 0) return 0; for (let k = 1; k < P.length; k++) if (y <= P[k][1]) { const a = P[k - 1], b = P[k]; return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]); } return P[P.length - 1][0]; };
const inset = (e, s) => (e.t === 'h' ? s * e.r : e.t === 'j' ? Math.max(0, s - e.sc) * e.r : 0);   // 这一头在高处缩进来多少
// 一块屋顶（本地：x 沿屋脊、z 往两边）在 (x, z) 有多高；不在它上面回 -1
function prismY(p, lx, lz) {
  const x = p.rot ? -(lz - p.oz) : lx - p.ox, z = p.rot ? lx - p.ox : lz - p.oz, sz = p.Lz / 2 - Math.abs(z); if (sz < 0) return -1;
  let s = sz; for (const [e, d] of [[p.eL, x + p.Lx / 2], [p.eR, p.Lx / 2 - x]]) { if (d < 0) return -1; if (e.t === 'h') s = Math.min(s, d / e.r); else if (e.t === 'j') s = Math.min(s, e.sc + d / e.r); }
  return yAt(p.P, s) * (1 - p.sag * (1 - (2 * x / p.Lx) ** 2));
}

// ---------- 决定每一栋长什么样 ----------
// houses＝全部房子、isMsm(h)＝是不是这一套要盖的；asuna＝亚丝娜家（窗口看出去那边不能比以前高）；回 { of(i), H(h), side(i, wi), … }
export function planRoofs({ houses, isMsm, asuna, wallType }) {
  const plans = new Array(houses.length), byH = new Map(), grid = new Map(), G = 16;
  const AX = (UG.x - WG.x) / AV_LEN, AZ = (UG.z - WG.z) / AV_LEN, NX = -AZ, NZ = AX;
  houses.forEach((h, i) => {
    if (!isMsm(h)) return;
    const R = rng(770001 + i * 7), rr = (a, b) => a + (b - a) * R(), pick = (L) => L[Math.floor(R() * L.length)];
    const old = Math.min(7.5, 0.64 * (h.d + 0.6)), av = h.kind === 'avenue', zone = av ? 'avenue' : h.base < 11.5 ? 'lake' : h.base > 38 ? 'high' : 'mid';
    let low = false; if (asuna && asuna.win) { const vx = h.x - asuna.x, vz = h.z - asuna.z, d = Math.hypot(vx, vz); low = d < 170 && (vx * asuna.win.x + vz * asuna.win.z) / Math.max(d, 1) > 0.45; }
    const cap = old + (av ? 0.45 : low ? 0.1 : 1.1), w = h.w, d = h.d, near = [];
    const gx = Math.floor(h.x / G), gz = Math.floor(h.z / G); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const k of grid.get((gx + a) * 4096 + gz + b) || []) if (Math.hypot(houses[k].x - h.x, houses[k].z - h.z) < 15) near.push(k);
    // 挑形状和瓦：一起抽；隔壁已经是同形状又同颜色的几乎不抽
    const W = [], TW = TILE_W[zone], SW = SHAPE_W[zone]; let sum = 0;
    SHAPES.forEach((sh, a) => TILES.forEach((t, b) => {
      let v = SW[a] * TW[b];
      if (sh === 'front' && w > 9.6) v *= w > 11 ? 0.45 : 0.15; if (sh === 'mansard' && (Math.min(w, d) < 6 || h.floors < 2)) v = 0; if ((sh === 'duo' || sh === 'cross') && w < 6.6) v *= 0.12; if (sh === 'flat' && (Math.min(w, d) < 5.6 || b !== 0)) v = 0; if (sh === 'bell' && Math.min(w, d) < 4.8) v = 0;
      if (sh === 'mansard') v *= [1.6, 0.2, 0.5, 0, 0.2][b]; if (sh === 'front') v *= [0.9, 1, 1.35, 1.2, 1][b]; if (t === 'red' && (sh === 'bell' || sh === 'hip')) v *= 0.4;
      for (const k of near) { const q = plans[k]; if (q.shape === sh) v *= q.tile === t ? 0.04 : 0.45; else if (q.tile === t) v *= b === 0 ? 0.85 : 0.6; }
      W.push([v, sh, t]); sum += v;
    }));
    let r = R() * sum, sel = W[0]; for (const q of W) { if (q[0] > 0) sel = q; if (r < q[0]) break; r -= q[0]; }
    const shape = sel[1], tile = sel[2];
    let tone = pick(TONES[tile]); for (let k = 0; k < 2 && near.some((q) => plans[q].tone === tone); k++) tone = pick(TONES[tile]);
    const p = { i, h, shape, tile, tone, zone, seed: Math.floor(R() * 255), jit: rr(-0.035, 0.035), prisms: [], cross: [], dorm: [], chim: [], fin: [], sky: [], sides: ['e', 'e', 'g', 'g'], old, cap, H: 0 };
    const rustic = tile === 'slab' || tile === 'shingle' || (tile === 'red' && R() < 0.5), ov = p.ov = rustic && shape !== 'mansard' ? rr(0.44, 0.56) : 0.32; p.gut = !rustic;
    const pt = rr(...PITCH[tile]), age = tile === 'slab' || tile === 'red' ? 1 : tile === 'shingle' ? 0.7 : 0.4, sag = R() < age * 0.6 ? rr(0.014, 0.038) : 0;
    p.fin0 = shape === 'flat' ? 'cope' : wallType(i) === 2 ? (R(), 'board') : (() => { const q = R(); return tile === 'shingle' ? 'board' : av ? (q < 0.4 ? 'step' : q < 0.8 ? 'cope' : 'board') : tile === 'clay' || tile === 'red' ? (q < 0.3 ? 'step' : q < 0.5 ? 'cope' : 'board') : q < 0.22 ? 'step' : q < 0.58 ? 'cope' : 'board'; })();
    const og = p.fin0 === 'board' ? 0.3 : 0.03, g = { t: 'g' }, half = (L) => L / 2;
    const HH = (span, k = 1) => Math.max(1.7, Math.min(cap, (span / 2) * pt * k));
    const mk = (o) => { const q = { rot: 0, ox: 0, oz: 0, eL: g, eR: g, sag, og, wall: [1, 1], ...o }; q.H = q.P[q.P.length - 1][1]; p.prisms.push(q); return q; };
    const Lx = w + 2 * og, Lz = d + 2 * ov, straight = (L, H) => [[0, 0], [L / 2, H]];
    const hipR = (LX, LZ, a, b) => Math.min(rr(a, b), Math.max(0.2, (LX / 2 - 0.12) / (LZ / 2)));
    // 四坡一类：屋脊沿长的那边
    const hipFrame = () => { const a = w + 0.64, b = d + 2 * ov; return a >= b * 0.96 ? { rot: 0, Lx: a, Lz: b } : { rot: 1, Lx: b, Lz: a }; };
    let main = null;
    if (shape === 'gable') main = mk({ Lx, Lz, P: straight(Lz, HH(Lz)) });
    else if (shape === 'front') {
      p.sides = ['g', 'g', 'e', 'e'];
      if (w > 9.6) { const a = w * rr(0.46, 0.54), b = w - a, o1 = -w / 2 + a / 2, o2 = w / 2 - b / 2, k = rr(1, 1.25); p.twin = 1; mk({ wo: 0.17, rot: 1, ox: o1, Lx: d + 2 * og, Lz: a + 0.34, P: straight(a + 0.34, HH(a + 0.3, k)), sag: 0 }); main = mk({ wo: 0.17, rot: 1, ox: o2, Lx: d + 2 * og, Lz: b + 0.34, P: straight(b + 0.34, HH(b + 0.3, k)), sag: 0 }); }
      else main = mk({ rot: 1, Lx: d + 2 * og, Lz: w + 0.6, P: straight(w + 0.6, HH(w + 0.6, rr(1, 1.3))) });
    } else if (shape === 'hip') { const f = hipFrame(), H = HH(f.Lz, rr(1, 1.2)), e = { t: 'h', r: hipR(f.Lx, f.Lz, 0.5, 0.85) }; main = mk({ ...f, P: straight(f.Lz, H), eL: e, eR: e, sag: sag * 0.6 }); p.sides = ['e', 'e', 'e', 'e']; }
    else if (shape === 'bell') {
      const hip = R() < 0.6, f = hip ? hipFrame() : { rot: 0, Lx, Lz }, H = HH(f.Lz, 1.12), s1 = Math.min(1.25, f.Lz * rr(0.14, 0.2)), y1 = s1 * rr(0.42, 0.56), s2 = s1 * 1.55, y2 = y1 + (s2 - s1) * 0.95, e = hip ? { t: 'h', r: hipR(f.Lx, f.Lz, 0.6, 0.95) } : g;
      main = mk({ ...f, P: [[0, 0], [s1, y1], [s2, y2], [f.Lz / 2, H]], eL: e, eR: e, sag: 0 }); if (hip) p.sides = ['e', 'e', 'e', 'e'];
    } else if (shape === 'half') {
      const rot = R() < 0.4 && w < 10 ? 1 : 0, f = rot ? { rot: 1, Lx: d + 0.6, Lz: w + 0.6 } : { rot: 0, Lx: w + 0.6, Lz }, H = HH(f.Lz, 1.05), sc = half(f.Lz) * rr(0.46, 0.64), e = { t: 'j', sc, r: rr(0.55, 0.8) };
      p.fin0 = 'board'; main = mk({ ...f, P: [[0, 0], [sc, yAt(straight(f.Lz, H), sc)], [f.Lz / 2, H]], eL: e, eR: e, og: 0.3 }); if (rot) p.sides = ['g', 'g', 'e', 'e'];
    } else if (shape === 'mansard') {
      const hip = R() < 0.6 && !near.some((k) => Math.hypot(houses[k].x - h.x, houses[k].z - h.z) < w * 0.75), f = hip ? { ...hipFrame() } : { rot: 0, Lx: w + 0.06, Lz }, hs = f.Lz / 2, hm = Math.min(cap - 1.1, rr(2.05, 2.7)), s1 = 0.3, y1 = 0.34, s2 = s1 + hm * rr(0.24, 0.36), y2 = y1 + hm, H = Math.min(cap, y2 + (hs - s2) * rr(0.34, 0.5));
      const e = hip ? { t: 'h', r: Math.min(1, (f.Lx / 2 - 0.1) / hs) } : g; p.fin0 = hip ? p.fin0 : wallType(i) === 2 ? 'board' : 'cope'; main = mk({ ...f, og: 0.03, P: [[0, 0], [s1, y1], [s2, y2], [hs, H]], eL: e, eR: e, sag: 0, fold: 2 }); if (hip) p.sides = ['e', 'e', 'e', 'e'];
    } else if (shape === 'duo') {
      const sd = R() < 0.5 ? 1 : -1, xs = sd * w * rr(0.04, 0.16);   // 高的那段在 sd 的反方向
      if (R() < 0.5 || w < 7.4) {   // 一高一低，屋脊同一个方向
        const Ha = HH(Lz, 1.08), Hb = Math.max(1.5, Ha * rr(0.56, 0.74)), a0 = -sd * w / 2, la = Math.abs(xs - a0), lb = w - la, hip = R() < 0.4, e = { t: 'h', r: 0.5 };
        main = mk({ ox: (xs + a0) / 2, Lx: la + og + 0.14, Lz, P: straight(Lz, Ha), wall: [1, 1], inner: sd }); main.ox += (sd * (0.14 - og)) / 2;
        const eo = hip && lb > 3 ? e : g, lo = mk({ ox: (xs + sd * w / 2) / 2 + (sd * og) / 2, Lx: lb + og, Lz: Lz - 0.02, P: straight(Lz - 0.02, Hb), eL: sd < 0 ? eo : g, eR: sd > 0 ? eo : g, wall: sd > 0 ? [0, 1] : [1, 0], fl: sd > 0 ? 'L' : 'R' }); lo.low = 1; if (eo !== g) p.sides[sd > 0 ? 2 : 3] = 'e';
      } else {   // 一段山墙朝街、一段平行街道：转角的 L 形
        const wa = w * rr(0.44, 0.56), oa = -sd * (w - wa) / 2, Ha = HH(wa + 0.6, rr(1.15, 1.4)), Hb = Math.min(Ha - 0.35, HH(Lz, 0.9)), x0 = oa, x1 = sd * (w / 2 + og);
        main = mk({ wo: 0.15, rot: 1, ox: oa, Lx: d + 2 * og, Lz: wa + 0.3, P: straight(wa + 0.3, Ha), sag: 0 });
        mk({ ox: (x0 + x1) / 2, Lx: Math.abs(x1 - x0), Lz: Lz - 0.03, P: straight(Lz - 0.03, Math.max(1.4, Hb)), wall: sd > 0 ? [0, 1] : [1, 0], sag: 0 }); p.sides = sd > 0 ? ['g', 'g', 'g', 'e'] : ['g', 'g', 'e', 'g'];
      }
    } else if (shape === 'cross') {
      const hip = R() < 0.35 && w + 0.6 >= d + 2 * ov, H = HH(Lz), e = hip ? { t: 'h', r: hipR(w + 0.64, Lz, 0.5, 0.8) } : g; main = mk({ Lx: hip ? w + 0.64 : Lx, Lz, P: straight(Lz, H), eL: e, eR: e, sag: 0 }); if (hip) p.sides = ['e', 'e', 'e', 'e'];
      const n = w > 11.5 && R() < 0.7 ? 2 : 1, room = w - 1.2 - (hip ? 2 : 0), gw = Math.min(room / n - 0.5, rr(2.7, 4.2)), Hc = Math.min(H * rr(0.72, 0.93), (gw / 2) * rr(1.25, 1.7)), sf = R() < 0.5 ? 1 : -1, off = n === 1 ? rr(-1, 1) * Math.max(0, (room - gw) / 2) * (R() < 0.6 ? 1 : 0) : 0;
      if (gw > 1.9) for (const sg of R() < 0.45 ? [1, -1] : [sf]) for (let k = 0; k < n; k++) p.cross.push({ sg, xc: n === 1 ? off * sg : (k - 0.5) * room * 0.52, g: gw, H: Hc });
    } else {   // 平顶露台
      p.sides = ['n', 'n', 'n', 'n']; p.flat = 1; p.H = 1.05;
      if (R() < 0.55) { const a = rr(2, 2.6), b = rr(2.2, 2.8), sx = R() < 0.5 ? 1 : -1; p.hut = { ox: sx * (w / 2 - a / 2 - 0.5), oz: -(d / 2 - b / 2 - 0.5) * (R() < 0.5 ? 1 : -1), a, b }; mk({ rot: 1, ox: p.hut.ox, oz: p.hut.oz, y0: 2.15, Lx: b + 0.3, Lz: a + 0.4, P: straight(a + 0.4, 1.15), og: 0.15, wall: [1, 1], sag: 0 }); p.H = 3.4; }
    }
    for (const q of p.prisms) p.H = Math.max(p.H, q.H + (q.y0 || 0));
    p.main = main;
    // 屋顶某一点多高（本地座标）：几块里最高的
    p.y = (x, z) => { let y = p.flat ? 0.1 : -1; for (const q of p.prisms) if (!q.y0) y = Math.max(y, prismY(q, x, z)); for (const c of p.cross) if (Math.sign(z) === c.sg) y = Math.max(y, c.H * (1 - Math.abs(x - c.xc) * 2 / c.g)); return y; };
    // 街角的小圆塔：只在旁边没有房子贴着的那个角
    if (!p.flat && shape !== 'half' && !low && Math.min(w, d) > 6 && (w > 8 || av) && R() < (av ? 0.3 : 0.2)) {
      const r = rr(1.15, 1.5), cs = Math.cos(h.yaw), sn = Math.sin(h.yaw), sf = av ? (Math.sign((h.x - WG.x) * NX + (h.z - WG.z) * NZ) * (-sn * NX + cs * NZ) < 0 ? 1 : -1) : R() < 0.5 ? 1 : -1, first = R() < 0.5 ? 1 : -1;
      for (const sx of [first, -first]) {
        const tx = sx * (w / 2 - r * 0.42), tz = sf * (d / 2 - r * 0.42), wx = h.x + tx * cs - tz * sn, wz = h.z + tx * sn + tz * cs;
        if (houses.some((o) => { if (o === h || !o.floors || o.gone || Math.abs(o.x - wx) > 16 || Math.abs(o.z - wz) > 16) return false; const c = Math.cos(o.yaw), s = Math.sin(o.yaw), a = o.x - wx, b = o.z - wz; return Math.abs(a * c + b * s) < o.w / 2 + r + 0.2 && Math.abs(-a * s + b * c) < o.d / 2 + r + 0.2; })) continue;
        const top = av ? cap : cap + 1.6, yd = Math.min(rr(1.9, 2.9), top * 0.36), hc = Math.min(top - yd, r * rr(2.4, 3.3)), kind = R() < 0.3 ? 'onion' : R() < 0.5 ? 'bell' : 'cone';
        p.tur = { x: tx, z: tz, r, yd, hc: kind === 'onion' ? Math.min(hc, r * 2.7) : hc, kind, mat: R() < (kind === 'onion' ? 0.75 : 0.3) ? 'copper' : tile === 'red' || tile === 'slab' ? 'slate' : tile }; p.tur.tone = pick(TONES[p.tur.mat]); break;
      }
    }
    const nearTur = (x, z, m) => p.tur && Math.hypot(x - p.tur.x, z - p.tur.z) < p.tur.r + m;
    planDormers(p, R, rr, pick, nearTur); planChims(p, R, rr, pick, nearTur);
    if (!p.flat && !p.fin.length) { const q = R(); if (shape === 'hip' || shape === 'bell' || shape === 'half') { if (q < 0.4) p.fin.push([main, q < 0.07 ? 'vane' : 'spike']); } else if (q < 0.06) p.fin.push([main, 'vane']); else if (q < 0.16) p.fin.push([main, 'spike']); }
    plans[i] = p; byH.set(h, p); const k = gx * 4096 + gz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
  });
  return { of: (i) => plans[i], plans, H: (h) => { const p = byH.get(h); return p ? p.H : 0; }, side: (i, wi) => (plans[i] ? plans[i].sides[wi] : 'e'), gut: (i) => !!plans[i] && plans[i].gut && !plans[i].flat, hasDormer: (i) => !!plans[i] && plans[i].dorm.length > 0 };
}
// 老虎窗：六种（gable 两坡、hip 四坡、arch 拱顶铅皮、brow 眉毛窗、wall 从墙直接升上来、shed 单坡）；一栋一种，孟莎整排
function planDormers(p, R, rr, pick, nearTur) {
  const { shape, tile, main } = p; if (p.flat || !main || p.h.floors < 1) return;
  const many = shape === 'mansard';
  if (!many && R() < 0.2) return;
  const kinds = many ? ['arch', 'gable', 'hip', 'arch'] : tile === 'red' ? ['shed', 'gable', 'wall'] : tile === 'clay' ? ['shed', 'gable', 'brow', 'hip', 'wall'] : tile === 'shingle' || tile === 'slab' ? ['gable', 'shed', 'brow', 'wall'] : ['gable', 'hip', 'arch', 'wall', 'gable'], type = pick(kinds);
  for (const q of p.prisms) {
    if (q.y0 || q.H < 2.5 || (q !== main && !(p.twin || q.H > 3))) continue;
    const st = q.fold ? (q.P[2][1] - q.P[1][1]) / (q.P[2][0] - q.P[1][0]) : q.H / (q.Lz / 2), wd = type === 'brow' ? rr(1.7, 2.3) : type === 'wall' ? rr(1.15, 1.45) : type === 'shed' ? rr(1.2, 1.9) : rr(0.95, 1.25), hf = type === 'brow' ? rr(0.5, 0.65) : type === 'wall' ? rr(2.0, 2.4) : type === 'shed' ? rr(0.85, 1.05) : rr(1.1, 1.4), hr = type === 'gable' ? wd * rr(0.55, 0.75) : type === 'hip' ? wd * 0.5 : type === 'wall' ? wd * rr(0.6, 0.85) : type === 'arch' ? 0.32 : 0.35;
    if (st < 0.75) continue;
    let y0 = type === 'wall' ? 0.3 : q.fold ? q.P[1][1] + 0.3 : Math.min(q.H * rr(0.16, 0.3), q.H - hf - hr - 0.35); if (y0 < 0.25) { if (type === 'wall') continue; y0 = 0.25; } if (y0 + hf + hr > q.H - 0.12 && !(q.fold && y0 + hf < q.P[2][1] + 0.1)) continue;
    const sf = type === 'wall' ? p.ov - 0.03 : sAt(q.P, y0), usable = q.Lx - 2 * Math.max(inset(q.eL, sAt(q.P, y0 + hf * 0.8)), inset(q.eR, sAt(q.P, y0 + hf * 0.8))) - (many ? 0.9 : 1.6) - (q.rot ? 0.8 : 0), sp0 = many ? rr(1.75, 2.15) : rr(2.3, 3.4) + wd * 0.4, n = Math.max(0, Math.min(5, Math.floor((usable - wd) / sp0) + 1));
    if (usable < wd + 0.2 || n < 1) continue;
    const m = many ? n : Math.min(n, R() < 0.3 ? 1 : 4), sp = m > 1 ? Math.min((usable - wd) / (m - 1), sp0 * 1.25) : 0, two = many || R() < 0.62, one = R() < 0.5 ? 1 : -1; q.dp = [m, sp, y0 + hf * 0.5, type === 'brow' ? 2 : 1, two ? 0 : one];
    for (const sg of two ? [1, -1] : [one]) for (let k = 0; k < m; k++) {
      const x = (k - (m - 1) / 2) * sp; const lx = q.ox + (q.rot ? sg * (q.Lz / 2 - sf) : x), lz = q.oz + (q.rot ? -x : sg * (q.Lz / 2 - sf));
      if (nearTur(lx, lz, wd * 0.6 + 0.2) || p.cross.some((c) => c.sg === sg && Math.abs(c.xc - x) < c.g / 2 + wd / 2 + 0.15) || p.prisms.some((o) => o !== q && !o.y0 && prismY(o, lx, lz) > y0 + 0.2)) continue;
      p.dorm.push({ q, sg, x, type, wd, hf, hr, y0, sf, lit: R() });
    }
    for (const sg of [1, -1]) if (!p.dorm.some((o) => o.q === q && o.sg === sg) && !q.fold && R() < 0.22) { const y = q.H * rr(0.3, 0.55), x = rr(-0.25, 0.25) * q.Lx; if (!p.cross.some((c) => c.sg === sg)) p.sky.push({ q, sg, x, y, lit: R() }); }
  }
}
// 烟囱：石砌、砖砌、双联带陶管、细高的；站在山墙头、屋脊旁或坡上，根一定埋在屋顶里
function planChims(p, R, rr, pick, nearTur) {
  if (p.flat || !p.main) return; const q = p.main, av = p.zone === 'avenue', n = R() < 0.12 ? 0 : R() < 0.55 ? 1 : 2, type0 = pick(p.tile === 'clay' || p.tile === 'red' ? ['brick', 'twin', 'stone', 'brick', 'slim'] : ['stone', 'twin', 'brick', 'slim', 'stone']);
  for (let k = 0; k < n; k++) {
    const type = k && R() < 0.35 ? pick(['stone', 'brick', 'twin', 'slim']) : type0, long = type === 'twin' ? 1.5 : type === 'slim' ? 0.62 : rr(0.85, 1.25), thin = type === 'slim' ? 0.55 : rr(0.55, 0.72), gab = q.eL.t === 'g' && q.eR.t === 'g', sx = k ? -1 : 1;
    const x = (gab && R() < 0.7 ? sx * (q.Lx / 2 - q.og - thin / 2 - (p.fin0 === 'board' ? 0.12 : 0.4)) : sx * rr(0.05, 0.3) * (q.Lx - 2 * inset(q.eL, q.Lz / 2))), z = R() < 0.45 ? rr(-0.12, 0.12) : (R() < 0.5 ? 1 : -1) * rr(0.18, 0.5) * q.Lz / 2;
    const lx = q.ox + (q.rot ? z : x), lz = q.oz + (q.rot ? -x : z), a = q.rot ? long : thin, b = q.rot ? thin : long, ys = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([u, v]) => p.y(lx + (u * a) / 2, lz + (v * b) / 2)), lo = Math.min(...ys), hi = Math.max(...ys);
    if (lo < 0.2 || nearTur(lx, lz, 0.9) || p.dorm.some((o) => { const dx = o.q.ox + (o.q.rot ? o.sg * (o.q.Lz / 2 - o.sf - 0.8) : o.x), dz = o.q.oz + (o.q.rot ? -o.x : o.sg * (o.q.Lz / 2 - o.sf - 0.8)); return Math.abs(dx - lx) < o.wd / 2 + a / 2 + 0.25 && Math.abs(dz - lz) < 1.1 + b / 2; })) continue;
    const top = Math.max(hi + 0.95, Math.min(p.H + rr(0.55, av ? 1.1 : 1.35), hi + 3.7) + (type === 'slim' ? 0.3 : 0)); p.chim.push({ x: lx, z: lz, a, b, y0: lo - 0.35, y1: top, hi, type, pots: type === 'twin' ? 3 : type === 'slim' ? 1 : R() < 0.75 ? (long > 1 ? 2 : 1) : 0, potSd: R() });
  }
}

// ---------- 搭面 ----------
const enc = (v) => Math.max(0, Math.min(255, Math.round(Math.sqrt(Math.max(0, v)) * 255)));   // 颜色存根号（深色才不会一级一级的），着色器里再平方回来
class Mesher {
  constructor(nv, ni) { this.grow(nv, ni); this.reset(); this.c = 1; this.s = 0; this.hx = this.hy = this.hz = 0; this.f = null; this.col = [128, 128, 128]; this.tier = 0; this.seed = 0; this.tsd = 0; this.y0 = 0; }
  grow(nv, ni) { const o = this.A, f = (T, n, k) => { const a = new T(nv * n); if (o) a.set(o[k]); return a; }; this.A = { p: f(Float32Array, 3, 'p'), n: f(Int16Array, 4, 'n'), u: f(Int16Array, 2, 'u'), e: f(Int16Array, 4, 'e'), k: f(Uint8Array, 4, 'k'), c: f(Uint8Array, 4, 'c'), d: f(Uint8Array, 4, 'd') }; const I = new Uint32Array(ni); if (this.I) I.set(this.I); this.I = I; this.capV = nv; this.capI = ni; }
  reset() { this.nv = 0; this.ni = 0; }
  house(h, y = h.top) { this.c = Math.cos(h.yaw); this.s = Math.sin(h.yaw); this.hx = h.x; this.hy = y; this.hz = h.z; this.f = null; this.y0 = 0; }
  frame(q) { this.f = q && (q.rot || q.ox || q.oz) ? q : null; this.y0 = (q && q.y0) || 0; }
  color(hex, k = 1, dl = 0) { CC.set(hex); if (dl) CC.offsetHSL(0, 0, dl); this.col = [enc(CC.r * k), enc(CC.g * k), enc(CC.b * k)]; return this; }
  rgb(r, g, b) { this.col = [enc(r), enc(g), enc(b)]; return this; }
  // 一个平的多边形。P＝点（这一块屋顶的座标）；o：n＝大概朝哪、E＝[[第几条边, 哪种边], …]、u0＝花纹从哪一点量起、v0＝花纹从多高开始、N＝每点自己的法线（圆的东西）、UV、D＝远处画老虎窗用
  poly(P, mat, o = NOO) {
    const n = P.length; if (n < 3) return; let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    let L = Math.hypot(nx, ny, nz); if (L < 1e-7) return; nx /= L; ny /= L; nz /= L;
    const hint = o.n || UP, flip = nx * hint[0] + ny * hint[1] + nz * hint[2] < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
    if (this.nv + n > this.capV || this.ni + 3 * n > this.capI) this.grow(this.capV * 2, this.capI * 2);
    // u＝水平沿着面、v＝顺着面往上
    let ux = nz, uy = 0, uz = -nx, ul = Math.hypot(ux, uz); if (ul < 0.05) { ux = 1; uz = 0; } else { ux /= ul; uz /= ul; } if (o.U) [ux, uy, uz] = o.U;
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux, A = this.A, f = this.f, c = this.c, s = this.s, base = this.nv, q0 = o.u0 || P[0];
    let vm = 1e9; if (o.v0 !== undefined) for (const p of P) vm = Math.min(vm, p[0] * vx + p[1] * vy + p[2] * vz); else vm = 0; const v0 = (o.v0 || 0) - vm;
    const E4 = o.E || NOE, dl = []; for (const [k, t] of E4) { const a = P[k], b = P[(k + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], el = Math.hypot(ex, ey, ez) || 1, wx = (ny * ez - nz * ey) / el, wy = (nz * ex - nx * ez) / el, wz = (nx * ey - ny * ex) / el; dl.push([a, wx, wy, wz, t]); }
    const col = this.col, D = o.D, sd = this.seed;
    for (let i = 0; i < n; i++) {
      const p = P[i], j = base + i; let x = p[0], z = p[2], ax = nx, ay = ny, az = nz; if (o.N) [ax, ay, az] = o.N[i];
      if (f) { if (f.rot) { const t = x; x = z; z = -t; const q = ax; ax = az; az = -q; } x += f.ox; z += f.oz; }
      A.p[j * 3] = this.hx + x * c - z * s; A.p[j * 3 + 1] = this.hy + this.y0 + p[1]; A.p[j * 3 + 2] = this.hz + x * s + z * c;
      A.n[j * 4] = (ax * c - az * s) * 32767; A.n[j * 4 + 1] = ay * 32767; A.n[j * 4 + 2] = (ax * s + az * c) * 32767;
      const u = o.UV ? o.UV[i][0] : (p[0] - q0[0]) * ux + (p[1] - q0[1]) * uy + (p[2] - q0[2]) * uz, v = o.UV ? o.UV[i][1] : p[0] * vx + p[1] * vy + p[2] * vz + v0;
      A.u[j * 2] = u * 1000; A.u[j * 2 + 1] = Math.max(-32000, Math.min(32000, v * 1000));
      for (let k = 0; k < 4; k++) A.e[j * 4 + k] = k < dl.length ? Math.min(32000, Math.abs((p[0] - dl[k][0][0]) * dl[k][1] + (p[1] - dl[k][0][1]) * dl[k][2] + (p[2] - dl[k][0][2]) * dl[k][3]) * 1000) : 32000;
      A.k[j * 4] = mat; A.k[j * 4 + 1] = (dl[0] ? dl[0][4] : 0) + 16 * (dl[1] ? dl[1][4] : 0); A.k[j * 4 + 2] = (dl[2] ? dl[2][4] : 0) + 16 * (dl[3] ? dl[3][4] : 0); A.k[j * 4 + 3] = o.sd !== undefined ? o.sd : mat === S.timber ? this.tsd : sd;
      A.c[j * 4] = col[0]; A.c[j * 4 + 1] = col[1]; A.c[j * 4 + 2] = col[2]; A.c[j * 4 + 3] = this.tier;
      if (D) { A.d[j * 4] = D[0]; A.d[j * 4 + 1] = D[1]; A.d[j * 4 + 2] = D[2]; A.d[j * 4 + 3] = D[3]; } else A.d[j * 4] = A.d[j * 4 + 1] = A.d[j * 4 + 2] = A.d[j * 4 + 3] = 0;
    }
    const I = this.I; let ni = this.ni; const rv = flip;
    for (let i = 1; i < n - 1; i++) { I[ni++] = base; I[ni++] = base + (rv ? i + 1 : i); I[ni++] = base + (rv ? i : i + 1); } this.ni = ni; this.nv += n;
  }
  // 斜着放的盒子：o＝中心、X Y Z＝三个方向各半边多长；skip＝不要的面（'x-x+y-y+z-z+' 里挑）
  box(o, X, Y, Z, mat, skip = '', opt = NOO) {
    const at = (a, b, c) => [o[0] + a * X[0] + b * Y[0] + c * Z[0], o[1] + a * X[1] + b * Y[1] + c * Z[1], o[2] + a * X[2] + b * Y[2] + c * Z[2]], ng = (v) => [-v[0], -v[1], -v[2]];
    const F = [['x+', X, [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]], ['x-', ng(X), [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]], ['y+', Y, [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]], ['y-', ng(Y), [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]], ['z+', Z, [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]], ['z-', ng(Z), [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]]]];
    for (const [k, n, q] of F) if (!skip.includes(k)) this.poly(q.map((a) => at(...a)), mat, { ...opt, n });
  }
  geo() { const { A, nv, ni } = this, g = new THREE.BufferGeometry(), at = (n, a, k, norm) => g.setAttribute(n, new THREE.BufferAttribute(a.subarray(0, nv * k), k, norm)); at('position', A.p, 3); at('normal', A.n, 4, true); at('aU', A.u, 2); at('aE', A.e, 4); at('aK', A.k, 4); at('aC', A.c, 4, true); at('aD', A.d, 4); g.setIndex(new THREE.BufferAttribute(this.I.subarray(0, ni), 1)); return g; }
}
const CC = new THREE.Color(), UP = [0, 1, 0], NOO = {}, NOE = [];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], len = (a) => Math.hypot(a[0], a[1], a[2]), nrm = (a) => mul(a, 1 / (len(a) || 1)), lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// 一块屋顶：两边的坡 + 两头（山墙 / 四坡 / 半四坡）。F＝记下屋檐、屋脊、斜脊、山墙边在哪（近处的细节照它搭）；draw＝要不要真的出面
function drawPrism(M, p, q, look, F, draw) {
  const { P, Lx, Lz, eL, eR, sag } = q, hz = Lz / 2, NS = sag > 0 ? 4 : 1, last = P.length - 1; M.frame(q);
  const sy = (x, y) => y * (1 - sag * (1 - (2 * x / Lx) ** 2)), vtype = p.fin0 === 'board' ? E.vwood : E.vstone, dp = q.dp;
  for (const sg of [1, -1]) {
    let v0 = 0; const z = (s) => sg * (hz - s);
    for (let k = 0; k < last; k++) {
      const [s0, y0] = P[k], [s1, y1] = P[k + 1], a0 = -Lx / 2 + inset(eL, s0), b0 = Lx / 2 - inset(eR, s0), a1 = -Lx / 2 + inset(eL, s1), b1 = Lx / 2 - inset(eR, s1), sl = Math.hypot(s1 - s0, y1 - y0);
      if (draw) for (let j = 0; j < NS; j++) {
        const t0 = j / NS, t1 = (j + 1) / NS, A = a0 + (b0 - a0) * t0, B = a0 + (b0 - a0) * t1, C = a1 + (b1 - a1) * t1, D = a1 + (b1 - a1) * t0;
        const e = [[2, k === last - 1 ? E.ridge : q.fold === k + 1 ? E.fold : 0]]; if (k === 0) e.push([0, E.eave]); if (j === NS - 1) e.push([1, eR.t === 'h' || (eR.t === 'j' && s1 > eR.sc + 0.01) ? E.hip : q.fl === 'R' ? E.flash : q.inner === 1 ? E.vwood : vtype]); if (j === 0) e.push([3, eL.t === 'h' || (eL.t === 'j' && s1 > eL.sc + 0.01) ? E.hip : q.fl === 'L' ? E.flash : q.inner === -1 ? E.vwood : vtype]);
        const pts = [[A, sy(A, y0), z(s0)], [B, sy(B, y0), z(s0)], [C, sy(C, y1), z(s1)]]; if (C - D > 0.01) pts.push([D, sy(D, y1), z(s1)]); else for (const x of e) { if (x[0] === 2) x[1] = 0; if (x[0] === 3) x[0] = 2; }
        const on = dp && (!dp[4] || dp[4] === sg) && (q.fold ? k === 1 : k === last - 1 || last === 2);
        M.poly(pts, look.mat, { n: [0, 1, sg * 0.5], u0: [0, 0, 0], v0, E: e.filter((x) => x[1]), D: on ? [dp[0] + 16 * dp[3], Math.min(255, dp[1] * 20), Math.min(255, (v0 + ((dp[2] - y0) / (y1 - y0)) * sl) * 20), 0] : null });
      }
      if (F) { if (k === 0) F.eave.push({ q, a: [a0, 0, z(0)], b: [b0, 0, z(0)], o: [0, 0, sg], up: nrm([0, y1 - y0, -sg * (s1 - s0)]) });
        for (const [e, sx, x0, x1] of [[eL, -1, a0, a1], [eR, 1, b0, b1]]) { const a = [x0, sy(x0, y0), z(s0)], b = [x1, sy(x1, y1), z(s1)]; if (e.t === 'h' || (e.t === 'j' && s0 >= e.sc - 0.01)) F.hip.push({ q, a, b }); else if (!q.fl || (q.fl === 'L') !== (sx < 0)) if (q.wall[sx < 0 ? 0 : 1]) F.verge.push({ q, a, b, sx, sg, k, first: k === 0, end: k === last - 1 }); }
        if (k === last - 1 && sg > 0 && b1 - a1 > 0.1) for (let j = 0; j < NS; j++) { const xa = a1 + ((b1 - a1) * j) / NS, xb = a1 + ((b1 - a1) * (j + 1)) / NS; F.ridge.push({ q, a: [xa, sy(xa, y1), 0], b: [xb, sy(xb, y1), 0] }); } }
      v0 += sl;
    }
  }
  for (const [e, sx, wi] of [[eL, -1, 0], [eR, 1, 1]]) {
    let v0 = 0;
    for (let k = 0; k < last; k++) {   // 四坡、半四坡的那一头
      const [s0, y0] = P[k], [s1, y1] = P[k + 1], sl = Math.hypot((s1 - s0) * (e.r || 1), y1 - y0); if (e.t === 'g' || (e.t === 'j' && s1 <= e.sc + 0.01)) { v0 += sl; continue; }
      const x0 = sx * (Lx / 2 - inset(e, s0)), x1 = sx * (Lx / 2 - inset(e, s1)), pts = [[x0, sy(x0, y0), hz - s0], [x0, sy(x0, y0), -(hz - s0)], [x1, sy(x1, y1), -(hz - s1)]], ed = [[0, k === 0 || e.t === 'j' ? E.eave : 0], [1, E.hip], [2, E.hip]]; if (hz - s1 > 0.01) { pts.push([x1, sy(x1, y1), hz - s1]); ed[2][0] = 3; ed.push([2, q.fold === k + 1 ? E.fold : 0]); }
      if (draw) M.poly(pts, look.mat, { n: [sx, 0.4, 0], u0: [0, 0, 0], v0, E: ed.filter((x) => x[1]) }); if (F && (k === 0 || e.t === 'j')) F.eave.push({ q, a: pts[0], b: pts[1], o: [sx, 0, 0], up: nrm([-sx * (s1 - s0) * e.r, y1 - y0, 0]), j: e.t === 'j' }); v0 += sl;
    }
    if (e.t !== 'h' && q.wall[wi]) {   // 山墙：从墙头一层层往上收
      const x = sx * (Lx / 2 - q.og), top = e.t === 'j' ? e.sc : hz, lv = [[0, hz - gx0(p, q)]], w0 = gx0(p, q); lv.push([yAt(P, w0), hz - w0]); for (const [s, y] of P) if (s > w0 + 0.05 && s < top + 0.001) lv.push([y, hz - s]); const n = [sx, 0, 0], hh = lv[lv.length - 1][0];
      if (draw) { const keep = M.col, inn = q.inner === sx; if (!inn) M.col = look.wc; for (let k = 0; k + 1 < lv.length; k++) { const [y0, z0] = lv[k], [y1, z1] = lv[k + 1]; if (y1 - y0 < 0.01) continue; const pts = [[x, y0, z0], [x, y0, -z0], [x, y1, -z1]]; if (z1 > 0.02) pts.push([x, y1, z1]); M.poly(pts, inn ? S.hung : look.wm, { n, u0: [x, 0, 0], v0: y0, E: k ? [[1, E.gable], [z1 > 0.02 ? 3 : 2, E.gable]] : NOE }); } M.col = keep; }
      if (F) F.gable.push({ q, x, sx, hw: hz - w0, H: hh, low: e.t === 'j', y: (zz) => yAt(P, hz - Math.abs(zz)) });
    }
  }
}
const gx0 = (p, q) => (q.wo !== undefined ? q.wo : q.rot ? 0.3 : p.ov);   // 山墙比屋顶窄多少（屋檐伸出去的那一截下面没有墙）
// 正面冒出来的小山墙：两片坡切在主屋顶上，斜沟那条边记成铅皮
function drawCross(M, p, c, look, F, draw) {
  const q = p.main, { P, Lz } = q, hz = Lz / 2, sg = c.sg, g = c.g / 2; M.frame(q);
  const cut = p.fin0 !== 'board' && hz > p.h.d / 2 + 0.06, zfa = cut ? p.h.d / 2 + 0.06 : hz + 0.06, yv = cut ? yAt(P, hz - zfa) : 0, zf = sg * zfa, zw = sg * (p.h.d / 2 + 0.05), back = sg * (hz - sAt(P, c.H));
  const vy = []; for (const [, y] of P) if (y > yv + 0.01 && y < c.H - 0.01) vy.push(y);
  for (const sx of [-1, 1]) {
    const eo = [c.xc + sx * g * (1 - yv / c.H), yv, zf], rf = [c.xc, c.H, zf], rb = [c.xc, c.H, back], pts = [rf, rb]; for (const y of vy.slice().reverse()) pts.push([c.xc + sx * g * (1 - y / c.H), y, sg * (hz - sAt(P, y))]); if (!cut) pts.push([c.xc + sx * g, 0, sg * hz]); pts.push(eo);
    if (draw) M.poly(pts, look.mat, { n: [sx, 1, 0], u0: [0, 0, 0], v0: 0, E: [[0, E.ridge], [1, E.valley], [pts.length - 1, p.fin0 === 'board' ? E.vwood : E.vstone]] });
    if (F) { F.verge.push({ q, a: eo, b: rf, sx: 0, sg, zf, k: 0, cross: c, side: sx, first: 1, end: 1 }); F.valley.push({ q, a: [c.xc + sx * g, 0, sg * hz], b: rb, sx, sg }); }
  }
  if (draw) { const keep = M.col; M.col = look.wc; const y0 = 0.02; M.poly([[c.xc - g + 0.12, y0, zw], [c.xc + g - 0.12, y0, zw], [c.xc, c.H - 0.12, zw]], look.wm, { n: [0, 0, sg], u0: [c.xc, 0, 0], v0: 0, E: [[1, E.gable], [2, E.gable]] }); M.col = keep; }
  if (F) { F.ridge.push({ q, a: rf0(c, zf), b: [c.xc, c.H, back] }); F.gable.push({ q, z: zw, sg, xc: c.xc, hw: g - 0.12, H: c.H - 0.12, cross: c, y: (u) => c.H * (1 - Math.abs(u) / g) }); }
}
const rf0 = (c, z) => [c.xc, c.H, z];
// 街角小塔：下面一圈托石收进墙角、塔身、锥顶 / 钟形 / 小洋葱
function drawTurret(M, p, look, n = 10) {
  const t = p.tur, ring = (r, y) => Array.from({ length: n }, (_, k) => { const a = ((k + 0.5) / n) * Math.PI * 2; return [t.x + Math.cos(a) * r, y, t.z + Math.sin(a) * r]; }); M.frame(null);
  const band = (r0, y0, r1, y1, mat, o = {}) => { const A = ring(r0, y0), B = ring(r1, y1), sl = Math.hypot(r1 - r0, y1 - y0), ny = (r0 - r1) / sl, nr = Math.abs(y1 - y0) / sl; for (let k = 0; k < n; k++) { const j = (k + 1) % n, N = [k, j].map((i) => { const a = ((i + 0.5) / n) * Math.PI * 2; return [Math.cos(a) * nr, ny, Math.sin(a) * nr]; }), rm = Math.max(r0, r1), u0 = (k / n) * 6.283 * rm, u1 = ((k + 1) / n) * 6.283 * rm, v = o.v || 0, P = r1 < 0.02 ? [A[j], A[k], B[k]] : [A[j], A[k], B[k], B[j]]; M.poly(P, mat, { n: N[0], N: r1 < 0.02 ? [N[1], N[0], N[0]] : [N[1], N[0], N[0], N[1]], UV: (r1 < 0.02 ? [[u1, v], [u0, v], [(u0 + u1) / 2, v + sl]] : [[u1, v], [u0, v], [u0, v + sl], [u1, v + sl]]), E: o.e ? [[0, o.e]] : NOE }); } return sl; };
  const keep = M.col, r = t.r; M.col = look.wc; band(r * 0.5, -1.75, r * 0.86, -1.0, S.trim); band(r * 0.86, -1.0, r, -0.55, S.trim); band(r, -0.55, r, t.yd, look.wm === S.timber ? S.plaster : S.stone, { e: 0 }); M.col = trimCol(); band(r + 0.02, -0.62, r + 0.07, -0.5, S.trim); band(r + 0.07, -0.5, r, -0.44, S.trim); band(r, t.yd - 0.24, r + 0.14, t.yd - 0.04, S.trim);
  M.color(t.tone, 1, p.jit); const m = S[t.mat], R = r + 0.24, y = t.yd - 0.06, h = t.hc; let v = 0;
  const prof = t.kind === 'cone' ? [[R, 0], [0, h]] : t.kind === 'bell' ? [[R, 0], [R * 0.74, h * 0.14], [R * 0.44, h * 0.42], [0, h]] : [[R, 0], [R * 0.8, h * 0.06], [R * 0.94, h * 0.18], [R * 0.9, h * 0.3], [R * 0.6, h * 0.45], [R * 0.24, h * 0.58], [R * 0.09, h * 0.74], [0, h]];
  for (let k = 0; k + 1 < prof.length; k++) v += band(prof[k][0], y + prof[k][1], prof[k + 1][0], y + prof[k + 1][1], m, { v, e: k ? 0 : E.eave }); M.col = keep; return y + h;
}

// 窗的一块板（玻璃、窗棂、窗框都在着色器里画）：c＝下边中点、U＝往右、V＝往上（单位向量）、w h＝宽高、st＝0 方 1 拱顶 2 圆
const win = (M, c, U, V, w, h, st, lit) => { const a = add(c, U, -w / 2), b = add(c, U, w / 2), n = crs(U, V); M.poly([a, b, add(b, V, h), add(a, V, h)], S.win, { n, E: [[0, st + 1], [1, 1], [2, 1], [3, 1]], sd: Math.floor(lit * 255), U }); };

// 老虎窗：front＝往坡外的方向；x 沿屋脊
function drawDormer(M, p, d, look) {
  const { q, sg, x, type, wd, hf, hr, y0 } = d, { P, Lz } = q, hz = Lz / 2, w = wd / 2, zf = sg * (hz - d.sf), n = [0, 0, sg], z = (s) => sg * (hz - s), yE = y0 + hf, yb = Math.max(-0.02, y0 - 0.12), S0 = (y) => sAt(P, Math.min(y / (1 - q.sag), q.H - 0.03)), keep = M.col, U = [sg, 0, 0], wall = type === 'wall' ? look.wm === S.timber ? S.plaster : look.wm : S.plaster; M.frame(q);
  const body = look.dc, roof = (pts, nn, e) => { M.col = keep; M.poly(pts, look.mat, { n: nn, v0: 0, E: e }); };
  const cheek = (yt, back) => { for (const sx of [-1, 1]) { const pts = [[x + sx * w, yb, zf]]; for (const [s, y] of P) if (y > yb && y < yt && s > d.sf) pts.push([x + sx * w, y - 0.02, z(s)]); pts.push([x + sx * w, yt, back], [x + sx * w, yt, zf]); M.col = look.ck; M.poly(pts, look.cm, { n: [sx, 0, 0], v0: 0, E: [[0, E.flash]] }); } };
  if (type === 'brow') {   // 眉毛窗：瓦面像眼皮一样鼓起来
    const N = 8, c = (t) => 0.5 - 0.5 * Math.cos(t * Math.PI * 2), W = wd, pt = []; for (let k = 0; k <= N; k++) { const t = k / N, y = y0 + hf * c(t) ** 0.8; pt.push([x + (t - 0.5) * W * 1.25, y]); }
    M.col = body; M.poly(pt.map(([a, y]) => [a, y - 0.01, zf]), S.plaster, { n, v0: 0 }); win(M, [x, y0 + 0.05, zf + sg * 0.025], U, UP, W * 0.56, hf * 0.82, 1, d.lit); M.col = trimCol(); M.box([x, y0 + 0.02, zf + sg * 0.07], [W * 0.34, 0, 0], [0, 0.032, 0], [0, 0, 0.075], S.trim, sg > 0 ? 'z-' : 'z+'); M.col = keep;
    for (let k = 0; k < N; k++) { const [a, ya] = pt[k], [b, y1] = pt[k + 1], za = z(S0(ya + (ya - y0) * 0.45)), zb = z(S0(y1 + (y1 - y0) * 0.45)), ba = [a, yAt(P, hz - Math.abs(za)) + 0.01, za], bb = [b, yAt(P, hz - Math.abs(zb)) + 0.01, zb], fa = [a, ya, zf + sg * 0.16], fb = [b, y1, zf + sg * 0.16]; if (len(sub(bb, ba)) > 0.02 || len(sub(fb, fa)) > 0.02) { M.poly([fa, fb, bb], look.mat, { u0: [0, 0, 0], v0: 0, E: [[0, E.eave]] }); M.poly([fa, bb, ba], look.mat, { u0: [0, 0, 0], v0: 0 }); } }
    return;
  }
  if (type === 'arch') {   // 拱顶铅皮
    const N = 6, arc = (r, h2) => Array.from({ length: N + 1 }, (_, k) => { const a = Math.PI * (1 - k / N); return [x + Math.cos(a) * r, yE + Math.sin(a) * h2]; }), A = arc(w, hr), B = arc(w + 0.1, hr + 0.1); cheek(yE, z(S0(yE)));
    M.col = body; M.poly([[x - w, yb, zf], [x + w, yb, zf], ...A.slice().reverse().map(([a, y]) => [a, y, zf])], wall, { n, v0: 0 }); win(M, [x, y0 + 0.14, zf + sg * 0.025], U, UP, wd * 0.72, hf - 0.14 + hr * 0.62, 1, d.lit); M.color('#7F868E', 0.8);
    for (let k = 0; k < N; k++) { const [a, ya] = B[k], [b, y1] = B[k + 1], ang = (i) => { const t = Math.PI * (1 - i / N); return [Math.cos(t), Math.sin(t) * 0.8 + 0.1, 0]; }; M.poly([[a, ya, zf + sg * 0.16], [b, y1, zf + sg * 0.16], [b, y1, z(S0(y1))], [a, ya, z(S0(ya))]], S.lead, { N: [ang(k), ang(k + 1), ang(k + 1), ang(k)], n: ang(k + 0.5), E: [[0, E.eave]] }); }
    M.col = keep; return;
  }
  if (type === 'shed') {   // 单坡：前面低后面高
    let s = d.sf; while (s < hz - 0.05 && yAt(P, s) < yE + 0.3 * (s - d.sf)) s += 0.05; const yB = yAt(P, s), zs = z(s); if (s > hz - 0.1) return;
    for (const sx of [-1, 1]) { const pts = [[x + sx * w, yb, zf], ...P.filter(([a, y]) => a > d.sf && a < s && y > yb).map(([a, y]) => [x + sx * w, y, z(a)]), [x + sx * w, yB, zs], [x + sx * w, yE, zf]]; M.col = look.ck; M.poly(pts, look.cm, { n: [sx, 0, 0], v0: 0, E: [[0, E.flash]] }); }
    M.col = body; M.poly([[x - w, yb, zf], [x + w, yb, zf], [x + w, yE, zf], [x - w, yE, zf]], wall, { n, v0: 0 }); win(M, [x, y0 + 0.12, zf + sg * 0.025], U, UP, wd * 0.8, hf - 0.24, 0, d.lit);
    const o = 0.2, dy = 0.3 * o; roof([[x - w - 0.12, yE - dy + 0.03, zf + sg * o], [x + w + 0.12, yE - dy + 0.03, zf + sg * o], [x + w + 0.12, yB + 0.03, zs], [x - w - 0.12, yB + 0.03, zs]], [0, 1, sg * 0.2], [[0, E.eave], [2, E.flash], [1, E.vwood], [3, E.vwood]]); M.col = keep; return;
  }
  const yR = yE + hr, zE = z(S0(yE)), zR = z(S0(yR)), o = type === 'wall' ? 0.08 : 0.16, k = hr / w; cheek(yE, zE); M.col = type === 'wall' ? look.wc : body;
  if (type === 'hip') {
    M.poly([[x - w, yb, zf], [x + w, yb, zf], [x + w, yE, zf], [x - w, yE, zf]], wall, { n, v0: 0 }); win(M, [x, y0 + 0.14, zf + sg * 0.025], U, UP, wd * 0.72, hf - 0.26, 0, d.lit);
    const e = w + 0.13, ye = yE - 0.13 * k + 0.04, zz = zf + sg * 0.15, zt = zf - sg * w * 0.85; roof([[x - e, ye, zz], [x + e, ye, zz], [x, yR, zt]], [0, 1, sg], [[0, E.eave], [1, E.hip], [2, E.hip]]);
    for (const sx of [-1, 1]) roof([[x + sx * e, ye, zz], [x, yR, zt], [x, yR, zR], [x + sx * e, ye, z(S0(ye))]], [sx, 1, 0], [[0, E.hip], [1, E.ridge], [2, E.valley], [3, E.eave]]); M.col = keep; return;
  }
  M.poly([[x - w, yb, zf], [x + w, yb, zf], [x + w, yE, zf], [x, yR, zf], [x - w, yE, zf]], wall, { n, v0: 0, E: [[2, E.gable], [3, E.gable]] });
  if (type === 'wall') { win(M, [x, y0 + 0.5, zf + sg * 0.025], U, UP, wd * 0.62, hf - 0.62, d.lit < 0.5 ? 1 : 0, d.lit); } else win(M, [x, y0 + 0.14, zf + sg * 0.025], U, UP, wd * 0.72, hf - 0.24, 0, d.lit);
  for (const sx of [-1, 1]) { const e = w + 0.13, ye = yE - 0.13 * k + 0.04, zz = zf + sg * o; roof([[x + sx * e, ye, zz], [x, yR + 0.04, zz], [x, yR + 0.04, zR], [x + sx * e, ye, z(S0(ye))]], [sx, 1, 0], [[0, type === 'wall' ? E.vstone : E.vwood], [1, E.ridge], [2, E.valley], [3, E.eave]]); }
  M.col = keep;
}
const CHIM_COL = { stone: ['#C9C0B0', '#BDB4A6', '#D2CABB'], brick: ['#8C5A4A', '#7D5145', '#99685A'], twin: ['#C4BBAC', '#8C5A4A', '#B8AE9F'], slim: ['#CDC5B6', '#8A5B4D', '#BDB5A8'] };
function chimLook(p, c) { const L = CHIM_COL[c.type], k = Math.floor(c.potSd * 2.999); return [L[k], c.type === 'brick' || (c.type !== 'stone' && k === 1) ? S.brick : S.cstone]; }
// 六角的陶管：下粗上细、顶上一圈边
function pots(M, p, c, n, detail) {
  const along = c.b > c.a, L = Math.max(c.a, c.b), h = c.type === 'slim' ? 0.62 : 0.36 + 0.22 * c.potSd, y = c.y1 + (detail ? 0.03 : 0); M.color(c.potSd < 0.75 ? '#A5684C' : '#B9A88E');
  for (let i = 0; i < c.pots; i++) {
    const o = c.pots > 1 ? ((i + 0.5) / c.pots - 0.5) * L * 0.92 : 0, cx = c.x + (along ? 0 : o), cz = c.z + (along ? o : 0), hh = h * (0.86 + 0.28 * ((i * 0.618 + c.potSd * 5) % 1)), ring = (r, yy) => Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 2; return [cx + Math.cos(a) * r, yy, cz + Math.sin(a) * r]; });
    const band = (r0, y0, r1, y1) => { const A = ring(r0, y0), B = ring(r1, y1); for (let k = 0; k < n; k++) { const j = (k + 1) % n, N = [k, j].map((q) => [Math.cos((q / n) * Math.PI * 2), 0.05, Math.sin((q / n) * Math.PI * 2)]); M.poly([A[j], A[k], B[k], B[j]], S.pot, { n: N[0], N: [N[1], N[0], N[0], N[1]], v0: y0 - y }); } };
    band(0.15, y - 0.02, 0.11, y + hh); if (detail) { band(0.145, y + hh - 0.05, 0.145, y + hh + 0.03); const T = ring(0.14, y + hh + 0.02); M.rgb(0.012, 0.011, 0.01); M.poly(T, S.wood, {}); M.color(c.potSd < 0.75 ? '#A5684C' : '#B9A88E'); }
  }
}

// 画一栋屋顶用的几支笔（buildRoofs 和 roofParts 共用）：wallOf(i)＝那一栋的墙是什么料、什么颜色
function drawer(wallOf) {
  const lookOf = (p) => {
    const w = wallOf(p.i); M9.tsd = Math.floor(w.tk * 255); const wm = S[w.m] ?? S.stone, [r, g, b] = w.col, look = { mat: S[p.tile], wm, wc: [enc(r), enc(g), enc(b)], dk: (w.dk || [0.09, 0.055, 0.034]).map(enc) };
    // 老虎窗的小屋身：石板的多半是白木 / 白灰，乡下的是旧木板；两侧有的钉石板
    const q = (p.seed * 0.37) % 1; CC.set(q < 0.45 ? '#E2DCD0' : q < 0.7 ? '#CFC6B6' : q < 0.85 ? '#8B969B' : '#8A6A50'); look.dc = [enc(CC.r), enc(CC.g), enc(CC.b)]; const hung = p.tile === 'slate' && q < 0.75; look.cm = hung ? S.slate : S.plaster; look.ck = hung ? null : look.dc; return look;
  };
  let M9 = null; const setHouse = (M, p) => { M9 = M; M.house(p.h); M.seed = p.seed; M.color(p.tone, 1, p.jit); const look = lookOf(p); if (!look.ck) look.ck = M.col; return look; };
  // 0 主体
  function core(M, p) {
    const look = setHouse(M, p); M.tier = 0;
    for (const q of p.prisms) drawPrism(M, p, q, look, null, true); for (const c of p.cross) drawCross(M, p, c, look, null, true); if (p.tur) drawTurret(M, p, look, 10); if (p.flat) drawFlat(M, p, look, 0);
    M.frame(null);
    for (const c of p.chim) { const [hex, m] = chimLook(p, c); M.color(hex); const H = c.y1 - c.y0; for (const [nx, nz, a] of [[1, 0, c.b], [-1, 0, c.b], [0, 1, c.a], [0, -1, c.a]]) { const cx = c.x + (nx * c.a) / 2, cz = c.z + (nz * c.b) / 2, tx = -nz * a / 2, tz = nx * a / 2; M.poly([[cx - tx, c.y0, cz - tz], [cx + tx, c.y0, cz + tz], [cx + tx, c.y1, cz + tz], [cx - tx, c.y1, cz - tz]], m, { n: [nx, 0, nz], u0: [c.x, 0, c.z], v0: 0, E: [[2, E.soot]] }); } M.rgb(0.05, 0.047, 0.043); M.poly([[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => [c.x + (a * c.a) / 2, c.y1, c.z + (b * c.b) / 2]), S.trim, {}); }
  }
  // 1 中等距离：老虎窗、天窗、阶梯山墙 / 石压顶、山墙窗、陶管、尖饰
  function extra(M, p) {
    const look = setHouse(M, p), base = M.col; M.tier = 1; const F = feats(M, p, look);
    for (const d of p.dorm) { M.col = base; drawDormer(M, p, d, look); }
    for (const s of p.sky) { const q = s.q, P = q.P, hz = q.Lz / 2, sl = nrm([0, q.H, -s.sg * hz]), n = nrm([0, hz, s.sg * q.H]), c = add([s.x, s.y, s.sg * (hz - sAt(P, s.y))], n, 0.07); M.frame(q); M.rgb(0.05, 0.055, 0.06); const U0 = [s.sg, 0, 0]; win(M, c, U0, sl, 0.74, 0.98, 0, s.lit * 1.0); M.box(add(add(c, sl, 0.49), n, -0.045), [0.4, 0, 0], mul(n, 0.04), mul(sl, 0.52), S.iron, 'y-y+'); }
    for (const g of F.gable) gableDress(M, p, g, look);
    M.frame(null); for (const c of p.chim) pots(M, p, c, 6, false);
    for (const [q, k] of p.fin) finial(M, p, q, k, false); if (p.tur) finial(M, p, null, p.tur.kind === 'cone' ? 'spike' : p.seed % 3 ? 'spike' : 'vane', false); if (p.tur) turretWins(M, p); if (p.flat) drawFlat(M, p, look, 1);
  }
  function feats(M, p, look) { const F = { eave: [], ridge: [], hip: [], verge: [], valley: [], gable: [] }; for (const q of p.prisms) drawPrism(M, p, q, look, F, false); for (const c of p.cross) drawCross(M, p, c, look, F, false); return F; }
  return { core, extra, feats, setHouse };
}
// 全城屋顶的形状，45 米一格（不用显卡、不碰场景，另外一条线可以先算好，见 geow.js）→ { parts: [{ tier 0 主体／1 中等距离, A 各种顶点资料, I 三角形, nv, ni }], tris, blocks }
export function roofParts(plans, wallOf) {
  const { core, extra } = drawer(wallOf), blocks = new Map(), GS = 45, M = new Mesher(40000, 80000), parts = [], tris = [0, 0];
  for (const p of plans) { const k = Math.floor(p.h.x / GS) * 4096 + Math.floor(p.h.z / GS); if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(p); }
  for (const list of blocks.values()) for (const [tier, fn] of [[0, core], [1, extra]]) { M.reset(); for (const p of list) fn(M, p); if (!M.ni) continue; const A = {}; for (const k in M.A) A[k] = M.A[k].slice(0, (M.A[k].length / M.capV) * M.nv); const I = M.I.slice(0, M.ni); parts.push({ tier, A, I, nv: M.nv, ni: M.ni, tab: clumpSort(A.p, I, { cell: 2000, deco: (i) => A.k[i * 4] === S.win }) }); tris[tier] += M.ni / 3; }
  return { parts, tris, blocks: blocks.size };
}
// ---------- 盖全城 ----------
export function buildRoofs({ PL, wallOf, U, half, geo = null, clump = null }) {   // geo＝另外一条线先算好的 roofParts
  const t0 = performance.now(), plans = PL.plans.filter(Boolean), mat = roofMat(U, half);
  const { core, extra, feats, setHouse } = drawer(wallOf);
  const { parts, tris, blocks } = geo || roofParts(plans, wallOf), stat = { tris, ms: 0 }; let nv = 0, ni = 0; for (const o of parts) { nv += o.nv; ni += o.ni; }   // 要先知道一共多少点，再一次放进大网格
  const SLOT = half ? 26 : 56, SV = 5450, SI = 9980, mesh = new THREE.BatchedMesh(parts.length + SLOT, nv + 200 + SLOT * SV, ni + 200 + SLOT * SI, mat), G = (o) => { const g = new THREE.BufferGeometry(), at = (n, a, k, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, k, norm)); at('position', o.A.p, 3); at('normal', o.A.n, 4, true); at('aU', o.A.u, 2); at('aE', o.A.e, 4); at('aK', o.A.k, 4); at('aC', o.A.c, 4, true); at('aD', o.A.d, 4); g.setIndex(new THREE.BufferAttribute(o.I, 1)); return g; };
  mesh.name = 'roofs'; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.renderOrder = -5;   // 先画屋顶：后面被屋顶挡住的墙就不用算了（量过：一格画面省 1.2~1.7 毫秒）
  const far = [], sp = new THREE.Sphere(), PT = [];
  for (const o of parts) { const gid = mesh.addGeometry(G(o)), id = mesh.addInstance(gid); PT.push({ tab: o.tab, i0: mesh._geometryInfo[gid].indexStart, far: o.tier ? ROOF_DIST[1][1] + 4 : 0 }); if (o.tier) { mesh.getBoundingSphereAt(mesh.getGeometryIdAt(id), sp); far.push({ id, c: sp.center.clone(), r: sp.radius, on: true }); } }
  // 2、3 近处的细节：大数组后面预留 SLOT 个位子，走近哪栋才现做哪栋（自己写进去；three 自带的 setGeometryAt 会一格一格补零，太慢）
  const slots = [], BG = mesh.geometry; { const m0 = new Mesher(4, 6); m0.house(plans[0].h); m0.poly([[0, 0, 0], [0.01, 0, 0], [0, 0, 0.01]], 0); const g0 = m0.geo(); for (let k = 0; k < SLOT; k++) { const gid = mesh.addGeometry(g0), id = mesh.addInstance(gid), f = mesh._geometryInfo[gid]; mesh.setVisibleAt(id, false); slots.push({ gid, id, p: null, v0: nv + 200 + k * SV, i0: ni + 200 + k * SI, f }); } }
  if (clump) clump.batch(mesh, PT, { slots: () => slots.filter((s) => s.p).map((s) => s.f2) });
  const AK = { position: 'p', normal: 'n', aU: 'u', aE: 'e', aK: 'k', aC: 'c', aD: 'd' };
  function fill(s, p) {
    detail(p); const { nv: n, ni: m } = MD; for (const k in AK) { const at = BG.attributes[k], z = at.itemSize; at.array.set(MD.A[AK[k]].subarray(0, n * z), s.v0 * z); at.addUpdateRange(s.v0 * z, n * z); at.needsUpdate = true; }
    const I = BG.index, J = I.array; for (let i = 0; i < m; i++) J[s.i0 + i] = MD.I[i] + s.v0; I.addUpdateRange(s.i0, m); I.needsUpdate = true;
    const h = p.h; Object.assign(s.f, { vertexStart: s.v0, vertexCount: n, indexStart: s.i0 + MD.shade, indexCount: m - MD.shade, start: s.i0 + MD.shade, count: m - MD.shade, boundingBox: null, boundingSphere: new THREE.Sphere(new THREE.Vector3(h.x, h.top + p.H / 2, h.z), Math.hypot(h.w, h.d, p.H + 2) / 2 + 1.2) }); s.f2 = { start: s.i0 + MD.shade, count: m - MD.shade, tail: Math.min(m, MD.tail) - MD.shade, sh0: s.i0, sh: MD.shade, r2: ROOF_DIST[2][1] + 0.5, r3: ROOF_DIST[3][1] + 0.5, sphere: s.f.boundingSphere };
  }
  const MD = new Mesher(SV, SI), sizes = []; let big = 0;
  function detail(p) {
    MD.reset(); const look = setHouse(MD, p); roofDetail(MD, p, look, feats(MD, p, look)); big = Math.max(big, MD.nv); if (sizes.length < 2000) sizes.push(MD.nv); if (MD.nv > SV || MD.ni > SI) { let k = Math.min(MD.ni, SI); while (k > 0) { let m = 0; for (let j = k - 3; j < k; j++) m = Math.max(m, MD.I[j]); if (m < SV) break; k -= 3; } MD.ni = k; MD.nv = Math.min(MD.nv, SV); stat.cut = (stat.cut || 0) + 1; } return MD;
  }
  const last = new THREE.Vector3(1e9, 0, 0), held = new Map(), R1 = ROOF_DIST[2][1]; let queue = [];
  function update(cam) {
    const c = cam.position, mv = c.distanceTo(last), jump = mv > 25;
    if (mv > 2.5) {
      last.copy(c); for (const b of far) { const on = c.distanceTo(b.c) - b.r < ROOF_DIST[1][1] + 4; if (on !== b.on) { b.on = on; mesh.setVisibleAt(b.id, on); } }
      const L = []; for (const p of plans) { const h = p.h, d = Math.hypot(Math.max(0, Math.abs(c.x - h.x) - 5), Math.max(0, Math.abs(c.z - h.z) - 5), Math.max(0, h.top - 1 - c.y, c.y - h.top - p.H)); if (d < R1 + 14) L.push([d, p]); }
      L.sort((a, b) => a[0] - b[0]); if (L.length > SLOT) L.length = SLOT; const want = new Set(L.map((q) => q[1]));
      for (const s of slots) if (s.p && !want.has(s.p)) { held.delete(s.p); s.p = null; mesh.setVisibleAt(s.id, false); }
      queue = L.filter((q) => !held.has(q[1])).map((q) => q[1]).reverse();
    }
    const t = performance.now(); let n = 0;
    while (queue.length && (jump || performance.now() - t < 1.3 || !n)) { const p = queue.pop(), s = slots.find((q) => !q.p); if (!s) break; fill(s, p); mesh.setVisibleAt(s.id, true); s.p = p; held.set(p, s); n++; }
  }
  stat.ms = Math.round(performance.now() - t0); stat.verts = nv; stat.blocks = blocks;
  window.__roofs = () => { const c = {}, t = {}, z = {}; for (const p of plans) { c[p.shape] = (c[p.shape] || 0) + 1; t[p.tile] = (t[p.tile] || 0) + 1; z[p.zone] = (z[p.zone] || 0) + 1; } return { ...stat, n: plans.length, shapes: c, tiles: t, zones: z, turrets: plans.filter((p) => p.tur).length, chims: plans.reduce((a, p) => a + p.chim.length, 0), dorm: plans.reduce((a, p) => a + p.dorm.length, 0), over: Math.max(...plans.filter((p) => p.zone === 'avenue').map((p) => p.H - p.old)), held: held.size, sizes: sizes.slice().sort((a, b) => a - b).filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 8)) === 0), queue: queue.length, big }; };
  window.__roofAt = (x, z) => { let b = null, m = 1e9; for (const p of plans) { const d = Math.hypot(p.h.x - x, p.h.z - z); if (d < m) { m = d; b = p; } } return { i: b.i, shape: b.shape, tile: b.tile, tone: b.tone, fin: b.fin0, H: b.H, old: b.old, w: b.h.w, d: b.h.d, top: b.h.top, yaw: b.h.yaw, x: b.h.x, z: b.h.z, dorm: b.dorm.length && b.dorm[0].type, chim: b.chim.map((c) => c.type), tur: b.tur && b.tur.kind }; };
  return { mesh, update, detail, stat, plans, PT };
}
// 山墙的打扮：阶梯山墙 / 石压顶、一两扇阁楼小窗
function gableDress(M, p, g, look) {
  if (!g.cross && g.q.inner === g.sx) return;
  const kind = g.low || g.cross ? (g.cross && p.fin0 !== 'board' ? 'cope' : 'board') : p.fin0, q = g.q; M.frame(q);
  // 统一成「离中线 t、高 y、往外 o」的写法
  const X = g.cross ? (t, y, o) => [g.xc + t * g.sg, y, g.z + g.sg * o] : (t, y, o) => [g.x + g.sx * o, y, -g.sx * t], n = g.cross ? [0, 0, g.sg] : [g.sx, 0, 0], T = g.cross ? [g.sg, 0, 0] : [0, 0, -g.sx], w = g.hw, H = g.H, keep = M.col, tc = trimCol(look);
  if (kind === 'step' && H > 1.6) {
    const N = Math.max(3, Math.min(7, Math.round(H / 0.72))), th = 0.36, tp = 0.42; M.col = look.wc; let prev = 0;
    for (let k = 0; k <= N; k++) {   // 每一级一条横带
      const y1 = k < N ? ((k + 1) / N) * (H - 0.3) + 0.42 : H + tp + 0.34, hw = k < N ? w * (1 - (k / N) * 0.93) + 0.02 : w * 0.07 + 0.16, o = 0.055; M.col = look.wc;
      M.poly([X(-hw, prev, o), X(hw, prev, o), X(hw, y1, o), X(-hw, y1, o)], look.wm, { n, u0: X(0, 0, 0), v0: prev }); M.poly([X(-hw, prev, o - th), X(hw, prev, o - th), X(hw, y1, o - th), X(-hw, y1, o - th)], look.wm === S.timber ? S.plaster : look.wm, { n: mul(n, -1), u0: X(0, 0, 0), v0: prev });
      const nx = k + 1 <= N ? (k + 1 < N ? w * (1 - ((k + 1) / N) * 0.93) + 0.02 : w * 0.07 + 0.16) : 0;
      for (const s of [-1, 1]) { M.poly([X(s * hw, Math.max(0, prev - 0.7), o), X(s * hw, Math.max(0, prev - 0.7), o - th), X(s * hw, y1, o - th), X(s * hw, y1, o)], look.wm === S.timber ? S.plaster : look.wm, { n: mul(T, s) }); M.col = tc; const a = s * (hw + 0.05), b = s * Math.max(0, nx - 0.02); if (k < N) { const yt = y1 + 0.1; M.poly([X(a, yt, o + 0.05), X(b, yt, o + 0.05), X(b, yt, o - th - 0.05), X(a, yt, o - th - 0.05)], S.trim, {}); for (const [oo, m] of [[o + 0.05, 1], [o - th - 0.05, -1]]) M.poly([X(a, y1, oo), X(b, y1, oo), X(b, yt, oo), X(a, yt, oo)], S.trim, { n: mul(n, m) }); M.poly([X(a, y1, o + 0.05), X(a, y1, o - th - 0.05), X(a, yt, o - th - 0.05), X(a, yt, o + 0.05)], S.trim, { n: mul(T, s) }); } M.col = look.wc; }
      if (k === N) { M.col = tc; const c = X(0, y1 + 0.05, o - th / 2); M.box(c, mul(T, hw + 0.05), [0, 0.05, 0], mul(n, th / 2 + 0.05), S.trim, 'y-'); } prev = y1;
    }
  } else if (kind === 'cope') {   // 石压顶：顺着斜边一条厚石板，脚下一块托石
    const P = g.cross ? [[0, 0], [g.cross.g / 2, g.cross.H]] : q.P, hz = g.cross ? g.cross.g / 2 : q.Lz / 2, up = 0.17, o1 = 0.06, o2 = -0.3; M.col = tc;
    for (const s of [-1, 1]) for (let k = 0; k + 1 < P.length; k++) {
      const a = [s * (hz - P[k][0]), P[k][1]], b = [s * (hz - P[k + 1][0]), P[k + 1][1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nn = [((b[1] - a[1]) / L) * s, (hz - P[k][0] - (hz - P[k + 1][0])) / L], u = (q0) => [q0[0] + nn[0] * up, q0[1] + nn[1] * up], a1 = u(a), b1 = k + 2 === P.length ? [0, b[1] + up / Math.max(0.3, nn[1]) * 1.0] : u(b);
      M.poly([X(a1[0], a1[1], o1), X(b1[0], b1[1], o1), X(b1[0], b1[1], o2), X(a1[0], a1[1], o2)], S.trim, { n: add(mul(T, nn[0]), UP, nn[1]) }); M.poly([X(a[0], a[1] - 0.12, o1), X(b[0], b[1] - 0.12, o1), X(b1[0], b1[1], o1), X(a1[0], a1[1], o1)], S.trim, { n }); M.poly([X(a[0], a[1] - 0.05, o2), X(b[0], b[1] - 0.05, o2), X(b1[0], b1[1], o2), X(a1[0], a1[1], o2)], S.trim, { n: mul(n, -1) });
      if (!k) { M.poly([X(a[0], a[1] - 0.12, o1), X(a[0], a[1] - 0.12, o2), X(a1[0], a1[1], o2), X(a1[0], a1[1], o1)], S.trim, { n: mul(T, s) }); }
    }
  }
  M.col = keep;
  // 阁楼的小窗：窄的一扇，宽的两扇，够高再加一个小圆窗
  if (H > 1.5) {
    const st = p.seed % 5 < 2 ? 1 : 0, ww = g.cross ? Math.min(0.95, w * 0.62) : 0.8, hh = Math.min(1.25, H * 0.44), y = Math.max(g.cross ? 0.55 : 0.5, H * 0.16), n2 = !g.cross && w > 3.1 && (g.y ? g.y(w * 0.36 + 0.5) > y + hh + 0.3 : true) ? 2 : 1; if ((g.y ? g.y(n2 > 1 ? w * 0.34 + ww / 2 : ww / 2 + 0.1) : H) > y + hh * 0.9) for (let k = 0; k < n2; k++) win(M, X(n2 > 1 ? (k - 0.5) * w * 0.68 : 0, y, 0.08), T, UP, ww, hh, st, ((p.seed * 0.713 + k * 0.37 + (g.sx || 0) * 0.21) % 1 + 1) % 1);
    if (H > 3.6) win(M, X(0, H * 0.66 - 0.32, 0.08), T, UP, 0.62, 0.62, 2, ((p.seed * 0.331 + 0.2) % 1));
  }
}
const trimCol = () => { CC.set('#CBC3B3'); return [enc(CC.r), enc(CC.g), enc(CC.b)]; };
function turretWins(M, p) { const t = p.tur; M.frame(null); const a0 = Math.atan2(t.z, t.x); for (const k of [-1, 0, 1]) { const a = a0 + k * 0.63, n = [Math.cos(a), 0, Math.sin(a)], U = [Math.sin(a), 0, -Math.cos(a)]; win(M, [t.x + n[0] * (t.r * 1.0 + 0.02), t.yd * 0.26, t.z + n[2] * (t.r + 0.02)], U, UP, 0.52, t.yd * 0.52, 1, ((p.seed * 0.173 + k * 0.29) % 1 + 1) % 1); } }
// 尖饰、风向标（铁）
function finial(M, p, q, kind, detail) {
  M.rgb(0.022, 0.028, 0.036); const tips = [];
  if (q) { M.frame(q); const hz = q.Lz / 2, a = -q.Lx / 2 + inset(q.eL, hz), b = q.Lx / 2 - inset(q.eR, hz), y = q.H * (1 - q.sag * (1 - ((2 * a) / q.Lx) ** 2)); if (b - a < 1.2) tips.push([(a + b) / 2, y, 0]); else if (kind === 'vane') tips.push([a + 0.12, y, 0]); else tips.push([a + 0.08, y, 0], [b - 0.08, y, 0]); } else { M.frame(null); const t = p.tur; tips.push([t.x, t.yd - 0.1 + t.hc, t.z]); }
  for (const c of tips) {
    const h = kind === 'vane' ? 1.5 : q ? 0.72 : 0.95, r = 0.035; for (let k = 0; k < 3; k++) { const a = (k / 3) * 6.283, b = ((k + 1) / 3) * 6.283; M.poly([[c[0] + Math.cos(a) * r, c[1] - 0.12, c[2] + Math.sin(a) * r], [c[0] + Math.cos(b) * r, c[1] - 0.12, c[2] + Math.sin(b) * r], [c[0], c[1] + h, c[2]]], S.iron, { n: [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)] }); }
    const ball = (y, R) => { const T = [c[0], y + R, c[2]], B = [c[0], y - R, c[2]], m = [[R, 0], [0, R], [-R, 0], [0, -R]].map(([a, b]) => [c[0] + a, y, c[2] + b]); for (let k = 0; k < 4; k++) { const a = m[k], b = m[(k + 1) % 4], o = nrm([a[0] + b[0] - 2 * c[0], 0, a[2] + b[2] - 2 * c[2]]); M.poly([a, b, T], S.iron, { n: [o[0], 0.5, o[2]] }); M.poly([a, b, B], S.iron, { n: [o[0], -0.5, o[2]] }); } }; ball(c[1] + (kind === 'vane' ? 0.45 : 0.3), 0.075);
    if (kind === 'vane') { const y = c[1] + 1.02, A = 0.7 + (p.seed % 17) * 0.3, d = [Math.cos(A), 0, Math.sin(A)], at = (u, v) => [c[0] + d[0] * u, y + v, c[2] + d[2] * u], n = [-d[2], 0, d[0]]; M.poly([at(-0.62, -0.015), at(0.5, -0.015), at(0.5, 0.02), at(-0.62, 0.02)], S.iron, { n }); M.poly([at(0.46, -0.09), at(0.72, 0), at(0.46, 0.1)], S.iron, { n }); M.poly([at(-0.6, 0.0), at(-0.32, 0.0), at(-0.36, 0.2), at(-0.66, 0.24)], S.iron, { n }); M.poly([at(-0.2, 0.02), at(0.16, 0.02), at(0.24, 0.26), at(0.12, 0.34), at(-0.02, 0.16), at(-0.2, 0.3), at(-0.3, 0.2)], S.iron, { n }); }
  }
}
// 平顶露台：石板地、一圈矮墙和石栏杆；角上几盆绿的
function drawFlat(M, p, look, tier) {
  const w = p.h.w / 2 + 0.06, d = p.h.d / 2 + 0.06, R4 = [[[-w, d], [w, d], [0, 1]], [[w, -d], [-w, -d], [0, -1]], [[w, d], [w, -d], [1, 0]], [[-w, -d], [-w, d], [-1, 0]]]; M.frame(null); const tc = trimCol(look), t = 0.24;
  if (!tier) {
    M.color('#A79D8D'); M.poly([[-w, 0.1, -d], [-w, 0.1, d], [w, 0.1, d], [w, 0.1, -d]], S.deck, { u0: [0, 0, 0] });
    for (const [a, b, n] of R4) { const N = [n[0], 0, n[1]], o = (q, k, y) => [q[0] - n[0] * k * t, y, q[1] - n[1] * k * t]; M.col = look.wc; M.poly([o(a, 0, 0), o(b, 0, 0), o(b, 0, 0.36), o(a, 0, 0.36)], S.stone, { n: N }); M.poly([o(a, 1, 0), o(b, 1, 0), o(b, 1, 0.36), o(a, 1, 0.36)], S.stone, { n: mul(N, -1) }); M.col = tc; M.poly([o(a, 0, 0.36), o(b, 0, 0.36), o(b, 1, 0.36), o(a, 1, 0.36)], S.trim, {}); for (const [k, m] of [[-0.12, 1], [1.12, -1]]) M.poly([o(a, k, 0.88), o(b, k, 0.88), o(b, k, 1.02), o(a, k, 1.02)], S.trim, { n: mul(N, m) }); M.poly([o(a, -0.12, 1.02), o(b, -0.12, 1.02), o(b, 1.12, 1.02), o(a, 1.12, 1.02)], S.trim, {}); }
    if (p.hut) { const { ox, oz, a, b } = p.hut; M.col = look.wc; for (const [nx, nz, L, hh] of [[1, 0, b, a], [-1, 0, b, a], [0, 1, a, b], [0, -1, a, b]]) { const cx = ox + nx * hh / 2, cz = oz + nz * hh / 2; M.poly([[cx - nz * L / 2, 0, cz - nx * L / 2], [cx + nz * L / 2, 0, cz + nx * L / 2], [cx + nz * L / 2, 2.16, cz + nx * L / 2], [cx - nz * L / 2, 2.16, cz - nx * L / 2]], look.wm === S.timber ? S.plaster : look.wm, { n: [nx, 0, nz], u0: [cx, 0, cz], v0: 0 }); } }
    return;
  }
  for (const [a, b, n] of R4) { const N = [n[0], 0, n[1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(2, Math.round(L / 2.4)), o = (q, y) => [q[0] - n[0] * t / 2, y, q[1] - n[1] * t / 2]; M.col = tc; M.poly([o(a, 0.36), o(b, 0.36), o(b, 0.88), o(a, 0.88)], S.rail, { n: N, v0: 0 }); for (let k = 0; k <= m; k++) { const c = lerp([a[0], 0.72, a[1]], [b[0], 0.72, b[1]], k / m); M.box([c[0] - n[0] * t / 2, 0.72, c[2] - n[1] * t / 2], [0.19, 0, 0], [0, k % m ? 0.32 : 0.42, 0], [0, 0, 0.19], S.trim, 'y-'); } }
  if (p.hut) { const { ox, oz, a, b } = p.hut, s = oz > 0 ? -1 : 1; M.color('#4E5F6A'); M.poly([[ox - 0.45, 0.1, oz + s * (b / 2 + 0.03)], [ox + 0.45, 0.1, oz + s * (b / 2 + 0.03)], [ox + 0.45, 2.0, oz + s * (b / 2 + 0.03)], [ox - 0.45, 2.0, oz + s * (b / 2 + 0.03)]], S.wood, { n: [0, 0, s] }); void a; }
}

// 近处的细节（60 米内）：脊瓦一块块、檐沟、椽头、檐口一片片瓦、木风板、铅皮、窗框
function roofDetail(M, p, look, F) {
  const base = M.col, tc = trimCol(look), T = p.tile, tw = { slate: 0.29, slab: 0.46, clay: 0.18, red: 0.235, shingle: 0.17 }[T], th = { slate: 0.014, slab: 0.045, clay: 0.02, red: 0.035, shingle: 0.02 }[T], R = rng(880001 + p.i * 3), wood = p.seed % 3 ? [enc(0.1), enc(0.062), enc(0.04)] : [enc(0.055), enc(0.075), enc(0.1)];
  M.tier = 2;
  // 半圆的瓦 / 檐沟：沿 a→b，u＝拱顶朝哪
  const tube = (a, b, r0, r1, u, seg, half0, mat, e) => { const d = nrm(sub(b, a)), sd = nrm(crs(d, u)); let P0 = null; for (let k = 0; k <= seg; k++) { const g = -half0 + (2 * half0 * k) / seg, n = add(mul(sd, Math.sin(g)), u, Math.cos(g)), q = [add(a, n, r0), add(b, n, r1), n]; if (P0) M.poly([P0[0], q[0], q[1], P0[1]], mat, { n: add(P0[2], n), N: [P0[2], n, n, P0[2]], E: e ? [[0, e]] : NOE, U: sd }); P0 = q; } };
  // ---- 只给太阳影子用的（排最前面，2026-12-28）：屋檐、檐沟、木风板、脊瓦各一根长条，代替下面那一两千片 ----
  //   屋顶的瓦面是一张皮，晒得到的那一坡自己不投影子；地上影子的边就是靠这几根撑出来的。影子图一格 16 公分，看不出是不是一片片的
  for (const e of F.eave) {
    M.frame(e.q); const L = len(sub(e.b, e.a)), d = nrm(sub(e.b, e.a)), o = e.o, up = e.up, m = lerp(e.a, e.b, 0.5); if (L < 0.4) continue; const nn = nrm(add(mul(o, up[1]), UP, Math.hypot(up[0], up[2])));
    M.box(add(add(m, up, 0.1), nn, th * 0.9), mul(d, L / 2), mul(up, 0.14), mul(nn, th), S.wood); if (p.gut || e.j) M.box(add(add(m, o, -0.035), UP, -0.055), mul(d, L / 2), [0, 0.05, 0], mul(o, 0.02), S.wood); if (p.gut && !e.j) M.box(add(add(m, o, 0.075), UP, -0.084), mul(d, L / 2), [0, 0.039, 0], mul(o, 0.078), S.wood);
  }
  for (const v of F.verge) {
    const kind = v.cross ? (p.fin0 === 'board' ? 'board' : 'cope') : v.q.eL.t === 'j' ? 'board' : p.fin0; if (kind !== 'board') continue; M.frame(v.q); const L = len(sub(v.b, v.a)); if (L < 0.2) continue;
    const d = nrm(sub(v.b, v.a)), out = v.cross ? [0, 0, v.sg] : [v.sx, 0, 0], u = nrm(crs(d, out)), un = u[1] > 0 ? u : mul(u, -1), og = v.cross ? Math.max(0.1, Math.abs(v.zf) - p.h.d / 2) : v.q.og, c = lerp(v.a, v.b, 0.5);
    M.box(add(add(c, un, -0.07), out, 0.02), mul(d, L / 2 + 0.05), mul(un, 0.115), mul(out, 0.028), S.wood); M.box(add(add(c, un, -0.16), out, -og / 2), mul(d, L / 2), mul(un, 0.016), mul(out, og / 2 + 0.02), S.wood);
  }
  for (const r of F.ridge) { M.frame(r.q); const L = len(sub(r.b, r.a)); if (L > 0.3) { const d = nrm(sub(r.b, r.a)); M.box(lerp(r.a, r.b, 0.5), mul(d, L / 2), [0, 0.07, 0], mul(nrm(crs(d, UP)), 0.09), S.wood, 'y-'); } }
  for (const r of F.hip) { const L = len(sub(r.b, r.a)); if (L < 0.3) continue; M.frame(r.q); const d = nrm(sub(r.b, r.a)), u = nrm(sub(UP, mul(d, d[1]))); M.box(add(lerp(r.a, r.b, 0.5), u, 0.02), mul(d, L / 2), mul(u, 0.06), mul(nrm(crs(d, u)), 0.08), S.wood, 'x-x+'); }
  M.frame(null); for (const c of p.chim) M.box([c.x, c.y1 - 0.02, c.z], [c.a / 2 + 0.09, 0, 0], [0, 0.05, 0], [0, 0, c.b / 2 + 0.09], S.wood);
  M.shade = M.ni; M.col = base;
  const ridgeCol = () => { if (T === 'slate') return p.seed % 5 < 2 ? M.color('#8A5545') : M.color('#7E858C', 0.8); if (T === 'slab') return M.color('#8B8375'); if (T === 'shingle') return M.color('#6E655A'); M.col = base.map((v) => v * 0.94); return M; };
  const caps = (a, b, u, w) => { const L = len(sub(b, a)), n = Math.max(1, Math.round(L / 0.42)); for (let k = 0; k < n; k++) { ridgeCol(); const j = 0.88 + 0.24 * R(); M.col = M.col.map((v) => Math.min(255, v * j)); const p0 = lerp(a, b, k / n), p1 = lerp(a, b, Math.min(1, (k + 1.12) / n)); tube(add(p0, u, -0.055 + 0.02 * R()), add(p1, u, -0.075), w * 1.14, w * 0.95, u, 4, 1.35, T === 'shingle' ? S.wood : T === 'slate' && p.seed % 5 >= 2 ? S.lead : S.pot, E.eave); } };
  for (const r of F.ridge) { M.frame(r.q); caps(r.a, r.b, UP, 0.135); }
  for (const r of F.hip) { if (len(sub(r.b, r.a)) < 0.3) continue; M.frame(r.q); const d = nrm(sub(r.b, r.a)), u = nrm(sub(UP, mul(d, d[1]))); caps(r.a, r.b, u, 0.115); }
  for (const r of F.valley) { M.frame(r.q); M.color('#8A9198', 0.75); const d = nrm(sub(r.b, r.a)), hz = r.q.Lz / 2, n = nrm([0, hz, r.sg * r.q.H]), s = nrm(crs(d, n)); const a = add(r.a, n, 0.025), b = add(r.b, n, 0.025), o = mul(s, 0.17 * Math.sign(s[0] * r.sx)); M.poly([a, b, add(b, o), add(a, o)], S.lead, {}); }
  // 屋檐
  for (const e of F.eave) {
    M.frame(e.q); const L = len(sub(e.b, e.a)), d = nrm(sub(e.b, e.a)), o = e.o, up = e.up; if (L < 0.4) continue; const nn = nrm(add(mul(o, up[1]), UP, Math.hypot(up[0], up[2])));
    M.tier = 2; M.col = wood; const m = lerp(e.a, e.b, 0.5); if (p.gut || e.j) M.box(add(add(m, o, -0.035), UP, -0.055), mul(d, L / 2), [0, 0.05, 0], mul(o, 0.02), S.wood, 'x-x+z-y+');   // 封檐板
    if (p.gut && !e.j) { M.color(p.seed % 4 ? '#5D646B' : '#6E8F82', 0.7); const a = add(add(e.a, o, 0.075), UP, -0.045), b = add(add(e.b, o, 0.075), UP, -0.045); tube(a, b, 0.078, 0.078, [0, -1, 0], 4, 1.57, S.lead); M.tier = 3; for (let x = 0.4; x < L; x += 0.95) { const q = add(e.a, d, x); M.box(add(add(q, o, 0.07), UP, -0.092), mul(d, 0.014), [0, 0.045, 0], mul(o, 0.086), S.iron, 'z-y+'); } }
    else if (!p.gut && !e.j) { M.tier = 2; const hp = e.q.eL.t === 'h' || e.q.eR.t === 'h' ? p.ov + 0.12 : 0.1, n = Math.max(2, Math.round((L - 2 * hp) / 0.62) + 1), l = (p.ov * 0.9) / Math.max(0.35, Math.hypot(up[0], up[2])); for (let k = 0; k < n; k++) M.box(add(add(add(e.a, d, hp + (k / (n - 1)) * (L - 2 * hp)), up, l / 2 + 0.03), nn, -0.075), mul(d, 0.05), mul(up, l / 2), mul(nn, 0.062), S.wood, 'y+z+'); }
  }
  // 山墙的木风板
  M.tier = 2;
  for (const v of F.verge) {
    const kind = v.cross ? (p.fin0 === 'board' ? 'board' : 'cope') : v.q.eL.t === 'j' ? 'board' : p.fin0; if (kind !== 'board') continue; M.frame(v.q); const L = len(sub(v.b, v.a)); if (L < 0.2) continue;
    const d = nrm(sub(v.b, v.a)), out = v.cross ? [0, 0, v.sg] : [v.sx, 0, 0], u = nrm(crs(d, out)), un = u[1] > 0 ? u : mul(u, -1); M.col = p.seed % 4 === 0 ? tc : wood; M.box(add(add(lerp(v.a, v.b, 0.5), un, -0.07), out, 0.02), mul(d, L / 2 + 0.05), mul(un, 0.115), mul(out, 0.028), S.wood, 'x-');
    { const og = v.cross ? Math.max(0.1, Math.abs(v.zf) - p.h.d / 2) : v.q.og; M.col = wood; M.box(add(add(lerp(v.a, v.b, 0.5), un, -0.16), out, -og / 2), mul(d, L / 2), mul(un, 0.016), mul(out, og / 2 + 0.02), S.wood, 'x-x+'); }
    M.col = base; M.box(add(add(lerp(v.a, v.b, 0.5), un, 0.025), out, -0.03), mul(d, L / 2 + 0.03), mul(un, 0.022), mul(out, 0.1), T === 'shingle' ? S.wood : S.lead, 'x-x+y-', TPL);
  }
  // 烟囱：帽石、铅皮、陶管的口
  for (const c of p.chim) {
    const [hex] = chimLook(p, c); M.frame(null); M.tier = 2; M.color('#CFC8BA'); M.box([c.x, c.y1 - 0.02, c.z], [c.a / 2 + 0.09, 0, 0], [0, 0.05, 0], [0, 0, c.b / 2 + 0.09], S.trim); M.box([c.x, c.y1 - 0.34, c.z], [c.a / 2 + 0.05, 0, 0], [0, 0.045, 0], [0, 0, c.b / 2 + 0.05], S.trim); void hex; pots(M, p, c, 9, true);
    M.color('#8A9198', 0.72); for (const [nx, nz, a, h2] of [[1, 0, c.b, c.a], [-1, 0, c.b, c.a], [0, 1, c.a, c.b], [0, -1, c.a, c.b]]) {   // 铅皮贴着屋顶绕一圈
      const at = (s, o, y) => { const x = c.x + nx * (h2 / 2 + o) - nz * s * a / 2, z = c.z + nz * (h2 / 2 + o) + nx * s * a / 2; return [x, p.y(x, z) + y, z]; }, k = 1 + 0.22 / a; const A = at(-1, 0.012, 0.17), B = at(1, 0.012, 0.17), C = at(1, 0.012, -0.03), D = at(-1, 0.012, -0.03); if (A[1] < 0.3 || B[1] < 0.3) continue; M.poly([D, C, B, A], S.lead, { n: [nx, 0, nz] }); M.poly([at(-k, 0.13, 0.03), at(k, 0.13, 0.03), at(k, 0, 0.03), at(-k, 0, 0.03)], S.lead, {}); }
  }
  // 老虎窗、山墙窗的窗框和窗台（凸出来）
  for (const d of p.dorm) { if (d.type === 'brow') continue; const q = d.q, hz = q.Lz / 2, zf = d.sg * (hz - d.sf), w = d.wd; M.frame(q); M.col = tc; const zo = zf + d.sg * 0.05, yy = d.type === 'wall' ? d.y0 + 0.5 : d.y0 + 0.13; M.box([d.x, yy - 0.03, zo + d.sg * 0.02], [w * (d.type === 'wall' ? 0.4 : 0.46), 0, 0], [0, 0.035, 0], [0, 0, 0.09], S.trim, d.sg > 0 ? 'z-' : 'z+');
    if (d.type === 'gable' || d.type === 'wall') { const yR = d.y0 + d.hf + d.hr + 0.04, k = d.hr / (w / 2), o = (d.type === 'wall' ? 0.08 : 0.16) + 0.015; for (const sx of [-1, 1]) { const a = [d.x + sx * (w / 2 + 0.14), yR - (w / 2 + 0.14) * k, zf + d.sg * o], b = [d.x, yR, zf + d.sg * o], dd = nrm(sub(b, a)), un = [-dd[1] * sx * -1, Math.abs(dd[0]), 0]; M.box(add(lerp(a, b, 0.5), un, -0.045), mul(dd, len(sub(b, a)) / 2 + 0.02), mul(un, 0.052), [0, 0, 0.022], d.type === 'wall' ? S.trim : S.wood, d.sg > 0 ? 'z-' : 'z+'); } if (d.type === 'wall') M.box([d.x, yR + 0.12, zf + d.sg * 0.04], [0.07, 0, 0], [0, 0.17, 0], [0, 0, 0.07], S.trim, 'y-'); } }
  // 露台的石栏杆柱（真的一根根）
  if (p.flat) { const w = p.h.w / 2 - 0.06, d = p.h.d / 2 - 0.06; M.frame(null); M.col = tc; for (const [a, b] of [[[-w, d], [w, d]], [[w, -d], [-w, -d]], [[w, d], [w, -d]], [[-w, -d], [-w, d]]]) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 0.26); for (let k = 1; k < n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n; const pr = [[0.045, 0.36], [0.075, 0.5], [0.035, 0.72], [0.06, 0.88]]; for (let i = 0; i < 3; i++) for (let s = 0; s < 4; s++) { const g = (s / 4) * 6.283 + 0.785, g2 = g + 1.571, c1 = Math.cos(g), s1 = Math.sin(g), c2 = Math.cos(g2), s2 = Math.sin(g2), [r0, y0] = pr[i], [r1, y1] = pr[i + 1]; M.poly([[x + c2 * r0, y0, z + s2 * r0], [x + c1 * r0, y0, z + s1 * r0], [x + c1 * r1, y1, z + s1 * r1], [x + c2 * r1, y1, z + s2 * r1]], S.trim, { n: [c1 + c2, 0, s1 + s2], N: [[c2, 0, s2], [c1, 0, s1], [c1, 0, s1], [c2, 0, s2]] }); } } } }
  // 檐口第一排瓦：一片片真的有厚度、出头不齐（28 米内；排最后，位子不够时先少它）
  M.tail = M.ni; M.tier = 3; for (const e of F.eave) {
    M.frame(e.q); const L = len(sub(e.b, e.a)), d = nrm(sub(e.b, e.a)), o = e.o, up = e.up; if (L < 0.4) continue; const nn = nrm(add(mul(o, up[1]), UP, Math.hypot(up[0], up[2])));
    const n = Math.min(90, Math.floor(L / tw)); for (let k = 0; k < n; k++) { const w = L / n, j = 0.72 + 0.46 * R(), hu = (R() - 0.5) * 0.12, l = 0.13 + 0.02 * R(), out = 0.02 + 0.045 * R() ** 2, q = add(add(e.a, d, (k + 0.5) * w), up, l - out), c = add(q, nn, th * 0.9 + 0.006 * R()); M.col = base.map((v, i) => Math.min(255, v * Math.sqrt(j * (1 + (i - 1) * hu)))); M.box(c, mul(d, w * 0.485), mul(up, l), mul(add(nn, up, 0.04 * (R() - 0.5)), th), S[T], 'y+z-', TPL); }
  }
}
const TPL = { v0: 0.04, D: [0, 0, 0, 1] };   // D 第四个＝1：这一块本身就是一片瓦，不要再画瓦缝

// ---------- 材质：一种材质画全部（料号在顶点里）----------
// 提早编译用的假屋顶（跟真的同一种物件、同一个材质工厂）
export const earlyRoof = (U, half) => { const m = new THREE.BatchedMesh(1, 3, 3, roofMat(U, half)), g = new THREE.BufferGeometry(); for (const n of ['position', 'normal']) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(9), 3)); m.addGeometry(g); return m; };   // 要有法线，不然会编成另一支
function roofMat(U, half) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, NZ_U, U, { uRT: { value: ROOF_DIST.map((r) => new THREE.Vector2(...r)) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 aU; attribute vec4 aE; attribute vec4 aK; attribute vec4 aC; attribute vec4 aD;
varying vec3 vRW; varying vec3 vRN; varying vec2 vRU; varying vec4 vRE; flat varying vec4 vRK; varying vec3 vRC; flat varying vec4 vRD; flat varying float vRT;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vRW = transformed; vRN = normal; vRU = aU * 0.001; vRE = aE * 0.001; vRK = aK; vRC = aC.rgb * aC.rgb; vRT = floor(aC.a * 255.0 + 0.5); vRD = aD;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRW; varying vec3 vRN; varying vec2 vRU; varying vec4 vRE; flat varying vec4 vRK; varying vec3 vRC; flat varying vec4 vRD; flat varying float vRT;
uniform sampler2D uWN; uniform float uDayK; uniform vec3 uSkyC; uniform float uLit; uniform vec3 uLitC; uniform vec2 uRT[4]; uniform float uPK;
${PART_COV_GLSL}
${half ? '#define R_LOW 1' : ''}
${NZ_GLSL}
float rHash(vec2 p) { return nzH(p); }
float rNoise(vec2 p) { return nzN(p); }
float rLn(float d, float t, float w) { return 1.0 - smoothstep(t - 0.5 * w, t + 0.5 * w, d); }
// 一片瓦：第 row 排里 u 那里是哪一片、横着走到几成、离侧缝几米、下缘比整排高低多少。P＝一排几米高、一片几米宽、宽窄不一几成、下缘参差几成
struct RT { vec2 id; float fx; float dj; float eo; };
RT rTl(float row, float u, vec4 P, float rnd, float sd) {
  float x = u / P.y + 0.5 * mod(row, 2.0) + 0.31 * rHash(vec2(row, 3.0 + sd)), i = floor(x), f = x - i, a = P.z * (rHash(vec2(i, row + sd)) - 0.5), b = P.z * (rHash(vec2(i + 1.0, row + sd)) - 0.5);
  if (f < a) { i -= 1.0; f += 1.0; b = a; a = P.z * (rHash(vec2(i, row + sd)) - 0.5); } else if (f > 1.0 + b) { i += 1.0; f -= 1.0; a = b; b = P.z * (rHash(vec2(i + 1.0, row + sd)) - 0.5); }
  RT t; t.id = mod(vec2(i, row + sd), 289.0); t.fx = (f - a) / (1.0 + b - a); t.dj = min(f - a, 1.0 + b - f) * P.y; float q = t.fx - 0.5; t.eo = P.w * (rHash(t.id + 11.0) - 0.5) + rnd * q * q; return t; }
// 远处的花纹：瓦片放大 s 倍（真的一片片淡掉以后换大一号的，远远看还是有深有浅）
vec3 rFar(vec2 q, float s, vec4 P, vec2 px, float sd, float am) {
  vec2 z = P.yx * s; float row = floor(q.y / z.y), uu = q.x / z.x + 0.5 * mod(row, 2.0) + 0.37 * rHash(vec2(row, 3.0)); vec2 f = fract(vec2(uu, q.y / z.y)), w = px / z;
  float lv = 1.0 - smoothstep(0.1, 0.1 + w.y * 1.5, f.y), lu = 1.0 - smoothstep(0.03, 0.03 + w.x * 1.5, min(f.x, 1.0 - f.x)); vec2 id = mod(vec2(floor(uu) + sd, row), 289.0); float t1 = rHash(id), t2 = rHash(id + 57.0);
  return (1.0 + am * (t1 - 0.45)) * mix(vec3(1.06, 0.99, 0.96), vec3(0.95, 1.01, 1.05), t2) * mix(0.9, 1.07, smoothstep(0.1, 1.0, f.y)) * mix(1.0, 0.62, max(lv, lu * 0.6)); }
vec3 rJit = vec3(0.0); vec3 rEmi = vec3(0.0); float rRgh = 0.6, rMet = 0.0, rGls = 0.0, rShn = 0.0;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if (vRT > 0.5 && pIGN(gl_FragCoord.xy) >= pCov(length(vViewPosition), uRT[int(vRT + 0.5)])) discard;
{
  int M = int(vRK.x + 0.5); float sd = vRK.w, sf = sd / 255.0; vec3 N = normalize(vRN), Ux = normalize(vec3(N.z, 0.0, -N.x) + vec3(1e-5, 0.0, 0.0)), Vx = cross(N, Ux);
  vec2 q = vRU, pw = fwidth(vRU) + 1e-5; float px = max(pw.x, pw.y), dist = length(vViewPosition); vec3 c = vRC, Vw = normalize(cameraPosition - vRW);
  vec4 wn = texture2D(uWN, vec2(vRW.x + vRW.z * 0.7, vRW.y + vRW.z * 0.3) * 0.31), wg = texture2D(uWN, q * vec2(0.37, 0.045) + sf), wf = texture2D(uWN, q * 0.71 + sf * 3.0);
  vec4 ty = vec4(mod(vRK.y, 16.0), floor(vRK.y / 16.0), mod(vRK.z, 16.0), floor(vRK.z / 16.0));
  if (M < 5 || M == 9) {
    // ---- 瓦 ----
    vec4 P = M == 0 || M == 9 ? vec4(0.215, 0.28, 0.12, 0.05) : M == 1 ? vec4(0.33, 0.5, 0.42, 0.16) : M == 2 ? vec4(0.165, 0.172, 0.03, 0.05) : M == 3 ? vec4(0.31, 0.225, 0.03, 0.06) : vec4(0.17, 0.15, 0.36, 0.2);
    float th = M == 0 || M == 9 ? 0.012 : M == 1 ? 0.034 : M == 2 ? 0.015 : M == 3 ? 0.03 : 0.014, rnd = M == 2 ? 1.0 : 0.0, am = M == 0 || M == 9 ? 0.2 : M == 1 ? 0.26 : M == 2 ? 0.27 : M == 3 ? 0.26 : 0.25;
    float one = step(0.5, vRD.w); vec2 w = pw / P.yx; float fade = 1.0 - smoothstep(0.22, 0.6, max(w.x, w.y)), fin = 1.0 - smoothstep(0.02, 0.07, px); fade *= 1.0 - one;
    if (fin > 0.0) q.y += 0.012 * (rNoise(vec2(q.x * 0.9, sd)) - 0.5) * fin; float vv = q.y / P.x;
    float rV = clamp(dot(Vw, Vx) / max(dot(Vw, N), 0.22), -3.0, 3.0); vec3 tile = vec3(1.0); float gloss = 0.0;
    vec3 Lw = normalize((vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz); float sn = dot(Lw, N), sh = th * (0.35 + clamp(dot(Lw, Vx) / max(sn, 0.12), 0.0, 3.5));
    if (fade > 0.002) {
      float row = floor(vv), fy = vv - row, wob = 0.0; RT t = rTl(row, q.x, P, rnd, sd), up;
      if (M == 3) wob = 0.05 * cos(6.2832 * t.fx);
      if (fy < t.eo + wob) { up = t; row -= 1.0; t = rTl(row, q.x, P, rnd, sd); } else up = rTl(row + 1.0, q.x, P, rnd, sd);
      float dB = (vv - row - t.eo - wob) * P.x, dU = (row + 1.0 + up.eo + wob - vv) * P.x, t1 = rHash(t.id + 5.0), t2 = rHash(t.id + 57.0), t3 = rHash(t.id + 91.0), py = pw.y;
      tile = vec3(1.0 + am * (t1 - 0.45));
      if (M == 0 || M == 9) tile *= mix(vec3(1.05, 0.98, 1.03), vec3(0.94, 1.02, 1.0), t2) * (t3 > 0.972 ? 1.18 : t3 < 0.05 ? 0.8 : 1.0);
      else if (M == 1) tile *= mix(vec3(1.06, 1.0, 0.92), vec3(0.94, 0.98, 1.05), t2) * (0.86 + 0.28 * wf.b);
      else if (M < 4) tile *= mix(vec3(1.1, 1.0, 0.9), vec3(0.88, 0.94, 1.04), t2) * (t3 > 0.965 ? vec3(1.17, 1.1, 1.03) : t3 < 0.07 ? vec3(0.74, 0.75, 0.79) : vec3(1.0));
      else tile *= mix(vec3(1.05, 1.0, 0.94), vec3(0.94, 0.99, 1.05), t2) * (0.72 + 0.56 * texture2D(uWN, vec2(q.x * 7.0, q.y * 0.35 + t1)).a) * (t3 > 0.96 ? vec3(1.14, 1.06, 0.97) : vec3(1.0));
      float butt = th * max(0.0, -rV), eb = rLn(dB, butt, py) * step(0.0005, butt + py), sd2 = rLn(dU, sh * step(0.0, sn) + th * 0.35, py + 0.004), jt = rLn(t.dj, M == 1 ? 0.009 : 0.0045, pw.x), hiL = rLn(abs(dB - butt - 0.006), 0.006, py + 0.002) * fin;
      vec3 k = vec3(mix(0.9, 1.08, smoothstep(0.0, P.x, dB))); k *= mix(1.0, 0.5, sd2) * mix(1.0, 0.5, jt * (1.0 - eb)) * (1.0 + 0.3 * hiL * (1.0 - jt)) * mix(1.0, 0.72, eb); tile *= k;
      gloss = t2; float slip = step(0.9965, rHash(t.id + 33.0)) * step(0.45, 1.0 - dB / P.x); tile = mix(tile, vec3(0.32), slip * fin);   // 缺了一角、滑掉的瓦：露出底下的黑
      vec2 tl = (vec2(t1, t3) - 0.5) * (M == 1 ? 0.2 : M == 4 ? 0.15 : M == 0 ? 0.07 : 0.09); rJit = (Ux * tl.x + Vx * (tl.y - 0.03)) * (1.0 - eb) + (-Vx * 1.1) * eb * fin;
      if (M == 3) rJit += Ux * sin(6.2832 * t.fx) * 0.4 * (1.0 - eb); if (M == 1) rJit += (Ux * (wf.b - 0.5) + Vx * (wf.a - 0.5)) * 0.5 * fin; if (M == 4) rJit += Ux * (texture2D(uWN, vec2(q.x * 7.0, q.y * 0.35)).a - 0.5) * 0.4 * fin;
      if (M == 3) tile *= 0.86 + 0.16 * (0.5 + 0.5 * cos(6.2832 * t.fx)); 
#ifndef R_LOW
      if (fin > 0.01) { vec4 gr = textureLod(uWN, q * (M == 1 ? 1.7 : 2.6) + vec2(t1, t3) * 7.0, clamp(log2(px * 700.0), 0.0, 5.0)), g2 = textureLod(uWN, q * 9.0 + vec2(t3, t2) * 5.0, clamp(log2(px * 2400.0), 0.0, 6.0)); tile *= 1.0 + fin * ((gr.b - 0.5) * 0.42 + (g2.a - 0.5) * 0.3); rJit += fin * (Ux * (gr.a - 0.5 + 0.6 * (g2.b - 0.5)) + Vx * (gr.b - 0.5 + 0.6 * (g2.a - 0.5))) * (M == 0 ? 0.3 : 0.4); gloss = mix(gloss, gr.a, 0.4 * fin); }
#endif
      rJit *= fade; gloss = mix(t2, gloss, 0.5);
    }
    float lodF = max(0.0, log2(max(w.x, w.y) / 0.25)), l0 = floor(lodF); vec3 tF = vec3(0.95);
    if (fade < 0.998) { float fk = smoothstep(0.5, 1.0, fract(lodF)); tF = rFar(q, exp2(l0), P, pw, sd, am); if (fk > 0.0) tF = mix(tF, rFar(q, exp2(l0 + 1.0), P, pw, sd, am), fk); tF = mix(vec3(0.95), tF, 1.0 - smoothstep(0.45, 1.1, px)); }
    { float g1 = rNoise(q * vec2(0.36, 0.3) + sd * 3.1), g2 = rNoise(q * vec2(1.15, 0.8) + sd); c *= (0.74 + 0.36 * g1 + 0.18 * g2) * mix(vec3(1.05, 1.0, 0.95), vec3(0.95, 1.0, 1.05), g2); }   // 成片的深浅
    c *= mix(mix(tF, vec3(1.0), one), tile, fade);
    rRgh = M == 0 || M == 9 ? mix(0.54, mix(0.47, 0.62, gloss), fade) : M == 1 ? 0.84 : M == 2 ? mix(0.72, mix(0.6, 0.82, gloss), fade) : M == 3 ? 0.78 : 0.82; rShn = M == 0 || M == 9 ? 1.0 : M == 2 ? 0.45 : 0.3;
    // ---- 旧了：雨痕、褪色、青苔、地衣 ----
    float pp = fwidth(vRW.x) + fwidth(vRW.z), kb = 1.0 - smoothstep(1.2, 5.0, pp), yy = q.y, mw = M == 3 ? 1.0 : M == 1 ? 0.8 : M == 4 ? 0.75 : M == 2 ? 0.55 : 0.36;
    vec4 n1 = texture2D(uWN, vRW.xz * 0.033 - vRW.y * 0.02); float b2 = n1.b, b3 = wn.a; c *= mix(vec3(1.0), M == 2 || M == 3 ? vec3(0.76, 0.78, 0.82) : vec3(0.84, 0.85, 0.88), smoothstep(0.5, 0.85, b2) * 0.75 * kb); c *= 1.0 + (b3 - 0.5) * 0.3 * kb;
    c *= 1.0 + (wg.b - 0.5) * 0.34 * kb + (wf.a - 0.5) * 0.16 * fade;
    { float nth = 0.5 - 0.5 * N.z, dm = n1.a, kM = smoothstep(0.62 - 0.2 * mw, 0.95 - 0.2 * mw, dm * 0.55 + 0.3 * exp(-mix(yy, 0.9, one) * 0.55) + 0.24 * nth); vec2 mq = vec2(q.x, q.y * 1.2); if (kM * kb > 0.02) { vec4 m1 = texture2D(uWN, mq * 0.42 + sf); float c1 = m1.b, c2 = m1.a, nr = 1.0 - smoothstep(0.008, 0.03, pp), c3 = 0.5; if (nr > 0.0) c3 = texture2D(uWN, mq * 2.9 + 0.3).b * 0.6 + texture2D(uWN, mq * 9.7).a * 0.4;
      float ms = smoothstep(0.6 - 0.02 * nr, 0.74 - 0.05 * nr, c1 * 0.55 + c2 * 0.33 + 0.05 + (kM - 0.5) * 0.46 * (0.7 + 0.5 * mw) + (c3 - 0.5) * 0.18 * nr) * kb * mix(0.6, 1.0, fade);
      c = mix(c, mix(vec3(0.055, 0.066, 0.02), vec3(0.15, 0.155, 0.055), c2 * 0.8 + 0.25 * wf.a) * (1.0 + (c3 - 0.5) * 0.9 * nr), ms * 0.8); rJit += Vx * 0.4 * (c2 - 0.5) * ms * fade; rRgh = mix(rRgh, 0.95, ms); rShn *= 1.0 - ms; }
      if (pp < 0.12) { float lk = 1.0 - smoothstep(0.03, 0.12, pp), l1 = smoothstep(0.85, 0.92, rNoise(mq * 15.0 + 51.0) * 0.72 + 0.36 * wf.b) * lk * (M == 0 ? 0.55 : 1.0); c = mix(c, mix(vec3(0.36, 0.36, 0.29), vec3(0.36, 0.26, 0.09), step(0.55, sf)), l1 * (0.35 + 0.3 * mw)); } }
    // ---- 边：脊瓦、斜脊、铅皮斜沟、压边、屋檐 ----
    float kc = 1.0 - smoothstep(1.6, 3.6, px); vec3 rc = M == 0 ? (mod(sd, 5.0) < 2.0 ? vec3(0.235, 0.095, 0.062) : vec3(0.19, 0.2, 0.215)) : M == 1 ? vec3(0.27, 0.24, 0.19) : M == 4 ? vec3(0.16, 0.135, 0.11) : vRC * 0.85;
    if (vRK.y + vRK.z > 0.5 && min(min(vRE.x, vRE.y), min(vRE.z, vRE.w)) < 2.3 + px) for (int i = 0; i < 4; i++) { float t = ty[i], d = vRE[i]; if (t < 0.5 || d > 2.3 + px) continue;
      if (t < 2.5) { float g = rLn(d, t < 1.5 ? 0.17 : 0.14, max(px, 0.004)); float jn = rLn((0.5 - abs(fract((t < 1.5 ? q.x : q.y * 1.4) / 0.42) - 0.5)) * 0.42, 0.012, px); c = mix(c, rc * (0.82 + 0.36 * wf.b) * (1.0 - 0.35 * jn * (1.0 - smoothstep(0.05, 0.2, px))), g * kc * (M == 9 ? 0.0 : 1.0)); if (t < 1.5) c *= 1.0 + 0.24 * smoothstep(0.55, 0.8, wg.a) * (1.0 - smoothstep(0.2, 2.2, d)) * kc * (1.0 - g); rJit *= 1.0 - g; }
      else if (t < 3.5) { float g = rLn(d, 0.13, max(px, 0.004)); c = mix(c, vec3(0.58, 0.55, 0.49) * (0.86 + 0.28 * wf.b), g * kc); rJit *= 1.0 - g; }
      else if (t < 4.5) { float g = rLn(d, 0.07, max(px, 0.004)); c = mix(c, vec3(0.1, 0.066, 0.042), g * kc); }
      else if (t < 6.5) { float g = rLn(d, t < 5.5 ? 0.09 : 0.13, max(px, 0.004)), g2 = rLn(d, 0.3, 0.1); c *= 1.0 - 0.25 * g2 * kc; c = mix(c, vec3(0.135, 0.145, 0.16) * (0.8 + 0.4 * wf.b), g * kc); rRgh = mix(rRgh, 0.45, g); rJit *= 1.0 - g; }
      else if (t < 7.5) c *= 1.0 - 0.3 * kc * (1.0 - smoothstep(0.0, 0.1 + 0.8 * px, d));
      else if (t > 9.5) { float g = rLn(d, 0.1, max(px, 0.004)); c = mix(c, vec3(0.22, 0.235, 0.255) * (0.8 + 0.4 * wf.b), g * kc); rJit *= 1.0 - g; }
    }
    // ---- 远处画的老虎窗（340 米外真的那些都不画了）----
    float kD = vRD.x > 0.5 ? (1.0 - pCov(dist, uRT[1])) * (1.0 - smoothstep(0.95, 1.6, px)) : 0.0;
    if (kD > 0.01) { float nD = mod(vRD.x, 16.0), sp = max(vRD.y / 20.0, 0.01), jd = clamp(floor(vRU.x / sp + 0.5 * (nD - 1.0) + 0.5), 0.0, nD - 1.0), qx = abs(vRU.x - (jd - 0.5 * (nD - 1.0)) * sp), qy = vRU.y - vRD.z / 20.0, e = 0.25 * min(px, 1.0);
      float bd = rLn(qx, 0.56 + e, pw.x) * rLn(abs(qy + 0.1), 0.62 + e, pw.y), hd = rLn(qx, 0.72 + e, pw.x) * rLn(abs(qy - 0.75), 0.24 + e, pw.y), wd = rLn(qx, 0.33 + 0.5 * e, pw.x) * rLn(abs(qy + 0.1), 0.42 + 0.4 * e, pw.y);
      c = mix(c, c * 0.6, hd * kD); c = mix(c, vec3(0.56, 0.53, 0.47), bd * kD); c = mix(c, vec3(0.03, 0.045, 0.07), wd * kD); rEmi += uLitC * wd * kD * step(rHash(vec2(jd + sd, sd * 3.0)), uLit * 0.7); }
  } else if (M < 7) {
    // ---- 铜绿、铅皮：一条条立着的咬缝 ----
    float s = M == 5 ? 0.46 : 0.62, x = q.x / s + sf, f = abs(fract(x) - 0.5) * s, sm = rLn(0.5 * s - f, 0.014, pw.x) * (1.0 - smoothstep(0.12, 0.3, pw.x)); c *= (0.82 + 0.36 * wn.b) * (0.9 + 0.2 * rHash(vec2(floor(x), sd))) * (1.0 + 0.5 * sm);
    float st = smoothstep(0.45, 0.8, wg.a); if (M == 5) c = mix(c, vec3(0.13, 0.09, 0.06), smoothstep(0.62, 0.9, wn.a * 0.6 + st * 0.5) * 0.55); else c = mix(c, vec3(0.42, 0.44, 0.46), st * 0.22);
    rJit = Ux * sign(fract(x) - 0.5) * sm * 0.8 + (Ux * (wf.b - 0.5) + Vx * (wf.a - 0.5)) * 0.14; rRgh = M == 5 ? 0.55 : 0.42; rMet = M == 5 ? 0.15 : 0.3; rShn = 0.9; for (int i = 0; i < 4; i++) if (ty[i] > 6.5 && ty[i] < 7.5) c *= 1.0 - 0.45 * rLn(vRE[i], 0.03, max(px, 0.01));
  } else if (M == 7 || M == 13) {
    // ---- 石砌的山墙、烟囱 ----
    float H = M == 7 ? 0.36 : 0.27, row = floor(q.y / H + 64.0), bl = (M == 7 ? 0.62 : 0.42) * (0.75 + 0.7 * rHash(vec2(row, sd))), uu = q.x / bl + rHash(vec2(row + 5.0, sd)) + 64.0, du = (0.5 - abs(fract(uu) - 0.5)) * bl, dv = (0.5 - abs(fract(q.y / H) - 0.5)) * H, near = 1.0 - smoothstep(0.05, 0.16, px), t = rHash(vec2(floor(uu), row + sd));
    float seam = max(rLn(du, 0.012, pw.x * 1.5), rLn(dv, 0.012, pw.y * 1.5)); c = mix(c * 0.95, mix(c * (0.72 + 0.34 * t) * mix(vec3(1.04, 1.0, 0.94), vec3(0.95, 1.0, 1.05), rHash(vec2(t, 3.0))) * (0.86 + 0.28 * wf.b), c * vec3(0.56, 0.58, 0.61), seam * 0.9), near); if (M == 7) { vec4 r1 = texture2D(uWN, q * 1.35 + t * 5.0), r2 = texture2D(uWN, q * 4.7 + t * 3.0); float cr = (r1.b - 0.5) * 0.6 + (r2.a - 0.5) * 0.4, pt = step(0.9, t) * near;
      c *= (1.0 + cr * 0.62 * near) * mix(vec3(1.0), vec3(0.8, 0.81, 0.8), smoothstep(0.42, 0.8, wg.b)) * 0.94 * mix(1.0, 0.8, (1.0 - smoothstep(0.0, 0.05, min(du, dv))) * near); c = mix(c, c * vec3(0.78, 0.8, 0.84), pt);
      rJit += (Ux * (r1.a - 0.5 + 0.7 * (r2.b - 0.5)) + Vx * (r1.b - 0.5 + 0.7 * (r2.a - 0.5))) * 0.75 * near + (Ux * sign(fract(uu) - 0.5) * (1.0 - smoothstep(0.0, 0.035, du)) + Vx * sign(fract(q.y / H) - 0.5) * (1.0 - smoothstep(0.0, 0.035, dv))) * 0.55 * near; } rJit += (Ux * (t - 0.5) + Vx * (fract(t * 7.0) - 0.5)) * 0.1 * near + (Ux * (wf.b - 0.5) + Vx * (wf.a - 0.5)) * 0.35 * near; rRgh = 0.88;
    c *= 1.0 + (wn.b - 0.5) * 0.3;
  } else if (M == 14) {
    float H = 0.075, row = floor(q.y / H + 64.0), uu = q.x / 0.23 + 0.5 * mod(row, 2.0) + 64.0, near = 1.0 - smoothstep(0.02, 0.06, px), t = rHash(vec2(floor(uu), row + sd)), seam = max(rLn((0.5 - abs(fract(uu) - 0.5)) * 0.23, 0.005, pw.x * 1.5), rLn((0.5 - abs(fract(q.y / H) - 0.5)) * H, 0.005, pw.y * 1.5));
    c = mix(c * 1.05, mix(c * (0.7 + 0.65 * t), vec3(0.42, 0.38, 0.33), seam), near) * (0.85 + 0.3 * wn.b); rRgh = 0.86; rJit = (Ux * (t - 0.5) + Vx * (wf.b - 0.5)) * 0.14 * near;
  } else if (M == 8) {
    // ---- 木筋墙的山墙 ----
    float hk = sf; vec3 wd = (${GABLE_WOOD}) * (0.72 + 0.56 * texture2D(uWN, q.yx * vec2(0.4, 3.0)).a); float dE = 1e3; for (int i = 0; i < 4; i++) if (abs(ty[i] - 8.0) < 0.5) dE = min(dE, vRE[i]);
    float vP = abs(fract(q.x / 0.72 + 0.5) - 0.5) * 0.72, dg = abs(abs(q.x) * 0.9 - q.y * 0.62 - 0.4), tm = max(max(rLn(q.y, 0.18, pw.y), rLn(abs(q.y - 1.72), 0.08, pw.y)), max(rLn(vP, 0.062, pw.x) * (1.0 - smoothstep(0.2, 0.36, px)), rLn(dE, 0.24, px))); tm = max(tm, rLn(dg, 0.07, px) * step(q.y, 1.72)); c = mix(c * (0.9 + 0.16 * wf.b), wd, tm * (1.0 - smoothstep(0.7, 1.4, px))); rRgh = mix(0.92, 0.7, tm);
  } else if (M == 10 || M == 18) {
    // ---- 石条、压顶；露台的石板地 ----
    float jn = M == 10 ? rLn((0.5 - abs(fract(q.x / 0.82 + sf) - 0.5)) * 0.82, 0.007, pw.x) : 0.0; if (M == 18) { vec2 g = q / vec2(0.9, 0.6); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 e = (0.5 - abs(fract(g) - 0.5)) * vec2(0.9, 0.6); jn = max(rLn(e.x, 0.01, pw.x), rLn(e.y, 0.01, pw.y)); c *= 0.8 + 0.35 * rHash(floor(g)); }
    c *= (0.84 + 0.3 * wn.b) * (1.0 - 0.4 * jn * (1.0 - smoothstep(0.05, 0.16, px))); c = mix(c, c * vec3(0.66, 0.68, 0.6), smoothstep(0.55, 0.85, wn.a) * 0.6 * smoothstep(0.0, 0.6, N.y + 0.3)); rRgh = 0.85; rJit = (Ux * (wf.b - 0.5) + Vx * (wf.a - 0.5)) * 0.22 * (1.0 - smoothstep(0.02, 0.1, px));
  } else if (M == 11) { vec4 g = texture2D(uWN, q.yx * vec2(0.3, 4.0) + sf); c *= 0.7 + 0.6 * g.a; rRgh = 0.74; rJit = Vx * (g.a - 0.5) * 0.3 * (1.0 - smoothstep(0.01, 0.06, px)); }
  else if (M == 12) {
    // ---- 小窗：木框、窗棂、玻璃；夜里有的亮着 ----
    float B = vRE.x, Rr = vRE.y, Tt = vRE.z, Lf = vRE.w, W = Lf + Rr, H = B + Tt, x = Lf - 0.5 * W, st = ty.x - 1.0, sn2 = max(px, 0.002); float ed = min(min(Lf, Rr), min(B, Tt)); if (st > 1.5) ed = 0.5 * W - length(vec2(x, B - 0.5 * H)); else if (st > 0.5 && B > H - 0.5 * W) ed = 0.5 * W - length(vec2(x, B - H + 0.5 * W));
    if (ed < -0.5 * sn2) discard; float fr = rLn(ed, 0.07, sn2), kn = 1.0 - smoothstep(0.03, 0.1, px), mul0 = st > 1.5 ? max(rLn(abs(x), 0.018, sn2), rLn(abs(B - 0.5 * H), 0.018, sn2)) : max(rLn(abs(x), 0.028, sn2), rLn((0.5 - abs(fract(B / max(0.34, H / 3.0)) - 0.5)) * max(0.34, H / 3.0), 0.014, sn2) * kn); mul0 = max(mul0, rLn(abs(abs(x) - 0.25 * W), 0.012, sn2) * kn * step(0.62, W));
    vec3 fc = mod(sd, 7.0) < 4.0 ? vec3(0.66, 0.64, 0.58) : vec3(0.13, 0.17, 0.17); float lit = step(sf, uLit * 0.62) * step(0.001, uLit), gl = (1.0 - fr) * (1.0 - mul0); c = mix(vec3(0.025, 0.028, 0.03) * (0.7 + 0.6 * wf.b), fc * (0.85 + 0.3 * wf.a), 1.0 - gl); { float ch = rHash(vec2(sd, 6.0)), cv = max(step(ch, 0.5) * smoothstep(-sn2, sn2, abs(x) - W * (0.12 + 0.3 * (1.0 - B / H))), step(0.5, ch) * step(ch, 0.75) * smoothstep(-sn2, sn2, 0.5 * H - B)) * gl; c = mix(c, vec3(0.4, 0.38, 0.33) * (0.74 + 0.2 * sin(x * 75.0 + sd * 9.0) * (1.0 - smoothstep(0.015, 0.05, px))) * (0.6 + 0.4 * B / H), cv * 0.8); c += vec3(0.07, 0.05, 0.032) * uDayK * gl * (1.0 - cv) * smoothstep(0.5, 0.0, B / H); c *= 1.0 - 0.45 * gl * (1.0 - smoothstep(0.0, 0.06, ed - 0.07)); }   // 窗帘、屋里的地板、窗框压在玻璃上的暗边
    c *= 1.0 - 0.45 * rLn(Tt, 0.1, 0.05);
    float gr = 0.6 + 0.6 * smoothstep(0.0, 1.0, B / H) - 0.35 * smoothstep(0.24, 0.4, abs(x) / W); rEmi = uLitC * lit * gl * gr * (0.75 + 0.5 * rHash(vec2(sd, 2.0))) * 0.8; rGls = gl * (1.0 - 0.8 * lit); rRgh = mix(0.6, mix(0.3, 0.12, uDayK), gl); rJit = (Ux * (rHash(vec2(sd, 1.0)) - 0.5) + Vx * (rHash(vec2(sd, 4.0)) - 0.5)) * 0.08 * gl;
  } else if (M == 15) { c *= (0.8 + 0.4 * wn.b) * (1.0 - 0.45 * smoothstep(0.28, 0.6, q.y)); for (int i = 0; i < 4; i++) if (ty[i] > 6.5) c *= 1.0 - 0.4 * rLn(vRE[i], 0.012, max(px, 0.006)); rRgh = 0.78; rJit = (Ux * (wf.b - 0.5)) * 0.12; }
  else if (M == 16) { rRgh = 0.42; rMet = 0.35; c *= 0.8 + 0.4 * wn.b; }
  else if (M == 17) { c *= (0.88 + 0.2 * wf.b) * (1.0 + (wg.a - 0.5) * 0.22); float bd = rLn((0.5 - abs(fract(q.x / 0.19 + 0.5) - 0.5)) * 0.19, 0.004, pw.x) * step(sf, 0.6) * (1.0 - smoothstep(0.02, 0.07, px)); c *= 1.0 - 0.3 * bd; for (int i = 0; i < 4; i++) if (abs(ty[i] - 6.0) < 0.5) c *= 1.0 - 0.4 * rLn(vRE[i], 0.05, 0.2); rRgh = 0.86; }
  else if (M == 19) { float f = abs(fract(q.x / 0.26) - 0.5) * 0.26, h = q.y / 0.52, r = 0.035 + 0.035 * sin(clamp(h * 1.4, 0.0, 1.0) * 3.14159); if (pw.x < 0.13 && f > r + 0.5 * pw.x) discard; if (pIGN(gl_FragCoord.xy) < pCov(dist, uRT[2])) discard; if (pw.x >= 0.13) c *= 0.72; rRgh = 0.86; }
  if (M == 13 || M == 14) { for (int i = 0; i < 4; i++) if (ty[i] > 8.5 && ty[i] < 9.5) { float d = vRE[i]; c *= 1.0 - 0.5 * (1.0 - smoothstep(0.1, 1.3, d)) * (0.5 + 0.9 * wn.a); c = mix(c, vec3(0.52, 0.49, 0.43) * (0.85 + 0.3 * wf.b), rLn(d, 0.09, px) + rLn(abs(d - 0.36), 0.05, px)); c *= 1.0 - 0.35 * rLn(abs(d - 0.45), 0.04, max(px, 0.03)); } c *= mix(0.75, 1.0, smoothstep(0.35, 1.0, q.y)); }
  if (M == 7 || M == 8 || M == 9 || M == 17) { for (int i = 0; i < 4; i++) if (abs(ty[i] - 8.0) < 0.5) c *= 1.0 - 0.42 * (1.0 - smoothstep(0.05, 0.6, vRE[i])) * (1.0 - smoothstep(0.9, 1.7, px)); }
  if (!gl_FrontFacing) { if (M < 5) { float bw = 0.17, by = vRU.y / bw; vec4 g = texture2D(uWN, vec2(vRU.x * 0.35, vRU.y * 3.0)); c = vec3(0.125, 0.082, 0.052) * (0.7 + 0.6 * g.a) * (0.8 + 0.4 * rHash(vec2(floor(by), sd))) * (1.0 - 0.6 * rLn((0.5 - abs(fract(by) - 0.5)) * bw, 0.006, pw.y)); rJit = vec3(0.0); rRgh = 0.8; } else c *= 0.55; }   // 从街上仰看屋檐底下：一条条木板
  if (M < 7) rRgh = max(rRgh, 0.54 * (1.0 - uDayK));   // 夜里：月亮的反光摊开成一片银蓝，不要并成一块白
  diffuseColor.rgb = max(c, vec3(0.004));
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = rRgh;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = rMet;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * rJit);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += rEmi;
{ float nv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), fr = pow(1.0 - nv, 5.0); vec3 rw = (vec4(reflect(-normalize(vViewPosition), normal), 0.0) * viewMatrix).xyz; float sk = smoothstep(-0.1, 0.35, rw.y);
  totalEmissiveRadiance += rGls * mix(vec3(0.2, 0.19, 0.17) * uDayK * 0.8 + uSkyC * 0.12, uSkyC * 1.6, sk) * (0.09 + 0.9 * fr) + rGls * (1.0 - step(0.01, uDayK)) * vec3(0.006, 0.0095, 0.016) * (0.35 + 1.3 * sk); }`)
      .replace('#include <opaque_fragment>', `{ float nv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), g = pow(1.0 - nv, 3.0);
  outgoingLight += mix(vec3(0.009, 0.017, 0.032), vec3(0.075, 0.061, 0.037), g) * uDayK * min(vec3(1.0), diffuseColor.rgb * 1.6);
  outgoingLight += diffuseColor.rgb * uDayK * vec3(0.27, 0.26, 0.245) * (1.0 - smoothstep(-0.1, 0.45, dot(normal, directionalLights[0].direction)));   // 阴面：对面的墙、街道弹过来的光
  if (uDayK < 0.99 && rShn > 0.0) { vec3 wn9 = inverseTransformDirection(normal, viewMatrix); float lm = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)), up9 = smoothstep(-0.1, 0.85, wn9.y);
    outgoingLight += (1.0 - uDayK) * vec3(0.027, 0.041, 0.075) * (0.5 + 0.5 * rShn) * (0.38 + 1.4 * g) * up9 * (0.35 + 5.0 * lm); } }   // 夜里：光滑的瓦映着一点天光，屋顶才不会黑成一片
#include <opaque_fragment>`);
  };
  return lite(m, 'roof');
}
