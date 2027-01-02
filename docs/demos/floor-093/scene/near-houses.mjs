// 走近看的房子。和 castle-houses.mjs 的四種同一個外形、同一扇窗亮，換成立體的：窗凹進牆裡、門有門廊與台階、
// 屋簷有椽頭與冰柱，牆腳、簷下、石條下面有暗處。一種房子一次繪製，全部用同一個材質。
import * as THREE from 'three';
import { GL } from '../core/look.mjs';
import { tile, baked } from '../core/tile.mjs';
import { N2 } from '../core/noise.mjs';
import { inSteps } from '../core/steps.mjs';
import { abs, clamp, cos, floor, hypot, lehmer, max, min, mix, round, sin } from '../core/math.mjs';

// 這個面是什麼料：貼圖座標 v 的整數部分。小數部分是亮度（1 亮、0 暗），u 看是什麼料再決定用途
const GLASS = 0, // u：哪一扇窗 + 橫的位置；v：直的位置
  WALL = 1, // u：一層樓幾公尺 + 屋簷高度 × 1000（沒有屋簷的那一面是 0）
  ROOF = 2,
  STEEL = 3,
  TRIM = 4, // 窗框、石條、台階
  REVEAL = 5, // 窗洞的側面與窗台，窗亮的時候跟著亮。u：哪一扇窗
  WOOD = 6,
  LAMP = 7,
  ICE = 8,
  PAINT = 9; // 看不到的那幾面：照舊用畫的

const ARC = 2; // 遠一點用的那一版，尖拱一側只分兩段

// 光圖：天光、門口的晶燈、兩側的花燈各照到哪裡，由 Blender 算好存成一張圖（tools/lab/light/），四種房子共用。
// 每個面在圖上佔一塊，大小照公尺算；小零件至少兩格，一個角一格。排法只看大小，每次載入都一樣
export const SHEET = 1024;
// 光圖是照這些形狀和位置算的。改了房子、挪了位置卻沒有重算，這個數字會對不上：網頁會警告，瀏覽器檢查會沒過。重算的方法見 tools/lab/light/
const BAKED = 315599605;
export const KEEP = { patches: false }; // 只有算光的工具要每一塊的位置
const GRAIN = { wall: 7, roof: 2.5, far: 0.5 }; // 一公尺幾格。屋頂和背面照不到燈，粗一點；far：遠一點用的那一版再乘
const DARK = [GLASS, LAMP, ICE]; // 自己會亮的不查光圖
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// 一面一面加的工具。座標是「站在牆外看」的：u 往右、v 往上、n 往外；F 把它換成房子的座標
// plain：幾十公尺外用的那一版。窗洞、石縫、屋瓦和細的同一份算法，換過去才看不出來；只省掉小零件和看不到的側面
function shell(plain = false) {
  const P = [],
    N = [],
    T = [],
    I = [],
    panes = [],
    R = []; // 光圖上的每一塊：[寬, 高幾格, 四個角, 朝哪邊, [頂點, 橫的比例, 直的比例]…]
  let F = (u, v, n) => [u, v, n];
  const span = (a, b, k) => clamp(floor(hypot(...sub(a, b)) * k + 0.999) + 1, 2, 220),
    patch = (c, n, at, grain) => {
      const k = grain * (plain ? GRAIN.far : 1);
      const far = c.at(-1);
      R.push({
        w: max(span(c[0], c[1], k), c[3] ? span(c[3], c[2], k) : 2),
        h: max(span(c[0], far, k), span(c[1], c[2], k)),
        c,
        n,
        at,
      });
    };
  const B = {
    plain,
    // 換到哪一面牆：q 0 正面、1 東（+x）、2 背面、3 西；[cx, cz] 是方塊的中心，out 是那一面離中心多遠
    on(q, out, cx = 0, cz = 0) {
      const [ux, uz, nx, nz] = [
        [1, 0, 0, 1],
        [0, -1, 1, 0],
        [-1, 0, 0, -1],
        [0, 1, -1, 0],
      ][q];
      F = (u, v, n) => [cx + u * ux + (out + n) * nx, v, cz + u * uz + (out + n) * nz];
      return B;
    },
    // 三或四個點，從外面看是逆時針。s：亮度，一個數或每個點一個
    face(pts, t, k = 0, s = 1, uv = null) {
      const q = pts.map(p => F(...p)),
        n = cross(sub(q[1], q[0]), sub(q[2], q[0])),
        l = hypot(...n) || 1,
        o = P.length / 3;
      q.forEach((p, i) => {
        P.push(...p);
        N.push(n[0] / l, n[1] / l, n[2] / l);
        T.push(...(uv ? uv[i] : [k, t + 0.01 + 0.97 * clamp(Array.isArray(s) ? s[i] : s)]));
      });
      I.push(o, o + 1, o + 2);
      if (q.length > 3) I.push(o, o + 2, o + 3);
      const at = [
        [o, 0, 0],
        [o + 1, 1, 0],
        ...(q.length > 3
          ? [
              [o + 2, 1, 1],
              [o + 3, 0, 1],
            ]
          : [[o + 2, 0.5, 1]]),
      ];
      if (!DARK.includes(t))
        patch(
          q,
          n.map(x => x / l),
          at,
          t === ROOF || t === PAINT ? GRAIN.roof : GRAIN.wall - 2,
        );
    },
    // 方塊，貼著牆的那一面不做。[u, v] 是底邊中點，從 n 往外 d 公尺
    box(w, h, d, u, v, n, t, { k = 0, s = 1, low = 0.42, top = true, under = !plain, ends = !plain, back = false } = {}) {
      const [a, b, c, e, f, g] = [u - w / 2, u + w / 2, v, v + h, n, n + d];
      B.face(
        [
          [a, c, g],
          [b, c, g],
          [b, e, g],
          [a, e, g],
        ],
        t,
        k,
        [s * 0.86, s * 0.86, s, s],
      );
      if (ends) {
        B.face(
          [
            [b, c, g],
            [b, c, f],
            [b, e, f],
            [b, e, g],
          ],
          t,
          k,
          [s * 0.8, s * 0.55, s * 0.7, s],
        );
        B.face(
          [
            [a, c, f],
            [a, c, g],
            [a, e, g],
            [a, e, f],
          ],
          t,
          k,
          [s * 0.55, s * 0.8, s, s * 0.7],
        );
      }
      if (top)
        B.face(
          [
            [a, e, g],
            [b, e, g],
            [b, e, f],
            [a, e, f],
          ],
          t,
          k,
          [s, s, s * 0.75, s * 0.75],
        );
      if (under)
        B.face(
          [
            [a, c, f],
            [b, c, f],
            [b, c, g],
            [a, c, g],
          ],
          t,
          k,
          s * low,
        );
      if (back)
        B.face(
          [
            [b, c, f],
            [a, c, f],
            [a, e, f],
            [b, e, f],
          ],
          t,
          k,
          s * 0.7,
        );
    },
    // 方底的尖錐。r 是底邊的一半
    spike(r, h, u, v, n, t, { k = 0, s = 1, r1 = r } = {}) {
      const c = [
          [u - r, v, n + r1],
          [u + r, v, n + r1],
          [u + r, v, n - r1],
          [u - r, v, n - r1],
        ],
        tip = [u, v + h, n];
      for (let i = 0; i < 4; i++) B.face([c[i], c[(i + 1) % 4], tip], t, k, [s * 0.8, s * 0.8, s]);
    },
    // 兩條輪廓中間的一圈（從左下繞過尖頂到右下）：正面、外側、內側。back：外側退到哪，deep：內側退到哪
    band(outer, inner, { back = 0, front, deep, t = TRIM, tin = t, k = 0, kin = k, s = 1, dark = 0.4, side = true }) {
      for (let i = 0; i + 1 < outer.length; i++) {
        const [a, b, c, d] = [outer[i], outer[i + 1], inner[i], inner[i + 1]];
        B.face(
          [
            [...a, front],
            [...c, front],
            [...d, front],
            [...b, front],
          ],
          t,
          k,
          s,
        );
        if (side)
          B.face(
            [
              [...a, back],
              [...a, front],
              [...b, front],
              [...b, back],
            ],
            t,
            k,
            [s * 0.5, s * 0.9, s * 0.9, s * 0.5],
          );
        if (deep !== undefined)
          B.face(
            [
              [...c, front],
              [...c, deep],
              [...d, deep],
              [...d, front],
            ],
            tin,
            kin,
            [s * 0.95, s * dark, s * dark, s * 0.95],
          );
      }
    },
    // 一整面牆，挖掉窗和門
    sheet(contour, holes, n, k, s = 1) {
      const v2 = l => l.map(([x, y]) => new THREE.Vector2(x, y)),
        all = [...contour, ...holes.flat()],
        o = P.length / 3,
        f = F(0, 0, 1),
        z = F(0, 0, 0);
      all.forEach(([u, v], i) => {
        P.push(...F(u, v, n));
        N.push(...sub(f, z));
        T.push(k, WALL + 0.01 + 0.97 * (typeof s === 'function' ? s(u, v, i) : s));
      });
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v2(contour), holes.map(v2))) {
        const [p, q, r] = [all[a], all[b], all[c]],
          ccw = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0;
        I.push(o + a, o + (ccw ? b : c), o + (ccw ? c : b));
      }
      const us = contour.map(q => q[0]),
        vs = contour.map(q => q[1]),
        [u0, u1, v0, v1] = [min(...us), max(...us), min(...vs), max(...vs)];
      patch(
        [F(u0, v0, n), F(u1, v0, n), F(u1, v1, n), F(u0, v1, n)],
        sub(f, z),
        all.map(([u, v], i) => [o + i, (u - u0) / (u1 - u0), (v - v0) / (v1 - v0)]),
        GRAIN.wall,
      );
    },
    // 記下每扇窗在哪裡（房子的座標）：亮著的要有光暈
    note: (code, u, y, n, r) => panes.push({ code, at: F(u, y, n), r }),
    // 牆上給窗挖的洞
    hole: (p, n = 4) => lancet(p.u, p.a, p.y0, p.ys, p.ya, plain ? ARC : n),
    build() {
      const g = new THREE.BufferGeometry(),
        f = (a, n) => new THREE.Float32BufferAttribute(a, n);
      g.setAttribute('position', f(P, 3));
      g.setAttribute('normal', f(N, 3));
      g.setAttribute('uv', f(T, 2));
      g.setIndex(I);
      // 由高到矮排成一列一列，矮的在同一列裡往上疊。第一格留給不查光圖的面
      const L = new Float32Array((P.length / 3) * 2).fill(0.5),
        order = R.map((_, i) => i).sort((a, b) => R[b].h - R[a].h || R[b].w - R[a].w || a - b);
      let [x, y, w, h, tall] = [0, 0, 1, 1, R[order[0]].h];
      for (const i of order) {
        const r = R[i];
        if (r.w > w || h + r.h > tall) {
          [x, w, h] = [x + w, r.w, 0];
          if (x + w > SHEET) [x, y, tall] = [0, y + tall, r.h];
        }
        [r.x, r.y] = [x, y + h];
        for (const [k, a, b] of r.at) L.set([x + 0.5 + a * (r.w - 1), r.y + 0.5 + b * (r.h - 1)], k * 2);
        h += r.h;
      }
      g.setAttribute('aL', new THREE.BufferAttribute(L, 2));
      let key = 7;
      for (const r of R) {
        for (const v of [r.x, r.y, r.w, r.h]) key = stir(key, v);
        for (const p of r.c) for (const v of p) key = stir(key, round(v * 50) + 9999);
      }
      g.userData = { rows: y + tall, patches: KEEP.patches && R, panes, key };
      return g;
    },
  };
  return B;
}

// 尖拱的輪廓：左下 → 尖頂 → 右下。a 半寬、y0 窗台、ys 起拱的高度、ya 尖頂、n 一側分幾段
const lancet = (u, a, y0, ys, ya, n = 4) => {
  const c = ys + (ya - ys) * 0.632,
    L = [
      [u - a, y0],
      [u - a, ys],
    ];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    L.push([u - a * (1 - t * t), (1 - t) ** 2 * ys + 2 * (1 - t) * t * c + t * t * ya]);
  }
  return [
    ...L,
    ...L.slice(0, -1)
      .reverse()
      .map(([x, y]) => [2 * u - x, y]),
  ];
};

// 一扇窗：石框凸出牆面、窗洞凹進去、窗台積著雪。code：哪一扇（和畫的那一版同一個編號，亮的才會是同一扇）
function pane(B, { u, a, y0, ys, ya }, code, { n = 4, out = 0.13, deep = 0.27, rim = 0.15, fine = false } = {}) {
  if (B.plain) n = ARC;
  const inner = lancet(u, a, y0, ys, ya, n),
    glow = code + 0.5;
  B.band(lancet(u, a + rim, y0, ys, ya + rim * 1.5, n), inner, { front: out, deep: -deep, tin: REVEAL, kin: glow });
  // 玻璃
  const uv = ([x, y]) => [code + 0.01 + (0.98 * (x - u + a)) / (2 * a), 0.01 + (0.97 * (y - y0)) / (ya - y0)];
  for (let i = 1; i + 1 < inner.length; i++) {
    const q = [inner[0], inner[i + 1], inner[i]];
    B.face(
      q.map(p => [...p, -deep]),
      GLASS,
      0,
      1,
      q.map(uv),
    );
  }
  B.note(code, u, (y0 + ya) / 2, 0, (ya - y0) * 0.75);
  // 窗台：往外伸、下面有兩塊托石
  const w = 2 * a + rim * 2 + 0.16,
    [l, r, f, b] = [u - w / 2, u + w / 2, out + 0.2, y0 - 0.14];
  B.face(
    [
      [l, y0, f],
      [r, y0, f],
      [r, y0 + 0.03, -deep],
      [l, y0 + 0.03, -deep],
    ],
    REVEAL,
    glow,
    [1, 1, 0.5, 0.5],
  );
  B.face(
    [
      [l, b, f],
      [r, b, f],
      [r, y0, f],
      [l, y0, f],
    ],
    TRIM,
    0.3,
    [0.7, 0.7, 1, 1],
  );
  if (!B.plain) {
    B.face(
      [
        [l, b, 0],
        [r, b, 0],
        [r, b, f],
        [l, b, f],
      ],
      TRIM,
      0.3,
      0.3,
    );
    B.face(
      [
        [r, b, f],
        [r, b, 0],
        [r, y0, 0],
        [r, y0, f],
      ],
      TRIM,
      0.3,
      [0.6, 0.4, 0.6, 0.9],
    );
    B.face(
      [
        [l, b, 0],
        [l, b, f],
        [l, y0, f],
        [l, y0, 0],
      ],
      TRIM,
      0.3,
      [0.4, 0.6, 0.9, 0.6],
    );
  }
  if (!fine) return;
  if (!B.plain) for (const e of [-1, 1]) B.box(0.14, 0.2, 0.16, u + e * (a - 0.02), b - 0.2, 0, TRIM, { s: 0.7, top: false });
  // 中間一根石柱，分成兩個小尖拱，上面一顆菱形
  const g = -deep + 0.02,
    half = a / 2,
    y1 = mix(ys, ya, 0.42);
  B.box(0.075, ys - y0, 0.1, u, y0, g, REVEAL, { k: glow, top: false, under: false });
  for (const e of [-1, 1])
    B.band(
      lancet(u + e * half, half, ys - 0.05, ys, y1, 3).slice(1, -1),
      lancet(u + e * half, half - 0.055, ys - 0.05, ys, y1 - 0.08, 3).slice(1, -1),
      { back: g, front: g + 0.09, deep: B.plain ? undefined : g, tin: REVEAL, t: REVEAL, k: glow, dark: 0.6, side: !B.plain },
    );
  const [cy, d] = [mix(y1, ya, 0.42), min(0.17, (ya - y1) * 0.42)];
  B.band(
    [
      [u, cy - d],
      [u - d, cy],
      [u, cy + d],
      [u + d, cy],
      [u, cy - d],
    ],
    [
      [u, cy - d + 0.07],
      [u - d + 0.07, cy],
      [u, cy + d - 0.07],
      [u + d - 0.07, cy],
      [u, cy - d + 0.07],
    ],
    { back: g, front: g + 0.09, deep: B.plain ? undefined : g, t: REVEAL, k: glow, dark: 0.6, side: !B.plain },
  );
}

// 一面牆上的窗：照畫的那一版的格子。cols × rows 格，每格兩欄兩排。回傳 [窗, 編號]
const grid = ({ w, h, nx, ny, id }) => {
  const W = w / nx,
    H = h / ny,
    list = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      for (const cx of [0, 1])
        for (const cy of [0, 1]) {
          const y = H * (j + cy * 0.5);
          list.push([
            {
              u: -w / 2 + W * (i + 0.25 + 0.5 * cx), a: W * 0.1094, y0: y + H * 0.0625, ys: y + H * 0.2578, ya: y + H * 0.4063,
              row: j * 2 + cy, col: i * 2 + cx,
            },
            id(i, j) * 4 + cx * 2 + cy,
          ]);
        }
  return list;
};
// 畫的那一版怎麼編號：一格一格數，先正面背面、再兩側（castle-houses.mjs 的 wall）
const ids = (from, nx, nz) => (q, i, j) =>
  (from + j * 2 * (nx + nz) + (q % 2 ? 2 * nx + 2 * i + (q === 1 ? 1 : 2) : 2 * i + (q ? 2 : 1))) % 61;

// 哪一扇窗亮著：用整數算。每一種顯示卡、和存進地面光圖的那一份，都要是同一扇
const stir = (a, b) => {
  let h = Math.imul(a, 374761393) + Math.imul(b, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};
const STIR =
  'uint stir(uint a, uint b){ uint h = a * 374761393u + b * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16); }';
export const windowPick = (code, x, z) =>
  (stir(code, stir(floor(x * 4 + 0.5) + 4096, floor(z * 4 + 0.5) + 4096)) & 65535) / 65535;

const DOOR = { u: 0, a: 0.8, y0: 0, ys: 1.7, ya: 2.75 };

// 門：凹進牆裡的木門、台階、有小屋頂的門廊。half：門廊的半寬
function porch(B, half) {
  const { a, ys, ya } = DOOR,
    fine = !B.plain,
    arc = fine ? 5 : ARC,
    inner = lancet(0, a, 0, ys, ya, arc),
    deep = 0.34;
  B.band(lancet(0, a + 0.2, 0, ys, ya + 0.3, arc), inner, { front: 0.14, deep: -deep, k: 0.2, dark: 0.3 });
  if (fine) B.band(lancet(0, a + 0.07, 0, ys, ya + 0.1, arc), inner, { front: 0.2, k: 0.7 });
  for (let i = 1; i + 1 < inner.length; i++)
    B.face(
      [inner[0], inner[i + 1], inner[i]].map(p => [...p, -deep]),
      WOOD,
      0,
      0.8,
    );
  for (const y of [0.5, 1.25, 1.95]) B.box(a * 1.8, 0.09, 0.03, 0, y, -deep, STEEL, { k: 0.5, under: false });
  if (fine) B.box(0.09, 0.26, 0.06, a * 0.55, 1.05, -deep, STEEL, { k: 1 });
  // 台階
  const D = 1.12;
  B.box(half * 2 + 0.5, 0.15, D + 0.14, 0, 0, 0, TRIM, { k: 1, under: false, ends: true });
  B.box(half * 2 + 0.1, 0.15, D - 0.24, 0, 0.15, 0, TRIM, { k: 1, under: false, ends: true });
  // 兩根柱子：柱腳、柱身、柱頭
  const px = half - 0.12,
    pz = D - 0.34,
    top = 2.52;
  for (const e of [-1, 1]) {
    B.box(0.3, 0.24, 0.3, e * px, 0.3, pz - 0.15, STEEL, { back: fine, under: false, ends: true });
    B.box(0.15, top - 0.54, 0.15, e * px, 0.54, pz - 0.075, STEEL, { back: fine, top: false, under: false, ends: true });
    B.box(0.28, 0.16, 0.28, e * px, top, pz - 0.14, STEEL, { back: fine, ends: true });
    // 柱頭到牆的橫樑
    B.box(0.12, 0.16, pz, e * px, top + 0.02, 0, STEEL, { top: false, ends: true });
  }
  // 正面的尖拱：柱子之間
  B.band(
    lancet(0, px + 0.02, top - 0.75, top - 0.72, top + 0.62, arc),
    lancet(0, px - 0.09, top - 0.75, top - 0.72, top + 0.44, arc),
    { back: pz - 0.05, front: pz + 0.05, deep: pz - 0.05, t: STEEL, dark: 0.7 },
  );
  // 小屋頂：兩片斜面、前緣的飾板、尖頂
  const y = top + 0.2,
    rise = half * 1.05,
    ov = 0.16,
    w = half + ov,
    drop = (ov * rise) / half,
    f = D + 0.02,
    th = 0.09;
  for (const e of [-1, 1]) {
    const R = [0, y + rise],
      E = [e * w, y - drop],
      q = (p, n, dy = 0) => [p[0], p[1] + dy, n],
      go = (l, t, k, s) => B.face(e > 0 ? l : [...l].reverse(), t, k, e > 0 || !Array.isArray(s) ? s : [...s].reverse());
    go([q(E, f, th), q(E, 0, th), q(R, 0, th), q(R, f, th)], ROOF, 1, [1, 0.7, 0.7, 1]);
    go([q(E, 0), q(E, f), q(R, f), q(R, 0)], STEEL, 0.4, 0.3);
    go([q(E, f), q(E, 0), q(E, 0, th), q(E, f, th)], STEEL, 0.4, 0.9);
    // 前緣：下緣再垂一點，像飾板
    go([q(E, f, -0.12), q(E, f, th), q(R, f, th), q(R, f, -0.2)], STEEL, 0.8, 1);
  }
  B.spike(0.07, 0.62, 0, y + rise + 0.02, f - 0.08, STEEL);
  if (fine) B.box(0.2, 0.05, 0.05, 0, y + rise + 0.24, f - 0.105, STEEL, { back: true });
  // 門廊的山牆：一片淺色的石板，上面掛著晶燈
  B.face(
    [
      [-half * 0.97, y, pz],
      [half * 0.97, y, pz],
      [0, y + rise * 0.97, pz],
    ],
    TRIM,
    0.1,
    [0.5, 0.5, 0.9],
  );
  for (let i = 0; i < 5; i++) {
    const at = (r, a) => [r * sin(a + i * 1.2566), top + 0.66 + rise * 0.17 + r * cos(a + i * 1.2566), pz + 0.02],
      R = rise * 0.17,
      l = [at(R * 0.68, -0.5), at(R, -0.17), at(R * 0.84, 0), at(R, 0.17), at(R * 0.68, 0.5)];
    for (let j = 0; j < 4; j++) B.face([at(R * 0.12, 0), l[j + 1], l[j]], ICE, 0, 0.8);
  }
  if (fine) B.box(0.02, 0.24, 0.02, 0, top + 0.1, 0.52, STEEL, { back: true });
  B.spike(0.075, 0.13, 0, top - 0.01, 0.53, LAMP);
  B.face(
    [
      [-0.075, top - 0.01, 0.605],
      [0, top - 0.2, 0.53],
      [0.075, top - 0.01, 0.605],
    ],
    LAMP,
  );
  B.face(
    [
      [0.075, top - 0.01, 0.605],
      [0, top - 0.2, 0.53],
      [0.075, top - 0.01, 0.455],
    ],
    LAMP,
  );
  B.face(
    [
      [0.075, top - 0.01, 0.455],
      [0, top - 0.2, 0.53],
      [-0.075, top - 0.01, 0.455],
    ],
    LAMP,
  );
  B.face(
    [
      [-0.075, top - 0.01, 0.455],
      [0, top - 0.2, 0.53],
      [-0.075, top - 0.01, 0.605],
    ],
    LAMP,
  );
}

// 斜屋頂。on(0) 的方向看出去是山牆；span 跨幾公尺、long 屋脊多長、rise 多高、y 從哪裡開始
function roof(B, rnd, q, { span, long, rise, y, over = 0.5 }) {
  const w = span / 2 + over,
    drop = (over * rise) / (span / 2),
    len = hypot(span / 2, rise),
    [nu, nv] = [(rise / len) * 0.11, (span / 2 / len) * 0.11], // 屋面厚度的一半
    L = long / 2 + over;
  B.on(q, 0);
  for (const e of [-1, 1]) {
    const go = (l, t, k, s) => B.face(e > 0 ? l : [...l].reverse(), t, k, Array.isArray(s) && e < 0 ? [...s].reverse() : s),
      R = [0, y + rise],
      E = [e * w, y - drop],
      up = (p, n) => [p[0] + e * nu, p[1] + nv, n],
      dn = (p, n) => [p[0] - e * nu, p[1] - nv, n];
    go([up(E, L), up(E, -L), up(R, -L), up(R, L)], ROOF, 0, 1);
    go([dn(E, -L), dn(E, L), dn(R, L), dn(R, -L)], WOOD, 0, [0.9, 0.9, 0.7, 0.7]);
    go([dn(E, L), dn(E, -L), up(E, -L), up(E, L)], STEEL, 0.2, 0.8);
    // 山牆前後的飾板，下緣比屋面低一截；上緣一排小尖角
    for (const f of [1, -1]) {
      const n = f * L,
        c = [[E[0] - e * nu * 2.6, E[1] - nv * 2.6, n], [...up(E, n)], [...up(R, n)], [0, R[1] - 0.42, n]];
      (f > 0 ? go : (l, ...r) => go([...l].reverse(), ...r))([c[0], c[1], c[2], c[3]], STEEL, 0.7, 0.95);
      if (f > 0 && !B.plain)
        for (let i = 1; i < 8; i++) {
          const t = i / 8;
          B.spike(0.055, 0.24, mix(E[0], R[0], t) + e * nu, mix(E[1], R[1], t) + nv - 0.03, n - 0.05, STEEL);
        }
    }
    // 椽頭：從牆伸到屋簷，一根一根
    const side = e > 0 ? (q + 1) % 4 : (q + 3) % 4,
      m = round(long / 0.85);
    B.on(side, span / 2);
    for (let i = 0; i < m && !B.plain; i++) {
      const u = -long / 2 + (long * (i + 0.5)) / m;
      const [a, b, o, d0] = [u - 0.06, u + 0.06, over * 0.94, y - nv - 0.02],
        d1 = d0 - drop * 0.94;
      B.face(
        [
          [a, d0 - 0.24, 0],
          [a, d1 - 0.13, o],
          [a, d1, o],
          [a, d0, 0],
        ],
        WOOD,
        i,
        0.5,
      );
      B.face(
        [
          [b, d1 - 0.13, o],
          [b, d0 - 0.24, 0],
          [b, d0, 0],
          [b, d1, o],
        ],
        WOOD,
        i,
        0.5,
      );
      B.face(
        [
          [a, d0 - 0.24, 0],
          [b, d0 - 0.24, 0],
          [b, d1 - 0.13, o],
          [a, d1 - 0.13, o],
        ],
        WOOD,
        i,
        0.3,
      );
      B.face(
        [
          [a, d1 - 0.13, o],
          [b, d1 - 0.13, o],
          [b, d1, o],
          [a, d1, o],
        ],
        WOOD,
        i,
        0.8,
      );
    }
    // 簷下的石條、天溝、冰柱
    B.box(long, 0.14, 0.12, 0, y - 0.34, 0, TRIM, { k: 0.5, s: 0.55 });
    B.box(long + over * 2, 0.11, 0.1, 0, y - drop - nv - 0.09, over - 0.02, STEEL, { k: 0.1, s: 0.9 });
    for (let u = -long / 2; u < long / 2 && !B.plain; u += 0.16 + rnd() * 0.5) {
      const h = 0.1 + rnd() ** 2.2 * 0.62,
        r = 0.018 + h * 0.035;
      const [v, n] = [y - drop - nv - 0.08, over + 0.04];
      B.face(
        [
          [u - r, v, n],
          [u, v - h, n],
          [u + r, v, n],
        ],
        ICE,
      );
      B.face(
        [
          [u + r, v, n],
          [u, v - h, n],
          [u, v, n - r * 1.6],
        ],
        ICE,
      );
      B.face(
        [
          [u, v, n - r * 1.6],
          [u, v - h, n],
          [u - r, v, n],
        ],
        ICE,
      );
    }
    B.on(q, 0);
  }
  // 屋脊：一道樑，上面一排小尖角，兩頭是長尖
  const r = y + rise;
  B.box(0.24, 0.42, L * 2 + 0.1, 0, r - 0.12, -L - 0.05, STEEL, { k: 0.3, under: false, back: true });
  for (let n = -L + 0.5; n < L - 0.3; n += 0.62) B.spike(0.05, 0.26, 0, r + 0.29, n, STEEL);
  for (const f of [-1, 1]) {
    B.spike(0.11, 1.25, 0, r + 0.28, f * (L - 0.1), STEEL);
    B.box(0.34, 0.06, 0.06, 0, r + 0.68, f * (L - 0.1) - 0.03, STEEL, { back: true });
  }
}
// 山牆：靠屋面的那一帶比較暗，中間一扇小窗
function gable(B, { w, rise, y, code, small = 1 }) {
  const e = 1.05,
    f = (e * rise) / (w / 2),
    [A, C, M] = [
      [-w / 2, y],
      [w / 2, y],
      [0, y + rise],
    ],
    [a, c, m] = [
      [-w / 2 + e, y],
      [w / 2 - e, y],
      [0, y + rise - f],
    ],
    win = { u: 0, a: 0.46 * small, y0: y + 0.75, ys: y + 0.75 + 1.05 * small, ya: y + 0.75 + 1.85 * small },
    z = l => l.map(p => [...p, 0]);
  B.face(z([A, a, m, M]), WALL, 0, [0.45, 1, 1, 0.3]);
  B.face(z([c, C, M, m]), WALL, 0, [1, 0.45, 0.3, 1]);
  B.sheet([a, c, m], code === null ? [] : [B.hole(win)], 0, 0);
  if (code !== null) pane(B, win, code, { fine: small > 0.9 });
}
// 牆角的扶壁：下半截比較寬，中間斜著收進去，頂上是小尖塔
function buttress(B, x, z, h, { r = 0.275, wide = 0.4, tip = 1.8 } = {}) {
  const y = h * 0.4;
  for (let q = 0; q < 4; q++) {
    B.on(q, 0, x, z);
    const f = (a, v0, v1, b = a, s = [0.55, 0.55, 1, 1]) =>
      B.face(
        [
          [-a, v0, a],
          [a, v0, a],
          [b, v1, b],
          [-b, v1, b],
        ],
        STEEL,
        0.6,
        s,
      );
    f(wide, y, y + 0.34, r);
    f(r, y + 0.34, h + 0.35, r, [0.9, 0.9, 1, 1]);
    if (B.plain) {
      f(wide, 0, y, wide, [0.6, 0.6, 1, 1]);
      f(r + 0.1, h + 0.35, h + 0.72);
      continue;
    }
    f(wide + 0.07, 0, 0.3);
    f(wide + 0.07, 0.3, 0.38, wide);
    f(wide, 0.38, y, wide, [0.8, 0.8, 1, 1]);
    f(r, h + 0.35, h + 0.47, r + 0.1, [0.5, 0.5, 0.5, 0.5]);
    f(r + 0.1, h + 0.47, h + 0.66, r + 0.1, [0.9, 0.9, 1, 1]);
    f(r + 0.1, h + 0.66, h + 0.72, r - 0.04);
  }
  B.on(0, 0, x, z).spike(r - 0.02, tip, 0, h + 0.72, 0, STEEL);
}
// 沿著一面牆的石條，上面積霜
const course = (B, w, v, { h = 0.17, out = 0.13, u = 0, s = 1 } = {}) => B.box(w, h, out, u, v - h / 2, 0, TRIM, { k: 0.5, s });
// 牆腳的一圈墊石
const plinth = (B, w, h, u = 0) => {
  B.face(
    [
      [u - w / 2, 0, 0.16],
      [u + w / 2, 0, 0.16],
      [u + w / 2, h, 0.16],
      [u - w / 2, h, 0.16],
    ],
    TRIM,
    0.2,
    [0.25, 0.25, 0.75, 0.75],
  );
  B.face(
    [
      [u - w / 2, h, 0.16],
      [u + w / 2, h, 0.16],
      [u + w / 2, h + 0.06, 0],
      [u - w / 2, h + 0.06, 0],
    ],
    TRIM,
    0.2,
    [0.9, 0.9, 0.55, 0.55],
  );
};
// 照舊用畫的那一面
function painted(B, { w, h, nx, ny, id, y = 0, u = 0 }) {
  const [W, H] = [w / nx, h / ny];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const [a, b, c, d, k] = [u - w / 2 + W * i, u - w / 2 + W * (i + 1), y + H * j, y + H * (j + 1), id(i, j)];
      B.face(
        [
          [a, c, 0],
          [b, c, 0],
          [b, d, 0],
          [a, d, 0],
        ],
        PAINT,
        0,
        1,
        [
          [k, 9.5],
          [k + 0.5, 9.5],
          [k + 0.5, 9.9995],
          [k, 9.9995],
        ],
      );
    }
}

// 一棟的主體。w、h、d 和 castle-houses.mjs 的 KINDS 一樣；nx、ny、nz 是那邊切成幾格
function body(B, rnd, { w, h, d, nx, ny, nz, rise, along = 'z', half, hide = () => false, bare = () => false }) {
  const id = ids(0, nx, nz),
    row = h / ny / 2, // 一層樓
    base = min(0.2, (h / ny) * 0.0625 - 0.16);
  for (const q of [0, 1, 3]) {
    const wide = q ? d : w,
      n = q ? nz : nx,
      eave = (along === 'z') === (q % 2 === 1),
      wins = grid({ w: wide, h, nx: n, ny, id: (i, j) => id(q, i, j) }).filter(([p]) => !hide(p, q));
    B.on(q, (q ? w : d) / 2);
    const k = row + (eave ? round(h * 10) * 100 : 0),
      holes = wins.map(([p]) => B.hole(p));
    if (q === 0) holes.push(B.hole({ ...DOOR, y0: 0.001 }, 5));
    B.sheet(
      [
        [-wide / 2, 0],
        [wide / 2, 0],
        [wide / 2, h],
        [-wide / 2, h],
      ],
      holes,
      0,
      k,
    );
    for (const [p, c] of wins) pane(B, p, c, { fine: q === 0 && p.a > 0.5 });
    for (let y = row; y < h - 0.5; y += row) {
      // 正面第一道石條遇到門廊的屋頂要斷開
      if (q === 0 && y < 2.75 + half * 1.05) {
        const gap = half + 0.2;
        for (const e of [-1, 1]) course(B, wide / 2 - gap, y, { u: e * (gap + (wide / 2 - gap) / 2) });
      } else course(B, wide, y);
    }
    if (!eave) course(B, wide + 0.1, h, { h: 0.24, out: 0.17 });
    if (base > 0.05)
      if (q === 0)
        for (const e of [-1, 1]) plinth(B, wide / 2 - half - 0.25, base, e * (half + 0.25 + (wide / 2 - half - 0.25) / 2));
      else plinth(B, wide, base);
  }
  B.on(2, d / 2);
  painted(B, { w, h, nx, ny, id: (i, j) => id(2, i, j) });
  for (const x of [-1, 1]) for (const z of [-1, 1]) if (!bare(x, z)) buttress(B, (x * w) / 2, (z * d) / 2, h);
  roof(B, rnd, along === 'z' ? 0 : 1, { span: along === 'z' ? w : d, long: along === 'z' ? d : w, rise, y: h });
  for (const q of along === 'z' ? [0, 2] : [1, 3]) {
    B.on(q, (q % 2 ? w : d) / 2);
    gable(B, { w: q % 2 ? d : w, rise, y: h, code: q === 2 ? null : 240 + q });
  }
  B.on(0, d / 2);
  porch(B, half);
}

const KINDS = [
  (B, rnd) => body(B, rnd, { w: 9, h: 10, d: 9, nx: 1, ny: 2, nz: 1, rise: 7.6, half: 1.12 }),
  (B, rnd) => {
    // 長屋：門兩旁的窗讓給門廊；屋簷上兩座小角樓
    body(B, rnd, {
      w: 13, h: 7, d: 9, nx: 2, ny: 1, nz: 1, rise: 5.6, along: 'x', half: 1.5,
      hide: (p, q) => q === 0 && p.row === 0 && abs(p.u) < 2,
    });
    for (const [i, x] of [-3.6, 3.6].entries()) {
      const id = ids(6 + i * 4, 1, 1),
        [w, h, d, y] = [2.4, 2.6, 2, 7.2];
      for (const q of [0, 1, 3]) {
        B.on(q, (q ? w : d) / 2, x, 3.7);
        const wide = q ? d : w,
          wins = [-1, 1].map((e, c) => [
            { u: e * wide * 0.23, a: wide * 0.135, y0: y + 0.5, ys: y + 1.41, ya: y + 2.1 },
            id(q, 0, 0) * 4 + c * 2,
          ]);
        B.sheet(
          [
            [-wide / 2, y - 0.4],
            [wide / 2, y - 0.4],
            [wide / 2, y + h],
            [-wide / 2, y + h],
          ],
          wins.map(([p]) => B.hole(p)),
          0,
          0,
          (u, v) => (v > y + h - 0.2 ? 0.5 : 1),
        );
        for (const [p, c] of wins) pane(B, p, c, { rim: 0.09, out: 0.09, deep: 0.18, n: 3 });
        course(B, wide + 0.2, y + h - 0.05, { h: 0.2, out: 0.14 });
      }
      for (const e of [-1, 1]) B.on(0, 1, x, 3.7).box(0.2, h + 0.4, 0.16, e * 1.2, y - 0.4, -0.08, STEEL);
      cap(B, x, 3.7, y + h, 1.34, 3.4);
    }
  },
  (B, rnd) => {
    // 塔屋：正面左邊一座方塔，蓋住那一欄的窗
    body(B, rnd, {
      w: 9, h: 9, d: 9, nx: 1, ny: 1, nz: 1, rise: 6, half: 1.12,
      hide: (p, q) => (q === 0 && p.u < 0) || (q === 3 && p.u > 0),
      bare: (x, z) => x < 0 && z > 0,
    });
    const id = ids(4, 1, 1),
      [x, z, w, h] = [-3.6, 3.2, 3.8, 16];
    for (const q of [0, 1, 3]) {
      B.on(q, w / 2, x, z);
      const from = q ? 8.6 : 0, // 兩側下面被房子擋住
        wins = grid({ w, h, nx: 1, ny: 3, id: (i, j) => id(q, i, j) }).filter(([p]) => p.y0 > from);
      B.sheet(
        [
          [-w / 2, 0],
          [w / 2, 0],
          [w / 2, h],
          [-w / 2, h],
        ],
        wins.map(([p]) => B.hole(p, q ? 3 : 4)),
        0,
        h / 6 + round(h * 10) * 100,
      );
      // 玻璃只凹 0.11 公尺：隔壁那棟的扶壁會伸進塔裡，再深就會從窗洞露出來
      for (const [p, c] of wins) pane(B, p, c, { n: q ? 3 : 4, rim: 0.11, out: 0.12, deep: 0.11 });
      for (let i = 1; i < 6; i++) course(B, w, (h / 6) * i, { h: 0.14, out: 0.11 });
      if (!q) plinth(B, w, 0.16);
      // 塔頂往外挑的托石
      for (let i = 0; i < 6; i++)
        B.box(0.26, 0.42, 0.34, -w / 2 + (w * (i + 0.5)) / 6, h - 0.42, 0, TRIM, { k: 0.4, s: 0.6, top: false });
    }
    B.on(2, w / 2, x, z);
    painted(B, { w, h, nx: 1, ny: 3, id: (i, j) => id(2, i, j) });
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        for (let q = 0; q < 4; q++)
          B.on(q, 0, x + (a * w) / 2, z + (b * w) / 2).face(
            [
              [-0.17, 0, 0.17],
              [0.17, 0, 0.17],
              [0.17, h, 0.17],
              [-0.17, h, 0.17],
            ],
            STEEL,
            0.6,
            [0.35, 0.35, 0.8, 0.8],
          );
    for (let q = 0; q < 4; q++) B.on(q, 0, x, z).box(4.6, 0.5, 2.3, 0, h, 0, TRIM, { k: 0.3, top: q === 0, under: false });
    B.on(0, 0, x, z).face(
      [
        [-2.3, h, -2.3],
        [2.3, h, -2.3],
        [2.3, h, 2.3],
        [-2.3, h, 2.3],
      ],
      TRIM,
      0.3,
      0.3,
    );
    for (const a of [-1, 1])
      for (const b of [-1, 1]) B.on(0, 0, x + a * 2.05, z + b * 2.05).spike(0.2, 1.5, 0, h + 0.5, 0, STEEL);
    cap(B, x, z, h + 0.5, 2.26, 8.5);
  },
  (B, rnd) =>
    body(B, rnd, {
      w: 10, h: 6.4, d: 8, nx: 2, ny: 1, nz: 1, rise: 7, half: 1.5,
      hide: (p, q) => q === 0 && p.row === 0 && abs(p.u) < 2,
    }),
];
// 四角的尖頂：屋簷往外挑、四條稜各一條鋼、頂上一根長尖
function cap(B, x, z, y, r, h) {
  for (let q = 0; q < 4; q++) {
    B.on(q, 0, x, z);
    B.face(
      [
        [-r, y, r],
        [r, y, r],
        [0, y + h, 0],
      ],
      ROOF,
      0,
      [0.9, 0.9, 1],
    );
    B.face(
      [
        [r - 0.09, y - 0.02, r + 0.03],
        [r + 0.03, y - 0.02, r + 0.03],
        [0, y + h + 0.05, 0],
      ],
      STEEL,
      0.5,
    );
    B.face(
      [
        [-r - 0.03, y - 0.02, r + 0.03],
        [-r + 0.09, y - 0.02, r + 0.03],
        [0, y + h + 0.05, 0],
      ],
      STEEL,
      0.5,
    );
    B.face(
      [
        [r, y, -r],
        [r, y, r],
        [-r, y, r],
        [-r, y, -r],
      ],
      STEEL,
      0,
      0.3,
    );
  }
  B.on(0, 0, x, z).spike(0.09, 1.5, 0, y + h - 0.25, 0, STEEL);
}

// 花燈掛在哪裡：窗和門中間沒有牆的那兩種，移到窗和牆角中間。回傳 [往右幾公尺, 往外幾公尺]
export const lampsOf = k =>
  [
    [
      [-3.8, 0.3],
      [3.8, 0.3],
    ],
    [
      [-2.5, 0.3],
      [2.5, 0.3],
    ],
    [
      [-3.6, 0.9],
      [3.8, 0.3],
    ],
    [
      [-2.4, 0.3],
      [2.4, 0.3],
    ],
  ][k];

// 光的比例。天光壓低、燈拉高，才分得出哪裡亮哪裡暗
export const LIT = {
  uLit: { value: new THREE.Vector4(0.74, 5, 5.5, 0.03) }, // 天光、門口的晶燈、花燈、最暗的地方留多少（平方）
  uRoad: { value: new THREE.Vector4(0.62, 8, 8, 0) }, // 路面：天光、冷光（晶燈、路燈、窗）、花燈
};
// 材質：石牆、屋瓦、鋼板用城裡原本的圖，窗格、木板、光都是算的。
// 整面都一樣的（什麼料、哪扇窗亮、貼圖從哪一面貼）在頂點算好，像素只查圖；一個畫面有兩百萬個像素，差很多。
// 不用 flat：Mac 的瀏覽器每次繪製要先把索引重排一遍，比省下來的還貴。
export function nearMaterial({ mats, dawn, facade, glow }) {
  const wall = tile('wall'),
    roofs = tile('roof'),
    plate = tile('plate'),
    bake = baked('light'),
    blue = dawn ? 'vec3(1., .515, .156)' : 'vec3(.231, .515, 1.)',
    // 有光圖的時候，亮的和暗的分開，和照在地上的那一份（bake.py 的 windows）同一套
    pick = dawn
      ? 'mix(.12, 1.2, step(.3, pick)) * 1.5'
      : bake
        ? '(pick < .5 ? .07 + .1 * pick : pick < .62 ? .34 : .95 + .5 * (pick - .62) / .38)'
        : 'mix(.05, 1.15, smoothstep(.42, .95, pick)) * 1.15',
    m = mats.emit(
      mats.std('#ffffff', { roughness: 0.86, metalness: 0.08 }),
      `{
    float T = floor(vT + .5), sh = clamp((fract(vUv.y) - .01) / .97, 0., 1.), away = length(vViewPosition), rim = 1., cold = .85, bump = 0., fine = 1.6, edge = 0., lit = abs(vLit), front = fract(vColor.g) * 10.; vec3 flat0 = normal;
    float ny = dot(normal, viewMatrix[1].xyz), up = smoothstep(.3, .85, ny);
    vec3 c = vec3(.1), light = vec3(0.), tone = mix(vec3(.72, .74, .8), vec3(1.12, 1.04, 1.1), vSeed);
    if (T == 1.) {
      // 石牆：vLit 是一層樓幾公尺，vUv.x 是屋簷多高；牆腳、石條下面、屋簷下面暗
      ${wall ? 'c = texture2D(uSkin, vSt).rgb * tone; bump = .22;' : 'c = vec3(.024, .031, .058) * tone;'}
      float gap = lit > 0. ? (1. - fract(vP.y / lit)) * lit : 9.;
      ${bake ? '' : `sh *= mix(.22, 1., smoothstep(-.1, 1.7, vP.y)) * mix(.42, 1., smoothstep(.06, .5, gap)); if (vUv.x > 0.) sh *= mix(1., .3, smoothstep(vUv.x - 1.7, vUv.x - .35, vP.y));`}
    } else if (T == 9.) {
      // 背面：和 castle-houses.mjs 的 houseMat 一樣
      c = texture2D(uFacade, vUv).rgb * tone * mix(.72, 1., smoothstep(0., 5., vW.y)); light = texture2D(uGlow, vUv).rgb;
      if (light.b + light.r > .01) { vec2 cell = floor(fract(vUv) * 4.); float pick = h2(vec2(floor(vUv.x) * 3.7 + cell.x, cell.y + vSeed * 91.)); light *= (${pick}) * mix(1., .45, smoothstep(.55, .95, 1. - abs(dot(normal, vViewPosition)) / away)); } // 斜著看，細版的窗會被窗洞擋住
      sh = 1.;
    } else if (T == 0.) {
      vec2 f = vec2(fract(vUv.x), sh), a = vec2(vSt.x / .25 + vSt.y / .36, vSt.x / .25 - vSt.y / .36), w = fwidth(a), d = .5 - abs(fract(a) - .5);
      float lead = max(1. - smoothstep(.045, .045 + max(w.x, .012), d.x), 1. - smoothstep(.045, .045 + max(w.y, .012), d.y)); lead = mix(lead, .2, smoothstep(.25, .7, max(w.x, w.y)));
      // 離窗洞的邊多遠（0 在邊上、1 在中間）：邊上一圈鉛條，靠邊暗一點
      float t = (1.264 - sqrt(max(0., 1.5977 - 1.056 * clamp((f.y - .568) / .432, 0., 1.)))) / .528, e = min(1. - t * t - abs(f.x * 2. - 1.), f.y * 2.2);
      vec3 g = mix(${blue}, ${dawn ? 'vec3(.188, .061, .021)' : 'vec3(.018, .042, .305)'}, pow(f.y, .75));
      if (vLit < 0.) g = mix(g, vec3(1., .40, .61), .95 * clamp(1. - length(vec2((f.x - .25) / .607, (f.y - .068) / .386)), 0., 1.));
      g *= (.8 + .4 * h2(floor(a) + floor(vUv.x))) * mix(.45, 1., smoothstep(.05, .5, e)); lead = max(lead, 1. - smoothstep(.05, .08, e));${bake ? ' if (lit > .3) { vec2 o = (f - vec2(.5, .66)) * vec2(1.5, 1.); g *= .72 + 1.1 * exp(-dot(o, o) * 9.); }' : ''}
      c = (mix(vec3(.004, .007, .022), vec3(.008, .014, .055), 1. - f.y) + .012) * (1. - lead * .7); light = g * lit * (1. - lead); roughnessFactor = .3; cold = 0.; rim = .35; sh = 1.;
    } else if (T == 2.) {
      ${roofs ? 'c = texture2D(uRoof, vSt).rgb * tone; bump = .3; edge = clamp(dot(c, vec3(.4)) * 2.4 - .14, -.12, .2);' : 'c = vec3(.012, .015, .03);'}
      if (vUv.x > .5) { fine = 3.; cold = .5; }
    } else if (T == 3.) {
      ${plate ? 'c = texture2D(uPlate, vSt).rgb * .8; bump = .1;' : 'c = vec3(.02, .024, .036);'}
      metalnessFactor = .5; roughnessFactor = .72; rim = 1.8; ${bake ? '' : 'sh *= mix(.35, 1., smoothstep(-.1, 1.3, vP.y));'}
    } else if (T < 5.5) {
      // 窗框、石條、台階：淺一階的石頭，用石牆那張圖縮小的紋路。台階（u = 1）掃過雪；窗洞的側面跟著窗亮
      c = vec3(.078, .098, .172) * tone;
      ${wall ? 'c *= mix(.74, 1.2, smoothstep(.02, .13, dot(texture2D(uSkin, vSt).rgb, vec3(.4)))); bump = .05;' : 'c *= mix(.72, 1.18, n2(vSt * 5.) * .6 + n2(vSt * 21.) * .4);'}
      rim = 1.3; cold = T == 4. && vUv.x > .9 ? .3 : .95;
      if (T == 5.) light = (vLit < 0. ? vec3(.616, .457, .805) : ${blue}) * lit * (.05 + .17 * (1. - sh));
    } else if (T == 6.) {
      float b = vSt.x / .27, id = floor(b), e = abs(fract(b) - .5); c = vec3(.062, .046, .042) * mix(.6, 1.2, h2(vec2(id, 7.))) * mix(.7, 1.15, n2(vec2(vSt.x * 24., vSt.y * 1.8))) * (1. - smoothstep(.44, .49, e) * .85); rim = .5; cold = .3;
    } else if (T == 7.) { light = ${dawn ? 'vec3(.045, .07, .08)' : 'vec3(.67, .87, 1.) * mix(.12, 1.5, vColor.b)'}; cold = 0.; rim = 0.;
    } else { c = vec3(.2, .27, .42); light = c * .16; roughnessFactor = .22; cold = 0.; rim = 2.4; }
    ${
      bake
        ? `vec3 li = texture2D(uBake, vL).rgb; li *= li; float k = min(1.15, li.r / (.5 + .5 * max(0., ny))) * mix(.55, 1., sh) * uLit.x * mix(1., mix(.1, 1., smoothstep(-4., .3, vP.z - front)), vShut); k = sqrt(k * k + uLit.w); if (T == 0. || T > 6.5 && T < 8.5) k = 1.;`
        : 'float k = mix(.16, 1., sh);'
    }
    ${
      bake && wall
        ? `if (away < 24. && (T == 1. || T == 4. || T == 5.)) {
      float m = T == 1. ? 3.2 : 1.9, h0 = dot(texture2D(uSkin, vSt).rgb, vec3(.4)); vec2 e = max(vec2(.0014), fwidth(vSt));
      vec2 slope = (vec2(dot(texture2D(uSkin, vSt + vec2(e.x, 0.)).rgb, vec3(.4)), dot(texture2D(uSkin, vSt + vec2(0., e.y)).rgb, vec3(.4))) - h0) / (e * m) * (T == 1. ? .22 : .06) * smoothstep(24., 8., away);
      vec3 X = vec3(vRot.x, 0., vRot.y), Z = vec3(-vRot.y, 0., vRot.x); float s = length(slope); slope *= min(1., 1.1 / max(s, .001));
      normal = normalize(normal - mat3(viewMatrix) * ((vAxis > .5 && vAxis < 1.5 ? Z : X) * slope.x + (vAxis > 1.5 ? Z : vec3(0., 1., 0.)) * slope.y));
    } else `
        : ''
    }if (bump > 0. && away < 24.) normal = dent(normal, dot(c, vec3(.4)) * smoothstep(24., 6., away), bump);
    if (up > .19) c = mix(c, ${GL.frost}, smoothstep(.62, .92, up * .62 + (n2(vW.xz * fine) * .6 + n2(vW.xz * fine * 3.75) * .4) * .5 + edge) * cold);
    diffuseColor.rgb = c * k;
    // 天空與雪地的光（原本查環境圖，這裡只看朝上還是朝下）；朝下的面才看得出形狀
    light += c * k * (AMBIENT);
    float fz = 1. - abs(dot(normal, vViewPosition)) / away;
    totalEmissiveRadiance = light + mix(${GL.rimA}, ${GL.rimB}, vRim) * (up * .06 + fz * fz * fz * .2 * rim) * k;
    // 門口的晶燈與兩側的花燈照在牆上
    ${
      bake
        ? `if (T > .5 && T < 6.5 || T == 9.) {
      vec2 lamp = vec2(li.g * vColor.b, li.b * step(.01, vColor.r)) * 4., rise = vec2(1.);
      // 石頭的凹凸跟著燈的方向：朝燈的那一側亮、背燈的暗
      if (bump > 0. && away < 18. && lamp.x + lamp.y > .004) {
        vec3 dn = normal - flat0, X = vec3(vRot.x, 0., vRot.y), Z = vec3(-vRot.y, 0., vRot.x), a = vec3(-vP.x, 2.42 - vP.y, front + .53 - vP.z), b = vec3(sign(vP.x) * vColor.r * 10. - vP.x, 1.8 - vP.y, front + .45 - vP.z);
        vec3 la = normalize(mat3(viewMatrix) * (X * a.x + Z * a.z + vec3(0., a.y, 0.))), lb = normalize(mat3(viewMatrix) * (X * b.x + Z * b.z + vec3(0., b.y, 0.)));
        rise = clamp(1. + vec2(dot(dn, la), dot(dn, lb)) * 1.3 / (abs(vec2(dot(flat0, la), dot(flat0, lb))) + .3), .25, 2.2); }
      totalEmissiveRadiance += c * (vec3(.46, .82, 1.2) * lamp.x * rise.x * uLit.y + vec3(1.25, .36, .66) * lamp.y * rise.y * uLit.z); } }`
        : ` if (vP.z > front - .7 && T > .5 && T < 6.5) {
      if (vColor.b > .01) { vec3 a = vec3(0., 2.42, front + .53) - vP; float r = dot(a, a); if (r < 11.) totalEmissiveRadiance += c * vec3(1.6, 3.1, 4.2) * vColor.b * exp(-r * .42) * (.35 + .65 * max(0., vNear.x / sqrt(r + .01))) * (.4 + .6 * sh); }
      if (vColor.r > .01) { vec3 b = vec3(abs(vP.x) - vColor.r * 10., 1.78 - vW.y, max(.25, front + .3 - vP.z)); float r = dot(b, b); if (r < 4.5) totalEmissiveRadiance += c * vec3(5.2, 1.9, 3.) * exp(-r * 1.1) * (.35 + .65 * max(0., vNear.y / sqrt(r + .01))); }
    } }`
    }`.replace(
        'AMBIENT',
        dawn
          ? 'mix(vec3(.5, .42, .36), vec3(.1, .12, .16), smoothstep(-1., 0., ny))'
          : 'mix(vec3(.34, .46, .74), vec3(.085, .14, .2), smoothstep(-1., 0., ny))',
      ),
      'w-near' + (dawn ? 'd' : '') + (wall ? 'W' : '') + (roofs ? 'R' : '') + (plate ? 'P' : '') + (bake ? 'B' : ''),
      wall,
    ),
    old = m.onBeforeCompile;
  m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = (s, r) => {
    old.call(m, s, r);
    Object.assign(s.uniforms, {
      uRoof: { value: roofs }, uPlate: { value: plate }, uFacade: { value: facade }, uGlow: { value: glow },
      uBake: { value: bake }, uLit: LIT.uLit,
    });
    const vary =
      '\nvarying vec3 vP; varying vec2 vSt, vNear; varying float vSeed, vT, vLit, vRim, vShut, vAxis; varying vec2 vL, vRot;';
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT; attribute vec2 aL; ' + N2 + STIR + vary)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
    { float T = floor(uv.y), code = floor(uv.x), front = fract(instanceColor.g) * 10., near = floor(instanceColor.g);
      vec3 S = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)), al = abs(normal);
      vRot = normalize(instanceMatrix[0].xz); vAxis = al.y > .8 ? 2. : al.x > al.z ? 1. : 0.; vShut = (T == 2. ? 0. : step(.7, abs(normal.x))) * (normal.x > 0. ? mod(near, 2.) : floor(near / 2.));
      vP = position; vL = aL; vT = T; vLit = 1.; vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
      vec3 q = position * S + vec3(vSeed * 37., 0., vSeed * 19.);
      vSt = al.y > .8 ? q.xz : al.x > al.z ? q.zy : q.xy;
      if (T == 1.) { vSt /= 3.2; vLit = mod(uv.x, 100.); vUv.x = floor(uv.x / 100.) * .1; }
      else if (T == 2.) { vec2 h = normalize(normal.xz + vec2(1e-4)); vSt = vec2(dot(q.xz, vec2(-h.y, h.x)), q.y / max(.35, length(normal.xz))) / (uv.x > .5 ? 1.9 : 4.4); }
      else if (T == 3.) vSt /= 2.6;
      else if (T == 4. || T == 5.) vSt = vSt / 1.9 + .37;
      // 哪一扇窗、亮不亮：和畫的那一版同一個算法。負的是靠窗台映著花燈的那幾扇
      if (T == 0. || T == 5.) { float cx = floor(mod(code, 4.) / 2.), cy = mod(code, 2.), pick = float(stir(uint(code), stir(uint(int(floor(instanceMatrix[3].x * 4. + .5)) + 4096), uint(int(floor(instanceMatrix[3].z * 4. + .5)) + 4096))) & 65535u) / 65535.; vLit = ${pick}; ${dawn ? '' : 'if ((cx < .5) == (cy > .5)) vLit = -vLit;'} }
      vRim = n2((instanceMatrix[3].xz + position.xz) * .06 + uT * .05);
      vNear = vec2(dot(normal, vec3(0., 2.42, front + .53) - position), dot(normal, vec3(sign(position.x) * instanceColor.r * 10., 1.78, front + .3) - position)); }`,
      );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <common>',
      '#include <common>' +
        vary +
        ' uniform sampler2D uRoof, uPlate, uFacade, uGlow, uBake; uniform vec4 uLit;' +
        (wall ? '' : ' vec3 dent(vec3 n, float h, float k){ return n; }'),
    );
  };
  return mats.seeThrough(m);
}

// 每一種的寬、深、門廊半寬
const size = [
  [9, 9, 1.12],
  [13, 9, 1.5],
  [9, 9, 1.12],
  [10, 8, 1.5],
];
// 四種房子的形狀，用到才做。[細的四種, 遠一點用的四種]；光圖由上往下照這個順序疊
let shapes = null;
export const shapesOf = inSteps(function* () {
  if (shapes) return shapes;
  const all = [[], []];
  for (const plain of [false, true])
    for (const [k, f] of KINDS.entries()) {
      const B = shell(plain);
      f(B, lehmer(9300 + k));
      yield;
      all[+plain].push(B.build());
      yield;
    }
  let row = 0;
  for (const g of all.flat()) {
    g.userData.from = row;
    row += g.userData.rows;
  }
  for (const g of all.flat()) {
    const a = g.attributes.aL;
    for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) / SHEET, (a.getY(i) + g.userData.from) / row);
  }
  all.rows = row;
  return (shapes = all);
});
// 牆腳在地上的影子：貼著門面的一條，往街上淡掉
const foot = list => {
  const P = [],
    C = [],
    I = [];
  for (const { m, w, d, half } of list) {
    const v = new THREE.Vector3(),
      strip = (x0, x1, z0, z1, k) => {
        const o = P.length / 3;
        for (const [x, z, a] of [
          [x0, z0, k],
          [x1, z0, k],
          [x1, z1, 0],
          [x0, z1, 0],
        ]) {
          v.set(x, 0, z).applyMatrix4(m);
          P.push(v.x, 0.05, v.z);
          C.push(0.004, 0.006, 0.014, a);
        }
        I.push(o, o + 2, o + 1, o, o + 3, o + 2);
      };
    strip(-w / 2 - 0.4, w / 2 + 0.4, d / 2 - 0.2, d / 2 + 1.15, 0.92);
    strip(-half - 0.5, half + 0.5, d / 2 + 1.05, d / 2 + 1.9, 0.8);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
  g.setIndex(I);
  return new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
};

// 一棟房子正面亮著的窗：[{ u 往右, y 多高, n 往外幾公尺, r 光暈多大, k 多亮 }]
export const litPanes = (k, x, z) =>
  shapesOf()[0]
    [k].userData.panes.filter(p => p.at[2] > size[k][1] / 2 - 0.4)
    .map(p => ({ u: p.at[0], y: p.at[1], n: p.at[2], r: p.r, k: windowPick(p.code, x, z) }))
    .filter(p => p.k >= 0.5)
    .map(p => ({ ...p, k: p.k < 0.62 ? 0.4 : 1 }));
// list：[{ k 哪一種, m 位置, lamp 有沒有花燈, seed }]。一種一個實例網格
export const lightKey = list =>
  [
    ...shapesOf()
      .flat()
      .map(g => g.userData.key),
    ...list.flatMap(h => [h.k, ...[h.x, h.z, h.ry, h.d].map(v => round(v * 50) + 99999), +h.lamp]),
  ].reduce(stir, 7);
export const nearHouses = inSteps(function* ({ mats, dawn, facade, glow, list, put }) {
  yield* shapesOf.steps();
  if (baked('light') && lightKey(list) !== BAKED)
    console.warn(`[floor-093] 北大街的光圖和房子對不上，要重算（${lightKey(list)}）`);
  const material = nearMaterial({ mats, dawn, facade, glow }),
    c = new THREE.Color();
  const [fine, plain] = shapesOf();
  fine.forEach((g, k) => {
    const own = list.filter(h => h.k === k);
    if (!own.length) return;
    const o = new THREE.InstancedMesh(g, material, own.length);
    own.forEach((h, i) => {
      o.setMatrixAt(i, h.m);
      // 花燈亮不亮、門面離中心多遠（÷10；整數部分是哪一側緊鄰別棟：1 右、2 左）、門口的晶燈亮不亮
      o.setColorAt(
        i,
        c.setRGB(h.lamp && !dawn ? lampsOf(k)[1][0] / 10 : 0, size[k][1] / 20 + (h.shut ?? 0), !dawn && h.seed > 0.22 ? 1 : 0),
      );
    });
    o.computeBoundingSphere();
    o.name = 'houses-near';
    o.userData.far = plain[k]; // core/cull.mjs 決定多遠換成它
    put(o);
  });
  if (baked('light')) return; // 牆腳的暗處已經算在路面的光圖裡
  const o = put(foot(list.map(h => ({ m: h.m, w: size[h.k][0], d: size[h.k][1], half: size[h.k][2] }))));
  o.name = 'houses-foot';
});
