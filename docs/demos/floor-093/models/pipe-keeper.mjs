// 薇絲娜・早櫻：櫻並木道的園丁，也是暖管的看管人（floors/floor-093/npcs/npc-gardener.md）。
// 造型照形象圖：米色的頭巾、灰褐的短髮、橄欖灰的長大衣、磨舊的護膝與綁帶靴，手上一把剪枝的剪刀。
// 大衣的兩肩各有一道比較淺的布色，從前肩甲的皮帶就壓在那裡。T 形的閥門扳手掛在從前掛劍的位置（左腰）。
import * as THREE from 'three';
import {
  cells, SIDES, SOFT, T, RX, RY, RZ, SC, V, C, put, prim, tube, grid, plate, shell, trunkW, bend, blend, dim, lin, step, mix, rr,
} from './armour-kit.mjs';
import { drape, folds } from './knight-parts.mjs';
import { CHEST, belt, boots, cowl, trousers } from './folk.mjs';
import { dress, hemOf, leftWrist, mitts } from './person-kit.mjs';
import { SKULL, dome, onHead, strands } from './hair.mjs';

const { sin, cos, PI, abs, pow } = Math,
  bell = (x, at, w) => Math.exp(-(((x - at) / w) ** 2));
const COAT = lin('#4b4d43'),
  WORN = lin('#76786a'),
  LINING = lin('#24251f'),
  KNIT = lin('#38372f'),
  SCARF = lin('#a89c86'),
  LEATHER = lin('#4a3b30'),
  SKIN = lin('#d9b7a3'),
  hem = hemOf(0.99);
// 頭巾的下緣在哪個高度：額前壓在髮際，往後低
const BRIM = a => mix(1.657, 1.55, step(0.4, 2.1, abs(a)));
// 只做頭巾外面看得到的：額前、兩鬢、後頸。由布的下緣裡面長出來，沿著頭往下，頭頂不做
function peeking(H, K) {
  const grey = strands({ hair: '#a59c94', shade: '#5d5450', frost: 0.1 }),
    fall = (from, to, end, w, lift, { flick = 0.003, tone = 0, by = K, dip = 0, rise = 0 } = {}) =>
      H.add(
        by.lock({
          path: Array.from({ length: 6 }, (_, i) => {
            const t = i / 5,
              a = mix(from, to, t * t * (3 - 2 * t));
            return onHead(
              a,
              mix(BRIM(from) + 0.014, end, t),
              lift + 0.005 * sin(t * PI) + rise * step(0.05, 0.42, t) + flick * t ** 4 - dip * t * t,
              0.009,
            );
          }),
          w,
          nu: 5, nv: 9,
          tone,
        }),
        'Head',
      );
  // 底下先鋪一層暗的，髮束之間才不會露出皮膚
  for (const s of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const a = s * mix(0.92, 2.95, i / 8);
      fall(a, a + s * 0.03, mix(1.538, 1.5, i / 8), 0.0185, 0.0005, { tone: 0.5 });
    }
  // 額前：由左往右撥，長的那幾束垂到眼睛旁邊
  for (const [f, t, end, w, l] of [
    [-0.72, -0.84, 1.566, 0.0135, 0.005],
    [-0.5, -0.66, 1.578, 0.014, 0.0045],
    [-0.28, -0.5, 1.584, 0.0135, 0.005],
    [-0.1, -0.3, 1.59, 0.013, 0.0045],
    [0.08, -0.06, 1.588, 0.013, 0.0055],
    [0.24, 0.2, 1.579, 0.0135, 0.005],
    [0.42, 0.46, 1.584, 0.0135, 0.0045],
    [0.6, 0.7, 1.572, 0.014, 0.005],
    [0.78, 0.88, 1.562, 0.0135, 0.0055],
    [-0.02, 0.1, 1.571, 0.0085, 0.0085],
    [-0.4, -0.42, 1.566, 0.0085, 0.0085],
  ])
    fall(f, t, end + rr(-0.003, 0.003), w, l, { tone: rr(-0.1, 0.12) });
  // 兩鬢：蓋過耳朵，髮尾收在下顎旁邊；後頸剪短
  for (const s of [-1, 1])
    for (const [f, t, end, w, l] of [
      [0.94, 1.02, 1.532, 0.0155, 0.006],
      [1.1, 1.12, 1.52, 0.016, 0.007],
      [1.28, 1.24, 1.53, 0.0165, 0.007],
      [1.48, 1.42, 1.516, 0.017, 0.0065],
      [1.7, 1.66, 1.522, 0.017, 0.006],
      [1.94, 1.9, 1.508, 0.0165, 0.0055],
      [2.18, 2.16, 1.513, 0.016, 0.005],
      [2.42, 2.4, 1.5, 0.016, 0.0045],
      [2.66, 2.68, 1.505, 0.0155, 0.0045],
      [2.92, 2.9, 1.496, 0.0155, 0.004],
    ])
      fall(s * f, s * (t + rr(-0.04, 0.04)), end + rr(-0.006, 0.006), w, l, { tone: rr(-0.12, 0.18), flick: rr(-0.002, 0.005) });
  // 太陽穴旁邊幾絲灰的
  for (const [f, t, end, w] of [
    [0.88, 0.98, 1.54, 0.0062],
    [1.02, 1.08, 1.528, 0.0055],
    [-0.9, -0.98, 1.545, 0.006],
  ])
    fall(f, t, end, w, 0.0045, { by: grey, rise: 0.0068, flick: 0.003 });
}
export const LOOK = {
  hair: peeking, tones: ['#64534a', '#30272a'],
  face: {
    skin: '#dcbcaa', iris: ['#c9cbb9', '#949a86', '#666c5c', '#363a30'], brow: 'rgba(88,70,60,.85)', bold: 0.0008,
    lash: '#2f2523', lashes: 1, tired: 0.62, flush: 0.24, lid: [0.0046, 0.0082],
    lip: ['rgba(158,104,100,.55)', 'rgba(184,134,126,.42)'], frost: 0.1, vein: false, soot: 0.12, jaw: 1.02, chin: 1.04,
    eye: 0.93, calm: 0.003,
  },
};

/* ---------- 頭巾 ---------- */
// 一塊三角巾：前緣壓在髮際上，順著頭往後拉，在後頸打結。布是軟的：皺褶由結往前、往上散開，後腦有一個角撐出來
const KNOT = 1.553;
function kerchief(A) {
  const cloth0 = dome(BRIM, 0.0115, 0.0095),
    back = a => step(1.1, 2.8, abs(a)),
    // 皺褶：繞著結一道一道放射出去，離結越遠越淺
    pleat = (a, y) => {
      const d = PI - abs(a),
        h = (y - KNOT) * 13,
        far = Math.hypot(d, h);
      return sin(Math.atan2(h, d) * 15 + (a > 0 ? 0.9 : 0)) * step(0.1, 0.42, far) * Math.exp(-((far / 1.75) ** 2));
    },
    at = (a, v, out = 0) => {
      const y = cloth0(a, v).y;
      return cloth0(
        a,
        v,
        out +
          0.0052 * pleat(a, y) +
          0.0022 * sin(a * 4 + 1 + v * 2) * (1 - back(a)) * (1 - v) +
          0.02 * step(1.9, 3, abs(a)) * bell(v, 0.5, 0.24) +
          0.006 * back(a) * bell(v, 0.3, 0.3) -
          0.004 * bell(a, 0, 0.9) * bell(v, 0.62, 0.3),
      );
    };
  A.add(
    grid(cells(88, 44), cells(18, 11), (u, v) => at((u - 0.5) * PI * 2, v).toArray(), {
      wrap: true, exact: true, k: SOFT, out: [0, 1.58, SKULL.z],
      tint: (u, v) => {
        const a = (u - 0.5) * PI * 2;
        return dim(SCARF, (0.9 + 0.17 * pleat(a, cloth0(a, v).y)) * mix(0.86, 1.03, step(0, 0.26, v)));
      },
    }),
    'Head',
  );
  // 前緣往內摺的一道窄邊：薄薄的，不是一圈硬邊
  A.add(
    grid(cells(40, 24), 3, (u, v) => at(mix(-2.8, 2.8, u), mix(-0.025, 0.045, v), 0.0014 * sin(v * PI)).toArray(), {
      exact: true, k: SOFT, out: [0, 1.58, SKULL.z],
      tint: (u, v) => dim(SCARF, 0.74 + 0.24 * sin(v * PI)),
    }),
    'Head',
  );
  const k = onHead(PI, KNOT, 0.021, 0.0105);
  A.add(put(prim(new THREE.SphereGeometry(0.0155, 8, 6), dim(SCARF, 0.84), SOFT), T(k.x, k.y, k.z), SC(1.25, 0.9, 0.85)), 'Head');
  // 三角的尖角壓在結底下，兩條帶子往後、往兩旁翹出去，尾端散開
  const swing = (x, y) => {
    const q = step(1.56, 1.44, y);
    return [
      ['HairTip', q],
      ['Head', 1 - q],
    ];
  };
  A.add(
    cloth(
      (u, v) => [
        k.x + (u - 0.5) * 0.115 * (1 - v * 0.9),
        k.y + 0.012 - 0.11 * v,
        k.z + 0.004 - 0.022 * sin(v * 2.4) + 0.011 * cos(u * PI * 3),
      ],
      dim(SCARF, 0.88),
    ),
    swing,
  );
  for (const [s, L] of [
    [1, 0.13],
    [-1, 0.105],
  ])
    A.add(
      cloth(
        (u, v) => [
          k.x + s * (0.008 + 0.07 * v ** 0.85) + (u - 0.5) * 0.012,
          k.y + 0.004 - L * 0.62 * v ** 1.25 + (u - 0.5) * (0.018 + 0.05 * v),
          k.z - 0.012 - 0.052 * v + 0.006 * sin(u * PI * 2 + v * 4),
        ],
        dim(SCARF, 1),
      ),
      swing,
    );
}
const cloth = (f, tone) =>
  grid(5, 8, f, {
    exact: true, k: [0, 0, 0.03], out: [0, null, 0.2],
    tint: (u, v) => dim(tone, 0.78 + 0.3 * abs(sin(u * 5 + v * 3))),
  });

/* ---------- 大衣的袖子 ---------- */
// 落肩：接縫在上臂，肩線順著身體斜下來；往下越來越寬，袖口往外摺一道，露出裡面的毛衣
function coatSleeves(A) {
  const R = [
      [1.384, 0.03],
      [1.37, 0.046],
      [1.35, 0.055],
      [1.33, 0.0595],
      [1.3, 0.0615],
      [1.2, 0.0655],
      [1.1, 0.0675],
      [1, 0.0665],
      [0.9, 0.064],
    ],
    wide = y => {
      let i = 0;
      while (i < R.length - 2 && y < R[i + 1][0]) i++;
      return mix(R[i][1], R[i + 1][1], step(R[i][0], R[i + 1][0], y));
    };
  for (const [n, s] of SIDES) {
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
      at = (a, y, out = 0) => {
        const q =
          wide(y) +
          out +
          0.0052 * sin(y * 62 + a * 1.5 + s) * bell(y, 1.1, 0.085) + // 手肘擠出來的
          0.0036 * sin(a * 4 + s * 2 + y * 5) * step(1.34, 1.05, y) + // 垂下來的
          0.0025 * bell(y, 1.322, 0.012); // 落肩的接縫
        return [x - s * 0.012 * step(1.33, 1.384, y) + sin(a) * q, y, -0.005 + cos(a) * q * 1.06];
      };
    // 肩：一條由前胸翻過肩頭到背後的布，領口高、往外斜下去，蓋住袖子的上緣
    const LINE = [
        [0, 1.431, 0.06],
        [0.3, 1.418, 0.0675],
        [0.52, 1.404, 0.0715],
        [0.72, 1.384, 0.0715],
        [0.87, 1.354, 0.0685],
        [0.95, 1.322, 0.0645],
        [1, 1.284, 0.0565],
      ],
      line = (t, k) => {
        let i = 0;
        while (i < LINE.length - 2 && t > LINE[i + 1][0]) i++;
        return mix(LINE[i][k], LINE[i + 1][k], (t - LINE[i][0]) / (LINE[i + 1][0] - LINE[i][0]));
      };
    A.add(
      grid(
        cells(12, 7),
        cells(16, 10),
        (u, v) => {
          const a = mix(-1.8, 1.8, v),
            r = line(u, 2) * (1 - 0.12 * step(0.4, 0.5, abs(v - 0.5))) + 0.0016 * sin(u * 9 + v * 11);
          return [s * mix(0.058, 0.2385, u), line(u, 1) - (1 - cos(a)) * r * 1.05, -0.005 + sin(a) * r];
        },
        {
          exact: true, k: SOFT, out: [s * 0.13, 1.3, -0.005],
          tint: (u, v) => dim(COAT, (1.02 + 0.06 * bell(v, 0.5, 0.2)) * (1 - 0.2 * step(0.9, 1, u))),
        },
      ),
      X => {
        const q = step(0.1, 0.19, abs(X)) * 0.72;
        return [
          [arm, q],
          ['Chest', 1 - q],
        ];
      },
    );
    A.add(
      grid(cells(22, 12), cells(26, 14), (u, v) => at(u * PI * 2, mix(1.384, 0.9, v)), {
        wrap: true, exact: true, k: SOFT, out: [x, null, -0.005],
        tint: (u, v) => {
          const y = mix(1.384, 0.9, v);
          return dim(
            COAT,
            (0.96 + 0.09 * sin(u * PI * 8 + s * 2 + y * 5) * step(1.34, 1.05, y)) * (1 - 0.22 * bell(y, 1.312, 0.009)),
          );
        },
      }),
      w,
    );
    // 底下露出來的毛衣袖口
    A.add(
      grid(
        cells(18, 10),
        4,
        (u, v) => {
          const a = u * PI * 2,
            q = mix(0.0455, 0.0375, v) + 0.0012 * sin(u * PI * 32);
          return [x + sin(a) * q, mix(0.915, 0.872, v), -0.005 + cos(a) * q];
        },
        { wrap: true, exact: true, k: SOFT, out: [x, null, -0.005], tint: (u, v) => dim(KNIT, 0.8 + 0.4 * abs(sin(v * 9))) },
      ),
      w,
    );
    // 往外摺的袖口
    A.add(
      grid(
        cells(22, 12),
        5,
        (u, v) => at(u * PI * 2, mix(0.896, 0.962, v), [0.001, 0.0062, 0.0074, 0.0076, 0.0066, 0.001][Math.round(v * 5)]),
        {
          wrap: true, exact: true, k: SOFT, out: [x, null, -0.005],
          tint: (u, v) => dim(COAT, v > 0.75 ? 1.5 : 1.12 + 0.08 * sin(u * 19)),
        },
      ),
      w,
    );
  }
}

/* ---------- 大衣 ---------- */
// 腰以上合身，腰以下散開到小腿；正面敞著，看得到裡面的毛衣
const trunk = shell(CHEST, { n: 2.2 }),
  LOW = 0.3;
const coatAt = (a, y, off = 0) => {
  if (y >= 0.99) return trunk(a, y, 0.022 + off + 0.004 * sin(a * 5 + y * 26) * step(1.3, 1.05, y));
  const k = (0.99 - y) / (0.99 - LOW),
    f = folds(a / (PI * 2) + 0.5, 5, 0.3) - 0.5,
    r = 0.152 + 0.125 * pow(k, 0.85) + off + f * 0.06 * k;
  return [sin(a) * r * mix(1.02, 1.12, step(0, 0.3, k)), y, cos(a) * r * 0.9 - 0.004 - 0.02 * k];
};
function coat(A) {
  // 正面的開口：胸前窄、下面越來越開
  const gap = y => mix(0.16, 0.62, step(1.2, 0.5, y));
  drape(
    A,
    (u, t) => {
      const y = mix(1.418, LOW + 0.02 * sin(u * 23), t),
        g = gap(y);
      return coatAt(mix(g, PI * 2 - g, u), y);
    },
    (x, y, z) => (y > 0.99 ? trunkW(x, y) : hem(x, y, z)),
    {
      nu: 56, nv: 34, tone: COAT, lining: LINING, tear: 0.93, rag: 0.7,
      fold: (u, t) => mix(0.62, folds(u, 5, 0.3), step(0.35, 0.7, t)),
      deep: 0.4, soft: 0.03,
    },
  );
  // 兩肩那道淺色：從前肩甲的皮帶壓在這裡，布沒有曬到。由鎖骨外側越過肩線到背後，剛好在袖子的內側
  // 布面上，高 y、離中線 x 公尺的那一點在哪個方向：背後的從 PI 往回找
  const facing = (x, y, back) => {
    let [lo, hi] = [0, PI / 2];
    for (let i = 0; i < 14; i++) {
      const m = (lo + hi) / 2;
      if (coatAt(m, y)[0] < x) lo = m;
      else hi = m;
    }
    return back ? PI - lo : lo;
  };
  for (const s of [-1, 1])
    A.add(
      grid(
        3,
        cells(18, 12),
        (u, v) => {
          const k = abs(v * 2 - 1),
            x = 0.092 + (u - 0.5) * 0.03,
            y = 1.392 - 0.13 * k ** 1.5,
            p = coatAt(facing(x, y, v > 0.5), y, 0.006),
            over = step(0.32, 0, k); // 肩線上：不貼著側面走，直接跨過去
          return [s * mix(p[0], x, over), p[1] + 0.036 * over, mix(p[2], (0.5 - v) * 0.26 - 0.005, over)];
        },
        {
          exact: true, k: SOFT, out: [s * 0.09, 1.3, 0],
          tint: (u, v) => blend(WORN, COAT, 0.12 + 0.5 * abs(u - 0.5) + 0.1 * abs(sin(v * 23))),
        },
      ),
      'Chest',
    );
  // 翻領
  for (const s of [-1, 1])
    A.add(
      plate(
        6,
        9,
        (u, v) => {
          const a = s * mix(0.2, 0.2 + 0.34 * sin(PI * (0.18 + 0.72 * v)), u),
            p = trunk(a, mix(1.405, 1.2, v), 0.033 + 0.006 * u);
          return p;
        },
        { on: 'lb', out: [0, null, 0], tint: (u, v) => dim(COAT, 1.12 - 0.2 * v), rim: 0.0024, edge: dim(COAT, 1.35), k: SOFT },
      ),
      'Chest',
    );
}

// 腰帶繫在大衣外面：上緣收進腰裡，下緣貼著散開的衣襬
const girdle = (a, y, out = 0) => {
  const k = step(1.006, 0.962, y);
  return [sin(a) * (mix(0.1545, 0.1655, k) + out), y, cos(a) * (mix(0.1345, 0.1535, k) + out) - 0.004 * k];
};

/* ---------- 腿 ---------- */
// 皮的護膝，跪慣了，中間磨得發亮
const kneepads = A => {
  for (const [n, s] of SIDES) {
    A.add(
      plate(
        12,
        7,
        (u, v) => {
          const a = (u - 0.5) * 2.7,
            r = 0.074 + 0.012 * sin(PI * v);
          return [s * 0.09 + sin(a) * r, mix(0.555, 0.415, v), 0.004 + cos(a) * r * 1.1];
        },
        {
          on: 'tlab', out: [s * 0.09, null, 0],
          tint: (u, v) => blend(LEATHER, lin('#8a7460'), 0.6 * bell(u, 0.5, 0.2) * bell(v, 0.5, 0.3)),
          rim: 0.0036, k: [0.05, 0, 0],
        },
      ),
      n + 'Leg',
    );
    for (const y of [0.54, 0.43])
      A.add(
        put(
          prim(new THREE.TorusGeometry(0.07, 0.0058, 5, 16), dim(LEATHER, 0.8), SOFT),
          T(s * 0.09, y, 0),
          RX(PI / 2),
          SC(1, 1.08, 1),
        ),
        n + 'Leg',
      );
  }
};

/* ---------- 身上的東西 ---------- */
// T 形的閥門扳手：黑鋼，掛在左腰的皮帶環上，方形的套筒朝下
function wrench(A) {
  // 大衣往下散開，扳手跟著布面斜出去，才不會陷在裡面
  const M = [T(0.186, 0.955, 0.045), RY(1.2), RZ(0.1), RX(-0.24)],
    steel = dim(C.steel, 0.9);
  A.add(
    put(
      [
        put(prim(new THREE.TorusGeometry(0.016, 0.0036, 5, 12), C.edge), T(0, 0, 0)),
        put(prim(new THREE.CylinderGeometry(0.0085, 0.0085, 0.15, 7), steel), T(0, -0.05, 0.012), RZ(PI / 2)),
        put(prim(new THREE.SphereGeometry(0.0115, 7, 5), C.edge), T(0.077, -0.05, 0.012)),
        put(prim(new THREE.SphereGeometry(0.0115, 7, 5), C.edge), T(-0.077, -0.05, 0.012)),
        put(prim(new THREE.CylinderGeometry(0.0088, 0.0082, 0.23, 7), steel), T(0, -0.165, 0.012)),
        put(prim(new THREE.BoxGeometry(0.027, 0.036, 0.027), dim(C.steel, 1.15)), T(0, -0.292, 0.012), RY(PI / 4)),
      ],
      ...M,
    ),
    hem,
  );
}
// 剪枝的剪刀：握的地方在原點，刀口朝 +y
function shears(S) {
  for (const s of [-1, 1]) {
    S.add(
      tube([V(s * 0.03, -0.1, 0), V(s * 0.034, -0.05, 0), V(s * 0.018, 0.01, 0), V(0, 0.045, 0)], 0.0085, 0.0062, {
        seg: 10, sides: 6,
        tint: dim(LEATHER, 1.1),
        k: SOFT,
      }),
    );
    S.add(
      put(
        plate(3, 7, (u, v) => [(u * 0.02 - 0.004) * (1 - v * 0.86) + 0.012 * v * v, 0.04 + 0.1 * v, s * 0.0022], {
          on: 'ab', out: null,
          tint: (u, v) => blend(C.steel, C.blade, u),
          rim: 0.0012,
        }),
        SC(s, 1, 1),
        RZ(-0.16),
      ),
    );
  }
  S.add(put(prim(new THREE.CylinderGeometry(0.0068, 0.0068, 0.013, 8), C.edge), T(0, 0.044, 0), RX(PI / 2)));
}

/* ---------- 人 ---------- */
// f.feel：1 是手背朝前貼著東西，0 是平常的手
export function buildPipeKeeper({ env, low = false } = {}) {
  const f = dress({
    env,
    low,
    L: LOOK, name: 'vesna', seed: 44, eyes: [0.42], wide: 1, scale: [1, 0.985, 1], head: [1, 1, 1], detail: 0.66,
    look: { uFrost: 0.1, uCool: 0.22, uRim: 0.32 },
    wear(A) {
      // 裡面的厚毛衣
      A.add(
        grid(
          cells(30, 18),
          cells(16, 10),
          (u, v) => trunk((u - 0.5) * PI * 2, mix(1.41, 0.94, v), 0.01 + 0.0024 * sin(u * PI * 60)),
          { wrap: true, exact: true, k: SOFT, out: [0, null, 0], tint: (u, v) => dim(KNIT, 0.8 + 0.4 * abs(sin(v * 70))) },
        ),
        trunkW,
      );
      trousers(A, lin('#33332e'));
      boots(A, lin('#43352b'), { top: 0.34, cuff: true });
      kneepads(A);
      coat(A);
      coatSleeves(A);
      mitts(A, dim(SKIN, 0.97), SKIN);
      belt(A, { fat: 0.0015, pouch: true, hip: girdle });
      wrench(A);
      cowl(A, dim(KNIT, 1.1));
      kerchief(A);
    },
    held: S => shears(S),
  });
  const wrist = leftWrist(f),
    update = f.update;
  let k = 0;
  f.feel = 0;
  f.update = (dt, o) => {
    update(dt, o);
    k += (f.feel - k) * (1 - Math.exp(-6 * dt));
    if (k < 0.01) return;
    // 手背（+x）朝前、手指朝上，像在試門板燙不燙
    wrist(({ x, y, z }) => {
      x.set(0, 0.08, 1).normalize();
      y.set(0.34, -0.94, 0);
      y.addScaledVector(x, -x.dot(y)).normalize();
      z.crossVectors(x, y);
    }, k);
  };
  return f;
}
// 平常：左手的手背貼著管子，右手垂著剪刀
export const STAND = {
  hy: -0.01, lean: 0.03, nod: 0.12, twist: 0.02, rx: -0.29, ry: 0.82, rz: 0.1, dx: -0.06, dy: -0.95, dz: 0.3, lx: 0.27, ly: 0.8,
  lz: 0.05, lfx: 0.12, lfz: 0.03, rfx: -0.12, rfz: -0.03, lfa: 0.3, rfa: -0.3,
};
