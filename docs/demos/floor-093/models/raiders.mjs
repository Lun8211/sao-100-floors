// 攻略組的四種樣子：盾衛、斬擊、突刺、支援（floors/floor-093/boss.md §7 的編制）。沒有貼圖，每人兩千多面，同一種樣子一次畫完。
// 參考上游的攻略組模型（輕騎士、盾衛、斥候，一個 14～18 萬面、沒有骨架，不能直接用），公會的紋章與配色不用。
// 座標同 captain.mjs 的骨架：站直、雙手下垂，腳底 y = 0，臉朝 +z，它的左手邊是 +x。
// 比那副骨架多兩根骨頭：盾與兵器，握著的地方在原點；兵器的 +y 是劍尖那一頭，盾的 +z 朝外。
// 每個頂點：color 顏色、aK [金屬, 染色, 粗糙]（染色 1 小隊的布、2 頭髮、3 膚色）、aV 哪一種頭才有（0 都有）、aB [第一根骨頭, 第二根, 第一根佔幾成]。
import * as THREE from 'three';
import { geo, orient, put, prim, blend, dim, lin, step, T, RX, RY, RZ, SC, V } from './armour-kit.mjs';
const { sin, cos, PI, abs, pow, min, max, atan2 } = Math;

export const BONES = [
  'Hips', 'Spine', 'Chest', 'Neck', 'Head', 'HairTip', 'LeftArm', 'LeftForeArm', 'LeftHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot',
  'RightArm', 'RightForeArm', 'RightHand', 'RightUpLeg', 'RightLeg', 'RightFoot', 'SkirtF', 'SkirtB', 'Shield', 'Weapon',
];
const INDEX = Object.fromEntries(BONES.map((b, i) => [b, i]));

/* ---------- 顏色與質地 ---------- */
const STEEL = lin('#8d97a6'),
  EDGE = lin('#d3dae4'),
  BRASS = lin('#b39256'),
  LEATHER = lin('#5b4433'),
  BOOT = lin('#4a372b'),
  TROUSER = lin('#3b3d49'),
  WOOD = lin('#6d4f38'),
  WHITE = [1, 1, 1];
const METAL = [1, 0, 0.36],
  DULL = [1, 0, 0.52],
  CLOTH = [0, 1, 0.92],
  PLAIN = [0, 0, 0.85],
  HAIR = [0, 2, 0.55],
  SKIN = [0, 3, 0.6];
// 小隊的布：頂點只存明暗，顏色在畫的時候乘上去
const shade = k => [k, k, k];

/* ---------- 形狀 ---------- */
// 一圈一圈疊起來。每圈 [y, 半寬, 半深, 中心 x, 中心 z]。角度由正面（+z）開始，from～to 是繞多少（0～1 是一整圈）；n 越大越方
function loft(rows, nu, { tint = WHITE, k = PLAIN, n = 2.2, from = 0, to = 1, low = null } = {}) {
  const wrap = to - from >= 1,
    w = wrap ? nu : nu + 1,
    P = [],
    Q = [],
    K = [],
    I = [];
  rows.forEach(([y, rx, rz, cx = 0, cz = 0], j) => {
    for (let i = 0; i < w; i++) {
      const a = (from + ((to - from) * i) / nu) * PI * 2,
        s = sin(a),
        c = cos(a),
        q = pow(pow(abs(s), n) + pow(abs(c), n), -1 / n);
      P.push(cx + s * q * rx, low ? low(a, y, j) : y, cz + c * q * rz);
      Q.push(...(typeof tint === 'function' ? tint(j, a, y) : tint));
      K.push(...(typeof k === 'function' ? k(j, a) : k));
    }
  });
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * w + i,
        b = j * w + ((i + 1) % w);
      I.push(a, b, b + w, a, b + w, a + w);
    }
  const m = rows[rows.length >> 1];
  return orient(geo(P, Q, K, I), [m[3] || 0, null, m[4] || 0]);
}
// 一片曲面：f(u, v) 回傳位置
function sheet(nu, nv, f, { tint = WHITE, k = PLAIN, out = [0, null, 0] } = {}) {
  const P = [],
    Q = [],
    K = [],
    I = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      P.push(...f(i / nu, j / nv));
      Q.push(...(typeof tint === 'function' ? tint(i / nu, j / nv) : tint));
      K.push(...k);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i,
        b = a + 1,
        c = a + nu + 1;
      I.push(a, b, c + 1, a, c + 1, c);
    }
  return orient(geo(P, Q, K, I), out);
}
const box = (x, y, z, w, h, d, c, k = PLAIN) => prim(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, k);
// 由 a 到 b 的一根圓錐，尖端在 b
function spike(a, b, r, sides, c, k) {
  const d = V().subVectors(b, a),
    g = new THREE.ConeGeometry(r, d.length(), sides, 1, true).translate(0, d.length() / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate(a.x, a.y, a.z);
  return prim(g, c, k);
}
const rod = (y0, y1, r0, r1, sides, c, k) =>
  prim(new THREE.CylinderGeometry(r1, r0, y1 - y0, sides, 1, true).translate(0, (y0 + y1) / 2, 0), c, k);

/* ---------- 跟著哪兩根骨頭 ---------- */
// 下面那根 a、上面那根 b，y0～y1 之間漸漸換手
const span = (a, b, y0, y1) => (x, y) => {
  const k = step(y0, y1, y);
  return [
    [b, k],
    [a, 1 - k],
  ];
};
const trunk = (x, y) => (y < 1.07 ? span('Hips', 'Spine', 0.95, 1.06) : span('Spine', 'Chest', 1.1, 1.24))(x, y),
  leg = s => {
    const hip = span(s + 'UpLeg', 'Hips', 0.84, 0.93),
      knee = span(s + 'Leg', s + 'UpLeg', 0.42, 0.53),
      ankle = span(s + 'Foot', s + 'Leg', 0.06, 0.13);
    return (x, y) => (y > 0.7 ? hip : y > 0.25 ? knee : ankle)(x, y);
  },
  arm = s => {
    const shoulder = span(s + 'Arm', 'Chest', 1.36, 1.45),
      elbow = span(s + 'ForeArm', s + 'Arm', 1.07, 1.17),
      wrist = span(s + 'Hand', s + 'ForeArm', 0.85, 0.91);
    return (x, y) => (y > 1.25 ? shoulder : y > 0.98 ? elbow : wrist)(x, y);
  },
  // 及膝的下襬：前後跟著裙的骨頭，靠兩側的跟著腿
  skirt = (x, y, z) => {
    const w = 0.62 * step(0.96, 0.6, y) * step(0.01, 0.11, abs(x));
    return [
      [(x > 0 ? 'Left' : 'Right') + 'UpLeg', w],
      [z > 0 ? 'SkirtF' : 'SkirtB', 1 - w],
    ];
  },
  cape = (x, y) => {
    const k = step(1.28, 0.9, y);
    return [
      ['SkirtB', k],
      ['Chest', 1 - k],
    ];
  },
  mantle = (x, y) => {
    const k = 0.5 * step(0.12, 0.2, abs(x)) * step(1.42, 1.32, y);
    return [
      [(x > 0 ? 'Left' : 'Right') + 'Arm', k],
      ['Chest', 1 - k],
    ];
  };

/* ---------- 身體：四種都一樣的部分 ---------- */
const SIDES = [
  ['Left', 1],
  ['Right', -1],
];
class Body {
  constructor() {
    this.list = [];
  }
  // only：只有第幾種頭才有（0 都有）
  add(g, bone, only = 0) {
    for (const q of [g].flat(9)) this.list.push([q, bone, only]);
    return this;
  }
  merge() {
    const P = [],
      N = [],
      Q = [],
      K = [],
      W = [],
      B = [],
      I = [];
    let base = 0;
    for (const [g, bone, only] of this.list) {
      const { position: p, normal: n, color: c, aK: k } = g.attributes;
      for (let i = 0; i < p.count; i++) {
        const at = [p.getX(i), p.getY(i), p.getZ(i)],
          [a, b = a] = typeof bone === 'string' ? [[bone, 1]] : bone(...at);
        P.push(...at);
        N.push(n.getX(i), n.getY(i), n.getZ(i));
        Q.push(c.getX(i), c.getY(i), c.getZ(i));
        K.push(k.getX(i), k.getY(i), k.getZ(i));
        W.push(only);
        B.push(INDEX[a[0]], INDEX[b[0]], a[1]);
      }
      for (const i of g.index.array) I.push(base + i);
      base += p.count;
      g.dispose();
    }
    const g = new THREE.BufferGeometry(),
      f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(P, 3));
    g.setAttribute('normal', f(N, 3));
    g.setAttribute('color', f(Q, 3));
    g.setAttribute('aK', f(K, 3));
    g.setAttribute('aV', f(W, 1));
    g.setAttribute('aB', f(B, 3));
    g.setIndex(I);
    return g;
  }
}
const HEAD = [
  [1.468, 0.02, 0.026, 0, 0.034],
  [1.492, 0.046, 0.058, 0, 0.016],
  [1.53, 0.065, 0.081, 0, 0.004],
  [1.585, 0.075, 0.093],
  [1.64, 0.074, 0.092],
  [1.69, 0.052, 0.066],
  [1.712, 0.012, 0.014],
];
const headAt = y => {
  let i = 0;
  while (i < HEAD.length - 2 && y > HEAD[i + 1][0]) i++;
  const [a, b] = [HEAD[i], HEAD[i + 1]],
    t = min(1, max(0, (y - a[0]) / (b[0] - a[0])));
  return [1, 2, 4].map(k => (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * t);
};
// 罩在頭上的殼（頭髮、頭盔、兜帽）：比頭大 lift 公尺，front 是正面開口的下緣，back 是後面的下緣
function cap(lift, { front, side, back, top = 1.728, nu = 14, nv = 4, tint, k, jag = 0 }) {
  return sheet(
    nu,
    nv,
    (u, v) => {
      const a = u * PI * 2,
        c = cos(a),
        low = c > 0.42 ? front + jag * (i => (i % 2 ? 1 : -0.4))(Math.round(u * nu)) : side + (back - side) * step(0.3, -0.6, c),
        y = low + (top - low) * pow(v, 0.72),
        [rx, rz, cz] = headAt(min(y, 1.7)),
        r = v > 0.99 ? 0 : 1;
      return [sin(a) * (rx + lift) * r, y, cz * r + c * (rz + lift) * r];
    },
    { tint, k },
  );
}
function base(A, { boots = 'leather', sleeves = CLOTH, trousers = TROUSER } = {}) {
  A.add(
    loft(
      [
        [0.82, 0.14, 0.104],
        [0.93, 0.157, 0.114],
        [1, 0.133, 0.098],
        [1.1, 0.142, 0.104],
        [1.22, 0.167, 0.118],
        [1.33, 0.173, 0.114],
        [1.4, 0.128, 0.086],
        [1.452, 0.06, 0.06],
      ],
      12,
      { tint: j => shade([0.6, 0.7, 0.78, 0.86, 0.95, 1, 0.92, 0.7][j]), k: CLOTH },
    ),
    trunk,
  );
  A.add(
    loft(
      [
        [1.42, 0.054, 0.054],
        [1.5, 0.046, 0.05, 0, 0.004],
      ],
      7,
      { tint: shade(0.82), k: SKIN },
    ),
    'Neck',
  );
  A.add(loft(HEAD, 10, { tint: (j, a) => shade(j < 2 && abs(sin(a)) > 0.5 ? 0.86 : 1), k: SKIN, n: 2.05 }), 'Head');
  // 眼與眉：遠處只看得到兩道深色
  for (const s of [1, -1]) {
    A.add(put(prim(new THREE.CircleGeometry(0.0125, 6), lin('#2b2a33'), PLAIN), T(s * 0.029, 1.587, 0.0915), RY(s * 0.24), SC(0.8, 1.25, 1)), 'Head');
    A.add(put(prim(new THREE.PlaneGeometry(0.028, 0.006), lin('#3a2f2c'), PLAIN), T(s * 0.03, 1.612, 0.0925), RY(s * 0.24), RZ(s * -0.12)), 'Head');
  }
  for (const [n, s] of SIDES) {
    const x = s * 0.09,
      steel = boots === 'steel';
    A.add(
      loft(
        [
          [0.36, 0.055, 0.06, x, -0.004],
          [0.475, 0.057, 0.063, x, 0.002],
          [0.6, 0.066, 0.074, x, 0],
          [0.76, 0.08, 0.088, x, 0],
          [0.9, 0.084, 0.096, x * 0.94, 0],
        ],
        8,
        { tint: j => dim(trousers, [0.7, 0.85, 1, 1, 0.85][j]), k: PLAIN },
      ),
      leg(n),
    );
    A.add(
      loft(
        [
          [0.07, 0.047, 0.06, x, 0.004],
          [0.16, 0.046, 0.054, x, -0.002],
          [0.3, 0.06, 0.068, x, -0.008],
          [0.4, 0.066, 0.074, x, 0],
          [0.43, 0.072, 0.081, x, 0.002],
        ],
        8,
        { tint: j => (steel ? (j > 3 ? EDGE : STEEL) : j > 3 ? blend(BOOT, LEATHER, 0.7) : BOOT), k: steel ? METAL : PLAIN },
      ),
      leg(n),
    );
    // 腳：由腳跟到腳尖一圈一圈
    A.add(
      sheet(
        6,
        4,
        (u, v) => {
          const r = [
              [-0.066, 0.006, 0.02],
              [-0.044, 0.036, 0.086],
              [0.045, 0.044, 0.078],
              [0.11, 0.041, 0.046],
              [0.158, 0.012, 0.012],
            ][Math.round(v * 4)],
            a = PI * u;
          return [x + s * 0.004 + cos(a) * r[1], max(0.002, sin(a) * r[2]), r[0]];
        },
        { tint: steel ? dim(STEEL, 0.86) : dim(BOOT, 0.86), k: steel ? DULL : PLAIN, out: [x, 0, 0.03] },
      ),
      n + 'Foot',
    );
    const ax = s * 0.178;
    A.add(
      loft(
        [
          [0.892, 0.034, 0.037, ax, -0.004],
          [1.02, 0.045, 0.048, ax, -0.006],
          [1.12, 0.047, 0.05, ax, -0.006],
          [1.26, 0.055, 0.058, ax, -0.005],
          [1.37, 0.062, 0.066, ax * 0.98, -0.005],
          [1.425, 0.04, 0.046, ax * 0.86, -0.004],
        ],
        7,
        { tint: j => shade([0.72, 0.8, 0.86, 0.95, 1, 1][j]), k: sleeves },
      ),
      arm(n),
    );
    // 手套
    A.add(
      loft(
        [
          [0.768, 0.012, 0.018, ax, 0.002],
          [0.796, 0.028, 0.038, ax, 0.002],
          [0.84, 0.031, 0.043, ax, 0],
          [0.885, 0.031, 0.036, ax, -0.004],
          [0.925, 0.047, 0.05, ax, -0.004],
        ],
        6,
        { tint: j => dim(LEATHER, j > 3 ? 1.15 : 0.9), k: PLAIN },
      ),
      (px, y) => span(n + 'Hand', n + 'ForeArm', 0.87, 0.91)(px, y),
    );
  }
}

/* ---------- 甲與衣服 ---------- */
// 胸甲：中央一道稜，上下緣磨亮
function cuirass(A, { low = 1.03, tone = STEEL, trim = EDGE } = {}) {
  const rows = [
      [low, 0.147, 0.115],
      [low + 0.02, 0.153, 0.12],
      [1.13, 0.166, 0.13],
      [1.24, 0.19, 0.143, 0, 0.004],
      [1.33, 0.186, 0.131],
      [1.392, 0.142, 0.1],
      [1.408, 0.136, 0.095],
    ],
    g = loft(rows, 14, {
      tint: (j, a) => (j === 0 || j === 6 ? trim : abs(sin(a)) < 0.1 && cos(a) > 0 ? blend(tone, trim, 0.7) : dim(tone, 0.85 + 0.15 * cos(a))),
      k: METAL,
    }),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const q = abs(atan2(p.getX(i), p.getZ(i)));
    if (q < 0.4) p.setZ(i, p.getZ(i) + 0.016 * (1 - q / 0.4));
  }
  g.computeVertexNormals();
  A.add(g, trunk);
}
// 腰下的甲裙：三片相疊
const faulds = A =>
  A.add(
    loft(
      [
        [0.765, 0.214, 0.186],
        [0.78, 0.214, 0.184],
        [0.86, 0.19, 0.158],
        [0.862, 0.202, 0.17],
        [0.935, 0.172, 0.138],
        [0.937, 0.182, 0.15],
        [1.012, 0.145, 0.112],
      ],
      12,
      { tint: j => (j % 2 === 0 ? dim(STEEL, 0.8) : j === 1 ? STEEL : EDGE), k: METAL },
    ),
    skirt,
  );
// 及膝的下襬，正面開衩，下緣一道滾邊
const coat = (A, { hem = 0.54, trim = BRASS, wide = 1 } = {}) =>
  A.add(
    loft(
      [
        [hem, 0.232 * wide, 0.205 * wide],
        [hem + 0.024, 0.229 * wide, 0.202 * wide],
        [hem + 0.026, 0.229 * wide, 0.202 * wide],
        [0.76, 0.196, 0.164],
        [0.97, 0.146, 0.11],
      ],
      14,
      {
        from: 0.035,
        to: 0.965,
        tint: (j, a) => (j < 2 ? trim : shade((j > 3 ? 0.8 : 1) * (0.84 + 0.16 * cos(a * 7)))),
        k: j => (j < 2 ? PLAIN : CLOTH),
      },
    ),
    skirt,
  );
const belt = (A, y = 0.985) =>
  A.add(
    loft(
      [
        [y - 0.022, 0.15, 0.114],
        [y + 0.022, 0.146, 0.11],
      ],
      12,
      { tint: LEATHER, k: PLAIN },
    ),
    'Hips',
  ).add(box(0, y, 0.116, 0.042, 0.04, 0.012, BRASS, METAL), 'Hips');
const pouch = (A, a, y = 0.93, w = 0.07) =>
  A.add(put(box(0, 0, 0, w, 0.08, 0.045, dim(LEATHER, 1.15)), T(sin(a) * 0.178, y, cos(a) * 0.142), RY(a)), 'Hips');
// 肩甲：big 是盾衛的，多一片
function pauldron(A, big) {
  for (const [n, s] of SIDES) {
    const w = [
      [n + 'Arm', 0.6],
      ['Chest', 0.4],
    ];
    A.add(
      put(
        loft(
          [
            [-0.074, 0.083, 0.092],
            [-0.062, 0.09, 0.098],
            [-0.01, 0.091, 0.099],
            [0.03, 0.07, 0.079],
            [0.055, 0.03, 0.036],
            [0.06, 0.004, 0.004],
          ].map(([y, x, z]) => [y, x * (big ? 1.12 : 0.92), z * (big ? 1.1 : 0.94)]),
          9,
          { tint: j => (j === 0 ? EDGE : dim(STEEL, 0.9 + 0.05 * j)), k: METAL },
        ),
        T(s * (big ? 0.205 : 0.196), 1.372, -0.004),
        RZ(-s * 0.3),
      ),
      () => w,
    );
    if (big)
      A.add(
        loft(
          [
            [1.2, 0.076, 0.082, s * 0.19, -0.005],
            [1.214, 0.082, 0.088, s * 0.19, -0.005],
            [1.31, 0.08, 0.086, s * 0.192, -0.005],
          ],
          9,
          { tint: j => (j ? dim(STEEL, 0.88) : EDGE), k: METAL },
        ),
        n + 'Arm',
      );
  }
}
const vambrace = (A, metal) => {
  for (const [n, s] of SIDES)
    A.add(
      loft(
        [
          [0.918, 0.046, 0.049, s * 0.178, -0.005],
          [0.935, 0.043, 0.046, s * 0.178, -0.005],
          [1.05, 0.054, 0.057, s * 0.178, -0.006],
          [1.078, 0.06, 0.063, s * 0.178, -0.006],
        ],
        8,
        { tint: j => (metal ? (j % 3 ? STEEL : EDGE) : dim(LEATHER, j % 3 ? 1 : 1.35)), k: metal ? METAL : PLAIN },
      ),
      n + 'ForeArm',
    );
};
const knees = A => {
  for (const [n, s] of SIDES)
    A.add(
      put(
        loft(
          [
            [-0.066, 0.05, 0.046],
            [-0.03, 0.068, 0.07],
            [0.02, 0.07, 0.076],
            [0.075, 0.05, 0.05],
          ],
          6,
          { from: -0.3, to: 0.3, tint: j => (j % 3 ? STEEL : EDGE), k: METAL },
        ),
        T(s * 0.09, 0.485, 0.026),
      ),
      n + 'Leg',
    );
};
// 披風：上緣收在兩肩，下緣散開，直的皺褶
const cloak = (A, { low = 0.6, wide = 0.29, high = 1.425, one = false } = {}) =>
  A.add(
    sheet(
      one ? 4 : 7,
      6,
      (u, v) => {
        const s = one ? 0.2 + 0.8 * u : u * 2 - 1,
          x = s * (0.165 + (wide - 0.165) * pow(v, 0.7)),
          fold = 0.02 * v * cos(s * 9);
        // 上緣搭在肩上，往下先繞過背甲，再直直垂下
        const back = -0.085 - 0.085 * step(0, 0.16, v) - 0.045 * v;
        return [x, high - (high - low) * v - 0.05 * s * s * step(0.3, 0, v), back + (0.075 - 0.03 * v) * s * s + fold];
      },
      { tint: (u, v) => shade((0.8 + 0.2 * cos((u * 2 - 1) * 9)) * (v > 0.95 ? 0.7 : 1)), k: CLOTH, out: [0, null, 0.4] },
    ),
    cape,
  );

/* ---------- 頭 ---------- */
// 1 短髮、2 束起來的長髮
function hair(A, kinds = [1, 2]) {
  const tint = (u, v) => shade(0.72 + 0.4 * v);
  if (kinds.includes(1)) {
    A.add(cap(0.017, { front: 1.632, side: 1.555, back: 1.5, tint, k: HAIR, jag: 0.012 }), 'Head', 1);
    for (const [x, z, dx, dy, dz, r] of [
      [0.03, 0.09, 0.012, -0.055, 0.018, 0.02],
      [-0.005, 0.098, -0.014, -0.05, 0.016, 0.02],
      [-0.042, 0.086, -0.022, -0.058, 0.014, 0.019],
      [0.066, 0.052, 0.016, -0.07, 0.014, 0.02],
      [-0.072, 0.046, -0.014, -0.07, 0.012, 0.02],
    ])
      A.add(spike(V(x, 1.672, z), V(x + dx, 1.672 + dy, z + dz), r, 4, shade(0.95), HAIR), 'Head', 1);
    for (const [x, y, z, dx, dy, dz] of [
      [0, 1.715, -0.02, 0.02, 0.045, -0.05],
      [0.045, 1.69, -0.055, 0.045, 0.01, -0.06],
      [-0.05, 1.685, -0.05, -0.05, 0.015, -0.055],
      [0.03, 1.57, -0.1, 0.02, -0.06, -0.03],
      [-0.035, 1.565, -0.1, -0.025, -0.06, -0.025],
    ])
      A.add(spike(V(x, y, z), V(x + dx, y + dy, z + dz), 0.03, 4, shade(0.82), HAIR), 'Head', 1);
  }
  if (kinds.includes(2)) {
    A.add(cap(0.016, { front: 1.628, side: 1.53, back: 1.53, tint, k: HAIR, jag: 0.01 }), 'Head', 2);
    for (const s of [1, -1]) A.add(spike(V(s * 0.066, 1.66, 0.062), V(s * 0.08, 1.49, 0.066), 0.02, 4, shade(0.95), HAIR), 'Head', 2);
    A.add(
      loft(
        [
          [1.16, 0.01, 0.012, 0, -0.17],
          [1.27, 0.036, 0.03, 0, -0.19],
          [1.42, 0.046, 0.036, 0, -0.19],
          [1.55, 0.038, 0.032, 0, -0.165],
          [1.64, 0.022, 0.022, 0, -0.11],
        ],
        6,
        { tint: j => shade(0.7 + 0.07 * j), k: HAIR },
      ),
      span('HairTip', 'Head', 1.45, 1.6),
      2,
    );
  }
}
// 3 頭盔：臉露出來，後面與兩頰蓋住，頂上一道小隊顏色的盔纓
function helmet(A, plume = true) {
  A.add(
    cap(0.026, {
      front: 1.645, side: 1.5, back: 1.475, top: 1.742, nu: 14, nv: 4,
      tint: (u, v) => (v < 0.02 ? EDGE : dim(STEEL, 0.82 + 0.3 * v)),
      k: METAL,
    }),
    'Head',
    3,
  );
  if (!plume) return;
  A.add(
    sheet(
      5,
      1,
      (u, v) => {
        const a = -0.75 + 2.5 * u;
        return [0, 1.62 + cos(a) * (0.115 + 0.055 * v * sin(PI * (0.15 + 0.8 * u))), -sin(a) * (0.118 + 0.06 * v)];
      },
      { tint: (u, v) => shade(0.75 + 0.35 * v), k: CLOTH, out: [1, 1.6, 0] },
    ),
    'Head',
    3,
  );
}
function hood(A) {
  A.add(
    loft(
      [
        [1.43, 0.09, 0.088, 0, -0.004],
        [1.5, 0.092, 0.1, 0, -0.012],
        [1.59, 0.1, 0.116, 0, -0.016],
        [1.67, 0.092, 0.108, 0, -0.016],
        [1.735, 0.05, 0.066, 0, -0.022],
        [1.752, 0.004, 0.006, 0, -0.03],
      ],
      10,
      { from: 0.13, to: 0.87, tint: (j, a) => shade(cos(a) > 0.5 ? 1.12 : 0.92 - 0.03 * j), k: CLOTH, n: 2.05 },
    ),
    'Head',
  );
  A.add(cap(0.012, { front: 1.63, side: 1.6, back: 1.6, nu: 10, nv: 2, tint: shade(0.8), k: HAIR, jag: 0.012 }), 'Head');
  A.add(
    loft(
      [
        [1.2, 0.252, 0.172],
        [1.22, 0.25, 0.168],
        [1.32, 0.232, 0.145],
        [1.4, 0.15, 0.108],
        [1.45, 0.08, 0.08],
      ],
      14,
      { tint: (j, a) => shade((j ? 1 : 0.7) * (0.88 + 0.12 * cos(a * 5))), k: CLOTH },
    ),
    mantle,
  );
}

/* ---------- 手裡的東西 ---------- */
// 菱形斷面的刃
function edge(y0, y1, w, t, { tip = 0.12, tone = lin('#cfd8e4') } = {}) {
  const L = y1 - y0,
    P = [],
    rows = [0, 1 - tip, 1];
  for (const v of rows) {
    const q = v === 1 ? 0.02 : 1;
    P.push([w * q, y0 + L * v, 0], [0, y0 + L * v, t * q], [-w * q, y0 + L * v, 0], [0, y0 + L * v, -t * q]);
  }
  const pos = [],
    col = [],
    k = [],
    I = [];
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 4; i++) {
      const a = j * 4 + i,
        b = j * 4 + ((i + 1) % 4),
        n = pos.length / 3;
      for (const q of [a, b, b + 4, a + 4]) {
        pos.push(...P[q]);
        col.push(...(q % 2 ? dim(tone, 0.7) : tone));
        k.push(1, 0, 0.24);
      }
      I.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  return orient(geo(pos, col, k, I), [0, null, 0]);
}
function sword(A, { long = 0.84, wide = 0.026 } = {}) {
  A.add(edge(0.075, long, wide, 0.008), 'Weapon')
    .add(box(0, 0.066, 0, 0.17, 0.02, 0.026, BRASS, METAL), 'Weapon')
    .add(rod(-0.11, 0.06, 0.012, 0.014, 5, dim(LEATHER, 0.8), PLAIN), 'Weapon')
    .add(prim(new THREE.OctahedronGeometry(0.021).translate(0, -0.125, 0), BRASS, METAL), 'Weapon');
}
function spear(A) {
  A.add(rod(-0.92, 1.02, 0.0155, 0.0135, 6, WOOD, PLAIN), 'Weapon')
    .add(rod(0.98, 1.08, 0.022, 0.016, 6, BRASS, METAL), 'Weapon')
    .add(edge(1.07, 1.4, 0.036, 0.01, { tip: 0.72 }), 'Weapon')
    .add(rod(-0.99, -0.91, 0.004, 0.018, 6, STEEL, METAL), 'Weapon');
  // 槍纓：小隊的顏色，遠處認得出是哪一組
  for (const s of [1, -1])
    A.add(
      sheet(1, 2, (u, v) => [s * (0.016 + 0.05 * v + 0.012 * u), 1 - 0.2 * v, (u - 0.5) * 0.07 * (1 - v * 0.4)], { tint: shade(1), k: CLOTH }),
      'Weapon',
    );
}
// 盾：上緣平、下緣收尖，兩側往後彎。鋼的底、小隊顏色的面、一道直的亮條
function shield(A) {
  const face =
    (g, z) =>
    (u, v) => {
      const s = u * 2 - 1,
        w = 0.275 * (1 - pow(max(0, (v - 0.42) / 0.58), 2) * 0.96) * g,
        x = s * w;
      return [x, 0.4 - 0.94 * (0.5 + (v - 0.5) * g) + 0.02 * cos(s * 1.4), z - 1.15 * x * x];
    };
  A.add(sheet(6, 7, face(1, 0.03), { tint: (u, v) => (abs(u * 2 - 1) > 0.9 || v < 0.05 ? EDGE : STEEL), k: METAL, out: [0, null, -1] }), 'Shield')
    .add(sheet(6, 6, face(0.86, 0.044), { tint: (u, v) => shade(0.72 + 0.28 * sin(PI * v)), k: CLOTH, out: [0, null, -1] }), 'Shield')
    .add(sheet(1, 5, (u, v) => [(u - 0.5) * 0.045, 0.33 - 0.7 * v, 0.054], { tint: EDGE, k: METAL, out: [0, null, -1] }), 'Shield')
    .add(
      put(
        loft(
          [
            [0, 0.07, 0.07],
            [0.018, 0.062, 0.062],
            [0.045, 0.03, 0.03],
            [0.052, 0.003, 0.003],
          ],
          8,
          { tint: j => (j ? STEEL : EDGE), k: METAL },
        ),
        T(0, 0.02, 0.05),
        RX(PI / 2),
      ),
      'Shield',
    );
}

/* ---------- 四種樣子 ---------- */
const BUILD = {
  // 盾衛：整套板甲、及膝下襬、長披風、大盾
  shield(A) {
    base(A, { boots: 'steel' });
    coat(A, { hem: 0.56, trim: EDGE, wide: 0.94 });
    cuirass(A);
    faulds(A);
    belt(A);
    pauldron(A, true);
    vambrace(A, true);
    knees(A);
    cloak(A, { low: 0.5, wide: 0.31 });
    helmet(A);
    hair(A, [1]);
    sword(A, { long: 0.8, wide: 0.03 });
    shield(A);
  },
  // 斬擊：胸甲、小肩甲、皮靴、長劍、披風
  slash(A) {
    base(A);
    coat(A, { hem: 0.6 });
    cuirass(A, { low: 1.07 });
    belt(A);
    pouch(A, 1.9);
    pauldron(A, false);
    vambrace(A, true);
    cloak(A, { low: 0.64, wide: 0.28 });
    hair(A);
    sword(A, { long: 0.98, wide: 0.028 });
  },
  // 突刺：輕甲、單邊短披肩、長槍
  thrust(A) {
    base(A);
    coat(A, { hem: 0.7, wide: 0.94, trim: EDGE });
    cuirass(A, { low: 1.12, tone: dim(STEEL, 0.8) });
    belt(A);
    pauldron(A, false);
    vambrace(A, false);
    knees(A);
    cloak(A, { low: 0.92, wide: 0.27, one: true });
    helmet(A, false);
    hair(A);
    spear(A);
  },
  // 支援：兜帽、披肩、皮甲、藥水袋、短劍
  aid(A) {
    base(A, { trousers: lin('#4a4335') });
    coat(A, { hem: 0.72, wide: 0.92, trim: dim(LEATHER, 1.2) });
    belt(A);
    for (const a of [1.3, 2.2, -1.4, -2.3]) pouch(A, a, 0.93, 0.066);
    vambrace(A, false);
    hood(A);
    sword(A, { long: 0.56, wide: 0.024 });
  },
};
export const KINDS = Object.keys(BUILD);
// 每一種有哪幾種頭（aV）：同一組的人輪流用
export const HEADS = { shield: [3, 3, 1], slash: [1, 2, 1], thrust: [2, 3, 1], aid: [1] };
export function buildRaider(kind) {
  const A = new Body();
  BUILD[kind](A);
  return A.merge();
}
