// 布蘭特・黑鋼：全城唯一的爐火看守人（floors/floor-093/npcs/npc-blacksmith.md）。
// 造型照形象圖：全白的短髮與鬍渣、毛領、捲到手肘的袖子、燒出破洞的皮圍裙、翻毛的厚靴，肩上扛著鍛鎚。
// 右肩比左肩厚一截；兩條前臂是燙過的舊疤。圍裙口袋裡有一把手掌長、沒有開鋒的小劍。
import * as THREE from 'three';
import {
  cells, SIDES, SOFT, T, RX, RY, RZ, SC, V, C, put, prim, tube, grid, plate, shell, bend, trunkW, blend, dim, lin, step, mix,
  clamp, rnd, rr,
} from './armour-kit.mjs';
import { drape } from './knight-parts.mjs';
import { CHEST, belt, boots, cowl, shirt, sleeves, trousers } from './folk.mjs';
import { dress, leftWrist } from './person-kit.mjs';
import { buildTongs, TONGS } from '../quest/forge-props.mjs';
import { SKULL, RX_, RY_, RZ_, bristles, dome, onHead } from './hair.mjs';
import { beardAt, ears, onFace } from './head.mjs';

const { sin, cos, PI, max, abs, pow, sqrt } = Math,
  bell = (x, at, w) => Math.exp(-(((x - at) / w) ** 2));
const WOOL = lin('#2b2d37'),
  APRON = lin('#5a3c29'),
  SCORCH = lin('#1d1512'),
  STRAP = lin('#4b3223'),
  FUR = lin('#6d675f'),
  SKIN = lin('#a87b62'),
  SCAR = lin('#8f5346'),
  PALE = lin('#bd9680'),
  WOOD = lin('#6a4c36'),
  // 圍裙很長又很硬：左半邊整片跟著左腿、右半邊跟著右腿，跨步時大腿才不會穿出來
  hem = (x, y) => {
    const k = step(1, 0.7, y) * 0.96,
      L = step(-0.09, 0.09, x);
    return [
      ['Hips', 1 - k],
      ['LeftUpLeg', k * L],
      ['RightUpLeg', k * (1 - L)],
    ];
  };

/* ---------- 頭髮、耳朵、鬍子 ---------- */
// 髮際線：額頭高，兩邊的額角退後；耳朵前面留一段鬢角接鬍子，繞過耳朵再往下到後頸
const LINE = a => {
  const q = abs(a);
  return 1.65 + 0.012 * bell(q, 0.62, 0.2) - 0.075 * step(0.85, 1.22, q) + 0.036 * bell(q, 1.62, 0.2) - 0.05 * step(1.8, 2.7, q);
};
// 髮旋在頭頂偏後。頭髮由髮旋往四面長：前面往前往上撥，兩側與後腦貼著往下
const WHORL = V(-0.06, cos(0.5), -sin(0.5)).normalize();
// 頭上某個方向 d（單位向量）、離頭皮 lift 公尺的點。耳朵以下不再往內收成球
const onSkull = (d, lift) =>
  d.y >= 0
    ? V(SKULL.x + d.x * (RX_ + lift), SKULL.y + d.y * (RY_ + lift), SKULL.z + d.z * (RZ_ + lift))
    : onHead(Math.atan2(d.x, d.z), SKULL.y + d.y * RY_, lift, 0);
function cropped(H, K) {
  const cap = dome(LINE, 0.0012),
    few = cells(10, 1) < 10, // 手機：根數少、每根粗一點
    white = lin('#f4f5f8'),
    hairs = [];
  // 底下墊一片同色的，才不會露出頭皮
  H.add(
    grid(cells(34, 20), cells(9, 6), (u, v) => cap((u - 0.5) * PI * 2, v).toArray(), {
      wrap: true, exact: true, k: SOFT, out: [0, 1.58, SKULL.z],
      tint: (u, v) => dim(blend(K.HAIR, K.SHADE, 0.5), 0.7 + 0.1 * v),
    }),
    'Head',
  );
  // 髮旋為軸的座標：ahead 往前、left 往左
  const left = V(1, 0, 0).addScaledVector(WHORL, -WHORL.x).normalize(),
    ahead = left.clone().cross(WHORL).normalize();
  // 一圈一圈往外，一圈有好幾撮；後一圈的根藏在前一圈的尾端底下
  for (let ring = 0; ring < 14; ring++) {
    const th = 0.08 + ring * 0.165,
      n = max(4, Math.round((PI * 2 * sin(th) * 0.1) / 0.0135));
    for (let i = 0; i < n; i++) {
      const turn = ((i + ((ring * 0.38) % 1) + rr(-0.3, 0.3)) / n) * PI * 2,
        t0 = th + rr(-0.05, 0.05),
        d = WHORL.clone()
          .multiplyScalar(cos(t0))
          .addScaledVector(ahead, sin(t0) * cos(turn))
          .addScaledVector(left, sin(t0) * sin(turn))
          .normalize(),
        a = Math.atan2(d.x, d.z),
        up = SKULL.y + d.y * RY_ - LINE(a);
      if (up < 0.0005) continue;
      const top = step(0.35, 0.85, d.y), // 頭頂長、兩側與後腦短
        front = step(1, 0.35, abs(a)) * step(0.15, 0.45, d.y),
        edge = step(0.03, 0.004, up) * (1 - front), // 靠近髮際的剪得最短
        len = mix(mix(0.024, 0.044, top), 0.046, front) * mix(1, 0.7, edge) * rr(0.8, 1.2),
        high = mix(mix(0.0025, 0.014, top), 0.021, front) * rr(0.45, 1.5), // 髮梢離頭皮多高
        curl = rr(-0.3, 0.3) + 0.5 * step(0.7, 0.1, th) + 0.3 * front, // 髮旋附近繞著轉，前額往他的左邊撥
        spot = [d.clone()],
        flow = V(),
        side = V();
      for (let k = 0; k < 4; k++) {
        const q = spot[k].clone();
        flow.copy(q).multiplyScalar(WHORL.dot(q)).sub(WHORL).normalize();
        side.copy(q).cross(flow);
        spot.push(
          q
            .addScaledVector(flow, len / 4 / 0.1)
            .addScaledVector(side, (curl * len) / 4 / 0.1)
            .normalize(),
        );
      }
      const root = onSkull(spot[0], 0.0008),
        mid = onSkull(spot[2], 0.003 + high * 0.34),
        tip = onSkull(spot[4], 0.0028 + high),
        out = onSkull(spot[2], 0.02).sub(onSkull(spot[2], 0)).normalize();
      // 額前的不往臉上垂：抬高、往前
      mid.add(V(0, 0.006 * front, 0.002 * front));
      tip.add(V(0, 0.017 * front, 0.003 * front));
      const along = tip.clone().sub(root).normalize(),
        over = along.clone().cross(out).normalize(),
        tone = rr(0, 0.34), // 一撮一個深淺
        close = mix(0.62, 0.2, max(top, front)); // 髮梢收得多攏：頭頂收成一束尖，兩側平平的
      for (let h = 0, m = few ? 5 : 12; h < m; h++) {
        const u = rr(-1, 1),
          v = rr(-0.9, 0.9),
          off = (p, r, w = 0) =>
            p
              .clone()
              .addScaledVector(over, u * r)
              .addScaledVector(along, v * 0.0085 + w)
              .addScaledVector(out, 0.0012 * (1 - u * u)),
          p = off(root, 0.0088),
          e = off(tip, 0.0088 * close, rr(-0.14, 0.1) * len);
        hairs.push({
          p,
          mid: off(mid, 0.0088 * mix(1, close, 0.42)),
          d: e.sub(p),
          w: (few ? 0.0019 : 0.0011) * rr(0.75, 1.25),
          out: out
            .clone()
            .addScaledVector(over, u * 0.75)
            .normalize(), // 一撮是圓的：兩側的毛朝兩側
          c: dim(blend(K.SHADE, K.HAIR, 0.3), rr(0.75, 1)),
          tip: blend(blend(K.HAIR, K.SHADE, tone), white, rr(0, 0.5)),
        });
      }
    }
  }
  H.add(bristles(hairs), 'Head');
  ears(H, LOOK.face);
  // 鬍子：很短，貼著下顎往下長。正面的細節在貼圖上，這裡補輪廓與兩側
  const list = [],
    [lit, grey] = [lin('#e6e6e8'), lin('#8d868a')];
  for (let i = 0; i < (few ? 2100 : 5200); i++) {
    const at = rr(-1.56, 1.56),
      h = rr(-0.001, 0.112),
      q = abs(onFace(LOOK.face, at, max(0.0004, h))[0]);
    if (rnd() > beardAt(q, h) * mix(0.35, 1, step(0.03, 0.055, q))) continue;
    const y = max(0.0004, h),
      p = V(...onFace(LOOK.face, at, y, 0.0002)),
      o = V(...onFace(LOOK.face, at, y, 0.01))
        .sub(p)
        .normalize(),
      under = step(0.014, 0, h); // 下巴底下的往前往下掛
    list.push({
      p,
      out: o,
      w: (few ? 0.0011 : 0.00068) * rr(0.8, 1.2),
      rise: 0.16,
      c: blend(grey, lit, rr(0.1, 0.5)),
      tip: blend(grey, lit, rr(0.55, 1)),
      d: V(at * 0.16 + rr(-0.28, 0.28), -1, rr(-0.1, 0.2))
        .addScaledVector(o, mix(0.22, 0.5, under))
        .normalize()
        .multiplyScalar(rr(0.0055, 0.0095)),
    });
  }
  H.add(bristles(list), 'Head');
}
export const LOOK = {
  hair: cropped, fine: true, tones: ['#dfe0e4', '#8e9099'],
  face: {
    skin: '#c4967c', dusk: '96,66,58', socket: '92,58,50', iris: ['#d3dbe2', '#93a5b4', '#5d6d7c', '#333d48'],
    brow: 'rgba(206,204,206,.95)', bold: 0.0036, lash: '#3b302c', lashes: 0, tired: 0.34, flush: 0.24, lid: [0.004, 0.0066],
    lip: ['rgba(132,80,70,.6)', 'rgba(162,108,94,.45)'], frost: 0, vein: false, soot: 0.3, jaw: 1.13, chin: 1.3, eye: 0.82,
    calm: 0.0004, rugged: 1, age: 1, beard: ['226,226,230', '168,158,154'],
  },
};

/* ---------- 毛皮 ---------- */
// 一圈細毛。at(u) 回傳 [位置, 朝外的方向]；down：往下順多少
function fur(A, n, at, w, { len = 0.042, wide = 0.0017, tone = FUR, down = 0.55, deep = 0.006 } = {}) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const [p, o] = at((i + rr(-0.5, 0.5)) / n),
      out = o.clone().normalize(),
      clump = 0.5 + 0.5 * sin(i * 0.37) * sin(i * 0.113 + 1), // 一綹一綹的，不要像刷子一樣齊
      L = len * rr(0.65, 1.15) * mix(0.8, 1.2, clump);
    list.push({
      p: V(...p).addScaledVector(out, -deep * rnd()),
      out: out
        .clone()
        .add(V(0, 0.5, 0))
        .normalize(),
      w: wide * rr(0.75, 1.3),
      rise: 0.14,
      c: dim(tone, rr(0.3, 0.55)),
      tip: dim(tone, mix(0.95, 1.75, clump) * rr(0.8, 1.15)),
      d: out
        .clone()
        .add(V(rr(-0.3, 0.3) + 0.35 * sin(i * 0.21), -down + rr(-0.28, 0.28), rr(-0.3, 0.3)))
        .normalize()
        .multiplyScalar(L),
    });
  }
  A.add(bristles(list), w);
}
const collar = (A, low) => {
  const w = x => {
    const s = clamp((abs(x) - 0.13) / 0.08) * 0.5;
    return [
      [(x > 0 ? 'Left' : 'Right') + 'Arm', s],
      ['Chest', 1 - s],
    ];
  };
  // 底下先墊一圈厚的，毛才不會稀稀落落露出衣服
  A.add(
    grid(
      cells(40, 22),
      cells(9, 6),
      (u, v) => {
        const a = mix(0.36, PI * 2 - 0.36, u),
          e = v * PI,
          R = mix(0.092, 0.196, v),
          D = mix(0.082, 0.128, v),
          fat = 0.03 * sin(e) * (1 + 0.22 * sin(a * 11) * sin(v * 9));
        return [sin(a) * (R + fat * 0.5), 1.452 - 0.078 * v - 0.02 * pow(abs(sin(a)), 3) + fat, cos(a) * (D + fat * 0.6) - 0.008];
      },
      { exact: true, k: SOFT, out: [0, 1.3, 0], tint: (u, v) => dim(FUR, 0.62 + 0.5 * abs(sin(u * 97 + v * 31))) },
    ),
    w,
  );
  // 由領口到肩頭都長毛，胸前留一道開口。高度隨機，才不會一排一排像茅草
  const RINGS = [
    [1.47, 0.11, 0.091, 0.3],
    [1.458, 0.13, 0.103, 0.15],
    [1.44, 0.156, 0.115, -0.05],
    [1.416, 0.18, 0.125, -0.3],
    [1.388, 0.2, 0.132, -0.6],
    [1.364, 0.207, 0.135, -0.9],
  ];
  fur(
    A,
    low ? 900 : 2300,
    u => {
      const q = (RINGS.length - 1) * rnd() ** 0.85,
        i = Math.min(RINGS.length - 2, Math.floor(q)),
        [y, R, D, up] = RINGS[i].map((x, n) => mix(x, RINGS[i + 1][n], q - i)),
        a = mix(0.4, PI * 2 - 0.4, clamp(u));
      return [[sin(a) * R, y - 0.02 * pow(abs(sin(a)), 3), cos(a) * D - 0.008], V(sin(a), up, cos(a))];
    },
    w,
    { len: 0.046, wide: low ? 0.0029 : 0.0018, down: 0.5, deep: 0.01 },
  );
};

/* ---------- 前臂：燙得沒有汗毛的舊疤 ---------- */
function forearms(A) {
  for (const [n, s] of SIDES) {
    const x = s * 0.178,
      big = s < 0 ? 1.1 : 1.02;
    A.add(
      grid(
        cells(16, 9),
        cells(12, 7),
        (u, v) => {
          const a = u * PI * 2,
            y = mix(1.15, 0.872, v),
            r = mix(0.0475, 0.0315, pow(v, 1.15)) * big * (1 + 0.16 * bell(v, 0.24, 0.2) * max(0, cos(a - 0.4)));
          return [x + sin(a) * r, y, -0.004 + cos(a) * r * 1.06];
        },
        {
          wrap: true, exact: true, k: SOFT, out: [x, null, -0.004],
          tint: (u, v) => {
            const n1 = 0.5 + 0.5 * sin(u * 17 + v * 11 + s * 2) * sin(v * 19 - u * 9),
              n2 = 0.5 + 0.5 * sin(u * 31 - v * 23 + s);
            return blend(blend(SKIN, SCAR, 0.62 * step(0.45, 0.8, n1)), PALE, 0.5 * step(0.72, 0.95, n2));
          },
        },
      ),
      bend(n + 'Arm', n + 'ForeArm', 1.08, 1.16),
    );
  }
}

/* ---------- 手 ---------- */
// 兩隻手都握著東西：手指繞著柄，拇指從前面扣回來。柄穿過手的 z 軸（右手的鎚子、左手的火鉗同一個位置）
function fists(A) {
  const KNUCKLE = blend(SKIN, SCAR, 0.35);
  for (const [n, s] of SIDES) {
    const x = s * 0.178,
      b = n + 'Hand';
    A.add(
      put(prim(new THREE.SphereGeometry(0.037, 12, 9), SKIN, SOFT), T(x + s * 0.004, 0.856, -0.003), SC(0.72, 1.12, 1.16)),
      b,
    );
    for (let i = 0; i < 4; i++) {
      const z = 0.0315 - i * 0.0205,
        r = [0.97, 1.04, 1, 0.9][i];
      A.add(
        tube(
          Array.from({ length: 8 }, (_, k) => {
            const a = mix(1.15, -3.5, k / 7); // 由手背繞過指節，往下、往內，指尖收回掌心
            return V(x + s * (cos(a) * 0.0248 * r - 0.001), 0.8075 + sin(a) * 0.0262 * r, z);
          }),
          0.0112 * r,
          0.0088 * r,
          { seg: 10, sides: 6, tint: v => blend(KNUCKLE, SKIN, step(0.1, 0.4, v)), k: SOFT },
        ),
        b,
      );
    }
    A.add(
      tube(
        [
          V(x - s * 0.004, 0.866, 0.022),
          V(x - s * 0.02, 0.84, 0.046),
          V(x - s * 0.033, 0.812, 0.043),
          V(x - s * 0.031, 0.79, 0.022),
        ],
        0.0128,
        0.0098,
        { seg: 8, sides: 6, tint: v => blend(SKIN, KNUCKLE, 0.5 * v), k: SOFT },
      ),
      b,
    );
  }
}

/* ---------- 圍裙 ---------- */
const trunk = shell(CHEST, { n: 2.2 });
// 上半貼著胸，下半是一整片，蓋到小腿；兩側往後包，下緣燒出破口
const HALF = y => mix(0.5, 1.5, step(1.3, 1.02, y));
function apron(A) {
  const top = 1.325,
    low = 0.375,
    at = (u, t) => {
      const y = mix(top, low, t),
        q = u * 2 - 1,
        a = q * HALF(y);
      if (y > 1) {
        const p = trunk(a, y, 0.034);
        return [p[0], y + 0.012 * q * q, p[2]];
      }
      const k = (1 - y) / (1 - low),
        r = 0.162 + 0.078 * pow(k, 0.7) + 0.012 * sin(a * 5 + 0.6) * k;
      return [sin(a) * r * 1.06, y - 0.03 * q * q * k, cos(a) * r * 0.95 + 0.012 * k];
    };
  drape(A, at, (x, y, z) => (y > 1 ? trunkW(x, y) : hem(x, y, z)), {
    nu: 34, nv: 30, tone: APRON,
    lining: dim(APRON, 0.5),
    tear: 0.86, rag: 0.8,
    fold: (u, t) => 0.62 + 0.25 * sin(u * 13 + 1) * t + 0.12 * sin(u * 31 + t * 9),
    deep: 0.35, soft: 0.02,
  });
  // 爐火濺上來的焦痕
  for (let i = 0; i < 16; i++) {
    const u = rr(0.12, 0.88),
      t = rr(0.2, 0.86),
      p = at(u, t),
      a = (u * 2 - 1) * HALF(mix(top, low, t)),
      r = rr(0.008, 0.024);
    A.add(
      put(
        prim(new THREE.CircleGeometry(r, 7), blend(SCORCH, APRON, rnd() * 0.4), SOFT),
        T(p[0] * 1.012, p[1], p[2] + 0.0045),
        RY(a),
        SC(1, rr(0.7, 1.5), 1),
      ),
      (x, y, z) => (y > 1 ? trunkW(x, y) : hem(x, y, z)),
    );
  }
  // 兩條肩帶：由胸前的扣環繞過肩膀，在背後交叉
  for (const s of [-1, 1]) {
    const p = [
      V(s * 0.074, 1.315, 0.147),
      V(s * 0.09, 1.4, 0.105),
      V(s * 0.092, 1.446, 0),
      V(s * 0.07, 1.39, -0.118),
      V(-s * 0.02, 1.2, -0.147),
      V(-s * 0.09, 1.02, -0.128),
    ];
    A.add(
      tube(p, 0.0125, 0.0115, { seg: 18, sides: 6, tint: v => dim(STRAP, 0.85 + 0.25 * sin(v * 30)), k: [0.05, 0, 0.004] }),
      trunkW,
    );
    A.add(put(prim(new THREE.TorusGeometry(0.0145, 0.0034, 5, 4), C.edge), T(s * 0.076, 1.318, 0.158), RZ(PI / 4)), 'Chest');
  }
  // 腰上的繫帶，在左前方打結
  A.add(
    grid(
      cells(34, 20),
      2,
      (u, v) => {
        const a = u * PI * 2,
          p = trunk(a, 1, 0.041);
        return [p[0], 1.012 - 0.026 * v + 0.004 * sin(a * 3), p[2]];
      },
      { wrap: true, exact: true, k: SOFT, out: [0, null, 0], tint: (u, v) => dim(STRAP, 0.9 + 0.35 * v) },
    ),
    'Hips',
  );
  const k = V(0.07, 1, 0.146);
  for (const [dx, dy] of [
    [-0.05, 0.022],
    [0.056, 0.018],
  ])
    A.add(
      tube(
        [
          k.clone(),
          V(k.x + dx * 0.7, k.y + dy, k.z + 0.016),
          V(k.x + dx, k.y - 0.012, k.z + 0.01),
          V(k.x + dx * 0.3, k.y - 0.014, k.z + 0.006),
          k.clone(),
        ],
        0.0062,
        0.0062,
        { seg: 12, sides: 5, tint: STRAP, k: SOFT },
      ),
      'Hips',
    );
  for (const [dx, L] of [
    [-0.02, 0.2],
    [0.028, 0.16],
  ])
    A.add(
      tube([k.clone(), V(k.x + dx, k.y - L * 0.4, k.z + 0.03), V(k.x + dx * 1.6, k.y - L, k.z + 0.04)], 0.0068, 0.0052, {
        seg: 8, sides: 5,
        tint: dim(STRAP, 1.1),
        k: SOFT,
      }),
      hem,
    );
  A.add(put(prim(new THREE.SphereGeometry(0.0125, 7, 5), STRAP, SOFT), T(k.x, k.y, k.z + 0.008)), 'Hips');
}
// 右邊的口袋與小劍：只露出護手、握柄與柄頭
function pocket(A) {
  const M = [T(-0.088, 0.9, 0.158), RY(-0.5), RX(-0.06)],
    brass = lin('#a98b52');
  A.add(
    put(
      plate(
        8,
        6,
        (u, v) => {
          const q = u * 2 - 1;
          return [q * 0.056 * (1 - 0.06 * v), 0.045 - 0.115 * v, 0.017 * sqrt(max(0, 1 - q * q * 0.9)) * step(0, 0.2, v) + 0.004];
        },
        { on: 'tlab', out: null, tint: (u, v) => dim(APRON, 1.12 - 0.3 * v), rim: 0.0028, k: SOFT, edge: dim(STRAP, 1.3) },
      ),
      ...M,
    ),
    hem,
  );
  A.add(
    put(
      [
        put(prim(new THREE.BoxGeometry(0.046, 0.0075, 0.009), brass), T(0, 0.052, 0.012)),
        put(prim(new THREE.CylinderGeometry(0.0052, 0.0058, 0.034, 6), STRAP, SOFT), T(0, 0.073, 0.012)),
        put(prim(new THREE.SphereGeometry(0.0085, 8, 6), brass), T(0, 0.095, 0.012)),
        put(prim(new THREE.BoxGeometry(0.014, 0.03, 0.004), C.blade), T(0, 0.036, 0.011)),
      ],
      ...M,
      RZ(0.16),
    ),
    hem,
  );
}

/* ---------- 鍛鎚 ---------- */
// 握的地方在原點，鎚頭在 +y 那一頭。鎚面磨得發亮，稜角敲鈍了
function hammer(S, low) {
  S.add(
    grid(
      low ? 6 : 9,
      low ? 8 : 14,
      (u, v) => {
        const a = u * PI * 2,
          r = 0.0172 * mix(1.12, 0.94, v) * (1 + 0.05 * sin(v * 17));
        return [cos(a) * r, mix(-0.17, 0.56, v), sin(a) * r * 1.2];
      },
      {
        wrap: true, exact: true, k: SOFT, out: [0, null, 0],
        tint: (u, v) => dim(WOOD, (0.78 + 0.3 * sin(v * 41 + u * 7)) * (1 - 0.35 * bell(v, 0.22, 0.12))),
      },
    ),
  );
  const head = new THREE.BoxGeometry(0.105, 0.112, 0.23, 3, 3, 5),
    p = head.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i) / 0.0525, p.getY(i) / 0.056, p.getZ(i) / 0.115],
      edge = pow(abs(x), 6) + pow(abs(y), 6) + pow(abs(z), 6),
      k = 1 - 0.055 * max(0, edge - 1);
    p.setXYZ(i, p.getX(i) * k * (1 - 0.08 * (1 - abs(z))), p.getY(i) * k * (1 - 0.08 * (1 - abs(z))), p.getZ(i) * k);
  }
  const g = prim(head, dim(C.steel, 1.05)),
    c = g.attributes.color;
  for (let i = 0; i < p.count; i++) if (abs(p.getZ(i)) > 0.1) c.setXYZ(i, ...dim(C.edge, 0.95 + 0.15 * sin(i)));
  S.add(put(g, T(0, 0.56, 0)));
  for (const y of [0.495, 0.622]) S.add(put(prim(new THREE.BoxGeometry(0.05, 0.016, 0.055), dim(C.steel, 1.3)), T(0, y, 0)));
}

/* ---------- 人 ---------- */
// f.reach：火鉗夾著的那一點在哪裡（世界座標）。null 是垂在身邊。f.jaw：鉗口現在在哪裡
export function buildForgeKeeper({ env, low = false } = {}) {
  const f = dress({
    env,
    low,
    L: LOOK, name: 'brandt', seed: 52, eyes: [0.4], wide: 1.34, scale: [1.13, 1.075, 1.13], head: [0.94, 0.965, 0.95],
    detail: 0.66, look: { uFrost: 0, uCool: 0.12, uRim: 0.3 },
    wear(A, lite) {
      shirt(A, WOOL, { fat: 0.02 });
      sleeves(A, WOOL, { to: 1.125, r: 1.3, roll: true, sides: [['Right', -1]] }); // 右肩、右臂比左邊厚一截
      sleeves(A, WOOL, { to: 1.125, r: 1.14, roll: true, sides: [['Left', 1]] });
      forearms(A);
      fists(A);
      trousers(A, lin('#2a2a33'));
      boots(A, lin('#4a3527'), { top: 0.36, cuff: false, slim: 1.1 });
      // 靴口翻出來的毛：上下三排
      for (const [n, s] of SIDES)
        for (const [y, r] of [
          [0.374, 0.064],
          [0.36, 0.071],
          [0.344, 0.073],
        ])
          fur(
            A,
            lite ? 44 : 110,
            u => {
              const a = u * PI * 2;
              return [[s * 0.09 + sin(a) * r, y, cos(a) * r * 1.1], V(sin(a), 0.1, cos(a))];
            },
            n + 'Leg',
            { len: 0.03, wide: lite ? 0.0028 : 0.0018, tone: lin('#948679'), down: 0.7 },
          );
      belt(A, { fat: 0.026, pouch: false });
      apron(A);
      pocket(A);
      cowl(A, lin('#23242c'));
      collar(A, lite);
    },
    held: S => hammer(S, low),
  });
  const tongs = buildTongs({ env }),
    hold = new THREE.Group(),
    wrist = leftWrist(f),
    way = V(0.08, -0.8, 0.6).normalize(), // 垂著的時候：往前往下
    want = V(),
    grip = V(),
    update = f.update,
    dispose = f.dispose;
  // 和右手拿鎚子同一個接法：柄穿過手的 z 軸
  hold.position.set(0, -0.078, 0);
  hold.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)));
  hold.add(tongs.root);
  f.bones.LeftHand.add(hold);
  f.reach = null;
  f.jaw = V();
  f.update = (dt, o) => {
    update(dt, o);
    if (f.reach) {
      f.bones.LeftHand.updateWorldMatrix(true, false);
      want
        .copy(f.root.worldToLocal(grip.copy(f.reach)))
        .sub(f.root.worldToLocal(hold.getWorldPosition(grip)))
        .normalize();
    } else want.set(0.08, -0.8, 0.6).normalize();
    way.lerp(want, 1 - Math.exp(-9 * dt)).normalize();
    wrist(({ x, y, z, low: arm }) => {
      z.copy(way);
      y.copy(arm).addScaledVector(z, -arm.dot(z));
      if (y.lengthSq() < 0.02) y.set(0, -1, 0).addScaledVector(z, z.y); // 鉗子和前臂成一直線時，手指朝下
      y.normalize().negate();
      x.crossVectors(y, z);
    });
    f.jaw.set(0, TONGS, 0);
    tongs.root.localToWorld((tongs.root.updateWorldMatrix(true, false), f.jaw));
  };
  f.dispose = () => {
    tongs.dispose();
    dispose?.();
  };
  return f;
}
// 平常：鎚子扛在右肩上，左手垂著
export const STAND = {
  hy: -0.01, hyaw: 0.06, lean: -0.03, twist: 0.05, nod: 0.02, look: 0.08, rx: -0.29, ry: 1.3, rz: 0.2, dx: 0.16, dy: 0.62,
  dz: -0.78, re: 0.25, lx: 0.32, ly: 0.8, lz: 0.05, le: 0.25, lfx: 0.17, lfz: 0.05, rfx: -0.17, rfz: -0.05, lfa: 0.4, rfa: -0.4,
};
