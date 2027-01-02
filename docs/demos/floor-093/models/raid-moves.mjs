// 攻略組的動作表：把每一段動作先算好，存成一張小圖，畫的時候由顯示卡自己查。四十五個人每格只要告訴它「哪一段的第幾秒」。
// 骨架與手腳的算法沿用 captain.mjs，跑步與走路沿用 core/motion.mjs（腳踩下去就固定，不會滑）。
// 圖的一列是一格動作，一根骨頭佔三格（3×4 矩陣的三列），相鄰兩格動作之間由顯示卡內插。
import * as THREE from 'three';
import { buildCaptain, REST } from './captain.mjs';
import { enliven } from '../core/motion.mjs';
import { retire } from '../core/retire.mjs';
import { BONES, KINDS } from './raiders.mjs';
import { smooth, sin, PI, mix } from '../core/math.mjs';

/* ---------- 姿勢：欄位同 captain.mjs 的 REST。sh 是盾的方向 [左右轉, 前後仰, 傾斜] ---------- */
const K = (...o) =>
  Object.assign(
    {
      ...REST, hy: -0.06, hyaw: -0.14, lean: 0.08, twist: -0.06, rx: -0.27, ry: 0.94, rz: 0.27, dx: -0.06, dy: 0.32, dz: 1, re: -0.5,
      lx: 0.25, ly: 0.98, lz: 0.22, le: -0.5, lfx: 0.13, lfz: 0.18, rfx: -0.15, rfz: -0.17, rfa: -0.5, sh: [0, -0.05, 0],
    },
    ...o,
  );
// 膝蓋一軟、跪下、往前垂著睡。兵器落在身旁
const HURT = {
    hy: -0.17, hz: -0.17, hyaw: -0.36, lean: -0.18, twist: -0.5, nod: -0.06, side: -0.1, rx: -0.5, ry: 0.86, rz: 0, dx: -0.7,
    dy: -0.4, dz: 0.3, lx: 0.24, ly: 0.98, lz: 0.22, lfz: 0.32, rfz: -0.42, sh: [0.5, 0.2, 0.3],
  },
  BUCKLE = {
    hy: -0.32, hz: -0.04, lean: 0.36, twist: -0.12, nod: 0.5, side: 0.08, rx: -0.4, ry: 0.62, rz: 0.12, dx: -0.4, dy: -0.8,
    dz: 0.1, lx: 0.22, ly: 0.74, lz: 0.26, lfz: 0.24, rfz: -0.34, sh: [0.3, -0.5, 0.3],
  },
  SLEEP = {
    hy: -0.56, hz: -0.04, hyaw: 0.06, lean: 0.56, twist: 0.04, side: 0.07, nod: 0.78, rx: -0.3, ry: 0.28, rz: 0.24, dx: -0.12,
    dy: -0.16, dz: -1, lx: 0.2, ly: 0.28, lz: 0.32, lfx: 0.12, lfz: 0.18, rfx: -0.14, rfz: -0.34, sh: [0.2, -1.36, 0.1],
  },
  BOW = {
    hy: -0.01, hyaw: 0, lean: 0.05, twist: 0, nod: 0.5, rx: -0.27, ry: 0.8, rz: 0.1, dx: -0.1, dy: -1, dz: 0.24, re: 0, lx: 0.26,
    ly: 0.8, lz: 0.08, le: 0, lfx: 0.09, lfz: 0.04, rfx: -0.1, rfz: -0.03, rfa: -0.2, sh: [0.35, 0, 0],
  };
// 每一種人自己的：hold 站崗、brace 擋、cut 出手（[秒, 姿勢]，命中在 HIT 秒）、run 跑的時候手擺哪裡
export const HIT = 0.26;
const SHIELD = {
  hold: {
    hy: -0.08, hyaw: -0.3, lean: 0.08, twist: 0.12, lx: 0.17, ly: 1.03, lz: 0.36, le: 0.1, rx: -0.33, ry: 0.86, rz: 0.08,
    dx: -0.05, dy: 0.16, dz: 1, sh: [0.06, -0.04, 0],
  },
  brace: {
    hy: -0.27, hz: 0.03, hyaw: -0.34, lean: 0.34, twist: 0.24, nod: -0.16, lx: 0.09, ly: 1, lz: 0.47, le: 0.2, rx: -0.34, ry: 0.94,
    rz: -0.08, dx: 0, dy: 0.24, dz: 1, lfz: 0.36, rfz: -0.42, rfa: -0.9, sh: [0, -0.16, 0],
  },
  cut: [
    [0, { hy: -0.16, twist: 0.1, lx: 0.12, ly: 1.02, lz: 0.42 }],
    [0.14, { hy: -0.22, hz: -0.05, twist: -0.5, rx: -0.42, ry: 1.12, rz: -0.18, dx: 0.1, dy: 0.05, dz: 1, lx: 0.16, ly: 1.02, lz: 0.4 }],
    [
      HIT,
      {
        hy: -0.24, hz: 0.14, hyaw: 0.1, lean: 0.24, twist: 0.5, rx: -0.06, ry: 1.14, rz: 0.56, dx: 0, dy: 0, dz: 1, lx: 0.34, ly: 0.98,
        lz: 0.2, lfz: 0.4, rfz: -0.4, sh: [0.6, -0.05, 0],
      },
    ],
    [0.42, { hy: -0.2, hz: 0.1, twist: 0.44, rx: -0.06, ry: 1.1, rz: 0.48, dx: 0, dy: 0, dz: 1, lx: 0.32, ly: 1, lz: 0.24, lfz: 0.36, sh: [0.5, -0.05, 0] }],
    [0.72, {}],
  ],
  run: { lean: 0.2, lx: 0.2, ly: 1, lz: 0.3, rx: -0.34, ry: 0.92, rz: -0.02, dx: -0.1, dy: 0.5, dz: 0.8, sh: [0.24, -0.05, 0] },
};
const SLASH = {
  hold: {},
  brace: {
    hy: -0.16, hyaw: -0.2, lean: 0.14, twist: 0.02, nod: 0.04, rx: -0.2, ry: 1.18, rz: 0.4, dx: 0.9, dy: 0.44, dz: 0.06, lx: 0.2, ly: 1.36,
    lz: 0.4, le: 0.1, lfz: 0.27, rfz: -0.3,
  },
  cut: [
    [
      0,
      {
        hy: -0.14, hz: -0.05, hyaw: -0.4, lean: 0.12, twist: -0.7, rx: -0.5, ry: 1.2, rz: -0.02, dx: -0.7, dy: 0.4, dz: -0.6, lx: 0.2, ly: 1.12,
        lz: 0.4, lfz: 0.24, rfz: -0.3,
      },
    ],
    [
      0.13,
      {
        hy: -0.18, hz: -0.09, hyaw: -0.46, lean: 0.14, twist: -0.92, rx: -0.5, ry: 1.36, rz: -0.12, dx: -0.6, dy: 0.62, dz: -0.6, lx: 0.18,
        ly: 1.16, lz: 0.42, lfz: 0.3, rfz: -0.34,
      },
    ],
    [
      HIT,
      {
        hy: -0.22, hz: 0.1, hyaw: 0.06, lean: 0.28, twist: 0.1, rx: -0.08, ry: 1.12, rz: 0.56, dx: 0.1, dy: -0.04, dz: 1, lx: 0.4, ly: 1.02,
        lz: 0.02, lfz: 0.42, rfz: -0.38,
      },
    ],
    [
      0.36,
      {
        hy: -0.22, hz: 0.12, hyaw: 0.4, lean: 0.22, twist: 0.86, rx: 0.26, ry: 0.94, rz: 0.36, dx: 0.9, dy: -0.4, dz: -0.2, lx: 0.44, ly: 0.98,
        lz: -0.24, lfz: 0.4, rfz: -0.36,
      },
    ],
    [0.5, { hy: -0.18, hz: 0.1, hyaw: 0.34, twist: 0.7, rx: 0.2, ry: 0.94, rz: 0.36, dx: 0.9, dy: -0.36, dz: 0, lx: 0.42, ly: 1, lz: -0.16, lfz: 0.36 }],
    [0.76, {}],
  ],
  run: { lean: 0.24, rx: -0.36, ry: 0.86, rz: -0.12, dx: -0.3, dy: -0.12, dz: -0.95, re: 0.1, lx: 0.24, ly: 1.06, lz: 0.22 },
};
// 長槍：右手在後、左手扶在前面的槍桿上
const pike = (rx, ry, rz, dx, dy, dz, reach = 0.5) => {
  const l = Math.hypot(dx, dy, dz);
  return { rx, ry, rz, dx, dy, dz, re: 0.1, lx: rx + (dx / l) * reach, ly: ry + (dy / l) * reach, lz: rz + (dz / l) * reach, le: 0.2 };
};
const THRUST = {
  hold: { hyaw: -0.5, twist: -0.2, look: 0.5, ...pike(-0.24, 0.94, 0.02, 0.28, 0.34, 1) },
  brace: { hy: -0.22, hyaw: -0.5, lean: 0.2, twist: -0.1, look: 0.4, ...pike(-0.24, 1.08, 0.12, 0.8, 0.5, 0.5, 0.44), lfz: 0.32, rfz: -0.36 },
  cut: [
    [0, { hyaw: -0.5, twist: -0.3, look: 0.5, ...pike(-0.26, 0.98, -0.04, 0.24, 0.16, 1) }],
    [0.14, { hy: -0.2, hz: -0.12, hyaw: -0.62, twist: -0.5, look: 0.7, ...pike(-0.3, 1.02, -0.26, 0.26, 0.1, 1, 0.56), lfz: 0.3, rfz: -0.36 }],
    // 前面那隻手鬆開往後甩，整支槍單手送出去
    [HIT, { hy: -0.28, hz: 0.18, hyaw: -0.1, lean: 0.3, twist: 0.5, ...pike(-0.1, 1.14, 0.5, 0.06, 0, 1), lx: 0.44, ly: 0.98, lz: -0.14, lfz: 0.56, rfz: -0.46, rfa: -0.9 }],
    [0.42, { hy: -0.26, hz: 0.16, hyaw: -0.12, lean: 0.28, twist: 0.44, ...pike(-0.11, 1.12, 0.44, 0.06, 0.02, 1), lx: 0.44, ly: 0.96, lz: -0.1, lfz: 0.54, rfz: -0.46, rfa: -0.9 }],
    [0.76, { hyaw: -0.5, twist: -0.2, look: 0.5, ...pike(-0.24, 0.94, 0.02, 0.28, 0.34, 1) }],
  ],
  run: { lean: 0.24, ...pike(-0.26, 0.98, 0, 0.12, 0.24, 1, 0.46) },
};
const AID = {
  hold: { hy: -0.1, lean: 0.12, rx: -0.3, ry: 0.86, rz: 0.12, dx: -0.2, dy: -0.4, dz: 0.8, lx: 0.24, ly: 1.12, lz: 0.3 },
  brace: { ...SLASH.brace, hy: -0.22 },
  // 蹲著割樹根
  cut: [
    [0, { hy: -0.46, hz: -0.04, lean: 0.4, nod: 0.3, rx: -0.3, ry: 0.86, rz: 0.24, dx: -0.2, dy: 0.5, dz: 0.8, lx: 0.2, ly: 0.6, lz: 0.44, lfz: 0.26, rfz: -0.32 }],
    [0.14, { hy: -0.44, hz: -0.05, lean: 0.34, nod: 0.3, rx: -0.34, ry: 1, rz: 0.18, dx: -0.2, dy: 0.8, dz: 0.4, lx: 0.2, ly: 0.6, lz: 0.44, lfz: 0.26, rfz: -0.32 }],
    [HIT, { hy: -0.5, hz: 0.02, lean: 0.52, nod: 0.3, rx: -0.12, ry: 0.56, rz: 0.52, dx: 0.3, dy: -0.4, dz: 0.8, lx: 0.24, ly: 0.56, lz: 0.42, lfz: 0.26, rfz: -0.32 }],
    [0.46, { hy: -0.48, hz: 0, lean: 0.48, nod: 0.3, rx: -0.08, ry: 0.58, rz: 0.48, dx: 0.4, dy: -0.3, dz: 0.8, lx: 0.22, ly: 0.58, lz: 0.42, lfz: 0.26, rfz: -0.32 }],
    [0.76, { hy: -0.46, hz: -0.04, lean: 0.4, nod: 0.3, rx: -0.3, ry: 0.86, rz: 0.24, dx: -0.2, dy: 0.5, dz: 0.8, lx: 0.2, ly: 0.6, lz: 0.44, lfz: 0.26, rfz: -0.32 }],
  ],
  run: { ...SLASH.run, lean: 0.28 },
};
const OWN = { shield: SHIELD, slash: SLASH, thrust: THRUST, aid: AID };

/* ---------- 每一段：幾秒、幾格、是不是循環。gait 的那兩段由走路系統跑出來 ---------- */
export const CLIPS = {
  hold: { sec: 3.4, n: 6, loop: true },
  brace: { sec: 2.2, n: 4, loop: true },
  cut: { sec: 0.76, n: 16 },
  // 每秒幾公尺：畫的時候照實際速度調快慢，腳才跟得上地面
  run: { gait: 6, n: 14, loop: true },
  walk: { gait: 1.9, n: 14, loop: true },
  back: { gait: -1.9, n: 14, loop: true },
  hurt: { sec: 0.7, n: 9 },
  fall: { sec: 1.5, n: 14 },
  sleep: { sec: 4, n: 5, loop: true },
  bow: { sec: 4, n: 4, loop: true },
};
const track = (list, t) => {
    let i = 0;
    while (i < list.length - 2 && t > list[i + 1][0]) i++;
    const [[a, p], [b, q]] = [list[i], list[i + 1]],
      k = smooth((t - a) / (b - a)),
      o = {};
    for (const n in p) o[n] = n === 'sh' ? p.sh.map((v, j) => mix(v, q.sh[j], k)) : mix(p[n], q[n], k);
    return o;
  },
  breathe = (p, k, hy = 0.008) => ({ ...p, hy: p.hy + hy * sin(k * PI * 2), ry: p.ry + hy * 0.8 * sin(k * PI * 2 - 0.5), nod: p.nod + 0.02 * sin(k * PI * 2 - 0.8) });
// 某一種人、某一段、第 k 成（0～1）的姿勢
function poseAt(kind, name, k) {
  const O = OWN[kind],
    hold = K(O.hold),
    t = k * (CLIPS[name].sec ?? 1);
  if (name === 'hold') return breathe(hold, k);
  if (name === 'brace') return breathe(K(O.hold, O.brace), k, 0.005);
  if (name === 'cut')
    return track(
      O.cut.map(([s, p]) => [s, K(O.hold, p)]),
      t,
    );
  if (name === 'hurt')
    return track(
      [
        [0, hold],
        [0.09, K(HURT)],
        [0.26, K(HURT, BUCKLE, { hy: -0.24, nod: 0.3 })],
        [0.7, hold],
      ],
      t,
    );
  if (name === 'fall')
    return track(
      [
        [0, K(HURT)],
        [0.4, K(BUCKLE)],
        [0.95, K(SLEEP, { hy: -0.54, lean: 0.4, nod: 0.6 })],
        [1.5, K(SLEEP)],
      ],
      t,
    );
  if (name === 'sleep') return breathe(K(SLEEP), k, 0.012);
  if (name === 'bow') return breathe(K(BOW), k);
  return K(O.hold, name === 'run' ? O.run : {});
}

/* ---------- 算好，存成圖 ---------- */
// 回傳 { texture, rows, at }：at[種類][動作] = { from 第幾列開始, n 幾列, sec 幾秒, loop, pace 這一段是每秒幾公尺 }
export function bakeMoves() {
  const f = buildCaptain({ env: null, plain: true, short: true, skirt: 0.5 }),
    { root, bones, sword } = f,
    list = [],
    at = {},
    inv = new THREE.Matrix4(),
    m = new THREE.Matrix4(),
    hand = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    q2 = new THREE.Quaternion(),
    e = new THREE.Euler(),
    one = new THREE.Vector3(1, 1, 1),
    home = Object.fromEntries(Object.entries(bones).map(([n]) => [n, new THREE.Vector3()]));
  for (const o of f.meshes) retire(o);
  // 骨架剛做好的時候就是站直的樣子：記下每根骨頭原本在哪裡，存的矩陣要扣掉它
  root.updateMatrixWorld(true);
  for (const n in home) home[n].setFromMatrixPosition(bones[n].matrixWorld);
  const save = p => {
    root.updateMatrixWorld(true);
    inv.copy(root.matrixWorld).invert();
    for (const n of BONES) {
      if (n === 'Weapon') m.copy(sword.group.matrixWorld).premultiply(inv);
      else if (n === 'Shield') {
        // 盾握在左手，往前一點；方向跟著胸口轉一半，不跟著手腕轉
        hand.setFromMatrixPosition(bones.LeftHand.matrixWorld).applyMatrix4(inv);
        bones.Chest.getWorldQuaternion(q);
        q.premultiply(q2.setFromRotationMatrix(inv));
        e.setFromQuaternion(q, 'YXZ');
        q.setFromEuler(e.set(p.sh[1], e.y * 0.5 + p.sh[0], p.sh[2], 'YXZ'));
        m.compose(hand.add(new THREE.Vector3(-0.03, 0.02, 0.05).applyQuaternion(q)), q, one);
      } else m.copy(bones[n].matrixWorld).premultiply(inv).multiply(new THREE.Matrix4().makeTranslation(-home[n].x, -home[n].y, -home[n].z));
      const a = m.elements;
      list.push(a[0], a[4], a[8], a[12], a[1], a[5], a[9], a[13], a[2], a[6], a[10], a[14]);
    }
  };
  let rows = 0;
  const open = (kind, name, n, o) => {
    (at[kind] ??= {})[name] = { from: rows, n, ...o };
    rows += n;
  };
  // 站著的：直接用骨架的算法，一格算一次
  for (const kind of KINDS)
    for (const [name, c] of Object.entries(CLIPS)) {
      if (c.gait) continue;
      open(kind, name, c.n + (c.loop ? 1 : 0), { sec: c.sec, loop: !!c.loop, pace: 0 });
      const n = at[kind][name].n;
      for (let i = 0; i < n; i++) {
        const p = poseAt(kind, name, i / (n - 1));
        f.S.first = true;
        f.pose(p, 99, 1);
        f.update(0);
        save(p);
      }
    }
  // 跑與走：讓他真的往前跑幾步，等步伐穩了，錄一個循環
  enliven(f, { role: 'raid' });
  f.ground = () => 0;
  const DT = 1 / 60;
  for (const kind of KINDS)
    for (const [name, c] of Object.entries(CLIPS)) {
      if (!c.gait) continue;
      const p = poseAt(kind, name, 0),
        go = dt => {
          root.position.z += c.gait * dt;
          f.pose(p, 12, dt);
          f.update(dt);
        };
      root.position.set(0, 0, 0);
      root.rotation.set(0, 0, 0);
      f.reset();
      for (let i = 0; i < 100; i++) go(DT);
      const sec = f.motion.T; // 一個循環幾秒
      open(kind, name, c.n + 1, { sec, loop: true, pace: Math.abs(c.gait) });
      for (let i = 0; i <= c.n; i++) {
        save(p);
        if (i < c.n) for (let j = 0; j < 3; j++) go(sec / c.n / 3);
      }
    }
  f.dispose();
  const W = BONES.length * 3,
    data = new Uint16Array(W * rows * 4);
  for (let i = 0; i < list.length; i++) data[i] = THREE.DataUtils.toHalfFloat(list[i]);
  const texture = new THREE.DataTexture(data, W, rows, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return { texture, rows, width: W, at, list };
}
