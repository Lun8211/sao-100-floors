// 席格・殘光：守在庭門前的無旗騎士（floors/floor-093/npcs/npc-flagless-knight.md）。
// 造型照形象圖：灰藍的亂髮、厚重的黑鋼甲、破披風，一支比他高出一半、沒有旗的旗桿。
// 他站的位置十二年沒有換過：朝風的左半邊鎧甲結著霜，左臉也比右臉紅（形象圖畫在右邊，以人物卡為準）。
import * as THREE from 'three';
import {
  cells, SIDES, SOFT, T, RX, RY, RZ, SC, V, C, put, prim, tube, grid, plate, shell, trunkW, blend, dim, lin, step, mix, clamp, rnd, rr,
} from './armour-kit.mjs';
import { capeW, cusp, drape, folds, hands, onShell, ringPlate, sabaton } from './knight-parts.mjs';
import { CHEST, HAIR, belt, cowl, limbPlates, shirt, sleeves, trousers, worn } from './folk.mjs';
import { dress, hemOf } from './person-kit.mjs';

const { sin, cos, PI, max, min, abs, pow } = Math,
  bell = (x, at, w) => Math.exp(-(((x - at) / w) ** 2));
const CLOTH = lin('#24232b'),
  RAG = lin('#2f2d35'),
  LINING = lin('#17171d'),
  RIME = lin('#c3cfde'),
  POLE = lin('#5d4a3a'),
  hem = hemOf(0.99, 0.6);
export const LOOK = {
  // 亂、短，前髮蓋住額頭
  hair: (H, K) => HAIR.mop(H, K, { end: 1.552, fringe: 1.596 }), tones: ['#868fa1', '#434959'],
  face: {
    skin: '#d8c2b5', iris: ['#c6cdd8', '#8d98a8', '#5c6675', '#343b47'], brow: 'rgba(74,78,92,.88)', bold: 0.0026, lash: '#33303a', lashes: 0,
    tired: 0.52, flush: 0.12, burn: 0.62, lid: [0.0052, 0.0082], lip: ['rgba(150,98,98,.55)', 'rgba(172,124,120,.42)'], frost: 0.35, vein: false,
    stubble: 0.55, jaw: 1.08, chin: 1.24, eye: 0.87, calm: 0.0016,
  },
};

/* ---------- 霜 ---------- */
// 包在 Soup 外面：左半邊（x 大於 0）的東西都蒙上一層霜，朝上的面、甲片的邊最厚
const frosted = A => ({
  add(g, w) {
    for (const q of [g].flat(9)) {
      const p = q.attributes.position,
        n = q.attributes.normal,
        c = q.attributes.color,
        a = q.attributes.aK;
      for (let i = 0; i < p.count; i++) {
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)],
          patch = 0.5 + 0.5 * sin(x * 63 + y * 41) * sin(z * 57 - y * 29) + 0.35 * sin(x * 171 + z * 133 + y * 97),
          k = clamp(step(-0.015, 0.075, x) * (0.3 + 0.62 * max(0, n.getY(i)) + 0.36 * patch)) * 0.86;
        c.setXYZ(i, mix(c.getX(i), RIME[0], k), mix(c.getY(i), RIME[1], k), mix(c.getZ(i), RIME[2], k));
        if (a && a.getX(i) > 0) a.setX(i, a.getX(i) * (1 - 0.8 * k)); // 結了霜就不反光
      }
    }
    A.add(g, w);
  },
});
// 掛在邊緣的冰錐
function icicles(A, list, w) {
  for (const [x, y, z, L] of list)
    A.add(
      put(prim(new THREE.ConeGeometry(0.0042 + L * 0.05, L, 5), blend(RIME, lin('#ffffff'), rnd() * 0.5), [0.2, 0, 0]), T(x, y - L / 2, z), RZ(PI + rr(-0.14, 0.14)), RX(rr(-0.14, 0.14))),
      w,
    );
}

/* ---------- 甲 ---------- */
const trunk = shell(CHEST, { n: 2.25, ridge: 0.017, keel: 0.44 });
function plates(A) {
  // 胸甲兩層：上片到腋下，下片收腰；中央一道稜
  onShell(A, trunk, 'Chest', { a0: -1.42, a1: 1.42, top: a => 1.392 - 0.03 * pow(max(0, cos(a * 1.1)), 3) - 0.07 * pow(abs(a) / 1.42, 4), low: a => 1.12 - 0.03 * cusp(a, 0, 0.8), off: 0.021, nu: 38, nv: 14, tint: worn(1), rim: 0.0058 });
  onShell(A, trunk, 'Chest', { a0: -1.34, a1: 1.34, top: a => 1.2 + 0.03 * pow(abs(a) / 1.34, 1.6) - 0.03 * cusp(a, 0, 0.5), low: a => 1.035 - 0.03 * cusp(a, 0, 0.7), off: 0.0275, nu: 30, nv: 6, tint: worn(0.88), rim: 0.0046 });
  onShell(A, trunk, 'Chest', { a0: PI - 1.4, a1: PI + 1.4, top: a => 1.385 - 0.05 * pow(abs(a - PI) / 1.4, 4), low: 1.05, off: 0.02, nu: 30, nv: 10, tint: worn(0.9), rim: 0.0052 });
  // 腹甲與裙甲：三圈往下疊，前後的下緣收尖
  for (let i = 0; i < 3; i++) {
    const y = 1.045 - i * 0.058,
      r = 0.013 + i * 0.012;
    A.add(
      plate(44, 3, (u, t) => {
        const a = (u - 0.5) * PI * 2,
          p = trunk(a, min(1.0, y), 0.012 + r + 0.012 * t);
        return [p[0], y - (0.07 + 0.014 * cusp(a, 0, 0.7)) * t, p[2]];
      }, { wrap: true, on: 'l', tint: worn(1 - 0.06 * i), rim: 0.0046 }),
      'Hips',
    );
  }
  // 前側兩大片腿甲，用皮帶吊著
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++)
      A.add(
        put(
          plate(12, 5, (u, t) => {
            const q = u * 2 - 1;
            return [q * (0.077 - 0.004 * i) * (1 - 0.1 * t), -0.074 * i - (0.098 - (i === 2 ? 0.034 * q * q : 0)) * t, 0.006 * (2 - i) - 0.03 * q * q + 0.008 * t];
          }, { on: 'lab', out: null, tint: worn(1.04 - 0.07 * i), rim: 0.0044 }),
          T(s * 0.104, 0.905, 0.142), RY(s * 0.42), RX(-0.1),
        ),
        hem,
      );
}
// 肩甲：比守軍的大一圈，一頂圓蓋加四片
function pauldrons(A) {
  for (const s of [-1, 1]) {
    const arm = (s > 0 ? 'Left' : 'Right') + 'Arm',
      M = [T(s * 0.188, 1.392, -0.006), RZ(s * 0.2)],
      o = (s * PI) / 2;
    A.add(
      put(
        plate(20, 7, (u, t) => {
          const a = o + (u - 0.5) * 4.9,
            th = 0.05 + t * 1.46,
            R = 0.096 * sin(th);
          return [sin(a) * R, cos(th) * 0.076, cos(a) * R * 1.16];
        }, { on: 'l', tint: worn(1.08), rim: 0.0052, out: [0, -0.05, 0] }),
        ...M,
      ),
      () => [[arm, 0.5], ['Chest', 0.5]],
    );
    for (let i = 0; i < 4; i++)
      A.add(
        put(
          plate(22, 3, (u, t) => {
            const q = (u - 0.5) * (4.5 - 0.3 * i),
              a = o + q,
              R = 0.098 - 0.002 * i + 0.014 * t;
            return [sin(a) * R, 0.002 - 0.046 * i - (0.062 + 0.016 * cusp(q, 0, 1.2)) * t, cos(a) * R * 1.13];
          }, { on: 'lab', tint: worn(1.03 - 0.05 * i), rim: 0.0048, out: [0, null, 0] }),
          ...M,
        ),
        () => [[arm, min(0.97, 0.7 + 0.09 * i)], ['Chest', max(0.03, 0.3 - 0.09 * i)]],
      );
  }
  // 護喉
  A.add(plate(26, 3, (u, t) => { const a = (u - 0.5) * PI * 2; return [sin(a) * mix(0.074, 0.112, t), mix(1.462, 1.402, t) - 0.012 * cos(a), -0.006 + cos(a) * mix(0.07, 0.098, t)]; }, { wrap: true, on: 'tl', tint: worn(0.95), rim: 0.0042 }), 'Chest');
}
function limbs(A) {
  limbPlates(A);
  for (const [n, s] of SIDES) {
    const o = (s * PI) / 2;
    ringPlate(A, s * 0.178, -0.005, [[1.18, 0.0535], [1.24, 0.058], [1.3, 0.0605]], n + 'Arm', { dn: a => -0.018 * cusp(a, o, 1), tint: worn(0.96), rim: 0.0038, nv: 3 });
    ringPlate(A, s * 0.09, 0.002, [[0.56, 0.068, 0.074, 0.006], [0.66, 0.077, 0.085, 0.006], [0.76, 0.084, 0.092, 0.004], [0.83, 0.086, 0.092]], n + 'UpLeg', { ridge: 0.01, tint: worn(0.95), rim: 0.0042, nv: 4, dn: a => -0.02 * cusp(a, 0, 0.8) });
    sabaton(A, s * 0.09, n + 'Foot', 1.06, 0.42);
    hands(A, n, s, { claw: 0, G: dim(C.steel, 0.95), J: dim(C.steel, 1.25) });
  }
}

/* ---------- 破布 ---------- */
// 甲底下的外袍：下襬破成一條一條；披風從肩後垂到小腿
function rags(A) {
  const skirt = (u, t) => {
    const a = (u - 0.5) * PI * 2,
      f = folds(u, 5, 0.6) - 0.5,
      r = 0.15 + 0.1 * pow(t, 0.8) + 0.05 * f * t;
    return [sin(a) * r * 1.08, mix(0.99, 0.43 + 0.07 * sin(a * 2.3 + 1) + 0.05 * sin(a * 5.1), t), cos(a) * r * 0.9];
  };
  drape(A, skirt, hem, { nu: 60, nv: 16, tone: RAG, lining: LINING, tear: 0.7, rag: 0.86, fold: (u, t) => folds(u, 5, 0.6) * mix(1, 0.9, t), soft: 0.06 });
  const cloak = (u, t) => {
    const a = mix(1.02, PI * 2 - 1.02, u),
      k = pow(t, 0.75),
      R = mix(0.128, 0.36, k) + (sin(u * PI * 8) * 0.062 + sin(u * PI * 18.4 + 1) * 0.018) * k;
    return [sin(a) * R * 1.24, mix(1.425 - 0.02 * abs(sin(a)), 0.2 + 0.09 * sin(u * 19) + 0.05 * sin(u * 41), t), -0.03 + cos(a) * R * mix(0.95, 0.82, k)];
  };
  drape(A, cloak, capeW, { nu: 64, nv: 22, tone: CLOTH, lining: LINING, tear: 0.6, rag: 0.9, fold: u => 0.5 + 0.5 * sin(u * PI * 8), deep: 0.5 });
  // 圍在肩上的厚布，左肩那一頭垂下來一截
  cowl(A, dim(RAG, 1.15), { hood: true });
  A.add(
    grid(cells(12, 7), cells(10, 6), (u, v) => {
      const q = (u - 0.5) * 0.13;
      return [0.072 + q + 0.012 * sin(v * 6), 1.415 - 0.23 * v - 0.012 * sin(u * 17) * v, 0.092 + 0.034 * step(0, 0.35, v) - 0.03 * step(0.5, 1, v) + 0.006 * sin(u * PI * 4)];
    }, { exact: true, k: (u, v) => [-0.5 * step(0.75, 1, v) - 0.001, 0, 0.03], out: [0, null, 0], tint: (u, v) => dim(RAG, mix(0.6, 1.15, folds(u, 2, 0.4))) }),
    trunkW,
  );
}

/* ---------- 旗桿 ---------- */
// 握的地方在原點。往 +y 1.62 公尺、往 -y 1.04 公尺：約 2.8 公尺，比他高出一半。頂端沒有旗，只剩幾根縫線
function pole(S, low) {
  S.add(
    grid(low ? 6 : 10, low ? 26 : 60, (u, v) => {
      const a = u * PI * 2,
        y = mix(-1.02, 1.58, v),
        r = 0.0195 * mix(1.05, 0.88, v) - 0.0045 * bell(y, 0, 0.1) + 0.0012 * sin(y * 37 + a * 2);
      return [cos(a) * r, y, sin(a) * r];
    }, { wrap: true, exact: true, k: SOFT, out: [0, null, 0], tint: (u, v) => {
      const y = mix(-1.02, 1.58, v),
        ice = clamp(step(-0.2, 0.7, cos(u * PI * 2)) * (0.55 + 0.45 * sin(y * 23 + u * 9)) * (1 - bell(y, 0, 0.16)));
      return blend(dim(POLE, (0.8 + 0.2 * sin(y * 61 + u * 14)) * (1 + 0.3 * bell(y, 0, 0.1))), RIME, 0.72 * ice);
    } }),
  );
  // 底端的鐵套、頂端的鐵帽
  for (const [y, h, r] of [[-1.0, 0.085, 0.0245], [1.52, 0.05, 0.0225], [1.585, 0.02, 0.026]])
    S.add(put(prim(new THREE.CylinderGeometry(r * 0.96, r, h, 10), dim(C.steel, 1.1)), T(0, y, 0)));
  S.add(put(prim(new THREE.SphereGeometry(0.0245, 10, 7), dim(C.steel, 1.25)), T(0, 1.612, 0), SC(1, 1.15, 1)));
  // 縫線：旗子拆走以後留下的
  for (const [y, L, q] of [[1.5, 0.25, 0.4], [1.44, 0.15, 0.9], [1.31, 0.2, 0.2], [1.22, 0.11, 0.7]])
    S.add(
      tube([V(sin(q) * 0.018, y, cos(q) * 0.018), V(sin(q) * 0.05, y - L * 0.2, cos(q) * 0.05), V(sin(q) * 0.06, y - L * 0.6, cos(q) * 0.056), V(sin(q) * 0.052, y - L, cos(q) * 0.06)], 0.0026, 0.0012, { seg: 8, sides: 4, tint: v => dim(lin('#7b5f76'), mix(0.9, 1.3, v)), k: v => [0, 0, 0.04 * v] }),
    );
}

/* ---------- 人 ---------- */
export function buildGatekeeper({ env, low = false } = {}) {
  return dress({
    env, low, L: LOOK, name: 'sieg', seed: 41, eyes: [0.42], wide: 1.18, scale: [1.05, 1.052, 1.05], head: [0.985, 0.98, 0.985], detail: 0.66,
    look: { uFrost: 0.24, uCool: 0.35, uRim: 0.3 },
    wear(raw) {
      const A = frosted(raw),
        quilt = lin('#26262f');
      shirt(A, quilt, { quilt: 20, fat: 0.008 });
      sleeves(A, quilt, { quilt: 8, r: 1.02 });
      trousers(A, dim(quilt, 0.9));
      rags(A);
      plates(A);
      pauldrons(A);
      limbs(A);
      belt(A, { fat: 0.036, pouch: false });
      // 左肩、左臂、披風左緣掛著的冰
      icicles(raw, Array.from({ length: 11 }, (_, i) => { const a = mix(0.1, PI - 0.1, i / 10); return [0.188 + sin(a) * 0.118, 1.24 - 0.02 * sin(i * 2.4), -0.006 + cos(a) * 0.128, rr(0.018, 0.05)]; }), () => [['LeftArm', 0.95], ['Chest', 0.05]]);
      icicles(raw, Array.from({ length: 5 }, (_, i) => [0.178 + sin(i * 1.4) * 0.05, 0.925, -0.005 + cos(i * 1.4) * 0.05, rr(0.014, 0.034)]), 'LeftForeArm');
      icicles(raw, Array.from({ length: 6 }, (_, i) => [mix(0.045, 0.165, i / 5), 0.655 + 0.01 * sin(i * 3), 0.19 - 0.035 * (i / 5), rr(0.016, 0.04)]), hem);
    },
    held: S => pole(S, low),
  });
}
// 平常的站姿：右手扶著旗桿，兩腳與肩同寬
export const STAND = {
  hy: -0.01, lean: -0.01, nod: 0.04, twist: 0, lx: 0.29, ly: 0.8, lz: 0.04, le: 0.1, rx: -0.4, ry: 1.02, rz: 0.13, re: 0.35, dx: -0.01, dy: 1, dz: 0,
  lfx: 0.15, lfz: 0.02, rfx: -0.15, rfz: -0.03, lfa: 0.35, rfa: -0.35,
};
