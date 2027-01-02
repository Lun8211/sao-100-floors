// 人的臉與脖子：形狀照團長的分鏡量出來，畫面用畫布畫，再貼到臉上。團長、守軍、學徒、沉睡者共用這一份，長相寫在 LOOK。
// 頭部座標：y 從下巴量起（公尺），x 是這個人的左手邊，z 是正前方。整顆頭掛在 Head 骨頭上，位置和正式 Demo 的頭相同。
import * as THREE from 'three';
import { retire } from '../core/retire.mjs';
import { SOFT, grid, blend, dim, lin, step, mix, clamp, rnd, neckW } from './armour-kit.mjs';

const { sin, cos, PI, pow, abs, exp, max, min, sign, hypot } = Math;

/* ---------- 臉的形狀 ---------- */
// [高, 半寬, 往前, 往後]。比例量自分鏡的正面（4-07、4-13）：眼到下巴 10.2 公分，鼻尖在 6.7、嘴在 4 公分。
// 臉頰到嘴角都是飽滿的，過了嘴才圓圓地收進下巴
const PROFILE = [
  [0, 0.006, 0.061, -0.004],
  [0.0022, 0.0128, 0.0702, -0.011],
  [0.006, 0.0192, 0.0762, -0.02],
  [0.011, 0.0256, 0.0798, -0.029],
  [0.017, 0.032, 0.0816, -0.038],
  [0.024, 0.0386, 0.0826, -0.046],
  [0.032, 0.0452, 0.0834, -0.053],
  [0.041, 0.0516, 0.0842, -0.06],
  [0.052, 0.0572, 0.0848, -0.067],
  [0.066, 0.0622, 0.0852, -0.075],
  [0.084, 0.0655, 0.0852, -0.084],
  [0.104, 0.0677, 0.0846, -0.092],
  [0.128, 0.0704, 0.087, -0.098],
  [0.15, 0.072, 0.0878, -0.0995],
  [0.17, 0.0704, 0.085, -0.096],
  [0.192, 0.0628, 0.0735, -0.086],
  [0.212, 0.045, 0.052, -0.064],
  [0.226, 0.022, 0.026, -0.032],
  [0.232, 0.004, 0.006, -0.01],
];
const TOP = PROFILE.at(-1)[0];
// jaw、chin：下顎與下巴的寬度，男性比 1 大一些
function ringAt(y, { jaw = 1, chin = 1 } = {}) {
  // 沿著高度平滑內插，輪廓才不會有折角
  const n = PROFILE.length - 1;
  let i = 0;
  while (i < n - 1 && y > PROFILE[i + 1][0]) i++;
  const g = (k, c) => PROFILE[clamp(k, 0, n)][c],
    t = clamp((y - PROFILE[i][0]) / (PROFILE[i + 1][0] - PROFILE[i][0]));
  return [1, 2, 3]
    .map(c => {
      const [a, b, d, e] = [g(i - 1, c), g(i, c), g(i + 1, c), g(i + 2, c)];
      return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t);
    })
    .map((v, k) => (k ? v : v * mix(jaw, 1, step(0.03, 0.115, y)) * mix(chin, 1, step(0, 0.05, y))));
}
const bell = (x, at, w) => exp(-(((x - at) / w) ** 2));
// 五官的起伏：正面往前、往後推多少。rugged：粗獷的人眉骨、鼻樑、顴骨更突出，臉頰凹一點
function relief(x, y, rugged = 0) {
  const q = abs(x);
  let z = 0;
  z += 0.0038 * bell(x, 0, 0.0058) * step(0.064, 0.076, y) * step(0.119, 0.1, y); // 鼻樑
  z +=
    0.0098 * bell(x, 0, 0.0066) * (y > 0.0675 ? bell(y, 0.0675, 0.0125) : bell(y, 0.0675, 0.0042)) +
    0.002 * bell(q, 0.0058, 0.0032) * bell(y, 0.0648, 0.0032); // 鼻尖、鼻翼
  z += -0.0048 * bell(q, 0.0345, 0.0165) * bell(y, 0.1045, 0.0118) + 0.0026 * bell(q, 0.035, 0.0125) * bell(y, 0.101, 0.008); // 眼窩、眼球
  z += 0.0016 * bell(q, 0.031, 0.02) * bell(y, 0.1235, 0.0075) + 0.0012 * bell(q, 0.046, 0.014) * bell(y, 0.071, 0.014); // 眉骨、顴骨
  z +=
    0.0021 * bell(x, 0, 0.0115) * bell(y, 0.0432, 0.0028) +
    0.0026 * bell(x, 0, 0.0095) * bell(y, 0.0372, 0.0033) -
    0.0017 * bell(x, 0, 0.0135) * bell(y, 0.0404, 0.0011); // 上唇、下唇、唇縫
  z += -0.0013 * bell(x, 0, 0.012) * bell(y, 0.0295, 0.0045) + 0.0018 * bell(x, 0, 0.0125) * bell(y, 0.0135, 0.008); // 唇下的凹、下巴
  if (rugged)
    z +=
      rugged *
      (0.0034 * bell(q, 0.026, 0.02) * bell(y, 0.1225, 0.0062) +
        0.0026 * bell(x, 0, 0.0066) * step(0.066, 0.082, y) * step(0.122, 0.1, y) +
        0.0026 * bell(q, 0.049, 0.012) * bell(y, 0.079, 0.0095) -
        0.0024 * bell(q, 0.042, 0.011) * bell(y, 0.052, 0.012));
  return z;
}
// 臉的表面：a 是方向（0 正前方），y 由下巴量起。回傳 [x, z, 半寬, 往前]
function faceAt(L, a, y) {
  const [w, front, back] = ringAt(y, L),
    s = sin(a),
    c = cos(a),
    k = pow(pow(abs(s), 2.2) + pow(abs(c), 2.2), -1 / 2.2),
    x = s * k * w;
  return [x, c > 0 ? c * k * front + relief(x, y, L.rugged) * clamp(c * 2.2) : -c * k * back, w, front];
}
// 同一點在站直時的座標，再往外 lift 公尺。鬍子、耳朵要貼著臉長，用這個找位置
export const CHIN = 1.47;
export function onFace(L, a, y, lift = 0) {
  const [x, z, w, front] = faceAt({ ...LOOK, ...L }, a, y),
    [nx, nz] = [x / w ** 2, z / front ** 2],
    n = hypot(nx, nz) || 1;
  return [x + (nx / n) * lift, CHIN + y, z + (nz / n) * lift];
}
// 鬍子長在哪裡（0～1）：兩鬢往下接到下顎、下巴，繞過嘴，再到上唇。q 是離臉中線多遠
export function beardAt(q, y) {
  const line = 0.029 + 0.018 * step(0.0165, 0.027, q) + 0.013 * step(0.03, 0.05, q) + 0.05 * step(0.05, 0.063, q),
    lip = step(0.0238, 0.019, q) * step(0.0462, 0.0485, y) * step(0.0605, 0.0575, y + q * 0.1);
  return max(step(line + 0.004, line - 0.004, y), lip);
}

/* ---------- 臉的畫面 ---------- */
// 一個人的長相。預設值就是團長，其他人只寫不一樣的欄位
export const LOOK = {
  skin: '#e8dfdc', dusk: '112,84,98', socket: '118,84,100', tired: 0.4,
  flush: 0.22, // 膚色、髮際的陰影、眼窩、眼下的淡青、臉頰的紅
  iris: ['#c3c2cd', '#9a94a8', '#6b6479', '#3f394a'], lash: '#3a2834', lashes: 1,
  lid: [0.0042, 0.0102], // 虹膜由裡到外、睫毛、眼瞼半垂與睜開的高度
  brow: 'rgba(150,100,114,.74)', bold: 0,
  lip: ['rgba(178,118,126,.66)', 'rgba(206,150,154,.55)'], // bold：眉加粗多少（公尺）
  frost: 1, vein: true, stubble: 0, soot: 0, jaw: 1, chin: 1,
  eye: 1, // 眉上的霜、下顎的根痕、鬍渣、煤灰、下顎與下巴的寬度、眼睛大小
  burn: 0, // 左臉凍傷的紅
  calm: 0, // 眉頭抬高多少（公尺）：0 是團長那種往內壓的眉，抬高就不兇了
  rugged: 0, age: 0,
  beard: null, // 眉骨與顴骨多突出、皺紋多深、短鬍子的顏色 [亮, 暗]（'r,g,b'）
};
// open：-1 閉著、0 眼瞼半垂、1 完全睜開。scale 是畫布大小（手機用一半）
function paint(L, open, scale = 1) {
  const W = 1024 * scale,
    H = 1536 * scale,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d'),
    X = x => (x / 0.16 + 0.5) * W,
    Y = y => (1 - y / 0.236) * H,
    S = W / 0.16;
  g.fillStyle = L.skin;
  g.fillRect(0, 0, W, H);
  g.lineCap = g.lineJoin = 'round';
  const soft = (x, y, rx, ry, rgb, a) => {
    g.save();
    g.translate(X(x), Y(y));
    g.scale(rx * S, ry * S);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    q.addColorStop(0, `rgba(${rgb},${a})`);
    q.addColorStop(0.55, `rgba(${rgb},${a * 0.45})`);
    q.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = q;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  const curve = (p, close) => {
    g.beginPath();
    g.moveTo(X(p[0][0]), Y(p[0][1]));
    for (let i = 1; i < p.length; i += 3) g.bezierCurveTo(...p.slice(i, i + 3).flatMap(([x, y]) => [X(x), Y(y)]));
    if (close) g.closePath();
  };
  const line = (p, style, w) => {
      curve(p);
      g.strokeStyle = style;
      g.lineWidth = w * S;
      g.stroke();
    },
    fill = (p, style) => {
      curve(p, true);
      g.fillStyle = style;
      g.fill();
    };
  // 大塊的明暗：髮際與兩側較暗、顴骨下方一點陰影、鼻尖與臉頰因低溫微紅、下巴底下收暗
  soft(0, 0.205, 0.1, 0.06, L.dusk, 0.55);
  for (const s of [-1, 1]) {
    soft(s * 0.078, 0.085, 0.03, 0.08, '118,96,110', 0.5);
    soft(s * 0.055, 0.044, 0.02, 0.024, '150,120,132', 0.2);
    soft(s * 0.037, 0.069, 0.018, 0.012, '214,152,150', L.flush);
  }
  if (L.burn) {
    // 左臉被風吹傷：一片粗糙的紅
    soft(0.044, 0.066, 0.024, 0.019, '204,104,98', L.burn);
    soft(0.034, 0.073, 0.012, 0.009, '214,120,112', L.burn * 0.7);
  }
  soft(0, 0.0665, 0.0075, 0.0052, '208,140,138', 0.28);
  soft(0, -0.002, 0.06, 0.02, '112,90,104', 0.5);
  soft(0, 0.087, 0.0036, 0.016, '255,250,250', 0.3);
  soft(0, 0.0685, 0.003, 0.0028, '255,255,255', 0.4);
  for (const s of [-1, 1]) {
    soft(s * 0.0068, 0.083, 0.0042, 0.015, '152,120,130', 0.2);
    fill(
      [
        [s * 0.0026, 0.0638],
        [s * 0.0038, 0.0649],
        [s * 0.0056, 0.0647],
        [s * 0.0062, 0.0634],
        [s * 0.005, 0.0628],
        [s * 0.0034, 0.0628],
        [s * 0.0026, 0.0638],
      ],
      'rgba(112,72,80,.42)',
    );
  }
  for (const s of [-1, 1]) {
    const w = 0.0186 * L.eye,
      up = max(0, open),
      top = mix(L.lid[0], L.lid[1], up) * L.eye,
      low = mix(0.0056, 0.0066, up) * L.eye,
      ex = 0.0345,
      ey = 0.1012,
      P = (x, y) => [s * (ex + x), ey + y];
    soft(s * ex, ey + 0.005, 0.026, 0.015, L.socket, 0.38);
    soft(s * (ex + 0.001), ey - 0.0128, 0.018, 0.0062, '96,124,142', L.tired); // 眼窩、眼下的淡青陰影
    if (open < 0) {
      // 閉著：一道往下彎的睫毛
      fill(
        [
          P(-w, -0.0016),
          P(-w * 0.5, -0.0062),
          P(w * 0.4, -0.0066),
          P(w + 0.003, -0.001),
          P(w * 0.5, -0.0086),
          P(-w * 0.5, -0.0082),
          P(-w, -0.0016),
        ],
        L.lash,
      );
      line([P(-w * 0.8, 0.0026), P(-w * 0.3, 0.0062), P(w * 0.4, 0.0062), P(w, 0.0022)], 'rgba(110,80,92,.4)', 0.0008);
    } else {
      // 眼白與虹膜
      const eye = [
        P(-w, -0.0016),
        P(-w * 0.62, top * 0.72),
        P(-w * 0.1, top + 0.0008),
        P(w * 0.28, top),
        P(w * 0.72, top * 0.86),
        P(w * 0.92, 0.0022),
        P(w, 0.0008),
        P(w * 0.7, -low * 0.9),
        P(w * 0.05, -low * 1.08),
        P(-w, -0.0016),
      ];
      g.save();
      curve(eye, true);
      g.fillStyle = '#d6cfd3';
      g.fill();
      g.clip();
      const ix = X(s * (ex - 0.0004)),
        iy = Y(ey + 0.0008),
        r = 0.0088 * L.eye * S;
      let q = g.createRadialGradient(ix, iy + r * 0.45, r * 0.1, ix, iy, r);
      q.addColorStop(0, L.iris[0]);
      q.addColorStop(0.5, L.iris[1]);
      q.addColorStop(0.86, L.iris[2]);
      q.addColorStop(1, L.iris[3]);
      g.fillStyle = q;
      g.beginPath();
      g.ellipse(ix, iy, r * 0.94, r * 1.08, 0, 0, 7);
      g.fill();
      g.strokeStyle = 'rgba(58,52,68,.35)';
      g.lineWidth = r * 0.035;
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * PI * 2;
        g.beginPath();
        g.moveTo(ix + cos(a) * r * 0.42, iy + sin(a) * r * 0.48);
        g.lineTo(ix + cos(a) * r * 0.84, iy + sin(a) * r * 0.96);
        g.stroke();
      }
      g.fillStyle = '#2c2735';
      g.beginPath();
      g.ellipse(ix, iy, r * 0.35, r * 0.43, 0, 0, 7);
      g.fill();
      soft(s * ex, ey - 0.0036, 0.006, 0.0032, '150,196,190', 0.4);
      q = g.createLinearGradient(0, Y(ey + top + 0.001), 0, Y(ey + top - 0.0062));
      q.addColorStop(0, 'rgba(44,32,46,.8)');
      q.addColorStop(1, 'rgba(44,32,46,0)');
      g.fillStyle = q;
      g.fillRect(X(s * ex) - 0.024 * S, Y(ey + top + 0.003), 0.048 * S, 0.0095 * S);
      g.fillStyle = 'rgba(238,243,247,.78)';
      g.beginPath();
      g.arc(ix - r * 0.34, iy - r * 0.3, r * 0.13, 0, 7);
      g.fill();
      g.restore();
      // 上睫毛：內側細、外側粗，尾端平直地拉出去；下睫毛只有一條淡線
      fill(
        [
          P(-w - 0.0004, -0.0022),
          P(-w * 0.66, top * 0.72 + 0.0012),
          P(-w * 0.1, top + 0.0026),
          P(w * 0.3, top + 0.0026),
          P(w * 0.74, top * 0.9 + 0.0026),
          P(w * 0.96, 0.0056),
          P(w + 0.0052, 0.0036),
          P(w + 0.002, 0.0022),
          P(w * 0.96, 0.0012),
          P(w * 0.8, top * 0.8),
          P(w * 0.5, top * 0.96),
          P(w * 0.28, top - 0.0002),
          P(-w * 0.1, top + 0.0006),
          P(-w * 0.62, top * 0.7),
          P(-w * 0.9, 0.0002),
          P(-w - 0.0004, -0.0022),
        ],
        L.lash,
      );
      if (L.lashes)
        for (const [x, l, t] of [
          [0.45, 0.0032, 0.0012],
          [0.68, 0.0036, 0.0022],
          [0.88, 0.0036, 0.0032],
        ])
          line(
            [
              P(w * x, top * (1 - x * 0.35) + 0.002),
              P(w * x + t * 0.4, top * (1 - x * 0.35) + 0.003),
              P(w * x + t * 0.8, top * (1 - x * 0.35) + 0.004),
              P(w * x + t * 1.4, top * (1 - x * 0.35) + 0.002 + l * 0.8),
            ],
            L.lash,
            0.0007,
          );
      line(
        [P(-w * 0.5, -low * 0.92), P(0, -low * 1.12), P(w * 0.5, -low * 1.02), P(w * 0.96, -0.0004)],
        'rgba(96,66,80,.6)',
        0.0008,
      );
      line(
        [P(-w * 0.78, top * 0.6 + 0.0042), P(-w * 0.3, top + 0.0056), P(w * 0.4, top + 0.0058), P(w * 1.02, 0.0082)],
        'rgba(140,98,112,.75)',
        0.00075,
      );
    }
    // 眉：細而平，往外微微揚起再收尖；眉與睫毛的尖端結霜
    const B = (x, y) => P(x, y + L.calm * step(0.008, -0.02, x));
    fill(
      [
        B(-0.0205, 0.0202),
        B(-0.012, 0.0227),
        B(0.004, 0.0262),
        B(0.0128, 0.0264),
        B(0.019, 0.0248),
        B(0.0205, 0.0238),
        B(0.0216, 0.0226),
        B(0.016, 0.024),
        B(0.008, 0.0245),
        B(-0.002, 0.0234),
        B(-0.01, 0.0212),
        B(-0.016, 0.0191),
        B(-0.0208, 0.0185),
        B(-0.0212, 0.019),
        B(-0.021, 0.0196),
        B(-0.0205, 0.0202),
      ],
      L.brow,
    );
    if (L.bold) {
      curve([B(-0.0195, 0.0194), B(-0.012, 0.0221), B(0.004, 0.0256), B(0.0135, 0.0257)]);
      g.strokeStyle = L.brow;
      g.lineWidth = L.bold * S;
      g.stroke();
    }
    for (let i = 0; i < 9; i++) {
      const t = i / 8,
        x = mix(-0.018, 0.017, t),
        y = 0.0196 + 0.0062 * sin(t * PI * 0.72) + rnd() * 0.001;
      line(
        [P(x, y), P(x + 0.0008, y + 0.0008), P(x + 0.0016, y + 0.0013), P(x + 0.0026, y + 0.0016)],
        `rgba(238,232,238,${(0.18 + 0.22 * rnd()) * L.frost})`,
        0.0005,
      );
    }
  }
  // 嘴：上唇偏暗、下唇有一點光，嘴角微微往下
  const M = p => p.map(([x, y]) => [x * 0.92, y - 0.0173]);
  fill(
    M([
      [-0.0165, 0.0567],
      [-0.01, 0.0594],
      [-0.005, 0.0627],
      [-0.0022, 0.0625],
      [-0.0008, 0.0622],
      [0.0008, 0.0622],
      [0.0022, 0.0625],
      [0.005, 0.0627],
      [0.01, 0.0594],
      [0.0165, 0.0567],
      [0.008, 0.0578],
      [-0.008, 0.0578],
      [-0.0165, 0.0567],
    ]),
    L.lip[0],
  );
  fill(
    M([
      [-0.0145, 0.0568],
      [-0.009, 0.0502],
      [0.009, 0.0502],
      [0.0145, 0.0568],
      [0.006, 0.0572],
      [-0.006, 0.0572],
      [-0.0145, 0.0568],
    ]),
    L.lip[1],
  );
  soft(0, 0.0368, 0.006, 0.002, '255,240,240', 0.36);
  soft(0, 0.0302, 0.0095, 0.0032, '130,94,106', 0.28);
  line(
    M([
      [-0.0168, 0.0563],
      [-0.009, 0.0582],
      [-0.004, 0.0574],
      [0, 0.0577],
      [0.004, 0.0574],
      [0.009, 0.0582],
      [0.0168, 0.0563],
    ]),
    'rgba(98,54,66,.9)',
    0.0009,
  );
  for (const s of [-1, 1]) soft(s * 0.0158, 0.039, 0.0032, 0.0026, '120,80,92', 0.3);
  // 左下顎的根痕：由後頸往上爬，淺色、微微凸起，像壓進皮膚的葉脈。先畫一道淡影，再疊一道比膚色亮的線
  const vein = (x0, y0, x1, y1, w, n) => {
    const mx = (x0 + x1) / 2 + (rnd() - 0.5) * 0.006,
      my = (y0 + y1) / 2 + (rnd() - 0.5) * 0.008,
      p = [
        [x0, y0],
        [mx, my],
        [mx, my],
        [x1, y1],
      ];
    line(
      p.map(([x, y]) => [x + 0.0004, y - 0.0005]),
      'rgba(128,100,114,.26)',
      w * 1.5,
    );
    line(p, 'rgba(252,247,245,.62)', w);
    if (n)
      for (let i = 0; i < 2; i++)
        vein(
          mix(x0, x1, 0.35 + 0.35 * i),
          mix(y0, y1, 0.35 + 0.35 * i),
          mix(x0, x1, 0.6 + 0.35 * i) - 0.006 * rnd(),
          mix(y0, y1, 0.7 + 0.4 * i) + 0.008 * rnd(),
          w * 0.6,
          n - 1,
        );
  };
  if (L.vein)
    for (const [a, b, c2, d] of [
      [0.061, 0.006, 0.051, 0.046],
      [0.063, 0.024, 0.057, 0.066],
      [0.053, -0.002, 0.041, 0.022],
    ])
      vein(a, b, c2, d, 0.0011, 2);
  // 鬍渣：下顎與上唇一片細點；煤灰：額頭、臉頰、下巴幾道抹痕
  if (L.stubble) {
    for (const [x, y, a, b] of [
      [0, 0.014, 0.05, 0.026],
      [0.043, 0.034, 0.022, 0.036],
      [-0.043, 0.034, 0.022, 0.036],
      [0, 0.0525, 0.02, 0.007],
    ])
      soft(x, y, a, b, '92,88,98', 0.3 * L.stubble);
    g.fillStyle = `rgba(66,60,68,${0.3 * L.stubble})`;
    for (let i = 0; i < 1500 * scale; i++) {
      const x = (rnd() - 0.5) * 0.126,
        y = rnd() * 0.062;
      if (abs(x) < 0.02 && y > 0.03 && y < 0.046) continue;
      if (abs(x) < 0.036 && y > 0.058) continue;
      g.fillRect(X(x), Y(y), 1.6 * scale, 2.6 * scale);
    }
  }
  if (L.beard) {
    // 短鬍子：貼著臉往下、往外的短毛，亮的和暗的交錯。兩側的貼圖是拉長的，那裡只鋪底色，形狀交給模型上的鬍子
    for (const [x, y, a, b, k] of [
      [0, 0.012, 0.044, 0.02, 0.5],
      [0.046, 0.03, 0.02, 0.034, 0.5],
      [-0.046, 0.03, 0.02, 0.034, 0.5],
      [0, 0.0525, 0.022, 0.007, 0.42],
      [0.07, 0.066, 0.016, 0.05, 0.6],
      [-0.07, 0.066, 0.016, 0.05, 0.6],
    ])
      soft(x, y, a, b, L.beard[1], k);
    for (let i = 0; i < 9000 * scale; i++) {
      const x = (rnd() - 0.5) * 0.15,
        y = rnd() * 0.112 - 0.002,
        light = rnd() < 0.66,
        t = 0.0022 + 0.0022 * rnd();
      if (rnd() > beardAt(abs(x), y) * step(0.056, 0.044, abs(x))) continue;
      const lean = x * 9 * t + (rnd() - 0.5) * 0.0012;
      line(
        [
          [x, y],
          [x + lean * 0.3, y - t * 0.3],
          [x + lean * 0.7, y - t * 0.7],
          [x + lean, y - t],
        ],
        `rgba(${L.beard[light ? 0 : 1]},${light ? 0.62 : 0.5})`,
        0.00042,
      );
    }
  }
  if (L.age) {
    // 皺紋：眉間兩道、額頭三道、眼尾、眼袋、鼻翼到嘴角。先一道暗的，下緣再一道亮的，看起來才是凹下去
    const crease = (p, k, w = 0.0011) => {
      line(
        p.map(([x, y]) => [x, y - w * 0.9]),
        `rgba(255,232,214,${0.2 * k * L.age})`,
        w,
      );
      line(p, `rgba(84,46,38,${0.62 * k * L.age})`, w);
    };
    for (const [y, half, k] of [
      [0.1465, 0.034, 0.6],
      [0.1565, 0.04, 0.7],
      [0.1665, 0.034, 0.5],
    ])
      crease(
        [
          [-half, y - 0.002],
          [-half * 0.4, y + 0.0022],
          [half * 0.3, y - 0.0012],
          [half, y - 0.001],
        ],
        k,
      );
    for (const s of [-1, 1]) {
      const m = p => p.map(([x, y]) => [s * x, y]);
      crease(
        m([
          [0.0062, 0.1165],
          [0.0052, 0.121],
          [0.0058, 0.126],
          [0.0078, 0.1305],
        ]),
        1,
        0.0012,
      );
      for (const [dy, up, k] of [
        [0.0045, 0.0052, 0.8],
        [0.0005, 0.0004, 0.9],
        [-0.0038, -0.0058, 0.7],
      ])
        crease(
          m([
            [0.0555, 0.1012 + dy],
            [0.0585, 0.1012 + dy + up * 0.2],
            [0.0615, 0.1012 + dy + up * 0.6],
            [0.0645, 0.1012 + dy + up],
          ]),
          k,
          0.0009,
        );
      crease(
        m([
          [0.02, 0.0905],
          [0.028, 0.0862],
          [0.04, 0.0862],
          [0.049, 0.0915],
        ]),
        0.85,
      );
      crease(
        m([
          [0.0138, 0.0672],
          [0.0186, 0.0625],
          [0.0232, 0.054],
          [0.0238, 0.0455],
        ]),
        1,
        0.0013,
      );
      soft(s * 0.0215, 0.056, 0.006, 0.014, '110,66,56', 0.26 * L.age);
      soft(s * 0.045, 0.056, 0.014, 0.018, '104,66,58', 0.3 * L.age);
    }
  }
  if (L.soot)
    for (const [x, y, a, b] of [
      [0.034, 0.068, 0.02, 0.009],
      [-0.02, 0.148, 0.03, 0.008],
      [-0.044, 0.05, 0.013, 0.016],
      [0.01, 0.012, 0.016, 0.006],
    ])
      soft(x, y, a, b, '38,32,34', 0.55 * L.soot);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// 臉的形狀，與每一種眼睛的畫面
function shapeFace(L, eyes, low) {
  const nu = low ? 40 : 60,
    nv = low ? 60 : 96,
    P = [],
    I = [],
    U = [];
  for (let j = 0; j <= nv; j++) {
    const y = (TOP * j) / nv;
    for (let i = 0; i < nu; i++) {
      const [x, z] = faceAt(L, (i / nu) * PI * 2, y);
      P.push(x, y, z);
      U.push(z > -0.01 ? clamp(x / 0.16 + 0.5, 0.02, 0.98) : sign(x || 1) > 0 ? 0.97 : 0.03, y / 0.236);
    }
  }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * nu + i,
        b = j * nu + ((i + 1) % nu),
        d = a + nu,
        e = b + nu;
      I.push(a, b, e, a, e, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return { g, looks: eyes.map(e => paint(L, e, low ? 0.5 : 1)) };
}
// 換掉正式 Demo 的頭。cap 是 buildCaptain() 做的人形；eyes 是要畫哪幾種眼睛，open(v) 挑最接近的一張
// share：另一個人做好的臉（refineFace 的回傳值），長相相同就共用形狀與畫面
export function refineFace(cap, env, { low = false, look = {}, eyes = [0], name = 'face', share = null } = {}) {
  const L = { ...LOOK, ...look },
    { g, looks } = share?.parts ?? shapeFace(L, eyes, low);
  const m = new THREE.MeshStandardMaterial({
      map: looks[0], emissive: '#ffffff', emissiveMap: looks[0], emissiveIntensity: 0.1, roughness: 0.62, metalness: 0,
      envMap: env, envMapIntensity: 0.45,
    }),
    old = cap.head,
    face = new THREE.Mesh(g, m);
  face.name = name;
  face.position.copy(old.position);
  old.parent.add(face);
  retire(old);
  let now = 0;
  return {
    mesh: face, parts: { g, looks },
    open(v) {
      let k = 0;
      eyes.forEach((e, i) => {
        if (abs(e - v) < abs(eyes[k] - v)) k = i;
      });
      if (k !== now) {
        now = k;
        m.map = m.emissiveMap = looks[k];
      }
    },
    dispose() {
      g.dispose();
      m.dispose();
      for (const t of looks) t.dispose();
    },
  };
}

// 耳朵：斜斜貼在頭側的一片，外圈捲起來、中間凹下去、下面是耳垂。前緣貼著臉，後緣離開頭。頭髮短、露得出耳朵的人才加
export function ears(A, L, inner = '#a4584a') {
  const skin = lin(L.skin),
    red = lin(inner);
  for (const s of [-1, 1]) {
    const [cx, cy, cz] = onFace(L, s * 1.66, 0.096);
    A.add(
      grid(
        14,
        7,
        (u, v) => {
          const up = cos(u * PI * 2),
            fwd = sin(u * PI * 2),
            tall = (up > 0 ? 0.0305 : 0.031) * v,
            deep = mix(0.0098, 0.0182, step(-0.95, 0.35, up)) * v,
            rim = 0.0088 * step(0.4, 0.84, v) - 0.0052 * step(0.86, 1, v), // 耳輪捲起來，邊緣再收回去
            off = mix(rim, rim * 0.25, step(0.2, 0.95, fwd * v)) + 0.0125 * step(0.35, -1, fwd * v) * v;
          return [cx + s * (0.0004 + off), cy + up * tall, cz + fwd * deep - 0.2 * up * tall];
        },
        {
          wrap: true, k: SOFT, out: [0, cy, cz],
          tint: (u, v) =>
            blend(dim(skin, 0.6 + 0.42 * step(0.25, 0.8, v)), red, 0.42 * step(0.75, 0.2, v) + 0.16 * step(0.8, 1, v)),
        },
      ),
      'Head',
    );
  }
}

// 脖子。大約是臉寬的 0.56（分鏡的比例）；wide 是粗細
export function neck(A, { skin: tone = LOOK.skin, wide = 1, under = '#1d1c26' } = {}) {
  const skin = lin(tone),
    R = [
      [1.385, 0.058, 0.05, -0.006],
      [1.41, 0.044, 0.045, -0.007],
      [1.44, 0.0385, 0.042, -0.009],
      [1.47, 0.037, 0.042, -0.013],
      [1.5, 0.0375, 0.044, -0.018],
      [1.535, 0.04, 0.046, -0.022],
    ];
  // 領口以下是深色內襯，不露皮膚
  A.add(
    grid(
      24,
      15,
      (u, v) => {
        const a = u * PI * 2,
          y = mix(R[0][0], R.at(-1)[0], v),
          i = min(R.length - 2, max(0, R.findIndex(q => q[0] > y) - 1)),
          t = clamp((y - R[i][0]) / (R[i + 1][0] - R[i][0])),
          g = k => mix(R[i][k], R[i + 1][k], step(0, 1, t));
        return [sin(a) * g(1) * wide, y, g(3) + cos(a) * g(2) * wide];
      },
      {
        wrap: true, k: SOFT, out: [0, null, -0.01],
        tint: (u, v) => blend(lin(under), dim(skin, mix(0.94, 0.66, step(0.45, 0.85, v))), step(0.26, 0.3, v)),
      },
    ),
    neckW,
  );
}
