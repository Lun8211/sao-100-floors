// 兩座棚子的模樣，只在步行走近時搭起來。梁架、車輪和麻繩沿用製輪院與水門的做法。
import { T, Batch, ball, group, iron, matte, metal, pi, post, random, round, tau, wood } from './kit.js';
import { apartFrom, brass, bronze, shade } from './artisan.js';
import { scenery } from './cull.js';
import { cable, hemp } from './harbor.js';
import { lantern } from './joinery.js';
import { oakBeam as chestnut } from './lane.js';
import { timberRoof, wheel } from './yard.js';
import { place, sheds } from './shed-plan.js';
import { step } from './layout.js';

const { sin, cos, hypot, exp } = Math;
const NEAR = 190,
  SEEN = 260;
const oak = 0xb9793f,
  dark = 0x74451f,
  pale = 0xe2b57c;

// 掛在脊檁下的油燈。
function lamp(b, x, y, z) {
  b.b(metal, iron, x, y + 0.42, z, 0.018, 0.5, 0.018);
  b.add(round, metal, iron, x, y + 0.17, z, 0.13, 0.05, 0.13);
  b.add(round, lantern, 0xffd9a0, x, y, z, 0.095, 0.27, 0.095);
  b.add(round, metal, iron, x, y - 0.16, z, 0.12, 0.04, 0.12);
  for (let k = 0; k < 4; k++) b.b(metal, iron, x + 0.108 * cos((k * pi) / 2), y, z + 0.108 * sin((k * pi) / 2), 0.012, 0.32, 0.012);
}
// 車輪工棚。大飛輪用皮帶帶動車床，床上夾著一只車到一半的輪轂。
function wheelShed(root, { w, d, h }) {
  const b = new Batch(),
    rand = random(4319);
  timberRoof(b, 0, 0, w, d, h);
  // 車床：兩道長梁、四隻斜腳、頭架和尾架。
  for (const s of [-1, 1]) {
    b.b(chestnut, oak, 1.25 + s * 0.15, 0.82, 0.1, 0.13, 0.2, 3.3);
    for (const z of [-1.25, 1.45]) b.beam(chestnut, dark, [1.25 + s * 0.36, 0, z], [1.25 + s * 0.13, 0.76, z], 0.12);
  }
  for (const z of [-1.25, 1.45]) b.b(chestnut, dark, 1.25, 0.28, z, 0.62, 0.09, 0.09);
  for (const z of [-1.2, -0.86, 1.2]) {
    b.b(chestnut, dark, 1.25, 1.1, z, 0.36, 0.62, 0.15);
    b.b(metal, iron, 1.25, 1.22, z, 0.38, 0.06, 0.17);
  }
  b.b(chestnut, pale, 0.86, 1.1, 0.15, 0.09, 0.07, 1.5);
  for (const z of [-0.4, 0.7]) b.b(metal, iron, 0.86, 0.98, z, 0.05, 0.3, 0.05);
  // 飛輪的支架。
  for (const s of [-1, 1]) {
    b.beam(chestnut, dark, [-0.75 + s * 0.62, 0, -1.62], [-0.75, 1.22, -1.62], 0.13);
    b.beam(chestnut, dark, [-0.75 + s * 0.62, 0, -1.08], [-0.75, 1.22, -1.08], 0.13);
  }
  b.b(chestnut, dark, -0.75, 0.12, -1.35, 1.5, 0.12, 0.72);
  // 後排的木架，立著做好的車輪，上層掛著小的。
  for (const z of [-2.55, -0.2, 2.15]) {
    b.b(chestnut, dark, 4.02, 1.45, z, 0.12, 2.9, 0.12);
    b.beam(chestnut, dark, [3.3, 0.05, z], [4, 0.55, z], 0.1);
  }
  for (const y of [0.09, 1.72, 2.74]) b.b(chestnut, oak, 3.98, y, -0.2, 0.13, 0.11, 4.9);
  for (const [z, r] of [[-1.68, 0.78], [-0.28, 0.74], [1.2, 0.79]]) wheel(b, 3.66, r + 0.14, z, r, pi / 2 - 0.12, 12);
  for (const [z, r] of [[-1.9, 0.42], [-0.86, 0.36], [0.1, 0.44], [1.24, 0.38]]) wheel(b, 3.8, 2.28, z, r, pi / 2, 10);
  // 棚口的木料，層層錯開好通風。
  for (let k = 0; k < 6; k++) {
    for (const x of [-0.9, 2.1]) b.b(chestnut, dark, x, 0.06 + k * 0.17, 3.1, 0.08, 0.06, 0.74);
    for (let j = 0; j < 3; j++) b.b(chestnut, [oak, pale, 0xc98f55][(j + k) % 3], 0.6 + (rand() - 0.5) * 0.16, 0.13 + k * 0.17, 2.87 + j * 0.23, 3.7 - rand() * 0.3, 0.08, 0.2, (rand() - 0.5) * 0.014);
  }
  // 裝著輪輻的木桶。
  b.add(post, chestnut, 0xa8683a, -2.6, 0.36, 3, 0.36, 0.72, 0.36);
  for (const y of [0.14, 0.58]) b.add(round, metal, iron, -2.6, y, 3, 0.372, 0.05, 0.372);
  for (let k = 0; k < 9; k++) b.beam(chestnut, k % 2 ? oak : pale, [-2.6 + 0.17 * cos(k * 2.4), 0.3, 3 + 0.17 * sin(k * 2.4)], [-2.6 + 0.3 * cos(k * 2.4), 1.12 + rand() * 0.16, 3 + 0.3 * sin(k * 2.4)], 0.052);
  // 梁上掛的工具：鋸、刨、木槌和量規。
  b.b(chestnut, dark, -1.2, 2.62, -3.42, 4.9, 0.14, 0.06);
  for (let k = 0; k < 7; k++) {
    const x = -3.2 + k * 0.62;
    b.b(metal, iron, x, 2.52, -3.36, 0.02, 0.09, 0.05);
    if (k % 3 === 0) {
      b.b(metal, 0x9aa3a8, x, 2.12, -3.36, 0.13, 0.58, 0.012, 0, 0, 0.05);
      b.b(chestnut, dark, x, 2.46, -3.36, 0.16, 0.12, 0.035);
    } else if (k % 3 === 1) {
      b.add(round, chestnut, oak, x, 2.24, -3.36, 0.022, 0.46, 0.022);
      b.b(chestnut, dark, x, 1.98, -3.36, 0.25, 0.14, 0.13);
    } else {
      b.add(round, metal, 0x8d959a, x, 2.12, -3.36, 0.017, 0.4, 0.017);
      b.add(round, chestnut, pale, x, 2.38, -3.36, 0.03, 0.2, 0.03);
    }
  }
  lamp(b, 0.2, h + 0.35, 0.4);
  // 刨花：車床腳下最厚，往外散開。
  const curl = new T.TorusGeometry(0.038, 0.011, 3, 9, 4.6);
  for (let k = 0; k < 260; k++) {
    const a = rand() * tau,
      far = 0.25 + 2.1 * rand() ** 1.7,
      x = 1 + far * cos(a) * 0.9,
      z = 0.2 + far * sin(a) * 1.25,
      s = 0.6 + rand() * 0.9;
    b.add(curl, matte, [0xe9c48c, 0xd9a869, 0xf3dcae][k % 3], x, 0.025, z, s, s, s * 1.6, rand() * tau, rand() * pi);
  }
  b.finish(root);
  shade(root, 0, 0.02, 0, w * 1.5, d * 1.5, 0.42);
  // 會轉的部分。大輪和輪轂各繞自己的軸。
  const fly = group(root, 0, -0.75, 1.22, -1.35),
    hub = group(root, 0, 1.25, 1.24, 0.12);
  const f = new Batch();
  wheel(f, 0, 0, 0, 0.98, 0, 12);
  f.b(chestnut, pale, 0.42, 0, 0.16, 0.07, 0.07, 0.3);
  f.finish(fly);
  const profile = [[0, -0.86], [0.06, -0.86], [0.06, -0.62], [0.17, -0.6], [0.2, -0.45], [0.2, -0.3], [0.15, -0.26], [0.235, -0.16], [0.25, 0], [0.235, 0.16], [0.15, 0.26], [0.2, 0.3], [0.19, 0.44], [0.1, 0.5], [0.055, 0.6], [0.055, 0.98], [0, 0.98]].map((q) => new T.Vector2(...q)),
    turned = new T.Mesh(new T.LatheGeometry(profile, 32).rotateX(pi / 2), new T.MeshStandardMaterial({ color: 0xdca566, roughness: 0.62, map: chestnut.map, bumpMap: chestnut.bumpMap, bumpScale: 0.02 })),
    g = new Batch();
  turned.castShadow = turned.receiveShadow = true;
  hub.add(turned);
  // 皮帶盤和輪轂上剛鑿好的榫眼，轉起來才看得出來。
  g.add(round, metal, iron, 0, 0, -1.47, 0.15, 0.1, 0.15, 0, pi / 2);
  for (let k = 0; k < 10; k++) g.b(matte, 0x3a1f10, 0.243 * cos((k * tau) / 10), 0.243 * sin((k * tau) / 10), 0, 0.02, 0.055, 0.09, 0, 0, (k * tau) / 10);
  g.finish(hub);
  // 皮帶。
  const strap = new Batch();
  strap.beam(matte, 0x4a2c1a, [-0.75, 2.2, -1.35], [1.25, 1.39, -1.35], 0.016, 0.06);
  strap.beam(matte, 0x4a2c1a, [-0.75, 0.24, -1.35], [1.25, 1.09, -1.35], 0.016, 0.06);
  strap.finish(root);
  let rate = 0,
    turn = 0;
  // 軸木林打通以後，這台車床才轉得動。
  return (dt, awake) => {
    rate += ((awake ? 1 : 0) - rate) * (1 - exp(-0.9 * dt));
    if (rate < 0.01) return false;
    turn = (turn + dt * rate * 1.55) % (tau * 98);
    fly.rotation.z = -turn;
    hub.rotation.z = -turn * 6.5;
    return true;
  };
}
// 曬索亭：絞盤、掛著的繩圈、一道道晾著的長索。
function ropeShed(root, { w, d, h }) {
  const b = new Batch(),
    rand = random(907);
  timberRoof(b, 0, 0, w, d, h);
  // 絞盤：兩側木輪夾著捲筒，軸沿 z。
  for (const s of [-1, 1]) {
    wheel(b, -1.9, 1.02, 0.3 + s * 0.72, 0.74, 0, 10);
    for (const t of [-1, 1]) b.beam(chestnut, dark, [-1.9 + t * 0.72, 0, 0.3 + s * 0.92], [-1.9, 1.04, 0.3 + s * 0.92], 0.15);
    b.b(chestnut, dark, -1.9, 0.1, 0.3 + s * 0.92, 1.8, 0.16, 0.17);
  }
  b.add(round, chestnut, 0x8d5a34, -1.9, 1.02, 0.3, 0.3, 1.4, 0.3, 0, pi / 2);
  const wind = [];
  for (let k = 0; k <= 150; k++) {
    const a = (k / 150) * 11 * tau,
      r = 0.36;
    wind.push([-1.9 + r * cos(a), 1.02 + r * sin(a), 0.3 - 0.56 + (k / 150) * 1.12]);
  }
  cable(b, wind, 90, 520, 0.052);
  // 繩頭從絞盤垂下來，盤在地上。
  cable(b, [[-1.56, 0.95, 0.84], [-1.3, 0.42, 0.95], [-0.95, 0.06, 1.05], [-0.4, 0.05, 1.3], [-0.05, 0.05, 0.9], [-0.45, 0.06, 0.55], [-0.85, 0.09, 0.95], [-0.45, 0.12, 1.2], [-0.2, 0.13, 0.92]], 26, 130, 0.05);
  // 晾繩的橫桿和木釘，繩圈掛在上頭。
  for (const z of [-1.55, 0.2, 1.9]) b.b(chestnut, oak, 0, h - 0.34, z, w - 0.1, 0.12, 0.12);
  for (const [x, z, r] of [[-0.4, -1.55, 0.44], [0.55, -1.55, 0.4], [1.5, -1.55, 0.46], [2.4, -1.55, 0.41], [2.55, 0.2, 0.43]]) {
    b.add(round, chestnut, dark, x, h - 0.42, z, 0.032, 0.3, 0.032, 0, pi / 2);
    for (let k = 0; k < 2; k++) {
      const loop = [],
        s = 1 - k * 0.12;
      // 自重把圈拉成長圓形。
      for (let j = 0; j < 14; j++) loop.push([x + r * s * 0.62 * sin((j * tau) / 14), h - 0.44 - r * s * 1.12 * (1 - cos((j * tau) / 14)), z + (k - 0.5) * 0.09 + 0.02 * sin(j * 2.1)]);
      cable(b, loop, 14, 84, 0.036, true);
    }
  }
  // 兩根橫桿之間垂著的長索。
  for (let k = 0; k < 5; k++) {
    const x = -2.9 + k * 0.42,
      sag = 0.42 + rand() * 0.3,
      line = [];
    for (let j = 0; j <= 8; j++) {
      const t = j / 8;
      line.push([x + 0.05 * sin(t * 5 + k), h - 0.26 - sag * 4 * t * (1 - t), -1.55 + 3.45 * t]);
    }
    cable(b, line, 20, 90, 0.028);
  }
  // 繩桶和給渡工歇腳的長凳。
  for (const [x, z] of [[1.4, 1.75], [2.45, 1.8]]) {
    b.add(post, chestnut, 0xa8683a, x, 0.4, z, 0.4, 0.8, 0.4);
    for (const y of [0.13, 0.66]) b.add(round, metal, iron, x, y, z, 0.412, 0.05, 0.412);
    const coil = [];
    for (let j = 0; j <= 46; j++) coil.push([x + (0.32 - 0.005 * j) * cos(j * 0.62), 0.78 + j * 0.0022, z + (0.32 - 0.005 * j) * sin(j * 0.62)]);
    cable(b, coil, 34, 170, 0.04);
  }
  b.b(chestnut, oak, 0.2, 0.45, -1.95, 2.3, 0.07, 0.38);
  for (const s of [-1, 1]) b.b(chestnut, dark, 0.2 + s * 0.92, 0.21, -1.95, 0.09, 0.42, 0.32);
  // 鉤篙靠在柱邊。
  for (let k = 0; k < 2; k++) {
    b.beam(chestnut, k ? oak : 0x9a6334, [3.02, 0, -1.5 - k * 0.2], [3.36, 2.9, -2.35 - k * 0.1], 0.045);
    b.add(ball, bronze, brass, 3.36, 2.92, -2.35 - k * 0.1, 0.05, 0.05, 0.05);
  }
  lamp(b, 0.4, h + 0.2, 0.2);
  b.finish(root);
  weld(root);
  shade(root, 0, 0.02, 0, w * 1.5, d * 1.5, 0.42);
  return () => false;
}
// 每一股麻繩各是一個網格。全部併成一個，顏色寫進頂點。
const rope = hemp.clone();
rope.vertexColors = true;
function weld(root) {
  const strands = root.children.filter((m) => m.material === hemp),
    size = (k) => strands.reduce((n, m) => n + (k ? m.geometry.attributes[k].array.length : m.geometry.index.count), 0),
    all = new T.BufferGeometry(),
    index = new Uint32Array(size()),
    color = new Float32Array(size('position'));
  let start = 0,
    from = 0;
  const put = { position: new Float32Array(size('position')), normal: new Float32Array(size('normal')), uv: new Float32Array(size('uv')) };
  for (const { geometry: g, instanceColor } of strands) {
    const n = g.attributes.position.count;
    for (const k in put) put[k].set(g.attributes[k].array, start * g.attributes[k].itemSize);
    for (let i = 0; i < n; i++) color.set(instanceColor.array.subarray(0, 3), (start + i) * 3);
    for (let i = 0; i < g.index.count; i++) index[from + i] = g.index.array[i] + start;
    start += n;
    from += g.index.count;
    g.dispose();
  }
  for (const k in put) all.setAttribute(k, new T.BufferAttribute(put[k], k === 'uv' ? 2 : 3));
  all.setAttribute('color', new T.BufferAttribute(color, 3));
  all.setIndex(new T.BufferAttribute(index, 1));
  const m = new T.Mesh(all, rope);
  m.castShadow = m.receiveShadow = true;
  root.remove(...strands);
  root.add(m);
}
const make = { wheel: wheelShed, rope: ropeShed };

// 地圖瀏覽的製輪院機位：只搭木門旁那一座，靜靜地擺著。
export function wheelYard(root) {
  const s = sheds[0],
    at = place(s),
    shed = group(root, -s.street * step, at.x, 0, at.z);
  apartFrom({ artisan: 711309 + s.street }, () => make[s.id](shed, s));
}

export function createSheds({ scene, admit }) {
  const list = sheds.map((s) => ({ s, at: place(s), state: 'away', root: null, step: null }));
  return {
    // awake：車床轉不轉。傳回這一幀有沒有變化。
    advance(dt, eye, awake) {
      let changed = false;
      for (const o of list) {
        const away = hypot(o.at.x - eye.x, o.at.z - eye.z);
        if (o.state === 'away' && away < NEAR) {
          o.state = 'coming';
          o.root = group(scene, -o.s.street * step, o.at.x, 0, o.at.z);
          o.root.name = 'floor43_shed_' + o.s.id;
          o.step = apartFrom({ artisan: 711309 + o.s.street }, () => make[o.s.id](o.root, o.s));
          o.root.visible = false;
          o.root.updateMatrixWorld(true);
          admit(o.root, () => (o.state = 'here'));
        }
        if (o.state !== 'here') continue;
        const show = away < SEEN;
        if (o.root.visible !== show) {
          o.root.visible = show;
          scenery.revision++;
          changed = true;
        }
        if (show && away < 60) changed = o.step(dt, awake) || changed;
      }
      return changed;
    },
    // 離開步行就收起來，地圖瀏覽另外搭。
    hide() {
      for (const o of list) if (o.root) o.root.visible = false;
      scenery.revision++;
    },
  };
}
