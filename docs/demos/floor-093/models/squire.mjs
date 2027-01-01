// 艾芮：見習騎士，北城門的立誓引導人（floors/floor-093/npcs/npc-squire.md）。造型照形象圖：棕色短髮、灰藍的菱格鋪棉衣、深色罩衫、
// 肩上兩塊被門閂磨過的皮墊、腰間一把木劍。只有左手戴著一隻舊羊毛手套，右手沒有。
// 骨架與動作沿用正式 Demo 的人形，衣服、臉、頭髮在這裡。
import * as THREE from 'three';
import { buildCaptain } from './captain.mjs';
import {
  withDetail, cells, SIDES, SOFT, T, RX, RY, RZ, SC, V, put, prim, tube, grid, shell, Soup, material, trunkW, bend, blend, dim,
  lin, step, mix, smooth, clamp, reseed,
} from './armour-kit.mjs';
import { toned } from './knight-parts.mjs';
import { CHEST, STEEL, newHead } from './folk.mjs';
import { retire } from '../core/retire.mjs';
import { inSteps } from '../core/steps.mjs';
import { onHead, sway } from './hair.mjs';

const { sin, cos, PI, max, min, abs, pow } = Math,
  bell = (x, at, w) => Math.exp(-(((x - at) / w) ** 2));
const HAND = dim(lin('#dcb6a2'), 0.72),
  CLOTH = lin('#555b66'), // 洗到褪色的灰藍鋪棉衣
  TABARD = lin('#2b2a31'),
  HIDE = lin('#5a4534'),
  WOOL = lin('#b3a58b'),
  WOOD = lin('#86674a'),
  BREECH = lin('#262a33');
export const SKIN = '#e9cec0';
export const LOOK = {
  hair: bob, tones: ['#5b4238', '#2c1f1b'],
  face: {
    skin: SKIN, iris: ['#d2dcd6', '#99b1a7', '#647e75', '#33463f'], brow: 'rgba(66,48,42,.88)', bold: 0.0004, lash: '#241b20',
    lashes: 1, tired: 0.06, flush: 0.42, lid: [0.0062, 0.0104], lip: ['rgba(176,104,104,.62)', 'rgba(208,146,142,.52)'], frost: 0,
    vein: false, jaw: 0.98, chin: 0.98, eye: 1.05, calm: 0.0019,
  },
};

/* ---------- 布 ---------- */
// 菱格絎縫：n 是一圈幾格、m 是由上到下幾格。回傳鼓起的程度（0 是車線）
const puffy = (u, v, n, m) => abs(sin((u * n + v * m) * PI) * sin((u * n - v * m) * PI));
const cushion = (u, v, n, m, deep) => deep * pow(puffy(u, v, n, m), 0.5);
const stitched = (tone, n, m) => (u, v) =>
  dim(tone, mix(0.5, 1.06, step(0, 0.5, puffy(u, v, n, m))) * (1 + 0.04 * sin(u * 31 + v * 17)));
// 每格切成 4 × 4（手機 2 × 2）：車線剛好落在頂點上。三角形的斜邊要順著車線，不然只有一個方向的線是直的，另一個方向會斷成點
let fine = 4;
function quilted(n, m, f, o) {
  const nu = n * fine,
    nv = Math.round(m * fine),
    g = grid(nu, nv, f, { ...o, exact: true, tint: stitched(o.tone, n, m) }),
    w = o.wrap ? nu : nu + 1,
    I = g.index.array,
    back = I[1] !== 1, // orient() 翻過面
    low = (i, j) => puffy(i / nu, j / nv, n, m);
  let q = 0;
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++, q += 6) {
      const a = j * w + i,
        b = j * w + ((i + 1) % w),
        c = a + w,
        d = b + w,
        t = low(i + 1, j) + low(i, j + 1) < low(i, j) + low(i + 1, j + 1) ? [a, b, c, b, d, c] : [a, b, d, a, d, c];
      for (let k = 0; k < 6; k += 3) I.set(back ? [t[k], t[k + 2], t[k + 1]] : [t[k], t[k + 1], t[k + 2]], q + k);
    }
  g.computeVertexNormals();
  return g;
}

// 鋪棉衣：腰以上貼著軀幹，腰以下往外張，下襬在膝蓋下面。罩衫也照這個形狀往外疊
const trunk = shell(CHEST, { n: 2.2 }),
  WAIST = 0.985,
  HEM = 0.47;
function coatAt(a, y, off = 0) {
  if (y >= WAIST) return trunk(a, y, 0.007 + off);
  const k = (WAIST - y) / (WAIST - HEM),
    r = 0.14 + 0.062 * pow(k, 0.8) + off + 0.006 * sin(a * 5 + 0.6) * k;
  return [sin(a) * r * mix(1.02, 1.1, step(0, 0.3, k)), y, cos(a) * r * 0.86 - 0.002];
}
function gambeson(A) {
  // 上身
  A.add(
    quilted(
      12,
      6,
      (u, v) => {
        const a = (u - 0.5) * PI * 2;
        return coatAt(a, mix(1.413 - 0.012 * cos(a), WAIST - 0.012, v), cushion(u, v, 12, 6, 0.0055));
      },
      { wrap: true, k: SOFT, out: [0, null, 0], tone: CLOTH },
    ),
    trunkW,
  );
  // 下襬
  A.add(
    quilted(
      12,
      7,
      (u, v) => coatAt((u - 0.5) * PI * 2, mix(WAIST, HEM + 0.006 * sin(u * PI * 12), v), cushion(u, v, 12, 7, 0.0055)),
      { wrap: true, k: (u, v) => [0, 0, 0.02 + 0.03 * v * v], out: [0, null, 0], tone: dim(CLOTH, 0.94) },
    ),
    skirtBones,
  );
  // 立領：前面開一道縫，用兩個叉的繩子繫著
  const collar = (u, y, off) => {
    const a = mix(0.2, PI * 2 - 0.2, u),
      k = step(1.4, 1.478, y);
    return [sin(a) * (mix(0.07, 0.057, k) + off), y - 0.012 * cos(a) + 0.004, -0.008 + cos(a) * (mix(0.066, 0.058, k) + off)];
  };
  A.add(
    quilted(7, 1.5, (u, v) => collar(u, mix(1.482, 1.392, v), 0.004 + cushion(u, v, 7, 1.5, 0.004)), {
      k: SOFT, out: [0, null, -0.008],
      tone: dim(CLOTH, 1.04),
    }),
    'Neck',
  );
  A.add(
    grid(24, 3, (u, v) => collar(u, mix(1.482, 1.392, v), -0.003), { k: SOFT, tint: dim(CLOTH, 0.4) }),
    'Neck',
  );
  for (const [y0, y1] of [
    [1.452, 1.436],
    [1.43, 1.412],
  ])
    for (const s of [-1, 1])
      A.add(
        tube([V(s * 0.014, y0, 0.052), V(0, (y0 + y1) / 2, 0.0625), V(-s * 0.014, y1, 0.058)], 0.0018, 0.0018, {
          seg: 5, sides: 4, tint: HIDE, k: SOFT,
        }),
        'Neck',
      );
}
// 袖子：同樣的菱格，手肘有幾道皺，袖口反折一圈
function sleeves(A) {
  const R = [
      [1.43, 0.01],
      [1.422, 0.032],
      [1.403, 0.049],
      [1.37, 0.0565],
      [1.29, 0.0555],
      [1.2, 0.0525],
      [1.12, 0.0525],
      [1.04, 0.0505],
      [0.95, 0.0445],
      [0.88, 0.041],
    ],
    at = y => {
      let i = 0;
      while (i < R.length - 2 && y < R[i + 1][0]) i++;
      return mix(R[i][1], R[i + 1][1], smooth((R[i][0] - y) / (R[i][0] - R[i + 1][0])));
    };
  for (const [n, s] of SIDES) {
    // 袖山底下墊一塊，肩膀和軀幹之間才不會看穿
    A.add(
      put(
        prim(new THREE.SphereGeometry(0.052, 14, 10), dim(CLOTH, 0.94), SOFT),
        T(s * 0.139, 1.383, -0.005),
        RZ(-s * 0.3),
        SC(1.12, 0.74, 1.02),
      ),
      () => [
        ['Chest', 0.62],
        [n + 'Arm', 0.38],
      ],
    );
    const x = s * 0.178,
      arm = n + 'Arm',
      B = bend(arm, n + 'ForeArm', 1.08, 1.16),
      w = (X, y) =>
        y > 1.33
          ? [
              [arm, 0.72],
              ['Chest', 0.28],
            ]
          : B(X, y);
    A.add(
      quilted(
        5,
        7,
        (u, v) => {
          const a = u * PI * 2,
            y = mix(1.43, s > 0 ? 0.925 : 0.9, v),
            q = at(y) + cushion(u, v, 5, 7, 0.005) * step(1.43, 1.38, y) + 0.0035 * sin(y * 92 + a * 2 + s) * bell(y, 1.12, 0.06);
          return [x - s * 0.024 * step(1.34, 1.43, y) + sin(a) * q, y, -0.005 + cos(a) * q];
        },
        { wrap: true, k: SOFT, out: [x, null, -0.005], tone: CLOTH },
      ),
      w,
    );
    if (s < 0)
      for (const [y, r] of [
        [0.916, 0.0445],
        [0.897, 0.0435],
      ])
        A.add(
          put(prim(new THREE.TorusGeometry(r, 0.0085, 6, 16), dim(CLOTH, 0.86), SOFT), T(x, y, -0.005), RX(PI / 2)),
          n + 'ForeArm',
        );
  }
}
// 罩衫的皺褶：腰帶收緊的地方最密，往下慢慢散開；胸前只有淺淺幾道
const crease = (u, y) =>
  (sin(u * 31 + 1.2 * sin(y * 5)) * 0.6 + sin(u * 17 + 2) * 0.4) *
  (y > WAIST ? 0.35 * step(1.25, 1.0, y) : mix(1, 0.6, step(0.9, 0.5, y)));
// 罩衫：前後各一片，腰帶以下比較窄，下緣磨得參差不齊
function tabard(A) {
  for (const [turn, low] of [
    [0, 0.425],
    [PI, 0.44],
  ]) {
    const torn = u =>
        low + 0.007 * sin(u * 47 + turn) + 0.012 * bell(u, 0.12, 0.05) + 0.02 * bell(u, 0.86, 0.06) - 0.006 * bell(u, 0.5, 0.2),
      at = (u, v, off = 0) => {
        const s = u * 2 - 1,
          y = mix(1.348 - 0.016 * (1 - s * s), torn(u), v),
          half = y > WAIST ? mix(0.66, 0.8, step(1.0, 1.3, y)) : mix(0.66, 0.5, step(WAIST, HEM, y)),
          p = coatAt(turn + s * half, max(y, HEM), 0.0145 + off + 0.005 * step(WAIST, HEM, y) + crease(u, y) * 0.0042);
        return [p[0], y, p[2]];
      };
    A.add(
      grid(30, 26, (u, v) => at(u, v), {
        exact: fine > 2,
        k: (u, v) => [0, 0, 0.02 + 0.04 * v * v],
        out: [0, null, 0],
        tint: (u, v) => {
          const e = max(step(0.9, 1, abs(u * 2 - 1)), step(0.955, 1, v), step(0.03, 0, v));
          const y = mix(1.34, low, v);
          return blend(dim(TABARD, 0.82 + 0.42 * (0.5 + 0.5 * crease(u, y)) * step(1.36, 1.0, y)), lin('#5b5963'), 0.42 * e);
        },
      }),
      (x, y, z) => (y > WAIST ? trunkW(x, y) : skirtBones(x, y, z)),
    );
    // 磨斷垂下來的線頭
    for (const u of [0.1, 0.23, 0.42, 0.55, 0.71, 0.9]) {
      const p = at(u, 1);
      A.add(
        tube([V(...p), V(p[0] + 0.003, p[1] - 0.012, p[2]), V(p[0] - 0.002, p[1] - 0.022, p[2])], 0.0012, 0.0006, {
          seg: 3, sides: 3,
          tint: lin('#3a3a44'),
          k: [0, 0, 0.06],
        }),
        skirtBones,
      );
    }
  }
}
const skirtBones = (x, y, z) => {
  const k = step(WAIST, 0.5, y) * 0.72,
    L = step(-0.12, 0.12, x);
  return [
    ['Hips', 1 - k],
    [z > 0 ? 'SkirtF' : 'SkirtB', k * 0.45],
    ['LeftUpLeg', k * 0.55 * L],
    ['RightUpLeg', k * 0.55 * (1 - L)],
  ];
};
// 肩上的皮墊：從胸前越過肩膀到背後，門閂就壓在這裡，中間磨得發亮
function shoulders(A) {
  for (const s of [-1, 1]) {
    const path = new THREE.CatmullRomCurve3(
        [
          coatAt(s * 0.62, 1.262, 0.02),
          coatAt(s * 0.68, 1.335, 0.021),
          [s * 0.107, 1.404, 0.05],
          [s * 0.109, 1.436, 0.004],
          [s * 0.107, 1.414, -0.05],
          coatAt(PI - s * 0.7, 1.345, 0.021),
          coatAt(PI - s * 0.66, 1.275, 0.02),
        ].map(p => V(...p)),
        false,
        'centripetal',
      ),
      row = [];
    for (const under of [0, 1])
      A.add(
        grid(
          6,
          26,
          (u, v) => {
            const f = (row[Math.round(v * 26)] ??= (() => {
                const p = path.getPointAt(min(1, v)),
                  d = path.getTangentAt(min(1, v)),
                  x = V(1, 0, 0).addScaledVector(d, -d.x).normalize();
                return {
                  p,
                  x,
                  n: d
                    .clone()
                    .cross(x)
                    .multiplyScalar(s > 0 ? 1 : 1)
                    .normalize(),
                };
              })()),
              e = u * 2 - 1,
              wide = 0.028 * (1 + 0.1 * sin(v * 9)) + (v < 0.02 || v > 0.98 ? 0.004 * sin(u * 30) : 0);
            return f.p
              .clone()
              .addScaledVector(f.x, e * wide)
              .addScaledVector(f.n, under ? 0.0035 : -0.0035 - 0.002 * (1 - e * e))
              .toArray();
          },
          {
            k: [0.05, 0, 0.01],
            out: under ? null : [s * 0.09, 1.3, 0],
            tint: (u, v) =>
              dim(
                blend(HIDE, lin('#8d7358'), 0.5 * bell(v, 0.48, 0.13) * (1 - (u * 2 - 1) ** 2)),
                0.72 + 0.3 * (1 - abs(u * 2 - 1)) + 0.08 * sin(v * 60 + u * 9),
              ),
          },
        ),
        (x, y) =>
          y > 1.36
            ? [
                ['Chest', 0.86],
                [(x > 0 ? 'Left' : 'Right') + 'Arm', 0.14],
              ]
            : trunkW(x, y),
      );
  }
}
// 皮帶：一圈加上扣環，再垂一截帶尾；左腰一個掛木劍的皮套
function belt(A) {
  const at = (a, y, off) => {
    const p = coatAt(a, max(y, WAIST), off);
    return [p[0], y, p[2]];
  };
  A.add(
    // 兩側沒有罩衫，貼近一點，從上面看才沒有空隙
    grid(
      40,
      3,
      (u, v) =>
        at(
          (u - 0.5) * PI * 2,
          mix(1.012, 0.97, v),
          mix(0.0095, 0.0205, step(0.45, 0.8, abs(cos((u - 0.5) * PI * 2)))) + 0.002 * sin(v * PI),
        ),
      { wrap: true, k: [0.08, 0, 0], out: [0, null, 0], tint: (u, v) => dim(HIDE, mix(0.62, 1.05, sin(v * PI))) },
    ),
    'Hips',
  );
  const BRASS = lin('#8b8069'),
    [x, y, z] = at(0.06, 0.991, 0.029);
  A.add(
    put(
      [
        prim(new THREE.BoxGeometry(0.044, 0.006, 0.006).translate(0, 0.021, 0), BRASS, [0.8, 0, 0]),
        prim(new THREE.BoxGeometry(0.044, 0.006, 0.006).translate(0, -0.021, 0), BRASS, [0.8, 0, 0]),
        prim(new THREE.BoxGeometry(0.006, 0.048, 0.006).translate(-0.02, 0, 0), BRASS, [0.8, 0, 0]),
        prim(new THREE.BoxGeometry(0.006, 0.048, 0.006).translate(0.02, 0, 0), BRASS, [0.8, 0, 0]),
        prim(new THREE.BoxGeometry(0.03, 0.004, 0.005).translate(-0.004, 0, 0.004), BRASS, [0.8, 0, 0]),
      ],
      T(x, y, z),
      RY(0.06),
    ),
    'Hips',
  );
  const tail = [at(0.34, 0.985, 0.027), at(0.42, 0.95, 0.03), at(0.45, 0.9, 0.034), at(0.46, 0.86, 0.036)].map(p => V(...p));
  A.add(tube(tail, 0.0125, 0.011, { seg: 7, sides: 4, tint: dim(HIDE, 0.85), k: SOFT }), skirtBones);
}
// 褲子：膝上寬鬆，膝下用布條一圈一圈纏到靴口
function legs(A) {
  const R = [
      [0.86, 0.066],
      [0.8, 0.074],
      [0.72, 0.079],
      [0.58, 0.08],
      [0.49, 0.082],
      [0.44, 0.078],
      [0.41, 0.063],
    ],
    at = y => {
      let i = 0;
      while (i < R.length - 2 && y < R[i + 1][0]) i++;
      return mix(R[i][1], R[i + 1][1], clamp((R[i][0] - y) / (R[i][0] - R[i + 1][0])));
    };
  for (const [n, s] of SIDES) {
    const q = s * 0.09,
      B = bend(n + 'UpLeg', n + 'Leg', 0.43, 0.52);
    A.add(
      grid(
        16,
        16,
        (u, v) => {
          const a = u * PI * 2,
            y = mix(0.86, 0.41, v),
            r = at(y) + 0.004 * sin(a * 6 + s) * step(0.6, 0.43, y) + 0.003 * sin(y * 70 + a * 2) * bell(y, 0.48, 0.08);
          return [q * mix(0.9, 1, step(0.86, 0.7, y)) + sin(a) * r, y, 0.002 + cos(a) * r * 1.05];
        },
        {
          wrap: true, k: SOFT, out: [q, null, 0],
          tint: (u, v) => dim(BREECH, 0.86 + 0.2 * sin(u * 38) * step(0.6, 1, v) + 0.1 * sin(v * 40)),
        },
      ),
      B,
    );
    // 纏腿：斜斜的一層壓一層
    const saw = (u, v) => {
      const t = v * 6.5 + u;
      return t - Math.floor(t);
    };
    A.add(
      grid(
        18,
        30,
        (u, v) => {
          const a = u * PI * 2,
            y = mix(0.435, 0.235, v),
            r = mix(0.0605, 0.0535, v) + 0.0045 * saw(u, v);
          return [q + sin(a) * r, y, -0.001 + cos(a) * r * 1.08];
        },
        {
          wrap: true, exact: true, k: SOFT, out: [q, null, 0],
          tint: (u, v) => dim(lin('#4a4238'), mix(0.45, 1.05, step(0, 0.35, saw(u, v)))),
        },
      ),
      n + 'Leg',
    );
    // 鞋帶
    for (let i = 0; i < 4; i++)
      for (const e of [-1, 1])
        A.add(
          tube(
            [
              V(q - e * 0.013, 0.225 - i * 0.03, 0.05 + i * 0.004),
              V(q, 0.217 - i * 0.03, 0.058 + i * 0.004),
              V(q + e * 0.013, 0.209 - i * 0.03, 0.052 + i * 0.004),
            ],
            0.0016,
            0.0016,
            { seg: 3, sides: 3, tint: lin('#8a7a63'), k: SOFT },
          ),
          n + 'Leg',
        );
  }
}
// 綁帶短靴：靴筒、鞋面、鞋底、鞋跟
function shoes(A) {
  const tone = lin('#43352b');
  for (const [n, s] of SIDES) {
    const q = s * 0.09,
      foot = n + 'Foot';
    A.add(
      grid(
        16,
        8,
        (u, v) => {
          const a = u * PI * 2,
            y = mix(0.266, 0.068, v),
            r = mix(0.0565, 0.0475, smooth(v * 1.2)) + 0.002 * sin(y * 95 + a * 2) * step(0.17, 0.09, y);
          return [q + sin(a) * r, y, -0.004 + cos(a) * r * 1.12];
        },
        {
          wrap: true, k: [0.06, 0, 0], out: [q, null, 0],
          tint: (u, v) => dim(tone, 0.9 + 0.16 * sin(v * 30) + 0.25 * step(0.06, 0, v)),
        },
      ),
      bend(n + 'Leg', foot, 0.07, 0.13),
    );
    const last = (v, k = 1) =>
      0.047 * k * pow(max(0, sin(PI * clamp(v * 0.93 + 0.055))), 0.42) * (v > 0.62 ? 1 - 0.14 * ((v - 0.62) / 0.38) ** 2 : 0.94);
    A.add(
      grid(
        18,
        16,
        (u, v) => {
          const e = u * PI * 2,
            z = -0.066 + 0.252 * v,
            w = v <= 0 || v >= 1 ? 0.0015 : last(v),
            h =
              mix(0.112, 0.05, pow(v, 0.65)) *
              (v <= 0 ? 0.55 : v >= 1 ? 0.45 : mix(0.78, 1, step(0, 0.12, v)) * mix(0.62, 1, step(1, 0.86, v)));
          return [q + cos(e) * w, max(0.016, 0.016 + (h - 0.016) * (0.5 + 0.5 * sin(e))), z];
        },
        {
          wrap: true, k: [0.06, 0, 0], out: [q, 0.05, 0.05],
          tint: (u, v) => dim(tone, 0.78 + 0.26 * v + 0.12 * step(0.9, 1, v)),
        },
      ),
      foot,
    );
    A.add(
      grid(
        18,
        10,
        (u, v) => {
          const e = u * PI * 2,
            z = -0.069 + 0.259 * v,
            w = v <= 0 || v >= 1 ? 0.0015 : last(v, 1.07);
          return [q + cos(e) * w, sin(e) > 0.02 ? 0.02 : v < 0.3 ? 0 : 0.004, z];
        },
        { wrap: true, k: SOFT, out: [q, 0.01, 0.05], tint: lin('#1b1613') },
      ),
      foot,
    );
  }
}
// 手：手掌、四指、拇指。thick 是手套的厚度，bent 是手指彎多少
function hand(A, n, s, tone, { thick = 1, bent = 0.3, knit = false } = {}) {
  const x = s * 0.178,
    b = n + 'Hand',
    skin = knit
      ? v => dim(tone, 0.7 + 0.34 * abs(sin(v * 34)))
      : v => blend(tone, dim(lin('#d99a92'), 1), 0.16 * step(0.6, 1, v));
  A.add(
    put(
      knit
        ? grid(
            28,
            22,
            (u, v) => {
              const a = u * PI * 2,
                e = v * PI,
                r = 0.0345 * thick * (1 + 0.02 * abs(sin(v * 66)) + 0.012 * (Math.round(u * 28) % 2));
              return [sin(a) * sin(e) * r, cos(e) * r, cos(a) * sin(e) * r];
            },
            {
              wrap: true, exact: true, k: SOFT, out: [0, 0, 0],
              tint: (u, v) => dim(tone, (0.72 + 0.32 * abs(sin(v * 33))) * (Math.round(u * 28) % 2 ? 1.06 : 0.9)),
            },
          )
        : prim(new THREE.SphereGeometry(0.0345 * thick, 14, 10), tone, SOFT),
      T(x - s * 0.002, 0.85, -0.004),
      SC(0.56, 1.22, 1.04),
    ),
    b,
  );
  A.add(
    tube([V(x, 0.905, -0.005), V(x, 0.872, -0.004)], 0.0235 * thick, 0.026 * thick, {
      seg: 2, sides: 10,
      tint: knit ? dim(tone, 0.94) : tone,
      k: SOFT,
    }),
    b,
  );
  for (let i = 0; i < 4; i++) {
    const z = 0.0255 - i * 0.0172,
      L = [0.066, 0.074, 0.07, 0.056][i],
      r = [0.0084, 0.0088, 0.0086, 0.0076][i] * thick;
    A.add(
      tube(
        [
          V(x, 0.826, z * 0.96),
          V(x - s * 0.004 * bent, 0.814 - L * 0.36, z),
          V(x - s * 0.02 * bent, 0.814 - L * 0.7, z * 0.98),
          V(x - s * 0.05 * bent, 0.814 - L * 0.98, z * 0.95),
        ],
        r * 1.04,
        r * 0.8,
        { seg: 8, sides: 7, tint: skin, k: SOFT },
      ),
      b,
    );
    A.add(
      put(
        prim(new THREE.SphereGeometry(r * 0.82, 7, 6), knit ? dim(tone, 0.9) : skin(1), SOFT),
        T(x - s * 0.05 * bent, 0.814 - L * 0.98, z * 0.95),
      ),
      b,
    );
  }
  A.add(
    tube(
      [
        V(x - s * 0.004, 0.868, 0.022),
        V(x - s * 0.01, 0.846, 0.042),
        V(x - s * 0.013, 0.82, 0.049),
        V(x - s * 0.017, 0.801, 0.047),
      ],
      0.0112 * thick,
      0.0082 * thick,
      { seg: 8, sides: 7, tint: skin, k: SOFT },
    ),
    b,
  );
  A.add(
    put(
      prim(new THREE.SphereGeometry(0.0084 * thick, 7, 6), knit ? dim(tone, 0.95) : skin(1), SOFT),
      T(x - s * 0.017, 0.801, 0.047),
    ),
    b,
  );
}
// 舊羊毛手套：比手大一點，反折的羅紋袖口，指尖磨薄
function glove(A) {
  hand(A, 'Left', 1, WOOL, { thick: 1.24, bent: 0.24, knit: true });
  const x = 0.178;
  A.add(
    grid(
      40,
      8,
      (u, v) => {
        const a = u * PI * 2,
          r = 0.047 + 0.0035 * sin(v * PI) - 0.008 * step(0.72, 1, v) + (Math.round(u * 40) % 2 ? 0.0024 : 0);
        return [x + sin(a) * r, mix(0.952, 0.878, v), -0.005 + cos(a) * r * 1.02];
      },
      {
        wrap: true, exact: true, k: SOFT, out: [x, null, -0.005],
        tint: (u, v) => dim(WOOL, (Math.round(u * 40) % 2 ? 1.06 : 0.66) * mix(1, 0.9, v)),
      },
    ),
    'LeftForeArm',
  );
  for (const [y, z, tone, n] of [
    [0.858, 0.012, '#a8967a', 4],
    [0.838, -0.02, '#8f9aa0', 3],
  ])
    for (let i = 0; i < n; i++)
      for (const e of [0, 1]) {
        const o = (i - (n - 1) / 2) * 0.0052,
          k = (n * 0.0052) / 2,
          at = (a, b) => {
            const X = 0.0262 * Math.sqrt(max(0, 1 - ((a - y + 0.008) / 0.052) ** 2 - (b / 0.044) ** 2)) + 0.0012;
            return V(x - 0.002 + X, a, b - 0.004);
          };
        A.add(
          tube(
            e ? [at(y - k, z + o), at(y, z + o), at(y + k, z + o)] : [at(y + o, z - k), at(y + o, z), at(y + o, z + k)],
            0.0011,
            0.0011,
            { seg: 4, sides: 3, tint: lin(tone), k: SOFT },
          ),
          'LeftHand',
        );
      }
  for (const [y, r] of [
    [0.953, 0.0475],
    [0.879, 0.0395],
  ])
    A.add(
      put(prim(new THREE.TorusGeometry(r, 0.0042, 6, 20), dim(WOOL, 0.95), SOFT), T(x, y, -0.005), RX(PI / 2)),
      'LeftForeArm',
    );
}

/* ---------- 頭髮 ---------- */
// 到下巴的短髮：左側分線，長瀏海往右斜過額頭，兩側塞到耳後又散出來幾絲，髮尾往內收、有幾束外翹
function bob(H, K) {
  const add = (list, o = {}, w = 'Head') => {
    for (const [from, to, end, wide, lift, flick = 0, tone = 0] of list)
      H.add(K.lock({ from, to, end, w: wide, lift, flick, tone, thick: 0.3, ...o }), w);
  };
  // 從分線斜斜掃過額頭的一束：a 是停在哪個方向、end 是多高。lock 自己的走法是先橫後直，掃不出這個弧度
  const sweep = (a, end, w, lift, tone = 0, from = 0.17) =>
    H.add(
      K.lock({
        path: Array.from({ length: 8 }, (_, i) => {
          const t = i / 7;
          return onHead(mix(from, a, pow(t, 1.25)), mix(1.7135, end, pow(t, 1.45)), lift * step(0, 0.25, t) + 0.003 * t, 0.004);
        }),
        w,
        tone,
        thick: 0.3, nv: 15,
      }),
      'Head',
    );
  K.crown(H);
  // 髮際先鋪一圈寬的，瀏海之間才看不到頭皮
  add(
    [-1.12, -0.9, -0.68, -0.46, -0.24, -0.02, 0.2, 0.42, 0.64, 0.86, 1.08].map((a, i) => [
      a * 0.92,
      a * 1.12,
      1.63 - 0.034 * abs(a) ** 1.5 + 0.004 * sin(i * 3),
      0.0185,
      0.0026,
      0,
      0.2,
    ]),
    { start: 1.694 },
  );
  // 後面與兩側：三層，由內到外。髮尾多半往內收，有幾束往外翹
  for (const [n, lift, w, tone, off, end] of [
    [15, 0.003, 0.0185, 0.2, 0, 1.458],
    [17, 0.0078, 0.0165, 0.07, 0.5, 1.464],
    [15, 0.0122, 0.0135, 0, 0.25, 1.476],
  ])
    for (let i = 0; i < n; i++) {
      const t = (i + off) / (n - 1 + off),
        turn = mix(1.12, PI * 2 - 1.12, t),
        a = turn > PI ? turn - PI * 2 : turn,
        back = 1 - abs(t * 2 - 1),
        j = sin(i * 2.4 + n);
      H.add(
        K.lock({
          from: abs(a) > 2.1 ? a : a * 0.96,
          to: a + 0.06 * j, end: end - 0.014 * back + 0.009 * j,
          w,
          lift: lift + 0.0012 * j,
          flick: i % 4 === 1 ? 0.017 : -0.006,
          puff: 0.0145,
          tone,
          thick: 0.3, nv: 14,
        }),
        sway,
      );
    }
  // 鬢邊：從太陽穴往下，貼著臉頰到下巴
  add(
    [
      [0.94, 1.06, 1.482, 0.0145, 0.0075, -0.004, 0.08],
      [1.08, 1.22, 1.47, 0.0145, 0.0055, -0.004, 0.14],
      [-0.98, -1.08, 1.48, 0.0145, 0.0075, -0.004, 0.08],
      [-1.12, -1.24, 1.468, 0.0145, 0.0055, -0.004, 0.14],
      [0.86, 0.96, 1.515, 0.0085, 0.0118, 0.004],
      [-0.9, -0.98, 1.51, 0.0088, 0.0118, 0.004],
    ],
    { puff: 0.0125, nv: 14 },
    sway,
  );
  // 瀏海：分線在她的左邊。大的一片往右斜過額頭，左邊短的一片往外撥，中間露出一點額頭
  for (const q of [
    [-0.58, 1.634, 0.019, 0.0038, 0.18],
    [-0.8, 1.618, 0.0195, 0.004, 0.18],
    [-0.99, 1.59, 0.0195, 0.0042, 0.18],
    [0.82, 1.622, 0.0185, 0.0038, 0.18, 0.26],
    [-0.24, 1.612, 0.0165, 0.0062, 0.1],
    [-0.42, 1.601, 0.017, 0.0066, 0.08],
    [-0.6, 1.588, 0.017, 0.0068, 0.08],
    [-0.77, 1.571, 0.0165, 0.007, 0.07],
    [-0.92, 1.549, 0.0155, 0.0072, 0.06],
    [-1.04, 1.522, 0.0145, 0.0074, 0.05],
    [-0.98, 1.5, 0.0165, 0.0046, 0.16, 0.05],
    [1.0, 1.5, 0.0165, 0.0046, 0.16, 0.3],
    [0.42, 1.618, 0.015, 0.006, 0.12, 0.2],
    [0.62, 1.602, 0.016, 0.0064, 0.1, 0.22],
    [0.8, 1.581, 0.016, 0.0068, 0.08, 0.24],
    [0.94, 1.555, 0.0152, 0.007, 0.06, 0.26],
    [1.05, 1.525, 0.014, 0.0072, 0.05, 0.28],
    // 疊在上面的一層，窄一點、亮一點
    [-0.34, 1.598, 0.0108, 0.0106],
    [-0.54, 1.583, 0.0112, 0.011],
    [-0.72, 1.565, 0.011, 0.0112],
    [-0.9, 1.538, 0.0102, 0.0114],
    [0.56, 1.598, 0.0098, 0.0106, 0, 0.22],
    [0.86, 1.565, 0.0102, 0.011, 0, 0.25],
    // 兩眼之間垂下來的兩絲
    [-0.02, 1.578, 0.0048, 0.0132],
    [-0.14, 1.57, 0.0044, 0.0136],
  ])
    sweep(...q);
  // 散出來的細絲
  add(
    [
      [1.32, 1.44, 1.5, 0.0034, 0.0145, 0.026],
      [-1.36, -1.46, 1.492, 0.0034, 0.0145, 0.024],
      [2.2, 2.3, 1.474, 0.0034, 0.0145, 0.02],
      [-2.3, -2.4, 1.478, 0.0034, 0.0145, 0.022],
    ],
    { puff: 0.014 },
    sway,
  );
}

/* ---------- 木劍 ---------- */
// 握把中央在原點，劍身往 +y。練習用：厚、鈍、邊上有磕痕
function woodenSword(S) {
  const grain = v => dim(WOOD, 0.84 + 0.12 * sin(v * 23) + 0.08 * sin(v * 61));
  S.add(
    grid(
      10,
      18,
      (u, v) => {
        const a = u * PI * 2,
          y = mix(0.062, 0.76, v),
          w = 0.0225 * (1 - 0.16 * v) * (v > 0.92 ? pow(max(0, 1 - ((v - 0.92) / 0.08) ** 2), 0.5) : 1) + 0.0006,
          h = 0.0095 * (v > 0.96 ? 0.6 : 1);
        return [cos(a) * w * (1 - 0.03 * bell(v, 0.42, 0.02) - 0.04 * bell(v, 0.63, 0.015)), y, sin(a) * h];
      },
      { wrap: true, k: SOFT, out: [0, null, 0], tint: (u, v) => dim(grain(v), 0.8 + 0.3 * abs(cos(u * PI * 2))) },
    ),
  );
  S.add(put(prim(new THREE.BoxGeometry(0.15, 0.021, 0.024), dim(WOOD, 0.78), SOFT), T(0, 0.052, 0)));
  for (const s of [-1, 1]) S.add(put(prim(new THREE.SphereGeometry(0.0135, 8, 6), dim(WOOD, 0.7), SOFT), T(s * 0.075, 0.052, 0)));
  S.add(
    tube([V(0, 0.045, 0), V(0, 0, 0), V(0, -0.066, 0)], 0.0128, 0.0118, {
      seg: 14, sides: 8,
      tint: v => dim(HIDE, 0.7 + 0.35 * abs(sin(v * 30))),
      k: SOFT,
    }),
  );
  S.add(put(prim(new THREE.SphereGeometry(0.0168, 10, 8), dim(WOOD, 0.82), SOFT), T(0, -0.075, 0)));
}
// 握著劍的右手：四指繞過握把，拇指壓在前面
function fist(S) {
  const tone = HAND;
  S.add(put(prim(new THREE.SphereGeometry(0.031, 12, 9), tone, SOFT), T(-0.012, -0.002, -0.014), SC(0.8, 1.25, 0.8)));
  for (let i = 0; i < 4; i++) {
    const y = 0.028 - i * 0.0185;
    S.add(
      tube(
        [
          V(-0.018, y, -0.012),
          V(0.004, y - 0.001, -0.026),
          V(0.021, y - 0.002, -0.008),
          V(0.013, y - 0.002, 0.014),
          V(-0.004, y - 0.001, 0.018),
        ],
        0.0086,
        0.0072,
        { seg: 9, sides: 6, tint: tone, k: SOFT },
      ),
    );
  }
  S.add(
    tube([V(-0.026, 0.012, -0.004), V(-0.014, 0.024, 0.016), V(0.006, 0.026, 0.02)], 0.0098, 0.0078, {
      seg: 5, sides: 6, tint: tone, k: SOFT,
    }),
  );
}

/* ---------- 人 ---------- */
export const buildSquire = inSteps(function* ({ env, low = false } = {}) {
  const f = buildCaptain({ env, plain: true, short: true, hair: LOOK.tones[0], hairDark: LOOK.tones[1], skirt: 0.5 }),
    old = f.meshes,
    sk = old[0].skeleton,
    index = Object.fromEntries(sk.bones.map((b, i) => [b.name, i])),
    U = {
      uT: { value: 0 }, uLife: { value: 0 }, uFrost: { value: 0.08 }, uLift: { value: 0.1 }, uRim: { value: 0.34 },
      uFlat: { value: 0 }, uHue: { value: 0 }, uCool: { value: 0.25 },
    },
    cloth = material(env, U),
    // 不隨骨架彎的東西（木劍、握著的拳頭）另用一份：同一份材質輪流畫兩種，每一格都要重查一次著色器
    stiff = material(env, U),
    A = new Soup(),
    R = new Soup(),
    W = new Soup(),
    G = new Soup();
  yield;
  reseed(9318);
  fine = low ? 2 : 4;
  withDetail(low ? 0.7 : 1, () =>
    toned(STEEL, () => {
      gambeson(A);
      sleeves(A);
      tabard(A);
      shoulders(A);
      belt(A);
      legs(A);
      shoes(A);
      glove(A);
      hand(R, 'Right', -1, HAND, { bent: 0.34 });
      woodenSword(W);
      fist(G);
    }),
  );
  yield;
  const skinned = (g, name) => {
    const m = new THREE.SkinnedMesh(g.merge(index), cloth);
    m.name = name;
    m.bind(sk, old[0].bindMatrix);
    m.frustumCulled = false;
    f.root.add(m);
    return m;
  };
  const body = skinned(A, 'squire.body'),
    open = skinned(R, 'squire.hand');
  yield;
  const top = newHead(f, env, LOOK, { low, seed: 93, wide: 0.94 });
  yield;
  old.forEach(retire);
  f.meshes = [body, open];
  const g = f.sword.group,
    wood = W.merge(),
    held = new THREE.Mesh(wood, stiff),
    grip = new THREE.Mesh(G.merge(), stiff),
    worn = new THREE.Mesh(wood, stiff);
  g.traverse(o => {
    o.geometry?.dispose();
    o.material?.dispose?.();
  });
  g.clear();
  g.add(held, grip);
  // 平時掛在左腰，劍尖朝後下方
  worn.name = 'squire.sword';
  worn.position.set(0.158, 1.05 - 0.93, 0.094);
  worn.rotation.set(PI + 0.02, 0.75, -0.115);
  f.bones.Hips.add(worn);
  f.draw = on => {
    held.visible = grip.visible = on;
    worn.visible = open.visible = !on;
  };
  f.draw(false);
  f.root.scale.set(0.89, 0.945, 0.92); // 約 1.62 公尺；骨架是團長的，肩膀收窄一點
  f.bones.Head.scale.set(1.075, 1.02, 1.045);
  const update = f.update;
  f.update = (dt, o) => {
    U.uT.value += dt;
    update(dt, o);
  };
  f.parts = { body, top };
  return f;
});
// 站著等人：腳跟併在一起，兩手垂在身側
export const STAND = {
  hy: 0, lean: -0.01, nod: 0.02, twist: 0, lx: 0.226, ly: 0.8, lz: 0.022, le: -0.1, rx: -0.226, ry: 0.8, rz: 0.022, re: -0.1,
  dx: 0.06, dy: -0.12, dz: 1, lfx: 0.062, lfz: 0, rfx: -0.062, rfz: 0, lfa: 0.12, rfa: -0.12,
};
void [SC, RZ, cells];
