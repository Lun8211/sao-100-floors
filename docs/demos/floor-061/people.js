// 第 61 层「行人」第二版（2026-12-24 第十二批）——街上走的人、广场和码头上站着的人
//
// 怎么做的（写给以后的人看）：
//   ① 形状不是网页算的，是事先在电脑上做好的：
//        衣服＝真的跑一次布料模拟（布有重量、被腰带勒住、在手肘和袖口堆起来）；十二张脸＝一张一张雕的（眼窝、鼻翼、嘴唇、下颌、脖子的筋、耳朵）；头发＝一绺一绺的发片。
//        存成 textures/ppl_geo.bin（形状）、ppl_c.webp（脸和发丝的颜色）、ppl_fn.webp（脸和发丝的凹凸）、ppl_cn.webp（衣服的皱褶），合起来约 1.3 MB，网页只要读。
//   ② 一个人＝身体（一整套衣服）＋头（脸、头发、胡子、耳朵）＋两只手＋可能有帽子、斗篷、手里拿的东西；每样四级：特写、近、中、远，慢慢淡过去。
//   ③ 全部装在一个「合批」（BatchedMesh）里 → 不管几个人都只画 1 次；镜头外的 three.js 会自己跳过。
//   ④ 姿势每一格在这里算好（脚踩在地上不滑、肩膀和骨盆反着转、站着的有十几种姿势），写进一张小小的数字图（DATA），显卡照着弯。
//   ⑤ 自己挡自己的影子：头投在肩膀上、帽檐投在脸上、手臂投在身上——显卡照这个人的骨架现场算（几颗胶囊，很便宜）。
//   ⑥ 脚下的影子：每人脚下一块看不见的地毯，照太阳方向算出头、身体、手脚的影子（全部人一起 1 次绘制）。
// 座标：脚底中间在原点、脸朝 +z；角色自己的左手左脚在 +x；高 1.72 米。
import * as THREE from 'three';
import { loadGround } from './groundbin.js';
import { NZ_U, NZ_GLSL } from './noise.js';

const PI = Math.PI, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const sst = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const TEX = new URL('./textures/', import.meta.url).href;
// 一打开网页就先去拿形状档（map.js 盖行人之前会等它；拿不到就没有行人，其他照常）
let GEO = null; export const PPL_READY = loadGround([TEX + 'ppl_geo.bin']).then((d) => { GEO = d; if (!d) console.warn('行人的形状档没载到，这次没有行人'); });

// ---------- 编号 ----------
// 骨头：0 躯干 2 头 3 腿（x<0）4 腿（x>0）5 手臂（x<0）6 手臂（x>0）7 会甩的下摆 8 斗篷 9 披肩 10 右手拿的（x>0）11 左手拿的（x<0）
// 颜色：0 零件自己的 1 上衣 2 裤子 / 裙子 3 头发 4 帽子 / 斗篷 5 亚麻 6 背心 / 围裙 / 镶边 7 皮肤 8 皮革
// 料：0 亚麻 1 羊毛 2 皮革 3 金属 4 皮肤 5 脸 6 头发 8 草 9 丝绒 10 木头 11 发光（提灯）12 花瓣 13 面包、藤条 14 耳朵（会透光）
const LIN = 0, WOO = 1, LEA = 2, SKI = 4, FAC = 5, HAI = 6, VEL = 9, EAR = 14;
const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const HY = 1.606, HZ = 0.01;

// ---------- 一套衣服由哪些零件拼成 ----------
// 写法：名字 或 [名字, 改什么]；M＝男的手脚位置、F＝女的
const both = (n, o) => [[n, { ...o, s: 1 }], [n, { ...o, s: -1 }]], tuck = (L) => L.map((e) => { const [n, o] = Array.isArray(e) ? e : [e, {}]; return ['skirt', 'skirtA', 'kirtle', 'apronW'].includes(n) ? [n, { ...o, flare: -0.34 }] : e; }), legs = (n, o) => both(n, o), lace = (n) => [0, 1, 2, 3].flatMap((i) => [n + '_l' + i + 'a', n + '_l' + i + 'b']);
const BOOT = [...legs('trouser'), ...legs('shaft'), ...legs('shoe')], SHOE = [...legs('hose', { tint: 2, mat: WOO }), ...legs('shoe')], BELT = ['beltM', 'buckle', 'tail'];
const BODY = {
  tunic: ['tunic', 'colM', 'slitT', ...lace('slitT'), ...BELT, 'pouch', ...both('sleeveT'), ...BOOT],                                                        // 镇民：羊毛长衣、皮带、长裤、靴子
  vest: ['shirtV', 'jerkin', 'jedgeL', 'jedgeR', 'colO', 'slitM', ...lace('slitM'), ['beltM', { grow: 0.007 }], ['buckle', { grow: 0.007 }], ...both('sleeveS', { tint: 5 }), ...both('cuff', { tint: 5 }), ...BOOT],                                 // 渔夫：亚麻衬衫、敞开的背心
  apron: ['shirtA', 'apronL', 'neckstrapL', 'neckstrapR', ['colO', { tint: 1 }], ...BELT, ...both('sleeveR'), ...both('roll'), ...both('forearm'), ...BOOT],   // 石匠：袖子卷起来、皮围裙
  baker: ['shirtA', ['apronL', { mat: LIN, tint: 5 }], ['neckstrapL', { mat: LIN, tint: 5 }], ['neckstrapR', { mat: LIN, tint: 5 }], ['colO', { tint: 1 }], ['cord', {}], ...both('sleeveR'), ...both('roll'), ...both('forearm'), ...BOOT],   // 面包师：白围裙
  gown: ['gown', 'fur', 'furhem', ...BELT, 'pouch', ...both('sleeveW', { mat: VEL }), ...SHOE],                                                               // 商人：丝绒长袍、毛皮边
  robe: [['gown', { mat: WOO }], 'colM', 'beltM', 'buckle', 'pouch', ...both('sleeveT'), ...SHOE],                                                            // 老先生：羊毛长袍
  habit: ['habit', ['cowl', { tint: 1 }], 'cord', 'cordtail', ...both('sleeveW', { mat: WOO }), ...SHOE],                                                     // 修士：粗羊毛会衣、绳子腰带、兜帽
  bodice: ['chemise', 'bosom', 'bodice', ...[0, 1, 2, 3, 4, 5].flatMap((i) => ['lace' + i + 'a', 'lace' + i + 'b']), 'bstrapL', 'bstrapR', 'skirtA', 'apronW', 'aptie', ...both('sleeveR', { tint: 5, F: 1 }), ...both('roll', { tint: 5, F: 1 }), ...both('forearm', { F: 1 }), ...both('shoe', { F: 1 }), ...both('hose', { F: 1 })],
  bodice2: ['chemise', 'bosom', 'bodice', ...[0, 1, 2, 3, 4, 5].flatMap((i) => ['lace' + i + 'a', 'lace' + i + 'b']), 'bstrapL', 'bstrapR', 'skirt', 'beltF', ...both('sleeveS', { tint: 5, F: 1 }), ...both('cuff', { tint: 5, F: 1 }), ...both('shoe', { F: 1 }), ...both('hose', { F: 1 })],   // 没有围裙的
  kirtle: ['kirtle', 'beltF', ...both('sleeveT', { F: 1 }), ...both('shoe', { F: 1 }), ...both('hose', { F: 1 })],                           // 一件式长裙
  shawl: [['kirtle', { tint: 2 }], 'shawl', 'knot', 'ktailL', 'ktailR', ...both('sleeveT', { tint: 2, F: 1 }), ...both('shoe', { F: 1 }), ...both('hose', { F: 1 })],   // 老太太：大披肩
};
for (const n of ['bodice', 'kirtle']) BODY[n + 'C'] = tuck(BODY[n]);   // 斗篷底下的裙子收一点，才不会顶出来
const HAT = { straw: ['straw', 'strawband'], felt: ['felt', 'feltband'], knit: ['knit'], bcap: ['baker'], coif: ['coif', 'ctieL', 'ctieR'], kerchief: ['kerchief'], hood: [['kerchief', { mat: WOO }]], cloak: ['cloak', 'clasp', 'cowl'], cloakF: [['cloak', { flare: 0.42 }], 'clasp', 'cowl'] };
const HOLD = {
  basket: ['bask', 'baskh', 'loafA', 'loafB', 'loafC'], basket2: ['bask', 'baskh', 'cloth'], bucket: ['buck', 'hoopA', 'hoopB', 'buckh'], sack: ['sack'], fish: ['fish0', 'fish1', 'fish2', 'fstring'], flowers: [...Array.from({ length: 22 }, (_, i) => 'flw' + i), ...Array.from({ length: 12 }, (_, i) => 'lef' + i), 'flcup', 'flblob'],
  gbucket: [...['buck', 'hoopA', 'hoopB', 'fish0', 'fish1'].map((n) => [n, { bone: 14, at: [0, 0.36, 0.5] }])],
  lantern: ['lanT', 'lanB', 'lanG', 'lanH', ...[0, 1, 2, 3, 4, 5].map((i) => 'lanP' + i)], cane: [['cane', { bone: 11 }]], loaf: [['armloaf', { s: 1 }], ['armloaf2', { s: 1 }]], book: [['book', { s: -1 }]],
};
const FACE = ['m1', 'm2', 'm3', 'm4', 'm5', 'mo', 'f1', 'f2', 'f3', 'fo', 'c1', 'c2'];
const hand = (g, s, F) => ['palm', 'fin0', 'fin1', 'fin2', 'fin3', 'thumb', 'mitt'].map((n) => [n + g, { s, F }]);
export const MAKE = {}; for (const n in BODY) MAKE[n] = [BODY[n], 0]; MAKE.boy = [[...BODY.tunic.filter((n) => n !== 'pouch' && n[0] !== 'trouser' && n[0] !== 'shoe' && n[0] !== 'shaft'), ...legs('trouser'), ...SHOE], 1]; MAKE.girl = [BODY.bodice2, 1];
for (const n of FACE) MAKE['h_' + n] = [[['H_' + n], ...(n === 'f1' ? [] : both('ear', { mat: EAR }))], n[0] === 'c' ? 1 : 0, n]; for (const n in HAT) MAKE[n] = [HAT[n], 0]; for (const n in HOLD) MAKE[n] = [HOLD[n], 0];
for (const g of ['', 'G']) for (const s of [1, -1]) for (const [t, F, k] of [['m', 0, 0], ['f', 1, 0], ['bm', 0, 1], ['bf', 1, 1]]) MAKE['hand' + g + (s > 0 ? 'B' : 'A') + t] = [hand(g, s, F), k];

// 小孩：把大人的零件压成小孩的比例（腿短、头相对大）
const KIDY = [[0, 0], [0.075, 0.062], [0.48, 0.345], [0.9, 0.655], [1.0, 0.73], [1.4, 1.03], [1.45, 1.065], [1.9, 1.5]], KID = (y) => { let i = 0; while (i < KIDY.length - 2 && y > KIDY[i + 1][0]) i++; const [a, b] = [KIDY[i], KIDY[i + 1]]; return mix(a[1], b[1], (y - a[0]) / (b[0] - a[0])); };
// 每种体型的关节：胯高、膝高、脚踝高、肩高、手肘高、脖子高、胯宽、肩宽
const JN = { m: [0.9, 0.48, 0.075, 1.385, 1.095, 1.47, 0.088, 0.2], f: [0.9, 0.48, 0.075, 1.372, 1.082, 1.465, 0.078, 0.178] };
JN.bm = [...JN.m.slice(0, 6).map(KID), JN.m[6] * 0.755, JN.m[7] * 0.755]; JN.bf = [...JN.f.slice(0, 6).map(KID), JN.f[6] * 0.755, JN.f[7] * 0.755];

// ---------- 把零件拼起来 ----------
function unpack() {
  const M = GEO.meta, T = {}; let o = 0;
  for (const p of M.pieces) {
    const w = p.nu + 1, h = p.nv + 1, n = w * h, P = GEO.pos.subarray(o * 3, (o + n) * 3), N = new Float32Array(n * 3);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {   // 法线：左右、上下邻居的差
      let i0 = i - 1, i1 = i + 1; if (p.wr) { if (i0 < 0) i0 = w - 2; if (i1 >= w) i1 = 1; } else { if (i0 < 0) i0 = 0; if (i1 >= w) i1 = w - 1; }
      const a = (j * w + i0) * 3, b = (j * w + i1) * 3, c = ((j ? j - 1 : 0) * w + i) * 3, d = ((j < h - 1 ? j + 1 : j) * w + i) * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = p.g / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1), k = (j * w + i) * 3; N[k] = nx * l; N[k + 1] = ny * l; N[k + 2] = nz * l;
    }
    if (h > 2) for (const [j, k] of [[0, 1], [h - 1, h - 2]]) {   // 收成一点的那一头（头顶、指尖）：用旁边一圈的平均
      const a = j * w * 3, b = (j * w + (w >> 1)) * 3; if (Math.abs(P[a] - P[b]) + Math.abs(P[a + 1] - P[b + 1]) + Math.abs(P[a + 2] - P[b + 2]) > 3e-4) continue; let x = 0, y = 0, z = 0; for (let i = 0; i < w; i++) { const c = (k * w + i) * 3; x += N[c]; y += N[c + 1]; z += N[c + 2]; } const l = 1 / (Math.hypot(x, y, z) || 1); for (let i = 0; i < w; i++) { const c = (j * w + i) * 3; N[c] = x * l; N[c + 1] = y * l; N[c + 2] = z * l; }
    }
    T[p.n] = { ...p, P, N, AK: GEO.ak.subarray(o, o + n), w, h }; o += n;
  }
  let v = 0, x = 0; const H = {}; for (const h of M.hair) H[h.n] = h.L.map(([n, m]) => { const r = { v0: v, n, i0: x, m }; v += n; x += m; return r; });
  return { T, H, S0: M.S0 };
}
const INNER = new Set(['shirtV', 'shirtA', 'chemise', 'skirtA']), OUTER = new Set(['bodice', 'jerkin', 'apronW', 'apronL', 'beltM', 'beltF', 'aptie', 'shawl', 'cowl', 'cord', 'cloak']);
const rank = (p) => (/^(cloak|cowl|shawl|kerchief)/.test(p.n) ? 0 : /^sleeve|^cuff|^roll/.test(p.n) ? 1 : /^(apron|jerkin|jedge|bodice|fur)/.test(p.n) ? 2 : /^(tunic|gown|habit|kirtle|skirt|belt)/.test(p.n) ? 3 : /^(shirt|chemise)/.test(p.n) ? 5 : /^(trouser|shaft|shoe|hose)/.test(p.n) ? 6 : 4);   // 画的先后：外层先
const TWO = /^(kirtle|skirt|gown|habit|tunic|jerkin|apron|cloak|cowl|shawl|kerchief|coif|col[MOF]|sleeveW|shirtV|shirtA|chemise|straw|felt|bask|buck|cloth|flw|lef|flcup|ktail|cordtail|tail|ctie|knot|slit|lace)|_l[0-9]/, HEM = /^(kirtle|skirt|gown|habit|tunic|jerkin|shirt|chemise|sleeveW|apronL)/;   // 看得到里面的布：另外补一层背面（其他的只画正面，省一半）；HEM＝只有领口和下摆看得到里面，只补那几排
const enc = (v) => Math.round(Math.sqrt(clamp(v / 1.5)) * 255);
function assemble(U, [list, kid, hairN], q) {
  const use = []; let nv = 0, ni = 0;
  for (const e of list) { const [n, o = {}] = Array.isArray(e) ? e : [e], p = U.T[n]; if (!p) { console.warn('行人少一个零件：' + n); continue; } let L = p.LL[q]; if (q === 1 && L === 0 && /_l[0-9]|^lace/.test(p.n)) L = p.LL[0]; if (L === 0 || L === undefined) continue; if (L === null) L = p.full || (p.full = [Array.from({ length: p.w }, (_, i) => i), Array.from({ length: p.h }, (_, i) => i)]); use.push([p, o, L]); nv += L[0].length * L[1].length; ni += (L[0].length - 1) * (L[1].length - 1) * 6; }
  use.sort((a, b) => rank(a[0]) - rank(b[0]));
  const hr = hairN ? U.H[hairN][q] : null; if (hr) { nv += hr.n; ni += hr.m; } if (!ni) return null;
  for (const [p, , L] of use) if (q < 3 && TWO.test(p.n) && p.n !== 'apronW') { nv += L[0].length * L[1].length; ni += (L[0].length - 1) * (L[1].length - 1) * 6; } const hb = hr && q < 2 ? hr : null; if (hb) { nv += hb.n; ni += hb.m; }
  const P = new Float32Array(nv * 3), N = new Int16Array(nv * 4), UV = new Float32Array(nv * 2), U2 = new Uint16Array(nv * 2), C = new Uint8Array(nv * 4), D = new Uint8Array(nv * 4), I = new Uint32Array(ni), twos = []; let v = 0, x = 0, hb0 = 0, hi0 = 0;
  for (const [p, o, [cols, rows]] of use) {
    const s = o.s || 1, F = o.F, arm = p.arm, leg = p.leg, b0 = v, mat = o.mat ?? p.mat, tint = o.tint ?? p.tint, k0 = p.k ?? 1, col = p.n.startsWith('mitt') ? U.S0 : p.col || [1, 1, 1], ax = F ? 0.178 : 0.2, am = F ? (p.mat === SKI && !/^forearm/.test(p.n) ? 0.92 : 0.87) : 1, dy = F ? -0.013 : 0, hx = F ? 0.078 : 0.088, bone0 = o.bone ?? p.bone, atl = p.at && !(p.at === 1 && q > 1), lay = q === 1 ? (INNER.has(p.n) ? -0.009 : OUTER.has(p.n) ? 0.004 : 0) : q > 1 ? (INNER.has(p.n) ? (q > 2 ? -0.03 : -0.018) : OUTER.has(p.n) ? (q > 2 ? 0.016 : 0.009) : 0) : 0, grow = (o.grow || 0) + lay;
    for (const j of rows) for (const i of cols) {
      const a = j * p.w + i, k = a * 3; let X = p.P[k], Y = p.P[k + 1], Z = p.P[k + 2], nx = p.N[k], ny = p.N[k + 1], nz = p.N[k + 2], bone = bone0;
      if (arm === 1) {   // 手臂上的：肩头收成圆的，再摆到身体旁边（s＝-1 是镜子）
        const up = clamp((Y - 1.25) / 0.15), u2 = Math.pow(up, 1.7), m = am * (1 - 0.7 * u2); X = X * m * (1 - 0.1 * sst(1.12, 1.25, Y)) - 0.008 - 0.062 * u2 * (F ? 0.85 : 1); Z = Z * m - 0.006 * u2; ny += u2 * 1.3; Y += dy; X = s * (X + ax); nx *= s; bone = s > 0 ? 6 : 5;
      } else if (p.n === 'book') { X = s * (X + ax - 0.045); Y += 0.86; Z += 0.02; nx *= s; bone = s > 0 ? 6 : 5; }
      else if (bone === 13) { const y0 = Y, n0 = ny; X = X + ax - 0.075; Y = 0.93 - Z; Z = 0.05 + y0; ny = -nz; nz = n0; bone = 6; }   // 夹在手弯里的面包：顺着前臂
      else if (leg) { if (p.n === 'trouser') { const g = mix(1, 0.6, sst(0.55, 0.76, Y)); X *= g; Z *= g; } X = s * (X + hx); nx *= s; bone = s > 0 ? 4 : 3; }
      else if (p.ear) { X = s * (X + (F ? 0.069 : 0.0705)); Y += HY - 0.012; Z += HZ - 0.008; nx *= s; bone = 2; }
      else if (p.sp && Y < p.sp) bone = 7;
      if (grow) { const l = Math.hypot(X, Z) || 1; X += X / l * grow; Z += Z / l * grow; } if (o.flare && Y < 1.05) { const g = 1 + o.flare * Math.pow((1.05 - Y) / 0.78, 1.5); X *= g; Z *= g; }
      if (kid && bone < 10) { const g = mix(0.755, 0.965, sst(1.4, 1.49, Y)); X *= g; Z *= g; Y = KID(Y); }
      if (o.at) { X += o.at[0]; Y += o.at[1]; Z += o.at[2]; }
      const nl = 32767 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1), kk = k0 * (atl ? 1 : p.AK[a] / 255);
      P[v * 3] = X; P[v * 3 + 1] = Y; P[v * 3 + 2] = Z; N[v * 4] = nx * nl; N[v * 4 + 1] = ny * nl; N[v * 4 + 2] = nz * nl; UV[v * 2] = (i / p.nu) * p.us; UV[v * 2 + 1] = p.vr[j];
      if (atl) { U2[v * 2] = Math.round((p.rc[0] + (3 / 2048) + p.ci[i] * (p.rc[2] - 6 / 2048)) * 65535); U2[v * 2 + 1] = Math.round((p.rc[1] + (3 / 2048) + (p.n[1] === '_' ? clamp(p.ri[j], 0.014, 0.99) : p.ri[j]) * (p.rc[3] - 6 / 2048)) * 65535); }
      for (let e = 0; e < 3; e++) C[v * 4 + e] = enc(col[e] * kk); C[v * 4 + 3] = 255; D[v * 4] = bone; D[v * 4 + 1] = tint; D[v * 4 + 2] = mat; D[v * 4 + 3] = (atl ? 1 : 0) + (p.sp || /^sleeve[TW]/.test(p.n) ? 2 : 0) + (p.at === 2 ? 4 : 0) + (p.flat ? 8 : 0) + (/^apron|^jerkin|^jedge/.test(p.n) ? 16 : 0); v++;
    }
    const w = cols.length, h = rows.length, f = (p.g > 0) !== (s < 0); if (q < 3 && TWO.test(p.n) && p.n !== 'apronW') { const hem = HEM.test(p.n), jl = hem ? rows.findIndex((j) => j / p.nv > 0.74) - 1 : 0; if (!hem || jl <= 0) twos.push([b0, w * h, x, (w - 1) * (h - 1) * 6]); else { if (!/^(skirt|sleeve|apron)/.test(p.n) && q < 2) twos.push([b0, w * 2, x, (w - 1) * 6]); twos.push([b0 + jl * w, w * (h - jl), x + jl * (w - 1) * 6, (h - 1 - jl) * (w - 1) * 6]); } } for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const a = b0 + j * w + i, b = a + 1, c = a + w, d = c + 1; if (f) { I[x++] = a; I[x++] = b; I[x++] = c; I[x++] = b; I[x++] = d; I[x++] = c; } else { I[x++] = a; I[x++] = c; I[x++] = b; I[x++] = b; I[x++] = c; I[x++] = d; } }
  }
  if (hr) {
    const b0 = v; hb0 = v; hi0 = x; for (let i = 0; i < hr.n; i++) { const a = hr.v0 + i; let X = GEO.hp[a * 3], Y = GEO.hp[a * 3 + 1], Z = GEO.hp[a * 3 + 2]; if (kid) { const g = mix(0.755, 0.965, sst(1.4, 1.49, Y)); X *= g; Z *= g; Y = KID(Y); } P[v * 3] = X; P[v * 3 + 1] = Y; P[v * 3 + 2] = Z; const l = 32767 / (Math.hypot(GEO.hn[a * 3], GEO.hn[a * 3 + 1], GEO.hn[a * 3 + 2]) || 1); for (let e = 0; e < 3; e++) N[v * 4 + e] = GEO.hn[a * 3 + e] * l; U2[v * 2] = GEO.hu[a * 2] * 65535; U2[v * 2 + 1] = GEO.hu[a * 2 + 1] * 65535; UV[v * 2] = GEO.he[a * 2]; UV[v * 2 + 1] = GEO.he[a * 2 + 1]; const k = enc(GEO.hk[a] * 1.2); C[v * 4] = C[v * 4 + 1] = C[v * 4 + 2] = k; C[v * 4 + 3] = 255; D[v * 4] = 2; D[v * 4 + 1] = 3; D[v * 4 + 2] = HAI; D[v * 4 + 3] = 5; v++; }
    for (let i = 0; i < hr.m; i++) I[x++] = b0 + GEO.hi[hr.i0 + i];
  }
  // 背面：同一批点、法线反过来、三角形反过来绕；排在最后画（大多被前面的挡住，几乎不花时间）
  const back = (b0, n, i0, m) => { const d = v - b0; for (const [A, k] of [[P, 3], [UV, 2], [U2, 2], [C, 4], [D, 4], [N, 4]]) A.copyWithin(v * k, b0 * k, (b0 + n) * k); for (let i = v * 4; i < (v + n) * 4; i++) N[i] = -N[i]; for (let i = v; i < v + n; i++) D[i * 4 + 3] |= 32; for (let i = i0; i < i0 + m; i += 3) { I[x++] = I[i] + d; I[x++] = I[i + 2] + d; I[x++] = I[i + 1] + d; } v += n; };
  for (const [b0, n, i0, m] of twos) back(b0, n, i0, m); if (hb) {
    const y = kid ? KID(1.545) : 1.545, M = new Map(), at = (a) => { let b = M.get(a); if (b === undefined) { b = v++; M.set(a, b); for (const [A, k] of [[P, 3], [UV, 2], [U2, 2], [C, 4], [D, 4], [N, 4]]) A.copyWithin(b * k, a * k, (a + 1) * k); for (let e = 0; e < 4; e++) N[b * 4 + e] = -N[b * 4 + e]; D[b * 4 + 3] |= 32; } return b; };
    for (let i = hi0; i < hi0 + hb.m; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2]; if (Math.min(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) > y) continue; I[x++] = at(a); I[x++] = at(c); I[x++] = at(b); }
  }
  return cut(P, N, UV, U2, C, D, I, v, x);
}
function cut(P, N, UV, U2, C, D, I, v, x) {   // 多要的格子剪掉，装成一件
  const c = (A, k) => (A.length > v * k ? A.slice(0, v * k) : A); P = c(P, 3); N = c(N, 4); UV = c(UV, 2); U2 = c(U2, 2); C = c(C, 4); D = c(D, 4);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setAttribute('aU2', new THREE.BufferAttribute(U2, 2, true)); g.setAttribute('aCol', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aId', new THREE.BufferAttribute(D, 4)); g.setIndex(new THREE.BufferAttribute(x < I.length ? I.slice(0, x) : I, 1)); return g;
}

// ---------- 走路 ----------
// 一只脚踝在一步里的位置：t 0＝脚跟着地、D＝脚尖离地、1＝又着地；S＝一整步（左右各一脚）走几米。踩在地上那段，脚往后退的速度刚好等于人往前走的速度 → 不滑
const D = 0.62;
function ankle(t, S, f, o) {   // f＝脚的大小（小孩小一点）；o＝[前后, 高, 脚掌仰角]
  const ah = 0.075 * f, he = 0.055 * f, ba = 0.122 * f, st = (u) => {
    const z = S * D * (0.5 - u) - 0.012, th = u < 0.13 ? 0.3 * (1 - u / 0.13) : u < 0.5 ? 0 : -0.8 * Math.pow((u - 0.5) / 0.5, 1.7), c = Math.cos(th), s = Math.sin(th);
    if (th >= 0) { o[0] = z - he + he * c - ah * s; o[1] = he * s + ah * c; } else { o[0] = z + ba - ba * c - ah * s; o[1] = -ba * s + ah * c; } o[2] = th;
  };
  if (t <= D) { st(t / D); return; }
  const w = (t - D) / (1 - D); st(1); const z1 = o[0], y1 = o[1], h1 = o[2]; st(0); const e = w * w * w * (w * (w * 6 - 15) + 10), e2 = mix(w, e, 0.75);
  o[0] = mix(z1, o[0], e2); o[1] = mix(y1, o[1], sst(0, 1, w)) + 0.035 * f * Math.sin(PI * w); o[2] = mix(h1, o[2], sst(0, 0.8, w));
}
const tA = [0, 0, 0];
// 照脚踝反推大腿、小腿的角度（往前是正的）
function ik(hz, hy, z, y, L1, L2, o, i) {
  let dz = z - hz, dy = hy - y, d = Math.hypot(dz, dy); const m = (L1 + L2) * 0.9985; if (d > m) { dz *= m / d; dy *= m / d; o[3] = Math.max(o[3], d - m); d = m; }
  const al = Math.atan2(dz, dy) + Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), kz = hz + L1 * Math.sin(al), ky = hy - L1 * Math.cos(al); o[i] = al; o[i + 1] = Math.atan2(hz + dz - kz, ky - (hy - dy));
}
// 一整步走几米：走得快步子大；老人、小孩步子小
export const strideOf = (p) => (0.93 + 0.22 * p.v) * p.gk;
// 站着的姿势：A＝右手臂（x<0）B＝左手臂（x>0）：[往前抬, 手肘弯, 往外张, 前臂往里转, 手腕弯, 手掌转]；lean 往前弯、px 重心偏哪边、z 两脚前后、head [左右, 点头, 歪]
const POSES = {
  rest: { A: [0.03, 0.26, 0.09, 0.35], B: [0.05, 0.34, 0.09, 0.4], px: 0.022, z: [-0.02, 0.05] },
  cross: { A: [0.68, 1.48, 0.05, 1.56, 0.1, 0.6], B: [0.95, 1.42, 0.06, 1.68, 0.1, 0.5], px: -0.022, z: [0.05, -0.03], head: [0.1, -0.02, 0.04] },            // 抱手
  hips: { A: [-0.17, 1.69, 0.91, 1.25, -0.4, 0.2], B: [-0.17, 1.69, 0.91, 1.25, -0.4, 0.2], px: 0.03, z: [0.03, -0.01], lean: -0.03 },                    // 叉腰
  talk: { A: [0.06, 0.5, 0.12, 0.6], B: [0.42, 1.45, 0.16, 0.12, -0.2, -0.9], px: 0.024, z: [-0.03, 0.05], mv: 1 },                                      // 讲话、比手势
  listen: { A: [0.57, 1.35, 0.05, 1.54, 0, 0.5], B: [0.62, 2.12, 0.1, 0.5, 0.35, 0.8], px: -0.026, z: [0.05, -0.02], head: [0.05, 0.1, 0.1] },            // 摸下巴听
  sea: { A: [-0.47, 0.98, 0.05, 1.6, 0.2], B: [-0.5, 0.85, 0.05, 1.6, 0.2], px: 0.016, z: [0.0, 0.04], head: [0.12, -0.1, 0], lean: -0.04 },                      // 背着手看海
  rail: { A: [0.8, 0.16, 0.16, 0.2, 0.1, 1.2], B: [0.8, 0.16, 0.16, 0.2, 0.1, 1.2], px: 0.02, z: [-0.12, 0.05], lean: 0.5, head: [0.2, -0.16, 0] },   // 两手撑在矮石沿上（70 公分高）
  child: { A: [0.03, 0.3, 0.1, 0.4], B: [0.16, 0.05, 0.49, 1.26, 0, 0], px: -0.02, z: [0.03, -0.02], head: [0.55, 0.32, 0.05] },                                 // 牵着小孩
  kid: { A: [-0.02, 0.84, 0.55, 0.15, 0, 0.6], B: [0.05, 0.4, 0.1, 0.4], px: 0.014, z: [-0.02, 0.03], head: [-0.35, -0.38, 0] },                                  // 被牵的小孩（抬头看大人）
  bend: { A: [0.92, 0.5, 0.02, 0.45, 0.1, 0.4], B: [1.08, 0.35, 0.03, 0.45, 0.1, 0.4], px: 0.0, z: [-0.12, 0.14], lean: 0.85, sq: 0.075, head: [0, 0.12, 0], mv: 2 },   // 弯腰整理东西
  belt: { A: [0.0, 1.12, 0.42, 1.15, 0, 0.3], B: [0.03, 0.3, 0.1, 0.4], px: 0.026, z: [0.04, -0.02], head: [-0.15, 0, -0.03] },                          // 一只手插腰带
  front: { A: [0.22, 0.92, 0.07, 0.95, 0.1, 0.5], B: [0.22, 0.86, 0.07, 0.98, 0.1, 0.5], px: 0.018, z: [0.0, 0.03], head: [-0.1, 0.08, 0.05] },          // 两手交握在身前
};
const IDLE = ['rest', 'belt', 'front', 'hips', 'rest', 'cross'];
// 手里拿东西时手臂怎么放：[A, B, 走路时各摆几成]
const CARRY = { basket: [0, [0.1, 0.42, 0.2, 0.25], 1, 0.25], basket2: [0, [0.12, 1.42, 0.17, 0.62, 0, 0], 1, 0.12], bucket: [0, [0.03, 0.12, 0.17, 0.2], 1, 0.15], sack: [0, [0.04, 0.16, 0.2, 0.2], 1, 0.2], fish: [0, [0.12, 0.35, 0.2, 0.2], 1, 0.3], flowers: [0, [0.42, 1.38, 0.1, 0.45, 0, 0.2], 1, 0.08], lantern: [0, [0.42, 0.95, 0.16, 0.05], 1, 0.1], cane: [[0.22, 0.55, 0.12, 0.1], 0, 0.5, 1], loaf: [0, [0.12, 1.42, 0.1, 0.62, 0, 0.5], 1, 0.08], book: [[0.05, 0.32, 0.06, 0.15], 0, 0.3, 1] };
export const NTX = 26;   // 每个人在数字图里占几格
const AR = [0, 0, 0, 0, 0, 0], rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
// 算这个人现在的姿势，写进 A（从第 o 格开始，每 4 个一组，见着色器）。ph＝一步走到哪（0~1）、k＝走（1）还是站（0）、T＝秒
export function poseOf(p, ph, k, T, A, o) {
  const J = p.J, f = p.kid ? 0.78 : 1, S = strideOf(p) / p.hs, L1 = J[0] - J[1], L2 = J[1] - J[2], c = Math.cos(ph * 2 * PI), s = Math.sin(ph * 2 * PI), c2 = Math.cos(ph * 4 * PI - 0.35), sd = p.sd, br = Math.sin(T * 1.5 + sd * 9), idle = 1 - k, g = p.gait || GAIT0;
  const Q = POSES[p.pose || IDLE[Math.floor(sd * 5.99)]] || POSES.rest, sg = p.flip ? -1 : 1, slow = Math.sin(T * 0.37 + sd * 20), slow2 = Math.sin(T * 0.23 + sd * 11), bend = p.bent || 0, sway = Math.cos((ph - 0.3) * 2 * PI), carry = p.hold && CARRY[p.hold];
  const py = k * (-0.034 - 0.016 * g.bob * c2) * f - idle * (0.008 + (Q.sq || 0)) - bend * 0.006, px = k * -0.026 * g.sway * sway * f + idle * (Q.px * sg * f + 0.008 * slow), R = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const i of [0, 1]) {
    ankle((ph + i * 0.5) % 1, S, f, tA); const z0 = Q.z[i ^ (p.flip ? 1 : 0)] * f, z = mix(z0, tA[0], k), y = mix(J[2], tA[1], k), th = tA[2] * k, q = [0, 0, 0, 0];
    ik(0, J[0] + py, z, y, L1, L2, q, 0); const w = o + 12 + i * 4; A[w] = q[0]; A[w + 1] = q[1]; A[w + 2] = th; A[w + 3] = z; R[i] = q[3];
  }
  const lean = k * (0.045 + g.lean) + idle * (Q.lean || 0) * (1 + (Q.mv === 2 ? 0.05 * slow : 0)) + bend * 0.12, load = p.hold === 'bucket' ? 0.07 : p.hold === 'sack' ? 0.05 : p.hold === 'basket' ? 0.025 : 0;
  A[o] = py; A[o + 1] = px; A[o + 2] = k * 0.045 * g.sway * sway - idle * (1.5 * px); A[o + 3] = k * 0.115 * g.twist * c + idle * 0.05 * sg;                 // 骨盆：高低、左右、斜、转
  A[o + 4] = -k * 0.2 * g.twist * c - idle * (0.09 * sg + 0.05 * slow2); A[o + 5] = lean; A[o + 6] = -k * 0.04 * g.sway * sway + idle * (1.9 * px) + load; A[o + 7] = br;   // 胸口：反着转、往前倾、歪、呼吸
  const H = Q.head || HEAD0; A[o + 8] = k * (0.08 * c + 0.22 * Math.sin(T * 0.31 + sd * 40) * Math.sin(T * 0.13 + sd * 7)) + idle * (H[0] * sg + 0.2 * slow2); A[o + 9] = 0.03 * Math.sin(T * 0.4 + sd * 5) + k * (0.014 * c2 + g.lean * 0.6 + 0.03) + bend * 0.45 - idle * (H[1] + (Q.mv === 1 ? 0.05 * Math.sin(T * 2.1 + sd * 9) : 0) - (Q.lean || 0) * 0.4); A[o + 10] = 0.03 * Math.sin(T * 0.27 + sd * 31) + idle * H[2] * sg; A[o + 11] = bend * 0.36;   // 头：左右看、点头、歪；驼背
  for (const i of [0, 1]) {   // 手臂：跟同一边的腿反着摆；往前摆的时候手肘多弯一点；手里有东西的那只不太摆
    const cr = carry && carry[i], sc = carry ? carry[2 + i] : 1, sw = -(i ? -c : c), am = (p.arm ?? 0.36) * g.arm * (i ? 1 : g.asym) * k * sc, w = o + 20 + i * 4, lag = -(i ? -1 : 1) * Math.cos((ph - 0.06) * 2 * PI), P = Q[(i ? 1 : 0) ^ (p.flip ? 1 : 0) ? 'B' : 'A'], C = cr || P;
    for (let e = 0; e < 6; e++) { const wv = e === 0 ? 0.04 + am * sw : e === 1 ? 0.18 + 0.2 * k * (0.5 + 0.5 * lag) * sc : e === 2 ? p.abd : e === 3 ? 0.26 : e === 4 ? 0.06 : 0.12; AR[e] = cr ? (cr[e] || 0) + (e === 0 ? am * sw * 0.8 : e === 2 ? Math.max(0, p.abd - 0.075) : 0) : mix(P[e] || 0, wv, k) + (e === 2 ? idle * Math.max(0, p.abd - 0.075) : 0); }
    if (!cr && idle > 0 && Q.mv === 1 && P === Q.B) { AR[0] += idle * 0.16 * Math.sin(T * 1.7 + sd * 9) * Math.sin(T * 0.43 + sd); AR[1] += idle * 0.22 * Math.sin(T * 2.3 + sd * 4) * Math.sin(T * 0.37 + sd * 3); AR[3] += idle * 0.35 * Math.sin(T * 1.1 + sd * 5); } if (!cr && Q.mv === 2) { AR[0] += idle * 0.1 * Math.sin(T * 1.3 + i * 2); AR[1] += idle * 0.16 * Math.sin(T * 1.7 + i * 3); }
    A[w] = AR[0] + bend * 0.3 * (cr ? 0 : 1); A[w + 1] = AR[1] + bend * 0.3 * (cr ? 0 : 1); A[w + 2] = AR[2] + 0.012 * br; A[w + 3] = AR[3]; A[o + 32 + i * 2] = AR[4]; A[o + 33 + i * 2] = AR[5];
  }
  A[o + 28] = T * 2.2 + sd * 30; A[o + 29] = k; A[o + 30] = ph * 2 * PI; A[o + 31] = p.v;
  // 关节现在在哪（自己挡自己的影子、脚下的影子、手里的东西用）：跟着色器同一套转法
  const [hip, , , shY, elY, nk, , shX] = J, wa = hip * 1.11, core = (x, y, z, cy) => { const hb = -A[o + 11] * sst(wa + 0.12, shY + 0.03, cy); let q = rot(z, y - wa - 0.2, hb); z = q[0]; y = q[1] + wa + 0.2; const wc = sst(wa - 0.05, wa + 0.24, cy); y -= wa; q = rot(z, y, -A[o + 5] * wc); z = q[0]; y = q[1]; q = rot(x, y, A[o + 6] * wc); x = q[0]; y = q[1]; let a = A[o + 4] * wc, cs = Math.cos(a), sn = Math.sin(a), t = x * cs + z * sn; z = z * cs - x * sn; x = t; y += wa - hip; q = rot(x, y, A[o + 2]); x = q[0]; y = q[1]; a = A[o + 3]; cs = Math.cos(a); sn = Math.sin(a); t = x * cs + z * sn; z = z * cs - x * sn; return [t + A[o + 1], y + hip + A[o], z]; };
  const put = (i, v, w) => { A[o + i] = v[0]; A[o + i + 1] = v[1]; A[o + i + 2] = v[2]; A[o + i + 3] = w; }; const hl = nk + 0.13 * (p.kid ? 0.95 : 1); { let q = rot(0.015, hl - nk, A[o + 9]); put(36, core(0, nk + q[1], q[0], hl), p.brim || 0); }
  for (const i of [0, 1]) {
    const w = o + 20 + i * 4, sd2 = i ? 1 : -1, sy = shY - 0.012, e = elY - sy, wr = -(shY - elY) * 1.96 + 0.012 - 0.0, pt = (yy, flex) => { let x = 0, y = yy, z = 0; if (flex) { let q = rot(0, y - e, A[w + 1]); z = q[0]; y = e + q[1]; const a = -sd2 * A[w + 3]; x = z * Math.sin(a); z = z * Math.cos(a); } let q = rot(z, y, A[w]); z = q[0]; y = q[1]; q = rot(x, y, sd2 * A[w + 2]); return core(q[0] + sd2 * shX, q[1] + sy, z - 0.006, shY); };
    put(40 + i * 12, pt(0, 0), i ? (p.hold === 'lantern' ? 1 : 0) : 0); put(44 + i * 12, pt(e, 0), 0); put(48 + i * 12, pt(wr, 1), 0);
  }
  return R;   // 两只脚各差几米才够得到（检查用）
}
const GAIT0 = { sway: 1, twist: 1, bob: 1, lean: 0, arm: 1, asym: 1 }, HEAD0 = [0, 0, 0];

// ---------- 近看的料子：六层小图（亚麻平织、羊毛斜纹、皮革、丝绒、皮肤毛孔、毛线）----------
function weave() {
  const S = 256, L = 6, H = new Float32Array(S * S), d = new Uint8Array(S * S * 4 * L), R = (() => { let a = 77; return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; }; })(), rn = Array.from({ length: 4096 }, R), h1 = (i, j) => rn[(((i % 64) + 64) % 64) * 64 + (((j % 64) + 64) % 64)];
  const vn = (x, y, m) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), W = (a, b) => h1(((a % m) + m) % m, ((b % m) + m) % m); return (W(i, j) * (1 - u) + W(i + 1, j) * u) * (1 - v) + (W(i, j + 1) * (1 - u) + W(i + 1, j + 1) * u) * v; };
  const cell = (x, y, m) => { const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) { const ii = i + q, jj = j + r, u = ((ii % m) + m) % m, v = ((jj % m) + m) % m, dx = ii + h1(u, v) - x, dy = jj + h1(u + 17, v + 5) - y, e = dx * dx + dy * dy; if (e < a) { b = a; a = e; } else if (e < b) b = e; } return [Math.sqrt(a), Math.sqrt(b)]; };
  for (let l = 0; l < L; l++) {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S; let h = 0;
      if (l === 0) { const n = 28, a = u * n, b = v * n, i = Math.floor(a), j = Math.floor(b), wu = 0.75 + 0.5 * h1(i, 3), wv = 0.75 + 0.5 * h1(j, 9), ov = (i + j) & 1, ha = Math.sqrt(Math.max(0, 1 - ((a - i) * 2 - 1) ** 2)) * wu, hb = Math.sqrt(Math.max(0, 1 - ((b - j) * 2 - 1) ** 2)) * wv; h = ov ? Math.max(ha * 0.9, hb * 0.35) : Math.max(hb * 0.9, ha * 0.35); h = h * 0.8 + 0.2 * vn(u * 32, v * 32, 32); }
      else if (l === 1) { const n = 20, a = (u + v) * n, t = Math.abs(((a % 1) + 1) % 1 * 2 - 1); h = 0.5 * Math.sqrt(1 - t * t) * (0.6 + 0.6 * vn(u * 40, v * 40, 40)) + 0.55 * vn(u * 64 + v * 9, v * 64, 64) + 0.25 * vn(u * 16, v * 16, 16); h *= 0.8; }
      else if (l === 2) { const [a, b] = cell(u * 26, v * 26, 26); h = 0.75 * Math.min(1, (b - a) * 2.6) + 0.25 * vn(u * 60, v * 60, 60); }
      else if (l === 3) h = 0.6 * vn(u * 64, v * 64, 64) + 0.4 * vn(u * 24, v * 64, 64);
      else if (l === 4) { const [a] = cell(u * 30, v * 30, 30); h = Math.min(1, 0.35 + a * 1.1) * 0.8 + 0.2 * vn(u * 50, v * 50, 50); }
      else { const n = 14, a = u * n, i = Math.floor(a), f = a - i, b = v * n * 1.4 + (f < 0.5 ? f : 1 - f) * 1.2, g = ((b % 1) + 1) % 1; h = Math.sqrt(Math.max(0, 1 - (Math.abs(f * 2 - 1) * 2 - 1) ** 2)) * (0.55 + 0.45 * Math.sin(g * PI)) * 0.85 + 0.15 * vn(u * 50, v * 50, 50); }
      H[y * S + x] = h;
    }
    const st = [2.2, 1.7, 1.5, 1.2, 1.1, 2.4][l]; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const q = (l * S * S + y * S + x) * 4, a = H[y * S + ((x + 1) & 255)] - H[y * S + ((x + 255) & 255)], b = H[((y + 1) & 255) * S + x] - H[((y + 255) & 255) * S + x]; d[q] = clamp(0.5 - a * st * 0.5) * 255; d[q + 1] = clamp(0.5 - b * st * 0.5) * 255; d[q + 2] = clamp(H[y * S + x]) * 255; d[q + 3] = 255; }
  }
  return d;
}
function weaveTex(d) {
  const S = 256, L = 6, t = new THREE.DataArrayTexture(d, S, S, L); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t;
}

// ---------- 着色器 ----------
const POSE = /* glsl */`
uniform highp sampler2D uPD;
vec4 pd(int r, int i) { return texelFetch(uPD, ivec2(i, r), 0); }
vec2 rt(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
vec2 yw(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c + v.y * s, v.y * c - v.x * s); }
`;
const SWG = /* glsl */`
// 前面被往前跨的那条腿顶出去、后面被往后的那条带走：这一点要往前后挪多少
float swg(vec3 pp, float hipY, float knY, float anY, vec4 Ppe, vec4 PlA, vec4 PlB, float pad) {
  float d = clamp((hipY + 0.05 - pp.y) / (hipY - anY), 0.0, 1.1), hd = max(hipY + Ppe.x - pp.y, 0.0), l1 = hipY - knY, l2 = knY - anY, zA = hd < l1 * cos(PlA.x) ? hd * tan(PlA.x) : l1 * sin(PlA.x) + min(hd - l1 * cos(PlA.x), l2) * tan(clamp(PlA.y, -1.1, 1.1)), zB = hd < l1 * cos(PlB.x) ? hd * tan(PlB.x) : l1 * sin(PlB.x) + min(hd - l1 * cos(PlB.x), l2) * tan(clamp(PlB.y, -1.1, 1.1)), si = smoothstep(-0.11, 0.11, pp.x), zz = mix(zA, zB, si), hi = max(zA, zB), lo = min(zA, zB), fr = smoothstep(-0.13, 0.13, pp.z), df = mix(zz, hi, 0.42) + pad - pp.z, db = mix(zz, lo, 0.42) - pad - pp.z;
  float dz = 0.5 * (df + sqrt(df * df + 0.0012)) * smoothstep(0.0, 0.13, pp.z) + 0.5 * (db - sqrt(db * db + 0.0012)) * smoothstep(0.0, 0.13, -pp.z); dz *= smoothstep(0.0, 0.2, d + 0.05); return dz;
}
`;
const CAPS = /* glsl */`
// 从 o 往 d（太阳）看，被一根胶囊（a 到 b、粗细 ra 到 rb）挡住几成；越远边越糊
float pCap(vec3 o, vec3 d, vec3 a, vec3 b, float ra, float rb) { vec3 ba = b - a, oa = a - o; float bb = dot(ba, ba), bd = dot(ba, d), od = dot(oa, d), ob = dot(oa, ba), t = clamp((od * bd - ob) / max(bb - bd * bd, 1e-5), 0.0, 1.0); vec3 p = oa + ba * t; float h = dot(p, d); if (h < 0.01) return 0.0; float r = mix(ra, rb, t), w = 0.008 + h * 0.05; return (1.0 - smoothstep(r - w, r + w, length(p - d * h))) * smoothstep(0.01, 0.05, h); }
float pNear(vec3 o, vec3 a, vec3 b, float r) { vec3 ba = b - a, oa = o - a; float t = clamp(dot(oa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0); return exp(-max(length(oa - ba * t) - r, 0.0) * 26.0); }
`;
const VARY = `varying vec3 vPCol; varying vec3 vPW4; varying vec2 vPU; varying vec2 vPU2; varying vec3 vPP; flat varying vec4 vPLH; flat varying ivec4 vPI; flat varying vec3 vPS; flat varying vec3 vPTr; varying vec2 vPX; varying vec2 vPA; flat varying vec4 vPH;
`;   // vPLH＝淡入淡出 [从, 到]、乱数、戴帽子；vPI＝第几个人、哪根骨头、什么料、记号；vPS＝太阳在他身上的哪个方向；vPX＝手肘磨亮几成、哪一级
const VERT = /* glsl */`
int pI = int(getIndirectIndex(gl_DrawID) + 0.5); vec4 pIn = pd(uPM + pI / 26, pI - (pI / 26) * 26); int pR = int(pIn.x + 0.5);
int bn = int(aId.x + 0.5), tn = int(aId.y + 0.5); vec4 Jq = pd(pR, 24), Jr = pd(pR, 25), Ppe = pd(pR, 8), Pch = pd(pR, 9), Phd = pd(pR, 10), Pmi = pd(pR, 15), PlA = vec4(0.0), PlB = vec4(0.0), PaA = vec4(0.0), PaB = vec4(0.0), Pwr = vec4(0.0); if (bn == 3 || bn == 4 || bn == 7 || bn == 8) { PlA = pd(pR, 11); PlB = pd(pR, 12); } if (bn == 5 || bn == 6 || bn > 7) { PaA = pd(pR, 13); PaB = pd(pR, 14); Pwr = pd(pR, 16); } float pFl = floor(pIn.w), Phs = pIn.w - pFl, pQ = floor(pFl / 4.0), pHat = pFl - pQ * 4.0;
float hipY = Jq.x, knY = Jq.y, anY = Jq.z, shY = Jq.w, elY = Jr.x, nkY = Jr.y, hipX = Jr.z, shX = Jr.w, waY = hipY * 1.11;
vec3 pp = position; vPX = vec2(0.0, pQ);
{
  vec3 k3 = tn > 0 ? pd(pR, tn - 1).rgb : vec3(1.0);
  vPCol = aCol.rgb * aCol.rgb * 1.5 * k3; vPTr = pd(pR, 5).rgb;
}
if (pHat > 0.5 && tn == 3 && pp.y > nkY + (pHat > 2.5 ? 0.05 : pHat > 1.5 ? 0.07 : 0.17)) { if (pHat > 1.5) { vec3 hc = vec3(0.0, nkY + 0.15, 0.004); if (pHat > 2.5) pp = hc + (pp - hc) * mix(0.9, 0.99, smoothstep(0.02, 0.07, pp.z)); else if (pp.z < 0.03 || pp.y > nkY + 0.135) pp = hc + (pp - hc) * 0.84; if (pp.z < 0.02) { vec3 dh = pp - hc; float lh = length(dh), lm = pHat > 2.5 ? 0.103 : 0.095; if (lh > lm && pp.y > nkY + 0.08) pp = hc + dh * lm / lh; } } else { pp.x *= 0.93; pp.z = 0.005 + (pp.z - 0.005) * 0.93; pp.y = min(pp.y, nkY + 0.245); } }   // 戴帽子的人：帽子里面的头发压扁
if (bn == 12) { vec3 hc = vec3(0.0, nkY + 0.15, 0.004); float u = smoothstep(nkY + 0.02, nkY + 0.1, pp.y); pp = mix(vec3(pp.x * 1.065, pp.y + 0.021, pp.z * 1.08 + 0.004), hc + (pp - hc) * 1.045, u); }   // 头巾：头上撑开一点、肩上盖过肩带
float cy = pp.y;   // 用来算「跟着胸口转几成」的高度
bool core = true, hang = bn == 10 || bn == 11; vec3 off = vec3(0.0);
if (hang) { float sd = bn == 10 ? 1.0 : -1.0; off = pp; pp = vec3(sd * (shX - 0.006), shY - (shY - elY) * 2.06, 0.024); }
if (bn == 8 || bn == 9) { float sx = smoothstep(0.09, 0.2, abs(pp.x)), a = pp.x < 0.0 ? PaA.x : PaB.x, h = clamp(shY - pp.y, 0.0, 0.32); pp.z += h * tan(clamp(a, -0.7, 0.7)) * 0.85 * sx * mix(1.0, 0.35, smoothstep(0.35, 0.9, shY - pp.y)); float ab = pp.x < 0.0 ? PaA.z : PaB.z; pp.x += sign(pp.x) * h * max(ab - 0.09, 0.0) * 0.8 * sx; }   // 披肩、斗篷跟着手臂走，手臂不会穿出来
if (bn == 14) core = false;
if (bn == 3 || bn == 4) {
  core = false; vec4 L = bn == 3 ? PlA : PlB; float hY = hipY + Ppe.x, l1 = hipY - knY, l2 = knY - anY; vec2 h = vec2(0.0, hY), kn = h + rt(vec2(0.0, -l1), L.x), an = kn + rt(vec2(0.0, -l2), L.y); float ag; vec2 q;
  if (pp.y > anY * 3.6) { ag = mix(L.x, L.y, smoothstep(knY + 0.07, knY - 0.07, pp.y)); q = kn + rt(vec2(pp.z, pp.y - knY), ag); }
  else { ag = mix(L.y, L.z, smoothstep(anY * 1.9, anY * 1.05, pp.y)); q = an + rt(vec2(pp.z, pp.y - anY), ag); }
  objectNormal.zy = rt(objectNormal.zy, ag); pp.x += Ppe.y * clamp(q.y / hipY, 0.0, 1.0); pp.zy = q;
} else if (bn == 5 || bn == 6 || hang) {
  bool lA = bn == 5 || bn == 11; vec4 A = lA ? PaA : PaB; vec2 wr = lA ? Pwr.xy : Pwr.zw; float sd = lA ? -1.0 : 1.0, el = shY - elY, wy = shY - el * 1.87; vec3 s = vec3(sd * shX, shY - 0.012, -0.006);
  vPX.x = smoothstep(0.1, 0.02, abs(pp.y - elY)) * smoothstep(0.01, -0.03, pp.z);
  { float tw = smoothstep(elY, wy, pp.y) * wr.y * sd; vec2 c = vec2(sd * shX, 0.012); pp.xz = c + yw(pp.xz - c, tw); objectNormal.xz = yw(objectNormal.xz, tw); float bw = smoothstep(wy + 0.02, wy - 0.03, pp.y) * wr.x * sd; vec2 w2 = vec2(sd * shX, wy); pp.xy = w2 + rt(pp.xy - w2, -bw); objectNormal.xy = rt(objectNormal.xy, -bw); }   // 前臂转、手腕弯
  pp -= s; float e = elY - s.y, w = smoothstep(e + 0.055, e - 0.055, pp.y); vec2 ev = vec2(0.0, e); pp.zy = ev + rt(pp.zy - ev, A.y * w); objectNormal.zy = rt(objectNormal.zy, A.y * w); pp.xz = yw(pp.xz, -sd * A.w * w); objectNormal.xz = yw(objectNormal.xz, -sd * A.w * w);
  float u = smoothstep(0.03, -0.09, pp.y - 0.0); if (w > 0.0) u = 1.0; pp.zy = rt(pp.zy, A.x * u); objectNormal.zy = rt(objectNormal.zy, A.x * u); pp.xy = rt(pp.xy, sd * A.z * u); objectNormal.xy = rt(objectNormal.xy, sd * A.z * u);
  pp += s; cy = shY;
} else if (bn == 7) {   // 下摆：前面被往前跨的那条腿顶出去，后面被往后的那条带走；再加一点慢半拍的晃（一圈波浪从前面绕到后面）
  float d = clamp((hipY + 0.05 - pp.y) / (hipY - anY), 0.0, 1.1), dz = swg(pp, hipY, knY, anY, Ppe, PlA, PlB, (int(aId.w + 0.5) & 16) == 16 ? 0.118 : 0.1), fr = smoothstep(-0.13, 0.13, pp.z), an2 = atan(pp.z, pp.x), wv = sin(Pmi.z * 2.0 + an2 * 2.0 - d * 1.6);
  pp.z += dz * mix(1.0, 0.96, d) + (d * d * 0.04 + min(d, 0.25) * 0.02) * fr * Pmi.y + d * d * (0.012 * sin(Pmi.x * 1.3 + an2 * 3.0) + 0.014 * Pmi.y * wv); pp.x += d * d * (Pmi.y * 0.045 * sin(Pmi.z - 0.9) + 0.008 * sin(Pmi.x + an2 * 2.0) + 0.012 * Pmi.y * wv * cos(an2)); pp.y += abs(dz) * 0.05;
  cy = hipY;
} else if (bn == 8) {   // 斗篷：跟着胸口，下面被风和走路往后带
  float d = clamp((shY - pp.y) / (shY - anY), 0.0, 1.0), an2 = atan(pp.z, pp.x); pp.z += swg(pp, hipY, knY, anY, Ppe, PlA, PlB, 0.12); pp.z -= d * d * (0.13 * Pmi.y * Pmi.w * smoothstep(0.08, -0.08, pp.z) + 0.02 * sin(Pmi.x + an2 * 2.0) + 0.02 * Pmi.y * sin(Pmi.z * 2.0 + an2 * 3.0 - d * 2.0)); pp.x += d * d * (0.05 * Pmi.y * sin(Pmi.z - 1.2) + 0.012 * sin(Pmi.x * 0.8 + an2 * 3.0)); pp.x *= 1.0 + 0.05 * d * Pmi.y; cy = max(pp.y, waY + 0.2);
} else if (bn == 9) cy = shY;
if (core) {
  vec3 c;
  if (bn == 2 || bn == 12) { float w = bn == 2 ? smoothstep(nkY - 0.055, nkY + 0.055, pp.y) : smoothstep(nkY - 0.05, nkY + 0.07, pp.y); c = vec3(0.0, nkY, -0.006); pp -= c; pp.zy = rt(pp.zy, Phd.y * w); pp.xy = rt(pp.xy, Phd.z * w); pp.xz = yw(pp.xz, Phd.x * w); pp += c; objectNormal.zy = rt(objectNormal.zy, Phd.y * w); objectNormal.xy = rt(objectNormal.xy, Phd.z * w); objectNormal.xz = yw(objectNormal.xz, Phd.x * w); }
  float hb = -Phd.w * smoothstep(waY + 0.12, shY + 0.03, cy); c = vec3(0.0, waY + 0.2, 0.0); pp.zy = c.zy + rt(pp.zy - c.zy, hb); objectNormal.zy = rt(objectNormal.zy, hb);
  float wc = smoothstep(waY - 0.05, waY + 0.24, cy); c = vec3(0.0, waY, 0.0); pp -= c; pp.zy = rt(pp.zy, -Pch.y * wc); pp.xy = rt(pp.xy, Pch.z * wc); pp.xz = yw(pp.xz, Pch.x * wc); pp += c; objectNormal.zy = rt(objectNormal.zy, -Pch.y * wc); objectNormal.xy = rt(objectNormal.xy, Pch.z * wc); objectNormal.xz = yw(objectNormal.xz, Pch.x * wc);
  if (bn == 0) pp.z += 0.004 * Pch.w * smoothstep(waY + 0.05, waY + 0.22, cy) * step(0.0, pp.z);
  float pk = bn == 7 ? 1.0 - 0.75 * clamp((hipY - pp.y) / hipY, 0.0, 1.0) : 1.0; c = vec3(0.0, hipY, 0.0); pp -= c; pp.xy = rt(pp.xy, Ppe.z * pk); pp.xz = yw(pp.xz, Ppe.w * pk); pp += c; pp.x += Ppe.y * pk; pp.y += Ppe.x * pk; objectNormal.xz = yw(objectNormal.xz, Ppe.w * pk);
}
if (hang) {   // 提着的东西：挂在手上直直垂下去，走路时像钟摆一样晃一点
  float sw = Pmi.y * 0.1 * sin(Pmi.z + (bn == 10 ? 2.4 : 5.4)) + 0.012 * sin(Pmi.x), sx = Pmi.y * 0.05 * sin(Pmi.z * 2.0) + 0.01 * sin(Pmi.x * 0.7); if (bn == 11) { sw = -(PaA.x - 0.22) * 0.9; sx = 0.0; } off.zy = rt(off.zy, sw); off.xy = rt(off.xy, sx); objectNormal = normal; objectNormal.zy = rt(objectNormal.zy, sw); pp += off;
}
vPP = pp; vPLH = vec4(pIn.y, pIn.z, Phs, pHat); vPI = ivec4(pR, bn, int(aId.z + 0.5), int(aId.w + 0.5)); vPU = uv; vPU2 = aU2; vPS = normalize(uSunP * mat3(batchingMatrix)); vPA = vec2(1.0); vPH = pd(pR, 17);
if (pQ < 1.5) {   // 自己挡自己：头投在肩上、手臂投在身上（每个顶点算一次，比每个像素便宜得多）
    float ss = 1.0, am = 1.0; vec3 ps = vPS;
    vec4 Hd = pd(pR, 17), sA = pd(pR, 18), eA = pd(pR, 19), wA = pd(pR, 20), sB = pd(pR, 21), eB = pd(pR, 22), wB = pd(pR, 23); float hs = Hd.y < 1.45 ? 0.9 : 1.0; vec3 P = pp, nk = mix(0.5 * (sA.xyz + sB.xyz), Hd.xyz, 0.42); bool hd = bn == 2; float hW = Hd.y - 0.12;
    if (!hd || P.y < hW) ss *= 1.0 - pCap(P, ps, Hd.xyz - vec3(0.0, 0.035, 0.0), Hd.xyz + vec3(0.0, 0.03, 0.0), 0.075 * hs, 0.088 * hs);   // 头投在肩膀、脖子上
    if (bn != 5) ss *= 1.0 - pCap(P, ps, sA.xyz, eA.xyz, 0.052, 0.045) * (bn == 0 || bn == 9 || bn == 8 ? smoothstep(-0.02, 0.05, sA.y - P.y) : 1.0); ss *= 1.0 - (bn == 5 ? 0.0 : pCap(P, ps, eA.xyz, wA.xyz, 0.042, 0.034));
    if (bn != 6) ss *= 1.0 - pCap(P, ps, sB.xyz, eB.xyz, 0.052, 0.045) * (bn == 0 || bn == 9 || bn == 8 ? smoothstep(-0.02, 0.05, sB.y - P.y) : 1.0); ss *= 1.0 - (bn == 6 ? 0.0 : pCap(P, ps, eB.xyz, wB.xyz, 0.042, 0.034));
    if (bn == 5 || bn == 6 || bn > 9) { vec3 hp = vec3(0.0, hipY, 0.0) + Ppe.yxx * vec3(1.0, 1.0, 0.0); ss *= 1.0 - pCap(P, ps, hp, 0.5 * (sA.xyz + sB.xyz) - vec3(0.0, 0.07, 0.0), 0.12, 0.125); am *= 1.0 - 0.5 * pNear(P, hp, 0.5 * (sA.xyz + sB.xyz) - vec3(0.0, 0.06, 0.0), 0.115); }
    else if (bn == 0 || bn == 7) { float r1 = pNear(P, sA.xyz - vec3(0.0, 0.06, 0.0), eA.xyz, 0.05), r2 = pNear(P, eA.xyz, wA.xyz, 0.04), r3 = pNear(P, sB.xyz - vec3(0.0, 0.06, 0.0), eB.xyz, 0.05), r4 = pNear(P, eB.xyz, wB.xyz, 0.04); am *= 1.0 - 0.5 * max(max(r1, r2), max(r3, r4)); am *= 1.0 - 0.3 * smoothstep(0.2, 0.02, Hd.y - 0.1 - P.y) * smoothstep(0.14, 0.05, length(P.xz - Hd.xz)); }
    else if (bn == 3 || bn == 4) am *= mix(0.5, 1.0, smoothstep(hipY - 0.1, knY * 0.9, P.y));

  vPA = vec2(ss, am);
}
`;
const FRAG_H = /* glsl */`
uniform highp sampler2D uPD; uniform sampler2D uPT, uFN, uCN; uniform highp sampler2DArray uDt; uniform float uOK, uLan;
vec4 pd(int r, int i) { return texelFetch(uPD, ivec2(i, r), 0); }
float pIG(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
const FRAG_C = /* glsl */`
{ float fN = pIG(gl_FragCoord.xy); if (fN < vPLH.x || fN >= vPLH.y) discard; }
int pm = vPI.z, pfl = vPI.w, pbn = vPI.y; vec3 pc = vPCol; float pRo = 0.9, pMe = 0.0, pAO = 1.0, pGl = 0.0, pSh = 0.0, pw = fwidth(vPU.x) + fwidth(vPU.y); vec2 pBp = vec2(0.0); bool pU = (pfl & 1) == 1 && uOK > 0.5, pFa = (pfl & 4) == 4, pNr = vPX.y < 1.5 && (pfl & 32) == 0;
bool isC = pm < 2 || pm == 8 || pm == 9, isS = pm == 4 || pm == 5 || pm == 14, isH = pm == 6; diffuseColor.a = 1.0;
vec4 pT = vec4(1.0), pA = vec4(0.5, 0.5, 1.0, 1.0); { vec2 gx = dFdx(vPU2), gy = dFdy(vPU2); if (pFa) { pT = textureGrad(uPT, vPU2, gx, gy); pA = textureGrad(uFN, vPU2, gx, gy); } else if (pU) pA = textureGrad(uCN, vPU2, gx, gy); }   // 只查用得到的那张
if (pU) { pBp = (pA.xy - 0.50196) * 2.0; pAO = pA.z; }
int pLy = pm == 0 ? 0 : pm == 2 ? 2 : pm == 9 ? 3 : isS ? 4 : 1; vec4 pD = pNr ? texture(uDt, vec3(isS && pU ? vPU2 * 62.0 : vPU * (pm == 2 ? 24.0 : pm == 0 ? 27.0 : 30.0), float(pLy))) : vec4(0.5, 0.5, 0.5, 1.0); vec2 pDn = (pD.xy - 0.5) * 2.0;
if (isC) {
  float n1 = nzN(vPU * 7.0 + vPLH.z * 90.0), n2 = nzN(vPU * vec2(31.0, 23.0) + 5.0), f = pNr ? 1.0 - smoothstep(0.0015, 0.0045, pw * uPxK) : 0.0;
  if (pm == 0) { pc *= 0.9 + 0.2 * pD.z * (0.4 + 0.6 * f) + 0.06 * (n2 - 0.5); pBp += pDn * 0.55; pRo = 0.84; pSh = 0.25; }
  else if (pm == 1) { pc *= 0.86 + 0.28 * pD.z + 0.1 * (n2 - 0.5); pBp += pDn * 0.62; pRo = 0.95; pSh = 0.6; }
  else if (pm == 9) { pc *= (0.62 + 0.5 * pD.z) * (0.82 + 0.3 * n1); pBp += pDn * 0.3; pRo = 0.76; pSh = 1.1; }
  else { pc *= 0.72 + 0.5 * pD.z + 0.22 * (n2 - 0.5); pBp += pDn * 0.35; pRo = 0.62; }
  if (pm != 8) {   // 下摆：折进去的边 + 一针一针的缝线；有钱一点的人镶一条织带
    float a = max(pw, 0.0011), st = smoothstep(a * 1.4, 0.0, abs(vPU.y - 0.0135) - 0.0005) * step(0.3, fract(vPU.x * 170.0)) * (1.0 - smoothstep(0.0025, 0.006, pw * uPxK)); pc *= mix(1.0, 0.6, st); pBp.y += 0.5 * smoothstep(0.003, 0.0, abs(vPU.y - 0.0155)) * f;
    if ((pfl & 2) == 2 && vPLH.z > 0.52) { float bv = (vPU.y - 0.018) / 0.026; if (bv > 0.0 && bv < 1.0) { vec2 q = vec2(abs(fract(vPU.x * 38.0) - 0.5), abs(bv - 0.5)); float dm = smoothstep(0.06, 0.0, abs(q.x + q.y - 0.34)), eg = smoothstep(0.38, 0.44, q.y); vec3 g2 = vec3(0.5, 0.34, 0.1); pc = mix(vPTr * (0.75 + 0.4 * pD.z), g2 * (0.7 + 0.5 * pD.z), max(dm, eg) * (1.0 - smoothstep(0.004, 0.012, pw * uPxK)) + 0.3 * smoothstep(0.004, 0.012, pw * uPxK)); } }
  }
  pc *= 0.88 + 0.22 * n1; pRo = mix(pRo, 0.62, vPX.x * 0.7); pc *= 1.0 + 0.1 * vPX.x;   // 染得有深有浅；手肘磨亮
  { float d = smoothstep(0.3, 0.02, vPP.y) * (0.35 + 0.8 * n2) * (pbn == 7 || pbn == 8 ? 1.0 : 0.6); pc = mix(pc, vec3(0.3, 0.255, 0.2) * (0.6 + 0.5 * n2), clamp(d, 0.0, 0.62)); }   // 下摆沾灰
  pc *= mix(vec3(1.0), pow(max(pc, vec3(0.02)), vec3(0.35)) * 0.9 + 0.1, (1.0 - pAO) * 0.8);
} else if (pm == 2) {
  float w = nzN(vPU * vec2(26.0, 19.0) + 3.0), w2 = nzN(vPU * 70.0 + vPLH.z * 50.0); pc *= 0.62 + 0.42 * w + 0.24 * pD.z; pBp += pDn * 0.42; pRo = 0.42 + 0.26 * w + 0.12 * w2; pc = mix(pc, pc * 1.7 + 0.02, smoothstep(0.62, 0.8, w2) * 0.35 * smoothstep(0.9, 1.0, pAO));   // 磨白的地方
  float st = smoothstep(0.0024, 0.0, abs(vPU.y - 0.009) - 0.0006) * step(0.35, fract(vPU.x * 95.0)) * (1.0 - smoothstep(0.003, 0.008, pw * uPxK)); pc = mix(pc, vec3(0.36, 0.28, 0.17) * 0.8, st * 0.75); if (vPP.y < 0.3) pc = mix(pc, vec3(0.3, 0.255, 0.2) * 0.8, smoothstep(0.16, 0.0, vPP.y) * (0.2 + 0.5 * w2));
} else if (pm == 3) { pRo = 0.34 + 0.2 * nzN(vPU * 90.0); pMe = 0.85; }
else if (isS) {
  if (pU) { pc *= pT.rgb; pGl = clamp((1.0 - pT.a) / 0.85, 0.0, 1.0); } float ey = smoothstep(0.55, 0.85, pGl); pBp += pDn * 0.2 * (1.0 - ey); pc *= 0.97 + 0.06 * pD.z; pRo = mix(mix(0.56, 0.36, smoothstep(0.05, 0.4, pGl)), 0.05, ey) + (1.0 - ey) * 0.08 * (nzN(vPU2 * 300.0) - 0.5); if (ey > 0.5) isS = false;
} else if (isH) {
  float a = pU ? pT.a : 1.0, eg = 1.0 - abs(vPU.x * 2.0 - 1.0); a -= (1.0 - smoothstep(0.0, 0.42, eg)) * (0.25 + 1.1 * (1.0 - pT.r)); a = clamp((a - 0.4) / max(fwidth(a), 0.1) + 0.5, 0.0, 1.0); if (a < 0.03) discard; diffuseColor.a = a; pc *= (0.35 + 1.15 * pT.r) * (0.55 + 0.6 * pAO); pRo = 0.6; pBp *= 0.8;
} else if (pm == 10) { float g = nzN(vec2(vPU.x * 90.0, vPU.y * 7.0)), g2 = nzN(vec2(vPU.x * 300.0, vPU.y * 16.0)); pc *= 0.6 + 0.55 * g + 0.25 * g2; pRo = 0.72; pBp.x += (g2 - 0.5) * 0.3; }
else if (pm == 13) { float g = nzN(vPU * 60.0), g2 = nzN(vPU * 160.0); pc *= (0.7 + 0.4 * g + 0.25 * (g2 - 0.5)) * mix(vec3(1.0), vec3(0.5, 0.36, 0.26), clamp((1.0 - pAO) * 1.5, 0.0, 1.0)); pRo = 0.68; }
else if (pm == 12) { pc *= 0.8 + 0.4 * nzN(vPU * 200.0); pRo = 0.6; }
diffuseColor.rgb = max(pc, vec3(0.0)); vec3 pTg = vec3(0.0, 1.0, 0.0);
`;
const FRAG_N = /* glsl */`
{   // 凹凸：沿着零件自己的横、直方向推法线
  vec2 st = pU ? vPU2 : vec2(vPU.x, -vPU.y); vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(st), s1 = dFdy(st); vec3 a = cross(q1, normal), b = cross(normal, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; T *= inversesqrt(max(dot(T, T), 1e-20)); B *= inversesqrt(max(dot(B, B), 1e-20)); pTg = B; if (pNr) normal = normalize(normal + (T * pBp.x + B * pBp.y) * faceDirection);
}
`;
// 光：皮肤透一点红、布边缘有绒毛的柔光、丝绒的亮边、头发两条亮带；自己挡自己的影子
const FRAG_L = /* glsl */`
#include <lights_fragment_end>
{
  vec3 pL = directLight.direction, pV = geometryViewDir; float nl = dot(normal, pL), nv = saturate(dot(normal, pV)), rim = pow(1.0 - nv, 3.0), bk = saturate(dot(-pV, pL)); vec3 dC = directLight.color, sc = dC * diffuseColor.rgb * RECIPROCAL_PI; float ss = 1.0, am = 1.0;
  ss = vPA.x; am = vPA.y; if (vPH.w > 0.01 && vPP.y < vPH.y + 0.045 && vPS.y > 0.03) { float t = (vPH.y + 0.055 - vPP.y) / vPS.y; vec2 q = vPP.xz + vPS.xz * t - vPH.xz; ss *= smoothstep(vPH.w - 0.012 - t * 0.05, vPH.w + 0.012 + t * 0.05, length(q * vec2(1.06, 0.95))); }   // 帽檐投在脸上
  if (uLan > 0.01 && vPX.y < 2.5 && pd(vPI.x, 21).w > 0.5) { vec3 P = vPP, lp = pd(vPI.x, 23).xyz + vec3(0.0, -0.2, 0.02), d = lp - P; float l2 = dot(d, d); vec3 nL = normalize(d) * 1.0, wN = inverseTransformDirection(normal, viewMatrix), lW = inverseTransformDirection(pL, viewMatrix); vec2 s = normalize(vPS.xz + 1e-5), w2 = normalize(lW.xz + 1e-5); float cY = dot(s, w2), sY = s.x * w2.y - s.y * w2.x; vec3 nW = vec3(nL.x * cY - nL.z * sY, nL.y, nL.x * sY + nL.z * cY); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.56, 0.22) * uLan * 0.075 / (l2 + 0.03) * (saturate(dot(wN, nW)) * 0.85 + 0.15); }   // 提灯照亮自己
  am *= pAO; reflectedLight.directDiffuse *= ss * mix(1.0, pAO, 0.45); reflectedLight.directSpecular *= ss * pAO; reflectedLight.indirectDiffuse *= am * 1.12; reflectedLight.indirectSpecular *= am; dC *= ss; sc *= ss;
  if (isS) {
    vec3 w = vec3(0.17, 0.09, 0.065); reflectedLight.directDiffuse += max((vec3(nl) + w) / (1.0 + w) - vec3(saturate(nl)), 0.0) * sc * vec3(0.7, 0.45, 0.38); reflectedLight.indirectDiffuse *= vec3(1.05, 0.985, 0.95); reflectedLight.directDiffuse += rim * bk * dC * vec3(0.13, 0.05, 0.028);
    if (pm == 14) reflectedLight.directDiffuse += dC * (0.25 + 0.75 * bk) * saturate(0.25 - nl) * vec3(0.3, 0.06, 0.03) * mix(0.3, 1.0, pAO);   // 耳朵透红
  } else if (isC) {
    reflectedLight.directDiffuse += sc * rim * pSh * saturate(nl * 0.7 + 0.3) + dC * rim * bk * 0.05 * pSh * (diffuseColor.rgb + 0.05); reflectedLight.indirectDiffuse *= 1.0 + 0.55 * rim * min(pSh, 1.6); if (pm == 9) reflectedLight.directDiffuse *= 0.72 + 0.5 * pow(1.0 - nv, 1.5); if (pm == 0) reflectedLight.directDiffuse += saturate(-nl) * 0.2 * sc;   // 亚麻薄，背光会透一点
  } else if (isH) {
    float th = dot(pTg, normalize(pL + pV)) + (pT.r - 0.5) * 0.22, s1 = pow(max(1.0 - (th - 0.12) * (th - 0.12), 0.0), 90.0), s2 = pow(max(1.0 - (th + 0.1) * (th + 0.1), 0.0), 30.0), k = smoothstep(-0.3, 0.4, nl); reflectedLight.directSpecular *= 0.25; reflectedLight.directSpecular += dC * k * (0.02 * s1 + diffuseColor.rgb * 0.2 * s2) * pAO; reflectedLight.directDiffuse += sc * 0.25 * saturate(0.4 - nl) + dC * rim * bk * (0.03 + diffuseColor.rgb * 0.9);   // 逆光时发丝亮一圈
  } else if (pm == 5) { vec3 rf = inverseTransformDirection(reflect(-pV, normal), viewMatrix); reflectedLight.directSpecular += (hemisphereLights[0].skyColor * 0.09 * smoothstep(0.1, 0.55, rf.y) + dC * 0.5 * smoothstep(0.93, 0.97, dot(normalize(rf * vec3(1.0, 1.0, 1.0)), normalize(inverseTransformDirection(pL, viewMatrix) + vec3(0.0, 0.1, 0.0)))) + dC * 0.05 * smoothstep(0.82, 0.86, dot(normal, normalize(pV + vec3(-0.22, 0.5, 0.0))))) * smoothstep(0.55, 0.85, pGl);   // 眼睛：映着天光和太阳的一点亮
  } else if (pm == 12) reflectedLight.directDiffuse += saturate(-nl) * 0.55 * sc;
  else if (pm == 11) reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse * 0.5, vPCol * vec3(5.5, 4.4, 3.0) * (0.75 + 0.25 * smoothstep(0.09, 0.03, length(vPP - pd(vPI.x, 23).xyz + vec3(0.0, 0.19, 0.0)))), uLan);
}
`;
const PMAX = 150, IMAX = 840;

// 只算形状和料子的小图（另外一条线可以先算好，见 geow.js）→ { G: { 名字: [四级的形状] }, W: 料子图 }
export function peopleGeo() { if (!GEO) return null; const UK = unpack(), G = {}; for (const n in MAKE) G[n] = [0, 1, 2, 3].map((q) => assemble(UK, MAKE[n], q)); return { G, W: weave() }; }
// 造一整套：scene＝场景、night(sh, 位置变量, 权重, 颜色)＝照夜灯（map.js 的 addNightGround）、shadeK()＝现在的影子该多深
export function buildPeople({ geo = null, half = false, night = null, sunDir, layer = 1 }) {
  if (!GEO) return { mesh: new THREE.Object3D(), shadow: new THREE.Object3D(), tris: {}, ms: [0, 0, 0], verts: 0, atlas: null, mat: null, fine: 0, count: 0, begin() {}, shade() {}, full: () => true, put() {}, end() {} };
  const names = Object.keys(MAKE), G = {}, tris = {}; let nv = 0, ni = 0; const all = [], t0 = performance.now(), PG = geo || peopleGeo();
  for (const n of names) G[n] = [0, 1, 2, 3].map((q) => { const g = PG.G[n][q]; (tris[n] = tris[n] || []).push(g ? g.index.count / 3 : 0); if (g) { nv += g.attributes.position.count; ni += g.index.count; all.push(g); } return g; });
  const t1 = performance.now(), data = new Float32Array(NTX * 4 * (PMAX + Math.ceil(IMAX / NTX))), tex = new THREE.DataTexture(data, NTX, data.length / (NTX * 4), THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const U = { uPD: { value: tex }, uPT: { value: null }, uFN: { value: null }, uCN: { value: null }, uDt: { value: weaveTex(PG.W) }, uOK: { value: 0 }, uLan: { value: 0 }, uSunP: { value: new THREE.Vector3(0, 1, 0) } }, t2 = performance.now();
  // 三张图在背景解开，好了才接上（之前先用平的；手机用一半大小）
  { const L = new THREE.ImageBitmapLoader(); L.setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(half ? { resizeWidth: 1024, resizeHeight: 1024, resizeQuality: 'medium' } : {}) }); let k = 0;
    for (const [n, u, c] of [['ppl_c', 'uPT', 1], ['ppl_fn', 'uFN', 0], ['ppl_cn', 'uCN', 0]]) L.load(TEX + n + '.webp', (b) => { const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = c ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; U[u].value = t; if (++k === 3) U.uOK.value = 1; }, undefined, () => console.warn('行人贴图载不到：' + n)); }
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.FrontSide }); mat.alphaToCoverage = true; mat.name = 'people';
  mat.customProgramCacheKey = () => 'people-15';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, NZ_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n#define uPM ' + PMAX + '\nattribute vec2 aU2; attribute vec4 aCol; attribute vec4 aId; uniform vec3 uSunP;\n' + VARY + POSE + CAPS + SWG)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + VERT).replace('#include <begin_vertex>', 'vec3 transformed = pp;\nvPW4 = (modelMatrix * batchingMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + NZ_GLSL + VARY + FRAG_H).replace('#include <color_fragment>', FRAG_C)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRo;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pMe;')
      .replace('#include <normal_fragment_maps>', FRAG_N).replace('#include <lights_fragment_end>', FRAG_L);
    if (night) night(sh, 'vPW4', 'pAO', 'diffuseColor.rgb * clamp(0.12 / max(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.01), 1.0, 2.0)', 0.25);
  };
  const mesh = new THREE.BatchedMesh(IMAX, nv, ni, mat), id = {}; for (const n of names) id[n] = G[n].map((g) => (g ? mesh.addGeometry(g) : -1));
  for (const g of all) g.dispose();
  for (let i = 0; i < IMAX; i++) { mesh.addInstance(id.tunic[3]); mesh.setVisibleAt(i, false); }
  mesh.frustumCulled = false; mesh.sortObjects = false; mesh.receiveShadow = true; mesh.layers.set(layer); mesh.name = 'people';
  // ---- 脚下的影子 ----
  const SMAX = 48, quad = new THREE.PlaneGeometry(1, 1, 6, 1).rotateX(-PI / 2), sg = new THREE.InstancedBufferGeometry(); sg.setIndex(quad.index); sg.setAttribute('position', quad.attributes.position); sg.setAttribute('normal', quad.attributes.normal);
  const sA = new THREE.InstancedBufferAttribute(new Float32Array(SMAX * 4), 4), sB = new THREE.InstancedBufferAttribute(new Float32Array(SMAX * 4), 4), sC = new THREE.InstancedBufferAttribute(new Float32Array(SMAX * 4), 4); for (const [n, a] of [['sA', sA], ['sB', sB], ['sC', sC]]) { a.setUsage(THREE.DynamicDrawUsage); sg.setAttribute(n, a); }
  const SU = { uPD: U.uPD, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSK: { value: 0.6 }, uLan: U.uLan }, sm = new THREE.ShadowMaterial({ color: 0x05070c, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -220, side: THREE.DoubleSide }); sm.name = 'peopleShadow';
  sm.customProgramCacheKey = () => 'people-shadow-7';
  sm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SU);
    // sA＝脚的位置 xyz、身高倍数；sB＝朝向、地面往 x / z 斜多少、淡到几成；sC＝第几个人、裙摆半径、裙摆离地、提灯
    sh.vertexShader = 'attribute vec4 sA; attribute vec4 sB; attribute vec4 sC; varying vec3 vG; flat varying vec4 vF1; flat varying vec4 vF2; flat varying vec4 vF4; flat varying vec4 vF5; flat varying vec4 vF6; uniform vec3 uSun;\n' + POSE + sh.vertexShader.replace('#include <begin_vertex>', `
      vec2 H = normalize(uSun.xz + 1e-5); float ln = min(1.9 * sA.w * length(uSun.xz) / max(uSun.y, 0.05), 4.6), lk = 1.0 + 1.6 * sC.w, al = mix(0.62 * sA.w * lk, -max(ln + 0.3, 2.2 * sC.w), position.x + 0.5), sdw = position.z * 1.4 * sA.w * lk; vec2 o = H * al + vec2(-H.y, H.x) * sdw;
      vec3 transformed = vec3(sA.x + o.x, sA.y + dot(o, sB.yz) + 0.018, sA.z + o.y); vG = vec3(o.x, dot(o, sB.yz), o.y);
      int r = int(sC.x + 0.5); vec4 LA = pd(r, 11), LB = pd(r, 12), pe = pd(r, 8); float hy = pd(r, 0).w, kn = pd(r, 1).w, an = pd(r, 2).w, hp = hy + pe.x;
      vec2 kA = vec2(0.0, hp) + rt(vec2(0.0, kn - hy), LA.x), fA = kA + rt(vec2(0.0, an - kn), LA.y), kB = vec2(0.0, hp) + rt(vec2(0.0, kn - hy), LB.x), fB = kB + rt(vec2(0.0, an - kn), LB.y);
      vF1 = vec4(kA, fA); vF2 = vec4(kB, fB); vF4 = vec4(hp, pe.y, pd(r, 6).w, float(r)); vF5 = vec4(sB.x, sB.w, sC.y, sC.z); vF6 = vec4(sC.w, 0.0, 0.0, 0.0); vG /= sA.w;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vG; flat varying vec4 vF1; flat varying vec4 vF2; flat varying vec4 vF4; flat varying vec4 vF5; flat varying vec4 vF6; uniform vec3 uSun; uniform float uSK, uLan; uniform highp sampler2D uPD; vec4 pd(int r, int i) { return texelFetch(uPD, ivec2(i, r), 0); }
      // 从地上这一点往太阳看，被一根「胶囊」（a 到 b、粗细 ra 到 rb）挡住几成；越高的地方影子边越糊
      float cap(vec3 o, vec3 d, vec3 a, vec3 b, float ra, float rb) { vec3 ba = b - a, oa = a - o; float bb = dot(ba, ba), bd = dot(ba, d), od = dot(oa, d), ob = dot(oa, ba), den = max(bb - bd * bd, 1e-5), t = clamp((od * bd - ob) / den, 0.0, 1.0); vec3 p = oa + ba * t; float h = max(dot(p, d), 0.0), r = mix(ra, rb, t), w = 0.012 + h * 0.028; return 1.0 - smoothstep(r - w, r + w, length(p - d * h)); }`)
      .replace(/gl_FragColor = vec4\( color, opacity \* \( 1\.0 - getShadowMask\(\) \) \);/, `
      float cy = cos(vF5.x), sy = sin(vF5.x); mat2 M = mat2(cy, sy, -sy, cy); vec3 o = vec3(M * vG.xz, vG.y).xzy, d = normalize(vec3(M * uSun.xz, uSun.y)).xzy; float hx = vF4.z, k = 1.0; int r = int(vF4.w + 0.5); vec4 Hd = pd(r, 17), A0 = pd(r, 18), A1 = pd(r, 19), A2 = pd(r, 20), B0 = pd(r, 21), B1 = pd(r, 22), B2 = pd(r, 23); vec3 ch = 0.5 * (A0.xyz + B0.xyz), px = vec3(vF4.y, 0.0, 0.0);
      k *= 1.0 - cap(o, d, vec3(vF4.y, vF4.x, 0.0), ch - vec3(0.0, 0.06, 0.0), 0.14, 0.155); k *= (1.0 - cap(o, d, Hd.xyz - vec3(0.0, 0.04, 0.0), Hd.xyz + vec3(0.0, 0.05, 0.0), 0.075, 0.09)) * (1.0 - cap(o, d, ch, Hd.xyz - vec3(0.0, 0.05, 0.0), 0.1, 0.07)); if (Hd.w > 0.01) { float t = (Hd.y + 0.055 - o.y) / max(d.y, 0.03); vec2 q = o.xz + d.xz * t - Hd.xz; k *= smoothstep(Hd.w - 0.02, Hd.w + 0.03, length(q)); }
      vec3 kA = vec3(-hx, vF1.y, vF1.x), fA = vec3(-hx, vF1.w, vF1.z), kB = vec3(hx, vF2.y, vF2.x), fB = vec3(hx, vF2.w, vF2.z);
      k *= (1.0 - cap(o, d, vec3(-hx, vF4.x, 0.0) + px, kA + px * 0.5, 0.08, 0.06)) * (1.0 - cap(o, d, kA + px * 0.5, fA, 0.058, 0.045)) * (1.0 - cap(o, d, vec3(hx, vF4.x, 0.0) + px, kB + px * 0.5, 0.08, 0.06)) * (1.0 - cap(o, d, kB + px * 0.5, fB, 0.058, 0.045));
      k *= (1.0 - cap(o, d, fA - vec3(0.0, 0.04, 0.03), fA + vec3(0.0, -0.04, 0.15), 0.035, 0.035)) * (1.0 - cap(o, d, fB - vec3(0.0, 0.04, 0.03), fB + vec3(0.0, -0.04, 0.15), 0.035, 0.035));
      k *= (1.0 - cap(o, d, A0.xyz, A1.xyz, 0.055, 0.047)) * (1.0 - cap(o, d, A1.xyz, A2.xyz, 0.045, 0.032)) * (1.0 - cap(o, d, B0.xyz, B1.xyz, 0.055, 0.047)) * (1.0 - cap(o, d, B1.xyz, B2.xyz, 0.045, 0.032));
      if (vF5.z > 0.01) k *= 1.0 - cap(o, d, vec3(0.0, vF5.w, 0.5 * (vF1.z + vF2.z)), vec3(0.0, vF4.x + 0.08, 0.0), vF5.z, 0.13);
      vec2 q1 = o.xz - vec2(-hx, vF1.z + 0.05), q2 = o.xz - vec2(hx, vF2.z + 0.05); float g1 = exp(-dot(q1 * vec2(1.4, 0.8), q1 * vec2(1.4, 0.8)) / 0.011) * smoothstep(0.24, 0.06, vF1.w), g2 = exp(-dot(q2 * vec2(1.4, 0.8), q2 * vec2(1.4, 0.8)) / 0.011) * smoothstep(0.24, 0.06, vF2.w), rr = 0.3 + vF5.z * 0.5;
      float ao = 1.0 - (1.0 - 0.6 * max(g1, g2)) * (1.0 - (vF5.z > 0.01 ? 0.42 : 0.24) * exp(-dot(o.xz, o.xz) / (rr * rr))), ed = smoothstep(4.6, 2.4, length(vG.xz)); float al = 1.0 - (1.0 - uSK * getShadowMask() * (1.0 - k) * ed) * (1.0 - ao); vec3 cc = color;
      if (vF6.x > 0.5) { vec3 lp = B2.xyz + vec3(0.0, -0.2, 0.0) - o; float l2 = dot(lp, lp), g = uLan * 0.3 / (l2 + 0.25) * smoothstep(1.65, 0.7, length(o.xz)) * (1.0 - 0.75 * max(g1, g2)); cc = mix(cc, vec3(1.0, 0.5, 0.17) * 0.55, g / max(g + al, 1e-3)); al = 1.0 - (1.0 - al) * (1.0 - g); }   // 提灯照在地上的一圈暖光
      gl_FragColor = vec4(cc, vF5.y * al);`);
    if (!sh.fragmentShader.includes('uSK * getShadowMask')) console.error('three 的 ShadowMaterial 改了，行人的影子没接上');
  };
  const shm = new THREE.Mesh(sg, sm); shm.frustumCulled = false; shm.receiveShadow = true; shm.layers.set(layer); shm.renderOrder = 1; shm.name = 'peopleShadow'; sg.instanceCount = 0;
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), pv = new THREE.Vector3(), sv = new THREE.Vector3(), shown = new Uint8Array(IMAX), cur = new Int16Array(IMAX).fill(-1), HMAX = half ? 0 : 1, HD = [2.55, 2.95];   // 特写版：只给最近的一个人（两个就要多花 0.8 毫秒，近版已经很细）；离脚底 2.55 米（站着看大约离人 2 米）换上、2.95 米换下，跨过去以后 0.35 秒内淡完（不照距离淡，站定了边缘才不会有点点）
  let np = 0, nI = 0, nS = 0, last = 0, fine = 0, hero = 0; const cL = [0, 0, 0, 0, 0];
  const api = {
    mesh, shadow: shm, tris, ms: [t1 - t0, t2 - t1, performance.now() - t2], verts: nv, atlas: U.uPT, mat, U, get fine() { return fine; }, get count() { return np; },
    begin() { np = nI = nS = fine = hero = 0; SU.uSun.value.copy(sunDir()).normalize(); U.uSunP.value.copy(SU.uSun.value); },
    shade(k) { SU.uSK.value = k; U.uLan.value = k < 0.3 ? 1 : k < 0.55 ? 0.55 : 0; },
    full: () => np >= PMAX - 1,
    // 放一个人：p＝这个人（outfit 填好的）、位置、朝向、走到一步的哪里、走还是站、秒、三级各盖到几成 [近, 近+中, 全部]、地面斜度；特写那级照 p.d（离镜头几米）自己算
    put(p, x, y, z, yaw, ph, k, T, c0, c1, c2, gx = 0, gz = 0, sh = 0) {
      if (np >= PMAX) return; const r = np++, o = r * NTX * 4, C = p.cols, J = p.J, lan = U.uLan.value > 0.3; for (let i = 0; i < 8; i++) { data[o + i * 4] = C[i * 3]; data[o + i * 4 + 1] = C[i * 3 + 1]; data[o + i * 4 + 2] = C[i * 3 + 2]; data[o + i * 4 + 3] = data[o + 96 + i] = J[i]; }
      const hold = lan && p.lan ? 'lantern' : p.item; p.hold = hold; poseOf(p, ph, k, T, data, o + 32); m4.compose(pv.set(x, y, z), q4.setFromEuler(e4.set(0, yaw, 0)), sv.set(p.hs * p.wide, p.hs, p.hs * p.wide));
      // 近、中、远三级也是跨过去以后 0.35 秒内淡完（2026-12-28）：以前照距离淡，人站在交界那一段不动，衣服边上就一直是一格格的点（站在广场出生的地方看到的那两个人刚好就是）
      { const dt = T - (p.fT ?? -9), go = (n, c) => { const on = c > (p[n + 'n'] ? 0.2 : 0.6); p[n + 'n'] = on; return (p[n] = dt > 0.5 || dt < 0 ? (on ? 1 : 0) : clamp((p[n] || 0) + (on ? dt : -dt) / 0.35)); }, a = go('f0', c0), b = go('f1', c1); p.fT = T; c1 = Math.min(c2, b); c0 = Math.min(c1, a); }
      let hr = 0; { const d = p.d ?? 2, on = c0 > 0.004 && hero < HMAX && d < (p.hon ? HD[1] : HD[0]), dt = T - (p.hT ?? -9); p.hk = dt > 0.5 || dt < 0 ? (on ? 1 : 0) : clamp((p.hk || 0) + (on ? dt : -dt) / 0.35); p.hon = on; p.hT = T; hr = Math.min(c0, p.hk); if (on || hr > 0.004) hero++; } if (c0 > 0.004) fine++; cL[1] = hr; cL[2] = c0; cL[3] = c1; cL[4] = c2; const list = p.list || (p.list = {}), key = hold || '-', parts = list[key] || (list[key] = [...p.parts, ...(hold ? [hold] : []), 'hand' + (hold && CARRY[hold][0] && hold !== 'book' ? 'G' : '') + 'A' + p.jt, 'hand' + (hold && CARRY[hold][1] && hold !== 'loaf' ? 'G' : '') + 'B' + p.jt]);
      for (let q = 0; q < 4; q++) { const lo = cL[q], hi = cL[q + 1]; if (hi - lo < 0.004) continue;
        for (const n of parts) { const gi = id[n][q]; if (gi < 0) continue; if (nI >= IMAX) return; const i = nI++, w = PMAX * NTX * 4 + i * 4; data[w] = r; data[w + 1] = lo; data[w + 2] = hi; data[w + 3] = q * 4 + (p.hat || 0) + p.sd * 0.98; if (cur[i] !== gi) { mesh.setGeometryIdAt(i, gi); cur[i] = gi; } mesh.setMatrixAt(i, m4); if (!shown[i]) { mesh.setVisibleAt(i, true); shown[i] = 1; } } }
      if (sh > 0.01 && nS < SMAX) { const s = nS++; sA.setXYZW(s, x, y, z, p.hs); sB.setXYZW(s, yaw, gx, gz, sh); sC.setXYZW(s, r, p.skirt[0], p.skirt[1], hold === 'lantern' ? 1 : 0); }
    },
    end() { for (let i = nI; i < last; i++) if (shown[i]) { mesh.setVisibleAt(i, false); shown[i] = 0; } last = nI; tex.needsUpdate = np > 0; mesh.visible = nI > 0; shm.visible = nS > 0; sg.instanceCount = nS; for (const a of [sA, sB, sC]) { a.clearUpdateRanges(); a.addUpdateRange(0, nS * 4); a.needsUpdate = nS > 0; } },
  };
  return api;
}

// ---------- 每个人穿什么 ----------
// 颜色都是中世纪染得出来的旧颜色：没染的亚麻、茜草红、菘蓝、木犀草黄、胡桃棕、苔绿、灰羊毛。一套＝[上衣, 裤子或裙子, 背心或镶边, 斗篷或头巾]，整套一起挑才不会撞色
const SUIT = {
  town: [['#7A4034', '#4C4238', '#5A6A78', '#59606A'], ['#5E7084', '#5A5044', '#8A6A3C', '#6A5444'], ['#8C7546', '#4E4A46', '#6A3A30', '#5A6B7E'], ['#66704E', '#5C4C3C', '#8E7448', '#6E4A3C'], ['#857A6C', '#4F4A46', '#5F4A58', '#75504A'], ['#6A5468', '#54504C', '#8A7A58', '#62596C'], ['#4F6670', '#5E5344', '#94684A', '#5A5248'], ['#8A5A3A', '#4A4C50', '#54684E', '#66705A']],
  work: [['#C9BCA0', '#5C5142', '#5E4230', '#7B6A50'], ['#B8AE98', '#565048', '#6B4A32', '#6A5444'], ['#A9A48C', '#4E463C', '#52392A', '#59606A']],
  fish: [['#CFC5AE', '#4E5660', '#4A5A6C', '#5A3E36'], ['#D8CDB6', '#5C5040', '#5E4636', '#3E5466'], ['#C8BEA6', '#4C4A44', '#59624A', '#6E4A3C']],
  rich: [['#7E2C34', '#4A3A36', '#B08C46', '#5A3034'], ['#34587E', '#40424C', '#AE9456', '#34425A'], ['#456442', '#46403A', '#AE9654', '#4A5A3E'], ['#5C4066', '#443C46', '#B49A56', '#56425E']],
  monk: [['#5A4636', '#4A3A2E', '#5A4636', '#5A4636'], ['#4E4238', '#3E342C', '#4E4238', '#4E4238'], ['#6A5C4C', '#4A4036', '#6A5C4C', '#6A5C4C']],
  dame: [['#7E4A42', '#5C6A54', '#4E3C46', '#C4B79C'], ['#566A7E', '#7A6248', '#5E3E36', '#B8AE98'], ['#7A7048', '#5A4A44', '#46586A', '#CDC2A8'], ['#6C5670', '#66705A', '#4A4438', '#BFB49C'], ['#5E6E58', '#7E5246', '#564434', '#C8BDA4'], ['#8E6A48', '#56616E', '#5A3A34', '#D0C6AE']],
  old: [['#5C5148', '#4F4A46', '#4A5058', '#6E5A5E'], ['#4E5660', '#5A4E48', '#5C4A40', '#7A6A54'], ['#5E4A44', '#4C4A50', '#5A5648', '#5A6670']],
  kid: [['#8C6A4C', '#5A5044', '#5A6A78', '#6A5444'], ['#74828E', '#6A4E44', '#8A6A3C', '#59606A'], ['#94785A', '#5E6A58', '#6A3A30', '#5A6B7E'], ['#7E8A66', '#7A5648', '#6E5A3E', '#6E4A3C']],
};
const DYE = { lin: ['#E2D9C4', '#D6CBB2', '#E6E0D2', '#CBC0A6'], hair: { m1: ['#2C2019', '#3E2A1C', '#241D1A'], m2: ['#4A2A18', '#3A281C', '#6A3A20'], m3: ['#4A3E34', '#5C5048', '#33261E'], m4: ['#4E463E', '#3A3028', '#6A6058'], m5: ['#7A5630', '#5A3A22', '#8A4A26'], mo: ['#B8B2A8', '#CFC9BE', '#9A948A'], f1: ['#8A5A2C', '#6A4424', '#A5763E'], f2: ['#33241A', '#2A1E18', '#4A3020'], f3: ['#8E6C40', '#6E4C30', '#7A5A3A'], fo: ['#B0AAA0', '#C6C0B6', '#94908A'], c1: ['#5E4026', '#3E2A1C', '#8A6236'], c2: ['#9A7444', '#6E4C2C', '#B08A52'] }, straw: ['#B8965A', '#A98A52'], lea: ['#5A3E2A', '#463122', '#664630'], hat: ['#4A3C32', '#3E4650', '#5A4A38', '#3E4438'] };
// 广场和码头上站着的十一个人各有各的事做（map.js 的 stand 照顺序拿）：pose＝姿势、w＝[衣服, 脸, 帽子, 手里的东西, 哪一组颜色, 脚边的东西]、by＝站在前一个人旁边 [前面几米, 他左手边几米, 转多少]
export const STILL = [
  { type: 0, pose: 'talk', w: ['gown', 'm3', 'felt', '', 'rich'] }, { type: 1, pose: 'listen', w: ['bodice', 'f2', 'coif', '', 'dame'], by: [1.2, 0.12, PI - 0.12] },   // 石台右边：商人在讲价，大婶摸着下巴听
  { type: 0, pose: 'cross', w: ['apron', 'm4', 'coif', '', 'work'] }, { type: 0, pose: 'hips', w: ['vest', 'm2', 'knit', '', 'fish'], by: [1.35, -0.2, PI + 0.15] },   // 石匠抱着手、渔夫叉着腰聊天
  { type: 1, pose: 'child', w: ['kirtle', 'f1', '', '', 'dame'] }, { type: 0, kid: true, pose: 'kid', w: ['boy', 'c1', '', '', 'kid'], by: [0.0, 0.7, 0] },          // 妈妈牵着小男孩
  { type: 0, pose: 'front', w: ['habit', 'm3', '', '', 'monk'] }, { type: 1, pose: 'rest', w: ['shawl', 'fo', 'kerchief', 'basket2', 'old'], lan: 1 },                           // 修士两手交握；老太太提着篮子
  { type: 0, pose: 'sea', w: ['robe', 'mo', '', '', 'old'] }, { type: 0, pose: 'bend', w: ['vest', 'm5', '', '', 'fish', 'gbucket'] }, { type: 0, pose: 'rail', w: ['tunic', 'm1', '', '', 'town'], lan: 1 },   // 码头：老先生背着手看海、小伙子弯腰理鱼桶、青年撑着石沿看船
];
export function outfit(type, R, opt = {}) {   // type 0 男 1 女；R＝自己的随机数
  const pk = (a) => a[Math.floor(R() * a.length)], a = R(), kid = opt.kid ?? (!opt.w && a < 0.13), r = R(), r2 = R(), r3 = R(), r4 = R(), p = { sd: R(), kid, bent: 0, gk: 1, pace: 0.9, abd: 0.075, arm: 0.36, wide: 0.96 + 0.1 * R(), hs: 1, skirt: [0, 0], hat: 0, brim: 0 };
  let old = !kid && a > 0.83, body, hd, st, hat = '', item = '', acc = 0; const w1 = opt.hat, w2 = opt.cloak && !kid;
  if (!type) {
    if (kid) { body = 'boy'; hd = 'c1'; st = 'kid'; } else if (old) { body = r < 0.75 ? 'robe' : 'vest'; hd = 'mo'; st = 'old'; if (w1 || r2 < 0.25) hat = r3 < 0.5 ? 'coif' : 'felt'; if (r4 < 0.62) item = 'cane'; }
    else if (r < 0.36) { body = 'tunic'; st = 'town'; hd = r2 < 0.34 ? 'm1' : r2 < 0.6 ? 'm5' : r2 < 0.82 ? 'm2' : 'm4'; if (w1) hat = r3 < 0.6 ? 'felt' : 'straw'; if (r4 < 0.12) item = 'book'; else if (r4 < 0.26) item = 'sack'; else if (r4 < 0.34) item = 'loaf'; }
    else if (r < 0.53) { body = 'vest'; st = 'fish'; hd = r2 < 0.55 ? 'm2' : r2 < 0.8 ? 'm4' : 'm1'; if (w1 || r3 < 0.4) hat = 'knit'; if (r4 < 0.34) item = 'fish'; else if (r4 < 0.48) item = 'bucket'; }
    else if (r < 0.67) { body = 'apron'; st = 'work'; hd = r2 < 0.5 ? 'm4' : r2 < 0.8 ? 'm2' : 'm1'; if (w1 || r3 < 0.55) hat = 'coif'; if (r4 < 0.3) item = 'bucket'; else if (r4 < 0.42) item = 'sack'; }
    else if (r < 0.77) { body = 'baker'; st = 'work'; hd = r2 < 0.75 ? 'm3' : 'm5'; hat = 'bcap'; if (r4 < 0.4) item = 'basket'; else if (r4 < 0.7) item = 'loaf'; }
    else if (r < 0.89) { body = 'gown'; st = 'rich'; hd = r2 < 0.45 ? 'm3' : r2 < 0.75 ? 'm1' : 'm2'; if (w1 || r3 < 0.6) hat = 'felt'; if (r4 < 0.35) item = 'book'; }
    else { body = 'habit'; st = 'monk'; hd = r2 < 0.75 ? 'm3' : 'mo'; if (r3 < 0.18) hat = 'hood'; if (r4 < 0.45) item = 'book'; else if (r4 < 0.6) item = 'basket2'; }
  } else if (kid) { body = 'girl'; hd = 'c2'; st = 'kid'; if (r4 < 0.3) item = 'flowers'; }
  else if (old) { body = 'shawl'; hd = 'fo'; st = 'old'; hat = 'kerchief'; if (r4 < 0.35) item = 'basket2'; else if (r4 < 0.6) item = 'cane'; }
  else { body = r < 0.5 ? 'bodice' : 'kirtle'; st = 'dame'; hd = r2 < 0.36 ? 'f1' : r2 < 0.68 ? 'f2' : 'f3'; if (w1) hat = r3 < 0.55 ? 'straw' : 'kerchief'; else if (hd !== 'f1' && r3 < 0.4) hat = r3 < 0.24 ? 'coif' : 'kerchief'; if (hat && hd === 'f3') hd = 'f2'; if (r4 < 0.2) item = 'basket'; else if (r4 < 0.32) item = 'basket2'; else if (r4 < 0.42) item = 'flowers'; else if (r4 < 0.47) item = 'loaf'; }
  if (opt.w) { const w = opt.w; body = w[0]; hd = w[1]; hat = w[2] || ''; item = w[3] || ''; st = w[4] || st; old = st === 'old'; if (w[5]) p.more = w[5]; }
  const S = pk(SUIT[st]), cl = w2 && body !== 'habit' && body !== 'shawl' && body !== 'gown' && body !== 'baker'; let top = opt.top && (st === 'town' || st === 'dame' || st === 'rich') ? opt.top : S[0], low = opt.bot && st === 'town' ? opt.bot : S[1], vest = S[2], ac = S[3];
  if (body === 'kirtle' || body === 'gown') low = S[1]; if (hat === 'felt' || hat === 'knit') acc = pk(DYE.hat); else if (hat === 'straw') acc = pk(DYE.straw); else if (hat === 'kerchief') acc = st === 'old' ? ac : pk(['#D8CCB2', '#B9A98A', ac]); else if (hat === 'bcap') acc = '#E4DDCC'; else if (hat === 'hood') acc = top;
  p.parts = [body + (cl && (body === 'bodice' || body === 'kirtle') ? 'C' : ''), 'h_' + hd]; if (cl) { p.parts.push(type ? 'cloakF' : 'cloak'); if (hat === 'straw' || hat === 'kerchief') hat = ''; acc = hat === 'felt' ? pk(DYE.hat) : ac; p.abd = 0.09; p.arm = 0.17; } if (body === 'shawl') { acc = ac; p.abd = 0.08; p.arm = 0.12; }
  if (hat) { p.parts.push(hat); p.hat = hat === 'kerchief' || hat === 'hood' ? 3 : hat === 'coif' ? 2 : 1; p.brim = hat === 'straw' ? 0.205 : hat === 'felt' ? 0.165 : 0; }
  if (old) { p.bent = 0.3 + 0.5 * R(); p.gk = 0.78; p.pace = 0.7; p.arm = 0.2; p.hs = 0.97; } if (st === 'monk') { p.pace = 0.8; p.arm = 0.16; } if (body === 'gown') { p.pace = 0.8; p.arm = 0.24; p.wide *= 1.04; } if (hd === 'm3') p.wide *= 1.07; if (hd === 'm4') p.wide *= 0.96;
  if (type) { p.hs *= 0.955; p.gk *= 0.93; p.arm *= 0.85; p.abd = Math.max(p.abd, 0.1); } if (kid) { p.gk = 0.8; p.arm = 0.48; p.pace = 0.84; }
  p.gait = { sway: (type ? 1.35 : 0.85) * (0.75 + 0.5 * R()), twist: 0.7 + 0.6 * R(), bob: 0.7 + 0.7 * R(), lean: (R() - 0.35) * 0.06, arm: 0.65 + 0.7 * R(), asym: 0.7 + 0.5 * R() }; p.flip = R() < 0.5; p.lan = !kid && R() < 0.3; p.item = kid && item !== 'flowers' ? '' : item; if (p.more) p.parts.push(p.more); p.arc = st; if (opt.pose) { p.pose = opt.pose; p.flip = false; p.lan = !!opt.lan; }
  p.jt = (kid ? 'b' : '') + (type ? 'f' : 'm'); p.J = JN[p.jt]; p.kh = kid ? 0.76 : 1; p.skirt = body === 'girl' ? [0.2, 0.12] : type || body === 'gown' || body === 'habit' || body === 'robe' ? [0.26, 0.12] : cl ? [0.27, 0.42] : [0, 0]; if (cl) p.skirt = [0.27, 0.36];
  const sk = GEO ? GEO.meta.pieces.find((q) => q.n === 'H_' + hd).skin.map((v, i) => v / GEO.meta.S0[i]) : [1, 1, 1], ln = pk(DYE.lin); p.body = body; p.cols = [...lin(top), ...lin(low), ...lin(pk(DYE.hair[hd])), ...lin(acc || ac), ...lin(ln), ...lin(vest), ...sk, ...lin(pk(DYE.lea))]; return p;
}
