// 城裡的居民：沒有名字，照一張表搭出來。同一副骨架、同一套厚衣服，換高矮、年紀、髮型、披肩、圍裙與帽子。
// 凜夜裡每個人都穿得很厚：夾棉的長衣、羊毛披肩、綁到小腿的靴子。衣服的顏色都是洗舊了的冷色。
import * as THREE from 'three';
import {
  cells, SIDES, SOFT, T, RX, RY, RZ, SC, V, put, prim, tube, grid, shell, trunkW, blend, dim, lin, step, mix, clamp, rr,
} from './armour-kit.mjs';
import { folds } from './knight-parts.mjs';
import { CHEST, HAIR, belt, boots, cowl, shirt, sleeves, tails, trousers } from './folk.mjs';
import { onHead, sway, SKULL } from './hair.mjs';
import { dress, hemOf, mitts } from './person-kit.mjs';

const { sin, cos, PI, max, abs, pow } = Math,
  trunk = shell(CHEST, { n: 2.2 }),
  hem = hemOf(0.99);

/* ---------- 衣服 ---------- */
// 長裙：腰到腳踝，len 是下襬的高度
function skirt(A, tone, { to = 0.2, flare = 0.115, n = 8 } = {}) {
  A.add(
    grid(cells(54, 32), cells(14, 9), (u, v) => {
      const a = (u - 0.5) * PI * 2,
        k = v,
        f = folds(u, n, 0.4) - 0.5,
        r = 0.142 + flare * pow(k, 0.8) + f * 0.036 * k;
      return [sin(a) * r * mix(1.02, 1.1, step(0, 0.3, k)), mix(1.0, to + 0.006 * sin(u * 50), v), cos(a) * r * 0.88];
    }, {
      wrap: true, exact: true, k: (u, v) => [0, 0, 0.02 + 0.05 * v * v], out: [0, null, 0],
      tint: (u, v) => dim(tone, mix(0.6, 1.15, clamp(folds(u, n, 0.4))) * mix(1, 0.72, step(0.85, 1, v))),
    }),
    hem,
  );
}
// 披肩：蓋住兩肩，前面兩片交疊，用一根別針別住
function shawl(A, tone, { low = 1.08, fringe = true } = {}) {
  const at = (u, v, off = 0) => {
      const a = mix(0.1, PI * 2 - 0.16, u),
        side = pow(abs(sin(a)), 1.5),
        y = mix(1.425 - 0.014 * cos(a) + 0.02 * side, low - 0.07 * max(0, -cos(a)) + 0.045 * side, v),
        k = v,
        f = folds(u, 7, 0.9) - 0.5,
        rx = mix(0.088, 0.236 - 0.03 * k, pow(k, 0.42)),
        rz = mix(0.082, 0.148, pow(k, 0.5));
      return [sin(a) * (rx + off + 0.012 * f * k), y - 0.012 * sin(u * 37) * v, -0.006 + cos(a) * (rz + off + 0.018 * f * k)];
    },
    w = (x, y) => {
      const arm = 0.55 * step(0.12, 0.2, abs(x)) * step(1.42, 1.3, y);
      return [['Chest', 1 - arm], [(x > 0 ? 'Left' : 'Right') + 'Arm', arm]];
    },
    tint = (u, v) => dim(tone, (0.82 + 0.3 * abs(sin(u * 70) * sin(v * 24))) * mix(1.06, 0.82, v));
  A.add(grid(cells(48, 30), cells(12, 8), (u, v) => at(u, v), { exact: true, k: (u, v) => [0, 0, 0.02 + 0.04 * v], out: [0, null, 0], tint }), w);
  A.add(grid(cells(30, 20), 4, (u, v) => at(u, mix(0.72, 1, v), -0.008), { exact: true, k: [0, 0, 0.04], tint: dim(tone, 0.4) }), w);
  if (fringe)
    for (let i = 0; i < cells(44, 22); i++) {
      const u = (i + 0.5) / cells(44, 22),
        p = at(u, 1);
      A.add(tube([V(...p), V(p[0] * 1.01, p[1] - 0.02, p[2] * 1.01), V(p[0] * 1.015, p[1] - 0.042, p[2] * 1.02)], 0.0024, 0.0016, { seg: 2, sides: 3, tint: dim(tone, 0.9), k: [0, 0, 0.07] }), w);
    }
  A.add(put(prim(new THREE.SphereGeometry(0.0095, 8, 6), lin('#8d8574')), T(...at(0.012, 0.42, 0.012))), 'Chest');
}
// 圍裙：腰以下一片，洗得發白，下緣有補丁
function apron(A, tone) {
  A.add(
    grid(cells(16, 10), cells(12, 8), (u, v) => {
      const a = (u * 2 - 1) * mix(0.72, 0.95, v),
        r = 0.156 + 0.115 * pow(v, 0.8) + 0.014 * sin(u * PI * 5) * v;
      return [sin(a) * r * 1.04, mix(0.992, 0.42 + 0.008 * sin(u * 24), v), cos(a) * r * 0.9 + 0.006];
    }, { exact: true, k: (u, v) => [0, 0, 0.02 + 0.05 * v * v], out: [0, null, 0], tint: (u, v) => dim(blend(tone, lin('#6c675f'), 0.5 * step(0.62, 0.64, u) * step(0.7, 0.71, v) * step(0.86, 0.84, u) * step(0.93, 0.92, v)), 0.84 + 0.2 * folds(u, 3, 0.3)) }),
    hem,
  );
}
// 頭巾：包住頭髮，在下巴底下打結
function kerchief(A, tone) {
  const open = y => 1.02 * Math.sqrt(max(0, 1 - ((y - 1.555) / 0.1) ** 2));
  A.add(
    grid(cells(40, 24), cells(18, 11), (u, v) => {
      const y = v < 0.35 ? mix(1.727, 1.65, v / 0.35) : mix(1.65, 1.42, (v - 0.35) / 0.65),
        g = open(y),
        a = mix(g, PI * 2 - g, u),
        h = clamp((y - SKULL.y) / 0.129),
        low = step(1.5, 1.42, y),
        r = y > SKULL.y ? Math.sqrt(max(0, 1 - h * h)) : mix(1, 0.78, step(SKULL.y, 1.45, y));
      return [sin(a) * mix(0.1035 * r, 0.1, low), y - 0.02 * low * cos(a), SKULL.z + cos(a) * mix(0.127 * r, 0.112, low) + 0.004 * sin(a * 9 + y * 60)];
    }, { exact: true, k: [0, 0, 0.02], out: [0, null, SKULL.z], tint: (u, v) => dim(tone, 0.84 + 0.24 * sin(u * 26 + v * 9)) }),
    (x, y) => (y > 1.47 ? [['Head', step(1.45, 1.52, y)], ['Neck', 1 - step(1.45, 1.52, y)]] : [['Neck', 0.6], ['Chest', 0.4]]),
  );
  for (const s of [-1, 1]) A.add(tube([V(0, 1.448, 0.082), V(s * 0.022, 1.43, 0.1), V(s * 0.034, 1.395, 0.108)], 0.011, 0.005, { seg: 5, sides: 5, tint: dim(tone, 0.9), k: SOFT }), 'Neck');
}
// 毛線帽：反折一圈，頂上一顆毛球
function cap(H, tone) {
  H.add(
    grid(cells(36, 22), cells(10, 7), (u, v) => {
      const q = u * PI * 2,
        p = onHead(q > PI ? q - PI * 2 : q, mix(1.716, 1.632, v), mix(0.03, 0.021, v), 0.004);
      return [p.x, p.y + 0.028 * (1 - v), p.z];
    }, { wrap: true, exact: true, k: SOFT, out: [0, 1.6, SKULL.z], tint: (u, v) => dim(tone, 0.7 + 0.4 * abs(sin(u * PI * 26))) }),
    'Head',
  );
  H.add(grid(cells(36, 22), 3, (u, v) => { const q = u * PI * 2, p = onHead(q > PI ? q - PI * 2 : q, mix(1.655, 1.618, v), 0.0265 + 0.004 * sin(v * PI), 0.004); return [p.x, p.y, p.z]; }, { wrap: true, exact: true, k: SOFT, out: [0, null, SKULL.z], tint: (u, v) => dim(tone, 0.8 + 0.5 * abs(sin(u * PI * 26))) }), 'Head');
  H.add(put(prim(new THREE.SphereGeometry(0.024, 9, 7), dim(tone, 1.25), SOFT), T(0, 1.762, SKULL.z)), 'Head');
}
/* ---------- 頭髮 ---------- */
// 往後攏、在後腦挽一個髻；額前掉下幾絲
function bun(H, K) {
  K.crown(H);
  K.slick(H, s => V(s * 0.012, 1.602 + 0.01 * cos(s * 3), -0.112), { top: 1.652 });
  for (const [f, t, e, w] of [[-0.6, -1.02, 1.53, 0.0058], [0.62, 1.04, 1.52, 0.006], [0.14, -0.3, 1.606, 0.0066], [0.26, 0.6, 1.6, 0.0066]]) H.add(K.lock({ from: f, to: t, end: e, w, lift: 0.013, flick: 0.005 }), 'Head');
  for (let i = 0; i < 9; i++) {
    const q = (i / 9) * PI * 2,
      c = V(0, 1.604, -0.138);
    H.add(K.lock({ path: Array.from({ length: 6 }, (_, k) => { const a = q + (k / 5) * 2.6; return c.clone().add(V(sin(a) * 0.031, cos(a) * 0.031, -0.012 * sin((k / 5) * PI) - 0.004)); }), w: 0.0125, tone: 0.08 * (i % 3), nv: 8, thick: 0.6 }), 'Head');
  }
}
// 過耳的鬈髮（小孩）
const curls = (H, K) => HAIR.mop(H, K, { end: 1.52, fringe: 1.606 });
// 兩頰到下巴的短鬚
function beard(H, K) {
  for (let i = 0; i < 17; i++) {
    const a = mix(-1.25, 1.25, i / 16),
      y = 1.5 - 0.012 * cos(a * 1.4);
    H.add(K.lock({ path: [V(sin(a) * 0.066, y + 0.03 - 0.03 * cos(a), 0.012 + cos(a) * 0.062), V(sin(a) * 0.067, y - 0.004, 0.018 + cos(a) * 0.064), V(sin(a) * 0.058, y - 0.034, 0.02 + cos(a) * 0.062), V(sin(a) * 0.044, y - 0.055 + 0.01 * abs(a), 0.018 + cos(a) * 0.054)], w: 0.0125, tone: 0.12 * (i % 2), nv: 7, thick: 0.5 }), 'Head');
  }
}

/* ---------- 每個人 ---------- */
const face = (skin, o = {}) => ({
  skin, iris: ['#c9ced2', '#939ca4', '#5f6872', '#363c44'], brow: 'rgba(76,66,60,.8)', bold: 0.0012, lash: '#35292a', lashes: 0, tired: 0.24, flush: 0.42,
  lid: [0.0058, 0.0092], lip: ['rgba(164,104,100,.55)', 'rgba(190,134,126,.45)'], frost: 0.15, vein: false, ...o,
});
export const PEOPLE = {
  // 南街的一家：主人。五十多歲，抱著手站在門口
  host: {
    hair: (H, K) => { HAIR.swept(H, K); beard(H, K); }, tones: ['#6f6259', '#3a322d'], scale: [1.02, 1.0, 1.04], wide: 1.14,
    face: face('#d9bda9', { jaw: 1.09, chin: 1.2, eye: 0.88, bold: 0.0026, tired: 0.34, stubble: 0.5, calm: 0.001 }),
    wear: { coat: '#3a3f47', legs: '#2a2a30', vest: '#4a3d33', shawl: null, scarf: '#5c4740', mitts: '#4d4640' },
  },
  // 門框刻著身高的一家：媽媽
  mother: {
    hair: bun, tones: ['#7d5f49', '#3f2d22'], scale: [0.9, 0.952, 0.92], wide: 0.95,
    face: face('#e6cbbb', { lashes: 1, bold: 0.0004, tired: 0.36, calm: 0.0024, jaw: 0.97, chin: 0.96 }),
    wear: { coat: '#4b505c', skirt: '#3b3742', shawl: '#6d5a5e', apron: '#8b8781', scarf: null, mitts: '#5a5149' },
  },
  // 她的孩子，七歲
  child: {
    hair: curls, tones: ['#846549', '#45311f'], scale: [0.72, 0.665, 0.74], head: [1.3, 1.34, 1.3], wide: 0.86,
    face: face('#edd3c4', { lashes: 1, eye: 1.2, flush: 0.62, tired: 0.04, jaw: 0.98, chin: 0.92, calm: 0.003, bold: 0.0002 }),
    wear: { coat: '#4d5a63', legs: '#33343c', shawl: null, scarf: '#8a4d4a', cap: '#7b4a48', mitts: '#7b4a48' },
  },
  // 嫌燈不夠亮的老婦人
  granny: {
    hair: bun, tones: ['#d2d3d8', '#8d8f98'], scale: [0.88, 0.9, 0.92], wide: 0.95,
    face: face('#dcc3b4', { tired: 0.72, eye: 0.86, calm: 0.0008, bold: 0.0002, brow: 'rgba(150,146,148,.7)', flush: 0.3 }),
    wear: { coat: '#44404c', skirt: '#33303a', shawl: '#7a6a70', kerchief: '#6b5660', scarf: null, mitts: '#5a5058' },
  },
  // 路上說到「凜夜城」的兩個人
  porter: {
    hair: 'mop', tones: ['#4c4038', '#241d19'], scale: [1.0, 0.99, 1.02], wide: 1.12,
    face: face('#d8bba8', { jaw: 1.06, chin: 1.2, eye: 0.9, bold: 0.002, stubble: 0.7 }),
    wear: { coat: '#35424a', legs: '#2b2a2e', vest: '#3c3630', shawl: null, scarf: '#48505a', cap: '#3d4650', mitts: '#403a36' },
  },
  washer: {
    hair: bun, tones: ['#a07a56', '#573f2a'], scale: [0.92, 0.96, 0.95], wide: 0.97,
    face: face('#e4c8b6', { lashes: 1, bold: 0.0006, tired: 0.2 }),
    wear: { coat: '#54484a', skirt: '#2f3440', shawl: '#4f6068', apron: '#7f7b76', scarf: null, mitts: '#4b4440' },
  },
};
export function buildResident({ env, who, low = false }) {
  const P = PEOPLE[who],
    W = P.wear,
    c = k => lin(W[k]);
  return dress({
    env, low, L: { hair: null, tones: P.tones, face: P.face, ...{ hair: (H, K) => { (typeof P.hair === 'function' ? P.hair : HAIR[P.hair])(H, K); if (W.cap) cap(H, c('cap')); } } },
    name: 'resident', seed: 60 + Object.keys(PEOPLE).indexOf(who), eyes: [0.5], wide: P.wide, scale: P.scale, head: P.head ?? [1.03, 1.0, 1.02], detail: 0.6,
    look: { uFrost: 0.12 },
    wear(A) {
      const coat = c('coat');
      shirt(A, coat, { quilt: 20, fat: 0.012 });
      sleeves(A, coat, { quilt: 8, r: 1.1 });
      if (W.skirt) {
        tails(A, coat, { quilt: 20, len: 0.2, flare: 0.05 });
        skirt(A, c('skirt'));
      } else {
        tails(A, coat, { quilt: 20, len: 0.4, flare: 0.08 });
        trousers(A, c('legs'));
      }
      boots(A, lin('#3a302b'), { top: 0.34 });
      if (W.vest) {
        // 毛皮背心：前面敞開
        A.add(
          grid(cells(34, 20), cells(16, 10), (u, v) => {
            const a = mix(0.28, PI * 2 - 0.28, u),
              y = mix(1.405, 0.86, v),
              p = y > 0.99 ? trunk(a, y, 0.03) : [sin(a) * (0.164 + 0.04 * (0.99 - y) * 4), y, cos(a) * (0.144 + 0.04 * (0.99 - y) * 4)];
            return [p[0] + 0.004 * sin(u * 90 + v * 40), p[1], p[2] + 0.004 * sin(u * 70 - v * 50)];
          }, { exact: true, k: [0, 0, 0.03], out: [0, null, 0], tint: (u, v) => dim(c('vest'), 0.7 + 0.45 * abs(sin(u * 88 + v * 31) * sin(v * 47 + u * 20)) + 0.3 * step(0.03, 0, u) + 0.3 * step(0.97, 1, u)) }),
          (x, y) => (y > 0.99 ? trunkW(x, y) : 'Hips' && [['Hips', 1]]),
        );
      }
      belt(A, { fat: 0.03, pouch: !W.apron });
      if (W.apron) apron(A, c('apron'));
      if (W.shawl) shawl(A, c('shawl'));
      if (W.scarf) cowl(A, c('scarf'));
      if (W.kerchief) kerchief(A, c('kerchief'));
      mitts(A, c('mitts'), lin(P.face.skin));
    },
  });
}
// 平常的站姿：兩手縮在身前取暖
export const STAND = {
  hy: 0, lean: 0.02, nod: 0.06, twist: 0, lx: 0.07, ly: 1.0, lz: 0.2, le: 0.1, rx: -0.07, ry: 0.985, rz: 0.215, re: 0.1, dx: 0.3, dy: 0.1, dz: 0.9,
  lfx: 0.085, lfz: 0.02, rfx: -0.085, rfz: -0.015, lfa: 0.2, rfa: -0.2,
};
void [RY, RZ, sway, rr];
