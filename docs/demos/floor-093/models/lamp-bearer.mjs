// 露米娜・極光：替全城換花燈的人，當年十二騎士裡最年輕的（floors/floor-093/npcs/npc-lamp-bearer.md）。
// 造型照形象圖：亞麻色的頭髮編成一條辮子垂在右肩前，毛領的深色長大衣，兩肩還留著舊的鋼甲，手裡一根刻滿記號的挑燈長桿。
import * as THREE from 'three';
import {
  cells, SIDES, SOFT, T, RX, RY, RZ, SC, V, C, put, prim, tube, grid, plate, shell, trunkW, bend, blend, dim, lin, step, mix, smooth, clamp, rr, reseed,
} from './armour-kit.mjs';
import { folds, hands } from './knight-parts.mjs';
import { CHEST, boots, cowl, spaulder, trousers } from './folk.mjs';
import { onHead, sway } from './hair.mjs';
import { dress, hemOf, mitts } from './person-kit.mjs';
import { buildLamp } from './flower-lamp.mjs';

const { sin, cos, PI, max, min, abs, pow } = Math,
  bell = (x, at, w) => Math.exp(-(((x - at) / w) ** 2));
const COAT = lin('#2c2d3b'),
  LINING = lin('#1b1b24'),
  SKIRT = lin('#3b3538'),
  SCARF = lin('#23232d'),
  FUR = lin('#a9a7ad'),
  HIDE = lin('#4b4038'),
  GLOVE = lin('#3d2a25'),
  POLE = lin('#a58d66');
export const LOOK = {
  hair: braided, tones: ['#b9a184', '#6d5847'],
  face: {
    skin: '#ead4c8', iris: ['#d6cfd8', '#a79bb0', '#74697f', '#40384a'], brow: 'rgba(128,104,86,.72)', bold: 0.0002, lash: '#3b2c2c',
    lashes: 1, tired: 0.3, flush: 0.34, lid: [0.0052, 0.0098], lip: ['rgba(178,110,112,.6)', 'rgba(210,150,148,.5)'], frost: 0.12, vein: false,
    jaw: 0.96, chin: 0.95, eye: 1.02, calm: 0.0026,
  },
};

/* ---------- 大衣 ---------- */
// 腰以上貼著身體，腰以下一路張開到小腿。前襟右邊壓左邊，腰以下慢慢分開，走路時看得到裡面的裙子
const trunk = shell(CHEST, { n: 2.2 }),
  WAIST = 0.99,
  HEM = 0.205,
  hem = hemOf(WAIST);
export function coatAt(a, y, off = 0) {
  if (y >= WAIST) return trunk(a, y, 0.019 + off + 0.003 * sin(a * 6 + y * 30) * step(1.25, 1.02, y));
  const k = (WAIST - y) / (WAIST - HEM),
    f = folds(a / (PI * 2) + 0.5, 6, 0.8) - 0.5,
    r = 0.15 + 0.135 * pow(k, 0.82) + off + f * 0.05 * k;
  return [sin(a) * r * mix(1.02, 1.1, step(0, 0.3, k)), y, cos(a) * r * 0.88 - 0.004 - 0.03 * k * step(1.2, 2.6, abs(a > PI ? a - PI * 2 : a))];
}
const part = v => max(0, (WAIST - mix(1.408, HEM, v)) / (WAIST - HEM)); // 腰以下走了幾成
const LEFT = v => -0.2 + 0.36 * part(v) ** 2, // 壓在底下的那一邊
  RIGHT = v => 0.19 - 0.3 * part(v) ** 2; // 蓋在上面的那一邊
function coat(A) {
  const ys = v => mix(1.408, HEM, v),
    ragged = u => 0.008 * sin(u * 61) + 0.006 * sin(u * 23 + 1),
    at = (u, v, off = 0) => {
      const a = mix(LEFT(v), PI * 2 + RIGHT(v), u),
        y = ys(v) + ragged(u) * step(0.93, 1, v) - 0.012 * cos(a) * step(0.1, 0, v);
      return coatAt(a, y, off + 0.008 * step(0.94, 0.985, u));
    };
  const w = (x, y, z) => (y > WAIST ? trunkW(x, y) : hem(x, y, z)),
    tint = (u, v) => {
      const y = ys(v),
        k = part(v),
        f = folds(mix(LEFT(v), PI * 2 + RIGHT(v), u) / (PI * 2) + 0.5, 6, 0.8),
        seam = max(bell(u, 0.27, 0.004), bell(u, 0.76, 0.004), bell(u, 0.515, 0.004)),
        rime = step(0.9, 1, v) * (0.55 + 0.45 * sin(u * 83 + v * 31));
      return blend(dim(COAT, (k ? mix(0.72, 1.18, clamp(f)) : 0.94 + 0.1 * sin(u * 40 + y * 22)) * (1 - 0.45 * seam)), lin('#8f98a8'), 0.42 * rime);
    };
  A.add(grid(cells(66, 40), cells(40, 24), (u, v) => at(u, v), { exact: true, k: (u, v) => [0, 0, 0.02 + 0.05 * part(v) ** 2], out: [0, null, 0], tint }), w);
  A.add(grid(cells(44, 28), cells(18, 12), (u, v) => at(u, mix(0.5, 1, v), -0.007), { exact: true, k: (u, v) => [0, 0, 0.02 + 0.05 * v * v], tint: dim(LINING, 0.9) }), w);
  // 裡面的呢裙：從大衣的開口看得到
  A.add(
    grid(cells(40, 24), cells(12, 8), (u, v) => {
      const a = u * PI * 2,
        p = coatAt(a, mix(1.0, 0.3, v), -0.03);
      return [p[0] * 0.92, p[1] + 0.006 * sin(u * 70) * v, p[2] * 0.92];
    }, { wrap: true, exact: true, k: (u, v) => [0, 0, 0.02 + 0.04 * v * v], out: [0, null, 0], tint: (u, v) => dim(SKIRT, mix(0.6, 1.1, clamp(folds(u, 9, 0.2))) * mix(1, 0.8, v)) }),
    w,
  );
  // 前襟的皮邊
  for (const [side, off] of [[1, 0.0125], [0, 0.004]])
    A.add(
      grid(2, cells(34, 20), (u, v) => {
        const wide = 0.024 / max(0.12, Math.hypot(...[0, 2].map(i => at(side, v)[i])));
        const a = side ? PI * 2 + RIGHT(v) - u * wide * 1.1 : LEFT(v) + u * wide * 1.1,
          y = ys(v) + ragged(side) * step(0.93, 1, v) - 0.012 * cos(a) * step(0.1, 0, v);
        return coatAt(a, y, off + (u === 0.5 ? 0.0015 : 0));
      }, { exact: true, k: (u, v) => [0.06, 0, 0.02 + 0.05 * part(v) ** 2], tint: (u, v) => dim(HIDE, 0.85 + 0.3 * u) }),
      w,
    );
  // 扣帶：一條短皮帶橫過前襟，加一個方環
  for (const y of [1.315, 1.215, 1.115, 0.86, 0.72, 0.575]) {
    const v = (1.408 - y) / (1.408 - HEM),
      a = RIGHT(v),
      B = y > WAIST ? trunkW : hem;
    A.add(
      grid(6, 2, (u, q) => coatAt(a + mix(-0.3, 0.26, u) * (y > WAIST ? 1 : 0.7), y + (q - 0.5) * 0.021, 0.0205), {
        exact: true, k: [0.08, 0, 0.03], out: [0, null, 0], tint: (u, q) => dim(HIDE, q === 0.5 ? 1.15 : 0.8),
      }),
      B,
    );
    const p = coatAt(a - 0.05, y, 0.025);
    A.add(
      put([prim(new THREE.TorusGeometry(0.0125, 0.0026, 4, 4), C.edge, [0.9, 0, 0.03]), put(prim(new THREE.BoxGeometry(0.0025, 0.019, 0.0025), C.edge, [0.9, 0, 0.03]), T(0.002, 0, 0.001))], T(...p), RY(a - 0.05), RZ(PI / 4)),
      B,
    );
  }
}
// 袖子：上臂合身，手肘以下放寬，袖口往外翻一圈；裡面還有一層緊的
function sleeves(A) {
  const R = [[1.432, 0.012], [1.424, 0.038], [1.4, 0.057], [1.36, 0.0645], [1.27, 0.0615], [1.18, 0.0585], [1.1, 0.0615], [1.02, 0.0665], [0.94, 0.0735], [0.885, 0.079]],
    at = y => {
      let i = 0;
      while (i < R.length - 2 && y < R[i + 1][0]) i++;
      return mix(R[i][1], R[i + 1][1], smooth((R[i][0] - y) / (R[i][0] - R[i + 1][0])));
    };
  for (const [n, s] of SIDES) {
    const x = s * 0.178,
      arm = n + 'Arm',
      B = bend(arm, n + 'ForeArm', 1.08, 1.16),
      w = (X, y) => (y > 1.33 ? [[arm, 0.72], ['Chest', 0.28]] : B(X, y)),
      ring = (u, y, off = 0) => {
        const a = u * PI * 2,
          q = at(y) + off + 0.0045 * sin(y * 78 + a * 2 + s) * bell(y, 1.12, 0.07) + 0.004 * sin(a * 3 + y * 20) * step(1.05, 0.9, y);
        return [x - s * 0.022 * step(1.35, 1.43, y) + sin(a) * q, y, -0.005 + cos(a) * q * 0.96];
      };
    A.add(
      grid(cells(20, 12), cells(22, 13), (u, v) => ring(u, mix(1.432, 0.885 + 0.006 * sin(u * 12), v)), {
        wrap: true, exact: true, k: SOFT, out: [x, null, -0.005], tint: (u, v) => dim(COAT, 0.86 + 0.22 * sin(v * 34 + u * 11) * step(0.3, 0.8, v)),
      }),
      w,
    );
    // 袖口：外翻的皮邊與裡面的暗色
    A.add(grid(cells(20, 12), 2, (u, v) => ring(u, mix(0.922, 0.884, v), 0.0035), { wrap: true, exact: true, k: [0.06, 0, 0], out: [x, null, -0.005], tint: (u, v) => dim(HIDE, 0.8 + 0.4 * v) }), n + 'ForeArm');
    A.add(grid(cells(20, 12), 3, (u, v) => ring(u, mix(0.885, 0.97, v), mix(-0.002, -0.03, v)), { wrap: true, exact: true, k: SOFT, tint: dim(LINING, 0.8) }), n + 'ForeArm');
    // 裡層的緊袖，一直到手套
    A.add(
      grid(12, 6, (u, v) => {
        const a = u * PI * 2,
          r = mix(0.04, 0.0335, v) + 0.002 * sin(v * 26);
        return [x + sin(a) * r, mix(1.0, 0.868, v), -0.005 + cos(a) * r];
      }, { wrap: true, k: SOFT, out: [x, null, -0.005], tint: (u, v) => dim(SCARF, 0.8 + 0.3 * sin(v * 26)) }),
      n + 'ForeArm',
    );
    // 右手握著長桿；左手是露指手套，露出來的指尖常年碰結霜的玻璃
    if (s < 0) hands(A, n, s, { claw: 0, G: GLOVE, J: dim(GLOVE, 1.22) });
    else mitts(A, GLOVE, lin(LOOK.face.skin), [[n, s]]);
  }
}
// 毛領：繞過肩頸的一圈，前面開著，露出圍巾。底下一條軟墊，上面種一撮一撮的毛
function fur(A, low) {
  const at = q => [sin(q) * 0.142, 1.428 + 0.012 * cos(q * 2) - 0.034 * pow(max(0, cos(q)), 1.5), -0.014 + cos(q) * mix(0.112, 0.098, max(0, cos(q)))],
    from = 0.42,
    w = (x, y) => {
      const neck = 0.16 * step(1.4, 1.47, y),
        arm = 0.1 * step(0.1, 0.17, abs(x));
      return [['Chest', 1 - neck - arm], ['Neck', neck], [(x > 0 ? 'Left' : 'Right') + 'Arm', arm]];
    },
    path = Array.from({ length: 13 }, (_, i) => V(...at(mix(from, PI * 2 - from, i / 12))));
  A.add(tube(path, 0.031, 0.031, { seg: 34, sides: 7, tint: dim(FUR, 0.42), k: SOFT }), w);
  const N = low ? 46 : 84;
  for (let i = 0; i < N; i++) {
    const q = mix(from - 0.03, PI * 2 - from + 0.03, (i + rr(-0.4, 0.4)) / (N - 1)),
      c = at(q);
    for (let j = 0; j < (low ? 5 : 7); j++) {
      // b：繞著毛領的截面，0 朝外、正的朝上
      const b = mix(-1.5, 2.1, (j + rr(0, 1)) / (low ? 5 : 7)),
        r = 0.026,
        L = rr(0.022, 0.038),
        o = [sin(q) * cos(b), sin(b), cos(q) * cos(b)],
        drop = 0.4 + 0.3 * max(0, cos(b)),
        p0 = c.map((v, k) => v + o[k] * r),
        p1 = p0.map((v, k) => v + o[k] * L + (k === 1 ? -L * drop : 0)),
        side = [cos(q), 0, -sin(q)],
        h = rr(0.0045, 0.0075);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...p0.map((v, k) => v - side[k] * h), ...p0.map((v, k) => v + side[k] * h), ...p1], 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute([...o, ...o, ...o], 3));
      g.setIndex([0, 1, 2]);
      A.add(prim(g, dim(FUR, rr(0.62, 1.12) * mix(0.8, 1.05, (b + 1.5) / 3.6)), [0, 0, 0.04]), w);
    }
  }
}
// 皮帶、斜背的帶子（掛花瓣木箱用）
function straps(A) {
  A.add(
    grid(cells(40, 24), 3, (u, v) => {
      const p = coatAt((u - 0.5) * PI * 2, 1.0, 0.0165 + 0.002 * sin(v * PI));
      return [p[0], mix(1.012, 0.968, v), p[2]];
    }, { wrap: true, exact: true, k: [0.09, 0, 0], out: [0, null, 0], tint: (u, v) => dim(HIDE, mix(0.62, 1.08, sin(v * PI))) }),
    'Hips',
  );
  const b = coatAt(0.1, 1.0, 0.026);
  A.add(put([prim(new THREE.TorusGeometry(0.021, 0.0037, 4, 4), C.edge), prim(new THREE.BoxGeometry(0.0036, 0.03, 0.0036), C.edge)], T(b[0], 0.99, b[2]), RY(0.1), RZ(PI / 4)), 'Hips');
  // 斜背帶：右肩到左腰，背後再繞回來
  const line = [[-0.62, 1.37], [-0.36, 1.27], [0.02, 1.16], [0.5, 1.06], [1.1, 0.995], [1.9, 1.03], [2.6, 1.16], [3.3, 1.29], [3.85, 1.38]],
    c = new THREE.CatmullRomCurve3(line.map(([a, y]) => V(a, y, 0)));
  A.add(
    grid(cells(46, 28), 2, (u, v) => {
      const p = c.getPointAt(u),
        d = c.getTangentAt(u);
      return coatAt(p.x + (v - 0.5) * 0.03 * d.y * 5, p.y - (v - 0.5) * 0.03 * abs(d.x), 0.0125 + (v === 0.5 ? 0.0016 : 0));
    }, { exact: true, k: [0.08, 0, 0], tint: (u, v) => dim(HIDE, v === 0.5 ? 1.12 : 0.7) }),
    trunkW,
  );
}

/* ---------- 頭髮 ---------- */
// 分線在她的左邊。瀏海鬆鬆地垂到眼睛上緣，後面的頭髮攏到右肩前，編成一條辮子垂到胸口
function braided(H, K) {
  K.crown(H);
  const add = (list, o = {}, w = 'Head') => {
      for (const [from, to, end, wide, lift, flick = 0, tone = 0] of list) H.add(K.lock({ from, to, end, w: wide, lift, flick, tone, thick: 0.3, ...o }), w);
    },
    sweep = (a, end, w, lift, tone = 0, from = 0.17) =>
      H.add(
        K.lock({
          path: Array.from({ length: 8 }, (_, i) => {
            const t = i / 7;
            return onHead(mix(from, a, pow(t, 1.2)), mix(1.7135, end, pow(t, 1.4)), lift * step(0, 0.25, t) + 0.003 * t, 0.004);
          }),
          w, tone, thick: 0.3, nv: 14,
        }),
        'Head',
      );
  // 髮際先鋪一圈
  add([-1.12, -0.9, -0.68, -0.46, -0.24, -0.02, 0.2, 0.42, 0.64, 0.86, 1.08].map((a, i) => [a * 0.92, a * 1.1, 1.622 - 0.03 * abs(a) ** 1.5 + 0.004 * sin(i * 3), 0.0185, 0.0026, 0, 0.22]));
  // 後腦：往右後方攏過去，收在頸子右側
  const knot = V(-0.062, 1.478, -0.045);
  for (const [n, lift, w, tone] of [[19, 0.004, 0.0195, 0.18], [21, 0.0095, 0.0175, 0.04]])
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1),
        a = mix(1.05, PI * 2 - 1.05, t),
        q = a > PI ? a - PI * 2 : a,
        // 往後腦的先越過頭頂，再沿著後腦往下；一邊轉一邊往下的話，後腦中間會空一塊。兩側的照舊從髮際斜著往後
        over = step(1.45, 2.2, abs(q)),
        p = Array.from({ length: 8 }, (_, k) =>
          onHead(
            mix(0.17 + (q - 0.17) * 0.3, q, mix(smooth(k / 7), smooth(min(1, k / 3.6)), over)),
            mix(1.7155, 1.545, pow(k / 7, mix(1.1, 1.5, over))),
            lift * step(0, 0.3, k / 7),
            0.013,
          ),
        );
      p.push(p[7].clone().lerp(knot, 0.55).add(V(-0.01, 0.004, -0.018)), knot.clone().add(V(rr(-0.012, 0.012), rr(-0.01, 0.006), rr(-0.012, 0.012))));
      H.add(K.lock({ path: p, w: w * rr(0.9, 1.08), tone: tone + 0.05 * (i % 3), thick: 0.3, nv: 15 }), 'Head');
    }
  // 髮旋：頭頂到後腦上半
  for (let i = 0; i < 9; i++) {
    const q = PI + (i - 4) * 0.3;
    H.add(K.lock({ path: Array.from({ length: 6 }, (_, k) => onHead(q, mix(1.7172, 1.6, pow(k / 5, 1.9)), 0.0105 + 0.0025 * (i % 2), 0.013)), w: 0.021, tone: 0.05 + 0.05 * (i % 3), thick: 0.3, nv: 12 }), 'Head');
  }
  // 辮子：左右兩瓣交錯往下，愈往下愈細
  const line = new THREE.CatmullRomCurve3([knot, V(-0.088, 1.452, -0.008), V(-0.1, 1.418, 0.058), V(-0.092, 1.355, 0.118), V(-0.08, 1.27, 0.152), V(-0.074, 1.185, 0.158), V(-0.072, 1.115, 0.15)], false, 'centripetal'),
    N = 13,
    W = (x, y) => (y > 1.452 ? [['Head', 0.55], ['Neck', 0.45]] : [['Neck', 0.35 * step(1.4, 1.45, y)], ['Chest', 1 - 0.35 * step(1.4, 1.45, y)]]);
  for (let i = 0; i < N; i++) {
    const t = (i + 0.3) / N,
      p = line.getPointAt(min(1, t)),
      d = line.getTangentAt(min(1, t)),
      s = i % 2 ? 1 : -1,
      r = mix(0.0225, 0.0135, t),
      x = V(0, 1, 0).cross(d).normalize(),
      n = d.clone().cross(x).normalize(),
      at = (k, side, up) => p.clone().addScaledVector(d, k * r).addScaledVector(x, side * r * s).addScaledVector(n, up * r);
    H.add(
      K.lock({ path: [at(-1.35, -0.75, -0.1), at(-0.5, 0.1, 0.55), at(0.5, 0.72, 0.4), at(1.5, 0.35, -0.15), at(2.1, -0.3, -0.4)], w: r * 0.86, thick: 0.72, tone: 0.07 * (i % 3), nv: 9, nu: 7 }),
      W,
    );
  }
  // 繫辮子的細繩與散開的髮尾
  const tip = line.getPointAt(1);
  H.add(put(prim(new THREE.TorusGeometry(0.0125, 0.0042, 6, 12), lin('#7a3f4b'), SOFT), T(tip.x, tip.y + 0.004, tip.z), RX(PI / 2)), 'Chest');
  for (let i = 0; i < 7; i++) {
    const q = (i / 7) * PI * 2;
    H.add(
      K.lock({ path: [tip.clone(), tip.clone().add(V(sin(q) * 0.012, -0.02, cos(q) * 0.01)), tip.clone().add(V(sin(q) * 0.014, -0.045, cos(q) * 0.011)), tip.clone().add(V(sin(q) * 0.007, -0.07 + rr(-0.008, 0.008), cos(q) * 0.006))], w: 0.0068, tone: 0.1 * (i % 2), nv: 7 }),
      'Chest',
    );
  }
  // 鬢邊垂下來的長絲
  add([[0.95, 1.05, 1.47, 0.0125, 0.0085, 0.006, 0.06], [1.1, 1.2, 1.5, 0.0115, 0.0065, 0.01, 0.12], [-0.98, -1.06, 1.462, 0.0125, 0.0085, 0.004, 0.06], [-1.14, -1.26, 1.5, 0.0115, 0.0065, 0.004, 0.12]], { puff: 0.012 }, sway);
  // 瀏海
  for (const q of [
    [-0.56, 1.61, 0.018, 0.004, 0.16], [-0.8, 1.592, 0.0185, 0.0042, 0.16], [-0.98, 1.56, 0.0175, 0.0045, 0.16], [0.7, 1.606, 0.0175, 0.004, 0.16, 0.24],
    [-0.3, 1.592, 0.0145, 0.0066, 0.08], [-0.5, 1.58, 0.0155, 0.007, 0.06], [-0.7, 1.562, 0.0155, 0.0072, 0.05], [-0.88, 1.538, 0.0145, 0.0075, 0.04],
    [0.4, 1.598, 0.014, 0.0064, 0.1, 0.2], [0.62, 1.58, 0.0148, 0.0068, 0.08, 0.22], [0.82, 1.553, 0.0145, 0.0072, 0.05, 0.24], [0.97, 1.52, 0.013, 0.0074, 0.04, 0.26],
    [-0.12, 1.576, 0.0075, 0.0105], [0.1, 1.584, 0.0062, 0.0105], [-0.42, 1.566, 0.0085, 0.011], [-0.64, 1.545, 0.0085, 0.0115], [0.54, 1.562, 0.0085, 0.011, 0, 0.22], [0.76, 1.534, 0.008, 0.0112, 0, 0.24],
  ])
    sweep(...q);
  // 散出來的細絲
  add([[1.4, 1.5, 1.52, 0.0032, 0.016, 0.022], [-1.44, -1.52, 1.52, 0.0032, 0.016, 0.02], [0.3, 0.2, 1.552, 0.0026, 0.0145, 0.004], [-0.2, -0.34, 1.548, 0.0026, 0.0145, 0.004]], { puff: 0.013 }, sway);
}

/* ---------- 長桿 ---------- */
// 握的地方在原點，往 +y 1.32 公尺、往 -y 1.0 公尺。竹節之間刻滿一道一道的記號，頂端彎成鉤
export const POLE_TOP = V(0.128, 1.335, 0);
function pole(S, low) {
  const Y0 = -1.0,
    Y1 = 1.22,
    n = low ? 90 : 190;
  S.add(
    grid(low ? 6 : 9, n, (u, v) => {
      const a = u * PI * 2,
        y = mix(Y0, Y1, v),
        node = bell(((y - Y0) % 0.205) / 0.205, 0.5, 0.035),
        r = 0.0148 * mix(1.08, 0.86, v) + 0.0026 * node - 0.0022 * bell(y, 0, 0.09);
      return [cos(a) * r + 0.004 * sin(y * 2.1), y, sin(a) * r];
    }, {
      wrap: true, exact: true, k: SOFT, out: [0, null, 0],
      // 一道記號一個人：隔不等的距離刻一圈半，手握的地方磨平了
      tint: (u, v) => {
        const y = mix(Y0, Y1, v),
          i = Math.round(v * n),
          mark = (i * 7919) % 5 < 2 && abs(y) > 0.1 && (u * 9 + (i % 3)) % 9 < 5;
        return dim(POLE, mark ? 0.34 : (0.86 + 0.16 * sin(y * 40)) * (1 + 0.24 * bell(y, 0, 0.09)));
      },
    }),
  );
  S.add(tube([V(0.004 * sin(Y1 * 2.1), Y1 - 0.01, 0), V(0.004, 1.3, 0), V(0.02, 1.375, 0), V(0.066, 1.412, 0), V(0.112, 1.392, 0), V(0.128, 1.352, 0)], 0.0128, 0.0078, { seg: 18, sides: low ? 5 : 8, tint: v => dim(POLE, mix(0.8, 1.05, v)), k: SOFT }));
  S.add(put(prim(new THREE.TorusGeometry(0.0085, 0.0018, 5, 10), C.edge), T(POLE_TOP.x, POLE_TOP.y + 0.006, 0), RY(PI / 2)));
}

/* ---------- 人 ---------- */
export function buildLampBearer({ env, low = false } = {}) {
  const f = dress({
    env, low, L: LOOK, name: 'lumina', seed: 21, eyes: [0.36], wide: 0.94, scale: [0.9, 0.962, 0.93], head: [1.07, 1.015, 1.04],
    detail: 0.72,
    wear(A) {
      trousers(A, dim(COAT, 0.75));
      boots(A, lin('#322a27'), { top: 0.36, cuff: true });
      coat(A);
      sleeves(A);
      cowl(A, SCARF, { hood: false });
      hood(A);
      fur(A, low);
      for (const s of [-1, 1]) spaulder(A, s, 2);
      straps(A);
    },
    held: S => pole(S, low),
  });
  // 桿子頂端掛著一盞花燈
  const lamp = buildLamp({ env, n: low ? 18 : 28, seed: 4, metal: f.stiff });
  lamp.root.position.copy(POLE_TOP);
  f.sword.group.add(lamp.root);
  f.lamp = lamp;
  // 要送給玩家的隨身花燈：提在左手上，平時看不到
  const gift = (f.gift = buildLamp({ env, n: 18, seed: 7 })),
    hold = new THREE.Vector3();
  gift.root.visible = false;
  f.root.add(gift.root);
  const up = new THREE.Quaternion(),
    update = f.update;
  // 燈一直垂直往下掛，走路時輕輕晃
  f.update = (dt, o) => {
    update(dt, o);
    if (gift.root.visible) gift.root.position.copy(f.root.worldToLocal(f.bones.LeftHand.localToWorld(hold.set(0, -0.085, 0))));
    f.sword.group.getWorldQuaternion(up).invert();
    lamp.root.quaternion.copy(up);
    const s = f.S;
    lamp.root.rotateX(0.05 * sin(s.t * 1.7) - 0.12 * clamp(s.vz, -1, 1));
    lamp.root.rotateZ(0.04 * sin(s.t * 1.3 + 1));
  };
  const dispose = f.dispose;
  f.dispose = () => {
    lamp.dispose();
    dispose();
  };
  return f;
}
// 兜帽垂在背後，疊在毛領底下
function hood(A) {
  A.add(
    grid(cells(22, 14), cells(12, 8), (u, v) => {
      const q = (u - 0.5) * 2.5,
        t = v * PI,
        r = 0.112 * sin(t) + 0.016;
      return [sin(q) * r * 1.12, 1.418 - 0.24 * (1 - cos(t)) * 0.5, -0.088 - cos(q) * r * 0.66 - 0.026 * sin(t)];
    }, { exact: true, k: [0, 0, 0.03], out: [0, null, -0.05], tint: (u, v) => dim(COAT, mix(0.62, 1.12, folds(u, 3, 0.4)) * mix(1.1, 0.75, v)) }),
    'Chest',
  );
}
// 站著等人：右手扶著長桿，桿尾落在腳邊
export const STAND = {
  hy: 0, lean: 0, nod: 0.07, twist: 0, lx: 0.236, ly: 0.8, lz: 0.03, le: 0, rx: -0.31, ry: 1.02, rz: 0.17, re: 0.25, dx: -0.02, dy: 1, dz: 0.02,
  lfx: 0.08, lfz: 0.02, rfx: -0.085, rfz: -0.02, lfa: 0.2, rfa: -0.22,
};
void [SC, bell, reseed, plate];
