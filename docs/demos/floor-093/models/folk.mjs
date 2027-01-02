// 城裡的人：守軍、鍛造學徒、沉睡者。骨架與動作沿用正式 Demo 的人形（buildCaptain 的 plain），衣甲、臉、頭髮全部換掉。
// 守軍不是全身板甲：城裡的黑鋼都拿去打鎖鏈了（npcs/npc-gardener.md），每個人只剩胸甲、一邊肩甲與脛甲，底下是鋪棉衣與短斗篷。
import * as THREE from 'three';
import { buildCaptain } from './captain.mjs';
import {
  withDetail, cells, C, SIDES, SOFT, T, RX, RY, RZ, SC, V, put, prim, plate, tube, grid, lathe, shell, blade, Soup, material,
  trunkW, bend, blend, dim, lin, step, mix, smooth, clamp, rr, reseed,
} from './armour-kit.mjs';
import { toned, onShell, ringPlate, cusp, cape, folds, leaf, rosette, hands, hilt } from './knight-parts.mjs';
import { refineFace, neck } from './head.mjs';
import { retire } from '../core/retire.mjs';
import { twin } from '../core/twin.mjs';
import { inSteps } from '../core/steps.mjs';
import { strands, sway, onHead, SKULL } from './hair.mjs';

const { sin, cos, PI, max, min, abs, pow, sqrt } = Math;
const worn =
    (k = 1) =>
    (u, v) =>
      blend(dim(C.steel, k * mix(0.62, 1.1, smooth(v))), C.edge, step(0.88, 1, v) * 0.3),
  LEATHER = lin('#4a3629'),
  DARK = lin('#1b1c22');
const CHEST = [
  [0.94, 0.134, 0.104, 0],
  [1, 0.124, 0.096, 0],
  [1.075, 0.118, 0.09, 0],
  [1.15, 0.127, 0.104, 0.008],
  [1.205, 0.145, 0.12, 0.014],
  [1.26, 0.155, 0.124, 0.014],
  [1.31, 0.155, 0.113, 0.006],
  [1.35, 0.146, 0.096, 0],
  [1.385, 0.117, 0.08, -0.006],
  [1.415, 0.075, 0.064, -0.006],
];

/* ---------- 衣服 ---------- */
// 上衣：貼著軀幹的一圈。quilt 是直向絎縫的道數，0 是平布
function shirt(A, tone, { quilt = 0, fat = 0 } = {}) {
  const sh = shell(CHEST, { n: 2.2 }),
    n = quilt ? quilt * 2 : cells(30, 10),
    hi = a => 1.413 - 0.012 * cos(a);
  A.add(
    grid(
      n,
      cells(16, 8),
      (u, v) => {
        const a = (u - 0.5) * PI * 2,
          i = Math.round(u * n),
          y = mix(hi(a), 0.95, v);
        return sh(a, y, fat + (quilt ? (i % 2 ? 0.0045 : -0.0015) : 0.003 * sin(a * 7 + y * 26) * step(1.3, 1.05, y)));
      },
      {
        wrap: true, exact: true, k: SOFT, out: [0, null, 0],
        tint: (u, v) =>
          dim(tone, (quilt ? (Math.round(u * n) % 2 ? 1.12 : 0.5) : 0.86 + 0.2 * sin(u * 44 + v * 17)) * mix(1.05, 0.8, v)),
      },
    ),
    trunkW,
  );
}
// 袖子：to 是袖口的高度；捲起來的袖口多一圈
function sleeves(A, tone, { to = 0.905, r = 1, quilt = 0, roll = false, sides = SIDES } = {}) {
  const R = [
    [1.432, 0.012],
    [1.424, 0.036],
    [1.405, 0.054],
    [1.37, 0.0615],
    [1.29, 0.0575],
    [1.2, 0.053],
    [1.12, 0.0525],
    [1.04, 0.05],
    [0.95, 0.043],
    [0.88, 0.037],
  ];
  const at = y => {
    let i = 0;
    while (i < R.length - 2 && y < R[i + 1][0]) i++;
    return mix(R[i][1], R[i + 1][1], smooth((R[i][0] - y) / (R[i][0] - R[i + 1][0])));
  };
  for (const [n, s] of sides) {
    const x = s * 0.178,
      arm = n + 'Arm',
      B = bend(arm, n + 'ForeArm', 1.08, 1.16),
      w = (X, y) =>
        y > 1.33
          ? [
              [arm, 0.72],
              ['Chest', 0.28],
            ]
          : B(X, y),
      m = quilt ? 16 : cells(14, 8);
    A.add(
      grid(
        m,
        cells(18, 10),
        (u, v) => {
          const a = u * PI * 2,
            y = mix(1.432, to, v),
            i = Math.round(u * m),
            q =
              at(y) * r +
              (quilt ? (i % 2 ? 0.003 : -0.001) : 0) +
              0.0032 * sin(y * 92 + a * 2 + s) * exp2((y - 1.12) / 0.07) +
              0.002 * sin(y * 50 + a * 3);
          return [x - s * 0.02 * step(1.36, 1.43, y) + sin(a) * q, y, -0.005 + cos(a) * q];
        },
        {
          wrap: true, exact: true, k: SOFT, out: [x, null, -0.005],
          tint: (u, v) => dim(tone, (quilt ? (Math.round(u * m) % 2 ? 1.1 : 0.55) : 0.92) + 0.14 * sin(v * 40 + u * 9)),
        },
      ),
      w,
    );
    if (roll)
      A.add(
        put(
          prim(new THREE.TorusGeometry(at(to) * r + 0.001, 0.0095, 7, 16), dim(tone, 1.1), SOFT),
          T(x, to, -0.005),
          RX(PI / 2),
          RZ(0.3),
        ),
        B,
      );
  }
}
const exp2 = x => Math.exp(-x * x);
// 下襬：腰帶以下的一圈，前後開衩；len 是長度
function tails(A, tone, { len = 0.36, quilt = 0, flare = 0.075, gap = 0.12 } = {}) {
  for (const s of [-1, 1]) {
    const n = quilt ? quilt : cells(16, 8);
    A.add(
      grid(
        n,
        cells(8, 5),
        (u, v) => {
          const a = s * mix(gap * mix(0.2, 1, v), PI - gap * mix(0.2, 1, v), u),
            i = Math.round(u * n),
            f = folds(u, 3, s),
            r = 0.132 + flare * pow(v, 0.85) + (quilt ? (i % 2 ? 0.004 : -0.001) : (f - 0.5) * 0.03 * v);
          return [sin(a) * r * mix(1.03, 1.17, step(0, 0.25, v)), 0.985 - v * len - 0.012 * sin(u * 9) * v, cos(a) * r * 0.84];
        },
        {
          exact: true,
          k: (u, v) => [0, 0, 0.02 + 0.05 * v * v],
          out: [0, null, 0],
          tint: (u, v) =>
            dim(
              tone,
              (quilt ? (Math.round(u * n) % 2 ? 1.08 : 0.5) : mix(0.5, 1.15, clamp(folds(u, 3, s)))) * mix(0.95, 0.75, v),
            ),
        },
      ),
      hemW,
    );
  }
}
const hemW = (x, y) => {
  const k = step(0.95, 0.5, y) * 0.62,
    L = step(-0.06, 0.06, x);
  return [
    ['Hips', 1 - k],
    ['LeftUpLeg', k * L],
    ['RightUpLeg', k * (1 - L)],
  ];
};
// 褲子與靴子
function trousers(A, tone) {
  const R = [
    [0.955, 0.076],
    [0.88, 0.079],
    [0.72, 0.075],
    [0.56, 0.066],
    [0.48, 0.063],
    [0.4, 0.064],
    [0.28, 0.058],
  ];
  for (const [n, s] of SIDES) {
    const q = s * 0.09,
      at = y => {
        let i = 0;
        while (i < R.length - 2 && y < R[i + 1][0]) i++;
        return mix(R[i][1], R[i + 1][1], clamp((R[i][0] - y) / (R[i][0] - R[i + 1][0])));
      };
    A.add(
      grid(
        14,
        14,
        (u, v) => {
          const a = u * PI * 2,
            y = mix(0.955, 0.28, v),
            r = at(y) + 0.003 * sin(y * 70 + a * 2) * exp2((y - 0.48) / 0.08);
          return [q * mix(0.92, 1, step(0.95, 0.8, y)) + sin(a) * r, y, 0.002 + cos(a) * r * 1.05];
        },
        { wrap: true, k: SOFT, out: [q, null, 0], tint: (u, v) => dim(tone, 0.9 + 0.16 * sin(v * 60 + u * 12)) },
      ),
      (x, y) =>
        y > 0.82
          ? [
              [n + 'UpLeg', mix(1, 0.4, step(0.82, 0.95, y))],
              ['Hips', step(0.82, 0.95, y) * 0.6],
            ]
          : bend(n + 'UpLeg', n + 'Leg', 0.43, 0.52)(x, y),
    );
  }
}
function boots(A, tone, { top = 0.37, cuff = true, slim = 1 } = {}) {
  for (const [n, s] of SIDES) {
    const q = s * 0.09,
      leg = n + 'Leg',
      foot = n + 'Foot';
    A.add(
      grid(
        14,
        8,
        (u, v) => {
          const a = u * PI * 2,
            y = mix(top, 0.075, v),
            r = mix(0.068, 0.047, smooth(v * 1.15)) * mix(slim, 1, v) + 0.0022 * sin(y * 95 + a * 2) * step(0.2, 0.1, y);
          return [q + sin(a) * r, y, -0.002 + cos(a) * r * 1.12];
        },
        { wrap: true, k: [0.06, 0, 0], out: [q, null, 0], tint: (u, v) => dim(tone, 0.95 + 0.2 * sin(v * 30)) },
      ),
      bend(leg, foot, 0.07, 0.13),
    );
    if (cuff)
      A.add(
        put(
          prim(new THREE.TorusGeometry(0.068, 0.008, 6, 16), dim(tone, 1.25), SOFT),
          T(q, top, -0.002),
          RX(PI / 2),
          SC(1, 1.1, 1.6),
        ),
        leg,
      );
    A.add(
      grid(
        14,
        12,
        (u, t) => {
          // 前兩圈把後跟收圓（不收的話鞋子是一根後面開口的管子，走開時看得到裡面），其餘沿著腳往前
          const v = clamp((t - 1 / 6) / (5 / 6)),
            shut = clamp(t * 6) * (PI / 2),
            z = -0.074 + 0.272 * v - 0.013 * cos(shut),
            e = u * PI * 2,
            w =
              0.05 *
                pow(max(0, sin(PI * clamp(v * 0.86 + 0.12))), 0.42) *
                (v > 0.6 ? 1 - 0.16 * pow((v - 0.6) / 0.4, 2) : 0.92) *
                sqrt(clamp((1 - v) / 0.1)) +
              0.0015,
            h = mix(0.115, 0.045, pow(v, 0.7)) * (v < 0.05 ? 0.85 : 1) * mix(0.4, 1, sqrt(clamp((1 - v) / 0.1)));
          return [q + cos(e) * w * sin(shut), max(0.012, h * 0.5 + sin(e) * h * 0.56 * sin(shut)), z];
        },
        { wrap: true, k: [0.06, 0, 0], out: [q, 0.05, 0.03], tint: (u, v) => dim(tone, 0.8 + 0.3 * v) },
      ),
      foot,
    );
    A.add(
      grid(
        14,
        6,
        (u, v) => {
          const t = sin((v - 0.5) * PI), // 兩頭的圈排密一點，後跟才是圓的
            z = -0.09 + 0.293 * (t * 0.5 + 0.5),
            e = u * PI * 2,
            w = 0.053 * pow(max(0, 1 - pow(abs(t), 3.5)), 0.5) + 0.001;
          return [q + cos(e) * w, sin(e) > 0 ? 0.014 : 0, z];
        },
        { wrap: true, k: SOFT, out: [q, 0.007, 0.06], tint: dim(DARK, 0.8) },
      ),
      foot,
    );
  }
}
// 皮帶、扣環與一個小包
// hip：繫在什麼形狀外面，(a, y, 往外多少) → [x, y, z]。不給就是身體本身
function belt(A, { pouch = true, fat = 0.02, hip = shell(CHEST, { n: 2.2 }) } = {}) {
  onShell(A, hip, 'Hips', { top: 1.0, low: 0.966, off: fat, nu: 34, nv: 1, tint: LEATHER, k: [0.12, 0, 0], rim: 0.0024 });
  const b = hip(0.12, 0.983, fat + 0.006);
  A.add(
    put(
      [prim(new THREE.TorusGeometry(0.0175, 0.0042, 5, 12), C.edge), prim(new THREE.BoxGeometry(0.004, 0.03, 0.004), C.edge)],
      T(...b),
      RY(0.12),
    ),
    'Hips',
  );
  if (pouch) {
    const p = hip(-1.15, 0.955, fat + 0.022);
    A.add(
      put(
        [
          prim(new THREE.SphereGeometry(0.034, 10, 8), dim(LEATHER, 0.9), [0.08, 0, 0]),
          put(
            prim(new THREE.SphereGeometry(0.0355, 10, 5, 0, PI * 2, 0, PI * 0.5), dim(LEATHER, 1.15), [0.08, 0, 0]),
            T(0, 0.004, 0),
          ),
        ],
        T(...p),
        RY(-1.15),
        SC(1.05, 1.1, 0.62),
      ),
      'Hips',
    );
  }
}
// 圍在脖子上的厚布，掛在胸前的那一側打個結；hood 是垂在背後的兜帽
function cowl(A, tone, { hood = false } = {}) {
  A.add(
    grid(
      30,
      9,
      (u, v) => {
        const a = u * PI * 2,
          e = v * PI * 2,
          w = folds(u, 5, 0.7) - 0.5,
          R = 0.083 + 0.012 * w,
          r = 0.029 + 0.007 * sin(a * 3 + e);
        return [
          sin(a) * (R + cos(e) * r) * 1.05,
          1.432 + 0.01 * cos(a * 2) - 0.012 * cos(a) + sin(e) * r * 0.95 + 0.005 * sin(a * 7 + e * 2),
          -0.008 + cos(a) * (R + cos(e) * r) * 0.98,
        ];
      },
      { wrap: true, k: SOFT, tint: (u, v) => dim(tone, mix(0.5, 1.2, clamp(0.5 + 0.5 * sin(v * PI * 6 + u * 21)))) },
    ),
    (x, y) => [
      ['Chest', 1 - 0.35 * step(1.42, 1.46, y)],
      ['Neck', 0.35 * step(1.42, 1.46, y)],
    ],
  );
  if (hood)
    A.add(
      grid(
        18,
        10,
        (u, v) => {
          const q = (u - 0.5) * 2.7,
            t = v * PI,
            r = 0.1 * sin(t) + 0.012;
          return [sin(q) * r * 1.02, 1.448 - 0.17 * (1 - cos(t)) * 0.5, -0.075 - cos(q) * r * 0.72 - 0.02 * sin(t)];
        },
        {
          k: [0, 0, 0.03], out: [0, null, -0.05],
          tint: (u, v) => dim(tone, mix(0.55, 1.1, folds(u, 3, 0.4)) * mix(1.1, 0.7, v)),
        },
      ),
      'Chest',
    );
}

/* ---------- 守軍的甲 ---------- */
function breastplate(A) {
  const sh = shell(CHEST, { n: 2.2, ridge: 0.014, keel: 0.42 }),
    hi = a => 1.39 - 0.035 * pow(max(0, cos(a * 1.1)), 3) - 0.1 * pow(abs(a) / 1.3, 4);
  onShell(A, sh, 'Chest', {
    a0: -1.3, a1: 1.3, top: hi,
    low: a => 1.085 - 0.035 * cusp(a, 0, 0.8),
    off: 0.012, nu: 34, nv: 14, tint: worn(1), rim: 0.0052,
  });
  onShell(A, sh, 'Chest', {
    a0: -1.2, a1: 1.2,
    top: a => 1.19 + 0.06 * pow(abs(a) / 1.2, 1.6) - 0.02 * cusp(a, 0, 0.4),
    low: a => 1.1 - 0.05 * cusp(a, 0, 0.7),
    off: 0.0175, nu: 26, nv: 5, tint: worn(0.88), rim: 0.0038,
  });
  onShell(A, sh, 'Chest', {
    a0: PI - 1.15, a1: PI + 1.15,
    top: a => 1.37 - 0.06 * pow(abs(a - PI) / 1.15, 4),
    low: 1.1, off: 0.012, nu: 24, nv: 9, tint: worn(0.92), rim: 0.0046,
  });
  // 皮帶：肩上兩條、腋下兩道
  for (const s of [-1, 1]) {
    A.add(
      tube(
        [
          V(...sh(s * 0.62, 1.372, 0.014)),
          V(s * 0.098, 1.418, 0.03),
          V(s * 0.104, 1.426, -0.02),
          V(...sh(PI - s * 0.62, 1.355, 0.014)),
        ],
        0.0085,
        0.0085,
        { seg: 10, sides: 5, tint: LEATHER, k: [0.1, 0, 0] },
      ),
      'Chest',
    );
    for (const y of [1.235, 1.165])
      A.add(
        tube(
          Array.from({ length: 5 }, (_, i) => V(...sh(s * mix(1.24, PI - 1.1, i / 4), y, 0.014))),
          0.0065,
          0.0065,
          { seg: 8, sides: 4, tint: LEATHER, k: [0.1, 0, 0] },
        ),
        'Chest',
      );
  }
  for (let i = 0; i < 9; i++) {
    const a = ((i - 4) / 4) * 1.1;
    A.add(
      prim(new THREE.SphereGeometry(0.0046, 6, 4).translate(...sh(a, 1.118 - 0.042 * cusp(a, 0, 0.7), 0.022)), C.edge),
      'Chest',
    );
  }
}
// 一邊的肩甲：一頂圓蓋加三片，下緣中央收尖
function spaulder(A, s, n = 3) {
  const arm = (s > 0 ? 'Left' : 'Right') + 'Arm',
    M = [T(s * 0.182, 1.392, -0.005), RZ(s * 0.24)],
    o = (s * PI) / 2;
  A.add(
    put(
      plate(
        18,
        6,
        (u, t) => {
          const a = o + (u - 0.5) * 4.6,
            th = 0.06 + t * 1.45,
            R = 0.078 * sin(th);
          return [sin(a) * R, cos(th) * 0.066, cos(a) * R * 1.14];
        },
        { on: 'l', tint: worn(1.1), rim: 0.0042, out: [0, -0.05, 0] },
      ),
      ...M,
    ),
    () => [
      [arm, 0.55],
      ['Chest', 0.45],
    ],
  );
  for (let i = 0; i < n; i++)
    A.add(
      put(
        plate(
          20,
          3,
          (u, t) => {
            const q = (u - 0.5) * (4.3 - 0.25 * i),
              a = o + q,
              R = 0.079 + 0.004 * i + 0.012 * t;
            return [sin(a) * R, 0.004 - 0.042 * i - (0.056 + 0.022 * cusp(q, 0, 1.1)) * t, cos(a) * R * 1.12];
          },
          { on: 'lab', tint: worn(1.04 - 0.06 * i), rim: 0.004, out: [0, null, 0] },
        ),
        ...M,
      ),
      () => [
        [arm, 0.75 + 0.1 * i],
        ['Chest', 0.25 - 0.1 * i],
      ],
    );
}
const cop = (r, m, bone, A) =>
  A.add(put(prim(new THREE.SphereGeometry(r, 14, 8, 0, PI * 2, 0, PI * 0.55), dim(C.steel, 1.15)), ...m), bone);
function limbPlates(A) {
  for (const [n, s] of SIDES) {
    const x = s * 0.178,
      q = s * 0.09,
      z = -0.005,
      fore = n + 'ForeArm',
      leg = n + 'Leg',
      o = (s * PI) / 2;
    cop(0.054, [T(x, 1.123, z - 0.004), RX(-1.75)], fore, A);
    ringPlate(
      A,
      x,
      z,
      [
        [0.925, 0.0455],
        [0.98, 0.05],
        [1.04, 0.0565],
        [1.066, 0.056],
      ],
      fore,
      { up: a => 0.02 * cusp(a, o, 0.9), tint: worn(1), rim: 0.0036, nv: 4 },
    );
    ringPlate(
      A,
      x,
      z,
      [
        [0.888, 0.056],
        [0.915, 0.048],
        [0.94, 0.0465],
      ],
      fore,
      { nv: 2, on: 'l', tint: worn(1.05), rim: 0.0036, dn: a => -0.012 * cusp(a, o, 1) },
    );
    cop(0.068, [T(q, 0.478, 0.006), RX(1.35)], leg, A);
    A.add(put(leaf(0.1, 0.08, { cup: 0.4, curl: -0.4, keel: 0.012, nv: 5 }), T(q, 0.505, 0.074), RX(0.05)), leg);
    A.add(put(leaf(0.07, 0.07, { cup: 0.4, curl: -0.4, keel: 0.01, nv: 5 }), T(q, 0.462, 0.074), RZ(PI), RX(0.1)), leg);
    ringPlate(
      A,
      q,
      0,
      [
        [0.12, 0.0525, 0.0605, 0.002],
        [0.2, 0.055, 0.0645, 0],
        [0.3, 0.067, 0.078, -0.004],
        [0.385, 0.0725, 0.0835, -0.004],
        [0.42, 0.07, 0.078, -0.002],
      ],
      leg,
      {
        ridge: 0.014, n: 2, keel: 0.5, nv: 6, tint: worn(1),
        up: a => 0.026 * cusp(a, 0, 0.9),
        dn: a => -0.016 * cusp(a, 0, 0.8),
      },
    );
  }
}
// 鎖子頭巾：臉露在外面，下襬蓋住肩頸
function coif(A, tone = dim(C.steel, 0.8)) {
  const open = y => 0.98 * sqrt(max(0, 1 - ((y - 1.55) / 0.09) ** 2));
  A.add(
    grid(
      44,
      20,
      (u, v) => {
        const y = v < 0.3 ? mix(1.7135, 1.64, v / 0.3) : mix(1.64, 1.395, (v - 0.3) / 0.7),
          g = open(y),
          a = mix(g, PI * 2 - g, u),
          low = step(1.475, 1.4, y),
          h = clamp((y - SKULL.y) / 0.1155),
          r = y > SKULL.y ? sqrt(max(0, 1 - h * h)) : mix(1, 0.8, step(SKULL.y, 1.48, y));
        return [
          sin(a) * mix(0.0925 * r, 0.118, low),
          y - 0.014 * low * cos(a),
          mix(SKULL.z, -0.006, low) + cos(a) * mix(0.112 * r, 0.1, low),
        ];
      },
      {
        k: [0.75, 0, 0], out: [0, null, SKULL.z],
        tint: (u, v) => dim(tone, 0.55 + 0.75 * abs(sin(u * PI * 44) * sin(v * PI * 40))),
      },
    ),
    (x, y) =>
      y > 1.47
        ? [
            ['Head', step(1.45, 1.5, y)],
            ['Neck', 1 - step(1.45, 1.5, y)],
          ]
        : [
            ['Neck', step(1.4, 1.46, y) * 0.6],
            ['Chest', 1 - step(1.4, 1.46, y) * 0.6],
          ],
  );
}
// 頭盔：圓頂中央一道稜，前緣齊眉，往後拉出護頸
function sallet(A) {
  const at = (u, v) => {
    const a = (u - 0.5) * PI * 2,
      back = 0.5 - 0.5 * cos(a),
      th = v * mix(1.42, 1.98, pow(back, 0.8)),
      o = 0.021,
      tail = step(1.25, 1.98, th) * back,
      y = SKULL.y + (0.1165 + o) * cos(th),
      r = sin(min(th, 1.62));
    return [sin(a) * (0.0835 + o + 0.01 * tail) * r, y + 0.004, SKULL.z + cos(a) * (0.1045 + o + 0.058 * tail) * r];
  };
  A.add(
    plate(34, 12, at, {
      wrap: true, on: 'l',
      tint: (u, v) =>
        blend(dim(C.steel, 1.02), C.edge, 0.5 * step(0.94, 1, v) + 0.22 * pow(max(0, cos((u - 0.5) * PI * 4)), 30) * v),
      rim: 0.0048, out: [0, 1.6, SKULL.z],
    }),
    'Head',
  );
  // 頂上的稜
  A.add(
    tube(
      Array.from({ length: 9 }, (_, i) => {
        const t = (i / 8) * 2 - 1,
          p = t < 0 ? at(0.5, -t * 0.92) : at(0, t * 0.8);
        return V(p[0], p[1] + 0.003, p[2]);
      }),
      0.0052,
      0.0046,
      { seg: 20, sides: 5, tint: C.edge },
    ),
    'Head',
  );
  onVisor(A, at);
}
const onVisor = (A, at) =>
  A.add(
    plate(
      18,
      3,
      (u, t) => {
        const p = at(0.5 + (u - 0.5) * 0.42, mix(0.8, 1.03, t));
        const k = 1.045;
        return [p[0] * k, p[1], SKULL.z + (p[2] - SKULL.z) * k];
      },
      { on: 'tlab', tint: worn(1.12), rim: 0.0036, out: [0, null, SKULL.z] },
    ),
    'Head',
  );

/* ---------- 頭髮 ---------- */
// L.hair 可以是這裡的名稱，也可以直接給一個 (H, K) 的函式
const HAIR = {
  // 往後梳、紮成一束的長髮
  tail(H, K) {
    K.crown(H);
    K.slick(H, s => V(s * 0.012, 1.622 + 0.01 * cos(s * 3), -0.118), { top: 1.652 });
    for (const [f, t, end, w] of [
      [-0.7, -1.12, 1.51, 0.0066],
      [0.72, 1.14, 1.495, 0.007],
      [-0.5, -1, 1.56, 0.005],
      [0.1, -0.5, 1.606, 0.0078],
      [0.02, -0.3, 1.612, 0.007],
      [0.22, 0.52, 1.604, 0.0076],
      [0.34, 0.8, 1.594, 0.0066],
      [-0.2, -0.78, 1.592, 0.0066],
    ])
      H.add(K.lock({ from: f, to: t, end, w, lift: 0.0135, flick: 0.005 }), 'Head'); // 額前與鬢邊散下來的幾束
    H.add(put(prim(new THREE.TorusGeometry(0.017, 0.0075, 7, 14), DARK, SOFT), T(0, 1.622, -0.122), RX(0.35)), 'Head');
    for (let i = 0; i < 11; i++) {
      const q = (i / 11) * PI * 2,
        r = 0.012 + 0.014 * (i % 2),
        e = rr(-0.03, 0.03);
      H.add(
        K.lock({
          path: [
            V(sin(q) * 0.006, 1.622 + cos(q) * 0.006, -0.116),
            V(sin(q) * r, 1.63 + cos(q) * r, -0.146),
            V(sin(q) * r * 1.4, 1.585, -0.168 + cos(q) * 0.012),
            V(sin(q) * r * 1.6, 1.49, -0.17 + cos(q) * 0.014),
            V(sin(q) * r * 1.2, 1.4 + e * 0.5, -0.158),
            V(sin(q) * r * 0.8, 1.33 + e, -0.15),
          ],
          w: 0.0125,
          tone: 0.1 * (i % 3),
          nv: 12,
        }),
        sway,
      );
    }
  },
  // 剪短、往後撥，後頸修齊
  swept(H, K) {
    K.crown(H);
    K.slick(H, s => onHead(s >= 0 ? PI - s * 0.95 : -PI - s * 0.95, 1.505 + 0.012 * cos(s * 5), 0.004, 0), {
      lift: 0.0105, top: 1.656,
    });
    for (const [f, t, end, w] of [
      [0.06, -0.2, 1.632, 0.007],
      [-0.1, -0.4, 1.636, 0.006],
      [0.2, 0.34, 1.638, 0.006],
    ])
      H.add(K.lock({ from: f, to: t, end, w, lift: 0.012, flick: 0.004 }), 'Head'); // 額前掉下來的幾絲
  },
  // 蓬亂的短髮，蓋住耳朵上半
  mop(H, K, { end = 1.545, fringe = 1.6 } = {}) {
    K.crown(H);
    for (const [n, lift, w, tone, off] of [
      [13, 0.004, 0.0175, 0.18, 0],
      [15, 0.01, 0.015, 0, 0.5],
    ])
      for (let i = 0; i < n; i++) {
        const t = (i + off) / (n - 1 + off),
          turn = mix(0.95, PI * 2 - 0.95, t),
          a = turn > PI ? turn - PI * 2 : turn,
          back = 1 - abs(t * 2 - 1);
        H.add(
          K.lock({
            from: a,
            to: a + rr(-0.16, 0.16),
            end: mix(end, end - 0.045, back) + rr(-0.02, 0.018),
            w: w * rr(0.85, 1.1),
            lift: lift + rr(0, 0.003),
            flick: i % 2 ? rr(0.01, 0.024) : rr(-0.008, 0.004),
            puff: 0.006,
            tone,
          }),
          'Head',
        );
      }
    for (const [f, t, e, w, l] of [
      [-0.9, -1.1, -0.035, 0.013, 0.006],
      [-0.62, -0.82, -0.012, 0.013, 0.006],
      [-0.34, -0.5, 0, 0.013, 0.006],
      [-0.08, -0.2, 0.004, 0.0125, 0.006],
      [0.16, 0.1, 0.002, 0.0125, 0.006],
      [0.42, 0.4, 0, 0.013, 0.006],
      [0.7, 0.74, -0.01, 0.013, 0.006],
      [0.95, 1.08, -0.035, 0.013, 0.006],
      [-0.72, -0.98, -0.026, 0.0105, 0.0105],
      [-0.44, -0.72, -0.014, 0.011, 0.0105],
      [-0.16, -0.42, -0.01, 0.0108, 0.0105],
      [0.1, -0.12, -0.016, 0.0098, 0.0105],
      [0.32, 0.2, -0.012, 0.0104, 0.0105],
      [0.56, 0.52, -0.012, 0.011, 0.0105],
      [0.82, 0.92, -0.028, 0.0105, 0.0105],
      [0.2, 0.44, -0.02, 0.005, 0.015],
      [-0.3, -0.18, -0.022, 0.0046, 0.015],
    ])
      H.add(
        K.lock({ from: f, to: t, end: fringe + e + rr(-0.004, 0.004), w, lift: l, flick: 0.004, tone: l < 0.008 ? 0.14 : 0 }),
        'Head',
      );
  },
  // 只有額前露出來的幾束（戴著頭巾或頭盔）
  peek(H, K) {
    for (const [f, t, e, w] of [
      [-0.5, -0.72, 1.6, 0.0088],
      [-0.28, -0.42, 1.594, 0.009],
      [-0.05, -0.16, 1.588, 0.0085],
      [0.18, 0.12, 1.592, 0.0088],
      [0.4, 0.5, 1.6, 0.009],
    ])
      H.add(K.lock({ from: f, to: t, start: 1.672, end: e, w, lift: -0.002, flick: 0.004 }), 'Head');
  },
};
// 頭帶：一圈布，後腦打結
function headband(H, tone) {
  H.add(
    grid(34, 2, (u, v) => onHead((u - 0.5) * PI * 2, mix(1.662, 1.638, v), 0.0165, 0.004).toArray(), {
      wrap: true, k: SOFT, out: [0, null, SKULL.z],
      tint: (u, v) => dim(tone, 0.85 + 0.3 * sin(u * 40 + v * 4)),
    }),
    'Head',
  );
  for (const s of [-1, 1])
    H.add(
      tube(
        [V(0, 1.65, -0.133), V(s * 0.012, 1.632, -0.143), V(s * 0.02, 1.585, -0.142), V(s * 0.026, 1.55, -0.136)],
        0.0085,
        0.003,
        { seg: 8, sides: 4, tint: dim(tone, 0.95), k: SOFT },
      ),
      'Head',
    );
}

/* ---------- 人 ---------- */
const STEEL = { steel: '#454a54', deep: '#262a32', edge: '#8d95a2', leather: '#4a3629' };
// 每個人：長相（只寫和 head.mjs 的 LOOK 不同的欄位）、髮色與髮型、衣服
export const GUARD_LOOKS = [
  {
    head: 'sallet', hair: 'peek', tones: ['#3d4450', '#1f232b'], quilt: '#2c3a47', cloak: null,
    face: {
      skin: '#d9c1b4', iris: ['#c3cdc9', '#8fa39b', '#5a6d66', '#333f3c'], brow: 'rgba(52,54,64,.86)', bold: 0.0034,
      lash: '#2b2730', lashes: 0, tired: 0.24, flush: 0.16, lid: [0.0062, 0.0088],
      lip: ['rgba(150,98,96,.6)', 'rgba(176,124,120,.5)'], frost: 0.5, vein: false, stubble: 1, jaw: 1.1, chin: 1.3, eye: 0.88,
    },
  },
  {
    head: null, hair: 'tail', tones: ['#a88d66', '#5f4a30'], quilt: '#33323f', cloak: '#26343d',
    face: {
      skin: '#e5cdbf', iris: ['#d8b88e', '#a57d4d', '#6f4f30', '#3c2a1c'], brow: 'rgba(122,96,64,.8)', bold: 0.0006,
      lash: '#3a2a24', tired: 0.16, flush: 0.3, lid: [0.0066, 0.0098], lip: ['rgba(176,104,104,.66)', 'rgba(204,138,136,.55)'],
      frost: 0.5, vein: false, jaw: 1.02,
    },
  },
  {
    head: null, hair: 'swept', tones: ['#c3c7cf', '#7a8089'], quilt: '#3a3630', cloak: '#2e2a33',
    face: {
      skin: '#d3b9ab', iris: ['#c5ccd6', '#8c98a8', '#5b6675', '#333b46'], brow: 'rgba(158,160,168,.85)', bold: 0.003,
      lash: '#4a444c', lashes: 0, tired: 0.42, flush: 0.26, lid: [0.0052, 0.0082],
      lip: ['rgba(150,100,98,.55)', 'rgba(170,122,118,.45)'], frost: 0.7, vein: false, stubble: 0.7, jaw: 1.09, chin: 1.28,
      eye: 0.86,
    },
  },
  {
    head: 'coif', hair: 'peek', tones: ['#7a4632', '#3c2118'], quilt: '#2f3d3a', cloak: null,
    face: {
      skin: '#e2c6b6', iris: ['#c9c2a0', '#8f8a5c', '#5f5d3a', '#34331f'], brow: 'rgba(104,62,44,.85)', bold: 0.0014,
      lash: '#3a2620', lashes: 0, tired: 0.14, flush: 0.36, lid: [0.0068, 0.0098],
      lip: ['rgba(168,104,98,.62)', 'rgba(192,132,124,.5)'], frost: 0.4, vein: false, jaw: 1.05, chin: 1.2, eye: 0.94,
    },
  },
];
const SMITH_LOOK = {
  hair: 'mop', tones: ['#3a2c26', '#1c1512'],
  face: {
    skin: '#d8b7a2', iris: ['#c7a27a', '#8d6742', '#5c4029', '#2f2017'], brow: 'rgba(46,34,30,.86)', bold: 0.0016,
    lash: '#2a1f1d', lashes: 0, tired: 0.12, flush: 0.42, lid: [0.0064, 0.0096],
    lip: ['rgba(164,100,90,.62)', 'rgba(188,126,112,.5)'], frost: 0, vein: false, soot: 1, jaw: 1.05, chin: 1.2, eye: 0.94,
  },
};

const BODY = {
  guard(A, L) {
    const tone = lin(L.quilt);
    shirt(A, tone, { quilt: 22, fat: 0.006 });
    sleeves(A, tone, { quilt: 8, r: 1.02 });
    tails(A, tone, { quilt: 22, len: 0.4 });
    trousers(A, dim(DARK, 1.35));
    boots(A, dim(LEATHER, 0.5), { top: 0.3, cuff: false, slim: 0.82 });
    breastplate(A);
    spaulder(A, 1);
    limbPlates(A);
    belt(A, { fat: 0.021 });
    for (const [n, s] of SIDES) hands(A, n, s, { claw: 0, G: dim(LEATHER, 0.8), J: dim(LEATHER, 0.98) });
    if (L.cloak) {
      const c = lin(L.cloak);
      cape(A, {
        from: 1.15, to: PI * 2 - 1.15, y0: 1.42, y1: 0.62, r0: 0.125, r1: 0.27, fold: 7, deep: 0.05, tone: c,
        inner: () => dim(c, 0.5),
        edge: 0, hem: 0, wide: 1.3,
      });
      cowl(A, c, { hood: true });
    } else cowl(A, dim(tone, 1.25));
    A.add(put(rosette(0.021, 5, { base: C.edge, edge: C.edge }), T(-0.062, 1.402, 0.088), RY(-0.6), RX(-0.25)), 'Chest'); // 別住領巾的櫻花扣
    // 左腰的空劍鞘
    A.add(
      put(
        lathe(
          [
            [-0.62, 0.004],
            [-0.6, 0.013],
            [-0.3, 0.019],
            [0, 0.023],
            [0.012, 0.027],
            [0.02, 0.02],
          ],
          (u, v) => (v > 0.8 || v < 0.12 ? dim(C.edge, 0.8) : dim(LEATHER, 0.55)),
          [0.12, 0, 0],
          8,
        ),
        T(0.158, 0.965, -0.02),
        RX(0.32),
        RZ(0.12),
        SC(0.55, 1, 1.35),
      ),
      'Hips',
    );
  },
  smith(A, L) {
    const linen = lin('#8d8272'),
      skin = lin(L.face.skin),
      hide = lin('#5d402c');
    shirt(A, linen, { fat: 0.004 });
    sleeves(A, linen, { to: 1.075, r: 1.08, roll: true });
    tails(A, linen, { len: 0.2, flare: 0.045 });
    trousers(A, lin('#33302f'));
    boots(A, dim(LEATHER, 0.8), { top: 0.33 });
    belt(A, { fat: 0.024 });
    for (const [n, s] of SIDES) {
      const x = s * 0.178;
      A.add(
        grid(
          12,
          10,
          (u, v) => {
            const a = u * PI * 2,
              y = mix(1.14, 0.87, v),
              r = mix(0.0415, 0.0285, smooth(v)) + 0.0045 * exp2((y - 1.05) / 0.035);
            return [x + sin(a) * r, y, -0.005 + cos(a) * r * 0.95];
          },
          { wrap: true, k: SOFT, out: [x, null, -0.005], tint: (u, v) => dim(blend(skin, lin('#4a3a34'), 0.16 + 0.3 * v), 0.95) },
        ),
        bend(n + 'Arm', n + 'ForeArm', 1.08, 1.16),
      );
      A.add(
        put(
          lathe(
            [
              [-0.045, 0.04],
              [-0.02, 0.036],
              [0.018, 0.041],
              [0.03, 0.0445],
            ],
            () => dim(hide, 0.9),
            [0.08, 0, 0],
            14,
          ),
          T(x, 0.9, -0.005),
        ),
        n + 'ForeArm',
      );
      hands(A, n, s, { claw: 0, G: dim(hide, 0.85), J: dim(hide, 1.05) });
    }
    // 皮圍裙：胸前一片、腰以下往外張到膝，邊上一圈車線
    const sh = shell(CHEST, { n: 2.2 }),
      at = (u, v) => {
        const y = mix(1.33, 0.47, v),
          k = step(1.0, 0.47, y),
          half = mix(mix(0.62, 1.15, step(1.33, 1.1, y)), 1.05, k),
          a = (u * 2 - 1) * half;
        if (y > 0.985) return sh(a, y, 0.02);
        const r = 0.152 + 0.07 * k + 0.012 * sin(u * PI * 5) * k;
        return [sin(a) * r * 1.05, y, cos(a) * r * 0.92 + 0.004];
      };
    A.add(
      plate(18, 16, at, {
        on: 'tlab', rim: 0.0036,
        edge: dim(hide, 1.35),
        k: [0.07, 0, 0], out: [0, null, 0],
        tint: (u, v) =>
          dim(blend(hide, DARK, 0.35 * step(0.35, 0.7, v) * (0.5 + 0.5 * sin(u * 9 + v * 7))), 0.8 + 0.3 * folds(u, 2, 0.3)),
      }),
      (x, y) => (y > 0.985 ? trunkW(x, y) : frontHem(x, y)),
    );
    for (const s of [-1, 1])
      A.add(
        tube(
          [V(...sh(s * 0.6, 1.325, 0.022)), V(s * 0.088, 1.405, 0.05), V(s * 0.07, 1.43, -0.03), V(s * 0.03, 1.41, -0.075)],
          0.0065,
          0.0065,
          { seg: 9, sides: 4, tint: dim(hide, 0.85), k: SOFT },
        ),
        'Chest',
      );
    cowl(A, lin('#5a3a34'));
  },
};
const frontHem = (x, y) => {
  const k = step(0.98, 0.5, y) * 0.7,
    L = step(-0.09, 0.09, x);
  return [
    ['Hips', 1 - k],
    ['SkirtF', k * 0.45],
    ['LeftUpLeg', k * 0.55 * L],
    ['RightUpLeg', k * 0.55 * (1 - L)],
  ];
};

// fine：一根一根的細毛（models/hair.mjs 的 bristles）。單片的毛從背面看也要照朝外的方向受光，不然翹起來的髮梢會發黑
const strandMat = (env, tone, fine = false) => {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.52, metalness: 0, envMap: env, envMapIntensity: 0.5, emissive: tone,
    emissiveIntensity: 0.035, side: THREE.DoubleSide,
  });
  if (fine)
    m.onBeforeCompile = q => {
      q.fragmentShader = '#undef DOUBLE_SIDED\n' + q.fragmentShader;
    };
  return m;
};
// 只換頭：臉、脖子、頭髮。f 是 buildCaptain() 做的人形；eyes 傳 [-1] 就是閉著眼
export function newHead(f, env, L, { low = false, eyes = [0.5], seed = 5, wide = 1, band = null, share = null } = {}) {
  const sk = f.meshes[0].skeleton,
    index = Object.fromEntries(sk.bones.map((b, i) => [b.name, i])),
    H = new Soup();
  reseed(seed);
  if (!share)
    withDetail(low ? 0.62 : 1, () =>
      toned(STEEL, () => {
        neck(H, { skin: L.face.skin, wide });
        (typeof L.hair === 'function' ? L.hair : HAIR[L.hair])?.(
          H,
          strands({
            hair: L.tones[0], shade: L.tones[1],
            glow: '#' + new THREE.Color(L.tones[0]).lerp(new THREE.Color('#ffffff'), 0.38).getHexString(),
            frost: L.face.frost ? 0.3 : 0,
          }),
        );
        if (band) headband(H, lin(band));
      }),
    );
  const m = new THREE.SkinnedMesh(share?.hair.geometry ?? H.merge(index), strandMat(env, L.tones[0], L.fine));
  m.name = 'folk.hair';
  m.bind(sk, f.meshes[0].bindMatrix);
  m.frustumCulled = false;
  f.root.add(m);
  // 近看也在兩公尺外，用小一號的畫布就夠
  return { hair: m, face: refineFace(f, env, { low: true, look: L.face, eyes, name: 'folk.face', share: share?.face }) };
}
// kind：'guard'（which 是第幾種長相）或 'smith'。share：同一種長相、已經做好的人，形狀與貼圖直接共用
export const buildFolk = inSteps(function* ({ env, kind = 'guard', which = 0, low = false, share = null }) {
  const L = kind === 'smith' ? SMITH_LOOK : GUARD_LOOKS[which % GUARD_LOOKS.length],
    man = (L.face.jaw || 1) > 1.03,
    f = buildCaptain({ env, plain: true, short: true, hair: L.tones[0], hairDark: L.tones[1], skirt: 0.5 }),
    old = f.meshes,
    sk = old[0].skeleton,
    index = Object.fromEntries(sk.bones.map((b, i) => [b.name, i]));
  const U = {
      uT: { value: 0 }, uLife: { value: 0 }, uFrost: { value: kind === 'smith' ? 0.04 : 0.2 }, uLift: { value: 0.1 },
      uRim: { value: 0.3 }, uFlat: { value: 0 }, uHue: { value: 0 }, uCool: { value: 0.35 },
    },
    A = new Soup();
  yield;
  reseed(311 + which * 17);
  if (!share)
    withDetail(low ? 0.62 : 1, () =>
      toned(STEEL, () => {
        BODY[kind](A, L);
        if (L.head === 'sallet') {
          coif(A);
          sallet(A);
        } else if (L.head === 'coif') coif(A);
      }),
    );
  const body = new THREE.SkinnedMesh(share?.body.geometry ?? A.merge(index), material(env, U));
  body.name = 'folk.body';
  body.bind(sk, old[0].bindMatrix);
  body.frustumCulled = false;
  f.root.add(body);
  yield;
  const top = newHead(f, env, L, {
    low,
    share: share?.top,
    seed: 40 + which,
    wide: man ? 1.16 : 1.02,
    band: kind === 'smith' ? '#7d3b34' : null,
  });
  old.forEach(retire);
  f.meshes = [body];
  yield;
  if (kind === 'guard') {
    const g = f.sword.group;
    g.traverse(o => {
      o.geometry?.dispose();
      o.material?.dispose?.();
    });
    g.clear();
    const S = new Soup();
    if (!share)
      toned(STEEL, () => {
        S.add(
          blade(
            0.055,
            0.82,
            0.026,
            0.0062,
            v => (v > 0.86 ? pow(max(0, 1 - (v - 0.86) / 0.14), 0.8) : 1 - 0.22 * v),
            dim(C.edge, 1.35),
          ),
        );
        hilt(S, 0.05, 0.0135);
        S.add(put(prim(new THREE.BoxGeometry(0.17, 0.013, 0.017), dim(C.steel, 1.25)), T(0, 0.048, 0)));
        for (const s of [-1, 1]) S.add(put(prim(new THREE.SphereGeometry(0.0105, 8, 6), C.edge), T(s * 0.086, 0.048, 0)));
      });
    const o = new THREE.Mesh(share?.sword.geometry ?? S.merge(), twin(body.material));
    g.add(o);
    f.parts = { sword: o };
  }
  const update = f.update;
  f.update = (dt, o) => {
    U.uT.value += dt;
    update(dt, o);
  };
  f.look = L;
  f.parts = { ...f.parts, body, top };
  return f;
});
export { CHEST, STEEL, HAIR, trousers, boots, hemW, frontHem, cowl, spaulder, limbPlates, shirt, sleeves, tails, belt, worn };
