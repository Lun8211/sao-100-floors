// 北面大門前的六翼與巨劍：每一片劍羽、每一把劍怎麼排，什麼時候脫落，落在哪裡。
// 座標和 crater-plan.js 一樣，以廳心為原點，朝北為負。不碰畫面，Node 可以直接測。
//
// 巨劍是通往第 44 層那扇門的門閂，由二十三把劍用三道銅箍箍成。每打倒一個形態，外面一道箍就崩開，
// 那一層的劍彈出去，插在坑壁的岩階上。打贏以後最後一道箍斷開，剩下五把往上抽，門才露出來。
import { plinth } from './crater-plan.js';

const { sin, cos, min, max, hypot, PI } = Math;
export const HUB = { y: plinth.top, v: -41.4 };
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)),
  smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
export function dice(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// ---- 時間 ----
// 銅箍先響一聲才斷。gap 是一把接一把隔多久，air 是飛多久。
export const shed = { crack: 0.35, gap: 0.15, air: 1.55 };
// 換形態時的鏡頭，從蛋出現算起：先看蛋合起來，from 秒開始抬頭，抬到位了 snap 秒銅箍才響，to 秒低頭回到蛋上，back 秒交還給玩家。
export const glance = { from: 1, snap: 1.5, to: 3.8, back: 4.6 };
// 站得越近，頭抬得越高。d 是離巨劍多遠，傳回仰角。
export const gazeAt = (d) => clamp(Math.atan2(25, d) - 0.35 * min(1, d / 40), 0.13, 0.78);
// 打贏以後：基座沉下去，剩下的劍往上抽。四聲尺八吹完以前要做完，後面七秒全場無聲。
export const draw = { from: 1.1, to: plinth.sink, high: 17, sink: 13 };
export const landed = (n) => shed.crack + shed.gap * n + shed.air;

// ---- 巨劍 ----
// 由外到內四層，最後一層是抽上去的門閂。n 把劍，half 是半寬，y 是護手高度，arch 是中間比兩邊高多少。
const LAYERS = [
  { n: 6, half: 4.8, y: 14.6, z: 3.1, w: 1.72, long: 19.5, arch: 2 },
  { n: 6, half: 4.4, y: 21.6, z: 2.3, w: 1.8, long: 27, arch: 2 },
  { n: 6, half: 3.7, y: 28.4, z: 1.5, w: 1.86, long: 33.5, arch: 1.8 },
  { n: 5, half: 2.4, y: 34.2, z: 0.6, w: 2.1, long: 45.8, arch: 0 },
];
// 落點：前兩層插在東西兩面的岩階上，站在圍觀的人身後；第三層在大門兩側排成兩列。
const REST = [[-0.99, -1.23, -1.47, 0.99, 1.23, 1.47], [-1.11, -1.35, -1.6, 1.11, 1.35, 1.6], [-0.4, -0.31, -0.235, 0.235, 0.31, 0.4]];
export const arms = LAYERS.flatMap((o, layer) => {
  const rand = dice(61 + layer * 97),
    rr = (a, b) => a + (b - a) * rand();
  return Array.from({ length: o.n }, (_, i) => {
    const q = -1 + (2 * i) / (o.n - 1),
      a = {
        layer,
        i,
        kind: (i + layer) % 3,
        // 白的半邊靠黑翼，黑的半邊靠白翼。
        dark: q > 0,
        at: [q * o.half, HUB.y + o.y + o.arch * (1 - q * q) + rr(-0.4, 0.4), HUB.v + o.z + 0.09 * (i % 2)],
        dir: [-q * 0.045, -1, 0],
        face: [q * 0.1, 0, 1],
        w: o.w,
        long: o.long + rr(-0.8, 0.8),
        shade: rand(),
      };
    if (layer < 3) {
      const t = REST[layer][i],
        near = layer === 2,
        r = near ? 45.4 : 50.4 + 1.3 * (i % 2),
        [u, v] = [sin(t) * r, -cos(t) * r],
        [lu, lv] = near ? [0.02 * Math.sign(u), 0.03] : [rr(0.05, 0.17) * sin(t), -rr(0.05, 0.17) * cos(t)];
      // 劍尖插進岩石多深，護手離坑底多高。
      a.rest = { u, v, y: a.long - (near ? 3.4 : 4.4), lean: [lu, lv], turn: near ? 0 : t + rr(-0.5, 0.5) };
      // 靠外的先彈出去。
      a.order = near ? [2, 1, 0, 0, 1, 2][i] * 2 + (i > 2) : (i % 3) * 2 + (i > 2);
    }
    return a;
  });
});
const mix = (a, b, t) => a + (b - a) * t;
// 飛到第 t 秒時的位置和朝向。t 從銅箍響的那一刻算起，t < 0 表示還在原位。
export function flight(a, t) {
  const start = shed.crack + shed.gap * a.order,
    k = clamp((t - start) / shed.air),
    to = a.rest;
  if (t < 0 || k <= 0) return { at: a.at, dir: a.dir, face: a.face, k: 0 };
  // 先被銅箍的勁道彈開，再順著拋物線落下，最後一段垂直扎進岩石。
  const go = clamp(k / 0.82),
    apex = 9 + 3 * a.shade,
    fall = clamp((k - 0.82) / 0.18),
    hover = 7,
    p = [mix(a.at[0], to.u, 1 - (1 - go) ** 1.6), mix(a.at[1], to.y + hover, go) + apex * 4 * go * (1 - go) - hover * fall ** 2, mix(a.at[2], to.v, 1 - (1 - go) ** 1.6)],
    // 空中翻一整圈，劍尖最後朝下。
    spin = 2 * PI * smooth(go),
    way = [to.u - a.at[0], to.v - a.at[2]],
    w = hypot(...way) || 1,
    s = [way[0] / w, way[1] / w],
    lean = [mix(a.dir[0], -to.lean[0], go), mix(0, -to.lean[1], go)],
    dir = [s[0] * sin(spin) + lean[0], -cos(spin), s[1] * sin(spin) + lean[1]],
    turn = mix(0, to.turn, smooth(go)) * (a.layer === 2 ? 0 : 1);
  return { at: p, dir, face: [sin(turn), 0, cos(turn)], k };
}
export const drawn = (t) => smooth((t - draw.from) / (draw.to - draw.from));

// ---- 六翼 ----
// 翼骨的走勢，根在原點，往外上方長。
const ARM = [[1.2, 0.5], [3.6, 7.5], [7.4, 14.5], [12, 18.6], [16.8, 19.8], [20.6, 18.6]];
const LINE = (() => {
  const out = [];
  for (let i = 0; i < ARM.length - 1; i++) {
    const [a, b, c, d] = [ARM[max(0, i - 1)], ARM[i], ARM[i + 1], ARM[min(ARM.length - 1, i + 2)]];
    for (let q = 0; q < 24; q++) {
      const t = q / 24;
      out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
    }
  }
  out.push(ARM.at(-1));
  const far = [0];
  for (let i = 1; i < out.length; i++) far.push(far[i - 1] + hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { out, far };
})();
// 翼骨上走了 t 成的地方。
export function spine(t) {
  const want = clamp(t) * LINE.far.at(-1);
  let i = 1;
  while (i < LINE.far.length - 1 && LINE.far[i] < want) i++;
  const k = (want - LINE.far[i - 1]) / (LINE.far[i] - LINE.far[i - 1]),
    [x, y] = [0, 1].map((n) => mix(LINE.out[i - 1][n], LINE.out[i][n], k));
  return [x, y, (x / 24) ** 2 * 9];
}
// 上、中、下三對。at 相對於 HUB，roll 是往上抬多少，yaw 是往前收多少，open 是張開時再抬多少。
const PAIRS = [
  { at: [1.6, 11, -3.4], roll: 0.29, yaw: 0, k: 1.48, open: 0.02 },
  { at: [2.2, 9, -1.2], roll: -0.42, yaw: 0.16, k: 1.5, open: 0.12 },
  { at: [2.4, 11, 1.4], roll: -1.15, yaw: 0.34, k: 0.9, open: 0.26 },
];
// 每片翼四排羽。[片數, 從翼骨幾成, 到幾成, 根部角度, 末端角度, 最短, 最長, 寬, 離翼骨多遠, 往前彎]
const ROWS = [
  [20, 0.26, 1, -1.38, 1.12, 9, 20, 1.3, -0.5, 0.05],
  [28, 0.12, 0.99, -1.44, 0.95, 6, 12, 1.1, 0.1, 0.09],
  [28, 0.06, 0.96, -1.45, 0.55, 3.6, 6.4, 0.9, 0.55, 0.13],
  [30, 0.03, 0.93, -1.4, 0.4, 2, 3.4, 0.75, 0.95, 0.18],
];
// 一片翼的劍羽，根、朝向、寬、長都在這片翼自己的座標裡。黑翼缺了幾片，斷了幾片。
function quills(side, k, dark, seed) {
  const rand = dice(seed),
    rr = (a, b) => a + (b - a) * rand(),
    out = [];
  ROWS.forEach(([n, t0, t1, a0, a1, l0, l1, w, z, curl], row) => {
    for (let i = 0; i < n; i++) {
      const q = i / (n - 1),
        t = mix(t0, t1, q),
        p = spine(t),
        a = mix(a0, a1, q ** 1.15) + rr(-0.025, 0.025),
        gone = dark && rand() < 0.08,
        snapped = dark && rand() < 0.14 ? rr(0.55, 0.72) : 1;
      if (gone) continue;
      out.push({
        row,
        at: [side * p[0] * k, p[1] * k, p[2] * k + z + i * 0.014],
        dir: [side * cos(a), sin(a), curl * (0.4 + q)],
        face: [-side * 0.12, 0, 1],
        w: w * k * rr(0.92, 1.08),
        long: (l0 + (l1 - l0) * sin(q * PI * 0.62)) * k * rr(0.94, 1.05) * snapped,
        // 雷從翼根走到這片羽要多遠，一是翼尖。
        path: t,
        shade: rand(),
      });
    }
  });
  // 前排先畫，後排被擋住的部分不必再算。
  return out.sort((a, b) => b.row - a.row);
}
export const wings = PAIRS.flatMap((o, i) =>
  [-1, 1].map((side) => ({
    side,
    dark: side < 0,
    k: o.k,
    at: [side * o.at[0], HUB.y + o.at[1], HUB.v + o.at[2]],
    roll: side * o.roll,
    yaw: -side * o.yaw,
    open: side * o.open,
    quills: quills(side, o.k, side < 0, 1009 + i * 131 + (side > 0 ? 17 : 0)),
  })),
);
// 翼上的一點換成坑裡的座標。open 是張開了幾成。
export function reach(w, [x, y, z], open = 0) {
  const r = w.roll + w.open * open,
    a = x * cos(r) - y * sin(r),
    b = x * sin(r) + y * cos(r);
  return [w.at[0] + a * cos(w.yaw) + z * sin(w.yaw), w.at[1] + b, w.at[2] - a * sin(w.yaw) + z * cos(w.yaw)];
}
