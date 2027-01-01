// 空甲的中型零件：六具都從這裡拿。上半是原有的零件（根冠霸主在用，外觀不要動），下半是 2026-12-23 重繪另外五具時加的。
// 最底層的工具（甲片、樹根、花、環狀曲面、材質）在 armour-kit.mjs，雕花圖集在 art-atlas.mjs。
import * as THREE from 'three';
import {
  cells, C, VOID, METAL, SOFT, SIDES, geo, rnd, rr, grid, tube, plate, sheen, prim, T, RX, RY, RZ, SC, put, rivet, petal, root,
  bundle, shell, bend, neckW, tassetW, lathe, V, clamp, mix, smooth, step, lin, blend, dim,
} from './armour-kit.mjs';
import { art } from './art-atlas.mjs';
const { sin, cos, PI, min, max, abs, pow, sqrt, atan2, round } = Math;
export const SILVER = lin('#9AA5B3'),
  CLOTH = lin('#0E1016'),
  GREEN = lin('#1C7F66'),
  PALE = lin('#C9D0D8'),
  CHERRY = lin('#3A1420'),
  EDGE = { rim: 0.0055, edge: SILVER };
export const DECO = 'vine',
  dark = (k = 1) => sheen(dim(C.steel, k), 0.82, 0.35);

/* ---------- 共用零件 ---------- */
// 胸甲：一圈環狀曲面，前後各一片雕花
export function cuirass(
  A,
  R,
  {
    n = 2.3,
    ridge = 0.02,
    low = a => 1.1,
    top,
    front = null,
    back = 'vine',
    span = 1.15,
    tint = dark(0.95),
    skin = tint,
    off = 0.005,
  } = {},
) {
  const sh = shell(R, { n, ridge, keel: 0.5 }),
    hi = top || (a => 1.415 - 0.035 * pow(max(0, cos(a)), 3) - 0.055 * pow(abs(sin(a)), 8)),
    at = (a, t, o = 0) => sh(a, mix(low(a), hi(a), t), o);
  A.add(
    plate(44, 14, (u, t) => at((u - 0.5) * PI * 2, t), { wrap: true, tint, ...EDGE }),
    'Chest',
  );
  if (front)
    A.add(
      plate(24, 10, (u, t) => at((u - 0.5) * 2 * span, mix(0.0, 0.97, t), off), {
        tint: skin,
        art: art(front, 0, 1, 1, 0),
        ...EDGE,
      }),
      'Chest',
    );
  if (back)
    A.add(
      plate(20, 8, (u, t) => at(PI + (u - 0.5) * 2.1, mix(-0.04 - 0.16 * (1 - abs(u - 0.5) * 2), 0.96, t), 0.006), {
        tint: dark(0.9),
        art: art(back, 0, 1, 0.8, 0.2),
        ...EDGE,
      }),
      'Chest',
    );
  return at;
}
export const gorget = (A, r0, r1, h, d = 0.9) =>
  A.add(
    plate(
      24,
      3,
      (u, t) => {
        const a = (u - 0.5) * PI * 2;
        return [sin(a) * mix(r0, r1, t), 1.4 + (h - 0.014 * cos(a)) * t, -0.004 + cos(a) * mix(r0, r1, t) * d];
      },
      { wrap: true, on: 'l', ...EDGE },
    ),
    'Chest',
  );
export const nape = (A, R = 0.038) =>
  A.add(bundle([0, 1.36, -0.005], [0, 1.57, -0.004], 7, R, 0.0115, 0.5, { glow: 0.9, bulge: 0 }), neckW);
// 疊起來的肩甲：由上往下 n 片，下緣有尖角
export function lames(
  A,
  s,
  {
    x = 0.185,
    y = 1.4,
    r = 0.07,
    grow = 0.008,
    drop = 0.05,
    h = 0.07,
    n = 3,
    span = 4.4,
    teeth = 3,
    tooth = 0.02,
    deep = 1.15,
    cell = 'vine',
    flare = 0.02,
    cap = 1,
    tilt = 0.22,
    k = 1,
  } = {},
) {
  const arm = (s > 0 ? 'Left' : 'Right') + 'Arm',
    M = [T(s * x, y, -0.005), RZ(s * tilt)];
  if (cap)
    A.add(
      put(
        plate(
          20,
          7,
          (u, t) => {
            const a = (s * PI) / 2 + (u - 0.5) * span,
              th = 0.08 + t * 1.42,
              R = (r + 0.006) * sin(th);
            return [sin(a) * R, cos(th) * r * cap, cos(a) * R * deep];
          },
          { on: 'l', tint: dark(1.05 * k), art: art(cell, 0, 0, 1, 0.5), out: [0, -0.05, 0], ...EDGE },
        ),
        ...M,
      ),
      () => [
        [arm, 0.6],
        ['Chest', 0.4],
      ],
    );
  for (let i = 0; i < n; i++)
    A.add(
      put(
        plate(
          24,
          3,
          (u, t) => {
            const a = (s * PI) / 2 + (u - 0.5) * (span - 0.12 * i),
              R = r + grow * i + flare * t,
              e = pow(abs(cos(u * PI * teeth)), 0.8);
            return [sin(a) * R, -0.004 - i * drop - (h + tooth * (1 - e)) * t, cos(a) * R * deep];
          },
          {
            on: 'lab', tint: dark((1.06 - i * 0.05) * k),
            art: art(cell, 0, 0.1 * i, 1, 0.1 * i + 0.22),
            out: [0, null, 0],
            ...EDGE,
          },
        ),
        ...M,
      ),
      () => [
        [arm, 0.72 + 0.1 * i > 0.95 ? 0.95 : 0.72 + 0.1 * i],
        ['Chest', 0.28 - 0.1 * i < 0.05 ? 0.05 : 0.28 - 0.1 * i],
      ],
    );
}
// 一圈裙甲：每片 [方向, 寬, 長]，由上往下疊 rows 層
export function faulds(A, list, { r = 0.16, rz = 0.88, y = 0.975, rows = 1, tilt = 0.2, cell = 'vine', point = 0.3 } = {}) {
  for (const [f, wid, len] of list)
    for (let i = rows - 1; i >= 0; i--) {
      const L = (len / rows) * 1.25;
      A.add(
        put(
          plate(
            8,
            5,
            (u, t) => {
              const q = u * 2 - 1;
              return [
                q * wid * 0.5 * (1 + 0.14 * t),
                ((-i * len) / rows) * 0.95 - t * L * (1 - point * abs(q)),
                0.01 * (rows - i) - 0.4 * q * q * wid * 0.5 + 0.012 * t,
              ];
            },
            { on: 'lab', out: null, k: [1, 0, 0.002], tint: dark(1.05), art: art(cell, 0.1, 0, 0.6, 0.5), ...EDGE },
          ),
          T(sin(f) * r, y, cos(f) * r * rz),
          RY(f),
          RX(-tilt),
        ),
        tassetW,
      );
    }
}
// 披風：從肩後垂到腳跟。from、to 是開口的角度（背後是 PI）；edge 是銀邊的寬；inner 是內裡的顏色函式
export const capeW = (x, y) => {
  const k = step(1.38, 0.7, y);
  return [
    ['Chest', 1 - k],
    ['SkirtB', k],
  ];
};
export function cape(
  A,
  {
    from = 1.05,
    to = PI * 2 - 1.05,
    y0 = 1.425,
    y1 = 0.05,
    r0 = 0.13,
    r1 = 0.46,
    fold = 9,
    deep = 0.075,
    tone = CLOTH,
    inner = null,
    edge = 0.1,
    hem = 0.09,
    z = -0.03,
    cell = 'border',
    wide = 1.25,
    side = null,
  } = {},
) {
  const f = (u, t, o = 0) => {
      const a = mix(from, to, u),
        k = pow(t, 0.75),
        R = mix(r0, r1, k) + (sin(u * PI * fold) * deep + sin(u * PI * fold * 2.3 + 1) * deep * 0.3) * k + o;
      return [sin(a) * R * wide, mix(y0 - 0.02 * abs(sin(a)), y1, t), z + cos(a) * R * mix(0.95, 0.82, k)];
    },
    soft = t => 0.02 + 0.16 * t * t,
    tk = (u, t) => [0, 0, soft(t)];
  A.add(
    grid(56, 16, (u, t) => f(u, t), { k: tk, tint: (u, t) => dim(tone, 0.55 + 1.2 * pow(0.5 + 0.5 * sin(u * PI * fold), 1.6)) }),
    side || capeW,
  );
  if (inner)
    A.add(
      grid(56, 16, (u, t) => f(u, t, -0.007), { k: tk, tint: inner }),
      side || capeW,
    );
  const w = edge / (abs(to - from) * r1);
  if (edge)
    for (const [a, b] of [
      [0, w],
      [1, 1 - w],
    ])
      A.add(
        grid(4, 18, (u, t) => f(mix(a, b, u), t, 0.004), {
          k: (u, t) => [0.35, 0, soft(t)],
          tint: dim(tone, 1.5),
          art: (() => {
            const m = art(cell);
            return (u, t) => m(t, u);
          })(),
        }),
        side || capeW,
      );
  if (hem)
    A.add(
      grid(56, 2, (u, t) => f(u, 1 - (hem / (y0 - y1)) * (1 - t), 0.005), {
        k: (u, t) => [0.35, 0, soft(1)],
        tint: dim(tone, 1.5),
        art: art(cell),
      }),
      side || capeW,
    );
  return f;
}
export const ball = (r, c, m, k = METAL) => put(prim(new THREE.SphereGeometry(r, 14, 9), c, k), ...m),
  strap = (S, y, z, w) => S.add(put(prim(new THREE.BoxGeometry(w, 0.034, 0.012), dim(C.steel, 1.2)), T(0, y, z)));
export const kneeStar = (big, pane = 'sakura') => ({
  elbow: (A, x, s, z, g, b) =>
    A.add(put(petal(0.13, 0.1, { cup: 0.6, edge: SILVER }), T(x + s * 0.03, 1.16, z - 0.03), RY(s * 2.2), RX(-0.35)), b),
  knee: (A, q, s, g, b) => {
    for (const f of [1, -1])
      A.add(
        put(
          plate(
            8,
            5,
            (u, t) => {
              const k = u * 2 - 1,
                w = 0.066 * big * (1 - 0.75 * pow(t, 1.6));
              return [k * w, f * t * 0.1 * big, 0.02 - 0.5 * k * k * 0.06 - 0.02 * t];
            },
            {
              on: 'lab', out: [0, null, -1],
              art: art(pane, 0.0, f > 0 ? 1 : 0.55, 1, 0.1),
              tint: dark(1.15), k: [1, 0, 0.002],
              ...EDGE,
            },
          ),
          T(q, 0.495, 0.058),
        ),
        b,
      );
    A.add(rivet([q, 0.495, 0.083], 0.011, SILVER), b);
  },
});
export const gap = (A, y, x, ry, z = 0.1) =>
  A.add(put(prim(new THREE.SphereGeometry(1, 14, 10), VOID, SOFT), T(0, y, -0.004), SC(x, ry, z)), 'Head');

/* ---------- 兵器的共用件 ---------- */
export const hilt = (S, L = 0.06, r = 0.0155) =>
  S.add(
    lathe(
      [
        [-0.115, 0.004],
        [-0.108, 0.02],
        [-0.085, 0.022],
        [-0.068, 0.012],
        [-0.05, r * 0.9],
        [0, r],
        [L, r * 0.9],
        [L + 0.016, 0.02],
      ],
      (u, v) => (v > 0.3 && v < 0.9 ? dim(C.leather, 0.7 + 0.4 * abs(sin(v * 42))) : SILVER),
      [0.6, 0, 0],
    ),
  );
export const engrave = (S, y0, L, w, z, cell = 'border') => {
  for (const e of [1, -1])
    S.add(
      grid(2, 4, (u, v) => [(u - 0.5) * w * (1 - v * 0.45), y0 + v * L, e * z], {
        tint: C.deep,
        art: (() => {
          const m = art(cell, 0, 0.12, 0.6, 0.88);
          return (u, v) => m(v, u);
        })(),
      }),
    );
};

/* ================= 重繪時加的零件（第 1、2、3、5、6 具） ================= */
// 配色：每一具建模前換上自己的鋼色與邊色，做完換回
export function toned(tones, fn) {
  const keep = { ...C };
  for (const k in tones) C[k] = lin(tones[k]);
  try {
    return fn();
  } finally {
    Object.assign(C, keep);
  }
}

// 尖角：在角度 c 附近升起，半寬 w。甲片邊緣的尖都用它
export const cusp = (a, c, w, p = 1.4) => pow(max(0, 1 - abs(atan2(sin(a - c), cos(a - c))) / w), p);
// 甲片的底色：被上一片壓住的地方暗，露出來的下緣亮
export const steel =
  (k = 1, lo = 0.5) =>
  (u, v) =>
    blend(dim(C.steel, k * mix(lo, 1.12, smooth(v * 1.1))), C.edge, step(0.84, 1, v) * 0.3);
// 曲面沿法線推出去 d。角度遞增、由上往下的環面，正值朝外
export const shift = (f, d) => (u, t) => {
  const e = 0.008,
    p = f(u, t),
    a = f(min(1, u + e), t),
    b = f(max(0, u - e), t),
    c = f(u, min(1, t + e)),
    q = f(u, max(0, t - e)),
    X = a.map((v, i) => v - b[i]),
    Y = c.map((v, i) => v - q[i]),
    n = [Y[1] * X[2] - Y[2] * X[1], Y[2] * X[0] - Y[0] * X[2], Y[0] * X[1] - Y[1] * X[0]],
    l = sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
  return p.map((v, i) => v + (n[i] / l) * d);
};

/* ---------- 長葉形甲片：刀、花瓣、鱗、羽 ---------- */
const PROF = {
  blade: t => (0.55 + 0.45 * smooth(t / 0.3)) * pow(max(0, 1 - t * t), 0.9),
  petal: t => (0.42 + 0.58 * smooth(t / 0.6)) * pow(max(0, 1 - pow(t, 4.5)), 0.8),
  flame: t => (0.46 + 0.54 * smooth(t / 0.5)) * pow(max(0, 1 - pow(t, 2.7)), 0.95),
  scale: t => (0.84 + 0.16 * smooth(t / 0.4)) * pow(max(0, 1 - pow(t, 4)), 0.62),
  thorn: t => pow(max(0, sin(PI * pow(t * 0.985 + 0.015, 0.72))), 0.85),
  quill: t => (0.6 + 0.4 * smooth(t / 0.15)) * pow(max(0, 1 - pow(t, 3)), 0.9),
};
// 根在原點、往 -y 長、正面 +z。sweep：在自己的平面裡往 +x 彎的總角度；curl：往正面翹的總角度（負的往下垂）；keel：中央稜的高
export function leaf(
  L,
  W,
  {
    prof = 'blade',
    sweep = 0,
    curl = 0,
    cup = 0.3,
    keel = 0.012,
    nu = 2,
    nv = 7,
    rim = 0.0045,
    lo = 0.45,
    hi = 1.05,
    base = C.steel,
    tip = null,
    tipAt = 0.5,
    edge = C.edge,
    k = [1, 0, 0.002],
    cell = null,
    uv = [0, 0, 1, 1],
  } = {},
) {
  nv = cells(nv, 4);
  nu = cells(nu, 1);
  const w = typeof prof === 'function' ? prof : PROF[prof],
    H = W / 2,
    ph = abs(sweep) < 1e-4 ? 1e-4 : sweep,
    th = abs(curl) < 1e-4 ? 1e-4 : curl,
    rows = [],
    P = [],
    Q = [],
    K = [],
    I = [],
    U = [],
    map = cell && art(cell, ...uv),
    kk = typeof k === 'function' ? k : () => k;
  for (let j = 0; j <= nv; j++) {
    const t = j / nv,
      d = (L / ph) * sin(ph * t),
      a = (th * d) / L,
      cs = cos(ph * t),
      sn = sin(ph * t);
    rows.push({
      t, q: w(t) * H, m: [(L / ph) * (1 - cs), (-L / th) * sin(a), (L / th) * (1 - cos(a))], n: [0, sin(a), cos(a)],
      l: [cs, sn * cos(a), -sn * sin(a)],
    });
  }
  const at = (r, s, e = 0, o = 0) => {
      const h = -cup * s * s * r.q + keel * (1 - abs(s)) * min(1, (r.q / H) * 1.5) + e,
        x = s * r.q + o;
      return [0, 1, 2].map(i => r.m[i] + r.l[i] * x + r.n[i] * h);
    },
    push = (p, c, t, a) => {
      P.push(...p);
      Q.push(...c);
      K.push(...kk(t));
      if (a) U.push(...a);
      else U.push(-1, -1);
    };
  for (const side of [1, -1]) {
    let o = P.length / 3;
    for (const r of rows)
      for (let c = 0; c <= nu; c++) {
        const s = (side * c) / nu,
          b = dim(base, mix(lo, hi, smooth(r.t * 1.15)));
        push(
          at(r, s),
          blend(tip ? blend(b, tip, step(tipAt, 1, r.t)) : b, edge, 0.16 * step(0.6, 1, abs(s)) + (c ? 0 : min(0.3, keel * 14))),
          r.t,
          map && map((s + 1) / 2, r.t),
        );
      }
    for (let j = 0; j < nv; j++)
      for (let c = 0; c < nu; c++) {
        const a = o + j * (nu + 1) + c,
          b = a + 1,
          d = a + nu + 1,
          e = d + 1;
        if (side > 0) I.push(a, d, b, b, d, e);
        else I.push(a, b, d, b, e, d);
      }
    if (!rim) continue;
    o = P.length / 3;
    for (const r of rows) {
      const z = rim * mix(0.3, 1, min(1, r.q / (rim * 3))),
        i = min(r.q, z * 2.1) / (r.q || 1);
      push(at(r, side, -z * 0.7, side * z * 0.35), dim(edge, 0.7), r.t);
      push(at(r, side * (1 - i * 0.35), z), dim(edge, 1.12), r.t);
      push(at(r, side * (1 - i), z * 0.2), dim(edge, 0.82), r.t);
    }
    for (let j = 0; j < nv; j++)
      for (let c = 0; c < 2; c++) {
        const a = o + j * 3 + c,
          b = a + 1,
          d = a + 3,
          e = d + 1;
        if (side > 0) I.push(a, b, d, b, e, d);
        else I.push(a, d, b, b, d, e);
      }
  }
  const g = geo(P, Q, K, I);
  g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 2));
  return g;
}
// 鋼花：n 瓣，正面 +z，花心一顆珠
export const rosette = (
  r,
  n = 5,
  { layers = 1, open = 0.3, base = C.steel, edge = C.edge, tip = null, prof = 'petal', cell = 'vein' } = {},
) => {
  const out = [];
  for (let j = 0; j < layers; j++)
    for (let i = 0; i < n; i++)
      out.push(
        put(
          leaf(r * (1 - 0.3 * j), r * (n > 6 ? 0.62 : 0.8) * (1 - 0.22 * j), {
            prof, cup: 0.3, curl: -0.35, keel: 0.06 * r, nv: 5, rim: r * 0.05, base, edge, tip, cell, lo: 0.5, hi: 1.2,
          }),
          RZ(((i + j * 0.5) / n) * PI * 2 + PI),
          RX(-open - j * 0.3),
          T(0, -0.1 * r, 0.02 * r * j),
        ),
      );
  out.push(put(prim(new THREE.SphereGeometry(r * 0.17, 9, 6), dim(edge, 1.1)), T(0, 0, r * (0.1 + 0.12 * layers))));
  return out;
};

// 櫻花：五瓣、瓣尖有缺口、微微收成杯狀，正面 +z
export function sakura(r, tone = C.bloom, far = false) {
  const P = [0, 0, 0],
    Q = [...C.bloomDeep],
    K = [0, 0.04, 0.05],
    I = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2,
      t = rr(0.82, 1.12),
      o = P.length / 3,
      at = (b, k, z, c) => {
        P.push(cos(a + b) * r * k, sin(a + b) * r * k, z * r);
        Q.push(...c);
        K.push(0, 0.04, 0.05);
      };
    at(-0.6, 0.64, 0.16, dim(tone, t * 0.86));
    at(far ? -0.24 : -0.3, 0.99, 0.32, dim(tone, t * 1.1));
    if (!far) at(0, 0.9, 0.26, dim(tone, t));
    at(far ? 0.24 : 0.3, far ? 0.95 : 0.99, 0.32, dim(tone, t * 1.1));
    at(0.6, 0.64, 0.16, dim(tone, t * 0.86));
    for (let j = 1; j < (far ? 4 : 5); j++) I.push(0, o + j - 1, o + j);
  }
  return geo(P, Q, K, I);
}
const Zp = V(0, 0, 1);
// 把花插在 p，朝 n
export const plant = (g, p, n) =>
  put(
    g,
    new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(Zp, n.clone().normalize()), V(1, 1, 1)),
    RZ(rnd() * 6),
  );
// 把甲片的根放在 p，往 dir 長，正面朝 face
export const aim = (g, p, dir, face) => {
  const y = V(...dir)
      .normalize()
      .negate(),
    z = V(...face);
  z.addScaledVector(y, -z.dot(y)).normalize();
  return put(g, new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(...p));
};
// 沿著 z 走的環狀曲面（獸首、長喙）。R：[z, 中心高, 半寬, 半高]；a = 0 是正上方，t 由頭走到尾
export const loft =
  R =>
  (a, t, o = 0) => {
    const n = R.length - 1,
      x = min(n - 1e-6, max(0, t) * n),
      i = Math.floor(x),
      f = x - i,
      g = k => {
        const [a, b, c, d] = [-1, 0, 1, 2].map(j => R[min(n, max(0, i + j))][k]);
        return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
      };
    return [sin(a) * (g(2) + o), g(1) + cos(a) * (g(3) + o), g(0)];
  };
// 一枝開滿花的櫻：主枝帶弧度，兩側分枝，花一簇一簇開在枝頭。droop 讓枝尾往下垂；sway 是枝尾擺動的程度
export function spray(p0, dir, L, r, { n = 4, size = 0.026, thick = 5, droop = 0.25, sway = 0.1, tint, depth = 1 } = {}) {
  const out = [],
    d = dir.clone().normalize(),
    j = () => V(rr(-1, 1), rr(-1, 1), rr(-1, 1)),
    at = t =>
      p0
        .clone()
        .addScaledVector(d, L * t)
        .add(V(0, -droop * L * t * t, 0)),
    bend = j().multiplyScalar(L * 0.12),
    pts = [0, 0.35, 0.7, 1].map(t => at(t).addScaledVector(bend, sin(t * PI)));
  out.push(root(pts, r, r * 0.35, { seg: depth ? 6 : 4, sides: depth ? 5 : 4, tint, soft: v => 0.02 + sway * v }));
  const burst = (p, m, s) => {
    for (let i = 0; i < m; i++) {
      const q = j()
        .add(V(0, 0.35, 0.25))
        .normalize();
      out.push(plant(sakura(s * rr(0.78, 1.2), C.bloom, true), p.clone().addScaledVector(q, s * rr(0.3, 1.1)), q));
    }
  };
  const c = new THREE.CatmullRomCurve3(pts);
  burst(c.getPoint(1), thick, size);
  burst(c.getPoint(rr(0.6, 0.75)), Math.ceil(thick * 0.6), size * 0.92);
  burst(c.getPoint(rr(0.3, 0.5)), Math.ceil(thick * 0.3), size * 0.8);
  if (depth)
    for (let i = 0; i < n; i++) {
      const t = 0.3 + (0.62 * (i + 0.5)) / n,
        side = j();
      side.addScaledVector(d, -side.dot(d)).normalize();
      out.push(
        ...spray(
          c.getPoint(t),
          d
            .clone()
            .multiplyScalar(0.75)
            .add(side.multiplyScalar(0.95))
            .add(V(0, 0.12, 0)),
          L * rr(0.36, 0.52),
          r * 0.5,
          { size, thick, droop, sway: sway * 1.3, tint, depth: depth - 1 },
        ),
      );
    }
  return out;
}

/* ---------- 布 ---------- */
const torn = (from, t) => (from < 1 ? step(from, 1, t) : 0); // 從 from 往下越來越破；from 不小於 1 就不破
export const folds = (u, n, ph = 0) => 0.5 + 0.36 * sin(u * PI * 2 * n + ph) + 0.14 * sin(u * PI * 4.34 * n + ph * 1.7 + 1);
// f(u, t)：由上往下的曲面。tear：從哪裡開始破成一絲一絲（大於 1 就不破）；lining：內裡的顏色；glow、inGlow：布自己的顏色發亮的程度
// 花紋左右（與上下）鏡射重複：格數要能被重複次數整除，接縫才會落在格點上
export const tile = (cell, uv, n = 1, m = 1) => {
  const q = art(cell, ...uv),
    fold1 = (x, k) => (k > 1 ? abs(((x * k) % 2) - 1) : x);
  return n > 1 || m > 1 ? (u, v) => q(fold1(u, n), fold1(v, m)) : q;
};
export function drape(
  A,
  f,
  w,
  {
    rep = [1, 1],
    nu = 28,
    nv = 14,
    tone = CLOTH,
    lining = null,
    tear = 2,
    rag = 0.92,
    soft = 0.16,
    glow = 0,
    inGlow = 0,
    fold = null,
    lay = 0.006,
    deep = 0.42,
    cell = null,
    uv = [0, 0, 1, 1],
  } = {},
) {
  const k = g => (u, t) => [-(0.001 + rag * torn(tear, t)), typeof g === 'function' ? g(u, t) : g, 0.02 + soft * t * t],
    col = c => (u, t) => {
      const b = typeof c === 'function' ? c(u, t) : c;
      return fold ? dim(b, mix(deep, 1.2, clamp(fold(u, t)))) : b;
    };
  A.add(grid(nu, nv, f, { k: k(glow), tint: col(tone), art: cell && tile(cell, uv, ...rep) }), w);
  if (lining)
    A.add(
      grid(nu, nv, shift(f, -lay), {
        k: k(inGlow),
        tint: (u, t) => {
          const b = typeof lining === 'function' ? lining(u, t) : lining;
          return fold ? dim(b, mix(1.2, deep, clamp(fold(u, t)))) : b;
        },
      }),
      w,
    );
}
// 布上的繡帶：橫的沿著下襬，side 給 [起, 迄] 就改成沿著側邊
export function trim(
  A,
  f,
  w,
  {
    rep = 1,
    from = 0.84,
    to = 0.92,
    side = null,
    cell = 'border',
    uv = [0, 0, 1, 1],
    nu = 48,
    tone = C.edge,
    metal = 0.5,
    tear = 2,
    rag = 0.92,
    soft = 0.16,
    off = 0.004,
    both = false,
  } = {},
) {
  const m = tile(cell, uv, rep);
  for (const o of both ? [off, -off - 0.006] : [off]) {
    const g = shift(f, o),
      at = side ? (u, v) => g(mix(side[0], side[1], v), mix(from, to, u)) : (u, v) => g(u, mix(from, to, v)),
      t = (u, v) => (side ? mix(from, to, u) : mix(from, to, v));
    A.add(
      grid(nu, 2, at, {
        k: (u, v) => {
          const r = rag * torn(tear, t(u, v));
          return [r > 0.01 ? -r : metal, 0, 0.02 + soft * t(u, v) ** 2];
        },
        tint: tone, art: m,
      }),
      w,
    );
  }
}

// 薄紗、結霜的飄帶：半透明，另外一個網格。aK.x 是邊緣的程度（越靠邊越白、越不透明），aK.y 是破損，aK.z 同樣管擺動
export function veilMat(env, U) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 0, roughness: 0.55, envMap: env, envMapIntensity: 0.7, side: THREE.DoubleSide,
    transparent: true, depthWrite: false,
  });
  m.onBeforeCompile = q => {
    Object.assign(q.uniforms, U);
    q.vertexShader = q.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 aK; attribute vec2 aU; varying vec2 vA; varying vec3 vK, vRaw; uniform float uT;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvK = aK; vA = aU; vRaw = position; { float s = max(0., aK.z - .02); transformed.x += (sin(uT * 1.1 + position.y * 5.) * .06 + sin(uT * 2.3 + position.y * 9.) * .02) * s; transformed.z += (sin(uT * .9 + position.y * 4. + position.x * 3.) * .07 - .02) * s; }',
      );
    q.fragmentShader = q.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vA; varying vec3 vK, vRaw; uniform sampler2D uArt; uniform float uT, uLife;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
      { float ice = vA.x < 0. ? 0. : texture2D(uArt, vA).r, e = smoothstep(.55, 1., vK.x), rag = fract(sin(dot(floor(vRaw * 90.), vec3(12.9, 78.2, 37.7))) * 43758.5); if (vK.y > .01 && rag * .5 + .5 * abs(sin(vRaw.x * 70. + vRaw.z * 90.)) < vK.y) discard;
        float f = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .8, .88), max(ice * .85, e * .7)); diffuseColor.a = clamp(.2 + .3 * f + ice * .5 + e * .45, 0., .92);
        totalEmissiveRadiance += diffuseColor.rgb * .22 + vec3(.05, .5, .42) * (1. - e) * (.12 + .16 * uLife) * (.6 + .4 * sin(vRaw.y * 6. - uT * 1.3)); }`,
      );
  };
  return m;
}
// 飄帶：沿 pts 走，wide(t) 是寬，side(t) 是展開的方向；回傳給 veil 用的面
export function ribbon(
  pts,
  wide,
  side,
  { nu = 4, nv = 26, tone = C.edge, cell = 'frost', uv = [0, 0, 1, 1], soft = 0.5, tear = 0.9 } = {},
) {
  const c = new THREE.CatmullRomCurve3(
      pts.map(p => V(...p)),
      false,
      'centripetal',
    ),
    row = [],
    at = t =>
      (row[Math.round(t * nv)] ??= (() => {
        const p = c.getPointAt(t),
          d = c.getTangentAt(t),
          s = V(...side(t));
        s.addScaledVector(d, -s.dot(d)).normalize();
        return { p, s, n: d.clone().cross(s) };
      })());
  return grid(
    nu,
    nv,
    (u, t) => {
      const q = at(t),
        k = (u - 0.5) * wide(t);
      return q.p
        .clone()
        .addScaledVector(q.s, k)
        .addScaledVector(q.n, 0.014 * sin(u * PI))
        .toArray();
    },
    {
      tint: tone,
      art: art(cell, ...uv),
      k: (u, t) => [max(abs(u * 2 - 1), step(0.92, 1, t)), 0.75 * torn(tear, t), 0.02 + soft * t],
    },
  );
}

/* ---------- 流蘇、鎖鏈、新月 ---------- */
export const tassel = ([x, y, z], L, tone, r = 0.014) => [
  tube([V(x, y, z), V(x, y - 0.02, z + 0.003), V(x, y - 0.042, z)], 0.0035, 0.0035, {
    seg: 3, sides: 4, tint: tone, k: [0.1, 0, 0.02],
  }),
  put(
    lathe(
      [
        [-0.03, r * 0.95],
        [-0.022, r * 1.15],
        [-0.012, r * 0.7],
        [-0.004, r * 0.8],
        [0.004, 0.002],
      ],
      C.edge,
      METAL,
      8,
    ),
    T(x, y - 0.04, z),
  ),
  put(
    grid(
      12,
      5,
      (u, t) => {
        const a = u * PI * 2,
          R = r * (0.8 + 0.5 * smooth(t * 2) - 0.12 * t) * (0.8 + 0.2 * abs(cos(a * 3)));
        return [sin(a) * R, -t * L, cos(a) * R];
      },
      {
        wrap: true,
        tint: (u, t) => dim(tone, (0.55 + 0.6 * abs(cos(u * PI * 6))) * (0.8 + 0.3 * t)),
        k: (u, t) => [0, 0, 0.02 + 0.12 * t],
        out: [0, null, 0],
      },
    ),
    T(x, y - 0.066, z),
  ),
];
export function chain(pts, r = 0.015, w = 0.0046, tint = C.edge) {
  const c = new THREE.CatmullRomCurve3(
      pts.map(p => V(...p)),
      false,
      'centripetal',
    ),
    n = max(2, round(c.getLength() / (r * 2.05))),
    q = new THREE.Quaternion(),
    up = V(0, 1, 0);
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n;
    q.setFromUnitVectors(up, c.getTangentAt(t));
    return put(
      prim(new THREE.TorusGeometry(r, w, 4, 8), dim(tint, i % 2 ? 0.8 : 1.05)),
      new THREE.Matrix4().compose(c.getPointAt(t), q, V(1, 1, 1)),
      RY(i % 2 ? PI / 2 : 0),
      SC(0.78, 1.34, 1),
    );
  });
}
// 新月：圓心在原點，最寬處在正下方，兩角朝上，正面 +z。R 中線半徑、W 最寬處的半寬、H 稜的高
export const moon = (
  R,
  W,
  H,
  { span = 4.6, nu = 22, tint = C.edge, cell = null, uv = [0, 0, 0.5, 1], back = true, lean = 0, fat = 0.8 } = {},
) =>
  [1, ...(back ? [-1] : [])].map(z =>
    grid(
      nu,
      2,
      (u, v) => {
        const a = (u - 0.5) * span,
          w = W * pow(max(0, cos((u - 0.5) * PI)), fat),
          r = R + (1 - v * 2) * w;
        return [
          sin(a) * r,
          -cos(a) * r,
          z * H * (1 - abs(v * 2 - 1)) * pow(max(0, cos((u - 0.5) * PI)), 0.4) + lean * (1 - cos(a)),
        ];
      },
      {
        tint: (u, v) => dim(typeof tint === 'function' ? tint(u, v) : tint, v === 0.5 ? 1.15 : 0.72),
        out: [0, null, -9 * z], k: [1, 0, 0.002],
        art: cell && z > 0 ? art(cell, ...uv) : null,
      },
    ),
  );

/* ---------- 貼著環狀曲面的甲片與根 ---------- */
// sh 是 shell() 做的曲面；a0–a1 是角度範圍（0 正面、PI/2 它的左邊）；top、low 可以是角度的函式；bump 是額外的凹凸
export function onShell(
  A,
  sh,
  bone,
  {
    rep = 1,
    a0 = -PI,
    a1 = PI,
    top,
    low,
    off = 0.004,
    nu = 40,
    nv = 8,
    cell = null,
    uv = [0, 0, 1, 1],
    tint = steel(),
    on,
    rim = 0.005,
    bump = null,
    k = METAL,
  } = {},
) {
  const wrap = a1 - a0 > PI * 2 - 0.01,
    hi = typeof top === 'function' ? top : () => top,
    lo = typeof low === 'function' ? low : () => low;
  A.add(
    plate(
      nu,
      nv,
      (u, t) => {
        const a = mix(a0, a1, u),
          y = mix(hi(a), lo(a), t);
        return sh(a, y, (typeof off === 'function' ? off(t, a) : off) + (bump ? bump(a, y, t) : 0));
      },
      { wrap, on: on || (wrap ? 'tl' : 'tlab'), trim: 3, tint, rim, edge: C.edge, k, art: cell && tile(cell, uv, rep) },
    ),
    bone,
  );
}
// 樹根網：n 條細根交叉往上爬，裡面先墊一層黑，不會看穿
export function lattice(
  A,
  sh,
  y0,
  y1,
  n,
  w,
  { r = 0.007, glow = 0.8, turn = 0.9, dark: under = true, off = 0, from = -PI, to = PI, vein = 0.4 } = {},
) {
  if (under)
    A.add(
      grid(22, 5, (u, t) => sh((u - 0.5) * PI * 2, mix(y1, y0, t), off - 0.008), {
        wrap: true, tint: VOID, k: SOFT, out: [0, null, 0],
      }),
      w,
    );
  const strand = (a0, d, rr0, rr1, o, ph) =>
    root(
      Array.from({ length: 6 }, (_, j) => {
        const t = j / 5;
        return sh(a0 + d * turn * (t - 0.5) + sin(t * 6 + ph) * 0.08, mix(y0, y1, t), off + o + sin(t * 5 + ph * 2) * 0.003);
      }),
      rr0,
      rr1,
      { glow: o ? glow : 0.015, seg: 9, sides: o ? 3 : 4 },
    );
  for (let i = 0; i < n; i++)
    A.add(strand(mix(from, to, (i + 0.5) / n) + rr(-0.12, 0.12), i % 2 ? 1 : -1, r * rr(0.75, 1.4), r * rr(0.55, 1), 0, i), w);
  for (let i = 0; i < n * vein; i++)
    A.add(strand(mix(from, to, (i + rr(0.1, 0.9)) / (n * vein)), i % 2 ? -1 : 1, 0.0024, 0.0014, r * 0.55, i * 1.7), w);
}

/* ---------- 四肢 ---------- */
// 一截環狀甲片：up、dn 讓上下緣依角度起伏
export function ringPlate(
  A,
  x,
  z,
  rings,
  bone,
  {
    up = () => 0,
    dn = () => 0,
    n = 2.1,
    ridge = 0,
    keel = 0.7,
    nu = 15,
    nv = 3,
    cell = null,
    uv = [0, 0, 1, 0.5],
    rim = 0.0042,
    tint = steel(1, 0.6),
    on = 'tl',
  } = {},
) {
  const sh = shell(
      rings.map(([y, r, d = r, c = 0]) => [y, r, d, c]),
      { n, ridge, keel },
    ),
    y0 = rings[0][0],
    y1 = rings.at(-1)[0];
  A.add(
    put(
      plate(
        nu,
        nv,
        (u, v) => {
          const a = (u - 0.5) * PI * 2;
          return sh(a, mix(y1 + up(a), y0 + dn(a), v));
        },
        { wrap: true, on, trim: 3, rim, edge: C.edge, tint, out: [0, null, 0], art: cell && art(cell, ...uv) },
      ),
      T(x, 0, z),
    ),
    bone,
  );
}
// 手：右手握拳拿兵器，左手張開。claw 是指尖收成爪的程度；G、J 是手背與指節的顏色
export function hands(A, n, s, { claw = 1, G = blend(C.steel, C.edge, 0.16), J = blend(C.steel, C.edge, 0.34) } = {}) {
  const hand = n + 'Hand',
    hx = s * 0.178;
  if (s < 0) {
    A.add(put(prim(new THREE.SphereGeometry(0.036, 10, 8), G), T(hx, 0.858, -0.005), SC(0.86, 1.05, 1.2)), hand);
    for (let i = 0; i < 4; i++) {
      A.add(put(prim(new THREE.TorusGeometry(0.0245, 0.0125, 5, 9), J), T(hx, 0.807, -0.038 + i * 0.022), RZ(-0.3)), hand);
      A.add(
        put(
          leaf(0.03, 0.021, { cup: 0.5, keel: 0.004, nu: 1, nv: 3, rim: 0, hi: 1.5 }),
          T(hx - 0.012, 0.838, -0.038 + i * 0.022),
          RY(-PI / 2),
          RX(-0.6),
        ),
        hand,
      );
    }
  } else {
    A.add(put(prim(new THREE.SphereGeometry(0.038, 10, 8), G), T(hx, 0.846, -0.005), SC(0.66, 1.25, 1.1)), hand);
    for (let i = 0; i < 4; i++) {
      const zz = -0.036 + i * 0.0215,
        L = [0.027, 0.033, 0.035, 0.031][i] * (1 + 0.12 * claw);
      A.add(
        tube([V(hx - 0.002, 0.816, zz), V(hx - 0.005, 0.812 - L, zz * 1.05)], 0.0122, 0.0108, { seg: 2, sides: 6, tint: G }),
        hand,
      );
      A.add(
        tube(
          [
            V(hx - 0.005, 0.815 - L, zz * 1.05),
            V(hx - 0.013, 0.812 - L * 1.75, zz * 1.1),
            V(hx - 0.03, 0.812 - L * (1.9 + 0.6 * claw), zz * 1.1),
          ],
          0.0112,
          claw ? 0.0012 : 0.006,
          { seg: 5, sides: 6, tint: v => blend(J, C.edge, v) },
        ),
        hand,
      );
    }
    A.add(
      tube(
        [
          V(hx - 0.008, 0.85, 0.026),
          V(hx - 0.016, 0.82, 0.046),
          V(hx - 0.024, 0.785, 0.055),
          V(hx - 0.036, 0.765 - 0.012 * claw, 0.054),
        ],
        0.0125,
        claw ? 0.0014 : 0.007,
        { seg: 6, sides: 6, tint: G },
      ),
      hand,
    );
  }
}
// 手臂。sides 選左右；right 握拳拿兵器，left 張開、指尖收成爪
export function arms(A, { fin = 1, g = 1, dx = 0, cell = 'vine', claw = 1, sides = SIDES, glow = 0.5, plates = true } = {}) {
  for (const [n, s] of sides) {
    const x = s * (0.178 + dx),
      z = -0.005,
      arm = n + 'Arm',
      fore = n + 'ForeArm',
      hand = n + 'Hand',
      o = (s * PI) / 2,
      hx = s * 0.178,
      i0 = s > 0 ? 0.1 : 0.4;
    A.add(
      bundle([x, 1.38, z], [x, 0.9, z], 6, 0.02 * g, 0.0095 * g, 2, { glow: glow * 0.12, seg: 14 }),
      bend(arm, fore, 1.08, 1.16),
    );
    A.add(
      bundle([x, 1.36, z], [x, 0.92, z], 3, 0.0235 * g, 0.0024, 2.6, { glow: glow * 2, seg: 14 }),
      bend(arm, fore, 1.08, 1.16),
    );
    if (plates) {
      ringPlate(
        A,
        x,
        z,
        [
          [1.2, 0.047 * g],
          [1.26, 0.05 * g],
          [1.34, 0.052 * g],
        ],
        arm,
        { dn: a => -0.028 * cusp(a, o, 1), cell, uv: [i0, 0, i0 + 0.5, 0.3] },
      );
      ringPlate(
        A,
        x,
        z,
        [
          [1.168, 0.0425 * g],
          [1.23, 0.0475 * g],
        ],
        arm,
        { dn: a => -0.02 * cusp(a, o, 0.9), on: 'l', nv: 2 },
      );
    }
    // 肘：圓殼、往外後方的長尖、上下各一片
    A.add(
      put(
        prim(new THREE.SphereGeometry(0.041 * g, 14, 9, 0, PI * 2, 0, PI * 0.6), dim(C.steel, 1.2)),
        T(x, 1.123, z - 0.002),
        RX(-1.75),
      ),
      fore,
    );
    for (const [f, y, L, W, up, c] of [
      [o, 1.15, 0.13, 0.085, 2.5, 0.4],
      [o + s * 0.62, 1.15, 0.15, 0.08, 2.62, 0.5],
      [PI, 1.16, 0.1, 0.085, 0.16, -0.5],
      [o + s * 0.3, 1.135, 0.1, 0.085, 0.3, -0.3],
      [o - s * 0.5, 1.14, 0.08, 0.06, 0.3, -0.2],
    ])
      A.add(
        put(
          leaf(L * g * (up > 1 ? fin : 1), W * g * (up > 1 ? mix(0.6, 1, fin) : 1), {
            prof: up > 1 ? 'blade' : 'thorn',
            cup: 0.5, curl: c, nv: 5, hi: 1.25,
          }),
          T(x + sin(f) * 0.04 * g, y - (up > 1 ? 0.028 : 0), z + cos(f) * 0.04 * g),
          RY(f),
          RX(-up),
        ),
        fore,
      );
    // 前臂：上緣在外側升成一個尖；護手往下張開
    ringPlate(
      A,
      x,
      z,
      [
        [0.93, 0.036 * g],
        [0.98, 0.0405 * g],
        [1.04, 0.047 * g],
        [1.078, 0.047 * g],
      ],
      fore,
      { up: a => 0.042 * cusp(a, o + s * 0.3, 0.9), cell, uv: [i0, 0.3, i0 + 0.5, 0.75], nv: 4 },
    );
    ringPlate(
      A,
      x,
      z,
      [
        [0.882, 0.057 * g],
        [0.912, 0.046 * g],
        [0.956, 0.0395 * g],
      ],
      fore,
      { dn: a => -0.022 * cusp(a, o, 1), up: a => 0.014 * cusp(a, o, 1), rim: 0.0048, tint: steel(1.15, 0.7) },
    );
    A.add(
      put(
        leaf(0.085, 0.062, { prof: 'scale', cup: 0.5, keel: 0.008, nv: 4 }),
        T(hx + s * 0.024, 0.895, -0.005),
        RY(o),
        RX(-0.12),
      ),
      hand,
    );
    hands(A, n, s, { claw });
  }
}
// 鐵靴：五片往前疊的弧甲，每片前緣中央收尖，最後一片是鞋尖
export function sabaton(A, q, foot, g, toe) {
  const z0 = -0.066 * g,
    z1 = (0.135 + 0.085 * toe) * g,
    W = v =>
      0.051 * g * (0.9 + 0.22 * sin(PI * clamp(v))) * (v > 0.5 ? pow(max(0, 1 - pow((v - 0.5) / 0.5, 2)), 0.75) : 1) + 0.001,
    H = v => (0.016 + 0.092 * pow(1 - v, 1.35)) * g,
    n = 5;
  for (let i = 0; i < n; i++) {
    const a = i ? (i / n) * 0.94 : 0,
      b = i === n - 1 ? 1 : ((i + 1) / n) * 0.94 + 0.05,
      o = 0.003 * (n - 1 - i);
    A.add(
      plate(
        12,
        3,
        (u, t) => {
          const e = (u - 0.5) * PI,
            v = min(1, mix(a, b, t)),
            c = pow(max(0, cos(e)), 0.8);
          return [
            q + sin(e) * (W(v) + o),
            c * (H(v) + o) + 0.002,
            mix(z0, z1, v) + (i === n - 1 ? 0 : 0.02 * g * pow(max(0, cos(e)), 3) * t),
          ];
        },
        {
          on: i === n - 1 ? 't' : 'l',
          trim: 3, rim: 0.0038, edge: C.edge,
          tint: steel(1.02, 0.5),
          out: [q, -0.05, 0.03], k: [1, 0, 0.002],
        },
      ),
      foot,
    );
  }
  A.add(
    plate(
      10,
      3,
      (u, t) => {
        const e = PI / 2 + u * PI,
          r = mix(0.047, 0.052, t) * g;
        return [q + sin(e) * r, mix(0.1, 0.002, t) * g, z0 + 0.006 + cos(e) * r * 0.62];
      },
      { on: 't', rim: 0.0036, edge: C.edge, tint: steel(0.95), out: [q, null, z0 + 0.03] },
    ),
    foot,
  );
}
// 腿：大腿甲兩片、膝的四角星、脛甲、踝、鐵靴
export function legs(A, { g = 1, dx = 0, cell = 'vine', toe = 1, knee = null, star = 1, glow = 0.5, boot = sabaton } = {}) {
  for (const [n, s] of SIDES) {
    const q = s * (0.09 + dx * 0.5),
      up = n + 'UpLeg',
      leg = n + 'Leg',
      foot = n + 'Foot',
      i0 = s > 0 ? 0.05 : 0.45;
    A.add(bundle([q, 0.93, 0], [q, 0.09, 0], 6, 0.025 * g, 0.0115 * g, 3, { glow: glow * 0.12, seg: 18 }), (X, y) =>
      y > 0.3 ? bend(up, leg, 0.43, 0.52)(X, y) : bend(leg, foot, 0.07, 0.13)(X, y),
    );
    A.add(bundle([q, 0.9, 0], [q, 0.12, 0], 3, 0.03 * g, 0.0026, 3.4, { glow: glow * 2, seg: 18 }), (X, y) =>
      y > 0.3 ? bend(up, leg, 0.43, 0.52)(X, y) : bend(leg, foot, 0.07, 0.13)(X, y),
    );
    ringPlate(
      A,
      q,
      0.002,
      [
        [0.575, 0.058 * g, 0.063 * g, 0.006],
        [0.65, 0.067 * g, 0.074 * g, 0.006],
        [0.75, 0.076 * g, 0.083 * g, 0.003],
        [0.84, 0.078 * g, 0.082 * g],
      ],
      up,
      { ridge: 0.01, cell, uv: [i0, 0, i0 + 0.5, 0.6], nv: 4, dn: a => -0.022 * cusp(a, 0, 0.8) },
    );
    ringPlate(
      A,
      q,
      0.002,
      [
        [0.535, 0.053 * g, 0.058 * g, 0.006],
        [0.6, 0.058 * g, 0.064 * g, 0.006],
      ],
      up,
      { on: 'l', nv: 2, dn: a => 0.02 * cusp(a, 0, 0.9) },
    );
    // 膝：圓殼加上下左右四片尖甲
    A.add(
      put(
        prim(new THREE.SphereGeometry(0.057 * g, 16, 9, 0, PI * 2, 0, PI * 0.58), dim(C.steel, 1.05)),
        T(q, 0.478, 0.01),
        RX(1.35),
      ),
      leg,
    );
    for (const [a, L, W] of [
      [PI, 0.125, 0.082],
      [0, 0.12, 0.08],
      [(PI / 2) * 0.92, 0.075, 0.07],
      [(-PI / 2) * 0.92, 0.075, 0.07],
    ])
      A.add(
        put(
          leaf(L * g * star, W * g, { cup: 0.35, curl: -0.45, keel: 0.014, nv: 5 }),
          T(q, 0.487, 0.066 * g),
          RZ(a),
          RX(0.1),
          T(0, 0.012, 0),
        ),
        leg,
      );
    if (knee) A.add(put(knee(), T(q, 0.487, 0.084 * g)), leg);
    ringPlate(
      A,
      q,
      0,
      [
        [0.13, 0.036 * g, 0.043 * g, 0.004],
        [0.2, 0.039 * g, 0.047 * g, 0],
        [0.29, 0.051 * g, 0.061 * g, -0.01],
        [0.37, 0.056 * g, 0.065 * g, -0.012],
        [0.435, 0.053 * g, 0.059 * g, -0.005],
      ],
      leg,
      {
        ridge: 0.016, n: 2, keel: 0.5,
        cell,
        uv: [i0, 0.1, i0 + 0.45, 1], nv: 6,
        up: a => 0.03 * cusp(a, 0, 0.9),
        dn: a => -0.02 * cusp(a, 0, 0.8),
      },
    );
    ringPlate(
      A,
      q,
      0.002,
      [
        [0.09, 0.047 * g, 0.058 * g, 0.008],
        [0.118, 0.041 * g, 0.05 * g, 0.006],
        [0.15, 0.0385 * g, 0.045 * g, 0.003],
      ],
      leg,
      { nv: 2, dn: a => -0.018 * cusp(a, 0, 0.9), tint: steel(1.1, 0.6) },
    );
    boot(A, q, foot, g, toe);
  }
}
