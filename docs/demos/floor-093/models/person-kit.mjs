// 有名字的人共用的部分：把衣服、臉、頭髮、手裡的東西裝到同一副骨架上。每個人的長相與衣服在各自的檔案。
import * as THREE from 'three';
import { buildCaptain } from './captain.mjs';
import { withDetail, Soup, material, step, reseed, SIDES, SOFT, T, RX, SC, V, put, prim, tube, blend, dim, lin } from './armour-kit.mjs';
import { toned } from './knight-parts.mjs';
import { STEEL, newHead } from './folk.mjs';
import { retire } from '../core/retire.mjs';

const { PI } = Math;

// 及膝以下的長衣跟著腿動多少。waist 是腰的高度
export const hemOf =
  (waist, most = 0.72) =>
  (x, y, z) => {
    const k = step(waist, 0.5, y) * most,
      L = step(-0.12, 0.12, x);
    return [
      ['Hips', 1 - k],
      [z > 0 ? 'SkirtF' : 'SkirtB', k * 0.45],
      ['LeftUpLeg', k * 0.55 * L],
      ['RightUpLeg', k * 0.55 * (1 - L)],
    ];
  };

// 手：露指手套，指尖凍得發紅。sides：只要一隻手的話給 [['Left', 1]]
export function mitts(A, tone, skin, sides = SIDES) {
  for (const [n, s] of sides) {
    const x = s * 0.178,
      b = n + 'Hand';
    A.add(put(prim(new THREE.SphereGeometry(0.036, 12, 9), tone, SOFT), T(x, 0.85, -0.004), SC(0.6, 1.2, 1.04)), b);
    for (let i = 0; i < 4; i++) {
      const z = 0.0255 - i * 0.0172,
        L = [0.062, 0.07, 0.066, 0.052][i];
      A.add(tube([V(x, 0.826, z), V(x - s * 0.006, 0.814 - L * 0.4, z), V(x - s * 0.02, 0.814 - L * 0.95, z * 0.96)], 0.0095, 0.0072, { seg: 4, sides: 5, tint: v => (v > 0.5 ? blend(skin, lin('#c9807a'), 0.35) : tone), k: SOFT }), b);
    }
    A.add(tube([V(x - s * 0.004, 0.868, 0.022), V(x - s * 0.013, 0.82, 0.049), V(x - s * 0.017, 0.796, 0.046)], 0.0118, 0.0085, { seg: 5, sides: 5, tint: v => (v > 0.7 ? skin : tone), k: SOFT }), b);
    A.add(put(prim(new THREE.TorusGeometry(0.037, 0.0075, 5, 14), dim(tone, 0.85), SOFT), T(x, 0.905, -0.005), RX(PI / 2)), n + 'ForeArm');
  }
}

// 左手腕的方向。骨架只讓左手順著前臂，要握著東西、用手背碰東西時再轉過去。
// 回傳 turn(往哪裡, 幾成)：給一個函式，吃前臂的方向（人自己的座標：+z 是前面、+x 是左手邊），填好手的三個軸
export function leftWrist(f) {
  const q = new THREE.Quaternion(),
    r = new THREE.Quaternion(),
    want = new THREE.Quaternion(),
    m = new THREE.Matrix4(),
    [x, y, z, low] = [V(), V(), V(), V()];
  return (axes, k = 1) => {
    const arm = f.bones.LeftForeArm,
      hand = f.bones.LeftHand;
    arm.updateWorldMatrix(true, false);
    arm.getWorldQuaternion(q);
    f.root.getWorldQuaternion(r);
    q.premultiply(r.invert()); // 換成人自己的座標
    axes({ x, y, z, low: low.set(0, -1, 0).applyQuaternion(q) });
    want.setFromRotationMatrix(m.makeBasis(x, y, z)).premultiply(q.invert());
    hand.quaternion.slerp(want, k);
  };
}

// L：長相 { hair, tones, face }（同 folk.mjs 的 newHead）。以下都收到一個 Soup，自己往裡面加：
//   wear 身上的衣服　held 拿在右手的東西（握著的地方在原點，往 +y 是劍尖那一頭）　rest 沒拿東西時才有的（放鬆的右手、掛在腰間的劍）
// 回傳人形 f：pose、update 同骨架；draw(true) 換成拿著 held，draw(false) 換成 rest
export function dress({
  env,
  low = false,
  L,
  name = 'person',
  seed = 7,
  eyes = [0.5],
  wide = 1,
  scale = [1, 1, 1],
  head = [1, 1, 1],
  skirt = 0.5,
  detail = 0.7,
  look = {},
  wear,
  held = null,
  rest = null,
}) {
  const f = buildCaptain({ env, plain: true, short: true, hair: L.tones[0], hairDark: L.tones[1], skirt }),
    old = f.meshes,
    sk = old[0].skeleton,
    index = Object.fromEntries(sk.bones.map((b, i) => [b.name, i])),
    U = {
      uT: { value: 0 }, uLife: { value: 0 }, uFrost: { value: 0.08 }, uLift: { value: 0.1 }, uRim: { value: 0.34 }, uFlat: { value: 0 },
      uHue: { value: 0 }, uCool: { value: 0.25 },
    },
    cloth = material(env, U),
    // 不隨骨架彎的東西（手裡拿的、燈的金屬）另用一份：同一份材質輪流畫兩種，每一格都要重查一次著色器
    stiff = material(env, U),
    A = new Soup(),
    R = new Soup(),
    G = new Soup();
  for (const [k, v] of Object.entries(look)) U[k].value = v;
  reseed(9300 + seed);
  withDetail(low ? detail : 1, () =>
    toned(STEEL, () => {
      wear(A, low);
      rest?.(R, low);
      held?.(G, low);
    }),
  );
  const skinned = (g, what) => {
      const m = new THREE.SkinnedMesh(g.merge(index), cloth);
      m.name = name + '.' + what;
      m.bind(sk, old[0].bindMatrix);
      m.frustumCulled = false;
      f.root.add(m);
      return m;
    },
    body = skinned(A, 'body'),
    open = rest && skinned(R, 'rest'),
    top = newHead(f, env, L, { low, seed, wide, eyes });
  old.forEach(retire);
  f.meshes = open ? [body, open] : [body];
  const g = f.sword.group;
  g.traverse(o => {
    o.geometry?.dispose();
    o.material?.dispose?.();
  });
  g.clear();
  const grip = held && new THREE.Mesh(G.merge(), stiff);
  if (grip) {
    grip.name = name + '.held';
    g.add(grip);
  }
  f.draw = on => {
    if (grip) grip.visible = on;
    if (open) open.visible = !on;
  };
  f.draw(!open);
  f.root.scale.set(...scale);
  f.bones.Head.scale.set(...head);
  const update = f.update;
  f.update = (dt, o) => {
    U.uT.value += dt;
    update(dt, o);
  };
  f.parts = { body, open, grip, top };
  f.stiff = stiff;
  return f;
}
